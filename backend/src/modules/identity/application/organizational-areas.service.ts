import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../../config/app-config.service';
import { PrismaService } from '../../../platform/database/prisma.service';
import { AppError } from '../../../shared/errors/app-error';
import { getCorrelationId } from '../../../shared/kernel/correlation';
import { detectImage } from '../../personnel/employee-photo';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../domain/authorization';
import type { RequestMeta } from '../infrastructure/identity.repository';

const COVER_LIMIT = 5 * 1024 * 1024;
const COVER_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

type Db = Prisma.TransactionClient;
type Query = Record<string, unknown>;
type Scope = { view: string[]; manage: string[] };
type Status = 'ACTIVE' | 'INACTIVE';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DESCRIPTION_LIMIT = 500;

const areaInclude = {
  companies: {
    include: { company: { select: { id: true, legalName: true, tradeName: true, isActive: true } } },
    orderBy: { company: { legalName: 'asc' } },
  },
  responsible: {
    select: {
      id: true,
      companyId: true,
      firstName: true,
      paternalSurname: true,
      maternalSurname: true,
      lastName: true,
      jobTitle: true,
      employmentStatus: true,
      deletedAt: true,
    },
  },
} satisfies Prisma.CompanyAreaInclude;

type AreaRow = Prisma.CompanyAreaGetPayload<{ include: typeof areaInclude }>;

