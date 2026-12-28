import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../platform/database/prisma.service';
import { SmtpMailer } from '../identity/infrastructure/smtp-mailer';

@Injectable()
export class ActivitiesDispatcher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ActivitiesDispatcher.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: SmtpMailer,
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
            const email = delivery.recipient?.email?.trim();
            if (!email) throw new Error('El destinatario no tiene correo registrado.');
            const when = delivery.activity.allDay
              ? `${formatLocalDate(delivery.activity.startAt)} · Todo el día`
              : formatLocalDateTime(delivery.activity.startAt);
            await this.mailer.sendActivityReminder(email, {
              subject: delivery.activity.emailSubject || `Recordatorio: ${delivery.activity.title}`,
              title: delivery.activity.title,
              when,
              description: delivery.activity.description || 'Sin descripción adicional.',
              owner: delivery.activity.responsibleAreaLabel || 'H-ISP',
              linked: delivery.activity.sourceRecordLabel,
            });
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
          this.logger.warn(`Entrega ${delivery.id} falló: ${message}`);
        }
      }
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : 'Fallo del despachador de actividades.');
    } finally {
      this.running = false;
    }
  }
}

function formatLocalDate(value: Date) {
  return value.toLocaleDateString('es-PE', { timeZone: 'America/Lima' });
}

function formatLocalDateTime(value: Date) {
  return value.toLocaleString('es-PE', { timeZone: 'America/Lima' });
}
