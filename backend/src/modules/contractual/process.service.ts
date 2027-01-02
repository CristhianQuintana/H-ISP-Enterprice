import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import { lookupFactiliza } from '../personnel/factiliza-client';
import type { ContractualProcessDto } from './contractual.dto';
import { FollowUpService } from './follow-up.service';

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

const COUNTERPARTY_LABELS: Record<string, string> = {
  COMPANY: 'Empresa contraparte',
  PERSON: 'Persona natural',
  PUBLIC_ENTITY: 'Entidad pública',
};

const PRIORITY_LABELS: Record<string, string> = {
  LOW: 'Baja',
  NORMAL: 'Normal',
  HIGH: 'Alta',
  URGENT: 'Urgente',
};

const VISUAL_LABELS: Record<string, string> = {
  DRAFT: 'Borrador',
  IN_PROGRESS: 'En proceso',
  PENDING_ACTION: 'Pendiente de acción',
  DELAYED: 'Con retraso',
  READY_TO_FORMALIZE: 'Listo para formalizar',
};

const STAGE_LABELS: Record<string, string> = {
  PENDING: 'Pendiente',
  IN_PROGRESS: 'En curso',
  UNDER_REVIEW: 'En curso',
  OBSERVED: 'Pendiente',
  COMPLETED: 'Completada',
  BLOCKED: 'Bloqueada',
  CANCELLED: 'Bloqueada',
};

type StageRow = {
  id: string;
  sequence: number;
  name: string;
  status: string;
  startedAt: Date | null;
  dueAt: Date | null;
  completedAt: Date | null;
  defaultResponsibleRole: string | null;
  definitionJson: Prisma.JsonValue;
  executionJson: Prisma.JsonValue;
};

