import { EnvironmentValidationError } from './environment-validation.error';
import type {
  AppConfig,
  LogLevel,
  NodeEnvironment,
  SmtpConfig,
  VerificationConfig,
} from './config.types';

const NODE_ENVIRONMENTS = new Set<NodeEnvironment>(['development', 'test', 'production']);
const LOG_LEVELS = new Set<LogLevel>(['fatal', 'error', 'warn', 'info', 'debug', 'trace']);

const ARGON2_MIN_MEMORY_COST = 19_456;
const ARGON2_MIN_TIME_COST = 2;
const ARGON2_MIN_PARALLELISM = 1;

type EnvSource = Record<string, string | undefined>;

export function parseAppConfig(source: EnvSource): AppConfig {
  const issues: string[] = [];

  const nodeEnv = readEnum(source, 'NODE_ENV', NODE_ENVIRONMENTS, issues);
  const port = readInteger(source, 'PORT', issues, { min: 1, max: 65_535 });
  const apiPrefix = readPattern(source, 'API_PREFIX', /^[a-z0-9]+$/, issues);
  const apiVersion = readPattern(source, 'API_VERSION', /^v[0-9]+$/, issues);
  const databaseUrl = readDatabaseUrl(source, issues);
  const redisUrl = readRedisUrl(source, issues);
  const corsOrigins = readCorsOrigins(source, issues);
  const logLevel = readEnum(source, 'LOG_LEVEL', LOG_LEVELS, issues);
  const trustProxy = readBoolean(source, 'TRUST_PROXY', issues);
  const rateLimitMax = readInteger(source, 'RATE_LIMIT_MAX', issues, { min: 1, max: 10_000 });
  const rateLimitWindowSeconds = readInteger(source, 'RATE_LIMIT_WINDOW_SECONDS', issues, {
    min: 1,
    max: 3_600,
  });
  const argon2 = {
    memoryCost: readInteger(source, 'ARGON2_MEMORY_COST', issues, {
      min: ARGON2_MIN_MEMORY_COST,
      max: 1_048_576,
    }),
    timeCost: readInteger(source, 'ARGON2_TIME_COST', issues, {
      min: ARGON2_MIN_TIME_COST,
      max: 20,
    }),
    parallelism: readInteger(source, 'ARGON2_PARALLELISM', issues, {
      min: ARGON2_MIN_PARALLELISM,
      max: 16,
    }),
  };
  const outbox = {
    enabled: readBoolean(source, 'OUTBOX_PUBLISHER_ENABLED', issues),
    pollIntervalMs: readInteger(source, 'OUTBOX_POLL_INTERVAL_MS', issues, {
      min: 1_000,
      max: 60_000,
    }),
    batchSize: readInteger(source, 'OUTBOX_BATCH_SIZE', issues, { min: 1, max: 100 }),
    maxAttempts: readInteger(source, 'OUTBOX_MAX_ATTEMPTS', issues, { min: 1, max: 50 }),
  };
  const smtp = readSmtp(source, issues);
  const verification = readVerification(source, issues);
  const absoluteTimeoutMinutes = readInteger(source, 'SESSION_ABSOLUTE_TIMEOUT_MINUTES', issues, {
    min: 3,
    max: 720,
  });
  const taxCredentialsKey = readTaxKey(source, issues);

  if (
    issues.length > 0 ||
    nodeEnv === undefined ||
    port === undefined ||
    apiPrefix === undefined ||
    apiVersion === undefined ||
    databaseUrl === undefined ||
    redisUrl === undefined ||
    corsOrigins === undefined ||
    logLevel === undefined ||
    trustProxy === undefined ||
    rateLimitMax === undefined ||
    rateLimitWindowSeconds === undefined ||
    argon2.memoryCost === undefined ||
    argon2.timeCost === undefined ||
    argon2.parallelism === undefined ||
    outbox.enabled === undefined ||
    outbox.pollIntervalMs === undefined ||
    outbox.batchSize === undefined ||
    outbox.maxAttempts === undefined ||
    smtp === undefined ||
    verification === undefined ||
    absoluteTimeoutMinutes === undefined
  ) {
    throw new EnvironmentValidationError(issues);
  }

  return {
    nodeEnv,
    port,
    apiPrefix,
    apiVersion,
    databaseUrl,
    redisUrl,
    corsOrigins,
    logLevel,
    trustProxy,
    rateLimitMax,
    rateLimitWindowSeconds,
    argon2: {
      memoryCost: argon2.memoryCost,
      timeCost: argon2.timeCost,
      parallelism: argon2.parallelism,
    },
    outbox: {
      enabled: outbox.enabled,
      pollIntervalMs: outbox.pollIntervalMs,
      batchSize: outbox.batchSize,
      maxAttempts: outbox.maxAttempts,
    },
    smtp,
    verification,
    session: { absoluteTimeoutMs: absoluteTimeoutMinutes * 60 * 1000 },
    factiliza: readFactiliza(source),
    googleMaps: readGoogleMaps(source),
    employeeFilesDir: source.EMPLOYEE_FILES_DIR?.trim() || 'var/employee-files',
    companyFilesDir: source.COMPANY_FILES_DIR?.trim() || 'var/company-files',
    userFilesDir: source.USER_FILES_DIR?.trim() || 'var/user-files',
    taxCredentialsKey,
    whatsappServiceUrl: source.WHATSAPP_SERVICE_URL?.trim() ?? '',
    whatsappServiceToken: source.WHATSAPP_SERVICE_TOKEN?.trim() ?? '',
  };
}

