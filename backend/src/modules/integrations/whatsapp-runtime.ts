import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';

export interface LiveWhatsAppState {
  connectionId: string;
  status: string;
  pairingState: string | null;
  qr: string | null;
  qrExpiresAt: string | null;
  lastError: string | null;
  phoneNumber: string | null;
}

interface ServiceStatus {
  sessionId: string;
  status: string;
  phoneNumber: string | null;
  lastError: string | null;
  qr: string | null;
  qrExpiresAt: string | null;
}

@Injectable()
export class WhatsAppRuntime {
  constructor(private readonly config: AppConfigService) {}

  snapshot(connectionId: string): LiveWhatsAppState | null {
    return this.cache.get(connectionId) ?? null;
  }

  isLive(connectionId: string): boolean {
    return this.cache.get(connectionId)?.status === 'CONNECTED';
  }

  async refresh(connectionId: string): Promise<LiveWhatsAppState> {
    const body = await this.request<ServiceStatus>('GET', `/internal/v1/sessions/${connectionId}/status`);
    const live = this.map(connectionId, body);
    this.cache.set(connectionId, live);
    return live;
  }

  async startPairing(connectionId: string): Promise<LiveWhatsAppState> {
    const body = await this.request<ServiceStatus>('POST', `/internal/v1/sessions/${connectionId}/connect`, { pairing: true });
    const live = this.map(connectionId, body);
    this.cache.set(connectionId, live);
    return live;
  }

