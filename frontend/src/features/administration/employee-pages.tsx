import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { clearFormDraft, readFormDraft, writeFormDraft, type FormDraft } from '../drafts/form-drafts.ts'
import { useSession } from '../session/session.tsx'
import { ModuleNav } from '../shell/module-nav.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { PayrollPayments } from './payroll-payments.tsx'
import { PersonnelDirectory } from './personnel-directory.tsx'
import './personnel-directory.css'
import './personnel-form.css'

interface WeekShift {
  shiftNumber: 1 | 2
  start: string
  end: string
}

interface WeekDay {
  weekday: number
  working: boolean
  lunchStart: string
  lunchEnd: string
  shifts: WeekShift[]
}

interface WeekSchedule {
  days: Array<{ weekday: number; working: boolean; lunchStart: string | null; lunchEnd: string | null; shifts: WeekShift[] }>
}

function blankWeek(): WeekDay[] {
  return [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, working: false, lunchStart: '', lunchEnd: '', shifts: [] }))
}

export interface Employee {
  id: string
  companyId: string
  companyName: string
  userId: string | null
  documentType: string
  documentNumber: string
  firstName: string
  paternalSurname: string
  maternalSurname: string
  birthDate: string | null
  sex: string | null
  personalEmail: string | null
  corporateEmail: string | null
  personalPhone: string | null
  corporatePhone: string | null
  address: string | null
  addressSecondary: string | null
  locationDepartment: string | null
  locationProvince: string | null
  locationDistrict: string | null
  jobTitle: string
  department: string | null
  areaId: string | null
  areaName: string | null
  hasAreaCover?: boolean
  areaCoverUpdatedAt?: string | null
  schedule: WeekSchedule | null
  employmentStartDate: string | null
  employmentType: string | null
  workModality: string | null
  workStartTime: string | null
  workEndTime: string | null
  nightShift: boolean
  salaryAmount: string | null
  salaryCurrency: string | null
  employmentStatus: string
  notes: string | null
  hasPhoto: boolean
  files?: Array<{ id: string; originalName: string }>
  sensitive?: {
    insurance: { coverageType: string; providerName: string | null; policyNumber: string | null } | null
    emergencyContacts: Array<{
      slot: number
      firstName: string
      paternalSurname: string
      maternalSurname: string | null
      relationship: string
      phone: string
      address: string | null
    }>
    bankAccount: {
      bankName: string
      otherBankName: string | null
      accountType: string
      accountNumber: string
      currency: string
      cci: string | null
    } | null
  }
}

interface EmergencyContactForm {
  slot: 1 | 2
  firstName: string
  paternalSurname: string
  maternalSurname: string
  relationship: string
  phone: string
  address: string
}

interface Lookup {
  firstName: string | null
  paternalSurname: string | null
  maternalSurname: string | null
  birthDate: string | null
  sex: string | null
  address: string | null
  locationDepartment: string | null
  locationProvince: string | null
  locationDistrict: string | null
  legalName: string | null
}

type FormState = {
  companyId: string
  userId: string
  documentType: 'DNI' | 'CE'
  documentNumber: string
  firstName: string
  paternalSurname: string
  maternalSurname: string
  birthDate: string
  sex: string
  personalEmail: string
  corporateEmail: string
  personalPhone: string
  corporatePhone: string
  address: string
  addressSecondary: string
  locationDepartment: string
  locationProvince: string
  locationDistrict: string
  jobTitle: string
  department: string
  areaId: string
  days: WeekDay[]
  employmentStartDate: string
  employmentType: string
  workModality: string
  workStartTime: string
  workEndTime: string
  nightShift: boolean
  salaryAmount: string
  salaryCurrency: string
  employmentStatus: string
  notes: string
  insuranceCoverageType: string
  insuranceProviderName: string
  insurancePolicyNumber: string
  emergencyContacts: EmergencyContactForm[]
  bankName: string
  otherBankName: string
  accountType: string
  accountNumber: string
  bankCurrency: string
  cci: string
}

interface PersonnelDraft {
  recordId: string | null
  form: FormState
  removePhoto: boolean
  hasExistingPhoto: boolean
}

const EMPTY: FormState = {
  companyId: '', userId: '', documentType: 'DNI', documentNumber: '', firstName: '', paternalSurname: '', maternalSurname: '',
  birthDate: '', sex: '', personalEmail: '', corporateEmail: '', personalPhone: '', corporatePhone: '', address: '', addressSecondary: '',
  locationDepartment: '', locationProvince: '', locationDistrict: '', jobTitle: '', department: '', areaId: '', days: blankWeek(),
  employmentStartDate: '', employmentType: '', workModality: '', workStartTime: '', workEndTime: '', nightShift: false,
  salaryAmount: '', salaryCurrency: '', employmentStatus: 'ACTIVE', notes: '',
  insuranceCoverageType: '', insuranceProviderName: '', insurancePolicyNumber: '',
  emergencyContacts: [blankEmergencyContact(1), blankEmergencyContact(2)],
  bankName: '', otherBankName: '', accountType: '', accountNumber: '', bankCurrency: '', cci: '',
}

export function PersonnelPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('employees.manage') ?? false
  const [screen, setScreen] = useState<'list' | 'form'>('list')
  const canPayView = Boolean(session?.permissions.includes('employees.compensation.view') || session?.permissions.includes('employees.compensation.manage'))
  const canPayManage = session?.permissions.includes('employees.compensation.manage') ?? false
  const canViewSensitive = Boolean(session?.permissions.includes('employees.sensitive.view') || session?.permissions.includes('employees.sensitive.manage'))
  const canManageSensitive = session?.permissions.includes('employees.sensitive.manage') ?? false
  const [tab, setTab] = useState<'staff' | 'pay'>('staff')
  const [payExport, setPayExport] = useState(0)
  const [payCreate, setPayCreate] = useState(0)
  const [editing, setEditing] = useState<Employee | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [resume, setResume] = useState<FormDraft<PersonnelDraft> | null>(null)
  const restored = useRef(false)
  const userId = session?.user.id

  useEffect(() => {
    if (!userId || restored.current) return
    restored.current = true
    void readFormDraft<PersonnelDraft>(userId, 'personnel-create').then((draft) => {
      if (draft?.fields.form) {
        setResume(draft)
        setEditing(null)
        setScreen('form')
      }
    }).catch(() => undefined)
  }, [userId])

  async function openPersonnel() {
    setEditing(null)
    if (userId) {
      const draft = await readFormDraft<PersonnelDraft>(userId, 'personnel-create').catch(() => null)
      setResume(draft?.fields.form ? draft : null)
    }
    setScreen('form')
  }

  if (screen === 'form' && session) {
    return (
      <EmployeeForm
        sessionCompanies={session.companies}
        userId={session.user.id}
        canPay={session.permissions.includes('employees.compensation.manage') || session.permissions.includes('employees.compensation.view')}
        canViewSensitive={canViewSensitive}
        canManageSensitive={canManageSensitive}
        draftKey={editing ? `personnel-edit:${editing.id}` : 'personnel-create'}
        resume={editing ? null : resume}
        editing={editing}
        onBack={() => setScreen('list')}
        onSaved={async (message) => {
          setResume(null)
          setNotice(message)
          setRevision((current) => current + 1)
          setScreen('list')
        }}
      />
    )
  }

  return (
    <Workspace title="Personal">
      <div className="hisp-staff">
        <div className="page-head">
          <div>
            <div className="eyebrow">Gestión de personas</div>
            <h1>Directorio de personal</h1>
            <p>Administra la información del equipo, sus vínculos laborales y el control de sus pagos.</p>
          </div>
          {tab === 'pay' ? (
            <div className="head-actions">
              <button type="button" className="soft-btn" onClick={() => setPayExport((value) => value + 1)}>↓ Exportar</button>
              {canPayManage ? <button type="button" className="primary" onClick={() => setPayCreate((value) => value + 1)}>＋ Registrar pago</button> : null}
            </div>
          ) : canManage ? <button type="button" className="primary" onClick={() => void openPersonnel()}>+ Agregar personal</button> : null}
        </div>
        {canPayView ? (
          <ModuleNav
            compact
            label="Vistas de personal"
            value={tab}
            accent="#1685b2"
            onChange={setTab}
            items={[
              { id: 'staff', label: 'Gestión de personal' },
              { id: 'pay', label: 'Control de pagos' },
            ]}
          />
        ) : null}
        <div hidden={tab !== 'staff'}>
          <PersonnelDirectory
            embedded
            companies={session?.companies ?? []}
            canManage={canManage}
            canViewSensitive={canViewSensitive}
            notice={notice}
            revision={revision}
            onCreate={() => void openPersonnel()}
            onEdit={(row) => { setEditing(row); setScreen('form') }}
          />
        </div>
        {canPayView ? (
          <div hidden={tab !== 'pay'}>
            <PayrollPayments
              companies={session?.companies ?? []}
              canManage={canPayManage}
              exportTick={payExport}
              createTick={payCreate}
            />
          </div>
        ) : null}
      </div>
    </Workspace>
  )
}

