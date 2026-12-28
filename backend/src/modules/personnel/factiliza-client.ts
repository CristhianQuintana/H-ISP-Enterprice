import { Logger } from '@nestjs/common';
import { AppError } from '../../shared/errors/app-error';
import { classifyFactilizaResponse, type FactilizaOutcome } from './factiliza-outcome';

export { classifyFactilizaResponse } from './factiliza-outcome';

const logger = new Logger('Factiliza');
const inflight = new Map<string, Promise<NormalizedLookup>>();

export interface NormalizedLookup {
  source: 'dni' | 'ruc';
  documentNumber: string;
  firstName: string | null;
  paternalSurname: string | null;
  maternalSurname: string | null;
  fullName: string | null;
  birthDate: string | null;
  sex: string | null;
  address: string | null;
  locationDepartment: string | null;
  locationProvince: string | null;
  locationDistrict: string | null;
  ubigeo: string | null;
  taxId: string | null;
  legalName: string | null;
  tradeName: string | null;
  taxpayerType: string | null;
  taxStatus: string | null;
  taxpayerCondition: string | null;
  retentionAgent: string | null;
  perceptionAgent: string | null;
  fuelPerceptionAgent: string | null;
  goodTaxpayer: string | null;
}

export async function lookupFactiliza(
  baseUrl: string,
  token: string,
  timeoutMs: number,
  kind: 'dni' | 'ruc',
  number: string,
): Promise<NormalizedLookup> {
  if (!token) {
    throw new AppError('LOOKUP_UNAVAILABLE', 'La consulta externa no está configurada. Puede completar el registro manualmente.', 503);
  }
  const key = `${kind}:${number}`;
  const current = inflight.get(key);
  if (current) {
    return current;
  }
  const pending = executeLookup(baseUrl, token, timeoutMs, kind, number).finally(() => {
    inflight.delete(key);
  });
  inflight.set(key, pending);
  return pending;
}

async function executeLookup(
  baseUrl: string,
  token: string,
  timeoutMs: number,
  kind: 'dni' | 'ruc',
  number: string,
): Promise<NormalizedLookup> {
  const started = Date.now();
  // Mantener la consulta original permite recibir respuestas lentas sin duplicar solicitudes.
  // El límite queda por debajo de los 30 segundos del proxy.
  const budget = Math.max(timeoutMs, Math.min(timeoutMs * 3, 28000));
  try {
    return await requestLookup(baseUrl, token, budget, kind, number);
  } catch (error) {
    if (!(error instanceof AppError) || (error.code !== 'LOOKUP_TIMEOUT' && error.code !== 'LOOKUP_UNAVAILABLE')) {
      throw error;
    }
    const remaining = budget - (Date.now() - started);
    if (remaining < 1000) {
      throw error;
    }
    logger.warn(`Reintento controlado de ${kind} después de ${error.code}.`);
    return requestLookup(baseUrl, token, remaining, kind, number);
  }
}

