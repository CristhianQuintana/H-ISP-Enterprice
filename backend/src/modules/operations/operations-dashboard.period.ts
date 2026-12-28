export type DashboardPeriod = 'week' | 'month' | 'quarter';
export type TrendGranularity = 'week' | 'month' | 'year';

export interface DateRange {
  from: Date;
  to: Date;
  label: string;
}

interface Day {
  y: number;
  m: number;
  d: number;
}

export function resolveDashboardPeriod(period: string | undefined, now = new Date()): DateRange {
  const key: DashboardPeriod = period === 'week' || period === 'quarter' ? period : 'month';
  const day = limaDate(now);
  if (key === 'week') {
    const mondayOffset = (limaWeekday(now) + 6) % 7;
    const monday = addDays(day, -mondayOffset);
    return { from: limaStart(monday), to: now, label: 'Esta semana' };
  }
  if (key === 'quarter') {
    const start = addDays(day, -89);
    return { from: limaStart(start), to: now, label: 'Últimos 3 meses' };
  }
  return { from: limaStart({ ...day, d: 1 }), to: now, label: 'Este mes' };
}

export function previousEquivalent(range: DateRange): DateRange {
  const span = range.to.getTime() - range.from.getTime();
  const to = new Date(range.from.getTime());
  const from = new Date(range.from.getTime() - span);
  return { from, to, label: 'Periodo anterior' };
}

export function resolveTrendWindow(granularity: TrendGranularity, now = new Date()): DateRange {
  const day = limaDate(now);
  if (granularity === 'week') {
    const mondayOffset = (limaWeekday(now) + 6) % 7;
    const monday = addDays(day, -mondayOffset);
    const sunday = addDays(monday, 7);
    return { from: limaStart(monday), to: limaStart(sunday), label: 'Semana actual' };
  }
  if (granularity === 'month') {
    const nextMonth = day.m === 12 ? { y: day.y + 1, m: 1, d: 1 } : { y: day.y, m: day.m + 1, d: 1 };
    return { from: limaStart({ ...day, d: 1 }), to: limaStart(nextMonth), label: 'Mes actual' };
  }
  return { from: limaStart({ y: day.y, m: 1, d: 1 }), to: limaStart({ y: day.y + 1, m: 1, d: 1 }), label: 'Año actual' };
}

export function previousTrendWindow(granularity: TrendGranularity, current: DateRange): DateRange {
  if (granularity === 'week') {
    return {
      from: new Date(current.from.getTime() - 7 * 24 * 60 * 60 * 1000),
      to: current.from,
      label: 'Semana anterior',
    };
  }
  if (granularity === 'month') {
    const start = limaDate(current.from);
    const prev = start.m === 1 ? { y: start.y - 1, m: 12, d: 1 } : { y: start.y, m: start.m - 1, d: 1 };
    return { from: limaStart(prev), to: current.from, label: 'Mes anterior' };
  }
  const start = limaDate(current.from);
  return {
    from: limaStart({ y: start.y - 1, m: 1, d: 1 }),
    to: current.from,
    label: 'Año anterior',
  };
}

export function limaDayKey(value: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}

export function limaStartOfToday(now = new Date()): Date {
  return limaStart(limaDate(now));
}

export function variationPercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export function buildWeekBuckets(from: Date): Array<{ label: string; from: Date; to: Date; key: string }> {
  const labels = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const start = limaDate(from);
  return labels.map((label, index) => {
    const day = addDays(start, index);
    const next = addDays(day, 1);
    return { label, from: limaStart(day), to: limaStart(next), key: limaDayKey(limaStart(day)) };
  });
}

export function buildMonthWeekBuckets(from: Date, toExclusive: Date): Array<{ label: string; from: Date; to: Date; key: string }> {
  const buckets: Array<{ label: string; from: Date; to: Date; key: string }> = [];
  let cursor = limaDate(from);
  let week = 1;
  while (limaStart(cursor).getTime() < toExclusive.getTime()) {
    const weekStart = limaStart(cursor);
    const weekEndDay = addDays(cursor, 7);
    const weekEnd = limaStart(weekEndDay).getTime() > toExclusive.getTime() ? toExclusive : limaStart(weekEndDay);
    buckets.push({ label: `Sem. ${week}`, from: weekStart, to: weekEnd, key: `w${week}` });
    cursor = weekEndDay;
    week += 1;
    if (week > 6) break;
  }
  return buckets;
}

export function buildYearMonthBuckets(year: number): Array<{ label: string; from: Date; to: Date; key: string }> {
  const labels = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  return labels.map((label, index) => {
    const m = index + 1;
    const from = limaStart({ y: year, m, d: 1 });
    const to = m === 12 ? limaStart({ y: year + 1, m: 1, d: 1 }) : limaStart({ y: year, m: m + 1, d: 1 });
    return { label, from, to, key: `${year}-${String(m).padStart(2, '0')}` };
  });
}

function limaDate(value: Date): Day {
  const [y, m, d] = limaDayKey(value).split('-').map(Number);
  return { y: y ?? 1970, m: m ?? 1, d: d ?? 1 };
}

function limaWeekday(value: Date): number {
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', weekday: 'short' }).format(value);
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(weekday);
}

function addDays(day: Day, amount: number): Day {
  const date = new Date(Date.UTC(day.y, day.m - 1, day.d + amount));
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}

function limaStart(day: Day): Date {
  return new Date(`${pad(day.y)}-${pad(day.m)}-${pad(day.d)}T00:00:00-05:00`);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}