function EmployeeForm({
  sessionCompanies,
  userId,
  draftKey,
  resume,
  canPay,
  canViewSensitive,
  canManageSensitive,
  editing,
  onBack,
  onSaved,
}: {
  sessionCompanies: Array<{ companyId: string; legalName: string }>
  userId: string
  draftKey: string
  resume: FormDraft<PersonnelDraft> | null
  canPay: boolean
  canViewSensitive: boolean
  canManageSensitive: boolean
  editing: Employee | null
  onBack: () => void
  onSaved: (message: string) => Promise<void>
}) {
  const resumed = resume?.fields
  const [form, setForm] = useState<FormState>(() => {
    const base = resumed?.form ?? (editing ? fromEmployee(editing) : { ...EMPTY })
    return {
      ...EMPTY,
      ...base,
      addressSecondary: base.addressSecondary ?? '',
      areaId: base.areaId ?? '',
      days: base.days?.length === 7 ? base.days : blankWeek(),
      emergencyContacts: base.emergencyContacts?.length === 2
        ? base.emergencyContacts
        : [blankEmergencyContact(1), blankEmergencyContact(2)],
    }
  })
  const [savedId, setSavedId] = useState<string | null>(resumed?.recordId ?? editing?.id ?? null)
  const [photo, setPhoto] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [savedFiles, setSavedFiles] = useState<Array<{ id: string; originalName: string }>>(editing?.files ?? [])
  const [removedFileIds, setRemovedFileIds] = useState<string[]>([])
  const [lookup, setLookup] = useState<Lookup | null>(null)
  const [confirmLookup, setConfirmLookup] = useState(false)
  const [lookupNote, setLookupNote] = useState<string | null>(null)
  const [removePhoto, setRemovePhoto] = useState(resumed?.removePhoto ?? false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const keepDraft = useRef(true)
  const lookupPending = useRef(false)
  const [busy, setBusy] = useState<'lookup' | 'save' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempted, setAttempted] = useState(false)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [areas, setAreas] = useState<Array<{ id: string; name: string }>>([])
  const [areaState, setAreaState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [areaReload, setAreaReload] = useState(0)
  const snapshot = useRef({ form, photo: null as File | null, pendingFiles: [] as File[], removePhoto, savedId, hasExistingPhoto: resumed?.hasExistingPhoto ?? editing?.hasPhoto ?? false })
  snapshot.current = { form, photo, pendingFiles, removePhoto, savedId, hasExistingPhoto: resumed?.hasExistingPhoto ?? editing?.hasPhoto ?? false }
  useEffect(() => {
    if (!form.companyId) {
      setAreas([])
      setAreaState('idle')
      return
    }
    let active = true
    setAreaState('loading')
    void apiClient.getJson(`/api/v1/employees/areas?companyId=${encodeURIComponent(form.companyId)}`).then((body) => {
      if (!active) return
      if (!Array.isArray(body)) {
        setAreaState('error')
        return
      }
      const seen = new Set<string>()
      setAreas(body.filter(isArea).filter((area) => {
        if (area.companyId && area.companyId !== form.companyId) return false
        const key = area.name.trim().toLocaleLowerCase('es')
        if (seen.has(key)) return false
        seen.add(key)
        return true
      }))
      setAreaState('ready')
    }).catch(() => {
      if (active) {
        setAreas([])
        setAreaState('error')
      }
    })
    return () => { active = false }
  }, [form.companyId, areaReload])
  useEffect(() => {
    const file = resume?.files.photo
    if (!file) return
    const restoredFile = new File([file.blob], file.name, { type: file.type || 'image/jpeg' })
    setPhoto(restoredFile)
    setPreview(URL.createObjectURL(restoredFile))
    const restoredAttachments = Object.entries(resume?.files ?? {}).flatMap(([key, item]) => key.startsWith('attachment-') ? [new File([item.blob], item.name, { type: item.type })] : [])
    if (restoredAttachments.length) setPendingFiles(restoredAttachments.slice(0, 5))
  }, [resume])
  useEffect(() => {
    const timer = window.setTimeout(() => { void flushPersonnelDraft() }, 300)
    return () => {
      window.clearTimeout(timer)
      void flushPersonnelDraft()
    }
  })

  async function flushPersonnelDraft() {
    if (!keepDraft.current) return
    const current = snapshot.current
    const dirty = Boolean(current.photo || current.pendingFiles.length || current.savedId || current.form.documentNumber || current.form.firstName || current.form.paternalSurname || current.form.jobTitle || current.form.address || current.form.addressSecondary || current.form.salaryAmount || current.form.workStartTime || current.form.notes)
    if (!dirty) return
    const files: FormDraft<PersonnelDraft>['files'] = {}
    if (current.photo) files.photo = { name: current.photo.name, type: current.photo.type, blob: current.photo }
    current.pendingFiles.forEach((item, index) => { files[`attachment-${index}`] = { name: item.name, type: item.type, blob: item } })
    await writeFormDraft(userId, draftKey, {
      updatedAt: Date.now(),
      fields: { recordId: current.savedId, form: current.form, removePhoto: current.removePhoto, hasExistingPhoto: current.hasExistingPhoto },
      files,
    })
  }

  async function discardDraft() {
    keepDraft.current = false
    await clearFormDraft(userId, draftKey)
  }

  useEffect(() => {
    if (!editing?.id) return
    void apiClient.getJson(`/api/v1/employees/${editing.id}/files`).then((body) => {
      if (!Array.isArray(body)) return
      setSavedFiles(body.flatMap((item) => isRecord(item) && typeof item.id === 'string' && typeof item.originalName === 'string' ? [{ id: item.id, originalName: item.originalName }] : []))
    }).catch(() => undefined)
  }, [editing?.id])
  function applyLookup(data: Lookup) {
    setForm((current) => ({
      ...current,
      firstName: data.firstName ?? current.firstName,
      paternalSurname: data.paternalSurname ?? current.paternalSurname,
      maternalSurname: data.maternalSurname ?? current.maternalSurname,
      birthDate: data.birthDate ?? current.birthDate,
      sex: data.sex ?? current.sex,
      address: data.address ?? current.address,
      locationDepartment: data.locationDepartment ?? current.locationDepartment,
      locationProvince: data.locationProvince ?? current.locationProvince,
      locationDistrict: data.locationDistrict ?? current.locationDistrict,
    }))
    setLookup(null)
    setConfirmLookup(false)
    setLookupNote('Se completaron los datos disponibles. Puede corregirlos antes de guardar.')
  }

  async function consult() {
    if (lookupPending.current) return
    const number = form.documentNumber.trim()
    setLookupError(null)
    if (!number) {
      setLookupError('Ingrese el número de documento.')
      return
    }
    if (form.documentType === 'DNI' && !/^\d{8}$/.test(number)) {
      setLookupError('El DNI debe tener 8 dígitos.')
      return
    }
    if (form.documentType === 'CE') {
      setLookupNote('La consulta automática está disponible para DNI. El carné de extranjería se completa manualmente.')
      return
    }
    const hasWritten = form.firstName || form.paternalSurname || form.address
    lookupPending.current = true
    setBusy('lookup')
    setError(null)
    setLookupNote(null)
    try {
      const body = await apiClient.postJson('/api/v1/employees/lookup/dni', { documentNumber: number })
      if (!isLookup(body)) {
        setLookupError('La consulta no devolvió datos utilizables. Puede completar el formulario manualmente.')
        return
      }
      if (hasWritten) {
        setLookup(body)
        setConfirmLookup(true)
      } else {
        applyLookup(body)
      }
    } catch (caught) {
      setLookupError(messageOf(caught))
    } finally {
      lookupPending.current = false
      setBusy(null)
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setAttempted(true)
    const nextErrors = fieldMessages(form, canPay, canManageSensitive)
    const first = Object.values(nextErrors)[0]
    if (first) {
      setError(first)
      return
    }
    setBusy('save')
    setError(null)
    const payload = compact(form, canManageSensitive)
    const existingId = savedId
    try {
      const saved = existingId
        ? await apiClient.patchJson(`/api/v1/employees/${existingId}`, payload)
        : await apiClient.postJson('/api/v1/employees', payload)
      const id = isRecord(saved) && typeof saved.id === 'string' ? saved.id : existingId
      if (id) {
        setSavedId(id)
      }
      if (photo && id) {
        const data = new FormData()
        data.append('photo', photo)
        await apiClient.postForm(`/api/v1/employees/${id}/photo`, data)
      } else if (removePhoto && id) {
        await apiClient.deleteJson(`/api/v1/employees/${id}/photo`)
      }
      if (id) {
        for (const fileId of removedFileIds) await apiClient.deleteJson(`/api/v1/employees/${id}/files/${fileId}`)
        for (const file of pendingFiles) {
          const data = new FormData()
          data.append('file', file)
          await apiClient.postForm(`/api/v1/employees/${id}/files`, data)
        }
      }
      await discardDraft()
      await onSaved(existingId ? 'El registro de personal se actualizó.' : 'El personal quedó registrado.')
    } catch (caught) {
      setError(messageOf(caught))
      setBusy(null)
    }
  }

  function updateEmergencyContact(index: number, patch: Partial<EmergencyContactForm>) {
    setForm((current) => ({
      ...current,
      emergencyContacts: current.emergencyContacts.map((contact, item) => item === index ? { ...contact, ...patch } : contact),
    }))
  }

  function updateDay(weekday: number, patch: Partial<WeekDay>) {
    setForm((current) => ({ ...current, days: current.days.map((day) => day.weekday === weekday ? { ...day, ...patch } : day) }))
  }

  function updateShift(weekday: number, shiftNumber: number, patch: Partial<WeekShift>) {
    setForm((current) => ({
      ...current,
      days: current.days.map((day) => {
        if (day.weekday !== weekday) return day
        const exists = day.shifts.some((shift) => shift.shiftNumber === shiftNumber)
        const shifts = exists
          ? day.shifts.map((shift) => shift.shiftNumber === shiftNumber ? { ...shift, ...patch } : shift)
          : [...day.shifts, { shiftNumber: shiftNumber === 2 ? 2 as const : 1 as const, start: '', end: '', ...patch }]
        return { ...day, shifts }
      }),
    }))
  }

  function removeSecondShift(weekday: number) {
    const day = form.days.find((item) => item.weekday === weekday)
    const extra = day?.shifts.find((shift) => shift.shiftNumber === 2)
    if (!extra) return
    if ((extra.start || extra.end) && !window.confirm(`¿Eliminar el segundo turno del ${(WEEKDAY[weekday] ?? 'día').toLowerCase()}? Se descartarán las horas ingresadas en ese turno.`)) return
    setForm((current) => ({
      ...current,
      days: current.days.map((item) => item.weekday === weekday ? { ...item, shifts: item.shifts.filter((shift) => shift.shiftNumber !== 2) } : item),
    }))
    setError(null)
  }

  function chooseFiles(list: FileList | null) {
    if (!list) return
    const incoming = Array.from(list)
    const kept = savedFiles.filter((file) => !removedFileIds.includes(file.id)).length
    if (kept + pendingFiles.length + incoming.length > 5) {
      setError('Cada registro admite como máximo 5 archivos adjuntos.')
      return
    }
    const invalid = incoming.find((file) => file.size > 10 * 1024 * 1024)
    if (invalid) {
      setError('Cada archivo adjunto debe pesar como máximo 10 MB.')
      return
    }
    setError(null)
    setPendingFiles((current) => [...current, ...incoming])
  }

  function choosePhoto(file: File | null) {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('La fotografía debe ser JPEG, PNG o WebP de hasta 5 MB.')
      return
    }
    setError(null)
    setPhoto(file)
    setRemovePhoto(false)
    setPreview(URL.createObjectURL(file))
  }

  function clearForm() {
    const base = editing ? fromEmployee(editing) : { ...EMPTY, days: blankWeek() }
    setForm({ ...base, days: base.days.length === 7 ? base.days : blankWeek() })
    setPhoto(null)
    setPreview(null)
    setPendingFiles([])
    setRemovedFileIds([])
    setRemovePhoto(false)
    setLookup(null)
    setConfirmLookup(false)
    setLookupNote(null)
    setLookupError(null)
    setError(null)
    setAttempted(false)
    setTouched({})
    keepDraft.current = true
    void clearFormDraft(userId, draftKey)
  }

  function mark(key: string) {
    setTouched((current) => ({ ...current, [key]: true }))
  }

  const progress = registrationProgress(form)
  const liveErrors = fieldMessages(form, canPay, canManageSensitive)
  const ready = progress.percent === 100 && Object.keys(liveErrors).length === 0 && busy === null
  const progressStatus = progress.percent === 100 ? 'Ficha lista para registrar' : progress.percent === 0 ? 'Preparando ficha' : 'Registro en preparación'
  const litSteps = Math.ceil((progress.percent / 100) * 6)
  const sensitiveTouched = Object.keys(touched).some((key) => /^(insurance|contact-|bank|otherBankName|accountType|accountNumber|bankCurrency|cci)/.test(key))
  function shown(key: string) {
    return attempted || touched[key] || (sensitiveTouched && /^(insurance|contact-|bank|otherBankName|accountType|accountNumber|bankCurrency|cci)/.test(key)) ? liveErrors[key] : undefined
  }
  const identityNotice = lookupNote ?? (form.documentType === 'CE'
    ? 'La consulta automática está disponible para DNI. El carné de extranjería se completa manualmente.'
    : null)

  return (
    <Workspace title={editing ? 'Editar personal' : 'Registrar personal'}>
      <div className="hisp-staff-form">
      <button type="button" className="back" onClick={onBack}>← Volver al directorio de personal</button>
      <div className="pagehead">
        <div>
          <div className="eyebrow">Gestión de personas</div>
          <h1>{editing ? 'Editar personal' : 'Registrar personal'}</h1>
          <p>{editing ? 'Actualiza la ficha personal y laboral del trabajador.' : 'Completa la ficha personal y laboral del trabajador.'}</p>
          {resume ? <p className="draft-note">Borrador guardado {new Date(resume.updatedAt).toLocaleString('es-PE', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</p> : null}
        </div>
        <div className="progressbox" aria-live="polite">
          <div className="progress-layout">
            <div className="progress-head">
              <span className="progress-icon" aria-hidden="true">✓</span>
              <div>
                <div className="progress-label">Avance del registro</div>
                <div className="progress-caption">Completa los datos requeridos para habilitar el registro.</div>
              </div>
            </div>
            <div className="progress-track-wrap">
              <div className="progress-meta"><span>{progressStatus}</span><strong>{progress.done} de {progress.total} campos obligatorios</strong></div>
              <div className="progressline"><span style={{ width: `${progress.percent}%` }} /></div>
              <div className="progress-steps" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((step) => <i key={step} className={step < litSteps ? 'done' : undefined} />)}</div>
            </div>
            <div><div className="progress-value">{progress.percent}%</div><div className="progress-status">Completado</div></div>
          </div>
        </div>
      </div>
      <form className="form-shell" onSubmit={(event) => void save(event)}>
        {error ? <p className="alert" role="alert">{error}</p> : null}
        <div className="form-content">
        <section className="section-card">
          <div className="section-title"><span className="num">01</span><div><h2>Identificación personal</h2><p>Fotografía e identidad del trabajador.</p></div><div className="line" /></div>
          <div className="identity-layout">
            <div className="photo-panel">
              <div className="photo-preview">
                {preview ? <img src={preview} alt="Vista previa de fotografía" /> : !removePhoto && savedId && (editing?.hasPhoto || resumed?.hasExistingPhoto) ? <Portrait id={savedId} label="Fotografía del personal" hasPhoto large /> : (
                  <svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true"><circle cx="12" cy="8" r="3.5" /><path d="M4.5 20c.8-4 3.2-6 7.5-6s6.7 2 7.5 6" /></svg>
                )}
              </div>
              <strong>Fotografía del personal</strong>
              <small>JPG, PNG o WebP · Máximo 5 MB</small>
              <label className="upload">＋ Seleccionar fotografía
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => choosePhoto(event.target.files?.[0] ?? null)} />
              </label>
              {preview || (!removePhoto && (editing?.hasPhoto || resumed?.hasExistingPhoto)) ? <button type="button" className="quiet" onClick={() => { setPhoto(null); setPreview(null); setRemovePhoto(true) }}>Quitar fotografía</button> : null}
              <div className="hint">La imagen se almacenará en el servidor y se asociará a la ficha del trabajador.</div>
            </div>
            <div className="identity-details">
              <div className="subheading">Consulta de identidad</div>
              <div className="doc-row">
                <Field label="Tipo de documento" mark="Obligatorio" value={form.documentType} kind="select" onBlur={() => mark('document')} onChange={(value) => { setLookupError(null); setLookupNote(null); setForm({ ...form, documentType: value as 'DNI' | 'CE', documentNumber: '' }) }} options={[{ value: 'DNI', label: 'DNI' }, { value: 'CE', label: 'Carné de extranjería' }]} />
                <Field label="Número de documento" mark="Obligatorio" value={form.documentNumber} placeholder="Ingrese el número" inputMode={form.documentType === 'DNI' ? 'numeric' : 'text'} onBlur={() => mark('document')} message={lookupError ?? shown('document')} onChange={(value) => { setLookupError(null); setForm({ ...form, documentNumber: form.documentType === 'DNI' ? value.replace(/\D/g, '').slice(0, 8) : value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) }) }} />
                <button type="button" className="btn" disabled={busy !== null} onClick={() => void consult()}>{busy === 'lookup' ? 'Consultando…' : form.documentType === 'DNI' ? 'Consultar RENIEC' : 'Validar documento'}</button>
              </div>
              {identityNotice ? <div className={`notice${lookupNote?.startsWith('Se completaron') ? ' ok' : lookupNote ? ' warn' : ''}`}>{identityNotice}</div> : null}
              {confirmLookup && lookup ? (
                <div className="confirm">
                  <button type="button" className="btn primary" onClick={() => applyLookup(lookup)}>Actualizar datos</button>
                  <button type="button" className="btn" onClick={() => setConfirmLookup(false)}>Conservar lo escrito</button>
                </div>
              ) : null}
              <div className="subheading spaced">Datos de identidad</div>
              <div className="grid">
                <Field label="Nombres" mark="Obligatorio" value={form.firstName} placeholder="Nombres" onBlur={() => mark('firstName')} message={shown('firstName')} onChange={(value) => setForm({ ...form, firstName: value })} />
                <Field label="Apellido paterno" mark="Obligatorio" value={form.paternalSurname} placeholder="Apellido paterno" onBlur={() => mark('paternalSurname')} message={shown('paternalSurname')} onChange={(value) => setForm({ ...form, paternalSurname: value })} />
                <Field label="Apellido materno" value={form.maternalSurname} placeholder="Apellido materno" onBlur={() => mark('maternalSurname')} message={shown('maternalSurname')} onChange={(value) => setForm({ ...form, maternalSurname: value })} />
                <Field label="Fecha de nacimiento" type="date" value={form.birthDate} onBlur={() => mark('birthDate')} message={shown('birthDate')} onChange={(value) => setForm({ ...form, birthDate: value })} />
                <Field label="Sexo" kind="select" value={form.sex} onChange={(value) => setForm({ ...form, sex: value })} options={[{ value: '', label: 'No especificado' }, { value: 'M', label: 'Masculino' }, { value: 'F', label: 'Femenino' }]} />
              </div>
            </div>
          </div>
        </section>
        <section className="section-card">
          <div className="section-title"><span className="num">02</span><div><h2>Información de contacto</h2><p>Medios de contacto y domicilio del trabajador.</p></div><div className="line" /></div>
          <div className="grid">
            <Field label="Correo personal" type="email" value={form.personalEmail} placeholder="nombre@correo.com" onBlur={() => { mark('personalEmail'); setForm((current) => ({ ...current, personalEmail: current.personalEmail.trim().toLowerCase() })) }} message={shown('personalEmail')} onChange={(value) => setForm({ ...form, personalEmail: value })} />
            <Field label="Correo corporativo" type="email" value={form.corporateEmail} placeholder="nombre@empresa.com" onBlur={() => { mark('corporateEmail'); setForm((current) => ({ ...current, corporateEmail: current.corporateEmail.trim().toLowerCase() })) }} message={shown('corporateEmail')} onChange={(value) => setForm({ ...form, corporateEmail: value })} />
            <Field label="Teléfono personal" value={form.personalPhone} placeholder="9 dígitos" inputMode="numeric" onBlur={() => mark('personalPhone')} message={shown('personalPhone')} onChange={(value) => setForm({ ...form, personalPhone: value.replace(/\D/g, '').slice(0, 9) })} />
            <Field label="Teléfono corporativo" value={form.corporatePhone} placeholder="9 dígitos" inputMode="numeric" onBlur={() => mark('corporatePhone')} message={shown('corporatePhone')} onChange={(value) => setForm({ ...form, corporatePhone: value.replace(/\D/g, '').slice(0, 9) })} />
            <Field label="Departamento" value={form.locationDepartment} placeholder="Departamento" onChange={(value) => setForm({ ...form, locationDepartment: value })} />
            <Field label="Provincia" value={form.locationProvince} placeholder="Provincia" onChange={(value) => setForm({ ...form, locationProvince: value })} />
            <Field label="Distrito" value={form.locationDistrict} placeholder="Distrito" onChange={(value) => setForm({ ...form, locationDistrict: value })} />
            <Field label="Dirección" value={form.address} placeholder="Dirección domiciliaria" onChange={(value) => setForm({ ...form, address: value })} />
            <Field label="Dirección 2" value={form.addressSecondary} placeholder="Dirección real si difiere de RENIEC" onChange={(value) => setForm({ ...form, addressSecondary: value })} />
          </div>
        </section>
        {canViewSensitive ? (
          <>
            <section className="section-card">
              <div className="section-title"><span className="num">03</span><div><h2>Seguro y afiliación</h2><p>Información de cobertura y entidad aseguradora.</p></div><div className="line" /></div>
              <div className="grid three">
                <Field label="Tipo de seguro" kind="select" value={form.insuranceCoverageType} disabled={!canManageSensitive} onBlur={() => mark('insuranceCoverageType')} onChange={(value) => setForm((current) => ({ ...current, insuranceCoverageType: value, insuranceProviderName: ['EPS', 'PRIVATE', 'SCTR', 'OTHER'].includes(value) ? current.insuranceProviderName : '', insurancePolicyNumber: value === 'NONE' ? '' : current.insurancePolicyNumber }))} options={[
                  { value: '', label: 'Sin definir' }, { value: 'ESSALUD', label: 'EsSalud' }, { value: 'SIS', label: 'SIS' }, { value: 'EPS', label: 'EPS' },
                  { value: 'PRIVATE', label: 'Seguro privado' }, { value: 'SCTR', label: 'SCTR' }, { value: 'OTHER', label: 'Otro' }, { value: 'NONE', label: 'No cuenta con seguro' },
                ]} />
                {['EPS', 'PRIVATE', 'SCTR', 'OTHER'].includes(form.insuranceCoverageType) ? (
                  <Field label={form.insuranceCoverageType === 'OTHER' ? 'Especificar entidad aseguradora' : 'Entidad aseguradora'} value={form.insuranceProviderName} disabled={!canManageSensitive} onBlur={() => mark('insuranceProviderName')} message={shown('insuranceProviderName')} onChange={(value) => setForm({ ...form, insuranceProviderName: value })} />
                ) : null}
                {form.insuranceCoverageType && form.insuranceCoverageType !== 'NONE' ? (
                  <Field label="Número de póliza o afiliación" value={form.insurancePolicyNumber} disabled={!canManageSensitive} onChange={(value) => setForm({ ...form, insurancePolicyNumber: value })} />
                ) : null}
              </div>
            </section>
            <section className="section-card">
              <div className="section-title"><span className="num">04</span><div><h2>Contactos de emergencia</h2><p>Registra los dos contactos autorizados por separado.</p></div><div className="line" /></div>
              <div className="grid">
                {form.emergencyContacts.map((contact, index) => (
                  <div className="attach-box" key={contact.slot}>
                    <div className="subheading">Contacto {contact.slot}</div>
                    <div className="grid">
                      <Field label="Nombres" value={contact.firstName} disabled={!canManageSensitive} onBlur={() => mark(`contact-${index}-firstName`)} message={shown(`contact-${index}-firstName`)} onChange={(value) => updateEmergencyContact(index, { firstName: value })} />
                      <Field label="Apellido paterno" value={contact.paternalSurname} disabled={!canManageSensitive} onBlur={() => mark(`contact-${index}-paternalSurname`)} message={shown(`contact-${index}-paternalSurname`)} onChange={(value) => updateEmergencyContact(index, { paternalSurname: value })} />
                      <Field label="Apellido materno" value={contact.maternalSurname} disabled={!canManageSensitive} onChange={(value) => updateEmergencyContact(index, { maternalSurname: value })} />
                      <Field label="Parentesco" kind="select" value={contact.relationship} disabled={!canManageSensitive} onBlur={() => mark(`contact-${index}-relationship`)} message={shown(`contact-${index}-relationship`)} onChange={(value) => updateEmergencyContact(index, { relationship: value })} options={[
                        { value: '', label: 'Seleccionar parentesco' }, { value: 'FATHER', label: 'Padre' }, { value: 'MOTHER', label: 'Madre' }, { value: 'SPOUSE', label: 'Cónyuge' },
                        { value: 'SIBLING', label: 'Hermano/a' }, { value: 'CHILD', label: 'Hijo/a' }, { value: 'RELATIVE', label: 'Familiar' }, { value: 'FRIEND', label: 'Amigo/a' }, { value: 'OTHER', label: 'Otro' },
                      ]} />
                      <Field label="Teléfono" type="tel" inputMode="numeric" value={contact.phone} disabled={!canManageSensitive} onBlur={() => mark(`contact-${index}-phone`)} message={shown(`contact-${index}-phone`)} onChange={(value) => updateEmergencyContact(index, { phone: value.replace(/[^\d+]/g, '').slice(0, 20) })} />
                      <Field label="Dirección o referencia" value={contact.address} disabled={!canManageSensitive} onChange={(value) => updateEmergencyContact(index, { address: value })} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="section-card">
              <div className="section-title"><span className="num">05</span><div><h2>Datos bancarios</h2><p>Cuenta para el pago de remuneraciones y transferencias.</p></div><div className="line" /></div>
              <div className="grid three">
                <Field label="Entidad bancaria" kind="select" value={form.bankName} disabled={!canManageSensitive} onBlur={() => mark('bankName')} message={shown('bankName')} onChange={(value) => setForm({ ...form, bankName: value, otherBankName: value === 'OTHER' ? form.otherBankName : '' })} options={[
                  { value: '', label: 'Sin definir' }, { value: 'BCP', label: 'Banco de Crédito del Perú (BCP)' }, { value: 'BBVA', label: 'BBVA Perú' },
                  { value: 'SCOTIABANK', label: 'Scotiabank Perú' }, { value: 'INTERBANK', label: 'Interbank' }, { value: 'BANBIF', label: 'BanBif' },
                  { value: 'PICHINCHA', label: 'Banco Pichincha' }, { value: 'GNB', label: 'Banco GNB Perú' }, { value: 'FALABELLA', label: 'Banco Falabella' },
                  { value: 'RIPLEY', label: 'Banco Ripley' }, { value: 'COMERCIO', label: 'Banco de Comercio' }, { value: 'NACION', label: 'Banco de la Nación' },
                  { value: 'CAJA_AREQUIPA', label: 'Caja Arequipa' }, { value: 'CAJA_HUANCAYO', label: 'Caja Huancayo' }, { value: 'CAJA_PIURA', label: 'Caja Piura' },
                  { value: 'CAJA_CUSCO', label: 'Caja Cusco' }, { value: 'CAJA_TRUJILLO', label: 'Caja Trujillo' }, { value: 'OTHER', label: 'Otra entidad' },
                ]} />
                {form.bankName === 'OTHER' ? <Field label="Especificar entidad bancaria" value={form.otherBankName} disabled={!canManageSensitive} message={shown('otherBankName')} onChange={(value) => setForm({ ...form, otherBankName: value })} /> : null}
                <Field label="Tipo de cuenta" kind="select" value={form.accountType} disabled={!canManageSensitive} onBlur={() => mark('accountType')} message={shown('accountType')} onChange={(value) => setForm({ ...form, accountType: value })} options={[{ value: '', label: 'Sin definir' }, { value: 'SAVINGS', label: 'Ahorros' }, { value: 'CHECKING', label: 'Corriente' }]} />
                <Field label="Número de cuenta" inputMode="numeric" value={form.accountNumber} disabled={!canManageSensitive} onBlur={() => mark('accountNumber')} message={shown('accountNumber')} onChange={(value) => setForm({ ...form, accountNumber: value.replace(/\D/g, '').slice(0, 40) })} />
                <Field label="Moneda" kind="select" value={form.bankCurrency} disabled={!canManageSensitive} onBlur={() => mark('bankCurrency')} message={shown('bankCurrency')} onChange={(value) => setForm({ ...form, bankCurrency: value })} options={[{ value: '', label: 'Sin definir' }, { value: 'PEN', label: 'Soles (PEN)' }, { value: 'USD', label: 'Dólares (USD)' }]} />
                <Field label="CCI (20 dígitos)" inputMode="numeric" value={form.cci} disabled={!canManageSensitive} onBlur={() => mark('cci')} message={shown('cci')} onChange={(value) => setForm({ ...form, cci: value.replace(/\D/g, '').slice(0, 20) })} />
              </div>
            </section>
          </>
        ) : null}
        <section className="section-card">
          <div className="section-title"><span className="num">06</span><div><h2>Información laboral</h2><p>Empresa, puesto, vínculo y situación laboral.</p></div><div className="line" /></div>
          <div className="grid three">
            <Field label="Empresa" mark="Obligatorio" kind="select" value={form.companyId} onBlur={() => mark('company')} message={shown('company')} onChange={(value) => { if (value !== form.companyId) { setAreas([]); setForm({ ...form, companyId: value, areaId: '' }) } }} options={[{ value: '', label: 'Seleccionar empresa' }, ...sessionCompanies.map((company) => ({ value: company.companyId, label: company.legalName }))]} />
            <Field label="Cargo" mark="Obligatorio" value={form.jobTitle} placeholder="Ej. Técnico de instalaciones" onBlur={() => mark('jobTitle')} message={shown('jobTitle')} onChange={(value) => setForm({ ...form, jobTitle: value })} />
            <Field label="Área" kind="select" value={form.areaId} disabled={!form.companyId || areaState === 'loading'} onChange={(value) => setForm((current) => ({ ...current, areaId: value }))} options={[
              { value: '', label: !form.companyId ? 'Seleccione una empresa' : areaState === 'loading' ? 'Cargando áreas…' : 'Sin área' },
              ...areas.map((area) => ({ value: area.id, label: area.name })),
              ...(form.areaId && !areas.some((area) => area.id === form.areaId) ? [{ value: form.areaId, label: editing?.areaId === form.areaId && editing.areaName ? editing.areaName : 'Área no disponible' }] : []),
            ]} />
            <Field label="Fecha de ingreso" type="date" value={form.employmentStartDate} onChange={(value) => setForm({ ...form, employmentStartDate: value })} />
            <Field label="Tipo de vínculo laboral" kind="select" value={form.employmentType} onChange={(value) => setForm({ ...form, employmentType: value })} options={[{ value: '', label: 'Sin definir' }, { value: 'PLANILLA', label: 'Planilla' }, { value: 'CONTRATO', label: 'Contrato' }, { value: 'PRACTICAS', label: 'Prácticas' }]} />
            <Field label="Modalidad de trabajo" kind="select" value={form.workModality} onChange={(value) => setForm({ ...form, workModality: value })} options={[{ value: '', label: 'Sin definir' }, { value: 'PRESENCIAL', label: 'Presencial' }, { value: 'REMOTO', label: 'Remoto' }, { value: 'HIBRIDO', label: 'Híbrido' }]} />
            <Field label="Estado laboral" kind="select" value={form.employmentStatus} onChange={(value) => setForm({ ...form, employmentStatus: value })} options={[{ value: 'ACTIVE', label: 'Activo' }, { value: 'SUSPENDED', label: 'Suspendido' }, { value: 'INACTIVE', label: 'Inactivo' }, { value: 'TERMINATED', label: 'Cesado' }]} />
          </div>
          {areaState === 'error' ? <p className="error" role="alert">No se pudieron cargar las áreas. <button type="button" className="shift-link" onClick={() => setAreaReload((value) => value + 1)}>Reintentar</button></p> : null}
          {areaState === 'ready' && areas.length === 0 ? <p className="hint" role="status">La empresa seleccionada no tiene áreas activas registradas.</p> : null}
        </section>
        {canPay ? (
          <section className="section-card">
            <div className="section-title"><span className="num">07</span><div><h2>Remuneración</h2><p>Registro de remuneración y moneda.</p></div><div className="line" /></div>
            <div className="grid pay">
              <Field label="Monto del sueldo" value={form.salaryAmount} placeholder="0.00" inputMode="decimal" onBlur={() => mark('salary')} message={shown('salary')} onChange={(value) => setForm({ ...form, salaryAmount: value })} />
              <Field label="Moneda" kind="select" value={form.salaryCurrency} onChange={(value) => setForm({ ...form, salaryCurrency: value })} options={[{ value: '', label: 'Sin definir' }, { value: 'PEN', label: 'PEN – Soles' }, { value: 'USD', label: 'USD – Dólares' }]} />
            </div>
          </section>
        ) : null}
        <section className="section-card">
          <div className="section-title"><span className="num">08</span><div><h2>Horario de trabajo</h2><p>Configura los días laborables y las horas correspondientes.</p></div><div className="line" /></div>
          <div className="schedule">
            {form.days.map((day) => {
              const primary = day.shifts.find((shift) => shift.shiftNumber === 1) ?? { shiftNumber: 1 as const, start: '', end: '' }
              const extra = day.shifts.find((shift) => shift.shiftNumber === 2)
              return (
                <div key={day.weekday} className={`day${day.working ? '' : ' off'}`}>
                  <div className="daytop">
                    <span>{WEEKDAY[day.weekday]}</span>
                    <label className="switchrow">
                      <input type="checkbox" checked={day.working} aria-label={`Día laborable ${WEEKDAY[day.weekday]}`} onChange={() => updateDay(day.weekday, { working: !day.working, shifts: day.shifts.length ? day.shifts : [{ shiftNumber: 1, start: '', end: '' }] })} />
                      Laborable
                    </label>
                  </div>
                  <div className="times">
                    <div className="field"><label htmlFor={`entrada-${day.weekday}`}>Entrada</label><input id={`entrada-${day.weekday}`} type="time" value={primary.start} disabled={!day.working} onChange={(event) => updateShift(day.weekday, 1, { start: event.target.value })} /></div>
                    <div className="field" style={{ marginTop: 7 }}><label htmlFor={`salida-${day.weekday}`}>Salida</label><input id={`salida-${day.weekday}`} type="time" value={primary.end} disabled={!day.working} onChange={(event) => updateShift(day.weekday, 1, { end: event.target.value })} /></div>
                    {extra ? (
                      <>
                        <div className="field" style={{ marginTop: 7 }}><label htmlFor={`segunda-entrada-${day.weekday}`}>Segunda entrada</label><input id={`segunda-entrada-${day.weekday}`} type="time" value={extra.start} disabled={!day.working} onChange={(event) => updateShift(day.weekday, 2, { start: event.target.value })} /></div>
                        <div className="field" style={{ marginTop: 7 }}><label htmlFor={`segunda-salida-${day.weekday}`}>Segunda salida</label><input id={`segunda-salida-${day.weekday}`} type="time" value={extra.end} disabled={!day.working} onChange={(event) => updateShift(day.weekday, 2, { end: event.target.value })} /></div>
                      </>
                    ) : null}
                  </div>
                  {extra ? <button type="button" className="shift-remove" disabled={busy === 'save'} aria-label={`Eliminar segundo turno del ${(WEEKDAY[day.weekday] ?? 'día').toLowerCase()}`} onClick={() => removeSecondShift(day.weekday)}>Eliminar segundo turno</button> : null}
                  {day.working && !extra ? <button type="button" className="shift-link" onClick={() => updateDay(day.weekday, { shifts: [...(day.shifts.length ? day.shifts : [primary]), { shiftNumber: 2, start: '', end: '' }] })}>Agregar segundo turno</button> : null}
                  {shown(`day-${day.weekday}`) ? <span className="error">{shown(`day-${day.weekday}`)}</span> : null}
                </div>
              )
            })}
          </div>
        </section>
        <section className="section-card">
          <div className="section-title"><span className="num">09</span><div><h2>Información complementaria</h2><p>Observaciones y archivos adjuntos del trabajador.</p></div><div className="line" /></div>
          <div className="grid">
            <Field label="Observaciones" kind="textarea" value={form.notes} placeholder="Anotaciones adicionales sobre el trabajador..." onChange={(value) => setForm({ ...form, notes: value })} />
            <div className="attach-box">
              <div className="subheading">Adjuntar archivos</div>
              <p className="hint">Hasta 5 archivos por registro. PDF, imagen, Word, Excel o ZIP. Puede quitarlos antes de guardar.</p>
              <label className="upload">＋ Seleccionar archivos
                <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.zip" onChange={(event) => chooseFiles(event.target.files)} />
              </label>
              <ul className="attach-list">
                {savedFiles.filter((file) => !removedFileIds.includes(file.id)).map((file) => (
                  <li key={file.id}><span>{file.originalName}</span><button type="button" className="quiet" onClick={() => setRemovedFileIds((current) => [...current, file.id])}>Eliminar</button></li>
                ))}
                {pendingFiles.map((file, index) => (
                  <li key={`${file.name}-${index}`}><span>{file.name}</span><button type="button" className="quiet" onClick={() => setPendingFiles((current) => current.filter((_, item) => item !== index))}>Eliminar</button></li>
                ))}
              </ul>
            </div>
          </div>
        </section>
        </div>
        <div className="footer">
          <small>Los campos obligatorios están identificados. Revisa la información antes de registrar.</small>
          <div className="actions">
            <button type="button" className="btn" onClick={clearForm}>Limpiar formulario</button>
            <button type="submit" className="btn primary" disabled={!ready}>{busy === 'save' ? 'Guardando…' : editing ? 'Guardar cambios' : 'Registrar personal →'}</button>
          </div>
        </div>
      </form>
      </div>
    </Workspace>
  )
}

function Field({ label, value, onChange, mark: hint, type = 'text', placeholder, message, onBlur, inputMode, kind = 'text', options = [], disabled = false }: {
  label: string
  value: string
  onChange: (value: string) => void
  mark?: string
  type?: string
  placeholder?: string
  message?: string
  onBlur?: () => void
  inputMode?: 'text' | 'numeric' | 'decimal'
  kind?: 'text' | 'select' | 'textarea'
  options?: Array<{ value: string; label: string }>
  disabled?: boolean
}) {
  const id = useId()
  const described = message ? `${id}-error` : undefined
  return (
    <div className={`field${message ? ' invalid' : ''}`}>
      <label htmlFor={id}>{label}{hint ? <em>{hint}</em> : null}</label>
      {kind === 'select' ? (
        <select id={id} aria-describedby={described} disabled={disabled} value={value} onBlur={onBlur} onChange={(event) => onChange(event.target.value)}>
          {options.map((option) => <option key={option.value || 'empty'} value={option.value}>{option.label}</option>)}
        </select>
      ) : kind === 'textarea' ? (
        <textarea id={id} aria-describedby={described} placeholder={placeholder} value={value} onBlur={onBlur} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input id={id} aria-describedby={described} type={type} inputMode={inputMode} placeholder={placeholder} value={value} disabled={disabled} onBlur={onBlur} onChange={(event) => onChange(event.target.value)} />
      )}
      {message ? <span id={described} className="error">{message}</span> : null}
    </div>
  )
}
function Portrait({ id, label, hasPhoto, large = false }: { id: string; label: string; hasPhoto: boolean; large?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!hasPhoto) return
    let active = true
    let objectUrl = ''
    void apiClient.getBlob(`/api/v1/employees/${id}/photo`).then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      if (active) setUrl(objectUrl)
    }).catch(() => undefined)
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [hasPhoto, id])
  const initials = label.split(' ').slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase()
  const size = large ? 'h-full w-full object-cover' : 'h-10 w-10 rounded-full object-cover'
  return url
    ? <img src={url} alt="" className={size} />
    : <span className={`flex items-center justify-center bg-[#E7F1FA] font-semibold text-tech ${large ? 'h-full w-full' : 'h-10 w-10 rounded-full text-xs'}`} aria-label={label}>{initials || 'P'}</span>
}

