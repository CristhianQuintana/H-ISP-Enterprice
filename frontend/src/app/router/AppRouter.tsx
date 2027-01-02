import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import {
  ActivityCenterPage,
  AuditPage,
  CompaniesPage,
  DashboardPage,
  MobileAccessPage,
  PersonnelPage,
  SettingsPage,
  UsersPage,
} from '../../features/administration/AdministrationPages.tsx'
import { ProfilePage } from '../../features/account/ProfilePage.tsx'
import { ActivateAccountPage } from '../../features/auth/ActivateAccountPage.tsx'
import { LoginPage } from '../../features/auth/LoginPage.tsx'
import { HomePage } from '../../features/home/HomePage.tsx'
import { hasAnyAccess } from '../../features/session/access.ts'
import { CustomersPage } from '../../features/commercial/customers-page.tsx'
import { SuppliersPage } from '../../features/commercial/suppliers-page.tsx'
import { BillingPage } from '../../features/finance/billing-page.tsx'
import { CollectionsPage } from '../../features/finance/collections-page.tsx'
import { ContractsPage } from '../../features/operations/contracts-page.tsx'
import { ContractFollowUpPage } from '../../features/contracts/contract-follow-up-page.tsx'
import { ProcessExpedientePage } from '../../features/contracts/process-expediente-page.tsx'
import { PendingModulePage } from '../../features/operations/OperationsPages.tsx'
import { ServicesPlansPage } from '../../features/operations/services-plans-page.tsx'
import { OperationsDashboardPage } from '../../features/operations/operations-dashboard-page.tsx'
import { TaskRegisterPage } from '../../features/operations/task-register-page.tsx'
import { TasksPage } from '../../features/operations/tasks-page.tsx'
import { TechnicalFollowUpPage } from '../../features/operations/technical-follow-up-page.tsx'
import { WarehousePage } from '../../features/warehouse/warehouse-page.tsx'
import { NetworkMonitorPage } from '../../features/infrastructure/network-monitor-page.tsx'
import { NetworkNodeFormPage } from '../../features/infrastructure/network-node-form-page.tsx'
import { NetworkNodesPage } from '../../features/infrastructure/network-nodes-page.tsx'
import { IntegrationsPage } from '../../features/integrations/integrations-page.tsx'
import { PlatformStatusPage } from '../../features/platform-status/index.ts'
import { SessionProvider, useSession } from '../../features/session/session.tsx'
import { Workspace } from '../../features/shell/Workspace.tsx'
import {I18nProvider, useI18n, tx } from '../../shared/i18n/i18n.tsx'

