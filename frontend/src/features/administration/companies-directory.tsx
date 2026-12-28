import { useEffect, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { CompanyCreateForm } from './company-create.tsx'
import { areaError, CompanyTabs, OrganizationalAreas, type AreaSummary } from './organizational-areas.tsx'
import './companies-directory.css'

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
type FormState = {
  code: string
  legalName: string
  tradeName: string
  taxId: string
  email: string
  phone: string
  address: string
  isActive: boolean
  ubigeo: string
  locationDepartment: string
  locationProvince: string
  locationDistrict: string
  taxpayerStatus: string
  taxpayerCondition: string
  taxpayerType: string
  retentionAgent: string
  perceptionAgent: string
  fuelPerceptionAgent: string
  goodTaxpayer: string
}

const EMPTY: FormState = {
  code: '', legalName: '', tradeName: '', taxId: '', email: '', phone: '', address: '', isActive: true,
  ubigeo: '', locationDepartment: '', locationProvince: '', locationDistrict: '', taxpayerStatus: '',
  taxpayerCondition: '', taxpayerType: '',
  retentionAgent: '', perceptionAgent: '', fuelPerceptionAgent: '', goodTaxpayer: '',
}

export function CompaniesDirectory({ canManage, userId, onTitle, canViewAreas = true }: { canManage: boolean; userId: string; onTitle?: (title: string) => void; canViewAreas?: boolean }) {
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
    void apiClient.getJson('/api/v1/organizational-areas/summary').then((body) => {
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
  const [editing, setEditing] = useState<Company | null>(null)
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
    void apiClient.getJson(`/api/v1/companies?${params.toString()}`).then((body) => {
      setData(readDirectory(body))
      setError(null)
    }).catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'No se pudo cargar el directorio de empresas.')).finally(() => setLoading(false))
  }, [page, search, status, reload])
  useEffect(() => { onTitle?.(creating ? 'Agregar empresa' : 'Empresas') }, [creating, onTitle])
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
      setNotice(company.isActive ? 'La empresa se desactivó.' : 'La empresa se activó.')
      setReload((value) => value + 1)
      setSelected((current) => current?.id === company.id ? { ...current, isActive: !current.isActive } : current)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo cambiar el estado.')
    }
  }
  async function remove(company: Company) {
    if (!window.confirm(`¿Eliminar ${company.legalName}? Esta acción se rechaza si la empresa tiene registros relacionados.`)) return
    setError(null)
    try {
      await apiClient.deleteJson(`/api/v1/companies/${company.id}`)
      setSelected(null)
      setNotice('La empresa se eliminó.')
      setReload((value) => value + 1)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo eliminar la empresa.')
    }
  }

  if (creating) {
    return <CompanyCreateForm userId={userId} onBack={() => setCreating(false)} onSaved={(message) => { setCreating(false); setNotice(message); setReload((value) => value + 1) }} />
  }

  return (
    <section className="hisp-companies">
      <header className="page-head">
        <div>
          <p>Administra las empresas y las áreas organizacionales que operan dentro de H-ISP.</p>
        </div>
        {canManage && tab === 'companies' ? <button type="button" className="primary" onClick={() => setCreating(true)}>＋ Agregar empresa</button> : null}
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
      {error ? <p className="banner" role="alert">{error} <button type="button" className="secondary" onClick={() => setReload((value) => value + 1)}>Reintentar</button></p> : null}
      {loading && !data ? <div className="metrics" aria-hidden="true">{Array.from({ length: 3 }, (_, index) => <div key={index} className="skeleton" />)}</div> : (
        <div className="metrics">
          <Metric tone="total" label="Empresas registradas" value={data?.indicators.total ?? 0} note="Total de entidades en H-ISP" icon={<GridIcon />} />
          <Metric tone="active" label="Empresas activas" value={data?.indicators.active ?? 0} note="Disponibles para operar" icon={<CheckIcon />} />
          <Metric tone="inactive" label="Empresas inactivas" value={data?.indicators.inactive ?? 0} note="Con acceso operativo deshabilitado" icon={<MinusIcon />} />
        </div>
      )}
      <section className="directory">
        <div className="directory-head">
          <div><h3>Directorio de empresas</h3><p>Consulta, busca y administra los registros empresariales.</p></div>
          <span className="count">{total} {total === 1 ? 'empresa' : 'empresas'}</span>
        </div>
        <div className="toolbar">
          <label className="search"><SearchIcon /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por razón social, nombre comercial, RUC o código..." aria-label="Buscar empresas" /></label>
          <select className="filter" aria-label="Estado" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">Todos los estados</option>
            <option value="active">Activas</option>
            <option value="inactive">Inactivas</option>
          </select>
          <div className="column-picker" ref={menuRef}>
            <button type="button" className="secondary column-trigger" aria-expanded={menu} disabled={view === 'cards'} onClick={() => setMenu((open) => !open)}>Columnas</button>
            {menu ? (
              <div className="column-menu">
                <div className="column-menu-head"><strong>Columnas visibles</strong><button type="button" className="secondary" onClick={() => remember([...DEFAULT_COLUMNS])}>Restablecer</button></div>
                {COLUMNS.map(([key, label]) => (
                  <label key={key}><input type="checkbox" checked={visible(key)} onChange={() => remember(visible(key) ? columns.filter((item) => item !== key) : [...columns, key])} /> {label}</label>
                ))}
              </div>
            ) : null}
          </div>
          <div className="view-toggle">
            <button type="button" className={view === 'table' ? 'active' : ''} onClick={() => changeView('table')}>Tabla</button>
            <button type="button" className={view === 'cards' ? 'active' : ''} onClick={() => changeView('cards')}>Bloques</button>
          </div>
        </div>
        {loading && !data ? <p className="empty">Cargando empresas…</p> : null}
        {!loading && items.length === 0 ? (
          <div className="empty"><strong>{filtering ? 'No se encontraron empresas' : 'Aún no hay empresas registradas'}</strong><p>{filtering ? 'Prueba con otro término o cambia los filtros.' : 'Registre la primera empresa de la organización.'}</p>{!filtering && canManage ? <button type="button" className="primary" onClick={() => setCreating(true)}>＋ Agregar empresa</button> : null}</div>
        ) : null}
        {view === 'table' && items.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead><tr>
                {visible('legal') ? <th>Razón social</th> : null}
                {visible('trade') ? <th>Nombre comercial</th> : null}
                {visible('ruc') ? <th>RUC</th> : null}
                {visible('code') ? <th>Código</th> : null}
                {visible('status') ? <th>Estado</th> : null}
                {visible('created') ? <th>Fecha de registro</th> : null}
                {visible('email') ? <th>Correo electrónico</th> : null}
                {visible('phone') ? <th>Teléfono</th> : null}
                {visible('address') ? <th>Dirección fiscal</th> : null}
                <th style={{ textAlign: 'right' }}>Acciones</th>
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
                    <td><Actions company={company} canManage={canManage} onDetails={() => setSelected(company)} onEdit={() => setEditing(company)} onToggle={() => void toggle(company)} /></td>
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
                  <span className="caption">ISONet Corporation · Directorio</span>
                  <Status active={company.isActive} />
                </div>
                <div className="card-content">
                  <strong>{company.legalName}</strong>
                  <small>{company.tradeName || 'Sin nombre comercial'}</small>
                  <span className="pill">{company.code}</span>
                  <div className="card-data">
                    <div><div className="data-label">RUC</div><div className="data-value">{text(company.taxId)}</div></div>
                    <div><div className="data-label">Fecha de registro</div><div className="data-value">{formatDate(company.createdAt)}</div></div>
                  </div>
                  <div className="card-bottom">
                    <button type="button" className="action detail" onClick={() => setSelected(company)}><EyeIcon /> Ver detalles</button>
                    {canManage ? <div className="actions"><button type="button" className="action" onClick={() => setEditing(company)}><PencilIcon /> Editar</button><button type="button" className="action" onClick={() => void toggle(company)}>{company.isActive ? 'Desactivar' : 'Activar'}</button></div> : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : null}
        <div className="table-footer">
          <span>Mostrando {from}–{to} de {total} empresas</span>
          <div className="pagination">
            <button type="button" className="page-btn" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Anterior</button>
            <button type="button" className="page-btn current" aria-current="page">{page + 1}</button>
            <button type="button" className="page-btn" disabled={page + 1 >= pages} onClick={() => setPage((value) => value + 1)}>Siguiente</button>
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
      {selected ? <CompanyDrawer company={selected} canManage={canManage} onClose={() => setSelected(null)} onEdit={() => { setEditing(selected); setSelected(null) }} onDelete={() => void remove(selected)} /> : null}
      {editing ? <CompanyModal company={editing} onClose={() => setEditing(null)} onSaved={(message) => { setEditing(null); setNotice(message); setReload((value) => value + 1) }} /> : null}
    </section>
  )
}

