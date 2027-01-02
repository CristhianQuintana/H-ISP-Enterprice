import '@fastify/multipart';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { normalizeIp, normalizeUserAgent } from '../identity/infrastructure/identity.repository';
import { RequirePermission } from '../identity/presentation/access.decorator';
import type { AuthenticatedRequest } from '../identity/presentation/session.guard';
import { AppError } from '../../shared/errors/app-error';
import { BankAccountDto, CompanyServiceExportDto, CompanyServiceRecordDto, CompanyServiceRecordLookupDto, CompanyServiceRecordUpdateDto, ContactDto, CreateCustomerDto, CustomerBulkDto, CustomerDto, CustomerExportDto, CustomerNotifyDto, DocumentLookupDto, NodeRentalDto, SaveCustomerEditDto, ServiceDto, SupplierContactDto, SupplierDto, SupplierRegisterDto, SupplierServiceDto } from './commercial.dto';
import { CommercialService } from './commercial.service';

@Controller()
export class CommercialController {
  constructor(private readonly commercial: CommercialService) {}

  @Get('customers')
  @RequirePermission('customers.view')
  customers(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('customerType') customerType?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('purpose') purpose?: string,
  ) {
    return this.commercial.listCustomers(actor(request), { companyId, customerType, q, status, page, pageSize, purpose });
  }

  @Post('customers/bulk')
  @RequirePermission('customers.manage')
  bulkCustomers(@Body() body: CustomerBulkDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.bulkCustomers(actor(request), body, meta(request));
  }

  @Post('customers/notify')
  @RequirePermission('customers.manage')
  notifyCustomers(@Body() body: CustomerNotifyDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.notifyCustomers(actor(request), body, meta(request));
  }

  @Get('customers/notifications')
  @RequirePermission('customers.view')
  notificationHistory(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.commercial.notificationHistory(actor(request), companyId);
  }

  @Get('customers/:id/status-history')
  @RequirePermission('customers.view')
  statusHistory(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commercial.statusHistory(actor(request), id);
  }

  @Post('customers')
  @RequirePermission('customers.manage')
  createCustomer(@Body() body: CreateCustomerDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.createCustomer(actor(request), body, meta(request));
  }

  @Post('customers/lookup/dni')
  @RequirePermission('customers.manage')
  lookupDni(@Body() body: DocumentLookupDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.lookupDocument(actor(request), 'dni', body.number, meta(request));
  }

  @Post('customers/lookup/ruc')
  @RequirePermission('customers.manage')
  lookupRuc(@Body() body: DocumentLookupDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.lookupDocument(actor(request), 'ruc', body.number, meta(request));
  }

  @Get('customers/lookups/nodes')
  @RequirePermission('customers.view', 'customers.manage', 'services.view', 'services.manage')
  lookupNodes(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string, @Query('q') q?: string) {
    return this.commercial.lookupNodes(actor(request), { companyId, q });
  }

  @Get('customers/lookups/technicians')
  @RequirePermission('customers.view', 'customers.manage', 'services.view', 'services.manage')
  lookupTechnicians(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string, @Query('q') q?: string) {
    return this.commercial.lookupTechnicians(actor(request), { companyId, q });
  }

  @Get('customers/lookups/equipment')
  @RequirePermission('customers.manage', 'services.manage', 'customers.equipment.view')
  lookupEquipment(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('serviceId') serviceId?: string,
  ) {
    return this.commercial.lookupEquipment(actor(request), { companyId, q, serviceId });
  }

  @Get('customers/lookups/catalogs')
  @RequirePermission('customers.view', 'customers.manage', 'services.view', 'services.manage')
  lookupCatalogs(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.commercial.lookupCatalogs(actor(request), { companyId });
  }

  @Post('customers/export')
  @RequirePermission('customers.view')
  async exportCustomers(@Body() body: CustomerExportDto, @Req() request: AuthenticatedRequest, @Res() reply: FastifyReply) {
    const file = await this.commercial.exportCustomers(actor(request), body);
    return reply
      .header('Content-Type', file.mimeType)
      .header('Content-Disposition', `attachment; filename="${file.fileName.replace(/"/g, '')}"`)
      .header('Content-Length', String(file.buffer.length))
      .send(file.buffer);
  }

  @Get('customers/:id')
  @RequirePermission('customers.view')
  customer(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commercial.getCustomer(actor(request), id);
  }

