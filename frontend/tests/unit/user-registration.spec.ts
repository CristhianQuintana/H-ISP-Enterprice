import { describe, expect, it } from 'vitest'
import {
  changePermissions,
  commonDelegable,
  passwordErrors,
  roleTemplate,
  type RegistrationCompany,
  type RegistrationPermission,
  type RegistrationRole,
} from '../../src/features/administration/user-registration.ts'

const catalog: RegistrationPermission[] = [
  { code: 'home.view', name: 'Ver inicio', description: '', dependsOn: [], mandatory: true },
  { code: 'customers.view', name: 'Consultar clientes', description: '', dependsOn: [], mandatory: false },
  { code: 'customers.manage', name: 'Administrar clientes', description: '', dependsOn: ['customers.view'], mandatory: false },
  { code: 'billing.view', name: 'Consultar facturación', description: '', dependsOn: [], mandatory: false },
]
const all = catalog.map((permission) => permission.code)

describe('registro de usuarios', () => {
  it('carga la plantilla del rol limitándola a permisos delegables', () => {
    const role: RegistrationRole = {
      id: '1', code: 'administrator', name: 'Administrador', description: null,
      permissions: ['customers.view', 'customers.manage', 'billing.view'],
      requiresCompany: true, canSelectAllCompanies: true,
    }
    expect(roleTemplate(role, catalog, ['home.view', 'customers.view', 'customers.manage']).sort())
      .toEqual(['customers.manage', 'customers.view', 'home.view'])
  })

  it('agrega y retira dependencias y conserva permisos obligatorios', () => {
    const enabled = changePermissions(['home.view'], ['customers.manage'], true, catalog, all)
    expect(enabled.sort()).toEqual(['customers.manage', 'customers.view', 'home.view'])
    expect(changePermissions(enabled, ['customers.view', 'home.view'], false, catalog, all)).toEqual(['home.view'])
    expect(changePermissions(['home.view'], ['billing.view'], true, catalog, ['home.view'])).toEqual(['home.view'])
  })

  it('calcula los permisos delegables comunes a todas las empresas', () => {
    const company = (id: string, delegablePermissions: string[]): RegistrationCompany => ({
      id, code: id, legalName: id, tradeName: null, taxId: null, isActive: true, delegablePermissions,
    })
    expect(commonDelegable([company('a', all), company('b', ['home.view'])])).toEqual(['home.view'])
  })

  it('valida la política y la confirmación de contraseña', () => {
    const policy = { minLength: 12, maxLength: 128, requireLetter: true, requireNumber: true, message: 'Política', requireChangeOnFirstLogin: false }
    expect(passwordErrors('corta', 'corta', policy).password).toBe('Política')
    expect(passwordErrors('PruebaSegura2026', 'otra', policy).confirmation).toBe('Las contraseñas no coinciden.')
    expect(passwordErrors('PruebaSegura2026', 'PruebaSegura2026', policy)).toEqual({})
  })
})
