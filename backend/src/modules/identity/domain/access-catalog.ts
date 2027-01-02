export interface CatalogModule {
  code: string;
  name: string;
  parentCode?: string;
}

export interface CatalogPermission {
  code: string;
  moduleCode: string;
  name: string;
  action: 'view' | 'manage' | 'edit' | 'delete';
  registration?: boolean;
}

export interface RegistrationSection {
  code: string;
  name: string;
  permissions: readonly string[];
}

export interface RegistrationGroup {
  code: string;
  name: string;
  sections: readonly RegistrationSection[];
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
  { code: 'home.view', moduleCode: 'platform', name: 'Consultar inicio', action: 'view', registration: true },
  { code: 'dashboard.view', moduleCode: 'platform', name: 'Consultar dashboard', action: 'view', registration: true },
  { code: 'platform.health', moduleCode: 'platform', name: 'Ver estado técnico', action: 'view' },

  { code: 'customers.view', moduleCode: 'commercial', name: 'Consultar clientes', action: 'view', registration: true },
  { code: 'customers.manage', moduleCode: 'commercial', name: 'Administrar clientes (registrar y editar)', action: 'manage', registration: true },
  { code: 'customers.delete', moduleCode: 'commercial', name: 'Eliminar clientes', action: 'delete', registration: true },
  { code: 'customers.equipment.view', moduleCode: 'commercial', name: 'Consultar acceso técnico de equipos', action: 'view' },
  { code: 'reminders.view', moduleCode: 'commercial', name: 'Consultar alertas y recordatorios', action: 'view' },
  { code: 'reminders.manage', moduleCode: 'commercial', name: 'Administrar alertas y recordatorios', action: 'manage' },

  { code: 'services.view', moduleCode: 'commercial', name: 'Consultar catálogo de servicios', action: 'view', registration: true },
  { code: 'services.records.view', moduleCode: 'commercial', name: 'Consultar servicios', action: 'view', registration: true },
  { code: 'services.manage', moduleCode: 'commercial', name: 'Administrar servicios (registrar y editar)', action: 'manage', registration: true },
  { code: 'services.delete', moduleCode: 'commercial', name: 'Eliminar servicios', action: 'delete', registration: true },
  { code: 'contracts.view', moduleCode: 'commercial', name: 'Consultar contratos', action: 'view', registration: true },
  { code: 'contracts.manage', moduleCode: 'commercial', name: 'Administrar contratos (registrar y editar)', action: 'manage', registration: true },
  { code: 'contracts.delete', moduleCode: 'commercial', name: 'Eliminar contratos', action: 'delete', registration: true },
  { code: 'flow_templates.view', moduleCode: 'commercial', name: 'Consultar flujos', action: 'view', registration: true },
  { code: 'flow_templates.manage', moduleCode: 'commercial', name: 'Editar flujos', action: 'edit', registration: true },
  { code: 'flow_templates.delete', moduleCode: 'commercial', name: 'Eliminar flujos', action: 'delete', registration: true },
  { code: 'contract_followups.view', moduleCode: 'commercial', name: 'Consultar seguimientos', action: 'view', registration: true },
  { code: 'contract_followups.edit', moduleCode: 'commercial', name: 'Editar seguimientos', action: 'edit', registration: true },
  { code: 'contract_followups.delete', moduleCode: 'commercial', name: 'Eliminar seguimientos', action: 'delete', registration: true },

  { code: 'staff.view', moduleCode: 'operations', name: 'Consultar personal', action: 'view', registration: true },
  { code: 'employees.manage', moduleCode: 'operations', name: 'Administrar personal (registrar y editar)', action: 'manage', registration: true },
  { code: 'employees.delete', moduleCode: 'operations', name: 'Eliminar personal', action: 'delete', registration: true },
  { code: 'employees.sensitive.view', moduleCode: 'operations', name: 'Consultar datos privados de personal', action: 'view' },
  { code: 'employees.sensitive.manage', moduleCode: 'operations', name: 'Modificar datos privados de personal', action: 'manage' },
  { code: 'employees.compensation.view', moduleCode: 'operations', name: 'Consultar remuneración', action: 'view' },
  { code: 'employees.compensation.manage', moduleCode: 'operations', name: 'Modificar remuneración', action: 'manage' },

