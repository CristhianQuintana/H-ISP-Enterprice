export const RECEIPT_TRIGGER = 'PAID';
export const RECEIPT_FORMATS = ['PDF', 'PNG'] as const;
export type ReceiptFormat = (typeof RECEIPT_FORMATS)[number];

export const DEFAULT_AUTOMATION_NAME = 'Envío de recibos';
export const DEFAULT_AUTOMATION_DESCRIPTION =
  'Envía automáticamente el recibo al cliente cuando su pago cambia al estado Pagado.';
export const DEFAULT_MESSAGE_TEMPLATE = `Hola {{nombre_cliente}}, te confirmamos que tu pago del periodo {{periodo}} fue registrado correctamente.

Adjuntamos tu recibo N.º {{numero_recibo}} por {{monto}}.

Gracias por confiar en {{empresa}}.`;

export const RECEIPT_VARIABLES = [
  { token: 'nombre_cliente', label: 'Nombre del cliente' },
  { token: 'codigo_cliente', label: 'Código del cliente' },
  { token: 'dni_cliente', label: 'DNI del cliente' },
  { token: 'periodo', label: 'Periodo facturado' },
  { token: 'numero_recibo', label: 'Número de recibo' },
  { token: 'fecha_pago', label: 'Fecha de pago' },
  { token: 'monto', label: 'Importe pagado' },
  { token: 'plan', label: 'Plan contratado' },
  { token: 'empresa', label: 'Empresa' },
] as const;

export type ReceiptVariableToken = (typeof RECEIPT_VARIABLES)[number]['token'];

const TOKEN_PATTERN = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi;
const ALLOWED = new Set<string>(RECEIPT_VARIABLES.map((item) => item.token));

export function extractTokens(template: string): string[] {
  const found = new Set<string>();
  for (const match of template.matchAll(TOKEN_PATTERN)) {
    if (match[1]) found.add(match[1]);
  }
  return [...found];
}

export function unknownTokens(template: string): string[] {
  return extractTokens(template).filter((token) => !ALLOWED.has(token));
}

export function normalizeTemplateValue(value: string): string {
  return [...value].filter((char) => {
    const code = char.charCodeAt(0);
    return code >= 32 && code !== 127;
  }).join('').replace(/\s+/g, ' ').trim();
}

export function renderReceiptMessage(template: string, values: Record<string, string>): string {
  return template.replace(TOKEN_PATTERN, (_full, token: string) => values[token] ?? '');
}

export function unresolvedReceiptTokens(template: string, values: Record<string, string>): string[] {
  return extractTokens(template).filter((token) => !normalizeTemplateValue(values[token] ?? ''));
}

export function receiptIdempotencyKey(obligationId: string): string {
  return `${obligationId}:${RECEIPT_TRIGGER}`;
}

export function isReceiptFormat(value: string): value is ReceiptFormat {
  return (RECEIPT_FORMATS as readonly string[]).includes(value);
}

export function normalizePeriodKey(value?: string | null): string | null {
  const raw = value?.trim() ?? '';
  return /^\d{4}-\d{2}$/.test(raw) ? raw : null;
}

export function periodKeyOf(periodLabel?: string | null, issuedOn?: Date | null): string {
  const label = periodLabel?.trim() ?? '';
  if (/^\d{4}-\d{2}$/.test(label)) return label;
  if (issuedOn) return issuedOn.toISOString().slice(0, 7);
  return label || 'sin-periodo';
}

export function limaToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function periodCloseDate(period: string, dueDates: Array<Date | null | undefined>): string | null {
  const dates = dueDates
    .filter((value): value is Date => value instanceof Date && !Number.isNaN(value.getTime()))
    .map((value) => value.toISOString().slice(0, 10))
    .sort();
  if (dates.length > 0) return dates[dates.length - 1] ?? null;
  if (!/^\d{4}-\d{2}$/.test(period)) return null;
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${period}-${String(lastDay).padStart(2, '0')}`;
}

export function collectionPeriodAccess(input: {
  period: string;
  obligationCount: number;
  pendingCount: number;
  dueDates: Array<Date | null | undefined>;
  today?: string;
}): { canConfigure: boolean; status: 'OPEN' | 'CLOSED' | 'EXPIRED' | 'MISSING'; closesOn: string | null; reason: string | null } {
  if (input.obligationCount === 0) {
    return { canConfigure: false, status: 'MISSING', closesOn: null, reason: 'El periodo no existe en esta empresa.' };
  }
  const closesOn = periodCloseDate(input.period, input.dueDates);
  const today = input.today ?? limaToday();
  if (closesOn && closesOn < today) {
    return { canConfigure: false, status: 'EXPIRED', closesOn, reason: 'El periodo ya venció. No se pueden crear ni modificar envíos.' };
  }
  if (input.pendingCount === 0) {
    return { canConfigure: false, status: 'CLOSED', closesOn, reason: 'El periodo ya está cerrado. No se pueden crear ni modificar envíos.' };
  }
  return { canConfigure: true, status: 'OPEN', closesOn, reason: null };
}
