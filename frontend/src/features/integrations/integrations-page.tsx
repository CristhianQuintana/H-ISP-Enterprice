import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import QRCode from 'qrcode'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { platformLocale, platformTimeZone } from '../../shared/platform-clock.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import { EditWhatsAppConnectionModal } from './edit-whatsapp-connection-modal.tsx'
import { WhatsAppConnectionCard } from './whatsapp-connection-card.tsx'
import './integrations-page.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type ConnectionStatus = 'PENDING' | 'CONNECTED' | 'DISCONNECTED' | 'CONNECTING' | 'ERROR'

interface CompanyOption {
  id: string
  legalName: string
  tradeName: string | null
}

interface AreaOption {
  id: string
  name: string
  companyIds: string[]
}

interface Connection {
  id: string
  code: string
  name: string
  phoneNumber: string | null
  usage: string
  areaId: string | null
  description: string | null
  status: ConnectionStatus
  pairingState: string | null
  lastError: string | null
  lastConnectedAt: string | null
  lastActivityAt: string | null
  createdAt: string
  sessionActive: boolean
  company: CompanyOption
  qr?: string | null
  qrExpiresAt?: string | null
}

interface Summary {
  configured: number
  active: number
  pending: number
  messagesToday: number | null
  messagesAvailable: boolean
}

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  PENDING: 'Pendiente',
  CONNECTED: 'Conectado',
  DISCONNECTED: 'Desconectado',
  CONNECTING: 'Conectando',
  ERROR: 'Error de conexión',
}

