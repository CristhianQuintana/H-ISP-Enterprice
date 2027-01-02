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
import {
  BILLING_ATTACHMENT_LIMIT,
  balanceOf,
  COLLECTION_EVIDENCE_LIMIT,
  COMMERCIAL_INVOICE_DISCLAIMER,
  computeLineTax,
  computeTaxTotals,
  convertUsdToPen,
  currencyError,
  documentTypeError,
  electronicIssuanceBlocked,
  exchangeRateError,
  formatCorrelative,
  INTERNAL_RECEIPT_DISCLAIMER,
  ISSUED_DOCUMENT_TYPES,
  ISSUED_INTERNAL_STATUSES,
  lineAmount,
  moneyTextError,
  normalizeMoneyText,
  obligationStatus,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  paymentExceedsBalance,
  positiveMoneyTextError,
  sumAmounts,
} from './finance-rules';
import { ReceiptAutomationService } from './receipt-automation.service';
import { serviceDueOn } from './service-due-on';

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly receiptAutomation: ReceiptAutomationService,
  ) {}

  // --- Configuración P04 ---

  listSeries(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, ['billing.view', 'billing.issued.records.view', 'billing.received.records.view']);
    return this.prisma.documentSeries.findMany({ where: this.scope(actor, companyId), orderBy: [{ documentType: 'asc' }, { series: 'asc' }] });
  }

  async upsertSeries(
    actor: ActorContext,
    input: { companyId: string; documentType: string; series: string; nextNumber?: number; padding?: number; isActive?: boolean },
    meta: RequestMeta,
  ) {
    this.assert(actor, input.companyId, ['billing.issued.edit', 'billing.received.edit']);
    const typeIssue = documentTypeError(input.documentType);
    if (typeIssue) throw new AppError('INVALID_SERIES', typeIssue, 400);
    const row = await this.prisma.documentSeries.upsert({
      where: {
        companyId_documentType_series: {
          companyId: input.companyId,
          documentType: input.documentType,
          series: input.series.trim().toUpperCase(),
        },
      },
      create: {
        companyId: input.companyId,
        documentType: input.documentType,
        series: input.series.trim().toUpperCase(),
        nextNumber: input.nextNumber ?? 1,
        padding: input.padding ?? 6,
        isActive: input.isActive !== false,
      },
      update: {
        nextNumber: input.nextNumber,
        padding: input.padding,
        isActive: input.isActive,
      },
    });
    await this.audit(meta, actor, 'billing.series_upserted', row.id, row.companyId, { series: row.series, documentType: row.documentType });
    return row;
  }

  listConcepts(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, ['billing.view', 'billing.issued.records.view', 'billing.received.records.view']);
    return this.prisma.billingConcept.findMany({ where: this.scope(actor, companyId), orderBy: { code: 'asc' } }).then((rows) => rows.map(presentConcept));
  }

  async createConcept(
    actor: ActorContext,
    input: { companyId: string; code: string; name: string; description?: string; conceptKind: string; currency: string; unitPrice: string; isActive?: boolean },
    meta: RequestMeta,
  ) {
    this.assert(actor, input.companyId, ['billing.issued.edit', 'billing.received.edit']);
    const currencyIssue = currencyError(input.currency);
    if (currencyIssue) throw new AppError('INVALID_CONCEPT', currencyIssue, 400);
    const priceIssue = moneyTextError(input.unitPrice, 'Precio unitario');
    if (priceIssue) throw new AppError('INVALID_CONCEPT', priceIssue, 400);
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.billingConcept.create({
        data: {
          companyId: input.companyId,
          code: input.code.trim(),
          name: input.name.trim(),
          description: clean(input.description),
          conceptKind: input.conceptKind,
          currency: input.currency,
          unitPrice: new Prisma.Decimal(normalizeMoneyText(input.unitPrice)),
          isActive: input.isActive !== false,
        },
      });
      await tx.billingConceptPrice.create({
        data: {
          conceptId: created.id,
          currency: created.currency,
          unitPrice: created.unitPrice,
          validFrom: new Date(),
          changedByUserId: actor.userId,
        },
      });
      return created;
    });
    await this.audit(meta, actor, 'billing.concept_created', row.id, row.companyId, { code: row.code });
    return presentConcept(row);
  }

  // --- Emisión documental P04 ---

  listDocuments(actor: ActorContext, query: { companyId?: string; documentType?: string; status?: string; customerId?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'billing.issued.records.view');
    return this.prisma.billingDocument.findMany({
      where: {
        ...this.scope(actor, query.companyId),
        ...(query.documentType ? { documentType: query.documentType } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.customerId ? { customerId: query.customerId } : {}),
      },
      include: {
        customer: { select: { id: true, displayName: true, code: true, customerType: true } },
        lines: { orderBy: { sortOrder: 'asc' } },
        obligation: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    }).then((rows) => rows.map(presentDocument));
  }

  async getDocument(actor: ActorContext, id: string) {
    const row = await this.prisma.billingDocument.findUnique({
      where: { id },
      include: {
        company: { select: { legalName: true } },
        customer: { select: { id: true, displayName: true, code: true, documentType: true, documentNumber: true, email: true, phone: true, billingAddress: true } },
        service: { select: { id: true, name: true, serviceType: true, planName: true } },
        lines: { orderBy: { sortOrder: 'asc' } },
        attachments: { where: { isCurrent: true }, orderBy: { uploadedAt: 'desc' } },
        obligation: { include: { payments: { orderBy: { paidOn: 'desc' } } } },
      },
    });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, 'billing.issued.records.view', row.companyId)) {
      throw new AppError('NOT_FOUND', 'El documento no existe.', 404);
    }
    return presentDocument(row);
  }

  async issueDocument(
    actor: ActorContext,
    input: {
      companyId: string;
      customerId: string;
      serviceId?: string;
      documentType: string;
      series?: string;
      currency: string;
      periodLabel?: string;
      issuedOn?: string;
      dueOn?: string;
      previousDebt?: string;
      observations?: string;
      deliveryNote?: string;
      idempotencyKey?: string;
      lines: Array<{ conceptId?: string; code: string; description: string; quantity: string; unitPrice: string }>;
    },
    meta: RequestMeta,
  ) {
    this.assert(actor, input.companyId, 'billing.issued.edit');
    if (input.documentType === 'ELECTRONIC_INVOICE') {
      const block = electronicIssuanceBlocked();
      throw new AppError('ELECTRONIC_DISABLED', block.reason, 409);
    }
    if (input.documentType !== 'INTERNAL_RECEIPT' && input.documentType !== 'COMMERCIAL_INVOICE') {
      throw new AppError('INVALID_DOCUMENT', 'Solo se emiten recibos internos e invoices comerciales en este alcance.', 400);
    }
    const currencyIssue = currencyError(input.currency);
    if (currencyIssue) throw new AppError('INVALID_DOCUMENT', currencyIssue, 400);
    if (!input.lines?.length) throw new AppError('INVALID_DOCUMENT', 'El documento requiere al menos un concepto.', 400);

    if (input.idempotencyKey) {
      const existing = await this.prisma.billingDocument.findFirst({
        where: { companyId: input.companyId, idempotencyKey: input.idempotencyKey },
        include: { lines: true, obligation: true, customer: { select: { id: true, displayName: true, code: true } } },
      });
      if (existing) return presentDocument(existing);
    }

    const customer = await this.prisma.customer.findFirst({ where: { id: input.customerId, companyId: input.companyId, deletedAt: null } });
    if (!customer) throw new AppError('NOT_FOUND', 'El cliente no existe.', 404);
    if (input.documentType === 'INTERNAL_RECEIPT' && customer.customerType !== 'DOMESTIC') {
      throw new AppError('INVALID_DOCUMENT', 'El recibo interno aplica a clientes domésticos.', 400);
    }
    if (input.documentType === 'COMMERCIAL_INVOICE' && customer.customerType !== 'CORPORATE') {
      throw new AppError('INVALID_DOCUMENT', 'El invoice comercial aplica a clientes corporativos.', 400);
    }
    if (input.serviceId) {
      const service = await this.prisma.customerService.findFirst({ where: { id: input.serviceId, companyId: input.companyId, customerId: input.customerId } });
      if (!service) throw new AppError('NOT_FOUND', 'El servicio no existe para el cliente.', 404);
    }

    const computedLines = input.lines.map((line, index) => {
      const qtyIssue = moneyTextError(line.quantity, 'Cantidad');
      if (qtyIssue) throw new AppError('INVALID_DOCUMENT', qtyIssue, 400);
      const priceIssue = moneyTextError(line.unitPrice, 'Precio unitario');
      if (priceIssue) throw new AppError('INVALID_DOCUMENT', priceIssue, 400);
      const amount = lineAmount(line.quantity, line.unitPrice);
      return {
        conceptId: line.conceptId ?? null,
        code: line.code.trim(),
        description: line.description.trim(),
        quantity: new Prisma.Decimal(normalizeMoneyText(line.quantity)),
        unitPrice: new Prisma.Decimal(normalizeMoneyText(line.unitPrice)),
        amount,
        sortOrder: index,
      };
    });
    const subtotal = sumAmounts(computedLines.map((line) => line.amount));
    const taxAmount = new Prisma.Decimal(0);
    const total = subtotal.add(taxAmount).toDecimalPlaces(2);
    const seriesCode = (input.series?.trim() || (input.documentType === 'INTERNAL_RECEIPT' ? 'RI' : 'INV')).toUpperCase();
    const disclaimer = input.documentType === 'INTERNAL_RECEIPT' ? INTERNAL_RECEIPT_DISCLAIMER : COMMERCIAL_INVOICE_DISCLAIMER;
    const issuedOn = day(input.issuedOn) ?? new Date();

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM document_series WHERE company_id = ${input.companyId}::uuid AND document_type = ${input.documentType} AND series = ${seriesCode} FOR UPDATE`;
      let series = await tx.documentSeries.findUnique({
        where: { companyId_documentType_series: { companyId: input.companyId, documentType: input.documentType, series: seriesCode } },
      });
      if (!series) {
        series = await tx.documentSeries.create({
          data: { companyId: input.companyId, documentType: input.documentType, series: seriesCode, nextNumber: 1, padding: 6, isActive: true },
        });
      }
      if (!series.isActive) throw new AppError('INVALID_SERIES', 'La serie documental está inactiva.', 409);
      const number = series.nextNumber;
      await tx.documentSeries.update({ where: { id: series.id }, data: { nextNumber: number + 1 } });
      const fullNumber = formatCorrelative(series.series, number, series.padding);

      const document = await tx.billingDocument.create({
        data: {
          companyId: input.companyId,
          customerId: input.customerId,
          serviceId: input.serviceId ?? null,
          documentType: input.documentType,
          series: series.series,
          number,
          fullNumber,
          status: 'ISSUED',
          deliveryStatus: 'PENDING',
          deliveryNote: clean(input.deliveryNote),
          currency: input.currency,
          subtotal,
          taxAmount,
          total,
          periodLabel: clean(input.periodLabel),
          issuedOn,
          dueOn: day(input.dueOn),
          previousDebt: input.previousDebt?.trim() ? new Prisma.Decimal(normalizeMoneyText(input.previousDebt)) : null,
          observations: clean(input.observations),
          isTaxDocument: false,
          taxDisclaimer: disclaimer,
          electronicEnabled: false,
          electronicStatus: 'DISABLED',
          idempotencyKey: input.idempotencyKey ?? null,
          createdByUserId: actor.userId,
          lines: { create: computedLines },
        },
        include: { lines: true, customer: { select: { id: true, displayName: true, code: true, customerType: true } } },
      });

      const obligation = await tx.collectionObligation.create({
        data: {
          companyId: input.companyId,
          customerId: input.customerId,
          serviceId: input.serviceId ?? null,
          documentId: document.id,
          periodLabel: clean(input.periodLabel),
          conceptKind: computedLines[0]?.code.startsWith('RENT') ? 'RENT' : 'OTHER',
          currency: input.currency,
          originalAmount: total,
          appliedAmount: new Prisma.Decimal(0),
          balanceAmount: total,
          status: 'PENDING',
          issuedOn,
          dueOn: day(input.dueOn),
        },
      });

      return { ...document, obligation };
    });

    await this.audit(meta, actor, 'billing.document_issued', created.id, created.companyId, {
      fullNumber: created.fullNumber,
      documentType: created.documentType,
      total: created.total.toFixed(2),
      currency: created.currency,
    });
    return presentDocument(created);
  }

  async updateDelivery(actor: ActorContext, id: string, input: { deliveryStatus: string; deliveredOn?: string; deliveryNote?: string }, meta: RequestMeta) {
    const current = await this.prisma.billingDocument.findUnique({ where: { id } });
    if (!current || !canAccessCompany(actor, current.companyId) || !hasPermission(actor, 'billing.issued.edit', current.companyId)) {
      throw new AppError('NOT_FOUND', 'El documento no existe.', 404);
    }
    const row = await this.prisma.billingDocument.update({
      where: { id },
      data: {
        deliveryStatus: input.deliveryStatus,
        deliveredOn: day(input.deliveredOn),
        deliveryNote: clean(input.deliveryNote),
      },
      include: { lines: true, customer: { select: { id: true, displayName: true, code: true } }, obligation: true },
    });
    await this.audit(meta, actor, 'billing.delivery_updated', id, current.companyId, { deliveryStatus: row.deliveryStatus });
    return presentDocument(row);
  }

  electronicStatus() {
    return electronicIssuanceBlocked();
  }

  async listIssuedBoletas(
    actor: ActorContext,
    query: { q?: string; companyId?: string; status?: string; period?: string; page?: string; pageSize?: string },
  ) {
    if (query.companyId) this.assert(actor, query.companyId, 'billing.issued.records.view');
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));
    const page = Math.max(1, Number(query.page) || 1);
    const q = query.q?.trim() ?? '';
    const period = periodRange(query.period);
    const where: Prisma.BillingDocumentWhereInput = {
      ...this.scope(actor, query.companyId),
      documentType: { in: [...ISSUED_DOCUMENT_TYPES] },
      ...(query.status ? { status: query.status } : {}),
      ...(period ? { issuedOn: { gte: period.from, lte: period.to } } : {}),
      ...(q
        ? {
            OR: [
              { fullNumber: { contains: q, mode: 'insensitive' } },
              { partyName: { contains: q, mode: 'insensitive' } },
              { partyDocumentNumber: { contains: q, mode: 'insensitive' } },
              { customer: { displayName: { contains: q, mode: 'insensitive' } } },
              { customer: { documentNumber: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.billingDocument.count({ where }),
      this.prisma.billingDocument.findMany({
        where,
        include: {
          company: { select: { legalName: true } },
          customer: { select: { id: true, displayName: true, code: true, documentType: true, documentNumber: true } },
          lines: { orderBy: { sortOrder: 'asc' } },
          attachments: { where: { isCurrent: true }, take: 1 },
          obligation: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: rows.map(presentDocument), total, page, pageSize };
  }

  async summarizeIssuedBoletas(actor: ActorContext, query: { companyId?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, ['billing.issued.view', 'billing.issued.records.view']);
    const where: Prisma.BillingDocumentWhereInput = {
      ...this.scope(actor, query.companyId),
      documentType: { in: [...ISSUED_DOCUMENT_TYPES] },
    };
    const [total, grouped] = await Promise.all([
      this.prisma.billingDocument.count({ where }),
      this.prisma.billingDocument.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
      }),
    ]);
    const countOf = (...statuses: string[]) =>
      grouped.filter((row) => statuses.includes(row.status)).reduce((sum, row) => sum + row._count._all, 0);
    return {
      total,
      complete: countOf('COMPLETE', 'REGISTERED', 'ISSUED'),
      pendingAttachment: countOf('PENDING_ATTACHMENT'),
      drafts: countOf('DRAFT', 'PENDING_COMPLETE'),
    };
  }

  async saveIssuedBoleta(
    actor: ActorContext,
    input: {
      companyId: string;
      customerId?: string;
      documentType?: string;
      series?: string;
      currency: string;
      exchangeRate?: string;
      exchangeRateDate?: string;
      internalStatus?: string;
      statusReason?: string;
      issuedOn?: string;
      dueOn?: string;
      operationType?: string;
      paymentForm?: string;
      paymentMethod?: string;
      paymentTerm?: string;
      paymentReference?: string;
      partyDocumentType?: string;
      partyDocumentNumber?: string;
      partyName?: string;
      partyEmail?: string;
      partyPhone?: string;
      partyAddress?: string;
      observations?: string;
      asDraft?: boolean;
      idempotencyKey?: string;
      lines?: Array<{ conceptId?: string; code?: string; description?: string; unitCode?: string; quantity?: string; unitPrice?: string; taxAffectation?: string }>;
    },
    meta: RequestMeta,
  ) {
    this.assert(actor, input.companyId, 'billing.issued.edit');
    const asDraft = input.asDraft === true;
    const currencyIssue = currencyError(input.currency);
    if (currencyIssue) throw new AppError('INVALID_DOCUMENT', currencyIssue, 400);
    if (!asDraft && !input.lines?.length) throw new AppError('INVALID_DOCUMENT', 'Agrega al menos un ítem al comprobante.', 400);
    if (!input.customerId) throw new AppError('INVALID_DOCUMENT', 'Selecciona el cliente del comprobante.', 400);
    const customerId = input.customerId;
    if (input.idempotencyKey) {
      const existing = await this.prisma.billingDocument.findFirst({
        where: { companyId: input.companyId, idempotencyKey: input.idempotencyKey },
        include: {
          company: { select: { legalName: true } },
          customer: { select: { id: true, displayName: true, code: true, documentType: true, documentNumber: true } },
          lines: true,
          attachments: { where: { isCurrent: true } },
          obligation: true,
        },
      });
      if (existing) return presentDocument(existing);
    }
    const customer = await this.prisma.customer.findFirst({ where: { id: customerId, companyId: input.companyId, deletedAt: null } });
    if (!customer) throw new AppError('NOT_FOUND', 'El cliente no existe.', 404);
    const documentType = input.documentType === 'COMMERCIAL_INVOICE' ? 'COMMERCIAL_INVOICE' : 'SALES_RECEIPT';
    const sourceLines = input.lines?.length
      ? input.lines
      : asDraft
        ? [{ description: 'Ítem pendiente', unitCode: 'Unidad', quantity: '1', unitPrice: '0' }]
        : [];
    const computed = sourceLines.map((line, index) => {
      const quantity = asDraft ? (line.quantity?.trim() || '1') : (line.quantity ?? '');
      const unitPrice = asDraft ? (line.unitPrice?.trim() || '0') : (line.unitPrice ?? '');
      const description = asDraft ? (line.description?.trim() || 'Ítem pendiente') : (line.description ?? '');
      const qtyIssue = moneyTextError(quantity, 'Cantidad');
      if (qtyIssue) throw new AppError('INVALID_DOCUMENT', qtyIssue, 400);
      if (Number(normalizeMoneyText(quantity)) <= 0) throw new AppError('INVALID_DOCUMENT', 'Ingresa una cantidad mayor que cero.', 400);
      const priceIssue = moneyTextError(unitPrice, 'Valor unitario');
      if (priceIssue) throw new AppError('INVALID_DOCUMENT', priceIssue, 400);
      const unitCode = clean(line.unitCode) ?? (asDraft ? 'Unidad' : null);
      if (!unitCode) throw new AppError('INVALID_DOCUMENT', 'Ingresa la unidad de cada ítem.', 400);
      if (!description.trim()) throw new AppError('INVALID_DOCUMENT', 'La descripción de cada ítem es obligatoria.', 400);
      const tax = computeLineTax(quantity, unitPrice, line.taxAffectation);
      return {
        conceptId: line.conceptId ?? null,
        code: (line.code?.trim() || `ITEM${index + 1}`).slice(0, 40),
        description: description.trim().slice(0, 240),
        unitCode: unitCode.slice(0, 40),
        quantity: new Prisma.Decimal(normalizeMoneyText(quantity)),
        unitPrice: new Prisma.Decimal(normalizeMoneyText(unitPrice)),
        taxAffectation: tax.kind,
        taxAmount: tax.tax,
        amount: tax.amount,
        sortOrder: index,
        _tax: tax,
      };
    });
    const totals = computeTaxTotals(computed.map((line) => line._tax));
    const seriesCode = (input.series?.trim() || (documentType === 'COMMERCIAL_INVOICE' ? 'F001' : 'B001')).toUpperCase();
    const issuedOn = day(input.issuedOn) ?? new Date();
    let exchangeRate: Prisma.Decimal | null = null;
    let exchangeRateDate: Date | null = null;
    let subtotalPen: Prisma.Decimal | null = null;
    let taxAmountPen: Prisma.Decimal | null = null;
    let totalPen: Prisma.Decimal | null = null;
    if (input.currency === 'USD') {
      const rateIssue = exchangeRateError(input.exchangeRate);
      if (rateIssue && !asDraft) throw new AppError('INVALID_DOCUMENT', rateIssue, 400);
      if (!rateIssue && input.exchangeRate) {
        exchangeRate = new Prisma.Decimal(normalizeMoneyText(input.exchangeRate));
        exchangeRateDate = day(input.exchangeRateDate) ?? issuedOn;
        subtotalPen = convertUsdToPen(totals.subtotal, exchangeRate);
        taxAmountPen = convertUsdToPen(totals.igv, exchangeRate);
        totalPen = convertUsdToPen(totals.total, exchangeRate);
      }
    }
    const completeData = Boolean(input.companyId && input.customerId && seriesCode && input.issuedOn && computed.length);
    const requested = ISSUED_INTERNAL_STATUSES.includes(input.internalStatus as (typeof ISSUED_INTERNAL_STATUSES)[number])
      ? input.internalStatus!
      : null;
    let status = asDraft ? (completeData ? 'DRAFT' : 'PENDING_COMPLETE') : completeData ? 'PENDING_ATTACHMENT' : 'PENDING_COMPLETE';
    if (requested === 'DRAFT' || requested === 'PENDING_COMPLETE') status = requested;
    if (requested === 'OBSERVED') {
      if (!clean(input.statusReason)) throw new AppError('INVALID_DOCUMENT', 'Indica el motivo de la observación.', 400);
      status = 'OBSERVED';
    }
    if (requested === 'ANNULLED') status = 'ANNULLED';
    if (requested === 'COMPLETE') {
      throw new AppError('INVALID_DOCUMENT', 'El estado Completo requiere el documento final adjunto.', 400);
    }
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM document_series WHERE company_id = ${input.companyId}::uuid AND document_type = ${documentType} AND series = ${seriesCode} FOR UPDATE`;
      let series = await tx.documentSeries.findUnique({
        where: { companyId_documentType_series: { companyId: input.companyId, documentType, series: seriesCode } },
      });
      if (!series) {
        series = await tx.documentSeries.create({
          data: { companyId: input.companyId, documentType, series: seriesCode, nextNumber: 1, padding: 8, isActive: true },
        });
      }
      if (!series.isActive) throw new AppError('INVALID_SERIES', 'La serie documental está inactiva.', 409);
      const number = series.nextNumber;
      await tx.documentSeries.update({ where: { id: series.id }, data: { nextNumber: number + 1 } });
      const fullNumber = formatCorrelative(series.series, number, series.padding);
      const document = await tx.billingDocument.create({
        data: {
          companyId: input.companyId,
          customerId,
          documentType,
          series: series.series,
          number,
          fullNumber,
          status,
          deliveryStatus: 'PENDING',
          currency: input.currency,
          subtotal: totals.subtotal,
          taxAmount: totals.igv,
          taxExempt: totals.exoneradas,
          taxUnaffected: totals.inafectas,
          total: totals.total,
          exchangeRate,
          exchangeRateDate,
          subtotalPen,
          taxAmountPen,
          totalPen,
          statusReason: clean(input.statusReason),
          statusChangedByUserId: actor.userId,
          statusChangedAt: new Date(),
          issuedOn,
          dueOn: day(input.dueOn),
          observations: clean(input.observations),
          operationType: clean(input.operationType) ?? 'VENTA_INTERNA',
          paymentForm: clean(input.paymentForm) ?? 'CONTADO',
          paymentMethod: clean(input.paymentMethod),
          paymentTerm: clean(input.paymentTerm),
          paymentReference: clean(input.paymentReference),
          partyDocumentType: clean(input.partyDocumentType) ?? customer.documentType,
          partyDocumentNumber: clean(input.partyDocumentNumber) ?? customer.documentNumber,
          partyName: clean(input.partyName) ?? customer.displayName,
          partyEmail: clean(input.partyEmail) ?? customer.email,
          partyPhone: clean(input.partyPhone) ?? customer.phone,
          partyAddress: clean(input.partyAddress) ?? customer.billingAddress,
          isTaxDocument: false,
          taxDisclaimer: 'Registro interno de la plataforma. El archivo final se obtiene fuera del sistema y se adjunta al expediente.',
          electronicEnabled: false,
          electronicStatus: null,
          idempotencyKey: input.idempotencyKey ?? null,
          createdByUserId: actor.userId,
          lines: {
            create: computed.map(({ _tax: _ignored, ...line }) => line),
          },
        },
        include: {
          company: { select: { legalName: true } },
          customer: { select: { id: true, displayName: true, code: true, documentType: true, documentNumber: true } },
          lines: { orderBy: { sortOrder: 'asc' } },
        },
      });
      if (!asDraft && status !== 'ANNULLED') {
        await tx.collectionObligation.create({
          data: {
            companyId: input.companyId,
            customerId,
            documentId: document.id,
            conceptKind: 'OTHER',
            currency: input.currency,
            originalAmount: totals.total,
            appliedAmount: new Prisma.Decimal(0),
            balanceAmount: totals.total,
            status: 'PENDING',
            issuedOn,
            dueOn: day(input.dueOn),
          },
        });
      }
      return document;
    });
    await this.audit(meta, actor, asDraft ? 'billing.voucher_draft_saved' : 'billing.voucher_registered', created.id, created.companyId, {
      fullNumber: created.fullNumber,
      status: created.status,
      total: created.total.toFixed(2),
      currency: created.currency,
    });
    return this.getDocument(actor, created.id);
  }

  async updateIssuedBoleta(
    actor: ActorContext,
    id: string,
    input: {
      companyId: string;
      customerId?: string;
      documentType?: string;
      series?: string;
      currency: string;
      exchangeRate?: string;
      exchangeRateDate?: string;
      internalStatus?: string;
      statusReason?: string;
      issuedOn?: string;
      dueOn?: string;
      operationType?: string;
      paymentForm?: string;
      paymentMethod?: string;
      paymentTerm?: string;
      paymentReference?: string;
      partyDocumentType?: string;
      partyDocumentNumber?: string;
      partyName?: string;
      partyEmail?: string;
      partyPhone?: string;
      partyAddress?: string;
      observations?: string;
      asDraft?: boolean;
      lines?: Array<{ conceptId?: string; code?: string; description?: string; unitCode?: string; quantity?: string; unitPrice?: string; taxAffectation?: string }>;
    },
    meta: RequestMeta,
  ) {
    const current = await this.issuedOrThrow(actor, id, 'billing.issued.edit');
    if (current.status !== 'DRAFT' && current.status !== 'PENDING_COMPLETE') {
      throw new AppError('INVALID_DOCUMENT', 'Solo se puede continuar un comprobante en borrador o pendiente de completar.', 409);
    }
    this.assert(actor, current.companyId, 'billing.issued.edit');
    const asDraft = input.asDraft === true;
    const currencyIssue = currencyError(input.currency);
    if (currencyIssue) throw new AppError('INVALID_DOCUMENT', currencyIssue, 400);
    if (!asDraft && !input.lines?.length) throw new AppError('INVALID_DOCUMENT', 'Agrega al menos un ítem al comprobante.', 400);
    const customerId = input.customerId || current.customerId;
    const customer = await this.prisma.customer.findFirst({ where: { id: customerId, companyId: current.companyId, deletedAt: null } });
    if (!customer) throw new AppError('NOT_FOUND', 'El cliente no existe.', 404);
    const documentType = input.documentType === 'COMMERCIAL_INVOICE' ? 'COMMERCIAL_INVOICE' : current.documentType === 'COMMERCIAL_INVOICE' ? 'COMMERCIAL_INVOICE' : 'SALES_RECEIPT';
    const sourceLines = input.lines?.length
      ? input.lines
      : asDraft
        ? [{ description: 'Ítem pendiente', unitCode: 'Unidad', quantity: '1', unitPrice: '0' }]
        : [];
    const computed = sourceLines.map((line, index) => {
      const quantity = asDraft ? (line.quantity?.trim() || '1') : (line.quantity ?? '');
      const unitPrice = asDraft ? (line.unitPrice?.trim() || '0') : (line.unitPrice ?? '');
      const description = asDraft ? (line.description?.trim() || 'Ítem pendiente') : (line.description ?? '');
      const qtyIssue = moneyTextError(quantity, 'Cantidad');
      if (qtyIssue) throw new AppError('INVALID_DOCUMENT', qtyIssue, 400);
      if (Number(normalizeMoneyText(quantity)) <= 0) throw new AppError('INVALID_DOCUMENT', 'Ingresa una cantidad mayor que cero.', 400);
      const priceIssue = moneyTextError(unitPrice, 'Valor unitario');
      if (priceIssue) throw new AppError('INVALID_DOCUMENT', priceIssue, 400);
      const unitCode = clean(line.unitCode) ?? (asDraft ? 'Unidad' : null);
      if (!unitCode) throw new AppError('INVALID_DOCUMENT', 'Ingresa la unidad de cada ítem.', 400);
      if (!description.trim()) throw new AppError('INVALID_DOCUMENT', 'La descripción de cada ítem es obligatoria.', 400);
      const tax = computeLineTax(quantity, unitPrice, line.taxAffectation);
      return {
        conceptId: line.conceptId ?? null,
        code: (line.code?.trim() || `ITEM${index + 1}`).slice(0, 40),
        description: description.trim().slice(0, 240),
        unitCode: unitCode.slice(0, 40),
        quantity: new Prisma.Decimal(normalizeMoneyText(quantity)),
        unitPrice: new Prisma.Decimal(normalizeMoneyText(unitPrice)),
        taxAffectation: tax.kind,
        taxAmount: tax.tax,
        amount: tax.amount,
        sortOrder: index,
        _tax: tax,
      };
    });
    const totals = computeTaxTotals(computed.map((line) => line._tax));
    const issuedOn = day(input.issuedOn) ?? current.issuedOn ?? new Date();
    let exchangeRate: Prisma.Decimal | null = null;
    let exchangeRateDate: Date | null = null;
    let subtotalPen: Prisma.Decimal | null = null;
    let taxAmountPen: Prisma.Decimal | null = null;
    let totalPen: Prisma.Decimal | null = null;
    if (input.currency === 'USD') {
      const rateIssue = exchangeRateError(input.exchangeRate);
      if (rateIssue && !asDraft) throw new AppError('INVALID_DOCUMENT', rateIssue, 400);
      if (!rateIssue && input.exchangeRate) {
        exchangeRate = new Prisma.Decimal(normalizeMoneyText(input.exchangeRate));
        exchangeRateDate = day(input.exchangeRateDate) ?? issuedOn;
        subtotalPen = convertUsdToPen(totals.subtotal, exchangeRate);
        taxAmountPen = convertUsdToPen(totals.igv, exchangeRate);
        totalPen = convertUsdToPen(totals.total, exchangeRate);
      }
    }
    const completeData = Boolean(current.companyId && customerId && current.series && input.issuedOn && computed.length);
    const requested = ISSUED_INTERNAL_STATUSES.includes(input.internalStatus as (typeof ISSUED_INTERNAL_STATUSES)[number])
      ? input.internalStatus!
      : null;
    let status = asDraft ? (completeData ? 'DRAFT' : 'PENDING_COMPLETE') : completeData ? 'PENDING_ATTACHMENT' : 'PENDING_COMPLETE';
    if (requested === 'DRAFT' || requested === 'PENDING_COMPLETE') status = requested;
    if (requested === 'OBSERVED') {
      if (!clean(input.statusReason)) throw new AppError('INVALID_DOCUMENT', 'Indica el motivo de la observación.', 400);
      status = 'OBSERVED';
    }
    if (requested === 'ANNULLED') status = 'ANNULLED';
    if (requested === 'COMPLETE') {
      throw new AppError('INVALID_DOCUMENT', 'El estado Completo requiere el documento final adjunto.', 400);
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.billingDocumentLine.deleteMany({ where: { documentId: current.id } });
      await tx.billingDocument.update({
        where: { id: current.id },
        data: {
          customerId,
          documentType,
          status,
          currency: input.currency,
          subtotal: totals.subtotal,
          taxAmount: totals.igv,
          taxExempt: totals.exoneradas,
          taxUnaffected: totals.inafectas,
          total: totals.total,
          exchangeRate,
          exchangeRateDate,
          subtotalPen,
          taxAmountPen,
          totalPen,
          statusReason: clean(input.statusReason),
          statusChangedByUserId: actor.userId,
          statusChangedAt: new Date(),
          issuedOn,
          dueOn: day(input.dueOn),
          observations: clean(input.observations),
          operationType: clean(input.operationType) ?? current.operationType ?? 'VENTA_INTERNA',
          paymentForm: clean(input.paymentForm) ?? current.paymentForm ?? 'CONTADO',
          paymentMethod: clean(input.paymentMethod),
          paymentTerm: clean(input.paymentTerm),
          paymentReference: clean(input.paymentReference),
          partyDocumentType: clean(input.partyDocumentType) ?? customer.documentType,
          partyDocumentNumber: clean(input.partyDocumentNumber) ?? customer.documentNumber,
          partyName: clean(input.partyName) ?? customer.displayName,
          partyEmail: clean(input.partyEmail) ?? customer.email,
          partyPhone: clean(input.partyPhone) ?? customer.phone,
          partyAddress: clean(input.partyAddress) ?? customer.billingAddress,
          lines: { create: computed.map(({ _tax: _ignored, ...line }) => line) },
        },
      });
      if (!asDraft && status !== 'ANNULLED') {
        const existingObligation = await tx.collectionObligation.findUnique({ where: { documentId: current.id } });
        if (!existingObligation) {
          await tx.collectionObligation.create({
            data: {
              companyId: current.companyId,
              customerId,
              documentId: current.id,
              conceptKind: 'OTHER',
              currency: input.currency,
              originalAmount: totals.total,
              appliedAmount: new Prisma.Decimal(0),
              balanceAmount: totals.total,
              status: 'PENDING',
              issuedOn,
              dueOn: day(input.dueOn),
            },
          });
        }
      }
    });
    await this.audit(meta, actor, asDraft ? 'billing.voucher_draft_saved' : 'billing.voucher_registered', current.id, current.companyId, {
      fullNumber: current.fullNumber,
      status,
      total: totals.total.toFixed(2),
      currency: input.currency,
    });
    return this.getDocument(actor, current.id);
  }

  async saveIssuedAttachment(
    actor: ActorContext,
    documentId: string,
    file: { buffer: Buffer; mimeType: string; originalName: string },
    meta: RequestMeta,
  ) {
    const current = await this.issuedOrThrow(actor, documentId, 'billing.issued.edit');
    if (current.status === 'ANNULLED') throw new AppError('INVALID_DOCUMENT', 'El comprobante anulado no admite adjuntos.', 409);
    const detected = detectVoucherFile(file.buffer, file.originalName, file.mimeType);
    if (!detected || file.buffer.length > BILLING_ATTACHMENT_LIMIT || file.originalName.length > 180) {
      throw new AppError('INVALID_FILE', 'Adjunta un PDF o Word (.doc, .docx) de hasta 10 MB.', 400);
    }
    const previous = await this.prisma.billingDocumentAttachment.findFirst({
      where: { documentId: current.id, isCurrent: true },
      orderBy: { version: 'desc' },
    });
    const version = (previous?.version ?? 0) + 1;
    const storageKey = path.posix.join('billing', current.companyId, current.id, `${randomUUID()}.${detected.extension}`);
    const absolute = this.billingFile(storageKey);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    try {
      await this.prisma.$transaction(async (tx) => {
        if (previous) {
          await tx.billingDocumentAttachment.update({
            where: { id: previous.id },
            data: { isCurrent: false, replacedAt: new Date() },
          });
        }
        await tx.billingDocumentAttachment.create({
          data: {
            documentId: current.id,
            companyId: current.companyId,
            originalName: file.originalName.slice(0, 255),
            storageKey,
            extension: detected.extension,
            mimeType: detected.mimeType,
            sizeBytes: file.buffer.length,
            version,
            isCurrent: true,
            uploadedByUserId: actor.userId,
          },
        });
        if (current.status !== 'OBSERVED' && current.status !== 'DRAFT' && current.status !== 'ANNULLED') {
          await tx.billingDocument.update({
            where: { id: current.id },
            data: {
              status: 'COMPLETE',
              statusChangedByUserId: actor.userId,
              statusChangedAt: new Date(),
            },
          });
        }
      });
    } catch (error) {
      await rm(absolute, { force: true });
      throw error;
    }
    await this.audit(meta, actor, previous ? 'billing.voucher_attachment_replaced' : 'billing.voucher_attachment_uploaded', current.id, current.companyId, {
      originalName: file.originalName,
      version,
      sizeBytes: file.buffer.length,
    });
    return this.getDocument(actor, current.id);
  }

  async readIssuedAttachment(actor: ActorContext, documentId: string, attachmentId: string) {
    const current = await this.issuedOrThrow(actor, documentId, 'billing.issued.records.view');
    const attachment = await this.prisma.billingDocumentAttachment.findFirst({
      where: { id: attachmentId, documentId: current.id, companyId: current.companyId },
    });
    if (!attachment) throw new AppError('NOT_FOUND', 'El archivo no existe.', 404);
    const buffer = await readFile(this.billingFile(attachment.storageKey));
    return { buffer, mimeType: attachment.mimeType, originalName: attachment.originalName };
  }

  async removeIssuedAttachment(actor: ActorContext, documentId: string, attachmentId: string, meta: RequestMeta) {
    const current = await this.issuedOrThrow(actor, documentId, 'billing.issued.delete');
    const attachment = await this.prisma.billingDocumentAttachment.findFirst({
      where: { id: attachmentId, documentId: current.id, isCurrent: true },
    });
    if (!attachment) throw new AppError('NOT_FOUND', 'El archivo no existe.', 404);
    await this.prisma.$transaction(async (tx) => {
      await tx.billingDocumentAttachment.update({
        where: { id: attachment.id },
        data: { isCurrent: false, replacedAt: new Date() },
      });
      if (current.status === 'COMPLETE' || current.status === 'REGISTERED') {
        await tx.billingDocument.update({
          where: { id: current.id },
          data: { status: 'PENDING_ATTACHMENT', statusChangedByUserId: actor.userId, statusChangedAt: new Date() },
        });
      }
    });
    await this.audit(meta, actor, 'billing.voucher_attachment_removed', current.id, current.companyId, {
      attachmentId: attachment.id,
      originalName: attachment.originalName,
    });
    return this.getDocument(actor, current.id);
  }

  async deleteIssuedBoleta(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.issuedOrThrow(actor, id, 'billing.issued.delete');
    if (current.status === 'ANNULLED') {
      throw new AppError('INVALID_DOCUMENT', 'El comprobante ya está anulado.', 409);
    }
    const obligation = await this.prisma.collectionObligation.findUnique({ where: { documentId: current.id } });
    if (obligation && obligation.appliedAmount.gt(0)) {
      throw new AppError('DOCUMENT_IN_USE', 'El comprobante tiene pagos de cobranza relacionados. No se puede eliminar.', 409);
    }
    await this.prisma.billingDocument.update({
      where: { id: current.id },
      data: { status: 'ANNULLED', statusReason: 'Eliminación del registro', statusChangedByUserId: actor.userId, statusChangedAt: new Date() },
    });
    if (obligation) {
      await this.prisma.collectionObligation.update({
        where: { id: obligation.id },
        data: { status: 'VOIDED' },
      });
    }
    await this.audit(meta, actor, 'billing.issued_deleted', current.id, current.companyId, { fullNumber: current.fullNumber });
    return { status: 'deleted' as const };
  }

  async deleteReceivedBoleta(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.prisma.receivedBillingDocument.findUnique({ where: { id } });
    if (!current || !canAccessCompany(actor, current.companyId) || !hasPermission(actor, 'billing.received.delete', current.companyId)) {
      throw new AppError('NOT_FOUND', 'El comprobante recibido no existe.', 404);
    }
    if (current.status === 'ANNULLED') {
      throw new AppError('INVALID_DOCUMENT', 'El comprobante ya está anulado.', 409);
    }
    await this.prisma.receivedBillingDocument.update({
      where: { id },
      data: { status: 'ANNULLED' },
    });
    await this.audit(meta, actor, 'billing.received_deleted', id, current.companyId, { fullNumber: current.fullNumber });
    return { status: 'deleted' as const };
  }

  async deleteCollectionObligation(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.prisma.collectionObligation.findUnique({
      where: { id },
      include: { payments: { select: { id: true, status: true } }, customer: { select: { displayName: true } } },
    });
    if (!current || !canAccessCompany(actor, current.companyId) || !hasPermission(actor, 'collections.delete', current.companyId)) {
      throw new AppError('NOT_FOUND', 'El registro de cobranza no existe.', 404);
    }
    if (current.status === 'VOIDED') {
      throw new AppError('INVALID_STATUS', 'El registro de cobranza ya está anulado.', 409);
    }
    if (current.payments.some((payment) => payment.status !== 'VOIDED')) {
      throw new AppError('COLLECTION_IN_USE', 'El registro tiene pagos relacionados. No se puede eliminar.', 409);
    }
    await this.prisma.collectionObligation.update({
      where: { id },
      data: { status: 'VOIDED' },
    });
    await this.audit(meta, actor, 'collections.obligation_deleted', id, current.companyId, { customer: current.customer.displayName });
    return { status: 'deleted' as const };
  }

  async updateIssuedStatus(actor: ActorContext, documentId: string, input: { status: string; reason?: string }, meta: RequestMeta) {
    const current = await this.issuedOrThrow(actor, documentId, 'billing.issued.edit');
    if (!ISSUED_INTERNAL_STATUSES.includes(input.status as (typeof ISSUED_INTERNAL_STATUSES)[number])) {
      throw new AppError('INVALID_DOCUMENT', 'El estado interno no es válido.', 400);
    }
    const hasFile = await this.prisma.billingDocumentAttachment.count({ where: { documentId: current.id, isCurrent: true } });
    if (input.status === 'COMPLETE' && hasFile === 0) {
      throw new AppError('INVALID_DOCUMENT', 'No se puede marcar Completo sin el documento final adjunto.', 400);
    }
    if (input.status === 'OBSERVED' && !clean(input.reason)) {
      throw new AppError('INVALID_DOCUMENT', 'Indica el motivo de la observación.', 400);
    }
    await this.prisma.billingDocument.update({
      where: { id: current.id },
      data: {
        status: input.status,
        statusReason: clean(input.reason),
        statusChangedByUserId: actor.userId,
        statusChangedAt: new Date(),
      },
    });
    await this.audit(meta, actor, 'billing.voucher_status_updated', current.id, current.companyId, {
      from: current.status,
      to: input.status,
      reason: clean(input.reason),
    });
    return this.getDocument(actor, current.id);
  }

  async listReceivedBoletas(
    actor: ActorContext,
    query: { q?: string; companyId?: string; status?: string; period?: string; page?: string; pageSize?: string },
  ) {
    if (query.companyId) this.assert(actor, query.companyId, 'billing.received.records.view');
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));
    const page = Math.max(1, Number(query.page) || 1);
    const q = query.q?.trim() ?? '';
    const period = periodRange(query.period);
    const where: Prisma.ReceivedBillingDocumentWhereInput = {
      ...this.scope(actor, query.companyId),
      ...(query.status ? { status: query.status } : {}),
      ...(period ? { receivedOn: { gte: period.from, lte: period.to } } : {}),
      ...(q
        ? {
            OR: [
              { fullNumber: { contains: q, mode: 'insensitive' } },
              { partyName: { contains: q, mode: 'insensitive' } },
              { partyDocumentNumber: { contains: q, mode: 'insensitive' } },
              { conceptSummary: { contains: q, mode: 'insensitive' } },
              { supplier: { legalName: { contains: q, mode: 'insensitive' } } },
              { supplier: { taxId: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.receivedBillingDocument.count({ where }),
      this.prisma.receivedBillingDocument.findMany({
        where,
        include: {
          company: { select: { legalName: true } },
          supplier: { select: { id: true, legalName: true, tradeName: true, taxId: true, code: true } },
          lines: { orderBy: { sortOrder: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: rows.map(presentReceived), total, page, pageSize };
  }

  async summarizeReceivedBoletas(actor: ActorContext, query: { companyId?: string; period?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, ['billing.received.view', 'billing.received.records.view']);
    const period = periodRange(query.period);
    const where: Prisma.ReceivedBillingDocumentWhereInput = {
      ...this.scope(actor, query.companyId),
      ...(period ? { receivedOn: { gte: period.from, lte: period.to } } : {}),
    };
    const [total, grouped] = await Promise.all([
      this.prisma.receivedBillingDocument.count({ where }),
      this.prisma.receivedBillingDocument.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
      }),
    ]);
    const countOf = (...statuses: string[]) =>
      grouped.filter((row) => statuses.includes(row.status)).reduce((sum, row) => sum + row._count._all, 0);
    return {
      total,
      registered: countOf('REGISTERED'),
      drafts: countOf('DRAFT'),
      observed: countOf('OBSERVED'),
      paid: countOf('PAID'),
    };
  }

  async getReceivedBoleta(actor: ActorContext, id: string) {
    const row = await this.prisma.receivedBillingDocument.findUnique({
      where: { id },
      include: {
        company: { select: { legalName: true } },
        supplier: { select: { id: true, legalName: true, tradeName: true, taxId: true, code: true, email: true, phone: true, address: true } },
        lines: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, 'billing.received.records.view', row.companyId)) {
      throw new AppError('NOT_FOUND', 'El comprobante recibido no existe.', 404);
    }
    const registeredBy = await this.prisma.user.findUnique({
      where: { id: row.createdByUserId },
      select: { id: true, firstName: true, lastName: true, email: true },
    });
    return presentReceived({ ...row, registeredBy });
  }

  async saveReceivedBoleta(
    actor: ActorContext,
    input: {
      companyId: string;
      supplierId?: string;
      series?: string;
      number?: string;
      currency: string;
      receivedOn?: string;
      issuedOn?: string;
      dueOn?: string;
      operationType?: string;
      paymentForm?: string;
      paymentMethod?: string;
      paymentTerm?: string;
      paymentReference?: string;
      partyDocumentType?: string;
      partyDocumentNumber?: string;
      partyName?: string;
      partyEmail?: string;
      partyPhone?: string;
      partyAddress?: string;
      observations?: string;
      asDraft?: boolean;
      lines?: Array<{ description?: string; unitCode?: string; quantity?: string; unitPrice?: string; taxAffectation?: string }>;
    },
    meta: RequestMeta,
  ) {
    this.assert(actor, input.companyId, 'billing.received.edit');
    const asDraft = input.asDraft === true;
    const currencyIssue = currencyError(input.currency);
    if (currencyIssue) throw new AppError('INVALID_DOCUMENT', currencyIssue, 400);
    if (!asDraft && !input.lines?.length) throw new AppError('INVALID_DOCUMENT', 'Agrega al menos un ítem al comprobante.', 400);
    if (!input.supplierId) throw new AppError('INVALID_DOCUMENT', 'Selecciona el proveedor del comprobante.', 400);
    const supplierId = input.supplierId;
    const series = (input.series?.trim() || (asDraft ? 'BORR' : '')).toUpperCase();
    const number = input.number?.trim() || (asDraft ? `D${Date.now().toString().slice(-8)}` : '');
    if (!series) throw new AppError('INVALID_DOCUMENT', 'Ingresa la serie del comprobante.', 400);
    if (!number) throw new AppError('INVALID_DOCUMENT', 'El correlativo debe ser válido.', 400);
    const supplier = await this.prisma.supplier.findFirst({ where: { id: supplierId, companyId: input.companyId, deletedAt: null } });
    if (!supplier) throw new AppError('NOT_FOUND', 'El proveedor no existe.', 404);
    const duplicate = await this.prisma.receivedBillingDocument.findUnique({
      where: {
        companyId_supplierId_documentType_series_number: {
          companyId: input.companyId,
          supplierId,
          documentType: 'SALES_RECEIPT',
          series,
          number,
        },
      },
    });
    if (duplicate) throw new AppError('DUPLICATE_DOCUMENT', 'Ya existe un comprobante recibido con esa serie y correlativo para el proveedor.', 409);
    const sourceLines = input.lines?.length
      ? input.lines
      : asDraft
        ? [{ description: 'Ítem pendiente', unitCode: 'NIU', quantity: '1', unitPrice: '0' }]
        : [];
    const computed = sourceLines.map((line, index) => {
      const quantity = asDraft ? (line.quantity?.trim() || '1') : (line.quantity ?? '');
      const unitPrice = asDraft ? (line.unitPrice?.trim() || '0') : (line.unitPrice ?? '');
      const description = asDraft ? (line.description?.trim() || 'Ítem pendiente') : (line.description ?? '');
      const qtyIssue = moneyTextError(quantity, 'Cantidad');
      if (qtyIssue) throw new AppError('INVALID_DOCUMENT', qtyIssue, 400);
      if (Number(normalizeMoneyText(quantity)) <= 0) throw new AppError('INVALID_DOCUMENT', 'Ingresa una cantidad mayor que cero.', 400);
      const priceIssue = moneyTextError(unitPrice, 'Valor unitario');
      if (priceIssue) throw new AppError('INVALID_DOCUMENT', priceIssue, 400);
      if (!description.trim()) throw new AppError('INVALID_DOCUMENT', 'La descripción de cada ítem es obligatoria.', 400);
      const tax = computeLineTax(quantity, unitPrice, line.taxAffectation);
      return {
        description: description.trim().slice(0, 240),
        unitCode: clean(line.unitCode) ?? 'NIU',
        quantity: new Prisma.Decimal(normalizeMoneyText(quantity)),
        unitPrice: new Prisma.Decimal(normalizeMoneyText(unitPrice)),
        taxAffectation: tax.kind,
        taxAmount: tax.tax,
        amount: tax.amount,
        sortOrder: index,
        _tax: tax,
      };
    });
    const totals = computeTaxTotals(computed.map((line) => line._tax));
    const created = await this.prisma.receivedBillingDocument.create({
      data: {
        companyId: input.companyId,
        supplierId,
        documentType: 'SALES_RECEIPT',
        series,
        number,
        fullNumber: `${series}-${number}`,
        status: asDraft ? 'DRAFT' : 'REGISTERED',
        currency: input.currency,
        subtotal: totals.subtotal,
        taxAmount: totals.igv,
        taxExempt: totals.exoneradas,
        taxUnaffected: totals.inafectas,
        total: totals.total,
        receivedOn: day(input.receivedOn) ?? new Date(),
        issuedOn: day(input.issuedOn),
        dueOn: day(input.dueOn),
        conceptSummary: computed[0]?.description.slice(0, 240) ?? null,
        observations: clean(input.observations),
        operationType: clean(input.operationType),
        paymentForm: clean(input.paymentForm) ?? 'CONTADO',
        paymentMethod: clean(input.paymentMethod),
        paymentTerm: clean(input.paymentTerm),
        paymentReference: clean(input.paymentReference),
        partyDocumentType: clean(input.partyDocumentType) ?? 'RUC',
        partyDocumentNumber: clean(input.partyDocumentNumber) ?? supplier.taxId,
        partyName: clean(input.partyName) ?? supplier.legalName,
        partyEmail: clean(input.partyEmail) ?? supplier.email,
        partyPhone: clean(input.partyPhone) ?? supplier.phone,
        partyAddress: clean(input.partyAddress) ?? supplier.address,
        createdByUserId: actor.userId,
        lines: { create: computed.map(({ _tax: _ignored, ...line }) => line) },
      },
      include: {
        company: { select: { legalName: true } },
        supplier: { select: { id: true, legalName: true, tradeName: true, taxId: true, code: true } },
        lines: { orderBy: { sortOrder: 'asc' } },
      },
    });
    await this.audit(meta, actor, asDraft ? 'billing.received_draft_saved' : 'billing.received_registered', created.id, created.companyId, {
      fullNumber: created.fullNumber,
      status: created.status,
    });
    return presentReceived(created);
  }

  async updateReceivedBoleta(
    actor: ActorContext,
    id: string,
    input: {
      companyId: string;
      supplierId?: string;
      series?: string;
      number?: string;
      currency: string;
      receivedOn?: string;
      issuedOn?: string;
      dueOn?: string;
      operationType?: string;
      paymentForm?: string;
      paymentMethod?: string;
      paymentTerm?: string;
      paymentReference?: string;
      partyDocumentType?: string;
      partyDocumentNumber?: string;
      partyName?: string;
      partyEmail?: string;
      partyPhone?: string;
      partyAddress?: string;
      observations?: string;
      asDraft?: boolean;
      lines?: Array<{ description?: string; unitCode?: string; quantity?: string; unitPrice?: string; taxAffectation?: string }>;
    },
    meta: RequestMeta,
  ) {
    const current = await this.prisma.receivedBillingDocument.findUnique({ where: { id } });
    if (!current || !canAccessCompany(actor, current.companyId) || !hasPermission(actor, 'billing.received.edit', current.companyId)) {
      throw new AppError('NOT_FOUND', 'El comprobante recibido no existe.', 404);
    }
    if (current.status !== 'DRAFT') {
      throw new AppError('INVALID_DOCUMENT', 'Solo se puede continuar un comprobante recibido en borrador.', 409);
    }
    const asDraft = input.asDraft === true;
    const currencyIssue = currencyError(input.currency);
    if (currencyIssue) throw new AppError('INVALID_DOCUMENT', currencyIssue, 400);
    if (!asDraft && !input.lines?.length) throw new AppError('INVALID_DOCUMENT', 'Agrega al menos un ítem al comprobante.', 400);
    const supplierId = input.supplierId || current.supplierId;
    const series = (input.series?.trim() || current.series).toUpperCase();
    const number = input.number?.trim() || current.number;
    if (!asDraft && !input.series?.trim()) throw new AppError('INVALID_DOCUMENT', 'Ingresa la serie del comprobante.', 400);
    if (!asDraft && !input.number?.trim()) throw new AppError('INVALID_DOCUMENT', 'El correlativo debe ser válido.', 400);
    const supplier = await this.prisma.supplier.findFirst({ where: { id: supplierId, companyId: current.companyId, deletedAt: null } });
    if (!supplier) throw new AppError('NOT_FOUND', 'El proveedor no existe.', 404);
    const duplicate = await this.prisma.receivedBillingDocument.findFirst({
      where: {
        companyId: current.companyId,
        supplierId,
        documentType: 'SALES_RECEIPT',
        series,
        number,
        NOT: { id: current.id },
      },
    });
    if (duplicate) throw new AppError('DUPLICATE_DOCUMENT', 'Ya existe un comprobante recibido con esa serie y correlativo para el proveedor.', 409);
    const sourceLines = input.lines?.length
      ? input.lines
      : asDraft
        ? [{ description: 'Ítem pendiente', unitCode: 'NIU', quantity: '1', unitPrice: '0' }]
        : [];
    const computed = sourceLines.map((line, index) => {
      const quantity = asDraft ? (line.quantity?.trim() || '1') : (line.quantity ?? '');
      const unitPrice = asDraft ? (line.unitPrice?.trim() || '0') : (line.unitPrice ?? '');
      const description = asDraft ? (line.description?.trim() || 'Ítem pendiente') : (line.description ?? '');
      const qtyIssue = moneyTextError(quantity, 'Cantidad');
      if (qtyIssue) throw new AppError('INVALID_DOCUMENT', qtyIssue, 400);
      if (Number(normalizeMoneyText(quantity)) <= 0) throw new AppError('INVALID_DOCUMENT', 'Ingresa una cantidad mayor que cero.', 400);
      const priceIssue = moneyTextError(unitPrice, 'Valor unitario');
      if (priceIssue) throw new AppError('INVALID_DOCUMENT', priceIssue, 400);
      if (!description.trim()) throw new AppError('INVALID_DOCUMENT', 'La descripción de cada ítem es obligatoria.', 400);
      const tax = computeLineTax(quantity, unitPrice, line.taxAffectation);
      return {
        description: description.trim().slice(0, 240),
        unitCode: clean(line.unitCode) ?? 'NIU',
        quantity: new Prisma.Decimal(normalizeMoneyText(quantity)),
        unitPrice: new Prisma.Decimal(normalizeMoneyText(unitPrice)),
        taxAffectation: tax.kind,
        taxAmount: tax.tax,
        amount: tax.amount,
        sortOrder: index,
        _tax: tax,
      };
    });
    const totals = computeTaxTotals(computed.map((line) => line._tax));
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.receivedBillingDocumentLine.deleteMany({ where: { documentId: current.id } });
      return tx.receivedBillingDocument.update({
        where: { id: current.id },
        data: {
          supplierId,
          series,
          number,
          fullNumber: `${series}-${number}`,
          status: asDraft ? 'DRAFT' : 'REGISTERED',
          currency: input.currency,
          subtotal: totals.subtotal,
          taxAmount: totals.igv,
          taxExempt: totals.exoneradas,
          taxUnaffected: totals.inafectas,
          total: totals.total,
          receivedOn: day(input.receivedOn) ?? current.receivedOn,
          issuedOn: day(input.issuedOn),
          dueOn: day(input.dueOn),
          conceptSummary: computed[0]?.description.slice(0, 240) ?? null,
          observations: clean(input.observations),
          operationType: clean(input.operationType),
          paymentForm: clean(input.paymentForm) ?? 'CONTADO',
          paymentMethod: clean(input.paymentMethod),
          paymentTerm: clean(input.paymentTerm),
          paymentReference: clean(input.paymentReference),
          partyDocumentType: clean(input.partyDocumentType) ?? 'RUC',
          partyDocumentNumber: clean(input.partyDocumentNumber) ?? supplier.taxId,
          partyName: clean(input.partyName) ?? supplier.legalName,
          partyEmail: clean(input.partyEmail) ?? supplier.email,
          partyPhone: clean(input.partyPhone) ?? supplier.phone,
          partyAddress: clean(input.partyAddress) ?? supplier.address,
          lines: { create: computed.map(({ _tax: _ignored, ...line }) => line) },
        },
        include: {
          company: { select: { legalName: true } },
          supplier: { select: { id: true, legalName: true, tradeName: true, taxId: true, code: true } },
          lines: { orderBy: { sortOrder: 'asc' } },
        },
      });
    });
    await this.audit(meta, actor, asDraft ? 'billing.received_draft_saved' : 'billing.received_registered', updated.id, updated.companyId, {
      fullNumber: updated.fullNumber,
      status: updated.status,
    });
    return presentReceived(updated);
  }

  // --- Cobranza P05 ---

  async searchCollectionCustomers(actor: ActorContext, query: { companyId?: string; q?: string }) {
    const companyId = query.companyId?.trim();
    if (!companyId) throw new AppError('INVALID_QUERY', 'Selecciona la empresa.', 400);
    this.assert(actor, companyId, 'collections.view');
    const term = query.q?.trim() ?? '';
    const rows = await this.prisma.customer.findMany({
      where: {
        companyId,
        deletedAt: null,
        ...(term
          ? {
              OR: ['code', 'displayName', 'documentNumber', 'email', 'phone', 'tradeName'].map((field) => ({
                [field]: { contains: term, mode: 'insensitive' as const },
              })),
            }
          : {}),
      },
      orderBy: { displayName: 'asc' },
      take: 20,
      select: {
        id: true,
        code: true,
        displayName: true,
        documentType: true,
        documentNumber: true,
      },
    });
    return rows;
  }

  async collectionPaymentOptions(actor: ActorContext, companyId?: string) {
    const scopedCompanyId = companyId?.trim();
    if (!scopedCompanyId) throw new AppError('INVALID_QUERY', 'Selecciona la empresa.', 400);
    this.assert(actor, scopedCompanyId, 'collections.view');
    await this.ensureCollectionCatalogs(scopedCompanyId);
    const [accounts, chargeTypes, user] = await Promise.all([
      this.prisma.collectionReceivingAccount.findMany({
        where: { companyId: scopedCompanyId, isActive: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.collectionChargeType.findMany({
        where: { companyId: scopedCompanyId, isActive: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.user.findUnique({
        where: { id: actor.userId },
        select: { id: true, firstName: true, lastName: true },
      }),
    ]);
    return {
      methods: PAYMENT_METHODS.map((code) => ({ code, label: PAYMENT_METHOD_LABELS[code] })),
      accounts: accounts.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        accountKind: row.accountKind,
        acceptedMethods: Array.isArray(row.acceptedMethods) ? row.acceptedMethods : [],
        requiresAccount: row.requiresAccount,
      })),
      chargeTypes: chargeTypes.map((row) => ({ id: row.id, code: row.code, name: row.name })),
      registeredBy: {
        id: actor.userId,
        fullName: `${user?.firstName ?? actor.firstName} ${user?.lastName ?? actor.lastName}`.trim(),
      },
    };
  }

  async collectionPaymentContext(actor: ActorContext, customerId: string, companyId?: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        services: {
          where: { deactivatedOn: null },
          orderBy: { createdAt: 'asc' },
          include: {
            plan: { select: { name: true } },
            networkNode: { select: { name: true } },
            equipmentAssignments: {
              where: { status: 'ASSIGNED' },
              include: { product: { select: { name: true, code: true } } },
            },
          },
        },
      },
    });
    if (!customer || customer.deletedAt || (companyId && customer.companyId !== companyId) || !canAccessCompany(actor, customer.companyId) || !hasPermission(actor, 'collections.view', customer.companyId)) {
      throw new AppError('NOT_FOUND', 'El cliente no existe.', 404);
    }
    const obligations = await this.prisma.collectionObligation.findMany({
      where: {
        companyId: customer.companyId,
        customerId: customer.id,
        status: { in: ['PENDING', 'PARTIAL'] },
        balanceAmount: { gt: 0 },
      },
      include: {
        document: { select: { fullNumber: true, documentType: true } },
        service: { select: { name: true, planName: true, nodeName: true } },
      },
      orderBy: [{ dueOn: 'asc' }, { createdAt: 'asc' }],
    });
    const obligationServiceId = obligations.find((row) => row.serviceId)?.serviceId ?? null;
    const service = customer.services.find((row) => row.id === obligationServiceId) ?? customer.services[0];
    const equipment = (service?.equipmentAssignments ?? [])
      .map((row) => [row.product.name, row.serialNumber].filter(Boolean).join(' · '))
      .filter(Boolean);
    if (equipment.length === 0 && service?.equipmentDescription?.trim()) equipment.push(service.equipmentDescription.trim());
    const pendingByCurrency = new Map<string, { amount: Prisma.Decimal; count: number }>();
    for (const row of obligations) {
      const current = pendingByCurrency.get(row.currency) ?? { amount: new Prisma.Decimal(0), count: 0 };
      pendingByCurrency.set(row.currency, { amount: current.amount.add(row.balanceAmount), count: current.count + 1 });
    }
    return {
      customer: {
        id: customer.id,
        companyId: customer.companyId,
        displayName: customer.displayName,
        documentType: customer.documentType,
        documentNumber: customer.documentNumber,
        code: customer.code,
        initials: initialsOf(customer.displayName),
        zone: customer.zone,
      },
      service: service
        ? {
            planName: service.planName ?? service.plan?.name ?? null,
            zone: customer.zone ?? service.nodeName ?? service.networkNode?.name ?? null,
            nodeName: service.nodeName ?? service.networkNode?.name ?? null,
            serviceName: service.name,
            serviceType: service.serviceType,
            status: service.recordedStatus,
            equipment,
          }
        : {
            planName: null,
            zone: customer.zone,
            nodeName: null,
            serviceName: null,
            serviceType: null,
            status: null,
            equipment: [],
          },
      pending: [...pendingByCurrency.entries()].map(([currency, value]) => ({
        currency,
        amount: value.amount.toFixed(2),
        obligationCount: value.count,
      })),
      pendingCount: obligations.length,
      obligations: obligations.map((row) => ({
        id: row.id,
        periodLabel: row.periodLabel,
        conceptKind: row.conceptKind,
        currency: row.currency,
        originalAmount: row.originalAmount.toFixed(2),
        appliedAmount: row.appliedAmount.toFixed(2),
        balanceAmount: row.balanceAmount.toFixed(2),
        status: row.status,
        dueOn: dayText(row.dueOn),
        documentNumber: row.document?.fullNumber ?? null,
      })),
    };
  }

  async listCollectionPeriods(actor: ActorContext, companyId?: string) {
    const scopedCompanyId = companyId?.trim();
    if (!scopedCompanyId) throw new AppError('INVALID_QUERY', 'Selecciona la empresa.', 400);
    this.assert(actor, scopedCompanyId, 'collections.view');
    const rows = await this.prisma.collectionObligation.findMany({
      where: { companyId: scopedCompanyId },
      select: {
        periodLabel: true,
        issuedOn: true,
        currency: true,
        originalAmount: true,
        appliedAmount: true,
        balanceAmount: true,
        status: true,
        customerId: true,
      },
    });
    const groups = new Map<string, typeof rows>();
    for (const row of rows) {
      const key = periodKeyOf(row.periodLabel, row.issuedOn);
      const list = groups.get(key) ?? [];
      list.push(row);
      groups.set(key, list);
    }
    return [...groups.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([period, items]) => presentPeriodCard(period, items));
  }

  async collectionPeriodDetail(actor: ActorContext, companyId?: string, period?: string) {
    const scopedCompanyId = companyId?.trim();
    const periodKey = period?.trim();
    if (!scopedCompanyId) throw new AppError('INVALID_QUERY', 'Selecciona la empresa.', 400);
    if (!periodKey) throw new AppError('INVALID_QUERY', 'Selecciona el periodo.', 400);
    this.assert(actor, scopedCompanyId, 'collections.view');
    const rows = await this.prisma.collectionObligation.findMany({
      where: { companyId: scopedCompanyId },
      include: {
        customer: { select: { id: true, displayName: true, code: true, documentType: true, documentNumber: true, zone: true } },
        service: { select: { name: true, planName: true, nodeName: true, recordedStatus: true, plan: { select: { name: true } }, networkNode: { select: { name: true } } } },
        payments: { orderBy: { paidOn: 'desc' }, take: 1, select: { paidOn: true, paidAt: true, method: true, amount: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const items = rows.filter((row) => periodKeyOf(row.periodLabel, row.issuedOn) === periodKey);
    const paidClients = new Set(items.filter((row) => row.appliedAmount.gt(0)).map((row) => row.customerId));
    const pendingClients = new Set(items.filter((row) => row.balanceAmount.gt(0) && row.status !== 'VOIDED').map((row) => row.customerId));
    const currencies = [...new Set(items.map((row) => row.currency))];
    const currency = currencies.length === 1 ? currencies[0]! : 'PEN';
    const expected = sumMoney(items.filter((row) => row.status !== 'VOIDED').map((row) => row.originalAmount));
    const collected = sumMoney(items.filter((row) => row.status !== 'VOIDED').map((row) => row.appliedAmount));
    const pending = sumMoney(items.filter((row) => row.status !== 'VOIDED').map((row) => row.balanceAmount));
    const paidCount = items.filter((row) => row.status === 'PAID' || row.balanceAmount.lte(0)).length;
    return {
      period: periodKey,
      label: periodLabelText(periodKey),
      currency,
      mixedCurrency: currencies.length > 1,
      metrics: {
        paidClients: paidClients.size,
        pendingClients: pendingClients.size,
        collected: collected.toFixed(2),
        pending: pending.toFixed(2),
        expected: expected.toFixed(2),
        included: items.length,
        paidRate: items.length ? Math.round((paidCount / items.length) * 100) : 0,
        collectionRate: expected.gt(0) ? Math.round(collected.div(expected).mul(100).toNumber()) : 0,
      },
      zones: [...new Set(items.map((row) => row.customer.zone).filter((zone): zone is string => Boolean(zone?.trim())))].sort(),
      rows: items.map((row) => ({
        id: row.id,
        customerId: row.customer.id,
        client: row.customer.displayName,
        code: row.customer.code,
        documentType: row.customer.documentType,
        documentNumber: row.customer.documentNumber,
        plan: row.service?.planName ?? row.service?.plan?.name ?? null,
        zone: row.customer.zone ?? row.service?.nodeName ?? row.service?.networkNode?.name ?? null,
        serviceName: row.service?.name ?? null,
        currency: row.currency,
        originalAmount: row.originalAmount.toFixed(2),
        appliedAmount: row.appliedAmount.toFixed(2),
        balanceAmount: row.balanceAmount.toFixed(2),
        status: row.status,
        paymentDate: row.payments[0] ? (row.payments[0].paidAt ? row.payments[0].paidAt.toISOString() : dayText(row.payments[0].paidOn)) : null,
        method: row.payments[0]?.method ?? null,
      })),
    };
  }

  async previewCollectionPeriod(
    actor: ActorContext,
    query: { companyId?: string; period?: string; scope?: string; tariff?: string; suspended?: string },
  ) {
    const scopedCompanyId = query.companyId?.trim();
    if (!scopedCompanyId) throw new AppError('INVALID_QUERY', 'Selecciona la empresa.', 400);
    this.assert(actor, scopedCompanyId, 'collections.view');
    const period = normalizePeriod(query.period);
    const candidates = await this.collectionPeriodCandidates(scopedCompanyId, {
      scope: query.scope === 'all' ? 'all' : 'active',
      tariff: query.tariff === 'last' ? 'last' : 'current',
      suspended: query.suspended === 'include' ? 'include' : 'exclude',
    });
    const existing = period
      ? (await this.prisma.collectionObligation.findMany({
          where: { companyId: scopedCompanyId },
          select: { customerId: true, serviceId: true, periodLabel: true, issuedOn: true },
        })).filter((row) => periodKeyOf(row.periodLabel, row.issuedOn) === period)
      : [];
    const existingKeys = new Set(existing.map((row) => `${row.customerId}:${row.serviceId ?? ''}`));
    const duplicates = candidates.filter((row) => existingKeys.has(`${row.customerId}:${row.serviceId}`)).length;
    const eligible = candidates.filter((row) => row.amount && !existingKeys.has(`${row.customerId}:${row.serviceId}`));
    return {
      period,
      included: eligible.length,
      skippedWithoutTariff: candidates.filter((row) => !row.amount).length,
      duplicates,
      amount: sumMoney(eligible.map((row) => row.amount!)).toFixed(2),
      currency: eligible[0]?.currency ?? 'PEN',
    };
  }

  async createCollectionPeriod(
    actor: ActorContext,
    input: { companyId: string; period: string; dueOn: string; scope: string; tariff: string; suspended: string; observations?: string },
    meta: RequestMeta,
  ) {
    this.assert(actor, input.companyId, 'collections.manage');
    const period = normalizePeriod(input.period);
    if (!period) throw new AppError('INVALID_PERIOD', 'Selecciona el mes y año del periodo.', 400);
    const dueOn = day(input.dueOn);
    if (!dueOn) throw new AppError('INVALID_PERIOD', 'Define la fecha límite de pago.', 400);
    const existingRows = await this.prisma.collectionObligation.findMany({
      where: { companyId: input.companyId },
      select: { periodLabel: true, issuedOn: true },
    });
    if (existingRows.some((row) => periodKeyOf(row.periodLabel, row.issuedOn) === period)) {
      throw new AppError('PERIOD_EXISTS', 'El periodo ya está registrado.', 409);
    }
    const candidates = await this.collectionPeriodCandidates(input.companyId, {
      scope: input.scope === 'all' ? 'all' : 'active',
      tariff: input.tariff === 'last' ? 'last' : 'current',
      suspended: input.suspended === 'include' ? 'include' : 'exclude',
    });
    const creatable = candidates.filter((row) => row.amount);
    if (creatable.length === 0) {
      throw new AppError('INVALID_PERIOD', 'No hay servicios con tarifa registrada para generar el periodo.', 409);
    }
    const issuedOn = day(new Date().toISOString().slice(0, 10)) ?? new Date();
    await this.prisma.$transaction(
      creatable.map((row) =>
        this.prisma.collectionObligation.create({
          data: {
            companyId: input.companyId,
            customerId: row.customerId,
            serviceId: row.serviceId,
            periodLabel: period,
            conceptKind: 'RENT',
            currency: row.currency,
            originalAmount: row.amount!,
            appliedAmount: 0,
            balanceAmount: row.amount!,
            status: 'PENDING',
            issuedOn,
            dueOn: serviceDueOn(period, dueOn, row.billingDateMode, row.billingDate),
          },
        }),
      ),
    );
    await this.audit(meta, actor, 'collections.period_created', period, input.companyId, {
      period,
      created: creatable.length,
      skippedWithoutTariff: candidates.length - creatable.length,
      observations: clean(input.observations),
    });
    return this.collectionPeriodDetail(actor, input.companyId, period);
  }

  async collectionCustomerAccount(actor: ActorContext, customerId: string, companyId?: string) {
    const context = await this.collectionPaymentContext(actor, customerId, companyId);
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { installationAddress: true, billingAddress: true, latitude: true, longitude: true, zone: true },
    });
    const obligations = await this.prisma.collectionObligation.findMany({
      where: { customerId, companyId: context.customer.companyId },
      include: { payments: { orderBy: { paidOn: 'desc' }, take: 1 } },
      orderBy: [{ periodLabel: 'desc' }, { createdAt: 'desc' }],
    });
    const lastPayment = obligations.flatMap((row) => row.payments).sort((a, b) => b.paidOn.getTime() - a.paidOn.getTime())[0];
    const totalDue = sumMoney(obligations.filter((row) => row.status !== 'VOIDED').map((row) => row.balanceAmount));
    const totalPaid = sumMoney(obligations.filter((row) => row.status !== 'VOIDED').map((row) => row.appliedAmount));
    return {
      ...context,
      address: customer?.installationAddress ?? customer?.billingAddress ?? null,
      location:
        customer?.latitude != null && customer?.longitude != null
          ? `https://www.google.com/maps?q=${customer.latitude.toString()},${customer.longitude.toString()}`
          : null,
      totalDue: totalDue.toFixed(2),
      totalPaid: totalPaid.toFixed(2),
      lastPayment: lastPayment
        ? {
            paidOn: lastPayment.paidAt ? lastPayment.paidAt.toISOString() : dayText(lastPayment.paidOn),
            method: lastPayment.method,
            observations: lastPayment.observations,
          }
        : null,
      history: obligations.map((row) => ({
        id: row.id,
        period: periodKeyOf(row.periodLabel, row.issuedOn),
        periodLabel: periodLabelText(periodKeyOf(row.periodLabel, row.issuedOn)),
        currency: row.currency,
        originalAmount: row.originalAmount.toFixed(2),
        appliedAmount: row.appliedAmount.toFixed(2),
        balanceAmount: row.balanceAmount.toFixed(2),
        status: row.status,
        paymentDate: row.payments[0] ? dayText(row.payments[0].paidOn) : null,
        method: row.payments[0]?.method ?? null,
      })),
    };
  }

  private async collectionPeriodCandidates(
    companyId: string,
    rules: { scope: 'active' | 'all'; tariff: 'current' | 'last'; suspended: 'exclude' | 'include' },
  ) {
    const services = await this.prisma.customerService.findMany({
      where: {
        companyId,
        customer: { deletedAt: null, ...(rules.scope === 'active' ? { isActive: true } : {}) },
        ...(rules.scope === 'active' ? { deactivatedOn: null } : {}),
      },
      include: {
        plan: { select: { rentPrice: true, currency: true } },
        collectionObligations: { orderBy: { createdAt: 'desc' }, take: 1, select: { originalAmount: true, currency: true } },
      },
    });
    return services
      .filter((service) => {
        const status = (service.recordedStatus ?? '').trim().toLowerCase();
        const inactive = ['desactivado', 'baja', 'anulado', 'gratis', 'inactive'].includes(status);
        const suspended = status.includes('suspend');
        if (inactive) return false;
        if (rules.scope === 'active' && suspended && rules.suspended === 'exclude') return false;
        if (rules.suspended === 'exclude' && suspended) return false;
        return true;
      })
      .map((service) => {
        const current = service.rentPrice ?? service.plan?.rentPrice ?? null;
        const last = service.collectionObligations[0]?.originalAmount ?? null;
        const amount = rules.tariff === 'last' ? (last ?? current) : current;
        return {
          customerId: service.customerId,
          serviceId: service.id,
          amount,
          currency: service.currency ?? service.plan?.currency ?? service.collectionObligations[0]?.currency ?? 'PEN',
          billingDateMode: service.billingDateMode,
          billingDate: service.billingDate,
        };
      });
  }

  listObligations(actor: ActorContext, query: { companyId?: string; customerId?: string; status?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'collections.view');
    return this.prisma.collectionObligation.findMany({
      where: {
        ...this.scope(actor, query.companyId),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        customer: { select: { id: true, displayName: true, code: true } },
        document: { select: { id: true, fullNumber: true, documentType: true } },
        payments: { orderBy: { paidOn: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    }).then((rows) => rows.map(presentObligation));
  }

  async registerPayment(
    actor: ActorContext,
    input: {
      obligationId: string;
      customerId?: string;
      paidOn: string;
      paidAt?: string;
      amount?: string;
      amountReceived?: string;
      currency: string;
      method: string;
      receivingAccountId?: string;
      applicationKind?: string;
      payerName?: string;
      observations?: string;
      expectedBalance?: string;
      idempotencyKey?: string;
      additionalCharges?: Array<{ chargeType: string; description: string; amount: string }>;
    },
    meta: RequestMeta,
  ) {
    const obligation = await this.prisma.collectionObligation.findUnique({ where: { id: input.obligationId } });
    if (!obligation || !canAccessCompany(actor, obligation.companyId) || !hasPermission(actor, 'collections.manage', obligation.companyId)) {
      throw new AppError('NOT_FOUND', 'La obligación no existe.', 404);
    }
    if (input.customerId && input.customerId !== obligation.customerId) {
      throw new AppError('INVALID_PAYMENT', 'La obligación no pertenece al cliente seleccionado.', 409);
    }
    if (obligation.status === 'VOIDED' || obligation.status === 'PAID' || obligation.balanceAmount.lte(0)) {
      throw new AppError('INVALID_PAYMENT', 'La obligación no admite más pagos.', 409);
    }
    const receivedText = normalizeMoneyText(input.amountReceived ?? input.amount);
    const receivedIssue = positiveMoneyTextError(receivedText, 'Monto recibido');
    if (receivedIssue) throw new AppError('INVALID_PAYMENT', receivedIssue, 400);
    if (input.currency !== obligation.currency) {
      throw new AppError('CURRENCY_MISMATCH', 'El pago debe usar la misma moneda de la obligación.', 409);
    }
    if (!(PAYMENT_METHODS as readonly string[]).includes(input.method)) {
      throw new AppError('INVALID_PAYMENT', 'El medio de pago no está habilitado.', 400);
    }
    const paid = parsePaidAt(input.paidAt ?? input.paidOn);
    if (!paid) throw new AppError('INVALID_PAYMENT', 'La fecha y hora de pago no es válida.', 400);

    await this.ensureCollectionCatalogs(obligation.companyId);
    const chargeTypes = await this.prisma.collectionChargeType.findMany({
      where: { companyId: obligation.companyId, isActive: true },
      select: { code: true },
    });
    const allowedChargeTypes = new Set(chargeTypes.map((row) => row.code));
    const additionalCharges = (input.additionalCharges ?? []).map((row) => {
      const amountText = normalizeMoneyText(row.amount);
      const amountIssue = positiveMoneyTextError(amountText, 'Importe del concepto adicional');
      if (amountIssue) throw new AppError('INVALID_PAYMENT', amountIssue, 400);
      const chargeType = row.chargeType.trim().toUpperCase();
      if (!allowedChargeTypes.has(chargeType)) {
        throw new AppError('INVALID_PAYMENT', 'El tipo de cargo adicional no está configurado.', 400);
      }
      const description = row.description.trim();
      if (!description) throw new AppError('INVALID_PAYMENT', 'Cada concepto adicional requiere una descripción.', 400);
      return { chargeType, description: description.slice(0, 200), amount: new Prisma.Decimal(amountText) };
    });
    const extraTotal = sumAmounts(additionalCharges.map((row) => row.amount));

    if (input.idempotencyKey) {
      const existing = await this.prisma.collectionPayment.findFirst({
        where: { companyId: obligation.companyId, idempotencyKey: input.idempotencyKey },
        include: { charges: true },
      });
      if (existing) {
        const refreshed = await this.prisma.collectionObligation.findUnique({
          where: { id: obligation.id },
          include: { payments: true, customer: { select: { id: true, displayName: true, code: true } }, document: true },
        });
        if (refreshed?.status === 'PAID') {
          await this.receiptAutomation.enqueuePaidObligation(refreshed.id, existing.id);
        }
        return { payment: presentPayment(existing), obligation: presentObligation(refreshed!) };
      }
    }

    const amountReceived = new Prisma.Decimal(receivedText);
    const applicationKind = input.applicationKind ?? 'PAYMENT';
    const appliesToBalance = applicationKind === 'PAYMENT';

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM collection_obligations WHERE id = ${obligation.id}::uuid FOR UPDATE`);
      const locked = await tx.collectionObligation.findUnique({ where: { id: obligation.id } });
      if (!locked) throw new AppError('NOT_FOUND', 'La obligación no existe.', 404);
      if (locked.status === 'VOIDED' || locked.status === 'PAID' || locked.balanceAmount.lte(0)) {
        throw new AppError('INVALID_PAYMENT', 'La obligación no admite más pagos.', 409);
      }
      if (input.expectedBalance) {
        const expectedIssue = moneyTextError(normalizeMoneyText(input.expectedBalance), 'Saldo esperado');
        if (expectedIssue) throw new AppError('INVALID_PAYMENT', expectedIssue, 400);
        if (!locked.balanceAmount.eq(new Prisma.Decimal(normalizeMoneyText(input.expectedBalance)))) {
          throw new AppError('STALE_BALANCE', 'El saldo de la obligación cambió. Vuelve a seleccionar la deuda.', 409);
        }
      }

      let amountApplied = amountReceived;
      if (appliesToBalance && paymentExceedsBalance(locked.balanceAmount, amountReceived)) {
        const excess = amountReceived.sub(locked.balanceAmount).toDecimalPlaces(2);
        if (!extraTotal.eq(excess)) {
          throw new AppError(
            'INVALID_PAYMENT',
            'El monto recibido supera el saldo. Registra el excedente como conceptos adicionales por el mismo importe.',
            409,
          );
        }
        amountApplied = locked.balanceAmount;
      }

      const payment = await tx.collectionPayment.create({
        data: {
          companyId: locked.companyId,
          customerId: locked.customerId,
          obligationId: locked.id,
          paidOn: paid.paidOn,
          paidAt: paid.paidAt,
          amount: amountApplied,
          amountReceived,
          currency: input.currency,
          method: input.method,
          receivingAccountId: input.receivingAccountId ?? null,
          applicationKind,
          payerName: clean(input.payerName),
          observations: clean(input.observations),
          status: 'CONFIRMED',
          idempotencyKey: input.idempotencyKey ?? null,
          registeredByUserId: actor.userId,
          charges: additionalCharges.length
            ? {
                create: additionalCharges.map((row) => ({
                  companyId: locked.companyId,
                  chargeType: row.chargeType,
                  description: row.description,
                  amount: row.amount,
                })),
              }
            : undefined,
        },
        include: { charges: true },
      });

      let updated = locked;
      if (appliesToBalance) {
        const applied = locked.appliedAmount.add(amountApplied).toDecimalPlaces(2);
        const balance = balanceOf(locked.originalAmount, applied);
        const status = obligationStatus(locked.originalAmount, applied);
        updated = await tx.collectionObligation.update({
          where: { id: locked.id },
          data: { appliedAmount: applied, balanceAmount: balance, status },
        });
      }

      return { payment, obligation: updated };
    });

    if (appliesToBalance && result.obligation.status === 'PAID') {
      await this.receiptAutomation.enqueuePaidObligation(result.obligation.id, result.payment.id);
    }
    await this.audit(meta, actor, 'collections.payment_registered', result.payment.id, obligation.companyId, {
      obligationId: obligation.id,
      customerId: obligation.customerId,
      amountReceived: amountReceived.toFixed(2),
      amountApplied: result.payment.amount.toFixed(2),
      extraTotal: extraTotal.toFixed(2),
      applicationKind,
      method: input.method,
      receivingAccountId: input.receivingAccountId ?? null,
    });
    return {
      payment: presentPayment(result.payment),
      obligation: presentObligation(result.obligation),
    };
  }

  async savePaymentEvidence(
    actor: ActorContext,
    paymentId: string,
    file: { buffer: Buffer; mimeType: string; originalName: string },
    meta: RequestMeta,
  ) {
    const payment = await this.prisma.collectionPayment.findUnique({ where: { id: paymentId } });
    if (!payment || !canAccessCompany(actor, payment.companyId) || !hasPermission(actor, 'collections.manage', payment.companyId)) {
      throw new AppError('NOT_FOUND', 'El pago no existe.', 404);
    }
    if (payment.status !== 'CONFIRMED') {
      throw new AppError('INVALID_PAYMENT', 'El pago no admite evidencia.', 409);
    }
    const detected = detectEvidenceFile(file.buffer, file.originalName, file.mimeType);
    if (!detected || file.buffer.length > COLLECTION_EVIDENCE_LIMIT || file.originalName.length > 180) {
      throw new AppError('INVALID_FILE', 'Adjunta un PDF, JPG o PNG de hasta 10 MB.', 400);
    }
    const storageKey = path.posix.join('collections', payment.companyId, payment.id, `${randomUUID()}.${detected.extension}`);
    const absolute = this.billingFile(storageKey);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    try {
      if (payment.evidenceStorageKey) {
        await rm(this.billingFile(payment.evidenceStorageKey), { force: true });
      }
      const updated = await this.prisma.collectionPayment.update({
        where: { id: payment.id },
        data: {
          evidenceStorageKey: storageKey,
          evidenceFileName: file.originalName.slice(0, 255),
          evidenceMimeType: detected.mimeType,
          evidenceSizeBytes: file.buffer.length,
          evidenceUploadedAt: new Date(),
        },
        include: { charges: true },
      });
      await this.audit(meta, actor, 'collections.payment_evidence_uploaded', payment.id, payment.companyId, {
        originalName: file.originalName,
        sizeBytes: file.buffer.length,
      });
      return presentPayment(updated);
    } catch (error) {
      await rm(absolute, { force: true });
      throw error;
    }
  }

  async readPaymentEvidence(actor: ActorContext, paymentId: string) {
    const payment = await this.prisma.collectionPayment.findUnique({ where: { id: paymentId } });
    if (!payment || !canAccessCompany(actor, payment.companyId) || !hasPermission(actor, 'collections.view', payment.companyId)) {
      throw new AppError('NOT_FOUND', 'El pago no existe.', 404);
    }
    if (!payment.evidenceStorageKey || !payment.evidenceFileName || !payment.evidenceMimeType) {
      throw new AppError('NOT_FOUND', 'El pago no tiene evidencia.', 404);
    }
    const buffer = await readFile(this.billingFile(payment.evidenceStorageKey));
    return { buffer, originalName: payment.evidenceFileName, mimeType: payment.evidenceMimeType };
  }

  listHandovers(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, 'collections.view');
    return this.prisma.cashHandover.findMany({ where: this.scope(actor, companyId), orderBy: { handedOverOn: 'desc' } }).then((rows) =>
      rows.map((row) => ({ ...row, amount: row.amount.toFixed(2), handedOverOn: dayText(row.handedOverOn) })),
    );
  }

  async createHandover(
    actor: ActorContext,
    input: {
      companyId: string;
      handedOverOn: string;
      currency: string;
      amount: string;
      handedByLabel: string;
      approvedByLabel?: string;
      status?: string;
      observations?: string;
    },
    meta: RequestMeta,
  ) {
    this.assert(actor, input.companyId, 'collections.manage');
    const amountIssue = moneyTextError(input.amount, 'Monto');
    if (amountIssue) throw new AppError('INVALID_HANDOVER', amountIssue, 400);
    const row = await this.prisma.cashHandover.create({
      data: {
        companyId: input.companyId,
        handedOverOn: day(input.handedOverOn) ?? new Date(),
        currency: input.currency,
        amount: new Prisma.Decimal(normalizeMoneyText(input.amount)),
        handedByLabel: input.handedByLabel.trim(),
        approvedByLabel: clean(input.approvedByLabel),
        status: input.status ?? 'PENDING',
        observations: clean(input.observations),
        createdByUserId: actor.userId,
      },
    });
    await this.audit(meta, actor, 'collections.handover_created', row.id, row.companyId, { amount: row.amount.toFixed(2) });
    return { ...row, amount: row.amount.toFixed(2), handedOverOn: dayText(row.handedOverOn) };
  }

  async summary(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, 'collections.view');
    else if (!isGeneralAdministrator(actor) && !actor.memberships.some((m) => hasPermission(actor, 'collections.view', m.companyId))) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para cobranza.', 403);
    }
    const scope = this.scope(actor, companyId);
    const [documents, obligations, payments] = await Promise.all([
      this.prisma.billingDocument.findMany({ where: { ...scope, status: 'ISSUED' }, select: { currency: true, total: true } }),
      this.prisma.collectionObligation.findMany({ where: scope, select: { currency: true, originalAmount: true, balanceAmount: true, status: true } }),
      this.prisma.collectionPayment.findMany({
        where: { ...scope, applicationKind: 'PAYMENT' },
        select: { currency: true, amount: true },
      }),
    ]);
    return {
      billedByCurrency: aggregate(documents.map((row) => ({ currency: row.currency, amount: row.total }))),
      pendingByCurrency: aggregate(obligations.filter((row) => row.status !== 'VOIDED').map((row) => ({ currency: row.currency, amount: row.balanceAmount }))),
      collectedByCurrency: aggregate(payments.map((row) => ({ currency: row.currency, amount: row.amount }))),
      note: 'Totales separados por moneda. No se suman PEN y USD.',
    };
  }

  private async issuedOrThrow(actor: ActorContext, id: string, permission: string) {
    const row = await this.prisma.billingDocument.findUnique({ where: { id } });
    if (!row || !ISSUED_DOCUMENT_TYPES.includes(row.documentType as (typeof ISSUED_DOCUMENT_TYPES)[number]) || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, permission, row.companyId)) {
      throw new AppError('NOT_FOUND', 'El comprobante no existe.', 404);
    }
    return row;
  }

  private billingFile(relative: string): string {
    const root = path.resolve(this.config.values.companyFilesDir);
    const absolute = path.resolve(root, relative);
    const prefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
    if (absolute !== root && !absolute.startsWith(prefix)) throw new AppError('INVALID_FILE', 'El archivo no es válido.', 400);
    return absolute;
  }

  private async ensureCollectionCatalogs(companyId: string) {
    const [accountCount, typeCount] = await Promise.all([
      this.prisma.collectionReceivingAccount.count({ where: { companyId } }),
      this.prisma.collectionChargeType.count({ where: { companyId } }),
    ]);
    if (accountCount === 0) {
      await this.prisma.collectionReceivingAccount.createMany({
        data: [
          { companyId, code: 'CASH_BOX', name: 'Caja principal', accountKind: 'CASH_BOX', acceptedMethods: ['CASH'] },
          { companyId, code: 'BANK', name: 'Cuenta bancaria', accountKind: 'BANK', acceptedMethods: ['TRANSFER', 'DEPOSIT', 'CARD'] },
          { companyId, code: 'YAPE', name: 'Yape', accountKind: 'YAPE', acceptedMethods: ['YAPE'] },
          { companyId, code: 'PLIN', name: 'Plin', accountKind: 'PLIN', acceptedMethods: ['PLIN'] },
          { companyId, code: 'OTHER', name: 'Otro canal', accountKind: 'OTHER', acceptedMethods: ['OTHER', 'CASH', 'TRANSFER', 'DEPOSIT', 'YAPE', 'PLIN', 'CARD'] },
        ],
      });
    }
    if (typeCount === 0) {
      await this.prisma.collectionChargeType.createMany({
        data: [
          { companyId, code: 'INSTALLATION', name: 'Instalación' },
          { companyId, code: 'MATERIALS', name: 'Materiales' },
          { companyId, code: 'EQUIPMENT', name: 'Equipo' },
          { companyId, code: 'TECH_VISIT', name: 'Visita técnica' },
          { companyId, code: 'REPLACEMENT', name: 'Reposición' },
          { companyId, code: 'ACCESSORIES', name: 'Accesorios' },
          { companyId, code: 'OTHER', name: 'Otro concepto' },
        ],
      });
    }
  }

  private scope(actor: ActorContext, companyId?: string) {
    if (companyId) return { companyId };
    if (isGeneralAdministrator(actor)) return {};
    return { companyId: { in: actor.memberships.map((membership) => membership.companyId) } };
  }

  private assert(actor: ActorContext, companyId: string, permission: string | readonly string[]) {
    const codes = typeof permission === 'string' ? [permission] : permission;
    if (!canAccessCompany(actor, companyId) || !codes.some((code) => hasPermission(actor, code, companyId))) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a los registros de esta empresa.', 403);
    }
  }

  private async audit(meta: RequestMeta, actor: ActorContext, action: string, entityId: string | null, companyId: string | null, values: Prisma.InputJsonValue) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: action.startsWith('collections.') ? 'collection' : 'billing',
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

function clean(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function day(value?: string | null) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return new Date(`${trimmed}T00:00:00.000Z`);
}

function dayText(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 10) : null;
}

function presentConcept(row: { unitPrice: Prisma.Decimal }) {
  return { ...row, unitPrice: row.unitPrice.toFixed(2) };
}

function presentDocument(row: {
  subtotal: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  taxExempt?: Prisma.Decimal;
  taxUnaffected?: Prisma.Decimal;
  total: Prisma.Decimal;
  previousDebt?: Prisma.Decimal | null;
  exchangeRate?: Prisma.Decimal | null;
  exchangeRateDate?: Date | null;
  subtotalPen?: Prisma.Decimal | null;
  taxAmountPen?: Prisma.Decimal | null;
  totalPen?: Prisma.Decimal | null;
  issuedOn?: Date | null;
  dueOn?: Date | null;
  deliveredOn?: Date | null;
  company?: { legalName: string } | null;
  lines?: Array<{ quantity: Prisma.Decimal; unitPrice: Prisma.Decimal; amount: Prisma.Decimal; taxAmount?: Prisma.Decimal }>;
  attachments?: Array<{ id: string; originalName: string; extension: string; mimeType: string; sizeBytes: number; version: number; uploadedAt: Date; storageKey?: string }>;
  obligation?: unknown;
}) {
  return {
    ...row,
    companyName: row.company?.legalName ?? null,
    subtotal: row.subtotal.toFixed(2),
    taxAmount: row.taxAmount.toFixed(2),
    taxExempt: (row.taxExempt ?? new Prisma.Decimal(0)).toFixed(2),
    taxUnaffected: (row.taxUnaffected ?? new Prisma.Decimal(0)).toFixed(2),
    total: row.total.toFixed(2),
    previousDebt: row.previousDebt == null ? null : row.previousDebt.toFixed(2),
    exchangeRate: row.exchangeRate == null ? null : row.exchangeRate.toFixed(6),
    exchangeRateDate: dayText(row.exchangeRateDate ?? null),
    subtotalPen: row.subtotalPen == null ? null : row.subtotalPen.toFixed(2),
    taxAmountPen: row.taxAmountPen == null ? null : row.taxAmountPen.toFixed(2),
    totalPen: row.totalPen == null ? null : row.totalPen.toFixed(2),
    issuedOn: dayText(row.issuedOn ?? null),
    dueOn: dayText(row.dueOn ?? null),
    deliveredOn: dayText(row.deliveredOn ?? null),
    lines: row.lines?.map((line) => ({
      ...line,
      quantity: line.quantity.toFixed(2),
      unitPrice: line.unitPrice.toFixed(2),
      taxAmount: (line.taxAmount ?? new Prisma.Decimal(0)).toFixed(2),
      amount: line.amount.toFixed(2),
    })),
    attachments: row.attachments?.map((file) => ({
      id: file.id,
      originalName: file.originalName,
      extension: file.extension,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      version: file.version,
      uploadedAt: file.uploadedAt.toISOString(),
    })),
    obligation: row.obligation ? presentObligation(row.obligation as never) : null,
  };
}

function detectVoucherFile(buffer: Buffer, originalName: string, mimeType: string) {
  const extension = originalName.trim().toLowerCase().split('.').pop() ?? '';
  const claimed = mimeType.trim().toLowerCase();
  if (extension === 'pdf' && buffer.subarray(0, 4).toString('utf8') === '%PDF') {
    if (claimed && claimed !== 'application/pdf' && claimed !== 'application/octet-stream') return null;
    return { extension: 'pdf', mimeType: 'application/pdf' };
  }
  if (extension === 'docx' && buffer[0] === 0x50 && buffer[1] === 0x4b) {
    if (claimed && claimed !== 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' && claimed !== 'application/zip' && claimed !== 'application/octet-stream') return null;
    return { extension: 'docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  }
  if (extension === 'doc' && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0) {
    if (claimed && claimed !== 'application/msword' && claimed !== 'application/octet-stream') return null;
    return { extension: 'doc', mimeType: 'application/msword' };
  }
  return null;
}

function presentReceived(row: {
  subtotal: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  taxExempt?: Prisma.Decimal;
  taxUnaffected?: Prisma.Decimal;
  total: Prisma.Decimal;
  receivedOn: Date;
  issuedOn?: Date | null;
  dueOn?: Date | null;
  createdAt?: Date;
  company?: { legalName: string } | null;
  supplier?: { id: string; legalName: string; tradeName: string | null; taxId: string | null; code: string } | null;
  registeredBy?: { id: string; firstName: string; lastName: string; email: string } | null;
  lines?: Array<{ quantity: Prisma.Decimal; unitPrice: Prisma.Decimal; amount: Prisma.Decimal; taxAmount?: Prisma.Decimal }>;
}) {
  return {
    ...row,
    companyName: row.company?.legalName ?? null,
    subtotal: row.subtotal.toFixed(2),
    taxAmount: row.taxAmount.toFixed(2),
    taxExempt: (row.taxExempt ?? new Prisma.Decimal(0)).toFixed(2),
    taxUnaffected: (row.taxUnaffected ?? new Prisma.Decimal(0)).toFixed(2),
    total: row.total.toFixed(2),
    receivedOn: dayText(row.receivedOn),
    issuedOn: dayText(row.issuedOn ?? null),
    dueOn: dayText(row.dueOn ?? null),
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt ?? null,
    registeredBy: row.registeredBy
      ? {
          id: row.registeredBy.id,
          firstName: row.registeredBy.firstName,
          lastName: row.registeredBy.lastName,
          email: row.registeredBy.email,
          displayName: `${row.registeredBy.firstName} ${row.registeredBy.lastName}`.trim(),
        }
      : null,
    lines: row.lines?.map((line) => ({
      ...line,
      quantity: line.quantity.toFixed(2),
      unitPrice: line.unitPrice.toFixed(2),
      taxAmount: (line.taxAmount ?? new Prisma.Decimal(0)).toFixed(2),
      amount: line.amount.toFixed(2),
    })),
  };
}

function periodRange(period?: string) {
  if (period !== 'THIS_MONTH' && period !== 'PREVIOUS_MONTH') return null;
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  if (period === 'THIS_MONTH') {
    return {
      from: new Date(Date.UTC(year, month, 1)),
      to: new Date(Date.UTC(year, month + 1, 0)),
    };
  }
  const prev = month === 0 ? 11 : month - 1;
  const prevYear = month === 0 ? year - 1 : year;
  return {
    from: new Date(Date.UTC(prevYear, prev, 1)),
    to: new Date(Date.UTC(prevYear, prev + 1, 0)),
  };
}

function presentObligation(row: {
  originalAmount: Prisma.Decimal;
  appliedAmount: Prisma.Decimal;
  balanceAmount: Prisma.Decimal;
  issuedOn?: Date | null;
  dueOn?: Date | null;
  payments?: Array<{ amount: Prisma.Decimal; paidOn: Date }>;
}) {
  return {
    ...row,
    originalAmount: row.originalAmount.toFixed(2),
    appliedAmount: row.appliedAmount.toFixed(2),
    balanceAmount: row.balanceAmount.toFixed(2),
    issuedOn: dayText(row.issuedOn ?? null),
    dueOn: dayText(row.dueOn ?? null),
    payments: row.payments?.map(presentPayment),
  };
}

function presentPayment(row: {
  amount: Prisma.Decimal;
  amountReceived?: Prisma.Decimal | null;
  paidOn: Date;
  paidAt?: Date | null;
  charges?: Array<{ amount: Prisma.Decimal }>;
}) {
  return {
    ...row,
    amount: row.amount.toFixed(2),
    amountReceived: (row.amountReceived ?? row.amount).toFixed(2),
    paidOn: dayText(row.paidOn),
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    charges: row.charges?.map((charge) => ({ ...charge, amount: charge.amount.toFixed(2) })),
  };
}

function parsePaidAt(value?: string | null) {
  const raw = value?.trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return {
      paidOn: new Date(`${raw}T00:00:00.000Z`),
      paidAt: new Date(`${raw}T12:00:00.000Z`),
    };
  }
  const paidAt = new Date(raw);
  if (Number.isNaN(paidAt.getTime())) return null;
  const paidOn = new Date(Date.UTC(paidAt.getUTCFullYear(), paidAt.getUTCMonth(), paidAt.getUTCDate()));
  return { paidOn, paidAt };
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return 'CL';
  if (!last || parts.length === 1) return first.slice(0, 2).toUpperCase();
  return `${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase();
}

function detectEvidenceFile(buffer: Buffer, originalName: string, mimeType: string) {
  const extension = originalName.trim().toLowerCase().split('.').pop() ?? '';
  const claimed = mimeType.trim().toLowerCase();
  if (extension === 'pdf' && buffer.subarray(0, 4).toString('utf8') === '%PDF') {
    if (claimed && claimed !== 'application/pdf' && claimed !== 'application/octet-stream') return null;
    return { extension: 'pdf', mimeType: 'application/pdf' };
  }
  if ((extension === 'jpg' || extension === 'jpeg') && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    if (claimed && claimed !== 'image/jpeg' && claimed !== 'image/jpg' && claimed !== 'application/octet-stream') return null;
    return { extension: 'jpg', mimeType: 'image/jpeg' };
  }
  if (extension === 'png' && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    if (claimed && claimed !== 'image/png' && claimed !== 'application/octet-stream') return null;
    return { extension: 'png', mimeType: 'image/png' };
  }
  return null;
}

function normalizePeriod(value?: string | null) {
  const raw = value?.trim() ?? '';
  return /^\d{4}-\d{2}$/.test(raw) ? raw : null;
}

function periodKeyOf(periodLabel?: string | null, issuedOn?: Date | null) {
  const label = periodLabel?.trim() ?? '';
  if (/^\d{4}-\d{2}$/.test(label)) return label;
  if (issuedOn) return issuedOn.toISOString().slice(0, 7);
  return label || 'sin-periodo';
}

function periodLabelText(period: string) {
  if (!/^\d{4}-\d{2}$/.test(period)) return period === 'sin-periodo' ? 'Sin periodo' : period;
  const [year, month] = period.split('-');
  const names = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const name = names[Number(month) - 1] ?? period;
  return `${name} ${year}`;
}

function sumMoney(values: Prisma.Decimal[]) {
  return values.reduce((acc, value) => acc.add(value), new Prisma.Decimal(0)).toDecimalPlaces(2);
}

function presentPeriodCard(
  period: string,
  items: Array<{
    currency: string;
    originalAmount: Prisma.Decimal;
    appliedAmount: Prisma.Decimal;
    balanceAmount: Prisma.Decimal;
    status: string;
    customerId: string;
  }>,
) {
  const active = items.filter((row) => row.status !== 'VOIDED');
  const pending = active.filter((row) => row.balanceAmount.gt(0));
  const paid = active.filter((row) => row.appliedAmount.gt(0));
  const done = active.filter((row) => row.balanceAmount.lte(0)).length;
  const currency = active[0]?.currency ?? 'PEN';
  return {
    period,
    label: periodLabelText(period),
    year: /^\d{4}-\d{2}$/.test(period) ? period.slice(0, 4) : null,
    obligationCount: items.length,
    pendingCount: pending.length,
    paidCount: paid.length,
    pendingAmount: sumMoney(pending.map((row) => row.balanceAmount)).toFixed(2),
    collectedAmount: sumMoney(active.map((row) => row.appliedAmount)).toFixed(2),
    paidRate: active.length ? Math.round((done / active.length) * 100) : 0,
    currency,
  };
}

function aggregate(rows: Array<{ currency: string; amount: Prisma.Decimal }>) {
  const map = new Map<string, Prisma.Decimal>();
  for (const row of rows) {
    map.set(row.currency, (map.get(row.currency) ?? new Prisma.Decimal(0)).add(row.amount));
  }
  return Object.fromEntries([...map.entries()].map(([currency, amount]) => [currency, amount.toFixed(2)]));
}
