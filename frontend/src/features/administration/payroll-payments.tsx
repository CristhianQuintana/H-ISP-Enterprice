import { useEffect, useMemo, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import './payroll-payments.css'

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
}
interface Line { description: string; quantity: string; unit: string; unitAmount: string; lineAmount: string }
interface CashItem { settlementId: string; expenseType: string; periodLabel: string; detail: string; documentNumber: string; amount: string }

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

export function PayrollPayments({ companies, canManage, exportTick, createTick }: {
  companies: CompanyOption[]
  canManage: boolean
  exportTick: number
  createTick: number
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

  useEffect(() => { if (exportTick > 0) setExportOpen(true) }, [exportTick])
  useEffect(() => { if (createTick > 0) { setEditing(null); setFormOpen(true) } }, [createTick])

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
    void Promise.all([
      apiClient.getJson(`/api/v1/payroll/settlements?${params}`),
      apiClient.getJson(`/api/v1/payroll/indicators?${indicators}`),
    ]).then(([list, summary]) => {
      if (!active) return
      if (!isList(list) || !isIndicators(summary)) { setError('La respuesta de control de pagos no es válida.'); return }
      setRows(list.items)
      setTotal(list.total)
      setChips(list.chips)
      setIndicators(summary)
      setError(null)
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof ApiError ? caught.message : 'No se pudo cargar el control de pagos.')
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
      setError(caught instanceof ApiError ? caught.message : 'No se pudo abrir la liquidación.')
    }
  }

  async function openEdit(id: string) {
    try {
      const body = await apiClient.getJson(`/api/v1/payroll/settlements/${id}`)
      if (isDetail(body)) { setEditing(body); setFormOpen(true) }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo editar la liquidación.')
    }
  }

  async function downloadPdf(id: string, code: string) {
    try {
      const blob = await apiClient.getBlob(`/api/v1/payroll/settlements/${id}/pdf`)
      saveBlob(blob, `${code}.pdf`)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo generar el PDF.')
    }
  }

  return (
    <div className="hisp-pay">
      {error ? <p className="alert" role="alert">{error}</p> : null}
      <section className="metrics">
        <article className="metric"><label>Personal con pagos registrados</label><strong>{indicators.people}</strong><small>En el periodo seleccionado</small></article>
        <article className="metric green"><label>Total de haberes</label><strong>{formatBuckets(moneyNote, 'earnings')}</strong><small>Antes de descuentos</small></article>
        <article className="metric gold"><label>Total de descuentos</label><strong>{formatBuckets(moneyNote, 'deductions')}</strong><small>Descuentos y retenciones</small></article>
        <article className="metric purple"><label>Total neto a pagar</label><strong>{formatBuckets(moneyNote, 'net')}</strong><small>{paidPending(moneyNote)}</small></article>
      </section>
      <section className="panel">
        <div className="toolbar">
          <label className="search"><input value={search} placeholder="Buscar por trabajador, DNI, cargo o empresa..." onChange={(event) => setSearch(event.target.value)} /></label>
          <select aria-label="Empresa" value={companyId} onChange={(event) => { setCompanyId(event.target.value); setPage(1) }}>
            <option value="">Todas las empresas</option>
            {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
          </select>
          <select aria-label="Estado" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
            <option value="">Todos los estados</option>
            <option value="PENDING">Pendiente</option>
            <option value="PAID">Pagado</option>
            <option value="DRAFT">Borrador</option>
          </select>
          <select aria-label="Modalidad" value={periodType} onChange={(event) => { setPeriodType(event.target.value); setPage(1) }}>
            <option value="">Todas las modalidades</option>
            <option value="MONTHLY">Mensual</option>
            <option value="BIWEEKLY">Quincenal</option>
            <option value="DAILY">Por día</option>
            <option value="HOURLY">Por hora</option>
            <option value="SPECIAL">Especial</option>
          </select>
          <div className="columns-wrap">
            <button type="button" className="btn" onClick={() => setColumnsOpen((open) => !open)}>Columnas</button>
            {columnsOpen ? (
              <div className="columns-menu">
                {COLUMNS.map((column) => (
                  <label key={column.key}><input type="checkbox" checked={columns[column.key]} onChange={() => setColumns((current) => ({ ...current, [column.key]: !current[column.key] }))} />{column.label}</label>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <div className="period">
          <strong>Periodo de pago</strong>
          <select aria-label="Mes" value={periodMonth} onChange={(event) => { setPeriodMonth(Number(event.target.value)); setPage(1) }}>
            {MONTHS.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
          </select>
          <select aria-label="Año" value={periodYear} onChange={(event) => { setPeriodYear(Number(event.target.value)); setPage(1) }}>
            {yearOptions(now.getFullYear()).map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
          <span>{MONTHS[periodMonth - 1]} {periodYear}</span>
        </div>
        <div className="chips">
          <button type="button" className={`chip${status === '' ? ' active' : ''}`} onClick={() => { setStatus(''); setPage(1) }}>Todos {chips.all}</button>
          <button type="button" className={`chip${status === 'PENDING' ? ' active' : ''}`} onClick={() => { setStatus('PENDING'); setPage(1) }}>Pendientes {chips.pending}</button>
          <button type="button" className={`chip${status === 'PAID' ? ' active' : ''}`} onClick={() => { setStatus('PAID'); setPage(1) }}>Pagados {chips.paid}</button>
          <button type="button" className={`chip${status === 'DRAFT' ? ' active' : ''}`} onClick={() => { setStatus('DRAFT'); setPage(1) }}>Borradores {chips.draft}</button>
        </div>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                {columns.worker ? <th>Trabajador</th> : null}
                {columns.company ? <th>Empresa / cargo</th> : null}
                {columns.modality ? <th>Modalidad</th> : null}
                {columns.earnings ? <th>Haberes</th> : null}
                {columns.deductions ? <th>Descuentos</th> : null}
                {columns.net ? <th>Neto a pagar</th> : null}
                {columns.date ? <th>Fecha de pago</th> : null}
                {columns.status ? <th>Estado</th> : null}
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? <tr><td colSpan={9} className="empty">Cargando liquidaciones…</td></tr> : null}
              {!loading && rows.length === 0 ? <tr><td colSpan={9} className="empty">No hay liquidaciones para los filtros seleccionados.</td></tr> : null}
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
                    <button type="button" className="iconbtn" onClick={() => void openDetail(row.id)}>Ver</button>
                    {canManage && (row.status === 'DRAFT' || row.status === 'PENDING') ? <button type="button" className="iconbtn" onClick={() => void openEdit(row.id)}>Editar</button> : null}
                    <button type="button" className="iconbtn" onClick={() => void downloadPdf(row.id, row.code)}>PDF</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <div className="page-info">Mostrando {from}–{to} de {total} registros</div>
          <div className="page-controls">
            <label>Filas por página
              <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}>
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
              </select>
            </label>
            <button type="button" className="btn small" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Anterior</button>
            <span className="page-number">{page} / {pages}</span>
            <button type="button" className="btn small" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>Siguiente</button>
          </div>
        </div>
      </section>
      {exportOpen ? (
        <ExportModal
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
          onPdf={() => void downloadPdf(detail.id, detail.code)}
          onPaid={async (paidOn) => {
            await apiClient.postJson(`/api/v1/payroll/settlements/${detail.id}/pay`, { paidOn })
            const body = await apiClient.getJson(`/api/v1/payroll/settlements/${detail.id}`)
            if (isDetail(body)) setDetail(body)
            setReload((value) => value + 1)
          }}
        />
      ) : null}
      {cashOpen ? <CashBoxModal companies={companies} periodYear={periodYear} periodMonth={periodMonth} onClose={() => setCashOpen(false)} /> : null}
    </div>
  )
}

function ExportModal({ onClose, onPersonnel, onCash }: { onClose: () => void; onPersonnel: () => Promise<void>; onCash: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="modalback"><div className="modal" style={{ width: 'min(650px,100%)' }}>
      <div className="modalhead"><div><b>Exportar información</b><div className="hint">Selecciona el documento que deseas generar.</div></div><button type="button" className="close" onClick={onClose}>×</button></div>
      <div className="modalbody">
        {error ? <p className="alert">{error}</p> : null}
        <div className="export-options">
          <button type="button" className="export-option" disabled={busy} onClick={() => { setBusy(true); void onPersonnel().catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'No se pudo exportar el personal.')).finally(() => setBusy(false)) }}>
            <span className="export-icon">▤</span><span><b>Lista de todo el personal</b><small>Exporta la tabla completa del directorio de personal con sus datos y estado.</small></span><span className="export-arrow">↓</span>
          </button>
          <button type="button" className="export-option" onClick={onCash}>
            <span className="export-icon gold">S/</span><span><b>Requerimiento de caja chica</b><small>Genera el formato de solicitud con relación de gastos, detalle y monto total.</small></span><span className="export-arrow">↓</span>
          </button>
        </div>
      </div>
      <div className="modalfoot"><button type="button" className="btn" onClick={onClose}>Cancelar</button></div>
    </div></div>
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
  const [companyId, setCompanyId] = useState(editing?.companyId ?? companies[0]?.companyId ?? '')
  const [periodType, setPeriodType] = useState(editing?.periodType ?? 'MONTHLY')
  const [periodHalf, setPeriodHalf] = useState(editing?.periodHalf ?? 'FIRST')
  const [year, setYear] = useState(editing?.periodYear ?? periodYear)
  const [month, setMonth] = useState(editing?.periodMonth ?? periodMonth)
  const [admission, setAdmission] = useState(editing?.admissionDate ?? '')
  const [paymentDate, setPaymentDate] = useState(editing?.paymentDate ?? '')
  const [currency, setCurrency] = useState(editing?.currency ?? 'PEN')
  const [schedule, setSchedule] = useState(editing?.workSchedule ?? '')
  const [dailyRate, setDailyRate] = useState(editing?.dailyRate ?? '')
  const [hourlyRate, setHourlyRate] = useState(editing?.hourlyRate ?? '')
  const [observations, setObservations] = useState(editing?.observations ?? '')
  const [complementary, setComplementary] = useState(editing?.complementary ?? false)
  const [justification, setJustification] = useState(editing?.justification ?? '')
  const [earnings, setEarnings] = useState<Line[]>(editing?.earnings.length ? editing.earnings.map(fromConcept) : [EMPTY_LINE()])
  const [deductions, setDeductions] = useState<Line[]>(editing?.deductions.length ? editing.deductions.map(fromConcept) : [EMPTY_LINE()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const selected = workers.find((item) => item.id === employeeId)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams()
      if (companyId) params.set('companyId', companyId)
      if (query.trim()) params.set('q', query.trim())
      void apiClient.getJson(`/api/v1/payroll/employees?${params}`).then((body) => {
        if (Array.isArray(body)) setWorkers(body.filter(isWorker))
      }).catch(() => setWorkers([]))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [companyId, query])

  function pick(id: string) {
    setEmployeeId(id)
    const worker = workers.find((item) => item.id === id)
    if (!worker) return
    setCompanyId(worker.companyId)
    setAdmission(worker.employmentStartDate ?? '')
    setSchedule(worker.schedule ?? '')
    if (worker.salaryCurrency === 'PEN' || worker.salaryCurrency === 'USD') setCurrency(worker.salaryCurrency)
    if (worker.salaryAmount && earnings.every((line) => !line.description && !line.lineAmount)) {
      setEarnings([{ description: 'Sueldo', quantity: '1', unit: 'mes', unitAmount: worker.salaryAmount, lineAmount: worker.salaryAmount }])
    }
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
      dailyRate: dailyRate || undefined,
      hourlyRate: hourlyRate || undefined,
      observations: observations || undefined,
      complementary,
      justification: justification || undefined,
      status,
      concepts: [
        ...earnings.filter(filled).map((line) => ({ conceptType: 'EARNING', ...line })),
        ...deductions.filter(filled).map((line) => ({ conceptType: 'DEDUCTION', ...line })),
      ],
    }
    try {
      if (editing) await apiClient.patchJson(`/api/v1/payroll/settlements/${editing.id}`, payload)
      else await apiClient.postJson('/api/v1/payroll/settlements', payload)
      onSaved()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo guardar la liquidación.')
      setBusy(false)
    }
  }

  return (
    <div className="modalback"><div className="modal">
      <div className="modalhead"><div><b>{editing ? 'Editar liquidación' : 'Registrar liquidación'}</b><div className="hint">Registra los haberes, descuentos y datos del pago del trabajador.</div></div><button type="button" className="close" onClick={onClose}>×</button></div>
      <div className="modalbody">
        {error ? <p className="alert">{error}</p> : null}
        <div className="formgrid">
          <label className="field w2">Trabajador *<input value={query} placeholder="Buscar por nombre o DNI" disabled={Boolean(editing)} onChange={(event) => setQuery(event.target.value)} />
            <select value={employeeId} disabled={Boolean(editing)} onChange={(event) => pick(event.target.value)}>
              <option value="">Seleccionar personal...</option>
              {editing && !workers.some((worker) => worker.id === editing.employeeId) ? <option value={editing.employeeId}>{editing.employeeName} · {editing.documentType} {editing.documentNumber}</option> : null}
              {workers.map((worker) => <option key={worker.id} value={worker.id}>{worker.fullName} · {worker.documentType} {worker.documentNumber}</option>)}
            </select>
            {fieldErrors.employeeId ? <span className="field-error">{fieldErrors.employeeId}</span> : null}
          </label>
          <label className="field">Empresa *<select value={companyId} disabled={Boolean(editing)} onChange={(event) => { setCompanyId(event.target.value); setEmployeeId('') }}>{companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}</select>{fieldErrors.companyId ? <span className="field-error">{fieldErrors.companyId}</span> : null}</label>
          <label className="field">Modalidad *<select value={periodType} onChange={(event) => setPeriodType(event.target.value)}><option value="MONTHLY">Mensual</option><option value="BIWEEKLY">Quincenal</option><option value="DAILY">Por día</option><option value="HOURLY">Por hora</option><option value="SPECIAL">Especial</option></select></label>
          <label className="field">Periodo *<input type="month" value={`${year}-${String(month).padStart(2, '0')}`} onChange={(event) => { const [nextYear, nextMonth] = event.target.value.split('-'); setYear(Number(nextYear)); setMonth(Number(nextMonth)) }} /></label>
          {periodType === 'BIWEEKLY' ? <label className="field">Quincena<select value={periodHalf} onChange={(event) => setPeriodHalf(event.target.value)}><option value="FIRST">Del 1 al 15</option><option value="SECOND">Del 16 al último día</option></select></label> : null}
          <label className="field">Fecha de ingreso<input type="date" value={admission} readOnly={!canManage} onChange={(event) => setAdmission(event.target.value)} /></label>
          <label className="field">Fecha de pago<input type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} /></label>
          <label className="field">Moneda<select value={currency} onChange={(event) => setCurrency(event.target.value)}><option value="PEN">Soles (PEN)</option><option value="USD">Dólares (USD)</option></select></label>
          <label className="field w2">Horario / jornada<input value={schedule} onChange={(event) => setSchedule(event.target.value)} placeholder="Ej. L-V 8:00–13:00 / 14:30–18:30" /></label>
          <label className="field">Tarifa por día<input value={dailyRate} onChange={(event) => setDailyRate(event.target.value)} placeholder="0.00" /></label>
          <label className="field">Tarifa por hora<input value={hourlyRate} onChange={(event) => setHourlyRate(event.target.value)} placeholder="0.00" /></label>
        </div>
        {selected ? <div className="notice">{selected.fullName} · {selected.jobTitle}{selected.areaName ? ` · ${selected.areaName}` : ''}</div> : <div className="notice">Los conceptos se agregan según corresponda al trabajador. Se pueden incluir varios haberes y descuentos.</div>}
        {fieldErrors.earnings ? <p className="alert">{fieldErrors.earnings}</p> : null}
        <div className="two">
          <LineEditor title="Haberes" lines={earnings} onChange={setEarnings} addLabel="＋ Agregar haber" />
          <LineEditor title="Descuentos" lines={deductions} onChange={setDeductions} addLabel="＋ Agregar descuento" />
        </div>
        <div className="totals"><span>Total haberes <b>{money(totals.earnings, currency)}</b></span><span>Total descuentos <b>{money(totals.deductions, currency)}</b></span><span>Neto a pagar <b>{money(totals.net, currency)}</b></span></div>
        <label className="field w4">Observaciones<textarea value={observations} onChange={(event) => setObservations(event.target.value)} placeholder="Notas de la liquidación, incidencias o acuerdos..." /></label>
        <label className="check"><input type="checkbox" checked={complementary} onChange={(event) => setComplementary(event.target.checked)} /> Pago complementario</label>
        {complementary ? <label className="field">Justificación<input value={justification} onChange={(event) => setJustification(event.target.value)} />{fieldErrors.justification ? <span className="field-error">{fieldErrors.justification}</span> : null}</label> : null}
      </div>
      <div className="modalfoot">
        <button type="button" className="btn" onClick={onClose}>Cancelar</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void save('DRAFT')}>Guardar borrador</button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => void save('PENDING')}>{busy ? 'Guardando…' : 'Registrar liquidación'}</button>
      </div>
    </div></div>
  )
}

function LineEditor({ title, lines, onChange, addLabel }: { title: string; lines: Line[]; onChange: (lines: Line[]) => void; addLabel: string }) {
  function update(index: number, patch: Partial<Line>) {
    onChange(lines.map((line, current) => {
      if (current !== index) return line
      const next = { ...line, ...patch }
      if ((patch.quantity !== undefined || patch.unitAmount !== undefined) && next.quantity && next.unitAmount) {
        const amount = Number(next.quantity) * Number(next.unitAmount)
        if (Number.isFinite(amount)) next.lineAmount = amount.toFixed(2)
      }
      return next
    }))
  }
  return (
    <div>
      <div className="sectiontitle">{title}</div>
      <table className="lineitems">
        <thead><tr><th>Concepto</th><th>Cantidad</th><th>Unidad</th><th>Tarifa</th><th>Importe</th><th></th></tr></thead>
        <tbody>
          {lines.map((line, index) => (
            <tr key={index}>
              <td><input value={line.description} onChange={(event) => update(index, { description: event.target.value })} /></td>
              <td><input value={line.quantity} onChange={(event) => update(index, { quantity: event.target.value })} /></td>
              <td><input value={line.unit} placeholder="día, hora..." onChange={(event) => update(index, { unit: event.target.value })} /></td>
              <td><input value={line.unitAmount} placeholder="Tarifa" onChange={(event) => update(index, { unitAmount: event.target.value })} /></td>
              <td><input value={line.lineAmount} onChange={(event) => update(index, { lineAmount: event.target.value })} /></td>
              <td><button type="button" className="iconbtn" onClick={() => onChange(lines.filter((_, current) => current !== index))}>Eliminar</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="btn small" onClick={() => onChange([...lines, EMPTY_LINE()])}>{addLabel}</button>
    </div>
  )
}

function DetailModal({ detail, canManage, onClose, onPdf, onPaid }: { detail: Detail; canManage: boolean; onClose: () => void; onPdf: () => void; onPaid: (paidOn: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paidOn, setPaidOn] = useState(detail.paymentDate ?? new Date().toISOString().slice(0, 10))
  return (
    <div className="modalback"><div className="modal detail-modal">
      <div className="modalhead"><div><b>Liquidación de sueldo</b><div className="hint">{detail.periodLabel} · Liquidación individual</div></div><button type="button" className="close" onClick={onClose}>×</button></div>
      <div className="modalbody">
        {error ? <p className="alert">{error}</p> : null}
        <div className="liquidation-head"><div><div className="eyebrow">H-ISP · GESTIÓN DE PERSONAL</div><h2>LIQUIDACIÓN DE SUELDO</h2><div className="hint">Comprobante detallado de liquidación individual</div></div><div className="doc-number">{detail.code}</div></div>
        <div className="detail-grid">
          <div className="panel detail-card"><div className="sectiontitle">Datos del trabajador y periodo</div><div className="detail-pairs">
            <div><label>Trabajador</label><b>{detail.employeeName}</b></div>
            <div><label>DNI</label><b>{detail.documentNumber || 'No registrado'}</b></div>
            <div><label>Empresa</label><b>{detail.companyName}</b></div>
            <div><label>Área / cargo</label><b>{[detail.areaName, detail.jobTitle].filter(Boolean).join(' / ') || 'No registrado'}</b></div>
            <div><label>Fecha de ingreso</label><b>{formatDate(detail.admissionDate)}</b></div>
            <div><label>Periodo liquidado</label><b>{detail.periodLabel}</b></div>
            <div><label>Fecha de pago</label><b>{formatDate(detail.paidOn || detail.paymentDate)}</b></div>
            <div><label>Modalidad</label><b>{modalityLabel(detail.periodType)}</b></div>
            <div className="wide"><label>Horario de trabajo</label><b>{detail.workSchedule || 'No registrado'}</b></div>
            <div><label>Rango</label><b>{formatDate(detail.periodStart)} – {formatDate(detail.periodEnd)}</b></div>
            <div><label>Moneda</label><b>{detail.currency === 'USD' ? 'Dólares (USD)' : 'Soles (PEN)'}</b></div>
          </div></div>
          <div className="panel detail-card"><div className="sectiontitle">Resumen de liquidación</div>
            <div className="summaryline"><span>Total haberes</span><b>{money(detail.totalEarnings, detail.currency)}</b></div>
            <div className="summaryline"><span>Total descuentos</span><b>{money(detail.totalDeductions, detail.currency)}</b></div>
            <div className="summaryline total"><span>TOTAL NETO A PAGAR</span><span>{money(detail.netAmount, detail.currency)}</span></div>
            <span className={`status ${detail.status.toLowerCase()}`}>{statusLabel(detail.status)}</span>
          </div>
        </div>
        <div className="detail-grid">
          <ConceptTable title="Detalle de haberes" rows={detail.earnings} total={detail.totalEarnings} currency={detail.currency} totalLabel="TOTAL HABERES" />
          <ConceptTable title="Detalle de descuentos" rows={detail.deductions} total={detail.totalDeductions} currency={detail.currency} totalLabel="TOTAL DESCUENTOS" />
        </div>
        <div className="panel detail-card"><div className="sectiontitle">Observaciones y constancia</div>
          <p className="detail-note">{detail.observations || 'No registrado'}</p>
          {detail.justification ? <p className="detail-note">Justificación: {detail.justification}</p> : null}
          <div className="signatures"><div><span>____________________________</span><b>V.º B.º Administración</b></div><div><span>____________________________</span><b>Firma del trabajador</b></div></div>
        </div>
      </div>
      <div className="modalfoot">
        {canManage && detail.status === 'PENDING' ? (
          <>
            <label className="field">Fecha efectiva<input type="date" value={paidOn} onChange={(event) => setPaidOn(event.target.value)} /></label>
            <button type="button" className="btn" disabled={busy || !paidOn} onClick={() => { setBusy(true); void onPaid(paidOn).catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'No se pudo confirmar el pago.')).finally(() => setBusy(false)) }}>Marcar como pagado</button>
          </>
        ) : null}
        <button type="button" className="btn" onClick={onClose}>Cerrar</button>
        <button type="button" className="btn primary" onClick={onPdf}>↓ Exportar liquidación PDF</button>
      </div>
    </div></div>
  )
}

function ConceptTable({ title, rows, total, currency, totalLabel }: { title: string; rows: Concept[]; total: string; currency: string; totalLabel: string }) {
  return (
    <div className="panel detail-card"><div className="sectiontitle">{title}</div>
      <table className="detail-table"><thead><tr><th>N.º</th><th>Concepto</th><th>Cantidad / base</th><th>Importe</th></tr></thead>
        <tbody>
          {rows.map((row, index) => <tr key={`${row.description}-${index}`}><td>{index + 1}</td><td>{row.description}</td><td>{row.base}</td><td>{money(row.lineAmount, currency)}</td></tr>)}
          <tr className="subtotal"><td colSpan={3}>{totalLabel}</td><td>{money(total, currency)}</td></tr>
        </tbody>
      </table>
    </div>
  )
}

function CashBoxModal({ companies, periodYear, periodMonth, onClose }: { companies: CompanyOption[]; periodYear: number; periodMonth: number; onClose: () => void }) {
  const [companyId, setCompanyId] = useState(companies[0]?.companyId ?? '')
  const [requestNumber, setRequestNumber] = useState('')
  const [administrativeUnit, setAdministrativeUnit] = useState('')
  const [fundResponsible, setFundResponsible] = useState('')
  const [requestDate, setRequestDate] = useState(new Date().toISOString().slice(0, 10))
  const [periodLabel, setPeriodLabel] = useState(`${periodYear}-${String(periodMonth).padStart(2, '0')}`)
  const [requestDescription, setRequestDescription] = useState('')
  const [available, setAvailable] = useState<Settlement[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [items, setItems] = useState<CashItem[]>([])
  const [preview, setPreview] = useState<null | { totalAmount: string; items: CashItem[]; requestNumber: string }>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!companyId) return
    void apiClient.getJson(`/api/v1/payroll/cash-box/defaults?companyId=${companyId}`).then((body) => {
      if (!isRecord(body)) return
      if (typeof body.requestNumber === 'string') setRequestNumber(body.requestNumber)
      if (typeof body.administrativeUnit === 'string') setAdministrativeUnit(body.administrativeUnit)
      if (typeof body.fundResponsible === 'string') setFundResponsible(body.fundResponsible)
    }).catch(() => undefined)
    void loadPeriodSettlements(companyId, periodYear, periodMonth).then(setAvailable).catch(() => setAvailable([]))
  }, [companyId, periodYear, periodMonth])

  function toggle(row: Settlement, checked: boolean) {
    setSelected((current) => checked ? [...current, row.id] : current.filter((id) => id !== row.id))
    setItems((current) => checked
      ? [...current, { settlementId: row.id, expenseType: 'RECIBO X HONORARIOS', periodLabel: `${MONTHS[row.periodMonth - 1]} ${row.periodYear}`, detail: row.employeeName, documentNumber: '', amount: row.netAmount }]
      : current.filter((item) => item.settlementId !== row.id))
    setPreview(null)
  }

  function payload() {
    return { companyId, requestNumber, administrativeUnit, fundResponsible, requestDate, periodLabel, requestDescription, items }
  }

  async function review() {
    setBusy(true)
    setError(null)
    try {
      const body = await apiClient.postJson('/api/v1/payroll/cash-box/preview', payload())
      if (isRecord(body) && typeof body.totalAmount === 'string' && Array.isArray(body.items)) {
        setPreview({ totalAmount: body.totalAmount, requestNumber: typeof body.requestNumber === 'string' ? body.requestNumber : requestNumber, items: body.items.filter(isCashItem) })
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo revisar el requerimiento.')
    } finally { setBusy(false) }
  }

  async function download() {
    setBusy(true)
    setError(null)
    try {
      const created = await apiClient.postJson('/api/v1/payroll/cash-box', payload())
      if (!isRecord(created) || typeof created.id !== 'string') throw new Error('invalid')
      const blob = await apiClient.getBlob(`/api/v1/payroll/cash-box/${created.id}/xlsx`)
      saveBlob(blob, `requerimiento_caja_chica_${requestNumber || 'solicitud'}.xlsx`)
      onClose()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo generar el requerimiento.')
      setBusy(false)
    }
  }

  return (
    <div className="modalback"><div className="modal detail-modal">
      <div className="modalhead"><div><b>Requerimiento de caja chica</b><div className="hint">Revise el formato institucional antes de descargar el archivo Excel.</div></div><button type="button" className="close" onClick={onClose}>×</button></div>
      <div className="modalbody">
        {error ? <p className="alert">{error}</p> : null}
        <div className="formgrid">
          <label className="field">Empresa<select value={companyId} onChange={(event) => setCompanyId(event.target.value)}>{companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}</select></label>
          <label className="field">N° correlativo<input value={requestNumber} onChange={(event) => setRequestNumber(event.target.value)} /></label>
          <label className="field w2">Unidad administrativa<input value={administrativeUnit} onChange={(event) => setAdministrativeUnit(event.target.value)} /></label>
          <label className="field w2">Responsable de fondo<input value={fundResponsible} onChange={(event) => setFundResponsible(event.target.value)} /></label>
          <label className="field">Fecha<input type="date" value={requestDate} onChange={(event) => setRequestDate(event.target.value)} /></label>
          <label className="field">Periodo<input value={periodLabel} onChange={(event) => setPeriodLabel(event.target.value)} /></label>
          <label className="field w4">Descripción del requerimiento<input value={requestDescription} onChange={(event) => setRequestDescription(event.target.value)} placeholder="Ej. Pago de honorarios del periodo" /></label>
        </div>
        <div className="sectiontitle">Liquidaciones a incluir</div>
        <div className="cash-list">
          {available.length === 0 ? <p className="hint">No hay liquidaciones pendientes o pagadas en el periodo.</p> : available.map((row) => (
            <label key={row.id}><input type="checkbox" checked={selected.includes(row.id)} onChange={(event) => toggle(row, event.target.checked)} /> {row.employeeName} · {money(row.netAmount, row.currency)} · {statusLabel(row.status)}</label>
          ))}
        </div>
        {items.map((item, index) => (
          <div className="formgrid" key={item.settlementId}>
            <label className="field">Tipo de gasto<input value={item.expenseType} onChange={(event) => setItems((current) => current.map((row, currentIndex) => currentIndex === index ? { ...row, expenseType: event.target.value } : row))} /></label>
            <label className="field">Detalle<input value={item.detail} onChange={(event) => setItems((current) => current.map((row, currentIndex) => currentIndex === index ? { ...row, detail: event.target.value } : row))} /></label>
            <label className="field">N° de doc.<input value={item.documentNumber} onChange={(event) => setItems((current) => current.map((row, currentIndex) => currentIndex === index ? { ...row, documentNumber: event.target.value } : row))} /></label>
            <label className="field">Monto<input value={item.amount} onChange={(event) => setItems((current) => current.map((row, currentIndex) => currentIndex === index ? { ...row, amount: event.target.value } : row))} /></label>
          </div>
        ))}
        {preview ? (
          <div className="cash-preview">
            <h3>REQUERIMIENTO DE CAJA CHICA</h3>
            <p>SOLICITUD DE APERTURA, REPOSICIÓN Y CIERRE DE CAJA CHICA NRO. {preview.requestNumber}</p>
            <p>{administrativeUnit} · {fundResponsible} · {requestDate} · {periodLabel}</p>
            <p>{requestDescription}</p>
            <table><thead><tr><th>N°</th><th>TIPO DE GASTO</th><th>PERIODO</th><th>DETALLE</th><th>N° DE DOC.</th><th>MONTO</th></tr></thead>
              <tbody>
                {preview.items.map((item, index) => <tr key={`${item.detail}-${index}`}><td>{index + 1}</td><td>{item.expenseType}</td><td>{item.periodLabel}</td><td>{item.detail}</td><td>{item.documentNumber}</td><td>{item.amount}</td></tr>)}
                <tr><td colSpan={5}>TOTAL</td><td>{preview.totalAmount}</td></tr>
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
      <div className="modalfoot">
        <button type="button" className="btn" onClick={onClose}>Cancelar</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void review()}>Revisar requerimiento</button>
        <button type="button" className="btn primary" disabled={busy || !preview} onClick={() => void download()}>Descargar Excel</button>
      </div>
    </div></div>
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
function money(amount: string, currency: string) {
  const value = Number(amount || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return currency === 'USD' ? `US$ ${value}` : `S/ ${value}`
}
function formatBuckets(rows: Array<{ currency: string; earnings: string; deductions: string; net: string }>, key: 'earnings' | 'deductions' | 'net') {
  if (rows.length === 0) return 'S/ 0.00'
  return rows.map((row) => money(row[key], row.currency)).join(' · ')
}
function paidPending(rows: Array<{ paid: number; pending: number }>) {
  const paid = rows.reduce((sum, row) => sum + row.paid, 0)
  const pending = rows.reduce((sum, row) => sum + row.pending, 0)
  return `${paid} pagados · ${pending} pendientes`
}
function modalityLabel(value: string) {
  if (value === 'BIWEEKLY') return 'Quincenal'
  if (value === 'DAILY') return 'Por día'
  if (value === 'HOURLY') return 'Por hora'
  if (value === 'SPECIAL') return 'Especial'
  return 'Mensual'
}
function statusLabel(value: string) {
  if (value === 'PAID') return 'Pagado'
  if (value === 'DRAFT') return 'Borrador'
  if (value === 'VOID') return 'Anulado'
  return 'Pendiente'
}
function formatDate(value: string | null) {
  if (!value) return '—'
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
function isDetail(value: unknown): value is Detail { return isRecord(value) && typeof value.id === 'string' && Array.isArray(value.earnings) && Array.isArray(value.deductions) }
function isWorker(value: unknown): value is WorkerOption { return isRecord(value) && typeof value.id === 'string' && typeof value.fullName === 'string' }
function isCashItem(value: unknown): value is CashItem {
  return isRecord(value) && typeof value.expenseType === 'string' && typeof value.detail === 'string' && typeof value.amount === 'string'
}
async function loadPeriodSettlements(companyId: string, periodYear: number, periodMonth: number) {
  const items: Settlement[] = []
  let page = 1
  let total = 0
  do {
    const params = new URLSearchParams({ companyId, periodYear: String(periodYear), periodMonth: String(periodMonth), page: String(page), pageSize: '20' })
    const body = await apiClient.getJson(`/api/v1/payroll/settlements?${params}`)
    if (!isList(body)) break
    items.push(...body.items.filter((item) => item.status === 'PENDING' || item.status === 'PAID'))
    total = body.total
    page += 1
  } while ((page - 1) * 20 < total)
  return items
}
