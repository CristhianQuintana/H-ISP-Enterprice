import { useEffect, useRef, useState, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { RegisterModal } from './user-register-modal.tsx'
import { UserDetailDrawer } from './user-detail-drawer.tsx'
import { UserEditModal } from './user-edit-modal.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './web-users-directory.css'

const PAGE_SIZE = 10
const COLUMN_KEY = 'hisp-web-user-columns'
const VIEW_KEY = 'hisp-web-user-view'
const COLUMNS = [
  ['company', 'Empresa'],
  ['role', 'Rol'],
  ['status', 'Estado'],
  ['activation', 'Activación'],
  ['created', 'Registro'],
  ['last', 'Último acceso'],
] as const

type ColumnKey = (typeof COLUMNS)[number][0]
type ViewMode = 'table' | 'cards'
type VisualStatus = 'active' | 'pending' | 'inactive'

interface Membership { companyId: string; legalName: string; isDefault?: boolean }
interface Assignment { assignmentId: string; code: string; name: string; companyId: string | null; companyName: string | null }
interface Account {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string | null
  isActive: boolean
  accountStatus: string
  activatedAt: string | null
  createdAt: string
  lastLoginAt: string | null
  companies: Membership[]
  roles: Assignment[]
}
interface DirectoryBody {
  items: Account[]
  total: number
  page: number
  pageSize: number
  indicators: { total: number; active: number; pending: number; disabled: number }
  companies: { id: string; legalName: string; isActive: boolean }[]
  roles: { code: string; name: string }[]
}
interface BulkResult { results: { id: string; status: 'updated' | 'rejected'; message?: string }[] }

export function UsersPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = Boolean(session?.permissions.includes('users.manage'))
  const userId = session?.user.id ?? null
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [view, setView] = useState<ViewMode>(() => (localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'table'))
  const [columns, setColumns] = useState<ColumnKey[]>(readColumns)
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [directory, setDirectory] = useState<DirectoryBody | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [detail, setDetail] = useState<Account | null>(null)
  const [detailVersion, setDetailVersion] = useState(0)
  const [registerOpen, setRegisterOpen] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const editingRef = useRef(false)
  useEffect(() => { editingRef.current = editing !== null }, [editing])
  const [confirming, setConfirming] = useState<{ ids: string[]; activate: boolean } | null>(null)
  const [roleOpen, setRoleOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const columnRef = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(query.trim())
      setPage(0)
      setSelected(new Set())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
    if (search) params.set('search', search)
    if (companyId) params.set('companyId', companyId)
    if (role) params.set('role', role)
    if (status) params.set('status', status)
    setLoading(true)
    void apiClient.getJson(`/api/v1/users?${params.toString()}`).then((body) => {
      if (!active) return
      if (!isDirectory(body)) {
        setError('No se pudo leer el directorio de usuarios.')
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
  }, [page, search, companyId, role, status, toast])

  useEffect(() => {
    localStorage.setItem(COLUMN_KEY, JSON.stringify(columns))
  }, [columns])

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (!columnRef.current?.contains(event.target as Node)) setColumnsOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (editingRef.current) return
        setColumnsOpen(false)
        setDetail(null)
        setRegisterOpen(false)
        setEditing(null)
        setConfirming(null)
        setRoleOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const items = directory?.items ?? []
  const total = directory?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const from = total === 0 ? 0 : safePage * PAGE_SIZE + 1
  const to = Math.min(total, safePage * PAGE_SIZE + items.length)
  const pageIds = items.map((item) => item.id)
  const selectedOnPage = pageIds.filter((id) => selected.has(id)).length
  const companies = directory?.companies ?? []
  const roles = directory?.roles ?? []
  const indicators = directory?.indicators ?? { total: 0, active: 0, pending: 0, disabled: 0 }

  function remember(node: HTMLElement) {
    opener.current = node
  }

  function restoreFocus() {
    opener.current?.focus()
  }

  function changeFilter(apply: () => void) {
    apply()
    setPage(0)
    setSelected(new Set())
  }

  function toggleColumn(key: ColumnKey) {
    setColumns((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key])
  }

  function toggleOne(id: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function togglePage() {
    setSelected((current) => {
      const next = new Set(current)
      const all = pageIds.length > 0 && pageIds.every((id) => next.has(id))
      for (const id of pageIds) {
        if (all) next.delete(id)
        else next.add(id)
      }
      return next
    })
  }

  function changeView(next: ViewMode) {
    setView(next)
    localStorage.setItem(VIEW_KEY, next)
  }

  function openDetail(account: Account, source: HTMLElement) {
    remember(source)
    setDetail(account)
    setDetailVersion((value) => value + 1)
  }

  async function runBulk(action: 'activate' | 'deactivate' | 'assign_role', ids: string[], extra?: { companyId: string; roleCode: string }) {
    setBusy(true)
    setError(null)
    try {
      const body = await apiClient.postJson('/api/v1/users/bulk', { userIds: ids, action, ...extra })
      if (!isBulk(body)) throw new Error('resultado')
      const updated = body.results.filter((item) => item.status === 'updated').length
      const rejected = body.results.filter((item) => item.status === 'rejected')
      const reason = rejected[0]?.message
      setToast(rejected.length === 0
        ? `Se actualizaron ${updated} cuentas.`
        : `Se actualizaron ${updated} cuentas. ${rejected.length} no se pudieron modificar${reason ? `: ${reason}` : '.'}`)
      setSelected(new Set())
      setConfirming(null)
      setRoleOpen(false)
      setDetail(null)
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setBusy(false)
      restoreFocus()
    }
  }

  const visible = (key: ColumnKey) => view === 'cards' || columns.includes(key)

  return (
    <Workspace title="Plataforma web">
      <div className="hisp-web-users">
        <div className="page-head">
          <div>
            <div className="eyebrow">Administración del sistema / Usuarios y permisos</div>
            <h1>Plataforma web</h1>
            <p className="lead">Administra las cuentas de acceso, las empresas asociadas, los roles y los permisos de los usuarios de H-ISP.</p>
          </div>
          {canManage ? <button type="button" className="btn primary" onClick={(event) => { remember(event.currentTarget); setRegisterOpen(true) }}>＋ Registrar usuario</button> : null}
        </div>
        <section className="metrics" aria-label="Indicadores de cuentas">
          <Metric tone="" label="Usuarios registrados" value={indicators.total} foot="Cuentas creadas en la plataforma" icon={<UsersIcon />} />
          <Metric tone="green" label="Usuarios activos" value={indicators.active} foot="Con acceso habilitado" icon={<CheckIcon />} />
          <Metric tone="amber" label="Pendientes de activación" value={indicators.pending} foot="A la espera de activar su cuenta" icon={<ClockIcon />} />
          <Metric tone="slate" label="Acceso deshabilitado" value={indicators.disabled} foot="Cuentas sin acceso operativo" icon={<BlockIcon />} />
        </section>
        <section className="directory">
          <div className="directory-head">
            <div className="directory-title">
              <div>
                <h2>Directorio de usuarios</h2>
                <p>Consulta y administra las cuentas de acceso a la plataforma web.</p>
              </div>
              <span className="count">{total} usuarios</span>
            </div>
            <div className="toolbar">
              <div className="search">
                <SearchIcon />
                <input value={query} placeholder="Buscar por nombre, correo o empresa..." aria-label="Buscar por nombre, correo o empresa" onChange={(event) => setQuery(event.target.value)} />
              </div>
              <select className="control" aria-label="Empresa" value={companyId} onChange={(event) => changeFilter(() => setCompanyId(event.target.value))}>
                <option value="">Todas las empresas</option>
                {companies.map((company) => <option key={company.id} value={company.id}>{company.legalName}</option>)}
              </select>
              <select className="control" aria-label="Rol" value={role} onChange={(event) => changeFilter(() => setRole(event.target.value))}>
                <option value="">Todos los roles</option>
                {roles.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
              </select>
              <select className="control" aria-label="Estado" value={status} onChange={(event) => changeFilter(() => setStatus(event.target.value))}>
                <option value="">Todos los estados</option>
                <option value="active">Activo</option>
                <option value="pending">Pendiente</option>
                <option value="inactive">Inactivo</option>
              </select>
              <div className="column-wrap" ref={columnRef}>
                <button type="button" className="btn" aria-expanded={columnsOpen} aria-haspopup="true" disabled={view === 'cards'} onClick={() => setColumnsOpen((open) => !open)}>Columnas</button>
                {columnsOpen && view === 'table' ? (
                  <div className="column-menu" role="group" aria-label="Columnas visibles">
                    <strong>Columnas visibles</strong>
                    {COLUMNS.map(([key, label]) => (
                      <label key={key}><input type="checkbox" checked={columns.includes(key)} onChange={() => toggleColumn(key)} /> {label}</label>
                    ))}
                  </div>
                ) : null}
              </div>
              <div className="view-toggle" role="group" aria-label="Vista del directorio">
                <button type="button" className={view === 'table' ? 'active' : ''} aria-label="Vista de tabla" aria-pressed={view === 'table'} onClick={() => changeView('table')}><TableIcon /></button>
                <button type="button" className={view === 'cards' ? 'active' : ''} aria-label="Vista de bloques" aria-pressed={view === 'cards'} onClick={() => changeView('cards')}><GridIcon /></button>
              </div>
            </div>
          </div>
          {selected.size > 0 && canManage ? (
            <div className="bulkbar">
              <div className="bulk-left">
                <span>{selected.size} seleccionados</span>
                <button type="button" className="linkish" onClick={() => setSelected(new Set())}>Quitar selección</button>
              </div>
              <div className="bulk-actions">
                <button type="button" className="btn soft" disabled={busy} onClick={(event) => { remember(event.currentTarget); setConfirming({ ids: [...selected], activate: true }) }}>Activar</button>
                <button type="button" className="btn" disabled={busy} onClick={(event) => { remember(event.currentTarget); setConfirming({ ids: [...selected], activate: false }) }}>Desactivar</button>
                <button type="button" className="btn" disabled={busy} onClick={(event) => { remember(event.currentTarget); setRoleOpen(true) }}>Cambiar rol</button>
              </div>
            </div>
          ) : null}
          {error ? <div className="banner error" role="alert">{error}</div> : null}
          {loading && !directory ? <div className="banner"><div className="skeleton" /></div> : null}
          {!loading && items.length === 0 ? <div className="empty">No se encontraron usuarios con esos filtros.</div> : null}
          {view === 'table' && items.length > 0 ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th className="select-col"><input type="checkbox" aria-label="Seleccionar la página actual" checked={pageIds.length > 0 && selectedOnPage === pageIds.length} ref={(node) => { if (node) node.indeterminate = selectedOnPage > 0 && selectedOnPage < pageIds.length }} onChange={togglePage} /></th>
                    <th>Usuario</th>
                    {visible('company') ? <th>Empresa</th> : null}
                    {visible('role') ? <th>Rol</th> : null}
                    {visible('status') ? <th>Estado</th> : null}
                    {visible('activation') ? <th>Activación</th> : null}
                    {visible('created') ? <th>Registro</th> : null}
                    {visible('last') ? <th>Último acceso</th> : null}
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((account) => (
                    <tr key={account.id}>
                      <td className="select-col"><input type="checkbox" aria-label={`Seleccionar ${account.firstName} ${account.lastName}`} checked={selected.has(account.id)} onChange={() => toggleOne(account.id)} /></td>
                      <td><UserIdentity account={account} /></td>
                      {visible('company') ? <td>{companyLabel(account)}</td> : null}
                      {visible('role') ? <td>{roleLabel(account)}</td> : null}
                      {visible('status') ? <td><StatusPill account={account} /></td> : null}
                      {visible('activation') ? <td className="subtle">{activationLabel(account)}</td> : null}
                      {visible('created') ? <td className="subtle">{formatDate(account.createdAt)}</td> : null}
                      {visible('last') ? <td className="subtle">{account.lastLoginAt ? formatDate(account.lastLoginAt) : 'Sin acceso'}</td> : null}
                      <td>
                        <div className="actions">
                          <button type="button" className="btn icon" aria-label="Ver detalles" title="Ver detalles" onClick={(event) => void openDetail(account, event.currentTarget)}><SearchIcon /></button>
                          {canManage ? <button type="button" className="btn icon" aria-label="Editar usuario" title="Editar usuario" onClick={(event) => { remember(event.currentTarget); setEditing(account) }}><PencilIcon /></button> : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {view === 'cards' && items.length > 0 ? (
            <div className="cards">
              {items.map((account) => (
                <article key={account.id} className="user-card">
                  <div className="user-card-top">
                    <input type="checkbox" aria-label={`Seleccionar ${account.firstName} ${account.lastName}`} checked={selected.has(account.id)} onChange={() => toggleOne(account.id)} />
                    <Avatar account={account} large />
                    <div>
                      <div className="user-name">{account.firstName} {account.lastName}</div>
                      <div className="user-email">{account.email}</div>
                    </div>
                  </div>
                  <div className="user-card-body">
                    <Info label="Empresa" value={companyLabel(account)} />
                    <Info label="Rol" value={roleLabel(account)} />
                    <Info label="Estado" value={<StatusPill account={account} />} />
                    <Info label="Último acceso" value={account.lastLoginAt ? formatDate(account.lastLoginAt) : 'Sin acceso'} />
                  </div>
                  <div className="user-card-actions">
                    <button type="button" className="btn soft" onClick={(event) => void openDetail(account, event.currentTarget)}>Ver detalles</button>
                    {canManage ? <button type="button" className="btn" onClick={(event) => { remember(event.currentTarget); setEditing(account) }}>Editar</button> : null}
                  </div>
                </article>
              ))}
            </div>
          ) : null}
          <div className="table-footer">
            <span>Mostrando {from}–{to} de {total} usuarios</span>
            <div className="pagination">
              <button type="button" aria-label="Página anterior" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>‹</button>
              {Array.from({ length: pageCount }, (_, index) => (
                <button type="button" key={index} className={index === safePage ? 'current' : ''} aria-current={index === safePage ? 'page' : undefined} onClick={() => setPage(index)}>{index + 1}</button>
              ))}
              <button type="button" aria-label="Página siguiente" disabled={safePage + 1 >= pageCount} onClick={() => setPage(safePage + 1)}>›</button>
            </div>
          </div>
        </section>
        {detail ? (
          <UserDetailDrawer
            key={`${detail.id}-${detailVersion}`}
            userId={detail.id}
            canManage={canManage}
            currentUserId={userId}
            busy={busy}
            suspended={editing !== null || confirming !== null}
            onClose={() => { setDetail(null); restoreFocus() }}
            onEdit={() => setEditing(detail)}
            onToggle={(activate) => setConfirming({ ids: [detail.id], activate })}
            onResend={() => void resend(detail.id, setToast, setError)}
          />
        ) : null}
        {registerOpen ? (
          <RegisterModal
            companies={companies}
            busy={busy}
            onClose={() => { setRegisterOpen(false); restoreFocus() }}
            onSaved={(message) => { setToast(message); setRegisterOpen(false); restoreFocus() }}
          />
        ) : null}
        {editing ? (
          <UserEditModal
            key={editing.id}
            userId={editing.id}
            onClose={() => {
              setEditing(null)
              if (!detail) restoreFocus()
            }}
            onSaved={(message) => {
              const account = editing
              setToast(message)
              setEditing(null)
              setDetail(account)
              setDetailVersion((value) => value + 1)
            }}
          />
        ) : null}
        {confirming ? (
          <ConfirmModal
            activate={confirming.activate}
            count={confirming.ids.length}
            busy={busy}
            onCancel={() => { setConfirming(null); restoreFocus() }}
            onConfirm={() => void runBulk(confirming.activate ? 'activate' : 'deactivate', confirming.ids)}
          />
        ) : null}
        {roleOpen ? (
          <RoleModal
            count={selected.size}
            companies={companies}
            roles={roles}
            busy={busy}
            onCancel={() => { setRoleOpen(false); restoreFocus() }}
            onConfirm={(extra) => void runBulk('assign_role', [...selected], extra)}
          />
        ) : null}
        {toast ? <div className="toast" role="status">{toast}</div> : null}
      </div>
    </Workspace>
  )
}

function ConfirmModal({ activate, count, busy, onCancel, onConfirm }: { activate: boolean; count: number; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="modal-backdrop">
      <div className="modal narrow" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <div className="modal-head"><div><h3 id="confirm-title">{activate ? 'Activar cuentas' : 'Desactivar cuentas'}</h3><p>{count} {count === 1 ? 'cuenta seleccionada' : 'cuentas seleccionadas'}.</p></div></div>
        <div className="modal-body">
          <p className="hint">{activate
            ? 'Solo se activan las cuentas que ya completaron la invitación. Una cuenta pendiente debe aceptar el correo.'
            : 'La desactivación revoca las sesiones abiertas y bloquea el ingreso. No se puede desactivar la propia cuenta ni el último administrador activo.'}</p>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
          <button type="button" className={activate ? 'btn primary' : 'btn danger'} disabled={busy} onClick={onConfirm}>{activate ? 'Activar' : 'Desactivar'}</button>
        </div>
      </div>
    </div>
  )
}

function RoleModal({ count, companies, roles, busy, onCancel, onConfirm }: {
  count: number
  companies: { id: string; legalName: string; isActive: boolean }[]
  roles: { code: string; name: string }[]
  busy: boolean
  onCancel: () => void
  onConfirm: (value: { companyId: string; roleCode: string }) => void
}) {
  const activeCompanies = companies.filter((item) => item.isActive)
  const [companyId, setCompanyId] = useState(activeCompanies[0]?.id ?? '')
  const [roleCode, setRoleCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="modal-backdrop">
      <form className="modal narrow" role="dialog" aria-modal="true" aria-labelledby="role-title" onSubmit={(event) => {
        event.preventDefault()
        if (!companyId || !roleCode) { setError('Selecciona la empresa y el rol.'); return }
        onConfirm({ companyId, roleCode })
      }}>
        <div className="modal-head"><div><h3 id="role-title">Cambiar rol</h3><p>{count} {count === 1 ? 'cuenta recibirá' : 'cuentas recibirán'} el rol en la empresa indicada.</p></div></div>
        <div className="modal-body">
          <SelectField label="Empresa" required value={companyId} onChange={setCompanyId} options={activeCompanies.map((item) => ({ value: item.id, label: item.legalName }))} placeholder="Seleccionar empresa" />
          <SelectField label="Rol destino" required value={roleCode} onChange={setRoleCode} options={roles.map((item) => ({ value: item.code, label: item.name }))} placeholder="Seleccionar rol" />
          <p className="hint">El cambio reemplaza el rol de ese ámbito. No puede modificar su propio rol ni retirar al último administrador general activo.</p>
          {error ? <p className="field-error" role="alert">{error}</p> : null}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
          <button type="submit" className="btn primary" disabled={busy}>Confirmar</button>
        </div>
      </form>
    </div>
  )
}

function Metric({ tone, label, value, foot, icon }: { tone: string; label: string; value: number; foot: string; icon: ReactNode }) {
  return (
    <article className={`metric ${tone}`.trim()}>
      <div className="metric-top"><span className="metric-label">{label}</span><span className="metric-icon">{icon}</span></div>
      <div className="metric-value">{value}</div>
      <div className="metric-foot">{foot}</div>
    </article>
  )
}

function UserIdentity({ account }: { account: Account }) {
  return (
    <div className="user-cell">
      <Avatar account={account} />
      <div>
        <div className="user-name">{account.firstName} {account.lastName}</div>
        <div className="user-email">{account.email}</div>
      </div>
    </div>
  )
}

function Avatar({ account, large = false }: { account: Account; large?: boolean }) {
  const initials = `${account.firstName.charAt(0)}${account.lastName.charAt(0)}`.toUpperCase()
  return <span className="avatar" style={large ? { width: 48, height: 48, borderRadius: 15 } : undefined}>{initials || '—'}</span>
}

function StatusPill({ account }: { account: Account }) {
  const tone = visualStatus(account)
  const label = tone === 'pending' ? 'Pendiente' : tone === 'inactive' ? 'Inactivo' : 'Activo'
  return <span className={`pill ${tone}`}>{label}</span>
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return <div><div className="info-label">{label}</div><div className="info-value">{value}</div></div>
}

function SelectField({ label, value, onChange, options, placeholder, required = false, invalid = false }: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
  placeholder: string
  required?: boolean
  invalid?: boolean
}) {
  return (
    <label className={`field${invalid ? ' invalid' : ''}`}>{label}{required ? ' *' : ''}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  )
}

function SearchIcon() {
  return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M16 16l4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
}
function TableIcon() {
  return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
}
function GridIcon() {
  return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="4" y="4" width="6" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.6" /><rect x="14" y="4" width="6" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.6" /><rect x="4" y="14" width="6" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.6" /><rect x="14" y="14" width="6" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
}
function UsersIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="9" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M4 18c.6-2.4 2.4-3.5 5-3.5s4.4 1.1 5 3.5M16 8.2a2.4 2.4 0 0 1 0 4.2M17 14.6c1.8.4 3 1.5 3.4 3.4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
}
function CheckIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M8 12.2l2.4 2.4L16 9.4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
}
function ClockIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M12 8v4.5l3 2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
}
function BlockIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M7 17L17 7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
}
function PencilIcon() {
  return <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M4 16.5V20h3.5L18 9.5 14.5 6 4 16.5z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M13 7.5l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
}

function visualStatus(account: Account): VisualStatus {
  if (account.accountStatus === 'PENDING_ACTIVATION') return 'pending'
  if (account.accountStatus === 'INACTIVE' || !account.isActive) return 'inactive'
  return 'active'
}

function activationLabel(account: Account): string {
  if (account.accountStatus === 'PENDING_ACTIVATION') return 'Correo pendiente'
  if (account.activatedAt || account.accountStatus === 'ACTIVE') return 'Correo activado'
  return 'Sin activación de correo'
}

function companyLabel(account: Account): string {
  const primary = account.companies.find((item) => item.isDefault) ?? account.companies[0]
  if (!primary) return 'Sin empresa'
  const extra = account.companies.length - 1
  return extra > 0 ? `${primary.legalName} +${extra}` : primary.legalName
}

function roleLabel(account: Account): string {
  const general = account.roles.find((item) => item.companyId === null)
  const primary = general ?? account.roles[0]
  if (!primary) return 'Sin rol'
  const extra = account.roles.length - 1
  return extra > 0 ? `${primary.name} +${extra}` : primary.name
}

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Sin registro' : new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'America/Lima' }).format(date)
}

function readColumns(): ColumnKey[] {
  try {
    const stored = JSON.parse(localStorage.getItem(COLUMN_KEY) ?? '') as unknown
    if (!Array.isArray(stored)) return COLUMNS.map(([key]) => key)
    const valid = stored.filter((item): item is ColumnKey => typeof item === 'string' && COLUMNS.some(([key]) => key === item))
    return valid.length > 0 ? valid : COLUMNS.map(([key]) => key)
  } catch {
    return COLUMNS.map(([key]) => key)
  }
}

async function resend(userId: string, setToast: (value: string) => void, setError: (value: string) => void) {
  try {
    await apiClient.postJson(`/api/v1/users/${userId}/invitation`, {})
    setToast('Se reenvió la invitación de activación.')
  } catch (caught) {
    setError(messageOf(caught))
  }
}

function messageOf(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : 'No se pudo completar la operación.'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isAccount(value: unknown): value is Account {
  return isRecord(value) && typeof value.id === 'string' && typeof value.email === 'string' && typeof value.firstName === 'string' && typeof value.accountStatus === 'string' && Array.isArray(value.companies) && Array.isArray(value.roles)
}

function isDirectory(value: unknown): value is DirectoryBody {
  return isRecord(value) && Array.isArray(value.items) && value.items.every(isAccount) && typeof value.total === 'number' && isRecord(value.indicators) && Array.isArray(value.companies) && Array.isArray(value.roles)
}

function isBulk(value: unknown): value is BulkResult {
  return isRecord(value) && Array.isArray(value.results)
}