export function IntegrationsPage() {
  const { ask, dialog } = useConfirmDialog()
  const { load } = useSession()
  const canManage = load.phase === 'ready' && load.session.permissions.includes('integrations.manage')
  const [summary, setSummary] = useState<Summary | null>(null)
  const [items, setItems] = useState<Connection[]>([])
  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [areas, setAreas] = useState<AreaOption[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [registerOpen, setRegisterOpen] = useState(false)
  const [pairingTarget, setPairingTarget] = useState<string>('')
  const [detail, setDetail] = useState<Connection | null>(null)
  const [editing, setEditing] = useState<Connection | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    void
  reload()
  }, [])

  async function reload() {
    setLoading(true)
    setError(null)
    try {
      const [summaryBody, listBody, catalogBody] = await Promise.all([
        apiClient.getJson('/api/v1/integrations/summary'),
        apiClient.getJson('/api/v1/integrations/whatsapp'),
        apiClient.getJson('/api/v1/integrations/catalog'),
      ])
      setSummary(parseSummary(summaryBody))
      setItems(parseList(listBody))
      const catalog = parseCatalog(catalogBody)
      setCompanies(catalog.companies)
      setAreas(catalog.areas)
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudieron cargar las integraciones.')))
    } finally {
      setLoading(false)
    }
  }

  const visible = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('es')
    return items.filter((item) => {
      const matchesStatus = status === 'ALL' || item.status === status
      const haystack = `${item.name} ${item.phoneNumber ?? ''} ${item.code} ${item.usage}`.toLocaleLowerCase('es')
      return matchesStatus && (!needle || haystack.includes(needle))
    })
  }, [items, search, status])

  async function openDetail(id: string) {
    try {
      const body = await apiClient.getJson(`/api/v1/integrations/whatsapp/${id}`)
      setDetail(parseConnection(body))
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo abrir el detalle de la conexión.')))
    }
  }

  async function reconnect(item: Connection) {
    setBusyId(item.id)
    setError(null)
    try {
      const body = await apiClient.postJson(`/api/v1/integrations/whatsapp/${item.id}/reconnect`, {})
      const next = parseConnection(body)
      if (next.status !== 'CONNECTED') {
        setPairingTarget(item.id)
        setRegisterOpen(true)
        setNotice(tx('La reconexión requiere completar la vinculación.'))
        return
      }
      setNotice(tx('La conexión quedó autenticada.'))
      await reload()
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo reconectar la sesión.')))
    } finally {
      setBusyId(null)
    }
  }

  async function removeConnection(item: Connection) {
    if (!(await ask({
      title: tx('¿Eliminar esta conexión?'),
      body: tx('Se eliminará el registro de la conexión “{v0}” ({v1}). La sesión se cerrará y dejará de mostrarse en Integraciones. Esta acción no se puede deshacer.', { v0: item.name, v1: item.phoneNumber ?? item.code }),
      record: item.name,
      confirmLabel: tx('Eliminar conexión'),
      tone: 'danger',
    }))) return
    setBusyId(item.id)
    setError(null)
    try {
      await apiClient.deleteJson(`/api/v1/integrations/whatsapp/${item.id}`)
      setDetail(null)
      setNotice(tx('Conexión eliminada.'))
      await reload()
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo eliminar la conexión.')))
    } finally {
      setBusyId(null)
    }
  }

  async function disconnect(item: Connection) {
    if (!(await ask({
      title: tx('Desconectar WhatsApp'),
      body: tx('¿Deseas desconectar “{v0}” ({v1})? La sesión se cerrará y este número dejará de estar disponible para enviar mensajes. El registro de conexión se conservará.', { v0: item.name, v1: item.phoneNumber ?? item.code }),
      confirmLabel: tx('Desconectar'),
      tone: 'danger',
      record: item.name,
    }))) return
    setBusyId(item.id)
    setError(null)
    try {
      await apiClient.postJson(`/api/v1/integrations/whatsapp/${item.id}/disconnect`, {})
      setNotice(tx('La sesión se desconectó.'))
      await reload()
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo desconectar la sesión.')))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Workspace title={tx('Integraciones')}>
      <div className="hisp-integrations">
        <div className="head">
          <div>
            <div className="eyebrow">{tx('CONSULTAS Y CONTROL · CONECTIVIDAD EMPRESARIAL')}</div>
            <h1>{tx('Integraciones')}</h1>
            <p className="subtitle">{tx('Gestiona las conexiones externas y los canales de comunicación de la organización desde un único espacio.')}</p>
          </div>
          <div className="head-actions">
            {canManage ? <button type="button" className="btn primary" onClick={() => { setPairingTarget(''); setRegisterOpen(true) }}>{tx('＋ Agregar conexión')}</button> : null}
          </div>
        </div>

        {loading ? (
          <div className="grid-summary">
            <div className="metric skeleton" />
            <div className="metric skeleton" />
            <div className="metric skeleton" />
            <div className="metric skeleton" />
          </div>
        ) : (
          <section className="grid-summary">
            <article className="metric blue"><div className="metric-top">{tx('Integraciones configuradas')} <span className="metric-icon">⌘</span></div><strong>{summary?.configured ?? '—'}</strong><small>{tx('Canales registrados en la plataforma')}</small></article>
            <article className="metric green"><div className="metric-top">{tx('Conexiones activas')} <span className="metric-icon">✓</span></div><strong>{summary?.active ?? '—'}</strong><small>{tx('Números conectados y disponibles')}</small></article>
            <article className="metric pending"><div className="metric-top">{tx('Pendientes de conexión')} <span className="metric-icon">◷</span></div><strong>{summary?.pending ?? '—'}</strong><small>{tx('Requieren vinculación por QR')}</small></article>
            <article className="metric violet"><div className="metric-top">{tx('Mensajes procesados hoy')} <span className="metric-icon">✉</span></div><strong>{summary?.messagesAvailable ? summary.messagesToday : '—'}</strong><small>{summary?.messagesAvailable ? tx('Mensajes enviados durante el día') : tx('Disponible al activar el servicio')}</small></article>
          </section>
        )}

        {error ? (
          <div className="feedback error" role="alert">
            <p>{error}</p>
            <button type="button" className="btn" onClick={() => void
  reload()}>{tx('Reintentar')}</button>
          </div>
        ) : null}
        {notice ? <p className="feedback">{notice}</p> : null}

        <section className="panel">
          <div className="panel-head">
            <div>
              <div className="panel-title">{tx('Canales conectados')}</div>
              <div className="panel-sub">{tx('Gestiona los números de WhatsApp vinculados a la operación.')}</div>
            </div>
          </div>
          <div className="toolbar">
            <label className="search">
              <span aria-hidden="true">⌕</span>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={tx('Buscar por nombre, número o identificador...')} />
            </label>
            <select className="filter" value={status} onChange={(event) => setStatus(event.target.value)} aria-label={tx('Filtrar por estado')}>
              <option value="ALL">{tx('Todos')}</option>
              <option value="CONNECTED">{tx('Conectado')}</option>
              <option value="PENDING">{tx('Pendiente')}</option>
              <option value="DISCONNECTED">{tx('Desconectado')}</option>
              <option value="CONNECTING">{tx('Conectando')}</option>
              <option value="ERROR">{tx('Error de conexión')}</option>
            </select>
          </div>

          {loading ? <div className="accounts"><div className="whatsapp-connection skeleton-card" /><div className="whatsapp-connection skeleton-card" /></div> : null}

          {!loading && visible.length === 0 ? (
            <div className="empty">
              <p>{tx('Aún no tienes conexiones registradas')}</p>
              {canManage ? <button type="button" className="btn primary" onClick={() => { setPairingTarget(''); setRegisterOpen(true) }}>{tx('Agregar conexión')}</button> : null}
            </div>
          ) : null}

          {!loading && visible.length > 0 ? (
            <div className="accounts">
              {visible.map((item) => (
                <WhatsAppConnectionCard
                  key={item.id}
                  item={item}
                  canManage={canManage}
                  busy={busyId === item.id}
                  onView={() => void
  openDetail(item.id)}
                  onEdit={() => setEditing(item)}
                  onDisconnect={() => void
  disconnect(item)}
                  onReconnect={() => void
  reconnect(item)}
                  onDelete={() => void
  removeConnection(item)}
                />
              ))}
            </div>
          ) : null}
        </section>

      {registerOpen ? (
        <RegisterModal
          companies={companies}
          areas={areas}
          pending={items.filter((item) => item.status === 'PENDING' || item.status === 'CONNECTING' || item.status === 'ERROR')}
          initialId={pairingTarget}
          onClose={() => { setRegisterOpen(false); setPairingTarget('') }}
          onChanged={() => void
  reload()}
        />
      ) : null}

      {detail ? <DetailDrawer item={detail} canManage={canManage} onClose={() => setDetail(null)} onDelete={() => void
  removeConnection(detail)} /> : null}
      {editing ? (
        <EditWhatsAppConnectionModal
          item={editing}
          companies={companies}
          areas={areas}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            setNotice(tx('Datos de conexión actualizados.'))
            await reload()
          }}
        />
      ) : null}
      </div>
      {dialog}
    </Workspace>
  )
}

