import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { clearFormDraft, readFormDraft, writeFormDraft, type FormDraft } from '../drafts/form-drafts.ts'
import { useSession } from '../session/session.tsx'
import { ModuleNav } from '../shell/module-nav.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { PayrollPayments } from './payroll-payments.tsx'
import { PersonnelDirectory } from './personnel-directory.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './personnel-directory.css'
import './personnel-form.css'
import { tx } from '../../shared/i18n/i18n.tsx'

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
  temporaryStartDate: string | null
  temporaryEndDate: string | null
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
  temporaryStartDate: string
  temporaryEndDate: string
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
  employmentStartDate: '', employmentType: '', temporaryStartDate: '', temporaryEndDate: '', workModality: '', workStartTime: '', workEndTime: '', nightShift: false,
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
  const [payExportOpen, setPayExportOpen] = useState(false)
  const [payCreateOpen, setPayCreateOpen] = useState(false)
  const [editing, setEditing] = useState<Employee | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [resume, setResume] = useState<FormDraft<PersonnelDraft> | null>(null)
  const restored = useRef(false)
  const userId = session?.user.id

  useEffect(() => {
    if (!userId || restored.current) return
    restored.current = true
    void
  readFormDraft<PersonnelDraft>(userId, 'personnel-create').then((draft) => {
      if (draft?.fields.form) {
        setPayExportOpen(false)
        setPayCreateOpen(false)
        setResume(draft)
        setEditing(null)
        setScreen('form')
      }
    }).catch(() => undefined)
  }, [userId])

  async function openPersonnel() {
    setPayExportOpen(false)
    setPayCreateOpen(false)
    setEditing(null)
    if (userId) {
      const draft = await readFormDraft<PersonnelDraft>(userId, 'personnel-create').catch(() => null)
      setResume(draft?.fields.form ? draft : null)
    }
    setScreen('form')
  }

  function closePersonnelForm() {
    setPayExportOpen(false)
    setPayCreateOpen(false)
    setEditing(null)
    setResume(null)
    setScreen('list')
  }

  return (
    <>
    {screen === 'form' && session ? (
      <EmployeeForm
        sessionCompanies={session.companies}
        userId={session.user.id}
        canPay={session.permissions.includes('employees.compensation.manage') || session.permissions.includes('employees.compensation.view')}
        canViewSensitive={canViewSensitive}
        canManageSensitive={canManageSensitive}
        draftKey={editing ? `personnel-edit:${editing.id}` : 'personnel-create'}
        resume={editing ? null : resume}
        editing={editing}
        onBack={closePersonnelForm}
        onSaved={async (message) => {
          setNotice(message)
          setRevision((current) => current + 1)
          closePersonnelForm()
        }}
      />
    ) : null}
    <div hidden={screen === 'form'}>
    <Workspace title={tx('Personal')}>
      <div className="hisp-staff">
        <div className="page-head">
          <div>
            <div className="eyebrow">{tx('Gestión de personas')}</div>
            <h1>{tx('Directorio de personal')}</h1>
            <p>{tx('Administra la información del equipo, sus vínculos laborales y el control de sus pagos.')}</p>
          </div>
          {tab === 'pay' ? (
            <div className="head-actions">
              <button type="button" className="soft-btn" onClick={() => setPayExportOpen(true)}>{tx('↓ Exportar')}</button>
              {canPayManage ? <button type="button" className="primary" onClick={() => setPayCreateOpen(true)}>{tx('＋ Registrar pago')}</button> : null}
            </div>
          ) : canManage ? <button type="button" className="primary" onClick={() => void
  openPersonnel()}>{tx('+ Agregar personal')}</button> : null}
        </div>
        {canPayView ? (
          <ModuleNav
            compact
            label={tx('Vistas de personal')}
            value={tab}
            accent="#1685b2"
            onChange={setTab}
            items={[
              { id: 'staff', label: tx('Gestión de personal') },
              { id: 'pay', label: tx('Control de pagos') },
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
            onCreate={() => void
  openPersonnel()}
            onEdit={(row) => { setPayExportOpen(false); setPayCreateOpen(false); setEditing(row); setScreen('form') }}
          />
        </div>
        {canPayView && screen !== 'form' ? (
          <div hidden={tab !== 'pay'}>
            <PayrollPayments
              companies={session?.companies ?? []}
              canManage={canPayManage}
              exportRequested={payExportOpen}
              createRequested={payCreateOpen}
              onExportRequestHandled={() => setPayExportOpen(false)}
              onCreateRequestHandled={() => setPayCreateOpen(false)}
            />
          </div>
        ) : null}
      </div>
    </Workspace>
    </div>
    </>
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
  const { ask, dialog } = useConfirmDialog()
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
  const initialForm = useRef(form)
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
    void
  apiClient.getJson(`/api/v1/employees/areas?companyId=${encodeURIComponent(form.companyId)}`).then((body) => {
      if (!active) return
      if (!Array.isArray(body)) {
        setAreaState('error')
        return
      }
      const seen = new Set<string>()
      setAreas(body.filter(isArea).filter((area) => {
        if (area.companyId && area.companyId !== form.companyId)
  return false
        const key = area.name.trim().toLocaleLowerCase('es')
        if (seen.has(key))
  return false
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
    const timer = window.setTimeout(() => { void
  flushPersonnelDraft() }, 300)
    return () => {
      window.clearTimeout(timer)
      void
  flushPersonnelDraft()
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
    void
  apiClient.getJson(`/api/v1/employees/${editing.id}/files`).then((body) => {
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
        for (const fileId of removedFileIds)
  await apiClient.deleteJson(`/api/v1/employees/${id}/files/${fileId}`)
        for (const file of pendingFiles) {
          const data = new FormData()
          data.append('file', file)
          await apiClient.postForm(`/api/v1/employees/${id}/files`, data)
        }
      }
      await discardDraft()
      await onSaved(existingId ? tx('El registro de personal se actualizó.') : tx('El personal quedó registrado.'))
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
        if (day.weekday !== weekday)
  return day
        const exists = day.shifts.some((shift) => shift.shiftNumber === shiftNumber)
        const shifts = exists
          ? day.shifts.map((shift) => shift.shiftNumber === shiftNumber ? { ...shift, ...patch } : shift)
          : [...day.shifts, { shiftNumber: shiftNumber === 2 ? 2 as const : 1 as const, start: '', end: '', ...patch }]
        return { ...day, shifts }
      }),
    }))
  }

  async function removeSecondShift(weekday: number) {
    const day = form.days.find((item) => item.weekday === weekday)
    const extra = day?.shifts.find((shift) => shift.shiftNumber === 2)
    if (!extra) return
    if ((extra.start || extra.end) && !(await ask({ title: tx('Eliminar segundo turno'), body: tx('¿Eliminar el segundo turno del {v0}? Se descartarán las horas ingresadas en ese turno.', { v0: (WEEKDAY[weekday] ?? 'día').toLowerCase() }), confirmLabel: tx('Eliminar'), tone: 'danger' }))) return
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
      setError(tx('Cada registro admite como máximo 5 archivos adjuntos.'))
      return
    }
    const invalid = incoming.find((file) => file.size > 10 * 1024 * 1024)
    if (invalid) {
      setError(tx('Cada archivo adjunto debe pesar como máximo 10 MB.'))
      return
    }
    setError(null)
    setPendingFiles((current) => [...current, ...incoming])
  }

  function choosePhoto(file: File | null) {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError(tx('La fotografía debe ser JPEG, PNG o WebP de hasta 5 MB.'))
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
    void
  clearFormDraft(userId, draftKey)
  }

  function mark(key: string) {
    setTouched((current) => ({ ...current, [key]: true }))
  }

  const progress = registrationProgress(form)
  const liveErrors = fieldMessages(form, canPay, canManageSensitive)
  const ready = progress.percent === 100 && Object.keys(liveErrors).length === 0 && busy === null
  const progressStatus = progress.percent === 100 ? tx('Ficha lista para registrar') : progress.percent === 0 ? tx('Preparando ficha') : tx('Registro en preparación')
  const litSteps = Math.ceil((progress.percent / 100) * 6)
  const sensitiveTouched = Object.keys(touched).some((key) => /^(insurance|contact-|bank|otherBankName|accountType|accountNumber|bankCurrency|cci)/.test(key))
  function shown(key: string) {
    return attempted || touched[key] || (sensitiveTouched && /^(insurance|contact-|bank|otherBankName|accountType|accountNumber|bankCurrency|cci)/.test(key)) ? liveErrors[key] : undefined
  }
  const identityNotice = lookupNote ?? (form.documentType === 'CE'
    ? tx('La consulta automática está disponible para DNI. El carné de extranjería se completa manualmente.')
    : null)

  async function leaveForm() {
    const dirty = JSON.stringify(form) !== JSON.stringify(initialForm.current) || Boolean(photo) || pendingFiles.length > 0 || removePhoto || removedFileIds.length > 0
    if (dirty && !(await ask({ title: tx('Cambios sin guardar'), body: tx('Hay cambios sin guardar. ¿Desea salir de todos modos?'), confirmLabel: tx('Salir') }))) return
    onBack()
  }

  return (
    <Workspace title={editing ? tx('Editar personal') : tx('Registrar personal')}>
      <div className="hisp-staff-form">
      <button type="button" className="back" onClick={() => void
  leaveForm()}>{tx('← Volver al directorio de personal')}</button>
      <div className="pagehead">
        <div>
          <div className="eyebrow">{tx('Gestión de personas')}</div>
          <h1>{editing ? tx('Editar personal') : tx('Registrar personal')}</h1>
          <p>{editing ? tx('Actualiza la ficha personal y laboral del trabajador.') : tx('Completa la ficha personal y laboral del trabajador.')}</p>
          {resume ? <p className="draft-note">{tx('Borrador guardado')} {new Date(resume.updatedAt).toLocaleString('es-PE', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</p> : null}
        </div>
        <div className="progressbox" aria-live="polite">
          <div className="progress-layout">
            <div className="progress-head">
              <span className="progress-icon" aria-hidden="true">✓</span>
              <div>
                <div className="progress-label">{tx('Avance del registro')}</div>
                <div className="progress-caption">{tx('Completa los datos requeridos para habilitar el registro.')}</div>
              </div>
            </div>
            <div className="progress-track-wrap">
              <div className="progress-meta"><span>{progressStatus}</span><strong>{progress.done} de {progress.total} {'campos obligatorios'}</strong></div>
              <div className="progressline"><span style={{ width: `${progress.percent}%` }} /></div>
              <div className="progress-steps" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((step) => <i key={step} className={step < litSteps ? 'done' : undefined} />)}</div>
            </div>
            <div><div className="progress-value">{progress.percent}%</div><div className="progress-status">{tx('Completado')}</div></div>
          </div>
        </div>
      </div>
      <form className="form-shell" onSubmit={(event) => void
  save(event)}>
        {error ? <p className="alert" role="alert">{error}</p> : null}
        <div className="form-content">
        <section className="section-card">
          <div className="section-title"><span className="num">01</span><div><h2>{tx('Identificación personal')}</h2><p>{tx('Fotografía e identidad del trabajador.')}</p></div><div className="line" /></div>
          <div className="identity-layout">
            <div className="photo-panel">
              <div className="photo-preview">
                {preview ? <img src={preview} alt={tx('Vista previa de fotografía')} /> : !removePhoto && savedId && (editing?.hasPhoto || resumed?.hasExistingPhoto) ? <Portrait id={savedId} label={tx('Fotografía del personal')} hasPhoto large /> : (
                  <svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true"><circle cx="12" cy="8" r="3.5" /><path d="M4.5 20c.8-4 3.2-6 7.5-6s6.7 2 7.5 6" /></svg>
                )}
              </div>
              <strong>{tx('Fotografía del personal')}</strong>
              <small>{tx('JPG, PNG o WebP · Máximo 5 MB')}</small>
              <label className="upload">{tx('＋ Seleccionar fotografía')}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => choosePhoto(event.target.files?.[0] ?? null)} />
              </label>
              {preview || (!removePhoto && (editing?.hasPhoto || resumed?.hasExistingPhoto)) ? <button type="button" className="quiet" onClick={() => { setPhoto(null); setPreview(null); setRemovePhoto(true) }}>{tx('Quitar fotografía')}</button> : null}
              <div className="hint">{tx('La imagen se almacenará en el servidor y se asociará a la ficha del trabajador.')}</div>
            </div>
            <div className="identity-details">
              <div className="subheading">{tx('Consulta de identidad')}</div>
              <div className="doc-row">
                <Field label={tx('Tipo de documento')} mark="Obligatorio" value={form.documentType} kind="select" onBlur={() => mark('document')} onChange={(value) => { setLookupError(null); setLookupNote(null); setForm({ ...form, documentType: value as 'DNI' | 'CE', documentNumber: '' }) }} options={[{ value: 'DNI', label: 'DNI' }, { value: 'CE', label: tx('Carné de extranjería') }]} />
                <Field label={tx('Número de documento')} mark="Obligatorio" value={form.documentNumber} placeholder={tx('Ingrese el número')} inputMode={form.documentType === 'DNI' ? 'numeric' : 'text'} onBlur={() => mark('document')} message={lookupError ?? shown('document')} onChange={(value) => { setLookupError(null); setForm({ ...form, documentNumber: form.documentType === 'DNI' ? value.replace(/\D/g, '').slice(0, 8) : value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) }) }} />
                <button type="button" className="btn" disabled={busy !== null} onClick={() => void
  consult()}>{busy === 'lookup' ? tx('Consultando…') : form.documentType === 'DNI' ? tx('Consultar RENIEC') : tx('Validar documento')}</button>
              </div>
              {identityNotice ? <div className={`notice${lookupNote?.startsWith('Se completaron') ? ' ok' : lookupNote ? ' warn' : ''}`}>{identityNotice}</div> : null}
              {confirmLookup && lookup ? (
                <div className="confirm">
                  <button type="button" className="btn primary" onClick={() => applyLookup(lookup)}>{tx('Actualizar datos')}</button>
                  <button type="button" className="btn" onClick={() => setConfirmLookup(false)}>{tx('Conservar lo escrito')}</button>
                </div>
              ) : null}
              <div className="subheading spaced">{tx('Datos de identidad')}</div>
              <div className="grid">
                <Field label={tx('Nombres')} mark="Obligatorio" value={form.firstName} placeholder={tx('Nombres')} onBlur={() => mark('firstName')} message={shown('firstName')} onChange={(value) => setForm({ ...form, firstName: value })} />
                <Field label={tx('Apellido paterno')} mark="Obligatorio" value={form.paternalSurname} placeholder={tx('Apellido paterno')} onBlur={() => mark('paternalSurname')} message={shown('paternalSurname')} onChange={(value) => setForm({ ...form, paternalSurname: value })} />
                <Field label={tx('Apellido materno')} value={form.maternalSurname} placeholder={tx('Apellido materno')} onBlur={() => mark('maternalSurname')} message={shown('maternalSurname')} onChange={(value) => setForm({ ...form, maternalSurname: value })} />
                <Field label={tx('Fecha de nacimiento')} type="date" value={form.birthDate} onBlur={() => mark('birthDate')} message={shown('birthDate')} onChange={(value) => setForm({ ...form, birthDate: value })} />
                <Field label={tx('Sexo')} kind="select" value={form.sex} onChange={(value) => setForm({ ...form, sex: value })} options={[{ value: '', label: tx('No especificado') }, { value: 'M', label: tx('Masculino') }, { value: 'F', label: tx('Femenino') }]} />
              </div>
            </div>
          </div>
        </section>
        <section className="section-card">
          <div className="section-title"><span className="num">02</span><div><h2>{tx('Información de contacto')}</h2><p>{tx('Medios de contacto y domicilio del trabajador.')}</p></div><div className="line" /></div>
          <div className="grid">
            <Field label={tx('Correo personal')} type="email" value={form.personalEmail} placeholder={tx('nombre@correo.com')} onBlur={() => { mark('personalEmail'); setForm((current) => ({ ...current, personalEmail: current.personalEmail.trim().toLowerCase() })) }} message={shown('personalEmail')} onChange={(value) => setForm({ ...form, personalEmail: value })} />
            <Field label={tx('Correo corporativo')} type="email" value={form.corporateEmail} placeholder={tx('nombre@empresa.com')} onBlur={() => { mark('corporateEmail'); setForm((current) => ({ ...current, corporateEmail: current.corporateEmail.trim().toLowerCase() })) }} message={shown('corporateEmail')} onChange={(value) => setForm({ ...form, corporateEmail: value })} />
            <Field label={tx('Teléfono personal')} value={form.personalPhone} placeholder={tx('9 dígitos')} inputMode="numeric" onBlur={() => mark('personalPhone')} message={shown('personalPhone')} onChange={(value) => setForm({ ...form, personalPhone: value.replace(/\D/g, '').slice(0, 9) })} />
            <Field label={tx('Teléfono corporativo')} value={form.corporatePhone} placeholder={tx('9 dígitos')} inputMode="numeric" onBlur={() => mark('corporatePhone')} message={shown('corporatePhone')} onChange={(value) => setForm({ ...form, corporatePhone: value.replace(/\D/g, '').slice(0, 9) })} />
            <Field label={tx('Departamento')} value={form.locationDepartment} placeholder={tx('Departamento')} onChange={(value) => setForm({ ...form, locationDepartment: value })} />
            <Field label={tx('Provincia')} value={form.locationProvince} placeholder={tx('Provincia')} onChange={(value) => setForm({ ...form, locationProvince: value })} />
            <Field label={tx('Distrito')} value={form.locationDistrict} placeholder={tx('Distrito')} onChange={(value) => setForm({ ...form, locationDistrict: value })} />
            <Field label={tx('Dirección')} value={form.address} placeholder={tx('Dirección domiciliaria')} onChange={(value) => setForm({ ...form, address: value })} />
            <Field label={tx('Dirección 2')} value={form.addressSecondary} placeholder={tx('Dirección real si difiere de RENIEC')} onChange={(value) => setForm({ ...form, addressSecondary: value })} />
          </div>
        </section>
        {canViewSensitive ? (
          <>
            <section className="section-card">
              <div className="section-title"><span className="num">03</span><div><h2>{tx('Seguro y afiliación')}</h2><p>{tx('Información de cobertura y entidad aseguradora.')}</p></div><div className="line" /></div>
              <div className="grid three">
                <Field label={tx('Tipo de seguro')} kind="select" value={form.insuranceCoverageType} disabled={!canManageSensitive} onBlur={() => mark('insuranceCoverageType')} onChange={(value) => setForm((current) => ({ ...current, insuranceCoverageType: value, insuranceProviderName: ['EPS', 'PRIVATE', 'SCTR', 'OTHER'].includes(value) ? current.insuranceProviderName : '', insurancePolicyNumber: value === 'NONE' ? '' : current.insurancePolicyNumber }))} options={[
                  { value: '', label: tx('Sin definir') }, { value: 'ESSALUD', label: tx('EsSalud') }, { value: 'SIS', label: 'SIS' }, { value: 'EPS', label: 'EPS' },
                  { value: 'PRIVATE', label: tx('Seguro privado') }, { value: 'SCTR', label: 'SCTR' }, { value: 'OTHER', label: tx('Otro') }, { value: 'NONE', label: tx('No cuenta con seguro') },
                ]} />
                {['EPS', 'PRIVATE', 'SCTR', 'OTHER'].includes(form.insuranceCoverageType) ? (
                  <Field label={form.insuranceCoverageType === 'OTHER' ? tx('Especificar entidad aseguradora') : tx('Entidad aseguradora')} value={form.insuranceProviderName} disabled={!canManageSensitive} onBlur={() => mark('insuranceProviderName')} message={shown('insuranceProviderName')} onChange={(value) => setForm({ ...form, insuranceProviderName: value })} />
                ) : null}
                {form.insuranceCoverageType && form.insuranceCoverageType !== 'NONE' ? (
                  <Field label={tx('Número de póliza o afiliación')} value={form.insurancePolicyNumber} disabled={!canManageSensitive} onChange={(value) => setForm({ ...form, insurancePolicyNumber: value })} />
                ) : null}
              </div>
            </section>
            <section className="section-card">
              <div className="section-title"><span className="num">04</span><div><h2>{tx('Contactos de emergencia')}</h2><p>{tx('Registra los dos contactos autorizados por separado.')}</p></div><div className="line" /></div>
              <div className="grid">
                {form.emergencyContacts.map((contact, index) => (
                  <div className="attach-box" key={contact.slot}>
                    <div className="subheading">{tx('Contacto')} {contact.slot}</div>
                    <div className="grid">
                      <Field label={tx('Nombres')} value={contact.firstName} disabled={!canManageSensitive} onBlur={() => mark(tx('contact-{v0}-firstName', { v0: index }))} message={shown(tx('contact-{v0}-firstName', { v0: index }))} onChange={(value) => updateEmergencyContact(index, { firstName: value })} />
                      <Field label={tx('Apellido paterno')} value={contact.paternalSurname} disabled={!canManageSensitive} onBlur={() => mark(tx('contact-{v0}-paternalSurname', { v0: index }))} message={shown(tx('contact-{v0}-paternalSurname', { v0: index }))} onChange={(value) => updateEmergencyContact(index, { paternalSurname: value })} />
                      <Field label={tx('Apellido materno')} value={contact.maternalSurname} disabled={!canManageSensitive} onChange={(value) => updateEmergencyContact(index, { maternalSurname: value })} />
                      <Field label={tx('Parentesco')} kind="select" value={contact.relationship} disabled={!canManageSensitive} onBlur={() => mark(`contact-${index}-relationship`)} message={shown(`contact-${index}-relationship`)} onChange={(value) => updateEmergencyContact(index, { relationship: value })} options={[
                        { value: '', label: tx('Seleccionar parentesco') }, { value: 'FATHER', label: tx('Padre') }, { value: 'MOTHER', label: tx('Madre') }, { value: 'SPOUSE', label: tx('Cónyuge') },
                        { value: 'SIBLING', label: 'Hermano/a' }, { value: 'CHILD', label: 'Hijo/a' }, { value: 'RELATIVE', label: tx('Familiar') }, { value: 'FRIEND', label: 'Amigo/a' }, { value: 'OTHER', label: tx('Otro') },
                      ]} />
                      <Field label={tx('Teléfono')} type="tel" inputMode="numeric" value={contact.phone} disabled={!canManageSensitive} onBlur={() => mark(`contact-${index}-phone`)} message={shown(`contact-${index}-phone`)} onChange={(value) => updateEmergencyContact(index, { phone: value.replace(/[^\d+]/g, '').slice(0, 20) })} />
                      <Field label={tx('Dirección o referencia')} value={contact.address} disabled={!canManageSensitive} onChange={(value) => updateEmergencyContact(index, { address: value })} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="section-card">
              <div className="section-title"><span className="num">05</span><div><h2>{tx('Datos bancarios')}</h2><p>{tx('Cuenta para el pago de remuneraciones y transferencias.')}</p></div><div className="line" /></div>
              <div className="grid three">
                <Field label={tx('Entidad bancaria')} kind="select" value={form.bankName} disabled={!canManageSensitive} onBlur={() => mark('bankName')} message={shown('bankName')} onChange={(value) => setForm({ ...form, bankName: value, otherBankName: value === 'OTHER' ? form.otherBankName : '' })} options={[
                  { value: '', label: tx('Sin definir') }, { value: 'BCP', label: tx('Banco de Crédito del Perú (BCP)') }, { value: 'BBVA', label: tx('BBVA Perú') },
                  { value: 'SCOTIABANK', label: tx('Scotiabank Perú') }, { value: 'INTERBANK', label: tx('Interbank') }, { value: 'BANBIF', label: tx('BanBif') },
                  { value: 'PICHINCHA', label: tx('Banco Pichincha') }, { value: 'GNB', label: tx('Banco GNB Perú') }, { value: 'FALABELLA', label: tx('Banco Falabella') },
                  { value: 'RIPLEY', label: tx('Banco Ripley') }, { value: 'COMERCIO', label: tx('Banco de Comercio') }, { value: 'NACION', label: tx('Banco de la Nación') },
                  { value: 'CAJA_AREQUIPA', label: tx('Caja Arequipa') }, { value: 'CAJA_HUANCAYO', label: tx('Caja Huancayo') }, { value: 'CAJA_PIURA', label: tx('Caja Piura') },
                  { value: 'CAJA_CUSCO', label: tx('Caja Cusco') }, { value: 'CAJA_TRUJILLO', label: tx('Caja Trujillo') }, { value: 'OTHER', label: tx('Otra entidad') },
                ]} />
                {form.bankName === 'OTHER' ? <Field label={tx('Especificar entidad bancaria')} value={form.otherBankName} disabled={!canManageSensitive} message={shown('otherBankName')} onChange={(value) => setForm({ ...form, otherBankName: value })} /> : null}
                <Field label={tx('Tipo de cuenta')} kind="select" value={form.accountType} disabled={!canManageSensitive} onBlur={() => mark('accountType')} message={shown('accountType')} onChange={(value) => setForm({ ...form, accountType: value })} options={[{ value: '', label: tx('Sin definir') }, { value: 'SAVINGS', label: tx('Ahorros') }, { value: 'CHECKING', label: tx('Corriente') }]} />
                <Field label={tx('Número de cuenta')} inputMode="numeric" value={form.accountNumber} disabled={!canManageSensitive} onBlur={() => mark('accountNumber')} message={shown('accountNumber')} onChange={(value) => setForm({ ...form, accountNumber: value.replace(/\D/g, '').slice(0, 40) })} />
                <Field label={tx('Moneda')} kind="select" value={form.bankCurrency} disabled={!canManageSensitive} onBlur={() => mark('bankCurrency')} message={shown('bankCurrency')} onChange={(value) => setForm({ ...form, bankCurrency: value })} options={[{ value: '', label: tx('Sin definir') }, { value: 'PEN', label: tx('Soles (PEN)') }, { value: 'USD', label: tx('Dólares (USD)') }]} />
                <Field label={tx('CCI (20 dígitos)')} inputMode="numeric" value={form.cci} disabled={!canManageSensitive} onBlur={() => mark('cci')} message={shown('cci')} onChange={(value) => setForm({ ...form, cci: value.replace(/\D/g, '').slice(0, 20) })} />
              </div>
            </section>
          </>
        ) : null}
        <section className="section-card">
          <div className="section-title"><span className="num">06</span><div><h2>{tx('Información laboral')}</h2><p>{tx('Empresa, puesto, vínculo y situación laboral.')}</p></div><div className="line" /></div>
          <div className="grid three">
            <Field label={tx('Empresa')} mark="Obligatorio" kind="select" value={form.companyId} onBlur={() => mark('company')} message={shown('company')} onChange={(value) => { if (value !== form.companyId) { setAreas([]); setForm({ ...form, companyId: value, areaId: '' }) } }} options={[{ value: '', label: tx('Seleccionar empresa') }, ...sessionCompanies.map((company) => ({ value: company.companyId, label: company.legalName }))]} />
            <Field label={tx('Cargo')} mark="Obligatorio" value={form.jobTitle} placeholder={tx('Ej. Técnico de instalaciones')} onBlur={() => mark('jobTitle')} message={shown('jobTitle')} onChange={(value) => setForm({ ...form, jobTitle: value })} />
            <Field label={tx('Área')} kind="select" value={form.areaId} disabled={!form.companyId || areaState === 'loading'} onChange={(value) => setForm((current) => ({ ...current, areaId: value }))} options={[
              { value: '', label: !form.companyId ? tx('Seleccione una empresa') : areaState === 'loading' ? tx('Cargando áreas…') : tx('Sin área') },
              ...areas.map((area) => ({ value: area.id, label: area.name })),
              ...(form.areaId && !areas.some((area) => area.id === form.areaId) ? [{ value: form.areaId, label: editing?.areaId === form.areaId && editing.areaName ? editing.areaName : tx('Área no disponible') }] : []),
            ]} />
            <Field label={tx('Fecha de ingreso')} type="date" value={form.employmentStartDate} onChange={(value) => setForm({ ...form, employmentStartDate: value })} />
            <Field label={tx('Tipo de vínculo laboral')} kind="select" value={form.employmentType} onChange={(value) => setForm({ ...form, employmentType: value })} options={[{ value: '', label: tx('Sin definir') }, { value: 'PLANILLA', label: tx('Planilla') }, { value: 'CONTRATO', label: tx('Contrato') }, { value: 'PRACTICAS', label: tx('Prácticas') }, { value: 'TEMPORAL', label: tx('Temporal') }]} />
            <Field label={tx('Modalidad de trabajo')} kind="select" value={form.workModality} onChange={(value) => setForm({ ...form, workModality: value })} options={[{ value: '', label: tx('Sin definir') }, { value: 'PRESENCIAL', label: tx('Presencial') }, { value: 'REMOTO', label: tx('Remoto') }, { value: 'HIBRIDO', label: tx('Híbrido') }]} />
            <Field label={tx('Estado laboral')} kind="select" value={form.employmentStatus} onChange={(value) => setForm({ ...form, employmentStatus: value })} options={[{ value: 'ACTIVE', label: tx('Activo') }, { value: 'SUSPENDED', label: tx('Suspendido') }, { value: 'INACTIVE', label: tx('Inactivo') }, { value: 'TERMINATED', label: tx('Cesado') }]} />
          </div>
          {areaState === 'error' ? <p className="error" role="alert">{tx('No se pudieron cargar las áreas.')} <button type="button" className="shift-link" onClick={() => setAreaReload((value) => value + 1)}>{tx('Reintentar')}</button></p> : null}
          {areaState === 'ready' && areas.length === 0 ? <p className="hint" role="status">{tx('La empresa seleccionada no tiene áreas activas registradas.')}</p> : null}
        </section>
        {canPay ? (
          <section className="section-card">
            <div className="section-title"><span className="num">07</span><div><h2>{tx('Remuneración')}</h2><p>{tx('Registro de remuneración y moneda.')}</p></div><div className="line" /></div>
            <div className="grid pay">
              <Field label={tx('Monto del sueldo')} value={form.salaryAmount} placeholder="0.00" inputMode="decimal" onBlur={() => mark('salary')} message={shown('salary')} onChange={(value) => setForm({ ...form, salaryAmount: value })} />
              <Field label={tx('Moneda')} kind="select" value={form.salaryCurrency} onChange={(value) => setForm({ ...form, salaryCurrency: value })} options={[{ value: '', label: tx('Sin definir') }, { value: 'PEN', label: tx('PEN – Soles') }, { value: 'USD', label: tx('USD – Dólares') }]} />
            </div>
          </section>
        ) : null}
        <section className="section-card">
          <div className="section-title"><span className="num">08</span><div><h2>{tx('Horario de trabajo')}</h2><p>{tx('Configura los días laborables y las horas correspondientes.')}</p></div><div className="line" /></div>
          {form.employmentType === 'TEMPORAL' ? (
            <div className="grid" style={{ marginBottom: 16 }}>
              <Field label={tx('Fecha de inicio')} mark="Obligatorio" type="date" value={form.temporaryStartDate} onBlur={() => mark('temporaryStartDate')} message={shown('temporaryStartDate')} onChange={(value) => setForm({ ...form, temporaryStartDate: value })} />
              <Field label={tx('Fecha de fin')} mark="Obligatorio" type="date" value={form.temporaryEndDate} onBlur={() => mark('temporaryEndDate')} message={shown('temporaryEndDate')} onChange={(value) => setForm({ ...form, temporaryEndDate: value })} />
            </div>
          ) : null}
          <div className="schedule">
            {form.days.map((day) => {
              const primary = day.shifts.find((shift) => shift.shiftNumber === 1) ?? { shiftNumber: 1 as const, start: '', end: '' }
              const extra = day.shifts.find((shift) => shift.shiftNumber === 2)
  return (
                <div key={day.weekday} className={`day${day.working ? '' : ' off'}`}>
                  <div className="daytop">
                    <span>{tx(WEEKDAY[day.weekday] ?? '')}</span>
                    <label className="switchrow">
                      <input type="checkbox" checked={day.working} aria-label={tx('Día laborable {v0}', { v0: WEEKDAY[day.weekday] })} onChange={() => updateDay(day.weekday, { working: !day.working, shifts: day.shifts.length ? day.shifts : [{ shiftNumber: 1, start: '', end: '' }] })} />
                      {tx('Laborable')}
                    </label>
                  </div>
                  <div className="times">
                    <div className="field"><label htmlFor={`entrada-${day.weekday}`}>{tx('Entrada')}</label><input id={`entrada-${day.weekday}`} type="time" value={primary.start} disabled={!day.working} onChange={(event) => updateShift(day.weekday, 1, { start: event.target.value })} /></div>
                    <div className="field" style={{ marginTop: 7 }}><label htmlFor={`salida-${day.weekday}`}>{tx('Salida')}</label><input id={`salida-${day.weekday}`} type="time" value={primary.end} disabled={!day.working} onChange={(event) => updateShift(day.weekday, 1, { end: event.target.value })} /></div>
                    {extra ? (
                      <>
                        <div className="field" style={{ marginTop: 7 }}><label htmlFor={`segunda-entrada-${day.weekday}`}>{tx('Segunda entrada')}</label><input id={`segunda-entrada-${day.weekday}`} type="time" value={extra.start} disabled={!day.working} onChange={(event) => updateShift(day.weekday, 2, { start: event.target.value })} /></div>
                        <div className="field" style={{ marginTop: 7 }}><label htmlFor={`segunda-salida-${day.weekday}`}>{tx('Segunda salida')}</label><input id={`segunda-salida-${day.weekday}`} type="time" value={extra.end} disabled={!day.working} onChange={(event) => updateShift(day.weekday, 2, { end: event.target.value })} /></div>
                      </>
                    ) : null}
                  </div>
                  {extra ? <button type="button" className="shift-remove" disabled={busy === 'save'} aria-label={tx('Eliminar segundo turno del {v0}', { v0: (WEEKDAY[day.weekday] ?? 'día').toLowerCase() })} onClick={() => void
  removeSecondShift(day.weekday)}>{tx('Eliminar segundo turno')}</button> : null}
                  {day.working && !extra ? <button type="button" className="shift-link" onClick={() => updateDay(day.weekday, { shifts: [...(day.shifts.length ? day.shifts : [primary]), { shiftNumber: 2, start: '', end: '' }] })}>{tx('Agregar segundo turno')}</button> : null}
                  {shown(`day-${day.weekday}`) ? <span className="error">{shown(`day-${day.weekday}`)}</span> : null}
                </div>
              )
            })}
          </div>
        </section>
        <section className="section-card">
          <div className="section-title"><span className="num">09</span><div><h2>{tx('Información complementaria')}</h2><p>{tx('Observaciones y archivos adjuntos del trabajador.')}</p></div><div className="line" /></div>
          <div className="grid">
            <Field label={tx('Observaciones')} kind="textarea" value={form.notes} placeholder={tx('Anotaciones adicionales sobre el trabajador...')} onChange={(value) => setForm({ ...form, notes: value })} />
            <div className="attach-box">
              <div className="subheading">{tx('Adjuntar archivos')}</div>
              <p className="hint">{tx('Hasta 5 archivos por registro. PDF, imagen, Word, Excel o ZIP. Puede quitarlos antes de guardar.')}</p>
              <label className="upload">{tx('＋ Seleccionar archivos')}
                <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.zip" onChange={(event) => chooseFiles(event.target.files)} />
              </label>
              <ul className="attach-list">
                {savedFiles.filter((file) => !removedFileIds.includes(file.id)).map((file) => (
                  <li key={file.id}><span>{file.originalName}</span><button type="button" className="quiet" onClick={() => setRemovedFileIds((current) => [...current, file.id])}>{tx('Eliminar')}</button></li>
                ))}
                {pendingFiles.map((file, index) => (
                  <li key={`${file.name}-${index}`}><span>{file.name}</span><button type="button" className="quiet" onClick={() => setPendingFiles((current) => current.filter((_, item) => item !== index))}>{tx('Eliminar')}</button></li>
                ))}
              </ul>
            </div>
          </div>
        </section>
        </div>
        <div className="footer">
          <small>{tx('Los campos obligatorios están identificados. Revisa la información antes de registrar.')}</small>
          <div className="actions">
            <button type="button" className="btn" onClick={clearForm}>{tx('Limpiar formulario')}</button>
            <button type="button" className="btn" onClick={() => void
  leaveForm()}>{tx('Cancelar')}</button>
            <button type="submit" className="btn primary" disabled={!ready}>{busy === 'save' ? tx('Guardando…') : editing ? tx('Guardar cambios') : tx('Registrar personal →')}</button>
          </div>
        </div>
      </form>
      </div>
      {dialog}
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
    void
  apiClient.getBlob(`/api/v1/employees/${id}/photo`).then((blob) => {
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
  return url ? <img src={url} alt="" className={size} />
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
    temporaryStartDate: row.temporaryStartDate ?? '',
    temporaryEndDate: row.temporaryEndDate ?? '',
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
  if (form.employmentType === 'TEMPORAL') {
    payload.temporaryStartDate = form.temporaryStartDate
    payload.temporaryEndDate = form.temporaryEndDate
  } else {
    payload.temporaryStartDate = null
    payload.temporaryEndDate = null
  }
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
  if (typeof value !== 'object' || value === null || !('id' in value) || !('name' in value))
  return false
  const row = value as { id: unknown; name: unknown; companyId?: unknown }
  return typeof row.id === 'string' && typeof row.name === 'string' && (row.companyId === undefined || typeof row.companyId === 'string')
}

function daysFrom(schedule: WeekSchedule | null): WeekDay[] {
  const blank = blankWeek()
  if (!schedule)
  return blank
  return blank.map((day) => {
    const stored = schedule.days.find((item) => item.weekday === day.weekday)
    if (!stored)
  return day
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
  if (form.documentType === 'DNI')
  return /^\d{8}$/.test(number)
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
  if (form.employmentType === 'TEMPORAL') {
    if (!form.temporaryStartDate) errors.temporaryStartDate = 'Este campo es obligatorio.'
    if (!form.temporaryEndDate) errors.temporaryEndDate = 'Este campo es obligatorio.'
    if (form.temporaryStartDate && form.temporaryEndDate && form.temporaryEndDate < form.temporaryStartDate) {
      errors.temporaryEndDate = 'La fecha de fin no puede ser anterior a la fecha de inicio.'
    }
  }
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
        const label = tx('Contacto {v0}', { v0: contact.slot })
        if (!contact.firstName.trim()) errors[tx('contact-{v0}-firstName', { v0: index })] = tx('{v0}: ingresa los nombres.', { v0: label })
        if (!contact.paternalSurname.trim()) errors[tx('contact-{v0}-paternalSurname', { v0: index })] = tx('{v0}: ingresa el apellido paterno.', { v0: label })
        if (!contact.relationship) errors[`contact-${index}-relationship`] = tx('{v0}: selecciona el parentesco.', { v0: label })
        const phoneDigits = contact.phone.replace(/\D/g, '')
        if (phoneDigits.length < 7 || phoneDigits.length > 15) errors[`contact-${index}-phone`] = tx('{v0}: ingresa un teléfono válido.', { v0: label })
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
      errors[`day-${day.weekday}`] = tx('{v0}: la hora de salida debe ser posterior a la hora de entrada.', { v0: WEEKDAY[day.weekday] })
    }
  }
  return errors
}

function salaryMessage(amount: string, currency: string): string | null {
  if (!amount.trim() && !currency)
  return null
  if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || Number(amount) < 0)
  return tx('Ingresa un monto numérico igual o mayor que cero.')
  if (currency !== 'PEN' && currency !== 'USD')
  return tx('Seleccione soles o dólares.')
  return null
}

function messageOf(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : tx('No se pudo completar la operación.')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isLookup(value: unknown): value is Lookup {
  return isRecord(value) && (typeof value.firstName === 'string' || typeof value.legalName === 'string' || typeof value.address === 'string' || value.firstName === null)
}
