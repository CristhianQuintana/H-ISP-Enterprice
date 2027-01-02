import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import { ApiError } from '../../services/api/api-error.ts'
import type { SessionState } from '../session/session.tsx'
import { tx } from '../../shared/i18n/i18n.tsx'
import {
  accountError,
  amountError,
  cciError,
  cidrError,
  dateError,
  dateOrderError,
  dueDayError,
  emailError,
  ipError,
  maskError,
  phoneError,
  rucError,
  swiftError,
  textError,
  type FieldErrors,
} from './supplier-register-rules.ts'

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

function Field({
  id,
  label,
  required,
  error,
  hint,
  className,
  children,
}: {
  id: string
  label: string
  required?: boolean
  error?: string
  hint?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`field${className ? ` ${className}` : ''}${error ? ' invalid' : ''}`}>
      <label htmlFor={id}>{label}{required ? <> <em>*</em></> : null}</label>
      {children}
      {hint && !error ? <small className="hint">{hint}</small> : null}
      {error ? <small className="field-error">{error}</small> : null}
    </div>
  )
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
  const { ask, dialog } = useConfirmDialog()
  const bodyRef = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(Math.min(Math.max(initialStep, 0), 5))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempted, setAttempted] = useState<Record<number, boolean>>({})
  const [sunatStatus, setSunatStatus] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)
  const [lookingUp, setLookingUp] = useState(false)
  const [techServiceIndex, setTechServiceIndex] = useState(0)

  const [form, setForm] = useState({
    companyId: initialDetail?.companyId || session.companies[0]?.companyId || '',
    taxId: initialDetail?.taxId || '',
    legalName: initialDetail?.legalName || '',
    tradeName: initialDetail?.tradeName || '',
    personType: initialDetail?.personType || tx('Persona jurídica'),
    address: initialDetail?.address || '',
    countryCode: initialDetail?.countryCode || 'PE',
    email: initialDetail?.email || '',
    phone: initialDetail?.phone || '',
    contactName: initialDetail?.contactName || '',
    notes: initialDetail?.notes || '',
    status: initialDetail?.status || 'ACTIVE',
    billingFrequency: initialDetail?.billingFrequency || tx('Mensual'),
    dueDay: initialDetail?.dueDay != null ? String(initialDetail.dueDay) : editing ? '' : '15',
    invoiceEmail: initialDetail?.invoiceEmail || '',
    paymentReference: initialDetail?.paymentReference || '',
    supportHours: initialDetail?.supportHours || '',
    supportProcedure: initialDetail?.supportProcedure || '',
  })
  const [services, setServices] = useState<ServiceDraft[]>(() => {
    const rows = (initialDetail?.services ?? []).map((item) => ({
      ...emptyService(),
      name: String(item.name ?? ''),
      serviceType: String(item.serviceType ?? tx('Otro')),
      capacity: String(item.capacity ?? ''),
      status: String(item.status ?? tx('Activado')),
      contractNumber: String(item.contractNumber ?? ''),
      contractDate: String(item.contractDate ?? '').slice(0, 10),
      startedOn: String(item.startedOn ?? '').slice(0, 10),
      installationAmount: String(item.installationAmount ?? ''),
      amount: String(item.amount ?? ''),
      currency: String(item.currency ?? 'USD'),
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

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') void
  requestClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const progress = useMemo(() => `${Math.min(100, (step / Math.max(STEPS.length - 1, 1)) * 100)}%`, [step])
  const errors = useMemo(
    () => collectErrors(step, form, services, contacts, banks, canBank, Boolean(attempted[step]), techServiceIndex), [step, form, services, contacts, banks, canBank, attempted, techServiceIndex],
  )

  function mark<T>(updater: (prev: T) => T, current: T): T {
    setDirty(true)
    return updater(current)
  }

  function updateForm(patch: Partial<typeof form>) {
    setForm((prev) => mark(() => ({ ...prev, ...patch }), prev))
  }

  function fieldError(id: string) {
    return errors[id]
  }

  async function lookupSunat() {
    const number = form.taxId.replace(/\D/g, '')
    const issue = rucError(number, true)
    if (issue) {
      setAttempted((current) => ({ ...current, 0: true }))
      setSunatStatus({ tone: 'error', text: issue })
      focusField('rucLookup')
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
        text: row.taxStatus ? tx('Consulta exitosa · Estado SUNAT: {v0}. Revise y confirme los datos.', { v0: row.taxStatus }) : tx('Consulta exitosa. Revise y confirme los datos antes de guardar.'),
      })
    } catch (caught) {
      setSunatStatus({ tone: 'error', text: caught instanceof ApiError ? caught.message : tx('No se pudo consultar SUNAT.') })
    } finally {
      setLookingUp(false)
    }
  }

  function focusField(id: string) {
    window.requestAnimationFrame(() => {
      const node = bodyRef.current?.querySelector<HTMLElement>(`#${CSS.escape(id)}`)
      node?.focus()
      node?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  }

  function goStep(next: number) {
    if (next > step) {
      for (let i = step; i < next; i += 1) {
        const issue = firstStepIssue(i, form, services, contacts, banks, canBank, techServiceIndex)
        if (issue) {
          setAttempted((current) => ({ ...current, [i]: true }))
          if (issue.techIndex != null) setTechServiceIndex(issue.techIndex)
          setStep(i)
          setError(null)
          focusField(issue.fieldId)
          return
        }
      }
    }
    setError(null)
    setStep(next)
  }

  async function requestClose() {
    if (dirty && !(await ask({ title: tx('Cambios sin guardar'), body: editing ? tx('Hay cambios sin guardar. ¿Descartar la edición?') : tx('Hay cambios sin guardar. ¿Descartar el registro?'), confirmLabel: tx('Descartar') }))) return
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
      billingFrequency: form.billingFrequency || null,
    }
  }

  async function save() {
    for (let i = 0; i <= 5; i += 1) {
      const issue = firstStepIssue(i, form, services, contacts, banks, canBank, techServiceIndex)
      if (issue) {
        setAttempted((current) => ({ ...current, [i]: true }))
        if (issue.techIndex != null) setTechServiceIndex(issue.techIndex)
        setStep(i)
        setError(null)
        focusField(issue.fieldId)
        return
      }
    }
    setSaving(true)
    setError(null)
    try {
      const general = {
        companyId: form.companyId,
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
        dueDay: form.billingFrequency === 'Mensual' && form.dueDay ? Number(form.dueDay) : null,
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
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar el proveedor.'))
    } finally {
      setSaving(false)
    }
  }

  const techService = services[techServiceIndex] ?? services[0]

  return (
    <div className="modalback" role="dialog" aria-modal="true" aria-labelledby="supplier-modal-title" onClick={(event) => { if (event.target === event.currentTarget) void
  requestClose() }}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modalhead">
          <div>
            <h2 id="supplier-modal-title">{editing ? tx('Editar proveedor') : tx('Registrar nuevo proveedor')}</h2>
            <p>{editing ? tx('Actualiza la ficha sin duplicar el proveedor.') : tx('Completa los datos generales y registra los servicios asociados.')}</p>
          </div>
          <button type="button" className="x" aria-label={tx('Cerrar')} onClick={() => void
  requestClose()}>×</button>
        </div>

        <div className="stepbar" aria-label={tx('Etapas del registro')}>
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

        <div className="modalbody" ref={bodyRef}>
          {error ? <div className="alert error" role="alert">{error}</div> : null}

          {step === 0 ? (
            <section className="formsection">
              <div className="sectiontitle">
                <div className="sectionnum">01</div>
                <div>
                  <h3>{tx('Información general del proveedor')}</h3>
                  <p>{tx('Identificación legal, comercial y empresa contratante.')}</p>
                </div>
              </div>
              <div className="supplier-lookup-card">
                <div className="lookup-copy">
                  <span className="lookup-icon">
                    <img src="/brand/sunat-logo.png" alt="SUNAT" />
                  </span>
                  <div>
                    <b>{tx('Identificación tributaria')}</b>
                    <small>{tx('Ingresa el RUC para consultar la información registrada en SUNAT.')}</small>
                  </div>
                </div>
                <div className="lookup-input-wrap">
                  <label htmlFor="rucLookup">{tx('RUC DEL PROVEEDOR')} <em>*</em></label>
                  <div className="sunatlookup">
                    <input
                      id="rucLookup"
                      inputMode="numeric"
                      maxLength={11}
                      placeholder={tx('11 dígitos')}
                      aria-invalid={Boolean(fieldError('rucLookup'))}
                      value={form.taxId}
                      onChange={(event) => updateForm({ taxId: event.target.value.replace(/\D/g, '').slice(0, 11) })}
                    />
                    <button type="button" className="sunatbtn" disabled={lookingUp} onClick={() => void
  lookupSunat()}>
                      {lookingUp ? tx('Consultando…') : tx('Consultar SUNAT')} <b>↗</b>
                    </button>
                  </div>
                  {fieldError('rucLookup') ? <small className="field-error">{fieldError('rucLookup')}</small> : null}
                </div>
                {sunatStatus ? (
                  <div className={`lookup-status ${sunatStatus.tone}`}>
                    <span className="status-dot" />
                    <span>{sunatStatus.text}</span>
                  </div>
                ) : null}
              </div>
              <div className="formgrid compact-formgrid">
                <Field id="legalName" label={tx('Razón social')} required error={fieldError('legalName')} className="span2">
                  <input id="legalName" maxLength={200} aria-invalid={Boolean(fieldError('legalName'))} value={form.legalName} onChange={(e) => updateForm({ legalName: e.target.value })} placeholder={tx('Se completará con la consulta SUNAT')} />
                </Field>
                <Field id="tradeName" label={tx('Nombre comercial / proveedor')} error={fieldError('tradeName')}>
                  <input id="tradeName" maxLength={200} aria-invalid={Boolean(fieldError('tradeName'))} value={form.tradeName} onChange={(e) => updateForm({ tradeName: e.target.value })} placeholder={tx('Nombre comercial')} />
                </Field>
                <Field id="companyId" label={tx('Empresa contratante')} required error={fieldError('companyId')}>
                  <select id="companyId" aria-invalid={Boolean(fieldError('companyId'))} value={form.companyId} onChange={(e) => updateForm({ companyId: e.target.value })}>
                    {session.companies.map((company) => (
                      <option key={company.companyId} value={company.companyId}>{company.legalName}</option>
                    ))}
                  </select>
                </Field>
                <Field id="personType" label={tx('Tipo de persona')}>
                  <select id="personType" value={form.personType} onChange={(e) => updateForm({ personType: e.target.value })}>
                    <option>{tx('Persona jurídica')}</option>
                    <option>{tx('Persona natural con negocio')}</option>
                  </select>
                </Field>
                <Field id="address" label={tx('Dirección fiscal')} error={fieldError('address')} className="span2">
                  <input id="address" maxLength={500} aria-invalid={Boolean(fieldError('address'))} value={form.address} onChange={(e) => updateForm({ address: e.target.value })} placeholder={tx('Dirección declarada ante SUNAT')} />
                </Field>
                <Field id="countryCode" label={tx('País')}>
                  <select id="countryCode" value={form.countryCode} onChange={(e) => updateForm({ countryCode: e.target.value })}>
                    <option value="PE">{tx('Perú')}</option>
                    <option value="OT">{tx('Otro')}</option>
                  </select>
                </Field>
                <Field id="email" label={tx('Correo principal')} error={fieldError('email')}>
                  <input id="email" type="email" maxLength={254} aria-invalid={Boolean(fieldError('email'))} value={form.email} onChange={(e) => updateForm({ email: e.target.value })} placeholder={tx('contacto@proveedor.com')} />
                </Field>
                <Field id="phone" label={tx('Teléfono principal')} error={fieldError('phone')}>
                  <input id="phone" inputMode="tel" maxLength={30} aria-invalid={Boolean(fieldError('phone'))} value={form.phone} onChange={(e) => updateForm({ phone: e.target.value })} placeholder="+51 999 999 999" />
                </Field>
                <Field id="contactName" label={tx('Contacto comercial')} error={fieldError('contactName')}>
                  <input id="contactName" maxLength={150} aria-invalid={Boolean(fieldError('contactName'))} value={form.contactName} onChange={(e) => updateForm({ contactName: e.target.value })} placeholder={tx('Nombre del contacto')} />
                </Field>
                <Field id="notes" label={tx('Observaciones')} error={fieldError('notes')} className="full">
                  <textarea id="notes" rows={2} maxLength={2000} aria-invalid={Boolean(fieldError('notes'))} value={form.notes} onChange={(e) => updateForm({ notes: e.target.value })} placeholder={tx('Notas relevantes del proveedor...')} />
                </Field>
              </div>
            </section>
          ) : null}

          {step === 1 ? (
            <section className="formsection">
              <div className="sectiontitle">
                <div className="sectionnum">02</div>
                <div>
                  <h3>{tx('Servicios y condiciones contractuales')}</h3>
                  <p>{tx('Un proveedor puede tener varios servicios y contratos. Registra cada servicio por separado.')}</p>
                </div>
              </div>
              <div className="subpanel">
                <div className="subpanelhead">
                  <b>{tx('Servicios contratados')}</b>
                  <button type="button" className="addlink" onClick={() => { setDirty(true); setServices((prev) => [...prev, emptyService()]) }}>{tx('＋ Agregar otro servicio')}</button>
                </div>
                {services.map((service, index) => (
                  <div className="repeater" key={`svc-${index}`}>
                    <div className="subpanelhead">
                      <b>{tx('Servicio contratado')} {String(index + 1).padStart(2, '0')}</b>
                      {services.length > 1 ? (
                        <button type="button" className="remove" onClick={() => {
                          void (async () => {
                          if (service.name || service.capacity) {
                            if (!(await ask({ title: tx('Quitar servicio'), body: tx('¿Quitar este servicio del borrador?'), confirmLabel: tx('Quitar'), tone: 'danger' }))) return
                          }
                          setDirty(true)
                          setServices((prev) => prev.filter((_, i) => i !== index))
                          })()
                        }}>{tx('Quitar')}</button>
                      ) : null}
                    </div>
                    <div className="formgrid">
                      <Field id={`svc-${index}-type`} label={tx('Tipo de servicio')} required error={fieldError(`svc-${index}-type`)}>
                        <select id={`svc-${index}-type`} aria-invalid={Boolean(fieldError(`svc-${index}-type`))} value={service.serviceType} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, serviceType: e.target.value, name: row.name || e.target.value } : row)) }}>
                          <option>{tx('Fibra óptica – línea dedicada')}</option>
                          <option>{tx('Transporte')}</option>
                          <option>{tx('Internet empresarial')}</option>
                          <option>{tx('Internet satelital')}</option>
                          <option>{tx('Contenidos / SDN')}</option>
                          <option>{tx('Software / plataforma')}</option>
                          <option>{tx('Otro')}</option>
                        </select>
                      </Field>
                      <Field id={`svc-${index}-name`} label={tx('Nombre del servicio')} required error={fieldError(`svc-${index}-name`)}>
                        <input id={`svc-${index}-name`} maxLength={160} aria-invalid={Boolean(fieldError(`svc-${index}-name`))} value={service.name} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, name: e.target.value } : row)) }} placeholder={tx('Ej. Fibra óptica · Línea dedicada')} />
                      </Field>
                      <Field id={`svc-${index}-capacity`} label={tx('Capacidad / plan')} error={fieldError(`svc-${index}-capacity`)}>
                        <input id={`svc-${index}-capacity`} maxLength={80} value={service.capacity} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, capacity: e.target.value } : row)) }} placeholder={tx('Ej. 100 Mb, 1 Gb')} />
                      </Field>
                      <Field id={`svc-${index}-status`} label={tx('Estado del servicio')}>
                        <select id={`svc-${index}-status`} value={service.status} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, status: e.target.value } : row)) }}>
                          <option>{tx('Activado')}</option>
                          <option>{tx('En implementación')}</option>
                          <option>{tx('Suspendido')}</option>
                          <option>{tx('Desactivado')}</option>
                        </select>
                      </Field>
                      <Field id={`svc-${index}-contract`} label={tx('Número de contrato')} error={fieldError(`svc-${index}-contract`)}>
                        <input id={`svc-${index}-contract`} maxLength={60} value={service.contractNumber} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, contractNumber: e.target.value } : row)) }} />
                      </Field>
                      <Field id={tx('svc-{v0}-contractDate', { v0: index })} label={tx('Fecha de contrato')} error={fieldError(tx('svc-{v0}-contractDate', { v0: index }))}>
                        <input id={tx('svc-{v0}-contractDate', { v0: index })} type="date" aria-invalid={Boolean(fieldError(tx('svc-{v0}-contractDate', { v0: index })))} value={service.contractDate} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, contractDate: e.target.value } : row)) }} />
                      </Field>
                      <Field id={tx('svc-{v0}-startedOn', { v0: index })} label={tx('Fecha de activación')} error={fieldError(tx('svc-{v0}-startedOn', { v0: index }))}>
                        <input id={tx('svc-{v0}-startedOn', { v0: index })} type="date" aria-invalid={Boolean(fieldError(tx('svc-{v0}-startedOn', { v0: index })))} value={service.startedOn} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, startedOn: e.target.value } : row)) }} />
                      </Field>
                      <Field id={`svc-${index}-install`} label={tx('Costo de instalación')} error={fieldError(`svc-${index}-install`)}>
                        <input id={`svc-${index}-install`} inputMode="decimal" aria-invalid={Boolean(fieldError(`svc-${index}-install`))} value={service.installationAmount} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, installationAmount: e.target.value } : row)) }} placeholder="0.00" />
                      </Field>
                      <Field id={`svc-${index}-amount`} label={tx('Costo de renta / mensualidad')} error={fieldError(`svc-${index}-amount`)}>
                        <input id={`svc-${index}-amount`} inputMode="decimal" aria-invalid={Boolean(fieldError(`svc-${index}-amount`))} value={service.amount} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, amount: e.target.value } : row)) }} placeholder="0.00" />
                      </Field>
                      <Field id={`svc-${index}-currency`} label={tx('Moneda')}>
                        <select id={`svc-${index}-currency`} value={service.currency} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, currency: e.target.value } : row)) }}>
                          <option value="USD">{tx('Dólares (USD)')}</option>
                          <option value="PEN">{tx('Soles (PEN)')}</option>
                        </select>
                      </Field>
                      <Field id={`svc-${index}-address`} label={tx('Dirección / sede del servicio')} error={fieldError(`svc-${index}-address`)} className="span2">
                        <input id={`svc-${index}-address`} maxLength={500} value={service.serviceAddress} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, serviceAddress: e.target.value } : row)) }} />
                      </Field>
                      <Field id={`svc-${index}-identifier`} label={tx('ID de servicio / referencia')} error={fieldError(`svc-${index}-identifier`)}>
                        <input id={`svc-${index}-identifier`} maxLength={80} value={service.serviceIdentifier} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, serviceIdentifier: e.target.value } : row)) }} />
                      </Field>
                      <Field id={`svc-${index}-description`} label={tx('Descripción')} error={fieldError(`svc-${index}-description`)} className="full">
                        <textarea id={`svc-${index}-description`} rows={2} maxLength={2000} value={service.description} onChange={(e) => { setDirty(true); setServices((prev) => prev.map((row, i) => i === index ? { ...row, description: e.target.value } : row)) }} />
                      </Field>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hint">{tx('La ficha del proveedor se registra una sola vez. Los servicios, contratos, sedes y condiciones económicas se gestionan como registros relacionados.')}</div>
            </section>
          ) : null}

          {step === 2 ? (
            <section className="formsection">
              <div className="sectiontitle">
                <div className="sectionnum">03</div>
                <div>
                  <h3>{tx('Configuración técnica y direccionamiento IP')}</h3>
                  <p>{tx('Datos de conectividad asociados al servicio seleccionado. No todos los proveedores requieren esta sección.')}</p>
                </div>
              </div>
              {services.length > 1 ? (
                <div className="field" style={{ marginBottom: 14 }}>
                  <label htmlFor="tech-service">{tx('Servicio asociado')}</label>
                  <select id="tech-service" value={techServiceIndex} onChange={(e) => setTechServiceIndex(Number(e.target.value))}>
                    {services.map((item, index) => (
                      <option key={`tech-${index}`} value={index}>{item.name || tx('Servicio {v0}', { v0: index + 1 })}</option>
                    ))}
                  </select>
                </div>
              ) : null}
              {techService ? (
                <div className="formgrid">
                  {([
                    ['assignedCidr', tx('IP asignadas / subred'), '38.43.140.200/29'],
                    ['subnetMask', tx('Máscara de subred'), '255.255.255.248'],
                    ['gateway', tx('Puerta de enlace'), ''],
                    ['dnsPrimary', tx('DNS primario'), ''],
                    ['dnsSecondary', tx('DNS secundario'), ''],
                    ['lanAddress', tx('IP LAN'), ''],
                    ['addressPool', tx('Pool de IP / VLAN'), ''],
                    ['circuitId', tx('ID de circuito / enlace'), ''],
                    ['additionalIdentifier', tx('Identificador adicional'), ''],
                  ] as const).map(([key, label, placeholder]) => (
                    <Field key={key} id={`tech-${key}`} label={label} error={fieldError(`tech-${key}`)}>
                      <input
                        id={`tech-${key}`}
                        value={techService[key]}
                        placeholder={placeholder}
                        aria-invalid={Boolean(fieldError(`tech-${key}`))}
                        onChange={(e) => {
                          setDirty(true)
                          setServices((prev) => prev.map((row, i) => i === techServiceIndex ? { ...row, [key]: e.target.value } : row))
                        }}
                      />
                    </Field>
                  ))}
                  <Field id="tech-notes" label={tx('Detalle técnico adicional')} error={fieldError('tech-notes')} className="full">
                    <textarea
                      id="tech-notes"
                      rows={3}
                      maxLength={2000}
                      value={techService.technicalNotes}
                      onChange={(e) => {
                        setDirty(true)
                        setServices((prev) => prev.map((row, i) => i === techServiceIndex ? { ...row, technicalNotes: e.target.value } : row))
                      }}
                    />
                  </Field>
                </div>
              ) : null}
            </section>
          ) : null}

          {step === 3 ? (
            <section className="formsection">
              <div className="sectiontitle">
                <div className="sectionnum">04</div>
                <div>
                  <h3>{tx('Contactos y niveles de escalamiento')}</h3>
                  <p>{tx('Registra los canales de atención y responsables para soporte, NOC, comercial y facturación.')}</p>
                </div>
              </div>
              <div className="subpanelhead">
                <b>{tx('Contactos')}</b>
                <button type="button" className="addlink" onClick={() => { setDirty(true); setContacts((prev) => [...prev, emptyContact()]) }}>{tx('＋ Agregar contacto')}</button>
              </div>
              {contacts.map((contact, index) => (
                <div className="repeater" key={`ct-${index}`}>
                  <div className="subpanelhead">
                    <b>{tx('Contacto')} {String(index + 1).padStart(2, '0')}</b>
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
                        {tx('Principal')}
                      </label>
                      {contacts.length > 1 ? (
                        <button type="button" className="remove" onClick={() => { setDirty(true); setContacts((prev) => prev.filter((_, i) => i !== index)) }}>{tx('Quitar')}</button>
                      ) : null}
                    </div>
                  </div>
                  <div className="formgrid">
                    <Field id={`ct-${index}-level`} label={tx('Nivel de atención')}>
                      <select id={`ct-${index}-level`} value={contact.level} onChange={(e) => { setDirty(true); setContacts((prev) => prev.map((row, i) => i === index ? { ...row, level: e.target.value } : row)) }}>
                        <option value="0">{tx('Nivel 0 – Mesa de ayuda')}</option>
                        <option value="1">{tx('Nivel 1')}</option>
                        <option value="2">{tx('Nivel 2')}</option>
                        <option value="3">{tx('Nivel 3')}</option>
                        <option value="4">{tx('Nivel 4')}</option>
                        <option value="5">{tx('Comercial')}</option>
                        <option value="6">{tx('Facturación')}</option>
                        <option value="7">NOC</option>
                      </select>
                    </Field>
                    <Field id={`ct-${index}-name`} label={tx('Nombre del responsable')} error={fieldError(`ct-${index}-name`)}>
                      <input id={`ct-${index}-name`} maxLength={150} aria-invalid={Boolean(fieldError(`ct-${index}-name`))} value={contact.name} onChange={(e) => { setDirty(true); setContacts((prev) => prev.map((row, i) => i === index ? { ...row, name: e.target.value } : row)) }} />
                    </Field>
                    <Field id={`ct-${index}-role`} label={tx('Área / cargo')} error={fieldError(`ct-${index}-role`)}>
                      <input id={`ct-${index}-role`} maxLength={80} value={contact.role} onChange={(e) => { setDirty(true); setContacts((prev) => prev.map((row, i) => i === index ? { ...row, role: e.target.value } : row)) }} />
                    </Field>
                    <Field id={`ct-${index}-phone`} label={tx('Teléfono / móvil')} error={fieldError(`ct-${index}-phone`)}>
                      <input id={`ct-${index}-phone`} inputMode="tel" maxLength={30} aria-invalid={Boolean(fieldError(`ct-${index}-phone`))} value={contact.phone} onChange={(e) => { setDirty(true); setContacts((prev) => prev.map((row, i) => i === index ? { ...row, phone: e.target.value } : row)) }} />
                    </Field>
                    <Field id={`ct-${index}-email`} label={tx('Correo')} error={fieldError(`ct-${index}-email`)}>
                      <input id={`ct-${index}-email`} type="email" maxLength={254} aria-invalid={Boolean(fieldError(`ct-${index}-email`))} value={contact.email} onChange={(e) => { setDirty(true); setContacts((prev) => prev.map((row, i) => i === index ? { ...row, email: e.target.value } : row)) }} />
                    </Field>
                    <Field id={`ct-${index}-channel`} label={tx('Canal alternativo')} error={fieldError(`ct-${index}-channel`)}>
                      <input id={`ct-${index}-channel`} maxLength={40} value={contact.channel} onChange={(e) => { setDirty(true); setContacts((prev) => prev.map((row, i) => i === index ? { ...row, channel: e.target.value } : row)) }} placeholder={tx('WhatsApp, portal, ticket...')} />
                    </Field>
                  </div>
                </div>
              ))}
              <Field id="supportHours" label={tx('Horario y procedimiento de atención')} error={fieldError('supportHours')} className="full">
                <textarea id="supportHours" rows={3} maxLength={2000} value={form.supportHours} onChange={(e) => updateForm({ supportHours: e.target.value, supportProcedure: e.target.value })} placeholder={tx('Horario, días, central telefónica, portal de tickets...')} />
              </Field>
            </section>
          ) : null}

          {step === 4 ? (
            <section className="formsection">
              <div className="sectiontitle">
                <div className="sectionnum">05</div>
                <div>
                  <h3>{tx('Facturación y medios de pago')}</h3>
                  <p>{tx('Parámetros de facturación y cuentas bancarias del proveedor.')}</p>
                </div>
              </div>
              <div className="formgrid" style={{ marginBottom: 16 }}>
                <Field id="billingFrequency" label={tx('Frecuencia de facturación')} required error={fieldError('billingFrequency')}>
                  <select id="billingFrequency" aria-invalid={Boolean(fieldError('billingFrequency'))} value={form.billingFrequency} onChange={(e) => updateForm({ billingFrequency: e.target.value, dueDay: e.target.value === 'Mensual' ? (form.dueDay || '15') : '' })}>
                    <option>{tx('Mensual')}</option>
                    <option>{tx('Quincenal')}</option>
                    <option>{tx('Semanal')}</option>
                    <option>{tx('Por consumo')}</option>
                  </select>
                </Field>
                {form.billingFrequency === 'Mensual' ? (
                  <Field id="dueDay" label={tx('Día de vencimiento')} required error={fieldError('dueDay')} hint={tx('Día del mes en que vence el pago')}>
                    <input
                      id="dueDay"
                      inputMode="numeric"
                      maxLength={2}
                      aria-invalid={Boolean(fieldError('dueDay'))}
                      value={form.dueDay}
                      onChange={(e) => updateForm({ dueDay: e.target.value.replace(/\D/g, '').slice(0, 2) })}
                    />
                  </Field>
                ) : (
                  <div className="field">
                    <label>{tx('Día de vencimiento')}</label>
                    <input value="" readOnly placeholder={tx('No aplica a esta frecuencia')} />
                    <small className="hint">{tx('El día del mes solo aplica cuando la frecuencia es mensual.')}</small>
                  </div>
                )}
                <Field id="invoiceEmail" label={tx('Correo para recepción de facturas')} error={fieldError('invoiceEmail')}>
                  <input id="invoiceEmail" type="email" maxLength={254} aria-invalid={Boolean(fieldError('invoiceEmail'))} value={form.invoiceEmail} onChange={(e) => updateForm({ invoiceEmail: e.target.value })} />
                </Field>
                <Field id="paymentReference" label={tx('Referencia de pago / código')} error={fieldError('paymentReference')}>
                  <input id="paymentReference" maxLength={120} value={form.paymentReference} onChange={(e) => updateForm({ paymentReference: e.target.value })} />
                </Field>
              </div>
              {canBank ? (
                <>
                  <div className="subpanelhead">
                    <b>{tx('Cuentas bancarias')}</b>
                    <button type="button" className="addlink" onClick={() => { setDirty(true); setBanks((prev) => [...prev, emptyBank()]) }}>{tx('＋ Agregar cuenta')}</button>
                  </div>
                  {banks.length === 0 ? <p className="hint">{tx('Puede agregar cuentas ahora o más adelante. Los números no se muestran en listados generales.')}</p> : null}
                  {banks.map((bank, index) => (
                    <div className="repeater" key={`bk-${index}`}>
                      <div className="subpanelhead">
                        <b>{tx('Cuenta')} {String(index + 1).padStart(2, '0')}</b>
                        <button type="button" className="remove" onClick={() => { setDirty(true); setBanks((prev) => prev.filter((_, i) => i !== index)) }}>{tx('Quitar')}</button>
                      </div>
                      <div className="formgrid">
                        <Field id={`bk-${index}-bank`} label={tx('Banco')}>
                          <select id={`bk-${index}-bank`} value={bank.bankName} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, bankName: e.target.value } : row)) }}>
                            <option>BCP</option>
                            <option>BBVA</option>
                            <option>{tx('Scotiabank')}</option>
                            <option>{tx('Interbank')}</option>
                            <option>{tx('Otro')}</option>
                          </select>
                        </Field>
                        <Field id={`bk-${index}-currency`} label={tx('Moneda')}>
                          <select id={`bk-${index}-currency`} value={bank.currency} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, currency: e.target.value } : row)) }}>
                            <option value="PEN">PEN</option>
                            <option value="USD">USD</option>
                          </select>
                        </Field>
                        <Field id={`bk-${index}-type`} label={tx('Tipo de cuenta')}>
                          <select id={`bk-${index}-type`} value={bank.accountType} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, accountType: e.target.value } : row)) }}>
                            <option value="corriente">{tx('Corriente')}</option>
                            <option value="ahorros">{tx('Ahorros')}</option>
                          </select>
                        </Field>
                        <Field id={`bk-${index}-account`} label={tx('Número de cuenta')} error={fieldError(`bk-${index}-account`)}>
                          <input id={`bk-${index}-account`} inputMode="numeric" aria-invalid={Boolean(fieldError(`bk-${index}-account`))} value={bank.accountNumber} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, accountNumber: e.target.value.replace(/[^\d\s]/g, '') } : row)) }} />
                        </Field>
                        <Field id={`bk-${index}-cci`} label="CCI" error={fieldError(`bk-${index}-cci`)}>
                          <input id={`bk-${index}-cci`} inputMode="numeric" maxLength={20} aria-invalid={Boolean(fieldError(`bk-${index}-cci`))} value={bank.cci} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, cci: e.target.value.replace(/\D/g, '').slice(0, 20) } : row)) }} />
                        </Field>
                        <Field id={`bk-${index}-holder`} label={tx('Titular')} error={fieldError(`bk-${index}-holder`)}>
                          <input id={`bk-${index}-holder`} maxLength={200} aria-invalid={Boolean(fieldError(`bk-${index}-holder`))} value={bank.holderName} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, holderName: e.target.value } : row)) }} placeholder={form.legalName} />
                        </Field>
                        <Field id={`bk-${index}-swift`} label="SWIFT" error={fieldError(`bk-${index}-swift`)}>
                          <input id={`bk-${index}-swift`} maxLength={11} aria-invalid={Boolean(fieldError(`bk-${index}-swift`))} value={bank.swift} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, swift: e.target.value.toUpperCase() } : row)) }} />
                        </Field>
                        <Field id={`bk-${index}-instructions`} label={tx('Instrucciones de pago')} error={fieldError(`bk-${index}-instructions`)} className="full">
                          <textarea id={`bk-${index}-instructions`} rows={2} maxLength={2000} value={bank.paymentInstructions} onChange={(e) => { setDirty(true); setBanks((prev) => prev.map((row, i) => i === index ? { ...row, paymentInstructions: e.target.value } : row)) }} />
                        </Field>
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <p className="hint">{tx('No tiene permiso para registrar cuentas bancarias en este momento.')}</p>
              )}
            </section>
          ) : null}

          {step === 5 ? (
            <section className="formsection">
              <div className="sectiontitle">
                <div className="sectionnum">06</div>
                <div>
                  <h3>{tx('Estado, control y observaciones')}</h3>
                  <p>{tx('Información administrativa para mantener la ficha actualizada y auditable.')}</p>
                </div>
              </div>
              <div className="formgrid">
                <Field id="status" label={tx('Estado del proveedor')}>
                  <select id="status" value={form.status} onChange={(e) => updateForm({ status: e.target.value })}>
                    <option value="ACTIVE">{tx('Activo')}</option>
                    <option value="INACTIVE">{tx('Inactivo')}</option>
                    <option value="EVALUATION">{tx('En evaluación')}</option>
                    <option value="BLOCKED">{tx('Bloqueado')}</option>
                  </select>
                </Field>
                <Field id="admin-notes" label={tx('Observaciones administrativas')} error={fieldError('admin-notes')} className="full">
                  <textarea id="admin-notes" rows={4} maxLength={2000} value={form.notes} onChange={(e) => updateForm({ notes: e.target.value })} placeholder={tx('Renovaciones, incidencias, acuerdos, solicitudes de baja...')} />
                </Field>
              </div>
              <div className="hint">{tx('La trazabilidad de creación, modificación, estado y datos bancarios se registra automáticamente en el servidor.')}</div>
            </section>
          ) : null}
        </div>

        <div className="modalfoot">
          <button type="button" className="btn" onClick={() => void
  requestClose()} disabled={saving}>{tx('Cancelar')}</button>
          <div className="footright">
            {step > 0 ? <button type="button" className="btn" disabled={saving} onClick={() => goStep(step - 1)}>{tx('Anterior')}</button> : null}
            {step < 5 ? (
              <button type="button" className="btn primary" disabled={saving} onClick={() => goStep(step + 1)}>{tx('Continuar')}</button>
            ) : (
              <button type="button" className="btn primary" disabled={saving} onClick={() => void
  save()}>
                {saving ? tx('Guardando…') : editing ? tx('Guardar cambios') : tx('Guardar proveedor')}
              </button>
            )}
          </div>
        </div>
      </div>
      {dialog}
    </div>
  )
}

