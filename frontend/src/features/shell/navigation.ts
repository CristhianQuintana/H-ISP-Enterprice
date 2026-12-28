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
  { group: 'Gestión comercial', label: 'Clientes', to: '/clientes', permission: 'customers.view', icon: 'customers', ready: true, description: 'Registra y consulta clientes domésticos y corporativos, con sus servicios.' },
  { group: 'Gestión comercial', label: 'Catálogo de servicios', to: '/modulos/servicios', permission: 'services.view', icon: 'services', ready: true, description: 'Catálogo interno de servicios y planes que las empresas ofrecen a sus clientes.' },
  { group: 'Gestión comercial', label: 'Contratos', to: '/modulos/contratos', permission: 'contracts.view', icon: 'contracts', ready: true, description: 'Registro contractual, seguimiento de procesos y configuración de flujos.' },
  { group: 'Gestión de personal y operaciones', label: 'Personal', to: '/personal', permission: 'staff.view', icon: 'staff', ready: true, description: 'Consulta y administra el directorio de personal.' },
  {
    group: 'Gestión de personal y operaciones',
    label: 'Tareas y órdenes de trabajo',
    to: '/modulos/ordenes',
    icon: 'workOrders',
    ready: true,
    description: 'Órdenes, tareas y seguimiento técnico.',
    children: [
      { label: 'Resumen', to: '/modulos/ordenes', permission: 'work_orders.view', description: 'Dashboard de operación técnica.' },
      { label: 'Tareas', to: '/modulos/ordenes/tareas', permission: 'work_orders.view', description: 'Listado, ficha de resumen y registro de tareas.' },
      { label: 'Seguimiento técnico', to: '/modulos/ordenes/seguimiento', permission: 'work_orders.view', description: 'Ubicación, actividad e historial del equipo técnico.' },
    ],
  },
  {
    group: 'Gestión logística',
    label: 'Almacén e inventario',
    to: '/almacen',
    icon: 'warehouse',
    ready: true,
    description: 'Catálogo, almacenes, movimientos y existencias calculadas.',
    children: [
      { label: 'Resumen', to: '/almacen', permission: 'warehouse.view', description: 'Indicadores de inventario, incluso cuando aún no hay registros.' },
      { label: 'Productos', to: '/almacen/productos', permission: 'warehouse.view', description: 'Catálogo de productos.' },
      { label: 'Movimientos', to: '/almacen/movimientos', permission: 'warehouse.view', description: 'Entradas, salidas, devoluciones y trazabilidad del inventario.' },
    ],
  },
  { group: 'Gestión administrativa y financiera', label: 'Proveedores', to: '/proveedores', permission: 'suppliers.view', icon: 'suppliers', ready: true, description: 'Ficha de proveedores y datos asociados.' },
  { group: 'Gestión administrativa y financiera', label: 'Facturación', to: '/modulos/facturacion', permission: 'billing.view', icon: 'billing', ready: true, description: 'Administra comprobantes emitidos y recibidos.' },
  { group: 'Gestión administrativa y financiera', label: 'Cobranza', to: '/modulos/cobranza', permission: 'collections.view', icon: 'collections', ready: true, description: 'Saldos y cobranzas.' },
  {
    group: 'Operación de red',
    label: 'Infraestructura de red',
    to: '/infraestructura',
    icon: 'network',
    ready: true,
    description: 'Monitoreo geográfico y administración de nodos de red.',
    children: [
      { label: 'Resumen', to: '/infraestructura', permission: 'network_nodes.view', description: 'Mapa y consulta rápida de nodos.' },
      { label: 'Nodos', to: '/infraestructura/nodos', permission: 'network_nodes.view', description: 'Registro y administración de nodos.' },
    ],
  },
  { group: 'Consultas y control', label: 'Centro de actividad', to: '/actividad', permission: 'notifications.view', icon: 'notifications', ready: true, description: 'Calendario unificado de programaciones, vencimientos y recordatorios.' },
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
]

export function visibleNavigation(permissions: readonly string[]): NavItem[] {
  return NAV_ITEMS.flatMap((item) => {
    if (item.children) {
      const children = item.children.filter((child) => permissions.includes(child.permission))
      const first = children[0]
      return first ? [{ ...item, to: first.to, children }] : []
    }
    if (!item.permission) return []
    if (item.to === '/modulos/servicios') {
      return permissions.includes('services.view')
        || permissions.includes('services.manage')
        || permissions.includes('suppliers.view')
        || permissions.includes('company_service_records.view')
        || permissions.includes('company_service_records.manage')
        ? [item]
        : []
    }
    return permissions.includes(item.permission) ? [item] : []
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
  'Operación de red': 'Operación de red',
  'Consultas y control': 'Consultas',
  'Administración del sistema': 'Administración',
}

export function categoryLabel(group: string): string {
  return (CATEGORY_LABEL[group] ?? group).toLocaleUpperCase('es')
}

export function navigationCards(permissions: readonly string[]): NavigationCard[] {
  return visibleNavigation(permissions).flatMap((item) => {
    if (item.to === '/inicio') {
      return []
    }
    if (item.children && item.children.length > 0) {
      return item.children.map((child) => ({
        key: child.to,
        group: item.group,
        label: child.label,
        to: child.to,
        description: child.description,
        icon: child.to === '/usuarios-moviles' ? 'mobile' : item.icon,
      }))
    }
    return [{ key: item.to, group: item.group, label: item.label, to: item.to, description: item.description, icon: item.icon }]
  })
}
