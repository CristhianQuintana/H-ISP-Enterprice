import { Prisma } from '@prisma/client';

export const DOCUMENT_TYPES = ['INTERNAL_RECEIPT', 'COMMERCIAL_INVOICE', 'ELECTRONIC_INVOICE', 'SALES_RECEIPT'] as const;
export type DocumentTypeCode = (typeof DOCUMENT_TYPES)[number];
export const TAX_AFFECTATIONS = ['GRAVADO', 'EXONERADO', 'INAFECTO'] as const;
export type TaxAffectation = (typeof TAX_AFFECTATIONS)[number];
const IGV_RATE = new Prisma.Decimal('0.18');

export const PAYMENT_METHODS = ['CASH', 'TRANSFER', 'DEPOSIT', 'YAPE', 'PLIN', 'CARD', 'OTHER'] as const;
export const PAYMENT_METHOD_LABELS: Record<(typeof PAYMENT_METHODS)[number], string> = {
  CASH: 'Efectivo',
  TRANSFER: 'Transferencia bancaria',
  DEPOSIT: 'Depósito',
  YAPE: 'Yape',
  PLIN: 'Plin',
  CARD: 'Tarjeta',
  OTHER: 'Otro',
};
export const COLLECTION_EVIDENCE_LIMIT = 10 * 1024 * 1024;
export const APPLICATION_KINDS = ['PAYMENT', 'DETRACTION', 'RENT_RECORD'] as const;

export const INTERNAL_RECEIPT_DISCLAIMER =
  'Recibo interno. Documento no válido para efectos tributarios.';
export const COMMERCIAL_INVOICE_DISCLAIMER =
  'Invoice comercial. Documento no válido para efectos tributarios. Los precios no incluyen IGV.';

export function documentTypeError(value: string): string | null {
  if (!DOCUMENT_TYPES.includes(value as DocumentTypeCode)) return 'Tipo documental no autorizado.';
  return null;
}

export function moneyTextError(value: string | null | undefined, label: string): string | null {
  if (!value?.trim()) return `${label} es obligatorio.`;
  if (!/^\d+(\.\d{1,2})?$/.test(normalizeMoneyText(value))) return `${label} debe tener hasta dos decimales.`;
  return null;
}

export function normalizeMoneyText(value: string | null | undefined): string {
  return (value ?? '').trim().replace(',', '.');
}

export function positiveMoneyTextError(value: string | null | undefined, label: string): string | null {
  const issue = moneyTextError(value, label);
  if (issue) return issue;
  if (new Prisma.Decimal(normalizeMoneyText(value)).lte(0)) return `${label} debe ser mayor que cero.`;
  return null;
}

export function currencyError(value: string | null | undefined): string | null {
  if (value !== 'PEN' && value !== 'USD') return 'Solo se admiten PEN o USD.';
  return null;
}

export function lineAmount(quantity: string, unitPrice: string): Prisma.Decimal {
  return new Prisma.Decimal(normalizeMoneyText(quantity)).mul(new Prisma.Decimal(normalizeMoneyText(unitPrice))).toDecimalPlaces(2);
}

export function sumAmounts(values: Prisma.Decimal[]): Prisma.Decimal {
  return values.reduce((acc, value) => acc.add(value), new Prisma.Decimal(0)).toDecimalPlaces(2);
}

export function normalizeTaxAffectation(value?: string | null): TaxAffectation {
  const code = (value ?? 'GRAVADO').trim().toUpperCase();
  if (code === 'EXONERADO' || code === 'INAFECTO') return code;
  return 'GRAVADO';
}

/** Valor unitario sin IGV; IGV 18% solo para gravado. */
export function computeLineTax(quantity: string, unitPrice: string, affectation?: string | null) {
  const base = lineAmount(quantity, unitPrice);
  const kind = normalizeTaxAffectation(affectation);
  const tax = kind === 'GRAVADO' ? base.mul(IGV_RATE).toDecimalPlaces(2) : new Prisma.Decimal(0);
  return { base, tax, amount: base.add(tax).toDecimalPlaces(2), kind };
}

export function computeTaxTotals(lines: Array<{ base: Prisma.Decimal; tax: Prisma.Decimal; kind: TaxAffectation }>) {
  let gravadas = new Prisma.Decimal(0);
  let exoneradas = new Prisma.Decimal(0);
  let inafectas = new Prisma.Decimal(0);
  let igv = new Prisma.Decimal(0);
  for (const line of lines) {
    if (line.kind === 'GRAVADO') gravadas = gravadas.add(line.base);
    else if (line.kind === 'EXONERADO') exoneradas = exoneradas.add(line.base);
    else inafectas = inafectas.add(line.base);
    igv = igv.add(line.tax);
  }
  const subtotal = gravadas.add(exoneradas).add(inafectas).toDecimalPlaces(2);
  return {
    gravadas: gravadas.toDecimalPlaces(2),
    exoneradas: exoneradas.toDecimalPlaces(2),
    inafectas: inafectas.toDecimalPlaces(2),
    igv: igv.toDecimalPlaces(2),
    subtotal,
    total: subtotal.add(igv).toDecimalPlaces(2),
  };
}

export function obligationStatus(original: Prisma.Decimal, applied: Prisma.Decimal): 'PENDING' | 'PARTIAL' | 'PAID' {
  const balance = original.sub(applied);
  if (balance.lte(0)) return 'PAID';
  if (applied.gt(0)) return 'PARTIAL';
  return 'PENDING';
}

export function balanceOf(original: Prisma.Decimal, applied: Prisma.Decimal): Prisma.Decimal {
  const balance = original.sub(applied).toDecimalPlaces(2);
  return balance.lt(0) ? new Prisma.Decimal(0) : balance;
}

export function formatCorrelative(series: string, number: number, padding: number): string {
  return `${series}-${String(number).padStart(Math.max(1, padding), '0')}`;
}

export function paymentExceedsBalance(balance: Prisma.Decimal, amount: Prisma.Decimal): boolean {
  return amount.gt(balance);
}

/** Emisión electrónica productiva bloqueada hasta validación del proveedor. */
export function electronicIssuanceBlocked(): { blocked: true; reason: string } {
  return {
    blocked: true,
    reason:
      'La emisión electrónica productiva permanece deshabilitada hasta confirmar soporte del documento tributario requerido y superar pruebas con el proveedor.',
  };
}

export const ISSUED_INTERNAL_STATUSES = ['DRAFT', 'PENDING_COMPLETE', 'PENDING_ATTACHMENT', 'COMPLETE', 'OBSERVED', 'ANNULLED'] as const;
export const ISSUED_DOCUMENT_TYPES = ['SALES_RECEIPT', 'COMMERCIAL_INVOICE'] as const;
export const BILLING_ATTACHMENT_LIMIT = 10 * 1024 * 1024;

export function convertUsdToPen(amount: Prisma.Decimal, rate: Prisma.Decimal): Prisma.Decimal {
  return amount.mul(rate).toDecimalPlaces(2);
}

export function exchangeRateError(value: string | null | undefined): string | null {
  if (!value?.trim()) return 'Ingresa el tipo de cambio USD a PEN.';
  if (!/^\d+(\.\d{1,6})?$/.test(normalizeMoneyText(value))) return 'El tipo de cambio debe ser numérico.';
  if (new Prisma.Decimal(normalizeMoneyText(value)).lte(0)) return 'El tipo de cambio debe ser mayor que cero.';
  return null;
}