function CompanyDrawer({ company, canManage, onClose, onEdit, onDelete }: { company: Company; canManage: boolean; onClose: () => void; onEdit: () => void; onDelete: () => void }) {
  const ref = useOverlay<HTMLElement>(true, onClose)
  return (
    <>
      <button type="button" className="backdrop" aria-label="Cerrar detalles" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Detalles de empresa" ref={ref}>
        <div className="drawer-head"><div><h3>Detalles de empresa</h3><p>Información general del registro empresarial</p></div><button type="button" className="close" onClick={onClose}>×</button></div>
        <div className="drawer-body">
          <div className="hero">
            <div className="cover">
              <CompanyLogo id={company.id} name={company.legalName} present={company.hasLogo} large />
              <span className="caption">ISONet Corporation · Empresa</span>
            </div>
            <div className="hero-info">
              <strong>{company.legalName}</strong>
              <small>{company.tradeName || 'Sin nombre comercial'}</small>
              <div className="card-data" style={{ border: 0, marginTop: 10, padding: 0 }}><span className="pill">{company.code}</span><Status active={company.isActive} /></div>
            </div>
          </div>
          <h4 className="section-title">Identificación empresarial</h4>
          <div className="detail-grid">
            <Field label="Razón social" value={company.legalName} />
            <Field label="Nombre comercial" value={company.tradeName} />
            <Field label="RUC" value={company.taxId} />
            <Field label="Código" value={company.code} />
            <Field label="Estado" value={company.isActive ? 'Activa' : 'Inactiva'} />
            <Field label="Fecha de registro" value={formatDate(company.createdAt)} />
          </div>
          <h4 className="section-title">Información de contacto</h4>
          <div className="detail-grid">
            <Field label="Correo electrónico" value={company.email} />
            <Field label="Teléfono" value={company.phone} />
            <Field label="Dirección fiscal" value={company.address} />
            <Field label="Sitio web" value={null} />
          </div>
          <h4 className="section-title">Observaciones</h4>
          <p className="data-value">Sin observaciones registradas.</p>
        </div>
        <div className="drawer-foot">
          {canManage ? <button type="button" className="danger" onClick={onDelete}>Eliminar empresa</button> : <span />}
          <div className="actions">{canManage ? <button type="button" className="secondary" onClick={onEdit}>Editar empresa</button> : null}<button type="button" className="primary" onClick={onClose}>Cerrar</button></div>
        </div>
      </aside>
    </>
  )
}

