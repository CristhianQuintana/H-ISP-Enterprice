import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { clearUserDrafts } from '../drafts/form-drafts.ts'
import { ApiError } from '../../services/api/api-error.ts'

export interface CompanyOption {
  companyId: string
  legalName: string
  tradeName: string | null
  isDefault: boolean
}

export type SessionPolicyMode = 'IDLE_TIMEOUT' | 'ABSOLUTE_TIMEOUT'

export interface SessionState {
  user: { id: string; email: string; firstName: string; lastName: string; photoUpdatedAt: string | null }
  activeCompanyId: string | null
  companies: CompanyOption[]
  permissions: string[]
  roles: Array<{ code: string; name: string; companyId: string | null }>
  sessionPolicy: SessionPolicyMode
  idleTimeoutMs: number
  absoluteTimeoutMs: number
  sessionTimeoutMs: number
}

type SessionLoad =
  | { phase: 'loading' }
  | { phase: 'anonymous' }
  | { phase: 'ready'; session: SessionState }

interface SessionContextValue {
  load: SessionLoad
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [load, setLoad] = useState<SessionLoad>({ phase: 'loading' })

  const refresh = async () => {
    try {
      const body = await apiClient.getJson('/api/v1/auth/session')
      setLoad({ phase: 'ready', session: parseSession(body) })
    } catch {
      setLoad({ phase: 'anonymous' })
    }
  }

  useEffect(() => {
    let active = true
    void apiClient
      .getJson('/api/v1/auth/session')
      .then((body) => {
        if (active) {
          setLoad({ phase: 'ready', session: parseSession(body) })
        }
      })
      .catch(() => {
        if (active) {
          setLoad({ phase: 'anonymous' })
        }
      })
    return () => {
      active = false
    }
  }, [])

  const value = useMemo<SessionContextValue>(
    () => ({
      load,
      refresh,
      signOut: async () => {
        if (load.phase === 'ready') {
          await clearUserDrafts(load.session.user.id).catch(() => undefined)
        }
        try {
          await apiClient.postJson('/api/v1/auth/logout', {})
        } catch (error) {
          if (!(error instanceof ApiError) || error.status !== 401) {
            throw error
          }
        }
        setLoad({ phase: 'anonymous' })
      },
    }),
    [load],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext)
  if (!value) {
    throw new Error('SessionProvider is required.')
  }
  return value
}

export function parseSession(value: unknown): SessionState {
  if (!isRecord(value) || !isRecord(value.user)) {
    throw new Error('La sesión recibida no tiene el formato esperado.')
  }
  const user = value.user
  if (
    typeof user.id !== 'string' ||
    typeof user.email !== 'string' ||
    typeof user.firstName !== 'string' ||
    typeof user.lastName !== 'string' ||
    !Array.isArray(value.companies) ||
    !Array.isArray(value.permissions) ||
    !Array.isArray(value.roles)
  ) {
    throw new Error('La sesión recibida no tiene el formato esperado.')
  }
  return {
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      photoUpdatedAt: typeof user.photoUpdatedAt === 'string' ? user.photoUpdatedAt : null,
    },
    activeCompanyId: typeof value.activeCompanyId === 'string' ? value.activeCompanyId : null,
    companies: value.companies.filter(isCompany),
    permissions: value.permissions.filter((item): item is string => typeof item === 'string'),
    roles: value.roles.filter(isRole),
    sessionPolicy: value.sessionPolicy === 'ABSOLUTE_TIMEOUT' ? 'ABSOLUTE_TIMEOUT' : 'IDLE_TIMEOUT',
    idleTimeoutMs: typeof value.idleTimeoutMs === 'number' ? value.idleTimeoutMs : 1_800_000,
    absoluteTimeoutMs: typeof value.absoluteTimeoutMs === 'number' ? value.absoluteTimeoutMs : 28_800_000,
    sessionTimeoutMs: typeof value.sessionTimeoutMs === 'number'
      ? value.sessionTimeoutMs
      : (value.sessionPolicy === 'ABSOLUTE_TIMEOUT'
        ? (typeof value.absoluteTimeoutMs === 'number' ? value.absoluteTimeoutMs : 28_800_000)
        : (typeof value.idleTimeoutMs === 'number' ? value.idleTimeoutMs : 1_800_000)),
  }
}

function isCompany(value: unknown): value is CompanyOption {
  return (
    isRecord(value) &&
    typeof value.companyId === 'string' &&
    typeof value.legalName === 'string' &&
    (value.tradeName === null || typeof value.tradeName === 'string') &&
    typeof value.isDefault === 'boolean'
  )
}

function isRole(value: unknown): value is SessionState['roles'][number] {
  return (
    isRecord(value) &&
    typeof value.code === 'string' &&
    typeof value.name === 'string' &&
    (value.companyId === null || typeof value.companyId === 'string')
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
