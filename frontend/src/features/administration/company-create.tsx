import { useEffect, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { clearFormDraft, readFormDraft, writeFormDraft, type FormDraft } from '../drafts/form-drafts.ts'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './company-create.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type Fields = {
  taxId: string
  legalName: string
  tradeName: string
  taxpayerStatus: string
  taxpayerCondition: string
  taxpayerType: string
  address: string
  ubigeo: string
  locationDepartment: string
  locationProvince: string
  locationDistrict: string
}

export type CompanyEditRecord = {
  id: string
  taxId: string | null
  legalName: string
  tradeName: string | null
  taxpayerStatus: string | null
  taxpayerCondition: string | null
  taxpayerType: string | null
  address: string | null
  ubigeo: string | null
  locationDepartment: string | null
  locationProvince: string | null
  locationDistrict: string | null
  hasLogo: boolean
}

const EMPTY: Fields = {
  taxId: '', legalName: '', tradeName: '', taxpayerStatus: '', taxpayerCondition: '', taxpayerType: '',
  address: '', ubigeo: '', locationDepartment: '', locationProvince: '', locationDistrict: '',
}

export function CompanyCreateForm({
  userId,
  onBack,
  onSaved,
  company = null,
}: {
  userId: string
  onBack: () => void
  onSaved: (message: string) => void
  company?: CompanyEditRecord | null
}) {
  const editing = Boolean(company)
  const { ask, dialog } = useConfirmDialog()
  const [form, setForm] = useState<Fields>(company ? fieldsFrom(company) : EMPTY)
  const [logo, setLogo] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState<'lookup' | 'save' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lookupNote, setLookupNote] = useState('La consulta debe realizarse mediante el servicio autorizado integrado en el backend.')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<'taxId' | 'legalName' | 'ubigeo' | 'logo' | null>(null)
  const snapshot = useRef({ form, logo, dirty })
  const keepDraft = useRef(!editing)
  useEffect(() => { snapshot.current = { form, logo, dirty } }, [form, logo, dirty])

  useEffect(() => {
    if (editing) return
    void
  readFormDraft<Fields>(userId, 'company-register').then((draft) => {
      if (!draft?.fields) return
      setForm({ ...EMPTY, ...draft.fields })
      setDirty(true)
      const file = draft.files.logo
      if (!file) return
      const restored = new File([file.blob], file.name, { type: file.type || 'image/png' })
      setLogo(restored)
      setPreview(URL.createObjectURL(restored))
    }).catch(() => undefined)
  }, [editing, userId])

  useEffect(() => {
    if (!company?.hasLogo) return
    let objectUrl = ''
    void
  apiClient.getBlob(`/api/v1/companies/${company.id}/logo`).then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      setPreview(objectUrl)
    }).catch(() => undefined)
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [company?.hasLogo, company?.id])

  useEffect(() => {
    if (editing) return
    const timer = window.setTimeout(() => { void
  flush() }, 300)
    return () => { window.clearTimeout(timer); void
  flush() }
  })

  async function flush() {
    if (editing || !keepDraft.current || !snapshot.current.dirty) return
    const current = snapshot.current
    const files: FormDraft<Fields>['files'] = {}
    if (current.logo) files.logo = { name: current.logo.name, type: current.logo.type, blob: current.logo }
    await writeFormDraft(userId, 'company-register', { updatedAt: Date.now(), fields: current.form, files })
  }

  function update<K extends keyof Fields>(key: K, value: Fields[K]) {
    setDirty(true)
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function leave(discard: boolean) {
    if (dirty && !(await ask({
      title: discard ? (editing ? tx('Cancelar edición') : tx('Cancelar registro')) : tx('Cambios sin guardar'),
      body: discard
        ? (editing ? tx('¿Cancelar la edición y descartar los cambios?') : tx('¿Cancelar el registro y descartar los datos ingresados?'))
        : tx('Hay cambios sin guardar. ¿Desea salir de todos modos?'),
      confirmLabel: discard ? tx('Descartar') : tx('Salir'),
    }))) return
    if (discard && !editing) {
      keepDraft.current = false
      void
  clearFormDraft(userId, 'company-register')
    }
    onBack()
  }

  async function lookup() {
    if (!/^\d{11}$/.test(form.taxId)) { setInvalidField('taxId'); setFieldError('Ingresa un RUC válido de 11 dígitos.'); return }
    if ((form.legalName || form.address) && !(await ask({ title: tx('Reemplazar datos'), body: tx('La consulta reemplazará los datos que ya escribió. ¿Desea continuar?'), confirmLabel: tx('Continuar') }))) return
    setBusy('lookup')
    setError(null)
    setFieldError(null)
    setInvalidField(null)
    setLookupNote('Consultando el RUC en el servicio tributario…')
    try {
      const body = await apiClient.postJson('/api/v1/companies/lookup/ruc', { taxId: form.taxId })
      if (!isRecord(body) || typeof body.legalName !== 'string' || !body.legalName) {
        setLookupNote('La consulta no devolvió datos utilizables. Puede completar el registro manualmente.')
        return
      }
      const textOf = (key: string) => typeof body[key] === 'string' ? body[key] : ''
      setDirty(true)
      setForm((current) => ({
        ...current,
        legalName: textOf('legalName') || current.legalName,
        tradeName: textOf('tradeName') || current.tradeName,
        taxpayerStatus: textOf('taxStatus') || current.taxpayerStatus,
        taxpayerCondition: textOf('taxpayerCondition') || current.taxpayerCondition,
        taxpayerType: textOf('taxpayerType') || current.taxpayerType,
        address: textOf('address') || current.address,
        ubigeo: textOf('ubigeo') || current.ubigeo,
        locationDepartment: textOf('locationDepartment') || current.locationDepartment,
        locationProvince: textOf('locationProvince') || current.locationProvince,
        locationDistrict: textOf('locationDistrict') || current.locationDistrict,
      }))
      setLookupNote(editing ? tx('Consulta completada. Revise los datos antes de guardar.') : tx('Consulta completada. Revise los datos antes de registrar.'))
    } catch (caught) {
      setLookupNote(caught instanceof ApiError ? caught.message : tx('No se pudo consultar el RUC. Puede reintentar.'))
    } finally { setBusy(null) }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!/^\d{11}$/.test(form.taxId)) { setInvalidField('taxId'); setFieldError('El RUC debe tener 11 dígitos.'); return }
    if (!form.legalName.trim()) { setInvalidField('legalName'); setFieldError('La razón social es obligatoria.'); return }
    if (form.ubigeo.trim() && !/^\d{6}$/.test(form.ubigeo.trim())) { setInvalidField('ubigeo'); setFieldError('El ubigeo debe tener 6 dígitos.'); return }
    setBusy('save')
    setError(null)
    setFieldError(null)
    setInvalidField(null)
    const profile = {
      legalName: form.legalName.trim(),
      tradeName: form.tradeName.trim() || null,
      taxId: form.taxId,
      address: form.address.trim() || null,
      ubigeo: form.ubigeo.trim() || null,
      locationDepartment: form.locationDepartment.trim() || null,
      locationProvince: form.locationProvince.trim() || null,
      locationDistrict: form.locationDistrict.trim() || null,
      taxpayerStatus: form.taxpayerStatus.trim() || null,
      taxpayerCondition: form.taxpayerCondition.trim() || null,
      taxpayerType: form.taxpayerType.trim() || null,
    }
    try {
      const saved = company
        ? await apiClient.patchJson(`/api/v1/companies/${company.id}`, profile)
        : await apiClient.postJson('/api/v1/companies', { ...profile, isActive: true })
      const id = isRecord(saved) && typeof saved.id === 'string' ? saved.id : company?.id ?? ''
      const code = isRecord(saved) && typeof saved.code === 'string' ? saved.code : ''
      if (logo && id) {
        const data = new FormData()
        data.append('logo', logo)
        await apiClient.postForm(`/api/v1/companies/${id}/logo`, data)
      } else if (removeLogo && company) {
        await apiClient.deleteJson(`/api/v1/companies/${company.id}/logo`)
      }
      if (!editing) {
        keepDraft.current = false
        await clearFormDraft(userId, 'company-register')
      }
      onSaved(company ? tx('La empresa se actualizó.') : (code ? tx('La empresa se registró. Código interno {v0}.', { v0: code }) : tx('La empresa se registró.')))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : (editing ? tx('No se pudo guardar la empresa.') : tx('No se pudo registrar la empresa.')))
      setBusy(null)
    }
  }

  const identityReady = /^\d{11}$/.test(form.taxId) && form.legalName.trim().length > 0
  const fiscalValues = [form.taxpayerStatus, form.taxpayerCondition, form.taxpayerType, form.address, form.ubigeo, form.locationDepartment, form.locationProvince, form.locationDistrict]
  const fiscalDone = fiscalValues.every((value) => value.trim().length > 0) && (form.ubigeo.trim() === '' || /^\d{6}$/.test(form.ubigeo.trim()))
  const optionalDone = [form.tradeName, ...fiscalValues].filter((value) => value.trim()).length
  const percent = Math.min(100, Math.round(((/^\d{11}$/.test(form.taxId) ? 32.5 : 0) + (form.legalName.trim() ? 32.5 : 0)) + (optionalDone / 9) * 25 + (preview ? 10 : 0)))
  const ready = identityReady && percent === 100
  const logoId = editing ? 'company-logo-edit-input' : 'company-logo-input'

  return (
    <section className="hisp-company-create">
      <header className="page-head">
        <div>
          <p className="eyebrow">{tx('Administración del sistema')}</p>
          <h2>{editing ? tx('Editar empresa') : tx('Agregar empresa')}</h2>
          <p className="page-sub">{editing ? tx('Actualiza la información de identificación y situación tributaria de la empresa.') : tx('Registra una empresa y completa su información de identificación y situación tributaria.')}</p>
          <div className="save-state"><span className={`save-dot${dirty ? ' dirty' : ''}`} /><span>{dirty ? tx('Cambios sin guardar') : (editing ? tx('Sin cambios pendientes') : tx('Borrador sin guardar'))}</span></div>
        </div>
        <button type="button" className="btn" onClick={() => void
  leave(false)}>{tx('← Volver al listado')}</button>
      </header>
      <section className="progress" aria-label={editing ? tx('Progreso de la edición') : tx('Progreso del registro')}>
        <div className="progress-heading">
          <div>
            <span className="kicker">{editing ? tx('Edición de empresa') : tx('Registro de empresa')}</span>
            <strong>{ready ? tx('Información completa, lista para revisar') : tx('Completa la información de la empresa')}</strong>
            <p>{ready ? (editing ? tx('Verifica la información antes de guardar.') : tx('Verifica los datos y registra la empresa.')) : tx('El avance se actualiza conforme completas los campos del formulario.')}</p>
          </div>
          <div className="percent"><strong>{percent}%</strong><span>completado</span></div>
        </div>
        <div className="track" aria-hidden="true"><div className="fill" style={{ width: `${percent}%` }} /></div>
        <div className="steps">
          <div className={`step ${identityReady ? 'done' : 'active'}`}><span>01</span><b>{tx('Identificación')}</b></div>
          <div className={`step ${fiscalDone ? 'done' : identityReady ? 'active' : ''}`}><span>02</span><b>{tx('Información tributaria y fiscal')}</b></div>
          <div className={`step ${identityReady ? 'active' : ''} ${ready ? 'done' : ''}`}><span>03</span><b>{editing ? tx('Revisión y guardado') : tx('Revisión y registro')}</b></div>
        </div>
      </section>
      <form className="stack" onSubmit={(event) => void
  save(event)}>
        {error ? <p className="banner" role="alert">{error}</p> : null}
        <section className="panel">
          <div className="panel-head"><div className="section-number">01</div><div><h3>{tx('Identificación de la empresa')}</h3><p>{tx('Registra el logotipo y los datos principales de identificación empresarial.')}</p></div></div>
          <div className="panel-body">
            <div className="identity-grid">
              <div className="logo-card">
                <div className="logo-stage">
                  {preview ? <img src={preview} alt={tx('Logotipo de la empresa')} /> : <div className="logo-empty"><ImageIcon /><strong>{tx('Sin logotipo')}</strong></div>}
                </div>
                <div className="logo-title">{tx('Imagen corporativa')}</div>
                <p className="logo-help">{tx('Sube el logotipo oficial. Se mostrará en el directorio y en los detalles de la empresa.')}</p>
                <div className="logo-buttons">
                  <label className="btn btn-primary" htmlFor={logoId}>{tx('＋ Seleccionar logo')}</label>
                  {preview ? <button type="button" className="btn" onClick={() => { setLogo(null); setPreview(null); setRemoveLogo(Boolean(company?.hasLogo)); setDirty(true) }}>{tx('Quitar')}</button> : null}
                  <input id={logoId} className="file-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (!file) return
                    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { setInvalidField('logo'); setFieldError('El logo debe ser PNG, JPEG o WebP de hasta 5 MB.'); return }
                    setLogo(file)
                    setPreview(URL.createObjectURL(file))
                    setRemoveLogo(false)
                    setDirty(true)
                    setInvalidField(null)
                    setFieldError(null)
                  }} />
                </div>
                <p className="helper">{tx('PNG, JPG o WEBP · Máximo 5 MB')}</p>
                {invalidField === 'logo' && fieldError ? <p className="field-error">{fieldError}</p> : null}
              </div>
              <div className="identity-fields">
                <div className={`field full${invalidField === 'taxId' ? ' invalid' : ''}`}>
                  <label htmlFor="company-ruc">RUC <span className="required">*</span></label>
                  <div className="ruc-row">
                    <input id="company-ruc" type="text" inputMode="numeric" maxLength={11} value={form.taxId} placeholder={tx('Ingresa los 11 dígitos del RUC')} aria-invalid={invalidField === 'taxId'} onChange={(event) => update('taxId', event.target.value.replace(/\D/g, '').slice(0, 11))} />
                    <button type="button" className="btn" disabled={busy !== null} onClick={() => void
  lookup()}>{busy === 'lookup' ? tx('Buscando…') : tx('Buscar RUC')}</button>
                  </div>
                  <p className="helper">{lookupNote}</p>
                  {invalidField === 'taxId' && fieldError ? <p className="field-error">{fieldError}</p> : null}
                </div>
                <label className={`field${invalidField === 'legalName' ? ' invalid' : ''}`}>{tx('Razón social')} <span className="required">*</span><input type="text" value={form.legalName} maxLength={200} placeholder={tx('Razón social según SUNAT')} aria-invalid={invalidField === 'legalName'} onChange={(event) => update('legalName', event.target.value)} />{invalidField === 'legalName' && fieldError ? <span className="field-error">{fieldError}</span> : null}</label>
                <label className="field">{tx('Nombre comercial')}<input type="text" value={form.tradeName} maxLength={200} placeholder={tx('Nombre comercial (opcional)')} onChange={(event) => update('tradeName', event.target.value)} /></label>
              </div>
            </div>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head"><div className="section-number">02</div><div><h3>{tx('Información tributaria y fiscal')}</h3><p>{tx('Datos de situación del contribuyente y domicilio fiscal.')}</p></div></div>
          <div className="panel-body">
            <div className="fiscal-grid">
              <label className="field">{tx('Estado del contribuyente')}<input type="text" value={form.taxpayerStatus} maxLength={80} placeholder={tx('Ej. ACTIVO')} onChange={(event) => update('taxpayerStatus', event.target.value)} /></label>
              <label className="field">{tx('Condición del contribuyente')}<input type="text" value={form.taxpayerCondition} maxLength={80} placeholder={tx('Ej. HABIDO')} onChange={(event) => update('taxpayerCondition', event.target.value)} /></label>
              <label className="field">{tx('Tipo de contribuyente')}<input type="text" value={form.taxpayerType} maxLength={120} placeholder={tx('Ej. SOCIEDAD ANÓNIMA CERRADA')} onChange={(event) => update('taxpayerType', event.target.value)} /></label>
              <label className="field">{tx('Dirección fiscal')}<input type="text" value={form.address} maxLength={500} placeholder={tx('Dirección registrada')} onChange={(event) => update('address', event.target.value)} /></label>
              <label className={`field${invalidField === 'ubigeo' ? ' invalid' : ''}`}>{tx('Ubigeo')}<input type="text" value={form.ubigeo} inputMode="numeric" maxLength={6} placeholder={tx('Código de 6 dígitos')} aria-invalid={invalidField === 'ubigeo'} onChange={(event) => update('ubigeo', event.target.value.replace(/\D/g, '').slice(0, 6))} />{invalidField === 'ubigeo' && fieldError ? <span className="field-error">{fieldError}</span> : null}</label>
              <label className="field">{tx('Departamento')}<input type="text" value={form.locationDepartment} maxLength={80} placeholder={tx('Departamento')} onChange={(event) => update('locationDepartment', event.target.value)} /></label>
              <label className="field">{tx('Provincia')}<input type="text" value={form.locationProvince} maxLength={80} placeholder={tx('Provincia')} onChange={(event) => update('locationProvince', event.target.value)} /></label>
              <label className="field">{tx('Distrito')}<input type="text" value={form.locationDistrict} maxLength={80} placeholder={tx('Distrito')} onChange={(event) => update('locationDistrict', event.target.value)} /></label>
            </div>
          </div>
        </section>
        <div className="panel">
          <div className="form-footer">
            <p className="footer-note"><span className="required">*</span> {tx('Campos obligatorios. Verifica la información antes de')} {editing ? 'guardar' : 'registrar'}.</p>
            <div className="footer-actions">
              <button type="button" className="btn" onClick={() => void
  leave(true)}>{tx('Cancelar')}</button>
              <button type="submit" className="btn btn-primary" disabled={busy !== null}>{busy === 'save' ? (editing ? tx('Guardando…') : tx('Registrando…')) : (editing ? tx('Guardar cambios') : tx('Registrar empresa'))}</button>
            </div>
          </div>
        </div>
      </form>
      {dialog}
    </section>
  )
}

function fieldsFrom(company: CompanyEditRecord): Fields {
  return {
    taxId: company.taxId ?? '',
    legalName: company.legalName,
    tradeName: company.tradeName ?? '',
    taxpayerStatus: company.taxpayerStatus ?? '',
    taxpayerCondition: company.taxpayerCondition ?? '',
    taxpayerType: company.taxpayerType ?? '',
    address: company.address ?? '',
    ubigeo: company.ubigeo ?? '',
    locationDepartment: company.locationDepartment ?? '',
    locationProvince: company.locationProvince ?? '',
    locationDistrict: company.locationDistrict ?? '',
  }
}

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }
function ImageIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 15 5-4 4 3 3-2 6 5" /></svg> }
