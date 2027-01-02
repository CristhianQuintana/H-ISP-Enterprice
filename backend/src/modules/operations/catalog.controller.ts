import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { AppError } from '../../shared/errors/app-error';
import { CatalogServiceDto } from './catalog.dto';
import { CatalogService } from './catalog.service';

@Controller('catalog/services')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('summary')
  @RequirePermission('services.view', 'services.records.view')
  summary(@Req() request: AuthenticatedRequest) {
    return this.catalog.summary(actor(request));
  }

  @Get('available-for-contract')
  @RequirePermission('services.view', 'services.manage', 'customers.view', 'customers.manage')
  available(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('segment') segment?: string,
  ) {
    return this.catalog.availableForContract(actor(request), { companyId, segment });
  }

  @Get()
  @RequirePermission('services.records.view', 'services.view')
  list(
    @Req() request: AuthenticatedRequest,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.catalog.list(actor(request), { q, status, category, page, pageSize });
  }

  @Get(':id')
  @RequirePermission('services.records.view', 'services.view')
  get(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.catalog.get(actor(request), id);
  }

  @Post()
  @RequirePermission('services.manage')
  create(@Body() body: CatalogServiceDto, @Req() request: AuthenticatedRequest) {
    return this.catalog.create(actor(request), body, meta(request));
  }

  @Patch(':id/activate')
  @RequirePermission('services.manage')
  activate(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.catalog.setActive(actor(request), id, true, meta(request));
  }

  @Patch(':id/deactivate')
  @RequirePermission('services.manage')
  deactivate(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.catalog.setActive(actor(request), id, false, meta(request));
  }

  @Patch(':id')
  @RequirePermission('services.manage')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: CatalogServiceDto, @Req() request: AuthenticatedRequest) {
    return this.catalog.update(actor(request), id, body, meta(request));
  }

  @Delete(':id')
  @RequirePermission('services.delete')
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.catalog.remove(actor(request), id, meta(request));
  }
}

function actor(request: AuthenticatedRequest) {
  if (!request.actor) throw new AppError('UNAUTHENTICATED', 'Debe iniciar sesión.', 401);
  return request.actor;
}

function meta(request: AuthenticatedRequest) {
  return {
    ipAddress: normalizeIp(request.ip),
    userAgent: normalizeUserAgent(typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : undefined),
  };
}
