export type DocumentType = 'CONTRACT' | 'ADDENDUM' | 'SERVICE_ORDER'
export type ContractStatus = 'ACTIVE' | 'DEACTIVATED' | 'TERMINATED'
export type FlowType = 'DIRECT_PURCHASE' | 'CONTRACTING' | 'TENDER'
export type AdvanceRule = 'ALL_REQUIREMENTS' | 'APPROVAL' | 'OPTIONAL'
export type BlockType =
  | 'INSTRUCTIONS'
  | 'DESCRIPTION'
  | 'PERSONNEL'
  | 'DEADLINE'
  | 'CHECKLIST'
  | 'FORM'
  | 'APPROVAL'
  | 'NOTIFICATION'
  | 'OBSERVATIONS'
  | 'FILE_UPLOAD'

export interface ContractRow {
  id: string
  companyId: string
  contractNumber: string
  registrationDate: string
  documentType: DocumentType
  documentTypeLabel: string
  serviceOrderNumber: string | null
  status: ContractStatus
  statusLabel: string
  counterpartyName: string | null
  objectDescription: string | null
  amount: string | null
  currency: string | null
  internalOwnerLabel: string | null
  effectiveStartDate: string | null
  expirationDate: string | null
  documentReferences: string | null
  internalNotes: string | null
  flowTemplateId: string | null
  flowTemplateVersionId: string | null
  files?: Array<{ id: string; originalName: string; mimeType: string; sizeBytes: number; createdAt: string }>
  company: { id: string; name: string; code: string } | null
  flowTemplate: {
    id: string
    name: string
    flowType: string
    flowTypeLabel: string
    status: string
    currentVersion: number
    versionId: string | null
    versionNumber: number | null
  } | null
  maturity: { state: 'OK' | 'EXPIRING' | 'OVERDUE' | 'UNKNOWN' | 'INACTIVE'; daysRemaining: number | null; label: string }
}

export interface ContractSummary {
  expiringThresholdDays: number
  kpis: { total: number; active: number; expiring: number; inactive: number }
  maturity: {
    activeTotal: number
    overdue: number
    expiring: number
    between46And90: number
    over90: number
    withoutExpiration: number
    attentionRequired: number
  }
  byCompany: Array<{ companyId: string; name: string; code: string; count: number }>
}

export interface FlowTemplateHit {
  id: string
  name: string
  flowType: string
  flowTypeLabel: string
  status: string
  currentVersion: number
  versionId: string | null
  versionNumber: number | null
}

export interface FlowTemplateCard {
  id: string
  name: string
  description: string | null
  flowType: string
  flowTypeLabel: string
  status: string
  currentVersion: number
  stagesCount: number
  stages?: string[]
  updatedAt: string
}

export interface FlowPerson {
  id: string
  name: string
  area?: string | null
}

export interface FlowBlock {
  id: string
  blockType: BlockType
  title: string | null
  position: number
  configuration: Record<string, unknown>
}

export interface FlowStage {
  id: string
  name: string
  description: string | null
  defaultResponsibleRole: string | null
  position: number
  advanceRule: AdvanceRule
  approvalMode: string | null
  publishedStatus: 'DRAFT' | 'PUBLISHED'
  blocks: FlowBlock[]
}

export interface FlowTemplateDetail {
  id: string
  name: string
  description: string | null
  flowType: string
  flowTypeLabel: string
  status: string
  currentVersion: number
  updatedAt: string
  editableVersion: {
    id: string
    versionNumber: number
    status: string
    stages: FlowStage[]
  }
}

export const DOCUMENT_TYPE_OPTIONS = [
  { value: 'CONTRACT', label: 'Contrato' },
  { value: 'ADDENDUM', label: 'Adenda' },
  { value: 'SERVICE_ORDER', label: 'Orden de servicio' },
] as const

export const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'ACTIVO' },
  { value: 'DEACTIVATED', label: 'DESACTIVADO' },
  { value: 'TERMINATED', label: 'BAJA' },
] as const

export const FLOW_TYPE_OPTIONS = [
  { value: 'DIRECT_PURCHASE', label: 'Compra directa' },
  { value: 'CONTRACTING', label: 'Contrataciones' },
  { value: 'TENDER', label: 'Licitaciones' },
] as const

export const RESPONSIBLE_OPTIONS = [
  'Área comercial',
  'Área técnica',
  'Ingeniería',
  'Administración',
  'Operaciones',
  'Gerencia',
  'Por asignar',
]

export const BLOCK_LIBRARY: Array<{ type: BlockType; name: string; hint: string; icon: string; group: string; tone: string }> = [
  { type: 'INSTRUCTIONS', name: 'Instrucciones', hint: 'Indicaciones para la etapa', icon: '☰', group: 'Contenido', tone: 'blue' },
  { type: 'DESCRIPTION', name: 'Descripción', hint: 'Información u objetivo', icon: 'ⓘ', group: 'Contenido', tone: 'cyan' },
  { type: 'PERSONNEL', name: 'Asignación de personal', hint: 'Participantes de la etapa', icon: '👤', group: 'Control', tone: 'violet' },
  { type: 'DEADLINE', name: 'Plazo', hint: 'Fechas y unidad de cómputo', icon: '⏱', group: 'Control', tone: 'orange' },
  { type: 'FORM', name: 'Formulario', hint: 'Preguntas y respuestas', icon: '▣', group: 'Control', tone: 'indigo' },
  { type: 'CHECKLIST', name: 'Checklist', hint: 'Verificaciones a completar', icon: '☑', group: 'Control', tone: 'green' },
  { type: 'APPROVAL', name: 'Aprobación', hint: 'Personas autorizadas', icon: '✓', group: 'Control', tone: 'purple' },
  { type: 'NOTIFICATION', name: 'Notificación', hint: 'Destinatarios al completar', icon: '✉', group: 'Control', tone: 'sky' },
  { type: 'OBSERVATIONS', name: 'Observaciones', hint: 'Apartado de notas', icon: '✎', group: 'Control', tone: 'rose' },
  { type: 'FILE_UPLOAD', name: 'Subir archivo', hint: 'Requisitos documentales', icon: '📎', group: 'Fase posterior', tone: 'slate' },
]

export const BLOCK_ORDER: BlockType[] = [
  'INSTRUCTIONS',
  'DESCRIPTION',
  'PERSONNEL',
  'FORM',
  'DEADLINE',
  'APPROVAL',
  'NOTIFICATION',
  'OBSERVATIONS',
  'FILE_UPLOAD',
  'CHECKLIST',
]

export function newId() {
  return crypto.randomUUID()
}

export function formatDate(value: string | null | undefined) {
  if (!value)
  return '—'
  const [y, m, d] = value.slice(0, 10).split('-')
  if (!y || !m || !d)
  return value
  return `${d}/${m}/${y}`
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}