function RegisterModal({
  companies,
  areas,
  pending,
  initialId,
  onClose,
  onChanged,
}: {
  companies: CompanyOption[]
  areas: AreaOption[]
  pending: Connection[]
  initialId: string
  onClose: () => void
  onChanged: () => void
}) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? '')
  const [areaId, setAreaId] = useState('')
  const [description, setDescription] = useState('')
  const [existingId, setExistingId] = useState(initialId)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pairing, setPairing] = useState<Connection | null>(null)
  const [connected, setConnected] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const finishedRef = useRef(false)
  const companyAreas = areas.filter((area) => area.companyIds.includes(companyId))

  const poll = useCallback(async (id: string) => {
    try {
      const body = await apiClient.getJson(`/api/v1/integrations/whatsapp/${id}/pairing-status`)
      const next = parseConnection(body)
      setPairing(next)
      if (next.status === 'CONNECTED' && !finishedRef.current) {
        finishedRef.current = true
        setConnected(true)
        onChanged()
        window.setTimeout(() => onClose(), 1400)
      }
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo consultar el estado de vinculación.')))
    }
  }, [onChanged, onClose])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void
  close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    if (!initialId) return
    void
  restartPairing(initialId)
  }, [initialId])

  useEffect(() => {
    if (!pairing?.id) return
    const timer = window.setInterval(() => {
      void
  poll(pairing.id)
    }, 1500)
    return () => window.clearInterval(timer)
  }, [pairing?.id, poll])

  useEffect(() => {
    if (!pairing?.qr || !canvasRef.current) return
    void
  QRCode.toCanvas(canvasRef.current, pairing.qr, { width: 220, margin: 1, color: { dark: '#102f49', light: '#ffffff' } })
  }, [pairing?.qr])

  async function close() {
    if (pairing && pairing.status !== 'CONNECTED' && pairing.pairingState !== 'AUTHENTICATING' && pairing.pairingState !== 'RECONNECTING' && !connected) {
      try {
        await apiClient.postJson(`/api/v1/integrations/whatsapp/${pairing.id}/pairing/cancel`, {})
      } catch {
        // El backend conserva la conexión como pendiente si la cancelación no llega a completarse.
      }
      onChanged()
    }
    onClose()
  }

  async function restartPairing(id: string) {
    setSaving(true)
    setError(null)
    try {
      const body = await apiClient.postJson(`/api/v1/integrations/whatsapp/${id}/pairing`, {})
      setPairing(parseConnection(body))
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo generar un QR nuevo.')))
    } finally {
      setSaving(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!existingId) {
      if (name.trim().length < 3) nextErrors.name = 'Ingresa el nombre de la conexión.'
      if (!phone.trim()) nextErrors.phone = 'Ingresa el número de WhatsApp.'
      if (!companyId) nextErrors.companyId = 'Selecciona una empresa.'
      if (!areaId) nextErrors.areaId = 'Selecciona el uso o área responsable.'
    }
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    setSaving(true)
    setError(null)
    try {
      const body = existingId
        ? await apiClient.postJson(`/api/v1/integrations/whatsapp/${existingId}/pairing`, {})
        : await apiClient.postJson('/api/v1/integrations/whatsapp/pairing', {
            name: name.trim(),
            phoneNumber: phone.trim(),
            companyId,
            areaId,
            description: description.trim() || undefined,
          })
      const created = parseConnection(body)
      setPairing(created)
      onChanged()
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo iniciar la vinculación.')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="hisp-int-modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget) void
  close() }}>
      <div className="hisp-int-modal register" role="dialog" aria-modal="true" aria-labelledby="register-title">
        <div className="modal-head">
          <div>
            <h3 id="register-title">{tx('Registrar conexión de WhatsApp')}</h3>
            <div className="panel-sub">{tx('Registra un número corporativo y vincula su sesión.')}</div>
          </div>
          <button type="button" className="close" onClick={() => void
  close()} aria-label={tx('Cerrar')}>×</button>
        </div>
        <form className="modal-body" onSubmit={(event) => void
  submit(event)}>
          {!pairing ? (
            <>
              <div className="form-section">{tx('Datos de la conexión')}</div>
              {pending.length > 0 ? (
                <div className="form-field">
                  <label htmlFor="pendingConnection">{tx('Completar una vinculación pendiente')}</label>
                  <select id="pendingConnection" value={existingId} onChange={(event) => setExistingId(event.target.value)}>
                    <option value="">{tx('Registrar una conexión nueva')}</option>
                    {pending.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.phoneNumber}</option>)}
                  </select>
                </div>
              ) : null}
              {!existingId ? (
                <>
                  <div className="form-grid">
                    <div className="form-field">
                      <label htmlFor="regName">{tx('Nombre de la conexión *')}</label>
                      <input id="regName" value={name} onChange={(event) => setName(event.target.value)} placeholder={tx('Ej. WhatsApp comercial')} />
                      {fieldErrors.name ? <span className="field-error">{fieldErrors.name}</span> : null}
                    </div>
                    <div className="form-field">
                      <label htmlFor="regPhone">{tx('Número de WhatsApp *')}</label>
                      <input id="regPhone" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder={tx('+51 9XX XXX XXX')} />
                      {fieldErrors.phone ? <span className="field-error">{fieldErrors.phone}</span> : null}
                    </div>
                    <div className="form-field">
                      <label htmlFor="regCompany">{tx('Empresa *')}</label>
                      <select id="regCompany" value={companyId} onChange={(event) => { setCompanyId(event.target.value); setAreaId('') }}>
                        <option value="">{tx('Seleccionar empresa')}</option>
                        {companies.map((company) => <option key={company.id} value={company.id}>{company.tradeName || company.legalName}</option>)}
                      </select>
                      {fieldErrors.companyId ? <span className="field-error">{fieldErrors.companyId}</span> : null}
                    </div>
                    <div className="form-field">
                      <label htmlFor="regPurpose">{tx('Uso / área responsable *')}</label>
                      <select id="regPurpose" value={areaId} onChange={(event) => setAreaId(event.target.value)}>
                        <option value="">{tx('Seleccionar uso')}</option>
                        {companyAreas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
                      </select>
                      {fieldErrors.areaId ? <span className="field-error">{fieldErrors.areaId}</span> : null}
                    </div>
                  </div>
                  <div className="form-field">
                    <label htmlFor="regDescription">{tx('Descripción (opcional)')}</label>
                    <textarea id="regDescription" value={description} onChange={(event) => setDescription(event.target.value)} placeholder={tx('Detalle breve para identificar esta conexión')} />
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <div className="qr-panel show">
              {connected || pairing.status === 'CONNECTED' ? (
                <>
                  <p className="qr-success">{tx('¡Conexión exitosa!')}</p>
                  <p>{tx('El número')} {pairing.phoneNumber ?? ''} {tx('quedó vinculado correctamente.')}</p>
                </>
              ) : pairing.pairingState === 'AUTHENTICATING' ? (
                <div className="qr-wait">{tx('Confirmando la vinculación con WhatsApp…')}</div>
              ) : pairing.qr ? (
                <canvas ref={canvasRef} className="qr-visual" aria-label={tx('Código QR de vinculación')} />
              ) : (
                <div className="qr-wait">{pairingWaitLabel(pairing)}</div>
              )}
              {pairing.status !== 'CONNECTED' && pairing.pairingState !== 'AUTHENTICATING' && (!pairing.qr || pairing.lastError) ? (
                <button type="button" className="btn primary" disabled={saving} onClick={() => void
  restartPairing(pairing.id)}>{tx('Solicitar un QR nuevo')}</button>
              ) : null}
              {pairing.lastError && pairing.status !== 'CONNECTED' ? <p className="feedback error" role="alert">{pairing.lastError}</p> : null}
            </div>
          )}
          {error ? <p className="feedback error" role="alert">{error}</p> : null}
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => void
  close()}>{tx('Cancelar')}</button>
            {!pairing ? <button type="submit" className="btn primary" disabled={saving}>{saving ? tx('Generando…') : tx('Continuar y generar QR')}</button> : null}
          </div>
        </form>
      </div>
    </div>
  )
}

