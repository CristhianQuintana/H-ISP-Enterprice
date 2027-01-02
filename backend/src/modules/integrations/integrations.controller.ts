import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { AppError } from '../../shared/errors/app-error';
import { normalizeIp, normalizeUserAgent, type RequestMeta } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { CreateWhatsAppPairingDto, UpdateWhatsAppConnectionDto } from './integrations.dto';
import { IntegrationsService } from './integrations.service';

@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly integrations: IntegrationsService) {}

  @Get('summary')
  @RequirePermission('integrations.view', 'integrations.manage')
  summary(@Req() request: AuthenticatedRequest) {
    return this.integrations.summary(actor(request));
  }

  @Get('catalog')
  @RequirePermission('integrations.view', 'integrations.manage')
  catalog(@Req() request: AuthenticatedRequest) {
    return this.integrations.catalog(actor(request));
  }

  @Get('whatsapp')
  @RequirePermission('integrations.view', 'integrations.manage')
  list(
    @Req() request: AuthenticatedRequest,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('companyId') companyId?: string,
  ) {
    return this.integrations.list(actor(request), { search, status, companyId });
  }

  @Get('whatsapp/:id')
  @RequirePermission('integrations.view', 'integrations.manage')
  get(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.integrations.get(actor(request), id);
  }

  @Patch('whatsapp/:id')
  @RequirePermission('integrations.manage')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateWhatsAppConnectionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.integrations.update(actor(request), id, body, meta(request));
  }

  @Get('whatsapp/:id/pairing-status')
  @RequirePermission('integrations.view', 'integrations.manage')
  pairingStatus(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.integrations.pairingStatus(actor(request), id);
  }

  @Post('whatsapp/pairing')
  @RequirePermission('integrations.manage')
  startPairing(@Body() body: CreateWhatsAppPairingDto, @Req() request: AuthenticatedRequest) {
    return this.integrations.startPairing(actor(request), body, meta(request));
  }

  @Post('whatsapp/:id/pairing')
  @RequirePermission('integrations.manage')
  completePairing(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.integrations.completePairing(actor(request), id);
  }

  @Post('whatsapp/:id/pairing/cancel')
  @RequirePermission('integrations.manage')
  cancelPairing(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.integrations.cancelPairing(actor(request), id, meta(request));
  }

  @Post('whatsapp/:id/reconnect')
  @RequirePermission('integrations.manage')
  reconnect(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.integrations.reconnect(actor(request), id, meta(request));
  }

  @Post('whatsapp/:id/disconnect')
  @RequirePermission('integrations.manage')
  disconnect(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.integrations.disconnect(actor(request), id, meta(request));
  }

  @Delete('whatsapp/:id')
  @RequirePermission('integrations.delete')
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.integrations.remove(actor(request), id, meta(request));
  }
}

function actor(request: AuthenticatedRequest) {
  if (!request.actor) throw new AppError('UNAUTHENTICATED', 'Debe iniciar sesión.', 401);
  return request.actor;
}

function meta(request: AuthenticatedRequest): RequestMeta {
  return {
    ipAddress: normalizeIp(request.ip),
    userAgent: normalizeUserAgent(request.headers['user-agent']),
    client: request.headers['x-hisp-client'] === 'mobile' ? 'mobile' : 'web',
  };
}
