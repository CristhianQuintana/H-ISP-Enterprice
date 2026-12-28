import { createSessionToken, hashSessionToken } from '../../src/platform/security/session-token';
import {
  activeTimeoutMs,
  isAbsoluteTimeoutMinutes,
  isIdleTimeoutMinutes,
  isSessionAbsoluteExpired,
  isSessionIdleExpired,
  nearestIdleTimeoutMinutes,
  normalizeIdleTimeoutMs,
  parseSessionControlPolicy,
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
        SESSION_IDLE_TIMEOUT_MS,
      ),
    ).toBe(false);
    expect(
      isSessionIdleExpired(
        lastActivity,
        new Date(lastActivity.getTime() + SESSION_IDLE_TIMEOUT_MS),
        SESSION_IDLE_TIMEOUT_MS,
      ),
    ).toBe(true);
  });

  it('accepts an administrative idle timeout only inside three minutes and twenty-four hours', () => {
    expect(normalizeIdleTimeoutMs(10 * 60 * 1000)).toBe(600_000);
    expect(normalizeIdleTimeoutMs(SESSION_IDLE_TIMEOUT_MS - 1)).toBeNull();
    expect(normalizeIdleTimeoutMs(24 * 60 * 60 * 1000 + 1)).toBeNull();
  });

  it('enforces exclusive session policy presets', () => {
    expect(isIdleTimeoutMinutes(30)).toBe(true);
    expect(isIdleTimeoutMinutes(3)).toBe(false);
    expect(isAbsoluteTimeoutMinutes(480)).toBe(true);
    expect(isAbsoluteTimeoutMinutes(90)).toBe(false);
    expect(activeTimeoutMs({
      sessionPolicy: 'IDLE_TIMEOUT',
      idleTimeoutMinutes: 30,
      absoluteTimeoutMinutes: 480,
    })).toBe(30 * 60_000);
    expect(activeTimeoutMs({
      sessionPolicy: 'ABSOLUTE_TIMEOUT',
      idleTimeoutMinutes: 30,
      absoluteTimeoutMinutes: 480,
    })).toBe(480 * 60_000);
  });

  it('expires absolute sessions from creation time regardless of activity', () => {
    const createdAt = new Date('2026-12-10T08:00:00.000Z');
    expect(isSessionAbsoluteExpired(createdAt, new Date('2026-12-10T15:59:59.000Z'), 8 * 60 * 60 * 1000)).toBe(false);
    expect(isSessionAbsoluteExpired(createdAt, new Date('2026-12-10T16:00:00.000Z'), 8 * 60 * 60 * 1000)).toBe(true);
  });

  it('maps legacy idle milliseconds to the nearest approved preset', () => {
    expect(nearestIdleTimeoutMinutes(3 * 60_000)).toBe(15);
    expect(nearestIdleTimeoutMinutes(25 * 60_000)).toBe(30);
    expect(parseSessionControlPolicy({
      sessionPolicy: 'ABSOLUTE_TIMEOUT',
      idleTimeoutMinutes: 30,
      absoluteTimeoutMinutes: 1440,
    }).sessionPolicy).toBe('ABSOLUTE_TIMEOUT');
  });
});
