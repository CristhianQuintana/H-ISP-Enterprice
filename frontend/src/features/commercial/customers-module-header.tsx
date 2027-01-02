import { ModuleNav } from '../shell/module-nav.tsx'
import './customers-module.css'
import { tx } from '../../shared/i18n/i18n.tsx'

export type CustomersSection = 'management' | 'reminders'

export function CustomersModuleHeader({
  section,
  onSection,
}: {
  section: CustomersSection
  onSection: (section: CustomersSection) => void
}) {
  return (
    <div className="hisp-client-module">
      <p className="module-eyebrow">{tx('GESTIÓN COMERCIAL')}</p>
      <h1 className="module-title">{tx('Clientes')}</h1>
      <p className="module-subtitle">{tx('Administración de clientes, comunicación y seguimiento de compromisos.')}</p>
      <ModuleNav
        label={tx('Secciones de clientes')}
        value={section}
        accent="#087da5"
        onChange={onSection}
        items={[
          { id: 'management', label: tx('Gestión de clientes') },
          { id: 'reminders', label: tx('Alertas y Recordatorios') },
        ]}
      />
    </div>
  )
}
