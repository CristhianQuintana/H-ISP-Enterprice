import { useEffect, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { clearFormDraft } from '../drafts/form-drafts.ts'
import { useSession } from '../session/session.tsx'
import { CustomerRegistration } from './customer-registration.tsx'
import { CustomersDirectory } from './customers-directory.tsx'
import { CustomerServicesPanel, type ServiceRecord } from './customer-services-panel.tsx'
import { CustomersReminders } from './customers-reminders.tsx'
import type { CustomersSection } from './customers-module-header.tsx'

interface CustomerDetail {
  id: string
  companyId: string
  customerType: 'DOMESTIC' | 'CORPORATE'
  code: string
  displayName: string
  documentType: string
  documentNumber: string
  email: string
  phone: string | null
  isActive: boolean
  billingAddress: string | null
  installationAddress: string | null
  zone: string | null
  district: string | null
  province: string | null
  department: string | null
  latitude: string | null
  longitude: string | null
  notes: string | null
  hasHousingImage?: boolean
  contacts: Array<{ id: string; name: string; role: string | null; email: string | null; phone: string | null }>
  services: ServiceRecord[]
}

export function CustomersPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('customers.manage') ?? false
  const canDelete = session?.permissions.includes('customers.delete') ?? false
  const canManageReminders = (session?.permissions.includes('reminders.manage') || session?.permissions.includes('customers.manage')) ?? false
  const canServices = session?.permissions.includes('services.manage') ?? false
  const canSeeEquipment = session?.permissions.includes('customers.equipment.view') ?? false
  const [screen, setScreen] = useState<'list' | 'form'>('list')
  const [section, setSection] = useState<CustomersSection>('management')
  const [editing, setEditing] = useState<CustomerDetail | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [formKey, setFormKey] = useState(0)
  const userId = session?.user.id

  useEffect(() => {
    if (!userId) return
    void
  clearClosedDraft(userId)
  }, [userId])

  async function openCreate() {
    if (userId) {
      sessionStorage.removeItem('hisp-customer-create-closed')
      await clearClosedDraft(userId)
    }
    setEditing(null)
    setFormKey((value) => value + 1)
    setScreen('form')
  }

  async function edit(id: string) {
    const body = await apiClient.getJson(`/api/v1/customers/${id}`)
    if (!isDetail(body)) return
    setEditing(body)
    setScreen('form')
  }

  if (screen === 'form' && session) {
    return (
      <CustomerRegistration
        key={editing ? `edit-${editing.id}` : `create-${formKey}`}
        companies={session.companies}
        userId={session.user.id}
        resume={null}
        editing={editing ? {
          ...editing,
          services: editing.services.map((service) => ({ ...service }) as { id: string; name: string } & Record<string, unknown>),
        } : null}
        canManageServices={canServices}
        canSeeEquipment={canSeeEquipment}
        onBack={() => { setScreen('list') }}
        onCancel={() => { setScreen('list') }}
        onSaved={async (message) => {
          sessionStorage.removeItem('hisp-customer-create-closed')
          if (userId)
  await clearClosedDraft(userId)
          setNotice(message)
          setScreen('list')
        }}
      />
    )
  }

  if (section === 'reminders') {
    return (
      <CustomersReminders
        section={section}
        onSection={setSection}
        canManage={canManageReminders}
        companyId={session?.activeCompanyId ?? null}
      />
    )
  }

  return (
    <CustomersDirectory
      companies={session?.companies ?? []}
      canManage={canManage}
      canDelete={canDelete}
      notice={notice}
      onCreate={() => { void
  openCreate() }}
      onEdit={(id) => void
  edit(id)}
      section={section}
      onSection={setSection}
      renderServices={(customerId, reload, services) => (
        <CustomerServicesPanel
          customerId={customerId}
          services={services.map(asService)}
          canManage={false}
          canSeeEquipment={canSeeEquipment}
          onSaved={reload}
          readOnly
        />
      )}
    />
  )
}

function asService(value: Record<string, unknown> & { id: string; name: string }): ServiceRecord {
  return {
    id: value.id,
    name: value.name,
    serviceType: text(value.serviceType),
    technology: text(value.technology),
    capacity: text(value.capacity),
    capacityUnit: text(value.capacityUnit),
    planName: text(value.planName),
    nodeName: text(value.nodeName),
    distributionBox: text(value.distributionBox),
    agreement: text(value.agreement),
    currency: text(value.currency),
    installationPrice: text(value.installationPrice),
    rentPrice: text(value.rentPrice),
    contractDocumentType: text(value.contractDocumentType),
    contractNumber: text(value.contractNumber),
    contractDate: text(value.contractDate),
    serviceOrderReference: text(value.serviceOrderReference),
    serviceOrderDate: text(value.serviceOrderDate),
    validFrom: text(value.validFrom),
    validUntil: text(value.validUntil),
    activatedOn: text(value.activatedOn),
    deactivatedOn: text(value.deactivatedOn),
    recordedStatus: text(value.recordedStatus),
    installationBusinessDays: value.installationBusinessDays == null ? null : String(value.installationBusinessDays),
    equipmentDeliveryMode: text(value.equipmentDeliveryMode),
    equipmentDescription: text(value.equipmentDescription),
    technicianName: text(value.technicianName),
    iptvEnabled: value.iptvEnabled === true,
    iptvNote: text(value.iptvNote),
    equipmentIp: text(value.equipmentIp),
    hasEquipmentSecret: value.hasEquipmentSecret === true,
    remittanceReference: text(value.remittanceReference),
    recordReference: text(value.recordReference),
    observations: text(value.observations),
  }
}

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : value == null ? null : String(value)
}

async function clearClosedDraft(userId: string) {
  await clearFormDraft(userId, 'customer-create').catch(() => undefined)
  await apiClient.deleteJson('/api/v1/form-drafts/customer-create').catch(() => undefined)
}

function isDetail(value: unknown): value is CustomerDetail {
  return typeof value === 'object' && value !== null && 'id' in value && 'displayName' in value && 'services' in value && Array.isArray(value.services)
}
