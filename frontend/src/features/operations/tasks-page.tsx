import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './tasks.css'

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

export function TasksPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('work_orders.manage') ?? false
  const companies = session?.companies ?? []
  const [view, setView] = useState<'grid' | 'list'>('list')
  const [q, setQ] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [status, setStatus] = useState('')
  const [taskType, setTaskType] = useState('')
  const [priority, setPriority] = useState('')
  const [sort, setSort] = useState('due')
  const [rows, setRows] = useState<TaskRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<TaskSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [summaryError, setSummaryError] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ page: '1', pageSize: '50', sort })
      if (companyId) params.set('companyId', companyId)
      if (q.trim()) params.set('q', q.trim())
      if (status) params.set('status', status)
      if (taskType) params.set('taskType', taskType)
      if (priority) params.set('priority', priority)
      const body = await apiClient.getJson(`/api/v1/tasks?${params}`)
      if (body && typeof body === 'object' && Array.isArray((body as { items?: unknown }).items)) {
        const data = body as { items: TaskRow[]; pagination: { total: number } }
        setRows(data.items)
        setTotal(data.pagination.total)
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudieron cargar las tareas.')
    } finally {
      setLoading(false)
    }
  }, [companyId, q, status, taskType, priority, sort])

  useEffect(() => {
    void reload()
  }, [reload])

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
      setSummaryError(caught instanceof ApiError ? caught.message : 'No se pudo cargar la información de la tarea.')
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
    if (!window.confirm(`¿Confirmas la baja de la tarea ${summary.code} — ${summary.title}?\nSe aplicará una baja lógica para conservar la trazabilidad.`)) return
    try {
      await apiClient.deleteJson(`/api/v1/tasks/${summary.id}`)
      closeDrawer()
      await reload()
    } catch (caught) {
      setSummaryError(caught instanceof ApiError ? caught.message : 'No se pudo eliminar la tarea.')
    }
  }

  return (
    <Workspace title="Tareas y órdenes de trabajo">
      <div className="tsk">
        <header className="tsk-head">
          <div>
            <div className="tsk-eyebrow">Gestión de personal y operaciones</div>
            <h1>Tareas</h1>
            <p>Administra, asigna y controla las actividades del equipo técnico.</p>
          </div>
          <div className="tsk-actions">
            {canManage ? <Link className="tsk-btn primary" to="/modulos/ordenes/tareas/nueva">＋ Nueva tarea</Link> : null}
          </div>
        </header>

        <div className="tsk-toolbar">
          <div className="tsk-search">
            <span>⌕</span>
            <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Buscar por código, título, técnico o cliente..." />
          </div>
          <select className="tsk-select" value={companyId} onChange={(event) => setCompanyId(event.target.value)}>
            <option value="">Todas las empresas</option>
            {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.tradeName || company.legalName}</option>)}
          </select>
          <select className="tsk-select" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Todos los estados</option>
            <option value="PENDING">Pendiente</option>
            <option value="IN_PROGRESS">En ejecución</option>
            <option value="IN_REVIEW">En revisión</option>
            <option value="COMPLETED">Completada</option>
            <option value="OVERDUE">Vencida</option>
          </select>
          <select className="tsk-select" value={taskType} onChange={(event) => setTaskType(event.target.value)}>
            <option value="">Todos los tipos</option>
            <option value="INSTALLATION">Instalación</option>
            <option value="PREVENTIVE_MAINTENANCE">Mantenimiento preventivo</option>
            <option value="CORRECTIVE_MAINTENANCE">Mantenimiento correctivo</option>
            <option value="INCIDENT">Avería / incidencia</option>
            <option value="INSPECTION">Inspección técnica</option>
            <option value="ADMINISTRATIVE">Administrativa</option>
            <option value="OTHER">Otro</option>
          </select>
          <select className="tsk-select" value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option value="">Prioridad</option>
            <option value="URGENT">Urgente</option>
            <option value="HIGH">Alta</option>
            <option value="NORMAL">Normal</option>
            <option value="LOW">Baja</option>
          </select>
          <div className="tsk-view">
            <button type="button" className={view === 'grid' ? 'active' : ''} onClick={() => setView('grid')} title="Tarjetas">▦</button>
            <button type="button" className={view === 'list' ? 'active' : ''} onClick={() => setView('list')} title="Tabla">☷</button>
          </div>
          <button type="button" className="tsk-btn" onClick={() => { setQ(''); setCompanyId(''); setStatus(''); setTaskType(''); setPriority('') }}>Limpiar</button>
        </div>

        <div className="tsk-results">
          <span>Mostrando <strong>{loading ? '…' : `${total} tareas`}</strong></span>
          <span>
            <span className="tsk-filter-label">Ordenar por</span>{' '}
            <select className="tsk-select" value={sort} onChange={(event) => setSort(event.target.value)} style={{ padding: '6px 8px' }}>
              <option value="due">Fecha límite más próxima</option>
              <option value="new">Más recientes</option>
              <option value="priority">Mayor prioridad</option>
            </select>
          </span>
        </div>

        {error ? <div className="tsk-error" role="alert">{error}</div> : null}

        {view === 'grid' ? (
          <section className="tsk-grid">
            {rows.length === 0 && !loading ? (
              <div className="tsk-empty"><strong>No se encontraron tareas</strong>Ajusta los filtros o registra una nueva tarea.</div>
            ) : null}
            {rows.map((row) => (
              <article className="tsk-card" key={row.id}>
                <div className="tsk-card-top">
                  <span className="tsk-code">{row.code}</span>
                  <span className={`tsk-badge ${statusTone(row.status)}`}>{row.statusLabel}</span>
                </div>
                <h3>{row.title}</h3>
                <p className="tsk-desc">{row.description || 'Sin descripción registrada.'}</p>
                <div className="tsk-meta">
                  <span className="tsk-chip">{row.taskTypeLabel}</span>
                  <span className="tsk-chip">{row.company.name}</span>
                  <span className="tsk-chip">OT: <b>{row.workOrder?.code ?? 'No vinculada'}</b></span>
                </div>
                <div className="tsk-assigned">
                  <div className="tsk-person">
                    <div className="tsk-avatar">{row.responsible?.initials ?? '--'}</div>
                    <div>
                      <div className="tsk-pname">{row.responsible?.fullName ?? 'Sin asignar'}</div>
                      <div className="tsk-prole">Responsable asignado</div>
                    </div>
                  </div>
                  <div className="tsk-due">FECHA LÍMITE<strong>{formatDate(row.dueAt)}</strong></div>
                </div>
                <div className="tsk-progress">
                  <div className="tsk-progress-head"><span>Avance registrado</span><strong>{row.progress}%</strong></div>
                  <div className="tsk-bar"><i style={{ width: `${row.progress}%` }} /></div>
                </div>
                <div className="tsk-foot">
                  <span className={`tsk-priority ${priorityTone(row.priority)}`}><i />Prioridad {row.priorityLabel}</span>
                  <div className="flex gap-1">
                    <button type="button" className="tsk-icon" title="Ver detalle" onClick={() => void openSummary(row.id)}>◉</button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        ) : (
          <section className="tsk-table-wrap show">
            <table className="tsk-table">
              <thead>
                <tr>
                  <th>Código / tarea</th><th>Tipo</th><th>Empresa</th><th>Responsable</th><th>Cliente</th>
                  <th>Orden</th><th>Fecha límite</th><th>Prioridad</th><th>Estado</th><th>Avance</th><th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && !loading ? (
                  <tr><td colSpan={11}><div className="tsk-empty"><strong>No se encontraron tareas</strong>Ajusta los filtros o registra una nueva tarea.</div></td></tr>
                ) : null}
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.code}</strong><div style={{ marginTop: 4 }}>{row.title}</div></td>
                    <td>{row.taskTypeLabel}</td>
                    <td>{row.company.name}</td>
                    <td>{row.responsible?.fullName ?? 'Sin asignar'}</td>
                    <td>{row.customer?.name ?? '—'}</td>
                    <td>{row.workOrder?.code ?? '—'}</td>
                    <td>{formatDate(row.dueAt)}</td>
                    <td>{row.priorityLabel}</td>
                    <td><span className={`tsk-badge ${statusTone(row.status)}`}>{row.statusLabel}</span></td>
                    <td>{row.progress}%</td>
                    <td><button type="button" className="tsk-icon" title="Ver detalle" onClick={() => void openSummary(row.id)}>◉</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>

      <div className={`tsk-overlay ${openId ? 'open' : ''}`} onClick={closeDrawer} />
      <aside className={`tsk-drawer ${openId ? 'open' : ''}`} aria-hidden={!openId}>
        <div className="tsk-drawer-head">
          <div>
            <div className="tsk-eyebrow">Resumen de la tarea</div>
            <h2>{summary?.title ?? (summaryLoading ? 'Cargando…' : 'Ficha de actividad')}</h2>
            <p>{summary ? `${summary.code} · ${summary.company?.name ?? '—'}` : 'Consulta el detalle operativo de la actividad.'}</p>
          </div>
          <button type="button" className="tsk-icon" onClick={closeDrawer}>✕</button>
        </div>
        <div className="tsk-drawer-body">
          {summaryLoading ? <><div className="tsk-skel" /><div className="tsk-skel" /><div className="tsk-skel" /></> : null}
          {summaryError ? (
            <div className="tsk-error" role="alert">
              {summaryError}
              {openId ? <button type="button" className="tsk-btn" style={{ marginLeft: 10 }} onClick={() => void openSummary(openId)}>Reintentar</button> : null}
            </div>
          ) : null}
          {summary ? <TaskSummaryBody summary={summary} /> : null}
        </div>
        <div className="tsk-drawer-foot">
          {summary?.permissions.canDelete ? <button type="button" className="tsk-btn danger" onClick={() => void removeTask()}>Eliminar</button> : <span />}
          <div className="flex gap-2">
            <button type="button" className="tsk-btn" onClick={closeDrawer}>Cerrar</button>
            {summary?.permissions.canEdit ? (
              <Link className="tsk-btn primary" to="/modulos/ordenes/tareas/nueva" onClick={closeDrawer}>Registrar otra</Link>
            ) : null}
          </div>
        </div>
      </aside>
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
          <div className="tsk-hero-stat"><small>Orden vinculada</small><strong>{summary.workOrder?.code ?? 'No vinculada'}</strong></div>
          <div className="tsk-hero-stat"><small>Fecha límite</small><strong>{formatDate(summary.dueAt)}</strong></div>
          <div className="tsk-hero-stat"><small>Avance</small><strong>{summary.progress} %</strong></div>
        </div>
      </div>

      <div className="tsk-sum-grid">
        <div className="tsk-tile"><div className="tsk-tile-label">Cliente / área</div><div className="tsk-tile-value">{summary.customer?.name ?? 'Sin cliente asociado'}</div><div className="tsk-tile-note">Destino de la actividad</div></div>
        <div className="tsk-tile"><div className="tsk-tile-label">Situación actual</div><div className="tsk-tile-value"><span className={`tsk-badge ${statusTone(summary.status)}`}>{summary.statusLabel}</span></div><div className="tsk-tile-note">{summary.statusNote}</div></div>
        <div className="tsk-tile"><div className="tsk-tile-label">Fecha de registro</div><div className="tsk-tile-value">{formatDate(summary.createdAt)}</div><div className="tsk-tile-note">Creación de la tarea</div></div>
        <div className="tsk-tile"><div className="tsk-tile-label">Fecha límite</div><div className="tsk-tile-value">{formatDate(summary.dueAt)}</div><div className="tsk-tile-note">Planificación de la actividad</div></div>
      </div>

      <div className="tsk-sec"><h3>Descripción de la actividad</h3><span>DETALLE</span></div>
      <div className="tsk-panel"><p className="tsk-description">{summary.description || 'No se ha registrado una descripción para esta tarea.'}</p></div>

      <div className="tsk-sec"><h3>Responsable asignado</h3><span>PERSONAL</span></div>
      <div className="tsk-panel">
        <div className="tsk-person-panel">
          <div className="tsk-avatar">{primary?.initials ?? '--'}</div>
          <div>
            <div className="tsk-pname">{primary?.fullName ?? 'Sin asignar'}</div>
            <div className="tsk-prole">{primary ? 'Técnico responsable de la actividad' : 'Sin responsable asignado'}</div>
          </div>
          <div className="tsk-person-extra">{primary ? 'ASIGNADO' : 'POR ASIGNAR'}</div>
        </div>
        {summary.assignees.length > 1 ? <p className="tsk-tile-note" style={{ marginTop: 10 }}>+{summary.assignees.length - 1} responsables adicionales</p> : null}
      </div>

      <div className="tsk-sec"><h3>Avance de la tarea</h3><span>{summary.progress === 100 ? 'FINALIZADA' : 'SEGUIMIENTO'}</span></div>
      <div className="tsk-panel">
        <div className="tsk-progress-panel">
          <div className="tsk-ring" style={{ ['--progress' as string]: `${summary.progress * 3.6}deg` }}><strong>{summary.progress}%</strong></div>
          <div>
            <b style={{ fontSize: 11, color: '#355268' }}>{progressLabel(summary.progress)}</b>
            <small style={{ display: 'block', fontSize: 9, color: '#8c9ca6', margin: '4px 0 8px' }}>{summary.progress}% del trabajo reportado</small>
            <div className="tsk-bar" style={{ height: 7 }}><i style={{ width: `${summary.progress}%` }} /></div>
          </div>
        </div>
      </div>

      <div className="tsk-sec"><h3>Trazabilidad</h3><span>HISTORIAL</span></div>
      <div className="tsk-panel">
        {summary.events.length === 0 ? <p className="tsk-tile-note">Aún no hay movimientos registrados.</p> : (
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

      <div className="tsk-sec"><h3>Control de ejecución</h3><span>CHECKLIST</span></div>
      <div className="tsk-panel">
        {summary.checklist.totalCount === 0 ? <p className="tsk-tile-note">Esta tarea no tiene checklist configurado.</p> : (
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
  if (status === 'COMPLETED' || status === 'DONE') return 'green'
  if (status === 'IN_PROGRESS') return 'blue'
  if (status === 'OVERDUE') return 'red'
  if (status === 'PENDING' || status === 'ASSIGNED') return 'amber'
  return 'gray'
}

function priorityTone(priority: string) {
  if (priority === 'URGENT' || priority === 'HIGH') return 'high'
  if (priority === 'LOW') return 'low'
  return ''
}

function progressLabel(progress: number) {
  if (progress <= 0) return 'Pendiente de inicio'
  if (progress >= 100) return 'Actividad completada'
  return 'Actividad en desarrollo'
}

function formatDate(value: string | null) {
  if (!value) return 'Sin fecha definida'
  return new Date(value).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString('es-PE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function isSummary(value: unknown): value is TaskSummary {
  return Boolean(value && typeof value === 'object' && 'code' in value && 'permissions' in value)
}
