import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/dm-sans/700.css'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { ViewModeToggle } from '../shell/view-mode-toggle.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './tasks.css'
import { tx } from '../../shared/i18n/i18n.tsx'

interface TaskRow {
  id: string
  code: string
  title: string
  description: string | null
  taskTypeLabel: string
  status: string
  statusLabel: string
  priority: string
  priorityLabel: string
  progress: number
  dueAt: string | null
  createdAt: string
  company: { id: string; name: string }
  customer: { id: string; name: string; code: string } | null
  workOrder: { id: string; code: string } | null
  responsible: { id: string; fullName: string; initials: string; role: string } | null
}

interface TaskSummary {
  id: string
  code: string
  title: string
  description: string | null
  taskTypeLabel: string
  status: string
  statusLabel: string
  statusNote: string
  priorityLabel: string
  progress: number
  scheduledAt: string | null
  dueAt: string | null
  createdAt: string
  company: { id: string; name: string } | null
  customer: { id: string; name: string; code: string } | null
  workOrder: { id: string; code: string } | null
  assignees: Array<{ id: string; fullName: string; role: string; initials: string; isPrimary: boolean }>
  events: Array<{ id: string; title: string; description: string | null; createdAt: string }>
  checklist: { items: Array<{ id: string; title: string; completed: boolean }>; totalCount: number }
  permissions: { canEdit: boolean; canDelete: boolean }
  operationalNote: string | null
}

const PAGE_SIZES = [10, 25, 50]

