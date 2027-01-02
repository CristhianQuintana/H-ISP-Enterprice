import type { NavIconName } from './nav-icons.tsx'
import { hasAccess, hasAnyAccess } from '../session/access.ts'
import { getLocale, t } from '../../shared/i18n/i18n.tsx'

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
      { label: 'Resumen', to: '/modulos/ordenes', permission: 'work_orders.summary.view', description: 'Dashboard de operación técnica.' },
      { label: 'Tareas', to: '/modulos/ordenes/tareas', permission: 'work_orders.tasks.view', description: 'Listado, ficha de resumen y registro de tareas.' },
      { label: 'Seguimiento técnico', to: '/modulos/ordenes/seguimiento', permission: 'work_orders.followup.view', description: 'Ubicación, actividad e historial del equipo técnico.' },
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
      { label: 'Resumen', to: '/almacen', permission: 'warehouse.summary.view', description: 'Indicadores de inventario, incluso cuando aún no hay registros.' },
      { label: 'Productos', to: '/almacen/productos', permission: 'warehouse.products.view', description: 'Catálogo de productos.' },
      { label: 'Movimientos', to: '/almacen/movimientos', permission: 'warehouse.movements.view', description: 'Entradas, salidas, devoluciones y trazabilidad del inventario.' },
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
      { label: 'Resumen', to: '/infraestructura', permission: 'network.summary.view', description: 'Mapa y consulta rápida de nodos.' },
      { label: 'Nodos', to: '/infraestructura/nodos', permission: 'network_nodes.records.view', description: 'Registro y administración de nodos.' },
    ],
  },
  { group: 'Consultas y control', label: 'Centro de actividad', to: '/actividad', permission: 'notifications.view', icon: 'notifications', ready: true, description: 'Calendario unificado de programaciones, vencimientos y recordatorios.' },
  { group: 'Consultas y control', label: 'Integraciones', to: '/integraciones', permission: 'integrations.view', icon: 'integrations', ready: true, description: 'Gestiona las conexiones externas y los canales de comunicación de la organización desde un único espacio.' },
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
      { label: 'App móvil SIGO', to: '/usuarios-moviles', permission: 'users.mobile.view', description: 'Accesos diferenciados para la aplicación móvil SIGO.' },
    ],
  },
  { group: 'Administración del sistema', label: 'Auditoría', to: '/auditoria', permission: 'audit.view', icon: 'audit', ready: true, description: 'Consulta los registros de trazabilidad y seguridad.' },
]

function localizeItem(item: NavItem): NavItem {
  const labels: Record<string, { label: string; description: string; group: string }> = {
    '/inicio': { label: t('nav.home'), description: t('nav.desc.home'), group: t('nav.group.general') },
    '/dashboard': { label: t('nav.dashboard'), description: t('nav.desc.dashboard'), group: t('nav.group.general') },
    '/clientes': { label: t('nav.customers'), description: t('nav.desc.customers'), group: t('nav.group.commercial') },
    '/modulos/servicios': { label: t('nav.services'), description: t('nav.desc.services'), group: t('nav.group.commercial') },
    '/modulos/contratos': { label: t('nav.contracts'), description: t('nav.desc.contracts'), group: t('nav.group.commercial') },
    '/personal': { label: t('nav.staff'), description: t('nav.desc.staff'), group: t('nav.group.operations') },
    '/modulos/ordenes': { label: t('nav.workOrders'), description: t('nav.desc.workOrders'), group: t('nav.group.operations') },
    '/almacen': { label: t('nav.warehouse'), description: t('nav.desc.warehouse'), group: t('nav.group.logistics') },
    '/proveedores': { label: t('nav.suppliers'), description: t('nav.desc.suppliers'), group: t('nav.group.finance') },
    '/modulos/facturacion': { label: t('nav.billing'), description: t('nav.desc.billing'), group: t('nav.group.finance') },
    '/modulos/cobranza': { label: t('nav.collections'), description: t('nav.desc.collections'), group: t('nav.group.finance') },
    '/infraestructura': { label: t('nav.network'), description: t('nav.desc.network'), group: t('nav.group.network') },
    '/actividad': { label: t('nav.activity'), description: t('nav.desc.activity'), group: t('nav.group.control') },
    '/integraciones': { label: t('nav.integrations'), description: t('nav.desc.integrations'), group: t('nav.group.control') },
    '/empresas': { label: t('nav.companies'), description: t('nav.desc.companies'), group: t('nav.group.admin') },
    '/usuarios': { label: t('nav.users'), description: t('nav.desc.users'), group: t('nav.group.admin') },
    '/auditoria': { label: t('nav.audit'), description: t('nav.desc.audit'), group: t('nav.group.admin') },
  }
  const childLabels: Record<string, { label: string; description: string }> = {
    '/modulos/ordenes': { label: t('nav.workOrders.summary'), description: t('nav.desc.workOrders.summary') },
    '/modulos/ordenes/tareas': { label: t('nav.workOrders.tasks'), description: t('nav.desc.workOrders.tasks') },
    '/modulos/ordenes/seguimiento': { label: t('nav.workOrders.followup'), description: t('nav.desc.workOrders.followup') },
    '/almacen': { label: t('nav.warehouse.summary'), description: t('nav.desc.warehouse.summary') },
    '/almacen/productos': { label: t('nav.warehouse.products'), description: t('nav.desc.warehouse.products') },
    '/almacen/movimientos': { label: t('nav.warehouse.movements'), description: t('nav.desc.warehouse.movements') },
    '/infraestructura': { label: t('nav.network.summary'), description: t('nav.desc.network.summary') },
    '/infraestructura/nodos': { label: t('nav.network.nodes'), description: t('nav.desc.network.nodes') },
    '/usuarios': { label: t('nav.users.web'), description: t('nav.desc.users.web') },
    '/usuarios-moviles': { label: t('nav.users.mobile'), description: t('nav.desc.users.mobile') },
  }
  const localized = labels[item.to] ?? labels[item.children?.[0]?.to ?? '']
  return {
    ...item,
    group: localized?.group ?? item.group,
    label: localized?.label ?? item.label,
    description: localized?.description ?? item.description,
    children: item.children?.map((child) => ({
      ...child,
      label: childLabels[child.to]?.label ?? child.label,
      description: childLabels[child.to]?.description ?? child.description,
    })),
  }
}

