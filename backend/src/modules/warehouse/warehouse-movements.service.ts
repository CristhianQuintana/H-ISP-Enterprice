import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import { assertMobileAppIfNeeded } from '../identity/domain/mobile-app-authorization';
import { projectStock, quantityCents, stockDeltas, type OperationalStatus, type StockBalance } from './inventory-rules';
import type { MovementOutDto, MovementReturnDto } from './warehouse-movements.dto';

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

const EXIT_REASONS = {
  ASSIGNMENT: 'Asignación a técnico',
  OPERATIONAL: 'Uso operativo',
  INSTALLATION: 'Instalación',
  LOAN: 'Préstamo',
  CONSUMPTION: 'Consumo',
  TRANSFER: 'Traslado',
  WRITE_OFF: 'Baja / merma',
} as const;

const RETURN_OPTIONAL = new Set(['CONSUMPTION', 'WRITE_OFF']);
const CONDITIONS = ['OPERATIVE', 'OBSERVATIONS', 'DAMAGED'] as const;

const documentInclude = {
  warehouse: { select: { id: true, name: true, code: true } },
  registeredBy: { select: { id: true, firstName: true, lastName: true } },
  confirmedBy: { select: { id: true, firstName: true, lastName: true } },
  voidedBy: { select: { id: true, firstName: true, lastName: true } },
  sourceMovement: { select: { id: true, code: true } },
  items: { orderBy: { createdAt: 'asc' as const } },
  responsibles: {
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          documentNumber: true,
          jobTitle: true,
          department: true,
          area: { select: { name: true } },
        },
      },
    },
  },
} satisfies Prisma.WarehouseMovementInclude;

@Injectable()
export class WarehouseMovementsService {
  constructor(private readonly prisma: PrismaService) {}

  async indicators(actor: ActorContext, query: { companyId?: string; warehouseId?: string }) {
    if (query.companyId) await this.assertView(actor, query.companyId);
    const where = this.documentScope(actor, query);
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const [period, delivered, pending, mobile] = await Promise.all([
      this.prisma.warehouseMovement.count({ where: { ...where, movementAt: { gte: monthStart }, status: { not: 'VOIDED' } } }),
      this.prisma.warehouseMovementItem.aggregate({
        where: { movement: { ...where, movementType: 'OUT', status: 'CONFIRMED' } },
        _sum: { quantity: true },
      }),
      this.prisma.warehouseMovement.count({ where: { ...where, movementType: 'OUT', status: 'CONFIRMED', returnStatus: { in: ['PENDING', 'PARTIAL'] } } }),
      this.prisma.warehouseMovement.count({ where: { ...where, origin: 'MOBILE', status: { not: 'VOIDED' } } }),
    ]);
    return {
      periodMovements: period,
      deliveredQuantity: delivered._sum.quantity?.toFixed(2) ?? '0.00',
      pendingReturns: pending,
      mobileMovements: mobile,
    };
  }

  async list(actor: ActorContext, query: Record<string, string | undefined>) {
    if (query.companyId) await this.assertView(actor, query.companyId);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(5, Number(query.pageSize) || 10));
    const where = this.listWhere(actor, query);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.warehouseMovement.count({ where }),
      this.prisma.warehouseMovement.findMany({
        where,
        include: documentInclude,
        orderBy: [{ movementAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { total, page, pageSize, items: rows.map((row) => this.presentList(row)) };
  }

  async get(actor: ActorContext, id: string) {
    const row = await this.documentOrThrow(actor, id, 'warehouse.movements.records.view');
    const history = await this.prisma.auditLog.findMany({
      where: { entityType: 'warehouse', entityId: id },
      orderBy: { createdAt: 'asc' },
      take: 40,
      select: { id: true, action: true, createdAt: true, userId: true },
    });
    const userIds = [...new Set(history.map((item) => item.userId).filter((value): value is string => Boolean(value)))];
    const users = userIds.length
      ? await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, firstName: true, lastName: true } })
      : [];
    const names = new Map(users.map((user) => [user.id, personName(user)]));
    return {
      ...this.presentDetail(row),
      history: history.map((item) => ({
        id: item.id,
        action: item.action,
        createdAt: item.createdAt.toISOString(),
        userName: item.userId ? names.get(item.userId) ?? null : null,
      })),
    };
  }

  async registrars(actor: ActorContext, query: { companyId?: string }) {
    if (query.companyId) await this.assertView(actor, query.companyId);
    const rows = await this.prisma.warehouseMovement.findMany({
      where: this.documentScope(actor, query),
      distinct: ['registeredByUserId'],
      select: { registeredBy: { select: { id: true, firstName: true, lastName: true } } },
      take: 80,
    });
    return rows.map((row) => ({ id: row.registeredBy.id, name: personName(row.registeredBy) }));
  }

