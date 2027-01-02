import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import type { CommercialContractDto, FlowBuilderSaveDto, FlowStageDto, FlowTemplateDto, FlowTemplateUpdateDto } from './contractual.dto';
import { FollowUpService } from './follow-up.service';

const CONTRACT_FILE_MAX_BYTES = 10 * 1024 * 1024;
const CONTRACT_FILE_MAX_COUNT = 3;

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

/** Umbral preventivo de vencimiento (días). Configurable en un solo lugar. */
export const CONTRACT_EXPIRING_THRESHOLD_DAYS = 45;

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

@Injectable()
export class ContractualService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly followUp: FollowUpService,
    private readonly config: AppConfigService,
  ) {}

  // --- Contratos comerciales ---

  async listContracts(
    actor: ActorContext,
    query: {
      companyId?: string;
      q?: string;
      status?: string;
      documentType?: string;
      page?: string;
      pageSize?: string;
    },
  ) {
    if (query.companyId) this.assert(actor, query.companyId, 'contracts.view');
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const where = this.contractWhere(actor, query);
    const [total, rows] = await Promise.all([
      this.prisma.commercialContract.count({ where }),
      this.prisma.commercialContract.findMany({
        where,
        include: this.contractInclude(),
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      items: rows.map((row) => presentContract(row)),
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
      expiringThresholdDays: CONTRACT_EXPIRING_THRESHOLD_DAYS,
    };
  }

  async contractSummary(actor: ActorContext, query: { companyId?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'contracts.view');
    const scope = { deletedAt: null, ...this.companyScope(actor, query.companyId) };
    const today = startOfDay(new Date());
    const threshold = addDays(today, CONTRACT_EXPIRING_THRESHOLD_DAYS);
    const day90 = addDays(today, 90);

    const [total, active, deactivated, terminated, activeRows, byCompany] = await Promise.all([
      this.prisma.commercialContract.count({ where: scope }),
      this.prisma.commercialContract.count({ where: { ...scope, status: 'ACTIVE' } }),
      this.prisma.commercialContract.count({ where: { ...scope, status: 'DEACTIVATED' } }),
      this.prisma.commercialContract.count({ where: { ...scope, status: 'TERMINATED' } }),
      this.prisma.commercialContract.findMany({
        where: { ...scope, status: 'ACTIVE' },
        select: { expirationDate: true },
      }),
      this.prisma.commercialContract.groupBy({
        by: ['companyId'],
        where: scope,
        _count: { _all: true },
      }),
    ]);

    let overdue = 0;
    let expiring = 0;
    let between46And90 = 0;
    let over90 = 0;
    let withoutExpiration = 0;

    for (const row of activeRows) {
      if (!row.expirationDate) {
        withoutExpiration += 1;
        continue;
      }
      const exp = startOfDay(row.expirationDate);
      if (exp < today) overdue += 1;
      else if (exp <= threshold) expiring += 1;
      else if (exp <= day90) between46And90 += 1;
      else over90 += 1;
    }

    const companyIds = byCompany.map((item) => item.companyId);
    const companies = companyIds.length
      ? await this.prisma.company.findMany({
          where: { id: { in: companyIds } },
          select: { id: true, legalName: true, tradeName: true, code: true },
        })
      : [];
    const companyMap = new Map(companies.map((company) => [company.id, company]));

    return {
      expiringThresholdDays: CONTRACT_EXPIRING_THRESHOLD_DAYS,
      kpis: {
        total,
        active,
        expiring,
        inactive: deactivated + terminated,
      },
      maturity: {
        activeTotal: activeRows.length,
        overdue,
        expiring,
        between46And90,
        over90,
        withoutExpiration,
        attentionRequired: overdue + expiring,
      },
      byCompany: byCompany
        .map((item) => {
          const company = companyMap.get(item.companyId);
          return {
            companyId: item.companyId,
            name: company?.tradeName || company?.legalName || 'Empresa',
            code: company?.code ?? '',
            count: item._count._all,
          };
        })
        .sort((a, b) => b.count - a.count),
    };
  }

  async getContract(actor: ActorContext, id: string) {
    const row = await this.contractOrThrow(actor, id, 'contracts.view');
    return presentContract(row);
  }

  async deleteContract(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.contractOrThrow(actor, id, 'contracts.manage');
    await this.prisma.commercialContract.update({
      where: { id },
      data: { deletedAt: new Date(), updatedByUserId: actor.userId },
    });
    await this.audit(meta, actor, 'commercial_contracts.deleted', id, current.companyId, { contractNumber: current.contractNumber });
    return { status: 'deleted' as const };
  }

  async createContract(actor: ActorContext, input: CommercialContractDto, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'contracts.manage');
    this.validateContractInput(input);
    const template = input.flowTemplateId
      ? await this.resolveUsableTemplate(actor, input.flowTemplateId, input.flowTemplateVersionId)
      : null;
    await this.assertUniqueNumber(input.companyId, input.contractNumber);

    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.commercialContract.create({
        data: {
          ...this.contractData(input, template),
          createdByUserId: actor.userId,
          ...(template
            ? { flowLinkedAt: new Date(), flowLinkedByUserId: actor.userId }
            : {}),
        },
      });
      if (template?.versionId) {
        await this.followUp.createInstanceForContract(tx, {
          contractId: created.id,
          flowTemplateId: template.id,
          flowTemplateVersionId: template.versionId,
          actorUserId: actor.userId,
        });
      }
      return created;
    });
    const full = await this.prisma.commercialContract.findUniqueOrThrow({
      where: { id: row.id },
      include: this.contractInclude(),
    });
    await this.audit(meta, actor, 'contracts.created', full.id, full.companyId, {
      contractNumber: full.contractNumber,
      flowTemplateId: full.flowTemplateId,
    });
    return presentContract(full);
  }

  async updateContract(actor: ActorContext, id: string, input: CommercialContractDto, meta: RequestMeta) {
    const current = await this.contractOrThrow(actor, id, 'contracts.manage');
    this.assert(actor, current.companyId, 'contracts.manage');
    this.validateContractInput({ ...input, companyId: current.companyId });
    if (input.contractNumber.trim() !== current.contractNumber) {
      await this.assertUniqueNumber(current.companyId, input.contractNumber, id);
    }

    const requestedTemplateId = input.flowTemplateId || current.flowTemplateId;
    const template = requestedTemplateId
      ? await this.resolveUsableTemplate(actor, requestedTemplateId, input.flowTemplateVersionId ?? current.flowTemplateVersionId)
      : null;
    const templateChanged = Boolean(input.flowTemplateId) && (
      input.flowTemplateId !== current.flowTemplateId
      || (input.flowTemplateVersionId ?? null) !== (current.flowTemplateVersionId ?? null)
    );
    const row = await this.prisma.commercialContract.update({
      where: { id },
      data: {
        ...this.contractData({ ...input, companyId: current.companyId }, template),
        updatedByUserId: actor.userId,
        ...(templateChanged
          ? { flowLinkedAt: new Date(), flowLinkedByUserId: actor.userId }
          : {}),
      },
      include: this.contractInclude(),
    });
    await this.audit(meta, actor, 'contracts.updated', id, current.companyId, {
      contractNumber: row.contractNumber,
      templateChanged,
      status: row.status,
    });
    return presentContract(row);
  }

  async exportContracts(
    actor: ActorContext,
    query: { companyId?: string; q?: string; status?: string; documentType?: string },
  ) {
    if (query.companyId) this.assert(actor, query.companyId, 'contracts.view');
    const rows = await this.prisma.commercialContract.findMany({
      where: this.contractWhere(actor, query),
      include: this.contractInclude(),
      orderBy: { createdAt: 'desc' },
      take: 5000,
    });
    const header = [
      'Número',
      'Fecha de registro',
      'Empresa prestadora',
      'Tipo documental',
      'Cliente / contraparte',
      'Objeto / servicio',
      'Orden de servicio',
      'Inicio de vigencia',
      'Vencimiento',
      'Responsable interno',
      'Importe referencial',
      'Moneda',
      'Situación',
      'Documentos asociados',
      'Observaciones',
      'Plantilla de flujo',
      'Tipo de flujo',
    ];
    const lines = rows.map((row) => {
      const presented = presentContract(row);
      return [
        presented.contractNumber,
        presented.registrationDate,
        presented.company?.name ?? '',
        DOCUMENT_TYPE_LABELS[presented.documentType] ?? presented.documentType,
        presented.counterpartyName ?? '',
        presented.objectDescription ?? '',
        presented.serviceOrderNumber ?? '',
        presented.effectiveStartDate ?? '',
        presented.expirationDate ?? '',
        presented.internalOwnerLabel ?? '',
        presented.amount ?? '',
        presented.currency ?? '',
        STATUS_LABELS[presented.status] ?? presented.status,
        presented.documentReferences ?? '',
        presented.internalNotes ?? '',
        presented.flowTemplate?.name ?? '',
        presented.flowTemplate?.flowTypeLabel ?? '',
      ].map(csvEscape).join(',');
    });
    const body = `\uFEFF${[header.join(','), ...lines].join('\n')}`;
    return {
      filename: `contratos_${new Date().toISOString().slice(0, 10)}.csv`,
      contentType: 'text/csv; charset=utf-8',
      body,
    };
  }

  // --- Plantillas de flujo ---

  async listFlowTemplates(actor: ActorContext, query: { q?: string; status?: string }) {
    this.assertFlowView(actor);
    const q = query.q?.trim();
    const rows = await this.prisma.flowTemplate.findMany({
      where: {
        deletedAt: null,
        ...(query.status ? { status: query.status } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { description: { contains: q, mode: 'insensitive' } },
                { flowType: { contains: q, mode: 'insensitive' } },
                { status: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
          include: {
            _count: { select: { stages: true } },
            stages: { orderBy: { position: 'asc' }, select: { name: true, position: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map(presentTemplateCard);
  }

  async listFlowTemplateVersions(actor: ActorContext, id: string) {
    this.assertFlowView(actor);
    await this.templateOrThrow(id);
    const rows = await this.prisma.flowTemplateVersion.findMany({
      where: { templateId: id },
      orderBy: { versionNumber: 'desc' },
      include: { _count: { select: { stages: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      versionNumber: row.versionNumber,
      status: row.status,
      stagesCount: row._count.stages,
      createdAt: row.createdAt.toISOString(),
      publishedAt: row.publishedAt?.toISOString() ?? null,
    }));
  }

  async searchFlowTemplates(actor: ActorContext, query: { q?: string; publishedOnly?: string }) {
    this.assertFlowView(actor);
    const q = query.q?.trim();
    const publishedOnly = query.publishedOnly !== 'false';
    const rows = await this.prisma.flowTemplate.findMany({
      where: {
        deletedAt: null,
        ...(publishedOnly ? { status: 'PUBLISHED' } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { flowType: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        versions: {
          where: publishedOnly ? { status: 'PUBLISHED' } : undefined,
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
      orderBy: { name: 'asc' },
      take: 30,
    });
    return rows.map((row) => {
      const version = row.versions[0] ?? null;
      return {
        id: row.id,
        name: row.name,
        flowType: row.flowType,
        flowTypeLabel: FLOW_TYPE_LABELS[row.flowType] ?? row.flowType,
        status: row.status,
        currentVersion: row.currentVersion,
        versionId: version?.id ?? null,
        versionNumber: version?.versionNumber ?? null,
      };
    });
  }

  async getFlowTemplate(actor: ActorContext, id: string) {
    this.assertFlowView(actor);
    const row = await this.templateOrThrow(id);
    const draft = await this.ensureEditableVersion(row.id);
    const full = await this.prisma.flowTemplateVersion.findUnique({
      where: { id: draft.id },
      include: { stages: { include: { blocks: true }, orderBy: { position: 'asc' } } },
    });
    if (!full) throw new AppError('NOT_FOUND', 'La versión editable no existe.', 404);
    return presentTemplateDetail(row, full);
  }

  async createFlowTemplate(actor: ActorContext, input: FlowTemplateDto, meta: RequestMeta) {
    this.assertFlowManage(actor);
    const name = input.name.trim();
    if (!name) throw new AppError('INVALID_FLOW', 'El nombre del flujo es obligatorio.', 400);

    const created = await this.prisma.$transaction(async (tx) => {
      const template = await tx.flowTemplate.create({
        data: {
          name,
          description: clean(input.description),
          flowType: input.flowType ?? 'DIRECT_PURCHASE',
          status: 'DRAFT',
          currentVersion: 0,
          createdByUserId: actor.userId,
        },
      });
      const version = await tx.flowTemplateVersion.create({
        data: {
          templateId: template.id,
          versionNumber: 1,
          status: 'DRAFT',
        },
      });
      return { template, version };
    });
    await this.audit(meta, actor, 'flow_templates.created', created.template.id, null, {
      name: created.template.name,
      flowType: created.template.flowType,
    });
    const detail = await this.getFlowTemplate(actor, created.template.id);
    return detail;
  }

  async updateFlowTemplateMeta(actor: ActorContext, id: string, input: FlowTemplateUpdateDto, meta: RequestMeta) {
    this.assertFlowManage(actor);
    await this.templateOrThrow(id);
    const data: Prisma.FlowTemplateUpdateInput = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new AppError('INVALID_FLOW', 'El nombre del flujo es obligatorio.', 400);
      data.name = name;
    }
    if (input.description !== undefined) data.description = clean(input.description);
    if (input.flowType !== undefined) data.flowType = input.flowType;
    const row = await this.prisma.flowTemplate.update({ where: { id }, data });
    await this.audit(meta, actor, 'flow_templates.updated', id, null, { name: row.name, flowType: row.flowType });
    return this.getFlowTemplate(actor, id);
  }

  async duplicateFlowTemplate(actor: ActorContext, id: string, meta: RequestMeta) {
    this.assertFlowManage(actor);
    const source = await this.templateOrThrow(id);
    const sourceVersion = await this.latestVersion(source.id);
    if (!sourceVersion) throw new AppError('INVALID_FLOW', 'La plantilla no tiene versiones.', 400);

    const full = await this.prisma.flowTemplateVersion.findUnique({
      where: { id: sourceVersion.id },
      include: { stages: { include: { blocks: true }, orderBy: { position: 'asc' } } },
    });
    if (!full) throw new AppError('INVALID_FLOW', 'No se pudo leer la versión origen.', 400);

    const created = await this.prisma.$transaction(async (tx) => {
      const template = await tx.flowTemplate.create({
        data: {
          name: `${source.name} (copia)`,
          description: source.description,
          flowType: source.flowType,
          status: 'DRAFT',
          currentVersion: 0,
          createdByUserId: actor.userId,
        },
      });
      const version = await tx.flowTemplateVersion.create({
        data: { templateId: template.id, versionNumber: 1, status: 'DRAFT' },
      });
      for (const stage of full.stages) {
        const createdStage = await tx.flowStage.create({
          data: {
            templateVersionId: version.id,
            name: stage.name,
            description: stage.description,
            defaultResponsibleRole: stage.defaultResponsibleRole,
            position: stage.position,
            advanceRule: stage.advanceRule,
            approvalMode: stage.approvalMode,
            publishedStatus: 'DRAFT',
          },
        });
        if (stage.blocks.length > 0) {
          await tx.flowStageBlock.createMany({
            data: stage.blocks.map((block) => ({
              stageId: createdStage.id,
              blockType: block.blockType,
              title: block.title,
              position: block.position,
              configuration: block.configuration as Prisma.InputJsonValue,
            })),
          });
        }
      }
      return template;
    });

    await this.audit(meta, actor, 'flow_templates.duplicated', created.id, null, { sourceId: id });
    return this.getFlowTemplate(actor, created.id);
  }

  async deleteFlowTemplate(actor: ActorContext, id: string, meta: RequestMeta) {
    this.assertFlowManage(actor);
    await this.templateOrThrow(id);
    const inUse = await this.prisma.commercialContract.count({
      where: { flowTemplateId: id, deletedAt: null },
    });
    const processUse = await this.prisma.contractualProcess.count({
      where: { flowTemplateId: id, deletedAt: null },
    });
    if (inUse > 0 || processUse > 0) {
      throw new AppError(
        'FLOW_IN_USE',
        'La plantilla está vinculada a contratos o procesos. No se puede eliminar; archívela o conserve el histórico.',
        409,
      );
    }
    await this.prisma.flowTemplate.update({
      where: { id },
      data: { deletedAt: new Date(), status: 'ARCHIVED' },
    });
    await this.audit(meta, actor, 'flow_templates.deleted', id, null, {});
    return { ok: true };
  }

  async saveFlowBuilder(actor: ActorContext, id: string, input: FlowBuilderSaveDto, meta: RequestMeta) {
    this.assertFlowManage(actor);
    await this.templateOrThrow(id);
    const version = await this.ensureEditableVersion(id);
    if (version.status === 'PUBLISHED') {
      throw new AppError('INVALID_FLOW', 'No se puede editar una versión publicada.', 400);
    }
    this.validateStagesForSave(input.stages);

    await this.prisma.$transaction(async (tx) => {
      await tx.flowStageBlock.deleteMany({ where: { stage: { templateVersionId: version.id } } });
      await tx.flowStage.deleteMany({ where: { templateVersionId: version.id } });
      for (const stage of input.stages) {
        const createdStage = await tx.flowStage.create({
          data: {
            templateVersionId: version.id,
            name: stage.name.trim(),
            description: clean(stage.description),
            defaultResponsibleRole: clean(stage.defaultResponsibleRole),
            position: stage.position,
            advanceRule: stage.advanceRule,
            approvalMode: stage.approvalMode?.trim() || null,
            publishedStatus: stage.publishedStatus === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT',
          },
        });
        const orderedBlocks = [...stage.blocks].sort((a, b) => a.position - b.position);
        for (const [index, block] of orderedBlocks.entries()) {
          await tx.flowStageBlock.create({
            data: {
              stageId: createdStage.id,
              blockType: block.blockType,
              title: clean(block.title),
              position: index,
              configuration: (block.configuration ?? {}) as Prisma.InputJsonValue,
            },
          });
        }
      }
      await tx.flowTemplate.update({ where: { id }, data: { updatedAt: new Date() } });
    });

    await this.audit(meta, actor, 'flow_templates.draft_saved', id, null, { stages: input.stages.length });
    return this.getFlowTemplate(actor, id);
  }

  async publishFlowTemplate(actor: ActorContext, id: string, meta: RequestMeta) {
    this.assertFlowManage(actor);
    const template = await this.templateOrThrow(id);
    const version = await this.ensureEditableVersion(id);
    const full = await this.prisma.flowTemplateVersion.findUnique({
      where: { id: version.id },
      include: { stages: { include: { blocks: true }, orderBy: { position: 'asc' } } },
    });
    if (!full) throw new AppError('INVALID_FLOW', 'No hay versión editable.', 400);

    const errors = validateForPublish(full.stages);
    if (errors.length > 0) {
      throw new AppError('FLOW_VALIDATION', `La plantilla no supera la validación: ${errors.join(' ')}`, 400);
    }

    const published = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.flowTemplateVersion.update({
        where: { id: version.id },
        data: {
          status: 'PUBLISHED',
          publishedAt: new Date(),
          publishedByUserId: actor.userId,
        },
      });
      await tx.flowTemplate.update({
        where: { id },
        data: {
          status: 'PUBLISHED',
          currentVersion: saved.versionNumber,
        },
      });
      return saved;
    });

    await this.audit(meta, actor, 'flow_templates.published', id, null, {
      versionId: published.id,
      versionNumber: published.versionNumber,
      name: template.name,
    });
    return this.getFlowTemplate(actor, id);
  }

  // --- helpers ---

  private contractWhere(
    actor: ActorContext,
    query: { companyId?: string; q?: string; status?: string; documentType?: string },
  ): Prisma.CommercialContractWhereInput {
    const q = query.q?.trim();
    return {
      deletedAt: null,
      ...this.companyScope(actor, query.companyId),
      ...(query.status ? { status: query.status } : {}),
      ...(query.documentType ? { documentType: query.documentType } : {}),
      ...(q
        ? {
            OR: [
              { contractNumber: { contains: q, mode: 'insensitive' } },
              { serviceOrderNumber: { contains: q, mode: 'insensitive' } },
              { counterpartyName: { contains: q, mode: 'insensitive' } },
              { objectDescription: { contains: q, mode: 'insensitive' } },
              { documentType: { contains: q, mode: 'insensitive' } },
              { company: { legalName: { contains: q, mode: 'insensitive' } } },
              { company: { tradeName: { contains: q, mode: 'insensitive' } } },
              { flowTemplate: { name: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
  }

  private contractInclude() {
    return {
      company: { select: { id: true, legalName: true, tradeName: true, code: true } },
      flowTemplate: { select: { id: true, name: true, flowType: true, status: true, currentVersion: true } },
      flowTemplateVersion: { select: { id: true, versionNumber: true, status: true } },
      createdBy: { select: { id: true, firstName: true, lastName: true } },
      files: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'asc' as const },
        select: { id: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true },
      },
    } satisfies Prisma.CommercialContractInclude;
  }

  private contractData(input: CommercialContractDto, template: { id: string; versionId: string | null } | null) {
    return {
      companyId: input.companyId,
      contractNumber: input.contractNumber.trim(),
      registrationDate: day(input.registrationDate)!,
      documentType: input.documentType,
      serviceOrderNumber: clean(input.serviceOrderNumber),
      status: input.status,
      counterpartyName: clean(input.counterpartyName),
      objectDescription: clean(input.objectDescription),
      amount: decimalOrNull(input.amount),
      currency: input.currency?.trim() || null,
      internalOwnerLabel: clean(input.internalOwnerLabel),
      effectiveStartDate: day(input.effectiveStartDate),
      expirationDate: day(input.expirationDate),
      documentReferences: clean(input.documentReferences),
      internalNotes: clean(input.internalNotes),
      flowTemplateId: template?.id ?? null,
      flowTemplateVersionId: template?.versionId ?? null,
    };
  }

  private validateContractInput(input: CommercialContractDto) {
    if (!input.contractNumber?.trim()) throw new AppError('INVALID_CONTRACT', 'El número de contrato es obligatorio.', 400);
    if (!input.registrationDate?.trim()) throw new AppError('INVALID_CONTRACT', 'La fecha de registro es obligatoria.', 400);
    const start = day(input.effectiveStartDate);
    const end = day(input.expirationDate);
    if (start && end && end < start) {
      throw new AppError('INVALID_CONTRACT', 'La fecha de vencimiento no puede ser anterior al inicio de vigencia.', 400);
    }
    if (input.amount?.trim()) {
      const amount = Number(input.amount);
      if (!Number.isFinite(amount) || amount < 0) {
        throw new AppError('INVALID_CONTRACT', 'El importe referencial debe ser numérico y no negativo.', 400);
      }
    }
    if (input.currency && !['PEN', 'USD', ''].includes(input.currency)) {
      throw new AppError('INVALID_CONTRACT', 'La moneda no es válida.', 400);
    }
  }

  private async assertUniqueNumber(companyId: string, contractNumber: string, excludeId?: string) {
    const existing = await this.prisma.commercialContract.findFirst({
      where: {
        companyId,
        contractNumber: contractNumber.trim(),
        deletedAt: null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
    if (existing) throw new AppError('DUPLICATE_CONTRACT', 'Ya existe un contrato con ese número en la empresa.', 409);
  }

  private async resolveUsableTemplate(actor: ActorContext, templateId: string, versionId?: string | null) {
    this.assertFlowView(actor);
    const template = await this.prisma.flowTemplate.findFirst({
      where: { id: templateId, deletedAt: null },
      include: {
        versions: {
          where: { status: 'PUBLISHED' },
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
    });
    if (!template) throw new AppError('INVALID_FLOW', 'La plantilla de flujo no existe o no está disponible.', 400);
    if (template.status !== 'PUBLISHED' || template.versions.length === 0) {
      throw new AppError('INVALID_FLOW', 'Solo se pueden vincular plantillas publicadas y disponibles.', 400);
    }
    const published = template.versions[0]!;
    if (versionId && versionId !== published.id) {
      const requested = await this.prisma.flowTemplateVersion.findFirst({
        where: { id: versionId, templateId, status: 'PUBLISHED' },
      });
      if (!requested) throw new AppError('INVALID_FLOW', 'La versión de plantilla no está publicada.', 400);
      return { id: template.id, versionId: requested.id };
    }
    return { id: template.id, versionId: published.id };
  }

  private async contractOrThrow(actor: ActorContext, id: string, permission: string) {
    const row = await this.prisma.commercialContract.findFirst({
      where: { id, deletedAt: null },
      include: this.contractInclude(),
    });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, permission, row.companyId)) {
      throw new AppError('NOT_FOUND', 'El contrato no existe.', 404);
    }
    return row;
  }

  private async templateOrThrow(id: string) {
    const row = await this.prisma.flowTemplate.findFirst({ where: { id, deletedAt: null } });
    if (!row) throw new AppError('NOT_FOUND', 'La plantilla de flujo no existe.', 404);
    return row;
  }

  private async latestVersion(templateId: string) {
    return this.prisma.flowTemplateVersion.findFirst({
      where: { templateId },
      orderBy: { versionNumber: 'desc' },
    });
  }

  private async ensureEditableVersion(templateId: string) {
    const latest = await this.latestVersion(templateId);
    if (!latest) {
      return this.prisma.flowTemplateVersion.create({
        data: { templateId, versionNumber: 1, status: 'DRAFT' },
      });
    }
    if (latest.status === 'DRAFT') return latest;

    const full = await this.prisma.flowTemplateVersion.findUnique({
      where: { id: latest.id },
      include: { stages: { include: { blocks: true }, orderBy: { position: 'asc' } } },
    });
    if (!full) return latest;

    return this.prisma.$transaction(async (tx) => {
      const draft = await tx.flowTemplateVersion.create({
        data: {
          templateId,
          versionNumber: latest.versionNumber + 1,
          status: 'DRAFT',
        },
      });
      for (const stage of full.stages) {
        const createdStage = await tx.flowStage.create({
          data: {
            templateVersionId: draft.id,
            name: stage.name,
            description: stage.description,
            defaultResponsibleRole: stage.defaultResponsibleRole,
            position: stage.position,
            advanceRule: stage.advanceRule,
            approvalMode: stage.approvalMode,
            publishedStatus: 'DRAFT',
          },
        });
        if (stage.blocks.length > 0) {
          await tx.flowStageBlock.createMany({
            data: stage.blocks.map((block) => ({
              stageId: createdStage.id,
              blockType: block.blockType,
              title: block.title,
              position: block.position,
              configuration: block.configuration as Prisma.InputJsonValue,
            })),
          });
        }
      }
      return draft;
    });
  }

  private validateStagesForSave(stages: FlowStageDto[]) {
    for (const stage of stages) {
      if (!stage.name?.trim()) throw new AppError('INVALID_FLOW', 'Todas las etapas deben tener nombre.', 400);
      if (stage.advanceRule === 'APPROVAL') {
        const approval = stage.blocks.find((block) => block.blockType === 'APPROVAL');
        const people = Array.isArray((approval?.configuration as { people?: unknown[] } | undefined)?.people)
          ? ((approval?.configuration as { people: unknown[] }).people)
          : [];
        if (!approval || people.length === 0) {
          throw new AppError('INVALID_FLOW', `La etapa «${stage.name}» exige al menos un aprobador.`, 400);
        }
      }
    }
  }

  private companyScope(actor: ActorContext, companyId?: string): Prisma.CommercialContractWhereInput {
    if (companyId) return { companyId };
    if (isGeneralAdministrator(actor)) return {};
    const ids = actor.memberships.map((membership) => membership.companyId);
    return { companyId: { in: ids } };
  }

  private assert(actor: ActorContext, companyId: string, permission: string) {
    if (!canAccessCompany(actor, companyId) || !hasPermission(actor, permission, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para esta operación.', 403);
    }
  }

  private permissionAnywhere(actor: ActorContext, permission: string) {
    if (isGeneralAdministrator(actor)) return true;
    if (hasPermission(actor, permission, null)) return true;
    return actor.memberships.some((membership) => hasPermission(actor, permission, membership.companyId));
  }

  private assertFlowView(actor: ActorContext) {
    if (
      this.permissionAnywhere(actor, 'flow_templates.view')
      || this.permissionAnywhere(actor, 'flow_templates.manage')
      || this.permissionAnywhere(actor, 'contracts.view')
      || this.permissionAnywhere(actor, 'contracts.manage')
    ) {
      return;
    }
    throw new AppError('FORBIDDEN', 'No tiene permiso para consultar plantillas de flujo.', 403);
  }

  private assertFlowManage(actor: ActorContext) {
    if (
      this.permissionAnywhere(actor, 'flow_templates.manage')
      || this.permissionAnywhere(actor, 'contracts.manage')
    ) {
      return;
    }
    throw new AppError('FORBIDDEN', 'No tiene permiso para administrar plantillas de flujo.', 403);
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
        entityType: action.startsWith('flow_templates.') ? 'flow_template' : 'commercial_contract',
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

  async addContractFile(
    actor: ActorContext,
    contractId: string,
    file: { buffer: Buffer; originalName: string; mimeType: string },
    meta: RequestMeta,
  ) {
    const contract = await this.contractOrThrow(actor, contractId, 'contracts.manage');
    const count = await this.prisma.commercialContractFile.count({
      where: { contractId, deletedAt: null },
    });
    if (count >= CONTRACT_FILE_MAX_COUNT) {
      throw new AppError('INVALID_FILE', 'Cada contrato admite como máximo 3 archivos.', 400);
    }
    const detected = detectContractFile(file.originalName, file.mimeType, file.buffer);
    if (!detected) {
      throw new AppError('INVALID_FILE', 'Solo se permiten archivos PDF, Word o Excel de hasta 10 MB.', 400);
    }
    const storedName = `${randomUUID()}${detected.extension}`;
    const relative = path.posix.join('contracts', contract.companyId, contract.id, storedName);
    const root = this.contractFilesRoot();
    const absolute = path.resolve(root, relative);
    if (!absolute.startsWith(root)) throw new AppError('INVALID_FILE', 'La ruta del archivo no es válida.', 400);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    const saved = await this.prisma.commercialContractFile.create({
      data: {
        contractId,
        originalName: file.originalName.slice(0, 255),
        storedName,
        mimeType: detected.mimeType,
        sizeBytes: file.buffer.length,
        storagePath: relative,
        uploadedByUserId: actor.userId,
      },
    });
    await this.audit(meta, actor, 'contracts.file.uploaded', contractId, contract.companyId, {
      fileId: saved.id,
      originalName: saved.originalName,
    });
    return {
      id: saved.id,
      originalName: saved.originalName,
      mimeType: saved.mimeType,
      sizeBytes: saved.sizeBytes,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  async readContractFile(actor: ActorContext, contractId: string, fileId: string) {
    await this.contractOrThrow(actor, contractId, 'contracts.view');
    const file = await this.prisma.commercialContractFile.findFirst({
      where: { id: fileId, contractId, deletedAt: null },
    });
    if (!file) throw new AppError('NOT_FOUND', 'El archivo no existe.', 404);
    const root = this.contractFilesRoot();
    const absolute = path.resolve(root, file.storagePath);
    if (!absolute.startsWith(root)) throw new AppError('NOT_FOUND', 'El archivo no existe.', 404);
    return {
      buffer: await readFile(absolute),
      mimeType: file.mimeType,
      originalName: file.originalName,
    };
  }

  async removeContractFile(actor: ActorContext, contractId: string, fileId: string, meta: RequestMeta) {
    const contract = await this.contractOrThrow(actor, contractId, 'contracts.manage');
    const file = await this.prisma.commercialContractFile.findFirst({
      where: { id: fileId, contractId, deletedAt: null },
    });
    if (!file) throw new AppError('NOT_FOUND', 'El archivo no existe.', 404);
    await this.prisma.commercialContractFile.update({
      where: { id: file.id },
      data: { deletedAt: new Date() },
    });
    const root = this.contractFilesRoot();
    const absolute = path.resolve(root, file.storagePath);
    if (absolute.startsWith(root)) await rm(absolute, { force: true });
    await this.audit(meta, actor, 'contracts.file.removed', contractId, contract.companyId, { fileId });
    return { removed: true };
  }

  private contractFilesRoot() {
    return path.resolve(this.config.values.employeeFilesDir, '..', 'contract-files');
  }
}

function detectContractFile(originalName: string, mimeType: string, buffer: Buffer) {
  if (!buffer.length || buffer.length > CONTRACT_FILE_MAX_BYTES) return null;
  const extension = path.extname(originalName || '').toLowerCase();
  const pdf = buffer.subarray(0, 4).toString('utf8') === '%PDF';
  const zip = buffer[0] === 0x50 && buffer[1] === 0x4b;
  const ole = buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
  if (extension === '.pdf' && pdf) return { extension, mimeType: 'application/pdf' };
  if (extension === '.docx' && zip) {
    return { extension, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  }
  if (extension === '.xlsx' && zip) {
    return { extension, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  }
  if (extension === '.doc' && ole) return { extension, mimeType: 'application/msword' };
  if (extension === '.xls' && ole) return { extension, mimeType: 'application/vnd.ms-excel' };
  if (['application/pdf', 'application/msword', 'application/vnd.ms-excel'].includes(mimeType) && (pdf || ole)) {
    return null;
  }
  return null;
}

function presentContract(row: {
  id: string;
  companyId: string;
  contractNumber: string;
  registrationDate: Date;
  documentType: string;
  serviceOrderNumber: string | null;
  status: string;
  counterpartyName: string | null;
  objectDescription: string | null;
  amount: Prisma.Decimal | null;
  currency: string | null;
  internalOwnerLabel: string | null;
  effectiveStartDate: Date | null;
  expirationDate: Date | null;
  documentReferences: string | null;
  internalNotes: string | null;
  flowTemplateId: string | null;
  flowTemplateVersionId: string | null;
  flowLinkedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  company?: { id: string; legalName: string; tradeName: string | null; code: string } | null;
  flowTemplate?: { id: string; name: string; flowType: string; status: string; currentVersion: number } | null;
  flowTemplateVersion?: { id: string; versionNumber: number; status: string } | null;
  createdBy?: { id: string; firstName: string; lastName: string } | null;
  files?: Array<{ id: string; originalName: string; mimeType: string; sizeBytes: number; createdAt: Date }>;
}) {
  return {
    id: row.id,
    companyId: row.companyId,
    contractNumber: row.contractNumber,
    registrationDate: dayText(row.registrationDate),
    documentType: row.documentType,
    documentTypeLabel: DOCUMENT_TYPE_LABELS[row.documentType] ?? row.documentType,
    serviceOrderNumber: row.serviceOrderNumber,
    status: row.status,
    statusLabel: STATUS_LABELS[row.status] ?? row.status,
    counterpartyName: row.counterpartyName,
    objectDescription: row.objectDescription,
    amount: row.amount == null ? null : row.amount.toFixed(2),
    currency: row.currency,
    internalOwnerLabel: row.internalOwnerLabel,
    effectiveStartDate: dayText(row.effectiveStartDate),
    expirationDate: dayText(row.expirationDate),
    documentReferences: row.documentReferences,
    internalNotes: row.internalNotes,
    flowTemplateId: row.flowTemplateId,
    flowTemplateVersionId: row.flowTemplateVersionId,
    flowLinkedAt: row.flowLinkedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    company: row.company
      ? {
          id: row.company.id,
          name: row.company.tradeName || row.company.legalName,
          code: row.company.code,
        }
      : null,
    flowTemplate: row.flowTemplate
      ? {
          id: row.flowTemplate.id,
          name: row.flowTemplate.name,
          flowType: row.flowTemplate.flowType,
          flowTypeLabel: FLOW_TYPE_LABELS[row.flowTemplate.flowType] ?? row.flowTemplate.flowType,
          status: row.flowTemplate.status,
          currentVersion: row.flowTemplate.currentVersion,
          versionId: row.flowTemplateVersion?.id ?? null,
          versionNumber: row.flowTemplateVersion?.versionNumber ?? null,
        }
      : null,
    createdBy: row.createdBy
      ? { id: row.createdBy.id, name: `${row.createdBy.firstName} ${row.createdBy.lastName}`.trim() }
      : null,
    maturity: maturityOf(row.expirationDate, row.status),
    files: (row.files ?? []).map((file) => ({
      id: file.id,
      originalName: file.originalName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      createdAt: file.createdAt.toISOString(),
    })),
  };
}

function presentTemplateCard(row: {
  id: string;
  name: string;
  description: string | null;
  flowType: string;
  status: string;
  currentVersion: number;
  updatedAt: Date;
  versions: Array<{
    versionNumber: number;
    status: string;
    _count: { stages: number };
    stages?: Array<{ name: string; position: number }>;
  }>;
}) {
  const latest = row.versions[0];
  const stages = (latest?.stages ?? [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((stage) => stage.name);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    flowType: row.flowType,
    flowTypeLabel: FLOW_TYPE_LABELS[row.flowType] ?? row.flowType,
    status: row.status,
    currentVersion: row.currentVersion || latest?.versionNumber || 0,
    stagesCount: latest?._count.stages ?? stages.length,
    stages,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function presentTemplateDetail(
  template: {
    id: string;
    name: string;
    description: string | null;
    flowType: string;
    status: string;
    currentVersion: number;
    updatedAt: Date;
  },
  version: {
    id: string;
    versionNumber: number;
    status: string;
    stages?: Array<{
      id: string;
      name: string;
      description: string | null;
      defaultResponsibleRole: string | null;
      position: number;
      advanceRule: string;
      approvalMode: string | null;
      publishedStatus: string;
      blocks: Array<{
        id: string;
        blockType: string;
        title: string | null;
        position: number;
        configuration: Prisma.JsonValue;
      }>;
    }>;
  },
) {
  const stages = (version.stages ?? []).map((stage) => ({
    id: stage.id,
    name: stage.name,
    description: stage.description,
    defaultResponsibleRole: stage.defaultResponsibleRole,
    position: stage.position,
    advanceRule: stage.advanceRule,
    approvalMode: stage.approvalMode,
    publishedStatus: stage.publishedStatus,
    blocks: stage.blocks
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((block) => ({
        id: block.id,
        blockType: block.blockType,
        title: block.title,
        position: block.position,
        configuration: block.configuration,
      })),
  }));

  return {
    id: template.id,
    name: template.name,
    description: template.description,
    flowType: template.flowType,
    flowTypeLabel: FLOW_TYPE_LABELS[template.flowType] ?? template.flowType,
    status: template.status,
    currentVersion: template.currentVersion,
    updatedAt: template.updatedAt.toISOString(),
    editableVersion: {
      id: version.id,
      versionNumber: version.versionNumber,
      status: version.status,
      stages,
    },
  };
}

function validateForPublish(stages: Array<{
  name: string;
  advanceRule: string;
  blocks: Array<{ blockType: string; title: string | null; configuration: Prisma.JsonValue }>;
}>) {
  const errors: string[] = [];
  if (stages.length === 0) errors.push('Debe existir al menos una etapa.');
  for (const [index, stage] of stages.entries()) {
    const label = `Etapa ${String(index + 1).padStart(2, '0')} (${stage.name || 'sin nombre'})`;
    if (!stage.name?.trim()) errors.push(`${label}: falta el nombre.`);
    if (stage.advanceRule === 'APPROVAL') {
      const approval = stage.blocks.find((block) => block.blockType === 'APPROVAL');
      const config = (approval?.configuration ?? {}) as { people?: unknown[] };
      if (!approval || !Array.isArray(config.people) || config.people.length === 0) {
        errors.push(`${label}: la regla de aprobación exige aprobadores configurados.`);
      }
    }
    for (const block of stage.blocks) {
      if (block.blockType === 'FORM') {
        const questions = ((block.configuration as { questions?: Array<{ label?: string; responseType?: string; options?: string[] }> })?.questions) ?? [];
        for (const question of questions) {
          if (!question.label?.trim()) errors.push(`${label}: hay una pregunta sin texto.`);
          if (question.responseType === 'OPTIONS' && (!question.options || question.options.filter(Boolean).length === 0)) {
            errors.push(`${label}: una pregunta de alternativas no tiene opciones.`);
          }
        }
      }
      if (block.blockType === 'CHECKLIST') {
        const items = ((block.configuration as { items?: Array<{ label?: string }> })?.items) ?? [];
        if (items.some((item) => !item.label?.trim())) errors.push(`${label}: el checklist tiene ítems vacíos.`);
      }
      if (block.blockType === 'FILE_UPLOAD') {
        const documents = ((block.configuration as { documents?: Array<{ title?: string; allowedExtensions?: string[] }> })?.documents) ?? [];
        for (const document of documents) {
          if (!document.title?.trim()) errors.push(`${label}: un apartado de archivo no tiene título.`);
          if (!document.allowedExtensions || document.allowedExtensions.length === 0) {
            errors.push(`${label}: «${document.title || 'documento'}» necesita al menos un tipo de archivo.`);
          }
        }
      }
      if (block.blockType === 'DEADLINE') {
        const config = block.configuration as { startDate?: string; endDate?: string };
        if (config.startDate && config.endDate && config.endDate < config.startDate) {
          errors.push(`${label}: la fecha de fin del plazo es anterior al inicio.`);
        }
      }
    }
  }
  return errors;
}

function maturityOf(expirationDate: Date | null, status: string) {
  if (status !== 'ACTIVE') return { state: 'INACTIVE' as const, daysRemaining: null, label: 'Fuera de operación' };
  if (!expirationDate) return { state: 'UNKNOWN' as const, daysRemaining: null, label: 'Sin vencimiento' };
  const today = startOfDay(new Date());
  const exp = startOfDay(expirationDate);
  const diff = Math.round((exp.getTime() - today.getTime()) / 86_400_000);
  if (diff < 0) return { state: 'OVERDUE' as const, daysRemaining: diff, label: 'Vencido' };
  if (diff <= CONTRACT_EXPIRING_THRESHOLD_DAYS) return { state: 'EXPIRING' as const, daysRemaining: diff, label: 'Por vencer' };
  return { state: 'OK' as const, daysRemaining: diff, label: 'Vigente' };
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

function decimalOrNull(value?: string | null) {
  if (!value?.trim()) return null;
  return new Prisma.Decimal(value.trim());
}

function startOfDay(value: Date) {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

function addDays(value: Date, days: number) {
  const next = new Date(value);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function csvEscape(value: string | null | undefined) {
  const text = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}
