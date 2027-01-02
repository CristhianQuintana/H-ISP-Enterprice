import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { AppError } from '../../shared/errors/app-error';
import {
  AgreementDto,
  ContractDto,
  ContractStageDto,
  RegisterTaskDto,
  ServicePlanDto,
  ServiceTypeDto,
  TaskApprovalDto,
  TaskStatusDto,
  UpdateTaskDto,
  WorkOrderDto,
  WorkTaskDto,
} from './operations.dto';
import { OperationsService } from './operations.service';
import { TechnicalFollowUpService } from './technical-follow-up.service';
import { WorkTasksService } from './work-tasks.service';

@Controller()
export class OperationsController {
  constructor(
    private readonly operations: OperationsService,
    private readonly workTasks: WorkTasksService,
    private readonly technicalFollowUp: TechnicalFollowUpService,
  ) {}

  @Get('service-types')
  @RequirePermission('services.view')
  serviceTypes(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.operations.listServiceTypes(actor(request), companyId);
  }

  @Post('service-types')
  @RequirePermission('services.manage')
  createServiceType(@Body() body: ServiceTypeDto, @Req() request: AuthenticatedRequest) {
    return this.operations.createServiceType(actor(request), body, meta(request));
  }

  @Patch('service-types/:id')
  @RequirePermission('services.manage')
  updateServiceType(@Param('id', ParseUUIDPipe) id: string, @Body() body: ServiceTypeDto, @Req() request: AuthenticatedRequest) {
    return this.operations.updateServiceType(actor(request), id, body, meta(request));
  }

  @Get('service-plans')
  @RequirePermission('services.view')
  plans(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string, @Query('active') active?: string) {
    return this.operations.listPlans(actor(request), companyId, active === 'true');
  }

  @Post('service-plans')
  @RequirePermission('services.manage')
  createPlan(@Body() body: ServicePlanDto, @Req() request: AuthenticatedRequest) {
    return this.operations.createPlan(actor(request), body, meta(request));
  }

  @Patch('service-plans/:id')
  @RequirePermission('services.manage')
  updatePlan(@Param('id', ParseUUIDPipe) id: string, @Body() body: ServicePlanDto, @Req() request: AuthenticatedRequest) {
    return this.operations.updatePlan(actor(request), id, body, meta(request));
  }

  @Get('agreements')
  @RequirePermission('services.view')
  agreements(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.operations.listAgreements(actor(request), companyId);
  }

  @Post('agreements')
  @RequirePermission('services.manage')
  createAgreement(@Body() body: AgreementDto, @Req() request: AuthenticatedRequest) {
    return this.operations.createAgreement(actor(request), body, meta(request));
  }

  @Get('contracts')
  @RequirePermission('contracts.view')
  contracts(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('customerId') customerId?: string,
    @Query('modality') modality?: string,
    @Query('status') status?: string,
  ) {
    return this.operations.listContracts(actor(request), { companyId, customerId, modality, status });
  }

  @Get('contracts/:id')
  @RequirePermission('contracts.view')
  contract(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.operations.getContract(actor(request), id);
  }

  @Post('contracts')
  @RequirePermission('contracts.manage')
  createContract(@Body() body: ContractDto, @Req() request: AuthenticatedRequest) {
    return this.operations.createContract(actor(request), body, meta(request));
  }

  @Patch('contracts/:id')
  @RequirePermission('contracts.manage')
  updateContract(@Param('id', ParseUUIDPipe) id: string, @Body() body: ContractDto, @Req() request: AuthenticatedRequest) {
    return this.operations.updateContract(actor(request), id, body, meta(request));
  }

  @Post('contracts/:id/stages')
  @RequirePermission('contracts.manage')
  addStage(@Param('id', ParseUUIDPipe) id: string, @Body() body: ContractStageDto, @Req() request: AuthenticatedRequest) {
    return this.operations.addStage(actor(request), id, body, meta(request));
  }

  @Get('work-orders')
  @RequirePermission('work_orders.view')
  workOrders(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('status') status?: string,
    @Query('workType') workType?: string,
  ) {
    return this.operations.listWorkOrders(actor(request), { companyId, status, workType });
  }

  @Get('work-orders/dashboard')
  @RequirePermission('work_orders.summary.view')
  workOrdersDashboard(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('period') period?: string,
  ) {
    return this.operations.dashboardSummary(actor(request), { companyId, period });
  }

  @Get('work-orders/dashboard/trend')
  @RequirePermission('work_orders.summary.view')
  workOrdersDashboardTrend(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('granularity') granularity?: string,
  ) {
    return this.operations.dashboardTrend(actor(request), { companyId, granularity });
  }

  @Get('work-orders/:id')
  @RequirePermission('work_orders.view')
  workOrder(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.operations.getWorkOrder(actor(request), id);
  }

  @Post('work-orders')
  @RequirePermission('work_orders.manage')
  createWorkOrder(@Body() body: WorkOrderDto, @Req() request: AuthenticatedRequest) {
    return this.operations.createWorkOrder(actor(request), body, meta(request));
  }

