import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { Workspace } from '../shell/Workspace.tsx'
import { CustomersModuleHeader, type CustomersSection } from './customers-module-header.tsx'
import './customers-reminders.css'

interface Metrics { configured: number; active: number; sentToday: number; pending: number }
interface ReminderCard {
  id: string
  name: string
  description: string | null
  eventName: string
  status: 'ACTIVE' | 'PAUSED'
  sendSummary: string
  recipientSummary: string
}
interface EventOption { code: string; name: string; variables: string[] }
interface SessionOption {
  id: string
  label: string
  sessionName: string
  phoneMasked: string | null
  status: string
  selectable: boolean
  lastError: string | null
}
interface LookupData {
  districts: string[]
  services: Array<{ code: string; name: string }>
  companies: Array<{ id: string; legalName: string }>
}
interface MomentDraft { amount: number; unit: 'DAY' | 'WEEK' | 'MONTH'; direction: 'BEFORE' | 'AFTER' | 'SAME' }
interface SelectedCustomer { id: string; displayName: string }
interface FormState {
  name: string
  description: string
  eventCode: string
  whatsappSessionId: string
  recipientMode: 'GROUP' | 'MANUAL'
  audienceType: 'ALL' | 'DOMESTIC' | 'CORPORATE'
  statusFilter: 'ACTIVE' | 'ALL' | 'DEBT' | 'SUSPENDED'
  serviceFilter: string
  companyFilter: string
  districtFilter: string
  customerIds: string[]
  selectedCustomers: SelectedCustomer[]
  moments: MomentDraft[]
  messageBody: string
}
interface PickerItem {
  id: string
  code: string
  displayName: string
  customerType: string
  documentType: string
  documentNumber: string
  phone: string | null
  district: string | null
}

const EMPTY_FORM: FormState = {
  name: '',
  description: '',
  eventCode: '',
  whatsappSessionId: '',
  recipientMode: 'GROUP',
  audienceType: 'ALL',
  statusFilter: 'ACTIVE',
  serviceFilter: 'ALL',
  companyFilter: '',
  districtFilter: '',
  customerIds: [],
  selectedCustomers: [],
  moments: [
    { amount: 3, unit: 'DAY', direction: 'BEFORE' },
    { amount: 2, unit: 'DAY', direction: 'BEFORE' },
    { amount: 1, unit: 'DAY', direction: 'BEFORE' },
  ],
  messageBody: '',
}