function readGoogleMaps(source: EnvSource): AppConfig['googleMaps'] {
  const timeout = Number(source.GOOGLE_MAPS_TIMEOUT_MS ?? '10000');
  return {
    backendApiKey: (source.GOOGLE_MAPS_BACKEND_API_KEY ?? '').replace(/\s+/g, '').trim(),
    timeoutMs: Number.isInteger(timeout) && timeout >= 1000 && timeout <= 30000 ? timeout : 10000,
  };
}

function readTaxKey(source: EnvSource, issues: string[]): string {
  const value = source.TAX_CREDENTIALS_KEY?.trim() ?? '';
  if (!value) {
    return '';
  }
  if (!/^[0-9a-fA-F]{64}$/.test(value)) {
    issues.push('TAX_CREDENTIALS_KEY must be 64 hexadecimal characters.');
    return '';
  }
  return value.toLowerCase();
}

function readFactiliza(source: EnvSource): AppConfig['factiliza'] {
  const timeout = Number(source.FACTILIZA_TIMEOUT_MS ?? '10000');
  // Tokens JWT no deben partirse en varias líneas del .env; colapsamos espacios/saltos por si acaso.
  const token = (source.FACTILIZA_API_TOKEN ?? '').replace(/\s+/g, '').trim();
  return {
    baseUrl: (source.FACTILIZA_API_BASE_URL?.trim() || 'https://api.factiliza.com').replace(/\/$/, ''),
    token,
    timeoutMs: Number.isInteger(timeout) && timeout >= 1000 && timeout <= 30000 ? timeout : 10000,
  };
}

function readSmtp(source: EnvSource, issues: string[]): SmtpConfig | undefined {
  const host = readRequired(source, 'SMTP_HOST', issues);
  const port = readInteger(source, 'SMTP_PORT', issues, { min: 1, max: 65_535 });
  const secure = readBoolean(source, 'SMTP_SECURE', issues);
  const user = readRequired(source, 'SMTP_USER', issues);
  const password = readRequired(source, 'SMTP_PASS', issues);
  const fromName = readRequired(source, 'SMTP_FROM_NAME', issues);
  const fromEmail = readRequired(source, 'SMTP_FROM_EMAIL', issues);
  if (
    host === undefined ||
    port === undefined ||
    secure === undefined ||
    user === undefined ||
    password === undefined ||
    fromName === undefined ||
    fromEmail === undefined
  ) {
    return undefined;
  }
  if (fromName.length > 120 || /[\r\n]/.test(fromName) || /[\r\n]/.test(fromEmail)) {
    issues.push('SMTP_FROM_NAME and SMTP_FROM_EMAIL must be single-line values.');
    return undefined;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail) || fromEmail.length > 254) {
    issues.push('SMTP_FROM_EMAIL must be an email address.');
    return undefined;
  }
  return { host, port, secure, user, password, fromName, fromEmail };
}

function readVerification(source: EnvSource, issues: string[]): VerificationConfig | undefined {
  const ttlSeconds = readInteger(source, 'VERIFICATION_CODE_TTL_SECONDS', issues, {
    min: 60,
    max: 600,
  });
  const maxAttempts = readInteger(source, 'VERIFICATION_MAX_ATTEMPTS', issues, { min: 1, max: 10 });
  const maxResends = readInteger(source, 'VERIFICATION_MAX_RESENDS', issues, { min: 0, max: 5 });
  const pepper = readRequired(source, 'VERIFICATION_CODE_PEPPER', issues);
  if (
    ttlSeconds === undefined ||
    maxAttempts === undefined ||
    maxResends === undefined ||
    pepper === undefined
  ) {
    return undefined;
  }
  if (pepper.length < 32) {
    issues.push('VERIFICATION_CODE_PEPPER must contain at least 32 characters.');
    return undefined;
  }
  return { ttlSeconds, maxAttempts, maxResends, pepper };
}

