import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../../config/app-config.service';
import { PasswordHasher } from '../../../platform/security/password-hasher';
import { hashSessionToken } from '../../../platform/security/session-token';
import { AppError } from '../../../shared/errors/app-error';
import { InvalidEmailError, normalizeEmail } from '../../../shared/kernel/normalize-email';
import { permissionsFor, type ActorContext } from '../domain/authorization';
import { AUDIT_CATEGORIES } from '../domain/audit-categories';
import { assertPasswordPolicy } from '../domain/security-policy';
import { SESSION_IDLE_MAX_MS, SESSION_IDLE_TIMEOUT_MS } from '../../../platform/security/session-policy';
import { IdentityRepository, type RequestMeta } from '../infrastructure/identity.repository';
import { LoginThrottle } from '../infrastructure/login-throttle';
import { SmtpMailer } from '../infrastructure/smtp-mailer';

const INVALID_CREDENTIALS = new AppError(
  'INVALID_CREDENTIALS',
  'Credenciales no válidas.',
  401,
);
const INVALID_CODE = new AppError(
  'INVALID_VERIFICATION_CODE',
  'El código no es válido o ya venció.',
  401,
);

export interface SessionPresentation {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
  };
  activeCompanyId: string | null;
  companies: ActorContext['memberships'];
  permissions: string[];
  roles: Array<{ code: string; name: string; companyId: string | null }>;
  idleTimeoutMs: number;
  absoluteTimeoutMs: number;
}

@Injectable()
export class IdentityService {
  constructor(
    private readonly repository: IdentityRepository,
    private readonly passwords: PasswordHasher,
    private readonly mailer: SmtpMailer,
    private readonly throttle: LoginThrottle,
    private readonly config: AppConfigService,
  ) {}

  async login(emailInput: string, password: string, meta: RequestMeta) {
    const email = this.email(emailInput);
    const user = await this.repository.findUserByEmail(email);
    const passwordMatches =
      user?.passwordHash !== null && user?.passwordHash !== undefined
        ? await this.passwords.verify(user.passwordHash, password)
        : false;
    if (!user || !user.isActive || user.accountStatus !== 'ACTIVE' || !passwordMatches) {
      await this.repository.recordAuthFailure(meta, user && !user.isActive ? user.id : null, 'rejected');
      await this.throttle.noteFailure(email, meta.ipAddress ?? 'unknown');
      throw INVALID_CREDENTIALS;
    }

    const verification = this.config.values.verification;
    const challenge = await this.repository.openLoginChallenge({
      userId: user.id,
      pepper: verification.pepper,
      ttlSeconds: verification.ttlSeconds,
      now: new Date(),
      meta,
    });
    try {
      await this.mailer.sendLoginCode(user.email, challenge.code, verification.ttlSeconds);
    } catch {
      await this.repository.recordAuthFailure(meta, user.id, 'mail_failed');
      throw new AppError(
        'VERIFICATION_DELIVERY_FAILED',
        'No se pudo enviar el código de verificación. Inténtelo nuevamente.',
        503,
      );
    }
    return {
      status: 'verification_required' as const,
      challengeId: challenge.challengeId,
      expiresAt: challenge.expiresAt.toISOString(),
    };
  }

  async resend(challengeId: string, meta: RequestMeta) {
    const verification = this.config.values.verification;
    const replaced = await this.repository.replaceLoginCode({
      challengeId,
      pepper: verification.pepper,
      ttlSeconds: verification.ttlSeconds,
      maxResends: verification.maxResends,
      now: new Date(),
      meta,
    });
    if (replaced === 'unavailable') {
      throw INVALID_CODE;
    }
    try {
      await this.mailer.sendLoginCode(replaced.userEmail, replaced.code, verification.ttlSeconds);
    } catch {
      throw new AppError(
        'VERIFICATION_DELIVERY_FAILED',
        'No se pudo enviar el código de verificación. Inténtelo nuevamente.',
        503,
      );
    }
    return { status: 'verification_required' as const, expiresAt: replaced.expiresAt.toISOString() };
  }

  async verify(challengeId: string, code: string, meta: RequestMeta) {
    if (!/^\d{6}$/.test(code)) {
      throw INVALID_CODE;
    }
    const verification = this.config.values.verification;
    const accepted = await this.repository.acceptLoginCode({
      challengeId,
      code,
      pepper: verification.pepper,
      maxAttempts: verification.maxAttempts,
      now: new Date(),
      absoluteTimeoutMs: this.config.values.session.absoluteTimeoutMs,
      meta,
    });
    if (!accepted.ok) {
      throw INVALID_CODE;
    }
    return {
      sessionToken: accepted.sessionToken,
      csrfToken: accepted.csrfToken,
      session: this.present(accepted.actor),
    };
  }

