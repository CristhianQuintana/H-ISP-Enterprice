/** Minimum idle timeout approved for RNF-WEB-003. Longer values are an administrative setting. */
export const SESSION_IDLE_TIMEOUT_MS = 3 * 60 * 1000;
export const SESSION_IDLE_MAX_MS = 24 * 60 * 60 * 1000;

export function isSessionIdleExpired(lastActivityAt: Date, now: Date, idleTimeoutMs = SESSION_IDLE_TIMEOUT_MS): boolean {
  return now.getTime() - lastActivityAt.getTime() >= idleTimeoutMs;
}

export function normalizeIdleTimeoutMs(value: number): number | null {
  if (!Number.isInteger(value) || value < SESSION_IDLE_TIMEOUT_MS || value > SESSION_IDLE_MAX_MS) {
    return null;
  }
  return value;
}

export function isSessionAbsoluteExpired(createdAt: Date, now: Date, absoluteTimeoutMs: number): boolean {
  if (absoluteTimeoutMs < SESSION_IDLE_TIMEOUT_MS) {
    throw new Error('Absolute session timeout cannot be shorter than the idle timeout.');
  }
  return now.getTime() - createdAt.getTime() >= absoluteTimeoutMs;
}
