export const SCHEMA_VERSION = '1';
export const SERVICE_NAME = 'whatsapp-service';
export const DEFAULT_PORT = 3010;
export const DEFAULT_MAX_SESSIONS = 4;
export const QR_TTL_MS = 60_000;
export const PAIRING_TTL_MS = 180_000;
export const MAX_RECONNECT_ATTEMPTS = 3;
export const RECONNECT_DELAY_MS = 5_000;
export const RECONNECT_MAX_DELAY_MS = 60_000;
export const SESSION_ID_PATTERN = /^[A-Za-z0-9._-]{3,80}$/;
export const E164_PATTERN = /^\+[1-9]\d{7,14}$/;

export const SESSION_STATUSES = Object.freeze([
  'NOT_CONFIGURED',
  'DISCONNECTED',
  'CONNECTING',
  'QR_REQUIRED',
  'AUTHENTICATING',
  'CONNECTED',
  'RECONNECTING',
  'LOGGED_OUT',
  'ERROR',
]);
