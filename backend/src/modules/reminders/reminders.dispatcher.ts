import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../platform/database/prisma.service';
import {
  addCalendarOffset,
  limaDateKey,
  limaSendAt,
  normalizePhone,
  pastSendPolicy,
  renderMessage,
  type AudienceFilters,
  type MomentDirection,
  type MomentUnit,
} from './reminder-rules';
import { RemindersService } from './reminders.service';
import { WhatsAppSender } from './whatsapp-sender';

const MAX_ATTEMPTS = 5;
const SEND_HOUR = 9;

@Injectable()
export class RemindersDispatcher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RemindersDispatcher.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly reminders: RemindersService,
    private readonly sender: WhatsAppSender,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.tick();
    }, 30_000);
    void this.tick();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.scheduleDue();
      await this.promoteDue();
      await this.sendDue();
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : 'No se pudo procesar la cola de recordatorios.');
    } finally {
      this.running = false;
    }
  }

  private async scheduleDue() {
    const rules = await this.prisma.customerReminderRule.findMany({
      where: { deletedAt: null, status: 'ACTIVE' },
      include: {
        moments: { orderBy: { sequence: 'asc' } },
        recipients: { select: { customerId: true } },
      },
      take: 50,
    });
    const now = new Date();
    for (const rule of rules) {
      const events = await this.loadEvents(rule.companyId, rule.eventCode);
      const recipients = await this.resolveRecipients(rule);
      for (const event of events) {
        if (!recipients.has(event.customerId)) continue;
        for (const moment of rule.moments) {
          const sendDate = addCalendarOffset(event.eventDate, {
            amount: moment.amount,
            unit: moment.unit as MomentUnit,
            direction: moment.direction as MomentDirection,
          });
          const scheduledAt = limaSendAt(sendDate, SEND_HOUR);
          const key = `${rule.id}:${moment.id}:${event.customerId}:${event.sourceType}:${event.sourceId}:${event.eventDate.toISOString().slice(0, 10)}`;
          const existing = await this.prisma.customerReminderDispatch.findUnique({ where: { idempotencyKey: key } });
          if (existing) continue;
          const policy = pastSendPolicy(scheduledAt, now);
          await this.prisma.customerReminderDispatch.create({
            data: {
              companyId: rule.companyId,
              ruleId: rule.id,
              momentId: moment.id,
              customerId: event.customerId,
              whatsappSessionId: rule.whatsappSessionId,
              sourceType: event.sourceType,
              sourceId: event.sourceId,
              eventDate: event.eventDate,
              scheduledAt,
              status: policy === 'SKIP' ? 'SKIPPED' : 'PENDING',
              skipReason: policy === 'SKIP' ? 'PAST_DATE' : null,
              idempotencyKey: key,
            },
          }).catch(() => undefined);
        }
      }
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
        rule: true,
        customer: true,
        whatsappSession: true,
      },
      orderBy: { scheduledAt: 'asc' },
      take: 20,
    });
    for (const dispatch of due) {
      const claimed = await this.prisma.customerReminderDispatch.updateMany({
        where: { id: dispatch.id, status: 'QUEUED' },
        data: { attempts: { increment: 1 } },
      });
      if (!claimed.count) continue;
      if (dispatch.rule.deletedAt || dispatch.rule.status !== 'ACTIVE') {
        await this.finish(dispatch.id, 'CANCELLED', 'RULE_INACTIVE');
        continue;
      }
      if (!dispatch.customer.isActive || dispatch.customer.deletedAt) {
        await this.finish(dispatch.id, 'SKIPPED', 'CUSTOMER_INACTIVE');
        continue;
      }
      const phone = normalizePhone(dispatch.customer.phone);
      if (!phone) {
        await this.finish(dispatch.id, 'SKIPPED', 'INVALID_PHONE');
        continue;
      }
      if (dispatch.whatsappSession.status !== 'CONNECTED') {
        await this.retryOrFail(dispatch.id, dispatch.attempts + 1, 'La sesión de WhatsApp no está conectada.');
        continue;
      }
      const values = await this.messageValues(dispatch.customer.displayName, dispatch.customer.code, dispatch.sourceType, dispatch.sourceId);
      const body = renderMessage(dispatch.rule.messageBody, values);
      const result = await this.sender.send({
        sessionId: dispatch.whatsappSession.id,
        sessionName: dispatch.whatsappSession.sessionName,
        toPhone: phone,
        body,
        idempotencyKey: dispatch.idempotencyKey,
      });
      if (result.ok) {
        await this.prisma.customerReminderDispatch.update({
          where: { id: dispatch.id },
          data: { status: 'SENT', sentAt: new Date(), providerResponse: result.providerResponse ?? null, errorMessage: null },
        });
        continue;
      }
      if (result.retryable) {
        await this.retryOrFail(dispatch.id, dispatch.attempts + 1, result.errorMessage ?? 'No se pudo enviar el mensaje.');
      } else {
        await this.prisma.customerReminderDispatch.update({
          where: { id: dispatch.id },
          data: { status: 'FAILED', errorMessage: result.errorMessage ?? 'Envío fallido.', providerResponse: result.providerResponse ?? null },
        });
      }
    }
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
      return new Set(rows.filter((row) => normalizePhone(row.phone)).map((row) => row.id));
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
    return new Set(rows.filter((row) => normalizePhone(row.phone)).map((row) => row.id));
  }

  private async loadEvents(companyId: string, eventCode: string) {
    const today = limaDateKey(new Date());
    const from = new Date(`${today}T00:00:00.000Z`);
    from.setUTCDate(from.getUTCDate() - 40);
    const to = new Date(`${today}T00:00:00.000Z`);
    to.setUTCDate(to.getUTCDate() + 40);
    if (eventCode === 'RECEIPT_DUE') {
      const rows = await this.prisma.collectionObligation.findMany({
        where: { companyId, dueOn: { gte: from, lte: to }, status: { notIn: ['PAID', 'CANCELLED', 'VOID'] } },
        select: { id: true, customerId: true, dueOn: true },
      });
      return rows.filter((row) => row.dueOn).map((row) => ({
        customerId: row.customerId,
        sourceType: 'collection_obligation',
        sourceId: row.id,
        eventDate: row.dueOn as Date,
      }));
    }
    if (eventCode === 'RECEIPT_OVERDUE') {
      const rows = await this.prisma.collectionObligation.findMany({
        where: {
          companyId,
          dueOn: { gte: from, lt: new Date(`${today}T00:00:00.000Z`) },
          balanceAmount: { gt: 0 },
          status: { notIn: ['PAID', 'CANCELLED', 'VOID'] },
        },
        select: { id: true, customerId: true, dueOn: true },
      });
      return rows.filter((row) => row.dueOn).map((row) => ({
        customerId: row.customerId,
        sourceType: 'collection_obligation',
        sourceId: row.id,
        eventDate: row.dueOn as Date,
      }));
    }
    if (eventCode === 'INSTALLATION_SCHEDULED' || eventCode === 'MAINTENANCE_SCHEDULED') {
      const rows = await this.prisma.workOrder.findMany({
        where: {
          companyId,
          workType: eventCode === 'INSTALLATION_SCHEDULED' ? 'INSTALLATION' : 'MAINTENANCE',
          scheduledOn: { gte: from, lte: to },
          status: { notIn: ['CANCELLED', 'CANCELED'] },
        },
        select: { id: true, customerId: true, scheduledOn: true },
      });
      return rows.filter((row) => row.scheduledOn).map((row) => ({
        customerId: row.customerId,
        sourceType: 'work_order',
        sourceId: row.id,
        eventDate: row.scheduledOn as Date,
      }));
    }
    if (eventCode === 'CONTRACT_EXPIRY') {
      const [contracts, services] = await Promise.all([
        this.prisma.serviceContract.findMany({
          where: { companyId, endsOn: { gte: from, lte: to }, status: { notIn: ['CANCELLED', 'DRAFT'] } },
          select: { id: true, customerId: true, endsOn: true },
        }),
        this.prisma.customerService.findMany({
          where: { companyId, validUntil: { gte: from, lte: to }, deactivatedOn: null, openEndedValidity: false },
          select: { id: true, customerId: true, validUntil: true },
        }),
      ]);
      return [
        ...contracts.filter((row) => row.endsOn).map((row) => ({
          customerId: row.customerId,
          sourceType: 'service_contract',
          sourceId: row.id,
          eventDate: row.endsOn as Date,
        })),
        ...services.filter((row) => row.validUntil).map((row) => ({
          customerId: row.customerId,
          sourceType: 'customer_service',
          sourceId: row.id,
          eventDate: row.validUntil as Date,
        })),
      ];
    }
    return [];
  }

  private async messageValues(name: string, code: string, sourceType: string, sourceId: string) {
    const values: Record<string, string> = {
      nombre_cliente: name,
      codigo_cliente: code,
      monto: '',
      fecha_vencimiento: '',
      fecha_evento: '',
      servicio: '',
    };
    if (sourceType === 'collection_obligation') {
      const row = await this.prisma.collectionObligation.findUnique({
        where: { id: sourceId },
        include: { service: { select: { name: true, planName: true } } },
      });
      if (row) {
        values.monto = `${row.currency} ${row.balanceAmount.toString()}`;
        values.fecha_vencimiento = row.dueOn ? row.dueOn.toISOString().slice(0, 10) : '';
        values.servicio = row.service?.planName || row.service?.name || '';
      }
    }
    if (sourceType === 'work_order') {
      const row = await this.prisma.workOrder.findUnique({
        where: { id: sourceId },
        include: { service: { select: { name: true, planName: true } } },
      });
      if (row) {
        values.fecha_evento = row.scheduledOn ? row.scheduledOn.toISOString().slice(0, 10) : '';
        values.servicio = row.service?.planName || row.service?.name || '';
      }
    }
    if (sourceType === 'service_contract') {
      const row = await this.prisma.serviceContract.findUnique({ where: { id: sourceId } });
      if (row?.endsOn) values.fecha_vencimiento = row.endsOn.toISOString().slice(0, 10);
    }
    if (sourceType === 'customer_service') {
      const row = await this.prisma.customerService.findUnique({ where: { id: sourceId } });
      if (row) {
        values.fecha_vencimiento = row.validUntil ? row.validUntil.toISOString().slice(0, 10) : '';
        values.servicio = row.planName || row.name;
      }
    }
    return values;
  }
}
