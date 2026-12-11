import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../platform/database/prisma.service';
import { createSessionToken, hashSessionToken } from '../../../platform/security/session-token';
import { isSessionIdleExpired, normalizeIdleTimeoutMs, SESSION_IDLE_TIMEOUT_MS } from '../../../platform/security/session-policy';
import { getCorrelationId } from '../../../shared/kernel/correlation';
import { AppError } from '../../../shared/errors/app-error';
import {
  type ActorContext,
  type GrantView,
  type MembershipView,
  canAccessCompany,
  isGeneralAdministrator,
} from '../domain/authorization';
import { GENERAL_ADMINISTRATOR_ROLE } from '../domain/access-catalog';
import { auditCategory } from '../domain/audit-categories';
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
    absoluteTimeoutMs: number;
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
        where: { userId: current.userId, isActive: true },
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
          expiresAt: sessionExpiresAt(input.now, input.absoluteTimeoutMs),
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
  ): Promise<ActorContext | 'missing' | 'expired' | 'csrf'> {
    const session = await this.prisma.userSession.findUnique({ where: { sessionTokenHash: tokenHash } });
    if (!session || session.revokedAt) {
      return 'missing';
    }
    const idleTimeoutMs = await this.idleTimeoutMs();
    if (session.expiresAt <= now || isSessionIdleExpired(session.lastActivityAt, now, idleTimeoutMs)) {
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
        newValues: { result: 'expired' },
      });
      return 'expired';
    }
    if (requireCsrf) {
      if (!csrfToken || hashSessionToken(csrfToken) !== session.csrfTokenHash) {
        return 'csrf';
      }
    }
    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { lastActivityAt: now },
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
      return this.prisma.company.findMany({ orderBy: { legalName: 'asc' } });
    }
    const ids = actor.memberships.map((membership) => membership.companyId);
    return this.prisma.company.findMany({ where: { id: { in: ids } }, orderBy: { legalName: 'asc' } });
  }

  async getCompany(actor: ActorContext, companyId: string) {
    const company = await this.prisma.company.findUnique({ where: { id: companyId } });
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
      tradeName?: string;
      taxId?: string;
      email?: string;
      phone?: string;
      address?: string;
    },
    meta: RequestMeta,
  ) {
    const company = await this.prisma.company.create({
      data: { ...data, isActive: true },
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
      isActive?: boolean;
    },
    meta: RequestMeta,
  ) {
    await this.getCompany(actor, companyId);
    const company = await this.prisma.company.update({ where: { id: companyId }, data });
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
    this.assertCompanyManage(actor, input.companyId, 'users.manage');
    this.assertRoleAssignment(actor, input.roleCode, input.companyId);
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email,
          phone: input.phone,
          passwordHash: null,
          isActive: false,
          accountStatus: 'PENDING_ACTIVATION',
        },
      });
      await tx.userCompanyMembership.create({
        data: { userId: user.id, companyId: input.companyId, isDefault: true, isActive: true },
      });
      const role = await tx.role.findUnique({ where: { code: input.roleCode } });
      if (!role || !role.isActive) {
        throw new AppError('NOT_FOUND', 'El rol solicitado no existe.', 404);
      }
      await tx.userRoleAssignment.create({
        data: {
          userId: user.id,
          roleId: role.id,
          companyId: input.roleCode === GENERAL_ADMINISTRATOR_ROLE ? null : input.companyId,
          assignedByUserId: actor.userId,
          isActive: true,
        },
      });
      await this.audit(tx, meta, {
        action: 'user.created',
        entityType: 'user',
        entityId: user.id,
        userId: actor.userId,
        companyId: input.companyId,
        newValues: { email: user.email, roleCode: input.roleCode, companyId: input.companyId, accountStatus: 'PENDING_ACTIVATION' },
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
    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) {
      throw new AppError('NOT_FOUND', 'El usuario solicitado no existe.', 404);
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

  async assignRole(actor: ActorContext, userId: string, companyId: string, roleCode: string, meta: RequestMeta): Promise<void> {
    this.assertCompanyManage(actor, companyId, 'users.manage');
    this.assertRoleAssignment(actor, roleCode, companyId);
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
    if (assignment.role.code === GENERAL_ADMINISTRATOR_ROLE && !isGeneralAdministrator(actor)) {
      throw new AppError('FORBIDDEN', 'Solo el administrador general puede modificar ese rol.', 403);
    }
    if (assignment.companyId && !canAccessCompany(actor, assignment.companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a esta empresa.', 403);
    }
    if (assignment.role.code === GENERAL_ADMINISTRATOR_ROLE) {
      const remaining = await this.prisma.userRoleAssignment.count({
        where: { roleId: assignment.roleId, isActive: true, id: { not: assignment.id } },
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
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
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
    return {
      companies: { total: companies.length, active: companies.filter((company) => company.isActive).length },
      users: { total: totalUsers, active: activeUsers, pendingActivation: pendingUsers, inactive: inactiveUsers },
      auditEventsToday,
      usersByCompany,
      recentAccess: recent.filter((row) => row.action.startsWith('auth.')).slice(0, 6),
      recentAudit: recent.slice(0, 6),
    };
  }

  async idleTimeoutMs(): Promise<number> {
    const row = await this.prisma.platformSetting.findUnique({ where: { settingKey: 'session.idle_timeout_ms' } });
    const stored = row?.settingValue;
    const milliseconds = typeof stored === 'object' && stored !== null && 'milliseconds' in stored
      ? Number(stored.milliseconds)
      : SESSION_IDLE_TIMEOUT_MS;
    return normalizeIdleTimeoutMs(milliseconds) ?? SESSION_IDLE_TIMEOUT_MS;
  }

  async saveIdleTimeout(actor: ActorContext, milliseconds: number, meta: RequestMeta): Promise<number> {
    const approved = normalizeIdleTimeoutMs(milliseconds);
    if (approved === null) {
      throw new AppError('INVALID_SETTING', 'El tiempo de inactividad debe estar entre 3 minutos y 24 horas.', 400);
    }
    const previous = await this.idleTimeoutMs();
    await this.prisma.platformSetting.upsert({
      where: { settingKey: 'session.idle_timeout_ms' },
      create: {
        settingKey: 'session.idle_timeout_ms',
        settingValue: { milliseconds: approved },
        updatedByUserId: actor.userId,
      },
      update: { settingValue: { milliseconds: approved }, updatedByUserId: actor.userId },
    });
    await this.audit(this.prisma, meta, {
      action: 'settings.session_idle.updated',
      entityType: 'platform_setting',
      userId: actor.userId,
      oldValues: { milliseconds: previous },
      newValues: { milliseconds: approved },
    });
    return approved;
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
        where: { id: invitation.id, usedAt: null, invalidatedAt: null },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) {
        throw new AppError('INVALID_INVITATION', 'La invitación no es válida o ya venció.', 400);
      }
      await tx.user.update({
        where: { id: invitation.userId },
        data: { passwordHash, isActive: true, accountStatus: 'ACTIVE', activatedAt: now },
      });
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
    const [memberships, assignments, sessions, audits, settings] = await Promise.all([
      this.prisma.userCompanyMembership.count({ where: { companyId } }),
      this.prisma.userRoleAssignment.count({ where: { companyId } }),
      this.prisma.userSession.count({ where: { activeCompanyId: companyId } }),
      this.prisma.auditLog.count({ where: { companyId } }),
      this.prisma.companySetting.count({ where: { companyId } }),
    ]);
    if (memberships + assignments + sessions + audits + settings > 0) {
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

  private assertCompanyManage(actor: ActorContext, companyId: string, permission: string): void {
    if (!canAccessCompany(actor, companyId) || !actorHas(actor, permission, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para esta empresa.', 403);
    }
  }

  private assertRoleAssignment(actor: ActorContext, roleCode: string, companyId: string): void {
    if (roleCode === GENERAL_ADMINISTRATOR_ROLE && !isGeneralAdministrator(actor)) {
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
    if (!session || !session.user.isActive) {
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
    return {
      userId: session.userId,
      email: session.user.email,
      firstName: session.user.firstName,
      lastName: session.user.lastName,
      sessionId: session.id,
      activeCompanyId: session.activeCompanyId,
      memberships,
      grants,
    };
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

const userInclude = {
  memberships: { where: { isActive: true }, include: { company: true } },
  roleAssignments: { where: { isActive: true }, include: { role: true, company: true } },
} satisfies Prisma.UserInclude;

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
