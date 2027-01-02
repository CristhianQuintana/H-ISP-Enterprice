import { Logger } from '@nestjs/common';
import { AppError } from '../errors/app-error';
import { buildGeocodeQueries, buildSuggestQueries } from './address-query';
import type { GeocodeContext, GeocodeLookup, GeocodeResult } from './geocode-types';
import { precisionNote } from './geocode-precision';
import { nominatimGeocode, nominatimReverse, nominatimSuggest } from './nominatim-geocode';

export type { GeocodeLookup, GeocodeResult };

const logger = new Logger('GoogleMaps');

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
  context: Omit<GeocodeContext, 'address'> = {},
): Promise<GeocodeLookup> {
  const queries = buildGeocodeQueries({ address, ...context });
  if (queries.length === 0) throw new AppError('INVALID_GEOCODE', 'Ingresa una dirección para geocodificar.', 400);
  let googleUnavailable = false;
  for (const query of queries) {
    if (!googleUnavailable) {
      try {
        assertKey(apiKey);
        logger.log(`Geocode google query="${query}"`);
        const hit = await requestGoogleQuery(apiKey, query, timeoutMs);
        logger.log(`Geocode google query="${query}" results=${hit.candidates.length} precision=${hit.precision}`);
        return hit;
      } catch (caught) {
        if (caught instanceof AppError && caught.code === 'GEOCODE_NOT_FOUND') {
          logger.warn(`Geocode google query="${query}" status=ZERO_RESULTS`);
          try {
            logger.log(`Geocode nominatim query="${query}"`);
            const hit = await nominatimGeocode(query, timeoutMs);
            logger.log(`Geocode nominatim query="${query}" results=${hit.candidates.length} precision=${hit.precision}`);
            return hit;
          } catch (osmCaught) {
            if (osmCaught instanceof AppError && osmCaught.code === 'GEOCODE_NOT_FOUND') {
              logger.warn(`Geocode nominatim query="${query}" results=0`);
              continue;
            }
            throw osmCaught;
          }
        }
        if (!shouldFallback(caught)) throw caught;
        googleUnavailable = true;
        logger.warn(`Google Geocoding unavailable (${caught instanceof AppError ? caught.code : 'unknown'}); using OpenStreetMap fallback`);
      }
    }
    try {
      logger.log(`Geocode nominatim query="${query}"`);
      const hit = await nominatimGeocode(query, timeoutMs);
      logger.log(`Geocode nominatim query="${query}" results=${hit.candidates.length} precision=${hit.precision}`);
      return hit;
    } catch (caught) {
      if (caught instanceof AppError && caught.code === 'GEOCODE_NOT_FOUND') {
        logger.warn(`Geocode nominatim query="${query}" results=0`);
        continue;
      }
      throw caught;
    }
  }
  throw new AppError(
    'GEOCODE_NOT_FOUND',
    'No se encontró una coincidencia exacta. Prueba con otra forma de escribir la dirección o selecciona el punto directamente en el mapa.',
    404,
  );
}

async function requestGoogleQuery(apiKey: string, query: string, timeoutMs: number) {
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('address', query);
  url.searchParams.set('language', 'es');
  url.searchParams.set('region', 'pe');
  url.searchParams.set('components', 'country:PE');
  url.searchParams.set('key', apiKey);
  return requestGeocode(url, timeoutMs);
}

export async function suggestAddresses(
  apiKey: string,
  context: GeocodeContext,
  timeoutMs = 10_000,
): Promise<GeocodeResult[]> {
  const queries = buildSuggestQueries(context);
  if (queries.length === 0) return [];
  let googleUnavailable = false;
  for (const query of queries) {
    if (!googleUnavailable) {
      try {
        assertKey(apiKey);
        const hit = await requestGoogleQuery(apiKey, query, timeoutMs);
        if (hit.candidates.length) return hit.candidates;
      } catch (caught) {
        if (!(caught instanceof AppError && caught.code === 'GEOCODE_NOT_FOUND')) {
          if (!shouldFallback(caught) && !(caught instanceof AppError && caught.code === 'MAPS_NOT_CONFIGURED')) throw caught;
          googleUnavailable = true;
          logger.warn(`Address suggest fallback query="${query}"`);
        }
      }
    }
    const items = await nominatimSuggest(query, timeoutMs);
    if (items.length) return items;
  }
  return [];
}

