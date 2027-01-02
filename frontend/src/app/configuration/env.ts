import { tx } from '../../shared/i18n/i18n.tsx'
export function readApiBaseUrl(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    return ''
  }

  const trimmed = value.trim()
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new Error(tx('VITE_API_BASE_URL must be an absolute http(s) URL or empty.'))
  }

  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username !== '' || url.password !== '') {
    throw new Error(tx('VITE_API_BASE_URL must be an absolute http(s) URL without credentials.'))
  }

  return trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed
}
