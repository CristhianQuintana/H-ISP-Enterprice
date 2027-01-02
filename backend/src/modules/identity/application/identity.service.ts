import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../../config/app-config.service';
import { PasswordHasher } from '../../../platform/security/password-hasher';
import { hashSessionToken } from '../../../platform/security/session-token';
import { detectImage } from '../../personnel/employee-photo';
import { lookupFactiliza } from '../../personnel/factiliza-client';
import { AppError } from '../../../shared/errors/app-error';
import { InvalidEmailError, normalizeEmail } from '../../../shared/kernel/normalize-email';
import { ACCESS_MODULES, ACCESS_PERMISSIONS, expandLegacyPermissions, permissionLabel } from '../domain/access-catalog';
import { canAccessCompany, hasPermission, permissionsFor, type ActorContext } from '../domain/authorization';
import { AUDIT_CATEGORIES, auditCategory } from '../domain/audit-categories';
import { AUDIT_EVENT_TYPES, auditChanges, describeOrigin, entityLabel, presentAction, resultOf, severityOf } from '../domain/audit-view';
import { auditExportFileName, buildAuditExportFile } from './audit-export';
import { assertPasswordPolicy, INVITATION_TTL_MS, PASSWORD_POLICY_MESSAGE } from '../domain/security-policy';
import { resolveRegistrationCompanies, type RegistrationInput } from '../domain/user-registration';
import {
  ABSOLUTE_TIMEOUT_MINUTES,
  IDLE_TIMEOUT_MINUTES,
  activeTimeoutMs,
  isAbsoluteTimeoutMinutes,
  isIdleTimeoutMinutes,
  type SessionControlPolicy,
  type SessionPolicyMode,
} from '../../../platform/security/session-policy';
import {
  DEFAULT_PLATFORM_PREFERENCES,
  PLATFORM_LANGUAGE_OPTIONS,
  PLATFORM_TIMEZONE_OPTIONS,
  isSupportedLanguage,
  isSupportedTimeZone,
  timezoneLabel,
  type PlatformLanguage,
  type PlatformPreferences,
} from '../../../platform/settings/platform-preferences';
import { IdentityRepository, type RequestMeta } from '../infrastructure/identity.repository';
import { MobileAccessService } from './mobile-access.service';
import { encryptSecret } from '../infrastructure/secret-box';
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
    photoUpdatedAt: string | null;
  };
  activeCompanyId: string | null;
  companies: ActorContext['memberships'];
  permissions: string[];
  roles: Array<{ code: string; name: string; companyId: string | null }>;
  sessionPolicy: SessionPolicyMode;
  idleTimeoutMs: number;
  absoluteTimeoutMs: number;
  sessionTimeoutMs: number;
  timezone: string;
  language: PlatformLanguage;
  internalNotificationsEnabled: boolean;
  mobileApp: Awaited<ReturnType<MobileAccessService['sessionContext']>>;
}

@Injectable()
export class IdentityService {
  constructor(
    private readonly repository: IdentityRepository,
    private readonly passwords: PasswordHasher,
    private readonly mailer: SmtpMailer,
    private readonly throttle: LoginThrottle,
    private readonly config: AppConfigService,
    private readonly mobile: MobileAccessService,
  ) {}

