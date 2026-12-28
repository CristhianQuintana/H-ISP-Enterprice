import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './network-nodes-page.css'
import {
  feeLabel,
  statusTone,
  type NetworkNodeItem,
  type NetworkNodesResponse,
  type NetworkNodesSummary,
} from './network-types.ts'

type ViewMode = 'table' | 'blocks'

const emptySummary: NetworkNodesSummary = {
  total: 0,
  localities: 0,
  companies: 0,
  byType: { PRIMARY: 0, DISTRIBUTION: 0, ACCESS: 0 },
  byStatus: { ACTIVE: 0, WARNING: 0, INACTIVE: 0, IMPLEMENTING: 0 },
  propertyFiles: 0,
  operative: 0,
}

export function NetworkNodesPage() {
  const navigate = useNavigate()
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('network_nodes.manage') ?? false
  const companies = session?.companies ?? []
  const activeCompanyId = session?.activeCompanyId ?? ''

  const [view, setView] = useState<ViewMode>(() => (sessionStorage.getItem('hisp-nodes-view') as ViewMode) || 'table')
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [rows, setRows] = useState<NetworkNodeItem[]>([])
  const [total, setTotal] = useState(0)
  const [pageCount, setPageCount] = useState(1)
  const [summary, setSummary] = useState<NetworkNodesSummary>(emptySummary)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<NetworkNodeItem | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    sessionStorage.setItem('hisp-nodes-view', view)
  }, [view])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const loadSummary = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      if (companyId || activeCompanyId) params.set('companyId', companyId || activeCompanyId)
      const body = (await apiClient.getJson(`/api/v1/network-nodes/summary?${params}`)) as NetworkNodesSummary
      setSummary(body)
    } catch {
      setSummary(emptySummary)
    }
  }, [activeCompanyId, companyId])

  const loadNodes = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (companyId) params.set('companyId', companyId)
      else if (activeCompanyId) params.set('companyId', activeCompanyId)
      if (debounced) params.set('q', debounced)
      if (status) params.set('status', status)
      if (type) params.set('type', type)
      params.set('page', String(page))
      params.set('pageSize', String(pageSize))
      params.set('sortBy', 'name')
      params.set('sortOrder', 'asc')
      const body = (await apiClient.getJson(`/api/v1/network-nodes?${params}`)) as NetworkNodesResponse
      setRows(Array.isArray(body.items) ? body.items : [])
      setTotal(body.total ?? 0)
      setPageCount(body.pageCount ?? 1)
      if (body.page && body.page !== page) setPage(body.page)
    } catch (caught) {
      console.error('network-nodes directory failed', caught)
      setRows([])
      setTotal(0)
      setError(caught instanceof ApiError ? caught.message : 'No se pudo consultar los nodos.')
    } finally {
      setLoading(false)
    }
  }, [activeCompanyId, companyId, debounced, page, pageSize, status, type])

  useEffect(() => {
    void loadSummary()
  }, [loadSummary])

  useEffect(() => {
    void loadNodes()
  }, [loadNodes])

  useEffect(() => {
    setPage(1)
  }, [debounced, status, type, companyId, pageSize])

  async function openDetail(id: string) {
    setSelectedId(id)
    setDetailLoading(true)
    document.body.style.overflow = 'hidden'
    try {
      const body = (await apiClient.getJson(`/api/v1/network-nodes/${id}`)) as NetworkNodeItem
      setDetail(body)
    } catch (caught) {
      setDetail(null)
      setError(caught instanceof ApiError ? caught.message : 'No se pudo cargar la ficha del nodo.')
      closeDetail()
    } finally {
      setDetailLoading(false)
    }
  }

  function closeDetail() {
    setSelectedId(null)
    setDetail(null)
    document.body.style.overflow = ''
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') closeDetail()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function clearFilters() {
    setSearch('')
    setDebounced('')
    setStatus('')
    setType('')
    setCompanyId('')
    setPage(1)
  }

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  const drawerOpen = Boolean(selectedId)

  return (
    <Workspace title="Nodos">
      <div className="nn-page">
        <div className="nn-pagehead">
          <div>
            <div className="eyebrow">OPERACIÓN DE RED · INFRAESTRUCTURA</div>
            <h1>Nodos</h1>
            <p className="lead">Directorio y administración de los puntos de infraestructura de red.</p>
          </div>
          <div className="nn-actions">
            <button type="button" className="nn-btn" disabled title="La exportación se habilitará en una siguiente entrega">
              ↓ Exportar
            </button>
            {canManage ? (
              <Link className="nn-btn primary" to="/infraestructura/nodos/nuevo">
                ＋ Registrar nodo
              </Link>
            ) : null}
          </div>
        </div>

        {toast ? <div className="nn-toast">{toast}</div> : null}

        <section className="nn-metrics">
          <div className="nn-metric" style={{ ['--accent' as string]: '#168d94' }}>
            <div className="label">Infraestructura registrada</div>
            <div className="value">
              {summary.total} <small>nodos</small>
            </div>
            <div className="hint">
              {summary.localities} localidades · {summary.companies} empresas
            </div>
          </div>
          <div className="nn-metric" style={{ ['--accent' as string]: '#1c9b79' }}>
            <div className="label">Distribución por tipo</div>
            <div className="value">
              {summary.byType.PRIMARY} / {summary.byType.DISTRIBUTION} / {summary.byType.ACCESS}
            </div>
            <div className="hint">Principal · Distribución · Acceso</div>
          </div>
          <div className="nn-metric" style={{ ['--accent' as string]: '#d29b38' }}>
            <div className="label">Estado de operación</div>
            <div className="value">
              {summary.operative} <small>de {summary.total}</small>
            </div>
            <div className="hint">
              <i className="nn-mini-dot green" /> {summary.byStatus.ACTIVE} operativos
              <i className="nn-mini-dot amber" /> {summary.byStatus.WARNING} alerta
              <i className="nn-mini-dot red" /> {summary.byStatus.INACTIVE} inactivos
              {summary.byStatus.IMPLEMENTING ? (
                <>
                  <i className="nn-mini-dot blue" /> {summary.byStatus.IMPLEMENTING} en implementación
                </>
              ) : null}
            </div>
          </div>
          <div className="nn-metric" style={{ ['--accent' as string]: '#8998a5' }}>
            <div className="label">Gestión de predios</div>
            <div className="value">
              {summary.propertyFiles} <small>fichas</small>
            </div>
            <div className="hint">Responsables y acuerdos asociados</div>
          </div>
        </section>

        <section className="nn-panel">
          <div className="nn-toolbar">
            <div>
              <h2>Directorio de nodos</h2>
              <div className="sub">Consulta, busca y administra los nodos registrados en la infraestructura.</div>
            </div>
            <div className="nn-filters">
              <div className="nn-search">
                <span>⌕</span>
                <input
                  className="nn-control"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por código, nodo, ubicación o responsable..."
                />
              </div>
              <select className="nn-control" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Todos los estados</option>
                <option value="ACTIVE">Operativo</option>
                <option value="WARNING">Alerta</option>
                <option value="INACTIVE">Inactivo</option>
                <option value="IMPLEMENTING">En implementación</option>
              </select>
              <select className="nn-control" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">Todos los tipos</option>
                <option value="PRIMARY">Principal</option>
                <option value="DISTRIBUTION">Distribución</option>
                <option value="ACCESS">Acceso</option>
              </select>
              <select className="nn-control" value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                <option value="">Todas las empresas</option>
                {companies.map((company) => (
                  <option key={company.companyId} value={company.companyId}>
                    {company.legalName}
                  </option>
                ))}
              </select>
              <button type="button" className="nn-btn" onClick={clearFilters}>
                Limpiar filtros
              </button>
            </div>
          </div>

          <div className="nn-viewrow">
            <div className="nn-resultcount">
              Mostrando <b>{loading ? '…' : `${total} nodos`}</b>
            </div>
            <div className="nn-viewtoggle">
              <button type="button" className={view === 'table' ? 'active' : ''} onClick={() => setView('table')}>
                ▤ Tabla
              </button>
              <button type="button" className={view === 'blocks' ? 'active' : ''} onClick={() => setView('blocks')}>
                ▦ Bloques
              </button>
            </div>
          </div>

          {error ? (
            <div className="nn-error">
              {error}{' '}
              <button type="button" className="nn-btn" onClick={() => void loadNodes()}>
                Reintentar
              </button>
            </div>
          ) : null}
          {loading ? <div className="nn-loading">Cargando directorio…</div> : null}
          {!loading && !error && rows.length === 0 ? (
            <div className="nn-empty">
              <b>{debounced || status || type || companyId ? 'Sin resultados para los filtros aplicados.' : 'Todavía no hay nodos registrados.'}</b>
              {canManage && !debounced && !status && !type ? (
                <div style={{ marginTop: 12 }}>
                  <Link className="nn-btn primary" to="/infraestructura/nodos/nuevo">
                    Registrar primer nodo
                  </Link>
                </div>
              ) : null}
            </div>
          ) : null}

          {!loading && rows.length > 0 && view === 'table' ? (
            <div className="nn-tablewrap">
              <table className="nn-table">
                <thead>
                  <tr>
                    <th>Nodo</th>
                    <th>Ubicación</th>
                    <th>Tipo</th>
                    <th>Responsable / predio</th>
                    <th>Acuerdo</th>
                    <th>Empresa</th>
                    <th>Estado</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((node) => {
                    const tone = statusTone(node.operationalStatus)
                    return (
                      <tr
                        key={node.id}
                        className={selectedId === node.id ? 'selected' : ''}
                        onClick={() => void openDetail(node.id)}
                      >
                        <td>
                          <div className="nn-node-name">{node.name}</div>
                          <div className="nn-node-code">{node.code}</div>
                        </td>
                        <td>
                          <span className="nn-location">
                            <i className="nn-dot" style={{ background: node.markerColor }} />
                            {node.placeLabel || 'Ubicación pendiente'}
                          </span>
                        </td>
                        <td>
                          <span className="nn-type-pill">{node.nodeTypeLabel}</span>
                        </td>
                        <td title={node.landlordName || undefined}>{node.landlordName || '—'}</td>
                        <td title={node.agreementCondition || undefined}>{node.agreementCondition || '—'}</td>
                        <td>
                          <span className="nn-company">{node.companyName || '—'}</span>
                        </td>
                        <td>
                          <span className={`nn-status ${tone || 'pending'}`}>{node.operationalStatusLabel}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="nn-more"
                            aria-label="Ver ficha"
                            onClick={(event) => {
                              event.stopPropagation()
                              void openDetail(node.id)
                            }}
                          >
                            ↗
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : null}

          {!loading && rows.length > 0 && view === 'blocks' ? (
            <div className="nn-cards">
              {rows.map((node) => {
                const tone = statusTone(node.operationalStatus)
                return (
                  <article key={node.id} className="nn-card" onClick={() => void openDetail(node.id)}>
                    <div className="nn-photo">
                      {node.primaryPhotoUrl ? (
                        <img src={node.primaryPhotoUrl} alt={node.name} />
                      ) : (
                        <div className="nn-placeholder">Infraestructura · {node.code}</div>
                      )}
                      <span className="tag">{node.code}</span>
                      <span className={`nn-status ${tone || 'pending'}`}>{node.operationalStatusLabel}</span>
                    </div>
                    <div className="nn-cardbody">
                      <div className="nn-cardhead">
                        <div>
                          <h3>{node.name}</h3>
                          <small>
                            {node.nodeTypeLabel} · {node.companyName || '—'}
                          </small>
                        </div>
                        <i className="nn-nodecolor" style={{ background: node.markerColor }} />
                      </div>
                      <div className="nn-address">⌖ <span>{node.placeLabel || 'Ubicación pendiente'}</span></div>
                      <div className="nn-cardmeta">
                        <div>
                          <label>Responsable</label>
                          <b>{node.landlordName || '—'}</b>
                        </div>
                        <div>
                          <label>Acuerdo</label>
                          <b>{node.agreementCondition || '—'}</b>
                        </div>
                      </div>
                      <div className="nn-cardfoot">
                        <span>{feeLabel(node)}</span>
                        <b className="nn-link">Ver ficha →</b>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : null}

          <div className="nn-pagination">
            <span>
              Mostrando {from}–{to} de {total} nodos
            </span>
            <div className="nn-pages">
              <select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} aria-label="Registros por página">
                {[10, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}/pág.
                  </option>
                ))}
              </select>
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                ‹
              </button>
              <button type="button" className="active">
                {page}
              </button>
              <button type="button" disabled={page >= pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))}>
                ›
              </button>
            </div>
          </div>
        </section>
      </div>

      <div className={`nn-drawer-backdrop${drawerOpen ? ' show' : ''}`} onClick={closeDetail} />
      <aside className={`nn-drawer${drawerOpen ? ' show' : ''}`} aria-hidden={!drawerOpen}>
        <div className="nn-drawer-top">
          <div>
            <div className="eyebrow">FICHA DE INFRAESTRUCTURA</div>
            <div className="nn-drawer-kicker">{detail?.code || '…'}</div>
          </div>
          <button type="button" className="nn-drawer-close" aria-label="Cerrar" onClick={closeDetail}>
            ✕
          </button>
        </div>
        <div className="nn-drawer-scroll">
          {detailLoading || !detail ? (
            <div className="nn-loading">Cargando ficha…</div>
          ) : (
            <>
              <div className="nn-drawer-hero">
                <div className="nn-drawer-visual">
                  {detail.primaryPhotoUrl ? (
                    <img src={detail.primaryPhotoUrl} alt={detail.name} />
                  ) : (
                    <div className="nn-placeholder">Infraestructura · {detail.code}</div>
                  )}
                </div>
                <div className="nn-drawer-titleline">
                  <div>
                    <h2>{detail.name}</h2>
                    <p>{detail.placeLabel || 'Ubicación pendiente'}</p>
                  </div>
                  <span className={`nn-status ${statusTone(detail.operationalStatus) || 'pending'}`}>
                    {detail.operationalStatusLabel}
                  </span>
                </div>
              </div>

              <section className="nn-drawer-section">
                <div className="nn-section-heading">
                  <span>01</span>
                  <div>
                    <h3>Identificación del nodo</h3>
                    <p>Clasificación y pertenencia organizacional.</p>
                  </div>
                </div>
                <div className="nn-detail-grid">
                  <div className="nn-detail-item">
                    <label>Código</label>
                    <b>{detail.code}</b>
                  </div>
                  <div className="nn-detail-item">
                    <label>Tipo de nodo</label>
                    <b>{detail.nodeTypeLabel}</b>
                  </div>
                  <div className="nn-detail-item">
                    <label>Empresa responsable</label>
                    <b>{detail.companyName || '—'}</b>
                  </div>
                  <div className="nn-detail-item">
                    <label>Estado operativo</label>
                    <b>{detail.operationalStatusLabel}</b>
                  </div>
                </div>
              </section>

              <section className="nn-drawer-section">
                <div className="nn-section-heading">
                  <span>02</span>
                  <div>
                    <h3>Ubicación</h3>
                    <p>Referencia geográfica registrada.</p>
                  </div>
                </div>
                <div className="nn-location-card">
                  <div className="nn-location-pin">⌖</div>
                  <div>
                    <b>{detail.placeLabel || 'Ubicación pendiente de georreferenciación'}</b>
                    <small>
                      {detail.hasCoordinates
                        ? `Lat. ${detail.latitude?.toFixed(3)} · Long. ${detail.longitude?.toFixed(3)}`
                        : 'Ubicación pendiente de georreferenciación'}
                    </small>
                    {detail.address ? <small>{detail.address}</small> : null}
                    {detail.hasCoordinates ? (
                      <a
                        className="nn-map-link"
                        href={`https://www.google.com/maps?q=${detail.latitude},${detail.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Ver en mapa ↗
                      </a>
                    ) : null}
                  </div>
                </div>
              </section>

              <section className="nn-drawer-section">
                <div className="nn-section-heading">
                  <span>03</span>
                  <div>
                    <h3>Responsable y predio</h3>
                    <p>Información del titular o responsable del espacio.</p>
                  </div>
                </div>
                <div className="nn-detail-item wide">
                  <label>Arrendador / responsable</label>
                  <b>{detail.landlordName || '—'}</b>
                </div>
                <div className="nn-detail-item wide">
                  <label>Condición del acuerdo</label>
                  <b>{detail.agreementCondition || '—'}</b>
                </div>
              </section>

              <section className="nn-drawer-section">
                <div className="nn-section-heading">
                  <span>04</span>
                  <div>
                    <h3>Condición económica</h3>
                    <p>Resumen de las condiciones registradas.</p>
                  </div>
                </div>
                <div className="nn-economic-card">
                  <small>Concepto / importe registrado</small>
                  <strong>{feeLabel(detail)}</strong>
                  <span>{detail.coveredService || detail.agreementNotes || 'Condición referencial del acuerdo del predio.'}</span>
                </div>
              </section>
            </>
          )}
        </div>
        <div className="nn-drawer-footer">
          <button type="button" className="nn-btn" onClick={closeDetail}>
            Cerrar ficha
          </button>
          {canManage && detail ? (
            <button type="button" className="nn-btn primary" onClick={() => navigate(`/infraestructura/nodos/${detail.id}/editar`)}>
              Editar nodo
            </button>
          ) : null}
        </div>
      </aside>
    </Workspace>
  )
}
