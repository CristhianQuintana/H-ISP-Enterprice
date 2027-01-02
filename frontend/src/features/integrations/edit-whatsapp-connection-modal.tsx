import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './whatsapp-connection.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type CompanyOption = { id: string; legalName: string; tradeName: string | null }
type AreaOption = { id: string; name: string; companyIds: string[] }

export type EditableConnection = {
  id: string
  name: string
  phoneNumber: string | null
  usage: string
  description: string | null
  areaId?: string | null
  company: CompanyOption
}

export function EditWhatsAppConnectionModal({
  item,
  companies,
  areas,
  onClose,
  onSaved,
}: {
  item: EditableConnection
  companies: CompanyOption[]
  areas: AreaOption[]
  onClose: () => void
  onSaved: () => Promise<void> | void
}) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const confirm = useConfirmDialog()
  const [name, setName] = useState(item.name)
  const [phone, setPhone] = useState(item.phoneNumber ?? '')
  const [companyId, setCompanyId] = useState(item.company.id)
  const resolvedAreaId = item.areaId
    ?? areas.find((area) => area.companyIds.includes(item.company.id) && area.name === item.usage)?.id
    ?? ''
  const [areaId, setAreaId] = useState(resolvedAreaId)
  const [description, setDescription] = useState(item.description ?? '')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const companyAreas = areas.filter((area) => area.companyIds.includes(companyId))
  const dirty =
    name !== item.name ||
    phone !== (item.phoneNumber ?? '') ||
    companyId !== item.company.id ||
    areaId !== resolvedAreaId ||
    description !== (item.description ?? '')

  useEffect(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    return () => {
      document.body.style.overflow = previous
      openerRef.current?.focus()
    }
  }, [])

  async function requestClose() {
    if (saving) return
    if (dirty) {
      const accepted = await confirm.ask({
        title: tx('Salir sin guardar'),
        body: tx('Hay cambios sin guardar. Si sales ahora, se perderán.'),
        confirmLabel: tx('Salir'),
        tone: 'danger',
      })
      if (!accepted) return
    }
    onClose()
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !confirm.dialog) void
  requestClose()
      if (event.key !== 'Tab' || confirm.dialog) return
      const root = dialogRef.current
      if (!root) return
      const focusable = [...root.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter((node) => !node.hasAttribute('disabled'))
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first || !last) return
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (name.trim().length < 3) nextErrors.name = 'Ingresa el nombre de la conexión.'
    if (!phone.trim()) nextErrors.phone = 'Ingresa el número de WhatsApp.'
    if (!companyId) nextErrors.companyId = 'Selecciona una empresa.'
    if (!areaId) nextErrors.areaId = 'Selecciona el uso o área responsable.'
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    setSaving(true)
    setError(null)
    try {
      await apiClient.patchJson(`/api/v1/integrations/whatsapp/${item.id}`, {
        name: name.trim(),
        phoneNumber: phone.trim(),
        companyId,
        areaId,
        description: description.trim() || undefined,
      })
      await onSaved()
    } catch (caught) {
      const message = caught instanceof ApiError ? caught.message : tx('No se pudieron guardar los cambios.')
      if (caught instanceof ApiError && caught.code === 'INVALID_PHONE') setFieldErrors({ phone: message })
      else if (caught instanceof ApiError && caught.code === 'INVALID_NAME') setFieldErrors({ name: message })
      else if (caught instanceof ApiError && caught.code === 'AREA_NOT_FOUND') setFieldErrors({ areaId: message })
      else if (caught instanceof ApiError && caught.code === 'COMPANY_NOT_FOUND') setFieldErrors({ companyId: message })
      else if (caught instanceof ApiError && caught.code === 'PHONE_IN_USE') setFieldErrors({ phone: message })
      else if (caught instanceof ApiError && caught.code === 'CONNECTION_IN_USE') setFieldErrors({ companyId: message })
      else setError(message)
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <>
      <div className="whatsapp-connection-edit-backdrop" onClick={() => void
  requestClose()}>
        <div
          ref={dialogRef}
          className="whatsapp-connection-edit"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="whatsapp-connection-edit__head">
            <div>
              <h3 id={titleId}>{tx('Editar conexión de WhatsApp')}</h3>
              <p>{tx('Modifica los datos registrados para esta conexión.')}</p>
            </div>
            <button ref={closeRef} type="button" className="whatsapp-connection-edit__close" onClick={() => void
  requestClose()} aria-label={tx('Cerrar edición')}>×</button>
          </div>
          <form className="whatsapp-connection-edit__body" onSubmit={(event) => void
  submit(event)}>
            <div className="whatsapp-connection-edit__section">
              <span className="whatsapp-connection-edit__sectionicon" aria-hidden="true">▣</span>
              <div>
                <b>{tx('Datos de la conexión')}</b>
                <small>{tx('Información general del canal de WhatsApp.')}</small>
              </div>
            </div>
            <div className="whatsapp-connection-edit__grid">
              <div className="whatsapp-connection-edit__field is-full">
                <label htmlFor="editWaName">{tx('Nombre de la conexión')} <em>*</em></label>
                <input id="editWaName" value={name} onChange={(event) => setName(event.target.value)} placeholder={tx('Ej. WhatsApp comercial')} />
                {fieldErrors.name ? <span className="whatsapp-connection-edit__error">{fieldErrors.name}</span> : null}
              </div>
              <div className="whatsapp-connection-edit__field">
                <label htmlFor="editWaPhone">{tx('Número de WhatsApp')} <em>*</em></label>
                <input id="editWaPhone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder={tx('+51 9XX XXX XXX')} />
                {fieldErrors.phone ? <span className="whatsapp-connection-edit__error">{fieldErrors.phone}</span> : null}
              </div>
              <div className="whatsapp-connection-edit__field">
                <label htmlFor="editWaCompany">{tx('Empresa')} <em>*</em></label>
                <select id="editWaCompany" value={companyId} onChange={(event) => { setCompanyId(event.target.value); setAreaId('') }}>
                  <option value="">{tx('Seleccionar empresa')}</option>
                  {companies.map((company) => <option key={company.id} value={company.id}>{company.tradeName || company.legalName}</option>)}
                </select>
                {fieldErrors.companyId ? <span className="whatsapp-connection-edit__error">{fieldErrors.companyId}</span> : null}
              </div>
              <div className="whatsapp-connection-edit__field is-full">
                <label htmlFor="editWaUse">{tx('Uso / área responsable')} <em>*</em></label>
                <select id="editWaUse" value={areaId} onChange={(event) => setAreaId(event.target.value)}>
                  <option value="">{tx('Seleccionar uso')}</option>
                  {companyAreas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
                </select>
                {fieldErrors.areaId ? <span className="whatsapp-connection-edit__error">{fieldErrors.areaId}</span> : null}
              </div>
              <div className="whatsapp-connection-edit__field is-full">
                <label htmlFor="editWaDescription">{tx('Descripción (opcional)')}</label>
                <textarea id="editWaDescription" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder={tx('Detalle breve para identificar esta conexión')} />
              </div>
            </div>
            {error ? <p className="whatsapp-connection-edit__error" role="alert">{error}</p> : null}
            <div className="whatsapp-connection-edit__actions">
              <button type="button" className="whatsapp-connection-edit__btn" onClick={() => void
  requestClose()} disabled={saving}>{tx('Cancelar')}</button>
              <button type="submit" className="whatsapp-connection-edit__btn is-primary" disabled={saving}>{saving ? tx('Guardando…') : tx('Guardar cambios')}</button>
            </div>
          </form>
        </div>
      </div>
      {confirm.dialog}
    </>,
    document.body,
  )
}