  async login(
    input: { email?: string; dni?: string; password: string; device?: { installId: string; platform: string; model?: string; appVersion?: string; macAddress?: string } },
    meta: RequestMeta,
  ) {
    if (meta.client === 'mobile') {
      return this.loginMobile(input, meta);
    }
    if (!input.email) {
      throw new AppError('INVALID_CREDENTIALS', 'Credenciales no válidas.', 401);
    }
    const email = this.email(input.email);
    const password = input.password;
    const user = await this.repository.findUserByEmail(email);
    const passwordMatches =
      user?.passwordHash !== null && user?.passwordHash !== undefined
        ? await this.passwords.verify(user.passwordHash, password)
        : false;
    if (!user || !passwordMatches) {
      await this.repository.recordAuthFailure(meta, user && !user.isActive ? user.id : null, 'rejected');
      await this.throttle.noteFailure(email, meta.ipAddress ?? 'unknown');
      throw INVALID_CREDENTIALS;
    }
    if (!user.isActive || user.accountStatus !== 'ACTIVE') {
      await this.repository.recordAuthFailure(meta, user.id, 'rejected');
      throw new AppError('ACCOUNT_INACTIVE', 'Su cuenta se encuentra inactiva.', 403);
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

  private async loginMobile(
    input: { dni?: string; password: string; device?: { installId: string; platform: string; model?: string; appVersion?: string; macAddress?: string } },
    meta: RequestMeta,
  ) {
    const dni = input.dni?.trim() ?? '';
    if (!/^\d{8}$/.test(dni)) {
      throw new AppError('INVALID_DNI', 'El DNI debe tener 8 dígitos.', 400);
    }
    const matches = await this.repository.findUsersByDni(dni);
    if (matches.length === 0) {
      await this.throttle.noteFailure(dni, meta.ipAddress ?? 'unknown');
      throw new AppError('DNI_NOT_REGISTERED', 'El DNI ingresado no está registrado.', 401);
    }
    if (matches.length > 1) {
      throw new AppError('DNI_AMBIGUOUS', 'Este DNI está vinculado a más de una cuenta. Comunícate con el administrador.', 409);
    }
    const user = matches[0];
    if (!user) {
      throw new AppError('DNI_NOT_REGISTERED', 'El DNI ingresado no está registrado.', 401);
    }
    if (!user.isActive || user.accountStatus !== 'ACTIVE') {
      await this.repository.recordAuthFailure(meta, user.id, 'rejected');
      throw new AppError('ACCOUNT_DISABLED', 'Tu cuenta se encuentra desactivada. Comunícate con el administrador.', 403);
    }
    const passwordMatches =
      user.passwordHash !== null && user.passwordHash !== undefined
        ? await this.passwords.verify(user.passwordHash, input.password)
        : false;
    if (!passwordMatches) {
      await this.repository.recordAuthFailure(meta, user.id, 'rejected');
      await this.throttle.noteFailure(dni, meta.ipAddress ?? 'unknown');
      throw new AppError('INVALID_CREDENTIALS', 'Credenciales incorrectas.', 401);
    }
    await this.mobile.assertAppLoginAllowed(user.id, meta);
    if (!input.device) {
      throw new AppError('DEVICE_REQUIRED', 'La aplicación debe identificar el dispositivo para iniciar sesión.', 400);
    }
    const policy = await this.repository.getSessionControlPolicy();
    const sessionTimeoutMs = activeTimeoutMs(policy);
    const opened = await this.repository.openPasswordSession({
      userId: user.id,
      now: new Date(),
      sessionTimeoutMs,
      meta,
    });
    try {
      await this.mobile.bindOnLogin(opened.actor, input.device, meta);
    } catch (error) {
      await this.repository.revokeSession(hashSessionToken(opened.sessionToken), new Date(), meta);
      throw error;
    }
    return {
      status: 'authenticated' as const,
      sessionToken: opened.sessionToken,
      csrfToken: opened.csrfToken,
      cookieMaxAgeSeconds: Math.floor(sessionTimeoutMs / 1000),
      session: await this.presentSession(opened.actor, opened.actor.memberships, policy),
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

  async verify(
    challengeId: string,
    code: string,
    meta: RequestMeta,
    device?: { installId: string; platform: string; model?: string; appVersion?: string; macAddress?: string },
  ) {
    if (!/^\d{6}$/.test(code)) {
      throw INVALID_CODE;
    }
    const verification = this.config.values.verification;
    const policy = await this.repository.getSessionControlPolicy();
    const sessionTimeoutMs = activeTimeoutMs(policy);
    const accepted = await this.repository.acceptLoginCode({
      challengeId,
      code,
      pepper: verification.pepper,
      maxAttempts: verification.maxAttempts,
      now: new Date(),
      sessionTimeoutMs,
      meta,
    });
    if (!accepted.ok) {
      throw INVALID_CODE;
    }
    try {
      if (meta.client === 'mobile') {
        if (!device) {
          throw new AppError('DEVICE_REQUIRED', 'La aplicación debe identificar el dispositivo para iniciar sesión.', 400);
        }
        await this.mobile.bindOnLogin(accepted.actor, device, meta);
      }
    } catch (error) {
      await this.repository.revokeSession(hashSessionToken(accepted.sessionToken), new Date(), meta);
      throw error;
    }
    return {
      sessionToken: accepted.sessionToken,
      csrfToken: accepted.csrfToken,
      cookieMaxAgeSeconds: Math.floor(sessionTimeoutMs / 1000),
      session: await this.presentSession(accepted.actor, accepted.actor.memberships, policy),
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
    const policy = await this.repository.getSessionControlPolicy();
    const photoUpdatedAt = await this.repository.accountPhotoUpdatedAt(actor.userId);
    return this.presentSession(actor, companies.map((company) => ({
      companyId: company.id,
      legalName: company.legalName,
      tradeName: company.tradeName,
      isDefault: actor.memberships.some(
        (membership) => membership.companyId === company.id && membership.isDefault,
      ),
    })), policy, photoUpdatedAt);
  }

  private async presentSession(
    actor: ActorContext,
    companies: ActorContext['memberships'],
    policy: SessionControlPolicy,
    photoUpdatedAt: string | null = null,
  ): Promise<SessionPresentation> {
    const preferences = await this.repository.getPlatformPreferences();
    const internalNotificationsEnabled = await this.repository.internalNotificationsEnabled(actor.userId);
    return {
      ...this.present(actor, companies, policy, photoUpdatedAt, preferences, internalNotificationsEnabled),
      mobileApp: await this.mobile.sessionContext(actor),
    };
  }

  async selectCompany(actor: ActorContext, companyId: string, meta: RequestMeta) {
    const updated = await this.repository.setActiveCompany(actor, companyId, meta);
    return this.session(updated);
  }

  async listCompanies(actor: ActorContext) {
    const companies = await this.repository.listCompanies(actor);
    return companies.map((company) => presentCompany(company));
  }

  async companyDirectory(actor: ActorContext, query: { page: number; pageSize: number; search?: string; status?: string }) {
    const page = Number.isInteger(query.page) && query.page >= 0 ? query.page : 0;
    const pageSize = query.pageSize === 20 || query.pageSize === 50 ? query.pageSize : 10;
    const active = query.status === 'active' ? true : query.status === 'inactive' ? false : undefined;
    const result = await this.repository.companyDirectory(actor, { page, pageSize, search: query.search, active });
    return { items: result.items.map((company) => presentCompany(company)), total: result.total, page, pageSize, indicators: result.indicators };
  }

  async getCompany(actor: ActorContext, companyId: string) {
    return presentCompany(await this.repository.getCompany(actor, companyId));
  }

  async createCompany(
    actor: ActorContext,
    input: {
      code?: string;
      legalName: string;
      tradeName?: string;
      taxId?: string;
      email?: string;
      phone?: string;
      address?: string;
      ubigeo?: string;
      locationDepartment?: string;
      locationProvince?: string;
      locationDistrict?: string;
      taxpayerStatus?: string;
      taxpayerCondition?: string;
      taxpayerType?: string;
      retentionAgent?: string | null;
      perceptionAgent?: string | null;
      fuelPerceptionAgent?: string | null;
      goodTaxpayer?: string | null;
      isActive?: boolean;
    },
    meta: RequestMeta,
  ) {
    const requested = input.code?.trim().toUpperCase();
    let code = requested || await this.repository.nextCompanyCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const company = await this.repository.createCompany(actor, { ...normalizeCompany(input), code }, meta);
        return presentCompany(company);
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          const target = Array.isArray(error.meta?.target) ? error.meta.target.join(' ') : String(error.meta?.target ?? '');
          if (!requested && target.includes('code') && attempt < 4) {
            code = await this.repository.nextCompanyCode();
            continue;
          }
          throw new AppError('DUPLICATE_COMPANY', target.includes('tax') ? 'El RUC ya está registrado.' : 'El código o el RUC ya está registrado.', 409);
        }
        throw error;
      }
    }
    throw new AppError('DUPLICATE_COMPANY', 'No se pudo asignar un código interno único.', 409);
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
      ubigeo?: string | null;
      locationDepartment?: string | null;
      locationProvince?: string | null;
      locationDistrict?: string | null;
      taxpayerStatus?: string | null;
      taxpayerCondition?: string | null;
      taxpayerType?: string | null;
      retentionAgent?: string | null;
      perceptionAgent?: string | null;
      fuelPerceptionAgent?: string | null;
      goodTaxpayer?: string | null;
      billingEnvironment?: 'SANDBOX' | 'PRODUCTION';
      isActive?: boolean;
    },
    meta: RequestMeta,
  ) {
    if (input.billingEnvironment) {
      const current = await this.repository.getCompany(actor, companyId);
      if (input.billingEnvironment !== current.billingEnvironment) {
        if (!hasPermission(actor, 'billing.environment.manage', companyId)) {
          throw new AppError('FORBIDDEN', 'No tiene permiso para cambiar el entorno de facturación.', 403);
        }
        if (input.billingEnvironment === 'PRODUCTION' && !(await this.repository.taxSecretsPresent(companyId))) {
          throw new AppError(
            'BILLING_NOT_READY',
            'El envío a producción requiere certificado configurado y credenciales SOL.',
            409,
          );
        }
      }
    }
    return presentCompany(await this.repository.updateCompany(actor, companyId, normalizeCompany(input), meta));
  }

  async listUsers(actor: ActorContext) {
    const users = await this.repository.listUsers(actor);
    return users.map((user) => presentAccount(scopeAccount(actor, user)));
  }

  async userDirectory(
    actor: ActorContext,
    query: { page: number; pageSize: number; search?: string; companyId?: string; roleCode?: string; status?: string },
  ) {
    const page = Number.isInteger(query.page) && query.page >= 0 ? query.page : 0;
    const pageSize = query.pageSize === 20 || query.pageSize === 50 ? query.pageSize : 10;
    const status = query.status === 'active' || query.status === 'pending' || query.status === 'inactive' ? query.status : undefined;
    const companyId = query.companyId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.companyId) ? query.companyId : undefined;
    const roleCode = query.roleCode && /^[a-z_]+$/.test(query.roleCode) ? query.roleCode : undefined;
    const result = await this.repository.userDirectory(actor, {
      page,
      pageSize,
      search: query.search?.slice(0, 80),
      companyId,
      roleCode,
      status,
    });
    return {
      items: result.items.map((user) => presentAccount(scopeAccount(actor, user))),
      total: result.total,
      page,
      pageSize,
      indicators: result.indicators,
      companies: result.companies,
      roles: result.roles,
    };
  }

