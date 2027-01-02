import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, type ActorContext } from '../identity/domain/authorization';
import { IntegrationsService } from '../integrations/integrations.service';
import {
  collectionPeriodAccess,
  DEFAULT_AUTOMATION_DESCRIPTION,
  DEFAULT_AUTOMATION_NAME,
  DEFAULT_MESSAGE_TEMPLATE,
  isReceiptFormat,
  normalizePeriodKey,
  periodKeyOf,
  RECEIPT_TRIGGER,
  RECEIPT_VARIABLES,
  receiptIdempotencyKey,
  unknownTokens,
} from './receipt-automation.rules';

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

@Injectable()
export class ReceiptAutomationService {
  private readonly logger = new Logger(ReceiptAutomationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly integrations: IntegrationsService,
  ) {}

  async get(actor: ActorContext, companyId: string, periodRaw: string) {
    this.assertManage(actor, companyId);
    const period = this.requirePeriod(periodRaw);
    const access = await this.periodAccess(companyId, period);
    const row = await this.prisma.collectionReceiptAutomation.findUnique({
      where: { companyId_periodLabel: { companyId, periodLabel: period } },
    });
    const connection = await this.resolveConnection(companyId, row?.whatsappSessionId ?? null);
    return {
      companyId,
      period,
      name: row?.name ?? DEFAULT_AUTOMATION_NAME,
      description: row?.description ?? DEFAULT_AUTOMATION_DESCRIPTION,
      isActive: row?.isActive ?? true,
      triggerEvent: row?.triggerEvent ?? RECEIPT_TRIGGER,
      attachReceipt: row?.attachReceipt ?? true,
      attachmentFormat: row?.attachmentFormat ?? 'PDF',
      whatsappSessionId: connection?.id ?? row?.whatsappSessionId ?? null,
      messageTemplate: row?.messageTemplate ?? DEFAULT_MESSAGE_TEMPLATE,
      version: row?.version ?? 0,
      persisted: Boolean(row),
      canConfigure: access.canConfigure,
      periodStatus: access.status,
      closesOn: access.closesOn,
      lockReason: access.reason,
      variables: RECEIPT_VARIABLES.map((item) => ({ token: `{{${item.token}}}`, label: item.label })),
      connection,
    };
  }

