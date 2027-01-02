import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/dm-sans/700.css'
import '@fontsource/dm-sans/800.css'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { ExportCenterModal } from './payroll-settlement-export.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './payroll-payments.css'
import { tx } from '../../shared/i18n/i18n.tsx'

interface CompanyOption { companyId: string; legalName: string }
interface Settlement {
  id: string
  code: string
  employeeId: string
  employeeName: string
  documentType: string
  documentNumber: string
  companyId: string
  companyName: string
  jobTitle: string
  areaName: string | null
  periodType: string
  periodHalf: string | null
  periodYear: number
  periodMonth: number
  currency: string
  totalEarnings: string
  totalDeductions: string
  netAmount: string
  paymentDate: string | null
  paidOn: string | null
  status: string
}
interface Concept {
  description: string
  quantity: string | null
  unit: string | null
  unitAmount: string | null
  lineAmount: string
  base: string
}
interface Detail extends Settlement {
  periodStart: string
  periodEnd: string
  periodLabel: string
  admissionDate: string | null
  workSchedule: string | null
  dailyRate: string | null
  hourlyRate: string | null
  observations: string | null
  complementary: boolean
  justification: string | null
  updatedAt: string
  earnings: Concept[]
  deductions: Concept[]
}
interface WorkerOption {
  id: string
  companyId: string
  companyName: string
  fullName: string
  documentType: string
  documentNumber: string
  jobTitle: string
  areaName: string | null
  employmentStartDate: string | null
  salaryAmount: string | null
  salaryCurrency: string | null
  schedule: string | null
  hasPhoto?: boolean
  employmentStatus?: string
}
interface WorkerProfile extends WorkerOption {
  email: string | null
  phone: string | null
  employmentStatus: string
  hasPhoto: boolean
  hasSchedule: boolean
  scheduleText: string | null
  scheduleDays: Array<{ weekday: number; label: string; working: boolean; shifts: Array<{ shiftNumber: number; startTime: string; endTime: string }> }>
  dailyRate: string | null
  hourlyRate: string | null
  rateCurrency: string | null
  ratesAvailable: boolean
  ratesNote: string
}
interface Line { description: string; quantity: string; unit: string; unitAmount: string; lineAmount: string }
interface CashExpense {
  id: string
  companyId: string
  expenseDate: string
  period: string
  expenseType: string
  detail: string
  documentNumber: string | null
  amount: string
  currency: string
  status: string
}
interface CashArea { id: string; name: string }
interface CashEmployee { id: string; fullName: string; jobTitle: string }
interface CashPeriod { year: number; month: number; label: string }
interface CashPreview {
  companyName: string
  requestNumber: string
  requestType: 'OPENING' | 'REPLENISHMENT' | 'CLOSING'
  administrativeUnit: string
  fundResponsible: string
  requestDate: string
  periodLabel: string
  requestDescription: string
  totalAmount: string
  items: Array<{ expenseType: string; period: string; detail: string; documentNumber: string | null; amount: string }>
}

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const COLUMNS = [
  { key: 'worker', label: 'Trabajador' },
  { key: 'company', label: 'Empresa / cargo' },
  { key: 'modality', label: 'Modalidad' },
  { key: 'earnings', label: 'Haberes' },
  { key: 'deductions', label: 'Descuentos' },
  { key: 'net', label: 'Neto a pagar' },
  { key: 'date', label: 'Fecha de pago' },
  { key: 'status', label: 'Estado' },
] as const
type ColumnKey = (typeof COLUMNS)[number]['key']

const EMPTY_LINE = (): Line => ({ description: '', quantity: '', unit: '', unitAmount: '', lineAmount: '' })

