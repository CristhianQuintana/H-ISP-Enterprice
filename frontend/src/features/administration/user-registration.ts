import { tx } from '../../shared/i18n/i18n.tsx'
export interface RegistrationCompany {
  id: string
  code: string
  legalName: string
  tradeName: string | null
  taxId: string | null
  isActive: boolean
  delegablePermissions: string[]
}

export interface RegistrationRole {
  id: string
  code: string
  name: string
  description: string | null
  permissions: string[]
  requiresCompany: boolean
  canSelectAllCompanies: boolean
}

export interface RegistrationPermission {
  code: string
  name: string
  description: string
  dependsOn: string[]
  mandatory: boolean
}

export interface RegistrationSection {
  code: string
  name: string
  permissions: string[]
}

export interface RegistrationModule {
  code: string
  name: string
  permissions: string[]
  sections?: RegistrationSection[]
}

export interface RegistrationOptions {
  companies: RegistrationCompany[]
  roles: RegistrationRole[]
  permissions: RegistrationPermission[]
  modules: RegistrationModule[]
  passwordPolicy: {
    minLength: number
    maxLength: number
    requireLetter: boolean
    requireNumber: boolean
    message: string
    requireChangeOnFirstLogin: boolean
  }
  invitationTtlHours: number
}

export type CredentialMode = 'invitation' | 'admin_password'

export function companyLabel(company: Pick<RegistrationCompany, 'legalName' | 'tradeName'>): string {
  return company.tradeName?.trim() || company.legalName
}

export function companyCount(count: number, suffix: 'seleccionadas' | 'asignadas'): string {
  if (count === 1)
  return tx('1 empresa {v0}', { v0: suffix === 'seleccionadas' ? 'seleccionada' : 'asignada' })
  return `${count} empresas ${suffix}`
}

export function samePermissions(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a)
  const right = new Set(b)
  return left.size === right.size && [...left].every((code) => right.has(code))
}

export function commonDelegable(companies: readonly RegistrationCompany[]): string[] {
  if (companies.length === 0)
  return []
  return companies[0]!.delegablePermissions.filter((code) =>
    companies.every((company) => company.delegablePermissions.includes(code)),
  )
}

function prune(selected: Set<string>, catalog: readonly RegistrationPermission[]): Set<string> {
  const byCode = new Map(catalog.map((permission) => [permission.code, permission]))
  let changed = true
  while (changed) {
    changed = false
    for (const code of [...selected]) {
      const permission = byCode.get(code)
      if (!permission || permission.dependsOn.some((dependency) => !selected.has(dependency))) {
        selected.delete(code)
        changed = true
      }
    }
  }
  return selected
}

export function retainDelegable(
  selected: readonly string[],
  catalog: readonly RegistrationPermission[],
  delegable: readonly string[],
): string[] {
  const allowed = new Set(delegable)
  return [...prune(new Set(selected.filter((code) => allowed.has(code))), catalog)]
}

export function roleTemplate(
  role: RegistrationRole,
  catalog: readonly RegistrationPermission[],
  delegable: readonly string[],
): string[] {
  return retainDelegable(
    [...role.permissions, ...catalog.filter((permission) => permission.mandatory).map((permission) => permission.code)],
    catalog,
    delegable,
  )
}

export function protectedPermissions(catalog: readonly RegistrationPermission[]): Set<string> {
  const byCode = new Map(catalog.map((permission) => [permission.code, permission]))
  const result = new Set<string>()
  function add(code: string) {
    if (result.has(code)) return
    result.add(code)
    byCode.get(code)?.dependsOn.forEach(add)
  }
  catalog.filter((permission) => permission.mandatory).forEach((permission) => add(permission.code))
  return result
}

export function changePermissions(
  selected: readonly string[],
  codes: readonly string[],
  enable: boolean,
  catalog: readonly RegistrationPermission[],
  delegable: readonly string[],
): string[] {
  const byCode = new Map(catalog.map((permission) => [permission.code, permission]))
  const allowed = new Set(delegable)
  const next = new Set(selected)
  const locked = protectedPermissions(catalog)

  if (enable) {
    function closure(code: string, result: Set<string>): boolean {
      if (result.has(code))
  return true
      const permission = byCode.get(code)
      if (!permission || !allowed.has(code))
  return false
      result.add(code)
      return permission.dependsOn.every((dependency) => closure(dependency, result))
    }
    for (const code of codes) {
      const additions = new Set<string>()
      if (closure(code, additions)) additions.forEach((item) => next.add(item))
    }
  } else {
    for (const code of codes) {
      if (allowed.has(code) && !locked.has(code)) next.delete(code)
    }
  }
  return [...prune(next, catalog)]
}

export function passwordErrors(
  password: string,
  confirmation: string,
  policy: RegistrationOptions['passwordPolicy'],
): { password?: string; confirmation?: string } {
  const errors: { password?: string; confirmation?: string } = {}
  if (!password) errors.password = 'Ingresa la contraseña inicial.'
  else if (
    password.length < policy.minLength ||
    password.length > policy.maxLength ||
    (policy.requireLetter && !/[A-Za-z]/.test(password)) ||
    (policy.requireNumber && !/\d/.test(password))
  ) {
    errors.password = policy.message
  }
  if (!confirmation) errors.confirmation = 'Confirma la contraseña inicial.'
  else if (password !== confirmation) errors.confirmation = 'Las contraseñas no coinciden.'
  return errors
}
