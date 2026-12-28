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
import './suppliers-page.css'

const emptySummary: SupplierSummary = { registered: 0, activeServices: 0, renewSoon: 0, deactivated: 0 }

export function SuppliersPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('suppliers.manage') ?? false
  const canBank = Boolean(session?.permissions.includes('suppliers.banking.manage') || session?.permissions.includes('suppliers.banking.view'))
  const canDirectory = Boolean(session?.permissions.includes('suppliers.view') || session?.permissions.includes('suppliers.manage'))
  const canContracted = Boolean(
    session?.permissions.includes('company_service_records.view')
    || session?.permissions.includes('company_service_records.manage')
    || session?.permissions.includes('services.view')
    || session?.permissions.includes('services.manage'),
  )
  const [params, setParams] = useSearchParams()
  const requestedTab = params.get('seccion') === 'servicios' ? 'servicios' : 'directorio'

  const [tab, setTab] = useState<'directorio' | 'servicios'>(() => {
    if (requestedTab === 'servicios' && canContracted) return 'servicios'
    if (!canDirectory && canContracted) return 'servicios'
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
      if (!raw) return DEFAULT_VISIBLE_COLUMNS
      const parsed = JSON.parse(raw) as DirectoryColumnKey[]
      const locked = DIRECTORY_COLUMNS.filter((col) => col.locked).map((col) => col.key)
      return Array.from(new Set([...parsed, ...locked]))
    } catch {
      return DEFAULT_VISIBLE_COLUMNS
    }
  })
  const [columnMenuOpen, setColumnMenuOpen] = useState(false)
  const [draftColumns, setDraftColumns] = useState<DirectoryColumnKey[]>(visibleColumns)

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
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : 'No se pudo cargar el directorio.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadDirectory()
    return () => { cancelled = true }
  }, [session, canDirectory, page, pageSize, debouncedSearch, statusFilter, typeFilter, toast])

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
    setDetailLoading(true)
    setError(null)
    try {
      const body = await apiClient.getJson(`/api/v1/suppliers/${id}`)
      setDetail(body as SupplierDetail)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo abrir la ficha.')
    } finally {
      setDetailLoading(false)
    }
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
      setToast('Exportación generada')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo exportar.')
    }
  }

  const columnVisible = useMemo(() => new Set(visibleColumns), [visibleColumns])

  if (!session) {
    return (
      <Workspace title="Proveedores">
        <p className="text-sm text-muted">Cargando sesión…</p>
      </Workspace>
    )
  }

  return (
    <Workspace title="Proveedores">
      <div className="hisp-prov">
        <div className="headrow">
          <div>
            <div className="eyebrow">GESTIÓN ADMINISTRATIVA Y FINANCIERA</div>
            <h1>Proveedores</h1>
            <p className="subtitle">Directorio de proveedores, servicios contratados, condiciones económicas y datos técnicos asociados.</p>
          </div>
          <div className="actions">
            {tab === 'directorio' ? <button type="button" className="btn" onClick={() => void exportActive()}>⇩ Exportar</button> : null}
            {tab === 'directorio' && canManage ? (
              <button type="button" className="btn primary" onClick={() => { setEditId(null); setEditDetail(null); setModalStep(0); setModalOpen(true) }}>＋ Registrar proveedor</button>
            ) : null}
          </div>
        </div>

        <div className="tabs" role="tablist">
          {canDirectory ? (
            <button type="button" className={`tab ${tab === 'directorio' ? 'active' : ''}`} role="tab" aria-selected={tab === 'directorio'} onClick={() => { setTab('directorio'); setParams({}) }}>
              Directorio de proveedores
            </button>
          ) : null}
          {canContracted ? (
            <button type="button" className={`tab ${tab === 'servicios' ? 'active' : ''}`} role="tab" aria-selected={tab === 'servicios'} onClick={() => { setTab('servicios'); setParams({ seccion: 'servicios' }) }}>
              Servicios contratados
            </button>
          ) : null}
        </div>

        {error ? <div className="alert error" role="alert">{error}</div> : null}

        {tab === 'directorio' ? (
          <>
            <div className="kpis">
              <div className="kpi">
                <div className="kpihead">Proveedores registrados <span className="kpiicon">▤</span></div>
                <div className="kpinum">{summary.registered}</div>
                <div className="kpisub">{summary.registered === 0 ? 'Sin proveedores en el alcance' : 'Proveedores en el directorio'}</div>
              </div>
              <div className="kpi">
                <div className="kpihead">Servicios activos <span className="kpiicon">⌁</span></div>
                <div className="kpinum">{summary.activeServices}</div>
                <div className="kpisub">Servicios actualmente operativos</div>
              </div>
              <div className="kpi">
                <div className="kpihead">Por renovar / revisar <span className="kpiicon" style={{ background: '#fff5e8', color: '#bd8b39' }}>◷</span></div>
                <div className="kpinum">{summary.renewSoon}</div>
                <div className="kpisub">Requieren seguimiento contractual</div>
              </div>
              <div className="kpi">
                <div className="kpihead">Desactivados <span className="kpiicon" style={{ background: '#fff0f0', color: '#b96b70' }}>⊘</span></div>
                <div className="kpinum">{summary.deactivated}</div>
                <div className="kpisub">Proveedores inactivos o bloqueados</div>
              </div>
            </div>

            <section className="panel">
              <div className="panelhead">
                <div>
                  <h3>Directorio de proveedores</h3>
                  <p>Consulta los datos generales y accede al detalle de cada proveedor.</p>
                </div>
                <span className="pill">Vista consolidada</span>
              </div>

              <div className="directory-tools">
                <div className="searchbox">
                  <div className="search">
                    <span>⌕</span>
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Buscar proveedor por razón social, nombre comercial, RUC, código o contacto..."
                      aria-label="Buscar proveedor"
                    />
                  </div>
                  <div className="searchhint">Búsqueda global en el directorio</div>
                </div>
                <div className="filterbox">
                  <div className="filterlabel">ESTADO</div>
                  <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option value="">Todos los estados</option>
                    <option value="ACTIVE">Activo</option>
                    <option value="INACTIVE">Inactivo</option>
                    <option value="EVALUATION">En evaluación</option>
                    <option value="BLOCKED">Bloqueado</option>
                  </select>
                </div>
                <div className="filterbox">
                  <div className="filterlabel">TIPO DE SERVICIO</div>
                  <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                    <option value="">Todos los servicios</option>
                    <option value="Conectividad">Conectividad</option>
                    <option value="Transporte">Transporte</option>
                    <option value="Software">Software</option>
                    <option value="Internet satelital">Internet satelital</option>
                  </select>
                </div>
                <button type="button" className="btn clearbtn" onClick={clearFilters}>↺ Limpiar filtros</button>
              </div>

              <div className="tabletoolbar">
                <div>
                  <b>Registros de proveedores</b>
                  <small>Vista configurable · Selecciona las columnas que necesitas consultar</small>
                </div>
                <div className="tableactions">
                  <div className="view-toggle" role="group" aria-label="Vista del directorio">
                    <button type="button" className={`viewmode ${view === 'table' ? 'active' : ''}`} onClick={() => setDirectoryView('table')}>▤ Tabla</button>
                    <button type="button" className={`viewmode ${view === 'cards' ? 'active' : ''}`} onClick={() => setDirectoryView('cards')}>▦ Bloques</button>
                  </div>
                  {view === 'table' ? (
                    <>
                      <span className="viewcount">{visibleCount} columnas visibles</span>
                      <div className="columnwrap">
                        <button type="button" className="btn columnbtn" onClick={() => { setDraftColumns(visibleColumns); setColumnMenuOpen((open) => !open) }}>
                          ☷ Columnas <span>⌄</span>
                        </button>
                        <div className={`columnmenu ${columnMenuOpen ? 'show' : ''}`}>
                          <div className="columnmenuhead">
                            <b>Personalizar columnas</b>
                            <button type="button" aria-label="Cerrar" onClick={() => setColumnMenuOpen(false)}>×</button>
                          </div>
                          <p>Marca las columnas que deseas mostrar en la tabla.</p>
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
                              {col.label}{col.locked ? ' *' : ''}
                            </label>
                          ))}
                          <div className="columnmenufoot">
                            <button type="button" className="btn" onClick={() => setDraftColumns(DEFAULT_VISIBLE_COLUMNS)}>Restablecer</button>
                            <button type="button" className="btn primary" onClick={applyColumns}>Aplicar</button>
                          </div>
                        </div>
                      </div>
                    </>
                  ) : null}
                </div>
              </div>

              {loading ? <div className="empty">Cargando directorio…</div> : null}

              {!loading && rows.length === 0 ? (
                <div className="empty">
                  <div className="emptyicon">▤</div>
                  <b>Todavía no hay proveedores registrados</b>
                  <p>Registre el primer proveedor para construir el directorio multiempresa.</p>
                  {canManage ? (
                    <button type="button" className="btn primary" style={{ marginTop: 12 }} onClick={() => { setEditId(null); setEditDetail(null); setModalStep(0); setModalOpen(true) }}>
                      Registrar primer proveedor
                    </button>
                  ) : null}
                </div>
              ) : null}

              {!loading && rows.length > 0 && view === 'table' ? (
                <div className="tablewrap">
                  <table className="directorytable">
                    <thead>
                      <tr>
                        {DIRECTORY_COLUMNS.filter((col) => columnVisible.has(col.key)).map((col) => (
                          <th key={col.key}>{col.label.toUpperCase()}</th>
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
                            <td style={{ display: 'flex', gap: 6 }}>
                              <button type="button" className="rowaction" onClick={() => void openDetail(row.id)}>Ver</button>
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
                                  Editar
                                </button>
                              ) : null}
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {!loading && rows.length > 0 && view === 'cards' ? (
                <div className="provider-card-grid">
                  {rows.map((row) => (
                    <button type="button" className="provider-card" key={row.id} onClick={() => void openDetail(row.id)}>
                      <div className="provider-card-head">
                        <span className="provider-avatar">{initials(row.tradeName || row.legalName)}</span>
                        <span className={`pill ${statusTone(row.status) === 'on' ? '' : statusTone(row.status)}`}>{statusLabel(row.status)}</span>
                      </div>
                      <div className="provider-card-title">
                        <small>{row.code}</small>
                        <h3>{row.tradeName || row.legalName}</h3>
                        <p>{row.taxId ? `RUC ${row.taxId}` : 'Sin RUC'} · {categorizeServiceType(row.primaryServiceType)}</p>
                      </div>
                      <div className="provider-card-metrics">
                        <b>{row.companyName}</b>
                      </div>
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="directory-pagination">
                <div>
                  <span>Mostrando {from}–{to} de {total} proveedores</span>
                </div>
                <div className="pager">
                  <label>
                    Filas{' '}
                    <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}>
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                    </select>
                  </label>
                  <button type="button" className="pagerbtn" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label="Página anterior">‹</button>
                  <span>{page} / {pageCount}</span>
                  <button type="button" className="pagerbtn" disabled={page >= pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))} aria-label="Página siguiente">›</button>
                </div>
              </div>
            </section>
          </>
        ) : canContracted ? (
          <ServiceRecordsPage embedded />
        ) : (
          <p className="text-sm text-muted">No tiene permiso para consultar servicios contratados.</p>
        )}

        {detailLoading ? <div className="toast">Cargando ficha…</div> : null}
        {toast ? <div className="toast">{toast}</div> : null}

        {detail ? (
          <div className="detailback" onClick={() => setDetail(null)}>
            <div className="detailpanel" onClick={(e) => e.stopPropagation()}>
              <div className="panelhead" style={{ border: 0, padding: 0, marginBottom: 16 }}>
                <div>
                  <div className="eyebrow">FICHA DEL PROVEEDOR</div>
                  <h3 style={{ fontSize: 20 }}>{detail.tradeName || detail.legalName}</h3>
                  <p>{detail.code} · {detail.taxId ? `RUC ${detail.taxId}` : 'Sin RUC'} · {detail.companyName}</p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <span className={`pill ${statusTone(detail.status) === 'on' ? '' : statusTone(detail.status)}`}>{statusLabel(detail.status)}</span>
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
                      Editar proveedor
                    </button>
                  ) : null}
                  <button type="button" className="btn" onClick={() => setDetail(null)}>Cerrar</button>
                </div>
              </div>
              <div className="detailsection">
                <h4>Identificación</h4>
                <div className="detailgrid">
                  <div className="detailbox"><small>Razón social</small><b>{detail.legalName}</b></div>
                  <div className="detailbox"><small>Nombre comercial</small><b>{detail.tradeName || '—'}</b></div>
                  <div className="detailbox"><small>Tipo de persona</small><b>{detail.personType || '—'}</b></div>
                  <div className="detailbox"><small>Dirección fiscal</small><b>{detail.address || '—'}</b></div>
                  <div className="detailbox"><small>Correo</small><b>{detail.email || '—'}</b></div>
                  <div className="detailbox"><small>Teléfono</small><b>{detail.phone || '—'}</b></div>
                </div>
              </div>
              <div className="detailsection">
                <h4>Servicios vinculados</h4>
                {(detail.services ?? []).length === 0 ? <p className="hint">Sin servicios asociados.</p> : null}
                {(detail.services ?? []).map((service) => (
                  <div className="detailbox" key={service.id} style={{ marginBottom: 8 }}>
                    <b>{service.name}</b>
                    <small style={{ marginTop: 6 }}>{String(service.serviceType ?? 'Servicio')} · {String(service.status ?? '—')} · {String(service.capacity ?? '—')} · {String(service.serviceIdentifier ?? service.contractNumber ?? '—')}</small>
                  </div>
                ))}
              </div>
              <div className="detailsection">
                <h4>Contactos y escalamiento</h4>
                {(detail.contacts ?? []).map((contact) => (
                  <div className="detailbox" key={contact.id} style={{ marginBottom: 8 }}>
                    <b>{contact.name}{contact.isPrimary ? ' · Principal' : ''}</b>
                    <small style={{ marginTop: 6 }}>Nivel {contact.level} · {contact.role || '—'} · {contact.phone || '—'} · {contact.email || '—'}</small>
                  </div>
                ))}
                {detail.supportHours ? <p className="hint">{detail.supportHours}</p> : null}
              </div>
              <div className="detailsection">
                <h4>Auditoría</h4>
                <div className="detailgrid">
                  <div className="detailbox"><small>Creado</small><b>{new Date(detail.createdAt).toLocaleString()}</b></div>
                  <div className="detailbox"><small>Última modificación</small><b>{new Date(detail.updatedAt).toLocaleString()}</b></div>
                </div>
                <div style={{ marginTop: 10 }}>
                  {(detail.audit ?? []).slice(0, 8).map((item) => (
                    <div key={item.id} className="hint" style={{ marginTop: 4 }}>
                      {new Date(item.createdAt).toLocaleString()} · {item.action} · {item.userName || 'Sistema'}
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
                  <div className="eyebrow">DETALLE DEL SERVICIO</div>
                  <h3 style={{ fontSize: 18 }}>{serviceDetail.name}</h3>
                  <p>{serviceDetail.supplierName} · {serviceDetail.supplierCode}</p>
                </div>
                <button type="button" className="btn" onClick={() => setServiceDetail(null)}>Cerrar</button>
              </div>
              <div className="detailgrid">
                <div className="detailbox"><small>Estado</small><b>{serviceDetail.status || '—'}</b></div>
                <div className="detailbox"><small>Tipo</small><b>{serviceDetail.serviceType || '—'}</b></div>
                <div className="detailbox"><small>Capacidad</small><b>{serviceDetail.capacity || '—'}</b></div>
                <div className="detailbox"><small>Empresa</small><b>{serviceDetail.companyName}</b></div>
                <div className="detailbox"><small>Referencia</small><b>{serviceDetail.serviceIdentifier || serviceDetail.contractNumber || '—'}</b></div>
                <div className="detailbox"><small>Cliente / sede</small><b>{serviceDetail.clientLabel || serviceDetail.serviceAddress || '—'}</b></div>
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
              setToast(editId ? 'Proveedor actualizado' : 'Proveedor registrado correctamente')
              setPage(1)
            }}
          />
        ) : null}
      </div>
    </Workspace>
  )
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
