import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../platform/database/prisma.service';
import { SmtpMailer } from '../identity/infrastructure/smtp-mailer';
import { IntegrationsService } from '../integrations/integrations.service';
import { WhatsAppRuntime } from '../integrations/whatsapp-runtime';
import { normalizePhone } from '../reminders/reminder-rules';

@Injectable()
export class ActivitiesDispatcher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ActivitiesDispatcher.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: SmtpMailer,
    private readonly whatsapp: WhatsAppRuntime,
    private readonly integrations: IntegrationsService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.tick();
    }, 20_000);
    void this.tick();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const due = await this.prisma.activityNotificationDelivery.findMany({
        where: { status: 'SCHEDULED', scheduledAt: { lte: new Date() } },
        include: {
          recipient: true,
          reminder: true,
          activity: true,
        },
        orderBy: { scheduledAt: 'asc' },
        take: 40,
      });
      for (const delivery of due) {
        const claimed = await this.prisma.activityNotificationDelivery.updateMany({
          where: { id: delivery.id, status: 'SCHEDULED' },
          data: { status: 'SENDING', attempts: { increment: 1 } },
        });
        if (!claimed.count) continue;
        if (delivery.activity.deletedAt || delivery.activity.status === 'CANCELLED') {
          await this.prisma.activityNotificationDelivery.update({
            where: { id: delivery.id },
            data: { status: 'CANCELLED' },
          });
          continue;
        }
        try {
          if (delivery.channel === 'EMAIL') {
            await this.sendEmail(delivery);
          } else if (delivery.channel === 'WHATSAPP') {
            await this.sendWhatsApp(delivery);
          }
          await this.prisma.activityNotificationDelivery.update({
            where: { id: delivery.id },
            data: { status: 'SENT', sentAt: new Date(), errorMessage: null },
          });
          if (delivery.recipientId) {
            await this.prisma.activityRecipient.update({
              where: { id: delivery.recipientId },
              data: { deliveryStatus: 'SENT' },
            });
          }
          if (delivery.reminderId) {
            await this.prisma.activityReminder.update({
              where: { id: delivery.reminderId },
              data: { status: 'SENT' },
            });
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Error de entrega.';
          const attempts = delivery.attempts + 1;
          const retry = attempts < 3;
          await this.prisma.activityNotificationDelivery.update({
            where: { id: delivery.id },
            data: {
              status: retry ? 'SCHEDULED' : 'FAILED',
              errorMessage: message.slice(0, 500),
              scheduledAt: retry ? new Date(Date.now() + attempts * 60_000) : delivery.scheduledAt,
            },
          });
          if (!retry && delivery.recipientId) {
            await this.prisma.activityRecipient.update({
              where: { id: delivery.recipientId },
              data: { deliveryStatus: 'FAILED' },
            });
          }
          this.logger.warn(`Entrega ${delivery.id} falló: ${message}`);
        }
      }
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : 'Fallo del despachador de actividades.');
    } finally {
      this.running = false;
    }
  }

  private async sendEmail(delivery: {
    id: string;
    activityId: string;
    recipientId: string | null;
    scheduledAt: Date;
    recipient: { email: string | null } | null;
    reminder: { leadMinutes: number } | null;
    activity: {
      emailSubject: string | null;
      title: string;
      allDay: boolean;
      startAt: Date;
      description: string | null;
      responsibleAreaLabel: string | null;
      sourceRecordLabel: string | null;
    };
  }) {
    const email = delivery.recipient?.email?.trim();
    if (!email) throw new Error('El destinatario no tiene correo registrado.');
    const when = delivery.activity.allDay
      ? `${formatLocalDate(delivery.activity.startAt)} · Todo el día`
      : formatLocalDateTime(delivery.activity.startAt);
    const invitation = await this.isFirstChannelDelivery(delivery.activityId, delivery.recipientId, 'EMAIL', delivery.scheduledAt);
    await this.mailer.sendActivityReminder(email, {
      subject:
        delivery.activity.emailSubject ||
        (invitation ? `Invitación: ${delivery.activity.title}` : `Recordatorio: ${delivery.activity.title}`),
      title: delivery.activity.title,
      when,
      description: delivery.activity.description || 'Sin descripción adicional.',
      owner: delivery.activity.responsibleAreaLabel || 'Plataforma',
      linked: delivery.activity.sourceRecordLabel,
      kind: invitation ? 'invitation' : 'reminder',
    });
  }

  private async sendWhatsApp(delivery: {
    id: string;
    activityId: string;
    recipientId: string | null;
    scheduledAt: Date;
    idempotencyKey: string;
    recipient: { recipientType: string; recipientId: string | null; displayName: string } | null;
    activity: {
      companyId: string;
      title: string;
      allDay: boolean;
      startAt: Date;
      description: string | null;
      responsibleAreaLabel: string | null;
      sourceRecordLabel: string | null;
    };
  }) {
    const session = await this.resolveWhatsAppSession(delivery.activity.companyId);
    if (!session) throw new Error('No hay una sesión de WhatsApp configurada para esta empresa.');
    const live = await this.integrations.syncLive(session.id);
    if ((live?.status ?? session.status) !== 'CONNECTED') {
      throw new Error('La sesión de WhatsApp no está conectada.');
    }
    const phone = await this.resolveRecipientPhone(delivery.recipient);
    if (!phone) throw new Error('El destinatario no tiene un teléfono de WhatsApp registrado.');
    const when = delivery.activity.allDay
      ? `${formatLocalDate(delivery.activity.startAt)} · Todo el día`
      : formatLocalDateTime(delivery.activity.startAt);
    const invitation = await this.isFirstChannelDelivery(delivery.activityId, delivery.recipientId, 'WHATSAPP', delivery.scheduledAt);
    const body = [
      invitation ? 'Invitación' : 'Recordatorio',
      delivery.activity.title,
      `Fecha y hora: ${when}`,
      `Responsable: ${delivery.activity.responsibleAreaLabel || 'Plataforma'}`,
      delivery.activity.sourceRecordLabel ? `Registro vinculado: ${delivery.activity.sourceRecordLabel}` : '',
      delivery.activity.description || '',
    ]
      .filter(Boolean)
      .join('\n');
    const result = await this.whatsapp.sendText(session.id, phone, body, delivery.idempotencyKey);
    if (!result.ok) {
      throw new Error(result.errorMessage || 'No se pudo enviar el mensaje de WhatsApp.');
    }
  }

  private async resolveWhatsAppSession(companyId: string) {
    const sessions = await this.prisma.whatsAppSession.findMany({
      where: { companyId, deletedAt: null },
      orderBy: { updatedAt: 'desc' },
    });
    return sessions.find((item) => item.status === 'CONNECTED') ?? sessions[0] ?? null;
  }

  private async resolveRecipientPhone(
    recipient: { recipientType: string; recipientId: string | null } | null,
  ): Promise<string | null> {
    if (!recipient?.recipientId) return null;
    if (recipient.recipientType === 'STAFF') {
      const row = await this.prisma.employee.findFirst({
        where: { id: recipient.recipientId, deletedAt: null },
        select: { corporatePhone: true, personalPhone: true },
      });
      return normalizePhone(row?.corporatePhone || row?.personalPhone);
    }
    if (recipient.recipientType === 'CUSTOMER') {
      const row = await this.prisma.customer.findFirst({
        where: { id: recipient.recipientId, deletedAt: null },
        select: { phone: true },
      });
      return normalizePhone(row?.phone);
    }
    if (recipient.recipientType === 'SUPPLIER') {
      const row = await this.prisma.supplier.findFirst({
        where: { id: recipient.recipientId, deletedAt: null },
        select: { phone: true },
      });
      return normalizePhone(row?.phone);
    }
    return null;
  }

  private async isFirstChannelDelivery(
    activityId: string,
    recipientId: string | null,
    channel: string,
    scheduledAt: Date,
  ) {
    if (!recipientId) return true;
    const earlier = await this.prisma.activityNotificationDelivery.count({
      where: {
        activityId,
        recipientId,
        channel,
        scheduledAt: { lt: scheduledAt },
        status: { not: 'CANCELLED' },
      },
    });
    return earlier === 0;
  }
}

function formatLocalDate(value: Date) {
  return value.toLocaleDateString('es-PE', { timeZone: 'America/Lima' });
}

function formatLocalDateTime(value: Date) {
  return value.toLocaleString('es-PE', { timeZone: 'America/Lima' });
}