  { code: 'work_orders.summary.view', moduleCode: 'operations', name: 'Ver resumen', action: 'view', registration: true },
  { code: 'work_orders.tasks.view', moduleCode: 'operations', name: 'Ver tareas', action: 'view', registration: true },
  { code: 'work_orders.view', moduleCode: 'operations', name: 'Consultar tareas', action: 'view', registration: true },
  { code: 'work_orders.manage', moduleCode: 'operations', name: 'Administrar tareas (registrar y editar)', action: 'manage', registration: true },
  { code: 'work_orders.delete', moduleCode: 'operations', name: 'Eliminar tareas', action: 'delete', registration: true },
  { code: 'work_orders.followup.view', moduleCode: 'operations', name: 'Ver seguimiento de tareas', action: 'view', registration: true },
  { code: 'work_orders.followup.records.view', moduleCode: 'operations', name: 'Consultar seguimiento de tareas', action: 'view', registration: true },
  { code: 'work_orders.followup.manage', moduleCode: 'operations', name: 'Administrar seguimiento de tareas (registrar y editar)', action: 'manage', registration: true },
  { code: 'work_orders.followup.delete', moduleCode: 'operations', name: 'Eliminar seguimiento de tareas', action: 'delete', registration: true },

  { code: 'warehouse.summary.view', moduleCode: 'logistics', name: 'Ver resumen', action: 'view', registration: true },
  { code: 'warehouse.products.view', moduleCode: 'logistics', name: 'Ver productos', action: 'view', registration: true },
  { code: 'warehouse.movements.view', moduleCode: 'logistics', name: 'Ver movimientos', action: 'view', registration: true },
  { code: 'warehouse.products.records.view', moduleCode: 'logistics', name: 'Consultar productos', action: 'view', registration: true },
  { code: 'warehouse.products.manage', moduleCode: 'logistics', name: 'Administrar productos (registrar y editar)', action: 'manage', registration: true },
  { code: 'warehouse.products.delete', moduleCode: 'logistics', name: 'Eliminar productos', action: 'delete', registration: true },
  { code: 'warehouse.movements.records.view', moduleCode: 'logistics', name: 'Consultar movimientos', action: 'view', registration: true },
  { code: 'warehouse.movements.manage', moduleCode: 'logistics', name: 'Administrar movimientos (registrar y editar)', action: 'manage', registration: true },
  { code: 'warehouse.movements.delete', moduleCode: 'logistics', name: 'Eliminar movimientos', action: 'delete', registration: true },
  { code: 'warehouse.view', moduleCode: 'logistics', name: 'Consultar almacén', action: 'view' },
  { code: 'warehouse.manage', moduleCode: 'logistics', name: 'Administrar almacén', action: 'manage' },

  { code: 'network_nodes.view', moduleCode: 'network', name: 'Consultar infraestructura de red', action: 'view', registration: true },
  { code: 'network.summary.view', moduleCode: 'network', name: 'Ver resumen de infraestructura', action: 'view', registration: true },
  { code: 'network_nodes.records.view', moduleCode: 'network', name: 'Consultar nodos', action: 'view', registration: true },
  { code: 'network_nodes.manage', moduleCode: 'network', name: 'Editar nodos', action: 'edit', registration: true },
  { code: 'network_nodes.delete', moduleCode: 'network', name: 'Eliminar nodos', action: 'delete', registration: true },

