import { Injectable } from '@nestjs/common';
import { createReadStream, existsSync } from 'node:fs';
import path from 'node:path';
import { Prisma } from '@prisma/client';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../platform/database/prisma.service';
import { AppError } from '../../shared/errors/app-error';
import { getCorrelationId } from '../../shared/kernel/correlation';
import { canAccessCompany, hasPermission, isGeneralAdministrator, type ActorContext } from '../identity/domain/authorization';
import { limaDayKey } from './operations-dashboard.period';

const GPS_STALE_MS = 60 * 60 * 1000;
const COMPLETED = new Set(['COMPLETED', 'DONE']);
const CANCELLED = new Set(['CANCELLED', 'CANCELED', 'ANULLED', 'VOID']);
const IN_PROGRESS = new Set(['IN_PROGRESS']);
const PENDING = new Set(['PENDING', 'ASSIGNED']);
const EVIDENCE_STAGES = [
  { id: 'arrival', keys: ['ARRIVAL', 'arrival', 'LLEGADA'], name: 'Llegada', icon: '⌖' },
  { id: 'initial', keys: ['INITIAL', 'initial', 'ESTADO_INICIAL', 'START'], name: 'Estado inicial', icon: '▧' },
  { id: 'process', keys: ['PROCESS', 'process', 'PROCESO'], name: 'Proceso', icon: '⚙' },
  { id: 'close', keys: ['CLOSURE', 'CLOSE', 'close', 'CIERRE'], name: 'Cierre', icon: '✓' },
] as const;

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
  IN_REVIEW: 'Pendiente de aprobación',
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

const APPROVAL_LABELS: Record<string, string> = {
  NONE: 'Sin revisión',
  PENDING_REVIEW: 'Pendiente de aprobación',
  APPROVED: 'Aprobada por administración',
  RETURNED: 'Devuelta para corrección',
};

interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

type OpState = 'task' | 'route' | 'wait' | 'off';

@Injectable()
export class TechnicalFollowUpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async overview(actor: ActorContext, query: { companyId?: string; q?: string; state?: string }) {
    if (query.companyId) this.assert(actor, query.companyId, 'work_orders.followup.records.view');
    const companyScope = this.companyScope(actor, query.companyId);
    const employees = await this.prisma.employee.findMany({
      where: {
        ...companyScope,
        deletedAt: null,
        employmentStatus: { in: ['ACTIVE', 'ON_LEAVE'] },
      },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        locationReports: { orderBy: { recordedAt: 'desc' }, take: 1 },
        taskAssignments: {
          where: { unassignedAt: null, task: { deletedAt: null } },
          include: {
            task: {
              include: {
                customer: { select: { id: true, displayName: true, code: true, zone: true, district: true } },
              },
            },
          },
          orderBy: { assignedAt: 'desc' },
        },
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });

    const now = Date.now();
    let items = employees.map((employee) => presentTechnicianCard(employee, now));
    const q = query.q?.trim().toLowerCase();
    if (q) {
      items = items.filter(
        (item) =>
          item.fullName.toLowerCase().includes(q) ||
          item.currentTask?.title.toLowerCase().includes(q) ||
          item.currentTask?.code.toLowerCase().includes(q) ||
          item.jobTitle.toLowerCase().includes(q),
      );
    }
    if (query.state && query.state !== 'all') {
      items = items.filter((item) => item.operationalStatus === query.state);
    }

    const withGps = items.filter((item) => item.location).length;
    const inExecution = items.filter((item) => item.operationalStatus === 'task').length;
    const attention = items.filter((item) => item.operationalStatus === 'off' || (item.currentTask?.status === 'OVERDUE')).length;