  async searchStaff(actor: ActorContext, query: { companyId?: string; q?: string }) {
    if (query.companyId) await this.assertView(actor, query.companyId);
    const text = query.q?.trim();
    const rows = await this.prisma.employee.findMany({
      where: {
        ...this.companyScope(actor, query.companyId),
        deletedAt: null,
        employmentStatus: { in: ['ACTIVE', 'ON_LEAVE'] },
        ...(text
          ? {
              OR: [
                { firstName: { contains: text, mode: 'insensitive' } },
                { lastName: { contains: text, mode: 'insensitive' } },
                { documentNumber: { contains: text, mode: 'insensitive' } },
                { jobTitle: { contains: text, mode: 'insensitive' } },
                { department: { contains: text, mode: 'insensitive' } },
                { area: { name: { contains: text, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      take: text ? 12 : 80,
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        documentNumber: true,
        jobTitle: true,
        department: true,
        area: { select: { name: true } },
      },
    });
    return rows.map((row) => this.presentPerson(row));
  }

  async searchProducts(actor: ActorContext, query: { companyId?: string; warehouseId?: string; q?: string }) {
    if (!query.warehouseId) throw new AppError('INVALID_WAREHOUSE', 'Seleccione el almacén de origen.', 400);
    const warehouse = await this.prisma.warehouse.findFirst({ where: { id: query.warehouseId, isActive: true } });
    if (!warehouse || !canAccessCompany(actor, warehouse.companyId) || !this.canView(actor, warehouse.companyId)) {
      throw new AppError('NOT_FOUND', 'El almacén no está disponible.', 404);
    }
    await assertMobileAppIfNeeded(this.prisma, actor, warehouse.companyId, ['warehouse.view', 'warehouse.manage']);
    if (query.companyId && query.companyId !== warehouse.companyId) {
      throw new AppError('COMPANY_MISMATCH', 'El almacén pertenece a otra empresa.', 409);
    }
    const text = query.q?.trim();
    const products = await this.prisma.product.findMany({
      where: {
        companyId: warehouse.companyId,
        deletedAt: null,
        isActive: true,
        ...(text
          ? {
              OR: [
                { name: { contains: text, mode: 'insensitive' } },
                { code: { contains: text, mode: 'insensitive' } },
                { model: { contains: text, mode: 'insensitive' } },
                { barcode: { contains: text, mode: 'insensitive' } },
                { brand: { name: { contains: text, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      take: 20,
      include: { brand: { select: { name: true } }, unit: { select: { symbol: true } } },
      orderBy: { name: 'asc' },
    });
    const serialHits = text
      ? await this.prisma.warehouseMovementItem.findMany({
          where: {
            warehouseId: warehouse.id,
            OR: [
              { serialNumber: { contains: text, mode: 'insensitive' } },
              { qrCode: { contains: text, mode: 'insensitive' } },
            ],
          },
          take: 12,
          include: { product: { include: { brand: { select: { name: true } }, unit: { select: { symbol: true } } } } },
        })
      : [];
    const stock = await this.availableByProduct(warehouse.companyId, warehouse.id, products.map((item) => item.id));
    const items = products.map((product) => ({
      productId: product.id,
      name: product.name,
      sku: product.code,
      brand: product.brand?.name ?? null,
      model: product.model,
      serialNumber: product.requiresSerial ? product.barcode : null,
      qrCode: product.barcode,
      requiresSerial: product.requiresSerial,
      unit: product.unit.symbol,
      stock: ((stock.get(product.id) ?? 0) / 100).toFixed(2),
    }));
    for (const hit of serialHits) {
      if (items.some((item) => item.productId === hit.productId && item.serialNumber === hit.serialNumber)) continue;
      items.push({
        productId: hit.productId,
        name: hit.product.name,
        sku: hit.product.code,
        brand: hit.product.brand?.name ?? null,
        model: hit.product.model,
        serialNumber: hit.serialNumber,
        qrCode: hit.qrCode,
        requiresSerial: hit.product.requiresSerial,
        unit: hit.product.unit.symbol,
        stock: ((stock.get(hit.productId) ?? (await this.availableByProduct(warehouse.companyId, warehouse.id, [hit.productId])).get(hit.productId) ?? 0) / 100).toFixed(2),
      });
    }
    return items.filter((item) => Number(item.stock) > 0 || Boolean(text));
  }

  async pendingReturns(actor: ActorContext, query: Record<string, string | undefined>) {
    if (query.companyId) await this.assertView(actor, query.companyId);
    const text = query.q?.trim();
    const rows = await this.prisma.warehouseMovement.findMany({
      where: {
        ...this.documentScope(actor, query),
        movementType: 'OUT',
        status: 'CONFIRMED',
        requiresReturn: true,
        returnStatus: { in: ['PENDING', 'PARTIAL'] },
        ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
        ...(text
          ? {
              OR: [
                { code: { contains: text, mode: 'insensitive' } },
                { items: { some: { productNameSnapshot: { contains: text, mode: 'insensitive' } } } },
                { items: { some: { skuSnapshot: { contains: text, mode: 'insensitive' } } } },
                { items: { some: { serialNumber: { contains: text, mode: 'insensitive' } } } },
                { items: { some: { qrCode: { contains: text, mode: 'insensitive' } } } },
                { responsibles: { some: { employee: { OR: [{ firstName: { contains: text, mode: 'insensitive' } }, { lastName: { contains: text, mode: 'insensitive' } }] } } } },
              ],
            }
          : {}),
      },
      include: documentInclude,
      orderBy: { movementAt: 'desc' },
      take: 20,
    });
    return rows.map((row) => this.presentList(row));
  }

  async returnableItems(actor: ActorContext, id: string) {
    const row = await this.documentOrThrow(actor, id, 'warehouse.movements.records.view');
    if (row.movementType !== 'OUT' || row.status !== 'CONFIRMED') {
      throw new AppError('INVALID_MOVEMENT', 'La salida original no está disponible para devolución.', 409);
    }
    const balances = await this.returnBalances(row.id);
    const stock = await this.availableByProduct(row.companyId, row.warehouseId, row.items.map((item) => item.productId));
    return {
      movement: this.presentDetail(row),
      items: row.items.map((item) => {
        const returned = balances.get(item.id) ?? 0;
        const original = quantityCents(item.quantity.toFixed(2)) ?? 0;
        return {
          id: item.id,
          productId: item.productId,
          name: item.productNameSnapshot,
          brand: item.brandSnapshot,
          model: item.modelSnapshot,
          sku: item.skuSnapshot,
          serialNumber: item.serialNumber,
          qrCode: item.qrCode,
          quantityOut: item.quantity.toFixed(2),
          pendingQuantity: ((original - returned) / 100).toFixed(2),
          stock: ((stock.get(item.productId) ?? 0) / 100).toFixed(2),
          unit: item.unitSymbol,
        };
      }),
    };
  }

  async createOut(actor: ActorContext, input: MovementOutDto, meta: RequestMeta, confirmNow: boolean) {
    await this.assertManage(actor, input.companyId, input.origin === 'MOBILE' ? 'mobile.inventory.exit' : 'warehouse.movements.manage');
    if (input.idempotencyKey) {
      const existing = await this.prisma.warehouseMovement.findFirst({ where: { companyId: input.companyId, idempotencyKey: input.idempotencyKey } });
      if (existing) return this.get(actor, existing.id);
    }
    await this.assertWarehouse(input.companyId, input.warehouseId);
    const requiresReturn = input.requiresReturn ?? !RETURN_OPTIONAL.has(input.reason);
    const responsibleIds = input.responsibleIds ?? [];
    if (requiresReturn && responsibleIds.length === 0) {
      throw new AppError('INVALID_MOVEMENT', 'Indique al menos un responsable para esta salida.', 400);
    }
    const people = await this.requirePeople(input.companyId, responsibleIds);
    const prepared = await this.prepareOutItems(input);
    const canAdjustDate = hasPermission(actor, 'warehouse.movements.manage', input.companyId) || isGeneralAdministrator(actor);
    const movementAt = (canAdjustDate ? parseDate(input.movementAt) : null) ?? new Date();
    const origin = input.origin === 'MOBILE' ? 'MOBILE' : 'WEB';
    const shouldConfirm = confirmNow && origin !== 'MOBILE';
    const created = await this.prisma.$transaction(async (tx) => {
      const code = await this.nextCode(tx, input.companyId, 'OUT');
      const document = await tx.warehouseMovement.create({
        data: {
          companyId: input.companyId,
          code,
          movementType: 'OUT',
          movementAt,
          warehouseId: input.warehouseId,
          origin,
          reason: input.reason,
          destination: clean(input.destination),
          destinationDetail: clean(input.destinationDetail),
          reference: clean(input.reference),
          notes: clean(input.notes),
          requiresReturn,
          expectedReturnAt: input.expectedReturnAt ? new Date(`${input.expectedReturnAt}T00:00:00.000Z`) : null,
          returnStatus: requiresReturn ? 'PENDING' : 'NONE',
          status: 'DRAFT',
          registeredByUserId: actor.userId,
          idempotencyKey: clean(input.idempotencyKey),
          items: {
            create: prepared.map((item) => ({
              productId: item.productId,
              warehouseId: input.warehouseId,
              skuSnapshot: item.sku,
              productNameSnapshot: item.name,
              brandSnapshot: item.brand,
              modelSnapshot: item.model,
              serialNumber: item.serialNumber,
              qrCode: item.qrCode,
              quantity: new Prisma.Decimal(item.quantity),
              unitSymbol: item.unit,
              condition: 'OPERATIVE',
            })),
          },
          responsibles: { create: people.map((person) => ({ employeeId: person.id })) },
        },
        include: documentInclude,
      });
      if (shouldConfirm) await this.applyOut(tx, document, actor.userId);
      return { id: document.id, code: document.code };
    });
    await this.audit(meta, actor, shouldConfirm ? 'warehouse.movement_confirmed' : 'warehouse.movement_created', created.id, input.companyId, { code: created.code, type: 'OUT' });
    return this.get(actor, created.id);
  }

  async createReturn(actor: ActorContext, input: MovementReturnDto, meta: RequestMeta, confirmNow: boolean) {
    await this.assertManage(actor, input.companyId, input.origin === 'MOBILE' ? 'mobile.inventory.entry' : 'warehouse.movements.manage');
    if (input.idempotencyKey) {
      const existing = await this.prisma.warehouseMovement.findFirst({ where: { companyId: input.companyId, idempotencyKey: input.idempotencyKey } });
      if (existing) return this.get(actor, existing.id);
    }
    const source = await this.documentOrThrow(actor, input.sourceMovementId, input.origin === 'MOBILE' ? 'mobile.inventory.entry' : 'warehouse.movements.manage');
    if (source.companyId !== input.companyId) throw new AppError('COMPANY_MISMATCH', 'La salida original pertenece a otra empresa.', 409);
    if (source.movementType !== 'OUT' || source.status !== 'CONFIRMED') {
      throw new AppError('SOURCE_NOT_FOUND', 'La salida original no está disponible.', 404);
    }
    if (!source.requiresReturn || source.returnStatus === 'COMPLETE' || source.returnStatus === 'NONE') {
      throw new AppError('NO_PENDING_RETURN', 'La salida no tiene saldo pendiente de devolución.', 409);
    }
    const warehouseId = input.warehouseId || source.warehouseId;
    await this.assertWarehouse(input.companyId, warehouseId);
    const balances = await this.returnBalances(source.id);
    const prepared: Array<{ sourceItem: (typeof source.items)[number]; quantity: string; condition: 'OPERATIVE' | 'OBSERVATIONS' | 'DAMAGED' }> = [];
    for (const item of input.items) {
      const cents = quantityCents(item.quantity);
      if (cents === null) throw new AppError('INVALID_QUANTITY', 'La cantidad que ingresa debe ser mayor que cero.', 400);
      const sourceItem = source.items.find((row) => row.id === item.sourceItemId);
      if (!sourceItem) throw new AppError('INVALID_ITEM', 'El producto no corresponde a la salida original.', 400);
      if (sourceItem.serialNumber && item.serialNumber && item.serialNumber.trim() !== sourceItem.serialNumber) {
        throw new AppError('SERIAL_MISMATCH', 'La serie/QR no corresponde al movimiento.', 409);
      }
      const pending = (quantityCents(sourceItem.quantity.toFixed(2)) ?? 0) - (balances.get(sourceItem.id) ?? 0);
      if (cents > pending) throw new AppError('RETURN_EXCEEDS', 'La cantidad devuelta supera la cantidad disponible para devolver.', 409);
      if (!CONDITIONS.includes(item.condition)) throw new AppError('INVALID_CONDITION', 'Indique la condición de los productos recibidos.', 400);
      prepared.push({ sourceItem, quantity: (cents / 100).toFixed(2), condition: item.condition });
    }
    if (prepared.length === 0) throw new AppError('INVALID_QUANTITY', 'Ingrese al menos una cantidad mayor que cero.', 400);
    const origin = input.origin === 'MOBILE' ? 'MOBILE' : 'WEB';
    const shouldConfirm = confirmNow && origin !== 'MOBILE';
    const created = await this.prisma.$transaction(async (tx) => {
      const code = await this.nextCode(tx, input.companyId, 'IN');
      const document = await tx.warehouseMovement.create({
        data: {
          companyId: input.companyId,
          code,
          movementType: 'IN',
          movementAt: ((hasPermission(actor, 'warehouse.movements.manage', input.companyId) || isGeneralAdministrator(actor)) ? parseDate(input.movementAt) : null) ?? new Date(),
          warehouseId,
          origin,
          reason: 'RETURN',
          notes: clean(input.notes),
          sourceMovementId: source.id,
          status: 'DRAFT',
          registeredByUserId: actor.userId,
          idempotencyKey: clean(input.idempotencyKey),
          items: {
            create: prepared.map((item) => ({
              productId: item.sourceItem.productId,
              warehouseId,
              skuSnapshot: item.sourceItem.skuSnapshot,
              productNameSnapshot: item.sourceItem.productNameSnapshot,
              brandSnapshot: item.sourceItem.brandSnapshot,
              modelSnapshot: item.sourceItem.modelSnapshot,
              serialNumber: item.sourceItem.serialNumber,
              qrCode: item.sourceItem.qrCode,
              quantity: new Prisma.Decimal(item.quantity),
              unitSymbol: item.sourceItem.unitSymbol,
              condition: item.condition,
              sourceItemId: item.sourceItem.id,
            })),
          },
        },
        include: documentInclude,
      });
      if (shouldConfirm) await this.applyReturn(tx, document, source.id, actor.userId);
      return { id: document.id, code: document.code };
    });
    await this.audit(meta, actor, shouldConfirm ? 'warehouse.movement_confirmed' : 'warehouse.movement_created', created.id, input.companyId, { code: created.code, type: 'IN', source: source.code });
    return this.get(actor, created.id);
  }

  async confirm(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.documentOrThrow(actor, id, 'warehouse.movements.manage');
    if (current.status !== 'DRAFT') throw new AppError('INVALID_MOVEMENT', 'Solo se confirma un movimiento en borrador.', 409);
    await this.prisma.$transaction(async (tx) => {
      if (current.movementType === 'OUT') await this.applyOut(tx, current, actor.userId);
      else if (current.movementType === 'IN' && current.sourceMovementId) await this.applyReturn(tx, current, current.sourceMovementId, actor.userId);
      else throw new AppError('INVALID_MOVEMENT', 'El movimiento no se puede confirmar.', 409);
    });
    await this.audit(meta, actor, 'warehouse.movement_confirmed', id, current.companyId, { code: current.code });
    return this.get(actor, id);
  }

  async voidDocument(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.documentOrThrow(actor, id, 'warehouse.movements.manage');
    if (current.status !== 'CONFIRMED') throw new AppError('INVALID_MOVEMENT', 'Solo se anula un movimiento confirmado.', 409);
    if (current.movementType === 'OUT') {
      const linked = await this.prisma.warehouseMovement.count({ where: { sourceMovementId: id, status: { not: 'VOIDED' } } });
      if (linked > 0) throw new AppError('INVALID_MOVEMENT', 'Anule primero las devoluciones vinculadas a esta salida.', 409);
    }
    await this.prisma.$transaction(async (tx) => {
      const kardex = await tx.inventoryMovement.findMany({ where: { documentId: id, status: 'CONFIRMED' } });
      for (const row of kardex) {
        const reverse = stockDeltas({
          movementType: row.movementType as 'ENTRY' | 'EXIT' | 'RETURN' | 'TRANSFER' | 'ADJUSTMENT' | 'WRITE_OFF',
          status: 'CONFIRMED',
          quantity: row.quantity.toFixed(2),
          operationalStatus: row.operationalStatus as OperationalStatus,
          originId: row.warehouseOriginId,
          destinationId: row.warehouseDestinationId,
          adjustmentSign: row.adjustmentSign === 1 || row.adjustmentSign === -1 ? row.adjustmentSign : null,
        }).map((delta) => ({ ...delta, deltaCents: -delta.deltaCents }));
        const balances = await this.lockedProductBalances(tx, current.companyId, row.productId);
        const projected = projectStock(balances, reverse);
        if (projected.shortage) throw new AppError('NEGATIVE_STOCK', 'Anular este movimiento dejaría existencias negativas.', 409);
        await tx.inventoryMovement.update({ where: { id: row.id }, data: { status: 'VOIDED' } });
      }
      await tx.warehouseMovement.update({
        where: { id },
        data: { status: 'VOIDED', voidedAt: new Date(), voidedByUserId: actor.userId },
      });
      if (current.movementType === 'IN' && current.sourceMovementId) {
        await this.refreshReturnStatus(tx, current.sourceMovementId);
      }
    });
    await this.audit(meta, actor, 'warehouse.movement_voided', id, current.companyId, { code: current.code });
    return this.get(actor, id);
  }

  private async applyOut(tx: Prisma.TransactionClient, document: Prisma.WarehouseMovementGetPayload<{ include: typeof documentInclude }>, userId: string) {
    for (const item of document.items) {
      const slices = await this.allocateExit(tx, document.companyId, item.productId, document.warehouseId, item.quantity.toFixed(2));
      for (const slice of slices) {
        await tx.inventoryMovement.create({
          data: {
            companyId: document.companyId,
            movementCode: `${document.code}-${randomBytes(2).toString('hex').toUpperCase()}`,
            movementType: 'EXIT',
            productId: item.productId,
            warehouseOriginId: document.warehouseId,
            technicianId: document.responsibles[0]?.employeeId ?? null,
            quantity: new Prisma.Decimal(slice.quantity),
            operationalStatus: slice.operationalStatus,
            reason: document.reason,
            status: 'CONFIRMED',
            registeredByUserId: document.registeredByUserId,
            confirmedAt: new Date(),
            observations: document.notes,
            documentId: document.id,
            documentItemId: item.id,
          },
        });
      }
    }
    await tx.warehouseMovement.update({
      where: { id: document.id },
      data: { status: 'CONFIRMED', confirmedAt: new Date(), confirmedByUserId: userId },
    });
  }

  private async applyReturn(
    tx: Prisma.TransactionClient,
    document: Prisma.WarehouseMovementGetPayload<{ include: typeof documentInclude }>,
    sourceId: string,
    userId: string,
  ) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`return:${sourceId}`}))`;
    const balances = await this.returnBalances(sourceId, tx);
    for (const item of document.items) {
      if (!item.sourceItemId) throw new AppError('INVALID_ITEM', 'La devolución no está vinculada a un ítem de salida.', 400);
      const sourceItem = await tx.warehouseMovementItem.findUnique({ where: { id: item.sourceItemId } });
      if (!sourceItem) throw new AppError('SOURCE_NOT_FOUND', 'La salida original no está disponible.', 404);
      const pending = (quantityCents(sourceItem.quantity.toFixed(2)) ?? 0) - (balances.get(sourceItem.id) ?? 0);
      const cents = quantityCents(item.quantity.toFixed(2)) ?? 0;
      if (cents > pending) throw new AppError('RETURN_EXCEEDS', 'La cantidad devuelta supera la cantidad disponible para devolver.', 409);
      const operationalStatus = item.condition === 'DAMAGED' ? 'DAMAGED' : 'USED';
      await tx.inventoryMovement.create({
        data: {
          companyId: document.companyId,
          movementCode: `${document.code}-${randomBytes(2).toString('hex').toUpperCase()}`,
          movementType: 'RETURN',
          productId: item.productId,
          warehouseDestinationId: document.warehouseId,
          quantity: item.quantity,
          operationalStatus,
          reason: 'RETURN',
          status: 'CONFIRMED',
          registeredByUserId: document.registeredByUserId,
          confirmedAt: new Date(),
          observations: document.notes,
          documentId: document.id,
          documentItemId: item.id,
        },
      });
    }
    await tx.warehouseMovement.update({
      where: { id: document.id },
      data: { status: 'CONFIRMED', confirmedAt: new Date(), confirmedByUserId: userId },
    });
    await this.refreshReturnStatus(tx, sourceId);
  }

  private async refreshReturnStatus(tx: Prisma.TransactionClient, sourceId: string) {
    const source = await tx.warehouseMovement.findUnique({ where: { id: sourceId }, include: { items: true } });
    if (!source || !source.requiresReturn) return;
    const balances = await this.returnBalances(sourceId, tx);
    let returned = 0;
    let original = 0;
    for (const item of source.items) {
      original += quantityCents(item.quantity.toFixed(2)) ?? 0;
      returned += balances.get(item.id) ?? 0;
    }
    const returnStatus = returned <= 0 ? 'PENDING' : returned >= original ? 'COMPLETE' : 'PARTIAL';
    await tx.warehouseMovement.update({ where: { id: sourceId }, data: { returnStatus } });
  }

  private async allocateExit(tx: Prisma.TransactionClient, companyId: string, productId: string, warehouseId: string, quantity: string) {
    const cents = quantityCents(quantity);
    if (cents === null) throw new AppError('INVALID_QUANTITY', 'La cantidad debe ser mayor que cero.', 400);
    const balances = await this.lockedProductBalances(tx, companyId, productId, warehouseId);
    const available = balances.filter((row) => row.warehouseId === warehouseId && row.operationalStatus !== 'DAMAGED');
    const total = available.reduce((sum, row) => sum + row.quantityCents, 0);
    if (total < cents) {
      throw new AppError('NEGATIVE_STOCK', `Stock insuficiente. Disponible actual: ${(total / 100).toFixed(2)}.`, 409);
    }
    let remaining = cents;
    const slices: Array<{ operationalStatus: OperationalStatus; quantity: string }> = [];
    for (const status of ['NEW', 'USED'] as const) {
      const current = available.find((row) => row.operationalStatus === status)?.quantityCents ?? 0;
      if (current <= 0 || remaining <= 0) continue;
      const take = Math.min(current, remaining);
      slices.push({ operationalStatus: status, quantity: (take / 100).toFixed(2) });
      remaining -= take;
    }
    return slices;
  }

  private async prepareOutItems(input: MovementOutDto) {
    const seenSerial = new Set<string>();
    const consolidated = new Map<string, { productId: string; quantityCents: number; serialNumber: string | null; qrCode: string | null }>();
    for (const item of input.items) {
      const cents = quantityCents(item.quantity);
      if (cents === null) throw new AppError('INVALID_QUANTITY', 'La cantidad debe ser mayor que cero.', 400);
      const product = await this.prisma.product.findFirst({
        where: { id: item.productId, companyId: input.companyId, deletedAt: null, isActive: true },
        include: { brand: { select: { name: true } }, unit: { select: { symbol: true } } },
      });
      if (!product) throw new AppError('NOT_FOUND', 'El producto no pertenece al almacén seleccionado.', 404);
      if (product.requiresSerial) {
        if (cents !== 100) throw new AppError('INVALID_QUANTITY', 'Un equipo serializado se retira de a una unidad.', 400);
        const serial = clean(item.serialNumber) || clean(product.barcode);
        if (!serial) throw new AppError('SERIAL_REQUIRED', 'Indique la serie o QR del equipo serializado.', 400);
        if (seenSerial.has(serial.toLowerCase())) throw new AppError('DUPLICATE_SERIAL', 'No se puede agregar dos veces el mismo ítem serializado.', 409);
        seenSerial.add(serial.toLowerCase());
        consolidated.set(`serial:${serial.toLowerCase()}`, { productId: product.id, quantityCents: 100, serialNumber: serial, qrCode: clean(item.qrCode) || product.barcode });
      } else {
        if (!fractionalAllowed(product.unit.symbol) && cents % 100 !== 0) {
          throw new AppError('INVALID_QUANTITY', 'Este producto no admite cantidades fraccionadas.', 400);
        }
        const current = consolidated.get(`sku:${product.id}`);
        consolidated.set(`sku:${product.id}`, {
          productId: product.id,
          quantityCents: (current?.quantityCents ?? 0) + cents,
          serialNumber: null,
          qrCode: product.barcode,
        });
      }
    }
    const prepared = [];
    for (const item of consolidated.values()) {
      const product = await this.prisma.product.findFirstOrThrow({
        where: { id: item.productId },
        include: { brand: { select: { name: true } }, unit: { select: { symbol: true } } },
      });
      prepared.push({
        productId: product.id,
        name: product.name,
        sku: product.code,
        brand: product.brand?.name ?? null,
        model: product.model,
        serialNumber: item.serialNumber,
        qrCode: item.qrCode,
        quantity: (item.quantityCents / 100).toFixed(2),
        unit: product.unit.symbol,
      });
    }
    return prepared;
  }

  private async returnBalances(sourceId: string, db: Prisma.TransactionClient | PrismaService = this.prisma) {
    const items = await db.warehouseMovementItem.findMany({
      where: { sourceItemId: { not: null }, movement: { sourceMovementId: sourceId, status: 'CONFIRMED' } },
      select: { sourceItemId: true, quantity: true },
    });
    const map = new Map<string, number>();
    for (const item of items) {
      if (!item.sourceItemId) continue;
      map.set(item.sourceItemId, (map.get(item.sourceItemId) ?? 0) + (quantityCents(item.quantity.toFixed(2)) ?? 0));
    }
    return map;
  }

  private async availableByProduct(companyId: string, warehouseId: string, productIds: string[], includeDamaged = false) {
    const map = new Map<string, number>();
    for (const productId of [...new Set(productIds)]) {
      const balances = await this.productBalances(this.prisma, companyId, productId);
      const cents = balances
        .filter((row) => row.warehouseId === warehouseId && (includeDamaged || row.operationalStatus !== 'DAMAGED'))
        .reduce((sum, row) => sum + row.quantityCents, 0);
      map.set(productId, cents);
    }
    return map;
  }

  private async lockedProductBalances(tx: Prisma.TransactionClient, companyId: string, productId: string, warehouseId?: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${companyId}:${productId}:${warehouseId ?? 'all'}`}))`;
    return this.productBalances(tx, companyId, productId);
  }

  private async productBalances(db: Prisma.TransactionClient | PrismaService, companyId: string, productId: string): Promise<StockBalance[]> {
    const movements = await db.inventoryMovement.findMany({ where: { companyId, productId, status: 'CONFIRMED' } });
    const balances: StockBalance[] = [];
    for (const movement of movements) {
      for (const delta of stockDeltas({
        movementType: movement.movementType as 'ENTRY' | 'EXIT' | 'RETURN' | 'TRANSFER' | 'ADJUSTMENT' | 'WRITE_OFF',
        status: 'CONFIRMED',
        quantity: movement.quantity.toFixed(2),
        operationalStatus: movement.operationalStatus as OperationalStatus,
        originId: movement.warehouseOriginId,
        destinationId: movement.warehouseDestinationId,
        adjustmentSign: movement.adjustmentSign === 1 || movement.adjustmentSign === -1 ? movement.adjustmentSign : null,
      })) {
        const found = balances.find((item) => item.warehouseId === delta.warehouseId && item.operationalStatus === delta.operationalStatus);
        if (found) found.quantityCents += delta.deltaCents;
        else balances.push({ ...delta, quantityCents: delta.deltaCents });
      }
    }
    return balances;
  }

  private listWhere(actor: ActorContext, query: Record<string, string | undefined>): Prisma.WarehouseMovementWhereInput {
    const text = query.q?.trim();
    return {
      ...this.documentScope(actor, query),
      ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
      ...(query.movementType === 'IN' || query.movementType === 'OUT' ? { movementType: query.movementType } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.returnStatus ? { returnStatus: query.returnStatus } : {}),
      ...(query.pendingReturns === '1' ? { movementType: 'OUT', requiresReturn: true, returnStatus: { in: ['PENDING', 'PARTIAL'] }, status: 'CONFIRMED' } : {}),
      ...(query.chip === 'delivered' ? { movementType: 'OUT', status: 'CONFIRMED', returnStatus: 'NONE' } : {}),
      ...(query.chip === 'returned' ? { movementType: 'OUT', returnStatus: 'COMPLETE', status: 'CONFIRMED' } : {}),
      ...(query.origin ? { origin: query.origin } : {}),
      ...(query.registeredByUserId ? { registeredByUserId: query.registeredByUserId } : {}),
      ...(query.responsibleId ? { responsibles: { some: { employeeId: query.responsibleId } } } : {}),
      ...(query.code ? { code: { contains: query.code, mode: 'insensitive' as const } } : {}),
      ...(query.product
        ? {
            items: {
              some: {
                OR: [
                  { productNameSnapshot: { contains: query.product, mode: 'insensitive' as const } },
                  { skuSnapshot: { contains: query.product, mode: 'insensitive' as const } },
                  { serialNumber: { contains: query.product, mode: 'insensitive' as const } },
                  { qrCode: { contains: query.product, mode: 'insensitive' as const } },
                ],
              },
            },
          }
        : {}),
      ...(query.from || query.to
        ? { movementAt: { ...(query.from ? { gte: startOfDay(query.from) } : {}), ...(query.to ? { lte: endOfDay(query.to) } : {}) } }
        : {}),
      ...(text
        ? {
            OR: [
              { code: { contains: text, mode: 'insensitive' } },
              { notes: { contains: text, mode: 'insensitive' } },
              { items: { some: { productNameSnapshot: { contains: text, mode: 'insensitive' } } } },
              { items: { some: { skuSnapshot: { contains: text, mode: 'insensitive' } } } },
              { items: { some: { serialNumber: { contains: text, mode: 'insensitive' } } } },
              { items: { some: { qrCode: { contains: text, mode: 'insensitive' } } } },
              { responsibles: { some: { employee: { OR: [{ firstName: { contains: text, mode: 'insensitive' } }, { lastName: { contains: text, mode: 'insensitive' } }] } } } },
            ],
          }
        : {}),
    };
  }

  private presentList(row: Prisma.WarehouseMovementGetPayload<{ include: typeof documentInclude }>) {
    const quantity = row.items.reduce((sum, item) => sum + Number(item.quantity), 0);
    return {
      id: row.id,
      code: row.code,
      movementType: row.movementType,
      movementAt: row.movementAt.toISOString(),
      warehouseName: row.warehouse.name,
      origin: row.origin,
      reason: row.reason,
      reasonLabel: row.reason && row.reason in EXIT_REASONS ? EXIT_REASONS[row.reason as keyof typeof EXIT_REASONS] : row.reason === 'RETURN' ? 'Devolución' : row.reason,
      destination: row.destination,
      status: row.status,
      returnStatus: row.returnStatus,
      statusLabel: statusLabel(row),
      productSummary: row.items.map((item) => item.productNameSnapshot).join(', ') || '—',
      itemCount: row.items.length,
      quantityTotal: quantity.toFixed(2),
      unitHint: row.items.length === 1 ? row.items[0]?.unitSymbol ?? '' : 'ítems',
      responsibles: row.responsibles.map((item) => this.presentPerson(item.employee)),
      registeredBy: personName(row.registeredBy),
      sourceCode: row.sourceMovement?.code ?? null,
    };
  }

  private presentDetail(row: Prisma.WarehouseMovementGetPayload<{ include: typeof documentInclude }>) {
    return {
      ...this.presentList(row),
      warehouseId: row.warehouseId,
      notes: row.notes,
      reference: row.reference,
      destinationDetail: row.destinationDetail,
      requiresReturn: row.requiresReturn,
      expectedReturnAt: row.expectedReturnAt?.toISOString().slice(0, 10) ?? null,
      sourceMovementId: row.sourceMovementId,
      createdAt: row.createdAt.toISOString(),
      confirmedAt: row.confirmedAt?.toISOString() ?? null,
      confirmedBy: row.confirmedBy ? personName(row.confirmedBy) : null,
      voidedAt: row.voidedAt?.toISOString() ?? null,
      items: row.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        name: item.productNameSnapshot,
        brand: item.brandSnapshot,
        model: item.modelSnapshot,
        sku: item.skuSnapshot,
        serialNumber: item.serialNumber,
        qrCode: item.qrCode,
        quantity: item.quantity.toFixed(2),
        unit: item.unitSymbol,
        condition: item.condition,
        sourceItemId: item.sourceItemId,
      })),
    };
  }

  private presentPerson(row: { id: string; firstName: string; lastName: string; documentNumber: string; jobTitle: string; department: string | null; area: { name: string } | null }) {
    const name = `${row.firstName} ${row.lastName}`.trim();
    return {
      id: row.id,
      name,
      initials: `${row.firstName[0] ?? ''}${row.lastName[0] ?? ''}`.toUpperCase() || 'P',
      documentNumber: row.documentNumber,
      jobTitle: row.jobTitle,
      area: row.area?.name ?? row.department,
    };
  }

  private async nextCode(tx: Prisma.TransactionClient, companyId: string, type: 'IN' | 'OUT') {
    const year = new Date().getFullYear();
    const prefix = type === 'OUT' ? `SA-${year}-` : `EN-${year}-`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`wm-code:${companyId}:${prefix}`}))`;
    const last = await tx.warehouseMovement.findFirst({
      where: { companyId, code: { startsWith: prefix } },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const current = last ? Number(last.code.slice(prefix.length)) : 0;
    return `${prefix}${String((Number.isFinite(current) ? current : 0) + 1).padStart(4, '0')}`;
  }

  private async requirePeople(companyId: string, ids: string[]) {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    const rows = await this.prisma.employee.findMany({ where: { id: { in: unique }, companyId, deletedAt: null } });
    if (rows.length !== unique.length) throw new AppError('NOT_FOUND', 'Uno de los responsables no pertenece a la empresa.', 404);
    return rows;
  }

  private async documentOrThrow(actor: ActorContext, id: string, permission: string) {
    const row = await this.prisma.warehouseMovement.findUnique({ where: { id }, include: documentInclude });
    if (!row || !canAccessCompany(actor, row.companyId) || !(hasPermission(actor, permission, row.companyId) || this.canView(actor, row.companyId) || hasPermission(actor, 'warehouse.movements.manage', row.companyId) || hasPermission(actor, 'mobile.admin.inventory.manage', row.companyId))) {
      throw new AppError('NOT_FOUND', 'El movimiento no existe.', 404);
    }
    return row;
  }

  private async assertWarehouse(companyId: string, warehouseId: string) {
    const warehouse = await this.prisma.warehouse.findFirst({ where: { id: warehouseId, companyId, isActive: true } });
    if (!warehouse) throw new AppError('NOT_FOUND', 'El almacén no pertenece a la empresa o está inactivo.', 404);
  }

  private documentScope(actor: ActorContext, query: { companyId?: string }) {
    return this.companyScope(actor, query.companyId);
  }

  private companyScope(actor: ActorContext, companyId?: string) {
    if (companyId) return { companyId };
    if (isGeneralAdministrator(actor)) return {};
    return { companyId: { in: actor.memberships.map((membership) => membership.companyId) } };
  }

  private assert(actor: ActorContext, companyId: string, permission: string) {
    if (!canAccessCompany(actor, companyId) || !hasPermission(actor, permission, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso al almacén de esta empresa.', 403);
    }
  }

  private canView(actor: ActorContext, companyId: string) {
    return hasPermission(actor, 'warehouse.movements.records.view', companyId)
      || hasPermission(actor, 'warehouse.movements.view', companyId)
      || hasPermission(actor, 'warehouse.movements.manage', companyId)
      || hasPermission(actor, 'mobile.inventory.read', companyId)
      || hasPermission(actor, 'mobile.admin.inventory.view', companyId)
      || hasPermission(actor, 'mobile.admin.inventory.manage', companyId)
      || isGeneralAdministrator(actor);
  }

  private async assertView(actor: ActorContext, companyId: string) {
    if (!canAccessCompany(actor, companyId) || !this.canView(actor, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso al almacén de esta empresa.', 403);
    }
    await assertMobileAppIfNeeded(this.prisma, actor, companyId, ['warehouse.view', 'warehouse.manage']);
  }

  private async assertManage(actor: ActorContext, companyId: string, mobilePermission: string) {
    if (!canAccessCompany(actor, companyId)) throw new AppError('FORBIDDEN', 'Usuario sin permiso para el almacén.', 403);
    if (hasPermission(actor, 'warehouse.movements.manage', companyId) || isGeneralAdministrator(actor)) return;
    const allowed = hasPermission(actor, mobilePermission, companyId)
      || hasPermission(actor, 'mobile.admin.inventory.manage', companyId);
    if (!allowed) throw new AppError('FORBIDDEN', 'Usuario sin permiso para el almacén.', 403);
    await assertMobileAppIfNeeded(this.prisma, actor, companyId, ['warehouse.manage']);
  }

  private async audit(meta: RequestMeta, actor: ActorContext, action: string, entityId: string, companyId: string, values: Prisma.InputJsonValue) {
    await this.prisma.auditLog.create({
      data: { action, entityType: 'warehouse', entityId, companyId, userId: actor.userId, newValues: values, ipAddress: meta.ipAddress, userAgent: meta.userAgent, correlationId: getCorrelationId() ?? null },
    });
  }
}

function statusLabel(row: { status: string; movementType: string; returnStatus: string; requiresReturn: boolean }) {
  if (row.status === 'VOIDED') return 'Anulado';
  if (row.status === 'DRAFT') return 'Pendiente de confirmación';
  if (row.movementType === 'IN') return 'Ingresado';
  if (!row.requiresReturn) return 'Entregado';
  if (row.returnStatus === 'COMPLETE') return 'Devuelto';
  if (row.returnStatus === 'PARTIAL') return 'Devuelto parcialmente';
  return 'Pendiente de devolución';
}

function personName(user: { firstName: string; lastName: string }) {
  return `${user.firstName} ${user.lastName}`.trim();
}

function parseDate(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDay(value: string) {
  return value.length <= 10 ? new Date(`${value}T00:00:00.000`) : new Date(value);
}

function endOfDay(value: string) {
  return value.length <= 10 ? new Date(`${value}T23:59:59.999`) : new Date(value);
}

function clean(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function fractionalAllowed(symbol: string) {
  return !['und', 'und.', 'u', 'un'].includes(symbol.trim().toLowerCase());
}
