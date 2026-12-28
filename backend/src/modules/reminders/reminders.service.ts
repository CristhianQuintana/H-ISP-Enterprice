import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import {
  EVENT_CATALOG,
  PREVIEW_VALUES,
  REMINDER_LIMITS,
  allowedVariables,
  eventByCode,
  formatMomentSummary,
  limaDateKey,
  limaDayStart,
  messageVariableError,
  recipientSummary,
  renderMessage,
  sequenceError,
  type AudienceFilters,
} from './reminder-rules';
import type { RecipientCountDto, ReminderDto, ReminderPreviewDto } from './reminders.dto';

interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class RemindersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: ActorContext, query: { q?: string; status?: string; companyId?: string }) {
    this.assertView(actor, query.companyId);
    const where: Prisma.CustomerReminderRuleWhereInput = {
      deletedAt: null,
      ...this.scope(actor, query.companyId),
      ...(query.status === 'ACTIVE' || query.status === 'PAUSED' ? { status: query.status } : {}),
    };
    const term = query.q?.trim();
    const eventNames = new Map<string, string>(EVENT_CATALOG.map((event) => [event.code, event.name]));
    const matchingEvents = term
      ? EVENT_CATALOG.filter((event) => event.name.toLowerCase().includes(term.toLowerCase()) || event.code.toLowerCase().includes(term.toLowerCase())).map((event) => event.code)
      : [];
    if (term) {
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { eventCode: { contains: term, mode: 'insensitive' } },
        { messageBody: { contains: term, mode: 'insensitive' } },
        ...(matchingEvents.length > 0 ? [{ eventCode: { in: matchingEvents } }] : []),
      ];
    }
    const rows = await this.prisma.customerReminderRule.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        moments: { orderBy: { sequence: 'asc' } },
        recipients: { select: { customerId: true } },
        whatsappSession: { select: { id: true, label: true, status: true } },
      },
    });
    return rows.map((row) => this.present(row, eventNames.get(row.eventCode) ?? row.eventCode));
  }

  async metrics(actor: ActorContext, companyId?: string) {
    this.assertView(actor, companyId);
    const scope = this.scope(actor, companyId);
    const today = limaDayStart(limaDateKey(new Date()));
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
    const [configured, active, sentToday, pending] = await Promise.all([
      this.prisma.customerReminderRule.count({ where: { deletedAt: null, ...scope } }),
      this.prisma.customerReminderRule.count({ where: { deletedAt: null, status: 'ACTIVE', ...scope } }),
      this.prisma.customerReminderDispatch.count({
        where: { ...scope, status: 'SENT', sentAt: { gte: today, lt: tomorrow } },
      }),
      this.prisma.customerReminderDispatch.count({
        where: { ...scope, status: { in: ['PENDING', 'QUEUED'] } },
      }),
    ]);
    return { configured, active, sentToday, pending };
  }

  events() {
    return EVENT_CATALOG.map((event) => ({ ...event, variables: [...event.variables] }));
  }

  async lookups(actor: ActorContext, companyId?: string) {
    this.assertView(actor, companyId);
    const scope = this.scope(actor, companyId);
    const [districts, types, companies] = await Promise.all([
      this.prisma.customer.findMany({
        where: { deletedAt: null, district: { not: null }, ...scope },
        distinct: ['district'],
        select: { district: true },
        orderBy: { district: 'asc' },
      }),
      this.prisma.customerService.findMany({
        where: { deactivatedOn: null, ...scope },
        select: { serviceType: true, name: true, iptvEnabled: true },
      }),
      this.prisma.company.findMany({
        where: isGeneralAdministrator(actor)
          ? { isActive: true }
          : { id: { in: actor.memberships.map((membership) => membership.companyId) }, isActive: true },
        select: { id: true, legalName: true },
        orderBy: { legalName: 'asc' },
      }),
    ]);
    const labels = types.map((row) => `${row.serviceType ?? ''} ${row.name}`.toLowerCase());
    const hasInternet = labels.some((label) => label.includes('internet')) || types.some((row) => !row.iptvEnabled);
    const hasIptv = types.some((row) => row.iptvEnabled || `${row.serviceType ?? ''} ${row.name}`.toLowerCase().includes('iptv'));
    return {
      districts: districts.map((row) => row.district).filter((value): value is string => Boolean(value)),
      services: [
        { code: 'ALL', name: 'Todos los servicios' },
        ...(hasInternet ? [{ code: 'INTERNET', name: 'Internet' }] : []),
        ...(hasIptv ? [{ code: 'IPTV', name: 'IPTV' }] : []),
        ...(hasInternet && hasIptv ? [{ code: 'INTERNET_IPTV', name: 'Internet + IPTV' }] : []),
      ],
      companies,
    };
  }

  async sessions(actor: ActorContext, companyId?: string) {
    this.assertView(actor, companyId);
    const rows = await this.prisma.whatsAppSession.findMany({
      where: this.scope(actor, companyId),
      orderBy: [{ status: 'asc' }, { label: 'asc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      companyId: row.companyId,
      label: row.label,
      sessionName: row.sessionName,
      phoneMasked: maskSessionPhone(row.phoneE164),
      status: row.status,
      selectable: row.status === 'CONNECTED',
      lastError: row.status === 'ERROR' ? row.lastError : null,
    }));
  }

  async get(actor: ActorContext, id: string) {
    const row = await this.ruleOrThrow(actor, id, 'view');
    const customers = row.recipientMode === 'MANUAL'
      ? await this.prisma.customer.findMany({
          where: { id: { in: row.recipients.map((item) => item.customerId) } },
          select: { id: true, displayName: true, code: true },
        })
      : [];
    return {
      ...this.present(row, eventByCode(row.eventCode)?.name ?? row.eventCode),
      companyId: row.companyId,
      eventCode: row.eventCode,
      whatsappSessionId: row.whatsappSessionId,
      recipientMode: row.recipientMode,
      audienceType: row.audienceType,
      audienceFilters: row.audienceFilters,
      messageBody: row.messageBody,
      moments: row.moments.map((moment) => ({
        id: moment.id,
        sequence: moment.sequence,
        amount: moment.amount,
        unit: moment.unit,
        direction: moment.direction,
      })),
      customerIds: row.recipients.map((item) => item.customerId),
      selectedCustomers: customers,
    };
  }

  async create(actor: ActorContext, input: ReminderDto, meta: RequestMeta) {
    const companyId = this.resolveCompany(actor, input.companyId);
    this.assertManage(actor, companyId);
    const data = await this.validateRule(actor, companyId, input);
    const created = await this.prisma.$transaction(async (tx) => {
      const rule = await tx.customerReminderRule.create({
        data: {
          companyId,
          name: data.name,
          description: data.description,
          eventCode: data.eventCode,
          status: 'ACTIVE',
          whatsappSessionId: data.whatsappSessionId,
          recipientMode: data.recipientMode,
          audienceType: data.audienceType,
          audienceFilters: data.audienceFilters as Prisma.InputJsonValue,
          messageBody: data.messageBody,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
        },
      });
      await tx.customerReminderMoment.createMany({
        data: data.moments.map((moment, index) => ({ ruleId: rule.id, sequence: index + 1, ...moment })),
      });
      if (data.customerIds.length > 0) {
        await tx.customerReminderRecipient.createMany({
          data: data.customerIds.map((customerId) => ({ ruleId: rule.id, customerId })),
        });
      }
      return rule;
    });
    await this.audit(meta, actor, 'reminders.created', created.id, companyId, { name: created.name, eventCode: created.eventCode });
    return this.get(actor, created.id);
  }

  async update(actor: ActorContext, id: string, input: ReminderDto, meta: RequestMeta) {
    const current = await this.ruleOrThrow(actor, id, 'manage');
    const data = await this.validateRule(actor, current.companyId, input);
    await this.prisma.$transaction(async (tx) => {
      await tx.customerReminderRule.update({
        where: { id },
        data: {
          name: data.name,
          description: data.description,
          eventCode: data.eventCode,
          whatsappSessionId: data.whatsappSessionId,
          recipientMode: data.recipientMode,
          audienceType: data.audienceType,
          audienceFilters: data.audienceFilters as Prisma.InputJsonValue,
          messageBody: data.messageBody,
          updatedByUserId: actor.userId,
        },
      });
      await tx.customerReminderDispatch.updateMany({
        where: { ruleId: id, status: { in: ['PENDING', 'QUEUED'] } },
        data: { status: 'CANCELLED', skipReason: 'RULE_UPDATED' },
      });
      await tx.customerReminderMoment.deleteMany({ where: { ruleId: id } });
      await tx.customerReminderMoment.createMany({
        data: data.moments.map((moment, index) => ({ ruleId: id, sequence: index + 1, ...moment })),
      });
      await tx.customerReminderRecipient.deleteMany({ where: { ruleId: id } });
      if (data.customerIds.length > 0) {
        await tx.customerReminderRecipient.createMany({
          data: data.customerIds.map((customerId) => ({ ruleId: id, customerId })),
        });
      }
    });
    await this.audit(meta, actor, 'reminders.updated', id, current.companyId, { name: data.name });
    return this.get(actor, id);
  }

  async setStatus(actor: ActorContext, id: string, status: 'ACTIVE' | 'PAUSED', meta: RequestMeta) {
    const current = await this.ruleOrThrow(actor, id, 'manage');
    await this.prisma.customerReminderRule.update({
      where: { id },
      data: { status, updatedByUserId: actor.userId },
    });
    if (status === 'PAUSED') {
      await this.prisma.customerReminderDispatch.updateMany({
        where: { ruleId: id, status: { in: ['PENDING', 'QUEUED'] } },
        data: { status: 'CANCELLED', skipReason: 'RULE_PAUSED' },
      });
    }
    await this.audit(meta, actor, status === 'PAUSED' ? 'reminders.paused' : 'reminders.activated', id, current.companyId, { status });
    return this.get(actor, id);
  }

  async remove(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.ruleOrThrow(actor, id, 'manage');
    await this.prisma.customerReminderRule.update({
      where: { id },
      data: { deletedAt: new Date(), status: 'PAUSED', updatedByUserId: actor.userId },
    });
    await this.prisma.customerReminderDispatch.updateMany({
      where: { ruleId: id, status: { in: ['PENDING', 'QUEUED'] } },
      data: { status: 'CANCELLED', skipReason: 'RULE_DELETED' },
    });
    await this.audit(meta, actor, 'reminders.deleted', id, current.companyId, { name: current.name });
    return { ok: true };
  }

  async duplicate(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.ruleOrThrow(actor, id, 'manage');
    const copyName = `${current.name} (copia)`.slice(0, REMINDER_LIMITS.nameMax);
    const created = await this.prisma.$transaction(async (tx) => {
      const rule = await tx.customerReminderRule.create({
        data: {
          companyId: current.companyId,
          name: copyName,
          description: current.description,
          eventCode: current.eventCode,
          status: 'PAUSED',
          whatsappSessionId: current.whatsappSessionId,
          recipientMode: current.recipientMode,
          audienceType: current.audienceType,
          audienceFilters: current.audienceFilters as Prisma.InputJsonValue,
          messageBody: current.messageBody,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
        },
      });
      await tx.customerReminderMoment.createMany({
        data: current.moments.map((moment) => ({
          ruleId: rule.id,
          sequence: moment.sequence,
          amount: moment.amount,
          unit: moment.unit,
          direction: moment.direction,
        })),
      });
      if (current.recipients.length > 0) {
        await tx.customerReminderRecipient.createMany({
          data: current.recipients.map((item) => ({ ruleId: rule.id, customerId: item.customerId })),
        });
      }
      return rule;
    });
    await this.audit(meta, actor, 'reminders.duplicated', created.id, current.companyId, { sourceId: id });
    return this.get(actor, created.id);
  }

  async recipientCount(actor: ActorContext, input: RecipientCountDto) {
    this.assertView(actor, input.companyId ?? input.audienceFilters?.companyId ?? undefined);
    const where = this.audienceWhere(actor, input.audienceType, input.audienceFilters ?? {}, input.companyId);
    const count = await this.prisma.customer.count({ where });
    return { count };
  }

  async recipientSearch(actor: ActorContext, query: {
    q?: string;
    customerType?: string;
    status?: string;
    district?: string;
    companyId?: string;
    page?: string;
    pageSize?: string;
  }) {
    this.assertView(actor, query.companyId);
    const pageSize = [25, 50, 100].includes(Number(query.pageSize)) ? Number(query.pageSize) : 25;
    const page = Math.max(1, Number(query.page) || 1);
    const where: Prisma.CustomerWhereInput = {
      deletedAt: null,
      ...this.scope(actor, query.companyId),
      ...(query.customerType === 'DOMESTIC' || query.customerType === 'CORPORATE' ? { customerType: query.customerType } : {}),
      ...(query.status === 'ACTIVE' ? { isActive: true } : {}),
      ...(query.status === 'INACTIVE' ? { isActive: false } : {}),
      ...(query.district ? { district: query.district } : {}),
    };
    const term = query.q?.trim();
    if (term) {
      where.OR = ['code', 'displayName', 'documentNumber', 'phone'].map((field) => ({
        [field]: { contains: term, mode: 'insensitive' as const },
      }));
    }
    const [total, rows] = await Promise.all([
      this.prisma.customer.count({ where }),
      this.prisma.customer.findMany({
        where,
        orderBy: { displayName: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          code: true,
          displayName: true,
          customerType: true,
          documentType: true,
          documentNumber: true,
          phone: true,
          district: true,
          isActive: true,
        },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        code: row.code,
        displayName: row.displayName,
        customerType: row.customerType,
        documentType: row.documentType,
        documentNumber: row.documentNumber,
        phone: row.phone,
        district: row.district,
        isActive: row.isActive,
      })),
      total,
      page,
      pageSize,
    };
  }

  async preview(actor: ActorContext, input: ReminderPreviewDto) {
    this.assertView(actor, input.companyId ?? input.audienceFilters?.companyId ?? undefined);
    const variableIssue = messageVariableError(input.eventCode, input.messageBody);
    if (variableIssue) throw new AppError('INVALID_VARIABLES', variableIssue, 400);
    let count = 0;
    if (input.recipientMode === 'MANUAL') {
      count = input.customerIds?.length ?? 0;
    } else if (input.audienceType) {
      count = await this.prisma.customer.count({
        where: this.audienceWhere(actor, input.audienceType, input.audienceFilters ?? {}, input.companyId),
      });
    }
    return {
      demo: true,
      demoLabel: 'Vista previa con datos de demostración. No corresponde a un cliente real.',
      message: renderMessage(input.messageBody, PREVIEW_VALUES),
      recipientCount: count,
      variables: allowedVariables(input.eventCode),
    };
  }

  audienceWhere(actor: ActorContext, audienceType: string, filters: AudienceFilters, companyId?: string): Prisma.CustomerWhereInput {
    const scopedCompany = filters.companyId || companyId;
    if (scopedCompany) this.assertView(actor, scopedCompany);
    return this.companyAudienceWhere(audienceType, filters, scopedCompany ?? undefined, this.scope(actor, scopedCompany ?? undefined));
  }

  companyAudienceWhere(
    audienceType: string,
    filters: AudienceFilters,
    companyId: string | undefined,
    scope: Prisma.CustomerWhereInput,
  ): Prisma.CustomerWhereInput {
    const where: Prisma.CustomerWhereInput = {
      deletedAt: null,
      ...scope,
      ...(companyId ? { companyId } : {}),
      ...(audienceType === 'DOMESTIC' || audienceType === 'CORPORATE' ? { customerType: audienceType } : {}),
      ...(filters.district ? { district: filters.district } : {}),
    };
    if (filters.status === 'ACTIVE' || !filters.status) where.isActive = true;
    if (filters.status === 'ALL') delete where.isActive;
    if (filters.status === 'DEBT') {
      where.collectionObligations = { some: { balanceAmount: { gt: 0 }, status: { notIn: ['PAID', 'CANCELLED', 'VOID'] } } };
    }
    if (filters.status === 'SUSPENDED') {
      where.services = { some: { recordedStatus: { in: ['SUSPENDED', 'SUSPENDIDO'] } } };
    }
    if (filters.service && filters.service !== 'ALL') {
      const serviceFilter = this.serviceFilter(filters.service);
      where.services = where.services ? { some: { AND: [where.services.some ?? {}, serviceFilter] } } : { some: serviceFilter };
    }
    return where;
  }

  private serviceFilter(service: string): Prisma.CustomerServiceWhereInput {
    if (service === 'IPTV') {
      return { deactivatedOn: null, OR: [{ iptvEnabled: true }, { serviceType: { contains: 'IPTV', mode: 'insensitive' } }, { name: { contains: 'IPTV', mode: 'insensitive' } }] };
    }
    if (service === 'INTERNET_IPTV') {
      return { deactivatedOn: null, iptvEnabled: true, OR: [{ serviceType: { contains: 'Internet', mode: 'insensitive' } }, { name: { contains: 'Internet', mode: 'insensitive' } }] };
    }
    return {
      deactivatedOn: null,
      iptvEnabled: false,
      OR: [{ serviceType: { contains: 'Internet', mode: 'insensitive' } }, { name: { contains: 'Internet', mode: 'insensitive' } }, { serviceType: null }],
    };
  }

  private async validateRule(actor: ActorContext, companyId: string, input: ReminderDto) {
    const name = input.name.trim();
    if (!name) throw new AppError('INVALID_NAME', 'Ingrese el nombre del recordatorio.', 400);
    const event = eventByCode(input.eventCode);
    if (!event) throw new AppError('INVALID_EVENT', 'Seleccione un evento válido.', 400);
    const sequenceIssue = sequenceError(input.moments);
    if (sequenceIssue) throw new AppError('INVALID_SEQUENCE', sequenceIssue, 400);
    const message = input.messageBody.trim();
    if (!message) throw new AppError('INVALID_MESSAGE', 'Redacte el mensaje de WhatsApp.', 400);
    const variableIssue = messageVariableError(input.eventCode, message);
    if (variableIssue) throw new AppError('INVALID_VARIABLES', variableIssue, 400);
    const session = await this.prisma.whatsAppSession.findFirst({ where: { id: input.whatsappSessionId, companyId } });
    if (!session) throw new AppError('INVALID_SENDER', 'Seleccione un remitente de WhatsApp de la empresa.', 400);
    if (session.status !== 'CONNECTED') {
      throw new AppError('SENDER_UNAVAILABLE', 'El remitente seleccionado no está conectado y no puede usarse para nuevos envíos.', 400);
    }
    if (input.recipientMode === 'GROUP' && !input.audienceType) {
      throw new AppError('INVALID_AUDIENCE', 'Defina el grupo de clientes.', 400);
    }
    const customerIds = [...new Set(input.customerIds ?? [])];
    if (input.recipientMode === 'MANUAL') {
      if (customerIds.length === 0) throw new AppError('INVALID_RECIPIENTS', 'Seleccione al menos un cliente.', 400);
      const found = await this.prisma.customer.count({
        where: { id: { in: customerIds }, deletedAt: null, ...this.scope(actor, companyId) },
      });
      if (found !== customerIds.length) {
        throw new AppError('INVALID_RECIPIENTS', 'Algunos clientes no pertenecen al ámbito permitido.', 400);
      }
    }
    return {
      name,
      description: input.description?.trim() || null,
      eventCode: input.eventCode,
      whatsappSessionId: input.whatsappSessionId,
      recipientMode: input.recipientMode,
      audienceType: input.recipientMode === 'GROUP' ? input.audienceType ?? 'ALL' : null,
      audienceFilters: input.recipientMode === 'GROUP' ? (input.audienceFilters ?? { status: 'ACTIVE', service: 'ALL' }) : {},
      customerIds: input.recipientMode === 'MANUAL' ? customerIds : [],
      moments: input.moments.map((moment) => ({
        amount: moment.direction === 'SAME' ? 0 : moment.amount,
        unit: moment.unit,
        direction: moment.direction,
      })),
      messageBody: message,
    };
  }

  private present(
    row: {
      id: string;
      name: string;
      description: string | null;
      eventCode: string;
      status: string;
      recipientMode: string;
      audienceType: string | null;
      audienceFilters: Prisma.JsonValue;
      moments: Array<{ amount: number; unit: string; direction: string }>;
      recipients: Array<{ customerId: string }>;
      whatsappSession: { id: string; label: string; status: string };
    },
    eventName: string,
  ) {
    const filters = (row.audienceFilters ?? {}) as AudienceFilters;
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      eventName,
      status: row.status,
      sendSummary: formatMomentSummary(row.moments),
      recipientSummary: recipientSummary(row.recipientMode, row.audienceType, filters, row.recipients.length),
      senderLabel: row.whatsappSession.label,
      senderStatus: row.whatsappSession.status,
    };
  }

  private async ruleOrThrow(actor: ActorContext, id: string, mode: 'view' | 'manage') {
    const full = await this.prisma.customerReminderRule.findFirst({
      where: { id, deletedAt: null },
      include: {
        moments: { orderBy: { sequence: 'asc' } },
        recipients: { select: { customerId: true } },
        whatsappSession: { select: { id: true, label: true, status: true } },
      },
    });
    if (!full) throw new AppError('NOT_FOUND', 'El recordatorio no existe.', 404);
    if (mode === 'manage') this.assertManage(actor, full.companyId);
    else this.assertView(actor, full.companyId);
    return full;
  }

  private resolveCompany(actor: ActorContext, companyId?: string) {
    const resolved = companyId?.trim() || actor.activeCompanyId || '';
    if (!resolved) throw new AppError('COMPANY_REQUIRED', 'Seleccione la empresa activa.', 400);
    if (!canAccessCompany(actor, resolved)) throw new AppError('FORBIDDEN', 'No tiene acceso a los registros de esta empresa.', 403);
    return resolved;
  }

  private scope(actor: ActorContext, companyId?: string) {
    if (companyId) return { companyId };
    if (isGeneralAdministrator(actor)) return {};
    return { companyId: { in: actor.memberships.map((membership) => membership.companyId) } };
  }

  private assertView(actor: ActorContext, companyId?: string) {
    if (companyId) {
      if (!canAccessCompany(actor, companyId) || !this.canView(actor, companyId)) {
        throw new AppError('FORBIDDEN', 'No tiene acceso a los registros de esta empresa.', 403);
      }
      return;
    }
    if (!this.canView(actor, actor.activeCompanyId) && !isGeneralAdministrator(actor)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para consultar recordatorios.', 403);
    }
  }

  private assertManage(actor: ActorContext, companyId: string) {
    if (!canAccessCompany(actor, companyId) || !this.canManage(actor, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a los registros de esta empresa.', 403);
    }
  }

  private canView(actor: ActorContext, companyId: string | null) {
    return hasPermission(actor, 'reminders.view', companyId) || hasPermission(actor, 'customers.view', companyId);
  }

  private canManage(actor: ActorContext, companyId: string | null) {
    return hasPermission(actor, 'reminders.manage', companyId) || hasPermission(actor, 'customers.manage', companyId);
  }

  private async audit(meta: RequestMeta, actor: ActorContext, action: string, entityId: string, companyId: string, values: Prisma.InputJsonValue) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'customer_reminder',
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

function maskSessionPhone(value: string | null): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `+${digits.slice(0, 2)} ${digits.slice(2, 3)}•• ••• ••${digits.slice(-2)}`;
}
