import { useMemo, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import type { SessionState } from '../session/session.tsx'

const STEPS = [
  'Datos generales',
  'Servicio y contrato',
  'Datos técnicos',
  'Contactos',
  'Facturación y pagos',
  'Control',
] as const

type ServiceDraft = {
  name: string
  serviceType: string
  capacity: string
  status: string
  contractNumber: string
  contractDate: string
  startedOn: string
  installationAmount: string
  amount: string
  currency: string
  clientLabel: string
  serviceAddress: string
  serviceIdentifier: string
  description: string
  assignedCidr: string
  subnetMask: string
  gateway: string
  dnsPrimary: string
  dnsSecondary: string
  lanAddress: string
  addressPool: string
  vlan: string
  circuitId: string
  additionalIdentifier: string
  technicalNotes: string
  billingFrequency: string
}

type ContactDraft = {
  level: string
  name: string
  role: string
  phone: string
  email: string
  channel: string
  isPrimary: boolean
}

type BankDraft = {
  bankName: string
  currency: string
  accountType: string
  accountNumber: string
  cci: string
  holderName: string
  swift: string
  paymentInstructions: string
  paymentReference: string
}

function emptyService(): ServiceDraft {
  return {
    name: '',
    serviceType: 'Fibra óptica – línea dedicada',
    capacity: '',
    status: 'Activado',
    contractNumber: '',
    contractDate: '',
    startedOn: '',
    installationAmount: '',
    amount: '',
    currency: 'USD',
    clientLabel: '',
    serviceAddress: '',
    serviceIdentifier: '',
    description: '',
    assignedCidr: '',
    subnetMask: '',
    gateway: '',
    dnsPrimary: '',
    dnsSecondary: '',
    lanAddress: '',
    addressPool: '',
    vlan: '',
    circuitId: '',
    additionalIdentifier: '',
    technicalNotes: '',
    billingFrequency: 'Mensual',
  }
}

function emptyContact(): ContactDraft {
  return { level: '1', name: '', role: '', phone: '', email: '', channel: '', isPrimary: false }
}

function emptyBank(): BankDraft {
  return {
    bankName: 'BCP',
    currency: 'PEN',
    accountType: 'corriente',
    accountNumber: '',
    cci: '',
    holderName: '',
    swift: '',
    paymentInstructions: '',
    paymentReference: '',
  }
}

export function SupplierRegisterModal({
  session,
  canBank,
  initialStep = 0,
  editId = null,
  initialDetail = null,
  onClose,
  onSaved,
}: {
  session: SessionState
  canBank: boolean
  initialStep?: number
  editId?: string | null
  initialDetail?: import('./supplier-types.ts').SupplierDetail | null
  onClose: () => void
  onSaved: () => void
}) {
  const editing = Boolean(editId)
  const [step, setStep] = useState(Math.min(Math.max(initialStep, 0), 5))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sunatStatus, setSunatStatus] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)
  const [lookingUp, setLookingUp] = useState(false)
  const [techServiceIndex, setTechServiceIndex] = useState(0)

  const [form, setForm] = useState({
    companyId: initialDetail?.companyId || session.companies[0]?.companyId || '',
    taxId: initialDetail?.taxId || '',
    legalName: initialDetail?.legalName || '',
    tradeName: initialDetail?.tradeName || '',
    personType: initialDetail?.personType || 'Persona jurídica',
    code: initialDetail?.code || '',
    address: initialDetail?.address || '',
    countryCode: initialDetail?.countryCode || 'PE',
    email: initialDetail?.email || '',
    phone: initialDetail?.phone || '',
    contactName: initialDetail?.contactName || '',
    notes: initialDetail?.notes || '',
    status: initialDetail?.status || 'ACTIVE',
    billingFrequency: initialDetail?.billingFrequency || 'Mensual',
    dueDay: initialDetail?.dueDay != null ? String(initialDetail.dueDay) : '15',
    invoiceEmail: initialDetail?.invoiceEmail || '',
    paymentReference: initialDetail?.paymentReference || '',
    supportHours: initialDetail?.supportHours || '',
    supportProcedure: initialDetail?.supportProcedure || '',
  })
  const [services, setServices] = useState<ServiceDraft[]>(() => {
    const rows = (initialDetail?.services ?? []).map((item) => ({
      ...emptyService(),
      name: String(item.name ?? ''),
      serviceType: String(item.serviceType ?? 'Otro'),
      capacity: String(item.capacity ?? ''),
      status: String(item.status ?? 'Activado'),
      contractNumber: String(item.contractNumber ?? ''),
      contractDate: String(item.contractDate ?? '').slice(0, 10),
      startedOn: String(item.startedOn ?? '').slice(0, 10),
      installationAmount: String(item.installationAmount ?? ''),
      amount: String(item.amount ?? ''),
      currency: String(item.currency ?? 'USD'),
      clientLabel: String(item.clientLabel ?? ''),
      serviceAddress: String(item.serviceAddress ?? ''),
      serviceIdentifier: String(item.serviceIdentifier ?? ''),
      description: String(item.description ?? ''),
      assignedCidr: String(item.assignedCidr ?? ''),
      subnetMask: String(item.subnetMask ?? ''),
      gateway: String(item.gateway ?? ''),
      dnsPrimary: String(item.dnsPrimary ?? ''),
      dnsSecondary: String(item.dnsSecondary ?? ''),
      lanAddress: String(item.lanAddress ?? ''),
      addressPool: String(item.addressPool ?? ''),
      vlan: String(item.vlan ?? ''),
      circuitId: String(item.circuitId ?? ''),
      additionalIdentifier: String(item.additionalIdentifier ?? ''),
      technicalNotes: String(item.technicalNotes ?? ''),
      billingFrequency: String(item.billingFrequency ?? 'Mensual'),
    }))
    return rows.length > 0 ? rows : [emptyService()]
  })
  const [contacts, setContacts] = useState<ContactDraft[]>(() => {
    const rows = (initialDetail?.contacts ?? []).map((item) => ({
      level: String(item.level ?? 1),
      name: item.name,
      role: item.role ?? '',
      phone: item.phone ?? '',
      email: item.email ?? '',
      channel: item.channel ?? '',
      isPrimary: item.isPrimary,
    }))
    return rows.length > 0 ? rows : [{ ...emptyContact(), isPrimary: true }]
  })
  const [banks, setBanks] = useState<BankDraft[]>([])

  const progress = useMemo(() => `${Math.min(100, (step / Math.max(STEPS.length - 1, 1)) * 100)}%`, [step])

  function mark<T>(updater: (prev: T) => T, current: T): T {
    setDirty(true)
    return updater(current)
  }

  function updateForm(patch: Partial<typeof form>) {
    setForm((prev) => mark(() => ({ ...prev, ...patch }), prev))
  }

  async function lookupSunat() {
    const number = form.taxId.replace(/\D/g, '')
    if (!/^\d{11}$/.test(number)) {
      setSunatStatus({ tone: 'error', text: 'Ingrese un RUC válido de 11 dígitos.' })
      return
    }
    setLookingUp(true)
    setSunatStatus(null)
    try {
      const body = await apiClient.postJson('/api/v1/suppliers/lookup/ruc', { number })
      const row = body as { legalName?: string | null; tradeName?: string | null; address?: string | null; taxStatus?: string | null }
      updateForm({
        taxId: number,
        legalName: form.legalName.trim() ? form.legalName : row.legalName || '',
        tradeName: form.tradeName.trim() ? form.tradeName : row.tradeName || '',
        address: form.address.trim() ? form.address : row.address || '',
      })
      setSunatStatus({
        tone: 'info',
        text: row.taxStatus ? `Consulta exitosa · Estado SUNAT: ${row.taxStatus}. Revise y confirme los datos.` : 'Consulta exitosa. Revise y confirme los datos antes de guardar.',
      })
    } catch (caught) {
      setSunatStatus({ tone: 'error', text: caught instanceof ApiError ? caught.message : 'No se pudo consultar SUNAT.' })
    } finally {
      setLookingUp(false)
    }
  }

  function validateStep(index: number): string | null {
    if (index === 0) {
      if (!form.companyId) return 'Seleccione la empresa contratante.'
      if (!form.legalName.trim()) return 'La razón social es obligatoria.'
      if (form.taxId && !/^\d{11}$/.test(form.taxId.replace(/\D/g, ''))) return 'El RUC debe tener 11 dígitos.'
    }
    if (index === 1) {
      const named = services.filter((item) => item.name.trim())
      if (named.length === 0 && services.some((item) => item.serviceType)) {
        // allow empty services on create, but if partially filled require name
        const incomplete = services.find((item) => !item.name.trim() && (item.capacity || item.contractNumber || item.amount))
        if (incomplete) return 'Complete el nombre de cada servicio iniciado.'
      }
      for (const item of services) {
        if (!item.name.trim()) continue
        if (item.contractDate && item.startedOn && item.startedOn < item.contractDate) {
          return 'La fecha de activación no puede ser anterior a la fecha de contrato.'
        }
      }
    }
    if (index === 3) {
      for (const item of contacts) {
        if (!item.name.trim() && (item.email || item.phone)) return 'Indique el nombre de cada contacto.'
        if (item.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item.email)) return 'Revise el formato de correo de contactos.'
      }
    }
    if (index === 4 && canBank) {
      for (const item of banks) {
        if (!item.accountNumber.trim()) continue
        if (!item.holderName.trim()) return 'Indique el titular de cada cuenta bancaria.'
        if (!/^\d{6,30}$/.test(item.accountNumber.replace(/\s/g, ''))) return 'Verifique el número de cuenta.'
      }
    }
    return null
  }

  function goStep(next: number) {
    if (next > step) {
      for (let i = step; i < next; i += 1) {
        const message = validateStep(i)
        if (message) {
          setError(message)
          return
        }
      }
    }
    setError(null)
    setStep(next)
  }

  function requestClose() {
    if (dirty && !window.confirm(editing ? 'Hay cambios sin guardar. ¿Descartar la edición?' : 'Hay cambios sin guardar. ¿Descartar el registro?')) return
    onClose()
  }

  function buildServicePayload(item: ServiceDraft) {
    return {
      name: item.name.trim(),
      description: item.description.trim() || null,
      serviceType: item.serviceType || null,
      capacity: item.capacity.trim() || null,
      status: item.status || null,
      contractNumber: item.contractNumber.trim() || null,
      contractDate: item.contractDate || null,
      startedOn: item.startedOn || null,
      installationAmount: item.installationAmount.trim() || null,
      amount: item.amount.trim() || null,
      currency: item.currency || null,
      installationCurrency: item.currency || null,
      clientLabel: item.clientLabel.trim() || null,
      serviceAddress: item.serviceAddress.trim() || null,
      serviceIdentifier: item.serviceIdentifier.trim() || null,
      assignedCidr: item.assignedCidr.trim() || null,
      subnetMask: item.subnetMask.trim() || null,
      gateway: item.gateway.trim() || null,
      dnsPrimary: item.dnsPrimary.trim() || null,
      dnsSecondary: item.dnsSecondary.trim() || null,
      lanAddress: item.lanAddress.trim() || null,
      addressPool: item.addressPool.trim() || item.vlan.trim() || null,
      vlan: item.vlan.trim() || null,
      circuitId: item.circuitId.trim() || null,
      additionalIdentifier: item.additionalIdentifier.trim() || null,
      technicalNotes: item.technicalNotes.trim() || null,
      billingFrequency: item.billingFrequency || null,
    }
  }

  async function save() {
    for (let i = 0; i <= 5; i += 1) {
      const message = validateStep(i)
      if (message) {
        setError(message)
        setStep(i)
        return
      }
    }
    setSaving(true)
    setError(null)
    try {
      const general = {
        companyId: form.companyId,
        code: form.code.trim() || undefined,
        legalName: form.legalName.trim(),
        tradeName: form.tradeName.trim() || null,
        taxId: form.taxId.replace(/\D/g, '') || null,
        personType: form.personType || null,
        countryCode: form.countryCode || 'PE',
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        contactName: form.contactName.trim() || null,
        notes: form.notes.trim() || null,
        status: form.status,
        billingFrequency: form.billingFrequency || null,
        dueDay: form.dueDay ? Number(form.dueDay) : null,
        invoiceEmail: form.invoiceEmail.trim() || null,
        paymentReference: form.paymentReference.trim() || null,
        supportHours: form.supportHours.trim() || null,
        supportProcedure: form.supportProcedure.trim() || null,
      }

      if (editing && editId) {
        await apiClient.patchJson(`/api/v1/suppliers/${editId}`, general)
        const existingNames = new Set((initialDetail?.services ?? []).map((item) => String(item.name ?? '').trim().toLowerCase()))
        for (const item of services.filter((row) => row.name.trim())) {
          if (existingNames.has(item.name.trim().toLowerCase())) continue
          await apiClient.postJson(`/api/v1/suppliers/${editId}/services`, buildServicePayload(item))
        }
        const existingContacts = new Set((initialDetail?.contacts ?? []).map((item) => item.name.trim().toLowerCase()))
        for (const item of contacts.filter((row) => row.name.trim())) {
          if (existingContacts.has(item.name.trim().toLowerCase())) continue
          await apiClient.postJson(`/api/v1/suppliers/${editId}/contacts`, {
            level: Number(item.level) || 1,
            name: item.name.trim(),
            role: item.role.trim() || null,
            phone: item.phone.trim() || null,
            email: item.email.trim() || null,
            channel: item.channel.trim() || null,
            isPrimary: item.isPrimary,
          })
        }
        if (canBank) {
          for (const item of banks.filter((row) => row.accountNumber.trim())) {
            await apiClient.postJson(`/api/v1/suppliers/${editId}/bank-accounts`, {
              bankName: item.bankName.trim(),
              currency: item.currency,
              accountType: item.accountType,
              accountNumber: item.accountNumber.replace(/\s/g, ''),
              cci: item.cci.trim() || null,
              holderName: item.holderName.trim() || form.legalName.trim(),
              paymentReference: item.paymentReference.trim() || null,
              swift: item.swift.trim() || null,
              paymentInstructions: item.paymentInstructions.trim() || null,
            })
          }
        }
      } else {
        await apiClient.postJson('/api/v1/suppliers/register', {
          ...general,
          services: services.filter((item) => item.name.trim()).map(buildServicePayload),
          contacts: contacts
            .filter((item) => item.name.trim())
            .map((item) => ({
              level: Number(item.level) || 1,
              name: item.name.trim(),
              role: item.role.trim() || null,
              phone: item.phone.trim() || null,
              email: item.email.trim() || null,
              channel: item.channel.trim() || null,
              isPrimary: item.isPrimary,
            })),
          bankAccounts: canBank
            ? banks
                .filter((item) => item.accountNumber.trim())
                .map((item) => ({
                  bankName: item.bankName.trim(),
                  currency: item.currency,
                  accountType: item.accountType,
                  accountNumber: item.accountNumber.replace(/\s/g, ''),
                  cci: item.cci.trim() || null,
                  holderName: item.holderName.trim() || form.legalName.trim(),
                  paymentReference: item.paymentReference.trim() || null,
                  swift: item.swift.trim() || null,
                  paymentInstructions: item.paymentInstructions.trim() || null,
                }))
            : [],
        })
      }
      setDirty(false)
      onSaved()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo guardar el proveedor.')
    } finally {
      setSaving(false)
    }
  }

  const techService = services[techServiceIndex] ?? services[0]

  return (
    <div className="modalback" role="dialog" aria-modal="true" aria-labelledby="supplier-modal-title">
      <div className="modal">
        <div className="modalhead">
          <div>
            <h2 id="supplier-modal-title">{editing ? 'Editar proveedor' : 'Registrar nuevo proveedor'}</h2>
            <p>{editing ? 'Actualiza la ficha sin duplicar el proveedor.' : 'Completa los datos generales y registra los servicios asociados.'}</p>
          </div>
          <button type="button" className="x" aria-label="Cerrar" onClick={requestClose}>×</button>
        </div>

        <div className="stepbar" aria-label="Etapas del registro">
          <div className="step-progress"><span style={{ width: progress }} /></div>
          {STEPS.map((label, index) => {
            const state = index < step ? 'done' : index === step ? 'active' : ''
            return (
              <button
                key={label}
                type="button"
                className={`step ${state}`}
                aria-current={index === step ? 'step' : undefined}
                onClick={() => goStep(index)}
              >
                <span className="step-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="step-copy">
                  <small>PASO {String(index + 1).padStart(2, '0')}</small>
                  <b>{label}</b>
                </span>
              </button>
            )
          })}
        </div>

        <div className="modalbody">
          {error ? <div className="alert error" role="alert">{error}</div> : null}

          {step === 0 ? (
            <section className="formsection">
              <div className="sectiontitle">
                <div className="sectionnum">01</div>
                <div>
                  <h3>Información general del proveedor</h3>
                  <p>Identificación legal, comercial y empresa contratante.</p>
                </div>
              </div>
              <div className="supplier-lookup-card">
                <div className="lookup-copy">
                  <span className="lookup-icon" aria-hidden>SUNAT</span>
                  <div>
                    <b>Identificación tributaria</b>
                    <small>Ingresa el RUC para consultar la información registrada en SUNAT.</small>
                  </div>
                </div>
                <div className="lookup-input-wrap">
                  <label htmlFor="rucLookup">RUC DEL PROVEEDOR <em>*</em></label>
                  <div className="sunatlookup">
                    <input
                      id="rucLookup"
                      inputMode="numeric"
                      maxLength={11}
                      placeholder="11 dígitos"
                      value={form.taxId}
                      onChange={(event) => updateForm({ taxId: event.target.value.replace(/\D/g, '').slice(0, 11) })}
                    />
                    <button type="button" className="sunatbtn" disabled={lookingUp} onClick={() => void lookupSunat()}>
                      {lookingUp ? 'Consultando…' : 'Consultar SUNAT'} <b>↗</b>
                    </button>
                  </div>
                </div>
                {sunatStatus ? (
                  <div className={`lookup-status ${sunatStatus.tone}`}>
                    <span className="status-dot" />
                    <span>{sunatStatus.text}</span>
                  </div>
                ) : null}
              </div>
              <div className="formgrid compact-formgrid">
                <div className="field span2">
                  <label>Razón social <em>*</em></label>
                  <input value={form.legalName} onChange={(e) => updateForm({ legalName: e.target.value })} placeholder="Se completará con la consulta SUNAT" />
                </div>
                <div className="field">
                  <label>Nombre comercial / proveedor</label>
                  <input value={form.tradeName} onChange={(e) => updateForm({ tradeName: e.target.value })} placeholder="Nombre comercial" />
                </div>
                <div className="field">
                  <label>Empresa contratante <em>*</em></label>
                  <select value={form.companyId} onChange={(e) => updateForm({ companyId: e.target.value })}>
                    {session.companies.map((company) => (
                      <option key={company.companyId} value={company.companyId}>{company.legalName}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Tipo de persona</label>
                  <select value={form.personType} onChange={(e) => updateForm({ personType: e.target.value })}>
                    <option>Persona jurídica</option>
                    <option>Persona natural con negocio</option>
                  </select>
                </div>
                <div className="field">
                  <label>Código interno</label>
                  <input value={form.code} onChange={(e) => updateForm({ code: e.target.value })} placeholder="Autogenerado" />
                </div>
                <div className="field span2">
                  <label>Dirección fiscal</label>
                  <input value={form.address} onChange={(e) => updateForm({ address: e.target.value })} placeholder="Dirección declarada ante SUNAT" />
                </div>
                <div className="field">
                  <label>País</label>
                  <select value={form.countryCode} onChange={(e) => updateForm({ countryCode: e.target.value })}>
                    <option value="PE">Perú</option>
                    <option value="OT">Otro</option>
                  </select>
                </div>
                <div className="field">
                  <label>Correo principal</label>
                  <input type="email" value={form.email} onChange={(e) => updateForm({ email: e.target.value })} placeholder="contacto@proveedor.com" />
                </div>
                <div className="field">
                  <label>Teléfono principal</label>
                  <input value={form.phone} onChange={(e) => updateForm({ phone: e.target.value })} placeholder="+51 999 999 999" />
                </div>
                <div className="field">
                  <label>Contacto comercial</label>
                  <input value={form.contactName} onChange={(e) => updateForm({ contactName: e.target.value })} placeholder="Nombre del contacto" />
                </div>
                <div className="field full">
                  <label>Observaciones <span className="optional-label">OPCIONAL</span></label>
                  <textarea rows={2} value={form.notes} onChange={(e) => updateForm({ notes: e.target.value })} placeholder="Notas relevantes del proveedor..." />
                </div>
              </div>
            </section>
          ) : null}

          {step === 1 ? (
            <section className="formsection">
              <div className="sectiontitle">
                <div className="sectionnum">02</div>
                <div>
                  <h3>Servicios y condiciones contractuales</h3>
                  <p>Un proveedor puede tener varios servicios y contratos. Registra cada servicio por separado.</p>
                </div>
              </div>
              <div className="subpanel">
                <div className="subpanelhead">
                  <b>Servicios contratados</b>
                  <button type="button" className="addlink" onClick={() => { setDirty(true); setServices((prev) => [...prev, emptyService()]) }}>＋ Agregar otro servicio</button>
                </div>
                {services.map((service, index) => (
                  <div className="repeater" key={`svc-${index}`}>
                    <div className="subpanelhead">
                      <b>Servicio contratado {String(index + 1).padStart(2, '0')}</b>
                      {services.length > 1 ? (
                        <button type="button" className="remove" onClick={() => {
                          if (service.name || service.capacity) {
                            if (!window.confirm('¿Quitar este servicio del borrador?')) return
                          }
                          setDirty(true)
                          setServices((prev) => prev.filter((_, i) => i !== index))
                        }}>Quitar</button>
                      ) : null}
                    </div>
                    <div className="formgrid">
                      <div className="field">
                        <label>Tipo de servicio <em>*</em></label>
                        <select value={service.serviceType} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, serviceType: e.target.value, name: row.name || e.target.value } : row)) }}>
                          <option>Fibra óptica – línea dedicada</option>
                          <option>Transporte</option>
                          <option>Internet empresarial</option>
                          <option>Internet satelital</option>
                          <option>Contenidos / SDN</option>
                          <option>Software / plataforma</option>
                          <option>Otro</option>
                        </select>
                      </div>
                      <div className="field">
                        <label>Nombre del servicio <em>*</em></label>
                        <input value={service.name} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, name: e.target.value } : row)) }} placeholder="Ej. Fibra óptica · Línea dedicada" />
                      </div>
                      <div className="field">
                        <label>Capacidad / plan</label>
                        <input value={service.capacity} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, capacity: e.target.value } : row)) }} placeholder="Ej. 100 Mb, 1 Gb" />
                      </div>
                      <div className="field">
                        <label>Estado del servicio</label>
                        <select value={service.status} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, status: e.target.value } : row)) }}>
                          <option>Activado</option>
                          <option>En implementación</option>
                          <option>Suspendido</option>
                          <option>Desactivado</option>
                        </select>
                      </div>
                      <div className="field">
                        <label>Número de contrato</label>
                        <input value={service.contractNumber} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, contractNumber: e.target.value } : row)) }} />
                      </div>
                      <div className="field">
                        <label>Fecha de contrato</label>
                        <input type="date" value={service.contractDate} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, contractDate: e.target.value } : row)) }} />
                      </div>
                      <div className="field">
                        <label>Fecha de activación</label>
                        <input type="date" value={service.startedOn} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, startedOn: e.target.value } : row)) }} />
                      </div>
                      <div className="field">
                        <label>Costo de instalación</label>
                        <input value={service.installationAmount} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, installationAmount: e.target.value } : row)) }} placeholder="0.00" />
                      </div>
                      <div className="field">
                        <label>Costo de renta / mensualidad</label>
                        <input value={service.amount} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, amount: e.target.value } : row)) }} placeholder="0.00" />
                      </div>
                      <div className="field">
                        <label>Moneda</label>
                        <select value={service.currency} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, currency: e.target.value } : row)) }}>
                          <option value="USD">Dólares (USD)</option>
                          <option value="PEN">Soles (PEN)</option>
                        </select>
                      </div>
                      <div className="field">
                        <label>Cliente relacionado</label>
                        <input value={service.clientLabel} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, clientLabel: e.target.value } : row)) }} placeholder="Buscar cliente registrado..." />
                      </div>
                      <div className="field span2">
                        <label>Dirección / sede del servicio</label>
                        <input value={service.serviceAddress} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, serviceAddress: e.target.value } : row)) }} />
                      </div>
                      <div className="field">
                        <label>ID de servicio / referencia</label>
                        <input value={service.serviceIdentifier} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, serviceIdentifier: e.target.value } : row)) }} />
                      </div>
                      <div className="field">
                        <label>Frecuencia de facturación</label>
                        <select value={service.billingFrequency} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, billingFrequency: e.target.value } : row)) }}>
                          <option>Mensual</option>
                          <option>Quincenal</option>
                          <option>Semanal</option>
                          <option>Por consumo</option>
                        </select>
                      </div>
                      <div className="field full">
                        <label>Descripción</label>
                        <textarea rows={2} value={service.description} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, description: e.target.value } : row)) }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hint">La ficha del proveedor se registra una sola vez. Los servicios, contratos, sedes y condiciones económicas se gestionan como registros relacionados.</div>
            </section>
          ) : null}

          {step === 2 ? (
            <section className="formsection">
              <div className="sectiontitle">
                <div className="sectionnum">03</div>
                <div>
                  <h3>Configuración técnica y direccionamiento IP</h3>
                  <p>Datos de conectividad asociados al servicio seleccionado. No todos los proveedores requieren esta sección.</p>
                </div>
              </div>
              {services.length > 1 ? (
                <div className="field" style={{ marginBottom: 14 }}>
                  <label>Servicio asociado</label>
                  <select value={techServiceIndex} onChange={(e) => setTechServiceIndex(Number(e.target.value))}>
                    {services.map((item, index) => (
                      <option key={`tech-${index}`} value={index}>{item.name || `Servicio ${index + 1}`}</option>
                    ))}
                  </select>
                </div>
              ) : null}
              {techService ? (
                <div className="formgrid">
                  {([
                    ['assignedCidr', 'IP asignadas / subred', '38.43.140.200/29'],
                    ['subnetMask', 'Máscara de subred', '255.255.255.248'],
                    ['gateway', 'Puerta de enlace', ''],
                    ['dnsPrimary', 'DNS primario', ''],
                    ['dnsSecondary', 'DNS secundario', ''],
                    ['lanAddress', 'IP LAN', ''],
                    ['addressPool', 'Pool de IP / VLAN', ''],
                    ['circuitId', 'ID de circuito / enlace', ''],
                    ['additionalIdentifier', 'Identificador adicional', ''],
                  ] as const).map(([key, label, placeholder]) => (
                    <div className="field" key={key}>
                      <label>{label}</label>
                      <input
                        value={techService[key]}
                        placeholder={placeholder}
                        onChange={(e) => {
                          setDirty(true)
                          setServices((prev) => prev.map((row, i) => i === techServiceIndex ? { ...row, [key]: e.target.value } : row))
                        }}
                      />
                    </div>
                  ))}
                  <div className="field full">
                    <label>Detalle técnico adicional</label>
                    <textarea
                      rows={3}
                      value={techService.technicalNotes}
                      onChange={(e) => {
                        setDirty(true)
                        setServices((prev) => prev.map((row, i) => i === techServiceIndex ? { ...row, technicalNotes: e.target.value } : row))
                      }}
                    />
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {step === 3 ? (
            <section className="formsection">
              <div className="sectiontitle">
                <div className="sectionnum">04</div>
                <div>
                  <h3>Contactos y niveles de escalamiento</h3>
                  <p>Registra los canales de atención y responsables para soporte, NOC, comercial y facturación.</p>
                </div>
              </div>
              <div className="subpanelhead">
                <b>Contactos</b>
                <button type="button" className="addlink" onClick={() => { setDirty(true); setContacts((prev) => [...prev, emptyContact()]) }}>＋ Agregar contacto</button>
              </div>
              {contacts.map((contact, index) => (
                <div className="repeater" key={`ct-${index}`}>
                  <div className="subpanelhead">
                    <b>Contacto {String(index + 1).padStart(2, '0')}</b>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <label style={{ fontSize: 11, display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          type="checkbox"
                          checked={contact.isPrimary}
                          onChange={(e) => {
                            setDirty(true)
                            setContacts((prev) => prev.map((row, i) => ({ ...row, isPrimary: i === index ? e.target.checked : e.target.checked ? false : row.isPrimary })))
                          }}
                        />
                        Principal
                      </label>
                      {contacts.length > 1 ? (
                        <button type="button" className="remove" onClick={() => { setDirty(true); setContacts((prev) => prev.filter((_, i) => i !== index)) }}>Quitar</button>
                      ) : null}
                    </div>
                  </div>
                  <div className="formgrid">
                    <div className="field">
                      <label>Nivel de atención</label>
                      <select value={contact.level} onChange={(e) => { setDirty(true); setContacts((prev) => prev.map((row, i) => i === index ? { ...row, level: e.target.value } : row)) }}>
                        <option value="0">Nivel 0 – Mesa de ayuda</option>
                        <option value="1">Nivel 1</option>
                        <option value="2">Nivel 2</option>
                        <option value="3">Nivel 3</option>
                        <option value="4">Nivel 4</option>
                        <option value="5">Comercial</option>
                        <option value="6">Facturación</option>
                        <option value="7">NOC</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>Nombre del responsable</label>
                      <input value={contact.name} onChange={(e) => { setDirty(true); setContacts((prev) => prev.map((row, i) => i === index ? { ...row, name: e.target.value } : row)) }} />
                    </div>
                    <div className="field">
                      <label>Área / cargo</label>
                      <input value={contact.role} onChange={(e) => { setDirty(true); setContacts((prev) => prev.map((row, i) => i === index ? { ...row, role: e.target.value } : row)) }} />
                    </div>
                    <div className="field">
                      <label>Teléfono / móvil</label>
                      <input value={contact.phone} onChange={(e) => { setDirty(true); setContacts((prev) => prev.map((row, i) => i === index ? { ...row, phone: e.target.value } : row)) }} />
                    </div>
                    <div className="field">
                      <label>Correo</label>
                      <input type="email" value={contact.email} onChange={(e) => { setDirty(true); setContacts((prev) => prev.map((row, i) => i === index ? { ...row, email: e.target.value } : row)) }} />
                    </div>
                    <div className="field">
                      <label>Canal alternativo</label>
                      <input value={contact.channel} onChange={(e) => { setDirty(true); setContacts((prev) => prev.map((row, i) => i === index ? { ...row, channel: e.target.value } : row)) }} placeholder="WhatsApp, portal, ticket..." />
                    </div>
                  </div>
                </div>
              ))}
              <div className="field full" style={{ marginTop: 12 }}>
                <label>Horario y procedimiento de atención</label>
                <textarea rows={3} value={form.supportHours} onChange={(e) => updateForm({ supportHours: e.target.value, supportProcedure: e.target.value })} placeholder="Horario, días, central telefónica, portal de tickets..." />
              </div>
            </section>
          ) : null}

          {step === 4 ? (
            <section className="formsection">
              <div className="sectiontitle">
                <div className="sectionnum">05</div>
                <div>
                  <h3>Facturación y medios de pago</h3>
                  <p>Parámetros de facturación y cuentas bancarias del proveedor.</p>
                </div>
              </div>
              <div className="formgrid" style={{ marginBottom: 16 }}>
                <div className="field">
                  <label>Frecuencia</label>
                  <select value={form.billingFrequency} onChange={(e) => updateForm({ billingFrequency: e.target.value })}>
                    <option>Mensual</option>
                    <option>Quincenal</option>
                    <option>Semanal</option>
                    <option>Por consumo</option>
                  </select>
                </div>
                <div className="field">
                  <label>Día de vencimiento</label>
                  <input type="number" min={1} max={31} value={form.dueDay} onChange={(e) => updateForm({ dueDay: e.target.value })} />
                </div>
                <div className="field">
                  <label>Correo para recepción de facturas</label>
                  <input type="email" value={form.invoiceEmail} onChange={(e) => updateForm({ invoiceEmail: e.target.value })} />
                </div>
                <div className="field">
                  <label>Referencia de pago / código</label>
                  <input value={form.paymentReference} onChange={(e) => updateForm({ paymentReference: e.target.value })} />
                </div>
              </div>
              {canBank ? (
                <>
                  <div className="subpanelhead">
                    <b>Cuentas bancarias</b>
                    <button type="button" className="addlink" onClick={() => { setDirty(true); setBanks((prev) => [...prev, emptyBank()]) }}>＋ Agregar cuenta</button>
                  </div>
                  {banks.length === 0 ? <p className="hint">Puede agregar cuentas ahora o más adelante. Los números no se muestran en listados generales.</p> : null}
                  {banks.map((bank, index) => (
                    <div className="repeater" key={`bk-${index}`}>
                      <div className="subpanelhead">
                        <b>Cuenta {String(index + 1).padStart(2, '0')}</b>
                        <button type="button" className="remove" onClick={() => { setDirty(true); setBanks((prev) => prev.filter((_, i) => i !== index)) }}>Quitar</button>
                      </div>
                      <div className="formgrid">
                        <div className="field">
                          <label>Banco</label>
                          <select value={bank.bankName} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, bankName: e.target.value } : row)) }}>
                            <option>BCP</option>
                            <option>BBVA</option>
                            <option>Scotiabank</option>
                            <option>Interbank</option>
                            <option>Otro</option>
                          </select>
                        </div>
                        <div className="field">
                          <label>Moneda</label>
                          <select value={bank.currency} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, currency: e.target.value } : row)) }}>
                            <option value="PEN">PEN</option>
                            <option value="USD">USD</option>
                          </select>
                        </div>
                        <div className="field">
                          <label>Tipo de cuenta</label>
                          <select value={bank.accountType} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, accountType: e.target.value } : row)) }}>
                            <option value="corriente">Corriente</option>
                            <option value="ahorros">Ahorros</option>
                          </select>
                        </div>
                        <div className="field">
                          <label>Número de cuenta</label>
                          <input value={bank.accountNumber} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, accountNumber: e.target.value } : row)) }} />
                        </div>
                        <div className="field">
                          <label>CCI</label>
                          <input value={bank.cci} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, cci: e.target.value } : row)) }} />
                        </div>
                        <div className="field">
                          <label>Titular</label>
                          <input value={bank.holderName} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, holderName: e.target.value } : row)) }} placeholder={form.legalName} />
                        </div>
                        <div className="field">
                          <label>SWIFT</label>
                          <input value={bank.swift} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, swift: e.target.value } : row)) }} />
                        </div>
                        <div className="field full">
                          <label>Instrucciones de pago</label>
                          <textarea rows={2} value={bank.paymentInstructions} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, paymentInstructions: e.target.value } : row)) }} />
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <p className="hint">No tiene permiso para registrar cuentas bancarias en este momento.</p>
              )}
            </section>
          ) : null}

          {step === 5 ? (
            <section className="formsection">
              <div className="sectiontitle">
                <div className="sectionnum">06</div>
                <div>
                  <h3>Estado, control y observaciones</h3>
                  <p>Información administrativa para mantener la ficha actualizada y auditable.</p>
                </div>
              </div>
              <div className="formgrid">
                <div className="field">
                  <label>Estado del proveedor</label>
                  <select value={form.status} onChange={(e) => updateForm({ status: e.target.value })}>
                    <option value="ACTIVE">Activo</option>
                    <option value="INACTIVE">Inactivo</option>
                    <option value="EVALUATION">En evaluación</option>
                    <option value="BLOCKED">Bloqueado</option>
                  </select>
                </div>
                <div className="field full">
                  <label>Observaciones administrativas</label>
                  <textarea rows={4} value={form.notes} onChange={(e) => updateForm({ notes: e.target.value })} placeholder="Renovaciones, incidencias, acuerdos, solicitudes de baja..." />
                </div>
              </div>
              <div className="hint">La trazabilidad de creación, modificación, estado y datos bancarios se registra automáticamente en el servidor.</div>
            </section>
          ) : null}
        </div>

        <div className="modalfoot">
          <button type="button" className="btn" onClick={requestClose} disabled={saving}>Cancelar</button>
          <div className="footright">
            {step > 0 ? <button type="button" className="btn" disabled={saving} onClick={() => goStep(step - 1)}>Anterior</button> : null}
            {step < 5 ? (
              <button type="button" className="btn primary" disabled={saving} onClick={() => goStep(step + 1)}>Continuar</button>
            ) : (
              <button type="button" className="btn primary" disabled={saving} onClick={() => void save()}>
                {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Guardar proveedor'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
