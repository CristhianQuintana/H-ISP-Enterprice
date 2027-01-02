import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../config/app-config.service';
import { hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import { assertMobileAppIfNeeded } from '../identity/domain/mobile-app-authorization';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { detectImage } from './employee-photo';
import { resolveSalary, resolveSchedule } from './employee-schedule';
import { scheduleError, type DayInput } from './week-schedule';
import { lookupFactiliza, type NormalizedLookup } from './factiliza-client';
import { allocateMarkerColor } from './marker-color';

const PHOTO_LIMIT = 5 * 1024 * 1024;

export interface EmployeeInput {
  companyId: string;
  userId?: string | null;
  documentType: 'DNI' | 'CE';
  documentNumber: string;
  firstName: string;
  paternalSurname: string;
  maternalSurname: string;
  birthDate?: string | null;
  sex?: string | null;
  personalEmail?: string | null;
  corporateEmail?: string | null;
  personalPhone?: string | null;
  corporatePhone?: string | null;
  address?: string | null;
  addressSecondary?: string | null;
  locationDepartment?: string | null;
  locationProvince?: string | null;
  locationDistrict?: string | null;
  taxId?: string | null;
  jobTitle: string;
  department?: string | null;
  areaId?: string | null;
  employmentStartDate?: string | null;
  employmentType?: string | null;
  temporaryStartDate?: string | null;
  temporaryEndDate?: string | null;
  workModality?: string | null;
  workStartTime?: string | null;
  workEndTime?: string | null;
  nightShift?: boolean;
  salaryAmount?: string | null;
  salaryCurrency?: string | null;
  employmentStatus: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'TERMINATED';
  notes?: string | null;
  schedule?: { days: DayInput[] } | null;
  sensitive?: {
    insurance?: { coverageType: string; providerName?: string | null; policyNumber?: string | null } | null;
    emergencyContacts?: Array<{
      slot: 1 | 2;
      firstName: string;
      paternalSurname: string;
      maternalSurname?: string | null;
      relationship: string;
      phone: string;
      address?: string | null;
    }>;
    bankAccount?: {
      bankName: string;
      otherBankName?: string | null;
      accountType: string;
      accountNumber: string;
      currency: string;
      cci?: string | null;
    } | null;
  };
}

const employeeInclude = {
  company: { select: { legalName: true } },
  area: { select: { id: true, name: true, coverImagePath: true, coverImageUpdatedAt: true } },
  workSchedules: {
    where: { status: 'ACTIVE' },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    include: { days: { include: { shifts: { orderBy: { shiftNumber: 'asc' as const } } } } },
  },
  files: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' as const },
    select: { id: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true },
  },
  insuranceProfile: true,
  emergencyContacts: { orderBy: { slot: 'asc' as const } },
  bankAccount: true,
};

