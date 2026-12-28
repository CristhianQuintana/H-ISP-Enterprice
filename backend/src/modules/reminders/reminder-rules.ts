export const REMINDER_LIMITS = {
  nameMax: 120,
  descriptionMax: 240,
  messageMax: 2000,
  momentsMax: 20,
} as const;

export const EVENT_CATALOG = [
  {
    code: 'RECEIPT_DUE',
    name: 'Próximo vencimiento de recibo',
    dateLabel: 'Fecha de vencimiento del recibo',
    variables: ['nombre_cliente', 'codigo_cliente', 'monto', 'fecha_vencimiento', 'servicio'],
  },
  {
    code: 'RECEIPT_OVERDUE',
    name: 'Recibo vencido',
    dateLabel: 'Fecha de vencimiento del recibo',
    variables: ['nombre_cliente', 'codigo_cliente', 'monto', 'fecha_vencimiento', 'servicio'],
  },
  {
    code: 'INSTALLATION_SCHEDULED',
    name: 'Instalación programada',
    dateLabel: 'Fecha programada de instalación',
    variables: ['nombre_cliente', 'codigo_cliente', 'fecha_evento', 'servicio'],
  },
  {
    code: 'MAINTENANCE_SCHEDULED',
    name: 'Mantenimiento programado',
    dateLabel: 'Fecha programada de mantenimiento',
    variables: ['nombre_cliente', 'codigo_cliente', 'fecha_evento', 'servicio'],
  },
  {
    code: 'CONTRACT_EXPIRY',
    name: 'Vencimiento de contrato',
    dateLabel: 'Fecha de término del contrato o vigencia del servicio',
    variables: ['nombre_cliente', 'codigo_cliente', 'fecha_vencimiento', 'servicio'],
  },
] as const;

export type EventCode = (typeof EVENT_CATALOG)[number]['code'];
export type MomentUnit = 'DAY' | 'WEEK' | 'MONTH';
export type MomentDirection = 'BEFORE' | 'AFTER' | 'SAME';

export interface MomentInput {
  amount: number;
  unit: MomentUnit;
  direction: MomentDirection;
}

export interface AudienceFilters {
  status?: 'ACTIVE' | 'ALL' | 'DEBT' | 'SUSPENDED';
  service?: 'ALL' | 'INTERNET' | 'IPTV' | 'INTERNET_IPTV';
  companyId?: string | null;
  district?: string | null;
}

const VARIABLE_PATTERN = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi;

export function eventByCode(code: string) {
  return EVENT_CATALOG.find((event) => event.code === code) ?? null;
}

export function allowedVariables(eventCode: string): string[] {
  return [...(eventByCode(eventCode)?.variables ?? [])];
}

export function extractVariables(message: string): string[] {
  const found = new Set<string>();
  for (const match of message.matchAll(VARIABLE_PATTERN)) {
    if (match[1]) found.add(match[1]);
  }
  return [...found];
}

export function messageVariableError(eventCode: string, message: string): string | null {
  const allowed = new Set(allowedVariables(eventCode));
  const unknown = extractVariables(message).filter((name) => !allowed.has(name));
  if (unknown.length === 0) return null;
  return `La variable {{${unknown[0]}}} no está disponible para el evento seleccionado.`;
}

export function momentError(moment: MomentInput): string | null {
  if (!Number.isInteger(moment.amount) || moment.amount < 0) {
    return 'La cantidad debe ser un número entero no negativo.';
  }
  if (moment.direction === 'SAME' && moment.amount !== 0) {
    return 'Si el envío es el mismo día, la cantidad debe ser cero.';
  }
  if (moment.direction !== 'SAME' && moment.amount < 1) {
    return 'Si el envío es antes o después del evento, la cantidad debe ser mayor que cero.';
  }
  return null;
}