  async getUser(actor: ActorContext, userId: string) {
    return presentAccountDetail(scopeAccount(actor, await this.repository.findVisibleUser(actor, userId)));
  }

  async bulkUsers(
    actor: ActorContext,
    input: { userIds: string[]; action: 'activate' | 'deactivate' | 'assign_role'; companyId?: string; roleCode?: string },
    meta: RequestMeta,
  ) {
    const ids = [...new Set(input.userIds)];
    const results: { id: string; status: 'updated' | 'rejected'; message?: string }[] = [];
    for (const id of ids) {
      try {
        if (input.action === 'activate') {
          await this.updateUser(actor, id, { isActive: true }, meta);
        } else if (input.action === 'deactivate') {
          await this.updateUser(actor, id, { isActive: false }, meta);
        } else {
          if (!input.companyId || !input.roleCode) {
            throw new AppError('INVALID_ROLE', 'Indique la empresa y el rol.', 400);
          }
          await this.repository.assignCompany(actor, id, input.companyId, meta);
          await this.repository.replaceRole(actor, id, input.companyId, input.roleCode, meta);
        }
        results.push({ id, status: 'updated' });
      } catch (error) {
        results.push({
          id,
          status: 'rejected',
          message: error instanceof AppError ? error.message : 'No se pudo actualizar la cuenta.',
        });
      }
    }
    await this.repository.recordUserBulk(actor, meta, {
      action: input.action,
      companyId: input.companyId,
      roleCode: input.roleCode,
      results,
    });
    return { results };
  }

  async emailAvailable(emailInput: string): Promise<{ available: boolean }> {
    const email = this.email(emailInput);
    const existing = await this.repository.findUserByEmail(email);
    return { available: existing === null };
  }

  async registrationOptions(actor: ActorContext) {
    const options = await this.repository.registrationOptions(actor);
    return {
      ...options,
      passwordPolicy: {
        minLength: 12,
        maxLength: 128,
        requireLetter: true,
        requireNumber: true,
        message: PASSWORD_POLICY_MESSAGE,
        requireChangeOnFirstLogin: false,
      },
      invitationTtlHours: INVITATION_TTL_MS / (60 * 60 * 1000),
    };
  }

