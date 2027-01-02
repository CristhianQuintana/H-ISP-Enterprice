import { tx } from '../../shared/i18n/i18n.tsx'
export type FieldErrors = Record<string, string>

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const AMOUNT = /^\d+([.,]\d{1,2})?$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

export function usernameFromEmail(email: string | null | undefined): string {
  const local = email?.split('@')[0]?.trim() ?? ''
  return local
}

export function rucError(value: string, required: boolean): string | null {
  const digits = value.replace(/\D/g, '')
  if (!digits)
  return required ? tx('Ingrese el RUC de 11 dígitos.') : null
  return /^\d{11}$/.test(digits) ? null : tx('El RUC debe tener exactamente 11 dígitos.')
}

export function emailError(value: string, required = false): string | null {
  const text = value.trim()
  if (!text)
  return required ? tx('Ingrese un correo electrónico.') : null
  return EMAIL.test(text) ? null : tx('Ingrese un correo electrónico válido.')
}

export function phoneError(value: string, countryCode: string, required = false): string | null {
  const text = value.trim()
  if (!text)
  return required ? tx('Ingrese un teléfono.') : null
  if (!/^[+\d\s()-]+$/.test(text))
  return tx('El teléfono solo admite dígitos y el formato del país.')
  const digits = text.replace(/\D/g, '')
  if (countryCode === 'PE') {
    if (digits.length === 9)
  return null
    if (digits.length === 11 && digits.startsWith('51'))
  return null
    return tx('En Perú el teléfono debe tener 9 dígitos, o 11 si incluye el código 51.')
  }
  return digits.length >= 6 && digits.length <= 15 ? null : tx('El teléfono debe tener entre 6 y 15 dígitos.')
}

export function amountError(value: string, label: string): string | null {
  const text = value.trim()
  if (!text)
  return null
  if (!AMOUNT.test(text))
  return tx('{v0} debe ser un número mayor o igual a 0.', { v0: label })
  return Number(text) >= 0 ? null : tx('{v0} debe ser un número mayor o igual a 0.', { v0: label })
}

export function dueDayError(value: string, frequency: string, required = false): string | null {
  if (frequency !== 'Mensual')
  return null
  const text = value.trim()
  if (!text)
  return required ? tx('Indique el día de vencimiento.') : null
  if (!/^\d+$/.test(text))
  return tx('El día de vencimiento debe ser un entero entre 1 y 31.')
  const day = Number(text)
  return Number.isInteger(day) && day >= 1 && day <= 31 ? null : tx('El día de vencimiento debe estar entre 1 y 31.')
}

export function dateError(value: string): string | null {
  const text = value.trim()
  if (!text)
  return null
  if (!DATE.test(text))
  return tx('Ingrese una fecha válida.')
  const [yearText, monthText, dayText] = text.split('-')
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    return tx('Ingrese una fecha válida.')
  }
  return null
}

export function dateOrderError(start: string, end: string): string | null {
  if (!start || !end)
  return null
  return end < start ? tx('La fecha de activación no puede ser anterior a la fecha de contrato.') : null
}

export function textError(value: string, max: number, label: string, required = false): string | null {
  const text = value.trim()
  if (!text)
  return required ? tx('{v0} es obligatorio.', { v0: label }) : null
  if (text.length > max)
  return tx('{v0} admite hasta {v1} caracteres.', { v0: label, v1: max })
  return null
}

export function accountError(value: string): string | null {
  const digits = value.replace(/\s/g, '')
  if (!digits)
  return null
  return /^\d{6,30}$/.test(digits) ? null : tx('El número de cuenta debe tener entre 6 y 30 dígitos.')
}

export function cciError(value: string): string | null {
  const text = value.trim()
  if (!text)
  return null
  return /^\d{20}$/.test(text) ? null : tx('El CCI debe tener exactamente 20 dígitos.')
}

export function swiftError(value: string): string | null {
  const text = value.trim()
  if (!text)
  return null
  return /^[A-Za-z0-9]{8}([A-Za-z0-9]{3})?$/.test(text) ? null : tx('El SWIFT debe tener 8 u 11 caracteres alfanuméricos.')
}

export function ipError(value: string, label: string): string | null {
  const text = value.trim()
  if (!text)
  return null
  const ipv4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/
  if (ipv4.test(text))
  return null
  if (text.includes(':') && /^[0-9a-f:]+$/i.test(text) && text.length <= 45)
  return null
  return tx('{v0} no es una dirección IP válida.', { v0: label })
}

export function cidrError(value: string): string | null {
  const text = value.trim()
  if (!text)
  return null
  const [address, prefix] = text.split('/')
  if (!address || prefix === undefined || ipError(address, 'La subred'))
  return tx('Ingrese un bloque CIDR válido.')
  const bits = Number(prefix)
  const max = address.includes(':') ? 128 : 32
  return Number.isInteger(bits) && bits >= 0 && bits <= max ? null : tx('Ingrese un bloque CIDR válido.')
}

export function maskError(value: string): string | null {
  const text = value.trim()
  if (!text)
  return null
  return /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(text) ? null : tx('Ingrese una máscara de subred válida.')
}