function readRequired(source: EnvSource, key: string, issues: string[]): string | undefined {
  const value = source[key];
  if (typeof value !== 'string' || value.trim() === '') {
    issues.push(`${key} is required.`);
    return undefined;
  }
  return value.trim();
}

function readEnum<T extends string>(
  source: EnvSource,
  key: string,
  allowed: Set<T>,
  issues: string[],
): T | undefined {
  const value = readRequired(source, key, issues);
  if (value === undefined) {
    return undefined;
  }
  if (!allowed.has(value as T)) {
    issues.push(`${key} must be one of: ${Array.from(allowed).join(', ')}.`);
    return undefined;
  }
  return value as T;
}

function readBoolean(source: EnvSource, key: string, issues: string[]): boolean | undefined {
  const value = readRequired(source, key, issues);
  if (value === undefined) {
    return undefined;
  }
  if (value !== 'true' && value !== 'false') {
    issues.push(`${key} must be true or false.`);
    return undefined;
  }
  return value === 'true';
}

function readInteger(
  source: EnvSource,
  key: string,
  issues: string[],
  bounds: { min: number; max: number },
): number | undefined {
  const value = readRequired(source, key, issues);
  if (value === undefined) {
    return undefined;
  }
  if (!/^[0-9]+$/.test(value)) {
    issues.push(`${key} must be an integer.`);
    return undefined;
  }
  const parsed = Number(value);
  if (parsed < bounds.min || parsed > bounds.max) {
    issues.push(`${key} must be between ${bounds.min} and ${bounds.max}.`);
    return undefined;
  }
  return parsed;
}

function readPattern(
  source: EnvSource,
  key: string,
  pattern: RegExp,
  issues: string[],
): string | undefined {
  const value = readRequired(source, key, issues);
  if (value === undefined) {
    return undefined;
  }
  if (!pattern.test(value)) {
    issues.push(`${key} has an invalid format.`);
    return undefined;
  }
  return value;
}

function readDatabaseUrl(source: EnvSource, issues: string[]): string | undefined {
  const value = readRequired(source, 'DATABASE_URL', issues);
  if (value === undefined) {
    return undefined;
  }
  return readCredentialUrl(value, 'DATABASE_URL', ['postgresql:', 'postgres:'], issues);
}

function readRedisUrl(source: EnvSource, issues: string[]): string | undefined {
  const value = readRequired(source, 'REDIS_URL', issues);
  if (value === undefined) {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    issues.push('REDIS_URL must be a valid URL.');
    return undefined;
  }
  if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') {
    issues.push('REDIS_URL must use the redis: or rediss: protocol.');
    return undefined;
  }
  if (url.password === '' || url.hostname === '') {
    issues.push('REDIS_URL must include a password and a host.');
    return undefined;
  }
  return value;
}

function readCredentialUrl(
  value: string,
  key: string,
  protocols: string[],
  issues: string[],
): string | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    issues.push(`${key} must be a valid URL.`);
    return undefined;
  }
  if (!protocols.includes(url.protocol)) {
    issues.push(`${key} must use one of these protocols: ${protocols.join(', ')}.`);
    return undefined;
  }
  if (url.username === '' || url.password === '') {
    issues.push(`${key} must include a username and a password.`);
    return undefined;
  }
  if (url.hostname === '') {
    issues.push(`${key} must include a host.`);
    return undefined;
  }
  return value;
}

function readCorsOrigins(source: EnvSource, issues: string[]): string[] | undefined {
  const value = readRequired(source, 'CORS_ORIGINS', issues);
  if (value === undefined) {
    return undefined;
  }
  if (value === '*') {
    issues.push('CORS_ORIGINS cannot be a wildcard.');
    return undefined;
  }

  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '');
  if (origins.length === 0) {
    issues.push('CORS_ORIGINS must include at least one origin.');
    return undefined;
  }

  for (const origin of origins) {
    if (origin === '*') {
      issues.push('CORS_ORIGINS cannot include a wildcard.');
      return undefined;
    }
    try {
      const url = new URL(origin);
      const protocolAllowed = url.protocol === 'https:' || url.protocol === 'http:';
      if (
        !protocolAllowed ||
        url.username !== '' ||
        url.password !== '' ||
        url.pathname !== '/' ||
        url.search !== '' ||
        url.hash !== ''
      ) {
        issues.push(`CORS origin is invalid: ${origin}.`);
        return undefined;
      }
    } catch {
      issues.push(`CORS origin is invalid: ${origin}.`);
      return undefined;
    }
  }

  return origins;
}