    return {
      kpis: {
        technicians: items.length,
        inField: withGps,
        inExecution,
        requireAttention: attention,
        inFieldPercent: items.length ? Math.round((withGps / items.length) * 100) : 0,
      },
      items,
      companies: uniqueCompanies(items),
      empty: items.length === 0,
      updatedAt: new Date().toISOString(),
    };
  }

  async technician(actor: ActorContext, employeeId: string, query: { period?: string }) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, deletedAt: null },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        area: { select: { id: true, name: true } },
        locationReports: { orderBy: { recordedAt: 'desc' }, take: 1 },
        user: { select: { id: true, lastLoginAt: true, accountStatus: true, isActive: true } },
      },
    });
    if (!employee || !canAccessCompany(actor, employee.companyId) || !hasPermission(actor, 'work_orders.followup.records.view', employee.companyId)) {
      throw new AppError('NOT_FOUND', 'El técnico no está disponible o no tienes permisos.', 404);
    }

    const period = resolvePeriod(query.period);
    const assignments = await this.prisma.taskAssignment.findMany({
      where: {
        employeeId,
        unassignedAt: null,
        task: { deletedAt: null, companyId: employee.companyId },
      },
      include: {
        task: {
          include: {
            customer: { select: { id: true, displayName: true, code: true } },
            company: { select: { id: true, legalName: true, tradeName: true } },
          },
        },
      },
      orderBy: { assignedAt: 'desc' },
    });

    const now = Date.now();
    const tasks = assignments.map((row) => presentTaskBrief(row.task));
    const periodTasks = tasks.filter((task) => {
      const stamp = task.createdAt ? new Date(task.createdAt).getTime() : 0;
      return stamp >= period.from.getTime() && stamp <= period.to.getTime();
    });
    const metrics = computeMetrics(periodTasks.length ? periodTasks : tasks);
    const card = presentTechnicianCard(
      {
        ...employee,
        taskAssignments: assignments,
        locationReports: employee.locationReports,
      },
      now,
    );

    const canViewPersonal =
      hasPermission(actor, 'staff.view', employee.companyId) ||
      hasPermission(actor, 'employees.manage', employee.companyId) ||
      isGeneralAdministrator(actor);

    return {
      technician: {
        id: employee.id,
        fullName: fullName(employee),
        initials: initialsOf(employee.firstName, employee.lastName),
        jobTitle: employee.jobTitle || 'Personal técnico',
        company: {
          id: employee.company.id,
          name: employee.company.tradeName || employee.company.legalName,
        },
        area: employee.area?.name ?? employee.department ?? null,
        employmentStatus: employee.employmentStatus,
        hasPhoto: Boolean(employee.photoPath),
        photoUrl: employee.photoPath ? `/api/v1/employees/${employee.id}/photo` : null,
        operationalStatus: card.operationalStatus,
        operationalStatusLabel: card.operationalStatusLabel,
        location: card.location,
        currentTask: card.currentTask,
        personal: canViewPersonal
          ? {
              documentType: employee.documentType,
              documentNumber: employee.documentNumber,
              phone: employee.corporatePhone || employee.personalPhone,
              email: employee.corporateEmail || employee.personalEmail,
              address: employee.address,
              locationLabel: [employee.locationDistrict, employee.locationProvince, employee.locationDepartment]
                .filter(Boolean)
                .join(', '),
              hireDate: employee.employmentStartDate?.toISOString().slice(0, 10) ?? null,
              workSchedule: employee.workSchedule,
            }
          : null,
        device: {
          app: 'SIGO',
          lastConnection: employee.user?.lastLoginAt?.toISOString() ?? card.location?.recordedAt ?? null,
          sessionStatus: !employee.user
            ? 'Sin cuenta'
            : employee.user.isActive && employee.user.accountStatus === 'ACTIVE'
              ? 'Autenticada'
              : employee.user.accountStatus,
        },
      },
      period: { key: period.key, label: period.label, from: period.from.toISOString(), to: period.to.toISOString() },
      metrics,
      charts: buildCharts(periodTasks.length ? periodTasks : tasks, metrics, period.key),
      tasks,
      permissions: {
        canApprove: hasPermission(actor, 'work_orders.manage', employee.companyId) || isGeneralAdministrator(actor),
        canViewPersonal,
        canExport:
          hasPermission(actor, 'reports.view', employee.companyId) ||
          hasPermission(actor, 'work_orders.followup.records.view', employee.companyId) ||
          isGeneralAdministrator(actor),
      },
    };
  }

  async taskFollowUp(actor: ActorContext, taskId: string, employeeId?: string) {
    const task = await this.prisma.workTask.findFirst({
      where: { id: taskId, deletedAt: null },
      include: {
        company: { select: { id: true, legalName: true, tradeName: true } },
        customer: {
          select: {
            id: true,
            displayName: true,
            code: true,
            zone: true,
            district: true,
            installationAddress: true,
            latitude: true,
            longitude: true,
          },
        },
        statusHistory: { orderBy: { createdAt: 'asc' }, take: 80 },
        evidences: { orderBy: { capturedAt: 'asc' } },
        comments: { orderBy: { createdAt: 'asc' } },
        assignments: {
          where: { unassignedAt: null },
          include: { employee: { select: { id: true, firstName: true, lastName: true, jobTitle: true, markerColor: true } } },
        },
        locationReports: { orderBy: { recordedAt: 'desc' }, take: 1 },
      },
    });
    if (!task || !canAccessCompany(actor, task.companyId) || !hasPermission(actor, 'work_orders.followup.records.view', task.companyId)) {
      throw new AppError('NOT_FOUND', 'La tarea no está disponible.', 404);
    }

    const technician =
      (employeeId ? task.assignments.find((item) => item.employeeId === employeeId) : null) ??
      task.assignments.find((item) => item.isPrimary) ??
      task.assignments[0] ??
      null;

    const brief = presentTaskBrief(task);
    const stages = EVIDENCE_STAGES.map((stage) => {
      const photos = task.evidences
        .filter((evidence) => stage.keys.includes(evidence.category as never) || stage.keys.includes(evidence.category.toUpperCase() as never))
        .map((evidence, index) => ({
          id: evidence.id,
          index: index + 1,
          label: `FOTO ${String(index + 1).padStart(2, '0')}`,
          capturedAt: evidence.capturedAt.toISOString(),
          mimeType: evidence.mimeType,
          fileName: evidence.fileName,
          sizeBytes: Number(evidence.sizeBytes),
          downloadUrl: `/api/v1/tasks/${task.id}/evidences/${evidence.id}/download`,
          previewUrl: `/api/v1/tasks/${task.id}/evidences/${evidence.id}/download?inline=1`,
        }));
      const last = photos[photos.length - 1];
      const stageComments = task.comments.filter((comment) => comment.stage && stage.keys.includes(comment.stage as never));
      return {
        id: stage.id,
        name: stage.name,
        icon: stage.icon,
        count: photos.length,
        recordedAt: last?.capturedAt ?? null,
        comment: stageComments[stageComments.length - 1]?.body ?? null,
        photos,
      };
    });

    const events = buildExecutionEvents(task.statusHistory, brief, task.customer);

    let liveLocation = null as null | {
      latitude: number;
      longitude: number;
      accuracyMeters: number | null;
      recordedAt: string;
      stale: boolean;
      placeLabel: string | null;
    };
    const report = task.locationReports[0];
    if (report) {
      const stale = Date.now() - report.recordedAt.getTime() > GPS_STALE_MS;
      liveLocation = {
        latitude: Number(report.latitude),
        longitude: Number(report.longitude),
        accuracyMeters: report.accuracyMeters == null ? null : Number(report.accuracyMeters),
        recordedAt: report.recordedAt.toISOString(),
        stale,
        placeLabel: task.customer?.zone || task.customer?.district || task.customer?.installationAddress || null,
      };
    }

    const canApprove = hasPermission(actor, 'work_orders.manage', task.companyId) || isGeneralAdministrator(actor);
    const approvalStatus = normalizeApproval(task.approvalStatus, brief.status, brief.progress);

    return {
      task: {
        ...brief,
        description: task.description,
        expectedResult: task.expectedResult,
        approvalStatus,
        approvalStatusLabel: APPROVAL_LABELS[approvalStatus] ?? approvalStatus,
        approvedAt: task.approvedAt?.toISOString() ?? null,
        approvalComment: task.approvalComment,
        company: { id: task.company.id, name: task.company.tradeName || task.company.legalName },
        customer: task.customer
          ? {
              id: task.customer.id,
              name: task.customer.displayName,
              code: task.customer.code,
              place: task.customer.zone || task.customer.district || task.customer.installationAddress || null,
            }
          : null,
      },
      technician: technician
        ? {
            id: technician.employee.id,
            fullName: `${technician.employee.firstName} ${technician.employee.lastName}`.trim(),
            jobTitle: technician.employee.jobTitle || 'Técnico',
            initials: initialsOf(technician.employee.firstName, technician.employee.lastName),
          }
        : null,
      execution: {
        events,
        observations: task.comments.length
          ? task.comments.map((comment) => comment.body).join('\n')
          : task.internalNotes || null,
      },
      evidences: {
        total: task.evidences.length,
        stagesCovered: stages.filter((stage) => stage.count > 0).length,
        lastUploadAt: task.evidences[task.evidences.length - 1]?.capturedAt.toISOString() ?? null,
        stages,
        comments: task.comments.map((comment) => ({
          id: comment.id,
          body: comment.body,
          stage: comment.stage,
          createdAt: comment.createdAt.toISOString(),
          employeeId: comment.employeeId,
        })),
      },
      liveLocation,
      showLiveMap: brief.status === 'IN_PROGRESS' && Boolean(liveLocation),
      permissions: {
        canApprove,
        canReturn: canApprove,
        approvalAvailable: approvalStatus === 'PENDING_REVIEW' && canApprove,
      },
    };
  }

  async approve(actor: ActorContext, taskId: string, body: { comment?: string }, meta: RequestMeta) {
    return this.setApproval(actor, taskId, 'APPROVED', body.comment, meta);
  }

  async returnTask(actor: ActorContext, taskId: string, body: { comment?: string }, meta: RequestMeta) {
    if (!body.comment?.trim()) {
      throw new AppError('VALIDATION', 'Indica el motivo de la devolución.', 400);
    }
    return this.setApproval(actor, taskId, 'RETURNED', body.comment, meta);
  }

  async downloadEvidence(actor: ActorContext, taskId: string, evidenceId: string) {
    const evidence = await this.prisma.taskEvidence.findFirst({
      where: { id: evidenceId, taskId },
      include: { task: { select: { id: true, companyId: true, deletedAt: true } } },
    });
    if (!evidence || evidence.task.deletedAt || !canAccessCompany(actor, evidence.task.companyId) || !(
      hasPermission(actor, 'work_orders.followup.records.view', evidence.task.companyId)
      || hasPermission(actor, 'mobile.access', evidence.task.companyId)
      || hasPermission(actor, 'mobile.tasks.read', evidence.task.companyId)
      || hasPermission(actor, 'mobile.installations.read', evidence.task.companyId)
      || hasPermission(actor, 'mobile.evidence.capture', evidence.task.companyId)
      || hasPermission(actor, 'mobile.admin.tasks.view', evidence.task.companyId)
      || hasPermission(actor, 'mobile.admin.operations.view', evidence.task.companyId)
    )) {
      throw new AppError('NOT_FOUND', 'La evidencia no está disponible.', 404);
    }
    const absolute = this.resolveEvidencePath(evidence.filePath);
    if (!existsSync(absolute)) {
      throw new AppError('FILE_MISSING', 'El archivo original no está disponible en el almacenamiento.', 404);
    }
    return {
      stream: createReadStream(absolute),
      mimeType: evidence.mimeType,
      fileName: evidence.fileName,
      sizeBytes: Number(evidence.sizeBytes),
    };
  }

  private async setApproval(
    actor: ActorContext,
    taskId: string,
    approvalStatus: 'APPROVED' | 'RETURNED',
    comment: string | undefined,
    meta: RequestMeta,
  ) {
    const task = await this.prisma.workTask.findFirst({ where: { id: taskId, deletedAt: null } });
    if (!task || !canAccessCompany(actor, task.companyId) || !hasPermission(actor, 'work_orders.manage', task.companyId)) {
      throw new AppError('FORBIDDEN', 'No autorizado para aprobar o devolver esta tarea.', 403);
    }
    const current = normalizeApproval(task.approvalStatus, displayStatus(task.status, task.dueAt), task.progress);
    if (current !== 'PENDING_REVIEW' && task.progress < 100 && !COMPLETED.has(task.status) && task.status !== 'IN_REVIEW') {
      throw new AppError('VALIDATION', 'La tarea aún no está lista para revisión administrativa.', 400);
    }

    const nextStatus = approvalStatus === 'APPROVED' ? 'COMPLETED' : 'IN_PROGRESS';
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.workTask.update({
        where: { id: task.id },
        data: {
          approvalStatus,
          approvedByUserId: actor.userId,
          approvedAt: new Date(),
          approvalComment: comment?.trim() || null,
          status: nextStatus,
          progress: approvalStatus === 'APPROVED' ? 100 : Math.min(99, task.progress),
        },
      });
      await tx.taskStatusHistory.create({
        data: {
          taskId: task.id,
          fromStatus: task.status,
          toStatus: nextStatus,
          changedByUserId: actor.userId,
          source: 'web',
          observation:
            approvalStatus === 'APPROVED'
              ? `Aprobación administrativa${comment?.trim() ? `: ${comment.trim()}` : ''}`
              : `Devolución administrativa: ${comment?.trim()}`,
        },
      });
      return row;
    });

    await this.prisma.auditLog.create({
      data: {
        action: approvalStatus === 'APPROVED' ? 'task.approved' : 'task.returned',
        entityType: 'tasks',
        entityId: task.id,
        companyId: task.companyId,
        userId: actor.userId,
        newValues: { approvalStatus, comment: comment?.trim() || null } as Prisma.InputJsonValue,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: getCorrelationId() ?? null,
      },
    });

    return {
      id: updated.id,
      approvalStatus: updated.approvalStatus,
      approvalStatusLabel: APPROVAL_LABELS[updated.approvalStatus] ?? updated.approvalStatus,
      status: updated.status,
      progress: updated.progress,
      approvedAt: updated.approvedAt?.toISOString() ?? null,
    };
  }

  private resolveEvidencePath(relative: string): string {
    const root = path.resolve(this.config.values.employeeFilesDir, '..', 'task-evidences');
    const absolute = path.resolve(root, relative);
    if (!absolute.startsWith(root) && !absolute.startsWith(path.resolve(this.config.values.employeeFilesDir))) {
      const fallbackRoot = path.resolve(this.config.values.employeeFilesDir);
      const fallback = path.resolve(fallbackRoot, relative);
      if (!fallback.startsWith(fallbackRoot)) {
        throw new AppError('INVALID_FILE', 'Ruta de evidencia no válida.', 400);
      }
      return fallback;
    }
    return absolute;
  }

  private companyScope(actor: ActorContext, companyId?: string) {
    if (companyId) return { companyId };
    return { companyId: { in: actor.memberships.map((membership) => membership.companyId) } };
  }

  private assert(actor: ActorContext, companyId: string, permission: string) {
    if (!canAccessCompany(actor, companyId) || !hasPermission(actor, permission, companyId)) {
      throw new AppError('FORBIDDEN', 'No autorizado.', 403);
    }
  }
}

