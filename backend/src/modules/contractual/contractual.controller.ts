import '@fastify/multipart';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { AppError } from '../../shared/errors/app-error';
import {
  ApprovalDecisionDto,
  CommercialContractDto,
  CommercialContractUpdateDto,
  ContractualProcessDto,
  ContractualProcessLookupDto,
  FlowBuilderSaveDto,
  FlowTemplateDto,
  FlowTemplateUpdateDto,
  StageExecutionDto,
  StageObservationDto,
  StagePeopleDto,
} from './contractual.dto';
import { ContractualService } from './contractual.service';
import { FollowUpService } from './follow-up.service';
import { ProcessService } from './process.service';

@Controller()
export class ContractualController {
  constructor(
    private readonly contractual: ContractualService,
    private readonly followUp: FollowUpService,
    private readonly processes: ProcessService,
  ) {}

  @Get('commercial-contracts/summary')
  @RequirePermission('contracts.view')
  summary(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.contractual.contractSummary(actor(request), { companyId });
  }

  @Get('commercial-contracts/export')
  @RequirePermission('contracts.view')
  async export(
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('documentType') documentType?: string,
  ) {
    const result = await this.contractual.exportContracts(actor(request), { companyId, q, status, documentType });
    return reply
      .header('Content-Type', result.contentType)
      .header('Content-Disposition', `attachment; filename="${result.filename}"`)
      .send(result.body);
  }

  @Get('commercial-contracts')
  @RequirePermission('contracts.view')
  list(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('documentType') documentType?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.contractual.listContracts(actor(request), { companyId, q, status, documentType, page, pageSize });
  }

  @Post('commercial-contracts')
  @RequirePermission('contracts.manage')
  create(@Body() body: CommercialContractDto, @Req() request: AuthenticatedRequest) {
    return this.contractual.createContract(actor(request), body, meta(request));
  }

  @Get('commercial-contracts/:id')
  @RequirePermission('contracts.view')
  get(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.contractual.getContract(actor(request), id);
  }

  @Delete('commercial-contracts/:id')
  @RequirePermission('contracts.delete')
  deleteContract(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.contractual.deleteContract(actor(request), id, meta(request));
  }

