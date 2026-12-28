import '@fastify/multipart';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppError } from '../../../shared/errors/app-error';
import { OrganizationalAreasService } from '../application/organizational-areas.service';
import { normalizeIp, normalizeUserAgent } from '../infrastructure/identity.repository';
import { RequirePermission } from './access.decorator';
import type { AuthenticatedRequest } from './session.guard';

@Controller('organizational-areas')
export class OrganizationalAreasController {
  constructor(private readonly service: OrganizationalAreasService) {}

  @Get()
  @RequirePermission('companies.view')
  list(@Req() request: AuthenticatedRequest, @Query() query: Record<string, unknown>) {
    return this.service.list(actor(request), query);
  }

  @Get('summary')
  @RequirePermission('companies.view')
  summary(@Req() request: AuthenticatedRequest) {
    return this.service.summary(actor(request));
  }

  @Get('companies')
  @RequirePermission('companies.view')
  companies(@Req() request: AuthenticatedRequest, @Query() query: Record<string, unknown>) {
    return this.service.searchCompanies(actor(request), query);
  }

  @Get('employees')
  @RequirePermission('companies.manage')
  employees(@Req() request: AuthenticatedRequest, @Query() query: Record<string, unknown>) {
    return this.service.searchEmployees(actor(request), query);
  }

  @Get(':id/cover')
  @RequirePermission('companies.view', 'staff.view')
  async readCover(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.service.readCover(actor(request), id);
    reply.header('Content-Type', file.mimeType);
    reply.header('Cache-Control', 'private, max-age=86400');
    reply.header('X-Content-Type-Options', 'nosniff');
    if (file.updatedAt) reply.header('ETag', `"${file.updatedAt.toISOString()}"`);
    return reply.send(file.buffer);
  }

  @Post(':id/cover')
  @RequirePermission('companies.manage')
  async saveCover(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest & FastifyRequest) {
    const file = await request.file();
    if (!file) throw new AppError('INVALID_COVER', 'Seleccione una imagen de portada.', 400);
    const buffer = await file.toBuffer();
    return this.service.saveCover(actor(request), id, { buffer, mimeType: file.mimetype, originalName: file.filename }, meta(request));
  }

  @Delete(':id/cover')
  @RequirePermission('companies.manage')
  removeCover(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.service.removeCover(actor(request), id, meta(request));
  }

  @Get(':id')
  @RequirePermission('companies.view')
  detail(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.service.detail(actor(request), id);
  }

  @Post()
  @RequirePermission('companies.manage')
  create(@Body() body: unknown, @Req() request: AuthenticatedRequest) {
    return this.service.save(actor(request), null, body, meta(request));
  }

  @Put(':id')
  @RequirePermission('companies.manage')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown, @Req() request: AuthenticatedRequest) {
    return this.service.save(actor(request), id, body, meta(request));
  }

  @Patch(':id/status')
  @RequirePermission('companies.manage')
  status(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown, @Req() request: AuthenticatedRequest) {
    return this.service.changeStatus(actor(request), id, body, meta(request));
  }
}

function actor(request: AuthenticatedRequest) {
  if (!request.actor) throw new AppError('UNAUTHENTICATED', 'Debe iniciar sesión.', 401);
  return request.actor;
}

function meta(request: AuthenticatedRequest) {
  return {
    ipAddress: normalizeIp(request.ip),
    userAgent: normalizeUserAgent(request.headers['user-agent']),
  };
}
