import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../../config/app-config.service';
import { PrismaService } from '../../../platform/database/prisma.service';
import { AppError } from '../../../shared/errors/app-error';
import { stockDeltas, type MovementDraft, type MovementType, type OperationalStatus } from '../../warehouse/inventory-rules';
import { hasPermission, isGeneralAdministrator, visibleCompanyIds, type ActorContext } from '../domain/authorization';
import { resolveExecutivePeriod, limaDayKey, type ExecutivePeriodKey } from './executive-period';

interface Query {
  period?: string;
  from?: string;
  to?: string;
  companyId?: string;
  customerType?: string;
  district?: string;
  serviceType?: string;
}

@Injectable()
export class ExecutiveDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async load(actor: ActorContext, query: Query) {
    let period;
    try {
      period = resolveExecutivePeriod(query);
    } catch {
      throw new AppError('INVALID_RANGE', 'La fecha inicial no puede ser posterior a la final.', 400);
    }
    const companies = await this.prisma.company.findMany({
      where: { isActive: true },
      select: { id: true, legalName: true },
      orderBy: { legalName: 'asc' },
    });
    const allowed = visibleCompanyIds(actor, companies.map((company) => company.id));
    if (query.companyId && !allowed.includes(query.companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a esa empresa.', 403);
    }
    const companyIds = query.companyId ? [query.companyId] : allowed;
    const customerType = query.customerType === 'DOMESTIC' || query.customerType === 'CORPORATE' ? query.customerType : undefined;
    const district = query.district?.trim() || undefined;
    const serviceType = query.serviceType?.trim() || undefined;
    const customerIds = this.scoped(actor, 'customers.view', companyIds);
    const supplierIds = this.scoped(actor, 'suppliers.view', companyIds);
    const serviceIds = this.scoped(actor, 'services.view', companyIds);
    const warehouseIds = this.scoped(actor, 'warehouse.view', companyIds);
    const canCustomers = customerIds.length > 0;
    const canSuppliers = supplierIds.length > 0;
    const canServices = serviceIds.length > 0;
    const canWarehouse = warehouseIds.length > 0;
    const customerWhere: Prisma.CustomerWhereInput = {
      deletedAt: null,
      companyId: { in: customerIds },
      ...(customerType ? { customerType } : {}),
      ...(district ? { district } : {}),
      ...(serviceType ? { services: { some: { serviceType } } } : {}),
    };
    const [customerBlock, supplierCount, serviceBlock, options, inventory] = await Promise.all([
      canCustomers ? this.customers(customerWhere, period.from, period.to) : Promise.resolve(null),
      canSuppliers ? this.prisma.supplier.count({ where: { deletedAt: null, companyId: { in: supplierIds } } }) : Promise.resolve(null),
      canServices ? this.services(serviceIds, canCustomers ? customerWhere : { deletedAt: null, companyId: { in: serviceIds } }, period.from, period.to) : Promise.resolve(null),
      this.options(customerIds, serviceIds),
      canWarehouse ? this.inventory(warehouseIds, period.from, period.to) : Promise.resolve(null),
    ]);
    const unavailable = { status: 'unavailable' as const };
    return {
      generatedAt: new Date().toISOString(),
      timezone: 'America/Lima',
      environment: this.config.values.nodeEnv,
      period: { key: period.key as ExecutivePeriodKey, from: period.from.toISOString(), to: period.to.toISOString(), label: period.label },
      filters: {
        companyId: query.companyId ?? null,
        customerType: customerType ?? null,
        district: district ?? null,
        serviceType: serviceType ?? null,
      },
      companies: companies.filter((company) => allowed.includes(company.id)),
      options,
      indicators: {
        customers: customerBlock ? { status: 'ok' as const, total: customerBlock.total, domestic: customerBlock.domestic, corporate: customerBlock.corporate } : this.hidden(canCustomers),
        domestic: customerBlock ? { status: 'ok' as const, value: customerBlock.domestic } : this.hidden(canCustomers),
        corporate: customerBlock ? { status: 'ok' as const, value: customerBlock.corporate } : this.hidden(canCustomers),
        activeCustomers: customerBlock ? { status: 'ok' as const, value: customerBlock.active } : this.hidden(canCustomers),
        inactiveCustomers: customerBlock ? { status: 'ok' as const, value: customerBlock.inactive } : this.hidden(canCustomers),
        suspendedCustomers: canCustomers ? unavailable : this.hidden(false),
        pendingInstallation: canCustomers ? unavailable : this.hidden(false),
        suppliers: supplierCount === null ? this.hidden(false) : { status: 'ok' as const, value: supplierCount },
        activeServices: serviceBlock ? { status: 'ok' as const, value: serviceBlock.active } : this.hidden(canServices),
        billing: unavailable,
        collections: unavailable,
        receivable: unavailable,
      },
      growth: customerBlock ? { status: 'ok' as const, points: customerBlock.growth } : this.hidden(canCustomers),
      portfolio: customerBlock
        ? { status: 'ok' as const, active: customerBlock.active, inactive: customerBlock.inactive, suspended: null, pending: null }
        : this.hidden(canCustomers),
      plans: serviceBlock ? { status: 'ok' as const, rows: serviceBlock.plans } : this.hidden(canServices),
      composition: customerBlock
        ? { status: 'ok' as const, domestic: customerBlock.domestic, corporate: customerBlock.corporate, total: customerBlock.total }
        : this.hidden(canCustomers),
      activity: unavailable,
      heatmap: unavailable,
      quality: unavailable,
      finance: unavailable,
      aging: unavailable,
      geo: customerBlock ? { status: 'ok' as const, located: customerBlock.located, missing: customerBlock.missing, points: customerBlock.points } : this.hidden(canCustomers),
      districts: customerBlock ? { status: 'ok' as const, rows: customerBlock.districts } : this.hidden(canCustomers),
      serviceTypes: serviceBlock ? { status: 'ok' as const, rows: serviceBlock.types, unit: 'servicios' as const } : this.hidden(canServices),
      churn: customerBlock ? { status: 'ok' as const, signups: customerBlock.signups, cancellations: null } : this.hidden(canCustomers),
      workOrders: unavailable,
      inventory: inventory ?? this.hidden(canWarehouse),
    };
  }

