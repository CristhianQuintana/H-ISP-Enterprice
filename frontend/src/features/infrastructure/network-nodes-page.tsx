import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { ViewModeToggle } from '../shell/view-mode-toggle.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './network-nodes-page.css'
import { tx } from '../../shared/i18n/i18n.tsx'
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
  const { ask, dialog } = useConfirmDialog()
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
  const [exporting, setExporting] = useState(false)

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
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo consultar los nodos.'))
    } finally {
      setLoading(false)
    }
  }, [activeCompanyId, companyId, debounced, page, pageSize, status, type])

  useEffect(() => {
    void
  loadSummary()
  }, [loadSummary])

  useEffect(() => {
    void
  loadNodes()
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
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar la ficha del nodo.'))
      closeDetail()
    } finally {
      setDetailLoading(false)
    }
  }

  async function removeNode() {
    if (!detail) return
    if (!(await ask({ title: tx('Eliminar nodo'), body: tx('El nodo dejará de mostrarse en el directorio de infraestructura.'), record: `${detail.code} — ${detail.name}`, confirmLabel: tx('Eliminar'), tone: 'danger' }))) return
    try {
      await apiClient.deleteJson(`/api/v1/network-nodes/${detail.id}`)
      closeDetail()
      setToast(tx('Nodo eliminado.'))
      await loadNodes()
      await loadSummary()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo eliminar el nodo.'))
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

  async function exportNodes() {
    if (exporting) return
    setExporting(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (companyId) params.set('companyId', companyId)
      else if (activeCompanyId) params.set('companyId', activeCompanyId)
      if (debounced) params.set('q', debounced)
      if (status) params.set('status', status)
      if (type) params.set('type', type)
      const { blob, fileName } = await apiClient.getBlobFile(`/api/v1/network-nodes/export?${params}`)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = fileName || tx('nodos_HISP_{v0}.xlsx', { v0: new Date().toISOString().slice(0, 10) })
      link.click()
      URL.revokeObjectURL(url)
      setToast(tx('Directorio exportado.'))
    } catch (caught) {
      console.error('network-nodes export failed', caught)
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo exportar el directorio de nodos.'))
    } finally {
      setExporting(false)
    }
  }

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
    <Workspace title={tx('Nodos')}>
      <div className="nn-page">
        <div className="nn-pagehead">
          <div>
            <div className="eyebrow">{tx('OPERACIÓN DE RED · INFRAESTRUCTURA')}</div>
            <h1>{tx('Nodos')}</h1>
            <p className="lead">{tx('Directorio y administración de los puntos de infraestructura de red.')}</p>
          </div>
          <div className="nn-actions">
            <button type="button" className="nn-btn" onClick={() => void
  exportNodes()} disabled={exporting || loading}>
              {exporting ? tx('Exportando…') : tx('↓ Exportar')}
            </button>
            {canManage ? (
              <Link className="nn-btn primary" to="/infraestructura/nodos/nuevo">
                {tx('＋ Registrar nodo')}
              </Link>
            ) : null}
          </div>
        </div>

        {toast ? <div className="nn-toast">{toast}</div> : null}

        <section className="nn-metrics">
          <div className="nn-metric" style={{ ['--accent' as string]: '#1686B5' }}>
            <div className="label">{tx('Infraestructura registrada')}</div>
            <div className="value">
              {summary.total} <small>nodos</small>
            </div>
            <div className="hint">
              {summary.localities} {tx('localidades ·')} {summary.companies} empresas
            </div>
          </div>
          <div className="nn-metric" style={{ ['--accent' as string]: '#116D91' }}>
            <div className="label">{tx('Distribución por tipo')}</div>
            <div className="value">
              {summary.byType.PRIMARY} / {summary.byType.DISTRIBUTION} / {summary.byType.ACCESS}
            </div>
            <div className="hint">{tx('Principal · Distribución · Acceso')}</div>
          </div>
          <div className="nn-metric" style={{ ['--accent' as string]: '#d29b38' }}>
            <div className="label">{tx('Estado de operación')}</div>
            <div className="value">
              {summary.operative} <small>de {summary.total}</small>
            </div>
            <div className="hint">
              <i className="nn-mini-dot green" /> {summary.byStatus.ACTIVE} operativos
              <i className="nn-mini-dot amber" /> {summary.byStatus.WARNING} alerta
              <i className="nn-mini-dot red" /> {summary.byStatus.INACTIVE} inactivos
              {summary.byStatus.IMPLEMENTING ? (
                <>
                  <i className="nn-mini-dot blue" /> {summary.byStatus.IMPLEMENTING} {tx('en implementación')}
                </>
              ) : null}
            </div>
          </div>
          <div className="nn-metric" style={{ ['--accent' as string]: '#0C4268' }}>
            <div className="label">{tx('Gestión de predios')}</div>
            <div className="value">
              {summary.propertyFiles} <small>fichas</small>
            </div>
            <div className="hint">{tx('Responsables y acuerdos asociados')}</div>
          </div>
        </section>

        <section className="nn-panel">
          <div className="nn-toolbar">
            <div>
              <h2>{tx('Directorio de nodos')}</h2>
              <div className="sub">{tx('Consulta, busca y administra los nodos registrados en la infraestructura.')}</div>
            </div>
            <div className="nn-filters">
              <div className="nn-search">
                <span>⌕</span>
                <input
                  className="nn-control"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tx('Buscar por código, nodo, ubicación o responsable...')}
                />
              </div>
              <select className="nn-control" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">{tx('Todos los estados')}</option>
                <option value="ACTIVE">{tx('Operativo')}</option>
                <option value="WARNING">{tx('Alerta')}</option>
                <option value="INACTIVE">{tx('Inactivo')}</option>
                <option value="IMPLEMENTING">{tx('En implementación')}</option>
              </select>
              <select className="nn-control" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">{tx('Todos los tipos')}</option>
                <option value="PRIMARY">{tx('Principal')}</option>
                <option value="DISTRIBUTION">{tx('Distribución')}</option>
                <option value="ACCESS">{tx('Acceso')}</option>
              </select>
              <select className="nn-control" value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                <option value="">{tx('Todas las empresas')}</option>
                {companies.map((company) => (
                  <option key={company.companyId} value={company.companyId}>
                    {company.legalName}
                  </option>
                ))}
              </select>
              <button type="button" className="nn-btn" onClick={clearFilters}>
                {tx('Limpiar filtros')}
              </button>
            </div>
          </div>

          <div className="nn-viewrow">
            <div className="nn-resultcount">
              {tx('Mostrando')} <b>{loading ? '…' : `${total} nodos`}</b>
            </div>
            <ViewModeToggle listActive={view === 'table'} onList={() => setView('table')} onBlocks={() => setView('blocks')} />
          </div>

          {error ? (
            <div className="nn-error">
              {error}{' '}
              <button type="button" className="nn-btn" onClick={() => void
  loadNodes()}>
                {tx('Reintentar')}
              </button>
            </div>
          ) : null}
          {loading ? <div className="nn-loading">{tx('Cargando directorio…')}</div> : null}
          {!loading && !error && rows.length === 0 ? (
            <div className="nn-empty">
              <b>{debounced || status || type || companyId ? tx('Sin resultados para los filtros aplicados.') : tx('Todavía no hay nodos registrados.')}</b>
              {canManage && !debounced && !status && !type ? (
                <div style={{ marginTop: 12 }}>
                  <Link className="nn-btn primary" to="/infraestructura/nodos/nuevo">
                    {tx('Registrar primer nodo')}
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
                    <th>{tx('Nodo')}</th>
                    <th>{tx('Ubicación')}</th>
                    <th>{tx('Tipo')}</th>
                    <th>{tx('Responsable / predio')}</th>
                    <th>{tx('Acuerdo')}</th>
                    <th>{tx('Empresa')}</th>
                    <th>{tx('Estado')}</th>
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
                        onClick={() => void
  openDetail(node.id)}
                      >
                        <td>
                          <div className="nn-node-name">{node.name}</div>
                          <div className="nn-node-code">{node.code}</div>
                        </td>
                        <td>
                          <span className="nn-location">
                            <i className="nn-dot" style={{ background: node.markerColor }} />
                            {node.placeLabel || tx('Ubicación pendiente')}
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
                            aria-label={tx('Ver ficha')}
                            onClick={(event) => {
                              event.stopPropagation()
                              void
  openDetail(node.id)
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
                  <article key={node.id} className="nn-card" onClick={() => void
  openDetail(node.id)}>
                    <div className="nn-photo">
                      {node.primaryPhotoUrl ? (
                        <img src={node.primaryPhotoUrl} alt={node.name} />
                      ) : (
                        <div className="nn-placeholder">{tx('Infraestructura ·')} {node.code}</div>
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
                      <div className="nn-address">⌖ <span>{node.placeLabel || tx('Ubicación pendiente')}</span></div>
                      <div className="nn-cardmeta">
                        <div>
                          <label>{tx('Responsable')}</label>
                          <b>{node.landlordName || '—'}</b>
                        </div>
                        <div>
                          <label>{tx('Acuerdo')}</label>
                          <b>{node.agreementCondition || '—'}</b>
                        </div>
                      </div>
                      <div className="nn-cardfoot">
                        <span>{feeLabel(node)}</span>
                        <b className="nn-link">{tx('Ver ficha →')}</b>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : null}

          <div className="nn-pagination">
            <span>
              {tx('Mostrando')} {from}–{to} de {total} nodos
            </span>
            <div className="nn-pages">
              <select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} aria-label={tx('Registros por página')}>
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
            <div className="eyebrow">{tx('FICHA DE INFRAESTRUCTURA')}</div>
            <div className="nn-drawer-kicker">{detail?.code || '…'}</div>
          </div>
          <button type="button" className="nn-drawer-close" aria-label={tx('Cerrar')} onClick={closeDetail}>
            ✕
          </button>
        </div>
        <div className="nn-drawer-scroll">
          {detailLoading || !detail ? (
            <div className="nn-loading">{tx('Cargando ficha…')}</div>
          ) : (
            <>
              <div className="nn-drawer-hero">
                <div className="nn-drawer-visual">
                  {detail.primaryPhotoUrl ? (
                    <img src={detail.primaryPhotoUrl} alt={detail.name} />
                  ) : (
                    <div className="nn-placeholder">{tx('Infraestructura ·')} {detail.code}</div>
                  )}
                </div>
                <div className="nn-drawer-titleline">
                  <div>
                    <h2>{detail.name}</h2>
                    <p>{detail.placeLabel || tx('Ubicación pendiente')}</p>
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
                    <h3>{tx('Identificación del nodo')}</h3>
                    <p>{tx('Clasificación y pertenencia organizacional.')}</p>
                  </div>
                </div>
                <div className="nn-detail-grid">
                  <div className="nn-detail-item">
                    <label>{tx('Código')}</label>
                    <b>{detail.code}</b>
                  </div>
                  <div className="nn-detail-item">
                    <label>{tx('Tipo de nodo')}</label>
                    <b>{detail.nodeTypeLabel}</b>
                  </div>
                  <div className="nn-detail-item">
                    <label>{tx('Empresa responsable')}</label>
                    <b>{detail.companyName || '—'}</b>
                  </div>
                  <div className="nn-detail-item">
                    <label>{tx('Estado operativo')}</label>
                    <b>{detail.operationalStatusLabel}</b>
                  </div>
                </div>
              </section>

              <section className="nn-drawer-section">
                <div className="nn-section-heading">
                  <span>02</span>
                  <div>
                    <h3>{tx('Ubicación')}</h3>
                    <p>{tx('Referencia geográfica registrada.')}</p>
                  </div>
                </div>
                <div className="nn-location-card">
                  <div className="nn-location-pin">⌖</div>
                  <div>
                    <b>{detail.placeLabel || tx('Ubicación pendiente de georreferenciación')}</b>
                    <small>
                      {detail.hasCoordinates
                        ? tx('Lat. {v0} · Long. {v1}', { v0: detail.latitude?.toFixed(3), v1: detail.longitude?.toFixed(3) })
                        : tx('Ubicación pendiente de georreferenciación')}
                    </small>
                    {detail.address ? <small>{detail.address}</small> : null}
                    {detail.hasCoordinates ? (
                      <a
                        className="nn-map-link"
                        href={`https://www.google.com/maps?q=${detail.latitude},${detail.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {tx('Ver en mapa ↗')}
                      </a>
                    ) : null}
                  </div>
                </div>
              </section>

              <section className="nn-drawer-section">
                <div className="nn-section-heading">
                  <span>03</span>
                  <div>
                    <h3>{tx('Responsable y predio')}</h3>
                    <p>{tx('Información del titular o responsable del espacio.')}</p>
                  </div>
                </div>
                <div className="nn-detail-item wide">
                  <label>{tx('Arrendador / responsable')}</label>
                  <b>{detail.landlordName || '—'}</b>
                </div>
                <div className="nn-detail-item wide">
                  <label>{tx('Condición del acuerdo')}</label>
                  <b>{detail.agreementCondition || '—'}</b>
                </div>
              </section>

              <section className="nn-drawer-section">
                <div className="nn-section-heading">
                  <span>04</span>
                  <div>
                    <h3>{tx('Condición económica')}</h3>
                    <p>{tx('Resumen de las condiciones registradas.')}</p>
                  </div>
                </div>
                <div className="nn-economic-card">
                  <small>{tx('Concepto / importe registrado')}</small>
                  <strong>{feeLabel(detail)}</strong>
                  <span>{detail.coveredService || detail.agreementNotes || tx('Condición referencial del acuerdo del predio.')}</span>
                </div>
              </section>
            </>
          )}
        </div>
        <div className="nn-drawer-footer">
          <button type="button" className="nn-btn" onClick={closeDetail}>
            {tx('Cerrar ficha')}
          </button>
          {canManage && detail ? (
            <button type="button" className="nn-btn" onClick={() => void
  removeNode()}>
              {tx('Eliminar')}
            </button>
          ) : null}
          {canManage && detail ? (
            <button type="button" className="nn-btn primary" onClick={() => navigate(`/infraestructura/nodos/${detail.id}/editar`)}>
              {tx('Editar nodo')}
            </button>
          ) : null}
        </div>
      </aside>
      {dialog}
    </Workspace>
  )
}
