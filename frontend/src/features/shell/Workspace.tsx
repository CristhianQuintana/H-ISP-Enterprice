import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { useSession, type SessionState } from '../session/session.tsx'
import { NavIcon } from './nav-icons.tsx'
import { visibleNavigation } from './navigation.ts'

export function Workspace({ title, children }: { title: string; children: ReactNode }) {
  const { load, refresh, signOut } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const session = load.phase === 'ready' ? load.session : null
  const [menuOpen, setMenuOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)
  const [knownPath, setKnownPath] = useState(location.pathname)
  const accountRef = useRef<HTMLDivElement>(null)
  const notesRef = useRef<HTMLDivElement>(null)
  if (knownPath !== location.pathname) {
    setKnownPath(location.pathname)
    setMenuOpen(false)
    setAccountOpen(false)
    setNotesOpen(false)
  }

  useEffect(() => {
    if (!session) {
      return
    }
    let timer = window.setTimeout(() => {
      void signOut().finally(() => navigate('/login', { replace: true }))
    }, session.idleTimeoutMs)
    const reset = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        void signOut().finally(() => navigate('/login', { replace: true }))
      }, session.idleTimeoutMs)
    }
    let lastSync = 0
    const onActivity = () => {
      reset()
      const now = Date.now()
      if (now - lastSync > 20_000) {
        lastSync = now
        void refresh()
      }
    }
    window.addEventListener('pointerdown', onActivity)
    window.addEventListener('keydown', onActivity)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerdown', onActivity)
      window.removeEventListener('keydown', onActivity)
    }
  }, [navigate, refresh, session, signOut])

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (accountRef.current && !accountRef.current.contains(target)) setAccountOpen(false)
      if (notesRef.current && !notesRef.current.contains(target)) setNotesOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setAccountOpen(false)
      setNotesOpen(false)
      if (!signingOut) setConfirmOpen(false)
    }
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [signingOut])

  if (!session) {
    return null
  }

  const items = visibleNavigation(session.permissions)
  const groups = [...new Set(items.map((item) => item.group))]

  async function confirmSignOut() {
    setSigningOut(true)
    setSignOutError(null)
    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch {
      setSignOutError('No se pudo cerrar la sesión.')
      setSigningOut(false)
    }
  }

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-canvas text-ink">
      {menuOpen ? (
        <button type="button" className="fixed inset-0 z-30 bg-navy/40 md:hidden" aria-label="Cerrar menú" onClick={() => setMenuOpen(false)} />
      ) : null}
      <aside className={`${menuOpen ? 'flex' : 'hidden'} brand-waves-sidebar fixed inset-y-0 left-0 z-40 w-72 flex-col text-white md:static md:flex md:shrink-0`}>
        <div className="shrink-0 border-b border-white/15 px-4 py-4">
          <div className="flex items-center justify-between">
            <p className="text-lg font-semibold">H-ISP</p>
            <span className="h-2 w-2 rounded-full bg-accent" />
          </div>
          <p className="mt-1 text-xs text-tech-soft">COTAS PERÚ S.A.C.</p>
        </div>
        <nav aria-label="Principal" className="scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <div key={group} className="flex flex-col gap-1 border-t border-white/10 pt-3 first:border-t-0 first:pt-0">
                <p className="px-2 text-[11px] font-semibold tracking-wide text-tech-soft uppercase">{group}</p>
                {items
                  .filter((item) => item.group === group)
                  .map((item) =>
                    item.children ? (
                      <details key={item.label} open={item.children.some((child) => child.to === location.pathname)}>
                        <summary className="flex cursor-pointer list-none items-start gap-2 rounded-lg px-3 py-2 text-sm leading-5 text-tech-soft hover:bg-white/10 hover:text-white">
                          <NavIcon name={item.icon} />
                          <span>{item.label}</span>
                        </summary>
                        <div className="mt-1 flex flex-col gap-1 pl-7">
                          {item.children.map((child) => (
                            <NavLink
                              key={child.to}
                              to={child.to}
                              onClick={() => setMenuOpen(false)}
                              className={({ isActive }) =>
                                `rounded-lg px-3 py-2 text-sm leading-5 ${isActive ? 'bg-white/20 text-white' : 'text-tech-soft hover:bg-white/10 hover:text-white'}`
                              }
                            >
                              {child.label}
                            </NavLink>
                          ))}
                        </div>
                      </details>
                    ) : (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMenuOpen(false)}
                        className={({ isActive }) =>
                          `flex items-start gap-2 rounded-lg px-3 py-2 text-sm leading-5 ${isActive ? 'bg-white/20 text-white' : 'text-tech-soft hover:bg-white/10 hover:text-white'}`
                        }
                      >
                        <NavIcon name={item.icon} />
                        <span>{item.label}</span>
                      </NavLink>
                    ),
                  )}
              </div>
            ))}
          </div>
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-white px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" className="rounded-md px-2 py-1 text-sm font-semibold text-navy md:hidden" onClick={() => setMenuOpen((open) => !open)}>
              Menú
            </button>
            <div className="min-w-0">
              <p className="text-xs text-muted">H-ISP</p>
              <h1 className="truncate text-base font-semibold text-navy">{title}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative" ref={notesRef}>
              <button
                type="button"
                className="flex h-10 w-10 items-center justify-center rounded-full text-navy hover:bg-canvas"
                aria-label="Notificaciones"
                aria-expanded={notesOpen}
                onClick={() => {
                  setNotesOpen((open) => !open)
                  setAccountOpen(false)
                }}
              >
                <BellIcon />
              </button>
              {notesOpen ? (
                <div className="absolute right-0 z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[#DCE2E8] bg-white p-4 shadow-md">
                  <p className="text-sm font-semibold text-navy">Notificaciones</p>
                  <p className="mt-3 text-sm leading-6 text-muted">No tiene notificaciones personales pendientes.</p>
                </div>
              ) : null}
            </div>
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                className="flex items-center gap-3 rounded-full py-1 pr-2 pl-1 hover:bg-canvas"
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                onClick={() => {
                  setAccountOpen((open) => !open)
                  setNotesOpen(false)
                }}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-tech text-sm font-semibold text-white" aria-hidden="true">
                  {initials(session)}
                </span>
                <span className="hidden text-right sm:block">
                  <span className="block text-sm font-semibold text-navy">{session.user.firstName} {session.user.lastName}</span>
                  <span className="block text-xs text-muted">{session.user.email}</span>
                </span>
              </button>
              {accountOpen ? (
                <div role="menu" className="absolute right-0 z-20 mt-2 w-52 rounded-xl border border-[#DCE2E8] bg-white py-1 shadow-md">
                  <Link role="menuitem" className="block px-4 py-2 text-sm text-navy hover:bg-canvas" to="/perfil" onClick={() => setAccountOpen(false)}>
                    Perfil
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-4 py-2 text-left text-sm text-navy hover:bg-canvas"
                    onClick={() => {
                      setAccountOpen(false)
                      setSignOutError(null)
                      setConfirmOpen(true)
                    }}
                  >
                    Cerrar sesión
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-4 md:p-6">
          {children}
          <p className="sr-only">{location.pathname}</p>
        </main>
      </div>
      {confirmOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4 backdrop-blur-sm"
          onClick={() => {
            if (!signingOut) setConfirmOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sign-out-title"
            className="session-modal w-full max-w-md rounded-2xl border border-[#DCE2E8] bg-white p-6 shadow-lg"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="sign-out-title" className="text-xl font-bold text-navy">¿Cerrar sesión?</h2>
            <p className="mt-2 text-sm leading-6 text-muted">¿Estás seguro de que deseas cerrar tu sesión?</p>
            {signOutError ? <p role="alert" className="mt-3 text-sm text-red-800">{signOutError}</p> : null}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" className="h-10 rounded-lg border border-[#DCE2E8] px-4 text-sm font-semibold text-navy" disabled={signingOut} onClick={() => setConfirmOpen(false)}>
                Cancelar
              </button>
              <button type="button" className="h-10 rounded-lg bg-tech px-4 text-sm font-semibold text-white disabled:opacity-60" disabled={signingOut} onClick={() => void confirmSignOut()}>
                {signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function initials(session: SessionState): string {
  const first = session.user.firstName.trim().charAt(0)
  const last = session.user.lastName.trim().charAt(0)
  return `${first}${last}`.toUpperCase()
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5">
      <path fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" d="M6 16h12l-1.2-2.1V10a4.8 4.8 0 0 0-9.6 0v3.9zM10 16a2 2 0 0 0 4 0" />
    </svg>
  )
}
