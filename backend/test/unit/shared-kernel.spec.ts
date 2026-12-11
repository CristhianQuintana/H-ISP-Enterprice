import { InvalidEmailError, normalizeEmail } from '../../src/shared/kernel/normalize-email';
import { sanitizeErrorMessage } from '../../src/shared/kernel/sanitize-error-message';
import { resolveCorrelationId } from '../../src/shared/kernel/correlation';

describe('shared kernel', () => {
  it('normalizes a valid email and rejects malformed values', () => {
    expect(normalizeEmail('  Ana@Example.COM ')).toBe('ana@example.com');
    expect(() => normalizeEmail('ana')).toThrow(InvalidEmailError);
    expect(() => normalizeEmail(`${'a'.repeat(250)}@x.co`)).toThrow(InvalidEmailError);
  });

  it('removes credential URLs from error messages', () => {
    const error = new Error(
      'connect postgresql://db-user:db-password@127.0.0.1:5432/hisp failed and redis://:cache-password@127.0.0.1:6379 failed',
    );

    const sanitized = sanitizeErrorMessage(error);

    expect(sanitized).not.toContain('db-password');
    expect(sanitized).not.toContain('cache-password');
    expect(sanitized).toContain('[redacted-url]');
  });

  it('accepts only a UUID correlation header', () => {
    expect(resolveCorrelationId('550E8400-E29B-41D4-A716-446655440000')).toBe(
      '550e8400-e29b-41d4-a716-446655440000',
    );
    expect(resolveCorrelationId('not-a-uuid')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
