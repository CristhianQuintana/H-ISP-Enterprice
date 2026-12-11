import type { NavIconName } from './nav-icons.tsx'

export interface NavChild {
  label: string
  to: string
  permission: string
  description: string
}

export interface NavItem {
  group: string
  label: string
  to: string
  permission?: string
  icon: NavIconName
  description: string
  ready?: boolean
  children?: readonly NavChild[]
}

export const NAV_ITEMS: readonly NavItem[] = [
  { group: 'General', label: 'Inicio', to: '/inicio', permission: 'home.view', icon: 'home', description: 'Centro de navegación de la plataforma.' },
  { group: 'General', label: 'Dashboard', to: '/dashboard', permission: 'dashboard.view', icon: 'dashboard', ready: true, description: 'Consulta los indicadores y resúmenes generales de la plataforma.' },
  { group: 'Gestión comercial', label: 'Clientes', to: '/clientes', permission: 'customers.view', icon: 'customers', description: 'Consulta de clientes cuando el módulo comercial esté habilitado.' },
  { group: 'Gestión comercial', label: 'Servicios y planes', to: '/modulos/servicios', permission: 'services.view', icon: 'services', description: 'Catálogo de servicios y planes.' },
  { group: 'Gestión comercial', label: 'Contratos', to: '/modulos/contratos', permission: 'contracts.view', icon: 'contracts', description: 'Contratos de servicio.' },
  { group: 'Gestión de personal y operaciones', label: 'Personal', to: '/personal', permission: 'staff.view', icon: 'staff', ready: true, description: 'Consulta y administra el directorio de personal.' },
  { group: 'Gestión de personal y operaciones', label: 'Tareas y órdenes de trabajo', to: '/modulos/ordenes', permission: 'work_orders.view', icon: 'workOrders', description: 'Órdenes e instalaciones.' },
  { group: 'Gestión logística', label: 'Almacén e inventario', to: '/modulos/almacen', permission: 'warehouse.view', icon: 'warehouse', description: 'Movimientos de almacén.' },
  { group: 'Gestión administrativa y financiera', label: 'Proveedores', to: '/modulos/proveedores', permission: 'suppliers.view', icon: 'suppliers', description: 'Proveedores de la empresa.' },
  { group: 'Gestión administrativa y financiera', label: 'Facturación', to: '/modulos/facturacion', permission: 'billing.view', icon: 'billing', description: 'Comprobantes emitidos.' },
  { group: 'Gestión administrativa y financiera', label: 'Cobranza', to: '/modulos/cobranza', permission: 'collections.view', icon: 'collections', description: 'Saldos y cobranzas.' },
  { group: 'Consultas y control', label: 'Reportes', to: '/modulos/reportes', permission: 'reports.view', icon: 'reports', description: 'Consultas e informes.' },
  { group: 'Consultas y control', label: 'Centro de actividad', to: '/actividad', permission: 'notifications.view', icon: 'notifications', ready: true, description: 'Consulta los avisos y eventos relevantes de la plataforma.' },
  { group: 'Administración del sistema', label: 'Empresas', to: '/empresas', permission: 'companies.view', icon: 'companies', ready: true, description: 'Administra las empresas registradas en la plataforma.' },
  {
    group: 'Administración del sistema',
    label: 'Usuarios y permisos',
    to: '/usuarios',
    icon: 'users',
    ready: true,
    description: 'Administra las cuentas, roles y permisos de acceso.',
    children: [
      { label: 'Plataforma web', to: '/usuarios', permission: 'users.view', description: 'Cuentas que acceden a Corporación ISONET en la web.' },
      { label: 'App móvil', to: '/usuarios-moviles', permission: 'users.mobile.view', description: 'Accesos diferenciados para H-ISP App.' },
    ],
  },
  { group: 'Administración del sistema', label: 'Auditoría', to: '/auditoria', permission: 'audit.view', icon: 'audit', ready: true, description: 'Consulta los registros de trazabilidad y seguridad.' },
  { group: 'Administración del sistema', label: 'Configuración', to: '/configuracion', permission: 'settings.view', icon: 'settings', ready: true, description: 'Administra los parámetros autorizados de la plataforma.' },
  { group: 'Administración del sistema', label: 'Estado de la plataforma', to: '/estado', permission: 'platform.health', icon: 'health', ready: true, description: 'Consulta la disponibilidad de los servicios de la plataforma.' },
]

export function visibleNavigation(permissions: readonly string[]): NavItem[] {
  return NAV_ITEMS.flatMap((item) => {
    if (item.children) {
      const children = item.children.filter((child) => permissions.includes(child.permission))
      const first = children[0]
      return first ? [{ ...item, to: first.to, children }] : []
    }
    return item.permission && permissions.includes(item.permission) ? [item] : []
  })
}

export interface NavigationCard {
  key: string
  group: string
  label: string
  to: string
  description: string
  icon: NavIconName
}

const CATEGORY_LABEL: Record<string, string> = {
  General: 'General',
  'Gestión comercial': 'Comercial',
  'Gestión de personal y operaciones': 'Operaciones',
  'Gestión logística': 'Logística',
  'Gestión administrativa y financiera': 'Finanzas',
  'Consultas y control': 'Consultas',
  'Administración del sistema': 'Administración',
}

export function categoryLabel(group: string): string {
  return (CATEGORY_LABEL[group] ?? group).toLocaleUpperCase('es')
}

export function navigationCards(permissions: readonly string[]): NavigationCard[] {
  return visibleNavigation(permissions).flatMap((item) => {
    if (!item.ready || item.to === '/inicio') {
      return []
    }
    if (item.children && item.children.length > 0) {
      const web = item.children.find((child) => child.to === '/usuarios' && permissions.includes(child.permission))
      const target = web ?? item.children.find((child) => permissions.includes(child.permission))
      return target
        ? [{ key: item.label, group: item.group, label: item.label, to: target.to, description: item.description, icon: item.icon }]
        : []
    }
    return [{ key: item.to, group: item.group, label: item.label, to: item.to, description: item.description, icon: item.icon }]
  })
}
