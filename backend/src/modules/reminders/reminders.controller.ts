import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { AppError } from '../../shared/errors/app-error';
import { RecipientCountDto, ReminderDto, ReminderPreviewDto, ReminderStatusDto } from './reminders.dto';
import { RemindersService } from './reminders.service';

@Controller()
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}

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
  ) {
    return this.reminders.list(actor(request), { q, status, companyId });
  }

  @Post('reminders')
  @RequirePermission('reminders.manage', 'customers.manage')
  create(@Body() body: ReminderDto, @Req() request: AuthenticatedRequest) {
    return this.reminders.create(actor(request), body, meta(request));
  }

  @Post('reminders/preview')
  @RequirePermission('reminders.view', 'customers.view')
  preview(@Body() body: ReminderPreviewDto, @Req() request: AuthenticatedRequest) {
    return this.reminders.preview(actor(request), body);
  }

  @Get('reminders/:id')
  @RequirePermission('reminders.view', 'customers.view')
  get(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.reminders.get(actor(request), id);
  }

  @Patch('reminders/:id')
  @RequirePermission('reminders.manage', 'customers.manage')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: ReminderDto, @Req() request: AuthenticatedRequest) {
    return this.reminders.update(actor(request), id, body, meta(request));
  }

  @Patch('reminders/:id/status')
  @RequirePermission('reminders.manage', 'customers.manage')
  status(@Param('id', ParseUUIDPipe) id: string, @Body() body: ReminderStatusDto, @Req() request: AuthenticatedRequest) {
    return this.reminders.setStatus(actor(request), id, body.status, meta(request));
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
