import { translateApiMessage } from '../../shared/i18n/i18n.tsx'

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }

  static async fromResponse(response: Response): Promise<ApiError> {
    try {
      const body: unknown = await response.json()
      if (isErrorEnvelope(body)) {
        return new ApiError(response.status, body.error.code, translateApiMessage(body.error.code, body.error.message))
      }
    } catch {
      return new ApiError(response.status, 'HTTP_ERROR', translateApiMessage('HTTP_ERROR', 'No se pudo completar la solicitud.'))
    }

    return new ApiError(response.status, 'HTTP_ERROR', translateApiMessage('HTTP_ERROR', 'No se pudo completar la solicitud.'))
  }
}

function isErrorEnvelope(value: unknown): value is { error: { code: string; message: string } } {
  if (typeof value !== 'object' || value === null || !('error' in value)) {
    return false
  }
  const error = value.error
  if (typeof error !== 'object' || error === null) {
    return false
  }
  return (
    'code' in error &&
    'message' in error &&
    typeof error.code === 'string' &&
    typeof error.message === 'string'
  )
}
