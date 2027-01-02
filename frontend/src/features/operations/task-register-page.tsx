import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/dm-sans/700.css'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './task-register.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type Priority = 'URGENT' | 'HIGH' | 'NORMAL' | 'LOW'
type Status = string

interface ClientHit {
  id: string
  displayName: string
  code: string
  documentNumber?: string
  phone?: string | null
  email?: string
  installationAddress?: string | null
  latitude?: string | null
  longitude?: string | null
  hasHousingImage?: boolean
  isActive?: boolean
  company?: { legalName?: string }
}

interface EmployeeHit {
  id: string
  firstName: string
  lastName: string
  jobTitle?: string | null
  areaName?: string | null
  companyName?: string | null
  company?: { legalName?: string; tradeName?: string | null }
}

function employeeCompany(hit: EmployeeHit) {
  return hit.company?.tradeName || hit.company?.legalName || hit.companyName || ''
}

interface TaskHit { id: string; code: string; title: string; statusLabel: string; companyName: string; responsible: string }

const TASK_TYPES = [
  { value: 'INSTALLATION', label: 'Instalación', icon: '⌂' },
  { value: 'PREVENTIVE_MAINTENANCE', label: 'Mantenimiento preventivo', icon: '⚙' },
  { value: 'CORRECTIVE_MAINTENANCE', label: 'Mantenimiento correctivo', icon: '⛭' },
  { value: 'INCIDENT', label: 'Avería / incidencia', icon: '!' },
  { value: 'INSPECTION', label: 'Inspección técnica', icon: '⌕' },
  { value: 'ADMINISTRATIVE', label: 'Trabajo administrativo', icon: '▤' },
  { value: 'OTHER', label: 'Otro', icon: '＋' },
]

const EVIDENCE_DEFAULTS = [
  { stage: 'ARRIVAL', label: 'Llegada', hint: 'Evidencia al llegar al lugar.', count: 1 },
  { stage: 'INITIAL', label: 'Estado inicial', hint: 'Estado previo al trabajo.', count: 1 },
  { stage: 'PROCESS', label: 'Durante el proceso', hint: 'Proceso de ejecución.', count: 3 },
  { stage: 'CLOSURE', label: 'Cierre', hint: 'Resultado final y conformidad.', count: 2 },
]

const PRIORITIES: Array<[Priority, string, string, string]> = [
  ['URGENT', 'Urgente', 'urgent', '⚑'],
  ['HIGH', 'Alta', 'high', '↑'],
  ['NORMAL', 'Normal', 'normal', '●'],
  ['LOW', 'Baja', 'low', '↓'],
]

function todayIso() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

