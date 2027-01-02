import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '../../services/api/api-error.ts'
import { BellGlyph, NotificationIcon } from './notification-icons.tsx'
import type { NotificationFilter, NotificationItem } from './notification.types.ts'
import {
  fetchNotifications,
  fetchRecent,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from './notifications.service.ts'
import { useSession } from '../session/session.tsx'
import { playNotificationSound, shouldPlayForNotification } from './notification-sound.ts'
import './notifications.css'
import { tx } from '../../shared/i18n/i18n.tsx'

const MODULE_LABEL: Record<string, string> = {
  billing: 'Facturación',
  customers: 'Clientes',
  operations: 'Operaciones',
  suppliers: 'Proveedores',
  contracts: 'Contratos',
  warehouse: 'Almacén',
  network: 'Soporte técnico',
  security: 'Seguridad',
  activity: 'Centro de actividad',
}

const TAG: Record<string, string> = {
  payment: 'PAGO',
  billing: 'FACTURA',
  customer: 'NUEVO',
  work_order: 'ORDEN',
  support: 'INCIDENCIA',
  supplier: 'PROVEEDOR',
  contract: 'CONTRATO',
  warehouse: 'ALMACÉN',
  security: 'SEGURIDAD',
  system: 'SISTEMA',
}

export function NotificationBell() {
  const navigate = useNavigate()
  const { load } = useSession()
  const userId = load.phase === 'ready' ? load.session.user.id : ''
  const knownIds = useRef<Set<string>>(new Set())
  const primed = useRef(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLElement>(null)
  const bellButtonRef = useRef<HTMLButtonElement>(null)
  const [unread, setUnread] = useState(0)
  const [recent, setRecent] = useState<NotificationItem[]>([])
  const [open, setOpen] = useState(false)
  const [hover, setHover] = useState(false)
  const [filter, setFilter] = useState<NotificationFilter>('all')
  const [items, setItems] = useState<NotificationItem[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [recentDays, setRecentDays] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [markingAll, setMarkingAll] = useState(false)
  const [coarse, setCoarse] = useState(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches)

  const refreshCount = useCallback(async () => {
    try {
      setUnread(await fetchUnreadCount())
    } catch {
      /* session handling stays with the existing auth flow */
    }
  }, [])

  const refreshRecent = useCallback(async () => {
    try {
      const items = await fetchRecent()
      setRecent(items)
      if (userId) {
        const unreadItems = items.filter((item) => !item.isRead)
        if (!primed.current) {
          unreadItems.forEach((item) => knownIds.current.add(item.id))
          primed.current = true
        } else {
          for (const item of unreadItems) {
            if (knownIds.current.has(item.id)) continue
            knownIds.current.add(item.id)
            if (shouldPlayForNotification(userId, item.id)) {
              void
  playNotificationSound().catch(() => undefined)
              break
            }
          }
        }
      }
    } catch {
      setRecent([])
    }
  }, [userId])

  useEffect(() => {
    const media = window.matchMedia('(pointer: coarse)')
    const sync = () => setCoarse(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    void
  refreshCount()
    void
  refreshRecent()
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void
  refreshCount()
      void
  refreshRecent()
      if (open) void
  mergeLatest()
    }, 20000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void
  refreshCount()
        if (open) void
  mergeLatest()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [filter, hover, open, refreshCount, refreshRecent])

  useEffect(() => {
    if (open) closeRef.current?.focus()
  }, [open])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && open) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    if (!open) return
    function onPointer(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Node)) return
      if (drawerRef.current?.contains(target)) return
      if (bellButtonRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [open])

  async function loadPage(nextPage: number, nextFilter: NotificationFilter, append: boolean) {
    if (append) setLoadingMore(true)
    else setLoading(true)
    setError(null)
    try {
      const body = await fetchNotifications(nextPage, nextFilter)
      setItems((current) => {
        const merged = append ? [...current, ...body.items] : body.items
        const seen = new Set<string>()
        return merged.filter((item) => {
          if (seen.has(item.id))
  return false
          seen.add(item.id)
          return true
        })
      })
      setPage(body.page)
      setTotal(body.total)
      setUnread(body.unreadCount)
      setRecentDays(body.recentDays)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudieron cargar las notificaciones.'))
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  async function mergeLatest() {
    try {
      const body = await fetchNotifications(1, filter)
      setItems((current) => {
        const incoming = new Set(body.items.map((item) => item.id))
        const rest = current.filter((item) => !incoming.has(item.id))
        return [...body.items, ...rest]
      })
      setTotal(body.total)
      setUnread(body.unreadCount)
      setRecentDays(body.recentDays)
    } catch {
      /* keep the current list if a background refresh fails */
    }
  }

  function openDrawer() {
    setOpen(true)
    setHover(false)
    void
  loadPage(1, filter, false)
    void
  refreshRecent()
  }

  async function markOne(item: NotificationItem) {
    if (item.isRead) return
    const previous = items
    setItems((current) => current.map((row) => (row.id === item.id ? { ...row, isRead: true } : row)))
    setUnread((value) => Math.max(0, value - 1))
    try {
      await markNotificationRead(item.id)
      void
  refreshRecent()
    } catch (caught) {
      setItems(previous)
      setUnread((value) => value + 1)
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo marcar la notificación.'))
    }
  }

  async function markAll() {
    if (markingAll) return
    setMarkingAll(true)
    setError(null)
    try {
      await markAllNotificationsRead()
      setUnread(0)
      if (filter === 'unread') setItems([])
      else setItems((current) => current.map((item) => ({ ...item, isRead: true })))
      void
  refreshRecent()
      if (filter === 'read') void
  loadPage(1, filter, false)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudieron marcar las notificaciones.'))
    } finally {
      setMarkingAll(false)
    }
  }

  function changeFilter(next: NotificationFilter) {
    setFilter(next)
    void
  loadPage(1, next, false)
  }

  const groups = useMemo(() => groupItems(items), [items])
  const badge = unread > 99 ? '99+' : String(unread)
  return (
    <div
      className={`notification-bell${hover && !coarse ? ' is-hover' : ''}`}
      onMouseEnter={() => {
        if (coarse) return
        setHover(true)
        void
  refreshRecent()
      }}
      onMouseLeave={() => setHover(false)}
    >
      <button
        ref={bellButtonRef}
        type="button"
        className="notification-bell-button"
        aria-label={unread ? tx('Notificaciones, {v0} sin leer', { v0: unread }) : tx('Notificaciones')}
        aria-expanded={open}
        onClick={openDrawer}
      >
        <span className="notification-bell-icon">
          <BellGlyph />
          {unread > 0 ? <span className="notification-badge">{badge}</span> : null}
        </span>
      </button>
      {!coarse ? (
        <div className="notification-popover" role="dialog" aria-label={tx('Actividad reciente')}>
          <div className="notification-pop-head">
            <strong>{tx('Actividad reciente')}</strong>
            <span>{tx('Últimas 5')}</span>
          </div>
          <div className="notification-mini-list">
            {recent.length === 0 ? <p className="notification-empty">{tx('No hay notificaciones recientes.')}</p> : null}
            {recent.map((item) => (
              <div key={item.id} className="notification-mini">
                <NotificationIcon category={item.category} compact />
                <div className="notification-mini-copy">
                  <div className="notification-mini-title">{item.title}</div>
                  <div className="notification-mini-desc">{item.message}</div>
                  <div className="notification-mini-time">{relativeTime(item.createdAt)}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="notification-pop-foot">
            <button type="button" onClick={openDrawer}>{tx('Abrir centro de notificaciones →')}</button>
          </div>
        </div>
      ) : null}
      <aside ref={drawerRef} className={`notification-drawer${open ? ' is-open' : ''}`} aria-hidden={!open} aria-label={tx('Centro de notificaciones')}>
        <div className="notification-hero">
          <div className="notification-hero-top">
            <div>
              <h2>{tx('Centro de actividad')}</h2>
              <p>{tx('Notificaciones y eventos de tu organización')}</p>
            </div>
            <button ref={closeRef} type="button" className="notification-close" aria-label={tx('Cerrar centro de notificaciones')} onClick={() => setOpen(false)}>×</button>
          </div>
          <div className="notification-hero-stats">
            <div className="notification-stat"><strong>{total}</strong><span>{tx('Total de avisos')}</span></div>
            <div className="notification-stat"><strong>{unread}</strong><span>{tx('Pendientes de leer')}</span></div>
            <div className="notification-stat"><strong>{String(recentDays).padStart(2, '0')}</strong><span>{tx('Días recientes')}</span></div>
          </div>
        </div>
        <div className="notification-toolbar">
          <button type="button" className={`notification-filter${filter === 'all' ? ' is-active' : ''}`} onClick={() => changeFilter('all')}>{tx('Todas')}</button>
          <button type="button" className={`notification-filter${filter === 'unread' ? ' is-active' : ''}`} onClick={() => changeFilter('unread')}>{tx('Sin leer')}</button>
          <button type="button" className={`notification-filter${filter === 'read' ? ' is-active' : ''}`} onClick={() => changeFilter('read')}>{tx('Leídas')}</button>
          <span className="notification-toolbar-spacer" />
          <button type="button" className="notification-mark" disabled={markingAll} onClick={() => void
  markAll()}>
            {markingAll ? tx('Marcando…') : tx('Marcar todas como leídas')}
          </button>
        </div>
        <div
          className="notification-content"
          onScroll={(event) => {
            const node = event.currentTarget
            if (node.scrollTop + node.clientHeight >= node.scrollHeight - 48 && items.length < total && !loadingMore && !loading) {
              void
  loadPage(page + 1, filter, true)
            }
          }}
        >
          {loading ? (
            <>
              <div className="notification-skeleton" />
              <div className="notification-skeleton" />
              <div className="notification-skeleton" />
            </>
          ) : null}
          {error ? (
            <div className="notification-error">
              <p>{error}</p>
              <button type="button" className="notification-mark" onClick={() => void
  loadPage(1, filter, false)}>{tx('Reintentar')}</button>
            </div>
          ) : null}
          {!loading && !error && items.length === 0 ? (
            <p className="notification-empty">{filter === 'all' ? tx('No hay notificaciones.') : tx('No hay notificaciones en esta categoría.')}</p>
          ) : null}
          {!loading && !error
            ? groups.map((group) => (
                <section key={group.label}>
                  <div className="notification-group">
                    {group.label}
                    <span className="count">{group.items.length} avisos</span>
                  </div>
                  {group.items.map((item) => (
                    <article
                      key={item.id}
                      className={`notification-card${item.isRead ? '' : ' is-unread'}`}
                      onClick={() => void
  markOne(item)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          void
  markOne(item)
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      aria-label={`${item.title}. ${item.isRead ? tx('Leída') : tx('Sin leer')}`}
                    >
                      <NotificationIcon category={item.category} />
                      <div className="notification-card-main">
                        <div className="notification-card-heading">
                          <div className="notification-card-title">{item.title}</div>
                          <span className={`notification-tag${item.priority === 'high' || item.priority === 'urgent' ? ' is-urgent' : ''}`}>{TAG[item.category] ?? 'AVISO'}</span>
                        </div>
                        <div className="notification-card-desc">{item.message}</div>
                        <div className="notification-meta">
                          <span>{relativeTime(item.createdAt)}</span>
                          <span>·</span>
                          <span className="module">{MODULE_LABEL[item.sourceModule] ?? item.sourceModule}</span>
                          {item.relatedPath ? (
                            <button
                              type="button"
                              className="notification-related"
                              onClick={(event) => {
                                event.stopPropagation()
                                void
  markOne(item)
                                navigate(item.relatedPath!)
                                setOpen(false)
                              }}
                            >
                              {tx('Abrir registro')}
                            </button>
                          ) : null}
                        </div>
                      </div>
                      {item.isRead ? <span /> : <span className="notification-unread-dot" />}
                    </article>
                  ))}
                </section>
              ))
            : null}
          {loadingMore ? <p className="notification-more">{tx('Cargando más avisos…')}</p> : null}
        </div>
        <div className="notification-drawer-foot">{tx('H-CRM ISP · Centro de notificaciones')}</div>
      </aside>
    </div>
  )
}

function groupItems(items: NotificationItem[]) {
  const groups: Array<{ label: string; items: NotificationItem[] }> = []
  for (const item of items) {
    const label = groupLabel(item.createdAt)
    const last = groups[groups.length - 1]
    if (!last || last.label !== label) groups.push({ label, items: [item] })
    else last.items.push(item)
  }
  return groups
}

function groupLabel(value: string) {
  const date = new Date(value)
  const today = new Date()
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const startItem = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const diff = Math.round((startToday - startItem) / 86_400_000)
  if (diff === 0)
  return 'HOY'
  if (diff === 1)
  return 'AYER'
  return date.toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase()
}

function relativeTime(value: string) {
  const date = new Date(value)
  const delta = Date.now() - date.getTime()
  if (delta < 60_000)
  return tx('Hace un momento')
  if (delta < 3_600_000)
  return tx('Hace {v0} minutos', { v0: Math.floor(delta / 60_000) })
  if (delta < 86_400_000)
  return tx('Hace {v0} horas', { v0: Math.floor(delta / 3_600_000) })
  return date.toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}