function collectErrors(
  step: number,
  form: {
    companyId: string
    taxId: string
    legalName: string
    tradeName: string
    address: string
    countryCode: string
    email: string
    phone: string
    contactName: string
    notes: string
    billingFrequency: string
    dueDay: string
    invoiceEmail: string
    paymentReference: string
    supportHours: string
  },
  services: ServiceDraft[],
  contacts: ContactDraft[],
  banks: BankDraft[],
  canBank: boolean,
  attempted: boolean,
  techServiceIndex = 0,
): FieldErrors {
  const errors: FieldErrors = {}
  const put = (id: string, message: string | null) => { if (message) errors[id] = message }

  if (step === 0) {
    put('rucLookup', rucError(form.taxId, attempted))
    put('legalName', textError(form.legalName, 200, 'La razón social', attempted))
    put('tradeName', textError(form.tradeName, 200, 'El nombre comercial'))
    if (attempted && !form.companyId) errors.companyId = 'Seleccione la empresa contratante.'
    put('address', textError(form.address, 500, 'La dirección fiscal'))
    put('email', emailError(form.email))
    put('phone', phoneError(form.phone, form.countryCode))
    put('contactName', textError(form.contactName, 150, 'El contacto comercial'))
    put('notes', textError(form.notes, 2000, 'Las observaciones'))
  }

  if (step === 1) {
    services.forEach((item, index) => {
      const started = Boolean(item.name.trim() || item.capacity.trim() || item.contractNumber.trim() || item.amount.trim() || item.installationAmount.trim() || item.contractDate || item.startedOn)
      put(`svc-${index}-name`, textError(item.name, 160, 'El nombre del servicio', attempted && (started || services.length === 1)))
      if (attempted && (started || services.length === 1) && !item.serviceType) errors[`svc-${index}-type`] = 'Seleccione el tipo de servicio.'
      put(`svc-${index}-capacity`, textError(item.capacity, 80, 'La capacidad'))
      put(`svc-${index}-contract`, textError(item.contractNumber, 60, 'El número de contrato'))
      put(tx('svc-{v0}-contractDate', { v0: index }), dateError(item.contractDate))
      put(tx('svc-{v0}-startedOn', { v0: index }), dateError(item.startedOn) || dateOrderError(item.contractDate, item.startedOn))
      put(`svc-${index}-install`, amountError(item.installationAmount, 'El costo de instalación'))
      put(`svc-${index}-amount`, amountError(item.amount, 'El costo de renta'))
      put(`svc-${index}-address`, textError(item.serviceAddress, 500, 'La dirección del servicio'))
      put(`svc-${index}-identifier`, textError(item.serviceIdentifier, 80, 'El identificador del servicio'))
      put(`svc-${index}-description`, textError(item.description, 2000, 'La descripción'))
    })
  }

  if (step === 2) {
    const item = services[techServiceIndex] ?? services[0]
    if (item) {
      put('tech-assignedCidr', cidrError(item.assignedCidr))
      put('tech-subnetMask', maskError(item.subnetMask))
      put('tech-gateway', ipError(item.gateway, 'La puerta de enlace'))
      put('tech-dnsPrimary', ipError(item.dnsPrimary, 'El DNS primario'))
      put('tech-dnsSecondary', ipError(item.dnsSecondary, 'El DNS secundario'))
      put('tech-lanAddress', ipError(item.lanAddress, 'La IP LAN'))
      put('tech-circuitId', textError(item.circuitId, 80, 'El ID de circuito'))
      put('tech-additionalIdentifier', textError(item.additionalIdentifier, 80, 'El identificador adicional'))
      put('tech-notes', textError(item.technicalNotes, 2000, 'El detalle técnico'))
    }
  }

  if (step === 3) {
    contacts.forEach((item, index) => {
      const started = Boolean(item.name.trim() || item.role.trim() || item.phone.trim() || item.email.trim() || item.channel.trim())
      put(`ct-${index}-name`, textError(item.name, 150, 'El nombre del responsable', attempted && started))
      put(`ct-${index}-role`, textError(item.role, 80, 'El área o cargo'))
      put(`ct-${index}-phone`, phoneError(item.phone, form.countryCode))
      put(`ct-${index}-email`, emailError(item.email))
      put(`ct-${index}-channel`, textError(item.channel, 40, 'El canal alternativo'))
    })
    put('supportHours', textError(form.supportHours, 2000, 'El horario de atención'))
  }

  if (step === 4) {
    if (attempted && !form.billingFrequency) errors.billingFrequency = 'Seleccione la frecuencia de facturación.'
    put('dueDay', dueDayError(form.dueDay, form.billingFrequency, attempted))
    put('invoiceEmail', emailError(form.invoiceEmail))
    put('paymentReference', textError(form.paymentReference, 120, 'La referencia de pago'))
    if (canBank) {
      banks.forEach((item, index) => {
        const started = Boolean(item.accountNumber.trim() || item.cci.trim() || item.holderName.trim() || item.swift.trim())
        if (started || item.accountNumber.trim()) {
          put(`bk-${index}-account`, item.accountNumber.trim() ? accountError(item.accountNumber) : attempted ? tx('Indique el número de cuenta.') : null)
          if (attempted && item.accountNumber.trim() && !item.holderName.trim()) errors[`bk-${index}-holder`] = 'Indique el titular de la cuenta.'
        }
        put(`bk-${index}-cci`, cciError(item.cci))
        put(`bk-${index}-swift`, swiftError(item.swift))
        put(`bk-${index}-instructions`, textError(item.paymentInstructions, 2000, 'Las instrucciones de pago'))
      })
    }
  }

  if (step === 5) {
    put('admin-notes', textError(form.notes, 2000, 'Las observaciones administrativas'))
  }

  return errors
}

function firstStepIssue(
  step: number,
  form: Parameters<typeof collectErrors>[1],
  services: ServiceDraft[],
  contacts: ContactDraft[],
  banks: BankDraft[],
  canBank: boolean,
  techServiceIndex: number,
): { fieldId: string; techIndex?: number } | null {
  if (step === 2) {
    for (let index = 0; index < services.length; index += 1) {
      const stepErrors = collectErrors(2, form, services, contacts, banks, canBank, true, index)
      const first = Object.keys(stepErrors)[0]
      if (first)
  return { fieldId: first, techIndex: index }
    }
    return null
  }
  const stepErrors = collectErrors(step, form, services, contacts, banks, canBank, true, techServiceIndex)
  const first = Object.keys(stepErrors)[0]
  return first ? { fieldId: first } : null
}