  async save(
    actor: ActorContext,
    input: {
      companyId: string;
      period: string;
      name: string;
      description: string;
      isActive: boolean;
      attachReceipt: boolean;
      attachmentFormat: string;
      whatsappSessionId?: string;
      messageTemplate: string;
      confirmed: boolean;
    },
    meta: RequestMeta,
  ) {
    this.assertManage(actor, input.companyId);
    const period = this.requirePeriod(input.period);
    const access = await this.periodAccess(input.companyId, period);
    if (!access.canConfigure) {
      throw new AppError('PERIOD_LOCKED', access.reason ?? 'El periodo no admite cambios de envío.', 409);
    }
    if (!input.confirmed) {
      throw new AppError('CONFIRMATION_REQUIRED', 'Confirma la configuración de envío antes de guardar.', 400);
    }
    const name = input.name.trim();
    const description = input.description.trim();
    const template = input.messageTemplate.replace(/\r\n/g, '\n').trim();
    if (!name) throw new AppError('INVALID_AUTOMATION', 'El nombre de la automatización es obligatorio.', 400);
    if (!description) throw new AppError('INVALID_AUTOMATION', 'La descripción es obligatoria.', 400);
    if (!template) throw new AppError('INVALID_AUTOMATION', 'El mensaje de WhatsApp es obligatorio.', 400);
    if (!isReceiptFormat(input.attachmentFormat)) {
      throw new AppError('INVALID_AUTOMATION', 'El formato del archivo debe ser PDF o PNG.', 400);
    }
    const unknown = unknownTokens(template);
    if (unknown.length > 0) {
      throw new AppError('INVALID_AUTOMATION', `La plantilla contiene variables no reconocidas: ${unknown.map((token) => `{{${token}}}`).join(', ')}.`, 400);
    }

    const connection = await this.resolveConnection(input.companyId, input.whatsappSessionId ?? null);
    if (input.isActive && (!connection || connection.status !== 'CONNECTED')) {
      throw new AppError('WHATSAPP_NOT_CONNECTED', 'Conecta un número de WhatsApp desde Integraciones antes de activar el envío.', 409);
    }
    if (input.whatsappSessionId && (!connection || connection.id !== input.whatsappSessionId)) {
      throw new AppError('INVALID_CONNECTION', 'La conexión de WhatsApp no pertenece a esta empresa o no está disponible.', 400);
    }

    const current = await this.prisma.collectionReceiptAutomation.findUnique({
      where: { companyId_periodLabel: { companyId: input.companyId, periodLabel: period } },
    });
    const saved = current
      ? await this.prisma.collectionReceiptAutomation.update({
          where: { id: current.id },
          data: {
            name,
            description,
            isActive: input.isActive,
            triggerEvent: RECEIPT_TRIGGER,
            attachReceipt: input.attachReceipt,
            attachmentFormat: input.attachmentFormat,
            whatsappSessionId: connection?.id ?? null,
            messageTemplate: template,
            version: current.version + 1,
            updatedByUserId: actor.userId,
          },
        })
      : await this.prisma.collectionReceiptAutomation.create({
          data: {
            companyId: input.companyId,
            periodLabel: period,
            name,
            description,
            isActive: input.isActive,
            triggerEvent: RECEIPT_TRIGGER,
            attachReceipt: input.attachReceipt,
            attachmentFormat: input.attachmentFormat,
            whatsappSessionId: connection?.id ?? null,
            messageTemplate: template,
            createdByUserId: actor.userId,
            updatedByUserId: actor.userId,
          },
        });

    await this.prisma.auditLog.create({
      data: {
        action: 'collections.receipt_automation_saved',
        entityType: 'collection',
        entityId: saved.id,
        companyId: saved.companyId,
        userId: actor.userId,
        newValues: {
          periodLabel: saved.periodLabel,
          isActive: saved.isActive,
          attachReceipt: saved.attachReceipt,
          attachmentFormat: saved.attachmentFormat,
          whatsappSessionId: saved.whatsappSessionId,
          version: saved.version,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });

    return this.get(actor, input.companyId, period);
  }

  async enqueuePaidObligation(obligationId: string, paymentId: string) {
    try {
      const obligation = await this.prisma.collectionObligation.findUnique({
        where: { id: obligationId },
        select: {
          id: true,
          companyId: true,
          customerId: true,
          status: true,
          balanceAmount: true,
          periodLabel: true,
          issuedOn: true,
        },
      });
      if (!obligation || obligation.status !== 'PAID' || obligation.balanceAmount.gt(0)) return;
      const period = periodKeyOf(obligation.periodLabel, obligation.issuedOn);
      if (!normalizePeriodKey(period)) return;
      const access = await this.periodAccess(obligation.companyId, period);
      if (access.status === 'MISSING' || access.status === 'EXPIRED') return;
      const automation = await this.prisma.collectionReceiptAutomation.findUnique({
        where: { companyId_periodLabel: { companyId: obligation.companyId, periodLabel: period } },
      });
      if (!automation?.isActive) return;
      const key = receiptIdempotencyKey(obligation.id);
      const existing = await this.prisma.collectionReceiptDispatch.findUnique({ where: { idempotencyKey: key } });
      if (existing) return;
      await this.prisma.collectionReceiptDispatch.create({
        data: {
          companyId: obligation.companyId,
          automationId: automation.id,
          automationVersion: automation.version,
          obligationId: obligation.id,
          paymentId,
          customerId: obligation.customerId,
          whatsappSessionId: automation.whatsappSessionId,
          status: 'PENDING',
          attachmentFormat: automation.attachReceipt ? automation.attachmentFormat : null,
          messageTemplate: automation.messageTemplate,
          idempotencyKey: key,
          nextAttemptAt: new Date(),
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return;
      this.logger.error(`No se pudo programar el envío del recibo ${obligationId}.`);
    }
  }

  private async periodAccess(companyId: string, period: string) {
    const rows = await this.prisma.collectionObligation.findMany({
      where: { companyId },
      select: { periodLabel: true, issuedOn: true, dueOn: true, status: true, balanceAmount: true },
    });
    const items = rows.filter((row) => periodKeyOf(row.periodLabel, row.issuedOn) === period);
    const active = items.filter((row) => row.status !== 'VOIDED');
    return collectionPeriodAccess({
      period,
      obligationCount: items.length,
      pendingCount: active.filter((row) => row.balanceAmount.gt(0)).length,
      dueDates: active.map((row) => row.dueOn),
    });
  }

  private requirePeriod(value: string) {
    const period = normalizePeriodKey(value);
    if (!period) throw new AppError('INVALID_QUERY', 'El periodo debe tener el formato AAAA-MM.', 400);
    return period;
  }

  private async resolveConnection(companyId: string, preferredId: string | null) {
    const sessions = await this.prisma.whatsAppSession.findMany({
      where: { companyId, deletedAt: null },
      orderBy: [{ lastConnectedAt: 'desc' }, { createdAt: 'desc' }],
    });
    const ordered = preferredId
      ? [...sessions.filter((row) => row.id === preferredId), ...sessions.filter((row) => row.id !== preferredId)]
      : sessions;
    for (const session of ordered) {
      const live = await this.integrations.syncLive(session.id);
      const status = live?.status ?? session.status;
      if (preferredId && session.id === preferredId) {
        return this.presentConnection(session, status, live?.phoneE164 ?? session.phoneE164);
      }
      if (status === 'CONNECTED') {
        return this.presentConnection(session, status, live?.phoneE164 ?? session.phoneE164);
      }
    }
    if (ordered[0]) {
      const live = await this.integrations.syncLive(ordered[0].id);
      return this.presentConnection(ordered[0], live?.status ?? ordered[0].status, live?.phoneE164 ?? ordered[0].phoneE164);
    }
    return null;
  }

  private presentConnection(
    session: { id: string; label: string; phoneE164: string | null },
    status: string,
    phone: string | null,
  ) {
    const connected = status === 'CONNECTED';
    return {
      id: session.id,
      label: session.label,
      phoneNumber: phone,
      status,
      display: connected
        ? `WhatsApp · ${session.label}${phone ? ` · ${phone}` : ''}`
        : `WhatsApp · ${session.label} · ${status === 'CONNECTING' ? 'Conectando' : 'Desconectada'}`,
      connected,
    };
  }

  private assertManage(actor: ActorContext, companyId: string) {
    if (!canAccessCompany(actor, companyId) || !hasPermission(actor, 'collections.manage', companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para administrar el envío automático de recibos.', 403);
    }
  }
}
