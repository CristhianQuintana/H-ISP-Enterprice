import { useEffect, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { CompaniesDirectory } from './companies-directory.tsx'
import './settings-page.css'

export { UsersPage } from './web-users-directory.tsx'
export { PersonnelPage } from './employee-pages.tsx'
export { DashboardPage } from './executive-dashboard.tsx'
export { AuditPage } from './audit-directory.tsx'
export { MobileAccessPage } from './mobile-access-page.tsx'

type SettingsTab = 'general' | 'security' | 'notifications'
type SessionPolicyMode = 'IDLE_TIMEOUT' | 'ABSOLUTE_TIMEOUT'

const IDLE_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 15, label: '15 minutos' },
  { value: 30, label: '30 minutos' },
  { value: 60, label: '1 hora' },
  { value: 120, label: '2 horas' },
  { value: 240, label: '4 horas' },
  { value: 1440, label: '24 horas' },
]

const ABSOLUTE_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 60, label: '1 hora' },
  { value: 240, label: '4 horas' },
  { value: 480, label: '8 horas' },
  { value: 720, label: '12 horas' },
  { value: 1440, label: '24 horas' },
  { value: 10080, label: '7 días' },
  { value: 43200, label: '30 días' },
]

export function CompaniesPage() {
  const { load } = useSession()
  const canManage = load.phase === 'ready' && load.session.permissions.includes('companies.manage')
  const userId = load.phase === 'ready' ? load.session.user.id : ''
  const [title, setTitle] = useState('Empresas')
  return (
    <Workspace title={title}>
      <CompaniesDirectory
        canManage={canManage}
        userId={userId}
        onTitle={setTitle}
        canViewAreas={load.phase === 'ready' && load.session.permissions.includes('companies.view')}
      />
    </Workspace>
  )
}