function fromEmployee(row: Employee): FormState {
  return {
    ...EMPTY,
    companyId: row.companyId,
    userId: row.userId ?? '',
    documentType: row.documentType === 'CE' ? 'CE' : 'DNI',
    documentNumber: row.documentNumber,
    firstName: row.firstName,
    paternalSurname: row.paternalSurname,
    maternalSurname: row.maternalSurname,
    birthDate: row.birthDate ?? '',
    sex: row.sex ?? '',
    personalEmail: row.personalEmail ?? '',
    corporateEmail: row.corporateEmail ?? '',
    personalPhone: row.personalPhone ?? '',
    corporatePhone: row.corporatePhone ?? '',
    address: row.address ?? '',
    addressSecondary: row.addressSecondary ?? '',
    locationDepartment: row.locationDepartment ?? '',
    locationProvince: row.locationProvince ?? '',
    locationDistrict: row.locationDistrict ?? '',
    jobTitle: row.jobTitle,
    department: row.department ?? '',
    areaId: row.areaId ?? '',
    days: daysFrom(row.schedule),
    employmentStartDate: row.employmentStartDate ?? '',
    employmentType: row.employmentType ?? '',
    workModality: row.workModality ?? '',
    workStartTime: row.workStartTime ?? '',
    workEndTime: row.workEndTime ?? '',
    nightShift: row.nightShift,
    salaryAmount: row.salaryAmount ?? '',
    salaryCurrency: row.salaryCurrency ?? '',
    employmentStatus: row.employmentStatus,
    notes: row.notes ?? '',
    insuranceCoverageType: row.sensitive?.insurance?.coverageType ?? '',
    insuranceProviderName: row.sensitive?.insurance?.providerName ?? '',
    insurancePolicyNumber: row.sensitive?.insurance?.policyNumber ?? '',
    emergencyContacts: [1, 2].map((slot) => {
      const contact = row.sensitive?.emergencyContacts.find((item) => item.slot === slot)
      return contact ? {
        slot: slot as 1 | 2,
        firstName: contact.firstName,
        paternalSurname: contact.paternalSurname,
        maternalSurname: contact.maternalSurname ?? '',
        relationship: contact.relationship,
        phone: contact.phone,
        address: contact.address ?? '',
      } : blankEmergencyContact(slot as 1 | 2)
    }),
    bankName: row.sensitive?.bankAccount?.bankName ?? '',
    otherBankName: row.sensitive?.bankAccount?.otherBankName ?? '',
    accountType: row.sensitive?.bankAccount?.accountType ?? '',
    accountNumber: row.sensitive?.bankAccount?.accountNumber ?? '',
    bankCurrency: row.sensitive?.bankAccount?.currency ?? '',
    cci: row.sensitive?.bankAccount?.cci ?? '',
  }
}

