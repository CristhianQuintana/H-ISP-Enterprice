import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { accountName, activeRoleName } from '../session/account-label.ts'
import { useSession, type SessionState } from '../session/session.tsx'
import { NotificationBell } from '../notifications/NotificationBell.tsx'
import { NavIcon } from './nav-icons.tsx'
import { visibleNavigation } from './navigation.ts'
import { tx, useI18n } from '../../shared/i18n/i18n.tsx'

export function Workspace({ title, children }: { title: string; children: ReactNode }) {
  const { load, refresh, signOut } = useSession()
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const session = load.phase === 'ready' ? load.session : null
  const [menuOpen, setMenuOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)
  const [knownPath, setKnownPath] = useState(location.pathname)
  const accountRef = useRef<HTMLDivElement>(null)
  const navRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const node = navRef.current
    if (!node) return
    const stored = sessionStorage.getItem('hisp-nav-scroll')
    if (stored) node.scrollTop = Number(stored)
    const onScroll = () => sessionStorage.setItem('hisp-nav-scroll', String(node.scrollTop))
    node.addEventListener('scroll', onScroll, { passive: true })
    return () => node.removeEventListener('scroll', onScroll)
  }, [])
  if (knownPath !== location.pathname) {
    setKnownPath(location.pathname)
    setMenuOpen(false)
    setAccountOpen(false)
  }

  useEffect(() => {
    if (!session) {
      return
    }
    // El backend valida la política institucional; el cliente solo mejora la UX.
    let idleTimer: number | undefined
    const forceExit = () => {
      void
  signOut().finally(() => navigate('/login', { replace: true }))
    }
    const armIdle = () => {
      if (session.sessionPolicy !== 'IDLE_TIMEOUT') return
      if (idleTimer) window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(forceExit, session.idleTimeoutMs)
    }
    armIdle()
    let lastSync = 0
    const syncSession = () => {
      const now = Date.now()
      if (now - lastSync <= 20_000) return
      lastSync = now
      void
  refresh()
    }
    const onActivity = () => {
      armIdle()
      syncSession()
    }
    // En duración absoluta, la actividad no reinicia el contador; solo se sincroniza con el backend.
    const sessionPoll = window.setInterval(() => { void
  refresh() }, 15_000)
    window.addEventListener('pointerdown', onActivity)
    window.addEventListener('keydown', onActivity)
    return () => {
      if (idleTimer) window.clearTimeout(idleTimer)
      window.clearInterval(sessionPoll)
      window.removeEventListener('pointerdown', onActivity)
      window.removeEventListener('keydown', onActivity)
    }
  }, [navigate, refresh, session, signOut])

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (accountRef.current && !accountRef.current.contains(target)) setAccountOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setAccountOpen(false)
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
      setSignOutError(t('nav.signOutError'))
      setSigningOut(false)
    }
  }

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-canvas text-ink">
      {menuOpen ? (
        <button type="button" className="fixed inset-0 z-30 bg-navy/40 md:hidden" aria-label={tx('Cerrar menú')} onClick={() => setMenuOpen(false)} />
      ) : null}
      <aside className={`${menuOpen ? 'flex' : 'hidden'} brand-waves-sidebar fixed inset-y-0 left-0 z-40 w-72 flex-col text-white md:static md:flex md:shrink-0`}>
        <div className="shrink-0 border-b border-white/15 px-4 py-4">
          <img src="/brand/isonet-corporation.png" alt={tx('ISONet Corporation')} className="h-auto w-full max-w-[60px]" />
        </div>
        <nav ref={navRef} aria-label={t('nav.main')} className="scroll-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <div key={group} className="flex flex-col gap-1 border-t border-white/10 pt-3 first:border-t-0 first:pt-0">
                <p className="px-2 text-[11px] font-semibold tracking-wide text-tech-soft uppercase">{group}</p>
                {items
                  .filter((item) => item.group === group)
                  .map((item) =>
                    item.children ? (
                      <details key={item.label} className="group" {...(item.children.some((child) => location.pathname === child.to || location.pathname.startsWith(`${child.to}/`)) ? { open: true } : {})}>
                        <summary className={`flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2 text-sm leading-5 hover:bg-white/10 hover:text-white ${item.children.some((child) => location.pathname === child.to || location.pathname.startsWith(`${child.to}/`)) ? 'text-white' : 'text-tech-soft'}`}>
                          <NavIcon name={item.icon} />
                          <span className="min-w-0 flex-1">{item.label}</span>
                          <span aria-hidden="true" className="text-xs transition group-open:rotate-90">›</span>
                        </summary>
                        <div className="mt-1 flex flex-col gap-1 pl-7">
                          {item.children.map((child) => (
                            <NavLink
                              key={child.to}
                              to={child.to}
                              end
                              onClick={() => setMenuOpen(false)}
                              className={({ isActive }) =>
                                tx('rounded-lg px-3 py-2 text-sm leading-5 {v0}', { v0: isActive ? 'bg-white/20 text-white' : 'text-tech-soft hover:bg-white/10 hover:text-white' })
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
                          tx('flex items-start gap-2 rounded-lg px-3 py-2 text-sm leading-5 {v0}', { v0: isActive ? 'bg-white/20 text-white' : 'text-tech-soft hover:bg-white/10 hover:text-white' })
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
              {t('nav.menu')}
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-navy">{tx(title)}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <NotificationBell />
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                className="flex items-center gap-3 rounded-full py-1 pr-2 pl-1 hover:bg-canvas"
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                onClick={() => {
                  setAccountOpen((open) => !open)
                }}
              >
                <AccountMark session={session} />
                <span className="hidden text-right sm:block">
                  <span className="block max-w-40 truncate text-sm font-semibold text-navy">{accountName(session)}</span>
                  <span className="block max-w-40 truncate text-xs text-muted">{activeRoleName(session)}</span>
                </span>
              </button>
              {accountOpen ? (
                <div role="menu" className="absolute right-0 z-20 mt-2 w-52 rounded-xl border border-[#DCE2E8] bg-white py-1 shadow-md">
                  <Link role="menuitem" className="block px-4 py-2 text-sm text-navy hover:bg-canvas" to="/perfil" onClick={() => setAccountOpen(false)}>
                    {t('nav.profile')}
                  </Link>
                  {session?.permissions.includes('settings.view') ? (
                    <Link role="menuitem" className="block px-4 py-2 text-sm text-navy hover:bg-canvas" to="/configuracion" onClick={() => setAccountOpen(false)}>
                      {t('nav.settings')}
                    </Link>
                  ) : null}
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
                    {t('nav.signOut')}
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
            <h2 id="sign-out-title" className="text-xl font-bold text-navy">{t('nav.signOutConfirm')}</h2>
            <p className="mt-2 text-sm leading-6 text-muted">{t('nav.signOutConfirm')}</p>
            {signOutError ? <p role="alert" className="mt-3 text-sm text-red-800">{signOutError}</p> : null}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" className="h-10 rounded-lg border border-[#DCE2E8] px-4 text-sm font-semibold text-navy" disabled={signingOut} onClick={() => setConfirmOpen(false)}>
                {t('common.cancel')}
              </button>
              <button type="button" className="h-10 rounded-lg bg-tech px-4 text-sm font-semibold text-white disabled:opacity-60" disabled={signingOut} onClick={() => void
  confirmSignOut()}>
                {signingOut ? t('nav.signingOut') : t('nav.signOut')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function AccountMark({ session }: { session: SessionState }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!session.user.photoUpdatedAt) {
      setUrl(null)
      return
    }
    let active = true
    let objectUrl = ''
    void
  apiClient.getBlob('/api/v1/account/photo').then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      if (active) setUrl(objectUrl)
    }).catch(() => {
      if (active) setUrl(null)
    })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [session.user.photoUpdatedAt])
  if (url)
  return <img src={url} alt="" className="h-10 w-10 rounded-full object-cover" />
  return <span className="flex h-10 w-10 items-center justify-center rounded-full bg-tech text-sm font-semibold text-white" aria-hidden="true">{initials(session)}</span>
}

function initials(session: SessionState): string {
  const first = session.user.firstName.trim().charAt(0)
  const last = session.user.lastName.trim().charAt(0)
  return `${first}${last}`.toUpperCase()
}

