import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../../config/app-config.service';
import { PrismaService } from '../../../platform/database/prisma.service';
import { AppError } from '../../../shared/errors/app-error';
import { getCorrelationId } from '../../../shared/kernel/correlation';
import { InvalidEmailError, normalizeEmail } from '../../../shared/kernel/normalize-email';
import { detectImage } from '../../personnel/employee-photo';
import { isKnownPermission, permissionDependencies } from '../domain/access-catalog';
import { canAccessCompany, hasPermission, isGeneralAdministrator, permissionsFor, type ActorContext } from '../domain/authorization';
import { PasswordHasher } from '../../../platform/security/password-hasher';
import { assertPasswordPolicy, PASSWORD_POLICY_MESSAGE } from '../domain/security-policy';
import {
  isBlockedMobileStatus,
  isMobileAccessStatus,
  isMobileAppRole,
  isUsableMobileStatus,
  MOBILE_ACCESS_STATUSES,
  type MobileAccessStatus,
  type MobileAppRole,
} from '../domain/mobile-app-authorization';

const PHOTO_LIMIT = 5 * 1024 * 1024;
const ACCESS_STATUSES = MOBILE_ACCESS_STATUSES;
type AccessStatus = MobileAccessStatus;

export const MOBILE_ACCESS_PERMISSION = {
  code: 'mobile.access',
  name: 'Permitir acceso a SIGO',
  description: 'Si se desactiva, el empleado no podrá iniciar sesión en la aplicación.',
} as const;

export const TECHNICIAN_PERMISSION_CATALOG = [
  { code: 'mobile.inventory.read', name: 'Consultar inventario', description: 'Consulta productos y equipos disponibles.', group: 'Inventario y movimientos' },
  { code: 'mobile.inventory.entry', name: 'Registrar entrada de equipos', description: 'Registra recepciones autorizadas de inventario.', group: 'Movimientos de inventario' },
  { code: 'mobile.inventory.edit', name: 'Editar equipos', description: 'Actualiza los datos de equipos ya registrados.', group: 'Inventario y movimientos' },
  { code: 'mobile.inventory.exit', name: 'Registrar salida de equipos', description: 'Registra entregas o consumos autorizados.', group: 'Movimientos de inventario' },
] as const;

const RETIRED_TECHNICIAN_CODES = [
  'mobile.tasks.read',
  'mobile.tasks.update',
  'mobile.installations.read',
  'mobile.installations.register',
  'mobile.evidence.capture',
  'mobile.sync.execute',
] as const;

export const ADMINISTRATOR_PERMISSION_CATALOG = [
  { code: 'mobile.admin.staff.view', name: 'Consultar personal autorizado', description: 'Consulta el personal con acceso a SIGO.', group: 'Personal autorizado' },
  { code: 'mobile.admin.staff.manage', name: 'Administrar personal autorizado', description: 'Gestiona las autorizaciones de la aplicación.', group: 'Personal autorizado' },
  { code: 'mobile.admin.tasks.view', name: 'Consultar tareas e instalaciones', description: 'Consulta tareas e instalaciones de la empresa.', group: 'Tareas e instalaciones' },
  { code: 'mobile.admin.tasks.manage', name: 'Gestionar tareas e instalaciones', description: 'Administra tareas e instalaciones desde la aplicación.', group: 'Tareas e instalaciones' },
  { code: 'mobile.admin.inventory.view', name: 'Consultar inventario y movimientos', description: 'Consulta inventario y movimientos de la empresa.', group: 'Inventario y movimientos' },
  { code: 'mobile.admin.inventory.manage', name: 'Administrar inventario y movimientos', description: 'Administra inventario y movimientos desde la aplicación.', group: 'Inventario y movimientos' },
  { code: 'mobile.admin.operations.view', name: 'Consultar información operativa', description: 'Consulta la información operativa de la aplicación.', group: 'Información operativa' },
] as const;

/** Catálogo unificado para listados y compatibilidad. */
export const MOBILE_APP_PERMISSION_CATALOG = [
  MOBILE_ACCESS_PERMISSION,
  ...TECHNICIAN_PERMISSION_CATALOG,
  ...ADMINISTRATOR_PERMISSION_CATALOG,
] as const;

const TECHNICIAN_CODES = new Set<string>(TECHNICIAN_PERMISSION_CATALOG.map((item) => item.code));
const ADMINISTRATOR_CODES = new Set<string>(ADMINISTRATOR_PERMISSION_CATALOG.map((item) => item.code));
const MANAGEABLE_MOBILE_CODES: Set<string> = new Set([
  'mobile.access',
  'mobile.profile.read',
  ...RETIRED_TECHNICIAN_CODES,
  ...TECHNICIAN_CODES,
  ...ADMINISTRATOR_CODES,
]);

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

interface UpsertAccessInput {
  employeeId: string;
  companyId: string;
  status?: string;
  appRole: MobileAppRole;
  referenceMac?: string | null;
  permissions: string[];
  password?: string;
  passwordConfirm?: string;
}

export interface MobileDeviceInput {
  installId: string;
  platform: string;
  model?: string | null;
  appVersion?: string | null;
  macAddress?: string | null;
}

@Injectable()
export class MobileAccessService {
  private readonly logger = new Logger(MobileAccessService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly passwords: PasswordHasher,
  ) {}

