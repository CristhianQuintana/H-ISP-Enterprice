import { ApiError } from './api-error.ts'
import { tx } from '../../shared/i18n/i18n.tsx'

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

  putJson(path: string, body: unknown): Promise<unknown> {
    return this.send(path, 'PUT', body)
  }

  deleteJson(path: string): Promise<unknown> {
    return this.send(path, 'DELETE')
  }

  postForm(path: string, body: FormData): Promise<unknown> {
    return this.send(path, 'POST', body, true)
  }

  async getBlob(path: string): Promise<Blob> {
    const response = await this.request(path, 'GET')
    return response.blob()
  }

  async getBlobFile(path: string): Promise<{ blob: Blob; fileName: string | null }> {
    const response = await this.request(path, 'GET')
    const disposition = response.headers.get('Content-Disposition') ?? ''
    const match = /filename="([^"]+)"/.exec(disposition)
    return { blob: await response.blob(), fileName: match?.[1] ?? null }
  }

  async postBlob(path: string, body: unknown): Promise<{ blob: Blob; fileName: string | null }> {
    const response = await this.request(path, 'POST', body)
    const disposition = response.headers.get('Content-Disposition') ?? ''
    const match = /filename="([^"]+)"/.exec(disposition)
    return { blob: await response.blob(), fileName: match?.[1] ?? null }
  }

  private async send(path: string, method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: unknown, form = false): Promise<unknown> {
    const response = await this.request(path, method, body, form)
    if (response.status === 204) {
      return null
    }
    return response.json() as Promise<unknown>
  }

  private async request(path: string, method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: unknown, form = false): Promise<Response> {
    if (!path.startsWith('/')) {
      throw new Error(tx('API path must start with /.'))
    }
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (method !== 'GET') {
      const csrf = readCookie('hisp_csrf')
      if (csrf) {
        headers['x-csrf-token'] = csrf
      }
      if (!form && body !== undefined) {
        headers['Content-Type'] = 'application/json'
      }
    }
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method,
      credentials: 'include',
      headers,
      body: body === undefined ? undefined : form ? (body as FormData) : JSON.stringify(body),
    })
    if (!response.ok) {
      throw await ApiError.fromResponse(response)
    }
    return response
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