function presentTechnicianCard(
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    jobTitle: string;
    photoPath: string | null;
    company: { id: string; legalName: string; tradeName: string | null };
    locationReports: Array<{
      latitude: Prisma.Decimal;
      longitude: Prisma.Decimal;
      accuracyMeters: Prisma.Decimal | null;
      recordedAt: Date;
      taskId: string | null;
    }>;
    taskAssignments: Array<{
      task: {
        id: string;
        code: string;
        title: string;
        status: string;
        progress: number;
        dueAt: Date | null;
        createdAt: Date;
        customer: { id: string; displayName: string; code: string; zone?: string | null; district?: string | null } | null;
      };
    }>;
  },
  now: number,
) {
  const active = pickActiveTask(employee.taskAssignments.map((item) => item.task));
  const location = employee.locationReports[0]
    ? {
        latitude: Number(employee.locationReports[0].latitude),
        longitude: Number(employee.locationReports[0].longitude),
        accuracyMeters:
          employee.locationReports[0].accuracyMeters == null ? null : Number(employee.locationReports[0].accuracyMeters),
        recordedAt: employee.locationReports[0].recordedAt.toISOString(),
        stale: now - employee.locationReports[0].recordedAt.getTime() > GPS_STALE_MS,
        relativeLabel: relativeTime(employee.locationReports[0].recordedAt, now),
        placeLabel: active?.customer?.zone || active?.customer?.district || null,
      }
    : null;

  const operationalStatus = deriveOperationalStatus(active, location);
  return {
    id: employee.id,
    fullName: fullName(employee),
    initials: initialsOf(employee.firstName, employee.lastName),
    jobTitle: employee.jobTitle || 'Personal técnico',
    company: { id: employee.company.id, name: employee.company.tradeName || employee.company.legalName },
    hasPhoto: Boolean(employee.photoPath),
    photoUrl: employee.photoPath ? `/api/v1/employees/${employee.id}/photo` : null,
    operationalStatus,
    operationalStatusLabel: statusLabel(operationalStatus),
    taskCount: employee.taskAssignments.length,
    currentTask: active
      ? {
          id: active.id,
          code: active.code,
          title: active.title,
          status: displayStatus(active.status, active.dueAt),
          statusLabel: STATUS_LABELS[displayStatus(active.status, active.dueAt)] ?? active.status,
          progress: active.progress,
          customerName: active.customer?.displayName ?? null,
        }
      : null,
    location,
  };
}

