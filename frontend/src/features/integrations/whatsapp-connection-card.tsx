import './whatsapp-connection.css'
import { tx } from '../../shared/i18n/i18n.tsx'

export type WhatsAppCardConnection = {
  id: string
  code: string
  name: string
  phoneNumber: string | null
  usage: string
  status: string
  sessionActive: boolean
}

function visualStatus(status: string): 'connected' | 'disconnected' {
  return status === 'CONNECTED' ? 'connected' : 'disconnected'
}

function sessionValue(item: WhatsAppCardConnection) {
  if (visualStatus(item.status) === 'connected') {
    return item.sessionActive ? tx('Sesión activa') : tx('Sesión autenticada')
  }
  return tx('Sesión cerrada')
}

export function WhatsAppConnectionCard({
  item,
  canManage,
  busy,
  onView,
  onEdit,
  onDisconnect,
  onReconnect,
  onDelete,
}: {
  item: WhatsAppCardConnection
  canManage: boolean
  busy: boolean
  onView: () => void
  onEdit: () => void
  onDisconnect: () => void
  onReconnect: () => void
  onDelete: () => void
}) {
  const connected = visualStatus(item.status) === 'connected'
  return (
    <article className="whatsapp-connection">
      <div className="whatsapp-connection__top">
        <div className="whatsapp-connection__logo">
          <img src="/brand/whatsapp-logo.webp" alt="" />
        </div>
        <div className="whatsapp-connection__identity">
          <b title={item.name}>{item.name}</b>
          <small>{item.phoneNumber ?? tx('Sin número')}</small>
        </div>
        <span className={`whatsapp-connection__status ${connected ? 'is-connected' : 'is-disconnected'}`}>
          {connected ? tx('Conectado') : tx('Desconectado')}
        </span>
      </div>
      <div className="whatsapp-connection__details">
        <div className="whatsapp-connection__info">
          <span>{tx('Identificador')}</span>
          <b>{item.code}</b>
        </div>
        <div className="whatsapp-connection__info">
          <span>{tx('Uso asignado')}</span>
          <b>{item.usage}</b>
        </div>
        <div className="whatsapp-connection__info">
          <span>{connected ? tx('Última conexión') : tx('Estado')}</span>
          <b>{sessionValue(item)}</b>
        </div>
      </div>
      <div className="whatsapp-connection__foot">
        <div className="whatsapp-connection__actions">
          <button type="button" className="whatsapp-connection__action is-view" title={tx('Ver configuración')} onClick={onView}>
            <GearIcon />
            {tx('Ver configuración')}
          </button>
          {canManage ? (
            <button type="button" className="whatsapp-connection__action" title={tx('Editar datos')} aria-label={tx('Editar datos de {v0}', { v0: item.name })} onClick={onEdit}>
              <PencilIcon />
            </button>
          ) : null}
          {canManage && connected ? (
            <button type="button" className="whatsapp-connection__action is-view" title={tx('Desconectar')} disabled={busy} onClick={onDisconnect}>
              <PowerIcon />
              {busy ? tx('Desconectando…') : tx('Desconectar')}
            </button>
          ) : null}
          {canManage && !connected ? (
            <button type="button" className="whatsapp-connection__action is-view" title={tx('Reconectar')} disabled={busy} onClick={onReconnect}>
              <RefreshIcon />
              {busy ? tx('Reconectando…') : tx('Reconectar')}
            </button>
          ) : null}
        </div>
        {canManage ? (
          <button type="button" className="whatsapp-connection__action is-danger" title={tx('Eliminar conexión')} aria-label={tx('Eliminar conexión {v0}', { v0: item.name })} disabled={busy} onClick={onDelete}>
            <TrashIcon />
          </button>
        ) : (
          <span className="whatsapp-connection__code">{item.code}</span>
        )}
      </div>
    </article>
  )
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9c.3.6.9 1 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </svg>
  )
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  )
}

function PowerIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2v10" />
      <path d="M6.2 6.2a8 8 0 1 0 11.6 0" />
    </svg>
  )
}

function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a9 9 0 1 1-2.6-6.4" />
      <path d="M21 3v6h-6" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
    </svg>
  )
}
