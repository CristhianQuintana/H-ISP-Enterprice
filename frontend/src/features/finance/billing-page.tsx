import { useEffect, useMemo, useRef, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './billing-page.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type View = 'home' | 'emision' | 'recibir'
type Flow = 'emision' | 'recibir'
type TaxKind = 'GRAVADO' | 'EXONERADO' | 'INAFECTO'

interface CompanyOpt { companyId: string; legalName: string }
interface LineDraft {
  id: string
  description: string
  unitCode: string
  quantity: string
  unitPrice: string
  taxAffectation: TaxKind
}
interface LineView {
  description?: string
  unitCode?: string
  quantity?: string
  unitPrice?: string
  taxAmount?: string
  amount?: string
  taxAffectation?: string
}
interface IssuedAttachment {
  id: string
  originalName: string
  extension: string
  mimeType: string
  sizeBytes: number
  version: number
  uploadedAt: string
}
interface IssuedRow {
  id: string
  fullNumber: string
  issuedOn: string | null
  partyName: string | null
  partyDocumentNumber: string | null
  companyName: string | null
  companyId?: string
  customerId?: string
  documentType?: string
  series?: string
  number?: number | string
  dueOn?: string | null
  operationType?: string | null
  paymentForm?: string | null
  paymentMethod?: string | null
  paymentTerm?: string | null
  paymentReference?: string | null
  partyDocumentType?: string | null
  partyEmail?: string | null
  partyPhone?: string | null
  partyAddress?: string | null
  customer?: { id?: string; displayName: string; documentType?: string; documentNumber?: string; email?: string; phone?: string; billingAddress?: string }
  currency: string
  subtotal?: string
  taxAmount?: string
  taxExempt?: string
  taxUnaffected?: string
  total: string
  exchangeRate?: string | null
  exchangeRateDate?: string | null
  subtotalPen?: string | null
  taxAmountPen?: string | null
  totalPen?: string | null
  status: string
  statusReason?: string | null
  electronicStatus?: string | null
  observations?: string | null
  lines?: LineView[]
  attachments?: IssuedAttachment[]
}
interface ReceivedRow {
  id: string
  fullNumber: string
  receivedOn: string | null
  issuedOn?: string | null
  partyName: string | null
  partyDocumentNumber: string | null
  conceptSummary: string | null
  companyId?: string
  supplierId?: string
  series?: string
  number?: string
  dueOn?: string | null
  operationType?: string | null
  paymentForm?: string | null
  paymentMethod?: string | null
  paymentTerm?: string | null
  paymentReference?: string | null
  partyDocumentType?: string | null
  partyEmail?: string | null
  partyPhone?: string | null
  partyAddress?: string | null
  supplier?: { id?: string; legalName: string; taxId: string | null; email?: string | null; phone?: string | null; address?: string | null }
  currency: string
  subtotal?: string
  taxAmount?: string
  taxExempt?: string
  taxUnaffected?: string
  total: string
  status: string
  documentType?: string
  companyName?: string | null
  createdAt?: string | null
  registeredBy?: { id: string; firstName: string; lastName: string; email: string; displayName: string } | null
  observations?: string | null
  lines?: LineView[]
}
const RECEIVED_STATUSES = [
  { value: 'DRAFT', label: 'Borrador' },
  { value: 'REGISTERED', label: 'Registrada' },
  { value: 'OBSERVED', label: 'Observada' },
  { value: 'PAID', label: 'Pagada' },
] as const
interface PartyHit {
  id: string
  label: string
  documentType: string
  documentNumber: string
  name: string
  email: string
  phone: string
  address: string
  companyId: string
}

const STEPS = ['Comprobante', 'Cliente / proveedor', 'Detalle', 'Totales y validación'] as const
const IGV = 0.18
const ATTACHMENT_LIMIT = 10 * 1024 * 1024
const ISSUED_STATUSES = [
  { value: 'DRAFT', label: 'Borrador' },
  { value: 'PENDING_COMPLETE', label: 'Pendiente de completar' },
  { value: 'PENDING_ATTACHMENT', label: 'Pendiente de adjuntar factura' },
  { value: 'COMPLETE', label: 'Completo' },
  { value: 'OBSERVED', label: 'Observado' },
  { value: 'ANNULLED', label: 'Anulado' },
] as const

function money(n: number) {
  return n.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function lineCalc(line: LineDraft) {
  const qty = Number(line.quantity) || 0
  const price = Number(line.unitPrice) || 0
  const base = Math.round(qty * price * 100) / 100
  const tax = line.taxAffectation === 'GRAVADO' ? Math.round(base * IGV * 100) / 100 : 0
  return { base, tax, amount: Math.round((base + tax) * 100) / 100 }
}
function totalsOf(lines: LineDraft[]) {
  let gravadas = 0
  let exoneradas = 0
  let inafectas = 0
  let igv = 0
  for (const line of lines) {
    const calc = lineCalc(line)
    if (line.taxAffectation === 'GRAVADO') gravadas += calc.base
    else if (line.taxAffectation === 'EXONERADO') exoneradas += calc.base
    else inafectas += calc.base
    igv += calc.tax
  }
  const subtotal = Math.round((gravadas + exoneradas + inafectas) * 100) / 100
  return {
    gravadas: Math.round(gravadas * 100) / 100,
    exoneradas: Math.round(exoneradas * 100) / 100,
    inafectas: Math.round(inafectas * 100) / 100,
    igv: Math.round(igv * 100) / 100,
    total: Math.round((subtotal + igv) * 100) / 100,
  }
}
function emptyLine(): LineDraft {
  return { id: crypto.randomUUID(), description: '', unitCode: 'Unidad', quantity: '1', unitPrice: '', taxAffectation: 'GRAVADO' }
}
function toPen(amount: number, rate: number) {
  return Math.round(amount * rate * 100) / 100
}
function formatBytes(size: number) {
  if (size < 1024)
  return `${size} B`
  if (size < 1024 * 1024)
  return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}
function attachmentIssue(file: File): string | null {
  const name = file.name.toLowerCase()
  const ext = name.endsWith('.pdf') ? 'pdf' : name.endsWith('.docx') ? 'docx' : name.endsWith('.doc') ? 'doc' : ''
  if (!ext)
  return tx('Solo se admiten archivos PDF, DOC o DOCX.')
  if (file.size > ATTACHMENT_LIMIT)
  return tx('El archivo supera el límite de 10 MB.')
  const mime = file.type.toLowerCase()
  if (mime && !['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/octet-stream'].includes(mime)) {
    return tx('El tipo de archivo no coincide con PDF o Word.')
  }
  return null
}
function messageOf(caught: unknown, fallback = 'No se pudo completar la operación.') {
  return caught instanceof ApiError ? caught.message : fallback
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
function statusLabel(status: string, flow: Flow) {
  if (flow === 'emision') {
    if (status === 'DRAFT')
  return tx('Borrador')
    if (status === 'PENDING_COMPLETE')
  return tx('Pendiente de completar')
    if (status === 'PENDING_ATTACHMENT')
  return tx('Pendiente de adjuntar factura')
    if (status === 'COMPLETE' || status === 'REGISTERED' || status === 'ISSUED')
  return tx('Completo')
    if (status === 'OBSERVED')
  return tx('Observado')
    if (status === 'ANNULLED' || status === 'ANULLED' || status === 'VOID')
  return tx('Anulado')
  } else {
    if (status === 'DRAFT')
  return tx('Borrador')
    if (status === 'REGISTERED')
  return tx('Registrada')
    if (status === 'OBSERVED')
  return tx('Observada')
    if (status === 'PAID')
  return tx('Pagada')
  }
  return status
}
function partyLabel(row: IssuedRow | ReceivedRow) {
  if (row.partyName)
  return row.partyName
  if ('customer' in row && row.customer?.displayName)
  return row.customer.displayName
  if ('supplier' in row && row.supplier?.legalName)
  return row.supplier.legalName
  return '—'
}
function partyDocument(row: IssuedRow | ReceivedRow) {
  if (row.partyDocumentNumber)
  return row.partyDocumentNumber
  if ('customer' in row && row.customer?.documentNumber)
  return row.customer.documentNumber
  if ('supplier' in row && row.supplier?.taxId)
  return row.supplier.taxId
  return '—'
}
function issuedStatusClass(status: string) {
  if (status === 'COMPLETE' || status === 'REGISTERED' || status === 'ISSUED')
  return 'status-complete'
  if (status === 'PENDING_ATTACHMENT')
  return 'status-pending-invoice'
  if (status === 'PENDING_COMPLETE')
  return 'status-incomplete'
  if (status === 'DRAFT')
  return 'status-draft'
  if (status === 'OBSERVED')
  return 'status-observed'
  if (status === 'ANNULLED' || status === 'ANULLED' || status === 'VOID')
  return 'status-cancelled'
  return 'status-draft'
}
function receivedStatusClass(status: string) {
  if (status === 'REGISTERED')
  return 'status-registered'
  if (status === 'PAID')
  return 'status-paid'
  if (status === 'DRAFT')
  return 'status-draft'
  if (status === 'OBSERVED')
  return 'status-observed'
  if (status === 'ANNULLED' || status === 'ANULLED' || status === 'VOID')
  return 'status-cancelled'
  return 'status-draft'
}
function documentTypeLabel(value?: string | null) {
  if (value === 'SALES_RECEIPT')
  return tx('Boleta de venta')
  if (value === 'COMMERCIAL_INVOICE')
  return tx('Factura')
  if (value === 'INTERNAL_RECEIPT')
  return tx('Comprobante interno')
  return value || tx('No registrado')
}
function formatDateTime(value?: string | null) {
  if (!value)
  return tx('No registrado')
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
  return value
  return date.toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })
}
function optionalAmount(currency: string, value?: string | null) {
  if (value == null || value === '' || Number(value) === 0)
  return null
  return formatAmount(currency, value)
}
function formatDay(value: string | null | undefined) {
  if (!value)
  return '—'
  const [year, month, day] = value.slice(0, 10).split('-')
  if (!year || !month || !day)
  return value
  return `${day}/${month}/${year}`
}
function formatAmount(currency: string, value?: string | null) {
  if (value == null || value === '')
  return '—'
  const amount = Number(value)
  if (!Number.isFinite(amount))
  return `${currency} ${value}`
  return `${currency} ${amount.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
function canContinueIssued(status: string) {
  return status === 'DRAFT' || status === 'PENDING_COMPLETE'
}
function EyeIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" /></svg>
}
function PencilIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5-.8 4.3 4.3-.8L19 8.5 15.5 5 4 16.5Z" /><path d="m13.8 6.7 3.5 3.5" /></svg>
}
function ContinueIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h14M12 6l6 6-6 6" /></svg>
}

export function BillingPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = Boolean(session && (session.permissions.includes('billing.issued.edit') || session.permissions.includes('billing.received.edit') || session.permissions.includes('billing.manage')))
  const companies = session?.companies ?? []
  const [view, setView] = useState<View>('home')
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [formFlow, setFormFlow] = useState<Flow>('emision')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [detail, setDetail] = useState<IssuedRow | ReceivedRow | null>(null)
  const [detailIssued, setDetailIssued] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const { ask, dialog } = useConfirmDialog()
  const [listEpoch, setListEpoch] = useState(0)

  function openForm(flow: Flow, draftId: string | null = null) {
    setFormFlow(flow)
    setEditingId(draftId)
    setFormOpen(true)
  }

  async function removeDocument() {
    if (!detail) return
    const issued = detailIssued
    const label = detail.fullNumber || tx('Comprobante')
    if (!(await ask({ title: issued ? tx('Eliminar comprobante emitido') : tx('Eliminar boleta recibida'), body: tx('El comprobante se anulará y dejará de considerarse vigente. El historial se conservará.'), record: label, confirmLabel: tx('Eliminar'), tone: 'danger' }))) return
    try {
      await apiClient.deleteJson(issued ? `/api/v1/billing/issued/${detail.id}` : `/api/v1/billing/received/${detail.id}`)
      setDetail(null)
      setListEpoch((value) => value + 1)
      setNotice(issued ? tx('Comprobante emitido eliminado.') : tx('Boleta recibida eliminada.'))
      window.setTimeout(() => setNotice(null), 2800)
    } catch (caught) {
      setError(messageOf(caught, issued ? tx('No se pudo eliminar el comprobante.') : tx('No se pudo eliminar la boleta recibida.')))
    }
  }

  function openDetail(row: IssuedRow | ReceivedRow, issued: boolean) {
    setDetail(row)
    setDetailIssued(issued)
    setDetailError(null)
    setDetailLoading(true)
    const path = issued ? `/api/v1/billing/issued/${row.id}` : `/api/v1/billing/received/${row.id}`
    void
  apiClient.getJson(path).then((body) => {
      if (!isRecord(body) || typeof body.id !== 'string') {
        setDetailError(issued ? tx('No se pudo cargar el detalle del comprobante.') : tx('No se pudo cargar el detalle de la boleta recibida.'))
        return
      }
      setDetail(issued ? body as unknown as IssuedRow : body as unknown as ReceivedRow)
    }).catch((caught: unknown) => {
      console.error(caught)
      setDetailError(messageOf(caught, issued ? tx('No se pudo cargar el detalle del comprobante.') : tx('No se pudo cargar el detalle de la boleta recibida.')))
    }).finally(() => setDetailLoading(false))
  }

  useEffect(() => {
    if (!detail) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !formOpen) setDetail(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [detail, formOpen])

  return (
    <Workspace title={tx('Facturación')}>
      <div className="hisp-bill">
        {error ? <p className="alert" role="alert">{error}</p> : null}
        {notice ? <p className="ok">{notice}</p> : null}

        {view === 'home' ? (
          <section>
            <div className="heading">
              <div>
                <div className="eyebrow">{tx('Gestión administrativa y financiera')}</div>
                <h1>{tx('Facturación')}</h1>
                <p>{tx('Selecciona el tipo de comprobante que deseas administrar.')}</p>
              </div>
            </div>
            <div className="choice-wrap">
              <button type="button" className="choice emission" onClick={() => setView('emision')}>
                <div className="choice-top"><div className="choice-icon">↗</div><div className="choice-label">{tx('Comprobantes de salida')}</div></div>
                <div className="choice-copy">
                  <h2>{tx('Emisión')}</h2>
                  <p>{tx('Gestiona las boletas emitidas por COTAS a sus clientes. Registra nuevos comprobantes, consulta el historial y revisa sus importes y estados.')}</p>
                  <div className="choice-features"><span>{tx('Registrar boleta')}</span><span>{tx('Ver comprobantes')}</span><span>{tx('Consultar estados')}</span></div>
                </div>
                <div className="choice-bottom"><span>{tx('Administración de boletas emitidas')}</span><span className="choice-arrow">→</span></div>
              </button>
              <button type="button" className="choice receive" onClick={() => setView('recibir')}>
                <div className="choice-top"><div className="choice-icon">↙</div><div className="choice-label">{tx('Comprobantes de entrada')}</div></div>
                <div className="choice-copy">
                  <h2>{tx('Recibir')}</h2>
                  <p>{tx('Administra las boletas recibidas de proveedores. Registra comprobantes, consulta los documentos ingresados y controla su información.')}</p>
                  <div className="choice-features"><span>{tx('Registrar boleta recibida')}</span><span>{tx('Ver comprobantes')}</span><span>{tx('Consultar estados')}</span></div>
                </div>
                <div className="choice-bottom"><span>{tx('Administración de boletas recibidas')}</span><span className="choice-arrow">→</span></div>
              </button>
            </div>
            <div className="footer-note">{tx('Selecciona un bloque para ingresar a su apartado. Emisión y recepción mantienen registros y formularios independientes.')}</div>
          </section>
        ) : null}

        {view === 'emision' ? (
          <HistorySection
            key={`emision-${listEpoch}`}
            flow="emision"
            canManage={canManage}
            companies={companies}
            onBack={() => setView('home')}
            onCreate={() => openForm('emision')}
            onContinue={(row) => openForm('emision', row.id)}
            onNotice={setNotice}
            onError={setError}
            onDetail={(row) => openDetail(row, true)}
          />
        ) : null}

        {view === 'recibir' ? (
          <HistorySection
            key={`recibir-${listEpoch}`}
            flow="recibir"
            canManage={canManage}
            companies={companies}
            onBack={() => setView('home')}
            onCreate={() => openForm('recibir')}
            onContinue={(row) => openForm('recibir', row.id)}
            onNotice={setNotice}
            onError={setError}
            onDetail={(row) => openDetail(row, false)}
          />
        ) : null}

        {formOpen ? (
          <BoletaFormModal
            flow={formFlow}
            companies={companies}
            editingId={editingId}
            onClose={() => { setFormOpen(false); setEditingId(null) }}
            onSaved={(message) => {
              setFormOpen(false)
              setEditingId(null)
              setNotice(message)
              window.setTimeout(() => setNotice(null), 2800)
            }}
          />
        ) : null}

        {detail ? (
          !detailIssued ? (
            <>
              <button type="button" className="drawer-back issued-drawer-back" aria-label={tx('Cerrar detalle')} onClick={() => setDetail(null)} />
              <aside className="drawer issued-drawer" role="dialog" aria-modal="true" aria-labelledby="received-detail-title">
                <div className="drawer-head issued-drawer-head">
                  <div className="issued-detail-heading">
                    <div className="issued-detail-heading-icon" aria-hidden="true">▤</div>
                    <div>
                      <div className="eyebrow">{tx('FACTURACIÓN · COMPROBANTE RECIBIDO')}</div>
                      <h2 id="received-detail-title">{tx('Detalle de la boleta recibida')}</h2>
                      <div className="issued-detail-code">{detail.fullNumber || '—'}</div>
                    </div>
                  </div>
                  <button type="button" className="close" aria-label={tx('Cerrar detalle')} onClick={() => setDetail(null)}>×</button>
                </div>
                <div className="drawer-body issued-drawer-body">
                  {detailError ? <p className="alert" role="alert">{detailError}</p> : null}
                  {detailLoading ? <p className="hint">{tx('Cargando detalle de la boleta recibida…')}</p> : null}
                  <section className="issued-detail-total">
                    <div className="issued-detail-total-top"><span>{tx('IMPORTE TOTAL')}</span><span className="issued-detail-total-mark">{detail.currency || '—'}</span></div>
                    <strong>{formatAmount(detail.currency, detail.total)}</strong>
                    <div className="issued-detail-total-bottom">
                      <span className={`issued-detail-status-dot ${receivedStatusClass(detail.status)}`} />
                      <span>{statusLabel(detail.status, 'recibir')}</span>
                    </div>
                  </section>
                  <section className="issued-detail-grid">
                    <div className="issued-detail-card issued-detail-card-client"><span className="issued-detail-mini-icon" aria-hidden="true">♙</span><small>{tx('Proveedor emisor')}</small><b>{partyLabel(detail)}</b></div>
                    <div className="issued-detail-card"><span className="issued-detail-mini-icon" aria-hidden="true">▣</span><small>{tx('RUC / documento')}</small><b>{partyDocument(detail)}</b></div>
                    <div className="issued-detail-card"><span className="issued-detail-mini-icon" aria-hidden="true">∑</span><small>{tx('Subtotal')}</small><b>{formatAmount(detail.currency, detail.subtotal)}</b></div>
                    <div className="issued-detail-card"><span className="issued-detail-mini-icon" aria-hidden="true">%</span><small>IGV</small><b>{formatAmount(detail.currency, detail.taxAmount)}</b></div>
                    {'taxExempt' in detail && optionalAmount(detail.currency, detail.taxExempt) ? <div className="issued-detail-card"><span className="issued-detail-mini-icon" aria-hidden="true">◇</span><small>{tx('Exonerado')}</small><b>{optionalAmount(detail.currency, detail.taxExempt)}</b></div> : null}
                    {'taxUnaffected' in detail && optionalAmount(detail.currency, detail.taxUnaffected) ? <div className="issued-detail-card"><span className="issued-detail-mini-icon" aria-hidden="true">◇</span><small>{tx('Inafecto')}</small><b>{optionalAmount(detail.currency, detail.taxUnaffected)}</b></div> : null}
                  </section>
                  <section className="issued-detail-section">
                    <div className="issued-detail-section-heading"><span className="issued-section-symbol" aria-hidden="true">≡</span><div><h3>{tx('Información del comprobante recibido')}</h3><p>{tx('Datos del documento emitido por el proveedor')}</p></div></div>
                    <section className="issued-detail-grid">
                      <div className="issued-detail-card"><small>{tx('Número de comprobante')}</small><b>{detail.fullNumber || tx('No registrado')}</b></div>
                      <div className="issued-detail-card"><small>{tx('Tipo de comprobante')}</small><b>{documentTypeLabel('documentType' in detail ? detail.documentType : null)}</b></div>
                      <div className="issued-detail-card"><small>{tx('Fecha de emisión del documento')}</small><b>{formatDay('issuedOn' in detail ? detail.issuedOn : null)}</b></div>
                      <div className="issued-detail-card"><small>{tx('Fecha de recepción')}</small><b>{formatDay('receivedOn' in detail ? detail.receivedOn : null)}</b></div>
                      <div className="issued-detail-card issued-detail-card-client"><small>{tx('Concepto')}</small><b>{('conceptSummary' in detail ? detail.conceptSummary : null) || tx('No registrado')}</b></div>
                      <div className="issued-detail-card"><small>{tx('Moneda')}</small><b>{detail.currency || tx('No registrado')}</b></div>
                      <div className="issued-detail-card"><small>{tx('Estado del registro')}</small><b>{statusLabel(detail.status, 'recibir')}</b></div>
                    </section>
                  </section>
                  <section className="issued-detail-section">
                    <div className="issued-detail-section-heading"><span className="issued-section-symbol" aria-hidden="true">≡</span><div><h3>{tx('Detalle de conceptos')}</h3><p>{tx('Conceptos incluidos en el documento recibido')}</p></div></div>
                    <div className="issued-line-items">
                      <div className="issued-line-items-head"><span>{tx('Descripción')}</span><span>{tx('Cantidad')}</span><span>{tx('P. unitario')}</span><span>{tx('Importe')}</span></div>
                      {detail.lines && detail.lines.length > 0 ? detail.lines.map((line, index) => (
                        <div className="issued-line-items-row" key={`${detail.id}-line-${index}`}>
                          <span>{line.description || '—'}{line.unitCode ? ` · ${line.unitCode}` : ''}</span>
                          <span>{line.quantity || '—'}</span>
                          <strong>{line.unitPrice || '—'}</strong>
                          <strong>{line.amount || '—'}</strong>
                        </div>
                      )) : <div className="issued-line-items-row"><span>{tx('No registrado')}</span><span>—</span><strong>—</strong><strong>—</strong></div>}
                    </div>
                  </section>
                  <section className="issued-detail-section">
                    <div className="issued-detail-section-heading"><span className="issued-section-symbol" aria-hidden="true">▤</span><div><h3>{tx('Documento adjunto')}</h3><p>{tx('Archivo recibido del proveedor')}</p></div></div>
                    <div className="issued-issuer-card">
                      <span className="issued-issuer-mark" aria-hidden="true">▤</span>
                      <div><small>{tx('ARCHIVO RECIBIDO')}</small><b>{tx('Sin documento adjunto')}</b></div>
                    </div>
                  </section>
                  <section className="issued-detail-section">
                    <div className="issued-detail-section-heading"><span className="issued-section-symbol" aria-hidden="true">⌂</span><div><h3>{tx('Información de registro')}</h3><p>{tx('Empresa receptora y usuario que registró el comprobante')}</p></div></div>
                    <div className="issued-issuer-card">
                      <span className="issued-issuer-mark" aria-hidden="true">{(('companyName' in detail ? detail.companyName : null) || 'C').slice(0, 1)}</span>
                      <div><small>{tx('EMPRESA RECEPTORA')}</small><b>{('companyName' in detail ? detail.companyName : null) || tx('No registrado')}</b></div>
                    </div>
                    <section className="issued-detail-grid" style={{ marginTop: 9 }}>
                      <div className="issued-detail-card"><small>{tx('Usuario que registró')}</small><b>{('registeredBy' in detail ? detail.registeredBy?.displayName : null) || tx('No registrado')}</b></div>
                      <div className="issued-detail-card"><small>{tx('Fecha y hora de registro')}</small><b>{formatDateTime('createdAt' in detail ? detail.createdAt : null)}</b></div>
                    </section>
                    {detail.observations ? <p className="hint" style={{ marginTop: 12 }}>{detail.observations}</p> : null}
                  </section>
                  {canManage && detail.status === 'DRAFT' ? (
                    <div style={{ marginTop: 14 }}>
                      <button type="button" className="btn primary" onClick={() => { setDetail(null); openForm('recibir', detail.id) }}>{tx('Continuar edición')}</button>
                    </div>
                  ) : null}
                </div>
                <div className="drawer-foot">{canManage && detail.status !== 'ANNULLED' ? <button type="button" className="btn" onClick={() => void
  removeDocument()}>{tx('Eliminar')}</button> : null}<button type="button" className="btn" onClick={() => setDetail(null)}>{tx('Cerrar')}</button></div>
              </aside>
            </>
          ) : (
            <>
              <button type="button" className="drawer-back issued-drawer-back" aria-label={tx('Cerrar detalle')} onClick={() => setDetail(null)} />
              <aside className="drawer issued-drawer" role="dialog" aria-modal="true" aria-labelledby="issued-detail-title">
                <div className="drawer-head issued-drawer-head">
                  <div className="issued-detail-heading">
                    <div className="issued-detail-heading-icon" aria-hidden="true">▤</div>
                    <div>
                      <div className="eyebrow">{tx('FACTURACIÓN · REGISTRO INTERNO')}</div>
                      <h2 id="issued-detail-title">{tx('Detalle del comprobante')}</h2>
                      <div className="issued-detail-code">{detail.fullNumber || '—'}</div>
                    </div>
                  </div>
                  <button type="button" className="close" aria-label={tx('Cerrar detalle')} onClick={() => setDetail(null)}>×</button>
                </div>
                <div className="drawer-body issued-drawer-body">
                  {detailError ? <p className="alert" role="alert">{detailError}</p> : null}
                  {detailLoading ? <p className="hint">{tx('Cargando detalle del comprobante…')}</p> : null}
                  <section className="issued-detail-total">
                    <div className="issued-detail-total-top"><span>{tx('IMPORTE TOTAL')}</span><span className="issued-detail-total-mark">{detail.currency || '—'}</span></div>
                    <strong>{formatAmount(detail.currency, detail.total)}</strong>
                    <div className="issued-detail-total-bottom">
                      <span className={`issued-detail-status-dot ${issuedStatusClass(detail.status)}`} />
                      <span>{statusLabel(detail.status, 'emision')}</span>
                    </div>
                  </section>
                  <section className="issued-detail-grid">
                    <div className="issued-detail-card issued-detail-card-client"><span className="issued-detail-mini-icon" aria-hidden="true">♙</span><small>{tx('Contraparte')}</small><b>{partyLabel(detail)}</b></div>
                    <div className="issued-detail-card"><span className="issued-detail-mini-icon" aria-hidden="true">▣</span><small>{tx('Documento')}</small><b>{partyDocument(detail)}</b></div>
                    <div className="issued-detail-card"><span className="issued-detail-mini-icon" aria-hidden="true">∑</span><small>{tx('Subtotal')}</small><b>{formatAmount(detail.currency, detail.subtotal)}</b></div>
                    <div className="issued-detail-card"><span className="issued-detail-mini-icon" aria-hidden="true">%</span><small>IGV</small><b>{formatAmount(detail.currency, detail.taxAmount)}</b></div>
                  </section>
                  <section className="issued-detail-section">
                    <div className="issued-detail-section-heading"><span className="issued-section-symbol" aria-hidden="true">≡</span><div><h3>{tx('Detalle de conceptos')}</h3><p>{tx('Conceptos incluidos en el comprobante')}</p></div></div>
                    <div className="issued-line-items">
                      <div className="issued-line-items-head"><span>{tx('Descripción')}</span><span>{tx('Cantidad')}</span><span>{tx('P. unitario')}</span><span>{tx('Importe')}</span></div>
                      {detail.lines && detail.lines.length > 0 ? detail.lines.map((line, index) => (
                        <div className="issued-line-items-row" key={`${detail.id}-line-${index}`}>
                          <span>{line.description || '—'}{line.unitCode ? ` · ${line.unitCode}` : ''}</span>
                          <span>{line.quantity || '—'}</span>
                          <strong>{line.unitPrice || '—'}</strong>
                          <strong>{line.amount || '—'}</strong>
                        </div>
                      )) : <div className="issued-line-items-row"><span>{tx('No registrado')}</span><span>—</span><strong>—</strong><strong>—</strong></div>}
                    </div>
                  </section>
                  <section className="issued-detail-section">
                    <div className="issued-detail-section-heading"><span className="issued-section-symbol" aria-hidden="true">▤</span><div><h3>{tx('Información de emisión')}</h3><p>{tx('Datos de la empresa emisora')}</p></div></div>
                    <div className="issued-issuer-card">
                      <span className="issued-issuer-mark" aria-hidden="true">{(('companyName' in detail ? detail.companyName : null) || 'E').slice(0, 1)}</span>
                      <div><small>{tx('EMPRESA EMISORA')}</small><b>{('companyName' in detail ? detail.companyName : null) || tx('No registrado')}</b></div>
                      {'companyName' in detail && detail.companyName ? <span className="issued-issuer-verified" title={tx('Empresa confirmada en el registro')}>✓</span> : null}
                    </div>
                  </section>
                  {detail.observations ? <p className="hint" style={{ marginTop: 14 }}>{detail.observations}</p> : null}
                  {'exchangeRate' in detail && detail.currency === 'USD' && detail.exchangeRate ? (
                    <p className="hint" style={{ marginTop: 12 }}>{tx('Tipo de cambio aplicado:')} {detail.exchangeRate}{detail.exchangeRateDate ? ` · ${formatDay(detail.exchangeRateDate)}` : ''}{detail.totalPen ? tx(' · Equivalente S/ {v0}', { v0: detail.totalPen }) : ''}</p>
                  ) : null}
                  {'attachments' in detail && detail.attachments?.[0] ? (
                    <div className="status-note" style={{ marginTop: 12 }}>
                      <span className="status-dot" />
                      <span>
                        {tx('Documento final:')} {detail.attachments[0].originalName} · {detail.attachments[0].extension.toUpperCase()} · {formatBytes(detail.attachments[0].sizeBytes)}
                        {' '}
                        <button type="button" className="btn small" onClick={() => {
                          const file = detail.attachments?.[0]
                          if (!file) return
                          void
  apiClient.getBlob(`/api/v1/billing/issued/${detail.id}/attachments/${file.id}`).then((blob) => {
                            const url = URL.createObjectURL(blob)
                            const link = document.createElement('a')
                            link.href = url
                            link.download = file.originalName
                            link.click()
                            URL.revokeObjectURL(url)
                          }).catch((caught: unknown) => {
                            console.error(caught)
                            setDetailError(messageOf(caught, tx('No se pudo descargar el documento adjunto.')))
                          })
                        }}>{tx('Descargar')}</button>
                      </span>
                    </div>
                  ) : null}
                  {canManage && canContinueIssued(detail.status) ? (
                    <div style={{ marginTop: 14 }}>
                      <button type="button" className="btn primary" onClick={() => { setDetail(null); openForm('emision', detail.id) }}>{tx('Continuar edición')}</button>
                    </div>
                  ) : null}
                </div>
                <div className="drawer-foot">{canManage && detail.status !== 'ANNULLED' ? <button type="button" className="btn" onClick={() => void
  removeDocument()}>{tx('Eliminar')}</button> : null}<button type="button" className="btn" onClick={() => setDetail(null)}>{tx('Cerrar detalle')}</button></div>
              </aside>
            </>
          )
        ) : null}
        {dialog}
      </div>
    </Workspace>
  )
}

function HistorySection({
  flow,
  canManage,
  companies,
  onBack,
  onCreate,
  onContinue,
  onNotice,
  onError,
  onDetail,
}: {
  flow: Flow
  canManage: boolean
  companies: CompanyOpt[]
  onBack: () => void
  onCreate: () => void
  onContinue: (row: IssuedRow | ReceivedRow) => void
  onNotice: (value: string | null) => void
  onError: (value: string | null) => void
  onDetail: (row: IssuedRow | ReceivedRow) => void
}) {
  const issued = flow === 'emision'
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [period, setPeriod] = useState('')
  const [companyId, setCompanyId] = useState(companies[0]?.companyId ?? '')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [items, setItems] = useState<Array<IssuedRow | ReceivedRow>>([])
  const [reloadKey, setReloadKey] = useState(0)
  const [listError, setListError] = useState<string | null>(null)
  const [summary, setSummary] = useState<{ total: number; complete: number; pendingAttachment: number; drafts: number; registered: number; observed: number; paid: number } | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(true)

  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(q.trim()); setPage(1) }, 280)
    return () => window.clearTimeout(timer)
  }, [q])

  useEffect(() => {
    let active = true
    setLoading(true)
    const params = new URLSearchParams({ page: String(page), pageSize: '10' })
    if (search) params.set('q', search)
    if (status) params.set('status', status)
    if (period) params.set('period', period)
    if (companyId) params.set('companyId', companyId)
    const path = issued ? `/api/v1/billing/issued?${params}` : `/api/v1/billing/received?${params}`
    void
  apiClient.getJson(path).then((body) => {
      if (!active || !isRecord(body) || !Array.isArray(body.items)) return
      setItems(body.items as Array<IssuedRow | ReceivedRow>)
      setTotal(typeof body.total === 'number' ? body.total : 0)
      setListError(null)
      onError(null)
    }).catch((caught: unknown) => {
      console.error(caught)
      if (active) {
        setItems([])
        setTotal(0)
        const message = messageOf(caught, tx('No se pudo cargar el historial.'))
        setListError(message)
        if (!issued) onError(message)
      }
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [search, status, period, companyId, page, issued, reloadKey, onError])

  useEffect(() => {
    let active = true
    setSummaryLoading(true)
    const params = new URLSearchParams()
    if (companyId) params.set('companyId', companyId)
    if (!issued && period) params.set('period', period)
    const suffix = params.toString() ? `?${params}` : ''
    const path = issued ? `/api/v1/billing/issued/summary${suffix}` : `/api/v1/billing/received/summary${suffix}`
    void
  apiClient.getJson(path).then((body) => {
      if (!active || !isRecord(body)) return
      setSummary({
        total: typeof body.total === 'number' ? body.total : 0,
        complete: typeof body.complete === 'number' ? body.complete : 0,
        pendingAttachment: typeof body.pendingAttachment === 'number' ? body.pendingAttachment : 0,
        drafts: typeof body.drafts === 'number' ? body.drafts : 0,
        registered: typeof body.registered === 'number' ? body.registered : 0,
        observed: typeof body.observed === 'number' ? body.observed : 0,
        paid: typeof body.paid === 'number' ? body.paid : 0,
      })
    }).catch((caught: unknown) => {
      console.error(caught)
      if (active) setSummary(null)
    }).finally(() => { if (active) setSummaryLoading(false) })
    return () => { active = false }
  }, [issued, companyId, period, reloadKey])

  useEffect(() => {
    const onSaved = () => setReloadKey((value) => value + 1)
    window.addEventListener('hisp-billing-saved', onSaved)
    return () => window.removeEventListener('hisp-billing-saved', onSaved)
  }, [])

  const pages = Math.max(1, Math.ceil(total / 10))
  const filtered = Boolean(search || status || period)
  const from = total === 0 ? 0 : (page - 1) * 10 + 1
  const to = Math.min(page * 10, total)

  function clearFilters() {
    setQ('')
    setSearch('')
    setStatus('')
    setPeriod('')
    setPage(1)
    onNotice(null)
  }

  if (issued) {
    const meter = (value: number) => (summary && summary.total > 0 ? `${Math.round((value / summary.total) * 10000) / 100}%` : null)
    return (
      <section className="issued-board">
        <button type="button" className="back" onClick={onBack}>{tx('← Volver a Facturación')}</button>
        <div className="heading issued-heading">
          <div>
            <div className="eyebrow">{tx('Facturación · Comprobantes de salida')}</div>
            <h1>{tx('Emisión y registro interno')}</h1>
            <p>{tx('Registra, consulta y administra internamente las facturas y boletas de los clientes.')}</p>
          </div>
          {canManage ? (
            <button type="button" className="btn primary issued-create" onClick={onCreate} disabled={loading && items.length === 0 && !listError}>
              <span aria-hidden="true">＋</span> {tx('Registrar comprobante')}
            </button>
          ) : null}
        </div>
        <section className="issued-stats" aria-label={tx('Resumen de comprobantes')}>
          {summaryLoading && !summary ? [0, 1, 2, 3].map((key) => <article key={key} className="issued-stat skeleton" aria-hidden="true" />) : (
            <>
              <article className="issued-stat registered" style={meter(summary?.total ?? 0) ? { ['--meter' as string]: meter(summary?.total ?? 0) ?? undefined } : undefined}>
                <div className="issued-stat-head"><div className="issued-stat-label">{tx('Comprobantes registrados')}</div><span className="issued-stat-icon" aria-hidden="true">▤</span></div>
                <div className="issued-stat-value-row"><strong>{summary ? summary.total : '—'}</strong><span className="issued-stat-tag">TOTAL</span></div>
                <span className="issued-stat-desc">{tx('Documentos en el historial')}</span>
                {summary && summary.total > 0 ? <div className="issued-stat-meter"><span /></div> : null}
              </article>
              <article className="issued-stat complete" style={meter(summary?.complete ?? 0) ? { ['--meter' as string]: meter(summary?.complete ?? 0) ?? undefined } : undefined}>
                <div className="issued-stat-head"><div className="issued-stat-label">{tx('Completos')}</div><span className="issued-stat-icon" aria-hidden="true">✓</span></div>
                <div className="issued-stat-value-row"><strong>{summary ? summary.complete : '—'}</strong>{summary && summary.total > 0 ? <span className="issued-stat-tag">{Math.round((summary.complete / summary.total) * 100)}{tx('% DEL TOTAL')}</span> : null}</div>
                <span className="issued-stat-desc">{tx('Con documentación adjunta')}</span>
                {summary && summary.total > 0 ? <div className="issued-stat-meter"><span /></div> : null}
              </article>
              <article className="issued-stat pending" style={meter(summary?.pendingAttachment ?? 0) ? { ['--meter' as string]: meter(summary?.pendingAttachment ?? 0) ?? undefined } : undefined}>
                <div className="issued-stat-head"><div className="issued-stat-label">{tx('Pendientes')}</div><span className="issued-stat-icon" aria-hidden="true">◷</span></div>
                <div className="issued-stat-value-row"><strong>{summary ? summary.pendingAttachment : '—'}</strong><span className="issued-stat-tag">{tx('POR ATENDER')}</span></div>
                <span className="issued-stat-desc">{tx('Requieren adjuntar factura')}</span>
                {summary && summary.total > 0 ? <div className="issued-stat-meter"><span /></div> : null}
              </article>
              <article className="issued-stat drafts" style={meter(summary?.drafts ?? 0) ? { ['--meter' as string]: meter(summary?.drafts ?? 0) ?? undefined } : undefined}>
                <div className="issued-stat-head"><div className="issued-stat-label">{tx('Borradores')}</div><span className="issued-stat-icon" aria-hidden="true">✎</span></div>
                <div className="issued-stat-value-row"><strong>{summary ? summary.drafts : '—'}</strong><span className="issued-stat-tag">{tx('EN EDICIÓN')}</span></div>
                <span className="issued-stat-desc">{tx('Registros por continuar')}</span>
                {summary && summary.total > 0 ? <div className="issued-stat-meter"><span /></div> : null}
              </article>
            </>
          )}
        </section>
        <div className="section issued-panel">
          <div className="section-head">
            <div>
              <h3>{tx('Boletas y comprobantes registrados')}</h3>
              <p>{tx('Historial de comprobantes emitidos y registros internos de la empresa.')}</p>
            </div>
            <span className="tag">{total} registro{total === 1 ? '' : 's'}</span>
          </div>
          <div className="toolbar issued-filters">
            <label className="issued-search">
              <span aria-hidden="true">⌕</span>
              <input className="search" value={q} onChange={(event) => setQ(event.target.value)} placeholder={tx('Buscar por código interno, cliente o documento...')} />
            </label>
            {companies.length > 1 ? (
              <select className="select" value={companyId} onChange={(event) => { setCompanyId(event.target.value); setPage(1) }} aria-label={tx('Empresa')}>
                {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
              </select>
            ) : null}
            <select className="select" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }} aria-label={tx('Estado')}>
              <option value="">{tx('Todos los estados')}</option>
              {ISSUED_STATUSES.map((item) => <option key={item.value} value={item.value}>{tx(item.label)}</option>)}
            </select>
            <select className="select" value={period} onChange={(event) => { setPeriod(event.target.value); setPage(1) }} aria-label={tx('Periodo')}>
              <option value="">{tx('Todos los periodos')}</option>
              <option value="THIS_MONTH">{tx('Este mes')}</option>
              <option value="PREVIOUS_MONTH">{tx('Mes anterior')}</option>
            </select>
            <button type="button" className="btn issued-clear" onClick={clearFilters}>{tx('↺ Limpiar filtros')}</button>
          </div>
          {listError ? (
            <div className="issued-load-error" role="alert">
              <span>{listError}</span>
              <button type="button" className="btn small" onClick={() => setReloadKey((value) => value + 1)}>{tx('Reintentar')}</button>
            </div>
          ) : null}
          <div className="table-wrap issued-table-wrap">
            <table className="issued-table">
              <thead>
                <tr>
                  <th>{tx('Código interno')}</th>
                  <th>{tx('Fecha de emisión')}</th>
                  <th>{tx('Cliente / contraparte')}</th>
                  <th>{tx('Documento')}</th>
                  <th>{tx('Empresa')}</th>
                  <th>{tx('Total')}</th>
                  <th>{tx('Estado')}</th>
                  <th>{tx('Acciones')}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? [0, 1, 2, 3, 4].map((key) => (
                  <tr key={`sk-${key}`} className="issued-skel-row"><td colSpan={8}><span className="issued-skel-bar" /></td></tr>
                )) : null}
                {!loading && !listError && items.length === 0 && filtered ? (
                  <tr>
                    <td colSpan={8}>
                      <div className="empty">
                        <div className="empty-icon">⌕</div>
                        <strong>{tx('No se encontraron comprobantes')}</strong>
                        {tx('Prueba modificando los filtros o la búsqueda.')}
                        <div style={{ marginTop: 12 }}>
                          <button type="button" className="btn small" onClick={clearFilters}>{tx('Limpiar filtros')}</button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : null}
                {!loading && !listError && items.length === 0 && !filtered ? (
                  <tr>
                    <td colSpan={8}>
                      <div className="empty">
                        <div className="empty-icon">▤</div>
                        <strong>{tx('Aún no hay comprobantes registrados')}</strong>
                        {tx('Registra el primer comprobante para comenzar a construir el historial.')}
                        {canManage ? (
                          <div style={{ marginTop: 12 }}>
                            <button type="button" className="btn primary" onClick={onCreate}>{tx('Registrar comprobante')}</button>
                          </div>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ) : null}
                {!loading ? items.map((row) => (
                  <tr key={row.id}>
                    <td className="code">{row.fullNumber || '—'}</td>
                    <td>{formatDay('issuedOn' in row ? row.issuedOn : null)}</td>
                    <td className="client">{partyLabel(row)}</td>
                    <td>{partyDocument(row)}</td>
                    <td>{('companyName' in row ? row.companyName : null) || '—'}</td>
                    <td className="amount">{formatAmount(row.currency, row.total)}</td>
                    <td><span className={`issued-status ${issuedStatusClass(row.status)}`}>{statusLabel(row.status, flow)}</span></td>
                    <td>
                      <div className="issued-actions">
                        <button type="button" className="issued-icon-btn" title={tx('Ver detalle')} aria-label={tx('Ver detalle de {v0}', { v0: row.fullNumber })} onClick={() => onDetail(row)}><EyeIcon /></button>
                        {canManage && row.status === 'PENDING_COMPLETE' ? (
                          <button type="button" className="issued-icon-btn" title={tx('Editar comprobante')} aria-label={tx('Editar comprobante {v0}', { v0: row.fullNumber })} onClick={() => onContinue(row)}><PencilIcon /></button>
                        ) : null}
                        {canManage && row.status === 'DRAFT' ? (
                          <button type="button" className="issued-icon-btn" title={tx('Continuar borrador')} aria-label={tx('Continuar borrador {v0}', { v0: row.fullNumber })} onClick={() => onContinue(row)}><ContinueIcon /></button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )) : null}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <span>{total === 0 ? '0 registros' : tx('Mostrando {v0}–{v1} de {v2} registros', { v0: from, v1: to, v2: total })}</span>
            <div className="pager-actions">
              <button type="button" className="btn small" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>{tx('Anterior')}</button>
              <button type="button" className="btn small" disabled>{page} / {pages}</button>
              <button type="button" className="btn small" disabled={loading || page >= pages} onClick={() => setPage((value) => value + 1)}>{tx('Siguiente')}</button>
            </div>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="issued-board">
      <button type="button" className="back" onClick={onBack}>{tx('← Volver a Facturación')}</button>
      <div className="heading issued-heading">
        <div>
          <div className="eyebrow">{tx('Facturación · Comprobantes de entrada')}</div>
          <h1>{tx('Boletas recibidas')}</h1>
          <p>{tx('Registra, consulta y controla los comprobantes recibidos de proveedores y otras entidades.')}</p>
        </div>
        {canManage ? (
          <button type="button" className="btn primary issued-create" onClick={onCreate} disabled={loading && items.length === 0 && !listError}>
            <span aria-hidden="true">＋</span> {tx('Registrar boleta recibida')}
          </button>
        ) : null}
      </div>
      <section className="issued-stats" aria-label={tx('Resumen de boletas recibidas')}>
        {summaryLoading && !summary ? [0, 1, 2, 3].map((key) => <article key={key} className="issued-stat skeleton" aria-hidden="true" />) : (
          <>
            <article className="issued-stat received-total">
              <div className="issued-stat-head"><div className="issued-stat-label">{tx('Boletas recibidas')}</div><span className="issued-stat-icon" aria-hidden="true">▤</span></div>
              <div className="issued-stat-value-row"><strong>{summary ? summary.total : '—'}</strong><span className="issued-stat-tag">TOTAL</span></div>
              <span className="issued-stat-desc">{tx('Comprobantes registrados en el alcance seleccionado')}</span>
            </article>
            <article className="issued-stat received-registered">
              <div className="issued-stat-head"><div className="issued-stat-label">{tx('Registradas')}</div><span className="issued-stat-icon" aria-hidden="true">✓</span></div>
              <div className="issued-stat-value-row"><strong>{summary ? summary.registered : '—'}</strong><span className="issued-stat-tag">{'GUARDADAS'}</span></div>
              <span className="issued-stat-desc">{tx('Registros guardados correctamente en el sistema')}</span>
            </article>
            <article className="issued-stat received-drafts">
              <div className="issued-stat-head"><div className="issued-stat-label">{tx('Borradores')}</div><span className="issued-stat-icon" aria-hidden="true">✎</span></div>
              <div className="issued-stat-value-row"><strong>{summary ? summary.drafts : '—'}</strong><span className="issued-stat-tag">{tx('EN EDICIÓN')}</span></div>
              <span className="issued-stat-desc">{tx('Registros pendientes de completar')}</span>
            </article>
            <article className="issued-stat received-observed">
              <div className="issued-stat-head"><div className="issued-stat-label">{tx('Observadas')}</div><span className="issued-stat-icon" aria-hidden="true">!</span></div>
              <div className="issued-stat-value-row"><strong>{summary ? summary.observed : '—'}</strong><span className="issued-stat-tag">{'SEGUIMIENTO'}</span></div>
              <span className="issued-stat-desc">{tx('Comprobantes con estado Observada')}</span>
            </article>
          </>
        )}
      </section>
      <div className="section issued-panel">
        <div className="section-head">
          <div>
            <h3>{tx('Registro de boletas recibidas')}</h3>
            <p>{tx('Historial de comprobantes ingresados a la empresa.')}</p>
          </div>
          <span className="tag">{total} registro{total === 1 ? '' : 's'}</span>
        </div>
        <div className={`toolbar issued-filters received-filters${companies.length > 1 ? ' has-company' : ''}`}>
          <label className="received-filter received-search">
            <span className="received-filter-label">{tx('Búsqueda')}</span>
            <span className="received-search-wrap">
              <span className="received-search-icon" aria-hidden="true">⌕</span>
              <input className="search" value={q} onChange={(event) => setQ(event.target.value)} placeholder={tx('Buscar por número, proveedor o RUC...')} />
            </span>
          </label>
          {companies.length > 1 ? (
            <label className="received-filter">
              <span className="received-filter-label">{tx('Empresa')}</span>
              <select className="select" value={companyId} onChange={(event) => { setCompanyId(event.target.value); setPage(1) }} aria-label={tx('Empresa')}>
                {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
              </select>
            </label>
          ) : null}
          <label className="received-filter">
            <span className="received-filter-label">{tx('Estado')}</span>
            <select className="select" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }} aria-label={tx('Estado')}>
              <option value="">{tx('Todos los estados')}</option>
              {RECEIVED_STATUSES.map((item) => <option key={item.value} value={item.value}>{tx(item.label)}</option>)}
            </select>
          </label>
          <label className="received-filter">
            <span className="received-filter-label">{tx('Periodo')}</span>
            <select className="select" value={period} onChange={(event) => { setPeriod(event.target.value); setPage(1) }} aria-label={tx('Periodo')}>
              <option value="">{tx('Todos los periodos')}</option>
              <option value="THIS_MONTH">{tx('Este mes')}</option>
              <option value="PREVIOUS_MONTH">{tx('Mes anterior')}</option>
            </select>
          </label>
          <button type="button" className="btn issued-clear" onClick={clearFilters}>{tx('↺ Limpiar filtros')}</button>
        </div>
        {listError ? (
          <div className="issued-load-error" role="alert">
            <span>{listError}</span>
            <button type="button" className="btn small" onClick={() => setReloadKey((value) => value + 1)}>{tx('Reintentar')}</button>
          </div>
        ) : null}
        <div className="table-wrap issued-table-wrap">
          <table className="issued-table received-table">
            <thead>
              <tr>
                <th>{tx('N.º de boleta')}</th>
                <th>{tx('Fecha de recepción')}</th>
                <th>{tx('Proveedor')}</th>
                <th>RUC</th>
                <th>{tx('Concepto')}</th>
                <th className="amount">{tx('Total')}</th>
                <th>{tx('Estado')}</th>
                <th>{tx('Acciones')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? [0, 1, 2, 3, 4].map((key) => (
                <tr key={`sk-${key}`} className="issued-skel-row"><td colSpan={8}><span className="issued-skel-bar" /></td></tr>
              )) : null}
              {!loading && !listError && items.length === 0 && filtered ? (
                <tr>
                  <td colSpan={8}>
                    <div className="empty">
                      <div className="empty-icon">⌕</div>
                      <strong>{tx('No se encontraron comprobantes recibidos')}</strong>
                      {tx('Prueba modificando los filtros o la búsqueda.')}
                      <div style={{ marginTop: 12 }}>
                        <button type="button" className="btn small" onClick={clearFilters}>{tx('Limpiar filtros')}</button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : null}
              {!loading && !listError && items.length === 0 && !filtered ? (
                <tr>
                  <td colSpan={8}>
                    <div className="empty">
                      <div className="empty-icon">▤</div>
                      <strong>{tx('Aún no hay boletas recibidas')}</strong>
                      {tx('Registra el primer documento de proveedor para iniciar el control de comprobantes recibidos.')}
                      {canManage ? (
                        <div style={{ marginTop: 12 }}>
                          <button type="button" className="btn primary" onClick={onCreate}>{tx('Registrar boleta recibida')}</button>
                        </div>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ) : null}
              {!loading ? items.map((row) => (
                <tr key={row.id}>
                  <td className="code">{row.fullNumber || '—'}</td>
                  <td>{formatDay('receivedOn' in row ? row.receivedOn : null)}</td>
                  <td className="client">{row.partyName || ('supplier' in row ? row.supplier?.legalName : null) || '—'}</td>
                  <td>{row.partyDocumentNumber || ('supplier' in row ? row.supplier?.taxId : null) || '—'}</td>
                  <td>{('conceptSummary' in row ? row.conceptSummary : null) || '—'}</td>
                  <td className="amount">{formatAmount(row.currency, row.total)}</td>
                  <td><span className={`issued-status ${receivedStatusClass(row.status)}`}>{statusLabel(row.status, flow)}</span></td>
                  <td>
                    <div className="issued-actions">
                      <button type="button" className="issued-icon-btn" title={tx('Ver detalle')} aria-label={tx('Ver detalle de {v0}', { v0: row.fullNumber })} onClick={() => onDetail(row)}><EyeIcon /></button>
                      {canManage && row.status === 'DRAFT' ? (
                        <button type="button" className="issued-icon-btn" title={tx('Continuar borrador')} aria-label={tx('Continuar borrador {v0}', { v0: row.fullNumber })} onClick={() => onContinue(row)}><ContinueIcon /></button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              )) : null}
            </tbody>
          </table>
        </div>
        <div className="pager">
          <span>{total === 0 ? '0 registros' : tx('Mostrando {v0}–{v1} de {v2} registros', { v0: from, v1: to, v2: total })}</span>
          <div className="pager-actions">
            <button type="button" className="btn small" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>{tx('Anterior')}</button>
            <button type="button" className="btn small" disabled>{page} / {pages}</button>
            <button type="button" className="btn small" disabled={loading || page >= pages} onClick={() => setPage((value) => value + 1)}>{tx('Siguiente')}</button>
          </div>
        </div>
      </div>
    </section>
  )
}

function BoletaFormModal({
  flow,
  companies,
  editingId,
  onClose,
  onSaved,
}: {
  flow: Flow
  companies: CompanyOpt[]
  editingId: string | null
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const { ask, dialog } = useConfirmDialog()
  const issued = flow === 'emision'
  const bodyRef = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(0)
  const [maxReached, setMaxReached] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [companyId, setCompanyId] = useState(companies[0]?.companyId ?? '')
  const [voucherType, setVoucherType] = useState<'SALES_RECEIPT' | 'COMMERCIAL_INVOICE'>('SALES_RECEIPT')
  const [series, setSeries] = useState(issued ? 'B001' : '')
  const [number, setNumber] = useState('')
  const [issuedOn, setIssuedOn] = useState(new Date().toISOString().slice(0, 10))
  const [receivedOn, setReceivedOn] = useState(new Date().toISOString().slice(0, 10))
  const [dueOn, setDueOn] = useState('')
  const [currency, setCurrency] = useState('PEN')
  const [exchangeRate, setExchangeRate] = useState('')
  const [exchangeRateDate, setExchangeRateDate] = useState(new Date().toISOString().slice(0, 10))
  const [operationType, setOperationType] = useState('VENTA_INTERNA')
  const [partyQuery, setPartyQuery] = useState('')
  const [partyHits, setPartyHits] = useState<PartyHit[]>([])
  const [partyId, setPartyId] = useState('')
  const [documentType, setDocumentType] = useState(issued ? 'DNI' : 'RUC')
  const [documentNumber, setDocumentNumber] = useState('')
  const [partyName, setPartyName] = useState('')
  const [partyEmail, setPartyEmail] = useState('')
  const [partyPhone, setPartyPhone] = useState('')
  const [partyAddress, setPartyAddress] = useState('')
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()])
  const [paymentForm, setPaymentForm] = useState<'CONTADO' | 'CREDITO'>('CONTADO')
  const [paymentMethod, setPaymentMethod] = useState('TRANSFER')
  const [paymentTerm, setPaymentTerm] = useState('')
  const [paymentReference, setPaymentReference] = useState('')
  const [observations, setObservations] = useState('')
  const [internalStatus, setInternalStatus] = useState('PENDING_ATTACHMENT')
  const [statusReason, setStatusReason] = useState('')
  const [attachment, setAttachment] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const dirty = Boolean(
    partyId
    || partyName
    || documentNumber
    || (!issued && series.trim())
    || (issued && series.trim().toUpperCase() !== (voucherType === 'COMMERCIAL_INVOICE' ? 'F001' : 'B001'))
    || number
    || observations
    || attachment
    || lines.some((line) => line.description || line.unitPrice),
  )
  const totals = useMemo(() => totalsOf(lines), [lines])
  const rate = Number(exchangeRate)
  const usd = issued && currency === 'USD'

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }, [step])

  useEffect(() => {
    if (!editingId) return
    let active = true
    const path = issued ? `/api/v1/billing/issued/${editingId}` : `/api/v1/billing/received/${editingId}`
    void
  apiClient.getJson(path).then((body) => {
      if (!active || !isRecord(body)) return
      if (typeof body.companyId === 'string') setCompanyId(body.companyId)
      if (body.documentType === 'COMMERCIAL_INVOICE' || body.documentType === 'SALES_RECEIPT') setVoucherType(body.documentType)
      if (typeof body.series === 'string') setSeries(body.series)
      if (body.number != null) setNumber(String(body.number))
      if (typeof body.issuedOn === 'string') setIssuedOn(body.issuedOn)
      if (typeof body.receivedOn === 'string') setReceivedOn(body.receivedOn)
      if (typeof body.dueOn === 'string') setDueOn(body.dueOn)
      if (typeof body.currency === 'string') setCurrency(body.currency)
      if (typeof body.exchangeRate === 'string') setExchangeRate(body.exchangeRate)
      if (typeof body.exchangeRateDate === 'string') setExchangeRateDate(body.exchangeRateDate)
      if (typeof body.operationType === 'string') setOperationType(body.operationType)
      const customer = isRecord(body.customer) ? body.customer : null
      const supplier = isRecord(body.supplier) ? body.supplier : null
      const nextPartyId = issued
        ? (typeof body.customerId === 'string' ? body.customerId : typeof customer?.id === 'string' ? customer.id : '')
        : (typeof body.supplierId === 'string' ? body.supplierId : typeof supplier?.id === 'string' ? supplier.id : '')
      setPartyId(nextPartyId)
      if (typeof body.partyDocumentType === 'string') setDocumentType(body.partyDocumentType)
      if (typeof body.partyDocumentNumber === 'string') setDocumentNumber(body.partyDocumentNumber)
      if (typeof body.partyName === 'string') setPartyName(body.partyName)
      if (typeof body.partyEmail === 'string') setPartyEmail(body.partyEmail)
      if (typeof body.partyPhone === 'string') setPartyPhone(body.partyPhone)
      if (typeof body.partyAddress === 'string') setPartyAddress(body.partyAddress)
      if (body.paymentForm === 'CONTADO' || body.paymentForm === 'CREDITO') setPaymentForm(body.paymentForm)
      if (typeof body.paymentMethod === 'string') setPaymentMethod(body.paymentMethod)
      if (typeof body.paymentTerm === 'string') setPaymentTerm(body.paymentTerm)
      if (typeof body.paymentReference === 'string') setPaymentReference(body.paymentReference)
      if (typeof body.observations === 'string') setObservations(body.observations)
      if (typeof body.status === 'string' && issued) setInternalStatus(body.status === 'DRAFT' || body.status === 'PENDING_COMPLETE' ? 'PENDING_ATTACHMENT' : body.status)
      if (typeof body.statusReason === 'string') setStatusReason(body.statusReason)
      if (Array.isArray(body.lines) && body.lines.length > 0) {
        setLines(body.lines.flatMap((line) => {
          if (!isRecord(line))
  return []
          const tax = line.taxAffectation === 'EXONERADO' || line.taxAffectation === 'INAFECTO' ? line.taxAffectation : 'GRAVADO'
          return [{
            id: crypto.randomUUID(),
            description: typeof line.description === 'string' ? line.description : '',
            unitCode: typeof line.unitCode === 'string' && line.unitCode ? line.unitCode : tx('Unidad'),
            quantity: typeof line.quantity === 'string' ? line.quantity : '1',
            unitPrice: typeof line.unitPrice === 'string' ? line.unitPrice : '',
            taxAffectation: tax,
          }]
        }))
      }
      setStep(0)
      setMaxReached(3)
      setError(null)
    }).catch((caught: unknown) => {
      if (active) setError(messageOf(caught, tx('No se pudo recuperar el borrador.')))
    })
    return () => { active = false }
  }, [editingId, issued])

  useEffect(() => {
    if (partyId || partyQuery.trim().length < 2 || !companyId) {
      setPartyHits([])
      return
    }
    let active = true
    const timer = window.setTimeout(() => {
      const path = issued
        ? `/api/v1/customers?q=${encodeURIComponent(partyQuery.trim())}&companyId=${companyId}&page=1&pageSize=8`
        : `/api/v1/suppliers?q=${encodeURIComponent(partyQuery.trim())}&companyId=${companyId}&page=1&pageSize=8`
      void
  apiClient.getJson(path).then((body) => {
        if (!active) return
        const rows = Array.isArray(body) ? body : isRecord(body) && Array.isArray(body.items) ? body.items : []
        setPartyHits(rows.flatMap((item) => {
          if (!isRecord(item) || typeof item.id !== 'string')
  return []
          if (issued) {
            return [{
              id: item.id,
              label: String(item.displayName ?? ''),
              documentType: String(item.documentType ?? 'DNI'),
              documentNumber: String(item.documentNumber ?? ''),
              name: String(item.displayName ?? ''),
              email: String(item.email ?? ''),
              phone: String(item.phone ?? ''),
              address: String(item.billingAddress ?? item.address ?? ''),
              companyId: String(item.companyId ?? companyId),
            }]
          }
          return [{
            id: item.id,
            label: String(item.legalName ?? item.tradeName ?? ''),
            documentType: 'RUC',
            documentNumber: String(item.taxId ?? ''),
            name: String(item.legalName ?? ''),
            email: String(item.email ?? item.invoiceEmail ?? ''),
            phone: String(item.phone ?? ''),
            address: String(item.address ?? ''),
            companyId: String(item.companyId ?? companyId),
          }]
        }))
      }).catch(() => { if (active) setPartyHits([]) })
    }, 250)
    return () => { active = false; window.clearTimeout(timer) }
  }, [partyQuery, companyId, partyId, issued])

  function clearField(key: string) {
    setFieldErrors((current) => {
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  function validateStep(target: number): Record<string, string> {
    const errors: Record<string, string> = {}
    if (target >= 0) {
      if (!companyId) errors.companyId = 'Selecciona la empresa responsable.'
      if (!series.trim()) errors.series = 'Ingresa la serie del comprobante.'
      if (!issued && !number.trim()) errors.number = 'El correlativo debe ser válido.'
      if (issued && !issuedOn) errors.issuedOn = 'Indica la fecha de emisión.'
      if (issued && !voucherType) errors.voucherType = 'Selecciona el tipo de comprobante.'
      if (!issued && !receivedOn) errors.receivedOn = 'Indica la fecha de recepción.'
      if (!currency) errors.currency = 'Selecciona la moneda.'
    }
    if (target >= 1) {
      if (!partyId) errors.partyId = issued ? tx('Selecciona un cliente.') : tx('Selecciona un proveedor.')
      if (!documentNumber.trim()) errors.documentNumber = issued ? tx('Ingresa el número de documento.') : tx('Ingresa el RUC del proveedor.')
      if (!partyName.trim()) errors.partyName = 'Ingresa el nombre / razón social.'
    }
    if (target >= 2) {
      if (lines.length === 0) errors.lines = 'Agrega al menos un ítem al comprobante.'
      lines.forEach((line, index) => {
        if (!line.description.trim()) errors[`line-${index}-description`] = 'La descripción es obligatoria.'
        if (issued && !line.unitCode.trim()) errors[`line-${index}-unitCode`] = 'Ingresa la unidad.'
        if (!(Number(line.quantity) > 0)) errors[`line-${index}-quantity`] = 'Ingresa una cantidad mayor que cero.'
        if (line.unitPrice === '' || Number(line.unitPrice) < 0) errors[`line-${index}-unitPrice`] = 'El valor unitario no puede ser negativo.'
      })
      if (issued && currency === 'USD') {
        if (!exchangeRate.trim() || !(Number(exchangeRate) > 0) || !/^\d+(\.\d{1,6})?$/.test(exchangeRate.trim())) {
          errors.exchangeRate = 'Ingresa un tipo de cambio mayor que cero.'
        }
        if (!exchangeRateDate) errors.exchangeRateDate = 'Indica la fecha del tipo de cambio.'
      }
    }
    if (target >= 3 && !paymentForm) errors.paymentForm = 'Selecciona la forma de pago.'
    if (target >= 3 && issued && internalStatus === 'COMPLETE' && !attachment) {
      errors.attachment = 'El estado Completo requiere el documento final adjunto.'
    }
    if (target >= 3 && issued && internalStatus === 'OBSERVED' && !statusReason.trim()) {
      errors.statusReason = 'Indica el motivo de la observación.'
    }
    if (target >= 3 && issued && attachment) {
      const issue = attachmentIssue(attachment)
      if (issue) errors.attachment = issue
    }
    return errors
  }

  function focusFirst(errors: Record<string, string>) {
    const first = Object.keys(errors)[0]
    if (!first) return
    window.setTimeout(() => {
      const root = document.querySelector(`[data-field="${first}"]`)
      if (root instanceof HTMLElement) {
        root.scrollIntoView({ behavior: 'smooth', block: 'center' })
        const control = root.querySelector('input, select, textarea')
        if (control instanceof HTMLElement) control.focus()
      }
    }, 40)
  }

  function goNext() {
    const errors = validateStep(step)
    setFieldErrors(errors)
    if (Object.keys(errors).length) {
      focusFirst(errors)
      return
    }
    const next = Math.min(3, step + 1)
    setStep(next)
    setMaxReached((value) => Math.max(value, next))
    setFieldErrors({})
  }

  function goStep(target: number) {
    if (target > maxReached) return
    if (target > step) {
      const errors = validateStep(step)
      setFieldErrors(errors)
      if (Object.keys(errors).length) {
        focusFirst(errors)
        return
      }
    }
    setStep(target)
    setFieldErrors({})
  }

  async function requestClose() {
    if (dirty && !(await ask({ title: tx('Cambios sin guardar'), body: tx('Hay cambios sin guardar. ¿Desea cerrar el formulario?'), confirmLabel: tx('Cerrar') }))) return
    onClose()
  }

  async function submit(asDraft: boolean) {
    const errors = asDraft ? {} : validateStep(3)
    setFieldErrors(errors)
    if (Object.keys(errors).length) {
      setStep(Object.keys(errors).some((key) => key.startsWith('line-') || key === 'lines' || key.startsWith('exchangeRate')) ? 2 : Object.keys(errors).some((key) => key.startsWith('party') || key === 'documentNumber') ? 1 : Object.keys(errors).some((key) => key === 'paymentForm' || key === 'attachment' || key === 'statusReason') ? 3 : 0)
      focusFirst(errors)
      return
    }
    if (asDraft && !companyId) {
      setError(tx('Selecciona la empresa para guardar el borrador.'))
      return
    }
    if (asDraft && !partyId) {
      setError(issued ? tx('Selecciona el cliente para guardar el borrador. El comprobante queda vinculado al cliente.') : tx('Selecciona el proveedor para guardar el borrador. El comprobante queda vinculado al proveedor.'))
      return
    }
    setSaving(true)
    setError(null)
    try {
      const payloadLines = lines.map((line) => ({
        description: line.description.trim(),
        unitCode: line.unitCode,
        quantity: line.quantity,
        unitPrice: line.unitPrice || '0',
        taxAffectation: line.taxAffectation,
        code: 'ITEM',
      }))
      if (issued) {
        const payload = {
          companyId,
          customerId: partyId,
          documentType: voucherType,
          series,
          currency,
          exchangeRate: currency === 'USD' ? exchangeRate : undefined,
          exchangeRateDate: currency === 'USD' ? exchangeRateDate : undefined,
          issuedOn,
          dueOn: dueOn || undefined,
          operationType,
          paymentForm,
          paymentMethod,
          paymentTerm: paymentTerm || undefined,
          paymentReference: paymentReference || undefined,
          partyDocumentType: documentType,
          partyDocumentNumber: documentNumber,
          partyName,
          partyEmail: partyEmail || undefined,
          partyPhone: partyPhone || undefined,
          partyAddress: partyAddress || undefined,
          observations: observations || undefined,
          asDraft,
          internalStatus: asDraft ? 'DRAFT' : internalStatus === 'COMPLETE' ? 'PENDING_ATTACHMENT' : internalStatus,
          statusReason: statusReason || undefined,
          lines: payloadLines,
        }
        const saved = editingId
          ? await apiClient.patchJson(`/api/v1/billing/issued/${editingId}`, payload)
          : await apiClient.postJson('/api/v1/billing/issued', payload)
        const savedId = isRecord(saved) && typeof saved.id === 'string' ? saved.id : editingId
        if (!savedId)
  throw new ApiError(500, 'INVALID_RESPONSE', tx('El servidor no confirmó el identificador del comprobante guardado.'))
        if (attachment && savedId) {
          const form = new FormData()
          form.append('file', attachment)
          await apiClient.postForm(`/api/v1/billing/issued/${savedId}/attachments`, form)
        }
        onSaved(asDraft ? tx('Borrador del comprobante guardado internamente.') : tx('Comprobante registrado internamente.'))
      } else {
        const payload = {
          companyId,
          supplierId: partyId,
          series,
          number,
          currency,
          receivedOn,
          issuedOn: issuedOn || undefined,
          dueOn: dueOn || undefined,
          operationType,
          paymentForm,
          paymentMethod,
          paymentTerm: paymentTerm || undefined,
          paymentReference: paymentReference || undefined,
          partyDocumentType: documentType,
          partyDocumentNumber: documentNumber,
          partyName,
          partyEmail: partyEmail || undefined,
          partyPhone: partyPhone || undefined,
          partyAddress: partyAddress || undefined,
          observations: observations || undefined,
          asDraft,
          lines: payloadLines,
        }
        const saved = editingId
          ? await apiClient.patchJson(`/api/v1/billing/received/${editingId}`, payload)
          : await apiClient.postJson('/api/v1/billing/received', payload)
        if (!isRecord(saved) || typeof saved.id !== 'string') {
          throw new ApiError(500, 'INVALID_RESPONSE', tx('El servidor no confirmó el identificador del comprobante guardado.'))
        }
        onSaved(asDraft ? tx('Borrador del comprobante recibido guardado.') : tx('Comprobante recibido guardado.'))
      }
      window.dispatchEvent(new Event('hisp-billing-saved'))
    } catch (caught: unknown) {
      setError(messageOf(caught, asDraft ? tx('No se pudo guardar el borrador.') : tx('No se pudo guardar el comprobante.')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !saving) void
  requestClose() }}>
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <div className="type-label">{issued ? tx('Emisión') : tx('Recepción')}</div>
            <h2>{editingId ? (issued ? tx('Continuar comprobante') : tx('Continuar boleta recibida')) : issued ? tx('Registrar comprobante') : tx('Registrar boleta recibida')}</h2>
          </div>
          <button type="button" className="close" onClick={() => void
  requestClose()} disabled={saving}>×</button>
        </div>
        <div className="modal-body" ref={bodyRef}>
          <div className="billing-stepper" aria-label={tx('Etapas del comprobante')}>
            {STEPS.map((label, index) => (
              <div key={label} style={{ display: 'contents' }}>
                {index > 0 ? <span className="step-connector" /> : null}
                <button
                  type="button"
                  className={`billing-step${step === index ? ' active' : ''}${index < step ? ' done' : ''}`}
                  disabled={index > maxReached}
                  onClick={() => goStep(index)}
                >
                  <span className="step-circle">{String(index + 1).padStart(2, '0')}</span>
                  <span className="step-caption"><small>{tx('PASO')} {String(index + 1).padStart(2, '0')}</small><strong>{index === 1 ? (issued ? tx('Cliente') : tx('Proveedor')) : tx(label)}</strong></span>
                </button>
              </div>
            ))}
          </div>

          {step === 0 ? (
            <div className="form-section">
              <div className="form-section-head"><span className="num">01</span><div><strong>{tx('Datos del comprobante')}</strong><small>{tx('Identificación tributaria y datos de')} {issued ? tx('emisión') : tx('recepción')}.</small></div></div>
              <div className="form-section-content">
                <div className="form-grid">
                  <div className="field" data-field="companyId">
                    <label>{tx('Empresa responsable *')}</label>
                    <select className={fieldErrors.companyId ? 'invalid' : ''} value={companyId} onChange={(event) => { setCompanyId(event.target.value); clearField('companyId') }}>
                      {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
                    </select>
                    {fieldErrors.companyId ? <p className="field-error">{fieldErrors.companyId}</p> : null}
                  </div>
                  <div className="field" data-field="voucherType">
                    <label>{tx('Tipo de comprobante *')}</label>
                    {issued ? (
                      <select value={voucherType} onChange={(event) => {
                        const next = event.target.value as 'SALES_RECEIPT' | 'COMMERCIAL_INVOICE'
                        setVoucherType(next)
                        setSeries((current) => current === 'B001' || current === 'F001' ? (next === 'COMMERCIAL_INVOICE' ? 'F001' : 'B001') : current)
                      }}>
                        <option value="SALES_RECEIPT">{tx('Boleta de venta')}</option>
                        <option value="COMMERCIAL_INVOICE">{tx('Factura')}</option>
                      </select>
                    ) : (
                      <select value="SALES_RECEIPT" disabled><option value="SALES_RECEIPT">{tx('Boleta de venta')}</option></select>
                    )}
                  </div>
                  <div className="field" data-field="series">
                    <label>{tx('Serie *')}</label>
                    <input className={fieldErrors.series ? 'invalid' : ''} value={series} onChange={(event) => { setSeries(event.target.value); clearField('series') }} placeholder={issued && voucherType === 'COMMERCIAL_INVOICE' ? tx('Ej. F001') : tx('Ej. B001')} />
                    {fieldErrors.series ? <p className="field-error">{fieldErrors.series}</p> : null}
                  </div>
                  {!issued ? (
                    <div className="field" data-field="number">
                      <label>{tx('Correlativo *')}</label>
                      <input className={fieldErrors.number ? 'invalid' : ''} value={number} onChange={(event) => { setNumber(event.target.value); clearField('number') }} placeholder={tx('Número del proveedor')} />
                      {fieldErrors.number ? <p className="field-error">{fieldErrors.number}</p> : null}
                    </div>
                  ) : null}
                  <div className="field" data-field={issued ? 'issuedOn' : 'receivedOn'}>
                    <label>{issued ? tx('Fecha de emisión *') : tx('Fecha de recepción *')}</label>
                    <input
                      className={(fieldErrors.issuedOn || fieldErrors.receivedOn) ? 'invalid' : ''}
                      type="date"
                      value={issued ? issuedOn : receivedOn}
                      onChange={(event) => {
                        if (issued) {
                          setIssuedOn(event.target.value)
                          clearField('issuedOn')
                        } else {
                          setReceivedOn(event.target.value)
                          clearField('receivedOn')
                        }
                      }}
                    />
                    {(fieldErrors.issuedOn || fieldErrors.receivedOn) ? <p className="field-error">{fieldErrors.issuedOn || fieldErrors.receivedOn}</p> : null}
                  </div>
                  <div className="field"><label>{tx('Fecha de vencimiento')}</label><input type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} /></div>
                  <div className="field" data-field="currency">
                    <label>{tx('Moneda *')}</label>
                    <select value={currency} onChange={(event) => setCurrency(event.target.value)}><option value="PEN">{tx('PEN · Sol peruano')}</option><option value="USD">{tx('USD · Dólar estadounidense')}</option></select>
                  </div>
                  <div className="field"><label>{tx('Tipo de operación *')}</label><select value={operationType} onChange={(event) => setOperationType(event.target.value)}><option value="VENTA_INTERNA">{tx('Venta interna')}</option><option value="EXPORTACION">{tx('Exportación')}</option><option value="GRATUITA">{tx('Operación gratuita')}</option></select></div>
                </div>
                {!issued ? <div className="info-strip">{tx('Registra los datos tal como aparecen en el comprobante recibido.')}</div> : null}
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="form-section">
              <div className="form-section-head"><span className="num">02</span><div><strong>{issued ? tx('Datos del cliente') : tx('Datos del proveedor')}</strong><small>{tx('Identificación y datos necesarios para el comprobante.')}</small></div></div>
              <div className="form-section-content">
                <div className="form-grid">
                  <div className="field" data-field="partyId">
                    <label>{issued ? tx('Buscar cliente *') : tx('Buscar proveedor *')}</label>
                    <div className="lookup">
                      <input className={fieldErrors.partyId ? 'invalid' : ''} value={partyQuery} onChange={(event) => { setPartyQuery(event.target.value); setPartyId(''); clearField('partyId') }} placeholder={issued ? tx('Buscar por nombre, DNI o código') : tx('Buscar proveedor por razón social o RUC')} />
                    </div>
                    <p className="hint">{tx('Selecciona un registro existente para completar sus datos.')}</p>
                    {partyHits.length > 0 && !partyId ? (
                      <div className="matchlist">
                        {partyHits.map((hit) => (
                          <button key={hit.id} type="button" className="match" onClick={() => {
                            setPartyId(hit.id)
                            setPartyQuery(hit.name)
                            setDocumentType(hit.documentType)
                            setDocumentNumber(hit.documentNumber)
                            setPartyName(hit.name)
                            setPartyEmail(hit.email)
                            setPartyPhone(hit.phone)
                            setPartyAddress(hit.address)
                            setPartyHits([])
                            clearField('partyId'); clearField('documentNumber'); clearField('partyName')
                          }}>
                            <span><b>{hit.name}</b><small>{hit.documentType} {hit.documentNumber}</small></span>
                            <span>{tx('Seleccionar')}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {fieldErrors.partyId ? <p className="field-error">{fieldErrors.partyId}</p> : null}
                  </div>
                  <div className="field"><label>{tx('Tipo de documento *')}</label><select value={documentType} onChange={(event) => setDocumentType(event.target.value)}><option>DNI</option><option>RUC</option><option>CE</option><option>{tx('Pasaporte')}</option></select></div>
                  <div className="field" data-field="documentNumber">
                    <label>{issued ? tx('Número de documento *') : tx('RUC del proveedor *')}</label>
                    <input className={fieldErrors.documentNumber ? 'invalid' : ''} value={documentNumber} onChange={(event) => { setDocumentNumber(event.target.value); clearField('documentNumber') }} />
                    {fieldErrors.documentNumber ? <p className="field-error">{fieldErrors.documentNumber}</p> : null}
                  </div>
                  <div className="field" data-field="partyName">
                    <label>{tx('Nombre / razón social *')}</label>
                    <input className={fieldErrors.partyName ? 'invalid' : ''} value={partyName} onChange={(event) => { setPartyName(event.target.value); clearField('partyName') }} />
                    {fieldErrors.partyName ? <p className="field-error">{fieldErrors.partyName}</p> : null}
                  </div>
                  <div className="field"><label>{tx('Correo electrónico')}</label><input type="email" value={partyEmail} onChange={(event) => setPartyEmail(event.target.value)} /></div>
                  <div className="field"><label>{tx('Teléfono')}</label><input value={partyPhone} onChange={(event) => setPartyPhone(event.target.value)} /></div>
                  <div className="field full"><label>{tx('Dirección fiscal / domicilio')}</label><input value={partyAddress} onChange={(event) => setPartyAddress(event.target.value)} /></div>
                </div>
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="form-section">
              <div className="form-section-head"><span className="num">03</span><div><strong>{tx('Detalle de bienes o servicios')}</strong><small>{tx('Agrega los conceptos, cantidades, precios unitarios e impuestos del comprobante.')}</small></div></div>
              <div className="form-section-content">
                <div className="items-toolbar"><strong>{tx('Ítems del comprobante')}</strong><button type="button" className="btn" onClick={() => setLines((current) => [...current, emptyLine()])}>{tx('＋ Agregar ítem')}</button></div>
                <div className="items-scroll" data-field="lines">
                  <table className="items-table">
                    <thead><tr><th>{tx('Descripción *')}</th><th>{tx('Unidad')}</th><th>{tx('Cantidad *')}</th><th>{tx('Valor unitario *')}</th><th>{tx('Tipo IGV')}</th><th>IGV</th><th>{tx('Importe')}</th><th /></tr></thead>
                    <tbody>
                      {lines.map((line, index) => {
                        const calc = lineCalc(line)
                        return (
                          <tr key={line.id}>
                            <td data-field={`line-${index}-description`}><input className={fieldErrors[`line-${index}-description`] ? 'invalid' : ''} value={line.description} onChange={(event) => setLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, description: event.target.value } : item))} placeholder={tx('Servicio / producto')} /></td>
                            <td data-field={`line-${index}-unitCode`}><input className={`unit-input${fieldErrors[`line-${index}-unitCode`] ? ' invalid' : ''}`} value={line.unitCode} onChange={(event) => setLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, unitCode: event.target.value } : item))} placeholder={tx('Unidad')} maxLength={40} /></td>
                            <td data-field={`line-${index}-quantity`}><input className={fieldErrors[`line-${index}-quantity`] ? 'invalid' : ''} type="number" min="0" step="0.01" value={line.quantity} onChange={(event) => setLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: event.target.value } : item))} /></td>
                            <td data-field={`line-${index}-unitPrice`}><input className={fieldErrors[`line-${index}-unitPrice`] ? 'invalid' : ''} type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => setLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, unitPrice: event.target.value } : item))} placeholder="0.00" /></td>
                            <td><select value={line.taxAffectation} onChange={(event) => setLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, taxAffectation: event.target.value as TaxKind } : item))}><option value="GRAVADO">{tx('Gravado 18%')}</option><option value="EXONERADO">{tx('Exonerado')}</option><option value="INAFECTO">{tx('Inafecto')}</option></select></td>
                            <td>{usd ? tx('US$ {v0}', { v0: money(calc.tax) }) : tx('S/ {v0}', { v0: money(calc.tax) })}{usd && rate > 0 ? <small className="pen-eq">{'S/'} {money(toPen(calc.tax, rate))}</small> : null}</td>
                            <td>{usd ? tx('US$ {v0}', { v0: money(calc.amount) }) : tx('S/ {v0}', { v0: money(calc.amount) })}{usd && rate > 0 ? <small className="pen-eq">{'S/'} {money(toPen(calc.amount, rate))}</small> : null}</td>
                            <td><button type="button" className="remove-row" disabled={lines.length <= 1} onClick={() => setLines((current) => current.length <= 1 ? current : current.filter((_, itemIndex) => itemIndex !== index))}>×</button></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                {fieldErrors.lines ? <p className="field-error">{fieldErrors.lines}</p> : null}
                <p className="hint" style={{ marginTop: 8 }}>{tx('Las bases, el IGV y el total se calculan automáticamente a partir de los ítems registrados.')}</p>
                {usd ? (
                  <div className="form-grid" style={{ marginTop: 14 }}>
                    <div className="field" data-field="exchangeRate">
                      <label>{tx('Tipo de cambio (USD a PEN) *')}</label>
                      <input className={fieldErrors.exchangeRate ? 'invalid' : ''} value={exchangeRate} onChange={(event) => { setExchangeRate(event.target.value); clearField('exchangeRate') }} placeholder={tx('Ej. 3.750')} />
                      {fieldErrors.exchangeRate ? <p className="field-error">{fieldErrors.exchangeRate}</p> : null}
                    </div>
                    <div className="field" data-field="exchangeRateDate">
                      <label>{tx('Fecha del tipo de cambio *')}</label>
                      <input className={fieldErrors.exchangeRateDate ? 'invalid' : ''} type="date" value={exchangeRateDate} onChange={(event) => { setExchangeRateDate(event.target.value); clearField('exchangeRateDate') }} />
                      {fieldErrors.exchangeRateDate ? <p className="field-error">{fieldErrors.exchangeRateDate}</p> : null}
                    </div>
                  </div>
                ) : null}
                <div className="totals" style={{ marginTop: 14 }}>
                  <div className="total-box">
                    <h4>{tx('Resumen económico')}</h4>
                    {usd ? (
                      <>
                        <div className="total-line head"><span>{tx('Concepto')}</span><strong>{tx('Importe USD')}</strong><strong>{tx('Equivalente PEN')}</strong></div>
                        <div className="total-line dual"><span>{tx('Subtotal')}</span><strong>{tx('US$')} {money(totals.gravadas + totals.exoneradas + totals.inafectas)}</strong><strong>{rate > 0 ? tx('S/ {v0}', { v0: money(toPen(totals.gravadas + totals.exoneradas + totals.inafectas, rate)) }) : '—'}</strong></div>
                        <div className="total-line dual"><span>IGV</span><strong>{tx('US$')} {money(totals.igv)}</strong><strong>{rate > 0 ? tx('S/ {v0}', { v0: money(toPen(totals.igv, rate)) }) : '—'}</strong></div>
                        <div className="total-line dual grand"><span>{tx('Total')}</span><strong>{tx('US$')} {money(totals.total)}</strong><strong>{rate > 0 ? tx('S/ {v0}', { v0: money(toPen(totals.total, rate)) }) : '—'}</strong></div>
                      </>
                    ) : (
                      <>
                        <div className="total-line"><span>{tx('Subtotal')}</span><strong>{'S/'} {money(totals.gravadas + totals.exoneradas + totals.inafectas)}</strong></div>
                        <div className="total-line"><span>IGV</span><strong>{'S/'} {money(totals.igv)}</strong></div>
                        <div className="total-line grand"><span>{tx('Total')}</span><span>{'S/'} {money(totals.total)}</span></div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="form-section">
              <div className="form-section-head"><span className="num">04</span><div><strong>{tx('Totales, pago y documentos')}</strong><small>{tx('Resumen económico y datos complementarios.')}</small></div></div>
              <div className="form-section-content">
                <div className="form-grid">
                  <div className="field" data-field="paymentForm">
                    <label>{tx('Forma de pago *')}</label>
                    <select value={paymentForm} onChange={(event) => setPaymentForm(event.target.value as 'CONTADO' | 'CREDITO')}><option value="CONTADO">{tx('Contado')}</option><option value="CREDITO">{tx('Crédito')}</option></select>
                  </div>
                  <div className="field"><label>{tx('Medio de pago')}</label><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="TRANSFER">{tx('Transferencia bancaria')}</option><option value="CASH">{tx('Efectivo')}</option><option value="DEPOSIT">{tx('Depósito')}</option><option value="CARD">{tx('Tarjeta')}</option><option value="OTHER">{tx('Otro')}</option></select></div>
                  <div className="field"><label>{tx('Condición / plazo de pago')}</label><input value={paymentTerm} onChange={(event) => setPaymentTerm(event.target.value)} placeholder={tx('Ej. 30 días')} /></div>
                  <div className="field"><label>{tx('Referencia de pago')}</label><input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} placeholder={tx('Operación o constancia')} /></div>
                  <div className="field full"><label>{tx('Observaciones del comprobante')}</label><textarea value={observations} onChange={(event) => setObservations(event.target.value)} placeholder={tx('Glosa u observaciones adicionales')} /></div>
                  {issued ? (
                    <div className="field full" data-field="attachment">
                      <label>{tx('Adjuntar factura o boleta')}</label>
                      <input ref={fileRef} type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => {
                        const file = event.target.files?.[0] ?? null
                        if (!file) { setAttachment(null); return }
                        const issue = attachmentIssue(file)
                        if (issue) {
                          setFieldErrors((current) => ({ ...current, attachment: issue }))
                          setAttachment(null)
                          event.target.value = ''
                          return
                        }
                        setAttachment(file)
                        clearField('attachment')
                      }} />
                      <p className="hint">{tx('Adjunta el documento final del comprobante en formato PDF o Word. Tamaño máximo: 10 MB.')}</p>
                      {attachment ? (
                        <div className="file-chip">
                          <span>{attachment.name} · {attachment.name.split('.').pop()?.toUpperCase()} · {formatBytes(attachment.size)}</span>
                          <button type="button" className="btn small" onClick={() => { setAttachment(null); if (fileRef.current) fileRef.current.value = '' }}>{tx('Quitar')}</button>
                        </div>
                      ) : null}
                      {fieldErrors.attachment ? <p className="field-error">{fieldErrors.attachment}</p> : null}
                    </div>
                  ) : (
                    <div className="field full"><label>{tx('Adjuntar comprobante recibido (PDF / XML)')}</label><input type="file" accept=".pdf,.xml,.jpg,.jpeg,.png" multiple disabled /><p className="hint">{tx('La carga de archivos se habilitará con el almacenamiento seguro del backend. Formatos: PDF, XML, JPG y PNG.')}</p></div>
                  )}
                </div>
                <div className="totals">
                  <div className="total-box">
                    <h4>{tx('Resumen tributario')}</h4>
                    {usd ? (
                      <>
                        <div className="total-line head"><span>{tx('Concepto')}</span><strong>USD</strong><strong>PEN</strong></div>
                        <div className="total-line dual"><span>{tx('Op. gravadas')}</span><strong>{tx('US$')} {money(totals.gravadas)}</strong><strong>{rate > 0 ? tx('S/ {v0}', { v0: money(toPen(totals.gravadas, rate)) }) : '—'}</strong></div>
                        <div className="total-line dual"><span>{tx('Op. exoneradas')}</span><strong>{tx('US$')} {money(totals.exoneradas)}</strong><strong>{rate > 0 ? tx('S/ {v0}', { v0: money(toPen(totals.exoneradas, rate)) }) : '—'}</strong></div>
                        <div className="total-line dual"><span>{tx('Op. inafectas')}</span><strong>{tx('US$')} {money(totals.inafectas)}</strong><strong>{rate > 0 ? tx('S/ {v0}', { v0: money(toPen(totals.inafectas, rate)) }) : '—'}</strong></div>
                        <div className="total-line dual"><span>IGV</span><strong>{tx('US$')} {money(totals.igv)}</strong><strong>{rate > 0 ? tx('S/ {v0}', { v0: money(toPen(totals.igv, rate)) }) : '—'}</strong></div>
                        <div className="total-line dual"><span>{tx('Descuentos / otros cargos')}</span><strong>{tx('US$ 0.00')}</strong><strong>{rate > 0 ? tx('S/ 0.00') : '—'}</strong></div>
                        <div className="total-line dual grand"><span>{tx('Total del comprobante')}</span><strong>{tx('US$')} {money(totals.total)}</strong><strong>{rate > 0 ? tx('S/ {v0}', { v0: money(toPen(totals.total, rate)) }) : '—'}</strong></div>
                        <p className="hint">{tx('Tipo de cambio aplicado:')} {exchangeRate || '—'}{exchangeRateDate ? ` · ${exchangeRateDate}` : ''}</p>
                      </>
                    ) : (
                      <>
                        <div className="total-line"><span>{tx('Op. gravadas')}</span><strong>{currency === 'USD' ? tx('US$') : 'S/'} {money(totals.gravadas)}</strong></div>
                        <div className="total-line"><span>{tx('Op. exoneradas')}</span><strong>{currency === 'USD' ? tx('US$') : 'S/'} {money(totals.exoneradas)}</strong></div>
                        <div className="total-line"><span>{tx('Op. inafectas')}</span><strong>{currency === 'USD' ? tx('US$') : 'S/'} {money(totals.inafectas)}</strong></div>
                        <div className="total-line"><span>IGV</span><strong>{currency === 'USD' ? tx('US$') : 'S/'} {money(totals.igv)}</strong></div>
                        <div className="total-line"><span>{tx('Descuentos / otros cargos')}</span><strong>{currency === 'USD' ? tx('US$') : 'S/'} 0.00</strong></div>
                        <div className="total-line grand"><span>{tx('Total del comprobante')}</span><span>{currency === 'USD' ? tx('US$') : 'S/'} {money(totals.total)}</span></div>
                      </>
                    )}
                  </div>
                  <div className="total-box">
                    <h4>{tx('Estado y validación')}</h4>
                    {issued ? (
                      <>
                        <div className="field" data-field="internalStatus">
                          <label>{tx('Estado interno del registro')}</label>
                          <select value={internalStatus} onChange={(event) => setInternalStatus(event.target.value)}>
                            {ISSUED_STATUSES.map((item) => <option key={item.value} value={item.value}>{tx(item.label)}</option>)}
                          </select>
                        </div>
                        {internalStatus === 'OBSERVED' ? (
                          <div className="field" data-field="statusReason" style={{ marginTop: 10 }}>
                            <label>{tx('Motivo de la observación *')}</label>
                            <input className={fieldErrors.statusReason ? 'invalid' : ''} value={statusReason} onChange={(event) => { setStatusReason(event.target.value); clearField('statusReason') }} />
                            {fieldErrors.statusReason ? <p className="field-error">{fieldErrors.statusReason}</p> : null}
                          </div>
                        ) : null}
                        <p className="hint" style={{ marginTop: 10 }}>{tx('La plataforma registra y almacena internamente el comprobante y el archivo final adjunto.')}</p>
                      </>
                    ) : (
                      <>
                        <div className="field"><label>{tx('Estado interno del registro')}</label><input value="Pendiente de revisión" readOnly /></div>
                        <div className="status-note" style={{ marginTop: 12 }}>
                          <span className="status-dot" />
                          <span>{tx('El sistema almacena el comprobante recibido para control interno.')}</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {error ? <p className="alert" role="alert" style={{ marginTop: 12 }}>{error}</p> : null}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={() => void
  requestClose()} disabled={saving}>{tx('Cancelar')}</button>
          <span className="wizard-spacer" />
          <button type="button" className="btn" disabled={step === 0 || saving} onClick={() => setStep((value) => Math.max(0, value - 1))}>{tx('← Anterior')}</button>
          {step < 3 ? <button type="button" className="btn primary" disabled={saving} onClick={goNext}>{tx('Siguiente →')}</button> : null}
          {step === 3 ? <button type="button" className="btn" disabled={saving} onClick={() => void
  submit(true)}>{tx('Guardar borrador')}</button> : null}
          {step === 3 ? (
            <button type="button" className="btn primary" disabled={saving} onClick={() => void
  submit(false)}>
              {saving ? tx('Guardando…') : issued ? tx('Guardar comprobante') : tx('Guardar comprobante recibido')}
            </button>
          ) : null}
        </div>
      </div>
      {dialog}
    </div>
  )
}
