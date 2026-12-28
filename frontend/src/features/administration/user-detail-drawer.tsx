import { useEffect, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { companyLabel } from './user-registration.ts'
import {
  accessError,
  accountState,
  countLabel,
  initials,
  useUserDialog,
  userDate,
  type UserProfile,
} from './user-access.ts'
import './user-access.css'

export function UserDetailDrawer({ userId, canManage, currentUserId, busy, suspended, onClose, onEdit, onToggle, onResend }: {
  userId: string
  canManage: boolean
  currentUserId: string | null
  busy: boolean
  suspended: boolean
  onClose: () => void
  onEdit: () => void
  onToggle: (activate: boolean) => void
  onResend: () => void
}) {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const ref = useUserDialog(onClose, !suspended)

  useEffect(() => {
    let active = true
    setProfile(null)
    setError(null)
    void apiClient.getJson(`/api/v1/users/${userId}/profile`).then((body) => {
      if (active) setProfile(body as UserProfile)
    }).catch((caught: unknown) => {
      if (active) setError(accessError(caught))
    })
    return () => { active = false }
  }, [userId, attempt])

  const state = profile ? accountState(profile) : null
  const selected = new Set(profile?.permissions ?? [])
  const modules = profile?.catalog.modules ?? []
  const enabled = modules.filter((module) => module.permissions.some((code) => selected.has(code)))
  const disabled = modules.filter((module) => !module.permissions.some((code) => selected.has(code)))
  const permissionMap = new Map((profile?.catalog.permissions ?? []).map((permission) => [permission.code, permission]))

  function moduleCard(module: (typeof modules)[number]) {
    if (!profile) return null
    const codes = module.permissions.filter((code) => selected.has(code))
    return (
      <details className="ua-module" key={module.code}>
        <summary>
          <span className="ua-module-name">{module.name}</span>
          <span className={`ua-badge ${codes.length ? 'active' : 'inactive'}`}>{codes.length ? 'Habilitado' : 'Sin acceso'}</span>
          <span className="ua-count">{countLabel(codes.length, 'permiso', 'permisos')}</span>
          <Chevron />
        </summary>
        <div className="ua-module-body">
          {codes.length === 0 ? <p className="ua-muted">Esta cuenta no tiene permisos en este módulo.</p> : (
            <ul className="ua-permission-list">
              {codes.map((code) => {
                const permission = permissionMap.get(code)
                if (!permission) return null
                const inherited = profile.inheritedPermissions.includes(code)
                const companyIds = profile.permissionCompanies[code] ?? []
                const partial = !profile.globalAccess && companyIds.length > 0 && companyIds.length < profile.companies.length
                return (
                  <li key={code}>
                    <div className="ua-permission-text">
                      <strong>{permission.name}</strong>
                      {partial ? (
                        <small>Solo en: {profile.companies.filter((company) => companyIds.includes(company.companyId)).map(companyLabel).join(', ')}</small>
                      ) : null}
                    </div>
                    <div className="ua-tags">
                      <span className={`ua-badge ${permission.action === 'manage' ? 'manage' : 'view'}`}>
                        {permission.action === 'manage' ? 'Administración' : 'Consulta'}
                      </span>
                      <span className={`ua-badge ${inherited ? 'inherited' : 'custom'}`}>
                        {inherited ? 'Heredado del rol' : 'Personalizado'}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </details>
    )
  }

  return (
    <>
      <button type="button" className="overlay ua-overlay" aria-label="Cerrar detalles" tabIndex={-1} onClick={onClose} />
      <div ref={ref} tabIndex={-1} className="ua-drawer" role="dialog" aria-modal="true" aria-labelledby="user-detail-title">
        <header className="ua-head">
          <div>
            <h3 id="user-detail-title">Detalles del usuario</h3>
            <p>Información de la cuenta, empresas y permisos asignados</p>
          </div>
          <button type="button" className="btn icon" aria-label="Cerrar" onClick={onClose}>×</button>
        </header>
        <div className="ua-body">
          {error ? (
            <div className="ua-alert error" role="alert">
              <span>{error}</span>
              <button type="button" className="btn" onClick={() => setAttempt((value) => value + 1)}>Reintentar</button>
            </div>
          ) : null}
          {!profile && !error ? <p className="ua-muted" role="status">Cargando información del usuario…</p> : null}
          {profile && state ? (
            <>
              <section className="ua-identity" aria-label="Identidad del usuario">
                <span className="ua-avatar" aria-hidden="true">{initials(profile)}</span>
                <div className="ua-identity-text">
                  <strong>{profile.firstName} {profile.lastName}</strong>
                  <span>Usuario: {profile.username}</span>
                  <span>{profile.email}</span>
                  <div className="ua-tags">
                    <span className={`ua-badge ${state.tone}`}>{state.label}</span>
                    <span className={`ua-badge ${profile.emailVerified ? 'active' : 'pending'}`}>
                      {profile.emailVerified ? 'Correo verificado' : 'Correo pendiente de verificación'}
                    </span>
                  </div>
                </div>
              </section>

              <section className="ua-section" aria-labelledby="ua-account-title">
                <h4 id="ua-account-title">Resumen de cuenta</h4>
                <dl className="ua-summary">
                  <Item label="Rol base" value={profile.roles.map((role) => role.name).join(', ') || 'Sin rol'} />
                  <Item label="Empresas asignadas" value={countLabel(profile.companies.length, 'empresa', 'empresas')} />
                  <Item label="Fecha de registro" value={userDate(profile.createdAt)} />
                  <Item label="Último acceso" value={profile.lastLoginAt ? userDate(profile.lastLoginAt, true) : 'Sin acceso registrado'} />
                  <Item label="Estado de activación" value={
                    profile.accountStatus === 'PENDING_ACTIVATION'
                      ? 'Pendiente de activación'
                      : profile.activatedAt
                        ? `Activada el ${userDate(profile.activatedAt)}`
                        : state.label === 'Activo' ? 'Cuenta activada' : 'Sin fecha de activación'
                  } />
                  <Item label="Plataforma" value={profile.platforms.join(' y ') || 'Sin plataformas habilitadas'} />
                </dl>
              </section>

              <section className="ua-section" aria-labelledby="ua-companies-title">
                <h4 id="ua-companies-title">Empresas asignadas</h4>
                {profile.globalAccess ? <p className="ua-alert info">Esta cuenta conserva el alcance corporativo de administrador general en todas las empresas.</p> : null}
                {profile.companies.length === 0 ? <p className="ua-muted">Esta cuenta no tiene empresas asignadas visibles.</p> : (
                  <ul className="ua-company-list">
                    {profile.companies.map((company) => (
                      <li key={company.companyId} className={`ua-company ${company.isDefault ? 'selected' : ''}`}>
                        <div>
                          <strong>{companyLabel(company)}</strong>
                          <small>{company.taxId ? `RUC ${company.taxId}` : company.code ? `Código ${company.code}` : ''}</small>
                        </div>
                        <div className="ua-tags">
                          {!company.isActive ? <span className="ua-badge inactive">Empresa inactiva</span> : null}
                          <span className={`ua-badge ${company.isDefault ? 'view' : 'inherited'}`}>
                            {company.isDefault ? 'Predeterminada' : 'Acceso asignado'}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="ua-section" aria-labelledby="ua-permissions-title">
                <h4 id="ua-permissions-title">Permisos y módulos habilitados</h4>
                <p className="ua-description">Accesos que puede utilizar esta cuenta según su rol y configuración personalizada</p>
                {!profile.isActive || profile.accountStatus !== 'ACTIVE' ? (
                  <p className="ua-alert warning">La cuenta está en estado «{state.label}». Los permisos asignados no permiten ingresar mientras permanezca en este estado.</p>
                ) : null}
                <div className="ua-indicators">
                  <div><strong>{enabled.length}</strong><span>Módulos habilitados</span></div>
                  <div><strong>{profile.permissions.length}</strong><span>Permisos asignados</span></div>
                  <div><strong>{profile.companies.length}</strong><span>Empresas asignadas</span></div>
                </div>
                <div className="ua-modules">
                  {enabled.length === 0 ? <p className="ua-muted">Esta cuenta no tiene permisos efectivos registrados.</p> : enabled.map(moduleCard)}
                </div>
                {disabled.length > 0 ? (
                  <details className="ua-secondary">
                    <summary>Módulos sin acceso ({disabled.length})</summary>
                    <div className="ua-modules">{disabled.map(moduleCard)}</div>
                  </details>
                ) : null}
                {profile.removedPermissions.length > 0 ? (
                  <details className="ua-secondary">
                    <summary>Permisos del rol retirados ({profile.removedPermissions.length})</summary>
                    <ul className="ua-chip-list">
                      {profile.removedPermissions.map((code) => (
                        <li className="ua-badge inactive" key={code}>{permissionMap.get(code)?.name ?? 'Permiso adicional del sistema'}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </section>

              <section className="ua-section" aria-labelledby="ua-security-title">
                <h4 id="ua-security-title">Seguridad de la cuenta</h4>
                <dl className="ua-security">
                  <Item label="Estado de cuenta" value={state.label} />
                  <Item label="Verificación del correo" value={profile.emailVerified ? 'Verificado' : 'Pendiente de verificación'} />
                  <Item label="Método de autenticación" value={profile.authentication} />
                  <Item label="Modalidad de alta" value={
                    profile.credentialMode === 'admin_password'
                      ? 'Contraseña inicial definida por el administrador'
                      : profile.credentialMode === 'invitation'
                        ? 'Invitación por correo'
                        : 'Cuenta anterior al registro de modalidades'
                  } />
                  <Item label="Último acceso" value={profile.lastLoginAt ? userDate(profile.lastLoginAt, true) : 'Sin acceso registrado'} />
                  <Item label="Plataformas habilitadas" value={profile.platforms.join(' y ') || 'Ninguna'} />
                </dl>
              </section>
            </>
          ) : null}
        </div>
        <footer className="ua-foot">
          <div className="ua-foot-start">
            {canManage && profile?.accountStatus === 'PENDING_ACTIVATION' ? (
              <button type="button" className="btn soft" disabled={busy} onClick={onResend}>Reenviar invitación</button>
            ) : null}
            {canManage && profile && profile.accountStatus !== 'PENDING_ACTIVATION' && profile.id !== currentUserId ? (
              <button type="button" className={profile.isActive ? 'btn danger' : 'btn soft'} disabled={busy} onClick={() => onToggle(!profile.isActive)}>
                {profile.isActive ? 'Desactivar usuario' : 'Activar usuario'}
              </button>
            ) : null}
          </div>
          <div className="ua-foot-end">
            {canManage && profile ? (
              <button type="button" className="btn" onClick={onEdit} disabled={!profile.canEdit} title={profile.editRestriction ?? undefined}>Editar usuario</button>
            ) : null}
            <button type="button" className="btn primary" onClick={onClose}>Cerrar</button>
          </div>
        </footer>
      </div>
    </>
  )
}

function Item({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>
}

export function Chevron() {
  return (
    <svg className="ua-chevron" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <path d="m5 7.5 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
