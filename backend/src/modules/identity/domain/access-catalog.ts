export interface CatalogModule {
  code: string;
  name: string;
  parentCode?: string;
}

export interface CatalogPermission {
  code: string;
  moduleCode: string;
  name: string;
  action: 'view' | 'manage';
}

export const GENERAL_ADMINISTRATOR_ROLE = 'general_administrator';
export const ADMINISTRATOR_ROLE = 'administrator';
export const OPERATOR_ROLE = 'operator';

export const ACCESS_MODULES: readonly CatalogModule[] = [
  { code: 'platform', name: 'Plataforma' },
  { code: 'commercial', name: 'Gestión comercial' },
  { code: 'operations', name: 'Personal y operaciones' },
  { code: 'logistics', name: 'Gestión logística' },
  { code: 'finance', name: 'Gestión administrativa y financiera' },
  { code: 'control', name: 'Consultas y control' },
  { code: 'administration', name: 'Administración del sistema' },
];

export const ACCESS_PERMISSIONS: readonly CatalogPermission[] = [
  { code: 'home.view', moduleCode: 'platform', name: 'Ver inicio', action: 'view' },
  { code: 'dashboard.view', moduleCode: 'platform', name: 'Ver dashboard', action: 'view' },
  { code: 'platform.health', moduleCode: 'platform', name: 'Ver estado técnico', action: 'view' },
  { code: 'customers.view', moduleCode: 'commercial', name: 'Consultar clientes', action: 'view' },
  { code: 'services.view', moduleCode: 'commercial', name: 'Consultar servicios y planes', action: 'view' },
  { code: 'contracts.view', moduleCode: 'commercial', name: 'Consultar contratos', action: 'view' },
  { code: 'staff.view', moduleCode: 'operations', name: 'Consultar personal', action: 'view' },
  { code: 'work_orders.view', moduleCode: 'operations', name: 'Consultar tareas y órdenes', action: 'view' },
  { code: 'warehouse.view', moduleCode: 'logistics', name: 'Consultar almacén', action: 'view' },
  { code: 'suppliers.view', moduleCode: 'finance', name: 'Consultar proveedores', action: 'view' },
  { code: 'billing.view', moduleCode: 'finance', name: 'Consultar facturación', action: 'view' },
  { code: 'collections.view', moduleCode: 'finance', name: 'Consultar cobranza', action: 'view' },
  { code: 'reports.view', moduleCode: 'control', name: 'Consultar reportes', action: 'view' },
  { code: 'notifications.view', moduleCode: 'control', name: 'Consultar notificaciones', action: 'view' },
  { code: 'companies.view', moduleCode: 'administration', name: 'Consultar empresas', action: 'view' },
  { code: 'companies.manage', moduleCode: 'administration', name: 'Administrar empresas', action: 'manage' },
  { code: 'users.view', moduleCode: 'administration', name: 'Consultar usuarios', action: 'view' },
  { code: 'users.manage', moduleCode: 'administration', name: 'Administrar usuarios web', action: 'manage' },
  { code: 'users.mobile.view', moduleCode: 'administration', name: 'Consultar usuarios móviles', action: 'view' },
  { code: 'mobile.access', moduleCode: 'administration', name: 'Acceder a la aplicación móvil', action: 'view' },
  { code: 'access.view', moduleCode: 'administration', name: 'Consultar roles', action: 'view' },
  { code: 'access.manage', moduleCode: 'administration', name: 'Administrar permisos', action: 'manage' },
  { code: 'audit.view', moduleCode: 'administration', name: 'Consultar auditoría', action: 'view' },
  { code: 'settings.view', moduleCode: 'administration', name: 'Consultar configuración', action: 'view' },
  { code: 'settings.manage', moduleCode: 'administration', name: 'Modificar configuración', action: 'manage' },
];

const ADMINISTRATOR_EXCLUSIONS = new Set([
  'companies.manage',
  'access.manage',
  'settings.view',
  'settings.manage',
  'users.mobile.view',
  'mobile.access',
]);

/** Web administration does not grant use of the mobile application. */
const MOBILE_USE_PERMISSION = 'mobile.access';

export const ROLE_DEFINITIONS = [
  {
    code: GENERAL_ADMINISTRATOR_ROLE,
    name: 'Administrador general',
    description: 'Alcance corporativo reservado. No se asigna por defecto a un administrador de empresa.',
    permissions: ACCESS_PERMISSIONS.map((permission) => permission.code).filter((code) => code !== MOBILE_USE_PERMISSION),
  },
  {
    code: ADMINISTRATOR_ROLE,
    name: 'Administrador',
    description: 'Administra usuarios de las empresas asignadas y no modifica la configuración global.',
    permissions: ACCESS_PERMISSIONS.map((permission) => permission.code).filter(
      (code) => !ADMINISTRATOR_EXCLUSIONS.has(code),
    ),
  },
  {
    code: OPERATOR_ROLE,
    name: 'Operador',
    description: 'Accede al inicio y al dashboard de las empresas asignadas.',
    permissions: ['home.view', 'dashboard.view'],
  },
] as const;

export function isKnownPermission(code: string): boolean {
  return ACCESS_PERMISSIONS.some((permission) => permission.code === code);
}