  @Patch('customers/:id/edit')
  @RequirePermission('customers.manage')
  saveCustomerEdit(@Param('id', ParseUUIDPipe) id: string, @Body() body: SaveCustomerEditDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.saveCustomerEdit(actor(request), id, body, meta(request));
  }

  @Patch('customers/:id')
  @RequirePermission('customers.manage')
  updateCustomer(@Param('id', ParseUUIDPipe) id: string, @Body() body: CustomerDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.updateCustomer(actor(request), id, body, meta(request));
  }

  @Delete('customers/:id')
  @RequirePermission('customers.delete')
  deactivateCustomer(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commercial.deactivateCustomer(actor(request), id, meta(request));
  }

  @Post('customers/:id/contacts')
  @RequirePermission('customers.manage')
  addContact(@Param('id', ParseUUIDPipe) id: string, @Body() body: ContactDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.addContact(actor(request), id, body, meta(request));
  }

  @Delete('customers/:id/contacts/:contactId')
  @RequirePermission('customers.manage')
  removeContact(@Param('id', ParseUUIDPipe) id: string, @Param('contactId', ParseUUIDPipe) contactId: string, @Req() request: AuthenticatedRequest) {
    return this.commercial.removeContact(actor(request), id, contactId, meta(request));
  }

  @Post('customers/:id/services')
  @RequirePermission('services.manage')
  addService(@Param('id', ParseUUIDPipe) id: string, @Body() body: ServiceDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.addService(actor(request), id, body, meta(request));
  }

  @Patch('services/:id')
  @RequirePermission('services.manage')
  updateService(@Param('id', ParseUUIDPipe) id: string, @Body() body: ServiceDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.updateService(actor(request), id, body, meta(request));
  }

  @Get('services/:id/changes')
  @RequirePermission('services.view')
  serviceChanges(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commercial.serviceHistory(actor(request), id);
  }

  @Post('customers/:id/housing')
  @RequirePermission('customers.manage')
  async housing(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest & FastifyRequest) {
    const file = await request.file();
    if (!file) throw new AppError('INVALID_PHOTO', 'Seleccione una imagen.', 400);
    return this.commercial.saveHousingImage(actor(request), id, { buffer: await file.toBuffer(), mimeType: file.mimetype }, meta(request));
  }

  @Get('customers/:id/housing')
  @RequirePermission('customers.view')
  async readHousing(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest, @Res() reply: FastifyReply) {
    const image = await this.commercial.housingImage(actor(request), id);
    return reply.type(image.mimeType).send(image.buffer);
  }

  @Delete('customers/:id/housing')
  @RequirePermission('customers.manage')
  removeHousing(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commercial.removeHousingImage(actor(request), id, meta(request));
  }

  @Get('suppliers')
  @RequirePermission('suppliers.view')
  suppliers(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('status') status?: string,
    @Query('serviceType') serviceType?: string,
    @Query('purpose') purpose?: string,
  ) {
    return this.commercial.listSuppliers(actor(request), {
      companyId,
      q,
      limit: limit ? Number(limit) : undefined,
      page,
      pageSize,
      status,
      serviceType,
      purpose,
    });
  }

  @Get('provider-services')
  @RequirePermission('suppliers.view')
  providerServices(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('serviceType') serviceType?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.commercial.listProviderServices(actor(request), { companyId, q, status, serviceType, page, pageSize });
  }

  @Post('suppliers/lookup/ruc')
  @RequirePermission('suppliers.manage')
  lookupSupplierRuc(@Body() body: DocumentLookupDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.lookupSupplierRuc(actor(request), body.number, meta(request));
  }

  @Post('suppliers/register')
  @RequirePermission('suppliers.manage')
  registerSupplier(@Body() body: SupplierRegisterDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.registerSupplier(actor(request), body, meta(request));
  }

  @Get('company-service-records/summary')
  @RequirePermission('company_service_records.view', 'services.view')
  companyServiceRecordsSummary(@Req() request: AuthenticatedRequest, @Query('companyId') companyId?: string) {
    return this.commercial.companyServiceRecordSummary(actor(request), { companyId });
  }

  @Get('company-service-records/suppliers')
  @RequirePermission('company_service_records.view', 'company_service_records.manage', 'services.view', 'services.manage')
  companyServiceRecordSuppliers(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
  ) {
    return this.commercial.searchCompanyServiceRecordSuppliers(actor(request), { companyId, q });
  }

  @Post('company-service-records/lookup')
  @RequirePermission('company_service_records.manage', 'services.manage')
  lookupCompanyServiceRecordDocument(@Body() body: CompanyServiceRecordLookupDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.lookupCompanyServiceRecordDocument(actor(request), body, meta(request));
  }

