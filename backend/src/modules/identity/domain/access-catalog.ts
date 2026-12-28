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
  { code: 'network', name: 'Gestión de red e infraestructura' },
  { code: 'finance', name: 'Gestión administrativa y financiera' },
  { code: 'control', name: 'Consultas y control' },
  { code: 'administration', name: 'Administración del sistema' },
];

export const ACCESS_PERMISSIONS: readonly CatalogPermission[] = [
  { code: 'home.view', moduleCode: 'platform', name: 'Ver inicio', action: 'view' },
  { code: 'dashboard.view', moduleCode: 'platform', name: 'Ver dashboard', action: 'view' },
  { code: 'platform.health', moduleCode: 'platform', name: 'Ver estado técnico', action: 'view' },
  { code: 'customers.view', moduleCode: 'commercial', name: 'Consultar clientes', action: 'view' },
  { code: 'customers.manage', moduleCode: 'commercial', name: 'Administrar clientes', action: 'manage' },
  { code: 'customers.equipment.view', moduleCode: 'commercial', name: 'Consultar acceso técnico de equipos', action: 'view' },
  { code: 'reminders.view', moduleCode: 'commercial', name: 'Consultar alertas y recordatorios', action: 'view' },
  { code: 'reminders.manage', moduleCode: 'commercial', name: 'Administrar alertas y recordatorios', action: 'manage' },
  { code: 'services.view', moduleCode: 'commercial', name: 'Consultar servicios y planes', action: 'view' },
  { code: 'services.manage', moduleCode: 'commercial', name: 'Administrar servicios asociados', action: 'manage' },
  { code: 'contracts.view', moduleCode: 'commercial', name: 'Consultar contratos', action: 'view' },
  { code: 'contracts.manage', moduleCode: 'commercial', name: 'Administrar contratos', action: 'manage' },
  { code: 'flow_templates.view', moduleCode: 'commercial', name: 'Consultar plantillas de flujo', action: 'view' },
  { code: 'flow_templates.manage', moduleCode: 'commercial', name: 'Administrar plantillas de flujo', action: 'manage' },
  { code: 'staff.view', moduleCode: 'operations', name: 'Consultar personal', action: 'view' },
  { code: 'employees.manage', moduleCode: 'operations', name: 'Administrar personal', action: 'manage' },
  { code: 'employees.sensitive.view', moduleCode: 'operations', name: 'Consultar datos privados de personal', action: 'view' },
  { code: 'employees.sensitive.manage', moduleCode: 'operations', name: 'Modificar datos privados de personal', action: 'manage' },
  { code: 'employees.compensation.view', moduleCode: 'operations', name: 'Consultar remuneración', action: 'view' },
  { code: 'employees.compensation.manage', moduleCode: 'operations', name: 'Modificar remuneración', action: 'manage' },
  { code: 'work_orders.view', moduleCode: 'operations', name: 'Consultar tareas y órdenes', action: 'view' },
  { code: 'work_orders.manage', moduleCode: 'operations', name: 'Administrar tareas y órdenes', action: 'manage' },
  { code: 'warehouse.view', moduleCode: 'logistics', name: 'Consultar almacén', action: 'view' },
  { code: 'warehouse.manage', moduleCode: 'logistics', name: 'Administrar almacén', action: 'manage' },
  { code: 'network_nodes.view', moduleCode: 'network', name: 'Consultar infraestructura de red', action: 'view' },
  { code: 'network_nodes.manage', moduleCode: 'network', name: 'Administrar nodos de red', action: 'manage' },
  { code: 'suppliers.view', moduleCode: 'finance', name: 'Consultar proveedores', action: 'view' },
  { code: 'suppliers.manage', moduleCode: 'finance', name: 'Administrar proveedores', action: 'manage' },
  { code: 'suppliers.banking.view', moduleCode: 'finance', name: 'Consultar datos bancarios', action: 'view' },
  { code: 'suppliers.banking.manage', moduleCode: 'finance', name: 'Modificar datos bancarios', action: 'manage' },
  { code: 'company_service_records.view', moduleCode: 'finance', name: 'Consultar registro de servicios', action: 'view' },
  { code: 'company_service_records.manage', moduleCode: 'finance', name: 'Administrar registro de servicios', action: 'manage' },
  { code: 'billing.view', moduleCode: 'finance', name: 'Consultar facturación', action: 'view' },
  { code: 'billing.manage', moduleCode: 'finance', name: 'Administrar facturación', action: 'manage' },
  { code: 'collections.view', moduleCode: 'finance', name: 'Consultar cobranza', action: 'view' },
  { code: 'collections.manage', moduleCode: 'finance', name: 'Administrar cobranza', action: 'manage' },
  { code: 'notifications.view', moduleCode: 'control', name: 'Consultar notificaciones', action: 'view' },
  { code: 'notifications.manage', moduleCode: 'control', name: 'Administrar centro de actividad', action: 'manage' },

  { code: 'companies.view', moduleCode: 'administration', name: 'Consultar empresas', action: 'view' },
  { code: 'companies.manage', moduleCode: 'administration', name: 'Administrar empresas', action: 'manage' },
  { code: 'billing.environment.manage', moduleCode: 'finance', name: 'Cambiar el entorno de facturación', action: 'manage' },
  { code: 'users.view', moduleCode: 'administration', name: 'Consultar usuarios', action: 'view' },
  { code: 'users.manage', moduleCode: 'administration', name: 'Administrar usuarios web', action: 'manage' },
  { code: 'users.mobile.view', moduleCode: 'administration', name: 'Consultar usuarios móviles', action: 'view' },
  { code: 'mobile.access', moduleCode: 'administration', name: 'Permitir acceso a H-ISP App', action: 'view' },
  { code: 'mobile.tasks.read', moduleCode: 'administration', name: 'Consultar tareas asignadas', action: 'view' },
  { code: 'mobile.tasks.update', moduleCode: 'administration', name: 'Actualizar tareas', action: 'manage' },
  { code: 'mobile.installations.read', moduleCode: 'administration', name: 'Consultar instalaciones', action: 'view' },
  { code: 'mobile.installations.register', moduleCode: 'administration', name: 'Registrar instalaciones', action: 'manage' },
  { code: 'mobile.installations.verify', moduleCode: 'administration', name: 'Verificar instalaciones', action: 'manage' },
  { code: 'mobile.inventory.read', moduleCode: 'administration', name: 'Consultar inventario', action: 'view' },
  { code: 'mobile.inventory.entry', moduleCode: 'administration', name: 'Registrar entrada de equipos', action: 'manage' },
  { code: 'mobile.inventory.edit', moduleCode: 'administration', name: 'Editar equipos', action: 'manage' },
  { code: 'mobile.inventory.exit', moduleCode: 'administration', name: 'Registrar salida de equipos', action: 'manage' },
  { code: 'mobile.inventory.transfer', moduleCode: 'administration', name: 'Transferir inventario móvil', action: 'manage' },
  { code: 'mobile.evidence.capture', moduleCode: 'administration', name: 'Capturar fotografías y evidencias', action: 'manage' },
  { code: 'mobile.sync.execute', moduleCode: 'administration', name: 'Sincronizar información', action: 'manage' },
  { code: 'mobile.admin.staff.view', moduleCode: 'administration', name: 'Consultar personal autorizado', action: 'view' },
  { code: 'mobile.admin.staff.manage', moduleCode: 'administration', name: 'Administrar personal autorizado', action: 'manage' },
  { code: 'mobile.admin.tasks.view', moduleCode: 'administration', name: 'Consultar tareas e instalaciones', action: 'view' },
  { code: 'mobile.admin.tasks.manage', moduleCode: 'administration', name: 'Gestionar tareas e instalaciones', action: 'manage' },
  { code: 'mobile.admin.inventory.view', moduleCode: 'administration', name: 'Consultar inventario y movimientos', action: 'view' },
  { code: 'mobile.admin.inventory.manage', moduleCode: 'administration', name: 'Administrar inventario y movimientos', action: 'manage' },
  { code: 'mobile.admin.operations.view', moduleCode: 'administration', name: 'Consultar información operativa', action: 'view' },
  { code: 'mobile.devices.reset', moduleCode: 'administration', name: 'Restablecer dispositivo móvil', action: 'manage' },
  { code: 'access.view', moduleCode: 'administration', name: 'Consultar roles', action: 'view' },
  { code: 'access.manage', moduleCode: 'administration', name: 'Administrar permisos', action: 'manage' },
  { code: 'audit.view', moduleCode: 'administration', name: 'Consultar auditoría', action: 'view' },
  { code: 'settings.view', moduleCode: 'administration', name: 'Consultar configuración', action: 'view' },
  { code: 'settings.manage', moduleCode: 'administration', name: 'Modificar configuración', action: 'manage' },
];

