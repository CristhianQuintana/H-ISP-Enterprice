import { useEffect, useMemo, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { addContractValidity, capacityNumberError } from './contract-validity.ts'
import { tx } from '../../shared/i18n/i18n.tsx'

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
  billingPeriod: string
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
  catalogOrigin: 'CATALOG' | 'CUSTOM'
  customDescription: string
  billingDateMode: 'AUTOMATIC' | 'CUSTOM'
  billingDate: string
}

const OTHER_SERVICE = 'Otro'

function isOtherServiceName(name: string) {
  return name.trim().toLowerCase() === OTHER_SERVICE.toLowerCase()
}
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
  billingPeriod: string
  description: string | null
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
    billingPeriod: 'MONTHLY',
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
    catalogOrigin: 'CATALOG',
    customDescription: '',
    billingDateMode: 'AUTOMATIC',
    billingDate: '',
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
    billingPeriod: text(row.billingPeriod) || 'MONTHLY',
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
    catalogOrigin: row.catalogOrigin === 'CUSTOM' ? 'CUSTOM' : 'CATALOG',
    customDescription: text(row.customDescription),
    billingDateMode: row.billingDateMode === 'CUSTOM' ? 'CUSTOM' : 'AUTOMATIC',
    billingDate: text(row.billingDate).slice(0, 10),
    requiresEquipment: row.requiresEquipment !== false,
    equipment: assignments.flatMap((item) => {
      if (!item || typeof item !== 'object')
  return []
      const record = item as Record<string, unknown>
      const productId = text(record.productId)
      if (!productId)
  return []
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

function segmentLabel(value?: string) {
  if (value === 'DOMESTIC')
  return tx('Residencial')
  if (value === 'CORPORATE')
  return tx('Empresarial')
  if (value === 'OTHER')
  return tx('Otros')
  if (value === 'BOTH')
  return tx('Ambos')
  return ''
}

function capacityRequired(draft: ServiceDraft, selected?: CatalogServiceOffer) {
  if (draft.capacity.trim())
  return true
  return selected?.category === 'Conectividad' || selected?.category === 'Paquete combinado'
}

function splitCapacity(capacity: string, unit: string): { capacity: string; unit: string } {
  if (unit)
  return { capacity, unit }
  const match = capacity.trim().match(/^(\d+(?:\.\d+)?)\s*(Kbps|Mbps|Gbps)$/i)
  if (match) {
    const found = CAPACITY_UNITS.find((item) => item.toLowerCase() === match[2]?.toLowerCase()) ?? 'Mbps'
    return { capacity: match[1] ?? '', unit: found }
  }
  return { capacity, unit: unit || '' }
}

export function catalogRequiresPlan(draft: ServiceDraft, catalogs: { services: CatalogServiceOffer[] }): boolean {
  if (draft.catalogOrigin === 'CUSTOM')
  return false
  if (draft.id && !draft.planId.trim())
  return false
  return catalogs.services.length > 0 || Boolean(draft.name.trim())
}

export function normalizeMoneyInput(value: string): string {
  const cleaned = value.replace(/[^\d.,]/g, '').replace(',', '.')
  const [whole = '', ...rest] = cleaned.split('.')
  const decimals = rest.join('').slice(0, 2)
  return rest.length > 0 ? `${whole}.${decimals}` : whole
}

export function moneyFieldError(value: string, required: boolean, label: string): string | null {
  const text = value.trim().replace(',', '.')
  if (!text)
  return required ? tx('Ingrese {v0}.', { v0: label }) : null
  if (!/^\d+(\.\d{1,2})?$/.test(text))
  return tx('{v0} debe ser un monto mayor o igual a 0 con hasta dos decimales.', { v0: label })
  return null
}

export function commercialErrors(draft: ServiceDraft, requireCatalogPlan = false, catalogs?: { services: CatalogServiceOffer[] }): Record<string, string> {
  const errors: Record<string, string> = {}
  const custom = draft.catalogOrigin === 'CUSTOM'
  const selected = catalogs?.services.find((item) => item.name === draft.name)
  if (!custom && !draft.name.trim()) errors.name = 'Seleccione el servicio.'
  if (custom) {
    if (!draft.name.trim() || isOtherServiceName(draft.name) || draft.name.trim() === 'Personalizado') errors.customName = 'Indique el nombre del servicio personalizado.'
    if (!draft.customDescription.trim()) errors.customDescription = 'Indique la descripción del servicio personalizado.'
  } else if ((requireCatalogPlan && !draft.planId.trim() && !draft.id) || !draft.serviceType.trim()) {
    errors.planId = 'Seleccione el tipo o plan.'
  }
  const capacityNeeded = capacityRequired(draft, selected) || Boolean(draft.capacity.trim())
  if (capacityNeeded) {
    const capacityIssue = !draft.capacity.trim() ? tx('Indique la capacidad.') : capacityNumberError(draft.capacity)
    if (capacityIssue) errors.capacity = capacityIssue
    if (!CAPACITY_UNITS.includes(draft.capacityUnit) || draft.capacityUnit === 'No aplica') errors.capacityUnit = 'Seleccione la unidad.'
  }
  if (!draft.agreement.trim()) errors.agreement = 'Seleccione el convenio.'
  if (!draft.contractDocumentType.trim()) errors.contractDocumentType = 'Seleccione el tipo de comprobante.'
  if (!draft.currency.trim()) errors.currency = 'Seleccione la moneda.'
  const installIssue = moneyFieldError(draft.installationPrice, false, 'el precio de instalación')
  if (installIssue) errors.installationPrice = installIssue
  const rentIssue = moneyFieldError(draft.rentPrice, true, 'el precio de renta')
  if (rentIssue) errors.rentPrice = rentIssue
  if (!draft.billingPeriod.trim()) errors.billingPeriod = 'Seleccione la periodicidad.'
  const amount = draft.validityAmount.trim()
  if (amount && (!/^\d+$/.test(amount) || Number(amount) <= 0)) errors.validityAmount = 'La duración debe ser un entero mayor que cero.'
  if (!draft.openEndedValidity && draft.validUntil && draft.contractDate && draft.validUntil < draft.contractDate) {
    errors.validUntil = 'La fecha de vencimiento no puede ser anterior al inicio.'
  }
  return errors
}

export function commercialValid(draft: ServiceDraft, requireCatalogPlan = false, catalogs?: { services: CatalogServiceOffer[] }): boolean {
  return Object.keys(commercialErrors(draft, requireCatalogPlan, catalogs)).length === 0
}

export function serviceHasIptv(draft: ServiceDraft): boolean {
  return draft.name.trim().toLocaleLowerCase('es') === 'iptv'
}

export function equipmentErrors(draft: ServiceDraft, _customerType: 'DOMESTIC' | 'CORPORATE'): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!draft.equipmentDeliveryMode.trim()) errors.equipmentDeliveryMode = 'Seleccione la modalidad de entrega.'
  if (!draft.recordedStatus.trim()) errors.recordedStatus = 'Seleccione el estado del servicio.'
  if (draft.requiresEquipment && draft.equipment.length === 0) errors.equipment = 'Seleccione al menos un equipo o indique que no se requieren.'
  if (draft.billingDateMode === 'CUSTOM' && !draft.billingDate) errors.billingDate = 'Indique la fecha de cobro.'
  if (draft.technicianName.trim() && !draft.technicianEmployeeId.trim() && !draft.id) errors.technician = 'Seleccione el técnico desde el listado de personal.'
  return errors
}

