import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './reminder-details-drawer.css'
import { tx } from '../../shared/i18n/i18n.tsx'

export type ReminderCalendarEvent = {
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

type RecipientDetail = {
  id: string
  recipientType: string
  recipientId: string | null
  displayName: string
  email: string | null
  roleLabel: string | null
  areaLabel: string | null
}

type DeliveryRow = {
  id: string
  channel: string
  status: string
  scheduledAt: string
  sentAt: string | null
  errorMessage: string | null
  recipientName: string | null
  leadMinutes: number | null
}

type AuditRow = {
  action: string
  at: string
  actor: string | null
  summary: string
}

export type ReminderDetail = ReminderCalendarEvent & {
  companyId: string
  timezone: string
  recurrenceRule: string
  recurrenceUntil: string | null
  responsibleAreaId: string | null
  audienceType: string
  recipientMode: string
  emailSubject: string | null
  dbStatus: string
  dbCategory: string
  dbPriority: string
  channelTypes: string[]
  recipientsDetail: RecipientDetail[]
  reminders: Array<{ leadMinutes: number; scheduledAt: string; status: string }>
  deliveries: DeliveryRow[]
  createdAt: string
  updatedAt: string
  createdByName: string | null
  updatedByName: string | null
  audit: AuditRow[]
  sourceRecordLabel?: string | null
  sourceModule?: string | null
  sourceRecordId?: string | null
  sourceScope?: string
  sourceFilters?: Record<string, string>
  recipientFilters?: Record<string, string>
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendiente',
  overdue: 'Vencido',
  done: 'Completado',
  progress: 'En proceso',
}

const CATEGORY_LABEL: Record<string, string> = {
  service: 'Vencimiento de servicio',
  contract: 'Contrato / renovación',
  payment: 'Pago u obligación',
  internal: 'Actividad interna',
  manual: 'Recordatorio manual',
}

const PRIORITY_LABEL: Record<string, string> = {
  LOW: 'Baja',
  NORMAL: 'Normal',
  HIGH: 'Alta',
  URGENT: 'Urgente',
}

const CHANNEL_LABEL: Record<string, string> = {
  SYSTEM: 'Sistema',
  EMAIL: 'Correo electrónico',
  WHATSAPP: 'WhatsApp',
}

const DELIVERY_LABEL: Record<string, string> = {
  SCHEDULED: 'Programado',
  SENDING: 'Enviando',
  SENT: 'Enviado',
  FAILED: 'Fallido',
  CANCELLED: 'Cancelado',
}

function messageOf(caught: unknown) {
  return caught instanceof ApiError ? caught.message : tx('No se pudo completar la operación.')
}

function activityIdOf(id: string) {
  if (id.startsWith('auto-'))
  return null
  return id.includes('::') ? id.split('::')[0] : id
}

function formatDate(value: string) {
  const date = new Date(tx('{v0}T00:00:00-05:00', { v0: value.slice(0, 10) }))
  if (Number.isNaN(date.getTime()))
  return value
  return new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}

function formatDateTime(value: string | Date | null | undefined) {
  if (!value)
  return tx('No especificado')
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime()))
  return tx('No especificado')
  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Lima',
  }).format(date)
}

function formatTime(value: string, allDay?: boolean) {
  if (allDay || !value)
  return tx('Todo el día')
  const [hours, minutes] = value.split(':').map(Number)
  if (hours === undefined || minutes === undefined || !Number.isFinite(hours) || !Number.isFinite(minutes))
  return value
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  return new Intl.DateTimeFormat('es-PE', { hour: 'numeric', minute: '2-digit' }).format(date)
}

function display(value: string | null | undefined) {
  const text = value?.trim()
  return text ? text : tx('No especificado')
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '—'
}