  { code: 'suppliers.view', moduleCode: 'finance', name: 'Consultar proveedores', action: 'view', registration: true },
  { code: 'suppliers.manage', moduleCode: 'finance', name: 'Administrar proveedores (registrar y editar)', action: 'manage', registration: true },
  { code: 'suppliers.delete', moduleCode: 'finance', name: 'Eliminar proveedores', action: 'delete', registration: true },
  { code: 'suppliers.banking.view', moduleCode: 'finance', name: 'Consultar datos bancarios', action: 'view' },
  { code: 'suppliers.banking.manage', moduleCode: 'finance', name: 'Modificar datos bancarios', action: 'manage' },
  { code: 'company_service_records.view', moduleCode: 'finance', name: 'Consultar registro de servicios', action: 'view' },
  { code: 'company_service_records.manage', moduleCode: 'finance', name: 'Administrar registro de servicios', action: 'manage' },

  { code: 'billing.view', moduleCode: 'finance', name: 'Consultar facturación', action: 'view', registration: true },
  { code: 'billing.issued.view', moduleCode: 'finance', name: 'Ver emitidos', action: 'view', registration: true },
  { code: 'billing.issued.records.view', moduleCode: 'finance', name: 'Consultar comprobantes emitidos', action: 'view', registration: true },
  { code: 'billing.issued.edit', moduleCode: 'finance', name: 'Editar comprobantes emitidos', action: 'edit', registration: true },
  { code: 'billing.issued.delete', moduleCode: 'finance', name: 'Eliminar comprobantes emitidos', action: 'delete', registration: true },
  { code: 'billing.received.view', moduleCode: 'finance', name: 'Ver recibidos', action: 'view', registration: true },
  { code: 'billing.received.records.view', moduleCode: 'finance', name: 'Consultar comprobantes recibidos', action: 'view', registration: true },
  { code: 'billing.received.edit', moduleCode: 'finance', name: 'Editar comprobantes recibidos', action: 'edit', registration: true },
  { code: 'billing.received.delete', moduleCode: 'finance', name: 'Eliminar comprobantes recibidos', action: 'delete', registration: true },
  { code: 'billing.manage', moduleCode: 'finance', name: 'Administrar facturación', action: 'manage' },
  { code: 'billing.environment.manage', moduleCode: 'finance', name: 'Cambiar el entorno de facturación', action: 'manage' },

  { code: 'collections.view', moduleCode: 'finance', name: 'Consultar cobranza', action: 'view', registration: true },
  { code: 'collections.manage', moduleCode: 'finance', name: 'Editar registros de cobranza', action: 'edit', registration: true },
  { code: 'collections.delete', moduleCode: 'finance', name: 'Eliminar registros de cobranza', action: 'delete', registration: true },

  { code: 'notifications.view', moduleCode: 'control', name: 'Consultar centro de actividad', action: 'view', registration: true },
  { code: 'notifications.manage', moduleCode: 'control', name: 'Administrar centro de actividad', action: 'manage' },
  { code: 'integrations.view', moduleCode: 'control', name: 'Consultar integraciones', action: 'view', registration: true },
  { code: 'integrations.manage', moduleCode: 'control', name: 'Editar integraciones', action: 'edit', registration: true },
  { code: 'integrations.delete', moduleCode: 'control', name: 'Eliminar integraciones', action: 'delete', registration: true },

  { code: 'companies.view', moduleCode: 'administration', name: 'Consultar empresas', action: 'view', registration: true },
  { code: 'companies.manage', moduleCode: 'administration', name: 'Editar empresas', action: 'edit', registration: true },
  { code: 'companies.delete', moduleCode: 'administration', name: 'Eliminar empresas', action: 'delete', registration: true },
  { code: 'users.view', moduleCode: 'administration', name: 'Consultar usuarios web', action: 'view', registration: true },
  { code: 'users.manage', moduleCode: 'administration', name: 'Editar usuarios web', action: 'edit', registration: true },
  { code: 'users.delete', moduleCode: 'administration', name: 'Eliminar usuarios web', action: 'delete', registration: true },
  { code: 'users.mobile.view', moduleCode: 'administration', name: 'Consultar usuarios móviles', action: 'view', registration: true },
  { code: 'users.mobile.manage', moduleCode: 'administration', name: 'Editar usuarios móviles', action: 'edit', registration: true },
  { code: 'users.mobile.delete', moduleCode: 'administration', name: 'Eliminar usuarios móviles', action: 'delete', registration: true },
  { code: 'audit.view', moduleCode: 'administration', name: 'Consultar auditoría', action: 'view', registration: true },