@Injectable()
export class EmployeeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async list(actor: ActorContext, query: { companyId?: string; q?: string; status?: string; areaId?: string; page?: string; pageSize?: string } = {}) {
    const companyId = query.companyId || undefined;
    this.assertView(actor, companyId ?? actor.activeCompanyId);
    if (companyId ?? actor.activeCompanyId) {
      await assertMobileAppIfNeeded(this.prisma, actor, (companyId ?? actor.activeCompanyId)!, ['staff.view', 'employees.manage']);
    }
    const scope = companyId ? { companyId } : this.companyScope(actor);
    const base = { deletedAt: null, ...scope };
    if (query.page === undefined || query.page === '') {
      const rows = await this.prisma.employee.findMany({
        where: base,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        take: 200,
        include: employeeInclude,
      });
      return rows.map((row) => this.present(row, actor));
    }
    const summary = await this.directorySummary({ deletedAt: null, ...this.companyScope(actor) });
    const searchWhere = { ...base, ...this.directorySearch(query.q) };
    const chipsWhere = { ...searchWhere, ...(query.areaId ? { areaId: query.areaId === 'none' ? null : query.areaId } : {}) };
    const chips = await this.statusCounts(chipsWhere);
    const status = ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'TERMINATED'].includes(query.status ?? '') ? query.status : undefined;
    const where = { ...chipsWhere, ...(status ? { employmentStatus: status } : {}) };
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));
    const page = Math.max(1, Number(query.page) || 1);
    const [total, rows, areaRows, areaGroups] = await Promise.all([
      this.prisma.employee.count({ where }),
      this.prisma.employee.findMany({
        where,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: employeeInclude,
      }),
      this.prisma.companyArea.findMany({
        where: { isActive: true, ...this.areaScope(actor, companyId, true) },
        orderBy: { name: 'asc' },
        take: 200,
        select: { id: true, name: true, companies: { select: { companyId: true }, orderBy: { createdAt: 'asc' } } },
      }),
      this.prisma.employee.groupBy({
        by: ['areaId', 'companyId', 'employmentStatus'],
        where: { ...searchWhere, ...(status ? { employmentStatus: status } : {}) },
        _count: { _all: true },
      }),
    ]);
    const visibleAreaCompanies = (links: { companyId: string }[]) =>
      links.map((link) => link.companyId).filter((id) =>
        companyId ? id === companyId : isGeneralAdministrator(actor) || actor.memberships.some((membership) => membership.companyId === id),
      );
    const projectArea = (area: { id: string; name: string; companies: { companyId: string }[] }) => {
      const linked = visibleAreaCompanies(area.companies);
      return { id: area.id, name: area.name, companyId: linked[0] ?? companyId ?? '' };
    };
    const areas = areaRows.map(projectArea);
    const knownAreas = new Set(areas.map((area) => area.id));
    const historicalIds = [...new Set(areaGroups.flatMap((group) => group.areaId && !knownAreas.has(group.areaId) ? [group.areaId] : []))];
    const historicalAreas = historicalIds.length
      ? (await this.prisma.companyArea.findMany({
          where: { id: { in: historicalIds } },
          select: { id: true, name: true, companies: { select: { companyId: true }, orderBy: { createdAt: 'asc' } } },
        })).map(projectArea)
      : [];
    const summaryAreas = [...areas, ...historicalAreas].flatMap((area) => {
      const source = areaRows.find((row) => row.id === area.id);
      const linked = source ? visibleAreaCompanies(source.companies) : [];
      const assigned = areaGroups.flatMap((group) => group.areaId === area.id ? [group.companyId] : []);
      const companyIds = [...new Set([...linked, ...assigned])];
      if (!companyIds.length) return [{ areaId: area.id as string | null, name: area.name, companyId: area.companyId as string | null }];
      return companyIds.map((id) => ({ areaId: area.id as string | null, name: area.name, companyId: id as string | null }));
    });
    const areaSummary = [
      ...summaryAreas,
      { areaId: null, name: 'Sin área', companyId: null },
    ]
      .filter((area) => !query.areaId || (query.areaId === 'none' ? area.areaId === null : area.areaId === query.areaId))
      .map((area) => {
        const groups = areaGroups.filter((group) => group.areaId === area.areaId && (area.areaId === null || !area.companyId || group.companyId === area.companyId));
        return {
          ...area,
          total: groups.reduce((sum, group) => sum + group._count._all, 0),
          active: groups.filter((group) => group.employmentStatus === 'ACTIVE').reduce((sum, group) => sum + group._count._all, 0),
        };
      });
    return { items: rows.map((row) => this.present(row, actor)), total, page, pageSize, summary, chips, areas, areaSummary };
  }

  async bulkStatus(actor: ActorContext, ids: string[], employmentStatus: 'ACTIVE' | 'INACTIVE', meta: RequestMeta) {
    const updated: string[] = [];
    const failed: Array<{ id: string; message: string }> = [];
    for (const id of ids) {
      try {
        const current = await this.requireRow(actor, id, 'manage');
        await this.prisma.employee.update({
          where: { id: current.id },
          data: { employmentStatus, updatedByUserId: actor.userId },
        });
        await this.audit(meta, actor, 'employee.status_changed', current.id, current.companyId, { employmentStatus });
        updated.push(id);
      } catch (error) {
        failed.push({ id, message: error instanceof AppError ? error.message : 'No se pudo actualizar el registro.' });
      }
    }
    return { updated, failed };
  }

  async get(actor: ActorContext, id: string) {
    const row = await this.requireRow(actor, id, 'view');
    return this.present(row, actor);
  }

  async create(actor: ActorContext, input: EmployeeInput, meta: RequestMeta) {
    this.assertManage(actor, input.companyId);
    await this.assertUserLink(actor, input.userId ?? null, input.companyId);
    await this.assertArea(input.companyId, input.areaId);
    this.assertPerson(input);
    const data = this.toData(input, actor.userId, true, this.canManagePay(actor, input.companyId));
    const usedColors = await this.prisma.employee.findMany({
      where: { companyId: input.companyId, deletedAt: null },
      select: { markerColor: true },
    });
    const markerColor = allocateMarkerColor(
      usedColors.map((row) => row.markerColor),
      `${input.companyId}:${input.documentType}:${input.documentNumber}`,
    );
    try {
      const created = await this.prisma.employee.create({ data: { ...data, markerColor } });
      if (input.schedule) await this.replaceSchedule(actor, created.id, created.companyId, input.schedule.days, meta);
      await this.saveSensitiveDetails(actor, created.id, created.companyId, input.sensitive, meta);
      const row = await this.requireRow(actor, created.id, 'manage');
      await this.audit(meta, actor, 'employee.created', row.id, row.companyId, { documentType: row.documentType, employmentStatus: row.employmentStatus });
      return this.present(row, actor);
    } catch (error) {
      this.rethrowUnique(error);
    }
  }

  async update(actor: ActorContext, id: string, input: EmployeeInput, meta: RequestMeta) {
    const current = await this.requireRow(actor, id, 'manage');
    this.assertManage(actor, input.companyId);
    if (input.userId !== undefined) {
      await this.assertUserLink(actor, input.userId ?? null, input.companyId, id);
    }
    const unchangedArea = Boolean(input.areaId && input.areaId === current.areaId && input.companyId === current.companyId);
    if (!unchangedArea) await this.assertArea(input.companyId, input.areaId);
    this.assertPerson(input);
    try {
      const preservedArea = input.areaId === undefined && current.companyId === input.companyId ? current.areaId : null;
      await this.prisma.employee.update({
        where: { id: current.id },
        data: {
          ...this.toData(input, actor.userId, false, this.canManagePay(actor, input.companyId)),
          areaId: input.areaId === undefined ? preservedArea : input.areaId || null,
          ...(input.department === undefined ? { department: current.department } : {}),
          updatedByUserId: actor.userId,
        },
      });
      if (input.schedule) await this.replaceSchedule(actor, current.id, input.companyId, input.schedule.days, meta);
      await this.saveSensitiveDetails(actor, current.id, current.companyId, input.sensitive, meta);
      const row = await this.requireRow(actor, current.id, 'manage');
      await this.audit(meta, actor, 'employee.updated', row.id, row.companyId, { employmentStatus: row.employmentStatus });
      await this.auditSalary(actor, meta, current, row);
      return this.present(row, actor);
    } catch (error) {
      this.rethrowUnique(error);
    }
  }

  async deactivate(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.requireRow(actor, id, 'manage');
    const row = await this.prisma.employee.update({
      where: { id: current.id },
      data: { deletedAt: new Date(), updatedByUserId: actor.userId },
      include: { company: { select: { legalName: true } } },
    });
    await this.audit(meta, actor, 'employee.deactivated', row.id, row.companyId, { deleted: true });
    return { status: 'deactivated' as const };
  }

  async lookupDni(actor: ActorContext, documentNumber: string, meta: RequestMeta): Promise<NormalizedLookup> {
    if (!isGeneralAdministrator(actor)) {
      this.assertManage(actor, actor.activeCompanyId);
    }
    if (!/^\d{8}$/.test(documentNumber)) {
      throw new AppError('INVALID_DOCUMENT', 'El DNI debe tener 8 dígitos.', 400);
    }
    const result = await this.lookup('dni', documentNumber);
    await this.audit(meta, actor, 'employee.lookup', null, actor.activeCompanyId, { source: 'dni', document: mask(documentNumber) });
    return result;
  }

  async lookupRuc(actor: ActorContext, taxId: string, meta: RequestMeta): Promise<NormalizedLookup> {
    if (!isGeneralAdministrator(actor)) {
      this.assertManage(actor, actor.activeCompanyId);
    }
    if (!/^\d{11}$/.test(taxId)) {
      throw new AppError('INVALID_DOCUMENT', 'El RUC debe tener 11 dígitos.', 400);
    }
    const result = await this.lookup('ruc', taxId);
    await this.audit(meta, actor, 'employee.lookup', null, actor.activeCompanyId, { source: 'ruc', document: mask(taxId) });
    return result;
  }

  async savePhoto(actor: ActorContext, id: string, file: { buffer: Buffer; mimeType: string; originalName: string }, meta: RequestMeta) {
    const current = await this.requireRow(actor, id, 'manage');
    const mime = detectImage(file.buffer);
    if (!mime || mime !== file.mimeType) {
      throw new AppError('INVALID_PHOTO', 'La fotografía debe ser JPEG, PNG o WebP de hasta 5 MB.', 400);
    }
    if (file.buffer.length > PHOTO_LIMIT) {
      throw new AppError('INVALID_PHOTO', 'La fotografía debe ser JPEG, PNG o WebP de hasta 5 MB.', 400);
    }
    const extension = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const relative = path.posix.join('employees', current.companyId, current.id, 'profile', `${randomUUID()}.${extension}`);
    const absolute = this.absolute(relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    try {
      await this.prisma.employee.update({
        where: { id: current.id },
        data: {
          photoPath: relative,
          photoFileName: safeName(file.originalName),
          photoMimeType: mime,
          photoSizeBytes: file.buffer.length,
          photoUpdatedAt: new Date(),
          updatedByUserId: actor.userId,
        },
      });
    } catch (error) {
      await rm(absolute, { force: true });
      throw error;
    }
    if (current.photoPath) {
      await rm(this.absolute(current.photoPath), { force: true });
    }
    await this.audit(meta, actor, 'employee.photo.updated', current.id, current.companyId, { photoUpdated: true });
    return this.get(actor, current.id);
  }

  async removePhoto(actor: ActorContext, id: string, meta: RequestMeta) {
    const current = await this.requireRow(actor, id, 'manage');
    if (current.photoPath) {
      await rm(this.absolute(current.photoPath), { force: true });
    }
    await this.prisma.employee.update({
      where: { id: current.id },
      data: {
        photoPath: null,
        photoFileName: null,
        photoMimeType: null,
        photoSizeBytes: null,
        photoUpdatedAt: new Date(),
        updatedByUserId: actor.userId,
      },
    });
    await this.audit(meta, actor, 'employee.photo.removed', current.id, current.companyId, { photoRemoved: true });
    return { status: 'removed' as const };
  }

  async readPhoto(actor: ActorContext, id: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const current = await this.requireRow(actor, id, 'view');
    if (!current.photoPath || !current.photoMimeType) {
      throw new AppError('NOT_FOUND', 'Este registro no tiene fotografía.', 404);
    }
    const buffer = await readFile(this.absolute(current.photoPath));
    return { buffer, mimeType: current.photoMimeType };
  }

  async listFiles(actor: ActorContext, id: string) {
    const current = await this.requireRow(actor, id, 'view');
    return current.files.map((file) => ({
      id: file.id,
      originalName: file.originalName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      createdAt: file.createdAt,
    }));
  }

  async addFile(
    actor: ActorContext,
    id: string,
    file: { buffer: Buffer; mimeType: string; originalName: string },
    meta: RequestMeta,
  ) {
    const current = await this.requireRow(actor, id, 'manage');
    if (current.files.length >= 5) {
      throw new AppError('FILE_LIMIT', 'Cada registro admite como máximo 5 archivos adjuntos.', 400);
    }
    const detected = detectEmployeeFile(file.originalName, file.buffer);
    if (!detected) {
      throw new AppError('INVALID_FILE', 'El archivo debe ser PDF, imagen, Word, Excel o ZIP de hasta 10 MB.', 400);
    }
    const storedName = `${randomUUID()}${detected.extension}`;
    const relative = path.posix.join('employees', current.companyId, current.id, 'files', storedName);
    const absolute = this.absolute(relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, file.buffer);
    try {
      const created = await this.prisma.employeeFile.create({
        data: {
          employeeId: current.id,
          originalName: safeName(file.originalName),
          storedName,
          mimeType: detected.mimeType,
          sizeBytes: file.buffer.length,
          storagePath: relative,
          uploadedByUserId: actor.userId,
        },
      });
      await this.audit(meta, actor, 'employee.file.added', current.id, current.companyId, { fileId: created.id, name: created.originalName });
      return this.listFiles(actor, current.id);
    } catch (error) {
      await rm(absolute, { force: true });
      throw error;
    }
  }

  async removeFile(actor: ActorContext, id: string, fileId: string, meta: RequestMeta) {
    const current = await this.requireRow(actor, id, 'manage');
    const file = await this.prisma.employeeFile.findFirst({ where: { id: fileId, employeeId: current.id, deletedAt: null } });
    if (!file) {
      throw new AppError('NOT_FOUND', 'El archivo adjunto no existe.', 404);
    }
    await this.prisma.employeeFile.update({ where: { id: file.id }, data: { deletedAt: new Date() } });
    await rm(this.absolute(file.storagePath), { force: true });
    await this.audit(meta, actor, 'employee.file.removed', current.id, current.companyId, { fileId: file.id, name: file.originalName });
    return { status: 'removed' as const };
  }

  async readFile(actor: ActorContext, id: string, fileId: string) {
    const current = await this.requireRow(actor, id, 'view');
    const file = await this.prisma.employeeFile.findFirst({ where: { id: fileId, employeeId: current.id, deletedAt: null } });
    if (!file) {
      throw new AppError('NOT_FOUND', 'El archivo adjunto no existe.', 404);
    }
    return { buffer: await readFile(this.absolute(file.storagePath)), mimeType: file.mimeType, originalName: file.originalName };
  }

  private async lookup(kind: 'dni' | 'ruc', number: string): Promise<NormalizedLookup> {
    const factiliza = this.config.values.factiliza;
    return lookupFactiliza(factiliza.baseUrl, factiliza.token, factiliza.timeoutMs, kind, number);
  }

  private toData(input: EmployeeInput, actorUserId: string, creating: boolean, canPay: boolean): Prisma.EmployeeUncheckedCreateInput {
    const paternal = input.paternalSurname.trim();
    const maternal = input.maternalSurname.trim();
    const lastName = [paternal, maternal].filter((part) => part.length > 0).join(' ');
    if (!lastName) {
      throw new AppError('INVALID_EMPLOYEE', 'Indique al menos un apellido.', 400);
    }
    const documentNumber = input.documentNumber.trim().toUpperCase();
    if (input.documentType === 'DNI' && !/^\d{8}$/.test(documentNumber)) {
      throw new AppError('INVALID_DOCUMENT', 'El DNI debe tener 8 dígitos.', 400);
    }
    if (input.documentType === 'CE' && !/^[A-Z0-9]{9,12}$/.test(documentNumber)) {
      throw new AppError('INVALID_DOCUMENT', 'El carné de extranjería debe tener entre 9 y 12 caracteres.', 400);
    }
    return {
      companyId: input.companyId,
      ...(creating || input.userId !== undefined ? { userId: input.userId || null } : {}),
      documentType: input.documentType,
      documentNumber,
      firstName: input.firstName.trim(),
      paternalSurname: paternal,
      maternalSurname: maternal,
      lastName,
      birthDate: input.birthDate ? new Date(`${input.birthDate}T00:00:00.000Z`) : null,
      sex: empty(input.sex),
      personalEmail: empty(input.personalEmail)?.toLowerCase() ?? null,
      corporateEmail: empty(input.corporateEmail)?.toLowerCase() ?? null,
      personalPhone: empty(input.personalPhone),
      corporatePhone: empty(input.corporatePhone),
      address: empty(input.address),
      addressSecondary: empty(input.addressSecondary),
      locationDepartment: empty(input.locationDepartment),
      locationProvince: empty(input.locationProvince),
      locationDistrict: empty(input.locationDistrict),
      ...(input.taxId === undefined ? {} : { taxId: empty(input.taxId) }),
      jobTitle: input.jobTitle.trim(),
      department: empty(input.department),
      areaId: input.areaId || null,
      employmentStartDate: input.employmentStartDate ? new Date(`${input.employmentStartDate}T00:00:00.000Z`) : null,
      employmentType: empty(input.employmentType),
      ...temporaryContractDates(input),
      workModality: empty(input.workModality),
      ...resolveSchedule(input.workStartTime, input.workEndTime, input.nightShift === true),
      ...(canPay ? resolveSalary(input.salaryAmount, input.salaryCurrency) : {}),
      employmentStatus: input.employmentStatus,
      notes: empty(input.notes),
      ...(creating ? { createdByUserId: actorUserId } : {}),
      updatedByUserId: actorUserId,
    };
  }

  private present(row: EmployeeRow, actor: ActorContext) {
    const visible = this.canSeePay(actor, row.companyId);
    const sensitiveVisible = this.canSeeSensitive(actor, row.companyId);
    const active = row.workSchedules[0];
    return {
      id: row.id,
      companyId: row.companyId,
      companyName: row.company.legalName,
      userId: row.userId,
      documentType: row.documentType,
      documentNumber: row.documentNumber,
      firstName: row.firstName,
      paternalSurname: row.paternalSurname,
      maternalSurname: row.maternalSurname,
      lastName: row.lastName,
      birthDate: row.birthDate ? row.birthDate.toISOString().slice(0, 10) : null,
      sex: row.sex,
      personalEmail: row.personalEmail,
      corporateEmail: row.corporateEmail,
      personalPhone: row.personalPhone,
      corporatePhone: row.corporatePhone,
      address: row.address,
      addressSecondary: row.addressSecondary,
      locationDepartment: row.locationDepartment,
      locationProvince: row.locationProvince,
      locationDistrict: row.locationDistrict,
      taxId: row.taxId,
      jobTitle: row.jobTitle,
      department: row.department,
      areaId: row.areaId,
      areaName: row.area?.name ?? null,
      hasAreaCover: Boolean(row.area?.coverImagePath),
      areaCoverUpdatedAt: row.area?.coverImageUpdatedAt?.toISOString() ?? null,
      employmentStartDate: row.employmentStartDate ? row.employmentStartDate.toISOString().slice(0, 10) : null,
      employmentType: row.employmentType,
      temporaryStartDate: row.temporaryStartDate ? row.temporaryStartDate.toISOString().slice(0, 10) : null,
      temporaryEndDate: row.temporaryEndDate ? row.temporaryEndDate.toISOString().slice(0, 10) : null,
      workModality: row.workModality,
      workStartTime: clock(row.workStartTime),
      workEndTime: clock(row.workEndTime),
      nightShift: row.nightShift,
      salaryAmount: visible && row.salaryAmount ? row.salaryAmount.toFixed(2) : null,
      salaryCurrency: visible ? row.salaryCurrency : null,
      schedule: active
        ? {
            days: active.days.map((day) => ({
              weekday: day.weekday,
              working: day.isWorkingDay,
              lunchStart: day.lunchStart,
              lunchEnd: day.lunchEnd,
              shifts: day.shifts.map((shift) => ({ shiftNumber: shift.shiftNumber, start: shift.startTime, end: shift.endTime })),
            })),
          }
        : null,
      employmentStatus: row.employmentStatus,
      notes: row.notes,
      hasPhoto: row.photoPath !== null,
      files: row.files.map((file) => ({
        id: file.id,
        originalName: file.originalName,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        createdAt: file.createdAt,
      })),
      ...(sensitiveVisible ? {
        sensitive: {
          insurance: row.insuranceProfile ? {
            coverageType: row.insuranceProfile.coverageType,
            providerName: row.insuranceProfile.providerName,
            policyNumber: row.insuranceProfile.policyNumber,
          } : null,
          emergencyContacts: row.emergencyContacts.map((contact) => ({
            slot: contact.slot,
            firstName: contact.firstName,
            paternalSurname: contact.paternalSurname,
            maternalSurname: contact.maternalSurname,
            relationship: contact.relationship,
            phone: contact.phone,
            address: contact.address,
          })),
          bankAccount: row.bankAccount ? {
            bankName: row.bankAccount.bankName,
            otherBankName: row.bankAccount.otherBankName,
            accountType: row.bankAccount.accountType,
            accountNumber: row.bankAccount.accountNumber,
            currency: row.bankAccount.currency,
            cci: row.bankAccount.cci,
          } : null,
        },
      } : {}),
      createdAt: row.createdAt,
    };
  }

  private directorySearch(value?: string): Prisma.EmployeeWhereInput {
    const text = value?.trim();
    if (!text) return {};
    return {
      OR: [
        { firstName: { contains: text, mode: 'insensitive' } },
        { paternalSurname: { contains: text, mode: 'insensitive' } },
        { maternalSurname: { contains: text, mode: 'insensitive' } },
        { lastName: { contains: text, mode: 'insensitive' } },
        { documentNumber: { contains: text, mode: 'insensitive' } },
        { corporateEmail: { contains: text, mode: 'insensitive' } },
        { personalEmail: { contains: text, mode: 'insensitive' } },
        { jobTitle: { contains: text, mode: 'insensitive' } },
        { company: { legalName: { contains: text, mode: 'insensitive' } } },
        { area: { name: { contains: text, mode: 'insensitive' } } },
      ],
    };
  }

  private async statusCounts(where: Prisma.EmployeeWhereInput) {
    const groups = await this.prisma.employee.groupBy({
      by: ['employmentStatus'],
      where,
      _count: { _all: true },
    });
    const countOf = (status: string) => groups.find((group) => group.employmentStatus === status)?._count._all ?? 0;
    const active = countOf('ACTIVE');
    const inactive = countOf('INACTIVE');
    const suspended = countOf('SUSPENDED');
    const terminated = countOf('TERMINATED');
    return { all: active + inactive + suspended + terminated, active, inactive, suspended, terminated };
  }

  private async directorySummary(where: Prisma.EmployeeWhereInput) {
    const [counts, companies] = await Promise.all([
      this.statusCounts(where),
      this.prisma.employee.findMany({ where, distinct: ['companyId'], select: { companyId: true } }),
    ]);
    return {
      registered: counts.all,
      active: counts.active,
      inactive: counts.inactive,
      companies: companies.length,
    };
  }

  async listAreas(actor: ActorContext, companyId: string) {
    this.assertView(actor, companyId);
    const rows = (await this.prisma.companyArea.findMany({
      where: { companies: { some: { companyId } }, isActive: true },
      orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, name: true, code: true },
    })).map((area) => ({ ...area, companyId }));
    const seen = new Set<string>();
    return rows.filter((area) => {
      const key = area.name.trim().toLocaleLowerCase('es');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  private assertPerson(input: EmployeeInput): void {
    const lastName = [input.paternalSurname.trim(), input.maternalSurname.trim()].filter((part) => part.length > 0).join(' ');
    if (!lastName) throw new AppError('INVALID_EMPLOYEE', 'Indique al menos un apellido.', 400);
    const documentNumber = input.documentNumber.trim().toUpperCase();
    if (input.documentType === 'DNI' && !/^\d{8}$/.test(documentNumber)) {
      throw new AppError('INVALID_DOCUMENT', 'El DNI debe tener 8 dígitos.', 400);
    }
    if (input.documentType === 'CE' && !/^[A-Z0-9]{9,12}$/.test(documentNumber)) {
      throw new AppError('INVALID_DOCUMENT', 'El carné de extranjería debe tener entre 9 y 12 caracteres.', 400);
    }
    temporaryContractDates(input);
  }

  private canSeePay(actor: ActorContext, companyId: string): boolean {
    return isGeneralAdministrator(actor) || hasPermission(actor, 'employees.compensation.view', companyId) || this.canManagePay(actor, companyId);
  }

  private canManagePay(actor: ActorContext, companyId: string): boolean {
    return hasPermission(actor, 'employees.compensation.manage', companyId);
  }

  private canSeeSensitive(actor: ActorContext, companyId: string): boolean {
    return isGeneralAdministrator(actor) || hasPermission(actor, 'employees.sensitive.view', companyId);
  }

  private canManageSensitive(actor: ActorContext, companyId: string): boolean {
    return isGeneralAdministrator(actor) || hasPermission(actor, 'employees.sensitive.manage', companyId);
  }

  private async assertArea(companyId: string, areaId?: string | null): Promise<void> {
    if (!areaId) return;
    const area = await this.prisma.companyArea.findFirst({
      where: { id: areaId, companies: { some: { companyId } }, isActive: true },
    });
    if (!area) throw new AppError('INVALID_AREA', 'El área no pertenece a la empresa seleccionada o está inactiva.', 400);
  }

  private async replaceSchedule(actor: ActorContext, employeeId: string, companyId: string, days: DayInput[], meta: RequestMeta): Promise<void> {
    const message = scheduleError(days);
    if (message) throw new AppError('INVALID_SCHEDULE', message, 400);
    const previous = await this.prisma.employeeWorkSchedule.findFirst({
      where: { employeeId, status: 'ACTIVE' },
      include: { days: true },
      orderBy: { createdAt: 'desc' },
    });
    await this.prisma.$transaction(async (tx) => {
      await tx.employeeWorkSchedule.updateMany({ where: { employeeId, status: 'ACTIVE' }, data: { status: 'REPLACED' } });
      await tx.employeeWorkSchedule.create({
        data: {
          employeeId,
          days: {
            create: days.map((day) => ({
              weekday: day.weekday,
              isWorkingDay: day.working,
              lunchStart: day.lunchStart ?? null,
              lunchEnd: day.lunchEnd ?? null,
              shifts: { create: day.shifts.map((shift) => ({ shiftNumber: shift.shiftNumber, startTime: shift.start, endTime: shift.end })) },
            })),
          },
        },
      });
    });
    await this.audit(meta, actor, 'employee.schedule.updated', employeeId, companyId, {
      previousDays: previous?.days.length ?? 0,
      nextDays: days.filter((day) => day.working).length,
    });
  }

  private async saveSensitiveDetails(
    actor: ActorContext,
    employeeId: string,
    companyId: string,
    sensitive: EmployeeInput['sensitive'] | null,
    meta: RequestMeta,
  ): Promise<void> {
    if (sensitive === undefined) return;
    if (sensitive === null) {
      throw new AppError('INVALID_EMPLOYEE_PRIVATE_DATA', 'Los datos privados de personal no tienen un formato válido.', 400);
    }
    if (!this.canManageSensitive(actor, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para modificar datos privados de personal.', 403);
    }

    const changed: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      if (sensitive.insurance !== undefined) {
        const insurance = sensitive.insurance;
        if (insurance === null) {
          await tx.employeeInsuranceProfile.deleteMany({ where: { employeeId } });
        } else {
          this.validateInsurance(insurance);
          await tx.employeeInsuranceProfile.upsert({
            where: { employeeId },
            create: { employeeId, ...insurance, providerName: empty(insurance.providerName), policyNumber: empty(insurance.policyNumber) },
            update: { ...insurance, providerName: empty(insurance.providerName), policyNumber: empty(insurance.policyNumber) },
          });
        }
        changed.push('insurance');
      }

      if (sensitive.emergencyContacts !== undefined) {
        const contacts = sensitive.emergencyContacts;
        if (contacts.length !== 0 && contacts.length !== 2) {
          throw new AppError('INVALID_EMERGENCY_CONTACTS', 'Registre ambos contactos de emergencia o deje los dos vacíos.', 400);
        }
        if (contacts.length === 2) {
          const slots = new Set(contacts.map((contact) => contact.slot));
          if (slots.size !== 2 || !slots.has(1) || !slots.has(2)) {
            throw new AppError('INVALID_EMERGENCY_CONTACTS', 'Identifique los contactos como Contacto 1 y Contacto 2.', 400);
          }
          for (const contact of contacts) {
            const digits = contact.phone.replace(/\D/g, '');
            if (digits.length < 7 || digits.length > 15) {
              throw new AppError('INVALID_EMERGENCY_CONTACTS', `El teléfono del Contacto ${contact.slot} no tiene un formato válido.`, 400);
            }
          }
        }
        await tx.employeeEmergencyContact.deleteMany({ where: { employeeId } });
        if (contacts.length) {
          await tx.employeeEmergencyContact.createMany({
            data: contacts.map((contact) => ({
              employeeId,
              ...contact,
              maternalSurname: empty(contact.maternalSurname),
              address: empty(contact.address),
            })),
          });
        }
        changed.push('emergencyContacts');
      }

      if (sensitive.bankAccount !== undefined) {
        const bankAccount = sensitive.bankAccount;
        if (bankAccount === null) {
          await tx.employeeBankAccount.deleteMany({ where: { employeeId } });
        } else {
          if ((bankAccount.bankName === 'OTHER') !== Boolean(empty(bankAccount.otherBankName))) {
            throw new AppError('INVALID_BANK_ACCOUNT', 'Especifique la entidad bancaria solo cuando seleccione «Otra entidad».', 400);
          }
          if (!/^\d{1,40}$/.test(bankAccount.accountNumber)) {
            throw new AppError('INVALID_BANK_ACCOUNT', 'El número de cuenta debe contener entre 1 y 40 dígitos.', 400);
          }
          if (bankAccount.cci && !/^\d{20}$/.test(bankAccount.cci)) {
            throw new AppError('INVALID_BANK_ACCOUNT', 'El CCI debe contener 20 dígitos.', 400);
          }
          await tx.employeeBankAccount.upsert({
            where: { employeeId },
            create: { employeeId, ...bankAccount, otherBankName: empty(bankAccount.otherBankName), cci: empty(bankAccount.cci) },
            update: { ...bankAccount, otherBankName: empty(bankAccount.otherBankName), cci: empty(bankAccount.cci) },
          });
        }
        changed.push('bankAccount');
      }
    });

    if (changed.length) {
      await this.audit(meta, actor, 'employee.sensitive.updated', employeeId, companyId, { fields: changed });
    }
  }

  private validateInsurance(insurance: NonNullable<NonNullable<EmployeeInput['sensitive']>['insurance']>): void {
    if (insurance.coverageType === 'OTHER' && !empty(insurance.providerName)) {
      throw new AppError('INVALID_INSURANCE', 'Especifique la entidad aseguradora seleccionada como «Otro».', 400);
    }
    if (insurance.coverageType === 'NONE' && (empty(insurance.providerName) !== null || empty(insurance.policyNumber) !== null)) {
      throw new AppError('INVALID_INSURANCE', '«No cuenta con seguro» no admite entidad ni póliza.', 400);
    }
  }

  private async auditSalary(actor: ActorContext, meta: RequestMeta, previous: EmployeeRow, next: EmployeeRow): Promise<void> {
    if (!this.canManagePay(actor, next.companyId)) return;
    const before = previous.salaryAmount?.toFixed(2) ?? null;
    const after = next.salaryAmount?.toFixed(2) ?? null;
    if (before === after && previous.salaryCurrency === next.salaryCurrency) return;
    await this.audit(meta, actor, 'employee.compensation.updated', next.id, next.companyId, {
      previousAmount: before,
      previousCurrency: previous.salaryCurrency,
      amount: after,
      currency: next.salaryCurrency,
    });
  }

  private async requireRow(actor: ActorContext, id: string, mode: 'view' | 'manage') {
    const row = await this.prisma.employee.findUnique({
      where: { id },
      include: employeeInclude,
    });
    if (!row || row.deletedAt) {
      throw new AppError('NOT_FOUND', 'El registro de personal no existe.', 404);
    }
    if (mode === 'manage') {
      this.assertManage(actor, row.companyId);
    } else {
      this.assertView(actor, row.companyId);
    }
    return row;
  }

  private companyScope(actor: ActorContext): Prisma.EmployeeWhereInput {
    if (isGeneralAdministrator(actor)) {
      return {};
    }
    return { companyId: { in: actor.memberships.map((item) => item.companyId) } };
  }

  private assertView(actor: ActorContext, companyId: string | null): void {
    if (isGeneralAdministrator(actor)) {
      return;
    }
    if (!companyId || (
      !hasPermission(actor, 'staff.view', companyId)
      && !hasPermission(actor, 'employees.manage', companyId)
      && !hasPermission(actor, 'mobile.admin.staff.view', companyId)
      && !hasPermission(actor, 'mobile.admin.staff.manage', companyId)
    )) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para consultar personal.', 403);
    }
  }

  private areaScope(actor: ActorContext, companyId?: string, activeCompaniesOnly = false): Prisma.CompanyAreaWhereInput {
    const company = activeCompaniesOnly ? { company: { isActive: true } } : {};
    if (companyId) return { companies: { some: { companyId, ...company } } };
    if (isGeneralAdministrator(actor)) return { companies: { some: company } };
    return { companies: { some: { companyId: { in: actor.memberships.map((item) => item.companyId) }, ...company } } };
  }

  private assertManage(actor: ActorContext, companyId: string | null): void {
    if (!companyId) {
      throw new AppError('FORBIDDEN', 'Seleccione la empresa del registro.', 403);
    }
    if (isGeneralAdministrator(actor)) {
      return;
    }
    if (!hasPermission(actor, 'employees.manage', companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para administrar personal.', 403);
    }
  }

  private async assertUserLink(actor: ActorContext, userId: string | null, companyId: string, employeeId?: string): Promise<void> {
    if (!userId) {
      return;
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { memberships: { where: { companyId, isActive: true } } },
    });
    if (!user || (!isGeneralAdministrator(actor) && user.memberships.length === 0)) {
      throw new AppError('NOT_FOUND', 'La cuenta que desea vincular no pertenece a esa empresa.', 404);
    }
    const existing = await this.prisma.employee.findUnique({ where: { userId } });
    if (existing && existing.id !== employeeId) {
      throw new AppError('DUPLICATE_EMPLOYEE', 'Esa cuenta ya está vinculada a otro registro de personal.', 409);
    }
  }

  private absolute(relative: string): string {
    const root = path.resolve(this.config.values.employeeFilesDir);
    const absolute = path.resolve(root, relative);
    if (!absolute.startsWith(root)) {
      throw new AppError('INVALID_PHOTO', 'La fotografía no es válida.', 400);
    }
    return absolute;
  }

  private rethrowUnique(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError('DUPLICATE_EMPLOYEE', 'Ya existe un registro con ese documento en la empresa.', 409);
    }
    throw error;
  }

  private async audit(
    meta: RequestMeta,
    actor: ActorContext,
    action: string,
    entityId: string | null,
    companyId: string | null,
    values: Prisma.InputJsonValue,
  ): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'employee',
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

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