export function ReminderDetailsDrawer({
  event,
  canManage,
  onClose,
  onChanged,
  onEdit,
  onToast,
}: {
  event: ReminderCalendarEvent
  canManage: boolean
  onClose: () => void
  onChanged: () => Promise<void>
  onEdit: (detail: ReminderDetail) => void
  onToast: (message: string) => void
}) {
  const titleId = useId()
  const drawerRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const restoreRef = useRef<HTMLElement | null>(null)
  const confirm = useConfirmDialog()
  const [tab, setTab] = useState<'details' | 'activity'>('details')
  const [loading, setLoading] = useState(!event.auto)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState(false)
  const [detail, setDetail] = useState<ReminderDetail | null>(null)
  const [busy, setBusy] = useState<'complete' | 'delete' | null>(null)
  const activityId = activityIdOf(event.id)

  async function loadDetail() {
    if (!activityId) {
      setDetail(null)
      setLoading(false)
      setMissing(false)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    setMissing(false)
    try {
      const body = await apiClient.getJson(`/api/v1/activities/${activityId}`)
      setDetail(body as ReminderDetail)
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 404) setMissing(true)
      else setError(messageOf(caught))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    restoreRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    void
  loadDetail()
    return () => {
      document.body.style.overflow = previous
      restoreRef.current?.focus()
    }
  }, [event.id])

  useEffect(() => {
    const onKey = (keyboard: KeyboardEvent) => {
      if (keyboard.key === 'Escape' && !confirm.dialog) {
        keyboard.preventDefault()
        onClose()
      }
      if (keyboard.key !== 'Tab' || !drawerRef.current) return
      const nodes = [...drawerRef.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((node) => !node.hasAttribute('disabled'))
      if (!nodes.length) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (!first || !last) return
      if (keyboard.shiftKey && document.activeElement === first) {
        keyboard.preventDefault()
        last.focus()
      } else if (!keyboard.shiftKey && document.activeElement === last) {
        keyboard.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [confirm.dialog, onClose])

  const view = detail ?? event
  const status = view.status
  const completed = status === 'done' || detail?.dbStatus === 'DONE' || detail?.dbStatus === 'CANCELLED'
  const manageable = Boolean(canManage && activityId && !event.auto)

  async function complete() {
    if (!activityId || busy) return
    setBusy('complete')
    try {
      await apiClient.patchJson(`/api/v1/activities/${activityId}/status`, { status: 'DONE' })
      onToast('Actividad marcada como completada.')
      await onChanged()
      await loadDetail()
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setBusy(null)
    }
  }

  async function remove() {
    if (!activityId || busy) return
    const accepted = await confirm.ask({
      title: tx('Eliminar recordatorio'),
      body: tx('Esta acción cancelará la programación y sus avisos pendientes.'),
      record: view.title,
      confirmLabel: tx('Eliminar'),
      tone: 'danger',
    })
    if (!accepted) return
    setBusy('delete')
    try {
      await apiClient.deleteJson(`/api/v1/activities/${activityId}`)
      onToast('Recordatorio eliminado.')
      await onChanged()
      onClose()
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setBusy(null)
    }
  }

  return createPortal(
    <>
      <div
        className="act-reminder-scrim"
        onClick={(click) => {
          if (click.target === click.currentTarget) onClose()
        }}
      >
        <aside
          ref={drawerRef}
          className="act-reminder-drawer"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onKeyDown={(keyboard: ReactKeyboardEvent<HTMLElement>) => {
            if (keyboard.key === 'Escape') keyboard.stopPropagation()
          }}
        >
          <ReminderDrawerHeader
            titleId={titleId}
            title={view.title}
            subtitle={`${CATEGORY_LABEL[view.category] || view.category} · ${view.source}`}
            status={status}
            closeRef={closeRef}
            onClose={onClose}
          />
          <ReminderDrawerTabs tab={tab} onTab={setTab} />
          <div className="act-reminder-body">
            {loading ? (
              <div className="act-reminder-state"><strong>{tx('Cargando detalle')}</strong>{tx('Consultando el recordatorio seleccionado.')}</div>
            ) : missing ? (
              <div className="act-reminder-state"><strong>{tx('Registro no encontrado')}</strong>{tx('El recordatorio ya no está disponible.')}</div>
            ) : error && !detail && activityId ? (
              <div className="act-reminder-state">
                <strong>{tx('No se pudo cargar el detalle')}</strong>
                {error}
                <div style={{ marginTop: 12 }}>
                  <button type="button" className="act-reminder-btn" onClick={() => void
  loadDetail()}>{tx('Reintentar')}</button>
                </div>
              </div>
            ) : tab === 'details' ? (
              <>
                {error ? <div className="act-reminder-state">{error}</div> : null}
                <ReminderGeneralInfo event={view} detail={detail} />
                <ReminderDescription description={detail ? detail.desc : event.desc} />
                <ReminderRelations event={view} detail={detail} />
                <ReminderTimeline detail={detail} event={event} />
                <ReminderAudit detail={detail} />
              </>
            ) : (
              <ReminderActivityTab detail={detail} event={event} />
            )}
          </div>
          <ReminderDrawerActions
            canDelete={manageable}
            canEdit={manageable}
            canComplete={manageable && !completed}
            busy={busy}
            onDelete={() => void
  remove()}
            onClose={onClose}
            onEdit={() => {
              if (detail) onEdit(detail)
            }}
            onComplete={() => void
  complete()}
          />
        </aside>
      </div>
      {confirm.dialog}
    </>,
    document.body,
  )
}

function ReminderDrawerHeader({
  titleId,
  title,
  subtitle,
  status,
  closeRef,
  onClose,
}: {
  titleId: string
  title: string
  subtitle: string
  status: string
  closeRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
}) {
  return (
    <div className="act-reminder-head">
      <div className="act-reminder-kicker">{tx('CENTRO DE ACTIVIDAD · DETALLE DEL RECORDATORIO')}</div>
      <div className="act-reminder-headrow">
        <div>
          <h2 id={titleId}>{title}</h2>
          <div className="act-reminder-sub">{subtitle}</div>
        </div>
        <button ref={closeRef} type="button" className="act-reminder-close" onClick={onClose} aria-label={tx('Cerrar detalle del recordatorio')}>×</button>
      </div>
      <div className={`act-reminder-status ${status}`}>
        <i />
        {STATUS_LABEL[status] || status}
      </div>
    </div>
  )
}

function ReminderDrawerTabs({ tab, onTab }: { tab: 'details' | 'activity'; onTab: (tab: 'details' | 'activity') => void }) {
  return (
    <nav className="act-reminder-tabs" aria-label={tx('Secciones del recordatorio')}>
      <button type="button" className={`act-reminder-tab${tab === 'details' ? ' active' : ''}`} onClick={() => onTab('details')}>{tx('Detalles')}</button>
      <button type="button" className={`act-reminder-tab${tab === 'activity' ? ' active' : ''}`} onClick={() => onTab('activity')}>{tx('Actividad')}</button>
    </nav>
  )
}

function ReminderGeneralInfo({ event, detail }: { event: ReminderCalendarEvent; detail: ReminderDetail | null }) {
  const fields = [
    [tx('Tipo de actividad'), CATEGORY_LABEL[event.category] || event.category],
    [tx('Categoría'), CATEGORY_LABEL[event.category] || event.category],
    [tx('Fecha programada'), formatDate(event.date)],
    ['Hora', formatTime(event.time, event.allDay)],
    ['Prioridad', PRIORITY_LABEL[detail?.dbPriority || event.priority || ''] || detail?.dbPriority || event.priority || tx('No especificado')],
    ['Estado', STATUS_LABEL[event.status] || event.status],
    [tx('Empresa responsable'), display(event.company)],
    [tx('Origen o tipo de registro'), display(event.source)],
  ] as Array<[string, string]>
  if (detail?.channelTypes?.length) {
    fields.push(['Canales', detail.channelTypes.map((item) => CHANNEL_LABEL[item] || item).join(', ')])
  }
  return (
    <section className="act-reminder-card">
      <h3><i>▦</i>{tx('Información general')}</h3>
      <div className="act-reminder-fields">
        {fields.map(([label, value]) => (
          <div className={`act-reminder-field${value.length > 42 ? ' full' : ''}`} key={label}>
            <label>{label}</label>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
    </section>
  )
}

function ReminderDescription({ description }: { description: string }) {
  const text = description?.trim()
  const empty = !text || text === 'Sin descripción adicional'
  return (
    <section className="act-reminder-card">
      <h3><i>≡</i>{tx('Descripción y contexto')}</h3>
      <div className="act-reminder-desc">{empty ? tx('Sin descripción registrada') : text}</div>
    </section>
  )
}

function ReminderRelations({ event, detail }: { event: ReminderCalendarEvent; detail: ReminderDetail | null }) {
  const people = detail?.recipientsDetail ?? []
  const owner = people[0]
  const ownerName = owner?.displayName || event.owner
  const related = detail?.sourceRecordLabel || (event.entity && event.entity !== 'Sin destinatario' ? event.entity : '')
  return (
    <section className="act-reminder-card">
      <h3><i>♙</i>{tx('Responsables y relacionados')}</h3>
      {ownerName ? (
        <div className="act-reminder-people">
          <div className="act-reminder-avatar">{initials(ownerName)}</div>
          <div className="act-reminder-person">
            <strong>{ownerName}</strong>
            <small>{[owner?.roleLabel, owner?.areaLabel || event.owner].filter(Boolean).join(' · ') || tx('Responsable asignado')}</small>
          </div>
        </div>
      ) : (
        <div className="act-reminder-desc">{tx('Sin responsable asignado')}</div>
      )}
      {people.length > 1 ? (
        <div className="act-reminder-fields" style={{ marginTop: 12 }}>
          <div className="act-reminder-field full">
            <label>{tx('Destinatarios')}</label>
            <strong>{people.map((item) => item.displayName).join(', ')}</strong>
          </div>
        </div>
      ) : null}
      <div className="act-reminder-fields" style={{ marginTop: 12 }}>
        <div className="act-reminder-field">
          <label>{tx('Cliente / entidad')}</label>
          <strong>{related || tx('Sin referencia asociada')}</strong>
        </div>
        <div className="act-reminder-field">
          <label>{tx('Referencia vinculada')}</label>
          <strong>{detail?.sourceRecordId || event.source || tx('Sin referencia asociada')}</strong>
        </div>
      </div>
    </section>
  )
}

function ReminderTimeline({ detail, event }: { detail: ReminderDetail | null; event: ReminderCalendarEvent }) {
  const items = detail?.audit?.length
    ? detail.audit.map((item) => ({ title: item.summary, when: formatDateTime(item.at), extra: item.actor }))
    : detail?.createdAt
      ? [{ title: tx('Recordatorio registrado'), when: formatDateTime(detail.createdAt), extra: detail.createdByName }]
      : [{ title: tx('Estado actual: {v0}', { v0: STATUS_LABEL[event.status] || event.status }), when: formatDate(event.date), extra: null }]
  return (
    <section className="act-reminder-card">
      <h3><i>◷</i>{tx('Seguimiento')}</h3>
      {items.map((item, index) => (
        <div className="act-reminder-timeline" key={`${item.title}-${index}`}>
          <div className="act-reminder-rail" />
          <div>
            <p><b>{item.title}</b><br />{item.when}{item.extra ? ` · ${item.extra}` : ''}</p>
          </div>
        </div>
      ))}
      {!detail?.audit?.length && detail ? (
        <p className="act-reminder-desc">{tx('El historial de cambios se limita a los eventos registrados en auditoría.')}</p>
      ) : null}
    </section>
  )
}

function ReminderAudit({ detail }: { detail: ReminderDetail | null }) {
  if (!detail) {
    return (
      <section className="act-reminder-card">
        <h3><i>▤</i>{tx('Auditoría del registro')}</h3>
        <div className="act-reminder-desc">{tx('Este evento proviene de otro módulo y no tiene auditoría propia en el centro de actividad.')}</div>
      </section>
    )
  }
  return (
    <section className="act-reminder-card">
      <h3><i>▤</i>{tx('Auditoría del registro')}</h3>
      <div className="act-reminder-fields">
        {detail.createdByName ? (
          <div className="act-reminder-field">
            <label>{tx('Creado por')}</label>
            <strong>{detail.createdByName}</strong>
          </div>
        ) : null}
        <div className="act-reminder-field">
          <label>{tx('Fecha de creación')}</label>
          <strong>{formatDateTime(detail.createdAt)}</strong>
        </div>
        <div className="act-reminder-field">
          <label>{tx('Última actualización')}</label>
          <strong>{formatDateTime(detail.updatedAt)}</strong>
        </div>
        {detail.updatedByName ? (
          <div className="act-reminder-field">
            <label>{tx('Usuario que actualizó')}</label>
            <strong>{detail.updatedByName}</strong>
          </div>
        ) : null}
      </div>
    </section>
  )
}

function ReminderActivityTab({ detail, event }: { detail: ReminderDetail | null; event: ReminderCalendarEvent }) {
  if (!detail) {
    return (
      <section className="act-reminder-card">
        <h3><i>◷</i>{tx('Actividad')}</h3>
        <div className="act-reminder-desc">{tx('Este evento se origina en')} {event.source}{tx('. El historial de envíos pertenece a las programaciones del centro de actividad.')}</div>
      </section>
    )
  }
  const deliveries = detail.deliveries ?? []
  return (
    <section className="act-reminder-card">
      <h3><i>◷</i>{tx('Actividad')}</h3>
      {!deliveries.length ? (
        <div className="act-reminder-desc">{tx('No hay envíos registrados para este recordatorio.')}</div>
      ) : (
        deliveries.map((item) => (
          <div className="act-reminder-timeline" key={item.id}>
            <div className="act-reminder-rail" />
            <div>
              <p>
                <b>{CHANNEL_LABEL[item.channel] || item.channel} · {DELIVERY_LABEL[item.status] || item.status}</b>
                <br />
                {item.recipientName || tx('Destinatario')} · {formatDateTime(item.sentAt || item.scheduledAt)}
                {item.errorMessage ? ` · ${item.errorMessage}` : ''}
              </p>
            </div>
          </div>
        ))
      )}
    </section>
  )
}

function ReminderDrawerActions({
  canDelete,
  canEdit,
  canComplete,
  busy,
  onDelete,
  onClose,
  onEdit,
  onComplete,
}: {
  canDelete: boolean
  canEdit: boolean
  canComplete: boolean
  busy: 'complete' | 'delete' | null
  onDelete: () => void
  onClose: () => void
  onEdit: () => void
  onComplete: () => void
}) {
  return (
    <footer className="act-reminder-foot">
      <div>
        {canDelete ? (
          <button type="button" className="act-reminder-btn danger" disabled={busy !== null} onClick={onDelete}>
            {busy === 'delete' ? tx('Eliminando…') : tx('Eliminar')}
          </button>
        ) : <span />}
      </div>
      <div className="act-reminder-foot-actions">
        <button type="button" className="act-reminder-btn" onClick={onClose}>{tx('Cerrar')}</button>
        {canEdit ? <button type="button" className="act-reminder-btn" onClick={onEdit}>{tx('Editar')}</button> : null}
        {canComplete ? (
          <button type="button" className="act-reminder-btn primary" disabled={busy !== null} onClick={onComplete}>
            {busy === 'complete' ? tx('Guardando…') : tx('Marcar completado')}
          </button>
        ) : null}
      </div>
    </footer>
  )
}
