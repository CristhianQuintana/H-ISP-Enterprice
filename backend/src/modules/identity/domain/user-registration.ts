import { AppError } from '../../../shared/errors/app-error';
import {
  ACCESS_PERMISSIONS,
  GENERAL_ADMINISTRATOR_ROLE,
  MANDATORY_REGISTRATION_PERMISSIONS,
  REGISTRATION_GROUPS,
  isRegistrationPermission,
  permissionDependencies,
  permissionDelegable,
  permissionLabel,
} from './access-catalog';
import {
  canAccessCompany,
  hasGeneralAdministratorRole,
  hasPermission,
  isGeneralAdministrator,
  permissionsFor,
  type ActorContext,
} from './authorization';

export type CredentialMode = 'invitation' | 'admin_password';

export interface RegistrationInput {
  employeeId: string;
  email: string;
  companyId?: string;
  companyIds?: string[];
  defaultCompanyId?: string;
  roleCode?: string;
  roleId?: string;
  permissions?: string[];
  credentialMode?: CredentialMode;
  initialPassword?: string;
  confirmPassword?: string;
}

export interface RegistrationPermission {
  id: string;
  code: string;
  name: string;
  description: string | null;
  module: { code: string; name: string; isActive: boolean };
}

export function canManageUsersIn(actor: ActorContext, companyId: string): boolean {
  if (!canAccessCompany(actor, companyId)) return false;
  if (isGeneralAdministrator(actor)) {
    return actor.grants.some(
      (grant) =>
        grant.roleCode === GENERAL_ADMINISTRATOR_ROLE &&
        grant.companyId === null &&
        grant.permissions.includes('users.manage'),
    );
  }
  if (actor.scopedAccess) return hasPermission(actor, 'users.manage', companyId);
  return actor.grants.some(
    (grant) => grant.companyId === companyId && grant.permissions.includes('users.manage'),
  );
}

export function canAssignGeneralRole(actor: ActorContext): boolean {
  return hasGeneralAdministratorRole(actor);
}

export function delegablePermissions(actor: ActorContext, companyId: string, catalog: readonly string[]): string[] {
  if (!canManageUsersIn(actor, companyId)) return [];
  const allowed = new Set<string>();
  for (const code of catalog) {
    if (!isRegistrationPermission(code)) continue;
    if (isGeneralAdministrator(actor)) {
      // El administrador general corporativo ya puede delegar cualquier permiso del catálogo.
      allowed.add(code);
    } else if (permissionDelegable(permissionsFor(actor, companyId), code)) {
      allowed.add(code);
    }
  }
  // No se puede delegar una acción si falta alguna de sus dependencias delegables.
  let changed = true;
  while (changed) {
    changed = false;
    for (const code of [...allowed]) {
      if (permissionDependencies(code).some((dependency) => !allowed.has(dependency))) {
        allowed.delete(code);
        changed = true;
      }
    }
  }
  return [...allowed];
}

export function initialRegistrationPermissions(
  rolePermissions: readonly string[],
  delegable: readonly string[],
): string[] {
  const allowed = new Set(delegable);
  const result = new Set(
    [...rolePermissions, ...MANDATORY_REGISTRATION_PERMISSIONS].filter((code) => allowed.has(code)),
  );
  removeMissingDependencies(result);
  return [...result];
}

export function removeMissingDependencies(permissions: Set<string>): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const code of [...permissions]) {
      if (permissionDependencies(code).some((dependency) => !permissions.has(dependency))) {
        permissions.delete(code);
        changed = true;
      }
    }
  }
}

