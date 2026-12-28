import { apiClient } from '../../app/configuration/api.ts'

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
  ambiguous?: boolean
  candidates?: GeocodeHit[]
}

export async function geocodeAddress(address: string): Promise<GeocodeHit> {
  return apiClient.postJson('/api/v1/maps/geocode', { address }) as Promise<GeocodeHit>
}

export async function reverseGeocode(latitude: number, longitude: number): Promise<GeocodeHit> {
  return apiClient.postJson('/api/v1/maps/reverse-geocode', { latitude, longitude }) as Promise<GeocodeHit>
}