  async reconnect(connectionId: string): Promise<LiveWhatsAppState> {
    try {
      const body = await this.request<ServiceStatus>('POST', `/internal/v1/sessions/${connectionId}/connect`, { pairing: false });
      const live = this.map(connectionId, body);
      this.cache.set(connectionId, live);
      return live;
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 409) {
        return this.startPairing(connectionId);
      }
      throw error;
    }
  }

  async disconnect(connectionId: string, logout: boolean): Promise<void> {
    const action = logout ? 'logout' : 'disconnect';
    await this.request('POST', `/internal/v1/sessions/${connectionId}/${action}`);
    this.cache.delete(connectionId);
  }

  async cancelPairing(connectionId: string): Promise<void> {
    await this.disconnect(connectionId, false);
  }

  async sendText(
    connectionId: string,
    phoneE164: string,
    body: string,
    idempotencyKey = `${connectionId}:${Date.now()}`,
  ): Promise<{ ok: boolean; retryable: boolean; providerResponse?: string; errorMessage?: string }> {
    try {
      const result = await this.request<{
        accepted: boolean;
        retryable?: boolean;
        providerMessageId: string | null;
        errorMessage: string | null;
      }>('POST', '/internal/v1/messages', {
        sessionId: connectionId,
        to: phoneE164,
        body,
        idempotencyKey,
      });
      return {
        ok: result.accepted === true && Boolean(result.providerMessageId),
        retryable: result.accepted === true ? false : result.retryable !== false,
        providerResponse: result.providerMessageId ?? undefined,
        errorMessage: result.errorMessage ?? undefined,
      };
    } catch (error) {
      const statusCode = error instanceof AppError ? error.statusCode : 503;
      return {
        ok: false,
        retryable: statusCode === 409 || statusCode === 429 || statusCode >= 500,
        errorMessage: error instanceof AppError ? error.message : 'La sesión de WhatsApp no está autenticada.',
      };
    }
  }

  async sendDocument(
    connectionId: string,
    phoneE164: string,
    body: string,
    document: { mimeType: string; fileName: string; buffer: Buffer },
    idempotencyKey = `${connectionId}:${Date.now()}`,
  ): Promise<{ ok: boolean; retryable: boolean; providerResponse?: string; errorMessage?: string }> {
    try {
      const result = await this.request<{
        accepted: boolean;
        retryable?: boolean;
        providerMessageId: string | null;
        errorMessage: string | null;
      }>('POST', '/internal/v1/messages', {
        sessionId: connectionId,
        to: phoneE164,
        body,
        idempotencyKey,
        document: {
          mimeType: document.mimeType,
          fileName: document.fileName,
          dataBase64: document.buffer.toString('base64'),
        },
      });
      return {
        ok: result.accepted === true && Boolean(result.providerMessageId),
        retryable: result.accepted === true ? false : result.retryable !== false,
        providerResponse: result.providerMessageId ?? undefined,
        errorMessage: result.errorMessage ?? undefined,
      };
    } catch (error) {
      const statusCode = error instanceof AppError ? error.statusCode : 503;
      return {
        ok: false,
        retryable: statusCode === 409 || statusCode === 429 || statusCode >= 500,
        errorMessage: error instanceof AppError ? error.message : 'La sesión de WhatsApp no está autenticada.',
      };
    }
  }

  async sendImage(
    connectionId: string,
    phoneE164: string,
    body: string,
    image: { mimeType: string; buffer: Buffer },
    idempotencyKey = `${connectionId}:${Date.now()}`,
  ): Promise<{ ok: boolean; retryable: boolean; providerResponse?: string; errorMessage?: string }> {
    try {
      const result = await this.request<{
        accepted: boolean;
        retryable?: boolean;
        providerMessageId: string | null;
        errorMessage: string | null;
      }>('POST', '/internal/v1/messages', {
        sessionId: connectionId,
        to: phoneE164,
        body,
        idempotencyKey,
        image: {
          mimeType: image.mimeType,
          dataBase64: image.buffer.toString('base64'),
        },
      });
      return {
        ok: result.accepted === true && Boolean(result.providerMessageId),
        retryable: result.accepted === true ? false : result.retryable !== false,
        providerResponse: result.providerMessageId ?? undefined,
        errorMessage: result.errorMessage ?? undefined,
      };
    } catch (error) {
      const statusCode = error instanceof AppError ? error.statusCode : 503;
      return {
        ok: false,
        retryable: statusCode === 409 || statusCode === 429 || statusCode >= 500,
        errorMessage: error instanceof AppError ? error.message : 'La sesión de WhatsApp no está autenticada.',
      };
    }
  }

  applyEvent(sessionId: string, status: string, phoneNumber: string | null, lastError: string | null) {
    const current = this.cache.get(sessionId);
    this.cache.set(sessionId, {
      connectionId: sessionId,
      status: mapCrmStatus(status),
      pairingState: status,
      qr: status === 'CONNECTED' ? null : current?.qr ?? null,
      qrExpiresAt: status === 'CONNECTED' ? null : current?.qrExpiresAt ?? null,
      lastError,
      phoneNumber,
    });
  }

  private readonly cache = new Map<string, LiveWhatsAppState>();

  private map(connectionId: string, body: ServiceStatus): LiveWhatsAppState {
    return {
      connectionId,
      status: mapCrmStatus(body.status),
      pairingState: body.status,
      qr: body.qr,
      qrExpiresAt: body.qrExpiresAt,
      lastError: body.lastError,
      phoneNumber: body.phoneNumber,
    };
  }

  private async request<T>(method: string, path: string, payload?: unknown): Promise<T> {
    const baseUrl = this.config.values.whatsappServiceUrl;
    const token = this.config.values.whatsappServiceToken;
    if (!baseUrl || !token) {
      throw new AppError('WHATSAPP_SERVICE_UNAVAILABLE', 'El servicio interno de WhatsApp no está configurado.', 503);
    }
    let response: Response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-correlation-id': getCorrelationId() ?? crypto.randomUUID(),
        },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
    } catch {
      throw new AppError('WHATSAPP_SERVICE_UNAVAILABLE', 'No se pudo contactar el servicio interno de WhatsApp.', 503);
    }
    const body = (await response.json().catch(() => ({}))) as T & { message?: string };
    if (!response.ok) {
      throw new AppError('WHATSAPP_SERVICE_ERROR', body.message ?? 'El servicio de WhatsApp rechazó la operación.', response.status);
    }
    return body;
  }
}

function mapCrmStatus(status: string): string {
  if (status === 'CONNECTED') return 'CONNECTED';
  if (status === 'ERROR') return 'ERROR';
  if (status === 'DISCONNECTED' || status === 'LOGGED_OUT') return 'DISCONNECTED';
  if (status === 'NOT_CONFIGURED') return 'PENDING';
  if (status === 'RECONNECTING') return 'CONNECTING';
  return 'CONNECTING';
}
