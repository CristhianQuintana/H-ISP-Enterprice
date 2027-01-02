import { useEffect, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { clearFormDraft, writeFormDraft, type FormDraft } from '../drafts/form-drafts.ts'
import { Workspace } from '../shell/Workspace.tsx'
import { tx } from '../../shared/i18n/i18n.tsx'

interface CompanyFields {
  code: string
  legalName: string
  tradeName: string
  taxId: string
  address: string
  ubigeo: string
  locationDepartment: string
  locationProvince: string
  locationDistrict: string
  taxpayerStatus: string
  taxpayerCondition: string
  taxpayerType: string
  retentionAgent: string
  perceptionAgent: string
  fuelPerceptionAgent: string
  goodTaxpayer: string
  isActive: boolean
}

export interface CompanyDraft {
  recordId: string | null
  form: CompanyFields
  removeLogo: boolean
  hasLogo: boolean
}

const EMPTY: CompanyFields = {
  code: '', legalName: '', tradeName: '', taxId: '', address: '', ubigeo: '',
  locationDepartment: '', locationProvince: '', locationDistrict: '',
  taxpayerStatus: '', taxpayerCondition: '', taxpayerType: '', retentionAgent: '',
  perceptionAgent: '', fuelPerceptionAgent: '', goodTaxpayer: '', isActive: true,
}

export function CompanyForm({
  companyId,
  userId,
  draftKey,
  resume,
  onBack,
  onCancel,
  onSaved,
}: {
  companyId: string | null
  userId: string
  draftKey: string
  resume: FormDraft<CompanyDraft> | null
  onBack: () => void
  onCancel: () => void
  onSaved: (message: string) => Promise<void>
}) {
  const resumed = resume?.fields
  const [form, setForm] = useState<CompanyFields>(resumed?.form ?? EMPTY)
  const [savedId, setSavedId] = useState<string | null>(resumed?.recordId ?? companyId)
  const [hasLogo, setHasLogo] = useState(resumed?.hasLogo ?? false)
  const [logo, setLogo] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [removeLogo, setRemoveLogo] = useState(resumed?.removeLogo ?? false)
  const [busy, setBusy] = useState<'lookup' | 'save' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [confirmLookup, setConfirmLookup] = useState<Record<string, unknown> | null>(null)
  const pending = useRef(false)
  const keepDraft = useRef(true)
  const snapshot = useRef({ form, logo, removeLogo, savedId, hasLogo })
  snapshot.current = { form, logo, removeLogo, savedId, hasLogo }

  useEffect(() => {
    const file = resume?.files.logo
    if (!file) return
    const restored = new File([file.blob], file.name, { type: file.type || 'image/png' })
    setLogo(restored)
    setPreview(URL.createObjectURL(restored))
  }, [resume])

  useEffect(() => {
    if (resume || !companyId) return
    void
  apiClient.getJson(`/api/v1/companies/${companyId}`).then((body) => {
      if (!isRecord(body) || typeof body.legalName !== 'string' || typeof body.code !== 'string') return
      setForm(fieldsFrom(body))
      setHasLogo(body.hasLogo === true)
      setSavedId(companyId)
    }).catch((caught: unknown) => setError(messageOf(caught)))
  }, [companyId, resume])

  useEffect(() => {
    const timer = window.setTimeout(() => { void
  flush() }, 300)
    return () => {
      window.clearTimeout(timer)
      void
  flush()
    }
  })

  async function flush() {
    if (!keepDraft.current) return
    const current = snapshot.current
    const dirty = Boolean(current.logo || current.savedId || current.form.taxId || current.form.legalName || current.form.code || current.form.address)
    if (!dirty) return
    const files: FormDraft<CompanyDraft>['files'] = {}
    if (current.logo) files.logo = { name: current.logo.name, type: current.logo.type, blob: current.logo }
    await writeFormDraft<CompanyDraft>(userId, draftKey, {
      updatedAt: Date.now(),
      fields: { recordId: current.savedId, form: current.form, removeLogo: current.removeLogo, hasLogo: current.hasLogo },
      files,
    })
  }

  async function discardDraft() {
    keepDraft.current = false
    await clearFormDraft(userId, draftKey)
  }

  function applyLookup(body: Record<string, unknown>) {
    const text = (key: string) => typeof body[key] === 'string' ? body[key] : ''
    setForm((current) => ({
      ...current,
      taxId: text('taxId') || current.taxId,
      legalName: text('legalName') || current.legalName,
      tradeName: text('tradeName') || current.tradeName,
      address: text('address') || current.address,
      ubigeo: text('ubigeo') || current.ubigeo,
      locationDepartment: text('locationDepartment') || current.locationDepartment,
      locationProvince: text('locationProvince') || current.locationProvince,
      locationDistrict: text('locationDistrict') || current.locationDistrict,
      taxpayerStatus: text('taxStatus') || current.taxpayerStatus,
      taxpayerCondition: text('taxpayerCondition') || current.taxpayerCondition,
    }))
    setConfirmLookup(null)
    setNote('Se completaron los datos que Factiliza devolvió. Puede corregirlos antes de guardar.')
  }

  async function lookup() {
    if (pending.current) return
    if (!/^\d{11}$/.test(form.taxId.trim())) {
      setError(tx('El RUC debe tener 11 dígitos.'))
      return
    }
    pending.current = true
    setBusy('lookup')
    setError(null)
    try {
      const body = await apiClient.postJson('/api/v1/companies/lookup/ruc', { taxId: form.taxId.trim() })
      if (!isRecord(body)) {
        setError(tx('La consulta no devolvió datos utilizables. Puede completar el registro manualmente.'))
        return
      }
      if (form.legalName || form.address) setConfirmLookup(body)
      else applyLookup(body)
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      pending.current = false
      setBusy(null)
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (form.taxId.trim() && !/^\d{11}$/.test(form.taxId.trim())) {
      setError(tx('El RUC debe tener 11 dígitos.'))
      return
    }
    if (form.ubigeo.trim() && !/^\d{6}$/.test(form.ubigeo.trim())) {
      setError(tx('El ubigeo debe tener 6 dígitos.'))
      return
    }
    setBusy('save')
    setError(null)
    const profile = {
      legalName: form.legalName.trim(),
      tradeName: form.tradeName.trim() || null,
      taxId: form.taxId.trim() || null,
      address: form.address.trim() || null,
      ubigeo: form.ubigeo.trim() || null,
      locationDepartment: form.locationDepartment.trim() || null,
      locationProvince: form.locationProvince.trim() || null,
      locationDistrict: form.locationDistrict.trim() || null,
      taxpayerStatus: form.taxpayerStatus.trim() || null,
      taxpayerCondition: form.taxpayerCondition.trim() || null,
      taxpayerType: form.taxpayerType.trim() || null,
      goodTaxpayer: form.goodTaxpayer.trim() || null,
      ...(savedId ? { isActive: form.isActive } : {}),
    }
    try {
      const saved = savedId
        ? await apiClient.patchJson(`/api/v1/companies/${savedId}`, profile)
        : await apiClient.postJson('/api/v1/companies', { code: form.code.trim(), ...profile })
      const id = isRecord(saved) && typeof saved.id === 'string' ? saved.id : savedId
      if (!id)
  throw new Error('missing id')
      setSavedId(id)
      if (logo) {
        const data = new FormData()
        data.append('logo', logo)
        await apiClient.postForm(`/api/v1/companies/${id}/logo`, data)
      } else if (removeLogo) {
        await apiClient.deleteJson(`/api/v1/companies/${id}/logo`)
      }
      await discardDraft()
      await onSaved(savedId ? tx('La empresa se actualizó.') : tx('La empresa se registró.'))
    } catch (caught) {
      setError(messageOf(caught))
      setBusy(null)
    }
  }

  return (
    <Workspace title={tx('Agregar empresa')}>
      <form className="w-full rounded-2xl border border-[#E3EAF1] bg-white px-6 py-6 shadow-sm md:px-8 md:py-8" onSubmit={(event) => void
  save(event)}>
        <button type="button" className="text-[13px] font-semibold text-tech" onClick={onBack}>{tx('Volver al listado')}</button>
        <h2 className="mt-3 text-[24px] font-semibold text-navy">{savedId ? tx('Editar empresa') : tx('Agregar empresa')}</h2>
        <p className="mt-2 text-sm text-muted">{tx('Si sale a otro módulo, este avance se conserva hasta que guarde o cancele.')}</p>
        {error ? <p role="alert" className="mt-4 text-sm text-red-800">{error}</p> : null}
        {note ? <p className="mt-4 text-sm text-tech">{note}</p> : null}
        {confirmLookup ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <p>{tx('La consulta puede actualizar los datos que ya escribió.')}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" className="h-9 rounded-lg bg-navy px-3 text-white" onClick={() => applyLookup(confirmLookup)}>{tx('Actualizar datos')}</button>
              <button type="button" className="h-9 rounded-lg border border-amber-300 px-3" onClick={() => setConfirmLookup(null)}>{tx('Conservar lo escrito')}</button>
            </div>
          </div>
        ) : null}
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[180px_minmax(0,1fr)]">
          <div>
            <div className="flex h-[180px] w-[180px] items-center justify-center overflow-hidden rounded-2xl border border-[#D5DEE8] bg-[#F4F7FB] text-sm text-muted">
              {preview ? <img src={preview} alt="" className="h-full w-full object-contain" /> : hasLogo && savedId && !removeLogo ? <Logo id={savedId} /> : <span>{tx('Sin logo')}</span>}
            </div>
            <div className="mt-3 flex flex-wrap gap-3">
              <label className="cursor-pointer text-sm font-semibold text-tech">
                {tx('Seleccionar logo')}
                <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
                  const file = event.target.files?.[0] ?? null
                  setLogo(file)
                  setRemoveLogo(false)
                  setPreview(file ? URL.createObjectURL(file) : null)
                }} />
              </label>
              {preview || (hasLogo && !removeLogo) ? <button type="button" className="text-sm font-semibold text-navy" onClick={() => { setLogo(null); setPreview(null); setRemoveLogo(true) }}>{tx('Quitar')}</button> : null}
            </div>
          </div>
          <div className="grid min-w-0 gap-5 md:grid-cols-2">
            <label className="block text-sm text-navy md:col-span-2">RUC
              <span className="mt-1 flex flex-col gap-2 sm:flex-row">
                <input className="h-11 min-w-0 flex-1 rounded-lg border border-[#D5DEE8] px-3 text-sm" value={form.taxId} placeholder={tx('Ingresar número de RUC')} onChange={(event) => setForm({ ...form, taxId: event.target.value })} />
                <button type="button" className="h-11 shrink-0 rounded-lg border border-tech px-4 text-sm font-semibold text-tech disabled:opacity-60 sm:w-[140px]" disabled={busy !== null} onClick={() => void
  lookup()}>{busy === 'lookup' ? tx('Buscando…') : tx('Buscar')}</button>
              </span>
            </label>
            {!savedId ? <Field label={tx('Código interno')} value={form.code} onChange={(value) => setForm({ ...form, code: value })} required /> : <p className="text-sm text-muted">{tx('Código interno')} {form.code}</p>}
            <Field label={tx('Razón social')} value={form.legalName} onChange={(value) => setForm({ ...form, legalName: value })} required />
            <Field label={tx('Nombre comercial')} value={form.tradeName} onChange={(value) => setForm({ ...form, tradeName: value })} />
          </div>
        </div>
        <fieldset className="mt-8 border-t border-[#EEF2F6] pt-8">
          <legend className="text-[12px] font-semibold tracking-wide text-muted uppercase">{tx('Información tributaria y fiscal')}</legend>
          <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <Field label={tx('Estado del contribuyente')} value={form.taxpayerStatus} onChange={(value) => setForm({ ...form, taxpayerStatus: value })} />
            <Field label={tx('Condición del contribuyente')} value={form.taxpayerCondition} onChange={(value) => setForm({ ...form, taxpayerCondition: value })} />
            <Field label={tx('Tipo de contribuyente')} value={form.taxpayerType} onChange={(value) => setForm({ ...form, taxpayerType: value })} />
            <Field label={tx('Dirección fiscal')} value={form.address} onChange={(value) => setForm({ ...form, address: value })} />
            <Field label={tx('Ubigeo')} value={form.ubigeo} onChange={(value) => setForm({ ...form, ubigeo: value })} />
            <Field label={tx('Departamento')} value={form.locationDepartment} onChange={(value) => setForm({ ...form, locationDepartment: value })} />
            <Field label={tx('Provincia')} value={form.locationProvince} onChange={(value) => setForm({ ...form, locationProvince: value })} />
            <Field label={tx('Buen contribuyente')} value={form.goodTaxpayer} onChange={(value) => setForm({ ...form, goodTaxpayer: value })} />
          </div>
        </fieldset>
        {savedId ? (
          <label className="mt-6 flex items-center gap-2 text-sm text-navy">
            <input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />
            {tx('Empresa activa')}
          </label>
        ) : null}
        <div className="mt-8 flex justify-end gap-3">
          <button type="button" className="h-11 rounded-lg border border-[#D5DEE8] px-4 text-sm font-semibold" onClick={() => void
  discardDraft().then(onCancel)}>{tx('Cancelar')}</button>
          <button type="submit" className="h-11 rounded-lg bg-tech px-4 text-sm font-semibold text-white disabled:opacity-60" disabled={busy !== null}>{busy === 'save' ? tx('Guardando…') : tx('Guardar empresa')}</button>
        </div>
      </form>
    </Workspace>
  )
}

