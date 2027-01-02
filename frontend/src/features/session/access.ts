const ALIASES: Record<string, readonly string[]> = {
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
}

export function hasAccess(permissions: readonly string[], required: string): boolean {
  if (permissions.includes(required))
  return true
  return (ALIASES[required] ?? []).some((alias) => permissions.includes(alias))
}

export function hasAnyAccess(permissions: readonly string[], required: readonly string[]): boolean {
  return required.some((code) => hasAccess(permissions, code))
}
