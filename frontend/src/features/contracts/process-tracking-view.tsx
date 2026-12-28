import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { formatDate } from './types.ts'
import { ProcessFlowPicker, type ProcessFlow as FlowHit } from './process-flow-picker.tsx'
import './process-tracking.css'

interface CompanyOption {
  companyId: string
  legalName: string
  tradeName?: string | null
}

interface ProcessCard {
  id: string
  code: string
  visualStatus: string
  visualStatusLabel: string
  counterpartyName: string
  counterpartyTypeLabel: string
  documentNumber: string
  flow: { id: string; name: string; stagesCount: number }
  currentStageName: string
  currentStageNumber: number
  stagesTotal: number
  progressPercent: number
  currentOwner: string
  nextDueAt: string | null
  startDate: string | null
  nextAction: string | null
}

interface ProcessDetail extends ProcessCard {
  general: {
    code: string
    visualStatusLabel: string
    companyName: string
    counterpartyName: string
    counterpartyTypeLabel: string
    documentNumber: string
    contactName: string | null
    contactEmail: string | null
    contactPhone: string | null
    objectDescription: string
    initialNotes: string | null
    priorityLabel: string
    createdByName: string
    createdAt: string
  }
  flow: ProcessCard['flow'] & {
    code: string | null
    versionNumber: number
    statusAtLink: string
    linkedAt: string
    stagesTotal: number
    blocksCount: number
    completed: number
    pending: number
    inProgress: number
  }
  progress: {
    currentStageName: string
    currentStageNumber: number
    stagesTotal: number
    percent: number
    startDate: string | null
    currentDueAt: string | null
    remainingLabel: string
    currentOwner: string
    nextAction: string | null
  }
  stages: Array<{
    id: string
    sequence: number
    name: string
    status: string
    statusLabel: string
    owners: string
    startedAt: string | null
    dueAt: string | null
    completedAt: string | null
    current: boolean
  }>
  owners: {
    initial: Array<{ id: string; name: string; jobTitle: string | null; area: string | null }>
    current: Array<{ id: string; name: string; jobTitle: string | null; area: string | null }>
    participants: Array<{ id: string; name: string; jobTitle: string | null; area: string | null }>
  }
  dates: {
    createdAt: string
    startDate: string | null
    currentStageStartedAt: string | null
    nextDueAt: string | null
    updatedAt: string
    completedAt: string | null
  }
  activity: Array<{ id: string; action: string; userName: string; createdAt: string }>
}

interface StaffHit {
  id: string
  name: string
  jobTitle: string
  area: string | null
}

interface CounterpartHit {
  id: string
  name: string
  documentNumber: string
  contactName: string | null
  email: string | null
  phone: string | null
  counterpartyType: string
}

const EMPTY_FORM = {
  companyId: '',
  counterpartyType: 'COMPANY',
  counterpartyName: '',
  documentNumber: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  objectDescription: '',
  initialNotes: '',
  priority: 'NORMAL',
  startDate: new Date().toISOString().slice(0, 10),
  flowTemplateId: '',
  flowTemplateVersionId: '',
}

function shown(value: string | null | undefined) {
  return value?.trim() ? value : 'No registrado'
}

function dateTime(value: string | null | undefined) {
  if (!value) return 'No registrado'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return formatDate(value)
  return date.toLocaleString('es-PE')
}

