import { ModuleNav } from '../shell/module-nav.tsx'
import './customers-module.css'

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
      <p className="module-eyebrow">GESTIÓN COMERCIAL</p>
      <h1 className="module-title">Clientes</h1>
      <p className="module-subtitle">Administración de clientes, comunicación y seguimiento de compromisos.</p>
      <ModuleNav
        label="Secciones de clientes"
        value={section}
        accent="#087da5"
        onChange={onSection}
        items={[
          { id: 'management', label: 'Gestión de clientes' },
          { id: 'reminders', label: 'Alertas y Recordatorios' },
        ]}
      />
    </div>
  )
}
