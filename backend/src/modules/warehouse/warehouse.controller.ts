import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { AppError } from '../../shared/errors/app-error';
import { BrandDto, CategoryDto, MovementDto, ProductDto, UnitDto, WarehouseDto } from './warehouse.dto';
import { MovementOutDto, MovementReturnDto } from './warehouse-movements.dto';
import { WarehouseMovementsService } from './warehouse-movements.service';
import { WarehouseService } from './warehouse.service';
import { hasPermission, isGeneralAdministrator } from '../identity/domain/authorization';

@Controller('warehouse')
export class WarehouseController {
  constructor(
    private readonly warehouse: WarehouseService,
    private readonly movements: WarehouseMovementsService,
  ) {}

  @Get('summary')
  @RequirePermission('warehouse.summary.view')
  summary(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string, @Query('period') period?: string) {
    return this.warehouse.summary(actor(request), companyId, period);
  }

  @Get('stock')
  @RequirePermission('warehouse.products.records.view', 'warehouse.summary.view')
  stock(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.warehouse.stock(actor(request), companyId);
  }

  @Get('categories')
  @RequirePermission('warehouse.products.records.view', 'warehouse.products.view')
  categories(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.warehouse.listCategories(actor(request), companyId);
  }

  @Post('categories')
  @RequirePermission('warehouse.products.manage')
  saveCategory(@Body() body: CategoryDto, @Req() request: AuthenticatedRequest) {
    return this.warehouse.saveCategory(actor(request), body, meta(request));
  }

  @Get('brands')
  @RequirePermission('warehouse.products.records.view', 'warehouse.products.view')
  brands(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.warehouse.listBrands(actor(request), companyId);
  }

  @Post('brands')
  @RequirePermission('warehouse.products.manage')
  saveBrand(@Body() body: BrandDto, @Req() request: AuthenticatedRequest) {
    return this.warehouse.saveBrand(actor(request), body, meta(request));
  }

  @Get('units')
  @RequirePermission('warehouse.products.records.view', 'warehouse.products.view', 'warehouse.movements.records.view')
  units() {
    return this.warehouse.listUnits();
  }

  @Post('units')
  @RequirePermission('warehouse.products.manage')
  saveUnit(@Body() body: UnitDto, @Req() request: AuthenticatedRequest) {
    return this.warehouse.saveUnit(actor(request), body, meta(request));
  }

  @Get('sites')
  @RequirePermission('warehouse.products.records.view', 'warehouse.movements.records.view', 'warehouse.products.view', 'warehouse.movements.view', 'mobile.inventory.read', 'mobile.admin.inventory.view', 'mobile.admin.inventory.manage')
  sites(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.warehouse.listWarehouses(actor(request), companyId);
  }

  @Post('sites')
  @RequirePermission('warehouse.products.manage', 'warehouse.movements.manage')
  saveSite(@Body() body: WarehouseDto, @Req() request: AuthenticatedRequest) {
    return this.warehouse.saveWarehouse(actor(request), body, meta(request));
  }

  @Get('products')
  @RequirePermission('warehouse.products.records.view')
  products(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string, @Query('q') q?: string, @Query('categoryId') categoryId?: string, @Query('brandId') brandId?: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.warehouse.listProducts(actor(request), { companyId, q, categoryId, brandId, page, pageSize });
  }

  @Get('products/search')
  @RequirePermission('warehouse.movements.records.view', 'warehouse.products.records.view', 'warehouse.movements.manage', 'mobile.inventory.read', 'mobile.inventory.exit', 'mobile.admin.inventory.view', 'mobile.admin.inventory.manage')
  searchProducts(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string, @Query('warehouseId') warehouseId?: string, @Query('q') q?: string) {
    return this.movements.searchProducts(actor(request), { companyId, warehouseId, q });
  }

