import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../platform/database/prisma.service';
import { AppError } from '../../../shared/errors/app-error';
import { getCorrelationId } from '../../../shared/kernel/correlation';
import { InvalidEmailError, normalizeEmail } from '../../../shared/kernel/normalize-email';
import {
  ACCESS_PERMISSIONS,
  ADMINISTRATOR_ROLE,
  GENERAL_ADMINISTRATOR_ROLE,
  MANDATORY_REGISTRATION_PERMISSIONS,
  permissionLabel,
} from '../domain/access-catalog';
import {
  canAccessCompany,
  hasPermission,
  isGeneralAdministrator,
  permissionsFor,
  type ActorContext,
} from '../domain/authorization';
import {
  isGlobalAdministrator,
  resolveUserAccess,
  sameSet,
  unionPermissions,
  userAccessInclude,
  type UserAccessRecord,
} from '../domain/user-access';
import {
  canAssignGeneralRole,
  canManageUsersIn,
  delegablePermissions,
  registrationCatalog,
  resolveRegistrationCompanies,
} from '../domain/user-registration';
import type { RequestMeta } from '../infrastructure/identity.repository';
import { IdentityService } from './identity.service';

type Db = PrismaService | Prisma.TransactionClient;

export interface EditUserInput {
  version: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  access?: {
    roleId: string;
    companyIds: string[];
    defaultCompanyId: string;
    permissions: string[];
    applyRoleTemplate?: boolean;
  };
  acknowledgePending?: boolean;
}

const CLOSED = ['COMPLETED', 'DONE', 'CANCELLED', 'CANCELED', 'ANULLED', 'VOID', 'CLOSED'];

@Injectable()
export class UserAccessService {
  private readonly logger = new Logger(UserAccessService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: IdentityService,
  ) {}

