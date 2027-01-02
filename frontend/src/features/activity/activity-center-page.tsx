import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { ReminderDetailsDrawer, type ReminderDetail } from './reminder-details-drawer.tsx'
import './activity-center.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type CalendarEvent = {
  id: string
  date: string
  time: string
  title: string
  category: string
  entity: string
  company: string
  owner: string
  status: string
  source: string
  desc: string
  priority?: string
  recipients?: string[]
  channels?: string[]
  lead?: number[]
  allDay?: boolean
  auto?: boolean
  companyId?: string
}

type RecipientPick = {
  recipientType: string
  recipientId?: string
  displayName: string
  email?: string | null
  roleLabel?: string | null
  areaLabel?: string | null
}

type AreaRow = { id: string; name: string }
type Summary = { today: number; pending: number; overdue: number; doneMonth: number }

const COLORS: Record<string, string> = {
  service: '#3186b8',
  contract: '#159a83',
  payment: '#d39b35',
  internal: '#8064b7',
  manual: '#c96576',
}
const LABELS: Record<string, string> = {
  service: 'Vencimiento de servicio',
  contract: 'Contrato / renovación',
  payment: 'Pago u obligación',
  internal: 'Actividad interna',
  manual: 'Recordatorio manual',
}
const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendiente',
  overdue: 'Vencido',
  done: 'Completado',
  progress: 'En proceso',
}

const SEGMENT_FIELDS: Record<string, Array<[string, string, ...string[]]>> = {
  STAFF: [
    ['area', 'Área', 'Todas', 'Operaciones', 'Administración', 'Área técnica / NOC', 'Comercial', 'Cobranza', 'Logística'],
    ['role', 'Cargo', 'Todos', 'Técnico', 'Administrador', 'Especialista NOC', 'Analista'],
    ['status', 'Estado del usuario', 'Todos', 'ACTIVE', 'INACTIVE'],
  ],
  CUSTOMER: [
    ['district', 'Distrito / localidad', 'Todos', 'Hualahoyo', 'Concepción', 'Sicaya', 'Huancayo', 'Tarma', 'Pilcomayo'],
    ['service', 'Estado del servicio', 'Todos', 'Activo', 'Suspendido', 'Pendiente de instalación'],
    ['plan', 'Plan contratado', 'Todos', 'Básico', 'Intermedio', 'Corporativo'],
  ],
  SUPPLIER: [
    ['service', 'Tipo de servicio', 'Todos', 'Internet', 'Software', 'Equipamiento', 'Transporte', 'Mantenimiento'],
    ['status', 'Estado', 'Todos', 'Activo', 'Inactivo'],
  ],
  EXTERNAL: [['group', 'Grupo', 'Todos', 'Contacto técnico', 'Contacto administrativo', 'Otro']],
}