export function CustomersReminders({
  section,
  onSection,
  canManage,
  companyId,
}: {
  section: CustomersSection
  onSection: (section: CustomersSection) => void
  canManage: boolean
  companyId: string | null
}) {
  const [metrics, setMetrics] = useState<Metrics | null>(null)
  const [rules, setRules] = useState<ReminderCard[]>([])
  const [query, setQuery] = useState('')
  const [draftQuery, setDraftQuery] = useState('')
  const [status, setStatus] = useState<'ALL' | 'ACTIVE' | 'PAUSED'>('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [detail, setDetail] = useState<ReminderCard | null>(null)
  const [menu, setMenu] = useState<{ id: string; top: number; left: number } | null>(null)
  const [confirm, setConfirm] = useState<{ title: string; body: string; action: () => Promise<void> } | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(draftQuery), 280)
    return () => window.clearTimeout(timer)
  }, [draftQuery])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    const params = new URLSearchParams()
    if (query.trim()) params.set('q', query.trim())
    if (status !== 'ALL') params.set('status', status)
    if (companyId) params.set('companyId', companyId)
    Promise.all([
      apiClient.getJson(`/api/v1/reminders/metrics${companyId ? `?companyId=${companyId}` : ''}`),
      apiClient.getJson(`/api/v1/reminders?${params.toString()}`),
    ]).then(([metricBody, listBody]) => {
      if (cancelled) return
      setMetrics(isMetrics(metricBody) ? metricBody : null)
      setRules(Array.isArray(listBody) ? listBody.filter(isCard) : [])
      setError(null)
    }).catch((caught) => {
      if (!cancelled) setError(caught instanceof ApiError ? caught.message : 'No se pudieron cargar los recordatorios.')
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [companyId, query, reloadKey, status])

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    window.addEventListener('click', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [menu])

  async function toggleStatus(rule: ReminderCard) {
    const next = rule.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE'
    try {
      await apiClient.patchJson(`/api/v1/reminders/${rule.id}/status`, { status: next })
      setReloadKey((value) => value + 1)
    } catch (caught) {
      setToast(caught instanceof ApiError ? caught.message : 'No se pudo actualizar el estado.')
    }
  }

  return (
    <Workspace title="Clientes">
      <CustomersModuleHeader section={section} onSection={onSection} />
      <div className="hisp-reminders">
        <div className="toolbar">
          <div className="section-heading">
            <h2>Alertas y Recordatorios</h2>
            <p>Configura recordatorios automáticos por WhatsApp según los eventos y fechas de cada servicio.</p>
          </div>
          {canManage ? <button type="button" className="btn primary" onClick={() => { setEditingId(null); setFormOpen(true) }}>＋ Nuevo recordatorio</button> : null}
        </div>
        {toast ? <p className="toast">{toast}</p> : null}
        <section className="metrics">
          <Metric label="Recordatorios configurados" value={metrics?.configured} detail="Cantidad total de reglas creadas" />
          <Metric label="Activos" value={metrics?.active} detail="Reglas habilitadas para ejecución" />
          <Metric label="Mensajes enviados hoy" value={metrics?.sentToday} detail="Mensajes procesados durante el día" />
          <Metric label="Pendientes de envío" value={metrics?.pending} detail="Mensajes pendientes en la cola" />
        </section>
        <section className="card">
          <div className="card-head">
            <div>
              <h3>Recordatorios configurados</h3>
              <p>Consulta, busca y administra las reglas automáticas de comunicación con tus clientes.</p>
            </div>
            <span className="badge">WhatsApp · Canal único</span>
          </div>
          <div className="card-body">
            <input className="search" value={draftQuery} onChange={(event) => setDraftQuery(event.target.value)} placeholder="Buscar recordatorio por nombre, evento o descripción..." />
            <div className="filters">
              {([['ALL', 'Todos'], ['ACTIVE', 'Activos'], ['PAUSED', 'Pausados']] as const).map(([value, label]) => (
                <button key={value} type="button" className={`chip${status === value ? ' active' : ''}`} onClick={() => setStatus(value)}>{label}</button>
              ))}
            </div>
            {loading ? <div className="state">Cargando recordatorios…</div> : null}
            {error ? <div className="state">{error}</div> : null}
            {!loading && !error && rules.length === 0 ? <div className="empty">No hay recordatorios que coincidan con la búsqueda o el filtro.</div> : null}
            <div className="rule-list">
              {rules.map((rule) => (
                <article key={rule.id} className="rule" data-state={rule.status === 'ACTIVE' ? 'active' : 'paused'}>
                  <div>
                    <div className="rule-title">
                      <strong>{rule.name}</strong>
                      <span className={`badge${rule.status === 'PAUSED' ? ' paused' : ''}`}>{rule.status === 'ACTIVE' ? 'Activo' : 'Pausado'}</span>
                    </div>
                    <div className="rule-desc">{rule.description || 'Regla automática de comunicación por WhatsApp.'}</div>
                    <div className="rule-meta">
                      <span>Evento: {rule.eventName}</span>
                      <span>Envíos: {rule.sendSummary}</span>
                      <span>Destinatarios: {rule.recipientSummary}</span>
                    </div>
                  </div>
                  <div className="row-actions">
                    {canManage ? (
                      <button type="button" className={`switch${rule.status === 'PAUSED' ? ' off' : ''}`} aria-label={rule.status === 'ACTIVE' ? 'Pausar regla' : 'Activar regla'} title={rule.status === 'ACTIVE' ? 'Pausar regla' : 'Activar regla'} onClick={() => void toggleStatus(rule)} />
                    ) : <span />}
                    {canManage ? <button type="button" className="icon-btn" aria-label="Editar recordatorio" title="Editar" onClick={() => { setEditingId(rule.id); setFormOpen(true) }}>✎</button> : null}
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Más opciones"
                      title="Más opciones"
                      onClick={(event) => {
                        event.stopPropagation()
                        const box = event.currentTarget.getBoundingClientRect()
                        setMenu({ id: rule.id, top: box.bottom + 6, left: Math.max(12, box.right - 168) })
                      }}
                    >···</button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      </div>
      {menu ? createPortal(
        <div className="rule-menu" style={{ top: menu.top, left: menu.left }} onClick={(event) => event.stopPropagation()}>
          <button type="button" onClick={() => { const rule = rules.find((item) => item.id === menu.id); setDetail(rule ?? null); setMenu(null) }}>Ver detalles</button>
          {canManage ? <button type="button" onClick={() => { void duplicate(menu.id) }}>Duplicar</button> : null}
          {canManage ? <button type="button" onClick={() => { const id = menu.id; setMenu(null); setConfirm({ title: 'Eliminar recordatorio', body: 'La regla dejará de programar mensajes y los envíos pendientes se cancelarán.', action: async () => { await apiClient.deleteJson(`/api/v1/reminders/${id}`); setReloadKey((value) => value + 1) } }) }}>Eliminar</button> : null}
        </div>,
        document.body,
      ) : null}
      {formOpen ? (
        <ReminderFormModal
          reminderId={editingId}
          companyId={companyId}
          onClose={() => setFormOpen(false)}
          onSaved={(message) => { setFormOpen(false); setToast(message); setReloadKey((value) => value + 1) }}
        />
      ) : null}
      {detail ? (
        <div className="rule-overlay" onClick={() => setDetail(null)}>
          <section className="rule-modal confirm-modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <header className="rule-modal-head"><div><h2>{detail.name}</h2><p>{detail.description || detail.eventName}</p></div><button type="button" className="rule-close" onClick={() => setDetail(null)} aria-label="Cerrar">×</button></header>
            <div className="rule-modal-body">
              <p>Evento: {detail.eventName}</p>
              <p>Envíos: {detail.sendSummary}</p>
              <p>Destinatarios: {detail.recipientSummary}</p>
              <p>Estado: {detail.status === 'ACTIVE' ? 'Activo' : 'Pausado'}</p>
            </div>
          </section>
        </div>
      ) : null}
      {confirm ? <ConfirmDialog title={confirm.title} body={confirm.body} onCancel={() => setConfirm(null)} onConfirm={async () => { await confirm.action(); setConfirm(null) }} /> : null}
    </Workspace>
  )

  async function duplicate(id: string) {
    setMenu(null)
    try {
      await apiClient.postJson(`/api/v1/reminders/${id}/duplicate`, {})
      setToast('Recordatorio duplicado en estado pausado.')
      setReloadKey((value) => value + 1)
    } catch (caught) {
      setToast(caught instanceof ApiError ? caught.message : 'No se pudo duplicar el recordatorio.')
    }
  }
}

function Metric({ label, value, detail }: { label: string; value?: number; detail: string }) {
  return (
    <div className="metric">
      <div className="label">{label}</div>
      <div className="value">{typeof value === 'number' ? value : '—'}</div>
      <div className="detail">{detail}</div>
    </div>
  )
}

function ReminderFormModal({ reminderId, companyId, onClose, onSaved }: {
  reminderId: string | null
  companyId: string | null
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [baseline, setBaseline] = useState(JSON.stringify(EMPTY_FORM))
  const [events, setEvents] = useState<EventOption[]>([])
  const [sessions, setSessions] = useState<SessionOption[]>([])
  const [lookups, setLookups] = useState<LookupData>({ districts: [], services: [{ code: 'ALL', name: 'Todos los servicios' }], companies: [] })
  const [count, setCount] = useState<number | null>(null)
  const [preview, setPreview] = useState<{ message: string; demoLabel: string } | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [askClose, setAskClose] = useState(false)
  const dirty = JSON.stringify(form) !== baseline
  const event = events.find((item) => item.code === form.eventCode)

  useEffect(() => {
    const params = companyId ? `?companyId=${companyId}` : ''
    Promise.all([
      apiClient.getJson('/api/v1/reminders/events'),
      apiClient.getJson(`/api/v1/whatsapp/sessions${params}`),
      apiClient.getJson(`/api/v1/reminders/lookups${params}`),
      reminderId ? apiClient.getJson(`/api/v1/reminders/${reminderId}`) : Promise.resolve(null),
    ]).then(([eventBody, sessionBody, lookupBody, detailBody]) => {
      setEvents(Array.isArray(eventBody) ? eventBody.filter(isEvent) : [])
      setSessions(Array.isArray(sessionBody) ? sessionBody.filter(isSession) : [])
      if (isLookups(lookupBody)) setLookups(lookupBody)
      if (detailBody && isDetail(detailBody)) {
        const next = detailToForm(detailBody)
        setForm(next)
        setBaseline(JSON.stringify(next))
      }
    }).catch(() => undefined)
  }, [companyId, reminderId])

  useEffect(() => {
    if (form.recipientMode !== 'GROUP') return
    const timer = window.setTimeout(() => {
      void apiClient.postJson('/api/v1/reminders/recipients/count', {
        companyId: companyId ?? undefined,
        audienceType: form.audienceType,
        audienceFilters: {
          status: form.statusFilter,
          service: form.serviceFilter,
          companyId: form.companyFilter || undefined,
          district: form.districtFilter || undefined,
        },
      }).then((body) => {
        setCount(body && typeof body === 'object' && 'count' in body && typeof body.count === 'number' ? body.count : null)
      }).catch(() => setCount(null))
    }, 350)
    return () => window.clearTimeout(timer)
  }, [companyId, form.audienceType, form.companyFilter, form.districtFilter, form.recipientMode, form.serviceFilter, form.statusFilter])

  useEffect(() => {
    const onKey = (eventKey: KeyboardEvent) => {
      if (eventKey.key !== 'Escape') return
      if (pickerOpen) return
      requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function requestClose() {
    if (dirty) setAskClose(true)
    else onClose()
  }

  async function save() {
    const nextErrors = validateForm(form, sessions)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    setSaving(true)
    try {
      const payload = {
        companyId: companyId ?? undefined,
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        eventCode: form.eventCode,
        whatsappSessionId: form.whatsappSessionId,
        recipientMode: form.recipientMode,
        audienceType: form.recipientMode === 'GROUP' ? form.audienceType : undefined,
        audienceFilters: form.recipientMode === 'GROUP' ? {
          status: form.statusFilter,
          service: form.serviceFilter,
          companyId: form.companyFilter || undefined,
          district: form.districtFilter || undefined,
        } : undefined,
        customerIds: form.recipientMode === 'MANUAL' ? form.customerIds : undefined,
        moments: form.moments.map((moment) => ({ ...moment, amount: moment.direction === 'SAME' ? 0 : moment.amount })),
        messageBody: form.messageBody.trim(),
      }
      if (reminderId) await apiClient.patchJson(`/api/v1/reminders/${reminderId}`, payload)
      else await apiClient.postJson('/api/v1/reminders', payload)
      onSaved(reminderId ? 'Cambios guardados.' : 'Recordatorio guardado.')
    } catch (caught) {
      setErrors({ form: caught instanceof ApiError ? caught.message : 'No se pudo guardar el recordatorio.' })
    } finally {
      setSaving(false)
    }
  }

  async function showPreview() {
    try {
      const body = await apiClient.postJson('/api/v1/reminders/preview', {
        eventCode: form.eventCode,
        messageBody: form.messageBody,
        recipientMode: form.recipientMode,
        audienceType: form.audienceType,
        companyId: companyId ?? undefined,
        customerIds: form.customerIds,
      })
      if (body && typeof body === 'object' && 'message' in body && 'demoLabel' in body) {
        setPreview({ message: String(body.message), demoLabel: String(body.demoLabel) })
      }
    } catch (caught) {
      setErrors({ messageBody: caught instanceof ApiError ? caught.message : 'No se pudo generar la vista previa.' })
    }
  }

  const selectedNames = form.selectedCustomers.slice(0, 3).map((item) => item.displayName).join(' · ')
  return createPortal(
    <>
      <div className="rule-overlay" onClick={requestClose}>
        <section className="rule-modal" role="dialog" aria-modal="true" aria-labelledby="reminderFormTitle" onClick={(event) => event.stopPropagation()}>
          <header className="rule-modal-head">
            <div>
              <div className="eyebrow">CONFIGURACIÓN DE AUTOMATIZACIÓN</div>
              <h2 id="reminderFormTitle">{reminderId ? 'Editar recordatorio' : 'Nuevo recordatorio'}</h2>
              <p>Define el evento, los clientes destinatarios y el mensaje que se enviará por WhatsApp.</p>
            </div>
            <button type="button" className="rule-close" onClick={requestClose} aria-label="Cerrar">×</button>
          </header>
          <div className="rule-modal-body">
            <div className="rule-form-grid">
              <div className="rule-field full">
                <label htmlFor="reminderName">Nombre del recordatorio *</label>
                <input id="reminderName" value={form.name} maxLength={120} placeholder="Ej. Recordatorio de pago próximo" onChange={(event) => setForm({ ...form, name: event.target.value })} />
                {errors.name ? <div className="rule-error">{errors.name}</div> : null}
              </div>
              <div className="rule-field full">
                <label htmlFor="reminderDescription">Descripción</label>
                <input id="reminderDescription" value={form.description} maxLength={240} placeholder="Propósito breve del recordatorio" onChange={(event) => setForm({ ...form, description: event.target.value })} />
              </div>
              <div className="rule-field">
                <label htmlFor="reminderEvent">Evento que activa el mensaje *</label>
                <select id="reminderEvent" value={form.eventCode} onChange={(event) => setForm({ ...form, eventCode: event.target.value })}>
                  <option value="">Seleccionar evento</option>
                  {events.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
                </select>
                {errors.eventCode ? <div className="rule-error">{errors.eventCode}</div> : null}
              </div>
            </div>

            <div className="rule-section">Remitente de WhatsApp</div>
            <div className="sender-panel">
              <div className="sender-panel-head">
                <div><b>¿Desde qué número se enviarán los mensajes?</b><small>Selecciona una sesión de WhatsApp vinculada a Baileys.</small></div>
                <span className="sender-status">{sessions.length} sesiones</span>
              </div>
              {sessions.length === 0 ? <p className="rule-hint">No hay sesiones de WhatsApp registradas. Vincule una sesión desde la administración de WhatsApp para poder guardar la regla.</p> : null}
              <div className="sender-options">
                {sessions.map((session) => (
                  <label key={session.id} className={`sender-option${form.whatsappSessionId === session.id ? ' selected' : ''}${session.selectable ? '' : ' disabled'}`}>
                    <input type="radio" name="sender" disabled={!session.selectable} checked={form.whatsappSessionId === session.id} onChange={() => setForm({ ...form, whatsappSessionId: session.id })} />
                    <span className="sender-icon">WA</span>
                    <span className="sender-copy">
                      <b>{session.label}</b>
                      <small>{session.phoneMasked || 'Número no publicado'} · {session.sessionName} · {sessionStatusLabel(session.status)}</small>
                    </span>
                    <span className={`sender-state${form.whatsappSessionId === session.id ? '' : ' muted'}`}>{form.whatsappSessionId === session.id ? 'Seleccionado' : session.selectable ? 'Disponible' : 'No disponible'}</span>
                  </label>
                ))}
              </div>
              {errors.whatsappSessionId ? <div className="rule-error">{errors.whatsappSessionId}</div> : null}
            </div>

            <div className="rule-section">Destinatarios</div>
            <div className="rule-field full">
              <label htmlFor="recipientMode">Tipo de destinatarios *</label>
              <select id="recipientMode" value={form.recipientMode} onChange={(event) => setForm({ ...form, recipientMode: event.target.value as FormState['recipientMode'] })}>
                <option value="GROUP">Grupo de clientes (filtros automáticos)</option>
                <option value="MANUAL">Selección manual de clientes</option>
              </select>
            </div>
            {form.recipientMode === 'GROUP' ? (
              <div className="rule-field full">
                <div className="label">Definir grupo de clientes *</div>
                <div className="audience-type-grid">
                  {([['ALL', 'Todos', 'Sin distinción de tipo'], ['DOMESTIC', 'Domésticos', 'Clientes residenciales'], ['CORPORATE', 'Corporativos', 'Empresas y organizaciones']] as const).map(([value, title, detail]) => (
                    <label key={value} className={`audience-type${form.audienceType === value ? ' selected' : ''}`}>
                      <input type="radio" name="audienceType" checked={form.audienceType === value} onChange={() => setForm({ ...form, audienceType: value })} />
                      <span><b>{title}</b><small>{detail}</small></span>
                    </label>
                  ))}
                </div>
                <div className="audience-filters">
                  <div className="rule-field"><label>Estado del cliente</label><select value={form.statusFilter} onChange={(event) => setForm({ ...form, statusFilter: event.target.value as FormState['statusFilter'] })}><option value="ACTIVE">Activos</option><option value="ALL">Todos los estados</option><option value="DEBT">Con deuda pendiente</option><option value="SUSPENDED">Con servicio suspendido</option></select></div>
                  <div className="rule-field"><label>Servicio asociado</label><select value={form.serviceFilter} onChange={(event) => setForm({ ...form, serviceFilter: event.target.value })}>{lookups.services.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</select></div>
                  <div className="rule-field"><label>Empresa responsable</label><select value={form.companyFilter} onChange={(event) => setForm({ ...form, companyFilter: event.target.value })}><option value="">Todas las empresas</option>{lookups.companies.map((item) => <option key={item.id} value={item.id}>{item.legalName}</option>)}</select></div>
                  <div className="rule-field"><label>Ubicación</label><select value={form.districtFilter} onChange={(event) => setForm({ ...form, districtFilter: event.target.value })}><option value="">Todos los distritos</option>{lookups.districts.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
                </div>
                <div className="audience-preview"><span><b>Vista previa del grupo</b><small>La cantidad se calculará con los filtros aplicados.</small></span><strong>{count == null ? '— clientes' : `${count} clientes`}</strong></div>
              </div>
            ) : (
              <div className="manual-selection-card">
                <div className="manual-selection-top">
                  <div><strong>{form.customerIds.length}</strong><span> clientes seleccionados</span><small>{form.customerIds.length ? 'La selección se aplicará a los destinatarios confirmados.' : 'Selecciona clientes del directorio para crear un grupo personalizado.'}</small></div>
                  <button type="button" className="btn primary" onClick={() => setPickerOpen(true)}>＋ Seleccionar clientes</button>
                </div>
                <div className="manual-selection-bottom">
                  <span>{form.customerIds.length ? `${selectedNames}${form.customerIds.length > 3 ? ` · y ${form.customerIds.length - 3} más` : ''}` : 'No hay clientes seleccionados.'}</span>
                  <button type="button" className="text-action" onClick={() => setForm({ ...form, customerIds: [], selectedCustomers: [] })}>Limpiar selección</button>
                </div>
              </div>
            )}
            {errors.recipients ? <div className="rule-error">{errors.recipients}</div> : null}

            <div className="rule-section">Programación de envíos</div>
            <p className="field-help">Define exactamente cuándo se enviará cada mensaje respecto a la fecha del evento. Puedes agregar tantos momentos como necesites y modificar o eliminar cada uno.</p>
            <div className="schedule-builder">
              <div className="schedule-builder-head"><div><b>Secuencia de recordatorios</b><small>Ejemplo inicial: 3, 2 y 1 día antes. Puedes personalizarlo.</small></div><span className="schedule-count">{form.moments.length} {form.moments.length === 1 ? 'envío' : 'envíos'}</span></div>
              <div className="schedule-rows">
                {form.moments.map((moment, index) => (
                  <div key={index} className="schedule-row">
                    <span className="sequence-number">{String(index + 1).padStart(2, '0')}</span>
                    <input aria-label="Cantidad" type="number" min={0} step={1} value={moment.direction === 'SAME' ? 0 : moment.amount} disabled={moment.direction === 'SAME'} onChange={(event) => updateMoment(index, { amount: Number(event.target.value) })} />
                    <select aria-label="Unidad" value={moment.unit} onChange={(event) => updateMoment(index, { unit: event.target.value as MomentDraft['unit'] })}><option value="DAY">días</option><option value="WEEK">semanas</option><option value="MONTH">meses</option></select>
                    <select className="schedule-direction" aria-label="Relación con el evento" value={moment.direction} onChange={(event) => updateMoment(index, { direction: event.target.value as MomentDraft['direction'], amount: event.target.value === 'SAME' ? 0 : Math.max(1, moment.amount) })}><option value="BEFORE">antes del evento</option><option value="AFTER">después del evento</option><option value="SAME">el mismo día</option></select>
                    <button type="button" className="remove-schedule" aria-label="Eliminar momento" onClick={() => setForm({ ...form, moments: form.moments.filter((_, item) => item !== index) })}>×</button>
                    {errors[`moment-${index}`] ? <div className="rule-error" style={{ gridColumn: '1 / -1' }}>{errors[`moment-${index}`]}</div> : null}
                  </div>
                ))}
              </div>
              <button type="button" className="add-schedule" onClick={() => setForm({ ...form, moments: [...form.moments, { amount: 1, unit: 'DAY', direction: 'BEFORE' }] })}>＋ Agregar momento de envío</button>
              <div className="schedule-footnote">El envío se calculará usando la fecha real del recibo, pago, contrato, instalación u otro evento seleccionado. No se define aquí una hora fija: se utilizará la hora de ejecución configurada para el sistema.</div>
              {errors.moments ? <div className="rule-error">{errors.moments}</div> : null}
            </div>

            <div className="rule-section">Mensaje de WhatsApp</div>
            <div className="rule-field full">
              <label htmlFor="reminderMessage">Mensaje / contenido de referencia</label>
              <textarea id="reminderMessage" value={form.messageBody} maxLength={2000} placeholder="Escribe el mensaje que recibirán los clientes." onChange={(event) => setForm({ ...form, messageBody: event.target.value })} />
              <div className="var-list">{(event?.variables ?? []).map((name) => <button key={name} type="button" onClick={() => setForm({ ...form, messageBody: `${form.messageBody}{{${name}}}` })}>{`{{${name}}}`}</button>)}</div>
              <button type="button" className="btn" onClick={() => void showPreview()}>Ver vista previa</button>
              {preview ? <div className="preview-box"><small>{preview.demoLabel}</small><p>{preview.message}</p></div> : null}
              {errors.messageBody ? <div className="rule-error">{errors.messageBody}</div> : null}
            </div>
            {errors.form ? <div className="rule-error">{errors.form}</div> : null}
          </div>
          <footer className="rule-modal-foot">
            <button type="button" className="btn" onClick={requestClose}>Cancelar</button>
            <button type="button" className="btn primary" disabled={saving} onClick={() => void save()}>{reminderId ? 'Guardar cambios' : 'Guardar recordatorio'}</button>
          </footer>
        </section>
      </div>
      {pickerOpen ? (
        <ClientPicker
          companyId={companyId}
          districts={lookups.districts}
          initial={form.selectedCustomers}
          onCancel={() => setPickerOpen(false)}
          onConfirm={(selected) => {
            setForm({ ...form, selectedCustomers: selected, customerIds: selected.map((item) => item.id) })
            setPickerOpen(false)
          }}
        />
      ) : null}
      {askClose ? <ConfirmDialog title="Cambios sin guardar" body="Hay cambios sin guardar. Si cierra el formulario se perderán." onCancel={() => setAskClose(false)} onConfirm={async () => { setAskClose(false); onClose() }} /> : null}
    </>,
    document.body,
  )

  function updateMoment(index: number, patch: Partial<MomentDraft>) {
    setForm({ ...form, moments: form.moments.map((moment, item) => item === index ? { ...moment, ...patch } : moment) })
  }
}

function ClientPicker({ companyId, districts, initial, onCancel, onConfirm }: {
  companyId: string | null
  districts: string[]
  initial: SelectedCustomer[]
  onCancel: () => void
  onConfirm: (selected: SelectedCustomer[]) => void
}) {
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [district, setDistrict] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [total, setTotal] = useState(0)
  const [items, setItems] = useState<PickerItem[]>([])
  const [selected, setSelected] = useState<Map<string, SelectedCustomer>>(() => new Map(initial.map((item) => [item.id, item])))
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => { searchRef.current?.focus() }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(draft); setPage(1) }, 280)
    return () => window.clearTimeout(timer)
  }, [draft])
  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    if (query.trim()) params.set('q', query.trim())
    if (type) params.set('customerType', type)
    if (status) params.set('status', status)
    if (district) params.set('district', district)
    if (companyId) params.set('companyId', companyId)
    void apiClient.getJson(`/api/v1/reminders/recipients/search?${params.toString()}`).then((body) => {
      if (!body || typeof body !== 'object') return
      const record = body as { items?: PickerItem[]; total?: number }
      setItems(Array.isArray(record.items) ? record.items : [])
      setTotal(typeof record.total === 'number' ? record.total : 0)
    }).catch(() => { setItems([]); setTotal(0) })
  }, [companyId, district, page, pageSize, query, status, type])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  const selectedList = useMemo(() => [...selected.values()], [selected])

  return (
    <div className="rule-overlay picker" onClick={onCancel}>
      <section className="rule-modal picker-modal" role="dialog" aria-modal="true" aria-labelledby="pickerTitle" onClick={(event) => event.stopPropagation()}>
        <header className="rule-modal-head">
          <div>
            <div className="eyebrow">DIRECTORIO DE CLIENTES</div>
            <h2 id="pickerTitle">Seleccionar destinatarios</h2>
            <p>Busca, filtra y selecciona los clientes que recibirán este recordatorio.</p>
          </div>
          <button type="button" className="rule-close" onClick={onCancel} aria-label="Cerrar">×</button>
        </header>
        <div className="rule-modal-body">
          <div className="picker-toolbar">
            <input ref={searchRef} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Buscar por código, nombre, DNI/RUC o teléfono..." />
            <div className="picker-filter-grid">
              <select value={type} onChange={(event) => { setType(event.target.value); setPage(1) }}><option value="">Todos los tipos</option><option value="DOMESTIC">Domésticos</option><option value="CORPORATE">Corporativos</option></select>
              <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="">Todos los estados</option><option value="ACTIVE">Activos</option><option value="INACTIVE">Inactivos</option></select>
              <select value={district} onChange={(event) => { setDistrict(event.target.value); setPage(1) }}><option value="">Todos los distritos</option>{districts.map((item) => <option key={item} value={item}>{item}</option>)}</select>
            </div>
          </div>
          <div className="picker-selection-bar">
            <span><b>{selected.size}</b> seleccionados</span>
            <div>
              <button type="button" className="text-action" onClick={() => setSelected((current) => { const next = new Map(current); for (const item of items) next.set(item.id, { id: item.id, displayName: item.displayName }); return next })}>Seleccionar visibles</button>
              <button type="button" className="text-action" onClick={() => setSelected((current) => { const next = new Map(current); for (const item of items) next.delete(item.id); return next })}>Limpiar visibles</button>
            </div>
          </div>
          <div className="picker-list">
            {items.map((item) => (
              <label key={item.id} className="picker-client">
                <input type="checkbox" checked={selected.has(item.id)} onChange={(event) => setSelected((current) => { const next = new Map(current); if (event.target.checked) next.set(item.id, { id: item.id, displayName: item.displayName }); else next.delete(item.id); return next })} />
                <span className="picker-avatar">{initials(item.displayName)}</span>
                <span className="picker-client-info"><b>{item.displayName}</b><small>{item.code} · {item.documentType} {item.documentNumber} · {item.phone || 'Sin teléfono'} · {item.district || 'Sin distrito'}</small></span>
                <span className={`client-kind${item.customerType === 'CORPORATE' ? ' corporate' : ''}`}>{item.customerType === 'CORPORATE' ? 'Corporativo' : 'Doméstico'}</span>
              </label>
            ))}
          </div>
          <div className="picker-pagination">
            <span>{from}–{to} de {total}</span>
            <div>
              <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>‹</button>
              <b>{page}</b>
              <button type="button" className="btn" disabled={to >= total} onClick={() => setPage((value) => value + 1)}>›</button>
              <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}><option value={25}>25 por página</option><option value={50}>50 por página</option><option value={100}>100 por página</option></select>
            </div>
          </div>
        </div>
        <footer className="rule-modal-foot">
          <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
          <button type="button" className="btn primary" onClick={() => onConfirm(selectedList)}>Confirmar selección</button>
        </footer>
      </section>
    </div>
  )
}

function ConfirmDialog({ title, body, onCancel, onConfirm }: { title: string; body: string; onCancel: () => void; onConfirm: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="rule-overlay confirm">
      <section className="rule-modal confirm-modal" role="dialog" aria-modal="true">
        <header className="rule-modal-head"><div><h2>{title}</h2><p>{body}</p></div></header>
        <footer className="rule-modal-foot">
          <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => { setBusy(true); void onConfirm().finally(() => setBusy(false)) }}>Confirmar</button>
        </footer>
      </section>
    </div>
  )
}

function validateForm(form: FormState, sessions: SessionOption[]) {
  const errors: Record<string, string> = {}
  if (!form.name.trim()) errors.name = 'Ingrese el nombre del recordatorio.'
  if (!form.eventCode) errors.eventCode = 'Seleccione el evento que activa el mensaje.'
  const session = sessions.find((item) => item.id === form.whatsappSessionId)
  if (!session?.selectable) errors.whatsappSessionId = 'Seleccione una sesión de WhatsApp conectada.'
  if (form.recipientMode === 'MANUAL' && form.customerIds.length === 0) errors.recipients = 'Seleccione al menos un cliente.'
  if (form.moments.length === 0) errors.moments = 'Agregue al menos un momento de envío.'
  const seen = new Set<string>()
  form.moments.forEach((moment, index) => {
    const amount = moment.direction === 'SAME' ? 0 : moment.amount
    if (!Number.isInteger(amount) || amount < 0) errors[`moment-${index}`] = 'La cantidad debe ser un entero no negativo.'
    else if (moment.direction !== 'SAME' && amount < 1) errors[`moment-${index}`] = 'La cantidad debe ser mayor que cero.'
    const key = `${amount}|${moment.unit}|${moment.direction}`
    if (seen.has(key)) errors[`moment-${index}`] = 'Este momento está duplicado.'
    seen.add(key)
  })
  if (!form.messageBody.trim()) errors.messageBody = 'Redacte el mensaje de WhatsApp.'
  return errors
}

function detailToForm(detail: {
  name: string
  description: string | null
  eventCode: string
  whatsappSessionId: string
  recipientMode: 'GROUP' | 'MANUAL'
  audienceType: 'ALL' | 'DOMESTIC' | 'CORPORATE' | null
  audienceFilters: { status?: FormState['statusFilter']; service?: string; companyId?: string; district?: string }
  messageBody: string
  moments: MomentDraft[]
  customerIds: string[]
  selectedCustomers: SelectedCustomer[]
}): FormState {
  return {
    name: detail.name,
    description: detail.description ?? '',
    eventCode: detail.eventCode,
    whatsappSessionId: detail.whatsappSessionId,
    recipientMode: detail.recipientMode,
    audienceType: detail.audienceType ?? 'ALL',
    statusFilter: detail.audienceFilters?.status ?? 'ACTIVE',
    serviceFilter: detail.audienceFilters?.service ?? 'ALL',
    companyFilter: detail.audienceFilters?.companyId ?? '',
    districtFilter: detail.audienceFilters?.district ?? '',
    customerIds: detail.customerIds,
    selectedCustomers: detail.selectedCustomers,
    moments: detail.moments.map((moment) => ({ amount: moment.amount, unit: moment.unit, direction: moment.direction })),
    messageBody: detail.messageBody,
  }
}

function sessionStatusLabel(status: string) {
  if (status === 'CONNECTED') return 'Conectada'
  if (status === 'CONNECTING') return 'En proceso de conexión'
  if (status === 'ERROR') return 'Sesión con error'
  return 'Desconectada'
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'CL'
}

function isMetrics(value: unknown): value is Metrics {
  return typeof value === 'object' && value !== null && 'configured' in value && 'active' in value && 'sentToday' in value && 'pending' in value
}
function isCard(value: unknown): value is ReminderCard {
  return typeof value === 'object' && value !== null && 'id' in value && 'name' in value && 'status' in value
}
function isEvent(value: unknown): value is EventOption {
  return typeof value === 'object' && value !== null && 'code' in value && 'name' in value && 'variables' in value
}
function isSession(value: unknown): value is SessionOption {
  return typeof value === 'object' && value !== null && 'id' in value && 'label' in value && 'status' in value
}
function isLookups(value: unknown): value is LookupData {
  return typeof value === 'object' && value !== null && 'districts' in value && 'services' in value && 'companies' in value
}
function isDetail(value: unknown): value is Parameters<typeof detailToForm>[0] {
  return typeof value === 'object' && value !== null && 'name' in value && 'moments' in value && 'messageBody' in value
}
