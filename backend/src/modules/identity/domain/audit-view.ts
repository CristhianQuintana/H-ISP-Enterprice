import type { Prisma } from '@prisma/client';

export type AuditSeverity = 'info' | 'warning' | 'critical';
export type AuditEventType = 'sign_in' | 'sign_out' | 'create' | 'update' | 'deactivate' | 'denied';

export const AUDIT_EVENT_TYPES: { code: AuditEventType; name: string }[] = [
  { code: 'sign_in', name: 'Inicio de sesión' },
  { code: 'sign_out', name: 'Cierre de sesión' },
  { code: 'create', name: 'Creación' },
  { code: 'update', name: 'Actualización' },
  { code: 'deactivate', name: 'Desactivación' },
  { code: 'denied', name: 'Acceso denegado' },
];

const SIGN_IN = ['auth.login.succeeded', 'auth.verification.sent', 'auth.verification.resent', 'auth.company.selected'];
const SIGN_OUT = ['auth.logout', 'auth.session.expired'];
const DENIED = ['auth.login.failed', 'auth.verification.failed'];
const CRITICAL = new Set(DENIED);
const WARNING = new Set([
  'user.role.revoked',
  'user.password.reset',
  'company.deleted',
  'mobile.device.reset',
  'warehouse.movement_voided',
  'warehouse.product_deactivated',
  'employee.deactivated',
  'customers.deactivated',
]);

