import { describe, expect, it, vi } from 'vitest'
import { ApiClient } from '../../src/services/api/api-client.ts'
import { ApiError } from '../../src/services/api/api-error.ts'
import { parseLiveStatus, parseReadinessReport } from '../../src/services/api/health.ts'
import { readApiBaseUrl } from '../../src/app/configuration/env.ts'

describe('API client', () => {
  it('returns JSON from a successful response', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ status: 'ok' }), { status: 200 }),
    )
    const client = new ApiClient('http://127.0.0.1:3000', fetchImpl)

    await expect(client.getJson('/api/v1/health/live')).resolves.toEqual({ status: 'ok' })
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://127.0.0.1:3000/api/v1/health/live',
      expect.objectContaining({ credentials: 'include', method: 'GET' }),
    )
  })

  it('uses the backend error envelope when the response fails', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Sesión no válida.' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    const client = new ApiClient('', fetchImpl)

    await expect(client.getJson('/api/v1/health/ready')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Sesión no válida.',
    })
  })

  it('omits a JSON content type when DELETE has no body', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    )
    const client = new ApiClient('http://127.0.0.1:3000', fetchImpl)

    await expect(client.deleteJson('/api/v1/tasks/6ce02bf3-7a9d-49bb-90d1-7f7705cb2f7b')).resolves.toEqual({ ok: true })
    const init = fetchImpl.mock.calls[0]?.[1]
    expect(init).toEqual(expect.objectContaining({ method: 'DELETE' }))
    expect(init?.headers).toEqual(expect.objectContaining({ Accept: 'application/json' }))
    expect(init?.headers).not.toEqual(expect.objectContaining({ 'Content-Type': 'application/json' }))
    expect(init?.body).toBeUndefined()
  })

  it('rejects an API path that is not rooted', async () => {
    const client = new ApiClient('')
    await expect(client.getJson('health')).rejects.toThrow(/must start with/)
  })

  it('invokes the platform fetch with its required receiver', async () => {
    const original = globalThis.fetch
    const calls: Array<RequestInfo | URL> = []
    globalThis.fetch = function (this: unknown, input: RequestInfo | URL): Promise<Response> {
      if (this !== globalThis) {
        throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation")
      }
      calls.push(input)
      return Promise.resolve(new Response(JSON.stringify({ status: 'ok' }), { status: 200 }))
    } as typeof fetch

    try {
      const client = new ApiClient('')
      await expect(client.getJson('/api/v1/health/live')).resolves.toEqual({ status: 'ok' })
      expect(calls).toEqual(['/api/v1/health/live'])
    } finally {
      globalThis.fetch = original
    }
  })
})

describe('health parsers', () => {
  it('accepts the readiness contract and rejects an unexpected shape', () => {
    expect(parseLiveStatus({ status: 'ok' })).toEqual({ status: 'ok' })
    expect(
      parseReadinessReport({
        status: 'unavailable',
        checks: { database: 'down', redis: 'up' },
      }),
    ).toEqual({
      status: 'unavailable',
      checks: { database: 'down', redis: 'up' },
    })
    expect(() => parseReadinessReport({ status: 'ok' })).toThrow(ApiError)
  })
})

describe('readApiBaseUrl', () => {
  it('allows an empty base URL and strips a trailing slash', () => {
    expect(readApiBaseUrl(undefined)).toBe('')
    expect(readApiBaseUrl(' http://127.0.0.1:3000/ ')).toBe('http://127.0.0.1:3000')
  })

  it('rejects credentials in the public API base URL', () => {
    expect(() => readApiBaseUrl('http://user:secret@127.0.0.1:3000')).toThrow(/without credentials/)
  })
})
