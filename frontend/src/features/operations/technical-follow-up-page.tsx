import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { platformTimeZone } from '../../shared/platform-clock.ts'
import { TechnicalFollowUpMap } from './technical-follow-up-map.tsx'
import { ViewModeToggle } from '../shell/view-mode-toggle.tsx'
import { usePromptDialog } from '../../shared/confirm-dialog.tsx'
import './technical-follow-up.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type MainTab = 'general' | 'specific'
type ProfileTab = 'overview' | 'tasks' | 'current' | 'info'
type OpState = 'task' | 'route' | 'wait' | 'off'
type TaskLayout = 'table' | 'cards'
type TrendPeriod = 'week' | 'month' | 'year'

interface TechnicianCard {
  id: string
  fullName: string
  initials: string
  mapColor?: string
  jobTitle: string
  company: { id: string; name: string }
  hasPhoto: boolean
  photoUrl: string | null
  operationalStatus: OpState
  operationalStatusLabel: string
  taskCount: number
  currentTask: {
    id: string
    code: string
    title: string
    status: string
    statusLabel: string
    progress: number
    customerName: string | null
  } | null
  location: {
    latitude: number
    longitude: number
    accuracyMeters: number | null
    recordedAt: string
    stale: boolean
    relativeLabel: string
    placeLabel: string | null
  } | null
}

interface OverviewResponse {
  kpis: { technicians: number; inField: number; inExecution: number; requireAttention: number; inFieldPercent: number }
  items: TechnicianCard[]
  companies: Array<{ id: string; name: string }>
  empty: boolean
  updatedAt: string
}

interface TaskBrief {
  id: string
  code: string
  title: string
  taskType: string | null
  taskTypeLabel: string | null
  status: string
  statusLabel: string
  priority: string
  priorityLabel: string
  progress: number
  scheduledAt: string | null
  dueAt: string | null
  createdAt: string
  updatedAt: string
  customerName: string | null
  companyName: string | null
}

interface TechnicianDetail {
  technician: {
    id: string
    fullName: string
    initials: string
    mapColor?: string
    jobTitle: string
    company: { id: string; name: string }
    area: string | null
    employmentStatus: string
    hasPhoto: boolean
    photoUrl: string | null
    operationalStatus: OpState
    operationalStatusLabel: string
    location: TechnicianCard['location']
    currentTask: TechnicianCard['currentTask']
    personal: {
      documentType: string
      documentNumber: string
      phone: string | null
      email: string | null
      address: string | null
      locationLabel: string
      hireDate: string | null
      workSchedule: string | null
    } | null
    device: { app: string; lastConnection: string | null; sessionStatus: string }
  }
  period: { key: string; label: string; from: string; to: string }
  metrics: {
    assigned: number
    completed: number
    open: number
    overdue: number
    punctuality: number
    effectiveness: number
    avgProgress: number
    quality: number
    compliance: number
  }
  charts: {
    radar: { punctuality: number; effectiveness: number; productivity: number; quality: number; compliance: number }
    distribution: { completed: number; open: number; overdue: number; total: number }
    weeklyProductivity: Array<{ label: string; assigned: number; completed: number }>
    trends: Record<TrendPeriod, Array<{ label: string; value: number }>>
    control: Array<{ key: string; label: string; value: number; description: string }>
  }
  tasks: TaskBrief[]
  permissions: { canApprove: boolean; canViewPersonal: boolean; canExport: boolean }
}

interface TaskFollowUp {
  task: TaskBrief & {
    description: string | null
    expectedResult: string | null
    approvalStatus: string
    approvalStatusLabel: string
    approvedAt: string | null
    approvalComment: string | null
    company: { id: string; name: string }
    customer: { id: string; name: string; code: string; place: string | null } | null
  }
  technician: { id: string; fullName: string; jobTitle: string; initials: string } | null
  execution: {
    events: Array<{ id: string; title: string; status: string; at: string | null; description: string; place: string | null }>
    observations: string | null
  }
  evidences: {
    total: number
    stagesCovered: number
    lastUploadAt: string | null
    stages: Array<{
      id: string
      name: string
      icon: string
      count: number
      recordedAt: string | null
      comment: string | null
      photos: Array<{
        id: string
        index: number
        label: string
        capturedAt: string
        mimeType: string
        fileName: string
        sizeBytes: number
        downloadUrl: string
        previewUrl: string
      }>
    }>
    comments: Array<{ id: string; body: string; stage: string | null; createdAt: string; employeeId: string | null }>
  }
  liveLocation: {
    latitude: number
    longitude: number
    accuracyMeters: number | null
    recordedAt: string
    stale: boolean
    placeLabel: string | null
  } | null
  showLiveMap: boolean
  permissions: { canApprove: boolean; canReturn: boolean; approvalAvailable: boolean }
}

function statusClass(state: OpState) {
  if (state === 'task')
  return 's-task'
  if (state === 'route')
  return 's-route'
  if (state === 'wait')
  return 's-wait'
  return 's-off'
}

function taskStatusClass(status: string) {
  if (status === 'COMPLETED' || status === 'DONE')
  return 's-task'
  if (status === 'OVERDUE')
  return 's-off'
  if (status === 'IN_PROGRESS')
  return 's-route'
  return 's-wait'
}