const MODULE_FIELDS: Record<string, Array<[string, string, ...string[]]>> = {
  clients: [
    ['district', 'Distrito / localidad', 'Todos', 'Hualahoyo', 'Concepción', 'Sicaya', 'Huancayo', 'Tarma', 'Pilcomayo'],
    ['service', 'Estado del servicio', 'Todos', 'Activo', 'Suspendido', 'Pendiente de instalación'],
    ['plan', 'Plan', 'Todos', 'Básico', 'Intermedio', 'Corporativo'],
    ['type', 'Tipo de cliente', 'Todos', 'Doméstico', 'Corporativo'],
  ],
  contracts: [
    ['status', 'Estado contractual', 'Todos', 'ACTIVE', 'EXPIRED', 'DRAFT'],
    ['kind', 'Tipo de contrato', 'Todos', 'Servicio', 'Arrendamiento', 'Proveedor'],
  ],
  suppliers: [
    ['service', 'Tipo de servicio', 'Todos', 'Internet', 'Software', 'Equipamiento', 'Transporte', 'Mantenimiento'],
    ['status', 'Estado', 'Todos', 'Activo', 'Inactivo'],
  ],
  workorders: [
    ['status', 'Estado de orden', 'Todos', 'PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED'],
    ['area', 'Equipo responsable', 'Todos', 'Operaciones', 'NOC', 'Instalaciones', 'Mantenimiento'],
  ],
  nodes: [
    ['district', 'Distrito / localidad', 'Todos', 'Hualahoyo', 'Concepción', 'Sicaya', 'Huancayo', 'Tarma', 'Pilcomayo'],
    ['type', 'Tipo de nodo', 'Todos', 'Principal', 'Distribución', 'Acceso'],
    ['status', 'Estado', 'Todos', 'Operativo', 'Alerta', 'Fuera de servicio'],
  ],
  billing: [
    ['status', 'Estado de pago', 'Todos', 'PENDING', 'OVERDUE', 'PAID', 'PARTIAL'],
    ['period', 'Periodo de vencimiento', 'Todos', 'Hoy', 'Esta semana', 'Este mes'],
  ],
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}
function keyOf(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
function messageOf(caught: unknown) {
  return caught instanceof ApiError ? caught.message : tx('No se pudo completar la operación.')
}

export function ActivityCenterPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('notifications.manage') ?? false
  const companies = session?.companies ?? []
  const activeCompanyId = session?.activeCompanyId ?? companies[0]?.companyId ?? ''

  const [current, setCurrent] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selected, setSelected] = useState(() => new Date())
  const [view, setView] = useState<'month' | 'week' | 'day'>('month')
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [summary, setSummary] = useState<Summary>({ today: 0, pending: 0, overdue: 0, doneMonth: 0 })
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [companyFilter, setCompanyFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ReminderDetail | null>(null)
  const [drawerEvent, setDrawerEvent] = useState<CalendarEvent | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!modalOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [modalOpen])

  const range = useMemo(() => {
    if (view === 'day') {
      const k = keyOf(selected)
      return { from: k, to: k }
    }
    if (view === 'week') {
      const start = new Date(selected)
      start.setDate(selected.getDate() - ((selected.getDay() + 6) % 7))
      const end = new Date(start)
      end.setDate(start.getDate() + 6)
      return { from: keyOf(start), to: keyOf(end) }
    }
    const first = new Date(current.getFullYear(), current.getMonth(), 1)
    const offset = (first.getDay() + 6) % 7
    const start = new Date(first)
    start.setDate(first.getDate() - offset)
    const end = new Date(start)
    end.setDate(start.getDate() + 41)
    return { from: keyOf(start), to: keyOf(end) }
  }, [current, selected, view])

  const reload = useCallback(async () => {
    if (!session) return
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ from: range.from, to: range.to })
      if (companyFilter) params.set('companyId', companyFilter)
      if (categoryFilter !== 'all') params.set('category', categoryFilter)
      if (debounced) params.set('q', debounced)
      const summaryParams = new URLSearchParams()
      if (companyFilter) summaryParams.set('companyId', companyFilter)
      const [calendar, stats] = await Promise.all([
        apiClient.getJson(`/api/v1/activities/calendar?${params}`) as Promise<CalendarEvent[]>,
        apiClient.getJson(`/api/v1/activities/summary?${summaryParams}`) as Promise<Summary>,
      ])
      setEvents(Array.isArray(calendar) ? calendar : [])
      setSummary(stats)
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setLoading(false)
    }
  }, [categoryFilter, companyFilter, debounced, range.from, range.to, session])

  useEffect(() => {
    void
  reload()
  }, [reload])

  const filtered = events
  const filtersActive = Boolean(search.trim() || categoryFilter !== 'all' || companyFilter)
  const pendingShare = summary.pending + summary.doneMonth > 0 ? Math.round((summary.pending / (summary.pending + summary.doneMonth)) * 100) : 0
  const overdueShare = summary.pending + summary.overdue > 0 ? Math.round((summary.overdue / (summary.pending + summary.overdue)) * 100) : 0

  const monthTitle =
    view === 'day'
      ? new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).format(selected)
      : new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(current)
  const monthSubtitle =
    view === 'month' ? tx('Vista mensual · Agenda unificada') : view === 'week' ? tx('Vista semanal · Agenda unificada') : tx('Agenda del día · Ordenada por hora')

  function openDay(day: Date) {
    setSelected(day)
    setCurrent(new Date(day.getFullYear(), day.getMonth(), 1))
    setChosenId(null)
    setView('day')
  }

  function openReminder(item: CalendarEvent) {
    setChosenId(item.id)
    setDrawerEvent(item)
  }

  function shiftPeriod(step: number) {
    if (view === 'day') {
      const next = new Date(selected)
      next.setDate(selected.getDate() + step)
      openDay(next)
      return
    }
    if (view === 'week') {
      const next = new Date(selected)
      next.setDate(selected.getDate() + step * 7)
      setSelected(next)
      setCurrent(new Date(next.getFullYear(), next.getMonth(), 1))
      setChosenId(null)
      return
    }
    const next = new Date(current.getFullYear(), current.getMonth() + step, 1)
    setCurrent(next)
    setSelected(new Date(next.getFullYear(), next.getMonth(), Math.min(selected.getDate(), new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate())))
  }

  function clearFilters() {
    setSearch('')
    setCategoryFilter('all')
    setCompanyFilter('')
  }

  return (
    <Workspace title={tx('Centro de actividad')}>
      <div className="act-page">
        <div className="act-pagehead">
          <div>
            <div className="act-eyebrow">{tx('Agenda empresarial · Organización y seguimiento')}</div>
            <h1>{tx('Centro de actividad')}</h1>
            <div className="act-sub">{tx('Centraliza vencimientos, compromisos y recordatorios de todas las áreas de la empresa.')}</div>
          </div>
          <div className="act-actions">
            <button type="button" className="act-btn" onClick={() => { const now = new Date(); setSelected(now); setCurrent(new Date(now.getFullYear(), now.getMonth(), 1)); setView('day'); setChosenId(null) }}>{tx('Hoy')}</button>
            {canManage ? (
              <button type="button" className="act-btn primary" onClick={() => setModalOpen(true)}>{tx('Nuevo recordatorio')}</button>
            ) : null}
          </div>
        </div>

        {loading && !events.length ? (
          <section className="act-stats" aria-hidden="true">
            <div className="act-skel stat" /><div className="act-skel stat" /><div className="act-skel stat" /><div className="act-skel stat" />
          </section>
        ) : (
          <section className="act-stats">
            <Stat tone="blue" label={tx('Actividades de hoy')} value={summary.today} note="Compromisos programados" trend="Agenda del día" trendTone="positive" icon="clock" spark />
            <Stat tone="amber" label={tx('Pendientes')} value={summary.pending} note="Requieren seguimiento" trend="Seguimiento requerido" trendTone="warning" icon="pending" progress={pendingShare} />
            <Stat tone="red" label={tx('Vencidos')} value={summary.overdue} note="Fuera de plazo" trend="Atención prioritaria" trendTone="danger" icon="alert" progress={overdueShare} />
            <Stat tone="green" label={tx('Completados este mes')} value={summary.doneMonth} note="Actividades cerradas" trend="Objetivos cumplidos" trendTone="positive" icon="check" spark />
          </section>
        )}

        <div className="act-toolbar">
          <div className="act-search">
            <span><SearchIcon /></span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tx('Buscar actividad, cliente, proveedor o responsable...')} aria-label={tx('Buscar actividad, cliente, proveedor o responsable')} />
          </div>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label={tx('Filtrar por categoría')}>
            <option value="all">{tx('Todas las categorías')}</option>
            <option value="service">{tx('Vencimientos de servicios')}</option>
            <option value="contract">{tx('Contratos y renovaciones')}</option>
            <option value="payment">{tx('Pagos y obligaciones')}</option>
            <option value="internal">{tx('Actividades internas')}</option>
            <option value="manual">{tx('Recordatorios manuales')}</option>
          </select>
          <select value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value)} aria-label={tx('Filtrar por empresa')}>
            <option value="">{tx('Todas las empresas')}</option>
            {companies.map((company) => (
              <option key={company.companyId} value={company.companyId}>{company.tradeName || company.legalName}</option>
            ))}
          </select>
          <div className="act-views" role="tablist" aria-label={tx('Vista del calendario')}>
            {(['month', 'week', 'day'] as const).map((item) => (
              <button key={item} type="button" role="tab" aria-selected={view === item} className={view === item ? 'active' : ''} onClick={() => setView(item)}>
                {item === 'month' ? tx('Mes') : item === 'week' ? tx('Semana') : tx('Día')}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <div className="act-error" role="alert">
            <span>{error}</span>
            <button type="button" className="act-btn small" onClick={() => void
  reload()}>{tx('Reintentar')}</button>
          </div>
        ) : null}

        {loading && !events.length ? <div className="act-skel cal" aria-label={tx('Cargando calendario')} /> : (
        <section className="act-calendar">
          <div className="act-calhead">
            <div className="act-month">
              <div className="act-calmark"><CalendarIcon /></div>
              <div className="act-arrows">
                <button type="button" className="act-arrow" aria-label={tx('Periodo anterior')} onClick={() => shiftPeriod(-1)}>‹</button>
                <button type="button" className="act-arrow" aria-label={tx('Periodo siguiente')} onClick={() => shiftPeriod(1)}>›</button>
              </div>
              <div>
                <h2>{monthTitle}</h2>
                <small>{loading ? tx('Actualizando agenda…') : monthSubtitle}</small>
              </div>
              <span className="act-month-pill">{'CALENDARIO'}</span>
            </div>
            <div className="act-calmeta">
              <div className="act-legend">
                <span><i className="act-dot" style={{ background: '#59c4f0' }} />{tx('Servicios')}</span>
                <span><i className="act-dot" style={{ background: '#5bd6b8' }} />{tx('Contratos')}</span>
                <span><i className="act-dot" style={{ background: '#ffc65b' }} />{tx('Pagos')}</span>
                <span><i className="act-dot" style={{ background: '#c1a9ff' }} />{tx('Internas')}</span>
                <span><i className="act-dot" style={{ background: '#ff8290' }} />{tx('Manuales')}</span>
              </div>
              <button type="button" className="act-btn small" onClick={clearFilters}>{tx('Limpiar filtros')}</button>
            </div>
          </div>

          <div className="act-calgrid-scroll">
            {view !== 'day' ? (
              <>
                <div className="act-weekdays"><div>{tx('Lun')}</div><div>{tx('Mar')}</div><div>{tx('Mié')}</div><div>{tx('Jue')}</div><div>{tx('Vie')}</div><div>{tx('Sáb')}</div><div>{tx('Dom')}</div></div>
                <div className="act-days">
                  {buildDays(current, selected, view).map((cell) => {
                    const dayEvents = filtered.filter((item) => item.date === cell.key)
  return (
                      <div
                        key={cell.key}
                        role="button"
                        tabIndex={0}
                        className={`act-day${cell.muted ? ' muted' : ''}${cell.selected ? ' selected' : ''}${cell.today ? ' today' : ''}`}
                        onClick={() => openDay(cell.date)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            openDay(cell.date)
                          }
                        }}
                      >
                        <div className="act-date">{cell.date.getDate()}</div>
                        {dayEvents.slice(0, 4).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className={`act-event${item.status === 'overdue' ? ' overdue' : ''}${item.status === 'done' ? ' done' : ''}`}
                            style={{ ['--c' as string]: COLORS[item.category] || COLORS.manual }}
                            title={`${item.time ? `${item.time} · ` : ''}${item.title}`}
                            onClick={(event) => {
                              event.stopPropagation()
                              openReminder(item)
                            }}
                          >
                            {item.time ? <span className="act-event-time">{item.time}</span> : null}
                            <span className="act-event-title">{item.title}</span>
                          </button>
                        ))}
                        {dayEvents.length > 4 ? (
                          <button type="button" className="act-more" onClick={(event) => { event.stopPropagation(); openDay(cell.date) }}>
                            +{dayEvents.length - 4} {tx('más')}
                          </button>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </>
            ) : (
              <DayAgenda
                selected={selected}
                events={filtered.filter((item) => item.date === keyOf(selected)).sort((a, b) => (a.time || '').localeCompare(b.time || ''))}
                chosenId={chosenId}
                onChoose={(id) => {
                  const item = filtered.find((event) => event.id === id)
                  if (item) openReminder(item)
                }}
              />
            )}
          </div>

          {!loading && !error && !filtered.length ? (
            <div className="act-state">
              <strong>{filtersActive ? tx('No hay coincidencias con los filtros aplicados') : tx('No hay actividades en este periodo')}</strong>
              {filtersActive
                ? tx('Prueba con otra búsqueda o limpia los filtros para ver la agenda completa.')
                : tx('Cuando existan vencimientos, compromisos o recordatorios, aparecerán en el calendario.')}
              <div>
                {filtersActive ? <button type="button" className="act-btn" onClick={clearFilters}>{tx('Limpiar filtros')}</button> : null}
                {!filtersActive && canManage ? <button type="button" className="act-btn primary" onClick={() => setModalOpen(true)}>{tx('Nuevo recordatorio')}</button> : null}
              </div>
            </div>
          ) : null}

          <div className="act-calfoot">
            <span><b>{filtered.length}</b> {filtered.length === 1 ? 'actividad visible' : 'actividades visibles'} · {view === 'month' ? 'agenda del mes' : view === 'week' ? 'agenda de la semana' : tx('agenda del día')}</span>
            <span>{tx('Los horarios se muestran en hora de Lima')}</span>
          </div>
        </section>
        )}

      </div>

      {drawerEvent ? (
        <ReminderDetailsDrawer
          event={drawerEvent}
          canManage={canManage}
          onClose={() => {
            setDrawerEvent(null)
            setChosenId(null)
          }}
          onChanged={reload}
          onEdit={(detail) => {
            setDrawerEvent(null)
            setEditing(detail)
          }}
          onToast={setToast}
        />
      ) : null}

      {modalOpen || editing ? (
        <ActivityFormModal
          companies={companies}
          defaultCompanyId={companyFilter || activeCompanyId}
          defaultDate={keyOf(selected)}
          editing={editing}
          onClose={() => {
            setModalOpen(false)
            setEditing(null)
          }}
          onSaved={async (message) => {
            const wasEditing = Boolean(editing)
            setModalOpen(false)
            setEditing(null)
            setToast(message)
            if (!wasEditing) setView('day')
            await reload()
          }}
        />
      ) : null}

      {toast ? <div className="act-toast">{toast}</div> : null}
    </Workspace>
  )
}

function Stat({
  tone,
  label,
  value,
  note,
  trend,
  trendTone,
  icon,
  spark,
  progress,
}: {
  tone: 'blue' | 'amber' | 'red' | 'green'
  label: string
  value: number
  note: string
  trend: string
  trendTone: 'positive' | 'warning' | 'danger'
  icon: 'clock' | 'pending' | 'alert' | 'check'
  spark?: boolean
  progress?: number
}) {
  return (
    <article className={`act-stat ${tone}`}>
      <div className="act-stat-top">
        <span>{label}</span>
        <span className="act-staticon"><StatIcon name={icon} /></span>
      </div>
      <div className="act-stat-main">
        <div className="act-statnum">{pad(value)}</div>
        <div className={`act-stat-trend ${trendTone}`}>{trend}</div>
      </div>
      <div className="act-statnote">{note}</div>
      {spark ? <div className="act-spark" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div> : null}
      {typeof progress === 'number' ? <div className="act-progress" aria-hidden="true"><span style={{ ['--progress' as string]: `${progress}%` }} /></div> : null}
      <div className="act-orbit" aria-hidden="true" />
    </article>
  )
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  )
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </svg>
  )
}

