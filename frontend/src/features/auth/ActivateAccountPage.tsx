import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { tx } from '../../shared/i18n/i18n.tsx'

export function ActivateAccountPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (password !== confirmation) {
      setError(tx('Las contraseñas no coinciden.'))
      return
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d).{12,128}$/.test(password)) {
      setError(tx('La contraseña debe tener entre 12 y 128 caracteres e incluir al menos una letra y un número.'))
      return
    }
    setPending(true)
    setError(null)
    try {
      await apiClient.postJson('/api/v1/auth/invitations/accept', { token, password })
      setDone(true)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo activar la cuenta.'))
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <section className="w-full max-w-md rounded-2xl border border-[#DCE2E8] bg-white p-6">
        <p className="text-sm font-semibold text-tech">{tx('Corporación ISONET')}</p>
        <h1 className="mt-2 text-2xl font-bold text-navy">{tx('Activar cuenta')}</h1>
        {done ? (
          <p className="mt-4 text-sm leading-6 text-muted">
            {tx('La cuenta quedó activa. Ahora puede iniciar sesión. El ingreso sigue solicitando el código enviado a su correo.')}
          </p>
        ) : (
          <form className="mt-4 flex flex-col gap-3" onSubmit={(event) => void
  submit(event)}>
            <p className="text-sm leading-6 text-muted">{tx('Defina la contraseña de su cuenta. El enlace no inicia sesión por sí solo.')}</p>
            <input className="h-11 rounded-lg border border-[#DCE2E8] px-3 text-sm" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder={tx('Contraseña')} />
            <input className="h-11 rounded-lg border border-[#DCE2E8] px-3 text-sm" type="password" autoComplete="new-password" minLength={12} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder={tx('Confirmar contraseña')} />
            {error ? <p role="alert" className="text-sm text-red-800">{error}</p> : null}
            <button type="submit" className="h-11 rounded-lg bg-tech text-sm font-semibold text-white disabled:opacity-60" disabled={pending || token.length < 20}>
              {pending ? tx('Activando…') : tx('Aceptar invitación y activar cuenta')}
            </button>
          </form>
        )}
        <Link className="mt-4 inline-block text-sm font-semibold text-tech" to="/login">{tx('Ir al inicio de sesión')}</Link>
      </section>
    </main>
  )
}
