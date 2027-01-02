import { Logger } from '@nestjs/common';
import { AppError } from '../errors/app-error';
import type { GeocodeLookup, GeocodeResult } from './geocode-types';
import { nominatimPrecision, precisionNote } from './geocode-precision';

const logger = new Logger('NominatimGeocode');
const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const USER_AGENT = 'H-ISP-Enterprise/1.0 (COTAS PERU SAC; network-nodes)';

type NominatimAddress = {
  state?: string;
  region?: string;
  province?: string;
  county?: string;
  state_district?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  city_district?: string;
  suburb?: string;
};

type NominatimHit = {
  lat?: string;
  lon?: string;
  display_name?: string;
  addresstype?: string;
  type?: string;
  address?: NominatimAddress;
};

let lastNominatimAt = 0;

export async function nominatimSuggest(address: string, timeoutMs = 10_000): Promise<GeocodeResult[]> {
  const query = address.trim();
  if (query.length < 3) return [];
  const url = new URL(`${NOMINATIM_BASE}/search`);
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('countrycodes', 'pe');
  url.searchParams.set('limit', '5');
  const rows = await requestNominatim(url, timeoutMs);
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => presentNominatim(row)).filter((row): row is GeocodeResult => row !== null);
}

export async function nominatimGeocode(address: string, timeoutMs = 10_000): Promise<GeocodeLookup> {
  const query = address.trim();
  if (!query) throw new AppError('INVALID_GEOCODE', 'Ingresa una dirección para geocodificar.', 400);
  const url = new URL(`${NOMINATIM_BASE}/search`);
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('countrycodes', 'pe');
  url.searchParams.set('limit', '5');
  const rows = await requestNominatim(url, timeoutMs);
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new AppError('GEOCODE_NOT_FOUND', 'Dirección no encontrada.', 404);
  }
  const candidates = rows.map((row) => presentNominatim(row)).filter((row): row is GeocodeResult => row !== null);
  const first = candidates[0];
  if (!first) throw new AppError('GEOCODE_FAILED', 'La respuesta de geocodificación no incluye coordenadas.', 502);
  return {
    ...first,
    ambiguous: candidates.length > 1 || !first.reliable,
    candidates,
    provider: 'openstreetmap',
    queryUsed: query,
    precisionNote: precisionNote(first),
  };
}

export async function nominatimReverse(latitude: number, longitude: number, timeoutMs = 10_000): Promise<GeocodeLookup> {
  const url = new URL(`${NOMINATIM_BASE}/reverse`);
  url.searchParams.set('lat', String(latitude));
  url.searchParams.set('lon', String(longitude));
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '1');
  const body = await requestNominatim(url, timeoutMs);
  if (!body || Array.isArray(body) || typeof body !== 'object') {
    throw new AppError('GEOCODE_NOT_FOUND', 'Dirección no encontrada.', 404);
  }
  const first = presentNominatim(body as NominatimHit);
  if (!first) throw new AppError('GEOCODE_FAILED', 'La respuesta de geocodificación no incluye coordenadas.', 502);
  return {
    ...first,
    ambiguous: !first.reliable,
    candidates: [first],
    provider: 'openstreetmap',
    queryUsed: `${latitude},${longitude}`,
    precisionNote: precisionNote(first),
  };
}

async function requestNominatim(url: URL, timeoutMs: number): Promise<unknown> {
  await waitForNominatimSlot();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
    });
    if (response.status === 429) {
      logger.warn('Nominatim query limit reached');
      throw new AppError('GEOCODE_UNAVAILABLE', 'Se alcanzó el límite de consultas.', 503);
    }
    if (response.status === 401 || response.status === 403) {
      logger.error(`Nominatim denied: HTTP ${response.status}`);
      throw new AppError('GEOCODE_UNAVAILABLE', 'Servicio de geocodificación no autorizado o mal configurado.', 503);
    }
    if (!response.ok) {
      logger.warn(`Nominatim HTTP ${response.status}`);
      throw new AppError('GEOCODE_FAILED', 'Error temporal del proveedor.', 502);
    }
    logger.log(`Nominatim HTTP ${response.status}`);
    return response.json() as Promise<unknown>;
  } catch (caught) {
    if (caught instanceof AppError) throw caught;
    if (caught instanceof Error && caught.name === 'AbortError') {
      throw new AppError('GEOCODE_TIMEOUT', 'La geocodificación excedió el tiempo de espera.', 504);
    }
    logger.error(`Nominatim request failed: ${caught instanceof Error ? caught.message : String(caught)}`);
    throw new AppError('GEOCODE_FAILED', 'No se pudo conectar con el servicio de mapas.', 502);
  } finally {
    clearTimeout(timer);
  }
}

async function waitForNominatimSlot() {
  const wait = 1100 - (Date.now() - lastNominatimAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastNominatimAt = Date.now();
}

function presentNominatim(row: NominatimHit): GeocodeResult | null {
  const latitude = Number(row.lat);
  const longitude = Number(row.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const address = row.address ?? {};
  const locationType = row.addresstype || row.type || null;
  const precision = nominatimPrecision(locationType);
  const reliable = precision === 'exact';
  return {
    latitude,
    longitude,
    formattedAddress: row.display_name ?? null,
    department: address.state || address.region || null,
    province: address.province || address.county || address.state_district || null,
    district: address.city || address.town || address.village || address.municipality || address.city_district || address.suburb || null,
    locationType,
    partialMatch: !reliable,
    reliable,
    precision,
  };
}
