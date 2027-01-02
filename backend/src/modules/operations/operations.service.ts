import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import { assertMobileAppAuthorization } from '../identity/domain/mobile-app-authorization';
import { modalityError, moneyPairError, workTypeError } from './operations-rules';
import {
  buildMonthWeekBuckets,
  buildWeekBuckets,
  buildYearMonthBuckets,
  limaDayKey,
  limaStartOfToday,
  previousEquivalent,
  previousTrendWindow,
  resolveDashboardPeriod,
  resolveTrendWindow,
  variationPercent,
  type TrendGranularity,
} from './operations-dashboard.period';

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

@Injectable()
export class OperationsService {
  constructor(private readonly prisma: PrismaService) {}

  // --- Catálogo servicios / planes / convenios ---

  listServiceTypes(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, 'services.view');
    return this.prisma.serviceType.findMany({ where: { ...this.scope(actor, companyId), deletedAt: null }, orderBy: { name: 'asc' } });
  }

  async createServiceType(actor: ActorContext, input: { companyId: string; code: string; name: string; description?: string; isActive?: boolean }, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'services.manage');
    const row = await this.prisma.serviceType.create({
      data: {
        companyId: input.companyId,
        code: input.code.trim(),
        name: input.name.trim(),
        description: clean(input.description),
        isActive: input.isActive !== false,
      },
    });
    await this.audit(meta, actor, 'service_types.created', row.id, row.companyId, { code: row.code });
    return row;
  }

  async updateServiceType(actor: ActorContext, id: string, input: { code: string; name: string; description?: string; isActive?: boolean }, meta: RequestMeta) {
    const current = await this.prisma.serviceType.findUnique({ where: { id } });
    if (!current || !canAccessCompany(actor, current.companyId) || !hasPermission(actor, 'services.manage', current.companyId)) {
      throw new AppError('NOT_FOUND', 'El tipo de servicio no existe.', 404);
    }
    const row = await this.prisma.serviceType.update({
      where: { id },
      data: { code: input.code.trim(), name: input.name.trim(), description: clean(input.description), isActive: input.isActive !== false },
    });
    await this.audit(meta, actor, 'service_types.updated', id, current.companyId, { code: row.code });
    return row;
  }

  listPlans(actor: ActorContext, companyId?: string, onlyActive = false) {
    if (companyId) this.assert(actor, companyId, 'services.view');
    return this.prisma.servicePlan.findMany({
      where: { ...this.scope(actor, companyId), deletedAt: null, ...(onlyActive ? { isActive: true } : {}) },
      include: { serviceType: true },
      orderBy: { name: 'asc' },
    }).then((rows) => rows.map(presentPlan));
  }

  async createPlan(actor: ActorContext, input: PlanInput, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'services.manage');
    this.assertMoney(input);
    if (input.serviceTypeId) await this.assertType(actor, input.serviceTypeId, input.companyId);
    const row = await this.prisma.servicePlan.create({ data: this.planData(input), include: { serviceType: true } });
    await this.audit(meta, actor, 'service_plans.created', row.id, row.companyId, { code: row.code });
    return presentPlan(row);
  }

  async updatePlan(actor: ActorContext, id: string, input: PlanInput, meta: RequestMeta) {
    const current = await this.prisma.servicePlan.findUnique({ where: { id } });
    if (!current || !canAccessCompany(actor, current.companyId) || !hasPermission(actor, 'services.manage', current.companyId)) {
      throw new AppError('NOT_FOUND', 'El plan no existe.', 404);
    }
    this.assertMoney(input);
    if (input.serviceTypeId) await this.assertType(actor, input.serviceTypeId, current.companyId);
    const row = await this.prisma.servicePlan.update({
      where: { id },
      data: this.planData({ ...input, companyId: current.companyId }),
      include: { serviceType: true },
    });
    await this.audit(meta, actor, 'service_plans.updated', id, current.companyId, { code: row.code });
    return presentPlan(row);
  }

  listAgreements(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, 'services.view');
    return this.prisma.commercialAgreement.findMany({
      where: this.scope(actor, companyId),
      include: { customer: { select: { id: true, displayName: true, code: true, customerKind: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async createAgreement(actor: ActorContext, input: AgreementInput, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'services.manage');
    if (input.customerId) await this.assertCustomer(actor, input.customerId, input.companyId);
    const row = await this.prisma.$transaction(async (tx) => {
      if (input.customerId) {
        await tx.customer.update({ where: { id: input.customerId }, data: { customerKind: 'AGREEMENT' } });
      }
      return tx.commercialAgreement.create({ data: this.agreementData(input) });
    });
    await this.audit(meta, actor, 'agreements.created', row.id, row.companyId, { code: row.code });
    return row;
  }

  // --- Contratos ---

  listContracts(actor: ActorContext, query: { companyId?: string; customerId?: string; modality?: string; status?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'contracts.view');
    return this.prisma.serviceContract.findMany({
      where: {
        ...this.scope(actor, query.companyId),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.modality ? { modality: query.modality } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      include: { customer: { select: { id: true, displayName: true, code: true } }, serviceLinks: true },
      orderBy: { createdAt: 'desc' },
    }).then((rows) => rows.map(presentContract));
  }

  async getContract(actor: ActorContext, id: string) {
    const row = await this.prisma.serviceContract.findUnique({
      where: { id },
      include: {
        customer: true,
        stages: { orderBy: { sortOrder: 'asc' } },
        modifications: { orderBy: { createdAt: 'desc' } },
        serviceLinks: { include: { service: true } },
      },
    });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, 'contracts.view', row.companyId)) {
      throw new AppError('NOT_FOUND', 'El contrato no existe.', 404);
    }
    return {
      ...presentContract(row),
      stages: row.stages,
      modifications: row.modifications,
      services: row.serviceLinks.map((link) => link.service),
    };
  }

  async createContract(actor: ActorContext, input: ContractInput, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'contracts.manage');
    const modalityIssue = modalityError(input.modality);
    if (modalityIssue) throw new AppError('INVALID_CONTRACT', modalityIssue, 400);
    const moneyIssue = moneyPairError(input.amount, input.currency, 'Importe');
    if (moneyIssue) throw new AppError('INVALID_CONTRACT', moneyIssue, 400);
    await this.assertCustomer(actor, input.customerId, input.companyId);
    const serviceIds = input.serviceIds ?? [];
    for (const serviceId of serviceIds) await this.assertService(actor, serviceId, input.companyId);

    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.serviceContract.create({ data: this.contractData(input) });
      if (serviceIds.length > 0) {
        await tx.contractServiceLink.createMany({
          data: serviceIds.map((serviceId) => ({ contractId: created.id, serviceId })),
        });
      }
      return created;
    });
    await this.audit(meta, actor, 'contracts.created', row.id, row.companyId, { code: row.code, modality: row.modality });
    return presentContract(row);
  }

  async updateContract(actor: ActorContext, id: string, input: ContractInput, meta: RequestMeta) {
    const current = await this.prisma.serviceContract.findUnique({ where: { id } });
    if (!current || !canAccessCompany(actor, current.companyId) || !hasPermission(actor, 'contracts.manage', current.companyId)) {
      throw new AppError('NOT_FOUND', 'El contrato no existe.', 404);
    }
    const modalityIssue = modalityError(input.modality);
    if (modalityIssue) throw new AppError('INVALID_CONTRACT', modalityIssue, 400);
    const tracked = [
      ['status', current.status, input.status ?? current.status],
      ['amount', decimalText(current.amount), input.amount?.trim() || null],
      ['currency', current.currency, input.currency?.trim() || null],
      ['endsOn', dayText(current.endsOn), input.endsOn?.trim() || null],
    ] as const;
    const changes = tracked
      .filter(([, previous, next]) => String(previous ?? '') !== String(next ?? ''))
      .map(([field, previous, next]) => ({ field, previousValue: previous, nextValue: next, contractId: id, changedByUserId: actor.userId }));

    const row = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.serviceContract.update({ where: { id }, data: this.contractData({ ...input, companyId: current.companyId, customerId: current.customerId }) });
      if (changes.length > 0) await tx.contractModification.createMany({ data: changes });
      if (input.serviceIds) {
        await tx.contractServiceLink.deleteMany({ where: { contractId: id } });
        if (input.serviceIds.length > 0) {
          await tx.contractServiceLink.createMany({ data: input.serviceIds.map((serviceId) => ({ contractId: id, serviceId })) });
        }
      }
      return saved;
    });
    await this.audit(meta, actor, 'contracts.updated', id, current.companyId, { fields: changes.map((change) => change.field) });
    return presentContract(row);
  }

  async addStage(actor: ActorContext, contractId: string, input: StageInput, meta: RequestMeta) {
    const contract = await this.prisma.serviceContract.findUnique({ where: { id: contractId } });
    if (!contract || !canAccessCompany(actor, contract.companyId) || !hasPermission(actor, 'contracts.manage', contract.companyId)) {
      throw new AppError('NOT_FOUND', 'El contrato no existe.', 404);
    }
    const row = await this.prisma.contractStageEntry.create({
      data: {
        contractId,
        name: input.name.trim(),
        stageType: clean(input.stageType),
        occurredOn: day(input.occurredOn),
        responsible: clean(input.responsible),
        status: input.status?.trim() || 'PENDING',
        result: clean(input.result),
        sortOrder: input.sortOrder ?? 0,
      },
    });
    await this.audit(meta, actor, 'contracts.stage_added', contractId, contract.companyId, { stageId: row.id, name: row.name });
    return row;
  }

  // --- Órdenes y tareas ---

  listWorkOrders(actor: ActorContext, query: { companyId?: string; status?: string; workType?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'work_orders.view');
    return this.prisma.workOrder.findMany({
      where: {
        ...this.scope(actor, query.companyId),
        ...(query.status ? { status: query.status } : {}),
        ...(query.workType ? { workType: query.workType } : {}),
      },
      include: {
        customer: { select: { id: true, displayName: true, code: true } },
        service: { select: { id: true, name: true, planName: true } },
        tasks: { include: { assignments: { where: { unassignedAt: null }, include: { employee: { select: { id: true, firstName: true, lastName: true } } } } } },
      },
      orderBy: { createdAt: 'desc' },
    }).then((rows) => rows.map(presentOrder));
  }

  async getWorkOrder(actor: ActorContext, id: string) {
    const row = await this.prisma.workOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        service: true,
        contract: true,
        tasks: {
          include: {
            assignments: { include: { employee: { select: { id: true, firstName: true, lastName: true } } } },
            statusHistory: { orderBy: { createdAt: 'desc' } },
            evidences: true,
            conformityActs: { include: { signatures: true } },
          },
        },
      },
    });
    if (!row || !canAccessCompany(actor, row.companyId) || !hasPermission(actor, 'work_orders.view', row.companyId)) {
      throw new AppError('NOT_FOUND', 'La orden no existe.', 404);
    }
    return presentOrder(row);
  }

  async createWorkOrder(actor: ActorContext, input: WorkOrderInput, meta: RequestMeta) {
    this.assert(actor, input.companyId, 'work_orders.manage');
    const typeIssue = workTypeError(input.workType);
    if (typeIssue) throw new AppError('INVALID_WORK_ORDER', typeIssue, 400);
    await this.assertCustomer(actor, input.customerId, input.companyId);
    if (input.serviceId) await this.assertService(actor, input.serviceId, input.companyId);
    const code = input.code?.trim() || (await this.nextOrderCode(input.companyId));
    const row = await this.prisma.workOrder.create({
      data: {
        companyId: input.companyId,
        customerId: input.customerId,
        serviceId: input.serviceId ?? null,
        contractId: input.contractId ?? null,
        code,
        workType: input.workType,
        address: clean(input.address),
        latitude: decimal(input.latitude),
        longitude: decimal(input.longitude),
        description: clean(input.description),
        expectedResult: clean(input.expectedResult),
        priority: clean(input.priority),
        scheduledOn: day(input.scheduledOn),
        dueOn: day(input.dueOn),
        status: input.status?.trim() || 'PLANNED',
        supervisorEmployeeId: input.supervisorEmployeeId ?? null,
        observations: clean(input.observations),
        createdByUserId: actor.userId,
      },
    });
    await this.audit(meta, actor, 'work_orders.created', row.id, row.companyId, { code: row.code, workType: row.workType });
    return presentOrder(row);
  }

  async createTask(actor: ActorContext, workOrderId: string, input: TaskInput, meta: RequestMeta) {
    const order = await this.prisma.workOrder.findUnique({ where: { id: workOrderId } });
    if (!order || !canAccessCompany(actor, order.companyId) || !hasPermission(actor, 'work_orders.manage', order.companyId)) {
      throw new AppError('NOT_FOUND', 'La orden no existe.', 404);
    }
    const employeeIds = input.employeeIds ?? [];
    for (const employeeId of employeeIds) await this.assertEmployee(actor, employeeId, order.companyId);

    const row = await this.prisma.$transaction(async (tx) => {
      const year = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric' }).format(new Date());
      const prefix = `TAR-${year}-`;
      const latest = await tx.workTask.findFirst({
        where: { companyId: order.companyId, code: { startsWith: prefix } },
        orderBy: { code: 'desc' },
        select: { code: true },
      });
      const seq = String((Number.parseInt(latest?.code?.slice(prefix.length) ?? '0', 10) || 0) + 1).padStart(3, '0');
      const task = await tx.workTask.create({
        data: {
          companyId: order.companyId,
          code: `${prefix}${seq}`,
          workOrderId,
          customerId: order.customerId,
          title: input.title.trim(),
          taskType: order.workType === 'MAINTENANCE' ? 'CORRECTIVE_MAINTENANCE' : order.workType === 'INSTALLATION' ? 'INSTALLATION' : 'OTHER',
          description: clean(input.description),
          expectedResult: clean(input.expectedResult),
          status: input.status?.trim() || 'PENDING',
          priority: order.priority?.toUpperCase() === 'HIGH' || order.priority?.toUpperCase() === 'URGENT' ? order.priority.toUpperCase() : 'NORMAL',
          scheduledAt: stamp(input.scheduledAt),
          dueAt: stamp(input.dueAt),
          assignedByUserId: actor.userId,
          createdByUserId: actor.userId,
        },
      });
      await tx.taskStatusHistory.create({
        data: { taskId: task.id, fromStatus: null, toStatus: task.status, changedByUserId: actor.userId, source: 'web' },
      });
      if (employeeIds.length > 0) {
        await tx.taskAssignment.createMany({
          data: employeeIds.map((employeeId) => ({
            taskId: task.id,
            employeeId,
            isPrimary: input.primaryEmployeeId === employeeId || (employeeIds.length === 1 && employeeId === employeeIds[0]),
            assignedByUserId: actor.userId,
          })),
        });
      }
      return task;
    });
    await this.audit(meta, actor, 'tasks.created', row.id, order.companyId, { workOrderId, title: row.title });
    return row;
  }

  async changeTaskStatus(actor: ActorContext, taskId: string, input: { status: string; observation?: string }, meta: RequestMeta) {
    const task = await this.prisma.workTask.findUnique({ where: { id: taskId } });
    const canManage = hasPermission(actor, 'work_orders.manage', task?.companyId ?? null)
      || hasPermission(actor, 'mobile.access', task?.companyId ?? null)
      || hasPermission(actor, 'mobile.tasks.update', task?.companyId ?? null)
      || hasPermission(actor, 'mobile.installations.register', task?.companyId ?? null)
      || hasPermission(actor, 'mobile.admin.tasks.manage', task?.companyId ?? null)
      || isGeneralAdministrator(actor);
    if (!task || !canAccessCompany(actor, task.companyId) || !canManage) {
      throw new AppError('NOT_FOUND', 'La tarea no existe.', 404);
    }
    if (!hasPermission(actor, 'work_orders.manage', task.companyId) && !isGeneralAdministrator(actor)) {
      await assertMobileAppAuthorization(this.prisma, actor, task.companyId);
      if (!hasPermission(actor, 'mobile.admin.tasks.manage', task.companyId)) {
        const assigned = await this.prisma.taskAssignment.findFirst({
          where: { taskId: task.id, unassignedAt: null, employee: { userId: actor.userId } },
          select: { id: true },
        });
        if (!assigned) throw new AppError('FORBIDDEN', 'Solo puede actualizar tareas asignadas.', 403);
      }
    }
    const row = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.workTask.update({ where: { id: taskId }, data: { status: input.status.trim() } });
      await tx.taskStatusHistory.create({
        data: {
          taskId,
          fromStatus: task.status,
          toStatus: saved.status,
          changedByUserId: actor.userId,
          source: 'web',
          observation: clean(input.observation),
        },
      });
      return saved;
    });
    await this.audit(meta, actor, 'tasks.status_changed', taskId, task.companyId, { from: task.status, to: row.status });
    return row;
  }

  async performance(actor: ActorContext, companyId?: string) {
    if (companyId) this.assert(actor, companyId, 'work_orders.summary.view');
    const scope = this.scope(actor, companyId);
    const [orders, tasks, assignments] = await Promise.all([
      this.prisma.workOrder.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
      this.prisma.workTask.groupBy({ by: ['status'], where: { ...scope, deletedAt: null }, _count: { _all: true } }),
      this.prisma.taskAssignment.findMany({
        where: { unassignedAt: null, task: { ...scope, deletedAt: null } },
        include: { employee: { select: { id: true, firstName: true, lastName: true } }, task: { select: { status: true } } },
      }),
    ]);
    const byEmployee = new Map<string, { employeeId: string; name: string; assigned: number; completed: number }>();
    for (const item of assignments) {
      const key = item.employeeId;
      const current = byEmployee.get(key) ?? {
        employeeId: key,
        name: `${item.employee.firstName} ${item.employee.lastName}`.trim(),
        assigned: 0,
        completed: 0,
      };
      current.assigned += 1;
      if (item.task.status === 'COMPLETED' || item.task.status === 'DONE') current.completed += 1;
      byEmployee.set(key, current);
    }
    return {
      ordersByStatus: Object.fromEntries(orders.map((row) => [row.status, row._count._all])),
      tasksByStatus: Object.fromEntries(tasks.map((row) => [row.status, row._count._all])),
      byEmployee: [...byEmployee.values()],
      definitions: {
        assigned: 'Tareas con asignación activa',
        completed: 'Tareas con estado COMPLETED o DONE',
      },
    };
  }

  async dashboardSummary(actor: ActorContext, query: { companyId?: string; period?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'work_orders.summary.view');
    else if (!actor.memberships.some((m) => hasPermission(actor, 'work_orders.summary.view', m.companyId)) && !isGeneralAdministrator(actor)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para consultar el dashboard.', 403);
    }
    const scope = this.scope(actor, query.companyId);
    const range = resolveDashboardPeriod(query.period);
    const previous = previousEquivalent(range);
    const todayStart = limaStartOfToday();
    const tomorrow = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

    const [
      ordersCurrent,
      ordersPrevious,
      completedCurrent,
      completedPrevious,
      tasksLive,
      ordersLive,
      assignmentsLive,
      ordersByType,
      priorities,
      tasksForCompliance,
      completedHistoryCurrentRaw,
      completedHistoryPreviousRaw,
    ] = await Promise.all([
      this.prisma.workOrder.count({ where: { ...scope, createdAt: { gte: range.from, lt: range.to } } }),
      this.prisma.workOrder.count({ where: { ...scope, createdAt: { gte: previous.from, lt: previous.to } } }),
      this.prisma.taskStatusHistory.count({
        where: {
          toStatus: { in: [...COMPLETED_STATUSES] },
          createdAt: { gte: range.from, lt: range.to },
          task: scope,
        },
      }),
      this.prisma.taskStatusHistory.count({
        where: {
          toStatus: { in: [...COMPLETED_STATUSES] },
          createdAt: { gte: previous.from, lt: previous.to },
          task: scope,
        },
      }),
      this.prisma.workTask.findMany({
        where: { ...scope, status: { notIn: [...CANCELLED_STATUSES] } },
        select: {
          id: true,
          status: true,
          dueAt: true,
          assignments: { where: { unassignedAt: null }, select: { id: true } },
        },
      }),
      this.prisma.workOrder.findMany({
        where: { ...scope, status: { notIn: [...CANCELLED_STATUSES] } },
        select: { id: true, status: true },
      }),
      this.prisma.taskAssignment.findMany({
        where: {
          unassignedAt: null,
          task: { ...scope, status: { notIn: [...CANCELLED_STATUSES] } },
        },
        include: {
          employee: { select: { id: true, firstName: true, lastName: true } },
          task: { select: { id: true, status: true, dueAt: true } },
        },
      }),
      this.prisma.workOrder.groupBy({
        by: ['workType'],
        where: { ...scope, createdAt: { gte: range.from, lt: range.to } },
        _count: { _all: true },
      }),
      this.prisma.workOrder.findMany({
        where: { ...scope, createdAt: { gte: range.from, lt: range.to } },
        select: { priority: true },
      }),
      this.prisma.workTask.findMany({
        where: { ...scope, status: { notIn: [...CANCELLED_STATUSES] } },
        select: { id: true, status: true, dueAt: true, updatedAt: true, createdAt: true },
      }),
      this.prisma.taskStatusHistory.findMany({
        where: {
          toStatus: { in: [...COMPLETED_STATUSES] },
          createdAt: { gte: range.from, lt: range.to },
          task: scope,
        },
        select: { taskId: true, createdAt: true, task: { select: { dueAt: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.taskStatusHistory.findMany({
        where: {
          toStatus: { in: [...COMPLETED_STATUSES] },
          createdAt: { gte: previous.from, lt: previous.to },
          task: scope,
        },
        select: { taskId: true, createdAt: true, task: { select: { dueAt: true } } },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const completedHistoryCurrent = uniqueTaskCompletions(completedHistoryCurrentRaw);
    const completedHistoryPrevious = uniqueTaskCompletions(completedHistoryPreviousRaw);

    const completedFallbackCurrent = completedCurrent === 0
      ? await this.prisma.workTask.count({
          where: { ...scope, status: { in: [...COMPLETED_STATUSES] }, updatedAt: { gte: range.from, lt: range.to } },
        })
      : completedCurrent;
    const completedFallbackPrevious = completedPrevious === 0
      ? await this.prisma.workTask.count({
          where: { ...scope, status: { in: [...COMPLETED_STATUSES] }, updatedAt: { gte: previous.from, lt: previous.to } },
        })
      : completedPrevious;

    let completed = 0;
    let inProgress = 0;
    let pending = 0;
    let overdue = 0;
    let unassigned = 0;
    const attentionIds = new Set<string>();
    let dueToday = 0;
    let withDue = 0;
    let withoutDue = 0;

    for (const task of tasksLive) {
      const isCompleted = COMPLETED_STATUSES.includes(task.status as (typeof COMPLETED_STATUSES)[number]);
      const isOverdue = !isCompleted && task.dueAt != null && task.dueAt.getTime() < todayStart.getTime();
      if (isCompleted) completed += 1;
      else if (isOverdue) {
        overdue += 1;
        attentionIds.add(task.id);
      } else if (IN_PROGRESS_STATUSES.includes(task.status as (typeof IN_PROGRESS_STATUSES)[number])) inProgress += 1;
      else pending += 1;

      if (!isCompleted && task.assignments.length === 0) {
        unassigned += 1;
        attentionIds.add(task.id);
      }
      if (!isCompleted && task.dueAt && task.dueAt.getTime() >= todayStart.getTime() && task.dueAt.getTime() < tomorrow.getTime()) {
        dueToday += 1;
      }
    }

    const ordersInProgress = ordersLive.filter((order) => IN_PROGRESS_STATUSES.includes(order.status as (typeof IN_PROGRESS_STATUSES)[number])).length;
    const tasksInProgress = tasksLive.filter((task) => IN_PROGRESS_STATUSES.includes(task.status as (typeof IN_PROGRESS_STATUSES)[number])).length;

    const typeTotal = ordersByType.reduce((sum, row) => sum + row._count._all, 0);
    const ordersByIntervention: Array<{ code: string; label: string; count: number; percent: number }> = [
      ...WORK_TYPE_DASHBOARD.map((item) => {
        const found = ordersByType.find((row) => row.workType === item.code);
        const count = found?._count._all ?? 0;
        return {
          code: item.code,
          label: item.label,
          count,
          percent: typeTotal > 0 ? Math.round((count / typeTotal) * 100) : 0,
        };
      }),
      ...ordersByType
        .filter((row) => !WORK_TYPE_DASHBOARD.some((item) => item.code === row.workType))
        .map((row) => ({
          code: row.workType,
          label: row.workType,
          count: row._count._all,
          percent: typeTotal > 0 ? Math.round((row._count._all / typeTotal) * 100) : 0,
        })),
    ];

    const priorityBuckets = { URGENT: 0, HIGH: 0, NORMAL: 0, LOW: 0, NONE: 0 };
    for (const row of priorities) {
      priorityBuckets[normalizePriority(row.priority)] += 1;
    }
    const priorityTotal = priorities.length;
    const byPriority = [
      { code: 'URGENT', label: 'Urgente', count: priorityBuckets.URGENT, color: '#c96e68' },
      { code: 'HIGH', label: 'Alta', count: priorityBuckets.HIGH, color: '#d6a04b' },
      { code: 'NORMAL', label: 'Normal', count: priorityBuckets.NORMAL, color: '#3988a6' },
      { code: 'LOW', label: 'Baja', count: priorityBuckets.LOW, color: '#7da99e' },
      { code: 'NONE', label: 'Sin prioridad', count: priorityBuckets.NONE, color: '#91a5b1' },
    ].map((item) => ({
      ...item,
      percent: priorityTotal > 0 ? Math.round((item.count / priorityTotal) * 100) : 0,
    })).filter((item) => item.code !== 'NONE' || item.count > 0);

    const byEmployee = new Map<string, { employeeId: string; name: string; assigned: number; completed: number; dueInPeriod: number; completedDueInPeriod: number }>();
    for (const item of assignmentsLive) {
      const key = item.employeeId;
      const current = byEmployee.get(key) ?? {
        employeeId: key,
        name: `${item.employee.firstName} ${item.employee.lastName}`.trim(),
        assigned: 0,
        completed: 0,
        dueInPeriod: 0,
        completedDueInPeriod: 0,
      };
      current.assigned += 1;
      const done = COMPLETED_STATUSES.includes(item.task.status as (typeof COMPLETED_STATUSES)[number]);
      if (done) current.completed += 1;
      if (item.task.dueAt && item.task.dueAt.getTime() >= range.from.getTime() && item.task.dueAt.getTime() < range.to.getTime()) {
        current.dueInPeriod += 1;
        if (done) current.completedDueInPeriod += 1;
      }
      byEmployee.set(key, current);
    }
    const technicianWorkload = [...byEmployee.values()]
      .map((row) => {
        const complianceBase = row.dueInPeriod;
        const compliance = complianceBase > 0 ? Math.round((row.completedDueInPeriod / complianceBase) * 100) : (row.assigned > 0 ? Math.round((row.completed / row.assigned) * 100) : 0);
        return {
          employeeId: row.employeeId,
          name: row.name,
          assigned: row.assigned,
          completed: row.completed,
          compliancePercent: compliance,
        };
      })
      .sort((a, b) => b.assigned - a.assigned || a.name.localeCompare(b.name, 'es'))
      .slice(0, 8);

    let onTime = 0;
    let late = 0;
    const historySource = completedHistoryCurrent.length > 0 ? completedHistoryCurrent : [];
    if (historySource.length > 0) {
      for (const row of historySource) {
        if (!row.task.dueAt) continue;
        if (row.createdAt.getTime() <= row.task.dueAt.getTime()) onTime += 1;
        else late += 1;
      }
    } else {
      for (const task of tasksForCompliance) {
        if (!COMPLETED_STATUSES.includes(task.status as (typeof COMPLETED_STATUSES)[number])) continue;
        if (!task.dueAt) continue;
        if (task.updatedAt.getTime() < range.from.getTime() || task.updatedAt.getTime() >= range.to.getTime()) continue;
        if (task.updatedAt.getTime() <= task.dueAt.getTime()) onTime += 1;
        else late += 1;
      }
    }
    let previousOnTime = 0;
    let previousLate = 0;
    for (const row of completedHistoryPrevious) {
      if (!row.task.dueAt) continue;
      if (row.createdAt.getTime() <= row.task.dueAt.getTime()) previousOnTime += 1;
      else previousLate += 1;
    }
    for (const task of tasksForCompliance) {
      if (task.dueAt) withDue += 1;
      else withoutDue += 1;
    }
    const complianceDenom = onTime + late;
    const compliancePercent = complianceDenom > 0 ? Number(((onTime / complianceDenom) * 100).toFixed(1)) : 0;
    const previousDenom = previousOnTime + previousLate;
    const previousCompliance = previousDenom > 0 ? (previousOnTime / previousDenom) * 100 : null;
    const complianceDelta = previousCompliance == null ? null : Number((compliancePercent - previousCompliance).toFixed(1));

    const taskStatusTotal = completed + inProgress + pending + overdue;

    return {
      period: {
        key: query.period === 'week' || query.period === 'quarter' ? query.period : 'month',
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        label: range.label,
        timezone: 'America/Lima',
      },
      kpis: {
        ordersRegistered: {
          value: ordersCurrent,
          variationPercent: variationPercent(ordersCurrent, ordersPrevious),
        },
        tasksCompleted: {
          value: completedFallbackCurrent,
          variationPercent: variationPercent(completedFallbackCurrent, completedFallbackPrevious),
        },
        inExecution: {
          value: ordersInProgress + tasksInProgress,
          orders: ordersInProgress,
          tasks: tasksInProgress,
        },
        requireAttention: {
          value: attentionIds.size,
          overdue,
          unassigned,
        },
      },
      taskStatus: {
        total: taskStatusTotal,
        items: [
          { code: 'COMPLETED', label: 'Completadas', count: completed, color: '#1b927e' },
          { code: 'IN_PROGRESS', label: 'En ejecución', count: inProgress, color: '#3988a6' },
          { code: 'PENDING', label: 'Pendientes', count: pending, color: '#e2ad51' },
          { code: 'OVERDUE', label: 'Vencidas', count: overdue, color: '#d97972' },
        ].map((item) => ({
          ...item,
          percent: taskStatusTotal > 0 ? Math.round((item.count / taskStatusTotal) * 100) : 0,
        })),
      },
      ordersByType: {
        total: typeTotal,
        items: ordersByIntervention,
      },
      technicianWorkload: {
        items: technicianWorkload,
        note: 'Cumplimiento estimado sobre tareas con vencimiento en el periodo; la suma por técnico puede superar el total de tareas únicas.',
      },
      deadlineCompliance: {
        percent: compliancePercent,
        deltaPoints: complianceDelta,
        onTime,
        dueToday,
        overdueCompleted: late,
        withDueDate: withDue,
        withoutDueDate: withoutDue,
      },
      ordersByPriority: {
        total: priorityTotal,
        items: byPriority,
      },
      empty: ordersCurrent === 0 && completedFallbackCurrent === 0 && taskStatusTotal === 0,
    };
  }

  async dashboardTrend(actor: ActorContext, query: { companyId?: string; granularity?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'work_orders.summary.view');
    else if (!actor.memberships.some((m) => hasPermission(actor, 'work_orders.summary.view', m.companyId)) && !isGeneralAdministrator(actor)) {
      throw new AppError('FORBIDDEN', 'No tiene permiso para consultar el dashboard.', 403);
    }
    const scope = this.scope(actor, query.companyId);
    const granularity: TrendGranularity = query.granularity === 'month' || query.granularity === 'year' ? query.granularity : 'week';
    const range = resolveTrendWindow(granularity);
    const previous = previousTrendWindow(granularity, range);
    const tasks = await this.prisma.workTask.findMany({
      where: {
        ...scope,
        createdAt: { gte: previous.from, lt: range.to },
        status: { notIn: [...CANCELLED_STATUSES] },
      },
      select: { id: true, createdAt: true },
    });

    const buckets = granularity === 'week'
      ? buildWeekBuckets(range.from)
      : granularity === 'month'
        ? buildMonthWeekBuckets(range.from, range.to)
        : buildYearMonthBuckets(Number(limaDayKey(range.from).slice(0, 4)));

    const points = buckets.map((bucket) => {
      const value = tasks.filter((task) => task.createdAt.getTime() >= bucket.from.getTime() && task.createdAt.getTime() < bucket.to.getTime()).length;
      return { label: bucket.label, date: bucket.from.toISOString(), value };
    });
    const total = points.reduce((sum, point) => sum + point.value, 0);
    const previousTotal = tasks.filter((task) => task.createdAt.getTime() >= previous.from.getTime() && task.createdAt.getTime() < previous.to.getTime()).length;
    const maxValue = points.reduce((best, point) => Math.max(best, point.value), 0);
    const leaders = maxValue === 0 ? [] : points.filter((point) => point.value === maxValue);
    const peak = {
      label: leaders.length === 0 ? '—' : leaders.map((point) => point.label).join(', '),
      value: maxValue,
      shared: leaders.length > 1,
    };
    const peakIndex = leaders.length === 1 ? points.findIndex((point) => point.label === leaders[0]?.label && point.value === leaders[0]?.value) : -1;
    const previousPoint = peakIndex > 0 ? points[peakIndex - 1] : null;
    let insight = 'Sin variación destacada en el periodo seleccionado.';
    if (peak.value === 0) insight = 'Sin tareas en este intervalo.';
    else if (peak.shared) insight = `${peak.label} compartieron la mayor actividad del periodo.`;
    else if (previousPoint && previousPoint.value > 0) {
      const delta = Math.round(((peak.value - previousPoint.value) / previousPoint.value) * 100);
      insight = delta >= 0
        ? `${peak.label} registró un aumento de ${delta}% frente a ${previousPoint.label}.`
        : `${peak.label} registró una baja de ${Math.abs(delta)}% frente a ${previousPoint.label}.`;
    } else if (previousPoint) {
      insight = `${peak.label} concentró la mayor actividad del periodo.`;
    }

    return {
      granularity,
      period: {
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        timezone: 'America/Lima',
        label: range.label,
      },
      total,
      previousPeriodTotal: previousTotal,
      variationPercent: variationPercent(total, previousTotal),
      peak: { label: peak.label, value: peak.value, shared: peak.shared },
      insight,
      unit: granularity === 'week' ? 'Cantidad de tareas por día' : granularity === 'month' ? 'Cantidad de tareas por semana' : 'Cantidad de tareas por mes',
      points,
      empty: total === 0,
    };
  }

  private planData(input: PlanInput) {
    return {
      companyId: input.companyId,
      serviceTypeId: input.serviceTypeId ?? null,
      code: input.code.trim(),
      name: input.name.trim(),
      description: clean(input.description),
      capacity: clean(input.capacity),
      capacityUnit: clean(input.capacityUnit),
      currency: currency(input.currency),
      installationPrice: money(input.installationPrice),
      rentPrice: money(input.rentPrice),
      isActive: input.isActive !== false,
      validFrom: day(input.validFrom),
      validUntil: day(input.validUntil),
    };
  }

  private agreementData(input: AgreementInput) {
    return {
      companyId: input.companyId,
      customerId: input.customerId ?? null,
      code: input.code.trim(),
      name: input.name.trim(),
      agreementType: clean(input.agreementType),
      description: clean(input.description),
      locationLabel: clean(input.locationLabel),
      nodeLabel: clean(input.nodeLabel),
      status: input.status?.trim() || 'ACTIVE',
      startsOn: day(input.startsOn),
      endsOn: day(input.endsOn),
      responsible: clean(input.responsible),
      conditions: clean(input.conditions),
    };
  }

  private contractData(input: ContractInput) {
    return {
      companyId: input.companyId,
      customerId: input.customerId,
      code: input.code.trim(),
      modality: input.modality,
      status: input.status?.trim() || 'DRAFT',
      signedOn: day(input.signedOn),
      startsOn: day(input.startsOn),
      endsOn: day(input.endsOn),
      currency: currency(input.currency),
      amount: money(input.amount),
      paymentTerms: clean(input.paymentTerms),
      exchangeRate: money(input.exchangeRate),
      internalResponsible: clean(input.internalResponsible),
      presentationNote: clean(input.presentationNote),
      requirementsNote: clean(input.requirementsNote),
      economicProposalNote: clean(input.economicProposalNote),
      installationBusinessDays: input.installationBusinessDays ?? null,
      deadlineStartsOn: day(input.deadlineStartsOn),
      deadlineTargetOn: day(input.deadlineTargetOn),
      corporateFlow: clean(input.corporateFlow),
      observations: clean(input.observations),
    };
  }

  private async nextOrderCode(companyId: string) {
    const rows = await this.prisma.workOrder.findMany({ where: { companyId, code: { startsWith: 'OT-' } }, select: { code: true } });
    const max = rows.reduce((highest, row) => {
      const match = /^OT-(\d+)$/.exec(row.code);
      return match ? Math.max(highest, Number(match[1])) : highest;
    }, 0);
    return `OT-${String(max + 1).padStart(5, '0')}`;
  }

  private assertMoney(input: { installationPrice?: string; rentPrice?: string; currency?: string }) {
    const install = moneyPairError(input.installationPrice, input.currency, 'Instalación');
    if (install && input.installationPrice?.trim()) throw new AppError('INVALID_PLAN', install, 400);
    const rent = moneyPairError(input.rentPrice, input.currency, 'Renta');
    if (rent && input.rentPrice?.trim()) throw new AppError('INVALID_PLAN', rent, 400);
  }

  private async assertType(actor: ActorContext, id: string, companyId: string) {
    const row = await this.prisma.serviceType.findFirst({ where: { id, companyId } });
    if (!row || !canAccessCompany(actor, companyId)) throw new AppError('NOT_FOUND', 'El tipo de servicio no existe.', 404);
  }

  private async assertCustomer(actor: ActorContext, id: string, companyId: string) {
    const row = await this.prisma.customer.findFirst({ where: { id, companyId, deletedAt: null } });
    if (!row || !canAccessCompany(actor, companyId)) throw new AppError('NOT_FOUND', 'El cliente no existe.', 404);
  }

  private async assertService(actor: ActorContext, id: string, companyId: string) {
    const row = await this.prisma.customerService.findFirst({ where: { id, companyId } });
    if (!row || !canAccessCompany(actor, companyId)) throw new AppError('NOT_FOUND', 'El servicio no existe.', 404);
  }

  private async assertEmployee(actor: ActorContext, id: string, companyId: string) {
    const row = await this.prisma.employee.findFirst({ where: { id, companyId, deletedAt: null } });
    if (!row || !canAccessCompany(actor, companyId)) throw new AppError('NOT_FOUND', 'El personal no existe.', 404);
  }

  private scope(actor: ActorContext, companyId?: string) {
    if (companyId) return { companyId };
    if (isGeneralAdministrator(actor)) return {};
    return { companyId: { in: actor.memberships.map((membership) => membership.companyId) } };
  }

  private assert(actor: ActorContext, companyId: string, permission: string) {
    if (!canAccessCompany(actor, companyId) || !hasPermission(actor, permission, companyId)) {
      throw new AppError('FORBIDDEN', 'No tiene acceso a los registros de esta empresa.', 403);
    }
  }

  private async audit(meta: RequestMeta, actor: ActorContext, action: string, entityId: string | null, companyId: string | null, values: Prisma.InputJsonValue) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: action.split('.')[0] ?? 'operations',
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

interface PlanInput {
  companyId: string;
  serviceTypeId?: string;
  code: string;
  name: string;
  description?: string;
  capacity?: string;
  capacityUnit?: string;
  currency?: string;
  installationPrice?: string;
  rentPrice?: string;
  isActive?: boolean;
  validFrom?: string;
  validUntil?: string;
}

interface AgreementInput {
  companyId: string;
  customerId?: string;
  code: string;
  name: string;
  agreementType?: string;
  description?: string;
  locationLabel?: string;
  nodeLabel?: string;
  status?: string;
  startsOn?: string;
  endsOn?: string;
  responsible?: string;
  conditions?: string;
}

interface ContractInput {
  companyId: string;
  customerId: string;
  code: string;
  modality: string;
  status?: string;
  signedOn?: string;
  startsOn?: string;
  endsOn?: string;
  currency?: string;
  amount?: string;
  paymentTerms?: string;
  exchangeRate?: string;
  internalResponsible?: string;
  presentationNote?: string;
  requirementsNote?: string;
  economicProposalNote?: string;
  installationBusinessDays?: number;
  deadlineStartsOn?: string;
  deadlineTargetOn?: string;
  corporateFlow?: string;
  observations?: string;
  serviceIds?: string[];
}

interface StageInput {
  name: string;
  stageType?: string;
  occurredOn?: string;
  responsible?: string;
  status?: string;
  result?: string;
  sortOrder?: number;
}

interface WorkOrderInput {
  companyId: string;
  customerId: string;
  serviceId?: string;
  contractId?: string;
  code?: string;
  workType: string;
  address?: string;
  latitude?: string;
  longitude?: string;
  description?: string;
  expectedResult?: string;
  priority?: string;
  scheduledOn?: string;
  dueOn?: string;
  status?: string;
  supervisorEmployeeId?: string;
  observations?: string;
}

interface TaskInput {
  title: string;
  description?: string;
  expectedResult?: string;
  status?: string;
  scheduledAt?: string;
  dueAt?: string;
  employeeIds?: string[];
  primaryEmployeeId?: string;
}

function clean(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function currency(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function day(value?: string | null) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return new Date(`${trimmed}T00:00:00.000Z`);
}

function stamp(value?: string | null) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date;
}

function money(value?: string | null) {
  const trimmed = value?.trim().replace(',', '.');
  if (!trimmed) return null;
  return new Prisma.Decimal(trimmed);
}

function decimal(value?: string | null) {
  const trimmed = value?.trim().replace(',', '.');
  if (!trimmed) return null;
  return new Prisma.Decimal(trimmed);
}

function decimalText(value: Prisma.Decimal | null | undefined) {
  return value == null ? null : value.toFixed(2);
}

function dayText(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 10) : null;
}

function presentPlan(row: {
  installationPrice: Prisma.Decimal | null;
  rentPrice: Prisma.Decimal | null;
  validFrom: Date | null;
  validUntil: Date | null;
  serviceType?: unknown;
}) {
  return {
    ...row,
    installationPrice: decimalText(row.installationPrice),
    rentPrice: decimalText(row.rentPrice),
    validFrom: dayText(row.validFrom),
    validUntil: dayText(row.validUntil),
  };
}

function presentContract(row: {
  amount: Prisma.Decimal | null;
  exchangeRate: Prisma.Decimal | null;
  signedOn: Date | null;
  startsOn: Date | null;
  endsOn: Date | null;
  deadlineStartsOn: Date | null;
  deadlineTargetOn: Date | null;
}) {
  return {
    ...row,
    amount: decimalText(row.amount),
    exchangeRate: row.exchangeRate == null ? null : row.exchangeRate.toString(),
    signedOn: dayText(row.signedOn),
    startsOn: dayText(row.startsOn),
    endsOn: dayText(row.endsOn),
    deadlineStartsOn: dayText(row.deadlineStartsOn),
    deadlineTargetOn: dayText(row.deadlineTargetOn),
  };
}

function presentOrder(row: {
  latitude?: Prisma.Decimal | null;
  longitude?: Prisma.Decimal | null;
  scheduledOn?: Date | null;
  dueOn?: Date | null;
}) {
  return {
    ...row,
    latitude: row.latitude == null ? null : row.latitude.toString(),
    longitude: row.longitude == null ? null : row.longitude.toString(),
    scheduledOn: dayText(row.scheduledOn ?? null),
    dueOn: dayText(row.dueOn ?? null),
  };
}

const COMPLETED_STATUSES = ['COMPLETED', 'DONE'] as const;
const IN_PROGRESS_STATUSES = ['IN_PROGRESS', 'IN_EXECUTION', 'EXECUTING', 'STARTED', 'WORKING'] as const;
const CANCELLED_STATUSES = ['CANCELLED', 'CANCELED', 'ANULLED', 'VOID'] as const;

const WORK_TYPE_DASHBOARD = [
  { code: 'INSTALLATION', label: 'Instalaciones' },
  { code: 'MAINTENANCE', label: 'Mantenimiento' },
  { code: 'REMOVAL', label: 'Retiros' },
  { code: 'OTHER', label: 'Otros trabajos' },
] as const;

function normalizePriority(value: string | null | undefined): 'URGENT' | 'HIGH' | 'NORMAL' | 'LOW' | 'NONE' {
  const raw = (value ?? '').trim().toUpperCase();
  if (!raw) return 'NONE';
  if (['URGENT', 'URGENTE', 'CRITICAL', 'CRITICA', 'CRÍTICA'].includes(raw)) return 'URGENT';
  if (['HIGH', 'ALTA'].includes(raw)) return 'HIGH';
  if (['LOW', 'BAJA'].includes(raw)) return 'LOW';
  if (['NORMAL', 'MEDIUM', 'MEDIA', 'MEDIO'].includes(raw)) return 'NORMAL';
  return 'NONE';
}

function uniqueTaskCompletions(
  rows: Array<{ taskId: string; createdAt: Date; task: { dueAt: Date | null } }>,
) {
  const map = new Map<string, { taskId: string; createdAt: Date; task: { dueAt: Date | null } }>();
  for (const row of rows) {
    if (!map.has(row.taskId)) map.set(row.taskId, row);
  }
  return [...map.values()];
}
