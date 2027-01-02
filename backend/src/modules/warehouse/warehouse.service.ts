import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../platform/database/prisma.service';
import { detectImage } from '../personnel/employee-photo';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import { assertMobileAppIfNeeded } from '../identity/domain/mobile-app-authorization';
import {
  categoryCycle,
  movementError,
  projectStock,
  stockDeltas,
  type MovementDraft,
  type MovementStatus,
  type MovementType,
  type OperationalStatus,
  type StockBalance,
} from './inventory-rules';

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

const PRODUCT_IMAGE_LIMIT = 5 * 1024 * 1024;
const productInclude = {
  category: { select: { name: true, parentId: true, parent: { select: { name: true } } } },
  brand: { select: { name: true } },
  unit: { select: { symbol: true, name: true } },
} satisfies Prisma.ProductInclude;

@Injectable()
export class WarehouseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async summary(actor: ActorContext, companyId?: string, period?: string) {
    if (companyId) this.assert(actor, companyId, 'warehouse.summary.view');
    const scope = this.scope(actor, companyId);
    const since = periodStart(period);
    const [products, stock, pendingConfirmation, sites, movements] = await Promise.all([
      this.prisma.product.count({ where: { ...scope, deletedAt: null, isActive: true } }),
      this.balances(actor, companyId),
      this.prisma.inventoryMovement.count({ where: { ...scope, status: 'DRAFT' } }),
      this.prisma.warehouse.findMany({ where: { ...scope, isActive: true }, select: { id: true, code: true, name: true } }),
      this.prisma.inventoryMovement.findMany({
        where: { ...scope, status: { in: ['CONFIRMED', 'DRAFT'] }, ...(since ? { createdAt: { gte: since } } : {}) },
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: {
          product: { select: { code: true, name: true, unit: { select: { symbol: true } } } },
          origin: { select: { name: true } },
          destination: { select: { name: true } },
        },
      }),
    ]);
    const belowMinimum = await this.belowMinimum(actor, companyId, stock);
    const centsByWarehouse = new Map<string, number>();
    for (const row of stock.rows) centsByWarehouse.set(row.warehouseId, (centsByWarehouse.get(row.warehouseId) ?? 0) + row.quantityCents);
    const totalCents = [...centsByWarehouse.values()].reduce((sum, value) => sum + value, 0);
    const known = new Map(sites.map((site) => [site.id, site]));
    for (const row of stock.rows) if (!known.has(row.warehouseId)) known.set(row.warehouseId, { id: row.warehouseId, code: '', name: row.warehouseName || 'Almacén' });
    const byWarehouse = [...known.values()].map((site) => {
      const cents = centsByWarehouse.get(site.id) ?? 0;
      return { warehouseId: site.id, warehouseCode: site.code, warehouseName: site.name, quantity: (cents / 100).toFixed(2), percentage: totalCents > 0 ? Math.round((cents / totalCents) * 1000) / 10 : 0 };
    }).sort((left, right) => Number(right.quantity) - Number(left.quantity));
    return {
      products,
      warehouses: sites.length,
      pendingConfirmation,
      byWarehouse,
      conditions: stock.byCondition,
      totalUnits: (totalCents / 100).toFixed(2),
      belowMinimum,
      alertTotal: belowMinimum.length,
      empty: products === 0 && totalCents === 0,
      recentMovements: movements.map((row) => ({
        id: row.id,
        movementCode: row.movementCode,
        movementType: row.movementType,
        status: row.status,
        quantity: row.quantity.toFixed(2),
        unitSymbol: row.product.unit.symbol,
        operationalStatus: row.operationalStatus,
        createdAt: row.createdAt,
        productCode: row.product.code,
        productName: row.product.name,
        originName: row.origin?.name ?? null,
        destinationName: row.destination?.name ?? null,
      })),
    };
  }

  async stock(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, ['warehouse.products.records.view', 'warehouse.summary.view']);
    return (await this.balances(actor, companyId)).rows;
  }

  async listCategories(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, ['warehouse.products.records.view', 'warehouse.products.view']);
    return this.prisma.productCategory.findMany({ where: this.scope(actor, companyId), orderBy: { name: 'asc' } });
  }

  async saveCategory(actor: ActorContext, input: { id?: string; companyId: string; code: string; name: string; parentId?: string | null; description?: string | null; isActive?: boolean }, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'warehouse.products.manage');
    if (input.id) await this.owned(this.prisma.productCategory, input.id, input.companyId, 'La categoría no pertenece a la empresa.');
    if (input.parentId) {
      const parent = await this.prisma.productCategory.findFirst({ where: { id: input.parentId, companyId: input.companyId } });
      if (!parent) throw new AppError('NOT_FOUND', 'La categoría superior no pertenece a la empresa.', 404);
      if (input.id && input.parentId === input.id) throw new AppError('INVALID_CATEGORY', 'Una categoría no puede ser su propia categoría superior.', 400);
      const rows = await this.prisma.productCategory.findMany({ where: { companyId: input.companyId }, select: { id: true, parentId: true } });
      const parents = new Map(rows.map((row) => [row.id, row.parentId]));
      if (input.id && categoryCycle(input.id, input.parentId, parents)) {
        throw new AppError('INVALID_CATEGORY', 'La categoría superior forma un ciclo.', 400);
      }
    }
    const data = {
      companyId: input.companyId,
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      parentId: input.parentId ?? null,
      description: clean(input.description),
      ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
    };
    try {
      const row = input.id
        ? await this.prisma.productCategory.update({ where: { id: input.id }, data })
        : await this.prisma.productCategory.create({ data });
      await this.audit(meta, actor, input.id ? 'warehouse.category_updated' : 'warehouse.category_created', row.id, row.companyId, { code: row.code });
      return row;
    } catch (error) {
      this.rethrowUnique(error, 'Ya existe una categoría con ese código en la empresa.');
    }
  }

  async listBrands(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, ['warehouse.products.records.view', 'warehouse.products.view']);
    return this.prisma.brand.findMany({ where: this.scope(actor, companyId), orderBy: { name: 'asc' } });
  }

  async saveBrand(actor: ActorContext, input: { id?: string; companyId: string; name: string; description?: string | null; isActive?: boolean }, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'warehouse.products.manage');
    if (input.id) await this.owned(this.prisma.brand, input.id, input.companyId, 'La marca no pertenece a la empresa.');
    const data = { companyId: input.companyId, name: input.name.trim(), description: clean(input.description), ...(input.isActive === undefined ? {} : { isActive: input.isActive }) };
    try {
      const row = input.id ? await this.prisma.brand.update({ where: { id: input.id }, data }) : await this.prisma.brand.create({ data });
      await this.audit(meta, actor, input.id ? 'warehouse.brand_updated' : 'warehouse.brand_created', row.id, row.companyId, { name: row.name });
      return row;
    } catch (error) {
      this.rethrowUnique(error, 'Ya existe una marca con ese nombre en la empresa.');
    }
  }

  listUnits() {
    return this.prisma.unitOfMeasure.findMany({ orderBy: { name: 'asc' } });
  }

  async saveUnit(actor: ActorContext, input: { id?: string; name: string; symbol: string; description?: string | null; isActive?: boolean }, meta: RequestMeta) {
    this.assertManageAny(actor);
    const data = { name: input.name.trim(), symbol: input.symbol.trim().toUpperCase(), description: clean(input.description), ...(input.isActive === undefined ? {} : { isActive: input.isActive }) };
    try {
      const row = input.id ? await this.prisma.unitOfMeasure.update({ where: { id: input.id }, data }) : await this.prisma.unitOfMeasure.create({ data });
      await this.audit(meta, actor, input.id ? 'warehouse.unit_updated' : 'warehouse.unit_created', row.id, actor.activeCompanyId, { symbol: row.symbol });
      return row;
    } catch (error) {
      this.rethrowUnique(error, 'Ya existe una unidad con ese nombre o símbolo.');
    }
  }

  async listWarehouses(actor: ActorContext, companyId?: string) {
    if (companyId) {
      const allowed = hasPermission(actor, 'warehouse.products.records.view', companyId)
        || hasPermission(actor, 'warehouse.movements.records.view', companyId)
        || hasPermission(actor, 'warehouse.products.view', companyId)
        || hasPermission(actor, 'warehouse.movements.view', companyId)
        || hasPermission(actor, 'mobile.inventory.read', companyId)
        || hasPermission(actor, 'mobile.admin.inventory.view', companyId)
        || hasPermission(actor, 'mobile.admin.inventory.manage', companyId)
        || isGeneralAdministrator(actor);
      if (!canAccessCompany(actor, companyId) || !allowed) {
        throw new AppError('FORBIDDEN', 'No tiene acceso al almacén de esta empresa.', 403);
      }
      await assertMobileAppIfNeeded(this.prisma, actor, companyId, ['warehouse.view', 'warehouse.manage']);
    }
    return this.prisma.warehouse.findMany({ where: this.scope(actor, companyId), orderBy: { name: 'asc' } });
  }

  async saveWarehouse(actor: ActorContext, input: { id?: string; companyId: string; code: string; name: string; description?: string | null; address?: string | null; isActive?: boolean }, meta: RequestMeta) {
    this.assert(actor, input.companyId, ['warehouse.products.manage', 'warehouse.movements.manage']);
    if (input.id) await this.owned(this.prisma.warehouse, input.id, input.companyId, 'El almacén no pertenece a la empresa.');
    const data = { companyId: input.companyId, code: input.code.trim().toUpperCase(), name: input.name.trim(), description: clean(input.description), address: clean(input.address), ...(input.isActive === undefined ? {} : { isActive: input.isActive }) };
    try {
      const row = input.id ? await this.prisma.warehouse.update({ where: { id: input.id }, data }) : await this.prisma.warehouse.create({ data });
      await this.audit(meta, actor, input.id ? 'warehouse.updated' : 'warehouse.created', row.id, row.companyId, { code: row.code });
      return row;
    } catch (error) {
      this.rethrowUnique(error, 'Ya existe un almacén con ese código en la empresa.');
    }
  }

  async listProducts(actor: ActorContext, query: { companyId?: string; q?: string; categoryId?: string; brandId?: string; page?: string; pageSize?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'warehouse.products.records.view');
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const page = Math.max(0, Number(query.page) || 0);
    const where = this.productWhere(actor, query);
    const scope = { deletedAt: null, isActive: true, ...this.scope(actor, query.companyId) };
    const [total, rows, registered, stock] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({ where, include: productInclude, orderBy: { name: 'asc' }, skip: page * pageSize, take: pageSize }),
      this.prisma.product.count({ where: scope }),
      this.balances(actor, query.companyId),
    ]);
    const quantity = (status: string) => Number(stock.byCondition.find((item) => item.operationalStatus === status)?.quantity ?? 0);
    return {
      items: rows.map((row) => this.presentProduct(row)),
      total,
      page,
      pageSize,
      indicators: {
        registered,
        newUnits: quantity('NEW'),
        usedUnits: quantity('USED'),
        damagedUnits: quantity('DAMAGED'),
        source: 'confirmed-movements' as const,
      },
    };
  }

  async exportProducts(actor: ActorContext, query: { companyId?: string; q?: string; categoryId?: string; brandId?: string; columns?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'warehouse.products.records.view');
    const rows = await this.prisma.product.findMany({
      where: this.productWhere(actor, query),
      include: productInclude,
      orderBy: { name: 'asc' },
      take: 5000,
    });
    const selected = new Set((query.columns ?? '').split(',').map((item) => item.trim()).filter(Boolean));
    const columns: Array<[string, string, (row: ReturnType<WarehouseService['presentProduct']>) => string]> = [
      ['name', 'Producto', (row) => row.name],
      ['code', 'Código interno', (row) => row.code],
      ['description', 'Descripción', (row) => row.description ?? ''],
      ['category', 'Categoría', (row) => row.subcategoryName ? `${row.categoryName} / ${row.subcategoryName}` : row.categoryName],
      ['brand', 'Marca', (row) => row.brandName ?? 'Genérico/Sin marca'],
      ['model', 'Modelo', (row) => row.model ?? ''],
      ['unit', 'Unidad', (row) => row.unitSymbol],
      ['barcode', 'Código de barras', (row) => row.barcode ?? ''],
      ['minimum', 'Stock mínimo', (row) => row.minimumStock],
      ['serial', 'Control serie', (row) => row.requiresSerial ? 'Sí' : 'No'],
      ['created', 'Creado', (row) => row.createdAt],
      ['updated', 'Actualizado', (row) => row.updatedAt],
      ['observations', 'Observaciones', (row) => row.observations ?? ''],
    ];
    const visible = selected.size > 0 ? columns.filter(([key]) => key === 'name' || selected.has(key)) : columns.filter(([key]) => key !== 'observations');
    const lines = rows.map((row) => this.presentProduct(row)).map((row) => visible.map(([, , value]) => value(row)));
    return [[...visible.map(([, label]) => label)], ...lines].map((line) => line.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(';')).join('\n');
  }

  async saveProduct(actor: ActorContext, input: {
    id?: string; companyId: string; code?: string; name: string; description?: string | null; categoryId: string; subcategoryId?: string | null; brandId?: string | null; brandName?: string | null; model?: string | null; unitId: string; barcode?: string | null; minimumStock?: string | null; initialStock?: string | null; warehouseId?: string | null; requiresSerial?: boolean; observations?: string | null; isActive?: boolean;
  }, meta: RequestMeta) {
    const canEdit = hasPermission(actor, 'warehouse.products.manage', input.companyId)
      || hasPermission(actor, 'mobile.admin.inventory.manage', input.companyId)
      || (Boolean(input.id) && hasPermission(actor, 'mobile.inventory.edit', input.companyId))
      || isGeneralAdministrator(actor);
    if (!canAccessCompany(actor, input.companyId) || !canEdit) {
      throw new AppError('FORBIDDEN', 'No tiene acceso al almacén de esta empresa.', 403);
    }
    await assertMobileAppIfNeeded(this.prisma, actor, input.companyId, ['warehouse.manage']);
    const current = input.id
      ? await this.prisma.product.findFirst({ where: { id: input.id, companyId: input.companyId, deletedAt: null } })
      : null;
    if (input.id && !current) throw new AppError('NOT_FOUND', 'El producto no pertenece a la empresa.', 404);
    const categoryId = await this.resolveProductCategory(input.companyId, input.categoryId, input.subcategoryId);
    const brandId = await this.resolveProductBrand(input.companyId, input.brandId, input.brandName);
    const unit = await this.prisma.unitOfMeasure.findUnique({ where: { id: input.unitId } });
    if (!unit || !unit.isActive) throw new AppError('NOT_FOUND', 'La unidad de medida no está disponible.', 404);
    const minimum = parseStockInteger(input.minimumStock, false);
    const initial = input.id || input.initialStock === undefined || input.initialStock === null
      ? 0
      : parseStockInteger(input.initialStock, true);
    const destinationId = !input.id && initial > 0 ? await this.resolveInitialWarehouse(input.companyId, input.warehouseId) : null;
    const data = {
      companyId: input.companyId,
      name: input.name.trim(),
      description: clean(input.description),
      categoryId,
      brandId,
      model: clean(input.model),
      unitId: input.unitId,
      barcode: input.barcode === undefined ? (current?.barcode ?? null) : clean(input.barcode),
      minimumStock: new Prisma.Decimal(minimum),
      requiresSerial: input.requiresSerial === undefined ? (current?.requiresSerial ?? false) : input.requiresSerial === true,
      observations: clean(input.observations),
      ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
    };
    try {
      if (input.id) {
        const row = await this.prisma.product.update({ where: { id: input.id }, data, include: productInclude });
        await this.audit(meta, actor, 'warehouse.product_updated', row.id, row.companyId, { code: row.code });
        return this.presentProduct(row);
      }
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          const created = await this.prisma.$transaction(async (tx) => {
            const row = await tx.product.create({ data: { ...data, code: await this.nextProductCode(input.companyId) }, include: productInclude });
            if (initial > 0 && destinationId) {
              const movement = await tx.inventoryMovement.create({
                data: {
                  companyId: input.companyId,
                  movementCode: `MOV-${randomBytes(4).toString('hex').toUpperCase()}`,
                  movementType: 'ENTRY',
                  productId: row.id,
                  warehouseDestinationId: destinationId,
                  quantity: new Prisma.Decimal(initial),
                  operationalStatus: 'NEW',
                  status: 'CONFIRMED',
                  registeredByUserId: actor.userId,
                  confirmedAt: new Date(),
                  reason: 'Stock inicial al registrar el producto',
                  reference: row.code,
                },
              });
              return { row, movement };
            }
            return { row, movement: null };
          });
          await this.audit(meta, actor, 'warehouse.product_created', created.row.id, created.row.companyId, { code: created.row.code, initialStock: initial, minimumStock: minimum });
          if (created.movement) {
            await this.audit(meta, actor, 'warehouse.movement_created', created.movement.id, created.row.companyId, { movementCode: created.movement.movementCode, movementType: 'ENTRY', status: 'CONFIRMED', initialStock: true });
          }
          return this.presentProduct(created.row);
        } catch (error) {
          if (attempt < 4 && this.uniqueTargets(error).includes('code') && !this.uniqueTargets(error).includes('barcode')) continue;
          throw error;
        }
      }
      throw new AppError('DUPLICATE_RECORD', 'No se pudo asignar un código interno único.', 409);
    } catch (error) {
      this.rethrowUnique(error, 'Ya existe un producto con ese código de barras en la empresa.');
    }
  }

  async saveProductImage(actor: ActorContext, id: string, file: { buffer: Buffer; mimeType: string; originalName: string }, meta: RequestMeta) {
    const current = await this.productOrThrow(actor, id, 'warehouse.products.manage');
    const mime = detectImage(file.buffer);
    if (!mime || mime !== file.mimeType || file.buffer.length > PRODUCT_IMAGE_LIMIT || file.originalName.length > 180) {
      throw new AppError('INVALID_PHOTO', 'La imagen debe ser JPEG, PNG o WebP de hasta 5 MB.', 400);
    }
    const extension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const relative = path.posix.join('products', current.companyId, current.id, `${randomUUID()}.${extension}`);
    const absolute = this.productFile(relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    try {
      await this.prisma.product.update({ where: { id: current.id }, data: { imagePath: relative } });
    } catch (error) {
      await rm(absolute, { force: true });
      throw error;
    }
    if (current.imagePath) await rm(this.productFile(current.imagePath), { force: true });
    await this.audit(meta, actor, 'warehouse.product_image_updated', current.id, current.companyId, { imageUpdated: true });
    return { hasImage: true };
  }

  async removeProductImage(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.productOrThrow(actor, id, 'warehouse.products.manage');
    if (current.imagePath) await rm(this.productFile(current.imagePath), { force: true });
    await this.prisma.product.update({ where: { id: current.id }, data: { imagePath: null } });
    await this.audit(meta, actor, 'warehouse.product_image_removed', current.id, current.companyId, { imageRemoved: true });
    return { hasImage: false };
  }

  async readProductImage(actor: ActorContext, id: string) {
    const current = await this.productOrThrow(actor, id, 'warehouse.products.records.view');
    if (!current.imagePath) throw new AppError('NOT_FOUND', 'El producto no tiene imagen.', 404);
    const buffer = await readFile(this.productFile(current.imagePath));
    const mime = current.imagePath.endsWith('.png') ? 'image/png' : current.imagePath.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    return { buffer, mimeType: mime };
  }

  async deactivateProduct(actor: ActorContext, id: string, meta: RequestMeta) {
    const product = await this.productOrThrow(actor, id, 'warehouse.products.delete');
    await this.prisma.product.update({ where: { id }, data: { isActive: false, deletedAt: new Date() } });
    await this.audit(meta, actor, 'warehouse.product_deactivated', id, product.companyId, { code: product.code });
    return { status: 'deactivated' as const };
  }

  async listMovements(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, 'warehouse.movements.records.view');
    const rows = await this.prisma.inventoryMovement.findMany({
      where: this.scope(actor, companyId),
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { product: { select: { code: true, name: true } } },
    });
    return rows.map((row) => ({ ...row, quantity: row.quantity.toFixed(2) }));
  }

  async createMovement(actor: ActorContext, input: MovementDraft & {
    companyId: string; productId: string; reference?: string | null; reason?: string | null; observations?: string | null; technicianId?: string | null; taskId?: string | null; deviceId?: string | null; idempotencyKey?: string | null;
  }, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'warehouse.movements.manage');
    const error = movementError(input);
    if (error) throw new AppError('INVALID_MOVEMENT', error, 400);
    if (input.idempotencyKey) {
      const existing = await this.prisma.inventoryMovement.findFirst({ where: { companyId: input.companyId, idempotencyKey: input.idempotencyKey } });
      if (existing) return { ...existing, quantity: existing.quantity.toFixed(2), idempotent: true };
    }
    const product = await this.productOrThrow(actor, input.productId, 'warehouse.movements.manage');
    if (product.companyId !== input.companyId) throw new AppError('COMPANY_MISMATCH', 'El producto pertenece a otra empresa.', 409);
    await this.assertWarehouse(input.companyId, input.originId);
    await this.assertWarehouse(input.companyId, input.destinationId);
    if (input.technicianId) {
      const technician = await this.prisma.employee.findFirst({ where: { id: input.technicianId, companyId: input.companyId, deletedAt: null } });
      if (!technician) throw new AppError('NOT_FOUND', 'El técnico no pertenece a la empresa.', 404);
    }
    const code = `MOV-${randomBytes(4).toString('hex').toUpperCase()}`;
    const confirmed = input.status === 'CONFIRMED';
    const row = await this.prisma.$transaction(async (tx) => {
      if (confirmed) await this.assertStock(tx, input);
      return tx.inventoryMovement.create({
        data: {
          companyId: input.companyId,
          movementCode: code,
          movementType: input.movementType,
          productId: input.productId,
          warehouseOriginId: input.originId,
          warehouseDestinationId: input.destinationId,
          technicianId: input.technicianId ?? null,
          quantity: new Prisma.Decimal(input.quantity.trim()),
          operationalStatus: input.operationalStatus,
          adjustmentSign: input.adjustmentSign,
          reference: clean(input.reference),
          reason: clean(input.reason),
          status: input.status,
          registeredByUserId: actor.userId,
          confirmedAt: confirmed ? new Date() : null,
          observations: clean(input.observations),
          taskId: input.taskId ?? null,
          deviceId: input.deviceId ?? null,
          idempotencyKey: input.idempotencyKey ?? null,
        },
      });
    });
    await this.audit(meta, actor, 'warehouse.movement_created', row.id, row.companyId, { movementCode: row.movementCode, movementType: row.movementType, status: row.status });
    return { ...row, quantity: row.quantity.toFixed(2), idempotent: false };
  }

  async confirmMovement(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.movementOrThrow(actor, id, 'warehouse.movements.manage');
    if (current.status !== 'DRAFT') throw new AppError('INVALID_MOVEMENT', 'Solo se confirma un movimiento en borrador.', 409);
    const draft = this.draft(current, 'CONFIRMED');
    await this.prisma.$transaction(async (tx) => {
      await this.assertStock(tx, { ...draft, companyId: current.companyId, productId: current.productId });
      await tx.inventoryMovement.update({ where: { id }, data: { status: 'CONFIRMED', confirmedAt: new Date() } });
    });
    await this.audit(meta, actor, 'warehouse.movement_confirmed', id, current.companyId, { movementCode: current.movementCode });
    return { status: 'confirmed' as const };
  }

  async voidMovement(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.movementOrThrow(actor, id, 'warehouse.movements.delete');
    if (current.status !== 'CONFIRMED') throw new AppError('INVALID_MOVEMENT', 'Solo se anula un movimiento confirmado.', 409);
    const reverse = stockDeltas(this.draft(current, 'CONFIRMED')).map((delta) => ({ ...delta, deltaCents: -delta.deltaCents }));
    await this.prisma.$transaction(async (tx) => {
      const balances = await this.lockedBalances(tx, current.companyId, current.productId, reverse.map((item) => item.warehouseId), current.operationalStatus as OperationalStatus);
      const projected = projectStock(balances, reverse);
      if (projected.shortage) throw new AppError('NEGATIVE_STOCK', 'Anular este movimiento dejaría existencias negativas.', 409);
      await tx.inventoryMovement.update({ where: { id }, data: { status: 'VOIDED' } });
    });
    await this.audit(meta, actor, 'warehouse.movement_voided', id, current.companyId, { movementCode: current.movementCode });
    return { status: 'voided' as const };
  }

  private async balances(actor: ActorContext, companyId?: string) {
    const movements = await this.prisma.inventoryMovement.findMany({
      where: { ...this.scope(actor, companyId), status: 'CONFIRMED' },
      include: { product: { select: { code: true, name: true, companyId: true, minimumStock: true, categoryId: true, brandId: true } }, origin: { select: { name: true } }, destination: { select: { name: true } } },
    });
    const rows = new Map<string, { companyId: string; productId: string; productCode: string; productName: string; warehouseId: string; warehouseName: string; operationalStatus: string; quantityCents: number; minimumStock: string }>();
    for (const movement of movements) {
      const deltas = stockDeltas(this.draft(movement, 'CONFIRMED'));
      for (const delta of deltas) {
        const key = `${movement.productId}:${delta.warehouseId}:${delta.operationalStatus}`;
        const warehouseName = delta.warehouseId === movement.warehouseOriginId ? movement.origin?.name ?? '' : movement.destination?.name ?? '';
        const found = rows.get(key);
        if (found) found.quantityCents += delta.deltaCents;
        else rows.set(key, {
          companyId: movement.companyId,
          productId: movement.productId,
          productCode: movement.product.code,
          productName: movement.product.name,
          warehouseId: delta.warehouseId,
          warehouseName,
          operationalStatus: delta.operationalStatus,
          quantityCents: delta.deltaCents,
          minimumStock: movement.product.minimumStock.toFixed(2),
        });
      }
    }
    const listed = [...rows.values()].filter((row) => row.quantityCents !== 0).map((row) => ({ ...row, quantity: (row.quantityCents / 100).toFixed(2) }));
    const byWarehouse = [...new Set(listed.map((row) => row.warehouseId))];
    const byCondition = (['NEW', 'USED', 'DAMAGED'] as const).map((status) => ({
      operationalStatus: status,
      quantity: (listed.filter((row) => row.operationalStatus === status).reduce((sum, row) => sum + row.quantityCents, 0) / 100).toFixed(2),
    }));
    return { rows: listed, byWarehouse, byCondition };
  }

  private async belowMinimum(actor: ActorContext, companyId: string | undefined, stock: Awaited<ReturnType<WarehouseService['balances']>>) {
    const products = await this.prisma.product.findMany({
      where: { ...this.scope(actor, companyId), deletedAt: null, isActive: true },
      select: { id: true, code: true, name: true, minimumStock: true, unit: { select: { symbol: true } }, category: { select: { name: true } } },
    });
    return products.flatMap((product) => {
      const cents = Math.round(Number(product.minimumStock) * 100);
      if (cents <= 0) return [];
      const available = stock.rows.filter((row) => row.productId === product.id && row.operationalStatus !== 'DAMAGED').reduce((sum, row) => sum + row.quantityCents, 0);
      if (available >= cents) return [];
      return [{
        productId: product.id,
        code: product.code,
        name: product.name,
        categoryName: product.category.name,
        unitSymbol: product.unit.symbol,
        available: (available / 100).toFixed(2),
        minimumStock: product.minimumStock.toFixed(2),
        deficit: ((cents - available) / 100).toFixed(2),
      }];
    }).sort((left, right) => Number(right.deficit) - Number(left.deficit));
  }

  private async assertStock(tx: Prisma.TransactionClient, input: MovementDraft & { companyId: string; productId: string }) {
    const deltas = stockDeltas({ ...input, status: 'CONFIRMED' });
    const negatives = deltas.filter((delta) => delta.deltaCents < 0);
    if (negatives.length === 0) return;
    const balances = await this.lockedBalances(tx, input.companyId, input.productId, negatives.map((item) => item.warehouseId), input.operationalStatus);
    const projected = projectStock(balances, deltas);
    if (projected.shortage) throw new AppError('NEGATIVE_STOCK', 'La salida supera las existencias disponibles de esa condición.', 409);
  }

  private async lockedBalances(tx: Prisma.TransactionClient, companyId: string, productId: string, warehouseIds: string[], operationalStatus: OperationalStatus): Promise<StockBalance[]> {
    for (const warehouseId of [...new Set(warehouseIds)].sort()) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${companyId}:${productId}:${warehouseId}:${operationalStatus}`}))`;
    }
    const movements = await tx.inventoryMovement.findMany({ where: { companyId, productId, status: 'CONFIRMED', operationalStatus } });
    const balances: StockBalance[] = [];
    for (const movement of movements) {
      for (const delta of stockDeltas(this.draft(movement, 'CONFIRMED'))) {
        const found = balances.find((item) => item.warehouseId === delta.warehouseId && item.operationalStatus === delta.operationalStatus);
        if (found) found.quantityCents += delta.deltaCents;
        else balances.push({ ...delta, quantityCents: delta.deltaCents });
      }
    }
    return balances;
  }

  private draft(row: { movementType: string; quantity: Prisma.Decimal; operationalStatus: string; warehouseOriginId: string | null; warehouseDestinationId: string | null; adjustmentSign: number | null }, status: MovementStatus): MovementDraft {
    return {
      movementType: row.movementType as MovementType,
      status,
      quantity: row.quantity.toFixed(2),
      operationalStatus: row.operationalStatus as OperationalStatus,
      originId: row.warehouseOriginId,
      destinationId: row.warehouseDestinationId,
      adjustmentSign: row.adjustmentSign === 1 || row.adjustmentSign === -1 ? row.adjustmentSign : null,
    };
  }

  private async owned(model: { findFirst: (args: { where: { id: string; companyId: string } }) => Promise<unknown> }, id: string, companyId: string, message: string) {
    const row = await model.findFirst({ where: { id, companyId } });
    if (!row) throw new AppError('NOT_FOUND', message, 404);
  }

  private async assertWarehouse(companyId: string, id: string | null) {
    if (!id) return;
    const warehouse = await this.prisma.warehouse.findFirst({ where: { id, companyId, isActive: true } });
    if (!warehouse) throw new AppError('NOT_FOUND', 'El almacén no pertenece a la empresa o está inactivo.', 404);
  }

  private async resolveInitialWarehouse(companyId: string, warehouseId?: string | null) {
    if (warehouseId) {
      await this.assertWarehouse(companyId, warehouseId);
      return warehouseId;
    }
    const sites = await this.prisma.warehouse.findMany({ where: { companyId, isActive: true }, select: { id: true }, orderBy: { name: 'asc' } });
    if (sites.length === 1) return sites[0]!.id;
    if (sites.length === 0) throw new AppError('INVALID_PRODUCT', 'No hay un almacén activo para registrar el stock inicial.', 400);
    throw new AppError('INVALID_PRODUCT', 'Indique el almacén que recibe el stock inicial.', 400);
  }

  private async productOrThrow(actor: ActorContext, id: string, permission: string) {
    const row = await this.prisma.product.findFirst({ where: { id, deletedAt: null } });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, permission, row.companyId)) {
      throw new AppError('NOT_FOUND', 'El producto no existe.', 404);
    }
    return row;
  }

  private async movementOrThrow(actor: ActorContext, id: string, permission: string) {
    const row = await this.prisma.inventoryMovement.findUnique({ where: { id } });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, permission, row.companyId)) {
      throw new AppError('NOT_FOUND', 'El movimiento no existe.', 404);
    }
    return row;
  }

  private async nextProductCode(companyId: string): Promise<string> {
    const rows = await this.prisma.product.findMany({ where: { companyId, code: { startsWith: 'PRD-' } }, select: { code: true } });
    let max = 0;
    for (const row of rows) {
      const match = /^PRD-(\d+)$/.exec(row.code);
      if (match) max = Math.max(max, Number(match[1]));
    }
    return `PRD-${String(max + 1).padStart(5, '0')}`;
  }

  private async resolveProductBrand(companyId: string, brandId?: string | null, brandName?: string | null): Promise<string | null> {
    const name = brandName?.trim() ?? '';
    if (name) {
      const existing = await this.prisma.brand.findFirst({ where: { companyId, name: { equals: name, mode: 'insensitive' } } });
      if (existing) {
        if (!existing.isActive) await this.prisma.brand.update({ where: { id: existing.id }, data: { isActive: true } });
        return existing.id;
      }
      try {
        const created = await this.prisma.brand.create({ data: { companyId, name } });
        return created.id;
      } catch (error) {
        const duplicate = await this.prisma.brand.findFirst({ where: { companyId, name: { equals: name, mode: 'insensitive' } } });
        if (duplicate) return duplicate.id;
        throw error;
      }
    }
    if (!brandId) return null;
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, companyId, isActive: true } });
    if (!brand) throw new AppError('NOT_FOUND', 'La marca no pertenece a la empresa o no está activa.', 404);
    return brand.id;
  }

  private async resolveProductCategory(companyId: string, categoryId: string, subcategoryId?: string | null): Promise<string> {
    const category = await this.prisma.productCategory.findFirst({ where: { id: categoryId, companyId, isActive: true } });
    if (!category) throw new AppError('NOT_FOUND', 'La categoría no pertenece a la empresa o no está activa.', 404);
    if (!subcategoryId) return category.id;
    const child = await this.prisma.productCategory.findFirst({ where: { id: subcategoryId, companyId, parentId: category.id, isActive: true } });
    if (!child) throw new AppError('INVALID_CATEGORY', 'La subcategoría no corresponde a la categoría seleccionada.', 400);
    return child.id;
  }

  private uniqueTargets(error: unknown): string {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') return '';
    const target = error.meta?.target;
    return Array.isArray(target) ? target.join(' ') : String(target ?? '');
  }

  private productWhere(actor: ActorContext, query: { companyId?: string; q?: string; categoryId?: string; brandId?: string }): Prisma.ProductWhereInput {
    const text = query.q?.trim();
    return {
      deletedAt: null,
      ...this.scope(actor, query.companyId),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.brandId ? { brandId: query.brandId } : {}),
      ...(text ? {
        OR: [
          { code: { contains: text, mode: 'insensitive' } },
          { name: { contains: text, mode: 'insensitive' } },
          { description: { contains: text, mode: 'insensitive' } },
          { model: { contains: text, mode: 'insensitive' } },
          { barcode: { contains: text, mode: 'insensitive' } },
          { brand: { name: { contains: text, mode: 'insensitive' } } },
        ],
      } : {}),
    };
  }

  private presentProduct(row: Prisma.ProductGetPayload<{ include: typeof productInclude }>) {
    const parent = row.category.parent?.name ?? null;
    return {
      id: row.id,
      companyId: row.companyId,
      code: row.code,
      name: row.name,
      description: row.description,
      categoryId: row.categoryId,
      parentCategoryId: row.category.parentId,
      categoryName: parent ?? row.category.name,
      subcategoryName: parent ? row.category.name : null,
      brandId: row.brandId,
      brandName: row.brand?.name ?? null,
      model: row.model,
      unitId: row.unitId,
      unitSymbol: row.unit.symbol,
      unitName: row.unit.name,
      barcode: row.barcode,
      minimumStock: row.minimumStock.toFixed(2),
      requiresSerial: row.requiresSerial,
      observations: row.observations,
      hasImage: Boolean(row.imagePath),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private productFile(relative: string): string {
    const root = path.resolve(this.config.values.companyFilesDir);
    const absolute = path.resolve(root, relative);
    const prefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
    if (absolute !== root && !absolute.startsWith(prefix)) throw new AppError('INVALID_FILE', 'El archivo no es válido.', 400);
    return absolute;
  }

  private scope(actor: ActorContext, companyId?: string) {
    if (companyId) return { companyId };
    if (isGeneralAdministrator(actor)) return {};
    return { companyId: { in: actor.memberships.map((membership) => membership.companyId) } };
  }

  private assert(actor: ActorContext, companyId: string, permission: string | readonly string[]) {
    const codes = typeof permission === 'string' ? [permission] : permission;
    if (!canAccessCompany(actor, companyId) || !codes.some((code) => hasPermission(actor, code, companyId))) {
      throw new AppError('FORBIDDEN', 'No tiene acceso al almacén de esta empresa.', 403);
    }
  }

  private assertManageAny(actor: ActorContext) {
    const allowed = isGeneralAdministrator(actor) || actor.memberships.some((membership) => hasPermission(actor, 'warehouse.products.manage', membership.companyId));
    if (!allowed) throw new AppError('FORBIDDEN', 'No tiene permiso para administrar unidades de medida.', 403);
  }

  private rethrowUnique(error: unknown, message: string): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new AppError('DUPLICATE_RECORD', message, 409);
    throw error;
  }

  private async audit(meta: RequestMeta, actor: ActorContext, action: string, entityId: string, companyId: string | null, values: Prisma.InputJsonValue) {
    await this.prisma.auditLog.create({
      data: { action, entityType: 'warehouse', entityId, companyId, userId: actor.userId, newValues: values, ipAddress: meta.ipAddress, userAgent: meta.userAgent, correlationId: getCorrelationId() ?? null },
    });
  }
}

function parseStockInteger(value: string | null | undefined, required: boolean): number {
  const text = value?.trim() ?? '';
  if (!text) {
    if (required) throw new AppError('INVALID_PRODUCT', 'El stock inicial es obligatorio.', 400);
    return 0;
  }
  if (!/^\d+$/.test(text) && !/^\d+\.0+$/.test(text)) {
    throw new AppError('INVALID_PRODUCT', 'Solo se permiten números enteros iguales o mayores que 0.', 400);
  }
  const amount = Number(text);
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 9_999_999_999) {
    throw new AppError('INVALID_PRODUCT', 'Ingresa una cantidad válida.', 400);
  }
  return amount;
}

function periodStart(period?: string): Date | undefined {
  const days = period === '7' ? 7 : period === '30' ? 30 : 0;
  if (!days) return undefined;
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
}

function clean(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
