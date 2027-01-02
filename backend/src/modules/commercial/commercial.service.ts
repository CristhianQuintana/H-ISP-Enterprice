import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import { IntegrationsService } from '../integrations/integrations.service';
import { WhatsAppRuntime } from '../integrations/whatsapp-runtime';
import { normalizePhone } from '../reminders/reminder-rules';
import { encryptSecret, decryptSecret } from '../identity/infrastructure/secret-box';
import { lookupFactiliza } from '../personnel/factiliza-client';
import { detectImage } from '../personnel/employee-photo';
import { cciError, lastDigits, networkFieldError } from './network-address';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  customerIdentityError,
  moneyError,
  normalizeMoney,
  presentEquipment,
  serviceChanges,
  type CustomerDocument,
  type CustomerType,
} from './customer-rules';
import { addContractValidity, capacityError, validityError } from './contract-validity';
import { productAvailability, replaceServiceEquipment, type EquipmentAssignmentInput } from './customer-equipment';
import {
  buildCustomerExportFile,
  customerExportFileName,
  limaDateTime,
  mimeFor,
  resolveExportColumns,
  resolveExportCustomerType,
  resolveExportStatus,
  type CustomerExportFile,
  type CustomerExportRow,
} from './customer-export';
import type { CompanyServiceExportDto, CustomerExportDto } from './commercial.dto';
import {
  amountError,
  catalogError,
  dateError,
  dateOrderError,
  documentError,
  documentNumberError,
  optionalTextError,
  providerSelectionError,
  requiredTextError,
  SERVICE_DOCUMENT_TYPES,
  SERVICE_PAYMENT_METHODS,
} from './company-service-record-rules';
import {
  buildCompanyServiceExportFile,
  classifyServiceType,
  companyServiceExportFileName,
  limaDateTime as limaServiceDateTime,
  limaDay,
  mimeFor as serviceMimeFor,
  resolveServiceExportColumns,
  resolveServiceExportPayment,
  serviceTypeLabel,
  type CompanyServiceExportFile,
  type CompanyServiceExportRow,
  type CompanyServiceExportType,
} from './company-service-export';

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

export interface CustomerInput {
  companyId: string;
  customerType: CustomerType;
  code?: string;
  displayName?: string;
  givenNames?: string | null;
  paternalSurname?: string | null;
  maternalSurname?: string | null;
  birthDate?: string | null;
  sex?: string | null;
  tradeName?: string | null;
  sunatCondition?: string | null;
  sunatStatus?: string | null;
  legalRepresentativeName?: string | null;
  legalRepresentativeDocument?: string | null;
  alternatePhone?: string | null;
  billingReference?: string | null;
  installationReference?: string | null;
  documentType: CustomerDocument;
  documentNumber: string;
  email: string;
  phone?: string | null;
  billingAddress?: string | null;
  installationAddress?: string | null;
  zone?: string | null;
  district?: string | null;
  province?: string | null;
  department?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  notes?: string | null;
  customerKind?: 'STANDARD' | 'AGREEMENT';
  isActive?: boolean;
}

export interface ContactInput {
  name: string;
  role?: string | null;
  email?: string | null;
  phone?: string | null;
  isPrimary?: boolean;
}

export interface ServiceInput {
  name: string;
  serviceType?: string | null;
  technology?: string | null;
  capacity?: string | null;
  capacityUnit?: string | null;
  planName?: string | null;
  planId?: string | null;
  billingPeriod?: string | null;
  nodeName?: string | null;
  nodeId?: string | null;
  distributionBox?: string | null;
  agreement?: string | null;
  currency?: string | null;
  installationPrice?: string | null;
  rentPrice?: string | null;
  contractDocumentType?: string | null;
  contractNumber?: string | null;
  contractDate?: string | null;
  serviceOrderReference?: string | null;
  serviceOrderDate?: string | null;
  validFrom?: string | null;
  validUntil?: string | null;
  activatedOn?: string | null;
  deactivatedOn?: string | null;
  recordedStatus?: string | null;
  installationBusinessDays?: number | null;
  equipmentDeliveryMode?: string | null;
  equipmentDescription?: string | null;
  equipmentIp?: string | null;
  equipmentPassword?: string | null;
  technicianName?: string | null;
  technicianEmployeeId?: string | null;
  iptvEnabled?: boolean | null;
  iptvNote?: string | null;
  equipmentPickupStatus?: string | null;
  validityAmount?: number | null;
  validityUnit?: string | null;
  validUntilManual?: boolean | null;
  openEndedValidity?: boolean | null;
  requiresEquipment?: boolean | null;
  equipmentAssignments?: EquipmentAssignmentInput[] | null;
  remittanceReference?: string | null;
  recordReference?: string | null;
  observations?: string | null;
  catalogOrigin?: 'CATALOG' | 'CUSTOM' | null;
  customDescription?: string | null;
  billingDateMode?: 'AUTOMATIC' | 'CUSTOM' | null;
  billingDate?: string | null;
}

export interface SupplierInput {
  companyId: string;
  code?: string | null;
  legalName: string;
  tradeName?: string | null;
  taxId?: string | null;
  personType?: string | null;
  countryCode?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  contactName?: string | null;
  notes?: string | null;
  status?: string | null;
  isActive?: boolean;
  billingFrequency?: string | null;
  dueDay?: number | null;
  invoiceEmail?: string | null;
  paymentReference?: string | null;
  supportHours?: string | null;
  supportProcedure?: string | null;
}

export interface SupplierServiceInput {
  name: string;
  description?: string | null;
  currency?: string | null;
  amount?: string | null;
  startedOn?: string | null;
  endedOn?: string | null;
  status?: string | null;
  notes?: string | null;
  serviceType?: string | null;
  capacity?: string | null;
  contractNumber?: string | null;
  contractDate?: string | null;
  installationAmount?: string | null;
  installationCurrency?: string | null;
  clientLabel?: string | null;
  serviceAddress?: string | null;
  assignedCidr?: string | null;
  lanAddress?: string | null;
  gateway?: string | null;
  dnsPrimary?: string | null;
  dnsSecondary?: string | null;
  addressPool?: string | null;
  vlan?: string | null;
  subnetMask?: string | null;
  circuitId?: string | null;
  additionalIdentifier?: string | null;
  billingFrequency?: string | null;
  serviceIdentifier?: string | null;
  technicalNotes?: string | null;
}

export interface SupplierRegisterInput extends SupplierInput {
  services?: SupplierServiceInput[];
  contacts?: Array<{
    level?: number;
    name: string;
    role?: string | null;
    phone?: string | null;
    email?: string | null;
    channel?: string | null;
    schedule?: string | null;
    notes?: string | null;
    isPrimary?: boolean;
  }>;
  bankAccounts?: Array<{
    bankName: string;
    currency: string;
    accountType: string;
    accountNumber: string;
    cci?: string | null;
    holderName: string;
    paymentReference?: string | null;
    swift?: string | null;
    paymentInstructions?: string | null;
  }>;
}

export interface NodeRentalInput {
  nodeName: string;
  address?: string | null;
  currency?: string | null;
  amount?: string | null;
  startedOn?: string | null;
  endedOn?: string | null;
  notes?: string | null;
}