export async function reverseGeocode(
  apiKey: string,
  latitude: number,
  longitude: number,
  timeoutMs = 10_000,
): Promise<GeocodeLookup> {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new AppError('INVALID_GEOCODE', 'La latitud debe estar entre -90 y 90.', 400);
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new AppError('INVALID_GEOCODE', 'La longitud debe estar entre -180 y 180.', 400);
  }
  try {
    assertKey(apiKey);
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.set('latlng', `${latitude},${longitude}`);
    url.searchParams.set('language', 'es');
    url.searchParams.set('key', apiKey);
    return await requestGeocode(url, timeoutMs);
  } catch (caught) {
    if (!shouldFallback(caught)) throw caught;
    logger.warn(`Google reverse geocoding unavailable (${caught instanceof AppError ? caught.code : 'unknown'}); using OpenStreetMap fallback`);
    return nominatimReverse(latitude, longitude, timeoutMs);
  }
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
    logger.log(`Google Geocoding HTTP ${response.status} providerStatus=${body.status} results=${body.results?.length ?? 0}`);
    if (body.status === 'OK' && body.results?.[0]) {
      const candidates = body.results.slice(0, 5).map((row) => present(row));
      const first = candidates[0];
      if (!first) throw new AppError('GEOCODE_FAILED', 'La respuesta de geocodificación no incluye coordenadas.', 502);
      const ambiguous = candidates.length > 1 || !first.reliable;
      return {
        ...first,
        ambiguous,
        candidates,
        provider: 'google',
        queryUsed: url.searchParams.get('address') || url.searchParams.get('latlng') || '',
        precisionNote: precisionNote(first),
      };
    }
    if (body.status === 'ZERO_RESULTS') {
      throw new AppError('GEOCODE_NOT_FOUND', 'Dirección no encontrada.', 404);
    }
    if (body.status === 'OVER_QUERY_LIMIT' || body.status === 'RESOURCE_EXHAUSTED') {
      logger.warn(`Google Geocoding quota/limit: ${body.status}`);
      throw new AppError('GEOCODE_UNAVAILABLE', 'Se alcanzó el límite de consultas.', 503);
    }
    if (body.status === 'REQUEST_DENIED') {
      logger.error(`Google Geocoding denied: ${body.error_message ?? body.status}`);
      throw new AppError('GEOCODE_UNAVAILABLE', 'Servicio de geocodificación no autorizado o mal configurado.', 503);
    }
    logger.warn(`Google Geocoding status=${body.status} message=${body.error_message ?? ''}`);
    throw new AppError('GEOCODE_FAILED', 'Error temporal del proveedor.', 502);
  } catch (caught) {
    if (caught instanceof AppError) throw caught;
    if (caught instanceof Error && caught.name === 'AbortError') {
      throw new AppError('GEOCODE_TIMEOUT', 'La geocodificación excedió el tiempo de espera.', 504);
    }
    logger.error(`Google Geocoding request failed: ${caught instanceof Error ? caught.message : String(caught)}`);
    throw new AppError('GEOCODE_FAILED', 'No se pudo conectar con el servicio de mapas.', 502);
  } finally {
    clearTimeout(timer);
  }
}

function shouldFallback(caught: unknown) {
  return caught instanceof AppError && (caught.code === 'GEOCODE_UNAVAILABLE' || caught.code === 'MAPS_NOT_CONFIGURED' || caught.code === 'GEOCODE_FAILED' || caught.code === 'GEOCODE_TIMEOUT');
}

export { precisionNote };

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
    precision: reliable ? 'exact' : locationType === 'GEOMETRIC_CENTER' ? 'street' : 'approximate',
  };
}
