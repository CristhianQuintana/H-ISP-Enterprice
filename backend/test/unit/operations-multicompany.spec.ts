import { canAccessCompany, hasPermission, type ActorContext } from '../../src/modules/identity/domain/authorization';
import { filterAuthorizedCompanies, modalityError, workTypeError } from '../../src/modules/operations/operations-rules';

function actor(overrides: Partial<ActorContext> = {}): ActorContext {
  return {
    userId: 'u1',
    email: 'op@cotas.pe',
    firstName: 'Op',
    lastName: 'Cotas',
    sessionId: 's1',
    activeCompanyId: 'c1',
    memberships: [{ companyId: 'c1', legalName: 'Empresa 1', tradeName: null, isDefault: true }],
    grants: [
      {
        assignmentId: 'a1',
        roleCode: 'administrator',
        roleName: 'Administrador',
        companyId: 'c1',
        permissions: ['customers.view', 'services.view', 'contracts.view', 'work_orders.view'],
      },
    ],
    ...overrides,
  };
}

describe('aislamiento multiempresa sprint 2 / operaciones', () => {
  it('permite la empresa de membresía y deniega otra', () => {
    const current = actor();
    expect(canAccessCompany(current, 'c1')).toBe(true);
    expect(canAccessCompany(current, 'c2')).toBe(false);
  });

  it('no concede permiso de contratos en empresa ajena', () => {
    const current = actor();
    expect(hasPermission(current, 'contracts.view', 'c1')).toBe(true);
    expect(hasPermission(current, 'contracts.view', 'c2')).toBe(false);
  });

  it('filtra consolidado de reportes solo a empresas autorizadas', () => {
    expect(filterAuthorizedCompanies(['c1', 'c2', 'c3'], ['c1', 'c3'])).toEqual(['c1', 'c3']);
  });

  it('acepta las tres modalidades contractuales confirmadas', () => {
    expect(modalityError('DIRECT_PURCHASE')).toBeNull();
    expect(modalityError('PROCUREMENT')).toBeNull();
    expect(modalityError('TENDER')).toBeNull();
    expect(modalityError('OTHER')).toMatch(/modalidad/i);
  });

  it('valida tipos de trabajo operativos', () => {
    expect(workTypeError('INSTALLATION')).toBeNull();
    expect(workTypeError('UNKNOWN')).toMatch(/tipo/i);
  });
});
