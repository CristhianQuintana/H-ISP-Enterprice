import { describe, expect, it } from 'vitest'
import {
  assignedOwner,
  formatStageDate,
  formatStageDuration,
  officialProgressPercent,
  presentStageStatus,
  stageBannerDescription,
  stageCardDescription,
  stageCardFoot,
} from '../../src/features/contracts/expediente-status.ts'

describe('expediente stage presentation', () => {
  it('maps backend statuses without inferring completion from list position', () => {
    expect(presentStageStatus({ status: 'IN_PROGRESS', rawStatus: 'IN_PROGRESS' }).badge).toBe('EN CURSO')
    expect(presentStageStatus({ status: 'PENDING', rawStatus: 'PENDING' }).badge).toBe('PENDIENTE')
    expect(presentStageStatus({ status: 'COMPLETED', rawStatus: 'COMPLETED' }).marker).toBe('check')
    expect(presentStageStatus({ status: 'OVERDUE', rawStatus: 'IN_PROGRESS', statusLabel: 'Vencida' }).badge).toBe('VENCIDA')
    expect(presentStageStatus({ status: 'OBSERVED', rawStatus: 'OBSERVED' }).badge).toBe('OBSERVADA')
    expect(presentStageStatus({ status: 'CANCELLED', rawStatus: 'CANCELLED' }).badge).toBe('CANCELADA')
    expect(presentStageStatus({ status: 'BLOCKED', rawStatus: 'BLOCKED' }).badge).toBe('BLOQUEADA')
    expect(presentStageStatus({ status: 'UNDER_REVIEW', rawStatus: 'UNDER_REVIEW' }).badge).toBe('EN REVISIÓN')
  })

  it('keeps official progress independent from the selected stage', () => {
    expect(officialProgressPercent({ completed: 0, total: 2, percent: 0 })).toBe(0)
    expect(officialProgressPercent({ completed: 1, total: 2, percent: 50 })).toBe(50)
    expect(officialProgressPercent({ completed: 2, total: 2, percent: 100 })).toBe(100)
    expect(officialProgressPercent({ completed: 0, total: 0, percent: 0 })).toBe(0)
  })

  it('uses neutral labels when metadata is missing', () => {
    expect(assignedOwner('Por asignar')).toBeNull()
    expect(assignedOwner('')).toBeNull()
    expect(assignedOwner('Ana Pérez')).toBe('Ana Pérez')
    expect(stageCardDescription(null)).toBe('Sin descripción registrada')
    expect(stageBannerDescription('')).toBe('Sin descripción configurada para esta etapa.')
    expect(formatStageDate(null, 'No registrada')).toBe('No registrada')
    expect(formatStageDate('2026-12-28T00:00:00.000Z', 'No registrada')).toBe('28/12/2026')
    expect(formatStageDuration(null)).toBe('Sin duración configurada')
    expect(formatStageDuration({ duration: 5, unitLabel: 'Días hábiles' })).toBe('5 días hábiles')
  })

  it('describes waiting and completed cards from real status', () => {
    const pending = presentStageStatus({ status: 'PENDING', rawStatus: 'PENDING' })
    const completed = presentStageStatus({ status: 'COMPLETED', rawStatus: 'COMPLETED' })
    expect(stageCardFoot({ presentation: pending, owner: 'Ana Pérez' }).text).toBe('A la espera de habilitación')
    expect(stageCardFoot({ presentation: completed, owner: 'Ana Pérez' }).text).toBe('Etapa completada')
  })
})
