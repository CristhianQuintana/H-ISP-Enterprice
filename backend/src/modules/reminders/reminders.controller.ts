import '@fastify/multipart';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { AppError } from '../../shared/errors/app-error';
import { RecipientCountDto, ReminderDto, ReminderPreviewDto, ReminderStatusDto } from './reminders.dto';
import { RemindersDispatcher } from './reminders.dispatcher';
import { RemindersService } from './reminders.service';

@Controller()
export class RemindersController {
  constructor(
    private readonly reminders: RemindersService,
    private readonly dispatcher: RemindersDispatcher,
  ) {}

  @Get('reminders/metrics')
  @RequirePermission('reminders.view', 'customers.view')
  metrics(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.reminders.metrics(actor(request), companyId);
  }

  @Get('reminders/events')
  @RequirePermission('reminders.view', 'customers.view')
  events() {
    return this.reminders.events();
  }

  @Get('reminders/lookups')
  @RequirePermission('reminders.view', 'customers.view')
  lookups(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.reminders.lookups(actor(request), companyId);
  }

  @Get('reminders/recipients/search')
  @RequirePermission('reminders.view', 'customers.view')
  recipientSearch(
    @Req() request: AuthenticatedRequest,
    @Query('q') q?: string,
    @Query('customerType') customerType?: string,
    @Query('status') status?: string,
    @Query('district') district?: string,
    @Query('companyId') companyId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.reminders.recipientSearch(actor(request), { q, customerType, status, district, companyId, page, pageSize });
  }

  @Post('reminders/recipients/count')
  @RequirePermission('reminders.view', 'customers.view')
  recipientCount(@Body() body: RecipientCountDto, @Req() request: AuthenticatedRequest) {
    return this.reminders.recipientCount(actor(request), body);
  }

  @Get('reminders')
  @RequirePermission('reminders.view', 'customers.view')
  list(
    @Req() request: AuthenticatedRequest,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('companyId') companyId?: string,
    @Query('kind') kind?: string,
  ) {
    return this.reminders.list(actor(request), { q, status, companyId, kind });
  }

  @Post('reminders')
  @RequirePermission('reminders.manage', 'customers.manage')
  async create(@Body() body: ReminderDto, @Req() request: AuthenticatedRequest) {
    const created = await this.reminders.create(actor(request), body, meta(request));
    if (created.status === 'PENDING_SEND') void this.dispatcher.runNow();
    return this.reminders.get(actor(request), created.id);
  }

  @Post('reminders/preview')
  @RequirePermission('reminders.view', 'customers.view')
  preview(@Body() body: ReminderPreviewDto, @Req() request: AuthenticatedRequest) {
    return this.reminders.preview(actor(request), body);
  }

  @Get('reminders/:id/history')
  @RequirePermission('reminders.view', 'customers.view')
  history(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.reminders.history(actor(request), id);
  }

  @Get('reminders/:id/progress')
  @RequirePermission('reminders.view', 'customers.view')
  progress(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.reminders.progress(actor(request), id);
  }

  @Get('reminders/:id')
  @RequirePermission('reminders.view', 'customers.view')
  get(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.reminders.get(actor(request), id);
  }

  @Post('reminders/:id/image')
  @RequirePermission('reminders.manage', 'customers.manage')
  async uploadImage(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest & FastifyRequest) {
    const file = await request.file();
    if (!file) throw new AppError('INVALID_FILE', 'Seleccione una imagen.', 400);
    return this.reminders.saveImage(actor(request), id, { buffer: await file.toBuffer(), mimeType: file.mimetype, originalName: file.filename }, meta(request));
  }

  @Get('reminders/:id/image')
  @RequirePermission('reminders.view', 'customers.view')
  async readImage(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest, @Res() reply: FastifyReply) {
    const file = await this.reminders.readImage(actor(request), id);
    reply.header('Content-Type', file.mimeType);
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(file.buffer);
  }

  @Delete('reminders/:id/image')
  @RequirePermission('reminders.manage', 'customers.manage')
  removeImage(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.reminders.removeImage(actor(request), id, meta(request));
  }

  @Patch('reminders/:id')
  @RequirePermission('reminders.manage', 'customers.manage')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() body: ReminderDto, @Req() request: AuthenticatedRequest) {
    const updated = await this.reminders.update(actor(request), id, body, meta(request));
    if (updated.status === 'PENDING_SEND') void this.dispatcher.runNow();
    return this.reminders.get(actor(request), id);
  }

  @Patch('reminders/:id/status')
  @RequirePermission('reminders.manage', 'customers.manage')
  async status(@Param('id', ParseUUIDPipe) id: string, @Body() body: ReminderStatusDto, @Req() request: AuthenticatedRequest) {
    const updated = await this.reminders.setStatus(actor(request), id, body.status, meta(request));
    if (updated.status === 'PENDING_SEND') void this.dispatcher.runNow();
    return this.reminders.get(actor(request), id);
  }

  @Delete('reminders/:id')
  @RequirePermission('reminders.manage', 'customers.manage')
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.reminders.remove(actor(request), id, meta(request));
  }

  @Post('reminders/:id/duplicate')
  @RequirePermission('reminders.manage', 'customers.manage')
  duplicate(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.reminders.duplicate(actor(request), id, meta(request));
  }

  @Get('whatsapp/sessions')
  @RequirePermission('reminders.view', 'customers.view')
  sessions(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.reminders.sessions(actor(request), companyId);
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
