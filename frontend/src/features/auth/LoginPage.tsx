import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import {useI18n, tx } from '../../shared/i18n/i18n.tsx'
import './login.css'

type Stage = 'credentials' | 'closing' | 'opening' | 'verification' | 'returning' | 'restoring'

const CLOSE_MS = 400
const OPEN_MS = 500
const INSTITUTIONAL_WORDS = ['Coordinados.', 'Conectados.', 'En control.', 'En equipo.'] as const

export function LoginPage() {
  const { load, refresh } = useSession()
  const { t, tx } = useI18n()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [challengeId, setChallengeId] = useState<string | null>(null)
  const [expiresAt, setExpiresAt] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(() => {
    const notice = sessionStorage.getItem('hisp.auth-notice')
    if (notice) sessionStorage.removeItem('hisp.auth-notice')
    return notice
  })
  const [pending, setPending] = useState(false)
  const [pendingAction, setPendingAction] = useState<'login' | 'verify' | 'resend' | null>(null)
  const [stage, setStage] = useState<Stage>('credentials')
  const timers = useRef<number[]>([])
  const remaining = useRemaining(expiresAt, stage === 'verification' || stage === 'opening' || stage === 'returning')
  const transitioning = stage === 'closing' || stage === 'opening' || stage === 'returning' || stage === 'restoring'
  const showLogin = stage === 'credentials' || stage === 'closing' || stage === 'restoring'
  const showCode = stage === 'verification' || stage === 'opening' || stage === 'returning'

  useEffect(() => {
    return () => {
      for (const timer of timers.current) window.clearTimeout(timer)
    }
  }, [])

  if (load.phase === 'ready') {
    return <Navigate to="/inicio" replace />
  }

  function moveTo(target: 'credentials' | 'verification') {
    for (const timer of timers.current) window.clearTimeout(timer)
    timers.current = []
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (target === 'credentials') {
        setChallengeId(null)
        setExpiresAt(null)
        setCode('')
      }
      setStage(target)
      return
    }
    setStage(target === 'verification' ? 'closing' : 'returning')
    timers.current.push(window.setTimeout(() => setStage(target === 'verification' ? 'opening' : 'restoring'), CLOSE_MS))
    timers.current.push(
      window.setTimeout(() => {
        if (target === 'credentials') {
          setChallengeId(null)
          setExpiresAt(null)
          setCode('')
        }
        setStage(target)
      }, CLOSE_MS + OPEN_MS),
    )
  }

  async function submitCredentials(event: FormEvent) {
    event.preventDefault()
    if (pending || stage !== 'credentials') return
    setError(null)
    setPending(true)
    setPendingAction('login')
    try {
      const body = await apiClient.postJson('/api/v1/auth/login', { email, password })
      const challenge = readChallenge(body)
      if (!challenge) {
        setError(tx('No se pudo iniciar la verificación.'))
        return
      }
      setChallengeId(challenge.challengeId)
      setExpiresAt(challenge.expiresAt)
      moveTo('verification')
    } catch (caught) {
      setError(caught instanceof ApiError ? tx(caught.message) : tx('No se pudo iniciar sesión.'))
    } finally {
      setPending(false)
      setPendingAction(null)
    }
  }

  async function submitCode(event: FormEvent) {
    event.preventDefault()
    if (!challengeId || pending || stage !== 'verification') return
    if (code.length !== 6) {
      setError(tx('Ingrese los seis dígitos del código.'))
      return
    }
    setError(null)
    setPending(true)
    setPendingAction('verify')
    try {
      await apiClient.postJson('/api/v1/auth/verification', { challengeId, code })
      await refresh()
      navigate('/inicio', { replace: true })
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo verificar el código.'))
    } finally {
      setPending(false)
      setPendingAction(null)
    }
  }

  async function resend() {
    if (!challengeId || pending || stage !== 'verification') return
    setError(null)
    setPending(true)
    setPendingAction('resend')
    try {
      const body = await apiClient.postJson('/api/v1/auth/verification/resend', { challengeId })
      const nextExpiry = readExpiresAt(body)
      if (nextExpiry) setExpiresAt(nextExpiry)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo reenviar el código.'))
    } finally {
      setPending(false)
      setPendingAction(null)
    }
  }

  const expired = remaining !== null && remaining <= 0

  return (
    <main className="login-screen">
      <section className="login-panel login-panel-visual brand-waves text-white" aria-label={tx('Identidad corporativa')}>
        <img className="login-brand" src="/brand/isonet-corporation.png" alt={tx('ISONet Corporation')} />
        <div className="login-visual-copy flex h-full flex-col px-10 py-12 lg:px-16">
          <div className="login-visual-stack">
            <span className="login-brand-slot" aria-hidden="true" />
            <div className="login-visual-message">
            <h1 className="login-headline">
              {tx('Una nueva forma de trabajar,')}
              <RotatingWord />
            </h1>
            <p className="login-lead">
              {tx('Un espacio de trabajo centralizado para gestionar operaciones, clientes y servicios con información clara y control en cada proceso.')}
            </p>
            <ul className="login-features">
              <li className="login-feature">
                <span className="login-feature-icon" aria-hidden="true">
                  <AccessIcon />
                </span>
                <span className="login-feature-title">{t('login.feature.protected')}</span>
              </li>
              <li className="login-feature">
                <span className="login-feature-icon" aria-hidden="true">
                  <CentralIcon />
                </span>
                <span className="login-feature-title">{t('login.feature.central')}</span>
              </li>
              <li className="login-feature">
                <span className="login-feature-icon" aria-hidden="true">
                  <ConnectIcon />
                </span>
                <span className="login-feature-title">{t('login.feature.connectivity')}</span>
              </li>
            </ul>
            </div>
          </div>
        </div>
      </section>
      <section className="login-panel login-panel-form">
        <img className="login-brand-mobile" src="/brand/isonet-corporation.png" alt={tx('ISONet Corporation')} />
        <div className="auth-stage" aria-busy={pending || transitioning}>
          <div className={`auth-card${stage === 'closing' || stage === 'returning' ? ' is-contracting' : ''}${stage === 'opening' || stage === 'restoring' ? ' is-expanding' : ''}`}>
            {showLogin ? (
              <div className={curtainClass(stage, 'login')}>
                <div className="auth-curtain-body">
                  <p className="text-sm font-semibold text-tech">{t('login.access')}</p>
                  <h2 className="mt-2 text-4xl font-bold text-navy">{t('login.title')}</h2>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    {t('login.lead')}
                  </p>
                  {error && stage === 'credentials' ? <Alert message={error} /> : null}
                  <form className="mt-8 flex flex-col gap-5" onSubmit={(event) => void
  submitCredentials(event)}>
                    <div className="login-field flex flex-col gap-1">
                      <label className="text-base font-semibold" htmlFor="email">{t('login.email')}</label>
                      <input
                        id="email"
                        type="email"
                        autoComplete="username"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        className="h-14 rounded-lg border border-[#DCE2E8] px-4 text-base"
                        disabled={transitioning}
                        required
                      />
                    </div>
                    <div className="login-field flex flex-col gap-1">
                      <label className="text-base font-semibold" htmlFor="password">{t('login.password')}</label>
                      <div className="flex gap-2">
                        <input
                          id="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          className="h-14 min-w-0 flex-1 rounded-lg border border-[#DCE2E8] px-4 text-base"
                          disabled={transitioning}
                          required
                        />
                        <button
                          type="button"
                          className="rounded-lg border border-[#DCE2E8] px-4 text-sm"
                          disabled={transitioning}
                          onClick={() => setShowPassword((current) => !current)}
                        >
                          {showPassword ? t('login.hide') : t('login.show')}
                        </button>
                      </div>
                    </div>
                    <button type="submit" disabled={pending || transitioning} className="mt-1 h-14 rounded-lg bg-tech text-base font-semibold text-white disabled:opacity-60">
                      {pendingAction === 'login' ? t('login.validating') : t('login.submit')}
                    </button>
                  </form>
                </div>
              </div>
            ) : null}
            {showCode ? (
              <div className={curtainClass(stage, 'code')}>
                <div className="auth-curtain-body">
                  <p className="text-sm font-semibold text-tech">{t('login.access')}</p>
                  <h2 className="mt-2 text-4xl font-bold text-navy">{t('login.verifyTitle')}</h2>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    {t('login.verifyLead', { email: maskEmail(email) })}
                  </p>
                  {remaining !== null ? (
                    <p className="mt-3 text-sm text-muted" aria-live="polite">
                      {remaining > 0
                        ? tx('El código vence en {v0}.', { v0: formatRemaining(remaining) })
                        : tx('El código venció. Puede solicitar uno nuevo.')}
                    </p>
                  ) : null}
                  {error && stage === 'verification' ? <Alert message={error} /> : null}
                  <form className="mt-8 flex flex-col gap-5" onSubmit={(event) => void
  submitCode(event)}>
                    <div className="login-field flex flex-col gap-1">
                      <label className="text-base font-semibold" htmlFor="verification-code">{t('login.code')}</label>
                      <OtpInput value={code} disabled={pending || transitioning} onChange={setCode} />
                    </div>
                    <button type="submit" disabled={pending || transitioning || expired} className="mt-1 h-14 rounded-lg bg-tech text-base font-semibold text-white disabled:opacity-60">
                      {pendingAction === 'verify' ? t('login.verify') : t('login.verify')}
                    </button>
                    <button type="button" disabled={pending || transitioning} className="text-sm font-semibold text-tech disabled:opacity-60" onClick={() => void
  resend()}>
                      {pendingAction === 'resend' ? t('login.resend') : t('login.resend')}
                    </button>
                    <button
                      type="button"
                      disabled={pending || transitioning}
                      className="text-sm text-muted disabled:opacity-60"
                      onClick={() => {
                        setError(null)
                        moveTo('credentials')
                      }}
                    >
                      {tx('Volver al inicio de sesión')}
                    </button>
                  </form>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>
    </main>
  )
}

function OtpInput({
  value,
  disabled,
  onChange,
}: {
  value: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  const inputs = useRef<Array<HTMLInputElement | null>>([])
  const digits = Array.from({ length: 6 }, (_, index) => value[index] ?? '')

  function focusCell(index: number) {
    inputs.current[Math.max(0, Math.min(5, index))]?.focus()
  }

  function writeDigits(next: string, focusIndex: number) {
    onChange(next.replace(/\D/g, '').slice(0, 6))
    window.requestAnimationFrame(() => focusCell(focusIndex))
  }

  return (
    <div className="otp-input" role="group" aria-label={tx('Código de verificación')}>
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(node) => {
            inputs.current[index] = node
          }}
          id={index === 0 ? 'verification-code' : undefined}
          className="otp-cell"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          pattern="[0-9]*"
          maxLength={1}
          value={digit}
          disabled={disabled}
          autoFocus={index === 0}
          required
          aria-label={tx('Dígito {v0} de 6', { v0: index + 1 })}
          onChange={(event) => {
            const typed = event.target.value.replace(/\D/g, '')
            if (typed.length > 1) {
              writeDigits(typed, Math.min(typed.length, 5))
              return
            }
            if (!typed) return
            const compact = value.replace(/\D/g, '').slice(0, 6)
            const next = `${compact.slice(0, index)}${typed}${compact.slice(index + 1)}`
            writeDigits(next, index < 5 ? index + 1 : index)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Backspace') {
              event.preventDefault()
              const compact = value.replace(/\D/g, '').slice(0, 6)
              if (compact[index]) {
                writeDigits(`${compact.slice(0, index)}${compact.slice(index + 1)}`, index > 0 ? index - 1 : index)
                return
              }
              if (index > 0) {
                writeDigits(`${compact.slice(0, index - 1)}${compact.slice(index)}`, index - 1)
              }
              return
            }
            if (event.key === 'ArrowLeft') {
              event.preventDefault()
              focusCell(index - 1)
            }
            if (event.key === 'ArrowRight') {
              event.preventDefault()
              focusCell(index + 1)
            }
          }}
          onPaste={(event) => {
            event.preventDefault()
            const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
            if (!pasted) return
            writeDigits(pasted, Math.min(pasted.length, 5))
          }}
        />
      ))}
    </div>
  )
}

