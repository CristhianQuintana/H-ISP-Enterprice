import { useEffect, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { tx } from '../../shared/i18n/i18n.tsx'

export interface ServiceRecord {
  id: string
  name: string
  serviceType: string | null
  technology: string | null
  capacity: string | null
  capacityUnit: string | null
  planName: string | null
  nodeName: string | null
  distributionBox: string | null
  agreement: string | null
  currency: string | null
  installationPrice: string | null
  rentPrice: string | null
  contractDocumentType: string | null
  contractNumber: string | null
  contractDate: string | null
  serviceOrderReference: string | null
  serviceOrderDate: string | null
  validFrom: string | null
  validUntil: string | null
  activatedOn: string | null
  deactivatedOn: string | null
  recordedStatus: string | null
  installationBusinessDays: number | string | null
  equipmentDeliveryMode: string | null
  equipmentDescription: string | null
  technicianName: string | null
  iptvEnabled?: boolean
  iptvNote: string | null
  equipmentIp: string | null
  hasEquipmentSecret?: boolean
  remittanceReference: string | null
  recordReference: string | null
  observations: string | null
}

interface ChangeRow {
  id: string
  field: string
  previousValue: string | null
  nextValue: string | null
  changedByUserId: string
  createdAt: string
}

const EMPTY = {
  name: '',
  serviceType: '',
  technology: '',
  capacity: '',
  capacityUnit: '',
  planName: '',
  nodeName: '',
  distributionBox: '',
  agreement: '',
  currency: '',
  installationPrice: '',
  rentPrice: '',
  contractDocumentType: '',
  contractNumber: '',
  contractDate: '',
  serviceOrderReference: '',
  serviceOrderDate: '',
  validFrom: '',
  validUntil: '',
  activatedOn: '',
  deactivatedOn: '',
  recordedStatus: '',
  installationBusinessDays: '',
  equipmentDeliveryMode: '',
  equipmentDescription: '',
  equipmentIp: '',
  equipmentPassword: '',
  remittanceReference: '',
  recordReference: '',
  observations: '',
}

type FormState = typeof EMPTY

export function CustomerServicesPanel({
  customerId,
  services,
  canManage,
  canSeeEquipment,
  onSaved,
  readOnly = false,
}: {
  customerId: string
  services: ServiceRecord[]
  canManage: boolean
  canSeeEquipment: boolean
  onSaved: () => Promise<void>
  readOnly?: boolean
}) {
  const allowManage = canManage && !readOnly
  const [editingId, setEditingId] = useState<string | null>(null)
  const [historyId, setHistoryId] = useState<string | null>(null)
  const [history, setHistory] = useState<ChangeRow[]>([])
  const [form, setForm] = useState<FormState>(EMPTY)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!historyId) {
      setHistory([])
      return
    }
    let active = true
    void
  apiClient
      .getJson(`/api/v1/services/${historyId}/changes`)
      .then((body) => {
        if (active && Array.isArray(body)) setHistory(body.filter(isChange))
      })
      .catch(() => {
        if (active) setHistory([])
      })
    return () => {
      active = false
    }
  }, [historyId])

  function startCreate() {
    setEditingId(null)
    setForm(EMPTY)
    setError(null)
  }

  function startEdit(service: ServiceRecord) {
    setEditingId(service.id)
    setForm({
      name: service.name ?? '',
      serviceType: service.serviceType ?? '',
      technology: service.technology ?? '',
      capacity: service.capacity ?? '',
      capacityUnit: service.capacityUnit ?? '',
      planName: service.planName ?? '',
      nodeName: service.nodeName ?? '',
      distributionBox: service.distributionBox ?? '',
      agreement: service.agreement ?? '',
      currency: service.currency ?? '',
      installationPrice: service.installationPrice ?? '',
      rentPrice: service.rentPrice ?? '',
      contractDocumentType: service.contractDocumentType ?? '',
      contractNumber: service.contractNumber ?? '',
      contractDate: service.contractDate ?? '',
      serviceOrderReference: service.serviceOrderReference ?? '',
      serviceOrderDate: service.serviceOrderDate ?? '',
      validFrom: service.validFrom ?? '',
      validUntil: service.validUntil ?? '',
      activatedOn: service.activatedOn ?? '',
      deactivatedOn: service.deactivatedOn ?? '',
      recordedStatus: service.recordedStatus ?? '',
      installationBusinessDays: service.installationBusinessDays == null ? '' : String(service.installationBusinessDays),
      equipmentDeliveryMode: service.equipmentDeliveryMode ?? '',
      equipmentDescription: service.equipmentDescription ?? '',
      equipmentIp: canSeeEquipment ? service.equipmentIp ?? '' : '',
      equipmentPassword: '',
      remittanceReference: service.remittanceReference ?? '',
      recordReference: service.recordReference ?? '',
      observations: service.observations ?? '',
    })
    setError(null)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const payload = {
      ...form,
      currency: form.currency || undefined,
      installationBusinessDays: form.installationBusinessDays.trim() ? Number(form.installationBusinessDays) : undefined,
      equipmentIp: canSeeEquipment ? form.equipmentIp || undefined : undefined,
      equipmentPassword: canSeeEquipment && form.equipmentPassword.trim() ? form.equipmentPassword : undefined,
    }
    try {
      if (editingId) {
        await apiClient.patchJson(`/api/v1/services/${editingId}`, payload)
      } else {
        await apiClient.postJson(`/api/v1/customers/${customerId}/services`, payload)
      }
      setForm(EMPTY)
      setEditingId(null)
      await onSaved()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar el servicio.'))
    } finally {
      setBusy(false)
    }
  }

  return (
      <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-navy">{tx('Servicios del cliente')}</p>
        {allowManage ? (
          <button type="button" className="text-sm font-semibold text-navy underline" onClick={startCreate}>
            {editingId ? tx('Registrar otro servicio') : tx('Nuevo servicio')}
          </button>
        ) : null}
      </div>

      {services.length === 0 ? <p className="text-sm text-muted">{tx('Este cliente todavía no tiene servicios.')}</p> : null}
      <ul className="space-y-3">
        {services.map((service) => (
          <li key={service.id} className="rounded-xl border border-[#E6EDF5] bg-[#F8FAFC] p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-navy">{service.name}</p>
                <p className="mt-1 text-xs text-muted">
                  {[service.serviceType, service.planName, service.capacity && `${service.capacity}${service.capacityUnit ? ` ${service.capacityUnit}` : ''}`, service.recordedStatus, service.currency && service.rentPrice ? `${service.currency} ${service.rentPrice}` : null]
                    .filter(Boolean)
                    .join(' · ') || tx('Sin detalle comercial')}
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" className="text-xs font-semibold text-navy underline" onClick={() => setHistoryId(historyId === service.id ? null : service.id)}>
                  {tx('Historial')}
                </button>
                {allowManage ? (
                  <button type="button" className="text-xs font-semibold text-navy underline" onClick={() => startEdit(service)}>
                    {tx('Editar')}
                  </button>
                ) : null}
              </div>
            </div>
            <div className="mt-2 grid gap-1 text-xs text-muted md:grid-cols-2">
              <span>{tx('Tipo:')} {service.serviceType || '—'}</span>
              <span>{tx('Tecnología:')} {service.technology || '—'}</span>
              <span>{tx('Capacidad:')} {service.capacity ? `${service.capacity}${service.capacityUnit ? ` ${service.capacityUnit}` : ''}` : '—'}</span>
              <span>{tx('Plan:')} {service.planName || '—'}</span>
              <span>{tx('Estado:')} {service.recordedStatus || '—'}</span>
              <span>{tx('Nodo:')} {service.nodeName || '—'}</span>
              <span>{tx('Caja:')} {service.distributionBox || '—'}</span>
              <span>{tx('Convenio:')} {service.agreement || '—'}</span>
              <span>{tx('Moneda:')} {service.currency || '—'}</span>
              <span>{tx('Instalación:')} {service.installationPrice || '—'}</span>
              <span>{tx('Renta:')} {service.rentPrice || '—'}</span>
              <span>{tx('Documento contractual:')} {service.contractDocumentType || '—'}</span>
              <span>{tx('Contrato:')} {service.contractNumber || '—'}</span>
              <span>{tx('Fecha de contrato:')} {service.contractDate || '—'}</span>
              <span>{tx('Vigencia:')} {[service.validFrom, service.validUntil].filter(Boolean).join(' → ') || '—'}</span>
              <span>{tx('Equipo:')} {service.equipmentDescription || '—'}</span>
              <span>{tx('Técnico:')} {service.technicianName || '—'}</span>
              <span>{tx('IPTV:')} {service.iptvEnabled ? (service.iptvNote || tx('Sí')) : tx('No')}</span>
            </div>
            {historyId === service.id ? (
              <div className="mt-3 rounded-lg border border-[#D5DEE8] bg-white p-2">
                <p className="text-xs font-semibold text-navy">{tx('Cambios comerciales')}</p>
                {history.length === 0 ? <p className="mt-1 text-xs text-muted">{tx('Sin cambios registrados.')}</p> : null}
                {history.map((change) => (
                  <p key={change.id} className="mt-1 text-xs text-muted">
                    {new Date(change.createdAt).toLocaleString('es-PE')} · {change.field}: {change.previousValue ?? '—'} → {change.nextValue ?? '—'}
                  </p>
                ))}
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      {allowManage ? (
        <form className="grid gap-3 rounded-xl border border-[#D5DEE8] bg-white p-4 md:grid-cols-3" onSubmit={(event) => void
  save(event)}>
          <p className="md:col-span-3 text-sm font-semibold text-navy">{editingId ? tx('Editar servicio') : tx('Registrar servicio')}</p>
          {error ? <p className="md:col-span-3 text-sm text-red-800">{error}</p> : null}
          <Field label={tx('Denominación')} value={form.name} required onChange={(value) => setForm({ ...form, name: value })} />
          <Field label={tx('Tipo de servicio')} value={form.serviceType} onChange={(value) => setForm({ ...form, serviceType: value })} />
          <Field label={tx('Tecnología')} value={form.technology} onChange={(value) => setForm({ ...form, technology: value })} />
          <Field label={tx('Capacidad')} value={form.capacity} onChange={(value) => setForm({ ...form, capacity: value })} />
          <Field label={tx('Unidad')} value={form.capacityUnit} onChange={(value) => setForm({ ...form, capacityUnit: value })} />
          <Field label={tx('Plan')} value={form.planName} onChange={(value) => setForm({ ...form, planName: value })} />
          <Field label={tx('Nodo')} value={form.nodeName} onChange={(value) => setForm({ ...form, nodeName: value })} />
          <Field label={tx('Caja de distribución')} value={form.distributionBox} onChange={(value) => setForm({ ...form, distributionBox: value })} />
          <Field label={tx('Convenio')} value={form.agreement} onChange={(value) => setForm({ ...form, agreement: value })} />
          <label className="text-sm text-navy">
            {tx('Moneda')}
            <select className="mt-1 h-11 w-full rounded-lg border border-[#D5DEE8] px-3" value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>
              <option value="">{tx('Sin definir')}</option>
              <option value="PEN">PEN</option>
              <option value="USD">USD</option>
            </select>
          </label>
          <Field label={tx('Precio instalación')} value={form.installationPrice} onChange={(value) => setForm({ ...form, installationPrice: value })} />
          <Field label={tx('Precio renta')} value={form.rentPrice} onChange={(value) => setForm({ ...form, rentPrice: value })} />
          <Field label={tx('Tipo doc. contractual')} value={form.contractDocumentType} onChange={(value) => setForm({ ...form, contractDocumentType: value })} />
          <Field label={tx('N.º contrato')} value={form.contractNumber} onChange={(value) => setForm({ ...form, contractNumber: value })} />
          <Field label={tx('Fecha contrato')} type="date" value={form.contractDate} onChange={(value) => setForm({ ...form, contractDate: value })} />
          <Field label={tx('Ref. orden de servicio')} value={form.serviceOrderReference} onChange={(value) => setForm({ ...form, serviceOrderReference: value })} />
          <Field label={tx('Fecha orden')} type="date" value={form.serviceOrderDate} onChange={(value) => setForm({ ...form, serviceOrderDate: value })} />
          <Field label={tx('Vigencia desde')} type="date" value={form.validFrom} onChange={(value) => setForm({ ...form, validFrom: value })} />
          <Field label={tx('Vigencia hasta')} type="date" value={form.validUntil} onChange={(value) => setForm({ ...form, validUntil: value })} />
          <Field label={tx('Activación')} type="date" value={form.activatedOn} onChange={(value) => setForm({ ...form, activatedOn: value })} />
          <Field label={tx('Desactivación')} type="date" value={form.deactivatedOn} onChange={(value) => setForm({ ...form, deactivatedOn: value })} />
          <Field label={tx('Estado registrado')} value={form.recordedStatus} onChange={(value) => setForm({ ...form, recordedStatus: value })} />
          <Field label={tx('Plazo instalación (días hábiles)')} value={form.installationBusinessDays} onChange={(value) => setForm({ ...form, installationBusinessDays: value })} />
          <Field label={tx('Modalidad entrega equipo')} value={form.equipmentDeliveryMode} onChange={(value) => setForm({ ...form, equipmentDeliveryMode: value })} />
          <Field label={tx('Descripción equipo')} value={form.equipmentDescription} onChange={(value) => setForm({ ...form, equipmentDescription: value })} />
          <Field label={tx('Guía / remisión')} value={form.remittanceReference} onChange={(value) => setForm({ ...form, remittanceReference: value })} />
          <Field label={tx('Acta / referencia')} value={form.recordReference} onChange={(value) => setForm({ ...form, recordReference: value })} />
          {canSeeEquipment ? (
            <>
              <Field label={tx('IP del equipo')} value={form.equipmentIp} onChange={(value) => setForm({ ...form, equipmentIp: value })} />
              <Field label={tx('Clave del equipo')} type="password" value={form.equipmentPassword} onChange={(value) => setForm({ ...form, equipmentPassword: value })} />
            </>
          ) : (
            <p className="md:col-span-3 text-xs text-muted">{tx('Los datos de acceso del equipo solo se muestran con permiso técnico.')}</p>
          )}
          <label className="md:col-span-3 text-sm text-navy">
            {tx('Observaciones')}
            <textarea className="mt-1 min-h-20 w-full rounded-lg border border-[#D5DEE8] px-3 py-2 text-sm" value={form.observations} onChange={(event) => setForm({ ...form, observations: event.target.value })} />
          </label>
          <div className="md:col-span-3 flex justify-end gap-2">
            {editingId ? (
              <button type="button" className="h-11 rounded-lg border px-4 text-sm font-semibold" onClick={startCreate}>
                {tx('Cancelar edición')}
              </button>
            ) : null}
            <button type="submit" disabled={busy} className="h-11 rounded-lg bg-navy px-4 text-sm font-semibold text-white disabled:opacity-60">
              {busy ? tx('Guardando…') : editingId ? tx('Guardar cambios') : tx('Agregar servicio')}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  required = false,
  type = 'text',
}: {
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  type?: string
}) {
  return (
    <label className="block text-sm text-navy">
      {label}
      <input className="mt-1 h-11 w-full rounded-lg border border-[#D5DEE8] px-3 text-sm" required={required} type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

function isChange(value: unknown): value is ChangeRow {
  return typeof value === 'object' && value !== null && 'id' in value && 'field' in value
}
