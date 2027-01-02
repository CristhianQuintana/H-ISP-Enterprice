import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import { effectiveScopedGrants } from '../identity/domain/user-registration';
import { effectiveGlobalGrants } from '../identity/domain/user-access';
import { NOTIFICATION_ACTIONS, RELATED_ROUTES, ruleForAction } from './notifications.events';

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private ingesting = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    void this.ingestRecent();
    this.timer = setInterval(() => {
      void this.ingestRecent();
    }, 8000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async unreadCount(actor: ActorContext) {
    if (!(await this.preferenceEnabled(actor.userId))) return { unreadCount: 0 };
    const unreadCount = await this.prisma.userNotification.count({
      where: { recipientUserId: actor.userId, isRead: false, ...this.scope(actor) },
    });
    return { unreadCount };
  }

  async recent(actor: ActorContext) {
    if (!(await this.preferenceEnabled(actor.userId))) return { items: [] };
    const items = await this.prisma.userNotification.findMany({
      where: { recipientUserId: actor.userId, ...this.scope(actor) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 5,
    });
    return { items: items.map((row) => this.present(actor, row)) };
  }

  async list(
    actor: ActorContext,
    query: { page?: number; limit?: number; status?: string; category?: string; from?: string; to?: string },
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(10, query.limit ?? 20));
    if (!(await this.preferenceEnabled(actor.userId))) {
      return { items: [], page, limit, total: 0, unreadCount: 0, recentDays: 0 };
    }
    const where: Prisma.UserNotificationWhereInput = {
      recipientUserId: actor.userId,
      ...this.scope(actor),
    };
    if (query.status === 'unread') where.isRead = false;
    if (query.status === 'read') where.isRead = true;
    if (query.category) where.category = query.category;
    if (query.from || query.to) {
      where.createdAt = {
        gte: query.from ? new Date(query.from) : undefined,
        lte: query.to ? new Date(query.to) : undefined,
      };
    }
    const [total, unreadCount, rows, oldest] = await Promise.all([
      this.prisma.userNotification.count({ where }),
      this.prisma.userNotification.count({ where: { recipientUserId: actor.userId, isRead: false, ...this.scope(actor) } }),
      this.prisma.userNotification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.userNotification.findFirst({
        where: { recipientUserId: actor.userId, ...this.scope(actor) },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      }),
    ]);
    const recentDays = oldest ? Math.max(1, Math.ceil((Date.now() - oldest.createdAt.getTime()) / 86_400_000)) : 0;
    return {
      items: rows.map((row) => this.present(actor, row)),
      page,
      limit,
      total,
      unreadCount,
      recentDays,
    };
  }

  async markRead(actor: ActorContext, id: string) {
    const row = await this.prisma.userNotification.findFirst({
      where: { id, recipientUserId: actor.userId, ...this.scope(actor) },
    });
    if (!row) throw new AppError('NOT_FOUND', 'La notificación no existe.', 404);
    if (row.isRead) return this.present(actor, row);
    const updated = await this.prisma.userNotification.update({
      where: { id: row.id },
      data: { isRead: true, readAt: new Date() },
    });
    return this.present(actor, updated);
  }

  async markAllRead(actor: ActorContext) {
    const result = await this.prisma.userNotification.updateMany({
      where: { recipientUserId: actor.userId, isRead: false, ...this.scope(actor) },
      data: { isRead: true, readAt: new Date() },
    });
    return { updated: result.count, unreadCount: 0 };
  }

  private scope(actor: ActorContext): Prisma.UserNotificationWhereInput {
    if (isGeneralAdministrator(actor)) return {};
    const companyIds = actor.memberships.map((item) => item.companyId);
    return {
      OR: [{ companyId: { in: companyIds } }, { companyId: null }],
    };
  }

  private present(
    actor: ActorContext,
    row: {
      id: string;
      title: string;
      message: string;
      category: string;
      eventType: string;
      sourceModule: string;
      priority: string;
      isRead: boolean;
      createdAt: Date;
      entityType: string | null;
      entityId: string | null;
      companyId: string | null;
    },
  ) {
    const related = row.entityType ? RELATED_ROUTES[row.entityType] : undefined;
    const canOpen =
      related &&
      (!row.companyId || canAccessCompany(actor, row.companyId)) &&
      hasPermission(actor, related.permission, row.companyId ?? actor.activeCompanyId);
    return {
      id: row.id,
      title: row.title,
      message: row.message,
      category: row.category,
      eventType: row.eventType,
      sourceModule: row.sourceModule,
      priority: row.priority,
      isRead: row.isRead,
      createdAt: row.createdAt.toISOString(),
      entity: row.entityType && row.entityId ? { type: row.entityType, id: row.entityId } : null,
      relatedPath: canOpen ? related.path : null,
    };
  }

  private async ingestRecent() {
    if (this.ingesting) return;
    this.ingesting = true;
    try {
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const logs = await this.prisma.auditLog.findMany({
        where: { createdAt: { gte: since }, action: { in: [...NOTIFICATION_ACTIONS] } },
        orderBy: { createdAt: 'desc' },
        take: 250,
      });
      for (const log of logs.reverse()) {
        const rule = ruleForAction(log.action);
        if (!rule) continue;
        const recipients = await this.recipients(log.companyId, rule.permission, log.userId);
        if (!recipients.length) continue;
        const message = describe(rule.title, log.action, log.newValues);
        for (const userId of recipients) {
          try {
            await this.prisma.userNotification.create({
              data: {
                companyId: log.companyId,
                recipientUserId: userId,
                eventType: rule.eventType,
                category: rule.category,
                title: rule.title,
                message,
                sourceModule: rule.sourceModule,
                entityType: rule.entityType,
                entityId: log.entityId,
                priority: rule.priority ?? 'normal',
                sourceAuditId: log.id,
                createdAt: log.createdAt,
              },
            });
          } catch (error) {
            if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
              throw error;
            }
          }
        }
      }
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : 'No se pudieron incorporar las notificaciones recientes.');
    } finally {
      this.ingesting = false;
    }
  }

  private async recipients(companyId: string | null, permission: string, actorUserId: string | null) {
    const companyScope = companyId ? { OR: [{ companyId }, { companyId: null }] } : { companyId: null };
    const [assignments, grants] = await Promise.all([
      this.prisma.userRoleAssignment.findMany({
        where: {
          isActive: true,
          ...companyScope,
          role: {
            isActive: true,
            permissions: { some: { isGranted: true, permission: { code: permission } } },
          },
          user: { isActive: true },
        },
        select: { userId: true },
      }),
      this.prisma.userPermissionGrant.findMany({
        where: {
          permissionCode: permission,
          ...companyScope,
          user: { isActive: true },
        },
        select: { userId: true },
      }),
    ]);
    const ids = new Set([...assignments.map((item) => item.userId), ...grants.map((item) => item.userId)]);
    const scopedUsers = await this.prisma.user.findMany({
      where: {
        scopedAccess: true,
        OR: [
          { id: { in: [...ids] } },
          ...(companyId
            ? [{
                isActive: true,
                memberships: { some: { companyId, isActive: true } },
                permissionOverrides: { some: { isGranted: true, permission: { code: permission } } },
              }]
            : []),
        ],
      },
      include: {
        memberships: { where: { isActive: true, company: { isActive: true } } },
        roleAssignments: {
          where: { isActive: true, role: { isActive: true } },
          include: { role: { include: { permissions: { where: { isGranted: true }, include: { permission: true } } } } },
        },
        permissionGrants: true,
        permissionOverrides: { include: { permission: { select: { code: true } } } },
      },
    });
    for (const user of scopedUsers) {
      ids.delete(user.id);
      if (!companyId || !user.isActive || user.accountStatus !== 'ACTIVE') continue;
      const membershipIds = new Set(user.memberships.map((membership) => membership.companyId));
      if (!membershipIds.has(companyId)) continue;
      const base = user.roleAssignments.map((assignment) => ({
        assignmentId: assignment.id,
        roleCode: assignment.role.code,
        roleName: assignment.role.name,
        companyId: assignment.companyId,
        permissions: assignment.role.permissions.map((item) => item.permission.code),
      }));
      const direct = user.permissionGrants.map((grant) => ({
        assignmentId: grant.id,
        roleCode: 'direct_grant',
        roleName: 'Permisos directos',
        companyId: grant.companyId,
        permissions: [grant.permissionCode],
      }));
      const effective = effectiveScopedGrants([...base, ...direct], user.permissionOverrides, membershipIds);
      if (
        effective.some(
          (grant) =>
            (grant.companyId === null || grant.companyId === companyId) &&
            grant.permissions.includes(permission),
        )
      ) {
        ids.add(user.id);
      }
    }
    const customizedGlobal = await this.prisma.user.findMany({
      where: { scopedAccess: false, permissionOverrides: { some: {} } },
      select: {
        id: true,
        isActive: true,
        permissionOverrides: { include: { permission: { select: { code: true } } } },
        roleAssignments: {
          where: { isActive: true, role: { isActive: true } },
          include: { role: { include: { permissions: { where: { isGranted: true }, include: { permission: true } } } } },
        },
        permissionGrants: true,
      },
    });
    for (const user of customizedGlobal) {
      ids.delete(user.id);
      if (!user.isActive) continue;
      const base = [
        ...user.roleAssignments.map((assignment) => ({
          assignmentId: assignment.id,
          roleCode: assignment.role.code,
          roleName: assignment.role.name,
          companyId: assignment.companyId,
          permissions: assignment.role.permissions.map((item) => item.permission.code),
        })),
        ...user.permissionGrants.map((grant) => ({
          assignmentId: grant.id,
          roleCode: 'direct_grant',
          roleName: 'Permisos directos',
          companyId: grant.companyId,
          permissions: [grant.permissionCode],
        })),
      ];
      const effective = effectiveGlobalGrants(base, user.permissionOverrides);
      if (effective.some((grant) => (grant.companyId === null || grant.companyId === companyId) && grant.permissions.includes(permission))) {
        ids.add(user.id);
      }
    }
    if (actorUserId) ids.add(actorUserId);
    if (ids.size === 0) return [];
    const enabled = await this.prisma.user.findMany({
      where: { id: { in: [...ids] }, internalNotificationsEnabled: true },
      select: { id: true },
    });
    return enabled.map((user) => user.id);
  }

  private async preferenceEnabled(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { internalNotificationsEnabled: true },
    });
    return user?.internalNotificationsEnabled ?? true;
  }
}

function describe(title: string, action: string, values: Prisma.JsonValue | null) {
  if (values && typeof values === 'object' && !Array.isArray(values)) {
    const record = values as Record<string, unknown>;
    const code = typeof record.code === 'string' ? record.code : typeof record.movementCode === 'string' ? record.movementCode : null;
    const name = typeof record.name === 'string' ? record.name : typeof record.title === 'string' ? record.title : null;
    const amount = typeof record.amount === 'string' || typeof record.amount === 'number' ? String(record.amount) : null;
    if (amount && code) return `${title}: S/ ${amount} · ${code}.`;
    if (amount) return `${title}: S/ ${amount}.`;
    if (code && name) return `${title}: ${code} · ${name}.`;
    if (code) return `${title}: ${code}.`;
    if (name) return `${title}: ${name}.`;
  }
  return `${title}. Evento ${action} registrado en el sistema.`;
}
