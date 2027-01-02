import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { setPlatformPreferences } from '../../shared/platform-clock.ts'
import { getLocale, setLocale, useI18n, tx } from '../../shared/i18n/i18n.tsx'
import {
  audioBlockedMessage,
  isNotificationSoundEnabled,
  playNotificationSound,
  setNotificationSoundEnabled,
  unlockNotificationAudio,
} from '../notifications/notification-sound.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './settings-page.css'

type SessionPolicyMode = 'IDLE_TIMEOUT' | 'ABSOLUTE_TIMEOUT'

interface Option {
  value: string
  label: string
}

interface SettingsSnapshot {
  timezone: string
  language: string
  timezoneOptions: Option[]
  languageOptions: Option[]
  sessionPolicy: SessionPolicyMode
  idleTimeoutMinutes: number
  absoluteTimeoutMinutes: number
  idleTimeoutOptions: number[]
  absoluteTimeoutOptions: number[]
  internalNotificationsEnabled: boolean
}

export function SettingsPage() {
  const { ask, dialog } = useConfirmDialog()
  const { load, refresh } = useSession()
  const { t } = useI18n()
  const canManage = load.phase === 'ready' && load.session.permissions.includes('settings.manage')
  const userId = load.phase === 'ready' ? load.session.user.id : ''
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [soundNotice, setSoundNotice] = useState<string | null>(null)
  const [saved, setSaved] = useState<SettingsSnapshot | null>(null)
  const [timezone, setTimezone] = useState('America/Lima')
  const [language, setLanguage] = useState(() => getLocale())
  const [policy, setPolicy] = useState<SessionPolicyMode>('IDLE_TIMEOUT')
  const [idleMinutes, setIdleMinutes] = useState(30)
  const [absoluteMinutes, setAbsoluteMinutes] = useState(480)
  const [notifications, setNotifications] = useState(true)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const dirty = useMemo(() => {
    if (!saved)
  return false
    return (
      timezone !== saved.timezone ||
      (canManage && language !== saved.language) ||
      policy !== saved.sessionPolicy ||
      idleMinutes !== saved.idleTimeoutMinutes ||
      absoluteMinutes !== saved.absoluteTimeoutMinutes ||
      notifications !== saved.internalNotificationsEnabled
    )
  }, [absoluteMinutes, canManage, idleMinutes, language, notifications, policy, saved, timezone])

  useEffect(() => {
    void
  loadSettings()
  }, [])

  useEffect(() => {
    if (userId) setSoundEnabled(isNotificationSoundEnabled(userId))
  }, [userId])

  async function loadSettings() {
    setLoading(true)
    setError(null)
    try {
      const body = await apiClient.getJson('/api/v1/settings/general')
      const snapshot = parseSettings(body)
      applySnapshot(snapshot)
      setSaved(snapshot)
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo cargar la configuración.')))
    } finally {
      setLoading(false)
    }
  }

  function applySnapshot(snapshot: SettingsSnapshot) {
    setTimezone(snapshot.timezone)
    setLanguage(getLocale() || snapshot.language)
    setPolicy(snapshot.sessionPolicy)
    setIdleMinutes(snapshot.idleTimeoutMinutes)
    setAbsoluteMinutes(snapshot.absoluteTimeoutMinutes)
    setNotifications(snapshot.internalNotificationsEnabled)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!canManage || saving) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const body = await apiClient.patchJson('/api/v1/settings/general', {
        timezone,
        language,
        sessionPolicy: policy,
        idleTimeoutMinutes: policy === 'IDLE_TIMEOUT' ? idleMinutes : undefined,
        absoluteTimeoutMinutes: policy === 'ABSOLUTE_TIMEOUT' ? absoluteMinutes : undefined,
        internalNotificationsEnabled: notifications,
      })
      const snapshot = parseSettings(body)
      applySnapshot(snapshot)
      setSaved(snapshot)
      setPlatformPreferences({ timezone: snapshot.timezone, language: snapshot.language })
      setLocale(snapshot.language)
      setNotice(t('settings.saved'))
      await refresh()
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudieron guardar los cambios.')))
    } finally {
      setSaving(false)
    }
  }

  async function cancel() {
    if (!saved) return
    if (dirty && !(await ask({ title: tx('Cambios sin guardar'), body: tx('Hay cambios sin guardar. ¿Deseas descartarlos?'), confirmLabel: tx('Descartar') }))) return
    applySnapshot(saved)
    setLocale(saved.language)
    setError(null)
    setNotice(null)
  }

  async function enableAndTestSound() {
    if (!userId) return
    setSoundNotice(null)
    setError(null)
    try {
      await unlockNotificationAudio()
      await playNotificationSound()
      setNotificationSoundEnabled(userId, true)
      setSoundEnabled(true)
      setSoundNotice(t('settings.soundOk'))
    } catch {
      setSoundNotice(audioBlockedMessage())
    }
  }

  function disableSound() {
    if (!userId) return
    setNotificationSoundEnabled(userId, false)
    setSoundEnabled(false)
    setSoundNotice(t('settings.soundOff'))
  }

  return (
    <Workspace title={tx('Configuración')}>
      <div className="hisp-settings">
        <div className="head">
          <div>
            <div className="eyebrow">{tx('ADMINISTRACIÓN DEL SISTEMA')}</div>
            <h1>{tx('Configuración')}</h1>
            <p>{tx('Administra los parámetros generales, la seguridad de acceso y las preferencias de notificación.')}</p>
          </div>
          <div className="live">{tx('● Sistema operativo')}</div>
        </div>

        <div className="layout">
          <nav className="settings" aria-label={tx('Configuración del sistema')}>
            <h4>{tx('CONFIGURACIÓN DEL SISTEMA')}</h4>
            <div className="tab">
              <span className="ti" aria-hidden="true">⚙</span>
              {tx('Configuración general')}
            </div>
          </nav>

          <section className="panel">
            <div className="phead">
              <div>
                <h2>{tx('Configuración general')}</h2>
                <p>{tx('Administra los parámetros esenciales de funcionamiento y acceso de la plataforma.')}</p>
              </div>
              <span className="tag">{tx('AJUSTES DEL SISTEMA')}</span>
            </div>

            {loading ? (
              <div className="skeleton-block" aria-live="polite">
                <div className="skeleton" />
                <div className="skeleton" />
                <div className="skeleton short" />
              </div>
            ) : null}

            {!loading && error && !saved ? (
              <div className="feedback error" role="alert">
                <p>{error}</p>
                <button type="button" className="btn" onClick={() => void
  loadSettings()}>{tx('Reintentar')}</button>
              </div>
            ) : null}

            {!loading && saved ? (
              <form onSubmit={(event) => void
  save(event)}>
                <div className="section">
                  <div className="section-title"><span className="section-num">01</span><h3>{tx('Preferencias regionales')}</h3></div>
                  <p className="section-sub">{tx('Define la zona horaria y el idioma utilizados en la plataforma.')}</p>
                  <div className="grid">
                    <article className="card">
                      <div className="card-head">
                        <span className="icon" aria-hidden="true">◷</span>
                        <div>
                          <h4>{tx('Zona horaria')}</h4>
                          <p className="sub">{tx('Se utiliza para fechas, horarios y registros de actividad.')}</p>
                        </div>
                      </div>
                      <div className="field">
                        <label htmlFor="timezone">{tx('Zona horaria del sistema')}</label>
                        <select id="timezone" value={timezone} disabled={!canManage || saving} onChange={(event) => setTimezone(event.target.value)}>
                          {saved.timezoneOptions.map((option) => (
                            <option key={option.value} value={option.value}>{tx(option.label)}</option>
                          ))}
                        </select>
                      </div>
                      <div className="field-note">{timezone === 'America/Lima' ? tx('Configuración horaria de Perú.') : tx('Zona horaria institucional de la plataforma.')}</div>
                    </article>

                    <article className="card">
                      <div className="card-head">
                        <span className="icon" aria-hidden="true">文</span>
                        <div>
                          <h4>{tx('Idioma')}</h4>
                          <p className="sub">{tx('Idioma de visualización de los módulos y mensajes.')}</p>
                        </div>
                      </div>
                      <div className="field">
                        <label htmlFor="language">{tx('Idioma de la plataforma')}</label>
                        <select id="language" value={language} disabled={saving} onChange={(event) => {
                          const next = event.target.value === 'en' ? 'en' : 'es'
                          setLanguage(next)
                          setLocale(next)
                        }}>
                          {saved.languageOptions.map((option) => (
                            <option key={option.value} value={option.value}>{tx(option.label)}</option>
                          ))}
                        </select>
                      </div>
                      <div className="field-note">{tx('Se aplica a la interfaz del usuario.')}</div>
                    </article>
                  </div>
                </div>

                <div className="section">
                  <div className="section-title"><span className="section-num">02</span><h3>{tx('Seguridad y sesiones')}</h3></div>
                  <p className="section-sub">{tx('Define cómo y cuándo deben finalizar las sesiones de los usuarios.')}</p>
                  <div className="grid">
                    <article
                      className={`card security-card${policy === 'IDLE_TIMEOUT' ? ' selected' : ''}`}
                      onClick={() => { if (canManage && !saving) setPolicy('IDLE_TIMEOUT') }}
                    >
                      <div className="card-head">
                        <span className="icon" aria-hidden="true">◉</span>
                        <div>
                          <h4>{tx('Tiempo máximo de inactividad')}</h4>
                          <p className="sub">{tx('Cierra la sesión cuando el usuario deja de interactuar con la plataforma.')}</p>
                        </div>
                      </div>
                      <div className="field">
                        <label htmlFor="idleTimeout">{tx('Cerrar sesión después de')}</label>
                        <select
                          id="idleTimeout"
                          value={idleMinutes}
                          disabled={!canManage || saving || policy !== 'IDLE_TIMEOUT'}
                          onChange={(event) => {
                            setPolicy('IDLE_TIMEOUT')
                            setIdleMinutes(Number(event.target.value))
                          }}
                        >
                          {saved.idleTimeoutOptions.map((value) => (
                            <option key={value} value={value}>{timeoutLabel(value)}</option>
                          ))}
                        </select>
                      </div>
                      {policy === 'IDLE_TIMEOUT' ? <div className="radio-line"><span className="dot" /> {tx('Mecanismo seleccionado')}</div> : <div className="radio-line muted">{tx('Mecanismo inactivo')}</div>}
                    </article>

                    <article
                      className={`card security-card${policy === 'ABSOLUTE_TIMEOUT' ? ' selected' : ''}`}
                      onClick={() => { if (canManage && !saving) setPolicy('ABSOLUTE_TIMEOUT') }}
                    >
                      <div className="card-head">
                        <span className="icon" aria-hidden="true">◷</span>
                        <div>
                          <h4>{tx('Duración absoluta de sesión')}</h4>
                          <p className="sub">{tx('Establece el tiempo máximo que una sesión puede permanecer abierta, incluso con actividad.')}</p>
                        </div>
                      </div>
                      <div className="field">
                        <label htmlFor="absoluteTimeout">{tx('Finalizar sesión después de')}</label>
                        <select
                          id="absoluteTimeout"
                          value={absoluteMinutes}
                          disabled={!canManage || saving || policy !== 'ABSOLUTE_TIMEOUT'}
                          onChange={(event) => {
                            setPolicy('ABSOLUTE_TIMEOUT')
                            setAbsoluteMinutes(Number(event.target.value))
                          }}
                        >
                          {saved.absoluteTimeoutOptions.map((value) => (
                            <option key={value} value={value}>{timeoutLabel(value)}</option>
                          ))}
                        </select>
                      </div>
                      <div className="field-note">{tx('Se mide desde el inicio de sesión.')}</div>
                      {policy === 'ABSOLUTE_TIMEOUT' ? <div className="radio-line"><span className="dot" /> {tx('Mecanismo seleccionado')}</div> : <div className="radio-line muted">{tx('Mecanismo inactivo')}</div>}
                    </article>
                  </div>
                </div>

                <div className="section">
                  <div className="section-title"><span className="section-num">03</span><h3>{tx('Notificaciones')}</h3></div>
                  <p className="section-sub">{tx('Controla los avisos personales que aparecen dentro de la plataforma.')}</p>
                  <div className="notification">
                    <div className="n-left">
                      <span className="icon" aria-hidden="true">♧</span>
                      <div>
                        <h4>{tx('Notificaciones internas')}</h4>
                        <p>{tx('Recibe alertas de tareas asignadas, vencimientos, aprobaciones y eventos relevantes dentro del sistema.')}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`toggle${notifications ? '' : ' off'}`}
                      role="switch"
                      aria-checked={notifications}
                      aria-label={tx('Activar o desactivar notificaciones internas')}
                      disabled={!canManage || saving}
                      onClick={() => setNotifications((current) => !current)}
                    >
                      <span />
                    </button>
                  </div>
                  <div className="sound-panel">
                    <h4>{t('settings.soundTitle')}</h4>
                    <p className="section-sub">{t('settings.soundLead')}</p>
                    <div className={`sound-status${soundEnabled ? '' : ' off'}`}>
                      {soundEnabled ? t('settings.soundOn') : t('settings.soundOff')}
                    </div>
                    <div className="sound-actions">
                      <button type="button" className="btn primary" onClick={() => void
  enableAndTestSound()}>
                        {t('settings.soundEnable')}
                      </button>
                      <button type="button" className="btn" disabled={!soundEnabled} onClick={disableSound}>
                        {t('settings.soundDisable')}
                      </button>
                    </div>
                    {soundNotice ? <p className="feedback">{soundNotice}</p> : null}
                  </div>
                </div>

                {error ? <p className="feedback error" role="alert">{error}</p> : null}
                {notice ? <p className="feedback ok">{notice}</p> : null}
                {!canManage ? <p className="feedback">{tx('Puede consultar la configuración. Solo un administrador con permiso de modificación puede guardar cambios.')}</p> : null}
                {dirty ? <p className="feedback">{tx('Hay cambios pendientes de guardar.')}</p> : null}

                <div className="foot">
                  <button type="button" className="btn" disabled={saving} onClick={() => void
  cancel()}>{tx('Cancelar')}</button>
                  {canManage ? (
                    <button type="submit" className="btn primary" disabled={saving || !dirty}>
                      {saving ? tx('Guardando…') : tx('Guardar cambios')}
                    </button>
                  ) : null}
                </div>
              </form>
            ) : null}
          </section>
        </div>
      </div>
      {dialog}
    </Workspace>
  )
}