const TITLES: Record<string, { title: string; description: string }> = {
  'auth.login.succeeded': { title: 'Inicio de sesión correcto', description: 'La cuenta inició sesión en la plataforma web.' },
  'auth.login.failed': { title: 'Intento de acceso denegado', description: 'Se rechazó un intento de autenticación.' },
  'auth.logout': { title: 'Cierre de sesión', description: 'La cuenta cerró su sesión.' },
  'auth.session.expired': { title: 'Sesión vencida', description: 'La sesión se cerró por inactividad o vencimiento.' },
  'auth.verification.sent': { title: 'Verificación de identidad', description: 'Se envió el código de verificación.' },
  'auth.verification.resent': { title: 'Reenvío de verificación', description: 'Se reenvió el código de verificación.' },
  'auth.verification.failed': { title: 'Verificación rechazada', description: 'El código de verificación no fue aceptado.' },
  'auth.company.selected': { title: 'Cambio de empresa activa', description: 'La sesión cambió la empresa de trabajo.' },
  'user.created': { title: 'Registro de usuario', description: 'Se creó una cuenta pendiente de activación.' },
  'user.access.updated': { title: 'Edición de usuario y accesos', description: 'Se modificaron los datos, el rol, las empresas o los permisos de una cuenta.' },
  'user.edit.failed': { title: 'Edición de usuario fallida', description: 'No se guardó la edición de la cuenta.' },
  'user.updated': { title: 'Actualización de usuario', description: 'Se modificaron datos o el estado de una cuenta.' },
  'user.company.assigned': { title: 'Asignación de empresa', description: 'Se asoció una cuenta a una empresa.' },
  'user.role.assigned': { title: 'Asignación de rol', description: 'Se asignó un rol a una cuenta.' },
  'user.role.revoked': { title: 'Retiro de rol', description: 'Se retiró una asignación de rol.' },
  'user.bulk': { title: 'Operación grupal de usuarios', description: 'Se aplicó una acción sobre varias cuentas.' },
  'user.password.reset': { title: 'Restablecimiento de contraseña', description: 'Se restableció la contraseña y se revocaron las sesiones.' },
  'user.invitation.issued': { title: 'Invitación de activación', description: 'Se emitió una invitación de un solo uso.' },
  'user.activated': { title: 'Activación de cuenta', description: 'La cuenta aceptó la invitación.' },
  'user.photo.updated': { title: 'Actualización de fotografía', description: 'La cuenta actualizó su fotografía de perfil.' },
  'company.created': { title: 'Registro de empresa', description: 'Se registró una empresa.' },
  'company.updated': { title: 'Actualización de empresa', description: 'Se modificaron datos de una empresa.' },
  'company.deleted': { title: 'Eliminación de empresa', description: 'Se eliminó una empresa sin registros relacionados.' },
  'company.area.created': { title: 'Registro de área', description: 'Se registró un área organizacional.' },
  'company.area.updated': { title: 'Actualización de área', description: 'Se modificó un área organizacional.' },
  'company.area.responsible_updated': { title: 'Cambio de responsable de área', description: 'Se cambió el responsable de un área organizacional.' },
  'company.area.company_assigned': { title: 'Vinculación de área a empresa', description: 'Se vinculó un área organizacional a una empresa.' },
  'company.area.company_removed': { title: 'Desvinculación de área de empresa', description: 'Se desvinculó un área organizacional de una empresa.' },
  'company.area.activated': { title: 'Activación de área', description: 'Se activó un área organizacional.' },
  'company.area.deactivated': { title: 'Desactivación de área', description: 'Se desactivó un área organizacional.' },
  'company.area.merged': { title: 'Unificación de áreas', description: 'Se unificaron áreas equivalentes conservando sus asignaciones.' },
  'company.lookup': { title: 'Consulta de RUC', description: 'Se consultó un RUC en el proveedor tributario.' },
  'settings.session_idle.updated': { title: 'Cambio de inactividad', description: 'Se actualizó el tiempo de inactividad de la sesión.' },
  'settings.session_policy.updated': { title: 'Cambio de política de sesiones', description: 'Se actualizó el control institucional de duración de sesiones.' },
  'settings.preferences.updated': { title: 'Cambio de preferencias regionales', description: 'Se actualizó la zona horaria o el idioma de la plataforma.' },
  'settings.notifications.updated': { title: 'Cambio de notificaciones internas', description: 'Se actualizó la preferencia personal de notificaciones internas.' },
  'integrations.whatsapp.created': { title: 'Conexión de WhatsApp registrada', description: 'Se registró una conexión de WhatsApp e inició la vinculación.' },
  'integrations.whatsapp.connected': { title: 'WhatsApp vinculado', description: 'Baileys confirmó la autenticación de una conexión de WhatsApp.' },
  'integrations.whatsapp.reconnected': { title: 'Reconexión de WhatsApp', description: 'Se solicitó recuperar una sesión de WhatsApp.' },
  'integrations.whatsapp.disconnected': { title: 'Desconexión de WhatsApp', description: 'Se cerró una sesión de WhatsApp.' },
  'integrations.whatsapp.cancelled': { title: 'Vinculación cancelada', description: 'Se canceló un proceso de vinculación de WhatsApp.' },
  'access.grant.created': { title: 'Permiso directo concedido', description: 'Se concedió un permiso directo.' },
  'access.grant.revoked': { title: 'Permiso directo retirado', description: 'Se retiró un permiso directo.' },
  'mobile.device.enrolled': { title: 'Dispositivo móvil enrolado', description: 'Se vinculó un dispositivo a una cuenta.' },
  'mobile.device.reset': { title: 'Restablecimiento de dispositivo', description: 'Se revocó el dispositivo vinculado.' },
  'mobile.access.created': { title: 'Acceso móvil registrado', description: 'Se autorizó un técnico para SIGO.' },
  'mobile.access.updated': { title: 'Acceso móvil actualizado', description: 'Se modificó la autorización o los permisos móviles.' },
  'audit.exported': { title: 'Exportación de auditoría', description: 'Se exportaron eventos de auditoría autorizados.' },
};

const SECRET = /password|token|secret|hash|csrf|pepper|credential|authorization|soluser|certificate/i;

