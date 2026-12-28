import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import {
  limaDay,
  renderCashBoxXlsx,
  renderPersonnelXlsx,
  renderSettlementPdf,
  type SettlementPdf,
} from './payroll-documents';
import type { CashBoxRequestDto, PayrollConceptDto, PayrollPayDto, PayrollSettlementDto } from './payroll.dto';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const PERIOD_LABEL: Record<string, string> = {
  MONTHLY: 'Mensual',
  BIWEEKLY: 'Quincenal',
  DAILY: 'Por día',
  HOURLY: 'Por hora',
  SPECIAL: 'Especial',
};
const STATUS_LABEL: Record<string, string> = { DRAFT: 'Borrador', PENDING: 'Pendiente', PAID: 'Pagado', VOID: 'Anulado' };

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

const settlementInclude = {
  concepts: { orderBy: [{ conceptType: 'asc' as const }, { sortOrder: 'asc' as const }] },
  employee: { select: { id: true, firstName: true, paternalSurname: true, maternalSurname: true, documentType: true, documentNumber: true, jobTitle: true, employmentStartDate: true, salaryAmount: true, salaryCurrency: true, workStartTime: true, workEndTime: true, area: { select: { name: true } } } },
  company: { select: { id: true, legalName: true, logoPath: true, logoMimeType: true } },
};