type EmployeeRow = Prisma.EmployeeGetPayload<{ include: typeof employeeInclude }>;

function clock(value: Date | null): string | null {
  if (!value) {
    return null;
  }
  const hours = value.getUTCHours().toString().padStart(2, '0');
  const minutes = value.getUTCMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

function empty(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

function temporaryContractDates(input: EmployeeInput): { temporaryStartDate: Date | null; temporaryEndDate: Date | null } {
  if (empty(input.employmentType) !== 'TEMPORAL') {
    return { temporaryStartDate: null, temporaryEndDate: null };
  }
  const start = empty(input.temporaryStartDate);
  const end = empty(input.temporaryEndDate);
  if (!start || !end) {
    throw new AppError('INVALID_EMPLOYEE', 'Indique la fecha de inicio y la fecha de fin de la contratación temporal.', 400);
  }
  if (end < start) {
    throw new AppError('INVALID_EMPLOYEE', 'La fecha de fin no puede ser anterior a la fecha de inicio.', 400);
  }
  return {
    temporaryStartDate: new Date(`${start}T00:00:00.000Z`),
    temporaryEndDate: new Date(`${end}T00:00:00.000Z`),
  };
}

function mask(value: string): string {
  return `${'*'.repeat(Math.max(0, value.length - 2))}${value.slice(-2)}`;
}

const EMPLOYEE_FILE_MAX_BYTES = 10 * 1024 * 1024;

function detectEmployeeFile(originalName: string, buffer: Buffer): { extension: string; mimeType: string } | null {
  if (!buffer.length || buffer.length > EMPLOYEE_FILE_MAX_BYTES) return null;
  const extension = path.extname(originalName || '').toLowerCase();
  const pdf = buffer.subarray(0, 4).toString('utf8') === '%PDF';
  const zip = buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b;
  const ole = buffer.length >= 4 && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
  const png = buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const jpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const gif = buffer.subarray(0, 3).toString('utf8') === 'GIF';
  const webp = buffer.length >= 12 && buffer.subarray(0, 4).toString('utf8') === 'RIFF' && buffer.subarray(8, 12).toString('utf8') === 'WEBP';
  if (extension === '.pdf' && pdf) return { extension, mimeType: 'application/pdf' };
  if (extension === '.png' && png) return { extension, mimeType: 'image/png' };
  if ((extension === '.jpg' || extension === '.jpeg') && jpeg) return { extension: '.jpg', mimeType: 'image/jpeg' };
  if (extension === '.gif' && gif) return { extension, mimeType: 'image/gif' };
  if (extension === '.webp' && webp) return { extension, mimeType: 'image/webp' };
  if (extension === '.docx' && zip) return { extension, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  if (extension === '.xlsx' && zip) return { extension, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  if (extension === '.doc' && ole) return { extension, mimeType: 'application/msword' };
  if (extension === '.xls' && ole) return { extension, mimeType: 'application/vnd.ms-excel' };
  if (extension === '.zip' && zip) return { extension, mimeType: 'application/zip' };
  return null;
}

function safeName(value: string): string {
  const base = path.basename(value).replace(/[^\w.\- ]+/g, '').slice(0, 120);
  return base || 'fotografia';
}