  async logout(sessionToken: string | undefined, meta: RequestMeta): Promise<void> {
    if (!sessionToken) {
      return;
    }
    await this.repository.revokeSession(hashSessionToken(sessionToken), new Date(), meta);
  }

  async session(actor: ActorContext): Promise<SessionPresentation> {
    const companies = await this.repository.listCompanies(actor);
    const idleTimeoutMs = await this.repository.idleTimeoutMs();
    return this.present(actor, companies.map((company) => ({
      companyId: company.id,
      legalName: company.legalName,
      tradeName: company.tradeName,
      isDefault: actor.memberships.some(
        (membership) => membership.companyId === company.id && membership.isDefault,
      ),
    })), idleTimeoutMs);
  }

  async selectCompany(actor: ActorContext, companyId: string, meta: RequestMeta) {
    const updated = await this.repository.setActiveCompany(actor, companyId, meta);
    return this.session(updated);
  }

  async listCompanies(actor: ActorContext) {
    return this.repository.listCompanies(actor);
  }

  async getCompany(actor: ActorContext, companyId: string) {
    return this.repository.getCompany(actor, companyId);
  }

  async createCompany(
    actor: ActorContext,
    input: {
      code: string;
      legalName: string;
      tradeName?: string;
      taxId?: string;
      email?: string;
      phone?: string;
      address?: string;
    },
    meta: RequestMeta,
  ) {
    try {
      return await this.repository.createCompany(actor, { ...input, code: input.code.trim().toUpperCase() }, meta);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError('DUPLICATE_COMPANY', 'El código o el RUC ya está registrado.', 409);
      }
      throw error;
    }
  }

  async deleteCompany(actor: ActorContext, companyId: string, meta: RequestMeta) {
    await this.repository.deleteCompany(actor, companyId, meta);
    return { status: 'deleted' as const };
  }

  async updateCompany(
    actor: ActorContext,
    companyId: string,
    input: {
      legalName?: string;
      tradeName?: string | null;
      taxId?: string | null;
      email?: string | null;
      phone?: string | null;
      address?: string | null;
      isActive?: boolean;
    },
    meta: RequestMeta,
  ) {
    return this.repository.updateCompany(actor, companyId, input, meta);
  }

  async listUsers(actor: ActorContext) {
    const users = await this.repository.listUsers(actor);
    return users.map((user) => ({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      isActive: user.isActive,
      accountStatus: user.accountStatus,
      activatedAt: user.activatedAt,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      companies: user.memberships.map((membership) => ({
        companyId: membership.companyId,
        legalName: membership.company.legalName,
      })),
      roles: user.roleAssignments.map((assignment) => ({
        assignmentId: assignment.id,
        code: assignment.role.code,
        name: assignment.role.name,
        companyId: assignment.companyId,
      })),
    }));
  }

  async createUser(
    actor: ActorContext,
    input: {
      firstName: string;
      lastName: string;
      email: string;
      phone?: string;
      companyId: string;
      roleCode: string;
    },
    meta: RequestMeta,
  ) {
    try {
      const user = await this.repository.createUser(
        actor,
        {
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email: this.email(input.email),
          phone: input.phone,
          companyId: input.companyId,
          roleCode: input.roleCode,
        },
        meta,
      );
      await this.deliverInvitation(actor, user.id, user.email, user.firstName, meta);
      return { id: user.id, email: user.email, accountStatus: 'PENDING_ACTIVATION' as const };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError('DUPLICATE_USER', 'Ya existe una cuenta con ese correo.', 409);
      }
      throw error;
    }
  }

  async resendInvitation(actor: ActorContext, userId: string, meta: RequestMeta) {
    const users = await this.repository.listUsers(actor);
    const user = users.find((item) => item.id === userId);
    if (!user || user.accountStatus !== 'PENDING_ACTIVATION') {
      throw new AppError('NOT_FOUND', 'No hay una invitación pendiente para esa cuenta.', 404);
    }
    await this.deliverInvitation(actor, user.id, user.email, user.firstName, meta);
    return { status: 'invitation_sent' as const };
  }

  async acceptInvitation(token: string, password: string, meta: RequestMeta) {
    assertPasswordPolicy(password);
    await this.repository.acceptInvitation(
      token,
      this.config.values.verification.pepper,
      await this.passwords.hash(password),
      new Date(),
      meta,
    );
    return { status: 'activated' as const };
  }

  async updateUser(
    actor: ActorContext,
    userId: string,
    input: { firstName?: string; lastName?: string; phone?: string | null; isActive?: boolean },
    meta: RequestMeta,
  ) {
    return this.repository.updateUser(actor, userId, input, meta);
  }

  async resetPassword(actor: ActorContext, userId: string, password: string, meta: RequestMeta) {
    assertPasswordPolicy(password);
    await this.repository.resetPassword(actor, userId, await this.passwords.hash(password), meta, new Date());
  }

  async assignCompany(actor: ActorContext, userId: string, companyId: string, meta: RequestMeta) {
    await this.repository.assignCompany(actor, userId, companyId, meta);
    return { status: 'assigned' as const };
  }

  async assignRole(actor: ActorContext, userId: string, companyId: string, roleCode: string, meta: RequestMeta) {
    await this.repository.assignRole(actor, userId, companyId, roleCode, meta);
    return { status: 'assigned' as const };
  }

  async revokeRole(actor: ActorContext, assignmentId: string, meta: RequestMeta) {
    await this.repository.revokeRole(actor, assignmentId, meta);
  }

  async listRoles() {
    const roles = await this.repository.listRoles();
    return roles.map((role) => ({
      id: role.id,
      code: role.code,
      name: role.name,
      description: role.description,
      permissions: role.permissions.filter((item) => item.isGranted).map((item) => item.permission.code),
    }));
  }

  async listAudit(actor: ActorContext, category?: string) {
    const rows = await this.repository.listAudit(actor, category);
    const counts = await this.repository.auditCategoryCounts(actor);
    return {
      categories: AUDIT_CATEGORIES.map((item) => ({ ...item, count: counts[item.code] ?? 0 })),
      items: rows.map((row) => ({
        id: row.id,
        action: row.action,
        category: row.category,
        entityType: row.entityType,
        companyId: row.companyId,
        companyName: row.company?.legalName ?? null,
        createdAt: row.createdAt,
        ipAddress: row.ipAddress,
        actorEmail: row.user?.email ?? null,
        actorName: row.user ? `${row.user.firstName} ${row.user.lastName}` : null,
        result: readResult(row.newValues),
      })),
    };
  }

  async dashboard(actor: ActorContext) {
    return this.repository.dashboardSummary(actor);
  }

  async sessionPolicy() {
    return {
      milliseconds: await this.repository.idleTimeoutMs(),
      minimumMilliseconds: SESSION_IDLE_TIMEOUT_MS,
      maximumMilliseconds: SESSION_IDLE_MAX_MS,
      absoluteTimeoutMs: this.config.values.session.absoluteTimeoutMs,
      presetsMinutes: [3, 5, 10, 60, 1440],
    };
  }

  async updateSessionPolicy(actor: ActorContext, minutes: number, meta: RequestMeta) {
    const milliseconds = await this.repository.saveIdleTimeout(actor, minutes * 60 * 1000, meta);
    return { milliseconds };
  }

  private async deliverInvitation(
    actor: ActorContext,
    userId: string,
    email: string,
    firstName: string,
    meta: RequestMeta,
  ): Promise<void> {
    const issued = await this.repository.issueInvitation(
      userId,
      this.config.values.verification.pepper,
      new Date(),
      actor.userId,
      meta,
    );
    const origin = this.config.values.corsOrigins[0];
    const activationUrl = `${origin}/activar?token=${encodeURIComponent(issued.token)}`;
    try {
      await this.mailer.sendInvitation(email, firstName, activationUrl, issued.expiresAt);
    } catch {
      throw new AppError(
        'INVITATION_DELIVERY_FAILED',
        'La cuenta quedó pendiente de activación, pero el correo no pudo enviarse. Reenvíe la invitación.',
        503,
      );
    }
  }

  present(
    actor: ActorContext,
    companies: ActorContext['memberships'] = actor.memberships,
    idleTimeoutMs = SESSION_IDLE_TIMEOUT_MS,
  ): SessionPresentation {
    return {
      user: {
        id: actor.userId,
        email: actor.email,
        firstName: actor.firstName,
        lastName: actor.lastName,
      },
      activeCompanyId: actor.activeCompanyId,
      companies,
      permissions: permissionsFor(actor, actor.activeCompanyId),
      roles: actor.grants.map((grant) => ({
        code: grant.roleCode,
        name: grant.roleName,
        companyId: grant.companyId,
      })),
      idleTimeoutMs,
      absoluteTimeoutMs: this.config.values.session.absoluteTimeoutMs,
    };
  }

  email(value: string): string {
    try {
      return normalizeEmail(value);
    } catch (error) {
      if (error instanceof InvalidEmailError) {
        throw new AppError('INVALID_EMAIL', 'El correo no es válido.', 400);
      }
      throw error;
    }
  }
}

function readResult(value: Prisma.JsonValue | null): string | null {
  if (typeof value === 'object' && value !== null && 'result' in value && typeof value.result === 'string') {
    return value.result;
  }
  return null;
}