const ADMINISTRATOR_EXCLUSIONS = new Set([
  'companies.manage',
  'billing.environment.manage',
  'access.manage',
  'settings.view',
  'settings.manage',
  'users.mobile.view',
  'mobile.access',
  'employees.compensation.view',
  'employees.compensation.manage',
  'employees.sensitive.view',
  'employees.sensitive.manage',
  'suppliers.banking.view',
  'suppliers.banking.manage',
  'mobile.devices.reset',
]);

/** El acceso web no concede el uso de la aplicación. */
const MOBILE_APP_PERMISSIONS = new Set([
  'mobile.access',
  'mobile.tasks.read',
  'mobile.tasks.update',
  'mobile.installations.read',
  'mobile.installations.register',
  'mobile.installations.verify',
  'mobile.inventory.read',
  'mobile.inventory.entry',
  'mobile.inventory.edit',
  'mobile.inventory.exit',
  'mobile.inventory.transfer',
  'mobile.evidence.capture',
  'mobile.sync.execute',
  'mobile.admin.staff.view',
  'mobile.admin.staff.manage',
  'mobile.admin.tasks.view',
  'mobile.admin.tasks.manage',
  'mobile.admin.inventory.view',
  'mobile.admin.inventory.manage',
  'mobile.admin.operations.view',
]);

