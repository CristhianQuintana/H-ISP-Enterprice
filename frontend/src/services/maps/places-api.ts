import { tx } from '../../shared/i18n/i18n.tsx'
/** Búsqueda de direcciones con Places API (New). La clave web ya se usa para Maps JavaScript. */

const WEB_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || ''
const HUANCAYO = { latitude: -12.0651, longitude: -75.2049 }
const PLACES_BIAS_RADIUS_METERS = 50000

export type PlaceSuggestion = {
  placeId: string
  description: string
  secondary: string
}

export type PlaceLocation = {
  placeId: string
  latitude: number
  longitude: number
  formattedAddress: string | null
  name: string | null
}

type AutocompleteResponse = {
  suggestions?: Array<{
    placePrediction?: {
      placeId?: string
      text?: { text?: string }
      structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } }
    }
  }>
  error?: { status?: string; message?: string }
}

type PlaceDetailsResponse = {
  id?: string
  formattedAddress?: string
  displayName?: { text?: string }
  location?: { latitude?: number; longitude?: number }
  error?: { status?: string; message?: string }
}

export class PlacesApiError extends Error {
  readonly status: string | null
  readonly http: number

  constructor(message: string, status: string | null, http: number) {
    super(message)
    this.name = 'PlacesApiError'
    this.status = status
    this.http = http
  }
}

export function placesWebKeyConfigured(): boolean {
  return WEB_KEY.length > 0
}

export function placesErrorMessage(caught: unknown): string {
  if (caught instanceof PlacesApiError)
  return caught.message
  if (caught instanceof Error && caught.message.trim())
  return caught.message
  return tx('Google Places no respondió. Intente de nuevo o busque por coordenadas.')
}

function describePlacesFailure(http: number, status: string | null, message: string | null, action: string): string {
  const detail = (message ?? '').replace(/\s+/g, ' ').trim()
  if (http === 403 || status === 'PERMISSION_DENIED') {
    return tx('Google Places rechazó la {v0}. Revise que Places API esté habilitada y que la clave permita este dominio.{v1}', { v0: action, v1: detail ? ` ${detail}` : '' })
  }
  if (http === 429 || status === 'RESOURCE_EXHAUSTED') {
    return tx('Google Places alcanzó el límite de consultas. Espere un momento e intente de nuevo.{v0}', { v0: detail ? ` ${detail}` : '' })
  }
  if (status === 'INVALID_ARGUMENT') {
    return tx('Google Places rechazó la {v0} por un parámetro inválido.{v1}', { v0: action, v1: detail ? ` ${detail}` : '' })
  }
  if (http === 401 || status === 'UNAUTHENTICATED') {
    return tx('Google Places no aceptó la clave de la aplicación.{v0}', { v0: detail ? ` ${detail}` : '' })
  }
  if (detail)
  return tx('Google Places no pudo completar la {v0}: {v1}', { v0: action, v1: detail })
  return tx('Google Places no pudo completar la {v0} (HTTP {v1}{v2}).', { v0: action, v1: http, v2: status ? `, ${status}` : '' })
}

export async function searchPlaceSuggestions(input: string, sessionToken: string): Promise<PlaceSuggestion[]> {
  const query = input.trim()
  if (query.length < 3)
  return []
  if (!WEB_KEY)
  throw new PlacesApiError(tx('Google Maps no está configurado. Defina VITE_GOOGLE_MAPS_API_KEY.'), null, 0)
  const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': WEB_KEY,
      'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat',
    },
    body: JSON.stringify({
      input: query,
      languageCode: 'es',
      includedRegionCodes: ['pe'],
      sessionToken,
      locationBias: {
        circle: {
          center: HUANCAYO,
          radius: PLACES_BIAS_RADIUS_METERS,
        },
      },
    }),
  })
  const body = (await response.json().catch(() => ({}))) as AutocompleteResponse
  if (!response.ok) {
    const status = body.error?.status ?? null
    const message = body.error?.message ?? null
    console.error('Places API (New) autocomplete', { http: response.status, status, message })
    throw new PlacesApiError(describePlacesFailure(response.status, status, message, 'búsqueda de direcciones'), status, response.status)
  }
  return (body.suggestions ?? []).flatMap((item) => {
    const prediction = item.placePrediction
    const placeId = prediction?.placeId?.trim()
    if (!placeId)
  return []
    const description = prediction?.text?.text?.trim() || prediction?.structuredFormat?.mainText?.text?.trim() || ''
    if (!description)
  return []
    return [{
      placeId,
      description,
      secondary: prediction?.structuredFormat?.secondaryText?.text?.trim() || '',
    }]
  })
}

export async function fetchPlaceLocation(placeId: string, sessionToken: string): Promise<PlaceLocation> {
  if (!WEB_KEY)
  throw new PlacesApiError(tx('Google Maps no está configurado. Defina VITE_GOOGLE_MAPS_API_KEY.'), null, 0)
  const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`)
  url.searchParams.set('languageCode', 'es')
  url.searchParams.set('sessionToken', sessionToken)
  const response = await fetch(url, {
    headers: {
      'X-Goog-Api-Key': WEB_KEY,
      'X-Goog-FieldMask': 'id,formattedAddress,displayName,location',
    },
  })
  const body = (await response.json().catch(() => ({}))) as PlaceDetailsResponse
  const latitude = body.location?.latitude
  const longitude = body.location?.longitude
  if (!response.ok || latitude == null || longitude == null) {
    const status = body.error?.status ?? null
    const message = body.error?.message ?? null
    console.error('Places API (New) details', { http: response.status, status, message })
    throw new PlacesApiError(
      describePlacesFailure(response.status, status, message, 'consulta de coordenadas'),
      status,
      response.status,
    )
  }
  return {
    placeId,
    latitude,
    longitude,
    formattedAddress: body.formattedAddress ?? null,
    name: body.displayName?.text ?? null,
  }
}
