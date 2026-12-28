import { Prisma } from '@prisma/client';
import { GENERAL_ADMINISTRATOR_ROLE, permissionDependencies } from './access-catalog';
import { permissionsFor, type ActorContext, type GrantView } from './authorization';
import { effectiveScopedGrants, removeMissingDependencies, type PermissionOverrideView } from './user-registration';

export const userAccessInclude = {
  memberships: {
    include: {
      company: { select: { id: true, code: true, legalName: true, tradeName: true, taxId: true, isActive: true } },
    },
  },
  roleAssignments: {
    where: { isActive: true },
    include: {
      role: { include: { permissions: { where: { isGranted: true }, include: { permission: true } } } },
    },
    orderBy: { assignedAt: 'asc' },
  },
  permissionGrants: true,
  permissionOverrides: { include: { permission: { select: { code: true } } } },
} satisfies Prisma.UserInclude;

export type UserAccessRecord = Prisma.UserGetPayload<{ include: typeof userAccessInclude }>;

/** Aplica personalizaciones conservando el alcance corporativo de un administrador general anterior. */
export function effectiveGlobalGrants(
  grants: readonly GrantView[],
  overrides: readonly PermissionOverrideView[],
): GrantView[] {
  if (overrides.length === 0) return [...grants];
  const denied = new Set(overrides.filter((item) => !item.isGranted).map((item) => item.permission.code));
  const result = grants.map((grant) => ({
    ...grant,
    permissions: grant.permissions.filter((code) => !denied.has(code)),
  }));
  const additions = overrides.filter((item) => item.isGranted).map((item) => item.permission.code);
  if (additions.length > 0 && result.some((grant) => grant.roleCode !== 'direct_grant')) {
    result.push({
      assignmentId: 'override:global',
      roleCode: 'direct_grant',
      roleName: 'Permisos personalizados',
      companyId: null,
      permissions: additions,
    });
  }
  const global = new Set(result.filter((grant) => grant.companyId === null).flatMap((grant) => [...grant.permissions]));
  return result.map((grant) => {
    const effective = new Set([...global, ...grant.permissions]);
    removeMissingDependencies(effective);
    return { ...grant, permissions: grant.permissions.filter((code) => effective.has(code)) };
  });
}

export function isGlobalAdministrator(user: UserAccessRecord): boolean {
  return (
    !user.scopedAccess &&
    user.roleAssignments.some(
      (assignment) =>
        assignment.companyId === null &&
        assignment.role.isActive &&
        assignment.role.code === GENERAL_ADMINISTRATOR_ROLE,
    )
  );
}

export function resolveUserAccess(user: UserAccessRecord): ActorContext {
  const memberships = user.memberships
    .filter((membership) => membership.isActive && membership.company.isActive)
    .map((membership) => ({
      companyId: membership.companyId,
      legalName: membership.company.legalName,
      tradeName: membership.company.tradeName,
      isDefault: membership.isDefault,
    }));
  let grants: GrantView[] = user.roleAssignments
    .filter((assignment) => assignment.isActive && assignment.role.isActive)
    .map((assignment) => ({
      assignmentId: assignment.id,
      roleCode: assignment.role.code,
      roleName: assignment.role.name,
      companyId: assignment.companyId,
      permissions: assignment.role.permissions.map((item) => item.permission.code),
    }));
  for (const grant of user.permissionGrants) {
    grants.push({
      assignmentId: `direct:${grant.id}`,
      roleCode: 'direct_grant',
      roleName: 'Permisos directos',
      companyId: grant.companyId,
      permissions: [grant.permissionCode],
    });
  }
  if (user.scopedAccess) {
    grants = effectiveScopedGrants(
      grants,
      user.permissionOverrides,
      new Set(memberships.map((membership) => membership.companyId)),
    );
  } else {
    grants = effectiveGlobalGrants(grants, user.permissionOverrides);
  }
  return {
    userId: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    sessionId: '',
    activeCompanyId: memberships.find((membership) => membership.isDefault)?.companyId ?? memberships[0]?.companyId ?? null,
    memberships,
    grants,
    scopedAccess: user.scopedAccess,
  };
}

export function userCompanyPermissions(user: UserAccessRecord, companyId: string): string[] {
  return permissionsFor(resolveUserAccess(user), companyId);
}

export function unionPermissions(values: Iterable<readonly string[]>): string[] {
  const result = new Set<string>();
  for (const value of values) for (const code of value) result.add(code);
  return [...result].sort();
}

export function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((item) => right.has(item));
}

export function missingDependency(codes: readonly string[]): { code: string; dependency: string } | null {
  const set = new Set(codes);
  for (const code of codes) {
    const dependency = permissionDependencies(code).find((item) => !set.has(item));
    if (dependency) return { code, dependency };
  }
  return null;
}