  async createUser(actor: ActorContext, input: RegistrationInput, meta: RequestMeta) {
    try {
      const normalized: RegistrationInput = {
        ...input,
        ...(input.companyId !== undefined ? { companyId: input.companyId.toLowerCase() } : {}),
        ...(input.companyIds !== undefined ? { companyIds: input.companyIds.map((id) => id.toLowerCase()) } : {}),
        ...(input.defaultCompanyId !== undefined ? { defaultCompanyId: input.defaultCompanyId.toLowerCase() } : {}),
      };
      const { companyIds, defaultCompanyId } = resolveRegistrationCompanies(normalized);
      const credentialMode = input.credentialMode ?? 'invitation';
      if (credentialMode !== 'invitation' && credentialMode !== 'admin_password') {
        throw new AppError('INVALID_CREDENTIAL_MODE', 'La modalidad de credenciales no es válida.', 400);
      }
      if (!input.roleCode && !input.roleId) {
        throw new AppError('INVALID_ROLE', 'Seleccione el rol base.', 400);
      }
      if (input.companyIds !== undefined && input.permissions === undefined) {
        throw new AppError('PERMISSIONS_REQUIRED', 'Envíe la lista de permisos concedidos.', 400);
      }
      let passwordHash: string | null = null;
      if (credentialMode === 'admin_password') {
        if (typeof input.initialPassword !== 'string' || typeof input.confirmPassword !== 'string') {
          throw new AppError('INVALID_PASSWORD', 'Ingrese y confirme la contraseña inicial.', 400);
        }
        if (input.initialPassword !== input.confirmPassword) {
          throw new AppError('PASSWORD_MISMATCH', 'Las contraseñas no coinciden.', 400);
        }
        try {
          assertPasswordPolicy(input.initialPassword);
        } catch {
          throw new AppError('INVALID_PASSWORD', PASSWORD_POLICY_MESSAGE, 400);
        }
      } else if (input.initialPassword !== undefined || input.confirmPassword !== undefined) {
        throw new AppError('INVALID_CREDENTIALS', 'La modalidad de invitación no admite una contraseña inicial.', 400);
      }

      const employee = await this.repository.findEmployeeForAccount(actor, input.employeeId);
      const email = this.email(input.email);
      if (credentialMode === 'admin_password') {
        passwordHash = await this.passwords.hash(input.initialPassword!);
      }
      const user = await this.repository.createUser(
        actor,
        {
          employeeId: employee.id,
          firstName: employee.firstName,
          lastName: employee.lastName,
          email,
          companyId: defaultCompanyId,
          companyIds,
          roleCode: input.roleCode,
          roleId: input.roleId,
          permissions: input.permissions,
          credentialMode,
          passwordHash,
        },
        meta,
      );
      if (credentialMode === 'invitation') {
        await this.deliverInvitation(actor, user.id, user.email, user.firstName, meta);
      }
      return {
        id: user.id,
        email: user.email,
        accountStatus: credentialMode === 'admin_password' ? ('ACTIVE' as const) : ('PENDING_ACTIVATION' as const),
        credentialMode,
        companyIds,
        defaultCompanyId,
      };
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
    if (actor.scopedAccess) {
      await this.repository.assertScopedUserManagement(actor, userId);
    }
    await this.deliverInvitation(actor, user.id, user.email, user.firstName, meta);
    return { status: 'invitation_sent' as const };
  }

  async acceptInvitation(token: string, password: string, meta: RequestMeta) {
    try {
      assertPasswordPolicy(password);
    } catch {
      throw new AppError('INVALID_PASSWORD', PASSWORD_POLICY_MESSAGE, 400);
    }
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
    const user = await this.repository.updateUser(actor, userId, input, meta);
    return { id: user.id, email: user.email, isActive: user.isActive, accountStatus: user.accountStatus };
  }

  async deleteUser(actor: ActorContext, userId: string, meta: RequestMeta) {
    if (actor.userId === userId) {
      throw new AppError('INVALID_USER', 'No puede eliminar su propia cuenta.', 409);
    }
    await this.updateUser(actor, userId, { isActive: false }, meta);
    return { status: 'deleted' as const };
  }

  async resetPassword(actor: ActorContext, userId: string, password: string, meta: RequestMeta, confirmPassword?: string) {
    if (confirmPassword !== undefined && password !== confirmPassword) {
      throw new AppError('PASSWORD_MISMATCH', 'Las contraseñas no coinciden.', 400);
    }
    try {
      assertPasswordPolicy(password);
    } catch {
      throw new AppError('INVALID_PASSWORD', PASSWORD_POLICY_MESSAGE, 400);
    }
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

  async auditDirectory(
    actor: ActorContext,
    query: { page: number; pageSize: number; period?: string; category?: string; eventType?: string; severity?: string; companyId?: string; search?: string },
  ) {
    const page = Number.isInteger(query.page) && query.page >= 0 ? query.page : 0;
    const pageSize = 25;
    const companyId = query.companyId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.companyId) ? query.companyId : undefined;
    const period = query.period === 'today' || query.period === '7' || query.period === '30' ? query.period : 'all';
    const result = await this.repository.auditDirectory(actor, {
      page,
      pageSize,
      period,
      category: AUDIT_CATEGORIES.some((item) => item.code === query.category) ? query.category : undefined,
      eventType: AUDIT_EVENT_TYPES.some((item) => item.code === query.eventType) ? query.eventType : undefined,
      severity: query.severity,
      companyId,
      search: query.search?.slice(0, 80),
    });
    return {
      items: result.items.map((row) => presentAuditItem(row)),
      total: result.total,
      page,
      pageSize,
      indicators: result.indicators,
      categories: [
        { code: 'all', name: 'Todos los eventos', count: result.categoryCounts.all },
        ...AUDIT_CATEGORIES.map((item) => ({ code: item.code, name: item.name, count: result.categoryCounts[item.code] ?? 0 })),
      ],
      companies: result.companies,
      eventTypes: AUDIT_EVENT_TYPES,
    };
  }

  async auditEvent(actor: ActorContext, eventId: string) {
    return presentAuditDetail(await this.repository.findAuditEvent(actor, eventId));
  }

  async exportAudit(
    actor: ActorContext,
    query: { period?: string; category?: string; eventType?: string; severity?: string; companyId?: string; search?: string },
    meta: RequestMeta,
  ) {
    const companyId = query.companyId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.companyId) ? query.companyId : undefined;
    const period = query.period === 'today' || query.period === '7' || query.period === '30' ? query.period : 'all';
    const rows = await this.repository.exportAuditRows(actor, {
      period,
      category: AUDIT_CATEGORIES.some((item) => item.code === query.category) ? query.category : undefined,
      eventType: AUDIT_EVENT_TYPES.some((item) => item.code === query.eventType) ? query.eventType : undefined,
      severity: query.severity,
      companyId,
      search: query.search?.slice(0, 80),
    });
    const generatedAt = new Date();
    const presented = rows.map((row) => presentAuditDetail(row));
    const buffer = await buildAuditExportFile(presented, generatedAt, actor.userId);
    await this.repository.recordAuditExport(actor, meta, { period, category: query.category ?? null, eventType: query.eventType ?? null, severity: query.severity ?? null, companyId: companyId ?? null, rowCount: rows.length });
    return {
      buffer,
      fileName: auditExportFileName(generatedAt),
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }

  async dashboard(actor: ActorContext) {
    return this.repository.dashboardSummary(actor);
  }

  async sessionPolicy() {
    const policy = await this.repository.getSessionControlPolicy();
    return {
      sessionPolicy: policy.sessionPolicy,
      idleTimeoutMinutes: policy.idleTimeoutMinutes,
      absoluteTimeoutMinutes: policy.absoluteTimeoutMinutes,
      idleTimeoutOptions: [...IDLE_TIMEOUT_MINUTES],
      absoluteTimeoutOptions: [...ABSOLUTE_TIMEOUT_MINUTES],
      updatedAt: null as string | null,
    };
  }

  async updateSessionPolicy(
    actor: ActorContext,
    input: {
      sessionPolicy: SessionPolicyMode;
      idleTimeoutMinutes?: number;
      absoluteTimeoutMinutes?: number;
    },
    meta: RequestMeta,
  ) {
    const current = await this.repository.getSessionControlPolicy();
    if (input.sessionPolicy === 'IDLE_TIMEOUT') {
      if (input.idleTimeoutMinutes === undefined || !isIdleTimeoutMinutes(input.idleTimeoutMinutes)) {
        throw new AppError('INVALID_SETTING', 'Selecciona un tiempo de inactividad válido.', 400);
      }
    } else if (input.absoluteTimeoutMinutes === undefined || !isAbsoluteTimeoutMinutes(input.absoluteTimeoutMinutes)) {
      throw new AppError('INVALID_SETTING', 'Selecciona una duración absoluta válida.', 400);
    }
    const next: SessionControlPolicy = {
      sessionPolicy: input.sessionPolicy,
      idleTimeoutMinutes:
        input.sessionPolicy === 'IDLE_TIMEOUT' && isIdleTimeoutMinutes(input.idleTimeoutMinutes!)
          ? input.idleTimeoutMinutes!
          : current.idleTimeoutMinutes,
      absoluteTimeoutMinutes:
        input.sessionPolicy === 'ABSOLUTE_TIMEOUT' && isAbsoluteTimeoutMinutes(input.absoluteTimeoutMinutes!)
          ? input.absoluteTimeoutMinutes!
          : current.absoluteTimeoutMinutes,
    };
    const saved = await this.repository.saveSessionControlPolicy(actor, next, meta);
    return {
      sessionPolicy: saved.sessionPolicy,
      idleTimeoutMinutes: saved.idleTimeoutMinutes,
      absoluteTimeoutMinutes: saved.absoluteTimeoutMinutes,
    };
  }

  async generalSettings(actor: ActorContext) {
    const [policy, preferences, internalNotificationsEnabled] = await Promise.all([
      this.repository.getSessionControlPolicy(),
      this.repository.getPlatformPreferences(),
      this.repository.internalNotificationsEnabled(actor.userId),
    ]);
    return {
      timezone: preferences.timezone,
      language: preferences.language,
      timezoneOptions: PLATFORM_TIMEZONE_OPTIONS.map((iana) => ({ value: iana, label: timezoneLabel(iana) })),
      languageOptions: PLATFORM_LANGUAGE_OPTIONS.map((item) => ({ value: item.code, label: item.label })),
      sessionPolicy: policy.sessionPolicy,
      idleTimeoutMinutes: policy.idleTimeoutMinutes,
      absoluteTimeoutMinutes: policy.absoluteTimeoutMinutes,
      idleTimeoutOptions: [...IDLE_TIMEOUT_MINUTES],
      absoluteTimeoutOptions: [...ABSOLUTE_TIMEOUT_MINUTES],
      internalNotificationsEnabled,
    };
  }

  async updateGeneralSettings(
    actor: ActorContext,
    input: {
      timezone?: string;
      language?: string;
      sessionPolicy?: SessionPolicyMode;
      idleTimeoutMinutes?: number;
      absoluteTimeoutMinutes?: number;
      internalNotificationsEnabled?: boolean;
    },
    meta: RequestMeta,
    canManage: boolean,
  ) {
    if (
      (input.timezone !== undefined ||
        input.language !== undefined ||
        input.sessionPolicy !== undefined ||
        input.idleTimeoutMinutes !== undefined ||
        input.absoluteTimeoutMinutes !== undefined) &&
      !canManage
    ) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para modificar la configuración institucional.', 403);
    }
    if (input.timezone !== undefined || input.language !== undefined) {
      const current = await this.repository.getPlatformPreferences();
      const timezone = input.timezone ?? current.timezone;
      const language = input.language ?? current.language;
      if (!isSupportedTimeZone(timezone)) {
        throw new AppError('INVALID_SETTING', 'Selecciona una zona horaria IANA válida.', 400);
      }
      if (!isSupportedLanguage(language)) {
        throw new AppError('INVALID_SETTING', 'El idioma seleccionado no está disponible en la plataforma.', 400);
      }
      await this.repository.savePlatformPreferences(actor, { timezone, language }, meta);
    }
    if (input.sessionPolicy !== undefined) {
      await this.updateSessionPolicy(
        actor,
        {
          sessionPolicy: input.sessionPolicy,
          idleTimeoutMinutes: input.idleTimeoutMinutes,
          absoluteTimeoutMinutes: input.absoluteTimeoutMinutes,
        },
        meta,
      );
    }
    if (input.internalNotificationsEnabled !== undefined) {
      await this.repository.saveInternalNotificationsEnabled(actor, input.internalNotificationsEnabled, meta);
    }
    return this.generalSettings(actor);
  }

