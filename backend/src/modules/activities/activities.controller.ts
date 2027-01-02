import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { AppError } from '../../shared/errors/app-error';
import {
  CreateActivityDto,
  PreviewSegmentDto,
  UpdateActivityDto,
  UpdateActivityStatusDto,
} from './activities.dto';
import { ActivitiesService } from './activities.service';

@Controller('activities')
export class ActivitiesController {
  constructor(private readonly activities: ActivitiesService) {}

  @Get()
  @RequirePermission('notifications.view')
  list(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('status') status?: string,
    @Query('q') q?: string,
  ) {
    return this.activities.list(actor(request), { companyId, status, q });
  }

  @Get('areas')
  @RequirePermission('notifications.view')
  areas(@Req() request: AuthenticatedRequest, @Query('companyId') companyId: string) {
    return this.activities.listAreas(actor(request), companyId);
  }

  @Get('inbox')
  @RequirePermission('notifications.view')
  inbox(@Req() request: AuthenticatedRequest) {
    return this.activities.inbox(actor(request));
  }

  @Patch('inbox/:deliveryId/read')
  @RequirePermission('notifications.view')
  markRead(@Param('deliveryId', ParseUUIDPipe) deliveryId: string, @Req() request: AuthenticatedRequest) {
    return this.activities.markInboxRead(actor(request), deliveryId);
  }

  @Get('summary')
  @RequirePermission('notifications.view')
  summary(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.activities.summary(actor(request), companyId);
  }

  @Get('calendar')
  @RequirePermission('notifications.view')
  calendar(
    @Req() request: AuthenticatedRequest,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('companyId') companyId?: string,
    @Query('category') category?: string,
    @Query('q') q?: string,
  ) {
    return this.activities.calendar(actor(request), { from, to, companyId, category, q });
  }

  @Get('search-recipients')
  @RequirePermission('notifications.view')
  searchRecipients(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId: string,
    @Query('type') type: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.activities.searchRecipients(actor(request), {
      companyId,
      type,
      q,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Post('preview-segment')
  @RequirePermission('notifications.view')
  previewSegment(@Body() body: PreviewSegmentDto, @Req() request: AuthenticatedRequest) {
    return this.activities.previewSegment(actor(request), body);
  }

  @Get('whatsapp-sender')
  @RequirePermission('notifications.view', 'notifications.manage')
  whatsappSender(@Req() request: AuthenticatedRequest, @Query('companyId') companyId: string) {
    return this.activities.whatsappSender(actor(request), companyId);
  }

  @Get('modules/:module/records')
  @RequirePermission('notifications.view')
  moduleRecords(
    @Param('module') module: string,
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.activities.searchModuleRecords(actor(request), module, {
      companyId,
      q,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get(':id/deliveries')
  @RequirePermission('notifications.view')
  deliveries(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.activities.deliveries(actor(request), id);
  }

  @Get(':id')
  @RequirePermission('notifications.view')
  get(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.activities.get(actor(request), id);
  }

  @Post()
  @RequirePermission('notifications.manage')
  create(@Body() body: CreateActivityDto, @Req() request: AuthenticatedRequest) {
    return this.activities.create(actor(request), body, meta(request));
  }

  @Patch(':id/status')
  @RequirePermission('notifications.manage')
  status(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateActivityStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.activities.updateStatus(actor(request), id, body, meta(request));
  }

  @Patch(':id')
  @RequirePermission('notifications.manage')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateActivityDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.activities.update(actor(request), id, body, meta(request));
  }

  @Delete(':id')
  @RequirePermission('notifications.manage')
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.activities.remove(actor(request), id, meta(request));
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