function plusDays(iso: string, days: number) {
  const date = new Date(tx('{v0}T12:00:00', { v0: iso }))
  date.setDate(date.getDate() + days)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

function formatDate(iso: string) {
  if (!iso)
  return tx('No especificado')
  const date = new Date(tx('{v0}T12:00:00', { v0: iso }))
  if (Number.isNaN(date.getTime()))
  return iso
  return date.toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' })
}

function specified(value: string | null | undefined, empty = 'No especificado') {
  const text = value?.trim()
  return text ? text : empty
}

function isoFromStamp(value: string | null | undefined) {
  if (!value)
  return todayIso()
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
  return todayIso()
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

interface TaskEditSource {
  id: string
  code: string
  title: string
  description: string | null
  expectedResult?: string | null
  internalNotes?: string | null
  taskType: string
  recordedStatus?: string
  status: string
  priority: string
  progress: number
  scheduledAt: string | null
  dueAt: string | null
  company: { id: string; name: string } | null
  customer: { id: string; name: string; code: string } | null
  workOrder: { id: string; code: string } | null
  predecessorTask?: { id: string; code: string; title: string; status: string; statusLabel: string } | null
  assignees: Array<{ id: string; fullName: string; role: string; isPrimary: boolean }>
  checklist: { items: Array<{ title: string }> }
  evidenceRequirements?: Array<{ stage: string; requiredCount: number }>
  permissions: { canEdit: boolean }
}

export function TaskRegisterPage() {
  const navigate = useNavigate()
  const { taskId } = useParams()
  const [searchParams] = useSearchParams()
  const editing = Boolean(taskId)
  const listPath = searchParams.get('from') || '/modulos/ordenes/tareas'
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const companies = session?.companies ?? []
  const [companyId, setCompanyId] = useState(
    (session?.activeCompanyId && companies.some((item) => item.companyId === session.activeCompanyId) ? session.activeCompanyId : companies[0]?.companyId) ?? '',
  )
  const [title, setTitle] = useState('')
  const [taskType, setTaskType] = useState('INSTALLATION')
  const [description, setDescription] = useState('')
  const [expectedResult, setExpectedResult] = useState('')
  const [internalNotes, setInternalNotes] = useState('')
  const [priority, setPriority] = useState<Priority>('NORMAL')
  const [status, setStatus] = useState<Status>('PENDING')
  const [progress, setProgress] = useState(0)
  const [startDate, setStartDate] = useState(todayIso())
  const [dueDate, setDueDate] = useState(plusDays(todayIso(), 2))
  const [dueManual, setDueManual] = useState(false)
  const [client, setClient] = useState<ClientHit | null>(null)
  const [clientQ, setClientQ] = useState('')
  const [clientHits, setClientHits] = useState<ClientHit[]>([])
  const [clientLoading, setClientLoading] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)
  const [predecessor, setPredecessor] = useState<TaskHit | null>(null)
  const [predQ, setPredQ] = useState('')
  const [predHits, setPredHits] = useState<TaskHit[]>([])
  const [predLoading, setPredLoading] = useState(false)
  const [predError, setPredError] = useState<string | null>(null)
  const [empQ, setEmpQ] = useState('')
  const [empHits, setEmpHits] = useState<EmployeeHit[]>([])
  const [empLoading, setEmpLoading] = useState(false)
  const [empError, setEmpError] = useState<string | null>(null)
  const [assignees, setAssignees] = useState<Array<{ id: string; name: string; role: string; area: string; isPrimary: boolean }>>([])
  const [checklist, setChecklist] = useState<string[]>([])
  const [checkDraft, setCheckDraft] = useState('')
  const [evidence, setEvidence] = useState(EVIDENCE_DEFAULTS.map((item) => ({ ...item })))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState(false)
  const [askClear, setAskClear] = useState(false)
  const [loadingEdit, setLoadingEdit] = useState(editing)
  const [editBlocked, setEditBlocked] = useState(false)
  const [editCode, setEditCode] = useState('')
  const [workOrderId, setWorkOrderId] = useState<string | null>(null)
  const [loadedEdit, setLoadedEdit] = useState<TaskEditSource | null>(null)
  const timers = useRef<Record<string, number>>({})
  const previewBtn = useRef<HTMLButtonElement>(null)
  const previewClose = useRef<HTMLButtonElement>(null)
  const previewPanel = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!dueManual) setDueDate(plusDays(startDate, 2))
  }, [startDate, dueManual])

  useEffect(() => {
    if (!taskId) return
    let cancelled = false
    setLoadingEdit(true)
    setError(null)
    void
  apiClient.getJson(`/api/v1/tasks/${taskId}/summary`)
      .then(async (body) => {
        if (cancelled) return
        const data = body as TaskEditSource
        if (!data?.id || !data.permissions?.canEdit) {
          setEditBlocked(true)
          setError(tx('No tienes permiso para editar esta tarea.'))
          return
        }
        setLoadedEdit(data)
        applyEdit(data)
        if (data.customer?.id) {
          try {
            const customer = await apiClient.getJson(`/api/v1/customers/${data.customer.id}`) as ClientHit
            if (!cancelled && customer?.id) setClient(customer)
          } catch {
            if (!cancelled) setClient({ id: data.customer.id, displayName: data.customer.name, code: data.customer.code })
          }
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar la tarea para editarla.'))
      })
      .finally(() => {
        if (!cancelled) setLoadingEdit(false)
      })
    return () => { cancelled = true }
  }, [taskId])

  function applyEdit(data: TaskEditSource) {
    setEditCode(data.code)
    setCompanyId(data.company?.id ?? '')
    setTitle(data.title)
    setTaskType(data.taskType || 'OTHER')
    setDescription(data.description ?? '')
    setExpectedResult(data.expectedResult ?? '')
    setInternalNotes(data.internalNotes ?? '')
    setPriority((['URGENT', 'HIGH', 'NORMAL', 'LOW'].includes(data.priority) ? data.priority : 'NORMAL') as Priority)
    setStatus(data.recordedStatus || data.status || 'PENDING')
    setProgress(data.progress || 0)
    setStartDate(isoFromStamp(data.scheduledAt))
    setDueDate(isoFromStamp(data.dueAt))
    setDueManual(true)
    setWorkOrderId(data.workOrder?.id ?? null)
    setPredecessor(data.predecessorTask ? {
      id: data.predecessorTask.id,
      code: data.predecessorTask.code,
      title: data.predecessorTask.title,
      statusLabel: data.predecessorTask.statusLabel,
      companyName: data.company?.name ?? '',
      responsible: '',
    } : null)
    setAssignees(data.assignees.map((item) => ({
      id: item.id,
      name: item.fullName,
      role: item.role,
      area: '',
      isPrimary: item.isPrimary,
    })))
    setChecklist(data.checklist.items.map((item) => item.title))
    setEvidence(EVIDENCE_DEFAULTS.map((item) => ({
      ...item,
      count: data.evidenceRequirements?.find((row) => row.stage === item.stage)?.requiredCount ?? item.count,
    })))
    setClient(data.customer ? { id: data.customer.id, displayName: data.customer.name, code: data.customer.code } : null)
  }

  useEffect(() => {
    searchClients(clientQ)
    return () => window.clearTimeout(timers.current.client)
  }, [clientQ, companyId])

  useEffect(() => {
    searchTasks(predQ)
    return () => window.clearTimeout(timers.current.pred)
  }, [predQ, companyId])

  useEffect(() => {
    searchEmployees(empQ)
    return () => window.clearTimeout(timers.current.emp)
  }, [empQ, companyId])

  useEffect(() => {
    if (!preview) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    previewClose.current?.focus()
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closePreview()
        return
      }
      if (event.key !== 'Tab' || !previewPanel.current) return
      const nodes = [...previewPanel.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((node) => !node.hasAttribute('disabled'))
      if (nodes.length === 0) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [preview])

  function searchClients(query: string) {
    window.clearTimeout(timers.current.client)
    if (!query.trim() || !companyId) { setClientHits([]); setClientLoading(false); setClientError(null); return }
    setClientLoading(true)
    setClientError(null)
    timers.current.client = window.setTimeout(() => {
      void
  apiClient.getJson(`/api/v1/customers?companyId=${companyId}&q=${encodeURIComponent(query)}&page=1&pageSize=8`)
        .then((body) => {
          const items = Array.isArray((body as { items?: unknown })?.items) ? (body as { items: ClientHit[] }).items : Array.isArray(body) ? body as ClientHit[] : []
          setClientHits(items)
        })
        .catch((caught: unknown) => {
          setClientHits([])
          setClientError(caught instanceof ApiError ? caught.message : tx('No se pudieron consultar los clientes.'))
        })
        .finally(() => setClientLoading(false))
    }, 250)
  }

  function searchTasks(query: string) {
    window.clearTimeout(timers.current.pred)
    if (!query.trim()) { setPredHits([]); setPredLoading(false); setPredError(null); return }
    setPredLoading(true)
    setPredError(null)
    timers.current.pred = window.setTimeout(() => {
      const params = new URLSearchParams({ q: query })
      if (companyId) params.set('companyId', companyId)
      void
  apiClient.getJson(`/api/v1/tasks/search?${params}`)
        .then((body) => setPredHits(Array.isArray(body) ? body as TaskHit[] : []))
        .catch((caught: unknown) => {
          setPredHits([])
          setPredError(caught instanceof ApiError ? caught.message : tx('No se pudieron consultar las tareas.'))
        })
        .finally(() => setPredLoading(false))
    }, 250)
  }

  function searchEmployees(query: string) {
    window.clearTimeout(timers.current.emp)
    if (!query.trim() || !companyId) { setEmpHits([]); setEmpLoading(false); setEmpError(null); return }
    setEmpLoading(true)
    setEmpError(null)
    timers.current.emp = window.setTimeout(() => {
      void
  apiClient.getJson(`/api/v1/employees?companyId=${companyId}&q=${encodeURIComponent(query)}&page=1&pageSize=8`)
        .then((body) => {
          const items = Array.isArray((body as { items?: unknown })?.items) ? (body as { items: EmployeeHit[] }).items : Array.isArray(body) ? body as EmployeeHit[] : []
          setEmpHits(items)
        })
        .catch((caught: unknown) => {
          setEmpHits([])
          setEmpError(caught instanceof ApiError ? caught.message : tx('No se pudo consultar el personal.'))
        })
        .finally(() => setEmpLoading(false))
    }, 250)
  }

  function addAssignee(hit: EmployeeHit) {
    if (assignees.some((item) => item.id === hit.id)) return
    const name = `${hit.firstName} ${hit.lastName}`.trim()
    const area = [hit.areaName, employeeCompany(hit)].filter(Boolean).join(' · ')
    setAssignees((current) => [...current, { id: hit.id, name, role: hit.jobTitle || tx('Sin cargo'), area, isPrimary: current.length === 0 }])
    setEmpQ('')
    setEmpHits([])
  }

  function addCheck() {
    const value = checkDraft.trim()
    if (!value) return
    setChecklist((rows) => [...rows, value])
    setCheckDraft('')
  }

  function validate() {
    const next: Record<string, string> = {}
    if (!title.trim()) next.title = 'Obligatorio'
    if (!companyId) next.companyId = 'Obligatorio'
    if (!description.trim()) next.description = 'Obligatoria'
    if (!startDate) next.startDate = 'Obligatoria'
    if (!dueDate) next.dueDate = 'Obligatoria'
    if (startDate && dueDate && dueDate < startDate) next.dueDate = 'No puede ser anterior al inicio'
    if (checklist.some((item) => !item.trim())) next.checklist = 'Hay requisitos vacíos'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving || editBlocked || !validate()) return
    setSaving(true)
    setError(null)
    const payload = {
      title: title.trim(),
      taskType,
      description: description.trim(),
      expectedResult: expectedResult.trim() || undefined,
      internalNotes: internalNotes.trim() || undefined,
      customerId: client?.id ?? null,
      predecessorTaskId: predecessor?.id ?? null,
      priority,
      status,
      progress: status === 'IN_PROGRESS' ? progress : status === 'PENDING' ? 0 : progress,
      scheduledAt: tx('{v0}T08:00:00-05:00', { v0: startDate }),
      dueAt: tx('{v0}T23:59:59-05:00', { v0: dueDate }),
      assignees: assignees.map((item) => ({ employeeId: item.id, isPrimary: item.isPrimary })),
      checklist: { enabled: checklist.length > 0, items: checklist.map((item) => item.trim()).filter(Boolean) },
      evidenceRequirements: evidence.map((item) => ({ stage: item.stage, requiredCount: item.count })),
    }
    try {
      if (editing && taskId) {
        await apiClient.patchJson(`/api/v1/tasks/${taskId}`, { ...payload, workOrderId })
        navigate(listPath, { state: { notice: tx('La tarea {v0} se actualizó correctamente.', { v0: editCode || '' }) } })
      } else {
        await apiClient.postJson('/api/v1/tasks', { ...payload, companyId, workOrderId: null })
        navigate('/modulos/ordenes/tareas')
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : editing ? tx('No se pudo guardar la tarea.') : tx('No se pudo registrar la tarea.'))
    } finally {
      setSaving(false)
    }
  }

  function resetForm() {
    if (editing && loadedEdit) {
      applyEdit(loadedEdit)
      setClientQ(''); setPredQ(''); setEmpQ('')
      setErrors({}); setError(null); setAskClear(false); setPreview(false)
      return
    }
    setTitle(''); setDescription(''); setExpectedResult(''); setInternalNotes('')
    setPriority('NORMAL'); setStatus('PENDING'); setProgress(0)
    setStartDate(todayIso()); setDueDate(plusDays(todayIso(), 2)); setDueManual(false)
    setClient(null); setPredecessor(null); setAssignees([])
    setChecklist([]); setCheckDraft(''); setEvidence(EVIDENCE_DEFAULTS.map((item) => ({ ...item })))
    setClientQ(''); setPredQ(''); setEmpQ('')
    setErrors({}); setError(null); setAskClear(false); setPreview(false)
  }

  function closePreview() {
    setPreview(false)
    window.setTimeout(() => previewBtn.current?.focus(), 0)
  }

  const companyName = useMemo(
    () => companies.find((item) => item.companyId === companyId)?.tradeName
      || companies.find((item) => item.companyId === companyId)?.legalName
      || '—',
    [companies, companyId],
  )
  const typeLabel = TASK_TYPES.find((item) => item.value === taskType)?.label ?? tx('No especificado')
  const priorityLabel = PRIORITIES.find(([value]) => value === priority)?.[1] ?? tx('Normal')
  const filledSteps = [Boolean(title.trim()), Boolean(taskType), Boolean(startDate && dueDate), assignees.length > 0].filter(Boolean).length
  const progressPct = Math.max(25, Math.round((filledSteps / 4) * 100))
  const housingUrl = client ? `/api/v1/customers/${client.id}/housing` : null
  const mapSrc = client?.latitude && client?.longitude
    ? `https://maps.google.com/maps?q=${client.latitude},${client.longitude}&z=16&output=embed`
    : client?.installationAddress
      ? `https://maps.google.com/maps?q=${encodeURIComponent(client.installationAddress)}&z=15&output=embed`
      : null

  return (
    <Workspace title={tx('Tareas y órdenes de trabajo')}>
      <form className="treg" onSubmit={(event) => void
  submit(event)}>
        <header className="treg-head">
          <div>
            <div className="treg-eyebrow">{editing ? tx('Gestión de actividades / Editar actividad') : tx('Gestión de actividades / Nueva actividad')}</div>
            <h1>{editing ? tx('Editar tarea') : tx('Registrar nueva tarea')}</h1>
            <p>{editing ? tx('Actualiza los datos de {v0} sin cambiar su código.', { v0: editCode || 'la tarea seleccionada' }) : tx('Define la actividad, asigna al personal responsable y establece su planificación.')}</p>
          </div>
          <div className="treg-actions">
            <Link className="treg-btn" to={listPath}>{tx('Volver a tareas')}</Link>
            <button type="button" className="treg-btn" onClick={() => setAskClear(true)}>{tx('↺ Limpiar formulario')}</button>
          </div>
        </header>

        {error ? <div className="treg-alert" role="alert">{error}</div> : null}
        {loadingEdit ? <div className="treg-alert">{tx('Cargando los datos actuales de la tarea…')}</div> : null}

        <div className="treg-progress">
          <div>
            <b>{tx('Construye una tarea clara y ejecutable')}</b>
            <small>{tx('Completa la información necesaria para organizar el trabajo del equipo.')}</small>
          </div>
          <div className="treg-progress-track" aria-hidden="true"><i style={{ width: `${progressPct}%` }} /></div>
          <div className="treg-progress-count">{tx('Información completada ·')} {progressPct}%</div>
        </div>

        <section className="treg-panel">
          <div className="treg-panel-head"><div className="treg-step">01</div><div><h2>{tx('Información general')}</h2><p>{tx('Identifica la actividad y el contexto en el que debe ejecutarse.')}</p></div></div>
          <div className="treg-panel-body">
            <div className="treg-grid">
              <div className="treg-field full">
                <label htmlFor="treg-title">{tx('Nombre de la tarea')} <span className="treg-req">*</span></label>
                <input id="treg-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={tx('Ej. Instalación de servicio de internet – cliente corporativo')} maxLength={200} />
                {errors.title ? <span className="treg-error">{errors.title}</span> : null}
              </div>
              <div className="treg-field full">
                <span className="treg-label" id="treg-type-label">{tx('Tipo de tarea')} <span className="treg-req">*</span></span>
                <div className="treg-types" role="group" aria-labelledby="treg-type-label">
                  {TASK_TYPES.map((item) => (
                    <button type="button" key={item.value} className={`treg-type${taskType === item.value ? ' selected' : ''}`} aria-pressed={taskType === item.value} onClick={() => setTaskType(item.value)}>
                      <span className="treg-type-ico" aria-hidden="true">{item.icon}</span>
                      {tx(item.label)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="treg-field">
                <label htmlFor="treg-company">{tx('Empresa responsable')} <span className="treg-req">*</span></label>
                <select id="treg-company" value={companyId} disabled={editing} onChange={(event) => { setCompanyId(event.target.value); setClient(null); setAssignees([]) }}>
                  {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.tradeName || company.legalName}</option>)}
                </select>
                {errors.companyId ? <span className="treg-error">{errors.companyId}</span> : null}
              </div>
              <div className="treg-field">
                <label htmlFor="treg-client">{tx('Cliente relacionado')}</label>
                <div className="treg-search">
                  <span aria-hidden="true">⌕</span>
                  <input id="treg-client" value={clientQ} onChange={(event) => setClientQ(event.target.value)} placeholder={tx('Buscar cliente por nombre, código o documento...')} autoComplete="off" />
                  {clientQ.trim() ? (
                    <div className="treg-suggestions" role="listbox">
                      {clientLoading ? <div className="treg-search-state">{tx('Buscando clientes…')}</div> : null}
                      {clientError ? <div className="treg-search-state error">{clientError}</div> : null}
                      {!clientLoading && !clientError && clientHits.length === 0 ? <div className="treg-search-state">{tx('Sin resultados')}</div> : null}
                      {clientHits.map((hit) => (
                        <button type="button" className="treg-suggestion" key={hit.id} onClick={() => { setClient(hit); setClientQ(''); setClientHits([]) }}>
                          <div><b>{hit.displayName}</b><div className="treg-help">{hit.code}{hit.documentNumber ? ` · ${hit.documentNumber}` : ''}{hit.isActive === false ? tx(' · Inactivo') : tx(' · Activo')}</div></div>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                {client ? (
                  <div className="treg-client">
                    <div className="treg-client-top">
                      <div className="treg-client-icon" aria-hidden="true">⌂</div>
                      <div>
                        <strong>{client.displayName}</strong>
                        <small>{client.code} · {client.isActive === false ? tx('Inactivo') : tx('Activo')}</small>
                      </div>
                      <button type="button" className="treg-remove" onClick={() => setClient(null)}>{tx('Quitar')}</button>
                    </div>
                    <div className="treg-client-layout">
                      <div className="treg-photo">
                        {client.hasHousingImage && housingUrl ? <img src={housingUrl} alt={tx('Fachada del cliente')} /> : tx('Sin imagen registrada')}
                      </div>
                      <div className="treg-map">
                        {mapSrc ? <iframe title={tx('Mapa del cliente')} src={mapSrc} loading="lazy" /> : <div className="treg-map-empty">{tx('Ubicación no registrada')}</div>}
                      </div>
                    </div>
                    <div className="treg-client-data">
                      <div>{tx('Documento')}<b>{specified(client.documentNumber)}</b></div>
                      <div>{tx('Teléfono')}<b>{specified(client.phone)}</b></div>
                      <div>{tx('Correo')}<b>{specified(client.email)}</b></div>
                      <div>{tx('Dirección')}<b>{specified(client.installationAddress)}</b></div>
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="treg-field">
                <label htmlFor="treg-pred">{tx('Tarea predecesora / dependencia')}</label>
                <div className="treg-search">
                  <span aria-hidden="true">⌕</span>
                  <input id="treg-pred" value={predQ} onChange={(event) => setPredQ(event.target.value)} placeholder={tx('Buscar tarea por código o nombre...')} autoComplete="off" />
                  {predQ.trim() && !predecessor ? (
                    <div className="treg-suggestions" role="listbox">
                      {predLoading ? <div className="treg-search-state">{tx('Buscando tareas…')}</div> : null}
                      {predError ? <div className="treg-search-state error">{predError}</div> : null}
                      {!predLoading && !predError && predHits.length === 0 ? <div className="treg-search-state">{tx('Sin resultados')}</div> : null}
                      {predHits.map((hit) => (
                        <button type="button" className="treg-suggestion" key={hit.id} onClick={() => { setPredecessor(hit); setPredQ(''); setPredHits([]) }}>
                          <div><b>{hit.code} · {hit.title}</b><div className="treg-help">{hit.statusLabel} · {hit.companyName}</div></div>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <span className="treg-help">{tx('Opcional. Utilízala solo si esta tarea debe esperar a que otra finalice.')}</span>
                {predecessor ? (
                  <div className="treg-selected">
                    <div><b>{predecessor.code} · {predecessor.title}</b><small>{predecessor.statusLabel} · {predecessor.companyName} · {predecessor.responsible}</small></div>
                    <button type="button" onClick={() => setPredecessor(null)}>{tx('Quitar')}</button>
                  </div>
                ) : null}
              </div>
              <div className="treg-field">
                <label htmlFor="treg-desc">{tx('Descripción e instrucciones')} <span className="treg-req">*</span></label>
                <textarea id="treg-desc" value={description} onChange={(event) => setDescription(event.target.value)} placeholder={tx('Describe el trabajo, las condiciones y las indicaciones que debe conocer el responsable...')} />
                {errors.description ? <span className="treg-error">{errors.description}</span> : null}
              </div>
              <div className="treg-field">
                <label htmlFor="treg-expected">{tx('Resultado esperado')}</label>
                <textarea id="treg-expected" value={expectedResult} onChange={(event) => setExpectedResult(event.target.value)} placeholder={tx('Ej. Servicio instalado, configurado y validado con el cliente...')} />
              </div>
            </div>
          </div>
        </section>

        <section className="treg-panel">
          <div className="treg-panel-head"><div className="treg-step">02</div><div><h2>{tx('Asignación de personal')}</h2><p>{tx('Busca y agrega uno o varios trabajadores responsables de ejecutar la tarea.')}</p></div></div>
          <div className="treg-panel-body">
            <div className="treg-field full">
              <label htmlFor="treg-emp">{tx('Buscar trabajador')}</label>
              <div className="treg-search">
                <span aria-hidden="true">⌕</span>
                <input id="treg-emp" value={empQ} onChange={(event) => setEmpQ(event.target.value)} placeholder={tx('Buscar trabajador por nombre, DNI o cargo...')} autoComplete="off" />
                {empQ.trim() ? (
                  <div className="treg-suggestions" role="listbox">
                    {empLoading ? <div className="treg-search-state">{tx('Buscando trabajadores…')}</div> : null}
                    {empError ? <div className="treg-search-state error">{empError}</div> : null}
                    {!empLoading && !empError && empHits.length === 0 ? <div className="treg-search-state">{tx('Sin resultados')}</div> : null}
                    {empHits.map((hit) => (
                      <button type="button" className="treg-suggestion" key={hit.id} onClick={() => addAssignee(hit)}>
                        <div className="treg-avatar">{`${hit.firstName[0] ?? ''}${hit.lastName[0] ?? ''}`.toUpperCase()}</div>
                        <div><b>{hit.firstName} {hit.lastName}</b><div className="treg-help">{hit.jobTitle || tx('Sin cargo')}{hit.areaName ? ` · ${hit.areaName}` : ''}{employeeCompany(hit) ? ` · ${employeeCompany(hit)}` : ''}</div></div>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
            {assignees.length === 0 ? (
              <div className="treg-people-empty"><strong>{tx('Sin personal asignado')}</strong>{tx('Busca y agrega uno o varios trabajadores.')}</div>
            ) : (
              <div className="treg-people">
                {assignees.map((item) => (
                  <div className={`treg-person${item.isPrimary ? ' primary' : ''}`} key={item.id}>
                    <div className="treg-avatar">{item.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</div>
                    <div className="treg-person-main">
                      <b>{item.name}</b>
                      <small>{item.role}{item.area ? ` · ${item.area}` : ''}{item.isPrimary ? tx(' · Principal') : ''}</small>
                    </div>
                    <div className="treg-person-actions">
                      {!item.isPrimary ? <button type="button" className="treg-link teal" onClick={() => setAssignees((rows) => rows.map((row) => ({ ...row, isPrimary: row.id === item.id })))}>{tx('Principal')}</button> : null}
                      <button type="button" className="treg-remove" onClick={() => setAssignees((rows) => {
                        const next = rows.filter((row) => row.id !== item.id)
                        if (next.length && !next.some((row) => row.isPrimary)) next[0]!.isPrimary = true
                        return next
                      })}>{tx('Quitar')}</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="treg-panel">
          <div className="treg-panel-head"><div className="treg-step">03</div><div><h2>{tx('Planificación y prioridad')}</h2><p>{tx('Define el calendario, la importancia y el estado inicial de la actividad.')}</p></div></div>
          <div className="treg-panel-body">
            <div className="treg-grid three">
              <div className="treg-date">
                <label htmlFor="treg-start">{tx('Fecha de inicio')} <span className="treg-req">*</span></label>
                <input id="treg-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
                {errors.startDate ? <span className="treg-error">{errors.startDate}</span> : null}
              </div>
              <div className="treg-date">
                <label htmlFor="treg-due">{tx('Fecha límite')} <span className="treg-req">*</span></label>
                <input id="treg-due" type="date" value={dueDate} onChange={(event) => { setDueDate(event.target.value); setDueManual(true) }} />
                {errors.dueDate ? <span className="treg-error">{errors.dueDate}</span> : <span className="treg-help">{tx('Por defecto, dos días después del inicio.')}</span>}
              </div>
              <div className="treg-field">
                <label htmlFor="treg-status">{editing ? tx('Estado') : tx('Estado inicial')}</label>
                <select id="treg-status" value={status} onChange={(event) => setStatus(event.target.value as Status)}>
                  <option value="PENDING">{tx('Pendiente')}</option>
                  <option value="IN_PROGRESS">{tx('En ejecución')}</option>
                  {editing && status !== 'PENDING' && status !== 'IN_PROGRESS' ? <option value={status}>{status === 'IN_REVIEW' ? tx('En revisión') : status === 'COMPLETED' || status === 'DONE' ? tx('Completada') : status}</option> : null}
                </select>
                <span className="treg-help">{editing ? tx('Los cambios de estado distintos de pendiente o en ejecución se conservan como están registrados.') : tx('El estado debe reflejar la situación real al crear la tarea.')}</span>
              </div>
              {status === 'IN_PROGRESS' ? (
                <div className="treg-field">
                  <label htmlFor="treg-progress">{tx('Porcentaje inicial de avance')}</label>
                  <input id="treg-progress" type="number" min={0} max={100} value={progress} onChange={(event) => setProgress(Number(event.target.value) || 0)} />
                </div>
              ) : null}
              <div className="treg-field full">
                <span className="treg-label">{tx('Prioridad')}</span>
                <div className="treg-priority">
                  {PRIORITIES.map(([value, label, tone, icon]) => (
                    <button type="button" key={value} className={priority === value ? `active ${tone}` : ''} aria-pressed={priority === value} onClick={() => setPriority(value)}>{icon} {label}</button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="treg-panel">
          <div className="treg-panel-head"><div className="treg-step">04</div><div><h2>{tx('Control de ejecución')}</h2><p>{tx('Agrega verificaciones y evidencias necesarias durante o al finalizar la actividad.')}</p></div></div>
          <div className="treg-panel-body">
            <div className="treg-field full">
              <label htmlFor="treg-check">{tx('Checklist de verificación')}</label>
              <div className="treg-checklist">
                <input id="treg-check" value={checkDraft} onChange={(event) => setCheckDraft(event.target.value)} onKeyDown={(event: ReactKeyboardEvent<HTMLInputElement>) => { if (event.key === 'Enter') { event.preventDefault(); addCheck() } }} placeholder={tx('Escribe una verificación que deba cumplirse...')} />
                <button type="button" className="treg-btn soft" onClick={addCheck}>{tx('＋ Agregar')}</button>
              </div>
              {checklist.length === 0 ? <div className="treg-check-empty">{tx('No hay verificaciones agregadas.')}</div> : checklist.map((item, index) => (
                <div className="treg-check-row" key={`${item}-${index}`}>
                  <input value={item} onChange={(event) => setChecklist((rows) => rows.map((row, i) => i === index ? event.target.value : row))} aria-label={tx('Verificación {v0}', { v0: index + 1 })} />
                  <button type="button" className="treg-remove" onClick={() => setChecklist((rows) => rows.filter((_, i) => i !== index))}>{tx('Eliminar')}</button>
                </div>
              ))}
              {errors.checklist ? <span className="treg-error">{errors.checklist}</span> : <span className="treg-help">{tx('Ejemplos: validar potencia óptica, comprobar navegación, registrar conformidad del cliente.')}</span>}
            </div>
            <div className="treg-field full treg-notes">
              <label htmlFor="treg-notes">{tx('Observaciones internas')}</label>
              <textarea id="treg-notes" value={internalNotes} onChange={(event) => setInternalNotes(event.target.value)} placeholder={tx('Notas internas para coordinación del equipo (no visibles para el cliente)...')} />
            </div>
            <div className="treg-field full">
              <span className="treg-label">{tx('Fotografías solicitadas por etapa')}</span>
              <div className="treg-evidence">
                {evidence.map((item, index) => (
                  <div className="treg-ev" key={item.stage}>
                    <b>{String(index + 1).padStart(2, '0')} · {tx(item.label)}</b>
                    <small>{tx(item.hint)}</small>
                    <div className="treg-qty">
                      <button type="button" aria-label={tx('Reducir fotografías de {v0}', { v0: item.label })} onClick={() => setEvidence((rows) => rows.map((row, i) => i === index ? { ...row, count: Math.max(0, row.count - 1) } : row))}>−</button>
                      <strong>{item.count}</strong>
                      <button type="button" aria-label={tx('Aumentar fotografías de {v0}', { v0: item.label })} onClick={() => setEvidence((rows) => rows.map((row, i) => i === index ? { ...row, count: Math.min(20, row.count + 1) } : row))}>＋</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <div className="treg-footer">
          <span className="treg-help">{editing ? tx('Código {v0}. La edición no genera un registro nuevo.', { v0: editCode || 'asignado' }) : tx('El código correlativo se genera al registrar la tarea.')}</span>
          <div className="treg-footer-actions">
            <Link className="treg-btn" to={listPath}>{tx('Cancelar')}</Link>
            <button ref={previewBtn} type="button" className="treg-btn soft" onClick={() => setPreview(true)}>{tx('◉ Vista previa')}</button>
            <button type="submit" className="treg-btn primary" disabled={saving || loadingEdit || editBlocked}>{saving ? (editing ? tx('Guardando…') : tx('Registrando…')) : editing ? tx('✓ Guardar cambios') : tx('✓ Registrar tarea')}</button>
          </div>
        </div>
      </form>

      {askClear ? createPortal(
        <div className="treg-preview open" onClick={() => setAskClear(false)}>
          <section className="treg-confirm" role="dialog" aria-modal="true" aria-labelledby="treg-clear-title" onClick={(event) => event.stopPropagation()}>
            <h2 id="treg-clear-title">{tx('Limpiar formulario')}</h2>
            <p>{tx('Se perderán los datos no guardados.')}</p>
            <div>
              <button type="button" className="treg-btn" onClick={() => setAskClear(false)}>{tx('Seguir editando')}</button>
              <button type="button" className="treg-btn primary" onClick={resetForm}>{tx('Limpiar')}</button>
            </div>
          </section>
        </div>,
        document.body,
      ) : null}

      {preview ? createPortal(
        <div className="treg-preview open" onClick={closePreview}>
          <section ref={previewPanel} className="treg-modal" role="dialog" aria-modal="true" aria-labelledby="treg-preview-title" onClick={(event) => event.stopPropagation()}>
            <header className="treg-modal-head">
              <div>
                <div className="treg-kicker">{tx('GESTIÓN DE ACTIVIDADES')}</div>
                <h2 id="treg-preview-title">{tx('Vista previa de la tarea')}</h2>
                <p>{tx('Revisa la información completa antes de registrar la actividad.')}</p>
              </div>
              <button ref={previewClose} type="button" className="treg-close" aria-label={tx('Cerrar')} onClick={closePreview}>×</button>
            </header>
            <div className="treg-banner">
              <div className="treg-banner-icon" aria-hidden="true">✓</div>
              <div>
                <span>{tx('RESUMEN DE LA ACTIVIDAD')}</span>
                <strong>{specified(title, 'Tarea sin título')}</strong>
              </div>
              <div className="treg-banner-status">{tx('Prioridad')} {priorityLabel.toLowerCase()}</div>
            </div>
            <div className="treg-modal-body">
              <article className="treg-preview-card">
                <h3>{tx('Información general')}</h3>
                <div className="treg-preview-grid">
                  <div><span>{tx('Nombre de la tarea')}</span><b>{specified(title)}</b></div>
                  <div><span>{tx('Tipo de tarea')}</span><b>{typeLabel}</b></div>
                  <div><span>{tx('Empresa responsable')}</span><b>{companyName}</b></div>
                  <div><span>{tx('Cliente relacionado')}</span><b>{client ? `${client.displayName}${client.code ? ` · ${client.code}` : ''}${client.documentNumber ? ` · ${client.documentNumber}` : ''}` : tx('No asignado')}</b></div>
                  <div><span>{tx('Tarea predecesora')}</span><b>{predecessor ? `${predecessor.code} · ${predecessor.title}` : tx('Ninguna')}</b></div>
                  <div><span>{tx('Prioridad')}</span><b>{priorityLabel}</b></div>
                </div>
                <div className="treg-preview-text"><span>{tx('Descripción e instrucciones')}</span><p>{specified(description)}</p></div>
                <div className="treg-preview-text"><span>{tx('Resultado esperado')}</span><p>{specified(expectedResult)}</p></div>
              </article>
              <article className="treg-preview-card">
                <h3>{tx('Asignación de personal')}</h3>
                {assignees.length === 0 ? <div className="treg-preview-empty">{tx('No se ha asignado personal.')}</div> : (
                  <div className="treg-preview-list">
                    {assignees.map((item) => <div className="treg-preview-pill" key={item.id}><b>{item.name}</b><br />{item.role}{item.area ? ` · ${item.area}` : ''}{item.isPrimary ? tx(' · Principal') : ''}</div>)}
                  </div>
                )}
              </article>
              <article className="treg-preview-card">
                <h3>{tx('Planificación')}</h3>
                <div className="treg-preview-grid">
                  <div><span>{tx('Fecha de inicio')}</span><b>{formatDate(startDate)}</b></div>
                  <div><span>{tx('Fecha límite')}</span><b>{formatDate(dueDate)}</b></div>
                  <div><span>{tx('Estado inicial')}</span><b>{status === 'PENDING' ? tx('Pendiente') : tx('En ejecución')}</b></div>
                  <div><span>{tx('Prioridad')}</span><b>{priorityLabel}</b></div>
                  {status === 'IN_PROGRESS' ? <div><span>{tx('Avance inicial')}</span><b>{progress}%</b></div> : null}
                </div>
              </article>
              <article className="treg-preview-card">
                <h3>{tx('Control de ejecución')}</h3>
                <div className="treg-preview-text"><span>{tx('Checklist de verificación')}</span></div>
                {checklist.filter((item) => item.trim()).length === 0 ? <div className="treg-preview-empty">{tx('No se han agregado verificaciones.')}</div> : (
                  <div className="treg-preview-list">{checklist.filter((item) => item.trim()).map((item, index) => <div className="treg-preview-pill" key={`${item}-${index}`}>✓ {item}</div>)}</div>
                )}
                <div className="treg-preview-text"><span>{tx('Observaciones internas')}</span><p>{specified(internalNotes)}</p></div>
              </article>
              <article className="treg-preview-card wide">
                <h3>{tx('Evidencias fotográficas solicitadas')}</h3>
                <div className="treg-preview-photos">
                  {evidence.map((item) => <div className="treg-preview-pill" key={item.stage}>{tx(item.label)} · {item.count} {tx('fotografía')}{item.count === 1 ? '' : 's'}</div>)}
                </div>
              </article>
            </div>
            <footer className="treg-modal-foot">
              <span>{tx('Esta vista no registra ni modifica la tarea.')}</span>
              <div>
                <button type="button" className="treg-btn" onClick={closePreview}>{tx('Volver a editar')}</button>
                <button type="button" className="treg-btn primary" onClick={closePreview}>{tx('Continuar al registro →')}</button>
              </div>
            </footer>
          </section>
        </div>,
        document.body,
      ) : null}
    </Workspace>
  )
}
