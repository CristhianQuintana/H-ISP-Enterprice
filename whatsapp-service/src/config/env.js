import { DEFAULT_MAX_SESSIONS, DEFAULT_PORT } from './constants.js';
import { ServiceError } from '../domain/errors.js';

export function loadEnv(source = process.env) {
  const issues = [];
  const nodeEnv = source.NODE_ENV?.trim() || 'development';
  const port = Number(source.PORT ?? DEFAULT_PORT);
  const host = source.HOST?.trim() || '127.0.0.1';
  const token = source.SERVICE_AUTH_TOKEN?.trim() ?? '';
  const logLevel = source.LOG_LEVEL?.trim() || 'info';
  const storagePath = source.SESSION_STORAGE_PATH?.trim() || './storage';
  const maxSessions = Number(source.MAX_SESSIONS ?? DEFAULT_MAX_SESSIONS);
  const eventsUrl = source.NESTJS_EVENTS_URL?.trim() || '';
  const eventsToken = source.NESTJS_EVENTS_TOKEN?.trim() || token;

  if (!Number.isInteger(port) || port < 1 || port > 65535) issues.push('PORT must be a valid TCP port.');
  if (token.length < 16) issues.push('SERVICE_AUTH_TOKEN must contain at least 16 characters.');
  if (!Number.isInteger(maxSessions) || maxSessions < 1 || maxSessions > 4) {
    issues.push('MAX_SESSIONS must be an integer between 1 and 4.');
  }

  if (issues.length > 0) {
    throw new ServiceError('INVALID_ENV', issues.join(' '), 500);
  }

  return {
    nodeEnv,
    port,
    host,
    token,
    logLevel,
    storagePath,
    maxSessions,
    eventsUrl,
    eventsToken,
  };
}
