import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import './payroll-settlement-export.css'
import { tx } from '../../shared/i18n/i18n.tsx'

interface CompanyOption { companyId: string; legalName: string }
interface SettlementRow {
  id: string
  code: string
  employeeId: string
  employeeName: string
  documentType: string
  documentNumber: string
  companyName: string
  jobTitle: string
  currency: string
  totalEarnings: string
  totalDeductions: string
  netAmount: string
  status: string
  reviewStatus: 'READY' | 'REVIEW' | 'DRAFT'
  periodYear: number
  periodMonth: number
}
interface Concept { description: string; quantity: string | null; unit: string | null; unitAmount: string | null; lineAmount: string }
interface Detail extends SettlementRow {
  companyId: string
  periodType: string
  periodHalf: string | null
  periodLabel: string
  admissionDate: string | null
  paymentDate: string | null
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
interface PeriodOption { year: number; month: number; label: string }
interface Line { description: string; quantity: string; unit: string; unitAmount: string; lineAmount: string }

export function ExportCenterModal({ companies, canManage, onClose, onPersonnel, onCash }: {
  companies: CompanyOption[]
  canManage: boolean
  onClose: () => void
  onPersonnel: () => Promise<void>
  onCash: () => void
}) {
  const [view, setView] = useState<'menu' | 'settlements'>('menu')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return createPortal(
    <div className="hisp-pay">
      <div className="modalback export-center-back">
        <section className={`modal export-center-modal${view === 'settlements' ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="export-center-title">
          <header className="export-center-top">
            <div className="export-center-brand">
              <span className="export-center-mark" aria-hidden="true"><ExportGlyph name={view === 'menu' ? 'download' : 'payroll'} /></span>
              <div>
                <div className="export-center-eyebrow">{tx('PERSONAL / CONTROL DE PAGOS')}</div>
                <h1 id="export-center-title">{view === 'menu' ? tx('Exportar información') : tx('Liquidaciones de personal')}</h1>
                <div className="export-center-sub">{view === 'menu' ? tx('Selecciona el documento que deseas generar.') : tx('Revisión individual y exportación en formato institucional.')}</div>
              </div>
            </div>
            <button type="button" className="export-center-close" aria-label={tx('Cerrar')} onClick={onClose}>×</button>
          </header>
          {view === 'menu' ? (
            <>
              <div className="export-center-content">
                {error ? <p className="alert">{error}</p> : null}
                <div className="export-center-intro">
                  <div>
                    <h2>{tx('Centro de exportaciones')}</h2>
                    <p>{tx('Genera documentos institucionales a partir de información registrada en el sistema.')}</p>
                  </div>
                  <span className="export-center-tag">{tx('3 FORMATOS DISPONIBLES')}</span>
                </div>
                <div className="export-center-options">
                  <button type="button" className="export-center-option personnel" disabled={busy} onClick={() => { setBusy(true); void
  onPersonnel().catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tx('No se pudo exportar el personal.'))).finally(() => setBusy(false)) }}>
                    <div className="export-center-option-head"><span className="export-center-glyph"><ExportGlyph name="people" /></span><span className="export-center-arrow">↓</span></div>
                    <h3>{tx('Lista de todo el personal')}</h3>
                    <p>{tx('Exporta el directorio completo con datos laborales, empresa, cargo y estado.')}</p>
                    <div className="export-center-meta"><span>{tx('Excel (.xlsx)')}</span><span>{tx('Directorio')}</span></div>
                  </button>
                  <button type="button" className="export-center-option cash" onClick={onCash}>
                    <div className="export-center-option-head"><span className="export-center-glyph"><ExportGlyph name="cash" /></span><span className="export-center-arrow">↓</span></div>
                    <h3>{tx('Requerimiento de caja chica')}</h3>
                    <p>{tx('Selecciona gastos registrados y genera el formato institucional con detalle y monto total.')}</p>
                    <div className="export-center-meta"><span>{tx('Excel institucional')}</span><span>{tx('Gastos seleccionados')}</span></div>
                  </button>
                  <button type="button" className="export-center-option featured settlements" onClick={() => setView('settlements')}>
                    <div className="export-center-option-head"><span className="export-center-glyph"><ExportGlyph name="payroll" /></span><span className="export-center-arrow">→</span></div>
                    <h3>{tx('Liquidaciones de personal')}</h3>
                    <p>{tx('Revisa y edita la liquidación individual de cada trabajador antes de exportarla con el formato institucional.')}</p>
                    <div className="export-center-meta"><span>{tx('Por trabajador')}</span><span>{tx('Revisión y edición')}</span><span>{tx('Excel (.xlsx)')}</span></div>
                  </button>
                </div>
              </div>
              <footer className="export-center-foot"><button type="button" className="btn" onClick={onClose}>{tx('Cancelar')}</button></footer>
            </>
          ) : (
            <SettlementsExportView companies={companies} canManage={canManage} onBack={() => setView('menu')} />
          )}
        </section>
      </div>
    </div>,
    document.body,
  )
}

function SettlementsExportView({ companies, canManage, onBack }: { companies: CompanyOption[]; canManage: boolean; onBack: () => void }) {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [companyId, setCompanyId] = useState(companies.length === 1 ? (companies[0]?.companyId ?? '') : '')
  const [periods, setPeriods] = useState<PeriodOption[]>([])
  const [periodKey, setPeriodKey] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [rows, setRows] = useState<SettlementRow[]>([])
  const [total, setTotal] = useState(0)
  const [indicators, setIndicators] = useState({ people: 0, settlements: 0, ready: 0, review: 0, currencies: [] as Array<{ currency: string; net: string }> })
  const [selected, setSelected] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [editor, setEditor] = useState<{ id: string; mode: 'review' | 'edit' } | null>(null)
  const [exporting, setExporting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [askBack, setAskBack] = useState(false)
  const queryRef = useRef(query)

  useEffect(() => {
    queryRef.current = query
  }, [query])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = search.trim()
      if (queryRef.current === next) return
      setQuery(next)
      setPage(1)
      setSelected([])
    }, 350)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const params = companyId ? `?companyId=${companyId}` : ''
    void
  apiClient.getJson(`/api/v1/payroll/settlement-periods${params}`).then((body) => {
      const next = Array.isArray(body) ? body.filter(isPeriod) : []
      setPeriods(next)
      setPeriodKey((current) => current && next.some((item) => `${item.year}-${item.month}` === current) ? current : next[0] ? `${next[0].year}-${next[0].month}` : '')
    }).catch(() => setPeriods([]))
  }, [companyId])

  useEffect(() => {
    if (!periodKey) { setRows([]); setTotal(0); setLoading(false); return }
    const [year, month] = periodKey.split('-')
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), periodYear: year ?? '', periodMonth: month ?? '' })
    const summary = new URLSearchParams({ periodYear: year ?? '', periodMonth: month ?? '' })
    if (query) { params.set('q', query); summary.set('q', query) }
    if (companyId) { params.set('companyId', companyId); summary.set('companyId', companyId) }
    let active = true
    setLoading(true)
    void
  Promise.all([
      apiClient.getJson(`/api/v1/payroll/settlements?${params}`),
      apiClient.getJson(`/api/v1/payroll/indicators?${summary}`),
    ]).then(([list, stats]) => {
      if (!active) return
      if (!isList(list) || !isIndicators(stats)) { setError(tx('La consulta de liquidaciones no es válida.')); return }
      setRows(list.items)
      setTotal(list.total)
      setIndicators(stats)
      setError(null)
    }).catch((caught: unknown) => {
      if (active) { setRows([]); setError(caught instanceof ApiError ? caught.message : tx('No se pudieron consultar las liquidaciones.')) }
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [query, companyId, periodKey, page, pageSize, reload])

  const pages = Math.max(1, Math.ceil(total / pageSize))
  const pageIds = rows.map((row) => row.id)
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.includes(id))
  const netLabel = indicators.currencies.length === 0 ? tx('S/ 0.00') : indicators.currencies.map((item) => money(item.net, item.currency)).join(' · ')

  function toggle(id: string, checked: boolean) {
    setSelected((current) => checked ? [...new Set([...current, id])] : current.filter((item) => item !== id))
  }

  async function selectFiltered() {
    if (!periodKey) return
    const [year, month] = periodKey.split('-')
    const ids: string[] = []
    let current = 1
    let last = 1
    do {
      const params = new URLSearchParams({ page: String(current), pageSize: '20', periodYear: year ?? '', periodMonth: month ?? '' })
      if (query) params.set('q', query)
      if (companyId) params.set('companyId', companyId)
      const body = await apiClient.getJson(`/api/v1/payroll/settlements?${params}`)
      if (!isList(body)) break
      ids.push(...body.items.map((row) => row.id))
      last = Math.max(1, Math.ceil(body.total / 20))
      current += 1
    } while (current <= last)
    setSelected(ids)
  }

  async function exportSelected() {
    if (selected.length === 0 || exporting) return
    setExporting(true)
    setError(null)
    try {
      const file = await apiClient.postBlob('/api/v1/payroll/settlements-export/xlsx', { settlementIds: selected })
      saveBlob(file.blob, file.fileName ?? 'Liquidaciones_Personal.xlsx')
      setNotice(tx('Archivo generado: {v0}', { v0: file.fileName ?? 'Liquidaciones_Personal.xlsx' }))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo exportar las liquidaciones.'))
    } finally { setExporting(false) }
  }

  return (
    <div className="export-center-content">
      <div className="liq-toolbar">
        <div>
          <button type="button" className="liq-back" onClick={() => selected.length ? setAskBack(true) : onBack()}>{tx('← Volver a exportaciones')}</button>
          <h2>{tx('Liquidaciones de personal')}</h2>
          <p>{tx('Consulta las liquidaciones del periodo, revisa cada trabajador y corrige los datos antes de exportar.')}</p>
        </div>
        <span className="export-center-tag">{tx('FORMATO INSTITUCIONAL')}</span>
      </div>
      <div className="liq-filters">
        <label className="liq-filter-search"><span>{tx('Buscar')}</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={tx('Buscar trabajador o DNI...')} aria-label={tx('Buscar trabajador o DNI')} /></label>
        <label><span>{tx('Empresa')}</span><select value={companyId} onChange={(event) => { setCompanyId(event.target.value); setSelected([]); setPage(1) }} aria-label={tx('Empresa')}>
          {companies.length > 1 ? <option value="">{tx('Todas las empresas autorizadas')}</option> : null}
          {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
        </select></label>
        <label><span>{tx('Periodo')}</span><select value={periodKey} onChange={(event) => { setPeriodKey(event.target.value); setSelected([]); setPage(1) }} aria-label={tx('Periodo')}>
          {periods.length === 0 ? <option value="">{tx('Sin periodos con liquidaciones')}</option> : null}
          {periods.map((item) => <option key={`${item.year}-${item.month}`} value={`${item.year}-${item.month}`}>{capitalize(item.label)}</option>)}
        </select></label>
        <button type="button" className="btn liq-refresh" onClick={() => setReload((value) => value + 1)}>{tx('↻ Actualizar')}</button>
      </div>
      {error ? <p className="alert">{error} <button type="button" className="btn small" onClick={() => setReload((value) => value + 1)}>{tx('Reintentar')}</button></p> : null}
      {notice ? <p className="liq-notice">{notice}</p> : null}
      <div className="liq-stats">
        <div className="liq-stat"><span>{tx('Trabajadores del periodo')}</span><strong>{loading ? '—' : indicators.people}</strong></div>
        <div className="liq-stat ready"><span>{tx('Listas para exportar')}</span><strong>{loading ? '—' : indicators.ready}</strong></div>
        <div className="liq-stat review"><span>{tx('Por revisar')}</span><strong>{loading ? '—' : indicators.review}</strong></div>
        <div className="liq-stat net"><span>{tx('Total neto del periodo')}</span><strong>{loading ? '—' : netLabel}</strong></div>
      </div>
      <p className="liq-help">{tx('Trabajadores del periodo cuenta personas únicas. Una persona puede tener más de una liquidación por modalidad o pago complementario. La selección se conserva al cambiar de página.')}</p>
      <div className="liq-table-wrap">
        {loading ? <div className="liq-skeleton">{tx('Cargando liquidaciones…')}</div> : null}
        {!loading && !error && rows.length === 0 ? (
          <div className="liq-empty">
            <span className="liq-empty-icon" aria-hidden="true"><ExportGlyph name="payroll" /></span>
            <strong>{query ? tx('Sin coincidencias') : tx('Sin liquidaciones en este periodo')}</strong>
            <p>{query ? tx('No se encontraron trabajadores con esos criterios.') : tx('No existen liquidaciones para la empresa y periodo seleccionados.')}</p>
            {query ? <button type="button" className="btn small" onClick={() => setSearch('')}>{tx('Limpiar búsqueda')}</button> : null}
          </div>
        ) : null}
        {!loading && rows.length > 0 ? (
          <table className="liq-table">
            <thead><tr><th><input type="checkbox" checked={allPageSelected} onChange={(event) => setSelected((current) => event.target.checked ? [...new Set([...current, ...pageIds])] : current.filter((id) => !pageIds.includes(id)))} aria-label={tx('Seleccionar página actual')} /></th><th>{'TRABAJADOR'}</th><th>{tx('EMPRESA / CARGO')}</th><th>{'HABERES'}</th><th>{'DESCUENTOS'}</th><th>{tx('NETO A PAGAR')}</th><th>{'ESTADO'}</th><th>{'ACCIONES'}</th></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={selected.includes(row.id) ? 'selected' : ''}>
                  <td><input type="checkbox" checked={selected.includes(row.id)} onChange={(event) => toggle(row.id, event.target.checked)} aria-label={tx('Seleccionar {v0}', { v0: row.employeeName })} /></td>
                  <td><div className="liq-person"><span className="liq-avatar">{initials(row.employeeName)}</span><div><div className="name">{row.employeeName}</div><div className="small">{row.documentNumber ? `${row.documentType} ${row.documentNumber}` : tx('DNI no registrado')}</div></div></div></td>
                  <td><div className="liq-company">{row.companyName}</div><div className="small">{row.jobTitle}</div></td>
                  <td className="liq-amount">{money(row.totalEarnings, row.currency)}</td>
                  <td className="liq-amount">{money(row.totalDeductions, row.currency)}</td>
                  <td className="liq-amount net"><b>{money(row.netAmount, row.currency)}</b></td>
                  <td><span className={`liq-status ${row.reviewStatus.toLowerCase()}`}>{statusText(row)}</span></td>
                  <td><div className="actions"><button type="button" className="mini" onClick={() => setEditor({ id: row.id, mode: 'review' })}>{tx('Revisar')}</button>{canManage && (row.status === 'DRAFT' || row.status === 'PENDING') ? <button type="button" className="mini edit" onClick={() => setEditor({ id: row.id, mode: 'edit' })}>{tx('Editar')}</button> : null}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        <div className="liq-table-bottom">
          <span>{total} {tx('liquidaciones · página')} {page} / {pages}</span>
          <span>
            <button type="button" className="btn small" onClick={() => void
  selectFiltered()}>{tx('Seleccionar todos los resultados filtrados')}</button>
            {' '}
            <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }} aria-label={tx('Filas por página')}><option value={5}>5</option><option value={10}>10</option><option value={20}>20</option></select>
            <button type="button" className="btn small" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>{tx('Anterior')}</button>
            <button type="button" className="btn small" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>{tx('Siguiente')}</button>
          </span>
        </div>
      </div>
      <div className="liq-exportbar">
        <div>
          <span>{tx('SELECCIÓN PARA EXPORTACIÓN')}</span>
          <strong>{selected.length} liquidacion{selected.length === 1 ? '' : 'es'} seleccionada{selected.length === 1 ? '' : 's'}</strong>
        </div>
        <button type="button" className="btn primary liq-export-btn" disabled={selected.length === 0 || exporting} onClick={() => void
  exportSelected()}>{exporting ? tx('Exportando…') : tx('↓ Exportar liquidaciones seleccionadas')}</button>
      </div>
      {editor ? <SettlementReviewModal id={editor.id} mode={editor.mode} canManage={canManage} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); setReload((value) => value + 1); setNotice(tx('Cambios guardados.')) }} /> : null}
      {askBack ? <ConfirmBox title={tx('Selección pendiente')} body="Hay liquidaciones seleccionadas para exportar. Si vuelve al centro de exportaciones se perderá esa selección local." onCancel={() => setAskBack(false)} onConfirm={() => { setAskBack(false); onBack() }} /> : null}
    </div>
  )
}

function SettlementReviewModal({ id, mode, canManage, onClose, onSaved }: { id: string; mode: 'review' | 'edit'; canManage: boolean; onClose: () => void; onSaved: () => void }) {
  const editable = mode === 'edit' && canManage
  const [detail, setDetail] = useState<Detail | null>(null)
  const [earnings, setEarnings] = useState<Line[]>([])
  const [deductions, setDeductions] = useState<Line[]>([])
  const [observations, setObservations] = useState('')
  const [paymentDate, setPaymentDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(false)
  const [askClose, setAskClose] = useState(false)
  const dirty = Boolean(detail && (observations !== (detail.observations ?? '') || paymentDate !== (detail.paymentDate ?? '') || JSON.stringify(earnings) !== JSON.stringify(detail.earnings.map(fromConcept)) || JSON.stringify(deductions) !== JSON.stringify(detail.deductions.map(fromConcept))))

  useEffect(() => {
    void
  apiClient.getJson(`/api/v1/payroll/settlements/${id}`).then((body) => {
      if (!isDetail(body)) { setError(tx('La liquidación no es válida.')); return }
      setDetail(body)
      setEarnings(body.earnings.map(fromConcept))
      setDeductions(body.deductions.map(fromConcept))
      setObservations(body.observations ?? '')
      setPaymentDate(body.paymentDate ?? '')
    }).catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tx('No se pudo abrir la liquidación.')))
  }, [id])

  const totals = calc(earnings, deductions)

  async function save() {
    if (!detail || !editable) return
    setBusy(true)
    setError(null)
    try {
      await apiClient.patchJson(`/api/v1/payroll/settlements/${detail.id}`, {
        companyId: detail.companyId,
        employeeId: detail.employeeId,
        periodType: detail.periodType,
        periodYear: detail.periodYear,
        periodMonth: detail.periodMonth,
        ...(detail.periodType === 'BIWEEKLY' && detail.periodHalf ? { periodHalf: detail.periodHalf } : {}),
        admissionDate: detail.admissionDate || undefined,
        paymentDate: paymentDate || undefined,
        currency: detail.currency,
        workSchedule: detail.workSchedule || undefined,
        observations: observations || undefined,
        complementary: detail.complementary,
        justification: detail.justification || undefined,
        status: detail.status === 'DRAFT' ? 'DRAFT' : 'PENDING',
        expectedUpdatedAt: detail.updatedAt,
        concepts: [
          ...earnings.filter(filled).map((line) => ({ conceptType: 'EARNING', ...line })),
          ...deductions.filter(filled).map((line) => ({ conceptType: 'DEDUCTION', ...line })),
        ],
      })
      onSaved()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar la liquidación.'))
      setBusy(false)
    }
  }

  function openPreview() {
    if (!detail) return
    setPreview(true)
  }

  return (
    <div className="modalback liq-editor-back">
      <section className="liq-editor-card">
        <div className="liq-editor-head"><div><b>{tx('Revisar liquidación')}</b><div className="small">{tx('Verifica y edita los conceptos antes de exportar.')}</div></div><button type="button" className="export-center-close" aria-label={tx('Cerrar revisión')} onClick={() => dirty ? setAskClose(true) : onClose()}>×</button></div>
        <div className="liq-editor-body">
          {error ? <p className="alert">{error}</p> : null}
          {detail ? (
            <>
              <div className="liq-banner"><div><div className="export-center-eyebrow">{tx('LIQUIDACIÓN INDIVIDUAL')}</div><b>{detail.employeeName}</b><div className="small">{tx('Periodo:')} {detail.periodLabel} {tx('· Empresa:')} {detail.companyName}</div></div><span className={`liq-status ${detail.reviewStatus.toLowerCase()}`}>{statusText(detail)}</span></div>
              <div className="liq-fields">
                <label>{tx('Trabajador')}<input value={detail.employeeName} readOnly /></label>
                <label>DNI<input value={detail.documentNumber || tx('DNI no registrado')} readOnly /></label>
                <label>{tx('Empresa')}<input value={detail.companyName} readOnly /></label>
                <label>{tx('Cargo')}<input value={detail.jobTitle} readOnly /></label>
                <label>{tx('Fecha de ingreso')}<input value={detail.admissionDate ?? ''} readOnly /></label>
                <label>{tx('Fecha de pago')}<input type="date" value={paymentDate} readOnly={!editable} onChange={(event) => setPaymentDate(event.target.value)} /></label>
                <label>{tx('Periodo')}<input value={detail.periodLabel} readOnly /></label>
                <label>{tx('Modalidad')}<input value={detail.periodType} readOnly /></label>
                <label>{tx('Horario')}<input value={detail.workSchedule ?? tx('No registrado')} readOnly /></label>
                <label>{tx('Tarifa por día')}<input value={detail.dailyRate ?? tx('No disponible')} readOnly /></label>
                <label>{tx('Tarifa por hora')}<input value={detail.hourlyRate ?? tx('No disponible')} readOnly /></label>
                <label>{tx('Moneda')}<input value={detail.currency} readOnly /></label>
              </div>
              <div className="liq-ledger">
                <ConceptBlock title={tx('Haberes')} lines={earnings} editable={editable} onChange={setEarnings} />
                <ConceptBlock title={tx('Descuentos')} lines={deductions} editable={editable} onChange={setDeductions} />
              </div>
              <div className="liq-totals"><span>{tx('Total haberes')} <strong>{money(totals.earnings, detail.currency)}</strong></span><span>{tx('Total descuentos')} <strong>{money(totals.deductions, detail.currency)}</strong></span><span>{tx('Neto a pagar')} <strong>{money(totals.net, detail.currency)}</strong></span></div>
              <label className="liq-notes">{tx('Notas / observaciones')}<textarea value={observations} readOnly={!editable} onChange={(event) => setObservations(event.target.value)} maxLength={2000} /></label>
            </>
          ) : <p className="hint">{tx('Cargando liquidación…')}</p>}
        </div>
        <div className="liq-editor-foot">
          <button type="button" className="btn" onClick={() => dirty ? setAskClose(true) : onClose()}>{tx('Cancelar')}</button>
          <div>
            <button type="button" className="btn" onClick={openPreview}>{tx('Vista previa')}</button>
            {editable ? <button type="button" className="btn primary" disabled={busy} onClick={() => void
  save()}>{busy ? tx('Guardando…') : tx('Guardar cambios')}</button> : null}
          </div>
        </div>
      </section>
      {preview && detail ? (
        <div className="modalback" onClick={() => setPreview(false)}>
          <section className="liq-preview" onClick={(event) => event.stopPropagation()}>
            <div className="export-center-eyebrow">{tx('GESTIÓN DE PERSONAL')}</div>
            <h3>{tx('LIQUIDACIÓN DE SUELDO')}</h3>
            <p>{detail.code} · {detail.companyName}</p>
            <div className="liq-preview-grid">
              <div><span>{tx('Trabajador')}</span><b>{detail.employeeName}</b></div>
              <div><span>DNI</span><b>{detail.documentNumber || tx('DNI no registrado')}</b></div>
              <div><span>{tx('Cargo')}</span><b>{detail.jobTitle}</b></div>
              <div><span>{tx('Periodo')}</span><b>{detail.periodLabel}</b></div>
              <div><span>{tx('Fecha de ingreso')}</span><b>{detail.admissionDate || tx('No registrado')}</b></div>
              <div><span>{tx('Fecha de pago')}</span><b>{paymentDate || tx('No registrado')}</b></div>
              <div><span>{tx('Modalidad')}</span><b>{detail.periodType}</b></div>
              <div><span>{tx('Moneda')}</span><b>{detail.currency}</b></div>
              <div className="wide"><span>{tx('Jornada')}</span><b>{detail.workSchedule || tx('No registrado')}</b></div>
            </div>
            <h4>{tx('Haberes')}</h4>
            {earnings.filter(filled).map((line, index) => <div className="liq-preview-line" key={`earn-${index}`}><span>{line.description}{line.quantity ? ` · ${line.quantity} ${line.unit}` : ''}</span><b>{money(line.lineAmount, detail.currency)}</b></div>)}
            <div className="liq-preview-line"><span>{tx('Total haberes')}</span><b>{money(totals.earnings, detail.currency)}</b></div>
            <h4>{tx('Descuentos')}</h4>
            {deductions.filter(filled).map((line, index) => <div className="liq-preview-line" key={`ded-${index}`}><span>{line.description}{line.quantity ? ` · ${line.quantity} ${line.unit}` : ''}</span><b>{money(line.lineAmount, detail.currency)}</b></div>)}
            <div className="liq-preview-line"><span>{tx('Total descuentos')}</span><b>{money(totals.deductions, detail.currency)}</b></div>
            <div className="liq-preview-line net"><span>{tx('Neto a pagar')}</span><b>{money(totals.net, detail.currency)}</b></div>
            <p>{tx('Observaciones:')} {observations.trim() || tx('No registrado')}</p>
            <p className="hint">{tx('La vista previa usa los datos actuales del formulario y no guarda cambios.')}</p>
            <button type="button" className="btn" onClick={() => setPreview(false)}>{tx('Cerrar vista previa')}</button>
          </section>
        </div>
      ) : null}
      {askClose ? <ConfirmBox title={tx('Cambios sin guardar')} body="Hay cambios sin guardar. Si cierra la revisión se perderán." onCancel={() => setAskClose(false)} onConfirm={onClose} /> : null}
    </div>
  )
}

function ConceptBlock({ title, lines, editable, onChange }: { title: string; lines: Line[]; editable: boolean; onChange: (lines: Line[]) => void }) {
  function update(index: number, patch: Partial<Line>) {
    onChange(lines.map((line, current) => {
      if (current !== index)
  return line
      const next = { ...line, ...patch }
      if (next.quantity && next.unitAmount) {
        const amount = Number(next.quantity) * Number(next.unitAmount)
        if (Number.isFinite(amount)) next.lineAmount = amount.toFixed(2)
      }
      return next
    }))
  }
  return (
    <section>
      <h4>{title}{editable ? <button type="button" className="btn small" onClick={() => onChange([...lines, { description: '', quantity: '', unit: 'Día', unitAmount: '', lineAmount: '' }])}>{tx('+ Agregar concepto')}</button> : null}</h4>
      {lines.map((line, index) => (
        <div className="liq-line" key={`${title}-${index}`}>
          <input value={line.description} readOnly={!editable} onChange={(event) => update(index, { description: event.target.value })} placeholder={tx('Concepto')} />
          <input value={line.quantity} readOnly={!editable} onChange={(event) => update(index, { quantity: event.target.value })} placeholder={tx('Cantidad')} />
          <select value={line.unit === 'Hora' || line.unit === 'Día' || line.unit === 'Mes' ? line.unit : line.unit || tx('Día')} disabled={!editable} onChange={(event) => update(index, { unit: event.target.value })}><option value="Día">{tx('Día')}</option><option value="Hora">{tx('Hora')}</option><option value="Mes">{tx('Mes')}</option>{line.unit && line.unit !== 'Día' && line.unit !== 'Hora' && line.unit !== 'Mes' ? <option value={line.unit}>{line.unit}</option> : null}</select>
          <input value={line.unitAmount} readOnly={!editable} onChange={(event) => update(index, { unitAmount: event.target.value })} placeholder={tx('Tarifa')} />
          <input value={line.lineAmount} readOnly={!editable} onChange={(event) => update(index, { lineAmount: event.target.value })} placeholder={tx('Importe')} />
          {editable ? <button type="button" className="iconbtn" onClick={() => onChange(lines.filter((_, current) => current !== index))}>{tx('Eliminar')}</button> : null}
        </div>
      ))}
    </section>
  )
}

function ConfirmBox({ title, body, onCancel, onConfirm }: { title: string; body: string; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="modalback cash-confirm-back">
      <section className="cash-confirm">
        <h3>{title}</h3>
        <p>{body}</p>
        <div><button type="button" className="btn" onClick={onCancel}>{tx('Seguir')}</button><button type="button" className="btn primary" onClick={onConfirm}>{tx('Confirmar')}</button></div>
      </section>
    </div>
  )
}

function calc(earnings: Line[], deductions: Line[]) {
  const sum = (lines: Line[]) => lines.reduce((total, line) => total + (Number(line.lineAmount) || 0), 0)
  const earn = Math.round(sum(earnings) * 100) / 100
  const ded = Math.round(sum(deductions) * 100) / 100
  return { earnings: earn.toFixed(2), deductions: ded.toFixed(2), net: (Math.round((earn - ded) * 100) / 100).toFixed(2) }
}
function filled(line: Line) { return Boolean(line.description.trim() || line.lineAmount.trim()) }
function fromConcept(item: Concept): Line { return { description: item.description, quantity: item.quantity ?? '', unit: item.unit ?? '', unitAmount: item.unitAmount ?? '', lineAmount: item.lineAmount } }
function money(amount: string, currency: string) {
  const value = Number(amount || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (currency === 'USD')
  return tx('US$ {v0}', { v0: value })
  if (currency === 'PEN')
  return tx('S/ {v0}', { v0: value })
  return `${currency} ${value}`
}
function initials(name: string) { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') }
function statusText(row: { status: string; reviewStatus: string }) {
  if (row.reviewStatus === 'DRAFT')
  return tx('Borrador')
  if (row.reviewStatus === 'REVIEW')
  return tx('Revisar datos')
  if (row.status === 'PAID')
  return tx('Lista para exportar')
  return tx('Revisada')
}
function capitalize(value: string) { return value.charAt(0).toUpperCase() + value.slice(1) }
function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }
function isPeriod(value: unknown): value is PeriodOption { return isRecord(value) && typeof value.year === 'number' && typeof value.month === 'number' && typeof value.label === 'string' }
function isRow(value: unknown): value is SettlementRow { return isRecord(value) && typeof value.id === 'string' && typeof value.employeeName === 'string' && typeof value.netAmount === 'string' }
function isList(value: unknown): value is { items: SettlementRow[]; total: number } { return isRecord(value) && Array.isArray(value.items) && typeof value.total === 'number' && value.items.every(isRow) }
function isIndicators(value: unknown): value is { people: number; settlements: number; ready: number; review: number; currencies: Array<{ currency: string; net: string }> } {
  return isRecord(value) && typeof value.people === 'number' && typeof value.ready === 'number' && typeof value.review === 'number' && Array.isArray(value.currencies)
}
function isDetail(value: unknown): value is Detail { return isRecord(value) && typeof value.id === 'string' && typeof value.updatedAt === 'string' && Array.isArray(value.earnings) && Array.isArray(value.deductions) }

function ExportGlyph({ name }: { name: 'download' | 'people' | 'cash' | 'payroll' }) {
  if (name === 'people') {
    return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="9" cy="8" r="3" /><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" /><circle cx="17" cy="9" r="2.4" /><path d="M16 14.2c2.2.3 3.8 1.8 4.3 4.3" /></svg>
  }
  if (name === 'cash') {
    return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18" /><circle cx="12" cy="14" r="1.6" /></svg>
  }
  if (name === 'payroll') {
    return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M7 3h8l4 4v14H7z" /><path d="M15 3v4h4" /><path d="M10 12h6M10 16h4" /></svg>
  }
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 4v11" /><path d="M8 11l4 4 4-4" /><path d="M5 19h14" /></svg>
}