function CompanyModal({ company, onClose, onSaved }: { company: Company | null; onClose: () => void; onSaved: (message: string) => void }) {
  const ref = useOverlay<HTMLFormElement>(true, onClose)
  const [form, setForm] = useState<FormState>(company ? formFrom(company) : EMPTY)
  const [logo, setLogo] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)

  function set<K extends keyof FormState>(key: K, value: FormState[K]) { setForm((current) => ({ ...current, [key]: value })) }

  async function lookup() {
    if (!/^\d{11}$/.test(form.taxId.trim())) { setFieldError('El RUC debe tener 11 dígitos.'); return }
    if ((form.legalName || form.address) && !window.confirm('La consulta reemplazará la razón social y la dirección que ya escribió. ¿Desea continuar?')) return
    setBusy(true)
    setError(null)
    try {
      const body = await apiClient.postJson('/api/v1/companies/lookup/ruc', { taxId: form.taxId.trim() })
      if (!isRecord(body)) { setError('La consulta no devolvió datos utilizables.'); return }
      const textOf = (key: string) => typeof body[key] === 'string' ? body[key] : ''
      setForm((current) => ({
        ...current,
        legalName: textOf('legalName') || current.legalName,
        tradeName: textOf('tradeName') || current.tradeName,
        address: textOf('address') || current.address,
        ubigeo: textOf('ubigeo') || current.ubigeo,
        locationDepartment: textOf('locationDepartment') || current.locationDepartment,
        locationProvince: textOf('locationProvince') || current.locationProvince,
        locationDistrict: textOf('locationDistrict') || current.locationDistrict,
        taxpayerStatus: textOf('taxStatus') || current.taxpayerStatus,
        taxpayerCondition: textOf('taxpayerCondition') || current.taxpayerCondition,
        taxpayerType: textOf('taxpayerType') || current.taxpayerType,
        retentionAgent: textOf('retentionAgent') || current.retentionAgent,
        perceptionAgent: textOf('perceptionAgent') || current.perceptionAgent,
        fuelPerceptionAgent: textOf('fuelPerceptionAgent') || current.fuelPerceptionAgent,
        goodTaxpayer: textOf('goodTaxpayer') || current.goodTaxpayer,
      }))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo consultar el RUC.')
    } finally { setBusy(false) }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!form.legalName.trim()) { setFieldError('La razón social es obligatoria.'); return }
    if (!company && !/^[A-Za-z0-9_-]{2,30}$/.test(form.code.trim())) { setFieldError('El código debe tener entre 2 y 30 caracteres.'); return }
    if (form.taxId.trim() && !/^\d{11}$/.test(form.taxId.trim())) { setFieldError('El RUC debe tener 11 dígitos.'); return }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) { setFieldError('El correo no es válido.'); return }
    setBusy(true)
    setError(null)
    setFieldError(null)
    const profile = {
      legalName: form.legalName.trim(),
      tradeName: form.tradeName.trim() || null,
      taxId: form.taxId.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      address: form.address.trim() || null,
      ubigeo: form.ubigeo.trim() || null,
      locationDepartment: form.locationDepartment.trim() || null,
      locationProvince: form.locationProvince.trim() || null,
      locationDistrict: form.locationDistrict.trim() || null,
      taxpayerStatus: form.taxpayerStatus.trim() || null,
      taxpayerCondition: form.taxpayerCondition.trim() || null,
      taxpayerType: form.taxpayerType.trim() || null,
      retentionAgent: form.retentionAgent.trim() || null,
      perceptionAgent: form.perceptionAgent.trim() || null,
      fuelPerceptionAgent: form.fuelPerceptionAgent.trim() || null,
      goodTaxpayer: form.goodTaxpayer.trim() || null,
      isActive: form.isActive,
    }
    try {
      const saved = company
        ? await apiClient.patchJson(`/api/v1/companies/${company.id}`, profile)
        : await apiClient.postJson('/api/v1/companies', { code: form.code.trim().toUpperCase(), ...profile })
      const id = isRecord(saved) && typeof saved.id === 'string' ? saved.id : company?.id
      if (!id) throw new Error('missing id')
      if (logo) {
        const data = new FormData()
        data.append('logo', logo)
        await apiClient.postForm(`/api/v1/companies/${id}/logo`, data)
      } else if (removeLogo && company) {
        await apiClient.deleteJson(`/api/v1/companies/${id}/logo`)
      }
      onSaved(company ? 'La empresa se actualizó.' : 'La empresa se registró.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo guardar la empresa.')
      setBusy(false)
    }
  }

  return (
    <div className="modal-wrap">
      <form className="modal" ref={ref} role="dialog" aria-modal="true" aria-label={company ? 'Editar empresa' : 'Agregar empresa'} onSubmit={(event) => void save(event)}>
        <div className="modal-head"><h3>{company ? 'Editar empresa' : 'Agregar empresa'}</h3><button type="button" className="close" onClick={onClose}>×</button></div>
        <div className="form-grid">
          {error ? <p className="banner field full" role="alert">{error}</p> : null}
          {fieldError ? <p className="field-error field full">{fieldError}</p> : null}
          <label className="field full">Razón social *<input value={form.legalName} maxLength={200} required onChange={(event) => set('legalName', event.target.value)} placeholder="Ej. COTAS PERÚ S.A.C." /></label>
          <label className="field">Nombre comercial<input value={form.tradeName} maxLength={200} onChange={(event) => set('tradeName', event.target.value)} /></label>
          <label className="field">RUC<div className="ruc-row"><input value={form.taxId} inputMode="numeric" maxLength={11} onChange={(event) => set('taxId', event.target.value.replace(/\D/g, '').slice(0, 11))} placeholder="11 dígitos" /><button type="button" className="secondary" disabled={busy} onClick={() => void lookup()}>Consultar SUNAT</button></div></label>
          <label className="field">Código de empresa *<input value={form.code} maxLength={30} required disabled={Boolean(company)} onChange={(event) => set('code', event.target.value.toUpperCase())} placeholder="Ej. COTAS" /></label>
          <label className="field">Estado<select value={form.isActive ? 'active' : 'inactive'} onChange={(event) => set('isActive', event.target.value === 'active')}><option value="active">Activa</option><option value="inactive">Inactiva</option></select></label>
          <label className="field">Correo electrónico<input type="email" value={form.email} maxLength={254} onChange={(event) => set('email', event.target.value)} /></label>
          <label className="field">Teléfono<input value={form.phone} maxLength={30} onChange={(event) => set('phone', event.target.value)} /></label>
          <label className="field full">Dirección fiscal<input value={form.address} maxLength={500} onChange={(event) => set('address', event.target.value)} /></label>
          <div className="field full">
            <label htmlFor="company-logo">Logotipo de la empresa</label>
            <div className="logo-upload">
              {preview || (company?.hasLogo && !removeLogo) ? <CompanyLogo id={company?.id ?? ''} name={form.legalName || 'Empresa'} present={Boolean(company?.hasLogo) && !removeLogo && !preview} src={preview} /> : null}
              <div>
                <input id="company-logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (!file) return
                  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { setFieldError('El logo debe ser PNG, JPEG o WebP de hasta 5 MB.'); return }
                  setLogo(file)
                  setPreview(URL.createObjectURL(file))
                  setRemoveLogo(false)
                  setFieldError(null)
                }} />
                <small>PNG, JPG o WEBP. Hasta 5 MB.</small>
                {company?.hasLogo ? <button type="button" className="secondary" onClick={() => { setLogo(null); setPreview(null); setRemoveLogo(true) }}>Quitar logotipo</button> : null}
              </div>
            </div>
          </div>
        </div>
        <div className="modal-foot"><span /><div className="actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button type="submit" className="primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar empresa'}</button></div></div>
      </form>
    </div>
  )
}

