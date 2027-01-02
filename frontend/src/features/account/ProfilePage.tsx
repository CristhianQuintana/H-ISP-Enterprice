import { useEffect, useRef, useState, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { accountName, activeRoleName } from '../session/account-label.ts'
import { useSession, type SessionState } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './profile-page.css'
import { tx } from '../../shared/i18n/i18n.tsx'

const PHOTO_LIMIT = 5 * 1024 * 1024

interface LaborLink {
  id: string
  jobTitle: string
  companyName: string
  areaName: string | null
  department: string | null
  employmentStatus: string
  employmentType: string | null
  workModality: string | null
}

interface AccountRole {
  code: string
  name: string
  companyId: string | null
}

interface Profile {
  user: {
    accountStatus: string
    isActive: boolean
    accessType: string
    hasPhoto: boolean
    photoUpdatedAt: string | null
  }
  employee: LaborLink | null
  roles: AccountRole[]
}

export function ProfilePage() {
  const { load, refresh } = useSession()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [photoMessage, setPhotoMessage] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const editRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let active = true
    void
  apiClient.getJson('/api/v1/account/profile').then((body) => {
      if (!active) return
      if (isProfile(body)) {
        setProfile(body)
        setProfileError(null)
      } else {
        setProfileError('No se pudo consultar el perfil.')
      }
    }).catch((caught: unknown) => {
      if (active) setProfileError(messageOf(caught, tx('No se pudo consultar el perfil.')))
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!profile?.user.hasPhoto) {
      setPhotoUrl(null)
      return
    }
    let active = true
    let objectUrl = ''
    void
  apiClient.getBlob('/api/v1/account/photo').then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      if (active) {
        setPhotoUrl(objectUrl)
        setPhotoError(null)
      }
    }).catch(() => {
      if (active) {
        setPhotoUrl(null)
        setPhotoError('No se pudo mostrar la fotografía.')
      }
    })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [profile?.user.hasPhoto, profile?.user.photoUpdatedAt])

  useEffect(() => {
    if (!previewUrl) return
    confirmRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) cancelPreview()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [previewUrl, saving])

  if (load.phase !== 'ready')
  return null
  const session = load.session
  const roles = (profile?.roles ?? session.roles).filter((role) => role.code !== 'direct_grant')
  const principal = principalRole(roles, session.activeCompanyId)
  const status = profile ? accountStatusName(profile.user.accountStatus, profile.user.isActive) : null
  const statusTone = profile ? accountTone(profile.user.accountStatus, profile.user.isActive) : ''

  async function choosePhoto(file: File | undefined) {
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    setPhotoMessage(null)
    if (file.size === 0 || file.size > PHOTO_LIMIT) {
      setPhotoMessage('La fotografía debe ser JPEG, PNG o WebP de hasta 5 MB.')
      return
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (!isAllowedImage(bytes)) {
        setPhotoMessage('La fotografía debe ser JPEG, PNG o WebP de hasta 5 MB.')
        return
      }
    } catch {
      setPhotoMessage('No se pudo leer la imagen seleccionada.')
      return
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPendingFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  function cancelPreview() {
    if (saving) return
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null)
    setPendingFile(null)
    editRef.current?.focus()
  }

  async function confirmPhoto() {
    if (!pendingFile || saving) return
    setSaving(true)
    setPhotoMessage(null)
    const data = new FormData()
    data.append('photo', pendingFile)
    try {
      const body = await apiClient.postForm('/api/v1/account/photo', data)
      if (isProfile(body)) setProfile(body)
      await refresh()
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
      setPendingFile(null)
      setPhotoMessage('La fotografía se actualizó.')
      editRef.current?.focus()
    } catch (caught) {
      setPhotoMessage(messageOf(caught, tx('No se pudo guardar la fotografía. La imagen anterior se conserva.')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Workspace title={tx('Perfil')}>
      <div className="hisp-profile">
        <div className="pagehead">
          <div className="eyebrow">{tx('Cuenta personal')}</div>
          <h1>{tx('Mi perfil')}</h1>
          <p>{tx('Consulta tu información de cuenta y cambia únicamente tu fotografía de perfil.')}</p>
        </div>

        <section className="hero">
          <div className="hero-content">
            <div className="avatar-wrap">
              <div className="avatar">
                {photoUrl ? <img src={photoUrl} alt="" /> : initials(session)}
              </div>
              <button ref={editRef} type="button" className="avatar-edit" aria-label={tx('Cambiar fotografía')} disabled={saving} onClick={() => fileRef.current?.click()}>
                <PencilIcon />
              </button>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => void
  choosePhoto(event.target.files?.[0])} />
            </div>
            <div>
              <h2>{accountName(session)}</h2>
              <div className="sub">{activeRoleName(session)} · {session.user.email}</div>
              <div className="hero-meta">
                <span className="pill">{status ? `● ${status}` : '● …'}</span>
                <span className="pill">{workCompany(session)}</span>
                <span className="pill">{profile?.user.accessType ?? tx('Plataforma web')}</span>
              </div>
              <p className="photo-hint">{tx('Puedes actualizar tu fotografía desde el icono de edición.')}</p>
              {photoError ? <p className="photo-status error" role="alert">{photoError}</p> : null}
              {photoMessage && !previewUrl ? <p className={photoMessage.startsWith('La fotografía se actualizó') ? 'photo-status' : 'photo-status error'} role="status">{photoMessage}</p> : null}
            </div>
          </div>
        </section>

        <div className="grid">
          <section className="card">
            <div className="card-head">
              <div>
                <h3>{tx('Información de la cuenta')}</h3>
                <p>{tx('Datos asociados a tu usuario de acceso.')}</p>
              </div>
              <span className={`status ${statusTone}`}><i className="dot" /> {status ?? '…'}</span>
            </div>
            <div className="card-body">
              <div className="fields">
                <Field label={tx('Nombre de usuario')} value={accountName(session)} />
                <Field label={tx('Correo electrónico')} value={session.user.email} />
                <Field label={tx('Empresa de trabajo')} value={workCompany(session)} />
                <Field label={tx('Tipo de acceso')} value={profile?.user.accessType ?? tx('Plataforma web')} />
              </div>
              <div className="identity-access">
                <div className="identity-heading">
                  <div>
                    <span className="identity-kicker">{tx('Gestión centralizada')}</span>
                    <h4>{tx('Identidad y acceso administrados por la plataforma')}</h4>
                  </div>
                  <span className="central-badge">{tx('Plataforma')}</span>
                </div>
                <div className="identity-grid">
                  <IdentityTile title={tx('Identidad de cuenta')} text="El correo electrónico identifica la cuenta y se utiliza para el acceso y las comunicaciones." icon={<AtIcon />} />
                  <IdentityTile title={tx('Contexto empresarial')} text="La empresa asociada determina el entorno empresarial al que puede acceder el usuario." icon={<BuildingIcon />} />
                  <IdentityTile title={tx('Roles y permisos')} text="Los roles definen las operaciones disponibles según los permisos asignados por administradores autorizados." icon={<ShieldIcon />} />
                  <IdentityTile title={tx('Vinculación laboral')} text="La ficha de personal es independiente de la cuenta; un usuario puede tener acceso sin estar vinculado a un empleado." icon={<PersonIcon />} />
                </div>
                <div className="identity-footer">
                  <span className="sync-mark" aria-hidden="true">✓</span>
                  <span>{tx('La información de esta sección se gestiona desde')} <b>{tx('Usuarios y permisos')}</b> {'y se sincroniza con la cuenta autenticada.'}</span>
                </div>
              </div>
              <div className="account-foot"><span>{tx('Información centralizada de identidad y acceso')}</span><span>{tx('Plataforma')}</span></div>
            </div>
          </section>

          <aside className="card">
            <div className="card-head">
              <div>
                <h3>{tx('Información laboral')}</h3>
                <p>{tx('Vinculación con el directorio de personal.')}</p>
              </div>
            </div>
            <div className="card-body">
              {profileError ? (
                <div className="rolebox" role="alert"><span className="roleicon"><PersonIcon /></span><div><strong>{tx('No se pudo consultar la vinculación')}</strong><small>{profileError}</small></div></div>
              ) : !profile ? (
                <div className="rolebox"><span className="roleicon"><PersonIcon /></span><div><strong>{tx('Consultando vinculación')}</strong><small>{tx('Se está consultando el directorio de personal.')}</small></div></div>
              ) : profile.employee ? (
                <LinkedEmployee employee={profile.employee} />
              ) : (
                <div className="rolebox"><span className="roleicon"><PersonIcon /></span><div><strong>{tx('Sin ficha de personal vinculada')}</strong><small>{tx('Esta cuenta no está asociada a un registro de empleado.')}</small></div></div>
              )}
              <div className="side-label">{tx('Empresa y rol asignado')}</div>
              {session.companies.length === 0 ? (
                <div className="rolebox"><span className="roleicon"><BuildingIcon /></span><div><strong>{tx('No registrada')}</strong><small>{tx('Empresa de trabajo')}</small></div></div>
              ) : session.companies.map((company) => (
                <div className="rolebox" key={company.companyId}>
                  <span className="roleicon"><BuildingIcon /></span>
                  <div>
                    <strong>{company.legalName}</strong>
                    <small>{company.companyId === session.activeCompanyId ? tx('Empresa de trabajo actual') : tx('Empresa autorizada')}</small>
                  </div>
                </div>
              ))}
              {roles.length === 0 ? (
                <div className="rolebox"><span className="roleicon"><ShieldIcon /></span><div><strong>{tx('No registrado')}</strong><small>{tx('Rol de acceso actual')}</small></div></div>
              ) : roles.map((role) => (
                <div className="rolebox" key={`${role.code}-${role.companyId ?? 'global'}`}>
                  <span className="roleicon"><ShieldIcon /></span>
                  <div>
                    <strong>{role.name}</strong>
                    <small>{roleDetail(role, principal, session)}</small>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>

        {previewUrl ? (
          <div className="preview-layer" onClick={() => { if (!saving) cancelPreview() }}>
            <div role="dialog" aria-modal="true" aria-labelledby="photo-preview-title" className="preview-card" onClick={(event) => event.stopPropagation()}>
              <h2 id="photo-preview-title">{tx('Vista previa')}</h2>
              <img src={previewUrl} alt={tx('Vista previa de la fotografía seleccionada')} />
              <p>{tx('La fotografía actual se conserva hasta que confirme el cambio.')}</p>
              {photoMessage ? <p className="preview-error" role="alert">{photoMessage}</p> : null}
              <div className="preview-actions">
                <button type="button" className="btn" disabled={saving} onClick={cancelPreview}>{tx('Cancelar')}</button>
                <button ref={confirmRef} type="button" className="btn primary" disabled={saving} onClick={() => void
  confirmPhoto()}>{saving ? tx('Guardando fotografía…') : tx('Guardar fotografía')}</button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </Workspace>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return <div className="field"><label>{label}</label><div className="value">{value}</div></div>
}

function IdentityTile({ title, text, icon }: { title: string; text: string; icon: ReactNode }) {
  return (
    <div className="identity-tile">
      <div className="identity-symbol" aria-hidden="true">{icon}</div>
      <div><strong>{title}</strong><p>{text}</p></div>
    </div>
  )
}

function LinkedEmployee({ employee }: { employee: LaborLink }) {
  return (
    <>
      <div className="rolebox">
        <span className="roleicon"><PersonIcon /></span>
        <div><strong>{employee.jobTitle}</strong><small>{tx('Ficha de personal vinculada')}</small></div>
      </div>
      <div className="labor-fields">
        <Field label={tx('Cargo')} value={shown(employee.jobTitle)} />
        <Field label={tx('Área')} value={shown(employee.areaName)} />
        <Field label={tx('Departamento')} value={shown(employee.department)} />
        <Field label={tx('Estado laboral')} value={employmentLabel(employee.employmentStatus)} />
        <Field label={tx('Empresa de la ficha')} value={shown(employee.companyName)} />
        <Field label={tx('Tipo de vínculo')} value={shown(employee.employmentType)} />
        <Field label={tx('Modalidad')} value={shown(employee.workModality)} />
      </div>
    </>
  )
}

function workCompany(session: SessionState): string {
  return session.companies.find((company) => company.companyId === session.activeCompanyId)?.legalName ?? tx('No registrada')
}

function principalRole(roles: AccountRole[], activeCompanyId: string | null): AccountRole | undefined {
  return roles.find((role) => role.code === 'general_administrator' && role.companyId === null)
    ?? roles.find((role) => role.companyId === activeCompanyId)
    ?? roles[0]
}

function roleDetail(role: AccountRole, principal: AccountRole | undefined, session: SessionState): string {
  const current = principal?.code === role.code && principal.companyId === role.companyId
  const company = session.companies.find((item) => item.companyId === role.companyId)?.legalName
  const kind = current ? tx('Rol de acceso actual') : tx('Rol asignado')
  return company ? `${kind} · ${company}` : kind
}

function accountStatusName(status: string, active: boolean): string {
  if (status === 'PENDING_ACTIVATION')
  return tx('Pendiente de activación')
  if (status === 'INACTIVE' || !active)
  return tx('Inactiva')
  if (status === 'ACTIVE')
  return tx('Activa')
  return tx('No disponible')
}

function accountTone(status: string, active: boolean): string {
  if (status === 'PENDING_ACTIVATION')
  return 'pending'
  if (status === 'INACTIVE' || !active)
  return 'inactive'
  if (status === 'ACTIVE')
  return ''
  return 'inactive'
}

function employmentLabel(status: string): string {
  if (status === 'ACTIVE')
  return tx('Activo')
  if (status === 'INACTIVE')
  return tx('Inactivo')
  if (status === 'SUSPENDED')
  return tx('Suspendido')
  if (status === 'TERMINATED')
  return tx('Cesado')
  return status || tx('No registrado')
}

function shown(value: string | null | undefined): string {
  const text = value?.trim() ?? ''
  return text || tx('No registrado')
}

function initials(session: SessionState): string {
  const pair = `${session.user.firstName.trim().charAt(0)}${session.user.lastName.trim().charAt(0)}`.toUpperCase()
  return pair || accountName(session).slice(0, 2).toUpperCase() || '—'
}

function messageOf(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}

function isAllowedImage(bytes: Uint8Array): boolean {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
  return true
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
  return true
  return bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
}

function isProfile(value: unknown): value is Profile {
  if (!isRecord(value) || !isRecord(value.user) || !Array.isArray(value.roles))
  return false
  const user = value.user
  const employeeOk = value.employee === null || isLabor(value.employee)
  return employeeOk
    && typeof user.accountStatus === 'string'
    && typeof user.isActive === 'boolean'
    && typeof user.accessType === 'string'
    && typeof user.hasPhoto === 'boolean'
    && value.roles.every(isAccountRole)
}

function isLabor(value: unknown): value is LaborLink {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.jobTitle === 'string'
    && typeof value.companyName === 'string'
    && typeof value.employmentStatus === 'string'
}

function isAccountRole(value: unknown): value is AccountRole {
  return isRecord(value) && typeof value.code === 'string' && typeof value.name === 'string' && (value.companyId === null || typeof value.companyId === 'string')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function PencilIcon() {
  return <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" d="M4 20h4l10-10-4-4L4 16zM13 7l4 4" /></svg>
}

function AtIcon() {
  return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.7" d="M12 16a4 4 0 1 0-4-4v1a2 2 0 0 0 4 0M16 12v1.2a2.8 2.8 0 0 0 5.2 1.4" /><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>
}

function BuildingIcon() {
  return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.7" d="M4 20h16M6 20V6h7v14M13 10h5v10M8 9h2M8 12h2M8 15h2M15 13h2M15 16h2" /></svg>
}

function ShieldIcon() {
  return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.7" d="M12 3l7 3v6c0 4.2-2.8 7.2-7 9-4.2-1.8-7-4.8-7-9V6z" /></svg>
}

function PersonIcon() {
  return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="1.7" /><path fill="none" stroke="currentColor" strokeWidth="1.7" d="M5 19c1.4-3 3.6-4.5 7-4.5S17.6 16 19 19" /></svg>
}