@Injectable()
export class ProcessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly followUp: FollowUpService,
    private readonly config: AppConfigService,
  ) {}

  async summary(actor: ActorContext, query: { companyId?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'contracts.view');
    const rows = await this.loadScoped(actor, query.companyId);
    const presented = rows.map((row) => this.presentListItem(row));
    return {
      kpis: {
        active: presented.filter((item) => item.recordStatus !== 'DRAFT' && item.visualStatus !== 'READY_TO_FORMALIZE').length,
        waitingAction: presented.filter((item) => item.visualStatus === 'PENDING_ACTION').length,
        delayed: presented.filter((item) => item.visualStatus === 'DELAYED').length,
        readyToFormalize: presented.filter((item) => item.visualStatus === 'READY_TO_FORMALIZE').length,
      },
      flows: uniqueFlows(presented),
    };
  }

  async list(
    actor: ActorContext,
    query: { companyId?: string; q?: string; status?: string; flowTemplateId?: string; page?: string; pageSize?: string },
  ) {
    if (query.companyId) this.assert(actor, query.companyId, 'contracts.view');
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 12));
    const rows = await this.loadScoped(actor, query.companyId, query.q, query.flowTemplateId);
    let items = rows.map((row) => this.presentListItem(row));
    if (query.status) items = items.filter((item) => item.visualStatus === query.status);
    const total = items.length;
    const sliced = items.slice((page - 1) * pageSize, page * pageSize);
    return {
      items: sliced,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
  }

  async get(actor: ActorContext, id: string) {
    const row = await this.processOrThrow(actor, id, 'contracts.view');
    return this.presentDetail(row);
  }

  async remove(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.processOrThrow(actor, id, 'contracts.manage');
    await this.prisma.contractualProcess.update({
      where: { id },
      data: { deletedAt: new Date(), updatedByUserId: actor.userId },
    });
    await this.audit(meta, actor, 'contractual_processes.deleted', id, current.companyId, { code: current.code });
    return { status: 'deleted' as const };
  }

  async create(actor: ActorContext, input: ContractualProcessDto, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'contracts.manage');
    this.validate(input);
    await this.assertActiveCompany(input.companyId);
    const template = await this.resolveTemplate(input.flowTemplateId, input.flowTemplateVersionId);
    const owners = await this.resolveOwners(input.companyId, input.initialOwnerIds ?? []);
    const asDraft = Boolean(input.asDraft);
    if (!asDraft && !input.confirmedPrecontract) {
      throw new AppError('INVALID_PROCESS', 'Debe confirmar que se creará un proceso precontractual, no un contrato formal.', 400);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const code = await this.nextCode(tx);
      const process = await tx.contractualProcess.create({
        data: {
          companyId: input.companyId,
          code,
          recordStatus: asDraft ? 'DRAFT' : 'OPEN',
          counterpartyType: input.counterpartyType,
          counterpartyName: input.counterpartyName.trim(),
          documentNumber: input.documentNumber.trim(),
          contactName: clean(input.contactName),
          contactEmail: clean(input.contactEmail),
          contactPhone: clean(input.contactPhone),
          objectDescription: input.objectDescription.trim(),
          initialNotes: clean(input.initialNotes),
          priority: input.priority,
          startDate: day(input.startDate)!,
          flowTemplateId: template.id,
          flowTemplateVersionId: template.versionId,
          flowLinkedAt: new Date(),
          flowStatusAtLink: template.status,
          currentOwnerLabel: owners[0]?.name ?? null,
          createdByUserId: actor.userId,
          owners: {
            create: owners.map((owner) => ({ employeeId: owner.id })),
          },
        },
      });
      if (!asDraft) {
        await this.followUp.createInstanceForContract(tx, {
          processId: process.id,
          flowTemplateId: template.id,
          flowTemplateVersionId: template.versionId,
          actorUserId: actor.userId,
          initialPeople: owners,
        });
        await tx.contractFlowEvent.create({
          data: {
            instanceId: (await tx.contractFlowInstance.findUniqueOrThrow({ where: { processId: process.id } })).id,
            eventType: 'PROCESS_CREATED',
            description: `Proceso ${code} registrado como precontractual.`,
            actorUserId: actor.userId,
          },
        });
      }
      return process;
    });

    await this.audit(meta, actor, asDraft ? 'contractual_processes.drafted' : 'contractual_processes.created', created.id, created.companyId, {
      code: created.code,
    });
    return this.get(actor, created.id);
  }

  async searchCounterparties(actor: ActorContext, query: { companyId?: string; q?: string }) {
    if (!query.companyId) throw new AppError('INVALID_PROCESS', 'Seleccione la empresa responsable.', 400);
    this.assert(actor, query.companyId, 'contracts.view');
    const q = query.q?.trim();
    if (!q) return [];
    const [customers, suppliers] = await Promise.all([
      this.prisma.customer.findMany({
        where: {
          companyId: query.companyId,
          deletedAt: null,
          OR: [
            { displayName: { contains: q, mode: 'insensitive' } },
            { documentNumber: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 8,
        select: { id: true, displayName: true, documentType: true, documentNumber: true, email: true, phone: true, customerType: true },
      }),
      this.prisma.supplier.findMany({
        where: {
          companyId: query.companyId,
          deletedAt: null,
          OR: [
            { legalName: { contains: q, mode: 'insensitive' } },
            { tradeName: { contains: q, mode: 'insensitive' } },
            { taxId: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 8,
        select: { id: true, legalName: true, tradeName: true, taxId: true, email: true, phone: true, contactName: true, personType: true },
      }),
    ]);
    return [
      ...customers.map((row) => ({
        id: row.id,
        source: 'CUSTOMER',
        name: row.displayName,
        documentNumber: row.documentNumber,
        documentType: row.documentType,
        contactName: null as string | null,
        email: row.email,
        phone: row.phone,
        counterpartyType: row.customerType === 'CORPORATE' ? 'COMPANY' : 'PERSON',
      })),
      ...suppliers.map((row) => ({
        id: row.id,
        source: 'SUPPLIER',
        name: row.tradeName || row.legalName,
        documentNumber: row.taxId || '',
        documentType: row.taxId ? 'RUC' : 'DOC',
        contactName: row.contactName,
        email: row.email,
        phone: row.phone,
        counterpartyType: row.personType === 'NATURAL' ? 'PERSON' : 'COMPANY',
      })),
    ];
  }

  async searchFlows(actor: ActorContext, query: { companyId?: string; q?: string }) {
    if (!query.companyId || typeof query.companyId !== 'string' || !/^[0-9a-f-]{36}$/i.test(query.companyId)) {
      throw new AppError('INVALID_PROCESS', 'Seleccione la empresa responsable.', 400);
    }
    this.assert(actor, query.companyId, 'contracts.manage');
    await this.assertActiveCompany(query.companyId);
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const q = normalize(typeof query.q === 'string' ? query.q : '');
    const labels: Record<string, string> = {
      DIRECT_PURCHASE: 'Compra directa',
      CONTRACTING: 'Contrataciones',
      TENDER: 'Licitaciones',
    };
    // Las plantillas de flujo son un catálogo compartido entre las empresas de la plataforma.
    const rows = await this.prisma.flowTemplate.findMany({
      where: {
        deletedAt: null,
        status: 'PUBLISHED',
        versions: { some: { status: 'PUBLISHED' } },
      },
      include: {
        versions: {
          where: { status: 'PUBLISHED' },
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    const unique = new Map<string, {
      id: string; code: string; name: string; flowTypeLabel: string; status: string;
      statusLabel: string; versionId: string; versionNumber: number;
    }>();
    for (const row of rows) {
      const version = row.versions[0];
      if (!version || unique.has(row.id)) continue;
      const code = flowCode(row.id);
      const flowTypeLabel = labels[row.flowType] ?? row.flowType;
      if (q && !normalize(`${row.name} ${code} ${flowTypeLabel}`).includes(q)) continue;
      unique.set(row.id, {
        id: row.id,
        code,
        name: row.name,
        flowTypeLabel,
        status: row.status,
        statusLabel: 'Publicado',
        versionId: version.id,
        versionNumber: version.versionNumber,
      });
    }
    const drafts = await this.prisma.flowTemplate.findMany({
      where: { deletedAt: null, status: 'DRAFT' },
      select: { id: true, name: true },
    });
    const draftCount = drafts.filter((row) => !q || normalize(`${row.name} ${flowCode(row.id)}`).includes(q)).length;
    return { items: [...unique.values()].slice(0, 50), draftCount };
  }

  private async assertActiveCompany(companyId: string) {
    const company = await this.prisma.company.findUnique({ where: { id: companyId }, select: { isActive: true } });
    if (!company?.isActive) {
      throw new AppError('INVALID_PROCESS', 'La empresa seleccionada no está activa o no existe.', 400);
    }
  }

  async searchStaff(actor: ActorContext, query: { companyId?: string; q?: string }) {
    if (!query.companyId) throw new AppError('INVALID_PROCESS', 'Seleccione la empresa responsable.', 400);
    this.assert(actor, query.companyId, 'contracts.view');
    const q = query.q?.trim();
    const rows = await this.prisma.employee.findMany({
      where: {
        companyId: query.companyId,
        deletedAt: null,
        employmentStatus: 'ACTIVE',
        ...(q
          ? {
              OR: [
                { firstName: { contains: q, mode: 'insensitive' } },
                { lastName: { contains: q, mode: 'insensitive' } },
                { jobTitle: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      take: 12,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select: { id: true, firstName: true, lastName: true, jobTitle: true, department: true, area: { select: { name: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      name: `${row.firstName} ${row.lastName}`.trim(),
      jobTitle: row.jobTitle,
      area: row.area?.name || row.department || null,
    }));
  }

  async lookupDocument(actor: ActorContext, kind: 'dni' | 'ruc', number: string, meta: RequestMeta) {
    if (!this.permissionAnywhere(actor, 'contracts.manage') && !this.permissionAnywhere(actor, 'contracts.view')) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para consultar documentos.', 403);
    }
    const pattern = kind === 'dni' ? /^\d{8}$/ : /^\d{11}$/;
    if (!pattern.test(number)) {
      throw new AppError('INVALID_DOCUMENT', kind === 'dni' ? 'El DNI debe contener exactamente 8 dígitos.' : 'El RUC debe contener exactamente 11 dígitos.', 400);
    }
    const factiliza = this.config.values.factiliza;
    const result = await lookupFactiliza(factiliza.baseUrl, factiliza.token, factiliza.timeoutMs, kind, number);
    await this.audit(meta, actor, 'contractual_processes.lookup', actor.userId, actor.activeCompanyId, { source: kind });
    return result;
  }

  private async loadScoped(actor: ActorContext, companyId?: string, q?: string, flowTemplateId?: string) {
    const term = q?.trim();
    return this.prisma.contractualProcess.findMany({
      where: {
        deletedAt: null,
        ...this.companyScope(actor, companyId),
        ...(flowTemplateId ? { flowTemplateId } : {}),
        ...(term
          ? {
              OR: [
                { code: { contains: term, mode: 'insensitive' } },
                { counterpartyName: { contains: term, mode: 'insensitive' } },
                { documentNumber: { contains: term, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: this.include(),
      orderBy: { createdAt: 'desc' },
    });
  }

  private include() {
    return {
      company: { select: { id: true, legalName: true, tradeName: true } },
      flowTemplate: { select: { id: true, name: true, status: true, currentVersion: true } },
      flowTemplateVersion: {
        select: {
          id: true,
          versionNumber: true,
          status: true,
          stages: { select: { id: true, blocks: { select: { id: true } } } },
        },
      },
      createdBy: { select: { id: true, firstName: true, lastName: true } },
      owners: {
        include: {
          employee: { select: { id: true, firstName: true, lastName: true, jobTitle: true, department: true, area: { select: { name: true } } } },
        },
      },
      flowInstance: {
        include: {
          stages: { orderBy: { sequence: 'asc' as const } },
          events: {
            orderBy: { createdAt: 'desc' as const },
            take: 20,
            include: { actor: { select: { firstName: true, lastName: true } } },
          },
        },
      },
    } satisfies Prisma.ContractualProcessInclude;
  }

  private presentListItem(row: Awaited<ReturnType<ProcessService['loadScoped']>>[number]) {
    const progress = computeProgress(row.flowInstance?.stages ?? [], row.recordStatus);
    return {
      id: row.id,
      code: row.code,
      recordStatus: row.recordStatus,
      visualStatus: progress.visualStatus,
      visualStatusLabel: VISUAL_LABELS[progress.visualStatus] ?? progress.visualStatus,
      counterpartyName: row.counterpartyName,
      counterpartyType: row.counterpartyType,
      counterpartyTypeLabel: COUNTERPARTY_LABELS[row.counterpartyType] ?? row.counterpartyType,
      documentNumber: row.documentNumber,
      flow: {
        id: row.flowTemplate.id,
        name: row.flowTemplate.name,
        stagesCount: row.flowTemplateVersion.stages.length,
      },
      currentStageName: progress.currentStageName,
      currentStageNumber: progress.currentStageNumber,
      stagesTotal: progress.stagesTotal,
      progressPercent: progress.percent,
      currentOwner: progress.currentOwner || row.currentOwnerLabel || 'Por asignar',
      nextDueAt: progress.nextDueAt,
      startDate: dayText(row.startDate),
      nextAction: progress.nextAction,
    };
  }

  private presentDetail(row: Awaited<ReturnType<ProcessService['processOrThrow']>>) {
    const list = this.presentListItem(row);
    const stages = row.flowInstance?.stages ?? [];
    const progress = computeProgress(stages, row.recordStatus);
    const current = stages.find((stage) => ['IN_PROGRESS', 'UNDER_REVIEW', 'OBSERVED'].includes(stage.status)) ?? null;
    const completed = stages.filter((stage) => stage.status === 'COMPLETED').length;
    const pending = stages.filter((stage) => stage.status === 'PENDING').length;
    const inProgress = stages.filter((stage) => ['IN_PROGRESS', 'UNDER_REVIEW', 'OBSERVED'].includes(stage.status)).length;
    const blocksCount = row.flowTemplateVersion.stages.reduce((sum, stage) => sum + stage.blocks.length, 0);
    const initialOwners = row.owners.map((owner) => ({
      id: owner.employee.id,
      name: `${owner.employee.firstName} ${owner.employee.lastName}`.trim(),
      jobTitle: owner.employee.jobTitle,
      area: owner.employee.area?.name || owner.employee.department || null,
    }));
    const currentPeople = current ? peopleOf(current) : [];
    const participants = uniquePeople([
      ...initialOwners,
      ...stages.flatMap((stage) => peopleOf(stage)),
    ]);

    return {
      ...list,
      general: {
        code: row.code,
        visualStatusLabel: list.visualStatusLabel,
        companyName: row.company.tradeName || row.company.legalName,
        counterpartyName: row.counterpartyName,
        counterpartyTypeLabel: list.counterpartyTypeLabel,
        documentNumber: row.documentNumber,
        contactName: row.contactName,
        contactEmail: row.contactEmail,
        contactPhone: row.contactPhone,
        objectDescription: row.objectDescription,
        initialNotes: row.initialNotes,
        priorityLabel: PRIORITY_LABELS[row.priority] ?? row.priority,
        createdByName: `${row.createdBy.firstName} ${row.createdBy.lastName}`.trim(),
        createdAt: row.createdAt.toISOString(),
      },
      flow: {
        id: row.flowTemplate.id,
        name: row.flowTemplate.name,
        stagesCount: stages.length || row.flowTemplateVersion.stages.length,
        code: flowCode(row.flowTemplate.id) as string | null,
        versionNumber: row.flowTemplateVersion.versionNumber,
        statusAtLink: row.flowStatusAtLink,
        linkedAt: row.flowLinkedAt.toISOString(),
        stagesTotal: stages.length || row.flowTemplateVersion.stages.length,
        blocksCount,
        completed,
        pending,
        inProgress,
      },
      progress: {
        currentStageName: progress.currentStageName,
        currentStageNumber: progress.currentStageNumber,
        stagesTotal: progress.stagesTotal,
        percent: progress.percent,
        startDate: dayText(row.startDate),
        currentDueAt: progress.nextDueAt,
        remainingLabel: remainingLabel(progress.nextDueAt, progress.visualStatus),
        currentOwner: list.currentOwner,
        nextAction: progress.nextAction,
      },
      stages: stages.map((stage) => {
        const overdue = Boolean(stage.dueAt && stage.status !== 'COMPLETED' && stage.dueAt.getTime() < Date.now());
        const visual = overdue && stage.status !== 'PENDING' ? 'Vencida' : STAGE_LABELS[stage.status] ?? stage.status;
        return {
          id: stage.id,
          sequence: stage.sequence + 1,
          name: stage.name,
          status: overdue && stage.status !== 'COMPLETED' && stage.status !== 'PENDING' ? 'OVERDUE' : stage.status,
          statusLabel: visual,
          owners: peopleOf(stage).map((person) => person.name).join(', ') || stage.defaultResponsibleRole || 'Por asignar',
          startedAt: stage.startedAt?.toISOString() ?? null,
          dueAt: stage.dueAt?.toISOString() ?? null,
          completedAt: stage.completedAt?.toISOString() ?? null,
          current: current?.id === stage.id,
        };
      }),
      owners: {
        initial: initialOwners,
        current: currentPeople.length > 0
          ? currentPeople
          : list.currentOwner !== 'Por asignar'
            ? [{ id: 'current', name: list.currentOwner, jobTitle: null, area: null }]
            : [],
        participants,
      },
      dates: {
        createdAt: row.createdAt.toISOString(),
        startDate: dayText(row.startDate),
        currentStageStartedAt: current?.startedAt?.toISOString() ?? null,
        nextDueAt: progress.nextDueAt,
        updatedAt: row.updatedAt.toISOString(),
        completedAt: row.flowInstance?.completedAt?.toISOString() ?? null,
      },
      activity: (row.flowInstance?.events ?? []).map((event) => ({
        id: event.id,
        action: event.description,
        userName: `${event.actor.firstName} ${event.actor.lastName}`.trim(),
        createdAt: event.createdAt.toISOString(),
      })),
    };
  }

  private validate(input: ContractualProcessDto) {
    if (!input.counterpartyName?.trim()) throw new AppError('INVALID_PROCESS', 'La razón social o nombre es obligatorio.', 400);
    if (!input.documentNumber?.trim()) throw new AppError('INVALID_PROCESS', 'El RUC o DNI es obligatorio.', 400);
    if (!input.objectDescription?.trim()) throw new AppError('INVALID_PROCESS', 'El objeto del proceso es obligatorio.', 400);
    if (!input.startDate) throw new AppError('INVALID_PROCESS', 'La fecha de inicio es obligatoria.', 400);
    if (!input.flowTemplateId) throw new AppError('INVALID_PROCESS', 'Debe vincular un flujo contractual publicado.', 400);
    if (input.counterpartyType === 'PERSON' && !/^\d{8}$/.test(input.documentNumber.trim())) {
      throw new AppError('INVALID_PROCESS', 'El DNI debe contener exactamente 8 dígitos.', 400);
    }
    if (input.counterpartyType !== 'PERSON' && !/^\d{11}$/.test(input.documentNumber.trim())) {
      throw new AppError('INVALID_PROCESS', 'El RUC debe contener exactamente 11 dígitos.', 400);
    }
  }

  private async resolveTemplate(templateId: string, versionId?: string | null) {
    const template = await this.prisma.flowTemplate.findFirst({
      where: { id: templateId, deletedAt: null },
      include: {
        versions: { where: { status: 'PUBLISHED' }, orderBy: { versionNumber: 'desc' }, take: 1 },
      },
    });
    if (!template || template.status !== 'PUBLISHED' || template.versions.length === 0) {
      throw new AppError('INVALID_FLOW', 'Solo se pueden vincular flujos publicados.', 400);
    }
    const published = template.versions[0]!;
    if (versionId && versionId !== published.id) {
      const requested = await this.prisma.flowTemplateVersion.findFirst({
        where: { id: versionId, templateId, status: 'PUBLISHED' },
      });
      if (!requested) throw new AppError('INVALID_FLOW', 'La versión del flujo no está publicada.', 400);
      return { id: template.id, versionId: requested.id, status: template.status };
    }
    return { id: template.id, versionId: published.id, status: template.status };
  }

  private async resolveOwners(companyId: string, ids: string[]) {
    if (ids.length === 0) return [] as Array<{ id: string; name: string; area: string | null }>;
    const rows = await this.prisma.employee.findMany({
      where: { id: { in: ids }, companyId, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, department: true, area: { select: { name: true } } },
    });
    if (rows.length !== ids.length) {
      throw new AppError('INVALID_PROCESS', 'Uno o más responsables no pertenecen a la empresa seleccionada.', 400);
    }
    return rows.map((row) => ({
      id: row.id,
      name: `${row.firstName} ${row.lastName}`.trim(),
      area: row.area?.name || row.department || null,
    }));
  }

  private async nextCode(tx: Prisma.TransactionClient) {
    const year = new Date().getFullYear();
    const prefix = `PC-${year}-`;
    const last = await tx.contractualProcess.findFirst({
      where: { code: { startsWith: prefix } },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const next = last ? Number(last.code.slice(prefix.length)) + 1 : 1;
    return `${prefix}${String(next).padStart(4, '0')}`;
  }

  private async processOrThrow(actor: ActorContext, id: string, permission: string) {
    const row = await this.prisma.contractualProcess.findFirst({
      where: { id, deletedAt: null },
      include: this.include(),
    });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, permission, row.companyId)) {
      throw new AppError('NOT_FOUND', 'El proceso contractual no existe.', 404);
    }
    return row;
  }

  private companyScope(actor: ActorContext, companyId?: string): Prisma.ContractualProcessWhereInput {
    if (companyId) return { companyId };
    if (isGeneralAdministrator(actor)) return {};
    return { companyId: { in: actor.memberships.map((membership) => membership.companyId) } };
  }

  private assert(actor: ActorContext, companyId: string, permission: string) {
    if (!canAccessCompany(actor, companyId) || !hasPermission(actor, permission, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para esta operación.', 403);
    }
  }

  private permissionAnywhere(actor: ActorContext, permission: string) {
    if (isGeneralAdministrator(actor)) return true;
    return actor.memberships.some((membership) => hasPermission(actor, permission, membership.companyId))
      || hasPermission(actor, permission, null);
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
        entityType: 'contractual_process',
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

function flowCode(id: string): string {
  return `FLU-${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

function computeProgress(stages: StageRow[], recordStatus: string) {
  if (recordStatus === 'DRAFT') {
    return {
      visualStatus: 'DRAFT',
      currentStageName: 'Borrador',
      currentStageNumber: 0,
      stagesTotal: stages.length,
      percent: 0,
      currentOwner: null as string | null,
      nextDueAt: null as string | null,
      nextAction: 'Completar el registro e iniciar el flujo',
    };
  }
  const total = stages.length;
  const completed = stages.filter((stage) => stage.status === 'COMPLETED');
  const current = stages.find((stage) => ['IN_PROGRESS', 'UNDER_REVIEW', 'OBSERVED'].includes(stage.status)) ?? null;
  const weights = stages.map((stage) => stageWeight(stage));
  const totalWeight = weights.reduce((sum, value) => sum + value, 0) || total || 1;
  let doneWeight = 0;
  stages.forEach((stage, index) => {
    if (stage.status === 'COMPLETED') doneWeight += weights[index] ?? 1;
    else if (current && stage.id === current.id) doneWeight += (weights[index] ?? 1) * stagePartial(stage);
  });
  const percent = total === 0 ? 0 : Math.min(100, Math.round((doneWeight / totalWeight) * 100));
  const ready = total > 0 && completed.length === total;
  const delayed = Boolean(current?.dueAt && current.dueAt.getTime() < Date.now());
  const owner = current ? peopleOf(current)[0]?.name || current.defaultResponsibleRole || null : null;
  const pendingAction = !ready && (!current || !owner || ['UNDER_REVIEW', 'OBSERVED'].includes(current.status));
  const visualStatus = ready
    ? 'READY_TO_FORMALIZE'
    : delayed
      ? 'DELAYED'
      : pendingAction
        ? 'PENDING_ACTION'
        : 'IN_PROGRESS';
  return {
    visualStatus,
    currentStageName: ready ? 'Flujo completado' : current?.name || 'Sin etapa activa',
    currentStageNumber: ready ? total : current ? current.sequence + 1 : 0,
    stagesTotal: total,
    percent: ready ? 100 : percent,
    currentOwner: owner,
    nextDueAt: current?.dueAt?.toISOString() ?? null,
    nextAction: ready
      ? 'Convertir en contrato'
      : current
        ? `Continuar etapa: ${current.name}`
        : 'Asignar responsable e iniciar la etapa',
  };
}

function stageWeight(stage: StageRow) {
  const definition = asDefinition(stage.definitionJson);
  let weight = 0;
  for (const block of definition.blocks) {
    const config = block.configuration ?? {};
    if (block.blockType === 'CHECKLIST' && Array.isArray(config.items)) weight += config.items.length;
    else if (block.blockType === 'FORM' && Array.isArray(config.questions)) weight += config.questions.length;
    else if (block.blockType === 'FILE_UPLOAD' && Array.isArray(config.documents)) weight += config.documents.length;
    else if (block.blockType === 'APPROVAL') weight += 1;
  }
  return Math.max(1, weight);
}

function stagePartial(stage: StageRow) {
  const definition = asDefinition(stage.definitionJson);
  const execution = asExecution(stage.executionJson);
  let total = 0;
  let done = 0;
  for (const block of definition.blocks) {
    const config = block.configuration ?? {};
    if (block.blockType === 'CHECKLIST' && Array.isArray(config.items)) {
      for (const item of config.items as Array<{ id: string }>) {
        total += 1;
        if (execution.checklist?.[`${block.id}:${item.id}`]) done += 1;
      }
    }
    if (block.blockType === 'FORM' && Array.isArray(config.questions)) {
      for (const question of config.questions as Array<{ id: string }>) {
        total += 1;
        const value = execution.answers?.[`${block.id}:${question.id}`];
        if (value !== null && value !== undefined && String(value).trim() !== '') done += 1;
      }
    }
  }
  return total === 0 ? 0 : done / total;
}

function peopleOf(stage: StageRow) {
  const execution = asExecution(stage.executionJson);
  return (execution.people ?? []).map((person) => ({
    id: person.id,
    name: person.name,
    jobTitle: null as string | null,
    area: person.area ?? null,
  }));
}

function uniquePeople(people: Array<{ id: string; name: string; jobTitle: string | null; area: string | null }>) {
  const seen = new Set<string>();
  return people.filter((person) => {
    const key = person.id || person.name;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function uniqueFlows(items: Array<{ flow: { id: string; name: string } }>) {
  const map = new Map<string, string>();
  for (const item of items) map.set(item.flow.id, item.flow.name);
  return [...map.entries()].map(([id, name]) => ({ id, name }));
}

function remainingLabel(dueAt: string | null, status: string) {
  if (!dueAt) return 'Sin vencimiento configurado';
  const diff = Math.ceil((new Date(dueAt).getTime() - Date.now()) / 86400000);
  if (status === 'READY_TO_FORMALIZE') return 'Flujo completado';
  if (diff < 0) return `${Math.abs(diff)} día${Math.abs(diff) === 1 ? '' : 's'} de retraso`;
  if (diff === 0) return 'Vence hoy';
  return `${diff} día${diff === 1 ? '' : 's'} restante${diff === 1 ? '' : 's'}`;
}

function asDefinition(value: Prisma.JsonValue): { blocks: Array<{ id: string; blockType: string; configuration: Record<string, unknown> }> } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { blocks: [] };
  const blocks = Array.isArray((value as { blocks?: unknown }).blocks)
    ? ((value as { blocks: Array<{ id: string; blockType: string; configuration: Record<string, unknown> }> }).blocks)
    : [];
  return { blocks };
}

function asExecution(value: Prisma.JsonValue): {
  answers?: Record<string, string | boolean | null>;
  checklist?: Record<string, boolean>;
  people?: Array<{ id: string; name: string; area?: string | null }>;
} {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as {
    answers?: Record<string, string | boolean | null>;
    checklist?: Record<string, boolean>;
    people?: Array<{ id: string; name: string; area?: string | null }>;
  };
}

function clean(value?: string | null) {
  const text = value?.trim();
  return text ? text : null;
}

function day(value?: string | null) {
  if (!value?.trim()) return null;
  const parsed = new Date(`${value.trim()}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) throw new AppError('INVALID_DATE', 'Fecha inválida.', 400);
  return parsed;
}

function dayText(value?: Date | null) {
  if (!value) return null;
  return value.toISOString().slice(0, 10);
}
