import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import { assertMobileAppIfNeeded, canReadTasks, seesAllCompanyTasks, usesMobileTaskScope } from '../identity/domain/mobile-app-authorization';
import { limaDayKey } from './operations-dashboard.period';

const TASK_TYPES = [
  'INSTALLATION',
  'PREVENTIVE_MAINTENANCE',
  'CORRECTIVE_MAINTENANCE',
  'INCIDENT',
  'INSPECTION',
  'ADMINISTRATIVE',
  'OTHER',
] as const;

const PRIORITIES = ['URGENT', 'HIGH', 'NORMAL', 'LOW'] as const;
const CREATE_STATUSES = ['PENDING', 'IN_PROGRESS'] as const;
const COMPLETED = new Set(['COMPLETED', 'DONE']);
const CANCELLED = new Set(['CANCELLED', 'CANCELED', 'ANULLED', 'VOID']);
const EVIDENCE_STAGES = ['ARRIVAL', 'INITIAL', 'PROCESS', 'CLOSURE'] as const;

const TYPE_LABELS: Record<string, string> = {
  INSTALLATION: 'Instalación',
  PREVENTIVE_MAINTENANCE: 'Mantenimiento preventivo',
  CORRECTIVE_MAINTENANCE: 'Mantenimiento correctivo',
  INCIDENT: 'Avería / incidencia',
  INSPECTION: 'Inspección técnica',
  ADMINISTRATIVE: 'Trabajo administrativo',
  OTHER: 'Otro',
  MAINTENANCE: 'Mantenimiento',
  REMOVAL: 'Retiro',
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendiente',
  ASSIGNED: 'Pendiente',
  IN_PROGRESS: 'En ejecución',
  IN_REVIEW: 'En revisión',
  COMPLETED: 'Completada',
  DONE: 'Completada',
  OVERDUE: 'Vencida',
};

const PRIORITY_LABELS: Record<string, string> = {
  URGENT: 'Urgente',
  HIGH: 'Alta',
  NORMAL: 'Normal',
  LOW: 'Baja',
};

const STATUS_NOTES: Record<string, string> = {
  PENDING: 'Pendiente de inicio',
  ASSIGNED: 'Pendiente de inicio',
  IN_PROGRESS: 'Trabajo actualmente en curso',
  IN_REVIEW: 'Pendiente de validación',
  COMPLETED: 'Actividad finalizada',
  DONE: 'Actividad finalizada',
  OVERDUE: 'Requiere atención inmediata',
};

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

export interface RegisterTaskInput {
  companyId: string;
  title: string;
  taskType: string;
  description: string;
  expectedResult?: string;
  internalNotes?: string;
  customerId?: string | null;
  workOrderId?: string | null;
  predecessorTaskId?: string | null;
  priority?: string;
  status?: string;
  progress?: number;
  scheduledAt?: string;
  dueAt?: string;
  assignees?: Array<{ employeeId: string; isPrimary?: boolean }>;
  checklist?: { enabled?: boolean; items?: string[] };
  evidenceRequirements?: Array<{ stage: string; requiredCount: number }>;
}

