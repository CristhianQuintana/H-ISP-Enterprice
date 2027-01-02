import { useEffect, useState } from 'react'
import { apiClient } from '../../../app/configuration/api.ts'
import { Button } from '../../../components/ui/Button.tsx'
import { ApiError } from '../../../services/api/api-error.ts'
import { tx } from '../../../shared/i18n/i18n.tsx'
import {
  parseLiveStatus,
  parseReadinessReport,
  type LiveStatus,
  type ReadinessReport,
} from '../../../services/api/health.ts'

type LoadState =
  | { phase: 'loading' }
  | { phase: 'ready'; live: LiveStatus; readiness: ReadinessReport }
  | { phase: 'error'; message: string }

async function readPlatformStatus(): Promise<LoadState> {
  try {
    const [liveBody, readinessBody] = await Promise.all([
      apiClient.getJson('/api/v1/health/live'),
      apiClient.getJson('/api/v1/health/ready'),
    ])
    return {
      phase: 'ready',
      live: parseLiveStatus(liveBody),
      readiness: parseReadinessReport(readinessBody),
    }
  } catch (error) {
    return {
      phase: 'error',
      message:
        error instanceof ApiError || error instanceof Error
          ? error.message
          : tx('No se pudo consultar el estado de la plataforma.'),
    }
  }
}

export function PlatformStatusPage() {
  const [reloadKey, setReloadKey] = useState(0)
  const [state, setState] = useState<LoadState>({ phase: 'loading' })

  useEffect(() => {
    let active = true
    void
  readPlatformStatus().then((next) => {
      if (active) {
        setState(next)
      }
    })
    return () => {
      active = false
    }
  }, [reloadKey])

  return (
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-tech">{tx('Fundación técnica')}</p>
            <h2 className="mt-1 text-2xl font-semibold text-navy">{tx('Estado de la plataforma')}</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
              {tx('Comprueba que la API, PostgreSQL y Redis responden. Esta pantalla no sustituye la autenticación ni los módulos de negocio.')}
            </p>
          </div>
          <Button
            onClick={() => {
              setState({ phase: 'loading' })
              setReloadKey((current) => current + 1)
            }}
            disabled={state.phase === 'loading'}
          >
            {tx('Actualizar')}
          </Button>
        </header>

        {state.phase === 'loading' ? <p className="text-sm text-muted">{tx('Consultando servicios…')}</p> : null}
        {state.phase === 'error' ? (
          <p role="alert" className="rounded-md bg-white px-4 py-3 text-sm text-ink ring-1 ring-red-200">
            {state.message}
          </p>
        ) : null}
        {state.phase === 'ready' ? (
          <dl className="grid gap-3 sm:grid-cols-3">
            <StatusItem label="API" value={state.live.status === 'ok' ? tx('Activa') : tx('No disponible')} up={state.live.status === 'ok'} />
            <StatusItem label={tx('PostgreSQL')} value={state.readiness.checks.database === 'up' ? tx('Disponible') : tx('No disponible')} up={state.readiness.checks.database === 'up'} />
            <StatusItem label={tx('Redis')} value={state.readiness.checks.redis === 'up' ? tx('Disponible') : tx('No disponible')} up={state.readiness.checks.redis === 'up'} />
          </dl>
        ) : null}
      </div>
  )
}

function StatusItem({ label, value, up }: { label: string; value: string; up: boolean }) {
  return (
    <div className="rounded-lg bg-white px-4 py-3 ring-1 ring-navy/10">
      <dt className="text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className={`mt-2 text-sm font-semibold ${up ? 'text-tech' : 'text-accent'}`}>{value}</dd>
    </div>
  )
}
