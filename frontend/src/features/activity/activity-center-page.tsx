import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './activity-center.css'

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
  return caught instanceof ApiError ? caught.message : 'No se pudo completar la operación.'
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

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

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
      if (companyFilter || activeCompanyId) summaryParams.set('companyId', companyFilter || activeCompanyId)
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
  }, [activeCompanyId, categoryFilter, companyFilter, debounced, range.from, range.to, session])

  useEffect(() => {
    void reload()
  }, [reload])

  const filtered = events
  const chosen = filtered.find((item) => item.id === chosenId) ?? null

  const monthTitle =
    view === 'day'
      ? new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).format(selected)
      : new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(current)
  const monthSubtitle =
    view === 'month' ? 'Vista mensual · Agenda unificada' : view === 'week' ? 'Vista semanal · Agenda unificada' : 'Agenda del día · Ordenada por hora'

  function openDay(day: Date) {
    setSelected(day)
    setCurrent(new Date(day.getFullYear(), day.getMonth(), 1))
    setChosenId(null)
    setView('day')
  }

  async function completeEvent(id: string) {
    if (String(id).startsWith('auto-')) {
      setToast('Este evento proviene de otro módulo. Ábralo en su origen para gestionarlo.')
      return
    }
    try {
      const activityId = String(id).includes('::') ? String(id).split('::')[0] : id
      await apiClient.patchJson(`/api/v1/activities/${activityId}/status`, { status: 'DONE' })
      setToast('Actividad marcada como completada.')
      await reload()
    } catch (caught) {
      setError(messageOf(caught))
    }
  }

  return (
    <Workspace title="Centro de actividad">
      <div className="act-page">
        <div className="act-pagehead">
          <div>
            <div className="act-eyebrow">Agenda empresarial · Organización y seguimiento</div>
            <h1>Centro de actividad</h1>
            <div className="act-sub">Centraliza vencimientos, compromisos y recordatorios de todas las áreas de la empresa.</div>
          </div>
          <div className="act-actions">
            <button type="button" className="act-btn" onClick={() => { const now = new Date(); setSelected(now); setCurrent(new Date(now.getFullYear(), now.getMonth(), 1)); setView('day'); setChosenId(null) }}>Hoy</button>
            {canManage ? (
              <button type="button" className="act-btn primary" onClick={() => setModalOpen(true)}>＋ Nuevo recordatorio</button>
            ) : null}
          </div>
        </div>

        <section className="act-stats">
          <Stat accent="#3186b8" label="Actividades de hoy" value={summary.today} note="Compromisos programados" icon="◷" />
          <Stat accent="#d39b35" label="Pendientes" value={summary.pending} note="Requieren seguimiento" icon="◉" />
          <Stat accent="#c96576" label="Vencidos" value={summary.overdue} note="Fuera de plazo" icon="!" />
          <Stat accent="#159a83" label="Completados este mes" value={summary.doneMonth} note="Actividades cerradas" icon="✓" />
        </section>

        <div className="act-toolbar">
          <div className="act-search"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar actividad, cliente, proveedor o responsable..." /></div>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">Todas las categorías</option>
            <option value="service">Vencimientos de servicios</option>
            <option value="contract">Contratos y renovaciones</option>
            <option value="payment">Pagos y obligaciones</option>
            <option value="internal">Actividades internas</option>
            <option value="manual">Recordatorios manuales</option>
          </select>
          <select value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value)}>
            <option value="">Todas las empresas</option>
            {companies.map((company) => (
              <option key={company.companyId} value={company.companyId}>{company.tradeName || company.legalName}</option>
            ))}
          </select>
          <div className="act-views">
            {(['month', 'week', 'day'] as const).map((item) => (
              <button key={item} type="button" className={view === item ? 'active' : ''} onClick={() => setView(item)}>
                {item === 'month' ? 'Mes' : item === 'week' ? 'Semana' : 'Día'}
              </button>
            ))}
          </div>
        </div>

        {error ? <p className="act-error" role="alert">{error}</p> : null}

        <section className="act-calendar">
          <div className="act-calhead">
            <div className="act-month">
              <div className="act-arrows">
                <button type="button" className="act-arrow" onClick={() => {
                  if (view === 'day') {
                    const next = new Date(selected); next.setDate(selected.getDate() - 1); openDay(next)
                  } else {
                    const next = new Date(current.getFullYear(), current.getMonth() - 1, 1)
                    setCurrent(next)
                    setSelected(new Date(next.getFullYear(), next.getMonth(), Math.min(selected.getDate(), new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate())))
                  }
                }}>‹</button>
                <button type="button" className="act-arrow" onClick={() => {
                  if (view === 'day') {
                    const next = new Date(selected); next.setDate(selected.getDate() + 1); openDay(next)
                  } else {
                    const next = new Date(current.getFullYear(), current.getMonth() + 1, 1)
                    setCurrent(next)
                    setSelected(new Date(next.getFullYear(), next.getMonth(), Math.min(selected.getDate(), new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate())))
                  }
                }}>›</button>
              </div>
              <div>
                <h2>{monthTitle}</h2>
                <small>{loading ? 'Cargando…' : monthSubtitle}</small>
              </div>
            </div>
            <button type="button" className="act-btn small" onClick={() => { setSearch(''); setCategoryFilter('all'); setCompanyFilter('') }}>Limpiar filtros</button>
          </div>

          <div className="act-calgrid">
            {view !== 'day' ? (
              <>
                <div className="act-weekdays"><div>Lun</div><div>Mar</div><div>Mié</div><div>Jue</div><div>Vie</div><div>Sáb</div><div>Dom</div></div>
                <div className="act-days">
                  {buildDays(current, selected, view).map((cell) => {
                    const dayEvents = filtered.filter((item) => item.date === cell.key)
                    return (
                      <div
                        key={cell.key}
                        className={`act-day${cell.muted ? ' muted' : ''}${cell.selected ? ' selected' : ''}${cell.today ? ' today' : ''}`}
                        onClick={() => openDay(cell.date)}
                      >
                        <div className="act-date">{cell.date.getDate()}</div>
                        {dayEvents.slice(0, 4).map((item) => (
                          <div key={item.id} className="act-event" style={{ ['--c' as string]: COLORS[item.category] || COLORS.manual }} title={item.title}>
                            {item.time ? `${item.time} · ` : ''}{item.title}
                          </div>
                        ))}
                        {dayEvents.length > 4 ? <div className="act-more">+{dayEvents.length - 4} más</div> : null}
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
                onChoose={setChosenId}
                onComplete={completeEvent}
                canManage={canManage}
              />
            )}
          </div>

          <div className="act-legend">
            <span><i className="act-dot" style={{ background: '#3186b8' }} />Servicios</span>
            <span><i className="act-dot" style={{ background: '#159a83' }} />Contratos</span>
            <span><i className="act-dot" style={{ background: '#d39b35' }} />Pagos</span>
            <span><i className="act-dot" style={{ background: '#8064b7' }} />Internas</span>
            <span><i className="act-dot" style={{ background: '#c96576' }} />Manuales</span>
          </div>
        </section>

        {chosen && view !== 'day' ? (
          <div className="act-day-detail" style={{ marginTop: 14 }}>
            <DetailBody event={chosen} canManage={canManage} onComplete={completeEvent} />
          </div>
        ) : null}
      </div>

      {modalOpen ? (
        <ActivityFormModal
          companies={companies}
          defaultCompanyId={companyFilter || activeCompanyId}
          defaultDate={keyOf(selected)}
          onClose={() => setModalOpen(false)}
          onSaved={async (message) => {
            setModalOpen(false)
            setToast(message)
            setView('day')
            await reload()
          }}
        />
      ) : null}

      {toast ? <div className="act-toast">{toast}</div> : null}
    </Workspace>
  )
}

function Stat({ accent, label, value, note, icon }: { accent: string; label: string; value: number; note: string; icon: string }) {
  return (
    <div className="act-stat" style={{ ['--accent' as string]: accent }}>
      <div className="act-statlabel">{label.toUpperCase()}</div>
      <div className="act-statrow">
        <div className="act-statnum">{pad(value)}</div>
        <div className="act-staticon">{icon}</div>
      </div>
      <div className="act-statnote">{note}</div>
    </div>
  )
}

function DayAgenda({
  selected,
  events,
  chosenId,
  onChoose,
  onComplete,
  canManage,
}: {
  selected: Date
  events: CalendarEvent[]
  chosenId: string | null
  onChoose: (id: string | null) => void
  onComplete: (id: string) => void
  canManage: boolean
}) {
  return (
    <div className="act-day-agenda">
      <div className="act-day-agenda-head">
        <div>
          <div className="act-day-agenda-date">{new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).format(selected)}</div>
          <div className="act-day-agenda-summary">Programaciones del día · Orden cronológico</div>
        </div>
        <div className="act-day-agenda-count">{events.length} {events.length === 1 ? 'actividad' : 'actividades'}</div>
      </div>
      {!events.length ? (
        <div className="act-day-empty"><strong>No hay recordatorios para esta fecha</strong>Este día está libre. Puedes agregar una programación con “Nuevo recordatorio”.</div>
      ) : (
        <div className="act-day-timeline">
          {events.map((event) => (
            <div key={event.id} className="act-day-row">
              <div className="act-day-time">{event.time || 'Todo el día'}</div>
              <div className="act-day-event-wrap" style={{ ['--event-color' as string]: COLORS[event.category] || COLORS.manual }}>
                <div
                  className={`act-day-event-card${chosenId === event.id ? ' selected' : ''}`}
                  onClick={() => onChoose(chosenId === event.id ? null : event.id)}
                >
                  <div>
                    <div className="act-day-event-title">{event.title}</div>
                    <div className="act-day-event-meta">{event.entity} · {event.owner} · {LABELS[event.category] || event.category}</div>
                  </div>
                  <div className="act-day-event-right">
                    <span className={`act-tag ${event.status}`}>{STATUS_LABEL[event.status] || event.status}</span>
                    <span style={{ color: '#91a0a7', fontSize: 16 }}>›</span>
                  </div>
                </div>
                {chosenId === event.id ? (
                  <div className="act-day-detail">
                    <DetailBody event={event} canManage={canManage} onComplete={onComplete} />
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function DetailBody({ event, canManage, onComplete }: { event: CalendarEvent; canManage: boolean; onComplete: (id: string) => void }) {
  return (
    <div>
      <div className="act-kv"><span>Origen</span><span>{event.source}</span></div>
      <div className="act-kv"><span>Empresa</span><span>{event.company}</span></div>
      <div className="act-kv"><span>Responsable</span><span>{event.owner}</span></div>
      <div className="act-kv"><span>Relacionado</span><span>{event.entity}</span></div>
      <div className="act-kv"><span>Categoría</span><span>{LABELS[event.category] || event.category}</span></div>
      <div className="act-kv"><span>Estado</span><span>{STATUS_LABEL[event.status] || event.status}</span></div>
      <div className="act-kv"><span>Destinatarios</span><span>{(event.recipients || [event.entity]).join(', ')}</span></div>
      <div className="act-kv"><span>Notificaciones</span><span>{(event.channels || []).join(', ') || 'Sin canal'}</span></div>
      <div className="act-kv"><span>Avisos previos</span><span>{(event.lead || []).map((x) => (x === 0 ? 'En el momento' : x === 1440 ? '1 día antes' : `${x} min antes`)).join(', ') || 'Sin avisos previos'}</span></div>
      <div className="act-kv"><span>Descripción</span><span>{event.desc || 'Sin descripción adicional'}</span></div>
      <div className="act-detailactions">
        <button type="button" className="act-btn small" onClick={() => window.alert(`Origen: ${event.source} · ${event.entity}`)}>Ver origen</button>
        {canManage && event.status !== 'done' && !event.auto ? (
          <button type="button" className="act-btn primary small" onClick={() => onComplete(event.id)}>Completar</button>
        ) : null}
      </div>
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
  onClose,
  onSaved,
}: {
  companies: Array<{ companyId: string; legalName: string; tradeName: string | null }>
  defaultCompanyId: string
  defaultDate: string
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
    void apiClient
      .getJson(`/api/v1/activities/areas?companyId=${companyId}`)
      .then((body) => {
        if (Array.isArray(body)) setAreas(body.filter((item): item is AreaRow => typeof item === 'object' && item !== null && 'id' in item && 'name' in item))
      })
      .catch(() => setAreas([]))
  }, [companyId])

  useEffect(() => {
    if (audience !== 'STAFF' || recipientMode !== 'INDIVIDUAL') return
    if (staffQuery.trim().length < 2) {
      setStaffResults([])
      setStaffOpen(false)
      return
    }
    const timer = window.setTimeout(() => {
      void apiClient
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
      void apiClient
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
      void apiClient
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
      void apiClient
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
        : []

    setSaving(true)
    try {
      await apiClient.postJson('/api/v1/activities', {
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
        emailSubject: channelEmail ? emailSubject || `Recordatorio: ${title}` : undefined,
        leadMinutes: leads,
        sourceModule: sourceModule || '',
        sourceScope: sourceModule ? sourceScope : 'NONE',
        sourceRecordId: sourceRecord?.id,
        sourceRecordLabel: sourceRecord?.label,
        sourceFilters: sourceModule && sourceScope === 'FILTERED' ? sourceFilters : {},
      })
      await onSaved(`Programación creada${recipients.length ? `: ${recipients.map((item) => item.displayName).join(', ')}` : ' para el grupo segmentado'}.`)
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
      void apiClient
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
      <div className="act-modal" role="dialog" aria-modal="true">
        <div className="act-modalhead">
          <div>
            <div className="act-eyebrow">Programación y notificaciones</div>
            <h2>Crear nueva actividad</h2>
            <p className="act-modal-subtitle">Define qué se hará, quién debe recibirlo y cómo se notificará.</p>
          </div>
          <button type="button" className="act-close" onClick={onClose}>×</button>
        </div>
        <form onSubmit={onSubmit}>
          <div className="act-modalbody">
            {formError ? <p className="act-error" role="alert">{formError}</p> : null}

            <section className="act-form-section">
              <div className="act-form-section-title"><span className="act-section-number">01</span><div><strong>Información de la actividad</strong><small>Datos principales y contexto de la programación.</small></div></div>
              <div className="act-formgrid">
                <div className="act-field full"><label>Asunto / título de la actividad *</label><input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej. Reunión de coordinación de mantenimiento de red" /></div>
                <div className="act-field"><label>Tipo de actividad *</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="MANUAL">Recordatorio manual</option>
                    <option value="INTERNAL">Actividad interna</option>
                    <option value="PAYMENT">Pago u obligación</option>
                    <option value="CONTRACT">Contrato / renovación</option>
                    <option value="SERVICE">Vencimiento de servicio</option>
                  </select>
                </div>
                <div className="act-field"><label>Prioridad</label>
                  <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                    <option value="LOW">Baja</option>
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">Alta</option>
                    <option value="URGENT">Urgente</option>
                  </select>
                </div>
                <div className="act-field"><label>Empresa responsable *</label>
                  <select required value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                    {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.tradeName || company.legalName}</option>)}
                  </select>
                </div>
                <div className="act-field"><label>Área responsable</label>
                  <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
                    <option value="">Sin área</option>
                    {areas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
                  </select>
                </div>
                <div className="act-field full"><label>Descripción e instrucciones</label><textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Detalla el objetivo, actividades que deben realizarse, documentos necesarios o indicaciones..." /></div>
              </div>
            </section>

            <section className="act-form-section">
              <div className="act-form-section-title"><span className="act-section-number">02</span><div><strong>Destinatarios</strong><small>Busca personas concretas o selecciona un grupo completo según el módulo.</small></div></div>
              <div className="act-formgrid">
                <div className="act-field"><label>Tipo de destinatario *</label>
                  <select value={audience} onChange={(e) => { setAudience(e.target.value); setSelectedPeople([]); setExternalTarget(''); setRecipientFilters({}) }}>
                    <option value="STAFF">Personal interno</option>
                    <option value="CUSTOMER">Clientes</option>
                    <option value="SUPPLIER">Proveedores</option>
                    <option value="EXTERNAL">Persona externa</option>
                  </select>
                </div>
                <div className="act-field"><label>Modalidad de asignación</label>
                  <select value={recipientMode} onChange={(e) => setRecipientMode(e.target.value)}>
                    <option value="INDIVIDUAL">Personas específicas</option>
                    <option value="GROUP">Grupo / segmento</option>
                  </select>
                </div>

                {recipientMode === 'INDIVIDUAL' && audience === 'STAFF' ? (
                  <div className="act-field full">
                    <label>Buscar y agregar personal *</label>
                    <div className="act-search-add">
                      <input value={staffQuery} onChange={(e) => setStaffQuery(e.target.value)} autoComplete="off" placeholder="Escribe nombre, apellido, correo, cargo o área..." />
                      <button type="button" className="act-btn small" onClick={() => { const first = staffResults[0]; if (first) { setSelectedPeople((prev) => [...prev, first]); setStaffQuery(''); setStaffOpen(false) } }}>Agregar</button>
                      <div className={`act-search-results${staffOpen ? ' open' : ''}`}>
                        {staffResults.length ? staffResults.map((item) => (
                          <button key={item.recipientId} type="button" className="act-search-result" onClick={() => { setSelectedPeople((prev) => [...prev, item]); setStaffQuery(''); setStaffOpen(false) }}>
                            <b>{item.displayName}</b>
                            <small>{item.roleLabel} · {item.areaLabel}</small>
                          </button>
                        )) : <div className="act-no-results">No se encontraron coincidencias.</div>}
                      </div>
                    </div>
                    <div className="act-selected-recipients">
                      {selectedPeople.length ? selectedPeople.map((person) => (
                        <span key={person.recipientId || person.displayName} className="act-selected-chip">
                          <span><b>{person.displayName}</b><small>{person.areaLabel}</small></span>
                          <button type="button" aria-label={`Quitar ${person.displayName}`} onClick={() => setSelectedPeople((prev) => prev.filter((item) => item.recipientId !== person.recipientId))}>×</button>
                        </span>
                      )) : <span className="act-empty-selection">Aún no has agregado destinatarios.</span>}
                    </div>
                    <small className="act-field-help">Busca y agrega uno o varios colaboradores. La búsqueda consulta el directorio de personal.</small>
                  </div>
                ) : null}

                {recipientMode === 'INDIVIDUAL' && audience !== 'STAFF' ? (
                  <div className="act-field full">
                    <label>{audience === 'CUSTOMER' ? 'Buscar cliente destinatario' : audience === 'SUPPLIER' ? 'Buscar proveedor destinatario' : 'Datos de la persona externa'}</label>
                    <div className="act-search-add">
                      <input value={externalTarget} onChange={(e) => setExternalTarget(e.target.value)} placeholder={audience === 'EXTERNAL' ? 'Nombre completo y correo electrónico' : 'Buscar por nombre, código, documento o correo'} />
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
                    <small className="act-field-help">La búsqueda se conecta al directorio del módulo seleccionado.</small>
                  </div>
                ) : null}

                {recipientMode === 'GROUP' ? (
                  <div className="act-field full">
                    <div className="act-group-target-head">
                      <div>
                        <b>Segmentar {audience === 'STAFF' ? 'personal' : audience === 'CUSTOMER' ? 'clientes' : audience === 'SUPPLIER' ? 'proveedores' : 'destinatarios externos'}</b>
                        <small>Selecciona criterios para definir a quiénes se enviará la programación.</small>
                      </div>
                      <span className="act-group-count">{groupCount == null ? 'Sin filtros' : `${groupCount} coincidencias`}</span>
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
                        ? `Segmento definido · ${groupCount ?? '…'} registros coincidentes`
                        : 'No se han aplicado filtros. Se incluirían todos los registros del grupo seleccionado.'}
                    </div>
                  </div>
                ) : null}
              </div>
            </section>

            <section className="act-form-section">
              <div className="act-form-section-title"><span className="act-section-number">03</span><div><strong>Fecha, horario y repetición</strong><small>Configura cuándo ocurre y si debe volver a programarse.</small></div></div>
              <div className="act-formgrid">
                <div className="act-field"><label>Fecha de inicio *</label><input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div>
                <div className="act-field" style={{ opacity: allDay ? 0.45 : 1 }}><label>Hora de inicio</label><input type="time" value={startTime} disabled={allDay} onChange={(e) => setStartTime(e.target.value)} /></div>
                <div className="act-field"><label>Zona horaria</label><select defaultValue="America/Lima"><option value="America/Lima">Lima (UTC-05:00)</option></select></div>
                <div className="act-field"><label>Repetición</label>
                  <select value={repeat} onChange={(e) => setRepeat(e.target.value)}>
                    <option value="NONE">No repetir</option>
                    <option value="DAILY">Todos los días</option>
                    <option value="WEEKLY">Cada semana</option>
                    <option value="BIWEEKLY">Cada 2 semanas</option>
                    <option value="MONTHLY">Cada mes</option>
                    <option value="YEARLY">Cada año</option>
                    <option value="CUSTOM">Personalizada</option>
                  </select>
                </div>
                {repeat !== 'NONE' ? (
                  <div className="act-field"><label>Repetir hasta</label><input type="date" value={repeatUntil} onChange={(e) => setRepeatUntil(e.target.value)} /></div>
                ) : null}
                <div className="act-field full"><label className="act-checkrow"><input type="checkbox" checked={allDay} onChange={(e) => { setAllDay(e.target.checked); if (e.target.checked) setLeads((prev) => prev.filter((item) => item === 0 || item === 1440)) }} /> Actividad de todo el día</label></div>
              </div>
              <div className="act-reminder-options">
                <div className="act-reminder-label">Programar avisos</div>
                <label><input type="checkbox" checked={leads.includes(0)} onChange={(e) => toggleLead(0, e.target.checked)} /> En el momento de la actividad</label>
                <label style={{ opacity: allDay ? 0.45 : 1 }}><input type="checkbox" disabled={allDay} checked={!allDay && leads.includes(10)} onChange={(e) => toggleLead(10, e.target.checked)} /> 10 minutos antes</label>
                <label style={{ opacity: allDay ? 0.45 : 1 }}><input type="checkbox" disabled={allDay} checked={!allDay && leads.includes(30)} onChange={(e) => toggleLead(30, e.target.checked)} /> 30 minutos antes</label>
                <label style={{ opacity: allDay ? 0.45 : 1 }}><input type="checkbox" disabled={allDay} checked={!allDay && leads.includes(60)} onChange={(e) => toggleLead(60, e.target.checked)} /> 1 hora antes</label>
                <label><input type="checkbox" checked={leads.includes(1440)} onChange={(e) => toggleLead(1440, e.target.checked)} /> 1 día antes</label>
                <small className="act-field-help">Los avisos se generarán por los canales seleccionados para cada destinatario.</small>
              </div>
            </section>

            <section className="act-form-section">
              <div className="act-form-section-title"><span className="act-section-number">04</span><div><strong>Canales de notificación</strong><small>Elige dónde recibirá el aviso cada destinatario.</small></div></div>
              <div className="act-channel-grid">
                <label className={`act-channel-option${channelSystem ? ' on' : ''}`}>
                  <input type="checkbox" checked={channelSystem} onChange={(e) => setChannelSystem(e.target.checked)} />
                  <span className="act-channel-icon">▣</span>
                  <span><b>Dentro del sistema</b><small>Notificación en H-ISP y centro de actividad.</small></span>
                </label>
                <label className={`act-channel-option${channelEmail ? ' on' : ''}`}>
                  <input type="checkbox" checked={channelEmail} onChange={(e) => setChannelEmail(e.target.checked)} />
                  <span className="act-channel-icon">✉</span>
                  <span><b>Correo electrónico</b><small>Enviar invitación y recordatorios al correo registrado.</small></span>
                </label>
              </div>
              {channelEmail ? (
                <div className="act-field full" style={{ marginTop: 10 }}>
                  <label>Asunto del correo</label>
                  <input value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} placeholder="Recordatorio: actividad programada" />
                </div>
              ) : null}
            </section>

            <section className="act-form-section last">
              <div className="act-form-section-title"><span className="act-section-number">05</span><div><strong>Vinculación y segmentación</strong><small>Selecciona el módulo y define a qué registros se aplicará la programación.</small></div></div>
              <div className="act-formgrid">
                <div className="act-field"><label>Módulo de origen *</label>
                  <select value={sourceModule} onChange={(e) => { setSourceModule(e.target.value); setSourceRecord(null); setSourceFilters({}); setModulePreviewCount(null) }}>
                    <option value="">Sin vinculación</option>
                    <option value="clients">Clientes / servicios</option>
                    <option value="contracts">Contratos</option>
                    <option value="suppliers">Proveedores</option>
                    <option value="workorders">Tareas y órdenes de trabajo</option>
                    <option value="nodes">Nodos</option>
                    <option value="billing">Facturación / cobranza</option>
                  </select>
                </div>
                <div className="act-field"><label>Aplicar a</label>
                  <select value={sourceScope} disabled={!sourceModule} onChange={(e) => setSourceScope(e.target.value)}>
                    <option value="SINGLE">Un registro específico</option>
                    <option value="FILTERED">Grupo según filtros</option>
                    <option value="ALL">Todos los registros del módulo</option>
                  </select>
                </div>
                {sourceModule && sourceScope === 'SINGLE' ? (
                  <div className="act-field full">
                    <label>Buscar registro</label>
                    <div className="act-search-add">
                      <input value={moduleQuery} onChange={(e) => setModuleQuery(e.target.value)} placeholder="Buscar por nombre, código, documento o identificador..." />
                      <div className={`act-search-results${moduleOpen ? ' open' : ''}`}>
                        {moduleResults.map((item) => (
                          <button key={item.id} type="button" className="act-search-result" onClick={() => { setSourceRecord({ id: item.id, label: item.label }); setModuleQuery(item.label); setModuleOpen(false) }}>
                            <b>{item.label}</b>
                            <small>{item.meta}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                    <small className="act-field-help">{sourceRecord ? `Seleccionado: ${sourceRecord.label}` : 'El buscador consulta los registros del módulo seleccionado.'}</small>
                  </div>
                ) : null}
                {sourceModule && sourceScope === 'FILTERED' ? (
                  <div className="act-field full">
                    <div className="act-group-target-head"><div><b>Filtros del grupo</b><small>Los criterios cambian según el módulo elegido.</small></div><span className="act-group-count">{modulePreviewCount == null ? 'Vista previa' : `${modulePreviewCount} registros`}</span></div>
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
                        ? `Segmento del módulo · ${modulePreviewCount ?? '…'} registros`
                        : 'Selecciona criterios para definir el conjunto de registros.'}
                    </div>
                  </div>
                ) : null}
              </div>
            </section>
          </div>
          <div className="act-modalfoot">
            <div className="act-save-note">La programación se asignará únicamente a los destinatarios seleccionados.</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="act-btn" onClick={onClose}>Cancelar</button>
              <button type="submit" className="act-btn primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar programación'}</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