  @Get('staff')
  @RequirePermission('warehouse.movements.records.view', 'warehouse.movements.manage', 'mobile.inventory.read', 'mobile.inventory.exit', 'mobile.admin.inventory.view', 'mobile.admin.inventory.manage')
  staff(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string, @Query('q') q?: string) {
    return this.movements.searchStaff(actor(request), { companyId, q });
  }

  @Get('products/export')
  @RequirePermission('warehouse.products.records.view')
  async exportProducts(@Req() request: AuthenticatedRequest, @Res() reply: FastifyReply, @Query('companyId') companyId?: string, @Query('q') q?: string, @Query('categoryId') categoryId?: string, @Query('brandId') brandId?: string, @Query('columns') columns?: string) {
    const csv = await this.warehouse.exportProducts(actor(request), { companyId, q, categoryId, brandId, columns });
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', 'attachment; filename="productos.csv"');
    reply.header('Cache-Control', 'private, no-store');
    return reply.send(`\uFEFF${csv}`);
  }

  @Post('products/:id/image')
  @RequirePermission('warehouse.products.manage')
  async productImage(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest & FastifyRequest) {
    const file = await request.file();
    if (!file) throw new AppError('INVALID_PHOTO', 'Seleccione una imagen.', 400);
    return this.warehouse.saveProductImage(actor(request), id, { buffer: await file.toBuffer(), mimeType: file.mimetype, originalName: file.filename }, meta(request));
  }

  @Delete('products/:id/image')
  @RequirePermission('warehouse.products.manage')
  removeProductImage(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.warehouse.removeProductImage(actor(request), id, meta(request));
  }

  @Get('products/:id/image')
  @RequirePermission('warehouse.products.records.view')
  async readProductImage(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest, @Res() reply: FastifyReply) {
    const file = await this.warehouse.readProductImage(actor(request), id);
    reply.header('Content-Type', file.mimeType);
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(file.buffer);
  }

  @Post('products')
  @RequirePermission('warehouse.products.manage', 'mobile.inventory.edit', 'mobile.admin.inventory.manage')
  saveProduct(@Body() body: ProductDto, @Req() request: AuthenticatedRequest) {
    return this.warehouse.saveProduct(actor(request), body, meta(request));
  }

  @Delete('products/:id')
  @RequirePermission('warehouse.products.delete')
  deactivateProduct(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.warehouse.deactivateProduct(actor(request), id, meta(request));
  }

  @Get('movements')
  @RequirePermission('warehouse.movements.records.view')
  listKardex(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.warehouse.listMovements(actor(request), companyId);
  }

  @Get('movements/indicators')
  @RequirePermission('warehouse.movements.records.view', 'warehouse.movements.view', 'mobile.inventory.read', 'mobile.admin.inventory.view', 'mobile.admin.inventory.manage')
  indicators(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string, @Query('warehouseId') warehouseId?: string) {
    return this.movements.indicators(actor(request), { companyId, warehouseId });
  }

  @Get('movements/registrars')
  @RequirePermission('warehouse.movements.records.view', 'warehouse.movements.view', 'mobile.inventory.read', 'mobile.admin.inventory.view', 'mobile.admin.inventory.manage')
  registrars(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.movements.registrars(actor(request), { companyId });
  }

  @Get('movements/documents')
  @RequirePermission('warehouse.movements.records.view', 'warehouse.movements.view', 'mobile.inventory.read', 'mobile.admin.inventory.view', 'mobile.admin.inventory.manage')
  listDocuments(@Req() request: AuthenticatedRequest, @Query() query: Record<string, string | undefined>) {
    return this.movements.list(actor(request), query);
  }

  @Get('movements/documents/:id')
  @RequirePermission('warehouse.movements.records.view', 'warehouse.movements.view', 'mobile.inventory.read', 'mobile.admin.inventory.view', 'mobile.admin.inventory.manage')
  getDocument(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.movements.get(actor(request), id);
  }

