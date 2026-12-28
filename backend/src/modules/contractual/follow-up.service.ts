import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, type ActorContext } from '../identity/domain/authorization';

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

type BlockDef = {
  id: string;
  blockType: string;
  title: string | null;
  position: number;
  configuration: Record<string, unknown>;
};

type StageFile = {
  id: string;
  requirementId: string;
  blockId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  uploadedAt: string;
  uploadedBy: string;
  uploadedByName: string;
  replacedAt?: string | null;
  deletedAt?: string | null;
  deletedBy?: string | null;
};

type ExecutionState = {
  answers?: Record<string, string | boolean | string[] | null>;
  checklist?: Record<string, boolean>;
  observations?: Array<{ id: string; text: string; createdAt: string; createdBy: string; createdByName: string }>;
  approvals?: Array<{
    id: string;
    personId: string;
    personName: string;
    status: string;
    mode: string | null;
    decidedAt?: string | null;
    decidedByName?: string | null;
    comment?: string | null;
  }>;
  people?: Array<{ id: string; name: string; area?: string | null; role?: string | null }>;
  files?: Record<string, StageFile[]>;
};

const FLOW_TYPE_LABELS: Record<string, string> = {
  DIRECT_PURCHASE: 'Compra directa',
  CONTRACTING: 'Contrataciones',
  TENDER: 'Licitaciones',
};

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  CONTRACT: 'Contrato',
  ADDENDUM: 'Adenda',
  SERVICE_ORDER: 'Orden de servicio',
};

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'ACTIVO',
  DEACTIVATED: 'DESACTIVADO',
  TERMINATED: 'BAJA',
};

const STAGE_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendiente',
  IN_PROGRESS: 'En curso',
  UNDER_REVIEW: 'En revisión',
  OBSERVED: 'Observada',
  COMPLETED: 'Completada',
  BLOCKED: 'Bloqueada',
  CANCELLED: 'Cancelada',
};

const INSTANCE_STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: 'NO INICIADO',
  IN_PROGRESS: 'EN EJECUCIÓN',
  COMPLETED: 'COMPLETADO',
  OBSERVED: 'OBSERVADO',
  CANCELLED: 'CANCELADO',
};

const PRIORITY_LABELS: Record<string, string> = {
  LOW: 'Baja',
  NORMAL: 'Normal',
  HIGH: 'Alta',
  URGENT: 'Urgente',
};

const UNIT_LABELS: Record<string, string> = {
  HOURS: 'Horas',
  BUSINESS_DAYS: 'Días hábiles',
  CALENDAR_DAYS: 'Días calendario',
  WEEKS: 'Semanas',
};

const ADVANCE_HELP: Record<string, string> = {
  ALL_REQUIREMENTS: 'Todos los requisitos completados: checklist, preguntas, documentos y aprobaciones configuradas deben cumplirse para avanzar.',
  APPROVAL: 'Aprobación del responsable: la etapa queda pendiente hasta que una persona autorizada registre su aprobación.',
  OPTIONAL: 'Libre (solo campos obligatorios): se permite avanzar completando únicamente los campos, preguntas y documentos obligatorios.',
};

