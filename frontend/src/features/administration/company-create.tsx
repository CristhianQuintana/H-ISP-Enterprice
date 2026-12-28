import { useEffect, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { clearFormDraft, readFormDraft, writeFormDraft, type FormDraft } from '../drafts/form-drafts.ts'
import './company-create.css'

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

const EMPTY: Fields = {
  taxId: '', legalName: '', tradeName: '', taxpayerStatus: '', taxpayerCondition: '', taxpayerType: '',
  address: '', ubigeo: '', locationDepartment: '', locationProvince: '', locationDistrict: '',
}

export function CompanyCreateForm({ userId, onBack, onSaved }: { userId: string; onBack: () => void; onSaved: (message: string) => void }) {
  const [form, setForm] = useState<Fields>(EMPTY)
  const [logo, setLogo] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState<'lookup' | 'save' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lookupNote, setLookupNote] = useState('La consulta debe realizarse mediante el servicio autorizado integrado en el backend.')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<'taxId' | 'legalName' | 'ubigeo' | 'logo' | null>(null)
  const snapshot = useRef({ form, logo, dirty })
  const keepDraft = useRef(true)
  snapshot.current = { form, logo, dirty }

  useEffect(() => {
    void readFormDraft<Fields>(userId, 'company-register').then((draft) => {
      if (!draft?.fields) return
      setForm({ ...EMPTY, ...draft.fields })
      setDirty(true)
      const file = draft.files.logo
      if (!file) return
      const restored = new File([file.blob], file.name, { type: file.type || 'image/png' })
      setLogo(restored)
      setPreview(URL.createObjectURL(restored))
    }).catch(() => undefined)
  }, [userId])

  useEffect(() => {
    const timer = window.setTimeout(() => { void flush() }, 300)
    return () => { window.clearTimeout(timer); void flush() }
  })

  async function flush() {
    if (!keepDraft.current || !snapshot.current.dirty) return
    const current = snapshot.current
    const files: FormDraft<Fields>['files'] = {}
    if (current.logo) files.logo = { name: current.logo.name, type: current.logo.type, blob: current.logo }
    await writeFormDraft(userId, 'company-register', { updatedAt: Date.now(), fields: current.form, files })
  }

  function update<K extends keyof Fields>(key: K, value: Fields[K]) {
    setDirty(true)
    setForm((current) => ({ ...current, [key]: value }))
  }

  function leave(discard: boolean) {
    if (dirty && !window.confirm(discard ? '¿Cancelar el registro y descartar los datos ingresados?' : 'Hay cambios sin guardar. ¿Desea salir de todos modos?')) return
    if (discard) {
      keepDraft.current = false
      void clearFormDraft(userId, 'company-register')
    }
    onBack()
  }

  async function lookup() {
    if (!/^\d{11}$/.test(form.taxId)) { setInvalidField('taxId'); setFieldError('Ingresa un RUC válido de 11 dígitos.'); return }
    if ((form.legalName || form.address) && !window.confirm('La consulta reemplazará los datos que ya escribió. ¿Desea continuar?')) return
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
      setLookupNote('Consulta completada. Revise los datos antes de registrar.')
    } catch (caught) {
      setLookupNote(caught instanceof ApiError ? caught.message : 'No se pudo consultar el RUC. Puede reintentar.')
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
    try {
      const saved = await apiClient.postJson('/api/v1/companies', {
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
        isActive: true,
      })
      const id = isRecord(saved) && typeof saved.id === 'string' ? saved.id : ''
      const code = isRecord(saved) && typeof saved.code === 'string' ? saved.code : ''
      if (logo && id) {
        const data = new FormData()
        data.append('logo', logo)
        await apiClient.postForm(`/api/v1/companies/${id}/logo`, data)
      }
      keepDraft.current = false
      await clearFormDraft(userId, 'company-register')
      onSaved(code ? `La empresa se registró. Código interno ${code}.` : 'La empresa se registró.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo registrar la empresa.')
      setBusy(null)
    }
  }

  const identityReady = /^\d{11}$/.test(form.taxId) && form.legalName.trim().length > 0
  const fiscalValues = [form.taxpayerStatus, form.taxpayerCondition, form.taxpayerType, form.address, form.ubigeo, form.locationDepartment, form.locationProvince, form.locationDistrict]
  const fiscalDone = fiscalValues.every((value) => value.trim().length > 0) && (form.ubigeo.trim() === '' || /^\d{6}$/.test(form.ubigeo.trim()))
  const optionalDone = [form.tradeName, ...fiscalValues].filter((value) => value.trim()).length
  const percent = Math.min(100, Math.round(((/^\d{11}$/.test(form.taxId) ? 32.5 : 0) + (form.legalName.trim() ? 32.5 : 0)) + (optionalDone / 9) * 25 + (logo ? 10 : 0)))
  const ready = identityReady && percent === 100

  return (
    <section className="hisp-company-create">
      <header className="page-head">
        <div>
          <p className="eyebrow">Administración del sistema</p>
          <h2>Agregar empresa</h2>
          <p className="page-sub">Registra una empresa y completa su información de identificación y situación tributaria.</p>
          <div className="save-state"><span className={`save-dot${dirty ? ' dirty' : ''}`} /><span>{dirty ? 'Cambios sin guardar' : 'Borrador sin guardar'}</span></div>
        </div>
        <button type="button" className="btn" onClick={() => leave(false)}>← Volver al listado</button>
      </header>
      <section className="progress" aria-label="Progreso del registro">
        <div className="progress-heading">
          <div>
            <span className="kicker">Registro de empresa</span>
            <strong>{ready ? 'Información completa, lista para revisar' : 'Completa la información de la empresa'}</strong>
            <p>{ready ? 'Verifica los datos y registra la empresa.' : 'El avance se actualiza conforme completas los campos del formulario.'}</p>
          </div>
          <div className="percent"><strong>{percent}%</strong><span>completado</span></div>
        </div>
        <div className="track" aria-hidden="true"><div className="fill" style={{ width: `${percent}%` }} /></div>
        <div className="steps">
          <div className={`step ${identityReady ? 'done' : 'active'}`}><span>01</span><b>Identificación</b></div>
          <div className={`step ${fiscalDone ? 'done' : identityReady ? 'active' : ''}`}><span>02</span><b>Información tributaria y fiscal</b></div>
          <div className={`step ${identityReady ? 'active' : ''} ${ready ? 'done' : ''}`}><span>03</span><b>Revisión y registro</b></div>
        </div>
      </section>
      <form className="stack" onSubmit={(event) => void save(event)}>
        {error ? <p className="banner" role="alert">{error}</p> : null}
        <section className="panel">
          <div className="panel-head"><div className="section-number">01</div><div><h3>Identificación de la empresa</h3><p>Registra el logotipo y los datos principales de identificación empresarial.</p></div></div>
          <div className="panel-body">
            <div className="identity-grid">
              <div className="logo-card">
                <div className="logo-stage">
                  {preview ? <img src={preview} alt="Logotipo de la empresa" /> : <div className="logo-empty"><ImageIcon /><strong>Sin logotipo</strong></div>}
                </div>
                <div className="logo-title">Imagen corporativa</div>
                <p className="logo-help">Sube el logotipo oficial. Se mostrará en el directorio y en los detalles de la empresa.</p>
                <div className="logo-buttons">
                  <label className="btn btn-primary" htmlFor="company-logo-input">＋ Seleccionar logo</label>
                  {preview ? <button type="button" className="btn" onClick={() => { setLogo(null); setPreview(null); setDirty(true) }}>Quitar</button> : null}
                  <input id="company-logo-input" className="file-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (!file) return
                    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { setInvalidField('logo'); setFieldError('El logo debe ser PNG, JPEG o WebP de hasta 5 MB.'); return }
                    setLogo(file)
                    setPreview(URL.createObjectURL(file))
                    setDirty(true)
                    setInvalidField(null)
                    setFieldError(null)
                  }} />
                </div>
                <p className="helper">PNG, JPG o WEBP · Máximo 5 MB</p>
                {invalidField === 'logo' && fieldError ? <p className="field-error">{fieldError}</p> : null}
              </div>
              <div className="identity-fields">
                <div className={`field full${invalidField === 'taxId' ? ' invalid' : ''}`}>
                  <label htmlFor="company-ruc">RUC <span className="required">*</span></label>
                  <div className="ruc-row">
                    <input id="company-ruc" type="text" inputMode="numeric" maxLength={11} value={form.taxId} placeholder="Ingresa los 11 dígitos del RUC" aria-invalid={invalidField === 'taxId'} onChange={(event) => update('taxId', event.target.value.replace(/\D/g, '').slice(0, 11))} />
                    <button type="button" className="btn" disabled={busy !== null} onClick={() => void lookup()}>{busy === 'lookup' ? 'Buscando…' : 'Buscar RUC'}</button>
                  </div>
                  <p className="helper">{lookupNote}</p>
                  {invalidField === 'taxId' && fieldError ? <p className="field-error">{fieldError}</p> : null}
                </div>
                <label className={`field${invalidField === 'legalName' ? ' invalid' : ''}`}>Razón social <span className="required">*</span><input type="text" value={form.legalName} maxLength={200} placeholder="Razón social según SUNAT" aria-invalid={invalidField === 'legalName'} onChange={(event) => update('legalName', event.target.value)} />{invalidField === 'legalName' && fieldError ? <span className="field-error">{fieldError}</span> : null}</label>
                <label className="field">Nombre comercial<input type="text" value={form.tradeName} maxLength={200} placeholder="Nombre comercial (opcional)" onChange={(event) => update('tradeName', event.target.value)} /></label>
              </div>
            </div>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head"><div className="section-number">02</div><div><h3>Información tributaria y fiscal</h3><p>Datos de situación del contribuyente y domicilio fiscal.</p></div></div>
          <div className="panel-body">
            <div className="fiscal-grid">
              <label className="field">Estado del contribuyente<input type="text" value={form.taxpayerStatus} maxLength={80} placeholder="Ej. ACTIVO" onChange={(event) => update('taxpayerStatus', event.target.value)} /></label>
              <label className="field">Condición del contribuyente<input type="text" value={form.taxpayerCondition} maxLength={80} placeholder="Ej. HABIDO" onChange={(event) => update('taxpayerCondition', event.target.value)} /></label>
              <label className="field">Tipo de contribuyente<input type="text" value={form.taxpayerType} maxLength={120} placeholder="Ej. SOCIEDAD ANÓNIMA CERRADA" onChange={(event) => update('taxpayerType', event.target.value)} /></label>
              <label className="field">Dirección fiscal<input type="text" value={form.address} maxLength={500} placeholder="Dirección registrada" onChange={(event) => update('address', event.target.value)} /></label>
              <label className={`field${invalidField === 'ubigeo' ? ' invalid' : ''}`}>Ubigeo<input type="text" value={form.ubigeo} inputMode="numeric" maxLength={6} placeholder="Código de 6 dígitos" aria-invalid={invalidField === 'ubigeo'} onChange={(event) => update('ubigeo', event.target.value.replace(/\D/g, '').slice(0, 6))} />{invalidField === 'ubigeo' && fieldError ? <span className="field-error">{fieldError}</span> : null}</label>
              <label className="field">Departamento<input type="text" value={form.locationDepartment} maxLength={80} placeholder="Departamento" onChange={(event) => update('locationDepartment', event.target.value)} /></label>
              <label className="field">Provincia<input type="text" value={form.locationProvince} maxLength={80} placeholder="Provincia" onChange={(event) => update('locationProvince', event.target.value)} /></label>
              <label className="field">Distrito<input type="text" value={form.locationDistrict} maxLength={80} placeholder="Distrito" onChange={(event) => update('locationDistrict', event.target.value)} /></label>
            </div>
          </div>
        </section>
        <div className="panel">
          <div className="form-footer">
            <p className="footer-note"><span className="required">*</span> Campos obligatorios. Verifica la información antes de registrar.</p>
            <div className="footer-actions">
              <button type="button" className="btn" onClick={() => leave(true)}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={busy !== null}>{busy === 'save' ? 'Registrando…' : 'Registrar empresa'}</button>
            </div>
          </div>
        </div>
      </form>
    </section>
  )
}

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }
function ImageIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 15 5-4 4 3 3-2 6 5" /></svg> }
