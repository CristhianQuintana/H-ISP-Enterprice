import { timingSafeEqual } from 'node:crypto';
import { ServiceError } from '../../domain/errors.js';

export function assertServiceAuth(header, expectedToken) {
  const value = Array.isArray(header) ? header[0] : header;
  const token = typeof value === 'string' && value.startsWith('Bearer ') ? value.slice(7).trim() : '';
  if (!token || !safeEqual(token, expectedToken)) {
    throw new ServiceError('UNAUTHENTICATED', 'La solicitud interna no está autenticada.', 401);
  }
}

function safeEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
