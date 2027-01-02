import { tx } from '../../shared/i18n/i18n.tsx'
export const DOCUMENT_TYPES = ['Factura', 'Recibo por honorarios', 'Boleta', 'Otro'] as const
export const PAYMENT_METHODS = ['Transferencia', 'Pago en ventanilla (banco)', 'Efectivo', 'Yape', 'Plin', 'Otro'] as const

export type FieldErrors = Record<string, string>

export function onlyDigits(value: string, max: number) {
  return value.replace(/\D/g, '').slice(0, max)
}

export function onlyAmount(value: string) {
  const cleaned = value.replace(/[^\d.]/g, '')
  const [whole = '', ...rest] = cleaned.split('.')
  if (rest.length === 0)
  return whole
  return `${whole}.${rest.join('').slice(0, 2)}`
}

export function documentError(kind: 'RUC' | 'DNI' | '', number: string) {
  if (!kind)
  return tx('Selecciona una opción de la lista.')
  if (!number)
  return tx('Este campo es obligatorio.')
  if (!/^\d+$/.test(number))
  return tx('Ingresa únicamente números.')
  if (kind === 'RUC' && number.length !== 11)
  return tx('El RUC debe contener 11 dígitos.')
  if (kind === 'DNI' && number.length !== 8)
  return tx('El DNI debe contener 8 dígitos.')
  return ''
}

export function amountError(value: string) {
  const text = value.trim()
  if (!text)
  return tx('Este campo es obligatorio.')
  if (/[A-Za-z]/.test(value))
  return tx('Ingresa únicamente números.')
  if (value.trim().startsWith('-'))
  return tx('No se permiten valores negativos.')
  if (!/^\d+([.,]\d{1,2})?$/.test(text))
  return tx('Ingresa un importe válido.')
  return ''
}

export function requiredTextError(value: string) {
  if (!value.trim())
  return tx('Este campo es obligatorio.')
  return ''
}

export function dateError(value: string) {
  if (!value)
  return ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
  return tx('La fecha ingresada no es válida.')
  const [yearText, monthText, dayText] = value.split('-')
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day))
  return tx('La fecha ingresada no es válida.')
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    return tx('La fecha ingresada no es válida.')
  }
  return ''
}

export function dateOrderError(issueDate: string, dueDate: string) {
  if (!issueDate || !dueDate)
  return ''
  if (dueDate < issueDate)
  return tx('La fecha de vencimiento no puede ser anterior a la fecha de inicio.')
  return ''
}

export function documentNumberError(value: string) {
  const text = value.trim()
  if (!text)
  return ''
  if (text.length > 80)
  return tx('El texto no puede superar 80 caracteres.')
  if (!/^[A-Za-z0-9][A-Za-z0-9 \-\/_.]*$/.test(text)) {
    return tx('El número de comprobante admite letras, números, espacios, guiones y barras.')
  }
  return ''
}