  @Post('company-service-records/export')
  @RequirePermission('company_service_records.view', 'services.view')
  async exportCompanyServiceRecords(@Body() body: CompanyServiceExportDto, @Req() request: AuthenticatedRequest, @Res() reply: FastifyReply) {
    const file = await this.commercial.exportCompanyServiceRecords(actor(request), body);
    return reply
      .header('Content-Type', file.mimeType)
      .header('Content-Disposition', `attachment; filename="${file.fileName.replace(/"/g, '')}"`)
      .header('Content-Length', String(file.buffer.length))
      .send(file.buffer);
  }

  @Get('company-service-records')
  @RequirePermission('company_service_records.view', 'services.view')
  companyServiceRecords(
    @Req() request: AuthenticatedRequest,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('paymentStatus') paymentStatus?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.commercial.listCompanyServiceRecords(actor(request), { companyId, q, paymentStatus, page, pageSize });
  }

  @Post('company-service-records')
  @RequirePermission('company_service_records.manage', 'services.manage')
  createCompanyServiceRecord(@Body() body: CompanyServiceRecordDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.createCompanyServiceRecord(actor(request), body, meta(request));
  }

  @Get('company-service-records/:id')
  @RequirePermission('company_service_records.view', 'services.view')
  getCompanyServiceRecord(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commercial.getCompanyServiceRecord(actor(request), id);
  }

  @Patch('company-service-records/:id')
  @RequirePermission('company_service_records.manage', 'services.manage')
  updateCompanyServiceRecord(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CompanyServiceRecordUpdateDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.commercial.updateCompanyServiceRecord(actor(request), id, body, meta(request));
  }

  @Delete('company-service-records/:id')
  @RequirePermission('company_service_records.manage', 'services.manage')
  deleteCompanyServiceRecord(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commercial.deleteCompanyServiceRecord(actor(request), id, meta(request));
  }

  @Post('suppliers')
  @RequirePermission('suppliers.manage')
  createSupplier(@Body() body: SupplierDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.createSupplier(actor(request), body, meta(request));
  }

  @Get('suppliers/:id')
  @RequirePermission('suppliers.view')
  supplier(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commercial.getSupplier(actor(request), id);
  }

  @Patch('suppliers/:id')
  @RequirePermission('suppliers.manage')
  updateSupplier(@Param('id', ParseUUIDPipe) id: string, @Body() body: SupplierDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.updateSupplier(actor(request), id, body, meta(request));
  }

  @Delete('suppliers/:id')
  @RequirePermission('suppliers.delete')
  deleteSupplier(@Param('id', ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.commercial.deleteSupplier(actor(request), id, meta(request));
  }

  @Post('suppliers/:id/contacts')
  @RequirePermission('suppliers.manage')
  addSupplierContact(@Param('id', ParseUUIDPipe) id: string, @Body() body: SupplierContactDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.addSupplierContact(actor(request), id, body, meta(request));
  }

  @Post('suppliers/:id/bank-accounts')
  @RequirePermission('suppliers.banking.manage')
  addBank(@Param('id', ParseUUIDPipe) id: string, @Body() body: BankAccountDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.addBankAccount(actor(request), id, body, meta(request));
  }

  @Get('suppliers/:id/bank-accounts/:accountId')
  @RequirePermission('suppliers.banking.view')
  revealBank(@Param('id', ParseUUIDPipe) id: string, @Param('accountId', ParseUUIDPipe) accountId: string, @Req() request: AuthenticatedRequest) {
    return this.commercial.revealBank(actor(request), id, accountId, meta(request));
  }

  @Post('suppliers/:id/services')
  @RequirePermission('suppliers.manage')
  addSupplierService(@Param('id', ParseUUIDPipe) id: string, @Body() body: SupplierServiceDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.addSupplierService(actor(request), id, body, meta(request));
  }

  @Patch('supplier-services/:id')
  @RequirePermission('suppliers.manage')
  updateSupplierService(@Param('id', ParseUUIDPipe) id: string, @Body() body: SupplierServiceDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.updateSupplierService(actor(request), id, body, meta(request));
  }

  @Post('suppliers/:id/rentals')
  @RequirePermission('suppliers.manage')
  addRental(@Param('id', ParseUUIDPipe) id: string, @Body() body: NodeRentalDto, @Req() request: AuthenticatedRequest) {
    return this.commercial.addNodeRental(actor(request), id, body, meta(request));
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
