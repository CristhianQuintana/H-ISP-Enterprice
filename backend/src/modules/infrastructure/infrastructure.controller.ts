import '@fastify/multipart';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { AppError } from '../../shared/errors/app-error';
import {
  GeocodeAddressDto,
  NetworkNodeDto,
  NetworkNodeStatusDto,
  NetworkNodeUpdateDto,
  ReverseGeocodeDto,
} from './infrastructure.dto';
import { InfrastructureService } from './infrastructure.service';

@Controller()
export class InfrastructureController {
  constructor(private readonly infrastructure: InfrastructureService) {}

  @Post('maps/geocode')
  @RequirePermission(
    'network_nodes.view',
    'network_nodes.manage',
    'customers.view',
    'customers.manage',
    'tasks.view',
    'tasks.manage',
  )
  geocode(@Body() body: GeocodeAddressDto, @Req() request: AuthenticatedRequest) {
    return this.infrastructure.geocode(actor(request), body.address, {
      district: body.district,
      province: body.province,
      department: body.department,
    });
  }

  @Post('maps/suggest')
  @RequirePermission(
    'network_nodes.view',
    'network_nodes.manage',
    'customers.view',
    'customers.manage',
    'tasks.view',
    'tasks.manage',
  )
  suggest(@Body() body: GeocodeAddressDto, @Req() request: AuthenticatedRequest) {
    return this.infrastructure.suggest(actor(request), body.address, {
      district: body.district,
      province: body.province,
      department: body.department,
    });
  }

  @Post('maps/reverse-geocode')
  @RequirePermission(
    'network_nodes.view',
    'network_nodes.manage',
    'customers.view',
    'customers.manage',
    'tasks.view',
    'tasks.manage',
  )
  reverseGeocode(@Body() body: ReverseGeocodeDto, @Req() request: AuthenticatedRequest) {
    return this.infrastructure.reverseGeocode(actor(request), body.latitude, body.longitude);
  }

  @Get('network-nodes/summary')
  @RequirePermission('network.summary.view')
  summary(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.infrastructure.summary(actor(request), companyId);
  }

  @Get('network-nodes/export')
  @RequirePermission('network_nodes.records.view')
  async exportNodes(
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
  ) {
    const file = await this.infrastructure.exportNetworkNodes(actor(request), {
      companyId,
      q,
      status: status || undefined,
      type: type || undefined,
    });
    return reply
      .header('Content-Type', file.mimeType)
      .header('Content-Disposition', `attachment; filename="${file.fileName.replace(/"/g, '')}"`)
      .header('Content-Length', String(file.buffer.length))
      .header('Cache-Control', 'private, no-store')
      .send(file.buffer);
  }

  @Get('network-nodes')
  @RequirePermission('network_nodes.records.view')
  list(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.infrastructure.listNetworkNodes(actor(request), {
      companyId,
      q,
      status: status || undefined,
      type: type || undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
      sortBy,
      sortOrder,
    });
  }

  @Get('network-nodes/:id')
  @RequirePermission('network_nodes.records.view')
  detail(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.infrastructure.getNetworkNode(actor(request), id);
  }

  @Post('network-nodes')
  @RequirePermission('network_nodes.manage')
  create(@Body() body: NetworkNodeDto, @Req() request: AuthenticatedRequest) {
    return this.infrastructure.createNetworkNode(actor(request), body, meta(request));
  }

  @Patch('network-nodes/:id')
  @RequirePermission('network_nodes.manage')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: NetworkNodeUpdateDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.infrastructure.updateNetworkNode(actor(request), id, body, meta(request));
  }

  @Patch('network-nodes/:id/status')
  @RequirePermission('network_nodes.manage')
  changeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: NetworkNodeStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.infrastructure.changeStatus(actor(request), id, body, meta(request));
  }

  @Delete('network-nodes/:id')
  @RequirePermission('network_nodes.delete')
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.infrastructure.deleteNetworkNode(actor(request), id, meta(request));
  }

  @Post('network-nodes/:id/photo')
  @RequirePermission('network_nodes.manage')
  async primaryPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest & FastifyRequest,
  ) {
    const file = await request.file();
    if (!file) throw new AppError('INVALID_FILE', 'Seleccione una imagen.', 400);
    return this.infrastructure.savePrimaryPhoto(
      actor(request),
      id,
      { buffer: await file.toBuffer(), mimeType: file.mimetype, originalName: file.filename },
      meta(request),
    );
  }

  @Get('network-nodes/:id/photo')
  @RequirePermission('network_nodes.records.view')
  async readPrimaryPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.infrastructure.readPrimaryPhoto(actor(request), id);
    reply.header('Content-Type', file.mimeType);
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(file.buffer);
  }

  @Post('network-nodes/:id/media')
  @RequirePermission('network_nodes.manage')
  async addMedia(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest & FastifyRequest,
  ) {
    const file = await request.file();
    if (!file) throw new AppError('INVALID_FILE', 'Seleccione una imagen.', 400);
    return this.infrastructure.addMedia(
      actor(request),
      id,
      { buffer: await file.toBuffer(), mimeType: file.mimetype, originalName: file.filename },
      meta(request),
    );
  }

  @Get('network-nodes/:id/media/:mediaId')
  @RequirePermission('network_nodes.records.view')
  async readMedia(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.infrastructure.readMedia(actor(request), id, mediaId);
    reply.header('Content-Type', file.mimeType);
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(file.buffer);
  }

  @Delete('network-nodes/:id/media/:mediaId')
  @RequirePermission('network_nodes.manage')
  removeMedia(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.infrastructure.removeMedia(actor(request), id, mediaId, meta(request));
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