function formatDate(value: string | null | undefined) {
  if (!value)
  return '—'
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: platformTimeZone(),
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

function formatDateTime(value: string | null | undefined) {
  if (!value)
  return '—'
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: platformTimeZone(),
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

const TECH_MARKER_PALETTE = ['#2877c7', '#168f96', '#8b63c7', '#d99a32', '#15966e', '#c95d67', '#22a6a1', '#ba7c4a', '#6378c8', '#bd659b']
const TECH_AVATAR_TONES = ['#2877c7', '#6b65a7'] as const

function technicianMapColor(color: string | undefined, id: string): string {
  if (color && /^#[0-9a-fA-F]{6}$/.test(color))
  return color
  let hash = 0
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return TECH_MARKER_PALETTE[hash % TECH_MARKER_PALETTE.length] ?? "#2877c7"
}

function technicianTone(id: string): string {
  let hash = 0
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return TECH_AVATAR_TONES[hash % TECH_AVATAR_TONES.length] ?? "#2877c7"
}

function TechAvatar({
  initials,
  tone,
  size,
}: {
  initials: string
  color: string
  tone: string
  size?: 'lg' | 'xl'
}) {
  return (
    <div
      className={`tech-avatar${size ? ` tech-avatar-${size}` : ''}`}
      style={{ background: tone, color: '#fff' }}
    >
      <span>{initials}</span>
    </div>
  )
}

function stageTitle(name: string) {
  return tx('Archivos de {v0}', { v0: name.toLowerCase() })
}

export function TechnicalFollowUpPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const companies = session?.companies ?? []
  const { ask: askPrompt, dialog: promptDialog } = usePromptDialog()

  const [mainTab, setMainTab] = useState<MainTab>('general')
  const [profileTab, setProfileTab] = useState<ProfileTab>('overview')
  const [overview, setOverview] = useState<OverviewResponse | null>(null)
  const [detail, setDetail] = useState<TechnicianDetail | null>(null)
  const [followUp, setFollowUp] = useState<TaskFollowUp | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [followTaskId, setFollowTaskId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [followLoading, setFollowLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [state, setState] = useState('all')
  const [directoryQ, setDirectoryQ] = useState('')
  const [directoryCompany, setDirectoryCompany] = useState('all')
  const [directoryCollapsed, setDirectoryCollapsed] = useState(false)
  const [historyCollapsed, setHistoryCollapsed] = useState(false)
  const [taskLayout, setTaskLayout] = useState<TaskLayout>('table')
  const [taskSearch, setTaskSearch] = useState('')
  const [taskStatus, setTaskStatus] = useState('all')
  const [trendPeriod, setTrendPeriod] = useState<TrendPeriod>('week')
  const [expandedStage, setExpandedStage] = useState<string | null>(null)
  const mainTabs = useSlidingIndicator(mainTab)
  const profileTabs = useSlidingIndicator(`${mainTab}:${profileTab}:${selectedId ?? ''}`)
  const [lightbox, setLightbox] = useState<{ title: string; meta: string; url: string | null; icon: string } | null>(null)
  const [mapExpanded, setMapExpanded] = useState(false)
  const [approving, setApproving] = useState(false)
  const toastTimer = useRef<number | null>(null)
  const requestId = useRef(0)
  const followRequestId = useRef(0)
  const selectedIdRef = useRef<string | null>(null)
  const followTaskIdRef = useRef<string | null>(null)
  useEffect(() => {
    selectedIdRef.current = selectedId
    followTaskIdRef.current = followTaskId
  }, [followTaskId, selectedId])

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2200)
  }, [])

  const loadOverview = useCallback(async (silent = false) => {
    const id = silent ? requestId.current : ++requestId.current
    if (!silent) {
      setLoading(true)
      setError(null)
    }
    try {
      const params = new URLSearchParams()
      if (companyId) params.set('companyId', companyId)
      const body = await apiClient.getJson(`/api/v1/technical-follow-up?${params}`)
      if (id !== requestId.current) return
      setOverview(body as OverviewResponse)
      const items = (body as OverviewResponse).items
      setSelectedId((current) => current ?? items[0]?.id ?? null)
      if (silent) setError(null)
    } catch (caught) {
      if (id !== requestId.current) return
      if (!silent) setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el seguimiento técnico.'))
    } finally {
      if (!silent && id === requestId.current) setLoading(false)
    }
  }, [companyId])

  useEffect(() => {
    void
  loadOverview()
  }, [loadOverview])

  const loadDetail = useCallback(
    async (employeeId: string, silent = false) => {
      if (!silent) setDetailLoading(true)
      try {
        const body = await apiClient.getJson(`/api/v1/technical-follow-up/technicians/${employeeId}`)
        if (silent && selectedIdRef.current !== employeeId) return
        const data = body as TechnicianDetail
        setDetail(data)
        const firstTask = data.tasks[0]?.id ?? null
        setFollowTaskId((current) => (current && data.tasks.some((task) => task.id === current) ? current : firstTask))
      } catch (caught) {
        if (!silent) showToast(caught instanceof ApiError ? caught.message : tx('No se pudo cargar la ficha del técnico.'))
      } finally {
        if (!silent) setDetailLoading(false)
      }
    },
    [showToast],
  )

  const loadFollowUp = useCallback(
    async (taskId: string, employeeId: string | null, silent = false) => {
      const id = silent ? followRequestId.current : ++followRequestId.current
      if (!silent) setFollowLoading(true)
      try {
        const body = await apiClient.getJson(`/api/v1/technical-follow-up/tasks/${taskId}${employeeId ? `?employeeId=${employeeId}` : ''}`)
        if (id !== followRequestId.current) return
        if (silent && followTaskIdRef.current !== taskId) return
        setFollowUp(body as TaskFollowUp)
        if (!silent) setExpandedStage(null)
      } catch (caught) {
        if (id !== followRequestId.current) return
        if (!silent) showToast(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el detalle de la tarea.'))
      } finally {
        if (!silent && id === followRequestId.current) setFollowLoading(false)
      }
    },
    [showToast],
  )

  useEffect(() => {
    if (mainTab !== 'specific' || !selectedId) return
    void
  loadDetail(selectedId)
  }, [loadDetail, mainTab, selectedId])

  useEffect(() => {
    if (profileTab !== 'current' || !followTaskId) {
      setFollowUp(null)
      return
    }
    void
  loadFollowUp(followTaskId, selectedId)
  }, [followTaskId, loadFollowUp, profileTab, selectedId])

  useEffect(() => {
    const refresh = () => {
      if (document.hidden) return
      void
  loadOverview(true)
      if (mainTab === 'specific' && selectedId) void
  loadDetail(selectedId, true)
      if (profileTab === 'current' && followTaskId) void
  loadFollowUp(followTaskId, selectedId, true)
    }
    const timer = window.setInterval(refresh, 8000)
    const onVisible = () => {
      if (!document.hidden) refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [followTaskId, loadDetail, loadFollowUp, loadOverview, mainTab, profileTab, selectedId])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setLightbox(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const filteredCards = useMemo(() => {
    const items = overview?.items ?? []
    const query = q.trim().toLowerCase()
    return items.filter((item) => {
      const matchQ =
        !query ||
        item.fullName.toLowerCase().includes(query) ||
        item.jobTitle.toLowerCase().includes(query) ||
        item.currentTask?.title.toLowerCase().includes(query) ||
        item.currentTask?.code.toLowerCase().includes(query)
      const matchState = state === 'all' || item.operationalStatus === state
      return matchQ && matchState
    })
  }, [overview?.items, q, state])
  const mapItems = filteredCards.filter((item) => item.location && !item.location.stale)
  const mapTechnicians = useMemo(
    () =>
      filteredCards
        .filter((item) => item.location)
        .map((item) => ({
          id: item.id,
          fullName: item.fullName,
          initials: item.initials,
          mapColor: technicianMapColor(item.mapColor, item.id),
          tone: technicianTone(item.id),
          location: item.location
            ? { latitude: item.location.latitude, longitude: item.location.longitude, stale: item.location.stale }
            : null,
        })),
    [filteredCards],
  )

  const directoryItems = useMemo(() => {
    const source = overview?.items ?? []
    return source.filter((item) => {
      const matchQ =
        !directoryQ.trim() ||
        item.fullName.toLowerCase().includes(directoryQ.toLowerCase()) ||
        item.jobTitle.toLowerCase().includes(directoryQ.toLowerCase())
      const matchCompany = directoryCompany === 'all' || item.company.id === directoryCompany || item.company.name === directoryCompany
      return matchQ && matchCompany
    })
  }, [directoryCompany, directoryQ, overview?.items])

  const openPerson = (id: string) => {
    setSelectedId(id)
    setFollowTaskId(null)
    setProfileTab('overview')
    setMainTab('specific')
  }

  const filteredTasks = useMemo(() => {
    const tasks = detail?.tasks ?? []
    return tasks.filter((task) => {
      const hay = `${task.code} ${task.title} ${task.customerName ?? ''} ${task.companyName ?? ''}`.toLowerCase()
      const matchQ = !taskSearch.trim() || hay.includes(taskSearch.toLowerCase())
      const matchStatus =
        taskStatus === 'all' ||
        (taskStatus === 'active' && task.status === 'IN_PROGRESS') ||
        (taskStatus === 'done' && (task.status === 'COMPLETED' || task.status === 'DONE')) ||
        (taskStatus === 'late' && task.status === 'OVERDUE') ||
        (taskStatus === 'pending' && (task.status === 'PENDING' || task.status === 'ASSIGNED'))
      return matchQ && matchStatus
    })
  }, [detail?.tasks, taskSearch, taskStatus])

  const approveOrReturn = async (action: 'approve' | 'return') => {
    if (!followUp) return
    let comment: string | undefined
    if (action === 'return') {
      const reason = await askPrompt({ title: tx('Devolver tarea'), body: tx('Indica el motivo de devolución.'), label: tx('Motivo de devolución'), required: true, confirmLabel: tx('Devolver') })
      if (!reason) return
      comment = reason
    } else {
      const note = await askPrompt({ title: tx('Aprobar tarea'), body: tx('Puedes agregar una observación de aprobación.'), label: tx('Observación (opcional)'), confirmLabel: tx('Aprobar') })
      if (note === null) return
      comment = note || undefined
    }
    setApproving(true)
    try {
      await apiClient.postJson(`/api/v1/tasks/${followUp.task.id}/${action === 'approve' ? 'approve' : 'return'}`, { comment })
      showToast(action === 'approve' ? tx('Tarea aprobada.') : tx('Tarea devuelta para corrección.'))
      const body = await apiClient.getJson(
        `/api/v1/technical-follow-up/tasks/${followUp.task.id}${selectedId ? `?employeeId=${selectedId}` : ''}`,
      )
      setFollowUp(body as TaskFollowUp)
      if (selectedId) void
  loadDetail(selectedId)
    } catch (caught) {
      showToast(caught instanceof ApiError ? caught.message : tx('No se pudo registrar la decisión.'))
    } finally {
      setApproving(false)
    }
  }

  const downloadEvidence = async (url: string, fileName: string) => {
    try {
      const blob = await apiClient.getBlob(url)
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = fileName
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
      showToast('Descarga iniciada.')
    } catch (caught) {
      showToast(caught instanceof ApiError ? caught.message : tx('No se pudo descargar la evidencia.'))
    }
  }

  const openLightbox = async (photo: { previewUrl: string; label: string; capturedAt: string }, stageName: string, icon: string) => {
    try {
      const blob = await apiClient.getBlob(photo.previewUrl)
      const objectUrl = URL.createObjectURL(blob)
      setLightbox({
        title: `${stageName} · ${photo.label}`,
        meta: tx('{v0} · Fecha y hora registradas automáticamente.', { v0: formatDateTime(photo.capturedAt) }),
        url: objectUrl,
        icon,
      })
    } catch {
      setLightbox({
        title: `${stageName} · ${photo.label}`,
        meta: tx('{v0} · El archivo no está disponible para previsualizar.', { v0: formatDateTime(photo.capturedAt) }),
        url: null,
        icon,
      })
    }
  }

  const closeLightbox = () => {
    if (lightbox?.url) URL.revokeObjectURL(lightbox.url)
    setLightbox(null)
  }

  const tech = detail?.technician
  const metrics = detail?.metrics
  const charts = detail?.charts
  const trendPoints = charts?.trends[trendPeriod] ?? []
  const trendMax = Math.max(4, ...trendPoints.map((point) => point.value), 1)
  return (
    <Workspace title={tx('Seguimiento técnico')}>
      <div className="tfu">
        <div className="shell">
          <main className="content">
            <div className="heading">
              <div>
                <div className="eyebrow">{tx('CONTROL Y SUPERVISIÓN DE CAMPO')}</div>
                <h1>{tx('Seguimiento técnico')}</h1>
                <p>{tx('Consulta de la operación del equipo y revisión individual de actividad, rendimiento y trazabilidad.')}</p>
              </div>
            </div>

            <div className="tabs" ref={mainTabs.ref}>
              <button type="button" className={`tab ${mainTab === 'general' ? 'active' : ''}`} onClick={() => setMainTab('general')}>
                {tx('Vista general')} <span>{overview?.kpis.technicians ?? 0} {tx('técnicos')}</span>
              </button>
              <button type="button" className={`tab ${mainTab === 'specific' ? 'active' : ''}`} onClick={() => setMainTab('specific')}>
                {tx('Seguimiento por técnico')} <span>{tx('Detalle individual')}</span>
              </button>
              <span
                className={`tab-indicator${mainTabs.box.ready ? ' is-ready' : ''}`}
                style={{ width: mainTabs.box.w, transform: tx('translateX({v0}px)', { v0: mainTabs.box.x }) }}
                aria-hidden="true"
              />
            </div>

            {error ? <div className="empty">{error}</div> : null}

            {mainTab === 'general' ? (
              <section>
                <div className="filters">
                  <input placeholder={tx('⌕ Buscar técnico por nombre...')} value={q} onChange={(event) => setQ(event.target.value)} />
                  <select value={companyId} onChange={(event) => setCompanyId(event.target.value)}>
                    <option value="">{tx('Todas las empresas')}</option>
                    {(overview?.companies.length ? overview.companies : companies.map((company) => ({ id: company.companyId, name: company.tradeName || company.legalName }))).map(
                      (company) => (
                        <option key={company.id} value={company.id}>
                          {company.name}
                        </option>
                      ),
                    )}
                  </select>
                  <select value={state} onChange={(event) => setState(event.target.value)}>
                    <option value="all">{tx('Todos los estados')}</option>
                    <option value="task">{tx('En tarea')}</option>
                    <option value="route">{tx('En desplazamiento')}</option>
                    <option value="wait">{tx('Disponible / en espera')}</option>
                    <option value="off">{tx('Sin señal')}</option>
                  </select>
                  <span className="grow" />
                  <span className="sync">
                    <i /> {loading ? tx('Actualizando…') : tx('Seguimiento operativo')}
                  </span>
                </div>

                <div className="kpis premium-kpis">
                  <div className="kpi">
                    <div className="kpi-icon">♙</div>
                    <div className="kpi-copy">
                      <small>{tx('PERSONAL TÉCNICO')}</small>
                      <strong>{overview?.kpis.technicians ?? 0}</strong>
                      <em>{'registrados en el sistema'}</em>
                    </div>
                    <div className="kpi-accent">01</div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-icon">⌖</div>
                    <div className="kpi-copy">
                      <small>{tx('EN CAMPO')}</small>
                      <strong>{overview?.kpis.inField ?? 0}</strong>
                      <em>{tx('con ubicación reportada')}</em>
                    </div>
                    <div className="kpi-accent">{overview?.kpis.inFieldPercent ?? 0}%</div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-icon">▣</div>
                    <div className="kpi-copy">
                      <small>{tx('EN EJECUCIÓN')}</small>
                      <strong>{overview?.kpis.inExecution ?? 0}</strong>
                      <em>{'tareas activas ahora'}</em>
                    </div>
                    <div className="kpi-accent">{String(overview?.kpis.inExecution ?? 0).padStart(2, '0')}</div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-icon">◷</div>
                    <div className="kpi-copy">
                      <small>{tx('REQUIEREN ATENCIÓN')}</small>
                      <strong>{overview?.kpis.requireAttention ?? 0}</strong>
                      <em>{'alertas por supervisar'}</em>
                    </div>
                    <div className="kpi-accent alert">!</div>
                  </div>
                </div>

                <div className="general-layout map-directory-layout">
                  <div className={`panel map-panel${mapExpanded ? ' expanded' : ''}`}>
                    <div className="panel-head">
                      <div>
                        <h2>{tx('Mapa central de técnicos')}</h2>
                        <p>{tx('Ubicación reportada desde la aplicación móvil · Selecciona un marcador o técnico.')}</p>
                      </div>
                      <button type="button" className="btn" onClick={() => setMapExpanded((value) => !value)}>
                        {mapExpanded ? tx('Reducir mapa') : tx('Ampliar mapa ↗')}
                      </button>
                    </div>
                    <div className="panel-body">
                      <TechnicalFollowUpMap items={mapTechnicians} selectedId={selectedId} onSelect={setSelectedId} />
                    </div>
                  </div>

                  <div className="panel map-tech-list">
                    <div className="panel-head">
                      <div>
                        <h2>{tx('Técnicos en seguimiento')}</h2>
                        <p>{tx('Selecciona uno para abrir su ficha individual.')}</p>
                      </div>
                      <span className="list-count">{mapItems.length} {tx('EN CAMPO')}</span>
                    </div>
                    <div className="map-tech-items">
                      {filteredCards.length === 0 ? (
                        <div className="empty">{loading ? tx('Cargando personal técnico…') : tx('No se encontraron técnicos con esos filtros.')}</div>
                      ) : (
                        filteredCards.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className={`map-tech-item ${selectedId === item.id ? 'active' : ''}`}
                            onClick={() => openPerson(item.id)}
                          >
                            <TechAvatar
                              initials={item.initials}
                              color={technicianMapColor(item.mapColor, item.id)}
                              tone={technicianTone(item.id)}
                            />
                            <div className="map-tech-meta">
                              <b>{item.fullName}</b>
                              <small>{item.currentTask?.title ?? tx('Sin tarea activa')}</small>
                            </div>
                            <span className="map-tech-state">{item.operationalStatusLabel}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <div className="panel">
                  <div className="panel-head">
                    <div>
                      <h2>{tx('Técnicos y tarea actual')}</h2>
                      <p>{tx('Vista rápida del estado y actividad asignada a cada integrante.')}</p>
                    </div>
                    <span style={{ fontSize: 8, color: '#82929d' }}>
                      {tx('Mostrando')} <b>{filteredCards.length}</b> {tx('técnicos')}
                    </span>
                  </div>
                  <div className="panel-body">
                    <div className="tech-cards">
                      {filteredCards.map((item) => (
                        <article
                          key={item.id}
                          className={`tech-card ${selectedId === item.id ? 'selected' : ''}`}
                          onClick={() => openPerson(item.id)}
                        >
                          <div className="tech-card-top">
                            <TechAvatar initials={item.initials} color={technicianMapColor(item.mapColor, item.id)} tone={technicianTone(item.id)} />
                            <div className="tech-name">
                              <b>{item.fullName}</b>
                              <small>
                                {item.jobTitle} · {item.company.name}
                              </small>
                            </div>
                            <span className={`status ${statusClass(item.operationalStatus)}`}>{item.operationalStatusLabel}</span>
                          </div>
                          <div className="task-current">
                            <label>{tx('TAREA ACTUAL')}</label>
                            <b>{item.currentTask?.title ?? tx('Sin tarea activa · disponible')}</b>
                            <small>
                              {item.currentTask?.code ?? '—'}
                              {item.currentTask?.customerName ? ` · ${item.currentTask.customerName}` : ''}
                            </small>
                          </div>
                          <div className="card-bottom">
                            <div className="mini-progress">
                              <i style={{ width: `${item.currentTask?.progress ?? 0}%` }} />
                            </div>
                            <small>{item.currentTask?.progress ?? 0}%</small>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 9, fontSize: 8, color: '#8999a3' }}>
                            <span>⌖ {item.location?.placeLabel ?? (item.location ? tx('Ubicación reportada') : tx('Sin ubicación'))}</span>
                            <span>GPS {item.location?.relativeLabel ?? tx('sin señal')}</span>
                          </div>
                          <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
                            <span style={{ fontSize: 8, color: '#087486', fontWeight: 850 }}>{tx('VER SEGUIMIENTO INDIVIDUAL →')}</span>
                          </div>
                        </article>
                      ))}
                    </div>
                    {!loading && filteredCards.length === 0 ? <div className="empty">{tx('No se encontraron técnicos con esos filtros.')}</div> : null}
                  </div>
                </div>
                <div className="footnote">{tx('La ubicación se obtiene únicamente cuando el técnico autoriza y la app reporta coordenadas válidas.')}</div>
              </section>
            ) : (
              <section>
                <div className="specific-toolbar">
                  <div>
                    <div className="eyebrow">{tx('FICHA INDIVIDUAL DE RENDIMIENTO')}</div>
                    <h2>{tx('Seguimiento por técnico')}</h2>
                    <p>{tx('Consulta su carga de trabajo, resultados, puntualidad, productividad y trazabilidad.')}</p>
                  </div>
                  <div className="filters">
                    <input placeholder={tx('⌕ Buscar técnico...')} value={directoryQ} onChange={(event) => setDirectoryQ(event.target.value)} />
                    <select value={directoryCompany} onChange={(event) => setDirectoryCompany(event.target.value)}>
                      <option value="all">{tx('Todas las empresas')}</option>
                      {(overview?.companies ?? []).map((company) => (
                        <option key={company.id} value={company.id}>
                          {company.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className={`specific-layout ${directoryCollapsed ? 'directory-collapsed' : ''}`}>
                  <div className={`panel directory ${directoryCollapsed ? 'collapsed' : ''}`} id="directoryPanel">
                    <div className="panel-head">
                      <div className="directory-head-copy">
                        <h2>{tx('Personal técnico')}</h2>
                        <p>{tx('Selecciona un trabajador.')}</p>
                      </div>
                      <button type="button" className="directory-toggle" onClick={() => setDirectoryCollapsed((value) => !value)}>
                        {directoryCollapsed ? '›' : tx('‹ Contraer')}
                      </button>
                    </div>
                    <div className="directory-tools">
                      <input placeholder={tx('Buscar por nombre...')} value={directoryQ} onChange={(event) => setDirectoryQ(event.target.value)} />
                    </div>
                    <div className="directory-list">
                      {directoryItems.map((item) => (
                        <div
                          key={item.id}
                          className={`directory-item ${selectedId === item.id ? 'active' : ''}`}
                          onClick={() => {
                            setSelectedId(item.id)
                            setFollowTaskId(null)
                            setProfileTab('overview')
                          }}
                        >
                          <TechAvatar initials={item.initials} color={technicianMapColor(item.mapColor, item.id)} tone={technicianTone(item.id)} />
                          <div>
                            <b>{item.fullName}</b>
                            <small>{item.jobTitle}</small>
                          </div>
                          <span className="count">{item.taskCount}</span>
                        </div>
                      ))}
                      {directoryItems.length === 0 ? <div className="empty">{tx('Sin resultados')}</div> : null}
                    </div>
                  </div>

                  <div className="profile-column">
                    <div className="profile-nav" ref={profileTabs.ref}>
                      <button type="button" className={`profile-tab ${profileTab === 'overview' ? 'active' : ''}`} onClick={() => setProfileTab('overview')}>
                        {tx('Resumen')}
                      </button>
                      <button type="button" className={`profile-tab ${profileTab === 'tasks' ? 'active' : ''}`} onClick={() => setProfileTab('tasks')}>
                        {tx('Tareas')} <span>{detail?.tasks.length ?? 0}</span>
                      </button>
                      <button type="button" className={`profile-tab ${profileTab === 'current' ? 'active' : ''}`} onClick={() => setProfileTab('current')}>
                        {tx('Seguimiento')} <span className="live-dot" />
                      </button>
                      <button type="button" className={`profile-tab ${profileTab === 'info' ? 'active' : ''}`} onClick={() => setProfileTab('info')}>
                        {tx('Información')}
                      </button>
                      <span
                        className={`tab-indicator${profileTabs.box.ready ? ' is-ready' : ''}`}
                        style={{ width: profileTabs.box.w, transform: tx('translateX({v0}px)', { v0: profileTabs.box.x }) }}
                        aria-hidden="true"
                      />
                    </div>

                    <div className="panel">
                      {detailLoading && !tech ? <div className="empty">{tx('Cargando ficha del técnico…')}</div> : null}
                      {!detailLoading && !tech ? <div className="empty">{tx('Selecciona un técnico para ver su ficha.')}</div> : null}
                      {tech ? (
                        <>
                          <div className="profile-head">
                            <TechAvatar size="lg" initials={tech.initials} color={technicianMapColor(tech.mapColor, tech.id)} tone={technicianTone(tech.id)} />
                            <div>
                              <h2>{tech.fullName}</h2>
                              <p>
                                {tech.jobTitle} · {tech.company.name} {tx('· Última ubicación:')}{' '}
                                {tech.location?.placeLabel ?? (tech.location ? tx('Reportada') : tx('Sin ubicación'))}
                              </p>
                            </div>
                            <span className={`status ${statusClass(tech.operationalStatus)}`}>{tech.operationalStatusLabel}</span>
                          </div>

                          <div className="profile-content">
                            {profileTab === 'overview' && metrics && charts ? (
                              <div className="profile-section active">
                                <div className="overview-metrics">
                                  <div className="overview-metric">
                                    <small>{tx('TAREAS ASIGNADAS')}</small>
                                    <b>{metrics.assigned}</b>
                                    <em>{tx('En el periodo seleccionado')}</em>
                                  </div>
                                  <div className="overview-metric">
                                    <small>{'COMPLETADAS'}</small>
                                    <b>{metrics.completed}</b>
                                    <em>{tx('Actividades finalizadas')}</em>
                                  </div>
                                  <div className="overview-metric">
                                    <small>{'PUNTUALIDAD'}</small>
                                    <b>{metrics.punctuality}%</b>
                                    <em>{tx('Entregas dentro del plazo')}</em>
                                  </div>
                                  <div className="overview-metric">
                                    <small>{'EFECTIVIDAD'}</small>
                                    <b>{metrics.effectiveness}%</b>
                                    <em>{tx('Índice operativo estimado')}</em>
                                  </div>
                                </div>

                                <div className="overview-hero">
                                  <div className="overview-highlight">
                                    <small>{tx('FICHA OPERATIVA ·')} {tech.company.name.toUpperCase()}</small>
                                    <h3>{tech.fullName}</h3>
                                    <p>
                                      {tech.jobTitle}{tx('. Consulta la carga operativa, cumplimiento de plazos, calidad de ejecución y evolución de resultados en el periodo')} {detail?.period.label.toLowerCase()}.
                                    </p>
                                    <div className="highlight-foot">
                                      <div>
                                        <b>{metrics.open}</b>
                                        <span>{tx('ACTIVIDADES ABIERTAS')}</span>
                                      </div>
                                      <div>
                                        <b>{metrics.overdue}</b>
                                        <span>{tx('REQUIEREN ATENCIÓN')}</span>
                                      </div>
                                      <div>
                                        <b>{metrics.avgProgress}%</b>
                                        <span>{tx('AVANCE PROMEDIO')}</span>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="overview-side">
                                    <div className="mini-kpi">
                                      <small>{tx('AVANCE PROMEDIO')}</small>
                                      <b>{metrics.avgProgress}%</b>
                                      <span>{tx('De tareas visibles')}</span>
                                    </div>
                                    <div className="mini-kpi">
                                      <small>{tx('CARGA ACTIVA')}</small>
                                      <b>{metrics.open}</b>
                                      <span>{tx('Por completar o validar')}</span>
                                    </div>
                                    <div className="mini-kpi">
                                      <small>{tx('TAREAS VENCIDAS')}</small>
                                      <b>{metrics.overdue}</b>
                                      <span>{tx('Necesitan seguimiento')}</span>
                                    </div>
                                    <div className="mini-kpi">
                                      <small>{tx('SEÑAL GPS')}</small>
                                      <b>{tech.location?.relativeLabel ?? tx('Sin señal')}</b>
                                      <span>{tx('Último reporte móvil')}</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="overview-charts">
                                  <div className="chart-card">
                                    <h3>{tx('Perfil de desempeño')}</h3>
                                    <p>{tx('Evaluación en cinco dimensiones. Cada eje se calcula sobre una escala de 0 a 100.')}</p>
                                    <RadarChart values={charts.radar} />
                                    <div className="radar-details">
                                      <div>
                                        <small>{'PUNTUALIDAD'}</small>
                                        <b>{charts.radar.punctuality}/100</b>
                                      </div>
                                      <div>
                                        <small>{'EFECTIVIDAD'}</small>
                                        <b>{charts.radar.effectiveness}/100</b>
                                      </div>
                                      <div>
                                        <small>{'PRODUCTIVIDAD'}</small>
                                        <b>{charts.radar.productivity}/100</b>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="chart-card">
                                    <h3>{tx('Distribución de tareas')}</h3>
                                    <p>{tx('Composición de la carga asignada y situación de cada actividad.')}</p>
                                    <DonutChart distribution={charts.distribution} />
                                  </div>

                                  <div className="chart-card">
                                    <h3>{tx('Productividad semanal')}</h3>
                                    <p>{tx('Volumen diario de actividades asignadas y completadas.')}</p>
                                    <div className="axis-caption">{tx('EJE Y · CANTIDAD DE TAREAS')}</div>
                                    <WeekChart rows={charts.weeklyProductivity} />
                                    <div className="chart-legend">
                                      <span>
                                        <i style={{ background: '#168b9b' }} />
                                        {tx('Completadas')}
                                      </span>
                                      <span>
                                        <i style={{ background: '#b9dcd8' }} />
                                        {tx('Asignadas')}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="chart-card">
                                    <h3>{tx('Indicadores de control')}</h3>
                                    <p>{tx('Seguimiento de objetivos con lectura individual y nivel de cumplimiento.')}</p>
                                    <div className="control-grid">
                                      {charts.control.map((item) => (
                                        <div key={item.key} className="control-item">
                                          <div className="control-top">
                                            <span>{item.label}</span>
                                            <b>{item.value}%</b>
                                          </div>
                                          <div className="control-track">
                                            <i style={{ width: `${item.value}%` }} />
                                          </div>
                                          <small>{item.description}</small>
                                        </div>
                                      ))}
                                    </div>
                                  </div>

                                  <div className="chart-card wide">
                                    <div className="section-title">
                                      <div>
                                        <h3>{tx('Evolución del rendimiento')}</h3>
                                        <p style={{ margin: '4px 0 0' }}>
                                          {tx('Cantidad de tareas completadas por periodo. Compara el comportamiento semanal, mensual o anual.')}
                                        </p>
                                      </div>
                                      <div className="trend-controls">
                                        <label htmlFor="performancePeriod">{tx('Periodo')}</label>
                                        <select
                                          id="performancePeriod"
                                          value={trendPeriod}
                                          onChange={(event) => setTrendPeriod(event.target.value as TrendPeriod)}
                                        >
                                          <option value="week">{tx('Semanal')}</option>
                                          <option value="month">{tx('Mensual')}</option>
                                          <option value="year">{tx('Anual')}</option>
                                        </select>
                                      </div>
                                    </div>
                                    <TrendChart points={trendPoints} max={trendMax} period={trendPeriod} />
                                  </div>
                                </div>
                              </div>
                            ) : null}

                            {profileTab === 'tasks' ? (
                              <div className="profile-section active">
                                <div className="task-summary-v5">
                                  <div className="metric">
                                    <small>{tx('TOTAL DE TAREAS')}</small>
                                    <b>{detail?.tasks.length ?? 0}</b>
                                    <em>{tx('Registros del técnico')}</em>
                                  </div>
                                  <div className="metric">
                                    <small>{tx('EN EJECUCIÓN')}</small>
                                    <b>{detail?.tasks.filter((task) => task.status === 'IN_PROGRESS').length ?? 0}</b>
                                    <em>{tx('Actividades abiertas')}</em>
                                  </div>
                                  <div className="metric">
                                    <small>{'PENDIENTES'}</small>
                                    <b>{detail?.tasks.filter((task) => task.status === 'PENDING' || task.status === 'ASSIGNED').length ?? 0}</b>
                                    <em>{tx('Por iniciar')}</em>
                                  </div>
                                  <div className="metric">
                                    <small>{'VENCIDAS'}</small>
                                    <b>{detail?.tasks.filter((task) => task.status === 'OVERDUE').length ?? 0}</b>
                                    <em>{tx('Fuera de plazo')}</em>
                                  </div>
                                </div>
                                <div className="task-toolbar-v4">
                                  <div>
                                    <b style={{ fontSize: 11 }}>{tx('Historial de tareas')}</b>
                                    <div style={{ fontSize: 8, color: '#8999a3', marginTop: 4 }}>
                                      {detail?.tasks.length ?? 0} {tx('actividades registradas para este técnico.')}
                                    </div>
                                  </div>
                                  <input
                                    className="search"
                                    placeholder={tx('⌕ Buscar código, actividad o cliente...')}
                                    value={taskSearch}
                                    onChange={(event) => setTaskSearch(event.target.value)}
                                  />
                                  <select value={taskStatus} onChange={(event) => setTaskStatus(event.target.value)}>
                                    <option value="all">{tx('Todos los estados')}</option>
                                    <option value="active">{tx('En ejecución')}</option>
                                    <option value="done">{tx('Completadas')}</option>
                                    <option value="late">{tx('Vencidas')}</option>
                                    <option value="pending">{tx('Pendientes')}</option>
                                  </select>
                                  <button type="button" className="btn" onClick={() => { setTaskSearch(''); setTaskStatus('all') }}>
                                    {tx('Limpiar')}
                                  </button>
                                  <ViewModeToggle listActive={taskLayout === 'table'} onList={() => setTaskLayout('table')} onBlocks={() => setTaskLayout('cards')} />
                                </div>
                                {taskLayout === 'table' ? (
                                  <div className="tasks-table-wrap">
                                    <table className="tasks-table">
                                      <thead>
                                        <tr>
                                          <th>{tx('CÓDIGO / ACTIVIDAD')}</th>
                                          <th>{tx('CLIENTE / EMPRESA')}</th>
                                          <th>{'ESTADO'}</th>
                                          <th>{'AVANCE'}</th>
                                          <th>{tx('FECHA LÍMITE')}</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {filteredTasks.map((task) => (
                                          <tr
                                            key={task.id}
                                            onClick={() => {
                                              setFollowTaskId(task.id)
                                              setProfileTab('current')
                                            }}
                                            style={{ cursor: 'pointer' }}
                                          >
                                            <td>
                                              <b>{task.code}</b>
                                              <small>{task.title}</small>
                                            </td>
                                            <td>
                                              {task.customerName ?? '—'}
                                              <small>{task.companyName ?? tech.company.name}</small>
                                            </td>
                                            <td>
                                              <span className={`status ${taskStatusClass(task.status)}`}>{task.statusLabel}</span>
                                            </td>
                                            <td>{task.progress}%</td>
                                            <td>{formatDate(task.dueAt)}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                ) : (
                                  <div className="task-cards-v4">
                                    {filteredTasks.map((task) => (
                                      <article
                                        key={task.id}
                                        className="task-card-v4"
                                        onClick={() => {
                                          setFollowTaskId(task.id)
                                          setProfileTab('current')
                                        }}
                                      >
                                        <div className="task-card-top">
                                          <small className="task-code">{task.code}</small>
                                          <span className={`status ${taskStatusClass(task.status)}`}>{task.statusLabel}</span>
                                        </div>
                                        <h4>{task.title}</h4>
                                        <p>
                                          {task.customerName ?? '—'} · {task.companyName ?? tech.company.name}
                                        </p>
                                        <div className="task-card-progress">
                                          <div className="mini-progress">
                                            <i style={{ width: `${task.progress}%` }} />
                                          </div>
                                          <b>{task.progress}%</b>
                                        </div>
                                        <div className="task-card-meta">
                                          <span>{tx('◷ Límite:')} {formatDate(task.dueAt)}</span>
                                          <span>{tx('Ver detalle ↗')}</span>
                                        </div>
                                      </article>
                                    ))}
                                  </div>
                                )}
                                {filteredTasks.length === 0 ? <div className="empty">{tx('No hay tareas que coincidan con los filtros.')}</div> : null}
                              </div>
                            ) : null}

                            {profileTab === 'current' ? (
                              <FollowTab
                                techName={tech.fullName}
                                techInitials={tech.initials}
                                companyName={tech.company.name}
                                tasks={detail?.tasks ?? []}
                                followTaskId={followTaskId}
                                onSelectTask={setFollowTaskId}
                                historyCollapsed={historyCollapsed}
                                onToggleHistory={() => setHistoryCollapsed((value) => !value)}
                                followUp={followUp}
                                loading={followLoading}
                                expandedStage={expandedStage}
                                onToggleStage={(stageId) => setExpandedStage((current) => (current === stageId ? null : stageId))}
                                onOpenPhoto={openLightbox}
                                onDownload={downloadEvidence}
                                onApprove={() => void
  approveOrReturn('approve')}
                                onReturn={() => void
  approveOrReturn('return')}
                                approving={approving}
                              />
                            ) : null}

                            {profileTab === 'info' ? (
                              <div className="profile-section active">
                                <div className="info-hero">
                                  <div className="info-avatar">
                                    {tech.initials}
                                  </div>
                                  <div className="info-hero-main">
                                    <span className="eyebrow">{tx('EXPEDIENTE DEL PERSONAL')}</span>
                                    <h2>{tech.fullName}</h2>
                                    <p>
                                      {tech.jobTitle} · {tech.company.name}
                                    </p>
                                    <div className="info-tags">
                                      <span>● {tech.operationalStatusLabel}</span>
                                      <span>{tx('Personal técnico')}</span>
                                      <span>{tech.personal?.locationLabel || tech.area || tx('Cobertura operativa')}</span>
                                    </div>
                                  </div>
                                  <div className="info-hero-actions">
                                    <button type="button" className="btn" onClick={() => showToast('Abre la ficha editable desde Personal.')}>
                                      {tx('Editar ficha')}
                                    </button>
                                    <button type="button" className="btn primary" onClick={() => setProfileTab('current')}>
                                      {tx('Ver trazabilidad')}
                                    </button>
                                  </div>
                                </div>
                                <div className="info-quick-grid">
                                  <div className="info-quick">
                                    <small>{tx('CONTACTO PRINCIPAL')}</small>
                                    <b>{tech.personal?.phone ?? '—'}</b>
                                    <span>{tx('Teléfono registrado')}</span>
                                  </div>
                                  <div className="info-quick">
                                    <small>{tx('CORREO CORPORATIVO')}</small>
                                    <b>{tech.personal?.email ?? '—'}</b>
                                    <span>{tx('Cuenta de contacto')}</span>
                                  </div>
                                  <div className="info-quick">
                                    <small>{'INGRESO'}</small>
                                    <b>{formatDate(tech.personal?.hireDate)}</b>
                                    <span>{tx('Fecha de incorporación')}</span>
                                  </div>
                                  <div className="info-quick">
                                    <small>{tx('ESTADO LABORAL')}</small>
                                    <b>{tech.employmentStatus}</b>
                                    <span>{tx('Registro de personal')}</span>
                                  </div>
                                </div>
                                <div className="info-section-heading">
                                  <div>
                                    <span className="eyebrow">{tx('PERFIL Y CONFIGURACIÓN')}</span>
                                    <h3>{tx('Información completa del técnico')}</h3>
                                  </div>
                                </div>
                                <div className="info-grid info-grid-premium">
                                  <InfoCard title={tx('Datos personales')} icon="♙" subtitle="Identificación y medios de contacto">
                                    <InfoField label={tx('Nombre completo')} value={tech.fullName} />
                                    <InfoField
                                      label={tx('Documento')}
                                      value={tech.personal ? `${tech.personal.documentType} ${tech.personal.documentNumber}` : tx('Sin permiso')}
                                    />
                                    <InfoField label={tx('Teléfono')} value={tech.personal?.phone ?? '—'} />
                                    <InfoField label={tx('Correo')} value={tech.personal?.email ?? '—'} />
                                    <InfoField label={tx('Dirección')} value={tech.personal?.address ?? '—'} />
                                  </InfoCard>
                                  <InfoCard title={tx('Datos laborales')} icon="▣" subtitle="Vínculo y posición en la organización">
                                    <InfoField label={tx('Empresa')} value={tech.company.name} />
                                    <InfoField label={tx('Cargo')} value={tech.jobTitle} />
                                    <InfoField label={tx('Área')} value={tech.area ?? '—'} />
                                    <InfoField label={tx('Estado laboral')} value={<span className="inline-active">{tech.employmentStatus}</span>} />
                                    <InfoField label={tx('Fecha de ingreso')} value={formatDate(tech.personal?.hireDate)} />
                                    <InfoField label={tx('Horario')} value={tech.personal?.workSchedule ?? '—'} />
                                  </InfoCard>
                                  <InfoCard title={tx('Asignación y cobertura')} icon="⌖" subtitle="Zona operativa y disponibilidad">
                                    <InfoField label={tx('Zona asignada')} value={tech.location?.placeLabel ?? tech.personal?.locationLabel ?? '—'} />
                                    <InfoField label={tx('Especialidad')} value={tech.jobTitle} />
                                    <InfoField label={tx('Disponibilidad')} value={tech.operationalStatusLabel} />
                                    <InfoField
                                      label={tx('Última ubicación')}
                                      value={tech.location ? `${tech.location.relativeLabel}` : tx('Sin reporte GPS')}
                                    />
                                  </InfoCard>
                                  <InfoCard title={tx('Dispositivo y trazabilidad')} icon="▤" subtitle="Acceso a la aplicación y registro de actividad">
                                    <InfoField label={tx('Aplicación móvil')} value={tech.device.app} />
                                    <InfoField label={tx('Última conexión')} value={formatDateTime(tech.device.lastConnection)} />
                                    <InfoField label={tx('Sesión')} value={<span className="inline-active">{tech.device.sessionStatus}</span>} />
                                    <InfoField label={tx('Historial')} value="Asignaciones, cambios y evidencias auditables" />
                                  </InfoCard>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>
              </section>
            )}
          </main>
        </div>

        <div className={`evidence-lightbox ${lightbox ? 'open' : ''}`} onClick={(event) => event.target === event.currentTarget && closeLightbox()}>
          {lightbox ? (
            <div className="evidence-lightbox-panel">
              <div className="evidence-lightbox-head">
                <b>{lightbox.title}</b>
                <button type="button" onClick={closeLightbox}>
                  {tx('Cerrar ✕')}
                </button>
              </div>
              <div className="evidence-lightbox-image">
                {lightbox.url ? <img src={lightbox.url} alt={lightbox.title} style={{ maxWidth: '100%', maxHeight: '55vh', objectFit: 'contain' }} /> : <span>{lightbox.icon}</span>}
              </div>
              <div className="evidence-lightbox-meta">{lightbox.meta}</div>
            </div>
          ) : null}
        </div>

        <div
          id="toast"
          style={{
            position: 'fixed',
            bottom: 20,
            left: '50%',
            transform: toast ? tx('translate(-50%,0)') : tx('translate(-50%,15px)'),
            opacity: toast ? 1 : 0,
            transition: '.2s',
            background: '#102b46',
            color: '#fff',
            padding: '10px 15px',
            borderRadius: 8,
            fontSize: 10,
            zIndex: 20,
            pointerEvents: 'none',
          }}
        >
          {toast}
        </div>
      </div>
      {promptDialog}
    </Workspace>
  )
}

function useSlidingIndicator(activeKey: string) {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ x: 0, w: 0, ready: false })

  useLayoutEffect(() => {
    const root = ref.current
    if (!root) {
      setBox((current) => (current.ready ? { x: 0, w: 0, ready: false } : current))
      return
    }
    const update = () => {
      const active = root.querySelector<HTMLElement>(':scope > .tab.active, :scope > .profile-tab.active')
      if (!active) return
      const inset = Math.min(10, Math.max(6, active.offsetWidth * 0.08))
      const next = {
        x: active.offsetLeft + inset,
        w: Math.max(18, active.offsetWidth - inset * 2),
        ready: true,
      }
      setBox((current) => (current.x === next.x && current.w === next.w && current.ready ? current : next))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(root)
    root.querySelectorAll('.tab, .profile-tab').forEach((node) => observer.observe(node))
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [activeKey])

  return { ref, box }
}

function InfoCard({ title, icon, subtitle, children }: { title: string; icon: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="info-card">
      <div className="info-card-head">
        <span className="info-icon">{icon}</span>
        <div>
          <h3>{title}</h3>
          <small>{subtitle}</small>
        </div>
      </div>
      {children}
    </div>
  )
}

function InfoField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="info-field">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  )
}

function RadarChart({ values }: { values: { punctuality: number; effectiveness: number; productivity: number; quality: number; compliance: number } }) {
  const axes = [
    values.punctuality,
    values.effectiveness,
    values.productivity,
    values.quality,
    values.compliance,
  ]
  const points = axes
    .map((value, index) => {
      const angle = (-Math.PI / 2) + (index * 2 * Math.PI) / 5
      const radius = (Math.max(0, Math.min(100, value)) / 100) * 88
      return `${Math.cos(angle) * (index === 1 || index === 4 ? 0.84 : index === 2 || index === 3 ? 0.71 : 1) * (index === 0 ? radius : (value / 100) * 88 * (index === 1 || index === 4 ? 0.95 : 1))},${Math.sin(angle) * radius}`
    })
    .join(' ')
  const poly = axes
    .map((value, index) => {
      const angle = (-Math.PI / 2) + (index * 2 * Math.PI) / 5
      const r = (value / 100) * 88
      const x = Math.cos(angle) * r * (index === 1 || index === 4 ? 0.95 : index === 2 || index === 3 ? 0.85 : 1)
      const y = Math.sin(angle) * r * (index === 2 || index === 3 ? 0.9 : 1)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  return (
    <div className="radar-wrap">
      <svg viewBox="0 0 340 250">
        <g transform="translate(170 120)">
          <polygon points="0,-88 84,-27 52,71 -52,71 -84,-27" fill="none" stroke="#dce7ea" />
          <polygon points="0,-66 63,-20 39,53 -39,53 -63,-20" fill="none" stroke="#e6edef" />
          <polygon points="0,-44 42,-13 26,35 -26,35 -42,-13" fill="none" stroke="#eaf0f2" />
          <path d="M0 -88V88 M-84 -27L84 27 M84 -27L-84 27 M-52 71L52 -71" stroke="#edf1f3" fill="none" />
          <polygon points={poly || points} fill="#168b9b" fillOpacity=".23" stroke="#168b9b" strokeWidth="2.5" strokeLinejoin="round" />
        </g>
        <text x="170" y="14" textAnchor="middle" className="radar-label">
          {tx('Puntualidad')}
        </text>
        <text x="300" y="91" textAnchor="middle" className="radar-label">
          {tx('Efectividad')}
        </text>
        <text x="252" y="232" textAnchor="middle" className="radar-label">
          {tx('Productividad')}
        </text>
        <text x="87" y="232" textAnchor="middle" className="radar-label">
          {tx('Calidad')}
        </text>
        <text x="38" y="91" textAnchor="middle" className="radar-label">
          {tx('Cumplimiento')}
        </text>
      </svg>
    </div>
  )
}

function DonutChart({ distribution }: { distribution: { completed: number; open: number; overdue: number; total: number } }) {
  const total = Math.max(1, distribution.total)
  const c1 = (distribution.completed / total) * 100
  const c2 = c1 + (distribution.open / total) * 100
  const c3 = c2 + (distribution.overdue / total) * 100
  return (
    <div className="distribution-layout">
      <div
        className="donut"
        style={{
          background: tx('conic-gradient(#168b9b 0 {v0}%,#d9a34c {v1}% {v2}%,#c46c70 {v3}% {v4}%,#e7eef0 {v5}% 100%)', { v0: c1, v1: c1, v2: c2, v3: c2, v4: c3, v5: c3 }),
        }}
      >
        <div className="donut-center">
          <b>{distribution.total}</b>
          <small>{'TAREAS'}</small>
        </div>
      </div>
      <div className="donut-legend">
        <div>
          <span>
            <i style={{ background: '#168b9b' }} />
            {tx('Completadas')}
          </span>
          <b>{distribution.completed}</b>
        </div>
        <div>
          <span>
            <i style={{ background: '#d9a34c' }} />
            {tx('En ejecución / abiertas')}
          </span>
          <b>{distribution.open}</b>
        </div>
        <div>
          <span>
            <i style={{ background: '#c46c70' }} />
            {tx('Vencidas')}
          </span>
          <b>{distribution.overdue}</b>
        </div>
      </div>
    </div>
  )
}

function WeekChart({ rows }: { rows: Array<{ label: string; assigned: number; completed: number }> }) {
  const max = Math.max(2, ...rows.map((row) => Math.max(row.assigned, row.completed)))
  return (
    <div className="week-chart">
      <div className="week-y">
        {[max, Math.round(max * 0.75), Math.round(max * 0.5), Math.round(max * 0.25), 0].map((value) => (
          <span key={value}>{value}</span>
        ))}
      </div>
      <div className="week-grid">
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="week-bars-v5">
        {rows.map((row) => (
          <div className="day" key={row.label}>
            <div className="pair">
              <i style={{ height: `${(row.completed / max) * 100}%` }} title={tx('Completadas: {v0}', { v0: row.completed })} />
              <i className="alt" style={{ height: `${(row.assigned / max) * 100}%` }} title={tx('Asignadas: {v0}', { v0: row.assigned })} />
            </div>
            <small>{row.label}</small>
          </div>
        ))}
      </div>
    </div>
  )
}

function TrendChart({ points, max, period }: { points: Array<{ label: string; value: number }>; max: number; period: TrendPeriod }) {
  const W = 760
  const H = 190
  const L = 42
  const R = 12
  const T = 12
  const B = 28
  const plotH = H - T - B
  const plotW = W - L - R
  const step = plotW / Math.max(1, points.length - 1)
  const coords = points.map((point, index) => [L + index * step, T + plotH - (point.value / max) * plotH] as const)
  const line = coords.map((point) => point.join(',')).join(' ')
  const area = `${L},${T + plotH} ${line} ${L + plotW},${T + plotH}`
  const caption = period === 'week' ? tx('Tareas completadas por día') : period === 'month' ? tx('Tareas completadas por semana') : tx('Tareas completadas por mes')
  return (
    <>
      <div className="trend-chart-v5">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <defs>
            <linearGradient id="trendFillV5" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#168b9b" stopOpacity=".24" />
              <stop offset="1" stopColor="#168b9b" stopOpacity=".01" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((index) => {
            const y = T + (index * plotH) / 4
            return (
              <g key={index}>
                <line className="gridline" x1={L} y1={y} x2={W - R} y2={y} />
                <text className="y-label" x={L - 12} y={y + 3} textAnchor="end">
                  {Math.round(max - (index * max) / 4)}
                </text>
              </g>
            )
          })}
          <polygon points={area} fill="url(#trendFillV5)" />
          <polyline points={line} fill="none" stroke="#168b9b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          {coords.map((point, index) => (
            <circle key={points[index]?.label} cx={point[0]} cy={point[1]} r="4" fill="#fff" stroke="#168b9b" strokeWidth="2.5">
              <title>
                {points[index]?.label}: {points[index]?.value} tareas
              </title>
            </circle>
          ))}
          {points.map((point, index) => (
            <text key={point.label} className="x-label" x={coords[index]?.[0]} y={H - 5} textAnchor="middle">
              {point.label}
            </text>
          ))}
        </svg>
      </div>
      <div className="trend-legend">
        <span>
          <i style={{ background: '#168b9b' }} />
          {caption}
        </span>
        <span style={{ marginLeft: 'auto' }}>
          {tx('Total del periodo:')} <b>{points.reduce((sum, point) => sum + point.value, 0)} tareas</b>
        </span>
      </div>
    </>
  )
}

function FollowTab(props: {
  techName: string
  techInitials: string
  companyName: string
  tasks: TaskBrief[]
  followTaskId: string | null
  onSelectTask: (id: string) => void
  historyCollapsed: boolean
  onToggleHistory: () => void
  followUp: TaskFollowUp | null
  loading: boolean
  expandedStage: string | null
  onToggleStage: (id: string) => void
  onOpenPhoto: (photo: TaskFollowUp['evidences']['stages'][0]['photos'][0], stageName: string, icon: string) => void
  onDownload: (url: string, fileName: string) => void
  onApprove: () => void
  onReturn: () => void
  approving: boolean
}) {
  const {
    techName,
    techInitials,
    companyName,
    tasks,
    followTaskId,
    onSelectTask,
    historyCollapsed,
    onToggleHistory,
    followUp,
    loading,
    expandedStage,
    onToggleStage,
    onOpenPhoto,
    onDownload,
    onApprove,
    onReturn,
    approving,
  } = props

  const ordered = [...tasks].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  const stages = followUp?.evidences.stages ?? []
  const expanded = stages.find((stage) => stage.id === expandedStage) ?? null
  return (
    <div className="profile-section active">
      <div className="follow-intro">
        <div>
          <span className="eyebrow">{tx('TRAZABILIDAD OPERATIVA')}</span>
          <h3>{tx('Seguimiento de tareas')}</h3>
          <p>
            {tx('Historial completo de actividades reportadas por el técnico. Selecciona una tarea para consultar formularios, avances, evidencias, ubicación y validación administrativa.')}
          </p>
        </div>
        <div className="follow-total">
          <b>{ordered.length}</b>
          <span>{'REGISTROS'}</span>
        </div>
      </div>

      <div className={`follow-layout ${historyCollapsed ? 'history-collapsed' : ''}`}>
        <aside className={`follow-list-card ${historyCollapsed ? 'collapsed' : ''}`}>
          <div className="follow-list-head">
            <div className="follow-list-head-main">
              <h3>{tx('Historial del técnico')}</h3>
              <small>{tx('Ordenado de la más reciente a la más antigua')}</small>
            </div>
            <span>{ordered.length} tareas</span>
            <button type="button" className="collapse-btn" onClick={onToggleHistory}>
              {historyCollapsed ? tx('› Historial') : tx('⌃ Contraer')}
            </button>
          </div>
          <div className="follow-task-list">
            {ordered.map((task) => (
              <button
                key={task.id}
                type="button"
                className={`follow-task-item ${followTaskId === task.id ? 'active' : ''}`}
                onClick={() => onSelectTask(task.id)}
              >
                <div className="follow-task-line">
                  <b>{task.code}</b>
                  <span className={`status ${taskStatusClass(task.status)}`}>{task.statusLabel}</span>
                </div>
                <strong>{task.title}</strong>
                <small>
                  {task.customerName ?? '—'} · {task.companyName ?? companyName}
                </small>
                <div className="follow-task-foot">
                  <div className="mini-progress">
                    <i style={{ width: `${task.progress}%` }} />
                  </div>
                  <b>{task.progress}%</b>
                  <time>{formatDate(task.createdAt)}</time>
                </div>
              </button>
            ))}
            {ordered.length === 0 ? <div className="empty">{tx('Sin tareas registradas.')}</div> : null}
          </div>
        </aside>

        <div className="follow-detail">
          {loading && !followUp ? <div className="empty">{tx('Cargando detalle de la tarea…')}</div> : null}
          {!loading && !followUp ? <div className="empty">{tx('Selecciona una tarea del historial.')}</div> : null}
          {followUp ? (
            <>
              <div className="follow-task-hero">
                <div>
                  <small>{tx('DETALLE DE ACTIVIDAD ·')} {followUp.task.code}</small>
                  <h2>{followUp.task.title}</h2>
                  <p>
                    {followUp.task.customer?.name ?? '—'} · {followUp.task.company.name} {tx('· Responsable:')} {techName}
                  </p>
                </div>
                <span className={`status ${taskStatusClass(followUp.task.status)}`}>{followUp.task.approvalStatusLabel || followUp.task.statusLabel}</span>
              </div>

              <div className="follow-detail-grid">
                <section className="follow-info-card">
                  <div className="follow-card-title">
                    <span>01</span>
                    <div>
                      <h3>{tx('Datos de la tarea')}</h3>
                      <small>{tx('Información asociada al registro original')}</small>
                    </div>
                  </div>
                  <div className="follow-data-grid">
                    <div>
                      <small>{tx('CÓDIGO')}</small>
                      <b>{followUp.task.code}</b>
                    </div>
                    <div>
                      <small>{tx('TIPO DE ACTIVIDAD')}</small>
                      <b>{followUp.task.taskTypeLabel ?? '—'}</b>
                    </div>
                    <div>
                      <small>{tx('CLIENTE / PUNTO DE ATENCIÓN')}</small>
                      <b>{followUp.task.customer?.name ?? '—'}</b>
                    </div>
                    <div>
                      <small>{tx('EMPRESA RESPONSABLE')}</small>
                      <b>{followUp.task.company.name}</b>
                    </div>
                    <div>
                      <small>{tx('FECHA DE INICIO')}</small>
                      <b>{formatDateTime(followUp.task.scheduledAt)}</b>
                    </div>
                    <div>
                      <small>{tx('FECHA LÍMITE')}</small>
                      <b>{formatDate(followUp.task.dueAt)}</b>
                    </div>
                    <div>
                      <small>{'PRIORIDAD'}</small>
                      <b>{followUp.task.priorityLabel}</b>
                    </div>
                    <div>
                      <small>{tx('AVANCE REPORTADO')}</small>
                      <b>{followUp.task.progress}%</b>
                    </div>
                  </div>
                  <div className="follow-description">
                    <small>{tx('DESCRIPCIÓN E INSTRUCCIONES')}</small>
                    <p>{followUp.task.description || tx('Sin descripción registrada.')}</p>
                    <small>{tx('RESULTADO ESPERADO')}</small>
                    <p>{followUp.task.expectedResult || tx('Sin resultado esperado registrado.')}</p>
                  </div>
                </section>

                <section className="follow-info-card">
                  <div className="follow-card-title">
                    <span>02</span>
                    <div>
                      <h3>{tx('Registro de ejecución')}</h3>
                      <small>{tx('Datos reportados desde SIGO')}</small>
                    </div>
                  </div>
                  <div className="execution-timeline">
                    {followUp.execution.events.map((event) => (
                      <div key={event.id} className={`execution-event ${event.status === 'done' ? 'done' : 'pending'}`}>
                        <i>{event.status === 'done' ? '✓' : '·'}</i>
                        <div>
                          <b>{event.title}</b>
                          <small>{event.at ? formatDateTime(event.at) : tx('Pendiente de completar')}</small>
                          <p>{event.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="follow-observation">
                    <small>{tx('OBSERVACIONES DEL TÉCNICO')}</small>
                    <p>{followUp.execution.observations || tx('Sin observaciones registradas.')}</p>
                  </div>
                </section>

                <section className="follow-info-card evidence-feature">
                  <div className="follow-card-title">
                    <span>03</span>
                    <div>
                      <h3>{tx('Evidencias de ejecución')}</h3>
                      <small>{tx('Registro fotográfico y comentarios enviados desde la aplicación móvil')}</small>
                    </div>
                    <span className="status s-task" style={{ marginLeft: 'auto' }}>
                      {followUp.evidences.total} archivos
                    </span>
                  </div>

                  <div className="evidence-summary">
                    <div className="evidence-count">
                      <small>{tx('TOTAL ADJUNTOS')}</small>
                      <b>{followUp.evidences.total}</b>
                      <span>{tx('Fotografías registradas')}</span>
                    </div>
                    <div className="evidence-count">
                      <small>{tx('ETAPAS CUBIERTAS')}</small>
                      <b>
                        {followUp.evidences.stagesCovered}/4
                      </b>
                      <span>{tx('Llegada, inicio, proceso y cierre')}</span>
                    </div>
                    <div className="evidence-count">
                      <small>{tx('ÚLTIMA CARGA')}</small>
                      <b>{followUp.evidences.lastUploadAt ? formatDateTime(followUp.evidences.lastUploadAt).split(' ').slice(-1)[0] : '—'}</b>
                      <span>{followUp.evidences.lastUploadAt ? formatDate(followUp.evidences.lastUploadAt) : tx('Sin cargas')}</span>
                    </div>
                    <div className="evidence-count">
                      <small>{'COMENTARIOS'}</small>
                      <b>{followUp.evidences.comments.length}</b>
                      <span>{tx('Notas del técnico')}</span>
                    </div>
                  </div>

                  <div className="evidence-stage-grid">
                    {stages.map((stage) => (
                      <article key={stage.id} className={`evidence-stage ${expandedStage === stage.id ? 'is-expanded' : ''}`}>
                        <div className="evidence-stage-cover">{stage.icon}</div>
                        <div className="evidence-stage-body">
                          <b>
                            {stage.name} · {stage.count} {stage.count === 1 ? tx('fotografía') : tx('fotografías')}
                          </b>
                          <small>{tx('Registro:')} {stage.recordedAt ? formatDateTime(stage.recordedAt) : tx('Pendiente')}</small>
                          <p>{stage.comment || (stage.count ? tx('Evidencias cargadas desde la aplicación móvil.') : tx('Sin evidencias en esta etapa.'))}</p>
                          <button
                            type="button"
                            className="btn evidence-toggle"
                            aria-expanded={expandedStage === stage.id}
                            onClick={() => onToggleStage(stage.id)}
                          >
                            {expandedStage === stage.id ? tx('Ocultar evidencias') : stage.count ? tx('Ver {v0}', { v0: stage.count === 1 ? 'fotografía' : `las ${stage.count} fotografías` }) : tx('Ver evidencias')}{' '}
                            <span>{expandedStage === stage.id ? '−' : '＋'}</span>
                          </button>
                        </div>
                      </article>
                    ))}

                    {expanded ? (
                      <div className="evidence-gallery evidence-gallery-wide">
                        <div className="evidence-gallery-head">
                          <div>
                            <b>{stageTitle(expanded.name)}</b>
                            <small>
                              {tx('Fotografías cargadas por')} {techName} {tx('desde SIGO.')}
                            </small>
                          </div>
                          <span className="evidence-gallery-count">{expanded.photos.length} archivos</span>
                        </div>
                        {expanded.photos.length ? (
                          <>
                            <div className="evidence-photo-grid">
                              {expanded.photos.map((photo) => (
                                <figure key={photo.id} className="evidence-photo-item">
                                  <button
                                    type="button"
                                    className="evidence-photo-preview"
                                    aria-label={tx('Ampliar {v0} de {v1}', { v0: photo.label, v1: expanded.name })}
                                    onClick={() => void
  onOpenPhoto(photo, expanded.name, expanded.icon)}
                                  >
                                    <div className={`evidence-photo-scene scene-${((photo.index - 1) % 6) + 1}`}>
                                      <em>{photo.label}</em>
                                      <span>{expanded.icon}</span>
                                    </div>
                                  </button>
                                  <div className="evidence-photo-meta">
                                    <small>{formatDateTime(photo.capturedAt)}</small>
                                    <button type="button" className="evidence-download" onClick={() => void
  onDownload(photo.downloadUrl, photo.fileName)}>
                                      {tx('↓ Descargar imagen')}
                                    </button>
                                  </div>
                                </figure>
                              ))}
                            </div>
                            <p className="evidence-gallery-note">
                              {tx('Cada archivo conserva fecha, hora, etapa y metadatos técnicos. No se inventan títulos por fotografía.')}
                            </p>
                          </>
                        ) : (
                          <div className="empty-evidence">{tx('No se han recibido fotografías de esta etapa. El bloque se completará cuando el técnico envíe evidencias.')}</div>
                        )}
                      </div>
                    ) : null}
                  </div>

                  <div className="evidence-comments">
                    <h4>{tx('Comentarios y reportes del técnico')}</h4>
                    {followUp.evidences.comments.length === 0 ? <div className="empty">{tx('Sin comentarios registrados.')}</div> : null}
                    {followUp.evidences.comments.map((comment) => (
                      <div key={comment.id} className="evidence-comment">
                        <span className="comment-avatar">{techInitials}</span>
                        <div>
                          <b>
                            {techName}{' '}
                            <small>
                              · {formatDateTime(comment.createdAt)}
                              {comment.stage ? ` · ${comment.stage}` : ''}
                            </small>
                          </b>
                          <p>{comment.body}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="evidence-approval">
                    <div>
                      <h4>
                        {followUp.task.approvalStatus === 'APPROVED'
                          ? tx('Tarea aprobada y cerrada')
                          : followUp.task.approvalStatus === 'RETURNED'
                            ? tx('Tarea devuelta para corrección')
                            : followUp.permissions.approvalAvailable
                              ? tx('Validación administrativa pendiente')
                              : tx('Control de conformidad')}
                      </h4>
                      <p>
                        {followUp.task.approvalStatus === 'APPROVED'
                          ? tx('La conformidad quedó registrada por administración.')
                          : followUp.task.approvalStatus === 'RETURNED'
                            ? followUp.task.approvalComment || tx('El técnico debe atender las observaciones antes de reenviar.')
                            : followUp.permissions.approvalAvailable
                              ? tx('El técnico reportó el avance para revisión. Revisa evidencias antes de aprobar.')
                              : tx('La aprobación estará disponible cuando el técnico complete y envíe la tarea.')}
                      </p>
                    </div>
                    <div className="approval-actions">
                      {followUp.task.approvalStatus === 'APPROVED' ? (
                        <span className="approved-label">{tx('✓ Aprobado por administración')}</span>
                      ) : followUp.permissions.approvalAvailable ? (
                        <>
                          <button type="button" className="btn approve" disabled={approving} onClick={onApprove}>
                            {tx('✓ Aprobar tarea')}
                          </button>
                          <button type="button" className="btn return" disabled={approving} onClick={onReturn}>
                            {tx('↶ Devolver')}
                          </button>
                        </>
                      ) : (
                        <span className="status s-wait">{tx('En ejecución · aprobación no disponible')}</span>
                      )}
                    </div>
                  </div>
                </section>

                {followUp.showLiveMap && followUp.liveLocation ? (
                  <section className="follow-info-card live-map-card">
                    <div className="live-map-head">
                      <div>
                        <h3>{tx('Ubicación del técnico en tiempo real')}</h3>
                        <p>{tx('Posición reportada por SIGO durante la ejecución de la actividad.')}</p>
                      </div>
                      <span className="live-indicator">
                        ● {followUp.liveLocation.stale ? tx('GPS DESACTUALIZADO') : tx('GPS ACTIVO')} · {formatDateTime(followUp.liveLocation.recordedAt)}
                      </span>
                    </div>
                    <div className="live-map-content">
                      <iframe
                        title={tx('Ubicación del técnico en Google Maps')}
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        src={`https://maps.google.com/maps?q=${followUp.liveLocation.latitude},${followUp.liveLocation.longitude}&z=16&output=embed`}
                      />
                      <div className="live-map-meta">
                        <div>
                          <small>{tx('TÉCNICO EN CAMPO')}</small>
                          <b>{techName}</b>
                          <p>{companyName}</p>
                        </div>
                        <div>
                          <small>{tx('UBICACIÓN REPORTADA')}</small>
                          <b>{followUp.liveLocation.placeLabel ?? tx('Coordenadas GPS')}</b>
                          <p>{tx('Última actualización:')} {formatDateTime(followUp.liveLocation.recordedAt)}.</p>
                        </div>
                        <div className="gps-coord">
                          ⌖ {followUp.liveLocation.latitude.toFixed(6)}, {followUp.liveLocation.longitude.toFixed(6)}
                          {followUp.liveLocation.accuracyMeters != null ? tx(' · ±{v0} m', { v0: followUp.liveLocation.accuracyMeters }) : ''}
                        </div>
                      </div>
                    </div>
                  </section>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