  @Post('work-orders/:id/tasks')
  @RequirePermission('work_orders.manage')
  createTask(@Param('id', ParseUUIDPipe) id: string, @Body() body: WorkTaskDto, @Req() request: AuthenticatedRequest) {
    return this.operations.createTask(actor(request), id, body, meta(request));
  }

  @Get('tasks')
  @RequirePermission('work_orders.view', 'mobile.access', 'mobile.tasks.read', 'mobile.installations.read', 'mobile.admin.tasks.view', 'mobile.admin.tasks.manage')
  listTasks(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('taskType') taskType?: string,
    @Query('priority') priority?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sort') sort?: string,
  ) {
    return this.workTasks.list(actor(request), {
      companyId,
      q,
      status,
      taskType,
      priority,
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
      sort,
    });
  }

  @Get('tasks/search')
  @RequirePermission('work_orders.view', 'mobile.access', 'mobile.tasks.read', 'mobile.installations.read', 'mobile.admin.tasks.view', 'mobile.admin.tasks.manage')
  searchTasks(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('excludeId') excludeId?: string,
  ) {
    return this.workTasks.search(actor(request), { companyId, q, excludeId });
  }

  @Get('tasks/:id/summary')
  @RequirePermission('work_orders.view', 'mobile.access', 'mobile.tasks.read', 'mobile.installations.read', 'mobile.admin.tasks.view', 'mobile.admin.tasks.manage')
  taskSummary(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.workTasks.summary(actor(request), id);
  }

  @Post('tasks')
  @RequirePermission('work_orders.manage')
  registerTask(@Body() body: RegisterTaskDto, @Req() request: AuthenticatedRequest) {
    return this.workTasks.register(actor(request), body, meta(request));
  }

  @Patch('tasks/:id')
  @RequirePermission('work_orders.manage')
  updateTask(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateTaskDto, @Req() request: AuthenticatedRequest) {
    return this.workTasks.update(actor(request), id, body, meta(request));
  }

  @Delete('tasks/:id')
  @RequirePermission('work_orders.delete')
  deleteTask(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.workTasks.softDelete(actor(request), id, meta(request));
  }

  @Patch('tasks/:id/status')
  @RequirePermission('work_orders.manage', 'mobile.access', 'mobile.tasks.update', 'mobile.installations.register', 'mobile.admin.tasks.manage')
  changeTaskStatus(@Param('id', ParseUUIDPipe) id: string, @Body() body: TaskStatusDto, @Req() request: AuthenticatedRequest) {
    return this.operations.changeTaskStatus(actor(request), id, body, meta(request));
  }

  @Get('technical-follow-up')
  @RequirePermission('work_orders.followup.records.view')
  technicalFollowUpOverview(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('state') state?: string,
  ) {
    return this.technicalFollowUp.overview(actor(request), { companyId, q, state });
  }

  @Get('technical-follow-up/technicians/:employeeId')
  @RequirePermission('work_orders.followup.records.view')
  technicalFollowUpTechnician(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Req() request: AuthenticatedRequest,
    @Query('period') period?: string,
  ) {
    return this.technicalFollowUp.technician(actor(request), employeeId, { period });
  }

  @Get('technical-follow-up/tasks/:taskId')
  @RequirePermission('work_orders.followup.records.view')
  technicalFollowUpTask(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Req() request: AuthenticatedRequest,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.technicalFollowUp.taskFollowUp(actor(request), taskId, employeeId);
  }

  @Post('tasks/:id/approve')
  @RequirePermission('work_orders.followup.manage')
  approveTask(@Param('id', ParseUUIDPipe) id: string, @Body() body: TaskApprovalDto, @Req() request: AuthenticatedRequest) {
    return this.technicalFollowUp.approve(actor(request), id, body, meta(request));
  }

  @Post('tasks/:id/return')
  @RequirePermission('work_orders.followup.manage')
  returnTask(@Param('id', ParseUUIDPipe) id: string, @Body() body: TaskApprovalDto, @Req() request: AuthenticatedRequest) {
    return this.technicalFollowUp.returnTask(actor(request), id, body, meta(request));
  }

  @Get('tasks/:taskId/evidences/:evidenceId/download')
  @RequirePermission('work_orders.view', 'mobile.access', 'mobile.tasks.read', 'mobile.installations.read', 'mobile.evidence.capture', 'mobile.admin.tasks.view', 'mobile.admin.operations.view')
  async downloadEvidence(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
    @Query('inline') inline?: string,
  ) {
    const file = await this.technicalFollowUp.downloadEvidence(actor(request), taskId, evidenceId);
    const disposition = inline === '1' ? 'inline' : `attachment; filename="${file.fileName.replace(/"/g, '')}"`;
    return reply
      .header('Content-Type', file.mimeType)
      .header('Content-Disposition', disposition)
      .header('Content-Length', String(file.sizeBytes))
      .send(file.stream);
  }

  @Get('work-performance')
  @RequirePermission('work_orders.view')
  performance(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.operations.performance(actor(request), companyId);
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