function presentTaskBrief(task: {
  id: string;
  code: string;
  title: string;
  taskType?: string;
  status: string;
  priority?: string;
  progress: number;
  scheduledAt?: Date | null;
  dueAt: Date | null;
  createdAt: Date;
  updatedAt?: Date;
  customer?: { id: string; displayName: string; code: string } | null;
  company?: { id: string; legalName: string; tradeName: string | null } | null;
}) {
  const status = displayStatus(task.status, task.dueAt);
  return {
    id: task.id,
    code: task.code,
    title: task.title,
    taskType: task.taskType ?? null,
    taskTypeLabel: task.taskType ? TYPE_LABELS[task.taskType] ?? task.taskType : null,
    status,
    statusLabel: STATUS_LABELS[status] ?? status,
    priority: task.priority ?? 'NORMAL',
    priorityLabel: PRIORITY_LABELS[task.priority ?? 'NORMAL'] ?? task.priority ?? 'Normal',
    progress: task.progress,
    scheduledAt: task.scheduledAt?.toISOString() ?? null,
    dueAt: task.dueAt?.toISOString() ?? null,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt?.toISOString() ?? task.createdAt.toISOString(),
    customerName: task.customer?.displayName ?? null,
    companyName: task.company ? task.company.tradeName || task.company.legalName : null,
  };
}