function compact(form: FormState, includeSensitive: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    companyId: form.companyId,
    documentType: form.documentType,
    documentNumber: form.documentNumber.trim(),
    firstName: form.firstName.trim(),
    paternalSurname: form.paternalSurname.trim(),
    maternalSurname: form.maternalSurname.trim(),
    jobTitle: form.jobTitle.trim(),
    employmentStatus: form.employmentStatus,
  }
  const optional: Array<keyof FormState> = ['birthDate', 'sex', 'personalEmail', 'corporateEmail', 'personalPhone', 'corporatePhone', 'address', 'addressSecondary', 'locationDepartment', 'locationProvince', 'locationDistrict', 'employmentStartDate', 'employmentType', 'workModality', 'salaryAmount', 'salaryCurrency', 'notes']
  for (const key of optional) {
    const value = form[key]
    if (typeof value === 'string' && value.trim()) payload[key] = value.trim()
  }
  payload.areaId = form.areaId || null
  payload.schedule = {
    days: form.days.map((day) => ({
      weekday: day.weekday,
      working: day.working,
      lunchStart: day.lunchStart || null,
      lunchEnd: day.lunchEnd || null,
      shifts: day.working ? day.shifts.filter((shift) => shift.start && shift.end) : [],
    })),
  }
  if (includeSensitive) {
    const contactsFilled = form.emergencyContacts.some((contact) =>
      [contact.firstName, contact.paternalSurname, contact.maternalSurname, contact.relationship, contact.phone, contact.address].some((value) => value.trim()),
    )
    payload.sensitive = {
      insurance: form.insuranceCoverageType ? {
        coverageType: form.insuranceCoverageType,
        providerName: form.insuranceProviderName.trim() || null,
        policyNumber: form.insuranceCoverageType === 'NONE' ? null : form.insurancePolicyNumber.trim() || null,
      } : null,
      emergencyContacts: contactsFilled
        ? form.emergencyContacts.map((contact) => ({
            ...contact,
            firstName: contact.firstName.trim(),
            paternalSurname: contact.paternalSurname.trim(),
            maternalSurname: contact.maternalSurname.trim() || null,
            phone: contact.phone.trim(),
            address: contact.address.trim() || null,
          }))
        : [],
      bankAccount: form.bankName ? {
        bankName: form.bankName,
        otherBankName: form.bankName === 'OTHER' ? form.otherBankName.trim() || null : null,
        accountType: form.accountType,
        accountNumber: form.accountNumber.trim(),
        currency: form.bankCurrency,
        cci: form.cci.trim() || null,
      } : null,
    }
  }
  return payload
}

