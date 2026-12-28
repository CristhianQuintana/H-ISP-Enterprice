export type ValidityUnit = 'MONTHS' | 'DAYS';

const DAY_MS = 24 * 60 * 60 * 1000;

export function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function addContractValidity(start: string, amount: number, unit: ValidityUnit): string | null {
  const date = parseDay(start);
  if (!date || !Number.isInteger(amount) || amount <= 0) return null;
  if (unit === 'DAYS') {
    return formatDay(new Date(date.getTime() + amount * DAY_MS));
  }
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const targetMonth = month + amount;
  const targetYear = year + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;
  const clampedDay = Math.min(day, daysInMonth(targetYear, normalizedMonth));
  return formatDay(new Date(Date.UTC(targetYear, normalizedMonth, clampedDay)));
}

export function validityError(input: {
  contractDate?: string | null;
  validityAmount?: number | null;
  validityUnit?: string | null;
  validUntil?: string | null;
  validUntilManual?: boolean | null;
  openEndedValidity?: boolean | null;
}): string | null {
  const start = input.contractDate?.trim() || '';
  const amount = input.validityAmount;
  const unit = input.validityUnit?.trim() || '';
  const until = input.validUntil?.trim() || '';
  if (input.openEndedValidity) {
    if (until) return 'La vigencia sin vencimiento no admite fecha de vencimiento.';
    return null;
  }
  if (amount != null) {
    if (!Number.isInteger(amount) || amount <= 0) return 'La duración contractual debe ser un entero mayor que cero.';
    if (unit !== 'MONTHS' && unit !== 'DAYS') return 'Indique si la vigencia es en meses o en días.';
  }
  if (until && !parseDay(until)) return 'La fecha de vencimiento no es válida.';
  if (start && until && until < start) return 'La fecha de vencimiento no puede ser anterior al inicio.';
  if (!input.validUntilManual && start && amount && (unit === 'MONTHS' || unit === 'DAYS')) {
    const expected = addContractValidity(start, amount, unit);
    if (expected && until && until !== expected) {
      return 'La fecha de vencimiento no coincide con la vigencia calculada.';
    }
  }
  return null;
}

export function capacityError(capacity?: string | null, unit?: string | null): string | null {
  const value = capacity?.trim() ?? '';
  const normalized = unit?.trim() ?? '';
  if (!value && (!normalized || normalized === 'No aplica')) return null;
  if (!value) return 'Indique la capacidad o ancho de banda.';
  if (!/^\d+(\.\d+)?$/.test(value) || Number(value) <= 0) return 'La capacidad debe ser un número positivo.';
  if (!normalized) return 'Indique la unidad de capacidad.';
  if (!['Kbps', 'Mbps', 'Gbps', 'Canales', 'Dispositivos', 'Líneas', 'Minutos', 'No aplica'].includes(normalized)) {
    return 'La unidad de capacidad no es válida para el catálogo.';
  }
  return null;
}