@Injectable()
export class CommercialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly integrations: IntegrationsService,
    private readonly whatsapp: WhatsAppRuntime,
  ) {}

  async listCustomers(actor: ActorContext, query: { companyId?: string; customerType?: string; q?: string; status?: string; page?: string; pageSize?: string; purpose?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'customers.view');
    const base = { deletedAt: null, ...this.scope(actor, query.companyId) };
    const search = this.customerSearch(query.q);
    const customerType = query.customerType === 'DOMESTIC' || query.customerType === 'CORPORATE' ? query.customerType : undefined;
    if (query.page === undefined || query.page === '') {
      const rows = await this.prisma.customer.findMany({
        where: { ...base, ...(customerType ? { customerType } : {}), ...search },
        orderBy: { displayName: 'asc' },
        include: { _count: { select: { services: true } } },
      });
      return rows.map((row) => ({ ...this.customer(row), serviceCount: row._count.services, commercialStatus: commercialStatusOf(row.commercialStatus, row.isActive) }));
    }
    const summary = await this.customerSummary(base);
    const pageSizeLimit = query.purpose === 'export' ? 1000 : 50;
    const pageSize = Math.min(pageSizeLimit, Math.max(1, Number(query.pageSize) || 10));
    const page = Math.max(1, Number(query.page) || 1);
    const where = {
      ...base,
      ...(customerType ? { customerType } : {}),
      ...(query.status === 'ACTIVE' || query.status === 'SUSPENDED' || query.status === 'INACTIVE' ? { commercialStatus: query.status } : {}),
      ...search,
    };
    const [total, rows] = await Promise.all([
      this.prisma.customer.count({ where }),
      this.prisma.customer.findMany({
        where,
        orderBy: { displayName: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          company: { select: { legalName: true } },
          _count: { select: { services: true } },
          services: { where: { deactivatedOn: null }, orderBy: { createdAt: 'asc' }, take: 1, select: { planName: true, name: true } },
        },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        ...this.customer(row),
        companyName: row.company.legalName,
        serviceCount: row._count.services,
        planName: row.services[0]?.planName || row.services[0]?.name || null,
        commercialStatus: commercialStatusOf(row.commercialStatus, row.isActive),
      })),
      total,
      page,
      pageSize,
      summary,
      statusAvailability: 'ok' as const,
    };
  }

  async exportCustomers(actor: ActorContext, input: CustomerExportDto): Promise<CustomerExportFile> {
    const columns = resolveExportColumns(input.columns);
    if (columns.length === 0) {
      throw new AppError('INVALID_EXPORT', 'Seleccione al menos una columna para exportar.', 400);
    }
    if (input.companyId) this.assert(actor, input.companyId, 'customers.view');
    const customerType = resolveExportCustomerType(input.clientType, input.listCustomerType);
    const status = resolveExportStatus(input.status, input.listStatus);
    if (customerType === 'none' || status === 'none') {
      throw new AppError('EMPTY_EXPORT', 'No existen clientes que coincidan con los filtros seleccionados.', 422);
    }
    const includeServices = columns.some((column) => column.id === 'services');
    const rows = await this.prisma.customer.findMany({
      where: {
        deletedAt: null,
        ...this.scope(actor, input.companyId),
        ...(customerType ? { customerType } : {}),
        ...(status === 'ACTIVE' || status === 'SUSPENDED' || status === 'INACTIVE' ? { commercialStatus: status } : {}),
        ...this.customerSearch(input.q),
        ...(input.ids?.length ? { id: { in: input.ids } } : {}),
      },
      orderBy: { displayName: 'asc' },
      include: {
        services: includeServices ? { orderBy: { createdAt: 'asc' }, select: { name: true, planName: true } } : false,
      },
    });
    if (rows.length === 0) {
      throw new AppError('EMPTY_EXPORT', 'No existen clientes que coincidan con los filtros seleccionados.', 422);
    }
    const mapped: CustomerExportRow[] = rows.map((row) => {
      const services = includeServices && Array.isArray(row.services)
        ? [...new Set(row.services.map((service) => (service.planName || service.name).trim()).filter(Boolean))].join('; ')
        : '';
      const latitude = row.latitude == null ? null : Number(row.latitude);
      const longitude = row.longitude == null ? null : Number(row.longitude);
      const district = [row.district, row.province].filter((value) => value?.trim()).join(' / ');
      return {
        code: row.code,
        name: row.displayName,
        clientType: row.customerType === 'CORPORATE' ? 'Corporativo' : 'Doméstico',
        document: `${row.documentType} ${row.documentNumber}`.trim(),
        status: commercialStatusLabel(commercialStatusOf(row.commercialStatus, row.isActive)),
        phone: row.phone?.trim() || '',
        email: row.email,
        address: row.installationAddress?.trim() || '',
        district,
        coordinates: latitude != null && longitude != null && Number.isFinite(latitude) && Number.isFinite(longitude)
          ? `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
          : '',
        latitude: Number.isFinite(latitude) ? latitude : null,
        longitude: Number.isFinite(longitude) ? longitude : null,
        services,
        registeredAt: row.createdAt,
        registeredAtText: limaDateTime(row.createdAt),
      };
    });
    const generatedAt = new Date();
    const generatedBy = `${actor.firstName} ${actor.lastName}`.trim() || actor.email;
    const buffer = await buildCustomerExportFile(input.format, columns, mapped, generatedAt, generatedBy);
    return {
      buffer,
      fileName: customerExportFileName(input.format, input.clientType, generatedAt),
      mimeType: mimeFor(input.format),
    };
  }

  async bulkCustomers(actor: ActorContext, input: { action: 'status'; ids: string[]; status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED'; reason?: string }, meta: RequestMeta) {
    if (input.status !== 'ACTIVE' && input.status !== 'INACTIVE' && input.status !== 'SUSPENDED') {
      throw new AppError('INVALID_STATUS', 'Seleccione el nuevo estado.', 400);
    }
    if ((input.status === 'SUSPENDED' || input.status === 'INACTIVE') && !input.reason?.trim()) {
      throw new AppError('REASON_REQUIRED', 'Indique el motivo del cambio de estado.', 400);
    }
    const updated: string[] = [];
    const failed: Array<{ id: string; message: string }> = [];
    for (const id of input.ids) {
      try {
        const current = await this.customerOrThrow(actor, id, 'customers.manage');
        const fromStatus = commercialStatusOf(current.commercialStatus, current.isActive);
        if (fromStatus === input.status) {
          updated.push(id);
          continue;
        }
        await this.prisma.$transaction(async (tx) => {
          await tx.customer.update({
            where: { id },
            data: { commercialStatus: input.status, isActive: input.status !== 'INACTIVE' },
          });
          await tx.customerStatusChange.create({
            data: {
              companyId: current.companyId,
              customerId: id,
              fromStatus,
              toStatus: input.status,
              reason: input.reason?.trim() || null,
              changedByUserId: actor.userId,
            },
          });
        });
        await this.audit(meta, actor, 'customers.status_changed', id, current.companyId, {
          fromStatus,
          status: input.status,
          reason: input.reason?.trim() || null,
        });
        updated.push(id);
      } catch (error) {
        failed.push({ id, message: error instanceof AppError ? error.message : 'No se pudo actualizar el cliente.' });
      }
    }
    return { updated, failed };
  }

  async notifyCustomers(
    actor: ActorContext,
    input: { ids: string[]; message: string; whatsappSessionId: string; idempotencyKey?: string },
    meta: RequestMeta,
  ) {
    const message = input.message.trim();
    if (!message) throw new AppError('INVALID_MESSAGE', 'Redacte el mensaje de WhatsApp.', 400);
    const session = await this.prisma.whatsAppSession.findFirst({ where: { id: input.whatsappSessionId, deletedAt: null } });
    if (!session) throw new AppError('INVALID_SENDER', 'Seleccione un remitente de WhatsApp.', 400);
    this.assert(actor, session.companyId, 'customers.manage');
    const live = (await this.integrations.syncLive(session.id)) ?? session;
    if (live.status !== 'CONNECTED') {
      throw new AppError('SENDER_UNAVAILABLE', 'El remitente seleccionado no está conectado.', 400);
    }
    const key = input.idempotencyKey?.trim() || randomUUID();
    const existing = await this.prisma.customerNotificationBatch.findUnique({
      where: { idempotencyKey: key },
      include: { items: { include: { customer: { select: { displayName: true, code: true } } } } },
    });
    if (existing) {
      if (existing.companyId !== session.companyId) {
        throw new AppError('INVALID_RECIPIENTS', 'La clave de envío no corresponde a esta empresa.', 409);
      }
      await this.dispatchNotificationBatch(existing.id, session.id, existing.messageBody);
      const resumed = await this.prisma.customerNotificationBatch.findUniqueOrThrow({
        where: { id: existing.id },
        include: { items: { include: { customer: { select: { displayName: true, code: true } } } } },
      });
      return presentNotificationBatch(resumed);
    }
    const customers = await this.prisma.customer.findMany({
      where: { id: { in: input.ids }, deletedAt: null, companyId: session.companyId },
    });
    if (customers.length !== input.ids.length) {
      throw new AppError('INVALID_RECIPIENTS', 'Algunos clientes no pertenecen a la empresa del remitente.', 400);
    }
    for (const customer of customers) this.assert(actor, customer.companyId, 'customers.manage');
    const batch = await this.prisma.customerNotificationBatch.create({
      data: {
        companyId: session.companyId,
        whatsappSessionId: session.id,
        messageBody: message,
        idempotencyKey: key,
        createdByUserId: actor.userId,
        items: {
          create: customers.map((customer) => ({
            customerId: customer.id,
            recipientPhone: customer.phone || customer.alternatePhone,
            status: 'PENDING',
          })),
        },
      },
      include: { items: true },
    });
    await this.dispatchNotificationBatch(batch.id, session.id, message);
    await this.audit(meta, actor, 'customers.notified', batch.id, session.companyId, { recipients: customers.length, sessionId: session.id });
    const saved = await this.prisma.customerNotificationBatch.findUniqueOrThrow({
      where: { id: batch.id },
      include: { items: { include: { customer: { select: { displayName: true, code: true } } } } },
    });
    return presentNotificationBatch(saved);
  }

  private async dispatchNotificationBatch(batchId: string, sessionId: string, message: string) {
    const items = await this.prisma.customerNotificationItem.findMany({
      where: { batchId, status: 'PENDING' },
      include: { customer: { select: { phone: true, alternatePhone: true } } },
    });
    for (const item of items) {
      const phone = normalizePhone(item.customer.phone) ?? normalizePhone(item.customer.alternatePhone);
      if (!phone) {
        await this.prisma.customerNotificationItem.update({
          where: { id: item.id },
          data: { status: 'FAILED', errorMessage: 'El cliente no tiene un teléfono válido para WhatsApp.' },
        });
        continue;
      }
      const result = await this.whatsapp.sendText(sessionId, phone, message, `${batchId}:${item.customerId}`);
      if (result.ok && result.providerResponse) {
        await this.prisma.customerNotificationItem.update({
          where: { id: item.id },
          data: { status: 'SENT', recipientPhone: phone, providerMessageId: result.providerResponse, sentAt: new Date(), errorMessage: null },
        });
      } else {
        await this.prisma.customerNotificationItem.update({
          where: { id: item.id },
          data: { status: 'FAILED', recipientPhone: phone, errorMessage: result.errorMessage ?? 'No se pudo enviar el mensaje.' },
        });
      }
      await wait(800);
    }
  }

  async notificationHistory(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, 'customers.view');
    const rows = await this.prisma.customerNotificationBatch.findMany({
      where: { ...this.scope(actor, companyId) },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { items: { include: { customer: { select: { displayName: true, code: true } } } } },
    });
    return rows.map((row) => presentNotificationBatch(row));
  }

  async statusHistory(actor: ActorContext, customerId: string) {
    const customer = await this.customerOrThrow(actor, customerId, 'customers.view');
    const rows = await this.prisma.customerStatusChange.findMany({
      where: { customerId: customer.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { changedBy: { select: { firstName: true, lastName: true, email: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      fromStatus: row.fromStatus,
      toStatus: row.toStatus,
      reason: row.reason,
      changedAt: row.createdAt.toISOString(),
      changedBy: `${row.changedBy.firstName} ${row.changedBy.lastName}`.trim() || row.changedBy.email,
    }));
  }

  async getCustomer(actor: ActorContext, id: string) {
    const row = await this.customerOrThrow(actor, id, 'customers.view');
    const reveal = hasPermission(actor, 'customers.equipment.view', row.companyId);
    return {
      ...this.customer(row),
      commercialStatus: commercialStatusOf(row.commercialStatus, row.isActive),
      contacts: row.contacts,
      services: row.services.map((service) => this.service(service, reveal)),
    };
  }

  async createCustomer(actor: ActorContext, input: CustomerInput & { services?: ServiceInput[] }, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'customers.manage');
    const services = input.services ?? [];
    if (services.length > 0 && !hasPermission(actor, 'services.manage', input.companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para registrar servicios.', 403);
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const data = this.customerData(input, await this.allocateCode(input.companyId));
      try {
        const createdId = await this.prisma.$transaction(async (tx) => {
          const row = await tx.customer.create({ data });
          for (const item of services) {
            const payload = await this.serviceData(input.companyId, row.id, item);
            const service = await tx.customerService.create({ data: payload });
            await replaceServiceEquipment(tx, input.companyId, service.id, item.requiresEquipment === false ? [] : item.equipmentAssignments ?? undefined);
          }
          return row.id;
        });
        await this.audit(meta, actor, 'customers.created', createdId, input.companyId, { customerType: input.customerType, services: services.length });
        const saved = await this.customerOrThrow(actor, createdId, 'customers.manage');
        const reveal = hasPermission(actor, 'customers.equipment.view', saved.companyId);
        return { ...this.customer(saved), serviceCount: saved.services.length, contacts: saved.contacts, services: saved.services.map((service) => this.service(service, reveal)) };
      } catch (error) {
        const codeTaken = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' && JSON.stringify(error.meta ?? {}).includes('code');
        if (!codeTaken || attempt === 2) this.rethrowUnique(error, 'Ya existe un cliente con ese documento en la empresa.');
      }
    }
    throw new AppError('DUPLICATE_RECORD', 'No se pudo asignar un código de cliente.', 409);
  }

  async updateCustomer(actor: ActorContext, id: string, input: CustomerInput, meta: RequestMeta) {
    const current = await this.customerOrThrow(actor, id, 'customers.manage');
    if (input.companyId !== current.companyId) {
      throw new AppError('COMPANY_MISMATCH', 'El cliente no puede cambiar de empresa.', 409);
    }
    const data = this.customerData(input, current.code);
    try {
      const row = await this.prisma.customer.update({
        where: { id },
        data,
        include: { contacts: true, services: true },
      });
      await this.audit(meta, actor, 'customers.updated', id, row.companyId, { code: row.code });
      const reveal = hasPermission(actor, 'customers.equipment.view', row.companyId);
      return { ...this.customer(row), contacts: row.contacts, services: row.services.map((service) => this.service(service, reveal)) };
    } catch (error) {
      this.rethrowUnique(error, 'Ya existe un cliente con ese documento en la empresa.');
    }
  }

  async saveCustomerEdit(
    actor: ActorContext,
    id: string,
    input: CustomerInput & { updatedServices?: Array<ServiceInput & { id: string }>; newServices?: ServiceInput[]; removedServiceIds?: string[] },
    meta: RequestMeta,
  ) {
    const current = await this.customerOrThrow(actor, id, 'customers.manage');
    if (input.companyId !== current.companyId) {
      throw new AppError('COMPANY_MISMATCH', 'El cliente no puede cambiar de empresa.', 409);
    }
    const updatedServices = input.updatedServices ?? [];
    const newServices = input.newServices ?? [];
    const removedServiceIds = [...new Set(input.removedServiceIds ?? [])];
    if ((updatedServices.length > 0 || newServices.length > 0 || removedServiceIds.length > 0) && !hasPermission(actor, 'services.manage', current.companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para registrar o modificar servicios.', 403);
    }
    const existing = new Map(current.services.map((service) => [service.id, service]));
    for (const item of updatedServices) {
      if (!existing.has(item.id)) throw new AppError('NOT_FOUND', 'Uno de los servicios no pertenece a este cliente.', 404);
    }
    for (const serviceId of removedServiceIds) {
      const service = existing.get(serviceId);
      if (!service) throw new AppError('NOT_FOUND', 'Uno de los servicios no pertenece a este cliente.', 404);
      const linked = (service.contractLinks?.length ?? 0) + (service.workOrders?.length ?? 0) + (service.billingDocuments?.length ?? 0) + (service.collectionObligations?.length ?? 0);
      if (linked > 0) {
        throw new AppError('SERVICE_IN_USE', 'El servicio tiene contratos, órdenes o facturación asociados y no puede quitarse. Desactívelo desde el estado del servicio.', 409);
      }
    }
    const customerData = this.customerData(input, current.code);
    const updatedPayloads: Array<{ id: string; data: Prisma.CustomerServiceUncheckedUpdateInput; previous: (typeof current.services)[number] }> = [];
    for (const item of updatedServices) {
      const previous = existing.get(item.id)!;
      updatedPayloads.push({
        id: item.id,
        data: await this.serviceData(current.companyId, id, item, previous.equipmentSecretCipher, previous),
        previous,
      });
    }
    const createdPayloads: Prisma.CustomerServiceUncheckedCreateInput[] = [];
    for (const item of newServices) {
      createdPayloads.push(await this.serviceData(current.companyId, id, item));
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.customer.update({ where: { id }, data: customerData });
        for (const serviceId of removedServiceIds) {
          await tx.customerServiceEquipment.updateMany({ where: { serviceId, status: 'ASSIGNED' }, data: { status: 'RELEASED' } });
          await tx.customerService.delete({ where: { id: serviceId } });
        }
        for (const item of updatedPayloads) {
          const saved = await tx.customerService.update({ where: { id: item.id }, data: item.data });
          const source = updatedServices.find((row) => row.id === item.id);
          await replaceServiceEquipment(tx, current.companyId, item.id, source?.requiresEquipment === false ? [] : source?.equipmentAssignments ?? undefined);
          const changes = serviceChanges(this.tracked(item.previous), this.tracked({ ...item.previous, ...saved }));
          if (changes.length > 0) {
            await tx.serviceChange.createMany({
              data: changes.map((change) => ({ ...change, serviceId: item.id, changedByUserId: actor.userId })),
            });
          }
        }
        for (let index = 0; index < createdPayloads.length; index += 1) {
          const data = createdPayloads[index]!;
          const source = newServices[index]!;
          const created = await tx.customerService.create({ data });
          await replaceServiceEquipment(tx, current.companyId, created.id, source.requiresEquipment === false ? [] : source.equipmentAssignments ?? undefined);
        }
      });
    } catch (error) {
      this.rethrowUnique(error, 'Ya existe un cliente con ese documento en la empresa.');
    }
    await this.audit(meta, actor, 'customers.updated', id, current.companyId, {
      code: current.code,
      updatedServices: updatedServices.map((item) => item.id),
      newServices: newServices.length,
    });
    for (const item of updatedServices) {
      await this.audit(meta, actor, 'services.updated', item.id, current.companyId, { customerId: id });
    }
    const saved = await this.customerOrThrow(actor, id, 'customers.manage');
    const reveal = hasPermission(actor, 'customers.equipment.view', saved.companyId);
    return { ...this.customer(saved), contacts: saved.contacts, services: saved.services.map((service) => this.service(service, reveal)) };
  }

  async deactivateCustomer(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.customerOrThrow(actor, id, 'customers.manage');
    const fromStatus = commercialStatusOf(current.commercialStatus, current.isActive);
    await this.prisma.$transaction(async (tx) => {
      await tx.customer.update({ where: { id }, data: { isActive: false, commercialStatus: 'INACTIVE', deletedAt: new Date() } });
      await tx.customerStatusChange.create({
        data: {
          companyId: current.companyId,
          customerId: id,
          fromStatus,
          toStatus: 'INACTIVE',
          reason: 'Baja del registro',
          changedByUserId: actor.userId,
        },
      });
    });
    await this.audit(meta, actor, 'customers.deactivated', id, current.companyId, { code: current.code });
    return { status: 'deactivated' as const };
  }

  async addContact(actor: ActorContext, customerId: string, input: ContactInput, meta: RequestMeta) {
    const customer = await this.customerOrThrow(actor, customerId, 'customers.manage');
    const row = await this.prisma.customerContact.create({
      data: {
        customerId,
        name: input.name.trim(),
        role: clean(input.role),
        email: clean(input.email),
        phone: clean(input.phone),
        isPrimary: input.isPrimary === true,
      },
    });
    await this.audit(meta, actor, 'customers.contact_added', customerId, customer.companyId, { contactId: row.id });
    return row;
  }

  async removeContact(actor: ActorContext, customerId: string, contactId: string, meta: RequestMeta) {
    const customer = await this.customerOrThrow(actor, customerId, 'customers.manage');
    const contact = await this.prisma.customerContact.findFirst({ where: { id: contactId, customerId } });
    if (!contact) throw new AppError('NOT_FOUND', 'El contacto no existe.', 404);
    await this.prisma.customerContact.delete({ where: { id: contactId } });
    await this.audit(meta, actor, 'customers.contact_removed', customerId, customer.companyId, { contactId });
    return { status: 'deleted' as const };
  }

  async addService(actor: ActorContext, customerId: string, input: ServiceInput, meta: RequestMeta) {
    const customer = await this.customerOrThrow(actor, customerId, 'services.manage');
    const data = await this.serviceData(customer.companyId, customerId, input);
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.customerService.create({ data });
      await replaceServiceEquipment(tx, customer.companyId, created.id, input.requiresEquipment === false ? [] : input.equipmentAssignments ?? undefined);
      return created;
    });
    await this.audit(meta, actor, 'services.created', row.id, customer.companyId, { customerId, name: row.name });
    const saved = await this.prisma.customerService.findUniqueOrThrow({
      where: { id: row.id },
      include: { equipmentAssignments: { where: { status: 'ASSIGNED' }, include: { product: { include: { brand: true, category: true } }, warehouse: true } } },
    });
    return this.service(saved, hasPermission(actor, 'customers.equipment.view', customer.companyId));
  }

  async updateService(actor: ActorContext, id: string, input: ServiceInput, meta: RequestMeta) {
    const current = await this.prisma.customerService.findUnique({ where: { id } });
    if (!current || !canAccessCompany(actor, current.companyId) || !hasPermission(actor, 'services.manage', current.companyId)) {
      throw new AppError('NOT_FOUND', 'El servicio no existe.', 404);
    }
    const data = await this.serviceData(current.companyId, current.customerId, input, current.equipmentSecretCipher, current);
    const previous = this.tracked(current);
    const next = this.tracked({ ...current, ...data });
    const changes = serviceChanges(previous, next);
    const row = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.customerService.update({ where: { id }, data });
      await replaceServiceEquipment(tx, current.companyId, id, input.requiresEquipment === false ? [] : input.equipmentAssignments ?? undefined);
      if (changes.length > 0) {
        await tx.serviceChange.createMany({
          data: changes.map((change) => ({ ...change, serviceId: id, changedByUserId: actor.userId })),
        });
      }
      return saved;
    });
    await this.audit(meta, actor, 'services.updated', id, current.companyId, { fields: changes.map((change) => change.field) });
    const saved = await this.prisma.customerService.findUniqueOrThrow({
      where: { id: row.id },
      include: { equipmentAssignments: { where: { status: 'ASSIGNED' }, include: { product: { include: { brand: true, category: true } }, warehouse: true } } },
    });
    return this.service(saved, hasPermission(actor, 'customers.equipment.view', current.companyId));
  }

  async serviceHistory(actor: ActorContext, id: string) {
    const current = await this.prisma.customerService.findUnique({ where: { id } });
    const canRead = current ? hasPermission(actor, 'services.view', current.companyId) || hasPermission(actor, 'customers.view', current.companyId) : false;
    if (!current || !canAccessCompany(actor, current.companyId) || !canRead) {
      throw new AppError('NOT_FOUND', 'El servicio no existe.', 404);
    }
    return this.prisma.serviceChange.findMany({ where: { serviceId: id }, orderBy: { createdAt: 'desc' } });
  }

  async listSuppliers(
    actor: ActorContext,
    query: {
      companyId?: string;
      q?: string;
      limit?: number;
      page?: string;
      pageSize?: string;
      status?: string;
      serviceType?: string;
      purpose?: string;
    },
  ) {
    if (query.companyId) this.assert(actor, query.companyId, 'suppliers.view');
    const base = { deletedAt: null, ...this.scope(actor, query.companyId) };
    const search = this.supplierSearch(query.q);
    if (query.page === undefined || query.page === '') {
      const take = query.limit && query.limit > 0 ? Math.min(query.limit, 50) : undefined;
      return this.prisma.supplier.findMany({
        where: { ...base, ...search },
        orderBy: { legalName: 'asc' },
        ...(take ? { take } : {}),
      });
    }
    const pageSizeLimit = query.purpose === 'export' ? 1000 : 50;
    const pageSize = Math.min(pageSizeLimit, Math.max(1, Number(query.pageSize) || 10));
    const page = Math.max(1, Number(query.page) || 1);
    const statusFilter = this.supplierStatusFilter(query.status);
    const serviceType = query.serviceType?.trim();
    const where = {
      ...base,
      ...statusFilter,
      ...search,
      ...(serviceType
        ? {
            services: {
              some: {
                OR: [
                  { serviceType: { contains: serviceType, mode: 'insensitive' as const } },
                  { name: { contains: serviceType, mode: 'insensitive' as const } },
                ],
              },
            },
          }
        : {}),
    };
    const summary = await this.supplierSummary(base);
    const [total, rows] = await Promise.all([
      this.prisma.supplier.count({ where }),
      this.prisma.supplier.findMany({
        where,
        orderBy: { legalName: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          company: { select: { id: true, legalName: true } },
          services: {
            orderBy: { createdAt: 'asc' },
            select: { id: true, name: true, serviceType: true, status: true, capacity: true },
          },
          _count: { select: { services: true } },
        },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        companyId: row.companyId,
        companyName: row.company.legalName,
        code: row.code,
        legalName: row.legalName,
        tradeName: row.tradeName,
        taxId: row.taxId,
        personType: row.personType,
        countryCode: row.countryCode,
        email: row.email,
        phone: row.phone,
        address: row.address,
        contactName: row.contactName,
        notes: row.notes,
        status: row.status,
        isActive: row.isActive,
        serviceCount: row._count.services,
        primaryServiceType: row.services[0]?.serviceType || row.services[0]?.name || null,
        servicesPreview: row.services.slice(0, 3),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
      total,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(total / pageSize)),
      summary,
    };
  }

  async listProviderServices(
    actor: ActorContext,
    query: { companyId?: string; q?: string; status?: string; serviceType?: string; page?: string; pageSize?: string },
  ) {
    if (query.companyId) this.assert(actor, query.companyId, 'suppliers.view');
    const scope = this.scope(actor, query.companyId);
    const q = query.q?.trim();
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const page = Math.max(1, Number(query.page) || 1);
    const where = {
      ...scope,
      ...(query.status?.trim() ? { status: { equals: query.status.trim(), mode: 'insensitive' as const } } : {}),
      ...(query.serviceType?.trim()
        ? {
            OR: [
              { serviceType: { contains: query.serviceType.trim(), mode: 'insensitive' as const } },
              { name: { contains: query.serviceType.trim(), mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { serviceType: { contains: q, mode: 'insensitive' as const } },
              { clientLabel: { contains: q, mode: 'insensitive' as const } },
              { serviceAddress: { contains: q, mode: 'insensitive' as const } },
              { serviceIdentifier: { contains: q, mode: 'insensitive' as const } },
              { contractNumber: { contains: q, mode: 'insensitive' as const } },
              { supplier: { legalName: { contains: q, mode: 'insensitive' as const } } },
              { supplier: { tradeName: { contains: q, mode: 'insensitive' as const } } },
              { supplier: { code: { contains: q, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
    };
    const summaryBase = { ...scope };
    const [total, rows, registered, active, implementing, deactivated] = await Promise.all([
      this.prisma.supplierService.count({ where }),
      this.prisma.supplierService.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          supplier: { select: { id: true, code: true, legalName: true, tradeName: true, status: true } },
          company: { select: { id: true, legalName: true } },
        },
      }),
      this.prisma.supplierService.count({ where: summaryBase }),
      this.prisma.supplierService.count({ where: { ...summaryBase, status: { equals: 'Activado', mode: 'insensitive' } } }),
      this.prisma.supplierService.count({ where: { ...summaryBase, status: { equals: 'En implementación', mode: 'insensitive' } } }),
      this.prisma.supplierService.count({
        where: {
          ...summaryBase,
          OR: [
            { status: { equals: 'Desactivado', mode: 'insensitive' } },
            { status: { equals: 'Suspendido', mode: 'insensitive' } },
          ],
        },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        ...presentSupplierService({ ...row, changes: [] }),
        supplierId: row.supplierId,
        supplierCode: row.supplier.code,
        supplierName: row.supplier.tradeName || row.supplier.legalName,
        companyId: row.companyId,
        companyName: row.company.legalName,
      })),
      total,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(total / pageSize)),
      summary: { registered, active, implementing, deactivated },
    };
  }

  async deleteSupplier(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.supplierOrThrow(actor, id, 'suppliers.manage');
    const [billingCount, recordCount, rentalCount] = await Promise.all([
      this.prisma.receivedBillingDocument.count({ where: { supplierId: id } }),
      this.prisma.companyServiceRecord.count({ where: { supplierId: id, deletedAt: null } }),
      this.prisma.nodeRental.count({ where: { supplierId: id } }),
    ]);
    if (billingCount > 0 || recordCount > 0 || rentalCount > 0) {
      throw new AppError('SUPPLIER_IN_USE', 'El proveedor tiene registros relacionados. No se puede eliminar.', 409);
    }
    await this.prisma.supplier.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false, status: 'INACTIVE', updatedByUserId: actor.userId },
    });
    await this.audit(meta, actor, 'suppliers.deleted', id, current.companyId, { code: current.code });
    return { status: 'deleted' as const };
  }

  async getSupplier(actor: ActorContext, id: string) {
    const row = await this.supplierOrThrow(actor, id, 'suppliers.view');
    const [services, nodeRentals, contacts, bankAccounts, company] = await Promise.all([
      this.prisma.supplierService.findMany({ where: { supplierId: id }, orderBy: { name: 'asc' }, include: { changes: { orderBy: { createdAt: 'desc' } } } }),
      this.prisma.nodeRental.findMany({ where: { supplierId: id }, orderBy: { nodeName: 'asc' } }),
      this.prisma.supplierContact.findMany({ where: { supplierId: id }, orderBy: [{ isPrimary: 'desc' }, { level: 'asc' }] }),
      this.prisma.supplierBankAccount.findMany({ where: { supplierId: id }, orderBy: { createdAt: 'desc' } }),
      this.prisma.company.findUnique({ where: { id: row.companyId }, select: { id: true, legalName: true } }),
    ]);
    const relatedIds = [id, ...services.map((service) => service.id), ...contacts.map((contact) => contact.id), ...bankAccounts.map((account) => account.id)];
    const auditRows = await this.prisma.auditLog.findMany({
      where: { entityType: 'supplier', entityId: { in: relatedIds }, companyId: row.companyId },
      orderBy: { createdAt: 'desc' },
      take: 40,
      include: { user: { select: { firstName: true, lastName: true, email: true } } },
    });
    return {
      ...row,
      companyName: company?.legalName ?? null,
      services: services.map(presentSupplierService),
      nodeRentals: nodeRentals.map(presentRental),
      contacts,
      bankAccounts: bankAccounts.map((account) => this.maskBank(account)),
      audit: auditRows.map((item) => ({
        id: item.id,
        action: item.action,
        entityId: item.entityId,
        createdAt: item.createdAt,
        userName: item.user ? `${item.user.firstName} ${item.user.lastName}`.trim() : null,
        userEmail: item.user?.email ?? null,
        values: item.newValues,
      })),
    };
  }

  async createSupplier(actor: ActorContext, input: SupplierInput, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'suppliers.manage');
    this.assertSupplierGeneral(input, false);
    await this.assertUniqueTax(input.companyId, input.taxId);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const code = input.code?.trim() ? input.code.trim().toUpperCase() : await this.allocateSupplierCode(input.companyId);
        const row = await this.prisma.supplier.create({
          data: {
            ...this.supplierData({ ...input, code }),
            createdByUserId: actor.userId,
            updatedByUserId: actor.userId,
          },
        });
        await this.audit(meta, actor, 'suppliers.created', row.id, row.companyId, { code: row.code, taxId: row.taxId });
        return row;
      } catch (error) {
        const codeTaken = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
        if (!codeTaken || attempt === 2 || input.code?.trim()) this.rethrowUnique(error, 'Ya existe un proveedor con ese código o RUC en la empresa.');
      }
    }
    throw new AppError('DUPLICATE_RECORD', 'No se pudo asignar un código de proveedor.', 409);
  }

  async registerSupplier(actor: ActorContext, input: SupplierRegisterInput, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'suppliers.manage');
    this.assertSupplierGeneral(input, true);
    await this.assertUniqueTax(input.companyId, input.taxId);
    for (const service of input.services ?? []) {
      if (!service.name?.trim()) continue;
      this.assertSupplierService(service);
    }
    for (const contact of input.contacts ?? []) {
      if (!contact.name?.trim()) continue;
      this.assertSupplierContact(contact, input.countryCode);
    }
    if (input.bankAccounts?.length && !hasPermission(actor, 'suppliers.banking.manage', input.companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para registrar cuentas bancarias.', 403);
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const code = input.code?.trim() ? input.code.trim().toUpperCase() : await this.allocateSupplierCode(input.companyId);
        const created = await this.prisma.$transaction(async (tx) => {
          const supplier = await tx.supplier.create({
            data: {
              ...this.supplierData({ ...input, code }),
              createdByUserId: actor.userId,
              updatedByUserId: actor.userId,
            },
          });
          for (const service of input.services ?? []) {
            if (!service.name?.trim()) continue;
            await tx.supplierService.create({
              data: { ...this.supplierServiceData(service), companyId: supplier.companyId, supplierId: supplier.id },
            });
          }
          for (const contact of input.contacts ?? []) {
            if (!contact.name?.trim()) continue;
            await tx.supplierContact.create({
              data: {
                supplierId: supplier.id,
                level: contact.level != null && contact.level >= 0 ? contact.level : 1,
                name: contact.name.trim(),
                role: clean(contact.role),
                phone: clean(contact.phone),
                email: clean(contact.email),
                channel: clean(contact.channel),
                schedule: clean(contact.schedule),
                notes: clean(contact.notes),
                isPrimary: contact.isPrimary === true,
              },
            });
          }
          if (input.bankAccounts?.length) {
            const key = this.config.values.taxCredentialsKey ?? '';
            for (const bank of input.bankAccounts) {
              const account = bank.accountNumber.replace(/\s/g, '');
              if (!/^\d{6,30}$/.test(account)) throw new AppError('INVALID_ACCOUNT', 'Verifique el número de cuenta.', 400);
              const cciMessage = cciError(bank.cci);
              if (cciMessage) throw new AppError('INVALID_ACCOUNT', cciMessage, 400);
              const swift = bank.swift?.trim();
              if (swift && !/^[A-Za-z0-9]{8}([A-Za-z0-9]{3})?$/.test(swift)) {
                throw new AppError('INVALID_ACCOUNT', 'El SWIFT debe tener 8 u 11 caracteres alfanuméricos.', 400);
              }
              await tx.supplierBankAccount.create({
                data: {
                  supplierId: supplier.id,
                  bankName: bank.bankName.trim(),
                  currency: bank.currency,
                  accountType: bank.accountType.trim(),
                  accountCipher: encryptSecret(account, key),
                  accountLast4: lastDigits(account),
                  cciCipher: bank.cci?.trim() ? encryptSecret(bank.cci.trim(), key) : null,
                  cciLast4: bank.cci?.trim() ? lastDigits(bank.cci) : null,
                  holderName: bank.holderName.trim(),
                  paymentReference: clean(bank.paymentReference),
                  swift: clean(bank.swift),
                  paymentInstructions: clean(bank.paymentInstructions),
                },
              });
            }
          }
          return supplier;
        });
        await this.audit(meta, actor, 'suppliers.created', created.id, created.companyId, {
          code: created.code,
          taxId: created.taxId,
          services: input.services?.length ?? 0,
          contacts: input.contacts?.length ?? 0,
          bankAccounts: input.bankAccounts?.length ?? 0,
        });
        return this.getSupplier(actor, created.id);
      } catch (error) {
        if (error instanceof AppError) throw error;
        const codeTaken = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
        if (!codeTaken || attempt === 2 || input.code?.trim()) this.rethrowUnique(error, 'Ya existe un proveedor con ese código o RUC en la empresa.');
      }
    }
    throw new AppError('DUPLICATE_RECORD', 'No se pudo registrar el proveedor.', 409);
  }

  async updateSupplier(actor: ActorContext, id: string, input: SupplierInput, meta: RequestMeta) {
    const current = await this.supplierOrThrow(actor, id, 'suppliers.manage');
    if (input.companyId !== current.companyId) throw new AppError('COMPANY_MISMATCH', 'El proveedor no puede cambiar de empresa.', 409);
    this.assertSupplierGeneral(input, false);
    await this.assertUniqueTax(input.companyId, input.taxId, id);
    try {
      const row = await this.prisma.supplier.update({
        where: { id },
        data: {
          ...this.supplierData({ ...input, code: input.code?.trim() ? input.code : current.code }),
          updatedByUserId: actor.userId,
        },
      });
      await this.audit(meta, actor, 'suppliers.updated', id, row.companyId, {
        code: row.code,
        status: row.status,
        taxId: row.taxId,
        previousStatus: current.status,
      });
      return row;
    } catch (error) {
      this.rethrowUnique(error, 'Ya existe un proveedor con ese código o RUC en la empresa.');
    }
  }

  async lookupSupplierRuc(actor: ActorContext, number: string, meta: RequestMeta) {
    if (!isGeneralAdministrator(actor)) this.assert(actor, actor.activeCompanyId ?? '', 'suppliers.manage');
    if (!/^\d{11}$/.test(number)) throw new AppError('INVALID_DOCUMENT', 'El RUC debe contener exactamente 11 dígitos.', 400);
    const factiliza = this.config.values.factiliza;
    const result = await lookupFactiliza(factiliza.baseUrl, factiliza.token, factiliza.timeoutMs, 'ruc', number);
    await this.audit(meta, actor, 'suppliers.lookup', actor.userId, actor.activeCompanyId, { source: 'ruc', number });
    return result;
  }

  async addSupplierService(actor: ActorContext, supplierId: string, input: SupplierServiceInput, meta: RequestMeta) {
    const supplier = await this.supplierOrThrow(actor, supplierId, 'suppliers.manage');
    this.assertSupplierService(input);
    const row = await this.prisma.supplierService.create({ data: { ...this.supplierServiceData(input), companyId: supplier.companyId, supplierId } });
    await this.audit(meta, actor, 'suppliers.service_created', row.id, supplier.companyId, { supplierId, name: row.name });
    return presentSupplierService({ ...row, changes: [] });
  }

  async updateSupplierService(actor: ActorContext, id: string, input: SupplierServiceInput, meta: RequestMeta) {
    const current = await this.prisma.supplierService.findUnique({ where: { id } });
    if (!current || !canAccessCompany(actor, current.companyId) || !hasPermission(actor, 'suppliers.manage', current.companyId)) {
      throw new AppError('NOT_FOUND', 'El servicio del proveedor no existe.', 404);
    }
    this.assertSupplierService(input);
    const data = this.supplierServiceData(input);
    const previous = { amount: decimalText(current.amount), status: current.status, currency: current.currency };
    const next = { amount: decimalText(data.amount ?? null), status: data.status ?? null, currency: data.currency ?? null };
    const changes = (['amount', 'status', 'currency'] as const).flatMap((field) =>
      previous[field] === next[field] ? [] : [{ field, previousValue: previous[field], nextValue: next[field] }],
    );
    const row = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.supplierService.update({ where: { id }, data });
      if (changes.length > 0) {
        await tx.supplierServiceChange.createMany({
          data: changes.map((change) => ({ ...change, supplierServiceId: id, changedByUserId: actor.userId })),
        });
      }
      return saved;
    });
    await this.audit(meta, actor, 'suppliers.service_updated', id, current.companyId, { fields: changes.map((change) => change.field) });
    return presentSupplierService({ ...row, changes });
  }

  async addNodeRental(actor: ActorContext, supplierId: string, input: NodeRentalInput, meta: RequestMeta) {
    const supplier = await this.supplierOrThrow(actor, supplierId, 'suppliers.manage');
    const row = await this.prisma.nodeRental.create({
      data: {
        companyId: supplier.companyId,
        supplierId,
        nodeName: input.nodeName.trim(),
        address: clean(input.address),
        currency: currency(input.currency),
        amount: money(input.amount, 'El importe'),
        startedOn: day(input.startedOn),
        endedOn: day(input.endedOn),
        notes: clean(input.notes),
      },
    });
    await this.audit(meta, actor, 'suppliers.rental_created', row.id, supplier.companyId, { supplierId, nodeName: row.nodeName });
    return presentRental(row);
  }

  private customerData(input: CustomerInput, code: string) {
    const identity = customerIdentityError({
      customerType: input.customerType,
      documentType: input.documentType,
      documentNumber: input.documentNumber,
      email: input.email,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
    });
    if (identity) throw new AppError('INVALID_CUSTOMER', identity, 400);
    const phone = input.phone?.replace(/\D/g, '') ?? '';
    if (!/^\d{9}$/.test(phone)) throw new AppError('INVALID_CUSTOMER', 'El teléfono principal debe tener 9 dígitos.', 400);
    const givenNames = clean(input.givenNames);
    const paternalSurname = clean(input.paternalSurname);
    const maternalSurname = clean(input.maternalSurname);
    const legalName = clean(input.displayName);
    const displayName = input.customerType === 'DOMESTIC'
      ? [givenNames, paternalSurname, maternalSurname].filter(Boolean).join(' ')
      : legalName ?? '';
    if (input.customerType === 'DOMESTIC' && (!givenNames || !paternalSurname)) {
      throw new AppError('INVALID_CUSTOMER', 'Indique los nombres y el apellido paterno.', 400);
    }
    if (!displayName) throw new AppError('INVALID_CUSTOMER', 'Indique la razón social.', 400);
    const sex = clean(input.sex);
    if (sex && sex !== 'FEMALE' && sex !== 'MALE' && sex !== 'UNDISCLOSED') {
      throw new AppError('INVALID_CUSTOMER', 'El sexo indicado no es válido.', 400);
    }
    const alternate = input.alternatePhone?.replace(/\D/g, '') ?? '';
    if (alternate && !/^\d{7,15}$/.test(alternate)) {
      throw new AppError('INVALID_CUSTOMER', 'El teléfono alternativo debe tener entre 7 y 15 dígitos.', 400);
    }
    return {
      companyId: input.companyId,
      customerType: input.customerType,
      code,
      displayName,
      documentType: input.documentType,
      documentNumber: input.documentNumber.trim().toUpperCase(),
      email: input.email.trim().toLowerCase(),
      phone,
      billingAddress: clean(input.billingAddress),
      installationAddress: clean(input.installationAddress),
      zone: clean(input.zone),
      district: clean(input.district),
      province: clean(input.province),
      department: clean(input.department),
      latitude: input.latitude?.trim() ? new Prisma.Decimal(input.latitude.trim()) : null,
      longitude: input.longitude?.trim() ? new Prisma.Decimal(input.longitude.trim()) : null,
      notes: clean(input.notes),
      ...(input.customerKind ? { customerKind: input.customerKind } : {}),
      givenNames,
      paternalSurname,
      maternalSurname,
      birthDate: day(input.birthDate),
      sex,
      tradeName: clean(input.tradeName),
      sunatCondition: clean(input.sunatCondition),
      sunatStatus: clean(input.sunatStatus),
      legalRepresentativeName: clean(input.legalRepresentativeName),
      legalRepresentativeDocument: clean(input.legalRepresentativeDocument),
      alternatePhone: alternate || null,
      billingReference: clean(input.billingReference),
      installationReference: clean(input.installationReference),
      ...(input.isActive === undefined ? {} : { isActive: input.isActive, commercialStatus: input.isActive ? 'ACTIVE' : 'INACTIVE' }),
    };
  }

  private async allocateCode(companyId: string): Promise<string> {
    const rows = await this.prisma.customer.findMany({ where: { companyId, code: { startsWith: 'CLI-' } }, select: { code: true } });
    const max = rows.reduce((highest, row) => {
      const match = /^CLI-(\d+)$/.exec(row.code);
      return match ? Math.max(highest, Number(match[1])) : highest;
    }, 0);
    return `CLI-${String(max + 1).padStart(5, '0')}`;
  }

  async lookupNodes(actor: ActorContext, query: { companyId?: string; q?: string }) {
    const companyId = query.companyId?.trim() || actor.activeCompanyId || '';
    this.assertAny(actor, companyId, ['customers.view', 'customers.manage', 'services.view', 'services.manage']);
    const term = query.q?.trim() ?? '';
    const rows = await this.prisma.networkNode.findMany({
      where: {
        companyId,
        deletedAt: null,
        ...(term
          ? {
              OR: [
                { name: { contains: term, mode: 'insensitive' } },
                { code: { contains: term, mode: 'insensitive' } },
                { district: { contains: term, mode: 'insensitive' } },
                { zoneLabel: { contains: term, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      take: 20,
      select: { id: true, code: true, name: true, district: true, zoneLabel: true, operationalStatus: true },
    });
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      secondary: [row.code, row.district || row.zoneLabel].filter(Boolean).join(' · '),
      operationalStatus: row.operationalStatus,
    }));
  }

  async lookupTechnicians(actor: ActorContext, query: { companyId?: string; q?: string }) {
    const companyId = query.companyId?.trim() || actor.activeCompanyId || '';
    this.assertAny(actor, companyId, ['customers.view', 'customers.manage', 'services.view', 'services.manage']);
    const term = query.q?.trim() ?? '';
    const rows = await this.prisma.employee.findMany({
      where: {
        companyId,
        deletedAt: null,
        employmentStatus: 'ACTIVE',
        ...(term
          ? {
              OR: [
                { firstName: { contains: term, mode: 'insensitive' } },
                { lastName: { contains: term, mode: 'insensitive' } },
                { documentNumber: { contains: term, mode: 'insensitive' } },
                { jobTitle: { contains: term, mode: 'insensitive' } },
                { paternalSurname: { contains: term, mode: 'insensitive' } },
                { maternalSurname: { contains: term, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: 20,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        paternalSurname: true,
        maternalSurname: true,
        documentType: true,
        documentNumber: true,
        jobTitle: true,
        department: true,
        employmentStatus: true,
        company: { select: { legalName: true } },
        area: { select: { name: true } },
      },
    });
    const canSeeDocument = hasPermission(actor, 'staff.view', companyId) || hasPermission(actor, 'employees.manage', companyId) || hasPermission(actor, 'customers.manage', companyId);
    return rows.map((row) => ({
      id: row.id,
      fullName: `${row.firstName} ${row.lastName}`.trim(),
      document: canSeeDocument ? `${row.documentType} ${row.documentNumber}` : null,
      jobTitle: row.jobTitle,
      areaName: row.area?.name ?? row.department,
      employmentStatus: row.employmentStatus,
      companyName: row.company.legalName,
      secondary: [canSeeDocument ? `${row.documentType} ${row.documentNumber}` : null, row.jobTitle, row.area?.name ?? row.department, row.company.legalName, row.employmentStatus].filter(Boolean).join(' · '),
    }));
  }

  async lookupCatalogs(actor: ActorContext, query: { companyId?: string }) {
    const companyId = query.companyId?.trim() || actor.activeCompanyId || '';
    this.assertAny(actor, companyId, ['customers.view', 'customers.manage', 'services.view', 'services.manage']);
    const serviceTypes = await this.prisma.serviceType.findMany({
      where: { companyId, isActive: true, deletedAt: null },
      orderBy: { name: 'asc' },
      select: { id: true, code: true, name: true },
    });
    return {
      serviceTypes,
      capacityUnits: ['Kbps', 'Mbps', 'Gbps'],
    };
  }

  async lookupEquipment(actor: ActorContext, query: { companyId?: string; q?: string; serviceId?: string }) {
    const companyId = query.companyId?.trim() || actor.activeCompanyId || '';
    this.assertAny(actor, companyId, ['customers.manage', 'services.manage', 'customers.equipment.view']);
    const term = query.q?.trim() ?? '';
    const products = await this.prisma.product.findMany({
      where: {
        companyId,
        deletedAt: null,
        isActive: true,
        ...(term
          ? {
              OR: [
                { code: { contains: term, mode: 'insensitive' } },
                { name: { contains: term, mode: 'insensitive' } },
                { model: { contains: term, mode: 'insensitive' } },
                { barcode: { contains: term, mode: 'insensitive' } },
                { brand: { name: { contains: term, mode: 'insensitive' } } },
                { category: { name: { contains: term, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: { brand: { select: { name: true } }, category: { select: { name: true } } },
      orderBy: { name: 'asc' },
      take: 20,
    });
    const availability = await productAvailability(this.prisma, companyId, products.map((row) => row.id));
    if (query.serviceId) {
      const current = await this.prisma.customerServiceEquipment.findMany({
        where: { serviceId: query.serviceId, status: 'ASSIGNED' },
        select: { productId: true },
      });
      for (const row of current) {
        const stock = availability.get(row.productId);
        if (stock) stock.quantity += 1;
      }
    }
    return products.map((row) => {
      const stock = availability.get(row.id);
      const available = stock?.quantity ?? 0;
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        type: row.category.name,
        brand: row.brand?.name ?? null,
        model: row.model,
        serialNumber: row.barcode,
        requiresSerial: row.requiresSerial,
        available: available > 0,
        availableQuantity: available,
        warehouses: stock?.warehouses ?? [],
      };
    });
  }

  private async serviceData(
    companyId: string,
    customerId: string,
    input: ServiceInput,
    currentCipher?: string | null,
    current?: {
      nodeId: string | null;
      nodeName: string | null;
      technicianEmployeeId: string | null;
      technicianName: string | null;
      iptvEnabled: boolean;
      iptvNote: string | null;
      planId?: string | null;
      billingPeriod?: string | null;
      catalogOrigin?: string | null;
      customDescription?: string | null;
      billingDateMode?: string | null;
      billingDate?: Date | null;
    },
  ) {
    const installation = money(input.installationPrice, 'El precio de instalación');
    const rent = money(input.rentPrice, 'El precio de renta');
    if (input.installationBusinessDays != null && (!Number.isInteger(input.installationBusinessDays) || input.installationBusinessDays < 0)) {
      throw new AppError('INVALID_SERVICE', 'El plazo de instalación debe ser un número de días igual o mayor que cero.', 400);
    }
    const node = input.nodeId === undefined && input.nodeName === undefined && current
      ? { id: current.nodeId, name: current.nodeName }
      : await this.resolveNode(companyId, input.nodeId, input.nodeName);
    const technician = input.technicianEmployeeId === undefined && input.technicianName === undefined && current
      ? { id: current.technicianEmployeeId, name: current.technicianName }
      : await this.resolveTechnician(companyId, input.technicianEmployeeId, input.technicianName, current);
    const iptvEnabled = (clean(input.name) ?? '').toLocaleLowerCase('es') === 'iptv';
    const iptvNote = iptvEnabled
      ? (clean(input.iptvNote === undefined ? current?.iptvNote : input.iptvNote) || clean(input.planName) || clean(input.serviceType) || clean(input.name) || 'IPTV')
      : null;
    const capacity = clean(input.capacity);
    const capacityUnit = clean(input.capacityUnit);
    if (capacity || capacityUnit) {
      const issue = capacityError(capacity, capacityUnit);
      if (issue) throw new AppError('INVALID_SERVICE', issue, 400);
    }
    const catalogOrigin = input.catalogOrigin === 'CUSTOM' || (current?.catalogOrigin === 'CUSTOM' && input.catalogOrigin !== 'CATALOG')
      ? 'CUSTOM'
      : 'CATALOG';
    if (catalogOrigin === 'CUSTOM' && !clean(input.customDescription) && !clean(current?.customDescription)) {
      throw new AppError('INVALID_SERVICE', 'Indique la descripción del servicio personalizado.', 400);
    }
    const planId = catalogOrigin === 'CUSTOM'
      ? null
      : await this.resolveCatalogPlan(companyId, input.name, input.planId, current?.planId ?? null);
    let billingPeriod = clean(input.billingPeriod) || current?.billingPeriod || null;
    if (!billingPeriod && planId) {
      const plan = await this.prisma.servicePlan.findFirst({ where: { id: planId, companyId }, select: { billingPeriod: true } });
      billingPeriod = plan?.billingPeriod ?? null;
    }
    const billingDateMode = input.billingDateMode === 'CUSTOM' ? 'CUSTOM' : (input.billingDateMode === 'AUTOMATIC' ? 'AUTOMATIC' : (current?.billingDateMode === 'CUSTOM' ? 'CUSTOM' : 'AUTOMATIC'));
    const billingDate = billingDateMode === 'CUSTOM'
      ? (input.billingDate === undefined ? (current?.billingDate ?? null) : day(input.billingDate))
      : null;
    if (billingDateMode === 'CUSTOM' && !billingDate) {
      throw new AppError('INVALID_SERVICE', 'Indique la fecha de cobro del servicio.', 400);
    }
    const start = clean(input.validFrom) || clean(input.contractDate);
    const openEnded = input.openEndedValidity === true;
    const amount = input.validityAmount == null || Number.isNaN(Number(input.validityAmount))
      ? null
      : Math.trunc(Number(input.validityAmount));
    const unit = clean(input.validityUnit);
    let validUntil = openEnded ? null : clean(input.validUntil);
    const validUntilManual = input.validUntilManual === true;
    if (!openEnded && !validUntilManual && start && amount && (unit === 'MONTHS' || unit === 'DAYS') && !validUntil) {
      validUntil = addContractValidity(start, amount, unit);
    }
    const validityIssue = validityError({
      contractDate: start,
      validityAmount: amount,
      validityUnit: unit,
      validUntil,
      validUntilManual,
      openEndedValidity: openEnded,
    });
    if (validityIssue) throw new AppError('INVALID_SERVICE', validityIssue, 400);
    return {
      companyId,
      customerId,
      name: input.name.trim(),
      serviceType: clean(input.serviceType),
      technology: clean(input.technology),
      capacity,
      capacityUnit,
      planName: clean(input.planName),
      planId,
      billingPeriod,
      nodeName: node.name,
      nodeId: node.id,
      distributionBox: clean(input.distributionBox),
      agreement: clean(input.agreement),
      currency: currency(input.currency),
      installationPrice: installation,
      rentPrice: rent,
      contractDocumentType: clean(input.contractDocumentType),
      contractNumber: clean(input.contractNumber),
      contractDate: day(input.contractDate),
      serviceOrderReference: clean(input.serviceOrderReference),
      serviceOrderDate: day(input.serviceOrderDate),
      validFrom: day(start),
      validUntil: day(validUntil),
      activatedOn: day(input.activatedOn),
      deactivatedOn: day(input.deactivatedOn),
      recordedStatus: clean(input.recordedStatus),
      installationBusinessDays: input.installationBusinessDays ?? null,
      equipmentDeliveryMode: clean(input.equipmentDeliveryMode),
      equipmentDescription: clean(input.equipmentDescription),
      equipmentIp: clean(input.equipmentIp),
      equipmentSecretCipher: this.secret(input.equipmentPassword, currentCipher),
      technicianName: technician.name,
      technicianEmployeeId: technician.id,
      iptvEnabled,
      iptvNote,
      equipmentPickupStatus: clean(input.equipmentPickupStatus),
      validityAmount: amount,
      validityUnit: unit,
      validUntilManual,
      openEndedValidity: openEnded,
      requiresEquipment: input.requiresEquipment !== false,
      remittanceReference: clean(input.remittanceReference),
      recordReference: clean(input.recordReference),
      observations: clean(input.observations),
      catalogOrigin,
      customDescription: catalogOrigin === 'CUSTOM' ? clean(input.customDescription === undefined ? current?.customDescription : input.customDescription) : null,
      billingDateMode,
      billingDate,
    };
  }

  async lookupDocument(actor: ActorContext, kind: 'dni' | 'ruc', number: string, meta: RequestMeta) {
    if (!isGeneralAdministrator(actor)) this.assert(actor, actor.activeCompanyId ?? '', 'customers.manage');
    const normalized = number.trim();
    const pattern = kind === 'dni' ? /^\d{8}$/ : /^\d{11}$/;
    if (!pattern.test(normalized)) throw new AppError('INVALID_DOCUMENT', kind === 'dni' ? 'El DNI debe contener exactamente 8 dígitos.' : 'El RUC debe contener exactamente 11 dígitos.', 400);
    const factiliza = this.config.values.factiliza;
    const result = await lookupFactiliza(factiliza.baseUrl, factiliza.token, factiliza.timeoutMs, kind, normalized);
    await this.audit(meta, actor, 'customers.lookup', actor.userId, actor.activeCompanyId, { source: kind });
    return result;
  }

  async saveHousingImage(actor: ActorContext, id: string, file: { buffer: Buffer; mimeType: string }, meta: RequestMeta) {
    const current = await this.customerOrThrow(actor, id, 'customers.manage');
    const mime = detectImage(file.buffer);
    if (!mime || mime !== file.mimeType || file.buffer.length > 5 * 1024 * 1024) {
      throw new AppError('INVALID_PHOTO', 'La imagen debe ser JPEG, PNG o WebP de hasta 5 MB.', 400);
    }
    const extension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const relative = path.posix.join('customers', current.companyId, current.id, `${randomUUID()}.${extension}`);
    const root = path.resolve(this.config.values.employeeFilesDir, '..', 'customer-files');
    const absolute = path.resolve(root, relative);
    if (!absolute.startsWith(root)) throw new AppError('INVALID_PHOTO', 'La ruta de la imagen no es válida.', 400);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    await this.prisma.customer.update({
      where: { id },
      data: { housingImagePath: relative, housingImageFileName: `${randomUUID()}.${extension}`, housingImageMimeType: mime, housingImageSizeBytes: BigInt(file.buffer.length), housingImageUpdatedAt: new Date() },
    });
    await this.audit(meta, actor, 'customers.housing_image.updated', id, current.companyId, { stored: true });
    return { hasHousingImage: true };
  }

  async housingImage(actor: ActorContext, id: string) {
    const current = await this.customerOrThrow(actor, id, 'customers.view');
    if (!current.housingImagePath || !current.housingImageMimeType) throw new AppError('NOT_FOUND', 'El cliente no tiene imagen de vivienda.', 404);
    const root = path.resolve(this.config.values.employeeFilesDir, '..', 'customer-files');
    const absolute = path.resolve(root, current.housingImagePath);
    if (!absolute.startsWith(root)) throw new AppError('NOT_FOUND', 'El cliente no tiene imagen de vivienda.', 404);
    return { buffer: await readFile(absolute), mimeType: current.housingImageMimeType };
  }

  async removeHousingImage(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.customerOrThrow(actor, id, 'customers.manage');
    if (current.housingImagePath) {
      const root = path.resolve(this.config.values.employeeFilesDir, '..', 'customer-files');
      const absolute = path.resolve(root, current.housingImagePath);
      if (absolute.startsWith(root)) await rm(absolute, { force: true });
    }
    await this.prisma.customer.update({
      where: { id },
      data: { housingImagePath: null, housingImageFileName: null, housingImageMimeType: null, housingImageSizeBytes: null, housingImageUpdatedAt: null },
    });
    await this.audit(meta, actor, 'customers.housing_image.removed', id, current.companyId, { stored: false });
    return { hasHousingImage: false };
  }

  async addSupplierContact(
    actor: ActorContext,
    supplierId: string,
    input: {
      level?: number;
      name: string;
      role?: string | null;
      phone?: string | null;
      email?: string | null;
      channel?: string | null;
      schedule?: string | null;
      notes?: string | null;
      isPrimary?: boolean;
    },
    meta: RequestMeta,
  ) {
    const supplier = await this.supplierOrThrow(actor, supplierId, 'suppliers.manage');
    this.assertSupplierContact(input, supplier.countryCode);
    const row = await this.prisma.supplierContact.create({
      data: {
        supplierId,
        level: input.level != null && input.level >= 0 ? input.level : 1,
        name: input.name.trim(),
        role: clean(input.role),
        phone: clean(input.phone),
        email: clean(input.email),
        channel: clean(input.channel),
        schedule: clean(input.schedule),
        notes: clean(input.notes),
        isPrimary: input.isPrimary === true,
      },
    });
    await this.audit(meta, actor, 'suppliers.contact_created', row.id, supplier.companyId, { supplierId, level: row.level });
    return row;
  }

  async addBankAccount(
    actor: ActorContext,
    supplierId: string,
    input: {
      bankName: string;
      currency: string;
      accountType: string;
      accountNumber: string;
      cci?: string | null;
      holderName: string;
      paymentReference?: string | null;
      swift?: string | null;
      paymentInstructions?: string | null;
    },
    meta: RequestMeta,
  ) {
    const supplier = await this.supplierOrThrow(actor, supplierId, 'suppliers.banking.manage');
    const account = input.accountNumber.replace(/\s/g, '');
    if (!/^\d{6,30}$/.test(account)) throw new AppError('INVALID_ACCOUNT', 'Verifique el número de cuenta.', 400);
    const cciMessage = cciError(input.cci);
    if (cciMessage) throw new AppError('INVALID_ACCOUNT', cciMessage, 400);
    const swift = input.swift?.trim();
    if (swift && !/^[A-Za-z0-9]{8}([A-Za-z0-9]{3})?$/.test(swift)) {
      throw new AppError('INVALID_ACCOUNT', 'El SWIFT debe tener 8 u 11 caracteres alfanuméricos.', 400);
    }
    const key = this.config.values.taxCredentialsKey ?? '';
    const row = await this.prisma.supplierBankAccount.create({
      data: {
        supplierId,
        bankName: input.bankName.trim(),
        currency: input.currency,
        accountType: input.accountType.trim(),
        accountCipher: encryptSecret(account, key),
        accountLast4: lastDigits(account),
        cciCipher: input.cci?.trim() ? encryptSecret(input.cci.trim(), key) : null,
        cciLast4: input.cci?.trim() ? lastDigits(input.cci) : null,
        holderName: input.holderName.trim(),
        paymentReference: clean(input.paymentReference),
        swift: clean(input.swift),
        paymentInstructions: clean(input.paymentInstructions),
      },
    });
    await this.audit(meta, actor, 'suppliers.bank.updated', row.id, supplier.companyId, { supplierId, bankName: row.bankName, accountLast4: row.accountLast4 });
    return this.maskBank(row);
  }

  async revealBank(actor: ActorContext, supplierId: string, accountId: string, meta: RequestMeta) {
    const supplier = await this.supplierOrThrow(actor, supplierId, 'suppliers.banking.view');
    const row = await this.prisma.supplierBankAccount.findFirst({ where: { id: accountId, supplierId } });
    if (!row) throw new AppError('NOT_FOUND', 'La cuenta bancaria no existe.', 404);
    const key = this.config.values.taxCredentialsKey ?? '';
    await this.audit(meta, actor, 'suppliers.bank.read', row.id, supplier.companyId, { supplierId, accountLast4: row.accountLast4 });
    return { accountNumber: decryptSecret(row.accountCipher, key), cci: row.cciCipher ? decryptSecret(row.cciCipher, key) : null };
  }

  private maskBank(row: { id: string; bankName: string; currency: string; accountType: string; accountLast4: string; cciLast4: string | null; holderName: string; paymentReference: string | null }) {
    return { id: row.id, bankName: row.bankName, currency: row.currency, accountType: row.accountType, accountLast4: row.accountLast4, cciLast4: row.cciLast4, holderName: row.holderName, paymentReference: row.paymentReference };
  }

  private secret(password: string | null | undefined, current: string | null | undefined): string | null {
    if (password == null || !password.trim()) return password === undefined ? current ?? null : null;
    const key = this.config.values.taxCredentialsKey ?? '';
    if (!/^[0-9a-f]{64}$/i.test(key)) {
      throw new AppError('SECRET_UNAVAILABLE', 'No se puede guardar la clave del equipo porque el cifrado no está configurado.', 503);
    }
    return encryptSecret(password, key);
  }

  private supplierData(input: SupplierInput & { code: string }) {
    const status = this.normalizeSupplierStatus(input.status, input.isActive);
    return {
      companyId: input.companyId,
      code: input.code.trim().toUpperCase(),
      legalName: input.legalName.trim(),
      tradeName: clean(input.tradeName),
      taxId: clean(input.taxId),
      personType: clean(input.personType),
      countryCode: clean(input.countryCode)?.toUpperCase() ?? 'PE',
      email: clean(input.email)?.toLowerCase() ?? null,
      phone: clean(input.phone),
      address: clean(input.address),
      contactName: clean(input.contactName),
      notes: clean(input.notes),
      status,
      isActive: status === 'ACTIVE' || status === 'EVALUATION',
      billingFrequency: clean(input.billingFrequency),
      dueDay: clean(input.billingFrequency) === 'Mensual' ? input.dueDay ?? null : null,
      invoiceEmail: clean(input.invoiceEmail)?.toLowerCase() ?? null,
      paymentReference: clean(input.paymentReference),
      supportHours: clean(input.supportHours),
      supportProcedure: clean(input.supportProcedure),
    };
  }

  private supplierServiceData(input: SupplierServiceInput) {
    const contractDate = day(input.contractDate);
    const startedOn = day(input.startedOn);
    if (contractDate && startedOn && startedOn < contractDate) {
      throw new AppError('INVALID_SERVICE', 'La fecha de activación no puede ser anterior a la fecha de contrato.', 400);
    }
    return {
      name: input.name.trim(),
      description: clean(input.description),
      currency: currency(input.currency),
      amount: money(input.amount, 'El importe'),
      startedOn,
      endedOn: day(input.endedOn),
      status: clean(input.status) ?? 'Activado',
      notes: clean(input.notes),
      serviceType: clean(input.serviceType),
      capacity: clean(input.capacity),
      contractNumber: clean(input.contractNumber),
      contractDate,
      installationAmount: money(input.installationAmount, 'El costo de instalación'),
      installationCurrency: currency(input.installationCurrency ?? input.currency),
      clientLabel: clean(input.clientLabel),
      serviceAddress: clean(input.serviceAddress),
      assignedCidr: this.network(input.assignedCidr, 'cidr'),
      lanAddress: this.network(input.lanAddress, 'ip'),
      gateway: this.network(input.gateway, 'ip'),
      dnsPrimary: this.network(input.dnsPrimary, 'ip'),
      dnsSecondary: this.network(input.dnsSecondary, 'ip'),
      addressPool: clean(input.addressPool),
      vlan: clean(input.vlan),
      subnetMask: clean(input.subnetMask),
      circuitId: clean(input.circuitId),
      additionalIdentifier: clean(input.additionalIdentifier),
      billingFrequency: clean(input.billingFrequency),
      serviceIdentifier: clean(input.serviceIdentifier),
      technicalNotes: clean(input.technicalNotes),
    };
  }

  private supplierSearch(q?: string) {
    const value = q?.trim();
    if (!value) return {};
    return {
      OR: [
        { legalName: { contains: value, mode: 'insensitive' as const } },
        { tradeName: { contains: value, mode: 'insensitive' as const } },
        { code: { contains: value, mode: 'insensitive' as const } },
        { taxId: { contains: value } },
        { contactName: { contains: value, mode: 'insensitive' as const } },
        { email: { contains: value, mode: 'insensitive' as const } },
        { phone: { contains: value } },
        { company: { legalName: { contains: value, mode: 'insensitive' as const } } },
      ],
    };
  }

  private supplierStatusFilter(status?: string) {
    const value = status?.trim().toUpperCase();
    if (!value || value === 'TODOS' || value === 'ALL') return {};
    if (value === 'ACTIVO' || value === 'ACTIVE') return { status: 'ACTIVE' };
    if (value === 'INACTIVO' || value === 'INACTIVE') return { OR: [{ status: 'INACTIVE' }, { isActive: false }] };
    if (value === 'EVALUATION' || value === 'EN EVALUACIÓN' || value === 'EN EVALUACION') return { status: 'EVALUATION' };
    if (value === 'BLOCKED' || value === 'BLOQUEADO') return { status: 'BLOCKED' };
    return { status: value };
  }

  private normalizeSupplierStatus(status?: string | null, isActive?: boolean) {
    const value = status?.trim().toUpperCase();
    if (value === 'INACTIVE' || value === 'INACTIVO') return 'INACTIVE';
    if (value === 'EVALUATION' || value === 'EN EVALUACIÓN' || value === 'EN EVALUACION') return 'EVALUATION';
    if (value === 'BLOCKED' || value === 'BLOQUEADO') return 'BLOCKED';
    if (value === 'ACTIVE' || value === 'ACTIVO') return 'ACTIVE';
    if (isActive === false) return 'INACTIVE';
    return 'ACTIVE';
  }

  private async supplierSummary(base: { deletedAt: null; companyId?: string | { in: string[] } }) {
    const in30 = new Date();
    in30.setUTCDate(in30.getUTCDate() + 30);
    const [registered, activeServices, renewSoon, deactivated] = await Promise.all([
      this.prisma.supplier.count({ where: base }),
      this.prisma.supplierService.count({
        where: { ...this.scopeFromBase(base), status: { equals: 'Activado', mode: 'insensitive' } },
      }),
      this.prisma.supplierService.count({
        where: {
          ...this.scopeFromBase(base),
          OR: [
            { status: { equals: 'En implementación', mode: 'insensitive' } },
            { endedOn: { lte: in30, gte: new Date() } },
          ],
        },
      }),
      this.prisma.supplier.count({
        where: {
          ...base,
          OR: [{ status: { in: ['INACTIVE', 'BLOCKED'] } }, { isActive: false }],
        },
      }),
    ]);
    return { registered, activeServices, renewSoon, deactivated };
  }

  private scopeFromBase(base: { companyId?: string | { in: string[] } }) {
    if (!base.companyId) return {};
    return { companyId: base.companyId };
  }

  private async allocateSupplierCode(companyId: string): Promise<string> {
    const rows = await this.prisma.supplier.findMany({ where: { companyId, code: { startsWith: 'PRV-' } }, select: { code: true } });
    const max = rows.reduce((highest, row) => {
      const match = /^PRV-(\d+)$/.exec(row.code);
      return match ? Math.max(highest, Number(match[1])) : highest;
    }, 0);
    return `PRV-${String(max + 1).padStart(3, '0')}`;
  }

  private async assertUniqueTax(companyId: string, taxId?: string | null, excludeId?: string) {
    const value = taxId?.trim();
    if (!value) return;
    const existing = await this.prisma.supplier.findFirst({
      where: { companyId, taxId: value, deletedAt: null, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { id: true },
    });
    if (existing) throw new AppError('DUPLICATE_RECORD', 'Ya existe un proveedor con ese RUC en la empresa.', 409);
  }

  private async resolveCatalogPlan(companyId: string, serviceName: string, planId?: string | null, currentPlanId?: string | null) {
    const requested = planId?.trim() || null;
    if (requested) {
      const plan = await this.prisma.servicePlan.findFirst({
        where: { id: requested, companyId, deletedAt: null },
        include: { serviceType: true },
      });
      if (!plan || !plan.serviceType || plan.serviceType.deletedAt) {
        throw new AppError('INVALID_SERVICE', 'El tipo o plan seleccionado no pertenece al catálogo de la empresa.', 400);
      }
      if (plan.serviceType.name.trim().toLocaleLowerCase('es') !== serviceName.trim().toLocaleLowerCase('es')) {
        throw new AppError('INVALID_SERVICE', 'El tipo o plan seleccionado no pertenece al servicio indicado.', 400);
      }
      const historical = currentPlanId === plan.id;
      if (!historical && (!plan.isActive || !plan.serviceType.isActive)) {
        throw new AppError('INVALID_SERVICE', 'El servicio o el tipo seleccionado no está disponible para nuevas contrataciones.', 400);
      }
      return plan.id;
    }
    if (currentPlanId) return currentPlanId;
    const catalogCount = await this.prisma.serviceType.count({ where: { companyId, deletedAt: null, isActive: true } });
    if (catalogCount > 0) {
      throw new AppError('INVALID_SERVICE', 'Seleccione un servicio y un tipo o plan del catálogo.', 400);
    }
    return null;
  }

  private network(value: string | null | undefined, kind: 'ip' | 'cidr'): string | null {
    const message = networkFieldError(value, kind);
    if (message) throw new AppError('INVALID_NETWORK', message, 400);
    return clean(value);
  }

  private tracked(row: {
    capacity: string | null;
    capacityUnit: string | null;
    planName: string | null;
    currency: string | null;
    installationPrice: Prisma.Decimal | null;
    rentPrice: Prisma.Decimal | null;
    agreement: string | null;
    contractNumber: string | null;
    contractDate: Date | null;
    validFrom: Date | null;
    validUntil: Date | null;
    recordedStatus: string | null;
    installationBusinessDays: number | null;
  }): Record<string, string | null> {
    return {
      capacity: row.capacity,
      capacityUnit: row.capacityUnit,
      planName: row.planName,
      currency: row.currency,
      installationPrice: decimalText(row.installationPrice),
      rentPrice: decimalText(row.rentPrice),
      agreement: row.agreement,
      contractNumber: row.contractNumber,
      contractDate: dayText(row.contractDate),
      validFrom: dayText(row.validFrom),
      validUntil: dayText(row.validUntil),
      recordedStatus: row.recordedStatus,
      installationBusinessDays: row.installationBusinessDays == null ? null : String(row.installationBusinessDays),
    };
  }

  private customer(row: {
    latitude: Prisma.Decimal | null;
    longitude: Prisma.Decimal | null;
    housingImagePath?: string | null;
    housingImageFileName?: string | null;
    housingImageMimeType?: string | null;
    housingImageSizeBytes?: bigint | null;
    housingImageUpdatedAt?: Date | null;
    contacts?: unknown;
    services?: unknown;
    _count?: unknown;
    birthDate?: Date | null;
  }) {
    const { contacts: _contacts, services: _services, _count, housingImagePath, housingImageFileName: _file, housingImageMimeType: _mime, housingImageSizeBytes: _size, housingImageUpdatedAt: _updated, birthDate, ...rest } = row;
    return { ...rest, birthDate: birthDate instanceof Date ? birthDate.toISOString().slice(0, 10) : birthDate ?? null, hasHousingImage: Boolean(housingImagePath), latitude: decimalText(row.latitude), longitude: decimalText(row.longitude) };
  }

  private service<
    T extends {
      equipmentIp: string | null;
      equipmentSecretCipher: string | null;
      installationPrice: Prisma.Decimal | null;
      rentPrice: Prisma.Decimal | null;
      contractDate?: Date | null;
      serviceOrderDate?: Date | null;
      validFrom?: Date | null;
      validUntil?: Date | null;
      activatedOn?: Date | null;
      deactivatedOn?: Date | null;
    },
  >(row: T, reveal: boolean) {
    const presented = presentEquipment(row, reveal);
    return {
      ...presented,
      installationPrice: decimalText(row.installationPrice),
      rentPrice: decimalText(row.rentPrice),
      contractDate: dayText(row.contractDate ?? null),
      serviceOrderDate: dayText(row.serviceOrderDate ?? null),
      validFrom: dayText(row.validFrom ?? null),
      validUntil: dayText(row.validUntil ?? null),
      activatedOn: dayText(row.activatedOn ?? null),
      deactivatedOn: dayText(row.deactivatedOn ?? null),
      billingDate: dayText((row as { billingDate?: Date | null }).billingDate ?? null),
      equipmentAssignments: presentAssignments(row),
    };
  }

  private customerSearch(q?: string) {
    const term = q?.trim();
    if (!term) return {};
    return {
      OR: ['code', 'displayName', 'documentNumber', 'email', 'phone'].map((field) => ({
        [field]: { contains: term, mode: 'insensitive' as const },
      })),
    };
  }

  private async customerSummary(where: Prisma.CustomerWhereInput) {
    const [total, domestic, corporate, active, suspended, inactive] = await Promise.all([
      this.prisma.customer.count({ where }),
      this.prisma.customer.count({ where: { ...where, customerType: 'DOMESTIC' } }),
      this.prisma.customer.count({ where: { ...where, customerType: 'CORPORATE' } }),
      this.prisma.customer.count({ where: { ...where, commercialStatus: 'ACTIVE' } }),
      this.prisma.customer.count({ where: { ...where, commercialStatus: 'SUSPENDED' } }),
      this.prisma.customer.count({ where: { ...where, commercialStatus: 'INACTIVE' } }),
    ]);
    return { total, domestic, corporate, active, suspended, inactive };
  }

  async listCompanyServiceRecords(
    actor: ActorContext,
    query: { companyId?: string; q?: string; paymentStatus?: string; page?: string; pageSize?: string },
  ) {
    if (query.companyId) this.assertAny(actor, query.companyId, ['company_service_records.view', 'services.view']);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const q = query.q?.trim();
    const where: Prisma.CompanyServiceRecordWhereInput = {
      deletedAt: null,
      ...this.scope(actor, query.companyId),
      ...(query.paymentStatus === 'PAID' ? { paymentDate: { not: null } } : {}),
      ...(query.paymentStatus === 'PENDING' ? { paymentDate: null } : {}),
      ...(q
        ? {
            OR: [
              { serviceDescription: { contains: q, mode: 'insensitive' } },
              { documentNumber: { contains: q, mode: 'insensitive' } },
              { period: { contains: q, mode: 'insensitive' } },
              { supplier: { legalName: { contains: q, mode: 'insensitive' } } },
              { supplier: { taxId: { contains: q } } },
              { externalProviderName: { contains: q, mode: 'insensitive' } },
              { externalDocumentNumber: { contains: q } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.companyServiceRecord.count({ where }),
      this.prisma.companyServiceRecord.findMany({
        where,
        include: COMPANY_SERVICE_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      items: rows.map(presentCompanyServiceRecord),
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
  }

  async companyServiceRecordSummary(actor: ActorContext, query: { companyId?: string }) {
    if (query.companyId) this.assertAny(actor, query.companyId, ['company_service_records.view', 'services.view']);
    const scope = { deletedAt: null, ...this.scope(actor, query.companyId) };
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const [historicalImported, pendingPayment, paidInPeriod, totalActive] = await Promise.all([
      this.prisma.companyServiceRecord.count({ where: { ...scope, historicalId: { not: null } } }),
      this.prisma.companyServiceRecord.count({ where: { ...scope, paymentDate: null } }),
      this.prisma.companyServiceRecord.count({
        where: { ...scope, paymentDate: { gte: monthStart, lt: nextMonth } },
      }),
      this.prisma.companyServiceRecord.count({ where: scope }),
    ]);
    return {
      historicalImported,
      pendingPayment,
      paidInPeriod,
      totalActive,
      periodLabel: `${String(now.getUTCMonth() + 1).padStart(2, '0')}/${now.getUTCFullYear()}`,
    };
  }

  async getCompanyServiceRecord(actor: ActorContext, id: string) {
    return presentCompanyServiceRecord(
      await this.companyServiceRecordOrThrow(actor, id, ['company_service_records.view', 'services.view']),
    );
  }

  async exportCompanyServiceRecords(actor: ActorContext, input: CompanyServiceExportDto): Promise<CompanyServiceExportFile> {
    const columns = resolveServiceExportColumns(input.columns);
    if (columns.length === 0) {
      throw new AppError('INVALID_EXPORT', 'Seleccione al menos una columna para exportar.', 400);
    }
    if (input.companyId) this.assertAny(actor, input.companyId, ['company_service_records.view', 'services.view']);
    const payment = resolveServiceExportPayment(input.status, input.listPaymentStatus);
    if (payment === 'none' || (input.status === 'inactive' && input.providerType === 'external')) {
      throw new AppError('EMPTY_EXPORT', 'No existen servicios que coincidan con los filtros seleccionados.', 422);
    }
    const today = limaDay(new Date());
    const todayDate = new Date(`${today}T00:00:00.000Z`);
    const serviceType = input.serviceType === 'all' ? undefined : input.serviceType;
    const q = input.q?.trim();
    const where: Prisma.CompanyServiceRecordWhereInput = {
      deletedAt: null,
      ...this.scope(actor, input.companyId),
      ...(payment === 'PAID' ? { paymentDate: { not: null } } : {}),
      ...(payment === 'PENDING' ? { paymentDate: null } : {}),
      ...(input.providerType === 'registered' ? { providerType: 'REGISTERED' } : {}),
      ...(input.providerType === 'external' ? { providerType: 'EXTERNAL' } : {}),
      ...(input.status === 'active' ? { OR: [{ dueDate: null }, { dueDate: { gte: todayDate } }] } : {}),
      ...(input.status === 'expired' ? { dueDate: { lt: todayDate } } : {}),
      ...(input.status === 'inactive'
        ? { providerType: 'REGISTERED', supplier: { OR: [{ isActive: false }, { status: { not: 'ACTIVE' } }] } }
        : {}),
      ...(serviceType ? serviceTypeWhere(serviceType) : {}),
      ...(q
        ? {
            AND: [
              {
                OR: [
                  { serviceDescription: { contains: q, mode: 'insensitive' } },
                  { documentNumber: { contains: q, mode: 'insensitive' } },
                  { period: { contains: q, mode: 'insensitive' } },
                  { supplier: { legalName: { contains: q, mode: 'insensitive' } } },
                  { supplier: { taxId: { contains: q } } },
                  { externalProviderName: { contains: q, mode: 'insensitive' } },
                  { externalDocumentNumber: { contains: q } },
                ],
              },
            ],
          }
        : {}),
    };
    const rows = await this.prisma.companyServiceRecord.findMany({
      where,
      include: {
        ...COMPANY_SERVICE_INCLUDE,
        supplier: { select: { id: true, legalName: true, tradeName: true, taxId: true, isActive: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const filtered = serviceType
      ? rows.filter((row) => classifyServiceType(row.serviceDescription) === serviceType)
      : rows;
    if (filtered.length === 0) {
      throw new AppError('EMPTY_EXPORT', 'No existen servicios que coincidan con los filtros seleccionados.', 422);
    }
    const mapped: CompanyServiceExportRow[] = filtered.map((row) => {
      const presented = presentCompanyServiceRecord(row);
      const expired = Boolean(row.dueDate && dayText(row.dueDate)! < today);
      const inactive = row.providerType === 'REGISTERED' && row.supplier && (!row.supplier.isActive || row.supplier.status !== 'ACTIVE');
      const status = expired ? 'Vencido' : inactive ? 'Inactivo' : presented.paymentStatus === 'PAID' ? 'Pagado' : 'Pendiente';
      return {
        code: row.historicalId || row.id.slice(0, 8).toUpperCase(),
        name: row.serviceDescription,
        serviceType: serviceTypeLabel(classifyServiceType(row.serviceDescription)),
        technology: row.modelReference?.trim() || '',
        provider: presented.supplier?.name || '',
        providerType: row.providerType === 'EXTERNAL' ? 'Proveedor externo' : 'Proveedor registrado',
        providerDocument: presented.supplier?.documentNumber
          ? `${presented.supplier.documentType || ''} ${presented.supplier.documentNumber}`.trim()
          : '',
        capacity: '',
        plan: '',
        node: '',
        distributionBox: '',
        agreement: '',
        currency: '',
        installationPrice: '',
        rentalPrice: presented.amount || '',
        rentalAmount: presented.amount ? Number(presented.amount) : null,
        status,
        contractDocumentType: row.documentType,
        contractNumber: row.documentNumber || '',
        contractDate: presented.issueDate ? presented.issueDate.split('-').reverse().join('/') : '',
        contractDateValue: row.issueDate,
        validity: [row.period, presented.dueDate ? `vence ${presented.dueDate.split('-').reverse().join('/')}` : '']
          .filter(Boolean)
          .join(' · '),
        createdAt: row.createdAt,
        createdAtText: limaServiceDateTime(row.createdAt),
      };
    });
    const generatedAt = new Date();
    const generatedBy = `${actor.firstName} ${actor.lastName}`.trim() || actor.email;
    const buffer = await buildCompanyServiceExportFile(input.format, columns, mapped, generatedAt, generatedBy);
    return {
      buffer,
      fileName: companyServiceExportFileName(input.format, input.serviceType, input.status, input.providerType, generatedAt),
      mimeType: serviceMimeFor(input.format),
    };
  }

  async searchCompanyServiceRecordSuppliers(actor: ActorContext, query: { companyId?: string; q?: string }) {
    const companyId = query.companyId?.trim();
    if (!companyId) throw new AppError('INVALID_COMPANY', 'Seleccione la empresa responsable.', 400);
    this.assertAny(actor, companyId, ['company_service_records.view', 'company_service_records.manage', 'services.view', 'services.manage']);
    const q = query.q?.trim() ?? '';
    if (q.length < 1) return [];
    const rows = await this.prisma.supplier.findMany({
      where: {
        companyId,
        deletedAt: null,
        isActive: true,
        status: 'ACTIVE',
        ...this.supplierSearch(q),
      },
      select: { id: true, legalName: true, tradeName: true, taxId: true, status: true },
      orderBy: { legalName: 'asc' },
      take: 8,
    });
    return rows.map((row) => ({
      id: row.id,
      legalName: row.legalName,
      tradeName: row.tradeName,
      taxId: row.taxId,
      documentType: row.taxId && row.taxId.length === 8 ? 'DNI' : row.taxId ? 'RUC' : null,
      status: row.status,
    }));
  }

  async lookupCompanyServiceRecordDocument(
    actor: ActorContext,
    input: { companyId: string; documentType: 'RUC' | 'DNI'; number: string },
    meta: RequestMeta,
  ) {
    this.assertAny(actor, input.companyId, ['company_service_records.manage', 'services.manage']);
    const issue = documentError(input.documentType, input.number);
    if (issue) throw new AppError('INVALID_DOCUMENT', issue, 400);
    const kind = input.documentType === 'DNI' ? 'dni' : 'ruc';
    const factiliza = this.config.values.factiliza;
    const result = await lookupFactiliza(factiliza.baseUrl, factiliza.token, factiliza.timeoutMs, kind, input.number);
    const name = (result.legalName || result.fullName || '').trim();
    if (!name) throw new AppError('LOOKUP_NOT_FOUND', 'No se encontraron datos para el documento ingresado.', 404);
    const registered = await this.prisma.supplier.findFirst({
      where: { companyId: input.companyId, deletedAt: null, taxId: input.number },
      select: { id: true, legalName: true, taxId: true, status: true },
    });
    await this.audit(meta, actor, 'company_service_records.lookup', actor.userId, input.companyId, { source: kind });
    return {
      documentType: input.documentType,
      documentNumber: result.documentNumber || input.number,
      name,
      status: [result.taxStatus, result.taxpayerCondition].filter(Boolean).join(' · ') || null,
      source: input.documentType === 'RUC' ? 'SUNAT' : 'RENIEC',
      lookedUpAt: new Date().toISOString(),
      registeredMatch: registered
        ? { id: registered.id, legalName: registered.legalName, taxId: registered.taxId, status: registered.status }
        : null,
    };
  }

  async createCompanyServiceRecord(
    actor: ActorContext,
    input: {
      companyId: string;
      providerType: 'REGISTERED' | 'EXTERNAL';
      supplierId?: string | null;
      externalDocumentType?: 'RUC' | 'DNI' | null;
      externalDocumentNumber?: string | null;
      externalConfirmed?: boolean;
      documentType: string;
      documentNumber?: string | null;
      modelReference?: string | null;
      serviceDescription: string;
      issueDate?: string | null;
      dueDate?: string | null;
      period?: string | null;
      amount: string;
      paymentDate?: string | null;
      paymentMethod?: string | null;
      observations?: string | null;
    },
    meta: RequestMeta,
  ) {
    this.assertAny(actor, input.companyId, ['company_service_records.manage', 'services.manage']);
    this.assertServiceRecordFields(input);
    const provider = await this.resolveServiceRecordProvider(actor, input);
    const amount = money(input.amount, 'El monto');
    if (amount == null) throw new AppError('INVALID_AMOUNT', 'El monto es obligatorio.', 400);
    const data = {
      companyId: input.companyId,
      supplierId: provider.supplierId,
      providerType: provider.providerType,
      externalDocumentType: provider.externalDocumentType,
      externalDocumentNumber: provider.externalDocumentNumber,
      externalProviderName: provider.externalProviderName,
      externalProviderStatus: provider.externalProviderStatus,
      externalLookupSource: provider.externalLookupSource,
      externalLookupAt: provider.externalLookupAt,
      documentType: input.documentType.trim(),
      documentNumber: clean(input.documentNumber),
      modelReference: clean(input.modelReference),
      serviceDescription: input.serviceDescription.trim(),
      issueDate: day(input.issueDate),
      dueDate: day(input.dueDate),
      period: clean(input.period),
      amount,
      paymentDate: day(input.paymentDate),
      paymentMethod: clean(input.paymentMethod),
      observations: clean(input.observations),
      createdByUserId: actor.userId,
    };
    const row = await this.prisma.companyServiceRecord.create({
      data,
      include: COMPANY_SERVICE_INCLUDE,
    });
    await this.audit(meta, actor, 'company_service_records.created', row.id, row.companyId, {
      providerType: row.providerType,
      supplierId: row.supplierId,
      amount: decimalText(row.amount),
    });
    return presentCompanyServiceRecord(row);
  }

  async updateCompanyServiceRecord(
    actor: ActorContext,
    id: string,
    input: {
      documentType?: string;
      documentNumber?: string | null;
      modelReference?: string | null;
      serviceDescription?: string;
      issueDate?: string | null;
      dueDate?: string | null;
      period?: string | null;
      amount?: string;
      paymentDate?: string | null;
      paymentMethod?: string | null;
      observations?: string | null;
    },
    meta: RequestMeta,
  ) {
    const current = await this.companyServiceRecordOrThrow(actor, id, ['company_service_records.manage', 'services.manage']);
    this.assertServiceRecordFields({
      documentType: input.documentType ?? current.documentType,
      documentNumber: input.documentNumber !== undefined ? input.documentNumber : current.documentNumber,
      modelReference: input.modelReference !== undefined ? input.modelReference : current.modelReference,
      serviceDescription: input.serviceDescription ?? current.serviceDescription,
      issueDate: input.issueDate !== undefined ? input.issueDate : dayText(current.issueDate),
      dueDate: input.dueDate !== undefined ? input.dueDate : dayText(current.dueDate),
      period: input.period !== undefined ? input.period : current.period,
      amount: input.amount ?? decimalText(current.amount) ?? '',
      paymentDate: input.paymentDate !== undefined ? input.paymentDate : dayText(current.paymentDate),
      paymentMethod: input.paymentMethod !== undefined ? input.paymentMethod : current.paymentMethod,
      observations: input.observations !== undefined ? input.observations : current.observations,
    });
    let amountValue: Prisma.Decimal | undefined
    if (input.amount !== undefined) {
      const parsed = money(input.amount, 'El monto');
      if (parsed == null) throw new AppError('INVALID_AMOUNT', 'El monto es obligatorio.', 400);
      amountValue = parsed;
    }
    const row = await this.prisma.companyServiceRecord.update({
      where: { id },
      data: {
        ...(input.documentType !== undefined ? { documentType: input.documentType.trim() } : {}),
        ...(input.documentNumber !== undefined ? { documentNumber: clean(input.documentNumber) } : {}),
        ...(input.modelReference !== undefined ? { modelReference: clean(input.modelReference) } : {}),
        ...(input.serviceDescription !== undefined ? { serviceDescription: input.serviceDescription.trim() } : {}),
        ...(input.issueDate !== undefined ? { issueDate: day(input.issueDate) } : {}),
        ...(input.dueDate !== undefined ? { dueDate: day(input.dueDate) } : {}),
        ...(input.period !== undefined ? { period: clean(input.period) } : {}),
        ...(amountValue !== undefined ? { amount: amountValue } : {}),
        ...(input.paymentDate !== undefined ? { paymentDate: day(input.paymentDate) } : {}),
        ...(input.paymentMethod !== undefined ? { paymentMethod: clean(input.paymentMethod) } : {}),
        ...(input.observations !== undefined ? { observations: clean(input.observations) } : {}),
        updatedByUserId: actor.userId,
      },
      include: COMPANY_SERVICE_INCLUDE,
    });
    await this.audit(meta, actor, 'company_service_records.updated', id, current.companyId, { fields: Object.keys(input) });
    return presentCompanyServiceRecord(row);
  }

  async deleteCompanyServiceRecord(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.companyServiceRecordOrThrow(actor, id, ['company_service_records.manage', 'services.manage']);
    await this.prisma.companyServiceRecord.update({
      where: { id },
      data: { deletedAt: new Date(), updatedByUserId: actor.userId },
    });
    await this.audit(meta, actor, 'company_service_records.deleted', id, current.companyId, { soft: true });
    return { status: 'deleted' as const };
  }

  private assertServiceRecordFields(input: {
    documentType?: string | null;
    documentNumber?: string | null;
    modelReference?: string | null;
    serviceDescription?: string | null;
    issueDate?: string | null;
    dueDate?: string | null;
    period?: string | null;
    amount?: string | null;
    paymentDate?: string | null;
    paymentMethod?: string | null;
    observations?: string | null;
  }) {
    const issues = [
      catalogError(input.documentType, SERVICE_DOCUMENT_TYPES, true),
      documentNumberError(input.documentNumber),
      optionalTextError(input.modelReference, 200),
      requiredTextError(input.serviceDescription, 2000),
      dateError(input.issueDate),
      dateError(input.dueDate),
      dateOrderError(input.issueDate, input.dueDate),
      optionalTextError(input.period, 80),
      amountError(input.amount),
      dateError(input.paymentDate),
      catalogError(input.paymentMethod, SERVICE_PAYMENT_METHODS, false),
      optionalTextError(input.observations, 2000),
    ].filter(Boolean);
    if (issues[0]) throw new AppError('INVALID_SERVICE_RECORD', issues[0], 400);
  }

  private async resolveServiceRecordProvider(
    actor: ActorContext,
    input: {
      companyId: string;
      providerType: 'REGISTERED' | 'EXTERNAL';
      supplierId?: string | null;
      externalDocumentType?: 'RUC' | 'DNI' | null;
      externalDocumentNumber?: string | null;
      externalConfirmed?: boolean;
    },
  ) {
    const selection = providerSelectionError({
      providerType: input.providerType,
      supplierId: input.supplierId,
      externalDocumentType: input.externalDocumentType,
      externalDocumentNumber: input.externalDocumentNumber,
      externalConfirmed: input.externalConfirmed === true,
    });
    if (selection) throw new AppError('INVALID_PROVIDER', selection, 400);
    if (input.providerType === 'REGISTERED') {
      const supplier = await this.prisma.supplier.findFirst({
        where: { id: input.supplierId!, companyId: input.companyId, deletedAt: null, isActive: true, status: 'ACTIVE' },
      });
      if (!supplier || !canAccessCompany(actor, supplier.companyId)) {
        throw new AppError('INVALID_PROVIDER', 'Seleccione un proveedor registrado de la empresa.', 400);
      }
      return {
        providerType: 'REGISTERED' as const,
        supplierId: supplier.id,
        externalDocumentType: null,
        externalDocumentNumber: null,
        externalProviderName: null,
        externalProviderStatus: null,
        externalLookupSource: null,
        externalLookupAt: null,
      };
    }
    const lookup = await this.lookupCompanyServiceRecordDocument(
      actor,
      {
        companyId: input.companyId,
        documentType: input.externalDocumentType!,
        number: input.externalDocumentNumber!,
      },
      { ipAddress: null, userAgent: null },
    );
    return {
      providerType: 'EXTERNAL' as const,
      supplierId: null,
      externalDocumentType: input.externalDocumentType!,
      externalDocumentNumber: lookup.documentNumber,
      externalProviderName: lookup.name,
      externalProviderStatus: lookup.status,
      externalLookupSource: lookup.source,
      externalLookupAt: new Date(lookup.lookedUpAt),
    };
  }

  private async companyServiceRecordOrThrow(actor: ActorContext, id: string, permissions: string | string[]) {
    const row = await this.prisma.companyServiceRecord.findFirst({
      where: { id, deletedAt: null },
      include: COMPANY_SERVICE_INCLUDE,
    });
    const required = Array.isArray(permissions) ? permissions : [permissions];
    const allowed = required.some((code) => hasPermission(actor, code, row?.companyId ?? ''));
    if (!row || !canAccessCompany(actor, row.companyId) || !allowed) {
      throw new AppError('NOT_FOUND', 'El registro de servicio no existe.', 404);
    }
    return row;
  }

  private scope(actor: ActorContext, companyId?: string) {
    if (companyId) return { companyId };
    if (isGeneralAdministrator(actor)) return {};
    return { companyId: { in: actor.memberships.map((membership) => membership.companyId) } };
  }

  private async resolveNode(companyId: string, nodeId?: string | null, nodeName?: string | null) {
    const id = nodeId?.trim() || '';
    if (id) {
      const row = await this.prisma.networkNode.findFirst({ where: { id, companyId, deletedAt: null }, select: { id: true, name: true } });
      if (!row) throw new AppError('INVALID_SERVICE', 'El nodo seleccionado no pertenece a la empresa del cliente.', 400);
      return { id: row.id, name: row.name };
    }
    return { id: null, name: clean(nodeName) };
  }

  private async resolveTechnician(
    companyId: string,
    employeeId?: string | null,
    technicianName?: string | null,
    current?: { technicianEmployeeId: string | null; technicianName: string | null },
  ) {
    const id = employeeId?.trim() || '';
    if (id) {
      const row = await this.prisma.employee.findFirst({
        where: { id, companyId, deletedAt: null },
        select: { id: true, firstName: true, lastName: true, employmentStatus: true },
      });
      if (!row) throw new AppError('INVALID_SERVICE', 'El técnico seleccionado no pertenece a esta empresa.', 400);
      const historical = current?.technicianEmployeeId === row.id;
      if (!historical && row.employmentStatus !== 'ACTIVE') {
        throw new AppError('INVALID_SERVICE', 'El técnico seleccionado no está habilitado en esta empresa.', 400);
      }
      return { id: row.id, name: `${row.firstName} ${row.lastName}`.trim() };
    }
    if (clean(technicianName) && current?.technicianName && clean(technicianName) === current.technicianName && !current.technicianEmployeeId) {
      return { id: null, name: current.technicianName };
    }
    if (clean(technicianName)) {
      throw new AppError('INVALID_SERVICE', 'Seleccione un técnico registrado en Personal. No se admite un nombre libre.', 400);
    }
    return { id: null, name: null };
  }

  private assert(actor: ActorContext, companyId: string, permission: string) {
    if (!canAccessCompany(actor, companyId) || !hasPermission(actor, permission, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a los registros de esta empresa.', 403);
    }
  }

  private assertAny(actor: ActorContext, companyId: string, permissions: string[]) {
    if (!canAccessCompany(actor, companyId) || !permissions.some((code) => hasPermission(actor, code, companyId))) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a los registros de esta empresa.', 403);
    }
  }

  private async customerOrThrow(actor: ActorContext, id: string, permission: string) {
    const row = await this.prisma.customer.findFirst({
      where: { id, deletedAt: null },
      include: {
        contacts: true,
        services: {
          orderBy: { createdAt: 'asc' },
          include: {
            equipmentAssignments: {
              where: { status: 'ASSIGNED' },
              include: { product: { include: { brand: true, category: true } }, warehouse: true },
            },
            contractLinks: { select: { serviceId: true } },
            workOrders: { select: { id: true } },
            billingDocuments: { select: { id: true } },
            collectionObligations: { select: { id: true } },
          },
        },
      },
    });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, permission, row.companyId)) {
      throw new AppError('NOT_FOUND', 'El cliente no existe.', 404);
    }
    return row;
  }

  private async supplierOrThrow(actor: ActorContext, id: string, permission: string) {
    const row = await this.prisma.supplier.findFirst({ where: { id, deletedAt: null } });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, permission, row.companyId)) {
      throw new AppError('NOT_FOUND', 'El proveedor no existe.', 404);
    }
    return row;
  }

  private assertTax(value?: string | null, required = false) {
    const tax = value?.trim();
    if (!tax) {
      if (required) throw new AppError('INVALID_SUPPLIER', 'El RUC del proveedor debe tener 11 dígitos.', 400);
      return;
    }
    if (!/^\d{11}$/.test(tax)) throw new AppError('INVALID_SUPPLIER', 'El RUC del proveedor debe tener 11 dígitos.', 400);
  }

  private assertSupplierGeneral(input: SupplierInput, requireTax: boolean) {
    this.assertTax(input.taxId, requireTax);
    const email = input.email?.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError('INVALID_SUPPLIER', 'Ingrese un correo electrónico válido.', 400);
    const invoiceEmail = input.invoiceEmail?.trim();
    if (invoiceEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invoiceEmail)) throw new AppError('INVALID_SUPPLIER', 'Ingrese un correo de facturación válido.', 400);
    this.assertSupplierPhone(input.phone, input.countryCode);
    const frequency = clean(input.billingFrequency);
    if (frequency && !['Mensual', 'Quincenal', 'Semanal', 'Por consumo'].includes(frequency)) {
      throw new AppError('INVALID_SUPPLIER', 'La frecuencia de facturación no es válida.', 400);
    }
    if (frequency === 'Mensual') {
      if (input.dueDay == null || !Number.isInteger(input.dueDay) || input.dueDay < 1 || input.dueDay > 31) {
        throw new AppError('INVALID_SUPPLIER', 'El día de vencimiento debe ser un entero entre 1 y 31.', 400);
      }
    }
  }

  private assertSupplierPhone(value?: string | null, countryCode?: string | null) {
    const text = value?.trim();
    if (!text) return;
    if (!/^[+\d\s()-]+$/.test(text)) throw new AppError('INVALID_SUPPLIER', 'El teléfono solo admite dígitos y el formato del país.', 400);
    const digits = text.replace(/\D/g, '');
    if ((countryCode ?? 'PE').toUpperCase() === 'PE') {
      if (digits.length === 9 || (digits.length === 11 && digits.startsWith('51'))) return;
      throw new AppError('INVALID_SUPPLIER', 'En Perú el teléfono debe tener 9 dígitos, o 11 si incluye el código 51.', 400);
    }
    if (digits.length < 6 || digits.length > 15) throw new AppError('INVALID_SUPPLIER', 'El teléfono debe tener entre 6 y 15 dígitos.', 400);
  }

  private assertSupplierContact(
    input: { name?: string; phone?: string | null; email?: string | null },
    countryCode?: string | null,
  ) {
    if (!input.name?.trim()) throw new AppError('INVALID_SUPPLIER', 'El nombre del responsable es obligatorio.', 400);
    this.assertSupplierPhone(input.phone, countryCode);
    const email = input.email?.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError('INVALID_SUPPLIER', 'Ingrese un correo de contacto válido.', 400);
  }

  private assertSupplierService(input: SupplierServiceInput) {
    if (!input.name?.trim()) throw new AppError('INVALID_SERVICE', 'El nombre del servicio es obligatorio.', 400);
    money(input.amount, 'El importe');
    money(input.installationAmount, 'El costo de instalación');
    const mask = input.subnetMask?.trim();
    if (mask && !/^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(mask)) {
      throw new AppError('INVALID_SERVICE', 'Ingrese una máscara de subred válida.', 400);
    }
  }

  private rethrowUnique(error: unknown, message: string): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError('DUPLICATE_RECORD', message, 409);
    }
    throw error;
  }

  private async audit(meta: RequestMeta, actor: ActorContext, action: string, entityId: string | null, companyId: string | null, values: Prisma.InputJsonValue) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: action.startsWith('services.')
          ? 'customer_service'
          : action.startsWith('company_service_records.')
            ? 'company_service_record'
            : action.startsWith('suppliers.')
              ? 'supplier'
              : 'customer',
        entityId,
        companyId,
        userId: actor.userId,
        newValues: values,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });
  }
}

const COMPANY_SERVICE_INCLUDE = {
  supplier: { select: { id: true, legalName: true, tradeName: true, taxId: true } },
  company: { select: { id: true, legalName: true } },
  createdBy: { select: { id: true, firstName: true, lastName: true } },
} as const;

function serviceTypeWhere(type: CompanyServiceExportType): Prisma.CompanyServiceRecordWhereInput {
  if (type === 'internet') return { serviceDescription: { contains: 'internet', mode: 'insensitive' } };
  if (type === 'telephony') return { serviceDescription: { contains: 'telefon', mode: 'insensitive' } };
  if (type === 'iptv') {
    return {
      OR: [
        { serviceDescription: { contains: 'iptv', mode: 'insensitive' } },
        { serviceDescription: { contains: 'televisi', mode: 'insensitive' } },
      ],
    };
  }
  if (type === 'dedicated') {
    return {
      OR: [
        { serviceDescription: { contains: 'enlace', mode: 'insensitive' } },
        { serviceDescription: { contains: 'dedicado', mode: 'insensitive' } },
        { serviceDescription: { contains: 'datos', mode: 'insensitive' } },
      ],
    };
  }
  return {
    NOT: {
      OR: [
        { serviceDescription: { contains: 'internet', mode: 'insensitive' } },
        { serviceDescription: { contains: 'telefon', mode: 'insensitive' } },
        { serviceDescription: { contains: 'iptv', mode: 'insensitive' } },
        { serviceDescription: { contains: 'televisi', mode: 'insensitive' } },
        { serviceDescription: { contains: 'enlace', mode: 'insensitive' } },
        { serviceDescription: { contains: 'dedicado', mode: 'insensitive' } },
        { serviceDescription: { contains: 'datos', mode: 'insensitive' } },
      ],
    },
  };
}

function presentCompanyServiceRecord(row: {
  id: string;
  companyId: string;
  supplierId: string | null;
  providerType?: string;
  externalDocumentType?: string | null;
  externalDocumentNumber?: string | null;
  externalProviderName?: string | null;
  externalProviderStatus?: string | null;
  externalLookupSource?: string | null;
  externalLookupAt?: Date | null;
  documentType: string;
  documentNumber: string | null;
  modelReference: string | null;
  serviceDescription: string;
  issueDate: Date | null;
  dueDate: Date | null;
  period: string | null;
  amount: Prisma.Decimal;
  paymentDate: Date | null;
  paymentMethod: string | null;
  observations: string | null;
  historicalId: string | null;
  createdAt: Date;
  updatedAt: Date;
  company?: { id: string; legalName: string };
  supplier?: { id: string; legalName: string; tradeName: string | null; taxId: string | null } | null;
  createdBy?: { id: string; firstName: string; lastName: string };
}) {
  const providerType = row.providerType === 'EXTERNAL' ? 'EXTERNAL' : 'REGISTERED';
  const supplier = providerType === 'EXTERNAL'
    ? {
        id: null,
        name: row.externalProviderName,
        tradeName: null,
        documentType: row.externalDocumentType ?? null,
        documentNumber: row.externalDocumentNumber ?? null,
      }
    : row.supplier
      ? {
          id: row.supplier.id,
          name: row.supplier.legalName,
          tradeName: row.supplier.tradeName,
          documentType: row.supplier.taxId ? (row.supplier.taxId.length === 8 ? 'DNI' : 'RUC') : null,
          documentNumber: row.supplier.taxId,
        }
      : null;
  return {
    id: row.id,
    companyId: row.companyId,
    supplierId: row.supplierId,
    providerType,
    externalDocumentType: row.externalDocumentType ?? null,
    externalDocumentNumber: row.externalDocumentNumber ?? null,
    externalProviderName: row.externalProviderName ?? null,
    externalProviderStatus: row.externalProviderStatus ?? null,
    externalLookupSource: row.externalLookupSource ?? null,
    externalLookupAt: row.externalLookupAt ? row.externalLookupAt.toISOString() : null,
    documentType: row.documentType,
    documentNumber: row.documentNumber,
    modelReference: row.modelReference,
    serviceDescription: row.serviceDescription,
    issueDate: dayText(row.issueDate),
    dueDate: dayText(row.dueDate),
    period: row.period,
    amount: decimalText(row.amount),
    paymentDate: dayText(row.paymentDate),
    paymentMethod: row.paymentMethod,
    paymentStatus: row.paymentDate ? 'PAID' : 'PENDING',
    observations: row.observations,
    historicalId: row.historicalId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    company: row.company ?? null,
    supplier,
    createdBy: row.createdBy
      ? { id: row.createdBy.id, name: `${row.createdBy.firstName} ${row.createdBy.lastName}`.trim() }
      : null,
  };
}

function presentSupplierService(row: { amount: Prisma.Decimal | null; installationAmount?: Prisma.Decimal | null; changes?: unknown }) {
  return { ...row, amount: decimalText(row.amount), installationAmount: decimalText(row.installationAmount ?? null) };
}

function presentRental(row: { amount: Prisma.Decimal | null }) {
  return { ...row, amount: decimalText(row.amount) };
}

function clean(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function day(value?: string | null): Date | null {
  const text = value?.trim();
  if (!text) return null;
  const issue = dateError(text);
  if (issue) throw new AppError('INVALID_DATE', issue, 400);
  return new Date(`${text}T00:00:00.000Z`);
}

function dayText(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

function presentAssignments(row: unknown) {
  const assignments = row && typeof row === 'object' && 'equipmentAssignments' in row
    ? (row as { equipmentAssignments?: unknown }).equipmentAssignments
    : null;
  if (!Array.isArray(assignments)) return [];
  return assignments.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const record = item as {
      id?: string;
      productId?: string;
      warehouseId?: string | null;
      serialNumber?: string | null;
      assignedAt?: Date | string;
      status?: string;
      product?: { code?: string; name?: string; model?: string | null; brand?: { name?: string } | null; category?: { name?: string } | null };
      warehouse?: { name?: string } | null;
    };
    if (!record.id || !record.productId) return [];
    return [{
      id: record.id,
      productId: record.productId,
      warehouseId: record.warehouseId ?? null,
      serialNumber: record.serialNumber ?? null,
      assignedAt: record.assignedAt instanceof Date ? record.assignedAt.toISOString() : record.assignedAt ?? null,
      status: record.status ?? 'ASSIGNED',
      code: record.product?.code ?? null,
      name: record.product?.name ?? null,
      type: record.product?.category?.name ?? null,
      brand: record.product?.brand?.name ?? null,
      model: record.product?.model ?? null,
      warehouseName: record.warehouse?.name ?? null,
    }];
  });
}

function money(value: string | null | undefined, label: string): Prisma.Decimal | null {
  const error = moneyError(value ?? null, label);
  if (error) throw new AppError('INVALID_AMOUNT', error, 400);
  const normalized = normalizeMoney(value);
  return normalized ? new Prisma.Decimal(normalized) : null;
}

function currency(value?: string | null): string | null {
  const text = value?.trim().toUpperCase();
  if (!text) return null;
  if (text !== 'PEN' && text !== 'USD') throw new AppError('INVALID_CURRENCY', 'La moneda debe ser PEN o USD.', 400);
  return text;
}

function decimalText(value: Prisma.Decimal | null | undefined): string | null {
  return value == null ? null : value.toFixed(2);
}

function commercialStatusOf(status: string | null | undefined, isActive: boolean): 'ACTIVE' | 'SUSPENDED' | 'INACTIVE' {
  if (status === 'SUSPENDED' || status === 'INACTIVE' || status === 'ACTIVE') return status;
  return isActive ? 'ACTIVE' : 'INACTIVE';
}

function commercialStatusLabel(status: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE') {
  if (status === 'SUSPENDED') return 'Suspendido';
  if (status === 'INACTIVE') return 'Inactivo';
  return 'Activo';
}

function presentNotificationBatch(batch: {
  id: string;
  messageBody: string;
  createdAt: Date;
  items: Array<{
    id: string;
    customerId: string;
    recipientPhone: string | null;
    status: string;
    providerMessageId: string | null;
    errorMessage: string | null;
    sentAt: Date | null;
    customer: { displayName: string; code: string };
  }>;
}) {
  const sent = batch.items.filter((item) => item.status === 'SENT').length;
  const failed = batch.items.filter((item) => item.status === 'FAILED').length;
  return {
    id: batch.id,
    message: batch.messageBody,
    createdAt: batch.createdAt.toISOString(),
    total: batch.items.length,
    sent,
    failed,
    pending: batch.items.length - sent - failed,
    items: batch.items.map((item) => ({
      id: item.id,
      customerId: item.customerId,
      customerName: item.customer.displayName,
      customerCode: item.customer.code,
      phone: item.recipientPhone,
      status: item.status,
      providerMessageId: item.providerMessageId,
      errorMessage: item.errorMessage,
      sentAt: item.sentAt?.toISOString() ?? null,
    })),
  };
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
