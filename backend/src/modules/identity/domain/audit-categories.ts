export const AUDIT_CATEGORIES = [
  { code: 'access', name: 'Accesos y autenticación', description: 'Inicios de sesión, cierres, vencimientos y verificación de identidad.' },
  { code: 'users', name: 'Administración de usuarios', description: 'Altas, cambios, desactivaciones, roles e invitaciones.' },
  { code: 'companies', name: 'Gestión de empresas', description: 'Registro, modificación y cambio de estado de empresas.' },
  { code: 'web', name: 'Actividad de la plataforma web', description: 'Configuración y acciones administrativas de la plataforma web.' },
  { code: 'mobile', name: 'Actividad de la aplicación móvil', description: 'Se registrará cuando exista operación de la aplicación móvil.' },
  { code: 'warehouse', name: 'Movimientos y operaciones', description: 'Se registrará cuando el almacén emita eventos auditables.' },
  { code: 'modules', name: 'Actividad de módulos empresariales', description: 'Se registrará cuando los módulos comerciales emitan eventos.' },
] as const;

export type AuditCategoryCode = (typeof AUDIT_CATEGORIES)[number]['code'];

export function auditCategory(action: string): AuditCategoryCode {
  if (action.startsWith('auth.')) return 'access';
  if (action.startsWith('user.')) return 'users';
  if (action.startsWith('company.')) return 'companies';
  if (action.startsWith('mobile.')) return 'mobile';
  if (action.startsWith('warehouse.')) return 'warehouse';
  if (action.startsWith('settings.') || action.startsWith('integrations.') || action.startsWith('access.') || action.startsWith('audit.')) return 'web';
  if (/^(customers|services|contracts|flow_templates|suppliers|company_service_records|billing|collections|staff|work_orders|employee)\./.test(action)) {
    return 'modules';
  }
  return 'web';
}

const CATEGORY_PREFIXES: Record<Exclude<AuditCategoryCode, 'web'>, readonly string[]> = {
  access: ['auth.'],
  users: ['user.'],
  companies: ['company.'],
  mobile: ['mobile.'],
  warehouse: ['warehouse.'],
  modules: ['customers.', 'services.', 'contracts.', 'flow_templates.', 'suppliers.', 'company_service_records.', 'billing.', 'collections.', 'staff.', 'work_orders.', 'employee.'],
};

export function categoryPrefixes(code: string): { include: readonly string[]; exclude: readonly string[] } | null {
  if (code === 'web') {
    return { include: [], exclude: Object.values(CATEGORY_PREFIXES).flat() };
  }
  const include = CATEGORY_PREFIXES[code as Exclude<AuditCategoryCode, 'web'>];
  return include ? { include, exclude: [] } : null;
}
