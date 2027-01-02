import type { CSSProperties } from 'react'
import { CheckMarkIcon, EmptyRouteIcon, RouteMarkIcon } from './expediente-icons.tsx'
import { tx } from '../../shared/i18n/i18n.tsx'
import {
  officialProgressPercent,
  padStageNumber,
  presentStageStatus,
  stageCardDescription,
  stageCardFoot,
} from './expediente-status.ts'

export interface ExpedienteRouteStage {
  id: string
  sequence: number
  total: number
  name: string
  description: string | null
  owner: string
  status: string
  rawStatus: string
  statusLabel: string
  lockReason: string | null
}

interface ExpedienteRouteProps {
  stages: ExpedienteRouteStage[]
  selectedId: string | null
  currentStageId: string | null
  completed: number
  total: number
  percent: number
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  onSelect: (stageId: string) => void
}

export function ExpedienteRoute({
  stages,
  selectedId,
  currentStageId,
  completed,
  total,
  percent,
  loading = false,
  error = null,
  onRetry,
  onSelect,
}: ExpedienteRouteProps) {
  const selected = stages.find((item) => item.id === selectedId) ?? stages.find((item) => item.id === currentStageId) ?? stages[0] ?? null
  const progress = officialProgressPercent({ completed, total, percent })
  const count = Math.max(stages.length, 1)

  return (
    <section className="exp-route" aria-labelledby="exp-route-title">
      <header className="exp-route-heading">
        <div className="exp-route-title-wrap">
          <span className="exp-route-icon" aria-hidden="true"><RouteMarkIcon /></span>
          <div>
            <div className="exp-route-eyebrow">{tx('SEGUIMIENTO DEL PROCESO')}</div>
            <h2 id="exp-route-title">{tx('Ruta del expediente')}</h2>
            <p>{tx('Visualiza el recorrido contractual y selecciona una etapa para consultar su detalle.')}</p>
          </div>
        </div>
        <div className="exp-route-counter" aria-live="polite">
          {loading ? (
            <>
              <strong className="exp-skel exp-skel-line short" />
              <span>{tx('ETAPA ACTIVA')}</span>
            </>
          ) : (
            <>
              <strong>
                {selected ? padStageNumber(selected.sequence) : '00'}
                <small> / {padStageNumber(total || stages.length)}</small>
              </strong>
              <span>{tx('ETAPA ACTIVA')}</span>
            </>
          )}
        </div>
      </header>

      {loading ? <RouteSkeleton /> : null}

      {!loading && error ? (
        <div className="exp-route-panel-state">
          <b>{tx('No se pudo cargar la ruta del expediente')}</b>
          <p>{error}</p>
          {onRetry ? <button type="button" className="exp-btn" onClick={onRetry}>{tx('Reintentar')}</button> : null}
        </div>
      ) : null}

      {!loading && !error && stages.length === 0 ? (
        <div className="exp-route-panel-state">
          <span className="exp-route-empty-icon" aria-hidden="true"><EmptyRouteIcon /></span>
          <b>{tx('Este expediente todavía no tiene etapas')}</b>
          <p>{tx('No hay etapas disponibles en el flujo vinculado a este expediente.')}</p>
        </div>
      ) : null}

      {!loading && !error && stages.length > 0 ? (
        <div className="exp-route-scroll">
          <div
            className="exp-route-track"
            style={{ '--route-count': String(count) } as CSSProperties}
          >
            <div className="exp-route-line" aria-hidden="true">
              <span className="exp-route-line-fill" style={{ width: `${progress}%` }} />
            </div>
            {stages.map((stage) => (
              <ExpedienteRouteStep
                key={stage.id}
                stage={stage}
                selected={stage.id === selectedId}
                current={stage.id === currentStageId}
                onSelect={onSelect}
              />
            ))}
          </div>
        </div>
      ) : null}
    </section>
  )
}

function ExpedienteRouteStep({
  stage,
  selected,
  current,
  onSelect,
}: {
  stage: ExpedienteRouteStage
  selected: boolean
  current: boolean
  onSelect: (stageId: string) => void
}) {
  const presentation = presentStageStatus(stage)
  const foot = stageCardFoot({ presentation, owner: stage.owner, lockReason: stage.lockReason })
  const classes = [
    'exp-route-step',
    presentation.isComplete ? 'is-done' : '',
    current || presentation.isActive ? 'is-current' : '',
    selected ? 'is-selected' : '',
    presentation.tone === 'overdue' ? 'is-overdue' : '',
    presentation.tone === 'observed' ? 'is-observed' : '',
    presentation.tone === 'cancelled' ? 'is-cancelled' : '',
  ].filter(Boolean).join(' ')

  return (
    <button
      type="button"
      className={classes}
      aria-pressed={selected}
      aria-current={current ? 'step' : undefined}
      aria-label={tx('Consultar etapa {v0}: {v1}, estado {v2}', { v0: stage.sequence, v1: stage.name, v2: presentation.label.toLowerCase() })}
      onClick={() => onSelect(stage.id)}
    >
      <span className="exp-route-marker">
        {presentation.marker === 'check' ? <CheckMarkIcon /> : <span>{padStageNumber(stage.sequence)}</span>}
      </span>
      <span className="exp-route-card">
        <span className="exp-route-card-top">
          <b>ETAPA {padStageNumber(stage.sequence)}</b>
          <em className={`exp-route-state ${presentation.tone}`}>{presentation.badge}</em>
        </span>
        <strong>{stage.name}</strong>
        <small>{stageCardDescription(stage.description)}</small>
        <span className={`exp-route-card-foot ${foot.tone}`}>
          <i aria-hidden="true" />
          {foot.text}
        </span>
      </span>
    </button>
  )
}

function RouteSkeleton() {
  return (
    <div className="exp-route-scroll" aria-hidden="true">
      <div className="exp-route-track exp-route-track-skel" style={{ '--route-count': '2' } as CSSProperties}>
        <div className="exp-route-line"><span className="exp-route-line-fill" style={{ width: '0%' }} /></div>
        {[1, 2].map((item) => (
          <div className="exp-route-step" key={item}>
            <span className="exp-route-marker exp-skel" />
            <span className="exp-route-card exp-skel-card">
              <span className="exp-skel exp-skel-line short" />
              <span className="exp-skel exp-skel-line" />
              <span className="exp-skel exp-skel-line mid" />
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
