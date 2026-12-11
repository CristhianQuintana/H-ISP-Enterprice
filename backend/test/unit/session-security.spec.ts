import { createSessionToken, hashSessionToken } from '../../src/platform/security/session-token';
import {
  isSessionIdleExpired,
  normalizeIdleTimeoutMs,
  SESSION_IDLE_TIMEOUT_MS,
} from '../../src/platform/security/session-policy';

describe('session security', () => {
  it('creates an opaque token and stores only its hash', () => {
    const first = createSessionToken();
    const second = createSessionToken();

    expect(first.token).not.toBe(first.tokenHash);
    expect(first.tokenHash).toBe(hashSessionToken(first.token));
    expect(first.token).not.toBe(second.token);
    expect(first.tokenHash).toHaveLength(64);
  });

  it('expires a session at three minutes of inactivity', () => {
    const lastActivity = new Date('2026-12-10T12:00:00.000Z');

    expect(
      isSessionIdleExpired(
        lastActivity,
        new Date(lastActivity.getTime() + SESSION_IDLE_TIMEOUT_MS - 1),
      ),
    ).toBe(false);
    expect(
      isSessionIdleExpired(
        lastActivity,
        new Date(lastActivity.getTime() + SESSION_IDLE_TIMEOUT_MS),
      ),
    ).toBe(true);
  });

  it('accepts an administrative idle timeout only inside three minutes and twenty-four hours', () => {
    expect(normalizeIdleTimeoutMs(10 * 60 * 1000)).toBe(600_000);
    expect(normalizeIdleTimeoutMs(SESSION_IDLE_TIMEOUT_MS - 1)).toBeNull();
    expect(normalizeIdleTimeoutMs(24 * 60 * 60 * 1000 + 1)).toBeNull();
  });
});
