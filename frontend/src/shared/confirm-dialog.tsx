import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { tx } from './i18n/i18n.tsx'
import './confirm-dialog.css'

export function ConfirmDialog({
  title,
  body,
  record,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'default',
  busy = false,
  onCancel,
  onConfirm,
}: {
  title: string
  body: string
  record?: string | null
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'default' | 'danger'
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const titleId = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    cancelRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  return createPortal(
    <div
      className="hisp-confirm-overlay"
      onClick={() => {
        if (!busy) onCancel()
      }}
    >
      <section
        className={`hisp-confirm-dialog${tone === 'danger' ? ' danger' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId}>{tx(title)}</h2>
        <p>{tx(body)}</p>
        {record ? <div className="hisp-confirm-record">{record}</div> : null}
        <div className="hisp-confirm-actions">
          <button ref={cancelRef} type="button" className="hisp-confirm-cancel" disabled={busy} onClick={onCancel}>
            {tx(cancelLabel)}
          </button>
          <button type="button" className="hisp-confirm-ok" disabled={busy} onClick={onConfirm}>
            {busy ? tx('Procesando…') : tx(confirmLabel)}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  )
}

export function useConfirmDialog() {
  const [request, setRequest] = useState<{
    title: string
    body: string
    record?: string | null
    confirmLabel?: string
    cancelLabel?: string
    tone?: 'default' | 'danger'
    resolve: (value: boolean) => void
  } | null>(null)

  function ask(options: {
    title: string
    body: string
    record?: string | null
    confirmLabel?: string
    cancelLabel?: string
    tone?: 'default' | 'danger'
  }): Promise<boolean> {
    return new Promise((resolve) => {
      setRequest({ ...options, resolve })
    })
  }

  function close(value: boolean) {
    request?.resolve(value)
    setRequest(null)
  }

  const dialog: ReactNode = request ? (
    <ConfirmDialog
      title={request.title}
      body={request.body}
      record={request.record}
      confirmLabel={request.confirmLabel}
      cancelLabel={request.cancelLabel}
      tone={request.tone}
      onCancel={() => close(false)}
      onConfirm={() => close(true)}
    />
  ) : null

  return { ask, dialog }
}

export function PromptDialog({
  title,
  body,
  label,
  required = false,
  confirmLabel = 'Continuar',
  cancelLabel = 'Cancelar',
  onCancel,
  onConfirm,
}: {
  title: string
  body: string
  label: string
  required?: boolean
  confirmLabel?: string
  cancelLabel?: string
  onCancel: () => void
  onConfirm: (value: string) => void
}) {
  const titleId = useId()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return createPortal(
    <div className="hisp-confirm-overlay" onClick={onCancel}>
      <section
        className="hisp-confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId}>{title}</h2>
        <p>{body}</p>
        <label className="hisp-confirm-prompt">
          {label}
          <textarea
            ref={inputRef}
            value={value}
            rows={3}
            onChange={(event) => {
              setValue(event.target.value)
              setError(null)
            }}
          />
        </label>
        {error ? <p className="hisp-confirm-error">{error}</p> : null}
        <div className="hisp-confirm-actions">
          <button type="button" className="hisp-confirm-cancel" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className="hisp-confirm-ok"
            onClick={() => {
              if (required && !value.trim()) {
                setError(tx('Este dato es obligatorio.'))
                return
              }
              onConfirm(value.trim())
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  )
}

export function usePromptDialog() {
  const [request, setRequest] = useState<{
    title: string
    body: string
    label: string
    required?: boolean
    confirmLabel?: string
    resolve: (value: string | null) => void
  } | null>(null)

  function ask(options: {
    title: string
    body: string
    label: string
    required?: boolean
    confirmLabel?: string
  }): Promise<string | null> {
    return new Promise((resolve) => {
      setRequest({ ...options, resolve })
    })
  }

  function close(value: string | null) {
    request?.resolve(value)
    setRequest(null)
  }

  const dialog: ReactNode = request ? (
    <PromptDialog
      title={request.title}
      body={request.body}
      label={request.label}
      required={request.required}
      confirmLabel={request.confirmLabel}
      onCancel={() => close(null)}
      onConfirm={(value) => close(value)}
    />
  ) : null

  return { ask, dialog }
}
