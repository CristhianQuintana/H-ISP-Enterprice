import { useMemo, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { ContractsRegistryView } from '../contracts/contracts-registry-view.tsx'
import { FlowTemplatesView } from '../contracts/flow-templates-view.tsx'
import { ProcessTrackingView } from '../contracts/process-tracking-view.tsx'
import '../contracts/contracts.css'
import { tx } from '../../shared/i18n/i18n.tsx'

export function ContractsPage() {
  const { load } = useSession()
  const location = useLocation()
  const session = load.phase === 'ready' ? load.session : null
  const companies = session?.companies ?? []
  const canManageContracts = session?.permissions.includes('contracts.manage') ?? false
  const canManageFlows = Boolean(
    session?.permissions.includes('flow_templates.manage')
    || session?.permissions.includes('contracts.manage'),
  )
  const flowsTab = location.pathname.includes('/modulos/contratos/flujos')
  const trackingTab = location.pathname.includes('/modulos/contratos/seguimiento')

  const companyOptions = useMemo(
    () => companies.map((company) => ({
      companyId: company.companyId,
      legalName: company.legalName,
      tradeName: company.tradeName,
    })),
    [companies],
  )

  const tabs: ReactNode = (
    <nav className="ctr-tabs" aria-label={tx('Secciones de Contratos')}>
      <NavLink to="/modulos/contratos" end className={({ isActive }) => `ctr-tab ${isActive && !flowsTab && !trackingTab ? 'active' : ''}`}>
        {tx('Contratos')}
      </NavLink>
      <NavLink to="/modulos/contratos/seguimiento" className={({ isActive }) => `ctr-tab ${isActive ? 'active' : ''}`}>
        {tx('Seguimiento')}
      </NavLink>
      <NavLink to="/modulos/contratos/flujos" className={({ isActive }) => `ctr-tab ${isActive ? 'active' : ''}`}>
        {tx('Configuración de flujos')}
      </NavLink>
    </nav>
  )
  return (
    <Workspace title={tx('Contratos')}>
      <div className="ctr-page">
        {flowsTab ? (
          <FlowTemplatesView canManage={canManageFlows} tabs={tabs} />
        ) : trackingTab ? (
          <ProcessTrackingView companies={companyOptions} canManage={canManageContracts} tabs={tabs} />
        ) : (
          <ContractsRegistryView companies={companyOptions} canManage={canManageContracts} tabs={tabs} />
        )}
      </div>
    </Workspace>
  )
}
