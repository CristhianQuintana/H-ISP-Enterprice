import { AppError } from '../../../shared/errors/app-error';
import { PrismaService } from '../../../platform/database/prisma.service';
import { hasPermission, isGeneralAdministrator, type ActorContext } from './authorization';

export const MOBILE_APP_ROLES = ['TECHNICIAN', 'ADMINISTRATOR'] as const;
export type MobileAppRole = (typeof MOBILE_APP_ROLES)[number];

export const MOBILE_ACCESS_STATUSES = ['PENDING_BINDING', 'LINKED', 'DISABLED', 'BLOCKED'] as const;
export type MobileAccessStatus = (typeof MOBILE_ACCESS_STATUSES)[number];

export function isMobileAccessStatus(value: string): value is MobileAccessStatus {
  return (MOBILE_ACCESS_STATUSES as readonly string[]).includes(value);
}

/** Estados en los que la cuenta puede autenticarse en H-ISP App. */
export function isUsableMobileStatus(status: string): boolean {
  return status === 'PENDING_BINDING' || status === 'LINKED' || status === 'AUTHORIZED' || status === 'PENDING';
}

export function isBlockedMobileStatus(status: string): boolean {
  return status === 'DISABLED' || status === 'BLOCKED' || status === 'SUSPENDED';
}

export function isMobileAppRole(value: string): value is MobileAppRole {
  return (MOBILE_APP_ROLES as readonly string[]).includes(value);
}

export function hasAnyPermission(actor: ActorContext, companyId: string | null, codes: readonly string[]): boolean {
  return codes.some((code) => hasPermission(actor, code, companyId));
}

export function canReadTasks(actor: ActorContext, companyId: string): boolean {
  return isGeneralAdministrator(actor) || hasAnyPermission(actor, companyId, [
    'work_orders.view',
    'mobile.access',
    'mobile.tasks.read',
    'mobile.installations.read',
    'mobile.admin.tasks.view',
    'mobile.admin.tasks.manage',
  ]);
}

export function canManageTasks(actor: ActorContext, companyId: string): boolean {
  return isGeneralAdministrator(actor) || hasAnyPermission(actor, companyId, [
    'work_orders.manage',
    'mobile.access',
    'mobile.tasks.update',
    'mobile.installations.register',
    'mobile.admin.tasks.manage',
  ]);
}

export function seesAllCompanyTasks(actor: ActorContext, companyId: string): boolean {
  return isGeneralAdministrator(actor) || hasAnyPermission(actor, companyId, [
    'work_orders.view',
    'mobile.admin.tasks.view',
    'mobile.admin.tasks.manage',
  ]);
}

export function usesMobileTaskScope(actor: ActorContext, companyId: string): boolean {
  return !seesAllCompanyTasks(actor, companyId) && canReadTasks(actor, companyId);
}

/** Comprueba autorización activa, permiso de acceso y empresa responsable. */
export async function assertMobileAppAuthorization(
  prisma: PrismaService,
  actor: ActorContext,
  companyId: string,
): Promise<void> {
  if (isGeneralAdministrator(actor)) return;
  const access = await prisma.mobileAppAccess.findUnique({
    where: { userId: actor.userId },
    select: { status: true, companyId: true },
  });
  if (!access || !isUsableMobileStatus(access.status) || access.status === 'PENDING_BINDING' || access.status === 'PENDING') {
    throw new AppError('FORBIDDEN', 'La autorización de H-ISP App no está activa.', 403);
  }
  if (access.companyId !== companyId || (actor.activeCompanyId && actor.activeCompanyId !== access.companyId)) {
    throw new AppError('FORBIDDEN', 'La empresa activa no coincide con la empresa autorizada en H-ISP App.', 403);
  }
  if (!hasPermission(actor, 'mobile.access', companyId)) {
    throw new AppError('FORBIDDEN', 'La cuenta no tiene permitido el acceso a H-ISP App.', 403);
  }
}

export async function assertMobileAppIfNeeded(
  prisma: PrismaService,
  actor: ActorContext,
  companyId: string,
  webPermissions: readonly string[],
): Promise<void> {
  if (isGeneralAdministrator(actor) || hasAnyPermission(actor, companyId, webPermissions)) return;
  await assertMobileAppAuthorization(prisma, actor, companyId);
}