  { code: 'mobile.access', moduleCode: 'administration', name: 'Permitir acceso a SIGO', action: 'view' },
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
  { code: 'settings.view', moduleCode: 'administration', name: 'Consultar configuración', action: 'view' },
  { code: 'settings.manage', moduleCode: 'administration', name: 'Modificar configuración', action: 'manage' },
];

export const REGISTRATION_GROUPS: readonly RegistrationGroup[] = [
  {
    code: 'home',
    name: 'Inicio y dashboard',
    sections: [{ code: 'home', name: '', permissions: ['home.view', 'dashboard.view'] }],
  },
  {
    code: 'customers',
    name: 'Clientes',
    sections: [{ code: 'customers', name: '', permissions: ['customers.view', 'customers.manage', 'customers.delete'] }],
  },
  {
    code: 'services',
    name: 'Catálogo de servicios',
    sections: [
      { code: 'catalog', name: 'Acceso al módulo', permissions: ['services.view'] },
      { code: 'services', name: 'Servicios', permissions: ['services.records.view', 'services.manage', 'services.delete'] },
      { code: 'contracts', name: 'Contratos', permissions: ['contracts.view', 'contracts.manage', 'contracts.delete'] },
      { code: 'flows', name: 'Flujos', permissions: ['flow_templates.view', 'flow_templates.manage', 'flow_templates.delete'] },
      { code: 'followups', name: 'Seguimientos', permissions: ['contract_followups.view', 'contract_followups.edit', 'contract_followups.delete'] },
    ],
  },
  {
    code: 'personnel',
    name: 'Personal',
    sections: [{ code: 'personnel', name: '', permissions: ['staff.view', 'employees.manage', 'employees.delete'] }],
  },
  {
    code: 'work_orders',
    name: 'Tareas y órdenes de trabajo',
    sections: [
      { code: 'views', name: 'Acceso y vistas', permissions: ['work_orders.summary.view', 'work_orders.tasks.view'] },
      { code: 'tasks', name: 'Tareas', permissions: ['work_orders.view', 'work_orders.manage', 'work_orders.delete'] },
      {
        code: 'followup',
        name: 'Seguimiento de tareas',
        permissions: [
          'work_orders.followup.view',
          'work_orders.followup.records.view',
          'work_orders.followup.manage',
          'work_orders.followup.delete',
        ],
      },
    ],
  },
  {
    code: 'warehouse',
    name: 'Almacén e inventario',
    sections: [
      { code: 'views', name: 'Acceso y vistas', permissions: ['warehouse.summary.view', 'warehouse.products.view', 'warehouse.movements.view'] },
      { code: 'products', name: 'Productos', permissions: ['warehouse.products.records.view', 'warehouse.products.manage', 'warehouse.products.delete'] },
      { code: 'movements', name: 'Movimientos', permissions: ['warehouse.movements.records.view', 'warehouse.movements.manage', 'warehouse.movements.delete'] },
    ],
  },
  {
    code: 'suppliers',
    name: 'Proveedores',
    sections: [{ code: 'suppliers', name: '', permissions: ['suppliers.view', 'suppliers.manage', 'suppliers.delete'] }],
  },
  {
    code: 'billing',
    name: 'Facturación',
    sections: [
      { code: 'access', name: 'Acceso al módulo', permissions: ['billing.view'] },
      { code: 'issued', name: 'Emitidos', permissions: ['billing.issued.view', 'billing.issued.records.view', 'billing.issued.edit', 'billing.issued.delete'] },
      { code: 'received', name: 'Recibidos', permissions: ['billing.received.view', 'billing.received.records.view', 'billing.received.edit', 'billing.received.delete'] },
    ],
  },
  {
    code: 'collections',
    name: 'Cobranza',
    sections: [{ code: 'collections', name: '', permissions: ['collections.view', 'collections.manage', 'collections.delete'] }],
  },
  {
    code: 'network',
    name: 'Infraestructura de red',
    sections: [
      { code: 'access', name: 'Acceso al módulo', permissions: ['network_nodes.view'] },
      { code: 'summary', name: 'Resumen', permissions: ['network.summary.view'] },
      { code: 'nodes', name: 'Nodos', permissions: ['network_nodes.records.view', 'network_nodes.manage', 'network_nodes.delete'] },
    ],
  },
  {
    code: 'activity',
    name: 'Centro de actividad',
    sections: [{ code: 'activity', name: '', permissions: ['notifications.view'] }],
  },
  {
    code: 'integrations',
    name: 'Integraciones',
    sections: [{ code: 'integrations', name: '', permissions: ['integrations.view', 'integrations.manage', 'integrations.delete'] }],
  },
  {
    code: 'administration',
    name: 'Administración del sistema',
    sections: [
      { code: 'companies', name: 'Empresas', permissions: ['companies.view', 'companies.manage', 'companies.delete'] },
      { code: 'users', name: 'Usuarios y permisos — Plataforma web', permissions: ['users.view', 'users.manage', 'users.delete'] },
      { code: 'mobile', name: 'Usuarios y permisos — App móvil SIGO', permissions: ['users.mobile.view', 'users.mobile.manage', 'users.mobile.delete'] },
    ],
  },
  {
    code: 'audit',
    name: 'Auditoría',
    sections: [{ code: 'audit', name: '', permissions: ['audit.view'] }],
  },
];

