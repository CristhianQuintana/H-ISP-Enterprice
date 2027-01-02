import { Injectable, type OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../platform/database/prisma.service';
import { parsePlatformTimezone } from '../../platform/settings/platform-preferences';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import type { RequestMeta } from '../identity/infrastructure/identity.repository';
import type { CreateWhatsAppPairingDto, UpdateWhatsAppConnectionDto } from './integrations.dto';
import { WhatsAppRuntime } from './whatsapp-runtime';
import { normalizeWhatsAppPhone } from './whatsapp-phone';

const ACTIVE_STATUSES = ['PENDING', 'CONNECTING', 'CONNECTED'] as const;

@Injectable()
export class IntegrationsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsAppRuntime,
  ) {}

  async onModuleInit() {
    const rows = await this.prisma.whatsAppSession.findMany({
      where: { deletedAt: null },
      select: { id: true },
    });
    await Promise.all(rows.map((row) => this.syncLive(row.id)));
  }

  async summary(actor: ActorContext) {
    this.assertView(actor);
    const where = this.scope(actor);
    const timezoneRow = await this.prisma.platformSetting.findUnique({ where: { settingKey: 'platform.timezone' } });
    const timezone = parsePlatformTimezone(timezoneRow?.settingValue);
    const todayKey = zonedDayKey(new Date(), timezone);
    const liveRows = await this.prisma.whatsAppSession.findMany({ where, select: { id: true } });
    await Promise.all(liveRows.map((row) => this.syncLive(row.id)));
    const [configured, active, pending, sent] = await Promise.all([
      this.prisma.whatsAppSession.count({ where }),
      this.prisma.whatsAppSession.count({ where: { ...where, status: 'CONNECTED' } }),
      this.prisma.whatsAppSession.count({ where: { ...where, status: { in: ['PENDING', 'CONNECTING'] } } }),
      this.prisma.customerReminderDispatch.findMany({
        where: {
          status: 'SENT',
          sentAt: { not: null },
          ...(isGeneralAdministrator(actor) ? {} : { companyId: { in: actor.memberships.map((item) => item.companyId) } }),
        },
        select: { sentAt: true },
      }),
    ]);
    const messagesToday = sent.filter((row) => row.sentAt && zonedDayKey(row.sentAt, timezone) === todayKey).length;
    return {
      configured,
      active,
      pending,
      messagesToday,
      messagesAvailable: true,
    };
  }

  async catalog(actor: ActorContext) {
    this.assertView(actor);
    const companies = isGeneralAdministrator(actor)
      ? await this.prisma.company.findMany({
          where: { isActive: true },
          orderBy: { legalName: 'asc' },
          select: { id: true, legalName: true, tradeName: true },
        })
      : actor.memberships.map((item) => ({
          id: item.companyId,
          legalName: item.legalName,
          tradeName: item.tradeName,
        }));
    const areas = await this.prisma.companyArea.findMany({
      where: {
        isActive: true,
        companies: { some: { companyId: { in: companies.map((item) => item.id) } } },
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        companies: { select: { companyId: true } },
      },
    });
    return {
      companies,
      areas: areas.map((area) => ({
        id: area.id,
        name: area.name,
        companyIds: area.companies.map((item) => item.companyId),
      })),
    };
  }

  async list(actor: ActorContext, query: { search?: string; status?: string; companyId?: string }) {
    this.assertView(actor);
    const where: Prisma.WhatsAppSessionWhereInput = { ...this.scope(actor) };
    if (query.companyId) {
      this.assertCompany(actor, query.companyId);
      where.companyId = query.companyId;
    }
    if (query.status && query.status !== 'ALL') {
      where.status = query.status;
    }
    if (query.search?.trim()) {
      const search = query.search.trim();
      where.OR = [
        { label: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
        { phoneE164: { contains: search.replace(/\s/g, '') } },
        { usageLabel: { contains: search, mode: 'insensitive' } },
      ];
    }
    const rows = await this.prisma.whatsAppSession.findMany({
      where,
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        area: { select: { id: true, name: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { label: 'asc' }],
    });
    return { items: await Promise.all(rows.map(async (row) => this.present(await this.syncLive(row.id) ?? row))) };
  }

  async get(actor: ActorContext, id: string) {
    this.assertView(actor);
    await this.rowOrThrow(actor, id);
    return this.present(await this.syncLive(id) ?? await this.rowOrThrow(actor, id));
  }

  async pairingStatus(actor: ActorContext, id: string) {
    this.assertView(actor);
    const row = await this.rowOrThrow(actor, id);
    const live = await this.whatsapp.refresh(id);
    if (live.status === 'CONNECTED' && row.status !== 'CONNECTED') {
      await this.prisma.whatsAppSession.update({
        where: { id },
        data: {
          status: 'CONNECTED',
          pairingState: 'CONNECTED',
          lastError: null,
          lastConnectedAt: new Date(),
          lastActivityAt: new Date(),
          pairingExpiresAt: null,
          ...(live.phoneNumber ? { phoneE164: live.phoneNumber } : {}),
        },
      });
      row.status = 'CONNECTED';
      row.pairingState = 'CONNECTED';
      row.lastError = null;
      row.lastConnectedAt = new Date();
    }
    return {
      ...(await this.present(row, live)),
      qr: live.qr,
      qrExpiresAt: live.qrExpiresAt,
      pairingState: live.pairingState ?? row.pairingState,
    };
  }

  async startPairing(actor: ActorContext, input: CreateWhatsAppPairingDto, meta: RequestMeta) {
    this.assertManage(actor, input.companyId);
    const phone = normalizeWhatsAppPhone(input.phoneNumber);
    const name = input.name.trim();
    if (name.length < 3) throw new AppError('INVALID_NAME', 'El nombre de la conexión es obligatorio.', 400);
    const company = await this.prisma.company.findFirst({ where: { id: input.companyId, isActive: true } });
    if (!company) throw new AppError('COMPANY_NOT_FOUND', 'La empresa seleccionada no está disponible.', 404);
    const area = await this.prisma.companyArea.findFirst({
      where: { id: input.areaId, isActive: true, companies: { some: { companyId: input.companyId } } },
    });
    if (!area) throw new AppError('AREA_NOT_FOUND', 'Selecciona un área responsable de la empresa.', 400);
    const duplicate = await this.prisma.whatsAppSession.findFirst({
      where: { phoneE164: phone, deletedAt: null, status: { in: [...ACTIVE_STATUSES] } },
    });
    if (duplicate) {
      throw new AppError('PHONE_IN_USE', 'Ya existe una conexión activa o pendiente para este número.', 409);
    }
    const code = await this.nextCode(company.code);
    const created = await this.prisma.whatsAppSession.create({
      data: {
        companyId: company.id,
        code,
        label: name,
        sessionName: code.toLowerCase(),
        phoneE164: phone,
        usageLabel: area.name,
        areaId: area.id,
        description: input.description?.trim() || null,
        status: 'PENDING',
        pairingState: 'INITIAL',
        createdByUserId: actor.userId,
      },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        area: { select: { id: true, name: true } },
      },
    });
    await this.audit(actor, meta, 'integrations.whatsapp.created', created.id, created.companyId, {
      code: created.code,
      phoneE164: created.phoneE164,
    });
    await this.whatsapp.startPairing(created.id);
    return this.pairingStatus(actor, created.id);
  }

  async completePairing(actor: ActorContext, id: string) {
    this.assertManageForRow(actor, await this.rowOrThrow(actor, id));
    const live = await this.whatsapp.refresh(id).catch(() => null);
    if (live?.status === 'CONNECTED') return this.pairingStatus(actor, id);
    if (live?.pairingState === 'QR_REQUIRED' || live?.qr || live?.status === 'CONNECTING' || live?.pairingState === 'RECONNECTING' || live?.pairingState === 'AUTHENTICATING') {
      return this.pairingStatus(actor, id);
    }
    try {
      await this.whatsapp.startPairing(id);
    } catch (error) {
      const recovered = await this.whatsapp.refresh(id).catch(() => null);
      if (recovered?.status === 'CONNECTED' || recovered?.qr || recovered?.status === 'CONNECTING') {
        return this.pairingStatus(actor, id);
      }
      throw error;
    }
    return this.pairingStatus(actor, id);
  }

  async cancelPairing(actor: ActorContext, id: string, meta: RequestMeta) {
    const row = await this.rowOrThrow(actor, id);
    this.assertManageForRow(actor, row);
    const live = await this.whatsapp.refresh(id).catch(() => null);
    if (row.status === 'CONNECTED' || live?.status === 'CONNECTED' || live?.pairingState === 'RECONNECTING' || live?.pairingState === 'AUTHENTICATING') {
      throw new AppError('ALREADY_CONNECTED', 'La conexión ya está autenticada.', 409);
    }
    await this.whatsapp.cancelPairing(id);
    const updated = await this.prisma.whatsAppSession.update({
      where: { id },
      data: { status: 'PENDING', pairingState: 'CANCELLED', pairingExpiresAt: null },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        area: { select: { id: true, name: true } },
      },
    });
    await this.audit(actor, meta, 'integrations.whatsapp.cancelled', id, row.companyId, { status: 'PENDING' });
    return this.present(updated);
  }

  async reconnect(actor: ActorContext, id: string, meta: RequestMeta) {
    const row = await this.rowOrThrow(actor, id);
    this.assertManageForRow(actor, row);
    const live = await this.whatsapp.reconnect(id);
    await this.audit(actor, meta, 'integrations.whatsapp.reconnected', id, row.companyId, { status: row.status });
    if (live.pairingState === 'QR_REQUIRED' || live.qr) {
      return this.pairingStatus(actor, id);
    }
    return this.get(actor, id);
  }

  async update(actor: ActorContext, id: string, input: UpdateWhatsAppConnectionDto, meta: RequestMeta) {
    const row = await this.rowOrThrow(actor, id);
    this.assertManageForRow(actor, row);
    const phone = normalizeWhatsAppPhone(input.phoneNumber);
    const name = input.name.trim();
    if (name.length < 3) throw new AppError('INVALID_NAME', 'El nombre de la conexión es obligatorio.', 400);
    if (input.companyId !== row.companyId) {
      this.assertManage(actor, input.companyId);
      const linkedRules = await this.prisma.customerReminderRule.count({ where: { whatsappSessionId: id, deletedAt: null } });
      if (linkedRules > 0) {
        throw new AppError('CONNECTION_IN_USE', 'La conexión tiene recordatorios o alertas relacionadas. No se puede cambiar de empresa.', 409);
      }
    }
    const company = await this.prisma.company.findFirst({ where: { id: input.companyId, isActive: true } });
    if (!company) throw new AppError('COMPANY_NOT_FOUND', 'La empresa seleccionada no está disponible.', 404);
    const area = await this.prisma.companyArea.findFirst({
      where: { id: input.areaId, isActive: true, companies: { some: { companyId: input.companyId } } },
    });
    if (!area) throw new AppError('AREA_NOT_FOUND', 'Selecciona un área responsable de la empresa.', 400);
    const duplicate = await this.prisma.whatsAppSession.findFirst({
      where: { phoneE164: phone, deletedAt: null, id: { not: id }, status: { in: [...ACTIVE_STATUSES] } },
    });
    if (duplicate) {
      throw new AppError('PHONE_IN_USE', 'Ya existe una conexión activa o pendiente para este número.', 409);
    }
    const updated = await this.prisma.whatsAppSession.update({
      where: { id },
      data: {
        companyId: company.id,
        label: name,
        phoneE164: phone,
        usageLabel: area.name,
        areaId: area.id,
        description: input.description?.trim() || null,
      },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        area: { select: { id: true, name: true } },
      },
    });
    await this.audit(actor, meta, 'integrations.whatsapp.updated', id, updated.companyId, {
      name,
      phoneE164: phone,
      companyId: company.id,
      areaId: area.id,
    });
    return this.present(updated);
  }

  async disconnect(actor: ActorContext, id: string, meta: RequestMeta) {
    const row = await this.rowOrThrow(actor, id);
    this.assertManageForRow(actor, row);
    await this.whatsapp.disconnect(id, true);
    const updated = await this.prisma.whatsAppSession.update({
      where: { id },
      data: { status: 'DISCONNECTED', pairingState: null, lastError: null },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        area: { select: { id: true, name: true } },
      },
    });
    await this.audit(actor, meta, 'integrations.whatsapp.disconnected', id, row.companyId, { status: 'DISCONNECTED' });
    return this.present(updated);
  }

  async remove(actor: ActorContext, id: string, meta: RequestMeta) {
    const row = await this.rowOrThrow(actor, id);
    this.assertManageForRow(actor, row);
    const linkedRules = await this.prisma.customerReminderRule.count({ where: { whatsappSessionId: id, deletedAt: null } });
    if (linkedRules > 0) {
      throw new AppError('CONNECTION_IN_USE', 'La conexión tiene recordatorios o alertas relacionadas. No se puede eliminar.', 409);
    }
    await this.whatsapp.disconnect(id, true);
    await this.prisma.whatsAppSession.update({
      where: { id },
      data: { deletedAt: new Date(), status: 'DISCONNECTED', pairingState: null },
    });
    await this.audit(actor, meta, 'integrations.whatsapp.deleted', id, row.companyId, { code: row.code });
    return { status: 'deleted' as const };
  }

  private async present(
    row: {
      id: string;
      code: string;
      label: string;
      phoneE164: string | null;
      usageLabel: string;
      description: string | null;
      status: string;
      pairingState: string | null;
      lastError: string | null;
      lastConnectedAt: Date | null;
      lastActivityAt: Date | null;
      createdAt: Date;
      company: { id: string; legalName: string; tradeName: string | null };
      area: { id: string; name: string } | null;
    },
    liveState?: Awaited<ReturnType<WhatsAppRuntime['refresh']>>,
  ) {
    let live = liveState ?? null;
    if (!live) {
      try {
        live = await this.whatsapp.refresh(row.id);
      } catch {
        live = this.whatsapp.snapshot(row.id);
      }
    }
    const status = live?.status === 'CONNECTED'
      ? 'CONNECTED'
      : live?.status ?? row.status;
    return {
      id: row.id,
      code: row.code,
      name: row.label,
      phoneNumber: live?.phoneNumber ?? row.phoneE164,
      usage: row.area?.name ?? row.usageLabel,
      areaId: row.area?.id ?? null,
      description: row.description,
      status,
      pairingState: live?.pairingState ?? row.pairingState,
      lastError: live?.lastError ?? (status === 'ERROR' ? row.lastError : null),
      lastConnectedAt: row.lastConnectedAt?.toISOString() ?? null,
      lastActivityAt: row.lastActivityAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      company: row.company,
      sessionActive: status === 'CONNECTED' && this.whatsapp.isLive(row.id),
    };
  }

  private scope(actor: ActorContext): Prisma.WhatsAppSessionWhereInput {
    const where: Prisma.WhatsAppSessionWhereInput = { deletedAt: null };
    if (!isGeneralAdministrator(actor)) {
      where.companyId = { in: actor.memberships.map((item) => item.companyId) };
    }
    return where;
  }

  async syncLive(id: string) {
    const row = await this.prisma.whatsAppSession.findFirst({
      where: { id, deletedAt: null },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        area: { select: { id: true, name: true } },
      },
    });
    if (!row) return null;
    try {
      const live = await this.whatsapp.refresh(id);
      const nextStatus = live.status === 'CONNECTED'
        ? 'CONNECTED'
        : live.status === 'ERROR'
          ? 'ERROR'
          : live.status === 'DISCONNECTED'
            ? 'DISCONNECTED'
            : live.status === 'PENDING'
              ? 'PENDING'
              : 'CONNECTING';
      if (row.status !== nextStatus || row.pairingState !== live.pairingState || (live.phoneNumber && row.phoneE164 !== live.phoneNumber)) {
        try {
          return await this.prisma.whatsAppSession.update({
            where: { id },
            data: {
              status: nextStatus,
              pairingState: live.pairingState,
              lastError: nextStatus === 'ERROR' ? (live.lastError ?? row.lastError) : null,
              ...(nextStatus === 'CONNECTED' ? { lastConnectedAt: new Date(), lastActivityAt: new Date(), pairingExpiresAt: null } : {}),
              ...(live.phoneNumber ? { phoneE164: live.phoneNumber } : {}),
            },
            include: {
              company: { select: { id: true, legalName: true, tradeName: true } },
              area: { select: { id: true, name: true } },
            },
          });
        } catch {
          return this.prisma.whatsAppSession.update({
            where: { id },
            data: {
              status: nextStatus,
              pairingState: live.pairingState,
              lastError: nextStatus === 'ERROR' ? (live.lastError ?? row.lastError) : null,
              ...(nextStatus === 'CONNECTED' ? { lastConnectedAt: new Date(), lastActivityAt: new Date(), pairingExpiresAt: null } : {}),
            },
            include: {
              company: { select: { id: true, legalName: true, tradeName: true } },
              area: { select: { id: true, name: true } },
            },
          });
        }
      }
    } catch {
      return row;
    }
    return row;
  }

  private async rowOrThrow(actor: ActorContext, id: string) {
    const row = await this.prisma.whatsAppSession.findFirst({
      where: { id, deletedAt: null },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        area: { select: { id: true, name: true } },
      },
    });
    if (!row || !canAccessCompany(actor, row.companyId)) {
      throw new AppError('NOT_FOUND', 'La conexión no existe.', 404);
    }
    return row;
  }

  private async nextCode(companyCode: string) {
    const prefix = `WA-${companyCode}-`;
    const last = await this.prisma.whatsAppSession.findFirst({
      where: { code: { startsWith: prefix } },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const current = last ? Number(last.code.slice(prefix.length)) : 0;
    const next = Number.isFinite(current) ? current + 1 : 1;
    return `${prefix}${String(next).padStart(3, '0')}`;
  }

  private assertView(actor: ActorContext) {
    if (!hasPermission(actor, 'integrations.view', actor.activeCompanyId) && !hasPermission(actor, 'integrations.manage', actor.activeCompanyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para consultar integraciones.', 403);
    }
  }

  private assertManage(actor: ActorContext, companyId: string) {
    this.assertCompany(actor, companyId);
    if (!hasPermission(actor, 'integrations.manage', companyId) && !hasPermission(actor, 'integrations.manage', actor.activeCompanyId)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para administrar integraciones.', 403);
    }
  }

  private assertManageForRow(actor: ActorContext, row: { companyId: string }) {
    this.assertManage(actor, row.companyId);
  }

  private assertCompany(actor: ActorContext, companyId: string) {
    if (!canAccessCompany(actor, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a esta empresa.', 403);
    }
  }

  private async audit(
    actor: ActorContext,
    meta: RequestMeta,
    action: string,
    entityId: string,
    companyId: string,
    values: Prisma.InputJsonValue,
  ) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'whatsapp_session',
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

function zonedDayKey(value: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}
