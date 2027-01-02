import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../platform/database/prisma.service';
import { IntegrationsService } from '../integrations/integrations.service';
import { WhatsAppRuntime } from '../integrations/whatsapp-runtime';
import { normalizePhone } from '../reminders/reminder-rules';
import { renderReceiptPdf, renderReceiptPng, type ReceiptDocumentModel } from './receipt-document';
import {
  normalizeTemplateValue,
  periodKeyOf,
  renderReceiptMessage,
  unresolvedReceiptTokens,
} from './receipt-automation.rules';

const MAX_ATTEMPTS = 5;

@Injectable()
export class ReceiptAutomationDispatcher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReceiptAutomationDispatcher.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly integrations: IntegrationsService,
    private readonly whatsapp: WhatsAppRuntime,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.tick();
    }, 15_000);
    void this.tick();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const due = await this.prisma.collectionReceiptDispatch.findMany({
        where: {
          status: { in: ['PENDING', 'RETRY'] },
          OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }],
        },
        orderBy: { createdAt: 'asc' },
        take: 20,
      });
      for (const dispatch of due) {
        await this.process(dispatch.id);
      }
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : 'No se pudo procesar la cola de recibos.');
    } finally {
      this.running = false;
    }
  }

  private async process(id: string) {
    const claimed = await this.prisma.collectionReceiptDispatch.updateMany({
      where: { id, status: { in: ['PENDING', 'RETRY'] } },
      data: { status: 'SENDING', attempts: { increment: 1 } },
    });
    if (claimed.count === 0) return;

    const dispatch = await this.prisma.collectionReceiptDispatch.findUnique({
      where: { id },
      include: {
        automation: true,
        obligation: { include: { document: true, service: { include: { plan: true } } } },
        payment: true,
        customer: true,
        company: true,
      },
    });
    if (!dispatch) return;

    if (!dispatch.automation.isActive) {
      await this.finish(id, 'SKIPPED', 'AUTOMATION_INACTIVE', 'La automatización está desactivada.');
      return;
    }
    if (dispatch.obligation.status !== 'PAID' || dispatch.obligation.balanceAmount.gt(0)) {
      await this.finish(id, 'SKIPPED', 'NOT_PAID', 'El recibo no está en estado Pagado.');
      return;
    }
    if (
      dispatch.payment.obligationId !== dispatch.obligation.id
      || dispatch.obligation.customerId !== dispatch.customer.id
      || dispatch.obligation.companyId !== dispatch.companyId
      || (dispatch.payment.customerId && dispatch.payment.customerId !== dispatch.customer.id)
    ) {
      await this.finish(id, 'FAILED', 'RECEIPT_MISMATCH', 'El recibo no corresponde al cliente, periodo o importe del pago.');
      return;
    }
    if (periodKeyOf(dispatch.obligation.periodLabel, dispatch.obligation.issuedOn) !== dispatch.automation.periodLabel) {
      await this.finish(id, 'FAILED', 'PERIOD_MISMATCH', 'El recibo no corresponde al periodo de la configuración de envío.');
      return;
    }
    if (dispatch.payment.amount.lte(0) || dispatch.payment.status !== 'CONFIRMED') {
      await this.finish(id, 'FAILED', 'RECEIPT_MISMATCH', 'El recibo no corresponde al importe del pago registrado.');
      return;
    }

    const phone = normalizePhone(dispatch.customer.phone);
    if (!phone) {
      await this.finish(id, 'FAILED', 'INVALID_PHONE', 'El cliente no tiene un teléfono válido.', dispatch.customer.phone);
      return;
    }

    const sessionId = dispatch.automation.whatsappSessionId ?? dispatch.whatsappSessionId;
    if (!sessionId) {
      await this.retryOrFail(dispatch.id, dispatch.attempts, 'WHATSAPP_NOT_CONNECTED', 'No hay una conexión de WhatsApp configurada.');
      return;
    }
    const session = await this.prisma.whatsAppSession.findFirst({
      where: { id: sessionId, companyId: dispatch.companyId, deletedAt: null },
    });
    if (!session) {
      await this.finish(id, 'FAILED', 'INVALID_CONNECTION', 'La conexión de WhatsApp no pertenece a esta empresa.');
      return;
    }
    const live = await this.integrations.syncLive(session.id);
    if ((live?.status ?? session.status) !== 'CONNECTED') {
      await this.retryOrFail(dispatch.id, dispatch.attempts, 'WHATSAPP_DISCONNECTED', 'La conexión de WhatsApp no está operativa.');
      return;
    }

    const values = this.valuesFor(dispatch);
    const missing = unresolvedReceiptTokens(dispatch.messageTemplate, values);
    if (missing.length > 0) {
      await this.finish(id, 'FAILED', 'UNRESOLVED_VARIABLE', `No se pudo resolver la variable {{${missing[0]}}}. El mensaje no se envió.`, phone);
      return;
    }
    const body = renderReceiptMessage(dispatch.messageTemplate, values);
    const receipt = this.receiptModel(dispatch, values);

    let image: { mimeType: string; buffer: Buffer } | null = null;
    let document: { mimeType: string; fileName: string; buffer: Buffer } | null = null;
    if (dispatch.automation.attachReceipt) {
      try {
        if (dispatch.automation.attachmentFormat === 'PNG') {
          image = { mimeType: 'image/png', buffer: renderReceiptPng(receipt) };
        } else {
          document = {
            mimeType: 'application/pdf',
            fileName: `Recibo_${receipt.receiptNumber.replace(/[^\w.-]+/g, '_')}.pdf`,
            buffer: await renderReceiptPdf(receipt),
          };
        }
      } catch {
        await this.finish(id, 'FAILED', 'ATTACHMENT_FAILED', 'No se pudo generar el archivo del recibo. El envío se canceló.', phone);
        return;
      }
    }

    const result = document
      ? await this.whatsapp.sendDocument(session.id, phone, body, document, dispatch.idempotencyKey)
      : image
        ? await this.whatsapp.sendImage(session.id, phone, body, image, dispatch.idempotencyKey)
        : await this.whatsapp.sendText(session.id, phone, body, dispatch.idempotencyKey);

    if (result.ok) {
      await this.prisma.collectionReceiptDispatch.update({
        where: { id },
        data: {
          status: 'SENT',
          recipientPhone: phone,
          whatsappSessionId: session.id,
          renderedMessage: body,
          attachmentName: document?.fileName ?? (image ? `Recibo_${receipt.receiptNumber}.png` : null),
          providerMessageId: result.providerResponse ?? null,
          sentAt: new Date(),
          errorCode: null,
          errorMessage: null,
          nextAttemptAt: null,
        },
      });
      return;
    }

    if (result.retryable) {
      await this.retryOrFail(dispatch.id, dispatch.attempts, 'PROVIDER_TEMPORARY', result.errorMessage ?? 'El proveedor no confirmó el envío.', phone);
      return;
    }
    await this.finish(id, 'FAILED', 'PROVIDER_REJECTED', result.errorMessage ?? 'El proveedor rechazó el envío.', phone);
  }

  private valuesFor(dispatch: {
    customer: { displayName: string; code: string; documentNumber: string };
    company: { legalName: string; tradeName: string | null };
    obligation: {
      periodLabel: string | null;
      issuedOn: Date | null;
      currency: string;
      appliedAmount: { toFixed(digits: number): string };
      document: { fullNumber: string } | null;
      service: { planName: string | null; name: string; plan: { name: string } | null } | null;
    };
    payment: { paidOn: Date; amount: { toFixed(digits: number): string } };
  }) {
    const period = periodLabel(dispatch.obligation.periodLabel, dispatch.obligation.issuedOn);
    const receiptNumber = dispatch.obligation.document?.fullNumber || `${dispatch.customer.code}-${periodKey(dispatch.obligation.periodLabel, dispatch.obligation.issuedOn)}`;
    return {
      nombre_cliente: normalizeTemplateValue(dispatch.customer.displayName),
      codigo_cliente: normalizeTemplateValue(dispatch.customer.code),
      dni_cliente: normalizeTemplateValue(dispatch.customer.documentNumber),
      periodo: normalizeTemplateValue(period),
      numero_recibo: normalizeTemplateValue(receiptNumber),
      fecha_pago: normalizeTemplateValue(formatDate(dispatch.payment.paidOn)),
      monto: normalizeTemplateValue(`${dispatch.obligation.currency === 'USD' ? 'US$' : 'S/'} ${dispatch.payment.amount.toFixed(2)}`),
      plan: normalizeTemplateValue(dispatch.obligation.service?.planName || dispatch.obligation.service?.plan?.name || dispatch.obligation.service?.name || ''),
      empresa: normalizeTemplateValue(dispatch.company.tradeName || dispatch.company.legalName),
    };
  }

  private receiptModel(
    dispatch: {
      customer: { displayName: string; code: string; documentType: string; documentNumber: string; billingAddress: string | null; installationAddress: string | null; zone: string | null };
      obligation: { currency: string; originalAmount: { toFixed(digits: number): string }; appliedAmount: { toFixed(digits: number): string }; balanceAmount: { toFixed(digits: number): string }; status: string };
      payment: { paidOn: Date; method: string };
    },
    values: Record<string, string>,
  ): ReceiptDocumentModel {
    const money = (amount: string) => `${dispatch.obligation.currency === 'USD' ? 'US$' : 'S/'} ${amount}`;
    return {
      companyName: values.empresa ?? '',
      periodLabel: values.periodo ?? '',
      client: values.nombre_cliente ?? '',
      code: values.codigo_cliente ?? '',
      document: `${dispatch.customer.documentType} ${dispatch.customer.documentNumber}`.trim(),
      address: dispatch.customer.billingAddress || dispatch.customer.installationAddress || 'No registrado',
      zone: dispatch.customer.zone || 'No registrado',
      plan: values.plan ?? '',
      amount: money(dispatch.obligation.originalAmount.toFixed(2)),
      paid: money(dispatch.obligation.appliedAmount.toFixed(2)),
      balance: money(dispatch.obligation.balanceAmount.toFixed(2)),
      status: 'Pagado',
      paymentDate: values.fecha_pago ?? '',
      method: dispatch.payment.method,
      receiptNumber: values.numero_recibo ?? '',
    };
  }

  private async retryOrFail(id: string, attempts: number, code: string, message: string, phone?: string | null) {
    if (attempts >= MAX_ATTEMPTS) {
      await this.finish(id, 'FAILED', code, message, phone);
      return;
    }
    const delayMs = Math.min(30 * 60_000, 30_000 * 2 ** Math.max(0, attempts - 1));
    await this.prisma.collectionReceiptDispatch.update({
      where: { id },
      data: {
        status: 'RETRY',
        errorCode: code,
        errorMessage: message,
        recipientPhone: phone ?? undefined,
        nextAttemptAt: new Date(Date.now() + delayMs),
      },
    });
  }

  private async finish(id: string, status: string, code: string, message: string, phone?: string | null) {
    await this.prisma.collectionReceiptDispatch.update({
      where: { id },
      data: {
        status,
        errorCode: code,
        errorMessage: message,
        recipientPhone: phone ?? undefined,
        nextAttemptAt: null,
      },
    });
  }
}

function periodKey(periodLabelValue?: string | null, issuedOn?: Date | null) {
  return periodKeyOf(periodLabelValue, issuedOn);
}

function periodLabel(periodLabelValue?: string | null, issuedOn?: Date | null) {
  const period = periodKey(periodLabelValue, issuedOn);
  if (!/^\d{4}-\d{2}$/.test(period)) return period === 'sin-periodo' ? 'Sin periodo' : period;
  const names = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const name = names[Number(period.slice(5)) - 1] ?? period;
  return `${name} ${period.slice(0, 4)}`;
}

function formatDate(value: Date) {
  const day = String(value.getUTCDate()).padStart(2, '0');
  const month = String(value.getUTCMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${value.getUTCFullYear()}`;
}
