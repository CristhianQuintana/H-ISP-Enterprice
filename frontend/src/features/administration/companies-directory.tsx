import { useEffect, useRef, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { CompanyCreateForm, type CompanyEditRecord } from './company-create.tsx'
import { areaError, CompanyTabs, OrganizationalAreas, type AreaSummary } from './organizational-areas.tsx'
import { ViewModeToggle } from '../shell/view-mode-toggle.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './companies-directory.css'
import { tx } from '../../shared/i18n/i18n.tsx'

const PAGE_SIZE = 10
const COLUMN_KEY = 'hisp-company-columns'
const VIEW_KEY = 'hisp-company-view'
const COLUMNS = [
  ['legal', 'Razón social'],
  ['trade', 'Nombre comercial'],
  ['ruc', 'RUC'],
  ['code', 'Código'],
  ['status', 'Estado'],
  ['created', 'Fecha de registro'],
  ['email', 'Correo electrónico'],
  ['phone', 'Teléfono'],
  ['address', 'Dirección fiscal'],
] as const

type ColumnKey = (typeof COLUMNS)[number][0]
const DEFAULT_COLUMNS: ColumnKey[] = ['legal', 'trade', 'ruc', 'code', 'status', 'created']
type Company = {
  id: string
  code: string
  legalName: string
  tradeName: string | null
  taxId: string | null
  email: string | null
  phone: string | null
  address: string | null
  isActive: boolean
  createdAt: string
  hasLogo: boolean
  ubigeo: string | null
  locationDepartment: string | null
  locationProvince: string | null
  locationDistrict: string | null
  taxpayerStatus: string | null
  taxpayerCondition: string | null
  taxpayerType: string | null
  retentionAgent: string | null
  perceptionAgent: string | null
  fuelPerceptionAgent: string | null
  goodTaxpayer: string | null
}
type Directory = { items: Company[]; total: number; page: number; pageSize: number; indicators: { total: number; active: number; inactive: number } }
export function CompaniesDirectory({ canManage, userId, onTitle, canViewAreas = true }: { canManage: boolean; userId: string; onTitle?: (title: string) => void; canViewAreas?: boolean }) {
  const { ask, dialog } = useConfirmDialog()
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(0)
  const [view, setView] = useState<'table' | 'cards'>(readView)
  const [columns, setColumns] = useState<ColumnKey[]>(readColumns)
  const [menu, setMenu] = useState(false)
  const [data, setData] = useState<Directory | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [tab, setTab] = useState<'companies' | 'areas'>('companies')
  const [areaSummary, setAreaSummary] = useState<AreaSummary | null>(null)
  const [areaSummaryLoading, setAreaSummaryLoading] = useState(canViewAreas)
  const [areaSummaryError, setAreaSummaryError] = useState<string | null>(null)
  const [areaSummaryReload, setAreaSummaryReload] = useState(0)

  useEffect(() => {
    if (!canViewAreas) return
    let active = true
    setAreaSummaryLoading(true)
    void
  apiClient.getJson('/api/v1/organizational-areas/summary').then((body) => {
      if (!active) return
      setAreaSummary(body as AreaSummary)
      setAreaSummaryError(null)
    }).catch((caught: unknown) => {
      if (active) setAreaSummaryError(areaError(caught, 'No se pudieron cargar los indicadores de áreas.'))
    }).finally(() => {
      if (active) setAreaSummaryLoading(false)
    })
    return () => { active = false }
  }, [canViewAreas, areaSummaryReload, reload])

  function changeTab(next: 'companies' | 'areas') {
    if (next === tab) return
    setTab(next)
    setAreaSummaryReload((value) => value + 1)
    if (next === 'companies') setReload((value) => value + 1)
  }
  const [selected, setSelected] = useState<Company | null>(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<CompanyEditRecord | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 400)
    return () => window.clearTimeout(timer)
  }, [query])
  useEffect(() => { setPage(0) }, [search, status])
  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
    if (search) params.set('search', search)
    if (status !== 'all') params.set('status', status)
    setLoading(true)
    void
  apiClient.getJson(`/api/v1/companies?${params.toString()}`).then((body) => {
      setData(readDirectory(body))
      setError(null)
    }).catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el directorio de empresas.'))).finally(() => setLoading(false))
  }, [page, search, status, reload])
  useEffect(() => { onTitle?.(creating ? tx('Agregar empresa') : editing ? tx('Editar empresa') : tx('Empresas')) }, [creating, editing, onTitle])
  useEffect(() => {
    function close(event: MouseEvent) { if (!menuRef.current?.contains(event.target as Node)) setMenu(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const from = total === 0 ? 0 : page * PAGE_SIZE + 1
  const to = Math.min(total, (page + 1) * PAGE_SIZE)
  const filtering = Boolean(search || status !== 'all')
  const visible = (key: ColumnKey) => columns.includes(key)

  function remember(next: ColumnKey[]) {
    setColumns(next)
    localStorage.setItem(COLUMN_KEY, JSON.stringify(next))
  }
  function changeView(next: 'table' | 'cards') {
    setView(next)
    localStorage.setItem(VIEW_KEY, next)
  }
  async function toggle(company: Company) {
    setError(null)
    try {
      await apiClient.patchJson(`/api/v1/companies/${company.id}`, { isActive: !company.isActive })
      setNotice(company.isActive ? tx('La empresa se desactivó.') : tx('La empresa se activó.'))
      setReload((value) => value + 1)
      setSelected((current) => current?.id === company.id ? { ...current, isActive: !current.isActive } : current)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo cambiar el estado.'))
    }
  }
  async function openEdit(company: Company) {
    setError(null)
    try {
      const body = await apiClient.getJson(`/api/v1/companies/${company.id}`)
      const loaded = readCompany(body)[0]
      if (!loaded) {
        setError(tx('No se pudo cargar la empresa para editarla.'))
        return
      }
      setSelected(null)
      setEditing(loaded)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar la empresa para editarla.'))
    }
  }
  async function remove(company: Company) {
    if (!(await ask({ title: tx('Eliminar empresa'), body: tx('Esta acción se rechaza si la empresa tiene registros relacionados.'), confirmLabel: tx('Eliminar'), tone: 'danger', record: company.legalName }))) return
    setError(null)
    try {
      await apiClient.deleteJson(`/api/v1/companies/${company.id}`)
      setSelected(null)
      setNotice(tx('La empresa se eliminó.'))
      setReload((value) => value + 1)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo eliminar la empresa.'))
    }
  }

  if (creating) {
    return <CompanyCreateForm userId={userId} onBack={() => setCreating(false)} onSaved={(message) => { setCreating(false); setNotice(message); setReload((value) => value + 1) }} />
  }
  if (editing) {
    return <CompanyCreateForm userId={userId} company={editing} onBack={() => setEditing(null)} onSaved={(message) => { setEditing(null); setNotice(message); setReload((value) => value + 1) }} />
  }

  return (
    <section className="hisp-companies">
      <header className="page-head">
        <div>
          <p className="module-eyebrow">{tx('ADMINISTRACIÓN DEL SISTEMA')}</p>
          <h1 className="module-title">{tx('Empresas')}</h1>
          <p className="module-subtitle">{tx('Gestiona la información, el estado y los datos generales de las empresas registradas')}</p>
        </div>
        {canManage && tab === 'companies' ? <button type="button" className="primary" onClick={() => setCreating(true)}>{tx('＋ Agregar empresa')}</button> : null}
      </header>
      <CompanyTabs
        tab={tab}
        companies={data?.indicators.total ?? areaSummary?.companies ?? null}
        areas={areaSummary?.total ?? null}
        onChange={changeTab}
        canViewAreas={canViewAreas}
      />
      <div id="companies-panel-companies" role="tabpanel" aria-labelledby="companies-tab-companies" hidden={tab !== 'companies'}>
      {notice ? <p className="notice">{notice}</p> : null}
      {error ? <p className="banner" role="alert">{error} <button type="button" className="secondary" onClick={() => setReload((value) => value + 1)}>{tx('Reintentar')}</button></p> : null}
      {loading && !data ? <div className="metrics" aria-hidden="true">{Array.from({ length: 3 }, (_, index) => <div key={index} className="skeleton" />)}</div> : (
        <div className="metrics">
          <Metric tone="total" label={tx('Empresas registradas')} value={data?.indicators.total ?? 0} note="Total de entidades registradas" icon={<GridIcon />} />
          <Metric tone="active" label={tx('Empresas activas')} value={data?.indicators.active ?? 0} note="Disponibles para operar" icon={<CheckIcon />} />
          <Metric tone="inactive" label={tx('Empresas inactivas')} value={data?.indicators.inactive ?? 0} note="Con acceso operativo deshabilitado" icon={<MinusIcon />} />
        </div>
      )}
      <section className="directory">
        <div className="directory-head">
          <div><h3>{tx('Directorio de empresas')}</h3><p>{tx('Consulta, busca y administra los registros empresariales.')}</p></div>
          <span className="count">{total} {total === 1 ? 'empresa' : 'empresas'}</span>
        </div>
        <div className="toolbar">
          <label className="search"><SearchIcon /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tx('Buscar por razón social, nombre comercial, RUC o código...')} aria-label={tx('Buscar empresas')} /></label>
          <select className="filter" aria-label={tx('Estado')} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">{tx('Todos los estados')}</option>
            <option value="active">{tx('Activas')}</option>
            <option value="inactive">{tx('Inactivas')}</option>
          </select>
          <div className="column-picker" ref={menuRef}>
            <button type="button" className="secondary column-trigger" aria-expanded={menu} disabled={view === 'cards'} onClick={() => setMenu((open) => !open)}>{tx('Columnas')}</button>
            {menu ? (
              <div className="column-menu">
                <div className="column-menu-head"><strong>{tx('Columnas visibles')}</strong><button type="button" className="secondary" onClick={() => remember([...DEFAULT_COLUMNS])}>{tx('Restablecer')}</button></div>
                {COLUMNS.map(([key, label]) => (
                  <label key={key}><input type="checkbox" checked={visible(key)} onChange={() => remember(visible(key) ? columns.filter((item) => item !== key) : [...columns, key])} /> {tx(label)}</label>
                ))}
              </div>
            ) : null}
          </div>
          <ViewModeToggle listActive={view === 'table'} onList={() => changeView('table')} onBlocks={() => changeView('cards')} />
        </div>
        {loading && !data ? <p className="empty">{tx('Cargando empresas…')}</p> : null}
        {!loading && items.length === 0 ? (
          <div className="empty"><strong>{filtering ? tx('No se encontraron empresas') : tx('Aún no hay empresas registradas')}</strong><p>{filtering ? tx('Prueba con otro término o cambia los filtros.') : tx('Registre la primera empresa de la organización.')}</p>{!filtering && canManage ? <button type="button" className="primary" onClick={() => setCreating(true)}>{tx('＋ Agregar empresa')}</button> : null}</div>
        ) : null}
        {view === 'table' && items.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead><tr>
                {visible('legal') ? <th>{tx('Razón social')}</th> : null}
                {visible('trade') ? <th>{tx('Nombre comercial')}</th> : null}
                {visible('ruc') ? <th>RUC</th> : null}
                {visible('code') ? <th>{tx('Código')}</th> : null}
                {visible('status') ? <th>{tx('Estado')}</th> : null}
                {visible('created') ? <th>{tx('Fecha de registro')}</th> : null}
                {visible('email') ? <th>{tx('Correo electrónico')}</th> : null}
                {visible('phone') ? <th>{tx('Teléfono')}</th> : null}
                {visible('address') ? <th>{tx('Dirección fiscal')}</th> : null}
                <th style={{ textAlign: 'right' }}>{tx('Acciones')}</th>
              </tr></thead>
              <tbody>
                {items.map((company) => (
                  <tr key={company.id}>
                    {visible('legal') ? <td className="legal">{company.legalName}</td> : null}
                    {visible('trade') ? <td>{text(company.tradeName)}</td> : null}
                    {visible('ruc') ? <td>{text(company.taxId)}</td> : null}
                    {visible('code') ? <td><span className="code">{company.code}</span></td> : null}
                    {visible('status') ? <td><Status active={company.isActive} /></td> : null}
                    {visible('created') ? <td>{formatDate(company.createdAt)}</td> : null}
                    {visible('email') ? <td>{text(company.email)}</td> : null}
                    {visible('phone') ? <td>{text(company.phone)}</td> : null}
                    {visible('address') ? <td>{text(company.address)}</td> : null}
                    <td><Actions company={company} canManage={canManage} onDetails={() => setSelected(company)} onEdit={() => void
  openEdit(company)} onToggle={() => void
  toggle(company)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {view === 'cards' && items.length > 0 ? (
          <div className="cards">
            {items.map((company) => (
              <article key={company.id} className="company-card">
                <div className="cover">
                  <CompanyLogo id={company.id} name={company.legalName} present={company.hasLogo} />
                  <span className="caption">{tx('ISONet Corporation · Directorio')}</span>
                  <Status active={company.isActive} />
                </div>
                <div className="card-content">
                  <strong>{company.legalName}</strong>
                  <small>{company.tradeName || tx('Sin nombre comercial')}</small>
                  <span className="pill">{company.code}</span>
                  <div className="card-data">
                    <div><div className="data-label">RUC</div><div className="data-value">{text(company.taxId)}</div></div>
                    <div><div className="data-label">{tx('Fecha de registro')}</div><div className="data-value">{formatDate(company.createdAt)}</div></div>
                  </div>
                  <div className="card-bottom">
                    <button type="button" className="action detail" onClick={() => setSelected(company)}><EyeIcon /> {tx('Ver detalles')}</button>
                    {canManage ? <div className="actions"><button type="button" className="action" onClick={() => void
  openEdit(company)}><PencilIcon /> {tx('Editar')}</button><button type="button" className="action" onClick={() => void
  toggle(company)}>{company.isActive ? tx('Desactivar') : tx('Activar')}</button></div> : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : null}
        <div className="table-footer">
          <span>{tx('Mostrando')} {from}–{to} de {total} empresas</span>
          <div className="pagination">
            <button type="button" className="page-btn" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>{tx('Anterior')}</button>
            <button type="button" className="page-btn current" aria-current="page">{page + 1}</button>
            <button type="button" className="page-btn" disabled={page + 1 >= pages} onClick={() => setPage((value) => value + 1)}>{tx('Siguiente')}</button>
          </div>
        </div>
      </section>
      </div>
      {tab === 'areas' && canViewAreas ? (
        <div id="companies-panel-areas" role="tabpanel" aria-labelledby="companies-tab-areas">
          <OrganizationalAreas
            summary={areaSummary}
            summaryLoading={areaSummaryLoading}
            summaryError={areaSummaryError}
            onRefreshSummary={() => setAreaSummaryReload((value) => value + 1)}
            canManage={areaSummary?.canManage ?? false}
          />
        </div>
      ) : null}
      {selected ? <CompanyDrawer company={selected} canManage={canManage} onClose={() => setSelected(null)} onEdit={() => void
  openEdit(selected)} onDelete={() => void
  remove(selected)} /> : null}
      {dialog}
    </section>
  )
}

function CompanyDrawer({ company, canManage, onClose, onEdit, onDelete }: { company: Company; canManage: boolean; onClose: () => void; onEdit: () => void; onDelete: () => void }) {
  const ref = useOverlay<HTMLElement>(true, onClose)
  return (
    <>
      <button type="button" className="backdrop" aria-label={tx('Cerrar detalles')} onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={tx('Detalles de empresa')} ref={ref}>
        <div className="drawer-head"><div><h3>{tx('Detalles de empresa')}</h3><p>{tx('Información general del registro empresarial')}</p></div><button type="button" className="close" onClick={onClose}>×</button></div>
        <div className="drawer-body">
          <div className="hero">
            <div className="cover">
              <CompanyLogo id={company.id} name={company.legalName} present={company.hasLogo} large />
              <span className="caption">{tx('ISONet Corporation · Empresa')}</span>
            </div>
            <div className="hero-info">
              <strong>{company.legalName}</strong>
              <small>{company.tradeName || tx('Sin nombre comercial')}</small>
              <div className="card-data" style={{ border: 0, marginTop: 10, padding: 0 }}><span className="pill">{company.code}</span><Status active={company.isActive} /></div>
            </div>
          </div>
          <h4 className="section-title">{tx('Identificación empresarial')}</h4>
          <div className="detail-grid">
            <Field label={tx('Razón social')} value={company.legalName} />
            <Field label={tx('Nombre comercial')} value={company.tradeName} />
            <Field label="RUC" value={company.taxId} />
            <Field label={tx('Código')} value={company.code} />
            <Field label={tx('Estado')} value={company.isActive ? tx('Activa') : tx('Inactiva')} />
            <Field label={tx('Fecha de registro')} value={formatDate(company.createdAt)} />
          </div>
          <h4 className="section-title">{tx('Información de contacto')}</h4>
          <div className="detail-grid">
            <Field label={tx('Correo electrónico')} value={company.email} />
            <Field label={tx('Teléfono')} value={company.phone} />
            <Field label={tx('Dirección fiscal')} value={company.address} />
            <Field label={tx('Sitio web')} value={null} />
          </div>
          <h4 className="section-title">{tx('Observaciones')}</h4>
          <p className="data-value">{tx('Sin observaciones registradas.')}</p>
        </div>
        <div className="drawer-foot">
          {canManage ? <button type="button" className="danger" onClick={onDelete}>{tx('Eliminar empresa')}</button> : <span />}
          <div className="actions">{canManage ? <button type="button" className="secondary" onClick={onEdit}>{tx('Editar empresa')}</button> : null}<button type="button" className="primary" onClick={onClose}>{tx('Cerrar')}</button></div>
        </div>
      </aside>
    </>
  )
}

function Actions({ company, canManage, onDetails, onEdit, onToggle }: { company: Company; canManage: boolean; onDetails: () => void; onEdit: () => void; onToggle: () => void }) {
  return (
    <div className="actions">
      <button type="button" className="action detail" onClick={onDetails}><EyeIcon /> {tx('Detalles')}</button>
      {canManage ? <button type="button" className="action" onClick={onEdit}><PencilIcon /> {tx('Editar')}</button> : null}
      {canManage ? <button type="button" className="action" onClick={onToggle}>{company.isActive ? tx('Desactivar') : tx('Activar')}</button> : null}
    </div>
  )
}
function Metric({ tone, label, value, note, icon }: { tone: string; label: string; value: number; note: string; icon: React.ReactNode }) {
  return <article className={`metric metric-${tone}`}><div className="metric-top"><span className="metric-label">{label}</span><span className="metric-symbol">{icon}</span></div><div className="metric-bottom"><span className="metric-value">{value}</span><span className="metric-foot">{note}</span></div></article>
}
function Status({ active }: { active: boolean }) { return <span className={`status ${active ? 'active' : 'inactive'}`}>{active ? tx('Activa') : tx('Inactiva')}</span> }
function Field({ label, value }: { label: string; value: string | null }) { return <div className="detail-field"><label>{label}</label><div>{value && value.trim() ? value : tx('No registrado')}</div></div> }
function CompanyLogo({ id, name, present, large, src }: { id: string; name: string; present: boolean; large?: boolean; src?: string | null }) {
  const [url, setUrl] = useState<string | null>(src ?? null)
  useEffect(() => {
    if (src) { setUrl(src); return }
    if (!present || !id) { setUrl(null); return }
    let objectUrl = ''
    void
  apiClient.getBlob(`/api/v1/companies/${id}/logo`).then((blob) => { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl) }).catch(() => setUrl(null))
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [id, present, src])
  if (!url)
  return null
  return <img src={url} alt={tx('Logotipo de {v0}', { v0: name })} style={large ? { width: 'min(54%, 270px)', height: 190 } : undefined} />
}
function useOverlay<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const node = ref.current
    window.setTimeout(() => node?.querySelector<HTMLElement>('input, button, select')?.focus(), 0)
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
  return ref
}
function readDirectory(body: unknown): Directory {
  const record = isRecord(body) ? body : {}
  return {
    items: Array.isArray(record.items) ? record.items.flatMap(readCompany) : [],
    total: numberOf(record.total),
    page: numberOf(record.page),
    pageSize: numberOf(record.pageSize) || PAGE_SIZE,
    indicators: isRecord(record.indicators) ? { total: numberOf(record.indicators.total), active: numberOf(record.indicators.active), inactive: numberOf(record.indicators.inactive) } : { total: 0, active: 0, inactive: 0 },
  }
}
function readCompany(value: unknown): Company[] {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.legalName !== 'string' || typeof value.code !== 'string')
  return []
  return [{
    id: value.id, code: value.code, legalName: value.legalName, tradeName: nullable(value.tradeName), taxId: nullable(value.taxId),
    email: nullable(value.email), phone: nullable(value.phone), address: nullable(value.address), isActive: value.isActive !== false,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : '', hasLogo: value.hasLogo === true,
    ubigeo: nullable(value.ubigeo), locationDepartment: nullable(value.locationDepartment), locationProvince: nullable(value.locationProvince),
    locationDistrict: nullable(value.locationDistrict), taxpayerStatus: nullable(value.taxpayerStatus), taxpayerCondition: nullable(value.taxpayerCondition),
    taxpayerType: nullable(value.taxpayerType), retentionAgent: nullable(value.retentionAgent), perceptionAgent: nullable(value.perceptionAgent),
    fuelPerceptionAgent: nullable(value.fuelPerceptionAgent), goodTaxpayer: nullable(value.goodTaxpayer),
  }]
}
function readColumns(): ColumnKey[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(COLUMN_KEY) ?? '')
    return Array.isArray(parsed) ? parsed.filter((item): item is ColumnKey => typeof item === 'string' && COLUMNS.some(([key]) => key === item)) : [...DEFAULT_COLUMNS]
  } catch { return [...DEFAULT_COLUMNS] }
}
function readView(): 'table' | 'cards' { return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'table' }
function text(value: string | null) { return value && value.trim() ? value : '—' }
function nullable(value: unknown) { return typeof value === 'string' ? value : null }
function numberOf(value: unknown) { return typeof value === 'number' && Number.isFinite(value) ? value : 0 }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? tx('No registrado') : new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(date) }
function SearchIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg> }
function GridIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></svg> }
function CheckIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m5 12 5 5L20 7" /></svg> }
function MinusIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 12h14" /></svg> }
function EyeIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg> }
function PencilIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 20h4l10-10-4-4L4 16v4z" /></svg> }