export function AppRouter() {
  return (
    <BrowserRouter>
      <I18nProvider>
      <SessionProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/activar" element={<ActivateAccountPage />} />
          <Route element={<RequireSession />}>
            <Route path="/" element={<Navigate to="/inicio" replace />} />
            <Route path="/inicio" element={<Permit permission="home.view"><HomePage /></Permit>} />
            <Route path="/perfil" element={<ProfilePage />} />
            <Route path="/dashboard" element={<Permit permission="dashboard.view"><DashboardPage /></Permit>} />
            <Route path="/clientes" element={<Permit permission="customers.view"><CustomersPage /></Permit>} />
            <Route path="/proveedores" element={<Permit anyOf={['suppliers.view', 'company_service_records.view', 'company_service_records.manage', 'services.view', 'services.manage']}><SuppliersPage /></Permit>} />
            <Route path="/registro-servicios" element={<Navigate to="/proveedores?seccion=servicios" replace />} />
            <Route path="/almacen/*" element={<Permit anyOf={['warehouse.summary.view', 'warehouse.products.view', 'warehouse.movements.view', 'warehouse.view']}><WarehousePage /></Permit>} />
            <Route path="/infraestructura" element={<Permit anyOf={['network.summary.view', 'network_nodes.view']}><NetworkMonitorPage /></Permit>} />
            <Route path="/infraestructura/nodos" element={<Permit anyOf={['network_nodes.records.view', 'network_nodes.view']}><NetworkNodesPage /></Permit>} />
            <Route path="/infraestructura/nodos/nuevo" element={<Permit permission="network_nodes.manage"><NetworkNodeFormPage /></Permit>} />
            <Route path="/infraestructura/nodos/:id/editar" element={<Permit permission="network_nodes.manage"><NetworkNodeFormPage /></Permit>} />
            <Route path="/empresas" element={<Permit permission="companies.view"><CompaniesPage /></Permit>} />
            <Route path="/usuarios" element={<Permit permission="users.view"><UsersPage /></Permit>} />
            <Route path="/usuarios-moviles" element={<Permit permission="users.mobile.view"><MobileAccessPage /></Permit>} />
            <Route path="/personal" element={<Permit permission="staff.view"><PersonnelPage /></Permit>} />
            <Route path="/auditoria" element={<Permit permission="audit.view"><AuditPage /></Permit>} />
            <Route path="/configuracion" element={<Permit permission="settings.view"><SettingsPage /></Permit>} />
            <Route path="/actividad" element={<Permit permission="notifications.view"><ActivityCenterPage /></Permit>} />
            <Route path="/integraciones" element={<Permit anyOf={['integrations.view', 'integrations.manage']}><IntegrationsPage /></Permit>} />
            <Route path="/estado" element={<Permit permission="platform.health"><Workspace title={tx('Estado de la plataforma')}><PlatformStatusPage /></Workspace></Permit>} />
            <Route path="/modulos/servicios" element={<Permit anyOf={['services.view', 'services.records.view', 'services.manage', 'suppliers.view', 'company_service_records.view', 'company_service_records.manage']}><ServicesPlansPage /></Permit>} />
            <Route path="/modulos/catalogo-planes" element={<Navigate to="/modulos/servicios" replace />} />
            <Route path="/modulos/servicios-contratados" element={<Navigate to="/proveedores?seccion=servicios" replace />} />
            <Route path="/modulos/contratos" element={<Permit permission="contracts.view"><ContractsPage /></Permit>} />
            <Route path="/modulos/contratos/seguimiento" element={<Permit anyOf={['contract_followups.view', 'contracts.view']}><ContractsPage /></Permit>} />
            <Route path="/modulos/contratos/flujos" element={<Permit permission="flow_templates.view"><ContractsPage /></Permit>} />
            <Route path="/modulos/contratos/procesos/:processId/expediente" element={<Permit permission="contracts.view"><ProcessExpedientePage /></Permit>} />
            <Route path="/modulos/contratos/:contractId/seguimiento" element={<Permit anyOf={['contract_followups.view', 'contracts.view']}><ContractFollowUpPage /></Permit>} />
            <Route path="/modulos/ordenes" element={<Permit anyOf={['work_orders.summary.view', 'work_orders.view']}><OperationsDashboardPage /></Permit>} />
            <Route path="/modulos/ordenes/tareas" element={<Permit anyOf={['work_orders.tasks.view', 'work_orders.view']}><TasksPage /></Permit>} />
            <Route path="/modulos/ordenes/tareas/nueva" element={<Permit permission="work_orders.manage"><TaskRegisterPage /></Permit>} />
            <Route path="/modulos/ordenes/tareas/:taskId/editar" element={<Permit permission="work_orders.manage"><TaskRegisterPage /></Permit>} />
            <Route path="/modulos/ordenes/seguimiento" element={<Permit anyOf={['work_orders.followup.view', 'work_orders.followup.records.view', 'work_orders.view']}><TechnicalFollowUpPage /></Permit>} />
            <Route path="/modulos/facturacion" element={<Permit anyOf={['billing.view', 'billing.issued.view', 'billing.received.view']}><BillingPage /></Permit>} />
            <Route path="/modulos/cobranza" element={<Permit permission="collections.view"><CollectionsPage /></Permit>} />
            <Route path="/modulos/:code" element={<PendingModulePage />} />
          </Route>
        </Routes>
      </SessionProvider>
      </I18nProvider>
    </BrowserRouter>
  )
}

function RequireSession() {
  const { load, refresh } = useSession()
  const { t } = useI18n()
  if (load.phase === 'loading') {
    return <p className="p-8 text-sm text-muted">{t('session.checking')}</p>
  }
  if (load.phase === 'unavailable') {
    return (
      <div className="p-8">
        <p className="text-sm text-muted">{t('session.unavailable')}</p>
        <button type="button" className="mt-4 rounded-xl border border-line bg-white px-4 py-2 text-sm" onClick={() => void
  refresh()}>
          {t('common.retry')}
        </button>
      </div>
    )
  }
  if (load.phase === 'anonymous') {
    return <Navigate to="/login" replace />
  }
  return <Outlet />
}

function Permit({ permission, anyOf, children }: { permission?: string; anyOf?: readonly string[]; children: ReactNode }) {
  const { load } = useSession()
  const { t } = useI18n()
  const required = anyOf ?? (permission ? [permission] : [])
  const allowed = load.phase === 'ready' && hasAnyAccess(load.session.permissions, required)
  if (!allowed) {
    return (
      <Workspace title={t('session.deniedTitle')}>
        <p className="rounded-2xl border border-line bg-white p-6 text-sm text-muted">{t('session.denied')}</p>
      </Workspace>
    )
  }
  return children
}
