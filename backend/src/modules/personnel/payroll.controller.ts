import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { AppError } from '../../shared/errors/app-error';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { CashBoxExportDto, PayrollPayDto, PayrollSettlementDto, SettlementExportDto } from './payroll.dto';
import { PayrollService } from './payroll.service';

@Controller('payroll')
export class PayrollController {
  constructor(private readonly payroll: PayrollService) {}

  @Get('settlements')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  list(@Req() request: AuthenticatedRequest, @Query() query: Record<string, string | undefined>) {
    return this.payroll.list(actor(request), query);
  }

  @Get('settlement-periods')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  periods(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.payroll.settlementPeriods(actor(request), companyId);
  }

  @Get('indicators')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  indicators(@Req() request: AuthenticatedRequest, @Query() query: Record<string, string | undefined>) {
    return this.payroll.indicators(actor(request), query);
  }

  @Get('employees')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  employees(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
  ) {
    return this.payroll.searchEmployees(actor(request), { companyId, q });
  }

  @Get('employees/:id/profile')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  employeeProfile(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('periodYear') periodYear: string | undefined,
    @Query('periodMonth') periodMonth: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payroll.employeeProfile(actor(request), id, periodYear, periodMonth);
  }

  @Get('employees/:id/photo')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  async employeePhoto(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest, @Res() reply: FastifyReply) {
    const file = await this.payroll.employeePhoto(actor(request), id);
    reply.header('Content-Type', file.mimeType);
    reply.header('Cache-Control', 'private, no-store');
    return reply.send(file.buffer);
  }

  @Post('settlements-export/preview')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  previewSettlements(@Body() body: SettlementExportDto, @Req() request: AuthenticatedRequest) {
    return this.payroll.previewSettlementsExport(actor(request), body);
  }

  @Post('settlements-export/xlsx')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  async exportSettlements(@Body() body: SettlementExportDto, @Req() request: AuthenticatedRequest, @Res() reply: FastifyReply) {
    const file = await this.payroll.exportSettlementsXlsx(actor(request), body, meta(request));
    return sendFile(reply, file);
  }

  @Get('settlements/:id')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  get(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.payroll.get(actor(request), id);
  }

  @Post('settlements')
  @RequirePermission('employees.compensation.manage')
  create(@Body() body: PayrollSettlementDto, @Req() request: AuthenticatedRequest) {
    return this.payroll.create(actor(request), body, meta(request));
  }

  @Patch('settlements/:id')
  @RequirePermission('employees.compensation.manage')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: PayrollSettlementDto, @Req() request: AuthenticatedRequest) {
    return this.payroll.update(actor(request), id, body, meta(request));
  }

  @Post('settlements/:id/pay')
  @RequirePermission('employees.compensation.manage')
  pay(@Param('id', ParseUUIDPipe) id: string, @Body() body: PayrollPayDto, @Req() request: AuthenticatedRequest) {
    return this.payroll.pay(actor(request), id, body, meta(request));
  }

  @Post('settlements/:id/void')
  @RequirePermission('employees.compensation.manage')
  voidSettlement(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.payroll.voidSettlement(actor(request), id, meta(request));
  }

  @Get('settlements/:id/pdf')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  async pdf(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest, @Res() reply: FastifyReply) {
    const file = await this.payroll.pdf(actor(request), id);
    return sendFile(reply, file);
  }

  @Post('personnel-export')
  @RequirePermission('staff.view', 'employees.manage', 'employees.compensation.view', 'employees.compensation.manage')
  async exportPersonnel(@Req() request: AuthenticatedRequest, @Res() reply: FastifyReply) {
    const file = await this.payroll.exportPersonnel(actor(request));
    return sendFile(reply, file);
  }

  @Get('cash-box/defaults')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  cashDefaults(@Query('companyId') companyId: string, @Req() request: AuthenticatedRequest) {
    return this.payroll.cashDefaults(actor(request), companyId);
  }

  @Get('cash-box/available')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  availableCashExpenses(
    @Query('companyId') companyId: string,
    @Query('year') year: string,
    @Query('month') month: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payroll.listAvailableCashExpenses(actor(request), companyId, year, month);
  }

  @Post('cash-box/preview')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  preview(@Body() body: CashBoxExportDto, @Req() request: AuthenticatedRequest) {
    return this.payroll.previewCashBox(actor(request), body);
  }

  @Post('cash-box/xlsx')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  async exportCashXlsx(@Body() body: CashBoxExportDto, @Req() request: AuthenticatedRequest, @Res() reply: FastifyReply) {
    const file = await this.payroll.exportCashBoxXlsx(actor(request), body, meta(request));
    return sendFile(reply, file);
  }

  @Get('cash-box/:id/xlsx')
  @RequirePermission('employees.compensation.view', 'employees.compensation.manage')
  async cashXlsx(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest, @Res() reply: FastifyReply) {
    const file = await this.payroll.cashBoxXlsx(actor(request), id);
    return sendFile(reply, file);
  }
}

function sendFile(reply: FastifyReply, file: { buffer: Buffer; fileName: string; mimeType: string }) {
  reply.header('Content-Type', file.mimeType);
  reply.header('Content-Disposition', `attachment; filename="${file.fileName}"`);
  reply.header('Cache-Control', 'private, no-store');
  return reply.send(file.buffer);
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
