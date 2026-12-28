import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './task-register.css'

type Priority = 'URGENT' | 'HIGH' | 'NORMAL' | 'LOW'
type Status = 'PENDING' | 'IN_PROGRESS'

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
  company?: { legalName?: string; tradeName?: string | null }
}

interface OrderHit { id: string; code: string; workType: string; status: string; customer?: { displayName: string } }
interface TaskHit { id: string; code: string; title: string; statusLabel: string; companyName: string; responsible: string }

const TASK_TYPES = [
  { value: 'INSTALLATION', label: 'Instalación' },
  { value: 'PREVENTIVE_MAINTENANCE', label: 'Mantenimiento preventivo' },
  { value: 'CORRECTIVE_MAINTENANCE', label: 'Mantenimiento correctivo' },
  { value: 'INCIDENT', label: 'Avería / incidencia' },
  { value: 'INSPECTION', label: 'Inspección técnica' },
  { value: 'ADMINISTRATIVE', label: 'Trabajo administrativo' },
  { value: 'OTHER', label: 'Otro' },
]

const EVIDENCE_DEFAULTS = [
  { stage: 'ARRIVAL', label: 'Llegada', count: 1 },
  { stage: 'INITIAL', label: 'Estado inicial', count: 1 },
  { stage: 'PROCESS', label: 'Durante el proceso', count: 3 },
  { stage: 'CLOSURE', label: 'Cierre', count: 2 },
]

function todayIso() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

