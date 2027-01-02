import { ApiError } from './api-error.ts'
import { tx } from '../../shared/i18n/i18n.tsx'

export interface LiveStatus {
  status: 'ok'
}

export interface ReadinessReport {
  status: 'ok' | 'unavailable'
  checks: {
    database: 'up' | 'down'
    redis: 'up' | 'down'
  }
}

export function parseLiveStatus(value: unknown): LiveStatus {
  if (typeof value === 'object' && value !== null && 'status' in value && value.status === 'ok') {
    return { status: 'ok' }
  }
  throw new ApiError(502, 'INVALID_RESPONSE', tx('La respuesta de disponibilidad no es válida.'))
}

export function parseReadinessReport(value: unknown): ReadinessReport {
  if (typeof value !== 'object' || value === null || !('status' in value) || !('checks' in value)) {
    throw new ApiError(502, 'INVALID_RESPONSE', tx('La respuesta de preparación no es válida.'))
  }

  const status = value.status
  const checks = value.checks
  if ((status !== 'ok' && status !== 'unavailable') || typeof checks !== 'object' || checks === null) {
    throw new ApiError(502, 'INVALID_RESPONSE', tx('La respuesta de preparación no es válida.'))
  }

  if (!('database' in checks) || !('redis' in checks)) {
    throw new ApiError(502, 'INVALID_RESPONSE', tx('La respuesta de preparación no es válida.'))
  }

  const database = checks.database
  const redis = checks.redis
  if (!isDependencyStatus(database) || !isDependencyStatus(redis)) {
    throw new ApiError(502, 'INVALID_RESPONSE', tx('La respuesta de preparación no es válida.'))
  }

  return { status, checks: { database, redis } }
}

function isDependencyStatus(value: unknown): value is 'up' | 'down' {
  return value === 'up' || value === 'down'
}