export function eventTypeOf(action: string): AuditEventType | 'other' {
  if (DENIED.includes(action) || action.endsWith('.failed')) return 'denied';
  if (SIGN_OUT.includes(action)) return 'sign_out';
  if (SIGN_IN.includes(action)) return 'sign_in';
  if (action.endsWith('.created') || action.endsWith('_created') || action === 'user.invitation.issued' || action === 'user.activated' || action.endsWith('_added')) return 'create';
  if (action.endsWith('.deactivated') || action.endsWith('_deactivated') || action.endsWith('.deleted') || action.endsWith('.revoked') || action.endsWith('_voided') || action.endsWith('_removed') || action === 'mobile.device.reset') return 'deactivate';
  if (action.endsWith('.updated') || action.endsWith('_updated') || action.endsWith('.assigned') || action === 'user.bulk' || action === 'user.password.reset' || action.endsWith('.lookup') || action.endsWith('.read')) return 'update';
  return 'other';
}

export function eventTypeFilter(kind: string): { actions: string[]; endsWith: string[] } | null {
  if (kind === 'sign_in') return { actions: SIGN_IN, endsWith: [] };
  if (kind === 'sign_out') return { actions: SIGN_OUT, endsWith: [] };
  if (kind === 'denied') return { actions: DENIED, endsWith: ['.failed'] };
  if (kind === 'create') return { actions: ['user.invitation.issued', 'user.activated'], endsWith: ['.created', '_created', '_added'] };
  if (kind === 'deactivate') return { actions: ['mobile.device.reset'], endsWith: ['.deactivated', '_deactivated', '.deleted', '.revoked', '_voided', '_removed'] };
  if (kind === 'update') return { actions: ['user.bulk', 'user.password.reset'], endsWith: ['.updated', '_updated', '.assigned', '.lookup', '.read'] };
  return null;
}

export function severityOf(action: string, values: Prisma.JsonValue | null): AuditSeverity {
  if (CRITICAL.has(action) || action.endsWith('.failed')) return 'critical';
  if (WARNING.has(action) || action.endsWith('.deactivated') || action.endsWith('_deactivated') || action.endsWith('.deleted')) return 'warning';
  if (action === 'user.updated' && isInactiveUpdate(values)) return 'warning';
  return 'info';
}

export function severityFilter(severity: string): 'critical' | 'warning' | 'info' | null {
  if (severity === 'critical' || severity === 'warning' || severity === 'info') return severity;
  return null;
}

export function criticalActions(): string[] {
  return [...CRITICAL];
}

export function warningActions(): string[] {
  return [...WARNING];
}

export function presentAction(action: string): { title: string; description: string; eventType: AuditEventType | 'other'; eventTypeName: string; moduleName: string } {
  const known = TITLES[action];
  const eventType = eventTypeOf(action);
  return {
    title: known?.title ?? action,
    description: known?.description ?? 'No disponible',
    eventType,
    eventTypeName: AUDIT_EVENT_TYPES.find((item) => item.code === eventType)?.name ?? 'Otro',
    moduleName: moduleName(action),
  };
}

export function entityLabel(entityType: string): string {
  const labels: Record<string, string> = {
    user: 'Usuario',
    user_session: 'Sesión de usuario',
    user_verification_code: 'Verificación de identidad',
    user_role_assignment: 'Asignación de rol',
    company: 'Empresa',
    company_area: 'Área organizacional',
    platform_setting: 'Configuración',
    whatsapp_session: 'Integración de WhatsApp',
    employee: 'Personal',
    warehouse: 'Almacén',
    customer: 'Cliente',
    supplier: 'Proveedor',
    customer_service: 'Servicio de cliente',
    mobile_access: 'Acceso móvil',
  };
  return labels[entityType] ?? entityType;
}

