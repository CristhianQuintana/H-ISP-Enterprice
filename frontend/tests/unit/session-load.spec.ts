import { describe, expect, it } from 'vitest'
import { ApiError } from '../../src/services/api/api-error.ts'
import { nextSessionLoad, type SessionLoadState } from '../../src/features/session/session-load.ts'

const ready: SessionLoadState<{ userId: string }> = {
  phase: 'ready',
  session: { userId: 'u1' },
}

describe('session load after a failed check', () => {
  it('closes the session only when the API reports 401', () => {
    expect(nextSessionLoad(new ApiError(401, 'UNAUTHENTICATED', 'Debe iniciar sesión.'), ready)).toEqual({
      phase: 'anonymous',
    })
  })

  it('keeps an active session when the API is rate limited or unavailable', () => {
    expect(nextSessionLoad(new ApiError(429, 'TOO_MANY_REQUESTS', 'Demasiadas solicitudes.'), ready)).toEqual(ready)
    expect(nextSessionLoad(new ApiError(500, 'INTERNAL_ERROR', 'No se pudo completar la operación.'), ready)).toEqual(ready)
    expect(nextSessionLoad(new Error('network'), ready)).toEqual(ready)
  })

  it('does not send the user to login when the first session check fails for a transient error', () => {
    expect(nextSessionLoad(new ApiError(429, 'TOO_MANY_REQUESTS', 'Demasiadas solicitudes.'), { phase: 'loading' })).toEqual({
      phase: 'unavailable',
    })
  })
})
