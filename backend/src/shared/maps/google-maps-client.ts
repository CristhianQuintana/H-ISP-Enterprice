import { Logger } from '@nestjs/common';
import { AppError } from '../errors/app-error';

const logger = new Logger('GoogleMaps');

export type GeocodeResult = {
  latitude: number;
  longitude: number;
  formattedAddress: string | null;
  department: string | null;
  province: string | null;
  district: string | null;
  locationType: string | null;
  partialMatch: boolean;
  reliable: boolean;
};

export type GeocodeLookup = GeocodeResult & {
  ambiguous: boolean;
  candidates: GeocodeResult[];
};

type GoogleGeocodeResponse = {
  status: string;
  error_message?: string;
  results?: Array<{
    formatted_address?: string;
    partial_match?: boolean;
    geometry?: { location?: { lat?: number; lng?: number }; location_type?: string };
    address_components?: Array<{ long_name: string; types: string[] }>;
  }>;
};

export async function geocodeAddress(
  apiKey: string,
  address: string,
  timeoutMs = 10_000,
): Promise<GeocodeLookup> {
  const query = address.trim();
  if (!query) throw new AppError('INVALID_GEOCODE', 'Ingresa una dirección para geocodificar.', 400);
  assertKey(apiKey);
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('address', query);
  url.searchParams.set('language', 'es');
  url.searchParams.set('region', 'pe');
  url.searchParams.set('key', apiKey);
  return requestGeocode(url, timeoutMs);
}

export async function reverseGeocode(
  apiKey: string,
  latitude: number,
  longitude: number,
  timeoutMs = 10_000,
): Promise<GeocodeLookup> {
  assertKey(apiKey);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new AppError('INVALID_GEOCODE', 'La latitud debe estar entre -90 y 90.', 400);
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new AppError('INVALID_GEOCODE', 'La longitud debe estar entre -180 y 180.', 400);
  }
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('latlng', `${latitude},${longitude}`);
  url.searchParams.set('language', 'es');
  url.searchParams.set('key', apiKey);
  return requestGeocode(url, timeoutMs);
}

function assertKey(apiKey: string) {
  if (!apiKey.trim()) {
    throw new AppError(
      'MAPS_NOT_CONFIGURED',
      'Geocodificación no disponible. Configure GOOGLE_MAPS_BACKEND_API_KEY (HISP_MAPS_BACKEND).',
      503,
    );
  }
}

async function requestGeocode(url: URL, timeoutMs: number): Promise<GeocodeLookup> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    const body = (await response.json()) as GoogleGeocodeResponse;
    if (body.status === 'OK' && body.results?.[0]) {
      const candidates = body.results.slice(0, 5).map((row) => present(row));
      const first = candidates[0];
      if (!first) throw new AppError('GEOCODE_FAILED', 'La respuesta de geocodificación no incluye coordenadas.', 502);
      const ambiguous = candidates.length > 1 || !first.reliable;
      return { ...first, ambiguous, candidates };
    }
    if (body.status === 'ZERO_RESULTS') {
      throw new AppError('GEOCODE_NOT_FOUND', 'No se encontró la dirección indicada.', 404);
    }
    if (body.status === 'OVER_QUERY_LIMIT' || body.status === 'RESOURCE_EXHAUSTED') {
      logger.warn(`Google Geocoding quota/limit: ${body.status}`);
      throw new AppError('GEOCODE_UNAVAILABLE', 'El servicio de mapas no está disponible temporalmente.', 503);
    }
    if (body.status === 'REQUEST_DENIED') {
      logger.error(`Google Geocoding denied: ${body.error_message ?? body.status}`);
      throw new AppError('GEOCODE_UNAVAILABLE', 'La geocodificación fue rechazada por el proveedor de mapas.', 503);
    }
    logger.warn(`Google Geocoding status=${body.status} message=${body.error_message ?? ''}`);
    throw new AppError('GEOCODE_FAILED', 'No se pudo geocodificar la ubicación.', 502);
  } catch (caught) {
    if (caught instanceof AppError) throw caught;
    if (caught instanceof Error && caught.name === 'AbortError') {
      throw new AppError('GEOCODE_TIMEOUT', 'La geocodificación excedió el tiempo de espera.', 504);
    }
    logger.error(`Google Geocoding request failed: ${caught instanceof Error ? caught.message : String(caught)}`);
    throw new AppError('GEOCODE_FAILED', 'No se pudo contactar al servicio de mapas.', 502);
  } finally {
    clearTimeout(timer);
  }
}

function present(row: NonNullable<GoogleGeocodeResponse['results']>[number]): GeocodeResult {
  const lat = row.geometry?.location?.lat;
  const lng = row.geometry?.location?.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    throw new AppError('GEOCODE_FAILED', 'La respuesta de geocodificación no incluye coordenadas.', 502);
  }
  const parts = row.address_components ?? [];
  const pick = (...types: string[]) => parts.find((item) => types.some((type) => item.types.includes(type)))?.long_name ?? null;
  const locationType = row.geometry?.location_type ?? null;
  const partialMatch = row.partial_match === true;
  const reliable = !partialMatch && (locationType === 'ROOFTOP' || locationType === 'RANGE_INTERPOLATED');
  return {
    latitude: lat,
    longitude: lng,
    formattedAddress: row.formatted_address ?? null,
    department: pick('administrative_area_level_1'),
    province: pick('administrative_area_level_2'),
    district: pick('locality', 'administrative_area_level_3', 'sublocality'),
    locationType,
    partialMatch,
    reliable,
  };
}