function DetailDrawer({ item, canManage, onClose, onDelete }: { item: Connection; canManage: boolean; onClose: () => void; onDelete: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <>
      <div className="hisp-int-drawer-backdrop show" onClick={onClose} />
      <aside className="hisp-int-drawer show" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <div className="hisp-int-drawer-head">
          <div>
            <h3 id="drawer-title">{tx('Detalles de conexión')}</h3>
            <p>{tx('Información y estado del canal de WhatsApp')}</p>
          </div>
          <button type="button" className="close" onClick={onClose} aria-label={tx('Cerrar')}>×</button>
        </div>
        <div className="hisp-int-drawer-body">
          <div className="hisp-int-drawer-hero"><strong>{item.name}</strong><span>{item.phoneNumber ?? tx('Sin número')}</span></div>
          <div className="hisp-int-drawer-row"><span>{tx('Estado')}</span><b>{STATUS_LABEL[item.status]}</b></div>
          <div className="hisp-int-drawer-row"><span>{tx('Identificador')}</span><b>{item.code}</b></div>
          <div className="hisp-int-drawer-row"><span>{tx('Empresa')}</span><b>{item.company.tradeName || item.company.legalName}</b></div>
          <div className="hisp-int-drawer-row"><span>{tx('Uso / área responsable')}</span><b>{item.usage}</b></div>
          <div className="hisp-int-drawer-row"><span>{tx('Descripción')}</span><b>{item.description || tx('Sin descripción')}</b></div>
          <div className="hisp-int-drawer-row"><span>{tx('Fecha de creación')}</span><b>{formatStamp(item.createdAt)}</b></div>
          <div className="hisp-int-drawer-row"><span>{tx('Última conexión')}</span><b>{item.lastConnectedAt ? formatStamp(item.lastConnectedAt) : tx('Sin autenticación')}</b></div>
          <div className="hisp-int-drawer-row"><span>{tx('Estado de sesión')}</span><b>{sessionLabel(item)}</b></div>
          <div className="hisp-int-drawer-row"><span>{tx('Última actividad')}</span><b>{item.lastActivityAt ? formatStamp(item.lastActivityAt) : tx('Sin actividad registrada')}</b></div>
        </div>
        <div className="hisp-int-drawer-actions">{canManage ? <button type="button" className="btn danger" onClick={onDelete}>{tx('Eliminar')}</button> : null}<button type="button" className="btn" onClick={onClose}>{tx('Cerrar')}</button></div>
      </aside>
    </>
  )
}

