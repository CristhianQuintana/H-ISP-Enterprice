import { useEffect, useMemo, useRef, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './collections-page.css'
import { tx } from '../../shared/i18n/i18n.tsx'

interface CustomerHit {
  id: string
  code: string
  displayName: string
  documentType: string
  documentNumber: string
}

interface ObligationHit {
  id: string
  periodLabel: string | null
  conceptKind: string
  currency: string
  originalAmount: string
  appliedAmount: string
  balanceAmount: string
  status: string
  documentNumber: string | null
}

interface PaymentContext {
  customer: {
    id: string
    displayName: string
    documentType: string
    documentNumber: string
    code: string
    initials: string
    zone: string | null
  }
  service: {
    planName: string | null
    zone: string | null
    nodeName: string | null
    serviceName: string | null
    serviceType: string | null
    status: string | null
    equipment: string[]
  }
  pending: Array<{ currency: string; amount: string; obligationCount: number }>
  pendingCount: number
  obligations: ObligationHit[]
}

interface PaymentOptions {
  methods: Array<{ code: string; label: string }>
  accounts: Array<{ id: string; name: string; acceptedMethods: string[] }>
  chargeTypes: Array<{ code: string; name: string }>
  registeredBy: { id: string; fullName: string }
}

interface ChargeRow {
  key: string
  chargeType: string
  description: string
  amount: string
}

const EVIDENCE_LIMIT = 10 * 1024 * 1024
const EVIDENCE_TYPES = ['application/pdf', 'image/jpeg', 'image/png']

export function CollectionsPaymentModal({
  companyId,
  initialObligationId,
  onClose,
  onSaved,
}: {
  companyId: string
  initialObligationId?: string
  onClose: () => void
  onSaved: () => Promise<void> | void
}) {
  const { ask, dialog } = useConfirmDialog()
  const fileRef = useRef<HTMLInputElement>(null)
  const [options, setOptions] = useState<PaymentOptions | null>(null)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<CustomerHit[]>([])
  const [searching, setSearching] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [context, setContext] = useState<PaymentContext | null>(null)
  const [loadingContext, setLoadingContext] = useState(false)
  const [obligationId, setObligationId] = useState(initialObligationId ?? '')
  const [amountReceived, setAmountReceived] = useState('')
  const [paidAt, setPaidAt] = useState(nowLocal)
  const [method, setMethod] = useState('')
  const [charges, setCharges] = useState<ChargeRow[]>([])
  const [dragging, setDragging] = useState(false)
  const [observations, setObservations] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [idempotencyKey] = useState(() => crypto.randomUUID())

  const selectedObligation = context?.obligations.find((row) => row.id === obligationId) ?? null
  const extraTotal = useMemo(() => charges.reduce((sum, row) => sum + (validMoney(row.amount) ? Number(normalizeMoney(row.amount)) : 0), 0), [charges])
  const dirty = Boolean(context || query || amountReceived || observations || file || charges.length || method)

  useEffect(() => {
    void
  apiClient.getJson(`/api/v1/collections/payment-options?companyId=${companyId}`).then((body) => {
      if (isOptions(body)) setOptions(body)
    }).catch((caught: unknown) => {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudieron cargar las opciones de pago.'))
    })
  }, [companyId])

  useEffect(() => {
    if (!initialObligationId || context) return
    void
  apiClient.getJson(`/api/v1/collections/obligations?companyId=${companyId}`).then((body) => {
      if (!Array.isArray(body)) return
      const match = body.find((row) => typeof row === 'object' && row !== null && 'id' in row && row.id === initialObligationId) as { customer?: { id?: string } } | undefined
      if (match?.customer?.id) void
  selectCustomer(match.customer.id)
    }).catch(() => undefined)
  }, [companyId, initialObligationId, context])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const term = query.trim()
      if (!term || context) {
        setHits([])
        return
      }
      setSearching(true)
      void
  apiClient.getJson(`/api/v1/collections/customers?companyId=${companyId}&q=${encodeURIComponent(term)}`).then((body) => {
        setHits(Array.isArray(body) ? body.filter(isCustomerHit) : [])
        setSearchOpen(true)
      }).catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : tx('No se pudo buscar clientes.'))
      }).finally(() => setSearching(false))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [query, companyId, context])

  async function selectCustomer(customerId: string) {
    setLoadingContext(true)
    setError(null)
    try {
      const body = await apiClient.getJson(`/api/v1/collections/customers/${customerId}/payment-context?companyId=${companyId}`)
      if (!isContext(body))
  throw new Error('invalid')
      setContext(body)
      setQuery(body.customer.displayName)
      setSearchOpen(false)
      setHits([])
      const preferred = body.obligations.find((row) => row.id === initialObligationId) ?? body.obligations[0]
      setObligationId(preferred?.id ?? '')
      setAmountReceived('')
      setCharges([])
      setMethod('')
      setFile(null)
      if (fileRef.current) fileRef.current.value = ''
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar la ficha del cliente.'))
    } finally {
      setLoadingContext(false)
    }
  }

  function resetClient() {
    setContext(null)
    setQuery('')
    setHits([])
    setObligationId('')
    setAmountReceived('')
    setCharges([])
    setMethod('')
    setObservations('')
    setFile(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  async function requestClose() {
    if (dirty && !(await ask({ title: tx('Cambios sin guardar'), body: tx('Hay cambios sin guardar. ¿Descartar el registro de pago?'), confirmLabel: tx('Descartar') }))) return
    onClose()
  }

  function addCharge() {
    setCharges((rows) => [...rows, { key: crypto.randomUUID(), chargeType: options?.chargeTypes[0]?.code ?? '', description: '', amount: '' }])
  }

  function pickFile(next: File | null) {
    if (!next) {
      setFile(null)
      return
    }
    const name = next.name.toLowerCase()
    const allowedName = name.endsWith('.pdf') || name.endsWith('.jpg') || name.endsWith('.jpeg') || name.endsWith('.png')
    if (!allowedName || (next.type && !EVIDENCE_TYPES.includes(next.type) && next.type !== 'image/jpg')) {
      setError(tx('Adjunta un PDF, JPG o PNG.'))
      return
    }
    if (next.size > EVIDENCE_LIMIT) {
      setError(tx('El archivo supera el máximo de 10 MB.'))
      return
    }
    setError(null)
    setFile(next)
  }

  async function save() {
    setError(null)
    if (!context) { setError(tx('Selecciona un cliente.')); return }
    if (!selectedObligation) { setError(tx('Selecciona una obligación pendiente.')); return }
    const received = normalizeMoney(amountReceived)
    if (!validPositiveMoney(received)) { setError(tx('El monto recibido debe ser un número mayor que cero, con hasta dos decimales.')); return }
    if (!paidAt) { setError(tx('Indica la fecha y hora de pago.')); return }
    const paidDate = new Date(paidAt)
    if (Number.isNaN(paidDate.getTime())) { setError(tx('La fecha y hora de pago no es válida.')); return }
    if (!method) { setError(tx('Selecciona el medio de pago.')); return }
    for (const row of charges) {
      if (!row.chargeType || !row.description.trim() || !validPositiveMoney(normalizeMoney(row.amount))) {
        setError(tx('Completa cada concepto adicional con tipo, descripción e importe mayor que cero.'))
        return
      }
    }
    const receivedNumber = Number(received)
    const balanceNumber = Number(selectedObligation.balanceAmount)
    if (receivedNumber > balanceNumber && Math.abs(extraTotal - (receivedNumber - balanceNumber)) > 0.001) {
      setError(tx('El monto recibido supera el saldo. Registra el excedente como conceptos adicionales por el mismo importe.'))
      return
    }
    setSaving(true)
    try {
      const saved = await apiClient.postJson('/api/v1/collections/payments', {
        obligationId: selectedObligation.id,
        customerId: context.customer.id,
        paidOn: paidAt.slice(0, 10),
        paidAt: paidDate.toISOString(),
        amountReceived: received,
        amount: Math.min(receivedNumber, balanceNumber).toFixed(2),
        currency: selectedObligation.currency,
        method,
        observations: observations.trim() || undefined,
        expectedBalance: selectedObligation.balanceAmount,
        idempotencyKey,
        additionalCharges: charges.map((row) => ({
          chargeType: row.chargeType,
          description: row.description.trim(),
          amount: normalizeMoney(row.amount),
        })),
      })
      const paymentId = paymentIdOf(saved)
      if (file && paymentId) {
        const form = new FormData()
        form.append('file', file)
        await apiClient.postForm(`/api/v1/collections/payments/${paymentId}/evidence`, form)
      }
      await onSaved()
      onClose()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo registrar el pago.'))
    } finally {
      setSaving(false)
    }
  }

  const pendingCaption = context
    ? context.pendingCount === 0
      ? tx('Sin obligaciones pendientes')
      : tx('Deuda acumulada · {v0} {v1}', { v0: context.pendingCount, v1: context.pendingCount === 1 ? 'obligación pendiente' : 'obligaciones pendientes' })
    : ''

  return (
    <div className="pay-reg-bg" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) void
  requestClose() }}>
      <div className="pay-reg payment-modal" role="dialog" aria-modal="true" aria-labelledby="payRegTitle">
        <div className="modal-head payment-head">
          <div>
            <div className="eyebrow">{tx('REGISTRO DE COBRANZA')}</div>
            <h2 id="payRegTitle">{tx('Registrar pago de cliente')}</h2>
            <p>{tx('Busca al cliente, selecciona la deuda y registra los datos de la transacción.')}</p>
          </div>
          <button className="close" type="button" onClick={() => void
  requestClose()} aria-label={tx('Cerrar')}>×</button>
        </div>
        <div className="modal-body payment-body">
          {error ? <p className="pay-error">{error}</p> : null}
          <div className="payment-step"><span>01</span><div><strong>{tx('Identificación del cliente')}</strong><small>{tx('Busca y selecciona el cliente al que corresponde el pago.')}</small></div></div>
          <div className="form-grid">
            <div className="form-group full autocomplete">
              <label htmlFor="payClientSearch">{tx('Cliente *')}</label>
              <input
                className="field"
                id="payClientSearch"
                placeholder={tx('Buscar por nombre, DNI/RUC o código...')}
                autoComplete="off"
                value={query}
                onChange={(event) => {
                  if (context) resetClient()
                  setQuery(event.target.value)
                  setSearchOpen(true)
                }}
              />
              <div className={`suggestions${searchOpen && !context && query.trim() ? ' show' : ''}`}>
                {searching ? <div className="suggestion"><small>{tx('Buscando clientes...')}</small></div> : null}
                {!searching && hits.length === 0 && query.trim() ? <div className="suggestion"><small>{tx('Sin resultados')}</small></div> : null}
                {hits.map((hit) => (
                  <button key={hit.id} type="button" className="suggestion" onClick={() => void
  selectCustomer(hit.id)}>
                    <strong>{hit.displayName}</strong>
                    <small>{hit.documentType} {hit.documentNumber} · {hit.code}</small>
                  </button>
                ))}
              </div>
            </div>
            {context ? (
              <div className="client-payment-overview full show" id="clientPaymentOverview">
                <div className="selected-client show" id="selectedClientCard">
                  <div className="sc-avatar">{context.customer.initials}</div>
                  <div className="sc-content">
                    <div className="sc-title">{context.customer.displayName}</div>
                    <div className="sc-meta">
                      <span>{tx('Documento:')} {textOrMissing(`${context.customer.documentType} ${context.customer.documentNumber}`.trim())}</span>
                      <span>{tx('Código:')} {textOrMissing(context.customer.code)}</span>
                      <span>{tx('Plan:')} {textOrMissing(context.service.planName)}</span>
                      <span>{tx('Zona / nodo:')} {textOrMissing(context.service.zone ?? context.service.nodeName ?? context.customer.zone)}</span>
                    </div>
                    <div className="sc-service">
                      {tx('Servicio:')} {textOrMissing(context.service.serviceName ?? context.service.serviceType)}
                      {' · '}{tx('Equipos:')} {context.service.equipment.length ? context.service.equipment.join(', ') : tx('No registrado')}
                      {' · '}{tx('Estado:')} {textOrMissing(context.service.status)}
                    </div>
                  </div>
                </div>
                <aside className="debt-highlight">
                  <span>{tx('MONTO PENDIENTE DEL CLIENTE')}</span>
                  <strong>{context.pending.length ? context.pending.map((row) => money(row.currency, row.amount)).join(' · ') : money('PEN', '0.00')}</strong>
                  <small>{pendingCaption}</small>
                </aside>
              </div>
            ) : null}
          </div>

          {loadingContext ? <p className="pay-note">{tx('Cargando datos del cliente...')}</p> : null}

          {context ? (
            <>
              <div className="payment-step"><span>02</span><div><strong>{tx('Aplicación del pago')}</strong><small>{tx('Selecciona la obligación y define cuánto se está recibiendo.')}</small></div></div>
              <div className="form-grid">
                <div className="form-group full">
                  <label htmlFor="payPeriod">{tx('Obligación / periodo *')}</label>
                  <select className="field" id="payPeriod" value={obligationId} onChange={(event) => setObligationId(event.target.value)}>
                    <option value="">{context.obligations.length ? tx('Seleccionar obligación pendiente...') : tx('Sin obligaciones pendientes')}</option>
                    {context.obligations.map((row) => (
                      <option key={row.id} value={row.id}>
                        {(row.periodLabel ?? row.documentNumber ?? row.conceptKind)} {tx('· original')} {money(row.currency, row.originalAmount)} {tx('· pagado')} {money(row.currency, row.appliedAmount)} {tx('· saldo')} {money(row.currency, row.balanceAmount)}
                      </option>
                    ))}
                  </select>
                </div>
                {context.obligations.length === 0 ? <p className="form-group full pay-note">{tx('Este cliente no tiene obligaciones pendientes. No se puede registrar un pago aplicado a deuda inexistente.')}</p> : null}
                <div className="form-group">
                  <label htmlFor="payAmount">{tx('Monto recibido (')}{selectedObligation?.currency === 'USD' ? tx('US$') : 'S/'}) *</label>
                  <input className="field" id="payAmount" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" value={amountReceived} onChange={(event) => setAmountReceived(event.target.value)} />
                </div>
                <div className="form-group">
                  <label htmlFor="payBalance">{tx('Saldo pendiente')}</label>
                  <input className="field" id="payBalance" readOnly value={selectedObligation ? money(selectedObligation.currency, selectedObligation.balanceAmount) : ''} />
                </div>
                <div className="form-group full">
                  <label htmlFor="payDate">{tx('Fecha y hora de pago *')}</label>
                  <input className="field" id="payDate" type="datetime-local" value={paidAt} onChange={(event) => setPaidAt(event.target.value)} />
                </div>
                <div className="extra-payment full">
                  <div className="extra-payment-head">
                    <div>
                      <strong>{tx('Otros conceptos cobrados al cliente')}</strong>
                      <small>{tx('Registra cargos adicionales asociados al servicio: instalación, materiales, equipos, visita técnica u otros conceptos.')}</small>
                    </div>
                    <button type="button" className="secondary" onClick={addCharge}>{tx('＋ Agregar concepto')}</button>
                  </div>
                  <div className="extra-charge-list">
                    {charges.length === 0 ? <div className="extra-charge-empty">{tx('No se han agregado conceptos adicionales.')}</div> : null}
                    {charges.map((row) => (
                      <div key={row.key} className="extra-charge-row">
                        <div className="form-group">
                          <label>{tx('Tipo de cargo *')}</label>
                          <select className="field" value={row.chargeType} onChange={(event) => setCharges((rows) => rows.map((item) => item.key === row.key ? { ...item, chargeType: event.target.value } : item))}>
                            <option value="">{tx('Seleccionar...')}</option>
                            {(options?.chargeTypes ?? []).map((item) => <option key={item.code} value={item.code}>{tx(item.name)}</option>)}
                          </select>
                        </div>
                        <div className="form-group">
                          <label>{tx('Descripción / detalle *')}</label>
                          <input className="field" value={row.description} onChange={(event) => setCharges((rows) => rows.map((item) => item.key === row.key ? { ...item, description: event.target.value } : item))} />
                        </div>
                        <div className="form-group">
                          <label>{tx('Importe (S/) *')}</label>
                          <input className="field" type="number" min="0.01" step="0.01" inputMode="decimal" value={row.amount} onChange={(event) => setCharges((rows) => rows.map((item) => item.key === row.key ? { ...item, amount: event.target.value } : item))} />
                        </div>
                        <button type="button" className="remove-extra-charge" onClick={() => setCharges((rows) => rows.filter((item) => item.key !== row.key))} aria-label={tx('Quitar concepto')}>×</button>
                      </div>
                    ))}
                  </div>
                  <div className="extra-charge-total"><span>{tx('Total de conceptos adicionales')}</span><strong>{money(selectedObligation?.currency ?? 'PEN', extraTotal.toFixed(2))}</strong></div>
                </div>
              </div>

              <div className="payment-step"><span>03</span><div><strong>{tx('Datos de la transacción')}</strong><small>{tx('Información del medio y destino del dinero recibido.')}</small></div></div>
              <div className="form-grid">
                <div className="form-group">
                  <label htmlFor="payMethod">{tx('Medio de pago *')}</label>
                  <select className="field" id="payMethod" value={method} onChange={(event) => { setMethod(event.target.value) }}>
                    <option value="">{tx('Seleccionar...')}</option>
                    {(options?.methods ?? []).map((item) => <option key={item.code} value={item.code}>{tx(item.label)}</option>)}
                  </select>
                </div>
                <div className="form-group full">
                  <label htmlFor="payRegisteredBy">{tx('Registrado por')}</label>
                  <input className="field" id="payRegisteredBy" readOnly value={options?.registeredBy.fullName ?? ''} />
                  <div className="form-hint">{tx('Se muestra el nombre completo del usuario autenticado. El backend registra su identificador de sesión.')}</div>
                </div>
              </div>

              <div className="payment-step"><span>04</span><div><strong>{tx('Sustento y observaciones')}</strong><small>{tx('Adjunta el voucher para respaldar el movimiento.')}</small></div></div>
              <div className="form-grid proof-notes-grid">
                <div className="form-group">
                  <label htmlFor="payProof">{tx('Subir evidencia (opcional)')}</label>
                  <div
                    className={`proof-upload${dragging ? ' dragging' : ''}${file ? ' has-file' : ''}`}
                    onDragEnter={(event) => { event.preventDefault(); setDragging(true) }}
                    onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
                    onDragLeave={(event) => { event.preventDefault(); setDragging(false) }}
                    onDrop={(event) => {
                      event.preventDefault()
                      setDragging(false)
                      pickFile(event.dataTransfer.files?.[0] ?? null)
                    }}
                    onClick={() => fileRef.current?.click()}
                  >
                    <span className="proof-upload-icon" aria-hidden="true">↑</span>
                    <div className="proof-upload-copy">
                      <strong>{file ? tx('Archivo seleccionado') : tx('Seleccionar archivo')}</strong>
                      <small>{file ? tx('Puede reemplazarlo o eliminarlo antes de guardar.') : tx('Haga clic o arrastre el archivo a esta área.')}</small>
                      <small className="proof-formats">{tx('Formatos admitidos: PDF, JPG o PNG · Máximo 10 MB')}</small>
                    </div>
                    {file ? (
                      <div className="proof-file-card">
                        <b>{file.name}</b>
                        <span>{fileExt(file.name)} · {formatSize(file.size)}</span>
                      </div>
                    ) : null}
                    <div className="proof-actions">
                      <button type="button" className="secondary" onClick={(event) => { event.stopPropagation(); fileRef.current?.click() }}>{file ? tx('Reemplazar archivo') : tx('Seleccionar archivo')}</button>
                      {file ? <button type="button" className="secondary" onClick={(event) => { event.stopPropagation(); setFile(null); if (fileRef.current) fileRef.current.value = '' }}>{tx('Eliminar archivo')}</button> : null}
                    </div>
                  </div>
                  <input ref={fileRef} className="proof-input" id="payProof" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => pickFile(event.target.files?.[0] ?? null)} />
                </div>
                <div className="form-group">
                  <label htmlFor="payNotes">{tx('Observaciones')}</label>
                  <textarea className="field notes-area" id="payNotes" rows={5} placeholder={tx('Describe incidencias, acuerdos o detalles relevantes del pago...')} value={observations} onChange={(event) => setObservations(event.target.value)} />
                </div>
              </div>
            </>
          ) : null}
        </div>
        <div className="modal-foot">
          <button className="secondary" type="button" onClick={() => void
  requestClose()} disabled={saving}>{tx('Cancelar')}</button>
          <button className="primary" type="button" onClick={() => void
  save()} disabled={saving || !context || context.obligations.length === 0}>{saving ? tx('Guardando...') : tx('Guardar pago')}</button>
        </div>
      </div>
      {dialog}
    </div>
  )
}