export function ProcessTrackingView({
  companies,
  canManage,
  tabs,
}: {
  companies: CompanyOption[]
  canManage: boolean
  tabs: ReactNode
}) {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [flowId, setFlowId] = useState('')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<ProcessCard[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [kpis, setKpis] = useState({ active: 0, waitingAction: 0, delayed: 0, readyToFormalize: 0 })
  const [flows, setFlows] = useState<Array<{ id: string; name: string }>>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [detail, setDetail] = useState<ProcessDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const listRef = useRef<HTMLDivElement | null>(null)
  const scrollTop = useRef(0)
  const navigate = useNavigate()

  const queryString = useMemo(() => {
    const params = new URLSearchParams()
    if (q.trim()) params.set('q', q.trim())
    if (status) params.set('status', status)
    if (flowId) params.set('flowTemplateId', flowId)
    params.set('page', String(page))
    params.set('pageSize', '12')
    return params.toString()
  }, [q, status, flowId, page])

  async function reload() {
    setLoading(true)
    setError(null)
    try {
      const [listBody, summaryBody] = await Promise.all([
        apiClient.getJson(`/api/v1/contractual-processes?${queryString}`),
        apiClient.getJson('/api/v1/contractual-processes/summary'),
      ])
      if (listBody && typeof listBody === 'object' && Array.isArray((listBody as { items?: unknown }).items)) {
        const body = listBody as { items: ProcessCard[]; pagination: { total: number; totalPages: number } }
        setRows(body.items)
        setTotal(body.pagination.total)
        setTotalPages(body.pagination.totalPages)
      }
      if (summaryBody && typeof summaryBody === 'object' && 'kpis' in summaryBody) {
        const body = summaryBody as { kpis: typeof kpis; flows: Array<{ id: string; name: string }> }
        setKpis(body.kpis)
        setFlows(body.flows ?? [])
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudieron cargar los procesos contractuales.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void reload()
  }, [queryString])

  useEffect(() => {
    if (!detailId) {
      setDetail(null)
      return
    }
    setDetailLoading(true)
    void apiClient.getJson(`/api/v1/contractual-processes/${detailId}`)
      .then((body) => setDetail(body as ProcessDetail))
      .catch((caught) => setError(caught instanceof ApiError ? caught.message : 'No se pudo cargar el detalle del proceso.'))
      .finally(() => setDetailLoading(false))
  }, [detailId])

  useEffect(() => {
    if (!detailId) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') closeDetail()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [detailId])

  function clearFilters() {
    setQ('')
    setStatus('')
    setFlowId('')
    setPage(1)
  }

  function openDetail(id: string) {
    scrollTop.current = window.scrollY
    setDetailId(id)
  }

  function closeDetail() {
    setDetailId(null)
    window.setTimeout(() => window.scrollTo({ top: scrollTop.current }), 0)
  }

  function openFollowUp(process: { id: string; code: string }) {
    closeDetail()
    navigate(`/modulos/contratos/procesos/${process.id}/expediente`)
  }

  const filteredEmpty = !loading && rows.length === 0 && Boolean(q || status || flowId)
  const noneRegistered = !loading && rows.length === 0 && !q && !status && !flowId && !error

  return (
    <div className="trk-page" ref={listRef}>
      <div className="ctr-heading">
        <div className="ctr-heading-main">
          <div className="ctr-eyebrow">GESTIÓN CONTRACTUAL</div>
          <h1>Contratos</h1>
          <p>Administra los contratos formalizados, los procesos previos y los flujos de trabajo contractuales.</p>
          {tabs}
        </div>
      </div>

      <div className="trk-subhead">
        <div>
          <h2>Procesos contractuales</h2>
          <p>Gestiona negociaciones y trámites precontractuales. Al completar el flujo, el proceso podrá convertirse en un contrato formal.</p>
        </div>
        {canManage ? (
          <button type="button" className="ctr-btn primary" onClick={() => setFormOpen(true)}>＋ Nuevo proceso contractual</button>
        ) : null}
      </div>

      <section className="trk-kpis">
        <article className="trk-kpi"><label>Procesos activos</label><strong>{kpis.active}</strong><small>En seguimiento actualmente</small><i>◷</i></article>
        <article className="trk-kpi"><label>Esperando acción</label><strong>{kpis.waitingAction}</strong><small>Requieren intervención del responsable</small><i>!</i></article>
        <article className="trk-kpi"><label>Con retraso</label><strong>{kpis.delayed}</strong><small>Fuera del plazo de su etapa</small><i>↗</i></article>
        <article className="trk-kpi"><label>Listos para formalizar</label><strong>{kpis.readyToFormalize}</strong><small>Flujo completado, falta registrar contrato</small><i>✓</i></article>
      </section>

      <section className="trk-filters">
        <div className="trk-search">
          <span>⌕</span>
          <input className="trk-control" value={q} onChange={(event) => { setQ(event.target.value); setPage(1) }} placeholder="Buscar por código, contraparte o RUC/DNI..." />
        </div>
        <select className="trk-control" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
          <option value="">Todos</option>
          <option value="IN_PROGRESS">En proceso</option>
          <option value="PENDING_ACTION">Pendiente de acción</option>
          <option value="DELAYED">Con retraso</option>
          <option value="READY_TO_FORMALIZE">Listo para formalizar</option>
        </select>
        <select className="trk-control" value={flowId} onChange={(event) => { setFlowId(event.target.value); setPage(1) }}>
          <option value="">Todos los flujos</option>
          {flows.map((flow) => <option key={flow.id} value={flow.id}>{flow.name}</option>)}
        </select>
        <button type="button" className="ctr-btn trk-clear" onClick={clearFilters}>Limpiar filtros</button>
      </section>

      {error ? (
        <div className="trk-error">
          <strong>No se pudieron consultar los procesos</strong>
          <p>{error}</p>
          <button type="button" className="ctr-btn" onClick={() => void reload()}>Reintentar</button>
        </div>
      ) : null}

      {loading ? (
        <div className="trk-cards">{[1, 2, 3, 4].map((item) => <div className="trk-skel" key={item} />)}</div>
      ) : noneRegistered ? (
        <div className="trk-empty">
          <strong>No hay procesos contractuales registrados</strong>
          <p>Cree el primer proceso precontractual para iniciar el seguimiento.</p>
          {canManage ? <button type="button" className="ctr-btn primary" onClick={() => setFormOpen(true)}>Crear primer proceso</button> : null}
        </div>
      ) : filteredEmpty ? (
        <div className="trk-empty">
          <strong>No se encontraron procesos contractuales con los filtros aplicados</strong>
          <button type="button" className="ctr-btn" onClick={clearFilters}>Limpiar filtros</button>
        </div>
      ) : (
        <section className="trk-cards">
          {rows.map((row) => (
            <article className="trk-card" key={row.id}>
              <div className="trk-top">
                <div>
                  <div className="trk-code">PROCESO {row.code}</div>
                  <div className="trk-title">{row.counterpartyName}</div>
                  <div className="trk-sub">{row.documentNumber} · {row.counterpartyTypeLabel}</div>
                </div>
                <span className={`trk-pill ${row.visualStatus}`}>{row.visualStatusLabel}</span>
              </div>
              <div className="trk-flow">
                <div><label>FLUJO VINCULADO</label><b>{row.flow.name}</b></div>
                <span>{row.flow.stagesCount} etapas configuradas</span>
              </div>
              <div className="trk-stage">
                <div className="trk-stage-line">
                  <b>Etapa actual: {row.currentStageName}</b>
                  <span>{row.currentStageNumber} de {row.stagesTotal} · {row.progressPercent}%</span>
                </div>
                <div className="trk-bar"><i style={{ width: `${row.progressPercent}%` }} /></div>
              </div>
              <div className="trk-meta">
                <div><label>Responsable actual</label><b>{row.currentOwner || 'Por asignar'}</b></div>
                <div><label>Próximo vencimiento</label><b>{row.nextDueAt ? formatDate(row.nextDueAt) : 'No registrado'}</b></div>
                <div><label>Inicio del proceso</label><b>{formatDate(row.startDate)}</b></div>
              </div>
              <div className="trk-bottom">
                <span className="trk-next">{row.nextAction ? <>Próxima acción: <b>{row.nextAction}</b></> : 'Sin acción pendiente'}</span>
                <div className="trk-actions">
                  <button type="button" className="ctr-btn" onClick={() => openDetail(row.id)}>ⓘ Detalle</button>
                  <button type="button" className="ctr-btn primary" onClick={() => openFollowUp(row)}>↗ Seguimiento</button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {!loading && rows.length > 0 ? (
        <div className="trk-pager">
          <span>{total} procesos · página {page} de {totalPages}</span>
          <div className="trk-actions">
            <button type="button" className="ctr-btn" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Anterior</button>
            <button type="button" className="ctr-btn" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)}>Siguiente</button>
          </div>
        </div>
      ) : null}

      {detailId ? (
        <div className="trk-drawer-back" onClick={closeDetail}>
          <aside className="trk-drawer" role="dialog" aria-modal="true" aria-labelledby="trk-detail-title" onClick={(event) => event.stopPropagation()}>
            <div className="trk-drawer-head">
              <div>
                <div className="ctr-eyebrow">DETALLE DEL PROCESO PRECONTRACTUAL</div>
                <h2 id="trk-detail-title">{detail ? `${detail.code} · ${detail.counterpartyName}` : 'Cargando expediente…'}</h2>
                <p>{detail ? `${detail.documentNumber} · ${detail.counterpartyTypeLabel}` : 'Consultando el proceso seleccionado.'}</p>
                {detail ? <span className={`trk-pill ${detail.visualStatus}`}>{detail.visualStatusLabel}</span> : null}
              </div>
              <button type="button" className="ctr-btn" onClick={closeDetail} aria-label="Cerrar detalle">×</button>
            </div>
            <div className="trk-drawer-body">
              {detailLoading || !detail ? <p>Cargando detalle…</p> : (
                <>
                  <section className="trk-section">
                    <h3>Información general del proceso</h3>
                    <div className="trk-grid">
                      <Field label="Código del proceso" value={detail.general.code} />
                      <Field label="Estado precontractual" value={detail.general.visualStatusLabel} />
                      <Field label="Empresa de COTAS responsable" value={detail.general.companyName} />
                      <Field label="Contraparte" value={detail.general.counterpartyName} />
                      <Field label="Tipo de contraparte" value={detail.general.counterpartyTypeLabel} />
                      <Field label="RUC/DNI" value={detail.general.documentNumber} />
                      <Field label="Representante o contacto" value={shown(detail.general.contactName)} />
                      <Field label="Correo de contacto" value={shown(detail.general.contactEmail)} />
                      <Field label="Teléfono de contacto" value={shown(detail.general.contactPhone)} />
                      <Field label="Objeto o motivo del proceso" value={detail.general.objectDescription} />
                      <Field label="Descripción u observaciones iniciales" value={shown(detail.general.initialNotes)} />
                      <Field label="Prioridad" value={detail.general.priorityLabel} />
                      <Field label="Usuario que registró el proceso" value={shown(detail.general.createdByName)} />
                      <Field label="Fecha y hora de creación" value={dateTime(detail.general.createdAt)} />
                    </div>
                  </section>
                  <section className="trk-section">
                    <h3>Flujo contractual vinculado</h3>
                    <div className="trk-grid">
                      <Field label="Nombre del flujo" value={detail.flow.name} />
                      <Field label="Código del flujo" value={shown(detail.flow.code)} />
                      <Field label="Versión vinculada" value={`v${detail.flow.versionNumber}`} />
                      <Field label="Estado al vincular" value={detail.flow.statusAtLink} />
                      <Field label="Fecha de vinculación" value={dateTime(detail.flow.linkedAt)} />
                      <Field label="Cantidad total de etapas" value={String(detail.flow.stagesTotal)} />
                      <Field label="Bloques configurados" value={String(detail.flow.blocksCount)} />
                      <Field label="Etapas completadas" value={String(detail.flow.completed)} />
                      <Field label="Etapas pendientes" value={String(detail.flow.pending)} />
                      <Field label="Etapas en curso" value={String(detail.flow.inProgress)} />
                    </div>
                  </section>
                  <section className="trk-section">
                    <h3>Avance general</h3>
                    <div className="trk-grid">
                      <Field label="Etapa actual" value={detail.progress.currentStageName} />
                      <Field label="Número de etapa" value={`${detail.progress.currentStageNumber} de ${detail.progress.stagesTotal}`} />
                      <Field label="Porcentaje de avance" value={`${detail.progress.percent}%`} />
                      <Field label="Fecha de inicio" value={formatDate(detail.progress.startDate)} />
                      <Field label="Vencimiento de la etapa actual" value={detail.progress.currentDueAt ? formatDate(detail.progress.currentDueAt) : 'No registrado'} />
                      <Field label="Días restantes o de retraso" value={detail.progress.remainingLabel} />
                      <Field label="Responsable actual" value={detail.progress.currentOwner || 'Por asignar'} />
                      <Field label="Próxima acción pendiente" value={shown(detail.progress.nextAction)} />
                    </div>
                    <div className="trk-bar" style={{ marginTop: 12 }}><i style={{ width: `${detail.progress.percent}%` }} /></div>
                  </section>
                  <section className="trk-section">
                    <h3>Etapas del flujo</h3>
                    {detail.stages.length === 0 ? <p className="trk-hint">Este proceso aún no tiene etapas iniciadas.</p> : detail.stages.map((stage) => (
                      <div className={`trk-stage-item ${stage.current ? 'current' : ''} ${stage.status === 'COMPLETED' ? 'done' : ''}`} key={stage.id}>
                        <div className="trk-num">{stage.sequence}</div>
                        <div>
                          <b>{stage.sequence}. {stage.name}</b>
                          <small>{stage.owners} · Inicio {stage.startedAt ? formatDate(stage.startedAt) : 'No registrado'} · Límite {stage.dueAt ? formatDate(stage.dueAt) : 'No registrado'}{stage.completedAt ? ` · Fin ${formatDate(stage.completedAt)}` : ''}</small>
                        </div>
                        <span>{stage.statusLabel}</span>
                      </div>
                    ))}
                  </section>
                  <section className="trk-section">
                    <h3>Responsables</h3>
                    <div className="trk-grid">
                      <Field label="Responsables iniciales" value={detail.owners.initial.map((item) => item.name).join(', ') || 'No registrado'} />
                      <Field label="Responsable actual" value={detail.owners.current.map((item) => item.name).join(', ') || 'Por asignar'} />
                      <Field label="Participantes asignados" value={detail.owners.participants.map((item) => item.name).join(', ') || 'No registrado'} />
                      <Field label="Área o cargo" value={detail.owners.initial.map((item) => [item.area, item.jobTitle].filter(Boolean).join(' · ')).filter(Boolean).join('; ') || 'No especificado'} />
                    </div>
                  </section>
                  <section className="trk-section">
                    <h3>Fechas e hitos</h3>
                    <div className="trk-grid">
                      <Field label="Fecha de creación" value={dateTime(detail.dates.createdAt)} />
                      <Field label="Fecha de inicio del proceso" value={formatDate(detail.dates.startDate)} />
                      <Field label="Inicio de la etapa actual" value={detail.dates.currentStageStartedAt ? dateTime(detail.dates.currentStageStartedAt) : 'No registrado'} />
                      <Field label="Próximo vencimiento" value={detail.dates.nextDueAt ? formatDate(detail.dates.nextDueAt) : 'No registrado'} />
                      <Field label="Última actualización" value={dateTime(detail.dates.updatedAt)} />
                      <Field label="Fecha de finalización" value={detail.dates.completedAt ? dateTime(detail.dates.completedAt) : 'No registrado'} />
                    </div>
                  </section>
                  <section className="trk-section">
                    <h3>Actividad reciente</h3>
                    {detail.activity.length === 0 ? <p className="trk-hint">Aún no hay eventos registrados para este expediente.</p> : detail.activity.map((event) => (
                      <div className="trk-event" key={event.id}>
                        <b>{event.action}</b>
                        <small>{event.userName} · {dateTime(event.createdAt)}</small>
                      </div>
                    ))}
                  </section>
                </>
              )}
            </div>
            <div className="trk-drawer-foot">
              <button type="button" className="ctr-btn" onClick={closeDetail}>Cerrar</button>
              <button type="button" className="ctr-btn primary" onClick={() => detail && openFollowUp(detail)}>Abrir seguimiento</button>
            </div>
          </aside>
        </div>
      ) : null}

      {formOpen ? (
        <ProcessCreateModal
          companies={companies}
          onClose={() => setFormOpen(false)}
          onCreated={() => { setFormOpen(false); void reload() }}
        />
      ) : null}
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="trk-field">
      <label>{label}</label>
      <b>{value}</b>
    </div>
  )
}

function ProcessCreateModal({
  companies,
  onClose,
  onCreated,
}: {
  companies: CompanyOption[]
  onClose: () => void
  onCreated: () => void
}) {
  const [form, setForm] = useState({ ...EMPTY_FORM, companyId: companies[0]?.companyId ?? '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [hits, setHits] = useState<CounterpartHit[]>([])
  const [selectedFlow, setSelectedFlow] = useState<FlowHit | null>(null)
  const [staffQuery, setStaffQuery] = useState('')
  const [staffHits, setStaffHits] = useState<StaffHit[]>([])
  const [owners, setOwners] = useState<StaffHit[]>([])
  const [confirmed, setConfirmed] = useState(false)
  const [lookupNote, setLookupNote] = useState('')

  useEffect(() => {
    if (!form.companyId || !search.trim()) { setHits([]); return }
    const timer = window.setTimeout(() => {
      void apiClient.getJson(`/api/v1/contractual-processes/counterparties?companyId=${form.companyId}&q=${encodeURIComponent(search.trim())}`)
        .then((body) => setHits(Array.isArray(body) ? body as CounterpartHit[] : []))
        .catch(() => setHits([]))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [form.companyId, search])

  useEffect(() => {
    if (!form.companyId) { setStaffHits([]); return }
    const timer = window.setTimeout(() => {
      void apiClient.getJson(`/api/v1/contractual-processes/staff?companyId=${form.companyId}&q=${encodeURIComponent(staffQuery)}`)
        .then((body) => setStaffHits(Array.isArray(body) ? body as StaffHit[] : []))
        .catch(() => setStaffHits([]))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [form.companyId, staffQuery])

  async function lookup() {
    const number = form.documentNumber.trim() || search.trim()
    const kind = form.counterpartyType === 'PERSON' ? 'dni' : 'ruc'
    try {
      const local = await apiClient.getJson(`/api/v1/contractual-processes/counterparties?companyId=${form.companyId}&q=${encodeURIComponent(number)}`)
      if (Array.isArray(local) && local.length > 0) {
        setHits(local as CounterpartHit[])
        setLookupNote('Se encontraron coincidencias en la base interna.')
        return
      }
      const remote = await apiClient.postJson('/api/v1/contractual-processes/lookup', { kind, number }) as { legalName?: string | null; fullName?: string | null; tradeName?: string | null }
      const name = remote.legalName || remote.tradeName || remote.fullName || ''
      if (name) setForm((current) => ({ ...current, counterpartyName: name, documentNumber: number }))
      setLookupNote(name ? 'Datos autocompletados desde la consulta externa.' : 'No se encontraron resultados. Complete los datos manualmente.')
    } catch (caught) {
      setLookupNote(caught instanceof ApiError ? caught.message : 'No se pudo completar la búsqueda. Puede registrar los datos manualmente.')
    }
  }

  function validate(asDraft: boolean) {
    const next: Record<string, string> = {}
    if (!form.companyId) next.companyId = 'Obligatorio.'
    if (!form.counterpartyName.trim()) next.counterpartyName = 'Obligatorio.'
    if (!form.documentNumber.trim()) next.documentNumber = 'Obligatorio.'
    if (!form.objectDescription.trim()) next.objectDescription = 'Obligatorio.'
    if (!form.startDate) next.startDate = 'Obligatorio.'
    if (!selectedFlow?.id) next.flowTemplateId = 'Seleccione un flujo publicado.'
    if (!asDraft && !confirmed) next.confirmed = 'Debe confirmar la condición precontractual.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function save(event: FormEvent, asDraft: boolean) {
    event.preventDefault()
    if (!validate(asDraft) || !selectedFlow) return
    setSaving(true)
    try {
      await apiClient.postJson('/api/v1/contractual-processes', {
        ...form,
        contactName: form.contactName || null,
        contactEmail: form.contactEmail || null,
        contactPhone: form.contactPhone || null,
        initialNotes: form.initialNotes || null,
        flowTemplateId: selectedFlow.id,
        flowTemplateVersionId: selectedFlow.versionId,
        initialOwnerIds: owners.map((owner) => owner.id),
        asDraft,
        confirmedPrecontract: confirmed,
      })
      onCreated()
    } catch (caught) {
      setErrors({ form: caught instanceof ApiError ? caught.message : 'No se pudo guardar el proceso.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="trk-modal-back" onClick={() => !saving && onClose()}>
      <form className="trk-modal" onClick={(event) => event.stopPropagation()} onSubmit={(event) => void save(event, false)}>
        <div className="trk-modal-head">
          <div>
            <div className="ctr-eyebrow">REGISTRO PRECONTRACTUAL</div>
            <h2 style={{ margin: '4px 0', color: '#102d47' }}>Nuevo proceso contractual</h2>
            <p className="trk-hint">Registra la contraparte, selecciona un flujo y define el inicio del seguimiento.</p>
          </div>
          <button type="button" className="ctr-btn" onClick={onClose}>×</button>
        </div>
        <div className="trk-modal-body">
          {errors.form ? <p className="error" style={{ color: '#b65350' }}>{errors.form}</p> : null}
          <div className="trk-form-grid">
            <div className="trk-form-field">
              <label>Empresa de COTAS responsable *</label>
              <select className="trk-control" value={form.companyId} onChange={(event) => { setSelectedFlow(null); setForm({ ...form, companyId: event.target.value, flowTemplateId: '', flowTemplateVersionId: '' }) }}>
                <option value="">Seleccionar empresa...</option>
                {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.tradeName || company.legalName}</option>)}
              </select>
              {errors.companyId ? <span className="error">{errors.companyId}</span> : null}
            </div>
            <div className="trk-form-field">
              <label>Tipo de contraparte *</label>
              <select className="trk-control" value={form.counterpartyType} onChange={(event) => setForm({ ...form, counterpartyType: event.target.value })}>
                <option value="COMPANY">Empresa</option>
                <option value="PERSON">Persona natural</option>
                <option value="PUBLIC_ENTITY">Entidad pública</option>
              </select>
            </div>
            <div className="trk-form-field full">
              <label>Buscar contraparte por RUC / DNI o razón social *</label>
              <div className="trk-lookup">
                <input className="trk-control" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Ingrese RUC, DNI o razón social para buscar..." />
                <button type="button" className="ctr-btn" onClick={() => void lookup()}>Buscar</button>
              </div>
              {hits.length > 0 ? (
                <div className="trk-hits">
                  {hits.map((hit) => (
                    <button
                      type="button"
                      key={`${hit.id}-${hit.documentNumber}`}
                      onClick={() => {
                        setForm({
                          ...form,
                          counterpartyName: hit.name,
                          documentNumber: hit.documentNumber,
                          contactName: hit.contactName ?? '',
                          contactEmail: hit.email ?? '',
                          contactPhone: hit.phone ?? '',
                          counterpartyType: hit.counterpartyType || form.counterpartyType,
                        })
                        setHits([])
                      }}
                    >
                      {hit.name} · {hit.documentNumber}
                    </button>
                  ))}
                </div>
              ) : null}
              {lookupNote ? <span className="trk-hint">{lookupNote}</span> : <span className="trk-hint">Busca primero en la base interna. Si no existe, consulta SUNAT o RENIEC. Si no hay resultados, complete los datos manualmente.</span>}
            </div>
            <div className="trk-form-field">
              <label>Razón social / nombres *</label>
              <input className="trk-control" value={form.counterpartyName} onChange={(event) => setForm({ ...form, counterpartyName: event.target.value })} />
              {errors.counterpartyName ? <span className="error">{errors.counterpartyName}</span> : null}
            </div>
            <div className="trk-form-field">
              <label>RUC / DNI *</label>
              <input className="trk-control" value={form.documentNumber} onChange={(event) => setForm({ ...form, documentNumber: event.target.value })} />
              {errors.documentNumber ? <span className="error">{errors.documentNumber}</span> : null}
            </div>
            <div className="trk-form-field">
              <label>Representante / contacto</label>
              <input className="trk-control" value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} />
            </div>
            <div className="trk-form-field">
              <label>Correo de contacto</label>
              <input className="trk-control" value={form.contactEmail} onChange={(event) => setForm({ ...form, contactEmail: event.target.value })} />
            </div>
            <div className="trk-form-field">
              <label>Teléfono de contacto</label>
              <input className="trk-control" value={form.contactPhone} onChange={(event) => setForm({ ...form, contactPhone: event.target.value })} />
            </div>
            <ProcessFlowPicker
              key={form.companyId}
              companyId={form.companyId}
              selected={selectedFlow}
              error={errors.flowTemplateId}
              onSelect={(flow) => {
                setSelectedFlow(flow)
                setForm((current) => ({ ...current, flowTemplateId: flow?.id ?? '', flowTemplateVersionId: flow?.versionId ?? '' }))
                setErrors((current) => { const next = { ...current }; delete next.flowTemplateId; return next })
              }}
            />
            <div className="trk-form-field">
              <label>Objeto / motivo del proceso *</label>
              <input className="trk-control" value={form.objectDescription} onChange={(event) => setForm({ ...form, objectDescription: event.target.value })} />
              {errors.objectDescription ? <span className="error">{errors.objectDescription}</span> : null}
            </div>
            <div className="trk-form-field">
              <label>Responsable inicial</label>
              <input className="trk-control" value={staffQuery} onChange={(event) => setStaffQuery(event.target.value)} placeholder="Buscar empleado por nombre..." />
              {staffHits.length > 0 ? (
                <div className="trk-hits">
                  {staffHits.filter((hit) => !owners.some((owner) => owner.id === hit.id)).map((hit) => (
                    <button type="button" key={hit.id} onClick={() => { setOwners((current) => [...current, hit]); setStaffQuery('') }}>{hit.name}</button>
                  ))}
                </div>
              ) : null}
              <div className="trk-hits">
                {owners.map((owner) => (
                  <span className="trk-chip" key={owner.id}>{owner.name}<button type="button" onClick={() => setOwners((current) => current.filter((item) => item.id !== owner.id))}>×</button></span>
                ))}
              </div>
            </div>
            <div className="trk-form-field">
              <label>Fecha de inicio *</label>
              <input type="date" className="trk-control" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} />
            </div>
            <div className="trk-form-field">
              <label>Prioridad</label>
              <select className="trk-control" value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">Alta</option>
                <option value="URGENT">Urgente</option>
                <option value="LOW">Baja</option>
              </select>
            </div>
            <div className="trk-form-field full">
              <label>Descripción / observaciones iniciales</label>
              <textarea className="trk-control" style={{ height: 70, paddingTop: 10 }} value={form.initialNotes} onChange={(event) => setForm({ ...form, initialNotes: event.target.value })} />
            </div>
            <label className="trk-confirm full">
              <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
              <span>Confirmo que se creará un <b>proceso contractual en estado precontractual</b>, no un contrato formal. El contrato se registrará únicamente cuando se completen las etapas obligatorias del flujo y se ejecute la conversión correspondiente.</span>
            </label>
            {errors.confirmed ? <span className="error">{errors.confirmed}</span> : null}
          </div>
        </div>
        <div className="trk-modal-foot">
          <button type="button" className="ctr-btn" disabled={saving} onClick={onClose}>Cancelar</button>
          <button type="button" className="ctr-btn" disabled={saving} onClick={(event) => void save(event, true)}>Guardar como borrador</button>
          <button type="submit" className="ctr-btn primary" disabled={saving}>{saving ? 'Guardando…' : 'Crear proceso e iniciar flujo'}</button>
        </div>
      </form>
    </div>
  )
}