function pairingWaitLabel(item: Connection): string {
  if (item.lastError)
  return item.lastError
  if (item.pairingState === 'DISCONNECTED' || item.pairingState === 'LOGGED_OUT' || item.status === 'DISCONNECTED') {
    return tx('La vinculación se detuvo. Solicita un QR nuevo para continuar.')
  }
  if (item.pairingState === 'ERROR' || item.status === 'ERROR')
  return item.lastError || tx('No se pudo completar la vinculación.')
  return tx('Generando código QR…')
}

function sessionLabel(item: Connection): string {
  if (item.status === 'CONNECTED')
  return item.sessionActive ? tx('Sesión activa') : tx('Sesión autenticada')
  if (item.pairingState === 'RECONNECTING')
  return tx('Reconectando sesión autenticada')
  if (item.status === 'CONNECTING')
  return tx('Vinculación en curso')
  if (item.status === 'DISCONNECTED')
  return tx('Sesión cerrada')
  if (item.status === 'ERROR')
  return item.lastError || tx('Error de conexión')
  return tx('Sin vincular')
}

function formatStamp(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(platformLocale(), { dateStyle: 'medium', timeStyle: 'short', timeZone: platformTimeZone() }).format(date)
}

function parseSummary(body: unknown): Summary {
  if (!isRecord(body))
  throw new Error(tx('El resumen de integraciones no tiene el formato esperado.'))
  return {
    configured: numberOf(body.configured),
    active: numberOf(body.active),
    pending: numberOf(body.pending),
    messagesToday: typeof body.messagesToday === 'number' ? body.messagesToday : null,
    messagesAvailable: body.messagesAvailable === true,
  }
}