function RotatingWord() {
  const [index, setIndex] = useState(0)
  const [visible, setVisible] = useState(true)
  const reduced = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    if (reduced.current) return
    let swapTimer = 0
    const timer = window.setInterval(() => {
      setVisible(false)
      swapTimer = window.setTimeout(() => {
        setIndex((current) => (current + 1) % INSTITUTIONAL_WORDS.length)
        setVisible(true)
      }, 460)
    }, 3200)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(swapTimer)
    }
  }, [])

  return (
    <span className="login-word-slot">
      <span className={visible ? 'login-word is-in' : 'login-word is-out'}>{tx(INSTITUTIONAL_WORDS[index] ?? '')}</span>
    </span>
  )
}

function AccessIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3.5 5.5 6.2v5.3c0 4.1 2.7 7.8 6.5 8.9 3.8-1.1 6.5-4.8 6.5-8.9V6.2L12 3.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M9.2 12.1 11.1 14l3.8-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CentralIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="4" width="7" height="7" rx="1.6" stroke="currentColor" strokeWidth="1.7" />
      <rect x="13" y="4" width="7" height="7" rx="1.6" stroke="currentColor" strokeWidth="1.7" />
      <rect x="4" y="13" width="7" height="7" rx="1.6" stroke="currentColor" strokeWidth="1.7" />
      <rect x="13" y="13" width="7" height="7" rx="1.6" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  )
}

function ConnectIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="16.4" r="1.5" fill="currentColor" />
      <path d="M7.4 13.2a6.4 6.4 0 0 1 9.2 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M4.6 10.2a10.2 10.2 0 0 1 14.8 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M2.4 7.2a13.8 13.8 0 0 1 19.2 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function Alert({ message }: { message: string }) {
  return (
    <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
      {message}
    </p>
  )
}

function curtainClass(stage: Stage, panel: 'login' | 'code'): string {
  const closing = panel === 'login' ? stage === 'closing' : stage === 'returning'
  const opening = panel === 'login' ? stage === 'restoring' : stage === 'opening'
  if (closing)
  return 'auth-curtain is-closing'
  if (opening)
  return 'auth-curtain is-opening'
  return 'auth-curtain is-settled'
}

function readChallenge(value: unknown): { challengeId: string; expiresAt: string | null } | null {
  if (typeof value !== 'object' || value === null || !('challengeId' in value) || typeof value.challengeId !== 'string') {
    return null
  }
  return { challengeId: value.challengeId, expiresAt: readExpiresAt(value) }
}

function readExpiresAt(value: unknown): string | null {
  if (typeof value === 'object' && value !== null && 'expiresAt' in value && typeof value.expiresAt === 'string') {
    return value.expiresAt
  }
  return null
}

function useRemaining(expiresAt: string | null, active: boolean): number | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active || !expiresAt) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [active, expiresAt])
  if (!active || !expiresAt)
  return null
  const parsed = Date.parse(expiresAt)
  if (Number.isNaN(parsed))
  return null
  return Math.max(0, Math.ceil((parsed - now) / 1000))
}

function formatRemaining(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function maskEmail(value: string): string {
  const email = value.trim()
  const at = email.indexOf('@')
  if (at <= 0)
  return 'registrado'
  const local = email.slice(0, at)
  const domain = email.slice(at + 1)
  const visible = local.slice(0, Math.min(2, local.length))
  return `${visible}${'*'.repeat(Math.max(3, local.length - visible.length))}@${domain}`
}
