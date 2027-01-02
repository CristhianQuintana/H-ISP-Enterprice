import { tx } from '../../shared/i18n/i18n.tsx'
export type StageTone = 'active' | 'waiting' | 'complete' | 'observed' | 'rejected' | 'cancelled' | 'overdue'

export interface StagePresentation {
  rawStatus: string
  visualStatus: string
  badge: string
  label: string
  tone: StageTone
  marker: 'number' | 'check'
  isComplete: boolean
  isActive: boolean
  isWaiting: boolean
}

const ACTIVE_STATUSES = new Set(['IN_PROGRESS', 'UNDER_REVIEW'])

export function presentStageStatus(input: {
  status: string
  rawStatus?: string | null
  statusLabel?: string | null
}): StagePresentation {
  const rawStatus = (input.rawStatus || input.status || '').toUpperCase()
  const visualStatus = (input.status || rawStatus).toUpperCase()
  const overdue = visualStatus === 'OVERDUE'

  if (rawStatus === 'COMPLETED') {
    return {
      rawStatus,
      visualStatus,
      badge: 'COMPLETADA',
      label: input.statusLabel || tx('Completada'),
      tone: 'complete',
      marker: 'check',
      isComplete: true,
      isActive: false,
      isWaiting: false,
    }
  }

  if (rawStatus === 'CANCELLED') {
    return {
      rawStatus,
      visualStatus,
      badge: 'CANCELADA',
      label: input.statusLabel || tx('Cancelada'),
      tone: 'cancelled',
      marker: 'number',
      isComplete: false,
      isActive: false,
      isWaiting: false,
    }
  }

  if (rawStatus === 'OBSERVED') {
    return {
      rawStatus,
      visualStatus,
      badge: overdue ? 'VENCIDA' : 'OBSERVADA',
      label: input.statusLabel || (overdue ? tx('Vencida') : tx('Observada')),
      tone: overdue ? 'overdue' : 'observed',
      marker: 'number',
      isComplete: false,
      isActive: true,
      isWaiting: false,
    }
  }

  if (rawStatus === 'REJECTED') {
    return {
      rawStatus,
      visualStatus,
      badge: 'RECHAZADA',
      label: input.statusLabel || tx('Rechazada'),
      tone: 'rejected',
      marker: 'number',
      isComplete: false,
      isActive: false,
      isWaiting: false,
    }
  }

  if (ACTIVE_STATUSES.has(rawStatus) || overdue) {
    const review = rawStatus === 'UNDER_REVIEW'
    return {
      rawStatus,
      visualStatus,
      badge: overdue ? 'VENCIDA' : review ? tx('EN REVISIÓN') : tx('EN CURSO'),
      label: input.statusLabel || (overdue ? tx('Vencida') : review ? tx('En revisión') : tx('En curso')),
      tone: overdue ? 'overdue' : 'active',
      marker: 'number',
      isComplete: false,
      isActive: true,
      isWaiting: false,
    }
  }

  return {
    rawStatus,
    visualStatus,
    badge: rawStatus === 'BLOCKED' ? 'BLOQUEADA' : 'PENDIENTE',
    label: input.statusLabel || (rawStatus === 'BLOCKED' ? tx('Bloqueada') : tx('Pendiente')),
    tone: 'waiting',
    marker: 'number',
    isComplete: false,
    isActive: false,
    isWaiting: true,
  }
}

export function officialProgressPercent(summary: { completed: number; total: number; percent: number }) {
  if (summary.total <= 0)
  return 0
  if (Number.isFinite(summary.percent))
  return Math.max(0, Math.min(100, summary.percent))
  return Math.round((summary.completed / summary.total) * 100)
}

export function assignedOwner(owner: string | null | undefined) {
  const value = (owner || '').trim()
  if (!value || value === 'Por asignar')
  return null
  return value
}

export function stageCardDescription(description: string | null | undefined) {
  const value = (description || '').trim()
  return value || tx('Sin descripción registrada')
}

export function stageBannerDescription(description: string | null | undefined) {
  const value = (description || '').trim()
  return value || tx('Sin descripción configurada para esta etapa.')
}

export function stageCardFoot(input: {
  presentation: StagePresentation
  owner: string | null | undefined
  lockReason?: string | null
}) {
  if (input.presentation.isComplete)
  return { text: tx('Etapa completada'), tone: 'complete' as const }
  if (input.presentation.rawStatus === 'CANCELLED')
  return { text: tx('Etapa cancelada'), tone: 'muted' as const }
  if (input.presentation.isWaiting)
  return { text: tx('A la espera de habilitación'), tone: 'muted' as const }
  if (assignedOwner(input.owner))
  return { text: tx('Responsable asignado'), tone: input.presentation.isActive ? 'active' as const : 'muted' as const }
  if (input.lockReason)
  return { text: input.lockReason, tone: 'muted' as const }
  return { text: tx('Sin responsable asignado'), tone: 'muted' as const }
}

export function formatStageDate(value: string | null | undefined, emptyLabel: string) {
  if (!value)
  return emptyLabel
  const [year, month, day] = value.slice(0, 10).split('-')
  if (!year || !month || !day)
  return emptyLabel
  return `${day}/${month}/${year}`
}

export function formatStageDuration(deadline: { duration: number | null; unitLabel: string } | null | undefined) {
  if (!deadline?.duration)
  return tx('Sin duración configurada')
  return `${deadline.duration} ${deadline.unitLabel.toLowerCase()}`
}

export function padStageNumber(value: number) {
  return String(Math.max(0, value)).padStart(2, '0')
}
