/** Fecha de vencimiento del periodo según la configuración de cobro del servicio. */
export function serviceDueOn(period: string, fallback: Date, mode?: string | null, billingDate?: Date | null) {
  if (mode !== 'CUSTOM' || !billingDate) return fallback;
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  if (!year || !month) return fallback;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dayOfMonth = Math.min(billingDate.getUTCDate(), lastDay);
  return new Date(Date.UTC(year, month - 1, dayOfMonth));
}

export function periodKeyFromDate(value: Date): string {
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}`;
}