  async profile(actor: ActorContext, userId: string) {
    return this.prisma.$transaction(
      async (tx) => this.present(tx, actor, await this.load(tx, userId)),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async editOptions(actor: ActorContext, userId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const user = await this.load(tx, userId);
        const profile = await this.present(tx, actor, user);
        const rows = await tx.permission.findMany({ include: { module: true } });
        const catalog = registrationCatalog(rows);
        const codes = catalog.permissions.map((permission) => permission.code);
        const companies = await tx.company.findMany({
          where: {
            isActive: true,
            ...(isGeneralAdministrator(actor)
              ? {}
              : { id: { in: actor.memberships.map((membership) => membership.companyId) } }),
          },
          orderBy: { legalName: 'asc' },
          select: { id: true, code: true, legalName: true, tradeName: true, taxId: true, isActive: true },
        });
        const roles = await tx.role.findMany({
          where: { isActive: true },
          orderBy: { name: 'asc' },
          include: { permissions: { where: { isGranted: true }, include: { permission: true } } },
        });
        return {
          profile,
          options: {
            companies: companies
              .filter((company) => canManageUsersIn(actor, company.id))
              .map((company) => ({ ...company, delegablePermissions: delegablePermissions(actor, company.id, codes) })),
            roles: roles
              .filter((role) => role.code !== GENERAL_ADMINISTRATOR_ROLE || canAssignGeneralRole(actor) || role.id === profile.roleId)
              .map((role) => ({
                id: role.id,
                code: role.code,
                name: role.name,
                description: role.description,
                requiresCompany: true,
                canSelectAllCompanies: true,
                permissions: role.permissions.map((item) => item.permission.code),
              })),
            ...this.catalog(rows),
          },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async update(actor: ActorContext, userId: string, input: EditUserInput, meta: RequestMeta) {
    try {
      const result = await this.prisma.$transaction(
        async (tx) => this.save(tx, actor, userId, input, meta),
        { maxWait: 10000, timeout: 20000 },
      );
      let warning: string | null = null;
      if (result.resendInvitation) {
        try {
          await this.identity.deliverInvitation(actor, userId, result.email, result.firstName, meta);
        } catch {
          warning = 'Los cambios se guardaron, pero no se pudo enviar la invitación al nuevo correo. Reenvíela desde los detalles del usuario.';
        }
      }
      return { id: userId, warning };
    } catch (error) {
      const known =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
          ? new AppError('DUPLICATE_USER', 'Ya existe una cuenta con ese correo o se produjo un registro duplicado.', 409)
          : error;
      try {
        const target = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
        await this.prisma.auditLog.create({
          data: {
            action: 'user.edit.failed',
            entityType: 'user',
            entityId: target?.id ?? null,
            userId: actor.userId,
            companyId: null,
            newValues: {
              targetUserId: userId,
              result: 'Fallido',
              errorCode: known instanceof AppError ? known.code : 'INTERNAL_ERROR',
            },
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            correlationId: getCorrelationId() ?? null,
          },
        });
      } catch {
        this.logger.error('No se pudo registrar la auditoría de una edición de usuario fallida.');
      }
      throw known;
    }
  }

  private catalog(rows: Parameters<typeof registrationCatalog>[0] & readonly { code: string; action?: string }[]) {
    const catalog = registrationCatalog(rows);
    return {
      ...catalog,
      permissions: catalog.permissions.map((permission) => {
        const definition = ACCESS_PERMISSIONS.find((item) => item.code === permission.code);
        return { ...permission, action: definition?.action ?? 'view' };
      }),
    };
  }

  private async load(db: Db, userId: string): Promise<UserAccessRecord> {
    const user = await db.user.findUnique({ where: { id: userId }, include: userAccessInclude });
    if (!user) throw new AppError('NOT_FOUND', 'El usuario solicitado no existe.', 404);
    return user;
  }

  private visible(actor: ActorContext, companyId: string): boolean {
    if (isGeneralAdministrator(actor)) return true;
    return (
      canAccessCompany(actor, companyId) &&
      (hasPermission(actor, 'users.view', companyId) || hasPermission(actor, 'users.manage', companyId))
    );
  }

  private assertVisible(actor: ActorContext, user: UserAccessRecord): void {
    if (isGeneralAdministrator(actor)) return;
    const shared = user.memberships.some((membership) => membership.isActive && this.visible(actor, membership.companyId));
    if (!shared) throw new AppError('NOT_FOUND', 'El usuario solicitado no existe.', 404);
  }

  private state(user: UserAccessRecord) {
    const memberships = user.memberships.filter((membership) => membership.isActive);
    const defaultCompanyId =
      memberships.find((membership) => membership.isDefault)?.companyId ??
      memberships[0]?.companyId ??
      null;
    const assignments = user.roleAssignments.filter((assignment) => assignment.role.isActive);
    const principal =
      assignments.find((assignment) => assignment.companyId === null && assignment.role.code === GENERAL_ADMINISTRATOR_ROLE) ??
      assignments.find((assignment) => assignment.companyId === defaultCompanyId) ??
      assignments[0] ??
      null;
    const resolved = resolveUserAccess(user);
    const byCompany = new Map<string, string[]>();
    for (const membership of memberships) {
      if (membership.company.isActive) {
        byCompany.set(membership.companyId, permissionsFor(resolved, membership.companyId));
      }
    }
    let effective = unionPermissions(byCompany.values());
    if (isGlobalAdministrator(user)) {
      effective = unionPermissions([
        effective,
        resolved.grants.filter((grant) => grant.companyId === null).flatMap((grant) => [...grant.permissions]),
      ]);
    }
    const base = unionPermissions(
      assignments.map((assignment) => assignment.role.permissions.map((item) => item.permission.code)),
    );
    const principalBase = principal?.role.permissions.map((item) => item.permission.code) ?? [];
    const positive = new Set(user.permissionOverrides.filter((item) => item.isGranted).map((item) => item.permission.code));
    const localized = effective.filter(
      (code) =>
        !base.includes(code) &&
        !positive.has(code) &&
        user.permissionGrants.some((grant) => grant.permissionCode === code && grant.companyId !== null),
    );
    return { memberships, defaultCompanyId, assignments, principal, byCompany, effective, base, principalBase, localized };
  }

  private version(user: UserAccessRecord): string {
    const data = {
      id: user.id,
      updatedAt: user.updatedAt,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      status: user.accountStatus,
      active: user.isActive,
      scoped: user.scopedAccess,
      memberships: user.memberships
        .map((m) => [m.companyId, m.isActive, m.isDefault, m.company.isActive])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      roles: user.roleAssignments
        .map((r) => [r.id, r.roleId, r.companyId, r.role.isActive, r.role.permissions.map((p) => p.permission.code).sort()])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      grants: user.permissionGrants.map((g) => [g.id, g.companyId, g.permissionCode]).sort(),
      overrides: user.permissionOverrides.map((o) => [o.permissionId, o.isGranted]).sort(),
    };
    return createHash('sha256').update(JSON.stringify(data)).digest('hex');
  }

  private managementRestriction(actor: ActorContext, user: UserAccessRecord): string | null {
    const state = this.state(user);
    if (isGlobalAdministrator(user) && !isGeneralAdministrator(actor)) {
      return 'No puede modificar una cuenta con alcance corporativo global.';
    }
    if (isGeneralAdministrator(actor)) {
      return canManageUsersIn(actor, state.defaultCompanyId ?? actor.activeCompanyId ?? '')
        ? null
        : 'No tiene permiso para modificar usuarios.';
    }
    if (state.memberships.length === 0) return 'No tiene permiso para modificar este usuario.';
    if (state.memberships.some((membership) => !canManageUsersIn(actor, membership.companyId))) {
      return 'Este usuario pertenece a empresas que usted no administra.';
    }
    if (actor.userId !== user.id) {
      for (const membership of state.memberships) {
        const allowed = new Set(permissionsFor(actor, membership.companyId));
        const target = state.byCompany.get(membership.companyId) ?? [];
        if (target.some((code) => !allowed.has(code))) {
          return 'No puede administrar una cuenta con permisos superiores a los suyos.';
        }
      }
    }
    return null;
  }

  private async pending(db: Db, userId: string, companyIds: string[]) {
    const employee = await db.employee.findUnique({ where: { userId }, select: { id: true } });
    const result: Record<string, { tasks: number; workOrders: number; contractualProcesses: number; mobileAccess: boolean }> = {};
    for (const companyId of companyIds) {
      result[companyId] = { tasks: 0, workOrders: 0, contractualProcesses: 0, mobileAccess: false };
    }
    if (companyIds.length === 0) return result;
    const mobile = await db.mobileAppAccess.findUnique({
      where: { userId },
      select: { companyId: true, status: true },
    });
    if (mobile && mobile.status !== 'DISABLED' && mobile.status !== 'BLOCKED' && mobile.status !== 'SUSPENDED' && result[mobile.companyId]) {
      result[mobile.companyId]!.mobileAccess = true;
    }
    if (!employee) return result;
    const tasks = await db.workTask.groupBy({
      by: ['companyId'],
      where: {
        companyId: { in: companyIds },
        deletedAt: null,
        status: { notIn: CLOSED },
        assignments: { some: { employeeId: employee.id, unassignedAt: null } },
      },
      _count: { _all: true },
    });
    const orders = await db.workOrder.groupBy({
      by: ['companyId'],
      where: {
        companyId: { in: companyIds },
        supervisorEmployeeId: employee.id,
        status: { notIn: CLOSED },
      },
      _count: { _all: true },
    });
    const processes = await db.contractualProcess.groupBy({
      by: ['companyId'],
      where: {
        companyId: { in: companyIds },
        deletedAt: null,
        recordStatus: { notIn: CLOSED },
        owners: { some: { employeeId: employee.id } },
      },
      _count: { _all: true },
    });
    for (const row of tasks) if (result[row.companyId]) result[row.companyId]!.tasks = row._count._all;
    for (const row of orders) if (result[row.companyId]) result[row.companyId]!.workOrders = row._count._all;
    for (const row of processes) if (result[row.companyId]) result[row.companyId]!.contractualProcesses = row._count._all;
    return result;
  }

  private async present(db: Db, actor: ActorContext, user: UserAccessRecord) {
    this.assertVisible(actor, user);
    const state = this.state(user);
    const visibleMemberships = state.memberships.filter((membership) => this.visible(actor, membership.companyId));
    const global = isGlobalAdministrator(user);
    const resolved = resolveUserAccess(user);
    const visiblePermissions = unionPermissions(
      visibleMemberships.map((membership) => state.byCompany.get(membership.companyId) ?? []),
    );
    const effective =
      global && isGeneralAdministrator(actor)
        ? state.effective
        : global
          ? unionPermissions([
              visiblePermissions,
              resolved.grants.filter((grant) => grant.companyId === null).flatMap((grant) => [...grant.permissions]),
            ])
          : visiblePermissions;

    const rows = await db.permission.findMany({ include: { module: true } });
    const employee = await db.employee.findUnique({
      where: { userId: user.id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        documentType: true,
        documentNumber: true,
        jobTitle: true,
        department: true,
        companyId: true,
        deletedAt: true,
        company: { select: { legalName: true, tradeName: true } },
        area: { select: { name: true } },
      },
    });
    const mobile = await db.mobileAppAccess.findUnique({
      where: { userId: user.id },
      select: { companyId: true, status: true },
    });
    const emailChange = await db.auditLog.findFirst({
      where: {
        action: 'user.access.updated',
        entityId: user.id,
        newValues: { path: ['emailChanged'], equals: true },
      },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const catalog = this.catalog(rows);
    const catalogCodes = new Set(catalog.permissions.map((permission) => permission.code));
    // Conservar en la lectura cualquier permiso efectivo anterior que ya no figure en el catálogo activo.
    const extra = effective.filter((code) => !catalogCodes.has(code));
    if (extra.length > 0) {
      for (const code of extra) {
        const stored = rows.find((row) => row.code === code);
        catalog.permissions.push({
          id: stored?.id ?? code,
          code,
          name: permissionLabel(code, stored?.name),
          description: stored?.description ?? '',
          dependsOn: [],
          mandatory: false,
          action: ACCESS_PERMISSIONS.find((item) => item.code === code)?.action ?? 'view',
        });
      }
      const other = catalog.modules.find((module) => module.code === 'other');
      if (other) other.permissions.push(...extra);
      else catalog.modules.push({ code: 'other', name: 'Otros permisos', permissions: extra });
    }

    const active = user.isActive && user.accountStatus === 'ACTIVE';
    let emailVerified = false;
    if (user.accountStatus !== 'PENDING_ACTIVATION') {
      if (emailChange) {
        emailVerified = Boolean(user.lastLoginAt && user.lastLoginAt > emailChange.createdAt);
      } else {
        emailVerified = Boolean(
          user.lastLoginAt || (user.activatedAt && user.credentialMode !== 'admin_password'),
        );
      }
    }
    const platforms: string[] = [];
    if (active) platforms.push('Web');
    const mobileCompanyAllowed =
      !mobile ||
      ((mobile.status === 'LINKED' || mobile.status === 'PENDING_BINDING' || mobile.status === 'AUTHORIZED') &&
        (global || state.memberships.some((m) => m.companyId === mobile.companyId && m.company.isActive)));
    const mobileEnabled =
      active &&
      mobileCompanyAllowed &&
      (mobile
        ? permissionsFor(resolved, mobile.companyId).includes('mobile.access') && this.visible(actor, mobile.companyId)
        : effective.includes('mobile.access'));
    if (mobileEnabled) platforms.push('Móvil');

    const restriction = this.managementRestriction(actor, user);
    const self = actor.userId === user.id;
    const visibleRoles = state.assignments.filter(
      (assignment) => assignment.companyId === null || this.visible(actor, assignment.companyId),
    );
    const roles = [...new Map(visibleRoles.map((assignment) => [assignment.roleId, assignment.role])).values()];
    const pending = restriction === null
      ? await this.pending(db, user.id, visibleMemberships.map((membership) => membership.companyId))
      : {};

    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      username: user.email.split('@')[0] ?? user.email,
      email: user.email,
      phone: user.phone,
      isActive: user.isActive,
      accountStatus: user.accountStatus,
      activatedAt: user.activatedAt,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      emailVerified,
      credentialMode: user.credentialMode,
      authentication: user.passwordHash
        ? 'Contraseña y código de verificación por correo'
        : 'Pendiente de establecer contraseña',
      platforms,
      globalAccess: global,
      scopedAccess: user.scopedAccess,
      roleId: state.principal?.roleId ?? null,
      roles: roles.map((role) => ({ id: role.id, code: role.code, name: role.name, description: role.description })),
      roleAssignments: visibleRoles.map((assignment) => ({
        roleId: assignment.roleId,
        roleName: assignment.role.name,
        companyId: assignment.companyId,
        companyName: state.memberships.find((m) => m.companyId === assignment.companyId)?.company.legalName ?? null,
      })),
      companies: visibleMemberships
        .map((membership) => ({
          companyId: membership.companyId,
          legalName: membership.company.legalName,
          tradeName: membership.company.tradeName,
          code: membership.company.code,
          taxId: membership.company.taxId,
          isActive: membership.company.isActive,
          isDefault: membership.isDefault,
        }))
        .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.legalName.localeCompare(b.legalName, 'es')),
      defaultCompanyId:
        state.defaultCompanyId && this.visible(actor, state.defaultCompanyId) ? state.defaultCompanyId : null,
      permissions: effective,
      inheritedPermissions: state.base.filter((code) => effective.includes(code)),
      removedPermissions: state.base.filter((code) => !effective.includes(code)),
      permissionCompanies: Object.fromEntries(
        effective.map((code) => [
          code,
          visibleMemberships
            .filter((membership) => (state.byCompany.get(membership.companyId) ?? []).includes(code))
            .map((membership) => membership.companyId),
        ]),
      ),
      localizedPermissions: state.localized.filter((code) => effective.includes(code)),
      catalog,
      employee:
        employee && !employee.deletedAt
          ? {
              id: employee.id,
              name: `${employee.firstName} ${employee.lastName}`.trim(),
              documentType: employee.documentType,
              documentNumber: employee.documentNumber,
              jobTitle: employee.jobTitle,
              area: employee.area?.name ?? employee.department,
              company:
                this.visible(actor, employee.companyId) || canAccessCompany(actor, employee.companyId)
                  ? employee.company.tradeName || employee.company.legalName
                  : null,
            }
          : null,
      canEdit: restriction === null,
      editRestriction: restriction,
      canEditAccess: restriction === null && !self,
      canEditEmail: restriction === null && !self,
      isSelf: self,
      pending,
      version: restriction === null ? this.version(user) : null,
    };
  }

  private async save(tx: Prisma.TransactionClient, initialActor: ActorContext, userId: string, input: EditUserInput, meta: RequestMeta) {
    // Serializa las ediciones administrativas para proteger al último administrador general.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(26122026, 1)`;
    const lockIds = [...new Set([userId, initialActor.userId])].sort();
    await tx.$queryRaw`
      SELECT id FROM users
      WHERE id IN (${Prisma.join(lockIds.map((id) => Prisma.sql`${id}::uuid`))})
      ORDER BY id
      FOR UPDATE`;

    const actorUser = await this.load(tx, initialActor.userId);
    if (!actorUser.isActive || actorUser.accountStatus !== 'ACTIVE') {
      throw new AppError('FORBIDDEN', 'Su cuenta ya no está activa.', 403);
    }
    const actor = resolveUserAccess(actorUser);
    actor.activeCompanyId = initialActor.activeCompanyId;
    if (!hasPermission(actor, 'users.manage', actor.activeCompanyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para modificar usuarios.', 403);
    }

    const user = await this.load(tx, userId);
    this.assertVisible(actor, user);
    const restriction = this.managementRestriction(actor, user);
    if (restriction) throw new AppError('FORBIDDEN', restriction, 403);
    if (input.version !== this.version(user)) {
      throw new AppError(
        'USER_EDIT_CONFLICT',
        'Otro administrador modificó esta cuenta mientras la editaba. Cancele la edición y vuelva a abrirla para cargar los datos actuales.',
        409,
      );
    }

    const firstName = typeof input.firstName === 'string' ? input.firstName.trim() : '';
    const lastName = typeof input.lastName === 'string' ? input.lastName.trim() : '';
    if (!firstName || firstName.length > 100) {
      throw new AppError('INVALID_FIRST_NAME', 'Ingrese los nombres, con un máximo de 100 caracteres.', 400);
    }
    if (!lastName || lastName.length > 150) {
      throw new AppError('INVALID_LAST_NAME', 'Ingrese los apellidos, con un máximo de 150 caracteres.', 400);
    }
    let email: string;
    try {
      email = normalizeEmail(input.email);
    } catch (error) {
      if (error instanceof InvalidEmailError) throw new AppError('INVALID_EMAIL', 'Ingrese un correo electrónico válido.', 400);
      throw error;
    }
    const phone = typeof input.phone === 'string' ? input.phone.trim() || null : null;
    if (phone && phone !== user.phone && (phone.length > 30 || !/^\+?[0-9][0-9 ()-]{5,29}$/.test(phone))) {
      throw new AppError('INVALID_PHONE', 'Ingrese un teléfono válido, de 6 a 30 caracteres.', 400);
    }
    const emailChanged = email !== user.email;
    if (emailChanged) {
      if (actor.userId === user.id) {
        throw new AppError('FORBIDDEN', 'No puede cambiar el correo de acceso de su propia cuenta desde esta pantalla.', 403);
      }
      const duplicate = await tx.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' }, id: { not: user.id } },
        select: { id: true },
      });
      if (duplicate) throw new AppError('DUPLICATE_USER', 'Ya existe una cuenta con ese correo.', 409);
    }

    const before = this.state(user);
    const beforeCompanies = before.memberships.map((membership) => membership.companyId);
    let afterCompanies = [...beforeCompanies];
    let afterDefault = before.defaultCompanyId;
    let afterRole = before.principal
      ? { id: before.principal.role.id, code: before.principal.role.code, name: before.principal.role.name }
      : null;
    let accessChanged = false;
    let scopedAccess = user.scopedAccess;

    if (input.access) {
      const access = input.access;
      const resolvedCompanies = resolveRegistrationCompanies({
        companyIds: access.companyIds.map((id) => id.toLowerCase()),
        defaultCompanyId: access.defaultCompanyId.toLowerCase(),
      });
      const companyIds = resolvedCompanies.companyIds;
      const defaultCompanyId = resolvedCompanies.defaultCompanyId;
      const roleId = access.roleId.toLowerCase();
      const selected = [...access.permissions];

      const roleChanged = roleId !== before.principal?.roleId;
      const companiesChanged = !sameSet(companyIds, beforeCompanies);
      const defaultChanged = defaultCompanyId !== before.defaultCompanyId;
      const permissionsChanged = !sameSet(selected, before.effective);
      accessChanged = roleChanged || companiesChanged || defaultChanged || permissionsChanged || Boolean(access.applyRoleTemplate);

      if (accessChanged) {
        if (actor.userId === user.id) {
          throw new AppError('FORBIDDEN', 'No puede modificar su propio rol, sus empresas ni sus permisos.', 403);
        }
        const addedCompanies = companyIds.filter((id) => !beforeCompanies.includes(id));
        const removedCompanies = beforeCompanies.filter((id) => !companyIds.includes(id));
        for (const companyId of [...companyIds, ...beforeCompanies]) {
          if (!canManageUsersIn(actor, companyId)) {
            throw new AppError('FORBIDDEN', 'No tiene permiso para asignar o retirar una de las empresas.', 403);
          }
        }
        const companies = await tx.$queryRaw<{ id: string; is_active: boolean }[]>`
          SELECT id, is_active FROM companies
          WHERE id IN (${Prisma.join(companyIds.map((id) => Prisma.sql`${id}::uuid`))})
          FOR SHARE`;
        if (companies.length !== companyIds.length) {
          throw new AppError('INVALID_COMPANY', 'Una de las empresas seleccionadas no existe.', 400);
        }
        for (const company of companies) {
          if (!company.is_active && (addedCompanies.includes(company.id) || company.id === defaultCompanyId)) {
            throw new AppError('INVALID_COMPANY', 'Una de las empresas seleccionadas está inactiva. Retírela o elija una empresa predeterminada activa.', 400);
          }
        }

        const role = await tx.role.findUnique({
          where: { id: roleId },
          include: { permissions: { where: { isGranted: true }, include: { permission: true } } },
        });
        if (!role || !role.isActive) throw new AppError('INVALID_ROLE', 'El rol seleccionado no existe o está inactivo.', 400);
        if (role.code === GENERAL_ADMINISTRATOR_ROLE && !canAssignGeneralRole(actor)) {
          throw new AppError('FORBIDDEN', 'Solo el administrador general puede asignar ese rol.', 403);
        }

        const rows = await tx.permission.findMany({ include: { module: true } });
        const catalog = registrationCatalog(rows).permissions.map((permission) => permission.code);
        if (new Set(selected).size !== selected.length) {
          throw new AppError('DUPLICATE_PERMISSION', 'La lista de permisos contiene elementos duplicados.', 400);
        }
        for (const code of selected) {
          if (!catalog.includes(code) && !before.effective.includes(code)) {
            throw new AppError('UNKNOWN_PERMISSION', 'Uno de los permisos seleccionados no existe o no está disponible.', 400);
          }
        }
        for (const code of MANDATORY_REGISTRATION_PERMISSIONS) {
          if (!selected.includes(code)) {
            throw new AppError('MANDATORY_PERMISSION', `El permiso «${permissionLabel(code)}» es obligatorio.`, 400);
          }
        }

        const addedPermissions = selected.filter((code) => !before.effective.includes(code));
        const removedPermissions = before.effective.filter((code) => !selected.includes(code));
        const activeSelectedCompanies = companyIds.filter(
          (id) => companies.find((company) => company.id === id)?.is_active,
        );
        for (const companyId of activeSelectedCompanies) {
          const allowed = new Set(delegablePermissions(actor, companyId, catalog));
          const previous = new Set(before.byCompany.get(companyId) ?? (isGlobalAdministrator(user) ? before.effective : []));
          const isNewCompany = addedCompanies.includes(companyId);
          for (const code of selected) {
            const newlyGranted = isNewCompany || !previous.has(code);
            // Los permisos móviles concedidos solo en algunas empresas conservan su ámbito.
            if (newlyGranted && !allowed.has(code)) {
              const preservedLocalized =
                before.localized.includes(code) &&
                !addedPermissions.includes(code) &&
                (isNewCompany || !isGlobalAdministrator(user));
              if (!preservedLocalized) {
                throw new AppError(
                  'FORBIDDEN',
                  `No puede conceder el permiso «${permissionLabel(code)}» en todas las empresas seleccionadas.`,
                  403,
                );
              }
            }
          }
        }
        for (const companyId of beforeCompanies) {
          const allowed = new Set(delegablePermissions(actor, companyId, catalog));
          for (const code of removedPermissions) {
            const had = (before.byCompany.get(companyId) ?? []).includes(code) || (isGlobalAdministrator(user) && before.effective.includes(code));
            if (had && !allowed.has(code)) {
              throw new AppError('FORBIDDEN', `No puede retirar el permiso «${permissionLabel(code)}».`, 403);
            }
          }
        }

        const selectedSet = new Set(selected);
        for (const permission of registrationCatalog(rows).permissions) {
          if (!selectedSet.has(permission.code)) continue;
          const missing = permission.dependsOn.find((dependency) => !selectedSet.has(dependency));
          if (missing) {
            throw new AppError(
              'PERMISSION_DEPENDENCY',
              `El permiso «${permissionLabel(permission.code)}» requiere «${permissionLabel(missing)}».`,
              400,
            );
          }
        }

        if (removedCompanies.length > 0) {
          const pending = await this.pending(tx, user.id, removedCompanies);
          const hasPending = Object.values(pending).some(
            (item) => item.tasks > 0 || item.workOrders > 0 || item.contractualProcesses > 0 || item.mobileAccess,
          );
          if (hasPending && !input.acknowledgePending) {
            throw new AppError(
              'PENDING_ASSIGNMENTS',
              'El usuario tiene tareas, órdenes, procesos o acceso móvil en una empresa que se retirará. Confirme que conoce estas asignaciones pendientes.',
              409,
            );
          }
        }

        const wasGlobal = isGlobalAdministrator(user);
        const preserveGlobal =
          wasGlobal && role.code === GENERAL_ADMINISTRATOR_ROLE && removedCompanies.length === 0;
        scopedAccess = !preserveGlobal;

        if (wasGlobal && (!preserveGlobal || !selectedSet.has('users.manage'))) {
          const remaining = await tx.userRoleAssignment.findMany({
            where: {
              isActive: true,
              companyId: null,
              userId: { not: user.id },
              role: { code: GENERAL_ADMINISTRATOR_ROLE, isActive: true },
              user: { isActive: true, accountStatus: 'ACTIVE', scopedAccess: false },
            },
            select: { userId: true },
          });
          let validRemaining = false;
          for (const candidate of remaining) {
            const other = await this.load(tx, candidate.userId);
            const otherState = this.state(other);
            if (otherState.effective.includes('users.manage')) {
              validRemaining = true;
              break;
            }
          }
          if (!validRemaining) {
            throw new AppError('LAST_ADMINISTRATOR', 'Debe permanecer al menos un administrador general activo con alcance corporativo.', 409);
          }
        }

        // Proteger al último administrador de cada empresa, igual que al desactivar cuentas.
        for (const assignment of before.assignments) {
          if (
            assignment.role.code !== ADMINISTRATOR_ROLE ||
            !assignment.companyId ||
            !user.isActive
          ) continue;
          const companyId = assignment.companyId;
          const keepsAdministration =
            companyIds.includes(companyId) &&
            (role.code === ADMINISTRATOR_ROLE || role.code === GENERAL_ADMINISTRATOR_ROLE) &&
            selectedSet.has('users.manage');
          if (keepsAdministration) continue;
          const candidates = await tx.user.findMany({
            where: {
              id: { not: user.id },
              isActive: true,
              accountStatus: 'ACTIVE',
              OR: [
                { memberships: { some: { companyId, isActive: true } } },
                {
                  scopedAccess: false,
                  roleAssignments: {
                    some: { isActive: true, companyId: null, role: { code: GENERAL_ADMINISTRATOR_ROLE, isActive: true } },
                  },
                },
              ],
            },
            include: userAccessInclude,
          });
          const another = candidates.some((candidate) =>
            permissionsFor(resolveUserAccess(candidate), companyId).includes('users.manage'),
          );
          if (!another) {
            throw new AppError('LAST_ADMINISTRATOR', 'Debe permanecer al menos un administrador activo en la empresa.', 409);
          }
        }

        for (const companyId of removedCompanies) {
          await tx.userCompanyMembership.update({
            where: { userId_companyId: { userId: user.id, companyId } },
            data: { isActive: false, isDefault: false },
          });
        }
        await tx.userCompanyMembership.updateMany({
          where: { userId: user.id, isDefault: true },
          data: { isDefault: false },
        });
        for (const companyId of companyIds) {
          await tx.userCompanyMembership.upsert({
            where: { userId_companyId: { userId: user.id, companyId } },
            update: { isActive: true, isDefault: companyId === defaultCompanyId },
            create: { userId: user.id, companyId, isActive: true, isDefault: companyId === defaultCompanyId },
          });
        }

        const desiredRoleCompanies: (string | null)[] =
          role.code === GENERAL_ADMINISTRATOR_ROLE ? [null] : companyIds;
        const retained = new Set<string | null>();
        for (const assignment of user.roleAssignments) {
          if (
            assignment.roleId === role.id &&
            desiredRoleCompanies.includes(assignment.companyId) &&
            !retained.has(assignment.companyId)
          ) {
            retained.add(assignment.companyId);
          } else {
            await tx.userRoleAssignment.update({ where: { id: assignment.id }, data: { isActive: false } });
          }
        }
        const newAssignments = desiredRoleCompanies.filter((companyId) => !retained.has(companyId));
        if (newAssignments.length > 0) {
          await tx.userRoleAssignment.createMany({
            data: newAssignments.map((companyId) => ({
              userId: user.id,
              roleId: role.id,
              companyId,
              assignedByUserId: actor.userId,
              isActive: true,
            })),
          });
        }

        const base = new Set(role.permissions.map((item) => item.permission.code));
        const localized = new Set(
          before.localized.filter((code) => selectedSet.has(code) && !base.has(code)),
        );
        const directToDelete = user.permissionGrants.filter((grant) => {
          if (grant.companyId && removedCompanies.includes(grant.companyId)) return true;
          if (!selectedSet.has(grant.permissionCode)) return true;
          if (scopedAccess && grant.companyId === null) return true;
          return false;
        });
        if (directToDelete.length > 0) {
          await tx.userPermissionGrant.deleteMany({
            where: { id: { in: directToDelete.map((grant) => grant.id) } },
          });
        }

        const overrides = rows.flatMap((permission) => {
          const inBase = base.has(permission.code);
          const wanted = selectedSet.has(permission.code);
          if (localized.has(permission.code)) {
            const remainingDirect = user.permissionGrants.some(
              (grant) =>
                grant.permissionCode === permission.code &&
                !directToDelete.some((deleted) => deleted.id === grant.id),
            );
            if (remainingDirect) return [];
            return [];
          }
          if (inBase === wanted) return [];
          return [{
            userId: user.id,
            permissionId: permission.id,
            isGranted: wanted,
            grantedByUserId: actor.userId,
          }];
        });
        await tx.userPermissionOverride.deleteMany({ where: { userId: user.id } });
        if (overrides.length > 0) await tx.userPermissionOverride.createMany({ data: overrides });

        if (removedCompanies.length > 0) {
          await tx.userSession.updateMany({
            where: { userId: user.id, revokedAt: null, activeCompanyId: { in: removedCompanies } },
            data: { activeCompanyId: defaultCompanyId },
          });
          await tx.mobileAppAccess.updateMany({
            where: { userId: user.id, companyId: { in: removedCompanies } },
            data: { status: 'DISABLED', updatedByUserId: actor.userId },
          });
        }
        if (!selectedSet.has('mobile.access') && before.effective.includes('mobile.access')) {
          await tx.mobileAppAccess.updateMany({
            where: { userId: user.id },
            data: { status: 'DISABLED', updatedByUserId: actor.userId },
          });
        }

        afterCompanies = companyIds;
        afterDefault = defaultCompanyId;
        afterRole = { id: role.id, code: role.code, name: role.name };
      }
    }

    const personalChanged =
      firstName !== user.firstName ||
      lastName !== user.lastName ||
      emailChanged ||
      phone !== user.phone;
    if (!personalChanged && !accessChanged) {
      return { email, firstName, resendInvitation: false };
    }

    await tx.user.update({
      where: { id: user.id },
      data: { firstName, lastName, email, phone, scopedAccess },
    });

    if (emailChanged) {
      const now = new Date();
      await tx.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.userInvitation.updateMany({
        where: { userId: user.id, usedAt: null, invalidatedAt: null },
        data: { invalidatedAt: now },
      });
      await tx.userVerificationCode.updateMany({
        where: { userId: user.id, usedAt: null, invalidatedAt: null },
        data: { invalidatedAt: now },
      });
    }

    const saved = await this.load(tx, user.id);
    const after = this.state(saved);

    // Verificar el resultado efectivo antes de confirmar la transacción.
    if (accessChanged && input.access) {
      const wanted = new Set(input.access.permissions);
      const unexpected = after.effective.filter((code) => !wanted.has(code));
      if (unexpected.length > 0) {
        throw new AppError('ACCESS_CONFLICT', 'No se pudo aplicar la configuración de permisos solicitada.', 409);
      }
      const missing = [...wanted].filter((code) => !after.effective.includes(code));
      if (missing.length > 0) {
        throw new AppError(
          'ACCESS_CONFLICT',
          `No se pudo aplicar el permiso «${permissionLabel(missing[0]!)}» con las empresas seleccionadas.`,
          409,
        );
      }
    }

    const allCompanyIds = [...new Set([...beforeCompanies, ...afterCompanies])];
    const companyRows = await tx.company.findMany({
      where: { id: { in: allCompanyIds } },
      select: { id: true, legalName: true },
    });
    const companyName = (id: string | null) =>
      id ? companyRows.find((company) => company.id === id)?.legalName ?? 'Empresa no disponible' : 'Sin empresa';
    const names = (ids: string[]) => ids.map(companyName).join('; ') || 'Ninguna';
    const labels = (codes: string[]) => codes.map((code) => permissionLabel(code)).join('; ') || 'Ninguno';
    const previousRoles = [...new Set(before.assignments.map((assignment) => assignment.role.name))].join('; ') || 'Sin rol';

    await tx.auditLog.create({
      data: {
        action: 'user.access.updated',
        entityType: 'user',
        entityId: user.id,
        userId: actor.userId,
        // La auditoría puede contener empresas de distintos ámbitos.
        companyId:
          allCompanyIds.length === 1
            ? allCompanyIds[0]!
            : null,
        oldValues: {
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          phone: user.phone,
          role: previousRoles,
          roleId: before.principal?.roleId ?? null,
          companies: names(beforeCompanies),
          defaultCompany: companyName(before.defaultCompanyId),
          permissions: labels(before.effective),
        },
        newValues: {
          targetUserId: user.id,
          affectedUser: `${saved.firstName} ${saved.lastName}`,
          firstName: saved.firstName,
          lastName: saved.lastName,
          email: saved.email,
          phone: saved.phone,
          emailChanged,
          role: accessChanged && afterRole ? afterRole.name : previousRoles,
          roleId: afterRole?.id ?? null,
          companies: names(afterCompanies),
          defaultCompany: companyName(afterDefault),
          permissions: labels(after.effective),
          companiesAdded: names(afterCompanies.filter((id) => !beforeCompanies.includes(id))),
          companiesRemoved: names(beforeCompanies.filter((id) => !afterCompanies.includes(id))),
          permissionsAdded: labels(after.effective.filter((code) => !before.effective.includes(code))),
          permissionsRemoved: labels(before.effective.filter((code) => !after.effective.includes(code))),
          companyIdsBefore: beforeCompanies,
          companyIdsAfter: afterCompanies,
          permissionCodesBefore: before.effective,
          permissionCodesAfter: after.effective,
          scopedAccess: saved.scopedAccess,
          result: 'Correcto',
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });

    return {
      email,
      firstName,
      resendInvitation: emailChanged && user.accountStatus === 'PENDING_ACTIVATION',
    };
  }
}