@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async list(actor: ActorContext, query: Record<string, string | undefined>) {
    this.assertView(actor, query.companyId || actor.activeCompanyId);
    const where = this.listWhere(actor, query);
    const pageSize = [5, 10, 20].includes(Number(query.pageSize)) ? Number(query.pageSize) : 10;
    const page = Math.max(1, Number(query.page) || 1);
    const [total, rows, chips] = await Promise.all([
      this.prisma.payrollSettlement.count({ where }),
      this.prisma.payrollSettlement.findMany({
        where,
        include: settlementInclude,
        orderBy: [{ employeeNameSnapshot: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.chipCounts(actor, query),
    ]);
    return { items: rows.map((row) => this.presentList(row)), total, page, pageSize, chips };
  }

  async indicators(actor: ActorContext, query: Record<string, string | undefined>) {
    this.assertView(actor, query.companyId || actor.activeCompanyId);
    const where = { ...this.listWhere(actor, { ...query, status: undefined }), status: { not: 'VOID' } };
    const rows = await this.prisma.payrollSettlement.findMany({
      where,
      select: { employeeId: true, currency: true, totalEarnings: true, totalDeductions: true, netAmount: true, status: true },
    });
    const people = new Set(rows.map((row) => row.employeeId)).size;
    const byCurrency: Record<string, { earnings: number; deductions: number; net: number; paid: number; pending: number; draft: number }> = {};
    for (const row of rows) {
      const bucket = byCurrency[row.currency] ?? { earnings: 0, deductions: 0, net: 0, paid: 0, pending: 0, draft: 0 };
      bucket.earnings += Number(row.totalEarnings);
      bucket.deductions += Number(row.totalDeductions);
      bucket.net += Number(row.netAmount);
      if (row.status === 'PAID') bucket.paid += 1;
      else if (row.status === 'PENDING') bucket.pending += 1;
      else if (row.status === 'DRAFT') bucket.draft += 1;
      byCurrency[row.currency] = bucket;
    }
    return {
      people,
      settlements: rows.length,
      currencies: Object.entries(byCurrency).map(([currency, values]) => ({
        currency,
        earnings: values.earnings.toFixed(2),
        deductions: values.deductions.toFixed(2),
        net: values.net.toFixed(2),
        paid: values.paid,
        pending: values.pending,
        draft: values.draft,
      })),
    };
  }

  async searchEmployees(actor: ActorContext, query: { companyId?: string; q?: string }) {
    this.assertView(actor, query.companyId || actor.activeCompanyId);
    const q = query.q?.trim();
    const rows = await this.prisma.employee.findMany({
      where: {
        deletedAt: null,
        ...this.companyScope(actor, query.companyId),
        ...(q
          ? {
              OR: [
                { firstName: { contains: q, mode: 'insensitive' } },
                { lastName: { contains: q, mode: 'insensitive' } },
                { paternalSurname: { contains: q, mode: 'insensitive' } },
                { maternalSurname: { contains: q, mode: 'insensitive' } },
                { documentNumber: { contains: q, mode: 'insensitive' } },
                { jobTitle: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { company: { select: { legalName: true } }, area: { select: { name: true } } },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: 20,
    });
    const canPay = (companyId: string) => this.canSeePay(actor, companyId);
    return rows.map((row) => ({
      id: row.id,
      companyId: row.companyId,
      companyName: row.company.legalName,
      fullName: fullName(row),
      documentType: row.documentType,
      documentNumber: row.documentNumber,
      jobTitle: row.jobTitle,
      areaName: row.area?.name ?? null,
      employmentStartDate: row.employmentStartDate ? row.employmentStartDate.toISOString().slice(0, 10) : null,
      salaryAmount: canPay(row.companyId) && row.salaryAmount ? row.salaryAmount.toFixed(2) : null,
      salaryCurrency: canPay(row.companyId) ? row.salaryCurrency : null,
      schedule: scheduleText(row.workStartTime, row.workEndTime),
    }));
  }

  async get(actor: ActorContext, id: string) {
    const row = await this.requireSettlement(actor, id, 'view');
    return this.presentDetail(row);
  }

  async create(actor: ActorContext, input: PayrollSettlementDto, meta: RequestMeta) {
    this.assertManage(actor, input.companyId);
    const employee = await this.requireEmployee(actor, input.employeeId, input.companyId);
    const prepared = this.prepare(input, employee);
    await this.assertUnique(input, prepared.periodHalf, undefined);
    const code = await this.nextCode(input.companyId, input.periodYear);
    const created = await this.prisma.payrollSettlement.create({
      data: {
        ...prepared.header,
        code,
        createdByUserId: actor.userId,
        updatedByUserId: actor.userId,
        concepts: { create: prepared.concepts },
      },
      include: settlementInclude,
    });
    await this.audit(meta, actor, 'payroll.created', created.id, created.companyId, { status: created.status, netAmount: created.netAmount.toFixed(2) });
    return this.presentDetail(created);
  }

  async update(actor: ActorContext, id: string, input: PayrollSettlementDto, meta: RequestMeta) {
    const current = await this.requireSettlement(actor, id, 'manage');
    if (current.status === 'PAID' || current.status === 'VOID') {
      throw new AppError('SETTLEMENT_LOCKED', 'La liquidación pagada o anulada no se puede modificar.', 409);
    }
    if (input.companyId !== current.companyId || input.employeeId !== current.employeeId) {
      throw new AppError('INVALID_SETTLEMENT', 'No se puede cambiar el trabajador ni la empresa de una liquidación.', 400);
    }
    const employee = await this.requireEmployee(actor, input.employeeId, input.companyId);
    const prepared = this.prepare(input, employee);
    await this.assertUnique(input, prepared.periodHalf, current.id);
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.payrollConcept.deleteMany({ where: { settlementId: current.id } });
      return tx.payrollSettlement.update({
        where: { id: current.id },
        data: { ...prepared.header, updatedByUserId: actor.userId, concepts: { create: prepared.concepts } },
        include: settlementInclude,
      });
    });
    await this.audit(meta, actor, 'payroll.updated', updated.id, updated.companyId, { status: updated.status, netAmount: updated.netAmount.toFixed(2) });
    return this.presentDetail(updated);
  }

  async pay(actor: ActorContext, id: string, input: PayrollPayDto, meta: RequestMeta) {
    const current = await this.requireSettlement(actor, id, 'manage');
    if (current.status !== 'PENDING') {
      throw new AppError('INVALID_STATUS', 'Solo una liquidación pendiente puede marcarse como pagada.', 409);
    }
    const paidOn = input.paidOn ? new Date(`${input.paidOn}T00:00:00.000Z`) : new Date(`${limaDay(new Date())}T00:00:00.000Z`);
    const updated = await this.prisma.payrollSettlement.update({
      where: { id: current.id },
      data: {
        status: 'PAID',
        paidOn,
        paidAt: new Date(),
        paidByUserId: actor.userId,
        paidNote: empty(input.note),
        updatedByUserId: actor.userId,
      },
      include: settlementInclude,
    });
    await this.audit(meta, actor, 'payroll.paid', updated.id, updated.companyId, { paidOn: input.paidOn ?? limaDay(new Date()), paidBy: actor.userId });
    return this.presentDetail(updated);
  }

  async voidSettlement(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.requireSettlement(actor, id, 'manage');
    if (current.status === 'VOID') {
      throw new AppError('INVALID_STATUS', 'La liquidación ya está anulada.', 409);
    }
    const updated = await this.prisma.payrollSettlement.update({
      where: { id: current.id },
      data: { status: 'VOID', voidedAt: new Date(), updatedByUserId: actor.userId },
      include: settlementInclude,
    });
    await this.audit(meta, actor, 'payroll.voided', updated.id, updated.companyId, { previousStatus: current.status });
    return this.presentDetail(updated);
  }

  async pdf(actor: ActorContext, id: string) {
    const row = await this.requireSettlement(actor, id, 'view');
    const detail = this.presentDetail(row);
    const payload: SettlementPdf = {
      code: detail.code,
      status: STATUS_LABEL[detail.status] ?? detail.status,
      employeeName: detail.employeeName,
      document: `${detail.documentType} ${detail.documentNumber}`,
      companyName: detail.companyName,
      areaJob: [detail.areaName, detail.jobTitle].filter(Boolean).join(' / ') || 'No registrado',
      admissionDate: detail.admissionDate ? formatDate(detail.admissionDate) : 'No registrado',
      periodLabel: detail.periodLabel,
      paymentDate: detail.paidOn ? formatDate(detail.paidOn) : detail.paymentDate ? formatDate(detail.paymentDate) : 'No registrado',
      periodType: PERIOD_LABEL[detail.periodType] ?? detail.periodType,
      schedule: detail.workSchedule || 'No registrado',
      periodRange: `${formatDate(detail.periodStart)} – ${formatDate(detail.periodEnd)}`,
      currency: detail.currency === 'USD' ? 'Dólares (USD)' : 'Soles (PEN)',
      earnings: detail.earnings.map((item) => ({ description: item.description, base: item.base, amount: money(item.lineAmount, detail.currency) })),
      deductions: detail.deductions.map((item) => ({ description: item.description, base: item.base, amount: money(item.lineAmount, detail.currency) })),
      totalEarnings: money(detail.totalEarnings, detail.currency),
      totalDeductions: money(detail.totalDeductions, detail.currency),
      netAmount: money(detail.netAmount, detail.currency),
      observations: detail.observations || 'No registrado',
    };
    return { buffer: await renderSettlementPdf(payload), fileName: `${detail.code}.pdf`, mimeType: 'application/pdf' };
  }

  async exportPersonnel(actor: ActorContext) {
    this.assertStaff(actor, actor.activeCompanyId);
    const rows = await this.prisma.employee.findMany({
      where: { deletedAt: null, ...this.companyScope(actor) },
      include: { company: { select: { legalName: true } }, area: { select: { name: true } } },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
    const generatedAt = new Date();
    const buffer = await renderPersonnelXlsx(rows.map((row) => ({
      name: fullName(row),
      document: `${row.documentType} ${row.documentNumber}`,
      company: row.company.legalName,
      area: row.area?.name ?? '',
      jobTitle: row.jobTitle,
      employmentType: row.employmentType ?? '',
      workModality: row.workModality ?? '',
      status: employmentLabel(row.employmentStatus),
      email: row.corporateEmail || row.personalEmail || '',
      phone: row.corporatePhone || row.personalPhone || '',
      startDate: row.employmentStartDate ? formatDate(row.employmentStartDate.toISOString().slice(0, 10)) : '',
      address: row.address ?? '',
      addressSecondary: row.addressSecondary ?? '',
    })), generatedAt);
    return { buffer, fileName: `directorio_personal_${limaDay(generatedAt)}.xlsx`, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  }

  async cashDefaults(actor: ActorContext, companyId: string) {
    if (!companyId) throw new AppError('INVALID_COMPANY', 'Seleccione la empresa del requerimiento.', 400);
    this.assertView(actor, companyId);
    const last = await this.prisma.cashBoxRequest.findFirst({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
    });
    const year = new Date().getFullYear();
    const count = await this.prisma.cashBoxRequest.count({
      where: { companyId, requestNumber: { endsWith: `-${year}` } },
    });
    return {
      requestNumber: last?.requestNumber && last.requestNumber.endsWith(`-${year}`)
        ? nextNumber(last.requestNumber, year)
        : `${String(count + 1).padStart(2, '0')}-${year}`,
      administrativeUnit: last?.administrativeUnit ?? '',
      fundResponsible: last?.fundResponsible ?? '',
    };
  }

  async previewCashBox(actor: ActorContext, input: CashBoxRequestDto) {
    this.assertView(actor, input.companyId);
    return this.buildCashPreview(actor, input);
  }

  async createCashBox(actor: ActorContext, input: CashBoxRequestDto, meta: RequestMeta) {
    this.assertManage(actor, input.companyId);
    const preview = await this.buildCashPreview(actor, input);
    const created = await this.prisma.cashBoxRequest.create({
      data: {
        companyId: input.companyId,
        requestNumber: preview.requestNumber,
        administrativeUnit: preview.administrativeUnit,
        fundResponsible: preview.fundResponsible,
        requestDate: new Date(`${preview.requestDate}T00:00:00.000Z`),
        periodLabel: preview.periodLabel,
        requestDescription: preview.requestDescription,
        totalAmount: preview.totalAmount,
        createdByUserId: actor.userId,
        items: {
          create: preview.items.map((item, index) => ({
            settlementId: item.settlementId,
            expenseType: item.expenseType,
            periodLabel: item.periodLabel,
            detail: item.detail,
            documentNumber: item.documentNumber,
            amount: item.amount,
            sortOrder: index + 1,
          })),
        },
      },
    });
    await this.audit(meta, actor, 'payroll.cashbox.created', created.id, created.companyId, { requestNumber: created.requestNumber, total: created.totalAmount.toFixed(2) });
    return { id: created.id, ...preview };
  }

  async cashBoxXlsx(actor: ActorContext, id: string) {
    const row = await this.prisma.cashBoxRequest.findUnique({
      where: { id },
      include: {
        items: { orderBy: { sortOrder: 'asc' }, include: { settlement: { select: { currency: true } } } },
        company: { select: { legalName: true, logoPath: true, logoMimeType: true } },
      },
    });
    if (!row) throw new AppError('NOT_FOUND', 'El requerimiento no existe.', 404);
    this.assertView(actor, row.companyId);
    const logoPath = row.company.logoPath ? path.resolve(this.config.values.companyFilesDir, row.company.logoPath) : null;
    const buffer = await renderCashBoxXlsx({
      companyName: row.company.legalName,
      logoPath,
      logoMimeType: row.company.logoMimeType,
      requestNumber: row.requestNumber,
      administrativeUnit: row.administrativeUnit,
      fundResponsible: row.fundResponsible,
      requestDate: formatDate(row.requestDate.toISOString().slice(0, 10)),
      periodLabel: row.periodLabel,
      requestDescription: row.requestDescription,
      totalAmount: row.totalAmount.toFixed(2),
      currency: row.items.find((item) => item.settlement?.currency)?.settlement?.currency ?? 'PEN',
      items: row.items.map((item) => ({
        expenseType: item.expenseType,
        periodLabel: item.periodLabel,
        detail: item.detail,
        documentNumber: item.documentNumber ?? '',
        amount: item.amount.toFixed(2),
      })),
    });
    return {
      buffer,
      fileName: `requerimiento_caja_chica_${row.requestNumber.replace(/[^\w.-]+/g, '_')}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }

  private async buildCashPreview(actor: ActorContext, input: CashBoxRequestDto) {
    if (input.items.length === 0) {
      throw new AppError('INVALID_CASHBOX', 'Incluya al menos un gasto en el requerimiento.', 400);
    }
    const company = await this.prisma.company.findUnique({ where: { id: input.companyId }, select: { id: true, legalName: true } });
    if (!company) throw new AppError('NOT_FOUND', 'La empresa no existe.', 404);
    const items = [];
    let total = 0;
    let currency: string | null = null;
    for (const item of input.items) {
      const amount = moneyValue(item.amount, 'El monto del gasto');
      if (item.settlementId) {
        const settlement = await this.requireSettlement(actor, item.settlementId, 'view');
        if (settlement.companyId !== input.companyId) {
          throw new AppError('FORBIDDEN', 'La liquidación no pertenece a la empresa del requerimiento.', 403);
        }
        if (currency && currency !== settlement.currency) {
          throw new AppError('INVALID_CASHBOX', 'El requerimiento no puede mezclar liquidaciones en PEN y USD.', 400);
        }
        currency = settlement.currency;
      }
      total += amount;
      items.push({
        settlementId: item.settlementId ?? null,
        expenseType: item.expenseType.trim(),
        periodLabel: item.periodLabel.trim(),
        detail: item.detail.trim(),
        documentNumber: empty(item.documentNumber),
        amount: amount.toFixed(2),
      });
    }
    const requestNumber = (input.requestNumber?.trim() || (await this.cashDefaults(actor, input.companyId)).requestNumber).toUpperCase();
    return {
      companyName: company.legalName,
      requestNumber,
      administrativeUnit: input.administrativeUnit.trim(),
      fundResponsible: input.fundResponsible.trim(),
      requestDate: input.requestDate,
      periodLabel: input.periodLabel.trim(),
      requestDescription: input.requestDescription.trim(),
      totalAmount: round2(total).toFixed(2),
      currency: currency ?? 'PEN',
      items,
    };
  }

  private prepare(input: PayrollSettlementDto, employee: EmployeePay) {
    if (input.periodType === 'BIWEEKLY' && input.periodHalf !== 'FIRST' && input.periodHalf !== 'SECOND') {
      throw new AppError('INVALID_PERIOD', 'Indique si la quincena corresponde del 1 al 15 o del 16 al último día.', 400);
    }
    if (input.complementary && !input.justification?.trim()) {
      throw new AppError('INVALID_SETTLEMENT', 'Un pago complementario requiere una justificación.', 400);
    }
    const concepts = input.concepts
      .map((item, index) => this.concept(item, index))
      .filter((item) => item.description.length > 0);
    if (input.status === 'PENDING' && concepts.filter((item) => item.conceptType === 'EARNING').length === 0) {
      throw new AppError('INVALID_SETTLEMENT', 'Registre al menos un haber para confirmar la liquidación.', 400);
    }
    const totalEarnings = round2(concepts.filter((item) => item.conceptType === 'EARNING').reduce((sum, item) => sum + Number(item.lineAmount), 0));
    const totalDeductions = round2(concepts.filter((item) => item.conceptType === 'DEDUCTION').reduce((sum, item) => sum + Number(item.lineAmount), 0));
    const netAmount = round2(totalEarnings - totalDeductions);
    if (netAmount < 0) {
      throw new AppError('INVALID_SETTLEMENT', 'El neto a pagar no puede ser negativo.', 400);
    }
    const range = periodRange(input.periodYear, input.periodMonth, input.periodType, input.periodHalf);
    const status = input.status === 'PENDING' ? 'PENDING' : 'DRAFT';
    return {
      periodHalf: input.periodType === 'BIWEEKLY' ? input.periodHalf ?? null : null,
      header: {
        companyId: input.companyId,
        employeeId: employee.id,
        periodYear: input.periodYear,
        periodMonth: input.periodMonth,
        periodType: input.periodType,
        periodHalf: input.periodType === 'BIWEEKLY' ? input.periodHalf ?? null : null,
        periodStart: range.start,
        periodEnd: range.end,
        admissionDateSnapshot: input.admissionDate
          ? new Date(`${input.admissionDate}T00:00:00.000Z`)
          : employee.employmentStartDate,
        paymentDate: input.paymentDate ? new Date(`${input.paymentDate}T00:00:00.000Z`) : null,
        currency: input.currency,
        workScheduleSnapshot: empty(input.workSchedule) ?? scheduleText(employee.workStartTime, employee.workEndTime),
        dailyRate: optionalMoney(input.dailyRate),
        hourlyRate: optionalMoney(input.hourlyRate),
        totalEarnings,
        totalDeductions,
        netAmount,
        status,
        observations: empty(input.observations),
        complementary: input.complementary === true,
        justification: empty(input.justification),
        employeeNameSnapshot: fullName(employee),
        documentTypeSnapshot: employee.documentType,
        documentNumberSnapshot: employee.documentNumber,
        companyNameSnapshot: employee.company.legalName,
        jobTitleSnapshot: employee.jobTitle,
        areaNameSnapshot: employee.area?.name ?? null,
      },
      concepts,
    };
  }

  private concept(item: PayrollConceptDto, index: number) {
    const description = item.description.trim();
    const quantity = optionalNumber(item.quantity);
    const unitAmount = optionalNumber(item.unitAmount);
    let line = moneyValue(item.lineAmount || '0', 'El importe');
    if ((item.lineAmount === undefined || item.lineAmount === '' || item.lineAmount === '0' || item.lineAmount === '0.00') && quantity !== null && unitAmount !== null) {
      line = round2(quantity * unitAmount);
    }
    if (line < 0) throw new AppError('INVALID_AMOUNT', 'No se aceptan importes negativos.', 400);
    return {
      conceptType: item.conceptType,
      description,
      quantity,
      unit: empty(item.unit),
      unitAmount,
      lineAmount: line,
      sortOrder: index + 1,
    };
  }

  private async assertUnique(input: PayrollSettlementDto, periodHalf: string | null, currentId?: string) {
    if (input.complementary) return;
    const existing = await this.prisma.payrollSettlement.findFirst({
      where: {
        companyId: input.companyId,
        employeeId: input.employeeId,
        periodYear: input.periodYear,
        periodMonth: input.periodMonth,
        periodType: input.periodType,
        periodHalf,
        complementary: false,
        status: { not: 'VOID' },
        ...(currentId ? { id: { not: currentId } } : {}),
      },
    });
    if (existing) {
      throw new AppError('DUPLICATE_SETTLEMENT', 'Ya existe una liquidación para este trabajador, empresa y periodo.', 409);
    }
  }

  private async nextCode(companyId: string, year: number) {
    const count = await this.prisma.payrollSettlement.count({ where: { companyId, periodYear: year } });
    return `LIQ-${year}-${String(count + 1).padStart(4, '0')}`;
  }

  private listWhere(actor: ActorContext, query: Record<string, string | undefined>): Prisma.PayrollSettlementWhereInput {
    const year = Number(query.periodYear);
    const month = Number(query.periodMonth);
    const q = query.q?.trim();
    return {
      ...this.companyScope(actor, query.companyId),
      ...(Number.isInteger(year) && year > 2000 ? { periodYear: year } : {}),
      ...(Number.isInteger(month) && month >= 1 && month <= 12 ? { periodMonth: month } : {}),
      ...(query.status && ['DRAFT', 'PENDING', 'PAID', 'VOID'].includes(query.status) ? { status: query.status } : { status: { not: 'VOID' } }),
      ...(query.periodType && ['MONTHLY', 'BIWEEKLY', 'DAILY', 'HOURLY', 'SPECIAL'].includes(query.periodType) ? { periodType: query.periodType } : {}),
      ...(q
        ? {
            OR: [
              { employeeNameSnapshot: { contains: q, mode: 'insensitive' } },
              { documentNumberSnapshot: { contains: q, mode: 'insensitive' } },
              { jobTitleSnapshot: { contains: q, mode: 'insensitive' } },
              { companyNameSnapshot: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  private async chipCounts(actor: ActorContext, query: Record<string, string | undefined>) {
    const base = this.listWhere(actor, { ...query, status: undefined });
    const [all, pending, paid, draft] = await Promise.all([
      this.prisma.payrollSettlement.count({ where: base }),
      this.prisma.payrollSettlement.count({ where: { ...base, status: 'PENDING' } }),
      this.prisma.payrollSettlement.count({ where: { ...base, status: 'PAID' } }),
      this.prisma.payrollSettlement.count({ where: { ...base, status: 'DRAFT' } }),
    ]);
    return { all, pending, paid, draft };
  }

  private presentList(row: SettlementRow) {
    return {
      id: row.id,
      code: row.code,
      employeeId: row.employeeId,
      employeeName: row.employeeNameSnapshot,
      documentType: row.documentTypeSnapshot,
      documentNumber: row.documentNumberSnapshot,
      companyId: row.companyId,
      companyName: row.companyNameSnapshot,
      jobTitle: row.jobTitleSnapshot,
      areaName: row.areaNameSnapshot,
      periodType: row.periodType,
      periodHalf: row.periodHalf,
      periodYear: row.periodYear,
      periodMonth: row.periodMonth,
      currency: row.currency,
      totalEarnings: row.totalEarnings.toFixed(2),
      totalDeductions: row.totalDeductions.toFixed(2),
      netAmount: row.netAmount.toFixed(2),
      paymentDate: row.paymentDate ? row.paymentDate.toISOString().slice(0, 10) : null,
      paidOn: row.paidOn ? row.paidOn.toISOString().slice(0, 10) : null,
      status: row.status,
    };
  }

  private presentDetail(row: SettlementRow) {
    const mapConcept = (item: SettlementRow['concepts'][number]) => ({
      id: item.id,
      description: item.description,
      quantity: item.quantity ? item.quantity.toFixed(2) : null,
      unit: item.unit,
      unitAmount: item.unitAmount ? item.unitAmount.toFixed(2) : null,
      lineAmount: item.lineAmount.toFixed(2),
      base: conceptBase(item),
    });
    return {
      ...this.presentList(row),
      periodStart: row.periodStart.toISOString().slice(0, 10),
      periodEnd: row.periodEnd.toISOString().slice(0, 10),
      periodLabel: periodLabel(row.periodYear, row.periodMonth, row.periodType, row.periodHalf),
      admissionDate: row.admissionDateSnapshot ? row.admissionDateSnapshot.toISOString().slice(0, 10) : null,
      workSchedule: row.workScheduleSnapshot,
      dailyRate: row.dailyRate ? row.dailyRate.toFixed(2) : null,
      hourlyRate: row.hourlyRate ? row.hourlyRate.toFixed(2) : null,
      observations: row.observations,
      complementary: row.complementary,
      justification: row.justification,
      paidAt: row.paidAt,
      earnings: row.concepts.filter((item) => item.conceptType === 'EARNING').map(mapConcept),
      deductions: row.concepts.filter((item) => item.conceptType === 'DEDUCTION').map(mapConcept),
    };
  }

  private async requireSettlement(actor: ActorContext, id: string, mode: 'view' | 'manage') {
    const row = await this.prisma.payrollSettlement.findUnique({ where: { id }, include: settlementInclude });
    if (!row) throw new AppError('NOT_FOUND', 'La liquidación no existe.', 404);
    if (mode === 'manage') this.assertManage(actor, row.companyId);
    else this.assertView(actor, row.companyId);
    return row;
  }

  private async requireEmployee(actor: ActorContext, employeeId: string, companyId: string): Promise<EmployeePay> {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: { company: { select: { legalName: true } }, area: { select: { name: true } } },
    });
    if (!employee || employee.deletedAt || employee.companyId !== companyId) {
      throw new AppError('NOT_FOUND', 'El trabajador no pertenece a la empresa seleccionada.', 404);
    }
    this.assertView(actor, companyId);
    return employee;
  }

  private companyScope(actor: ActorContext, companyId?: string): { companyId: string } | { companyId: { in: string[] } } | Record<string, never> {
    if (companyId) {
      if (!isGeneralAdministrator(actor) && !actor.memberships.some((item) => item.companyId === companyId)) {
        throw new AppError('FORBIDDEN', 'No tiene acceso a esta empresa.', 403);
      }
      return { companyId };
    }
    if (isGeneralAdministrator(actor)) return {};
    return { companyId: { in: actor.memberships.map((item) => item.companyId) } };
  }

  private assertView(actor: ActorContext, companyId: string | null) {
    if (isGeneralAdministrator(actor)) return;
    if (!companyId || !actor.memberships.some((item) => item.companyId === companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a esta empresa.', 403);
    }
    if (!this.canSeePay(actor, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para consultar el control de pagos.', 403);
    }
  }

  private assertManage(actor: ActorContext, companyId: string) {
    this.assertView(actor, companyId);
    if (isGeneralAdministrator(actor)) return;
    if (!hasPermission(actor, 'employees.compensation.manage', companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para registrar o modificar liquidaciones.', 403);
    }
  }

  private assertStaff(actor: ActorContext, companyId: string | null) {
    if (isGeneralAdministrator(actor)) return;
    if (
      !companyId
      || (
        !hasPermission(actor, 'staff.view', companyId)
        && !hasPermission(actor, 'employees.manage', companyId)
        && !hasPermission(actor, 'employees.compensation.view', companyId)
        && !hasPermission(actor, 'employees.compensation.manage', companyId)
      )
    ) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para exportar el directorio de personal.', 403);
    }
  }

  private canSeePay(actor: ActorContext, companyId: string) {
    return isGeneralAdministrator(actor)
      || hasPermission(actor, 'employees.compensation.view', companyId)
      || hasPermission(actor, 'employees.compensation.manage', companyId);
  }

  private async audit(meta: RequestMeta, actor: ActorContext, action: string, entityId: string, companyId: string, values: Prisma.InputJsonValue) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'payroll',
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

type SettlementRow = Prisma.PayrollSettlementGetPayload<{ include: typeof settlementInclude }>;
type EmployeePay = Prisma.EmployeeGetPayload<{ include: { company: { select: { legalName: true } }; area: { select: { name: true } } } }>;

function fullName(row: { firstName: string; paternalSurname: string; maternalSurname: string }) {
  return [row.firstName, row.paternalSurname, row.maternalSurname].filter((part) => part.trim()).join(' ');
}

function scheduleText(start: Date | null, end: Date | null) {
  if (!start || !end) return null;
  const clock = (value: Date) => `${value.getUTCHours().toString().padStart(2, '0')}:${value.getUTCMinutes().toString().padStart(2, '0')}`;
  return `${clock(start)}–${clock(end)}`;
}

function periodRange(year: number, month: number, type: string, half?: string) {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (type === 'BIWEEKLY' && half === 'FIRST') {
    return { start: new Date(Date.UTC(year, month - 1, 1)), end: new Date(Date.UTC(year, month - 1, 15)) };
  }
  if (type === 'BIWEEKLY' && half === 'SECOND') {
    return { start: new Date(Date.UTC(year, month - 1, 16)), end: new Date(Date.UTC(year, month - 1, last)) };
  }
  return { start: new Date(Date.UTC(year, month - 1, 1)), end: new Date(Date.UTC(year, month - 1, last)) };
}

function periodLabel(year: number, month: number, type: string, half: string | null) {
  const base = `${MONTHS[month - 1] ?? month} ${year}`;
  if (type === 'BIWEEKLY' && half === 'FIRST') return `${base} · 1 al 15`;
  if (type === 'BIWEEKLY' && half === 'SECOND') return `${base} · 16 al último día`;
  return `${base.charAt(0).toUpperCase()}${base.slice(1)}`;
}

function conceptBase(item: { quantity: Prisma.Decimal | null; unit: string | null; unitAmount: Prisma.Decimal | null }) {
  const parts = [
    item.quantity ? item.quantity.toFixed(2) : null,
    item.unit,
    item.unitAmount ? item.unitAmount.toFixed(2) : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : '—';
}

function money(amount: string, currency: string) {
  const value = Number(amount).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === 'USD' ? `US$ ${value}` : `S/ ${value}`;
}

function formatDate(value: string) {
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

function employmentLabel(status: string) {
  if (status === 'ACTIVE') return 'Activo';
  if (status === 'INACTIVE') return 'Inactivo';
  if (status === 'SUSPENDED') return 'Suspendido';
  if (status === 'TERMINATED') return 'Cesado';
  return status;
}

function empty(value: string | null | undefined) {
  const trimmed = value?.trim() ?? '';
  return trimmed.length ? trimmed : null;
}

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function moneyValue(value: string, label: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) {
    throw new AppError('INVALID_AMOUNT', `${label} debe ser un número válido con hasta dos decimales.`, 400);
  }
  return round2(Number(value));
}

function optionalMoney(value: string | undefined) {
  if (!value?.trim()) return null;
  return moneyValue(value, 'La tarifa');
}

function optionalNumber(value: string | undefined) {
  if (!value?.trim()) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) {
    throw new AppError('INVALID_AMOUNT', 'La cantidad debe ser un número válido.', 400);
  }
  return round2(Number(value));
}

function nextNumber(current: string, year: number) {
  const match = /^(\d+)-(\d{4})$/.exec(current);
  const next = match ? Number(match[1]) + 1 : 1;
  return `${String(next).padStart(2, '0')}-${year}`;
}
