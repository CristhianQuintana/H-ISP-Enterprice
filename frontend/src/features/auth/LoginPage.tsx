import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import './login.css'

type Stage = 'credentials' | 'closing' | 'opening' | 'verification' | 'returning' | 'restoring'

const CLOSE_MS = 400
const OPEN_MS = 500
const INSTITUTIONAL_WORDS = ['Conectados.', 'Coordinados.', 'Integrados.', 'Alineados.'] as const

export function LoginPage() {
  const { load, refresh } = useSession()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [challengeId, setChallengeId] = useState<string | null>(null)
  const [expiresAt, setExpiresAt] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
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
    try {
      const body = await apiClient.postJson('/api/v1/auth/login', { email, password })
      const challenge = readChallenge(body)
      if (!challenge) {
        setError('No se pudo iniciar la verificación.')
        return
      }
      setChallengeId(challenge.challengeId)
      setExpiresAt(challenge.expiresAt)
      moveTo('verification')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo iniciar sesión.')
    } finally {
      setPending(false)
    }
  }

  async function submitCode(event: FormEvent) {
    event.preventDefault()
    if (!challengeId || pending || stage !== 'verification') return
    setError(null)
    setPending(true)
    try {
      await apiClient.postJson('/api/v1/auth/verification', { challengeId, code })
      await refresh()
      navigate('/inicio', { replace: true })
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo verificar el código.')
    } finally {
      setPending(false)
    }
  }

  async function resend() {
    if (!challengeId || pending || stage !== 'verification') return
    setError(null)
    setPending(true)
    try {
      const body = await apiClient.postJson('/api/v1/auth/verification/resend', { challengeId })
      const nextExpiry = readExpiresAt(body)
      if (nextExpiry) setExpiresAt(nextExpiry)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo reenviar el código.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="login-screen">
      <section className="login-panel login-panel-visual brand-waves text-white" aria-label="Identidad corporativa">
        <div className="login-visual-copy flex h-full flex-col justify-between px-10 py-12 lg:px-16">
          <div />
          <h1 className="login-headline">
            Una nueva forma de trabajar,
            <RotatingWord />
          </h1>
          <p className="text-base text-white/85">La sesión se cierra por inactividad según la configuración de la plataforma.</p>
        </div>
      </section>
      <section className="login-panel login-panel-form">
        <div className="auth-stage" aria-busy={pending || transitioning}>
          <div className="auth-card">
          {showLogin ? (
            <div className={curtainClass(stage, 'login')}>
              <div className="auth-curtain-body">
                <p className="text-sm font-semibold text-tech">Acceso corporativo</p>
                <h2 className="mt-2 text-4xl font-bold text-navy">Iniciar sesión</h2>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Ingrese sus credenciales. Después se solicitará el código enviado por correo.
                </p>
                {error && stage === 'credentials' ? <Alert message={error} /> : null}
                <form className="mt-8 flex flex-col gap-5" onSubmit={(event) => void submitCredentials(event)}>
                  <div className="login-field flex flex-col gap-1">
                    <label className="text-base font-semibold" htmlFor="email">Correo corporativo</label>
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
                    <label className="text-base font-semibold" htmlFor="password">Contraseña</label>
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
                        {showPassword ? 'Ocultar' : 'Mostrar'}
                      </button>
                    </div>
                  </div>
                  <button type="submit" disabled={pending || transitioning} className="mt-1 h-14 rounded-lg bg-tech text-base font-semibold text-white disabled:opacity-60">
                    {pending ? 'Validando acceso…' : 'Iniciar sesión'}
                  </button>
                  <p className="text-sm text-muted">La recuperación de contraseña se habilitará cuando su flujo quede aprobado.</p>
                </form>
              </div>
            </div>
          ) : null}
          {showCode ? (
            <div className={curtainClass(stage, 'code')}>
              <div className="auth-curtain-body">
                <p className="text-sm font-semibold text-tech">Acceso corporativo</p>
                <h2 className="mt-2 text-4xl font-bold text-navy">Verificación de seguridad</h2>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Se envió un código de un solo uso a {email || 'su correo registrado'}.
                </p>
                {remaining !== null ? (
                  <p className="mt-3 text-sm text-muted" aria-live="polite">
                    {remaining > 0
                      ? `El código vence en ${formatRemaining(remaining)}.`
                      : 'El código venció. Puede solicitar uno nuevo.'}
                  </p>
                ) : null}
                {error && stage === 'verification' ? <Alert message={error} /> : null}
                <form className="mt-8 flex flex-col gap-5" onSubmit={(event) => void submitCode(event)}>
                  <div className="login-field flex flex-col gap-1">
                    <label className="text-base font-semibold" htmlFor="verification-code">Código de verificación</label>
                    <input
                      id="verification-code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      className="h-14 rounded-lg border border-[#DCE2E8] px-4 text-base tracking-[0.3em]"
                      disabled={transitioning}
                      required
                    />
                  </div>
                  <button type="submit" disabled={pending || transitioning} className="mt-1 h-14 rounded-lg bg-tech text-base font-semibold text-white disabled:opacity-60">
                    {pending ? 'Verificando código…' : 'Verificar código'}
                  </button>
                  <button type="button" disabled={pending || transitioning} className="text-sm font-semibold text-tech disabled:opacity-60" onClick={() => void resend()}>
                    Reenviar código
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
                    Volver al inicio de sesión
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
      }, 280)
    }, 3000)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(swapTimer)
    }
  }, [])

  return (
    <span className="login-word-slot">
      <span className={visible ? 'login-word is-in' : 'login-word is-out'}>{INSTITUTIONAL_WORDS[index]}</span>
    </span>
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
  if (closing) return 'auth-curtain is-closing'
  if (opening) return 'auth-curtain is-opening'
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
  if (!active || !expiresAt) return null
  const parsed = Date.parse(expiresAt)
  if (Number.isNaN(parsed)) return null
  return Math.max(0, Math.ceil((parsed - now) / 1000))
}

function formatRemaining(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}
