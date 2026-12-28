import { GENERAL_ADMINISTRATOR_ROLE } from '../../src/modules/identity/domain/access-catalog';
import {
  canAccessCompany,
  hasPermission,
  permissionsFor,
  type ActorContext,
} from '../../src/modules/identity/domain/authorization';
import {
  assertPasswordPolicy,
  createVerificationCode,
  evaluateLoginCode,
  hashVerificationCode,
  verificationCodesMatch,
} from '../../src/modules/identity/domain/security-policy';
import {
  isSessionAbsoluteExpired,
  isSessionIdleExpired,
  SESSION_IDLE_TIMEOUT_MS,
} from '../../src/platform/security/session-policy';

const now = new Date('2026-12-10T12:00:00.000Z');

function actor(partial: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: 'user-1',
    email: 'admin@example.com',
    firstName: 'Ada',
    lastName: 'Admin',
    sessionId: 'session-1',
    activeCompanyId: 'company-a',
    memberships: [
      { companyId: 'company-a', legalName: 'Empresa A', tradeName: null, isDefault: true },
    ],
    grants: [
      {
        assignmentId: 'assignment-1',
        roleCode: 'administrator',
        roleName: 'Administrador',
        companyId: 'company-a',
        permissions: ['users.view', 'users.manage'],
      },
    ],
    ...partial,
  };
}

describe('identity authorization', () => {
  it('allows a company administrator only inside the assigned company', () => {
    const current = actor();
    expect(hasPermission(current, 'users.manage', 'company-a')).toBe(true);
    expect(hasPermission(current, 'users.manage', 'company-b')).toBe(false);
    expect(canAccessCompany(current, 'company-b')).toBe(false);
  });

  it('gives the general administrator corporate scope without granting it to a company administrator', () => {
    const general = actor({
      grants: [
        {
          assignmentId: 'assignment-2',
          roleCode: GENERAL_ADMINISTRATOR_ROLE,
          roleName: 'Administrador general',
          companyId: null,
          permissions: ['companies.manage', 'access.manage'],
        },
      ],
    });
    expect(canAccessCompany(general, 'company-b')).toBe(true);
    expect(permissionsFor(general, 'company-b')).toContain('access.manage');
    expect(permissionsFor(actor(), null)).not.toContain('access.manage');
  });
});

describe('verification codes', () => {
  it('accepts the matching code once and rejects expiry, reuse, mismatch and attempt limits', () => {
    const code = createVerificationCode();
    const challengeId = '4f2c1c8e-6a1d-4a3e-9d2b-0c6e5a7b8d91';
    const pepper = 'verification-pepper-with-32-characters';
    const hash = hashVerificationCode(pepper, challengeId, code);
    expect(verificationCodesMatch(hash, hashVerificationCode(pepper, challengeId, code))).toBe(true);
    expect(verificationCodesMatch(hash, hashVerificationCode(pepper, challengeId, '000000'))).toBe(false);

    const base = {
      exists: true,
      used: false,
      userActive: true,
      expiresAt: new Date(now.getTime() + 60_000),
      attemptCount: 0,
      maxAttempts: 5,
      now,
    };
    expect(evaluateLoginCode({ ...base, matches: true })).toBe('accept');
    expect(evaluateLoginCode({ ...base, matches: false })).toBe('mismatch');
    expect(evaluateLoginCode({ ...base, matches: true, used: true })).toBe('invalid');
    expect(evaluateLoginCode({ ...base, matches: true, userActive: false })).toBe('invalid');
    expect(
      evaluateLoginCode({ ...base, matches: true, expiresAt: new Date(now.getTime() - 1) }),
    ).toBe('expired');
    expect(evaluateLoginCode({ ...base, matches: true, attemptCount: 5 })).toBe('locked');
  });

  it('binds the hash to the challenge', () => {
    const pepper = 'verification-pepper-with-32-characters';
    const left = hashVerificationCode(pepper, 'challenge-a', '123456');
    const right = hashVerificationCode(pepper, 'challenge-b', '123456');
    expect(left).not.toBe(right);
  });
});

describe('session and password policy', () => {
  it('expires an idle session at three minutes and keeps the absolute timeout as a separate ceiling', () => {
    const createdAt = new Date(now.getTime() - 60 * 60 * 1000);
    const lastActivityAt = new Date(now.getTime() - SESSION_IDLE_TIMEOUT_MS);
    expect(isSessionIdleExpired(lastActivityAt, now, SESSION_IDLE_TIMEOUT_MS)).toBe(true);
    expect(isSessionIdleExpired(new Date(now.getTime() - SESSION_IDLE_TIMEOUT_MS + 1), now, SESSION_IDLE_TIMEOUT_MS)).toBe(false);
    expect(isSessionAbsoluteExpired(createdAt, now, 8 * 60 * 60 * 1000)).toBe(false);
    expect(isSessionAbsoluteExpired(createdAt, now, 30 * 60 * 1000)).toBe(true);
  });

  it('requires a long password with a letter and a number', () => {
    expect(() => assertPasswordPolicy('short')).toThrow(/12 y 128/);
    expect(() => assertPasswordPolicy('contrasenalarga')).toThrow(/12 y 128/);
    expect(() => assertPasswordPolicy('ClaveSegura123')).not.toThrow();
  });
});
