import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../platform/database/prisma.service';
import { periodKeyFromDate, serviceDueOn } from '../finance/service-due-on';
import {
  addCalendarMonths,
  addCalendarOffset,
  cycleKeyFromDate,
  limaDateKey,
  limaSendAt,
  limaSendAtClock,
  normalizePhone,
  pastSendPolicy,
  renderMessage,
  templateForContext,
  unresolvedVariables,
  type AudienceFilters,
  type MomentDirection,
  type MomentUnit,
} from './reminder-rules';
import { RemindersService } from './reminders.service';
import { IntegrationsService } from '../integrations/integrations.service';
import { WhatsAppSender } from './whatsapp-sender';

const MAX_ATTEMPTS = 5;
const SEND_HOUR = 9;
const INACTIVE_SERVICE = ['SUSPENDED', 'SUSPENDIDO', 'CANCELLED', 'CANCELED', 'INACTIVE', 'BAJA', 'DEACTIVATED'];
const PAID_STATUSES = ['PAID', 'CANCELLED', 'VOID'];

interface LoadedEvent {
  customerId: string;
  serviceId: string | null;
  sourceType: string;
  sourceId: string;
  eventDate: Date;
}

@Injectable()
export class RemindersDispatcher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RemindersDispatcher.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private pending = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly reminders: RemindersService,
    private readonly sender: WhatsAppSender,
    private readonly integrations: IntegrationsService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.tick();
    }, 30_000);
    void this.recoverInterrupted().then(() => this.tick());
  }

  async runNow() {
    this.pending = true;
    while (this.running) await wait(50);
    await this.tick();
    for (let attempt = 0; attempt < 15; attempt += 1) {
      const remaining = await this.prisma.customerReminderDispatch.count({
        where: { status: { in: ['PENDING', 'QUEUED', 'SENDING'] }, rule: { kind: 'ALERT', status: 'SENDING', deletedAt: null } },
      });
      if (remaining === 0) break;
      await this.tick();
    }
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) {
      this.pending = true;
      return;
    }
    this.running = true;
    this.pending = false;
    try {
      await this.recoverInterrupted();
      await this.scheduleAlerts();
      await this.revalidatePending();
      await this.scheduleDue();
      await this.promoteDue();
      await this.sendDue();
      await this.closeAlerts();
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : 'No se pudo procesar la cola de recordatorios.');
    } finally {
      this.running = false;
      if (this.pending) void this.tick();
    }
  }

  private async scheduleAlerts() {
    const now = new Date();
    const alerts = await this.prisma.customerReminderRule.findMany({
      where: {
        deletedAt: null,
        kind: 'ALERT',
        status: 'PENDING_SEND',
        OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }],
      },
      include: { recipients: { select: { customerId: true } }, moments: { orderBy: { sequence: 'asc' } } },
      take: 20,
    });
    for (const alert of alerts) {
      const claimed = await this.prisma.customerReminderRule.updateMany({
        where: { id: alert.id, status: 'PENDING_SEND' },
        data: { status: 'SENDING', lastRunAt: now },
      });
      if (!claimed.count) continue;
      const recipients = await this.resolveRecipients(alert);
      const moment = alert.moments[0];
      this.logger.log(`Alerta ${alert.id} ejecución ${alert.sendGeneration}: ${recipients.size} destinatario(s), remitente ${alert.whatsappSessionId}.`);
      if (recipients.size === 0) {
        await this.prisma.customerReminderRule.update({
          where: { id: alert.id },
          data: { status: 'ERROR', sentCount: 0, failedCount: 0, skippedCount: 0, lastRunAt: now },
        });
        continue;
      }
      for (const customerId of recipients) {
        const key = `${alert.id}:${alert.sendGeneration}:alert:${customerId}`;
        const existing = await this.prisma.customerReminderDispatch.findUnique({ where: { idempotencyKey: key } })
          ?? (alert.sendGeneration === 0
            ? await this.prisma.customerReminderDispatch.findUnique({ where: { idempotencyKey: `${alert.id}:alert:${customerId}` } })
            : null);
        if (existing) {
          if (existing.status === 'SENT' && existing.providerResponse) continue;
          if (['PENDING', 'QUEUED', 'SENDING'].includes(existing.status)) continue;
          if (!existing.providerResponse) {
            await this.prisma.customerReminderDispatch.update({
              where: { id: existing.id },
              data: { status: 'PENDING', errorMessage: null, skipReason: null, nextAttemptAt: null },
            });
          }
          continue;
        }
        await this.prisma.customerReminderDispatch.create({
          data: {
            companyId: alert.companyId,
            ruleId: alert.id,
            momentId: moment?.id ?? null,
            customerId,
            whatsappSessionId: alert.whatsappSessionId,
            sourceType: 'alert',
            sourceId: alert.id,
            eventDate: new Date(`${limaDateKey(now)}T00:00:00.000Z`),
            scheduledAt: now,
            status: 'PENDING',
            sendGeneration: alert.sendGeneration,
            idempotencyKey: key,
          },
        }).catch(() => undefined);
      }
    }
  }

  private async scheduleDue() {
    const rules = await this.prisma.customerReminderRule.findMany({
      where: { deletedAt: null, kind: 'REMINDER', status: 'ACTIVE' },
      include: {
        moments: { orderBy: { sequence: 'asc' } },
        recipients: { select: { customerId: true } },
      },
      take: 50,
    });
    const now = new Date();
    for (const rule of rules) {
      const events = await this.loadEvents(rule);
      const recipients = await this.resolveRecipients(rule);
      const cycleKey = await this.activeCycleKey(rule, events);
      if (!cycleKey) {
        await this.prisma.customerReminderRule.update({ where: { id: rule.id }, data: { lastRunAt: now } });
        continue;
      }
      for (const event of events) {
        if (cycleKeyFromDate(event.eventDate) !== cycleKey) continue;
        if (!recipients.has(event.customerId)) continue;
        for (const moment of rule.moments) {
          const sendDate = addCalendarOffset(event.eventDate, {
            amount: moment.amount,
            unit: moment.unit as MomentUnit,
            direction: moment.direction as MomentDirection,
          });
          const scheduledAt = rule.eventCode === 'CUSTOM' && rule.customEventAt
            ? limaSendAtClock(sendDate, rule.customEventAt)
            : limaSendAt(sendDate, SEND_HOUR);
          const alreadySent = await this.prisma.customerReminderDispatch.findFirst({
            where: {
              ruleId: rule.id,
              momentId: moment.id,
              customerId: event.customerId,
              sourceId: event.sourceId,
              eventDate: event.eventDate,
              status: 'SENT',
            },
            select: { id: true },
          });
          if (alreadySent) continue;
          const key = `${rule.id}:${moment.id}:${event.sourceId}:${event.eventDate.toISOString().slice(0, 10)}`;
          const existing = await this.prisma.customerReminderDispatch.findUnique({ where: { idempotencyKey: key } });
          if (existing) continue;
          const policy = pastSendPolicy(scheduledAt, now);
          await this.prisma.customerReminderDispatch.create({
            data: {
              companyId: rule.companyId,
              ruleId: rule.id,
              momentId: moment.id,
              customerId: event.customerId,
              serviceId: event.serviceId,
              whatsappSessionId: rule.whatsappSessionId,
              sourceType: event.sourceType,
              sourceId: event.sourceId,
              eventDate: event.eventDate,
              cycleKey,
              scheduledAt,
              status: policy === 'SKIP' ? 'SKIPPED' : 'PENDING',
              skipReason: policy === 'SKIP' ? 'PAST_DATE' : null,
              idempotencyKey: key,
            },
          }).catch(() => undefined);
        }
      }
      await this.prisma.customerReminderRule.update({ where: { id: rule.id }, data: { lastRunAt: now } });
    }
  }

  private async promoteDue() {
    await this.prisma.customerReminderDispatch.updateMany({
      where: { status: 'PENDING', scheduledAt: { lte: new Date() } },
      data: { status: 'QUEUED' },
    });
  }

  private async sendDue() {
    const due = await this.prisma.customerReminderDispatch.findMany({
      where: {
        status: 'QUEUED',
        OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }],
      },
      include: {
        rule: { include: { recipients: { select: { customerId: true } } } },
        customer: true,
        whatsappSession: true,
        moment: true,
      },
      orderBy: { scheduledAt: 'asc' },
      take: 20,
    });
    const imageCache = new Map<string, { mimeType: string; buffer: Buffer } | null>();
    for (const dispatch of due) {
      const claimed = await this.prisma.customerReminderDispatch.updateMany({
        where: { id: dispatch.id, status: 'QUEUED' },
        data: { status: 'SENDING', attempts: { increment: 1 } },
      });
      if (!claimed.count) continue;
      try {
      if (dispatch.providerResponse) {
        await this.prisma.customerReminderDispatch.update({
          where: { id: dispatch.id },
          data: { status: 'SENT', errorMessage: null },
        });
        continue;
      }
      const alertActive = dispatch.rule.kind === 'ALERT' && ['SENDING', 'PENDING_SEND'].includes(dispatch.rule.status);
      const reminderActive = dispatch.rule.kind !== 'ALERT' && dispatch.rule.status === 'ACTIVE';
      if (dispatch.rule.deletedAt || (!alertActive && !reminderActive)) {
        await this.finish(dispatch.id, 'CANCELLED', 'RULE_INACTIVE');
        continue;
      }
      const skip = await this.executionSkip(dispatch);
      if (skip) {
        await this.finish(dispatch.id, 'SKIPPED', skip);
        if (skip === 'ALREADY_PAID') await this.skipRemainingForSource(dispatch);
        continue;
      }
      const phone = normalizePhone(dispatch.customer.phone);
      if (!phone) {
        await this.prisma.customerReminderDispatch.update({
          where: { id: dispatch.id },
          data: { status: 'FAILED', skipReason: 'INVALID_PHONE', errorMessage: 'El cliente no tiene un teléfono internacional válido.', recipientPhone: dispatch.customer.phone },
        });
        this.logger.warn(`Alerta ${dispatch.ruleId} ejecución ${dispatch.rule.sendGeneration}: destinatario ${dispatch.customerId} con teléfono inválido.`);
        continue;
      }
      const liveSession = await this.integrations.syncLive(dispatch.whatsappSession.id);
      if ((liveSession?.status ?? dispatch.whatsappSession.status) !== 'CONNECTED') {
        this.logger.warn(`Alerta ${dispatch.ruleId}: remitente ${dispatch.whatsappSessionId} no está operativo.`);
        await this.retryOrFail(dispatch.id, dispatch.attempts + 1, 'La sesión de WhatsApp no está conectada.');
        continue;
      }
      const values = await this.messageValues(dispatch);
      const context = dispatch.rule.kind === 'ALERT' ? 'ALERT' : (dispatch.moment?.templateContext ?? 'BEFORE');
      const template = (dispatch.moment?.messageBody || templateForContext(dispatch.rule, context)).trim();
      const missing = unresolvedVariables(template, values);
      if (missing.length > 0) {
        await this.finish(dispatch.id, 'FAILED', `UNRESOLVED_VARIABLE:${missing[0]}`);
        await this.prisma.customerReminderDispatch.update({
          where: { id: dispatch.id },
          data: { errorMessage: `No se pudo resolver la variable {{${missing[0]}}}. El mensaje no se envió.` },
        });
        continue;
      }
      const body = renderMessage(template, values);
      let image: { mimeType: string; buffer: Buffer } | null = null;
      if (dispatch.rule.kind === 'ALERT' && dispatch.rule.attachImage) {
        if (!imageCache.has(dispatch.rule.id)) {
          try {
            imageCache.set(dispatch.rule.id, await this.reminders.loadAlertImage(dispatch.rule));
          } catch (error) {
            imageCache.set(dispatch.rule.id, null);
            await this.prisma.customerReminderDispatch.update({
              where: { id: dispatch.id },
              data: {
                status: 'FAILED',
                errorMessage: error instanceof Error ? error.message : 'No se pudo leer la imagen adjunta.',
                renderedBody: body,
                recipientPhone: phone,
              },
            });
            continue;
          }
        }
        image = imageCache.get(dispatch.rule.id) ?? null;
        if (!image) {
          await this.prisma.customerReminderDispatch.update({
            where: { id: dispatch.id },
            data: {
              status: 'FAILED',
              errorMessage: 'La imagen adjunta no está disponible para el envío.',
              renderedBody: body,
              recipientPhone: phone,
            },
          });
          continue;
        }
      }
      const result = await this.sender.send({
        sessionId: dispatch.whatsappSession.id,
        sessionName: dispatch.whatsappSession.sessionName,
        toPhone: phone,
        body,
        idempotencyKey: dispatch.idempotencyKey,
        image,
      });
      if (result.ok && result.providerResponse) {
        await this.prisma.customerReminderDispatch.update({
          where: { id: dispatch.id },
          data: {
            status: 'SENT',
            sentAt: new Date(),
            providerResponse: result.providerResponse,
            deliveryStatus: 'SERVER_ACK',
            errorMessage: null,
            renderedBody: body,
            recipientPhone: phone,
          },
        });
        this.logger.log(`Alerta ${dispatch.ruleId} ejecución ${dispatch.rule.sendGeneration}: destinatario ${dispatch.customerId} aceptado por WhatsApp (${result.providerResponse}).`);
        await wait(800);
        continue;
      }
      if (result.retryable) {
        await this.retryOrFail(dispatch.id, dispatch.attempts + 1, result.errorMessage ?? 'No se pudo enviar el mensaje.');
      } else {
        await this.prisma.customerReminderDispatch.update({
          where: { id: dispatch.id },
          data: { status: 'FAILED', errorMessage: result.errorMessage ?? 'Envío fallido.', providerResponse: result.providerResponse ?? null, renderedBody: body, recipientPhone: phone },
        });
      }
      this.logger.warn(`Alerta ${dispatch.ruleId} ejecución ${dispatch.rule.sendGeneration}: destinatario ${dispatch.customerId} no aceptado. ${result.errorMessage ?? 'Sin detalle.'}`);
      await wait(800);
      } finally {
        if (dispatch.rule.kind === 'ALERT') await this.refreshAlertCounts(dispatch.ruleId, dispatch.rule.sendGeneration);
      }
    }
  }

  private async closeAlerts() {
    const sending = await this.prisma.customerReminderRule.findMany({
      where: { deletedAt: null, kind: 'ALERT', status: 'SENDING' },
      select: { id: true, sendGeneration: true },
    });
    for (const alert of sending) {
      const rows = await this.prisma.customerReminderDispatch.findMany({
        where: { ruleId: alert.id, sendGeneration: alert.sendGeneration },
        select: { status: true },
      });
      if (rows.length === 0) continue;
      if (rows.some((row) => ['PENDING', 'QUEUED', 'SENDING'].includes(row.status))) {
        await this.refreshAlertCounts(alert.id, alert.sendGeneration);
        continue;
      }
      const sent = rows.filter((row) => row.status === 'SENT').length;
      const failed = rows.filter((row) => row.status === 'FAILED').length;
      const skipped = rows.filter((row) => row.status === 'SKIPPED' || row.status === 'CANCELLED').length;
      const status = sent > 0 && failed === 0 && skipped === 0 ? 'SENT' : sent > 0 ? 'PARTIAL' : 'ERROR';
      await this.prisma.customerReminderRule.update({
        where: { id: alert.id },
        data: { status, sentCount: sent, failedCount: failed, skippedCount: skipped, lastRunAt: new Date() },
      });
      this.logger.log(`Alerta ${alert.id} ejecución ${alert.sendGeneration}: cierre ${status}. ${sent} aceptados, ${failed} fallidos, ${skipped} omitidos.`);
    }
  }

  private async recoverInterrupted() {
    const accepted = await this.prisma.customerReminderDispatch.updateMany({
      where: { status: 'SENDING', providerResponse: { not: null } },
      data: { status: 'SENT' },
    });
    const stale = await this.prisma.customerReminderDispatch.updateMany({
      where: { status: 'SENDING', providerResponse: null, updatedAt: { lt: new Date(Date.now() - 90_000) } },
      data: { status: 'QUEUED' },
    });
    if (accepted.count || stale.count) {
      this.logger.warn(`Recuperación de envíos interrumpidos: ${accepted.count} ya aceptados, ${stale.count} reanudados.`);
    }
  }

  private async refreshAlertCounts(ruleId: string, sendGeneration: number) {
    const rows = await this.prisma.customerReminderDispatch.findMany({
      where: { ruleId, sendGeneration },
      select: { status: true },
    });
    await this.prisma.customerReminderRule.update({
      where: { id: ruleId },
      data: {
        sentCount: rows.filter((row) => row.status === 'SENT').length,
        failedCount: rows.filter((row) => row.status === 'FAILED').length,
        skippedCount: rows.filter((row) => row.status === 'SKIPPED' || row.status === 'CANCELLED').length,
      },
    });
  }

  private async retryOrFail(id: string, attempts: number, errorMessage: string) {
    if (attempts >= MAX_ATTEMPTS) {
      await this.prisma.customerReminderDispatch.update({
        where: { id },
        data: { status: 'FAILED', errorMessage },
      });
      return;
    }
    const delayMs = Math.min(30 * 60_000, 30_000 * 2 ** Math.max(0, attempts - 1));
    await this.prisma.customerReminderDispatch.update({
      where: { id },
      data: { status: 'QUEUED', errorMessage, nextAttemptAt: new Date(Date.now() + delayMs) },
    });
  }

  private async finish(id: string, status: string, skipReason: string) {
    await this.prisma.customerReminderDispatch.update({
      where: { id },
      data: { status, skipReason },
    });
  }

  private async resolveRecipients(rule: {
    companyId: string;
    recipientMode: string;
    audienceType: string | null;
    audienceFilters: unknown;
    recipients: Array<{ customerId: string }>;
  }) {
    if (rule.recipientMode === 'MANUAL') {
      const rows = await this.prisma.customer.findMany({
        where: { id: { in: rule.recipients.map((item) => item.customerId) }, companyId: rule.companyId, deletedAt: null, isActive: true },
        select: { id: true, phone: true },
      });
      return new Set(rows.map((row) => row.id));
    }
    const where = this.reminders.companyAudienceWhere(
      rule.audienceType ?? 'ALL',
      (rule.audienceFilters ?? {}) as AudienceFilters,
      rule.companyId,
      { companyId: rule.companyId },
    );
    const rows = await this.prisma.customer.findMany({
      where: { ...where, isActive: true },
      select: { id: true, phone: true },
    });
    return new Set(rows.map((row) => row.id));
  }

  private async loadEvents(rule: {
    id: string;
    companyId: string;
    eventCode: string;
    dateSource: string | null;
    customEventAt: Date | null;
    repeatMonthly?: boolean;
    recipientMode: string;
    audienceType: string | null;
    audienceFilters: unknown;
    recipients: Array<{ customerId: string }>;
  }): Promise<LoadedEvent[]> {
    const today = limaDateKey(new Date());
    const from = new Date(`${today}T00:00:00.000Z`);
    from.setUTCDate(from.getUTCDate() - 40);
    const to = new Date(`${today}T00:00:00.000Z`);
    to.setUTCDate(to.getUTCDate() + 70);
    if (rule.eventCode === 'CUSTOM' && rule.customEventAt) {
      const baseDate = new Date(`${limaDateKey(rule.customEventAt)}T00:00:00.000Z`);
      const recipients = await this.resolveRecipients(rule);
      const dates = [baseDate];
      if (rule.repeatMonthly) {
        for (let month = 1; month <= 14; month += 1) dates.push(addCalendarMonths(baseDate, month));
      }
      return dates.flatMap((eventDate) => [...recipients].map((customerId) => ({
        customerId,
        serviceId: null,
        sourceType: 'custom_event',
        sourceId: customerId,
        eventDate,
      })));
    }
    if (rule.eventCode === 'RECEIPT_DUE' || (rule.eventCode === 'CUSTOM' && rule.dateSource === 'OBLIGATION_DUE_ON')) {
      return this.obligationEvents(rule.companyId, from, to, false);
    }
    if (rule.eventCode === 'RECEIPT_OVERDUE') {
      return this.obligationEvents(rule.companyId, from, new Date(`${today}T00:00:00.000Z`), true);
    }
    if (rule.eventCode === 'INSTALLATION_SCHEDULED' || rule.eventCode === 'MAINTENANCE_SCHEDULED' || rule.dateSource === 'WORK_ORDER_SCHEDULED') {
      const workType = rule.eventCode === 'MAINTENANCE_SCHEDULED' ? 'MAINTENANCE' : rule.eventCode === 'INSTALLATION_SCHEDULED' ? 'INSTALLATION' : undefined;
      const rows = await this.prisma.workOrder.findMany({
        where: {
          companyId: rule.companyId,
          ...(workType ? { workType } : {}),
          scheduledOn: { gte: from, lte: to },
          status: { notIn: ['CANCELLED', 'CANCELED'] },
        },
        select: { id: true, customerId: true, serviceId: true, scheduledOn: true },
      });
      return rows.filter((row) => row.scheduledOn).map((row) => ({
        customerId: row.customerId,
        serviceId: row.serviceId,
        sourceType: 'work_order',
        sourceId: row.id,
        eventDate: row.scheduledOn as Date,
      }));
    }
    if (rule.eventCode === 'CONTRACT_EXPIRY' || rule.dateSource === 'CONTRACT_ENDS_ON' || rule.dateSource === 'SERVICE_VALID_UNTIL') {
      return this.contractEvents(rule.companyId, from, to, rule.dateSource);
    }
    if (rule.dateSource === 'SERVICE_BILLING_DATE') {
      return this.billingDateEvents(rule.companyId, from, to);
    }
    if (rule.dateSource === 'SERVICE_ACTIVATED_ON') {
      const rows = await this.prisma.customerService.findMany({
        where: { companyId: rule.companyId, activatedOn: { gte: from, lte: to }, deactivatedOn: null },
        select: { id: true, customerId: true, activatedOn: true, recordedStatus: true },
      });
      return rows.filter((row) => row.activatedOn && !this.serviceInactive(row.recordedStatus)).map((row) => ({
        customerId: row.customerId,
        serviceId: row.id,
        sourceType: 'customer_service',
        sourceId: row.id,
        eventDate: row.activatedOn as Date,
      }));
    }
    return [];
  }

  private async obligationEvents(companyId: string, from: Date, to: Date, overdueOnly: boolean): Promise<LoadedEvent[]> {
    const rows = await this.prisma.collectionObligation.findMany({
      where: {
        companyId,
        dueOn: overdueOnly ? { gte: from, lt: to } : { gte: from, lte: to },
        status: { notIn: PAID_STATUSES },
        ...(overdueOnly ? { balanceAmount: { gt: 0 } } : {}),
      },
      select: { id: true, customerId: true, serviceId: true, dueOn: true, service: { select: { recordedStatus: true, deactivatedOn: true } } },
    });
    return rows.filter((row) => row.dueOn && !row.service?.deactivatedOn && !this.serviceInactive(row.service?.recordedStatus)).map((row) => ({
      customerId: row.customerId,
      serviceId: row.serviceId,
      sourceType: 'collection_obligation',
      sourceId: row.id,
      eventDate: row.dueOn as Date,
    }));
  }

  private async contractEvents(companyId: string, from: Date, to: Date, dateSource: string | null): Promise<LoadedEvent[]> {
    const events: LoadedEvent[] = [];
    if (dateSource !== 'SERVICE_VALID_UNTIL') {
      const contracts = await this.prisma.serviceContract.findMany({
        where: { companyId, endsOn: { gte: from, lte: to }, status: { notIn: ['CANCELLED', 'DRAFT'] } },
        select: { id: true, customerId: true, endsOn: true },
      });
      events.push(...contracts.filter((row) => row.endsOn).map((row) => ({
        customerId: row.customerId,
        serviceId: null,
        sourceType: 'service_contract',
        sourceId: row.id,
        eventDate: row.endsOn as Date,
      })));
    }
    if (dateSource !== 'CONTRACT_ENDS_ON') {
      const services = await this.prisma.customerService.findMany({
        where: { companyId, validUntil: { gte: from, lte: to }, deactivatedOn: null, openEndedValidity: false },
        select: { id: true, customerId: true, validUntil: true, recordedStatus: true },
      });
      events.push(...services.filter((row) => row.validUntil && !this.serviceInactive(row.recordedStatus)).map((row) => ({
        customerId: row.customerId,
        serviceId: row.id,
        sourceType: 'customer_service',
        sourceId: row.id,
        eventDate: row.validUntil as Date,
      })));
    }
    return events;
  }

  private async billingDateEvents(companyId: string, from: Date, to: Date): Promise<LoadedEvent[]> {
    const services = await this.prisma.customerService.findMany({
      where: { companyId, deactivatedOn: null },
      select: { id: true, customerId: true, billingDateMode: true, billingDate: true, recordedStatus: true },
    });
    const events: LoadedEvent[] = [];
    const cursor = new Date(from);
    while (cursor.getTime() <= to.getTime()) {
      const period = periodKeyFromDate(cursor);
      const fallback = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0));
      for (const service of services) {
        if (this.serviceInactive(service.recordedStatus)) continue;
        const due = serviceDueOn(period, fallback, service.billingDateMode, service.billingDate);
        if (due.getTime() < from.getTime() || due.getTime() > to.getTime()) continue;
        const obligation = await this.prisma.collectionObligation.findFirst({
          where: { companyId, serviceId: service.id, periodLabel: period, status: { notIn: PAID_STATUSES } },
          select: { id: true, dueOn: true, balanceAmount: true },
        });
        if (!obligation || Number(obligation.balanceAmount) <= 0) continue;
        events.push({
          customerId: service.customerId,
          serviceId: service.id,
          sourceType: 'collection_obligation',
          sourceId: obligation.id,
          eventDate: obligation.dueOn ?? due,
        });
      }
      cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1);
    }
    return events;
  }

  private async obligationSkip(sourceType: string, sourceId: string, serviceId: string | null, eventCode: string): Promise<string | null> {
    if (serviceId) {
      const service = await this.prisma.customerService.findUnique({
        where: { id: serviceId },
        select: { deactivatedOn: true, recordedStatus: true },
      });
      if (!service || service.deactivatedOn) return 'SERVICE_INACTIVE';
      if (this.serviceInactive(service.recordedStatus)) {
        return eventCode === 'RECEIPT_DUE' || eventCode === 'RECEIPT_OVERDUE' ? 'SERVICE_SUSPENDED' : 'SERVICE_INACTIVE';
      }
    }
    if (sourceType === 'work_order') {
      const workOrder = await this.prisma.workOrder.findUnique({
        where: { id: sourceId },
        select: { status: true, scheduledOn: true },
      });
      if (!workOrder || ['CANCELLED', 'CANCELED'].includes(workOrder.status) || !workOrder.scheduledOn) return 'EVENT_NOT_APPLICABLE';
    }
    if (sourceType === 'service_contract') {
      const contract = await this.prisma.serviceContract.findUnique({
        where: { id: sourceId },
        select: { status: true, endsOn: true },
      });
      if (!contract || ['CANCELLED', 'DRAFT'].includes(contract.status) || !contract.endsOn) return 'EVENT_NOT_APPLICABLE';
    }
    if (sourceType !== 'collection_obligation') return null;
    const obligation = await this.prisma.collectionObligation.findUnique({
      where: { id: sourceId },
      select: { status: true, balanceAmount: true, appliedAmount: true },
    });
    if (!obligation) return 'OBLIGATION_MISSING';
    const paid = await this.prisma.collectionPayment.count({
      where: { obligationId: sourceId },
    });
    if (PAID_STATUSES.includes(obligation.status) || Number(obligation.balanceAmount) <= 0) return 'ALREADY_PAID';
    if (paid > 0 && Number(obligation.balanceAmount) <= 0) return 'ALREADY_PAID';
    return null;
  }

  private async executionSkip(dispatch: {
    customerId: string;
    customer: { isActive: boolean; deletedAt: Date | null };
    sourceType: string;
    sourceId: string;
    serviceId: string | null;
    rule: {
      companyId: string;
      eventCode: string;
      recipientMode: string;
      audienceType: string | null;
      audienceFilters: unknown;
      recipients?: Array<{ customerId: string }>;
    };
  }) {
    if (!dispatch.customer.isActive || dispatch.customer.deletedAt) return 'CUSTOMER_INACTIVE';
    const recipients = await this.resolveRecipients({
      companyId: dispatch.rule.companyId,
      recipientMode: dispatch.rule.recipientMode,
      audienceType: dispatch.rule.audienceType,
      audienceFilters: dispatch.rule.audienceFilters,
      recipients: dispatch.rule.recipients ?? [],
    });
    if (!recipients.has(dispatch.customerId)) return 'AUDIENCE_EXCLUDED';
    return this.obligationSkip(dispatch.sourceType, dispatch.sourceId, dispatch.serviceId, dispatch.rule.eventCode);
  }

  private async skipRemainingForSource(dispatch: { ruleId: string; customerId: string; sourceId: string; cycleKey: string | null }) {
    await this.prisma.customerReminderDispatch.updateMany({
      where: {
        ruleId: dispatch.ruleId,
        customerId: dispatch.customerId,
        sourceId: dispatch.sourceId,
        ...(dispatch.cycleKey ? { cycleKey: dispatch.cycleKey } : {}),
        status: { in: ['PENDING', 'QUEUED'] },
      },
      data: { status: 'SKIPPED', skipReason: 'ALREADY_PAID' },
    });
  }

  private async revalidatePending() {
    const rows = await this.prisma.customerReminderDispatch.findMany({
      where: {
        status: { in: ['PENDING', 'QUEUED'] },
        rule: { deletedAt: null, kind: 'REMINDER', status: 'ACTIVE' },
      },
      include: {
        rule: { include: { recipients: { select: { customerId: true } } } },
        customer: true,
      },
      take: 200,
    });
    for (const dispatch of rows) {
      const skip = await this.executionSkip(dispatch);
      if (!skip) continue;
      await this.finish(dispatch.id, 'SKIPPED', skip);
      if (skip === 'ALREADY_PAID') await this.skipRemainingForSource(dispatch);
    }
  }

  private async activeCycleKey(
    rule: { id: string; repeatMonthly: boolean; eventCode: string; moments: Array<{ id: string }> },
    events: LoadedEvent[],
  ) {
    const eventCycles = [...new Set(events.map((event) => cycleKeyFromDate(event.eventDate)))].sort();
    if (eventCycles.length === 0) return null;
    const dispatches = await this.prisma.customerReminderDispatch.findMany({
      where: { ruleId: rule.id, status: { not: 'CANCELLED' } },
      select: { momentId: true, status: true, cycleKey: true },
    });
    for (const cycleKey of eventCycles) {
      const cycleRows = dispatches.filter((row) => row.cycleKey === cycleKey);
      const complete = rule.moments.length > 0 && cycleRows.length > 0 && rule.moments.every((moment) => {
        const momentRows = cycleRows.filter((row) => row.momentId === moment.id);
        return momentRows.length > 0 && momentRows.every((row) => row.status === 'SENT' || row.status === 'SKIPPED');
      });
      if (!complete) return cycleKey;
      if (!rule.repeatMonthly && rule.eventCode === 'CUSTOM') return null;
    }
    if (!rule.repeatMonthly && rule.eventCode === 'CUSTOM') return null;
    return eventCycles[eventCycles.length - 1] ?? null;
  }

  private serviceInactive(status: string | null | undefined) {
    return Boolean(status && INACTIVE_SERVICE.includes(status.toUpperCase()));
  }

  private async messageValues(dispatch: {
    customer: { displayName: string; code: string; companyId: string };
    sourceType: string;
    sourceId: string;
    serviceId: string | null;
    eventDate: Date;
    rule?: { customEventAt?: Date | null };
  }) {
    const company = await this.prisma.company.findUnique({
      where: { id: dispatch.customer.companyId },
      select: { legalName: true, tradeName: true },
    });
    const values: Record<string, string> = {
      nombre_cliente: dispatch.customer.displayName,
      codigo_cliente: dispatch.customer.code,
      empresa: company?.tradeName || company?.legalName || '',
      monto: '',
      fecha_vencimiento: dispatch.eventDate.toISOString().slice(0, 10),
      fecha_evento: dispatch.rule?.customEventAt
        ? limaDateKey(dispatch.rule.customEventAt)
        : dispatch.eventDate.toISOString().slice(0, 10),
      servicio: '',
      numero_documento: '',
      estado_servicio: '',
      fecha_actual: limaDateKey(new Date()),
    };
    if (dispatch.sourceType === 'collection_obligation') {
      const row = await this.prisma.collectionObligation.findUnique({
        where: { id: dispatch.sourceId },
        include: {
          service: { select: { name: true, planName: true, recordedStatus: true } },
          document: { select: { fullNumber: true } },
        },
      });
      if (row) {
        values.monto = `${row.currency} ${row.balanceAmount.toString()}`;
        values.fecha_vencimiento = row.dueOn ? row.dueOn.toISOString().slice(0, 10) : (values.fecha_vencimiento ?? '');
        values.servicio = row.service?.planName || row.service?.name || '';
        values.numero_documento = row.document?.fullNumber || '';
        values.estado_servicio = row.service?.recordedStatus || '';
      }
    }
    if (dispatch.sourceType === 'work_order') {
      const row = await this.prisma.workOrder.findUnique({
        where: { id: dispatch.sourceId },
        include: { service: { select: { name: true, planName: true, recordedStatus: true } } },
      });
      if (row) {
        values.fecha_evento = row.scheduledOn ? row.scheduledOn.toISOString().slice(0, 10) : (values.fecha_evento ?? '');
        values.servicio = row.service?.planName || row.service?.name || '';
        values.estado_servicio = row.service?.recordedStatus || '';
      }
    }
    if (dispatch.sourceType === 'service_contract') {
      const row = await this.prisma.serviceContract.findUnique({ where: { id: dispatch.sourceId } });
      if (row?.endsOn) values.fecha_vencimiento = row.endsOn.toISOString().slice(0, 10);
    }
    if (dispatch.sourceType === 'customer_service' || dispatch.serviceId) {
      const row = await this.prisma.customerService.findUnique({ where: { id: dispatch.serviceId ?? dispatch.sourceId } });
      if (row) {
        values.servicio = values.servicio || row.planName || row.name;
        values.estado_servicio = row.recordedStatus || '';
        if (!values.fecha_vencimiento && row.validUntil) values.fecha_vencimiento = row.validUntil.toISOString().slice(0, 10);
      }
    }
    return values;
  }
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
