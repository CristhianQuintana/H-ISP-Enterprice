import { apiClient } from '../../app/configuration/api.ts'

export type GeocodeContext = {
  district?: string
  province?: string
  department?: string
}

export type GeocodeHit = {
  latitude: number
  longitude: number
  formattedAddress: string | null
  department: string | null
  province: string | null
  district: string | null
  locationType?: string | null
  partialMatch?: boolean
  reliable?: boolean
  precision?: 'exact' | 'street' | 'locality' | 'approximate'
  ambiguous?: boolean
  candidates?: GeocodeHit[]
  provider?: 'google' | 'openstreetmap'
  queryUsed?: string
  precisionNote?: string | null
}

export async function geocodeAddress(address: string, context: GeocodeContext = {}): Promise<GeocodeHit> {
  return apiClient.postJson('/api/v1/maps/geocode', { address, ...context }) as Promise<GeocodeHit>
}

export async function suggestAddresses(address: string, context: GeocodeContext = {}): Promise<GeocodeHit[]> {
  const body = (await apiClient.postJson('/api/v1/maps/suggest', { address, ...context })) as { items?: GeocodeHit[] }
  return Array.isArray(body.items) ? body.items : []
}

export async function reverseGeocode(latitude: number, longitude: number): Promise<GeocodeHit> {
  return apiClient.postJson('/api/v1/maps/reverse-geocode', { latitude, longitude }) as Promise<GeocodeHit>
}
