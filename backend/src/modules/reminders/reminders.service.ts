import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import { IntegrationsService } from '../integrations/integrations.service';
import { detectImage } from '../personnel/employee-photo';
import {
  DATE_SOURCES,
  DEFAULT_TEMPLATES,
  EVENT_CATALOG,
  PREVIEW_VALUES,
  REMINDER_LIMITS,
  allowedVariables,
  contextFromDirection,
  eventByCode,
  formatLimaDateTime,
  formatMomentSummary,
  limaDateKey,
  limaDateTimeLocal,
  limaDayStart,
  messageVariableError,
  parseScheduledAt,
  recipientSummary,
  renderMessage,
  sequenceError,
  statusLabel,
  unresolvedVariables,
  type AudienceFilters,
} from './reminder-rules';
import type { RecipientCountDto, ReminderDto, ReminderPreviewDto } from './reminders.dto';

interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class RemindersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly integrations: IntegrationsService,
    private readonly config: AppConfigService,
  ) {}

  async list(actor: ActorContext, query: { q?: string; status?: string; companyId?: string; kind?: string }) {
    this.assertView(actor, query.companyId);
    const where: Prisma.CustomerReminderRuleWhereInput = {
      deletedAt: null,
      ...this.scope(actor, query.companyId),
      ...(query.kind === 'ALERT' || query.kind === 'REMINDER' ? { kind: query.kind } : {}),
      ...(query.status && query.status !== 'ALL' ? { status: query.status } : {}),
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
        whatsappSession: { select: { id: true, label: true, status: true, phoneE164: true, usageLabel: true, code: true } },
        company: { select: { legalName: true, tradeName: true } },
      },
    });
    const progress = await this.progressByRule(rows);
    const recipientCounts = await this.recipientCounts(rows);
    return rows.map((row) => this.present(
      row,
      eventNames.get(row.eventCode) ?? row.customEventName ?? row.eventCode,
      progress.get(row.id),
      recipientCounts.get(row.id),
    ));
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
        where: { ...scope, status: { in: ['PENDING', 'QUEUED', 'SENDING'] } },
      }),
    ]);
    const waitingAlerts = await this.prisma.customerReminderRule.findMany({
      where: { deletedAt: null, kind: 'ALERT', status: 'PENDING_SEND', ...scope },
      include: { recipients: { select: { customerId: true } } },
    });
    const waitingCounts = await this.recipientCounts(waitingAlerts);
    let scheduledPending = 0;
    for (const alert of waitingAlerts) {
      const existing = await this.prisma.customerReminderDispatch.count({
        where: { ruleId: alert.id, sendGeneration: alert.sendGeneration },
      });
      if (existing === 0) scheduledPending += waitingCounts.get(alert.id) ?? 0;
    }
    return {
      configured,
      active,
      sentToday,
      pending: pending + scheduledPending,
      channel: 'WHATSAPP',
      channelLabel: 'WhatsApp',
      uniqueChannel: true,
    };
  }

  events() {
    return {
      events: EVENT_CATALOG.map((event) => ({ ...event, variables: [...event.variables] })),
      dateSources: DATE_SOURCES.map((item) => ({ ...item })),
      defaultTemplates: { ...DEFAULT_TEMPLATES },
    };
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
    const serviceNames = [...new Set(types.map((row) => (row.name || row.serviceType || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    return {
      districts: districts.map((row) => row.district).filter((value): value is string => Boolean(value)),
      services: [
        { code: 'ALL', name: 'Todos los servicios' },
        ...serviceNames.map((name) => ({ code: name, name })),
      ],
      companies,
    };
  }

  async sessions(actor: ActorContext, companyId?: string) {
    this.assertView(actor, companyId);
    const rows = await this.prisma.whatsAppSession.findMany({
      where: { ...this.scope(actor, companyId), deletedAt: null },
      orderBy: [{ status: 'asc' }, { label: 'asc' }],
    });
    const synced = await Promise.all(rows.map(async (row) => (await this.integrations.syncLive(row.id)) ?? row));
    return synced.map((row) => ({
      id: row.id,
      companyId: row.companyId,
      label: row.label,
      sessionName: row.sessionName,
      phoneMasked: maskSessionPhone(row.phoneE164),
      status: row.status,
      pairingState: row.pairingState,
      selectable: row.status === 'CONNECTED',
      lastError: row.status === 'ERROR' ? row.lastError : row.pairingState === 'RECONNECTING' ? 'Reconectando la sesión autenticada.' : null,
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
    const progress = await this.progressByRule([row]);
    const recipientCounts = await this.recipientCounts([row]);
    return {
      ...this.present(row, eventByCode(row.eventCode)?.name ?? row.customEventName ?? row.eventCode, progress.get(row.id), recipientCounts.get(row.id)),
      companyId: row.companyId,
      kind: row.kind,
      eventCode: row.eventCode,
      whatsappSessionId: row.whatsappSessionId,
      recipientMode: row.recipientMode,
      audienceType: row.audienceType,
      audienceFilters: row.audienceFilters,
      messageBody: row.messageBody,
      templateBefore: row.templateBefore,
      templateSameDay: row.templateSameDay,
      templateAfter: row.templateAfter,
      dateSource: row.dateSource,
      customEventName: row.customEventName,
      customEventDescription: row.customEventDescription,
      customEventAt: row.customEventAt?.toISOString() ?? null,
      customEventLocal: row.customEventAt ? limaDateTimeLocal(row.customEventAt) : null,
      repeatMonthly: Boolean(row.repeatMonthly),
      scheduledAt: row.scheduledAt?.toISOString() ?? null,
      scheduledLocal: row.scheduledAt ? limaDateTimeLocal(row.scheduledAt) : null,
      attachImage: row.attachImage,
      imageOriginalName: row.imageOriginalName,
      imageMimeType: row.imageMimeType,
      imageSizeBytes: row.imageSizeBytes,
      hasImage: Boolean(row.imageStorageKey),
      moments: row.moments.map((moment) => ({
        id: moment.id,
        sequence: moment.sequence,
        amount: moment.amount,
        unit: moment.unit,
        direction: moment.direction,
        templateContext: moment.templateContext,
        messageBody: moment.messageBody
          || (moment.templateContext === 'SAME' ? row.templateSameDay : moment.templateContext === 'AFTER' ? row.templateAfter : row.templateBefore)
          || row.messageBody,
      })),
      customerIds: row.recipients.map((item) => item.customerId),
      selectedCustomers: customers,
    };
  }

  async create(actor: ActorContext, input: ReminderDto, meta: RequestMeta) {
    const companyId = this.resolveCompany(actor, input.companyId);
    this.assertManage(actor, companyId);
    const data = await this.validateRule(actor, companyId, input);
    if (data.kind === 'ALERT' && data.status === 'PENDING_SEND' && data.attachImage) {
      throw new AppError('IMAGE_REQUIRED', 'Guarde la alerta y adjunte la imagen antes de confirmar el envío.', 400);
    }
    const created = await this.prisma.$transaction(async (tx) => {
      const rule = await tx.customerReminderRule.create({
        data: {
          companyId,
          name: data.name,
          description: data.description,
          eventCode: data.eventCode,
          kind: data.kind,
          status: data.status,
          sendGeneration: data.kind === 'ALERT' && data.status === 'PENDING_SEND' ? 1 : 0,
          whatsappSessionId: data.whatsappSessionId,
          recipientMode: data.recipientMode,
          audienceType: data.audienceType,
          audienceFilters: data.audienceFilters as Prisma.InputJsonValue,
          messageBody: data.messageBody,
          templateBefore: data.templateBefore,
          templateSameDay: data.templateSameDay,
          templateAfter: data.templateAfter,
          dateSource: data.dateSource,
          customEventName: data.customEventName,
          customEventDescription: data.customEventDescription,
          customEventAt: data.customEventAt,
          repeatMonthly: data.repeatMonthly,
          scheduledAt: data.scheduledAt,
          attachImage: data.attachImage,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
        },
      });
      await tx.customerReminderMoment.createMany({
        data: data.moments.map((moment, index) => ({
          ruleId: rule.id,
          sequence: index + 1,
          amount: moment.amount,
          unit: moment.unit,
          direction: moment.direction,
          templateContext: moment.templateContext,
          messageBody: moment.messageBody,
        })),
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
    if (current.kind === 'ALERT' && (current.status === 'PENDING_SEND' || current.status === 'SENDING')) {
      throw new AppError('ALERT_IN_PROGRESS', 'Esta alerta ya se está procesando.', 409);
    }
    const data = await this.validateRule(actor, current.companyId, input);
    if (input.activate && data.attachImage && !current.imageStorageKey) {
      throw new AppError('IMAGE_REQUIRED', 'Adjunte la imagen antes de confirmar el envío.', 400);
    }
    const execution = current.kind === 'ALERT' && input.activate ? this.alertExecutionPlan(current) : null;
    await this.prisma.$transaction(async (tx) => {
      await tx.customerReminderRule.update({
        where: { id },
        data: {
          name: data.name,
          description: data.description,
          eventCode: data.eventCode,
          kind: data.kind,
          whatsappSessionId: data.whatsappSessionId,
          recipientMode: data.recipientMode,
          audienceType: data.audienceType,
          audienceFilters: data.audienceFilters as Prisma.InputJsonValue,
          messageBody: data.messageBody,
          templateBefore: data.templateBefore,
          templateSameDay: data.templateSameDay,
          templateAfter: data.templateAfter,
          dateSource: data.dateSource,
          customEventName: data.customEventName,
          customEventDescription: data.customEventDescription,
          customEventAt: data.customEventAt,
          repeatMonthly: data.repeatMonthly,
          scheduledAt: data.scheduledAt,
          attachImage: data.attachImage,
          ...(data.attachImage ? {} : {
            imageStorageKey: null,
            imageOriginalName: null,
            imageMimeType: null,
            imageSizeBytes: null,
          }),
          ...(input.activate ? { status: data.status } : {}),
          ...(execution ? {
            sendGeneration: execution.sendGeneration,
            sentCount: execution.retry ? current.sentCount : 0,
            failedCount: execution.retry ? current.failedCount : 0,
            skippedCount: execution.retry ? current.skippedCount : 0,
          } : {}),
          updatedByUserId: actor.userId,
        },
      });
      await tx.customerReminderDispatch.updateMany({
        where: { ruleId: id, status: { in: ['PENDING', 'QUEUED'] } },
        data: { status: 'CANCELLED', skipReason: 'RULE_UPDATED' },
      });
      await this.syncMoments(tx, id, data.moments);
      await tx.customerReminderRecipient.deleteMany({ where: { ruleId: id } });
      if (data.customerIds.length > 0) {
        await tx.customerReminderRecipient.createMany({
          data: data.customerIds.map((customerId) => ({ ruleId: id, customerId })),
        });
      }
      if (execution?.retry) await this.resetFailedDispatches(tx, id, execution.sendGeneration);
    });
    if (!data.attachImage && current.imageStorageKey) {
      await rm(this.alertImageFile(current.imageStorageKey), { force: true }).catch(() => undefined);
    }
    await this.audit(meta, actor, 'reminders.updated', id, current.companyId, { name: data.name, sendGeneration: execution?.sendGeneration ?? current.sendGeneration });
    return this.get(actor, id);
  }

  async setStatus(actor: ActorContext, id: string, status: 'ACTIVE' | 'PAUSED' | 'DRAFT' | 'ARCHIVED' | 'PENDING_SEND' | 'CANCELLED', meta: RequestMeta) {
    const current = await this.ruleOrThrow(actor, id, 'manage');
    if (current.kind === 'ALERT' && status === 'PENDING_SEND') {
      if (current.attachImage && !current.imageStorageKey) {
        throw new AppError('IMAGE_REQUIRED', 'Adjunte la imagen antes de confirmar el envío.', 400);
      }
      const session = await this.prisma.whatsAppSession.findFirst({ where: { id: current.whatsappSessionId, companyId: current.companyId } });
      const liveSession = session ? ((await this.integrations.syncLive(session.id)) ?? session) : null;
      if (!liveSession || liveSession.status !== 'CONNECTED') {
        throw new AppError('SENDER_UNAVAILABLE', 'No se puede enviar la alerta porque el remitente de WhatsApp no está conectado.', 400);
      }
    }
    if (current.kind === 'REMINDER' && status === 'ACTIVE') {
      const session = await this.prisma.whatsAppSession.findFirst({ where: { id: current.whatsappSessionId, companyId: current.companyId } });
      if (!session || session.status !== 'CONNECTED') {
        throw new AppError('SENDER_UNAVAILABLE', 'No se puede activar la regla porque el remitente de WhatsApp no está conectado.', 400);
      }
    }
    const execution = current.kind === 'ALERT' && status === 'PENDING_SEND' ? this.alertExecutionPlan(current) : null;
    await this.prisma.$transaction(async (tx) => {
      await tx.customerReminderRule.update({
        where: { id },
        data: {
          status,
          updatedByUserId: actor.userId,
          ...(execution ? {
            sendGeneration: execution.sendGeneration,
            sentCount: execution.retry ? current.sentCount : 0,
            failedCount: execution.retry ? current.failedCount : 0,
            skippedCount: execution.retry ? current.skippedCount : 0,
          } : {}),
        },
      });
      if (execution?.retry) await this.resetFailedDispatches(tx, id, execution.sendGeneration);
    });
    if (status === 'PAUSED' || status === 'ARCHIVED' || status === 'CANCELLED') {
      await this.prisma.customerReminderDispatch.updateMany({
        where: { ruleId: id, status: { in: ['PENDING', 'QUEUED'] } },
        data: { status: 'CANCELLED', skipReason: status === 'PAUSED' ? 'RULE_PAUSED' : 'RULE_CANCELLED' },
      });
    }
    const action = status === 'PAUSED' ? 'reminders.paused' : status === 'ACTIVE' || status === 'PENDING_SEND' ? 'reminders.activated' : 'reminders.updated';
    await this.audit(meta, actor, action, id, current.companyId, { status });
    return this.get(actor, id);
  }

  async history(actor: ActorContext, id: string) {
    const rule = await this.ruleOrThrow(actor, id, 'view');
    const rows = await this.prisma.customerReminderDispatch.findMany({
      where: { ruleId: rule.id },
      orderBy: [{ sendGeneration: 'desc' }, { scheduledAt: 'desc' }],
      take: 200,
      include: {
        customer: { select: { displayName: true, code: true } },
      },
    });
    const currentRows = rows.filter((row) => row.sendGeneration === rule.sendGeneration);
    const serviceIds = [...new Set(rows.map((row) => row.serviceId).filter((value): value is string => Boolean(value)))];
    const services = serviceIds.length
      ? await this.prisma.customerService.findMany({ where: { id: { in: serviceIds } }, select: { id: true, name: true, planName: true } })
      : [];
    const serviceName = new Map(services.map((row) => [row.id, row.planName || row.name]));
    return {
      ruleId: rule.id,
      sendGeneration: rule.sendGeneration,
      evaluated: currentRows.length,
      sent: currentRows.filter((row) => row.status === 'SENT').length,
      failed: currentRows.filter((row) => row.status === 'FAILED').length,
      skipped: currentRows.filter((row) => row.status === 'SKIPPED').length,
      pending: currentRows.filter((row) => ['PENDING', 'QUEUED', 'SENDING'].includes(row.status)).length,
      items: rows.map((row) => ({
        id: row.id,
        customerName: row.customer.displayName,
        customerCode: row.customer.code,
        serviceName: row.serviceId ? serviceName.get(row.serviceId) ?? null : null,
        eventDate: row.eventDate.toISOString().slice(0, 10),
        scheduledAt: row.scheduledAt.toISOString(),
        sentAt: row.sentAt?.toISOString() ?? null,
        attemptedAt: (row.sentAt ?? row.updatedAt).toISOString(),
        status: row.status,
        skipReason: row.skipReason,
        errorMessage: row.errorMessage,
        attempts: row.attempts,
        recipientPhone: row.recipientPhone,
        providerMessageId: row.providerResponse,
        deliveryStatus: row.deliveryStatus,
        deliveredAt: row.deliveredAt?.toISOString() ?? null,
        readAt: row.readAt?.toISOString() ?? null,
        sendGeneration: row.sendGeneration,
        whatsappSessionId: row.whatsappSessionId,
      })),
    };
  }

  async progress(actor: ActorContext, id: string) {
    const rule = await this.ruleOrThrow(actor, id, 'view');
    const progress = await this.progressByRule([rule]);
    return {
      alertId: rule.id,
      status: rule.status,
      statusLabel: statusLabel(rule.kind, rule.status),
      sendGeneration: rule.sendGeneration,
      ...progress.get(rule.id),
    };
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
          kind: current.kind,
          status: 'DRAFT',
          whatsappSessionId: current.whatsappSessionId,
          recipientMode: current.recipientMode,
          audienceType: current.audienceType,
          audienceFilters: current.audienceFilters as Prisma.InputJsonValue,
          messageBody: current.messageBody,
          templateBefore: current.templateBefore,
          templateSameDay: current.templateSameDay,
          templateAfter: current.templateAfter,
          dateSource: current.dateSource,
          customEventName: current.customEventName,
          customEventDescription: current.customEventDescription,
          customEventAt: current.customEventAt,
          repeatMonthly: current.repeatMonthly,
          scheduledAt: current.scheduledAt,
          attachImage: current.attachImage,
          imageStorageKey: current.imageStorageKey,
          imageOriginalName: current.imageOriginalName,
          imageMimeType: current.imageMimeType,
          imageSizeBytes: current.imageSizeBytes,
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
          templateContext: moment.templateContext,
          messageBody: moment.messageBody,
        })),
      });
      if (current.recipients.length > 0) {
        await tx.customerReminderRecipient.createMany({
          data: current.recipients.map((item) => ({ ruleId: rule.id, customerId: item.customerId })),
        });
      }
      return rule;
    });
    if (current.imageStorageKey && created.imageStorageKey) {
      const source = this.alertImageFile(current.imageStorageKey);
      const extension = path.extname(current.imageStorageKey) || '.jpg';
      const storageKey = path.posix.join('reminders', current.companyId, created.id, `${randomUUID()}${extension}`);
      const target = this.alertImageFile(storageKey);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, await readFile(source));
      await this.prisma.customerReminderRule.update({
        where: { id: created.id },
        data: { imageStorageKey: storageKey },
      });
    }
    await this.audit(meta, actor, 'reminders.duplicated', created.id, current.companyId, { sourceId: id });
    return this.get(actor, created.id);
  }

  async saveImage(actor: ActorContext, id: string, file: { buffer: Buffer; mimeType: string; originalName: string }, meta: RequestMeta) {
    const current = await this.ruleOrThrow(actor, id, 'manage');
    if (current.kind !== 'ALERT') throw new AppError('INVALID_FILE', 'Solo las alertas admiten una imagen adjunta.', 400);
    const detected = detectImage(file.buffer);
    if (!detected || file.buffer.length > 5 * 1024 * 1024 || file.originalName.length > 180) {
      throw new AppError('INVALID_FILE', 'Adjunte una imagen JPEG, PNG o WebP de hasta 5 MB.', 400);
    }
    const extension = detected === 'image/png' ? 'png' : detected === 'image/webp' ? 'webp' : 'jpg';
    const storageKey = path.posix.join('reminders', current.companyId, current.id, `${randomUUID()}.${extension}`);
    const absolute = this.alertImageFile(storageKey);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    const previous = current.imageStorageKey;
    await this.prisma.customerReminderRule.update({
      where: { id: current.id },
      data: {
        attachImage: true,
        imageStorageKey: storageKey,
        imageOriginalName: file.originalName.slice(0, 255),
        imageMimeType: detected,
        imageSizeBytes: file.buffer.length,
        updatedByUserId: actor.userId,
      },
    });
    if (previous && previous !== storageKey) await rm(this.alertImageFile(previous), { force: true }).catch(() => undefined);
    await this.audit(meta, actor, 'reminders.image_uploaded', current.id, current.companyId, { originalName: file.originalName, sizeBytes: file.buffer.length });
    return this.get(actor, current.id);
  }

  async readImage(actor: ActorContext, id: string) {
    const current = await this.ruleOrThrow(actor, id, 'view');
    if (!current.imageStorageKey || !current.imageMimeType) throw new AppError('NOT_FOUND', 'La alerta no tiene una imagen adjunta.', 404);
    const buffer = await readFile(this.alertImageFile(current.imageStorageKey));
    return { buffer, mimeType: current.imageMimeType, originalName: current.imageOriginalName ?? 'imagen' };
  }

  async removeImage(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.ruleOrThrow(actor, id, 'manage');
    if (current.imageStorageKey) await rm(this.alertImageFile(current.imageStorageKey), { force: true }).catch(() => undefined);
    await this.prisma.customerReminderRule.update({
      where: { id: current.id },
      data: {
        attachImage: false,
        imageStorageKey: null,
        imageOriginalName: null,
        imageMimeType: null,
        imageSizeBytes: null,
        updatedByUserId: actor.userId,
      },
    });
    await this.audit(meta, actor, 'reminders.image_removed', current.id, current.companyId, {});
    return this.get(actor, current.id);
  }

  async loadAlertImage(rule: { attachImage: boolean; imageStorageKey: string | null; imageMimeType: string | null }) {
    if (!rule.attachImage) return null;
    if (!rule.imageStorageKey || !rule.imageMimeType) {
      throw new AppError('IMAGE_MISSING', 'La alerta indica una imagen adjunta, pero el archivo no está disponible.', 400);
    }
    const buffer = await readFile(this.alertImageFile(rule.imageStorageKey));
    return { buffer, mimeType: rule.imageMimeType };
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
    const missing = unresolvedVariables(input.messageBody, PREVIEW_VALUES);
    return {
      demo: true,
      demoLabel: 'Vista previa con datos de prueba. No corresponde a un cliente real y el mensaje no ha sido enviado.',
      message: renderMessage(input.messageBody, PREVIEW_VALUES),
      recipientCount: count,
      variables: allowedVariables(input.eventCode),
      unresolved: missing,
      values: PREVIEW_VALUES,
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
    if (service === 'INTERNET') {
      return {
        deactivatedOn: null,
        iptvEnabled: false,
        OR: [{ serviceType: { contains: 'Internet', mode: 'insensitive' } }, { name: { contains: 'Internet', mode: 'insensitive' } }, { serviceType: null }],
      };
    }
    return {
      deactivatedOn: null,
      OR: [
        { name: { equals: service, mode: 'insensitive' } },
        { serviceType: { equals: service, mode: 'insensitive' } },
        { planName: { equals: service, mode: 'insensitive' } },
      ],
    };
  }

  private async validateRule(actor: ActorContext, companyId: string, input: ReminderDto) {
    const kind = input.kind === 'ALERT' ? 'ALERT' : 'REMINDER';
    const name = input.name.trim();
    if (!name) throw new AppError('INVALID_NAME', kind === 'ALERT' ? 'Ingrese el nombre de la alerta.' : 'Ingrese el nombre del recordatorio.', 400);
    const eventCode = kind === 'ALERT' ? 'ALERT' : input.eventCode;
    if (kind === 'REMINDER') {
      const event = eventByCode(eventCode);
      if (!event) throw new AppError('INVALID_EVENT', 'Seleccione un evento válido.', 400);
      if (eventCode === 'CUSTOM') {
        if (!input.customEventName?.trim()) throw new AppError('INVALID_EVENT', 'Ingrese el nombre del evento personalizado.', 400);
        if (!input.customEventAt || !parseScheduledAt(input.customEventAt)) {
          throw new AppError('INVALID_EVENT', 'Indique la fecha y hora del evento personalizado.', 400);
        }
      }
    }
    const moments = kind === 'ALERT'
      ? [{ amount: 0, unit: 'DAY' as const, direction: 'SAME' as const, templateContext: 'ALERT' as const, messageBody: input.messageBody.trim() }]
      : (input.moments ?? []).map((moment) => ({
          id: moment.id,
          amount: moment.direction === 'SAME' ? 0 : moment.amount,
          unit: moment.unit,
          direction: moment.direction,
          templateContext: moment.templateContext ?? contextFromDirection(moment.direction),
          messageBody: (moment.messageBody ?? '').trim(),
        }));
    if (kind === 'REMINDER') {
      const sequenceIssue = sequenceError(moments);
      if (sequenceIssue) throw new AppError('INVALID_SEQUENCE', sequenceIssue, 400);
    }
    const firstMomentBody = kind === 'REMINDER' ? (moments[0]?.messageBody ?? '') : '';
    const templateBefore = (moments.find((moment) => moment.templateContext === 'BEFORE')?.messageBody || input.templateBefore || firstMomentBody || input.messageBody).trim();
    const templateSameDay = (moments.find((moment) => moment.templateContext === 'SAME')?.messageBody || input.templateSameDay || firstMomentBody || input.messageBody).trim();
    const templateAfter = (moments.find((moment) => moment.templateContext === 'AFTER')?.messageBody || input.templateAfter || firstMomentBody || input.messageBody).trim();
    const message = (kind === 'ALERT' ? input.messageBody : firstMomentBody || templateBefore || input.messageBody).trim();
    if (!message) throw new AppError('INVALID_MESSAGE', 'Redacte el mensaje de WhatsApp.', 400);
    if (kind === 'REMINDER') {
      for (const [index, moment] of moments.entries()) {
        if (!moment.messageBody) {
          throw new AppError('INVALID_MESSAGE', `Redacte la plantilla del momento ${String(index + 1).padStart(2, '0')}.`, 400);
        }
        const variableIssue = messageVariableError(eventCode, moment.messageBody);
        if (variableIssue) throw new AppError('INVALID_VARIABLES', variableIssue, 400);
      }
    } else {
      const unknown = extractAlertUnknown(message);
      if (unknown) throw new AppError('INVALID_VARIABLES', unknown, 400);
    }
    const session = await this.prisma.whatsAppSession.findFirst({ where: { id: input.whatsappSessionId, companyId } });
    if (!session) throw new AppError('INVALID_SENDER', 'Seleccione un remitente de WhatsApp de la empresa.', 400);
    const liveSession = (await this.integrations.syncLive(session.id)) ?? session;
    if (input.activate && liveSession.status !== 'CONNECTED') {
      throw new AppError('SENDER_UNAVAILABLE', 'El remitente seleccionado no está conectado y no puede usarse para activar envíos.', 400);
    }
    const recipientMode = kind === 'REMINDER' ? 'GROUP' : input.recipientMode;
    if (recipientMode === 'GROUP' && input.audienceType && !['ALL', 'DOMESTIC', 'CORPORATE'].includes(input.audienceType)) {
      throw new AppError('INVALID_AUDIENCE', 'Defina el tipo de destinatario.', 400);
    }
    const customerIds = [...new Set(input.customerIds ?? [])];
    if (recipientMode === 'MANUAL') {
      if (customerIds.length === 0) throw new AppError('INVALID_RECIPIENTS', 'Seleccione al menos un cliente.', 400);
      const found = await this.prisma.customer.count({
        where: { id: { in: customerIds }, deletedAt: null, ...this.scope(actor, companyId) },
      });
      if (found !== customerIds.length) {
        throw new AppError('INVALID_RECIPIENTS', 'Algunos clientes no pertenecen al ámbito permitido.', 400);
      }
    }
    const scheduledAt = input.scheduledAt ? parseScheduledAt(input.scheduledAt) : null;
    if (input.scheduledAt && !scheduledAt) throw new AppError('INVALID_SCHEDULE', 'Indique una fecha y hora de programación válidas.', 400);
    const customEventAt = kind === 'REMINDER' && eventCode === 'CUSTOM' && input.customEventAt ? parseScheduledAt(input.customEventAt) : null;
    if (eventCode === 'CUSTOM' && input.customEventAt && !customEventAt) {
      throw new AppError('INVALID_EVENT', 'Indique una fecha y hora válidas para el evento personalizado.', 400);
    }
    const attachImage = kind === 'ALERT' && input.attachImage === true;
    const status = kind === 'ALERT'
      ? (input.activate ? 'PENDING_SEND' : 'DRAFT')
      : (input.activate ? 'ACTIVE' : 'DRAFT');
    return {
      name,
      description: input.description?.trim() || null,
      kind,
      eventCode,
      status,
      whatsappSessionId: input.whatsappSessionId,
      recipientMode,
      audienceType: recipientMode === 'GROUP' ? input.audienceType ?? 'ALL' : null,
      audienceFilters: recipientMode === 'GROUP' ? (input.audienceFilters ?? { status: 'ACTIVE', service: 'ALL' }) : {},
      customerIds: recipientMode === 'MANUAL' ? customerIds : [],
      moments,
      messageBody: message,
      templateBefore: kind === 'REMINDER' ? templateBefore : null,
      templateSameDay: kind === 'REMINDER' ? templateSameDay : null,
      templateAfter: kind === 'REMINDER' ? templateAfter : null,
      dateSource: kind === 'REMINDER' ? (eventCode === 'CUSTOM' ? null : eventByCode(eventCode)?.dateSource ?? null) : null,
      customEventName: eventCode === 'CUSTOM' ? input.customEventName?.trim() ?? null : null,
      customEventDescription: eventCode === 'CUSTOM' ? input.customEventDescription?.trim() || null : null,
      customEventAt,
      repeatMonthly: kind === 'REMINDER' && input.repeatMonthly === true,
      scheduledAt,
      attachImage,
    };
  }

  private present(
    row: {
      id: string;
      name: string;
      description: string | null;
      eventCode: string;
      kind?: string;
      status: string;
      recipientMode: string;
      audienceType: string | null;
      audienceFilters: Prisma.JsonValue;
      scheduledAt?: Date | null;
      lastRunAt?: Date | null;
      sentCount?: number;
      failedCount?: number;
      skippedCount?: number;
      sendGeneration?: number;
      customEventName?: string | null;
      attachImage?: boolean;
      imageOriginalName?: string | null;
      repeatMonthly?: boolean;
      moments: Array<{ amount: number; unit: string; direction: string }>;
      recipients: Array<{ customerId: string }>;
      whatsappSession: { id: string; label: string; status: string; phoneE164?: string | null; usageLabel?: string | null; code?: string | null };
      company?: { legalName: string; tradeName: string | null };
    },
    eventName: string,
    progress?: AlertProgress,
    recipientCount?: number,
  ) {
    const filters = (row.audienceFilters ?? {}) as AudienceFilters;
    const kind = row.kind ?? 'REMINDER';
    const totalRecipients = recipientCount ?? row.recipients.length;
    const snapshot = progress ?? emptyProgress(totalRecipients, row.status);
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      kind,
      eventName: row.customEventName || eventName,
      status: row.status,
      statusLabel: statusLabel(kind, row.status),
      sendSummary: kind === 'ALERT' ? (row.scheduledAt ? `Programada para ${formatLimaDateTime(row.scheduledAt)}` : 'Envío puntual') : formatMomentSummary(row.moments),
      recipientSummary: recipientSummary(row.recipientMode, row.audienceType, filters, totalRecipients),
      recipientCount: totalRecipients,
      senderLabel: row.whatsappSession.label,
      senderStatus: row.whatsappSession.status,
      senderPhoneMasked: maskSessionPhone(row.whatsappSession.phoneE164 ?? null),
      senderUsageLabel: row.whatsappSession.usageLabel || row.whatsappSession.code || null,
      companyName: row.company?.tradeName || row.company?.legalName || null,
      scheduledAt: row.scheduledAt?.toISOString() ?? null,
      scheduledLocal: row.scheduledAt ? limaDateTimeLocal(row.scheduledAt) : null,
      lastRunAt: row.lastRunAt?.toISOString() ?? null,
      sentCount: snapshot.sent,
      failedCount: snapshot.failed,
      skippedCount: snapshot.skipped,
      sendGeneration: row.sendGeneration ?? 0,
      attachImage: Boolean(row.attachImage),
      imageOriginalName: row.imageOriginalName ?? null,
      repeatMonthly: Boolean(row.repeatMonthly),
      momentCount: row.moments.length,
      cycleKey: snapshot.cycleKey ?? null,
      nextRunAt: snapshot.nextRunAt ?? null,
      lastExecutionAt: snapshot.lastExecutionAt ?? null,
      lastExecutionResult: snapshot.lastExecutionResult ?? null,
      progress: snapshot,
    };
  }

  private alertExecutionPlan(current: { status: string; sendGeneration: number }) {
    if (current.status === 'PENDING_SEND' || current.status === 'SENDING') {
      throw new AppError('ALERT_IN_PROGRESS', 'Esta alerta ya se está procesando.', 409);
    }
    const retry = current.status === 'PARTIAL' || current.status === 'ERROR';
    return { retry, sendGeneration: retry ? current.sendGeneration : current.sendGeneration + 1 };
  }

  private async resetFailedDispatches(tx: Prisma.TransactionClient, ruleId: string, sendGeneration: number) {
    await tx.customerReminderDispatch.updateMany({
      where: {
        ruleId,
        sendGeneration,
        OR: [
          { status: 'FAILED', providerResponse: null },
          { status: 'SENT', providerResponse: null },
          { status: 'SENDING', providerResponse: null },
        ],
      },
      data: { status: 'PENDING', errorMessage: null, skipReason: null, nextAttemptAt: null },
    });
  }

  private async progressByRule(rows: Array<{
    id: string;
    kind?: string;
    status: string;
    sendGeneration?: number;
    repeatMonthly?: boolean;
    moments: Array<{ id: string }>;
    recipients: Array<{ customerId: string }>;
  }>) {
    const result = new Map<string, AlertProgress>();
    if (rows.length === 0) return result;
    const dispatches = await this.prisma.customerReminderDispatch.findMany({
      where: { ruleId: { in: rows.map((row) => row.id) } },
      select: {
        ruleId: true,
        momentId: true,
        status: true,
        sendGeneration: true,
        cycleKey: true,
        scheduledAt: true,
        sentAt: true,
        updatedAt: true,
        skipReason: true,
      },
    });
    for (const row of rows) {
      if ((row.kind ?? 'REMINDER') === 'ALERT') {
        const generation = row.sendGeneration ?? 0;
        const current = dispatches.filter((item) => item.ruleId === row.id && item.sendGeneration === generation);
        result.set(row.id, buildProgress(current, row.recipients.length, row.status));
        continue;
      }
      result.set(row.id, buildReminderProgress(
        dispatches.filter((item) => item.ruleId === row.id),
        row.moments,
        row.status,
      ));
    }
    return result;
  }

  private async recipientCounts(rows: Array<{
    id: string;
    companyId: string;
    recipientMode: string;
    audienceType: string | null;
    audienceFilters: Prisma.JsonValue;
    recipients: Array<{ customerId: string }>;
  }>) {
    const result = new Map<string, number>();
    const cache = new Map<string, number>();
    for (const row of rows) {
      if (row.recipientMode === 'MANUAL') {
        result.set(row.id, row.recipients.length);
        continue;
      }
      const filters = (row.audienceFilters ?? {}) as AudienceFilters;
      const key = JSON.stringify({ companyId: row.companyId, audienceType: row.audienceType ?? 'ALL', filters });
      if (!cache.has(key)) {
        const count = await this.prisma.customer.count({
          where: this.companyAudienceWhere(row.audienceType ?? 'ALL', filters, row.companyId, { companyId: row.companyId }),
        });
        cache.set(key, count);
      }
      result.set(row.id, cache.get(key) ?? 0);
    }
    return result;
  }

  private alertImageFile(relative: string): string {
    const root = path.resolve(this.config.values.companyFilesDir);
    const absolute = path.resolve(root, relative);
    const prefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
    if (absolute !== root && !absolute.startsWith(prefix)) throw new AppError('INVALID_FILE', 'El archivo no es válido.', 400);
    return absolute;
  }

  private async syncMoments(
    tx: Prisma.TransactionClient,
    ruleId: string,
    moments: Array<{
      id?: string;
      amount: number;
      unit: string;
      direction: string;
      templateContext: string;
      messageBody: string;
    }>,
  ) {
    const existing = await tx.customerReminderMoment.findMany({
      where: { ruleId },
      orderBy: { sequence: 'asc' },
    });
    const resolved = moments.map((moment, index) => ({
      ...moment,
      id: moment.id && existing.some((row) => row.id === moment.id)
        ? moment.id
        : (!moments.some((item) => item.id) ? existing[index]?.id : undefined),
    }));
    const incomingIds = new Set(resolved.map((moment) => moment.id).filter((id): id is string => Boolean(id)));
    const keep = existing.filter((row) => incomingIds.has(row.id));
    const removeIds = existing.filter((row) => !incomingIds.has(row.id)).map((row) => row.id);
    if (removeIds.length > 0) {
      await tx.customerReminderMoment.deleteMany({ where: { id: { in: removeIds } } });
    }
    for (const [index, row] of keep.entries()) {
      await tx.customerReminderMoment.update({
        where: { id: row.id },
        data: { sequence: 1000 + index, amount: 9000 + index, unit: 'DAY', direction: 'SAME' },
      });
    }
    for (const [index, moment] of resolved.entries()) {
      const data = {
        sequence: index + 1,
        amount: moment.amount,
        unit: moment.unit,
        direction: moment.direction,
        templateContext: moment.templateContext,
        messageBody: moment.messageBody,
      };
      if (moment.id && keep.some((row) => row.id === moment.id)) {
        await tx.customerReminderMoment.update({ where: { id: moment.id }, data });
      } else {
        await tx.customerReminderMoment.create({ data: { ruleId, ...data } });
      }
    }
  }

  private async ruleOrThrow(actor: ActorContext, id: string, mode: 'view' | 'manage') {
    const full = await this.prisma.customerReminderRule.findFirst({
      where: { id, deletedAt: null },
      include: {
        moments: { orderBy: { sequence: 'asc' } },
        recipients: { select: { customerId: true } },
        whatsappSession: { select: { id: true, label: true, status: true, phoneE164: true, usageLabel: true, code: true } },
        company: { select: { legalName: true, tradeName: true } },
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

interface AlertProgress {
  mode?: 'RECIPIENTS' | 'MOMENTS';
  total: number;
  sent: number;
  pending: number;
  failed: number;
  skipped: number;
  processed: number;
  percent: number;
  momentsCompleted?: number;
  cycleKey?: string | null;
  nextRunAt?: string | null;
  lastExecutionAt?: string | null;
  lastExecutionResult?: string | null;
}

function emptyProgress(total: number, status: string): AlertProgress {
  return buildProgress([], total, status);
}

function buildProgress(rows: Array<{ status: string }>, recipientCount: number, status: string): AlertProgress {
  const sent = rows.filter((row) => row.status === 'SENT').length;
  const failed = rows.filter((row) => row.status === 'FAILED').length;
  const skipped = rows.filter((row) => row.status === 'SKIPPED' || row.status === 'CANCELLED').length;
  const pendingRows = rows.filter((row) => ['PENDING', 'QUEUED', 'SENDING'].includes(row.status)).length;
  const processed = sent + failed + skipped;
  const total = Math.max(rows.length, recipientCount, processed + pendingRows);
  const pending = Math.max(0, total - processed);
  const percent = total === 0 ? 0 : Math.round((processed / total) * 100);
  if (status === 'DRAFT' && rows.length === 0) {
    return { mode: 'RECIPIENTS', total: recipientCount, sent: 0, pending: recipientCount, failed: 0, skipped: 0, processed: 0, percent: 0 };
  }
  return { mode: 'RECIPIENTS', total, sent, pending, failed, skipped, processed, percent };
}

function buildReminderProgress(
  rows: Array<{
    momentId: string | null;
    status: string;
    cycleKey: string | null;
    scheduledAt: Date;
    sentAt: Date | null;
    updatedAt: Date;
    skipReason: string | null;
  }>,
  moments: Array<{ id: string }>,
  status: string,
): AlertProgress {
  const momentTotal = moments.length;
  const activeRows = rows.filter((row) => row.status !== 'CANCELLED');
  const cycleKeys = [...new Set(activeRows.map((row) => row.cycleKey).filter((value): value is string => Boolean(value)))].sort();
  const cycleKey = cycleKeys.find((key) => !cycleResolved(activeRows.filter((row) => row.cycleKey === key), moments))
    ?? cycleKeys[cycleKeys.length - 1]
    ?? null;
  const current = cycleKey ? activeRows.filter((row) => row.cycleKey === cycleKey) : activeRows;
  const sent = current.filter((row) => row.status === 'SENT').length;
  const failed = current.filter((row) => row.status === 'FAILED').length;
  const skipped = current.filter((row) => row.status === 'SKIPPED').length;
  const pending = current.filter((row) => ['PENDING', 'QUEUED', 'SENDING'].includes(row.status)).length;
  const momentsCompleted = moments.filter((moment) => {
    const momentRows = current.filter((row) => row.momentId === moment.id);
    return momentRows.length > 0 && momentRows.every((row) => row.status === 'SENT' || row.status === 'SKIPPED');
  }).length;
  const percent = momentTotal === 0 ? 0 : Math.round((momentsCompleted / momentTotal) * 100);
  const next = current
    .filter((row) => row.status === 'PENDING' || row.status === 'QUEUED')
    .sort((left, right) => left.scheduledAt.getTime() - right.scheduledAt.getTime())[0];
  const last = [...current]
    .filter((row) => ['SENT', 'SKIPPED', 'FAILED'].includes(row.status))
    .sort((left, right) => (right.sentAt ?? right.updatedAt).getTime() - (left.sentAt ?? left.updatedAt).getTime())[0];
  if (status === 'DRAFT' && current.length === 0) {
    return {
      mode: 'MOMENTS',
      total: momentTotal,
      sent: 0,
      pending: momentTotal,
      failed: 0,
      skipped: 0,
      processed: 0,
      percent: 0,
      momentsCompleted: 0,
      cycleKey,
      nextRunAt: null,
      lastExecutionAt: null,
      lastExecutionResult: null,
    };
  }
  return {
    mode: 'MOMENTS',
    total: momentTotal,
    sent,
    pending,
    failed,
    skipped,
    processed: momentsCompleted,
    percent,
    momentsCompleted,
    cycleKey,
    nextRunAt: next?.scheduledAt.toISOString() ?? null,
    lastExecutionAt: last ? (last.sentAt ?? last.updatedAt).toISOString() : null,
    lastExecutionResult: last ? reminderResultLabel(last.status, last.skipReason) : null,
  };
}

function cycleResolved(
  rows: Array<{ momentId: string | null; status: string }>,
  moments: Array<{ id: string }>,
) {
  if (moments.length === 0 || rows.length === 0) return false;
  return moments.every((moment) => {
    const momentRows = rows.filter((row) => row.momentId === moment.id);
    return momentRows.length > 0 && momentRows.every((row) => row.status === 'SENT' || row.status === 'SKIPPED');
  });
}

function reminderResultLabel(status: string, skipReason: string | null) {
  if (status === 'SENT') return 'Enviado';
  if (status === 'FAILED') return 'Fallido';
  if (status === 'SKIPPED') return skipReason === 'ALREADY_PAID' ? 'Omitido: deuda cancelada' : 'Omitido';
  return status;
}

function maskSessionPhone(value: string | null): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `+${digits.slice(0, 2)} ${digits.slice(2, 3)}•• ••• ••${digits.slice(-2)}`;
}

function extractAlertUnknown(message: string): string | null {
  const allowed = new Set([
    'nombre_cliente', 'codigo_cliente', 'empresa', 'monto', 'fecha_vencimiento', 'servicio',
    'numero_documento', 'estado_servicio', 'fecha_actual', 'fecha_evento',
  ]);
  const unknown = message.match(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi)?.map((item) => item.replace(/[{}\s]/g, '')) ?? [];
  const invalid = unknown.find((name) => !allowed.has(name));
  return invalid ? `La variable {{${invalid}}} no está disponible para esta alerta.` : null;
}
