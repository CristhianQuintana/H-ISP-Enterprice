import './client-registration-progress.css'
import { tx } from '../../shared/i18n/i18n.tsx'

const CLIENT_REGISTRATION_STAGES = [
  { title: 'Identificación', description: 'Datos del cliente' },
  { title: 'Contacto y dirección', description: 'Ubicación y comunicación' },
  { title: 'Servicio y contrato', description: 'Planes y condiciones' },
  { title: 'Equipos y cierre', description: 'Equipamiento y revisión' },
] as const

function registrationProgressPercent(step: number, total = CLIENT_REGISTRATION_STAGES.length): number {
  const safeTotal = total > 0 ? total : 1
  const current = Math.min(Math.max(step, 0), safeTotal - 1)
  return ((current + 1) / safeTotal) * 100
}

export function ClientRegistrationProgress({
  step,
  onSelect,
}: {
  step: number
  onSelect: (index: number) => void
}) {
  const percent = registrationProgressPercent(step)
  const rounded = Math.round(percent)
  const active = CLIENT_REGISTRATION_STAGES[step] ?? CLIENT_REGISTRATION_STAGES[0]
  const completedRatio = CLIENT_REGISTRATION_STAGES.length > 1 ? step / (CLIENT_REGISTRATION_STAGES.length - 1) : 0
  return (
    <section
      className="client-registration-progress"
      aria-label={tx('Progreso del registro')}
      style={{ ['--crp-complete' as string]: `${Math.max(0, Math.min(1, completedRatio)) * 100}%` }}
    >
      <div className="client-registration-progress__header">
        <p className="client-registration-progress__title">
          <span className="client-registration-progress__dot" aria-hidden="true" />
          {tx('Progreso del registro')}
        </p>
        <span className="client-registration-progress__badge">{rounded}{tx('% completado')}</span>
      </div>

      <div
        className="client-registration-progress__track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={rounded}
        aria-valuetext={tx('{v0}% completado. Etapa actual: {v1}', { v0: rounded, v1: active.title })}
      >
        <div className="client-registration-progress__fill" style={{ width: `${percent}%` }}>
          <span className="client-registration-progress__tip" aria-hidden="true" />
        </div>
      </div>

      <ol className="client-registration-progress__steps">
        {CLIENT_REGISTRATION_STAGES.map((stage, index) => {
          const completed = index < step
          const current = index === step
          const reachable = index <= step + 1
          const state = completed ? 'completed' : current ? 'active' : 'pending'
          return (
            <li key={stage.title} className="client-registration-progress__item">
              <button
                type="button"
                className={`client-registration-progress__card is-${state}${reachable ? ' is-reachable' : ''}`}
                aria-current={current ? 'step' : undefined}
                aria-label={`${tx(stage.title)}. ${tx(stage.description)}. ${completed ? tx('Completada') : current ? tx('Etapa actual') : tx('Pendiente')}`}
                disabled={!reachable}
                onClick={() => {
                  if (!reachable) return
                  onSelect(index)
                }}
              >
                <span className="client-registration-progress__num" aria-hidden="true">
                  {completed ? '✓' : String(index + 1).padStart(2, '0')}
                </span>
                <span className="client-registration-progress__copy">
                  <b>{tx(stage.title)}</b>
                  <small>{tx(stage.description)}</small>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      <p className="client-registration-progress__sr">
        {tx('Etapa actual:')} {tx(active.title)}. {tx(active.description)}.
      </p>
    </section>
  )
}