  @Get('movements/out/pending-returns')
  @RequirePermission('warehouse.movements.records.view', 'warehouse.movements.manage', 'mobile.inventory.read', 'mobile.inventory.entry', 'mobile.admin.inventory.view', 'mobile.admin.inventory.manage')
  pendingReturns(@Req() request: AuthenticatedRequest, @Query() query: Record<string, string | undefined>) {
    return this.movements.pendingReturns(actor(request), query);
  }

  @Get('movements/out/:id/returnable-items')
  @RequirePermission('warehouse.movements.records.view', 'warehouse.movements.manage', 'mobile.inventory.read', 'mobile.inventory.entry', 'mobile.admin.inventory.view', 'mobile.admin.inventory.manage')
  returnableItems(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.movements.returnableItems(actor(request), id);
  }

  @Post('movements/out')
  @RequirePermission('warehouse.movements.manage', 'mobile.inventory.exit', 'mobile.admin.inventory.manage')
  createOut(@Body() body: MovementOutDto, @Req() request: AuthenticatedRequest) {
    const current = actor(request);
    const origin = resolveOrigin(current, body.companyId, body.origin, 'mobile.inventory.exit');
    return this.movements.createOut(current, { ...body, origin }, meta(request), hasPermission(current, 'warehouse.movements.manage', body.companyId) || isGeneralAdministrator(current));
  }

  @Post('movements/in/returns')
  @RequirePermission('warehouse.movements.manage', 'mobile.inventory.entry', 'mobile.admin.inventory.manage')
  createReturn(@Body() body: MovementReturnDto, @Req() request: AuthenticatedRequest) {
    const current = actor(request);
    const origin = resolveOrigin(current, body.companyId, body.origin, 'mobile.inventory.entry');
    return this.movements.createReturn(current, { ...body, origin }, meta(request), hasPermission(current, 'warehouse.movements.manage', body.companyId) || isGeneralAdministrator(current));
  }

  @Post('movements/documents/:id/confirm')
  @RequirePermission('warehouse.movements.manage')
  confirmDocument(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.movements.confirm(actor(request), id, meta(request));
  }

  @Post('movements/documents/:id/void')
  @RequirePermission('warehouse.movements.delete')
  voidDocument(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.movements.voidDocument(actor(request), id, meta(request));
  }

  @Post('movements')
  @RequirePermission('warehouse.movements.manage')
  createMovement(@Body() body: MovementDto, @Req() request: AuthenticatedRequest) {
    return this.warehouse.createMovement(actor(request), {
      ...body,
      originId: body.originId ?? null,
      destinationId: body.destinationId ?? null,
      adjustmentSign: body.adjustmentSign ?? null,
    }, meta(request));
  }

  @Post('movements/:id/confirm')
  @RequirePermission('warehouse.movements.manage')
  confirm(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.warehouse.confirmMovement(actor(request), id, meta(request));
  }

  @Post('movements/:id/void')
  @RequirePermission('warehouse.movements.delete')
  voidMovement(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.warehouse.voidMovement(actor(request), id, meta(request));
  }
}

function actor(request: AuthenticatedRequest) {
  if (!request.actor) throw new AppError('UNAUTHENTICATED', 'Debe iniciar sesión.', 401);
  return request.actor;
}

function resolveOrigin(current: ReturnType<typeof actor>, companyId: string, requested: 'WEB' | 'MOBILE' | undefined, mobilePermission: string): 'WEB' | 'MOBILE' {
  if (hasPermission(current, 'warehouse.movements.manage', companyId) || isGeneralAdministrator(current)) {
    return requested === 'MOBILE' ? 'MOBILE' : 'WEB';
  }
  if (hasPermission(current, mobilePermission, companyId) || hasPermission(current, 'mobile.admin.inventory.manage', companyId)) return 'MOBILE';
  return 'WEB';
}

function meta(request: AuthenticatedRequest) {
  return {
    ipAddress: normalizeIp(request.ip),
    userAgent: normalizeUserAgent(typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : undefined),
  };
}
