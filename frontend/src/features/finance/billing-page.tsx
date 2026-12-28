import { useEffect, useMemo, useRef, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './billing-page.css'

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
  customer?: { displayName: string; documentType?: string; documentNumber?: string }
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
  supplier?: { legalName: string; taxId: string | null }
  currency: string
  subtotal?: string
  taxAmount?: string
  total: string
  status: string
  observations?: string | null
  lines?: LineView[]
}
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
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}
function attachmentIssue(file: File): string | null {
  const name = file.name.toLowerCase()
  const ext = name.endsWith('.pdf') ? 'pdf' : name.endsWith('.docx') ? 'docx' : name.endsWith('.doc') ? 'doc' : ''
  if (!ext) return 'Solo se admiten archivos PDF, DOC o DOCX.'
  if (file.size > ATTACHMENT_LIMIT) return 'El archivo supera el límite de 10 MB.'
  const mime = file.type.toLowerCase()
  if (mime && !['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/octet-stream'].includes(mime)) {
    return 'El tipo de archivo no coincide con PDF o Word.'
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
    if (status === 'DRAFT') return 'Borrador'
    if (status === 'PENDING_COMPLETE') return 'Pendiente de completar'
    if (status === 'PENDING_ATTACHMENT') return 'Pendiente de adjuntar factura'
    if (status === 'COMPLETE' || status === 'REGISTERED' || status === 'ISSUED') return 'Completo'
    if (status === 'OBSERVED') return 'Observado'
    if (status === 'ANNULLED' || status === 'ANULLED' || status === 'VOID') return 'Anulado'
  } else {
    if (status === 'DRAFT') return 'Borrador'
    if (status === 'REGISTERED') return 'Registrada'
    if (status === 'OBSERVED') return 'Observada'
    if (status === 'PAID') return 'Pagada'
  }
  return status
}
function partyLabel(row: IssuedRow | ReceivedRow) {
  if (row.partyName) return row.partyName
  if ('customer' in row && row.customer?.displayName) return row.customer.displayName
  if ('supplier' in row && row.supplier?.legalName) return row.supplier.legalName
  return '—'
}
function partyDocument(row: IssuedRow | ReceivedRow) {
  if (row.partyDocumentNumber) return row.partyDocumentNumber
  if ('customer' in row && row.customer?.documentNumber) return row.customer.documentNumber
  if ('supplier' in row && row.supplier?.taxId) return row.supplier.taxId
  return '—'
}
function statusClass(status: string) {
  if (status === 'DRAFT') return 'amber'
  if (status === 'COMPLETE' || status === 'REGISTERED' || status === 'ISSUED' || status === 'PAID') return ''
  if (status === 'PENDING_COMPLETE' || status === 'PENDING_ATTACHMENT') return 'amber'
  if (status === 'OBSERVED' || status === 'ANNULLED' || status === 'ANULLED' || status === 'VOID') return 'red'
  return 'gray'
}