  async deliverInvitation(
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
    policy: SessionControlPolicy = {
      sessionPolicy: 'IDLE_TIMEOUT',
      idleTimeoutMinutes: 30,
      absoluteTimeoutMinutes: 480,
    },
    photoUpdatedAt: string | null = null,
    preferences: PlatformPreferences = DEFAULT_PLATFORM_PREFERENCES,
    internalNotificationsEnabled = true,
  ): SessionPresentation {
    const idleTimeoutMs = policy.idleTimeoutMinutes * 60_000;
    const absoluteTimeoutMs = policy.absoluteTimeoutMinutes * 60_000;
    return {
      user: {
        id: actor.userId,
        email: actor.email,
        firstName: actor.firstName,
        lastName: actor.lastName,
        photoUpdatedAt,
      },
      activeCompanyId: actor.activeCompanyId,
      companies,
      permissions: expandLegacyPermissions(permissionsFor(actor, actor.activeCompanyId)),
      roles: actor.grants.map((grant) => ({
        code: grant.roleCode,
        name: grant.roleName,
        companyId: grant.companyId,
      })),
      sessionPolicy: policy.sessionPolicy,
      idleTimeoutMs,
      absoluteTimeoutMs,
      sessionTimeoutMs: activeTimeoutMs(policy),
      timezone: preferences.timezone,
      language: preferences.language,
      internalNotificationsEnabled,
      mobileApp: null,
    };
  }