function pickActiveTask<T extends { status: string; dueAt: Date | null; progress: number; createdAt: Date }>(tasks: T[]): T | null {
  const open = tasks.filter((task) => !CANCELLED.has(task.status) && !COMPLETED.has(task.status));
  const inProgress = open.find((task) => IN_PROGRESS.has(task.status) || task.status === 'IN_REVIEW');
  if (inProgress) return inProgress;
  const overdue = open.find((task) => displayStatus(task.status, task.dueAt) === 'OVERDUE');
  if (overdue) return overdue;
  return open[0] ?? null;
}

function deriveOperationalStatus(
  active: { status: string; dueAt: Date | null } | null,
  location: { stale: boolean } | null,
): OpState {
  if (location?.stale) return 'off';
  if (!location && active && IN_PROGRESS.has(active.status)) return 'route';
  if (active && (IN_PROGRESS.has(active.status) || active.status === 'IN_REVIEW')) return 'task';
  if (active && PENDING.has(active.status)) return 'wait';
  if (!location) return 'off';
  return 'wait';
}

function statusLabel(state: OpState) {
  if (state === 'task') return 'En tarea';
  if (state === 'route') return 'En desplazamiento';
  if (state === 'wait') return 'Disponible / en espera';
  return 'Sin señal';
}

