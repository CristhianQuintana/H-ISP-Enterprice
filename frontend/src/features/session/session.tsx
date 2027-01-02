import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { clearUserDrafts } from '../drafts/form-drafts.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { isSessionRejected, nextSessionLoad, type SessionLoadState } from './session-load.ts'
import { setPlatformPreferences } from '../../shared/platform-clock.ts'
import { tx } from '../../shared/i18n/i18n.tsx'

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
  timezone: string
  language: string
  internalNotificationsEnabled: boolean
}

export type SessionLoad = SessionLoadState<SessionState>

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
      const session = await readSession()
      setPlatformPreferences({ timezone: session.timezone, language: session.language })
      setLoad({ phase: 'ready', session })
    } catch (error) {
      if (error instanceof ApiError && error.code === 'ACCOUNT_INACTIVE') {
        sessionStorage.setItem('hisp.auth-notice', error.message)
      }
      setLoad((current) => nextSessionLoad(error, current))
    }
  }

  useEffect(() => {
    let active = true
    void (async () => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const session = await readSession()
          if (active) {
            setPlatformPreferences({ timezone: session.timezone, language: session.language })
            setLoad({ phase: 'ready', session })
          }
          return
        } catch (error) {
          if (isSessionRejected(error)) {
            if (error instanceof ApiError && error.code === 'ACCOUNT_INACTIVE') {
              sessionStorage.setItem('hisp.auth-notice', error.message)
            }
            if (active) {
              setLoad({ phase: 'anonymous' })
            }
            return
          }
          if (attempt < 2) {
            await wait(400 * (attempt + 1))
          }
        }
      }
      if (active) {
        setLoad((current) => (current.phase === 'ready' ? current : { phase: 'unavailable' }))
      }
    })()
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
    throw new Error(tx('SessionProvider is required.'))
  }
  return value
}

async function readSession(): Promise<SessionState> {
  const body = await apiClient.getJson('/api/v1/auth/session')
  return parseSession(body)
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export function parseSession(value: unknown): SessionState {
  if (!isRecord(value) || !isRecord(value.user)) {
    throw new Error(tx('La sesión recibida no tiene el formato esperado.'))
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
    throw new Error(tx('La sesión recibida no tiene el formato esperado.'))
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
    timezone: typeof value.timezone === 'string' && value.timezone ? value.timezone : 'America/Lima',
    language: typeof value.language === 'string' && value.language ? value.language : 'es',
    internalNotificationsEnabled: value.internalNotificationsEnabled !== false,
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