  async lookupCompanyRuc(actor: ActorContext, taxId: string, meta: RequestMeta) {
    if (!/^\d{11}$/.test(taxId)) {
      throw new AppError('INVALID_TAX_ID', 'El RUC debe tener 11 dígitos.', 400);
    }
    const factiliza = this.config.values.factiliza;
    const result = await lookupFactiliza(factiliza.baseUrl, factiliza.token, factiliza.timeoutMs, 'ruc', taxId);
    await this.repository.recordCompanyLookup(actor, meta, `${'*'.repeat(Math.max(0, taxId.length - 2))}${taxId.slice(-2)}`);
    return result;
  }

  async saveLogo(
    actor: ActorContext,
    companyId: string,
    file: { buffer: Buffer; mimeType: string; originalName: string },
    meta: RequestMeta,
  ) {
    const current = await this.repository.getCompany(actor, companyId);
    const mime = detectImage(file.buffer);
    if (!mime || mime !== file.mimeType || file.buffer.length > 5 * 1024 * 1024) {
      throw new AppError('INVALID_LOGO', 'El logo debe ser JPEG, PNG o WebP de hasta 5 MB.', 400);
    }
    const extension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const relative = path.posix.join('companies', companyId, 'logo', `${randomUUID()}.${extension}`);
    const absolute = this.companyFile(relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    try {
      const saved = await this.repository.saveLogo(companyId, {
        logoPath: relative,
        logoFileName: path.basename(file.originalName).replace(/[^\w.\- ]+/g, '').slice(0, 120) || 'logo',
        logoMimeType: mime,
        logoSizeBytes: BigInt(file.buffer.length),
      });
      if (current.logoPath) {
        await rm(this.companyFile(current.logoPath), { force: true });
      }
      await this.repository.recordCompanyEvent(actor, meta, 'company.logo.updated', companyId, { logoUpdated: true });
      return presentCompany(saved);
    } catch (error) {
      await rm(absolute, { force: true });
      throw error;
    }
  }

  async readLogo(actor: ActorContext, companyId: string) {
    const current = await this.repository.getCompany(actor, companyId);
    if (!current.logoPath || !current.logoMimeType) {
      throw new AppError('NOT_FOUND', 'Esta empresa no tiene logo.', 404);
    }
    return { buffer: await readFile(this.companyFile(current.logoPath)), mimeType: current.logoMimeType };
  }

  async removeLogo(actor: ActorContext, companyId: string) {
    const current = await this.repository.getCompany(actor, companyId);
    if (current.logoPath) {
      await rm(this.companyFile(current.logoPath), { force: true });
    }
    return presentCompany(await this.repository.saveLogo(companyId, {
      logoPath: null,
      logoFileName: null,
      logoMimeType: null,
      logoSizeBytes: null,
    }));
  }

  async saveCertificate(
    actor: ActorContext,
    companyId: string,
    file: { buffer: Buffer; originalName: string },
  ) {
    await this.repository.getCompany(actor, companyId);
    const extension = path.extname(file.originalName).toLowerCase();
    if (!['.pfx', '.p12', '.pem', '.cer', '.crt'].includes(extension) || file.buffer.length === 0 || file.buffer.length > 1024 * 1024) {
      throw new AppError('INVALID_CERTIFICATE', 'El certificado debe ser PFX, P12, PEM, CER o CRT de hasta 1 MB.', 400);
    }
    const relative = path.posix.join('companies', companyId, 'certificate', `${randomUUID()}${extension}`);
    const absolute = this.companyFile(relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    const existing = await this.repository.taxCredentialFile(companyId);
    const status = existing?.certificatePasswordCipher ? 'CONFIGURED' as const : 'NONE' as const;
    try {
      const saved = await this.repository.saveTaxCredential(companyId, {
        certificatePath: relative,
        certificateFileName: path.basename(file.originalName).replace(/[^\w.\- ]+/g, '').slice(0, 120) || 'certificado',
        certificateStatus: status,
      }, actor.userId);
      if (existing?.certificatePath) {
        await rm(this.companyFile(existing.certificatePath), { force: true });
      }
      return { certificateStatus: saved.certificateStatus, solUserHint: saved.solUserHint };
    } catch (error) {
      await rm(absolute, { force: true });
      throw error;
    }
  }

  async saveTaxSecrets(
    actor: ActorContext,
    companyId: string,
    input: { solUser?: string; solSecret?: string; certificatePassword?: string },
    meta: RequestMeta,
  ) {
    await this.repository.getCompany(actor, companyId);
    const existing = await this.repository.taxCredentialFile(companyId);
    const key = this.config.values.taxCredentialsKey;
    const data: {
      solUserCipher?: string;
      solSecretCipher?: string;
      solUserHint?: string;
      certificatePasswordCipher?: string;
      certificateStatus: 'NONE' | 'CONFIGURED' | 'ERROR';
    } = { certificateStatus: 'NONE' };
    const solUser = input.solUser?.trim();
    const solSecret = input.solSecret?.trim();
    const certificatePassword = input.certificatePassword?.trim();
    if (solUser) {
      data.solUserCipher = encryptSecret(solUser, key);
      data.solUserHint = `**${solUser.slice(-2)}`;
    }
    if (solSecret) {
      data.solSecretCipher = encryptSecret(solSecret, key);
    }
    if (certificatePassword) {
      data.certificatePasswordCipher = encryptSecret(certificatePassword, key);
    }
    const hasCertificate = Boolean(existing?.certificatePath);
    const hasPassword = Boolean(data.certificatePasswordCipher ?? existing?.certificatePasswordCipher);
    data.certificateStatus = hasCertificate && hasPassword ? 'CONFIGURED' : 'NONE';
    const saved = await this.repository.saveTaxCredential(companyId, data, actor.userId);
    await this.repository.recordCompanyEvent(actor, meta, 'company.tax_credentials.updated', companyId, {
      solUserUpdated: Boolean(solUser),
      solSecretUpdated: Boolean(solSecret),
      certificatePasswordUpdated: Boolean(certificatePassword),
    });
    return { certificateStatus: saved.certificateStatus, solUserHint: saved.solUserHint };
  }

  private companyFile(relative: string): string {
    const root = path.resolve(this.config.values.companyFilesDir);
    const absolute = path.resolve(root, relative);
    const prefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
    if (absolute !== root && !absolute.startsWith(prefix)) {
      throw new AppError('INVALID_FILE', 'El archivo no es válido.', 400);
    }
    return absolute;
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

function presentCompany(company: {
  id: string;
  code: string;
  legalName: string;
  tradeName: string | null;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  ubigeo: string | null;
  locationDepartment: string | null;
  locationProvince: string | null;
  locationDistrict: string | null;
  taxpayerStatus: string | null;
  taxpayerCondition: string | null;
  taxpayerType: string | null;
  retentionAgent: string | null;
  perceptionAgent: string | null;
  fuelPerceptionAgent: string | null;
  goodTaxpayer: string | null;
  billingEnvironment: string;
  logoPath: string | null;
  isActive: boolean;
  createdAt: Date;
  taxCredential: { certificateStatus: string; solUserHint: string | null } | null;
}) {
  return {
    id: company.id,
    code: company.code,
    legalName: company.legalName,
    tradeName: company.tradeName,
    taxId: company.taxId,
    email: company.email,
    phone: company.phone,
    address: company.address,
    ubigeo: company.ubigeo,
    locationDepartment: company.locationDepartment,
    locationProvince: company.locationProvince,
    locationDistrict: company.locationDistrict,
    taxpayerStatus: company.taxpayerStatus,
    taxpayerCondition: company.taxpayerCondition,
    taxpayerType: company.taxpayerType,
    retentionAgent: company.retentionAgent,
    perceptionAgent: company.perceptionAgent,
    fuelPerceptionAgent: company.fuelPerceptionAgent,
    goodTaxpayer: company.goodTaxpayer,
    billingEnvironment: company.billingEnvironment,
    isActive: company.isActive,
    createdAt: company.createdAt,
    hasLogo: company.logoPath !== null,
    certificateStatus: company.taxCredential?.certificateStatus ?? 'NONE',
    solUserHint: company.taxCredential?.solUserHint ?? null,
  };
}

function normalizeCompany<T extends {
  taxId?: string | null;
  tradeName?: string | null;
  address?: string | null;
  ubigeo?: string | null;
  locationDepartment?: string | null;
  locationProvince?: string | null;
  locationDistrict?: string | null;
  taxpayerStatus?: string | null;
  taxpayerCondition?: string | null;
  taxpayerType?: string | null;
  retentionAgent?: string | null;
  perceptionAgent?: string | null;
  fuelPerceptionAgent?: string | null;
  goodTaxpayer?: string | null;
}>(input: T): T {
  const taxId = clean(input.taxId);
  if (typeof taxId === 'string' && !/^\d{11}$/.test(taxId)) {
    throw new AppError('INVALID_TAX_ID', 'El RUC debe tener 11 dígitos.', 400);
  }
  const ubigeo = clean(input.ubigeo);
  if (typeof ubigeo === 'string' && !/^\d{6}$/.test(ubigeo)) {
    throw new AppError('INVALID_UBIGEO', 'El ubigeo debe tener 6 dígitos.', 400);
  }
  return {
    ...input,
    taxId,
    tradeName: clean(input.tradeName),
    address: clean(input.address),
    ubigeo,
    locationDepartment: clean(input.locationDepartment),
    locationProvince: clean(input.locationProvince),
    locationDistrict: clean(input.locationDistrict),
    taxpayerStatus: clean(input.taxpayerStatus),
    taxpayerCondition: clean(input.taxpayerCondition),
    taxpayerType: clean(input.taxpayerType),
    retentionAgent: clean(input.retentionAgent),
    perceptionAgent: clean(input.perceptionAgent),
    fuelPerceptionAgent: clean(input.fuelPerceptionAgent),
    goodTaxpayer: clean(input.goodTaxpayer),
  };
}

function clean(value: string | null | undefined): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function presentAuditItem(row: {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  companyId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  correlationId: string | null;
  createdAt: Date;
  newValues: Prisma.JsonValue | null;
  user: { email: string; firstName: string; lastName: string } | null;
  company: { legalName: string } | null;
}) {
  const view = presentAction(row.action);
  const category = auditCategory(row.action);
  const severity = severityOf(row.action, row.newValues);
  const result = resultOf(row.action, row.newValues);
  return {
    id: row.id,
    action: row.action,
    title: view.title,
    description: view.description,
    eventType: view.eventType,
    eventTypeName: view.eventTypeName,
    category,
    categoryName: AUDIT_CATEGORIES.find((item) => item.code === category)?.name ?? 'Actividad de la plataforma web',
    moduleName: view.moduleName,
    entityType: row.entityType,
    entityName: entityLabel(row.entityType),
    entityId: row.entityId,
    companyId: row.companyId,
    companyName: row.company?.legalName ?? null,
    actorName: row.user ? `${row.user.firstName} ${row.user.lastName}` : null,
    actorEmail: row.user?.email ?? null,
    createdAt: row.createdAt,
    ipAddress: row.ipAddress,
    origin: describeOrigin(row.action, row.userAgent),
    correlationId: row.correlationId,
    severity,
    severityName: severity === 'critical' ? 'Crítico' : severity === 'warning' ? 'Advertencia' : 'Informativo',
    result: result.code,
    resultName: result.name,
  };
}

function presentAuditDetail(row: {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  companyId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  correlationId: string | null;
  createdAt: Date;
  oldValues: Prisma.JsonValue | null;
  newValues: Prisma.JsonValue | null;
  user: { email: string; firstName: string; lastName: string } | null;
  company: { legalName: string } | null;
}) {
  return { ...presentAuditItem(row), changes: auditChanges(row.oldValues, row.newValues), readOnly: true as const };
}

function scopeAccount<T extends {
  memberships: { companyId: string }[];
  roleAssignments: { companyId: string | null }[];
  permissionGrants?: { companyId?: string | null }[];
}>(actor: ActorContext, user: T): T {
  if (!actor.scopedAccess) return user;
  return {
    ...user,
    memberships: user.memberships.filter((membership) => canAccessCompany(actor, membership.companyId)),
    roleAssignments: user.roleAssignments.filter(
      (assignment) => assignment.companyId === null || canAccessCompany(actor, assignment.companyId),
    ),
    ...(user.permissionGrants
      ? {
          permissionGrants: user.permissionGrants.filter(
            (grant) => grant.companyId != null && canAccessCompany(actor, grant.companyId),
          ),
        }
      : {}),
  };
}

function presentAccount(user: {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  accountStatus: string;
  activatedAt: Date | null;
  createdAt: Date;
  lastLoginAt: Date | null;
  memberships: { companyId: string; isDefault: boolean; company: { legalName: string } }[];
  roleAssignments: { id: string; companyId: string | null; role: { code: string; name: string }; company: { legalName: string } | null }[];
}) {
  return {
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
      isDefault: membership.isDefault,
    })),
    roles: user.roleAssignments.map((assignment) => ({
      assignmentId: assignment.id,
      code: assignment.role.code,
      name: assignment.role.name,
      companyId: assignment.companyId,
      companyName: assignment.company?.legalName ?? null,
    })),
  };
}

function presentAccountDetail(user: {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  accountStatus: string;
  activatedAt: Date | null;
  createdAt: Date;
  lastLoginAt: Date | null;
  memberships: { companyId: string; isDefault: boolean; company: { legalName: string } }[];
  roleAssignments: {
    id: string;
    companyId: string | null;
    role: { code: string; name: string; permissions: { isGranted: boolean; permission: { code: string } }[] };
    company: { legalName: string } | null;
  }[];
  permissionGrants: { permissionCode: string }[];
  scopedAccess?: boolean;
  credentialMode?: string | null;
  permissionOverrides?: { isGranted: boolean; permission: { code: string } }[];
}) {
  const overrides = user.scopedAccess ? (user.permissionOverrides ?? []) : [];
  const denied = new Set(overrides.filter((item) => !item.isGranted).map((item) => item.permission.code));
  const direct = user.permissionGrants.map((grant) => grant.permissionCode);
  const directCodes = user.scopedAccess
    ? [
        ...new Set([
          ...direct.filter((code) => !denied.has(code)),
          ...overrides.filter((item) => item.isGranted).map((item) => item.permission.code),
        ]),
      ]
    : direct;
  return {
    ...presentAccount(user),
    ...(user.scopedAccess ? { scopedAccess: true, credentialMode: user.credentialMode ?? null } : {}),
    accesses: user.roleAssignments.map((assignment) => {
      const modules = new Map<string, string[]>();
      for (const grant of assignment.role.permissions) {
        if (!grant.isGranted || denied.has(grant.permission.code)) continue;
        const described = describePermission(grant.permission.code);
        const names = modules.get(described.moduleName) ?? [];
        names.push(described.name);
        modules.set(described.moduleName, names);
      }
      return {
        source: 'role' as const,
        roleName: assignment.role.name,
        companyName: assignment.company?.legalName ?? 'Plataforma',
        modules: [...modules.entries()].map(([name, permissions]) => ({ name, permissions })),
      };
    }),
    directGrants: directCodes.map((code) => describePermission(code)),
  };
}

function describePermission(code: string): { code: string; name: string; moduleName: string } {
  const item = ACCESS_PERMISSIONS.find((permission) => permission.code === code);
  const moduleName = ACCESS_MODULES.find((module) => module.code === item?.moduleCode)?.name ?? 'Otros';
  return { code, name: permissionLabel(code), moduleName };
}

function readResult(value: Prisma.JsonValue | null): string | null {
  if (typeof value === 'object' && value !== null && 'result' in value && typeof value.result === 'string') {
    return value.result;
  }
  return null;
}

