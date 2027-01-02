import { useEffect, useMemo, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { Workspace } from '../shell/Workspace.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './mobile-access-page.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type AccessStatus = 'PENDING_BINDING' | 'LINKED' | 'DISABLED' | 'BLOCKED'
type DeviceStatus = 'ENROLLED' | 'PENDING' | 'UNAVAILABLE'
type AppRole = 'TECHNICIAN' | 'ADMINISTRATOR'

interface PermissionItem {
  code: string
  name: string
  description: string
  enabled?: boolean
}

interface AccessRow {
  id: string
  employeeId: string
  userId: string
  companyId: string
  companyName: string
  status: AccessStatus
  appRole: AppRole
  referenceMac: string | null
  fullName: string
  firstName: string
  lastName: string
  jobTitle: string
  areaName: string | null
  documentType: string
  documentNumber: string
  email: string | null
  phone: string | null
  address: string | null
  permissionCount: number
  deviceStatus: DeviceStatus
  lastAccessAt: string | null
  firstAccessAt: string | null
  passwordConfigured?: boolean
}

interface AccessDetail extends AccessRow {
  permissions: PermissionItem[]
  device: {
    id: string
    installId: string
    platform: string
    model: string | null
    appVersion: string | null
    macAddress: string | null
    status: string
    enrolledAt: string
    lastSeenAt: string | null
  } | null
}

interface DirectoryBody {
  items: AccessRow[]
  total: number
  page: number
  pageSize: number
  indicators: { authorized: number; pending: number; suspended: number; enrolled: number }
  companies: { id: string; legalName: string }[]
  permissionCatalog: PermissionItem[]
}

interface EmployeeMatch {
  id: string
  userId: string | null
  firstName: string
  lastName: string
  fullName: string
  documentType: string
  documentNumber: string
  jobTitle: string
  companyId: string
  companyName: string
  areaName: string | null
  phone: string | null
  email: string | null
  address: string | null
  enabled?: boolean
  alreadyAuthorized?: boolean
  selectable?: boolean
}

const DEFAULT_PERMISSIONS = ['mobile.access']

const PERM_LABELS: Record<string, { name: string; description: string }> = {
  'mobile.access': { name: 'Permitir acceso a SIGO', description: 'Si se desactiva, el empleado no podrá iniciar sesión en la aplicación.' },
  'mobile.inventory.read': { name: 'Consultar inventario', description: 'Consulta productos y equipos disponibles.' },
  'mobile.inventory.entry': { name: 'Registrar entrada de equipos', description: 'Registra recepciones autorizadas de inventario.' },
  'mobile.inventory.edit': { name: 'Editar equipos', description: 'Actualiza los datos de equipos ya registrados.' },
  'mobile.inventory.exit': { name: 'Registrar salida de equipos', description: 'Registra entregas o consumos autorizados.' },
  'mobile.admin.staff.view': { name: 'Consultar personal autorizado', description: 'Consulta el personal con acceso a SIGO.' },
  'mobile.admin.staff.manage': { name: 'Administrar personal autorizado', description: 'Gestiona las autorizaciones de la aplicación.' },
  'mobile.admin.tasks.view': { name: 'Consultar tareas e instalaciones', description: 'Consulta tareas e instalaciones de la empresa.' },
  'mobile.admin.tasks.manage': { name: 'Gestionar tareas e instalaciones', description: 'Administra tareas e instalaciones desde la aplicación.' },
  'mobile.admin.inventory.view': { name: 'Consultar inventario y movimientos', description: 'Consulta inventario y movimientos de la empresa.' },
  'mobile.admin.inventory.manage': { name: 'Administrar inventario y movimientos', description: 'Administra inventario y movimientos desde la aplicación.' },
  'mobile.admin.operations.view': { name: 'Consultar información operativa', description: 'Consulta la información operativa de la aplicación.' },
}

const TECHNICIAN_GROUPS: { title: string; codes: string[] }[] = [
  { title: 'Inventario y movimientos', codes: ['mobile.inventory.read', 'mobile.inventory.edit'] },
  { title: 'Movimientos de inventario', codes: ['mobile.inventory.entry', 'mobile.inventory.exit'] },
]

const ADMINISTRATOR_GROUPS: { title: string; codes: string[] }[] = [
  { title: 'Personal autorizado', codes: ['mobile.admin.staff.view', 'mobile.admin.staff.manage'] },
  { title: 'Tareas e instalaciones', codes: ['mobile.admin.tasks.view', 'mobile.admin.tasks.manage'] },
  { title: 'Inventario y movimientos', codes: ['mobile.admin.inventory.view', 'mobile.admin.inventory.manage'] },
  { title: 'Información operativa', codes: ['mobile.admin.operations.view'] },
]

function groupsForRole(role: AppRole | '') {
  if (role === 'ADMINISTRATOR')
  return ADMINISTRATOR_GROUPS
  if (role === 'TECHNICIAN')
  return TECHNICIAN_GROUPS
  return []
}

function codesForRole(role: AppRole) {
  return ['mobile.access', ...groupsForRole(role).flatMap((group) => group.codes)]
}

export function MobileAccessPage() {
  const { ask, dialog } = useConfirmDialog()
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [directory, setDirectory] = useState<DirectoryBody | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<AccessDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AccessDetail | null>(null)
  const [saving, setSaving] = useState(false)
  const [unlinking, setUnlinking] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(query.trim())
      setPage(1)
    }, 280)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    setLoading(true)
    const params = new URLSearchParams({ page: String(page), pageSize: '10' })
    if (search) params.set('q', search)
    if (companyId) params.set('companyId', companyId)
    if (status) params.set('status', status)
    void
  apiClient.getJson(`/api/v1/mobile/accesses?${params.toString()}`).then((body) => {
      if (!active) return
      if (!isDirectory(body)) {
        setError(tx('No se pudo cargar el directorio de accesos móviles.'))
        return
      }
      setDirectory(body)
      setError(null)
    }).catch((caught: unknown) => {
      if (active) setError(messageOf(caught))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [search, companyId, status, page])

  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (formOpen) return
        closeDrawer()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawerOpen, formOpen])

  const catalog = directory?.permissionCatalog ?? []
  const indicators = directory?.indicators ?? { authorized: 0, pending: 0, suspended: 0, enrolled: 0 }
  const totalPages = Math.max(1, Math.ceil((directory?.total ?? 0) / (directory?.pageSize ?? 10)))

  async function openDetails(id: string) {
    setSelectedId(id)
    setDrawerOpen(true)
    setDetail(null)
    setDetailError(null)
    setDetailLoading(true)
    try {
      const body = await apiClient.getJson(`/api/v1/mobile/accesses/${id}`)
      if (!isDetail(body))
  throw new Error('invalid')
      setDetail(body)
    } catch (caught) {
      setDetailError(messageOf(caught, tx('No se pudieron cargar los detalles del acceso.')))
    } finally {
      setDetailLoading(false)
    }
  }

  function closeDrawer() {
    setDrawerOpen(false)
    setSelectedId(null)
    setDetail(null)
    setDetailError(null)
  }

  function openCreate() {
    setEditing(null)
    setFormOpen(true)
  }

  async function openEdit(id: string) {
    try {
      const body = await apiClient.getJson(`/api/v1/mobile/accesses/${id}`)
      if (!isDetail(body))
  throw new Error('invalid')
      setEditing(body)
      setDrawerOpen(false)
      setFormOpen(true)
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo abrir la edición del acceso.')))
    }
  }

  async function editFromDrawer() {
    if (!detail) return
    await openEdit(detail.id)
  }

  async function removeAccess() {
    if (!detail) return
    const confirmed = await ask({ title: tx('Eliminar acceso móvil'), body: tx('Se revocarán las sesiones y el acceso dejará de mostrarse en el directorio.'), record: detail.fullName, confirmLabel: tx('Eliminar'), tone: 'danger' })
    if (!confirmed) return
    setDetailError(null)
    try {
      await apiClient.deleteJson(`/api/v1/mobile/accesses/${detail.id}`)
      closeDrawer()
      setNotice(tx('Acceso móvil eliminado.'))
      window.setTimeout(() => setNotice(null), 3200)
      await reloadCurrentPage()
    } catch (caught) {
      setDetailError(messageOf(caught, tx('No se pudo eliminar el acceso móvil.')))
    }
  }

  async function unlinkDevice() {
    if (!detail?.device) return
    const confirmed = await ask({ title: tx('Desvincular dispositivo'), body: tx('Se revocarán las sesiones actuales y la cuenta quedará pendiente de vinculación. ¿Desvincular el dispositivo?'), confirmLabel: tx('Desvincular'), tone: 'danger' })
    if (!confirmed) return
    setUnlinking(true)
    setDetailError(null)
    try {
      const body = await apiClient.postJson(`/api/v1/mobile/accesses/${detail.id}/unlink`, {})
      if (!isDetail(body))
  throw new Error('invalid')
      setDetail(body)
      setNotice(tx('El dispositivo quedó desvinculado. El personal podrá registrar uno nuevo en el siguiente inicio de sesión.'))
      window.setTimeout(() => setNotice(null), 3200)
      await reloadCurrentPage()
    } catch (caught) {
      setDetailError(messageOf(caught, tx('No se pudo desvincular el dispositivo.')))
    } finally {
      setUnlinking(false)
    }
  }

  async function reloadCurrentPage() {
    const params = new URLSearchParams({ page: String(page), pageSize: '10' })
    if (search) params.set('q', search)
    if (companyId) params.set('companyId', companyId)
    if (status) params.set('status', status)
    const body = await apiClient.getJson(`/api/v1/mobile/accesses?${params.toString()}`)
    if (isDirectory(body)) setDirectory(body)
  }

  async function handleSaved(message: string, accessId?: string) {
    setFormOpen(false)
    setEditing(null)
    setNotice(message)
    window.setTimeout(() => setNotice(null), 2800)
    await reloadCurrentPage()
    if (accessId && drawerOpen)
  await openDetails(accessId)
  }

  return (
    <Workspace title={tx('App móvil')}>
      <div className="hisp-mobile">
        <div className="page-head">
          <div>
            <div className="eyebrow">{tx('Administración de acceso móvil')}</div>
            <h1>{tx('Acceso a SIGO')}</h1>
            <p className="lead">{tx('Administra las autorizaciones del personal, asigna roles y configura los permisos de acceso a SIGO.')}</p>
          </div>
          <button className="btn primary" type="button" onClick={openCreate}>{tx('＋ Registrar acceso')}</button>
        </div>

        {error ? <p className="alert" role="alert">{error}</p> : null}
        {notice ? <p className="ok">{notice}</p> : null}

        <div className="stats">
          <div className="stat"><div className="label">{tx('Cuentas vinculadas')}</div><div className="value">{indicators.authorized}</div><div className="hint">{tx('Con dispositivo registrado')}</div><span className="ico">♙</span></div>
          <div className="stat"><div className="label">{tx('Pendientes de vinculación')}</div><div className="value">{indicators.pending}</div><div className="hint">{tx('Esperan el primer acceso')}</div><span className="ico">◷</span></div>
          <div className="stat"><div className="label">{tx('Dispositivos vinculados')}</div><div className="value">{indicators.enrolled}</div><div className="hint">{tx('Registrados en el primer acceso')}</div><span className="ico">▣</span></div>
          <div className="stat"><div className="label">{tx('Accesos restringidos')}</div><div className="value">{indicators.suspended}</div><div className="hint">{tx('Autorizaciones bloqueadas')}</div><span className="ico">⊘</span></div>
        </div>

        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>{tx('Personal con acceso móvil')}</h2>
              <p>{tx('Registra qué técnicos pueden ingresar a SIGO y qué operaciones tienen autorizadas.')}</p>
            </div>
            <button className="btn small" type="button" onClick={openCreate}>{tx('＋ Nuevo acceso')}</button>
          </div>
          <div className="filters">
            <input className="control search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tx('Buscar por nombre, DNI o correo...')} />
            <select className="control" value={companyId} onChange={(event) => { setCompanyId(event.target.value); setPage(1) }}>
              <option value="">{tx('Todas las empresas')}</option>
              {(directory?.companies ?? []).map((company) => <option key={company.id} value={company.id}>{company.legalName}</option>)}
            </select>
            <select className="control" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
              <option value="">{tx('Todos los estados')}</option>
              <option value="LINKED">{tx('Vinculado')}</option>
              <option value="PENDING_BINDING">{tx('Pendiente de vinculación')}</option>
              <option value="BLOCKED">{tx('Bloqueado')}</option>
            </select>
          </div>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>{tx('Personal')}</th>
                  <th>{tx('Empresa')}</th>
                  <th>{tx('Rol en la app')}</th>
                  <th>{tx('Estado del acceso')}</th>
                  <th>{tx('Dispositivo')}</th>
                  <th>{tx('Permisos')}</th>
                  <th>{tx('Último acceso')}</th>
                  <th>{tx('Acciones')}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8}><div className="empty">{tx('Cargando accesos móviles…')}</div></td></tr>
                ) : null}
                {!loading && (directory?.items.length ?? 0) === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <div className="empty">
                        <strong>{tx('Todavía no hay personal con acceso móvil')}</strong>
                        {tx('Use «Registrar acceso» para autorizar un empleado existente del módulo Personal.')}
                      </div>
                    </td>
                  </tr>
                ) : null}
                {(directory?.items ?? []).map((row) => (
                  <tr key={row.id} className={selectedId === row.id ? 'selected' : ''}>
                    <td>
                      <div className="person">
                        <div className="miniavatar">{initials(row.fullName)}</div>
                        <div>
                          <b>{row.fullName}</b>
                          <small>{row.documentType} {row.documentNumber} · {row.jobTitle || tx('Sin cargo')}</small>
                        </div>
                      </div>
                    </td>
                    <td>{row.companyName}</td>
                    <td>{row.appRole === 'ADMINISTRATOR' ? tx('Administrador') : tx('Técnico')}</td>
                    <td><StatusPill kind="access" value={row.status} /></td>
                    <td><StatusPill kind="device" value={row.deviceStatus} /></td>
                    <td>{row.permissionCount} permisos</td>
                    <td>{row.lastAccessAt ? formatDateTime(row.lastAccessAt) : tx('Sin acceso')}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          className="btn small"
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation()
                            void
  openDetails(row.id)
                          }}
                        >
                          {tx('Ver detalles')}
                        </button>
                        <button
                          className="btn small primary"
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation()
                            void
  openEdit(row.id)
                          }}
                        >
                          {tx('Editar')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-foot">
            <span>{directory ? `${directory.total} registro${directory.total === 1 ? '' : 's'}` : '—'}</span>
            <div className="pager">
              <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>{tx('Anterior')}</button>
              <button type="button" className="current" disabled>{page} / {totalPages}</button>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)}>{tx('Siguiente')}</button>
            </div>
          </div>
        </section>

        <div className={`drawer-back${drawerOpen ? ' show' : ''}`} onClick={closeDrawer} aria-hidden={!drawerOpen} />
        <aside className={`drawer${drawerOpen ? ' show' : ''}`} role="dialog" aria-modal="true" aria-label={tx('Detalles del acceso móvil')}>
          <div className="drawer-head">
            <div>
              <div className="eyebrow">{tx('Acceso móvil · Detalle del técnico')}</div>
              <h2>{tx('Detalles del acceso')}</h2>
            </div>
            <button className="close" type="button" onClick={closeDrawer} aria-label={tx('Cerrar')}>×</button>
          </div>
          <div className="drawer-body">
            {detailLoading ? <p className="help">{tx('Cargando detalles…')}</p> : null}
            {detailError ? (
              <div>
                <p className="alert" role="alert">{detailError}</p>
                {selectedId ? <button className="btn small" type="button" onClick={() => void
  openDetails(selectedId)}>{tx('Reintentar')}</button> : null}
              </div>
            ) : null}
            {detail ? (
              <>
                <div className="drawer-person">
                  <div className="miniavatar">{initials(detail.fullName)}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b>{detail.fullName}</b>
                    <small>{detail.jobTitle || tx('Sin cargo')} · {detail.companyName}</small>
                  </div>
                  <StatusPill kind="access" value={detail.status} />
                </div>
                <div className="drawer-grid">
                  <div className="drawer-data"><small>{'DOCUMENTO'}</small><b>{detail.documentType} {detail.documentNumber}</b></div>
                  <div className="drawer-data"><small>{'EMPRESA'}</small><b>{detail.companyName}</b></div>
                  <div className="drawer-data"><small>{tx('ROL EN SIGO')}</small><b>{detail.appRole === 'ADMINISTRATOR' ? tx('Administrador') : tx('Técnico')}</b></div>
                  <div className="drawer-data"><small>{tx('TELÉFONO')}</small><b>{detail.phone || tx('No registrado')}</b></div>
                  <div className="drawer-data"><small>{'CORREO'}</small><b>{detail.email || tx('No registrado')}</b></div>
                  <div className="drawer-data" style={{ gridColumn: '1 / -1' }}><small>{tx('DIRECCIÓN / ZONA')}</small><b>{detail.address || '—'}</b></div>
                </div>
                <div className="drawer-section">{tx('Permisos de la aplicación')}</div>
                <div className="drawer-perms">
                  {detail.permissions.map((permission) => (
                    <div key={permission.code} className="drawer-perm">
                      <div>
                        <b>{tx(PERM_LABELS[permission.code]?.name ?? permission.name)}</b>
                        <small>{tx(PERM_LABELS[permission.code]?.description ?? permission.description)}</small>
                      </div>
                      <span className={`pill ${permission.enabled ? 'green' : 'gray'}`}>{permission.enabled ? tx('Activo') : tx('Inactivo')}</span>
                    </div>
                  ))}
                </div>
                <div className="drawer-section">{tx('Dispositivo del técnico')}</div>
                <div className="drawer-device">
                  <div className="device-line"><span>{tx('Estado')}</span><b>{statusLabel(detail.status)}</b></div>
                  <div className="device-line"><span>{tx('Rol de aplicación')}</span><b>{detail.appRole === 'ADMINISTRATOR' ? tx('Administrador') : tx('Técnico')}</b></div>
                  <div className="device-line"><span>{tx('Empresa responsable')}</span><b>{detail.companyName}</b></div>
                  <div className="device-line"><span>{tx('Identificador del dispositivo')}</span><b>{detail.device?.installId || tx('Aún no registrado')}</b></div>
                  <div className="device-line"><span>{tx('Información del dispositivo')}</span><b>{deviceInfo(detail)}</b></div>
                  <div className="device-line"><span>{tx('MAC de referencia')}</span><b>{detail.referenceMac || detail.device?.macAddress || tx('Dato informativo no proporcionado')}</b></div>
                  <div className="device-line"><span>{tx('Fecha del primer acceso')}</span><b>{detail.firstAccessAt ? formatDateTime(detail.firstAccessAt) : tx('Aún no registrado')}</b></div>
                  <div className="device-line"><span>{tx('Último acceso')}</span><b>{detail.lastAccessAt ? formatDateTime(detail.lastAccessAt) : tx('Sin acceso')}</b></div>
                </div>
              </>
            ) : null}
          </div>
          <div className="drawer-foot">
            <button className="btn" type="button" onClick={closeDrawer}>{tx('Cerrar')}</button>
            <button className="btn" type="button" disabled={!detail} onClick={() => void
  removeAccess()}>{tx('Eliminar')}</button>
            <button className="btn" type="button" disabled={!detail?.device || unlinking} onClick={() => void
  unlinkDevice()}>{tx('Desvincular dispositivo')}</button>
            <button className="btn primary" type="button" disabled={!detail} onClick={() => void
  editFromDrawer()}>{tx('Editar acceso')}</button>
          </div>
        </aside>

        {formOpen ? (
          <AccessFormModal
            companies={directory?.companies ?? []}
            catalog={catalog}
            editing={editing}
            saving={saving}
            setSaving={setSaving}
            onClose={() => { setFormOpen(false); setEditing(null) }}
            onSaved={handleSaved}
          />
        ) : null}
      </div>
      {dialog}
    </Workspace>
  )
}

