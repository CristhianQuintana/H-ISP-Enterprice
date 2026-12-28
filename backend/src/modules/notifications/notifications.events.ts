export interface NotificationEventRule {
  action: string;
  eventType: string;
  category: string;
  title: string;
  sourceModule: string;
  permission: string;
  entityType: string;
  priority?: 'normal' | 'high' | 'urgent';
  tag: string;
}

export const NOTIFICATION_EVENT_RULES: readonly NotificationEventRule[] = [
  { action: 'collections.payment_registered', eventType: 'payment.registered', category: 'payment', title: 'Pago registrado', sourceModule: 'billing', permission: 'collections.view', entityType: 'payment', tag: 'PAGO' },
  { action: 'billing.document_issued', eventType: 'billing.issued', category: 'billing', title: 'Comprobante emitido', sourceModule: 'billing', permission: 'billing.view', entityType: 'billing_document', tag: 'FACTURA' },
  { action: 'tasks.registered', eventType: 'task.assigned', category: 'work_order', title: 'Orden de trabajo registrada', sourceModule: 'operations', permission: 'work_orders.view', entityType: 'work_task', tag: 'ORDEN' },
  { action: 'tasks.created', eventType: 'task.assigned', category: 'work_order', title: 'Tarea asignada', sourceModule: 'operations', permission: 'work_orders.view', entityType: 'work_task', tag: 'ORDEN' },
  { action: 'tasks.status_changed', eventType: 'task.status', category: 'work_order', title: 'Orden de trabajo actualizada', sourceModule: 'operations', permission: 'work_orders.view', entityType: 'work_task', tag: 'ESTADO' },
  { action: 'work_orders.created', eventType: 'work_order.created', category: 'work_order', title: 'Orden de trabajo creada', sourceModule: 'operations', permission: 'work_orders.view', entityType: 'work_order', tag: 'ORDEN' },
  { action: 'customers.created', eventType: 'customer.created', category: 'customer', title: 'Nuevo cliente registrado', sourceModule: 'customers', permission: 'customers.view', entityType: 'customer', tag: 'NUEVO' },
  { action: 'suppliers.created', eventType: 'supplier.created', category: 'supplier', title: 'Proveedor registrado', sourceModule: 'suppliers', permission: 'suppliers.view', entityType: 'supplier', tag: 'PROVEEDOR' },
  { action: 'suppliers.updated', eventType: 'supplier.updated', category: 'supplier', title: 'Proveedor actualizado', sourceModule: 'suppliers', permission: 'suppliers.view', entityType: 'supplier', tag: 'ACTUALIZADO' },
  { action: 'contracts.created', eventType: 'contract.created', category: 'contract', title: 'Nuevo contrato generado', sourceModule: 'contracts', permission: 'contracts.view', entityType: 'contract', tag: 'CONTRATO' },
  { action: 'contracts.follow_up.approval_requested', eventType: 'contract.approval', category: 'contract', title: 'Contrato pendiente de aprobación', sourceModule: 'contracts', permission: 'contracts.view', entityType: 'contract', priority: 'high', tag: 'PENDIENTE' },
  { action: 'warehouse.movement_confirmed', eventType: 'warehouse.movement', category: 'warehouse', title: 'Movimiento de almacén confirmado', sourceModule: 'warehouse', permission: 'warehouse.view', entityType: 'inventory_movement', tag: 'ALMACÉN' },
  { action: 'warehouse.product_created', eventType: 'warehouse.product', category: 'warehouse', title: 'Producto registrado', sourceModule: 'warehouse', permission: 'warehouse.view', entityType: 'product', tag: 'INVENTARIO' },
  { action: 'network_nodes.created', eventType: 'node.created', category: 'support', title: 'Nodo registrado', sourceModule: 'network', permission: 'network_nodes.view', entityType: 'network_node', tag: 'NODO' },
  { action: 'network_nodes.status_changed', eventType: 'node.status', category: 'support', title: 'Cambio de estado de nodo', sourceModule: 'network', permission: 'network_nodes.view', entityType: 'network_node', priority: 'high', tag: 'INCIDENCIA' },
  { action: 'auth.login.failed', eventType: 'security.login_failed', category: 'security', title: 'Intento de acceso rechazado', sourceModule: 'security', permission: 'audit.view', entityType: 'user', priority: 'high', tag: 'SEGURIDAD' },
  { action: 'ACTIVITY_CREATED', eventType: 'activity.created', category: 'system', title: 'Actividad programada', sourceModule: 'activity', permission: 'notifications.view', entityType: 'activity', tag: 'ACTIVIDAD' },
];

export function ruleForAction(action: string) {
  return NOTIFICATION_EVENT_RULES.find((item) => item.action === action);
}

export const NOTIFICATION_ACTIONS = NOTIFICATION_EVENT_RULES.map((item) => item.action);

export const RELATED_ROUTES: Record<string, { path: string; permission: string }> = {
  customer: { path: '/clientes', permission: 'customers.view' },
  supplier: { path: '/proveedores', permission: 'suppliers.view' },
  payment: { path: '/modulos/cobranza', permission: 'collections.view' },
  billing_document: { path: '/modulos/facturacion', permission: 'billing.view' },
  work_task: { path: '/modulos/ordenes/tareas', permission: 'work_orders.view' },
  work_order: { path: '/modulos/ordenes', permission: 'work_orders.view' },
  contract: { path: '/modulos/contratos', permission: 'contracts.view' },
  product: { path: '/almacen', permission: 'warehouse.view' },
  inventory_movement: { path: '/almacen', permission: 'warehouse.view' },
  network_node: { path: '/infraestructura/nodos', permission: 'network_nodes.view' },
  activity: { path: '/actividad', permission: 'notifications.view' },
};
