import { Body, Controller, Get, Put, Query, Req } from '@nestjs/common';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { AppError } from '../../shared/errors/app-error';
import { SaveReceiptAutomationDto } from './receipt-automation.dto';
import { ReceiptAutomationService } from './receipt-automation.service';

@Controller()
export class ReceiptAutomationController {
  constructor(private readonly automation: ReceiptAutomationService) {}

  @Get('collections/receipt-automation')
  @RequirePermission('collections.manage')
  get(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string, @Query('period') period?: string) {
    if (!companyId) throw new AppError('INVALID_QUERY', 'Selecciona la empresa.', 400);
    if (!period) throw new AppError('INVALID_QUERY', 'Selecciona el periodo.', 400);
    return this.automation.get(actor(request), companyId, period);
  }

  @Put('collections/receipt-automation')
  @RequirePermission('collections.manage')
  save(@Body() body: SaveReceiptAutomationDto, @Req() request: AuthenticatedRequest) {
    return this.automation.save(actor(request), body, meta(request));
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
