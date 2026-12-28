/** Política institucional de control de sesiones (un solo mecanismo activo). */

export type SessionPolicyMode = 'IDLE_TIMEOUT' | 'ABSOLUTE_TIMEOUT';

export const IDLE_TIMEOUT_MINUTES = [15, 30, 60, 120, 240, 1440] as const;
export const ABSOLUTE_TIMEOUT_MINUTES = [60, 240, 480, 720, 1440, 10080, 43200] as const;

export type IdleTimeoutMinutes = (typeof IDLE_TIMEOUT_MINUTES)[number];
export type AbsoluteTimeoutMinutes = (typeof ABSOLUTE_TIMEOUT_MINUTES)[number];

export interface SessionControlPolicy {
  sessionPolicy: SessionPolicyMode;
  idleTimeoutMinutes: IdleTimeoutMinutes;
  absoluteTimeoutMinutes: AbsoluteTimeoutMinutes;
}

/** Compatibilidad con el piso histórico de 3 minutos usado en pruebas y despliegues previos. */
export const SESSION_IDLE_TIMEOUT_MS = 3 * 60 * 1000;
export const SESSION_IDLE_MAX_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_SESSION_CONTROL_POLICY: SessionControlPolicy = {
  sessionPolicy: 'IDLE_TIMEOUT',
  idleTimeoutMinutes: 30,
  absoluteTimeoutMinutes: 480,
};

export function isSessionIdleExpired(lastActivityAt: Date, now: Date, idleTimeoutMs: number): boolean {
  return now.getTime() - lastActivityAt.getTime() >= idleTimeoutMs;
}

export function isSessionAbsoluteExpired(createdAt: Date, now: Date, absoluteTimeoutMs: number): boolean {
  return now.getTime() - createdAt.getTime() >= absoluteTimeoutMs;
}

export function activeTimeoutMs(policy: SessionControlPolicy): number {
  return policy.sessionPolicy === 'IDLE_TIMEOUT'
    ? policy.idleTimeoutMinutes * 60_000
    : policy.absoluteTimeoutMinutes * 60_000;
}

export function normalizeIdleTimeoutMs(value: number): number | null {
  if (!Number.isInteger(value) || value < SESSION_IDLE_TIMEOUT_MS || value > SESSION_IDLE_MAX_MS) {
    return null;
  }
  return value;
}

export function isIdleTimeoutMinutes(value: number): value is IdleTimeoutMinutes {
  return (IDLE_TIMEOUT_MINUTES as readonly number[]).includes(value);
}

export function isAbsoluteTimeoutMinutes(value: number): value is AbsoluteTimeoutMinutes {
  return (ABSOLUTE_TIMEOUT_MINUTES as readonly number[]).includes(value);
}

export function parseSessionControlPolicy(raw: unknown): SessionControlPolicy {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SESSION_CONTROL_POLICY };
  }
  const row = raw as Record<string, unknown>;
  const mode = row.sessionPolicy === 'ABSOLUTE_TIMEOUT' ? 'ABSOLUTE_TIMEOUT' : 'IDLE_TIMEOUT';
  const idle = Number(row.idleTimeoutMinutes);
  const absolute = Number(row.absoluteTimeoutMinutes);
  return {
    sessionPolicy: mode,
    idleTimeoutMinutes: isIdleTimeoutMinutes(idle) ? idle : DEFAULT_SESSION_CONTROL_POLICY.idleTimeoutMinutes,
    absoluteTimeoutMinutes: isAbsoluteTimeoutMinutes(absolute)
      ? absolute
      : DEFAULT_SESSION_CONTROL_POLICY.absoluteTimeoutMinutes,
  };
}

/** Mapea un valor legado en milisegundos al preset de inactividad más cercano permitido. */
export function nearestIdleTimeoutMinutes(milliseconds: number): IdleTimeoutMinutes {
  const minutes = Math.round(milliseconds / 60_000);
  let best: IdleTimeoutMinutes = DEFAULT_SESSION_CONTROL_POLICY.idleTimeoutMinutes;
  let distance = Number.POSITIVE_INFINITY;
  for (const option of IDLE_TIMEOUT_MINUTES) {
    const delta = Math.abs(option - minutes);
    if (delta < distance) {
      best = option;
      distance = delta;
    }
  }
  return best;
}