function displayStatus(status: string, dueAt: Date | null) {
  if (COMPLETED.has(status) || CANCELLED.has(status)) return status === 'DONE' ? 'COMPLETED' : status;
  if (dueAt && dueAt.getTime() < Date.now() && !COMPLETED.has(status)) return 'OVERDUE';
  if (status === 'ASSIGNED') return 'PENDING';
  return status;
}

function normalizeApproval(approvalStatus: string | null | undefined, status: string, progress: number) {
  if (approvalStatus === 'APPROVED' || approvalStatus === 'RETURNED' || approvalStatus === 'PENDING_REVIEW') return approvalStatus;
  if (status === 'IN_REVIEW' || (progress >= 100 && !COMPLETED.has(status))) return 'PENDING_REVIEW';
  if (COMPLETED.has(status)) return 'APPROVED';
  return 'NONE';
}

function computeMetrics(tasks: Array<{ status: string; progress: number; dueAt: string | null; updatedAt?: string; createdAt: string }>) {
  const assigned = tasks.length;
  const completed = tasks.filter((task) => COMPLETED.has(task.status)).length;
  const overdue = tasks.filter((task) => task.status === 'OVERDUE').length;
  const open = tasks.filter((task) => !COMPLETED.has(task.status) && !CANCELLED.has(task.status) && task.status !== 'OVERDUE').length;
  const withDue = tasks.filter((task) => task.dueAt && COMPLETED.has(task.status));
  const onTime = withDue.filter((task) => {
    if (!task.dueAt) return false;
    const end = new Date(task.updatedAt ?? task.createdAt).getTime();
    return end <= new Date(task.dueAt).getTime();
  }).length;
  const punctuality = withDue.length ? Math.round((onTime / withDue.length) * 100) : completed ? 100 : 0;
  const effectiveness = assigned ? Math.round((completed / assigned) * 100) : 0;
  const avgProgress = assigned ? Math.round(tasks.reduce((sum, task) => sum + task.progress, 0) / assigned) : 0;
  return {
    assigned,
    completed,
    open,
    overdue,
    punctuality,
    effectiveness,
    avgProgress,
    quality: Math.max(0, Math.min(100, effectiveness - Math.min(20, overdue * 5))),
    compliance: Math.max(0, Math.min(100, Math.round((punctuality + effectiveness) / 2))),
  };
}