@Injectable()
export class WorkTasksService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    actor: ActorContext,
    query: {
      companyId?: string;
      q?: string;
      status?: string;
      taskType?: string;
      priority?: string;
      page?: number;
      pageSize?: number;
      sort?: string;
    },
  ) {
    if (query.companyId) await this.assertTaskRead(actor, query.companyId);
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const where: Prisma.WorkTaskWhereInput = {
      ...this.scope(actor, query.companyId),
      ...this.mobileTaskScope(actor, query.companyId),
      deletedAt: null,
      ...(query.taskType ? { taskType: query.taskType } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.q?.trim()
        ? {
            OR: [
              { code: { contains: query.q.trim(), mode: 'insensitive' } },
              { title: { contains: query.q.trim(), mode: 'insensitive' } },
              { customer: { displayName: { contains: query.q.trim(), mode: 'insensitive' } } },
              { workOrder: { code: { contains: query.q.trim(), mode: 'insensitive' } } },
              {
                assignments: {
                  some: {
                    unassignedAt: null,
                    employee: {
                      OR: [
                        { firstName: { contains: query.q.trim(), mode: 'insensitive' } },
                        { lastName: { contains: query.q.trim(), mode: 'insensitive' } },
                      ],
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.workTask.findMany({
        where,
        include: taskListInclude,
        orderBy: sortOrder(query.sort),
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.workTask.count({ where }),
    ]);

    let items = rows.map((row) => presentTaskListItem(row));
    if (query.status === 'OVERDUE') items = items.filter((item) => item.status === 'OVERDUE');
    else if (query.status) items = items.filter((item) => item.status === query.status || (query.status === 'PENDING' && item.status === 'PENDING'));

    return {
      items,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
  }

  async summary(actor: ActorContext, taskId: string) {
    const row = await this.prisma.workTask.findFirst({
      where: { id: taskId, deletedAt: null },
      include: {
        ...taskListInclude,
        statusHistory: { orderBy: { createdAt: 'asc' }, take: 50 },
        checklistItems: { orderBy: { position: 'asc' } },
        evidenceRequirements: { orderBy: { position: 'asc' } },
        predecessorTask: { select: { id: true, code: true, title: true, status: true } },
      },
    });
    if (!row || !canAccessCompany(actor, row.companyId) || !canReadTasks(actor, row.companyId)) {
      throw new AppError('NOT_FOUND', 'La tarea ya no está disponible o no tienes permisos para consultarla.', 404);
    }
    if (usesMobileTaskScope(actor, row.companyId)) {
      const assigned = await this.prisma.taskAssignment.findFirst({
        where: { taskId: row.id, unassignedAt: null, employee: { userId: actor.userId } },
        select: { id: true },
      });
      if (!assigned) throw new AppError('NOT_FOUND', 'La tarea ya no está disponible o no tienes permisos para consultarla.', 404);
      if (!hasPermission(actor, 'mobile.access', row.companyId) && !hasPermission(actor, 'mobile.tasks.read', row.companyId) && row.taskType !== 'INSTALLATION') {
        throw new AppError('NOT_FOUND', 'La tarea ya no está disponible o no tienes permisos para consultarla.', 404);
      }
    }
    await assertMobileAppIfNeeded(this.prisma, actor, row.companyId, ['work_orders.view']);
    const canManage = hasPermission(actor, 'work_orders.manage', row.companyId) || hasPermission(actor, 'mobile.admin.tasks.manage', row.companyId) || isGeneralAdministrator(actor);
    const display = presentTaskListItem(row);
    const events = row.statusHistory.map((event) => ({
      id: event.id,
      eventType: event.toStatus,
      title: eventTitle(event.fromStatus, event.toStatus),
      description: event.observation,
      createdAt: event.createdAt.toISOString(),
      actorUserId: event.changedByUserId,
    }));
    if (events.length === 0) {
      events.push({
        id: `${row.id}-created`,
        eventType: 'CREATED',
        title: 'Tarea registrada',
        description: 'Registro en el sistema',
        createdAt: row.createdAt.toISOString(),
        actorUserId: row.createdByUserId ?? row.assignedByUserId ?? '',
      });
    }
    return {
      id: row.id,
      code: row.code,
      title: row.title,
      description: row.description,
      expectedResult: row.expectedResult,
      internalNotes: row.internalNotes,
      taskType: row.taskType,
      taskTypeLabel: TYPE_LABELS[row.taskType] ?? row.taskType,
      status: display.status,
      statusLabel: display.statusLabel,
      statusNote: STATUS_NOTES[display.status] ?? 'Estado operativo de la actividad',
      priority: row.priority,
      priorityLabel: PRIORITY_LABELS[row.priority] ?? row.priority,
      recordedStatus: row.status,
      progress: row.progress,
      scheduledAt: row.scheduledAt?.toISOString() ?? null,
      dueAt: row.dueAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      company: row.company ? { id: row.company.id, name: row.company.tradeName || row.company.legalName } : null,
      customer: row.customer
        ? { id: row.customer.id, name: row.customer.displayName, code: row.customer.code }
        : null,
      workOrder: row.workOrder ? { id: row.workOrder.id, code: row.workOrder.code } : null,
      predecessorTask: row.predecessorTask
        ? {
            id: row.predecessorTask.id,
            code: row.predecessorTask.code,
            title: row.predecessorTask.title,
            status: row.predecessorTask.status,
            statusLabel: STATUS_LABELS[row.predecessorTask.status] ?? row.predecessorTask.status,
          }
        : null,
      assignees: row.assignments.map((item) => ({
        id: item.employee.id,
        fullName: `${item.employee.firstName} ${item.employee.lastName}`.trim(),
        role: item.employee.jobTitle || 'Técnico',
        initials: initialsOf(item.employee.firstName, item.employee.lastName),
        isPrimary: item.isPrimary,
      })),
      events,
      checklist: {
        items: row.checklistItems.map((item) => ({
          id: item.id,
          title: item.title,
          completed: item.completed,
          position: item.position,
          completedAt: item.completedAt?.toISOString() ?? null,
        })),
        completedCount: row.checklistItems.filter((item) => item.completed).length,
        totalCount: row.checklistItems.length,
      },
      evidenceRequirements: row.evidenceRequirements.map((item) => ({
        stage: item.stage,
        requiredCount: item.requiredCount,
        isRequired: item.isRequired,
      })),
      permissions: { canEdit: canManage, canDelete: hasPermission(actor, 'work_orders.delete', row.companyId) || isGeneralAdministrator(actor) },
      operationalNote: operationalNote(display, row.workOrder?.code ?? null),
    };
  }

  async register(actor: ActorContext, input: RegisterTaskInput, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'work_orders.manage');
    const title = input.title?.trim();
    const description = input.description?.trim();
    if (!title) throw new AppError('VALIDATION', 'El nombre de la tarea es obligatorio.', 400);
    if (!description) throw new AppError('VALIDATION', 'La descripción e instrucciones son obligatorias.', 400);
    if (!TASK_TYPES.includes(input.taskType as (typeof TASK_TYPES)[number])) {
      throw new AppError('VALIDATION', 'El tipo de tarea no es válido.', 400);
    }
    const priority = (input.priority ?? 'NORMAL').toUpperCase();
    if (!PRIORITIES.includes(priority as (typeof PRIORITIES)[number])) {
      throw new AppError('VALIDATION', 'La prioridad no es válida.', 400);
    }
    const status = (input.status ?? 'PENDING').toUpperCase();
    if (!CREATE_STATUSES.includes(status as (typeof CREATE_STATUSES)[number])) {
      throw new AppError('VALIDATION', 'El estado inicial no está permitido.', 400);
    }
    const scheduledAt = stamp(input.scheduledAt);
    const dueAt = stamp(input.dueAt);
    if (!scheduledAt || !dueAt) throw new AppError('VALIDATION', 'Las fechas de inicio y límite son obligatorias.', 400);
    if (dueAt.getTime() < scheduledAt.getTime()) {
      throw new AppError('VALIDATION', 'La fecha límite no puede ser anterior a la fecha de inicio.', 400);
    }
    const progress = status === 'IN_PROGRESS' ? clampProgress(input.progress ?? 0) : 0;

    if (input.customerId) await this.assertCustomer(actor, input.customerId, input.companyId);
    if (input.workOrderId) await this.assertWorkOrder(actor, input.workOrderId, input.companyId);
    if (input.predecessorTaskId) await this.assertPredecessor(actor, input.predecessorTaskId, input.companyId, null);

    const assignees = uniqueAssignees(input.assignees ?? []);
    for (const item of assignees) await this.assertEmployee(actor, item.employeeId, input.companyId);
    if (assignees.length > 0 && !assignees.some((item) => item.isPrimary)) assignees[0]!.isPrimary = true;

    const checklistItems = input.checklist?.enabled
      ? (input.checklist.items ?? []).map((title) => title.trim()).filter(Boolean)
      : [];
    if (input.checklist?.enabled && checklistItems.length === 0) {
      throw new AppError('VALIDATION', 'El checklist activo no puede quedar vacío.', 400);
    }

    const evidence = normalizeEvidence(input.evidenceRequirements);
    const code = await this.nextCode(input.companyId);

    const row = await this.prisma.$transaction(async (tx) => {
      const task = await tx.workTask.create({
        data: {
          companyId: input.companyId,
          code,
          title,
          taskType: input.taskType,
          description,
          expectedResult: clean(input.expectedResult),
          internalNotes: clean(input.internalNotes),
          customerId: input.customerId || null,
          workOrderId: input.workOrderId || null,
          predecessorTaskId: input.predecessorTaskId || null,
          priority,
          status,
          progress,
          scheduledAt,
          dueAt,
          assignedByUserId: actor.userId,
          createdByUserId: actor.userId,
        },
      });
      await tx.taskStatusHistory.create({
        data: {
          taskId: task.id,
          fromStatus: null,
          toStatus: status,
          changedByUserId: actor.userId,
          source: 'web',
          observation: 'Tarea registrada',
        },
      });
      if (assignees.length > 0) {
        await tx.taskAssignment.createMany({
          data: assignees.map((item) => ({
            taskId: task.id,
            employeeId: item.employeeId,
            isPrimary: Boolean(item.isPrimary),
            assignedByUserId: actor.userId,
          })),
        });
      }
      if (checklistItems.length > 0) {
        await tx.taskChecklistItem.createMany({
          data: checklistItems.map((itemTitle, index) => ({
            taskId: task.id,
            title: itemTitle,
            position: index + 1,
            isRequired: true,
          })),
        });
      }
      if (evidence.length > 0) {
        await tx.taskEvidenceRequirement.createMany({
          data: evidence.map((item, index) => ({
            taskId: task.id,
            stage: item.stage,
            requiredCount: item.requiredCount,
            isRequired: item.requiredCount > 0,
            position: index + 1,
          })),
        });
      }
      return task;
    });

    await this.audit(meta, actor, 'tasks.registered', row.id, row.companyId, { code: row.code, title: row.title });
    return this.summary(actor, row.id);
  }

  async update(actor: ActorContext, taskId: string, input: Omit<RegisterTaskInput, 'companyId'>, meta: RequestMeta) {
    const current = await this.prisma.workTask.findFirst({
      where: { id: taskId, deletedAt: null },
      include: {
        assignments: { where: { unassignedAt: null } },
        checklistItems: { orderBy: { position: 'asc' } },
        evidenceRequirements: true,
      },
    });
    if (!current || !canAccessCompany(actor, current.companyId)) {
      throw new AppError('NOT_FOUND', 'La tarea no existe.', 404);
    }
    this.assert(actor, current.companyId, 'work_orders.manage');

    const title = input.title?.trim();
    const description = input.description?.trim();
    if (!title) throw new AppError('VALIDATION', 'El nombre de la tarea es obligatorio.', 400);
    if (!description) throw new AppError('VALIDATION', 'La descripción e instrucciones son obligatorias.', 400);
    if (!TASK_TYPES.includes(input.taskType as (typeof TASK_TYPES)[number])) {
      throw new AppError('VALIDATION', 'El tipo de tarea no es válido.', 400);
    }
    const priority = (input.priority ?? current.priority).toUpperCase();
    if (!PRIORITIES.includes(priority as (typeof PRIORITIES)[number])) {
      throw new AppError('VALIDATION', 'La prioridad no es válida.', 400);
    }
    const requestedStatus = (input.status ?? current.status).toUpperCase();
    const editableStatuses = new Set<string>([...CREATE_STATUSES, current.status]);
    if (!editableStatuses.has(requestedStatus)) {
      throw new AppError('VALIDATION', 'El estado indicado no se puede aplicar desde la edición de la tarea.', 400);
    }
    const scheduledAt = stamp(input.scheduledAt);
    const dueAt = stamp(input.dueAt);
    if (!scheduledAt || !dueAt) throw new AppError('VALIDATION', 'Las fechas de inicio y límite son obligatorias.', 400);
    if (dueAt.getTime() < scheduledAt.getTime()) {
      throw new AppError('VALIDATION', 'La fecha límite no puede ser anterior a la fecha de inicio.', 400);
    }
    const progress = requestedStatus === 'IN_PROGRESS'
      ? clampProgress(input.progress ?? current.progress)
      : requestedStatus === 'PENDING'
        ? 0
        : current.progress;

    if (input.customerId) await this.assertCustomer(actor, input.customerId, current.companyId);
    const workOrderId = input.workOrderId === undefined ? current.workOrderId : input.workOrderId;
    if (workOrderId) await this.assertWorkOrder(actor, workOrderId, current.companyId);
    if (input.predecessorTaskId) await this.assertPredecessor(actor, input.predecessorTaskId, current.companyId, current.id);

    const assignees = uniqueAssignees(input.assignees ?? []);
    for (const item of assignees) await this.assertEmployee(actor, item.employeeId, current.companyId);
    if (assignees.length > 0 && !assignees.some((item) => item.isPrimary)) assignees[0]!.isPrimary = true;

    const checklistItems = input.checklist?.enabled
      ? (input.checklist.items ?? []).map((itemTitle) => itemTitle.trim()).filter(Boolean)
      : [];
    if (input.checklist?.enabled && checklistItems.length === 0) {
      throw new AppError('VALIDATION', 'El checklist activo no puede quedar vacío.', 400);
    }
    const evidence = normalizeEvidence(input.evidenceRequirements);

    await this.prisma.$transaction(async (tx) => {
      await tx.workTask.update({
        where: { id: current.id },
        data: {
          title,
          taskType: input.taskType,
          description,
          expectedResult: clean(input.expectedResult),
          internalNotes: clean(input.internalNotes),
          customerId: input.customerId || null,
          workOrderId: workOrderId || null,
          predecessorTaskId: input.predecessorTaskId || null,
          priority,
          status: requestedStatus,
          progress,
          scheduledAt,
          dueAt,
        },
      });
      if (requestedStatus !== current.status) {
        await tx.taskStatusHistory.create({
          data: {
            taskId: current.id,
            fromStatus: current.status,
            toStatus: requestedStatus,
            changedByUserId: actor.userId,
            source: 'web',
            observation: 'Tarea actualizada',
          },
        });
      }

      const keepEmployees = new Set(assignees.map((item) => item.employeeId));
      const removed = current.assignments.filter((item) => !keepEmployees.has(item.employeeId));
      if (removed.length > 0) {
        await tx.taskAssignment.updateMany({
          where: { id: { in: removed.map((item) => item.id) } },
          data: { unassignedAt: new Date(), isPrimary: false },
        });
      }
      for (const item of assignees) {
        const existing = current.assignments.find((row) => row.employeeId === item.employeeId);
        if (existing) {
          await tx.taskAssignment.update({ where: { id: existing.id }, data: { isPrimary: Boolean(item.isPrimary) } });
        } else {
          await tx.taskAssignment.create({
            data: {
              taskId: current.id,
              employeeId: item.employeeId,
              isPrimary: Boolean(item.isPrimary),
              assignedByUserId: actor.userId,
            },
          });
        }
      }

      const unusedChecklist = [...current.checklistItems];
      for (const [index, itemTitle] of checklistItems.entries()) {
        const matchIndex = unusedChecklist.findIndex((row) => row.title === itemTitle);
        if (matchIndex >= 0) {
          const match = unusedChecklist.splice(matchIndex, 1)[0]!;
          await tx.taskChecklistItem.update({ where: { id: match.id }, data: { title: itemTitle, position: index + 1 } });
        } else {
          await tx.taskChecklistItem.create({
            data: { taskId: current.id, title: itemTitle, position: index + 1, isRequired: true },
          });
        }
      }
      if (unusedChecklist.length > 0) {
        await tx.taskChecklistItem.deleteMany({ where: { id: { in: unusedChecklist.map((item) => item.id) } } });
      }

      for (const [index, item] of evidence.entries()) {
        const existing = current.evidenceRequirements.find((row) => row.stage === item.stage);
        if (existing) {
          await tx.taskEvidenceRequirement.update({
            where: { id: existing.id },
            data: { requiredCount: item.requiredCount, isRequired: item.requiredCount > 0, position: index + 1 },
          });
        } else {
          await tx.taskEvidenceRequirement.create({
            data: {
              taskId: current.id,
              stage: item.stage,
              requiredCount: item.requiredCount,
              isRequired: item.requiredCount > 0,
              position: index + 1,
            },
          });
        }
      }
    });

    await this.audit(meta, actor, 'tasks.updated', current.id, current.companyId, { code: current.code, title });
    return this.summary(actor, current.id);
  }

  async softDelete(actor: ActorContext, taskId: string, meta: RequestMeta) {
    const task = await this.prisma.workTask.findFirst({ where: { id: taskId, deletedAt: null } });
    if (!task || !canAccessCompany(actor, task.companyId) || (!hasPermission(actor, 'work_orders.delete', task.companyId) && !isGeneralAdministrator(actor))) {
      throw new AppError('NOT_FOUND', 'La tarea no existe.', 404);
    }
    await this.prisma.workTask.update({ where: { id: taskId }, data: { deletedAt: new Date() } });
    await this.audit(meta, actor, 'tasks.deleted', taskId, task.companyId, { code: task.code });
    return { ok: true };
  }

  async search(
    actor: ActorContext,
    query: { companyId?: string; q?: string; excludeId?: string },
  ) {
    if (query.companyId) await this.assertTaskRead(actor, query.companyId);
    const q = query.q?.trim() ?? '';
    const rows = await this.prisma.workTask.findMany({
      where: {
        ...this.scope(actor, query.companyId),
        ...this.mobileTaskScope(actor, query.companyId),
        deletedAt: null,
        ...(query.excludeId ? { id: { not: query.excludeId } } : {}),
        ...(q
          ? {
              OR: [
                { code: { contains: q, mode: 'insensitive' } },
                { title: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        assignments: {
          where: { unassignedAt: null, isPrimary: true },
          take: 1,
          include: { employee: { select: { firstName: true, lastName: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 12,
    });
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      title: row.title,
      status: displayStatus(row.status, row.dueAt),
      statusLabel: STATUS_LABELS[displayStatus(row.status, row.dueAt)] ?? row.status,
      companyName: row.company.tradeName || row.company.legalName,
      responsible: row.assignments[0]
        ? `${row.assignments[0].employee.firstName} ${row.assignments[0].employee.lastName}`.trim()
        : 'Sin asignar',
    }));
  }

  /** Used by nested create under work order — ensure code exists. */
  async ensureCodeForLegacyCreate(tx: Prisma.TransactionClient, companyId: string) {
    return this.nextCode(companyId, tx);
  }

  private async nextCode(companyId: string, tx: Prisma.TransactionClient | PrismaService = this.prisma) {
    const year = limaDayKey(new Date()).slice(0, 4);
    const prefix = `TAR-${year}-`;
    const latest = await tx.workTask.findFirst({
      where: { companyId, code: { startsWith: prefix } },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const current = latest?.code?.slice(prefix.length) ?? '000';
    const next = String(Number.parseInt(current, 10) + 1 || 1).padStart(3, '0');
    return `${prefix}${next}`;
  }

  private async assertCustomer(actor: ActorContext, customerId: string, companyId: string) {
    const row = await this.prisma.customer.findFirst({ where: { id: customerId, companyId, deletedAt: null } });
    if (!row || !canAccessCompany(actor, companyId)) throw new AppError('VALIDATION', 'El cliente no es accesible.', 400);
  }

  private async assertWorkOrder(actor: ActorContext, workOrderId: string, companyId: string) {
    const row = await this.prisma.workOrder.findFirst({ where: { id: workOrderId, companyId } });
    if (!row || !canAccessCompany(actor, companyId)) throw new AppError('VALIDATION', 'La orden de trabajo no es accesible.', 400);
  }

  private async assertPredecessor(actor: ActorContext, predecessorId: string, companyId: string, selfId: string | null) {
    if (selfId && predecessorId === selfId) throw new AppError('VALIDATION', 'Una tarea no puede depender de sí misma.', 400);
    const row = await this.prisma.workTask.findFirst({ where: { id: predecessorId, companyId, deletedAt: null } });
    if (!row || !canAccessCompany(actor, companyId)) throw new AppError('VALIDATION', 'La tarea predecesora no es accesible.', 400);
    if (row.predecessorTaskId === selfId) throw new AppError('VALIDATION', 'La dependencia generaría un ciclo.', 400);
  }

  private async assertEmployee(actor: ActorContext, employeeId: string, companyId: string) {
    const row = await this.prisma.employee.findFirst({ where: { id: employeeId, companyId } });
    if (!row || !canAccessCompany(actor, companyId)) throw new AppError('VALIDATION', 'El trabajador no es asignable.', 400);
  }

  private scope(actor: ActorContext, companyId?: string) {
    if (companyId) return { companyId };
    return { companyId: { in: actor.memberships.map((membership) => membership.companyId) } };
  }

  private assert(actor: ActorContext, companyId: string, permission: string) {
    if (!canAccessCompany(actor, companyId) || !hasPermission(actor, permission, companyId)) {
      throw new AppError('FORBIDDEN', 'No autorizado.', 403);
    }
  }

  private async assertTaskRead(actor: ActorContext, companyId: string) {
    if (!canAccessCompany(actor, companyId) || !canReadTasks(actor, companyId)) {
      throw new AppError('FORBIDDEN', 'No autorizado.', 403);
    }
    await assertMobileAppIfNeeded(this.prisma, actor, companyId, ['work_orders.view']);
  }

  private mobileTaskScope(actor: ActorContext, companyId?: string): Prisma.WorkTaskWhereInput {
    if (!companyId || seesAllCompanyTasks(actor, companyId) || !usesMobileTaskScope(actor, companyId)) return {};
    const assigned = { assignments: { some: { unassignedAt: null, employee: { userId: actor.userId } } } };
    const canTasks = hasPermission(actor, 'mobile.access', companyId) || hasPermission(actor, 'mobile.tasks.read', companyId);
    const canInstallations = hasPermission(actor, 'mobile.access', companyId) || hasPermission(actor, 'mobile.installations.read', companyId);
    if (canInstallations && !canTasks) return { ...assigned, taskType: 'INSTALLATION' };
    return assigned;
  }

  private async audit(meta: RequestMeta, actor: ActorContext, action: string, entityId: string, companyId: string, details: Record<string, unknown>) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'tasks',
        entityId,
        companyId,
        userId: actor.userId,
        newValues: details as Prisma.InputJsonValue,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });
  }
}

const taskListInclude = {
  company: { select: { id: true, legalName: true, tradeName: true } },
  customer: { select: { id: true, displayName: true, code: true } },
  workOrder: { select: { id: true, code: true } },
  assignments: {
    where: { unassignedAt: null },
    include: { employee: { select: { id: true, firstName: true, lastName: true, jobTitle: true } } },
    orderBy: [{ isPrimary: 'desc' as const }, { assignedAt: 'asc' as const }],
  },
};

function presentTaskListItem(row: {
  id: string;
  code: string;
  title: string;
  description: string | null;
  taskType: string;
  status: string;
  priority: string;
  progress: number;
  scheduledAt: Date | null;
  dueAt: Date | null;
  createdAt: Date;
  company: { id: string; legalName: string; tradeName: string | null };
  customer: { id: string; displayName: string; code: string } | null;
  workOrder: { id: string; code: string } | null;
  assignments: Array<{
    isPrimary: boolean;
    employee: { id: string; firstName: string; lastName: string; jobTitle: string | null };
  }>;
}) {
  const status = displayStatus(row.status, row.dueAt);
  const primary = row.assignments.find((item) => item.isPrimary) ?? row.assignments[0] ?? null;
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description,
    taskType: row.taskType,
    taskTypeLabel: TYPE_LABELS[row.taskType] ?? row.taskType,
    status,
    statusLabel: STATUS_LABELS[status] ?? status,
    priority: row.priority,
    priorityLabel: PRIORITY_LABELS[row.priority] ?? row.priority,
    progress: row.progress,
    scheduledAt: row.scheduledAt?.toISOString() ?? null,
    dueAt: row.dueAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    company: { id: row.company.id, name: row.company.tradeName || row.company.legalName },
    customer: row.customer ? { id: row.customer.id, name: row.customer.displayName, code: row.customer.code } : null,
    workOrder: row.workOrder ? { id: row.workOrder.id, code: row.workOrder.code } : null,
    responsible: primary
      ? {
          id: primary.employee.id,
          fullName: `${primary.employee.firstName} ${primary.employee.lastName}`.trim(),
          initials: initialsOf(primary.employee.firstName, primary.employee.lastName),
          role: primary.employee.jobTitle || 'Técnico',
        }
      : null,
    assigneesCount: row.assignments.length,
  };
}

function displayStatus(status: string, dueAt: Date | null) {
  if (COMPLETED.has(status) || CANCELLED.has(status)) return status === 'DONE' ? 'COMPLETED' : status;
  if (dueAt && dueAt.getTime() < Date.now() && !COMPLETED.has(status)) return 'OVERDUE';
  if (status === 'ASSIGNED') return 'PENDING';
  return status;
}

function sortOrder(sort?: string): Prisma.WorkTaskOrderByWithRelationInput {
  if (sort === 'new') return { createdAt: 'desc' };
  if (sort === 'priority') return { priority: 'asc' };
  return { dueAt: 'asc' };
}

function stamp(value?: string | null) {
  if (!value?.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function clean(value?: string | null) {
  const text = value?.trim();
  return text ? text : null;
}

function clampProgress(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function uniqueAssignees(items: Array<{ employeeId: string; isPrimary?: boolean }>) {
  const map = new Map<string, { employeeId: string; isPrimary: boolean }>();
  for (const item of items) {
    if (!item.employeeId) continue;
    map.set(item.employeeId, { employeeId: item.employeeId, isPrimary: Boolean(item.isPrimary) || map.get(item.employeeId)?.isPrimary === true });
  }
  return [...map.values()];
}

function normalizeEvidence(items?: Array<{ stage: string; requiredCount: number }>) {
  const defaults = [
    { stage: 'ARRIVAL', requiredCount: 1 },
    { stage: 'INITIAL', requiredCount: 1 },
    { stage: 'PROCESS', requiredCount: 3 },
    { stage: 'CLOSURE', requiredCount: 2 },
  ];
  if (!items || items.length === 0) return defaults;
  return EVIDENCE_STAGES.map((stage, index) => {
    const found = items.find((item) => item.stage === stage);
    const count = Math.max(0, Math.min(20, Number(found?.requiredCount ?? defaults[index]!.requiredCount)));
    return { stage, requiredCount: count };
  });
}

function initialsOf(firstName: string, lastName: string) {
  return `${firstName?.[0] ?? ''}${lastName?.[0] ?? ''}`.toUpperCase() || '--';
}

function eventTitle(fromStatus: string | null, toStatus: string) {
  if (!fromStatus) return 'Tarea registrada';
  if (toStatus === 'IN_PROGRESS') return 'Ejecución iniciada';
  if (COMPLETED.has(toStatus)) return 'Tarea completada';
  if (toStatus === 'IN_REVIEW') return 'Enviada a revisión';
  return `Estado actualizado a ${STATUS_LABELS[toStatus] ?? toStatus}`;
}

function operationalNote(display: { status: string; workOrder?: { code: string } | null }, workOrderCode: string | null) {
  if (display.status === 'OVERDUE') return 'La fecha límite ha sido superada.';
  if (display.status === 'IN_REVIEW') return 'La tarea requiere revisión del supervisor.';
  if (workOrderCode) return `Esta tarea está vinculada a la orden ${workOrderCode}.`;
  return null;
}