async function requestLookup(
  baseUrl: string,
  token: string,
  timeoutMs: number,
  kind: 'dni' | 'ruc',
  number: string,
): Promise<NormalizedLookup> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const response = await fetch(`${baseUrl}/v1/${kind}/info/${encodeURIComponent(number)}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: controller.signal,
    });
    let body: {
      success?: boolean;
      message?: string;
      data?: Record<string, unknown> | null;
    };
    try {
      body = (await response.json()) as typeof body;
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        throw error;
      }
      body = {};
    }
    const message = typeof body.message === 'string' ? body.message : '';
    const outcome = classifyFactilizaResponse(response.status, body.success === true && body.data != null, message);
    logger.log(`Consulta ${kind} http=${response.status} resultado=${outcome} duracion_ms=${Date.now() - started}`);
    if (outcome === 'ok' && body.data) {
      return kind === 'dni' ? normalizeDni(number, body.data) : normalizeRuc(number, body.data);
    }
    throw outcomeError(outcome);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    const elapsed = Date.now() - started;
    if (
      controller.signal.aborted
      || (error instanceof Error && error.name === 'AbortError')
      || (error instanceof DOMException && error.name === 'AbortError')
    ) {
      logger.warn(`Consulta ${kind} agotó el tiempo local de ${timeoutMs} ms tras ${elapsed} ms.`);
      throw new AppError('LOOKUP_TIMEOUT', 'La consulta excedió el tiempo de espera del proveedor. Puede reintentar; los datos que ya escribió se conservan.', 504);
    }
    logger.warn(`Consulta ${kind} no llegó al proveedor tras ${elapsed} ms.`);
    throw new AppError('LOOKUP_UNAVAILABLE', 'No se pudo consultar el documento. Puede completar el registro manualmente.', 503);
  } finally {
    clearTimeout(timer);
  }
}

function outcomeError(outcome: FactilizaOutcome): AppError {
  if (outcome === 'timeout') {
    return new AppError('LOOKUP_TIMEOUT', 'La consulta excedió el tiempo de espera del proveedor. Puede reintentar; los datos que ya escribió se conservan.', 504);
  }
  if (outcome === 'limited') {
    return new AppError('LOOKUP_LIMIT', 'El servicio de consulta no está disponible temporalmente.', 503);
  }
  if (outcome === 'not_found') {
    return new AppError('LOOKUP_NOT_FOUND', 'No se encontraron datos para ese documento.', 404);
  }
  if (outcome === 'unauthorized') {
    return new AppError('LOOKUP_UNAUTHORIZED', 'El servicio de consulta no está disponible. Puede completar el registro manualmente.', 503);
  }
  return new AppError('LOOKUP_UNAVAILABLE', 'No se pudo consultar el documento. Puede completar el registro manualmente.', 503);
}

function normalizeDni(number: string, data: Record<string, unknown>): NormalizedLookup {
  return {
    source: 'dni',
    documentNumber: text(data.numero) ?? number,
    firstName: text(data.nombres),
    paternalSurname: text(data.apellido_paterno),
    maternalSurname: text(data.apellido_materno),
    fullName: text(data.nombre_completo),
    birthDate: dateOnly(text(data.fecha_nacimiento)),
    sex: sexCode(text(data.sexo)),
    address: text(data.direccion),
    locationDepartment: text(data.departamento),
    locationProvince: text(data.provincia),
    locationDistrict: text(data.distrito),
    ubigeo: null,
    taxId: null,
    legalName: null,
    tradeName: null,
    taxpayerType: null,
    taxStatus: null,
    taxpayerCondition: null,
    retentionAgent: null,
    perceptionAgent: null,
    fuelPerceptionAgent: null,
    goodTaxpayer: null,
  };
}

function normalizeRuc(number: string, data: Record<string, unknown>): NormalizedLookup {
  return {
    source: 'ruc',
    documentNumber: text(data.numero) ?? number,
    firstName: null,
    paternalSurname: null,
    maternalSurname: null,
    fullName: text(data.nombre_o_razon_social),
    birthDate: null,
    sex: null,
    address: text(data.direccion),
    locationDepartment: text(data.departamento),
    locationProvince: text(data.provincia),
    locationDistrict: text(data.distrito),
    ubigeo: ubigeoCode(data),
    taxId: text(data.numero) ?? number,
    legalName: text(data.nombre_o_razon_social),
    tradeName: text(data.nombre_comercial),
    taxpayerType: text(data.tipo_contribuyente),
    taxStatus: text(data.estado),
    taxpayerCondition: text(data.condicion),
    retentionAgent: text(data.es_agente_de_retencion),
    perceptionAgent: text(data.es_agente_de_percepcion),
    fuelPerceptionAgent: text(data.es_agente_de_percepcion_combustible),
    goodTaxpayer: text(data.es_buen_contribuyente),
  };
}

function ubigeoCode(data: Record<string, unknown>): string | null {
  const sunat = text(data.ubigeo_sunat);
  if (sunat && /^\d{6}$/.test(sunat)) {
    return sunat;
  }
  const raw = data.ubigeo;
  if (typeof raw === 'string' && /^\d{6}$/.test(raw.trim())) {
    return raw.trim();
  }
  if (raw && typeof raw === 'object') {
    const parts = Object.values(raw as Record<string, unknown>).map((item) => text(item)).filter((item): item is string => item !== null);
    const complete = parts.find((item) => /^\d{6}$/.test(item));
    if (complete) {
      return complete;
    }
    const joined = parts.filter((item) => /^\d{2}$/.test(item)).join('');
    if (/^\d{6}$/.test(joined)) {
      return joined;
    }
  }
  return sunat;
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function dateOnly(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  return value;
}

function sexCode(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const normalized = value.toUpperCase();
  if (normalized.startsWith('M')) {
    return 'M';
  }
  if (normalized.startsWith('F')) {
    return 'F';
  }
  return null;
}