export function TasksPage() {
  const { ask, dialog } = useConfirmDialog()
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('work_orders.manage') ?? false
  const companies = session?.companies ?? []
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'grid' ? 'grid' : 'list'
  const q = params.get('q') ?? ''
  const companyId = params.get('companyId') ?? ''
  const status = params.get('status') ?? ''
  const taskType = params.get('taskType') ?? ''
  const priority = params.get('priority') ?? ''
  const sort = params.get('sort') || 'due'
  const page = Math.max(1, Number(params.get('page') || '1') || 1)
  const pageSize = PAGE_SIZES.includes(Number(params.get('pageSize'))) ? Number(params.get('pageSize')) : 10
  const [rows, setRows] = useState<TaskRow[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [summary, setSummary] = useState<TaskSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [summaryError, setSummaryError] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  const listQuery = params.toString()
  const listPath = `/modulos/ordenes/tareas${listQuery ? `?${listQuery}` : ''}`
  const filtersActive = Boolean(q.trim() || companyId || status || taskType || priority)
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)

  const patchParams = useCallback((next: Record<string, string>, resetPage = false) => {
    const copy = new URLSearchParams(params)
    for (const [key, value] of Object.entries(next)) {
      if (!value) copy.delete(key)
      else copy.set(key, value)
    }
    if (resetPage) copy.set('page', '1')
    setParams(copy, { replace: true })
  }, [params, setParams])

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize), sort })
      if (companyId) query.set('companyId', companyId)
      if (q.trim()) query.set('q', q.trim())
      if (status) query.set('status', status)
      if (taskType) query.set('taskType', taskType)
      if (priority) query.set('priority', priority)
      const body = await apiClient.getJson(`/api/v1/tasks?${query}`)
      if (body && typeof body === 'object' && Array.isArray((body as { items?: unknown }).items)) {
        const data = body as { items: TaskRow[]; pagination: { total: number; totalPages: number; page: number } }
        setRows(data.items)
        setTotal(data.pagination.total)
        setTotalPages(Math.max(1, data.pagination.totalPages || 1))
        if (data.items.length === 0 && page > 1 && data.pagination.total > 0) {
          patchParams({ page: String(Math.max(1, data.pagination.totalPages || page - 1)) })
        }
      }
    } catch (caught) {
      setRows([])
      setError(caught instanceof ApiError ? caught.message : tx('No se pudieron cargar las tareas.'))
    } finally {
      setLoading(false)
    }
  }, [companyId, q, status, taskType, priority, sort, page, pageSize, patchParams])

  useEffect(() => {
    void
  reload()
  }, [reload])

  useEffect(() => {
    const state = location.state as { notice?: string } | null
    if (!state?.notice) return
    setNotice(state.notice)
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location.pathname, location.search, location.state, navigate])

  async function openSummary(id: string) {
    setOpenId(id)
    setSummary(null)
    setSummaryError(null)
    setSummaryLoading(true)
    try {
      const body = await apiClient.getJson(`/api/v1/tasks/${id}/summary`)
      if (isSummary(body)) setSummary(body)
      else setSummaryError('Respuesta de ficha no válida.')
    } catch (caught) {
      setSummaryError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar la información de la tarea.'))
    } finally {
      setSummaryLoading(false)
    }
  }

  function closeDrawer() {
    setOpenId(null)
    setSummary(null)
    setSummaryError(null)
  }

  async function removeTask() {
    if (!summary?.permissions.canDelete) return
    if (!(await ask({ title: tx('Eliminar tarea'), body: tx('Se aplicará una baja lógica para conservar la trazabilidad.'), confirmLabel: tx('Eliminar'), tone: 'danger', record: `${summary.code} — ${summary.title}` }))) return
    try {
      await apiClient.deleteJson(`/api/v1/tasks/${summary.id}`)
      closeDrawer()
      await reload()
    } catch (caught) {
      setSummaryError(caught instanceof ApiError ? caught.message : tx('No se pudo eliminar la tarea.'))
    }
  }

  function editPath(id: string) {
    return `/modulos/ordenes/tareas/${id}/editar?from=${encodeURIComponent(listPath)}`
  }

  const emptyTitle = filtersActive ? tx('No se encontraron tareas') : tx('Aún no hay tareas registradas')
  const emptyText = filtersActive
    ? tx('No hay resultados para los filtros seleccionados.')
    : tx('Registra la primera actividad del equipo técnico.')

  const pagination = useMemo(() => (
    <footer className="tsk-pagination">
      <span>{tx('Mostrando')} {from}–{to} de {total} tareas</span>
      <div className="tsk-page-controls">
        <span>{tx('Filas por página')}</span>
        <select value={pageSize} onChange={(event) => patchParams({ pageSize: event.target.value }, true)} aria-label={tx('Filas por página')}>
          {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
        </select>
        <button type="button" disabled={page <= 1 || loading} onClick={() => patchParams({ page: String(page - 1) })}>{tx('‹ Anterior')}</button>
        <strong>{page} / {totalPages}</strong>
        <button type="button" disabled={page >= totalPages || loading} onClick={() => patchParams({ page: String(page + 1) })}>{tx('Siguiente ›')}</button>
      </div>
    </footer>
  ), [from, to, total, pageSize, page, totalPages, loading, patchParams])
  return (
    <Workspace title={tx('Tareas y órdenes de trabajo')}>
      <div className="tsk">
        <header className="tsk-head">
          <div>
            <div className="tsk-eyebrow">{tx('Gestión de personal y operaciones')}</div>
            <h1>{tx('Tareas')}</h1>
            <p>{tx('Administra, asigna y controla las actividades del equipo técnico.')}</p>
          </div>
          <div className="tsk-actions">
            {canManage ? <Link className="tsk-btn primary" to="/modulos/ordenes/tareas/nueva">{tx('＋ Nueva tarea')}</Link> : null}
          </div>
        </header>

        <div className="tsk-toolbar">
          <div className="tsk-search">
            <span aria-hidden="true">⌕</span>
            <input value={q} onChange={(event) => patchParams({ q: event.target.value }, true)} placeholder={tx('Buscar por código, título, técnico o cliente…')} />
          </div>
          <select className="tsk-select" value={companyId} onChange={(event) => patchParams({ companyId: event.target.value }, true)} aria-label={tx('Empresa')}>
            <option value="">{tx('Todas las empresas')}</option>
            {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.tradeName || company.legalName}</option>)}
          </select>
          <select className="tsk-select" value={status} onChange={(event) => patchParams({ status: event.target.value }, true)} aria-label={tx('Estado')}>
            <option value="">{tx('Todos los estados')}</option>
            <option value="PENDING">{tx('Pendiente')}</option>
            <option value="IN_PROGRESS">{tx('En ejecución')}</option>
            <option value="IN_REVIEW">{tx('En revisión')}</option>
            <option value="COMPLETED">{tx('Completada')}</option>
            <option value="OVERDUE">{tx('Vencida')}</option>
          </select>
          <select className="tsk-select" value={taskType} onChange={(event) => patchParams({ taskType: event.target.value }, true)} aria-label={tx('Tipo de tarea')}>
            <option value="">{tx('Todos los tipos')}</option>
            <option value="INSTALLATION">{tx('Instalación')}</option>
            <option value="PREVENTIVE_MAINTENANCE">{tx('Mantenimiento preventivo')}</option>
            <option value="CORRECTIVE_MAINTENANCE">{tx('Mantenimiento correctivo')}</option>
            <option value="INCIDENT">{tx('Avería / incidencia')}</option>
            <option value="INSPECTION">{tx('Inspección técnica')}</option>
            <option value="ADMINISTRATIVE">{tx('Administrativa')}</option>
            <option value="OTHER">{tx('Otro')}</option>
          </select>
          <select className="tsk-select" value={priority} onChange={(event) => patchParams({ priority: event.target.value }, true)} aria-label={tx('Prioridad')}>
            <option value="">{tx('Prioridad')}</option>
            <option value="URGENT">{tx('Urgente')}</option>
            <option value="HIGH">{tx('Alta')}</option>
            <option value="NORMAL">{tx('Normal')}</option>
            <option value="LOW">{tx('Baja')}</option>
          </select>
          <ViewModeToggle listActive={view === 'list'} onList={() => patchParams({ view: '' })} onBlocks={() => patchParams({ view: 'grid' })} />
          <button type="button" className="tsk-btn" onClick={() => setParams(view === 'grid' ? { view: 'grid' } : {}, { replace: true })}>{tx('Limpiar')}</button>
        </div>

        <div className="tsk-results">
          <span>{tx('Mostrando')} <b>{loading ? '…' : `${from}–${to}`}</b> de <b>{loading ? '…' : `${total} tareas`}</b></span>
          <label className="tsk-sort">{tx('Ordenar por')}
            <select value={sort} onChange={(event) => patchParams({ sort: event.target.value }, true)}>
              <option value="due">{tx('Fecha límite más próxima')}</option>
              <option value="new">{tx('Más recientes')}</option>
              <option value="priority">{tx('Mayor prioridad')}</option>
            </select>
          </label>
        </div>

        {notice ? <div className="tsk-notice" role="status">{notice}</div> : null}
        {error ? (
          <div className="tsk-error" role="alert">
            {error}
            <button type="button" className="tsk-btn" onClick={() => void
  reload()}>{tx('Reintentar')}</button>
          </div>
        ) : null}

        {view === 'grid' ? (
          <section className="tsk-grid tsk-animate">
            {loading ? Array.from({ length: 3 }, (_, index) => <div className="tsk-skel card" key={index} />) : null}
            {!loading && rows.length === 0 ? (
              <div className="tsk-empty">
                <strong>{emptyTitle}</strong>
                {emptyText}
                {!filtersActive && canManage ? <Link className="tsk-btn primary" to="/modulos/ordenes/tareas/nueva">{tx('＋ Nueva tarea')}</Link> : null}
              </div>
            ) : null}
            {!loading ? rows.map((row, index) => (
              <article className={`tsk-card tone-${index % 3}`} key={row.id}>
                <div className="tsk-hero-card">
                  <span className="tsk-hero-glow" aria-hidden="true" />
                  <div className="tsk-hero-row">
                    <span className="tsk-hero-code">{row.code}</span>
                    <span className="tsk-hero-type">{row.taskTypeLabel}</span>
                  </div>
                  <h2 title={row.title}>{row.title}</h2>
                  <div className="tsk-hero-client">{row.customer?.name ?? tx('Sin cliente asociado')}</div>
                </div>
                <div className="tsk-card-body">
                  <div className="tsk-card-state">
                    <span>{tx('Estado de la tarea')}</span>
                    <span className={`tsk-badge ${statusTone(row.status)}`}>{row.statusLabel}</span>
                  </div>
                  <div className="tsk-card-details">
                    <div><label>{tx('Empresa responsable')}</label><strong title={row.company.name}>{row.company.name}</strong></div>
                    <div><label>{tx('Prioridad')}</label><strong className={`prio-${priorityTone(row.priority)}`}>{row.priorityLabel}</strong></div>
                  </div>
                  <div className="tsk-assigned">
                    <div className="tsk-person">
                      <div className="tsk-avatar">{row.responsible?.initials ?? '--'}</div>
                      <div>
                        <div className="tsk-pname">{row.responsible?.fullName ?? tx('No asignado')}</div>
                        <div className="tsk-prole">{row.responsible?.role || tx('Responsable asignado')}</div>
                      </div>
                    </div>
                    <div className="tsk-due">{tx('Fecha límite')}<strong>{formatDate(row.dueAt)}</strong></div>
                  </div>
                  <div className="tsk-progress">
                    <div className="tsk-progress-head"><span>{tx('Avance de ejecución')}</span><strong>{row.progress}%</strong></div>
                    <div className="tsk-bar"><i style={{ width: `${Math.max(0, Math.min(100, row.progress))}%` }} /></div>
                  </div>
                  <div className="tsk-foot">
                    <span className={`tsk-priority ${priorityTone(row.priority)}`}><i />{tx('Prioridad')} {row.priorityLabel.toLowerCase()}</span>
                    <div className="tsk-card-actions">
                      {canManage ? <Link className="tsk-card-btn" to={editPath(row.id)} title={tx('Editar tarea')}>{tx('✎ Editar')}</Link> : null}
                      <button type="button" className="tsk-card-btn" title={tx('Ver detalle')} onClick={() => void
  openSummary(row.id)}>{tx('Ver detalle')}</button>
                      <Link className="tsk-card-btn accent" to="/modulos/ordenes/seguimiento" title={tx('Seguimiento')}>{tx('Seguimiento ↗')}</Link>
                    </div>
                  </div>
                </div>
              </article>
            )) : null}
            {!loading && rows.length > 0 ? <div className="tsk-grid-page">{pagination}</div> : null}
          </section>
        ) : (
          <section className="tsk-table-shell tsk-animate">
            <div className="tsk-table-top">
              <div>
                <div className="tsk-table-heading">{tx('Listado de tareas')}</div>
                <div className="tsk-table-caption">{tx('Consulta y administra las actividades registradas.')}</div>
              </div>
              <span className="tsk-table-tag">{total} {tx('registros ·')} {pageSize} {tx('por página')}</span>
            </div>
            <div className="tsk-table-scroll">
              <table className="tsk-table">
                <thead>
                  <tr>
                    <th>{tx('Código / tarea')}</th><th>{tx('Tipo')}</th><th>{tx('Empresa')}</th><th>{tx('Responsable')}</th><th>{tx('Cliente')}</th>
                    <th>{tx('Orden')}</th><th>{tx('Fecha límite')}</th><th>{tx('Prioridad')}</th><th>{tx('Estado')}</th><th>{tx('Avance')}</th><th>{tx('Acciones')}</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={11}><div className="tsk-skel" /><div className="tsk-skel" /></td></tr>
                  ) : null}
                  {!loading && rows.length === 0 ? (
                    <tr><td colSpan={11}><div className="tsk-empty"><strong>{emptyTitle}</strong>{emptyText}{!filtersActive && canManage ? <Link className="tsk-btn primary" to="/modulos/ordenes/tareas/nueva">{tx('＋ Nueva tarea')}</Link> : null}</div></td></tr>
                  ) : null}
                  {!loading ? rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <span className="tsk-code">{row.code}</span>
                        <span className="tsk-name" title={row.title}>{row.title}</span>
                      </td>
                      <td>{row.taskTypeLabel}</td>
                      <td><span className="tsk-company" title={row.company.name}>{row.company.name}</span></td>
                      <td>
                        <div className="tsk-avatar-stack">
                          <span className="tsk-avatar">{row.responsible?.initials ?? '--'}</span>
                          <span className="tsk-responsible" title={row.responsible?.fullName ?? tx('No asignado')}>{row.responsible?.fullName ?? tx('No asignado')}</span>
                        </div>
                      </td>
                      <td title={row.customer?.name ?? tx('Sin cliente asociado')}>{row.customer?.name ?? tx('Sin cliente asociado')}</td>
                      <td>{row.workOrder?.code ?? '—'}</td>
                      <td>{formatDate(row.dueAt)}</td>
                      <td><span className={`tsk-priority-pill ${priorityTone(row.priority)}`}>{row.priorityLabel}</span></td>
                      <td><span className={`tsk-badge ${statusTone(row.status)}`}>{row.statusLabel}</span></td>
                      <td>
                        <div className="tsk-progress-cell">
                          <span className="tsk-mini-track"><span style={{ width: `${Math.max(0, Math.min(100, row.progress))}%` }} /></span>
                          {row.progress}%
                        </div>
                      </td>
                      <td>
                        <div className="tsk-row-actions">
                          <button type="button" className="tsk-icon" title={tx('Ver detalle')} aria-label={tx('Ver detalle')} onClick={() => void
  openSummary(row.id)}>◉</button>
                          {canManage ? <Link className="tsk-icon" to={editPath(row.id)} title={tx('Editar tarea')} aria-label={tx('Editar tarea')}>✎</Link> : null}
                          <Link className="tsk-icon" to="/modulos/ordenes/seguimiento" title={tx('Seguimiento')} aria-label={tx('Seguimiento')}>↗</Link>
                        </div>
                      </td>
                    </tr>
                  )) : null}
                </tbody>
              </table>
            </div>
            {pagination}
          </section>
        )}
      </div>

      <div className={`tsk-overlay ${openId ? 'open' : ''}`} onClick={closeDrawer} />
      <aside className={`tsk-drawer ${openId ? 'open' : ''}`} aria-hidden={!openId}>
        <div className="tsk-drawer-head">
          <div>
            <div className="tsk-eyebrow">{tx('Resumen de la tarea')}</div>
            <h2>{summary?.title ?? (summaryLoading ? tx('Cargando…') : tx('Ficha de actividad'))}</h2>
            <p>{summary ? `${summary.code} · ${summary.company?.name ?? '—'}` : tx('Consulta el detalle operativo de la actividad.')}</p>
          </div>
          <button type="button" className="tsk-icon" onClick={closeDrawer} aria-label={tx('Cerrar')}>✕</button>
        </div>
        <div className="tsk-drawer-body">
          {summaryLoading ? <><div className="tsk-skel" /><div className="tsk-skel" /><div className="tsk-skel" /></> : null}
          {summaryError ? (
            <div className="tsk-error" role="alert">
              {summaryError}
              {openId ? <button type="button" className="tsk-btn" onClick={() => void
  openSummary(openId)}>{tx('Reintentar')}</button> : null}
            </div>
          ) : null}
          {summary ? <TaskSummaryBody summary={summary} /> : null}
        </div>
        <div className="tsk-drawer-foot">
          {summary?.permissions.canDelete ? <button type="button" className="tsk-btn danger" onClick={() => void
  removeTask()}>{tx('Eliminar')}</button> : <span />}
          <div className="tsk-drawer-actions">
            <button type="button" className="tsk-btn" onClick={closeDrawer}>{tx('Cerrar')}</button>
            {summary?.permissions.canEdit ? <Link className="tsk-btn" to={editPath(summary.id)} onClick={closeDrawer}>{tx('Editar tarea')}</Link> : null}
            <Link className="tsk-btn" to="/modulos/ordenes/seguimiento">{tx('Seguimiento')}</Link>
          </div>
        </div>
      </aside>
      {dialog}
    </Workspace>
  )
}