function AccessFormModal({
  companies,
  catalog,
  editing,
  saving,
  setSaving,
  onClose,
  onSaved,
}: {
  companies: { id: string; legalName: string }[]
  catalog: PermissionItem[]
  editing: AccessDetail | null
  saving: boolean
  setSaving: (value: boolean) => void
  onClose: () => void
  onSaved: (message: string, accessId?: string) => Promise<void>
}) {
  const isEdit = Boolean(editing)
  const [techQuery, setTechQuery] = useState('')
  const [matches, setMatches] = useState<EmployeeMatch[]>([])
  const [searching, setSearching] = useState(false)
  const [employee, setEmployee] = useState<EmployeeMatch | null>(null)
  const [companyId, setCompanyId] = useState('')
  const [accessStatus, setAccessStatus] = useState<AccessStatus>('PENDING_BINDING')
  const [appRole, setAppRole] = useState<AppRole | ''>('')
  const [permissions, setPermissions] = useState<string[]>(DEFAULT_PERMISSIONS)
  const [mac, setMac] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false)
  const [passwordTouched, setPasswordTouched] = useState(false)
  const [confirmTouched, setConfirmTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!editing) return
    setEmployee({
      id: editing.employeeId,
      userId: editing.userId,
      firstName: editing.firstName,
      lastName: editing.lastName,
      fullName: editing.fullName,
      documentType: editing.documentType,
      documentNumber: editing.documentNumber,
      jobTitle: editing.jobTitle,
      companyId: editing.companyId,
      companyName: editing.companyName,
      areaName: editing.areaName,
      phone: editing.phone,
      email: editing.email,
      address: editing.address,
    })
    setCompanyId(editing.companyId)
    setAccessStatus(editing.status === 'DISABLED' ? 'BLOCKED' : editing.status)
    setAppRole(editing.appRole === 'ADMINISTRATOR' ? 'ADMINISTRATOR' : 'TECHNICIAN')
    setPermissions(editing.permissions.filter((item) => item.enabled && codesForRole(editing.appRole === 'ADMINISTRATOR' ? 'ADMINISTRATOR' : 'TECHNICIAN').includes(item.code)).map((item) => item.code))
    setMac(editing.referenceMac ?? '')
    setPassword('')
    setPasswordConfirm('')
    setShowPassword(false)
    setShowPasswordConfirm(false)
    setPasswordTouched(false)
    setConfirmTouched(false)
    setTechQuery(editing.fullName)
  }, [editing])

  useEffect(() => {
    if (isEdit) return
    const term = techQuery.trim()
    if (term.length < 2 || employee) {
      setMatches([])
      return
    }
    let active = true
    const timer = window.setTimeout(() => {
      setSearching(true)
      const params = new URLSearchParams({ q: term })
      if (companyId) params.set('companyId', companyId)
      void
  apiClient.getJson(`/api/v1/mobile/accesses/employees?${params.toString()}`).then((body) => {
        if (!active) return
        setMatches(Array.isArray(body) ? body.filter(isEmployeeMatch) : [])
      }).catch(() => {
        if (active) setMatches([])
      }).finally(() => {
        if (active) setSearching(false)
      })
    }, 250)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [techQuery, companyId, employee, isEdit])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const permissionMeta = useMemo(() => {
    const map = new Map(catalog.map((item) => [item.code, item]))
    return map
  }, [catalog])

  function togglePermission(code: string) {
    setPermissions((current) => (current.includes(code) ? current.filter((item) => item !== code) : [...current, code]))
  }

  function selectRole(role: AppRole) {
    setAppRole(role)
    const allowed = new Set(codesForRole(role))
    setPermissions((current) => {
      const kept = current.filter((code) => allowed.has(code))
      return kept.includes('mobile.access') || isEdit ? kept : ['mobile.access', ...kept]
    })
  }

  function selectEmployee(match: EmployeeMatch) {
    if (match.alreadyAuthorized) {
      setError(tx('Este empleado ya tiene una autorización para SIGO.'))
      return
    }
    if (match.selectable === false || match.enabled === false) {
      setError(tx('Solo se puede autorizar a personal activo.'))
      return
    }
    setError(null)
    setEmployee(match)
    setTechQuery(match.fullName)
    setCompanyId(match.companyId)
    setMatches([])
  }

  async function save() {
    if (!employee) {
      setError(tx('Seleccione primero un empleado del módulo Personal.'))
      return
    }
    if (!companyId) {
      setError(tx('Seleccione la empresa responsable.'))
      return
    }
    if (!appRole) {
      setError(tx('Seleccione el rol dentro de SIGO.'))
      return
    }
    const passwordError = validateAccessPassword(password, passwordConfirm, !isEdit)
    if (passwordError) {
      setError(passwordError)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const payload = {
        employeeId: employee.id,
        companyId,
        status: accessStatus === 'LINKED' ? 'LINKED' : accessStatus === 'BLOCKED' ? 'BLOCKED' : 'PENDING_BINDING',
        appRole,
        referenceMac: mac.trim() || null,
        permissions,
        ...(password ? { password, passwordConfirm } : {}),
      }
      const body = isEdit
        ? await apiClient.patchJson(`/api/v1/mobile/accesses/${editing!.id}`, {
            status: payload.status,
            appRole: payload.appRole,
            referenceMac: payload.referenceMac,
            permissions: payload.permissions,
            ...(password ? { password, passwordConfirm } : {}),
          })
        : await apiClient.postJson('/api/v1/mobile/accesses', payload)
      const id = isRecord(body) && typeof body.id === 'string' ? body.id : editing?.id
      await onSaved(isEdit ? tx('Acceso móvil actualizado.') : tx('Autorización guardada.'), id)
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo guardar la autorización.')))
    } finally {
      setSaving(false)
    }
  }

  const passwordError = passwordFieldError(password, !isEdit, passwordTouched || password.length > 0)
  const confirmError = confirmFieldError(password, passwordConfirm, !isEdit, confirmTouched || passwordConfirm.length > 0)
  const canSave = Boolean(employee && companyId && appRole && permissions.includes('mobile.access'))
    && !passwordFieldError(password, !isEdit, true)
    && !confirmFieldError(password, passwordConfirm, !isEdit, true)

  return (
    <div className="modalback" onClick={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mobile-access-form-title">
        <div className="modalhead">
          <div>
            <div className="eyebrow">{tx('Autorización móvil')}</div>
            <h2 id="mobile-access-form-title">{isEdit ? tx('Editar autorización móvil') : tx('Registrar autorización móvil')}</h2>
          </div>
          <button className="close" type="button" onClick={onClose} disabled={saving}>×</button>
        </div>
        <div className="modalbody">
          <div className="formgrid">
            <div className="formsection">{tx('1. Identificación del personal')}</div>
            <div className="field full">
              <label>{tx('Buscar personal *')}</label>
              <input
                className="control"
                value={techQuery}
                disabled={isEdit}
                onChange={(event) => {
                  setTechQuery(event.target.value)
                  setEmployee(null)
                }}
                placeholder={tx('Buscar por nombre, apellido, DNI u otro identificador')}
              />
              {!isEdit && !employee && matches.length > 0 ? (
                <div className="matchlist">
                  {matches.map((match) => (
                    <button
                      key={match.id}
                      type="button"
                      className={`match${match.selectable === false ? ' disabled' : ''}`}
                      onClick={() => selectEmployee(match)}
                    >
                      <span>
                        <b>{match.fullName}</b>
                        <small>{match.documentType} {match.documentNumber} · {match.areaName || tx('Sin área')} · {match.jobTitle || tx('Sin cargo')} · {match.companyName}</small>
                      </span>
                      <span>{match.alreadyAuthorized ? tx('Ya autorizado') : match.selectable === false ? tx('No activo') : tx('Seleccionar')}</span>
                    </button>
                  ))}
                </div>
              ) : null}
              {!isEdit && searching ? <div className="help">{tx('Buscando…')}</div> : null}
            </div>

            {employee ? (
              <div className="field full selected-tech">
                <div className="selected-tech-head">
                  <div className="miniavatar">{initials(employee.fullName)}</div>
                  <div>
                    <b>{employee.fullName}</b>
                    <small>{employee.jobTitle || tx('Sin cargo')} · {employee.areaName || tx('Sin área')} · {employee.companyName}</small>
                  </div>
                  <span className="pill green">{tx('Personal existente')}</span>
                </div>
                <div className="tech-info-grid">
                  <div><small>{'DOCUMENTO'}</small><b>{employee.documentType} {employee.documentNumber}</b></div>
                  <div><small>{tx('ÁREA')}</small><b>{employee.areaName || tx('Sin área')}</b></div>
                  <div><small>CARGO</small><b>{employee.jobTitle || tx('Sin cargo')}</b></div>
                  <div><small>{'EMPRESA'}</small><b>{employee.companyName}</b></div>
                  <div><small>{tx('TELÉFONO')}</small><b>{employee.phone || tx('No registrado')}</b></div>
                  <div><small>{'CORREO'}</small><b>{employee.email || tx('No registrado')}</b></div>
                </div>
              </div>
            ) : null}

            <div className="formsection">{tx('2. Configuración de acceso')}</div>
            <div className="field">
              <label>{tx('Empresa responsable *')}</label>
              <select className="control" value={companyId} disabled={isEdit || Boolean(employee)} onChange={(event) => setCompanyId(event.target.value)}>
                <option value="">{tx('Seleccione')}</option>
                {companies.map((company) => <option key={company.id} value={company.id}>{company.legalName}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="mobile-access-status">{tx('Estado de autorización *')}</label>
              <select
                id="mobile-access-status"
                className="control"
                value={accessStatus === 'DISABLED' ? 'BLOCKED' : accessStatus}
                onChange={(event) => setAccessStatus(event.target.value as AccessStatus)}
              >
                <option value="PENDING_BINDING">{tx('Pendiente de vinculación')}</option>
                <option value="LINKED" disabled>{tx('Vinculado')}</option>
                <option value="BLOCKED">{tx('Bloqueado')}</option>
              </select>
            </div>
            <div className="field full">
              <label>{tx('Rol dentro de SIGO *')}</label>
              <div className="rolegrid">
                <button type="button" className={`rolecard${appRole === 'ADMINISTRATOR' ? ' selected' : ''}`} onClick={() => selectRole('ADMINISTRATOR')}>
                  <b>{tx('Administrador')}</b>
                  <small>{tx('Funciones administrativas de la aplicación, según los permisos asignados.')}</small>
                </button>
                <button type="button" className={`rolecard${appRole === 'TECHNICIAN' ? ' selected' : ''}`} onClick={() => selectRole('TECHNICIAN')}>
                  <b>{tx('Técnico')}</b>
                  <small>{tx('Funciones operativas de campo, tareas, instalaciones y movimientos de equipos.')}</small>
                </button>
              </div>
            </div>

            <div className="formsection">{tx('3. Credenciales de acceso a SIGO')}</div>
            {isEdit ? (
              <div className="help">
                {editing?.passwordConfigured === false
                  ? tx('Esta autorización todavía no tiene una contraseña configurada.')
                  : tx('Contraseña configurada. Los campos siguientes permiten restablecerla; déjelos en blanco para conservar la actual.')}
              </div>
            ) : null}
            <div className="field">
              <label htmlFor="mobile-access-password">{isEdit ? tx('Nueva contraseña') : tx('Contraseña *')}</label>
              <div className="password-field">
                <input
                  id="mobile-access-password"
                  className="control"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  autoComplete="new-password"
                  aria-invalid={Boolean(passwordError)}
                  onChange={(event) => { setPassword(event.target.value); setPasswordTouched(true) }}
                  onBlur={() => setPasswordTouched(true)}
                  placeholder={isEdit ? tx('Dejar en blanco para conservar la actual') : tx('Mínimo 12 caracteres, con letra y número')}
                />
                <button className="password-toggle" type="button" aria-label={showPassword ? tx('Ocultar contraseña') : tx('Mostrar contraseña')} onClick={() => setShowPassword((value) => !value)}>
                  <EyeIcon open={showPassword} />
                </button>
              </div>
              {passwordError ? <div className="field-error" role="alert">{passwordError}</div> : null}
            </div>
            <div className="field">
              <label htmlFor="mobile-access-password-confirm">{isEdit ? tx('Confirmar nueva contraseña') : tx('Confirmar contraseña *')}</label>
              <div className="password-field">
                <input
                  id="mobile-access-password-confirm"
                  className="control"
                  type={showPasswordConfirm ? 'text' : 'password'}
                  value={passwordConfirm}
                  autoComplete="new-password"
                  aria-invalid={Boolean(confirmError)}
                  onChange={(event) => { setPasswordConfirm(event.target.value); setConfirmTouched(true) }}
                  onBlur={() => setConfirmTouched(true)}
                  placeholder={isEdit ? tx('Dejar en blanco para conservar la actual') : tx('Repita la contraseña')}
                />
                <button className="password-toggle" type="button" aria-label={showPasswordConfirm ? tx('Ocultar confirmación') : tx('Mostrar confirmación')} onClick={() => setShowPasswordConfirm((value) => !value)}>
                  <EyeIcon open={showPasswordConfirm} />
                </button>
              </div>
              {confirmError ? <div className="field-error" role="alert">{confirmError}</div> : null}
              <div className="help">{tx('La contraseña se almacena cifrada en el servidor y nunca se muestra después de guardarla.')}</div>
            </div>

            <div className="formsection">{tx('4. Permisos de la aplicación')}</div>
            <div className="field full">
              <div className="permgroup">
                <div className="sectiontitle">{tx('Acceso a la aplicación')}</div>
                <div className="permgrid">
                  <div className="perm">
                    <div>
                      <b>{tx(PERM_LABELS['mobile.access']?.name ?? 'Permitir acceso a SIGO')}</b>
                      <small>{tx(PERM_LABELS['mobile.access']?.description ?? '')}</small>
                    </div>
                    <input className="switch" type="checkbox" checked={permissions.includes('mobile.access')} onChange={() => togglePermission('mobile.access')} aria-label={tx('Permitir acceso a SIGO')} />
                  </div>
                </div>
              </div>
              {appRole ? groupsForRole(appRole).map((group) => (
                <div key={group.title} className="permgroup">
                  <div className="sectiontitle">{tx(group.title)}</div>
                  <div className="permgrid">
                    {group.codes.map((code) => {
                      const meta = permissionMeta.get(code)
                      const fallback = PERM_LABELS[code]
                      const name = fallback?.name ?? meta?.name ?? code
                      const description = fallback?.description ?? meta?.description ?? ''
                      return (
                        <div key={code} className="perm">
                          <div>
                            <b>{tx(name)}</b>
                            <small>{tx(description)}</small>
                          </div>
                          <input
                            className="switch"
                            type="checkbox"
                            checked={permissions.includes(code)}
                            onChange={() => togglePermission(code)}
                            aria-label={name}
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>
              )) : <p className="help">{tx('Seleccione el rol para ver los permisos correspondientes.')}</p>}
            </div>

            <div className="formsection">{tx('5. Dispositivo móvil')}</div>
            <div className="field full">
              <label>{tx('Dirección MAC del dispositivo (opcional, dato informativo)')}</label>
              <input className="control" value={mac} onChange={(event) => setMac(event.target.value)} placeholder={tx('Ej. AA:BB:CC:11:22:33')} />
              <div className="help">{tx('La vinculación de seguridad usa el identificador de instalación de la aplicación, no la MAC física del teléfono.')}</div>
            </div>
          </div>
          {error ? <p className="alert" role="alert" style={{ marginTop: 12 }}>{error}</p> : null}
        </div>
        <div className="modalfoot">
          <button className="btn" type="button" onClick={onClose} disabled={saving}>{tx('Cancelar')}</button>
          <button className="btn primary" type="button" onClick={() => void
  save()} disabled={saving || !canSave}>
            {saving ? tx('Guardando…') : tx('Guardar autorización')}
          </button>
        </div>
      </div>
    </div>
  )
}

function StatusPill({ kind, value }: { kind: 'access' | 'device'; value: string }) {
  if (kind === 'access') {
    if (value === 'LINKED')
  return <span className="pill green">{tx('● Vinculado')}</span>
    if (value === 'DISABLED' || value === 'BLOCKED')
  return <span className="pill red">{tx('● Bloqueado')}</span>
    return <span className="pill amber">{tx('● Pendiente de vinculación')}</span>
  }
  if (value === 'ENROLLED')
  return <span className="pill green">{tx('Vinculado')}</span>
  if (value === 'UNAVAILABLE')
  return <span className="pill gray">{tx('No disponible')}</span>
  return <span className="pill amber">{tx('Pendiente de vinculación')}</span>
}

function statusLabel(value: string) {
  if (value === 'LINKED')
  return tx('Vinculado')
  if (value === 'DISABLED' || value === 'BLOCKED')
  return tx('Bloqueado')
  return tx('Pendiente de vinculación')
}

function deviceInfo(detail: AccessDetail) {
  if (!detail.device)
  return tx('Aún no registrado')
  return [detail.device.platform, detail.device.model, detail.device.appVersion].filter(Boolean).join(' · ') || tx('Sin detalle técnico')
}

function passwordFieldError(password: string, required: boolean, show: boolean) {
  if (!show)
  return null
  if (!password)
  return required ? tx('Establezca la contraseña inicial de SIGO.') : null
  if (password !== password.trim())
  return tx('La contraseña no puede tener espacios al inicio o al final.')
  if (password.length < 12)
  return tx('La contraseña debe contener al menos 12 caracteres.')
  if (password.length > 128)
  return tx('La contraseña admite hasta 128 caracteres.')
  if (!/[A-Za-z]/.test(password))
  return tx('Debe incluir al menos una letra.')
  if (!/\d/.test(password))
  return tx('Debe incluir al menos un número.')
  return null
}

function confirmFieldError(password: string, confirm: string, required: boolean, show: boolean) {
  if (!show)
  return null
  if (!password && !confirm)
  return required ? tx('Confirme la contraseña.') : null
  if (!confirm)
  return tx('Confirme la contraseña.')
  if (confirm !== confirm.trim())
  return tx('La contraseña no puede tener espacios al inicio o al final.')
  if (password !== confirm)
  return tx('Las contraseñas no coinciden.')
  return null
}

function validateAccessPassword(password: string, confirm: string, required: boolean) {
  return passwordFieldError(password, required, true) ?? confirmFieldError(password, confirm, required, true)
}

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18" /><path d="M10.6 10.6A2 2 0 0 0 12 16a2 2 0 0 0 1.4-.6" /><path d="M9.9 5.1A10.8 10.8 0 0 1 12 5c5 0 9.3 3.1 11 7-.5 1.2-1.2 2.3-2.1 3.2" /><path d="M6.1 6.1C4.2 7.4 2.7 9.1 2 12c1.7 3.9 6 7 11 7 1.4 0 2.7-.3 3.9-.7" /></svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
  )
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '—'
}

function formatDateTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
  return value
  return date.toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })
}

function messageOf(caught: unknown, fallback = 'No se pudo completar la operación.') {
  return caught instanceof ApiError ? caught.message : fallback
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isPermission(value: unknown): value is PermissionItem {
  return isRecord(value) && typeof value.code === 'string' && typeof value.name === 'string' && typeof value.description === 'string'
}

function isAccessRow(value: unknown): value is AccessRow {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.fullName === 'string'
    && typeof value.companyName === 'string'
    && typeof value.status === 'string'
    && typeof value.deviceStatus === 'string'
}

function isDetail(value: unknown): value is AccessDetail {
  return isAccessRow(value)
    && isRecord(value)
    && Array.isArray(value.permissions)
    && value.permissions.every(isPermission)
}

function isDirectory(value: unknown): value is DirectoryBody {
  return isRecord(value)
    && Array.isArray(value.items)
    && value.items.every(isAccessRow)
    && typeof value.total === 'number'
    && isRecord(value.indicators)
    && Array.isArray(value.companies)
    && Array.isArray(value.permissionCatalog)
}

function isEmployeeMatch(value: unknown): value is EmployeeMatch {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.fullName === 'string'
    && typeof value.companyId === 'string'
    && typeof value.companyName === 'string'
}
