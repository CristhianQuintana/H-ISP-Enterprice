import { Prisma, type PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error';
import { stockDeltas, type MovementDraft, type MovementStatus, type MovementType, type OperationalStatus } from '../warehouse/inventory-rules';

export type EquipmentAssignmentInput = {
  productId: string;
  warehouseId?: string | null;
  serialNumber?: string | null;
};

type Db = PrismaClient | Prisma.TransactionClient;

function movementDraft(row: {
  movementType: string;
  quantity: Prisma.Decimal;
  operationalStatus: string;
  warehouseOriginId: string | null;
  warehouseDestinationId: string | null;
  adjustmentSign: number | null;
}): MovementDraft {
  return {
    movementType: row.movementType as MovementType,
    status: 'CONFIRMED' as MovementStatus,
    quantity: row.quantity.toFixed(2),
    operationalStatus: row.operationalStatus as OperationalStatus,
    originId: row.warehouseOriginId,
    destinationId: row.warehouseDestinationId,
    adjustmentSign: row.adjustmentSign === 1 || row.adjustmentSign === -1 ? row.adjustmentSign : null,
  };
}

export async function productAvailability(db: Db, companyId: string, productIds: string[]) {
  const unique = [...new Set(productIds.filter(Boolean))];
  const stock = new Map<string, { quantity: number; warehouses: Array<{ id: string; name: string; quantity: number }> }>();
  for (const id of unique) stock.set(id, { quantity: 0, warehouses: [] });
  if (unique.length === 0) return stock;
  const movements = await db.inventoryMovement.findMany({
    where: { companyId, status: 'CONFIRMED', productId: { in: unique } },
    include: { origin: { select: { id: true, name: true } }, destination: { select: { id: true, name: true } } },
  });
  const byWarehouse = new Map<string, { productId: string; warehouseId: string; warehouseName: string; quantityCents: number }>();
  for (const movement of movements) {
    for (const delta of stockDeltas(movementDraft(movement))) {
      if (delta.operationalStatus === 'DAMAGED') continue;
      const key = `${movement.productId}:${delta.warehouseId}`;
      const warehouseName = delta.warehouseId === movement.warehouseOriginId
        ? movement.origin?.name ?? ''
        : movement.destination?.name ?? '';
      const found = byWarehouse.get(key);
      if (found) found.quantityCents += delta.deltaCents;
      else byWarehouse.set(key, { productId: movement.productId, warehouseId: delta.warehouseId, warehouseName, quantityCents: delta.deltaCents });
    }
  }
  for (const row of byWarehouse.values()) {
    if (row.quantityCents <= 0) continue;
    const current = stock.get(row.productId) ?? { quantity: 0, warehouses: [] };
    current.quantity += row.quantityCents / 100;
    current.warehouses.push({ id: row.warehouseId, name: row.warehouseName || 'Almacén', quantity: row.quantityCents / 100 });
    stock.set(row.productId, current);
  }
  const assigned = await db.customerServiceEquipment.groupBy({
    by: ['productId'],
    where: { companyId, status: 'ASSIGNED', productId: { in: unique } },
    _count: { _all: true },
  });
  for (const row of assigned) {
    const current = stock.get(row.productId);
    if (current) current.quantity = Math.max(0, current.quantity - row._count._all);
  }
  return stock;
}

export async function assertAssignmentsAvailable(
  db: Db,
  companyId: string,
  serviceId: string | null,
  assignments: EquipmentAssignmentInput[],
) {
  const seenSerials = new Set<string>();
  const counts = new Map<string, number>();
  for (const item of assignments) {
    counts.set(item.productId, (counts.get(item.productId) ?? 0) + 1);
    const serial = item.serialNumber?.trim();
    if (serial) {
      const key = serial.toUpperCase();
      if (seenSerials.has(key)) throw new AppError('INVALID_EQUIPMENT', 'El mismo número de serie no puede asignarse dos veces.', 400);
      seenSerials.add(key);
    }
  }
  const productIds = [...counts.keys()];
  const products = await db.product.findMany({
    where: { id: { in: productIds }, companyId, deletedAt: null, isActive: true },
    select: { id: true, name: true, requiresSerial: true },
  });
  if (products.length !== productIds.length) {
    throw new AppError('INVALID_EQUIPMENT', 'Uno de los equipos no existe o no pertenece a la empresa.', 400);
  }
  const availability = await productAvailability(db, companyId, productIds);
  if (serviceId) {
    const current = await db.customerServiceEquipment.findMany({
      where: { serviceId, status: 'ASSIGNED' },
      select: { productId: true },
    });
    for (const row of current) {
      const stock = availability.get(row.productId);
      if (stock) stock.quantity += 1;
    }
  }
  for (const product of products) {
    if (product.requiresSerial) {
      const missing = assignments.filter((item) => item.productId === product.id && !item.serialNumber?.trim());
      if (missing.length > 0) {
        throw new AppError('INVALID_EQUIPMENT', `Indique el número de serie de ${product.name}.`, 400);
      }
    }
    const needed = counts.get(product.id) ?? 0;
    const available = availability.get(product.id)?.quantity ?? 0;
    if (needed > available) {
      throw new AppError('EQUIPMENT_UNAVAILABLE', `${product.name} no está disponible en inventario para asignarlo.`, 409);
    }
  }
  for (const item of assignments) {
    if (item.warehouseId) {
      const warehouse = await db.warehouse.findFirst({ where: { id: item.warehouseId, companyId, isActive: true } });
      if (!warehouse) throw new AppError('INVALID_EQUIPMENT', 'El almacén indicado no pertenece a la empresa.', 400);
    }
    const serial = item.serialNumber?.trim();
    if (!serial) continue;
    const taken = await db.customerServiceEquipment.findFirst({
      where: {
        companyId,
        status: 'ASSIGNED',
        serialNumber: { equals: serial, mode: 'insensitive' },
        ...(serviceId ? { serviceId: { not: serviceId } } : {}),
      },
    });
    if (taken) throw new AppError('EQUIPMENT_UNAVAILABLE', 'Ese número de serie ya está asignado a otro servicio.', 409);
  }
}

export async function replaceServiceEquipment(
  db: Db,
  companyId: string,
  serviceId: string,
  assignments: EquipmentAssignmentInput[] | undefined,
) {
  if (assignments === undefined) return;
  await assertAssignmentsAvailable(db, companyId, serviceId, assignments);
  await db.customerServiceEquipment.updateMany({
    where: { serviceId, status: 'ASSIGNED' },
    data: { status: 'RELEASED' },
  });
  if (assignments.length === 0) return;
  await db.customerServiceEquipment.createMany({
    data: assignments.map((item) => ({
      companyId,
      serviceId,
      productId: item.productId,
      warehouseId: item.warehouseId || null,
      serialNumber: item.serialNumber?.trim() || null,
      status: 'ASSIGNED',
    })),
  });
}