function TaskSummaryBody({ summary }: { summary: TaskSummary }) {
  const primary = summary.assignees.find((item) => item.isPrimary) ?? summary.assignees[0] ?? null
  return (
    <>
      <div className="tsk-hero">
        <div className="tsk-hero-top">
          <span className="tsk-hero-code">{summary.code}</span>
          <div className="tsk-hero-badges">
            <span className="tsk-badge">{summary.statusLabel}</span>
            <span className="tsk-badge">{summary.priorityLabel}</span>
          </div>
        </div>
        <div className="tsk-hero-title">{summary.title}</div>
        <div className="tsk-hero-sub">{summary.taskTypeLabel} · {summary.company?.name ?? '—'}</div>
        <div className="tsk-hero-bottom">
          <div className="tsk-hero-stat"><small>{tx('Orden vinculada')}</small><strong>{summary.workOrder?.code ?? tx('No vinculada')}</strong></div>
          <div className="tsk-hero-stat"><small>{tx('Fecha límite')}</small><strong>{formatDate(summary.dueAt)}</strong></div>
          <div className="tsk-hero-stat"><small>{tx('Avance')}</small><strong>{summary.progress} %</strong></div>
        </div>
      </div>

      <div className="tsk-sum-grid">
        <div className="tsk-tile"><div className="tsk-tile-label">{tx('Cliente / área')}</div><div className="tsk-tile-value">{summary.customer?.name ?? tx('Sin cliente asociado')}</div><div className="tsk-tile-note">{tx('Destino de la actividad')}</div></div>
        <div className="tsk-tile"><div className="tsk-tile-label">{tx('Situación actual')}</div><div className="tsk-tile-value"><span className={`tsk-badge ${statusTone(summary.status)}`}>{summary.statusLabel}</span></div><div className="tsk-tile-note">{summary.statusNote}</div></div>
        <div className="tsk-tile"><div className="tsk-tile-label">{tx('Fecha de registro')}</div><div className="tsk-tile-value">{formatDate(summary.createdAt)}</div><div className="tsk-tile-note">{tx('Creación de la tarea')}</div></div>
        <div className="tsk-tile"><div className="tsk-tile-label">{tx('Fecha límite')}</div><div className="tsk-tile-value">{formatDate(summary.dueAt)}</div><div className="tsk-tile-note">{tx('Planificación de la actividad')}</div></div>
      </div>

      <div className="tsk-sec"><h3>{tx('Descripción de la actividad')}</h3><span>{'DETALLE'}</span></div>
      <div className="tsk-panel"><p className="tsk-description">{summary.description || tx('No se ha registrado una descripción para esta tarea.')}</p></div>

      <div className="tsk-sec"><h3>{tx('Responsable asignado')}</h3><span>{'PERSONAL'}</span></div>
      <div className="tsk-panel">
        <div className="tsk-person-panel">
          <div className="tsk-avatar">{primary?.initials ?? '--'}</div>
          <div>
            <div className="tsk-pname">{primary?.fullName ?? tx('Sin asignar')}</div>
            <div className="tsk-prole">{primary ? tx('Técnico responsable de la actividad') : tx('Sin responsable asignado')}</div>
          </div>
          <div className="tsk-person-extra">{primary ? 'ASIGNADO' : tx('POR ASIGNAR')}</div>
        </div>
        {summary.assignees.length > 1 ? <p className="tsk-tile-note">+{summary.assignees.length - 1} {'responsables adicionales'}</p> : null}
      </div>

      <div className="tsk-sec"><h3>{tx('Avance de la tarea')}</h3><span>{summary.progress === 100 ? 'FINALIZADA' : 'SEGUIMIENTO'}</span></div>
      <div className="tsk-panel">
        <div className="tsk-progress-panel">
          <div className="tsk-ring" style={{ ['--progress' as string]: `${summary.progress * 3.6}deg` }}><strong>{summary.progress}%</strong></div>
          <div>
            <b>{progressLabel(summary.progress)}</b>
            <small>{summary.progress}{'% del trabajo reportado'}</small>
            <div className="tsk-bar"><i style={{ width: `${summary.progress}%` }} /></div>
          </div>
        </div>
      </div>

      <div className="tsk-sec"><h3>{tx('Trazabilidad')}</h3><span>{'HISTORIAL'}</span></div>
      <div className="tsk-panel">
        {summary.events.length === 0 ? <p className="tsk-tile-note">{tx('Aún no hay movimientos registrados.')}</p> : (
          <div className="tsk-timeline">
            {summary.events.map((event) => (
              <div className="tsk-step" key={event.id}>
                <div className="tsk-dot">✓</div>
                <div>
                  <b>{event.title}</b>
                  <small>{formatDateTime(event.createdAt)}{event.description ? ` · ${event.description}` : ''}</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="tsk-sec"><h3>{tx('Control de ejecución')}</h3><span>{'CHECKLIST'}</span></div>
      <div className="tsk-panel">
        {summary.checklist.totalCount === 0 ? <p className="tsk-tile-note">{tx('Esta tarea no tiene checklist configurado.')}</p> : (
          summary.checklist.items.map((item) => (
            <div className="tsk-check" key={item.id}>
              <span className="tsk-check-sq">{item.completed ? '✓' : ''}</span>
              {item.title}
            </div>
          ))
        )}
      </div>

      {summary.operationalNote ? <div className="tsk-note">{summary.operationalNote}</div> : null}
    </>
  )
}

function statusTone(status: string) {
  if (status === 'COMPLETED' || status === 'DONE')
  return 'green'
  if (status === 'IN_PROGRESS')
  return 'blue'
  if (status === 'OVERDUE')
  return 'red'
  if (status === 'IN_REVIEW')
  return 'violet'
  if (status === 'PENDING' || status === 'ASSIGNED')
  return 'amber'
  return 'gray'
}

function priorityTone(priority: string) {
  if (priority === 'URGENT')
  return 'urgent'
  if (priority === 'HIGH')
  return 'high'
  if (priority === 'LOW')
  return 'low'
  return 'normal'
}

function progressLabel(progress: number) {
  if (progress <= 0)
  return tx('Pendiente de inicio')
  if (progress >= 100)
  return tx('Actividad completada')
  return tx('Actividad en desarrollo')
}

function formatDate(value: string | null) {
  if (!value)
  return tx('Sin fecha definida')
  return new Date(value).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString('es-PE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function isSummary(value: unknown): value is TaskSummary {
  return Boolean(value && typeof value === 'object' && 'code' in value && 'permissions' in value)
}
