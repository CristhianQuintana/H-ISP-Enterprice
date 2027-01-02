import { useEffect, useRef, useState, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import {
  changePermissions,
  commonDelegable,
  companyCount,
  companyLabel,
  passwordErrors,
  protectedPermissions,
  retainDelegable,
  roleTemplate,
  samePermissions,
  type CredentialMode,
  type RegistrationOptions,
} from './user-registration.ts'
import './user-register-modal.css'
import { tx } from '../../shared/i18n/i18n.tsx'

interface CompanyOption { id: string; legalName: string; isActive: boolean }
interface FoundEmployee {
  id: string
  firstName: string
  lastName: string
  documentType: string
  documentNumber: string
  companyId: string
  companyName: string
  areaName: string | null
  department: string | null
  corporateEmail: string | null
  personalEmail: string | null
  hasPhoto: boolean
  userId: string | null
}

const STEPS = [
  ['Identidad y cuenta', 'Empleado y credenciales'],
  ['Roles y permisos', 'Módulos y alcance'],
  ['Revisión y envío', 'Confirmar registro'],
] as const

export function RegisterModal({ companies, busy, onClose, onSaved }: {
  companies: CompanyOption[]
  busy: boolean
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [step, setStep] = useState(1)
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<FoundEmployee[] | null>(null)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [employee, setEmployee] = useState<FoundEmployee | null>(null)
  const [email, setEmail] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [companyIds, setCompanyIds] = useState<string[]>([])
  const [options, setOptions] = useState<RegistrationOptions | null>(null)
  const [optionsError, setOptionsError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [roleCode, setRoleCode] = useState('')
  const [permissions, setPermissions] = useState<string[]>([])
  const [pendingRole, setPendingRole] = useState<string | null>(null)
  const [accessNotice, setAccessNotice] = useState<string | null>(null)
  const [credentialMode, setCredentialMode] = useState<CredentialMode>('invitation')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [credentialTouched, setCredentialTouched] = useState(false)
  const [credentialSubmitted, setCredentialSubmitted] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [checking, setChecking] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const [collapsedModules, setCollapsedModules] = useState<string[]>([])
  const bodyRef = useRef<HTMLDivElement>(null)

  const activeCompanies = options
    ? options.companies.filter((company) => company.isActive)
    : companies.filter((company) => company.isActive)
  const roles = options?.roles ?? []
  const catalog = options?.permissions ?? []
  const permissionMap = new Map(catalog.map((permission) => [permission.code, permission]))
  const selectedRole = roles.find((role) => role.code === roleCode) ?? null
  const selectedCompanies = (options?.companies ?? []).filter((company) => company.isActive && companyIds.includes(company.id))
  const defaultCompany = selectedCompanies.find((company) => company.id === companyId) ?? null
  const delegable = commonDelegable(selectedCompanies)
  const protectedCodes = protectedPermissions(catalog)
  const accountName = email.includes('@') ? email.split('@')[0] ?? '' : ''
  const dirty = Boolean(query.trim() || employee || email || roleCode || step > 1)

  useEffect(() => {
    let active = true
    void
  apiClient.getJson('/api/v1/users/registration-options').then((body) => {
      if (!active) return
      if (!isRegistrationOptions(body)) {
        setOptionsError('No se pudo consultar los roles, las empresas y los permisos.')
        return
      }
      setOptions(body)
      setOptionsError(null)
    }).catch((caught: unknown) => {
      if (active) setOptionsError(messageOf(caught, tx('No se pudo consultar los roles, las empresas y los permisos.')))
    })
    return () => { active = false }
  }, [reload])

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0
  }, [step])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || saving) return
      if (discarding) { setDiscarding(false); return }
      if (dirty) setDiscarding(true)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dirty, saving, discarding, onClose])

  function requestClose() {
    if (saving) return
    if (dirty) setDiscarding(true)
    else onClose()
  }

  async function search() {
    const text = query.trim()
    if (!text) {
      setSearchError('Ingresa un documento, nombre, apellido o correo.')
      return
    }
    setSearching(true)
    setSearchError(null)
    setResults(null)
    try {
      const params = new URLSearchParams({ q: text, page: '1', pageSize: '8' })
      const body = await apiClient.getJson(`/api/v1/employees?${params.toString()}`)
      const items = isRecord(body) && Array.isArray(body.items) ? body.items.filter(isEmployee) : []
      setResults(items)
    } catch (caught) {
      setSearchError(messageOf(caught, tx('No se pudo consultar el directorio de personal.')))
    } finally {
      setSearching(false)
    }
  }

  function link(person: FoundEmployee) {
    if (person.userId) return
    const resolved = resolveAccessEmail(person.corporateEmail, person.personalEmail)
    setEmployee(person)
    setEmail(resolved.email)
    if (employee?.id !== person.id) {
      const initial = activeCompanies.some((company) => company.id === person.companyId) ? person.companyId : ''
      updateCompanies(initial ? [initial] : [], initial)
    }
    setConfirmed(false)
    setError(null)
  }

  function updateCompanies(nextIds: string[], preferredDefault: string) {
    const nextDefault = nextIds.includes(preferredDefault) ? preferredDefault : (nextIds[0] ?? '')
    setCompanyIds(nextIds)
    setCompanyId(nextDefault)
    setConfirmed(false)
    if (options && roleCode) {
      const nextCompanies = options.companies.filter((company) => company.isActive && nextIds.includes(company.id))
      const nextDelegable = commonDelegable(nextCompanies)
      const currentTemplate = selectedRole ? roleTemplate(selectedRole, catalog, delegable) : []
      const customized = Boolean(selectedRole && !samePermissions(permissions, currentTemplate))
      if (selectedRole && !customized && selectedCompanies.length > 0) {
        const next = roleTemplate(selectedRole, catalog, nextDelegable)
        setPermissions(next)
        setAccessNotice(removedNotice(permissions, next))
      } else if (selectedRole && selectedCompanies.length === 0 && !customized) {
        setPermissions(roleTemplate(selectedRole, catalog, nextDelegable))
        setAccessNotice(null)
      } else {
        const next = retainDelegable(permissions, catalog, nextDelegable)
        setPermissions(next)
        setAccessNotice(removedNotice(permissions, next))
      }
    }
  }

  function removedNotice(before: string[], after: string[]): string | null {
    const removed = before.filter((code) => !after.includes(code))
    if (removed.length === 0)
  return null
    return tx('Se retiraron permisos que no puedes conceder en todas las empresas seleccionadas: {v0}.', { v0: removed.map(label).join(', ') })
  }

  function changeInitialCompany(id: string) {
    if (!id) {
      updateCompanies([], '')
      return
    }
    if (companyIds.length <= 1) {
      updateCompanies([id], id)
    } else {
      updateCompanies(companyIds.includes(id) ? companyIds : [...companyIds, id], id)
    }
  }

  function applyRole(code: string) {
    const role = roles.find((item) => item.code === code)
    if (!role) return
    setRoleCode(code)
    setPermissions(roleTemplate(role, catalog, delegable))
    setPendingRole(null)
    setAccessNotice(null)
    setConfirmed(false)
    setError(null)
  }

  function chooseRole(code: string) {
    if (code === roleCode) return
    if (selectedRole && !samePermissions(permissions, roleTemplate(selectedRole, catalog, delegable))) {
      setPendingRole(code)
      return
    }
    applyRole(code)
  }

  function togglePermissions(codes: string[], enable: boolean) {
    setPermissions((current) => {
      const next = changePermissions(current, codes, enable, catalog, delegable)
      const removed = current.filter((code) => !next.includes(code) && !codes.includes(code))
      if (!enable && removed.length > 0) {
        setAccessNotice(tx('Se retiraron permisos dependientes: {v0}.', { v0: removed.map(label).join(', ') }))
      } else if (!enable && codes.includes('flow_templates.view')) {
        setAccessNotice('Los permisos de Seguimientos requieren Consultar flujos.')
      }
      return next
    })
    setConfirmed(false)
  }

  function accessError(): { field: 'role' | 'companies' | 'permissions'; message: string } | null {
    if (!options)
  return { field: 'role', message: optionsError ?? tx('Espera a que se carguen los roles y las empresas.') }
    if (!selectedRole)
  return { field: 'role', message: tx('Selecciona el rol base.') }
    if (pendingRole)
  return { field: 'role', message: tx('Confirma o cancela el cambio de rol.') }
    if (selectedRole.requiresCompany && companyIds.length === 0) {
      return { field: 'companies', message: tx('Selecciona al menos una empresa asignada.') }
    }
    if (selectedCompanies.length !== companyIds.length) {
      return { field: 'companies', message: tx('Una de las empresas seleccionadas ya no está disponible.') }
    }
    if (companyIds.length > 0 && !companyIds.includes(companyId)) {
      return { field: 'companies', message: tx('Selecciona una empresa predeterminada entre las empresas asignadas.') }
    }
    if (permissions.some((code) => !delegable.includes(code))) {
      return { field: 'permissions', message: tx('Hay permisos que no puedes conceder en las empresas seleccionadas.') }
    }
    for (const permission of catalog) {
      if (permission.mandatory && !permissions.includes(permission.code)) {
        return { field: 'permissions', message: tx('El permiso «{v0}» es obligatorio.', { v0: permission.name }) }
      }
      if (permissions.includes(permission.code) && permission.dependsOn.some((dependency) => !permissions.includes(dependency))) {
        return { field: 'permissions', message: tx('Revisa las dependencias del permiso «{v0}».', { v0: permission.name }) }
      }
    }
    return null
  }

  const credentials = options && credentialMode === 'admin_password'
    ? passwordErrors(password, confirmation, options.passwordPolicy)
    : {}

  async function continueStep() {
    if (checking) return
    setError(null)
    if (step === 1) {
      if (!employee) { setError(tx('Primero busca y vincula un empleado del directorio.')); return }
      if (employee.userId) { setError(tx('Esta ficha de personal ya tiene una cuenta de acceso.')); return }
      if (!isEmail(email)) { setError(tx('Ingresa un correo de acceso válido.')); return }
      if (!companyId) { setError(tx('Selecciona la empresa de trabajo.')); return }
      setChecking(true)
      try {
        const body = await apiClient.getJson(`/api/v1/users/email-available?email=${encodeURIComponent(email.trim())}`)
        if (!isRecord(body) || body.available !== true) {
          setError(tx('Ya existe una cuenta con ese correo. Elige otro correo de acceso.'))
          return
        }
      } catch (caught) {
        setError(messageOf(caught, tx('No se pudo verificar el correo.')))
        return
      } finally {
        setChecking(false)
      }
    }
    if (step === 2) {
      const invalid = accessError()
      if (invalid) {
        setError(invalid.message)
        return
      }
    }
    setStep((current) => Math.min(3, current + 1))
  }

  function goBack(target: number) {
    if (saving) return
    setError(null)
    setStep(target)
  }

  async function send() {
    if (!employee || saving || busy) return
    setError(null)
    if (employee.userId || !isEmail(email)) {
      setStep(1)
      setError(employee.userId ? tx('Esta ficha de personal ya tiene una cuenta de acceso.') : tx('Ingresa un correo de acceso válido.'))
      return
    }
    const invalid = accessError()
    if (invalid) {
      setStep(2)
      setError(invalid.message)
      return
    }
    if (Object.keys(credentials).length > 0) {
      setCredentialTouched(true)
      setCredentialSubmitted(true)
      return
    }
    if (!confirmed) { setError(tx('Confirma que revisaste los datos, las empresas, el rol y los permisos.')); return }
    setSaving(true)
    try {
      await apiClient.postJson('/api/v1/users', {
        employeeId: employee.id,
        email: email.trim(),
        roleId: selectedRole!.id,
        roleCode: selectedRole!.code,
        companyIds,
        defaultCompanyId: companyId,
        permissions,
        credentialMode,
        ...(credentialMode === 'admin_password' ? { initialPassword: password, confirmPassword: confirmation } : {}),
      })
      setPassword('')
      setConfirmation('')
      onSaved(credentialMode === 'admin_password'
        ? tx('La cuenta quedó activa con la contraseña inicial definida por el administrador.')
        : tx('La cuenta quedó pendiente de activación y se envió la invitación.'))
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'INVITATION_DELIVERY_FAILED') {
        onSaved(caught.message)
        return
      }
      setError(messageOf(caught, tx('No se pudo crear la cuenta.')))
      setSaving(false)
    }
  }

  function label(code: string): string {
    return permissionMap.get(code)?.name ?? tx('Permiso adicional del sistema')
  }

  function selectCredentialMode(mode: CredentialMode) {
    setCredentialMode(mode)
    setPassword('')
    setConfirmation('')
    setShowPassword(false)
    setCredentialTouched(false)
    setCredentialSubmitted(false)
    setConfirmed(false)
    setError(null)
  }

  const emailSource = employee ? emailSourceLabel(email, employee) : ''
  const selectedPermissionSet = new Set(permissions)
  const modules = options?.modules ?? []
  const enabledModules = modules
    .map((module) => ({ ...module, permissions: module.permissions.filter((code) => selectedPermissionSet.has(code)) }))
    .filter((module) => module.permissions.length > 0)
  const disabledModules = modules.filter((module) => !module.permissions.some((code) => selectedPermissionSet.has(code)))
  const currentAccessError = accessError()
  const excludedDefaults = selectedRole
    ? selectedRole.permissions.filter((code) => !delegable.includes(code))
    : []
  const bulkCompaniesAllowed = Boolean(selectedRole?.canSelectAllCompanies && selectedCompanies.length >= 0 && (options?.companies.length ?? 0) > 0)
  const adminPassword = credentialMode === 'admin_password'
  return (
    <div className="user-register">
      {discarding ? (
        <div className="discard" role="dialog" aria-modal="true" aria-labelledby="discard-title">
          <h2 id="discard-title">{tx('Descartar el registro')}</h2>
          <p>{tx('Hay datos ingresados en este registro. Si cierras ahora, se pierde el avance.')}</p>
          <div className="foot-actions">
            <button type="button" className="btn" onClick={() => setDiscarding(false)}>{tx('Seguir editando')}</button>
            <button type="button" className="btn primary" onClick={onClose}>{tx('Descartar')}</button>
          </div>
        </div>
      ) : (
        <section className="user-register-modal" role="dialog" aria-modal="true" aria-labelledby="register-title">
          <div className="modal-head">
            <div>
              <div className="modal-title" id="register-title">{tx('Registrar usuario')}</div>
              <div className="modal-sub">{tx('Crea una cuenta, asigna sus empresas y revisa los permisos antes de confirmar.')}</div>
            </div>
            <button type="button" className="close" aria-label={tx('Cerrar')} disabled={saving} onClick={requestClose}>×</button>
          </div>
          <div className="progress">
            <div className="steps">
              {STEPS.map(([title, subtitle], index) => {
                const number = index + 1
                const state = number === step ? 'active' : number < step ? 'done' : ''
                return (
                  <button key={title} type="button" className={`step ${state}`} disabled={number > step || saving} onClick={() => { if (number < step) goBack(number) }}>
                    <span className="stepnum">{number < step ? '✓' : String(number).padStart(2, '0')}</span>
                    <span className="steptext"><strong>{tx(title)}</strong><small>{tx(subtitle)}</small></span>
                  </button>
                )
              })}
            </div>
            <div className="progressline"><div className="progressfill" style={{ width: `${((step - 1) / 2) * 100}%` }} /></div>
          </div>
          <div className="modal-body" ref={bodyRef}>
            {step === 1 ? (
              <section>
                <h3 className="section-title">{tx('Vincular empleado y crear cuenta')}</h3>
                <p className="section-desc">{tx('Busca al trabajador en el directorio de personal. Sus datos se recuperan de la ficha y no vuelven a registrarse.')}</p>
                <div className="field">
                  <label>{tx('Buscar empleado')} <span className="req">*</span></label>
                  <div className="lookup">
                    <input value={query} placeholder={tx('Buscar por DNI/CE, nombre, apellido o correo')} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void
  search() } }} />
                    <button type="button" className="btn soft" disabled={searching} onClick={() => void
  search()}>{searching ? tx('Buscando…') : tx('⌕ Buscar empleado')}</button>
                  </div>
                  <div className="hint">{tx('La búsqueda consulta el personal de las empresas a las que tienes acceso.')}</div>
                </div>
                {searchError ? <p className="alert" role="alert">{searchError}</p> : null}
                {results && results.length === 0 ? <p className="empty">{tx('No hay personal que coincida con la búsqueda.')}</p> : null}
                {results?.map((person) => (
                  <article key={person.id} className={employee?.id === person.id ? 'employee-result linked' : 'employee-result'}>
                    <EmployeePhoto id={person.id} hasPhoto={person.hasPhoto} initials={initials(person.firstName, person.lastName)} />
                    <div>
                      <strong>{person.firstName} {person.lastName}</strong>
                      <small>{person.documentType} {person.documentNumber} · {person.areaName || person.department || tx('No registrado')} · {person.companyName}</small>
                      <span className={person.userId ? 'emp-status blocked' : 'emp-status'}>{person.userId ? tx('Ya tiene una cuenta de acceso') : employee?.id === person.id ? tx('Empleado vinculado') : tx('Personal encontrado en el directorio')}</span>
                    </div>
                    <button type="button" className="btn soft" disabled={Boolean(person.userId)} onClick={() => link(person)}>{employee?.id === person.id ? tx('Vinculado') : tx('Vincular empleado')}</button>
                  </article>
                ))}
                <div className="rule" />
                <div className="formgrid">
                  <Readonly label={tx('Nombres')} value={employee?.firstName ?? ''} placeholder={tx('Se obtiene del registro de personal')} />
                  <Readonly label={tx('Apellidos')} value={employee?.lastName ?? ''} placeholder={tx('Se obtiene del registro de personal')} />
                  <Readonly label={tx('Documento')} value={employee ? `${employee.documentType} ${employee.documentNumber}` : ''} placeholder={tx('DNI / CE')} />
                  <div className={`field ${error && !companyId ? 'invalid' : ''}`}>
                    <label htmlFor="register-initial-company">{tx('Empresa de trabajo')} <span className="req">*</span></label>
                    <select id="register-initial-company" value={companyId} onChange={(event) => changeInitialCompany(event.target.value)}>
                      <option value="">{tx('Seleccionar empresa')}</option>
                      {activeCompanies.map((company) => <option key={company.id} value={company.id}>{company.legalName}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="register-email">{tx('Correo de acceso')} <span className="req">*</span></label>
                    <input id="register-email" type="email" value={email} placeholder={tx('usuario@empresa.com')} onChange={(event) => { setEmail(event.target.value); setConfirmed(false) }} />
                    <div className="hint">{emailSource || tx('Se propone el correo corporativo del empleado, si existe.')}</div>
                  </div>
                  <Readonly label={tx('Nombre de usuario')} value={accountName} placeholder={tx('Se genera a partir del correo de acceso')} hint={tx('Es la parte local del correo de acceso. La cuenta se identifica por el correo.')} />
                </div>
                {optionsError ? <LoadError message={optionsError} onRetry={() => setReload((value) => value + 1)} /> : null}
              </section>
            ) : null}

            {step === 2 ? (
              <section>
                <h3 className="section-title">{tx('Configurar roles, empresas y permisos')}</h3>
                <p className="section-desc">{tx('El rol carga una plantilla inicial. Puedes ajustar las empresas y los permisos que recibirá esta cuenta.')}</p>
                {optionsError ? <LoadError message={optionsError} onRetry={() => setReload((value) => value + 1)} /> : null}
                {!options && !optionsError ? <p className="empty" role="status">{tx('Cargando roles, empresas y permisos…')}</p> : null}
                {options ? (
                  <div className="step2-layout">
                    <div className="role-panel">
                      <div className="panel-head"><strong>{tx('Rol base')}</strong><small>{tx('Selecciona el perfil de autorización inicial.')}</small></div>
                      <div className="role-list" role="radiogroup" aria-label={tx('Rol base')}>
                        {roles.map((role) => (
                          <label key={role.code} className={role.code === roleCode ? 'role-option selected' : 'role-option'}>
                            <input type="radio" name="role" checked={role.code === roleCode} onChange={() => chooseRole(role.code)} />
                            <span><strong>{role.name}</strong><small>{role.description || tx('Rol definido en la plataforma.')}</small></span>
                          </label>
                        ))}
                      </div>
                      {pendingRole ? (
                        <div className="role-warning" role="alert">
                          <p>{tx('Cambiar el rol a')} <b>{roles.find((role) => role.code === pendingRole)?.name}</b> {tx('reemplazará los cambios manuales que hiciste en los permisos.')}</p>
                          <div className="foot-actions">
                            <button type="button" className="btn" onClick={() => setPendingRole(null)}>{tx('Cancelar')}</button>
                            <button type="button" className="btn primary" onClick={() => applyRole(pendingRole)}>{tx('Cambiar rol')}</button>
                          </div>
                        </div>
                      ) : null}
                      {error && currentAccessError?.field === 'role' ? <p className="field-error panel-error" role="alert">{currentAccessError.message}</p> : null}
                      <div className="role-note">{tx('Un administrador solo puede asignar roles que su propio acceso le permite conceder.')}</div>
                    </div>

                    <div className="access-column">
                      <section className={`companies-panel ${currentAccessError?.field === 'companies' && error ? 'invalid' : ''}`} aria-labelledby="assigned-companies-title">
                        <div className="panel-head companies-head">
                          <div>
                            <strong id="assigned-companies-title">{tx('Empresas asignadas')}</strong>
                            <small>{tx('Selecciona las empresas cuyos datos y operaciones podrá consultar el usuario.')}</small>
                          </div>
                          <span className="count-badge" aria-live="polite">{companyCount(selectedCompanies.length, 'seleccionadas')}</span>
                        </div>
                        <div className="companies-body">
                          {bulkCompaniesAllowed ? (
                            <div className="bulk-actions">
                              <button type="button" className="text-action" onClick={() => updateCompanies(options.companies.filter((company) => company.isActive).map((company) => company.id), companyId)}>{tx('Seleccionar todas')}</button>
                              <button type="button" className="text-action" onClick={() => updateCompanies([], '')}>{tx('Limpiar selección')}</button>
                            </div>
                          ) : null}
                          {options.companies.length === 0 ? <p className="empty">{tx('No hay empresas activas disponibles para asignar.')}</p> : (
                            <div className="company-options">
                              {options.companies.filter((company) => company.isActive).map((company) => {
                                const checked = companyIds.includes(company.id)
                                const secondary = company.taxId ? `RUC ${company.taxId}` : company.code
                                return (
                                  <label key={company.id} className={checked ? 'company-option selected' : 'company-option'}>
                                    <input type="checkbox" checked={checked} onChange={() => updateCompanies(checked ? companyIds.filter((id) => id !== company.id) : [...companyIds, company.id], companyId)} />
                                    <span><strong>{companyLabel(company)}</strong>{secondary ? <small>{secondary}</small> : null}</span>
                                  </label>
                                )
                              })}
                            </div>
                          )}
                          {selectedCompanies.length > 0 ? (
                            <div className="field default-company">
                              <label htmlFor="register-default-company">{tx('Empresa predeterminada')} <span className="req">*</span></label>
                              <select id="register-default-company" value={companyId} onChange={(event) => { setCompanyId(event.target.value); setConfirmed(false) }}>
                                {selectedCompanies.map((company) => <option key={company.id} value={company.id}>{companyLabel(company)}</option>)}
                              </select>
                              <div className="hint">{tx('Empresa con la que iniciará sesión el usuario.')}</div>
                            </div>
                          ) : null}
                          {selectedCompanies.length === 0 ? <p className="field-error" role="alert">{tx('Selecciona al menos una empresa asignada.')}</p> : null}
                          {error && currentAccessError?.field === 'companies' && selectedCompanies.length > 0 ? <p className="field-error" role="alert">{currentAccessError.message}</p> : null}
                        </div>
                      </section>

                      <section className="permission-panel" aria-labelledby="module-permissions-title">
                        <div className="perm-toolbar">
                          <div>
                            <strong id="module-permissions-title">{tx('Permisos por módulo')}</strong>
                            <span>{tx('Define qué módulos puede consultar el usuario y qué operaciones puede realizar en cada uno')}</span>
                          </div>
                          {selectedRole ? (
                            <div className="perm-counts">
                              <b className="count-badge">{catalog.length} {catalog.length === 1 ? 'permiso disponible' : 'permisos disponibles'}</b>
                              <b className="count-badge">{permissions.length} de {catalog.length} seleccionados</b>
                            </div>
                          ) : null}
                        </div>
                        {accessNotice ? <p className="notice" role="status">{accessNotice}</p> : null}
                        {selectedRole && selectedCompanies.length > 0 && excludedDefaults.length > 0 ? (
                          <p className="notice">{tx('Algunos permisos predeterminados de este rol están bloqueados porque no puedes concederlos en todas las empresas seleccionadas.')}</p>
                        ) : null}
                        {error && currentAccessError?.field === 'permissions' ? <p className="field-error panel-error" role="alert">{currentAccessError.message}</p> : null}
                        {!selectedRole ? <p className="empty panel-empty">{tx('Selecciona un rol para ver sus módulos y acciones.')}</p> : (
                          <div className="module-list">
                            {modules.map((module) => {
                              const modulePermissions = module.permissions.flatMap((code) => {
                                const permission = permissionMap.get(code)
                                return permission ? [permission] : []
                              })
                              const editable = modulePermissions.filter((permission) => delegable.includes(permission.code) && !protectedCodes.has(permission.code))
                              const count = modulePermissions.filter((permission) => selectedPermissionSet.has(permission.code)).length
                              const allEditable = editable.length > 0 && editable.every((permission) => selectedPermissionSet.has(permission.code))
                              const partial = count > 0 && !allEditable
                              const collapsed = collapsedModules.includes(module.code)
                              const sections = module.sections && module.sections.length > 0
                                ? module.sections
                                : [{ code: module.code, name: '', permissions: module.permissions }]
                              return (
                                <div className="module" key={module.code}>
                                  <div className="module-head">
                                    <label className="module-toggle">
                                      <ModuleCheckbox
                                        checked={allEditable || (editable.length === 0 && count > 0 && count === modulePermissions.length)}
                                        indeterminate={partial}
                                        disabled={editable.length === 0}
                                        label={tx('Seleccionar todos los permisos de {v0}', { v0: module.name })}
                                        onChange={(checked) => togglePermissions(editable.map((permission) => permission.code), checked)}
                                      />
                                      <strong>{module.name}</strong>
                                    </label>
                                    <div className="module-meta">
                                      <span className="module-count">{partial ? tx('Selección parcial · ') : count === modulePermissions.length && count > 0 ? tx('Completo · ') : ''}{count} de {modulePermissions.length}</span>
                                      <button type="button" className="module-fold" aria-expanded={!collapsed} onClick={() => setCollapsedModules((current) => collapsed ? current.filter((code) => code !== module.code) : [...current, module.code])}>
                                        {collapsed ? tx('Mostrar') : tx('Ocultar')}
                                      </button>
                                    </div>
                                  </div>
                                  {collapsed ? null : sections.map((section) => {
                                    const sectionPermissions = section.permissions.flatMap((code) => {
                                      const permission = permissionMap.get(code)
                                      return permission ? [permission] : []
                                    })
                                    const sectionEditable = sectionPermissions.filter((permission) => delegable.includes(permission.code) && !protectedCodes.has(permission.code))
                                    const sectionCount = sectionPermissions.filter((permission) => selectedPermissionSet.has(permission.code)).length
                                    const sectionAll = sectionEditable.length > 0 && sectionEditable.every((permission) => selectedPermissionSet.has(permission.code))
                                    const sectionPartial = sectionCount > 0 && !sectionAll
                                    return (
                                      <div className="module-section" key={section.code}>
                                        {section.name ? (
                                          <div className="section-head">
                                            <label className="module-toggle">
                                              <ModuleCheckbox
                                                checked={sectionAll || (sectionEditable.length === 0 && sectionCount > 0 && sectionCount === sectionPermissions.length)}
                                                indeterminate={sectionPartial}
                                                disabled={sectionEditable.length === 0}
                                                label={tx('Seleccionar todos los permisos de {v0}', { v0: section.name })}
                                                onChange={(checked) => togglePermissions(sectionEditable.map((permission) => permission.code), checked)}
                                              />
                                              <strong>{section.name}</strong>
                                            </label>
                                            <span className="module-count">{sectionCount} de {sectionPermissions.length}</span>
                                          </div>
                                        ) : null}
                                        <div className="module-body">
                                          {sectionPermissions.map((permission) => {
                                            const checked = selectedPermissionSet.has(permission.code)
                                            const mandatory = protectedCodes.has(permission.code)
                                            const blocked = !delegable.includes(permission.code)
                                            const missing = permission.dependsOn.filter((dependency) => !selectedPermissionSet.has(dependency))
                                            const disabled = blocked || mandatory || (!checked && missing.length > 0)
                                            const reason = blocked
                                              ? selectedCompanies.length === 0
                                                ? tx('Selecciona una empresa para configurar permisos.')
                                                : tx('Bloqueado: no tienes autorización para conceder este permiso.')
                                              : mandatory
                                                ? tx('Obligatorio: este permiso no se puede retirar.')
                                                : missing.length > 0
                                                  ? tx('Requiere: {v0}.', { v0: missing.map(label).join(', ') })
                                                  : null
                                            return (
                                              <label key={permission.code} className={`perm ${checked ? 'selected' : ''} ${disabled ? 'locked' : ''} ${mandatory ? 'mandatory' : ''}`}>
                                                <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => togglePermissions([permission.code], event.target.checked)} />
                                                <span className="perm-text">
                                                  <span>{permission.name}</span>
                                                  {permission.dependsOn.length > 0 ? <small>{tx('Requiere:')} {permission.dependsOn.map(label).join(', ')}</small> : null}
                                                  {reason ? <small className="perm-reason">{reason}</small> : null}
                                                </span>
                                              </label>
                                            )
                                          })}
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </section>
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}

            {step === 3 && employee ? (
              <section className="review-step">
                <div className="review-heading">
                  <h3 className="section-title">{tx('Revisar y crear usuario')}</h3>
                  <p className="section-desc">{tx('Verifica la identidad, las empresas, el rol y los permisos antes de confirmar el registro.')}</p>
                </div>

                <article className="review-employee" aria-label={tx('Personal vinculado')}>
                  <div className="review-avatar" aria-hidden="true">{initials(employee.firstName, employee.lastName)}</div>
                  <div className="review-person">
                    <span className="review-kicker">{tx('Personal vinculado')}</span>
                    <strong>{employee.firstName} {employee.lastName}</strong>
                    <small>{employee.documentType} {employee.documentNumber} · {employee.areaName || employee.department || tx('Área no registrada')}</small>
                  </div>
                  {employee.companyName ? <div className="review-person-company"><span className="tag">{employee.companyName}</span></div> : null}
                  <span className="review-linked">{tx('Empleado vinculado')}</span>
                </article>

                <div className="review-grid">
                  <div className="review-card">
                    <h4>{tx('Identidad del usuario')}</h4>
                    <Item label={tx('Empleado')} value={`${employee.firstName} ${employee.lastName}`} />
                    <Item label={tx('Documento')} value={`${employee.documentType} ${employee.documentNumber}`} />
                    <Item label={tx('Correo')} value={email.trim()} />
                    <Item label={tx('Usuario')} value={accountName || tx('No disponible')} />
                  </div>
                  <div className="review-card">
                    <h4>{tx('Cuenta y asignación')}</h4>
                    <Item label={tx('Empresas asignadas')}>
                      <div className="tag-list">{selectedCompanies.map((company) => <span className="tag" key={company.id}>{companyLabel(company)}</span>)}</div>
                    </Item>
                    <Item label={tx('Empresa predeterminada')} value={defaultCompany ? companyLabel(defaultCompany) : tx('No seleccionada')} />
                    <Item label={tx('Rol base')} value={selectedRole?.name ?? tx('No registrado')} />
                    <Item label={tx('Estado inicial')}>
                      <span className={adminPassword ? 'status-badge active' : 'status-badge pending'}>{adminPassword ? tx('Activa') : tx('Pendiente de activación')}</span>
                    </Item>
                    <Item label={tx('Modalidad de contraseña inicial')} value={adminPassword ? tx('Contraseña inicial definida por el administrador') : tx('El usuario establecerá su contraseña mediante el enlace de activación')} />
                  </div>
                </div>

                <section className="review-card">
                  <div className="review-section-head">
                    <div><h4>{tx('Empresas asignadas')}</h4></div>
                    <span className="count-badge">{companyCount(selectedCompanies.length, 'asignadas')}</span>
                  </div>
                  <ul className="review-companies">
                    {selectedCompanies.map((company) => (
                      <li key={company.id}>
                        <div>
                          <strong>{companyLabel(company)}</strong>
                          <small>{company.taxId ? `RUC ${company.taxId}` : company.code}</small>
                        </div>
                        {company.id === companyId ? <span className="default-badge">{tx('Predeterminada')}</span> : null}
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="review-card">
                  <div className="review-section-head">
                    <div>
                      <h4>{tx('Módulos habilitados y permisos')}</h4>
                      <p className="review-subtitle">{tx('Resumen de los accesos que recibirá esta cuenta')}</p>
                    </div>
                  </div>
                  <div className="review-metrics">
                    <div><strong>{enabledModules.length}</strong><span>{enabledModules.length === 1 ? tx('Módulo habilitado') : tx('Módulos habilitados')}</span></div>
                    <div><strong>{permissions.length}</strong><span>{permissions.length === 1 ? tx('Permiso concedido') : tx('Permisos concedidos')}</span></div>
                    <div><strong>{selectedCompanies.length}</strong><span>{selectedCompanies.length === 1 ? tx('Empresa asignada') : tx('Empresas asignadas')}</span></div>
                  </div>
                  {enabledModules.length === 0 ? <p className="empty">{tx('Esta cuenta no tendrá módulos habilitados.')}</p> : (
                    <div className="review-modules">
                      {enabledModules.map((module) => (
                        <details className="review-module" key={module.code}>
                          <summary>
                            <strong>{module.name}</strong>
                            <span className="module-enabled">{tx('Habilitado')}</span>
                            <span className="module-count">{module.permissions.length} {module.permissions.length === 1 ? 'permiso' : 'permisos'}</span>
                          </summary>
                          {(module.sections && module.sections.length > 0 ? module.sections : [{ code: module.code, name: '', permissions: module.permissions }]).map((section) => {
                            const selected = section.permissions.filter((code) => selectedPermissionSet.has(code))
  if (selected.length === 0)
  return null
    return (
                              <div key={section.code}>
                                {section.name ? <p className="review-subtitle">{section.name}</p> : null}
                                <ul className="review-permissions">
                                  {selected.map((code) => <li key={code}>{label(code)}</li>)}
                                </ul>
                              </div>
                            )
                          })}
                        </details>
                      ))}
                    </div>
                  )}
                  {disabledModules.length > 0 ? (
                    <details className="disabled-modules">
                      <summary>{tx('Módulos no habilitados (')}{disabledModules.length})</summary>
                      <ul className="tag-list">{disabledModules.map((module) => <li className="tag muted" key={module.code}>{module.name}</li>)}</ul>
                    </details>
                  ) : null}
                </section>

                <section className="review-card">
                  <h4>{tx('Credenciales iniciales')}</h4>
                  <div className="credential-options" role="radiogroup" aria-label={tx('Credenciales iniciales')}>
                    <label className={adminPassword ? 'credential-option selected' : 'credential-option'}>
                      <input type="radio" name="credential-mode" value="admin_password" checked={adminPassword} disabled={saving} onChange={() => selectCredentialMode('admin_password')} />
                      <span><strong>{tx('El administrador establece la contraseña')}</strong><small>{tx('El administrador define una contraseña inicial para la cuenta')}</small></span>
                    </label>
                    <label className={!adminPassword ? 'credential-option selected' : 'credential-option'}>
                      <input type="radio" name="credential-mode" value="invitation" checked={!adminPassword} disabled={saving} onChange={() => selectCredentialMode('invitation')} />
                      <span><strong>{tx('El usuario establece su contraseña mediante invitación')}</strong><small>{tx('Se enviará un enlace de activación al correo del usuario para que cree su propia contraseña')}</small></span>
                    </label>
                  </div>

                  {adminPassword ? (
                    <div className="credential-details">
                      <div className="formgrid">
                        <div className={`field ${credentialTouched && credentials.password ? 'invalid' : ''}`}>
                          <label htmlFor="register-initial-password">{tx('Contraseña inicial')} <span className="req">*</span></label>
                          <input id="register-initial-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password} disabled={saving}
                            aria-invalid={Boolean(credentialTouched && credentials.password)} aria-describedby="register-password-help"
                            onChange={(event) => { setPassword(event.target.value); setConfirmed(false) }} onBlur={() => setCredentialTouched(true)} />
                          {credentialTouched && credentials.password ? <p className="field-error" role="alert">{credentials.password}</p> : null}
                        </div>
                        <div className={`field ${credentialTouched && credentials.confirmation ? 'invalid' : ''}`}>
                          <label htmlFor="register-confirm-password">{tx('Confirmar contraseña')} <span className="req">*</span></label>
                          <input id="register-confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={confirmation} disabled={saving}
                            aria-invalid={Boolean(credentialTouched && credentials.confirmation)}
                            onChange={(event) => { setConfirmation(event.target.value); setConfirmed(false) }} onBlur={() => setCredentialTouched(true)} />
                          {credentialTouched && (confirmation || credentialSubmitted) && credentials.confirmation ? <p className="field-error" role="alert">{credentials.confirmation}</p> : null}
                        </div>
                      </div>
                      <div className="password-actions">
                        <p className="hint" id="register-password-help">{options?.passwordPolicy.message}</p>
                        <button type="button" className="btn soft" aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? tx('Ocultar contraseña') : tx('Mostrar contraseña')}</button>
                      </div>
                      <p className="credential-info">
                        {tx('Comunica la contraseña inicial al usuario por un medio seguro. Para iniciar sesión también deberá verificar el código enviado a su correo.')}
                        {options?.passwordPolicy.requireChangeOnFirstLogin ? tx(' El usuario deberá cambiar la contraseña en su primer acceso.') : ''}
                      </p>
                    </div>
                  ) : (
                    <div className="credential-details invitation-details">
                      <Item label={tx('Destinatario')} value={email.trim()} />
                      <Item label={tx('Contenido')} value="Enlace seguro de activación de un solo uso" />
                      <Item label={tx('Vencimiento')} value={`${options?.invitationTtlHours ?? 48} horas`} />
                      <p className="credential-info">{tx('La invitación se enviará después de confirmar el registro. La cuenta permanecerá pendiente de activación hasta que el usuario cree su contraseña.')}</p>
                    </div>
                  )}
                </section>

                <section className="review-card confirmation-card">
                  <label className="checkline">
                    <input type="checkbox" checked={confirmed} disabled={saving} onChange={(event) => setConfirmed(event.target.checked)} />
                    {tx('Confirmo que revisé los datos del empleado, las empresas, el rol, los permisos y las credenciales iniciales.')}
                  </label>
                  {error && !confirmed && error.startsWith('Confirma que') ? <p className="field-error" role="alert">{error}</p> : null}
                </section>
              </section>
            ) : null}
            {error && !(step === 2 && currentAccessError?.message === error) && !(step === 3 && error.startsWith('Confirma que') && !confirmed) ? <p className="alert" role="alert">{error}</p> : null}
          </div>
          <div className="modal-foot">
            <div className="foot-left">{[tx('Paso 1 de 3 · Identidad y cuenta'), tx('Paso 2 de 3 · Roles, empresas y permisos'), tx('Paso 3 de 3 · Confirmación final')][step - 1]}</div>
            <div className="foot-actions">
              <button type="button" className="btn" disabled={step === 1 || saving} onClick={() => goBack(step - 1)}>{tx('Anterior')}</button>
              {step < 3
                ? <button type="button" className="btn primary" disabled={saving || checking || (step === 2 && Boolean(currentAccessError))} onClick={() => void
  continueStep()}>{tx('Continuar →')}</button>
                : <button type="button" className="btn primary" disabled={saving || busy || !confirmed || Object.keys(credentials).length > 0} onClick={() => void
  send()}>{saving ? (adminPassword ? tx('Creando usuario…') : tx('Enviando invitación…')) : (adminPassword ? tx('Crear usuario') : tx('Enviar invitación'))}</button>}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}

function ModuleCheckbox({ checked, indeterminate, disabled, label, onChange }: {
  checked: boolean
  indeterminate: boolean
  disabled: boolean
  label: string
  onChange: (checked: boolean) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate
  }, [indeterminate])
  return <input ref={ref} type="checkbox" checked={checked} disabled={disabled} aria-label={label} onChange={(event) => onChange(event.target.checked)} />
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="load-error"><p className="alert" role="alert">{message}</p><button type="button" className="btn soft" onClick={onRetry}>{tx('Reintentar')}</button></div>
}

function Readonly({ label, value, placeholder, hint }: { label: string; value: string; placeholder: string; hint?: string }) {
  return (
    <div className="field">
      <label>{label}</label>
      <input readOnly value={value} placeholder={placeholder} />
      {hint ? <div className="hint">{hint}</div> : null}
    </div>
  )
}

function Item({ label, value, children }: { label: string; value?: string; children?: ReactNode }) {
  return <div className="review-item"><span className="review-label">{label}</span><div className="review-value">{children ?? value}</div></div>
}

function EmployeePhoto({ id, hasPhoto, initials: letters }: { id: string; hasPhoto: boolean; initials: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!hasPhoto) { setUrl(null); return }
    let active = true
    let objectUrl = ''
    void
  apiClient.getBlob(`/api/v1/employees/${id}/photo`).then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      if (active) setUrl(objectUrl)
    }).catch(() => { if (active) setUrl(null) })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [id, hasPhoto])
  return <div className="photo">{url ? <img src={url} alt="" /> : letters}</div>
}

function resolveAccessEmail(corporate: string | null, personal: string | null): { email: string; source: 'corporate' | 'personal' | 'manual' } {
  const companyMail = optionalEmail(corporate)
  if (companyMail)
  return { email: companyMail, source: 'corporate' }
  const personalMail = optionalEmail(personal)
  if (personalMail)
  return { email: personalMail, source: 'personal' }
  return { email: '', source: 'manual' }
}

function emailSourceLabel(email: string, employee: FoundEmployee): string {
  const resolved = resolveAccessEmail(employee.corporateEmail, employee.personalEmail)
  if (optionalEmail(email) && optionalEmail(email) === resolved.email && resolved.source === 'corporate')
  return tx('Correo corporativo del personal')
  if (optionalEmail(email) && optionalEmail(email) === resolved.email && resolved.source === 'personal')
  return tx('Correo personal del personal')
  if (!optionalEmail(email))
  return tx('Ingresa un correo de acceso. La ficha no tiene un correo válido.')
  return tx('Ingresado para esta cuenta')
}

function optionalEmail(value: string | null | undefined): string {
  const text = value?.trim().toLowerCase() ?? ''
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? text : ''
}

function isEmail(value: string): boolean {
  return optionalEmail(value).length > 0
}

function initials(first: string, last: string): string {
  return `${first.trim().charAt(0)}${last.trim().charAt(0)}`.toUpperCase() || '—'
}

function isEmployee(value: unknown): value is FoundEmployee {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.firstName === 'string'
    && typeof value.lastName === 'string'
    && typeof value.documentType === 'string'
    && typeof value.documentNumber === 'string'
    && typeof value.companyId === 'string'
    && typeof value.companyName === 'string'
    && typeof value.hasPhoto === 'boolean'
    && (value.userId === null || typeof value.userId === 'string')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isRegistrationOptions(value: unknown): value is RegistrationOptions {
  return isRecord(value)
    && Array.isArray(value.companies)
    && Array.isArray(value.roles)
    && Array.isArray(value.permissions)
    && Array.isArray(value.modules)
    && isRecord(value.passwordPolicy)
}

function messageOf(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}
