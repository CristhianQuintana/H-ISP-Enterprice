import { tx } from '../../shared/i18n/i18n.tsx'
export type ValidityUnit = 'MONTHS' | 'DAYS'

const DAY_MS = 24 * 60 * 60 * 1000

export function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
  return null
  const date = new Date(tx('{v0}T00:00:00.000Z', { v0: value }))
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
}

export function addContractValidity(start: string, amount: number, unit: ValidityUnit): string | null {
  const date = parseDay(start)
  if (!date || !Number.isInteger(amount) || amount <= 0)
  return null
  if (unit === 'DAYS') {
    return formatDay(new Date(date.getTime() + amount * DAY_MS))
  }
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth()
  const day = date.getUTCDate()
  const targetMonth = month + amount
  const targetYear = year + Math.floor(targetMonth / 12)
  const normalizedMonth = ((targetMonth % 12) + 12) % 12
  const clampedDay = Math.min(day, daysInMonth(targetYear, normalizedMonth))
  return formatDay(new Date(Date.UTC(targetYear, normalizedMonth, clampedDay)))
}

export function capacityNumberError(value: string): string | null {
  const text = value.trim()
  if (!text)
  return tx('Indique la capacidad o ancho de banda.')
  if (!/^\d+(\.\d+)?$/.test(text) || Number(text) <= 0)
  return tx('La capacidad debe ser un número positivo.')
  return null
}