function parseCatalog(body: unknown): { companies: CompanyOption[]; areas: AreaOption[] } {
  if (!isRecord(body) || !Array.isArray(body.companies) || !Array.isArray(body.areas)) {
    throw new Error(tx('El catálogo de integraciones no tiene el formato esperado.'))
  }
  return {
    companies: body.companies.flatMap((item) => isRecord(item) && typeof item.id === 'string' && typeof item.legalName === 'string'
      ? [{ id: item.id, legalName: item.legalName, tradeName: typeof item.tradeName === 'string' ? item.tradeName : null }]
      : []),
    areas: body.areas.flatMap((item) => isRecord(item) && typeof item.id === 'string' && typeof item.name === 'string' && Array.isArray(item.companyIds)
      ? [{ id: item.id, name: item.name, companyIds: item.companyIds.filter((id): id is string => typeof id === 'string') }]
      : []),
  }
}

function parseList(body: unknown): Connection[] {
  if (!isRecord(body) || !Array.isArray(body.items))
  throw new Error(tx('El listado de conexiones no tiene el formato esperado.'))
  return body.items.map(parseConnection)
}

function parseConnection(body: unknown): Connection {
  if (!isRecord(body) || typeof body.id !== 'string' || typeof body.code !== 'string' || typeof body.name !== 'string') {
    throw new Error(tx('La conexión recibida no tiene el formato esperado.'))
  }
  const company = isRecord(body.company) ? body.company : {}
  return {
    id: body.id,
    code: body.code,
    name: body.name,
    phoneNumber: typeof body.phoneNumber === 'string' ? body.phoneNumber : null,
    usage: typeof body.usage === 'string' ? body.usage : tx('Uso general'),
    areaId: typeof body.areaId === 'string' ? body.areaId : null,
    description: typeof body.description === 'string' ? body.description : null,
    status: parseStatus(body.status),
    pairingState: typeof body.pairingState === 'string' ? body.pairingState : null,
    lastError: typeof body.lastError === 'string' ? body.lastError : null,
    lastConnectedAt: typeof body.lastConnectedAt === 'string' ? body.lastConnectedAt : null,
    lastActivityAt: typeof body.lastActivityAt === 'string' ? body.lastActivityAt : null,
    createdAt: typeof body.createdAt === 'string' ? body.createdAt : new Date().toISOString(),
    sessionActive: body.sessionActive === true,
    company: {
      id: typeof company.id === 'string' ? company.id : '',
      legalName: typeof company.legalName === 'string' ? company.legalName : '',
      tradeName: typeof company.tradeName === 'string' ? company.tradeName : null,
    },
    qr: typeof body.qr === 'string' ? body.qr : null,
    qrExpiresAt: typeof body.qrExpiresAt === 'string' ? body.qrExpiresAt : null,
  }
}

function parseStatus(value: unknown): ConnectionStatus {
  return value === 'CONNECTED' || value === 'DISCONNECTED' || value === 'CONNECTING' || value === 'ERROR' ? value : 'PENDING'
}

function numberOf(value: unknown): number {
  return typeof value === 'number' ? value : 0
}

function messageOf(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