export const ROLE_DEFINITIONS = [
  {
    code: GENERAL_ADMINISTRATOR_ROLE,
    name: 'Administrador general',
    description: 'Alcance corporativo reservado. No se asigna por defecto a un administrador de empresa.',
    permissions: ACCESS_PERMISSIONS.map((permission) => permission.code).filter((code) => !MOBILE_APP_PERMISSIONS.has(code)),
  },
  {
    code: ADMINISTRATOR_ROLE,
    name: 'Administrador',
    description: 'Administra usuarios de las empresas asignadas y no modifica la configuración global.',
    permissions: ACCESS_PERMISSIONS.map((permission) => permission.code).filter(
      (code) => !ADMINISTRATOR_EXCLUSIONS.has(code) && !MOBILE_APP_PERMISSIONS.has(code),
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

/** Agrupación de presentación del catálogo de permisos. */
export const PERMISSION_GROUPS: readonly { code: string; name: string; match: (code: string) => boolean }[] = [
  { code: 'home', name: 'Inicio y dashboard', match: (code) => ['home.view', 'dashboard.view', 'platform.health'].includes(code) },
  { code: 'customers', name: 'Clientes', match: (code) => code.startsWith('customers.') },
  { code: 'services', name: 'Servicios y contratos', match: (code) => /^(services|contracts|flow_templates)\./.test(code) },
  { code: 'personnel', name: 'Personal', match: (code) => /^(staff|employees)\./.test(code) },
  { code: 'work_orders', name: 'Tareas y órdenes de trabajo', match: (code) => code.startsWith('work_orders.') },
  { code: 'warehouse', name: 'Almacén e inventario', match: (code) => code.startsWith('warehouse.') },
  { code: 'network', name: 'Red e infraestructura', match: (code) => code.startsWith('network_nodes.') },
  { code: 'suppliers', name: 'Proveedores', match: (code) => code.startsWith('suppliers.') },
  { code: 'service_records', name: 'Registro de servicios', match: (code) => code.startsWith('company_service_records.') },
  { code: 'billing', name: 'Facturación', match: (code) => code.startsWith('billing.') },
  { code: 'collections', name: 'Cobranza', match: (code) => code.startsWith('collections.') },
  { code: 'activity', name: 'Centro de actividad', match: (code) => code.startsWith('notifications.') },
  { code: 'administration', name: 'Administración del sistema', match: (code) => /^(companies|users|access|audit|settings|mobile)\./.test(code) },
];

const SPECIAL_DEPENDENCIES: Readonly<Record<string, readonly string[]>> = {
  'customers.equipment.view': ['customers.view'],
  'employees.manage': ['staff.view'],
  'employees.sensitive.view': ['staff.view'],
  'employees.sensitive.manage': ['employees.sensitive.view'],
  'employees.compensation.view': ['staff.view'],
  'employees.compensation.manage': ['employees.compensation.view'],
  'suppliers.banking.view': ['suppliers.view'],
  'suppliers.banking.manage': ['suppliers.banking.view'],
  'billing.environment.manage': ['billing.view'],
  'mobile.tasks.update': ['mobile.access', 'mobile.tasks.read'],
  'mobile.installations.register': ['mobile.access', 'mobile.installations.read'],
  'mobile.installations.verify': ['mobile.access', 'mobile.installations.read'],
  'mobile.inventory.entry': ['mobile.access', 'mobile.inventory.read'],
  'mobile.inventory.edit': ['mobile.access', 'mobile.inventory.read'],
  'mobile.inventory.exit': ['mobile.access', 'mobile.inventory.read'],
  'mobile.inventory.transfer': ['mobile.access', 'mobile.inventory.read'],
  'mobile.admin.staff.manage': ['mobile.access', 'mobile.admin.staff.view'],
  'mobile.admin.tasks.manage': ['mobile.access', 'mobile.admin.tasks.view'],
  'mobile.admin.inventory.manage': ['mobile.access', 'mobile.admin.inventory.view'],
};

/** No existen permisos de módulo obligatorios para las cuentas registradas. */
export const MANDATORY_REGISTRATION_PERMISSIONS: readonly string[] = [];

export function permissionDependencies(code: string): readonly string[] {
  const special = SPECIAL_DEPENDENCIES[code];
  if (special) return special;
  if (MOBILE_APP_PERMISSIONS.has(code) && code !== 'mobile.access') return ['mobile.access'];
  if (code.endsWith('.manage')) {
    const view = code.slice(0, -'.manage'.length) + '.view';
    if (isKnownPermission(view)) return [view];
  }
  return [];
}

export function permissionLabel(code: string, storedName?: string | null): string {
  const catalog = ACCESS_PERMISSIONS.find((permission) => permission.code === code);
  const stored = storedName?.trim();
  if (stored && stored !== code && !/^[a-z0-9_]+(\.[a-z0-9_]+)+$/.test(stored)) return stored;
  if (catalog) return catalog.name;
  return 'Permiso adicional del sistema';
}