  async profile(actor: ActorContext) {
    const [account, employee] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: actor.userId },
        select: { accountStatus: true, isActive: true, photoPath: true, photoUpdatedAt: true },
      }),
      this.prisma.employee.findFirst({
        where: { userId: actor.userId, deletedAt: null },
        select: {
          id: true,
          jobTitle: true,
          department: true,
          employmentStatus: true,
          employmentType: true,
          workModality: true,
          company: { select: { legalName: true } },
          area: { select: { name: true } },
        },
      }),
    ]);
    if (!account) throw new AppError('NOT_FOUND', 'La cuenta no está disponible.', 404);
    const canSeeDevices = isGeneralAdministrator(actor) || hasPermission(actor, 'users.mobile.view', actor.activeCompanyId);
    const devices = canSeeDevices
      ? await this.prisma.enrolledDevice.findMany({ where: { userId: actor.userId }, orderBy: { enrolledAt: 'desc' } })
      : [];
    return {
      user: {
        id: actor.userId,
        email: actor.email,
        firstName: actor.firstName,
        lastName: actor.lastName,
        accountStatus: account.accountStatus,
        isActive: account.isActive,
        accessType: 'Plataforma web',
        hasPhoto: account.photoPath !== null,
        photoUpdatedAt: account.photoUpdatedAt?.toISOString() ?? null,
      },
      companies: actor.memberships,
      roles: actor.grants.filter((grant) => grant.roleCode !== 'direct_grant').map((grant) => ({ code: grant.roleCode, name: grant.roleName, companyId: grant.companyId })),
      permissions: actor.scopedAccess
        ? permissionsFor(actor, actor.activeCompanyId)
        : actor.grants.flatMap((grant) => [...grant.permissions]),
      employee: employee
        ? {
            id: employee.id,
            jobTitle: employee.jobTitle,
            companyName: employee.company.legalName,
            areaName: employee.area?.name ?? null,
            department: employee.department,
            employmentStatus: employee.employmentStatus,
            employmentType: employee.employmentType,
            workModality: employee.workModality,
          }
        : null,
      devices: devices.map(presentDevice),
    };
  }

  async savePhoto(actor: ActorContext, file: { buffer: Buffer; originalName: string }, meta: RequestMeta) {
    const mime = detectImage(file.buffer);
    if (!mime || file.buffer.length === 0 || file.buffer.length > PHOTO_LIMIT) {
      throw new AppError('INVALID_PHOTO', 'La fotografía debe ser JPEG, PNG o WebP de hasta 5 MB.', 400);
    }
    const current = await this.prisma.user.findUnique({
      where: { id: actor.userId },
      select: { photoPath: true },
    });
    if (!current) throw new AppError('NOT_FOUND', 'La cuenta no está disponible.', 404);
    const extension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const relative = path.posix.join('users', actor.userId, 'profile', `${randomUUID()}.${extension}`);
    const absolute = this.absolute(relative);
    try {
      await mkdir(path.dirname(absolute), { recursive: true });
      await writeFile(absolute, file.buffer);
      await this.prisma.user.update({
        where: { id: actor.userId },
        data: {
          photoPath: relative,
          photoFileName: safePhotoName(file.originalName),
          photoMimeType: mime,
          photoSizeBytes: file.buffer.length,
          photoUpdatedAt: new Date(),
        },
      });
    } catch (error) {
      await rm(absolute, { force: true });
      if (error instanceof AppError) throw error;
      this.logger.error('No se pudo guardar la fotografía de perfil.');
      throw new AppError('PHOTO_STORE_FAILED', 'No se pudo guardar la fotografía. La imagen anterior se conserva.', 500);
    }
    if (current.photoPath && current.photoPath !== relative) {
      try {
        await rm(this.absolute(current.photoPath), { force: true });
      } catch {
        this.logger.warn(`No se pudo eliminar la fotografía anterior: ${current.photoPath}`);
      }
    }
    await this.audit(meta, actor, 'user.photo.updated', actor.userId, actor.activeCompanyId, { photoUpdated: true }, 'user');
    return this.profile(actor);
  }

  async readPhoto(actor: ActorContext): Promise<{ buffer: Buffer; mimeType: string }> {
    const current = await this.prisma.user.findUnique({
      where: { id: actor.userId },
      select: { photoPath: true, photoMimeType: true },
    });
    if (!current?.photoPath || !current.photoMimeType) {
      throw new AppError('NOT_FOUND', 'Esta cuenta no tiene fotografía.', 404);
    }
    try {
      const buffer = await readFile(this.absolute(current.photoPath));
      return { buffer, mimeType: current.photoMimeType };
    } catch {
      throw new AppError('PHOTO_UNAVAILABLE', 'No se pudo leer la fotografía.', 500);
    }
  }

  private absolute(relative: string): string {
    const root = path.resolve(this.config.values.userFilesDir);
    const absolute = path.resolve(root, relative);
    const prefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
    if (absolute !== root && !absolute.startsWith(prefix)) {
      throw new AppError('INVALID_PHOTO', 'La fotografía no es válida.', 400);
    }
    return absolute;
  }

  async grants(actor: ActorContext, userId: string) {
    this.assertMobileAdmin(actor);
    if (actor.scopedAccess) {
      return this.prisma.userPermissionGrant.findMany({
        where: { userId, companyId: { in: actor.memberships.map((membership) => membership.companyId) } },
        orderBy: { createdAt: 'desc' },
      });
    }
    return this.prisma.userPermissionGrant.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
  }

  async grant(actor: ActorContext, userId: string, permissionCode: string, companyId: string | null, meta: RequestMeta) {
    this.assertCanDelegate(actor, permissionCode, companyId);
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        scopedAccess: true,
        memberships: { where: { isActive: true }, select: { companyId: true } },
        permissionOverrides: { select: { isGranted: true, permission: { select: { code: true } } } },
      },
    });
    if (actor.scopedAccess) {
      if (!companyId || !target || userId === actor.userId || !hasPermission(actor, 'users.manage', companyId)) {
        throw new AppError('FORBIDDEN', 'No puede conceder este permiso.', 403);
      }
    }
    if (target?.scopedAccess) {
      if (!companyId || !target.memberships.some((membership) => membership.companyId === companyId)) {
        throw new AppError('FORBIDDEN', 'El permiso debe corresponder a una empresa asignada al usuario.', 403);
      }
      if (target.permissionOverrides.some((item) => !item.isGranted && item.permission.code === permissionCode)) {
        throw new AppError('PERMISSION_REVOKED', 'Este permiso fue retirado de la cuenta durante su registro.', 409);
      }
    }
    await this.assertMobileGrantAllowed(actor, userId, permissionCode);
    const existing = await this.prisma.userPermissionGrant.findFirst({ where: { userId, permissionCode, companyId } });
    if (existing) return existing;
    const row = await this.prisma.userPermissionGrant.create({
      data: { userId, permissionCode, companyId, grantedByUserId: actor.userId },
    });
    await this.audit(meta, actor, 'access.grant.created', row.id, companyId, { userId, permissionCode });
    return row;
  }

  async revokeGrant(actor: ActorContext, grantId: string, meta: RequestMeta) {
    const current = await this.prisma.userPermissionGrant.findUnique({ where: { id: grantId } });
    if (!current) throw new AppError('NOT_FOUND', 'El permiso directo no existe.', 404);
    this.assertCanDelegate(actor, current.permissionCode, current.companyId);
    if (
      actor.scopedAccess &&
      (!current.companyId ||
        current.userId === actor.userId ||
        !hasPermission(actor, 'users.manage', current.companyId))
    ) {
      throw new AppError('FORBIDDEN', 'No puede retirar este permiso.', 403);
    }
    await this.prisma.userPermissionGrant.delete({ where: { id: grantId } });
    await this.audit(meta, actor, 'access.grant.revoked', grantId, current.companyId, { userId: current.userId, permissionCode: current.permissionCode });
    return { status: 'revoked' as const };
  }

  async devices(actor: ActorContext, userId?: string) {
    this.assertMobileAdmin(actor);
    return this.prisma.enrolledDevice.findMany({
      where: {
        ...(userId ? { userId } : {}),
        ...(actor.scopedAccess
          ? {
              user: {
                memberships: {
                  some: {
                    isActive: true,
                    companyId: { in: actor.memberships.map((membership) => membership.companyId) },
                  },
                },
              },
            }
          : {}),
      },
      orderBy: { enrolledAt: 'desc' },
      include: { user: { select: { email: true, firstName: true, lastName: true } } },
    }).then((rows) => rows.map((row) => ({ ...presentDevice(row), user: row.user })));
  }

  async listAccesses(
    actor: ActorContext,
    query: { q?: string; companyId?: string; status?: string; page?: string; pageSize?: string } = {},
  ) {
    this.assertMobileAdmin(actor);
    const scope = this.companyScope(actor, query.companyId);
    const status = ACCESS_STATUSES.includes((query.status ?? '') as AccessStatus) ? (query.status as AccessStatus) : undefined;
    const q = query.q?.trim() ?? '';
    const where: Prisma.MobileAppAccessWhereInput = {
      ...scope,
      ...(status === 'BLOCKED' ? { status: { in: ['BLOCKED', 'DISABLED'] } } : status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { employee: { firstName: { contains: q, mode: 'insensitive' } } },
              { employee: { lastName: { contains: q, mode: 'insensitive' } } },
              { employee: { paternalSurname: { contains: q, mode: 'insensitive' } } },
              { employee: { maternalSurname: { contains: q, mode: 'insensitive' } } },
              { employee: { documentNumber: { contains: q, mode: 'insensitive' } } },
              { employee: { taxId: { contains: q, mode: 'insensitive' } } },
              { employee: { corporateEmail: { contains: q, mode: 'insensitive' } } },
              { employee: { personalEmail: { contains: q, mode: 'insensitive' } } },
              { user: { email: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));
    const page = Math.max(1, Number(query.page) || 1);
    const indicatorWhere = this.companyScope(actor);
    const [total, rows, authorized, pending, suspended, enrolled, companies] = await Promise.all([
      this.prisma.mobileAppAccess.count({ where }),
      this.prisma.mobileAppAccess.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: accessInclude,
      }),
      this.prisma.mobileAppAccess.count({ where: { ...indicatorWhere, status: 'LINKED' } }),
      this.prisma.mobileAppAccess.count({ where: { ...indicatorWhere, status: 'PENDING_BINDING' } }),
      this.prisma.mobileAppAccess.count({ where: { ...indicatorWhere, status: { in: ['DISABLED', 'BLOCKED'] } } }),
      this.prisma.enrolledDevice.count({
        where: {
          status: 'ACTIVE',
          user: { mobileAppAccess: indicatorWhere },
        },
      }),
      this.prisma.company.findMany({
        where: {
          isActive: true,
          ...(isGeneralAdministrator(actor)
            ? {}
            : { id: { in: actor.memberships.map((item) => item.companyId) } }),
        },
        orderBy: { legalName: 'asc' },
        select: { id: true, legalName: true },
        take: 200,
      }),
    ]);
    return {
      items: rows.map((row) => this.presentAccess(row)),
      total,
      page,
      pageSize,
      indicators: { authorized, pending, suspended, enrolled },
      companies,
      permissionCatalog: MOBILE_APP_PERMISSION_CATALOG,
      technicianPermissionCatalog: TECHNICIAN_PERMISSION_CATALOG,
      administratorPermissionCatalog: ADMINISTRATOR_PERMISSION_CATALOG,
    };
  }

  async getAccess(actor: ActorContext, id: string) {
    this.assertMobileAdmin(actor);
    const row = await this.prisma.mobileAppAccess.findUnique({ where: { id }, include: accessInclude });
    if (!row || !this.canSeeCompany(actor, row.companyId)) {
      throw new AppError('NOT_FOUND', 'El acceso móvil no existe.', 404);
    }
    return this.presentAccess(row, true);
  }

  async createAccess(actor: ActorContext, input: UpsertAccessInput, meta: RequestMeta) {
    this.assertMobileAdmin(actor);
    this.assertCanManageCompany(actor, input.companyId);
    const requestedStatus = input.status ? this.normalizeStatus(input.status) : 'PENDING_BINDING';
    if (requestedStatus === 'LINKED') {
      throw new AppError('INVALID_STATUS', 'El estado Vinculado solo se asigna cuando el dispositivo queda registrado en el primer acceso.', 400);
    }
    const status: AccessStatus = requestedStatus === 'BLOCKED' ? 'BLOCKED' : 'PENDING_BINDING';
    const appRole = this.normalizeRole(input.appRole);
    const permissions = this.normalizePermissions(input.permissions, appRole);
    const passwordHash = await this.hashAccessPassword(input.password, input.passwordConfirm, true);
    const employee = await this.prisma.employee.findFirst({
      where: { id: input.employeeId, deletedAt: null },
      select: {
        id: true,
        userId: true,
        companyId: true,
        firstName: true,
        lastName: true,
        corporateEmail: true,
        personalEmail: true,
        employmentStatus: true,
      },
    });
    if (!employee) throw new AppError('NOT_FOUND', 'El trabajador no existe en Personal.', 404);
    if (employee.companyId !== input.companyId) {
      throw new AppError('INVALID_COMPANY', 'La empresa no coincide con la ficha del trabajador.', 400);
    }
    if (employee.employmentStatus !== 'ACTIVE') {
      throw new AppError('EMPLOYEE_DISABLED', 'Solo se puede autorizar a personal activo.', 400);
    }
    if (employee.userId) {
      await this.assertScopedMobileChange(actor, employee.userId, input.companyId, permissions);
    } else if (actor.scopedAccess && permissions.some((code) => !hasPermission(actor, code, input.companyId))) {
      throw new AppError('FORBIDDEN', 'No puede conceder un permiso que usted no tiene.', 403);
    }
    const existing = await this.prisma.mobileAppAccess.findFirst({
      where: {
        OR: [
          { employeeId: employee.id },
          ...(employee.userId ? [{ userId: employee.userId }] : []),
        ],
      },
    });
    if (existing) throw new AppError('DUPLICATE_ACCESS', 'Este empleado ya tiene una autorización para SIGO en esta empresa.', 409);
    const mac = normalizeMac(input.referenceMac);
    const created = await this.prisma.$transaction(async (tx) => {
      const userId = await this.ensureAppAccount(tx, employee, passwordHash!);
      const row = await tx.mobileAppAccess.create({
        data: {
          employeeId: employee.id,
          userId,
          companyId: input.companyId,
          status,
          appRole,
          referenceMac: mac,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
        },
      });
      await this.syncMobileGrants(tx, userId, input.companyId, permissions, actor.userId);
      return row;
    });
    await this.audit(meta, actor, 'mobile.access.created', created.id, input.companyId, {
      employeeId: employee.id,
      status,
      appRole,
      permissions,
      credentialsUpdated: true,
    });
    return this.getAccess(actor, created.id);
  }

  async updateAccess(actor: ActorContext, id: string, input: Partial<UpsertAccessInput>, meta: RequestMeta) {
    this.assertMobileAdmin(actor);
    const current = await this.prisma.mobileAppAccess.findUnique({ where: { id } });
    if (!current || !this.canSeeCompany(actor, current.companyId)) {
      throw new AppError('NOT_FOUND', 'El acceso móvil no existe.', 404);
    }
    const companyId = input.companyId ?? current.companyId;
    this.assertCanManageCompany(actor, companyId);
    if (input.companyId && input.companyId !== current.companyId) {
      throw new AppError('INVALID_COMPANY', 'No se puede cambiar la empresa del acceso móvil.', 400);
    }
    const requested = input.status ? this.normalizeStatus(input.status) : this.normalizeStatus(current.status);
    if (requested === 'LINKED' && current.status !== 'LINKED') {
      throw new AppError('INVALID_STATUS', 'El estado Vinculado solo se asigna cuando el dispositivo queda registrado en el primer acceso.', 400);
    }
    const status = requested === 'LINKED' ? 'LINKED' : requested === 'DISABLED' ? 'BLOCKED' : requested;
    const appRole = input.appRole ? this.normalizeRole(input.appRole) : this.normalizeRole(current.appRole);
    const permissions = input.permissions
      ? this.normalizePermissions(input.permissions, appRole)
      : undefined;
    const mac = input.referenceMac !== undefined ? normalizeMac(input.referenceMac) : undefined;
    const passwordHash = await this.hashAccessPassword(input.password, input.passwordConfirm, false);
    await this.assertScopedMobileChange(actor, current.userId, companyId, permissions ?? []);
    await this.prisma.$transaction(async (tx) => {
      await tx.mobileAppAccess.update({
        where: { id },
        data: {
          status,
          appRole,
          ...(mac !== undefined ? { referenceMac: mac } : {}),
          updatedByUserId: actor.userId,
        },
      });
      if (passwordHash) {
        await tx.user.update({ where: { id: current.userId }, data: { passwordHash } });
        await tx.userSession.updateMany({
          where: { userId: current.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      if (isBlockedMobileStatus(status) && !isBlockedMobileStatus(current.status)) {
        await tx.userSession.updateMany({
          where: { userId: current.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      if (status === 'PENDING_BINDING' && current.status === 'LINKED') {
        await tx.enrolledDevice.updateMany({
          where: { mobileAccessId: id, status: 'ACTIVE' },
          data: { status: 'REVOKED', revokedAt: new Date(), revokedByUserId: actor.userId },
        });
        await tx.userSession.updateMany({
          where: { userId: current.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      if (permissions) {
        await this.syncMobileGrants(tx, current.userId, companyId, permissions, actor.userId);
      } else if (appRole !== current.appRole) {
        const grants = await tx.userPermissionGrant.findMany({
          where: { userId: current.userId, permissionCode: { in: [...MANAGEABLE_MOBILE_CODES] } },
        });
        const codes = grants.map((grant) => grant.permissionCode);
        await this.syncMobileGrants(tx, current.userId, companyId, this.normalizePermissions(codes, appRole), actor.userId);
      }
    });
    await this.audit(meta, actor, 'mobile.access.updated', id, companyId, {
      status,
      appRole,
      permissions: permissions ?? null,
      referenceMacUpdated: mac !== undefined,
      credentialsUpdated: Boolean(passwordHash),
    });
    if (isBlockedMobileStatus(status) && !isBlockedMobileStatus(current.status)) {
      await this.audit(meta, actor, status === 'BLOCKED' ? 'mobile.access.blocked' : 'mobile.access.disabled', id, companyId, { status });
    }
    return this.getAccess(actor, id);
  }

  async searchEmployees(actor: ActorContext, q: string, companyId?: string) {
    this.assertMobileAdmin(actor);
    const term = q.trim();
    if (term.length < 2) return [];
    let companyFilter: Prisma.EmployeeWhereInput = {};
    if (companyId) {
      if (!this.canSeeCompany(actor, companyId)) throw new AppError('FORBIDDEN', 'No tiene acceso a esa empresa.', 403);
      companyFilter = { companyId };
    } else if (!isGeneralAdministrator(actor)) {
      const ids = actor.memberships.map((item) => item.companyId);
      companyFilter = { companyId: { in: ids.length ? ids : ['00000000-0000-0000-0000-000000000000'] } };
    }
    const rows = await this.prisma.employee.findMany({
      where: {
        deletedAt: null,
        ...companyFilter,
        OR: [
          { firstName: { contains: term, mode: 'insensitive' } },
          { lastName: { contains: term, mode: 'insensitive' } },
          { paternalSurname: { contains: term, mode: 'insensitive' } },
          { maternalSurname: { contains: term, mode: 'insensitive' } },
          { documentNumber: { contains: term, mode: 'insensitive' } },
          { taxId: { contains: term, mode: 'insensitive' } },
          { corporateEmail: { contains: term, mode: 'insensitive' } },
          { personalEmail: { contains: term, mode: 'insensitive' } },
          { corporatePhone: { contains: term, mode: 'insensitive' } },
          { personalPhone: { contains: term, mode: 'insensitive' } },
        ],
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: 12,
      include: {
        company: { select: { legalName: true } },
        area: { select: { name: true } },
        mobileAppAccess: { select: { id: true } },
      },
    });
    return rows.map((row) => {
      const enabled = row.employmentStatus === 'ACTIVE';
      const alreadyAuthorized = row.mobileAppAccess !== null;
      return {
        id: row.id,
        userId: row.userId,
        firstName: row.firstName,
        lastName: row.lastName,
        fullName: `${row.firstName} ${row.lastName}`.trim(),
        documentType: row.documentType,
        documentNumber: row.documentNumber,
        jobTitle: row.jobTitle,
        companyId: row.companyId,
        companyName: row.company.legalName,
        areaName: row.area?.name ?? null,
        phone: row.corporatePhone || row.personalPhone || null,
        email: row.corporateEmail || row.personalEmail || null,
        address: formatAddress(row),
        employmentStatus: row.employmentStatus,
        enabled,
        alreadyAuthorized,
        selectable: enabled && !alreadyAuthorized,
      };
    });
  }

  async sessionContext(actor: ActorContext) {
    const access = await this.prisma.mobileAppAccess.findUnique({
      where: { userId: actor.userId },
      include: { company: { select: { id: true, legalName: true, tradeName: true } } },
    });
    if (!access) return null;
    const appRole = this.normalizeRole(access.appRole);
    const allowed = this.codesForRole(appRole);
    const grants = permissionsFor(actor, access.companyId).filter((code) => allowed.has(code));
    const companyMatches = actor.activeCompanyId === access.companyId;
    const canUseApp = access.status === 'LINKED' && grants.includes('mobile.access') && companyMatches;
    return {
      role: appRole,
      status: access.status === 'DISABLED' ? 'BLOCKED' : access.status,
      companyId: access.companyId,
      companyName: access.company.legalName,
      authorizedCompanies: [{
        companyId: access.company.id,
        legalName: access.company.legalName,
        tradeName: access.company.tradeName,
      }],
      permissions: grants,
      canUseApp,
    };
  }

  async enroll(actor: ActorContext, input: MobileDeviceInput, meta: RequestMeta) {
    return this.bindOnLogin(actor, input, meta);
  }

  async assertAppLoginAllowed(userId: string, meta: RequestMeta): Promise<void> {
    const access = await this.prisma.mobileAppAccess.findUnique({ where: { userId } });
    if (!access) {
      throw new AppError('MOBILE_ACCESS_DENIED', 'La cuenta no tiene autorización para SIGO.', 403);
    }
    if (access.status === 'DISABLED') {
      await this.auditLogin(meta, userId, access.companyId, 'mobile.access.login_disabled', { status: access.status });
      throw new AppError('ACCESS_DISABLED', 'El acceso a SIGO está deshabilitado.', 403);
    }
    if (access.status === 'BLOCKED') {
      await this.auditLogin(meta, userId, access.companyId, 'mobile.access.login_blocked', { status: access.status });
      throw new AppError('ACCESS_BLOCKED', 'El acceso a SIGO está bloqueado.', 403);
    }
    if (!isUsableMobileStatus(access.status)) {
      throw new AppError('MOBILE_ACCESS_DENIED', 'La cuenta no tiene autorización para SIGO.', 403);
    }
  }

  async bindOnLogin(actor: ActorContext, input: MobileDeviceInput, meta: RequestMeta) {
    const installId = input.installId.trim();
    if (installId.length < 8 || installId.length > 80) {
      throw new AppError('INVALID_DEVICE', 'El identificador de instalación no es válido.', 400);
    }
    const platform = input.platform.trim().slice(0, 20) || 'android';
    const model = input.model?.trim().slice(0, 80) || null;
    const appVersion = input.appVersion?.trim().slice(0, 40) || null;
    const macAddress = normalizeMac(input.macAddress);

    let bound: {
      device: { id: string; installId: string; platform: string; model: string | null; appVersion: string | null; status: string; enrolledAt: Date; revokedAt: Date | null };
      firstBind: boolean;
      companyId: string;
      accessId: string;
    };
    try {
      bound = await this.prisma.$transaction(async (tx) => {
      const access = await tx.mobileAppAccess.findUnique({ where: { userId: actor.userId } });
      if (!access) {
        throw new AppError('MOBILE_ACCESS_DENIED', 'La cuenta no tiene autorización para SIGO.', 403);
      }
      await tx.$queryRaw`SELECT id FROM mobile_app_accesses WHERE id = ${access.id}::uuid FOR UPDATE`;
      const locked = await tx.mobileAppAccess.findUniqueOrThrow({ where: { id: access.id } });
      if (locked.status === 'DISABLED') {
        throw new AppError('ACCESS_DISABLED', 'El acceso a SIGO está deshabilitado.', 403);
      }
      if (locked.status === 'BLOCKED') {
        throw new AppError('ACCESS_BLOCKED', 'El acceso a SIGO está bloqueado.', 403);
      }
      if (!isUsableMobileStatus(locked.status)) {
        throw new AppError('MOBILE_ACCESS_DENIED', 'La cuenta no tiene autorización para SIGO.', 403);
      }
      if (actor.activeCompanyId && locked.companyId !== actor.activeCompanyId) {
        throw new AppError('FORBIDDEN', 'La empresa activa no coincide con la empresa autorizada en SIGO.', 403);
      }
      const grants = await tx.userPermissionGrant.findMany({
        where: { userId: actor.userId, permissionCode: 'mobile.access', companyId: locked.companyId },
        select: { id: true },
      });
      if (grants.length === 0 && !hasPermission(actor, 'mobile.access', locked.companyId)) {
        throw new AppError('FORBIDDEN', 'La cuenta no tiene acceso móvil.', 403);
      }

      const active = await tx.enrolledDevice.findFirst({
        where: { mobileAccessId: locked.id, status: 'ACTIVE' },
      });
      const now = new Date();
      if (!active) {
        const created = await tx.enrolledDevice.create({
          data: {
            userId: actor.userId,
            mobileAccessId: locked.id,
            installId,
            platform,
            model,
            appVersion,
            macAddress,
            lastSeenAt: now,
          },
        });
        await tx.mobileAppAccess.update({
          where: { id: locked.id },
          data: {
            status: 'LINKED',
            firstAccessAt: locked.firstAccessAt ?? now,
            lastAccessAt: now,
            updatedByUserId: actor.userId,
          },
        });
        return { device: created, firstBind: true, companyId: locked.companyId, accessId: locked.id };
      }
      if (active.installId !== installId) {
        throw new AppError(
          'DEVICE_BOUND',
          'Esta cuenta ya está vinculada a otro dispositivo. Solicite autorización al administrador.',
          409,
        );
      }
      const updated = await tx.enrolledDevice.update({
        where: { id: active.id },
        data: { platform, model, appVersion, macAddress: macAddress ?? active.macAddress, lastSeenAt: now },
      });
      await tx.mobileAppAccess.update({
        where: { id: locked.id },
        data: { status: 'LINKED', lastAccessAt: now },
      });
      return { device: updated, firstBind: false, companyId: locked.companyId, accessId: locked.id };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof AppError && error.code === 'DEVICE_BOUND') {
        const access = await this.prisma.mobileAppAccess.findUnique({ where: { userId: actor.userId }, select: { id: true, companyId: true } });
        await this.audit(meta, actor, 'mobile.device.mismatch', access?.id ?? actor.userId, access?.companyId ?? null, {
          installId,
        });
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError(
          'DEVICE_BOUND',
          'Esta cuenta ya está vinculada a otro dispositivo. Solicite autorización al administrador.',
          409,
        );
      }
      throw error;
    }

    if (bound.firstBind) {
      await this.audit(meta, actor, 'mobile.device.bound', bound.device.id, bound.companyId, {
        accessId: bound.accessId,
        platform: bound.device.platform,
        firstAccess: true,
      });
      await this.audit(meta, actor, 'mobile.access.first_login', bound.accessId, bound.companyId, {
        deviceId: bound.device.id,
      });
    }
    return presentDevice(bound.device);
  }

  async deleteAccess(actor: ActorContext, accessId: string, meta: RequestMeta) {
    this.assertMobileAdmin(actor);
    const current = await this.prisma.mobileAppAccess.findUnique({ where: { id: accessId } });
    if (!current || !this.canSeeCompany(actor, current.companyId)) {
      throw new AppError('NOT_FOUND', 'El acceso móvil no existe.', 404);
    }
    this.assertCanManageCompany(actor, current.companyId);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.enrolledDevice.updateMany({
        where: { mobileAccessId: accessId, status: 'ACTIVE' },
        data: { status: 'REVOKED', revokedAt: now, revokedByUserId: actor.userId },
      });
      await tx.userSession.updateMany({
        where: { userId: current.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.mobileAppAccess.delete({ where: { id: accessId } });
    });
    await this.audit(meta, actor, 'mobile.access.deleted', accessId, current.companyId, { employeeId: current.employeeId });
    return { status: 'deleted' as const };
  }

  async unlinkDevice(actor: ActorContext, accessId: string, meta: RequestMeta) {
    this.assertMobileAdmin(actor);
    if (!isGeneralAdministrator(actor) && !hasPermission(actor, 'mobile.devices.reset', actor.activeCompanyId) && !hasPermission(actor, 'users.mobile.view', actor.activeCompanyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para desvincular un dispositivo.', 403);
    }
    const current = await this.prisma.mobileAppAccess.findUnique({ where: { id: accessId } });
    if (!current || !this.canSeeCompany(actor, current.companyId)) {
      throw new AppError('NOT_FOUND', 'El acceso móvil no existe.', 404);
    }
    this.assertCanManageCompany(actor, current.companyId);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM mobile_app_accesses WHERE id = ${accessId}::uuid FOR UPDATE`;
      await tx.enrolledDevice.updateMany({
        where: { mobileAccessId: accessId, status: 'ACTIVE' },
        data: { status: 'REVOKED', revokedAt: now, revokedByUserId: actor.userId },
      });
      await tx.userSession.updateMany({
        where: { userId: current.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.mobileAppAccess.update({
        where: { id: accessId },
        data: {
          status: 'PENDING_BINDING',
          updatedByUserId: actor.userId,
        },
      });
    });
    await this.audit(meta, actor, 'mobile.device.unlinked', accessId, current.companyId, {
      userId: current.userId,
      previousStatus: current.status,
    });
    return this.getAccess(actor, accessId);
  }

  async reset(actor: ActorContext, deviceId: string, meta: RequestMeta) {
    if (!isGeneralAdministrator(actor) && !hasPermission(actor, 'mobile.devices.reset', actor.activeCompanyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para restablecer un dispositivo.', 403);
    }
    const current = await this.prisma.enrolledDevice.findUnique({ where: { id: deviceId } });
    if (!current || current.status !== 'ACTIVE') throw new AppError('NOT_FOUND', 'El dispositivo activo no existe.', 404);
    if (actor.scopedAccess) {
      const memberships = await this.prisma.userCompanyMembership.findMany({
        where: { userId: current.userId, isActive: true },
        select: { companyId: true },
      });
      if (
        memberships.length === 0 ||
        memberships.some(
          (membership) =>
            !canAccessCompany(actor, membership.companyId) ||
            !hasPermission(actor, 'mobile.devices.reset', membership.companyId),
        )
      ) {
        throw new AppError('FORBIDDEN', 'No tiene permiso para restablecer este dispositivo.', 403);
      }
    }
    await this.prisma.$transaction([
      this.prisma.enrolledDevice.update({ where: { id: deviceId }, data: { status: 'REVOKED', revokedAt: new Date(), revokedByUserId: actor.userId } }),
      this.prisma.userSession.updateMany({ where: { userId: current.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
      this.prisma.mobileAppAccess.updateMany({
        where: { userId: current.userId },
        data: { status: 'PENDING_BINDING', updatedByUserId: actor.userId },
      }),
    ]);
    await this.audit(meta, actor, 'mobile.device.reset', deviceId, null, { userId: current.userId });
    return { status: 'revoked' as const };
  }

  private assertMobileAdmin(actor: ActorContext): void {
    if (isGeneralAdministrator(actor) || hasPermission(actor, 'users.mobile.view', actor.activeCompanyId)) return;
    throw new AppError('FORBIDDEN', 'No tiene permiso para administrar el acceso móvil.', 403);
  }

  private async assertScopedMobileChange(
    actor: ActorContext,
    userId: string,
    companyId: string,
    permissions: readonly string[],
  ): Promise<void> {
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        scopedAccess: true,
        memberships: { where: { isActive: true, companyId }, select: { id: true } },
        permissionOverrides: {
          where: { isGranted: false },
          select: { permission: { select: { code: true } } },
        },
      },
    });
    if (target?.scopedAccess) {
      if (target.memberships.length === 0) {
        throw new AppError('FORBIDDEN', 'El usuario no tiene asignada esta empresa.', 403);
      }
      if (target.permissionOverrides.some((item) => permissions.includes(item.permission.code))) {
        throw new AppError('PERMISSION_REVOKED', 'Uno de los permisos móviles fue retirado de esta cuenta.', 409);
      }
    }
    if (actor.scopedAccess) {
      if (userId === actor.userId) {
        throw new AppError('FORBIDDEN', 'No puede modificar su propio acceso móvil.', 403);
      }
      if (permissions.some((code) => !hasPermission(actor, code, companyId))) {
        throw new AppError('FORBIDDEN', 'No puede conceder un permiso que usted no tiene.', 403);
      }
    }
  }

  private assertCanManageCompany(actor: ActorContext, companyId: string): void {
    if (!this.canSeeCompany(actor, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a esa empresa.', 403);
    }
  }

  private canSeeCompany(actor: ActorContext, companyId: string): boolean {
    if (isGeneralAdministrator(actor)) return true;
    return actor.memberships.some((item) => item.companyId === companyId);
  }

  private companyScope(actor: ActorContext, companyId?: string): Prisma.MobileAppAccessWhereInput {
    if (companyId) {
      if (!this.canSeeCompany(actor, companyId)) throw new AppError('FORBIDDEN', 'No tiene acceso a esa empresa.', 403);
      return { companyId };
    }
    if (isGeneralAdministrator(actor)) return {};
    const ids = actor.memberships.map((item) => item.companyId);
    return { companyId: { in: ids.length ? ids : ['00000000-0000-0000-0000-000000000000'] } };
  }

  private normalizeStatus(status: string): AccessStatus {
    if (status === 'PENDING' || status === 'AUTHORIZED') return status === 'AUTHORIZED' ? 'LINKED' : 'PENDING_BINDING';
    if (status === 'SUSPENDED' || status === 'DISABLED') return 'BLOCKED';
    if (!isMobileAccessStatus(status)) {
      throw new AppError('INVALID_STATUS', 'El estado del acceso no es válido.', 400);
    }
    return status;
  }

  private async ensureAppAccount(
    tx: Prisma.TransactionClient,
    employee: {
      id: string;
      userId: string | null;
      companyId: string;
      firstName: string;
      lastName: string;
      corporateEmail: string | null;
      personalEmail: string | null;
    },
    passwordHash: string,
  ): Promise<string> {
    if (employee.userId) {
      await tx.user.update({
        where: { id: employee.userId },
        data: { passwordHash, isActive: true, accountStatus: 'ACTIVE' },
      });
      const membership = await tx.userCompanyMembership.findUnique({
        where: { userId_companyId: { userId: employee.userId, companyId: employee.companyId } },
      });
      if (!membership) {
        await tx.userCompanyMembership.create({
          data: { userId: employee.userId, companyId: employee.companyId, isDefault: true, isActive: true },
        });
      } else if (!membership.isActive) {
        await tx.userCompanyMembership.update({ where: { id: membership.id }, data: { isActive: true } });
      }
      return employee.userId;
    }

    const rawEmail = employee.corporateEmail || employee.personalEmail;
    if (!rawEmail) {
      throw new AppError('EMAIL_REQUIRED', 'Registre un correo corporativo o personal en la ficha del trabajador para que pueda ingresar a SIGO.', 400);
    }
    let email: string;
    try {
      email = normalizeEmail(rawEmail);
    } catch (error) {
      if (error instanceof InvalidEmailError) {
        throw new AppError('EMAIL_REQUIRED', 'El correo del trabajador no es válido para iniciar sesión en SIGO.', 400);
      }
      throw error;
    }
    const taken = await tx.user.findUnique({ where: { email }, select: { id: true } });
    if (taken) {
      throw new AppError('DUPLICATE_USER', 'Ese correo ya pertenece a otra cuenta. Actualice el correo del trabajador antes de autorizarlo.', 409);
    }
    const user = await tx.user.create({
      data: {
        firstName: employee.firstName,
        lastName: employee.lastName,
        email,
        passwordHash,
        isActive: true,
        accountStatus: 'ACTIVE',
        credentialMode: 'admin_password',
        activatedAt: new Date(),
      },
    });
    await tx.userCompanyMembership.create({
      data: { userId: user.id, companyId: employee.companyId, isDefault: true, isActive: true },
    });
    await tx.employee.update({ where: { id: employee.id }, data: { userId: user.id } });
    return user.id;
  }

  private async hashAccessPassword(password: string | undefined, confirm: string | undefined, required: boolean): Promise<string | null> {
    const value = password ?? '';
    const confirmation = confirm ?? '';
    if (!value && !confirmation) {
      if (required) throw new AppError('PASSWORD_REQUIRED', 'Establezca la contraseña inicial de SIGO.', 400);
      return null;
    }
    if (value !== value.trim() || confirmation !== confirmation.trim()) {
      throw new AppError('PASSWORD_POLICY', 'La contraseña no puede tener espacios al inicio o al final.', 400);
    }
    if (value !== confirmation) {
      throw new AppError('PASSWORD_MISMATCH', 'La contraseña y su confirmación no coinciden.', 400);
    }
    try {
      assertPasswordPolicy(value);
    } catch {
      throw new AppError('PASSWORD_POLICY', PASSWORD_POLICY_MESSAGE, 400);
    }
    return this.passwords.hash(value);
  }

  private async auditLogin(meta: RequestMeta, userId: string, companyId: string | null, action: string, values: Prisma.InputJsonValue) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'mobile_access',
        entityId: userId,
        companyId,
        userId,
        newValues: values,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });
  }

  private normalizeRole(role: string): MobileAppRole {
    if (!isMobileAppRole(role)) {
      throw new AppError('INVALID_ROLE', 'El rol dentro de SIGO no es válido.', 400);
    }
    return role;
  }

  private codesForRole(role: MobileAppRole): Set<string> {
    return new Set(['mobile.access', ...(role === 'ADMINISTRATOR' ? ADMINISTRATOR_CODES : TECHNICIAN_CODES)]);
  }

  private normalizePermissions(permissions: string[], role: MobileAppRole): string[] {
    const allowed = this.codesForRole(role);
    const unique = [...new Set(permissions.filter((code) => allowed.has(code)))];
    return unique.filter((code) => permissionDependencies(code).every((dependency) => dependency === 'mobile.access' || unique.includes(dependency)));
  }

  private async syncMobileGrants(
    tx: Prisma.TransactionClient,
    userId: string,
    companyId: string,
    permissions: string[],
    grantedByUserId: string,
  ) {
    const current = await tx.userPermissionGrant.findMany({
      where: { userId, permissionCode: { in: [...MANAGEABLE_MOBILE_CODES] } },
    });
    const wanted = new Set(permissions);
    for (const grant of current) {
      if (!wanted.has(grant.permissionCode)) {
        await tx.userPermissionGrant.delete({ where: { id: grant.id } });
      }
    }
    const existingCodes = new Set(current.map((grant) => grant.permissionCode));
    for (const code of permissions) {
      if (existingCodes.has(code)) continue;
      await tx.userPermissionGrant.create({
        data: { userId, permissionCode: code, companyId, grantedByUserId },
      });
    }
  }

  private presentAccess(
    row: Prisma.MobileAppAccessGetPayload<{ include: typeof accessInclude }>,
    detailed = false,
  ) {
    const grants = row.user.permissionGrants.map((grant) => grant.permissionCode);
    const activeDevice = row.user.enrolledDevices.find((device) => device.status === 'ACTIVE') ?? null;
    const deviceStatus = deviceStatusOf(row.status, activeDevice);
    const appRole = this.normalizeRole(row.appRole);
    const roleCatalog = appRole === 'ADMINISTRATOR'
      ? [MOBILE_ACCESS_PERMISSION, ...ADMINISTRATOR_PERMISSION_CATALOG]
      : [MOBILE_ACCESS_PERMISSION, ...TECHNICIAN_PERMISSION_CATALOG];
    const permissionCount = roleCatalog.filter((item) => grants.includes(item.code)).length;
    const base = {
      id: row.id,
      employeeId: row.employeeId,
      userId: row.userId,
      companyId: row.companyId,
      companyName: row.company.legalName,
      status: row.status === 'DISABLED' ? 'BLOCKED' : row.status,
      appRole,
      referenceMac: row.referenceMac,
      fullName: `${row.employee.firstName} ${row.employee.lastName}`.trim(),
      firstName: row.employee.firstName,
      lastName: row.employee.lastName,
      jobTitle: row.employee.jobTitle,
      areaName: row.employee.area?.name ?? null,
      employmentStatus: row.employee.employmentStatus,
      documentType: row.employee.documentType,
      documentNumber: row.employee.documentNumber,
      email: row.employee.corporateEmail || row.employee.personalEmail || row.user.email,
      phone: row.employee.corporatePhone || row.employee.personalPhone || row.user.phone,
      address: formatAddress(row.employee),
      permissionCount,
      deviceStatus,
      passwordConfigured: Boolean(row.user.passwordHash),
      lastAccessAt: row.lastAccessAt?.toISOString() ?? row.user.lastLoginAt?.toISOString() ?? null,
      firstAccessAt: row.firstAccessAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
    if (!detailed) return base;
    return {
      ...base,
      permissions: roleCatalog.map((item) => ({
        ...item,
        enabled: grants.includes(item.code),
      })),
      device: activeDevice
        ? {
            id: activeDevice.id,
            installId: activeDevice.installId,
            platform: activeDevice.platform,
            model: activeDevice.model,
            appVersion: activeDevice.appVersion,
            macAddress: activeDevice.macAddress,
            status: activeDevice.status,
            enrolledAt: activeDevice.enrolledAt.toISOString(),
            lastSeenAt: activeDevice.lastSeenAt?.toISOString() ?? null,
          }
        : null,
      permissionCatalog: roleCatalog,
      technicianPermissionCatalog: TECHNICIAN_PERMISSION_CATALOG,
      administratorPermissionCatalog: ADMINISTRATOR_PERMISSION_CATALOG,
    };
  }

  private async assertMobileGrantAllowed(actor: ActorContext, userId: string, permissionCode: string): Promise<void> {
    if (!permissionCode.startsWith('mobile.')) return;
    if (userId === actor.userId && permissionCode.startsWith('mobile.admin.')) {
      throw new AppError('FORBIDDEN', 'No puede otorgarse permisos administrativos de SIGO.', 403);
    }
    if (!permissionCode.startsWith('mobile.admin.') && !TECHNICIAN_CODES.has(permissionCode) && permissionCode !== 'mobile.access') {
      return;
    }
    const access = await this.prisma.mobileAppAccess.findUnique({
      where: { userId },
      select: { appRole: true },
    });
    if (!access) return;
    const role = this.normalizeRole(access.appRole);
    if (permissionCode.startsWith('mobile.admin.') && role !== 'ADMINISTRATOR') {
      throw new AppError('FORBIDDEN', 'Un usuario técnico no puede recibir permisos administrativos de SIGO.', 403);
    }
    if (TECHNICIAN_CODES.has(permissionCode) && role !== 'TECHNICIAN') {
      throw new AppError('FORBIDDEN', 'Los permisos operativos de técnico no corresponden al rol Administrador.', 403);
    }
  }

  private assertCanDelegate(actor: ActorContext, permissionCode: string, companyId: string | null): void {
    if (!isKnownPermission(permissionCode)) throw new AppError('UNKNOWN_PERMISSION', 'El permiso no existe en el catálogo.', 400);
    if (isGeneralAdministrator(actor)) return;
    if (actor.scopedAccess && (!companyId || !canAccessCompany(actor, companyId))) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a esa empresa.', 403);
    }
    if (!hasPermission(actor, permissionCode, companyId ?? actor.activeCompanyId)) {
      throw new AppError('FORBIDDEN', 'No puede conceder un permiso que usted no tiene.', 403);
    }
  }

  private async maxDevices(): Promise<number> {
    const row = await this.prisma.platformSetting.findUnique({ where: { settingKey: 'mobile.max_devices' } });
    const stored = row?.settingValue;
    const value = typeof stored === 'object' && stored !== null && 'max' in stored ? Number(stored.max) : 1;
    return Number.isInteger(value) && value > 0 && value <= 5 ? value : 1;
  }

  private async audit(meta: RequestMeta, actor: ActorContext, action: string, entityId: string, companyId: string | null, values: Prisma.InputJsonValue, entityType = 'mobile_access') {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType,
        entityId,
        companyId,
        userId: actor.userId,
        newValues: values,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });
  }
}

const accessInclude = {
  company: { select: { legalName: true } },
  employee: {
    select: {
      firstName: true,
      lastName: true,
      jobTitle: true,
      employmentStatus: true,
      area: { select: { name: true } },
      documentType: true,
      documentNumber: true,
      corporateEmail: true,
      personalEmail: true,
      corporatePhone: true,
      personalPhone: true,
      address: true,
      locationDepartment: true,
      locationProvince: true,
      locationDistrict: true,
    },
  },
  user: {
    select: {
      email: true,
      phone: true,
      lastLoginAt: true,
      passwordHash: true,
      permissionGrants: {
        where: { permissionCode: { in: [...MANAGEABLE_MOBILE_CODES] } },
        select: { permissionCode: true },
      },
      enrolledDevices: {
        where: { status: 'ACTIVE' },
        orderBy: { enrolledAt: 'desc' as const },
        take: 1,
      },
    },
  },
} satisfies Prisma.MobileAppAccessInclude;

function safePhotoName(value: string): string {
  const base = path.basename(value).replace(/[^\w.\- ]+/g, '').slice(0, 120);
  return base || 'fotografia';
}

function presentDevice(row: { id: string; installId: string; platform: string; model: string | null; appVersion: string | null; status: string; enrolledAt: Date; revokedAt: Date | null }) {
  return {
    id: row.id,
    installId: row.installId,
    platform: row.platform,
    model: row.model,
    appVersion: row.appVersion,
    status: row.status,
    enrolledAt: row.enrolledAt,
    revokedAt: row.revokedAt,
  };
}

function deviceStatusOf(accessStatus: string, device: { id: string } | null): 'ENROLLED' | 'PENDING' | 'UNAVAILABLE' {
  if (isBlockedMobileStatus(accessStatus)) return 'UNAVAILABLE';
  if (device) return 'ENROLLED';
  return 'PENDING';
}

function normalizeMac(value?: string | null): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 40) throw new AppError('INVALID_MAC', 'La MAC de referencia no es válida.', 400);
  return trimmed.toUpperCase();
}

function formatAddress(row: {
  address?: string | null;
  locationDistrict?: string | null;
  locationProvince?: string | null;
  locationDepartment?: string | null;
}): string | null {
  const parts = [row.address, row.locationDistrict, row.locationProvince, row.locationDepartment].filter((item): item is string => Boolean(item && item.trim()));
  return parts.length ? parts.join(', ') : null;
}