function buildCharts(
  tasks: Array<{ status: string; createdAt: string; updatedAt?: string; dueAt: string | null; progress: number }>,
  metrics: ReturnType<typeof computeMetrics>,
  periodKey: string,
) {
  const weekDays = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const weekly = weekDays.map((label, index) => {
    const dayTasks = tasks.filter((task) => limaWeekdayIndex(new Date(task.createdAt)) === index);
    return {
      label,
      assigned: dayTasks.length,
      completed: dayTasks.filter((task) => COMPLETED.has(task.status)).length,
    };
  });

  const completedByBucket = (granularity: 'week' | 'month' | 'year') => {
    if (granularity === 'week') {
      return weekDays.map((label, index) => ({
        label,
        value: tasks.filter((task) => COMPLETED.has(task.status) && limaWeekdayIndex(new Date(task.updatedAt ?? task.createdAt)) === index).length,
      }));
    }
    if (granularity === 'month') {
      return [1, 2, 3, 4].map((week) => ({
        label: `Sem. ${week}`,
        value: tasks.filter((task) => {
          if (!COMPLETED.has(task.status)) return false;
          const day = Number(limaDayKey(new Date(task.updatedAt ?? task.createdAt)).slice(-2));
          return Math.ceil(day / 7) === week;
        }).length,
      }));
    }
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return months.map((label, index) => ({
      label,
      value: tasks.filter((task) => {
        if (!COMPLETED.has(task.status)) return false;
        const month = Number(limaDayKey(new Date(task.updatedAt ?? task.createdAt)).slice(5, 7)) - 1;
        return month === index;
      }).length,
    }));
  };

  return {
    radar: {
      punctuality: metrics.punctuality,
      effectiveness: metrics.effectiveness,
      productivity: metrics.effectiveness,
      quality: metrics.quality,
      compliance: metrics.compliance,
    },
    distribution: {
      completed: metrics.completed,
      open: metrics.open,
      overdue: metrics.overdue,
      total: metrics.assigned,
    },
    weeklyProductivity: weekly,
    trends: {
      week: completedByBucket('week'),
      month: completedByBucket('month'),
      year: completedByBucket('year'),
    },
    control: [
      { key: 'punctuality', label: 'Puntualidad', value: metrics.punctuality, description: 'Entregas dentro de la fecha límite' },
      { key: 'effectiveness', label: 'Efectividad', value: metrics.effectiveness, description: 'Tareas completadas respecto a las asignadas' },
      {
        key: 'completion',
        label: 'Finalización',
        value: metrics.assigned ? Math.round((metrics.completed / metrics.assigned) * 100) : 0,
        description: 'Porcentaje de tareas finalizadas',
      },
      { key: 'quality', label: 'Calidad', value: metrics.quality, description: 'Indicador operativo de cumplimiento y vencimientos' },
    ],
    periodKey,
  };
}

