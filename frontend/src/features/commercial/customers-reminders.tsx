import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { Workspace } from '../shell/Workspace.tsx'
import { CustomersModuleHeader, type CustomersSection } from './customers-module-header.tsx'
import './customers-reminders.css'
import { platformTimeZone } from '../../shared/platform-clock.ts'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import { tx } from '../../shared/i18n/i18n.tsx'

type Kind = 'ALERT' | 'REMINDER'
type Direction = 'BEFORE' | 'AFTER' | 'SAME'
type Unit = 'DAY' | 'WEEK' | 'MONTH'
type TemplateContext = 'BEFORE' | 'SAME' | 'AFTER'

interface Metrics { configured: number; active: number; sentToday: number; pending: number; channel?: string; channelLabel?: string; uniqueChannel?: boolean }
interface SendProgress {
  mode?: 'RECIPIENTS' | 'MOMENTS'
  total: number
  sent: number
  pending: number
  failed: number
  skipped: number
  processed: number
  percent: number
  momentsCompleted?: number
  cycleKey?: string | null
  nextRunAt?: string | null
  lastExecutionAt?: string | null
  lastExecutionResult?: string | null
}
interface ReminderCard {
  id: string
  name: string
  description: string | null
  kind: Kind
  eventName: string
  status: string
  statusLabel: string
  sendSummary: string
  recipientSummary: string
  senderLabel: string
  senderStatus: string
  senderPhoneMasked?: string | null
  senderUsageLabel?: string | null
  companyName: string | null
  scheduledAt: string | null
  scheduledLocal?: string | null
  lastRunAt: string | null
  sentCount: number
  failedCount: number
  skippedCount: number
  sendGeneration?: number
  recipientCount?: number
  attachImage?: boolean
  imageOriginalName?: string | null
  repeatMonthly?: boolean
  momentCount?: number
  cycleKey?: string | null
  nextRunAt?: string | null
  lastExecutionAt?: string | null
  lastExecutionResult?: string | null
  progress?: SendProgress
}
interface EventOption { code: string; name: string; variables: string[]; dateLabel?: string; dateSource?: string | null }
interface SessionOption {
  id: string
  label: string
  sessionName: string
  phoneMasked: string | null
  status: string
  pairingState?: string | null
  selectable: boolean
  lastError: string | null
}
interface LookupData {
  districts: string[]
  services: Array<{ code: string; name: string }>
  companies: Array<{ id: string; legalName: string }>
}
interface MomentDraft {
  id?: string
  amount: string
  unit: Unit
  direction: Direction
  templateContext: TemplateContext
  messageBody: string
}
interface SelectedCustomer { id: string; displayName: string }
interface FormState {
  kind: Kind
  name: string
  description: string
  eventCode: string
  customEventName: string
  customEventDescription: string
  customEventDate: string
  customEventTime: string
  dateSource: string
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
  templateBefore: string
  templateSameDay: string
  templateAfter: string
  scheduledAt: string
  scheduledDate: string
  scheduledTime: string
  sendMode: 'NOW' | 'SCHEDULED'
  attachImage: boolean
  repeatMonthly: boolean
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
interface HistoryItem {
  id: string
  customerName: string
  customerCode: string
  serviceName: string | null
  eventDate: string
  scheduledAt: string
  sentAt: string | null
  status: string
  skipReason: string | null
  errorMessage: string | null
  attempts: number
  recipientPhone?: string | null
  providerMessageId?: string | null
  deliveryStatus?: string | null
  deliveredAt?: string | null
  readAt?: string | null
  attemptedAt?: string | null
  sendGeneration?: number
}

const DEFAULT_TEMPLATES = {
  BEFORE: 'Hola {{nombre_cliente}}, te saludamos de {{empresa}}. Te recordamos que el pago de tu servicio {{servicio}} vence el {{fecha_vencimiento}}. El importe correspondiente es {{monto}}. Puedes realizar el pago por los canales habituales. Gracias por confiar en nosotros.',
  SAME: 'Hola {{nombre_cliente}}, hoy {{fecha_vencimiento}} vence el pago de tu servicio {{servicio}} por {{monto}}. Te agradeceremos realizar el pago para mantener tu servicio activo. Saludos, {{empresa}}.',
  AFTER: 'Hola {{nombre_cliente}}, registramos que el pago de tu servicio {{servicio}}, con vencimiento {{fecha_vencimiento}} e importe {{monto}}, continúa pendiente. Por favor, regulariza tu situación. {{empresa}}.',
  ALERT: 'Hola {{nombre_cliente}}, te saludamos de {{empresa}}.',
}

const VARIABLE_LABELS: Record<string, string> = {
  nombre_cliente: 'Nombre del cliente',
  codigo_cliente: 'Código de cliente',
  empresa: 'Empresa responsable',
  monto: 'Importe de la obligación',
  fecha_vencimiento: 'Fecha de vencimiento',
  fecha_evento: 'Fecha del evento',
  servicio: 'Nombre del servicio',
  numero_documento: 'Número de documento',
  estado_servicio: 'Estado del servicio',
  fecha_actual: 'Fecha de ejecución',
}

function defaultMomentTemplate(direction: Direction) {
  if (direction === 'SAME')
  return DEFAULT_TEMPLATES.SAME
  if (direction === 'AFTER')
  return DEFAULT_TEMPLATES.AFTER
  return DEFAULT_TEMPLATES.BEFORE
}

function momentSummary(moment: MomentDraft) {
  if (moment.direction === 'SAME')
  return tx('El mismo día del evento')
  const unit = moment.unit === 'WEEK' ? (moment.amount === '1' ? 'semana' : 'semanas') : moment.unit === 'MONTH' ? (moment.amount === '1' ? 'mes' : 'meses') : moment.amount === '1' ? tx('día') : tx('días')
  const when = moment.direction === 'BEFORE' ? 'antes del evento' : tx('después del evento')
  return `${moment.amount || '0'} ${unit} ${when}`
}

function emptyForm(kind: Kind): FormState {
  return {
    kind,
    name: '',
    description: '',
    eventCode: kind === 'ALERT' ? 'ALERT' : '',
    customEventName: '',
    customEventDescription: '',
    customEventDate: '',
    customEventTime: '',
    dateSource: '',
    whatsappSessionId: '',
    recipientMode: 'GROUP',
    audienceType: 'ALL',
    statusFilter: 'ACTIVE',
    serviceFilter: 'ALL',
    companyFilter: '',
    districtFilter: '',
    customerIds: [],
    selectedCustomers: [],
    moments: kind === 'REMINDER' ? [
      { amount: '5', unit: 'DAY', direction: 'BEFORE', templateContext: 'BEFORE', messageBody: DEFAULT_TEMPLATES.BEFORE },
      { amount: '2', unit: 'DAY', direction: 'BEFORE', templateContext: 'BEFORE', messageBody: DEFAULT_TEMPLATES.BEFORE },
      { amount: '1', unit: 'DAY', direction: 'BEFORE', templateContext: 'BEFORE', messageBody: DEFAULT_TEMPLATES.BEFORE },
      { amount: '0', unit: 'DAY', direction: 'SAME', templateContext: 'SAME', messageBody: DEFAULT_TEMPLATES.SAME },
      { amount: '1', unit: 'DAY', direction: 'AFTER', templateContext: 'AFTER', messageBody: DEFAULT_TEMPLATES.AFTER },
    ] : [],
    messageBody: kind === 'ALERT' ? DEFAULT_TEMPLATES.ALERT : DEFAULT_TEMPLATES.BEFORE,
    templateBefore: DEFAULT_TEMPLATES.BEFORE,
    templateSameDay: DEFAULT_TEMPLATES.SAME,
    templateAfter: DEFAULT_TEMPLATES.AFTER,
    scheduledAt: '',
    scheduledDate: '',
    scheduledTime: '',
    sendMode: 'NOW',
    attachImage: false,
    repeatMonthly: false,
  }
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
  const [kindFilter, setKindFilter] = useState<'ALL' | Kind>('ALL')
  const [status, setStatus] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [chooserOpen, setChooserOpen] = useState(false)
  const [formKind, setFormKind] = useState<Kind | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ id: string; top: number; left: number } | null>(null)
  const [confirm, setConfirm] = useState<{ title: string; body: string; record?: string | null; confirmLabel?: string; action: () => Promise<void> } | null>(null)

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
    if (kindFilter !== 'ALL') params.set('kind', kindFilter)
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
      if (!cancelled) setError(caught instanceof ApiError ? caught.message : tx('No se pudieron cargar las alertas y recordatorios.'))
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [companyId, kindFilter, query, reloadKey, status])

  useEffect(() => {
    const processing = rules.some((rule) => (rule.kind === 'ALERT' && (rule.status === 'PENDING_SEND' || rule.status === 'SENDING')) || (rule.kind === 'REMINDER' && rule.status === 'ACTIVE'))
    if (!processing) return
    const timer = window.setInterval(() => {
      const params = new URLSearchParams()
      if (query.trim()) params.set('q', query.trim())
      if (status !== 'ALL') params.set('status', status)
      if (kindFilter !== 'ALL') params.set('kind', kindFilter)
      if (companyId) params.set('companyId', companyId)
      Promise.all([
        apiClient.getJson(`/api/v1/reminders/metrics${companyId ? `?companyId=${companyId}` : ''}`),
        apiClient.getJson(`/api/v1/reminders?${params.toString()}`),
      ]).then(([metricBody, listBody]) => {
        setMetrics(isMetrics(metricBody) ? metricBody : null)
        setRules(Array.isArray(listBody) ? listBody.filter(isCard) : [])
      }).catch(() => undefined)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [companyId, kindFilter, query, rules, status])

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

  async function changeStatus(rule: ReminderCard, next: string) {
    try {
      await apiClient.patchJson(`/api/v1/reminders/${rule.id}/status`, { status: next })
      setReloadKey((value) => value + 1)
    } catch (caught) {
      setToast(caught instanceof ApiError ? caught.message : tx('No se pudo actualizar el estado.'))
    }
  }

  return (
    <Workspace title={tx('Clientes')}>
      <CustomersModuleHeader section={section} onSection={onSection} />
      <div className="hisp-reminders">
        <div className="alerts-heading">
          <div>
            <div className="alerts-eyebrow">{tx('Gestión de clientes · Comunicaciones')}</div>
            <h2>{tx('Alertas y recordatorios')}</h2>
            <p>{tx('Administra avisos puntuales y comunicaciones programadas para tus clientes.')}</p>
          </div>
          {canManage ? <button type="button" className="btn primary create-alert" onClick={() => { setEditingId(null); setChooserOpen(true) }}>{tx('＋ Crear alerta')}</button> : null}
        </div>
        {toast ? <p className="toast">{toast}</p> : null}
        <section className="metrics">
          {loading && !metrics ? (
            <>
              <div className="metric skeleton" /><div className="metric skeleton" /><div className="metric skeleton" /><div className="metric skeleton" />
            </>
          ) : (
            <>
              <Metric label={tx('Configuraciones')} value={metrics?.configured} detail="Alertas y reglas creadas" icon="▤" delay={0} />
              <Metric label={tx('Recordatorios activos')} value={metrics?.active} detail="Reglas habilitadas para ejecución" icon="◷" delay={1} />
              <Metric label={tx('Mensajes enviados hoy')} value={metrics?.sentToday} detail="Envíos confirmados durante el día" icon="↗" delay={2} />
              <Metric label={tx('Pendientes de envío')} value={metrics?.pending} detail="Mensajes en cola o por programar" icon="⌛" delay={3} />
            </>
          )}
        </section>
        <section className="alerts-panel">
          <div className="alerts-panel-head">
            <div>
              <h3>{tx('Alertas y recordatorios configurados')}</h3>
              <p>{tx('Consulta el estado, remitente, destinatarios y resultado de cada comunicación.')}</p>
            </div>
            <span className="channel-pill">● {metrics?.channelLabel ?? tx('WhatsApp')}{metrics?.uniqueChannel === false ? '' : tx(' · Canal único')}</span>
          </div>
          <div className="alerts-toolbar">
            <input className="search" value={draftQuery} onChange={(event) => setDraftQuery(event.target.value)} placeholder={tx('⌕  Buscar por nombre, evento o descripción...')} />
            <div className="filters">
              {([['ALL', 'Todos'], ['ALERT', 'Alertas'], ['REMINDER', 'Recordatorios']] as const).map(([value, label]) => (
                <button key={value} type="button" className={`chip${kindFilter === value ? ' active' : ''}`} onClick={() => setKindFilter(value)}>{label}</button>
              ))}
            </div>
            <div className="filters">
              {([['ALL', tx('Todos los estados')], ['DRAFT', 'Borrador'], ['PENDING_SEND', tx('Por enviar')], ['SENDING', 'Procesando'], ['ACTIVE', 'Activa'], ['PAUSED', 'Pausada'], ['SENT', 'Enviada'], ['PARTIAL', tx('Envío parcial')], ['ERROR', 'Error'], ['CONFIG_ERROR', tx('Error de configuración')], ['CANCELLED', 'Cancelada']] as const).map(([value, label]) => (
                <button key={value} type="button" className={`chip${status === value ? ' active' : ''}`} onClick={() => setStatus(value)}>{label}</button>
              ))}
            </div>
          </div>
          {loading ? (
            <div className="rule-list">
              <div className="alert-card skeleton-card" /><div className="alert-card skeleton-card" /><div className="alert-card skeleton-card" />
            </div>
          ) : null}
          {error ? (
            <div className="empty-panel">
              <b>{tx('No se pudieron cargar las alertas y recordatorios')}</b>
              <p>{error}</p>
              <button type="button" className="btn" onClick={() => setReloadKey((value) => value + 1)}>{tx('Reintentar')}</button>
            </div>
          ) : null}
          {!loading && !error && rules.length === 0 && !query && kindFilter === 'ALL' && status === 'ALL' ? (
            <div className="empty-panel">
              <span className="empty-icon">✉</span>
              <b>{tx('Aún no hay alertas ni recordatorios')}</b>
              <p>{tx('Cree la primera alerta para comunicar un aviso puntual a sus clientes.')}</p>
              {canManage ? <button type="button" className="btn primary" onClick={() => { setEditingId(null); setChooserOpen(true) }}>{tx('Crear alerta')}</button> : null}
            </div>
          ) : null}
          {!loading && !error && rules.length === 0 && (query || kindFilter !== 'ALL' || status !== 'ALL') ? (
            <div className="empty-panel">
              <b>{tx('No se encontraron alertas con los filtros seleccionados.')}</b>
              <button type="button" className="btn" onClick={() => { setDraftQuery(''); setQuery(''); setKindFilter('ALL'); setStatus('ALL') }}>{tx('Limpiar filtros')}</button>
            </div>
          ) : null}
          {!loading && !error && rules.length > 0 ? (
            <div className="rule-list">
              {rules.map((rule, index) => (
                <AlertRecordCard
                  key={rule.id}
                  rule={rule}
                  index={index}
                  onDetail={() => setDetailId(rule.id)}
                  onMenu={(box) => setMenu({ id: rule.id, top: box.bottom + 6, left: Math.max(12, box.right - 188) })}
                />
              ))}
            </div>
          ) : null}
        </section>
      </div>
      {menu ? createPortal(
        <div className="rule-menu" style={{ top: menu.top, left: menu.left }} onClick={(event) => event.stopPropagation()}>
          <button type="button" onClick={() => { setDetailId(menu.id); setMenu(null) }}>{tx('Ver historial')}</button>
          {canManage ? <button type="button" onClick={() => { const rule = rules.find((item) => item.id === menu.id); setMenu(null); if (rule) { setEditingId(rule.id); setFormKind(rule.kind) } }}>{tx('Editar')}</button> : null}
          {canManage ? <button type="button" onClick={() => { void
  duplicate(menu.id) }}>{tx('Duplicar')}</button> : null}
          {(() => {
            const rule = rules.find((item) => item.id === menu.id)
  if (!canManage || !rule)
  return null
    return (
              <>
                {rule.kind === 'REMINDER' && (rule.status === 'ACTIVE' || rule.status === 'PAUSED' || rule.status === 'DRAFT') ? (
                  <button type="button" onClick={() => { setMenu(null); void
  changeStatus(rule, rule.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE') }}>{rule.status === 'ACTIVE' ? tx('Pausar regla') : tx('Activar regla')}</button>
                ) : null}
                {rule.kind === 'ALERT' && (rule.status === 'DRAFT' || rule.status === 'PENDING_SEND' || rule.status === 'PARTIAL' || rule.status === 'ERROR') ? (
                  <button type="button" onClick={() => { setMenu(null); void
  changeStatus(rule, rule.status === 'PENDING_SEND' ? 'CANCELLED' : 'PENDING_SEND') }}>{rule.status === 'PENDING_SEND' ? tx('Cancelar envío') : rule.status === 'PARTIAL' || rule.status === 'ERROR' ? tx('Reintentar fallidos') : tx('Confirmar envío')}</button>
                ) : null}
                <button type="button" onClick={() => { const id = menu.id;
  const rule = rules.find((item) => item.id === id); setMenu(null); setConfirm({ title: tx('Eliminar configuración'), body: tx('La configuración dejará de programar mensajes. El historial de envíos se conservará.'), record: rule?.name, confirmLabel: tx('Eliminar'), action: async () => { await apiClient.deleteJson(`/api/v1/reminders/${id}`); setReloadKey((value) => value + 1) } }) }}>{tx('Eliminar')}</button>
              </>
            )
          })()}
        </div>,
        document.body,
      ) : null}
      {chooserOpen ? (
        <div className="rule-overlay" onClick={() => setChooserOpen(false)}>
          <section className="rule-modal chooser-modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <header className="rule-modal-head">
              <div>
                <div className="eyebrow">{tx('NUEVA COMUNICACIÓN')}</div>
                <h2>{tx('¿Qué desea crear?')}</h2>
                <p>{tx('Elija el tipo antes de completar el formulario. Cada opción abre campos distintos.')}</p>
              </div>
              <button type="button" className="rule-close" onClick={() => setChooserOpen(false)} aria-label={tx('Cerrar')}>×</button>
            </header>
            <div className="rule-modal-body chooser-grid">
              <button type="button" className="chooser-card" onClick={() => { setFormKind('ALERT'); setChooserOpen(false) }}>
                <b>{tx('Nueva alerta')}</b>
                <small>{tx('Aviso puntual o segmentado: mantenimiento, interrupción, cambio de horario o comunicado comercial.')}</small>
              </button>
              <button type="button" className="chooser-card" onClick={() => { setFormKind('REMINDER'); setChooserOpen(false) }}>
                <b>{tx('Nuevo recordatorio')}</b>
                <small>{tx('Regla automática según vencimientos, contratos, instalaciones u otros eventos con fecha real.')}</small>
              </button>
            </div>
          </section>
        </div>
      ) : null}
      {formKind ? (
        <CommunicationFormModal
          kind={formKind}
          reminderId={editingId}
          companyId={companyId}
          onClose={() => { setFormKind(null); setEditingId(null) }}
          onSaved={(message) => { setFormKind(null); setEditingId(null); setToast(message); setReloadKey((value) => value + 1) }}
        />
      ) : null}
      {detailId ? <HistoryModal reminderId={detailId} onClose={() => setDetailId(null)} /> : null}
      {confirm ? <ConfirmDialog title={confirm.title} body={confirm.body} record={confirm.record} confirmLabel={confirm.confirmLabel} onCancel={() => setConfirm(null)} onConfirm={async () => { await confirm.action(); setConfirm(null) }} /> : null}
    </Workspace>
  )

  async function duplicate(id: string) {
    setMenu(null)
    try {
      await apiClient.postJson(`/api/v1/reminders/${id}/duplicate`, {})
      setToast(tx('Copia guardada como borrador.'))
      setReloadKey((value) => value + 1)
    } catch (caught) {
      setToast(caught instanceof ApiError ? caught.message : tx('No se pudo duplicar la configuración.'))
    }
  }
}

function Metric({ label, value, detail, icon, delay }: { label: string; value?: number; detail: string; icon: string; delay: number }) {
  return (
    <div className="metric" style={{ animationDelay: `${delay * 70}ms` }}>
      <span className="kicon">{icon}</span>
      <div className="label">{label}</div>
      <div className="value">{typeof value === 'number' ? value : '0'}</div>
      <div className="detail">{detail}</div>
    </div>
  )
}

function AlertRecordCard({
  rule, index, onDetail, onMenu,
}: {
  rule: ReminderCard
  index: number
  onDetail: () => void
  onMenu: (box: DOMRect) => void
}) {
  const recipients = rule.recipientCount ?? 0
  const lastRun = rule.kind === 'REMINDER'
    ? (rule.lastExecutionAt ? `${formatDateTime(rule.lastExecutionAt)}${rule.lastExecutionResult ? ` · ${rule.lastExecutionResult}` : ''}` : (rule.status === 'DRAFT' ? tx('Pendiente') : tx('Sin ejecución')))
    : (rule.lastRunAt ? formatDateTime(rule.lastRunAt) : (rule.status === 'DRAFT' || rule.status === 'PENDING_SEND' ? tx('Pendiente') : tx('Sin ejecución')))
  const result = rule.kind === 'REMINDER'
    ? tx('{v0} enviados · {v1} omitidos · {v2} pendientes · {v3} fallidos', { v0: rule.progress?.sent ?? rule.sentCount, v1: rule.progress?.skipped ?? rule.skippedCount, v2: rule.progress?.pending ?? 0, v3: rule.progress?.failed ?? rule.failedCount })
    : tx('{v0} enviados · {v1} fallidos', { v0: rule.progress?.sent ?? rule.sentCount, v1: rule.progress?.failed ?? rule.failedCount })
  const nextRun = rule.nextRunAt ? formatDateTime(rule.nextRunAt) : (rule.status === 'ACTIVE' ? tx('Sin envío pendiente') : tx('Pendiente'))
  return (
    <article className="alert-card" style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
      <div className="alert-cover">
        <div className="coverrow">
          <span className="kind">{rule.kind === 'ALERT' ? tx('Comunicación · Alerta puntual') : tx('Comunicación · Recordatorio automático')}</span>
          <span className={`status-badge ${statusTone(rule.status)}`}>{statusMark(rule.status)} {rule.statusLabel}</span>
        </div>
        <div className="alert-title" title={rule.name}>{rule.name}</div>
        <div className="alert-desc" title={rule.description || ''}>{rule.description || (rule.kind === 'ALERT' ? tx('Comunicación puntual por WhatsApp.') : tx('Regla automática según la fecha del evento.'))}</div>
      </div>
      <div className="alert-body">
        <div className="alert-meta">
          <Meta label={tx('Evento')} value={rule.eventName} />
          {rule.kind === 'REMINDER' ? <Meta label={tx('Secuencia')} value={tx('{v0} momentos programados', { v0: rule.momentCount ?? rule.progress?.total ?? 0 })} /> : <Meta label={tx('Modalidad')} value={rule.sendSummary} />}
          <Meta label={tx('Destinatarios')} value={recipients === 1 ? '1 cliente' : `${recipients} clientes`} />
          {rule.kind === 'REMINDER' ? <Meta label={tx('Repetición')} value={rule.repeatMonthly ? tx('Mensual activada') : tx('Mensual desactivada')} /> : <Meta label={tx('Empresa')} value={rule.companyName || tx('Empresa activa')} />}
          {rule.kind === 'REMINDER' ? <Meta label={tx('Próxima ejecución')} value={nextRun} /> : <Meta label={tx('Última ejecución')} value={lastRun} />}
          {rule.kind === 'REMINDER' ? <Meta label={tx('Última ejecución')} value={lastRun} /> : <Meta label={tx('Resultado')} value={result} />}
          {rule.kind === 'REMINDER' ? <Meta label={tx('Resultado')} value={result} /> : null}
        </div>
        <div className="alert-sender">
          <span className="wa">WA</span>
          <div>
            <b>{rule.senderLabel ? tx('Remitente: {v0}', { v0: rule.senderLabel }) : tx('Sin remitente asignado')}</b>
            <small>{rule.senderLabel ? `${rule.senderPhoneMasked || tx('Número no publicado')} · ${sessionStatusLabel(rule.senderStatus)}` : tx('Asigne una sesión de WhatsApp para enviar.')}</small>
          </div>
        </div>
        <SendProgressBar progress={rule.progress} status={rule.status} kind={rule.kind} />
      </div>
      <div className="alert-foot">
        <span className="footleft"><i className="dot" /> {rule.senderUsageLabel || tx('WhatsApp')}</span>
        <div className="actions">
          <button type="button" className="ibtn" title={tx('Ver detalles')} aria-label={tx('Ver detalles')} onClick={onDetail}>↗</button>
          <button
            type="button"
            className="ibtn"
            title={tx('Más opciones')}
            aria-label={tx('Más opciones')}
            onClick={(event) => {
              event.stopPropagation()
              onMenu(event.currentTarget.getBoundingClientRect())
            }}
          >···</button>
        </div>
      </div>
    </article>
  )
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="mlabel">{label}</div>
      <div className="mvalue" title={value}>{value}</div>
    </div>
  )
}

function CommunicationFormModal({ kind, reminderId, companyId, onClose, onSaved }: {
  kind: Kind
  reminderId: string | null
  companyId: string | null
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const { ask, dialog } = useConfirmDialog()
  const [form, setForm] = useState<FormState>(() => emptyForm(kind))
  const [baseline, setBaseline] = useState(JSON.stringify(emptyForm(kind)))
  const [events, setEvents] = useState<EventOption[]>([])
  const [sessions, setSessions] = useState<SessionOption[]>([])
  const [lookups, setLookups] = useState<LookupData>({ districts: [], services: [{ code: 'ALL', name: 'Todos los servicios' }], companies: [] })
  const [count, setCount] = useState<number | null>(null)
  const [preview, setPreview] = useState<{ message: string; demoLabel: string; unresolved: string[]; values: Record<string, string> } | null>(null)
  const [previewMoment, setPreviewMoment] = useState(0)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [askClose, setAskClose] = useState(false)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [existingImage, setExistingImage] = useState(false)
  const [imageName, setImageName] = useState<string | null>(null)
  const messageRef = useRef<HTMLTextAreaElement>(null)
  const caretRef = useRef({ start: 0, end: 0, ready: false })
  const dirty = JSON.stringify(form) !== baseline
  const event = events.find((item) => item.code === form.eventCode)
  const variables = kind === 'ALERT'
    ? ['nombre_cliente', 'codigo_cliente', 'empresa', 'fecha_actual']
    : (event?.variables ?? [])

  useEffect(() => {
    const params = companyId ? `?companyId=${companyId}` : ''
    Promise.all([
      apiClient.getJson('/api/v1/reminders/events'),
      apiClient.getJson(`/api/v1/whatsapp/sessions${params}`),
      apiClient.getJson(`/api/v1/reminders/lookups${params}`),
      reminderId ? apiClient.getJson(`/api/v1/reminders/${reminderId}`) : Promise.resolve(null),
    ]).then(([eventBody, sessionBody, lookupBody, detailBody]) => {
      if (eventBody && typeof eventBody === 'object' && 'events' in eventBody && Array.isArray(eventBody.events)) {
        setEvents(eventBody.events.filter(isEvent))
        if ('defaultTemplates' in eventBody && eventBody.defaultTemplates && typeof eventBody.defaultTemplates === 'object') {
          const templates = eventBody.defaultTemplates as Record<string, string>
          if (!reminderId) {
            setForm((current) => ({
              ...current,
              messageBody: current.kind === 'ALERT' ? (templates.ALERT || current.messageBody) : current.messageBody,
              templateBefore: templates.BEFORE || current.templateBefore,
              templateSameDay: templates.SAME || current.templateSameDay,
              templateAfter: templates.AFTER || current.templateAfter,
              moments: current.moments.map((moment) => ({
                ...moment,
                messageBody: moment.direction === 'SAME'
                  ? (templates.SAME || moment.messageBody)
                  : moment.direction === 'AFTER'
                    ? (templates.AFTER || moment.messageBody)
                    : (templates.BEFORE || moment.messageBody),
              })),
            }))
          }
        }
      }
      setSessions(Array.isArray(sessionBody) ? sessionBody.filter(isSession) : [])
      if (isLookups(lookupBody)) setLookups(lookupBody)
      if (detailBody && isDetail(detailBody)) {
        const next = detailToForm(detailBody)
        setForm(next)
        setBaseline(JSON.stringify(next))
        const detail = detailBody as { hasImage?: boolean; imageOriginalName?: string | null; attachImage?: boolean }
        setExistingImage(Boolean(detail.hasImage))
        setImageName(detail.imageOriginalName ?? null)
        if (detail.hasImage && reminderId) {
          void
  apiClient.getBlob(`/api/v1/reminders/${reminderId}/image`).then((blob) => {
            setImagePreview(URL.createObjectURL(blob))
          }).catch(() => undefined)
        }
      }
    }).catch(() => undefined)
  }, [companyId, reminderId])

  useEffect(() => {
    if (form.recipientMode !== 'GROUP' && form.kind !== 'REMINDER') return
    const timer = window.setTimeout(() => {
      void
  apiClient.postJson('/api/v1/reminders/recipients/count', {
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
  }, [companyId, form.audienceType, form.companyFilter, form.districtFilter, form.kind, form.recipientMode, form.serviceFilter, form.statusFilter])

  useEffect(() => {
    const onKey = (eventKey: KeyboardEvent) => {
      if (eventKey.key !== 'Escape') return
      if (pickerOpen || preview) return
      requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function requestClose() {
    if (dirty) setAskClose(true)
    else onClose()
  }

  function currentTemplate(context: TemplateContext | 'ALERT', momentIndex = previewMoment) {
    if (context === 'ALERT' || kind === 'ALERT')
  return form.messageBody
    return form.moments[momentIndex]?.messageBody ?? form.moments[0]?.messageBody ?? ''
  }

  function rememberCaret() {
    const field = messageRef.current
    if (!field) return
    caretRef.current = { start: field.selectionStart, end: field.selectionEnd, ready: true }
  }

  function insertVariable(name: string, context: TemplateContext | 'ALERT', momentIndex = previewMoment) {
    const token = `{{${name}}}`
    const field = messageRef.current
    const value = currentTemplate(context, momentIndex)
    const focused = Boolean(field && document.activeElement === field)
    const start = focused ? field!.selectionStart : caretRef.current.ready ? caretRef.current.start : value.length
    const end = focused ? field!.selectionEnd : caretRef.current.ready ? caretRef.current.end : start
    const next = `${value.slice(0, start)}${token}${value.slice(end)}`
    caretRef.current = { start: start + token.length, end: start + token.length, ready: true }
    if (kind === 'ALERT' || context === 'ALERT') setForm({ ...form, messageBody: next })
    else {
      setForm({
        ...form,
        messageBody: momentIndex === 0 ? next : form.messageBody,
        moments: form.moments.map((moment, index) => index === momentIndex ? { ...moment, messageBody: next } : moment),
      })
    }
    window.setTimeout(() => {
      field?.focus()
      const cursor = start + token.length
      field?.setSelectionRange(cursor, cursor)
    }, 0)
  }

  async function save(activate: boolean) {
    const nextErrors = validateForm(form, sessions, activate)
    if (form.kind === 'ALERT' && form.attachImage && !imageFile && !existingImage) nextErrors.image = 'Seleccione la imagen que se adjuntará al mensaje.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    setSaving(true)
    try {
      const payload = {
        companyId: companyId ?? undefined,
        kind: form.kind,
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        eventCode: form.kind === 'ALERT' ? 'ALERT' : form.eventCode,
        whatsappSessionId: form.whatsappSessionId,
        recipientMode: form.kind === 'REMINDER' ? 'GROUP' : form.recipientMode,
        audienceType: form.kind === 'REMINDER' || form.recipientMode === 'GROUP' ? form.audienceType : undefined,
        audienceFilters: form.kind === 'REMINDER' || form.recipientMode === 'GROUP' ? {
          status: form.statusFilter,
          service: form.serviceFilter,
          companyId: form.companyFilter || undefined,
          district: form.districtFilter || undefined,
        } : undefined,
        customerIds: form.kind !== 'REMINDER' && form.recipientMode === 'MANUAL' ? form.customerIds : undefined,
        moments: form.kind === 'REMINDER' ? form.moments.map((moment) => ({
          id: moment.id,
          amount: moment.direction === 'SAME' ? 0 : Number(moment.amount),
          unit: moment.unit,
          direction: moment.direction,
          templateContext: moment.templateContext,
          messageBody: moment.messageBody.trim(),
        })) : undefined,
        messageBody: form.kind === 'ALERT' ? form.messageBody.trim() : (form.moments[0]?.messageBody.trim() ?? ''),
        templateBefore: form.kind === 'REMINDER' ? (form.moments.find((moment) => moment.direction === 'BEFORE')?.messageBody.trim() || form.moments[0]?.messageBody.trim()) : undefined,
        templateSameDay: form.kind === 'REMINDER' ? (form.moments.find((moment) => moment.direction === 'SAME')?.messageBody.trim() || form.moments[0]?.messageBody.trim()) : undefined,
        templateAfter: form.kind === 'REMINDER' ? (form.moments.find((moment) => moment.direction === 'AFTER')?.messageBody.trim() || form.moments[0]?.messageBody.trim()) : undefined,
        customEventName: form.eventCode === 'CUSTOM' ? form.customEventName.trim() : undefined,
        customEventDescription: form.eventCode === 'CUSTOM' ? form.customEventDescription.trim() || undefined : undefined,
        customEventAt: form.eventCode === 'CUSTOM' ? `${form.customEventDate}T${form.customEventTime}` : undefined,
        scheduledAt: form.kind === 'ALERT' && form.sendMode === 'SCHEDULED' ? `${form.scheduledDate}T${form.scheduledTime}` : undefined,
        attachImage: form.kind === 'ALERT' ? form.attachImage : false,
        repeatMonthly: form.kind === 'REMINDER' ? form.repeatMonthly : false,
        activate: activate && !(form.kind === 'ALERT' && form.attachImage && Boolean(imageFile)),
      }
      const saved = reminderId
        ? await apiClient.patchJson(`/api/v1/reminders/${reminderId}`, payload)
        : await apiClient.postJson('/api/v1/reminders', payload)
      const savedId = saved && typeof saved === 'object' && 'id' in saved && typeof saved.id === 'string' ? saved.id : reminderId
      if (form.kind === 'ALERT' && form.attachImage && imageFile && savedId) {
        const data = new FormData()
        data.append('file', imageFile)
        await apiClient.postForm(`/api/v1/reminders/${savedId}/image`, data)
      }
      if (form.kind === 'ALERT' && !form.attachImage && existingImage && savedId) {
        await apiClient.deleteJson(`/api/v1/reminders/${savedId}/image`)
      }
      if (activate && form.kind === 'ALERT' && form.attachImage && imageFile && savedId) {
        await apiClient.patchJson(`/api/v1/reminders/${savedId}/status`, { status: 'PENDING_SEND' })
      }
      onSaved(activate
        ? (form.kind === 'ALERT' ? tx('Alerta confirmada. El envío por WhatsApp se inició; el progreso se actualizará en la tarjeta.') : tx('Regla guardada y activada.'))
        : (form.kind === 'ALERT' ? tx('Alerta guardada como borrador.') : tx('Recordatorio guardado como borrador.')))
    } catch (caught) {
      setErrors({ form: caught instanceof ApiError ? caught.message : tx('No se pudo guardar la configuración.') })
    } finally {
      setSaving(false)
    }
  }

  async function showPreview(context: TemplateContext | 'ALERT', momentIndex = previewMoment) {
    setPreviewMoment(momentIndex)
    try {
      const body = await apiClient.postJson('/api/v1/reminders/preview', {
        eventCode: form.kind === 'ALERT' ? 'ALERT' : form.eventCode,
        messageBody: currentTemplate(context, momentIndex),
        recipientMode: form.kind === 'REMINDER' ? 'GROUP' : form.recipientMode,
        audienceType: form.audienceType,
        companyId: companyId ?? undefined,
        customerIds: form.customerIds,
      })
      if (body && typeof body === 'object' && 'message' in body && 'demoLabel' in body) {
        setPreview({
          message: String(body.message),
          demoLabel: String(body.demoLabel),
          unresolved: 'unresolved' in body && Array.isArray(body.unresolved) ? body.unresolved.filter((item): item is string => typeof item === 'string') : [], values: 'values' in body && body.values && typeof body.values === 'object' ? body.values as Record<string, string> : {},
        })
      }
    } catch (caught) {
      setErrors({ messageBody: caught instanceof ApiError ? caught.message : tx('No se pudo generar la vista previa.') })
    }
  }

  const selectedNames = form.selectedCustomers.slice(0, 3).map((item) => item.displayName).join(' · ')
  return createPortal(
    <>
      <div className="rule-overlay" onClick={requestClose}>
        <section className="rule-modal form-modal" role="dialog" aria-modal="true" aria-labelledby="reminderFormTitle" onClick={(event) => event.stopPropagation()}>
          <header className="rule-modal-head">
            <div>
              <div className="eyebrow">{kind === 'ALERT' ? tx('ALERTA PUNTUAL') : tx('RECORDATORIO AUTOMÁTICO')}</div>
              <h2 id="reminderFormTitle">{reminderId ? (kind === 'ALERT' ? tx('Editar alerta') : tx('Editar recordatorio')) : (kind === 'ALERT' ? tx('Nueva alerta') : tx('Nuevo recordatorio'))}</h2>
              <p>{kind === 'ALERT' ? tx('Prepare un aviso para un grupo de clientes. No se convierte en una secuencia recurrente de cobro.') : tx('Configure una regla que evalúa cada cliente y servicio con su propia fecha.')}</p>
            </div>
            <button type="button" className="rule-close" onClick={requestClose} aria-label={tx('Cerrar')}>×</button>
          </header>
          <div className="rule-modal-body">
            <section className="form-section">
              <h3>{tx('1. Identificación')}</h3>
              <p>{kind === 'ALERT' ? tx('Nombre y propósito del aviso.') : tx('Nombre y propósito de la regla.')}</p>
              <div className="rule-form-grid">
                <div className="rule-field full">
                  <label htmlFor="reminderName">{kind === 'ALERT' ? tx('Nombre de la alerta *') : tx('Nombre del recordatorio *')}</label>
                  <input id="reminderName" value={form.name} maxLength={120} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                  {errors.name ? <div className="rule-error">{errors.name}</div> : null}
                </div>
                <div className="rule-field full">
                  <label htmlFor="reminderDescription">{tx('Descripción')}</label>
                  <input id="reminderDescription" value={form.description} maxLength={240} onChange={(event) => setForm({ ...form, description: event.target.value })} />
                </div>
              </div>
            </section>

            {kind === 'REMINDER' ? (
              <section className="form-section">
                <h3>{tx('2. Evento que activa el recordatorio')}</h3>
                <p>{form.eventCode === 'CUSTOM' ? tx('Registre el evento y la fecha que usará la secuencia de envíos.') : tx('La fecha debe provenir de un registro real del sistema.')}</p>
                <div className="rule-form-grid">
                  <div className="rule-field">
                    <label htmlFor="reminderEvent">{tx('Evento *')}</label>
                    <select id="reminderEvent" value={form.eventCode} onChange={(event) => setForm({ ...form, eventCode: event.target.value, dateSource: '' })}>
                      <option value="">{tx('Seleccionar evento')}</option>
                      {events.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
                    </select>
                    {errors.eventCode ? <div className="rule-error">{errors.eventCode}</div> : null}
                  </div>
                  {form.eventCode !== 'CUSTOM' ? (
                    <div className="rule-field">
                      <label>{tx('Fuente de fecha')}</label>
                      <input readOnly value={event?.dateLabel || tx('Se define al elegir el evento')} />
                    </div>
                  ) : null}
                </div>
                {form.eventCode === 'CUSTOM' ? (
                  <div className="rule-form-grid custom-event">
                    <div className="rule-field">
                      <label htmlFor="customEventName">{tx('Nombre del evento *')}</label>
                      <input id="customEventName" value={form.customEventName} maxLength={120} onChange={(event) => setForm({ ...form, customEventName: event.target.value })} />
                      {errors.customEventName ? <div className="rule-error">{errors.customEventName}</div> : null}
                    </div>
                    <div className="rule-field">
                      <label htmlFor="customEventDescription">{tx('Descripción del evento')}</label>
                      <input id="customEventDescription" value={form.customEventDescription} maxLength={240} onChange={(event) => setForm({ ...form, customEventDescription: event.target.value })} />
                    </div>
                    <div className="rule-field">
                      <label htmlFor="customEventDate">{tx('Fecha y hora del evento *')}</label>
                      <input id="customEventDate" type="date" value={form.customEventDate} onChange={(event) => setForm({ ...form, customEventDate: event.target.value })} />
                      {errors.customEventDate ? <div className="rule-error">{errors.customEventDate}</div> : null}
                    </div>
                    <div className="rule-field">
                      <label htmlFor="customEventTime">{tx('Hora *')}</label>
                      <input id="customEventTime" type="time" value={form.customEventTime} onChange={(event) => setForm({ ...form, customEventTime: event.target.value })} />
                      {errors.customEventTime ? <div className="rule-error">{errors.customEventTime}</div> : null}
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}

            <section className="form-section">
              <h3>{kind === 'ALERT' ? tx('2. Remitente de WhatsApp') : tx('3. Remitente de WhatsApp')}</h3>
              <p>{tx('Seleccione una sesión Baileys disponible para la empresa.')}</p>
              <div className="sender-panel">
                <div className="sender-panel-head">
                  <div><b>{tx('Sesiones disponibles')}</b><small>{tx('El número se muestra enmascarado. Solo las sesiones conectadas pueden activar envíos.')}</small></div>
                  <span className="sender-status">{sessions.filter((item) => item.selectable).length} conectadas</span>
                </div>
                {sessions.length === 0 ? (
                  <div className="empty-session">
                    <b>{tx('No hay sesiones de WhatsApp disponibles')}</b>
                    <p>{tx('Un administrador debe registrar y conectar una sesión en la administración de WhatsApp. Mientras no exista una sesión operativa no se pueden activar envíos.')}</p>
                  </div>
                ) : null}
                <div className="sender-options">
                  {sessions.map((session) => (
                    <label key={session.id} className={`sender-option${form.whatsappSessionId === session.id ? ' selected' : ''}${session.selectable ? '' : ' disabled'}`}>
                      <input type="radio" name="sender" disabled={!session.selectable} checked={form.whatsappSessionId === session.id} onChange={() => setForm({ ...form, whatsappSessionId: session.id })} />
                      <span className="sender-icon">WA</span>
                      <span className="sender-copy">
                        <b>{session.label}</b>
                        <small>{session.phoneMasked || tx('Número no publicado')} · {sessionStatusLabel(session.pairingState === 'RECONNECTING' ? 'RECONNECTING' : session.status)}</small>
                      </span>
                      <span className={`sender-state${form.whatsappSessionId === session.id ? '' : ' muted'}`}>{form.whatsappSessionId === session.id ? tx('Seleccionado') : session.selectable ? tx('Disponible') : session.pairingState === 'RECONNECTING' || session.status === 'CONNECTING' ? tx('Reconectando') : tx('No disponible')}</span>
                    </label>
                  ))}
                </div>
                {errors.whatsappSessionId ? <div className="rule-error">{errors.whatsappSessionId}</div> : null}
              </div>
            </section>

            <section className="form-section">
              <h3>{kind === 'ALERT' ? tx('3. Destinatarios') : tx('4. Alcance y destinatarios')}</h3>
              <p>{kind === 'ALERT' ? tx('Seleccione un grupo mediante filtros o elija clientes de forma manual.') : tx('La regla se aplicará a los clientes y servicios actuales y futuros que cumplan los filtros. No es necesario elegir cada cliente.')}</p>
              {kind === 'ALERT' ? (
                <div className="rule-field full recipient-mode-block">
                  <label htmlFor="recipientMode">{tx('Tipo de destinatarios *')}</label>
                  <select id="recipientMode" value={form.recipientMode} onChange={(event) => setForm({ ...form, recipientMode: event.target.value as FormState['recipientMode'] })}>
                    <option value="GROUP">{tx('Grupo de clientes (filtros)')}</option>
                    <option value="MANUAL">{tx('Selección manual de clientes')}</option>
                  </select>
                </div>
              ) : null}
              {form.recipientMode === 'GROUP' || kind === 'REMINDER' ? (
                <div className="rule-field full recipient-target-block">
                  <span className="audience-type-label">{tx('Tipo de destinatario *')}</span>
                  <div className="audience-type-grid">
                    {([['ALL', 'Todos', tx('Clientes domésticos y corporativos.')], ['DOMESTIC', tx('Domésticos'), tx('Clientes residenciales.')], ['CORPORATE', 'Corporativos', tx('Empresas y organizaciones.')]] as const).map(([value, title, detail]) => (
                      <label key={value} className={`audience-type${form.audienceType === value ? ' selected' : ''}`}>
                        <input type="radio" name="audienceType" checked={form.audienceType === value} onChange={() => setForm({ ...form, audienceType: value, recipientMode: 'GROUP' })} />
                        <span><b>{title}</b><small>{detail}</small></span>
                      </label>
                    ))}
                  </div>
                  <div className="audience-filters">
                    <div className="rule-field"><label>{tx('Estado del cliente o cobranza')}</label><select value={form.statusFilter} onChange={(event) => setForm({ ...form, statusFilter: event.target.value as FormState['statusFilter'] })}><option value="ACTIVE">{tx('Activos')}</option><option value="ALL">{tx('Todos los estados')}</option><option value="DEBT">{tx('Con deuda pendiente')}</option><option value="SUSPENDED">{tx('Con servicio suspendido')}</option></select></div>
                    <div className="rule-field"><label>{tx('Servicio')}</label><select value={form.serviceFilter} onChange={(event) => setForm({ ...form, serviceFilter: event.target.value })}>{lookups.services.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</select></div>
                    <div className="rule-field"><label>{tx('Empresa responsable')}</label><select value={form.companyFilter} onChange={(event) => setForm({ ...form, companyFilter: event.target.value })}><option value="">{tx('Empresa activa')}</option>{lookups.companies.map((item) => <option key={item.id} value={item.id}>{item.legalName}</option>)}</select></div>
                    <div className="rule-field"><label>{tx('Ubicación')}</label><select value={form.districtFilter} onChange={(event) => setForm({ ...form, districtFilter: event.target.value })}><option value="">{tx('Todos los distritos')}</option>{lookups.districts.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
                  </div>
                  <div className="audience-preview"><span><b>{tx('Clientes que cumplen los filtros')}</b><small>{tx('Los recordatorios se evaluarán después por servicio y fecha.')}</small></span><strong>{count == null ? tx('— clientes') : `${count} clientes`}</strong></div>
                </div>
              ) : (
                <div className="manual-selection-card recipient-target-block">
                  <div className="manual-selection-top">
                    <div><strong>{form.customerIds.length}</strong><span> {'clientes seleccionados'}</span><small>{form.customerIds.length ? tx('La selección se aplicará al confirmar el envío.') : tx('Seleccione clientes del directorio.')}</small></div>
                    <button type="button" className="btn primary" onClick={() => setPickerOpen(true)}>{tx('＋ Seleccionar clientes')}</button>
                  </div>
                  <div className="manual-selection-bottom">
                    <span>{form.customerIds.length ? `${selectedNames}${form.customerIds.length > 3 ? tx(' · y {v0} más', { v0: form.customerIds.length - 3 }) : ''}` : tx('No hay clientes seleccionados.')}</span>
                    <button type="button" className="text-action" onClick={() => setForm({ ...form, customerIds: [], selectedCustomers: [] })}>{tx('Limpiar selección')}</button>
                  </div>
                </div>
              )}
              {errors.recipients ? <div className="rule-error">{errors.recipients}</div> : null}
            </section>

            {kind === 'ALERT' ? (
              <section className="form-section">
                <h3>{tx('4. Programación puntual')}</h3>
                <p>{tx('La alerta se envía al confirmarla o en la fecha y hora indicadas. No genera una secuencia de cobro.')}</p>
                <div className="rule-form-grid">
                  <div className="rule-field">
                    <label htmlFor="sendMode">{tx('Momento de envío')}</label>
                    <select id="sendMode" value={form.sendMode} onChange={(event) => setForm({ ...form, sendMode: event.target.value as FormState['sendMode'] })}>
                      <option value="NOW">{tx('Al confirmar el envío')}</option>
                      <option value="SCHEDULED">{tx('Programar fecha y hora')}</option>
                    </select>
                  </div>
                  {form.sendMode === 'SCHEDULED' ? (
                    <div className="schedule-fields">
                      <div className="rule-field">
                        <label htmlFor="scheduledDate">{tx('Fecha *')}</label>
                        <input id="scheduledDate" type="date" value={form.scheduledDate} onChange={(event) => setForm({ ...form, scheduledDate: event.target.value, scheduledAt: `${event.target.value}T${form.scheduledTime}` })} />
                        {errors.scheduledDate ? <div className="rule-error">{errors.scheduledDate}</div> : null}
                      </div>
                      <div className="rule-field">
                        <label htmlFor="scheduledTime">{tx('Hora *')}</label>
                        <input id="scheduledTime" type="time" value={form.scheduledTime} onChange={(event) => setForm({ ...form, scheduledTime: event.target.value, scheduledAt: `${form.scheduledDate}T${event.target.value}` })} />
                        {errors.scheduledTime ? <div className="rule-error">{errors.scheduledTime}</div> : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              </section>
            ) : (
              <section className="form-section">
                <h3>{tx('5. Secuencia de envíos')}</h3>
                <p>{tx('Cada momento es una ejecución de la secuencia y tiene su propia plantilla de mensaje.')}</p>
                <div className="schedule-builder">
                  <div className="schedule-rows">
                    {form.moments.map((moment, index) => (
                      <div key={moment.id ?? `moment-${index}`} className="schedule-row reminder-row">
                        <span className="sequence-number">{String(index + 1).padStart(2, '0')}</span>
                        {moment.direction === 'SAME' ? <span className="same-day">{tx('El mismo día')}</span> : (
                          <input
                            className="amount-input"
                            aria-label={tx('Cantidad')}
                            inputMode="numeric"
                            value={moment.amount}
                            onChange={(event) => updateMoment(index, { amount: event.target.value.replace(/[^\d]/g, '') })}
                          />
                        )}
                        <select aria-label={tx('Unidad')} value={moment.unit} disabled={moment.direction === 'SAME'} onChange={(event) => updateMoment(index, { unit: event.target.value as Unit })}>
                          <option value="DAY">{tx('días')}</option>
                          <option value="WEEK">semanas</option>
                          <option value="MONTH">meses</option>
                        </select>
                        <select className="schedule-direction" aria-label={tx('Relación con el evento')} value={moment.direction} onChange={(event) => {
                          const direction = event.target.value as Direction
                          const previousDefault = defaultMomentTemplate(moment.direction)
                          updateMoment(index, {
                            direction,
                            amount: direction === 'SAME' ? '0' : (moment.amount === '0' ? '1' : moment.amount),
                            templateContext: direction === 'SAME' ? 'SAME' : direction === 'AFTER' ? 'AFTER' : 'BEFORE',
                            messageBody: moment.messageBody.trim() === previousDefault ? defaultMomentTemplate(direction) : moment.messageBody,
                          })
                        }}>
                          <option value="BEFORE">{tx('Antes del evento')}</option>
                          <option value="SAME">{tx('El mismo día')}</option>
                          <option value="AFTER">{tx('Después del evento')}</option>
                        </select>
                        <button type="button" className="remove-schedule" aria-label={tx('Eliminar momento')} onClick={() => void
  removeMoment(index)}>×</button>
                        {errors[`moment-${index}`] ? <div className="rule-error" style={{ gridColumn: '1 / -1' }}>{errors[`moment-${index}`]}</div> : null}
                      </div>
                    ))}
                  </div>
                  <button type="button" className="add-schedule" onClick={() => setForm({ ...form, moments: [...form.moments, { amount: '1', unit: 'DAY', direction: 'BEFORE', templateContext: 'BEFORE', messageBody: DEFAULT_TEMPLATES.BEFORE }] })}>{tx('＋ Agregar momento de envío')}</button>
                  {errors.moments ? <div className="rule-error">{errors.moments}</div> : null}
                </div>
                <label className="repeat-monthly-check">
                  <input type="checkbox" checked={form.repeatMonthly} onChange={(event) => setForm({ ...form, repeatMonthly: event.target.checked })} />
                  <span>
                    <b>{tx('Repetir este recordatorio cada mes')}</b>
                    <small>{tx('Al finalizar el ciclo actual, el sistema generará automáticamente el siguiente ciclo mensual con la fecha real del evento.')}</small>
                  </span>
                </label>
              </section>
            )}

            <section className="form-section">
              <h3>{kind === 'ALERT' ? tx('5. Mensaje') : tx('6. Plantillas de mensajes')}</h3>
              <p>{kind === 'ALERT' ? tx('Inserte datos dinámicos en la posición del cursor. La vista previa usa datos de prueba identificados.') : tx('Hay una plantilla por cada momento de envío. Inserte datos dinámicos y consulte la vista previa de cada mensaje.')}</p>
              {kind === 'ALERT' ? (
                <TemplateEditor
                  id="alertMessage"
                  label={tx('Mensaje de la alerta')}
                  value={form.messageBody}
                  variables={variables}
                  textareaRef={messageRef}
                  onCaret={rememberCaret}
                  onChange={(value) => setForm({ ...form, messageBody: value })}
                  onInsert={(name) => insertVariable(name, 'ALERT')}
                  onPreview={() => void
  showPreview('ALERT')}
                />
              ) : (
                form.moments.map((moment, index) => (
                  <div key={moment.id ?? `template-${index}`} className="moment-template">
                    <TemplateEditor
                      id={`template-moment-${index}`}
                      label={tx('Momento {v0} · {v1}', { v0: String(index + 1).padStart(2, '0'), v1: momentSummary(moment) })}
                      value={moment.messageBody}
                      variables={variables}
                      textareaRef={previewMoment === index ? messageRef : undefined}
                      onFocus={() => { setPreviewMoment(index) }}
                      onCaret={rememberCaret}
                      onChange={(value) => setForm({
                        ...form,
                        messageBody: index === 0 ? value : form.messageBody,
                        moments: form.moments.map((item, itemIndex) => itemIndex === index ? { ...item, messageBody: value } : item),
                      })}
                      onInsert={(name) => insertVariable(name, moment.templateContext, index)}
                      onPreview={() => void
  showPreview(moment.templateContext, index)}
                    />
                    {errors[`template-${index}`] ? <div className="rule-error">{errors[`template-${index}`]}</div> : null}
                  </div>
                ))
              )}
              {errors.messageBody ? <div className="rule-error">{errors.messageBody}</div> : null}
              {kind === 'ALERT' ? (
                <div className="alert-image-block">
                  <label className="alert-image-check">
                    <input
                      type="checkbox"
                      checked={form.attachImage}
                      onChange={(event) => {
                        const checked = event.target.checked
                        setForm({ ...form, attachImage: checked })
                        if (!checked) {
                          setImageFile(null)
                          if (imagePreview) URL.revokeObjectURL(imagePreview)
                          setImagePreview(null)
                        }
                      }}
                    />
                    {tx('¿Quieres adjuntar una imagen?')}
                  </label>
                  {form.attachImage ? (
                    <div className="alert-image-panel">
                      <label htmlFor="alertImage">{tx('Imagen de WhatsApp')}</label>
                      <div className="alert-image-picker">
                        <span className="alert-image-icon" aria-hidden="true">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M21 16.5 16.2 12 8 19" /></svg>
                        </span>
                        <button type="button" className="btn" onClick={() => imageInputRef.current?.click()}>{imageName ? tx('Reemplazar imagen') : tx('Seleccionar imagen')}</button>
                        <span className="alert-image-name">{imageName || tx('Ninguna imagen seleccionada')}</span>
                        {imagePreview || imageName ? (
                          <div className="alert-image-actions">
                            <button type="button" className="text-action" onClick={() => imageInputRef.current?.click()}>{tx('Reemplazar')}</button>
                            <button type="button" className="text-action" onClick={() => {
                              setImageFile(null)
                              setExistingImage(false)
                              setImageName(null)
                              if (imagePreview) URL.revokeObjectURL(imagePreview)
                              setImagePreview(null)
                              if (imageInputRef.current) imageInputRef.current.value = ''
                            }}>{tx('Eliminar imagen')}</button>
                          </div>
                        ) : null}
                      </div>
                      <input
                        ref={imageInputRef}
                        id="alertImage"
                        className="alert-image-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => {
                          const file = event.target.files?.[0] ?? null
                          if (!file) return
                          if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
                            setErrors({ ...errors, image: 'Adjunte una imagen JPEG, PNG o WebP de hasta 5 MB.' })
                            return
                          }
                          setErrors((current) => { const next = { ...current }; delete next.image; return next })
                          setImageFile(file)
                          setImageName(file.name)
                          if (imagePreview) URL.revokeObjectURL(imagePreview)
                          setImagePreview(URL.createObjectURL(file))
                        }}
                      />
                      <small>{tx('Formatos permitidos: JPEG, PNG o WebP. Tamaño máximo: 5 MB.')}</small>
                      {imagePreview ? (
                        <div className="alert-image-preview">
                          <img src={imagePreview} alt={imageName || tx('Vista previa de la imagen')} />
                          <div>
                            <b>{imageName || tx('Imagen seleccionada')}</b>
                            <small>{tx('Vista previa de la imagen que se enviará por WhatsApp.')}</small>
                          </div>
                        </div>
                      ) : null}
                      {errors.image ? <div className="rule-error">{errors.image}</div> : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>
            {errors.form ? <div className="rule-error">{errors.form}</div> : null}
          </div>
          <footer className="rule-modal-foot">
            <button type="button" className="btn btn-secondary" onClick={requestClose}>{tx('Cancelar')}</button>
            <button type="button" className="btn btn-save" disabled={saving} onClick={() => void
  save(false)}>{kind === 'ALERT' ? tx('Guardar alerta') : tx('Guardar borrador')}</button>
            <button type="button" className="btn primary" disabled={saving} onClick={() => void
  save(true)}>{kind === 'ALERT' ? tx('Confirmar envío') : tx('Guardar y activar regla')}</button>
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
      {preview ? (
        <div className="rule-overlay picker" onClick={() => setPreview(null)}>
          <section className="rule-modal preview-modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <header className="rule-modal-head">
              <div>
                <div className="eyebrow">{tx('VISTA PREVIA')}</div>
                <h2>{tx('Conversación de WhatsApp')}</h2>
                <p>{preview.demoLabel}</p>
              </div>
              <button type="button" className="rule-close" onClick={() => setPreview(null)} aria-label={tx('Cerrar')}>×</button>
            </header>
            <div className="rule-modal-body">
              {kind === 'REMINDER' ? (
                <div className="filters">
                  {form.moments.map((moment, index) => (
                    <button key={moment.id ?? `preview-${index}`} type="button" className={`chip${previewMoment === index ? ' active' : ''}`} onClick={() => void
  showPreview(moment.templateContext, index)}>
                      {tx('Momento')} {String(index + 1).padStart(2, '0')}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="wa-preview">
                <div className="wa-bubble">{preview.message}</div>
              </div>
              <div className="preview-values">
                <b>{tx('Datos de prueba utilizados')}</b>
                {Object.entries(preview.values).map(([key, value]) => <span key={key}>{VARIABLE_LABELS[key] ?? key}: {value}</span>)}
              </div>
              {preview.unresolved.length > 0 ? <div className="rule-error">{tx('Variables sin resolver:')} {preview.unresolved.map((item) => `{{${item}}}`).join(', ')}</div> : null}
            </div>
          </section>
        </div>
      ) : null}
      {askClose ? <ConfirmDialog title={tx('Cambios sin guardar')} body="Hay cambios sin guardar. Si cierra el formulario se perderán." onCancel={() => setAskClose(false)} onConfirm={async () => { setAskClose(false); onClose() }} /> : null}
      {dialog}
    </>, document.body,
  )

  function updateMoment(index: number, patch: Partial<MomentDraft>) {
    setForm({ ...form, moments: form.moments.map((moment, item) => item === index ? { ...moment, ...patch } : moment) })
  }

  async function removeMoment(index: number) {
    const moment = form.moments[index]
    if (!moment) return
    if (moment.messageBody.trim() && !(await ask({ title: tx('Eliminar momento'), body: tx('Se eliminará este momento y su plantilla de mensaje. ¿Desea continuar?'), confirmLabel: tx('Eliminar'), tone: 'danger' }))) return
    setForm({ ...form, moments: form.moments.filter((_, item) => item !== index) })
    if (previewMoment >= index) setPreviewMoment(Math.max(0, previewMoment - 1))
  }
}

function TemplateEditor({
  id, label, value, variables, textareaRef, onChange, onInsert, onPreview, onCaret, onFocus,
}: {
  id: string
  label: string
  value: string
  variables: string[]
  textareaRef?: RefObject<HTMLTextAreaElement | null>
  onChange: (value: string) => void
  onInsert: (name: string) => void
  onPreview: () => void
  onCaret?: () => void
  onFocus?: () => void
}) {
  return (
    <div className="rule-field full template-editor">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        ref={textareaRef}
        value={value}
        maxLength={2000}
        onFocus={onFocus}
        onSelect={onCaret}
        onKeyUp={onCaret}
        onClick={onCaret}
        onChange={(event) => { onChange(event.target.value); onCaret?.() }}
      />
      <div className="insert-bar">
        <label htmlFor={`${id}-var`}>{tx('Insertar dato dinámico')}</label>
        <VariablePicker id={`${id}-var`} variables={variables} onInsert={onInsert} />
        <button type="button" className="btn preview-btn" onClick={onPreview}>{tx('Ver vista previa')}</button>
      </div>
    </div>
  )
}

function VariablePicker({ id, variables, onInsert }: { id: string; variables: string[]; onInsert: (name: string) => void }) {
  const [open, setOpen] = useState(false)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const place = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const spaceBelow = window.innerHeight - rect.bottom - 12
      const spaceAbove = rect.top - 12
      const openUp = spaceBelow < 180 && spaceAbove > spaceBelow
      const maxHeight = Math.max(140, Math.min(240, openUp ? spaceAbove : spaceBelow))
      setMenuPos({
        top: openUp ? Math.max(8, rect.top - maxHeight - 6) : rect.bottom + 6,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)),
        width: rect.width,
        maxHeight,
      })
    }
    place()
    const close = (event: MouseEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target)) return
      if (target instanceof Element && target.closest('.var-picker-menu')) return
      setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className={`var-picker${open ? ' open' : ''}`} ref={rootRef}>
      <button
        id={id}
        ref={triggerRef}
        type="button"
        className="var-picker-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{tx('Seleccionar variable')}</span>
        <i aria-hidden="true">▾</i>
      </button>
      {open && menuPos ? createPortal(
        <ul className="var-picker-menu" role="listbox" aria-labelledby={id} style={{ top: menuPos.top, left: menuPos.left, width: menuPos.width, maxHeight: menuPos.maxHeight }}>
          {variables.map((name) => (
            <li key={name}>
              <button
                type="button"
                role="option"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => { onInsert(name); setOpen(false) }}
              >
                <b>{VARIABLE_LABELS[name] ?? name}</b>
                <small>{`{{${name}}}`}</small>
              </button>
            </li>
          ))}
        </ul>,
        document.body,
      ) : null}
    </div>
  )
}

function HistoryModal({ reminderId, onClose }: { reminderId: string; onClose: () => void }) {
  const [detail, setDetail] = useState<ReminderCard | null>(null)
  const [history, setHistory] = useState<{ evaluated: number; sent: number; failed: number; skipped: number; pending?: number; items: HistoryItem[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    const load = () => {
      Promise.all([
        apiClient.getJson(`/api/v1/reminders/${reminderId}`),
        apiClient.getJson(`/api/v1/reminders/${reminderId}/history`),
      ]).then(([detailBody, historyBody]) => {
        if (cancelled) return
        if (isCard(detailBody)) setDetail(detailBody)
        if (historyBody && typeof historyBody === 'object' && 'items' in historyBody) {
          setHistory(historyBody as { evaluated: number; sent: number; failed: number; skipped: number; pending?: number; items: HistoryItem[] })
        }
      }).catch((caught) => {
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el historial.'))
      })
    }
    load()
    const timer = window.setInterval(load, 1000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [reminderId])
  return createPortal(
    <div className="rule-overlay" onClick={onClose}>
      <section className="rule-modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
        <header className="rule-modal-head">
          <div>
            <h2>{detail?.name ?? tx('Historial')}</h2>
            <p>{detail ? `${detail.kind === 'ALERT' ? tx('Alerta') : tx('Recordatorio')} · ${detail.statusLabel}` : tx('Cargando detalle…')}</p>
          </div>
          <button type="button" className="rule-close" onClick={onClose} aria-label={tx('Cerrar')}>×</button>
        </header>
        <div className="rule-modal-body">
          {error ? <div className="rule-error">{error}</div> : null}
          {history ? (
            <>
              <div className="history-metrics">
                <span>{tx('Evaluados:')} {history.evaluated}</span>
                <span>{tx('Aceptados:')} {history.sent}</span>
                <span>{tx('Pendientes:')} {history.pending ?? 0}</span>
                <span>{tx('Fallidos:')} {history.failed}</span>
                <span>{tx('Omitidos:')} {history.skipped}</span>
              </div>
              <div className="history-list">
                {history.items.length === 0 ? <div className="empty">{tx('Todavía no hay ejecuciones registradas.')}</div> : null}
                {history.items.map((item) => (
                  <article key={item.id} className="history-item">
                    <b>{item.customerName} · {item.customerCode}</b>
                    <small>{item.serviceName || tx('Sin servicio asociado')} {tx('· Evento')} {item.eventDate} · {dispatchStatusLabel(item.status)}</small>
                    <small>{tx('Intento:')} {formatDateTime(item.attemptedAt || item.sentAt || item.scheduledAt)}{item.sentAt ? tx(' · Aceptado: {v0}', { v0: formatDateTime(item.sentAt) }) : ''}{item.sendGeneration ? tx(' · Ejecución {v0}', { v0: item.sendGeneration }) : ''}</small>
                    {item.recipientPhone ? <small>{tx('WhatsApp:')} {item.recipientPhone}</small> : null}
                    {item.deliveryStatus ? <small>{tx('Entrega:')} {deliveryStatusLabel(item.deliveryStatus)}{item.deliveredAt ? ` · ${formatDateTime(item.deliveredAt)}` : ''}{item.readAt ? tx(' · Leído {v0}', { v0: formatDateTime(item.readAt) }) : ''}</small> : null}
                    {item.providerMessageId ? <small>{tx('ID WhatsApp:')} {item.providerMessageId}</small> : null}
                    {item.skipReason ? <small>{tx('Motivo:')} {skipReasonLabel(item.skipReason)}</small> : null}
                    {item.errorMessage ? <small>{tx('Error:')} {item.errorMessage}</small> : null}
                  </article>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </section>
    </div>,
    document.body,
  )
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
    void
  apiClient.getJson(`/api/v1/reminders/recipients/search?${params.toString()}`).then((body) => {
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
            <div className="eyebrow">{tx('DIRECTORIO DE CLIENTES')}</div>
            <h2 id="pickerTitle">{tx('Seleccionar destinatarios')}</h2>
            <p>{tx('Busca, filtra y selecciona los clientes que recibirán esta alerta.')}</p>
          </div>
          <button type="button" className="rule-close" onClick={onCancel} aria-label={tx('Cerrar')}>×</button>
        </header>
        <div className="rule-modal-body">
          <div className="picker-toolbar">
            <label className="picker-search">
              <span>{tx('Buscar clientes')}</span>
              <input ref={searchRef} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={tx('Buscar por código, nombre, DNI/RUC o teléfono...')} />
            </label>
            <div className="picker-filter-grid">
              <label>{tx('Tipo de cliente')}
                <select value={type} onChange={(event) => { setType(event.target.value); setPage(1) }}><option value="">{tx('Todos los tipos')}</option><option value="DOMESTIC">{tx('Domésticos')}</option><option value="CORPORATE">{tx('Corporativos')}</option></select>
              </label>
              <label>{tx('Estado')}
                <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="">{tx('Todos los estados')}</option><option value="ACTIVE">{tx('Activos')}</option><option value="INACTIVE">{tx('Inactivos')}</option></select>
              </label>
              <label>{tx('Distrito')}
                <select value={district} onChange={(event) => { setDistrict(event.target.value); setPage(1) }}><option value="">{tx('Todos los distritos')}</option>{districts.map((item) => <option key={item} value={item}>{item}</option>)}</select>
              </label>
            </div>
          </div>
          <div className="picker-selection-bar">
            <div className="picker-count"><strong>{selected.size}</strong><span>{selected.size === 1 ? 'seleccionado' : 'seleccionados'}</span></div>
            <div className="picker-selection-actions">
              <button type="button" className="btn btn-select-visible" onClick={() => setSelected((current) => { const next = new Map(current); for (const item of items) next.set(item.id, { id: item.id, displayName: item.displayName }); return next })}>{tx('Seleccionar visibles')}</button>
              <button type="button" className="btn btn-clear-visible" onClick={() => setSelected((current) => { const next = new Map(current); for (const item of items) next.delete(item.id); return next })}>{tx('Limpiar visibles')}</button>
            </div>
          </div>
          <div className="picker-list">
            {items.length === 0 ? <div className="picker-empty">{tx('No hay clientes que coincidan con la búsqueda o los filtros.')}</div> : null}
            {items.map((item) => (
              <label key={item.id} className={`picker-client${selected.has(item.id) ? ' selected' : ''}`}>
                <input type="checkbox" checked={selected.has(item.id)} onChange={(event) => setSelected((current) => { const next = new Map(current); if (event.target.checked) next.set(item.id, { id: item.id, displayName: item.displayName }); else next.delete(item.id); return next })} />
                <span className="picker-avatar">{initials(item.displayName)}</span>
                <span className="picker-client-info">
                  <b>{item.displayName}</b>
                  <span className="picker-meta">
                    <small>{item.code}</small>
                    <small>{item.documentType} {item.documentNumber}</small>
                    <small>{item.phone || tx('Sin teléfono')}</small>
                    <small>{item.district || tx('Sin distrito')}</small>
                  </span>
                </span>
                <span className={`client-kind${item.customerType === 'CORPORATE' ? ' corporate' : ''}`}>{item.customerType === 'CORPORATE' ? tx('Corporativo') : tx('Doméstico')}</span>
              </label>
            ))}
          </div>
          <div className="picker-pagination">
            <span>{from}–{to} de {total}</span>
            <div>
              <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>‹</button>
              <b>{page}</b>
              <button type="button" className="btn" disabled={to >= total} onClick={() => setPage((value) => value + 1)}>›</button>
              <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}><option value={25}>{tx('25 por página')}</option><option value={50}>{tx('50 por página')}</option><option value={100}>{tx('100 por página')}</option></select>
            </div>
          </div>
        </div>
        <footer className="rule-modal-foot">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>{tx('Cancelar')}</button>
          <button type="button" className="btn primary" onClick={() => onConfirm(selectedList)}>{tx('Confirmar selección')}</button>
        </footer>
      </section>
    </div>
  )
}

function ConfirmDialog({ title, body, record, confirmLabel = 'Confirmar', onCancel, onConfirm }: { title: string; body: string; record?: string | null; confirmLabel?: string; onCancel: () => void; onConfirm: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="rule-overlay confirm">
      <section className="rule-modal confirm-modal" role="dialog" aria-modal="true">
        <header className="rule-modal-head"><div><h2>{title}</h2><p>{body}</p>{record ? <p><b>{record}</b></p> : null}</div></header>
        <footer className="rule-modal-foot">
          <button type="button" className="btn" onClick={onCancel}>{tx('Cancelar')}</button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => { setBusy(true); void
  onConfirm().finally(() => setBusy(false)) }}>{confirmLabel}</button>
        </footer>
      </section>
    </div>
  )
}

function validateForm(form: FormState, sessions: SessionOption[], activate: boolean) {
  const errors: Record<string, string> = {}
  if (!form.name.trim()) errors.name = form.kind === 'ALERT' ? tx('Ingrese el nombre de la alerta.') : tx('Ingrese el nombre del recordatorio.')
  if (form.kind === 'REMINDER' && !form.eventCode) errors.eventCode = 'Seleccione el evento que activa el recordatorio.'
  if (form.eventCode === 'CUSTOM' && !form.customEventName.trim()) errors.customEventName = 'Ingrese el nombre del evento personalizado.'
  if (form.eventCode === 'CUSTOM' && !form.customEventDate) errors.customEventDate = 'Indique la fecha del evento.'
  if (form.eventCode === 'CUSTOM' && !form.customEventTime) errors.customEventTime = 'Indique la hora del evento.'
  const session = sessions.find((item) => item.id === form.whatsappSessionId)
  if (!form.whatsappSessionId) errors.whatsappSessionId = 'Seleccione una sesión de WhatsApp.'
  else if (activate && !session?.selectable) errors.whatsappSessionId = 'Seleccione una sesión de WhatsApp conectada para activar el envío.'
  if (form.kind === 'ALERT' && form.recipientMode === 'MANUAL' && form.customerIds.length === 0) errors.recipients = 'Seleccione al menos un cliente.'
  if (form.kind === 'ALERT' && form.sendMode === 'SCHEDULED' && !form.scheduledDate) errors.scheduledDate = 'Indique la fecha de envío.'
  if (form.kind === 'ALERT' && form.sendMode === 'SCHEDULED' && !form.scheduledTime) errors.scheduledTime = 'Indique la hora de envío.'
  if (form.kind === 'REMINDER') {
    if (form.moments.length === 0) errors.moments = 'Agregue al menos un momento de envío.'
    const seen = new Set<string>()
    form.moments.forEach((moment, index) => {
      if (moment.direction === 'SAME') return
      if (!/^[1-9]\d*$/.test(moment.amount)) errors[`moment-${index}`] = 'Ingrese un número entero mayor que cero.'
      const key = `${moment.amount}|${moment.unit}|${moment.direction}`
      if (seen.has(key)) errors[`moment-${index}`] = 'Este momento está duplicado.'
      seen.add(key)
    })
    form.moments.forEach((moment, index) => {
      if (!moment.messageBody.trim()) errors[`template-${index}`] = 'Redacte la plantilla de este momento de envío.'
    })
  } else if (!form.messageBody.trim()) {
    errors.messageBody = 'Redacte el mensaje de WhatsApp.'
  }
  return errors
}

function detailToForm(detail: {
  kind?: Kind
  name: string
  description: string | null
  eventCode: string
  customEventName?: string | null
  customEventDescription?: string | null
  customEventAt?: string | null
  customEventLocal?: string | null
  dateSource?: string | null
  whatsappSessionId: string
  recipientMode: 'GROUP' | 'MANUAL'
  audienceType: 'ALL' | 'DOMESTIC' | 'CORPORATE' | null
  audienceFilters: { status?: FormState['statusFilter']; service?: string; companyId?: string; district?: string }
  messageBody: string
  templateBefore?: string | null
  templateSameDay?: string | null
  templateAfter?: string | null
  scheduledAt?: string | null
  scheduledLocal?: string | null
  attachImage?: boolean
  repeatMonthly?: boolean
  moments: Array<{ id?: string; amount: number; unit: Unit; direction: Direction; templateContext?: TemplateContext; messageBody?: string | null }>
  customerIds: string[]
  selectedCustomers: SelectedCustomer[]
}): FormState {
  const kind = detail.kind === 'ALERT' ? 'ALERT' : 'REMINDER'
  return {
    kind,
    name: detail.name,
    description: detail.description ?? '',
    eventCode: detail.eventCode,
    customEventName: detail.customEventName ?? '',
    customEventDescription: detail.customEventDescription ?? '',
    customEventDate: (detail.customEventLocal || (detail.customEventAt ? limaLocalFromIso(detail.customEventAt) : '')).slice(0, 10),
    customEventTime: (detail.customEventLocal || (detail.customEventAt ? limaLocalFromIso(detail.customEventAt) : '')).slice(11, 16),
    dateSource: detail.dateSource ?? '',
    whatsappSessionId: detail.whatsappSessionId,
    recipientMode: kind === 'REMINDER' ? 'GROUP' : detail.recipientMode,
    audienceType: detail.audienceType ?? 'ALL',
    statusFilter: detail.audienceFilters?.status ?? 'ACTIVE',
    serviceFilter: detail.audienceFilters?.service ?? 'ALL',
    companyFilter: detail.audienceFilters?.companyId ?? '',
    districtFilter: detail.audienceFilters?.district ?? '',
    customerIds: detail.customerIds,
    selectedCustomers: detail.selectedCustomers,
    moments: detail.moments.map((moment) => {
      const templateContext = moment.templateContext ?? (moment.direction === 'SAME' ? 'SAME' : moment.direction === 'AFTER' ? 'AFTER' : 'BEFORE')
      const fallback = templateContext === 'SAME' ? (detail.templateSameDay || detail.messageBody) : templateContext === 'AFTER' ? (detail.templateAfter || detail.messageBody) : (detail.templateBefore || detail.messageBody)
      return {
        id: moment.id,
        amount: String(moment.amount),
        unit: moment.unit,
        direction: moment.direction,
        templateContext,
        messageBody: moment.messageBody || fallback,
      }
    }),
    messageBody: detail.messageBody,
    templateBefore: detail.templateBefore || detail.messageBody,
    templateSameDay: detail.templateSameDay || detail.messageBody,
    templateAfter: detail.templateAfter || detail.messageBody,
    scheduledAt: detail.scheduledLocal || (detail.scheduledAt ? limaLocalFromIso(detail.scheduledAt) : ''),
    scheduledDate: (detail.scheduledLocal || (detail.scheduledAt ? limaLocalFromIso(detail.scheduledAt) : '')).slice(0, 10),
    scheduledTime: (detail.scheduledLocal || (detail.scheduledAt ? limaLocalFromIso(detail.scheduledAt) : '')).slice(11, 16),
    sendMode: detail.scheduledAt ? 'SCHEDULED' : 'NOW',
    attachImage: Boolean(detail.attachImage),
    repeatMonthly: Boolean(detail.repeatMonthly),
  }
}

function sessionStatusLabel(status: string) {
  if (status === 'CONNECTED')
  return tx('Conectada')
  if (status === 'CONNECTING')
  return tx('En proceso de conexión')
  if (status === 'RECONNECTING')
  return tx('Reconectando')
  if (status === 'ERROR')
  return tx('Requiere reconexión')
  return tx('Desconectada')
}

function SendProgressBar({ progress, status, kind }: { progress?: SendProgress; status: string; kind: Kind }) {
  const snapshot = progress ?? { total: 0, sent: 0, pending: 0, failed: 0, skipped: 0, processed: 0, percent: 0 }
  const reminder = kind === 'REMINDER' || snapshot.mode === 'MOMENTS'
  const completed = snapshot.momentsCompleted ?? snapshot.processed
  const sentWidth = reminder
    ? snapshot.percent
    : (snapshot.total === 0 ? 0 : Math.round((snapshot.sent / snapshot.total) * 100))
  const failedWidth = reminder || snapshot.total === 0 ? 0 : Math.round((snapshot.failed / snapshot.total) * 100)
  return (
    <div className="send-progress">
      <div className="send-progress-head">
        <strong>{reminder ? tx('Progreso del ciclo') : tx('Progreso de envío')}</strong>
        <span>{reminder ? tx('{v0} de {v1} momentos completados', { v0: completed, v1: snapshot.total }) : tx('{v0} de {v1} destinatarios procesados', { v0: snapshot.processed, v1: snapshot.total })}</span>
      </div>
      <div className="send-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={snapshot.percent} aria-label={reminder ? tx('Progreso del ciclo') : tx('Progreso de envío')}>
        <i className="sent" style={{ width: `${sentWidth}%` }} />
        <i className="failed" style={{ width: `${failedWidth}%` }} />
      </div>
      <div className="send-progress-foot">
        <b>{snapshot.percent} %</b>
        <span>{reminder
          ? tx('✓ {v0} enviados · {v1} omitidos · {v2} pendientes · {v3} fallidos{v4}', { v0: snapshot.sent, v1: snapshot.skipped, v2: snapshot.pending, v3: snapshot.failed, v4: status === 'ACTIVE' ? ' · actualizando' : '' })
          : tx('✓ {v0} enviados · {v1} pendientes · {v2} fallidos{v3}', { v0: snapshot.sent, v1: snapshot.pending, v2: snapshot.failed, v3: status === 'SENDING' || status === 'PENDING_SEND' ? ' · actualizando' : '' })}</span>
      </div>
    </div>
  )
}

function dispatchStatusLabel(status: string) {
  if (status === 'PENDING')
  return tx('Pendiente')
  if (status === 'QUEUED')
  return tx('En cola')
  if (status === 'SENDING')
  return tx('Enviando')
  if (status === 'SENT')
  return tx('Aceptado por WhatsApp')
  if (status === 'FAILED')
  return tx('Fallido')
  if (status === 'SKIPPED')
  return tx('Omitido')
  if (status === 'CANCELLED')
  return tx('Cancelado')
  return status
}

function deliveryStatusLabel(status: string) {
  if (status === 'SERVER_ACK')
  return tx('Aceptado por el servidor')
  if (status === 'DELIVERY_ACK')
  return tx('Entregado al dispositivo')
  if (status === 'READ')
  return tx('Leído')
  if (status === 'ERROR')
  return tx('Error de entrega')
  return status
}

function skipReasonLabel(reason: string) {
  if (reason === 'ALREADY_PAID')
  return tx('La obligación ya está pagada.')
  if (reason === 'INVALID_PHONE')
  return tx('El cliente no tiene un teléfono internacional válido.')
  if (reason === 'PAST_DATE')
  return tx('La fecha calculada ya había pasado al activar la regla.')
  if (reason === 'SERVICE_SUSPENDED')
  return tx('El servicio está suspendido.')
  if (reason === 'SERVICE_INACTIVE')
  return tx('El servicio está inactivo o dado de baja.')
  if (reason === 'CUSTOMER_INACTIVE')
  return tx('El cliente está inactivo.')
  if (reason.startsWith('UNRESOLVED_VARIABLE'))
  return tx('No se pudo resolver una variable del mensaje.')
  return reason
}

function formatDateTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
  return value
  return new Intl.DateTimeFormat('es-PE', { timeZone: platformTimeZone(), dateStyle: 'short', timeStyle: 'short' }).format(date)
}

function limaLocalFromIso(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
  return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: platformTimeZone(),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ''
  return tx('{v0}-{v1}-{v2}T{v3}:{v4}', { v0: read('year'), v1: read('month'), v2: read('day'), v3: read('hour'), v4: read('minute') })
}

function statusTone(status: string) {
  if (status === 'SENT' || status === 'ACTIVE')
  return 'ok'
  if (status === 'SENDING')
  return 'run'
  if (status === 'PENDING_SEND')
  return 'wait'
  if (status === 'PARTIAL')
  return 'partial'
  if (status === 'ERROR' || status === 'CONFIG_ERROR')
  return 'error'
  if (status === 'PAUSED' || status === 'CANCELLED')
  return 'muted'
  return 'draft'
}

function statusMark(status: string) {
  if (status === 'SENT')
  return '✓'
  if (status === 'SENDING')
  return '●'
  if (status === 'ERROR' || status === 'CONFIG_ERROR')
  return '!'
  return ''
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