@Injectable()
export class FollowUpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async createInstanceForContract(
    tx: Prisma.TransactionClient,
    input: {
      contractId?: string;
      processId?: string;
      flowTemplateId: string;
      flowTemplateVersionId: string;
      actorUserId: string;
      initialPeople?: Array<{ id: string; name: string; area?: string | null }>;
    },
  ) {
    if (!input.contractId && !input.processId) {
      throw new AppError('INVALID_FLOW', 'La instancia de flujo requiere un contrato o un proceso.', 400);
    }
    const version = await tx.flowTemplateVersion.findUnique({
      where: { id: input.flowTemplateVersionId },
      include: {
        stages: { include: { blocks: true }, orderBy: { position: 'asc' } },
        template: { select: { id: true, name: true } },
      },
    });
    if (!version || version.templateId !== input.flowTemplateId) {
      throw new AppError('INVALID_FLOW', 'No se pudo crear la instancia: versión de plantilla inválida.', 400);
    }

    const instance = await tx.contractFlowInstance.create({
      data: {
        contractId: input.contractId ?? null,
        processId: input.processId ?? null,
        flowTemplateId: input.flowTemplateId,
        flowTemplateVersionId: input.flowTemplateVersionId,
        status: version.stages.length > 0 ? 'IN_PROGRESS' : 'NOT_STARTED',
        createdByUserId: input.actorUserId,
      },
    });

    for (const [index, stage] of version.stages.entries()) {
      const blocks = stage.blocks
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((block) => ({
          id: block.id,
          blockType: block.blockType,
          title: block.title,
          position: block.position,
          configuration: (block.configuration ?? {}) as Record<string, unknown>,
        }));
      const execution = initialExecution(blocks, stage.approvalMode);
      if (index === 0 && input.initialPeople?.length) {
        execution.people = input.initialPeople;
      }
      const dueAt = computeDueAt(blocks);
      await tx.contractFlowStage.create({
        data: {
          instanceId: instance.id,
          sourceTemplateStageId: stage.id,
          sequence: index,
          name: stage.name,
          description: stage.description,
          defaultResponsibleRole: stage.defaultResponsibleRole,
          advanceRule: stage.advanceRule,
          approvalMode: stage.approvalMode,
          status: index === 0 ? 'IN_PROGRESS' : 'PENDING',
          definitionJson: { blocks } as Prisma.InputJsonValue,
          executionJson: execution as Prisma.InputJsonValue,
          startedAt: index === 0 ? new Date() : null,
          dueAt,
        },
      });
    }

    await tx.contractFlowEvent.create({
      data: {
        instanceId: instance.id,
        eventType: 'INSTANCE_CREATED',
        description: `Instancia de flujo creada a partir de «${version.template.name}» v${version.versionNumber}.`,
        actorUserId: input.actorUserId,
        metadata: {
          templateId: input.flowTemplateId,
          versionId: input.flowTemplateVersionId,
          stages: version.stages.length,
        } as Prisma.InputJsonValue,
      },
    });

    if (version.stages.length > 0) {
      const first = await tx.contractFlowStage.findFirst({
        where: { instanceId: instance.id, sequence: 0 },
      });
      if (first) {
        await tx.contractFlowEvent.create({
          data: {
            instanceId: instance.id,
            stageId: first.id,
            eventType: 'STAGE_STARTED',
            description: `Etapa «${first.name}» habilitada.`,
            actorUserId: input.actorUserId,
          },
        });
      }
    }

    return instance;
  }

  async getFollowUp(actor: ActorContext, contractId: string) {
    const contract = await this.contractOrThrow(actor, contractId, 'contracts.view');
    let instance = await this.prisma.contractFlowInstance.findUnique({
      where: { contractId },
      include: {
        flowTemplate: { select: { id: true, name: true, flowType: true, status: true } },
        flowTemplateVersion: { select: { id: true, versionNumber: true, status: true } },
        stages: { orderBy: { sequence: 'asc' } },
      },
    });

    if (!instance && contract.flowTemplateId && contract.flowTemplateVersionId) {
      await this.prisma.$transaction(async (tx) => {
        await this.createInstanceForContract(tx, {
          contractId: contract.id,
          flowTemplateId: contract.flowTemplateId!,
          flowTemplateVersionId: contract.flowTemplateVersionId!,
          actorUserId: actor.userId,
        });
      });
      instance = await this.prisma.contractFlowInstance.findUnique({
        where: { contractId },
        include: {
          flowTemplate: { select: { id: true, name: true, flowType: true, status: true } },
          flowTemplateVersion: { select: { id: true, versionNumber: true, status: true } },
          stages: { orderBy: { sequence: 'asc' } },
        },
      });
    }

    const completed = instance?.stages.filter((stage) => stage.status === 'COMPLETED').length ?? 0;
    const total = instance?.stages.length ?? 0;
    const progressPercent = total === 0 ? 0 : Math.round((completed / total) * 100);

    return {
      contract: {
        id: contract.id,
        contractNumber: contract.contractNumber,
        documentType: contract.documentType,
        documentTypeLabel: DOCUMENT_TYPE_LABELS[contract.documentType] ?? contract.documentType,
        objectDescription: contract.objectDescription,
        status: contract.status,
        statusLabel: STATUS_LABELS[contract.status] ?? contract.status,
        company: contract.company
          ? { id: contract.company.id, name: contract.company.tradeName || contract.company.legalName }
          : null,
        counterpartyName: contract.counterpartyName,
        serviceOrderNumber: contract.serviceOrderNumber,
        effectiveStartDate: dayText(contract.effectiveStartDate),
        expirationDate: dayText(contract.expirationDate),
        amount: contract.amount == null ? null : contract.amount.toFixed(2),
        currency: contract.currency,
        internalOwnerLabel: contract.internalOwnerLabel,
      },
      instance: instance
        ? {
            id: instance.id,
            status: instance.status,
            statusLabel: INSTANCE_STATUS_LABELS[instance.status] ?? instance.status,
            startedAt: instance.startedAt.toISOString(),
            completedAt: instance.completedAt?.toISOString() ?? null,
            flowTemplate: {
              id: instance.flowTemplate.id,
              name: instance.flowTemplate.name,
              flowType: instance.flowTemplate.flowType,
              flowTypeLabel: FLOW_TYPE_LABELS[instance.flowTemplate.flowType] ?? instance.flowTemplate.flowType,
            },
            version: {
              id: instance.flowTemplateVersion.id,
              versionNumber: instance.flowTemplateVersion.versionNumber,
            },
            progress: { completed, total, percent: progressPercent },
            stages: instance.stages.map((stage) => presentStageSummary(stage)),
          }
        : null,
    };
  }

  async getStage(actor: ActorContext, stageId: string) {
    const stage = await this.stageOrThrow(actor, stageId, 'contracts.view');
    const events = await this.prisma.contractFlowEvent.findMany({
      where: { stageId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { actor: { select: { id: true, firstName: true, lastName: true } } },
    });
    return {
      ...presentStageDetail(stage),
      events: events.map((event) => ({
        id: event.id,
        eventType: event.eventType,
        description: event.description,
        createdAt: event.createdAt.toISOString(),
        actor: {
          id: event.actor.id,
          name: `${event.actor.firstName} ${event.actor.lastName}`.trim(),
          initials: initials(`${event.actor.firstName} ${event.actor.lastName}`),
        },
      })),
      canEdit: isEditableStatus(stage.status),
      canComplete: isEditableStatus(stage.status),
      pendingRequirements: evaluatePending(stage),
      deadline: presentDeadline(stage),
      submitAction: submitActionFor(stage),
      lockReason: lockReason(stage),
    };
  }

  async getProcessExpediente(actor: ActorContext, processId: string) {
    const process = await this.processOrThrow(actor, processId, 'contracts.view');
    const instance = process.flowInstance;
    const stages = instance?.stages ?? [];
    const completed = stages.filter((stage) => stage.status === 'COMPLETED').length;
    const total = stages.length;
    const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
    const current = stages.find((stage) => ['IN_PROGRESS', 'UNDER_REVIEW', 'OBSERVED'].includes(stage.status)) ?? null;
    const currentPeople = current ? peopleFromStage(current) : [];
    const owner = currentPeople[0]?.name || current?.defaultResponsibleRole || process.currentOwnerLabel || null;
    const dueAt = current?.dueAt?.toISOString() ?? null;
    const overdue = Boolean(current?.dueAt && current.status !== 'COMPLETED' && current.dueAt.getTime() < Date.now());
    const ready = total > 0 && completed === total;
    const events = instance
      ? await this.prisma.contractFlowEvent.findMany({
          where: { instanceId: instance.id },
          orderBy: { createdAt: 'desc' },
          take: 12,
          include: { actor: { select: { id: true, firstName: true, lastName: true } } },
        })
      : [];
    const eventsTotal = instance
      ? await this.prisma.contractFlowEvent.count({ where: { instanceId: instance.id } })
      : 0;
    const nextStage = current ? stages.find((stage) => stage.sequence === current.sequence + 1) : stages.find((stage) => stage.status === 'PENDING');
    const pendingApproval = current ? (asExecution(current.executionJson).approvals ?? []).find((item) => item.status !== 'APPROVED') : null;
    const milestones: Array<{ label: string; value: string }> = [];
    if (dueAt) milestones.push({ label: 'Próxima fecha límite', value: formatDay(dueAt) });
    if (pendingApproval) milestones.push({ label: 'Próxima aprobación', value: pendingApproval.personName });
    if (nextStage) milestones.push({ label: 'Inicio de la siguiente etapa', value: nextStage.name });
    if (ready) milestones.push({ label: 'Formalización', value: 'Pendiente del proceso de conversión' });

    const visualStatus = process.recordStatus === 'DRAFT'
      ? 'DRAFT'
      : ready
        ? 'READY_TO_FORMALIZE'
        : overdue
          ? 'DELAYED'
          : current && ['UNDER_REVIEW', 'OBSERVED'].includes(current.status)
            ? 'PENDING_ACTION'
            : 'IN_PROGRESS';
    const visualLabels: Record<string, string> = {
      DRAFT: 'Borrador',
      IN_PROGRESS: 'En proceso',
      PENDING_ACTION: 'Pendiente de acción',
      DELAYED: 'Con retraso',
      READY_TO_FORMALIZE: 'Listo para formalizar',
    };

    return {
      process: {
        id: process.id,
        code: process.code,
        recordStatus: process.recordStatus,
        visualStatus,
        visualStatusLabel: visualLabels[visualStatus] ?? visualStatus,
        counterpartyName: process.counterpartyName,
        documentNumber: process.documentNumber,
        documentKind: process.documentNumber.replace(/\D/g, '').length === 11 ? 'RUC' : 'DNI',
        priority: process.priority,
        priorityLabel: PRIORITY_LABELS[process.priority] ?? process.priority,
        startDate: dayText(process.startDate),
        createdAt: process.createdAt.toISOString(),
        company: {
          id: process.company.id,
          name: process.company.tradeName || process.company.legalName,
        },
      },
      flow: {
        id: process.flowTemplate.id,
        name: process.flowTemplate.name,
        versionNumber: process.flowTemplateVersion.versionNumber,
        versionLabel: String(process.flowTemplateVersion.versionNumber),
      },
      summary: {
        companyName: process.company.tradeName || process.company.legalName,
        currentOwner: owner || 'Por asignar',
        currentOwnerHint: current ? `Etapa ${String(current.sequence + 1).padStart(2, '0')}` : 'Sin etapa activa',
        startedAt: dayText(process.startDate) || dayText(process.createdAt),
        startedHint: relativeDays(process.startDate ?? process.createdAt),
        dueAt: dueAt ? dayText(current?.dueAt) : null,
        remainingLabel: dueAt ? remainingByUnit(current!, dueAt) : 'Sin plazo configurado',
        completed,
        total,
        percent,
        progressLabel: `${completed} de ${total} etapas · ${percent}%`,
      },
      instance: instance
        ? {
            id: instance.id,
            status: instance.status,
            statusLabel: INSTANCE_STATUS_LABELS[instance.status] ?? instance.status,
            currentStageId: current?.id ?? stages.find((stage) => stage.status === 'COMPLETED')?.id ?? stages[0]?.id ?? null,
            stages: stages.map((stage) => presentExpedienteStage(stage, total)),
          }
        : null,
      draft: process.recordStatus === 'DRAFT' || !instance,
      canManage: hasPermission(actor, 'contracts.manage', process.companyId),
      canFormalize: ready,
      events: events.map(presentEvent),
      eventsTotal,
      milestones,
    };
  }

  async getProcessHistory(actor: ActorContext, processId: string) {
    const process = await this.processOrThrow(actor, processId, 'contracts.view');
    if (!process.flowInstance) return { items: [] };
    const events = await this.prisma.contractFlowEvent.findMany({
      where: { instanceId: process.flowInstance.id },
      orderBy: { createdAt: 'desc' },
      include: { actor: { select: { id: true, firstName: true, lastName: true } } },
    });
    return { items: events.map(presentEvent) };
  }

  async saveStageExecution(
    actor: ActorContext,
    stageId: string,
    input: { answers?: Record<string, string | boolean | string[] | null>; checklist?: Record<string, boolean> },
    meta: RequestMeta,
  ) {
    const stage = await this.stageOrThrow(actor, stageId, 'contracts.manage');
    if (!['IN_PROGRESS', 'OBSERVED', 'UNDER_REVIEW'].includes(stage.status)) {
      throw new AppError('STAGE_LOCKED', 'La etapa no admite edición en su estado actual.', 400);
    }
    const execution = asExecution(stage.executionJson);
    if (input.answers) {
      const errors = validateAnswers(stage, input.answers);
      if (errors.length > 0) throw new AppError('INVALID_FORM', errors.join(' '), 400);
      execution.answers = { ...(execution.answers ?? {}), ...input.answers };
    }
    if (input.checklist) execution.checklist = { ...(execution.checklist ?? {}), ...input.checklist };

    const saved = await this.prisma.contractFlowStage.update({
      where: { id: stageId },
      data: { executionJson: execution as Prisma.InputJsonValue },
    });
    await this.addEvent(stage.instanceId, stageId, actor.userId, 'STAGE_SAVED', 'Cambios de la etapa guardados.', {});
    await this.audit(meta, actor, 'contracts.follow_up.saved', stage.contractId ?? stage.processId, stage.companyId, { stageId });
    return presentStageDetail(saved);
  }

  async addObservation(actor: ActorContext, stageId: string, text: string, meta: RequestMeta) {
    const stage = await this.stageOrThrow(actor, stageId, 'contracts.manage');
    if (!text?.trim()) throw new AppError('INVALID_OBSERVATION', 'La observación es obligatoria.', 400);
    const execution = asExecution(stage.executionJson);
    const observation = {
      id: crypto.randomUUID(),
      text: text.trim(),
      createdAt: new Date().toISOString(),
      createdBy: actor.userId,
      createdByName: `${actor.firstName} ${actor.lastName}`.trim(),
    };
    execution.observations = [...(execution.observations ?? []), observation];
    const saved = await this.prisma.contractFlowStage.update({
      where: { id: stageId },
      data: { executionJson: execution as Prisma.InputJsonValue },
    });
    await this.addEvent(stage.instanceId, stageId, actor.userId, 'OBSERVATION_ADDED', `Observación: ${observation.text}`, {
      observationId: observation.id,
    });
    await this.audit(meta, actor, 'contracts.follow_up.observation', stage.contractId ?? stage.processId, stage.companyId, { stageId });
    return presentStageDetail(saved);
  }

  async requestApproval(actor: ActorContext, stageId: string, meta: RequestMeta) {
    const stage = await this.stageOrThrow(actor, stageId, 'contracts.manage');
    if (!isEditableStatus(stage.status)) {
      throw new AppError('STAGE_LOCKED', 'La etapa no admite solicitudes de aprobación.', 400);
    }
    const execution = asExecution(stage.executionJson);
    const approvals = execution.approvals ?? [];
    if (approvals.length === 0) throw new AppError('INVALID_APPROVAL', 'No hay aprobadores configurados en la etapa.', 400);
    const pending = evaluatePending(stage, { ignoreApprovals: true });
    if (pending.blocking.length > 0) {
      throw new AppError('ADVANCE_BLOCKED', `No se puede enviar la etapa a revisión: ${pending.blocking.join(' ')}`, 400);
    }
    const sequential = approvalSequence(stage) === 'SEQUENTIAL';
    let requested = false;
    const next = approvals.map((item) => {
      if (item.status === 'APPROVED') return item;
      if (sequential) {
        if (!requested) {
          requested = true;
          return { ...item, status: 'REQUESTED', mode: stage.approvalMode || item.mode || 'EMAIL' };
        }
        return { ...item, status: 'BLOCKED', mode: stage.approvalMode || item.mode || 'EMAIL' };
      }
      return { ...item, status: 'REQUESTED', mode: stage.approvalMode || item.mode || 'EMAIL' };
    });
    execution.approvals = next;
    const saved = await this.prisma.contractFlowStage.update({
      where: { id: stageId },
      data: {
        executionJson: execution as Prisma.InputJsonValue,
        status: 'UNDER_REVIEW',
      },
    });
    await this.addEvent(
      stage.instanceId,
      stageId,
      actor.userId,
      'APPROVAL_REQUESTED',
      stage.approvalMode === 'EMAIL'
        ? 'Solicitud de aprobación por correo registrada (el envío real se habilitará con el servicio de correo).'
        : 'Solicitud de aprobación registrada.',
      {},
    );
    await this.audit(meta, actor, 'contracts.follow_up.approval_requested', stage.contractId ?? stage.processId, stage.companyId, { stageId });
    return presentStageDetail(saved);
  }

  async decideApproval(
    actor: ActorContext,
    stageId: string,
    approvalId: string,
    input: { decision: 'APPROVED' | 'REJECTED'; comment?: string },
    meta: RequestMeta,
  ) {
    const stage = await this.stageOrThrow(actor, stageId, 'contracts.manage');
    const execution = asExecution(stage.executionJson);
    const approvals = execution.approvals ?? [];
    const target = approvals.find((item) => item.id === approvalId);
    if (!target) throw new AppError('NOT_FOUND', 'La solicitud de aprobación no existe.', 404);
    if (target.status === 'BLOCKED') {
      throw new AppError('APPROVAL_BLOCKED', 'Esta aprobación permanece bloqueada hasta completar la dependencia anterior.', 400);
    }
    if (!['REQUESTED', 'PENDING'].includes(target.status) && target.status !== 'REJECTED') {
      throw new AppError('APPROVAL_LOCKED', 'Esta aprobación ya fue resuelta.', 400);
    }
    target.status = input.decision;
    target.decidedAt = new Date().toISOString();
    target.decidedByName = `${actor.firstName} ${actor.lastName}`.trim();
    target.comment = input.comment?.trim() || null;
    execution.approvals = approvals;
    if (input.decision === 'APPROVED' && approvalSequence(stage) === 'SEQUENTIAL') {
      const nextBlocked = approvals.find((item) => item.status === 'BLOCKED');
      if (nextBlocked) nextBlocked.status = 'REQUESTED';
    }
    const allApproved = approvals.every((item) => item.status === 'APPROVED');
    const anyRejected = approvals.some((item) => item.status === 'REJECTED');
    const status = anyRejected ? 'OBSERVED' : allApproved ? 'IN_PROGRESS' : 'UNDER_REVIEW';
    const saved = await this.prisma.contractFlowStage.update({
      where: { id: stageId },
      data: { executionJson: execution as Prisma.InputJsonValue, status },
    });
    await this.addEvent(
      stage.instanceId,
      stageId,
      actor.userId,
      input.decision === 'APPROVED' ? 'APPROVAL_GRANTED' : 'APPROVAL_REJECTED',
      input.decision === 'APPROVED' ? `Aprobación registrada para ${target.personName}.` : `Aprobación rechazada para ${target.personName}.`,
      { approvalId },
    );
    await this.audit(meta, actor, 'contracts.follow_up.approval_decision', stage.contractId ?? stage.processId, stage.companyId, {
      stageId,
      decision: input.decision,
    });
    return presentStageDetail(saved);
  }

  async completeStage(actor: ActorContext, stageId: string, meta: RequestMeta) {
    const stage = await this.stageOrThrow(actor, stageId, 'contracts.manage');
    if (!isEditableStatus(stage.status)) {
      throw new AppError('STAGE_LOCKED', 'Solo se pueden completar etapas en curso, observadas o en revisión.', 400);
    }
    const pending = evaluatePending(stage);
    if (pending.blocking.length > 0) {
      throw new AppError('ADVANCE_BLOCKED', `No se puede completar la etapa: ${pending.blocking.join(' ')}`, 400);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const completed = await tx.contractFlowStage.update({
        where: { id: stageId },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          completedByUserId: actor.userId,
        },
      });
      await tx.contractFlowEvent.create({
        data: {
          instanceId: stage.instanceId,
          stageId,
          eventType: 'STAGE_COMPLETED',
          description: `Etapa «${stage.name}» completada.`,
          actorUserId: actor.userId,
        },
      });

      const next = await tx.contractFlowStage.findFirst({
        where: { instanceId: stage.instanceId, sequence: stage.sequence + 1 },
      });
      if (next && next.status === 'PENDING') {
        await tx.contractFlowStage.update({
          where: { id: next.id },
          data: { status: 'IN_PROGRESS', startedAt: new Date() },
        });
        await tx.contractFlowEvent.create({
          data: {
            instanceId: stage.instanceId,
            stageId: next.id,
            eventType: 'STAGE_STARTED',
            description: `Etapa «${next.name}» habilitada.`,
            actorUserId: actor.userId,
          },
        });
        await tx.contractFlowInstance.update({
          where: { id: stage.instanceId },
          data: { status: 'IN_PROGRESS' },
        });
      } else if (!next) {
        await tx.contractFlowInstance.update({
          where: { id: stage.instanceId },
          data: { status: 'COMPLETED', completedAt: new Date() },
        });
        await tx.contractFlowEvent.create({
          data: {
            instanceId: stage.instanceId,
            eventType: 'INSTANCE_COMPLETED',
            description: 'Flujo contractual completado.',
            actorUserId: actor.userId,
          },
        });
      }
      return { completed, nextId: next?.id ?? null };
    });

    await this.audit(meta, actor, 'contracts.follow_up.completed', stage.contractId ?? stage.processId, stage.companyId, {
      stageId,
      nextStageId: result.nextId,
    });
    return {
      stage: presentStageDetail(result.completed),
      nextStageId: result.nextId,
      followUp: stage.contractId ? await this.getFollowUp(actor, stage.contractId) : null,
      expediente: stage.processId ? await this.getProcessExpediente(actor, stage.processId) : null,
    };
  }

  async submitStage(actor: ActorContext, stageId: string, meta: RequestMeta) {
    const stage = await this.stageOrThrow(actor, stageId, 'contracts.manage');
    if (!isEditableStatus(stage.status)) {
      throw new AppError('STAGE_LOCKED', 'La etapa no admite envío en su estado actual.', 400);
    }
    const action = submitActionFor(stage);
    if (action === 'REVIEW') {
      const reviewed = await this.requestApproval(actor, stageId, meta);
      return { action, stage: reviewed, nextStageId: null, expediente: stage.processId ? await this.getProcessExpediente(actor, stage.processId) : null };
    }
    const completed = await this.completeStage(actor, stageId, meta);
    return { action, ...completed };
  }

  async saveStagePeople(
    actor: ActorContext,
    stageId: string,
    people: Array<{ id: string; name: string; area?: string | null; role?: string | null }>,
    meta: RequestMeta,
  ) {
    const stage = await this.stageOrThrow(actor, stageId, 'contracts.manage');
    if (!isEditableStatus(stage.status)) {
      throw new AppError('STAGE_LOCKED', 'La etapa no admite cambios de asignación.', 400);
    }
    const execution = asExecution(stage.executionJson);
    execution.people = people
      .filter((person) => person.id && person.name?.trim())
      .map((person) => ({
        id: person.id,
        name: person.name.trim(),
        area: person.area ?? null,
        role: person.role ?? 'PARTICIPANT',
      }));
    const saved = await this.prisma.contractFlowStage.update({
      where: { id: stageId },
      data: { executionJson: execution as Prisma.InputJsonValue },
    });
    await this.addEvent(stage.instanceId, stageId, actor.userId, 'PEOPLE_UPDATED', 'Asignación de personal actualizada.', {
      count: execution.people.length,
    });
    await this.audit(meta, actor, 'contracts.follow_up.people', stage.contractId ?? stage.processId, stage.companyId, { stageId });
    return presentStageDetail(saved);
  }

  async uploadStageFile(
    actor: ActorContext,
    stageId: string,
    input: { blockId: string; requirementId: string; buffer: Buffer; originalName: string; mimeType: string },
    meta: RequestMeta,
  ) {
    const stage = await this.stageOrThrow(actor, stageId, 'contracts.manage');
    if (!isEditableStatus(stage.status)) {
      throw new AppError('STAGE_LOCKED', 'La etapa no admite carga de archivos en su estado actual.', 400);
    }
    const requirement = findFileRequirement(stage, input.blockId, input.requirementId);
    if (!requirement) throw new AppError('NOT_FOUND', 'El requisito documental no existe en esta etapa.', 404);
    const detected = detectStageFile(input.originalName, input.mimeType, input.buffer, requirement.allowedExtensions);
    if (!detected) {
      throw new AppError('INVALID_FILE', `El archivo no cumple el formato o el tamaño permitido (${requirement.allowedExtensions.join(', ') || 'según flujo'}).`, 400);
    }
    const execution = asExecution(stage.executionJson);
    const key = `${input.blockId}:${input.requirementId}`;
    const current = (execution.files?.[key] ?? []).filter((file) => !file.deletedAt && !file.replacedAt);
    const maxFiles = requirement.maxFiles;
    if (current.length >= maxFiles && maxFiles > 1) {
      throw new AppError('FILE_LIMIT', `Este requisito admite como máximo ${maxFiles} archivo${maxFiles === 1 ? '' : 's'}.`, 400);
    }
    const storedName = `${randomUUID()}${detected.extension}`;
    const relative = path.posix.join('processes', stage.companyId, stage.processId ?? stage.contractId ?? 'stage', stageId, storedName);
    const root = this.stageFilesRoot();
    const absolute = path.resolve(root, relative);
    if (!absolute.startsWith(root)) throw new AppError('INVALID_FILE', 'La ruta del archivo no es válida.', 400);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, input.buffer);
    const savedFile: StageFile = {
      id: randomUUID(),
      requirementId: input.requirementId,
      blockId: input.blockId,
      originalName: input.originalName.slice(0, 255),
      mimeType: detected.mimeType,
      sizeBytes: input.buffer.length,
      storagePath: relative,
      uploadedAt: new Date().toISOString(),
      uploadedBy: actor.userId,
      uploadedByName: `${actor.firstName} ${actor.lastName}`.trim(),
    };
    const nextFiles = [...(execution.files?.[key] ?? [])];
    if (maxFiles === 1 && current.length > 0) {
      for (const file of nextFiles) {
        if (!file.deletedAt && !file.replacedAt) file.replacedAt = savedFile.uploadedAt;
      }
    }
    nextFiles.push(savedFile);
    execution.files = { ...(execution.files ?? {}), [key]: nextFiles };
    const saved = await this.prisma.contractFlowStage.update({
      where: { id: stageId },
      data: { executionJson: execution as Prisma.InputJsonValue },
    });
    await this.addEvent(stage.instanceId, stageId, actor.userId, 'FILE_UPLOADED', `Archivo cargado: ${savedFile.originalName}.`, {
      fileId: savedFile.id,
      requirementId: input.requirementId,
    });
    await this.audit(meta, actor, 'contracts.follow_up.file_uploaded', stage.contractId ?? stage.processId, stage.companyId, {
      stageId,
      fileId: savedFile.id,
    });
    return presentStageDetail(saved);
  }

  async readStageFile(actor: ActorContext, stageId: string, fileId: string) {
    const stage = await this.stageOrThrow(actor, stageId, 'contracts.view');
    const file = findStoredFile(asExecution(stage.executionJson), fileId);
    if (!file || file.deletedAt) throw new AppError('NOT_FOUND', 'El archivo no existe.', 404);
    const root = this.stageFilesRoot();
    const absolute = path.resolve(root, file.storagePath);
    if (!absolute.startsWith(root)) throw new AppError('NOT_FOUND', 'El archivo no existe.', 404);
    return { buffer: await readFile(absolute), mimeType: file.mimeType, originalName: file.originalName };
  }

  async removeStageFile(actor: ActorContext, stageId: string, fileId: string, meta: RequestMeta) {
    const stage = await this.stageOrThrow(actor, stageId, 'contracts.manage');
    if (!isEditableStatus(stage.status)) {
      throw new AppError('STAGE_LOCKED', 'La etapa no admite eliminar archivos en su estado actual.', 400);
    }
    const execution = asExecution(stage.executionJson);
    const file = findStoredFile(execution, fileId);
    if (!file || file.deletedAt) throw new AppError('NOT_FOUND', 'El archivo no existe.', 404);
    file.deletedAt = new Date().toISOString();
    file.deletedBy = actor.userId;
    const saved = await this.prisma.contractFlowStage.update({
      where: { id: stageId },
      data: { executionJson: execution as Prisma.InputJsonValue },
    });
    const root = this.stageFilesRoot();
    const absolute = path.resolve(root, file.storagePath);
    if (absolute.startsWith(root)) await rm(absolute, { force: true });
    await this.addEvent(stage.instanceId, stageId, actor.userId, 'FILE_REMOVED', `Archivo eliminado: ${file.originalName}.`, { fileId });
    await this.audit(meta, actor, 'contracts.follow_up.file_removed', stage.contractId ?? stage.processId, stage.companyId, { stageId, fileId });
    return presentStageDetail(saved);
  }

  private stageFilesRoot() {
    return path.resolve(this.config.values.employeeFilesDir, '..', 'contract-files');
  }

  private async processOrThrow(actor: ActorContext, id: string, permission: string) {
    const row = await this.prisma.contractualProcess.findFirst({
      where: { id, deletedAt: null },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        flowTemplate: { select: { id: true, name: true } },
        flowTemplateVersion: { select: { id: true, versionNumber: true } },
        flowInstance: {
          include: {
            stages: { orderBy: { sequence: 'asc' } },
          },
        },
      },
    });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, permission, row.companyId)) {
      throw new AppError('NOT_FOUND', 'El proceso contractual no existe.', 404);
    }
    return row;
  }

  private async contractOrThrow(actor: ActorContext, id: string, permission: string) {
    const row = await this.prisma.commercialContract.findFirst({
      where: { id, deletedAt: null },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true, code: true } },
      },
    });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, permission, row.companyId)) {
      throw new AppError('NOT_FOUND', 'El contrato no existe.', 404);
    }
    return row;
  }

  private async stageOrThrow(actor: ActorContext, stageId: string, permission: string) {
    const stage = await this.prisma.contractFlowStage.findUnique({
      where: { id: stageId },
      include: {
        instance: {
          include: {
            contract: { select: { id: true, companyId: true } },
            process: { select: { id: true, companyId: true } },
          },
        },
      },
    });
    if (!stage) throw new AppError('NOT_FOUND', 'La etapa no existe.', 404);
    const companyId = stage.instance.contract?.companyId ?? stage.instance.process?.companyId;
    if (!companyId || !canAccessCompany(actor, companyId) || !hasPermission(actor, permission, companyId)) {
      throw new AppError('NOT_FOUND', 'La etapa no existe.', 404);
    }
    return {
      ...stage,
      contractId: stage.instance.contract?.id ?? null,
      processId: stage.instance.process?.id ?? null,
      companyId,
    };
  }

  private async addEvent(
    instanceId: string,
    stageId: string | null,
    actorUserId: string,
    eventType: string,
    description: string,
    metadata: Record<string, unknown>,
  ) {
    await this.prisma.contractFlowEvent.create({
      data: {
        instanceId,
        stageId,
        eventType,
        description,
        actorUserId,
        metadata: metadata as Prisma.InputJsonValue,
      },
    });
  }

  private async audit(
    meta: RequestMeta,
    actor: ActorContext,
    action: string,
    entityId: string | null,
    companyId: string | null,
    values: Prisma.InputJsonValue,
  ) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'contract_flow',
        entityId,
        companyId,
        userId: actor.userId,
        newValues: values,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });
  }
}