export function describeOrigin(action: string, userAgent: string | null): string | null {
  if (!userAgent) return action.startsWith('mobile.') ? 'Aplicación móvil' : null;
  const browser = /Edg\//.test(userAgent) ? 'Edge' : /Chrome\//.test(userAgent) ? 'Chrome' : /Firefox\//.test(userAgent) ? 'Firefox' : /Safari\//.test(userAgent) && !/Chrome\//.test(userAgent) ? 'Safari' : null;
  const os = /Windows/.test(userAgent) ? 'Windows' : /Android/.test(userAgent) ? 'Android' : /iPhone|iPad/.test(userAgent) ? 'iOS' : /Mac OS/.test(userAgent) ? 'macOS' : null;
  const channel = action.startsWith('mobile.') ? 'Aplicación móvil' : 'Plataforma web';
  if (browser && os) return `${channel} · ${browser} / ${os}`;
  if (browser) return `${channel} · ${browser}`;
  return userAgent.length > 90 ? `${userAgent.slice(0, 90)}…` : userAgent;
}

export function resultOf(action: string, values: Prisma.JsonValue | null): { code: 'success' | 'denied'; name: string } {
  if (severityOf(action, values) === 'critical') return { code: 'denied', name: 'Denegado' };
  const stored = readStoredResult(values);
  if (stored) return { code: 'success', name: stored };
  return { code: 'success', name: 'Correcto' };
}

export function auditChanges(oldValues: Prisma.JsonValue | null, newValues: Prisma.JsonValue | null): { field: string; before: string; after: string }[] {
  const previous = asObject(oldValues);
  const next = asObject(newValues);
  if (!previous && !next) return [];
  const keys = [...new Set([...Object.keys(previous ?? {}), ...Object.keys(next ?? {})])];
  return keys.flatMap((field) => {
    const before = secret(field) ? masked(previous, field) : formatJson(previous?.[field]);
    const after = secret(field) ? masked(next, field) : formatJson(next?.[field]);
    if (before === after) return [];
    return [{ field, before, after }];
  });
}

export function csvCell(value: string): string {
  const neutralized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${neutralized.replaceAll('"', '""')}"`;
}

export function actionsMatchingTitle(search: string): string[] {
  const needle = search.toLocaleLowerCase('es');
  return Object.entries(TITLES).filter(([, item]) => item.title.toLocaleLowerCase('es').includes(needle)).map(([action]) => action);
}

function moduleName(action: string): string {
  if (action.startsWith('auth.')) return 'Autenticación';
  if (action.startsWith('user.')) return 'Usuarios';
  if (action.startsWith('company.')) return 'Empresas';
  if (action.startsWith('settings.')) return 'Configuración';
  if (action.startsWith('integrations.')) return 'Integraciones';
  if (action.startsWith('access.')) return 'Permisos';
  if (action.startsWith('audit.')) return 'Auditoría';
  if (action.startsWith('employee.')) return 'Personal';
  if (action.startsWith('warehouse.')) return 'Almacén';
  if (action.startsWith('customers.')) return 'Clientes';
  if (action.startsWith('suppliers.')) return 'Proveedores';
  if (action.startsWith('company_service_records.')) return 'Registro de servicios';
  if (action.startsWith('services.')) return 'Servicios';
  if (action.startsWith('mobile.')) return 'Aplicación móvil';
  return 'No disponible';
}

function isInactiveUpdate(values: Prisma.JsonValue | null): boolean {
  return asObject(values)?.isActive === false;
}

function readStoredResult(values: Prisma.JsonValue | null): string | null {
  const record = asObject(values);
  const result = record?.result;
  if (typeof result !== 'string' || secret(result)) return null;
  return result.slice(0, 80);
}

function asObject(value: Prisma.JsonValue | null | undefined): Prisma.JsonObject | null {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value;
  return null;
}

function secret(value: string): boolean {
  return SECRET.test(value);
}

function masked(record: Prisma.JsonObject | null, field: string): string {
  return record && field in record ? 'No disponible' : 'No aplica';
}

function formatJson(value: Prisma.JsonValue | undefined): string {
  if (value === undefined) return 'No aplica';
  if (value === null) return 'No disponible';
  if (typeof value === 'string') return value.length > 180 ? `${value.slice(0, 180)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return 'No disponible';
}