export function sequenceError(moments: MomentInput[]): string | null {
  if (moments.length === 0) return 'Agregue al menos un momento de envío.';
  if (moments.length > REMINDER_LIMITS.momentsMax) {
    return `Puede configurar hasta ${REMINDER_LIMITS.momentsMax} momentos de envío.`;
  }
  const seen = new Set<string>();
  for (const [index, moment] of moments.entries()) {
    const issue = momentError(moment);
    if (issue) return `Momento ${String(index + 1).padStart(2, '0')}: ${issue}`;
    const key = `${moment.amount}|${moment.unit}|${moment.direction}`;
    if (seen.has(key)) return `Momento ${String(index + 1).padStart(2, '0')}: el momento está duplicado.`;
    seen.add(key);
  }
  return null;
}

export function addCalendarOffset(eventDate: Date, moment: MomentInput): Date {
  const year = eventDate.getUTCFullYear();
  const month = eventDate.getUTCMonth();
  const day = eventDate.getUTCDate();
  const next = new Date(Date.UTC(year, month, day));
  if (moment.direction === 'SAME') return next;
  const sign = moment.direction === 'BEFORE' ? -1 : 1;
  if (moment.unit === 'MONTH') {
    next.setUTCMonth(next.getUTCMonth() + sign * moment.amount);
    return next;
  }
  const days = moment.unit === 'WEEK' ? moment.amount * 7 : moment.amount;
  next.setUTCDate(next.getUTCDate() + sign * days);
  return next;
}

export function limaDateKey(value: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value);
}

export function limaDayStart(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00-05:00`);
}

export function limaSendAt(date: Date, hour = 9): Date {
  const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  return new Date(`${key}T${String(hour).padStart(2, '0')}:00:00-05:00`);
}

export function pastSendPolicy(scheduledAt: Date, now: Date): 'SEND' | 'SKIP' {
  return scheduledAt.getTime() + 60_000 < now.getTime() ? 'SKIP' : 'SEND';
}

export function normalizePhone(value: string | null | undefined): string | null {
  const digits = (value ?? '').replace(/\D/g, '');
  if (digits.length === 9 && digits.startsWith('9')) return `51${digits}`;
  if (digits.length === 11 && digits.startsWith('51')) return digits;
  if (digits.length >= 9 && digits.length <= 15) return digits;
  return null;
}

export function maskPhone(value: string | null | undefined): string | null {
  const digits = (value ?? '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length <= 4) return '••••';
  return `${digits.slice(0, Math.min(3, digits.length - 4))}•• ••• ••${digits.slice(-2)}`;
}

export function formatMomentSummary(moments: Array<{ amount: number; unit: string; direction: string }>): string {
  if (moments.length === 0) return 'Sin momentos';
  const labels = moments.map((moment) => {
    if (moment.direction === 'SAME') return 'el mismo día';
    const unit = moment.unit === 'WEEK' ? (moment.amount === 1 ? 'semana' : 'semanas') : moment.unit === 'MONTH' ? (moment.amount === 1 ? 'mes' : 'meses') : moment.amount === 1 ? 'día' : 'días';
    const when = moment.direction === 'BEFORE' ? 'antes' : 'después';
    return `${moment.amount} ${unit} ${when}`;
  });
  if (labels.length === 1) return labels[0] ?? '';
  return `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`;
}

export function recipientSummary(mode: string, audienceType: string | null, filters: AudienceFilters, selectedCount: number): string {
  if (mode === 'MANUAL') {
    return selectedCount === 1 ? '1 cliente seleccionado' : `${selectedCount} clientes seleccionados`;
  }
  const type = audienceType === 'DOMESTIC' ? 'Clientes domésticos' : audienceType === 'CORPORATE' ? 'Clientes corporativos' : 'Todos los clientes';
  if (filters.status === 'ACTIVE') return `${type} activos`;
  if (filters.status === 'DEBT') return 'Clientes con deuda';
  if (filters.status === 'SUSPENDED') return 'Clientes con servicio suspendido';
  return type;
}

export function renderMessage(template: string, values: Record<string, string>): string {
  return template.replace(VARIABLE_PATTERN, (_full, name: string) => values[name] ?? '');
}

export const PREVIEW_VALUES: Record<string, string> = {
  nombre_cliente: 'Cliente de demostración',
  codigo_cliente: 'CLI-DEMO',
  monto: 'S/ 89.90',
  fecha_vencimiento: '15/01/2027',
  fecha_evento: '20/01/2027',
  servicio: 'Internet 100 Mbps',
};
