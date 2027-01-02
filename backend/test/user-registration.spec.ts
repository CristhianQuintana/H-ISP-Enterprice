import 'reflect-metadata';
import { ValidationPipe, type ExecutionContext } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { CreateUserDto } from '../src/modules/identity/presentation/identity.dto';
import { IdentityRepository } from '../src/modules/identity/infrastructure/identity.repository';
import { IdentityService } from '../src/modules/identity/application/identity.service';
import { MobileAccessService } from '../src/modules/identity/application/mobile-access.service';
import { CommercialService } from '../src/modules/commercial/commercial.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { SessionGuard } from '../src/modules/identity/presentation/session.guard';
import { PasswordHasher } from '../src/platform/security/password-hasher';
import { createSessionToken, hashSessionToken } from '../src/platform/security/session-token';
import {
  ACCESS_MODULES,
  ACCESS_PERMISSIONS,
  REGISTRATION_GROUPS,
  REGISTRATION_PERMISSION_CODES,
  ROLE_DEFINITIONS,
  permissionDependencies,
} from '../src/modules/identity/domain/access-catalog';
import {
  canAccessCompany,
  hasPermission,
  isGeneralAdministrator,
  permissionsFor,
  type ActorContext,
} from '../src/modules/identity/domain/authorization';
import { CSRF_HEADER, SESSION_COOKIE } from '../src/modules/identity/domain/security-policy';

const password = 'PruebaSegura2026';
const meta = { ipAddress: null, userAgent: null };

describe('registro de usuarios: catálogo y DTO', () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const base = {
    employeeId: '11111111-1111-4111-8111-111111111111',
    email: 'persona@example.test',
    companyIds: ['22222222-2222-4222-8222-222222222222'],
    defaultCompanyId: '22222222-2222-4222-8222-222222222222',
    roleCode: 'operator',
    permissions: ['home.view'],
    credentialMode: 'invitation',
  };
  const validate = (value: unknown) => pipe.transform(value, { type: 'body', metatype: CreateUserDto });

  it('expone el catálogo de registro con los módulos y sin claves retiradas', () => {
    const names = REGISTRATION_GROUPS.map((group) => group.name);
    expect(names).toEqual([
      'Inicio y dashboard',
      'Clientes',
      'Catálogo de servicios',
      'Personal',
      'Tareas y órdenes de trabajo',
      'Almacén e inventario',
      'Proveedores',
      'Facturación',
      'Cobranza',
      'Infraestructura de red',
      'Centro de actividad',
      'Integraciones',
      'Administración del sistema',
      'Auditoría',
    ]);
    expect(REGISTRATION_PERMISSION_CODES).not.toContain('platform.health');
    expect(REGISTRATION_PERMISSION_CODES).not.toContain('customers.equipment.view');
    expect(REGISTRATION_PERMISSION_CODES).toContain('customers.delete');
    expect(REGISTRATION_PERMISSION_CODES).toContain('contract_followups.view');
    expect(permissionDependencies('contract_followups.view')).toContain('flow_templates.view');
    expect(permissionDependencies('customers.delete')).toEqual(['customers.view']);
    expect(permissionDependencies('customers.manage')).not.toContain('customers.delete');
  });

  it('mantiene dependencias coherentes en las plantillas de roles', () => {
    for (const role of ROLE_DEFINITIONS) {
      const codes = new Set<string>(role.permissions);
      for (const code of codes) {
        for (const dependency of permissionDependencies(code)) {
          expect({ role: role.code, code, dependency, present: codes.has(dependency) }).toEqual({
            role: role.code, code, dependency, present: true,
          });
        }
      }
    }
  });

  it('acepta solicitudes válidas y rechaza estados impuestos, duplicados y contraseñas ausentes', async () => {
    await expect(validate(base)).resolves.toBeInstanceOf(CreateUserDto);
    await expect(validate({ ...base, accountStatus: 'ACTIVE' })).rejects.toBeDefined();
    await expect(validate({ ...base, companyIds: [] })).rejects.toBeDefined();
    await expect(validate({ ...base, companyIds: [base.companyIds[0], base.companyIds[0]] })).rejects.toBeDefined();
    await expect(validate({ ...base, permissions: null })).rejects.toBeDefined();
    await expect(validate({ ...base, credentialMode: 'otro' })).rejects.toBeDefined();
    await expect(validate({ ...base, credentialMode: 'admin_password' })).rejects.toBeDefined();
    await expect(validate({
      ...base, credentialMode: 'admin_password', initialPassword: password, confirmPassword: password,
    })).resolves.toBeInstanceOf(CreateUserDto);
  });
});