function nowLocal() {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return tx('{v0}-{v1}-{v2}T{v3}:{v4}', { v0: date.getFullYear(), v1: pad(date.getMonth() + 1), v2: pad(date.getDate()), v3: pad(date.getHours()), v4: pad(date.getMinutes()) })
}

function normalizeMoney(value: string) {
  return value.trim().replace(',', '.')
}

function validMoney(value: string) {
  return /^\d+(\.\d{1,2})?$/.test(normalizeMoney(value))
}

function validPositiveMoney(value: string) {
  return validMoney(value) && Number(value) > 0
}

function money(currency: string, amount: string) {
  const value = Number(amount)
  const formatted = Number.isFinite(value) ? value.toFixed(2) : '0.00'
  return currency === 'USD' ? tx('US$ {v0}', { v0: formatted }) : tx('S/ {v0}', { v0: formatted })
}

function textOrMissing(value: string | null | undefined) {
  return value?.trim() ? value : tx('No registrado')
}

function fileExt(name: string) {
  return name.split('.').pop()?.toUpperCase() ?? ''
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function isCustomerHit(value: unknown): value is CustomerHit {
  return typeof value === 'object' && value !== null && 'id' in value && 'displayName' in value && 'documentNumber' in value && 'code' in value
}

function isContext(value: unknown): value is PaymentContext {
  return typeof value === 'object' && value !== null && 'customer' in value && 'obligations' in value && 'service' in value
}

function isOptions(value: unknown): value is PaymentOptions {
  return typeof value === 'object' && value !== null && 'methods' in value && 'accounts' in value && 'registeredBy' in value
}

function paymentIdOf(value: unknown) {
  if (typeof value !== 'object' || value === null || !('payment' in value) || typeof value.payment !== 'object' || value.payment === null || !('id' in value.payment))
  return null
  return typeof value.payment.id === 'string' ? value.payment.id : null
}
