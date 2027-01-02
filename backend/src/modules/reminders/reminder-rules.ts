export const REMINDER_LIMITS = {
  nameMax: 120,
  descriptionMax: 240,
  messageMax: 2000,
  momentsMax: 20,
} as const;

export const DATE_SOURCES = [
  { code: 'OBLIGATION_DUE_ON', name: 'Fecha de vencimiento de la obligación de cobranza' },
  { code: 'SERVICE_BILLING_DATE', name: 'Fecha de cobro configurada en el servicio' },
  { code: 'SERVICE_VALID_UNTIL', name: 'Fecha de vencimiento del servicio o contrato' },
  { code: 'SERVICE_ACTIVATED_ON', name: 'Fecha de activación del servicio' },
  { code: 'WORK_ORDER_SCHEDULED', name: 'Fecha programada de la orden de trabajo' },
  { code: 'CONTRACT_ENDS_ON', name: 'Fecha de término del contrato' },
] as const;

export type DateSourceCode = (typeof DATE_SOURCES)[number]['code'];

const PAYMENT_VARIABLES = [
  'nombre_cliente',
  'codigo_cliente',
  'empresa',
  'monto',
  'fecha_vencimiento',
  'servicio',
  'numero_documento',
  'estado_servicio',
  'fecha_actual',
] as const;

const EVENT_VARIABLES = [
  'nombre_cliente',
  'codigo_cliente',
  'empresa',
  'fecha_evento',
  'fecha_vencimiento',
  'servicio',
  'estado_servicio',
  'fecha_actual',
] as const;

export const EVENT_CATALOG = [
  {
    code: 'RECEIPT_DUE',
    name: 'Próximo vencimiento de recibo',
    dateLabel: 'Fecha de vencimiento de la obligación del servicio',
    dateSource: 'OBLIGATION_DUE_ON',
    variables: [...PAYMENT_VARIABLES],
  },
  {
    code: 'RECEIPT_OVERDUE',
    name: 'Recibo vencido',
    dateLabel: 'Fecha de vencimiento de la obligación del servicio',
    dateSource: 'OBLIGATION_DUE_ON',
    variables: [...PAYMENT_VARIABLES],
  },
  {
    code: 'INSTALLATION_SCHEDULED',
    name: 'Instalación programada',
    dateLabel: 'Fecha programada de instalación',
    dateSource: 'WORK_ORDER_SCHEDULED',
    variables: [...EVENT_VARIABLES],
  },
  {
    code: 'MAINTENANCE_SCHEDULED',
    name: 'Mantenimiento programado',
    dateLabel: 'Fecha programada de mantenimiento',
    dateSource: 'WORK_ORDER_SCHEDULED',
    variables: [...EVENT_VARIABLES],
  },
  {
    code: 'CONTRACT_EXPIRY',
    name: 'Vencimiento de contrato',
    dateLabel: 'Fecha de término del contrato o vigencia del servicio',
    dateSource: 'CONTRACT_ENDS_ON',
    variables: [...EVENT_VARIABLES],
  },
  {
    code: 'CUSTOM',
    name: 'Personalizar evento',
    dateLabel: 'Fecha y hora registradas por el usuario',
    dateSource: null,
    variables: [...PAYMENT_VARIABLES, 'fecha_evento'],
  },
] as const;

export type EventCode = (typeof EVENT_CATALOG)[number]['code'];
export type MomentUnit = 'DAY' | 'WEEK' | 'MONTH';
export type MomentDirection = 'BEFORE' | 'AFTER' | 'SAME';
export type TemplateContext = 'BEFORE' | 'SAME' | 'AFTER' | 'ALERT';
export type RuleKind = 'ALERT' | 'REMINDER';

export interface MomentInput {
  id?: string;
  amount: number;
  unit: MomentUnit;
  direction: MomentDirection;
  templateContext?: TemplateContext;
  messageBody?: string;
}

export interface AudienceFilters {
  status?: 'ACTIVE' | 'ALL' | 'DEBT' | 'SUSPENDED';
  service?: string;
  companyId?: string | null;
  district?: string | null;
}

const VARIABLE_PATTERN = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi;

export const DEFAULT_TEMPLATES = {
  BEFORE: 'Hola {{nombre_cliente}}, te saludamos de {{empresa}}. Te recordamos que el pago de tu servicio {{servicio}} vence el {{fecha_vencimiento}}. El importe correspondiente es {{monto}}. Puedes realizar el pago por los canales habituales. Gracias por confiar en nosotros.',
  SAME: 'Hola {{nombre_cliente}}, hoy {{fecha_vencimiento}} vence el pago de tu servicio {{servicio}} por {{monto}}. Te agradeceremos realizar el pago para mantener tu servicio activo. Saludos, {{empresa}}.',
  AFTER: 'Hola {{nombre_cliente}}, registramos que el pago de tu servicio {{servicio}}, con vencimiento {{fecha_vencimiento}} e importe {{monto}}, continúa pendiente. Por favor, regulariza tu situación. {{empresa}}.',
  ALERT: 'Hola {{nombre_cliente}}, te saludamos de {{empresa}}. {{codigo_cliente}}.',
} as const;