const databaseUrl = process.env.HISP_REGISTRATION_TEST_DATABASE_URL;
const integration = databaseUrl ? describe : describe.skip;

integration('registro de usuarios: integración con PostgreSQL aislado', () => {
  jest.setTimeout(60_000);
  let db: PrismaClient;
  let repository: IdentityRepository;
  let service: IdentityService;
  let commercial: CommercialService;
  let mobile: MobileAccessService;
  let root: ActorContext;
  let companies: string[];
  let inactive: string;
  let customers: string[];
  let sequence = 0;
  const invitations: { to: string; url: string; expires: Date }[] = [];
  const mailer = {
    sendInvitation: jest.fn(async (to: string, _name: string, url: string, expires: Date) => {
      invitations.push({ to, url, expires });
    }),
    sendLoginCode: jest.fn(async () => undefined),
  };
  const config = {
    values: {
      verification: { pepper: 'test-pepper', ttlSeconds: 300, maxAttempts: 5 },
      corsOrigins: ['http://localhost:5173'],
      nodeEnv: 'test',
    },
  };

  beforeAll(async () => {
    const url = new URL(databaseUrl!);
    if (!url.pathname.startsWith('/hisp_reg_test_')) {
      throw new Error('La prueba requiere una base de datos aislada hisp_reg_test_.');
    }
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl! }) });
    const modules = new Map<string, string>();
    for (const module of ACCESS_MODULES) {
      const row = await db.module.create({ data: { code: module.code, name: module.name, isActive: true } });
      modules.set(module.code, row.id);
    }
    const permissions = new Map<string, string>();
    for (const permission of ACCESS_PERMISSIONS) {
      const row = await db.permission.create({
        data: {
          code: permission.code,
          name: permission.name,
          action: permission.action,
          moduleId: modules.get(permission.moduleCode)!,
        },
      });
      permissions.set(permission.code, row.id);
    }
    for (const role of ROLE_DEFINITIONS) {
      await db.role.create({
        data: {
          code: role.code,
          name: role.name,
          description: role.description,
          isSystemRole: true,
          isActive: true,
          permissions: { create: role.permissions.map((code) => ({ permissionId: permissions.get(code)!, isGranted: true })) },
        },
      });
    }
    companies = [];
    customers = [];
    for (let i = 0; i < 4; i++) {
      const company = await db.company.create({
        data: { code: `T${i}`, legalName: `Empresa ${i}`, taxId: `2000000000${i}`, isActive: true },
      });
      companies.push(company.id);
      const customer = await db.customer.create({
        data: {
          companyId: company.id,
          customerType: 'DOMESTIC',
          code: `C${i}`,
          displayName: `Cliente compartido ${i}`,
          documentType: 'DNI',
          documentNumber: `1000000${i}`,
          email: `cliente${i}@example.test`,
        },
      });
      customers.push(customer.id);
    }
    inactive = (await db.company.create({ data: { code: 'OFF', legalName: 'Empresa inactiva', isActive: false } })).id;

    repository = new IdentityRepository(db as never);
    const passwords = new PasswordHasher({ memoryCost: 19_456, timeCost: 2, parallelism: 1 });
    mobile = new MobileAccessService(db as never, config as never, passwords);
    service = new IdentityService(
      repository,
      passwords,
      mailer as never,
      { noteFailure: jest.fn(async () => undefined) } as never,
      config as never,
      mobile,
    );
    commercial = new CommercialService(db as never, config as never, {} as never, {} as never);

    const legacy = await db.user.create({
      data: { firstName: 'Root', lastName: 'Existente', email: 'root@example.test', isActive: true, accountStatus: 'ACTIVE' },
    });
    const general = await db.role.findUniqueOrThrow({ where: { code: 'general_administrator' } });
    await db.userRoleAssignment.create({ data: { userId: legacy.id, roleId: general.id, companyId: null, isActive: true } });
    await db.userCompanyMembership.create({
      data: { userId: legacy.id, companyId: companies[0]!, isDefault: true, isActive: true },
    });
    root = (await session(legacy.id)).actor;
  });

  afterAll(async () => {
    if (db) await db.$disconnect();
  });

  async function session(userId: string) {
    const token = createSessionToken();
    const csrf = createSessionToken();
    const membership = await db.userCompanyMembership.findFirst({
      where: { userId, isActive: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    await db.userSession.create({
      data: {
        userId,
        sessionTokenHash: token.tokenHash,
        csrfTokenHash: csrf.tokenHash,
        activeCompanyId: membership?.companyId ?? null,
        lastActivityAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 60_000),
      },
    });
    const actor = await repository.resolveSession(hashSessionToken(token.token), undefined, new Date(), false);
    if (typeof actor === 'string') throw new Error(`Sesión no disponible: ${actor}`);
    return { actor, token: token.token, csrf: csrf.token };
  }

  async function employee(companyId = companies[0]!) {
    sequence++;
    return db.employee.create({
      data: {
        companyId,
        documentType: 'DNI',
        documentNumber: String(70000000 + sequence),
        firstName: 'Persona',
        lastName: `Prueba ${sequence}`,
        jobTitle: 'Prueba',
      },
    });
  }

  async function request(overrides: Record<string, unknown> = {}) {
    const person = await employee();
    return {
      employeeId: person.id,
      email: `usuario${sequence}@example.test`,
      roleCode: 'operator',
      companyIds: [companies[0]!, companies[1]!],
      defaultCompanyId: companies[1]!,
      permissions: ['home.view', 'customers.view'],
      credentialMode: 'admin_password' as const,
      initialPassword: password,
      confirmPassword: password,
      ...overrides,
    };
  }

  async function create(overrides: Record<string, unknown> = {}, actor = root) {
    return service.createUser(actor, await request(overrides) as never, meta);
  }

  async function guard(
    userId: string,
    permission: string | undefined,
    input: { method?: string; params?: unknown; query?: unknown; body?: unknown; path?: string } = {},
  ) {
    const current = await session(userId);
    const reflector = {
      getAllAndOverride: (key: string) => key === 'requiredPermission' ? permission : false,
    };
    const instance = new SessionGuard(reflector as never, repository, config as never);
    const req = {
      cookies: { [SESSION_COOKIE]: current.token },
      method: input.method ?? 'GET',
      url: input.path ?? '/api/v1/customers',
      headers: { origin: 'http://localhost:5173', [CSRF_HEADER]: current.csrf },
      params: input.params ?? {},
      query: input.query ?? {},
      body: input.body,
    };
    const context = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext;
    return instance.canActivate(context);
  }

  it('conserva el acceso global de los administradores existentes', async () => {
    expect(isGeneralAdministrator(root)).toBe(true);
    expect(canAccessCompany(root, companies[3]!)).toBe(true);
    expect((await repository.listCompanies(root)).length).toBe(5);
  });

  it('ofrece solo empresas activas y el catálogo central', async () => {
    const options = await service.registrationOptions(root);
    expect(options.companies.map((company) => company.id).sort()).toEqual([...companies].sort());
    expect(options.roles.map((role) => role.code).sort()).toEqual(['administrator', 'general_administrator', 'operator']);
    const grouped = options.modules.flatMap((module) => module.permissions);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect(grouped.sort()).toEqual(ACCESS_PERMISSIONS.map((permission) => permission.code).sort());
    expect(options.permissions.every((permission) => permission.name !== permission.code)).toBe(true);
  });

  it('persiste empresas, empresa predeterminada, permisos personalizados y contraseña cifrada', async () => {
    const sent = mailer.sendInvitation.mock.calls.length;
    const created = await create({ roleCode: 'general_administrator' });
    const stored = await db.user.findUniqueOrThrow({
      where: { id: created.id },
      include: { memberships: true, permissionOverrides: true },
    });
    expect(stored.scopedAccess).toBe(true);
    expect(stored.accountStatus).toBe('ACTIVE');
    expect(stored.passwordHash).toMatch(/^\$argon2/);
    expect(stored.memberships.map((item) => item.companyId).sort()).toEqual(companies.slice(0, 2).sort());
    expect(stored.memberships.filter((item) => item.isDefault).map((item) => item.companyId)).toEqual([companies[1]]);
    expect(stored.permissionOverrides.length).toBeGreaterThan(0);
    expect(mailer.sendInvitation.mock.calls.length).toBe(sent);
    expect(JSON.stringify(created)).not.toContain(password);
    expect(JSON.stringify(created)).not.toContain('passwordHash');
    const audits = await db.auditLog.findMany({ where: { entityId: created.id } });
    expect(JSON.stringify(audits)).not.toContain(password);
    expect(JSON.stringify(audits)).not.toContain(stored.passwordHash!);

    const { actor } = await session(created.id);
    expect(actor.activeCompanyId).toBe(companies[1]);
    expect(isGeneralAdministrator(actor)).toBe(false);
    expect(permissionsFor(actor, companies[0]!)).toEqual(['customers.view', 'home.view']);
    expect(permissionsFor(actor, companies[2]!)).toEqual([]);
    expect((await service.session(actor)).companies.map((company) => company.companyId).sort())
      .toEqual(companies.slice(0, 2).sort());

    const listed = await commercial.listCustomers(actor, { q: 'compartido' }) as unknown as { id: string }[];
    expect(listed.map((item) => item.id).sort()).toEqual(customers.slice(0, 2).sort());
    await expect(commercial.getCustomer(actor, customers[0]!)).resolves.toBeDefined();
    await expect(commercial.getCustomer(actor, customers[2]!)).rejects.toBeDefined();
    await expect(commercial.listCustomers(actor, { companyId: companies[2]! })).rejects.toBeDefined();
    await expect(commercial.createCustomer(actor, { companyId: companies[0]! } as never, meta)).rejects.toBeDefined();
    await expect(commercial.createCustomer(actor, { companyId: companies[2]! } as never, meta)).rejects.toBeDefined();
    await expect(repository.setActiveCompany(actor, companies[2]!, meta)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(repository.getCompany(actor, companies[3]!)).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const exported = await commercial.exportCustomers(actor, { columns: ['name'], format: 'xlsx' } as never);
    const ExcelJS = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(exported.buffer as never);
    const text: string[] = [];
    workbook.worksheets.forEach((sheet) => sheet.eachRow((row) => { text.push(JSON.stringify(row.values)); }));
    expect(text.join('\n')).toContain('Cliente compartido 0');
    expect(text.join('\n')).toContain('Cliente compartido 1');
    expect(text.join('\n')).not.toContain('Cliente compartido 2');
    expect(text.join('\n')).not.toContain('Cliente compartido 3');
    await expect(commercial.exportCustomers(actor, {
      columns: ['name'], format: 'xlsx', companyId: companies[2],
    } as never)).rejects.toBeDefined();

    await expect(guard(created.id, 'customers.view', { query: { companyId: companies[0] } })).resolves.toBe(true);
    await expect(guard(created.id, 'customers.manage')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(guard(created.id, 'customers.view', { query: { companyId: companies[2] } })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(guard(created.id, 'companies.view', { params: { companyId: companies[3] } })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(guard(created.id, undefined, {
      method: 'POST', body: { companyIds: [companies[2]] },
    })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(service.createCompany(actor, { legalName: 'Nueva' }, meta)).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const login = await service.login({ email: created.email, password }, meta);
    expect(login.status).toBe('verification_required');
  });

  it('rechaza empresas inactivas, predeterminadas inválidas y permisos contradictorios sin crear cuentas', async () => {
    const before = await db.user.count();
    await expect(create({ companyIds: [inactive], defaultCompanyId: inactive })).rejects.toMatchObject({ code: 'INVALID_COMPANY' });
    await expect(create({ defaultCompanyId: companies[2] })).rejects.toMatchObject({ code: 'INVALID_DEFAULT_COMPANY' });
    await expect(create({ companyIds: [] })).rejects.toMatchObject({ code: 'COMPANY_REQUIRED' });
    await expect(create({ permissions: ['customers.manage'] })).rejects.toMatchObject({ code: 'PERMISSION_DEPENDENCY' });
    await expect(create({ permissions: ['desconocido.view'] })).rejects.toMatchObject({ code: 'UNKNOWN_PERMISSION' });
    await expect(create({ initialPassword: 'sololetraslarga', confirmPassword: 'sololetraslarga' })).rejects.toMatchObject({ code: 'INVALID_PASSWORD' });
    await expect(create({ confirmPassword: 'OtraClave2026' })).rejects.toMatchObject({ code: 'PASSWORD_MISMATCH' });
    await expect(create({ credentialMode: 'invitation' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(await db.user.count()).toBe(before);
  });

  it('impide que un administrador limitado delegue empresas o permisos fuera de su alcance', async () => {
    const admin = await create({
      roleCode: 'general_administrator',
      permissions: ['home.view', 'users.view', 'users.manage', 'customers.view'],
    });
    const { actor } = await session(admin.id);
    const options = await service.registrationOptions(actor);
    expect(options.companies.map((company) => company.id).sort()).toEqual(companies.slice(0, 2).sort());
    expect(options.companies[0]!.delegablePermissions).not.toContain('billing.view');

    await expect(create({
      companyIds: [companies[2]!], defaultCompanyId: companies[2]!,
    }, actor)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(create({ permissions: ['billing.view'] }, actor)).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const child = await create({ roleCode: 'general_administrator', permissions: ['home.view'] }, actor);
    expect((await db.user.findUniqueOrThrow({ where: { id: child.id } })).scopedAccess).toBe(true);

    await expect(repository.assignCompany(actor, admin.id, companies[2]!, meta)).rejects.toBeDefined();
    await expect(repository.resetPassword(actor, root.userId, 'hash', meta, new Date())).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(mobile.grant(actor, child.id, 'billing.view', companies[0]!, meta)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(mobile.grant(actor, admin.id, 'customers.view', null, meta)).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const operatorAdmin = await create({
      roleCode: 'administrator',
      permissions: ['home.view', 'users.view', 'users.manage'],
    });
    const limited = (await session(operatorAdmin.id)).actor;
    await expect(create({ roleCode: 'general_administrator', permissions: ['home.view'] }, limited))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });

    const visible = await service.listUsers(actor);
    expect(visible.some((user) => user.id === root.userId)).toBe(true);
    const multi = await create({ companyIds: companies, defaultCompanyId: companies[0] });
    const detail = await service.getUser(actor, multi.id);
    expect(detail.companies.map((company) => company.companyId).sort()).toEqual(companies.slice(0, 2).sort());
  });

  it('aplica la revocación de membresías y mantiene restringido el rol tras cambios posteriores', async () => {
    const created = await create();
    await repository.replaceRole(root, created.id, companies[0]!, 'general_administrator', meta);
    let actor = (await session(created.id)).actor;
    expect(isGeneralAdministrator(actor)).toBe(false);
    expect(canAccessCompany(actor, companies[2]!)).toBe(false);

    await db.userCompanyMembership.update({
      where: { userId_companyId: { userId: created.id, companyId: companies[1]! } },
      data: { isActive: false },
    });
    actor = (await session(created.id)).actor;
    expect(canAccessCompany(actor, companies[1]!)).toBe(false);
    expect(hasPermission(actor, 'home.view', companies[1]!)).toBe(false);
    expect(actor.activeCompanyId).toBe(companies[0]);
  });

  it('filtra los destinatarios de notificaciones según permisos y empresas', async () => {
    const allowed = await create({ permissions: ['home.view', 'customers.view'] });
    const denied = await create({ roleCode: 'administrator', permissions: ['home.view'] });
    const notifications = new NotificationsService(db as never);
    const recipients = await (notifications as unknown as {
      recipients(companyId: string | null, permission: string, actor: string | null): Promise<string[]>;
    }).recipients(companies[0]!, 'customers.view', null);
    expect(recipients).toContain(allowed.id);
    expect(recipients).not.toContain(denied.id);
    const outside = await (notifications as unknown as {
      recipients(companyId: string | null, permission: string, actor: string | null): Promise<string[]>;
    }).recipients(companies[2]!, 'customers.view', null);
    expect(outside).not.toContain(allowed.id);
  });

  it('envía invitaciones de un solo uso, con vencimiento, y activa la cuenta', async () => {
    const person = await employee();
    const created = await service.createUser(actorRoot(), {
      employeeId: person.id,
      email: 'invitado@example.test',
      roleCode: 'administrator',
      companyIds: [companies[0]!, companies[1]!],
      defaultCompanyId: companies[0]!,
      permissions: ['home.view', 'dashboard.view'],
      credentialMode: 'invitation',
    }, meta);
    expect(created.accountStatus).toBe('PENDING_ACTIVATION');
    const sent = invitations.find((item) => item.to === created.email)!;
    expect(sent).toBeDefined();
    const token = new URL(sent.url).searchParams.get('token')!;
    const invitation = await db.userInvitation.findFirstOrThrow({ where: { userId: created.id } });
    expect(invitation.tokenHash).not.toBe(token);
    expect(invitation.expiresAt.getTime() - Date.now()).toBeGreaterThan(47 * 60 * 60_000);
    await expect(service.login({ email: created.email, password }, meta)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

    await expect(service.acceptInvitation(token, password, meta)).resolves.toEqual({ status: 'activated' });
    const activated = await db.user.findUniqueOrThrow({ where: { id: created.id } });
    expect(activated.accountStatus).toBe('ACTIVE');
    expect(activated.isActive).toBe(true);
    await expect(service.acceptInvitation(token, password, meta)).rejects.toMatchObject({ code: 'INVALID_INVITATION' });

    const other = await employee();
    const expiring = await service.createUser(root, {
      employeeId: other.id,
      email: 'vencido@example.test',
      companyId: companies[0]!,
      roleCode: 'operator',
    }, meta);
    const expiredToken = new URL(invitations.find((item) => item.to === expiring.email)!.url).searchParams.get('token')!;
    await db.userInvitation.updateMany({
      where: { userId: expiring.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(service.acceptInvitation(expiredToken, password, meta)).rejects.toMatchObject({ code: 'INVALID_INVITATION' });
    expect((await db.user.findUniqueOrThrow({ where: { id: expiring.id } })).accountStatus).toBe('PENDING_ACTIVATION');
  });

  function actorRoot() {
    return root;
  }
});
