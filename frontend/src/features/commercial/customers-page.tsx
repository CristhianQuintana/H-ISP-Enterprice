import { useEffect, useRef, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { clearFormDraft, readFormDraft, type FormDraft } from '../drafts/form-drafts.ts'
import { useSession } from '../session/session.tsx'
import { CustomerRegistration, type RegistrationFields } from './customer-registration.tsx'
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
  const canManageReminders = (session?.permissions.includes('reminders.manage') || session?.permissions.includes('customers.manage')) ?? false
  const canServices = session?.permissions.includes('services.manage') ?? false
  const canSeeEquipment = session?.permissions.includes('customers.equipment.view') ?? false
  const [screen, setScreen] = useState<'list' | 'form'>('list')
  const [section, setSection] = useState<CustomersSection>('management')
  const [editing, setEditing] = useState<CustomerDetail | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [resume, setResume] = useState<FormDraft<RegistrationFields> | null>(null)
  const restored = useRef(false)
  const userId = session?.user.id

  useEffect(() => {
    if (!userId || restored.current) return
    restored.current = true
    void loadDraft(userId).then((draft) => {
      if (sessionStorage.getItem('hisp-customer-create-closed') === '1') {
        void clearClosedDraft(userId)
        return
      }
      if (!draft) return
      setResume(draft)
      setEditing(null)
      setScreen('form')
    }).catch(() => undefined)
  }, [userId])

  async function openCreate() {
    if (!userId) {
      setEditing(null)
      setResume(null)
      setScreen('form')
      return
    }
    sessionStorage.removeItem('hisp-customer-create-closed')
    const draft = await loadDraft(userId).catch(() => null)
    setResume(draft)
    setEditing(null)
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
        companies={session.companies}
        userId={session.user.id}
        resume={editing ? null : resume}
        editing={editing ? {
          ...editing,
          services: editing.services.map((service) => ({ ...service }) as { id: string; name: string } & Record<string, unknown>),
        } : null}
        canManageServices={canServices}
        canSeeEquipment={canSeeEquipment}
        onBack={() => { setResume(null); setScreen('list') }}
        onCancel={() => { setResume(null); setScreen('list') }}
        onSaved={async (message) => {
          sessionStorage.removeItem('hisp-customer-create-closed')
          setResume(null)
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
      notice={notice}
      onCreate={() => { void openCreate() }}
      onEdit={(id) => void edit(id)}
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

async function loadDraft(userId: string): Promise<FormDraft<RegistrationFields> | null> {
  const local = await readFormDraft<RegistrationFields>(userId, 'customer-create').catch(() => null)
  let remote: FormDraft<RegistrationFields> | null = null
  try {
    const body = await apiClient.getJson('/api/v1/form-drafts/customer-create')
    if (body && typeof body === 'object' && 'payload' in body) {
      const record = body as { step?: number; updatedAt?: string; payload?: { fields?: RegistrationFields; customerType?: 'DOMESTIC' | 'CORPORATE'; reviewed?: boolean } }
      const payload = record.payload
      const fields = payload?.fields
      if (fields) {
        remote = {
          updatedAt: Date.parse(String(record.updatedAt ?? '')) || Date.now(),
          fields,
          files: {},
          step: typeof record.step === 'number' ? record.step : 0,
          customerType: payload?.customerType,
          reviewed: payload?.reviewed === true,
        }
      }
    }
  } catch {
    remote = null
  }
  const chosen = remote && (!local || remote.updatedAt >= local.updatedAt) ? { ...remote, files: local?.files ?? {} } : local
  if (!chosen) return null
  const fields = chosen.fields
  const hasData = Boolean(fields?.displayName || fields?.documentNumber || fields?.email || fields?.givenNames || fields?.phone || (chosen.step ?? 0) > 0)
  return hasData ? chosen : null
}

function isDetail(value: unknown): value is CustomerDetail {
  return typeof value === 'object' && value !== null && 'id' in value && 'displayName' in value && 'services' in value && Array.isArray(value.services)
}