function initialExecution(blocks: BlockDef[], approvalMode: string | null): ExecutionState {
  const checklist: Record<string, boolean> = {};
  const answers: Record<string, string | boolean | null> = {};
  const people: Array<{ id: string; name: string; area?: string | null }> = [];
  const approvals: ExecutionState['approvals'] = [];

  for (const block of blocks) {
    const config = block.configuration ?? {};
    if (block.blockType === 'CHECKLIST') {
      const items = Array.isArray(config.items) ? (config.items as Array<{ id: string }>) : [];
      for (const item of items) checklist[`${block.id}:${item.id}`] = false;
    }
    if (block.blockType === 'FORM') {
      const questions = Array.isArray(config.questions) ? (config.questions as Array<{ id: string }>) : [];
      for (const question of questions) answers[`${block.id}:${question.id}`] = null;
    }
    if (block.blockType === 'PERSONNEL') {
      const list = Array.isArray(config.people) ? (config.people as Array<{ id: string; name: string; area?: string | null }>) : [];
      people.push(...list);
    }
    if (block.blockType === 'APPROVAL') {
      const list = Array.isArray(config.people) ? (config.people as Array<{ id: string; name: string }>) : [];
      for (const person of list) {
        approvals.push({
          id: crypto.randomUUID(),
          personId: person.id,
          personName: person.name,
          status: 'PENDING',
          mode: approvalMode,
        });
      }
    }
  }
  return { answers, checklist, people, approvals, observations: [], files: {} };
}