export const REGISTRATION_PERMISSION_CODES: readonly string[] = REGISTRATION_GROUPS.flatMap((group) =>
  group.sections.flatMap((section) => [...section.permissions]),
);

const ADMINISTRATOR_EXCLUSIONS = new Set([
  'companies.manage',
  'companies.delete',
  'billing.environment.manage',
  'access.manage',
  'settings.view',
  'settings.manage',
  'users.mobile.view',
  'users.mobile.manage',
  'users.mobile.delete',
  'mobile.access',
  'employees.compensation.view',
  'employees.compensation.manage',
  'employees.sensitive.view',
  'employees.sensitive.manage',
  'suppliers.banking.view',
  'suppliers.banking.manage',
  'mobile.devices.reset',
]);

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

const ROLE_PERMISSION_CODES = ACCESS_PERMISSIONS.map((permission) => permission.code).filter(
  (code) => !MOBILE_APP_PERMISSIONS.has(code),
);

export const ROLE_DEFINITIONS = [
  {
    code: GENERAL_ADMINISTRATOR_ROLE,
    name: 'Administrador general',
    description: 'Alcance corporativo reservado. No se asigna por defecto a un administrador de empresa.',
    permissions: ROLE_PERMISSION_CODES,
  },
  {
    code: ADMINISTRATOR_ROLE,
    name: 'Administrador',
    description: 'Administra usuarios de las empresas asignadas y no modifica la configuración global.',
    permissions: ROLE_PERMISSION_CODES.filter((code) => !ADMINISTRATOR_EXCLUSIONS.has(code)),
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

export function isRegistrationPermission(code: string): boolean {
  return REGISTRATION_PERMISSION_CODES.includes(code);
}

export function registrationTemplate(roleCode: string, stored: readonly string[] = []): string[] {
  const definition = ROLE_DEFINITIONS.find((role) => role.code === roleCode);
  const source = definition ? definition.permissions : stored;
  return source.filter((code) => isRegistrationPermission(code));
}

/** Agrupación de presentación del catálogo de permisos. */
export const PERMISSION_GROUPS: readonly { code: string; name: string; match: (code: string) => boolean }[] =
  REGISTRATION_GROUPS.map((group) => ({
    code: group.code,
    name: group.name,
    match: (code: string) => group.sections.some((section) => section.permissions.includes(code)),
  }));

const SPECIAL_DEPENDENCIES: Readonly<Record<string, readonly string[]>> = {
  'customers.manage': ['customers.view'],
  'customers.delete': ['customers.view'],
  'customers.equipment.view': ['customers.view'],
  'services.records.view': ['services.view'],
  'services.manage': ['services.records.view'],
  'services.delete': ['services.records.view'],
  'contracts.manage': ['contracts.view'],
  'contracts.delete': ['contracts.view'],
  'flow_templates.manage': ['flow_templates.view'],
  'flow_templates.delete': ['flow_templates.view'],
  'contract_followups.view': ['flow_templates.view'],
  'contract_followups.edit': ['contract_followups.view', 'flow_templates.view'],
  'contract_followups.delete': ['contract_followups.view', 'flow_templates.view'],
  'employees.manage': ['staff.view'],
  'employees.delete': ['staff.view'],
  'employees.sensitive.view': ['staff.view'],
  'employees.sensitive.manage': ['employees.sensitive.view'],
  'employees.compensation.view': ['staff.view'],
  'employees.compensation.manage': ['employees.compensation.view'],
  'work_orders.manage': ['work_orders.view'],
  'work_orders.delete': ['work_orders.view'],
  'work_orders.followup.manage': ['work_orders.followup.records.view'],
  'work_orders.followup.delete': ['work_orders.followup.records.view'],
  'warehouse.products.manage': ['warehouse.products.records.view'],
  'warehouse.products.delete': ['warehouse.products.records.view'],
  'warehouse.movements.manage': ['warehouse.movements.records.view'],
  'warehouse.movements.delete': ['warehouse.movements.records.view'],
  'warehouse.manage': ['warehouse.view'],
  'network.summary.view': ['network_nodes.view'],
  'network_nodes.records.view': ['network_nodes.view'],
  'network_nodes.manage': ['network_nodes.records.view'],
  'network_nodes.delete': ['network_nodes.records.view'],
  'suppliers.manage': ['suppliers.view'],
  'suppliers.delete': ['suppliers.view'],
  'suppliers.banking.view': ['suppliers.view'],
  'suppliers.banking.manage': ['suppliers.banking.view'],
  'billing.issued.view': ['billing.view'],
  'billing.issued.edit': ['billing.issued.records.view'],
  'billing.issued.delete': ['billing.issued.records.view'],
  'billing.received.view': ['billing.view'],
  'billing.received.edit': ['billing.received.records.view'],
  'billing.received.delete': ['billing.received.records.view'],
  'billing.manage': ['billing.view'],
  'billing.environment.manage': ['billing.view'],
  'collections.manage': ['collections.view'],
  'collections.delete': ['collections.view'],
  'integrations.manage': ['integrations.view'],
  'integrations.delete': ['integrations.view'],
  'companies.manage': ['companies.view'],
  'companies.delete': ['companies.view'],
  'users.manage': ['users.view'],
  'users.delete': ['users.view'],
  'users.mobile.manage': ['users.mobile.view'],
  'users.mobile.delete': ['users.mobile.view'],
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

/** Conserva el acceso de claves anteriores sin ampliar eliminación. */
export const PERMISSION_ALIASES: Readonly<Record<string, readonly string[]>> = {
  'services.records.view': ['services.view'],
  'warehouse.summary.view': ['warehouse.view'],
  'warehouse.products.view': ['warehouse.view'],
  'warehouse.movements.view': ['warehouse.view'],
  'warehouse.products.records.view': ['warehouse.view'],
  'warehouse.movements.records.view': ['warehouse.view'],
  'warehouse.products.manage': ['warehouse.manage'],
  'warehouse.movements.manage': ['warehouse.manage'],
  'billing.issued.view': ['billing.view'],
  'billing.issued.records.view': ['billing.view'],
  'billing.received.view': ['billing.view'],
  'billing.received.records.view': ['billing.view'],
  'billing.issued.edit': ['billing.manage'],
  'billing.received.edit': ['billing.manage'],
  'work_orders.summary.view': ['work_orders.view'],
  'work_orders.tasks.view': ['work_orders.view'],
  'work_orders.followup.view': ['work_orders.view'],
  'work_orders.followup.records.view': ['work_orders.view'],
  'work_orders.followup.manage': ['work_orders.manage'],
  'network.summary.view': ['network_nodes.view'],
  'network_nodes.records.view': ['network_nodes.view'],
  'contract_followups.view': ['contracts.view'],
  'contract_followups.edit': ['contracts.manage'],
  'users.mobile.manage': ['users.mobile.view'],
};

export const MANDATORY_REGISTRATION_PERMISSIONS: readonly string[] = [];

export function permissionDependencies(code: string): readonly string[] {
  const special = SPECIAL_DEPENDENCIES[code];
  if (special) return special;
  if (MOBILE_APP_PERMISSIONS.has(code) && code !== 'mobile.access') return ['mobile.access'];
  if (code.endsWith('.manage') || code.endsWith('.edit') || code.endsWith('.delete')) {
    const view = `${code.replace(/\.(manage|edit|delete)$/, '')}.view`;
    if (isKnownPermission(view)) return [view];
  }
  return [];
}

export function permissionSatisfied(granted: readonly string[], required: string): boolean {
  if (granted.includes(required)) return true;
  return (PERMISSION_ALIASES[required] ?? []).some((alias) => granted.includes(alias));
}

const DELETE_DELEGATION_SOURCES: Readonly<Record<string, readonly string[]>> = {
  'customers.delete': ['customers.manage'],
  'services.delete': ['services.manage'],
  'contracts.delete': ['contracts.manage'],
  'flow_templates.delete': ['flow_templates.manage'],
  'contract_followups.delete': ['contracts.manage', 'contract_followups.edit'],
  'employees.delete': ['employees.manage'],
  'work_orders.delete': ['work_orders.manage'],
  'work_orders.followup.delete': ['work_orders.manage', 'work_orders.followup.manage'],
  'warehouse.products.delete': ['warehouse.manage', 'warehouse.products.manage'],
  'warehouse.movements.delete': ['warehouse.manage', 'warehouse.movements.manage'],
  'network_nodes.delete': ['network_nodes.manage'],
  'suppliers.delete': ['suppliers.manage'],
  'billing.issued.delete': ['billing.manage', 'billing.issued.edit'],
  'billing.received.delete': ['billing.manage', 'billing.received.edit'],
  'collections.delete': ['collections.manage'],
  'integrations.delete': ['integrations.manage'],
  'companies.delete': ['companies.manage'],
  'users.delete': ['users.manage'],
  'users.mobile.delete': ['users.manage', 'users.mobile.manage'],
};

/** Permite delegar eliminación a partir de la escritura previa, sin concederla al actor. */
export function permissionDelegable(granted: readonly string[], required: string): boolean {
  if (permissionSatisfied(granted, required)) return true;
  return (DELETE_DELEGATION_SOURCES[required] ?? []).some((source) => permissionSatisfied(granted, source) || granted.includes(source));
}

export const SUPERSEDED_REGISTRATION_KEYS: readonly string[] = [
  'warehouse.view',
  'warehouse.manage',
  'billing.manage',
];

export function expandLegacyPermissions(codes: readonly string[]): string[] {
  const granted = new Set(codes);
  for (const [required, aliases] of Object.entries(PERMISSION_ALIASES)) {
    if (aliases.some((alias) => granted.has(alias))) granted.add(required);
  }
  return [...granted];
}

export function permissionLabel(code: string, storedName?: string | null): string {
  const catalog = ACCESS_PERMISSIONS.find((permission) => permission.code === code);
  const stored = storedName?.trim();
  if (catalog?.registration) return catalog.name;
  if (stored && stored !== code && !/^[a-z0-9_]+(\.[a-z0-9_]+)+$/.test(stored)) return stored;
  if (catalog) return catalog.name;
  return 'Permiso adicional del sistema';
}