  private scoped(actor: ActorContext, permission: string, companyIds: string[]): string[] {
    if (isGeneralAdministrator(actor)) return hasPermission(actor, permission, null) ? companyIds : [];
    return companyIds.filter((companyId) => hasPermission(actor, permission, companyId));
  }

  private hidden(known: boolean) {
    return { status: known ? ('forbidden' as const) : ('forbidden' as const) };
  }

  private async customers(where: Prisma.CustomerWhereInput, from: Date, to: Date) {
    const [total, domestic, corporate, active, inactive, created, located, missing, districtRows, points] = await Promise.all([
      this.prisma.customer.count({ where }),
      this.prisma.customer.count({ where: { ...where, customerType: 'DOMESTIC' } }),
      this.prisma.customer.count({ where: { ...where, customerType: 'CORPORATE' } }),
      this.prisma.customer.count({ where: { ...where, isActive: true } }),
      this.prisma.customer.count({ where: { ...where, isActive: false } }),
      this.prisma.customer.findMany({ where: { ...where, createdAt: { gte: from, lt: to } }, select: { createdAt: true } }),
      this.prisma.customer.count({ where: { ...where, latitude: { not: null }, longitude: { not: null } } }),
      this.prisma.customer.count({ where: { ...where, OR: [{ latitude: null }, { longitude: null }] } }),
      this.prisma.customer.groupBy({ by: ['district'], where, _count: { _all: true } }),
      this.prisma.customer.findMany({
        where: { ...where, latitude: { not: null }, longitude: { not: null } },
        select: { latitude: true, longitude: true, customerType: true, district: true },
        take: 300,
      }),
    ]);
    const growthMap = new Map<string, number>();
    for (const row of created) {
      const key = limaDayKey(row.createdAt);
      growthMap.set(key, (growthMap.get(key) ?? 0) + 1);
    }
    return {
      total,
      domestic,
      corporate,
      active,
      inactive,
      signups: created.length,
      located,
      missing,
      growth: [...growthMap.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([day, count]) => ({ day, signups: count })),
      districts: districtRows
        .map((row) => ({ district: row.district?.trim() || 'Sin distrito registrado', count: row._count._all }))
        .sort((left, right) => right.count - left.count),
      points: points.map((point) => ({
        latitude: Number(point.latitude),
        longitude: Number(point.longitude),
        customerType: point.customerType,
        district: point.district,
      })),
    };
  }

  private async services(companyIds: string[], customerWhere: Prisma.CustomerWhereInput, from: Date, to: Date) {
    const where: Prisma.CustomerServiceWhereInput = {
      companyId: { in: companyIds },
      deactivatedOn: null,
      customer: customerWhere,
    };
    const rows = await this.prisma.customerService.findMany({
      where,
      select: { planName: true, currency: true, rentPrice: true, serviceType: true },
    });
    void from;
    void to;
    const plans = new Map<string, { plan: string; currency: string; count: number; cents: number; priced: boolean }>();
    const types = new Map<string, number>();
    for (const row of rows) {
      const plan = row.planName?.trim() || 'Sin plan registrado';
      const currency = row.currency ?? 'PEN';
      const key = `${plan}|${currency}`;
      const found = plans.get(key) ?? { plan, currency, count: 0, cents: 0, priced: false };
      found.count += 1;
      if (row.rentPrice != null) {
        found.cents += Math.round(Number(row.rentPrice) * 100);
        found.priced = true;
      }
      plans.set(key, found);
      const type = row.serviceType?.trim() || 'Sin tipo registrado';
      types.set(type, (types.get(type) ?? 0) + 1);
    }
    return {
      active: rows.length,
      plans: [...plans.values()]
        .map((row) => ({ plan: row.plan, currency: row.currency, count: row.count, amount: row.priced ? (row.cents / 100).toFixed(2) : null }))
        .sort((left, right) => Number(right.amount ?? 0) - Number(left.amount ?? 0)),
      types: [...types.entries()].map(([type, count]) => ({ type, count })).sort((left, right) => right.count - left.count),
    };
  }