export function validateRegistrationPermissions(
  selected: readonly string[],
  catalog: readonly string[],
  delegable: readonly string[],
): string[] {
  if (new Set(selected).size !== selected.length) {
    throw new AppError('DUPLICATE_PERMISSION', 'La lista de permisos contiene elementos duplicados.', 400);
  }
  const available = new Set(catalog);
  for (const code of selected) {
    if (!available.has(code) || !isRegistrationPermission(code)) {
      throw new AppError('UNKNOWN_PERMISSION', 'Uno de los permisos seleccionados no existe o no está disponible.', 400);
    }
  }
  const allowed = new Set(delegable);
  if (selected.some((code) => !allowed.has(code))) {
    throw new AppError('FORBIDDEN', 'No puede conceder permisos que no está autorizado a delegar en todas las empresas seleccionadas.', 403);
  }
  const set = new Set(selected);
  for (const code of MANDATORY_REGISTRATION_PERMISSIONS) {
    if (!set.has(code)) {
      throw new AppError('MANDATORY_PERMISSION', `El permiso «${permissionLabel(code)}» es obligatorio.`, 400);
    }
  }
  for (const code of selected) {
    const missing = permissionDependencies(code).find((dependency) => !set.has(dependency));
    if (missing) {
      throw new AppError(
        'PERMISSION_DEPENDENCY',
        `El permiso «${permissionLabel(code)}» requiere «${permissionLabel(missing)}».`,
        400,
      );
    }
  }
  return [...selected];
}

export function resolveRegistrationCompanies(input: {
  companyId?: string;
  companyIds?: string[];
  defaultCompanyId?: string;
}): { companyIds: string[]; defaultCompanyId: string } {
  const companyIds = input.companyIds ?? (input.companyId ? [input.companyId] : []);
  if (companyIds.length === 0) {
    throw new AppError('COMPANY_REQUIRED', 'Seleccione al menos una empresa asignada.', 400);
  }
  if (new Set(companyIds.map((id) => id.toLowerCase())).size !== companyIds.length) {
    throw new AppError('DUPLICATE_COMPANY', 'La lista de empresas contiene elementos duplicados.', 400);
  }
  const defaultCompanyId =
    input.defaultCompanyId ??
    input.companyId ??
    (companyIds.length === 1 ? companyIds[0] : undefined);
  if (!defaultCompanyId) {
    throw new AppError('DEFAULT_COMPANY_REQUIRED', 'Seleccione la empresa predeterminada.', 400);
  }
  if (!companyIds.includes(defaultCompanyId)) {
    throw new AppError('INVALID_DEFAULT_COMPANY', 'La empresa predeterminada debe pertenecer a las empresas asignadas.', 400);
  }
  if (input.companyId && input.companyId !== defaultCompanyId) {
    throw new AppError('INVALID_DEFAULT_COMPANY', 'La empresa de contexto no coincide con la empresa predeterminada.', 400);
  }
  return { companyIds: [...companyIds], defaultCompanyId };
}

export function registrationCatalog(rows: readonly RegistrationPermission[]) {
  const order = new Map(ACCESS_PERMISSIONS.map((permission, index) => [permission.code, index]));
  const available = rows
    .filter((row) => row.module.isActive && isRegistrationPermission(row.code))
    .sort((a, b) => (order.get(a.code) ?? 0) - (order.get(b.code) ?? 0));
  const permissions = available.map((row) => {
    const name = permissionLabel(row.code, row.name);
    return {
      id: row.id,
      code: row.code,
      name,
      description: row.description?.trim() || `Permite ${name.charAt(0).toLowerCase()}${name.slice(1)}.`,
      dependsOn: [...permissionDependencies(row.code)],
      mandatory: MANDATORY_REGISTRATION_PERMISSIONS.includes(row.code),
    };
  });
  const present = new Set(permissions.map((permission) => permission.code));
  const modules = REGISTRATION_GROUPS.map((group) => {
    const sections = group.sections
      .map((section) => ({
        code: section.code,
        name: section.name,
        permissions: section.permissions.filter((code) => present.has(code)),
      }))
      .filter((section) => section.permissions.length > 0);
    return {
      code: group.code,
      name: group.name,
      permissions: sections.flatMap((section) => section.permissions),
      sections,
    };
  }).filter((group) => group.permissions.length > 0);
  return { permissions, modules };
}