export function visibleNavigation(permissions: readonly string[]): NavItem[] {
  return NAV_ITEMS.flatMap((item) => {
    if (item.children) {
      const children = item.children.filter((child) => hasAccess(permissions, child.permission))
      const first = children[0]
      return first ? [localizeItem({ ...item, to: first.to, children })] : []
    }
    if (!item.permission)
  return []
    if (item.to === '/modulos/servicios') {
      return hasAnyAccess(permissions, ['services.view', 'services.records.view', 'services.manage', 'suppliers.view', 'company_service_records.view', 'company_service_records.manage'])
        ? [localizeItem(item)]
        : []
    }
    if (item.to === '/integraciones') {
      return permissions.includes('integrations.view') || permissions.includes('integrations.manage') ? [localizeItem(item)] : []
    }
    return hasAccess(permissions, item.permission) ? [localizeItem(item)] : []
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

function homeCardLabel(to: string, fallback: string): string {
  if (to === '/modulos/ordenes')
  return t('nav.home.operations')
  if (to === '/almacen')
  return t('nav.home.inventory')
  if (to === '/infraestructura')
  return t('nav.home.network')
  return fallback
}

export function categoryLabel(group: string): string {
  const map: Record<string, string> = {
    [t('nav.group.general')]: t('nav.category.general'),
    [t('nav.group.commercial')]: t('nav.category.commercial'),
    [t('nav.group.operations')]: t('nav.category.operations'),
    [t('nav.group.logistics')]: t('nav.category.logistics'),
    [t('nav.group.finance')]: t('nav.category.finance'),
    [t('nav.group.network')]: t('nav.category.network'),
    [t('nav.group.control')]: t('nav.category.control'),
    [t('nav.group.admin')]: t('nav.category.admin'),
    General: t('nav.category.general'),
    'Gestión comercial': t('nav.category.commercial'),
    'Gestión de personal y operaciones': t('nav.category.operations'),
    'Gestión logística': t('nav.category.logistics'),
    'Gestión administrativa y financiera': t('nav.category.finance'),
    'Operación de red': t('nav.category.network'),
    'Consultas y control': t('nav.category.control'),
    'Administración del sistema': t('nav.category.admin'),
  }
  return map[group] ?? group.toLocaleUpperCase(getLocale() === 'en' ? 'en' : 'es')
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
        label: homeCardLabel(child.to, child.label),
        to: child.to,
        description: child.description,
        icon: child.to === '/usuarios-moviles' ? 'mobile' : item.icon,
      }))
    }
    return [{ key: item.to, group: item.group, label: item.label, to: item.to, description: item.description, icon: item.icon }]
  })
}
