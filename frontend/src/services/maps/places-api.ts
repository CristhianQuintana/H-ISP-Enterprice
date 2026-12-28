/** Búsqueda de direcciones con Places API (New). La clave web ya se usa para Maps JavaScript. */

const WEB_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || ''
const HUANCAYO = { latitude: -12.0651, longitude: -75.2049 }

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

export function placesWebKeyConfigured(): boolean {
  return WEB_KEY.length > 0
}

export async function searchPlaceSuggestions(input: string, sessionToken: string): Promise<PlaceSuggestion[]> {
  const query = input.trim()
  if (query.length < 3) return []
  if (!WEB_KEY) throw new Error('Google Maps no configurado.')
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
          radius: 80000,
        },
      },
    }),
  })
  const body = (await response.json().catch(() => ({}))) as AutocompleteResponse
  if (!response.ok) {
    console.error('Places API (New) autocomplete', {
      http: response.status,
      status: body.error?.status ?? null,
      message: body.error?.message ?? null,
    })
    throw new Error('places_autocomplete_failed')
  }
  return (body.suggestions ?? []).flatMap((item) => {
    const prediction = item.placePrediction
    const placeId = prediction?.placeId?.trim()
    if (!placeId) return []
    const description = prediction?.text?.text?.trim() || prediction?.structuredFormat?.mainText?.text?.trim() || ''
    if (!description) return []
    return [{
      placeId,
      description,
      secondary: prediction?.structuredFormat?.secondaryText?.text?.trim() || '',
    }]
  })
}

export async function fetchPlaceLocation(placeId: string, sessionToken: string): Promise<PlaceLocation> {
  if (!WEB_KEY) throw new Error('Google Maps no configurado.')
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
    console.error('Places API (New) details', {
      http: response.status,
      status: body.error?.status ?? null,
      message: body.error?.message ?? null,
    })
    throw new Error('places_details_failed')
  }
  return {
    placeId,
    latitude,
    longitude,
    formattedAddress: body.formattedAddress ?? null,
    name: body.displayName?.text ?? null,
  }
}