function Actions({ company, canManage, onDetails, onEdit, onToggle }: { company: Company; canManage: boolean; onDetails: () => void; onEdit: () => void; onToggle: () => void }) {
  return (
    <div className="actions">
      <button type="button" className="action detail" onClick={onDetails}><EyeIcon /> Detalles</button>
      {canManage ? <button type="button" className="action" onClick={onEdit}><PencilIcon /> Editar</button> : null}
      {canManage ? <button type="button" className="action" onClick={onToggle}>{company.isActive ? 'Desactivar' : 'Activar'}</button> : null}
    </div>
  )
}
function Metric({ tone, label, value, note, icon }: { tone: string; label: string; value: number; note: string; icon: React.ReactNode }) {
  return <article className={`metric metric-${tone}`}><div className="metric-top"><span className="metric-label">{label}</span><span className="metric-symbol">{icon}</span></div><div className="metric-bottom"><span className="metric-value">{value}</span><span className="metric-foot">{note}</span></div></article>
}
function Status({ active }: { active: boolean }) { return <span className={`status ${active ? 'active' : 'inactive'}`}>{active ? 'Activa' : 'Inactiva'}</span> }
function Field({ label, value }: { label: string; value: string | null }) { return <div className="detail-field"><label>{label}</label><div>{value && value.trim() ? value : 'No registrado'}</div></div> }
function CompanyLogo({ id, name, present, large, src }: { id: string; name: string; present: boolean; large?: boolean; src?: string | null }) {
  const [url, setUrl] = useState<string | null>(src ?? null)
  useEffect(() => {
    if (src) { setUrl(src); return }
    if (!present || !id) { setUrl(null); return }
    let objectUrl = ''
    void apiClient.getBlob(`/api/v1/companies/${id}/logo`).then((blob) => { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl) }).catch(() => setUrl(null))
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [id, present, src])
  if (!url) return null
  return <img src={url} alt={`Logotipo de ${name}`} style={large ? { width: 'min(54%, 270px)', height: 190 } : undefined} />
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
function formFrom(company: Company): FormState {
  return {
    code: company.code,
    legalName: company.legalName,
    tradeName: company.tradeName ?? '',
    taxId: company.taxId ?? '',
    email: company.email ?? '',
    phone: company.phone ?? '',
    address: company.address ?? '',
    isActive: company.isActive,
    ubigeo: company.ubigeo ?? '',
    locationDepartment: company.locationDepartment ?? '',
    locationProvince: company.locationProvince ?? '',
    locationDistrict: company.locationDistrict ?? '',
    taxpayerStatus: company.taxpayerStatus ?? '',
    taxpayerCondition: company.taxpayerCondition ?? '',
    taxpayerType: company.taxpayerType ?? '',
    retentionAgent: company.retentionAgent ?? '',
    perceptionAgent: company.perceptionAgent ?? '',
    fuelPerceptionAgent: company.fuelPerceptionAgent ?? '',
    goodTaxpayer: company.goodTaxpayer ?? '',
  }
}
function readCompany(value: unknown): Company[] {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.legalName !== 'string' || typeof value.code !== 'string') return []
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
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? 'No registrado' : new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(date) }
function SearchIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg> }
function GridIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></svg> }
function CheckIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m5 12 5 5L20 7" /></svg> }
function MinusIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 12h14" /></svg> }
function EyeIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg> }
function PencilIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 20h4l10-10-4-4L4 16v4z" /></svg> }
