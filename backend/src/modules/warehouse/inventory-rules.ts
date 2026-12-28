export const MOVEMENT_TYPES = ['ENTRY', 'EXIT', 'RETURN', 'TRANSFER', 'ADJUSTMENT', 'WRITE_OFF'] as const;
export const MOVEMENT_STATUSES = ['DRAFT', 'CONFIRMED', 'VOIDED'] as const;
export const OPERATIONAL_STATUSES = ['NEW', 'USED', 'DAMAGED'] as const;

export type MovementType = (typeof MOVEMENT_TYPES)[number];
export type MovementStatus = (typeof MOVEMENT_STATUSES)[number];
export type OperationalStatus = (typeof OPERATIONAL_STATUSES)[number];

export interface MovementDraft {
  movementType: MovementType;
  status: MovementStatus;
  quantity: string;
  operationalStatus: OperationalStatus;
  originId: string | null;
  destinationId: string | null;
  adjustmentSign: 1 | -1 | null;
}

export interface StockDelta {
  warehouseId: string;
  operationalStatus: OperationalStatus;
  deltaCents: number;
}

export interface StockBalance {
  warehouseId: string;
  operationalStatus: OperationalStatus;
  quantityCents: number;
}

export function quantityCents(value: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return null;
  const cents = Math.round(Number(value) * 100);
  return cents > 0 ? cents : null;
}

export function movementError(input: MovementDraft): string | null {
  const cents = quantityCents(input.quantity);
  if (cents === null) return 'La cantidad debe ser mayor que cero, con hasta dos decimales.';
  if (!OPERATIONAL_STATUSES.includes(input.operationalStatus)) return 'La condición operativa no es válida.';
  const origin = input.originId;
  const destination = input.destinationId;
  if (input.movementType === 'ENTRY' || input.movementType === 'RETURN') {
    if (!destination) return 'Indique el almacén que recibe las unidades.';
  }
  if (input.movementType === 'EXIT' || input.movementType === 'WRITE_OFF') {
    if (!origin) return 'Indique el almacén del que salen las unidades.';
  }
  if (input.movementType === 'TRANSFER') {
    if (!origin || !destination) return 'Una transferencia requiere almacén de origen y de destino.';
    if (origin === destination) return 'El origen y el destino de una transferencia deben ser distintos.';
  }
  if (input.movementType === 'ADJUSTMENT') {
    if (input.adjustmentSign !== 1 && input.adjustmentSign !== -1) return 'Indique si el ajuste aumenta o reduce existencias.';
    if (input.adjustmentSign === 1 && !destination) return 'Un ajuste positivo requiere el almacén que recibe las unidades.';
    if (input.adjustmentSign === -1 && !origin) return 'Un ajuste negativo requiere el almacén del que salen las unidades.';
  }
  return null;
}

export function stockDeltas(input: MovementDraft): StockDelta[] {
  if (input.status !== 'CONFIRMED') return [];
  const cents = quantityCents(input.quantity);
  if (cents === null || movementError(input)) return [];
  const status = input.operationalStatus;
  if (input.movementType === 'ENTRY' || input.movementType === 'RETURN') {
    return [{ warehouseId: input.destinationId as string, operationalStatus: status, deltaCents: cents }];
  }
  if (input.movementType === 'EXIT' || input.movementType === 'WRITE_OFF') {
    return [{ warehouseId: input.originId as string, operationalStatus: status, deltaCents: -cents }];
  }
  if (input.movementType === 'TRANSFER') {
    return [
      { warehouseId: input.originId as string, operationalStatus: status, deltaCents: -cents },
      { warehouseId: input.destinationId as string, operationalStatus: status, deltaCents: cents },
    ];
  }
  if (input.adjustmentSign === 1) {
    return [{ warehouseId: input.destinationId as string, operationalStatus: status, deltaCents: cents }];
  }
  return [{ warehouseId: input.originId as string, operationalStatus: status, deltaCents: -cents }];
}

export function projectStock(current: readonly StockBalance[], deltas: readonly StockDelta[]): {
  balances: StockBalance[];
  shortage: { warehouseId: string; operationalStatus: OperationalStatus } | null;
} {
  const balances = current.map((item) => ({ ...item }));
  let shortage: { warehouseId: string; operationalStatus: OperationalStatus } | null = null;
  for (const delta of deltas) {
    const found = balances.find(
      (item) => item.warehouseId === delta.warehouseId && item.operationalStatus === delta.operationalStatus,
    );
    if (found) {
      found.quantityCents += delta.deltaCents;
      if (found.quantityCents < 0) shortage = { warehouseId: delta.warehouseId, operationalStatus: delta.operationalStatus };
    } else {
      balances.push({ warehouseId: delta.warehouseId, operationalStatus: delta.operationalStatus, quantityCents: delta.deltaCents });
      if (delta.deltaCents < 0) shortage = { warehouseId: delta.warehouseId, operationalStatus: delta.operationalStatus };
    }
  }
  return { balances, shortage };
}

export function categoryCycle(categoryId: string, parentId: string | null, parents: ReadonlyMap<string, string | null>): boolean {
  let cursor = parentId;
  const seen = new Set<string>([categoryId]);
  while (cursor) {
    if (seen.has(cursor)) return true;
    seen.add(cursor);
    cursor = parents.get(cursor) ?? null;
  }
  return false;
}
