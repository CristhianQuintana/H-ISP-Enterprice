export const EXECUTIVE_PERIODS = ['today', '7d', '30d', 'month', 'previous', 'quarter', 'year', 'custom'] as const;
export type ExecutivePeriodKey = (typeof EXECUTIVE_PERIODS)[number];

const LABELS: Record<ExecutivePeriodKey, string> = {
  today: 'Hoy',
  '7d': 'Últimos 7 días',
  '30d': 'Últimos 30 días',
  month: 'Este mes',
  previous: 'Mes anterior',
  quarter: 'Trimestre actual',
  year: 'Año actual',
  custom: 'Personalizado',
};

export interface ResolvedPeriod {
  key: ExecutivePeriodKey;
  from: Date;
  to: Date;
  label: string;
}

export function resolveExecutivePeriod(input: { period?: string; from?: string; to?: string }, now = new Date()): ResolvedPeriod {
  const key = EXECUTIVE_PERIODS.includes(input.period as ExecutivePeriodKey) ? (input.period as ExecutivePeriodKey) : '30d';
  const day = limaDate(now);
  if (key === 'custom') {
    const start = parseDay(input.from);
    const end = parseDay(input.to);
    if (!start || !end) {
      throw new Error('INVALID_RANGE');
    }
    const from = limaStart(start);
    const to = limaStart(addDays(end, 1));
    if (from.getTime() >= to.getTime()) throw new Error('INVALID_RANGE');
    return { key, from, to, label: `${input.from} — ${input.to}` };
  }
  if (key === 'today') return bounded(key, day, addDays(day, 1), now);
  if (key === '7d') return bounded(key, addDays(day, -6), addDays(day, 1), now);
  if (key === '30d') return bounded(key, addDays(day, -29), addDays(day, 1), now);
  if (key === 'month') return bounded(key, { ...day, d: 1 }, addDays(day, 1), now);
  if (key === 'previous') {
    const start = { y: day.m === 1 ? day.y - 1 : day.y, m: day.m === 1 ? 12 : day.m - 1, d: 1 };
    return { key, from: limaStart(start), to: limaStart({ ...day, d: 1 }), label: LABELS[key] };
  }
  if (key === 'quarter') {
    const startMonth = Math.floor((day.m - 1) / 3) * 3 + 1;
    return bounded(key, { y: day.y, m: startMonth, d: 1 }, addDays(day, 1), now);
  }
  return bounded(key, { y: day.y, m: 1, d: 1 }, addDays(day, 1), now);
}

export function limaDayKey(value: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value);
}

function bounded(key: ExecutivePeriodKey, start: Day, endExclusive: Day, now: Date): ResolvedPeriod {
  const from = limaStart(start);
  const end = limaStart(endExclusive);
  const to = now.getTime() < end.getTime() ? now : end;
  return { key, from, to, label: LABELS[key] };
}

interface Day { y: number; m: number; d: number }

function limaDate(value: Date): Day {
  const [y, m, d] = limaDayKey(value).split('-').map(Number);
  return { y: y ?? 1970, m: m ?? 1, d: d ?? 1 };
}

function addDays(day: Day, amount: number): Day {
  const date = new Date(Date.UTC(day.y, day.m - 1, day.d + amount));
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}

function limaStart(day: Day): Date {
  return new Date(`${pad(day.y)}-${pad(day.m)}-${pad(day.d)}T00:00:00-05:00`);
}

function parseDay(value: string | undefined): Day | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() + 1 !== m || check.getUTCDate() !== d) return null;
  return { y, m, d };
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}