export function BillingPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('billing.manage') ?? false
  const companies = session?.companies ?? []
  const [view, setView] = useState<View>('home')
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [formFlow, setFormFlow] = useState<Flow>('emision')
  const [detail, setDetail] = useState<IssuedRow | ReceivedRow | null>(null)

  function openForm(flow: Flow) {
    setFormFlow(flow)
    setFormOpen(true)
  }

  return (
    <Workspace title="Facturación">
      <div className="hisp-bill">
        {error ? <p className="alert" role="alert">{error}</p> : null}
        {notice ? <p className="ok">{notice}</p> : null}

        {view === 'home' ? (
          <section>
            <div className="heading">
              <div>
                <div className="eyebrow">Gestión administrativa y financiera</div>
                <h1>Facturación</h1>
                <p>Selecciona el tipo de comprobante que deseas administrar.</p>
              </div>
            </div>
            <div className="choice-wrap">
              <button type="button" className="choice emission" onClick={() => setView('emision')}>
                <div className="choice-top"><div className="choice-icon">↗</div><div className="choice-label">Comprobantes de salida</div></div>
                <div className="choice-copy">
                  <h2>Emisión</h2>
                  <p>Gestiona las boletas emitidas por COTAS a sus clientes. Registra nuevos comprobantes, consulta el historial y revisa sus importes y estados.</p>
                  <div className="choice-features"><span>Registrar boleta</span><span>Ver comprobantes</span><span>Consultar estados</span></div>
                </div>
                <div className="choice-bottom"><span>Administración de boletas emitidas</span><span className="choice-arrow">→</span></div>
              </button>
              <button type="button" className="choice receive" onClick={() => setView('recibir')}>
                <div className="choice-top"><div className="choice-icon">↙</div><div className="choice-label">Comprobantes de entrada</div></div>
                <div className="choice-copy">
                  <h2>Recibir</h2>
                  <p>Administra las boletas recibidas de proveedores. Registra comprobantes, consulta los documentos ingresados y controla su información.</p>
                  <div className="choice-features"><span>Registrar boleta recibida</span><span>Ver comprobantes</span><span>Consultar estados</span></div>
                </div>
                <div className="choice-bottom"><span>Administración de boletas recibidas</span><span className="choice-arrow">→</span></div>
              </button>
            </div>
            <div className="footer-note">Selecciona un bloque para ingresar a su apartado. Emisión y recepción mantienen registros y formularios independientes.</div>
          </section>
        ) : null}

        {view === 'emision' ? (
          <HistorySection
            flow="emision"
            canManage={canManage}
            companies={companies}
            onBack={() => setView('home')}
            onCreate={() => openForm('emision')}
            onNotice={setNotice}
            onError={setError}
            onDetail={setDetail}
          />
        ) : null}

        {view === 'recibir' ? (
          <HistorySection
            flow="recibir"
            canManage={canManage}
            companies={companies}
            onBack={() => setView('home')}
            onCreate={() => openForm('recibir')}
            onNotice={setNotice}
            onError={setError}
            onDetail={setDetail}
          />
        ) : null}

        {formOpen ? (
          <BoletaFormModal
            flow={formFlow}
            companies={companies}
            onClose={() => setFormOpen(false)}
            onSaved={(message) => {
              setFormOpen(false)
              setNotice(message)
              window.setTimeout(() => setNotice(null), 2800)
            }}
          />
        ) : null}

        {detail ? (
          <>
            <button type="button" className="drawer-back" aria-label="Cerrar detalle" onClick={() => setDetail(null)} />
            <aside className="drawer" role="dialog" aria-modal="true">
              <div className="drawer-head">
                <div>
                  <div className="eyebrow">Detalle del comprobante</div>
                  <h2>{detail.fullNumber}</h2>
                </div>
                <button type="button" className="close" onClick={() => setDetail(null)}>×</button>
              </div>
              <div className="drawer-body">
                <div className="detail-grid">
                  <div className="detail-card"><small>ESTADO</small><b>{statusLabel(detail.status, 'receivedOn' in detail ? 'recibir' : 'emision')}</b></div>
                  <div className="detail-card"><small>TOTAL</small><b>{detail.currency} {detail.total}</b></div>
                  <div className="detail-card"><small>CONTRAPARTE</small><b>{partyLabel(detail)}</b></div>
                  <div className="detail-card"><small>DOCUMENTO</small><b>{partyDocument(detail)}</b></div>
                  <div className="detail-card"><small>SUBTOTAL</small><b>{detail.currency} {detail.subtotal ?? '—'}</b></div>
                  <div className="detail-card"><small>IGV</small><b>{detail.currency} {detail.taxAmount ?? '—'}</b></div>
                </div>
                {detail.lines && detail.lines.length > 0 ? (
                  <div className="items-scroll" style={{ marginTop: 14 }}>
                    <table className="items-table">
                      <thead><tr><th>Descripción</th><th>Cant.</th><th>P. unit.</th><th>IGV</th><th>Importe</th></tr></thead>
                      <tbody>
                        {detail.lines.map((line, index) => (
                          <tr key={`${detail.id}-line-${index}`}>
                            <td>{line.description || '—'}</td>
                            <td>{line.quantity || '—'}</td>
                            <td>{line.unitPrice || '—'}</td>
                            <td>{line.taxAmount || '—'}</td>
                            <td>{line.amount || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                {detail.observations ? <p className="hint" style={{ marginTop: 12 }}>{detail.observations}</p> : null}
                {'exchangeRate' in detail && detail.currency === 'USD' && detail.exchangeRate ? (
                  <p className="hint" style={{ marginTop: 12 }}>Tipo de cambio aplicado: {detail.exchangeRate}{detail.exchangeRateDate ? ` · ${detail.exchangeRateDate}` : ''}{detail.totalPen ? ` · Equivalente S/ ${detail.totalPen}` : ''}</p>
                ) : null}
                {'attachments' in detail && detail.attachments?.[0] ? (
                  <div className="status-note" style={{ marginTop: 12 }}>
                    <span className="status-dot" />
                    <span>
                      Documento final: {detail.attachments[0].originalName} · {detail.attachments[0].extension.toUpperCase()} · {formatBytes(detail.attachments[0].sizeBytes)}
                      {' '}
                      <button type="button" className="btn small" onClick={() => {
                        const file = detail.attachments?.[0]
                        if (!file) return
                        void apiClient.getBlob(`/api/v1/billing/issued/${detail.id}/attachments/${file.id}`).then((blob) => {
                          const url = URL.createObjectURL(blob)
                          const link = document.createElement('a')
                          link.href = url
                          link.download = file.originalName
                          link.click()
                          URL.revokeObjectURL(url)
                        })
                      }}>Descargar</button>
                    </span>
                  </div>
                ) : null}
              </div>
              <div className="drawer-foot"><button type="button" className="btn" onClick={() => setDetail(null)}>Cerrar</button></div>
            </aside>
          </>
        ) : null}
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
  onNotice,
  onError,
  onDetail,
}: {
  flow: Flow
  canManage: boolean
  companies: CompanyOpt[]
  onBack: () => void
  onCreate: () => void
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
    void apiClient.getJson(path).then((body) => {
      if (!active || !isRecord(body) || !Array.isArray(body.items)) return
      setItems(body.items as Array<IssuedRow | ReceivedRow>)
      setTotal(typeof body.total === 'number' ? body.total : 0)
      onError(null)
    }).catch((caught: unknown) => {
      if (active) {
        setItems([])
        setTotal(0)
        onError(messageOf(caught, 'No se pudo cargar el historial.'))
      }
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [search, status, period, companyId, page, issued, reloadKey, onError])

  useEffect(() => {
    const onSaved = () => setReloadKey((value) => value + 1)
    window.addEventListener('hisp-billing-saved', onSaved)
    return () => window.removeEventListener('hisp-billing-saved', onSaved)
  }, [])

  const pages = Math.max(1, Math.ceil(total / 10))

  return (
    <section>
      <button type="button" className="back" onClick={onBack}>← Volver a Facturación</button>
      <div className="heading">
        <div>
          <div className="eyebrow">{issued ? 'Facturación · Comprobantes de salida' : 'Facturación · Comprobantes de entrada'}</div>
          <h1>{issued ? 'Emisión y registro interno' : 'Boletas recibidas'}</h1>
          <p>{issued ? 'Registra, consulta y administra internamente las facturas y boletas de los clientes.' : 'Registra y consulta las boletas recibidas de proveedores y otras entidades.'}</p>
        </div>
        {canManage ? (
          <button type="button" className="btn primary" onClick={onCreate}>
            {issued ? '＋ Registrar comprobante' : '＋ Registrar boleta recibida'}
          </button>
        ) : null}
      </div>
      <div className="section">
        <div className="section-head">
          <div>
            <h3>{issued ? 'Boletas emitidas' : 'Registro de boletas recibidas'}</h3>
            <p>{issued ? 'Historial completo de comprobantes emitidos por la empresa.' : 'Historial de comprobantes ingresados a la empresa.'}</p>
          </div>
          <span className="tag">{total} registro{total === 1 ? '' : 's'}</span>
        </div>
        <div className="toolbar">
          <input className="search" value={q} onChange={(event) => setQ(event.target.value)} placeholder={issued ? 'Buscar por número, cliente o documento...' : 'Buscar por número, proveedor o RUC...'} />
          {companies.length > 1 ? (
            <select className="select" value={companyId} onChange={(event) => { setCompanyId(event.target.value); setPage(1) }}>
              {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
            </select>
          ) : null}
          <select className="select" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
            <option value="">Todos los estados</option>
            {issued ? (
              <>
                {ISSUED_STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </>
            ) : (
              <>
                <option value="DRAFT">Borrador</option>
                <option value="REGISTERED">Registrada</option>
                <option value="OBSERVED">Observada</option>
                <option value="PAID">Pagada</option>
              </>
            )}
          </select>
          <select className="select" value={period} onChange={(event) => { setPeriod(event.target.value); setPage(1) }}>
            <option value="">Todos los periodos</option>
            <option value="THIS_MONTH">Este mes</option>
            <option value="PREVIOUS_MONTH">Mes anterior</option>
          </select>
          <button type="button" className="btn" onClick={() => { setQ(''); setSearch(''); setStatus(''); setPeriod(''); setPage(1); onNotice(null) }}>Limpiar filtros</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{issued ? 'Código interno' : 'N.º de boleta'}</th>
                <th>{issued ? 'Fecha de emisión' : 'Fecha de recepción'}</th>
                <th>{issued ? 'Cliente' : 'Proveedor'}</th>
                <th>{issued ? 'Documento' : 'RUC'}</th>
                <th>{issued ? 'Empresa' : 'Concepto'}</th>
                <th>Total</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? <tr><td colSpan={8}><div className="empty">Cargando historial…</div></td></tr> : null}
              {!loading && items.length === 0 && (search || status || period) ? (
                <tr>
                  <td colSpan={8}>
                    <div className="empty">
                      <div className="empty-icon">⌕</div>
                      <strong>Sin resultados</strong>
                      No hay comprobantes que coincidan con la búsqueda o los filtros aplicados.
                    </div>
                  </td>
                </tr>
              ) : null}
              {!loading && items.length === 0 && !search && !status && !period ? (
                <tr>
                  <td colSpan={8}>
                    <div className="empty">
                      <div className="empty-icon">▤</div>
                      <strong>{issued ? 'Aún no hay boletas emitidas' : 'Aún no hay boletas recibidas'}</strong>
                      {issued ? 'Registra la primera boleta para comenzar a construir el historial.' : 'Registra una boleta de proveedor para iniciar el control de comprobantes recibidos.'}
                      <div style={{ marginTop: 12 }}>
                        <button type="button" className="btn small" onClick={() => setReloadKey((value) => value + 1)}>Reintentar carga</button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : null}
              {!loading ? items.map((row) => (
                <tr key={row.id}>
                  <td>{row.fullNumber}</td>
                  <td>{issued ? ('issuedOn' in row ? row.issuedOn : '—') : ('receivedOn' in row ? row.receivedOn : '—') || '—'}</td>
                  <td>{row.partyName || (issued ? ('customer' in row ? row.customer?.displayName : null) : ('supplier' in row ? row.supplier?.legalName : null)) || '—'}</td>
                  <td>{row.partyDocumentNumber || (issued ? ('customer' in row ? row.customer?.documentNumber : null) : ('supplier' in row ? row.supplier?.taxId : null)) || '—'}</td>
                  <td>{issued ? (('companyName' in row ? row.companyName : null) || '—') : (('conceptSummary' in row ? row.conceptSummary : null) || '—')}</td>
                  <td>{row.currency} {row.total}</td>
                  <td><span className={`tag ${statusClass(row.status)}`}>{statusLabel(row.status, flow)}</span></td>
                  <td><button type="button" className="btn small" onClick={() => onDetail(row)}>Ver detalle</button></td>
                </tr>
              )) : null}
            </tbody>
          </table>
        </div>
        <div className="pager">
          <span>{total} registro{total === 1 ? '' : 's'}</span>
          <div className="pager-actions">
            <button type="button" className="btn small" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Anterior</button>
            <button type="button" className="btn small" disabled>{page} / {pages}</button>
            <button type="button" className="btn small" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Siguiente</button>
          </div>
        </div>
      </div>
    </section>
  )
}

function BoletaFormModal({
  flow,
  companies,
  onClose,
  onSaved,
}: {
  flow: Flow
  companies: CompanyOpt[]
  onClose: () => void
  onSaved: (message: string) => void
}) {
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
    if (partyId || partyQuery.trim().length < 2 || !companyId) {
      setPartyHits([])
      return
    }
    let active = true
    const timer = window.setTimeout(() => {
      const path = issued
        ? `/api/v1/customers?q=${encodeURIComponent(partyQuery.trim())}&companyId=${companyId}&page=1&pageSize=8`
        : `/api/v1/suppliers?q=${encodeURIComponent(partyQuery.trim())}&companyId=${companyId}&page=1&pageSize=8`
      void apiClient.getJson(path).then((body) => {
        if (!active) return
        const rows = Array.isArray(body) ? body : isRecord(body) && Array.isArray(body.items) ? body.items : []
        setPartyHits(rows.flatMap((item) => {
          if (!isRecord(item) || typeof item.id !== 'string') return []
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
      if (!partyId) errors.partyId = issued ? 'Selecciona un cliente.' : 'Selecciona un proveedor.'
      if (!documentNumber.trim()) errors.documentNumber = issued ? 'Ingresa el número de documento.' : 'Ingresa el RUC del proveedor.'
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

  function requestClose() {
    if (dirty && !window.confirm('Hay cambios sin guardar. ¿Desea cerrar el formulario?')) return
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
    if (asDraft && issued && (!companyId || !partyId || lines.every((line) => !line.description.trim()))) {
      setError('Para guardar un borrador indica empresa, cliente y al menos un ítem.')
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
        const saved = await apiClient.postJson('/api/v1/billing/issued', {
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
        })
        const savedId = isRecord(saved) && typeof saved.id === 'string' ? saved.id : null
        if (attachment && savedId) {
          const form = new FormData()
          form.append('file', attachment)
          await apiClient.postForm(`/api/v1/billing/issued/${savedId}/attachments`, form)
        }
        onSaved(asDraft ? 'Borrador del comprobante guardado internamente.' : 'Comprobante registrado internamente.')
      } else {
        await apiClient.postJson('/api/v1/billing/received', {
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
        })
        onSaved(asDraft ? 'Borrador del comprobante recibido guardado.' : 'Comprobante recibido guardado.')
      }
      window.dispatchEvent(new Event('hisp-billing-saved'))
    } catch (caught: unknown) {
      setError(messageOf(caught, 'No se pudo guardar el comprobante.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !saving) requestClose() }}>
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <div className="type-label">{issued ? 'Emisión' : 'Recepción'}</div>
            <h2>{issued ? 'Registrar comprobante' : 'Registrar boleta recibida'}</h2>
          </div>
          <button type="button" className="close" onClick={requestClose} disabled={saving}>×</button>
        </div>
        <div className="modal-body" ref={bodyRef}>
          <div className="billing-stepper" aria-label="Etapas del comprobante">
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
                  <span className="step-caption"><small>PASO {String(index + 1).padStart(2, '0')}</small><strong>{index === 1 ? (issued ? 'Cliente' : 'Proveedor') : label}</strong></span>
                </button>
              </div>
            ))}
          </div>

          {step === 0 ? (
            <div className="form-section">
              <div className="form-section-head"><span className="num">01</span><div><strong>Datos del comprobante</strong><small>Identificación tributaria y datos de {issued ? 'emisión' : 'recepción'}.</small></div></div>
              <div className="form-section-content">
                <div className="form-grid">
                  <div className="field" data-field="companyId">
                    <label>Empresa responsable *</label>
                    <select className={fieldErrors.companyId ? 'invalid' : ''} value={companyId} onChange={(event) => { setCompanyId(event.target.value); clearField('companyId') }}>
                      {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
                    </select>
                    {fieldErrors.companyId ? <p className="field-error">{fieldErrors.companyId}</p> : null}
                  </div>
                  <div className="field" data-field="voucherType">
                    <label>Tipo de comprobante *</label>
                    {issued ? (
                      <select value={voucherType} onChange={(event) => {
                        const next = event.target.value as 'SALES_RECEIPT' | 'COMMERCIAL_INVOICE'
                        setVoucherType(next)
                        setSeries((current) => current === 'B001' || current === 'F001' ? (next === 'COMMERCIAL_INVOICE' ? 'F001' : 'B001') : current)
                      }}>
                        <option value="SALES_RECEIPT">Boleta de venta</option>
                        <option value="COMMERCIAL_INVOICE">Factura</option>
                      </select>
                    ) : (
                      <select value="SALES_RECEIPT" disabled><option value="SALES_RECEIPT">Boleta de venta</option></select>
                    )}
                  </div>
                  <div className="field" data-field="series">
                    <label>Serie *</label>
                    <input className={fieldErrors.series ? 'invalid' : ''} value={series} onChange={(event) => { setSeries(event.target.value); clearField('series') }} placeholder={issued && voucherType === 'COMMERCIAL_INVOICE' ? 'Ej. F001' : 'Ej. B001'} />
                    {fieldErrors.series ? <p className="field-error">{fieldErrors.series}</p> : null}
                  </div>
                  {!issued ? (
                    <div className="field" data-field="number">
                      <label>Correlativo *</label>
                      <input className={fieldErrors.number ? 'invalid' : ''} value={number} onChange={(event) => { setNumber(event.target.value); clearField('number') }} placeholder="Número del proveedor" />
                      {fieldErrors.number ? <p className="field-error">{fieldErrors.number}</p> : null}
                    </div>
                  ) : null}
                  <div className="field" data-field={issued ? 'issuedOn' : 'receivedOn'}>
                    <label>{issued ? 'Fecha de emisión *' : 'Fecha de recepción *'}</label>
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
                  <div className="field"><label>Fecha de vencimiento</label><input type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} /></div>
                  <div className="field" data-field="currency">
                    <label>Moneda *</label>
                    <select value={currency} onChange={(event) => setCurrency(event.target.value)}><option value="PEN">PEN · Sol peruano</option><option value="USD">USD · Dólar estadounidense</option></select>
                  </div>
                  <div className="field"><label>Tipo de operación *</label><select value={operationType} onChange={(event) => setOperationType(event.target.value)}><option value="VENTA_INTERNA">Venta interna</option><option value="EXPORTACION">Exportación</option><option value="GRATUITA">Operación gratuita</option></select></div>
                </div>
                {!issued ? <div className="info-strip">Registra los datos tal como aparecen en el comprobante recibido.</div> : null}
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="form-section">
              <div className="form-section-head"><span className="num">02</span><div><strong>{issued ? 'Datos del cliente' : 'Datos del proveedor'}</strong><small>Identificación y datos necesarios para el comprobante.</small></div></div>
              <div className="form-section-content">
                <div className="form-grid">
                  <div className="field" data-field="partyId">
                    <label>{issued ? 'Buscar cliente *' : 'Buscar proveedor *'}</label>
                    <div className="lookup">
                      <input className={fieldErrors.partyId ? 'invalid' : ''} value={partyQuery} onChange={(event) => { setPartyQuery(event.target.value); setPartyId(''); clearField('partyId') }} placeholder={issued ? 'Buscar por nombre, DNI o código' : 'Buscar proveedor por razón social o RUC'} />
                    </div>
                    <p className="hint">Selecciona un registro existente para completar sus datos.</p>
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
                            <span>Seleccionar</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {fieldErrors.partyId ? <p className="field-error">{fieldErrors.partyId}</p> : null}
                  </div>
                  <div className="field"><label>Tipo de documento *</label><select value={documentType} onChange={(event) => setDocumentType(event.target.value)}><option>DNI</option><option>RUC</option><option>CE</option><option>Pasaporte</option></select></div>
                  <div className="field" data-field="documentNumber">
                    <label>{issued ? 'Número de documento *' : 'RUC del proveedor *'}</label>
                    <input className={fieldErrors.documentNumber ? 'invalid' : ''} value={documentNumber} onChange={(event) => { setDocumentNumber(event.target.value); clearField('documentNumber') }} />
                    {fieldErrors.documentNumber ? <p className="field-error">{fieldErrors.documentNumber}</p> : null}
                  </div>
                  <div className="field" data-field="partyName">
                    <label>Nombre / razón social *</label>
                    <input className={fieldErrors.partyName ? 'invalid' : ''} value={partyName} onChange={(event) => { setPartyName(event.target.value); clearField('partyName') }} />
                    {fieldErrors.partyName ? <p className="field-error">{fieldErrors.partyName}</p> : null}
                  </div>
                  <div className="field"><label>Correo electrónico</label><input type="email" value={partyEmail} onChange={(event) => setPartyEmail(event.target.value)} /></div>
                  <div className="field"><label>Teléfono</label><input value={partyPhone} onChange={(event) => setPartyPhone(event.target.value)} /></div>
                  <div className="field full"><label>Dirección fiscal / domicilio</label><input value={partyAddress} onChange={(event) => setPartyAddress(event.target.value)} /></div>
                </div>
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="form-section">
              <div className="form-section-head"><span className="num">03</span><div><strong>Detalle de bienes o servicios</strong><small>Agrega los conceptos, cantidades, precios unitarios e impuestos del comprobante.</small></div></div>
              <div className="form-section-content">
                <div className="items-toolbar"><strong>Ítems del comprobante</strong><button type="button" className="btn" onClick={() => setLines((current) => [...current, emptyLine()])}>＋ Agregar ítem</button></div>
                <div className="items-scroll" data-field="lines">
                  <table className="items-table">
                    <thead><tr><th>Descripción *</th><th>Unidad</th><th>Cantidad *</th><th>Valor unitario *</th><th>Tipo IGV</th><th>IGV</th><th>Importe</th><th /></tr></thead>
                    <tbody>
                      {lines.map((line, index) => {
                        const calc = lineCalc(line)
                        return (
                          <tr key={line.id}>
                            <td data-field={`line-${index}-description`}><input className={fieldErrors[`line-${index}-description`] ? 'invalid' : ''} value={line.description} onChange={(event) => setLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, description: event.target.value } : item))} placeholder="Servicio / producto" /></td>
                            <td data-field={`line-${index}-unitCode`}><input className={`unit-input${fieldErrors[`line-${index}-unitCode`] ? ' invalid' : ''}`} value={line.unitCode} onChange={(event) => setLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, unitCode: event.target.value } : item))} placeholder="Unidad" maxLength={40} /></td>
                            <td data-field={`line-${index}-quantity`}><input className={fieldErrors[`line-${index}-quantity`] ? 'invalid' : ''} type="number" min="0" step="0.01" value={line.quantity} onChange={(event) => setLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: event.target.value } : item))} /></td>
                            <td data-field={`line-${index}-unitPrice`}><input className={fieldErrors[`line-${index}-unitPrice`] ? 'invalid' : ''} type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => setLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, unitPrice: event.target.value } : item))} placeholder="0.00" /></td>
                            <td><select value={line.taxAffectation} onChange={(event) => setLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, taxAffectation: event.target.value as TaxKind } : item))}><option value="GRAVADO">Gravado 18%</option><option value="EXONERADO">Exonerado</option><option value="INAFECTO">Inafecto</option></select></td>
                            <td>{usd ? `US$ ${money(calc.tax)}` : `S/ ${money(calc.tax)}`}{usd && rate > 0 ? <small className="pen-eq">S/ {money(toPen(calc.tax, rate))}</small> : null}</td>
                            <td>{usd ? `US$ ${money(calc.amount)}` : `S/ ${money(calc.amount)}`}{usd && rate > 0 ? <small className="pen-eq">S/ {money(toPen(calc.amount, rate))}</small> : null}</td>
                            <td><button type="button" className="remove-row" disabled={lines.length <= 1} onClick={() => setLines((current) => current.length <= 1 ? current : current.filter((_, itemIndex) => itemIndex !== index))}>×</button></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                {fieldErrors.lines ? <p className="field-error">{fieldErrors.lines}</p> : null}
                <p className="hint" style={{ marginTop: 8 }}>Las bases, el IGV y el total se calculan automáticamente a partir de los ítems registrados.</p>
                {usd ? (
                  <div className="form-grid" style={{ marginTop: 14 }}>
                    <div className="field" data-field="exchangeRate">
                      <label>Tipo de cambio (USD a PEN) *</label>
                      <input className={fieldErrors.exchangeRate ? 'invalid' : ''} value={exchangeRate} onChange={(event) => { setExchangeRate(event.target.value); clearField('exchangeRate') }} placeholder="Ej. 3.750" />
                      {fieldErrors.exchangeRate ? <p className="field-error">{fieldErrors.exchangeRate}</p> : null}
                    </div>
                    <div className="field" data-field="exchangeRateDate">
                      <label>Fecha del tipo de cambio *</label>
                      <input className={fieldErrors.exchangeRateDate ? 'invalid' : ''} type="date" value={exchangeRateDate} onChange={(event) => { setExchangeRateDate(event.target.value); clearField('exchangeRateDate') }} />
                      {fieldErrors.exchangeRateDate ? <p className="field-error">{fieldErrors.exchangeRateDate}</p> : null}
                    </div>
                  </div>
                ) : null}
                <div className="totals" style={{ marginTop: 14 }}>
                  <div className="total-box">
                    <h4>Resumen económico</h4>
                    {usd ? (
                      <>
                        <div className="total-line head"><span>Concepto</span><strong>Importe USD</strong><strong>Equivalente PEN</strong></div>
                        <div className="total-line dual"><span>Subtotal</span><strong>US$ {money(totals.gravadas + totals.exoneradas + totals.inafectas)}</strong><strong>{rate > 0 ? `S/ ${money(toPen(totals.gravadas + totals.exoneradas + totals.inafectas, rate))}` : '—'}</strong></div>
                        <div className="total-line dual"><span>IGV</span><strong>US$ {money(totals.igv)}</strong><strong>{rate > 0 ? `S/ ${money(toPen(totals.igv, rate))}` : '—'}</strong></div>
                        <div className="total-line dual grand"><span>Total</span><strong>US$ {money(totals.total)}</strong><strong>{rate > 0 ? `S/ ${money(toPen(totals.total, rate))}` : '—'}</strong></div>
                      </>
                    ) : (
                      <>
                        <div className="total-line"><span>Subtotal</span><strong>S/ {money(totals.gravadas + totals.exoneradas + totals.inafectas)}</strong></div>
                        <div className="total-line"><span>IGV</span><strong>S/ {money(totals.igv)}</strong></div>
                        <div className="total-line grand"><span>Total</span><span>S/ {money(totals.total)}</span></div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="form-section">
              <div className="form-section-head"><span className="num">04</span><div><strong>Totales, pago y documentos</strong><small>Resumen económico y datos complementarios.</small></div></div>
              <div className="form-section-content">
                <div className="form-grid">
                  <div className="field" data-field="paymentForm">
                    <label>Forma de pago *</label>
                    <select value={paymentForm} onChange={(event) => setPaymentForm(event.target.value as 'CONTADO' | 'CREDITO')}><option value="CONTADO">Contado</option><option value="CREDITO">Crédito</option></select>
                  </div>
                  <div className="field"><label>Medio de pago</label><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="TRANSFER">Transferencia bancaria</option><option value="CASH">Efectivo</option><option value="DEPOSIT">Depósito</option><option value="CARD">Tarjeta</option><option value="OTHER">Otro</option></select></div>
                  <div className="field"><label>Condición / plazo de pago</label><input value={paymentTerm} onChange={(event) => setPaymentTerm(event.target.value)} placeholder="Ej. 30 días" /></div>
                  <div className="field"><label>Referencia de pago</label><input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} placeholder="Operación o constancia" /></div>
                  <div className="field full"><label>Observaciones del comprobante</label><textarea value={observations} onChange={(event) => setObservations(event.target.value)} placeholder="Glosa u observaciones adicionales" /></div>
                  {issued ? (
                    <div className="field full" data-field="attachment">
                      <label>Adjuntar factura o boleta</label>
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
                      <p className="hint">Adjunta el documento final del comprobante en formato PDF o Word. Tamaño máximo: 10 MB.</p>
                      {attachment ? (
                        <div className="file-chip">
                          <span>{attachment.name} · {attachment.name.split('.').pop()?.toUpperCase()} · {formatBytes(attachment.size)}</span>
                          <button type="button" className="btn small" onClick={() => { setAttachment(null); if (fileRef.current) fileRef.current.value = '' }}>Quitar</button>
                        </div>
                      ) : null}
                      {fieldErrors.attachment ? <p className="field-error">{fieldErrors.attachment}</p> : null}
                    </div>
                  ) : (
                    <div className="field full"><label>Adjuntar comprobante recibido (PDF / XML)</label><input type="file" accept=".pdf,.xml,.jpg,.jpeg,.png" multiple disabled /><p className="hint">La carga de archivos se habilitará con el almacenamiento seguro del backend. Formatos: PDF, XML, JPG y PNG.</p></div>
                  )}
                </div>
                <div className="totals">
                  <div className="total-box">
                    <h4>Resumen tributario</h4>
                    {usd ? (
                      <>
                        <div className="total-line head"><span>Concepto</span><strong>USD</strong><strong>PEN</strong></div>
                        <div className="total-line dual"><span>Op. gravadas</span><strong>US$ {money(totals.gravadas)}</strong><strong>{rate > 0 ? `S/ ${money(toPen(totals.gravadas, rate))}` : '—'}</strong></div>
                        <div className="total-line dual"><span>Op. exoneradas</span><strong>US$ {money(totals.exoneradas)}</strong><strong>{rate > 0 ? `S/ ${money(toPen(totals.exoneradas, rate))}` : '—'}</strong></div>
                        <div className="total-line dual"><span>Op. inafectas</span><strong>US$ {money(totals.inafectas)}</strong><strong>{rate > 0 ? `S/ ${money(toPen(totals.inafectas, rate))}` : '—'}</strong></div>
                        <div className="total-line dual"><span>IGV</span><strong>US$ {money(totals.igv)}</strong><strong>{rate > 0 ? `S/ ${money(toPen(totals.igv, rate))}` : '—'}</strong></div>
                        <div className="total-line dual"><span>Descuentos / otros cargos</span><strong>US$ 0.00</strong><strong>{rate > 0 ? 'S/ 0.00' : '—'}</strong></div>
                        <div className="total-line dual grand"><span>Total del comprobante</span><strong>US$ {money(totals.total)}</strong><strong>{rate > 0 ? `S/ ${money(toPen(totals.total, rate))}` : '—'}</strong></div>
                        <p className="hint">Tipo de cambio aplicado: {exchangeRate || '—'}{exchangeRateDate ? ` · ${exchangeRateDate}` : ''}</p>
                      </>
                    ) : (
                      <>
                        <div className="total-line"><span>Op. gravadas</span><strong>{currency === 'USD' ? 'US$' : 'S/'} {money(totals.gravadas)}</strong></div>
                        <div className="total-line"><span>Op. exoneradas</span><strong>{currency === 'USD' ? 'US$' : 'S/'} {money(totals.exoneradas)}</strong></div>
                        <div className="total-line"><span>Op. inafectas</span><strong>{currency === 'USD' ? 'US$' : 'S/'} {money(totals.inafectas)}</strong></div>
                        <div className="total-line"><span>IGV</span><strong>{currency === 'USD' ? 'US$' : 'S/'} {money(totals.igv)}</strong></div>
                        <div className="total-line"><span>Descuentos / otros cargos</span><strong>{currency === 'USD' ? 'US$' : 'S/'} 0.00</strong></div>
                        <div className="total-line grand"><span>Total del comprobante</span><span>{currency === 'USD' ? 'US$' : 'S/'} {money(totals.total)}</span></div>
                      </>
                    )}
                  </div>
                  <div className="total-box">
                    <h4>Estado y validación</h4>
                    {issued ? (
                      <>
                        <div className="field" data-field="internalStatus">
                          <label>Estado interno del registro</label>
                          <select value={internalStatus} onChange={(event) => setInternalStatus(event.target.value)}>
                            {ISSUED_STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                          </select>
                        </div>
                        {internalStatus === 'OBSERVED' ? (
                          <div className="field" data-field="statusReason" style={{ marginTop: 10 }}>
                            <label>Motivo de la observación *</label>
                            <input className={fieldErrors.statusReason ? 'invalid' : ''} value={statusReason} onChange={(event) => { setStatusReason(event.target.value); clearField('statusReason') }} />
                            {fieldErrors.statusReason ? <p className="field-error">{fieldErrors.statusReason}</p> : null}
                          </div>
                        ) : null}
                        <p className="hint" style={{ marginTop: 10 }}>H-ISP registra y almacena internamente el comprobante y el archivo final adjunto.</p>
                      </>
                    ) : (
                      <>
                        <div className="field"><label>Estado interno del registro</label><input value="Pendiente de revisión" readOnly /></div>
                        <div className="status-note" style={{ marginTop: 12 }}>
                          <span className="status-dot" />
                          <span>El sistema almacena el comprobante recibido para control interno.</span>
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
          <button type="button" className="btn" onClick={requestClose} disabled={saving}>Cancelar</button>
          <span className="wizard-spacer" />
          <button type="button" className="btn" disabled={step === 0 || saving} onClick={() => setStep((value) => Math.max(0, value - 1))}>← Anterior</button>
          {step < 3 ? <button type="button" className="btn primary" disabled={saving} onClick={goNext}>Siguiente →</button> : null}
          {step === 3 ? <button type="button" className="btn" disabled={saving} onClick={() => void submit(true)}>Guardar borrador</button> : null}
          {step === 3 ? (
            <button type="button" className="btn primary" disabled={saving} onClick={() => void submit(false)}>
              {saving ? 'Guardando…' : issued ? 'Guardar comprobante' : 'Guardar comprobante recibido'}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