function blankEmergencyContact(slot: 1 | 2): EmergencyContactForm {
  return { slot, firstName: '', paternalSurname: '', maternalSurname: '', relationship: '', phone: '', address: '' }
}

const WEEKDAY = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

function isArea(value: unknown): value is { id: string; name: string; companyId?: string } {
  if (typeof value !== 'object' || value === null || !('id' in value) || !('name' in value)) return false
  const row = value as { id: unknown; name: unknown; companyId?: unknown }
  return typeof row.id === 'string' && typeof row.name === 'string' && (row.companyId === undefined || typeof row.companyId === 'string')
}

function daysFrom(schedule: WeekSchedule | null): WeekDay[] {
  const blank = blankWeek()
  if (!schedule) return blank
  return blank.map((day) => {
    const stored = schedule.days.find((item) => item.weekday === day.weekday)
    if (!stored) return day
    return {
      weekday: day.weekday,
      working: stored.working,
      lunchStart: stored.lunchStart ?? '',
      lunchEnd: stored.lunchEnd ?? '',
      shifts: stored.shifts.map((shift) => ({ shiftNumber: shift.shiftNumber === 2 ? 2 : 1, start: shift.start, end: shift.end })),
    }
  })
}

const PERSON_NAME = /^[\p{L}\s'.-]+$/u
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function registrationProgress(form: FormState) {
  const checks = [
    form.companyId.length > 0,
    validDocument(form),
    form.firstName.trim().length > 0 && PERSON_NAME.test(form.firstName.trim()),
    form.paternalSurname.trim().length > 0 && PERSON_NAME.test(form.paternalSurname.trim()),
    form.jobTitle.trim().length > 0,
  ]
  const done = checks.filter(Boolean).length
  return { done, total: checks.length, percent: Math.round((done / checks.length) * 100) }
}

function validDocument(form: FormState): boolean {
  const number = form.documentNumber.trim()
  if (form.documentType === 'DNI') return /^\d{8}$/.test(number)
  return /^[A-Z0-9]{9,12}$/.test(number)
}

function fieldMessages(form: FormState, canPay: boolean, canManageSensitive: boolean): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!form.companyId) errors.company = 'Este campo es obligatorio.'
  if (!form.documentNumber.trim()) errors.document = 'Este campo es obligatorio.'
  else if (!validDocument(form)) errors.document = 'Ingresa un documento válido.'
  if (!form.firstName.trim()) errors.firstName = 'Este campo es obligatorio.'
  else if (!PERSON_NAME.test(form.firstName.trim())) errors.firstName = 'Los nombres solo admiten letras, espacios, tildes y guiones.'
  if (!form.paternalSurname.trim()) errors.paternalSurname = 'Este campo es obligatorio.'
  else if (!PERSON_NAME.test(form.paternalSurname.trim())) errors.paternalSurname = 'El apellido paterno solo admite letras, espacios, tildes y guiones.'
  if (form.maternalSurname.trim() && !PERSON_NAME.test(form.maternalSurname.trim())) errors.maternalSurname = 'El apellido materno solo admite letras, espacios, tildes y guiones.'
  if (!form.jobTitle.trim()) errors.jobTitle = 'Este campo es obligatorio.'
  if (form.birthDate && form.birthDate > new Date().toISOString().slice(0, 10)) errors.birthDate = 'La fecha no puede ser futura.'
  if (form.personalEmail.trim() && !EMAIL.test(form.personalEmail.trim())) errors.personalEmail = 'El correo electrónico no tiene un formato válido.'
  if (form.corporateEmail.trim() && !EMAIL.test(form.corporateEmail.trim())) errors.corporateEmail = 'El correo electrónico no tiene un formato válido.'
  if (form.personalPhone.trim() && !/^\d{9}$/.test(form.personalPhone.trim())) errors.personalPhone = 'Ingresa un teléfono válido.'
  if (form.corporatePhone.trim() && !/^\d{9}$/.test(form.corporatePhone.trim())) errors.corporatePhone = 'Ingresa un teléfono válido.'
  if (canPay) {
    const salary = salaryMessage(form.salaryAmount, form.salaryCurrency)
    if (salary) errors.salary = salary
  }
  if (canManageSensitive) {
    if (form.insuranceCoverageType === 'OTHER' && !form.insuranceProviderName.trim()) {
      errors.insuranceProviderName = 'Especifica la entidad aseguradora.'
    }
    const contactsStarted = form.emergencyContacts.some((contact) =>
      [contact.firstName, contact.paternalSurname, contact.maternalSurname, contact.relationship, contact.phone, contact.address].some((value) => value.trim()),
    )
    if (contactsStarted) {
      form.emergencyContacts.forEach((contact, index) => {
        const label = `Contacto ${contact.slot}`
        if (!contact.firstName.trim()) errors[`contact-${index}-firstName`] = `${label}: ingresa los nombres.`
        if (!contact.paternalSurname.trim()) errors[`contact-${index}-paternalSurname`] = `${label}: ingresa el apellido paterno.`
        if (!contact.relationship) errors[`contact-${index}-relationship`] = `${label}: selecciona el parentesco.`
        const phoneDigits = contact.phone.replace(/\D/g, '')
        if (phoneDigits.length < 7 || phoneDigits.length > 15) errors[`contact-${index}-phone`] = `${label}: ingresa un teléfono válido.`
      })
    }
    const bankStarted = [form.bankName, form.otherBankName, form.accountType, form.accountNumber, form.bankCurrency, form.cci].some((value) => value.trim())
    if (bankStarted) {
      if (!form.bankName) errors.bankName = 'Selecciona la entidad bancaria.'
      if (form.bankName === 'OTHER' && !form.otherBankName.trim()) errors.otherBankName = 'Especifica la entidad bancaria.'
      if (!form.accountType) errors.accountType = 'Selecciona el tipo de cuenta.'
      if (!/^\d{1,40}$/.test(form.accountNumber)) errors.accountNumber = 'Ingresa un número de cuenta válido.'
      if (!['PEN', 'USD'].includes(form.bankCurrency)) errors.bankCurrency = 'Selecciona la moneda.'
      if (form.cci && !/^\d{20}$/.test(form.cci)) errors.cci = 'El CCI debe contener 20 dígitos.'
    }
  }
  for (const day of form.days) {
    if (!day.working) continue
    const filled = day.shifts.filter((shift) => shift.start || shift.end)
    if (filled.length < 1 || filled.some((shift) => !shift.start || !shift.end || shift.start >= shift.end)) {
      errors[`day-${day.weekday}`] = `${WEEKDAY[day.weekday]}: la hora de salida debe ser posterior a la hora de entrada.`
    }
  }
  return errors
}

function salaryMessage(amount: string, currency: string): string | null {
  if (!amount.trim() && !currency) return null
  if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || Number(amount) < 0) return 'Ingresa un monto numérico igual o mayor que cero.'
  if (currency !== 'PEN' && currency !== 'USD') return 'Seleccione soles o dólares.'
  return null
}

function messageOf(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : 'No se pudo completar la operación.'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isLookup(value: unknown): value is Lookup {
  return isRecord(value) && (typeof value.firstName === 'string' || typeof value.legalName === 'string' || typeof value.address === 'string' || value.firstName === null)
}