export function equipmentValid(draft: ServiceDraft, customerType: 'DOMESTIC' | 'CORPORATE'): boolean {
  return Object.keys(equipmentErrors(draft, customerType)).length === 0
}

export function draftPayload(draft: ServiceDraft, customerType: 'DOMESTIC' | 'CORPORATE') {
  const validityAmount = draft.validityAmount.trim() ? Number(draft.validityAmount) : null
  return {
    name: draft.name.trim(),
    serviceType: draft.serviceType.trim() || null,
    planName: draft.serviceType.trim() || null,
    planId: draft.planId.trim() || null,
    billingPeriod: draft.billingPeriod.trim() || null,
    technology: draft.technology.trim() || null,
    capacity: draft.capacity.trim() || null,
    capacityUnit: draft.capacityUnit.trim() || null,
    agreement: draft.agreement.trim() || null,
    currency: draft.currency || null,
    installationPrice: draft.installationPrice.trim().replace(',', '.') || null,
    rentPrice: draft.rentPrice.trim().replace(',', '.') || null,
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
    catalogOrigin: draft.catalogOrigin,
    customDescription: draft.catalogOrigin === 'CUSTOM' ? (draft.customDescription.trim() || null) : null,
    billingDateMode: draft.billingDateMode,
    billingDate: draft.billingDateMode === 'CUSTOM' ? (draft.billingDate || null) : null,
    equipmentDeliveryMode: draft.equipmentDeliveryMode.trim() || null,
    equipmentDescription: draft.equipmentDescription.trim() || draft.equipment.map((item) => [item.code, item.name, item.serialNumber].filter(Boolean).join(' · ')).join('; ') || null,
    equipmentIp: draft.equipmentIp.trim() || null,
    equipmentPassword: draft.equipmentPassword || null,
    technicianName: customerType === 'DOMESTIC' ? (draft.technicianName.trim() || null) : null,
    technicianEmployeeId: customerType === 'DOMESTIC' ? (draft.technicianEmployeeId.trim() || null) : null,
    iptvEnabled: customerType === 'DOMESTIC' ? serviceHasIptv(draft) : false,
    iptvNote: customerType === 'DOMESTIC' && serviceHasIptv(draft) ? (draft.iptvNote.trim() || draft.observations.trim() || draft.serviceType.trim() || 'IPTV') : null,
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
  showErrors = false,
  onAdd,
  onRemove,
  onChange,
}: {
  existing: ServiceDraft[]
  pending: ServiceDraft[]
  canManageServices: boolean
  catalogs: { services: CatalogServiceOffer[] }
  showErrors?: boolean
  onAdd: () => void
  onRemove: (draft: ServiceDraft) => void
  onChange: (key: string, patch: Partial<ServiceDraft>) => void
}) {
  const rows = [...existing, ...pending]
  return (
    <section className="panel">
      <div className="panel-title">
        <div>
          <h2>{tx('Servicios del cliente')}</h2>
          <p>{tx('Registra uno o varios servicios asociados a este cliente.')}</p>
        </div>
        <div className="edit-service-head">
          <span className="section-tag">{tx('PASO 3 / 4')}</span>
          {canManageServices ? <button type="button" className="btn primary" onClick={onAdd}>{tx('+ Agregar servicio')}</button> : null}
        </div>
      </div>
      {rows.length === 0 ? <p className={`hint${showErrors ? ' error' : ''}`}>{tx('Pulse «Agregar servicio» para registrar el primer servicio del cliente.')}</p> : null}
      <div className="edit-service-list">
        {rows.map((service, index) => {
          const complete = commercialValid(service, catalogRequiresPlan(service, catalogs), catalogs)
          const expanded = !service.collapsed || (showErrors && !complete)
          return (
            <article key={service.key} className={`edit-service-card ${service.id ? '' : 'pending'}`}>
              <div className="edit-service-card-head">
                <div>
                  <b>{tx('Servicio')} {index + 1}{service.name ? ` · ${service.name}` : ''}</b>
                  <small>{complete ? tx('Completado') : tx('Pendiente')}{service.capacity && service.capacityUnit ? ` · ${service.capacity} ${service.capacityUnit}` : ''}</small>
                </div>
                <div className="edit-service-head">
                  <button type="button" className="btn ghost" onClick={() => onChange(service.key, { collapsed: !service.collapsed })}>
                    {service.collapsed ? tx('Expandir') : tx('Contraer')}
                  </button>
                  {canManageServices ? <button type="button" className="btn ghost" onClick={() => onRemove(service)}>{tx('Quitar')}</button> : null}
                </div>
              </div>
              {expanded ? <ServiceCommercialFields draft={service} catalogs={catalogs} showErrors={showErrors} onChange={(patch) => onChange(service.key, patch)} /> : null}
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
  showErrors = false,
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
  showErrors?: boolean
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
          <h2>{tx('Equipos por servicio')}</h2>
          <p>{tx('Selecciona los equipos que corresponden a cada servicio contratado.')}</p>
        </div>
        <span className="section-tag">{tx('PASO 4 / 4')}</span>
      </div>
      {rows.length === 0 ? <p className="hint">{tx('No hay servicios para asignar equipos.')}</p> : null}
      <div className="edit-service-list">
        {rows.map((service, index) => (
          <article key={service.key} className={`edit-service-card ${service.id ? '' : 'pending'}`}>
            <div className="edit-service-card-head">
              <div>
                <b>{tx('Servicio')} {index + 1} — {service.name || tx('Sin denominación')}</b>
                <small>{tx('Datos operativos y equipos de este servicio.')}</small>
              </div>
            </div>
            {canManageServices || !service.id || createMode ? (
              <ServiceEquipmentFields
                draft={service}
                customerType={customerType}
                companyId={companyId}
                canSeeEquipment={canSeeEquipment}
                taken={taken}
                showErrors={showErrors}
                onChange={(patch) => onChange(service.key, patch)}
              />
            ) : (
              <div className="edit-service-meta">
                <span>{tx('Entrega:')} {service.equipmentDeliveryMode || '—'}</span>
                <span>{tx('Estado:')} {service.recordedStatus || '—'}</span>
                <span>{tx('Equipos:')} {service.requiresEquipment ? (service.equipment.map((item) => item.name).join(', ') || '—') : tx('No requiere')}</span>
                <span>{tx('IPTV:')} {serviceHasIptv(service) ? tx('Sí') : tx('No')}</span>
              </div>
            )}
          </article>
        ))}
      </div>
      <div className="grid" style={{ marginTop: 12 }}>
        <div className="field full">
          <label className="lbl" htmlFor="edit-notes">{tx('Observaciones del cliente')} <span className="optional">{tx('Opcional')}</span></label>
          <textarea id="edit-notes" className="control" value={notes} onChange={(event) => onNotes(event.target.value)} />
        </div>
        {createMode ? (
          <div className="field full">
            <label className={`checkline${showErrors && reviewed !== true ? ' is-invalid' : ''}`}>
              <input type="checkbox" checked={reviewed === true} onChange={(event) => onReviewed?.(event.target.checked)} />
              {tx('He revisado que la empresa, documento, direcciones, servicios y equipos sean correctos.')}
            </label>
            {showErrors && reviewed !== true ? <p className="error">{tx('Confirme la revisión de los datos antes de registrar.')}</p> : null}
          </div>
        ) : (
          <div className="field full">
            <div className="notice">{tx('Al guardar se actualizarán la ficha del cliente y los servicios nuevos o modificados. Los servicios existentes no se duplican.')}</div>
          </div>
        )}
      </div>
    </section>
  )
}

function fieldIssue(showErrors: boolean, value: string, issue?: string): string | null {
  if (!issue)
  return null
  if (showErrors)
  return issue
  return value.trim() ? issue : null
}

function ServiceCommercialFields({ draft, catalogs, showErrors = false, onChange }: { draft: ServiceDraft; catalogs: { services: CatalogServiceOffer[] }; showErrors?: boolean; onChange: (patch: Partial<ServiceDraft>) => void }) {
  const custom = draft.catalogOrigin === 'CUSTOM'
  const selected = catalogs.services.find((item) => item.name === draft.name)
  const plans = selected?.plans ?? []
  const errors = commercialErrors(draft, catalogRequiresPlan(draft, catalogs), catalogs)
  const amount = Number(draft.validityAmount)
  const calculated = draft.contractDate && Number.isInteger(amount) && amount > 0
    ? addContractValidity(draft.contractDate, amount, draft.validityUnit)
    : null
  const showRecalc = Boolean(calculated && draft.validUntilManual && draft.validUntil !== calculated)
  const nameError = fieldIssue(showErrors, custom ? '' : draft.name, errors.name)
  const customNameError = fieldIssue(showErrors, isOtherServiceName(draft.name) || draft.name === 'Personalizado' ? '' : draft.name, errors.customName)
  const customDescriptionError = fieldIssue(showErrors, draft.customDescription, errors.customDescription)
  const planError = fieldIssue(showErrors, draft.planId || draft.serviceType, errors.planId)
  const capacityError = fieldIssue(showErrors, draft.capacity, errors.capacity)
  const unitError = fieldIssue(showErrors, draft.capacityUnit === 'No aplica' && errors.capacityUnit ? '' : draft.capacityUnit, errors.capacityUnit)
  const agreementError = fieldIssue(showErrors, draft.agreement, errors.agreement)
  const documentError = fieldIssue(showErrors, draft.contractDocumentType, errors.contractDocumentType)
  const currencyError = fieldIssue(showErrors, draft.currency, errors.currency)
  const installError = fieldIssue(showErrors, draft.installationPrice, errors.installationPrice)
  const rentError = fieldIssue(showErrors, draft.rentPrice, errors.rentPrice)
  const periodError = fieldIssue(showErrors, draft.billingPeriod, errors.billingPeriod)
  const validityError = fieldIssue(showErrors, draft.validityAmount, errors.validityAmount)
  const untilError = fieldIssue(showErrors, draft.validUntil, errors.validUntil)
  const currencyLabel = draft.currency === 'USD' ? 'USD' : draft.currency === 'PEN' ? 'PEN' : ''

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
        <label className="lbl">{tx('Servicio')} <span className="req">*</span></label>
        <select className={`control${nameError ? ' is-invalid' : ''}`} value={custom ? (catalogs.services.find((item) => isOtherServiceName(item.name))?.name ?? OTHER_SERVICE) : draft.name} onChange={(event) => {
          const selectedName = event.target.value
          if (isOtherServiceName(selectedName)) {
            onChange({ catalogOrigin: 'CUSTOM', name: draft.catalogOrigin === 'CUSTOM' ? draft.name : '', serviceType: OTHER_SERVICE, planId: '', billingPeriod: 'MONTHLY', capacity: '', capacityUnit: 'Mbps', technology: '', installationPrice: '', rentPrice: '', currency: 'PEN', observations: '' })
            return
          }
          const selected = catalogs.services.find((item) => item.name === selectedName)
          onChange({ catalogOrigin: 'CATALOG', customDescription: '', name: selectedName, serviceType: '', planId: '', billingPeriod: 'MONTHLY', capacity: '', capacityUnit: selected?.category === 'Televisión' || selected?.category === 'Telefonía' ? tx('No aplica') : tx('Mbps'), technology: '', installationPrice: '', rentPrice: '', currency: 'PEN', observations: '' })
        }}>
          <option value="">{tx('Seleccionar')}</option>
          {draft.name && !custom && !catalogs.services.some((item) => item.name === draft.name) ? <option value={draft.name}>{draft.name}</option> : null}
          {custom && !catalogs.services.some((item) => isOtherServiceName(item.name)) ? <option value={OTHER_SERVICE}>{OTHER_SERVICE}</option> : null}
          {catalogs.services.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
        </select>
        {nameError ? <p className="error">{nameError}</p> : null}
      </div>
      {custom ? (
        <>
          <div className="field s4">
            <label className="lbl">{tx('Nombre del servicio')} <span className="req">*</span></label>
            <input className={`control${customNameError ? ' is-invalid' : ''}`} value={isOtherServiceName(draft.name) || draft.name === 'Personalizado' ? '' : draft.name} onChange={(event) => onChange({ name: event.target.value, catalogOrigin: 'CUSTOM', serviceType: OTHER_SERVICE, planId: '' })} />
            {customNameError ? <p className="error">{customNameError}</p> : null}
          </div>
          <div className="field s5">
            <label className="lbl">{tx('Descripción o detalle')} <span className="req">*</span></label>
            <input className={`control${customDescriptionError ? ' is-invalid' : ''}`} value={draft.customDescription} onChange={(event) => onChange({ customDescription: event.target.value, catalogOrigin: 'CUSTOM' })} />
            {customDescriptionError ? <p className="error">{customDescriptionError}</p> : null}
          </div>
        </>
      ) : (
      <div className="field s3">
        <label className="lbl">{tx('Tipo de servicio')} <span className="req">*</span></label>
        {plans.length === 0 ? (
          <p className={`hint${planError ? ' error' : ''}`}>{draft.name ? tx('Este servicio no tiene planes activos disponibles para contratación.') : tx('Seleccione un servicio para ver sus planes.')}</p>
        ) : (
        <select className={`control${planError ? ' is-invalid' : ''}`} value={draft.planId} onChange={(event) => {
          const plan = plans.find((item) => item.id === event.target.value)
          if (!plan) {
            onChange({ serviceType: '', planId: '' })
            return
          }
          onChange({
            planId: plan.id,
            serviceType: plan.name,
            capacity: plan.capacity ?? '',
            capacityUnit: plan.capacity ? (plan.capacityUnit || tx('Mbps')) : tx('No aplica'),
            technology: plan.technology ?? '',
            installationPrice: plan.installationPrice ?? '',
            rentPrice: plan.recurringPrice ?? '',
            currency: plan.currency || 'PEN',
            billingPeriod: plan.billingPeriod || 'MONTHLY',
            observations: plan.description ?? '',
          })
        }}>
          <option value="">{tx('Seleccionar')}</option>
          {draft.planId && !plans.some((item) => item.id === draft.planId) ? <option value={draft.planId}>{draft.serviceType || tx('Plan contratado')}</option> : null}
          {plans.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        )}
        {planError ? <p className="error">{planError}</p> : null}
        {draft.planId && plans.find((item) => item.id === draft.planId)?.description ? <p className="hint">{plans.find((item) => item.id === draft.planId)?.description}</p> : null}
      </div>
      )}
      <div className="field s3">
        <label className="lbl">{tx('Segmento')}</label>
        <input className="control" value={segmentLabel(plans.find((item) => item.id === draft.planId)?.segment)} readOnly />
      </div>
      <div className="field s3">
        <label className="lbl">{tx('Tecnología')}</label>
        <input className="control" value={draft.technology} onChange={(event) => onChange({ technology: event.target.value })} />
      </div>
      <div className="field s3">
        <label className="lbl">{tx('Capacidad / ancho de banda')} {capacityRequired(draft, selected) ? <span className="req">*</span> : <span className="optional">{tx('Opcional')}</span>}</label>
        <input className={`control${capacityError ? ' is-invalid' : ''}`} inputMode="decimal" value={draft.capacity} onChange={(event) => onChange({ capacity: event.target.value.replace(/[^\d.]/g, '') })} />
        {capacityError ? <p className="error">{capacityError}</p> : null}
      </div>
      <div className="field s3">
        <label className="lbl">{tx('Unidad')} {capacityRequired(draft, selected) ? <span className="req">*</span> : <span className="optional">{tx('Opcional')}</span>}</label>
        <select className={`control${unitError ? ' is-invalid' : ''}`} value={draft.capacityUnit} onChange={(event) => onChange({ capacityUnit: event.target.value })}>
          <option value="">{tx('Seleccionar')}</option>
          {draft.capacityUnit && !CAPACITY_UNITS.includes(draft.capacityUnit) ? <option value={draft.capacityUnit}>{draft.capacityUnit}</option> : null}
          {CAPACITY_UNITS.map((item) => <option key={item} value={item}>{tx(item)}</option>)}
        </select>
        {unitError ? <p className="error">{unitError}</p> : null}
      </div>
      <div className="field s3">
        <label className="lbl">{tx('Convenio')} <span className="req">*</span></label>
        <select className={`control${agreementError ? ' is-invalid' : ''}`} value={draft.agreement} onChange={(event) => onChange({ agreement: event.target.value })}>
          <option value="">{tx('Seleccionar')}</option>
          <option value="No">{tx('No')}</option>
          <option value="Sí">{tx('Sí')}</option>
        </select>
        {agreementError ? <p className="error">{agreementError}</p> : null}
      </div>
      <div className="field s3">
        <label className="lbl">{tx('Tipo de comprobante de pago')} <span className="req">*</span></label>
        <select className={`control${documentError ? ' is-invalid' : ''}`} value={draft.contractDocumentType} onChange={(event) => onChange({ contractDocumentType: event.target.value })}>
          <option value="">{tx('Seleccionar')}</option>
          <option value="Recibo">{tx('Recibo')}</option>
          <option value="Factura">{tx('Factura')}</option>
          <option value="Otro">{tx('Otro')}</option>
        </select>
        {documentError ? <p className="error">{documentError}</p> : null}
      </div>
      <div className="field s3">
        <label className="lbl">{tx('Moneda')} <span className="req">*</span></label>
        <select className={`control${currencyError ? ' is-invalid' : ''}`} value={draft.currency} onChange={(event) => onChange({ currency: event.target.value })}>
          <option value="">{tx('Seleccionar')}</option>
          <option value="PEN">{tx('PEN - Soles')}</option>
          <option value="USD">{tx('USD - Dólares')}</option>
        </select>
        {currencyError ? <p className="error">{currencyError}</p> : null}
      </div>
      <div className="field s3">
        <label className="lbl">{tx('Precio de instalación')}{currencyLabel ? ` (${currencyLabel})` : ''} <span className="optional">{tx('Opcional')}</span></label>
        <input className={`control${installError ? ' is-invalid' : ''}`} inputMode="decimal" value={draft.installationPrice} onChange={(event) => onChange({ installationPrice: normalizeMoneyInput(event.target.value) })} />
        {installError ? <p className="error">{installError}</p> : null}
      </div>
      <div className="field s3">
        <label className="lbl">{tx('Precio de renta')}{currencyLabel ? ` (${currencyLabel})` : ''} <span className="req">*</span></label>
        <input className={`control${rentError ? ' is-invalid' : ''}`} inputMode="decimal" value={draft.rentPrice} onChange={(event) => onChange({ rentPrice: normalizeMoneyInput(event.target.value) })} />
        {rentError ? <p className="error">{rentError}</p> : null}
      </div>
      <div className="field s3">
        <label className="lbl">{tx('Periodicidad')} <span className="req">*</span></label>
        <select className={`control${periodError ? ' is-invalid' : ''}`} value={draft.billingPeriod} onChange={(event) => onChange({ billingPeriod: event.target.value })}>
          <option value="MONTHLY">{tx('Mensual')}</option>
          <option value="WEEKLY">{tx('Semanal')}</option>
          <option value="YEARLY">{tx('Anual')}</option>
          <option value="ONE_TIME">{tx('Pago único')}</option>
        </select>
        {periodError ? <p className="error">{periodError}</p> : null}
      </div>
      <div className="field full">
        <label className="lbl">{tx('Descripción / características')}</label>
        <input className="control" value={draft.observations} onChange={(event) => onChange({ observations: event.target.value })} />
      </div>
      <div className="field s4">
        <label className="lbl">{tx('Número de contrato / O.S.')} <span className="optional">{tx('Opcional')}</span></label>
        <input className="control" value={draft.contractNumber} onChange={(event) => onChange({ contractNumber: event.target.value })} />
      </div>
      <div className="field s2">
        <label className="lbl">{tx('Fecha de contrato / O.S.')} <span className="optional">{tx('Inicio de vigencia')}</span></label>
        <input className="control" type="date" value={draft.contractDate} onChange={(event) => patchValidity({ contractDate: event.target.value })} />
      </div>
      <div className="field full validity-box">
        <label className="lbl">{tx('Vigencia del contrato')}</label>
        <div className="validity-grid">
          <div>
            <span className="optional">{tx('Duración')}</span>
            <input className={`control${validityError ? ' is-invalid' : ''}`} inputMode="numeric" value={draft.validityAmount} disabled={draft.openEndedValidity} onChange={(event) => patchValidity({ validityAmount: event.target.value.replace(/\D/g, '') })} />
          </div>
          <div>
            <span className="optional">{tx('Unidad')}</span>
            <select className="control" value={draft.validityUnit} disabled={draft.openEndedValidity} onChange={(event) => patchValidity({ validityUnit: event.target.value as 'MONTHS' | 'DAYS' })}>
              <option value="MONTHS">{tx('Meses')}</option>
              <option value="DAYS">{tx('Días')}</option>
            </select>
          </div>
          <div>
            <span className="optional">{tx('Fecha de vencimiento')}</span>
            <input
              className={`control${untilError ? ' is-invalid' : ''}`}
              type="date"
              value={draft.validUntil}
              disabled={draft.openEndedValidity}
              onChange={(event) => onChange({ validUntil: event.target.value, validUntilManual: true })}
            />
          </div>
        </div>
        <label className="checkline">
          <input type="checkbox" checked={draft.openEndedValidity} onChange={(event) => patchValidity({ openEndedValidity: event.target.checked, validityAmount: event.target.checked ? '' : draft.validityAmount })} />
          {tx('Vigencia sin vencimiento')}
        </label>
        {validityError ? <p className="error">{validityError}</p> : null}
        {untilError ? <p className="error">{untilError}</p> : null}
        {showRecalc ? <button type="button" className="btn secondary" onClick={() => calculated && onChange({ validUntil: calculated, validUntilManual: false })}>{tx('Recalcular vencimiento')}</button> : null}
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
  showErrors = false,
  onChange,
}: {
  draft: ServiceDraft
  customerType: 'DOMESTIC' | 'CORPORATE'
  companyId: string
  canSeeEquipment: boolean
  taken: { serials: Set<string>; products: Map<string, number> }
  showErrors?: boolean
  onChange: (patch: Partial<ServiceDraft>) => void
}) {
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<EquipmentHit[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'empty' | 'error'>('idle')
  const [showPassword, setShowPassword] = useState(false)
  const errors = equipmentErrors(draft, customerType)
  const deliveryError = fieldIssue(showErrors, draft.equipmentDeliveryMode, errors.equipmentDeliveryMode)
  const statusError = fieldIssue(showErrors, draft.recordedStatus, errors.recordedStatus)
  const equipmentError = showErrors ? errors.equipment ?? null : null
  const billingDateError = fieldIssue(showErrors, draft.billingDate, errors.billingDate)
  const technicianError = showErrors ? errors.technician ?? null : null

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
      void
  apiClient.getJson(`/api/v1/customers/lookups/equipment?${params.toString()}`).then((body) => {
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
            onChange={(event) => onChange({ requiresEquipment: !event.target.checked, equipment: event.target.checked ? [] : draft.equipment, equipmentDeliveryMode: event.target.checked ? tx('Sin equipos') : draft.equipmentDeliveryMode })}
          />
          {tx('Este servicio no requiere equipos')}
        </label>
      </div>
      {draft.requiresEquipment ? (
        <div className="field full lookup-wrap">
          <label className="lbl">{tx('Buscar equipo')}</label>
          <input className="control" value={query} placeholder={tx('Buscar por nombre, código, marca, modelo o número de serie')} onChange={(event) => setQuery(event.target.value)} />
          {status === 'loading' ? <p className="hint">{tx('Buscando en inventario…')}</p> : null}
          {status === 'empty' ? <p className="hint">{tx('No se encontraron equipos.')}</p> : null}
          {status === 'error' ? <p className="error">{tx('No se pudo consultar el inventario.')}</p> : null}
          {hits.length > 0 ? (
            <ul className="suggest">
              {hits.map((hit) => (
                <li key={hit.id}>
                  <button type="button" disabled={!hit.available} onClick={() => addEquipment(hit)}>
                    <b>{hit.code} · {hit.name}</b>
                    <small>{[hit.type, hit.brand, hit.model, hit.serialNumber, hit.available ? tx('Disponible ({v0})', { v0: hit.availableQuantity }) : tx('No disponible'), hit.warehouses.map((item) => item.name).join(', ')].filter(Boolean).join(' · ')}</small>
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
                  <button type="button" className="btn ghost" onClick={() => onChange({ equipment: draft.equipment.filter((_, current) => current !== index) })}>{tx('Quitar')}</button>
                </li>
              ))}
            </ul>
          ) : <p className={`hint${equipmentError ? ' error' : ''}`}>{tx('Seleccione uno o varios equipos disponibles.')}</p>}
          {equipmentError ? <p className="error">{equipmentError}</p> : null}
        </div>
      ) : null}
      <div className="field s4">
        <label className="lbl">{tx('Modalidad de entrega de equipos')} <span className="req">*</span></label>
        <select className={`control${deliveryError ? ' is-invalid' : ''}`} value={draft.equipmentDeliveryMode} onChange={(event) => onChange({ equipmentDeliveryMode: event.target.value })}>
          <option value="">{tx('Seleccionar')}</option>
          {['Comodato', tx('Equipos propios del cliente'), 'Venta', tx('Sin equipos')].map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        {deliveryError ? <p className="error">{deliveryError}</p> : null}
      </div>
      <div className="field s4">
        <label className="lbl">{tx('Descripción de equipos')} <span className="optional">{tx('Opcional')}</span></label>
        <input className="control" value={draft.equipmentDescription} onChange={(event) => onChange({ equipmentDescription: event.target.value })} />
      </div>
      <div className="field s4">
        <label className="lbl">{tx('Estado del servicio')} <span className="req">*</span></label>
        <select className={`control${statusError ? ' is-invalid' : ''}`} value={draft.recordedStatus} onChange={(event) => onChange({ recordedStatus: event.target.value })}>
          <option value="">{tx('Seleccionar')}</option>
          {['Pre-registro', tx('Pendiente de instalación'), 'Activo', 'Desactivado', 'Baja'].map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        {statusError ? <p className="error">{statusError}</p> : null}
      </div>
      <div className="field s4">
        <label className="lbl">{tx('Fecha de activación')} <span className="optional">{tx('Opcional')}</span></label>
        <input className="control" type="date" value={draft.activatedOn} onChange={(event) => onChange({ activatedOn: event.target.value })} />
      </div>
      <div className="field full">
        <label className="checkline">
          <input
            type="checkbox"
            checked={draft.billingDateMode === 'CUSTOM'}
            onChange={(event) => onChange({ billingDateMode: event.target.checked ? 'CUSTOM' : 'AUTOMATIC', billingDate: event.target.checked ? draft.billingDate : '' })}
          />
          {tx('Configurar una fecha de cobro diferente')}
        </label>
      </div>
      {draft.billingDateMode === 'CUSTOM' ? (
        <div className="field s4">
          <label className="lbl">{tx('Fecha de cobro')} <span className="req">*</span></label>
          <input className={`control${billingDateError ? ' is-invalid' : ''}`} type="date" value={draft.billingDate} onChange={(event) => onChange({ billingDate: event.target.value, billingDateMode: 'CUSTOM' })} />
          {billingDateError ? <p className="error">{billingDateError}</p> : null}
        </div>
      ) : null}
      <div className="field s4">
        <label className="lbl">{tx('Fecha de desactivación')} <span className="optional">{tx('Opcional')}</span></label>
        <input className="control" type="date" value={draft.deactivatedOn} onChange={(event) => onChange({ deactivatedOn: event.target.value })} />
      </div>
      <div className="field s4">
        <label className="lbl">{tx('Estado de recojo de equipos')} <span className="optional">{tx('Opcional')}</span></label>
        <select className="control" value={draft.equipmentPickupStatus} onChange={(event) => onChange({ equipmentPickupStatus: event.target.value })}>
          <option value="NA">{tx('No aplica')}</option>
          <option value="Pendiente">{tx('Pendiente')}</option>
          <option value="Recogido">{tx('Recogido')}</option>
          <option value="Entregado al cliente">{tx('Entregado al cliente')}</option>
        </select>
      </div>
      {customerType === 'DOMESTIC' ? (
        <TechnicianLookup
          companyId={companyId}
          employeeId={draft.technicianEmployeeId}
          name={draft.technicianName}
          error={technicianError}
          onChange={onChange}
        />
      ) : null}
      {canSeeEquipment ? (
        <>
          <div className="field s4">
            <label className="lbl">{tx('IP / nombre Wi-Fi / router')} <span className="optional">{tx('Opcional')}</span></label>
            <input className="control" value={draft.equipmentIp} onChange={(event) => onChange({ equipmentIp: event.target.value })} />
          </div>
          <div className="field s4">
            <label className="lbl">{tx('Contraseña del equipo / Wi-Fi')} <span className="optional">{tx('Opcional')}</span></label>
            <div className="password-wrap">
              <input className="control" type={showPassword ? 'text' : 'password'} value={draft.equipmentPassword} onChange={(event) => onChange({ equipmentPassword: event.target.value })} autoComplete="new-password" />
              <button type="button" className="password-toggle" aria-label={showPassword ? tx('Ocultar contraseña') : tx('Mostrar contraseña')} onClick={() => setShowPassword((value) => !value)}>
                <EyeIcon off={showPassword} />
              </button>
            </div>
          </div>
        </>
      ) : null}
      <div className="field full">
        <label className="lbl">{tx('Descripción / características')} <span className="optional">{tx('Opcional')}</span></label>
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

interface TechnicianHit {
  id: string
  fullName: string
  document?: string | null
  jobTitle?: string | null
  areaName?: string | null
  employmentStatus?: string | null
  companyName?: string | null
  secondary: string
}

function TechnicianLookup({
  companyId,
  employeeId,
  name,
  error,
  onChange,
}: {
  companyId: string
  employeeId: string
  name: string
  error?: string | null
  onChange: (patch: Partial<ServiceDraft>) => void
}) {
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<TechnicianHit[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'empty' | 'error'>('idle')

  useEffect(() => {
    if (!companyId || employeeId) return
    const term = query.trim()
    if (term.length < 2) {
      setHits([])
      setStatus('idle')
      return
    }
    setStatus('loading')
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ companyId, q: term })
      void
  apiClient.getJson(`/api/v1/customers/lookups/technicians?${params.toString()}`).then((body) => {
        const rows = Array.isArray(body) ? body.filter(isTechnicianHit) : []
        setHits(rows)
        setStatus(rows.length === 0 ? 'empty' : 'idle')
      }).catch(() => {
        setHits([])
        setStatus('error')
      })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [companyId, query, employeeId])

  return (
    <div className="field s6 lookup-wrap">
      <label className="lbl">{tx('Técnico / instalador')} <span className="optional">{tx('Opcional · buscar en Personal')}</span></label>
      {employeeId || name ? (
        <div className="picked">
          <span>{name || tx('Técnico seleccionado')}</span>
          <button type="button" className="btn ghost" onClick={() => { onChange({ technicianEmployeeId: '', technicianName: '' }); setQuery(''); setHits([]) }}>{tx('Quitar')}</button>
        </div>
      ) : (
        <>
          <input className={`control${error ? ' is-invalid' : ''}`} value={query} placeholder={tx('Buscar por nombre, apellido, documento o cargo')} onChange={(event) => setQuery(event.target.value)} />
          {error ? <p className="error">{error}</p> : null}
          {status === 'loading' ? <p className="hint">{tx('Buscando personal…')}</p> : null}
          {status === 'empty' ? <p className="hint">{tx('No se encontró personal habilitado.')}</p> : null}
          {status === 'error' ? <p className="error">{tx('No se pudo consultar Personal.')}</p> : null}
          {hits.length > 0 ? (
            <ul className="suggest">
              {hits.map((hit) => (
                <li key={hit.id}>
                  <button type="button" onClick={() => { onChange({ technicianEmployeeId: hit.id, technicianName: hit.fullName }); setQuery(''); setHits([]) }}>
                    <b>{hit.fullName}</b>
                    <small>{hit.secondary}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </div>
  )
}

function isTechnicianHit(value: unknown): value is TechnicianHit {
  return typeof value === 'object' && value !== null && 'id' in value && typeof (value as { id: unknown }).id === 'string' && 'fullName' in value && 'secondary' in value
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : value == null ? '' : String(value)
}

export function parseCatalogOffers(body: unknown): CatalogServiceOffer[] {
  if (!Array.isArray(body))
  return []
  return body.flatMap((item) => {
    if (!item || typeof item !== 'object')
  return []
    const row = item as Record<string, unknown>
    if (typeof row.id !== 'string' || typeof row.name !== 'string')
  return []
    const plans = Array.isArray(row.plans) ? row.plans.flatMap((plan) => {
      if (!plan || typeof plan !== 'object')
  return []
      const offer = plan as Record<string, unknown>
      if (typeof offer.id !== 'string' || typeof offer.name !== 'string')
  return []
      if (offer.status && offer.status !== 'ACTIVE')
  return []
      return [{
        id: offer.id,
        name: offer.name,
        segment: text(offer.segment) || 'BOTH',
        capacity: typeof offer.capacity === 'string' ? offer.capacity : null,
        capacityUnit: typeof offer.capacityUnit === 'string' ? offer.capacityUnit : null,
        technology: typeof offer.technology === 'string' ? offer.technology : null,
        installationPrice: text(offer.installationPrice) || '0.00',
        recurringPrice: typeof offer.recurringPrice === 'string' ? offer.recurringPrice : null,
        currency: text(offer.currency) || 'PEN',
        billingPeriod: text(offer.billingPeriod) || 'MONTHLY',
        description: typeof offer.description === 'string' ? offer.description : null,
      }]
    }) : []
    return [{
      id: row.id,
      name: row.name,
      category: text(row.category) || tx('Otros'),
      plans,
    }]
  })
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