function buildExecutionEvents(
  history: Array<{ id: string; fromStatus: string | null; toStatus: string; observation: string | null; createdAt: Date }>,
  task: { status: string; progress: number; scheduledAt: string | null },
  customer: { zone?: string | null; district?: string | null; installationAddress?: string | null } | null,
) {
  const place = customer?.zone || customer?.district || customer?.installationAddress || null;
  const milestones = [
    { key: 'arrival', title: 'Llegada al punto de atención', match: (to: string) => to === 'IN_PROGRESS' || to === 'ARRIVAL' },
    { key: 'start', title: 'Inicio de actividad', match: (to: string) => to === 'IN_PROGRESS' },
    { key: 'process', title: 'Trabajo en proceso', match: (to: string) => to === 'IN_PROGRESS' || to === 'IN_REVIEW' },
    { key: 'close', title: 'Cierre técnico', match: (to: string) => COMPLETED.has(to) || to === 'IN_REVIEW' },
  ];

  return milestones.map((milestone, index) => {
    const hit = history.find((event) => milestone.match(event.toStatus));
    const done =
      Boolean(hit) ||
      (milestone.key === 'close' && (task.progress >= 100 || COMPLETED.has(task.status) || task.status === 'IN_REVIEW')) ||
      (milestone.key !== 'close' && (IN_PROGRESS.has(task.status) || task.status === 'IN_REVIEW' || COMPLETED.has(task.status) || task.progress > 0));
    return {
      id: hit?.id ?? milestone.key,
      title: milestone.title,
      status: done ? 'done' : 'pending',
      at: hit?.createdAt.toISOString() ?? (done && task.scheduledAt && index === 0 ? task.scheduledAt : null),
      description: hit?.observation || (done ? (place ? `${place}` : 'Registrado') : 'Pendiente de reportar'),
      place: index === 0 ? place : null,
    };
  });
}

function resolvePeriod(period?: string) {
  const now = new Date();
  const key = period === 'week' || period === 'year' ? period : 'month';
  if (key === 'week') {
    const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return { key, from, to: now, label: 'Últimos 7 días' };
  }
  if (key === 'year') {
    const from = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    return { key, from, to: now, label: 'Últimos 12 meses' };
  }
  const from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  return { key, from, to: now, label: 'Últimos 30 días' };
}

function limaWeekdayIndex(value: Date) {
  const label = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', weekday: 'short' }).format(value);
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(label);
}

function relativeTime(value: Date, now: number) {
  const delta = Math.max(0, now - value.getTime());
  const minutes = Math.floor(delta / 60000);
  if (minutes < 1) return 'hace instantes';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.floor(hours / 24)} d`;
}

function fullName(employee: { firstName: string; lastName: string }) {
  return `${employee.firstName} ${employee.lastName}`.trim();
}

function initialsOf(first: string, last: string) {
  return `${first?.[0] ?? ''}${last?.[0] ?? ''}`.toUpperCase() || 'T';
}

function uniqueCompanies(items: Array<{ company: { id: string; name: string } }>) {
  const map = new Map<string, string>();
  for (const item of items) map.set(item.company.id, item.company.name);
  return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
