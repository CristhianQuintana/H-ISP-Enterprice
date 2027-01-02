import { CalendarClockIcon, CalendarIcon, DurationIcon, PersonIcon } from './expediente-icons.tsx'
import { tx } from '../../shared/i18n/i18n.tsx'
import {
  assignedOwner,
  formatStageDate,
  formatStageDuration,
  padStageNumber,
  presentStageStatus,
  stageBannerDescription,
} from './expediente-status.ts'

export interface StageDeadlineView {
  startDate: string | null
  endDate: string | null
  duration: number | null
  unit: string
  unitLabel: string
}

export interface CurrentStageView {
  id: string
  sequence: number
  total: number
  name: string
  description: string | null
  owner: string
  status: string
  rawStatus?: string
  statusLabel: string
  startedAt: string | null
  dueAt: string | null
  deadline: StageDeadlineView | null
}

interface CurrentStageSummaryProps {
  stage: CurrentStageView | null
  currentStageId: string | null
  loading?: boolean
  error?: string | null
  onRetry?: () => void
}

export function CurrentStageSummary({
  stage,
  currentStageId,
  loading = false,
  error = null,
  onRetry,
}: CurrentStageSummaryProps) {
  if (loading)
  return <CurrentStageSkeleton />

  if (error) {
    return (
      <section className="exp-current-stage">
        <div className="exp-route-panel-state">
          <b>{tx('No se pudo cargar la etapa seleccionada')}</b>
          <p>{error}</p>
          {onRetry ? <button type="button" className="exp-btn" onClick={onRetry}>{tx('Reintentar')}</button> : null}
        </div>
      </section>
    )
  }

  if (!stage)
  return null

  const presentation = presentStageStatus({
    status: stage.status,
    rawStatus: stage.rawStatus || stage.status,
    statusLabel: stage.statusLabel,
  })
  const isCurrent = stage.id === currentStageId
  const owner = assignedOwner(stage.owner)
  const startValue = stage.startedAt || stage.deadline?.startDate || null
  const dueValue = stage.dueAt || stage.deadline?.endDate || null

  return (
    <section className="exp-current-stage" aria-labelledby="exp-current-stage-title">
      <div className="exp-stage-banner">
        <div className="exp-stage-banner-left">
          <span className="exp-stage-symbol">{padStageNumber(stage.sequence)}</span>
          <div>
            <span className="exp-stage-index">
              {isCurrent ? tx('ETAPA ACTUAL') : tx('ETAPA SELECCIONADA')} · {padStageNumber(stage.sequence)} / {padStageNumber(stage.total)}
            </span>
            <h2 id="exp-current-stage-title">{stage.name}</h2>
            <div className="exp-stage-desc">{stageBannerDescription(stage.description)}</div>
          </div>
        </div>
        <span className={`exp-stage-state ${presentation.tone}`}>
          <i aria-hidden="true" />
          {presentation.label}
        </span>
      </div>
      <StageMetadataGrid
        owner={owner}
        startedAt={startValue}
        dueAt={dueValue}
        deadline={stage.deadline}
      />
    </section>
  )
}

export function StageMetadataGrid({
  owner,
  startedAt,
  dueAt,
  deadline,
}: {
  owner: string | null
  startedAt: string | null
  dueAt: string | null
  deadline: StageDeadlineView | null
}) {
  const startLabel = formatStageDate(startedAt, 'No registrada')
  const dueLabel = dueAt ? formatStageDate(dueAt, 'Sin plazo configurado') : tx('Sin plazo configurado')
  const durationLabel = formatStageDuration(deadline)

  return (
    <div className="exp-stage-info-grid">
      <article className="exp-stage-info-card responsible">
        <span className="exp-info-icon" aria-hidden="true"><PersonIcon /></span>
        <div>
          <small>{'RESPONSABLE'}</small>
          <b title={owner || tx('Sin responsable asignado')}>{owner || tx('Sin responsable asignado')}</b>
          <em>{owner ? tx('Responsable principal') : tx('Asignación pendiente')}</em>
        </div>
      </article>
      <article className="exp-stage-info-card">
        <span className="exp-info-icon blue" aria-hidden="true"><CalendarIcon /></span>
        <div>
          <small>{tx('FECHA DE INICIO')}</small>
          <b>{startLabel}</b>
          <em>{tx('Inicio de ejecución')}</em>
        </div>
      </article>
      <article className="exp-stage-info-card">
        <span className="exp-info-icon amber" aria-hidden="true"><CalendarClockIcon /></span>
        <div>
          <small>{tx('FECHA LÍMITE')}</small>
          <b>{dueLabel}</b>
          <em>{dueAt ? tx('Fecha límite de la etapa') : tx('Fecha por definir')}</em>
        </div>
      </article>
      <article className="exp-stage-info-card">
        <span className="exp-info-icon violet" aria-hidden="true"><DurationIcon /></span>
        <div>
          <small>{tx('DURACIÓN')}</small>
          <b>{durationLabel}</b>
          <em>{tx('Tiempo estimado')}</em>
        </div>
      </article>
    </div>
  )
}

function CurrentStageSkeleton() {
  return (
    <section className="exp-current-stage" aria-hidden="true">
      <div className="exp-stage-banner">
        <div className="exp-stage-banner-left">
          <span className="exp-stage-symbol exp-skel" />
          <div>
            <span className="exp-skel exp-skel-line short" />
            <span className="exp-skel exp-skel-line" />
            <span className="exp-skel exp-skel-line mid" />
          </div>
        </div>
      </div>
      <div className="exp-stage-info-grid">
        {[1, 2, 3, 4].map((item) => (
          <article className="exp-stage-info-card" key={item}>
            <span className="exp-info-icon exp-skel" />
            <div>
              <span className="exp-skel exp-skel-line short" />
              <span className="exp-skel exp-skel-line" />
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
