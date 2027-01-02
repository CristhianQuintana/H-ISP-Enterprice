import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import {
  CATALOG_CATEGORIES,
  CATALOG_PERIODS,
  CATALOG_SEGMENTS,
  CATALOG_UNITS,
  type CatalogPlanDto,
  type CatalogServiceDto,
} from './catalog.dto';

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

function isRetiredCatalogName(name: string) {
  return /chip\s*-?\s*celular/i.test(name.trim());
}

function isCustomCatalogName(name: string) {
  return name.trim().toLocaleLowerCase('es') === 'otro';
}

function planRules(category: string) {
  if (category === 'Conectividad' || category === 'Paquete combinado') {
    return { capacity: true, technology: category === 'Conectividad', description: false };
  }
  if (category === 'Televisión') return { capacity: false, technology: true, description: true };
  if (category === 'Telefonía') return { capacity: false, technology: false, description: true };
  return { capacity: false, technology: false, description: true };
}

const UNITS_BY_CATEGORY: Record<string, readonly string[]> = {
  Conectividad: ['Kbps', 'Mbps', 'Gbps'],
  Televisión: ['Canales', 'Dispositivos', 'No aplica'],
  Telefonía: ['Líneas', 'Minutos', 'No aplica'],
  'Paquete combinado': ['Mbps', 'Gbps', 'Canales', 'Dispositivos'],
  Otros: CATALOG_UNITS,
};

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(actor: ActorContext) {
    const rows = await this.prisma.serviceType.findMany({
      where: { ...this.scope(actor), deletedAt: null },
      include: { plans: { where: { deletedAt: null }, select: { id: true } } },
    });
    return {
      activeServices: rows.filter((row) => row.isActive).length,
      configuredPlans: rows.reduce((sum, row) => sum + row.plans.length, 0),
      servicesWithPlans: rows.filter((row) => row.plans.length > 0).length,
      inactiveServices: rows.filter((row) => !row.isActive).length,
    };
  }

  async list(actor: ActorContext, query: { q?: string; status?: string; category?: string; page?: string; pageSize?: string }) {
    const term = query.q?.trim();
    const rows = await this.prisma.serviceType.findMany({
      where: {
        ...this.scope(actor),
        deletedAt: null,
        ...(query.status === 'ACTIVE' ? { isActive: true } : {}),
        ...(query.status === 'INACTIVE' ? { isActive: false } : {}),
        ...(query.category?.trim() ? { category: query.category.trim() } : {}),
        ...(term
          ? {
              OR: [
                { name: { contains: term, mode: 'insensitive' } },
                { code: { contains: term, mode: 'insensitive' } },
                { description: { contains: term, mode: 'insensitive' } },
                { plans: { some: { deletedAt: null, name: { contains: term, mode: 'insensitive' } } } },
              ],
            }
          : {}),
      },
      include: {
        company: { select: { id: true, legalName: true } },
        plans: { where: { deletedAt: null }, orderBy: { name: 'asc' } },
      },
      orderBy: [{ name: 'asc' }],
    });
    const categories = await this.prisma.serviceType.findMany({
      where: { ...this.scope(actor), deletedAt: null, category: { not: null } },
      distinct: ['category'],
      select: { category: true },
      orderBy: { category: 'asc' },
    });
    const visible = rows.filter((row) => !isRetiredCatalogName(row.name));
    const paginated = query.page !== undefined && query.page !== '';
    const pageSize = paginated ? 9 : visible.length || 9;
    const pageCount = Math.max(1, Math.ceil(visible.length / pageSize) || 1);
    const page = paginated ? Math.min(pageCount, Math.max(1, Number(query.page) || 1)) : 1;
    const items = paginated ? visible.slice((page - 1) * pageSize, page * pageSize) : visible;
    return {
      items: items.map((row) => this.present(row)),
      categories: categories.map((row) => row.category).filter((item): item is string => Boolean(item)),
      total: visible.length,
      page,
      pageSize: paginated ? 9 : items.length,
      pageCount,
    };
  }

  async get(actor: ActorContext, id: string) {
    const row = await this.load(actor, id, 'services.records.view');
    return this.present(row);
  }

  async availableForContract(actor: ActorContext, query: { companyId?: string; segment?: string }) {
    const companyId = query.companyId?.trim() || actor.activeCompanyId || '';
    if (!companyId) throw new AppError('INVALID_COMPANY', 'Seleccione la empresa responsable.', 400);
    if (!canAccessCompany(actor, companyId)) throw new AppError('FORBIDDEN', 'No tiene acceso a los registros de esta empresa.', 403);
    const allowed = ['customers.view', 'customers.manage', 'services.view', 'services.manage'].some((permission) => hasPermission(actor, permission, companyId));
    if (!allowed) throw new AppError('FORBIDDEN', 'No tiene permiso para consultar el catálogo de contratación.', 403);
    const segment = query.segment === 'CORPORATE' || query.segment === 'DOMESTIC' ? query.segment : null;
    const rows = await this.prisma.serviceType.findMany({
      where: { companyId, isActive: true, deletedAt: null },
      include: {
        plans: {
          where: {
            deletedAt: null,
            isActive: true,
            ...(segment ? { OR: [{ segment }, { segment: 'BOTH' }, { segment: 'OTHER' }, { segment: null }] } : {}),
          },
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });
    return rows
      .filter((row) => !isRetiredCatalogName(row.name))
      .filter((row) => row.plans.length > 0 || isCustomCatalogName(row.name))
      .map((row) => this.present(row));
  }

  async create(actor: ActorContext, input: CatalogServiceDto, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'services.manage');
    this.validate(input);
    await this.assertUniqueName(input.companyId, input.name);
    const code = await this.nextCode(input.companyId, input.name);
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.serviceType.create({
        data: {
          companyId: input.companyId,
          code,
          name: input.name.trim(),
          category: input.category,
          description: clean(input.description),
          isActive: input.isActive !== false,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
        },
      });
      await this.savePlans(tx, created.id, input.companyId, input.category, input.plans, actor.userId);
      return tx.serviceType.findUniqueOrThrow({
        where: { id: created.id },
        include: { company: { select: { id: true, legalName: true } }, plans: { where: { deletedAt: null }, orderBy: { name: 'asc' } } },
      });
    });
    await this.audit(meta, actor, 'services.catalog_created', row.id, row.companyId, { code: row.code, name: row.name });
    return this.present(row);
  }

  async update(actor: ActorContext, id: string, input: CatalogServiceDto, meta: RequestMeta) {
    const current = await this.load(actor, id, 'services.manage');
    if (input.companyId !== current.companyId) {
      throw new AppError('INVALID_COMPANY', 'La empresa responsable no puede cambiarse en la edición.', 400);
    }
    this.validate(input);
    await this.assertUniqueName(current.companyId, input.name, id);
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.serviceType.update({
        where: { id },
        data: {
          name: input.name.trim(),
          category: input.category,
          description: clean(input.description),
          isActive: input.isActive !== false,
          updatedByUserId: actor.userId,
        },
      });
      await this.savePlans(tx, id, current.companyId, input.category, input.plans, actor.userId, current.plans);
      return tx.serviceType.findUniqueOrThrow({
        where: { id },
        include: { company: { select: { id: true, legalName: true } }, plans: { where: { deletedAt: null }, orderBy: { name: 'asc' } } },
      });
    });
    await this.audit(meta, actor, 'services.catalog_updated', id, current.companyId, { code: current.code, name: row.name });
    return this.present(row);
  }

  async setActive(actor: ActorContext, id: string, isActive: boolean, meta: RequestMeta) {
    const current = await this.load(actor, id, 'services.manage');
    const row = await this.prisma.serviceType.update({
      where: { id },
      data: { isActive, updatedByUserId: actor.userId },
      include: { company: { select: { id: true, legalName: true } }, plans: { where: { deletedAt: null }, orderBy: { name: 'asc' } } },
    });
    await this.audit(meta, actor, isActive ? 'services.catalog_activated' : 'services.catalog_deactivated', id, current.companyId, { code: current.code, isActive });
    return this.present(row);
  }

  async remove(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.load(actor, id, 'services.delete');
    if (current.isActive) {
      throw new AppError('CATALOG_ACTIVE', 'Desactive el servicio antes de eliminarlo del catálogo.', 409);
    }
    const dependencies = await this.dependencyCount(current);
    if (dependencies > 0) {
      throw new AppError(
        'CATALOG_IN_USE',
        'No se puede eliminar el servicio porque existen clientes, contratos u otros registros asociados. Los antecedentes históricos se conservan.',
        409,
      );
    }
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.servicePlan.updateMany({ where: { serviceTypeId: id, deletedAt: null }, data: { deletedAt: now, isActive: false, updatedByUserId: actor.userId } });
      await tx.serviceType.update({ where: { id }, data: { deletedAt: now, isActive: false, updatedByUserId: actor.userId } });
    });
    await this.audit(meta, actor, 'services.catalog_deleted', id, current.companyId, { code: current.code, soft: true });
    return { id, deleted: true };
  }

  private async savePlans(
    tx: Prisma.TransactionClient,
    serviceId: string,
    companyId: string,
    category: string,
    plans: CatalogPlanDto[],
    userId: string,
    existing: Array<{ id: string; name: string }> = [],
  ) {
    const kept = new Set<string>();
    const names = new Set<string>();
    for (const plan of plans) {
      const name = plan.name.trim();
      const key = name.toLocaleLowerCase('es');
      if (names.has(key)) throw new AppError('DUPLICATE_PLAN', `El tipo o plan «${name}» está repetido en este servicio.`, 400);
      names.add(key);
      this.validatePlan(plan, category);
      if (plan.id) {
        const current = existing.find((item) => item.id === plan.id);
        if (!current) throw new AppError('NOT_FOUND', 'Uno de los tipos o planes no pertenece a este servicio.', 404);
        kept.add(plan.id);
        await tx.servicePlan.update({
          where: { id: plan.id },
          data: this.planData(plan, companyId, serviceId, userId, current.name),
        });
      } else {
        const created = await tx.servicePlan.create({
          data: {
            ...this.planData(plan, companyId, serviceId, userId),
            code: await this.nextPlanCode(tx, companyId, serviceId),
            createdByUserId: userId,
          },
        });
        kept.add(created.id);
      }
    }
    for (const plan of existing) {
      if (kept.has(plan.id)) continue;
      const used = await tx.customerService.count({ where: { planId: plan.id } });
      if (used > 0) {
        await tx.servicePlan.update({ where: { id: plan.id }, data: { isActive: false, updatedByUserId: userId } });
      } else {
        await tx.servicePlan.update({ where: { id: plan.id }, data: { deletedAt: new Date(), isActive: false, updatedByUserId: userId } });
      }
    }
  }

  private planData(plan: CatalogPlanDto, companyId: string, serviceId: string, userId: string, previousName?: string) {
    return {
      companyId,
      serviceTypeId: serviceId,
      name: plan.name.trim() || previousName || plan.name,
      segment: plan.segment,
      capacity: clean(plan.capacity),
      capacityUnit: plan.capacityUnit === 'No aplica' ? null : clean(plan.capacityUnit),
      technology: clean(plan.technology),
      installationPrice: money(plan.installationPrice) ?? new Prisma.Decimal(0),
      rentPrice: money(plan.recurringPrice),
      currency: plan.currency,
      billingPeriod: plan.billingPeriod,
      description: clean(plan.description),
      isActive: plan.isActive !== false,
      updatedByUserId: userId,
    };
  }

  private validate(input: CatalogServiceDto) {
    if (!CATALOG_CATEGORIES.includes(input.category)) throw new AppError('INVALID_CATEGORY', 'Seleccione una categoría válida.', 400);
    if (input.name.trim().length < 2) throw new AppError('INVALID_NAME', 'Indique el nombre del servicio.', 400);
    if (!Array.isArray(input.plans)) throw new AppError('INVALID_PLAN', 'Los tipos o planes del servicio no son válidos.', 400);
  }

  private validatePlan(plan: CatalogPlanDto, category: string) {
    if (!plan.name.trim()) throw new AppError('INVALID_PLAN', 'Indique el nombre de cada tipo o plan.', 400);
    if (!CATALOG_SEGMENTS.includes(plan.segment)) throw new AppError('INVALID_PLAN', 'Seleccione el segmento de cada tipo o plan.', 400);
    if (!CATALOG_PERIODS.includes(plan.billingPeriod)) throw new AppError('INVALID_PLAN', 'Seleccione la periodicidad de cobro.', 400);
    const units = UNITS_BY_CATEGORY[category] ?? CATALOG_UNITS;
    const unit = plan.capacityUnit?.trim() || '';
    const capacity = plan.capacity?.trim() || '';
    const rules = planRules(category);
    if (rules.capacity || capacity) {
      if (!capacity) throw new AppError('INVALID_PLAN', `Indique la capacidad de «${plan.name.trim()}».`, 400);
      if (!/^\d+(\.\d+)?$/.test(capacity) || Number(capacity) <= 0) {
        throw new AppError('INVALID_PLAN', `La capacidad de «${plan.name.trim()}» debe ser un número positivo.`, 400);
      }
      if (!unit || unit === 'No aplica' || !units.includes(unit)) {
        throw new AppError('INVALID_PLAN', `Seleccione una unidad válida para «${plan.name.trim()}».`, 400);
      }
    }
    if (rules.technology && !plan.technology?.trim()) {
      throw new AppError('INVALID_PLAN', `Indique la tecnología de «${plan.name.trim()}».`, 400);
    }
    if (rules.description && !plan.description?.trim()) {
      throw new AppError('INVALID_PLAN', `Indique las características de «${plan.name.trim()}».`, 400);
    }
    const rent = plan.recurringPrice?.trim().replace(',', '.') ?? '';
    if (!rent || !/^\d+(\.\d{1,2})?$/.test(rent)) {
      throw new AppError('INVALID_PLAN', `La renta de «${plan.name.trim()}» debe ser un monto mayor o igual a cero con hasta dos decimales.`, 400);
    }
    if (plan.installationPrice?.trim()) {
      const install = plan.installationPrice.trim().replace(',', '.');
      if (!/^\d+(\.\d{1,2})?$/.test(install)) {
        throw new AppError('INVALID_PLAN', `El precio de instalación de «${plan.name.trim()}» debe ser un monto mayor o igual a cero con hasta dos decimales.`, 400);
      }
    }
  }

  private async dependencyCount(service: { id: string; companyId: string; name: string; plans: Array<{ id: string; name: string }> }) {
    const planIds = service.plans.map((plan) => plan.id);
    const planNames = service.plans.map((plan) => plan.name);
    return this.prisma.customerService.count({
      where: {
        companyId: service.companyId,
        OR: [
          ...(planIds.length ? [{ planId: { in: planIds } }] : []),
          { name: { equals: service.name, mode: 'insensitive' } },
          ...(planNames.length ? [{ planName: { in: planNames } }, { serviceType: { in: planNames } }] : []),
        ],
      },
    });
  }

  private async load(actor: ActorContext, id: string, permission: string) {
    const row = await this.prisma.serviceType.findFirst({
      where: { id, deletedAt: null },
      include: { company: { select: { id: true, legalName: true } }, plans: { where: { deletedAt: null }, orderBy: { name: 'asc' } } },
    });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, permission, row.companyId)) {
      throw new AppError('NOT_FOUND', 'El servicio no existe.', 404);
    }
    return row;
  }

  private async assertUniqueName(companyId: string, name: string, exceptId?: string) {
    const found = await this.prisma.serviceType.findFirst({
      where: {
        companyId,
        deletedAt: null,
        name: { equals: name.trim(), mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    if (found) throw new AppError('DUPLICATE_SERVICE', 'Ya existe un servicio con ese nombre en la empresa.', 409);
  }

  private async nextCode(companyId: string, name: string) {
    const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'SERV';
    const prefix = `SRV-${slug}-`;
    const rows = await this.prisma.serviceType.findMany({ where: { companyId, code: { startsWith: prefix } }, select: { code: true } });
    const max = rows.reduce((highest, row) => {
      const match = new RegExp(`^SRV-${slug}-(\\d+)$`).exec(row.code);
      return match ? Math.max(highest, Number(match[1])) : highest;
    }, 0);
    return `${prefix}${String(max + 1).padStart(4, '0')}`;
  }

  private async nextPlanCode(tx: Prisma.TransactionClient, companyId: string, serviceId: string) {
    const prefix = `PLN-${serviceId.slice(0, 8).toUpperCase()}-`;
    const rows = await tx.servicePlan.findMany({ where: { companyId, code: { startsWith: prefix } }, select: { code: true } });
    const max = rows.reduce((highest, row) => {
      const match = new RegExp(`^${prefix}(\\d+)$`).exec(row.code);
      return match ? Math.max(highest, Number(match[1])) : highest;
    }, 0);
    return `${prefix}${String(max + 1).padStart(3, '0')}`;
  }

  private present(row: {
    id: string;
    companyId: string;
    code: string;
    name: string;
    category: string | null;
    description: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    company?: { id: string; legalName: string } | null;
    plans: Array<{
      id: string;
      code: string;
      name: string;
      segment: string | null;
      capacity: string | null;
      capacityUnit: string | null;
      technology: string | null;
      installationPrice: Prisma.Decimal | null;
      rentPrice: Prisma.Decimal | null;
      currency: string | null;
      billingPeriod: string | null;
      description: string | null;
      isActive: boolean;
    }>;
  }) {
    const segments = [...new Set(row.plans.map((plan) => plan.segment).filter((item): item is string => Boolean(item)))];
    const units = [...new Set(row.plans.map((plan) => plan.capacityUnit).filter((item): item is string => Boolean(item)))];
    return {
      id: row.id,
      companyId: row.companyId,
      companyName: row.company?.legalName ?? '',
      code: row.code,
      name: row.name,
      category: row.category || 'Otros',
      description: row.description,
      status: row.isActive ? 'ACTIVE' : 'INACTIVE',
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      planCount: row.plans.length,
      segments,
      characteristic: units.length > 0 ? units.join(' / ') : (row.plans.find((plan) => plan.technology)?.technology ?? null),
      plans: row.plans.map((plan) => ({
        id: plan.id,
        code: plan.code,
        name: plan.name,
        segment: plan.segment || 'BOTH',
        capacity: plan.capacity,
        capacityUnit: plan.capacityUnit,
        technology: plan.technology,
        installationPrice: plan.installationPrice == null ? '0.00' : plan.installationPrice.toFixed(2),
        recurringPrice: plan.rentPrice == null ? null : plan.rentPrice.toFixed(2),
        currency: plan.currency || 'PEN',
        billingPeriod: plan.billingPeriod || 'MONTHLY',
        description: plan.description,
        status: plan.isActive ? 'ACTIVE' : 'INACTIVE',
      })),
    };
  }

  private scope(actor: ActorContext) {
    if (isGeneralAdministrator(actor)) return {};
    return { companyId: { in: actor.memberships.map((membership) => membership.companyId) } };
  }

  private assert(actor: ActorContext, companyId: string, permission: string) {
    if (!canAccessCompany(actor, companyId) || !hasPermission(actor, permission, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a los registros de esta empresa.', 403);
    }
  }

  private async audit(meta: RequestMeta, actor: ActorContext, action: string, entityId: string | null, companyId: string | null, values: Prisma.InputJsonValue) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'services',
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

function clean(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function money(value?: string | null) {
  const trimmed = value?.trim().replace(',', '.');
  if (!trimmed) return null;
  return new Prisma.Decimal(trimmed);
}
