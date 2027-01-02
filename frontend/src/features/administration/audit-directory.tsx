import { useEffect, useRef, useState, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { Workspace } from '../shell/Workspace.tsx'
import './audit-directory.css'
import { platformTimeZone } from '../../shared/platform-clock.ts'
import { tx } from '../../shared/i18n/i18n.tsx'

const PAGE_SIZE = 25
const COLUMN_KEY = 'hisp-audit-columns'
const COLUMNS = [
  ['event', 'Evento'],
  ['id', 'ID de evento'],
  ['actor', 'Usuario / actor'],
  ['email', 'Correo'],
  ['company', 'Empresa'],
  ['module', 'Módulo'],
  ['entity', 'Entidad afectada'],
  ['record', 'Registro relacionado'],
  ['date', 'Fecha y hora'],
  ['ip', 'Dirección IP'],
  ['device', 'Dispositivo / origen'],
  ['severity', 'Severidad'],
  ['result', 'Resultado'],
  ['duration', 'Duración'],
  ['correlation', 'ID de solicitud'],
] as const
const DEFAULT_COLUMNS: ColumnKey[] = ['event', 'id', 'actor', 'company', 'module', 'date', 'ip', 'severity', 'result']
const PERIODS = [
  { code: 'all', label: 'Todo' },
  { code: 'today', label: 'Hoy' },
  { code: '7', label: '7 días' },
  { code: '30', label: '30 días' },
]
type ColumnKey = (typeof COLUMNS)[number][0]

interface AuditRow {
  id: string
  action: string
  title: string
  description: string
  eventTypeName: string
  categoryName: string
  moduleName: string
  entityName: string
  entityId: string | null
  companyName: string | null
  actorName: string | null
  actorEmail: string | null
  createdAt: string
  ipAddress: string | null
  origin: string | null
  correlationId: string | null
  severity: 'info' | 'warning' | 'critical'
  severityName: string
  result: 'success' | 'denied'
  resultName: string
}
interface AuditDetail extends AuditRow { changes: { field: string; before: string; after: string }[]; readOnly: boolean }
interface DirectoryBody {
  items: AuditRow[]
  total: number
  page: number
  pageSize: number
  indicators: { total: number; access: number; administrative: number; critical: number }
  categories: { code: string; name: string; count: number }[]
  companies: { id: string; legalName: string }[]
  eventTypes: { code: string; name: string }[]
}

export function AuditPage() {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [period, setPeriod] = useState('all')
  const [category, setCategory] = useState('all')
  const [eventType, setEventType] = useState('')
  const [severity, setSeverity] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [page, setPage] = useState(0)
  const [columns, setColumns] = useState<ColumnKey[]>(readColumns)
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [directory, setDirectory] = useState<DirectoryBody | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [detail, setDetail] = useState<AuditDetail | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [reload, setReload] = useState(0)
  const columnRef = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(query.trim()); setPage(0) }, 300)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ page: String(page), period, category })
    if (search) params.set('search', search)
    if (eventType) params.set('eventType', eventType)
    if (severity) params.set('severity', severity)
    if (companyId) params.set('companyId', companyId)
    setLoading(true)
    void
  apiClient.getJson(`/api/v1/audit?${params.toString()}`).then((body) => {
      if (!active) return
      if (!isDirectory(body)) { setDirectory(null); setError(tx('No se pudo leer el registro de auditoría.')); return }
      setDirectory(body)
      setError(null)
    }).catch((caught: unknown) => {
      if (!active) return
      setDirectory(null)
      setError(messageOf(caught))
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, search, period, category, eventType, severity, companyId, reload])

  useEffect(() => { localStorage.setItem(COLUMN_KEY, JSON.stringify(columns)) }, [columns])

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (!columnRef.current?.contains(event.target as Node)) setColumnsOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') { setColumnsOpen(false); setDetail(null) }
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onPointer); document.removeEventListener('keydown', onKey) }
  }, [])

  const items = directory?.items ?? []
  const total = directory?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const from = total === 0 ? 0 : safePage * PAGE_SIZE + 1
  const to = Math.min(total, safePage * PAGE_SIZE + items.length)
  const indicators = directory?.indicators
  const visible = (key: ColumnKey) => columns.includes(key)

  function resetFilters(apply: () => void) { apply(); setPage(0) }

  function toggleColumn(key: ColumnKey) {
    if (key === 'event') return
    setColumns((current) => {
      const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
      return next.includes('event') ? next : ['event', ...next]
    })
  }

  async function openDetail(row: AuditRow, source: HTMLElement) {
    opener.current = source
    setDetailError(null)
    setDetail({ ...row, changes: [], readOnly: true })
    try {
      const body = await apiClient.getJson(`/api/v1/audit/${row.id}`)
      if (!isDetail(body))
  throw new Error('detalle')
      setDetail(body)
    } catch (caught) {
      setDetailError(messageOf(caught))
    }
  }

  async function exportRows() {
    setExporting(true)
    setError(null)
    try {
      const params = new URLSearchParams({ period, category })
      if (search) params.set('search', search)
      if (eventType) params.set('eventType', eventType)
      if (severity) params.set('severity', severity)
      if (companyId) params.set('companyId', companyId)
      const { blob, fileName } = await apiClient.getBlobFile(`/api/v1/audit/export?${params.toString()}`)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = fileName ?? 'auditoria.xlsx'
      link.click()
      URL.revokeObjectURL(url)
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setExporting(false)
    }
  }

  return (
    <Workspace title={tx('Auditoría')}>
      <div className="hisp-audit">
        <div className="head">
          <div>
            <div className="eyebrow">{tx('Administración del sistema / Trazabilidad')}</div>
            <h1>{tx('Auditoría')}</h1>
            <p className="lead">{tx('Consulta y supervisa las actividades realizadas en la plataforma. Cada evento registra quién ejecutó la acción, cuándo ocurrió, desde dónde y qué información fue modificada.')}</p>
          </div>
          <button type="button" className="btn" disabled={exporting} onClick={() => void
  exportRows()}><DownloadIcon /> {tx('Exportar registros')}</button>
        </div>
        <section className="metrics" aria-label={tx('Indicadores de auditoría')}>
          <Metric tone="total" label={tx('Eventos registrados')} value={metricValue(indicators?.total, loading, error)} foot="Registros del periodo seleccionado" icon={<ListIcon />} />
          <Metric tone="good" label={tx('Accesos y autenticación')} value={metricValue(indicators?.access, loading, error)} foot="Inicios, cierres y verificaciones" icon={<LoginIcon />} />
          <Metric tone="warn" label={tx('Eventos administrativos')} value={metricValue(indicators?.administrative, loading, error)} foot="Usuarios, empresas y configuración" icon={<GearIcon />} />
          <Metric tone="danger" label={tx('Eventos críticos')} value={metricValue(indicators?.critical, loading, error)} foot="Requieren revisión" icon={<AlertIcon />} />
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>{tx('Actividad por categoría')}</h2>
              <p>{tx('Selecciona una categoría para filtrar el registro de auditoría.')}</p>
            </div>
            <div className="range" role="group" aria-label={tx('Periodo')}>
              {PERIODS.map((item) => (
                <button key={item.code} type="button" className={period === item.code ? 'active' : ''} aria-pressed={period === item.code} onClick={() => resetFilters(() => setPeriod(item.code))}>{tx(item.label)}</button>
              ))}
            </div>
          </div>
          <div className="categories">
            {(directory?.categories ?? []).map((item) => (
              <button key={item.code} type="button" className={`cat${category === item.code ? ' selected' : ''}`} aria-pressed={category === item.code} onClick={() => resetFilters(() => setCategory(item.code))}>
                <span className="cat-icon" aria-hidden="true"><ListIcon /></span>
                <span><strong>{item.count}</strong><small>{item.name}</small></span>
              </button>
            ))}
          </div>
          <div className="filter-area" ref={columnRef}>
            <div className="filters">
              <div className="search">
                <SearchIcon />
                <input className="control" value={query} placeholder={tx('Buscar evento, usuario, IP o entidad...')} aria-label={tx('Buscar evento, usuario, IP o entidad')} onChange={(event) => setQuery(event.target.value)} />
              </div>
              <select className="control" aria-label={tx('Tipo de evento')} value={eventType} onChange={(event) => resetFilters(() => setEventType(event.target.value))}>
                <option value="">{tx('Todos los eventos')}</option>
                {(directory?.eventTypes ?? []).map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
              </select>
              <select className="control" aria-label={tx('Severidad')} value={severity} onChange={(event) => resetFilters(() => setSeverity(event.target.value))}>
                <option value="">{tx('Todas las severidades')}</option>
                <option value="info">{tx('Informativo')}</option>
                <option value="warning">{tx('Advertencia')}</option>
                <option value="critical">{tx('Crítico')}</option>
              </select>
              <select className="control" aria-label={tx('Empresa')} value={companyId} onChange={(event) => resetFilters(() => setCompanyId(event.target.value))}>
                <option value="">{tx('Todas las empresas')}</option>
                {(directory?.companies ?? []).map((company) => <option key={company.id} value={company.id}>{company.legalName}</option>)}
              </select>
              <button type="button" className="btn" aria-expanded={columnsOpen} aria-haspopup="true" onClick={() => setColumnsOpen((open) => !open)}>{tx('Columnas')}</button>
            </div>
            {columnsOpen ? (
              <div className="column-menu" role="group" aria-label={tx('Columnas visibles')}>
                <div className="column-menu-head">
                  <strong>{tx('Columnas visibles')}</strong>
                  <button type="button" className="btn" onClick={() => setColumns([...DEFAULT_COLUMNS])}>{tx('Restablecer')}</button>
                </div>
                <div className="column-options">
                  {COLUMNS.map(([key, label]) => (
                    <label key={key}><input type="checkbox" checked={columns.includes(key)} disabled={key === 'event'} onChange={() => toggleColumn(key)} /> {tx(label)}</label>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          <p className="note">{tx('Puedes elegir las columnas visibles y desplazarte para consultar los campos disponibles. Usa «Ver detalle» para abrir el registro completo.')}</p>
          {error ? <div className="banner error" role="alert">{error} <button type="button" className="btn" onClick={() => setReload((value) => value + 1)}>{tx('Reintentar')}</button></div> : null}
          {loading && !directory ? <div className="banner">{tx('Consultando el registro…')}</div> : null}
          {loading && directory ? <div className="banner">{tx('Actualizando resultados de la consulta actual…')}</div> : null}
          {!loading && !error && items.length === 0 ? <div className="empty">{tx('No hay eventos que coincidan con los filtros.')}</div> : null}
          {!loading && !error && items.length > 0 ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {visible('event') ? <th className="col-event">{tx('Evento')}</th> : null}
                    {visible('id') ? <th className="col-id">{tx('ID de evento')}</th> : null}
                    {visible('actor') ? <th className="col-actor">{tx('Usuario / actor')}</th> : null}
                    {visible('email') ? <th className="col-email">{tx('Correo')}</th> : null}
                    {visible('company') ? <th className="col-company">{tx('Empresa')}</th> : null}
                    {visible('module') ? <th className="col-module">{tx('Módulo')}</th> : null}
                    {visible('entity') ? <th className="col-entity">{tx('Entidad afectada')}</th> : null}
                    {visible('record') ? <th className="col-record">{tx('Registro relacionado')}</th> : null}
                    {visible('date') ? <th className="col-date">{tx('Fecha y hora')}</th> : null}
                    {visible('ip') ? <th className="col-ip">{tx('Dirección IP')}</th> : null}
                    {visible('device') ? <th className="col-device">{tx('Dispositivo / origen')}</th> : null}
                    {visible('severity') ? <th className="col-severity">{tx('Severidad')}</th> : null}
                    {visible('result') ? <th className="col-result">{tx('Resultado')}</th> : null}
                    {visible('duration') ? <th className="col-duration">{tx('Duración')}</th> : null}
                    {visible('correlation') ? <th className="col-correlation">{tx('ID de solicitud')}</th> : null}
                    <th className="col-actions">{tx('Detalle')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={row.id} tabIndex={0} onClick={(event) => void
  openDetail(row, event.currentTarget)} onKeyDown={(event) => { if (event.key === 'Enter') void
  openDetail(row, event.currentTarget) }}>
                      {visible('event') ? <td className="event col-event"><div className="event-title">{row.title}</div><div className="event-code">{row.eventTypeName}</div></td> : null}
                      {visible('id') ? <td className="mono col-id" title={row.id}>{row.id.slice(0, 8)}</td> : null}
                      {visible('actor') ? <td className="col-actor"><span className="actor"><span className="avatar">{initials(row.actorName)}</span><span className="actor-name">{row.actorName ?? tx('No identificado')}</span></span></td> : null}
                      {visible('email') ? <td className="col-email">{row.actorEmail ?? tx('No disponible')}</td> : null}
                      {visible('company') ? <td className="col-company">{row.companyName ?? tx('No disponible')}</td> : null}
                      {visible('module') ? <td className="col-module">{row.moduleName}</td> : null}
                      {visible('entity') ? <td className="col-entity">{row.entityName}</td> : null}
                      {visible('record') ? <td className="mono col-record">{row.entityId ? row.entityId.slice(0, 8) : tx('No disponible')}</td> : null}
                      {visible('date') ? <td className="col-date">{formatDate(row.createdAt)}</td> : null}
                      {visible('ip') ? <td className="mono col-ip">{row.ipAddress ?? tx('No disponible')}</td> : null}
                      {visible('device') ? <td className="col-device">{row.origin ?? tx('No disponible')}</td> : null}
                      {visible('severity') ? <td className="col-severity"><span className={`tag ${row.severity === 'critical' ? 'critical' : row.severity === 'warning' ? 'warn' : 'info'}`}>{row.severityName}</span></td> : null}
                      {visible('result') ? <td className="col-result"><span className={`tag ${row.result === 'denied' ? 'critical' : 'success'}`}>{row.resultName}</span></td> : null}
                      {visible('duration') ? <td className="col-duration">{tx('No aplica')}</td> : null}
                      {visible('correlation') ? <td className="mono col-correlation">{row.correlationId ? row.correlationId.slice(0, 8) : tx('No disponible')}</td> : null}
                      <td className="col-actions">
                        <button type="button" className="row-action" onClick={(event) => { event.stopPropagation(); void
  openDetail(row, event.currentTarget) }}>{tx('Ver detalle')}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <div className="footer">
            <span>{tx('Mostrando')} {from}–{to} de {total} eventos</span>
            <div className="pagination">
              <button type="button" aria-label={tx('Página anterior')} disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>‹</button>
              {pageWindow(safePage, pageCount).map((index) => (
                <button key={index} type="button" className={index === safePage ? 'on' : ''} aria-current={index === safePage ? 'page' : undefined} onClick={() => setPage(index)}>{index + 1}</button>
              ))}
              <button type="button" aria-label={tx('Página siguiente')} disabled={safePage + 1 >= pageCount} onClick={() => setPage(safePage + 1)}>›</button>
            </div>
          </div>
        </section>
        {detail ? (
          <>
            <button type="button" className="overlay" aria-label={tx('Cerrar detalle')} onClick={() => { setDetail(null); opener.current?.focus() }} />
            <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="audit-detail-title">
              <div className="drawer-head">
                <div>
                  <h3 id="audit-detail-title">{tx('Detalle del evento')}</h3>
                  <p>{tx('Información completa del registro de auditoría')}</p>
                </div>
                <button type="button" className="btn" aria-label={tx('Cerrar')} onClick={() => { setDetail(null); opener.current?.focus() }}>×</button>
              </div>
              <div className="drawer-body">
                <div className="event-banner">
                  <small>{detail.id} · {formatDate(detail.createdAt)}</small>
                  <h3>{detail.title}</h3>
                  <p>{detail.description}</p>
                  <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
                    <span className={`tag ${detail.severity === 'critical' ? 'critical' : detail.severity === 'warning' ? 'warn' : 'info'}`}>{detail.severityName}</span>
                    <span className={`tag ${detail.result === 'denied' ? 'critical' : 'success'}`}>{detail.resultName}</span>
                  </div>
                </div>
                {detailError ? <p className="banner error" role="alert">{detailError}</p> : null}
                <section className="detail-sec">
                  <h4>{tx('Datos del evento')}</h4>
                  <div className="detail-grid">
                    <Field label={tx('Tipo de evento')} value={detail.eventTypeName} />
                    <Field label={tx('Categoría')} value={detail.categoryName} />
                    <Field label={tx('Identificador')} value={detail.id} />
                    <Field label={tx('Entidad afectada')} value={detail.entityName} />
                  </div>
                </section>
                <section className="detail-sec">
                  <h4>{tx('Actor y contexto')}</h4>
                  <div className="detail-grid">
                    <Field label={tx('Usuario')} value={detail.actorName ?? tx('No identificado')} />
                    <Field label={tx('Correo')} value={detail.actorEmail ?? tx('No disponible')} />
                    <Field label={tx('Empresa')} value={detail.companyName ?? tx('No disponible')} />
                    <Field label={tx('Dirección IP')} value={detail.ipAddress ?? tx('No disponible')} />
                    <Field label={tx('Origen / dispositivo')} value={detail.origin ?? tx('No disponible')} />
                  </div>
                </section>
                <section className="detail-sec">
                  <h4>{tx('Detalle y cambios')}</h4>
                  {detail.changes.length === 0 ? <p className="diff">{tx('Este evento no contiene cambios de datos asociados.')}</p> : (
                    <div className="diff">
                      {detail.changes.map((change) => <p key={change.field}><strong>{change.field}</strong><br />{tx('Anterior:')} {change.before}<br />{tx('Nuevo:')} {change.after}</p>)}
                    </div>
                  )}
                </section>
                <section className="detail-sec">
                  <h4>{tx('Integridad')}</h4>
                  <div className="detail-grid">
                    <Field label={tx('Marca temporal del servidor')} value={formatDate(detail.createdAt)} />
                    <Field label={tx('Identificador de correlación')} value={detail.correlationId ?? tx('No disponible')} />
                    <Field label={tx('Registro')} value={detail.readOnly ? tx('Solo lectura') : tx('No disponible')} />
                    <Field label={tx('Duración')} value="No aplica" />
                  </div>
                </section>
              </div>
              <div className="drawer-foot"><button type="button" className="btn" onClick={() => { setDetail(null); opener.current?.focus() }}>{tx('Cerrar')}</button></div>
            </aside>
          </>
        ) : null}
      </div>
    </Workspace>
  )
}

function Metric({ tone, label, value, foot, icon }: { tone: string; label: string; value: string; foot: string; icon: ReactNode }) {
  return <article className={`metric ${tone}`}><div className="metric-head"><label>{label}</label><span className="mi">{icon}</span></div><strong>{value}</strong><small>{foot}</small></article>
}

function Field({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><strong>{value}</strong></div>
}

function metricValue(value: number | undefined, loading: boolean, error: string | null): string {
  if (value === undefined && loading)
  return '…'
  if (value === undefined && error)
  return tx('No disponible')
  return String(value ?? 0)
}

function initials(name: string | null): string {
  if (!name)
  return '?'
  return name.split(' ').filter(Boolean).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || '?'
}

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? tx('No disponible') : new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'medium', timeZone: platformTimeZone() }).format(date)
}

function pageWindow(current: number, count: number): number[] {
  const start = Math.max(0, Math.min(current - 2, count - 5))
  return Array.from({ length: Math.min(5, count) }, (_, index) => start + index)
}

function readColumns(): ColumnKey[] {
  try {
    const stored = JSON.parse(localStorage.getItem(COLUMN_KEY) ?? '') as unknown
    if (!Array.isArray(stored))
  return [...DEFAULT_COLUMNS]
    const valid = stored.filter((item): item is ColumnKey => typeof item === 'string' && COLUMNS.some(([key]) => key === item))
    return valid.includes('event') ? valid : ['event', ...valid]
  } catch {
    return [...DEFAULT_COLUMNS]
  }
}

function messageOf(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : tx('No se pudo completar la operación.')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isRow(value: unknown): value is AuditRow {
  return isRecord(value) && typeof value.id === 'string' && typeof value.title === 'string' && typeof value.severity === 'string' && typeof value.createdAt === 'string'
}

function isDirectory(value: unknown): value is DirectoryBody {
  return isRecord(value) && Array.isArray(value.items) && value.items.every(isRow) && typeof value.total === 'number' && isRecord(value.indicators) && Array.isArray(value.categories)
}

function isDetail(value: unknown): value is AuditDetail {
  return isRecord(value) && Array.isArray(value.changes) && isRow(value)
}

function SearchIcon() { return <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M16 16l4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg> }
function DownloadIcon() { return <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 4v10M8 10l4 4 4-4M5 19h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg> }
function ListIcon() { return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M8 7h11M8 12h11M8 17h11M5 7h.01M5 12h.01M5 17h.01" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg> }
function LoginIcon() { return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M10 7V5h9v14h-9v-2M4 12h10M11 8l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg> }
function GearIcon() { return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg> }
function AlertIcon() { return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 4l8 14H4L12 4z" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M12 10v4M12 16.5h.01" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg> }
