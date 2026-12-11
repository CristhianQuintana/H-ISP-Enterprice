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
  if (action.startsWith('settings.') || action.startsWith('access.')) return 'web';
  if (/^(customers|services|contracts|suppliers|billing|collections|staff|work_orders)\./.test(action)) {
    return 'modules';
  }
  return 'web';
}
