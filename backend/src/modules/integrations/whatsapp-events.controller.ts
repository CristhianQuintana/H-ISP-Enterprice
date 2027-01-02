import { Body, Controller, Headers, Post } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { Public } from '../identity/presentation/access.decorator';
import { WhatsAppRuntime } from './whatsapp-runtime';

const SESSION_EVENTS = new Set(['session.status.changed', 'session.qr.updated', 'session.connection.closed']);

@Controller('internal/whatsapp')
export class WhatsAppEventsController {
  constructor(
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
    private readonly runtime: WhatsAppRuntime,
  ) {}

  @Post('events')
  @Public()
  async receive(
    @Headers('authorization') authorization: string | undefined,
    @Body()
    body: {
      sessionId?: string;
      type?: string;
      payload?: {
        status?: string;
        phoneNumber?: string | null;
        loggedOut?: boolean;
        providerMessageId?: string | null;
        deliveryStatus?: string | null;
      };
    },
  ) {
    const token = this.config.values.whatsappServiceToken;
    if (!token || authorization !== `Bearer ${token}`) {
      throw new AppError('UNAUTHENTICATED', 'La solicitud interna no está autenticada.', 401);
    }
    if (!body.sessionId || !body.type || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.sessionId)) {
      throw new AppError('INVALID_EVENT', 'El evento interno no es válido.', 400);
    }
    if (body.type === 'message.delivery.updated') {
      await this.persistDelivery(body.payload?.providerMessageId ?? null, body.payload?.deliveryStatus ?? null);
      return { accepted: true };
    }
    if (!SESSION_EVENTS.has(body.type)) {
      return { accepted: true };
    }
    const loggedOut = body.payload?.loggedOut === true;
    const status = body.type === 'session.qr.updated'
      ? 'QR_REQUIRED'
      : body.type === 'session.connection.closed'
        ? (loggedOut ? 'LOGGED_OUT' : (body.payload?.status ?? 'RECONNECTING'))
        : (body.payload?.status ?? null);
    if (!status) {
      return { accepted: true };
    }
    this.runtime.applyEvent(body.sessionId, status, body.payload?.phoneNumber ?? null, null);
    await this.persist(body.sessionId, status, body.payload?.phoneNumber ?? null, loggedOut);
    return { accepted: true };
  }

  private async persistDelivery(providerMessageId: string | null, deliveryStatus: string | null) {
    if (!providerMessageId || !deliveryStatus) return;
    const rank = deliveryRank(deliveryStatus);
    const rows = await this.prisma.customerReminderDispatch.findMany({
      where: { providerResponse: providerMessageId },
      select: { id: true, deliveryStatus: true },
    });
    const now = new Date();
    for (const row of rows) {
      if (deliveryRank(row.deliveryStatus) > rank) continue;
      await this.prisma.customerReminderDispatch.update({
        where: { id: row.id },
        data: {
          deliveryStatus,
          ...(deliveryStatus === 'DELIVERY_ACK' || deliveryStatus === 'READ' ? { deliveredAt: now } : {}),
          ...(deliveryStatus === 'READ' ? { readAt: now } : {}),
        },
      });
    }
  }

  private async persist(sessionId: string, status: string, phoneNumber: string | null, loggedOut: boolean) {
    const crmStatus = crmStatusOf(status, loggedOut);
    try {
      await this.prisma.whatsAppSession.updateMany({
        where: { id: sessionId, deletedAt: null },
        data: {
          status: crmStatus,
          pairingState: status,
          lastError: crmStatus === 'ERROR' ? 'La sesión de WhatsApp informó un error.' : null,
          ...(crmStatus === 'CONNECTED' ? { lastConnectedAt: new Date(), lastActivityAt: new Date(), pairingExpiresAt: null } : {}),
          ...(phoneNumber ? { phoneE164: phoneNumber } : {}),
        },
      });
    } catch {
      await this.prisma.whatsAppSession.updateMany({
        where: { id: sessionId, deletedAt: null },
        data: {
          status: crmStatus,
          pairingState: status,
          lastError: crmStatus === 'ERROR' ? 'La sesión de WhatsApp informó un error.' : null,
          ...(crmStatus === 'CONNECTED' ? { lastConnectedAt: new Date(), lastActivityAt: new Date(), pairingExpiresAt: null } : {}),
        },
      });
    }
  }
}

function deliveryRank(status: string | null | undefined): number {
  if (status === 'READ') return 4;
  if (status === 'DELIVERY_ACK') return 3;
  if (status === 'SERVER_ACK') return 2;
  if (status === 'ERROR') return 1;
  return 0;
}

function crmStatusOf(status: string, loggedOut: boolean): string {
  if (status === 'CONNECTED') return 'CONNECTED';
  if (status === 'ERROR') return 'ERROR';
  if (status === 'DISCONNECTED' || status === 'LOGGED_OUT' || loggedOut) return 'DISCONNECTED';
  if (status === 'NOT_CONFIGURED') return 'PENDING';
  return 'CONNECTING';
}
