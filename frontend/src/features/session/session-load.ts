import { ApiError } from '../../services/api/api-error.ts'

export type SessionLoadState<TSession> =
  | { phase: 'loading' }
  | { phase: 'anonymous' }
  | { phase: 'unavailable' }
  | { phase: 'ready'; session: TSession }

export function isSessionRejected(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.code === 'ACCOUNT_INACTIVE')
}

export function nextSessionLoad<TSession>(
  error: unknown,
  current: SessionLoadState<TSession>,
): SessionLoadState<TSession> {
  if (isSessionRejected(error)) {
    return { phase: 'anonymous' }
  }
  if (current.phase === 'ready') {
    return current
  }
  return { phase: 'unavailable' }
}
