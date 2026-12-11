import { EnvironmentValidationError } from '../../src/config/environment-validation.error';
import { parseAppConfig } from '../../src/config/env.validation';

const validSource = {
  NODE_ENV: 'test',
  PORT: '3000',
  API_PREFIX: 'api',
  API_VERSION: 'v1',
  DATABASE_URL: 'postgresql://db-user:db-password@127.0.0.1:5432/hisp',
  REDIS_URL: 'redis://:cache-password@127.0.0.1:6379',
  CORS_ORIGINS: 'http://localhost:5173',
  LOG_LEVEL: 'info',
  TRUST_PROXY: 'false',
  RATE_LIMIT_MAX: '100',
  RATE_LIMIT_WINDOW_SECONDS: '60',
  ARGON2_MEMORY_COST: '19456',
  ARGON2_TIME_COST: '2',
  ARGON2_PARALLELISM: '1',
  OUTBOX_PUBLISHER_ENABLED: 'false',
  OUTBOX_POLL_INTERVAL_MS: '5000',
  OUTBOX_BATCH_SIZE: '20',
  OUTBOX_MAX_ATTEMPTS: '10',
  SMTP_HOST: 'smtp.example.com',
  SMTP_PORT: '587',
  SMTP_SECURE: 'false',
  SMTP_USER: 'smtp-user',
  SMTP_PASS: 'smtp-password',
  SMTP_FROM_NAME: 'H-ISP',
  SMTP_FROM_EMAIL: 'noreply@example.com',
  VERIFICATION_CODE_TTL_SECONDS: '300',
  VERIFICATION_MAX_ATTEMPTS: '5',
  VERIFICATION_MAX_RESENDS: '3',
  VERIFICATION_CODE_PEPPER: 'verification-pepper-with-32-characters',
  SESSION_ABSOLUTE_TIMEOUT_MINUTES: '480',
};

describe('parseAppConfig', () => {
  it('accepts a complete configuration', () => {
    const config = parseAppConfig(validSource);

    expect(config.port).toBe(3000);
    expect(config.corsOrigins).toEqual(['http://localhost:5173']);
    expect(config.argon2.memoryCost).toBe(19456);
    expect(config.outbox.enabled).toBe(false);
  });

  it('lists every missing required variable', () => {
    expect(() => parseAppConfig({})).toThrow(EnvironmentValidationError);
    try {
      parseAppConfig({});
    } catch (error) {
      expect(error).toBeInstanceOf(EnvironmentValidationError);
      expect((error as EnvironmentValidationError).issues.length).toBeGreaterThan(10);
    }
  });

  it('rejects wildcard CORS and weak Argon2 parameters', () => {
    expect(() => parseAppConfig({ ...validSource, CORS_ORIGINS: '*' })).toThrow(
      /cannot be a wildcard/,
    );
    expect(() => parseAppConfig({ ...validSource, ARGON2_MEMORY_COST: '1024' })).toThrow(
      /between 19456/,
    );
  });

  it('rejects database and redis URLs without credentials', () => {
    expect(() =>
      parseAppConfig({ ...validSource, DATABASE_URL: 'postgresql://127.0.0.1:5432/hisp' }),
    ).toThrow(/username and a password/);
    expect(() => parseAppConfig({ ...validSource, REDIS_URL: 'redis://127.0.0.1:6379' })).toThrow(
      /password and a host/,
    );
  });
});
