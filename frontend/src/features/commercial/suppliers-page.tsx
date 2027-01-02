import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { ServiceRecordsPage } from '../finance/service-records-page.tsx'
import { SupplierRegisterModal } from './supplier-register-modal.tsx'
import {
  DEFAULT_VISIBLE_COLUMNS,
  DIRECTORY_COLUMNS,
  categorizeServiceType,
  initials,
  statusLabel,
  statusTone,
  type DirectoryColumnKey,
  type ProviderServiceItem,
  type SupplierDetail,
  type SupplierListItem,
  type SupplierListResponse,
  type SupplierSummary,
} from './supplier-types.ts'
import { ViewModeToggle } from '../shell/view-mode-toggle.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './suppliers-page.css'
import { tx } from '../../shared/i18n/i18n.tsx'

const emptySummary: SupplierSummary = { registered: 0, activeServices: 0, renewSoon: 0, deactivated: 0 }

export function SuppliersPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('suppliers.manage') ?? false
  const canBank = Boolean(session?.permissions.includes('suppliers.banking.manage') || session?.permissions.includes('suppliers.banking.view'))
  const canDirectory = Boolean(session?.permissions.includes('suppliers.view') || session?.permissions.includes('suppliers.manage'))
  const { ask, dialog } = useConfirmDialog()
  const [reloadKey, setReloadKey] = useState(0)
  const canContracted = Boolean(
    session?.permissions.includes('company_service_records.view')
    || session?.permissions.includes('company_service_records.manage')
    || session?.permissions.includes('services.view')
    || session?.permissions.includes('services.manage'),
  )
  const [params, setParams] = useSearchParams()
  const requestedTab = params.get('seccion') === 'servicios' ? 'servicios' : 'directorio'

  const [tab, setTab] = useState<'directorio' | 'servicios'>(() => {
    if (requestedTab === 'servicios' && canContracted)
  return 'servicios'
    if (!canDirectory && canContracted)
  return 'servicios'
    return 'directorio'
  })
  const [view, setView] = useState<'table' | 'cards'>(() => (sessionStorage.getItem('hisp-prov-view') as 'table' | 'cards') || 'table')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [rows, setRows] = useState<SupplierListItem[]>([])
  const [total, setTotal] = useState(0)
  const [pageCount, setPageCount] = useState(1)
  const [summary, setSummary] = useState<SupplierSummary>(emptySummary)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [visibleColumns, setVisibleColumns] = useState<DirectoryColumnKey[]>(() => {
    try {
      const raw = localStorage.getItem('hisp-prov-columns')
      if (!raw)
  return DEFAULT_VISIBLE_COLUMNS
      const parsed = JSON.parse(raw) as DirectoryColumnKey[]
      const locked = DIRECTORY_COLUMNS.filter((col) => col.locked).map((col) => col.key)
      return Array.from(new Set([...parsed, ...locked]))
    } catch {
      return DEFAULT_VISIBLE_COLUMNS
    }
  })
  const [columnMenuOpen, setColumnMenuOpen] = useState(false)
  const [draftColumns, setDraftColumns] = useState<DirectoryColumnKey[]>(visibleColumns)
  const [cardMenuId, setCardMenuId] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalStep, setModalStep] = useState(0)
  const [editId, setEditId] = useState<string | null>(null)
  const [editDetail, setEditDetail] = useState<SupplierDetail | null>(null)
  const [detail, setDetail] = useState<SupplierDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [serviceDetail, setServiceDetail] = useState<ProviderServiceItem | null>(null)

  const directoryFilters = useRef({ search: '', status: '', type: '' })

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    if (!cardMenuId) return
    const close = () => setCardMenuId(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [cardMenuId])

  useEffect(() => {
    if (
      directoryFilters.current.search !== debouncedSearch ||
      directoryFilters.current.status !== statusFilter ||
      directoryFilters.current.type !== typeFilter
    ) {
      directoryFilters.current = { search: debouncedSearch, status: statusFilter, type: typeFilter }
      setPage(1)
    }
  }, [debouncedSearch, statusFilter, typeFilter])

  useEffect(() => {
    if (!session || !canDirectory) return
    let cancelled = false
    async function loadDirectory() {
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        })
        if (debouncedSearch) params.set('q', debouncedSearch)
        if (statusFilter) params.set('status', statusFilter)
        if (typeFilter) params.set('serviceType', typeFilter)
        const body = await apiClient.getJson(`/api/v1/suppliers?${params}`)
        if (cancelled) return
        const data = body as SupplierListResponse
        setRows(Array.isArray(data.items) ? data.items : [])
        setTotal(data.total ?? 0)
        setPageCount(data.pageCount ?? 1)
        setSummary(data.summary ?? emptySummary)
      } catch (caught) {
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el directorio.'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void
  loadDirectory()
    return () => { cancelled = true }
  }, [session, canDirectory, page, pageSize, debouncedSearch, statusFilter, typeFilter, reloadKey])

  useEffect(() => {
    if (requestedTab === 'servicios' && canContracted) setTab('servicios')
    else if (!canDirectory && canContracted) setTab('servicios')
    else if (requestedTab === 'directorio' && canDirectory) setTab('directorio')
  }, [canContracted, canDirectory, requestedTab])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  const visibleCount = visibleColumns.length

  function setDirectoryView(next: 'table' | 'cards') {
    setView(next)
    sessionStorage.setItem('hisp-prov-view', next)
  }

  async function removeSupplier(id: string, name: string) {
    if (!(await ask({ title: tx('Eliminar proveedor'), body: tx('El proveedor dejará de mostrarse en el directorio si no tiene registros relacionados.'), record: name, confirmLabel: tx('Eliminar'), tone: 'danger' }))) return
    try {
      await apiClient.deleteJson(`/api/v1/suppliers/${id}`)
      setDetail(null)
      setCardMenuId(null)
      setReloadKey((value) => value + 1)
      setToast(tx('Proveedor eliminado'))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo eliminar el proveedor.'))
    }
  }

  function clearFilters() {
    setSearch('')
    setDebouncedSearch('')
    setStatusFilter('')
    setTypeFilter('')
    setPage(1)
  }

  function applyColumns() {
    const locked = DIRECTORY_COLUMNS.filter((col) => col.locked).map((col) => col.key)
    const next = Array.from(new Set([...draftColumns, ...locked]))
    setVisibleColumns(next)
    localStorage.setItem('hisp-prov-columns', JSON.stringify(next))
    setColumnMenuOpen(false)
  }

  async function openDetail(id: string) {
    setCardMenuId(null)
    setDetailLoading(true)
    setError(null)
    try {
      const body = await apiClient.getJson(`/api/v1/suppliers/${id}`)
      setDetail(body as SupplierDetail)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo abrir la ficha.'))
    } finally {
      setDetailLoading(false)
    }
  }

  async function openEdit(id: string) {
    setCardMenuId(null)
    const body = await apiClient.getJson(`/api/v1/suppliers/${id}`)
    const full = body as SupplierDetail
    setEditId(full.id)
    setEditDetail(full)
    setModalStep(0)
    setModalOpen(true)
  }

  async function exportActive() {
    try {
      if (tab === 'directorio') {
        const params = new URLSearchParams({ page: '1', pageSize: '1000', purpose: 'export' })
        if (debouncedSearch) params.set('q', debouncedSearch)
        if (statusFilter) params.set('status', statusFilter)
        if (typeFilter) params.set('serviceType', typeFilter)
        const body = await apiClient.getJson(`/api/v1/suppliers?${params}`)
        const data = body as SupplierListResponse
        const headers = visibleColumns.filter((key) => key !== 'actions')
        const lines = [
          headers.join(';'),
          ...(data.items ?? []).map((row) =>
            headers
              .map((key) => {
                const map: Record<string, string> = {
                  code: row.code,
                  provider: row.tradeName || row.legalName,
                  ruc: row.taxId ?? '',
                  type: categorizeServiceType(row.primaryServiceType),
                  services: String(row.serviceCount),
                  company: row.companyName,
                  contact: row.contactName ?? '',
                  email: row.email ?? '',
                  phone: row.phone ?? '',
                  status: statusLabel(row.status),
                }
                return `"${(map[key] ?? '').replaceAll('"', '""')}"`
              })
              .join(';'),
          ),
        ]
        downloadCsv('proveedores.csv', lines.join('\n'))
      }
      setToast(tx('Exportación generada'))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo exportar.'))
    }
  }

  const columnVisible = useMemo(() => new Set(visibleColumns), [visibleColumns])

  if (!session) {
    return (
      <Workspace title={tx('Proveedores')}>
        <p className="text-sm text-muted">{tx('Cargando sesión…')}</p>
      </Workspace>
    )
  }

  return (
    <Workspace title={tx('Proveedores')}>
      <div className="hisp-prov">
        <div className="headrow">
          <div>
            <div className="eyebrow">{tx('GESTIÓN ADMINISTRATIVA Y FINANCIERA')}</div>
            <h1>{tx('Proveedores')}</h1>
            <p className="subtitle">{tx('Directorio de proveedores, servicios contratados, condiciones económicas y datos técnicos asociados.')}</p>
          </div>
          <div className="actions">
            {tab === 'directorio' ? <button type="button" className="btn" onClick={() => void
  exportActive()}>{tx('⇩ Exportar')}</button> : null}
            {tab === 'directorio' && canManage ? (
              <button type="button" className="btn primary" onClick={() => { setEditId(null); setEditDetail(null); setModalStep(0); setModalOpen(true) }}>{tx('＋ Registrar proveedor')}</button>
            ) : null}
          </div>
        </div>

        <div className="tabs" role="tablist">
          {canDirectory ? (
            <button type="button" className={`tab ${tab === 'directorio' ? 'active' : ''}`} role="tab" aria-selected={tab === 'directorio'} onClick={() => { setTab('directorio'); setParams({}) }}>
              {tx('Directorio de proveedores')}
            </button>
          ) : null}
          {canContracted ? (
            <button type="button" className={`tab ${tab === 'servicios' ? 'active' : ''}`} role="tab" aria-selected={tab === 'servicios'} onClick={() => { setTab('servicios'); setParams({ seccion: 'servicios' }) }}>
              {tx('Servicios contratados')}
            </button>
          ) : null}
        </div>

        {error ? <div className="alert error" role="alert">{error}</div> : null}

        {canDirectory ? (
          <div hidden={tab !== 'directorio'}>
            <div className="kpis">
              <div className="kpi">
                <div className="kpihead">{tx('Proveedores registrados')} <span className="kpiicon">▤</span></div>
                <div className="kpinum">{summary.registered}</div>
                <div className="kpisub">{summary.registered === 0 ? tx('Sin proveedores en el alcance') : tx('Proveedores en el directorio')}</div>
              </div>
              <div className="kpi">
                <div className="kpihead">{tx('Servicios activos')} <span className="kpiicon">⌁</span></div>
                <div className="kpinum">{summary.activeServices}</div>
                <div className="kpisub">{tx('Servicios actualmente operativos')}</div>
              </div>
              <div className="kpi">
                <div className="kpihead">{tx('Por renovar / revisar')} <span className="kpiicon" style={{ background: '#fff5e8', color: '#bd8b39' }}>◷</span></div>
                <div className="kpinum">{summary.renewSoon}</div>
                <div className="kpisub">{tx('Requieren seguimiento contractual')}</div>
              </div>
              <div className="kpi">
                <div className="kpihead">{tx('Desactivados')} <span className="kpiicon" style={{ background: '#fff0f0', color: '#b96b70' }}>⊘</span></div>
                <div className="kpinum">{summary.deactivated}</div>
                <div className="kpisub">{tx('Proveedores inactivos o bloqueados')}</div>
              </div>
            </div>

            <section className="panel">
              <div className="panelhead">
                <div>
                  <h3>{tx('Directorio de proveedores')}</h3>
                  <p>{tx('Consulta los datos generales y accede al detalle de cada proveedor.')}</p>
                </div>
                <span className="pill">{tx('Vista consolidada')}</span>
              </div>

              <div className="directory-tools">
                <div className="searchbox">
                  <div className="search">
                    <span>⌕</span>
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={tx('Buscar proveedor por razón social, nombre comercial, RUC, código o contacto...')}
                      aria-label={tx('Buscar proveedor')}
                    />
                  </div>
                  <div className="searchhint">{tx('Búsqueda global en el directorio')}</div>
                </div>
                <div className="filterbox">
                  <div className="filterlabel">{'ESTADO'}</div>
                  <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option value="">{tx('Todos los estados')}</option>
                    <option value="ACTIVE">{tx('Activo')}</option>
                    <option value="INACTIVE">{tx('Inactivo')}</option>
                    <option value="EVALUATION">{tx('En evaluación')}</option>
                    <option value="BLOCKED">{tx('Bloqueado')}</option>
                  </select>
                </div>
                <div className="filterbox">
                  <div className="filterlabel">{tx('TIPO DE SERVICIO')}</div>
                  <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                    <option value="">{tx('Todos los servicios')}</option>
                    <option value="Conectividad">{tx('Conectividad')}</option>
                    <option value="Transporte">{tx('Transporte')}</option>
                    <option value="Software">{tx('Software')}</option>
                    <option value="Internet satelital">{tx('Internet satelital')}</option>
                  </select>
                </div>
                <button type="button" className="btn clearbtn" onClick={clearFilters}>{tx('↺ Limpiar filtros')}</button>
              </div>

              <div className="tabletoolbar">
                <div>
                  <b>{tx('Registros de proveedores')}</b>
                  <small>{tx('Vista configurable · Selecciona las columnas que necesitas consultar')}</small>
                </div>
                <div className="tableactions">
                  {view === 'table' ? (
                    <>
                      <div className="columnwrap">
                        <button type="button" className="btn columnbtn" onClick={() => { setDraftColumns(visibleColumns); setColumnMenuOpen((open) => !open) }}>
                          {tx('☷ Columnas')} <span>⌄</span>
                        </button>
                        <div className={`columnmenu ${columnMenuOpen ? 'show' : ''}`}>
                          <div className="columnmenuhead">
                            <b>{tx('Personalizar columnas')}</b>
                            <button type="button" aria-label={tx('Cerrar')} onClick={() => setColumnMenuOpen(false)}>×</button>
                          </div>
                          <p>{tx('Marca las columnas que deseas mostrar en la tabla.')}</p>
                          {DIRECTORY_COLUMNS.map((col) => (
                            <label key={col.key} className="columncheck">
                              <input
                                type="checkbox"
                                checked={draftColumns.includes(col.key)}
                                disabled={col.locked}
                                onChange={(e) => {
                                  setDraftColumns((prev) => e.target.checked ? [...prev, col.key] : prev.filter((key) => key !== col.key))
                                }}
                              />
                              {tx(col.label)}{col.locked ? ' *' : ''}
                            </label>
                          ))}
                          <div className="columnmenufoot">
                            <button type="button" className="btn" onClick={() => setDraftColumns(DEFAULT_VISIBLE_COLUMNS)}>{tx('Restablecer')}</button>
                            <button type="button" className="btn primary" onClick={applyColumns}>{tx('Aplicar')}</button>
                          </div>
                        </div>
                      </div>
                      <span className="viewcount">{visibleCount} {'columnas visibles'}</span>
                    </>
                  ) : null}
                  <ViewModeToggle listActive={view === 'table'} onList={() => setDirectoryView('table')} onBlocks={() => setDirectoryView('cards')} />
                </div>
              </div>

              <div className="directory-body">
              {loading && rows.length === 0 ? <div className="empty">{tx('Cargando directorio…')}</div> : null}

              {!loading && rows.length === 0 ? (
                <div className="empty">
                  <div className="emptyicon">▤</div>
                  <b>{tx('Todavía no hay proveedores registrados')}</b>
                  <p>{tx('Registre el primer proveedor para construir el directorio multiempresa.')}</p>
                  {canManage ? (
                    <button type="button" className="btn primary" style={{ marginTop: 12 }} onClick={() => { setEditId(null); setEditDetail(null); setModalStep(0); setModalOpen(true) }}>
                      {tx('Registrar primer proveedor')}
                    </button>
                  ) : null}
                </div>
              ) : null}

              {rows.length > 0 && view === 'table' ? (
                <div className="tablewrap">
                  <table className="directorytable">
                    <thead>
                      <tr>
                        {DIRECTORY_COLUMNS.filter((col) => columnVisible.has(col.key)).map((col) => (
                          <th key={col.key}>{tx(col.label).toUpperCase()}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.id}>
                          {columnVisible.has('code') ? <td><span className="codebadge">{row.code}</span></td> : null}
                          {columnVisible.has('provider') ? (
                            <td>
                              <div className="provider-cell">
                                <span className="provlogo">{initials(row.tradeName || row.legalName)}</span>
                                <div>
                                  <div className="provname">{row.tradeName || row.legalName}</div>
                                  <div className="provcode">{row.code}{row.tradeName ? ` · ${row.legalName}` : ''}</div>
                                </div>
                              </div>
                            </td>
                          ) : null}
                          {columnVisible.has('ruc') ? <td className="rucvalue">{row.taxId ?? '—'}</td> : null}
                          {columnVisible.has('type') ? <td><span className="typechip">{categorizeServiceType(row.primaryServiceType)}</span></td> : null}
                          {columnVisible.has('services') ? <td className="servicecount">{row.serviceCount}</td> : null}
                          {columnVisible.has('company') ? <td className="companyvalue">{row.companyName}</td> : null}
                          {columnVisible.has('contact') ? <td className="contactvalue">{row.contactName ?? '—'}</td> : null}
                          {columnVisible.has('email') ? <td>{row.email ?? '—'}</td> : null}
                          {columnVisible.has('phone') ? <td>{row.phone ?? '—'}</td> : null}
                          {columnVisible.has('status') ? (
                            <td>
                              <span className={`pill ${statusTone(row.status) === 'on' ? '' : statusTone(row.status)}`}>
                                ● {statusLabel(row.status)}
                              </span>
                            </td>
                          ) : null}
                          {columnVisible.has('actions') ? (
                            <td className="actions-cell">
                              <div className="rowactions">
                                <button type="button" className="rowaction" onClick={() => void
  openDetail(row.id)}>{tx('Ver')}</button>
                                {canManage ? (
                                  <button
                                    type="button"
                                    className="rowaction"
                                    onClick={() => void (async () => {
                                      const body = await apiClient.getJson(`/api/v1/suppliers/${row.id}`)
                                      const full = body as SupplierDetail
                                      setEditId(full.id)
                                      setEditDetail(full)
                                      setModalStep(0)
                                      setModalOpen(true)
                                    })()}
                                  >
                                    {tx('Editar')}
                                  </button>
                                ) : null}
                                {canManage ? (
                                  <button type="button" className="rowaction" onClick={() => void
  removeSupplier(row.id, row.tradeName || row.legalName)}>{tx('Eliminar')}</button>
                                ) : null}
                              </div>
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {rows.length > 0 && view === 'cards' ? (
                <div className="provider-card-grid">
                  {rows.map((row, index) => {
                    const displayName = row.tradeName || row.legalName
                    const tone = statusTone(row.status)
                    const serviceTypes = cardServiceTypes(row)
                    const description = row.notes?.trim() || tx('Sin descripción registrada')
                    const contact = row.contactName?.trim() || [row.email, row.phone].filter(Boolean).join(' · ') || tx('Sin contacto registrado')
                    return (
                      <article
                        className="provider-card"
                        key={row.id}
                        style={{ animationDelay: `${(index % 3) * 0.08}s` }}
                        onClick={() => void
  openDetail(row.id)}
                        onKeyDown={(event) => {
                          if (event.target !== event.currentTarget) return
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            void
  openDetail(row.id)
                          }
                        }}
                        tabIndex={0}
                      >
                        <div className="provider-card-cover">
                          <div className="provider-card-cover-top">
                            <span className="provider-card-micro">{tx('DIRECTORIO DE PROVEEDORES')}</span>
                            <span className={`provider-card-status ${tone}`}>
                              <i />
                              {statusLabel(row.status).toUpperCase()}
                            </span>
                          </div>
                          <div className="provider-card-cover-body">
                            <span className="provider-card-avatar">{initials(displayName)}</span>
                            <div>
                              <h3>{displayName}</h3>
                              <p>{row.code} {tx('· Proveedor registrado')}</p>
                            </div>
                          </div>
                        </div>
                        <div className="provider-card-body">
                          <div className="provider-card-name">
                            <div>
                              <h4>{displayName}</h4>
                              <p>{row.tradeName ? row.legalName : tx('Razón social registrada')}</p>
                            </div>
                            <div className="provider-card-morewrap">
                              <button
                                type="button"
                                className="provider-card-more"
                                aria-label={tx('Acciones de {v0}', { v0: displayName })}
                                aria-expanded={cardMenuId === row.id}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  setCardMenuId((current) => (current === row.id ? null : row.id))
                                }}
                              >
                                ···
                              </button>
                              {cardMenuId === row.id ? (
                                <div className="provider-card-menu" onClick={(event) => event.stopPropagation()}>
                                  <button type="button" onClick={() => void
  openDetail(row.id)}>{tx('Ver detalle')}</button>
                                  {canManage ? (
                                    <button type="button" onClick={() => void
  openEdit(row.id)}>{tx('Editar')}</button>
                                  ) : null}
                                  {canManage ? (
                                    <button type="button" onClick={() => void
  removeSupplier(row.id, row.tradeName || row.legalName)}>{tx('Eliminar')}</button>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <p className="provider-card-desc">{description}</p>
                          <div className="provider-card-details">
                            <div className="provider-card-detail">
                              <label>RUC</label>
                              <b>{row.taxId || tx('Sin RUC')}</b>
                            </div>
                            <div className="provider-card-detail">
                              <label>{tx('TIPO DE SERVICIO')}</label>
                              <b className="provider-card-chips">
                                {serviceTypes.map((type) => (
                                  <span className="provider-card-chip" key={type}>{type}</span>
                                ))}
                              </b>
                            </div>
                            <div className="provider-card-detail">
                              <label>{tx('SERVICIOS CONTRATADOS')}</label>
                              <b>{formatServiceCount(row.serviceCount)}</b>
                            </div>
                            <div className="provider-card-detail">
                              <label>{tx('EMPRESA CONTRATANTE')}</label>
                              <b>{row.companyName || '—'}</b>
                            </div>
                            <div className="provider-card-detail full">
                              <label>{tx('CONTACTO PRINCIPAL')}</label>
                              <b>{contact}</b>
                            </div>
                          </div>
                          <div className="provider-card-foot">
                            <span className={`provider-card-footstatus ${tone}`}>
                              <i />
                              {cardFooterStatus(row.status)}
                            </span>
                            <div className="provider-card-actions">
                              <button
                                type="button"
                                className="provider-card-action"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  void
  openDetail(row.id)
                                }}
                              >
                                {tx('◉ Ver detalle')}
                              </button>
                              {canManage ? (
                                <button
                                  type="button"
                                  className="provider-card-action"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    void
  openEdit(row.id)
                                  }}
                                >
                                  {tx('✎ Editar')}
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : null}
              </div>

              <div className="directory-pagination">
                <div>
                  <span>{tx('Mostrando')} {from}–{to} de {total} proveedores</span>
                </div>
                <div className="pager">
                  <label>
                    {tx('Filas')}{' '}
                    <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}>
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                    </select>
                  </label>
                  <button type="button" className="pagerbtn" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label={tx('Página anterior')}>‹</button>
                  <span>{page} / {pageCount}</span>
                  <button type="button" className="pagerbtn" disabled={page >= pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))} aria-label={tx('Página siguiente')}>›</button>
                </div>
              </div>
            </section>
          </div>
        ) : null}

        {detailLoading ? <div className="toast">{tx('Cargando ficha…')}</div> : null}
        {toast ? <div className="toast">{toast}</div> : null}

        {detail ? (
          <div className="detailback" onClick={() => setDetail(null)}>
            <div className="detailpanel" onClick={(e) => e.stopPropagation()}>
              <div className="panelhead" style={{ border: 0, padding: 0, marginBottom: 16 }}>
                <div>
                  <div className="eyebrow">{tx('FICHA DEL PROVEEDOR')}</div>
                  <h3 style={{ fontSize: 20 }}>{detail.tradeName || detail.legalName}</h3>
                  <p>{detail.code} · {detail.taxId ? `RUC ${detail.taxId}` : tx('Sin RUC')} · {detail.companyName}</p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <span className={`pill ${statusTone(detail.status) === 'on' ? '' : statusTone(detail.status)}`}>{statusLabel(detail.status)}</span>
                  {canManage ? (
                    <button type="button" className="btn" onClick={() => void
  removeSupplier(detail.id, detail.tradeName || detail.legalName)}>{tx('Eliminar')}</button>
                  ) : null}
                  {canManage ? (
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => {
                        setEditId(detail.id)
                        setEditDetail(detail)
                        setDetail(null)
                        setModalStep(0)
                        setModalOpen(true)
                      }}
                    >
                      {tx('Editar proveedor')}
                    </button>
                  ) : null}
                  <button type="button" className="btn" onClick={() => setDetail(null)}>{tx('Cerrar')}</button>
                </div>
              </div>
              <div className="detailsection">
                <h4>{tx('Identificación')}</h4>
                <div className="detailgrid">
                  <div className="detailbox"><small>{tx('Razón social')}</small><b>{detail.legalName}</b></div>
                  <div className="detailbox"><small>{tx('Nombre comercial')}</small><b>{detail.tradeName || '—'}</b></div>
                  <div className="detailbox"><small>{tx('Tipo de persona')}</small><b>{detail.personType || '—'}</b></div>
                  <div className="detailbox"><small>{tx('Dirección fiscal')}</small><b>{detail.address || '—'}</b></div>
                  <div className="detailbox"><small>{tx('Correo')}</small><b>{detail.email || '—'}</b></div>
                  <div className="detailbox"><small>{tx('Teléfono')}</small><b>{detail.phone || '—'}</b></div>
                </div>
              </div>
              <div className="detailsection">
                <h4>{tx('Servicios vinculados')}</h4>
                {(detail.services ?? []).length === 0 ? <p className="hint">{tx('Sin servicios asociados.')}</p> : null}
                {(detail.services ?? []).map((service) => (
                  <div className="detailbox" key={service.id} style={{ marginBottom: 8 }}>
                    <b>{service.name}</b>
                    <small style={{ marginTop: 6 }}>{String(service.serviceType ?? tx('Servicio'))} · {String(service.status ?? '—')} · {String(service.capacity ?? '—')} · {String(service.serviceIdentifier ?? service.contractNumber ?? '—')}</small>
                  </div>
                ))}
              </div>
              <div className="detailsection">
                <h4>{tx('Contactos y escalamiento')}</h4>
                {(detail.contacts ?? []).map((contact) => (
                  <div className="detailbox" key={contact.id} style={{ marginBottom: 8 }}>
                    <b>{contact.name}{contact.isPrimary ? tx(' · Principal') : ''}</b>
                    <small style={{ marginTop: 6 }}>{tx('Nivel')} {contact.level} · {contact.role || '—'} · {contact.phone || '—'} · {contact.email || '—'}</small>
                  </div>
                ))}
                {detail.supportHours ? <p className="hint">{detail.supportHours}</p> : null}
              </div>
              <div className="detailsection">
                <h4>{tx('Auditoría')}</h4>
                <div className="detailgrid">
                  <div className="detailbox"><small>{tx('Creado')}</small><b>{new Date(detail.createdAt).toLocaleString()}</b></div>
                  <div className="detailbox"><small>{tx('Última modificación')}</small><b>{new Date(detail.updatedAt).toLocaleString()}</b></div>
                </div>
                <div style={{ marginTop: 10 }}>
                  {(detail.audit ?? []).slice(0, 8).map((item) => (
                    <div key={item.id} className="hint" style={{ marginTop: 4 }}>
                      {new Date(item.createdAt).toLocaleString()} · {item.action} · {item.userName || tx('Sistema')}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {serviceDetail ? (
          <div className="detailback" onClick={() => setServiceDetail(null)}>
            <div className="detailpanel" onClick={(e) => e.stopPropagation()}>
              <div className="panelhead" style={{ border: 0, padding: 0, marginBottom: 16 }}>
                <div>
                  <div className="eyebrow">{tx('DETALLE DEL SERVICIO')}</div>
                  <h3 style={{ fontSize: 18 }}>{serviceDetail.name}</h3>
                  <p>{serviceDetail.supplierName} · {serviceDetail.supplierCode}</p>
                </div>
                <button type="button" className="btn" onClick={() => setServiceDetail(null)}>{tx('Cerrar')}</button>
              </div>
              <div className="detailgrid">
                <div className="detailbox"><small>{tx('Estado')}</small><b>{serviceDetail.status || '—'}</b></div>
                <div className="detailbox"><small>{tx('Tipo')}</small><b>{serviceDetail.serviceType || '—'}</b></div>
                <div className="detailbox"><small>{tx('Capacidad')}</small><b>{serviceDetail.capacity || '—'}</b></div>
                <div className="detailbox"><small>{tx('Empresa')}</small><b>{serviceDetail.companyName}</b></div>
                <div className="detailbox"><small>{tx('Referencia')}</small><b>{serviceDetail.serviceIdentifier || serviceDetail.contractNumber || '—'}</b></div>
                <div className="detailbox"><small>{tx('Cliente / sede')}</small><b>{serviceDetail.clientLabel || serviceDetail.serviceAddress || '—'}</b></div>
              </div>
              {serviceDetail.description ? <p className="hint" style={{ marginTop: 14 }}>{serviceDetail.description}</p> : null}
            </div>
          </div>
        ) : null}

        {modalOpen ? (
          <SupplierRegisterModal
            key={editId ?? 'new'}
            session={session}
            canBank={canBank}
            initialStep={modalStep}
            editId={editId}
            initialDetail={editDetail}
            onClose={() => { setModalOpen(false); setEditId(null); setEditDetail(null) }}
            onSaved={() => {
              setModalOpen(false)
              setEditId(null)
              setEditDetail(null)
              setToast(editId ? tx('Proveedor actualizado') : tx('Proveedor registrado correctamente'))
              setPage(1)
            }}
          />
        ) : null}
      </div>
      {canContracted ? (
        <div hidden={tab !== 'servicios'}>
          <ServiceRecordsPage embedded />
        </div>
      ) : tab === 'servicios' ? (
        <p className="text-sm text-muted">{tx('No tiene permiso para consultar servicios contratados.')}</p>
      ) : null}
      {dialog}
    </Workspace>
  )
}

function cardServiceTypes(row: SupplierListItem): string[] {
  const values = [
    ...(row.servicesPreview ?? []).map((item) => item.serviceType || item.name),
    row.primaryServiceType,
  ]
  const labels = values
    .map((value) => (value?.trim() ? categorizeServiceType(value) : ''))
    .filter(Boolean)
  const unique = Array.from(new Set(labels))
  return unique.length > 0 ? unique : [categorizeServiceType(row.primaryServiceType)]
}

function formatServiceCount(count: number): string {
  const padded = String(count).padStart(2, '0')
  return count === 1 ? tx('{v0} servicio registrado', { v0: padded }) : tx('{v0} servicios registrados', { v0: padded })
}

function cardFooterStatus(status: string): string {
  const tone = statusTone(status)
  const label = statusLabel(status)
  if (tone === 'on')
  return tx('Proveedor activo')
  if (tone === 'warn')
  return tx('Requiere revisión')
  if (label === 'Inactivo')
  return tx('Proveedor inactivo')
  if (label === 'Bloqueado')
  return tx('Proveedor bloqueado')
  return label
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
