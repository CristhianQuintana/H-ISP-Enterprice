import { readFile } from 'node:fs/promises';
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
  renderSettlementsXlsx,
  type SettlementPdf,
  type SettlementWorkbook,
} from './payroll-documents';
import type { CashBoxExportDto, PayrollConceptDto, PayrollPayDto, PayrollSettlementDto, SettlementExportDto } from './payroll.dto';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const REQUEST_TYPES = ['OPENING', 'REPLENISHMENT', 'CLOSING'] as const;
const WEEKDAYS = [
  { weekday: 1, label: 'Lunes' },
  { weekday: 2, label: 'Martes' },
  { weekday: 3, label: 'Miércoles' },
  { weekday: 4, label: 'Jueves' },
  { weekday: 5, label: 'Viernes' },
  { weekday: 6, label: 'Sábado' },
  { weekday: 7, label: 'Domingo' },
];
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
  employee: { select: { id: true, firstName: true, paternalSurname: true, maternalSurname: true, documentType: true, documentNumber: true, jobTitle: true, employmentStartDate: true, salaryAmount: true, salaryCurrency: true, workStartTime: true, workEndTime: true, area: { select: { name: true } }, workSchedules: { where: { status: 'ACTIVE' }, orderBy: { createdAt: 'desc' as const }, take: 1, include: { days: { include: { shifts: { orderBy: { shiftNumber: 'asc' as const } } } } } } } },
  company: { select: { id: true, legalName: true, logoPath: true, logoMimeType: true } },
};

