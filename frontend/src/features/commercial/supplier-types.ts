import { tx } from '../../shared/i18n/i18n.tsx'
export type SupplierStatus = 'ACTIVE' | 'INACTIVE' | 'EVALUATION' | 'BLOCKED'

export interface SupplierListItem {
  id: string
  companyId: string
  companyName: string
  code: string
  legalName: string
  tradeName: string | null
  taxId: string | null
  email: string | null
  phone: string | null
  contactName: string | null
  notes?: string | null
  status: string
  isActive: boolean
  serviceCount: number
  primaryServiceType: string | null
  servicesPreview?: Array<{ id: string; name: string; serviceType: string | null; status: string | null }>
}

export interface SupplierSummary {
  registered: number
  activeServices: number
  renewSoon: number
  deactivated: number
}

export interface SupplierListResponse {
  items: SupplierListItem[]
  total: number
  page: number
  pageSize: number
  pageCount: number
  summary: SupplierSummary
}

export interface ProviderServiceItem {
  id: string
  supplierId: string
  supplierCode: string
  supplierName: string
  companyId: string
  companyName: string
  name: string
  description: string | null
  serviceType: string | null
  capacity: string | null
  status: string | null
  billingFrequency: string | null
  serviceIdentifier: string | null
  clientLabel: string | null
  serviceAddress: string | null
  contractNumber: string | null
  amount: string | null
  currency: string | null
}

export interface ProviderServicesResponse {
  items: ProviderServiceItem[]
  total: number
  page: number
  pageSize: number
  pageCount: number
  summary: { registered: number; active: number; implementing: number; deactivated: number }
}

export interface SupplierDetail {
  id: string
  companyId: string
  companyName: string | null
  code: string
  legalName: string
  tradeName: string | null
  taxId: string | null
  personType: string | null
  countryCode: string | null
  email: string | null
  phone: string | null
  address: string | null
  contactName: string | null
  notes: string | null
  status: string
  isActive: boolean
  billingFrequency: string | null
  dueDay: number | null
  invoiceEmail: string | null
  paymentReference: string | null
  supportHours: string | null
  supportProcedure: string | null
  createdAt: string
  updatedAt: string
  createdByUserId: string | null
  updatedByUserId: string | null
  services: Array<Record<string, unknown> & { id: string; name: string }>
  contacts: Array<{
    id: string
    level: number
    name: string
    role: string | null
    phone: string | null
    email: string | null
    channel: string | null
    isPrimary: boolean
  }>
  bankAccounts: Array<{
    id: string
    bankName: string
    currency: string
    accountType: string
    accountLast4: string
    cciLast4: string | null
    holderName: string
  }>
  audit: Array<{
    id: string
    action: string
    createdAt: string
    userName: string | null
    values: unknown
  }>
}

export const DIRECTORY_COLUMNS = [
  { key: 'code', label: 'Código', locked: false },
  { key: 'provider', label: 'Proveedor', locked: true },
  { key: 'ruc', label: 'RUC', locked: false },
  { key: 'type', label: 'Tipo de servicio', locked: false },
  { key: 'services', label: 'Servicios', locked: false },
  { key: 'company', label: 'Empresa contratante', locked: false },
  { key: 'contact', label: 'Contacto principal', locked: false },
  { key: 'email', label: 'Correo', locked: false },
  { key: 'phone', label: 'Teléfono', locked: false },
  { key: 'status', label: 'Estado', locked: false },
  { key: 'actions', label: 'Acciones', locked: true },
] as const

export type DirectoryColumnKey = (typeof DIRECTORY_COLUMNS)[number]['key']

export const DEFAULT_VISIBLE_COLUMNS: DirectoryColumnKey[] = [
  'code',
  'provider',
  'ruc',
  'type',
  'services',
  'company',
  'contact',
  'status',
  'actions',
]

export function statusLabel(status: string | null | undefined): string {
  const value = (status ?? '').toUpperCase()
  if (value === 'ACTIVE' || value === 'ACTIVO')
  return tx('Activo')
  if (value === 'INACTIVE' || value === 'INACTIVO')
  return tx('Inactivo')
  if (value === 'EVALUATION' || value.includes('EVALU'))
  return tx('En evaluación')
  if (value === 'BLOCKED' || value === 'BLOQUEADO')
  return tx('Bloqueado')
  return status || tx('Sin estado')
}

export function statusTone(status: string | null | undefined): 'on' | 'off' | 'warn' {
  const label = statusLabel(status)
  if (label === 'Activo')
  return 'on'
  if (label === 'En evaluación')
  return 'warn'
  return 'off'
}

export function serviceStateClass(status: string | null | undefined): string {
  const value = (status ?? '').toLowerCase()
  if (value.includes('activ') && !value.includes('desactiv'))
  return 'active'
  if (value.includes('implement') || value.includes('suspend'))
  return 'pending'
  return 'off'
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0)
  return 'PR'
  const first = parts[0] ?? ''
  if (parts.length === 1)
  return first.slice(0, 2).toUpperCase()
  const second = parts[1] ?? ''
  return `${first[0] ?? ''}${second[0] ?? ''}`.toUpperCase()
}

export function categorizeServiceType(value: string | null | undefined): string {
  const text = (value ?? '').toLowerCase()
  if (text.includes('satelit'))
  return tx('Internet satelital')
  if (text.includes('software') || text.includes('plataforma') || text.includes('sdn') || text.includes('contenido'))
  return tx('Software')
  if (text.includes('transporte'))
  return tx('Transporte')
  if (text.includes('fibra') || text.includes('conect') || text.includes('tránsito') || text.includes('transito') || text.includes('internet'))
  return tx('Conectividad')
  return value?.trim() || tx('Otro')
}
