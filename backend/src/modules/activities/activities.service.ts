import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import {
  canAccessCompany,
  hasPermission,
  isGeneralAdministrator,
  type ActorContext,
} from '../identity/domain/authorization';
import { IntegrationsService } from '../integrations/integrations.service';
import type {
  CreateActivityDto,
  PreviewSegmentDto,
  UpdateActivityDto,
  UpdateActivityStatusDto,
} from './activities.dto';

type RequestMeta = { ipAddress: string | null; userAgent: string | null };

const CATEGORY_UI: Record<string, string> = {
  MANUAL: 'manual',
  INTERNAL: 'internal',
  PAYMENT: 'payment',
  CONTRACT: 'contract',
  SERVICE: 'service',
};

const STATUS_UI: Record<string, string> = {
  PENDING: 'pending',
  IN_PROGRESS: 'progress',
  DONE: 'done',
  CANCELLED: 'done',
  OVERDUE: 'overdue',
};

const SOURCE_LABEL: Record<string, string> = {
  clients: 'Clientes',
  contracts: 'Contratos',
  suppliers: 'Proveedores',
  workorders: 'Tareas y órdenes',
  nodes: 'Nodos',
  billing: 'Facturación / cobranza',
};

@Injectable()
export class ActivitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly integrations: IntegrationsService,
  ) {}

  async summary(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, 'notifications.view');
    const scope = { deletedAt: null, ...this.scope(actor, companyId) };
    const autoScope = this.scope(actor, companyId);
    const now = new Date();
    const startOfDay = startOfLocalDay(now);
    const endOfDay = endOfLocalDay(now);
    const todayKey = formatDateOnly(now);
    const monthStartKey = `${todayKey.slice(0, 7)}-01`;
    const year = Number(todayKey.slice(0, 4));
    const month = Number(todayKey.slice(5, 7));
    const nextMonthKey = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const startOfMonth = composeStartAt(monthStartKey, null);
    const endOfMonth = new Date(composeStartAt(nextMonthKey, null).getTime() - 1);

    const [
      todayStored,
      pendingStored,
      overdueStored,
      doneMonth,
      todayServices,
      pendingServices,
      overdueServices,
      todayContracts,
      pendingContracts,
      overdueContracts,
      todayNodes,
      pendingNodes,
      todayObligations,
      pendingObligations,
      overdueObligations,
      todayTasks,
      pendingTasks,
      overdueTasks,
    ] = await Promise.all([
      this.prisma.activity.count({
        where: { ...scope, startAt: { gte: startOfDay, lte: endOfDay }, status: { not: 'CANCELLED' } },
      }),
      this.prisma.activity.count({
        where: { ...scope, status: { in: ['PENDING', 'IN_PROGRESS'] } },
      }),
      this.prisma.activity.count({
        where: {
          ...scope,
          OR: [
            { status: 'OVERDUE' },
            { status: { in: ['PENDING', 'IN_PROGRESS'] }, startAt: { lt: startOfDay }, allDay: false },
            { status: { in: ['PENDING', 'IN_PROGRESS'] }, startAt: { lt: startOfDay }, allDay: true },
          ],
        },
      }),
      this.prisma.activity.count({
        where: { ...scope, status: 'DONE', updatedAt: { gte: startOfMonth, lte: endOfMonth } },
      }),
      this.prisma.customerService.count({ where: { ...autoScope, validUntil: { gte: startOfDay, lte: endOfDay } } }),
      this.prisma.customerService.count({ where: { ...autoScope, validUntil: { gte: startOfDay } } }),
      this.prisma.customerService.count({ where: { ...autoScope, validUntil: { lt: startOfDay } } }),
      this.prisma.commercialContract.count({
        where: { ...autoScope, deletedAt: null, expirationDate: { gte: startOfDay, lte: endOfDay } },
      }),
      this.prisma.commercialContract.count({
        where: { ...autoScope, deletedAt: null, expirationDate: { gte: startOfDay } },
      }),
      this.prisma.commercialContract.count({
        where: { ...autoScope, deletedAt: null, expirationDate: { lt: startOfDay } },
      }),
      this.prisma.networkNode.count({
        where: { ...autoScope, deletedAt: null, agreementEndedOn: { gte: startOfDay, lte: endOfDay } },
      }),
      this.prisma.networkNode.count({
        where: { ...autoScope, deletedAt: null, agreementEndedOn: { not: null } },
      }),
      this.prisma.collectionObligation.count({
        where: { ...autoScope, status: { not: 'PAID' }, dueOn: { gte: startOfDay, lte: endOfDay } },
      }),
      this.prisma.collectionObligation.count({
        where: { ...autoScope, status: { notIn: ['PAID', 'OVERDUE'] } },
      }),
      this.prisma.collectionObligation.count({
        where: { ...autoScope, status: 'OVERDUE' },
      }),
      this.prisma.workTask.count({
        where: { ...autoScope, deletedAt: null, dueAt: { gte: startOfDay, lte: endOfDay }, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
      }),
      this.prisma.workTask.count({
        where: { ...autoScope, deletedAt: null, dueAt: { gte: now }, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
      }),
      this.prisma.workTask.count({
        where: { ...autoScope, deletedAt: null, dueAt: { lt: now }, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
      }),
    ]);

    return {
      today: todayStored + todayServices + todayContracts + todayNodes + todayObligations + todayTasks,
      pending: pendingStored + pendingServices + pendingContracts + pendingNodes + pendingObligations + pendingTasks,
      overdue: overdueStored + overdueServices + overdueContracts + overdueObligations + overdueTasks,
      doneMonth,
    };
  }

  async list(actor: ActorContext, query: { companyId?: string; status?: string; q?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'notifications.view');
    const search = query.q?.trim();
    const rows = await this.prisma.activity.findMany({
      where: {
        deletedAt: null,
        ...this.scope(actor, query.companyId),
        ...(query.status ? { status: query.status } : {}),
        ...(search
          ? {
              OR: [
                { title: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
                { sourceRecordLabel: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        company: { select: { legalName: true, tradeName: true } },
        recipients: { take: 20, orderBy: { createdAt: 'asc' } },
        channels: true,
        reminders: true,
      },
      orderBy: { startAt: 'desc' },
      take: 200,
    });
    return rows.map((row) => this.presentCalendar(row));
  }

  async listAreas(actor: ActorContext, companyId: string) {
    this.assert(actor, companyId, 'notifications.view');
    const rows = await this.prisma.companyArea.findMany({
      where: { companies: { some: { companyId } }, isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true },
    });
    return rows.map((area) => ({ ...area, companyId }));
  }

  async inbox(actor: ActorContext) {
    const employeeIds = (
      await this.prisma.employee.findMany({
        where: { userId: actor.userId, deletedAt: null },
        select: { id: true },
      })
    ).map((item) => item.id);
    const rows = await this.prisma.activityNotificationDelivery.findMany({
      where: {
        channel: 'SYSTEM',
        status: 'SENT',
        recipient: {
          OR: [
            { recipientType: 'STAFF', recipientId: { in: employeeIds.length ? employeeIds : ['00000000-0000-0000-0000-000000000000'] } },
            { recipientType: 'STAFF', email: actor.email },
          ],
        },
        activity: { deletedAt: null, ...this.scope(actor) },
      },
      include: {
        activity: { select: { id: true, title: true, startAt: true, allDay: true, description: true } },
        recipient: true,
      },
      orderBy: { sentAt: 'desc' },
      take: 40,
    });
    return {
      unread: rows.filter((item) => !item.recipient?.readAt).length,
      items: rows.map((item) => ({
        id: item.id,
        activityId: item.activityId,
        title: item.activity.title,
        description: item.activity.description,
        startAt: item.activity.startAt,
        allDay: item.activity.allDay,
        sentAt: item.sentAt,
        readAt: item.recipient?.readAt ?? null,
      })),
    };
  }

  async markInboxRead(actor: ActorContext, deliveryId: string) {
    const delivery = await this.prisma.activityNotificationDelivery.findFirst({
      where: { id: deliveryId, channel: 'SYSTEM' },
      include: { recipient: true, activity: true },
    });
    if (!delivery?.recipient || delivery.activity.deletedAt) {
      throw new AppError('NOT_FOUND', 'No se encontró la notificación.', 404);
    }
    this.assert(actor, delivery.activity.companyId, 'notifications.view');
    const employee = await this.prisma.employee.findFirst({
      where: { userId: actor.userId, deletedAt: null },
      select: { id: true },
    });
    const owns =
      (delivery.recipient.recipientType === 'STAFF' && delivery.recipient.recipientId === employee?.id) ||
      delivery.recipient.email === actor.email;
    if (!owns) throw new AppError('FORBIDDEN', 'No puede marcar esta notificación.', 403);
    await this.prisma.activityRecipient.update({
      where: { id: delivery.recipient.id },
      data: { readAt: new Date() },
    });
    return { id: deliveryId, read: true };
  }

  async calendar(
    actor: ActorContext,
    query: { from: string; to: string; companyId?: string; category?: string; q?: string },
  ) {
    if (!query.from || !query.to) {
      throw new AppError('VALIDATION', 'Debe indicar el rango from/to del calendario.', 400);
    }
    if (query.companyId) this.assert(actor, query.companyId, 'notifications.view');
    const from = parseDateOnly(query.from);
    const to = endOfLocalDay(parseDateOnly(query.to));
    const search = query.q?.trim().toLowerCase();
    const category = query.category && query.category !== 'all' ? uiCategoryToDb(query.category) : undefined;

    const rows = await this.prisma.activity.findMany({
      where: {
        deletedAt: null,
        ...this.scope(actor, query.companyId),
        status: { not: 'CANCELLED' },
        ...(category ? { category } : {}),
        OR: [
          { startAt: { gte: from, lte: to } },
          {
            recurrenceRule: { not: 'NONE' },
            startAt: { lte: to },
            OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: from } }],
          },
        ],
      },
      include: {
        company: { select: { legalName: true, tradeName: true } },
        recipients: { take: 20, orderBy: { createdAt: 'asc' } },
        channels: true,
        reminders: true,
      },
      orderBy: { startAt: 'asc' },
      take: 2000,
    });

    const stored = rows
      .flatMap((row) =>
        expandOccurrences(row.startAt, row.recurrenceRule, row.recurrenceUntil, from, to).map((occurrence) => {
          const presented = this.presentCalendar({ ...row, startAt: occurrence });
          return { ...presented, id: occurrence.getTime() === row.startAt.getTime() ? row.id : `${row.id}::${formatDateOnly(occurrence)}` };
        }),
      )
      .filter((item) => {
        if (!search) return true;
        const hay = `${item.title} ${item.entity} ${item.owner}`.toLowerCase();
        return hay.includes(search);
      });

    const auto = await this.autoEvents(actor, query.companyId, from, to, category, search);
    return [...stored, ...auto].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  }

  async get(actor: ActorContext, id: string) {
    const row = await this.prisma.activity.findFirst({
      where: { id, deletedAt: null, ...this.scope(actor) },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        createdBy: { select: { firstName: true, lastName: true, email: true } },
        updatedBy: { select: { firstName: true, lastName: true, email: true } },
        recipients: { orderBy: { createdAt: 'asc' } },
        channels: true,
        reminders: { orderBy: { leadMinutes: 'asc' } },
        segments: true,
        deliveries: { orderBy: { scheduledAt: 'desc' }, take: 100, include: { recipient: true, reminder: true } },
      },
    });
    if (!row) throw new AppError('NOT_FOUND', 'No se encontró la actividad.', 404);
    this.assert(actor, row.companyId, 'notifications.view');
    const audit = await this.prisma.auditLog.findMany({
      where: { entityType: 'activity', entityId: id },
      include: { user: { select: { firstName: true, lastName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return this.presentDetail(row, audit);
  }

  async whatsappSender(actor: ActorContext, companyId: string) {
    if (!companyId) throw new AppError('VALIDATION', 'Debe indicar la empresa.', 400);
    this.assert(actor, companyId, 'notifications.view');
    const sessions = await this.prisma.whatsAppSession.findMany({
      where: { companyId, deletedAt: null },
      orderBy: { updatedAt: 'desc' },
    });
    const preferred = sessions.find((item) => item.status === 'CONNECTED') ?? sessions[0] ?? null;
    if (!preferred) {
      return { configured: false, phone: null, status: null, label: null };
    }
    const live = await this.integrations.syncLive(preferred.id);
    const row = live ?? preferred;
    return {
      configured: Boolean(row.phoneE164),
      phone: row.phoneE164,
      status: row.status,
      label: row.label,
    };
  }

  async create(actor: ActorContext, body: CreateActivityDto, meta: RequestMeta) {
    this.assert(actor, body.companyId, 'notifications.manage');
    this.validateCreate(body);

    const startAt = composeStartAt(body.startDate, body.allDay ? null : body.startTime);
    const leadMinutes = normalizeLeads(body.leadMinutes, body.allDay);
    const channels = uniqueChannels(body.channels);
    if (!channels.length) throw new AppError('VALIDATION', 'Seleccione al menos un canal de notificación.', 400);

    let recipients = body.recipients ?? [];
    if (body.recipientMode === 'GROUP') {
      const preview = await this.resolveRecipientSegment(actor, {
        companyId: body.companyId,
        audienceType: body.audienceType,
        filters: body.recipientFilters ?? {},
        take: 500,
      });
      if (!preview.items.length) {
        throw new AppError('VALIDATION', 'El segmento no tiene destinatarios coincidentes.', 400);
      }
      if ((body.segmentResolution ?? 'FIXED') === 'FIXED') {
        recipients = preview.items;
      }
    } else if (!recipients.length) {
      throw new AppError('VALIDATION', 'Agregue al menos un destinatario.', 400);
    }

    const area = body.responsibleAreaId
      ? await this.prisma.companyArea.findFirst({
          where: { id: body.responsibleAreaId, companies: { some: { companyId: body.companyId } }, isActive: true },
        })
      : null;

    const sourceModule = body.sourceModule || null;
    const sourceScope = sourceModule ? body.sourceScope : 'NONE';

    const created = await this.prisma.$transaction(async (tx) => {
      const activity = await tx.activity.create({
        data: {
          companyId: body.companyId,
          title: body.title.trim(),
          description: body.description?.trim() || null,
          category: body.category,
          priority: body.priority,
          startAt,
          allDay: body.allDay,
          timezone: body.timezone || 'America/Lima',
          recurrenceRule: body.recurrenceRule,
          recurrenceUntil: body.recurrenceUntil ? parseDateOnly(body.recurrenceUntil) : null,
          responsibleAreaId: area?.id ?? null,
          responsibleAreaLabel: area?.name ?? body.responsibleAreaLabel?.trim() ?? null,
          audienceType: body.audienceType,
          recipientMode: body.recipientMode,
          segmentResolution: body.segmentResolution ?? 'FIXED',
          sourceType: 'MANUAL',
          sourceModule,
          sourceRecordId: sourceScope === 'SINGLE' ? body.sourceRecordId ?? null : null,
          sourceRecordLabel: sourceScope === 'SINGLE' ? body.sourceRecordLabel?.trim() ?? null : null,
          sourceScope,
          sourceFiltersJson: body.sourceFilters ?? {},
          recipientFiltersJson: body.recipientFilters ?? {},
          status: body.status ?? 'PENDING',
          emailSubject: channels.includes('EMAIL')
            ? body.emailSubject?.trim() || `Recordatorio: ${body.title.trim()}`
            : null,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
        },
      });

      if (recipients.length) {
        await tx.activityRecipient.createMany({
          data: recipients.map((item) => ({
            activityId: activity.id,
            recipientType: item.recipientType,
            recipientId: item.recipientId ?? null,
            displayName: item.displayName.trim(),
            email: item.email?.trim() || null,
            roleLabel: item.roleLabel?.trim() || null,
            areaLabel: item.areaLabel?.trim() || null,
          })),
        });
      }

      if (body.recipientMode === 'GROUP') {
        await tx.activitySegment.create({
          data: {
            activityId: activity.id,
            targetType: 'RECIPIENTS',
            module: null,
            scopeType: 'FILTERED',
            filtersJson: body.recipientFilters ?? {},
          },
        });
      }

      if (sourceModule && sourceScope !== 'NONE') {
        await tx.activitySegment.create({
          data: {
            activityId: activity.id,
            targetType: 'MODULE',
            module: sourceModule,
            scopeType: sourceScope,
            filtersJson: body.sourceFilters ?? {},
          },
        });
      }

      await tx.activityChannel.createMany({
        data: channels.map((channel) => ({
          activityId: activity.id,
          channelType: channel,
          enabled: true,
          configurationJson: channel === 'EMAIL' ? { subject: activity.emailSubject } : {},
        })),
      });

      const storedRecipients = await tx.activityRecipient.findMany({ where: { activityId: activity.id } });
      const plan = buildReminderPlan({
        activityId: activity.id,
        startAt,
        recurrenceRule: body.recurrenceRule,
        recurrenceUntil: body.recurrenceUntil ? parseDateOnly(body.recurrenceUntil) : null,
        leadMinutes,
        recipients: storedRecipients,
        channels,
      });
      if (plan.reminders.length) await tx.activityReminder.createMany({ data: plan.reminders });
      const deliveries = plan.deliveries;
      if (deliveries.length) await tx.activityNotificationDelivery.createMany({ data: deliveries });

      await tx.auditLog.create({
        data: {
          companyId: body.companyId,
          userId: actor.userId,
          action: 'ACTIVITY_CREATED',
          entityType: 'activity',
          entityId: activity.id,
          newValues: { title: activity.title, startAt: activity.startAt, channels },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: getCorrelationId(),
        },
      });

      return activity.id;
    });

    return this.get(actor, created);
  }

  async update(actor: ActorContext, id: string, body: UpdateActivityDto, meta: RequestMeta) {
    const existing = await this.prisma.activity.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new AppError('NOT_FOUND', 'No se encontró la actividad.', 404);
    this.assert(actor, existing.companyId, 'notifications.manage');

    const allDay = body.allDay ?? existing.allDay;
    const startDate = body.startDate ?? formatDateOnly(existing.startAt);
    const startTime = body.startTime === null ? undefined : body.startTime ?? (allDay ? undefined : formatTime(existing.startAt));
    const startAt = composeStartAt(startDate, allDay ? null : startTime);
    const leadMinutes =
      body.leadMinutes !== undefined
        ? normalizeLeads(body.leadMinutes, allDay)
        : (
            await this.prisma.activityReminder.findMany({
              where: { activityId: id, status: { not: 'CANCELLED' } },
            })
          ).map((item) => item.leadMinutes);
    const uniqueLeads = [...new Set(leadMinutes)];
    const channels =
      body.channels !== undefined
        ? uniqueChannels(body.channels)
        : (await this.prisma.activityChannel.findMany({ where: { activityId: id, enabled: true } })).map(
            (item) => item.channelType,
          );

    await this.prisma.$transaction(async (tx) => {
      await tx.activity.update({
        where: { id },
        data: {
          title: body.title?.trim() ?? undefined,
          description: body.description === undefined ? undefined : body.description?.trim() || null,
          category: body.category,
          priority: body.priority,
          startAt,
          allDay,
          recurrenceRule: body.recurrenceRule,
          recurrenceUntil:
            body.recurrenceUntil === undefined
              ? undefined
              : body.recurrenceUntil
                ? parseDateOnly(body.recurrenceUntil)
                : null,
          responsibleAreaId: body.responsibleAreaId === undefined ? undefined : body.responsibleAreaId,
          responsibleAreaLabel:
            body.responsibleAreaLabel === undefined ? undefined : body.responsibleAreaLabel?.trim() || null,
          audienceType: body.audienceType,
          recipientMode: body.recipientMode,
          segmentResolution: body.segmentResolution,
          sourceModule: body.sourceModule === undefined ? undefined : body.sourceModule || null,
          sourceScope: body.sourceScope,
          sourceRecordId: body.sourceRecordId === undefined ? undefined : body.sourceRecordId,
          sourceRecordLabel:
            body.sourceRecordLabel === undefined ? undefined : body.sourceRecordLabel?.trim() || null,
          sourceFiltersJson: body.sourceFilters,
          recipientFiltersJson: body.recipientFilters,
          status: body.status,
          emailSubject:
            body.emailSubject === undefined
              ? undefined
              : channels.includes('EMAIL')
                ? body.emailSubject?.trim() || `Recordatorio: ${body.title?.trim() || existing.title}`
                : null,
          updatedByUserId: actor.userId,
        },
      });

      if (body.recipients) {
        await tx.activityRecipient.deleteMany({ where: { activityId: id } });
        if (body.recipients.length) {
          await tx.activityRecipient.createMany({
            data: body.recipients.map((item) => ({
              activityId: id,
              recipientType: item.recipientType,
              recipientId: item.recipientId ?? null,
              displayName: item.displayName.trim(),
              email: item.email?.trim() || null,
              roleLabel: item.roleLabel?.trim() || null,
              areaLabel: item.areaLabel?.trim() || null,
            })),
          });
        }
      }

      if (body.channels) {
        await tx.activityChannel.deleteMany({ where: { activityId: id } });
        await tx.activityChannel.createMany({
          data: channels.map((channel) => ({
            activityId: id,
            channelType: channel,
            enabled: true,
            configurationJson: {},
          })),
        });
      }

      await tx.activityReminder.updateMany({
        where: { activityId: id, status: 'SCHEDULED' },
        data: { status: 'CANCELLED' },
      });
      await tx.activityNotificationDelivery.updateMany({
        where: { activityId: id, status: 'SCHEDULED' },
        data: { status: 'CANCELLED' },
      });

      const storedRecipients = await tx.activityRecipient.findMany({ where: { activityId: id } });
      const recurrenceRule = body.recurrenceRule ?? existing.recurrenceRule;
      const recurrenceUntil =
        body.recurrenceUntil === undefined
          ? existing.recurrenceUntil
          : body.recurrenceUntil
            ? parseDateOnly(body.recurrenceUntil)
            : null;
      const plan = buildReminderPlan({
        activityId: id,
        startAt,
        recurrenceRule,
        recurrenceUntil,
        leadMinutes: uniqueLeads,
        recipients: storedRecipients,
        channels,
      });
      if (plan.reminders.length) await tx.activityReminder.createMany({ data: plan.reminders });
      if (plan.deliveries.length) await tx.activityNotificationDelivery.createMany({ data: plan.deliveries });

      await tx.auditLog.create({
        data: {
          companyId: existing.companyId,
          userId: actor.userId,
          action: 'ACTIVITY_UPDATED',
          entityType: 'activity',
          entityId: id,
          newValues: body as unknown as Prisma.InputJsonValue,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: getCorrelationId(),
        },
      });
    });

    return this.get(actor, id);
  }

  async updateStatus(actor: ActorContext, id: string, body: UpdateActivityStatusDto, meta: RequestMeta) {
    const existing = await this.prisma.activity.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new AppError('NOT_FOUND', 'No se encontró la actividad.', 404);
    this.assert(actor, existing.companyId, 'notifications.manage');
    await this.prisma.activity.update({
      where: { id },
      data: { status: body.status, updatedByUserId: actor.userId },
    });
    await this.prisma.auditLog.create({
      data: {
        companyId: existing.companyId,
        userId: actor.userId,
        action: 'ACTIVITY_STATUS',
        entityType: 'activity',
        entityId: id,
        oldValues: { status: existing.status },
        newValues: { status: body.status },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId(),
      },
    });
    return this.get(actor, id);
  }

  async remove(actor: ActorContext, id: string, meta: RequestMeta) {
    const existing = await this.prisma.activity.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new AppError('NOT_FOUND', 'No se encontró la actividad.', 404);
    this.assert(actor, existing.companyId, 'notifications.manage');
    await this.prisma.$transaction(async (tx) => {
      await tx.activity.update({
        where: { id },
        data: { deletedAt: new Date(), status: 'CANCELLED', updatedByUserId: actor.userId },
      });
      await tx.activityReminder.updateMany({
        where: { activityId: id, status: 'SCHEDULED' },
        data: { status: 'CANCELLED' },
      });
      await tx.activityNotificationDelivery.updateMany({
        where: { activityId: id, status: 'SCHEDULED' },
        data: { status: 'CANCELLED' },
      });
      await tx.auditLog.create({
        data: {
          companyId: existing.companyId,
          userId: actor.userId,
          action: 'ACTIVITY_CANCELLED',
          entityType: 'activity',
          entityId: id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: getCorrelationId(),
        },
      });
    });
    return { id, cancelled: true };
  }

  async searchRecipients(
    actor: ActorContext,
    query: { companyId: string; type: string; q?: string; page?: number; pageSize?: number },
  ) {
    this.assert(actor, query.companyId, 'notifications.view');
    const q = query.q?.trim() ?? '';
    if (q.length < 2) return { items: [], total: 0, page: 1, pageSize: 20 };
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, query.pageSize ?? 20));
    const skip = (page - 1) * pageSize;

    if (query.type === 'STAFF') {
      const where: Prisma.EmployeeWhereInput = {
        companyId: query.companyId,
        deletedAt: null,
        employmentStatus: 'ACTIVE',
        OR: [
          { firstName: { contains: q, mode: 'insensitive' } },
          { lastName: { contains: q, mode: 'insensitive' } },
          { paternalSurname: { contains: q, mode: 'insensitive' } },
          { maternalSurname: { contains: q, mode: 'insensitive' } },
          { corporateEmail: { contains: q, mode: 'insensitive' } },
          { personalEmail: { contains: q, mode: 'insensitive' } },
          { jobTitle: { contains: q, mode: 'insensitive' } },
          { documentNumber: { contains: q, mode: 'insensitive' } },
          { area: { name: { contains: q, mode: 'insensitive' } } },
        ],
      };
      const [total, rows] = await Promise.all([
        this.prisma.employee.count({ where }),
        this.prisma.employee.findMany({
          where,
          include: { area: true },
          orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
          skip,
          take: pageSize,
        }),
      ]);
      return {
        items: rows.map((row) => ({
          recipientType: 'STAFF',
          recipientId: row.id,
          displayName: `${row.firstName} ${row.lastName}`.trim(),
          email: row.corporateEmail || row.personalEmail,
          roleLabel: row.jobTitle,
          areaLabel: row.area?.name ?? row.department,
        })),
        total,
        page,
        pageSize,
      };
    }

    if (query.type === 'CUSTOMER') {
      const where: Prisma.CustomerWhereInput = {
        companyId: query.companyId,
        deletedAt: null,
        OR: [
          { displayName: { contains: q, mode: 'insensitive' } },
          { code: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          { documentNumber: { contains: q, mode: 'insensitive' } },
        ],
      };
      const [total, rows] = await Promise.all([
        this.prisma.customer.count({ where }),
        this.prisma.customer.findMany({ where, orderBy: { displayName: 'asc' }, skip, take: pageSize }),
      ]);
      return {
        items: rows.map((row) => ({
          recipientType: 'CUSTOMER',
          recipientId: row.id,
          displayName: row.displayName,
          email: row.email,
          roleLabel: row.customerType,
          areaLabel: row.district ?? row.zone,
        })),
        total,
        page,
        pageSize,
      };
    }

    if (query.type === 'SUPPLIER') {
      const where: Prisma.SupplierWhereInput = {
        companyId: query.companyId,
        deletedAt: null,
        OR: [
          { legalName: { contains: q, mode: 'insensitive' } },
          { tradeName: { contains: q, mode: 'insensitive' } },
          { code: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          { taxId: { contains: q, mode: 'insensitive' } },
        ],
      };
      const [total, rows] = await Promise.all([
        this.prisma.supplier.count({ where }),
        this.prisma.supplier.findMany({ where, orderBy: { legalName: 'asc' }, skip, take: pageSize }),
      ]);
      return {
        items: rows.map((row) => ({
          recipientType: 'SUPPLIER',
          recipientId: row.id,
          displayName: row.tradeName || row.legalName,
          email: row.email,
          roleLabel: row.status,
          areaLabel: null,
        })),
        total,
        page,
        pageSize,
      };
    }

    return { items: [], total: 0, page, pageSize };
  }

  async previewSegment(actor: ActorContext, body: PreviewSegmentDto) {
    this.assert(actor, body.companyId, 'notifications.view');
    if (body.kind === 'recipients') {
      const result = await this.resolveRecipientSegment(actor, {
        companyId: body.companyId,
        audienceType: body.targetType,
        filters: body.filters ?? {},
        take: 8,
      });
      return { count: result.total, sample: result.items };
    }
    if (!body.module) throw new AppError('VALIDATION', 'Indique el módulo a previsualizar.', 400);
    const result = await this.resolveModuleRecords(actor, body.companyId, body.module, body.filters ?? {}, 8);
    return { count: result.total, sample: result.items };
  }

  async searchModuleRecords(
    actor: ActorContext,
    module: string,
    query: { companyId: string; q?: string; page?: number; pageSize?: number },
  ) {
    this.assert(actor, query.companyId, 'notifications.view');
    const q = query.q?.trim() ?? '';
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, query.pageSize ?? 20));
    const result = await this.resolveModuleRecords(
      actor,
      query.companyId,
      module,
      q ? { q } : {},
      pageSize,
      (page - 1) * pageSize,
    );
    return { items: result.items, total: result.total, page, pageSize };
  }

  async deliveries(actor: ActorContext, id: string) {
    const activity = await this.prisma.activity.findFirst({ where: { id, deletedAt: null } });
    if (!activity) throw new AppError('NOT_FOUND', 'No se encontró la actividad.', 404);
    this.assert(actor, activity.companyId, 'notifications.view');
    return this.prisma.activityNotificationDelivery.findMany({
      where: { activityId: id },
      include: { recipient: true, reminder: true },
      orderBy: { scheduledAt: 'asc' },
    });
  }

  private async resolveRecipientSegment(
    actor: ActorContext,
    input: { companyId: string; audienceType: string; filters: Record<string, string>; take: number },
  ) {
    if (input.audienceType === 'STAFF') {
      const where: Prisma.EmployeeWhereInput = {
        companyId: input.companyId,
        deletedAt: null,
        ...(input.filters.status && input.filters.status !== 'all'
          ? { employmentStatus: input.filters.status.toUpperCase() }
          : { employmentStatus: 'ACTIVE' }),
        ...(input.filters.area && input.filters.area !== 'all'
          ? { OR: [{ area: { name: input.filters.area } }, { department: input.filters.area }] }
          : {}),
        ...(input.filters.role && input.filters.role !== 'all'
          ? { jobTitle: { contains: input.filters.role, mode: 'insensitive' } }
          : {}),
      };
      const [total, rows] = await Promise.all([
        this.prisma.employee.count({ where }),
        this.prisma.employee.findMany({
          where,
          include: { area: true },
          orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
          take: input.take,
        }),
      ]);
      return {
        total,
        items: rows.map((row) => ({
          recipientType: 'STAFF',
          recipientId: row.id,
          displayName: `${row.firstName} ${row.lastName}`.trim(),
          email: row.corporateEmail || row.personalEmail || undefined,
          roleLabel: row.jobTitle,
          areaLabel: row.area?.name ?? row.department ?? undefined,
        })),
      };
    }

    if (input.audienceType === 'CUSTOMER') {
      const where: Prisma.CustomerWhereInput = {
        companyId: input.companyId,
        deletedAt: null,
        ...(input.filters.district && input.filters.district !== 'all'
          ? { district: { equals: input.filters.district, mode: 'insensitive' } }
          : {}),
        ...(input.filters.type && input.filters.type !== 'all'
          ? { customerType: { contains: input.filters.type, mode: 'insensitive' } }
          : {}),
        ...(input.filters.service || input.filters.plan
          ? {
              services: {
                some: {
                  ...(input.filters.service && input.filters.service !== 'all'
                    ? { recordedStatus: { contains: mapServiceStatus(input.filters.service), mode: 'insensitive' } }
                    : {}),
                  ...(input.filters.plan && input.filters.plan !== 'all'
                    ? { planName: { contains: input.filters.plan, mode: 'insensitive' } }
                    : {}),
                },
              },
            }
          : {}),
      };
      const [total, rows] = await Promise.all([
        this.prisma.customer.count({ where }),
        this.prisma.customer.findMany({ where, orderBy: { displayName: 'asc' }, take: input.take }),
      ]);
      return {
        total,
        items: rows.map((row) => ({
          recipientType: 'CUSTOMER',
          recipientId: row.id,
          displayName: row.displayName,
          email: row.email,
          roleLabel: row.customerType,
          areaLabel: row.district ?? undefined,
        })),
      };
    }

    if (input.audienceType === 'SUPPLIER') {
      const where: Prisma.SupplierWhereInput = {
        companyId: input.companyId,
        deletedAt: null,
        ...(input.filters.status && input.filters.status !== 'all'
          ? { status: input.filters.status.toUpperCase() === 'ACTIVO' ? 'ACTIVE' : input.filters.status }
          : {}),
        ...(input.filters.service && input.filters.service !== 'all'
          ? { services: { some: { serviceType: { contains: input.filters.service, mode: 'insensitive' } } } }
          : {}),
      };
      const [total, rows] = await Promise.all([
        this.prisma.supplier.count({ where }),
        this.prisma.supplier.findMany({ where, orderBy: { legalName: 'asc' }, take: input.take }),
      ]);
      return {
        total,
        items: rows.map((row) => ({
          recipientType: 'SUPPLIER',
          recipientId: row.id,
          displayName: row.tradeName || row.legalName,
          email: row.email ?? undefined,
          roleLabel: row.status,
        })),
      };
    }

    return { total: 0, items: [] as Array<{
      recipientType: string;
      recipientId?: string;
      displayName: string;
      email?: string;
      roleLabel?: string;
      areaLabel?: string;
    }> };
  }

  private async resolveModuleRecords(
    actor: ActorContext,
    companyId: string,
    module: string,
    filters: Record<string, string>,
    take: number,
    skip = 0,
  ) {
    const q = filters.q?.trim();
    if (module === 'clients') {
      const where: Prisma.CustomerWhereInput = {
        companyId,
        deletedAt: null,
        ...(filters.district && filters.district !== 'all'
          ? { district: { equals: filters.district, mode: 'insensitive' } }
          : {}),
        ...(filters.type && filters.type !== 'all'
          ? { customerType: { contains: filters.type, mode: 'insensitive' } }
          : {}),
        ...(q
          ? {
              OR: [
                { displayName: { contains: q, mode: 'insensitive' } },
                { code: { contains: q, mode: 'insensitive' } },
                { documentNumber: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      };
      const [total, rows] = await Promise.all([
        this.prisma.customer.count({ where }),
        this.prisma.customer.findMany({ where, orderBy: { displayName: 'asc' }, skip, take }),
      ]);
      return {
        total,
        items: rows.map((row) => ({ id: row.id, label: row.displayName, meta: row.code })),
      };
    }
    if (module === 'contracts') {
      const where: Prisma.CommercialContractWhereInput = {
        companyId,
        deletedAt: null,
        ...(filters.status && filters.status !== 'all' ? { status: filters.status } : {}),
        ...(q
          ? {
              OR: [
                { contractNumber: { contains: q, mode: 'insensitive' } },
                { counterpartyName: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      };
      const [total, rows] = await Promise.all([
        this.prisma.commercialContract.count({ where }),
        this.prisma.commercialContract.findMany({ where, orderBy: { registrationDate: 'desc' }, skip, take }),
      ]);
      return {
        total,
        items: rows.map((row) => ({
          id: row.id,
          label: row.counterpartyName || row.contractNumber,
          meta: row.contractNumber,
        })),
      };
    }
    if (module === 'suppliers') {
      const where: Prisma.SupplierWhereInput = {
        companyId,
        deletedAt: null,
        ...(filters.status && filters.status !== 'all' ? { status: 'ACTIVE' } : {}),
        ...(q
          ? {
              OR: [
                { legalName: { contains: q, mode: 'insensitive' } },
                { tradeName: { contains: q, mode: 'insensitive' } },
                { code: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      };
      const [total, rows] = await Promise.all([
        this.prisma.supplier.count({ where }),
        this.prisma.supplier.findMany({ where, orderBy: { legalName: 'asc' }, skip, take }),
      ]);
      return {
        total,
        items: rows.map((row) => ({ id: row.id, label: row.tradeName || row.legalName, meta: row.code })),
      };
    }
    if (module === 'workorders') {
      const where: Prisma.WorkTaskWhereInput = {
        companyId,
        deletedAt: null,
        ...(filters.status && filters.status !== 'all' ? { status: filters.status } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { code: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      };
      const [total, rows] = await Promise.all([
        this.prisma.workTask.count({ where }),
        this.prisma.workTask.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
      ]);
      return {
        total,
        items: rows.map((row) => ({ id: row.id, label: row.title, meta: row.code })),
      };
    }
    if (module === 'nodes') {
      const where: Prisma.NetworkNodeWhereInput = {
        companyId,
        deletedAt: null,
        ...(filters.district && filters.district !== 'all'
          ? { district: { equals: filters.district, mode: 'insensitive' } }
          : {}),
        ...(filters.type && filters.type !== 'all' ? { nodeType: mapNodeType(filters.type) } : {}),
        ...(filters.status && filters.status !== 'all' ? { operationalStatus: mapNodeStatus(filters.status) } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { code: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      };
      const [total, rows] = await Promise.all([
        this.prisma.networkNode.count({ where }),
        this.prisma.networkNode.findMany({ where, orderBy: { name: 'asc' }, skip, take }),
      ]);
      return {
        total,
        items: rows.map((row) => ({ id: row.id, label: row.name, meta: row.code })),
      };
    }
    if (module === 'billing') {
      const where: Prisma.CollectionObligationWhereInput = {
        companyId,
        ...(filters.status && filters.status !== 'all' ? { status: filters.status.toUpperCase() } : {}),
      };
      const [total, rows] = await Promise.all([
        this.prisma.collectionObligation.count({ where }),
        this.prisma.collectionObligation.findMany({
          where,
          include: { customer: true },
          orderBy: { dueOn: 'asc' },
          skip,
          take,
        }),
      ]);
      return {
        total,
        items: rows.map((row) => ({
          id: row.id,
          label: row.customer.displayName,
          meta: row.periodLabel || row.status,
        })),
      };
    }
    return { total: 0, items: [] as Array<{ id: string; label: string; meta?: string | null }> };
  }

  private async autoEvents(
    actor: ActorContext,
    companyId: string | undefined,
    from: Date,
    to: Date,
    category: string | undefined,
    search: string | undefined,
  ) {
    const scope = this.scope(actor, companyId);
    const events: ReturnType<ActivitiesService['presentCalendar']>[] = [];

    if (!category || category === 'SERVICE') {
      const services = await this.prisma.customerService.findMany({
        where: {
          ...scope,
          validUntil: { gte: from, lte: to },
        },
        include: { customer: true, company: { select: { legalName: true, tradeName: true } } },
        take: 500,
      });
      for (const row of services) {
        events.push({
          id: `auto-service-${row.id}`,
          date: formatDateOnly(row.validUntil!),
          time: '',
          title: `Vencimiento de servicio · ${row.customer.displayName}`,
          category: 'service',
          entity: row.customer.displayName,
          company: row.company.tradeName || row.company.legalName,
          owner: 'Cobranza',
          status: row.validUntil! < startOfLocalDay(new Date()) ? 'overdue' : 'pending',
          source: 'Clientes',
          desc: `Vencimiento automático del servicio ${row.name}.`,
          priority: 'NORMAL',
          recipients: [row.customer.displayName],
          channels: [],
          lead: [],
          allDay: true,
          auto: true,
          sourceModule: 'clients',
          sourceRecordId: row.customerId,
        });
      }
    }

    if (!category || category === 'CONTRACT') {
      const contracts = await this.prisma.commercialContract.findMany({
        where: {
          ...scope,
          deletedAt: null,
          expirationDate: { gte: from, lte: to },
        },
        include: { company: { select: { legalName: true, tradeName: true } } },
        take: 500,
      });
      for (const row of contracts) {
        events.push({
          id: `auto-contract-${row.id}`,
          date: formatDateOnly(row.expirationDate!),
          time: '',
          title: `Vencimiento de contrato · ${row.counterpartyName || row.contractNumber}`,
          category: 'contract',
          entity: row.counterpartyName || row.contractNumber,
          company: row.company.tradeName || row.company.legalName,
          owner: row.internalOwnerLabel || 'Comercial',
          status: row.expirationDate! < startOfLocalDay(new Date()) ? 'overdue' : 'pending',
          source: 'Contratos',
          desc: row.objectDescription || 'Vencimiento contractual automático.',
          priority: 'NORMAL',
          recipients: [row.counterpartyName || row.contractNumber],
          channels: [],
          lead: [],
          allDay: true,
          auto: true,
          sourceModule: 'contracts',
          sourceRecordId: row.id,
        });
      }
    }

    if (!category || category === 'PAYMENT') {
      const [nodes, obligations] = await Promise.all([
        this.prisma.networkNode.findMany({
          where: {
            ...scope,
            deletedAt: null,
            agreementEndedOn: { gte: from, lte: to },
          },
          include: { company: { select: { legalName: true, tradeName: true } } },
          take: 300,
        }),
        this.prisma.collectionObligation.findMany({
          where: {
            ...scope,
            dueOn: { gte: from, lte: to },
            status: { not: 'PAID' },
          },
          include: {
            customer: true,
            company: { select: { legalName: true, tradeName: true } },
          },
          take: 300,
        }),
      ]);
      for (const row of nodes) {
        events.push({
          id: `auto-node-${row.id}`,
          date: formatDateOnly(row.agreementEndedOn!),
          time: '',
          title: `Pago / acuerdo · ${row.name}`,
          category: 'payment',
          entity: row.landlordName || row.name,
          company: row.company.tradeName || row.company.legalName,
          owner: 'Administración',
          status: 'pending',
          source: 'Nodos',
          desc: row.paymentSummary || row.agreementCondition || 'Compromiso del nodo.',
          priority: 'NORMAL',
          recipients: [row.landlordName || row.name],
          channels: [],
          lead: [],
          allDay: true,
          auto: true,
          sourceModule: 'nodes',
          sourceRecordId: row.id,
        });
      }
      for (const row of obligations) {
        events.push({
          id: `auto-billing-${row.id}`,
          date: formatDateOnly(row.dueOn!),
          time: '',
          title: `Vencimiento de cobranza · ${row.customer.displayName}`,
          category: 'payment',
          entity: row.customer.displayName,
          company: row.company.tradeName || row.company.legalName,
          owner: 'Cobranza',
          status: row.status === 'OVERDUE' ? 'overdue' : 'pending',
          source: 'Facturación / cobranza',
          desc: row.periodLabel || 'Obligación de cobranza.',
          priority: 'HIGH',
          recipients: [row.customer.displayName],
          channels: [],
          lead: [],
          allDay: true,
          auto: true,
          sourceModule: 'billing',
          sourceRecordId: row.id,
        });
      }
    }

    if (!category || category === 'INTERNAL') {
      const tasks = await this.prisma.workTask.findMany({
        where: {
          ...scope,
          deletedAt: null,
          dueAt: { gte: from, lte: to },
          status: { notIn: ['COMPLETED', 'CANCELLED'] },
        },
        include: { company: { select: { legalName: true, tradeName: true } }, customer: true },
        take: 300,
      });
      for (const row of tasks) {
        events.push({
          id: `auto-task-${row.id}`,
          date: formatDateOnly(row.dueAt!),
          time: formatTime(row.dueAt!),
          title: row.title,
          category: 'internal',
          entity: row.customer?.displayName || row.code,
          company: row.company.tradeName || row.company.legalName,
          owner: 'Operaciones',
          status: row.dueAt! < new Date() ? 'overdue' : 'pending',
          source: 'Tareas y órdenes',
          desc: row.description || 'Fecha límite de la tarea.',
          priority: row.priority,
          recipients: [row.customer?.displayName || row.code],
          channels: [],
          lead: [],
          allDay: false,
          auto: true,
          sourceModule: 'workorders',
          sourceRecordId: row.id,
        });
      }
    }

    return events.filter((item) => {
      if (!search) return true;
      return `${item.title} ${item.entity} ${item.owner}`.toLowerCase().includes(search);
    });
  }

  private presentCalendar(row: {
    id: string;
    title: string;
    description: string | null;
    category: string;
    priority: string;
    startAt: Date;
    allDay: boolean;
    status: string;
    responsibleAreaLabel: string | null;
    sourceType: string;
    sourceModule: string | null;
    sourceRecordId: string | null;
    sourceRecordLabel: string | null;
    company: { legalName: string; tradeName: string | null };
    recipients: Array<{ displayName: string }>;
    channels: Array<{ channelType: string; enabled: boolean }>;
    reminders: Array<{ leadMinutes: number }>;
  }) {
    const entity =
      row.recipients.map((item) => item.displayName).join(', ') ||
      row.sourceRecordLabel ||
      'Sin destinatario';
    return {
      id: row.id,
      date: formatDateOnly(row.startAt),
      time: row.allDay ? '' : formatTime(row.startAt),
      title: row.title,
      category: CATEGORY_UI[row.category] ?? 'manual',
      entity,
      company: row.company.tradeName || row.company.legalName,
      owner: row.responsibleAreaLabel || 'Sin área',
      status: deriveUiStatus(row.status, row.startAt, row.allDay),
      source: row.sourceModule ? SOURCE_LABEL[row.sourceModule] || row.sourceModule : 'Programación manual',
      desc: row.description || 'Sin descripción adicional',
      priority: row.priority,
      recipients: row.recipients.map((item) => item.displayName),
      channels: row.channels.filter((item) => item.enabled).map((item) => channelLabel(item.channelType)),
      lead: [...new Set(row.reminders.map((item) => item.leadMinutes))],
      allDay: row.allDay,
      auto: false,
      sourceModule: row.sourceModule,
      sourceRecordId: row.sourceRecordId,
    };
  }

  private presentDetail(
    row: {
      id: string;
      companyId: string;
      title: string;
      description: string | null;
      category: string;
      priority: string;
      startAt: Date;
      allDay: boolean;
      timezone: string;
      recurrenceRule: string;
      recurrenceUntil: Date | null;
      responsibleAreaId: string | null;
      responsibleAreaLabel: string | null;
      audienceType: string;
      recipientMode: string;
      segmentResolution: string;
      sourceType: string;
      sourceModule: string | null;
      sourceRecordId: string | null;
      sourceRecordLabel: string | null;
      sourceScope: string;
      sourceFiltersJson: Prisma.JsonValue;
      recipientFiltersJson: Prisma.JsonValue;
      status: string;
      emailSubject: string | null;
      createdAt: Date;
      updatedAt: Date;
      company: { id: string; legalName: string; tradeName: string | null };
      createdBy: { firstName: string; lastName: string; email: string };
      updatedBy: { firstName: string; lastName: string; email: string } | null;
      recipients: Array<{
        id: string;
        recipientType: string;
        recipientId: string | null;
        displayName: string;
        email: string | null;
        roleLabel: string | null;
        areaLabel: string | null;
      }>;
      channels: Array<{ channelType: string; enabled: boolean }>;
      reminders: Array<{ leadMinutes: number; scheduledAt: Date; status: string }>;
      segments: Array<{ targetType: string; module: string | null; scopeType: string; filtersJson: Prisma.JsonValue }>;
      deliveries: Array<{
        id: string;
        channel: string;
        status: string;
        scheduledAt: Date;
        sentAt: Date | null;
        errorMessage: string | null;
        recipient: { displayName: string } | null;
        reminder: { leadMinutes: number } | null;
      }>;
    },
    audit: Array<{
      action: string;
      createdAt: Date;
      oldValues: Prisma.JsonValue;
      newValues: Prisma.JsonValue;
      user: { firstName: string; lastName: string; email: string } | null;
    }>,
  ) {
    const calendar = this.presentCalendar({
      ...row,
      company: row.company,
    });
    return {
      ...calendar,
      companyId: row.companyId,
      timezone: row.timezone,
      recurrenceRule: row.recurrenceRule,
      recurrenceUntil: row.recurrenceUntil ? formatDateOnly(row.recurrenceUntil) : null,
      responsibleAreaId: row.responsibleAreaId,
      audienceType: row.audienceType,
      recipientMode: row.recipientMode,
      segmentResolution: row.segmentResolution,
      sourceScope: row.sourceScope,
      sourceRecordLabel: row.sourceRecordLabel,
      sourceFilters: asStringRecord(row.sourceFiltersJson),
      recipientFilters: asStringRecord(row.recipientFiltersJson),
      emailSubject: row.emailSubject,
      dbStatus: row.status,
      dbCategory: row.category,
      dbPriority: row.priority,
      channelTypes: row.channels.filter((item) => item.enabled).map((item) => item.channelType),
      recipientsDetail: row.recipients,
      reminders: row.reminders,
      segments: row.segments,
      deliveries: row.deliveries.map((item) => ({
        id: item.id,
        channel: item.channel,
        status: item.status,
        scheduledAt: item.scheduledAt,
        sentAt: item.sentAt,
        errorMessage: item.errorMessage,
        recipientName: item.recipient?.displayName ?? null,
        leadMinutes: item.reminder?.leadMinutes ?? null,
      })),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      createdByName: personName(row.createdBy),
      updatedByName: row.updatedBy ? personName(row.updatedBy) : null,
      audit: audit.map((item) => ({
        action: item.action,
        at: item.createdAt,
        actor: item.user ? personName(item.user) : null,
        summary: auditSummary(item.action, item.oldValues, item.newValues),
      })),
    };
  }

  private validateCreate(body: CreateActivityDto) {
    if (!body.title?.trim()) throw new AppError('VALIDATION', 'El título es obligatorio.', 400);
    if (!body.startDate) throw new AppError('VALIDATION', 'La fecha de inicio es obligatoria.', 400);
    if (!body.allDay && !body.startTime) {
      throw new AppError('VALIDATION', 'Indique la hora de inicio o marque actividad de todo el día.', 400);
    }
    if (body.recipientMode === 'GROUP' && !Object.values(body.recipientFilters ?? {}).some((value) => value && value !== 'all')) {
      throw new AppError('VALIDATION', 'Aplique al menos un filtro para el grupo destinatario.', 400);
    }
    if (body.sourceModule && body.sourceScope === 'FILTERED') {
      if (!Object.values(body.sourceFilters ?? {}).some((value) => value && value !== 'all')) {
        throw new AppError('VALIDATION', 'Aplique al menos un filtro para los registros vinculados.', 400);
      }
    }
    if (body.sourceModule && body.sourceScope === 'SINGLE' && !body.sourceRecordId && !body.sourceRecordLabel) {
      throw new AppError('VALIDATION', 'Seleccione el registro vinculado.', 400);
    }
  }

  private scope(actor: ActorContext, companyId?: string) {
    if (companyId) return { companyId };
    if (isGeneralAdministrator(actor)) return {};
    return { companyId: { in: actor.memberships.map((membership) => membership.companyId) } };
  }

  private assert(actor: ActorContext, companyId: string, permission: string) {
    if (!canAccessCompany(actor, companyId) || !hasPermission(actor, permission, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso al centro de actividad de esta empresa.', 403);
    }
  }
}

function composeStartAt(date: string, time?: string | null) {
  if (!time) return new Date(`${date}T00:00:00.000-05:00`);
  return new Date(`${date}T${time}:00.000-05:00`);
}

function parseDateOnly(value: string) {
  return new Date(`${value.slice(0, 10)}T00:00:00.000-05:00`);
}

function formatDateOnly(value: Date) {
  const local = new Date(value.getTime() - 5 * 60 * 60 * 1000);
  const y = local.getUTCFullYear();
  const m = String(local.getUTCMonth() + 1).padStart(2, '0');
  const d = String(local.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTime(value: Date) {
  const local = new Date(value.getTime() - 5 * 60 * 60 * 1000);
  return `${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`;
}

function startOfLocalDay(value: Date) {
  return composeStartAt(formatDateOnly(value), null);
}

function endOfLocalDay(value: Date) {
  return new Date(`${formatDateOnly(value)}T23:59:59.999-05:00`);
}

function normalizeLeads(leads: number[], allDay: boolean) {
  const allowed = new Set(allDay ? [0, 1440] : [0, 10, 30, 60, 1440]);
  return [...new Set(leads.filter((value) => allowed.has(value)))].sort((a, b) => a - b);
}

function uniqueChannels(channels: string[]) {
  return [...new Set(channels.map((item) => item.toUpperCase()).filter((item) => item === 'SYSTEM' || item === 'EMAIL' || item === 'WHATSAPP'))];
}

function channelLabel(type: string) {
  if (type === 'EMAIL') return 'Correo electrónico';
  if (type === 'WHATSAPP') return 'WhatsApp';
  return 'Sistema';
}

function personName(user: { firstName: string; lastName: string; email: string }) {
  const name = `${user.firstName} ${user.lastName}`.trim();
  return name || user.email;
}

function auditSummary(action: string, oldValues: Prisma.JsonValue, newValues: Prisma.JsonValue) {
  if (action === 'ACTIVITY_CREATED') return 'Recordatorio registrado';
  if (action === 'ACTIVITY_UPDATED') return 'Registro actualizado';
  if (action === 'ACTIVITY_CANCELLED') return 'Recordatorio eliminado';
  if (action === 'ACTIVITY_STATUS') {
    const next = asRecord(newValues)?.status;
    const previous = asRecord(oldValues)?.status;
    if (typeof next === 'string' && typeof previous === 'string') {
      return `Estado actualizado de ${statusLabel(previous)} a ${statusLabel(next)}`;
    }
    if (typeof next === 'string') return `Estado actualizado a ${statusLabel(next)}`;
    return 'Cambio de estado';
  }
  return action;
}

function statusLabel(value: string) {
  const map: Record<string, string> = {
    PENDING: 'Pendiente',
    IN_PROGRESS: 'En proceso',
    DONE: 'Completado',
    CANCELLED: 'Cancelado',
    OVERDUE: 'Vencido',
  };
  return map[value] ?? value;
}

function asRecord(value: Prisma.JsonValue): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function uiCategoryToDb(value: string) {
  const map: Record<string, string> = {
    manual: 'MANUAL',
    internal: 'INTERNAL',
    payment: 'PAYMENT',
    contract: 'CONTRACT',
    service: 'SERVICE',
  };
  return map[value] ?? value.toUpperCase();
}

function deriveUiStatus(status: string, startAt: Date, allDay: boolean) {
  if (status === 'DONE' || status === 'CANCELLED') return STATUS_UI[status] ?? 'done';
  if (status === 'OVERDUE') return 'overdue';
  const threshold = allDay ? endOfLocalDay(startAt) : startAt;
  if ((status === 'PENDING' || status === 'IN_PROGRESS') && threshold.getTime() < Date.now()) return 'overdue';
  return STATUS_UI[status] ?? 'pending';
}

function asStringRecord(value: Prisma.JsonValue): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string') out[key] = item;
  }
  return out;
}

function hashKey(value: string) {
  return createHash('sha256').update(value).digest('hex').slice(0, 64);
}

function expandOccurrences(
  startAt: Date,
  rule: string,
  until: Date | null,
  from: Date,
  to: Date,
) {
  if (!rule || rule === 'NONE') {
    return startAt.getTime() >= from.getTime() && startAt.getTime() <= to.getTime() ? [startAt] : [];
  }
  const limit = until ? endOfLocalDay(until) : new Date(startAt.getTime() + 366 * 24 * 60 * 60 * 1000);
  const stepDays = rule === 'DAILY' ? 1 : rule === 'WEEKLY' || rule === 'CUSTOM' ? 7 : rule === 'BIWEEKLY' ? 14 : 0;
  const out: Date[] = [];
  let cursor = new Date(startAt);
  let guard = 0;
  while (cursor.getTime() <= limit.getTime() && guard < 400) {
    if (cursor.getTime() >= from.getTime() && cursor.getTime() <= to.getTime()) out.push(new Date(cursor));
    if (stepDays) {
      cursor = new Date(cursor.getTime() + stepDays * 24 * 60 * 60 * 1000);
    } else if (rule === 'MONTHLY') {
      const next = new Date(cursor);
      next.setUTCMonth(next.getUTCMonth() + 1);
      cursor = next;
    } else if (rule === 'YEARLY') {
      const next = new Date(cursor);
      next.setUTCFullYear(next.getUTCFullYear() + 1);
      cursor = next;
    } else {
      break;
    }
    guard += 1;
  }
  return out;
}

function buildReminderPlan(input: {
  activityId: string;
  startAt: Date;
  recurrenceRule: string;
  recurrenceUntil: Date | null;
  leadMinutes: number[];
  recipients: Array<{ id: string }>;
  channels: string[];
}) {
  const horizonEnd = input.recurrenceUntil
    ? endOfLocalDay(input.recurrenceUntil)
    : new Date(input.startAt.getTime() + 366 * 24 * 60 * 60 * 1000);
  const occurrences =
    input.recurrenceRule === 'NONE'
      ? [input.startAt]
      : expandOccurrences(input.startAt, input.recurrenceRule, input.recurrenceUntil, input.startAt, horizonEnd);
  const reminders: Array<{ id: string; activityId: string; leadMinutes: number; scheduledAt: Date; status: 'SCHEDULED' }> = [];
  const deliveries: Prisma.ActivityNotificationDeliveryCreateManyInput[] = [];
  for (const occurrence of occurrences) {
    for (const minutes of input.leadMinutes) {
      const scheduledAt = new Date(occurrence.getTime() - minutes * 60_000);
      if (scheduledAt.getTime() < Date.now() - 60_000) continue;
      const reminder = {
        id: randomUUID(),
        activityId: input.activityId,
        leadMinutes: minutes,
        scheduledAt,
        status: 'SCHEDULED' as const,
      };
      reminders.push(reminder);
      for (const recipient of input.recipients) {
        for (const channel of input.channels) {
          deliveries.push({
            activityId: input.activityId,
            recipientId: recipient.id,
            reminderId: reminder.id,
            channel,
            scheduledAt,
            status: 'SCHEDULED',
            idempotencyKey: hashKey(
              `${input.activityId}:${recipient.id}:${channel}:${minutes}:${scheduledAt.toISOString()}`,
            ),
          });
        }
      }
    }
  }
  return { reminders, deliveries };
}

function mapServiceStatus(label: string) {
  const map: Record<string, string> = {
    Activo: 'ACTIVE',
    Suspendido: 'SUSPENDED',
    'Pendiente de instalación': 'PENDING',
  };
  return map[label] ?? label;
}

function mapNodeType(label: string) {
  const map: Record<string, string> = {
    Principal: 'PRIMARY',
    Distribución: 'DISTRIBUTION',
    Acceso: 'ACCESS',
  };
  return map[label] ?? label;
}

function mapNodeStatus(label: string) {
  const map: Record<string, string> = {
    Operativo: 'ACTIVE',
    Alerta: 'WARNING',
    'Fuera de servicio': 'INACTIVE',
  };
  return map[label] ?? label;
}
