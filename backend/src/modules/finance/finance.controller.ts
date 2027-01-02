import '@fastify/multipart';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { AppError } from '../../shared/errors/app-error';
import {
  BillingConceptDto,
  CashHandoverDto,
  CollectionPaymentDto,
  CollectionPeriodDto,
  DeliveryStatusDto,
  DocumentSeriesDto,
  IssueDocumentDto,
  IssuedStatusDto,
  SaveIssuedBoletaDto,
  SaveReceivedBoletaDto,
} from './finance.dto';
import { FinanceService } from './finance.service';

@Controller()
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('billing/issued')
  @RequirePermission('billing.issued.records.view')
  issued(
    @Req() request: AuthenticatedRequest,
    @Query('q') q?: string,
    @Query('companyId') companyId?: string,
    @Query('status') status?: string,
    @Query('period') period?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.finance.listIssuedBoletas(actor(request), { q, companyId, status, period, page, pageSize });
  }

  @Get('billing/issued/summary')
  @RequirePermission('billing.issued.view', 'billing.issued.records.view')
  issuedSummary(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.finance.summarizeIssuedBoletas(actor(request), { companyId });
  }

  @Post('billing/issued')
  @RequirePermission('billing.issued.edit')
  saveIssued(@Body() body: SaveIssuedBoletaDto, @Req() request: AuthenticatedRequest) {
    return this.finance.saveIssuedBoleta(actor(request), body, meta(request));
  }

  @Patch('billing/issued/:id')
  @RequirePermission('billing.issued.edit')
  updateIssued(@Param('id', ParseUUIDPipe) id: string, @Body() body: SaveIssuedBoletaDto, @Req() request: AuthenticatedRequest) {
    return this.finance.updateIssuedBoleta(actor(request), id, body, meta(request));
  }

  @Get('billing/issued/:id')
  @RequirePermission('billing.issued.records.view')
  issuedDetail(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.finance.getDocument(actor(request), id);
  }

  @Patch('billing/issued/:id/status')
  @RequirePermission('billing.issued.edit')
  issuedStatus(@Param('id', ParseUUIDPipe) id: string, @Body() body: IssuedStatusDto, @Req() request: AuthenticatedRequest) {
    return this.finance.updateIssuedStatus(actor(request), id, body, meta(request));
  }

  @Delete('billing/issued/:id')
  @RequirePermission('billing.issued.delete')
  deleteIssued(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.finance.deleteIssuedBoleta(actor(request), id, meta(request));
  }

  @Post('billing/issued/:id/attachments')
  @RequirePermission('billing.issued.edit')
  async issuedAttachment(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest & FastifyRequest) {
    const file = await request.file();
    if (!file) throw new AppError('INVALID_FILE', 'Selecciona el documento final del comprobante.', 400);
    return this.finance.saveIssuedAttachment(actor(request), id, { buffer: await file.toBuffer(), mimeType: file.mimetype, originalName: file.filename }, meta(request));
  }

  @Get('billing/issued/:id/attachments/:attachmentId')
  @RequirePermission('billing.issued.records.view')
  async issuedAttachmentFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.finance.readIssuedAttachment(actor(request), id, attachmentId);
    reply.header('Content-Type', file.mimeType);
    reply.header('Content-Disposition', `attachment; filename="${file.originalName.replace(/"/g, '')}"`);
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(file.buffer);
  }

  @Delete('billing/issued/:id/attachments/:attachmentId')
  @RequirePermission('billing.issued.delete')
  removeIssuedAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.finance.removeIssuedAttachment(actor(request), id, attachmentId, meta(request));
  }

  @Get('billing/received')
  @RequirePermission('billing.received.records.view')
  received(
    @Req() request: AuthenticatedRequest,
    @Query('q') q?: string,
    @Query('companyId') companyId?: string,
    @Query('status') status?: string,
    @Query('period') period?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.finance.listReceivedBoletas(actor(request), { q, companyId, status, period, page, pageSize });
  }

  @Get('billing/received/summary')
  @RequirePermission('billing.received.view', 'billing.received.records.view')
  receivedSummary(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('period') period?: string,
  ) {
    return this.finance.summarizeReceivedBoletas(actor(request), { companyId, period });
  }

  @Post('billing/received')
  @RequirePermission('billing.received.edit')
  saveReceived(@Body() body: SaveReceivedBoletaDto, @Req() request: AuthenticatedRequest) {
    return this.finance.saveReceivedBoleta(actor(request), body, meta(request));
  }

  @Patch('billing/received/:id')
  @RequirePermission('billing.received.edit')
  updateReceived(@Param('id', ParseUUIDPipe) id: string, @Body() body: SaveReceivedBoletaDto, @Req() request: AuthenticatedRequest) {
    return this.finance.updateReceivedBoleta(actor(request), id, body, meta(request));
  }

  @Get('billing/received/:id')
  @RequirePermission('billing.received.records.view')
  receivedDetail(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.finance.getReceivedBoleta(actor(request), id);
  }

  @Delete('billing/received/:id')
  @RequirePermission('billing.received.delete')
  deleteReceived(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.finance.deleteReceivedBoleta(actor(request), id, meta(request));
  }

  @Get('billing/series')
  @RequirePermission('billing.view', 'billing.issued.records.view', 'billing.received.records.view')
  series(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.finance.listSeries(actor(request), companyId);
  }

  @Post('billing/series')
  @RequirePermission('billing.issued.edit', 'billing.received.edit')
  upsertSeries(@Body() body: DocumentSeriesDto, @Req() request: AuthenticatedRequest) {
    return this.finance.upsertSeries(actor(request), body, meta(request));
  }

  @Get('billing/concepts')
  @RequirePermission('billing.view', 'billing.issued.records.view', 'billing.received.records.view')
  concepts(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.finance.listConcepts(actor(request), companyId);
  }

  @Post('billing/concepts')
  @RequirePermission('billing.issued.edit', 'billing.received.edit')
  createConcept(@Body() body: BillingConceptDto, @Req() request: AuthenticatedRequest) {
    return this.finance.createConcept(actor(request), body, meta(request));
  }

  @Get('billing/documents')
  @RequirePermission('billing.issued.records.view')
  documents(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('documentType') documentType?: string,
    @Query('status') status?: string,
    @Query('customerId') customerId?: string,
  ) {
    return this.finance.listDocuments(actor(request), { companyId, documentType, status, customerId });
  }

  @Get('billing/documents/:id')
  @RequirePermission('billing.issued.records.view')
  document(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.finance.getDocument(actor(request), id);
  }

  @Post('billing/documents')
  @RequirePermission('billing.issued.edit')
  issue(@Body() body: IssueDocumentDto, @Req() request: AuthenticatedRequest) {
    return this.finance.issueDocument(actor(request), body, meta(request));
  }

  @Patch('billing/documents/:id/delivery')
  @RequirePermission('billing.issued.edit')
  delivery(@Param('id', ParseUUIDPipe) id: string, @Body() body: DeliveryStatusDto, @Req() request: AuthenticatedRequest) {
    return this.finance.updateDelivery(actor(request), id, body, meta(request));
  }

  @Get('billing/electronic-status')
  @RequirePermission('billing.view', 'billing.issued.view', 'billing.received.view')
  electronic() {
    return this.finance.electronicStatus();
  }

  @Get('collections/periods')
  @RequirePermission('collections.view')
  collectionPeriods(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.finance.listCollectionPeriods(actor(request), companyId);
  }

  @Get('collections/period-preview')
  @RequirePermission('collections.view')
  collectionPeriodPreview(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('period') period?: string,
    @Query('scope') scope?: string,
    @Query('tariff') tariff?: string,
    @Query('suspended') suspended?: string,
  ) {
    return this.finance.previewCollectionPeriod(actor(request), { companyId, period, scope, tariff, suspended });
  }

  @Delete('collections/obligations/:id')
  @RequirePermission('collections.delete')
  deleteObligation(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.finance.deleteCollectionObligation(actor(request), id, meta(request));
  }

  @Get('collections/period-detail')
  @RequirePermission('collections.view')
  collectionPeriodDetail(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('period') period?: string,
  ) {
    return this.finance.collectionPeriodDetail(actor(request), companyId, period);
  }

  @Post('collections/periods')
  @RequirePermission('collections.manage')
  createCollectionPeriod(@Body() body: CollectionPeriodDto, @Req() request: AuthenticatedRequest) {
    return this.finance.createCollectionPeriod(actor(request), body, meta(request));
  }

  @Get('collections/customers/:id/account')
  @RequirePermission('collections.view')
  collectionCustomerAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
  ) {
    return this.finance.collectionCustomerAccount(actor(request), id, companyId);
  }

  @Get('collections/customers')
  @RequirePermission('collections.view')
  collectionCustomers(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
  ) {
    return this.finance.searchCollectionCustomers(actor(request), { companyId, q });
  }

  @Get('collections/customers/:id/payment-context')
  @RequirePermission('collections.view')
  paymentContext(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
  ) {
    return this.finance.collectionPaymentContext(actor(request), id, companyId);
  }

  @Get('collections/payment-options')
  @RequirePermission('collections.view')
  paymentOptions(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.finance.collectionPaymentOptions(actor(request), companyId);
  }

  @Get('collections/obligations')
  @RequirePermission('collections.view')
  obligations(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('customerId') customerId?: string,
    @Query('status') status?: string,
  ) {
    return this.finance.listObligations(actor(request), { companyId, customerId, status });
  }

  @Post('collections/payments')
  @RequirePermission('collections.manage')
  payment(@Body() body: CollectionPaymentDto, @Req() request: AuthenticatedRequest) {
    return this.finance.registerPayment(actor(request), body, meta(request));
  }

  @Post('collections/payments/:id/evidence')
  @RequirePermission('collections.manage')
  async paymentEvidence(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest & FastifyRequest) {
    const file = await request.file();
    if (!file) throw new AppError('INVALID_FILE', 'Selecciona el voucher, constancia o comprobante.', 400);
    return this.finance.savePaymentEvidence(actor(request), id, { buffer: await file.toBuffer(), mimeType: file.mimetype, originalName: file.filename }, meta(request));
  }

  @Get('collections/payments/:id/evidence')
  @RequirePermission('collections.view')
  async paymentEvidenceFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.finance.readPaymentEvidence(actor(request), id);
    reply.header('Content-Type', file.mimeType);
    reply.header('Content-Disposition', `attachment; filename="${file.originalName.replace(/"/g, '')}"`);
    reply.header('Cache-Control', 'private, no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    return reply.send(file.buffer);
  }

  @Get('collections/handovers')
  @RequirePermission('collections.view')
  handovers(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.finance.listHandovers(actor(request), companyId);
  }

  @Post('collections/handovers')
  @RequirePermission('collections.manage')
  createHandover(@Body() body: CashHandoverDto, @Req() request: AuthenticatedRequest) {
    return this.finance.createHandover(actor(request), body, meta(request));
  }

  @Get('collections/summary')
  @RequirePermission('collections.view')
  summary(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.finance.summary(actor(request), companyId);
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
