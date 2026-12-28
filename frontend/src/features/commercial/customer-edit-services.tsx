import { useEffect, useMemo, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { addContractValidity, capacityNumberError } from './contract-validity.ts'

export type EquipmentAssignment = {
  productId: string
  warehouseId: string
  serialNumber: string
  code: string
  name: string
  type: string
  brand: string
  model: string
  warehouseName: string
}

export interface ServiceDraft {
  key: string
  id: string | null
  dirty: boolean
  collapsed: boolean
  name: string
  serviceType: string
  planId: string
  technology: string
  capacity: string
  capacityUnit: string
  agreement: string
  contractDocumentType: string
  currency: string
  installationPrice: string
  rentPrice: string
  contractNumber: string
  contractDate: string
  validityAmount: string
  validityUnit: 'MONTHS' | 'DAYS'
  validUntil: string
  validUntilManual: boolean
  openEndedValidity: boolean
  activatedOn: string
  equipmentDeliveryMode: string
  equipmentDescription: string
  recordedStatus: string
  deactivatedOn: string
  technicianName: string
  technicianEmployeeId: string
  equipmentPickupStatus: string
  equipmentIp: string
  equipmentPassword: string
  iptvEnabled: '' | 'YES' | 'NO'
  iptvNote: string
  nodeName: string
  nodeId: string
  observations: string
  requiresEquipment: boolean
  equipment: EquipmentAssignment[]
}

const SERVICE_NAMES = ['Internet', 'Empresarial', 'Internet satelital', 'Transporte de datos', 'Telefonía', 'Chip - celular', 'IPTV', 'Otro']
const FALLBACK_TYPES = ['Básico', 'Intermedio', 'Empresarial', 'Fibra óptica (FO)', 'Otro']
const CAPACITY_UNITS = ['Kbps', 'Mbps', 'Gbps', 'Canales', 'Dispositivos', 'Líneas', 'Minutos', 'No aplica']

export interface CatalogPlanOffer {
  id: string
  name: string
  segment: string
  capacity: string | null
  capacityUnit: string | null
  technology: string | null
  installationPrice: string
  recurringPrice: string | null
  currency: string
}

export interface CatalogServiceOffer {
  id: string
  name: string
  category: string
  plans: CatalogPlanOffer[]
}

export function blankServiceDraft(): ServiceDraft {
  return {
    key: `new-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    id: null,
    dirty: true,
    collapsed: false,
    name: '',
    serviceType: '',
    planId: '',
    technology: '',
    capacity: '',
    capacityUnit: 'Mbps',
    agreement: '',
    contractDocumentType: '',
    currency: 'PEN',
    installationPrice: '',
    rentPrice: '',
    contractNumber: '',
    contractDate: '',
    validityAmount: '',
    validityUnit: 'MONTHS',
    validUntil: '',
    validUntilManual: false,
    openEndedValidity: false,
    activatedOn: '',
    equipmentDeliveryMode: '',
    equipmentDescription: '',
    recordedStatus: '',
    deactivatedOn: '',
    technicianName: '',
    technicianEmployeeId: '',
    equipmentPickupStatus: 'NA',
    equipmentIp: '',
    equipmentPassword: '',
    iptvEnabled: '',
    iptvNote: '',
    nodeName: '',
    nodeId: '',
    observations: '',
    requiresEquipment: true,
    equipment: [],
  }
}

export function draftFromService(row: Record<string, unknown> & { id: string; name: string }): ServiceDraft {
  const parsed = splitCapacity(text(row.capacity), text(row.capacityUnit))
  const assignments = Array.isArray(row.equipmentAssignments) ? row.equipmentAssignments : []
  return {
    key: row.id,
    id: row.id,
    dirty: false,
    collapsed: true,
    name: text(row.name),
    serviceType: text(row.serviceType) || text(row.planName),
    planId: text(row.planId),
    technology: text(row.technology),
    capacity: parsed.capacity,
    capacityUnit: parsed.unit,
    agreement: text(row.agreement),
    contractDocumentType: text(row.contractDocumentType),
    currency: text(row.currency) || 'PEN',
    installationPrice: text(row.installationPrice),
    rentPrice: text(row.rentPrice),
    contractNumber: text(row.contractNumber),
    contractDate: text(row.contractDate).slice(0, 10) || text(row.validFrom).slice(0, 10),
    validityAmount: row.validityAmount == null ? '' : String(row.validityAmount),
    validityUnit: row.validityUnit === 'DAYS' ? 'DAYS' : 'MONTHS',
    validUntil: text(row.validUntil).slice(0, 10),
    validUntilManual: row.validUntilManual === true,
    openEndedValidity: row.openEndedValidity === true,
    activatedOn: text(row.activatedOn).slice(0, 10),
    equipmentDeliveryMode: text(row.equipmentDeliveryMode),
    equipmentDescription: text(row.equipmentDescription),
    recordedStatus: text(row.recordedStatus),
    deactivatedOn: text(row.deactivatedOn).slice(0, 10),
    technicianName: text(row.technicianName),
    technicianEmployeeId: text(row.technicianEmployeeId),
    equipmentPickupStatus: text(row.equipmentPickupStatus) || 'NA',
    equipmentIp: text(row.equipmentIp),
    equipmentPassword: '',
    iptvEnabled: row.iptvEnabled === true ? 'YES' : row.iptvEnabled === false ? 'NO' : '',
    iptvNote: text(row.iptvNote),
    nodeName: text(row.nodeName),
    nodeId: text(row.nodeId),
    observations: text(row.observations),
    requiresEquipment: row.requiresEquipment !== false,
    equipment: assignments.flatMap((item) => {
      if (!item || typeof item !== 'object') return []
      const record = item as Record<string, unknown>
      const productId = text(record.productId)
      if (!productId) return []
      return [{
        productId,
        warehouseId: text(record.warehouseId),
        serialNumber: text(record.serialNumber),
        code: text(record.code),
        name: text(record.name),
        type: text(record.type),
        brand: text(record.brand),
        model: text(record.model),
        warehouseName: text(record.warehouseName),
      }]
    }),
  }
}

function splitCapacity(capacity: string, unit: string): { capacity: string; unit: string } {
  if (unit) return { capacity, unit }
  const match = capacity.trim().match(/^(\d+(?:\.\d+)?)\s*(Kbps|Mbps|Gbps)$/i)
  if (match) {
    const found = CAPACITY_UNITS.find((item) => item.toLowerCase() === match[2]?.toLowerCase()) ?? 'Mbps'
    return { capacity: match[1] ?? '', unit: found }
  }
  return { capacity, unit: unit || '' }
}

export function commercialValid(draft: ServiceDraft, requireCatalogPlan = false): boolean {
  const amount = draft.validityAmount.trim()
  const durationOk = !amount || (/^\d+$/.test(amount) && Number(amount) > 0)
  const untilOk = draft.openEndedValidity || !draft.validUntil || !draft.contractDate || draft.validUntil >= draft.contractDate
  const capacityOptional = !draft.capacity.trim() && (!draft.capacityUnit.trim() || draft.capacityUnit === 'No aplica')
  const capacityOk = capacityOptional || (!capacityNumberError(draft.capacity) && CAPACITY_UNITS.includes(draft.capacityUnit))
  const planOk = !requireCatalogPlan || Boolean(draft.planId.trim()) || Boolean(draft.id)
  return Boolean(
    draft.name.trim()
    && draft.serviceType.trim()
    && planOk
    && capacityOk
    && draft.agreement.trim()
    && draft.contractDocumentType.trim()
    && draft.currency.trim()
    && draft.rentPrice.trim()
    && !Number.isNaN(Number(draft.rentPrice))
    && Number(draft.rentPrice) >= 0
    && (!draft.installationPrice.trim() || (Number(draft.installationPrice) >= 0 && !Number.isNaN(Number(draft.installationPrice))))
    && durationOk
    && untilOk,
  )
}

export function equipmentValid(draft: ServiceDraft, customerType: 'DOMESTIC' | 'CORPORATE'): boolean {
  if (!draft.equipmentDeliveryMode.trim() || !draft.recordedStatus.trim()) return false
  if (customerType === 'DOMESTIC' && draft.iptvEnabled !== 'YES' && draft.iptvEnabled !== 'NO') return false
  if (draft.iptvEnabled === 'YES' && !draft.iptvNote.trim()) return false
  if (draft.requiresEquipment && draft.equipment.length === 0) return false
  return true
}

export function draftPayload(draft: ServiceDraft, customerType: 'DOMESTIC' | 'CORPORATE') {
  const validityAmount = draft.validityAmount.trim() ? Number(draft.validityAmount) : null
  return {
    name: draft.name.trim(),
    serviceType: draft.serviceType.trim() || null,
    planName: draft.serviceType.trim() || null,
    planId: draft.planId.trim() || null,
    technology: draft.technology.trim() || null,
    capacity: draft.capacity.trim() || null,
    capacityUnit: draft.capacityUnit.trim() || null,
    agreement: draft.agreement.trim() || null,
    currency: draft.currency || null,
    installationPrice: draft.installationPrice.trim() || null,
    rentPrice: draft.rentPrice.trim() || null,
    contractDocumentType: draft.contractDocumentType.trim() || null,
    contractNumber: draft.contractNumber.trim() || null,
    contractDate: draft.contractDate || null,
    validFrom: draft.contractDate || null,
    validUntil: draft.openEndedValidity ? null : (draft.validUntil || null),
    validUntilManual: draft.validUntilManual,
    openEndedValidity: draft.openEndedValidity,
    activatedOn: draft.activatedOn || null,
    deactivatedOn: draft.deactivatedOn || null,
    recordedStatus: draft.recordedStatus.trim() || null,
    nodeName: draft.nodeName.trim() || null,
    nodeId: draft.nodeId.trim() || null,
    equipmentDeliveryMode: draft.equipmentDeliveryMode.trim() || null,
    equipmentDescription: draft.equipmentDescription.trim() || draft.equipment.map((item) => [item.code, item.name, item.serialNumber].filter(Boolean).join(' · ')).join('; ') || null,
    equipmentIp: draft.equipmentIp.trim() || null,
    equipmentPassword: draft.equipmentPassword || null,
    technicianName: customerType === 'DOMESTIC' ? (draft.technicianName.trim() || null) : null,
    technicianEmployeeId: customerType === 'DOMESTIC' ? (draft.technicianEmployeeId.trim() || null) : null,
    iptvEnabled: customerType === 'DOMESTIC' ? draft.iptvEnabled === 'YES' : false,
    iptvNote: customerType === 'DOMESTIC' && draft.iptvEnabled === 'YES' ? (draft.iptvNote.trim() || null) : null,
    equipmentPickupStatus: draft.equipmentPickupStatus === 'NA' ? null : (draft.equipmentPickupStatus || null),
    validityAmount: validityAmount != null && Number.isFinite(validityAmount) ? validityAmount : null,
    validityUnit: draft.validityAmount.trim() ? draft.validityUnit : null,
    observations: draft.observations.trim() || null,
    requiresEquipment: draft.requiresEquipment,
    equipmentAssignments: draft.requiresEquipment
      ? draft.equipment.map((item) => ({
        productId: item.productId,
        warehouseId: item.warehouseId || undefined,
        serialNumber: item.serialNumber.trim() || undefined,
      }))
      : [],
  }
}

export function CustomerEditServicesStep({
  existing,
  pending,
  canManageServices,
  catalogs,
  onAdd,
  onRemove,
  onChange,
}: {
  existing: ServiceDraft[]
  pending: ServiceDraft[]
  canManageServices: boolean
  catalogs: { services: CatalogServiceOffer[] }
  onAdd: () => void
  onRemove: (draft: ServiceDraft) => void
  onChange: (key: string, patch: Partial<ServiceDraft>) => void
}) {
  const rows = [...existing, ...pending]
  return (
    <section className="panel">
      <div className="panel-title">
        <div>
          <h2>Servicios del cliente</h2>
          <p>Registra uno o varios servicios asociados a este cliente.</p>
        </div>
        <div className="edit-service-head">
          <span className="section-tag">PASO 3 / 4</span>
          {canManageServices ? <button type="button" className="btn primary" onClick={onAdd}>+ Agregar servicio</button> : null}
        </div>
      </div>
      {rows.length === 0 ? <p className="hint">Pulse «Agregar servicio» para registrar el primer servicio del cliente.</p> : null}
      <div className="edit-service-list">
        {rows.map((service, index) => {
          const complete = commercialValid(service)
          return (
            <article key={service.key} className={`edit-service-card ${service.id ? '' : 'pending'}`}>
              <div className="edit-service-card-head">
                <div>
                  <b>Servicio {index + 1}{service.name ? ` · ${service.name}` : ''}</b>
                  <small>{complete ? 'Completado' : 'Pendiente'}{service.capacity && service.capacityUnit ? ` · ${service.capacity} ${service.capacityUnit}` : ''}</small>
                </div>
                <div className="edit-service-head">
                  <button type="button" className="btn ghost" onClick={() => onChange(service.key, { collapsed: !service.collapsed })}>
                    {service.collapsed ? 'Expandir' : 'Contraer'}
                  </button>
                  {canManageServices ? <button type="button" className="btn ghost" onClick={() => onRemove(service)}>Quitar</button> : null}
                </div>
              </div>
              {service.collapsed ? null : <ServiceCommercialFields draft={service} catalogs={catalogs} onChange={(patch) => onChange(service.key, patch)} />}
            </article>
          )
        })}
      </div>
    </section>
  )
}

export function CustomerEditEquipmentStep({
  existing,
  pending,
  customerType,
  companyId,
  canManageServices,
  canSeeEquipment,
  notes,
  createMode,
  reviewed,
  onReviewed,
  onNotes,
  onChange,
}: {
  existing: ServiceDraft[]
  pending: ServiceDraft[]
  customerType: 'DOMESTIC' | 'CORPORATE'
  companyId: string
  canManageServices: boolean
  canSeeEquipment: boolean
  notes: string
  createMode?: boolean
  reviewed?: boolean
  onReviewed?: (value: boolean) => void
  onNotes: (value: string) => void
  onChange: (key: string, patch: Partial<ServiceDraft>) => void
}) {
  const rows = [...existing, ...pending]
  const taken = useMemo(() => {
    const serials = new Set<string>()
    const products = new Map<string, number>()
    for (const service of rows) {
      for (const item of service.equipment) {
        products.set(item.productId, (products.get(item.productId) ?? 0) + 1)
        if (item.serialNumber.trim()) serials.add(item.serialNumber.trim().toUpperCase())
      }
    }
    return { serials, products }
  }, [rows])
  return (
    <section className="panel">
      <div className="panel-title">
        <div>
          <h2>Equipos por servicio</h2>
          <p>Selecciona los equipos que corresponden a cada servicio contratado.</p>
        </div>
        <span className="section-tag">PASO 4 / 4</span>
      </div>
      {rows.length === 0 ? <p className="hint">No hay servicios para asignar equipos.</p> : null}
      <div className="edit-service-list">
        {rows.map((service, index) => (
          <article key={service.key} className={`edit-service-card ${service.id ? '' : 'pending'}`}>
            <div className="edit-service-card-head">
              <div>
                <b>Servicio {index + 1} — {service.name || 'Sin denominación'}</b>
                <small>Datos operativos y equipos de este servicio.</small>
              </div>
            </div>
            {canManageServices || !service.id || createMode ? (
              <ServiceEquipmentFields
                draft={service}
                customerType={customerType}
                companyId={companyId}
                canSeeEquipment={canSeeEquipment}
                taken={taken}
                onChange={(patch) => onChange(service.key, patch)}
              />
            ) : (
              <div className="edit-service-meta">
                <span>Entrega: {service.equipmentDeliveryMode || '—'}</span>
                <span>Estado: {service.recordedStatus || '—'}</span>
                <span>Equipos: {service.requiresEquipment ? (service.equipment.map((item) => item.name).join(', ') || '—') : 'No requiere'}</span>
                <span>IPTV: {service.iptvEnabled === 'YES' ? (service.iptvNote || 'Sí') : 'No'}</span>
              </div>
            )}
          </article>
        ))}
      </div>
      <div className="grid" style={{ marginTop: 12 }}>
        <div className="field full">
          <label className="lbl" htmlFor="edit-notes">Observaciones del cliente <span className="optional">Opcional</span></label>
          <textarea id="edit-notes" className="control" value={notes} onChange={(event) => onNotes(event.target.value)} />
        </div>
        {createMode ? (
          <div className="field full">
            <label className="checkline">
              <input type="checkbox" checked={reviewed === true} onChange={(event) => onReviewed?.(event.target.checked)} />
              He revisado que la empresa, documento, direcciones, servicios y equipos sean correctos.
            </label>
          </div>
        ) : (
          <div className="field full">
            <div className="notice">Al guardar se actualizarán la ficha del cliente y los servicios nuevos o modificados. Los servicios existentes no se duplican.</div>
          </div>
        )}
      </div>
    </section>
  )
}

function ServiceCommercialFields({ draft, catalogs, onChange }: { draft: ServiceDraft; catalogs: { services: CatalogServiceOffer[] }; onChange: (patch: Partial<ServiceDraft>) => void }) {
  const selected = catalogs.services.find((item) => item.name === draft.name)
  const plans = selected?.plans ?? []
  const types = catalogs.services.length > 0 ? plans.map((item) => item.name) : FALLBACK_TYPES
  const amount = Number(draft.validityAmount)
  const calculated = draft.contractDate && Number.isInteger(amount) && amount > 0
    ? addContractValidity(draft.contractDate, amount, draft.validityUnit)
    : null
  const showRecalc = Boolean(calculated && draft.validUntilManual && draft.validUntil !== calculated)

  function patchValidity(next: Partial<ServiceDraft>) {
    const merged = { ...draft, ...next }
    if (merged.openEndedValidity) {
      onChange({ ...next, validUntil: '', validUntilManual: false })
      return
    }
    const nextAmount = Number(merged.validityAmount)
    const nextCalc = merged.contractDate && Number.isInteger(nextAmount) && nextAmount > 0
      ? addContractValidity(merged.contractDate, nextAmount, merged.validityUnit)
      : null
    if (!merged.validUntilManual && nextCalc) onChange({ ...next, validUntil: nextCalc })
    else onChange(next)
  }

  return (
    <div className="grid">
      <div className="field s3">
        <label className="lbl">Servicio <span className="req">*</span></label>
        <select className="control" value={draft.name} onChange={(event) => onChange({ name: event.target.value, serviceType: '', planId: '', capacity: '', capacityUnit: 'Mbps', technology: '', installationPrice: '', rentPrice: '', currency: 'PEN' })}>
          <option value="">Seleccionar</option>
          {draft.name && !catalogs.services.some((item) => item.name === draft.name) && !SERVICE_NAMES.includes(draft.name) ? <option value={draft.name}>{draft.name}</option> : null}
          {(catalogs.services.length > 0 ? catalogs.services.map((item) => item.name) : SERVICE_NAMES).map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>
      <div className="field s3">
        <label className="lbl">Tipo de servicio <span className="req">*</span></label>
        <select className="control" value={draft.planId || draft.serviceType} onChange={(event) => {
          const plan = plans.find((item) => item.id === event.target.value)
          if (!plan) {
            onChange({ serviceType: event.target.value, planId: '' })
            return
          }
          onChange({
            planId: plan.id,
            serviceType: plan.name,
            capacity: plan.capacity ?? '',
            capacityUnit: plan.capacityUnit || 'No aplica',
            technology: plan.technology ?? '',
            installationPrice: plan.installationPrice ?? '',
            rentPrice: plan.recurringPrice ?? '',
            currency: plan.currency || 'PEN',
          })
        }}>
          <option value="">Seleccionar</option>
          {draft.serviceType && !plans.some((item) => item.id === draft.planId || item.name === draft.serviceType) ? <option value={draft.planId || draft.serviceType}>{draft.serviceType}</option> : null}
          {catalogs.services.length > 0
            ? plans.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)
            : types.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>
      <div className="field s3">
        <label className="lbl">Capacidad / ancho de banda <span className="req">*</span></label>
        <input className="control" inputMode="decimal" value={draft.capacity} onChange={(event) => onChange({ capacity: event.target.value.replace(/[^\d.]/g, '') })} />
        {draft.capacity && capacityNumberError(draft.capacity) ? <p className="error">{capacityNumberError(draft.capacity)}</p> : null}
      </div>
      <div className="field s3">
        <label className="lbl">Unidad <span className="req">*</span></label>
        <select className="control" value={draft.capacityUnit} onChange={(event) => onChange({ capacityUnit: event.target.value })}>
          <option value="">Seleccionar</option>
          {draft.capacityUnit && !CAPACITY_UNITS.includes(draft.capacityUnit) ? <option value={draft.capacityUnit}>{draft.capacityUnit}</option> : null}
          {CAPACITY_UNITS.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>
      <div className="field s3">
        <label className="lbl">Convenio <span className="req">*</span></label>
        <select className="control" value={draft.agreement} onChange={(event) => onChange({ agreement: event.target.value })}>
          <option value="">Seleccionar</option>
          <option value="No">No</option>
          <option value="Sí">Sí</option>
        </select>
      </div>
      <div className="field s3">
        <label className="lbl">Tipo de comprobante de pago <span className="req">*</span></label>
        <select className="control" value={draft.contractDocumentType} onChange={(event) => onChange({ contractDocumentType: event.target.value })}>
          <option value="">Seleccionar</option>
          <option value="Recibo">Recibo</option>
          <option value="Factura">Factura</option>
          <option value="Otro">Otro</option>
        </select>
      </div>
      <div className="field s3">
        <label className="lbl">Moneda <span className="req">*</span></label>
        <select className="control" value={draft.currency} onChange={(event) => onChange({ currency: event.target.value })}>
          <option value="">Seleccionar</option>
          <option value="PEN">PEN - Soles</option>
          <option value="USD">USD - Dólares</option>
        </select>
      </div>
      <div className="field s3">
        <label className="lbl">Precio de instalación <span className="optional">Opcional</span></label>
        <input className="control" type="number" min={0} value={draft.installationPrice} onChange={(event) => onChange({ installationPrice: event.target.value })} />
      </div>
      <div className="field s3">
        <label className="lbl">Precio de renta <span className="req">*</span></label>
        <input className="control" type="number" min={0} value={draft.rentPrice} onChange={(event) => onChange({ rentPrice: event.target.value })} />
      </div>
      <div className="field s4">
        <label className="lbl">Número de contrato / O.S. <span className="optional">Opcional</span></label>
        <input className="control" value={draft.contractNumber} onChange={(event) => onChange({ contractNumber: event.target.value })} />
      </div>
      <div className="field s2">
        <label className="lbl">Fecha de contrato / O.S. <span className="optional">Inicio de vigencia</span></label>
        <input className="control" type="date" value={draft.contractDate} onChange={(event) => patchValidity({ contractDate: event.target.value })} />
      </div>
      <div className="field s3">
        <label className="lbl">Nodo <span className="optional">Opcional</span></label>
        <input className="control" value={draft.nodeName} onChange={(event) => onChange({ nodeName: event.target.value, nodeId: '' })} />
      </div>
      <div className="field full validity-box">
        <label className="lbl">Vigencia del contrato</label>
        <div className="validity-grid">
          <div>
            <span className="optional">Duración</span>
            <input className="control" inputMode="numeric" value={draft.validityAmount} disabled={draft.openEndedValidity} onChange={(event) => patchValidity({ validityAmount: event.target.value.replace(/\D/g, '') })} />
          </div>
          <div>
            <span className="optional">Unidad</span>
            <select className="control" value={draft.validityUnit} disabled={draft.openEndedValidity} onChange={(event) => patchValidity({ validityUnit: event.target.value as 'MONTHS' | 'DAYS' })}>
              <option value="MONTHS">Meses</option>
              <option value="DAYS">Días</option>
            </select>
          </div>
          <div>
            <span className="optional">Fecha de vencimiento</span>
            <input
              className="control"
              type="date"
              value={draft.validUntil}
              disabled={draft.openEndedValidity}
              onChange={(event) => onChange({ validUntil: event.target.value, validUntilManual: true })}
            />
          </div>
        </div>
        <label className="checkline">
          <input type="checkbox" checked={draft.openEndedValidity} onChange={(event) => patchValidity({ openEndedValidity: event.target.checked, validityAmount: event.target.checked ? '' : draft.validityAmount })} />
          Vigencia sin vencimiento
        </label>
        {draft.validityAmount && (!/^\d+$/.test(draft.validityAmount) || Number(draft.validityAmount) <= 0) ? <p className="error">La duración debe ser un entero mayor que cero.</p> : null}
        {draft.validUntil && draft.contractDate && draft.validUntil < draft.contractDate ? <p className="error">La fecha de vencimiento no puede ser anterior al inicio.</p> : null}
        {showRecalc ? <button type="button" className="btn secondary" onClick={() => calculated && onChange({ validUntil: calculated, validUntilManual: false })}>Recalcular vencimiento</button> : null}
      </div>
    </div>
  )
}

function ServiceEquipmentFields({
  draft,
  customerType,
  companyId,
  canSeeEquipment,
  taken,
  onChange,
}: {
  draft: ServiceDraft
  customerType: 'DOMESTIC' | 'CORPORATE'
  companyId: string
  canSeeEquipment: boolean
  taken: { serials: Set<string>; products: Map<string, number> }
  onChange: (patch: Partial<ServiceDraft>) => void
}) {
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<EquipmentHit[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'empty' | 'error'>('idle')
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    if (!companyId || !draft.requiresEquipment) return
    const term = query.trim()
    if (term.length < 2) {
      setHits([])
      setStatus('idle')
      return
    }
    setStatus('loading')
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ companyId, q: term })
      if (draft.id) params.set('serviceId', draft.id)
      void apiClient.getJson(`/api/v1/customers/lookups/equipment?${params.toString()}`).then((body) => {
        const rows = Array.isArray(body) ? body.filter(isEquipmentHit) : []
        setHits(rows)
        setStatus(rows.length === 0 ? 'empty' : 'idle')
      }).catch(() => {
        setHits([])
        setStatus('error')
      })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [companyId, query, draft.id, draft.requiresEquipment])

  function addEquipment(hit: EquipmentHit) {
    if (!hit.available) return
    const alreadyHere = draft.equipment.filter((item) => item.productId === hit.id).length
    const usedElsewhere = (taken.products.get(hit.id) ?? 0) - alreadyHere
    if (usedElsewhere + alreadyHere + 1 > hit.availableQuantity) return
    if (hit.requiresSerial && hit.serialNumber && taken.serials.has(hit.serialNumber.toUpperCase())) return
    const warehouse = hit.warehouses[0]
    onChange({
      equipment: [...draft.equipment, {
        productId: hit.id,
        warehouseId: warehouse?.id ?? '',
        serialNumber: hit.serialNumber ?? '',
        code: hit.code,
        name: hit.name,
        type: hit.type,
        brand: hit.brand ?? '',
        model: hit.model ?? '',
        warehouseName: warehouse?.name ?? '',
      }],
      requiresEquipment: true,
    })
    setQuery('')
    setHits([])
  }

  return (
    <div className="grid">
      <div className="field full">
        <label className="checkline">
          <input
            type="checkbox"
            checked={!draft.requiresEquipment}
            onChange={(event) => onChange({ requiresEquipment: !event.target.checked, equipment: event.target.checked ? [] : draft.equipment, equipmentDeliveryMode: event.target.checked ? 'Sin equipos' : draft.equipmentDeliveryMode })}
          />
          Este servicio no requiere equipos
        </label>
      </div>
      {draft.requiresEquipment ? (
        <div className="field full lookup-wrap">
          <label className="lbl">Buscar equipo</label>
          <input className="control" value={query} placeholder="Buscar por nombre, código, marca, modelo o número de serie" onChange={(event) => setQuery(event.target.value)} />
          {status === 'loading' ? <p className="hint">Buscando en inventario…</p> : null}
          {status === 'empty' ? <p className="hint">No se encontraron equipos.</p> : null}
          {status === 'error' ? <p className="error">No se pudo consultar el inventario.</p> : null}
          {hits.length > 0 ? (
            <ul className="suggest">
              {hits.map((hit) => (
                <li key={hit.id}>
                  <button type="button" disabled={!hit.available} onClick={() => addEquipment(hit)}>
                    <b>{hit.code} · {hit.name}</b>
                    <small>{[hit.type, hit.brand, hit.model, hit.serialNumber, hit.available ? `Disponible (${hit.availableQuantity})` : 'No disponible', hit.warehouses.map((item) => item.name).join(', ')].filter(Boolean).join(' · ')}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {draft.equipment.length > 0 ? (
            <ul className="equipment-list">
              {draft.equipment.map((item, index) => (
                <li key={`${item.productId}-${index}`}>
                  <span>{[item.code, item.name, item.brand, item.model, item.serialNumber, item.warehouseName].filter(Boolean).join(' · ')}</span>
                  <button type="button" className="btn ghost" onClick={() => onChange({ equipment: draft.equipment.filter((_, current) => current !== index) })}>Quitar</button>
                </li>
              ))}
            </ul>
          ) : <p className="hint">Seleccione uno o varios equipos disponibles.</p>}
        </div>
      ) : null}
      <div className="field s4">
        <label className="lbl">Modalidad de entrega de equipos <span className="req">*</span></label>
        <select className="control" value={draft.equipmentDeliveryMode} onChange={(event) => onChange({ equipmentDeliveryMode: event.target.value })}>
          <option value="">Seleccionar</option>
          {['Comodato', 'Equipos propios del cliente', 'Venta', 'Sin equipos'].map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>
      <div className="field s4">
        <label className="lbl">Descripción de equipos <span className="optional">Opcional</span></label>
        <input className="control" value={draft.equipmentDescription} onChange={(event) => onChange({ equipmentDescription: event.target.value })} />
      </div>
      <div className="field s4">
        <label className="lbl">Estado del servicio <span className="req">*</span></label>
        <select className="control" value={draft.recordedStatus} onChange={(event) => onChange({ recordedStatus: event.target.value })}>
          <option value="">Seleccionar</option>
          {['Pre-registro', 'Pendiente de instalación', 'Activo', 'Desactivado', 'Baja'].map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>
      <div className="field s4">
        <label className="lbl">Fecha de activación <span className="optional">Opcional</span></label>
        <input className="control" type="date" value={draft.activatedOn} onChange={(event) => onChange({ activatedOn: event.target.value })} />
      </div>
      <div className="field s4">
        <label className="lbl">Fecha de desactivación <span className="optional">Opcional</span></label>
        <input className="control" type="date" value={draft.deactivatedOn} onChange={(event) => onChange({ deactivatedOn: event.target.value })} />
      </div>
      <div className="field s4">
        <label className="lbl">Estado de recojo de equipos <span className="optional">Opcional</span></label>
        <select className="control" value={draft.equipmentPickupStatus} onChange={(event) => onChange({ equipmentPickupStatus: event.target.value })}>
          <option value="NA">No aplica</option>
          <option value="Pendiente">Pendiente</option>
          <option value="Recogido">Recogido</option>
          <option value="Entregado al cliente">Entregado al cliente</option>
        </select>
      </div>
      {customerType === 'DOMESTIC' ? (
        <div className="field s4">
          <label className="lbl">Técnico / instalador <span className="optional">Opcional</span></label>
          <input className="control" value={draft.technicianName} onChange={(event) => onChange({ technicianName: event.target.value, technicianEmployeeId: '' })} />
        </div>
      ) : null}
      {canSeeEquipment ? (
        <>
          <div className="field s4">
            <label className="lbl">IP / nombre Wi-Fi / router <span className="optional">Opcional</span></label>
            <input className="control" value={draft.equipmentIp} onChange={(event) => onChange({ equipmentIp: event.target.value })} />
          </div>
          <div className="field s4">
            <label className="lbl">Contraseña del equipo / Wi-Fi <span className="optional">Opcional</span></label>
            <div className="password-wrap">
              <input className="control" type={showPassword ? 'text' : 'password'} value={draft.equipmentPassword} onChange={(event) => onChange({ equipmentPassword: event.target.value })} autoComplete="new-password" />
              <button type="button" className="password-toggle" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowPassword((value) => !value)}>
                <EyeIcon off={showPassword} />
              </button>
            </div>
          </div>
        </>
      ) : null}
      {customerType === 'DOMESTIC' ? (
        <div className="field s4">
          <label className="lbl">Servicio IPTV <span className="req">*</span></label>
          <div className="choice-row">
            <label className={`choice ${draft.iptvEnabled === 'YES' ? 'active' : ''}`}><input type="radio" name={`iptv-${draft.key}`} checked={draft.iptvEnabled === 'YES'} onChange={() => onChange({ iptvEnabled: 'YES' })} /> Sí</label>
            <label className={`choice ${draft.iptvEnabled === 'NO' ? 'active' : ''}`}><input type="radio" name={`iptv-${draft.key}`} checked={draft.iptvEnabled === 'NO'} onChange={() => onChange({ iptvEnabled: 'NO', iptvNote: '' })} /> No</label>
          </div>
        </div>
      ) : null}
      {customerType === 'DOMESTIC' && draft.iptvEnabled === 'YES' ? (
        <div className="field s8">
          <label className="lbl">Descripción IPTV <span className="req">*</span></label>
          <input className="control" value={draft.iptvNote} onChange={(event) => onChange({ iptvNote: event.target.value })} />
        </div>
      ) : null}
      <div className="field full">
        <label className="lbl">Observaciones <span className="optional">Opcional</span></label>
        <input className="control" value={draft.observations} onChange={(event) => onChange({ observations: event.target.value })} />
      </div>
    </div>
  )
}

interface EquipmentHit {
  id: string
  code: string
  name: string
  type: string
  brand: string | null
  model: string | null
  serialNumber: string | null
  requiresSerial: boolean
  available: boolean
  availableQuantity: number
  warehouses: Array<{ id: string; name: string; quantity: number }>
}

function isEquipmentHit(value: unknown): value is EquipmentHit {
  return typeof value === 'object' && value !== null && 'id' in value && typeof (value as { id: unknown }).id === 'string' && 'code' in value
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : value == null ? '' : String(value)
}

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.7" />
      {off ? <path d="M4 20 20 4" fill="none" stroke="currentColor" strokeWidth="1.7" /> : null}
    </svg>
  )
}