export interface PermissionOverrideView {
  isGranted: boolean;
  permission: { code: string };
}

/** Permisos efectivos = permisos del rol base − retirados + concedidos directamente. */
export function effectiveScopedGrants(
  grants: readonly import('./authorization').GrantView[],
  overrides: readonly PermissionOverrideView[],
  membershipIds: ReadonlySet<string>,
): import('./authorization').GrantView[] {
  const denied = new Set(overrides.filter((item) => !item.isGranted).map((item) => item.permission.code));
  const result = grants
    .filter((grant) => {
      if (grant.companyId !== null) return membershipIds.has(grant.companyId);
      return (
        (grant.roleCode === GENERAL_ADMINISTRATOR_ROLE) ||
        grant.roleCode === 'direct_grant'
      );
    })
    .map((grant) => ({
      ...grant,
      permissions: grant.permissions.filter((code) => !denied.has(code)),
    }));

  // Las concesiones adicionales solo existen mientras la cuenta conserve un rol base activo.
  const hasBaseRole = result.some((grant) => grant.roleCode !== 'direct_grant');
  if (hasBaseRole) {
    const additions = overrides.filter((item) => item.isGranted).map((item) => item.permission.code);
    if (additions.length > 0) {
      for (const companyId of membershipIds) {
        const applicable = result.some(
          (grant) =>
            grant.roleCode !== 'direct_grant' &&
            (grant.companyId === companyId ||
              (grant.roleCode === GENERAL_ADMINISTRATOR_ROLE && grant.companyId === null)),
        );
        if (applicable) {
          result.push({
            assignmentId: `override:${companyId}`,
            roleCode: 'direct_grant',
            roleName: 'Permisos personalizados',
            companyId,
            permissions: additions,
          });
        }
      }
    }
  }

  // Eliminar acciones cuyas dependencias ya no estén vigentes en cada empresa.
  const companyEffective = new Map<string, Set<string>>();
  for (const companyId of membershipIds) {
    const codes = new Set<string>();
    for (const grant of result) {
      if (grant.companyId === null || grant.companyId === companyId) {
        grant.permissions.forEach((code) => codes.add(code));
      }
    }
    removeMissingDependencies(codes);
    companyEffective.set(companyId, codes);
  }

  // Expandir concesiones globales por empresa para aplicar dependencias sin ampliar el alcance.
  const expanded: import('./authorization').GrantView[] = [];
  for (const grant of result) {
    if (grant.companyId === null && grant.roleCode === 'direct_grant') {
      for (const companyId of membershipIds) {
        const effective = companyEffective.get(companyId)!;
        expanded.push({
          ...grant,
          assignmentId: `${grant.assignmentId}:${companyId}`,
          companyId,
          permissions: grant.permissions.filter((code) => effective.has(code)),
        });
      }
      continue;
    }
    if (grant.companyId === null) {
      // Conservar la identidad del rol general; sus permisos se filtran por empresa mediante
      // concesiones separadas si las empresas difieren.
      const companies = [...membershipIds];
      const same = companies.every((companyId) =>
        grant.permissions.every((code) => companyEffective.get(companyId)!.has(code)),
      );
      if (same) {
        expanded.push(grant);
      } else {
        expanded.push({ ...grant, permissions: [] });
        for (const companyId of companies) {
          const effective = companyEffective.get(companyId)!;
          expanded.push({
            assignmentId: `${grant.assignmentId}:${companyId}`,
            roleCode: 'direct_grant',
            roleName: grant.roleName,
            companyId,
            permissions: grant.permissions.filter((code) => effective.has(code)),
          });
        }
      }
      continue;
    }
    const effective = companyEffective.get(grant.companyId)!;
    expanded.push({ ...grant, permissions: grant.permissions.filter((code) => effective.has(code)) });
  }
  return expanded;
}
