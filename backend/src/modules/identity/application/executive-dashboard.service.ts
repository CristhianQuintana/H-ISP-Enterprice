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
    const billingIds = this.scopedAny(actor, ['billing.view', 'dashboard.view'], companyIds);
    const collectionIds = this.scopedAny(actor, ['collections.view', 'dashboard.view'], companyIds);
    const workOrderIds = this.scopedAny(actor, ['work_orders.view', 'dashboard.view'], companyIds);
    const canCustomers = customerIds.length > 0;
    const canSuppliers = supplierIds.length > 0;
    const canServices = serviceIds.length > 0;
    const canWarehouse = warehouseIds.length > 0;
    const canBilling = billingIds.length > 0;
    const canCollections = collectionIds.length > 0;
    const canWorkOrders = workOrderIds.length > 0;
    const customerWhere: Prisma.CustomerWhereInput = {
      deletedAt: null,
      companyId: { in: customerIds },
      ...(customerType ? { customerType } : {}),
      ...(district ? { district } : {}),
      ...(serviceType ? { services: { some: { serviceType } } } : {}),
    };
    const [customerBlock, supplierCount, serviceBlock, options, inventory, finance, operations] = await Promise.all([
      canCustomers ? this.customers(customerWhere, period.from, period.to) : Promise.resolve(null),
      canSuppliers ? this.prisma.supplier.count({ where: { deletedAt: null, companyId: { in: supplierIds } } }) : Promise.resolve(null),
      canServices ? this.services(serviceIds, canCustomers ? customerWhere : { deletedAt: null, companyId: { in: serviceIds } }, period.from, period.to) : Promise.resolve(null),
      this.options(customerIds, serviceIds),
      canWarehouse ? this.inventory(warehouseIds, period.from, period.to) : Promise.resolve(null),
      canBilling || canCollections ? this.finance(billingIds, collectionIds, canCustomers ? customerWhere : undefined, period.from, period.to) : Promise.resolve(null),
      canWorkOrders ? this.operations(workOrderIds, canCustomers ? customerWhere : undefined, period.from, period.to) : Promise.resolve(null),
    ]);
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
        suspendedCustomers: customerBlock ? { status: 'ok' as const, value: customerBlock.suspended } : this.hidden(canCustomers),
        pendingInstallation: customerBlock ? { status: 'ok' as const, value: customerBlock.pendingInstallation } : this.hidden(canCustomers),
        suppliers: supplierCount === null ? this.hidden(false) : { status: 'ok' as const, value: supplierCount },
        activeServices: serviceBlock ? { status: 'ok' as const, value: serviceBlock.active } : this.hidden(canServices),
        billing: finance ? { status: 'ok' as const, value: finance.billedCount, amount: finance.billedAmount, currency: 'PEN' } : this.hidden(canBilling),
        collections: finance ? { status: 'ok' as const, value: finance.collectedCount, amount: finance.collectedAmount, currency: 'PEN' } : this.hidden(canCollections),
        receivable: finance ? { status: 'ok' as const, value: finance.receivableCount, amount: finance.receivableAmount, currency: 'PEN' } : this.hidden(canCollections),
      },
      growth: customerBlock ? { status: 'ok' as const, points: customerBlock.growth } : this.hidden(canCustomers),
      portfolio: customerBlock
        ? { status: 'ok' as const, active: customerBlock.active, inactive: customerBlock.inactive, suspended: customerBlock.suspended, pending: customerBlock.pendingInstallation }
        : this.hidden(canCustomers),
      plans: serviceBlock ? { status: 'ok' as const, rows: serviceBlock.plans } : this.hidden(canServices),
      composition: customerBlock
        ? { status: 'ok' as const, domestic: customerBlock.domestic, corporate: customerBlock.corporate, total: customerBlock.total }
        : this.hidden(canCustomers),
      activity: operations ? { status: 'ok' as const, pending: operations.pending, assigned: operations.assigned, running: operations.running } : this.hidden(canWorkOrders),
      heatmap: operations ? { status: 'ok' as const, cells: operations.heatmap } : this.hidden(canWorkOrders),
      quality: operations ? { status: 'ok' as const, incidents: operations.incidents, completed: operations.completedIncidents, open: operations.openIncidents } : this.hidden(canWorkOrders),
      finance: finance ? { status: 'ok' as const, billed: finance.billedAmount, collected: finance.collectedAmount, balance: finance.receivableAmount } : this.hidden(canBilling || canCollections),
      aging: finance ? { status: 'ok' as const, rows: finance.aging } : this.hidden(canCollections),
      geo: customerBlock ? { status: 'ok' as const, located: customerBlock.located, missing: customerBlock.missing, points: customerBlock.points } : this.hidden(canCustomers),
      districts: customerBlock ? { status: 'ok' as const, rows: customerBlock.districts } : this.hidden(canCustomers),
      serviceTypes: serviceBlock ? { status: 'ok' as const, rows: serviceBlock.types, unit: 'servicios' as const } : this.hidden(canServices),
      churn: customerBlock ? { status: 'ok' as const, signups: customerBlock.signups, cancellations: customerBlock.cancellations } : this.hidden(canCustomers),
      workOrders: operations ? { status: 'ok' as const, pending: operations.orderPending, assigned: operations.orderAssigned, running: operations.orderRunning } : this.hidden(canWorkOrders),
      inventory: inventory ?? this.hidden(canWarehouse),
    };
  }

  private scoped(actor: ActorContext, permission: string, companyIds: string[]): string[] {
    if (isGeneralAdministrator(actor)) return hasPermission(actor, permission, null) ? companyIds : [];
    return companyIds.filter((companyId) => hasPermission(actor, permission, companyId));
  }

  private scopedAny(actor: ActorContext, permissions: string[], companyIds: string[]): string[] {
    if (isGeneralAdministrator(actor)) return permissions.some((permission) => hasPermission(actor, permission, null)) ? companyIds : [];
    return companyIds.filter((companyId) => permissions.some((permission) => hasPermission(actor, permission, companyId)));
  }

  private hidden(known: boolean) {
    return { status: known ? ('forbidden' as const) : ('forbidden' as const) };
  }

  private async customers(where: Prisma.CustomerWhereInput, from: Date, to: Date) {
    const [total, domestic, corporate, active, suspended, inactive, created, cancelled, pendingInstallation, located, missing, districtRows, points] = await Promise.all([
      this.prisma.customer.count({ where }),
      this.prisma.customer.count({ where: { ...where, customerType: 'DOMESTIC' } }),
      this.prisma.customer.count({ where: { ...where, customerType: 'CORPORATE' } }),
      this.prisma.customer.count({ where: { ...where, commercialStatus: 'ACTIVE' } }),
      this.prisma.customer.count({ where: { ...where, commercialStatus: 'SUSPENDED' } }),
      this.prisma.customer.count({ where: { ...where, commercialStatus: 'INACTIVE' } }),
      this.prisma.customer.findMany({ where: { ...where, createdAt: { gte: from, lt: to } }, select: { createdAt: true } }),
      this.prisma.customerStatusChange.count({
        where: { toStatus: 'INACTIVE', createdAt: { gte: from, lt: to }, customer: where },
      }),
      this.prisma.customer.count({
        where: { ...where, services: { some: { deactivatedOn: null, activatedOn: null } } },
      }),
      this.prisma.customer.count({ where: { ...where, latitude: { not: null }, longitude: { not: null } } }),
      this.prisma.customer.count({ where: { ...where, OR: [{ latitude: null }, { longitude: null }] } }),
      this.prisma.customer.groupBy({ by: ['district'], where, _count: { _all: true } }),
      this.prisma.customer.findMany({
        where: { ...where, latitude: { not: null }, longitude: { not: null } },
        select: { id: true, code: true, displayName: true, latitude: true, longitude: true, customerType: true, district: true, commercialStatus: true, installationAddress: true },
        take: 500,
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
      suspended,
      inactive,
      pendingInstallation,
      signups: created.length,
      cancellations: cancelled,
      located,
      missing,
      growth: [...growthMap.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([day, count]) => ({ day, signups: count })),
      districts: districtRows
        .map((row) => ({ district: row.district?.trim() || 'Sin distrito registrado', count: row._count._all }))
        .sort((left, right) => right.count - left.count),
      points: points.map((point) => ({
        id: point.id,
        code: point.code,
        name: point.displayName,
        latitude: Number(point.latitude),
        longitude: Number(point.longitude),
        customerType: point.customerType,
        district: point.district,
        status: point.commercialStatus,
        address: point.installationAddress,
      })),
    };
  }

  private async finance(
    billingIds: string[],
    collectionIds: string[],
    customerWhere: Prisma.CustomerWhereInput | undefined,
    from: Date,
    to: Date,
  ) {
    const customerFilter = customerWhere ? { customer: customerWhere } : {};
    const dates = dateBounds(from, to);
    const [billed, collected, receivable] = await Promise.all([
      billingIds.length
        ? this.prisma.billingDocument.findMany({
            where: {
              companyId: { in: billingIds },
              status: { in: ['COMPLETE', 'PENDING_ATTACHMENT', 'ISSUED'] },
              ...customerFilter,
              OR: [
                { issuedOn: { gte: dates.fromDate, lt: dates.toExclusive } },
                { issuedOn: null, createdAt: { gte: from, lt: to } },
              ],
            },
            select: { totalPen: true, total: true, currency: true },
          })
        : Promise.resolve([]),
      collectionIds.length
        ? this.prisma.collectionPayment.findMany({
            where: {
              companyId: { in: collectionIds },
              status: 'CONFIRMED',
              paidOn: { gte: dates.fromDate, lt: dates.toExclusive },
              ...(customerWhere ? { customer: customerWhere } : {}),
            },
            select: { amount: true },
          })
        : Promise.resolve([]),
      collectionIds.length
        ? this.prisma.collectionObligation.findMany({
            where: {
              companyId: { in: collectionIds },
              status: { in: ['PENDING', 'PARTIAL'] },
              balanceAmount: { gt: 0 },
              ...customerFilter,
            },
            select: { balanceAmount: true, dueOn: true },
          })
        : Promise.resolve([]),
    ]);
    const billedAmount = billed.reduce((sum, row) => sum + Number(row.totalPen ?? (row.currency === 'PEN' ? row.total : 0)), 0);
    const collectedAmount = collected.reduce((sum, row) => sum + Number(row.amount), 0);
    const receivableAmount = receivable.reduce((sum, row) => sum + Number(row.balanceAmount), 0);
    const todayKey = limaDayKey(new Date());
    const aging = [
      { label: 'Por vencer', amount: 0 },
      { label: '1–30 días', amount: 0 },
      { label: '31–60 días', amount: 0 },
      { label: '61–90 días', amount: 0 },
      { label: 'Más de 90 días', amount: 0 },
    ];
    for (const row of receivable) {
      const amount = Number(row.balanceAmount);
      const dueKey = row.dueOn ? limaDayKey(row.dueOn) : todayKey;
      if (!row.dueOn || dueKey >= todayKey) aging[0]!.amount += amount;
      else {
        const days = Math.round((Date.parse(`${todayKey}T00:00:00.000Z`) - Date.parse(`${dueKey}T00:00:00.000Z`)) / 86_400_000);
        if (days <= 30) aging[1]!.amount += amount;
        else if (days <= 60) aging[2]!.amount += amount;
        else if (days <= 90) aging[3]!.amount += amount;
        else aging[4]!.amount += amount;
      }
    }
    return {
      billedCount: billed.length,
      billedAmount: billedAmount.toFixed(2),
      collectedCount: collected.length,
      collectedAmount: collectedAmount.toFixed(2),
      receivableCount: receivable.length,
      receivableAmount: receivableAmount.toFixed(2),
      aging: aging.map((row) => ({ label: row.label, amount: row.amount.toFixed(2) })),
    };
  }

  private async operations(companyIds: string[], customerWhere: Prisma.CustomerWhereInput | undefined, from: Date, to: Date) {
    const taskWhere: Prisma.WorkTaskWhereInput = {
      deletedAt: null,
      companyId: { in: companyIds },
      ...(customerWhere ? { customer: customerWhere } : {}),
    };
    const orderWhere: Prisma.WorkOrderWhereInput = {
      companyId: { in: companyIds },
      ...(customerWhere ? { customer: customerWhere } : {}),
    };
    const [pending, assigned, running, orderPending, orderAssigned, orderRunning, incidents, heatmapRows] = await Promise.all([
      this.prisma.workTask.count({ where: { ...taskWhere, status: { in: ['PENDING'] } } }),
      this.prisma.workTask.count({ where: { ...taskWhere, status: { in: ['ASSIGNED'] } } }),
      this.prisma.workTask.count({ where: { ...taskWhere, status: { in: ['IN_PROGRESS'] } } }),
      this.prisma.workOrder.count({ where: { ...orderWhere, status: { in: ['PLANNED', 'PENDING'] } } }),
      this.prisma.workOrder.count({ where: { ...orderWhere, status: { in: ['ASSIGNED', 'SCHEDULED'] } } }),
      this.prisma.workOrder.count({ where: { ...orderWhere, status: { in: ['IN_PROGRESS', 'RUNNING', 'EXECUTING'] } } }),
      this.prisma.workTask.findMany({
        where: { ...taskWhere, taskType: 'INCIDENT', createdAt: { gte: from, lt: to } },
        select: { status: true },
      }),
      this.prisma.workTask.findMany({
        where: {
          ...taskWhere,
          OR: [
            { scheduledAt: { gte: from, lt: to } },
            { scheduledAt: null, createdAt: { gte: from, lt: to } },
          ],
        },
        select: { scheduledAt: true, createdAt: true },
      }),
    ]);
    const heatmap = Array.from({ length: 7 }, (_, weekday) => Array.from({ length: 8 }, (_, band) => ({ weekday, band, count: 0 })));
    for (const row of heatmapRows) {
      const stamp = row.scheduledAt ?? row.createdAt;
      const weekday = limaWeekday(stamp);
      const hour = limaHour(stamp);
      if (weekday < 0 || !Number.isFinite(hour)) continue;
      const band = Math.min(7, Math.floor(hour / 3));
      const cell = heatmap[weekday]?.[band];
      if (cell) cell.count += 1;
    }
    const completedIncidents = incidents.filter((row) => row.status === 'COMPLETED' || row.status === 'DONE').length;
    return {
      pending,
      assigned,
      running,
      orderPending,
      orderAssigned,
      orderRunning,
      incidents: incidents.length,
      completedIncidents,
      openIncidents: incidents.length - completedIncidents,
      heatmap: heatmap.flat(),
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

function dateBounds(from: Date, to: Date) {
  const fromDate = utcDate(limaDayKey(from));
  const lastInclusive = utcDate(limaDayKey(new Date(to.getTime() - 1)));
  return { fromDate, toExclusive: new Date(lastInclusive.getTime() + 86_400_000) };
}

function utcDate(day: string) {
  return new Date(`${day}T00:00:00.000Z`);
}

function limaWeekday(value: Date) {
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', weekday: 'short' }).format(value);
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(weekday);
}

function limaHour(value: Date) {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', hour: 'numeric', hourCycle: 'h23' }).format(value));
}