@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async list(actor: ActorContext, query: Record<string, string | undefined>) {
    if (query.companyId) this.assertView(actor, query.companyId);
    else this.assertViewAny(actor);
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
    if (query.companyId) this.assertView(actor, query.companyId);
    else this.assertViewAny(actor);
    const where = { ...this.listWhere(actor, { ...query, status: undefined }), status: { not: 'VOID' } };
    const rows = await this.prisma.payrollSettlement.findMany({
      where,
      select: { employeeId: true, currency: true, totalEarnings: true, totalDeductions: true, netAmount: true, status: true },
    });
    const people = new Set(rows.map((row) => row.employeeId)).size;
    const byCurrency: Record<string, { earnings: number; deductions: number; net: number; paid: number; pending: number; draft: number }> = {};
    let ready = 0;
    let review = 0;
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
    const detailed = await this.prisma.payrollSettlement.findMany({
      where,
      select: {
        status: true,
        documentNumberSnapshot: true,
        paymentDate: true,
        totalEarnings: true,
        netAmount: true,
        concepts: { select: { conceptType: true } },
      },
    });
    for (const row of detailed) {
      if (this.needsReview(row)) review += 1;
      else if (row.status === 'PENDING' || row.status === 'PAID') ready += 1;
    }
    return {
      people,
      settlements: rows.length,
      ready,
      review,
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

  async settlementPeriods(actor: ActorContext, companyId?: string) {
    if (companyId) this.assertView(actor, companyId);
    else this.assertViewAny(actor);
    const groups = await this.prisma.payrollSettlement.groupBy({
      by: ['periodYear', 'periodMonth'],
      where: { ...this.companyScope(actor, companyId), status: { not: 'VOID' } },
      orderBy: [{ periodYear: 'desc' }, { periodMonth: 'desc' }],
    });
    return groups.map((group) => ({
      year: group.periodYear,
      month: group.periodMonth,
      label: `${MONTHS[group.periodMonth - 1]} ${group.periodYear}`,
    }));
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
      hasPhoto: Boolean(row.photoPath),
      employmentStatus: row.employmentStatus,
    }));
  }

  async employeeProfile(actor: ActorContext, employeeId: string, periodYear?: string, periodMonth?: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        company: { select: { legalName: true } },
        area: { select: { name: true } },
        workSchedules: {
          where: { status: 'ACTIVE' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { days: { include: { shifts: { orderBy: { shiftNumber: 'asc' } } }, orderBy: { weekday: 'asc' } } },
        },
      },
    });
    if (!employee || employee.deletedAt) throw new AppError('NOT_FOUND', 'El trabajador no existe.', 404);
    this.assertView(actor, employee.companyId);
    const year = Number(periodYear);
    const month = Number(periodMonth);
    const rates = this.calculateRates(employee, Number.isInteger(year) ? year : new Date().getFullYear(), Number.isInteger(month) ? month : new Date().getMonth() + 1);
    const schedule = employee.workSchedules[0];
    return {
      id: employee.id,
      companyId: employee.companyId,
      companyName: employee.company.legalName,
      fullName: fullName(employee),
      documentType: employee.documentType,
      documentNumber: employee.documentNumber,
      jobTitle: employee.jobTitle,
      areaName: employee.area?.name ?? null,
      email: employee.corporateEmail || employee.personalEmail,
      phone: employee.corporatePhone || employee.personalPhone,
      employmentStatus: employee.employmentStatus,
      employmentStartDate: employee.employmentStartDate ? employee.employmentStartDate.toISOString().slice(0, 10) : null,
      salaryAmount: employee.salaryAmount ? employee.salaryAmount.toFixed(2) : null,
      salaryCurrency: employee.salaryCurrency,
      hasPhoto: Boolean(employee.photoPath),
      scheduleDays: WEEKDAYS.map((day) => {
        const stored = schedule?.days.find((item) => item.weekday === day.weekday);
        return {
          weekday: day.weekday,
          label: day.label,
          working: stored?.isWorkingDay === true,
          shifts: (stored?.shifts ?? []).map((shift) => ({ shiftNumber: shift.shiftNumber, startTime: shift.startTime, endTime: shift.endTime })),
        };
      }),
      hasSchedule: Boolean(schedule),
      scheduleText: schedule ? scheduleSummary(schedule.days) : scheduleText(employee.workStartTime, employee.workEndTime),
      dailyRate: rates.dailyRate,
      hourlyRate: rates.hourlyRate,
      rateCurrency: rates.currency,
      ratesAvailable: rates.available,
      ratesNote: rates.note,
    };
  }

  async employeePhoto(actor: ActorContext, employeeId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, companyId: true, deletedAt: true, photoPath: true, photoMimeType: true },
    });
    if (!employee || employee.deletedAt) throw new AppError('NOT_FOUND', 'El trabajador no existe.', 404);
    this.assertView(actor, employee.companyId);
    if (!employee.photoPath || !employee.photoMimeType) throw new AppError('NOT_FOUND', 'Este registro no tiene fotografía.', 404);
    const buffer = await readFile(path.resolve(this.config.values.employeeFilesDir, employee.photoPath));
    return { buffer, mimeType: employee.photoMimeType };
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
    if (input.expectedUpdatedAt && current.updatedAt.toISOString() !== input.expectedUpdatedAt) {
      throw new AppError('SETTLEMENT_CONFLICT', 'Otro usuario modificó esta liquidación. Recargue y revise los cambios antes de guardar.', 409);
    }
    if (input.companyId !== current.companyId || input.employeeId !== current.employeeId) {
      throw new AppError('INVALID_SETTLEMENT', 'No se puede cambiar el trabajador ni la empresa de una liquidación.', 400);
    }
    const employee = await this.requireEmployee(actor, input.employeeId, input.companyId);
    const prepared = this.prepare(input, employee);
    await this.assertUnique(input, prepared.periodHalf, current.id);
    const previous = {
      status: current.status,
      netAmount: current.netAmount.toFixed(2),
      observations: current.observations,
      concepts: current.concepts.map((item) => ({ type: item.conceptType, description: item.description, amount: item.lineAmount.toFixed(2) })),
    };
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.payrollConcept.deleteMany({ where: { settlementId: current.id } });
      return tx.payrollSettlement.update({
        where: { id: current.id },
        data: { ...prepared.header, updatedByUserId: actor.userId, concepts: { create: prepared.concepts } },
        include: settlementInclude,
      });
    });
    await this.audit(meta, actor, 'payroll.updated', updated.id, updated.companyId, {
      previous,
      next: {
        status: updated.status,
        netAmount: updated.netAmount.toFixed(2),
        observations: updated.observations,
        concepts: updated.concepts.map((item) => ({ type: item.conceptType, description: item.description, amount: item.lineAmount.toFixed(2) })),
      },
    });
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

  async previewSettlementsExport(actor: ActorContext, input: SettlementExportDto) {
    const rows = await this.loadExportSettlements(actor, input.settlementIds);
    return {
      items: rows.map((row) => this.presentDetail(row)),
      companies: [...new Set(rows.map((row) => row.companyNameSnapshot))],
    };
  }

  async exportSettlementsXlsx(actor: ActorContext, input: SettlementExportDto, meta: RequestMeta) {
    const rows = await this.loadExportSettlements(actor, input.settlementIds);
    const workbook: SettlementWorkbook = {
      sheets: rows.map((row) => {
        const detail = this.presentDetail(row);
        const recomputed = this.recomputeTotals(row);
        return {
          sheetName: sheetName(detail.employeeName, detail.code),
          code: detail.code,
          status: STATUS_LABEL[detail.status] ?? detail.status,
          employeeName: detail.employeeName,
          document: detail.documentNumber ? `${detail.documentType} ${detail.documentNumber}` : 'DNI no registrado',
          companyName: detail.companyName,
          jobTitle: detail.jobTitle,
          areaName: detail.areaName ?? 'No registrado',
          admissionDate: detail.admissionDate ? formatDate(detail.admissionDate) : 'No registrado',
          paymentDate: detail.paidOn ? formatDate(detail.paidOn) : detail.paymentDate ? formatDate(detail.paymentDate) : 'No registrado',
          periodLabel: detail.periodLabel,
          periodType: PERIOD_LABEL[detail.periodType] ?? detail.periodType,
          schedule: detail.workSchedule || 'No registrado',
          dailyRate: detail.dailyRate,
          hourlyRate: detail.hourlyRate,
          currency: detail.currency,
          earnings: detail.earnings.map((item) => ({ description: item.description, quantity: item.quantity, unit: item.unit, unitAmount: item.unitAmount, amount: item.lineAmount })),
          deductions: detail.deductions.map((item) => ({ description: item.description, quantity: item.quantity, unit: item.unit, unitAmount: item.unitAmount, amount: item.lineAmount })),
          totalEarnings: recomputed.earnings,
          totalDeductions: recomputed.deductions,
          netAmount: recomputed.net,
          observations: detail.observations || '',
        };
      }),
    };
    const buffer = await renderSettlementsXlsx(workbook);
    await this.audit(meta, actor, 'payroll.settlements.exported', rows[0]?.id ?? actor.userId, rows[0]?.companyId ?? actor.activeCompanyId ?? rows[0]!.companyId, {
      settlementIds: rows.map((row) => row.id),
      count: rows.length,
    });
    const stamp = limaDay(new Date());
    return {
      buffer,
      fileName: `Liquidaciones_Personal_${stamp}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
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
    const [areas, employees, periods] = await Promise.all([
      this.prisma.companyArea.findMany({
        where: { isActive: true, companies: { some: { companyId } } },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.employee.findMany({
        where: { companyId, deletedAt: null, employmentStatus: 'ACTIVE' },
        select: { id: true, firstName: true, paternalSurname: true, maternalSurname: true, jobTitle: true },
        orderBy: [{ paternalSurname: 'asc' }, { firstName: 'asc' }],
        take: 300,
      }),
      this.cashExpensePeriods(companyId),
    ]);
    return {
      requestNumber: last?.requestNumber && last.requestNumber.endsWith(`-${year}`)
        ? nextNumber(last.requestNumber, year)
        : `${String(count + 1).padStart(2, '0')}-${year}`,
      administrativeUnit: last?.administrativeUnit ?? '',
      fundResponsible: last?.fundResponsible ?? '',
      areas,
      employees: employees.map((row) => ({ id: row.id, fullName: fullName(row), jobTitle: row.jobTitle })),
      periods,
      source: {
        entity: 'payroll_settlements',
        module: 'Personal → Control de pagos',
        note: 'La plataforma no tiene un registro centralizado de gastos de caja chica. La consulta usa liquidaciones de personal pendientes o pagadas, en soles, que aún no forman parte de un requerimiento exportado.',
      },
    };
  }

  async listAvailableCashExpenses(actor: ActorContext, companyId: string, yearRaw: string | undefined, monthRaw: string | undefined) {
    if (!companyId) throw new AppError('INVALID_COMPANY', 'Seleccione la empresa de los gastos.', 400);
    this.assertView(actor, companyId);
    const year = Number(yearRaw);
    const month = Number(monthRaw);
    if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
      throw new AppError('INVALID_PERIOD', 'Indique el año y el mes de los gastos.', 400);
    }
    const rows = await this.prisma.payrollSettlement.findMany({
      where: this.eligibleCashExpenseWhere(companyId, year, month),
      orderBy: [{ employeeNameSnapshot: 'asc' }, { code: 'asc' }],
      take: 200,
    });
    return {
      items: rows.map((row) => this.presentCashExpense(row)),
      source: 'payroll_settlements',
    };
  }

  async previewCashBox(actor: ActorContext, input: CashBoxExportDto) {
    this.assertView(actor, input.companyId);
    return this.buildCashExport(actor, input);
  }

  async exportCashBoxXlsx(actor: ActorContext, input: CashBoxExportDto, meta: RequestMeta) {
    this.assertView(actor, input.companyId);
    const preview = await this.buildCashExport(actor, input);
    const created = await this.prisma.$transaction(async (tx) => {
      const duplicate = await tx.cashBoxRequest.findUnique({
        where: { companyId_requestNumber: { companyId: input.companyId, requestNumber: preview.requestNumber } },
        select: { id: true },
      });
      if (duplicate) {
        throw new AppError('DUPLICATE_CORRELATIVE', 'El correlativo ya fue utilizado para esta empresa.', 409);
      }
      const current = await tx.payrollSettlement.findMany({
        where: { id: { in: preview.items.map((item) => item.settlementId) } },
        include: { cashItems: { select: { id: true } } },
      });
      if (current.length !== preview.items.length) {
        throw new AppError('EXPENSE_UNAVAILABLE', 'Uno o más gastos ya no están disponibles para exportar.', 409);
      }
      for (const row of current) {
        this.assertCashExpenseEligible(row, input.expenseCompanyId, input.expenseYear, input.expenseMonth);
      }
      return tx.cashBoxRequest.create({
        data: {
          companyId: input.companyId,
          requestNumber: preview.requestNumber,
          administrativeUnit: preview.administrativeUnit,
          fundResponsible: preview.fundResponsible,
          requestDate: new Date(`${preview.requestDate}T00:00:00.000Z`),
          periodLabel: preview.periodLabel,
          requestDescription: preview.requestDescription,
          requestType: preview.requestType,
          observations: preview.observations,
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
    });
    await this.audit(meta, actor, 'payroll.cashbox.exported', created.id, created.companyId, {
      requestNumber: created.requestNumber,
      requestType: created.requestType,
      periodLabel: created.periodLabel,
      settlementIds: preview.items.map((item) => item.settlementId),
      total: created.totalAmount.toFixed(2),
    });
    const company = await this.prisma.company.findUnique({
      where: { id: input.companyId },
      select: { legalName: true, logoPath: true, logoMimeType: true },
    });
    const buffer = await renderCashBoxXlsx({
      companyName: company?.legalName ?? preview.companyName,
      logoPath: company?.logoPath ? path.resolve(this.config.values.companyFilesDir, company.logoPath) : null,
      logoMimeType: company?.logoMimeType ?? null,
      requestNumber: preview.requestNumber,
      requestType: preview.requestType,
      administrativeUnit: preview.administrativeUnit,
      fundResponsible: preview.fundResponsible,
      requestDate: formatDate(preview.requestDate),
      periodLabel: preview.periodLabel,
      requestDescription: preview.requestDescription,
      totalAmount: preview.totalAmount,
      currency: 'PEN',
      items: preview.items.map((item) => ({
        expenseType: item.expenseType,
        periodLabel: item.periodLabel,
        detail: item.detail,
        documentNumber: item.documentNumber ?? '',
        amount: item.amount,
      })),
    });
    const day = preview.requestDate;
    return {
      buffer,
      fileName: `Requerimiento_Caja_Chica_${preview.requestNumber.replace(/[^\w.-]+/g, '_')}_${day}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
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
    const requestType = REQUEST_TYPES.includes(row.requestType as (typeof REQUEST_TYPES)[number])
      ? row.requestType as (typeof REQUEST_TYPES)[number]
      : 'REPLENISHMENT';
    const logoPath = row.company.logoPath ? path.resolve(this.config.values.companyFilesDir, row.company.logoPath) : null;
    const buffer = await renderCashBoxXlsx({
      companyName: row.company.legalName,
      logoPath,
      logoMimeType: row.company.logoMimeType,
      requestNumber: row.requestNumber,
      requestType,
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
      fileName: `Requerimiento_Caja_Chica_${row.requestNumber.replace(/[^\w.-]+/g, '_')}_${row.requestDate.toISOString().slice(0, 10)}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }

  private async buildCashExport(actor: ActorContext, input: CashBoxExportDto) {
    if (input.companyId !== input.expenseCompanyId) {
      throw new AppError('COMPANY_MISMATCH', 'La empresa del documento y la empresa de los gastos deben coincidir.', 400);
    }
    if (input.settlementIds.length === 0) {
      throw new AppError('INVALID_CASHBOX', 'Seleccione al menos un gasto para exportar.', 400);
    }
    const uniqueIds = [...new Set(input.settlementIds)];
    if (uniqueIds.length !== input.settlementIds.length) {
      throw new AppError('INVALID_CASHBOX', 'La selección contiene gastos duplicados.', 400);
    }
    const requestNumber = input.requestNumber.trim().toUpperCase();
    if (!requestNumber) throw new AppError('INVALID_CORRELATIVE', 'Indique el correlativo del requerimiento.', 400);
    const administrativeUnit = input.administrativeUnit.trim();
    const fundResponsible = input.fundResponsible.trim();
    const periodLabel = input.periodLabel.trim();
    const requestDescription = input.requestDescription.trim();
    if (!administrativeUnit) throw new AppError('INVALID_CASHBOX', 'Indique la unidad administrativa.', 400);
    if (!fundResponsible) throw new AppError('INVALID_CASHBOX', 'Indique el responsable del fondo de caja chica.', 400);
    if (!periodLabel) throw new AppError('INVALID_CASHBOX', 'Indique el periodo del documento.', 400);
    if (!requestDescription) throw new AppError('INVALID_CASHBOX', 'Indique la descripción general del requerimiento.', 400);
    const company = await this.prisma.company.findUnique({ where: { id: input.companyId }, select: { id: true, legalName: true } });
    if (!company) throw new AppError('NOT_FOUND', 'La empresa no existe.', 404);
    const duplicate = await this.prisma.cashBoxRequest.findUnique({
      where: { companyId_requestNumber: { companyId: input.companyId, requestNumber } },
      select: { id: true },
    });
    if (duplicate) throw new AppError('DUPLICATE_CORRELATIVE', 'El correlativo ya fue utilizado para esta empresa.', 409);

    const rows = await this.prisma.payrollSettlement.findMany({
      where: { id: { in: uniqueIds } },
      include: { cashItems: { select: { id: true } } },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const items = [];
    let total = new Prisma.Decimal(0);
    for (const settlementId of input.settlementIds) {
      const row = byId.get(settlementId);
      if (!row) {
        throw new AppError('EXPENSE_UNAVAILABLE', 'Uno o más gastos seleccionados ya no están disponibles.', 409);
      }
      this.assertView(actor, row.companyId);
      this.assertCashExpenseEligible(row, input.expenseCompanyId, input.expenseYear, input.expenseMonth);
      total = total.add(row.netAmount);
      items.push({
        settlementId: row.id,
        ...this.presentCashExpense(row),
      });
    }
    if (total.lte(0)) {
      throw new AppError('INVALID_AMOUNT', 'El monto total a exportar debe ser mayor que cero.', 400);
    }
    return {
      companyName: company.legalName,
      requestNumber,
      requestType: input.requestType,
      administrativeUnit,
      fundResponsible,
      requestDate: input.requestDate,
      periodLabel,
      requestDescription,
      observations: empty(input.observations),
      totalAmount: total.toFixed(2),
      currency: 'PEN',
      items,
    };
  }

  private eligibleCashExpenseWhere(companyId: string, year: number, month: number): Prisma.PayrollSettlementWhereInput {
    return {
      companyId,
      periodYear: year,
      periodMonth: month,
      status: { in: ['PENDING', 'PAID'] },
      currency: 'PEN',
      netAmount: { gte: 0 },
      cashItems: { none: {} },
    };
  }

  private presentCashExpense(row: {
    id: string;
    companyId: string;
    code: string;
    periodYear: number;
    periodMonth: number;
    periodEnd: Date;
    paymentDate: Date | null;
    employeeNameSnapshot: string;
    netAmount: Prisma.Decimal;
    currency: string;
    status: string;
  }) {
    return {
      id: row.id,
      companyId: row.companyId,
      expenseDate: (row.paymentDate ?? row.periodEnd).toISOString().slice(0, 10),
      period: `${MONTHS_SHORT[row.periodMonth - 1]}-${String(row.periodYear).slice(-2)}`,
      periodLabel: `${MONTHS_SHORT[row.periodMonth - 1]}-${String(row.periodYear).slice(-2)}`,
      expenseType: 'LIQUIDACIÓN DE PERSONAL',
      detail: row.employeeNameSnapshot,
      documentNumber: row.code,
      amount: row.netAmount.toFixed(2),
      currency: row.currency,
      status: row.status,
      exportEligibility: 'ELIGIBLE',
    };
  }

  private assertCashExpenseEligible(
    row: {
      id: string;
      companyId: string;
      code: string;
      periodYear: number;
      periodMonth: number;
      status: string;
      currency: string;
      netAmount: Prisma.Decimal;
      cashItems: Array<{ id: string }>;
      employeeNameSnapshot: string;
    },
    companyId: string,
    year: number,
    month: number,
  ) {
    if (row.companyId !== companyId) {
      throw new AppError('FORBIDDEN', `El gasto ${row.code} pertenece a otra empresa.`, 403);
    }
    if (row.periodYear !== year || row.periodMonth !== month) {
      throw new AppError('EXPENSE_UNAVAILABLE', `El gasto ${row.employeeNameSnapshot} (${row.code}) no pertenece al periodo consultado.`, 409);
    }
    if (row.status !== 'PENDING' && row.status !== 'PAID') {
      throw new AppError('EXPENSE_UNAVAILABLE', `El gasto ${row.employeeNameSnapshot} (${row.code}) ya no está disponible para exportar.`, 409);
    }
    if (row.currency !== 'PEN') {
      throw new AppError('INVALID_CURRENCY', `El gasto ${row.employeeNameSnapshot} (${row.code}) no está en soles.`, 400);
    }
    if (row.netAmount.lt(0)) {
      throw new AppError('INVALID_AMOUNT', `El gasto ${row.employeeNameSnapshot} (${row.code}) tiene un importe inválido.`, 400);
    }
    if (row.cashItems.length > 0) {
      throw new AppError('EXPENSE_UNAVAILABLE', `El gasto ${row.employeeNameSnapshot} (${row.code}) ya fue incluido en un requerimiento exportado.`, 409);
    }
  }

  private async cashExpensePeriods(companyId: string) {
    const groups = await this.prisma.payrollSettlement.groupBy({
      by: ['periodYear', 'periodMonth'],
      where: {
        companyId,
        status: { in: ['PENDING', 'PAID'] },
        currency: 'PEN',
        netAmount: { gte: 0 },
        cashItems: { none: {} },
      },
      orderBy: [{ periodYear: 'desc' }, { periodMonth: 'desc' }],
    });
    return groups.map((group) => ({
      year: group.periodYear,
      month: group.periodMonth,
      label: `${MONTHS[group.periodMonth - 1]} ${group.periodYear}`,
    }));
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
        workScheduleSnapshot: empty(input.workSchedule) ?? scheduleSummary(employee.workSchedules[0]?.days ?? []) ?? scheduleText(employee.workStartTime, employee.workEndTime),
        dailyRate: this.calculateRates(employee, input.periodYear, input.periodMonth).dailyRate
          ? new Prisma.Decimal(this.calculateRates(employee, input.periodYear, input.periodMonth).dailyRate as string)
          : null,
        hourlyRate: this.calculateRates(employee, input.periodYear, input.periodMonth).hourlyRate
          ? new Prisma.Decimal(this.calculateRates(employee, input.periodYear, input.periodMonth).hourlyRate as string)
          : null,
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
    if (quantity !== null && unitAmount !== null) {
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
      updatedAt: row.updatedAt.toISOString(),
      reviewStatus: this.needsReview(row) ? 'REVIEW' : row.status === 'DRAFT' ? 'DRAFT' : 'READY',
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
      updatedAt: row.updatedAt.toISOString(),
      reviewStatus: this.needsReview(row) ? 'REVIEW' : row.status === 'DRAFT' ? 'DRAFT' : 'READY',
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
      include: {
        company: { select: { legalName: true } },
        area: { select: { name: true } },
        workSchedules: {
          where: { status: 'ACTIVE' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { days: { include: { shifts: { orderBy: { shiftNumber: 'asc' } } } } },
        },
      },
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

  private assertViewAny(actor: ActorContext) {
    if (isGeneralAdministrator(actor)) return;
    if (!actor.memberships.some((item) => this.canSeePay(actor, item.companyId))) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para consultar el control de pagos.', 403);
    }
  }

  private needsReview(row: {
    status: string;
    documentNumberSnapshot: string;
    paymentDate: Date | null;
    totalEarnings: Prisma.Decimal;
    netAmount: Prisma.Decimal;
    concepts: Array<{ conceptType: string }>;
  }) {
    if (row.status === 'DRAFT') return true;
    if (!row.documentNumberSnapshot.trim()) return true;
    if (!row.paymentDate) return true;
    if (!row.concepts.some((item) => item.conceptType === 'EARNING')) return true;
    if (row.totalEarnings.lte(0) || row.netAmount.lt(0)) return true;
    return false;
  }

  private calculateRates(
    employee: {
      salaryAmount: Prisma.Decimal | null;
      salaryCurrency: string | null;
      workSchedules?: Array<{ days: Array<{ isWorkingDay: boolean; shifts: Array<{ startTime: string; endTime: string }> }> }>;
    },
    year: number,
    month: number,
  ) {
    const days = employee.workSchedules?.[0]?.days ?? [];
    const workingDays = days.filter((day) => day.isWorkingDay && day.shifts.length > 0);
    const weeklyHours = workingDays.reduce((sum, day) => sum + day.shifts.reduce((inner, shift) => inner + shiftHours(shift.startTime, shift.endTime), 0), 0);
    if (!employee.salaryAmount || !employee.salaryCurrency || weeklyHours <= 0 || workingDays.length === 0) {
      return { available: false, dailyRate: null, hourlyRate: null, currency: employee.salaryCurrency, note: 'No disponible: faltan datos de jornada/remuneración' };
    }
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const weeksInMonth = daysInMonth / 7;
    const monthlyHours = weeklyHours * weeksInMonth;
    const monthlyDays = workingDays.length * weeksInMonth;
    const hourly = employee.salaryAmount.div(monthlyHours).toDecimalPlaces(2);
    const daily = employee.salaryAmount.div(monthlyDays).toDecimalPlaces(2);
    return {
      available: true,
      dailyRate: daily.toFixed(2),
      hourlyRate: hourly.toFixed(2),
      currency: employee.salaryCurrency,
      note: 'Calculado con el sueldo y las horas semanales del horario registrado, prorrateadas a los días del periodo.',
    };
  }

  private recomputeTotals(row: SettlementRow) {
    const earnings = row.concepts.filter((item) => item.conceptType === 'EARNING').reduce((sum, item) => sum.add(item.lineAmount), new Prisma.Decimal(0));
    const deductions = row.concepts.filter((item) => item.conceptType === 'DEDUCTION').reduce((sum, item) => sum.add(item.lineAmount), new Prisma.Decimal(0));
    return { earnings: earnings.toFixed(2), deductions: deductions.toFixed(2), net: earnings.sub(deductions).toFixed(2) };
  }

  private async loadExportSettlements(actor: ActorContext, settlementIds: string[]) {
    if (settlementIds.length === 0) throw new AppError('INVALID_EXPORT', 'Seleccione al menos una liquidación para exportar.', 400);
    const uniqueIds = [...new Set(settlementIds)];
    if (uniqueIds.length !== settlementIds.length) throw new AppError('INVALID_EXPORT', 'La selección contiene liquidaciones duplicadas.', 400);
    const rows = await this.prisma.payrollSettlement.findMany({ where: { id: { in: uniqueIds } }, include: settlementInclude });
    if (rows.length !== uniqueIds.length) throw new AppError('NOT_FOUND', 'Una o más liquidaciones seleccionadas ya no existen.', 404);
    const ordered = settlementIds.map((id) => rows.find((row) => row.id === id)).filter((row): row is SettlementRow => Boolean(row));
    const blocked = [];
    for (const row of ordered) {
      this.assertView(actor, row.companyId);
      if (row.status === 'VOID') blocked.push(`${row.employeeNameSnapshot} (${row.code}): anulada`);
      else if (this.needsReview(row)) blocked.push(`${row.employeeNameSnapshot} (${row.code}): requiere revisión`);
      const totals = this.recomputeTotals(row);
      if (totals.earnings !== row.totalEarnings.toFixed(2) || totals.deductions !== row.totalDeductions.toFixed(2) || totals.net !== row.netAmount.toFixed(2)) {
        blocked.push(`${row.employeeNameSnapshot} (${row.code}): los totales no coinciden con los conceptos`);
      }
    }
    if (blocked.length > 0) {
      throw new AppError('EXPORT_BLOCKED', `No se pueden exportar estas liquidaciones: ${blocked.join('; ')}.`, 409);
    }
    return ordered;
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
type EmployeePay = Prisma.EmployeeGetPayload<{
  include: {
    company: { select: { legalName: true } };
    area: { select: { name: true } };
    workSchedules: { include: { days: { include: { shifts: true } } } };
  };
}>;

function fullName(row: { firstName: string; paternalSurname: string; maternalSurname: string }) {
  return [row.firstName, row.paternalSurname, row.maternalSurname].filter((part) => part.trim()).join(' ');
}

function scheduleText(start: Date | null, end: Date | null) {
  if (!start || !end) return null;
  const clock = (value: Date) => `${value.getUTCHours().toString().padStart(2, '0')}:${value.getUTCMinutes().toString().padStart(2, '0')}`;
  return `${clock(start)}–${clock(end)}`;
}

function shiftHours(start: string, end: string) {
  const [startHour = 0, startMinute = 0] = start.split(':').map(Number);
  const [endHour = 0, endMinute = 0] = end.split(':').map(Number);
  let minutes = (endHour * 60 + endMinute) - (startHour * 60 + startMinute);
  if (minutes <= 0) minutes += 24 * 60;
  return minutes / 60;
}

function scheduleSummary(days: Array<{ weekday: number; isWorkingDay: boolean; shifts: Array<{ startTime: string; endTime: string }> }>) {
  const working = days.filter((day) => day.isWorkingDay && day.shifts.length > 0);
  if (working.length === 0) return null;
  return working
    .map((day) => {
      const label = WEEKDAYS.find((item) => item.weekday === day.weekday)?.label ?? `Día ${day.weekday}`;
      return `${label} ${day.shifts.map((shift) => `${shift.startTime}–${shift.endTime}`).join(' / ')}`;
    })
    .join(' · ');
}

function sheetName(employeeName: string, code: string) {
  const base = `${employeeName} ${code}`.replace(/[\\/*?:[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  return (base || code).slice(0, 31);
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
  const text = value.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    throw new AppError('INVALID_AMOUNT', `${label} debe ser un número válido con hasta dos decimales.`, 400);
  }
  return round2(Number(text));
}

function optionalNumber(value: string | undefined) {
  if (!value?.trim()) return null;
  const text = value.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    throw new AppError('INVALID_AMOUNT', 'La cantidad debe ser un número válido.', 400);
  }
  return round2(Number(text));
}

function nextNumber(current: string, year: number) {
  const match = /^(\d+)-(\d{4})$/.exec(current);
  const next = match ? Number(match[1]) + 1 : 1;
  return `${String(next).padStart(2, '0')}-${year}`;
}