function fieldsFrom(body: Record<string, unknown>): CompanyFields {
  const text = (key: string) => typeof body[key] === 'string' ? body[key] : ''
  return {
    ...EMPTY,
    code: text('code'),
    legalName: text('legalName'),
    tradeName: text('tradeName'),
    taxId: text('taxId'),
    address: text('address'),
    ubigeo: text('ubigeo'),
    locationDepartment: text('locationDepartment'),
    locationProvince: text('locationProvince'),
    locationDistrict: text('locationDistrict'),
    taxpayerStatus: text('taxpayerStatus'),
    taxpayerCondition: text('taxpayerCondition'),
    taxpayerType: text('taxpayerType'),
    retentionAgent: text('retentionAgent'),
    perceptionAgent: text('perceptionAgent'),
    fuelPerceptionAgent: text('fuelPerceptionAgent'),
    goodTaxpayer: text('goodTaxpayer'),
    isActive: body.isActive !== false,
  }
}

function Field({ label, value, onChange, required = false }: { label: string; value: string; onChange: (value: string) => void; required?: boolean }) {
  return (
    <label className="block text-sm text-navy">{label}
      <input className="mt-1 h-11 w-full rounded-lg border border-[#D5DEE8] px-3 text-sm" required={required} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

function Logo({ id }: { id: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    let objectUrl = ''
    void
  apiClient.getBlob(`/api/v1/companies/${id}/logo`).then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      if (active) setUrl(objectUrl)
    }).catch(() => undefined)
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id])
  return url ? <img src={url} alt="" className="h-full w-full object-contain" /> : <span>{tx('Sin logo')}</span>
}

function messageOf(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : tx('No se pudo completar la operación.')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