  private async options(customerIds: string[], serviceIds: string[]) {
    const [districts, types] = await Promise.all([
      customerIds.length > 0
        ? this.prisma.customer.findMany({
            where: { deletedAt: null, companyId: { in: customerIds }, district: { not: null } },
            select: { district: true },
            distinct: ['district'],
            orderBy: { district: 'asc' },
          })
        : Promise.resolve([]),
      serviceIds.length > 0
        ? this.prisma.customerService.findMany({
            where: { companyId: { in: serviceIds }, serviceType: { not: null } },
            select: { serviceType: true },
            distinct: ['serviceType'],
            orderBy: { serviceType: 'asc' },
          })
        : Promise.resolve([]),
    ]);
    return {
      districts: districts.map((row) => row.district).filter((value): value is string => Boolean(value?.trim())),
      serviceTypes: types.map((row) => row.serviceType).filter((value): value is string => Boolean(value?.trim())),
    };
  }

  private async inventory(companyIds: string[], from: Date, to: Date) {
    const [products, movements, confirmed] = await Promise.all([
      this.prisma.product.count({ where: { deletedAt: null, companyId: { in: companyIds } } }),
      this.prisma.inventoryMovement.findMany({
        where: { companyId: { in: companyIds }, status: 'CONFIRMED' },
        select: {
          productId: true,
          movementType: true,
          quantity: true,
          operationalStatus: true,
          warehouseOriginId: true,
          warehouseDestinationId: true,
          adjustmentSign: true,
          createdAt: true,
          product: { select: { code: true, name: true, minimumStock: true, isActive: true } },
          origin: { select: { name: true } },
          destination: { select: { name: true } },
        },
      }),
      this.prisma.inventoryMovement.count({ where: { companyId: { in: companyIds }, status: 'CONFIRMED', createdAt: { gte: from, lt: to } } }),
    ]);
    const balances = new Map<string, { code: string; name: string; warehouse: string; status: string; cents: number; minimum: number }>();
    let entries = 0;
    let exits = 0;
    for (const movement of movements) {
      if (movement.createdAt >= from && movement.createdAt < to) {
        if (movement.movementType === 'ENTRY' || movement.movementType === 'RETURN') entries += 1;
        if (movement.movementType === 'EXIT' || movement.movementType === 'WRITE_OFF') exits += 1;
      }
      const draft: MovementDraft = {
        movementType: movement.movementType as MovementType,
        status: 'CONFIRMED',
        quantity: movement.quantity.toFixed(2),
        operationalStatus: movement.operationalStatus as OperationalStatus,
        originId: movement.warehouseOriginId,
        destinationId: movement.warehouseDestinationId,
        adjustmentSign: movement.adjustmentSign === 1 || movement.adjustmentSign === -1 ? movement.adjustmentSign : null,
      };
      for (const delta of stockDeltas(draft)) {
        const warehouse = delta.warehouseId === movement.warehouseOriginId ? movement.origin?.name ?? 'Almacén' : movement.destination?.name ?? 'Almacén';
        const key = `${movement.productId}:${delta.warehouseId}:${delta.operationalStatus}`;
        const found = balances.get(key);
        if (found) found.cents += delta.deltaCents;
        else balances.set(key, {
          code: movement.product.code,
          name: movement.product.name,
          warehouse,
          status: delta.operationalStatus,
          cents: delta.deltaCents,
          minimum: Math.round(Number(movement.product.minimumStock) * 100),
        });
      }
    }
    const available = new Map<string, { code: string; name: string; warehouse: string; cents: number; minimum: number }>();
    for (const row of balances.values()) {
      if (row.status === 'DAMAGED') continue;
      const key = `${row.code}:${row.warehouse}`;
      const found = available.get(key);
      if (found) found.cents += row.cents;
      else available.set(key, { code: row.code, name: row.name, warehouse: row.warehouse, cents: row.cents, minimum: row.minimum });
    }
    const low = [...available.values()]
      .filter((row) => row.minimum > 0 && row.cents < row.minimum)
      .map((row) => ({
        code: row.code,
        name: row.name,
        warehouse: row.warehouse,
        stock: (row.cents / 100).toFixed(2),
        minimum: (row.minimum / 100).toFixed(2),
      }));
    const outOfStock = [...available.values()].filter((row) => row.cents <= 0).length;
    return {
      status: 'ok' as const,
      products,
      low,
      outOfStock,
      entries,
      exits,
      movements: confirmed,
    };
  }
}