export function eventByCode(code: string) {
  return EVENT_CATALOG.find((event) => event.code === code) ?? null;
}

export function dateSourceByCode(code: string) {
  return DATE_SOURCES.find((item) => item.code === code) ?? null;
}

export function allowedVariables(eventCode: string): string[] {
  if (eventCode === 'ALERT') {
    return ['nombre_cliente', 'codigo_cliente', 'empresa', 'servicio', 'estado_servicio', 'fecha_actual'];
  }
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

export function unresolvedVariables(template: string, values: Record<string, string>): string[] {
  return extractVariables(template).filter((name) => !values[name]?.trim());
}

export function momentError(moment: MomentInput): string | null {
  if (!Number.isInteger(moment.amount) || moment.amount < 0) {
    return 'La cantidad debe ser un número entero.';
  }
  if (moment.direction === 'SAME' && moment.amount !== 0) {
    return 'Si el envío es el mismo día, no se indica una cantidad.';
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

export function limaDateTimeLocal(value: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return `${read('year')}-${read('month')}-${read('day')}T${read('hour')}:${read('minute')}`;
}

export function formatLimaDateTime(value: Date): string {
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(value);
}

export function parseScheduledAt(value: string): Date | null {
  const trimmed = value.trim();
  const naive = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed}:00-05:00`
    : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)
      ? `${trimmed}-05:00`
      : trimmed;
  const parsed = new Date(naive);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function limaSendAt(date: Date, hour = 9): Date {
  const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  return new Date(`${key}T${String(hour).padStart(2, '0')}:00:00-05:00`);
}

export function limaSendAtClock(date: Date, clock: Date): Date {
  const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  const time = limaDateTimeLocal(clock).slice(11, 16);
  return new Date(`${key}T${time}:00-05:00`);
}

export function pastSendPolicy(scheduledAt: Date, now: Date): 'SEND' | 'SKIP' {
  return scheduledAt.getTime() + 60_000 < now.getTime() ? 'SKIP' : 'SEND';
}

export function cycleKeyFromDate(value: Date): string {
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function addCalendarMonths(value: Date, months: number): Date {
  const year = value.getUTCFullYear();
  const month = value.getUTCMonth() + months;
  const day = value.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, lastDay)));
}

export function nextCycleKey(cycleKey: string): string {
  const year = Number(cycleKey.slice(0, 4));
  const month = Number(cycleKey.slice(5, 7));
  const next = new Date(Date.UTC(year, month, 1));
  return cycleKeyFromDate(next);
}

export function normalizePhone(value: string | null | undefined): string | null {
  const digits = (value ?? '').replace(/\D/g, '');
  if (digits.length === 9 && digits.startsWith('9')) return `+51${digits}`;
  if (digits.length === 11 && digits.startsWith('51')) return `+${digits}`;
  if (digits.length >= 9 && digits.length <= 15) return `+${digits}`;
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

export function templateForContext(
  rule: { messageBody: string; templateBefore?: string | null; templateSameDay?: string | null; templateAfter?: string | null },
  context: string,
): string {
  if (context === 'SAME') return (rule.templateSameDay || rule.messageBody).trim();
  if (context === 'AFTER') return (rule.templateAfter || rule.messageBody).trim();
  if (context === 'ALERT') return rule.messageBody.trim();
  return (rule.templateBefore || rule.messageBody).trim();
}

export function contextFromDirection(direction: string): TemplateContext {
  if (direction === 'SAME') return 'SAME';
  if (direction === 'AFTER') return 'AFTER';
  return 'BEFORE';
}

export const PREVIEW_VALUES: Record<string, string> = {
  nombre_cliente: 'Dato de prueba: nombre del cliente',
  codigo_cliente: 'Dato de prueba: CLI-0000',
  empresa: 'Dato de prueba: empresa responsable',
  monto: 'Dato de prueba: S/ 0.00',
  fecha_vencimiento: 'Dato de prueba: 15/01/2027',
  fecha_evento: 'Dato de prueba: 20/01/2027',
  servicio: 'Dato de prueba: servicio',
  numero_documento: 'Dato de prueba: documento',
  estado_servicio: 'Dato de prueba: estado del servicio',
  fecha_actual: 'Dato de prueba: fecha de ejecución',
};

export function statusLabel(kind: string, status: string): string {
  if (kind === 'ALERT') {
    if (status === 'PENDING_SEND') return 'Por enviar';
    if (status === 'SENDING') return 'Procesando';
    if (status === 'SENT') return 'Enviada';
    if (status === 'PARTIAL') return 'Envío parcial';
    if (status === 'ERROR') return 'Error';
    if (status === 'CANCELLED') return 'Cancelada';
    if (status === 'DRAFT') return 'Borrador';
  }
  if (status === 'DRAFT') return 'Borrador';
  if (status === 'ACTIVE') return 'Activa';
  if (status === 'PAUSED') return 'Pausada';
  if (status === 'CONFIG_ERROR') return 'Error de configuración';
  if (status === 'ARCHIVED') return 'Archivada';
  return status;
}