function parseSettings(body: unknown): SettingsSnapshot {
  if (!isRecord(body))
  throw new Error(tx('La configuración recibida no tiene el formato esperado.'))
  return {
    timezone: typeof body.timezone === 'string' ? body.timezone : 'America/Lima',
    language: typeof body.language === 'string' ? body.language : 'es',
    timezoneOptions: parseOptions(body.timezoneOptions),
    languageOptions: parseOptions(body.languageOptions),
    sessionPolicy: body.sessionPolicy === 'ABSOLUTE_TIMEOUT' ? 'ABSOLUTE_TIMEOUT' : 'IDLE_TIMEOUT',
    idleTimeoutMinutes: typeof body.idleTimeoutMinutes === 'number' ? body.idleTimeoutMinutes : 30,
    absoluteTimeoutMinutes: typeof body.absoluteTimeoutMinutes === 'number' ? body.absoluteTimeoutMinutes : 480,
    idleTimeoutOptions: parseNumbers(body.idleTimeoutOptions, [15, 30, 60, 120, 240, 1440]),
    absoluteTimeoutOptions: parseNumbers(body.absoluteTimeoutOptions, [60, 240, 480, 720, 1440, 10080, 43200]),
    internalNotificationsEnabled: body.internalNotificationsEnabled !== false,
  }
}

function parseOptions(value: unknown): Option[] {
  if (!Array.isArray(value))
  return []
  return value.flatMap((item) => (
    isRecord(item) && typeof item.value === 'string' && typeof item.label === 'string'
      ? [{ value: item.value, label: item.label }]
      : []
  ))
}

function parseNumbers(value: unknown, fallback: number[]): number[] {
  if (!Array.isArray(value))
  return fallback
  const numbers = value.filter((item): item is number => typeof item === 'number')
  return numbers.length > 0 ? numbers : fallback
}

function timeoutLabel(minutes: number): string {
  if (minutes < 60)
  return `${minutes} minutos`
  if (minutes === 60)
  return '1 hora'
  if (minutes % 1440 === 0) {
    const days = minutes / 1440
    return days === 1 ? '24 horas' : tx('{v0} días', { v0: days })
  }
  const hours = minutes / 60
  return hours === 1 ? '1 hora' : `${hours} horas`
}

function messageOf(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