function StatIcon({ name }: { name: 'clock' | 'pending' | 'alert' | 'check' }) {
  if (name === 'clock') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4.5l3 1.5" />
      </svg>
    )
  }
  if (name === 'pending') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4M12 16h.01" />
      </svg>
    )
  }
  if (name === 'alert') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4 3.8 19h16.4L12 4Z" />
        <path d="M12 10v4M12 16.5h.01" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="m8.5 12.2 2.3 2.3 4.7-5" />
    </svg>
  )
}

function DayAgenda({
  selected,
  events,
  chosenId,
  onChoose,
}: {
  selected: Date
  events: CalendarEvent[]
  chosenId: string | null
  onChoose: (id: string) => void
}) {
  return (
    <div className="act-day-agenda">
      <div className="act-day-agenda-head">
        <div>
          <div className="act-day-agenda-date">{new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).format(selected)}</div>
          <div className="act-day-agenda-summary">{tx('Programaciones del día · Orden cronológico')}</div>
        </div>
        <div className="act-day-agenda-count">{events.length} {events.length === 1 ? 'actividad' : 'actividades'}</div>
      </div>
      {!events.length ? (
        <div className="act-day-empty"><strong>{tx('No hay recordatorios para esta fecha')}</strong>{tx('Este día está libre. Puedes agregar una programación con “Nuevo recordatorio”.')}</div>
      ) : (
        <div className="act-day-timeline">
          {events.map((event) => (
            <div key={event.id} className="act-day-row">
              <div className="act-day-time">{event.time || tx('Todo el día')}</div>
              <div className="act-day-event-wrap" style={{ ['--event-color' as string]: COLORS[event.category] || COLORS.manual }}>
                <div
                  className={`act-day-event-card${chosenId === event.id ? ' selected' : ''}`}
                  onClick={() => onChoose(event.id)}
                >
                  <div>
                    <div className="act-day-event-title">{event.title}</div>
                    <div className="act-day-event-meta">{event.entity} · {event.owner} · {tx(LABELS[event.category] || event.category)}</div>
                  </div>
                  <div className="act-day-event-right">
                    <span className={`act-tag ${event.status}`}>{tx(STATUS_LABEL[event.status] || event.status)}</span>
                    <span style={{ color: '#91a0a7', fontSize: 16 }}>›</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function buildDays(current: Date, selected: Date, view: 'month' | 'week') {
  const first = new Date(current.getFullYear(), current.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7
  let start = new Date(first)
  start.setDate(first.getDate() - offset)
  if (view === 'week') {
    start = new Date(selected)
    start.setDate(selected.getDate() - ((selected.getDay() + 6) % 7))
  }
  const count = view === 'month' ? 42 : 7
  const todayKey = keyOf(new Date())
  const selectedKey = keyOf(selected)
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(start)
    date.setDate(start.getDate() + i)
    const key = keyOf(date)
    return {
      date,
      key,
      muted: view === 'month' && date.getMonth() !== current.getMonth(),
      selected: key === selectedKey,
      today: key === todayKey,
    }
  })
}

function ActivityFormModal({
  companies,
  defaultCompanyId,
  defaultDate,
  editing,
  onClose,
  onSaved,
}: {
  companies: Array<{ companyId: string; legalName: string; tradeName: string | null }>
  defaultCompanyId: string
  defaultDate: string
  editing?: ReminderDetail | null
  onClose: () => void
  onSaved: (message: string) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('MANUAL')
  const [priority, setPriority] = useState('NORMAL')
  const [companyId, setCompanyId] = useState(defaultCompanyId || companies[0]?.companyId || '')
  const [areaId, setAreaId] = useState('')
  const [areas, setAreas] = useState<AreaRow[]>([])
  const [description, setDescription] = useState('')
  const [audience, setAudience] = useState('STAFF')
  const [recipientMode, setRecipientMode] = useState('INDIVIDUAL')
  const [selectedPeople, setSelectedPeople] = useState<RecipientPick[]>([])
  const [staffQuery, setStaffQuery] = useState('')
  const [staffResults, setStaffResults] = useState<RecipientPick[]>([])
  const [staffOpen, setStaffOpen] = useState(false)
  const [externalTarget, setExternalTarget] = useState('')
  const [recipientFilters, setRecipientFilters] = useState<Record<string, string>>({})
  const [groupCount, setGroupCount] = useState<number | null>(null)
  const [startDate, setStartDate] = useState(defaultDate)
  const [startTime, setStartTime] = useState('09:00')
  const [allDay, setAllDay] = useState(false)
  const [repeat, setRepeat] = useState('NONE')
  const [repeatUntil, setRepeatUntil] = useState('')
  const [leads, setLeads] = useState<number[]>([10])
  const [channelSystem, setChannelSystem] = useState(true)
  const [channelEmail, setChannelEmail] = useState(false)
  const [channelWhatsApp, setChannelWhatsApp] = useState(false)
  const [whatsappSender, setWhatsappSender] = useState<{ configured: boolean; phone: string | null; status: string | null; label: string | null } | null>(null)
  const [emailSubject, setEmailSubject] = useState('')
  const [sourceModule, setSourceModule] = useState('')
  const [sourceScope, setSourceScope] = useState('SINGLE')
  const [sourceFilters, setSourceFilters] = useState<Record<string, string>>({})
  const [moduleQuery, setModuleQuery] = useState('')
  const [moduleResults, setModuleResults] = useState<Array<{ id: string; label: string; meta?: string | null }>>([])
  const [moduleOpen, setModuleOpen] = useState(false)
  const [sourceRecord, setSourceRecord] = useState<{ id: string; label: string } | null>(null)
  const [modulePreviewCount, setModulePreviewCount] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!companyId) return
    void
  apiClient
      .getJson(`/api/v1/activities/areas?companyId=${companyId}`)
      .then((body) => {
        if (Array.isArray(body)) setAreas(body.filter((item): item is AreaRow => typeof item === 'object' && item !== null && 'id' in item && 'name' in item))
      })
      .catch(() => setAreas([]))
  }, [companyId])

  useEffect(() => {
    if (!companyId) return
    void
  apiClient
      .getJson(`/api/v1/activities/whatsapp-sender?companyId=${companyId}`)
      .then((body) => {
        const row = body as { configured?: boolean; phone?: string | null; status?: string | null; label?: string | null }
        setWhatsappSender({
          configured: Boolean(row.configured),
          phone: row.phone ?? null,
          status: row.status ?? null,
          label: row.label ?? null,
        })
      })
      .catch(() => setWhatsappSender({ configured: false, phone: null, status: null, label: null }))
  }, [companyId])

  useEffect(() => {
    if (!editing) return
    setTitle(editing.title)
    setCategory(editing.dbCategory || 'MANUAL')
    setPriority(editing.dbPriority || editing.priority || 'NORMAL')
    setCompanyId(editing.companyId)
    setAreaId(editing.responsibleAreaId || '')
    setDescription(editing.desc === 'Sin descripción adicional' ? '' : editing.desc)
    setAudience(editing.audienceType || 'STAFF')
    setRecipientMode(editing.recipientMode || 'INDIVIDUAL')
    setSelectedPeople((editing.recipientsDetail || []).map((item) => ({
      recipientType: item.recipientType,
      recipientId: item.recipientId || undefined,
      displayName: item.displayName,
      email: item.email,
      roleLabel: item.roleLabel,
      areaLabel: item.areaLabel,
    })))
    setStartDate(editing.date)
    setStartTime(editing.time || '09:00')
    setAllDay(Boolean(editing.allDay))
    setRepeat(editing.recurrenceRule || 'NONE')
    setRepeatUntil(editing.recurrenceUntil || '')
    setLeads((editing.reminders || []).map((item) => item.leadMinutes).filter((value, index, list) => list.indexOf(value) === index))
    setChannelSystem((editing.channelTypes || []).includes('SYSTEM'))
    setChannelEmail((editing.channelTypes || []).includes('EMAIL'))
    setChannelWhatsApp((editing.channelTypes || []).includes('WHATSAPP'))
    setEmailSubject(editing.emailSubject || '')
    setSourceModule(editing.sourceModule || '')
    setSourceScope(editing.sourceScope || 'SINGLE')
    setSourceRecord(editing.sourceRecordId && editing.sourceRecordLabel ? { id: editing.sourceRecordId, label: editing.sourceRecordLabel } : null)
    setSourceFilters(editing.sourceFilters || {})
    setRecipientFilters(editing.recipientFilters || {})
  }, [editing])

  useEffect(() => {
    if (audience !== 'STAFF' || recipientMode !== 'INDIVIDUAL') return
    if (staffQuery.trim().length < 2) {
      setStaffResults([])
      setStaffOpen(false)
      return
    }
    const timer = window.setTimeout(() => {
      void
  apiClient
        .getJson(`/api/v1/activities/search-recipients?companyId=${companyId}&type=STAFF&q=${encodeURIComponent(staffQuery.trim())}`)
        .then((body) => {
          const items = (body as { items?: RecipientPick[] }).items ?? []
          setStaffResults(items.filter((item) => !selectedPeople.some((sel) => sel.recipientId === item.recipientId)))
          setStaffOpen(true)
        })
        .catch(() => {
          setStaffResults([])
          setStaffOpen(false)
        })
    }, 280)
    return () => window.clearTimeout(timer)
  }, [audience, companyId, recipientMode, selectedPeople, staffQuery])

  useEffect(() => {
    if (recipientMode !== 'GROUP' || !companyId) return
    const timer = window.setTimeout(() => {
      void
  apiClient
        .postJson('/api/v1/activities/preview-segment', {
          companyId,
          kind: 'recipients',
          targetType: audience,
          filters: recipientFilters,
        })
        .then((body) => setGroupCount((body as { count?: number }).count ?? 0))
        .catch(() => setGroupCount(null))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [audience, companyId, recipientFilters, recipientMode])

  useEffect(() => {
    if (!sourceModule || sourceScope !== 'FILTERED' || !companyId) return
    const timer = window.setTimeout(() => {
      void
  apiClient
        .postJson('/api/v1/activities/preview-segment', {
          companyId,
          kind: 'module',
          targetType: 'MODULE',
          module: sourceModule,
          filters: sourceFilters,
        })
        .then((body) => setModulePreviewCount((body as { count?: number }).count ?? 0))
        .catch(() => setModulePreviewCount(null))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [companyId, sourceFilters, sourceModule, sourceScope])

  useEffect(() => {
    if (!sourceModule || sourceScope !== 'SINGLE' || moduleQuery.trim().length < 2) {
      setModuleResults([])
      setModuleOpen(false)
      return
    }
    const timer = window.setTimeout(() => {
      void
  apiClient
        .getJson(`/api/v1/activities/modules/${sourceModule}/records?companyId=${companyId}&q=${encodeURIComponent(moduleQuery.trim())}`)
        .then((body) => {
          setModuleResults((body as { items?: Array<{ id: string; label: string; meta?: string | null }> }).items ?? [])
          setModuleOpen(true)
        })
        .catch(() => {
          setModuleResults([])
          setModuleOpen(false)
        })
    }, 280)
    return () => window.clearTimeout(timer)
  }, [companyId, moduleQuery, sourceModule, sourceScope])

  function toggleLead(value: number, checked: boolean) {
    setLeads((prev) => (checked ? [...new Set([...prev, value])] : prev.filter((item) => item !== value)))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    const channels = [
      ...(channelSystem ? ['SYSTEM'] : []),
      ...(channelEmail ? ['EMAIL'] : []),
      ...(channelWhatsApp ? ['WHATSAPP'] : []),
    ]
    if (!channels.length) {
      setFormError('Selecciona al menos un canal de notificación.')
      return
    }
    if (recipientMode === 'INDIVIDUAL' && audience === 'STAFF' && !selectedPeople.length) {
      setFormError('Busca y agrega al menos un colaborador destinatario.')
      return
    }
    if (recipientMode === 'INDIVIDUAL' && audience !== 'STAFF' && !externalTarget.trim() && !selectedPeople.length) {
      setFormError('Indica el destinatario de esta programación.')
      return
    }
    if (recipientMode === 'GROUP' && !Object.values(recipientFilters).some((value) => value && value !== 'all')) {
      setFormError('Aplica al menos un filtro para definir el grupo destinatario.')
      return
    }
    if (sourceModule && sourceScope === 'FILTERED' && !Object.values(sourceFilters).some((value) => value && value !== 'all')) {
      setFormError('Aplica al menos un filtro para definir los registros vinculados.')
      return
    }
    if (sourceModule && sourceScope === 'SINGLE' && !sourceRecord) {
      setFormError('Busca y selecciona el registro que deseas vincular.')
      return
    }

    const recipients =
      recipientMode === 'INDIVIDUAL'
        ? audience === 'STAFF'
          ? selectedPeople
          : selectedPeople.length
            ? selectedPeople
            : [{
                recipientType: audience,
                displayName: externalTarget.trim(),
                email: externalTarget.includes('@') ? externalTarget.trim() : undefined,
              }]
        : selectedPeople

    const payload = {
      companyId,
      title,
      description,
      category,
      priority,
      startDate,
      startTime: allDay ? undefined : startTime,
      allDay,
      timezone: 'America/Lima',
      recurrenceRule: repeat,
      recurrenceUntil: repeat === 'NONE' ? undefined : repeatUntil || undefined,
      responsibleAreaId: areaId || undefined,
      responsibleAreaLabel: areas.find((item) => item.id === areaId)?.name,
      audienceType: audience,
      recipientMode,
      segmentResolution: 'FIXED',
      recipients,
      recipientFilters: recipientMode === 'GROUP' ? recipientFilters : {},
      channels,
      emailSubject: channelEmail ? emailSubject || tx('Recordatorio: {v0}', { v0: title }) : undefined,
      leadMinutes: leads,
      sourceModule: sourceModule || '',
      sourceScope: sourceModule ? sourceScope : 'NONE',
      sourceRecordId: sourceRecord?.id,
      sourceRecordLabel: sourceRecord?.label,
      sourceFilters: sourceModule && sourceScope === 'FILTERED' ? sourceFilters : {},
    }

    setSaving(true)
    try {
      if (editing)
  await apiClient.patchJson(`/api/v1/activities/${editing.id}`, payload)
      else await apiClient.postJson('/api/v1/activities', payload)
      await onSaved(editing ? tx('Programación actualizada.') : tx('Programación creada{v0}.', { v0: recipients.length ? `: ${recipients.map((item) => item.displayName).join(', ')}` : ' para el grupo segmentado' }))
    } catch (caught) {
      setFormError(messageOf(caught))
    } finally {
      setSaving(false)
    }
  }

  const audienceSearchType = audience === 'CUSTOMER' || audience === 'SUPPLIER' ? audience : null

  useEffect(() => {
    if (!audienceSearchType || recipientMode !== 'INDIVIDUAL') return
    if (externalTarget.trim().length < 2) return
    const timer = window.setTimeout(() => {
      void
  apiClient
        .getJson(`/api/v1/activities/search-recipients?companyId=${companyId}&type=${audienceSearchType}&q=${encodeURIComponent(externalTarget.trim())}`)
        .then((body) => {
          const items = (body as { items?: RecipientPick[] }).items ?? []
          setStaffResults(items)
          setStaffOpen(true)
        })
        .catch(() => setStaffOpen(false))
    }, 280)
    return () => window.clearTimeout(timer)
  }, [audienceSearchType, companyId, externalTarget, recipientMode])

  return (
    <div className="act-modalback" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="act-modal" role="dialog" aria-modal="true" aria-labelledby="act-create-title">
        <div className="act-modalhead">
          <div>
            <div className="act-eyebrow">{tx('Programación y notificaciones')}</div>
            <h2 id="act-create-title">{editing ? tx('Editar actividad') : tx('Crear nueva actividad')}</h2>
            <p className="act-modal-subtitle">{tx('Define qué se hará, quién debe recibirlo y cómo se notificará.')}</p>
          </div>
          <button type="button" className="act-close" onClick={onClose}>×</button>
        </div>
        <form onSubmit={onSubmit} className="act-modalform">
          <div className="act-modalbody">
            {formError ? <p className="act-error" role="alert">{formError}</p> : null}

            <section className="act-form-section">
              <div className="act-form-section-title"><span className="act-section-number">01</span><div><strong>{tx('Información de la actividad')}</strong><small>{tx('Datos principales y contexto de la programación.')}</small></div></div>
              <div className="act-formgrid">
                <div className="act-field full"><label>{tx('Asunto / título de la actividad *')}</label><input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tx('Ej. Reunión de coordinación de mantenimiento de red')} /></div>
                <div className="act-field"><label>{tx('Tipo de actividad *')}</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="MANUAL">{tx('Recordatorio manual')}</option>
                    <option value="INTERNAL">{tx('Actividad interna')}</option>
                    <option value="PAYMENT">{tx('Pago u obligación')}</option>
                    <option value="CONTRACT">{tx('Contrato / renovación')}</option>
                    <option value="SERVICE">{tx('Vencimiento de servicio')}</option>
                  </select>
                </div>
                <div className="act-field"><label>{tx('Prioridad')}</label>
                  <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                    <option value="LOW">{tx('Baja')}</option>
                    <option value="NORMAL">{tx('Normal')}</option>
                    <option value="HIGH">{tx('Alta')}</option>
                    <option value="URGENT">{tx('Urgente')}</option>
                  </select>
                </div>
                <div className="act-field"><label>{tx('Empresa responsable *')}</label>
                  <select required value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                    {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.tradeName || company.legalName}</option>)}
                  </select>
                </div>
                <div className="act-field"><label>{tx('Área responsable')}</label>
                  <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
                    <option value="">{tx('Sin área')}</option>
                    {areas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
                  </select>
                </div>
                <div className="act-field full"><label>{tx('Descripción e instrucciones')}</label><textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder={tx('Detalla el objetivo, actividades que deben realizarse, documentos necesarios o indicaciones...')} /></div>
              </div>
            </section>

            <section className="act-form-section">
              <div className="act-form-section-title"><span className="act-section-number">02</span><div><strong>{tx('Destinatarios')}</strong><small>{tx('Busca personas concretas o selecciona un grupo completo según el módulo.')}</small></div></div>
              <div className="act-formgrid">
                <div className="act-field"><label>{tx('Tipo de destinatario *')}</label>
                  <select value={audience} onChange={(e) => { setAudience(e.target.value); setSelectedPeople([]); setExternalTarget(''); setRecipientFilters({}) }}>
                    <option value="STAFF">{tx('Personal interno')}</option>
                    <option value="CUSTOMER">{tx('Clientes')}</option>
                    <option value="SUPPLIER">{tx('Proveedores')}</option>
                    <option value="EXTERNAL">{tx('Persona externa')}</option>
                  </select>
                </div>
                <div className="act-field"><label>{tx('Modalidad de asignación')}</label>
                  <select value={recipientMode} onChange={(e) => setRecipientMode(e.target.value)}>
                    <option value="INDIVIDUAL">{tx('Personas específicas')}</option>
                    <option value="GROUP">{tx('Grupo / segmento')}</option>
                  </select>
                </div>

                {recipientMode === 'INDIVIDUAL' && audience === 'STAFF' ? (
                  <div className="act-field full">
                    <label>{tx('Buscar y agregar personal *')}</label>
                    <div className="act-search-add">
                      <input value={staffQuery} onChange={(e) => setStaffQuery(e.target.value)} autoComplete="off" placeholder={tx('Escribe nombre, apellido, correo, cargo o área...')} />
                      <button type="button" className="act-btn small" onClick={() => { const first = staffResults[0]; if (first) { setSelectedPeople((prev) => [...prev, first]); setStaffQuery(''); setStaffOpen(false) } }}>{tx('Agregar')}</button>
                      <div className={`act-search-results${staffOpen ? ' open' : ''}`}>
                        {staffResults.length ? staffResults.map((item) => (
                          <button key={item.recipientId} type="button" className="act-search-result" onClick={() => { setSelectedPeople((prev) => [...prev, item]); setStaffQuery(''); setStaffOpen(false) }}>
                            <b>{item.displayName}</b>
                            <small>{item.roleLabel} · {item.areaLabel}</small>
                          </button>
                        )) : <div className="act-no-results">{tx('No se encontraron coincidencias.')}</div>}
                      </div>
                    </div>
                    <div className="act-selected-recipients">
                      {selectedPeople.length ? selectedPeople.map((person) => (
                        <span key={person.recipientId || person.displayName} className="act-selected-chip">
                          <span><b>{person.displayName}</b><small>{person.areaLabel}</small></span>
                          <button type="button" aria-label={tx('Quitar {v0}', { v0: person.displayName })} onClick={() => setSelectedPeople((prev) => prev.filter((item) => item.recipientId !== person.recipientId))}>×</button>
                        </span>
                      )) : <span className="act-empty-selection">{tx('Aún no has agregado destinatarios.')}</span>}
                    </div>
                    <small className="act-field-help">{tx('Busca y agrega uno o varios colaboradores. La búsqueda consulta el directorio de personal.')}</small>
                  </div>
                ) : null}

                {recipientMode === 'INDIVIDUAL' && audience !== 'STAFF' ? (
                  <div className="act-field full">
                    <label>{audience === 'CUSTOMER' ? tx('Buscar cliente destinatario') : audience === 'SUPPLIER' ? tx('Buscar proveedor destinatario') : tx('Datos de la persona externa')}</label>
                    <div className="act-search-add">
                      <input value={externalTarget} onChange={(e) => setExternalTarget(e.target.value)} placeholder={audience === 'EXTERNAL' ? tx('Nombre completo y correo electrónico') : tx('Buscar por nombre, código, documento o correo')} />
                      {audience !== 'EXTERNAL' ? (
                        <div className={`act-search-results${staffOpen ? ' open' : ''}`}>
                          {staffResults.map((item) => (
                            <button key={item.recipientId} type="button" className="act-search-result" onClick={() => { setSelectedPeople([item]); setExternalTarget(item.displayName); setStaffOpen(false) }}>
                              <b>{item.displayName}</b>
                              <small>{item.roleLabel} · {item.areaLabel}</small>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <small className="act-field-help">{tx('La búsqueda se conecta al directorio del módulo seleccionado.')}</small>
                  </div>
                ) : null}

                {recipientMode === 'GROUP' ? (
                  <div className="act-field full">
                    <div className="act-group-target-head">
                      <div>
                        <b>{tx('Segmentar')} {audience === 'STAFF' ? 'personal' : audience === 'CUSTOMER' ? 'clientes' : audience === 'SUPPLIER' ? 'proveedores' : 'destinatarios externos'}</b>
                        <small>{tx('Selecciona criterios para definir a quiénes se enviará la programación.')}</small>
                      </div>
                      <span className="act-group-count">{groupCount == null ? tx('Sin filtros') : `${groupCount} coincidencias`}</span>
                    </div>
                    <div className="act-formgrid act-group-filters">
                      {(SEGMENT_FIELDS[audience] ?? SEGMENT_FIELDS.EXTERNAL ?? []).map(([key, label, ...opts]) => (
                        <div className="act-field" key={key}>
                          <label>{label}</label>
                          <select value={recipientFilters[key] || 'all'} onChange={(e) => setRecipientFilters((prev) => ({ ...prev, [key]: e.target.value }))}>
                            {opts.map((opt, index) => <option key={opt} value={index === 0 ? 'all' : opt}>{opt}</option>)}
                          </select>
                        </div>
                      ))}
                    </div>
                    <div className="act-group-preview">
                      {Object.values(recipientFilters).some((value) => value && value !== 'all')
                        ? tx('Segmento definido · {v0} registros coincidentes', { v0: groupCount ?? '…' })
                        : tx('No se han aplicado filtros. Se incluirían todos los registros del grupo seleccionado.')}
                    </div>
                  </div>
                ) : null}
              </div>
            </section>

            <section className="act-form-section">
              <div className="act-form-section-title"><span className="act-section-number">03</span><div><strong>{tx('Fecha, horario y repetición')}</strong><small>{tx('Configura cuándo ocurre y si debe volver a programarse.')}</small></div></div>
              <div className="act-formgrid">
                <div className="act-field"><label>{tx('Fecha de inicio *')}</label><input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div>
                <div className="act-field" style={{ opacity: allDay ? 0.45 : 1 }}><label>{tx('Hora de inicio')}</label><input type="time" value={startTime} disabled={allDay} onChange={(e) => setStartTime(e.target.value)} /></div>
                <div className="act-field"><label>{tx('Zona horaria')}</label><select defaultValue="America/Lima"><option value="America/Lima">{tx('Lima (UTC-05:00)')}</option></select></div>
                <div className="act-field"><label>{tx('Repetición')}</label>
                  <select value={repeat} onChange={(e) => setRepeat(e.target.value)}>
                    <option value="NONE">{tx('No repetir')}</option>
                    <option value="DAILY">{tx('Todos los días')}</option>
                    <option value="WEEKLY">{tx('Cada semana')}</option>
                    <option value="BIWEEKLY">{tx('Cada 2 semanas')}</option>
                    <option value="MONTHLY">{tx('Cada mes')}</option>
                    <option value="YEARLY">{tx('Cada año')}</option>
                    <option value="CUSTOM">{tx('Personalizada')}</option>
                  </select>
                </div>
                {repeat !== 'NONE' ? (
                  <div className="act-field"><label>{tx('Repetir hasta')}</label><input type="date" value={repeatUntil} onChange={(e) => setRepeatUntil(e.target.value)} /></div>
                ) : null}
                <div className="act-field full"><label className="act-checkrow"><input type="checkbox" checked={allDay} onChange={(e) => { setAllDay(e.target.checked); if (e.target.checked) setLeads((prev) => prev.filter((item) => item === 0 || item === 1440)) }} /> {tx('Actividad de todo el día')}</label></div>
              </div>
              <div className="act-reminder-options">
                <div className="act-reminder-label">{tx('Programar avisos')}</div>
                <label><input type="checkbox" checked={leads.includes(0)} onChange={(e) => toggleLead(0, e.target.checked)} /> {tx('En el momento de la actividad')}</label>
                <label style={{ opacity: allDay ? 0.45 : 1 }}><input type="checkbox" disabled={allDay} checked={!allDay && leads.includes(10)} onChange={(e) => toggleLead(10, e.target.checked)} /> {'10 minutos antes'}</label>
                <label style={{ opacity: allDay ? 0.45 : 1 }}><input type="checkbox" disabled={allDay} checked={!allDay && leads.includes(30)} onChange={(e) => toggleLead(30, e.target.checked)} /> {'30 minutos antes'}</label>
                <label style={{ opacity: allDay ? 0.45 : 1 }}><input type="checkbox" disabled={allDay} checked={!allDay && leads.includes(60)} onChange={(e) => toggleLead(60, e.target.checked)} /> {'1 hora antes'}</label>
                <label><input type="checkbox" checked={leads.includes(1440)} onChange={(e) => toggleLead(1440, e.target.checked)} /> {tx('1 día antes')}</label>
                <small className="act-field-help">{tx('Los avisos se generarán por los canales seleccionados para cada destinatario.')}</small>
              </div>
            </section>

            <section className="act-form-section">
              <div className="act-form-section-title"><span className="act-section-number">04</span><div><strong>{tx('Canales de notificación')}</strong><small>{tx('Elige dónde recibirá el aviso cada destinatario.')}</small></div></div>
              <div className="act-channel-grid">
                <label className={`act-channel-option${channelSystem ? ' on' : ''}`}>
                  <input type="checkbox" checked={channelSystem} onChange={(e) => setChannelSystem(e.target.checked)} />
                  <span className="act-channel-icon">▣</span>
                  <span><b>{tx('Dentro del sistema')}</b><small>{tx('Notificación interna y centro de actividad.')}</small></span>
                </label>
                <label className={`act-channel-option${channelEmail ? ' on' : ''}`}>
                  <input type="checkbox" checked={channelEmail} onChange={(e) => setChannelEmail(e.target.checked)} />
                  <span className="act-channel-icon">✉</span>
                  <span><b>{tx('Correo electrónico')}</b><small>{tx('Enviar invitación y recordatorios al correo registrado.')}</small></span>
                </label>
                <label className={`act-channel-option${channelWhatsApp ? ' on' : ''}`}>
                  <input type="checkbox" checked={channelWhatsApp} onChange={(e) => setChannelWhatsApp(e.target.checked)} />
                  <span className="act-channel-icon">✆</span>
                  <span><b>{tx('WhatsApp')}</b><small>{tx('Enviar invitación y recordatorios desde el número configurado.')}</small></span>
                </label>
              </div>
              {channelEmail ? (
                <div className="act-field full" style={{ marginTop: 10 }}>
                  <label>{tx('Asunto del correo')}</label>
                  <input value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} placeholder={tx('Recordatorio: actividad programada')} />
                </div>
              ) : null}
              {channelWhatsApp ? (
                <div className="act-whatsapp-sender">
                  <b>{tx('Número emisor de WhatsApp')}</b>
                  <span>
                    {whatsappSender?.phone
                      ? `${whatsappSender.phone}${whatsappSender.label ? ` · ${whatsappSender.label}` : ''}${whatsappSender.status ? ` · ${whatsappSender.status === 'CONNECTED' ? tx('Conectado') : tx('Sin conexión activa')}` : ''}`
                      : tx('No hay un número de WhatsApp configurado para esta empresa.')}
                  </span>
                </div>
              ) : null}
            </section>

            <section className="act-form-section last">
              <div className="act-form-section-title"><span className="act-section-number">05</span><div><strong>{tx('Vinculación y segmentación')}</strong><small>{tx('Selecciona el módulo y define a qué registros se aplicará la programación.')}</small></div></div>
              <div className="act-formgrid">
                <div className="act-field"><label>{tx('Módulo de origen *')}</label>
                  <select value={sourceModule} onChange={(e) => { setSourceModule(e.target.value); setSourceRecord(null); setSourceFilters({}); setModulePreviewCount(null) }}>
                    <option value="">{tx('Sin vinculación')}</option>
                    <option value="clients">{tx('Clientes / servicios')}</option>
                    <option value="contracts">{tx('Contratos')}</option>
                    <option value="suppliers">{tx('Proveedores')}</option>
                    <option value="workorders">{tx('Tareas y órdenes de trabajo')}</option>
                    <option value="nodes">{tx('Nodos')}</option>
                    <option value="billing">{tx('Facturación / cobranza')}</option>
                  </select>
                </div>
                <div className="act-field"><label>{tx('Aplicar a')}</label>
                  <select value={sourceScope} disabled={!sourceModule} onChange={(e) => setSourceScope(e.target.value)}>
                    <option value="SINGLE">{tx('Un registro específico')}</option>
                    <option value="FILTERED">{tx('Grupo según filtros')}</option>
                    <option value="ALL">{tx('Todos los registros del módulo')}</option>
                  </select>
                </div>
                {sourceModule && sourceScope === 'SINGLE' ? (
                  <div className="act-field full">
                    <label>{tx('Buscar registro')}</label>
                    <div className="act-search-add">
                      <input value={moduleQuery} onChange={(e) => setModuleQuery(e.target.value)} placeholder={tx('Buscar por nombre, código, documento o identificador...')} />
                      <div className={`act-search-results${moduleOpen ? ' open' : ''}`}>
                        {moduleResults.map((item) => (
                          <button key={item.id} type="button" className="act-search-result" onClick={() => { setSourceRecord({ id: item.id, label: item.label }); setModuleQuery(item.label); setModuleOpen(false) }}>
                            <b>{item.label}</b>
                            <small>{item.meta}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                    <small className="act-field-help">{sourceRecord ? tx('Seleccionado: {v0}', { v0: sourceRecord.label }) : tx('El buscador consulta los registros del módulo seleccionado.')}</small>
                  </div>
                ) : null}
                {sourceModule && sourceScope === 'FILTERED' ? (
                  <div className="act-field full">
                    <div className="act-group-target-head"><div><b>{tx('Filtros del grupo')}</b><small>{tx('Los criterios cambian según el módulo elegido.')}</small></div><span className="act-group-count">{modulePreviewCount == null ? tx('Vista previa') : `${modulePreviewCount} registros`}</span></div>
                    <div className="act-formgrid act-group-filters">
                      {(MODULE_FIELDS[sourceModule] || []).map(([key, label, ...opts]) => (
                        <div className="act-field" key={key}>
                          <label>{label}</label>
                          <select value={sourceFilters[key] || 'all'} onChange={(e) => setSourceFilters((prev) => ({ ...prev, [key]: e.target.value }))}>
                            {opts.map((opt, index) => <option key={opt} value={index === 0 ? 'all' : opt}>{opt}</option>)}
                          </select>
                        </div>
                      ))}
                    </div>
                    <div className="act-group-preview">
                      {Object.values(sourceFilters).some((value) => value && value !== 'all')
                        ? tx('Segmento del módulo · {v0} registros', { v0: modulePreviewCount ?? '…' })
                        : tx('Selecciona criterios para definir el conjunto de registros.')}
                    </div>
                  </div>
                ) : null}
              </div>
            </section>
          </div>
          <div className="act-modalfoot">
            <div className="act-save-note">{tx('La programación se asignará únicamente a los destinatarios seleccionados.')}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="act-btn" onClick={onClose}>{tx('Cancelar')}</button>
              <button type="submit" className="act-btn primary" disabled={saving}>{saving ? tx('Guardando…') : tx('Guardar programación')}</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