export function SettingsPage() {
  const { load, refresh } = useSession()
  const canManage = load.phase === 'ready' && load.session.permissions.includes('settings.manage')
  const [tab, setTab] = useState<SettingsTab>('security')
  const [policy, setPolicy] = useState<SessionPolicyMode>('IDLE_TIMEOUT')
  const [idleMinutes, setIdleMinutes] = useState(30)
  const [absoluteMinutes, setAbsoluteMinutes] = useState(480)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    void apiClient.getJson('/api/v1/settings/session').then((body) => {
      if (!active || !isRecord(body)) return
      const mode = body.sessionPolicy === 'ABSOLUTE_TIMEOUT' ? 'ABSOLUTE_TIMEOUT' : 'IDLE_TIMEOUT'
      setPolicy(mode)
      if (typeof body.idleTimeoutMinutes === 'number') setIdleMinutes(body.idleTimeoutMinutes)
      if (typeof body.absoluteTimeoutMinutes === 'number') setAbsoluteMinutes(body.absoluteTimeoutMinutes)
      setError(null)
    }).catch((caught: unknown) => {
      if (active) setError(messageOf(caught))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!canManage) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await apiClient.patchJson('/api/v1/settings/session', {
        sessionPolicy: policy,
        idleTimeoutMinutes: policy === 'IDLE_TIMEOUT' ? idleMinutes : undefined,
        absoluteTimeoutMinutes: policy === 'ABSOLUTE_TIMEOUT' ? absoluteMinutes : undefined,
      })
      setNotice('La política de sesiones se guardó correctamente.')
      await refresh()
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setSaving(false)
    }
  }

  function resetLocal() {
    setNotice(null)
    setError(null)
    setLoading(true)
    void apiClient.getJson('/api/v1/settings/session').then((body) => {
      if (!isRecord(body)) return
      setPolicy(body.sessionPolicy === 'ABSOLUTE_TIMEOUT' ? 'ABSOLUTE_TIMEOUT' : 'IDLE_TIMEOUT')
      if (typeof body.idleTimeoutMinutes === 'number') setIdleMinutes(body.idleTimeoutMinutes)
      if (typeof body.absoluteTimeoutMinutes === 'number') setAbsoluteMinutes(body.absoluteTimeoutMinutes)
    }).catch((caught: unknown) => setError(messageOf(caught)))
      .finally(() => setLoading(false))
  }

  return (
    <Workspace title="Configuración">
      <div className="hisp-settings">
        <div className="head">
          <div>
            <div className="eyebrow">Administración del sistema</div>
            <h1>Configuración</h1>
            <p>Administra los parámetros generales, la seguridad de acceso y las notificaciones de H-ISP.</p>
          </div>
          <span className="status">● Sistema operativo</span>
        </div>

        <div className="layout">
          <nav className="nav" aria-label="Apartados de configuración">
            <div className="navtitle">Configuración del sistema</div>
            <button type="button" className={`link${tab === 'general' ? ' active' : ''}`} onClick={() => setTab('general')}>⚙ &nbsp; General</button>
            <button type="button" className={`link${tab === 'security' ? ' active' : ''}`} onClick={() => setTab('security')}>♙ &nbsp; Seguridad y sesiones</button>
            <button type="button" className={`link${tab === 'notifications' ? ' active' : ''}`} onClick={() => setTab('notifications')}>♧ &nbsp; Notificaciones</button>
          </nav>

          <section className="panel">
            {tab === 'general' ? (
              <>
                <div className="secthead">
                  <div>
                    <h2>Configuración general</h2>
                    <p>Parámetros globales de funcionamiento y preferencias comunes de H-ISP.</p>
                  </div>
                  <span className="tag">GENERAL</span>
                </div>
                <p className="muted-note">La identidad institucional y las preferencias regionales se administrarán en una iteración posterior. Use Seguridad y sesiones para el control de duración de sesión.</p>
              </>
            ) : null}

            {tab === 'security' ? (
              <form onSubmit={(event) => void save(event)}>
                <div className="secthead">
                  <div>
                    <h2>Seguridad y sesiones</h2>
                    <p>Administra autenticación, contraseñas, sesiones y restricciones de acceso de los usuarios.</p>
                  </div>
                  <span className="tag">SEGURIDAD</span>
                </div>

                <div className="group">
                  <h3>Control de sesiones</h3>
                  <p>Selecciona un único criterio para controlar la duración de las sesiones. Ambos mecanismos están disponibles, pero solo uno puede estar activo a la vez.</p>
                  {loading ? <p className="muted-note">Cargando política institucional…</p> : null}
                  <div className="session-grid">
                    <div className={`session-card${policy === 'IDLE_TIMEOUT' ? ' is-selected' : ' is-disabled'}`}>
                      <label className="session-choice">
                        <input
                          type="radio"
                          name="sessionPolicy"
                          value="IDLE_TIMEOUT"
                          checked={policy === 'IDLE_TIMEOUT'}
                          disabled={!canManage || loading}
                          onChange={() => setPolicy('IDLE_TIMEOUT')}
                        />
                        Activar este control
                      </label>
                      <div className="session-card-head">
                        <div>
                          <h4>Tiempo máximo de inactividad</h4>
                          <p>Finaliza la sesión cuando el usuario permanece sin interactuar con H-ISP durante el periodo establecido.</p>
                        </div>
                        <span className="session-number">01</span>
                      </div>
                      <label className="field-label" htmlFor="idleTimeout">Cerrar sesión después de</label>
                      <select
                        id="idleTimeout"
                        value={idleMinutes}
                        disabled={!canManage || loading || policy !== 'IDLE_TIMEOUT'}
                        onChange={(event) => setIdleMinutes(Number(event.target.value))}
                      >
                        {IDLE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                      <div className="session-foot"><span>⌁</span><span>Se mide desde la <b>última actividad</b> del usuario.</span></div>
                    </div>

                    <div className={`session-card${policy === 'ABSOLUTE_TIMEOUT' ? ' is-selected' : ' is-disabled'}`}>
                      <label className="session-choice">
                        <input
                          type="radio"
                          name="sessionPolicy"
                          value="ABSOLUTE_TIMEOUT"
                          checked={policy === 'ABSOLUTE_TIMEOUT'}
                          disabled={!canManage || loading}
                          onChange={() => setPolicy('ABSOLUTE_TIMEOUT')}
                        />
                        Activar este control
                      </label>
                      <div className="session-card-head">
                        <div>
                          <h4>Duración absoluta de sesión</h4>
                          <p>Establece el tiempo máximo que una sesión puede permanecer abierta desde el inicio de sesión, aunque el usuario siga activo.</p>
                        </div>
                        <span className="session-number">02</span>
                      </div>
                      <label className="field-label" htmlFor="absoluteTimeout">Finalizar sesión después de</label>
                      <select
                        id="absoluteTimeout"
                        value={absoluteMinutes}
                        disabled={!canManage || loading || policy !== 'ABSOLUTE_TIMEOUT'}
                        onChange={(event) => setAbsoluteMinutes(Number(event.target.value))}
                      >
                        {ABSOLUTE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                      <div className="session-foot"><span>◷</span><span>Se mide desde el <b>inicio de sesión</b>.</span></div>
                    </div>
                  </div>
                  <div className="session-summary">
                    <span>ⓘ</span>
                    <div>
                      <strong>Selección excluyente:</strong> solo se aplicará el control marcado. Al cambiar de opción, el otro mecanismo quedará desactivado. Guarda los cambios para aplicar la política seleccionada. La validación se ejecuta en el backend en cada solicitud autenticada.
                    </div>
                  </div>
                </div>

                {error ? <p className="alert" role="alert">{error}</p> : null}
                {notice ? <p className="ok">{notice}</p> : null}

                <div className="actions">
                  <button type="button" className="btn" disabled={saving || loading} onClick={resetLocal}>Cancelar</button>
                  {canManage ? (
                    <button type="submit" className="btn primary" disabled={saving || loading}>
                      {saving ? 'Guardando…' : 'Guardar cambios'}
                    </button>
                  ) : (
                    <p className="muted-note">Puede consultar la política. Solo un administrador con permiso de configuración puede modificarla.</p>
                  )}
                </div>
              </form>
            ) : null}

            {tab === 'notifications' ? (
              <>
                <div className="secthead">
                  <div>
                    <h2>Notificaciones</h2>
                    <p>Configura únicamente cómo deseas recibir avisos personales dentro de H-ISP.</p>
                  </div>
                  <span className="tag">PREFERENCIAS PERSONALES</span>
                </div>
                <p className="muted-note">Las preferencias de sonido se gestionan desde el centro de notificaciones. Este apartado no altera el control de sesiones.</p>
              </>
            ) : null}
          </section>
        </div>
      </div>
    </Workspace>
  )
}

export { ActivityCenterPage } from '../activity/activity-center-page.tsx'

function messageOf(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : 'No se pudo completar la operación.'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