  @Post('commercial-contracts/:id/files')
  @RequirePermission('contracts.manage')
  async uploadContractFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest & FastifyRequest,
  ) {
    const file = await request.file();
    if (!file) throw new AppError('INVALID_FILE', 'Seleccione un archivo PDF, Word o Excel.', 400);
    return this.contractual.addContractFile(
      actor(request),
      id,
      { buffer: await file.toBuffer(), originalName: file.filename, mimeType: file.mimetype },
      meta(request),
    );
  }

  @Get('commercial-contracts/:id/files/:fileId')
  @RequirePermission('contracts.view')
  async downloadContractFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.contractual.readContractFile(actor(request), id, fileId);
    return reply
      .header('Content-Type', file.mimeType)
      .header('Content-Disposition', `attachment; filename="${file.originalName.replace(/"/g, '')}"`)
      .send(file.buffer);
  }

  @Delete('commercial-contracts/:id/files/:fileId')
  @RequirePermission('contracts.manage')
  removeContractFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contractual.removeContractFile(actor(request), id, fileId, meta(request));
  }

  @Get('contractual-processes/summary')
  @RequirePermission('contracts.view')
  processSummary(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.processes.summary(actor(request), { companyId });
  }

  @Get('contractual-processes/counterparties')
  @RequirePermission('contracts.view')
  processCounterparties(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
  ) {
    return this.processes.searchCounterparties(actor(request), { companyId, q });
  }

  @Get('contractual-processes/staff')
  @RequirePermission('contracts.view')
  processStaff(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
  ) {
    return this.processes.searchStaff(actor(request), { companyId, q });
  }

  @Post('contractual-processes/lookup')
  @RequirePermission('contracts.manage')
  processLookup(@Body() body: ContractualProcessLookupDto, @Req() request: AuthenticatedRequest) {
    return this.processes.lookupDocument(actor(request), body.kind, body.number, meta(request));
  }

  @Get('contractual-processes/flows')
  @RequirePermission('contracts.manage')
  processFlows(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
  ) {
    return this.processes.searchFlows(actor(request), { companyId, q });
  }

  @Get('contractual-processes')
  @RequirePermission('contracts.view')
  listProcesses(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('flowTemplateId') flowTemplateId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.processes.list(actor(request), { companyId, q, status, flowTemplateId, page, pageSize });
  }

  @Post('contractual-processes')
  @RequirePermission('contracts.manage')
  createProcess(@Body() body: ContractualProcessDto, @Req() request: AuthenticatedRequest) {
    return this.processes.create(actor(request), body, meta(request));
  }

  @Get('contractual-processes/:id/expediente')
  @RequirePermission('contracts.view')
  getProcessExpediente(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.followUp.getProcessExpediente(actor(request), id);
  }

  @Get('contractual-processes/:id/expediente/historial')
  @RequirePermission('contracts.view')
  getProcessHistory(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.followUp.getProcessHistory(actor(request), id);
  }

  @Get('contractual-processes/:id')
  @RequirePermission('contracts.view')
  getProcess(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.processes.get(actor(request), id);
  }

  @Delete('contractual-processes/:id')
  @RequirePermission('contracts.manage')
  deleteProcess(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.processes.remove(actor(request), id, meta(request));
  }

  @Patch('commercial-contracts/:id')
  @RequirePermission('contracts.manage')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CommercialContractUpdateDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contractual.updateContract(actor(request), id, body, meta(request));
  }

  @Get('flow-templates/search')
  @RequirePermission('flow_templates.view')
  searchTemplates(
    @Req() request: AuthenticatedRequest,
    @Query('q') q?: string,
    @Query('publishedOnly') publishedOnly?: string,
  ) {
    return this.contractual.searchFlowTemplates(actor(request), { q, publishedOnly });
  }

  @Get('flow-templates')
  @RequirePermission('flow_templates.view')
  listTemplates(
    @Req() request: AuthenticatedRequest,
    @Query('q') q?: string,
    @Query('status') status?: string,
  ) {
    return this.contractual.listFlowTemplates(actor(request), { q, status });
  }

  @Post('flow-templates')
  @RequirePermission('flow_templates.manage')
  createTemplate(@Body() body: FlowTemplateDto, @Req() request: AuthenticatedRequest) {
    return this.contractual.createFlowTemplate(actor(request), body, meta(request));
  }

  @Get('flow-templates/:id/versions')
  @RequirePermission('flow_templates.view')
  listTemplateVersions(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.contractual.listFlowTemplateVersions(actor(request), id);
  }

  @Get('flow-templates/:id')
  @RequirePermission('flow_templates.view')
  getTemplate(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.contractual.getFlowTemplate(actor(request), id);
  }

  @Patch('flow-templates/:id')
  @RequirePermission('flow_templates.manage')
  updateTemplate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: FlowTemplateUpdateDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contractual.updateFlowTemplateMeta(actor(request), id, body, meta(request));
  }

  @Post('flow-templates/:id/duplicate')
  @RequirePermission('flow_templates.manage')
  duplicateTemplate(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.contractual.duplicateFlowTemplate(actor(request), id, meta(request));
  }

  @Delete('flow-templates/:id')
  @RequirePermission('flow_templates.delete')
  deleteTemplate(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.contractual.deleteFlowTemplate(actor(request), id, meta(request));
  }

  @Post('flow-templates/:id/draft')
  @RequirePermission('flow_templates.manage')
  saveDraft(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: FlowBuilderSaveDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contractual.saveFlowBuilder(actor(request), id, body, meta(request));
  }

  @Post('flow-templates/:id/publish')
  @RequirePermission('flow_templates.manage')
  publish(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.contractual.publishFlowTemplate(actor(request), id, meta(request));
  }

  @Get('commercial-contracts/:id/follow-up')
  @RequirePermission('contract_followups.view')
  followUpDetail(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.followUp.getFollowUp(actor(request), id);
  }

  @Get('contract-flow-stages/:stageId')
  @RequirePermission('contract_followups.view')
  stageDetail(@Param('stageId', ParseUUIDPipe) stageId: string, @Req() request: AuthenticatedRequest) {
    return this.followUp.getStage(actor(request), stageId);
  }

  @Patch('contract-flow-stages/:stageId/execution')
  @RequirePermission('contract_followups.edit')
  saveStageExecution(
    @Param('stageId', ParseUUIDPipe) stageId: string,
    @Body() body: StageExecutionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.followUp.saveStageExecution(actor(request), stageId, body, meta(request));
  }

  @Post('contract-flow-stages/:stageId/observations')
  @RequirePermission('contract_followups.edit')
  addObservation(
    @Param('stageId', ParseUUIDPipe) stageId: string,
    @Body() body: StageObservationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.followUp.addObservation(actor(request), stageId, body.text, meta(request));
  }

  @Post('contract-flow-stages/:stageId/approvals/request')
  @RequirePermission('contract_followups.edit')
  requestApproval(@Param('stageId', ParseUUIDPipe) stageId: string, @Req() request: AuthenticatedRequest) {
    return this.followUp.requestApproval(actor(request), stageId, meta(request));
  }

  @Post('contract-flow-stages/:stageId/approvals/:approvalId/decision')
  @RequirePermission('contract_followups.edit')
  decideApproval(
    @Param('stageId', ParseUUIDPipe) stageId: string,
    @Param('approvalId', ParseUUIDPipe) approvalId: string,
    @Body() body: ApprovalDecisionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.followUp.decideApproval(actor(request), stageId, approvalId, body, meta(request));
  }

  @Post('contract-flow-stages/:stageId/complete')
  @RequirePermission('contract_followups.edit')
  completeStage(@Param('stageId', ParseUUIDPipe) stageId: string, @Req() request: AuthenticatedRequest) {
    return this.followUp.completeStage(actor(request), stageId, meta(request));
  }

  @Post('contract-flow-stages/:stageId/submit')
  @RequirePermission('contract_followups.edit')
  submitStage(@Param('stageId', ParseUUIDPipe) stageId: string, @Req() request: AuthenticatedRequest) {
    return this.followUp.submitStage(actor(request), stageId, meta(request));
  }

  @Patch('contract-flow-stages/:stageId/people')
  @RequirePermission('contract_followups.edit')
  saveStagePeople(
    @Param('stageId', ParseUUIDPipe) stageId: string,
    @Body() body: StagePeopleDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.followUp.saveStagePeople(actor(request), stageId, body.people ?? [], meta(request));
  }

  @Post('contract-flow-stages/:stageId/files')
  @RequirePermission('contract_followups.edit')
  async uploadStageFile(
    @Param('stageId', ParseUUIDPipe) stageId: string,
    @Query('blockId') blockId: string,
    @Query('requirementId') requirementId: string,
    @Req() request: AuthenticatedRequest & FastifyRequest,
  ) {
    if (!blockId || !requirementId) throw new AppError('INVALID_FILE', 'Indique el requisito documental.', 400);
    const file = await request.file();
    if (!file) throw new AppError('INVALID_FILE', 'Seleccione un archivo.', 400);
    return this.followUp.uploadStageFile(
      actor(request),
      stageId,
      {
        blockId,
        requirementId,
        buffer: await file.toBuffer(),
        originalName: file.filename,
        mimeType: file.mimetype,
      },
      meta(request),
    );
  }

  @Get('contract-flow-stages/:stageId/files/:fileId')
  @RequirePermission('contract_followups.view')
  async downloadStageFile(
    @Param('stageId', ParseUUIDPipe) stageId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.followUp.readStageFile(actor(request), stageId, fileId);
    return reply
      .header('Content-Type', file.mimeType)
      .header('Content-Disposition', `attachment; filename="${file.originalName.replace(/"/g, '')}"`)
      .send(file.buffer);
  }

  @Delete('contract-flow-stages/:stageId/files/:fileId')
  @RequirePermission('contract_followups.delete')
  removeStageFile(
    @Param('stageId', ParseUUIDPipe) stageId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.followUp.removeStageFile(actor(request), stageId, fileId, meta(request));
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
