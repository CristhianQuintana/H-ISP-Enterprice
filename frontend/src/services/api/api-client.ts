import { ApiError } from './api-error.ts'

export class ApiClient {
  private readonly baseUrl: string
  private readonly fetchImpl: typeof fetch

  constructor(baseUrl: string, fetchImpl: typeof fetch = globalThis.fetch) {
    this.baseUrl = baseUrl
    // Native fetch rejects calls that lose its receiver (`Illegal invocation`).
    this.fetchImpl = (input, init) => Reflect.apply(fetchImpl, globalThis, [input, init])
  }

  getJson(path: string): Promise<unknown> {
    return this.send(path, 'GET')
  }

  postJson(path: string, body: unknown): Promise<unknown> {
    return this.send(path, 'POST', body)
  }

  patchJson(path: string, body: unknown): Promise<unknown> {
    return this.send(path, 'PATCH', body)
  }

  deleteJson(path: string): Promise<unknown> {
    return this.send(path, 'DELETE')
  }

  private async send(path: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<unknown> {
    if (!path.startsWith('/')) {
      throw new Error('API path must start with /.')
    }

    const headers: Record<string, string> = { Accept: 'application/json' }
    if (method !== 'GET') {
      headers['Content-Type'] = 'application/json'
      const csrf = readCookie('hisp_csrf')
      if (csrf) {
        headers['x-csrf-token'] = csrf
      }
    }

    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method,
      credentials: 'include',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })

    if (!response.ok) {
      throw await ApiError.fromResponse(response)
    }
    if (response.status === 204) {
      return null
    }
    return response.json() as Promise<unknown>
  }
}

function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') {
    return undefined
  }
  const prefix = `${name}=`
  const match = document.cookie.split('; ').find((part) => part.startsWith(prefix))
  return match ? decodeURIComponent(match.slice(prefix.length)) : undefined
}
