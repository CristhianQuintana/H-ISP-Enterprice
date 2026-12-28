import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{12,128}$/;

export const PASSWORD_POLICY_MESSAGE =
  'La contraseña debe tener entre 12 y 128 caracteres e incluir al menos una letra y un número.';

export function assertPasswordPolicy(password: string): void {
  if (typeof password !== 'string' || !PASSWORD_PATTERN.test(password)) {
    throw new Error(PASSWORD_POLICY_MESSAGE);
  }
}

export function sessionExpiresAt(createdAt: Date, absoluteTimeoutMs: number): Date {
  return new Date(createdAt.getTime() + absoluteTimeoutMs);
}

export function createVerificationCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function hashVerificationCode(pepper: string, challengeId: string, code: string): string {
  return createHmac('sha256', pepper).update(`${challengeId}.${code}`).digest('hex');
}

export const INVITATION_TTL_MS = 48 * 60 * 60 * 1000;

export function createInvitationToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashInvitationToken(pepper: string, token: string): string {
  return createHmac('sha256', pepper).update(`invitation.${token}`).digest('hex');
}

export type VerificationDecision = 'accept' | 'mismatch' | 'invalid' | 'expired' | 'locked';

export function evaluateLoginCode(input: {
  exists: boolean;
  used: boolean;
  userActive: boolean;
  expiresAt: Date;
  attemptCount: number;
  maxAttempts: number;
  now: Date;
  matches: boolean;
}): VerificationDecision {
  if (!input.exists || input.used || !input.userActive) {
    return 'invalid';
  }
  if (input.expiresAt <= input.now) {
    return 'expired';
  }
  if (input.attemptCount >= input.maxAttempts) {
    return 'locked';
  }
  return input.matches ? 'accept' : 'mismatch';
}

export function verificationCodesMatch(storedHash: string, presentedHash: string): boolean {
  const stored = Buffer.from(storedHash);
  const presented = Buffer.from(presentedHash);
  if (stored.length !== presented.length) {
    return false;
  }
  return timingSafeEqual(stored, presented);
}

export const SESSION_COOKIE = 'hisp_session';
export const CSRF_COOKIE = 'hisp_csrf';
export const CSRF_HEADER = 'x-csrf-token';
