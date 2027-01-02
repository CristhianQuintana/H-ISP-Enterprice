import { tx } from '../../shared/i18n/i18n.tsx'
export type OperationalStatus = 'ACTIVE' | 'WARNING' | 'INACTIVE' | 'IMPLEMENTING' | string
export type NodeType = 'PRIMARY' | 'DISTRIBUTION' | 'ACCESS' | string

export interface NetworkNodeItem {
  id: string
  companyId: string
  companyName: string | null
  code: string
  name: string
  nodeType: NodeType
  nodeTypeLabel: string
  description?: string | null
  zoneLabel: string | null
  department: string | null
  province: string | null
  district: string | null
  locationReference: string | null
  placeLabel: string | null
  address: string | null
  latitude: number | null
  longitude: number | null
  hasCoordinates: boolean
  markerColor: string
  operationalStatus: OperationalStatus
  operationalStatusLabel: string
  landlordKind: string | null
  customerId: string | null
  customerName: string | null
  landlordName: string | null
  landlordDocumentType: string | null
  landlordDocumentNumber: string | null
  landlordPhone: string | null
  landlordEmail: string | null
  propertyCondition: string | null
  agreementCondition: string | null
  paymentModality: string | null
  amount: number | null
  currency: string | null
  periodicity: string | null
  coveredConcepts: string[]
  coveredService: string | null
  economicCondition: string | null
  paymentSummary: string | null
  agreementStartedOn: string | null
  agreementEndedOn: string | null
  agreementNotes: string | null
  notes?: string | null
  hasPrimaryPhoto: boolean
  primaryPhotoUrl: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
  media?: Array<{
    id: string
    kind: string
    fileName: string
    mimeType: string
    sizeBytes: number
    sortOrder: number
    url: string
    createdAt: string
  }>
}

export interface NetworkNodesResponse {
  items: NetworkNodeItem[]
  total: number
  page: number
  pageSize: number
  pageCount: number
  withCoordinates?: number
  withoutCoordinates?: number
}

export interface NetworkNodesSummary {
  total: number
  localities: number
  companies: number
  byType: { PRIMARY: number; DISTRIBUTION: number; ACCESS: number }
  byStatus: { ACTIVE: number; WARNING: number; INACTIVE: number; IMPLEMENTING: number }
  propertyFiles: number
  operative: number
}

export function statusLabel(status: OperationalStatus | null | undefined): string | null {
  if (!status)
  return null
  if (status === 'ACTIVE')
  return tx('Operativo')
  if (status === 'WARNING')
  return tx('Alerta')
  if (status === 'INACTIVE')
  return tx('Inactivo')
  if (status === 'IMPLEMENTING' || status === 'PENDING')
  return tx('En implementación')
  return status
}

export function statusTone(status: OperationalStatus | null | undefined): 'ok' | 'warn' | 'off' | 'pending' | null {
  if (!status)
  return null
  if (status === 'ACTIVE')
  return 'ok'
  if (status === 'WARNING')
  return 'warn'
  if (status === 'INACTIVE')
  return 'off'
  return 'pending'
}

export function nodeTitle(node: Pick<NetworkNodeItem, 'code' | 'name'>): string {
  return `${node.code} · ${node.name}`
}

export function feeLabel(node: Pick<NetworkNodeItem, 'economicCondition' | 'paymentSummary' | 'amount' | 'currency' | 'periodicity'>): string {
  if (node.economicCondition)
  return node.economicCondition
  if (node.paymentSummary)
  return node.paymentSummary
  if (node.amount == null)
  return '—'
  const prefix = node.currency === 'USD' ? tx('US$') : 'S/'
  const period =
    node.periodicity === 'MONTHLY'
      ? ' / mes'
      : node.periodicity === 'ANNUAL'
        ? ' / año'
        : node.periodicity === 'SEMIANNUAL'
          ? ' / semestre'
          : node.periodicity === 'ONE_TIME'
            ? tx(' (único)')
            : ''
  return `${prefix} ${node.amount.toFixed(2)}${period}`
}