export function PayrollPayments({ companies, canManage, exportRequested, createRequested, onExportRequestHandled, onCreateRequestHandled }: {
  companies: CompanyOption[]
  canManage: boolean
  exportRequested: boolean
  createRequested: boolean
  onExportRequestHandled: () => void
  onCreateRequestHandled: () => void
}) {
  const now = new Date()
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [status, setStatus] = useState('')
  const [periodType, setPeriodType] = useState('')
  const [periodYear, setPeriodYear] = useState(now.getFullYear())
  const [periodMonth, setPeriodMonth] = useState(now.getMonth() + 1)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [columns, setColumns] = useState<Record<ColumnKey, boolean>>({ worker: true, company: true, modality: true, earnings: true, deductions: true, net: true, date: true, status: true })
  const [rows, setRows] = useState<Settlement[]>([])
  const [total, setTotal] = useState(0)
  const [chips, setChips] = useState({ all: 0, pending: 0, paid: 0, draft: 0 })
  const [indicators, setIndicators] = useState<{ people: number; currencies: Array<{ currency: string; earnings: string; deductions: string; net: string; paid: number; pending: number }> }>({ people: 0, currencies: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [exportOpen, setExportOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Detail | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [cashOpen, setCashOpen] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(search.trim()); setPage(1) }, 400)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    if (!exportRequested) return
    setExportOpen(true)
    onExportRequestHandled()
  }, [exportRequested, onExportRequestHandled])
  useEffect(() => {
    if (!createRequested) return
    setEditing(null)
    setFormOpen(true)
    onCreateRequestHandled()
  }, [createRequested, onCreateRequestHandled])

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), periodYear: String(periodYear), periodMonth: String(periodMonth) })
    const indicators = new URLSearchParams({ periodYear: String(periodYear), periodMonth: String(periodMonth) })
    if (query) params.set('q', query)
    if (companyId) {
      params.set('companyId', companyId)
      indicators.set('companyId', companyId)
    }
    if (status) params.set('status', status)
    if (periodType) {
      params.set('periodType', periodType)
      indicators.set('periodType', periodType)
    }
    let active = true
    setLoading(true)
    void
  Promise.all([
      apiClient.getJson(`/api/v1/payroll/settlements?${params}`),
      apiClient.getJson(`/api/v1/payroll/indicators?${indicators}`),
    ]).then(([list, summary]) => {
      if (!active) return
      if (!isList(list) || !isIndicators(summary)) { setError(tx('La respuesta de control de pagos no es válida.')); return }
      setRows(list.items)
      setTotal(list.total)
      setChips(list.chips)
      setIndicators(summary)
      setError(null)
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el control de pagos.'))
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [query, companyId, status, periodType, periodYear, periodMonth, page, pageSize, reload])

  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  const moneyNote = useMemo(() => indicators.currencies, [indicators])

  async function openDetail(id: string) {
    try {
      const body = await apiClient.getJson(`/api/v1/payroll/settlements/${id}`)
      if (isDetail(body)) setDetail(body)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo abrir la liquidación.'))
    }
  }

  async function openEdit(id: string) {
    try {
      const body = await apiClient.getJson(`/api/v1/payroll/settlements/${id}`)
      if (isDetail(body)) { setEditing(body); setFormOpen(true) }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo editar la liquidación.'))
    }
  }

  async function downloadPdf(id: string, code: string) {
    try {
      const blob = await apiClient.getBlob(`/api/v1/payroll/settlements/${id}/pdf`)
      saveBlob(blob, `${code}.pdf`)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo generar el PDF.'))
    }
  }

  return (
    <div className="hisp-pay">
      {error ? <p className="alert" role="alert">{error}</p> : null}
      <section className="metrics">
        <article className="metric"><label>{tx('Personal con pagos registrados')}</label><strong>{indicators.people}</strong><small>{tx('En el periodo seleccionado')}</small></article>
        <article className="metric green"><label>{tx('Total de haberes')}</label><strong>{formatBuckets(moneyNote, 'earnings')}</strong><small>{tx('Antes de descuentos')}</small></article>
        <article className="metric gold"><label>{tx('Total de descuentos')}</label><strong>{formatBuckets(moneyNote, 'deductions')}</strong><small>{tx('Descuentos y retenciones')}</small></article>
        <article className="metric purple"><label>{tx('Total neto a pagar')}</label><strong>{formatBuckets(moneyNote, 'net')}</strong><small>{paidPending(moneyNote)}</small></article>
      </section>
      <section className="panel">
        <div className="toolbar">
          <label className="search"><input value={search} placeholder={tx('Buscar por trabajador, DNI, cargo o empresa...')} onChange={(event) => setSearch(event.target.value)} /></label>
          <select aria-label={tx('Empresa')} value={companyId} onChange={(event) => { setCompanyId(event.target.value); setPage(1) }}>
            <option value="">{tx('Todas las empresas')}</option>
            {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
          </select>
          <select aria-label={tx('Estado')} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
            <option value="">{tx('Todos los estados')}</option>
            <option value="PENDING">{tx('Pendiente')}</option>
            <option value="PAID">{tx('Pagado')}</option>
            <option value="DRAFT">{tx('Borrador')}</option>
          </select>
          <select aria-label={tx('Modalidad')} value={periodType} onChange={(event) => { setPeriodType(event.target.value); setPage(1) }}>
            <option value="">{tx('Todas las modalidades')}</option>
            <option value="MONTHLY">{tx('Mensual')}</option>
            <option value="BIWEEKLY">{tx('Quincenal')}</option>
            <option value="DAILY">{tx('Por día')}</option>
            <option value="HOURLY">{tx('Por hora')}</option>
            <option value="SPECIAL">{tx('Especial')}</option>
          </select>
          <div className="columns-wrap">
            <button type="button" className="btn" onClick={() => setColumnsOpen((open) => !open)}>{tx('Columnas')}</button>
            {columnsOpen ? (
              <div className="columns-menu">
                {COLUMNS.map((column) => (
                  <label key={column.key}><input type="checkbox" checked={columns[column.key]} onChange={() => setColumns((current) => ({ ...current, [column.key]: !current[column.key] }))} />{tx(column.label)}</label>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <section className="pay-period" aria-labelledby="pay-period-title">
          <div className="pay-period-head">
            <div className="pay-period-eyebrow">{tx('CONTROL DE PAGOS')}</div>
            <h2 id="pay-period-title">{tx('Periodo de pago')}</h2>
            <p>{tx('Selecciona el mes y año para consultar las liquidaciones del personal.')}</p>
          </div>
          <div className="pay-period-card">
            <div className="pay-period-card-top">
              <div className="pay-period-heading">
                <span className="pay-period-icon" aria-hidden="true">▦</span>
                <div>
                  <h3>{tx('Selector de periodo')}</h3>
                  <p>{tx('Elige un periodo para actualizar la información del directorio.')}</p>
                </div>
              </div>
              <span className="pay-period-active">{tx('● PERIODO ACTIVO')}</span>
            </div>
            <div className="pay-period-body">
              <div className="pay-period-labels">
                <span>{tx('01 / Selecciona un mes')}</span>
                <span className="pay-period-hint">{tx('Haz clic sobre el mes que deseas consultar')}</span>
              </div>
              <div className="pay-period-months" role="group" aria-label={tx('Mes del periodo')}>
                {MONTHS.map((label, index) => {
                  const month = index + 1
                  const active = periodMonth === month
                  return (
                    <button
                      key={label}
                      type="button"
                      className={active ? 'active' : ''}
                      aria-pressed={active}
                      onClick={() => { setPeriodMonth(month); setPage(1) }}
                    >
                      {tx(label)}
                    </button>
                  )
                })}
              </div>
              <div className="pay-period-bottom">
                <div className="pay-period-year">
                  <label htmlFor="pay-period-year">{tx('02 / SELECCIONA EL AÑO')}</label>
                  <div className="pay-period-year-control">
                    <span aria-hidden="true">▣</span>
                    <select
                      id="pay-period-year"
                      aria-label={tx('Año')}
                      value={periodYear}
                      onChange={(event) => { setPeriodYear(Number(event.target.value)); setPage(1) }}
                    >
                      {yearOptions(now.getFullYear()).map((year) => <option key={year} value={year}>{year}</option>)}
                    </select>
                  </div>
                </div>
                <div className="pay-period-summary">
                  <div>
                    <div className="pay-period-summary-label">{tx('Periodo seleccionado')}</div>
                    <div className="pay-period-summary-value">{tx(MONTHS[periodMonth - 1] ?? '')} {periodYear}</div>
                  </div>
                  <span className="pay-period-dot" aria-hidden="true" />
                </div>
              </div>
            </div>
            <p className="pay-period-note">{tx('El cambio de periodo actualizará los indicadores, filtros y registros de liquidaciones correspondientes.')}</p>
          </div>
        </section>
        <div className="chips">
          <button type="button" className={`chip${status === '' ? ' active' : ''}`} onClick={() => { setStatus(''); setPage(1) }}>{tx('Todos')} {chips.all}</button>
          <button type="button" className={`chip${status === 'PENDING' ? ' active' : ''}`} onClick={() => { setStatus('PENDING'); setPage(1) }}>{tx('Pendientes')} {chips.pending}</button>
          <button type="button" className={`chip${status === 'PAID' ? ' active' : ''}`} onClick={() => { setStatus('PAID'); setPage(1) }}>{tx('Pagados')} {chips.paid}</button>
          <button type="button" className={`chip${status === 'DRAFT' ? ' active' : ''}`} onClick={() => { setStatus('DRAFT'); setPage(1) }}>{tx('Borradores')} {chips.draft}</button>
        </div>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                {columns.worker ? <th>{tx('Trabajador')}</th> : null}
                {columns.company ? <th>{tx('Empresa / cargo')}</th> : null}
                {columns.modality ? <th>{tx('Modalidad')}</th> : null}
                {columns.earnings ? <th>{tx('Haberes')}</th> : null}
                {columns.deductions ? <th>{tx('Descuentos')}</th> : null}
                {columns.net ? <th>{tx('Neto a pagar')}</th> : null}
                {columns.date ? <th>{tx('Fecha de pago')}</th> : null}
                {columns.status ? <th>{tx('Estado')}</th> : null}
                <th>{tx('Acciones')}</th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? <tr><td colSpan={9} className="empty">{tx('Cargando liquidaciones…')}</td></tr> : null}
              {!loading && rows.length === 0 ? <tr><td colSpan={9} className="empty">{tx('No hay liquidaciones para los filtros seleccionados.')}</td></tr> : null}
              {rows.map((row) => (
                <tr key={row.id}>
                  {columns.worker ? <td><div className="person">{row.employeeName}</div><div className="muted">{row.documentType} {row.documentNumber}</div></td> : null}
                  {columns.company ? <td>{row.companyName}<div className="muted">{row.jobTitle}</div></td> : null}
                  {columns.modality ? <td>{modalityLabel(row.periodType)}</td> : null}
                  {columns.earnings ? <td className="money">{money(row.totalEarnings, row.currency)}</td> : null}
                  {columns.deductions ? <td>{money(row.totalDeductions, row.currency)}</td> : null}
                  {columns.net ? <td className="money net">{money(row.netAmount, row.currency)}</td> : null}
                  {columns.date ? <td>{formatDate(row.paidOn || row.paymentDate)}</td> : null}
                  {columns.status ? <td><span className={`status ${row.status.toLowerCase()}`}>{statusLabel(row.status)}</span></td> : null}
                  <td><div className="actions">
                    <button type="button" className="iconbtn" onClick={() => void
  openDetail(row.id)}>{tx('Ver')}</button>
                    {canManage && (row.status === 'DRAFT' || row.status === 'PENDING') ? <button type="button" className="iconbtn" onClick={() => void
  openEdit(row.id)}>{tx('Editar')}</button> : null}
                    <button type="button" className="iconbtn" onClick={() => void
  downloadPdf(row.id, row.code)}>PDF</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <div className="page-info">{tx('Mostrando')} {from}–{to} de {total} registros</div>
          <div className="page-controls">
            <label>{tx('Filas por página')}
              <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}>
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
              </select>
            </label>
            <button type="button" className="btn small" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>{tx('Anterior')}</button>
            <span className="page-number">{page} / {pages}</span>
            <button type="button" className="btn small" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>{tx('Siguiente')}</button>
          </div>
        </div>
      </section>
      {exportOpen ? (
        <ExportCenterModal
          companies={companies}
          canManage={canManage}
          onClose={() => setExportOpen(false)}
          onPersonnel={async () => {
            const file = await apiClient.postBlob('/api/v1/payroll/personnel-export', {})
            saveBlob(file.blob, file.fileName ?? 'directorio_personal.xlsx')
            setExportOpen(false)
          }}
          onCash={() => { setExportOpen(false); setCashOpen(true) }}
        />
      ) : null}
      {formOpen ? (
        <SettlementForm
          key={editing?.id ?? 'new'}
          companies={companies}
          periodYear={periodYear}
          periodMonth={periodMonth}
          canManage={canManage}
          editing={editing}
          onClose={() => { setFormOpen(false); setEditing(null) }}
          onSaved={() => { setFormOpen(false); setEditing(null); setReload((value) => value + 1) }}
        />
      ) : null}
      {detail ? (
        <DetailModal
          detail={detail}
          canManage={canManage}
          onClose={() => setDetail(null)}
          onPdf={() => void
  downloadPdf(detail.id, detail.code)}
          onPaid={async (paidOn) => {
            await apiClient.postJson(`/api/v1/payroll/settlements/${detail.id}/pay`, { paidOn })
            const body = await apiClient.getJson(`/api/v1/payroll/settlements/${detail.id}`)
            if (isDetail(body)) setDetail(body)
            setReload((value) => value + 1)
          }}
          onDeleted={() => { setDetail(null); setReload((value) => value + 1) }}
        />
      ) : null}
      {cashOpen ? <CashBoxModal companies={companies} periodYear={periodYear} periodMonth={periodMonth} onClose={() => setCashOpen(false)} /> : null}
    </div>
  )
}

function SettlementForm({ companies, periodYear, periodMonth, canManage, editing, onClose, onSaved }: {
  companies: CompanyOption[]
  periodYear: number
  periodMonth: number
  canManage: boolean
  editing: Detail | null
  onClose: () => void
  onSaved: () => void
}) {
  const [query, setQuery] = useState(editing?.employeeName ?? '')
  const [workers, setWorkers] = useState<WorkerOption[]>([])
  const [employeeId, setEmployeeId] = useState(editing?.employeeId ?? '')
  const [profile, setProfile] = useState<WorkerProfile | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [companyId, setCompanyId] = useState(editing?.companyId ?? companies[0]?.companyId ?? '')
  const [periodType, setPeriodType] = useState(editing?.periodType ?? 'MONTHLY')
  const [periodHalf, setPeriodHalf] = useState(editing?.periodHalf ?? 'FIRST')
  const [year, setYear] = useState(editing?.periodYear ?? periodYear)
  const [month, setMonth] = useState(editing?.periodMonth ?? periodMonth)
  const [admission, setAdmission] = useState(editing?.admissionDate ?? '')
  const [paymentDate, setPaymentDate] = useState(editing?.paymentDate ?? '')
  const [currency, setCurrency] = useState(editing?.currency ?? 'PEN')
  const [schedule, setSchedule] = useState(editing?.workSchedule ?? '')
  const [observations, setObservations] = useState(editing?.observations ?? '')
  const [complementary, setComplementary] = useState(editing?.complementary ?? false)
  const [justification, setJustification] = useState(editing?.justification ?? '')
  const [earnings, setEarnings] = useState<Line[]>(editing?.earnings.length ? editing.earnings.map(fromConcept) : [EMPTY_LINE()])
  const [deductions, setDeductions] = useState<Line[]>(editing?.deductions.length ? editing.deductions.map(fromConcept) : [EMPTY_LINE()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [askChange, setAskChange] = useState(false)
  const searchSeq = useRef(0)
  const searchBox = useRef<HTMLDivElement>(null)
  const [searchTick, setSearchTick] = useState(0)
  const [searchRect, setSearchRect] = useState<{ top: number; left: number; width: number } | null>(null)

  useEffect(() => {
    if (employeeId || !query.trim()) { setWorkers([]); setSearchOpen(false); return }
    const seq = ++searchSeq.current
    setSearching(true)
    setSearchError(null)
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams()
      if (companyId) params.set('companyId', companyId)
      params.set('q', query.trim())
      void
  apiClient.getJson(`/api/v1/payroll/employees?${params}`).then((body) => {
        if (seq !== searchSeq.current) return
        setWorkers(Array.isArray(body) ? body.filter(isWorker) : [])
        setSearchOpen(true)
      }).catch((caught: unknown) => {
        if (seq !== searchSeq.current) return
        setWorkers([])
        setSearchError(caught instanceof ApiError ? caught.message : tx('No se pudo buscar personal.'))
        setSearchOpen(true)
      }).finally(() => { if (seq === searchSeq.current) setSearching(false) })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [companyId, query, employeeId, searchTick])

  useEffect(() => {
    if (!searchOpen || !searchBox.current) { setSearchRect(null); return }
    const box = searchBox.current.getBoundingClientRect()
    setSearchRect({ top: box.bottom + 6, left: box.left, width: box.width })
  }, [searchOpen, query, workers.length, searching])

  useEffect(() => {
    if (!employeeId) { setProfile(null); return }
    void
  apiClient.getJson(`/api/v1/payroll/employees/${employeeId}/profile?periodYear=${year}&periodMonth=${month}`).then((body) => {
      if (!isProfile(body)) return
      setProfile(body)
      setSchedule(body.scheduleText ?? '')
      setAdmission((current) => current || body.employmentStartDate || '')
      if (body.salaryCurrency === 'PEN' || body.salaryCurrency === 'USD') setCurrency(body.salaryCurrency)
    }).catch(() => setProfile(null))
  }, [employeeId, year, month])

  useEffect(() => {
    if (!profile?.hasPhoto) { setPhotoUrl(null); return }
    let url: string | null = null
    void
  apiClient.getBlob(`/api/v1/payroll/employees/${profile.id}/photo`).then((blob) => {
      url = URL.createObjectURL(blob)
      setPhotoUrl(url)
    }).catch(() => setPhotoUrl(null))
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [profile])

  useEffect(() => {
    function onKey(event: KeyboardEvent) { if (event.key === 'Escape') setSearchOpen(false) }
    function onDown(event: MouseEvent) {
      if (searchBox.current && event.target instanceof Node && !searchBox.current.contains(event.target)) {
        const panel = document.getElementById('payroll-worker-results')
        if (panel && panel.contains(event.target)) return
        setSearchOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
    }
  }, [])

  function applyWorker(worker: WorkerOption) {
    setEmployeeId(worker.id)
    setCompanyId(worker.companyId)
    setQuery(worker.fullName)
    setSearchOpen(false)
    setAdmission(worker.employmentStartDate ?? '')
    if (worker.salaryCurrency === 'PEN' || worker.salaryCurrency === 'USD') setCurrency(worker.salaryCurrency)
    if (employeeId && employeeId !== worker.id) {
      setEarnings(worker.salaryAmount ? [{ description: tx('Sueldo'), quantity: '1', unit: 'Día', unitAmount: worker.salaryAmount, lineAmount: worker.salaryAmount }] : [EMPTY_LINE()])
      setDeductions([EMPTY_LINE()])
    } else if (worker.salaryAmount && earnings.every((line) => !line.description && !line.lineAmount)) {
      setEarnings([{ description: tx('Sueldo'), quantity: '1', unit: 'Día', unitAmount: worker.salaryAmount, lineAmount: worker.salaryAmount }])
    }
  }

  function pick(worker: WorkerOption) {
    if (employeeId && employeeId !== worker.id && (earnings.some(filled) || deductions.some(filled))) {
      setAskChange(true)
      setWorkers([worker])
      return
    }
    applyWorker(worker)
  }

  function changeWorker() {
    setAskChange(false)
    setEmployeeId('')
    setProfile(null)
    setQuery('')
    setWorkers([])
    setSearchOpen(false)
    setEarnings([EMPTY_LINE()])
    setDeductions([EMPTY_LINE()])
    setAdmission('')
    setSchedule('')
  }

  function requestChangeWorker() {
    if (earnings.some(filled) || deductions.some(filled)) setAskChange(true)
    else changeWorker()
  }

  const totals = calc(earnings, deductions)

  async function save(status: 'DRAFT' | 'PENDING') {
    if (busy) return
    const nextErrors: Record<string, string> = {}
    if (!employeeId) nextErrors.employeeId = 'Seleccione un trabajador.'
    if (!companyId) nextErrors.companyId = 'Seleccione una empresa.'
    if (status === 'PENDING' && !earnings.some(filled)) nextErrors.earnings = 'Registre al menos un haber para confirmar la liquidación.'
    if (complementary && !justification.trim()) nextErrors.justification = 'Indique la justificación del pago complementario.'
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    setBusy(true)
    setError(null)
    const payload = {
      companyId,
      employeeId,
      periodType,
      periodYear: year,
      periodMonth: month,
      ...(periodType === 'BIWEEKLY' ? { periodHalf } : {}),
      admissionDate: admission || undefined,
      paymentDate: paymentDate || undefined,
      currency,
      workSchedule: schedule || undefined,
      observations: observations || undefined,
      ...(editing ? { expectedUpdatedAt: editing.updatedAt } : {}),
      complementary,
      justification: justification || undefined,
      status,
      concepts: [
        ...earnings.filter(filled).map((line) => ({ conceptType: 'EARNING', ...line })),
        ...deductions.filter(filled).map((line) => ({ conceptType: 'DEDUCTION', ...line })),
      ],
    }
    try {
      if (editing)
  await apiClient.patchJson(`/api/v1/payroll/settlements/${editing.id}`, payload)
      else await apiClient.postJson('/api/v1/payroll/settlements', payload)
      onSaved()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar la liquidación.'))
      setBusy(false)
    }
  }

  return createPortal(
    <div className="hisp-pay"><div className="modalback settlement-back"><div className="modal settlement-modal">
      <div className="modalhead"><div><b>{editing ? tx('Editar liquidación') : tx('Registrar liquidación')}</b><div className="hint">{tx('Registra los haberes, descuentos y datos del pago del trabajador.')}</div></div><button type="button" className="close" onClick={onClose}>×</button></div>
      <div className="modalbody">
        {error ? <p className="alert">{error}</p> : null}
        <div className="sectiontitle">{tx('Datos del trabajador')}</div>
        <div className="formgrid">
          {!employeeId ? (
            <div className="worker-search" ref={searchBox}>
              <label className="field">{tx('Trabajador *')}<input value={query} placeholder={tx('Buscar por nombre, apellidos o DNI...')} disabled={Boolean(editing)} onChange={(event) => { setQuery(event.target.value); setSearchOpen(true) }} onFocus={() => { if (query.trim()) setSearchOpen(true) }} /></label>
              {searchOpen && searchRect ? createPortal(
                <div className="hisp-pay">
                  <div id="payroll-worker-results" className="worker-results" style={{ position: 'fixed', top: searchRect.top, left: searchRect.left, width: searchRect.width, zIndex: 95 }}>
                    <header><span>{tx('PERSONAL RELACIONADO')}</span><span>{searching ? tx('Buscando…') : `${workers.length} coincidencia${workers.length === 1 ? '' : 's'}`}</span></header>
                    {searchError ? <p className="alert" style={{ padding: '10px 12px' }}>{searchError} <button type="button" className="btn small" onClick={() => setSearchTick((value) => value + 1)}>{tx('Reintentar')}</button></p> : null}
                    {!searching && !searchError && workers.length === 0 ? <p className="hint" style={{ padding: '10px 12px' }}>{tx('No se encontró personal relacionado con la búsqueda')}</p> : null}
                    {workers.map((worker) => (
                      <button type="button" className="worker-result" key={worker.id} onClick={() => pick(worker)}>
                        <span className="liq-avatar">{initials(worker.fullName)}</span>
                        <span><b>{worker.fullName}</b><div className="muted">{worker.documentNumber ? `${worker.documentType} ${worker.documentNumber}` : tx('DNI no registrado')} · {worker.jobTitle}</div></span>
                        <span className="muted">{worker.companyName}{worker.areaName ? ` · ${worker.areaName}` : ''}</span>
                        <span>›</span>
                      </button>
                    ))}
                  </div>
                </div>,
                document.body,
              ) : null}
              {fieldErrors.employeeId ? <span className="field-error">{fieldErrors.employeeId}</span> : null}
            </div>
          ) : (
            <div className="worker-card">
              <div className="worker-card-head">
                <div>
                  <div className="worker-card-kicker">{tx('Trabajador seleccionado')}</div>
                  <div className="worker-card-name">{profile?.fullName ?? query}</div>
                </div>
                <span className="worker-card-badge">{tx('Personal identificado')}</span>
              </div>
              <div className="worker-card-body">
                {photoUrl ? <img className="worker-card-photo" src={photoUrl} alt="" /> : <span className="liq-avatar worker-card-photo">{initials(profile?.fullName ?? query)}</span>}
                <div className="worker-card-main">
                  <div className="worker-card-name">{profile?.fullName ?? query}</div>
                  <div className="worker-card-meta">{[profile?.jobTitle, profile?.areaName, profile?.companyName].filter(Boolean).join(' · ') || tx('Datos laborales no registrados')}</div>
                  <div className="worker-card-grid">
                    <div><span>DNI</span><strong>{profile?.documentNumber || tx('No registrado')}</strong></div>
                    <div><span>{tx('Empresa')}</span><strong>{profile?.companyName || tx('No registrado')}</strong></div>
                    <div><span>{tx('Área')}</span><strong>{profile?.areaName || tx('No registrado')}</strong></div>
                    <div><span>{tx('Cargo')}</span><strong>{profile?.jobTitle || tx('No registrado')}</strong></div>
                    <div><span>{tx('Correo')}</span><strong>{profile?.email || tx('No registrado')}</strong></div>
                    <div><span>{tx('Teléfono')}</span><strong>{profile?.phone || tx('No registrado')}</strong></div>
                    <div><span>{tx('Estado laboral')}</span><strong>{profile?.employmentStatus || tx('No registrado')}</strong></div>
                    <div><span>{tx('Fecha de ingreso')}</span><strong>{profile?.employmentStartDate || tx('No registrado')}</strong></div>
                  </div>
                </div>
              </div>
              <div className="worker-card-foot">
                <span>{tx('La información se carga desde el expediente del trabajador')}</span>
                {editing ? null : <button type="button" className="btn small" onClick={requestChangeWorker}>{tx('Cambiar trabajador')}</button>}
              </div>
              {askChange ? (
                <div className="worker-change-confirm">
                  <p>{tx('Hay haberes o descuentos ingresados. Si cambia de trabajador, esos conceptos se limpiarán.')}</p>
                  <div>
                    <button type="button" className="btn small" onClick={() => setAskChange(false)}>{tx('Cancelar')}</button>
                    <button type="button" className="btn small primary" onClick={changeWorker}>{tx('Confirmar cambio')}</button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
        <div className="sectiontitle">{tx('Datos de la liquidación')}</div>
        <div className="formgrid">
          <label className="field company">{tx('Empresa *')}<select value={companyId} disabled={Boolean(editing) || Boolean(employeeId)} onChange={(event) => { setCompanyId(event.target.value); changeWorker() }}>{companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}</select>{fieldErrors.companyId ? <span className="field-error">{fieldErrors.companyId}</span> : null}</label>
          <label className="field modality">{tx('Modalidad *')}<select value={periodType} onChange={(event) => setPeriodType(event.target.value)}><option value="MONTHLY">{tx('Mensual')}</option><option value="BIWEEKLY">{tx('Quincenal')}</option><option value="DAILY">{tx('Por día')}</option><option value="HOURLY">{tx('Por hora')}</option><option value="SPECIAL">{tx('Especial')}</option></select></label>
          <label className="field payperiod">{tx('Periodo *')}<input type="month" value={`${year}-${String(month).padStart(2, '0')}`} onChange={(event) => { const [nextYear, nextMonth] = event.target.value.split('-'); setYear(Number(nextYear)); setMonth(Number(nextMonth)) }} /></label>
          {periodType === 'BIWEEKLY' ? <label className="field half">{tx('Quincena')}<select value={periodHalf} onChange={(event) => setPeriodHalf(event.target.value)}><option value="FIRST">{tx('Del 1 al 15')}</option><option value="SECOND">{tx('Del 16 al último día')}</option></select></label> : null}
          <label className="field admission">{tx('Fecha de ingreso')}<input type="date" value={admission} readOnly={!canManage} onChange={(event) => setAdmission(event.target.value)} /></label>
          <label className="field paydate">{tx('Fecha de pago')}<input type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} /></label>
          <label className="field currency">{tx('Moneda')}<select value={currency} onChange={(event) => setCurrency(event.target.value)}><option value="PEN">{tx('Soles (PEN)')}</option><option value="USD">{tx('Dólares (USD)')}</option></select></label>
        </div>
        <div className="sectiontitle">{tx('Horario / jornada del trabajador')}</div>
        {!employeeId ? <p className="hint">{tx('Seleccione un trabajador para cargar su horario.')}</p> : !profile ? <p className="hint">{tx('Cargando horario…')}</p> : !profile.hasSchedule ? <p className="hint">{tx('Este trabajador no tiene un horario registrado.')}</p> : (
          <div className="schedule-week"><div className="schedule-days">{profile.scheduleDays.map((day) => (
            <div key={day.weekday} className={`schedule-day${day.working ? '' : ' off'}`}>
              <b>{day.label}</b>
              {day.working && day.shifts.length > 0 ? day.shifts.map((shift) => <div key={shift.shiftNumber}>{tx('Turno')} {shift.shiftNumber}: {shift.startTime}–{shift.endTime}</div>) : <div>{tx('Descanso')}</div>}
            </div>
          ))}</div></div>
        )}
        {fieldErrors.earnings ? <p className="alert">{fieldErrors.earnings}</p> : null}
        <div className="sectiontitle">{tx('Haberes y descuentos')}</div>
        <div className="two">
          <LineEditor title={tx('Haberes')} lines={earnings} onChange={setEarnings} addLabel="＋ Agregar haber" dailyRate={profile?.dailyRate ?? null} hourlyRate={profile?.hourlyRate ?? null} />
          <LineEditor title={tx('Descuentos')} lines={deductions} onChange={setDeductions} addLabel="＋ Agregar descuento" dailyRate={profile?.dailyRate ?? null} hourlyRate={profile?.hourlyRate ?? null} />
        </div>
        <div className="totals"><span>{tx('Total haberes')} <b>{money(totals.earnings, currency)}</b></span><span>{tx('Total descuentos')} <b>{money(totals.deductions, currency)}</b></span><span>{tx('Neto a pagar')} <b>{money(totals.net, currency)}</b></span></div>
        <div className="sectiontitle">{tx('Tarifas calculadas del trabajador')}</div>
        <div className="rate-cards">
          <div className="rate-card">
            <span className="rate-label">{tx('Tarifa por día')}</span>
            <span className="rate-caption">{tx('Calculado automáticamente')}</span>
            <strong className="rate-value">{profile?.ratesAvailable && profile.dailyRate ? money(profile.dailyRate, profile.rateCurrency ?? currency) : tx('No disponible')}</strong>
            {profile?.ratesAvailable && profile.dailyRate ? null : <span className="rate-note">{rateMissingNote(employeeId, profile)}</span>}
          </div>
          <div className="rate-card">
            <span className="rate-label">{tx('Tarifa por hora')}</span>
            <span className="rate-caption">{tx('Calculado automáticamente')}</span>
            <strong className="rate-value">{profile?.ratesAvailable && profile.hourlyRate ? money(profile.hourlyRate, profile.rateCurrency ?? currency) : tx('No disponible')}</strong>
            {profile?.ratesAvailable && profile.hourlyRate ? null : <span className="rate-note">{rateMissingNote(employeeId, profile)}</span>}
          </div>
        </div>
        <div className="sectiontitle">{tx('Observaciones')}</div>
        <label className="field observations">{tx('Observaciones')}<textarea value={observations} onChange={(event) => setObservations(event.target.value)} placeholder={tx('Notas de la liquidación, incidencias o acuerdos...')} /></label>
        <div className="sectiontitle">{tx('Pago complementario')}</div>
        <label className="check"><input type="checkbox" checked={complementary} onChange={(event) => setComplementary(event.target.checked)} /> {tx('Pago complementario')}</label>
        {complementary ? <label className="field justification">{tx('Justificación')}<input value={justification} onChange={(event) => setJustification(event.target.value)} />{fieldErrors.justification ? <span className="field-error">{fieldErrors.justification}</span> : null}</label> : null}
      </div>
      <div className="modalfoot">
        <button type="button" className="btn" onClick={onClose}>{tx('Cancelar')}</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void
  save('DRAFT')}>{tx('Guardar borrador')}</button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => void
  save('PENDING')}>{busy ? tx('Guardando…') : tx('Registrar liquidación')}</button>
      </div>
    </div></div></div>,
    document.body,
  )
}

function LineEditor({ title, lines, onChange, addLabel, dailyRate, hourlyRate }: { title: string; lines: Line[]; onChange: (lines: Line[]) => void; addLabel: string; dailyRate: string | null; hourlyRate: string | null }) {
  function update(index: number, patch: Partial<Line>) {
    onChange(lines.map((line, current) => {
      if (current !== index)
  return line
      const next = { ...line, ...patch }
      if (patch.unit === 'Día' && dailyRate && !next.unitAmount) next.unitAmount = dailyRate
      if (patch.unit === 'Hora' && hourlyRate && !next.unitAmount) next.unitAmount = hourlyRate
      if ((patch.quantity !== undefined || patch.unitAmount !== undefined || patch.unit !== undefined) && next.quantity && next.unitAmount) {
        const amount = Number(next.quantity) * Number(next.unitAmount)
        if (Number.isFinite(amount)) next.lineAmount = amount.toFixed(2)
      }
      return next
    }))
  }
  return (
    <div className="line-block">
      <div className="sectiontitle">{title}</div>
      <table className="lineitems">
        <thead><tr><th>{tx('Concepto')}</th><th>{tx('Cantidad')}</th><th>{tx('Unidad')}</th><th>{tx('Tarifa')}</th><th>{tx('Importe')}</th><th></th></tr></thead>
        <tbody>
          {lines.map((line, index) => (
            <tr key={index}>
              <td><input value={line.description} onChange={(event) => update(index, { description: event.target.value })} /></td>
              <td><input value={line.quantity} onChange={(event) => update(index, { quantity: event.target.value })} /></td>
              <td><select value={line.unit === 'Hora' || line.unit === 'Día' || line.unit === 'Mes' ? line.unit : line.unit || ''} onChange={(event) => update(index, { unit: event.target.value })}><option value="">{tx('Unidad')}</option><option value="Día">{tx('Día')}</option><option value="Hora">{tx('Hora')}</option><option value="Mes">{tx('Mes')}</option>{line.unit && line.unit !== 'Día' && line.unit !== 'Hora' && line.unit !== 'Mes' ? <option value={line.unit}>{line.unit}</option> : null}</select></td>
              <td><input value={line.unitAmount} placeholder={tx('Tarifa')} onChange={(event) => update(index, { unitAmount: event.target.value })} /></td>
              <td><input value={line.lineAmount} onChange={(event) => update(index, { lineAmount: event.target.value })} /></td>
              <td><button type="button" className="iconbtn" onClick={() => onChange(lines.filter((_, current) => current !== index))}>{tx('Eliminar')}</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="btn small" onClick={() => onChange([...lines, EMPTY_LINE()])}>{addLabel}</button>
    </div>
  )
}

function DetailModal({ detail, canManage, onClose, onPdf, onPaid, onDeleted }: { detail: Detail; canManage: boolean; onClose: () => void; onPdf: () => void; onPaid: (paidOn: string) => Promise<void>; onDeleted: () => void }) {
  const { ask, dialog } = useConfirmDialog()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paidOn, setPaidOn] = useState(detail.paymentDate ?? new Date().toISOString().slice(0, 10))
  async function removeSettlement() {
    if (!(await ask({ title: tx('Eliminar liquidación'), body: tx('La liquidación se anulará y dejará de considerarse vigente. El historial se conservará.'), record: `${detail.code} — ${detail.employeeName}`, confirmLabel: tx('Eliminar'), tone: 'danger' }))) return
    setBusy(true)
    try {
      await apiClient.postJson(`/api/v1/payroll/settlements/${detail.id}/void`, {})
      onDeleted()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo eliminar la liquidación.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="modalback"><div className="modal detail-modal">
      <div className="modalhead"><div><b>{tx('Liquidación de sueldo')}</b><div className="hint">{detail.periodLabel} {tx('· Liquidación individual')}</div></div><button type="button" className="close" onClick={onClose}>×</button></div>
      <div className="modalbody">
        {error ? <p className="alert">{error}</p> : null}
        <div className="liquidation-head"><div><div className="eyebrow">{tx('GESTIÓN DE PERSONAL')}</div><h2>{tx('LIQUIDACIÓN DE SUELDO')}</h2><div className="hint">{tx('Comprobante detallado de liquidación individual')}</div></div><div className="doc-number">{detail.code}</div></div>
        <div className="detail-grid">
          <div className="panel detail-card"><div className="sectiontitle">{tx('Datos del trabajador y periodo')}</div><div className="detail-pairs">
            <div><label>{tx('Trabajador')}</label><b>{detail.employeeName}</b></div>
            <div><label>DNI</label><b>{detail.documentNumber || tx('No registrado')}</b></div>
            <div><label>{tx('Empresa')}</label><b>{detail.companyName}</b></div>
            <div><label>{tx('Área / cargo')}</label><b>{[detail.areaName, detail.jobTitle].filter(Boolean).join(' / ') || tx('No registrado')}</b></div>
            <div><label>{tx('Fecha de ingreso')}</label><b>{formatDate(detail.admissionDate)}</b></div>
            <div><label>{tx('Periodo liquidado')}</label><b>{detail.periodLabel}</b></div>
            <div><label>{tx('Fecha de pago')}</label><b>{formatDate(detail.paidOn || detail.paymentDate)}</b></div>
            <div><label>{tx('Modalidad')}</label><b>{modalityLabel(detail.periodType)}</b></div>
            <div className="wide"><label>{tx('Horario de trabajo')}</label><b>{detail.workSchedule || tx('No registrado')}</b></div>
            <div><label>{tx('Rango')}</label><b>{formatDate(detail.periodStart)} – {formatDate(detail.periodEnd)}</b></div>
            <div><label>{tx('Moneda')}</label><b>{detail.currency === 'USD' ? tx('Dólares (USD)') : tx('Soles (PEN)')}</b></div>
          </div></div>
          <div className="panel detail-card"><div className="sectiontitle">{tx('Resumen de liquidación')}</div>
            <div className="summaryline"><span>{tx('Total haberes')}</span><b>{money(detail.totalEarnings, detail.currency)}</b></div>
            <div className="summaryline"><span>{tx('Total descuentos')}</span><b>{money(detail.totalDeductions, detail.currency)}</b></div>
            <div className="summaryline total"><span>{tx('TOTAL NETO A PAGAR')}</span><span>{money(detail.netAmount, detail.currency)}</span></div>
            <span className={`status ${detail.status.toLowerCase()}`}>{statusLabel(detail.status)}</span>
          </div>
        </div>
        <div className="detail-grid">
          <ConceptTable title={tx('Detalle de haberes')} rows={detail.earnings} total={detail.totalEarnings} currency={detail.currency} totalLabel="TOTAL HABERES" />
          <ConceptTable title={tx('Detalle de descuentos')} rows={detail.deductions} total={detail.totalDeductions} currency={detail.currency} totalLabel="TOTAL DESCUENTOS" />
        </div>
        <div className="panel detail-card"><div className="sectiontitle">{tx('Observaciones y constancia')}</div>
          <p className="detail-note">{detail.observations || tx('No registrado')}</p>
          {detail.justification ? <p className="detail-note">{tx('Justificación:')} {detail.justification}</p> : null}
          <div className="signatures"><div><span>____________________________</span><b>{tx('V.º B.º Administración')}</b></div><div><span>____________________________</span><b>{tx('Firma del trabajador')}</b></div></div>
        </div>
      </div>
      <div className="modalfoot">
        {canManage && detail.status === 'PENDING' ? (
          <>
            <label className="field">{tx('Fecha efectiva')}<input type="date" value={paidOn} onChange={(event) => setPaidOn(event.target.value)} /></label>
            <button type="button" className="btn" disabled={busy || !paidOn} onClick={() => { setBusy(true); void
  onPaid(paidOn).catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tx('No se pudo confirmar el pago.'))).finally(() => setBusy(false)) }}>{tx('Marcar como pagado')}</button>
          </>
        ) : null}
        {canManage && detail.status !== 'VOID' ? <button type="button" className="btn" disabled={busy} onClick={() => void
  removeSettlement()}>{tx('Eliminar')}</button> : null}
        <button type="button" className="btn" onClick={onClose}>{tx('Cerrar')}</button>
        <button type="button" className="btn primary" onClick={onPdf}>{tx('↓ Exportar liquidación PDF')}</button>
      </div>
      {dialog}
    </div></div>
  )
}

function ConceptTable({ title, rows, total, currency, totalLabel }: { title: string; rows: Concept[]; total: string; currency: string; totalLabel: string }) {
  return (
    <div className="panel detail-card"><div className="sectiontitle">{title}</div>
      <table className="detail-table"><thead><tr><th>{tx('N.º')}</th><th>{tx('Concepto')}</th><th>{tx('Cantidad / base')}</th><th>{tx('Importe')}</th></tr></thead>
        <tbody>
          {rows.map((row, index) => <tr key={`${row.description}-${index}`}><td>{index + 1}</td><td>{row.description}</td><td>{row.base}</td><td>{money(row.lineAmount, currency)}</td></tr>)}
          <tr className="subtotal"><td colSpan={3}>{totalLabel}</td><td>{money(total, currency)}</td></tr>
        </tbody>
      </table>
    </div>
  )
}

function CashBoxModal({ companies, periodYear, periodMonth, onClose }: { companies: CompanyOption[]; periodYear: number; periodMonth: number; onClose: () => void }) {
  const today = new Date().toISOString().slice(0, 10)
  const [companyId, setCompanyId] = useState(companies[0]?.companyId ?? '')
  const [expenseCompanyId, setExpenseCompanyId] = useState(companies[0]?.companyId ?? '')
  const [requestNumber, setRequestNumber] = useState('')
  const [administrativeUnit, setAdministrativeUnit] = useState('')
  const [fundResponsible, setFundResponsible] = useState('')
  const [requestDate, setRequestDate] = useState(today)
  const [periodLabel, setPeriodLabel] = useState(`${MONTHS[periodMonth - 1]} ${periodYear}`)
  const [requestType, setRequestType] = useState<'OPENING' | 'REPLENISHMENT' | 'CLOSING'>('REPLENISHMENT')
  const [requestDescription, setRequestDescription] = useState('')
  const [observations, setObservations] = useState('')
  const [expenseYear, setExpenseYear] = useState(periodYear)
  const [expenseMonth, setExpenseMonth] = useState(periodMonth)
  const [areas, setAreas] = useState<CashArea[]>([])
  const [employees, setEmployees] = useState<CashEmployee[]>([])
  const [periods, setPeriods] = useState<CashPeriod[]>([])
  const [available, setAvailable] = useState<CashExpense[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [preview, setPreview] = useState<CashPreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [askClose, setAskClose] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)
  const dirty = Boolean(requestDescription.trim() || observations.trim() || selected.length > 0 || administrativeUnit.trim() || fundResponsible.trim())

  useEffect(() => {
    if (!companyId) return
    void
  apiClient.getJson(`/api/v1/payroll/cash-box/defaults?companyId=${companyId}`).then((body) => {
      if (!isRecord(body)) return
      if (typeof body.requestNumber === 'string') setRequestNumber(body.requestNumber)
      if (typeof body.administrativeUnit === 'string') setAdministrativeUnit(body.administrativeUnit)
      if (typeof body.fundResponsible === 'string') setFundResponsible(body.fundResponsible)
      setAreas(Array.isArray(body.areas) ? body.areas.filter(isCashArea) : [])
      setEmployees(Array.isArray(body.employees) ? body.employees.filter(isCashEmployee) : [])
      const nextPeriods = Array.isArray(body.periods) ? body.periods.filter(isCashPeriod) : []
      setPeriods(nextPeriods)
      const firstPeriod = nextPeriods[0]
      if (firstPeriod && !nextPeriods.some((item) => item.year === expenseYear && item.month === expenseMonth)) {
        setExpenseYear(firstPeriod.year)
        setExpenseMonth(firstPeriod.month)
        setPeriodLabel(firstPeriod.label)
      }
    }).catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tx('No se pudieron cargar los datos del documento.')))
  }, [companyId])

  useEffect(() => {
    if (!expenseCompanyId) return
    let active = true
    setLoading(true)
    setLoadError(null)
    setSelected([])
    setPreview(null)
    void
  apiClient.getJson(`/api/v1/payroll/cash-box/available?companyId=${expenseCompanyId}&year=${expenseYear}&month=${expenseMonth}`).then((body) => {
      if (!active) return
      if (!isRecord(body) || !Array.isArray(body.items)) {
        setAvailable([])
        setLoadError('La consulta de gastos no devolvió un resultado válido.')
        return
      }
      setAvailable(body.items.filter(isCashExpense))
    }).catch((caught: unknown) => {
      if (!active) return
      setAvailable([])
      setLoadError(caught instanceof ApiError ? caught.message : tx('No se pudieron consultar los gastos.'))
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [expenseCompanyId, expenseYear, expenseMonth, reloadTick])

  const selectedRows = available.filter((row) => selected.includes(row.id))
  const totalCents = selectedRows.reduce((sum, row) => sum + (centsOf(row.amount) ?? 0), 0)
  const allSelected = available.length > 0 && available.every((row) => selected.includes(row.id))
  const canExport = selected.length > 0 && totalCents > 0 && companyId === expenseCompanyId && !loading

  function requestClose() {
    if (dirty) setAskClose(true)
    else onClose()
  }

  function toggle(id: string, checked: boolean) {
    setSelected((current) => checked ? [...current.filter((item) => item !== id), id] : current.filter((item) => item !== id))
    setPreview(null)
  }

  function toggleAll(checked: boolean) {
    setSelected(checked ? available.map((row) => row.id) : [])
    setPreview(null)
  }

  function payload() {
    return {
      companyId,
      expenseCompanyId,
      requestNumber,
      administrativeUnit,
      fundResponsible,
      requestDate,
      periodLabel,
      requestType,
      requestDescription,
      expenseYear,
      expenseMonth,
      settlementIds: selected,
      observations: observations.trim() || undefined,
    }
  }

  function validate() {
    const next: Record<string, string> = {}
    if (!companyId) next.companyId = 'Seleccione la empresa.'
    if (!requestNumber.trim()) next.requestNumber = 'Indique el correlativo.'
    if (!administrativeUnit.trim()) next.administrativeUnit = 'Indique la unidad administrativa.'
    if (!fundResponsible.trim()) next.fundResponsible = 'Seleccione el responsable del fondo.'
    if (!requestDate) next.requestDate = 'Indique la fecha.'
    if (!periodLabel.trim()) next.periodLabel = 'Indique el periodo.'
    if (!requestType) next.requestType = 'Seleccione el tipo de solicitud.'
    if (!requestDescription.trim()) next.requestDescription = 'Indique la descripción general del requerimiento.'
    if (companyId !== expenseCompanyId) next.expenseCompanyId = 'La empresa del documento y la de los gastos deben coincidir.'
    if (selected.length === 0) next.selection = 'Seleccione al menos un gasto.'
    setFieldErrors(next)
    return Object.keys(next).length === 0
  }

  async function openPreview() {
    if (!validate()) return
    setBusy(true)
    setError(null)
    try {
      const body = await apiClient.postJson('/api/v1/payroll/cash-box/preview', payload())
      if (!isCashPreview(body))
  throw new Error('invalid')
      setPreview(body)
    } catch (caught) {
      setPreview(null)
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo preparar la vista previa.'))
      if (caught instanceof ApiError && caught.status === 409) setReloadTick((value) => value + 1)
    } finally { setBusy(false) }
  }

  async function exportExcel() {
    if (!validate()) return
    setBusy(true)
    setError(null)
    try {
      const file = await apiClient.postBlob('/api/v1/payroll/cash-box/xlsx', payload())
      saveBlob(file.blob, file.fileName ?? tx('Requerimiento_Caja_Chica_{v0}_{v1}.xlsx', { v0: requestNumber, v1: requestDate }))
      onClose()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo exportar el archivo Excel.'))
      if (caught instanceof ApiError && caught.status === 409) setReloadTick((value) => value + 1)
      setBusy(false)
    }
  }

  return createPortal(
    <div className="hisp-pay">
      <div className="modalback cash-export-back">
        <section className="modal cash-export-modal" role="dialog" aria-modal="true" aria-labelledby="cash-export-title">
          <header className="cash-export-head">
            <div>
              <div className="cash-export-kicker">{tx('GESTIÓN ADMINISTRATIVA · CAJA CHICA')}</div>
              <h1 id="cash-export-title">{tx('Exportar requerimiento de caja chica')}</h1>
              <p>{tx('Completa los datos del formato y selecciona los gastos que se exportarán al documento Excel.')}</p>
            </div>
            <button type="button" className="cash-export-close" aria-label={tx('Cerrar')} onClick={requestClose}>×</button>
          </header>
          <div className="cash-export-body">
            {error ? <p className="alert">{error}</p> : null}
            <div className="cash-section-head"><span>01</span><div><h2>{tx('Datos del documento')}</h2><p>{tx('Información que se imprimirá en el encabezado del Excel institucional.')}</p></div></div>
            <div className="cash-fields">
              <label className="cash-field">{tx('Empresa *')}<select value={companyId} onChange={(event) => { const next = event.target.value; setCompanyId(next); setExpenseCompanyId(next) }}>{companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}</select>{fieldErrors.companyId ? <span className="field-error">{fieldErrors.companyId}</span> : null}</label>
              <label className="cash-field">{tx('N.º correlativo *')}<input value={requestNumber} onChange={(event) => setRequestNumber(event.target.value)} />{fieldErrors.requestNumber ? <span className="field-error">{fieldErrors.requestNumber}</span> : null}</label>
              <label className="cash-field span2">{tx('Unidad administrativa *')}{areas.length > 0 ? <select value={administrativeUnit} onChange={(event) => setAdministrativeUnit(event.target.value)}><option value="">{tx('Seleccionar unidad...')}</option>{administrativeUnit && !areas.some((area) => area.name === administrativeUnit) ? <option value={administrativeUnit}>{administrativeUnit}</option> : null}{areas.map((area) => <option key={area.id} value={area.name}>{area.name}</option>)}</select> : <input value={administrativeUnit} onChange={(event) => setAdministrativeUnit(event.target.value)} />}{fieldErrors.administrativeUnit ? <span className="field-error">{fieldErrors.administrativeUnit}</span> : null}</label>
              <label className="cash-field span2">{tx('Responsable de fondo de caja chica *')}<select value={fundResponsible} onChange={(event) => setFundResponsible(event.target.value)}><option value="">{tx('Seleccionar responsable...')}</option>{fundResponsible && !employees.some((employee) => employee.fullName === fundResponsible) ? <option value={fundResponsible}>{fundResponsible}</option> : null}{employees.map((employee) => <option key={employee.id} value={employee.fullName}>{employee.fullName}{employee.jobTitle ? ` · ${employee.jobTitle}` : ''}</option>)}</select>{fieldErrors.fundResponsible ? <span className="field-error">{fieldErrors.fundResponsible}</span> : null}</label>
              <label className="cash-field">{tx('Fecha *')}<input type="date" value={requestDate} onChange={(event) => setRequestDate(event.target.value)} />{fieldErrors.requestDate ? <span className="field-error">{fieldErrors.requestDate}</span> : null}</label>
              <label className="cash-field">{tx('Periodo *')}<select value={periodLabel} onChange={(event) => setPeriodLabel(event.target.value)}>{periodLabel && !periods.some((item) => item.label === periodLabel) ? <option value={periodLabel}>{periodLabel}</option> : null}{periods.map((item) => <option key={`${item.year}-${item.month}`} value={item.label}>{item.label}</option>)}{periods.length === 0 ? <option value={`${MONTHS[periodMonth - 1]} ${periodYear}`}>{MONTHS[periodMonth - 1]} {periodYear}</option> : null}</select>{fieldErrors.periodLabel ? <span className="field-error">{fieldErrors.periodLabel}</span> : null}</label>
              <label className="cash-field span2">{tx('Tipo de solicitud *')}<select value={requestType} onChange={(event) => setRequestType(event.target.value as 'OPENING' | 'REPLENISHMENT' | 'CLOSING')}><option value="OPENING">{tx('Apertura de caja chica')}</option><option value="REPLENISHMENT">{tx('Reposición de caja chica')}</option><option value="CLOSING">{tx('Cierre de caja chica')}</option></select></label>
            </div>
            <div className="cash-rule" />
            <div className="cash-section-head"><span>02</span><div><h2>{tx('Relación de gastos a exportar')}</h2><p>{tx('Selecciona los gastos registrados que aparecerán en el formato Excel.')}</p></div></div>
            <div className="cash-desc"><label>{tx('DESCRIPCIÓN GENERAL DEL REQUERIMIENTO *')}</label><input value={requestDescription} onChange={(event) => setRequestDescription(event.target.value)} placeholder={tx('Ej. Segundo requerimiento de marzo - movilidad y materiales')} />{fieldErrors.requestDescription ? <span className="field-error">{fieldErrors.requestDescription}</span> : null}</div>
            <div className="cash-filterbar">
              <label className="cash-field">{tx('Empresa de los gastos')}<select value={expenseCompanyId} onChange={(event) => setExpenseCompanyId(event.target.value)}>{companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}</select>{fieldErrors.expenseCompanyId ? <span className="field-error">{fieldErrors.expenseCompanyId}</span> : null}</label>
              <label className="cash-field">{tx('Periodo de gastos')}<select value={`${expenseYear}-${expenseMonth}`} onChange={(event) => { const [year, month] = event.target.value.split('-'); setExpenseYear(Number(year)); setExpenseMonth(Number(month)) }}>{periods.length === 0 ? <option value={`${expenseYear}-${expenseMonth}`}>{MONTHS[expenseMonth - 1]} {expenseYear}</option> : null}{periods.map((item) => <option key={`${item.year}-${item.month}`} value={`${item.year}-${item.month}`}>{item.label}</option>)}</select></label>
              <div className={`cash-loaded${loadError ? ' error' : ''}`}><i />{loading ? tx('Consultando gastos…') : loadError ? tx('Error de consulta') : available.length > 0 ? tx('Gastos disponibles cargados') : tx('Sin gastos disponibles')}</div>
            </div>
            <div className="cash-expense-head"><div><h3>{tx('Gastos registrados')}</h3><p>{tx('Marca los gastos que deseas incorporar al requerimiento.')}</p></div><span>{selected.length} seleccionado{selected.length === 1 ? '' : 's'} {'para exportar'}</span></div>
            {fieldErrors.selection ? <p className="alert">{fieldErrors.selection}</p> : null}
            <div className="cash-table-wrap">
              {loadError ? <div className="cash-empty"><strong>{tx('No se pudo consultar los gastos')}</strong>{loadError}<button type="button" className="btn" onClick={() => setReloadTick((value) => value + 1)}>{tx('Reintentar')}</button></div> : null}
              {!loadError && !loading && available.length === 0 ? <div className="cash-empty"><strong>{tx('No hay gastos disponibles')}</strong>{tx('No hay gastos disponibles para la empresa y periodo seleccionados.')}</div> : null}
              {!loadError && available.length > 0 ? (
                <table className="cash-export-table">
                  <colgroup><col style={{ width: '4%' }} /><col style={{ width: '5%' }} /><col style={{ width: '19%' }} /><col style={{ width: '12%' }} /><col style={{ width: '29%' }} /><col style={{ width: '14%' }} /><col style={{ width: '17%' }} /></colgroup>
                  <thead><tr><th><input type="checkbox" checked={allSelected} onChange={(event) => toggleAll(event.target.checked)} aria-label={tx('Seleccionar todos')} /></th><th>{tx('N.º')}</th><th>{tx('TIPO DE GASTO')}</th><th>{'PERIODO'}</th><th>{'DETALLE'}</th><th>{tx('N.º DOC.')}</th><th>{tx('MONTO (S/)')}</th></tr></thead>
                  <tbody>
                    {available.map((row, index) => (
                      <tr key={row.id}>
                        <td><input type="checkbox" checked={selected.includes(row.id)} onChange={(event) => toggle(row.id, event.target.checked)} /></td>
                        <td>{index + 1}</td>
                        <td className="cash-type">{row.expenseType}</td>
                        <td className="cash-period">{row.period}</td>
                        <td className="cash-detail">{row.detail}</td>
                        <td className="cash-doc">{row.documentNumber || '—'}</td>
                        <td className="cash-amount">{institutionalAmount(row.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
              {!loadError && available.length > 0 ? <div className="cash-table-meta"><span>{available.length} gasto{available.length === 1 ? '' : 's'} encontrado{available.length === 1 ? '' : 's'}</span><span>{tx('Solo se incluirán los gastos seleccionados')}</span></div> : null}
            </div>
            <div className="cash-total"><span>{tx('MONTO TOTAL A EXPORTAR')}</span><small>{'S/'}</small><strong>{institutionalAmountFromCents(totalCents)}</strong></div>
            <label className="cash-field cash-notes">{tx('Observaciones adicionales')}<textarea value={observations} onChange={(event) => setObservations(event.target.value)} placeholder={tx('Notas o aclaraciones para la solicitud...')} /></label>
          </div>
          <footer className="cash-export-foot">
            <button type="button" className="btn" onClick={requestClose}>{tx('Cancelar')}</button>
            <button type="button" className="btn" disabled={busy} onClick={() => void
  openPreview()}>{tx('Vista previa')}</button>
            <button type="button" className="btn primary" disabled={busy || !canExport} onClick={() => void
  exportExcel()}>{tx('↓ Exportar Excel')}</button>
          </footer>
        </section>
      </div>
      {preview ? (
        <div className="modalback cash-preview-back" onClick={() => setPreview(null)}>
          <section className="cash-preview-sheet" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="cash-export-close dark" aria-label={tx('Cerrar vista previa')} onClick={() => setPreview(null)}>×</button>
            <p className="cash-preview-company">{preview.companyName}</p>
            <h2>{tx('REQUERIMIENTO DE CAJA CHICA')}</h2>
            <div className="cash-preview-legend">{tx('SOLICITUD DE')} {requestTypeLabel(preview.requestType)} {tx('DE CAJA CHICA NRO.')} {preview.requestNumber}</div>
            <div className="cash-preview-grid">
              <div><b>{tx('Unidad Administrativa')}</b><span>{preview.administrativeUnit}</span></div>
              <div><b>{tx('Monto total')}</b><span>{'S/'} {institutionalAmount(preview.totalAmount)}</span></div>
              <div><b>{tx('Responsable de fondo de caja chica')}</b><span>{preview.fundResponsible}</span></div>
              <div><b>{tx('Fecha')}</b><span>{formatDate(preview.requestDate)}</span></div>
              <div><b>{tx('Periodo')}</b><span>{preview.periodLabel}</span></div>
            </div>
            <div className="cash-preview-legend">{tx('RELACIÓN DE GASTOS A EFECTUAR')}</div>
            <div className="cash-preview-gold">{preview.requestDescription}</div>
            <table>
              <thead><tr><th>{tx('N°')}</th><th>{tx('TIPO DE GASTO')}</th><th>{'PERIODO'}</th><th>{'DETALLE'}</th><th>{tx('N° DE DOC.')}</th><th>MONTO</th></tr></thead>
              <tbody>
                {preview.items.map((item, index) => <tr key={`${item.detail}-${index}`}><td>{index + 1}</td><td>{item.expenseType}</td><td>{item.period}</td><td>{item.detail}</td><td>{item.documentNumber || '—'}</td><td>{'S/'} {institutionalAmount(item.amount)}</td></tr>)}
                <tr className="cash-preview-total"><td colSpan={5}>TOTAL</td><td>{'S/'} {institutionalAmount(preview.totalAmount)}</td></tr>
              </tbody>
            </table>
          </section>
        </div>
      ) : null}
      {askClose ? (
        <div className="modalback cash-confirm-back">
          <section className="cash-confirm">
            <h3>{tx('Descartar exportación')}</h3>
            <p>{tx('Hay datos o gastos seleccionados. Si cierra el formulario se perderá la edición local.')}</p>
            <div>
              <button type="button" className="btn" onClick={() => setAskClose(false)}>{tx('Seguir editando')}</button>
              <button type="button" className="btn primary" onClick={onClose}>{tx('Descartar')}</button>
            </div>
          </section>
        </div>
      ) : null}
    </div>,
    document.body,
  )
}

function calc(earnings: Line[], deductions: Line[]) {
  const sum = (lines: Line[]) => lines.reduce((total, line) => total + (Number(line.lineAmount) || 0), 0)
  const earn = Math.round(sum(earnings) * 100) / 100
  const ded = Math.round(sum(deductions) * 100) / 100
  return { earnings: earn.toFixed(2), deductions: ded.toFixed(2), net: (Math.round((earn - ded) * 100) / 100).toFixed(2) }
}
function filled(line: Line) { return Boolean(line.description.trim() || line.lineAmount.trim()) }
function fromConcept(item: Concept): Line {
  return { description: item.description, quantity: item.quantity ?? '', unit: item.unit ?? '', unitAmount: item.unitAmount ?? '', lineAmount: item.lineAmount }
}
function yearOptions(current: number) {
  return Array.from({ length: 7 }, (_, index) => current - 5 + index)
}
function rateMissingNote(employeeId: string, profile: WorkerProfile | null) {
  if (!employeeId)
  return tx('Seleccione un trabajador para calcular las tarifas.')
  if (!profile)
  return tx('Cargando datos laborales del trabajador.')
  const missing: string[] = []
  if (!profile.salaryAmount) missing.push('remuneración')
  if (!profile.salaryCurrency) missing.push('moneda de la remuneración')
  if (!profile.hasSchedule) missing.push('jornada u horario')
  else if (!profile.scheduleDays.some((day) => day.working && day.shifts.length > 0)) missing.push('días laborables con turnos')
  if (missing.length === 1)
  return tx('Falta {v0}.', { v0: missing[0] })
  if (missing.length > 1)
  return tx('Faltan {v0} y {v1}.', { v0: missing.slice(0, -1).join(', '), v1: missing[missing.length - 1] })
  return (profile.ratesNote || tx('Faltan datos de jornada o remuneración.')).replace(/^No disponible:\s*/i, '')
}
function money(amount: string, currency: string) {
  const value = Number(amount || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (currency === 'USD')
  return tx('US$ {v0}', { v0: value })
  if (currency === 'PEN')
  return tx('S/ {v0}', { v0: value })
  return `${currency} ${value}`
}
function formatBuckets(rows: Array<{ currency: string; earnings: string; deductions: string; net: string }>, key: 'earnings' | 'deductions' | 'net') {
  if (rows.length === 0)
  return tx('S/ 0.00')
  return rows.map((row) => money(row[key], row.currency)).join(' · ')
}
function paidPending(rows: Array<{ paid: number; pending: number }>) {
  const paid = rows.reduce((sum, row) => sum + row.paid, 0)
  const pending = rows.reduce((sum, row) => sum + row.pending, 0)
  return tx('{v0} pagados · {v1} pendientes', { v0: paid, v1: pending })
}
function modalityLabel(value: string) {
  if (value === 'BIWEEKLY')
  return tx('Quincenal')
  if (value === 'DAILY')
  return tx('Por día')
  if (value === 'HOURLY')
  return tx('Por hora')
  if (value === 'SPECIAL')
  return tx('Especial')
  return tx('Mensual')
}
function statusLabel(value: string) {
  if (value === 'PAID')
  return tx('Pagado')
  if (value === 'DRAFT')
  return tx('Borrador')
  if (value === 'VOID')
  return tx('Anulado')
  return tx('Pendiente')
}
function formatDate(value: string | null) {
  if (!value)
  return '—'
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}
function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }
function isList(value: unknown): value is { items: Settlement[]; total: number; chips: { all: number; pending: number; paid: number; draft: number } } {
  return isRecord(value) && Array.isArray(value.items) && typeof value.total === 'number' && isRecord(value.chips)
}
function isIndicators(value: unknown): value is { people: number; currencies: Array<{ currency: string; earnings: string; deductions: string; net: string; paid: number; pending: number }> } {
  return isRecord(value) && typeof value.people === 'number' && Array.isArray(value.currencies)
}
function isDetail(value: unknown): value is Detail { return isRecord(value) && typeof value.id === 'string' && typeof value.updatedAt === 'string' && Array.isArray(value.earnings) && Array.isArray(value.deductions) }
function isWorker(value: unknown): value is WorkerOption { return isRecord(value) && typeof value.id === 'string' && typeof value.fullName === 'string' }
function isProfile(value: unknown): value is WorkerProfile { return isRecord(value) && typeof value.id === 'string' && typeof value.fullName === 'string' && Array.isArray(value.scheduleDays) }
function initials(name: string) { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') }
function isCashExpense(value: unknown): value is CashExpense {
  return isRecord(value) && typeof value.id === 'string' && typeof value.amount === 'string' && typeof value.detail === 'string' && typeof value.expenseType === 'string' && typeof value.period === 'string'
}
function isCashArea(value: unknown): value is CashArea { return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string' }
function isCashEmployee(value: unknown): value is CashEmployee { return isRecord(value) && typeof value.id === 'string' && typeof value.fullName === 'string' }
function isCashPeriod(value: unknown): value is CashPeriod { return isRecord(value) && typeof value.year === 'number' && typeof value.month === 'number' && typeof value.label === 'string' }
function isCashPreview(value: unknown): value is CashPreview {
  return isRecord(value) && typeof value.totalAmount === 'string' && typeof value.requestNumber === 'string' && Array.isArray(value.items)
}
function centsOf(amount: string) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim())
  if (!match)
  return null
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}
function institutionalAmount(amount: string) {
  const cents = centsOf(amount)
  return cents == null ? '0.00' : institutionalAmountFromCents(cents)
}
function institutionalAmountFromCents(cents: number) {
  const whole = Math.floor(Math.max(0, cents) / 100)
  const frac = String(Math.max(0, cents) % 100).padStart(2, '0')
  return `${whole.toLocaleString('en-US')}.${frac}`
}
function requestTypeLabel(value: CashPreview['requestType']) {
  if (value === 'OPENING')
  return 'APERTURA'
  if (value === 'CLOSING')
  return 'CIERRE'
  return tx('REPOSICIÓN')
}
