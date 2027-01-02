import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../platform/database/prisma.service';
import { createSessionToken, hashSessionToken } from '../../../platform/security/session-token';
import {
  isSessionAbsoluteExpired,
  isSessionIdleExpired,
  nearestIdleTimeoutMinutes,
  parseSessionControlPolicy,
  type SessionControlPolicy,
  DEFAULT_SESSION_CONTROL_POLICY,
} from '../../../platform/security/session-policy';
import {
  parsePlatformLanguage,
  parsePlatformTimezone,
  type PlatformPreferences,
} from '../../../platform/settings/platform-preferences';
import { getCorrelationId } from '../../../shared/kernel/correlation';
import { AppError } from '../../../shared/errors/app-error';
import {
  type ActorContext,
  type GrantView,
  type MembershipView,
  canAccessCompany,
  hasPermission,
  isGeneralAdministrator,
  permissionsFor,
} from '../domain/authorization';
import { ADMINISTRATOR_ROLE, GENERAL_ADMINISTRATOR_ROLE, SUPERSEDED_REGISTRATION_KEYS, registrationTemplate } from '../domain/access-catalog';
import {
  canAssignGeneralRole,
  canManageUsersIn,
  delegablePermissions,
  effectiveScopedGrants,
  initialRegistrationPermissions,
  registrationCatalog,
  resolveRegistrationCompanies,
  validateRegistrationPermissions,
  type CredentialMode,
} from '../domain/user-registration';
import { auditCategory, categoryPrefixes } from '../domain/audit-categories';
import { effectiveGlobalGrants } from '../domain/user-access';
import { actionsMatchingTitle, criticalActions, eventTypeFilter, severityFilter, warningActions } from '../domain/audit-view';
import {
  createInvitationToken,
  createVerificationCode,
  evaluateLoginCode,
  hashInvitationToken,
  hashVerificationCode,
  INVITATION_TTL_MS,
  sessionExpiresAt,
  verificationCodesMatch,
} from '../domain/security-policy';

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
  client?: 'mobile' | 'web';
}

export interface AuditDraft {
  action: string;
  entityType: string;
  entityId?: string | null;
  companyId?: string | null;
  userId?: string | null;
  oldValues?: Prisma.InputJsonValue;
  newValues?: Prisma.InputJsonValue;
}

type Database = PrismaService | Prisma.TransactionClient;