@Injectable()
export class OrganizationalAreasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async summary(actor: ActorContext) {
    return this.prisma.$transaction(async (tx) => {
      const scope = await this.scope(actor, tx);
      const visible = this.visible(scope);
      const [total, active, linkedCompanies, companies] = await Promise.all([
        tx.companyArea.count({ where: visible }),
        tx.companyArea.count({ where: { AND: [visible, { isActive: true }] } }),
        tx.company.count({ where: { id: { in: scope.view }, companyAreas: { some: {} } } }),
        tx.company.count({ where: { id: { in: scope.view } } }),
      ]);
      return { total, active, linkedCompanies, companies, canManage: scope.manage.length > 0 };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  async list(actor: ActorContext, query: Query) {
    const scope = await this.scope(actor, this.prisma);
    const search = textQuery(query.search);
    const companyId = textQuery(query.companyId).toLowerCase();
    const status = textQuery(query.status).toUpperCase();
    const page = integerQuery(query.page, 1, 1, 1_000_000);
    const limit = integerQuery(query.limit, 12, 1, 60);
    const conditions: Prisma.CompanyAreaWhereInput[] = [this.visible(scope)];

    if (search) {
      conditions.push({
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ],
      });
    }
    if (companyId) {
      if (!UUID.test(companyId)) throw new AppError('AREA_COMPANIES', 'La empresa seleccionada no es válida.', 400);
      if (!scope.view.includes(companyId)) throw new AppError('FORBIDDEN', 'No tiene acceso a esta empresa.', 403);
      conditions.push({ companies: { some: { companyId } } });
    }
    if (status && status !== 'ALL') {
      if (status !== 'ACTIVE' && status !== 'INACTIVE') {
        throw new AppError('AREA_STATUS', 'El estado seleccionado no es válido.', 400);
      }
      conditions.push({ isActive: status === 'ACTIVE' });
    }

    const where: Prisma.CompanyAreaWhereInput = { AND: conditions };
    const total = await this.prisma.companyArea.count({ where });
    const current = Math.min(page, Math.max(1, Math.ceil(total / limit)));
    const rows = await this.prisma.companyArea.findMany({
      where,
      include: areaInclude,
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }, { id: 'asc' }],
      skip: (current - 1) * limit,
      take: limit,
    });
    return { items: rows.map((row) => present(row, scope)), total, page: current, limit };
  }

  async saveCover(
    actor: ActorContext,
    id: string,
    file: { buffer: Buffer; mimeType: string; originalName: string },
    meta: RequestMeta,
  ) {
    const mime = detectImage(file.buffer);
    const extension = path.extname(file.originalName || '').toLowerCase();
    if (!mime || !COVER_EXTENSIONS.has(extension) || file.buffer.length > COVER_LIMIT) {
      throw new AppError('INVALID_COVER', 'La imagen debe ser JPG, JPEG, PNG o WEBP de hasta 5 MB.', 400);
    }
    if (
      (mime === 'image/jpeg' && extension !== '.jpg' && extension !== '.jpeg') ||
      (mime === 'image/png' && extension !== '.png') ||
      (mime === 'image/webp' && extension !== '.webp')
    ) {
      throw new AppError('INVALID_COVER', 'La extensión del archivo no coincide con el tipo de imagen.', 400);
    }
    const current = await this.prisma.$transaction(async (tx) => {
      const scope = await this.scope(actor, tx);
      this.assertAnyManage(scope);
      const row = await this.requireArea(tx, scope, id, true);
      this.assertManage(row, scope);
      return row;
    });
    const storedExtension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const relative = path.posix.join('areas', current.id, 'cover', `${randomUUID()}.${storedExtension}`);
    const absolute = this.absoluteCover(relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    try {
      await this.prisma.companyArea.update({
        where: { id: current.id },
        data: {
          coverImagePath: relative,
          coverImageMimeType: mime,
          coverImageUpdatedAt: new Date(),
          updatedByUserId: actor.userId,
        },
      });
    } catch (error) {
      await rm(absolute, { force: true });
      throw error;
    }
    if (current.coverImagePath) {
      await rm(this.absoluteCover(current.coverImagePath), { force: true });
    }
    await this.prisma.auditLog.create({
      data: {
        action: 'company.area.cover_updated',
        entityType: 'company_area',
        entityId: current.id,
        companyId: current.companies[0]?.companyId ?? null,
        userId: actor.userId,
        newValues: { coverUpdated: true },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });
    return this.detail(actor, current.id);
  }

  async removeCover(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.prisma.$transaction(async (tx) => {
      const scope = await this.scope(actor, tx);
      this.assertAnyManage(scope);
      const row = await this.requireArea(tx, scope, id, true);
      this.assertManage(row, scope);
      return row;
    });
    await this.prisma.companyArea.update({
      where: { id: current.id },
      data: {
        coverImagePath: null,
        coverImageMimeType: null,
        coverImageUpdatedAt: new Date(),
        updatedByUserId: actor.userId,
      },
    });
    if (current.coverImagePath) {
      await rm(this.absoluteCover(current.coverImagePath), { force: true });
    }
    await this.prisma.auditLog.create({
      data: {
        action: 'company.area.cover_removed',
        entityType: 'company_area',
        entityId: current.id,
        companyId: current.companies[0]?.companyId ?? null,
        userId: actor.userId,
        newValues: { coverRemoved: true },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });
    return this.detail(actor, current.id);
  }

  async readCover(actor: ActorContext, id: string): Promise<{ buffer: Buffer; mimeType: string; updatedAt: Date | null }> {
    const row = await this.prisma.companyArea.findUnique({
      where: { id },
      include: { companies: { select: { companyId: true } } },
    });
    if (!row) throw new AppError('NOT_FOUND', 'El área solicitada no existe.', 404);
    const allowed = isGeneralAdministrator(actor) || row.companies.some((link) =>
      canAccessCompany(actor, link.companyId) && (
        hasPermission(actor, 'companies.view', link.companyId) ||
        hasPermission(actor, 'staff.view', link.companyId)
      ),
    );
    if (!allowed) throw new AppError('FORBIDDEN', 'No tiene permiso para ver la portada de esta área.', 403);
    if (!row.coverImagePath || !row.coverImageMimeType) {
      throw new AppError('NOT_FOUND', 'Esta área no tiene imagen de portada.', 404);
    }
    const buffer = await readFile(this.absoluteCover(row.coverImagePath));
    return { buffer, mimeType: row.coverImageMimeType, updatedAt: row.coverImageUpdatedAt };
  }

  async detail(actor: ActorContext, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const scope = await this.scope(actor, tx);
      const row = await this.requireArea(tx, scope, id);
      return this.details(tx, row, scope);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  async searchCompanies(actor: ActorContext, query: Query) {
    const scope = await this.scope(actor, this.prisma);
    const search = textQuery(query.search);
    const page = integerQuery(query.page, 1, 1, 1_000_000);
    const limit = integerQuery(query.limit, 10, 1, 50);
    const purpose = textQuery(query.purpose) || 'filter';
    if (purpose !== 'filter' && purpose !== 'assign') {
      throw new AppError('VALIDATION', 'El tipo de búsqueda no es válido.', 400);
    }
    if (purpose === 'assign') this.assertAnyManage(scope);
    const exclude = idList(query.exclude, 'AREA_COMPANIES');
    const allowed = (purpose === 'assign' ? scope.manage : scope.view).filter((id) => !exclude.includes(id));
    const where: Prisma.CompanyWhereInput = {
      id: { in: allowed },
      ...(purpose === 'assign' ? { isActive: true } : {}),
      ...(search
        ? {
            OR: [
              { legalName: { contains: search, mode: 'insensitive' } },
              { tradeName: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.company.findMany({
        where,
        select: { id: true, legalName: true, tradeName: true, isActive: true },
        orderBy: [{ legalName: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.company.count({ where }),
    ]);
    return {
      items: items.map((item) => ({
        id: item.id,
        label: item.legalName,
        subtitle: item.tradeName && item.tradeName !== item.legalName ? item.tradeName : item.tradeName || null,
        isActive: item.isActive,
      })),
      total,
      page,
      limit,
      hasMore: page * limit < total,
    };
  }

  async searchEmployees(actor: ActorContext, query: Query) {
    const scope = await this.scope(actor, this.prisma);
    this.assertAnyManage(scope);
    const search = textQuery(query.search);
    const page = integerQuery(query.page, 1, 1, 1_000_000);
    const limit = integerQuery(query.limit, 10, 1, 50);
    const selected = idList(query.companyIds, 'AREA_COMPANIES');
    if (selected.some((id) => !scope.manage.includes(id))) {
      throw new AppError('AREA_COMPANIES', 'Alguna empresa seleccionada ya no existe o no está disponible para su usuario.', 403);
    }
    const companies = selected.length ? selected : scope.manage;
    const tokens = search.split(/\s+/).filter(Boolean).slice(0, 10);
    const where: Prisma.EmployeeWhereInput = {
      deletedAt: null,
      employmentStatus: 'ACTIVE',
      companyId: { in: companies },
      company: { isActive: true },
      AND: tokens.map((token) => ({
        OR: [
          { firstName: { contains: token, mode: 'insensitive' as const } },
          { paternalSurname: { contains: token, mode: 'insensitive' as const } },
          { maternalSurname: { contains: token, mode: 'insensitive' as const } },
          { lastName: { contains: token, mode: 'insensitive' as const } },
          { jobTitle: { contains: token, mode: 'insensitive' as const } },
        ],
      })),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.employee.findMany({
        where,
        select: {
          id: true,
          companyId: true,
          firstName: true,
          paternalSurname: true,
          maternalSurname: true,
          lastName: true,
          jobTitle: true,
          company: { select: { legalName: true } },
        },
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.employee.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        label: fullName(row),
        subtitle: row.jobTitle,
        companyId: row.companyId,
        companyName: row.company.legalName,
      })),
      total,
      page,
      limit,
      hasMore: page * limit < total,
    };
  }

  async save(actor: ActorContext, id: string | null, body: unknown, meta: RequestMeta) {
    const input = parseInput(body);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lock(tx);
        const scope = await this.scope(actor, tx);
        this.assertAnyManage(scope);
        const current = id ? await this.requireArea(tx, scope, id, true) : null;
        if (current) this.assertManage(current, scope);

        const nameKey = input.name.toLocaleLowerCase('es-PE');
        const duplicate = await tx.companyArea.findUnique({ where: { nameKey }, select: { id: true } });
        if (duplicate && duplicate.id !== current?.id) {
          throw new AppError('AREA_NAME', 'Ya existe un área con ese nombre.', 409);
        }

        const previousCompanies = current?.companies.map((link) => link.companyId) ?? [];
        if (input.companyIds.some((companyId) => !scope.manage.includes(companyId))) {
          throw new AppError('AREA_COMPANIES', 'Alguna empresa seleccionada ya no existe o no está disponible para su usuario.', 400);
        }
        for (const companyId of input.companyIds) {
          await tx.$queryRaw`SELECT id FROM companies WHERE id = ${companyId}::uuid FOR SHARE`;
        }
        const companies = await tx.company.findMany({
          where: { id: { in: input.companyIds } },
          select: { id: true, isActive: true },
        });
        if (
          companies.length !== input.companyIds.length ||
          companies.some((company) => !company.isActive && !previousCompanies.includes(company.id))
        ) {
          throw new AppError('AREA_COMPANIES', 'Alguna empresa seleccionada ya no existe, está inactiva o no está disponible para su usuario.', 400);
        }

        await tx.$queryRaw`SELECT id FROM employees WHERE id = ${input.responsibleEmployeeId}::uuid FOR SHARE`;
        const employee = await tx.employee.findUnique({
          where: { id: input.responsibleEmployeeId },
          include: { company: { select: { isActive: true } } },
        });
        if (
          !employee ||
          employee.deletedAt ||
          employee.employmentStatus !== 'ACTIVE' ||
          !scope.manage.includes(employee.companyId) ||
          !input.companyIds.includes(employee.companyId)
        ) {
          throw new AppError(
            'AREA_RESPONSIBLE',
            'Seleccione un responsable activo que pertenezca a al menos una de las empresas vinculadas.',
            400,
          );
        }

        const nextActive = input.status === 'ACTIVE';
        if (current?.isActive && !nextActive) {
          await this.assertDeactivation(tx, current.id, input.acknowledgeUsage);
        }

        let areaId: string;
        if (current) {
          areaId = current.id;
          await tx.companyArea.update({
            where: { id: areaId },
            data: {
              name: input.name,
              nameKey,
              description: input.description,
              responsibleEmployeeId: input.responsibleEmployeeId,
              isActive: nextActive,
              updatedByUserId: actor.userId,
            },
          });
          await tx.companyAreaCompany.deleteMany({
            where: { areaId, companyId: { notIn: input.companyIds } },
          });
          const added = input.companyIds.filter((companyId) => !previousCompanies.includes(companyId));
          if (added.length) {
            await tx.companyAreaCompany.createMany({ data: added.map((companyId) => ({ areaId, companyId })) });
          }
        } else {
          const created = await tx.companyArea.create({
            data: {
              name: input.name,
              nameKey,
              description: input.description,
              responsibleEmployeeId: input.responsibleEmployeeId,
              isActive: nextActive,
              createdByUserId: actor.userId,
              updatedByUserId: actor.userId,
              companies: { create: input.companyIds.map((companyId) => ({ companyId })) },
            },
          });
          areaId = created.id;
        }

        const saved = await tx.companyArea.findUniqueOrThrow({ where: { id: areaId }, include: areaInclude });
        const auditCompany = auditCompanyFor(actor, input.companyIds);
        if (!current) {
          await this.audit(tx, actor, meta, 'company.area.created', areaId, auditCompany, null, snapshot(saved));
          for (const companyId of input.companyIds) {
            await this.audit(tx, actor, meta, 'company.area.company_assigned', areaId, companyId, null, { areaId, companyId });
          }
        } else {
          const before = snapshot(current);
          const after = snapshot(saved);
          if (JSON.stringify(before) !== JSON.stringify(after)) {
            await this.audit(tx, actor, meta, 'company.area.updated', areaId, auditCompany, before, after);
          }
          if (current.responsibleEmployeeId !== saved.responsibleEmployeeId) {
            await this.audit(
              tx, actor, meta, 'company.area.responsible_updated', areaId, auditCompany,
              { responsibleEmployeeId: current.responsibleEmployeeId },
              { responsibleEmployeeId: saved.responsibleEmployeeId },
            );
          }
          for (const companyId of input.companyIds.filter((value) => !previousCompanies.includes(value))) {
            await this.audit(tx, actor, meta, 'company.area.company_assigned', areaId, companyId, null, { areaId, companyId });
          }
          for (const companyId of previousCompanies.filter((value) => !input.companyIds.includes(value))) {
            await this.audit(tx, actor, meta, 'company.area.company_removed', areaId, companyId, { areaId, companyId }, null);
          }
          if (current.isActive !== saved.isActive) {
            await this.audit(
              tx, actor, meta,
              saved.isActive ? 'company.area.activated' : 'company.area.deactivated',
              areaId, auditCompany,
              { status: current.isActive ? 'ACTIVE' : 'INACTIVE' },
              { status: saved.isActive ? 'ACTIVE' : 'INACTIVE' },
            );
          }
        }
        return this.details(tx, saved, scope);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError('AREA_NAME', 'Ya existe un área con ese nombre o una vinculación duplicada.', 409);
      }
      throw error;
    }
  }

  async changeStatus(actor: ActorContext, id: string, body: unknown, meta: RequestMeta) {
    const record = objectBody(body, ['status', 'acknowledgeUsage']);
    if (record.status !== 'ACTIVE' && record.status !== 'INACTIVE') {
      throw new AppError('AREA_STATUS', 'Seleccione un estado válido.', 400);
    }
    if (record.acknowledgeUsage !== undefined && typeof record.acknowledgeUsage !== 'boolean') {
      throw new AppError('VALIDATION', 'La confirmación no es válida.', 400);
    }
    const status: Status = record.status;
    return this.prisma.$transaction(async (tx) => {
      await lock(tx);
      const scope = await this.scope(actor, tx);
      const current = await this.requireArea(tx, scope, id, true);
      this.assertManage(current, scope);
      const active = status === 'ACTIVE';
      if (current.isActive !== active) {
        if (!active) await this.assertDeactivation(tx, current.id, record.acknowledgeUsage === true);
        if (active && current.responsibleEmployeeId) {
          const responsible = current.responsible;
          const linked = current.companies.map((link) => link.companyId);
          if (
            !responsible ||
            responsible.deletedAt ||
            responsible.employmentStatus !== 'ACTIVE' ||
            !linked.includes(responsible.companyId)
          ) {
            throw new AppError('AREA_RESPONSIBLE', 'Edite el área y asigne un responsable activo antes de activarla.', 409);
          }
        }
        await tx.companyArea.update({
          where: { id: current.id },
          data: { isActive: active, updatedByUserId: actor.userId },
        });
        await this.audit(
          tx, actor, meta,
          active ? 'company.area.activated' : 'company.area.deactivated',
          current.id,
          auditCompanyFor(actor, current.companies.map((link) => link.companyId)),
          { status: current.isActive ? 'ACTIVE' : 'INACTIVE' },
          { status },
        );
      }
      const saved = await tx.companyArea.findUniqueOrThrow({ where: { id: current.id }, include: areaInclude });
      return this.details(tx, saved, scope);
    });
  }

  private absoluteCover(relative: string): string {
    return absoluteCoverRoot(this.config.values.employeeFilesDir, relative);
  }

  private async scope(actor: ActorContext, db: Db): Promise<Scope> {
    const admin = isGeneralAdministrator(actor);
    const rows = await db.company.findMany({
      where: admin ? {} : { id: { in: actor.memberships.map((membership) => membership.companyId) } },
      select: { id: true },
    });
    const view = rows
      .map((row) => row.id)
      .filter((id) => hasPermission(actor, 'companies.view', id));
    const manage = view.filter((id) => hasPermission(actor, 'companies.manage', id));
    return { view, manage };
  }

  private visible(scope: Scope): Prisma.CompanyAreaWhereInput {
    return { companies: { some: { companyId: { in: scope.view } } } };
  }

  private assertAnyManage(scope: Scope): void {
    if (!scope.manage.length) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para administrar áreas.', 403);
    }
  }

  private async requireArea(db: Db, scope: Scope, id: string, forUpdate = false): Promise<AreaRow> {
    if (forUpdate) {
      await db.$queryRaw`SELECT id FROM company_areas WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const row = await db.companyArea.findFirst({
      where: { AND: [{ id }, this.visible(scope)] },
      include: areaInclude,
    });
    if (!row) throw new AppError('NOT_FOUND', 'El área solicitada no existe.', 404);
    return row;
  }

  private assertManage(row: AreaRow, scope: Scope): void {
    if (!canManage(row, scope)) {
      throw new AppError('FORBIDDEN', 'Necesita permiso para administrar todas las empresas vinculadas a esta área.', 403);
    }
  }

  private async assertDeactivation(db: Db, id: string, acknowledged: boolean): Promise<void> {
    if (acknowledged) return;
    const [employees, activities] = await Promise.all([
      db.employee.count({ where: { areaId: id, deletedAt: null } }),
      db.activity.count({ where: { responsibleAreaId: id, deletedAt: null } }),
    ]);
    if (employees + activities > 0) {
      throw new AppError(
        'AREA_CONFIRM_DEACTIVATION',
        'El área está siendo utilizada por personal o actividades. Confirme la desactivación; se conservarán las asignaciones y el historial.',
        409,
      );
    }
  }

  private async details(db: Db, row: AreaRow, scope: Scope) {
    const visibleCompanies = row.companies.map((link) => link.companyId).filter((id) => scope.view.includes(id));
    const [employees, activities] = await Promise.all([
      db.employee.groupBy({
        by: ['companyId'],
        where: { areaId: row.id, deletedAt: null, companyId: { in: visibleCompanies } },
        _count: { _all: true },
      }),
      db.activity.groupBy({
        by: ['companyId'],
        where: { responsibleAreaId: row.id, deletedAt: null, companyId: { in: visibleCompanies } },
        _count: { _all: true },
      }),
    ]);
    const byCompany = visibleCompanies.map((companyId) => ({
      companyId,
      employees: employees.find((item) => item.companyId === companyId)?._count._all ?? 0,
      activities: activities.find((item) => item.companyId === companyId)?._count._all ?? 0,
    }));
    return {
      ...present(row, scope),
      usage: {
        employees: byCompany.reduce((sum, item) => sum + item.employees, 0),
        activities: byCompany.reduce((sum, item) => sum + item.activities, 0),
        byCompany,
      },
    };
  }

  private async audit(
    db: Db,
    actor: ActorContext,
    meta: RequestMeta,
    action: string,
    entityId: string,
    companyId: string | null,
    oldValues: Prisma.InputJsonValue | null,
    newValues: Prisma.InputJsonValue | null,
  ): Promise<void> {
    await db.auditLog.create({
      data: {
        action,
        entityType: 'company_area',
        entityId,
        companyId,
        userId: actor.userId,
        oldValues: oldValues ?? Prisma.DbNull,
        newValues: newValues ?? Prisma.DbNull,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });
  }
}

async function lock(tx: Db): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(261228, 1)`;
}

function canManage(row: AreaRow, scope: Scope): boolean {
  return row.companies.length > 0 && row.companies.every((link) => scope.manage.includes(link.companyId));
}

function fullName(employee: { firstName: string; paternalSurname: string; maternalSurname: string; lastName: string }): string {
  const surnames = [employee.paternalSurname, employee.maternalSurname].filter((part) => part.trim()).join(' ') || employee.lastName;
  return [employee.firstName, surnames].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

function present(row: AreaRow, scope: Scope) {
  const responsible = row.responsible;
  const responsibleVisible = responsible !== null && scope.view.includes(responsible.companyId);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    status: row.isActive ? ('ACTIVE' as const) : ('INACTIVE' as const),
    companies: row.companies
      .filter((link) => scope.view.includes(link.companyId))
      .map((link) => ({
        id: link.company.id,
        label: link.company.legalName,
        subtitle: link.company.tradeName,
        isActive: link.company.isActive,
      })),
    responsible: responsibleVisible && responsible
      ? {
          id: responsible.id,
          label: fullName(responsible),
          subtitle: responsible.jobTitle,
          companyId: responsible.companyId,
        }
      : null,
    responsibleRestricted: responsible !== null && !responsibleVisible,
    canManage: canManage(row, scope),
    hasCover: Boolean(row.coverImagePath),
    coverUpdatedAt: row.coverImageUpdatedAt?.toISOString() ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function absoluteCoverRoot(rootDir: string, relative: string): string {
  const root = path.resolve(rootDir);
  const absolute = path.resolve(root, relative);
  if (!absolute.startsWith(root)) {
    throw new AppError('INVALID_COVER', 'La imagen de portada no es válida.', 400);
  }
  return absolute;
}

function snapshot(row: AreaRow): Prisma.InputJsonObject {
  return {
    name: row.name,
    description: row.description,
    responsibleEmployeeId: row.responsibleEmployeeId,
    status: row.isActive ? 'ACTIVE' : 'INACTIVE',
    companyIds: row.companies.map((link) => link.companyId).sort(),
  };
}

function auditCompanyFor(actor: ActorContext, companyIds: string[]): string | null {
  if (actor.activeCompanyId && companyIds.includes(actor.activeCompanyId)) return actor.activeCompanyId;
  return companyIds[0] ?? null;
}

function textQuery(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > 500) {
    throw new AppError('VALIDATION', 'Los parámetros de búsqueda no son válidos.', 400);
  }
  return value.trim();
}

function integerQuery(value: unknown, fallback: number, min: number, max: number): number {
  if (value === undefined || value === '') return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new AppError('VALIDATION', 'Los parámetros de paginación no son válidos.', 400);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new AppError('VALIDATION', 'Los parámetros de paginación no son válidos.', 400);
  }
  return parsed;
}

function idList(value: unknown, code: string): string[] {
  if (value === undefined || value === '') return [];
  const values = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : null;
  if (!values || values.length > 1000 || values.some((item) => typeof item !== 'string' || !UUID.test(item))) {
    throw new AppError(code, 'La selección contiene identificadores no válidos.', 400);
  }
  return [...new Set((values as string[]).map((item) => item.toLowerCase()))];
}

function objectBody(body: unknown, allowed: string[]): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('VALIDATION', 'Los datos del área no son válidos.', 400);
  }
  const record = body as Record<string, unknown>;
  if (Object.keys(record).some((key) => !allowed.includes(key))) {
    throw new AppError('VALIDATION', 'La solicitud contiene campos no permitidos.', 400);
  }
  return record;
}

function parseInput(body: unknown) {
  const record = objectBody(body, ['name', 'description', 'responsibleEmployeeId', 'companyIds', 'status', 'acknowledgeUsage']);
  if (typeof record.name !== 'string' || !record.name.trim()) {
    throw new AppError('AREA_NAME', 'Ingrese el nombre del área.', 400);
  }
  const name = record.name.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleUpperCase('es-PE');
  if (name.length > 120 || name.toLocaleLowerCase('es-PE').length > 120) {
    throw new AppError('AREA_NAME', 'El nombre del área admite hasta 120 caracteres.', 400);
  }
  if (record.description !== undefined && record.description !== null && typeof record.description !== 'string') {
    throw new AppError('AREA_DESCRIPTION', 'La descripción no es válida.', 400);
  }
  const description = typeof record.description === 'string' ? record.description.trim() || null : null;
  if (description && description.length > DESCRIPTION_LIMIT) {
    throw new AppError('AREA_DESCRIPTION', `La descripción admite hasta ${DESCRIPTION_LIMIT} caracteres.`, 400);
  }
  if (!Array.isArray(record.companyIds) || record.companyIds.length === 0) {
    throw new AppError('AREA_COMPANIES', 'Busque y agregue al menos una empresa.', 400);
  }
  const companyIds = idList(record.companyIds, 'AREA_COMPANIES');
  if (companyIds.length !== record.companyIds.length) {
    throw new AppError('AREA_COMPANIES', 'No se puede vincular dos veces la misma empresa.', 400);
  }
  if (typeof record.responsibleEmployeeId !== 'string' || !UUID.test(record.responsibleEmployeeId)) {
    throw new AppError('AREA_RESPONSIBLE', 'Seleccione al responsable del área.', 400);
  }
  const status = record.status === undefined ? 'ACTIVE' : record.status;
  if (status !== 'ACTIVE' && status !== 'INACTIVE') {
    throw new AppError('AREA_STATUS', 'Seleccione un estado válido.', 400);
  }
  if (record.acknowledgeUsage !== undefined && typeof record.acknowledgeUsage !== 'boolean') {
    throw new AppError('VALIDATION', 'La confirmación no es válida.', 400);
  }
  return {
    name,
    description,
    companyIds,
    responsibleEmployeeId: record.responsibleEmployeeId.toLowerCase(),
    status: status as Status,
    acknowledgeUsage: record.acknowledgeUsage === true,
  };
}