function computeDueAt(blocks: BlockDef[]) {
  const deadline = blocks.find((block) => block.blockType === 'DEADLINE');
  if (!deadline) return null;
  const endDate = String((deadline.configuration as { endDate?: string }).endDate ?? '');
  if (!endDate) return null;
  const parsed = new Date(`${endDate}T23:59:59.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function asExecution(value: Prisma.JsonValue): ExecutionState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as ExecutionState;
}

function asDefinition(value: Prisma.JsonValue): { blocks: BlockDef[] } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { blocks: [] };
  const blocks = Array.isArray((value as { blocks?: unknown }).blocks)
    ? ((value as { blocks: BlockDef[] }).blocks)
    : [];
  return { blocks };
}

function presentStageSummary(stage: {
  id: string;
  sequence: number;
  name: string;
  description: string | null;
  defaultResponsibleRole: string | null;
  status: string;
  startedAt: Date | null;
  dueAt: Date | null;
  completedAt: Date | null;
  executionJson: Prisma.JsonValue;
}) {
  const execution = asExecution(stage.executionJson);
  const owner = execution.people?.[0]?.name || stage.defaultResponsibleRole || 'Por asignar';
  return {
    id: stage.id,
    sequence: stage.sequence,
    name: stage.name,
    description: stage.description,
    owner,
    status: stage.status,
    statusLabel: STAGE_STATUS_LABELS[stage.status] ?? stage.status,
    startedAt: stage.startedAt?.toISOString() ?? null,
    dueAt: stage.dueAt?.toISOString() ?? null,
    completedAt: stage.completedAt?.toISOString() ?? null,
  };
}

function presentStageDetail(stage: {
  id: string;
  sequence: number;
  name: string;
  description: string | null;
  defaultResponsibleRole: string | null;
  advanceRule: string;
  approvalMode: string | null;
  status: string;
  definitionJson: Prisma.JsonValue;
  executionJson: Prisma.JsonValue;
  startedAt: Date | null;
  dueAt: Date | null;
  completedAt: Date | null;
}) {
  const definition = asDefinition(stage.definitionJson);
  const execution = asExecution(stage.executionJson);
  const pending = evaluatePending(stage);
  return {
    id: stage.id,
    sequence: stage.sequence,
    name: stage.name,
    description: stage.description,
    defaultResponsibleRole: stage.defaultResponsibleRole,
    owner: execution.people?.[0]?.name || stage.defaultResponsibleRole || 'Por asignar',
    advanceRule: stage.advanceRule,
    advanceRuleLabel: ADVANCE_HELP[stage.advanceRule] ?? stage.advanceRule,
    approvalMode: stage.approvalMode,
    status: stage.status,
    statusLabel: STAGE_STATUS_LABELS[stage.status] ?? stage.status,
    startedAt: stage.startedAt?.toISOString() ?? null,
    dueAt: stage.dueAt?.toISOString() ?? null,
    completedAt: stage.completedAt?.toISOString() ?? null,
    blocks: definition.blocks,
    execution: presentExecution(execution),
    requirementsSummary: pending.summary,
    deadline: presentDeadline(stage),
  };
}

function presentExecution(execution: ExecutionState): ExecutionState {
  const files: Record<string, StageFile[]> = {};
  for (const [key, list] of Object.entries(execution.files ?? {})) {
    files[key] = list
      .filter((file) => !file.deletedAt)
      .map((file) => ({
        ...file,
        storagePath: '',
      }));
  }
  return { ...execution, files };
}

function evaluatePending(
  stage: {
    advanceRule: string;
    approvalMode: string | null;
    definitionJson: Prisma.JsonValue;
    executionJson: Prisma.JsonValue;
  },
  options?: { ignoreApprovals?: boolean },
) {
  const definition = asDefinition(stage.definitionJson);
  const execution = asExecution(stage.executionJson);
  const blocking: string[] = [];
  let checklistDone = 0;
  let checklistTotal = 0;
  let formDone = 0;
  let formRequired = 0;
  let docsRequired = 0;
  let docsDone = 0;
  let approvalsDone = 0;
  let approvalsTotal = 0;

  for (const block of definition.blocks) {
    const config = block.configuration ?? {};
    if (block.blockType === 'CHECKLIST') {
      const items = Array.isArray(config.items) ? (config.items as Array<{ id: string; label?: string }>) : [];
      for (const item of items) {
        checklistTotal += 1;
        if (execution.checklist?.[`${block.id}:${item.id}`]) checklistDone += 1;
      }
    }
    if (block.blockType === 'FORM') {
      const questions = Array.isArray(config.questions)
        ? (config.questions as Array<{ id: string; required?: boolean; label?: string }>)
        : [];
      for (const question of questions) {
        const required = stage.advanceRule === 'ALL_REQUIREMENTS' || Boolean(question.required);
        if (!required && stage.advanceRule === 'OPTIONAL') continue;
        if (stage.advanceRule === 'APPROVAL' && !question.required) continue;
        formRequired += 1;
        const value = execution.answers?.[`${block.id}:${question.id}`];
        if (hasAnswer(value)) formDone += 1;
      }
    }
    if (block.blockType === 'FILE_UPLOAD') {
      const documents = Array.isArray(config.documents)
        ? (config.documents as Array<{ id: string; required?: boolean; title?: string }>)
        : [];
      for (const document of documents) {
        const required = stage.advanceRule === 'ALL_REQUIREMENTS' || Boolean(document.required);
        if (!required && stage.advanceRule !== 'ALL_REQUIREMENTS') continue;
        docsRequired += 1;
        const uploaded = (execution.files?.[`${block.id}:${document.id}`] ?? []).filter((file) => !file.deletedAt && !file.replacedAt);
        if (uploaded.length > 0) docsDone += 1;
      }
    }
    if (block.blockType === 'OBSERVATIONS' && Boolean(config.requireObservation)) {
      if (!(execution.observations && execution.observations.length > 0)) {
        if (stage.advanceRule !== 'OPTIONAL' || Boolean(config.requireObservation)) {
          blocking.push('Se exige registrar una observación.');
        }
      }
    }
  }

  const approvals = execution.approvals ?? [];
  approvalsTotal = approvals.length;
  approvalsDone = approvals.filter((item) => item.status === 'APPROVED').length;

  if (stage.advanceRule === 'ALL_REQUIREMENTS') {
    if (checklistTotal > checklistDone) blocking.push(`Checklist incompleto (${checklistDone}/${checklistTotal}).`);
    if (formRequired > formDone) blocking.push(`Formulario incompleto (${formDone}/${formRequired}).`);
    if (approvalsTotal > approvalsDone) blocking.push(`Aprobaciones pendientes (${approvalsDone}/${approvalsTotal}).`);
    if (docsRequired > docsDone) blocking.push(`Documentos obligatorios pendientes (${docsDone}/${docsRequired}).`);
  } else if (stage.advanceRule === 'APPROVAL') {
    if (approvalsTotal === 0) blocking.push('La regla exige aprobadores configurados.');
    if (!options?.ignoreApprovals && approvalsDone < approvalsTotal) blocking.push(`Faltan aprobaciones (${approvalsDone}/${approvalsTotal}).`);
    if (formRequired > formDone) blocking.push(`Campos obligatorios pendientes (${formDone}/${formRequired}).`);
    if (checklistTotal > checklistDone) blocking.push(`Checklist incompleto (${checklistDone}/${checklistTotal}).`);
    if (docsRequired > docsDone) blocking.push(`Documentos obligatorios pendientes (${docsDone}/${docsRequired}).`);
  } else if (stage.advanceRule === 'OPTIONAL') {
    if (formRequired > formDone) blocking.push(`Campos obligatorios pendientes (${formDone}/${formRequired}).`);
    if (docsRequired > docsDone) blocking.push(`Documentos obligatorios pendientes (${docsDone}/${docsRequired}).`);
  }
  if (options?.ignoreApprovals) {
    const withoutApprovals = blocking.filter((item) => !item.startsWith('Aprobaciones') && !item.startsWith('Faltan aprobaciones') && !item.startsWith('La regla exige aprobadores'));
    blocking.length = 0;
    blocking.push(...withoutApprovals);
  } else if (stage.advanceRule === 'ALL_REQUIREMENTS') {
    // approvals already counted above
  } else if (!options?.ignoreApprovals && stage.advanceRule !== 'APPROVAL' && approvalsTotal > approvalsDone) {
    blocking.push(`Aprobaciones pendientes (${approvalsDone}/${approvalsTotal}).`);
  }

  return {
    blocking,
    summary: {
      checklist: { done: checklistDone, total: checklistTotal },
      form: { done: formDone, total: formRequired },
      documents: { done: docsDone, total: docsRequired },
      approvals: { done: approvalsDone, total: approvalsTotal },
    },
  };
}

function dayText(value?: Date | null) {
  if (!value) return null;
  return value.toISOString().slice(0, 10);
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function isEditableStatus(status: string) {
  return status === 'IN_PROGRESS' || status === 'OBSERVED' || status === 'UNDER_REVIEW';
}

function hasAnswer(value: string | boolean | string[] | null | undefined) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.some((item) => String(item).trim() !== '');
  return String(value).trim() !== '';
}

function approvalSequence(stage: { definitionJson: Prisma.JsonValue }) {
  const definition = asDefinition(stage.definitionJson);
  const block = definition.blocks.find((item) => item.blockType === 'APPROVAL');
  const mode = String((block?.configuration as { sequence?: string; mode?: string } | undefined)?.sequence
    ?? (block?.configuration as { mode?: string } | undefined)?.mode
    ?? 'SEQUENTIAL');
  return mode === 'PARALLEL' ? 'PARALLEL' : 'SEQUENTIAL';
}

function submitActionFor(stage: { definitionJson: Prisma.JsonValue; executionJson: Prisma.JsonValue; advanceRule: string }) {
  const approvals = asExecution(stage.executionJson).approvals ?? [];
  const hasApproval = asDefinition(stage.definitionJson).blocks.some((block) => block.blockType === 'APPROVAL') || approvals.length > 0;
  if (hasApproval && approvals.some((item) => item.status !== 'APPROVED')) return 'REVIEW';
  return 'COMPLETE';
}

function lockReason(stage: { status: string; name: string }) {
  if (stage.status === 'PENDING') return 'La etapa está pendiente y se habilitará al completar la etapa anterior obligatoria.';
  if (stage.status === 'BLOCKED') return 'La etapa está bloqueada por una dependencia o aprobación pendiente.';
  if (stage.status === 'CANCELLED') return 'La etapa fue cancelada.';
  if (stage.status === 'COMPLETED') return 'La etapa está completada y se muestra en modo lectura.';
  return null;
}

function presentDeadline(stage: {
  definitionJson: Prisma.JsonValue;
  startedAt: Date | null;
  dueAt: Date | null;
  status: string;
}) {
  const deadline = asDefinition(stage.definitionJson).blocks.find((block) => block.blockType === 'DEADLINE');
  if (!deadline) return null;
  const config = deadline.configuration as { startDate?: string; endDate?: string; unit?: string };
  const unit = config.unit || 'CALENDAR_DAYS';
  const start = config.startDate || dayText(stage.startedAt);
  const end = config.endDate || dayText(stage.dueAt);
  const duration = durationBetween(start, end, unit);
  const overdue = Boolean(stage.dueAt && stage.status !== 'COMPLETED' && stage.dueAt.getTime() < Date.now());
  return {
    startDate: start,
    endDate: end,
    duration,
    unit,
    unitLabel: UNIT_LABELS[unit] ?? unit,
    remainingLabel: stage.dueAt ? remainingByUnit(stage, stage.dueAt.toISOString()) : 'Sin plazo configurado',
    statusLabel: !stage.dueAt ? 'Sin plazo configurado' : overdue ? 'Vencida' : stage.status === 'COMPLETED' ? 'Cumplido' : 'En plazo',
  };
}

function durationBetween(start: string | null, end: string | null, unit: string) {
  if (!start || !end) return null;
  const from = new Date(`${start}T00:00:00.000Z`);
  const to = new Date(`${end}T00:00:00.000Z`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return null;
  const days = Math.max(0, Math.round((to.getTime() - from.getTime()) / 86400000));
  if (unit === 'HOURS') return Math.max(1, days * 24);
  if (unit === 'WEEKS') return Math.max(1, Math.round(days / 7) || 1);
  if (unit === 'BUSINESS_DAYS') return Math.max(1, businessDaysBetween(from, to));
  return Math.max(1, days || 1);
}

function businessDaysBetween(from: Date, to: Date) {
  let count = 0;
  const cursor = new Date(from);
  while (cursor <= to) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

function remainingByUnit(
  stage: { definitionJson: Prisma.JsonValue; status: string; dueAt: Date | null },
  dueAt: string,
) {
  const unit = String((asDefinition(stage.definitionJson).blocks.find((block) => block.blockType === 'DEADLINE')?.configuration as { unit?: string } | undefined)?.unit ?? 'CALENDAR_DAYS');
  const diffMs = new Date(dueAt).getTime() - Date.now();
  if (stage.status === 'COMPLETED') return 'Etapa completada';
  if (unit === 'HOURS') {
    const hours = Math.ceil(diffMs / 3600000);
    if (hours < 0) return `${Math.abs(hours)} hora${Math.abs(hours) === 1 ? '' : 's'} de retraso`;
    if (hours === 0) return 'Vence en esta hora';
    return `${hours} hora${hours === 1 ? '' : 's'} restante${hours === 1 ? '' : 's'}`;
  }
  if (unit === 'BUSINESS_DAYS') {
    const days = businessDaysSigned(new Date(), new Date(dueAt));
    if (days < 0) return `${Math.abs(days)} día${Math.abs(days) === 1 ? '' : 's'} hábil${Math.abs(days) === 1 ? '' : 'es'} de retraso`;
    if (days === 0) return 'Vence hoy';
    return `${days} día${days === 1 ? '' : 's'} hábil${days === 1 ? '' : 'es'} restante${days === 1 ? '' : 's'}`;
  }
  if (unit === 'WEEKS') {
    const weeks = Math.ceil(diffMs / (7 * 86400000));
    if (weeks < 0) return `${Math.abs(weeks)} semana${Math.abs(weeks) === 1 ? '' : 's'} de retraso`;
    if (weeks === 0) return 'Vence esta semana';
    return `${weeks} semana${weeks === 1 ? '' : 's'} restante${weeks === 1 ? '' : 's'}`;
  }
  const days = Math.ceil(diffMs / 86400000);
  if (days < 0) return `${Math.abs(days)} día${Math.abs(days) === 1 ? '' : 's'} de retraso`;
  if (days === 0) return 'Vence hoy';
  return `${days} día${days === 1 ? '' : 's'} restante${days === 1 ? '' : 's'}`;
}

function businessDaysSigned(from: Date, to: Date) {
  const start = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()));
  const sign = end.getTime() >= start.getTime() ? 1 : -1;
  const cursor = new Date(sign > 0 ? start : end);
  const limit = sign > 0 ? end : start;
  let count = 0;
  while (cursor < limit) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
  }
  return count * sign;
}

function peopleFromStage(stage: { executionJson: Prisma.JsonValue; defaultResponsibleRole: string | null }) {
  return asExecution(stage.executionJson).people ?? [];
}

function presentExpedienteStage(
  stage: {
    id: string;
    sequence: number;
    name: string;
    description: string | null;
    defaultResponsibleRole: string | null;
    status: string;
    startedAt: Date | null;
    dueAt: Date | null;
    completedAt: Date | null;
    executionJson: Prisma.JsonValue;
    definitionJson: Prisma.JsonValue;
  },
  total: number,
) {
  const overdue = Boolean(stage.dueAt && !['COMPLETED', 'PENDING'].includes(stage.status) && stage.dueAt.getTime() < Date.now());
  const people = peopleFromStage(stage);
  return {
    id: stage.id,
    sequence: stage.sequence + 1,
    total,
    name: stage.name,
    description: stage.description,
    owner: people[0]?.name || stage.defaultResponsibleRole || 'Por asignar',
    status: overdue ? 'OVERDUE' : stage.status,
    rawStatus: stage.status,
    statusLabel: overdue ? 'Vencida' : STAGE_STATUS_LABELS[stage.status] ?? stage.status,
    startedAt: stage.startedAt?.toISOString() ?? null,
    dueAt: stage.dueAt?.toISOString() ?? null,
    completedAt: stage.completedAt?.toISOString() ?? null,
    lockReason: lockReason(stage),
    deadline: presentDeadline(stage),
  };
}

function presentEvent(event: {
  id: string;
  eventType: string;
  description: string;
  createdAt: Date;
  actor: { id: string; firstName: string; lastName: string };
}) {
  const name = `${event.actor.firstName} ${event.actor.lastName}`.trim();
  return {
    id: event.id,
    eventType: event.eventType,
    description: event.description,
    createdAt: event.createdAt.toISOString(),
    actor: { id: event.actor.id, name, initials: initials(name) },
  };
}

function formatDay(value: string) {
  const [y, m, d] = value.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : value;
}

function relativeDays(value: Date) {
  const days = Math.max(0, Math.floor((Date.now() - value.getTime()) / 86400000));
  if (days === 0) return 'Hoy';
  if (days === 1) return 'Hace 1 día';
  return `Hace ${days} días`;
}

function validateAnswers(
  stage: { definitionJson: Prisma.JsonValue },
  answers: Record<string, string | boolean | string[] | null>,
) {
  const errors: string[] = [];
  const definition = asDefinition(stage.definitionJson);
  for (const [key, value] of Object.entries(answers)) {
    if (value === null || value === undefined || value === '') continue;
    const [blockId, questionId] = key.split(':');
    const block = definition.blocks.find((item) => item.id === blockId && item.blockType === 'FORM');
    const questions = Array.isArray(block?.configuration.questions)
      ? (block!.configuration.questions as Array<{ id: string; label?: string; responseType?: string; options?: string[]; maxLength?: number; minLength?: number }>)
      : [];
    const question = questions.find((item) => item.id === questionId);
    if (!question) continue;
    const label = question.label || 'Campo';
    const type = question.responseType || 'TEXT';
    if (type === 'YES_NO' && typeof value !== 'boolean' && value !== 'true' && value !== 'false' && value !== 'Sí' && value !== 'No') {
      errors.push(`${label}: seleccione Sí o No.`);
    }
    if (type === 'OPTIONS' && typeof value === 'string' && question.options?.length && !question.options.includes(value)) {
      errors.push(`${label}: la opción no está permitida.`);
    }
    if (typeof value === 'string') {
      if (question.maxLength && value.length > question.maxLength) errors.push(`${label}: supera la longitud máxima.`);
      if (question.minLength && value.length < question.minLength) errors.push(`${label}: no alcanza la longitud mínima.`);
      if (type === 'EMAIL' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors.push(`${label}: correo inválido.`);
      if (type === 'URL' && !/^https?:\/\//i.test(value)) errors.push(`${label}: URL inválida.`);
      if ((type === 'NUMBER' || type === 'CURRENCY') && Number.isNaN(Number(value))) errors.push(`${label}: debe ser numérico.`);
      if (type === 'DATE' && Number.isNaN(new Date(value).getTime())) errors.push(`${label}: fecha inválida.`);
    }
  }
  return errors;
}

function findFileRequirement(stage: { definitionJson: Prisma.JsonValue }, blockId: string, requirementId: string) {
  const block = asDefinition(stage.definitionJson).blocks.find((item) => item.id === blockId && item.blockType === 'FILE_UPLOAD');
  if (!block) return null;
  const documents = Array.isArray(block.configuration.documents)
    ? (block.configuration.documents as Array<{ id: string; allowedExtensions?: string[]; maxFiles?: number; maxSizeMb?: number }>)
    : [];
  const document = documents.find((item) => item.id === requirementId);
  if (!document) return null;
  return {
    allowedExtensions: (document.allowedExtensions ?? []).map((item) => String(item).toUpperCase()),
    maxFiles: Math.max(1, Number(document.maxFiles) || 1),
  };
}

function findStoredFile(execution: ExecutionState, fileId: string) {
  for (const list of Object.values(execution.files ?? {})) {
    const found = list.find((file) => file.id === fileId);
    if (found) return found;
  }
  return null;
}

const STAGE_FILE_MAX_BYTES = 10 * 1024 * 1024;

function detectStageFile(originalName: string, mimeType: string, buffer: Buffer, allowedExtensions: string[]) {
  if (!buffer.length || buffer.length > STAGE_FILE_MAX_BYTES) return null;
  const extension = path.extname(originalName || '').replace('.', '').toUpperCase();
  if (allowedExtensions.length > 0 && !allowedExtensions.includes(extension) && !(extension === 'JPEG' && allowedExtensions.includes('JPG'))) {
    return null;
  }
  const pdf = buffer.subarray(0, 4).toString('utf8') === '%PDF';
  const zip = buffer[0] === 0x50 && buffer[1] === 0x4b;
  const ole = buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
  const jpg = buffer[0] === 0xff && buffer[1] === 0xd8;
  const png = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  if (extension === 'PDF' && pdf) return { extension: '.pdf', mimeType: 'application/pdf' };
  if (extension === 'DOCX' && zip) return { extension: '.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  if (extension === 'XLSX' && zip) return { extension: '.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  if (extension === 'ZIP' && zip) return { extension: '.zip', mimeType: 'application/zip' };
  if (extension === 'DOC' && ole) return { extension: '.doc', mimeType: 'application/msword' };
  if (extension === 'XLS' && ole) return { extension: '.xls', mimeType: 'application/vnd.ms-excel' };
  if ((extension === 'JPG' || extension === 'JPEG') && jpg) return { extension: '.jpg', mimeType: 'image/jpeg' };
  if (extension === 'PNG' && png) return { extension: '.png', mimeType: 'image/png' };
  if (mimeType && allowedExtensions.length === 0) return { extension: path.extname(originalName || '').toLowerCase() || '.bin', mimeType };
  return null;
}