function plusDays(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00`)
  date.setDate(date.getDate() + days)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

export function TaskRegisterPage() {
  const navigate = useNavigate()
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const companies = session?.companies ?? []
  const [companyId, setCompanyId] = useState(companies[0]?.companyId ?? '')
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
  const [order, setOrder] = useState<OrderHit | null>(null)
  const [orderQ, setOrderQ] = useState('')
  const [orderHits, setOrderHits] = useState<OrderHit[]>([])
  const [predecessor, setPredecessor] = useState<TaskHit | null>(null)
  const [predQ, setPredQ] = useState('')
  const [predHits, setPredHits] = useState<TaskHit[]>([])
  const [empQ, setEmpQ] = useState('')
  const [empHits, setEmpHits] = useState<EmployeeHit[]>([])
  const [assignees, setAssignees] = useState<Array<{ id: string; name: string; role: string; isPrimary: boolean }>>([])
  const [checklistOn, setChecklistOn] = useState(false)
  const [checklist, setChecklist] = useState<string[]>([''])
  const [evidence, setEvidence] = useState(EVIDENCE_DEFAULTS.map((item) => ({ ...item })))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState(false)
  const timers = useRef<Record<string, number>>({})

  useEffect(() => {
    if (!dueManual) setDueDate(plusDays(startDate, 2))
  }, [startDate, dueManual])

  useEffect(() => {
    searchClients(clientQ)
    return () => window.clearTimeout(timers.current.client)
  }, [clientQ, companyId])

  useEffect(() => {
    searchOrders(orderQ)
    return () => window.clearTimeout(timers.current.order)
  }, [orderQ, companyId])

  useEffect(() => {
    searchTasks(predQ)
    return () => window.clearTimeout(timers.current.pred)
  }, [predQ, companyId])

  useEffect(() => {
    searchEmployees(empQ)
    return () => window.clearTimeout(timers.current.emp)
  }, [empQ, companyId])

  function searchClients(query: string) {
    window.clearTimeout(timers.current.client)
    if (!query.trim() || !companyId) { setClientHits([]); return }
    timers.current.client = window.setTimeout(() => {
      void apiClient.getJson(`/api/v1/customers?companyId=${companyId}&q=${encodeURIComponent(query)}&page=1&pageSize=8`)
        .then((body) => {
          const items = Array.isArray((body as { items?: unknown })?.items) ? (body as { items: ClientHit[] }).items : Array.isArray(body) ? body as ClientHit[] : []
          setClientHits(items)
        })
        .catch(() => setClientHits([]))
    }, 250)
  }

  function searchOrders(query: string) {
    window.clearTimeout(timers.current.order)
    if (!companyId) { setOrderHits([]); return }
    timers.current.order = window.setTimeout(() => {
      void apiClient.getJson(`/api/v1/work-orders?companyId=${companyId}`)
        .then((body) => {
          const rows = Array.isArray(body) ? body as OrderHit[] : []
          const q = query.trim().toLowerCase()
          setOrderHits(rows.filter((row) => !q || `${row.code} ${row.customer?.displayName ?? ''}`.toLowerCase().includes(q)).slice(0, 8))
        })
        .catch(() => setOrderHits([]))
    }, 250)
  }

  function searchTasks(query: string) {
    window.clearTimeout(timers.current.pred)
    if (!query.trim()) { setPredHits([]); return }
    timers.current.pred = window.setTimeout(() => {
      const params = new URLSearchParams({ q: query })
      if (companyId) params.set('companyId', companyId)
      void apiClient.getJson(`/api/v1/tasks/search?${params}`)
        .then((body) => setPredHits(Array.isArray(body) ? body as TaskHit[] : []))
        .catch(() => setPredHits([]))
    }, 250)
  }

  function searchEmployees(query: string) {
    window.clearTimeout(timers.current.emp)
    if (!query.trim() || !companyId) { setEmpHits([]); return }
    timers.current.emp = window.setTimeout(() => {
      void apiClient.getJson(`/api/v1/employees?companyId=${companyId}&q=${encodeURIComponent(query)}&page=1&pageSize=8`)
        .then((body) => {
          const items = Array.isArray((body as { items?: unknown })?.items) ? (body as { items: EmployeeHit[] }).items : Array.isArray(body) ? body as EmployeeHit[] : []
          setEmpHits(items)
        })
        .catch(() => setEmpHits([]))
    }, 250)
  }

  function addAssignee(hit: EmployeeHit) {
    if (assignees.some((item) => item.id === hit.id)) return
    const name = `${hit.firstName} ${hit.lastName}`.trim()
    setAssignees((current) => [...current, { id: hit.id, name, role: hit.jobTitle || 'Técnico', isPrimary: current.length === 0 }])
    setEmpQ('')
    setEmpHits([])
  }

  function validate() {
    const next: Record<string, string> = {}
    if (!title.trim()) next.title = 'Obligatorio'
    if (!companyId) next.companyId = 'Obligatorio'
    if (!description.trim()) next.description = 'Obligatoria'
    if (!startDate) next.startDate = 'Obligatoria'
    if (!dueDate) next.dueDate = 'Obligatoria'
    if (startDate && dueDate && dueDate < startDate) next.dueDate = 'No puede ser anterior al inicio'
    if (checklistOn && checklist.some((item) => !item.trim())) next.checklist = 'Hay requisitos vacíos'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    setError(null)
    try {
      await apiClient.postJson('/api/v1/tasks', {
        companyId,
        title: title.trim(),
        taskType,
        description: description.trim(),
        expectedResult: expectedResult.trim() || undefined,
        internalNotes: internalNotes.trim() || undefined,
        customerId: client?.id ?? null,
        workOrderId: order?.id ?? null,
        predecessorTaskId: predecessor?.id ?? null,
        priority,
        status,
        progress: status === 'IN_PROGRESS' ? progress : 0,
        scheduledAt: `${startDate}T08:00:00-05:00`,
        dueAt: `${dueDate}T23:59:59-05:00`,
        assignees: assignees.map((item) => ({ employeeId: item.id, isPrimary: item.isPrimary })),
        checklist: { enabled: checklistOn, items: checklistOn ? checklist.map((item) => item.trim()).filter(Boolean) : [] },
        evidenceRequirements: evidence.map((item) => ({ stage: item.stage, requiredCount: item.count })),
      })
      navigate('/modulos/ordenes/tareas')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo registrar la tarea.')
    } finally {
      setSaving(false)
    }
  }

  function clearForm() {
    if (!window.confirm('¿Limpiar el formulario? Se perderán los datos no guardados.')) return
    setTitle(''); setDescription(''); setExpectedResult(''); setInternalNotes('')
    setPriority('NORMAL'); setStatus('PENDING'); setProgress(0)
    setStartDate(todayIso()); setDueDate(plusDays(todayIso(), 2)); setDueManual(false)
    setClient(null); setOrder(null); setPredecessor(null); setAssignees([])
    setChecklistOn(false); setChecklist(['']); setEvidence(EVIDENCE_DEFAULTS.map((item) => ({ ...item })))
    setErrors({}); setError(null)
  }

  const companyName = useMemo(
    () => companies.find((item) => item.companyId === companyId)?.tradeName
      || companies.find((item) => item.companyId === companyId)?.legalName
      || '—',
    [companies, companyId],
  )

  const housingUrl = client ? `/api/v1/customers/${client.id}/housing` : null
  const mapSrc = client?.latitude && client?.longitude
    ? `https://maps.google.com/maps?q=${client.latitude},${client.longitude}&z=16&output=embed`
    : client?.installationAddress
      ? `https://maps.google.com/maps?q=${encodeURIComponent(client.installationAddress)}&z=15&output=embed`
      : null

  return (
    <Workspace title="Tareas y órdenes de trabajo">
      <form className="treg" onSubmit={(event) => void submit(event)}>
        <header className="treg-head">
          <div>
            <div className="treg-eyebrow">Gestión de actividades</div>
            <h1>Registrar nueva tarea</h1>
            <p>Define la actividad, asigna al personal responsable y establece su planificación.</p>
          </div>
          <div className="treg-actions">
            <Link className="treg-btn" to="/modulos/ordenes/tareas">Volver a tareas</Link>
            <button type="button" className="treg-btn" onClick={clearForm}>Limpiar formulario</button>
          </div>
        </header>

        {error ? <div className="treg-alert" role="alert">{error}</div> : null}

        <section className="treg-panel">
          <div className="treg-panel-head"><div className="treg-step">01</div><div><h2>Información general</h2><p>Identifica la actividad y el contexto en el que debe ejecutarse.</p></div></div>
          <div className="treg-panel-body">
            <div className="treg-grid">
              <div className="treg-field full">
                <label>Nombre de la tarea <span className="treg-req">*</span></label>
                <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ej. Instalación de servicio de internet – cliente corporativo" maxLength={200} />
                {errors.title ? <span className="treg-error">{errors.title}</span> : null}
              </div>
              <div className="treg-field">
                <label>Tipo de tarea <span className="treg-req">*</span></label>
                <select value={taskType} onChange={(event) => setTaskType(event.target.value)}>
                  {TASK_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </div>
              <div className="treg-field">
                <label>Empresa responsable <span className="treg-req">*</span></label>
                <select value={companyId} onChange={(event) => { setCompanyId(event.target.value); setClient(null); setOrder(null); setAssignees([]) }}>
                  {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.tradeName || company.legalName}</option>)}
                </select>
              </div>
              <div className="treg-field full">
                <label>Cliente relacionado</label>
                <div className="treg-search">
                  <span>⌕</span>
                  <input value={clientQ} onChange={(event) => setClientQ(event.target.value)} placeholder="Buscar cliente por nombre, código o documento..." />
                  {clientHits.length > 0 ? (
                    <div className="treg-suggestions">
                      {clientHits.map((hit) => (
                        <button type="button" className="treg-suggestion" key={hit.id} onClick={() => { setClient(hit); setClientQ(''); setClientHits([]) }}>
                          <div><b>{hit.displayName}</b><div className="treg-help">{hit.code} · {hit.documentNumber}</div></div>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                {client ? (
                  <div className="treg-client">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <div><b style={{ fontSize: 12, color: '#29465a' }}>{client.displayName}</b><div className="treg-help">{client.code} · {client.isActive === false ? 'Inactivo' : 'Activo'}</div></div>
                      <button type="button" className="treg-link" onClick={() => setClient(null)}>Quitar</button>
                    </div>
                    <div className="treg-client-layout" style={{ marginTop: 10 }}>
                      <div className="treg-photo">
                        {client.hasHousingImage && housingUrl ? <img src={housingUrl} alt="Fachada del cliente" /> : 'Sin imagen registrada'}
                      </div>
                      <div className="treg-map">
                        {mapSrc ? <iframe title="Mapa del cliente" src={mapSrc} loading="lazy" /> : <div style={{ padding: 12, fontSize: 10, color: '#84949e' }}>Ubicación no registrada</div>}
                      </div>
                    </div>
                    <div className="treg-client-data">
                      <div>Documento<b>{client.documentNumber || '—'}</b></div>
                      <div>Teléfono<b>{client.phone || '—'}</b></div>
                      <div>Correo<b>{client.email || '—'}</b></div>
                      <div>Dirección<b>{client.installationAddress || '—'}</b></div>
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="treg-field">
                <label>Orden de trabajo vinculada</label>
                <div className="treg-search">
                  <span>⌕</span>
                  <input value={orderQ} onChange={(event) => setOrderQ(event.target.value)} placeholder="Buscar orden por código o cliente..." />
                  {orderHits.length > 0 && !order ? (
                    <div className="treg-suggestions">
                      {orderHits.map((hit) => (
                        <button type="button" className="treg-suggestion" key={hit.id} onClick={() => { setOrder(hit); setOrderQ(''); setOrderHits([]) }}>
                          <div><b>{hit.code}</b><div className="treg-help">{hit.workType} · {hit.status} · {hit.customer?.displayName ?? '—'}</div></div>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                {order ? (
                  <div className="treg-selected">
                    <div><b>{order.code}</b><small>{order.workType} · {order.status} · {order.customer?.displayName ?? '—'}</small></div>
                    <button type="button" onClick={() => setOrder(null)}>Quitar</button>
                  </div>
                ) : null}
              </div>
              <div className="treg-field">
                <label>Tarea predecesora / dependencia</label>
                <span className="treg-help">Opcional · Solo si esta tarea debe esperar a otra.</span>
                <div className="treg-search">
                  <span>⌕</span>
                  <input value={predQ} onChange={(event) => setPredQ(event.target.value)} placeholder="Buscar por código o nombre..." />
                  {predHits.length > 0 && !predecessor ? (
                    <div className="treg-suggestions">
                      {predHits.map((hit) => (
                        <button type="button" className="treg-suggestion" key={hit.id} onClick={() => { setPredecessor(hit); setPredQ(''); setPredHits([]) }}>
                          <div><b>{hit.code}</b><div className="treg-help">{hit.title} · {hit.statusLabel}</div></div>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                {predecessor ? (
                  <div className="treg-selected">
                    <div><b>{predecessor.code}</b><small>{predecessor.title} · {predecessor.companyName} · {predecessor.responsible}</small></div>
                    <button type="button" onClick={() => setPredecessor(null)}>Quitar</button>
                  </div>
                ) : null}
              </div>
              <div className="treg-field">
                <label>Descripción e instrucciones <span className="treg-req">*</span></label>
                <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe el trabajo, las condiciones y las indicaciones que debe conocer el técnico..." />
                {errors.description ? <span className="treg-error">{errors.description}</span> : null}
              </div>
              <div className="treg-field">
                <label>Resultado esperado</label>
                <textarea value={expectedResult} onChange={(event) => setExpectedResult(event.target.value)} placeholder="Ej. Servicio restablecido y validado con el cliente" />
              </div>
            </div>
          </div>
        </section>

        <section className="treg-panel">
          <div className="treg-panel-head"><div className="treg-step">02</div><div><h2>Asignación de personal</h2><p>Busca y agrega uno o varios trabajadores responsables de ejecutar la tarea.</p></div></div>
          <div className="treg-panel-body">
            <div className="treg-field full">
              <label>Buscar trabajador</label>
              <div className="treg-search">
              <span>⌕</span>
              <input value={empQ} onChange={(event) => setEmpQ(event.target.value)} placeholder="Buscar trabajador por nombre o cargo..." />
              {empHits.length > 0 ? (
                <div className="treg-suggestions">
                  {empHits.map((hit) => (
                    <button type="button" className="treg-suggestion" key={hit.id} onClick={() => addAssignee(hit)}>
                      <div className="treg-avatar">{`${hit.firstName[0] ?? ''}${hit.lastName[0] ?? ''}`.toUpperCase()}</div>
                      <div><b>{hit.firstName} {hit.lastName}</b><div className="treg-help">{hit.jobTitle || 'Sin cargo'} · {hit.company?.tradeName || hit.company?.legalName || '—'}</div></div>
                    </button>
                  ))}
                </div>
              ) : null}
              </div>
            </div>
            <div className="treg-people">
              {assignees.length === 0 ? <div className="treg-people-empty"><strong>Sin personal asignado</strong>Busca y agrega uno o varios trabajadores.</div> : null}
              {assignees.map((item) => (
                <div className={`treg-person ${item.isPrimary ? 'primary' : ''}`} key={item.id}>
                  <div className="treg-avatar">{item.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ fontSize: 10, color: '#385367' }}>{item.name}</b>
                    <div className="treg-help">{item.role}{item.isPrimary ? ' · Principal' : ''}</div>
                  </div>
                  <div style={{ display: 'grid', gap: 3 }}>
                    {!item.isPrimary ? <button type="button" className="treg-link" style={{ color: '#16899a' }} onClick={() => setAssignees((rows) => rows.map((row) => ({ ...row, isPrimary: row.id === item.id })))}>Principal</button> : null}
                    <button type="button" className="treg-link" onClick={() => setAssignees((rows) => {
                      const next = rows.filter((row) => row.id !== item.id)
                      if (next.length && !next.some((row) => row.isPrimary)) next[0]!.isPrimary = true
                      return next
                    })}>Quitar</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="treg-panel">
          <div className="treg-panel-head"><div className="treg-step">03</div><div><h2>Planificación y prioridad</h2><p>Define plazos, prioridad y estado inicial de la actividad.</p></div></div>
          <div className="treg-panel-body">
            <div className="treg-grid">
              <div className="treg-field">
                <label>Fecha de inicio <span className="treg-req">*</span></label>
                <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
              </div>
              <div className="treg-field">
                <label>Fecha límite <span className="treg-req">*</span></label>
                <input type="date" value={dueDate} onChange={(event) => { setDueDate(event.target.value); setDueManual(true) }} />
                {errors.dueDate ? <span className="treg-error">{errors.dueDate}</span> : <span className="treg-help">Por defecto, dos días después del inicio.</span>}
              </div>
              <div className="treg-field">
                <label>Prioridad</label>
                <div className="treg-priority">
                  {([['URGENT', 'Urgente', 'urgent'], ['HIGH', 'Alta', 'high'], ['NORMAL', 'Normal', 'normal'], ['LOW', 'Baja', 'low']] as const).map(([value, label, tone]) => (
                    <button type="button" key={value} className={priority === value ? `active ${tone}` : ''} onClick={() => setPriority(value)}>{label}</button>
                  ))}
                </div>
              </div>
              <div className={`treg-field ${status === 'IN_PROGRESS' ? 'treg-span-3' : 'treg-span-6'}`}>
                <label>Estado inicial</label>
                <select value={status} onChange={(event) => setStatus(event.target.value as Status)}>
                  <option value="PENDING">Pendiente</option>
                  <option value="IN_PROGRESS">En ejecución</option>
                </select>
              </div>
              {status === 'IN_PROGRESS' ? (
                <div className="treg-field treg-span-3">
                  <label>Porcentaje inicial de avance</label>
                  <input type="number" min={0} max={100} value={progress} onChange={(event) => setProgress(Number(event.target.value) || 0)} />
                </div>
              ) : null}
            </div>
          </div>
        </section>

        <section className="treg-panel">
          <div className="treg-panel-head">
            <div className="treg-step">04</div>
            <div style={{ flex: 1 }}>
              <h2>Control de ejecución</h2>
              <p>Agrega verificaciones que deberán cumplirse durante o al finalizar la actividad.</p>
            </div>
            <label className="treg-check-toggle">
              <input type="checkbox" checked={checklistOn} onChange={(event) => {
                if (!event.target.checked && checklist.some((item) => item.trim())) {
                  if (!window.confirm('¿Descartar los requisitos del checklist?')) return
                }
                setChecklistOn(event.target.checked)
                if (event.target.checked && checklist.length === 0) setChecklist([''])
              }} />
              Agregar checklist
            </label>
          </div>
          <div className="treg-panel-body">
            {checklistOn ? (
              <div className="treg-check" style={{ marginBottom: 14 }}>
                {checklist.map((item, index) => (
                  <div className="treg-check-item" key={index}>
                    <span className="treg-help">{String(index + 1).padStart(2, '0')}</span>
                    <input value={item} onChange={(event) => setChecklist((rows) => rows.map((row, i) => i === index ? event.target.value : row))} placeholder="Requisito de verificación" />
                    <button type="button" className="treg-link" onClick={() => setChecklist((rows) => rows.filter((_, i) => i !== index))}>✕</button>
                  </div>
                ))}
                <button type="button" className="treg-btn" style={{ width: '100%', borderRadius: 0, border: 0, background: '#f3f9fa', color: '#168393' }} onClick={() => setChecklist((rows) => [...rows, ''])}>＋ Agregar requisito</button>
                {errors.checklist ? <span className="treg-error" style={{ display: 'block', padding: 8 }}>{errors.checklist}</span> : null}
              </div>
            ) : null}
            <div className="treg-field full treg-notes">
              <label>Observaciones internas</label>
              <textarea value={internalNotes} onChange={(event) => setInternalNotes(event.target.value)} placeholder="Notas para coordinación o supervisión..." />
            </div>
            <div className="treg-evidence">
              {evidence.map((item, index) => (
                <div className="treg-ev" key={item.stage}>
                  <b style={{ fontSize: 10, color: '#3a586b' }}>{item.label}</b>
                  <small className="treg-help" style={{ display: 'block', marginTop: 4 }}>Fotografías solicitadas en esta etapa</small>
                  <div className="treg-qty">
                    <button type="button" onClick={() => setEvidence((rows) => rows.map((row, i) => i === index ? { ...row, count: Math.max(0, row.count - 1) } : row))}>−</button>
                    <strong>{item.count}</strong>
                    <button type="button" onClick={() => setEvidence((rows) => rows.map((row, i) => i === index ? { ...row, count: Math.min(20, row.count + 1) } : row))}>＋</button>
                    <span>fotografías</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="treg-footer">
          <span className="treg-help">El código correlativo se genera al registrar la tarea.</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="treg-btn" to="/modulos/ordenes/tareas">Cancelar</Link>
            <button type="button" className="treg-btn" onClick={() => { if (validate()) setPreview(true) }}>Ver tarea</button>
            <button type="submit" className="treg-btn primary" disabled={saving}>{saving ? 'Registrando…' : 'Registrar tarea'}</button>
          </div>
        </div>
      </form>

      <div className={`treg-preview ${preview ? 'open' : ''}`}>
        <div className="treg-modal">
          <div className="treg-modal-head">
            <div>
              <div className="treg-eyebrow">Nueva tarea · Borrador</div>
              <h2>{title || 'Sin título'}</h2>
              <small className="treg-help">{TASK_TYPES.find((item) => item.value === taskType)?.label} · {companyName} · Código generado al registrar</small>
            </div>
            <button type="button" className="treg-btn" onClick={() => setPreview(false)}>✕</button>
          </div>
          <div className="treg-modal-body">
            <div className="treg-modal-grid">
              <div className="treg-info"><small>Empresa</small><b>{companyName}</b></div>
              <div className="treg-info"><small>Estado / prioridad</small><b>{status === 'PENDING' ? 'Pendiente' : 'En ejecución'} · {priority}</b></div>
              <div className="treg-info"><small>Inicio</small><b>{startDate}</b></div>
              <div className="treg-info"><small>Fecha límite</small><b>{dueDate}</b></div>
              <div className="treg-info"><small>Cliente</small><b>{client?.displayName || 'No se ha vinculado un cliente a esta tarea'}</b></div>
              <div className="treg-info"><small>Orden vinculada</small><b>{order?.code || 'Sin orden'}</b></div>
              <div className="treg-info"><small>Dependencia</small><b>{predecessor ? `${predecessor.code} · ${predecessor.title}` : 'Sin dependencia'}</b></div>
              <div className="treg-info"><small>Personal</small><b>{assignees.length ? assignees.map((item) => `${item.name}${item.isPrimary ? ' (principal)' : ''}`).join(', ') : 'Sin asignar'}</b></div>
              <div className="treg-info" style={{ gridColumn: '1/-1' }}><small>Descripción</small><b>{description || 'No se ha registrado'}</b></div>
              <div className="treg-info" style={{ gridColumn: '1/-1' }}><small>Resultado esperado</small><b>{expectedResult || 'No se ha definido un resultado esperado'}</b></div>
              <div className="treg-info" style={{ gridColumn: '1/-1' }}><small>Checklist</small><b>{checklistOn ? checklist.filter(Boolean).join('\n') || 'Activo sin ítems' : 'Desactivado'}</b></div>
              <div className="treg-info" style={{ gridColumn: '1/-1' }}><small>Evidencias</small><b>{evidence.map((item) => `${item.label}: ${item.count}`).join(' · ')}</b></div>
            </div>
          </div>
          <div className="treg-modal-foot">
            <button type="button" className="treg-btn" onClick={() => setPreview(false)}>Cerrar vista previa</button>
          </div>
        </div>
      </div>
    </Workspace>
  )
}