@Injectable()
export class IdentityRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findUserByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findUsersByDni(dni: string) {
    const employees = await this.prisma.employee.findMany({
      where: {
        documentType: 'DNI',
        documentNumber: dni,
        deletedAt: null,
        userId: { not: null },
      },
      select: { user: true },
    });
    const users = new Map<string, NonNullable<(typeof employees)[number]['user']>>();
    for (const employee of employees) {
      if (employee.user) {
        users.set(employee.user.id, employee.user);
      }
    }
    return [...users.values()];
  }

  async openPasswordSession(input: {
    userId: string;
    now: Date;
    sessionTimeoutMs: number;
    meta: RequestMeta;
  }): Promise<{ sessionToken: string; csrfToken: string; actor: ActorContext }> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: input.userId } });
      if (!user || !user.isActive || user.accountStatus !== 'ACTIVE') {
        throw new AppError('ACCOUNT_DISABLED', 'Tu cuenta se encuentra desactivada. Comunícate con el administrador.', 403);
      }
      const session = createSessionToken();
      const csrf = createSessionToken();
      const membership = await tx.userCompanyMembership.findFirst({
        where: {
          userId: user.id,
          isActive: true,
          ...(user.scopedAccess ? { company: { isActive: true } } : {}),
        },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      });
      const created = await tx.userSession.create({
        data: {
          userId: user.id,
          sessionTokenHash: session.tokenHash,
          csrfTokenHash: csrf.tokenHash,
          activeCompanyId: membership?.companyId ?? null,
          ipAddress: input.meta.ipAddress,
          userAgent: input.meta.userAgent,
          lastActivityAt: input.now,
          expiresAt: sessionExpiresAt(input.now, input.sessionTimeoutMs),
        },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: input.now },
      });
      await this.audit(tx, input.meta, {
        action: 'auth.login.succeeded',
        entityType: 'user_session',
        entityId: created.id,
        userId: user.id,
        companyId: membership?.companyId ?? null,
        newValues: { result: 'accepted', method: 'dni' },
      });
      const actor = await this.loadActor(tx, session.tokenHash);
      if (!actor) {
        throw new AppError('SESSION_UNAVAILABLE', 'No se pudo iniciar la sesión.', 500);
      }
      return { sessionToken: session.token, csrfToken: csrf.token, actor };
    });
  }

  async openLoginChallenge(input: {
    userId: string;
    pepper: string;
    ttlSeconds: number;
    now: Date;
    meta: RequestMeta;
  }): Promise<{ challengeId: string; code: string; expiresAt: Date }> {
    const challengeId = randomUUID();
    const code = createVerificationCode();
    const expiresAt = new Date(input.now.getTime() + input.ttlSeconds * 1000);
    await this.prisma.$transaction(async (tx) => {
      await tx.userVerificationCode.updateMany({
        where: { userId: input.userId, purpose: 'login', usedAt: null, invalidatedAt: null },
        data: { invalidatedAt: input.now },
      });
      await tx.userVerificationCode.create({
        data: {
          userId: input.userId,
          challengeId,
          codeHash: hashVerificationCode(input.pepper, challengeId, code),
          purpose: 'login',
          expiresAt,
        },
      });
      await this.audit(tx, input.meta, {
        action: 'auth.verification.sent',
        entityType: 'user_verification_code',
        entityId: challengeId,
        userId: input.userId,
        newValues: { purpose: 'login', expiresAt: expiresAt.toISOString() },
      });
    });
    return { challengeId, code, expiresAt };
  }

  async replaceLoginCode(input: {
    challengeId: string;
    pepper: string;
    ttlSeconds: number;
    maxResends: number;
    now: Date;
    meta: RequestMeta;
  }): Promise<{ code: string; expiresAt: Date; userEmail: string } | 'unavailable'> {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.userVerificationCode.findFirst({
        where: { challengeId: input.challengeId, purpose: 'login' },
        orderBy: { createdAt: 'desc' },
        include: { user: true },
      });
      if (!current || current.usedAt || current.invalidatedAt || current.expiresAt <= input.now) {
        return 'unavailable';
      }
      const issued = await tx.userVerificationCode.count({
        where: { challengeId: input.challengeId, purpose: 'login' },
      });
      if (issued > input.maxResends) {
        return 'unavailable';
      }
      const code = createVerificationCode();
      const expiresAt = new Date(input.now.getTime() + input.ttlSeconds * 1000);
      await tx.userVerificationCode.update({
        where: { id: current.id },
        data: { invalidatedAt: input.now },
      });
      await tx.userVerificationCode.create({
        data: {
          userId: current.userId,
          challengeId: input.challengeId,
          codeHash: hashVerificationCode(input.pepper, input.challengeId, code),
          purpose: 'login',
          expiresAt,
        },
      });
      await this.audit(tx, input.meta, {
        action: 'auth.verification.resent',
        entityType: 'user_verification_code',
        entityId: input.challengeId,
        userId: current.userId,
        newValues: { expiresAt: expiresAt.toISOString() },
      });
      return { code, expiresAt, userEmail: current.user.email };
    });
  }

  async acceptLoginCode(input: {
    challengeId: string;
    code: string;
    pepper: string;
    maxAttempts: number;
    now: Date;
    sessionTimeoutMs: number;
    meta: RequestMeta;
  }): Promise<
    | { ok: true; sessionToken: string; csrfToken: string; actor: ActorContext }
    | { ok: false; reason: 'invalid' | 'expired' | 'locked' }
  > {
    const presented = hashVerificationCode(input.pepper, input.challengeId, input.code);
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.userVerificationCode.findFirst({
        where: { challengeId: input.challengeId, purpose: 'login', invalidatedAt: null },
        orderBy: { createdAt: 'desc' },
        include: { user: true },
      });
      const decision = evaluateLoginCode({
        exists: Boolean(current),
        used: Boolean(current?.usedAt),
        userActive: current?.user.isActive === true,
        expiresAt: current?.expiresAt ?? input.now,
        attemptCount: current?.attemptCount ?? 0,
        maxAttempts: input.maxAttempts,
        now: input.now,
        matches: current ? verificationCodesMatch(current.codeHash, presented) : false,
      });
      if (!current || decision === 'invalid' || decision === 'expired' || decision === 'locked') {
        return { ok: false as const, reason: decision === 'accept' ? 'invalid' : decision === 'mismatch' ? 'invalid' : decision };
      }
      if (decision === 'mismatch') {
        await tx.userVerificationCode.update({
          where: { id: current.id },
          data: { attemptCount: { increment: 1 } },
        });
        await this.audit(tx, input.meta, {
          action: 'auth.verification.failed',
          entityType: 'user_verification_code',
          entityId: input.challengeId,
          userId: current.userId,
          newValues: { result: 'invalid' },
        });
        return { ok: false as const, reason: 'invalid' as const };
      }
      const consumed = await tx.userVerificationCode.updateMany({
        where: { id: current.id, usedAt: null, invalidatedAt: null, attemptCount: current.attemptCount },
        data: { usedAt: input.now, attemptCount: { increment: 1 } },
      });
      if (consumed.count !== 1) {
        return { ok: false as const, reason: 'invalid' as const };
      }
      const session = createSessionToken();
      const csrf = createSessionToken();
      const membership = await tx.userCompanyMembership.findFirst({
        where: {
          userId: current.userId,
          isActive: true,
          ...(current.user.scopedAccess ? { company: { isActive: true } } : {}),
        },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      });
      const created = await tx.userSession.create({
        data: {
          userId: current.userId,
          sessionTokenHash: session.tokenHash,
          csrfTokenHash: csrf.tokenHash,
          activeCompanyId: membership?.companyId ?? null,
          ipAddress: input.meta.ipAddress,
          userAgent: input.meta.userAgent,
          lastActivityAt: input.now,
          expiresAt: sessionExpiresAt(input.now, input.sessionTimeoutMs),
        },
      });
      await tx.user.update({
        where: { id: current.userId },
        data: { lastLoginAt: input.now },
      });
      await this.audit(tx, input.meta, {
        action: 'auth.login.succeeded',
        entityType: 'user_session',
        entityId: created.id,
        userId: current.userId,
        companyId: membership?.companyId ?? null,
        newValues: { result: 'accepted' },
      });
      const actor = await this.loadActor(tx, session.tokenHash);
      if (!actor) {
        throw new AppError('SESSION_UNAVAILABLE', 'No se pudo iniciar la sesión.', 500);
      }
      return { ok: true as const, sessionToken: session.token, csrfToken: csrf.token, actor };
    });
  }

  async resolveSession(
    tokenHash: string,
    csrfToken: string | undefined,
    now: Date,
    requireCsrf: boolean,
  ): Promise<ActorContext | 'missing' | 'expired' | 'csrf' | 'inactive'> {
    const session = await this.prisma.userSession.findUnique({
      where: { sessionTokenHash: tokenHash },
      include: { user: { select: { isActive: true, accountStatus: true } } },
    });
    if (!session || session.revokedAt) {
      return 'missing';
    }
    if (!session.user.isActive || session.user.accountStatus !== 'ACTIVE') {
      await this.prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: now },
      });
      return 'inactive';
    }
    const policy = await this.getSessionControlPolicy();
    const expired =
      policy.sessionPolicy === 'IDLE_TIMEOUT'
        ? isSessionIdleExpired(session.lastActivityAt, now, policy.idleTimeoutMinutes * 60_000)
          || session.expiresAt <= now
        : isSessionAbsoluteExpired(session.createdAt, now, policy.absoluteTimeoutMinutes * 60_000)
          || session.expiresAt <= now;
    if (expired) {
      await this.prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: now },
      });
      await this.audit(this.prisma, { ipAddress: null, userAgent: null }, {
        action: 'auth.session.expired',
        entityType: 'user_session',
        entityId: session.id,
        userId: session.userId,
        companyId: session.activeCompanyId,
        newValues: {
          result: 'expired',
          sessionPolicy: policy.sessionPolicy,
        },
      });
      return 'expired';
    }
    if (requireCsrf) {
      if (!csrfToken || hashSessionToken(csrfToken) !== session.csrfTokenHash) {
        return 'csrf';
      }
    }
    const activityUpdate =
      policy.sessionPolicy === 'IDLE_TIMEOUT'
        ? {
            lastActivityAt: now,
            expiresAt: sessionExpiresAt(now, policy.idleTimeoutMinutes * 60_000),
          }
        : { lastActivityAt: now };
    await this.prisma.userSession.update({
      where: { id: session.id },
      data: activityUpdate,
    });
    const actor = await this.loadActor(this.prisma, tokenHash);
    return actor ?? 'missing';
  }

  async revokeSession(tokenHash: string, now: Date, meta: RequestMeta): Promise<void> {
    const session = await this.prisma.userSession.findUnique({ where: { sessionTokenHash: tokenHash } });
    if (!session || session.revokedAt) {
      return;
    }
    await this.prisma.userSession.update({ where: { id: session.id }, data: { revokedAt: now } });
    await this.audit(this.prisma, meta, {
      action: 'auth.logout',
      entityType: 'user_session',
      entityId: session.id,
      userId: session.userId,
      companyId: session.activeCompanyId,
      newValues: { result: 'revoked' },
    });
  }

  async recordAuthFailure(meta: RequestMeta, userId: string | null, reason: string): Promise<void> {
    await this.audit(this.prisma, meta, {
      action: 'auth.login.failed',
      entityType: 'user',
      entityId: userId,
      userId,
      newValues: { result: reason },
    });
  }

  async setActiveCompany(actor: ActorContext, companyId: string, meta: RequestMeta): Promise<ActorContext> {
    const company = await this.prisma.company.findUnique({ where: { id: companyId } });
    if (!company || !company.isActive) {
      throw new AppError('NOT_FOUND', 'La empresa solicitada no existe.', 404);
    }
    if (!canAccessCompany(actor, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a esta empresa.', 403);
    }
    await this.prisma.userSession.update({
      where: { id: actor.sessionId },
      data: { activeCompanyId: companyId },
    });
    await this.audit(this.prisma, meta, {
      action: 'auth.company.selected',
      entityType: 'company',
      entityId: companyId,
      userId: actor.userId,
      companyId,
      oldValues: { activeCompanyId: actor.activeCompanyId },
      newValues: { activeCompanyId: companyId },
    });
    return { ...actor, activeCompanyId: companyId };
  }

  async listCompanies(actor: ActorContext) {
    if (isGeneralAdministrator(actor)) {
      return this.prisma.company.findMany({ orderBy: { legalName: 'asc' }, include: companyProfile });
    }
    const ids = actor.memberships.map((membership) => membership.companyId);
    return this.prisma.company.findMany({ where: { id: { in: ids } }, orderBy: { legalName: 'asc' }, include: companyProfile });
  }

  async companyDirectory(actor: ActorContext, query: { page: number; pageSize: number; search?: string; active?: boolean }) {
    const scope: Prisma.CompanyWhereInput = isGeneralAdministrator(actor) ? {} : { id: { in: actor.memberships.map((membership) => membership.companyId) } };
    const search = query.search?.trim();
    const filtered: Prisma.CompanyWhereInput = {
      ...scope,
      ...(query.active === undefined ? {} : { isActive: query.active }),
      ...(search ? { OR: [
        { legalName: { contains: search, mode: 'insensitive' } },
        { tradeName: { contains: search, mode: 'insensitive' } },
        { taxId: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ] } : {}),
    };
    const [items, total, registered, active, inactive] = await this.prisma.$transaction([
      this.prisma.company.findMany({ where: filtered, orderBy: { legalName: 'asc' }, skip: query.page * query.pageSize, take: query.pageSize, include: companyProfile }),
      this.prisma.company.count({ where: filtered }),
      this.prisma.company.count({ where: scope }),
      this.prisma.company.count({ where: { ...scope, isActive: true } }),
      this.prisma.company.count({ where: { ...scope, isActive: false } }),
    ]);
    return { items, total, indicators: { total: registered, active, inactive } };
  }

  async nextCompanyCode(): Promise<string> {
    const rows = await this.prisma.company.findMany({ where: { code: { startsWith: 'EMP-' } }, select: { code: true } });
    let max = 0;
    for (const row of rows) {
      const match = /^EMP-(\d+)$/.exec(row.code);
      if (match) max = Math.max(max, Number(match[1]));
    }
    return `EMP-${String(max + 1).padStart(5, '0')}`;
  }

  async getCompany(actor: ActorContext, companyId: string) {
    const company = await this.prisma.company.findUnique({ where: { id: companyId }, include: companyProfile });
    if (!company || !canAccessCompany(actor, companyId)) {
      throw new AppError('NOT_FOUND', 'La empresa solicitada no existe.', 404);
    }
    return company;
  }

  async createCompany(
    actor: ActorContext,
    data: {
      code: string;
      legalName: string;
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
      isActive?: boolean;
    },
    meta: RequestMeta,
  ) {
    if (actor.scopedAccess) {
      throw new AppError('FORBIDDEN', 'Una cuenta limitada a empresas asignadas no puede crear empresas.', 403);
    }
    const company = await this.prisma.company.create({
      data: { ...data, isActive: data.isActive ?? true, billingEnvironment: 'SANDBOX' },
      include: companyProfile,
    });
    await this.audit(this.prisma, meta, {
      action: 'company.created',
      entityType: 'company',
      entityId: company.id,
      userId: actor.userId,
      companyId: company.id,
      newValues: { code: company.code, legalName: company.legalName },
    });
    return company;
  }

  async updateCompany(
    actor: ActorContext,
    companyId: string,
    data: {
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
    await this.getCompany(actor, companyId);
    const company = await this.prisma.company.update({ where: { id: companyId }, data, include: companyProfile });
    await this.audit(this.prisma, meta, {
      action: 'company.updated',
      entityType: 'company',
      entityId: company.id,
      userId: actor.userId,
      companyId: company.id,
      newValues: data as Prisma.InputJsonValue,
    });
    return company;
  }

  async listUsers(actor: ActorContext) {
    if (isGeneralAdministrator(actor)) {
      return this.prisma.user.findMany({
        orderBy: { email: 'asc' },
        include: userInclude,
      });
    }
    const ids = actor.memberships.map((membership) => membership.companyId);
    return this.prisma.user.findMany({
      where: { memberships: { some: { companyId: { in: ids }, isActive: true } } },
      orderBy: { email: 'asc' },
      include: userInclude,
    });
  }

  async userDirectory(
    actor: ActorContext,
    query: { page: number; pageSize: number; search?: string; companyId?: string; roleCode?: string; status?: 'active' | 'pending' | 'inactive' },
  ) {
    if (query.companyId && !canAccessCompany(actor, query.companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a esta empresa.', 403);
    }
    const scope: Prisma.UserWhereInput = isGeneralAdministrator(actor)
      ? {}
      : { memberships: { some: { companyId: { in: actor.memberships.map((membership) => membership.companyId) }, isActive: true } } };
    const companyScope: Prisma.UserWhereInput = query.companyId
      ? { memberships: { some: { companyId: query.companyId, isActive: true } } }
      : {};
    const indicatorScope: Prisma.UserWhereInput = { AND: [scope, companyScope] };
    const search = query.search?.trim();
    const filtered: Prisma.UserWhereInput = {
      AND: [
        indicatorScope,
        accountStatusWhere(query.status),
        query.roleCode ? { roleAssignments: { some: { isActive: true, role: { code: query.roleCode, isActive: true }, ...(actor.scopedAccess ? { OR: [{ companyId: null }, { companyId: { in: actor.memberships.map((membership) => membership.companyId) } }] } : {}) } } } : {},
        search ? { OR: [
          { firstName: { contains: search, mode: 'insensitive' } },
          { lastName: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { memberships: { some: { isActive: true, ...(actor.scopedAccess ? { companyId: { in: actor.memberships.map((membership) => membership.companyId) } } : {}), company: { legalName: { contains: search, mode: 'insensitive' } } } } },
        ] } : {},
      ],
    };
    const companyWhere: Prisma.CompanyWhereInput = isGeneralAdministrator(actor)
      ? {}
      : { id: { in: actor.memberships.map((membership) => membership.companyId) } };
    const [items, total, registered, active, pending, disabled, companies, roles] = await this.prisma.$transaction([
      this.prisma.user.findMany({ where: filtered, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }], skip: query.page * query.pageSize, take: query.pageSize, include: userInclude }),
      this.prisma.user.count({ where: filtered }),
      this.prisma.user.count({ where: indicatorScope }),
      this.prisma.user.count({ where: { AND: [indicatorScope, accountStatusWhere('active')] } }),
      this.prisma.user.count({ where: { AND: [indicatorScope, accountStatusWhere('pending')] } }),
      this.prisma.user.count({ where: { AND: [indicatorScope, accountStatusWhere('inactive')] } }),
      this.prisma.company.findMany({ where: companyWhere, select: { id: true, legalName: true, isActive: true }, orderBy: { legalName: 'asc' } }),
      this.prisma.role.findMany({ where: { isActive: true }, select: { code: true, name: true }, orderBy: { name: 'asc' } }),
    ]);
    return { items, total, indicators: { total: registered, active, pending, disabled }, companies, roles };
  }

  async findVisibleUser(actor: ActorContext, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: userDetailInclude });
    if (!user) {
      throw new AppError('NOT_FOUND', 'El usuario solicitado no existe.', 404);
    }
    const shared = user.memberships.some(
      (membership) => (!actor.scopedAccess || membership.isActive) && canAccessCompany(actor, membership.companyId),
    );
    if (!shared && !isGeneralAdministrator(actor)) {
      throw new AppError('NOT_FOUND', 'El usuario solicitado no existe.', 404);
    }
    return user;
  }

  async findEmployeeForAccount(actor: ActorContext, employeeId: string) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, deletedAt: null },
      select: { id: true, companyId: true, userId: true, firstName: true, lastName: true },
    });
    if (!employee || !canAccessCompany(actor, employee.companyId)) {
      throw new AppError('NOT_FOUND', 'El personal seleccionado no está disponible.', 404);
    }
    if (employee.userId) {
      throw new AppError('EMPLOYEE_ALREADY_LINKED', 'Esta ficha de personal ya tiene una cuenta de acceso.', 409);
    }
    return employee;
  }

  async registrationOptions(actor: ActorContext) {
    const scope: Prisma.CompanyWhereInput = isGeneralAdministrator(actor)
      ? { isActive: true }
      : { isActive: true, id: { in: actor.memberships.map((membership) => membership.companyId) } };
    const [companies, roles, permissions] = await Promise.all([
      this.prisma.company.findMany({
        where: scope,
        orderBy: { legalName: 'asc' },
        select: { id: true, code: true, legalName: true, tradeName: true, taxId: true, isActive: true },
      }),
      this.listRoles(),
      this.prisma.permission.findMany({ include: { module: true } }),
    ]);
    const catalog = registrationCatalog(permissions);
    const codes = catalog.permissions.map((permission) => permission.code);
    return {
      companies: companies
        .filter((company) => canManageUsersIn(actor, company.id))
        .map((company) => ({
          ...company,
          delegablePermissions: delegablePermissions(actor, company.id, codes),
        })),
      roles: roles
        .filter((role) => role.code !== GENERAL_ADMINISTRATOR_ROLE || canAssignGeneralRole(actor))
        .map((role) => ({
          id: role.id,
          code: role.code,
          name: role.name,
          description: role.description,
          requiresCompany: true,
          canSelectAllCompanies: true,
          permissions: registrationTemplate(role.code, role.permissions.filter((item) => item.isGranted).map((item) => item.permission.code)),
        })),
      ...catalog,
    };
  }

  async createUser(
    actor: ActorContext,
    input: {
      employeeId: string;
      firstName: string;
      lastName: string;
      email: string;
      companyId: string;
      companyIds?: string[];
      roleCode?: string;
      roleId?: string;
      permissions?: string[];
      credentialMode?: CredentialMode;
      passwordHash?: string | null;
    },
    meta: RequestMeta,
  ) {
    const { companyIds, defaultCompanyId } = resolveRegistrationCompanies({
      companyId: input.companyId,
      companyIds: input.companyIds,
    });
    for (const companyId of companyIds) {
      if (!canManageUsersIn(actor, companyId)) {
        throw new AppError('FORBIDDEN', 'No tiene permiso para asignar una de las empresas seleccionadas.', 403);
      }
    }
    const credentialMode = input.credentialMode ?? 'invitation';
    if (credentialMode !== 'invitation' && credentialMode !== 'admin_password') {
      throw new AppError('INVALID_CREDENTIAL_MODE', 'La modalidad de credenciales no es válida.', 400);
    }
    if (
      (credentialMode === 'admin_password' && !input.passwordHash) ||
      (credentialMode === 'invitation' && input.passwordHash)
    ) {
      throw new AppError('INVALID_CREDENTIALS', 'Las credenciales no corresponden a la modalidad seleccionada.', 400);
    }
    const existing = await this.findUserByEmail(input.email);
    if (existing) {
      throw new AppError('DUPLICATE_USER', 'Ya existe una cuenta con ese correo.', 409);
    }
    return this.prisma.$transaction(async (tx) => {
      // Bloquear las empresas hasta confirmar el registro evita asignar una empresa que se desactiva en paralelo.
      const companies = await tx.$queryRaw<{ id: string; is_active: boolean }[]>`
        SELECT id, is_active FROM companies
        WHERE id IN (${Prisma.join(companyIds.map((id) => Prisma.sql`${id}::uuid`))})
        FOR SHARE`;
      if (companies.length !== companyIds.length || companies.some((company) => !company.is_active)) {
        throw new AppError('INVALID_COMPANY', 'Una de las empresas seleccionadas no existe o está inactiva.', 400);
      }

      const employee = await tx.employee.findFirst({
        where: { id: input.employeeId, deletedAt: null },
        select: { id: true, companyId: true, userId: true, firstName: true, lastName: true },
      });
      if (!employee || !canAccessCompany(actor, employee.companyId)) {
        throw new AppError('NOT_FOUND', 'El personal seleccionado no está disponible.', 404);
      }
      if (!canManageUsersIn(actor, employee.companyId)) {
        throw new AppError('FORBIDDEN', 'No tiene permiso para crear cuentas para el personal de esta empresa.', 403);
      }
      if (employee.userId) {
        throw new AppError('EMPLOYEE_ALREADY_LINKED', 'Esta ficha de personal ya tiene una cuenta de acceso.', 409);
      }

      const roleInclude = { permissions: { where: { isGranted: true }, include: { permission: true } } } as const;
      const role = input.roleId
        ? await tx.role.findUnique({ where: { id: input.roleId }, include: roleInclude })
        : input.roleCode
          ? await tx.role.findUnique({ where: { code: input.roleCode }, include: roleInclude })
          : null;
      if (!role || !role.isActive) {
        throw new AppError('NOT_FOUND', 'El rol solicitado no existe.', 404);
      }
      if (input.roleCode && input.roleCode !== role.code) {
        throw new AppError('INVALID_ROLE', 'Los identificadores del rol no coinciden.', 400);
      }
      if (role.code === GENERAL_ADMINISTRATOR_ROLE && !canAssignGeneralRole(actor)) {
        throw new AppError('FORBIDDEN', 'Solo el administrador general puede asignar ese rol.', 403);
      }

      const rows = await tx.permission.findMany({ include: { module: true } });
      const catalog = registrationCatalog(rows).permissions.map((permission) => permission.code);
      let delegable = [...catalog];
      for (const companyId of companyIds) {
        const allowed = new Set(delegablePermissions(actor, companyId, catalog));
        delegable = delegable.filter((code) => allowed.has(code));
      }
      const basePermissions = role.permissions.map((item) => item.permission.code);
      const selected = validateRegistrationPermissions(
        input.permissions ?? initialRegistrationPermissions(basePermissions, delegable),
        catalog,
        delegable,
      );
      const selectedSet = new Set(selected);
      const baseSet = new Set(basePermissions);
      const overrides = rows.flatMap((permission) => {
        if (SUPERSEDED_REGISTRATION_KEYS.includes(permission.code) && baseSet.has(permission.code)) {
          return [{ permissionId: permission.id, isGranted: false }];
        }
        const inBase = baseSet.has(permission.code);
        const inSelected = selectedSet.has(permission.code);
        return inBase === inSelected ? [] : [{ permissionId: permission.id, isGranted: inSelected }];
      });

      const active = credentialMode === 'admin_password';
      const accountStatus = active ? 'ACTIVE' : 'PENDING_ACTIVATION';
      const user = await tx.user.create({
        data: {
          firstName: employee.firstName,
          lastName: employee.lastName,
          email: input.email,
          passwordHash: active ? input.passwordHash : null,
          isActive: active,
          accountStatus,
          activatedAt: active ? new Date() : null,
          scopedAccess: true,
          credentialMode,
        },
      });
      await tx.userCompanyMembership.createMany({
        data: companyIds.map((companyId) => ({
          userId: user.id,
          companyId,
          isDefault: companyId === defaultCompanyId,
          isActive: true,
        })),
      });
      const assignmentCompanies: (string | null)[] =
        role.code === GENERAL_ADMINISTRATOR_ROLE ? [null] : companyIds;
      await tx.userRoleAssignment.createMany({
        data: assignmentCompanies.map((companyId) => ({
          userId: user.id,
          roleId: role.id,
          companyId,
          assignedByUserId: actor.userId,
          isActive: true,
        })),
      });
      if (overrides.length > 0) {
        await tx.userPermissionOverride.createMany({
          data: overrides.map((override) => ({
            ...override,
            userId: user.id,
            grantedByUserId: actor.userId,
          })),
        });
      }
      const linked = await tx.employee.updateMany({
        where: { id: input.employeeId, userId: null, deletedAt: null, companyId: employee.companyId },
        data: { userId: user.id },
      });
      if (linked.count !== 1) {
        throw new AppError('EMPLOYEE_ALREADY_LINKED', 'Esta ficha de personal ya tiene una cuenta de acceso.', 409);
      }
      await this.audit(tx, meta, {
        action: 'user.created',
        entityType: 'user',
        entityId: user.id,
        userId: actor.userId,
        companyId: defaultCompanyId,
        newValues: {
          email: user.email,
          roleCode: role.code,
          companyId: defaultCompanyId,
          companyIds,
          defaultCompanyId,
          permissions: selected,
          credentialMode,
          employeeId: input.employeeId,
          accountStatus,
        },
      });
      return user;
    });
  }

  async updateUser(
    actor: ActorContext,
    userId: string,
    data: { firstName?: string; lastName?: string; phone?: string | null; isActive?: boolean },
    meta: RequestMeta,
  ) {
    await this.assertScopedManagement(actor, userId, { accountWide: true });
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { memberships: true },
    });
    if (!target) {
      throw new AppError('NOT_FOUND', 'El usuario solicitado no existe.', 404);
    }
    const shared = target.memberships.some((membership) => canAccessCompany(actor, membership.companyId));
    if (!shared && !isGeneralAdministrator(actor)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a este usuario.', 403);
    }
    if (!hasUsersManage(actor, target.memberships.map((item) => item.companyId))) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para modificar usuarios.', 403);
    }
    if (data.isActive === false && userId === actor.userId) {
      throw new AppError('FORBIDDEN', 'No puede desactivar su propia cuenta.', 403);
    }
    if (data.isActive === true && target.accountStatus === 'PENDING_ACTIVATION') {
      throw new AppError('ACTIVATION_REQUIRED', 'La cuenta debe aceptarse desde la invitación enviada por correo.', 409);
    }
    const onlyStatus = data.firstName === undefined && data.lastName === undefined && data.phone === undefined;
    if (onlyStatus && data.isActive === true && target.isActive && target.accountStatus === 'ACTIVE') {
      return target;
    }
    if (onlyStatus && data.isActive === false && (!target.isActive || target.accountStatus === 'INACTIVE')) {
      return target;
    }
    if (data.isActive === false) {
      await this.assertCanDeactivate(userId);
    }
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...data,
        ...(data.isActive === false ? { accountStatus: 'INACTIVE' } : {}),
        ...(data.isActive === true ? { accountStatus: 'ACTIVE' } : {}),
      },
    });
    if (data.isActive === false) {
      await this.prisma.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await this.audit(this.prisma, meta, {
      action: 'user.updated',
      entityType: 'user',
      entityId: user.id,
      userId: actor.userId,
      newValues: data as Prisma.InputJsonValue,
    });
    return user;
  }

  async assignCompany(actor: ActorContext, userId: string, companyId: string, meta: RequestMeta): Promise<void> {
    this.assertCompanyManage(actor, companyId, 'users.manage');
    await this.assertScopedManagement(actor, userId);
    if (actor.scopedAccess && userId === actor.userId) {
      throw new AppError('FORBIDDEN', 'No puede modificar sus propias empresas asignadas.', 403);
    }
    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) {
      throw new AppError('NOT_FOUND', 'El usuario solicitado no existe.', 404);
    }
    if (target.scopedAccess || actor.scopedAccess) {
      const company = await this.prisma.company.findUnique({ where: { id: companyId }, select: { isActive: true } });
      if (!company?.isActive) {
        throw new AppError('INVALID_COMPANY', 'La empresa seleccionada no existe o está inactiva.', 400);
      }
    }
    if (actor.scopedAccess) {
      const existingRoles = await this.prisma.userRoleAssignment.findMany({
        where: { userId, isActive: true, OR: [{ companyId }, { companyId: null }] },
        include: { role: true },
      });
      for (const assignment of existingRoles) {
        await this.assertScopedManagement(actor, userId, { companyId, roleCode: assignment.role.code });
      }
    }
    await this.prisma.userCompanyMembership.upsert({
      where: { userId_companyId: { userId, companyId } },
      update: { isActive: true },
      create: { userId, companyId, isDefault: false, isActive: true },
    });
    await this.audit(this.prisma, meta, {
      action: 'user.company.assigned',
      entityType: 'user',
      entityId: userId,
      userId: actor.userId,
      companyId,
      newValues: { companyId },
    });
  }

  async replaceRole(actor: ActorContext, userId: string, companyId: string, roleCode: string, meta: RequestMeta): Promise<void> {
    if (userId === actor.userId) {
      throw new AppError('FORBIDDEN', 'No puede cambiar su propio rol.', 403);
    }
    this.assertCompanyManage(actor, companyId, 'users.manage');
    this.assertRoleAssignment(actor, roleCode, companyId);
    await this.assertScopedManagement(actor, userId, { companyId, roleCode });
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { memberships: true, roleAssignments: { where: { isActive: true }, include: { role: true } } },
    });
    if (!target) {
      throw new AppError('NOT_FOUND', 'El usuario solicitado no existe.', 404);
    }
    const shared = target.memberships.some((membership) => canAccessCompany(actor, membership.companyId));
    if (!shared && !isGeneralAdministrator(actor)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a este usuario.', 403);
    }
    if (!hasUsersManage(actor, target.memberships.map((item) => item.companyId))) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para modificar usuarios.', 403);
    }
    const role = await this.prisma.role.findUnique({ where: { code: roleCode } });
    if (!role || !role.isActive) {
      throw new AppError('NOT_FOUND', 'El rol solicitado no existe.', 404);
    }
    const hasGeneral = target.roleAssignments.some((assignment) => assignment.role.code === GENERAL_ADMINISTRATOR_ROLE && assignment.companyId === null);
    if (hasGeneral && roleCode !== GENERAL_ADMINISTRATOR_ROLE) {
      if (!isGeneralAdministrator(actor)) {
        throw new AppError('FORBIDDEN', 'Solo el administrador general puede cambiar ese rol.', 403);
      }
      await this.assertLastGeneral(userId);
    }
    const scopedCompanyId = roleCode === GENERAL_ADMINISTRATOR_ROLE ? null : companyId;
    const already = target.roleAssignments.some((assignment) => assignment.roleId === role.id && assignment.companyId === scopedCompanyId);
    const othersInScope = target.roleAssignments.some((assignment) => assignment.companyId === scopedCompanyId && assignment.roleId !== role.id);
    if (already && !othersInScope && !(hasGeneral && roleCode !== GENERAL_ADMINISTRATOR_ROLE)) {
      return;
    }
    await this.prisma.$transaction(async (tx) => {
      if (hasGeneral && roleCode !== GENERAL_ADMINISTRATOR_ROLE) {
        const generalIds = target.roleAssignments
          .filter((assignment) => assignment.role.code === GENERAL_ADMINISTRATOR_ROLE && assignment.companyId === null)
          .map((assignment) => assignment.id);
        if (generalIds.length > 0) {
          await tx.userRoleAssignment.updateMany({ where: { id: { in: generalIds } }, data: { isActive: false } });
        }
      }
      await tx.userRoleAssignment.updateMany({
        where: { userId, isActive: true, companyId: scopedCompanyId, roleId: { not: role.id } },
        data: { isActive: false },
      });
      const existing = await tx.userRoleAssignment.findFirst({ where: { userId, roleId: role.id, companyId: scopedCompanyId, isActive: true } });
      if (!existing) {
        await tx.userRoleAssignment.create({
          data: { userId, roleId: role.id, companyId: scopedCompanyId, assignedByUserId: actor.userId, isActive: true },
        });
      }
      await this.audit(tx, meta, {
        action: 'user.role.assigned',
        entityType: 'user_role_assignment',
        entityId: userId,
        userId: actor.userId,
        companyId: scopedCompanyId ?? companyId,
        newValues: { roleCode, companyId, replaced: true },
      });
    });
  }

  async recordUserBulk(
    actor: ActorContext,
    meta: RequestMeta,
    payload: { action: string; companyId?: string; roleCode?: string; results: { id: string; status: string; message?: string }[] },
  ): Promise<void> {
    await this.audit(this.prisma, meta, {
      action: 'user.bulk',
      entityType: 'user',
      userId: actor.userId,
      companyId: payload.companyId ?? actor.activeCompanyId,
      newValues: payload as Prisma.InputJsonValue,
    });
  }

  async assignRole(actor: ActorContext, userId: string, companyId: string, roleCode: string, meta: RequestMeta): Promise<void> {
    this.assertCompanyManage(actor, companyId, 'users.manage');
    this.assertRoleAssignment(actor, roleCode, companyId);
    await this.assertScopedManagement(actor, userId, { companyId, roleCode });
    const role = await this.prisma.role.findUnique({ where: { code: roleCode } });
    if (!role || !role.isActive) {
      throw new AppError('NOT_FOUND', 'El rol solicitado no existe.', 404);
    }
    const scopedCompanyId = roleCode === GENERAL_ADMINISTRATOR_ROLE ? null : companyId;
    const existing = await this.prisma.userRoleAssignment.findFirst({
      where: { userId, roleId: role.id, companyId: scopedCompanyId, isActive: true },
    });
    if (existing) {
      return;
    }
    const assignment = await this.prisma.userRoleAssignment.create({
      data: { userId, roleId: role.id, companyId: scopedCompanyId, assignedByUserId: actor.userId, isActive: true },
    });
    await this.audit(this.prisma, meta, {
      action: 'user.role.assigned',
      entityType: 'user_role_assignment',
      entityId: assignment.id,
      userId: actor.userId,
      companyId: scopedCompanyId ?? companyId,
      newValues: { roleCode },
    });
  }

  async resetPassword(
    actor: ActorContext,
    userId: string,
    passwordHash: string,
    meta: RequestMeta,
    now: Date,
  ): Promise<void> {
    await this.assertScopedManagement(actor, userId, { accountWide: true });
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { memberships: true },
    });
    if (!target) {
      throw new AppError('NOT_FOUND', 'El usuario solicitado no existe.', 404);
    }
    if (!hasUsersManage(actor, target.memberships.map((item) => item.companyId))) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para modificar usuarios.', 403);
    }
    if (target.accountStatus === 'PENDING_ACTIVATION') {
      throw new AppError('ACTIVATION_REQUIRED', 'La cuenta debe aceptarse desde la invitación enviada por correo.', 409);
    }
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    await this.prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    });
    await this.audit(this.prisma, meta, {
      action: 'user.password.reset',
      entityType: 'user',
      entityId: userId,
      userId: actor.userId,
      newValues: { sessionsRevoked: true },
    });
  }

  async revokeRole(actor: ActorContext, assignmentId: string, meta: RequestMeta): Promise<void> {
    const assignment = await this.prisma.userRoleAssignment.findUnique({
      where: { id: assignmentId },
      include: { role: true },
    });
    if (!assignment || !assignment.isActive) {
      throw new AppError('NOT_FOUND', 'La asignación solicitada no existe.', 404);
    }
    if (actor.scopedAccess) {
      await this.assertScopedManagement(actor, assignment.userId, {
        accountWide: assignment.companyId === null,
      });
      if (assignment.userId === actor.userId) {
        throw new AppError('FORBIDDEN', 'No puede cambiar su propio rol.', 403);
      }
      if (assignment.companyId && !canManageUsersIn(actor, assignment.companyId)) {
        throw new AppError('FORBIDDEN', 'No tiene permiso para esta empresa.', 403);
      }
    }
    if (assignment.role.code === GENERAL_ADMINISTRATOR_ROLE && !isGeneralAdministrator(actor)) {
      throw new AppError('FORBIDDEN', 'Solo el administrador general puede modificar ese rol.', 403);
    }
    if (assignment.companyId && !canAccessCompany(actor, assignment.companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a esta empresa.', 403);
    }
    if (assignment.role.code === GENERAL_ADMINISTRATOR_ROLE) {
      const owner = await this.prisma.user.findUnique({
        where: { id: assignment.userId },
        select: { scopedAccess: true },
      });
      const remaining = await this.prisma.userRoleAssignment.count({
        where: {
          roleId: assignment.roleId,
          isActive: true,
          id: { not: assignment.id },
          ...(owner && !owner.scopedAccess ? { user: { scopedAccess: false } } : {}),
        },
      });
      if (remaining === 0) {
        throw new AppError('CONFLICT', 'Debe permanecer al menos un administrador general.', 409);
      }
    }
    await this.prisma.userRoleAssignment.update({
      where: { id: assignment.id },
      data: { isActive: false },
    });
    await this.audit(this.prisma, meta, {
      action: 'user.role.revoked',
      entityType: 'user_role_assignment',
      entityId: assignment.id,
      userId: actor.userId,
      companyId: assignment.companyId,
      newValues: { roleCode: assignment.role.code, targetUserId: assignment.userId },
    });
  }

  async listRoles() {
    return this.prisma.role.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: { permissions: { include: { permission: true } } },
    });
  }

  async listAudit(actor: ActorContext, category?: string) {
    const companies = isGeneralAdministrator(actor)
      ? undefined
      : actor.memberships.map((membership) => membership.companyId);
    const rows = await this.prisma.auditLog.findMany({
      where: companies ? { OR: [{ companyId: { in: companies } }, { userId: actor.userId }] } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: {
        user: { select: { email: true, firstName: true, lastName: true } },
        company: { select: { legalName: true } },
      },
    });
    return rows
      .map((row) => ({ ...row, category: auditCategory(row.action) }))
      .filter((row) => !category || row.category === category);
  }

  async auditCategoryCounts(actor: ActorContext) {
    const rows = await this.listAudit(actor);
    return rows.reduce<Record<string, number>>((counts, row) => {
      counts[row.category] = (counts[row.category] ?? 0) + 1;
      return counts;
    }, {});
  }

  async auditDirectory(
    actor: ActorContext,
    query: { page: number; pageSize: number; period?: string; category?: string; eventType?: string; severity?: string; companyId?: string; search?: string },
  ) {
    const indicatorWhere = { AND: [this.auditScope(actor, query.companyId), auditPeriodWhere(query.period)] };
    const listWhere = { AND: [indicatorWhere, auditCategoryWhere(query.category), auditEventWhere(query.eventType), auditSeverityWhere(query.severity), await this.auditSearchWhere(query.search)] };
    const administrative = { OR: [
      { action: { startsWith: 'user.' } },
      { action: { startsWith: 'company.' } },
      { action: { startsWith: 'settings.' } },
      { action: { startsWith: 'access.' } },
    ] };
    const [total, access, adminEvents, critical, users, companiesCount, web, mobile, warehouse, modules, filtered, items] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where: indicatorWhere }),
      this.prisma.auditLog.count({ where: { AND: [indicatorWhere, auditCategoryWhere('access')] } }),
      this.prisma.auditLog.count({ where: { AND: [indicatorWhere, administrative] } }),
      this.prisma.auditLog.count({ where: { AND: [indicatorWhere, auditSeverityWhere('critical')] } }),
      this.prisma.auditLog.count({ where: { AND: [indicatorWhere, auditCategoryWhere('users')] } }),
      this.prisma.auditLog.count({ where: { AND: [indicatorWhere, auditCategoryWhere('companies')] } }),
      this.prisma.auditLog.count({ where: { AND: [indicatorWhere, auditCategoryWhere('web')] } }),
      this.prisma.auditLog.count({ where: { AND: [indicatorWhere, auditCategoryWhere('mobile')] } }),
      this.prisma.auditLog.count({ where: { AND: [indicatorWhere, auditCategoryWhere('warehouse')] } }),
      this.prisma.auditLog.count({ where: { AND: [indicatorWhere, auditCategoryWhere('modules')] } }),
      this.prisma.auditLog.count({ where: listWhere }),
      this.prisma.auditLog.findMany({ where: listWhere, orderBy: { createdAt: 'desc' }, skip: query.page * query.pageSize, take: query.pageSize, include: auditInclude }),
    ]);
    return {
      items,
      total: filtered,
      indicators: { total, access, administrative: adminEvents, critical },
      categoryCounts: { access, users, companies: companiesCount, web, mobile, warehouse, modules, all: total },
      companies: await this.auditCompanies(actor),
    };
  }

  async findAuditEvent(actor: ActorContext, eventId: string) {
    const row = await this.prisma.auditLog.findUnique({ where: { id: eventId }, include: auditInclude });
    if (!row || !this.canReadAudit(actor, row.companyId, row.userId)) {
      throw new AppError('NOT_FOUND', 'El evento solicitado no existe.', 404);
    }
    return row;
  }

  async exportAuditRows(
    actor: ActorContext,
    query: { period?: string; category?: string; eventType?: string; severity?: string; companyId?: string; search?: string },
  ) {
    const where = { AND: [this.auditScope(actor, query.companyId), auditPeriodWhere(query.period), auditCategoryWhere(query.category), auditEventWhere(query.eventType), auditSeverityWhere(query.severity), await this.auditSearchWhere(query.search)] };
    const total = await this.prisma.auditLog.count({ where });
    if (total > 5000) {
      throw new AppError('EXPORT_TOO_LARGE', 'La exportación supera 5000 eventos. Acote el periodo o los filtros.', 413);
    }
    return this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, include: auditInclude });
  }

  async recordAuditExport(actor: ActorContext, meta: RequestMeta, payload: Prisma.InputJsonValue): Promise<void> {
    await this.audit(this.prisma, meta, {
      action: 'audit.exported',
      entityType: 'audit_log',
      userId: actor.userId,
      companyId: actor.activeCompanyId,
      newValues: payload,
    });
  }

  async dashboardSummary(actor: ActorContext) {
    const companies = await this.listCompanies(actor);
    const companyIds = companies.map((company) => company.id);
    const userWhere = isGeneralAdministrator(actor)
      ? {}
      : { memberships: { some: { companyId: { in: companyIds }, isActive: true } } };
    const [totalUsers, activeUsers, pendingUsers, inactiveUsers] = await Promise.all([
      this.prisma.user.count({ where: userWhere }),
      this.prisma.user.count({ where: { ...userWhere, accountStatus: 'ACTIVE', isActive: true } }),
      this.prisma.user.count({ where: { ...userWhere, accountStatus: 'PENDING_ACTIVATION' } }),
      this.prisma.user.count({ where: { ...userWhere, accountStatus: 'INACTIVE' } }),
    ]);
    const since = limaStartOfDay();
    const auditWhere = {
      ...(isGeneralAdministrator(actor) ? {} : { companyId: { in: companyIds } }),
    };
    const auditEventsToday = await this.prisma.auditLog.count({
      where: { ...auditWhere, createdAt: { gte: since } },
    });
    const recent = await this.prisma.auditLog.findMany({
      where: auditWhere,
      orderBy: { createdAt: 'desc' },
      take: 12,
      include: { user: { select: { email: true, firstName: true, lastName: true } } },
    });
    const usersByCompany = await Promise.all(
      companies.map(async (company) => ({
        companyId: company.id,
        legalName: company.legalName,
        total: await this.prisma.user.count({ where: { memberships: { some: { companyId: company.id, isActive: true } } } }),
        active: await this.prisma.user.count({
          where: { accountStatus: 'ACTIVE', memberships: { some: { companyId: company.id, isActive: true } } },
        }),
      })),
    );
    const companyScope = isGeneralAdministrator(actor) ? {} : { companyId: { in: companyIds } };
    const visible = (permission: string) => isGeneralAdministrator(actor) || companyIds.some((id) => hasPermission(actor, permission, id));
    const [employees, customers, suppliers, products] = await Promise.all([
      visible('staff.view') ? this.prisma.employee.count({ where: { deletedAt: null, ...companyScope } }) : Promise.resolve(null),
      visible('customers.view') ? this.prisma.customer.count({ where: { deletedAt: null, ...companyScope } }) : Promise.resolve(null),
      visible('suppliers.view') ? this.prisma.supplier.count({ where: { deletedAt: null, ...companyScope } }) : Promise.resolve(null),
      visible('warehouse.view') ? this.prisma.product.count({ where: { deletedAt: null, ...companyScope } }) : Promise.resolve(null),
    ]);
    const domestic = visible('customers.view') ? await this.prisma.customer.count({ where: { deletedAt: null, customerType: 'DOMESTIC', ...companyScope } }) : null;
    const corporate = visible('customers.view') ? await this.prisma.customer.count({ where: { deletedAt: null, customerType: 'CORPORATE', ...companyScope } }) : null;
    return {
      companies: { total: companies.length, active: companies.filter((company) => company.isActive).length },
      users: { total: totalUsers, active: activeUsers, pendingActivation: pendingUsers, inactive: inactiveUsers },
      personnel: employees === null ? null : { total: employees },
      customers: customers === null ? null : { total: customers, domestic, corporate },
      suppliers: suppliers === null ? null : { total: suppliers },
      products: products === null ? null : { total: products },
      billing: null,
      collections: null,
      timezone: 'America/Lima',
      auditEventsToday,
      usersByCompany,
      recentAccess: recent.filter((row) => row.action.startsWith('auth.')).slice(0, 6),
      recentAudit: recent.slice(0, 6),
    };
  }

  async getSessionControlPolicy(): Promise<SessionControlPolicy> {
    const row = await this.prisma.platformSetting.findUnique({ where: { settingKey: 'session.control_policy' } });
    if (row?.settingValue) {
      return parseSessionControlPolicy(row.settingValue);
    }
    const legacy = await this.prisma.platformSetting.findUnique({ where: { settingKey: 'session.idle_timeout_ms' } });
    if (legacy?.settingValue && typeof legacy.settingValue === 'object' && legacy.settingValue !== null && 'milliseconds' in legacy.settingValue) {
      const milliseconds = Number((legacy.settingValue as { milliseconds: unknown }).milliseconds);
      if (Number.isFinite(milliseconds)) {
        return {
          ...DEFAULT_SESSION_CONTROL_POLICY,
          sessionPolicy: 'IDLE_TIMEOUT',
          idleTimeoutMinutes: nearestIdleTimeoutMinutes(milliseconds),
        };
      }
    }
    return { ...DEFAULT_SESSION_CONTROL_POLICY };
  }

  async idleTimeoutMs(): Promise<number> {
    const policy = await this.getSessionControlPolicy();
    return policy.idleTimeoutMinutes * 60_000;
  }

  async saveSessionControlPolicy(
    actor: ActorContext,
    next: SessionControlPolicy,
    meta: RequestMeta,
  ): Promise<SessionControlPolicy> {
    const previous = await this.getSessionControlPolicy();
    const payload = {
      sessionPolicy: next.sessionPolicy,
      idleTimeoutMinutes: next.idleTimeoutMinutes,
      absoluteTimeoutMinutes: next.absoluteTimeoutMinutes,
    };
    await this.prisma.platformSetting.upsert({
      where: { settingKey: 'session.control_policy' },
      create: {
        settingKey: 'session.control_policy',
        settingValue: payload,
        updatedByUserId: actor.userId,
      },
      update: {
        settingValue: payload,
        updatedByUserId: actor.userId,
      },
    });
    await this.audit(this.prisma, meta, {
      action: 'settings.session_policy.updated',
      entityType: 'platform_setting',
      userId: actor.userId,
      oldValues: {
        sessionPolicy: previous.sessionPolicy,
        idleTimeoutMinutes: previous.idleTimeoutMinutes,
        absoluteTimeoutMinutes: previous.absoluteTimeoutMinutes,
      },
      newValues: payload,
    });
    return next;
  }

  /** @deprecated Prefer saveSessionControlPolicy. Conservado para compatibilidad de pruebas. */
  async saveIdleTimeout(actor: ActorContext, milliseconds: number, meta: RequestMeta): Promise<number> {
    const minutes = nearestIdleTimeoutMinutes(milliseconds);
    await this.saveSessionControlPolicy(
      actor,
      {
        sessionPolicy: 'IDLE_TIMEOUT',
        idleTimeoutMinutes: minutes,
        absoluteTimeoutMinutes: (await this.getSessionControlPolicy()).absoluteTimeoutMinutes,
      },
      meta,
    );
    return minutes * 60_000;
  }

  async getPlatformPreferences(): Promise<PlatformPreferences> {
    const [timezone, language] = await Promise.all([
      this.prisma.platformSetting.findUnique({ where: { settingKey: 'platform.timezone' } }),
      this.prisma.platformSetting.findUnique({ where: { settingKey: 'platform.language' } }),
    ]);
    return {
      timezone: parsePlatformTimezone(timezone?.settingValue),
      language: parsePlatformLanguage(language?.settingValue),
    };
  }

  async savePlatformPreferences(
    actor: ActorContext,
    next: PlatformPreferences,
    meta: RequestMeta,
  ): Promise<PlatformPreferences> {
    const previous = await this.getPlatformPreferences();
    await this.prisma.$transaction([
      this.prisma.platformSetting.upsert({
        where: { settingKey: 'platform.timezone' },
        create: { settingKey: 'platform.timezone', settingValue: { iana: next.timezone }, updatedByUserId: actor.userId },
        update: { settingValue: { iana: next.timezone }, updatedByUserId: actor.userId },
      }),
      this.prisma.platformSetting.upsert({
        where: { settingKey: 'platform.language' },
        create: { settingKey: 'platform.language', settingValue: { locale: next.language }, updatedByUserId: actor.userId },
        update: { settingValue: { locale: next.language }, updatedByUserId: actor.userId },
      }),
    ]);
    await this.audit(this.prisma, meta, {
      action: 'settings.preferences.updated',
      entityType: 'platform_setting',
      userId: actor.userId,
      oldValues: { timezone: previous.timezone, language: previous.language },
      newValues: { timezone: next.timezone, language: next.language },
    });
    return next;
  }

  async internalNotificationsEnabled(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { internalNotificationsEnabled: true },
    });
    return user?.internalNotificationsEnabled ?? true;
  }

  async saveInternalNotificationsEnabled(
    actor: ActorContext,
    enabled: boolean,
    meta: RequestMeta,
  ): Promise<boolean> {
    const previous = await this.internalNotificationsEnabled(actor.userId);
    await this.prisma.user.update({
      where: { id: actor.userId },
      data: { internalNotificationsEnabled: enabled },
    });
    await this.audit(this.prisma, meta, {
      action: 'settings.notifications.updated',
      entityType: 'user',
      entityId: actor.userId,
      userId: actor.userId,
      oldValues: { internalNotificationsEnabled: previous },
      newValues: { internalNotificationsEnabled: enabled },
    });
    return enabled;
  }

  async issueInvitation(
    userId: string,
    pepper: string,
    now: Date,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<{ token: string; expiresAt: Date }> {
    const token = createInvitationToken();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
    await this.prisma.$transaction(async (tx) => {
      await tx.userInvitation.updateMany({
        where: { userId, usedAt: null, invalidatedAt: null },
        data: { invalidatedAt: now },
      });
      await tx.userInvitation.create({
        data: { userId, tokenHash: hashInvitationToken(pepper, token), expiresAt },
      });
      await this.audit(tx, meta, {
        action: 'user.invitation.issued',
        entityType: 'user',
        entityId: userId,
        userId: actorUserId,
        newValues: { expiresAt: expiresAt.toISOString() },
      });
    });
    return { token, expiresAt };
  }

  async acceptInvitation(token: string, pepper: string, passwordHash: string, now: Date, meta: RequestMeta): Promise<void> {
    const invitation = await this.prisma.userInvitation.findUnique({
      where: { tokenHash: hashInvitationToken(pepper, token) },
      include: { user: true },
    });
    if (!invitation || invitation.usedAt || invitation.invalidatedAt || invitation.expiresAt <= now) {
      throw new AppError('INVALID_INVITATION', 'La invitación no es válida o ya venció.', 400);
    }
    if (invitation.user.accountStatus !== 'PENDING_ACTIVATION') {
      throw new AppError('INVALID_INVITATION', 'La invitación no es válida o ya venció.', 400);
    }
    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.userInvitation.updateMany({
        where: { id: invitation.id, usedAt: null, invalidatedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) {
        throw new AppError('INVALID_INVITATION', 'La invitación no es válida o ya venció.', 400);
      }
      const activated = await tx.user.updateMany({
        where: { id: invitation.userId, accountStatus: 'PENDING_ACTIVATION' },
        data: { passwordHash, isActive: true, accountStatus: 'ACTIVE', activatedAt: now },
      });
      if (activated.count !== 1) {
        throw new AppError('INVALID_INVITATION', 'La invitación no es válida o ya venció.', 400);
      }
      await this.audit(tx, meta, {
        action: 'user.activated',
        entityType: 'user',
        entityId: invitation.userId,
        userId: invitation.userId,
        newValues: { accountStatus: 'ACTIVE' },
      });
    });
  }

  async deleteCompany(actor: ActorContext, companyId: string, meta: RequestMeta): Promise<void> {
    await this.getCompany(actor, companyId);
    const [memberships, assignments, sessions, audits, settings, employees] = await Promise.all([
      this.prisma.userCompanyMembership.count({ where: { companyId } }),
      this.prisma.userRoleAssignment.count({ where: { companyId } }),
      this.prisma.userSession.count({ where: { activeCompanyId: companyId } }),
      this.prisma.auditLog.count({ where: { companyId } }),
      this.prisma.companySetting.count({ where: { companyId } }),
      this.prisma.employee.count({ where: { companyId, deletedAt: null } }),
    ]);
    if (memberships + assignments + sessions + audits + settings + employees > 0) {
      throw new AppError(
        'COMPANY_IN_USE',
        'La empresa tiene registros relacionados. Puede desactivarla para conservar la integridad.',
        409,
      );
    }
    await this.prisma.company.delete({ where: { id: companyId } });
    await this.audit(this.prisma, meta, {
      action: 'company.deleted',
      entityType: 'company',
      entityId: companyId,
      userId: actor.userId,
      newValues: { companyId },
    });
  }

  private auditScope(actor: ActorContext, companyId?: string): Prisma.AuditLogWhereInput {
    if (companyId) {
      if (!canAccessCompany(actor, companyId)) {
        throw new AppError('FORBIDDEN', 'No tiene acceso a esta empresa.', 403);
      }
      return { companyId };
    }
    if (isGeneralAdministrator(actor)) return {};
    const ids = actor.memberships.map((membership) => membership.companyId);
    return { OR: [{ companyId: { in: ids } }, { userId: actor.userId }] };
  }

  private async auditSearchWhere(search?: string): Promise<Prisma.AuditLogWhereInput> {
    const text = search?.trim();
    if (!text) return {};
    const ipRows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM audit_logs
      WHERE ip_address IS NOT NULL
        AND position(lower(${text}) in lower(ip_address::text)) > 0
    `;
    return auditSearchWhere(text, ipRows.map((row) => row.id));
  }

  private canReadAudit(actor: ActorContext, companyId: string | null, userId: string | null): boolean {
    if (isGeneralAdministrator(actor)) return true;
    if (companyId && canAccessCompany(actor, companyId)) return true;
    return userId === actor.userId;
  }

  private async auditCompanies(actor: ActorContext): Promise<{ id: string; legalName: string }[]> {
    if (isGeneralAdministrator(actor)) {
      return this.prisma.company.findMany({ select: { id: true, legalName: true }, orderBy: { legalName: 'asc' } });
    }
    return actor.memberships.map((membership) => ({ id: membership.companyId, legalName: membership.legalName }));
  }

  async assertScopedUserManagement(actor: ActorContext, userId: string): Promise<void> {
    await this.assertScopedManagement(actor, userId, { accountWide: true });
  }

  /** Impide que una cuenta limitada administre cuentas con mayor alcance o escale privilegios. */
  private async assertScopedManagement(
    actor: ActorContext,
    userId: string,
    options: { accountWide?: boolean; companyId?: string; roleCode?: string } = {},
  ): Promise<void> {
    if (!actor.scopedAccess) return;
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberships: { where: { isActive: true } },
        roleAssignments: { where: { isActive: true }, include: { role: true } },
      },
    });
    if (!target) {
      throw new AppError('NOT_FOUND', 'El usuario solicitado no existe.', 404);
    }

    const managed = target.memberships
      .map((membership) => membership.companyId)
      .filter((companyId) => canManageUsersIn(actor, companyId));
    if (managed.length === 0) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para modificar este usuario.', 403);
    }
    const targetGlobal = !target.scopedAccess && target.roleAssignments.some(
      (assignment) => assignment.role.code === GENERAL_ADMINISTRATOR_ROLE && assignment.companyId === null,
    );
    if (targetGlobal) {
      throw new AppError('FORBIDDEN', 'No puede modificar una cuenta con alcance corporativo global.', 403);
    }
    if (userId !== actor.userId) {
      const details = await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          roleAssignments: {
            where: { isActive: true, role: { isActive: true } },
            include: {
              role: {
                include: { permissions: { where: { isGranted: true }, include: { permission: true } } },
              },
            },
          },
          permissionGrants: true,
          permissionOverrides: { include: { permission: { select: { code: true } } } },
        },
      });
      let grants: GrantView[] = details.roleAssignments.map((assignment) => ({
        assignmentId: assignment.id,
        roleCode: assignment.role.code,
        roleName: assignment.role.name,
        companyId: assignment.companyId,
        permissions: assignment.role.permissions.map((item) => item.permission.code),
      }));
      for (const grant of details.permissionGrants) {
        grants.push({
          assignmentId: `direct:${grant.id}`,
          roleCode: 'direct_grant',
          roleName: 'Permisos directos',
          companyId: grant.companyId,
          permissions: [grant.permissionCode],
        });
      }
      const membershipIds = new Set(target.memberships.map((membership) => membership.companyId));
      if (target.scopedAccess) {
        grants = effectiveScopedGrants(grants, details.permissionOverrides, membershipIds);
      }
      const compared = options.accountWide
        ? managed
        : options.companyId
          ? managed.filter((id) => id === options.companyId)
          : managed;
      for (const companyId of compared) {
        const allowed = new Set(permissionsFor(actor, companyId));
        const targetPermissions = grants
          .filter((grant) => grant.companyId === null || grant.companyId === companyId)
          .flatMap((grant) => grant.permissions);
        if (targetPermissions.some((code) => !allowed.has(code))) {
          throw new AppError('FORBIDDEN', 'No puede administrar una cuenta con permisos superiores a los suyos.', 403);
        }
      }
    }
    if (
      options.accountWide &&
      target.memberships.some((membership) => !canManageUsersIn(actor, membership.companyId))
    ) {
      throw new AppError('FORBIDDEN', 'Este usuario pertenece a empresas que usted no administra.', 403);
    }
    if (options.roleCode !== undefined) {
      if (userId === actor.userId) {
        throw new AppError('FORBIDDEN', 'No puede cambiar su propio rol.', 403);
      }
      const companyId = options.companyId;
      if (!companyId || !canManageUsersIn(actor, companyId)) {
        throw new AppError('FORBIDDEN', 'No tiene permiso para asignar roles en esta empresa.', 403);
      }
      const role = await this.prisma.role.findUnique({
        where: { code: options.roleCode },
        include: { permissions: { where: { isGranted: true }, include: { permission: true } } },
      });
      if (!role || !role.isActive) {
        throw new AppError('NOT_FOUND', 'El rol solicitado no existe.', 404);
      }
      if (role.code === GENERAL_ADMINISTRATOR_ROLE && !canAssignGeneralRole(actor)) {
        throw new AppError('FORBIDDEN', 'Solo el administrador general puede asignar ese rol.', 403);
      }
      const overrides = target.scopedAccess
        ? await this.prisma.userPermissionOverride.findMany({
            where: { userId },
            include: { permission: { select: { code: true } } },
          })
        : [];
      const effective = new Set(role.permissions.map((item) => item.permission.code));
      for (const override of overrides) {
        if (override.isGranted) effective.add(override.permission.code);
        else effective.delete(override.permission.code);
      }
      const affectedCompanies =
        role.code === GENERAL_ADMINISTRATOR_ROLE
          ? target.memberships.map((membership) => membership.companyId).concat(companyId)
          : [companyId];
      for (const affected of new Set(affectedCompanies)) {
        if (!canManageUsersIn(actor, affected)) {
          throw new AppError('FORBIDDEN', 'No tiene permiso para asignar roles en esta empresa.', 403);
        }
        const allowed = new Set(permissionsFor(actor, affected));
        if ([...effective].some((code) => !allowed.has(code))) {
          throw new AppError('FORBIDDEN', 'No puede asignar un rol con permisos que usted no puede delegar.', 403);
        }
      }
    }
  }

  private assertCompanyManage(actor: ActorContext, companyId: string, permission: string): void {
    if (!canAccessCompany(actor, companyId) || !actorHas(actor, permission, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para esta empresa.', 403);
    }
  }

  private async assertLastGeneral(userId: string): Promise<void> {
    const remaining = await this.prisma.userRoleAssignment.count({
      where: {
        isActive: true,
        userId: { not: userId },
        role: { code: GENERAL_ADMINISTRATOR_ROLE },
        user: { isActive: true, accountStatus: 'ACTIVE', scopedAccess: false },
      },
    });
    if (remaining === 0) {
      throw new AppError('LAST_ADMINISTRATOR', 'Debe permanecer al menos un administrador general activo.', 409);
    }
  }

  private async assertCanDeactivate(userId: string): Promise<void> {
    const target = await this.prisma.user.findUnique({ where: { id: userId }, select: { scopedAccess: true } });
    const assignments = await this.prisma.userRoleAssignment.findMany({
      where: { userId, isActive: true },
      include: { role: true },
    });
    for (const assignment of assignments) {
      if (assignment.role.code === GENERAL_ADMINISTRATOR_ROLE) {
        const remaining = await this.prisma.userRoleAssignment.count({
          where: {
            roleId: assignment.roleId,
            isActive: true,
            userId: { not: userId },
            user: {
              isActive: true,
              accountStatus: 'ACTIVE',
              ...(target?.scopedAccess ? {} : { scopedAccess: false }),
            },
          },
        });
        if (remaining === 0) {
          throw new AppError('LAST_ADMINISTRATOR', 'Debe permanecer al menos un administrador general activo.', 409);
        }
      }
      if (assignment.role.code === ADMINISTRATOR_ROLE && assignment.companyId) {
        const remainingCompanyAdmins = await this.prisma.userRoleAssignment.count({
          where: {
            roleId: assignment.roleId,
            companyId: assignment.companyId,
            isActive: true,
            userId: { not: userId },
            user: { isActive: true, accountStatus: 'ACTIVE' },
          },
        });
        const remainingGeneralAdmins = await this.prisma.userRoleAssignment.count({
          where: {
            isActive: true,
            companyId: null,
            userId: { not: userId },
            role: { code: GENERAL_ADMINISTRATOR_ROLE, isActive: true },
            user: { isActive: true, accountStatus: 'ACTIVE', scopedAccess: false },
          },
        });
        if (remainingCompanyAdmins === 0 && remainingGeneralAdmins === 0) {
          throw new AppError('LAST_ADMINISTRATOR', 'Debe permanecer al menos un administrador activo en la empresa.', 409);
        }
      }
    }
  }

  private assertRoleAssignment(actor: ActorContext, roleCode: string, companyId: string): void {
    if (roleCode === GENERAL_ADMINISTRATOR_ROLE && !canAssignGeneralRole(actor)) {
      throw new AppError('FORBIDDEN', 'Solo el administrador general puede asignar ese rol.', 403);
    }
    if (!actorHas(actor, 'users.manage', companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para asignar roles.', 403);
    }
  }

  private async loadActor(db: Database, tokenHash: string): Promise<ActorContext | null> {
    const session = await db.userSession.findUnique({
      where: { sessionTokenHash: tokenHash },
      include: {
        user: {
          include: {
            memberships: { where: { isActive: true }, include: { company: true } },
            roleAssignments: {
              where: { isActive: true, role: { isActive: true } },
              include: {
                role: {
                  include: {
                    permissions: { where: { isGranted: true }, include: { permission: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!session || !session.user.isActive || session.user.accountStatus !== 'ACTIVE') {
      return null;
    }
    const memberships: MembershipView[] = session.user.memberships
      .filter((membership) => membership.company.isActive)
      .map((membership) => ({
        companyId: membership.companyId,
        legalName: membership.company.legalName,
        tradeName: membership.company.tradeName,
        isDefault: membership.isDefault,
      }));
    const grants: GrantView[] = session.user.roleAssignments.map((assignment) => ({
      assignmentId: assignment.id,
      roleCode: assignment.role.code,
      roleName: assignment.role.name,
      companyId: assignment.companyId,
      permissions: assignment.role.permissions.map((item) => item.permission.code),
    }));
    const directGrants = await db.userPermissionGrant.findMany({ where: { userId: session.userId } });
    const grouped = new Map<string, string[]>();
    for (const grant of directGrants) {
      const key = grant.companyId ?? '';
      grouped.set(key, [...(grouped.get(key) ?? []), grant.permissionCode]);
    }
    for (const [companyKey, permissions] of grouped) {
      grants.push({
        assignmentId: `direct:${companyKey || 'global'}`,
        roleCode: 'direct_grant',
        roleName: 'Permisos directos',
        companyId: companyKey || null,
        permissions,
      });
    }
    if (session.user.scopedAccess) {
      if (session.user.accountStatus !== 'ACTIVE') return null;
      const overrides = await db.userPermissionOverride.findMany({
        where: { userId: session.userId },
        include: { permission: { select: { code: true } } },
      });
      const membershipIds = new Set(memberships.map((membership) => membership.companyId));
      let activeCompanyId = session.activeCompanyId;
      if (!activeCompanyId || !membershipIds.has(activeCompanyId)) {
        activeCompanyId =
          memberships.find((membership) => membership.isDefault)?.companyId ??
          memberships[0]?.companyId ??
          null;
      }
      return {
        userId: session.userId,
        email: session.user.email,
        firstName: session.user.firstName,
        lastName: session.user.lastName,
        sessionId: session.id,
        activeCompanyId,
        memberships,
        grants: effectiveScopedGrants(grants, overrides, membershipIds),
        scopedAccess: true,
      };
    }
    const legacyOverrides = await db.userPermissionOverride.findMany({
      where: { userId: session.userId },
      include: { permission: { select: { code: true } } },
    });
    return {
      userId: session.userId,
      email: session.user.email,
      firstName: session.user.firstName,
      lastName: session.user.lastName,
      sessionId: session.id,
      activeCompanyId: session.activeCompanyId,
      memberships,
      grants: effectiveGlobalGrants(grants, legacyOverrides),
    };
  }

  async accountPhotoUpdatedAt(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { photoPath: true, photoUpdatedAt: true },
    });
    if (!user?.photoPath || !user.photoUpdatedAt) return null;
    return user.photoUpdatedAt.toISOString();
  }

  async saveLogo(
    companyId: string,
    data: { logoPath: string | null; logoFileName: string | null; logoMimeType: string | null; logoSizeBytes: bigint | null },
  ) {
    return this.prisma.company.update({
      where: { id: companyId },
      data: { ...data, logoUpdatedAt: new Date() },
      include: companyProfile,
    });
  }

  async taxSecretsPresent(companyId: string): Promise<boolean> {
    const row = await this.prisma.companyTaxCredential.findUnique({
      where: { companyId },
      select: {
        certificateStatus: true,
        certificatePath: true,
        certificatePasswordCipher: true,
        solUserCipher: true,
        solSecretCipher: true,
      },
    });
    return Boolean(
      row?.certificateStatus === 'CONFIGURED' &&
        row.certificatePath &&
        row.certificatePasswordCipher &&
        row.solUserCipher &&
        row.solSecretCipher,
    );
  }

  async saveTaxCredential(
    companyId: string,
    data: {
      solUserCipher?: string;
      solSecretCipher?: string;
      solUserHint?: string;
      certificatePath?: string;
      certificateFileName?: string;
      certificatePasswordCipher?: string;
      certificateStatus: 'NONE' | 'CONFIGURED' | 'ERROR';
    },
    userId: string,
  ) {
    return this.prisma.companyTaxCredential.upsert({
      where: { companyId },
      create: { companyId, ...data, updatedByUserId: userId },
      update: { ...data, updatedByUserId: userId },
      select: { certificateStatus: true, solUserHint: true },
    });
  }

  async taxCredentialFile(companyId: string) {
    return this.prisma.companyTaxCredential.findUnique({
      where: { companyId },
      select: { certificatePath: true, certificateFileName: true, certificatePasswordCipher: true, solUserCipher: true, solSecretCipher: true },
    });
  }

  async recordCompanyEvent(
    actor: ActorContext,
    meta: RequestMeta,
    action: string,
    companyId: string,
    values: Prisma.InputJsonValue,
  ): Promise<void> {
    await this.audit(this.prisma, meta, {
      action,
      entityType: 'company',
      entityId: companyId,
      userId: actor.userId,
      companyId,
      newValues: values,
    });
  }

  async recordCompanyLookup(actor: ActorContext, meta: RequestMeta, maskedDocument: string): Promise<void> {
    await this.audit(this.prisma, meta, {
      action: 'company.lookup',
      entityType: 'company',
      userId: actor.userId,
      companyId: actor.activeCompanyId,
      newValues: { source: 'ruc', document: maskedDocument },
    });
  }

  private async audit(db: Database, meta: RequestMeta, draft: AuditDraft): Promise<void> {
    await db.auditLog.create({
      data: {
        action: draft.action,
        entityType: draft.entityType,
        entityId: draft.entityId ?? null,
        companyId: draft.companyId ?? null,
        userId: draft.userId ?? null,
        oldValues: draft.oldValues,
        newValues: draft.newValues,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });
  }
}

const companyProfile = {
  taxCredential: { select: { certificateStatus: true, solUserHint: true } },
} satisfies Prisma.CompanyInclude;

const userInclude = {
  memberships: { where: { isActive: true }, include: { company: true } },
  roleAssignments: { where: { isActive: true }, include: { role: true, company: true } },
} satisfies Prisma.UserInclude;

const userDetailInclude = {
  memberships: { where: { isActive: true }, include: { company: true } },
  roleAssignments: {
    where: { isActive: true },
    include: { role: { include: { permissions: { include: { permission: true } } } }, company: true },
  },
  permissionGrants: true,
  permissionOverrides: { include: { permission: { select: { code: true } } } },
} satisfies Prisma.UserInclude;

const auditInclude = {
  user: { select: { email: true, firstName: true, lastName: true } },
  company: { select: { legalName: true } },
} satisfies Prisma.AuditLogInclude;

function auditPeriodWhere(period?: string): Prisma.AuditLogWhereInput {
  if (period === 'today') return { createdAt: { gte: limaStartOfDay() } };
  if (period === '7' || period === '30') {
    const start = limaStartOfDay();
    const days = period === '7' ? 6 : 29;
    return { createdAt: { gte: new Date(start.getTime() - days * 24 * 60 * 60 * 1000) } };
  }
  return {};
}

function auditCategoryWhere(code?: string): Prisma.AuditLogWhereInput {
  if (!code) return {};
  const prefixes = categoryPrefixes(code);
  if (!prefixes) return { id: '00000000-0000-0000-0000-000000000000' };
  if (prefixes.exclude.length > 0) {
    return { NOT: { OR: prefixes.exclude.map((prefix) => ({ action: { startsWith: prefix } })) } };
  }
  return { OR: prefixes.include.map((prefix) => ({ action: { startsWith: prefix } })) };
}

function auditEventWhere(kind?: string): Prisma.AuditLogWhereInput {
  const catalog = kind ? eventTypeFilter(kind) : null;
  if (!catalog) return {};
  return { OR: [
    ...(catalog.actions.length > 0 ? [{ action: { in: catalog.actions } }] : []),
    ...catalog.endsWith.map((suffix) => ({ action: { endsWith: suffix } })),
  ] };
}

function auditSeverityWhere(severity?: string): Prisma.AuditLogWhereInput {
  const level = severityFilter(severity ?? '');
  if (!level) return {};
  const critical: Prisma.AuditLogWhereInput = { OR: [{ action: { in: criticalActions() } }, { action: { endsWith: '.failed' } }] };
  const warning: Prisma.AuditLogWhereInput = { OR: [
    { action: { in: warningActions() } },
    { action: { endsWith: '.deactivated' } },
    { action: { endsWith: '_deactivated' } },
    { action: { endsWith: '.deleted' } },
    { AND: [{ action: 'user.updated' }, { newValues: { path: ['isActive'], equals: false } }] },
  ] };
  if (level === 'critical') return critical;
  if (level === 'warning') return warning;
  return { NOT: { OR: [critical, warning] } };
}

function auditSearchWhere(search?: string, ipIds: string[] = []): Prisma.AuditLogWhereInput {
  const text = search?.trim();
  if (!text) return {};
  const or: Prisma.AuditLogWhereInput[] = [
    { action: { contains: text, mode: 'insensitive' } },
    { entityType: { contains: text, mode: 'insensitive' } },
    { user: { is: { OR: [
      { email: { contains: text, mode: 'insensitive' } },
      { firstName: { contains: text, mode: 'insensitive' } },
      { lastName: { contains: text, mode: 'insensitive' } },
    ] } } },
    { company: { is: { legalName: { contains: text, mode: 'insensitive' } } } },
  ];
  if (ipIds.length > 0) or.push({ id: { in: ipIds } });
  const titled = actionsMatchingTitle(text);
  if (titled.length > 0) or.push({ action: { in: titled } });
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text)) {
    or.push({ id: text }, { entityId: text }, { correlationId: text });
  }
  if (text.toLocaleLowerCase('es') === 'no identificado') or.push({ userId: null });
  return { OR: or };
}

function accountStatusWhere(status?: 'active' | 'pending' | 'inactive'): Prisma.UserWhereInput {
  if (status === 'active') return { accountStatus: 'ACTIVE', isActive: true };
  if (status === 'pending') return { accountStatus: 'PENDING_ACTIVATION' };
  if (status === 'inactive') {
    return { OR: [{ accountStatus: 'INACTIVE' }, { isActive: false, NOT: { accountStatus: 'PENDING_ACTIVATION' } }] };
  }
  return {};
}

function limaStartOfDay(now = new Date()): Date {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return new Date(`${day}T00:00:00-05:00`);
}

function actorHas(actor: ActorContext, permission: string, companyId: string): boolean {
  if (isGeneralAdministrator(actor)) {
    return actor.grants.some(
      (grant) =>
        grant.roleCode === GENERAL_ADMINISTRATOR_ROLE &&
        grant.companyId === null &&
        grant.permissions.includes(permission),
    );
  }
  return actor.grants.some(
    (grant) => grant.companyId === companyId && grant.permissions.includes(permission),
  );
}

function hasUsersManage(actor: ActorContext, companyIds: string[]): boolean {
  if (companyIds.length === 0) {
    return isGeneralAdministrator(actor) && actorHas(actor, 'users.manage', '');
  }
  return companyIds.some((companyId) => actorHas(actor, 'users.manage', companyId));
}

export function normalizeIp(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  const candidate = value.split(',')[0]?.trim() ?? '';
  return isIP(candidate) ? candidate : null;
}

export function normalizeUserAgent(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.replace(/[\r\n]/g, ' ').trim();
  return trimmed.length > 0 ? trimmed.slice(0, 512) : null;
}
