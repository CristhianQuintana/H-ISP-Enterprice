import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { ConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './receipt-send-modal.css'
import { tx } from '../../shared/i18n/i18n.tsx'

const DEFAULT_TEMPLATE = `Hola {{nombre_cliente}}, te confirmamos que tu pago del periodo {{periodo}} fue registrado correctamente.

Adjuntamos tu recibo N.º {{numero_recibo}} por {{monto}}.

Gracias por confiar en {{empresa}}.`

const PREVIEW_VALUES: Record<string, string> = {
  '{{nombre_cliente}}': 'JHONNY CRISTHIAN QUINTANA CARHUARICRA',
  '{{codigo_cliente}}': 'CLI-00001',
  '{{dni_cliente}}': '71877361',
  '{{periodo}}': 'Noviembre 2026',
  '{{numero_recibo}}': '898',
  '{{fecha_pago}}': '31/12/2026',
  '{{monto}}': 'S/ 100.00',
  '{{plan}}': 'MULTIMEDIA',
  '{{empresa}}': 'COTAS PERÚ S.A.C.',
}

interface VariableOption {
  token: string
  label: string
}

interface ConnectionInfo {
  id: string
  label: string
  phoneNumber: string | null
  status: string
  display: string
  connected: boolean
}

interface AutomationConfig {
  companyId: string
  period: string
  canConfigure: boolean
  lockReason: string | null
  name: string
  description: string
  isActive: boolean
  attachReceipt: boolean
  attachmentFormat: 'PDF' | 'PNG'
  whatsappSessionId: string | null
  messageTemplate: string
  variables: VariableOption[]
  connection: ConnectionInfo | null
}

interface FormState {
  name: string
  description: string
  isActive: boolean
  attachReceipt: boolean
  attachmentFormat: 'PDF' | 'PNG'
  messageTemplate: string
  confirmed: boolean
}

export function ReceiptSendModal({
  companies,
  initialCompanyId,
  period,
  periodLabel,
  onClose,
}: {
  companies: Array<{ companyId: string; legalName: string }>
  initialCompanyId: string | null
  period: string
  periodLabel: string
  onClose: () => void
}) {
  const messageRef = useRef<HTMLTextAreaElement>(null)
  const [companyId, setCompanyId] = useState(initialCompanyId || companies[0]?.companyId || '')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [connection, setConnection] = useState<ConnectionInfo | null>(null)
  const [variables, setVariables] = useState<VariableOption[]>([])
  const [locked, setLocked] = useState(false)
  const [lockReason, setLockReason] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>({
    name: 'Envío de recibos',
    description: tx('Envía automáticamente el recibo al cliente cuando su pago cambia al estado Pagado.'),
    isActive: true,
    attachReceipt: true,
    attachmentFormat: 'PDF',
    messageTemplate: DEFAULT_TEMPLATE,
    confirmed: false,
  })
  const [baseline, setBaseline] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const selection = useRef({ start: 0, end: 0 })

  const dirty = baseline !== '' && snapshot(form) !== baseline
  const connectionReady = Boolean(connection?.connected)
  const canActivate = connectionReady

  useEffect(() => {
    document.body.classList.add('receipt-modal-open')
    return () => document.body.classList.remove('receipt-modal-open')
  }, [])

  useEffect(() => {
    if (!companyId || !period) return
    let cancelled = false
    setLoading(true)
    setError(null)
    void
  apiClient.getJson(`/api/v1/collections/receipt-automation?companyId=${encodeURIComponent(companyId)}&period=${encodeURIComponent(period)}`)
      .then((body) => {
        if (cancelled || !isConfig(body)) return
        setLocked(!body.canConfigure)
        setLockReason(body.lockReason)
        const next: FormState = {
          name: body.name,
          description: body.description,
          isActive: body.isActive,
          attachReceipt: body.attachReceipt,
          attachmentFormat: body.attachmentFormat === 'PNG' ? 'PNG' : 'PDF',
          messageTemplate: body.messageTemplate,
          confirmed: false,
        }
        setForm(next)
        setBaseline(snapshot(next))
        setConnection(body.connection)
        setVariables(body.variables)
      })
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar la configuración.'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [companyId, period])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (previewOpen) {
        setPreviewOpen(false)
        return
      }
      requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target?.closest('.receipt-var-wrap')) setMenuOpen(false)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  const previewText = useMemo(() => {
    let text = form.messageTemplate
    for (const [token, value] of Object.entries(PREVIEW_VALUES)) text = text.split(token).join(value)
    return text
  }, [form.messageTemplate])

  function rememberSelection() {
    const field = messageRef.current
    if (!field) return
    selection.current = { start: field.selectionStart, end: field.selectionEnd }
  }

  function insertVariable(token: string) {
    const field = messageRef.current
    const start = selection.current.start
    const end = selection.current.end
    const next = `${form.messageTemplate.slice(0, start)}${token}${form.messageTemplate.slice(end)}`
    setForm((current) => ({ ...current, messageTemplate: next }))
    setMenuOpen(false)
    requestAnimationFrame(() => {
      field?.focus()
      const cursor = start + token.length
      field?.setSelectionRange(cursor, cursor)
      selection.current = { start: cursor, end: cursor }
    })
  }

  function requestClose() {
    if (dirty) {
      setLeaveOpen(true)
      return
    }
    onClose()
  }

  async function save() {
    if (locked) {
      setError(lockReason ?? tx('El periodo no admite cambios de envío.'))
      return
    }
    if (!form.confirmed) {
      setError(null)
      setNotice(tx('Confirma la configuración de envío antes de guardar.'))
      return
    }
    if (!form.name.trim() || !form.description.trim() || !form.messageTemplate.trim()) {
      setNotice(null)
      setError(tx('Completa el nombre, la descripción y el mensaje antes de guardar.'))
      return
    }
    if (form.isActive && !connectionReady) {
      setNotice(null)
      setError(tx('Conecta un número de WhatsApp desde Integraciones antes de activar el envío.'))
      return
    }
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const saved = await apiClient.putJson('/api/v1/collections/receipt-automation', {
        companyId,
        period,
        name: form.name.trim(),
        description: form.description.trim(),
        isActive: form.isActive,
        attachReceipt: form.attachReceipt,
        attachmentFormat: form.attachmentFormat,
        whatsappSessionId: connection?.id,
        messageTemplate: form.messageTemplate,
        confirmed: true,
      })
      if (!isConfig(saved))
  throw new Error(tx('La configuración no se pudo confirmar.'))
      setLocked(!saved.canConfigure)
      setLockReason(saved.lockReason)
      const next = { ...form, confirmed: false }
      setForm(next)
      setBaseline(snapshot(next))
      setConnection(saved.connection)
      setNotice(tx('Configuración guardada correctamente.'))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar la configuración.'))
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <>
      <div className="receipt-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
        <section className="receipt-modal" role="dialog" aria-modal="true" aria-labelledby="receipt-send-title">
          <header className="receipt-head">
            <div>
              <div className="receipt-kicker">{tx('AUTOMATIZACIÓN DE COBRANZA')}</div>
              <h2 id="receipt-send-title">{tx('Envío de recibos')}</h2>
              <p>{tx('Configura el envío automático del comprobante de pago a cada cliente por WhatsApp para')} {periodLabel}.</p>
            </div>
            <button type="button" className="receipt-close" onClick={requestClose} aria-label={tx('Cerrar')}>×</button>
          </header>
          <div className="receipt-body">
            {loading ? <p className="receipt-loading">{tx('Cargando configuración…')}</p> : (
              <>
                {lockReason ? <p className="receipt-help">{lockReason}</p> : null}
                {companies.length > 1 ? (
                  <label className="receipt-company">
                    {tx('Empresa')}
                    <select value={companyId} onChange={(event) => setCompanyId(event.target.value)}>
                      {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
                    </select>
                  </label>
                ) : null}
                <article className="receipt-section">
                  <div className="receipt-section-head">{tx('01 · Configuración general')} <span>{tx('Predeterminada')}</span></div>
                  <div className="receipt-section-body">
                    <label>{tx('Nombre de la automatización')}<input value={form.name} disabled={locked} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /></label>
                    <label>{tx('Descripción')}<input value={form.description} disabled={locked} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></label>
                    <div className="receipt-toggle">
                      <div>
                        <b>{tx('Activar envío automático')}</b>
                        <small>{tx('Enviar cuando el recibo cambie al estado «Pagado».')}</small>
                      </div>
                      <button type="button" className={`receipt-switch${form.isActive ? ' on' : ''}`} disabled={locked || (!canActivate && !form.isActive)} onClick={() => setForm((current) => ({ ...current, isActive: !current.isActive }))} aria-pressed={form.isActive} />
                    </div>
                  </div>
                </article>
                <article className="receipt-section">
                  <div className="receipt-section-head">{tx('02 · Archivo adjunto')}</div>
                  <div className="receipt-section-body">
                    <label className="receipt-check">
                      <input type="checkbox" checked={form.attachReceipt} disabled={locked} onChange={(event) => setForm((current) => ({ ...current, attachReceipt: event.target.checked }))} />
                      <span><b>{tx('Adjuntar recibo al mensaje')}</b><small>{tx('El recibo se enviará como archivo junto con el mensaje de WhatsApp.')}</small></span>
                    </label>
                    <div className="receipt-grid">
                      <label>{tx('Formato del archivo')}
                        <select value={form.attachmentFormat} disabled={locked || !form.attachReceipt} onChange={(event) => setForm((current) => ({ ...current, attachmentFormat: event.target.value === 'PNG' ? 'PNG' : 'PDF' }))}>
                          <option value="PDF">PDF</option>
                          <option value="PNG">{tx('Imagen (PNG)')}</option>
                        </select>
                      </label>
                      <label>{tx('Conexión de envío')}
                        <input value={connection?.display ?? tx('Sin conexión de WhatsApp disponible')} readOnly />
                      </label>
                    </div>
                    {!connectionReady ? <p className="receipt-help">{tx('Configura y conecta un número de WhatsApp en Integraciones para habilitar el envío.')}</p> : null}
                  </div>
                </article>
                <article className="receipt-section">
                  <div className="receipt-section-head">{tx('03 · Mensaje de WhatsApp')} <span>{tx('Editable')}</span></div>
                  <div className="receipt-section-body">
                    <label>{tx('Contenido del mensaje')}
                      <textarea
                        ref={messageRef}
                        value={form.messageTemplate}
                        disabled={locked}
                        onChange={(event) => setForm((current) => ({ ...current, messageTemplate: event.target.value }))}
                        onClick={rememberSelection}
                        onKeyUp={rememberSelection}
                        onSelect={rememberSelection}
                      />
                    </label>
                    <div className="receipt-var-wrap">
                      <div className="receipt-varline">
                        <span>{tx('Inserta datos dinámicos en cualquier parte del mensaje.')}</span>
                        <button type="button" className="receipt-varbtn" disabled={locked} onClick={() => { rememberSelection(); setMenuOpen((open) => !open) }}>{tx('＋ Insertar variable')}</button>
                      </div>
                      {menuOpen ? (
                        <div className="receipt-menu" role="listbox">
                          {variables.map((item) => (
                            <button key={item.token} type="button" onClick={() => insertVariable(item.token)}>
                              <span>{item.label}</span>
                              <code>{item.token}</code>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </article>
                <article className="receipt-section">
                  <div className="receipt-section-head">{tx('04 · Validación del envío')}</div>
                  <div className="receipt-section-body">
                    <label className="receipt-check">
                      <input type="checkbox" checked={form.confirmed} disabled={locked} onChange={(event) => setForm((current) => ({ ...current, confirmed: event.target.checked }))} />
                      <span>
                        <b>{tx('Confirmo la configuración de envío')}</b>
                        <small>{tx('Se validarán las variables antes de enviar y se registrará el resultado de cada envío: fecha, destinatario, recibo, conexión utilizada y estado disponible. Si falta un dato, no se enviará un mensaje incompleto.')}</small>
                      </span>
                    </label>
                  </div>
                </article>
              </>
            )}
          </div>
          {notice ? <div className={`receipt-status${notice.includes('Confirma') ? ' warning' : ' success'}`} role="status">{notice}</div> : null}
          {error ? <div className="receipt-status warning" role="alert">{error}</div> : null}
          <footer className="receipt-foot">
            <small>{tx('Se aplicará solo a los recibos de')} {periodLabel} {tx('que pasen al estado Pagado.')}</small>
            <div>
              <button type="button" className="receipt-btn" onClick={requestClose}>{tx('Cancelar')}</button>
              <button type="button" className="receipt-btn" onClick={() => setPreviewOpen(true)}>{tx('◉ Vista previa')}</button>
              <button type="button" className="receipt-btn primary" disabled={saving || loading || locked} onClick={() => void
  save()}>{saving ? tx('Guardando…') : tx('✓ Guardar configuración')}</button>
            </div>
          </footer>
        </section>
      </div>
      {previewOpen ? (
        <div className="receipt-overlay preview" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewOpen(false) }}>
          <section className="receipt-modal preview" role="dialog" aria-modal="true" aria-labelledby="receipt-preview-title">
            <header className="receipt-head">
              <div>
                <div className="receipt-kicker">{tx('MENSAJE GENERADO')}</div>
                <h2 id="receipt-preview-title">{tx('Vista previa del recibo')}</h2>
                <p>{tx('Ejemplo de cómo recibirá el mensaje el cliente.')}</p>
              </div>
              <button type="button" className="receipt-close" onClick={() => setPreviewOpen(false)} aria-label={tx('Cerrar vista previa')}>×</button>
            </header>
            <div className="receipt-body">
              <div className="receipt-preview">
                <strong>{tx('WHATSAPP · MENSAJE')}</strong>
                <p>{previewText}</p>
                {form.attachReceipt ? <div className="receipt-attach">{tx('▧ Recibo adjunto ·')} {form.attachmentFormat}</div> : null}
                <small>{tx('Valores ilustrativos. No se usan para envíos reales.')}</small>
              </div>
            </div>
            <footer className="receipt-foot">
              <small>{tx('Valores ilustrativos.')}</small>
              <button type="button" className="receipt-btn primary" onClick={() => setPreviewOpen(false)}>{tx('Volver a configurar')}</button>
            </footer>
          </section>
        </div>
      ) : null}
      {leaveOpen ? (
        <ConfirmDialog
          title={tx('Cambios sin guardar')}
          body="Hay cambios sin guardar. Si cierras ahora, se perderán."
          confirmLabel={tx('Cerrar sin guardar')}
          cancelLabel={tx('Seguir editando')}
          tone="danger"
          onCancel={() => setLeaveOpen(false)}
          onConfirm={() => { setLeaveOpen(false); onClose() }}
        />
      ) : null}
    </>,
    document.body,
  )
}

function snapshot(form: FormState) {
  return JSON.stringify({ ...form, confirmed: false })
}

function isConfig(value: unknown): value is AutomationConfig {
  if (!value || typeof value !== 'object')
  return false
  const row = value as AutomationConfig
  return typeof row.name === 'string' && typeof row.messageTemplate === 'string' && Array.isArray(row.variables) && typeof row.canConfigure === 'boolean'
}
