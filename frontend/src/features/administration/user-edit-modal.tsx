import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { companyLabel, commonDelegable, samePermissions } from './user-registration.ts'
import {
  accessError,
  accountState,
  countLabel,
  initials,
  pendingText,
  useUserDialog,
  type AccessPermission,
  type UserEditData,
} from './user-access.ts'
import { Chevron } from './user-detail-drawer.tsx'
import './user-access.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type Section = 'personal' | 'companies' | 'role' | 'permissions' | 'security' | 'summary'
type FieldName = 'firstName' | 'lastName' | 'email' | 'phone' | 'companies' | 'defaultCompany' | 'role' | 'permissions'
type Errors = Partial<Record<FieldName, string>>

interface FormState {
  firstName: string
  lastName: string
  email: string
  phone: string
  companyIds: string[]
  defaultCompanyId: string
  roleId: string
  permissions: string[]
  applyRoleTemplate: boolean
  isActive: boolean
}

export function UserEditModal({ userId, onClose, onSaved }: {
  userId: string
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [data, setData] = useState<UserEditData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const ref = useUserDialog(onClose, !data)

  useEffect(() => {
    let active = true
    setError(null)
    void
  apiClient.getJson(`/api/v1/users/${userId}/edit`).then((body) => {
      if (active) setData(body as UserEditData)
    }).catch((caught: unknown) => {
      if (active) setError(accessError(caught))
    })
    return () => { active = false }
  }, [userId, attempt])

  if (data)
  return <Editor data={data} onClose={onClose} onSaved={onSaved} />
  return (
    <div className="ua-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="ua-editor" ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="ua-edit-loading" onClick={(event) => event.stopPropagation()}>
        <header className="ua-head">
          <div><h3 id="ua-edit-loading">{tx('Editar usuario')}</h3><p>{tx('Actualiza los datos, empresas y permisos de acceso de esta cuenta')}</p></div>
          <button type="button" className="btn icon" aria-label={tx('Cerrar')} onClick={onClose}>×</button>
        </header>
        <div className="ua-body">
          {error ? (
            <div className="ua-alert error" role="alert">
              <span>{error}</span>
              <button type="button" className="btn" onClick={() => setAttempt((value) => value + 1)}>{tx('Reintentar')}</button>
            </div>
          ) : <p className="ua-muted" role="status">{tx('Cargando datos, empresas y permisos actuales…')}</p>}
        </div>
        <footer className="ua-foot"><div /><button type="button" className="btn" onClick={onClose}>{tx('Cancelar')}</button></footer>
      </div>
    </div>
  )
}

function initialForm(data: UserEditData): FormState {
  const p = data.profile
  return {
    firstName: p.firstName,
    lastName: p.lastName,
    email: p.email,
    phone: p.phone ?? '',
    companyIds: p.companies.map((company) => company.companyId),
    defaultCompanyId: p.defaultCompanyId ?? '',
    roleId: p.roleId ?? '',
    permissions: [...p.permissions],
    applyRoleTemplate: false,
    isActive: p.isActive && p.accountStatus === 'ACTIVE',
  }
}

function Editor({ data, onClose, onSaved }: {
  data: UserEditData
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const { profile, options } = data
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const [initial] = useState(() => initialForm(data))
  const [form, setForm] = useState<FormState>(initial)
  const [errors, setErrors] = useState<Errors>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [pendingRole, setPendingRole] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<'discard' | 'save' | null>(null)
  const [acknowledgePending, setAcknowledgePending] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [resettingPassword, setResettingPassword] = useState(false)
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null)
  const confirmationRef = useRef<HTMLDivElement>(null)

  const catalog = options.permissions
  const byCode = new Map(catalog.map((permission) => [permission.code, permission]))
  const detailPermissions = new Map(profile.catalog.permissions.map((permission) => [permission.code, permission]))
  const label = (code: string) => byCode.get(code)?.name ?? detailPermissions.get(code)?.name ?? tx('Permiso adicional del sistema')

  const companyInfo = (id: string) => {
    const available = options.companies.find((company) => company.id === id)
    if (available)
  return available
    const assigned = profile.companies.find((company) => company.companyId === id)
    return assigned
      ? { id, legalName: assigned.legalName, tradeName: assigned.tradeName, code: assigned.code, taxId: assigned.taxId, isActive: assigned.isActive, delegablePermissions: [] as string[] }
      : { id, legalName: 'Empresa no disponible', tradeName: null, code: '', taxId: null, isActive: false, delegablePermissions: [] as string[] }
  }
  const companyName = (id: string) => companyLabel(companyInfo(id))

  const selectedCompanies = form.companyIds
    .map((id) => options.companies.find((company) => company.id === id))
    .filter((company) => company !== undefined)
  const delegable = profile.canEditAccess ? commonDelegable(selectedCompanies) : []
  const allowed = new Set(delegable)
  const mandatory = new Set(catalog.filter((permission) => permission.mandatory).map((permission) => permission.code))
  const selected = new Set(form.permissions)
  const currentRole = options.roles.find((role) => role.id === form.roleId)
  const roleChanged = form.roleId !== initial.roleId
  const base = new Set(
    !roleChanged && profile.roles.length > 1
      ? [...profile.inheritedPermissions, ...profile.removedPermissions]
      : currentRole?.permissions ?? [],
  )

  const personalChanges = (['firstName', 'lastName', 'email', 'phone'] as const).filter((key) => {
    const normalize = (value: string) => key === 'email' ? value.trim().toLowerCase() : value.trim()
    return normalize(form[key]) !== normalize(initial[key])
  })
  const addedCompanies = form.companyIds.filter((id) => !initial.companyIds.includes(id))
  const removedCompanies = initial.companyIds.filter((id) => !form.companyIds.includes(id))
  const defaultChanged = form.defaultCompanyId !== initial.defaultCompanyId
  const addedPermissions = form.permissions.filter((code) => !initial.permissions.includes(code))
  const removedPermissions = initial.permissions.filter((code) => !form.permissions.includes(code))
  const accessChanged =
    roleChanged || addedCompanies.length > 0 || removedCompanies.length > 0 || defaultChanged ||
    !samePermissions(form.permissions, initial.permissions) || form.applyRoleTemplate
  const statusChanged = form.isActive !== initial.isActive
  const dirty =
    accessChanged ||
    statusChanged ||
    form.firstName !== initial.firstName ||
    form.lastName !== initial.lastName ||
    form.email !== initial.email ||
    form.phone !== initial.phone
  const hasChanges = accessChanged || personalChanges.length > 0 || statusChanged

  const initialPermissions = new Set(initial.permissions)
  const addedModules = options.modules.filter((module) =>
    module.permissions.some((code) => selected.has(code)) &&
    !module.permissions.some((code) => initialPermissions.has(code)),
  )
  const removedModules = options.modules.filter((module) =>
    !module.permissions.some((code) => selected.has(code)) &&
    module.permissions.some((code) => initialPermissions.has(code)),
  )
  const removedModulePermissions = new Set(removedModules.flatMap((module) => module.permissions))
  const otherRemovedPermissions = removedPermissions.filter((code) => !removedModulePermissions.has(code))
  const addedModulePermissions = new Set(addedModules.flatMap((module) => module.permissions))
  const otherAddedPermissions = addedPermissions.filter((code) => !addedModulePermissions.has(code))
  const enabledModules = options.modules.filter((module) => module.permissions.some((code) => selected.has(code))).length
  const pendingRemovals = removedCompanies.filter((id) => pendingText(profile.pending[id]))
  const losesGlobal =
    profile.globalAccess &&
    accessChanged &&
    (removedCompanies.length > 0 || currentRole?.code !== 'general_administrator')
  const important =
    roleChanged || removedCompanies.length > 0 || removedPermissions.length > 0 ||
    addedCompanies.length > 0 || addedPermissions.length > 0 || defaultChanged ||
    personalChanges.includes('email') || form.applyRoleTemplate

  function requestClose() {
    if (savingRef.current) return
    if (confirmation) {
      setConfirmation(null)
      return
    }
    if (dirty) setConfirmation('discard')
    else onClose()
  }
  const ref = useUserDialog(requestClose)

  useEffect(() => {
    if (confirmation) {
      confirmationRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      confirmationRef.current?.focus({ preventScroll: true })
    }
  }, [confirmation])

  async function resetPassword() {
    setPasswordError(null)
    setPasswordNotice(null)
    if (newPassword.length < 12 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPasswordError(tx('La contraseña debe tener entre 12 y 128 caracteres e incluir al menos una letra y un número.'))
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(tx('Las contraseñas no coinciden.'))
      return
    }
    setResettingPassword(true)
    try {
      await apiClient.postJson(`/api/v1/users/${profile.id}/password`, { password: newPassword, confirmPassword })
      setNewPassword('')
      setConfirmPassword('')
      setGeneratedPassword(null)
      setPasswordNotice(tx('La contraseña se restableció correctamente. Las sesiones abiertas de esta cuenta fueron revocadas.'))
    } catch (caught) {
      setPasswordError(accessError(caught))
    } finally {
      setResettingPassword(false)
    }
  }

  function go(section: Section) {
    const element = document.getElementById(`ua-edit-${section}`)
    element?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    element?.focus({ preventScroll: true })
  }

  function update(patch: Partial<FormState>) {
    setForm((current) => ({ ...current, ...patch }))
    setConfirmation(null)
  }

  function setCompanies(ids: string[]) {
    const nextDefault = ids.includes(form.defaultCompanyId) ? form.defaultCompanyId : ids.length === 1 ? ids[0]! : ''
    update({ companyIds: ids, defaultCompanyId: nextDefault })
    setErrors((current) => ({ ...current, companies: undefined, defaultCompany: undefined }))
    setAcknowledgePending(false)
  }

  function templateFor(roleId: string, preserve: boolean): string[] {
    const role = options.roles.find((item) => item.id === roleId)
  if (!role)
  return []
  const result = new Set<string>()
    for (const code of [...role.permissions, ...mandatory]) {
      if (allowed.has(code) || (selected.has(code) && !allowed.has(code))) result.add(code)
    }
    // Conservar los permisos bloqueados que la cuenta ya tiene.
    for (const code of form.permissions) {
      if (!allowed.has(code)) result.add(code)
    }
    if (preserve) {
      const previousRole = options.roles.find((roleItem) => roleItem.id === initial.roleId)
      const previousBase = new Set(
        profile.roles.length > 1
          ? [...profile.inheritedPermissions, ...profile.removedPermissions]
          : previousRole?.permissions ?? [],
      )
      for (const code of form.permissions) {
        if (!previousBase.has(code) && allowed.has(code)) result.add(code)
      }
      for (const code of previousBase) {
        if (!selected.has(code) && allowed.has(code) && !mandatory.has(code)) result.delete(code)
      }
    }
    prune(result, catalog)
    return [...result]
  }

  function applyRole(roleId: string, preserve = false) {
    const permissions = roleId === initial.roleId && !preserve && samePermissions(templateFor(roleId, false), initial.permissions)
      ? [...initial.permissions]
      : templateFor(roleId, preserve)
    update({ roleId, permissions, applyRoleTemplate: roleId !== initial.roleId || !samePermissions(permissions, initial.permissions) })
    setPendingRole(null)
    setErrors((current) => ({ ...current, role: undefined, permissions: undefined }))
  }

  function chooseRole(roleId: string) {
    if (!roleId || roleId === form.roleId) {
      setPendingRole(null)
      return
    }
    const next = templateFor(roleId, false)
    if (!samePermissions(next, form.permissions)) {
      setPendingRole(roleId)
      return
    }
    applyRole(roleId)
  }

  function togglePermissions(codes: string[], enable: boolean) {
    const next = new Set(form.permissions)
    if (enable) {
      for (const code of codes) {
        const additions = new Set<string>()
        if (collect(code, next, additions, byCode, allowed)) additions.forEach((item) => next.add(item))
      }
    } else {
      for (const code of codes) {
        if (allowed.has(code) && !mandatory.has(code)) next.delete(code)
      }
      prune(next, catalog)
      // No retirar indirectamente permisos que el administrador no puede modificar.
      const blocked = form.permissions.filter((code) => !next.has(code) && (!allowed.has(code) || mandatory.has(code)))
      if (blocked.length > 0) {
        setErrors((current) => ({
          ...current,
          permissions: tx('No se puede retirar porque de este permiso depende «{v0}», que no tiene autorización para modificar.', { v0: label(blocked[0]!) }),
        }))
        return
      }
    }
    setErrors((current) => ({ ...current, permissions: undefined }))
    update({ permissions: [...next] })
  }

  function validate(): Errors {
    const result: Errors = {}
    if (!form.firstName.trim()) result.firstName = 'Ingresa los nombres.'
    else if (form.firstName.trim().length > 100) result.firstName = 'Los nombres admiten hasta 100 caracteres.'
    if (!form.lastName.trim()) result.lastName = 'Ingresa los apellidos.'
    else if (form.lastName.trim().length > 150) result.lastName = 'Los apellidos admiten hasta 150 caracteres.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) || form.email.trim().length > 254) {
      result.email = 'Ingresa un correo electrónico válido.'
    }
    const phone = form.phone.trim()
    if (phone && phone !== initial.phone.trim() && (phone.length > 30 || !/^\+?[0-9][0-9 ()-]{5,29}$/.test(phone))) {
      result.phone = 'Ingresa un teléfono válido, de 6 a 30 caracteres.'
    }
    if (accessChanged) {
      if (form.companyIds.length === 0 && (currentRole?.requiresCompany ?? true)) result.companies = 'Selecciona al menos una empresa asignada.'
      if (!form.defaultCompanyId || !form.companyIds.includes(form.defaultCompanyId)) {
        result.defaultCompany = 'Selecciona una empresa predeterminada entre las empresas asignadas.'
      } else if (!companyInfo(form.defaultCompanyId).isActive) {
        result.defaultCompany = 'La empresa predeterminada debe estar activa.'
      }
      if (!currentRole) result.role = 'Selecciona un rol base activo.'
      for (const code of form.permissions) {
        const permission = byCode.get(code)
        const missing = permission?.dependsOn.find((dependency) => !selected.has(dependency))
        if (missing) {
          result.permissions = tx('«{v0}» requiere «{v1}».', { v0: label(code), v1: label(missing) })
          break
        }
      }
    }
    return result
  }

  function showErrors(result: Errors) {
    setErrors(result)
    const first = Object.keys(result)[0] as FieldName | undefined
    if (!first) return
    if (['firstName', 'lastName', 'email', 'phone'].includes(first)) go('personal')
    else if (first === 'companies' || first === 'defaultCompany') go('companies')
    else if (first === 'role') go('role')
    else go('permissions')
  }

  async function save() {
    if (savingRef.current) return
    const validation = validate()
    if (Object.keys(validation).length > 0) {
      showErrors(validation)
      return
    }
    savingRef.current = true
    setSaving(true)
    setError(null)
    setErrors({})
    try {
      const response = await apiClient.putJson(`/api/v1/users/${profile.id}/edit`, {
        version: profile.version,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim() || null,
        ...(accessChanged ? {
          access: {
            roleId: form.roleId,
            companyIds: form.companyIds,
            defaultCompanyId: form.defaultCompanyId,
            permissions: form.permissions,
            applyRoleTemplate: form.applyRoleTemplate,
          },
        } : {}),
        acknowledgePending,
        ...(statusChanged ? { isActive: form.isActive } : {}),
      }) as { warning?: string | null }
      onSaved(response?.warning || tx('Los datos y accesos de la cuenta se actualizaron.'))
    } catch (caught) {
      const message = accessError(caught)
      setError(message)
      setConfirmation(null)
      if (caught instanceof ApiError) {
        const fields: Record<string, FieldName> = {
          INVALID_FIRST_NAME: 'firstName',
          INVALID_LAST_NAME: 'lastName',
          INVALID_EMAIL: 'email',
          DUPLICATE_USER: 'email',
          INVALID_PHONE: 'phone',
          COMPANY_REQUIRED: 'companies',
          INVALID_COMPANY: 'companies',
          DUPLICATE_COMPANY: 'companies',
          PENDING_ASSIGNMENTS: 'companies',
          INVALID_DEFAULT_COMPANY: 'defaultCompany',
          DEFAULT_COMPANY_REQUIRED: 'defaultCompany',
          INVALID_ROLE: 'role',
          UNKNOWN_PERMISSION: 'permissions',
          PERMISSION_DEPENDENCY: 'permissions',
          MANDATORY_PERMISSION: 'permissions',
          DUPLICATE_PERMISSION: 'permissions',
        }
        const field = fields[caught.code]
        if (field) showErrors({ [field]: message })
      }
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (savingRef.current || !profile.canEdit) return
    if (pendingRole) {
      setError(tx('Confirma o cancela el cambio de rol antes de guardar.'))
      go('role')
      return
    }
    const validation = validate()
    if (Object.keys(validation).length > 0) {
      showErrors(validation)
      return
    }
    setErrors({})
    setError(null)
    if (!hasChanges) {
      onClose()
      return
    }
    if (important) {
      setConfirmation('save')
      return
    }
    void
  save()
  }

  const state = accountState(profile)
  const unavailable = profile.companies.filter((company) => !options.companies.some((item) => item.id === company.companyId))
  const allActiveIds = options.companies.map((company) => company.id)
  const roleName = (id: string) => options.roles.find((role) => role.id === id)?.name ?? profile.roles.find((role) => role.id === id)?.name ?? tx('Sin rol')
  const fieldNames = { firstName: 'Nombres', lastName: 'Apellidos', email: 'Correo electrónico', phone: 'Teléfono' }

  function personalField(key: 'firstName' | 'lastName' | 'email' | 'phone', type = 'text', maxLength = 100) {
    const required = key !== 'phone'
    const readOnly = !profile.canEdit || (key === 'email' && !profile.canEditEmail)
    return (
      <div className="ua-field">
        <label htmlFor={`ua-${key}`}>{fieldNames[key]}{required ? ' *' : ''}</label>
        <input
          id={`ua-${key}`}
          type={type}
          value={form[key]}
          maxLength={maxLength}
          required={required}
          readOnly={readOnly}
          aria-invalid={Boolean(errors[key])}
          aria-describedby={errors[key] ? `ua-${key}-error` : undefined}
          onChange={(event) => {
            update({ [key]: event.target.value })
            setErrors((current) => ({ ...current, [key]: undefined }))
          }}
        />
        {errors[key] ? <p className="ua-error" id={`ua-${key}-error`}>{errors[key]}</p> : null}
      </div>
    )
  }

  return (
    <div className="ua-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div ref={ref} tabIndex={-1} className="ua-editor" role="dialog" aria-modal="true" aria-labelledby="ua-edit-title" onClick={(event) => event.stopPropagation()}>
        <form className="ua-form" noValidate onSubmit={submit}>
          <header className="ua-head">
            <div>
              <h3 id="ua-edit-title">{tx('Editar usuario')}</h3>
              <p>{tx('Actualiza los datos, empresas y permisos de acceso de esta cuenta')}</p>
              <div className="ua-edit-person">
                <span className="ua-avatar small" aria-hidden="true">{initials(profile)}</span>
                <strong>{profile.firstName} {profile.lastName}</strong>
                <span>{profile.email}</span>
                <span className={`ua-badge ${state.tone}`}>{state.label}</span>
              </div>
            </div>
            <button type="button" className="btn icon" aria-label={tx('Cerrar')} disabled={saving} onClick={requestClose}>×</button>
          </header>

          <div className="ua-body">
            <nav className="ua-nav" aria-label={tx('Secciones de edición')}>
              {([
                ['personal', tx('1. Datos personales')],
                ['companies', tx('2. Empresas asignadas')],
                ['role', tx('3. Rol base')],
                ['permissions', tx('4. Permisos por módulo')],
                ['security', tx('5. Seguridad y credenciales')],
                ['summary', tx('6. Resumen de cambios')],
              ] as const).map(([key, name]) => (
                <button type="button" key={key} onClick={() => go(key)}>{name}</button>
              ))}
            </nav>

            {profile.editRestriction ? <div className="ua-alert warning">{profile.editRestriction}</div> : null}

            <fieldset className="ua-fieldset" disabled={saving || !profile.canEdit}>
              <EditSection id="personal" number={1} title={tx('Datos personales y de cuenta')}>
                {profile.employee ? (
                  <div className="ua-employee">
                    <div>
                      <strong>{tx('Personal vinculado:')} {profile.employee.name}</strong>
                      <span>{profile.employee.documentType} {profile.employee.documentNumber} · {profile.employee.jobTitle}</span>
                      <span>{[profile.employee.area, profile.employee.company].filter(Boolean).join(' · ')}</span>
                      <small>{tx('Los cambios de esta ventana afectan únicamente a la cuenta. El expediente del trabajador se modifica en Personal y conserva su vínculo.')}</small>
                    </div>
                    {session?.permissions.includes('staff.view') ? (
                      <Link to="/personal" target="_blank" rel="noopener noreferrer">{tx('Abrir Personal')}</Link>
                    ) : null}
                  </div>
                ) : null}
                <div className="ua-personal">
                  {personalField('firstName', 'text', 100)}
                  {personalField('lastName', 'text', 150)}
                  {personalField('email', 'email', 254)}
                  {personalField('phone', 'tel', 30)}
                </div>
                {personalChanges.includes('email') ? (
                  <p className="ua-alert warning">
                    {tx('Al cambiar el correo se cerrarán las sesiones del usuario.')}
                    {profile.accountStatus === 'PENDING_ACTIVATION' ? tx(' Se enviará una nueva invitación al correo actualizado.') : ''}
                  </p>
                ) : null}
                <div className="ua-status-row">
                  <div>
                    <strong>{tx('Estado de la cuenta')}</strong>
                    <p className="ua-description">{tx('Un usuario inactivo no puede iniciar sesión. Al desactivarlo se revocan sus sesiones abiertas.')}</p>
                  </div>
                  <div className="ua-field">
                    <label htmlFor="ua-account-status">{tx('Estado')}</label>
                    <select
                      id="ua-account-status"
                      value={form.isActive ? 'ACTIVE' : 'INACTIVE'}
                      disabled={profile.isSelf || profile.accountStatus === 'PENDING_ACTIVATION'}
                      onChange={(event) => update({ isActive: event.target.value === 'ACTIVE' })}
                    >
                      <option value="ACTIVE">{tx('Activo')}</option>
                      <option value="INACTIVE">{tx('Inactivo')}</option>
                    </select>
                  </div>
                </div>
                {profile.isSelf ? <p className="ua-muted">{tx('No puede desactivar su propia cuenta desde esta pantalla.')}</p> : null}
                {profile.accountStatus === 'PENDING_ACTIVATION' ? <p className="ua-muted">{tx('La cuenta pendiente de activación debe aceptar la invitación antes de cambiar su estado.')}</p> : null}
                {statusChanged && !form.isActive ? <p className="ua-alert warning">{tx('Al guardar, el usuario quedará inactivo y perderá el acceso de inmediato.')}</p> : null}
              </EditSection>

              <EditSection id="companies" number={2} title={tx('Empresas asignadas')} description={tx('Define en qué empresas podrá consultar información y realizar operaciones')}>
                {!profile.canEditAccess && profile.canEdit ? (
                  <p className="ua-alert info">{tx('No puedes modificar tu propio rol, tus empresas ni tus permisos.')}</p>
                ) : null}
                {profile.globalAccess ? (
                  <p className="ua-alert info">{tx('Esta cuenta conserva el alcance corporativo de administrador general. Si retiras una empresa o cambias el rol, quedará limitada a las empresas seleccionadas.')}</p>
                ) : null}
                <div className="ua-toolbar">
                  <strong>{countLabel(form.companyIds.length, 'empresa seleccionada', 'empresas seleccionadas')}</strong>
                  {profile.canEditAccess ? (
                    <div className="ua-tags">
                      {currentRole?.canSelectAllCompanies !== false ? (
                        <button type="button" className="btn soft" onClick={() => setCompanies([
                          ...new Set([...form.companyIds, ...allActiveIds]),
                        ])}>{tx('Seleccionar todas')}</button>
                      ) : null}
                      <button type="button" className="btn" onClick={() => setCompanies([])}>{tx('Limpiar selección')}</button>
                    </div>
                  ) : null}
                </div>
                <div className="ua-company-options">
                  {options.companies.map((company) => {
                    const checked = form.companyIds.includes(company.id)
                    return (
                      <label key={company.id} className={`ua-option ${checked ? 'selected' : ''} ${!profile.canEditAccess ? 'locked' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!profile.canEditAccess}
                          onChange={() => setCompanies(checked ? form.companyIds.filter((id) => id !== company.id) : [...form.companyIds, company.id])}
                        />
                        <span className="ua-option-text">
                          <strong>{companyLabel(company)}</strong>
                          <small>{company.taxId ? `RUC ${company.taxId}` : tx('Código {v0}', { v0: company.code })}</small>
                        </span>
                        {checked && form.defaultCompanyId === company.id ? <span className="ua-badge view">{tx('Predeterminada')}</span> : null}
                      </label>
                    )
                  })}
                </div>
                {options.companies.length === 0 ? <p className="ua-muted">{tx('No hay empresas activas disponibles para asignar.')}</p> : null}
                {unavailable.map((company) => (
                  <div className="ua-alert warning" key={company.companyId}>
                    <span>
                      {companyLabel(company)}: {company.isActive ? tx('empresa no disponible para asignación') : tx('empresa inactiva')}.
                      {form.companyIds.includes(company.companyId) ? '' : tx(' Se retirará al guardar.')}
                    </span>
                    {profile.canEditAccess ? (
                      <button type="button" className="btn" onClick={() => setCompanies(
                        form.companyIds.includes(company.companyId)
                          ? form.companyIds.filter((id) => id !== company.companyId)
                          : [...form.companyIds, company.companyId],
                      )}>{form.companyIds.includes(company.companyId) ? tx('Retirar empresa') : tx('Deshacer retiro')}</button>
                    ) : null}
                  </div>
                ))}
                {removedCompanies.map((id) => (
                  <p className="ua-alert warning" key={id}>
                    {tx('El usuario perderá acceso a los registros de')} {companyName(id)}.
                    {pendingText(profile.pending[id]) ? tx(' Tiene {v0}. Estas asignaciones se conservarán para que otro responsable las gestione.', { v0: pendingText(profile.pending[id]) }) : ''}
                  </p>
                ))}
                {errors.companies ? <p className="ua-error" role="alert">{errors.companies}</p> : null}
                <div className="ua-field ua-default">
                  <label htmlFor="ua-default-company">{tx('Empresa predeterminada *')}</label>
                  <select
                    id="ua-default-company"
                    value={form.defaultCompanyId}
                    disabled={!profile.canEditAccess}
                    aria-invalid={Boolean(errors.defaultCompany)}
                    aria-describedby={errors.defaultCompany ? 'ua-default-error' : undefined}
                    onChange={(event) => {
                      update({ defaultCompanyId: event.target.value })
                      setErrors((current) => ({ ...current, defaultCompany: undefined }))
                    }}
                  >
                    <option value="">{tx('Seleccionar empresa predeterminada')}</option>
                    {form.companyIds.filter((id) => companyInfo(id).isActive).map((id) => (
                      <option key={id} value={id}>{companyName(id)}</option>
                    ))}
                  </select>
                  {errors.defaultCompany ? <p className="ua-error" id="ua-default-error">{errors.defaultCompany}</p> : null}
                </div>
              </EditSection>

              <EditSection id="role" number={3} title={tx('Rol base')} description={tx('El rol base define la plantilla inicial de permisos. Puedes ajustar cada permiso para esta cuenta.')}>
                {profile.roles.length > 1 ? (
                  <div className="ua-alert warning">
                    <div>
                      <strong>{tx('Esta cuenta tiene distintos roles según la empresa.')}</strong>
                      <ul>
                        {profile.roleAssignments.map((assignment, index) => (
                          <li key={`${assignment.roleId}-${index}`}>{assignment.companyName ?? tx('Plataforma')}: {assignment.roleName}</li>
                        ))}
                      </ul>
                      <span>{tx('Si guardas cambios de acceso, el rol base seleccionado se aplicará a todas las empresas seleccionadas.')}</span>
                    </div>
                  </div>
                ) : null}
                <div className="ua-field">
                  <label htmlFor="ua-role">{tx('Rol base *')}</label>
                  <select
                    id="ua-role"
                    value={pendingRole ?? form.roleId}
                    disabled={!profile.canEditAccess}
                    onChange={(event) => chooseRole(event.target.value)}
                    aria-invalid={Boolean(errors.role)}
                  >
                    <option value="" disabled>{tx('Seleccionar rol')}</option>
                    {options.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                  </select>
                  {currentRole?.description ? <p className="ua-muted">{currentRole.description}</p> : null}
                  {errors.role ? <p className="ua-error">{errors.role}</p> : null}
                </div>
                {pendingRole ? (
                  <div className="ua-alert warning ua-stack" role="alert">
                    <strong>{tx('¿Cambiar el rol a')} {roleName(pendingRole)}?</strong>
                    <span>
                      {tx('La plantilla sugerida cambiará y sustituirá los permisos actuales')}
                      {isCustomized(form.permissions, base) ? tx(', incluidas las personalizaciones de esta cuenta') : ''}{tx('. El cambio se guardará únicamente al confirmar la edición completa.')}
                    </span>
                    <div className="ua-tags">
                      <button type="button" className="btn primary" onClick={() => applyRole(pendingRole)}>{tx('Aplicar plantilla del rol')}</button>
                      {isCustomized(form.permissions, base) ? (
                        <button type="button" className="btn" onClick={() => applyRole(pendingRole, true)}>{tx('Conservar personalizaciones')}</button>
                      ) : null}
                      <button type="button" className="btn" onClick={() => setPendingRole(null)}>{tx('Cancelar cambio')}</button>
                    </div>
                  </div>
                ) : null}
                <div className="ua-legend">
                  <span className="ua-badge inherited">{tx('Heredado del rol:')} {[...base].filter((code) => selected.has(code)).length}</span>
                  <span className="ua-badge custom">{tx('Agregados a la cuenta:')} {form.permissions.filter((code) => !base.has(code)).length}</span>
                  <span className="ua-badge inactive">{tx('Retirados del rol:')} {[...base].filter((code) => !selected.has(code)).length}</span>
                </div>
              </EditSection>

              <EditSection id="permissions" number={4} title={tx('Permisos por módulo')} description={tx('Selecciona las acciones que podrá realizar este usuario')}>
                <div className="ua-indicators two" aria-live="polite">
                  <div><strong>{enabledModules}</strong><span>{tx('Módulos habilitados')}</span></div>
                  <div><strong>{form.permissions.length}</strong><span>{tx('Permisos seleccionados')}</span></div>
                </div>
                {form.companyIds.length === 0 && profile.canEditAccess ? (
                  <p className="ua-alert warning">{tx('Selecciona al menos una empresa para editar los permisos.')}</p>
                ) : null}
                {errors.permissions ? <p className="ua-error" role="alert">{errors.permissions}</p> : null}
                <div className="ua-modules">
                  {options.modules.map((module) => {
                    const count = module.permissions.filter((code) => selected.has(code)).length
                    const editable = module.permissions.filter((code) => allowed.has(code) && !mandatory.has(code))
                    const allEditable = editable.length > 0 && editable.every((code) => selected.has(code))
  return (
                      <details className="ua-module" key={module.code}>
                        <summary>
                          <span className="ua-module-name">{module.name}</span>
                          <span className={`ua-badge ${count === 0 ? 'inactive' : count === module.permissions.length ? 'active' : 'pending'}`}>
                            {count === 0 ? tx('Sin acceso') : count === module.permissions.length ? tx('Habilitado') : tx('Selección parcial')}
                          </span>
                          <span className="ua-count">{count} de {module.permissions.length}</span>
                          <Chevron />
                        </summary>
                        <div className="ua-module-body">
                          <label className="ua-module-select">
                            <ModuleCheckbox
                              checked={allEditable}
                              partial={count > 0 && !allEditable}
                              disabled={editable.length === 0}
                              onChange={() => togglePermissions(editable, !allEditable)}
                            />
                            <span>{tx('Seleccionar todos los permisos editables de')} {module.name}</span>
                          </label>
                          <div className="ua-edit-permissions">
                            {(module.sections && module.sections.length > 0 ? module.sections : [{ code: module.code, name: '', permissions: module.permissions }]).map((section) => (
                              <div key={section.code}>
                                {section.name ? <p className="ua-muted">{section.name}</p> : null}
                                {section.permissions.map((code) => {
                              const permission = byCode.get(code)
                              if (!permission)
  return null
                              const checked = selected.has(code)
                              const isMandatory = mandatory.has(code)
                              const missing = permission.dependsOn.filter((dependency) => !selected.has(dependency))
                              const locked = !profile.canEditAccess || isMandatory || !allowed.has(code) || (!checked && missing.length > 0)
                              let reason = ''
                              if (isMandatory) reason = 'Permiso obligatorio: no se puede retirar.'
                              else if (profile.canEditAccess && !allowed.has(code)) reason = 'No tienes autorización para conceder ni retirar este permiso en las empresas seleccionadas.'
                              else if (missing.length > 0) reason = tx('Requiere: {v0}.', { v0: missing.map(label).join(', ') })
                              const origin = base.has(code)
                                ? checked ? tx('Heredado del rol') : tx('Retirado del rol')
                                : checked ? tx('Personalizado') : ''
                              return (
                                <label key={code} className={`ua-option permission ${checked ? 'selected' : ''} ${locked ? 'locked' : ''}`}>
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={locked}
                                    onChange={() => togglePermissions([code], !checked)}
                                  />
                                  <span className="ua-option-text">
                                    <strong>{permission.name}</strong>
                                    {permission.description ? <small>{permission.description}</small> : null}
                                    {permission.dependsOn.length > 0 ? <small>{tx('Requiere:')} {permission.dependsOn.map(label).join(', ')}</small> : null}
                                    {profile.localizedPermissions.includes(code) && checked && !roleChanged ? (
                                      <small>{tx('Concesión directa limitada a las empresas donde ya estaba asignada.')}</small>
                                    ) : null}
                                    {reason ? <small className="ua-lock">{reason}</small> : null}
                                  </span>
                                  <span className="ua-tags">
                                    <span className={`ua-badge ${permission.action === 'manage' || permission.action === 'edit' || permission.action === 'delete' ? 'manage' : 'view'}`}>
                                      {permission.action === 'delete' ? tx('Eliminación') : permission.action === 'manage' || permission.action === 'edit' ? tx('Administración') : tx('Consulta')}
                                    </span>
                                    {origin ? <span className={`ua-badge ${base.has(code) ? 'inherited' : 'custom'}`}>{origin}</span> : null}
                                  </span>
                                </label>
                              )
                            })}
                              </div>
                            ))}
                          </div>
                        </div>
                      </details>
                    )
                  })}
                </div>
              </EditSection>

              <EditSection id="security" number={5} title={tx('Seguridad y credenciales')} description={tx('Restablezca la contraseña de acceso. La contraseña actual no se muestra ni se puede recuperar.')}>
                {profile.accountStatus === 'PENDING_ACTIVATION' ? (
                  <p className="ua-alert info">{tx('La contraseña se define cuando el usuario acepta la invitación.')}</p>
                ) : (
                  <>
                    <p className="ua-muted">{tx('La contraseña se almacena protegida. Asigne una nueva y confírmela para restablecer el acceso.')}</p>
                    <div className="ua-password-grid">
                      <div className="ua-field">
                        <label htmlFor="ua-new-password">{tx('Nueva contraseña')}</label>
                        <input id="ua-new-password" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => { setNewPassword(event.target.value); setPasswordError(null); setPasswordNotice(null) }} />
                      </div>
                      <div className="ua-field">
                        <label htmlFor="ua-confirm-password">{tx('Confirmar nueva contraseña')}</label>
                        <input id="ua-confirm-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setPasswordError(null); setPasswordNotice(null) }} />
                      </div>
                    </div>
                    {generatedPassword ? <p className="ua-generated">{tx('Contraseña generada:')} <strong>{generatedPassword}</strong>{tx('. Cópiela ahora; no se volverá a mostrar.')}</p> : null}
                    {passwordError ? <p className="ua-error" role="alert">{passwordError}</p> : null}
                    {passwordNotice ? <p className="ua-alert info">{passwordNotice}</p> : null}
                    <div className="ua-password-actions">
                      <button type="button" className="btn" disabled={resettingPassword} onClick={() => {
                        const generated = generateSecurePassword()
                        setGeneratedPassword(generated)
                        setNewPassword(generated)
                        setConfirmPassword(generated)
                        setPasswordError(null)
                      }}>{tx('Generar contraseña segura')}</button>
                      <button type="button" className="btn primary" disabled={resettingPassword} onClick={() => void
  resetPassword()}>
                        {resettingPassword ? tx('Restableciendo…') : tx('Restablecer contraseña')}
                      </button>
                    </div>
                  </>
                )}
              </EditSection>

              <EditSection id="summary" number={6} title={tx('Resumen de cambios')}>
                {!hasChanges ? <p className="ua-muted">{tx('Todavía no hay cambios para guardar.')}</p> : (
                  <div className="ua-changes">
                    {personalChanges.length > 0 ? (
                      <Change title={tx('Datos personales y de cuenta')} onEdit={() => go('personal')}>
                        <ul>{personalChanges.map((key) => (
                          <li key={key}>{fieldNames[key]}: {initial[key] || tx('Sin dato')} → <strong>{form[key].trim() || tx('Sin dato')}</strong></li>
                        ))}</ul>
                      </Change>
                    ) : null}
                    {statusChanged ? (
                      <Change title={tx('Estado de la cuenta')} onEdit={() => go('personal')}>
                        <span>{initial.isActive ? tx('Activo') : tx('Inactivo')} → <strong>{form.isActive ? tx('Activo') : tx('Inactivo')}</strong></span>
                      </Change>
                    ) : null}
                    {roleChanged ? (
                      <Change title={tx('Rol base')} onEdit={() => go('role')}>
                        <span>{profile.roles.map((role) => role.name).join(', ') || tx('Sin rol')} → <strong>{roleName(form.roleId)}</strong></span>
                      </Change>
                    ) : null}
                    {addedCompanies.length > 0 ? (
                      <Change title={tx('Empresas agregadas')} onEdit={() => go('companies')}>
                        <Chips items={addedCompanies.map((id) => ({ key: id, text: companyName(id) }))} tone="active" />
                      </Change>
                    ) : null}
                    {removedCompanies.length > 0 ? (
                      <Change title={tx('Empresas retiradas')} onEdit={() => go('companies')}>
                        <Chips items={removedCompanies.map((id) => ({ key: id, text: companyName(id) }))} tone="danger" />
                      </Change>
                    ) : null}
                    {defaultChanged ? (
                      <Change title={tx('Empresa predeterminada')} onEdit={() => go('companies')}>
                        <span>{initial.defaultCompanyId ? companyName(initial.defaultCompanyId) : tx('Sin empresa')} → <strong>{form.defaultCompanyId ? companyName(form.defaultCompanyId) : tx('Sin seleccionar')}</strong></span>
                      </Change>
                    ) : null}
                    {addedModules.length > 0 ? (
                      <Change title={tx('Módulos habilitados agregados')} onEdit={() => go('permissions')}>
                        <Chips items={addedModules.map((module) => ({ key: module.code, text: `${module.name} (${module.permissions.filter((code) => selected.has(code)).length})` }))} tone="active" />
                      </Change>
                    ) : null}
                    {otherAddedPermissions.length > 0 ? (
                      <Change title={tx('Otros permisos agregados')} onEdit={() => go('permissions')}>
                        <Chips items={otherAddedPermissions.map((code) => ({ key: code, text: label(code) }))} tone="active" />
                      </Change>
                    ) : null}
                    {removedPermissions.length > 0 ? (
                      <Change title={tx('Módulos o permisos retirados')} onEdit={() => go('permissions')}>
                        <Chips items={[
                          ...removedModules.map((module) => ({ key: `module-${module.code}`, text: tx('Módulo {v0} ({v1})', { v0: module.name, v1: module.permissions.filter((code) => initialPermissions.has(code)).length }) })),
                          ...otherRemovedPermissions.map((code) => ({ key: code, text: label(code) })),
                        ]} tone="danger" />
                      </Change>
                    ) : null}
                    {form.applyRoleTemplate && !roleChanged && addedPermissions.length === 0 && removedPermissions.length === 0 ? (
                      <Change title={tx('Plantilla de permisos')} onEdit={() => go('role')}><span>{tx('Se aplicará la plantilla del rol seleccionado.')}</span></Change>
                    ) : null}
                  </div>
                )}
                <p className="ua-total">{tx('Total de permisos resultantes:')} <strong>{form.permissions.length}</strong></p>
              </EditSection>
            </fieldset>

            {confirmation ? (
              <div ref={confirmationRef} tabIndex={-1} className="ua-confirm" role="alertdialog" aria-labelledby="ua-confirm-title">
                {confirmation === 'discard' ? (
                  <>
                    <h4 id="ua-confirm-title">{tx('¿Descartar los cambios?')}</h4>
                    <p>{tx('Las modificaciones realizadas no se guardarán.')}</p>
                    <div className="ua-tags end">
                      <button type="button" className="btn" onClick={() => setConfirmation(null)}>{tx('Seguir editando')}</button>
                      <button type="button" className="btn danger" onClick={onClose}>{tx('Descartar cambios')}</button>
                    </div>
                  </>
                ) : (
                  <>
                    <h4 id="ua-confirm-title">{tx('¿Guardar los cambios de esta cuenta?')}</h4>
                    <p>
                      {profile.firstName} {profile.lastName} {tx('tendrá')} {countLabel(form.companyIds.length, 'empresa asignada', 'empresas asignadas')} y {countLabel(form.permissions.length, 'permiso', 'permisos')}.
                      {accessChanged ? tx(' Los nuevos accesos se aplicarán desde la siguiente solicitud de sus sesiones abiertas.') : ''}
                    </p>
                    {removedCompanies.length > 0 ? <p>{tx('Perderá acceso a:')} {removedCompanies.map(companyName).join(', ')}.</p> : null}
                    {removedPermissions.length > 0 ? <p>{tx('Se retirarán')} {countLabel(removedPermissions.length, 'permiso', 'permisos')}.</p> : null}
                    {losesGlobal ? <p>{tx('La cuenta dejará de tener alcance corporativo global.')}</p> : null}
                    {pendingRemovals.length > 0 ? (
                      <label className="ua-ack">
                        <input type="checkbox" checked={acknowledgePending} disabled={saving} onChange={(event) => setAcknowledgePending(event.target.checked)} />
                        <span>{tx('Entiendo que existen asignaciones pendientes en las empresas retiradas y que deberán ser atendidas por otro responsable.')}</span>
                      </label>
                    ) : null}
                    <div className="ua-tags end">
                      <button type="button" className="btn" disabled={saving} onClick={() => { setConfirmation(null); go('summary') }}>{tx('Revisar cambios')}</button>
                      <button type="button" className="btn primary" disabled={saving || (pendingRemovals.length > 0 && !acknowledgePending)} onClick={() => void
  save()}>
                        {saving ? tx('Guardando…') : tx('Confirmar y guardar')}
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : null}
            {error ? <div className="ua-alert error" role="alert">{error}</div> : null}
          </div>

          <footer className="ua-foot">
            <span className="ua-muted">{saving ? tx('Guardando cambios…') : hasChanges ? tx('Hay cambios sin guardar') : ''}</span>
            <div className="ua-foot-end">
              <button type="button" className="btn" disabled={saving} onClick={() => {
                if (dirty) setConfirmation('discard')
                else onClose()
              }}>{tx('Cancelar')}</button>
              <button type="submit" className="btn primary" disabled={saving || !profile.canEdit || confirmation === 'save' || confirmation === 'discard'}>
                {saving ? tx('Guardando…') : tx('Guardar cambios')}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  )
}

function generateSecurePassword(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const alphabet = `${letters}${digits}`
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  const chars = Array.from(bytes, (value) => alphabet[value % alphabet.length]!)
  chars[0] = letters[bytes[0]! % letters.length]!
  chars[1] = digits[bytes[1]! % digits.length]!
  return chars.join('')
}

function isCustomized(permissions: readonly string[], base: ReadonlySet<string>): boolean {
  return !samePermissions(permissions, [...base])
}

function prune(selected: Set<string>, catalog: readonly AccessPermission[]) {
  const map = new Map(catalog.map((permission) => [permission.code, permission]))
  let changed = true
  while (changed) {
    changed = false
    for (const code of [...selected]) {
      const permission = map.get(code)
      if (permission?.dependsOn.some((dependency) => !selected.has(dependency))) {
        selected.delete(code)
        changed = true
      }
    }
  }
}

function collect(
  code: string,
  selected: ReadonlySet<string>, additions: Set<string>, catalog: ReadonlyMap<string, AccessPermission>, allowed: ReadonlySet<string>,
): boolean {
  if (selected.has(code) || additions.has(code))
  return true
  const permission = catalog.get(code)
  if (!permission || !allowed.has(code))
  return false
  additions.add(code)
  return permission.dependsOn.every((dependency) => collect(dependency, selected, additions, catalog, allowed))
}

function EditSection({ id, number, title, description, children }: {
  id: Section
  number: number
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="ua-section ua-card" id={`ua-edit-${id}`} tabIndex={-1} aria-labelledby={`ua-edit-${id}-title`}>
      <h4 id={`ua-edit-${id}-title`}><span className="ua-number">{number}</span>{title}</h4>
      {description ? <p className="ua-description">{description}</p> : null}
      {children}
    </section>
  )
}

function Change({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  return (
    <div className="ua-change">
      <div className="ua-change-head">
        <strong>{title}</strong>
        <button type="button" className="linkish" onClick={onEdit} aria-label={tx('Corregir: {v0}', { v0: title })}>{tx('Corregir')}</button>
      </div>
      {children}
    </div>
  )
}

function Chips({ items, tone }: { items: { key: string; text: string }[]; tone: string }) {
  return <ul className="ua-chip-list">{items.map((item) => <li key={item.key} className={`ua-badge ${tone}`}>{item.text}</li>)}</ul>
}

function ModuleCheckbox({ checked, partial, disabled, onChange }: {
  checked: boolean
  partial: boolean
  disabled: boolean
  onChange: () => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = partial
  }, [partial])
  return <input ref={ref} type="checkbox" checked={checked} disabled={disabled} onChange={onChange} />
}
