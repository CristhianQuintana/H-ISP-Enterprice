import { GENERAL_ADMINISTRATOR_ROLE, permissionSatisfied } from './access-catalog';

export interface MembershipView {
  companyId: string;
  legalName: string;
  tradeName: string | null;
  isDefault: boolean;
}

export interface GrantView {
  assignmentId: string;
  roleCode: string;
  roleName: string;
  companyId: string | null;
  permissions: readonly string[];
}

export interface ActorContext {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  sessionId: string;
  activeCompanyId: string | null;
  memberships: readonly MembershipView[];
  grants: readonly GrantView[];
  /** Cuenta limitada a sus membresías, independientemente del rol base. */
  scopedAccess?: boolean;
}

export function hasGeneralAdministratorRole(actor: ActorContext): boolean {
  return actor.grants.some(
    (grant) => grant.roleCode === GENERAL_ADMINISTRATOR_ROLE && grant.companyId === null,
  );
}

/** Solo los administradores generales anteriores conservan el alcance global. */
export function isGeneralAdministrator(actor: ActorContext): boolean {
  return !actor.scopedAccess && hasGeneralAdministratorRole(actor);
}

export function permissionsFor(actor: ActorContext, companyId: string | null): string[] {
  if (actor.scopedAccess) {
    if (companyId === null || !actor.memberships.some((membership) => membership.companyId === companyId)) {
      return [];
    }
  }
  const codes = new Set<string>();
  for (const grant of actor.grants) {
    const global = grant.roleCode === GENERAL_ADMINISTRATOR_ROLE && grant.companyId === null;
    const directGlobal = grant.roleCode === 'direct_grant' && grant.companyId === null;
    const matchesCompany = companyId !== null && grant.companyId === companyId;
    if (global || directGlobal || matchesCompany) {
      for (const permission of grant.permissions) {
        codes.add(permission);
      }
    }
  }
  return [...codes].sort();
}

export function hasPermission(
  actor: ActorContext,
  permission: string,
  companyId: string | null,
): boolean {
  return permissionSatisfied(permissionsFor(actor, companyId), permission);
}

export function hasAnyPermission(
  actor: ActorContext,
  permissions: readonly string[],
  companyId: string | null,
): boolean {
  return permissions.some((permission) => hasPermission(actor, permission, companyId));
}

export function canAccessCompany(actor: ActorContext, companyId: string): boolean {
  if (isGeneralAdministrator(actor)) {
    return true;
  }
  return actor.memberships.some((membership) => membership.companyId === companyId);
}

export function visibleCompanyIds(actor: ActorContext, allCompanyIds: readonly string[]): string[] {
  if (isGeneralAdministrator(actor)) {
    return [...allCompanyIds];
  }
  return actor.memberships.map((membership) => membership.companyId);
}
