import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'

export { PersonnelPage, UsersPage } from './directory.tsx'

type ViewMode = 'table' | 'cards'

interface CompanyRow {
  id: string
  code: string
  legalName: string
  tradeName: string | null
  taxId: string | null
  isActive: boolean
  createdAt: string
}

interface UserRow {
  id: string
  firstName: string
  lastName: string
  email: string
  isActive: boolean
  accountStatus: string
  createdAt: string
  companies: { companyId: string; legalName: string }[]
  roles: { assignmentId: string; code: string; name: string; companyId: string | null }[]
}

interface AuditItem {
  id: string
  action: string
  category: string
  companyName: string | null
  createdAt: string
  ipAddress: string | null
  actorName: string | null
  actorEmail: string | null
  result: string | null
}

interface AuditCategory {
  code: string
  name: string
  description: string
  count: number
}

interface DashboardSummary {
  companies: { total: number; active: number }
  users: { total: number; active: number; pendingActivation: number; inactive: number }
  auditEventsToday: number
  usersByCompany: { companyId: string; legalName: string; total: number; active: number }[]
  recentAccess: { id: string; action: string; createdAt: string; user: { email: string; firstName: string; lastName: string } | null }[]
  recentAudit: { id: string; action: string; createdAt: string; user: { email: string; firstName: string; lastName: string } | null }[]
}

export function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    void apiClient.getJson('/api/v1/dashboard/summary').then((body) => {
      if (active && isDashboard(body)) setSummary(body)
    }).catch((caught: unknown) => {
      if (active) setError(messageOf(caught))
    })
    return () => { active = false }
  }, [])
  const maxCompany = Math.max(1, ...(summary?.usersByCompany.map((item) => item.total) ?? [1]))
  return (
    <Workspace title="Dashboard">
      <div className="flex flex-col gap-4">
        <section>
          <h2 className="text-xl font-bold text-navy">Panel administrativo</h2>
          <p className="mt-1 text-sm text-muted">Cifras leídas de la base de datos de identidad y auditoría.</p>
        </section>
        {error ? <p role="alert" className="text-sm text-red-800">{error}</p> : null}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Empresas registradas" value={text(summary?.companies.total)} hint={`${text(summary?.companies.active)} activas`} />
          <Metric label="Usuarios registrados" value={text(summary?.users.total)} hint={`${text(summary?.users.active)} activos`} />
          <Metric label="Pendientes de activación" value={text(summary?.users.pendingActivation)} hint={`${text(summary?.users.inactive)} inactivos`} />
          <Metric label="Auditoría de hoy" value={text(summary?.auditEventsToday)} hint="Eventos desde las 00:00 UTC" />
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <section className="rounded-2xl border border-line bg-white p-5">
            <h3 className="font-semibold text-navy">Usuarios por empresa</h3>
            <ul className="mt-4 flex flex-col gap-3">
              {(summary?.usersByCompany ?? []).map((item) => (
                <li key={item.companyId}>
                  <div className="flex justify-between text-sm"><span>{item.legalName}</span><span>{item.active}/{item.total}</span></div>
                  <svg viewBox="0 0 100 8" className="mt-1 h-2 w-full" aria-hidden="true">
                    <rect width="100" height="8" className="fill-canvas" />
                    <rect width={Math.max(2, (item.total / maxCompany) * 100)} height="8" className="fill-tech" />
                  </svg>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-2xl border border-line bg-white p-5">
            <h3 className="font-semibold text-navy">Estado de las cuentas</h3>
            <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div><dt className="text-xs text-muted">Activas</dt><dd className="text-2xl font-bold text-navy">{text(summary?.users.active)}</dd></div>
              <div><dt className="text-xs text-muted">Pendientes</dt><dd className="text-2xl font-bold text-navy">{text(summary?.users.pendingActivation)}</dd></div>
              <div><dt className="text-xs text-muted">Inactivas</dt><dd className="text-2xl font-bold text-navy">{text(summary?.users.inactive)}</dd></div>
            </dl>
          </section>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <EventList title="Actividad reciente de autenticación" rows={summary?.recentAccess ?? []} />
          <EventList title="Eventos de auditoría recientes" rows={summary?.recentAudit ?? []} />
        </div>
      </div>
    </Workspace>
  )
}

export function CompaniesPage() {
  const { load, refresh } = useSession()
  const canManage = load.phase === 'ready' && load.session.permissions.includes('companies.manage')
  const [companies, setCompanies] = useState<CompanyRow[]>([])
  const [mode, setMode] = useState<ViewMode>('table')
  const [screen, setScreen] = useState<'list' | 'form'>('list')
  const [editing, setEditing] = useState<CompanyRow | null>(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [form, setForm] = useState({ code: '', legalName: '', tradeName: '', taxId: '', isActive: true })

  async function loadCompanies() {
    const body = await apiClient.getJson('/api/v1/companies')
    if (Array.isArray(body)) setCompanies(body.filter(isCompany))
  }
  useEffect(() => { void loadCompanies().catch((caught: unknown) => setError(messageOf(caught))) }, [])

  const visible = companies.filter((company) => `${company.legalName} ${company.tradeName ?? ''} ${company.taxId ?? ''} ${company.code}`.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')))

  function openCreate() {
    setEditing(null)
    setForm({ code: '', legalName: '', tradeName: '', taxId: '', isActive: true })
    setError(null)
    setScreen('form')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      if (editing) {
        await apiClient.patchJson(`/api/v1/companies/${editing.id}`, {
          legalName: form.legalName.trim(),
          tradeName: form.tradeName.trim(),
          taxId: form.taxId.trim(),
          isActive: form.isActive,
        })
        setNotice('La empresa se actualizó.')
      } else {
        await apiClient.postJson('/api/v1/companies', {
          code: form.code.trim(),
          legalName: form.legalName.trim(),
          tradeName: form.tradeName.trim() || undefined,
          taxId: form.taxId.trim() || undefined,
        })
        setNotice('La empresa se registró.')
      }
      setScreen('list')
      await loadCompanies()
      await refresh()
    } catch (caught) {
      setError(messageOf(caught))
    }
  }

  async function remove(company: CompanyRow) {
    setError(null)
    try {
      await apiClient.deleteJson(`/api/v1/companies/${company.id}`)
      setNotice('La empresa se eliminó.')
      await loadCompanies()
    } catch (caught) {
      setError(messageOf(caught))
    }
  }

  return (
    <Workspace title="Empresas">
      {screen === 'form' ? (
        <form className="max-w-xl rounded-2xl border border-line bg-white p-6" onSubmit={(event) => void submit(event)}>
          <h2 className="text-xl font-bold text-navy">{editing ? 'Editar empresa' : 'Agregar empresa'}</h2>
          {!editing ? <Field label="Código" value={form.code} onChange={(value) => setForm({ ...form, code: value })} required /> : <p className="mt-3 text-sm text-muted">Código {editing.code}</p>}
          <Field label="Razón social" value={form.legalName} onChange={(value) => setForm({ ...form, legalName: value })} required />
          <Field label="Nombre comercial" value={form.tradeName} onChange={(value) => setForm({ ...form, tradeName: value })} />
          <Field label="RUC" value={form.taxId} onChange={(value) => setForm({ ...form, taxId: value })} />
          {editing ? (
            <label className="mt-3 flex items-center gap-2 text-sm text-navy">
              <input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />
              Empresa activa
            </label>
          ) : null}
          {error ? <p role="alert" className="mt-3 text-sm text-red-800">{error}</p> : null}
          <div className="mt-5 flex gap-3">
            <button type="submit" className="h-10 rounded-lg bg-tech px-4 text-sm font-semibold text-white">Guardar</button>
            <button type="button" className="h-10 rounded-lg border border-[#DCE2E8] px-4 text-sm font-semibold text-navy" onClick={() => setScreen('list')}>Cancelar</button>
          </div>
        </form>
      ) : (
        <section className="rounded-2xl border border-line bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-navy">Empresas</h2>
            {canManage ? <button type="button" className="h-10 rounded-lg bg-tech px-4 text-sm font-semibold text-white" onClick={openCreate}>Agregar empresa</button> : null}
          </div>
          {notice ? <p className="mt-3 text-sm text-tech">{notice}</p> : null}
          {error ? <p role="alert" className="mt-3 text-sm text-red-800">{error}</p> : null}
          <Toolbar query={query} setQuery={setQuery} mode={mode} setMode={setMode} placeholder="Buscar empresa" />
          {mode === 'table' ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-xs tracking-wide text-muted uppercase"><tr><th className="py-2">Razón social</th><th>Nombre comercial</th><th>RUC</th><th>Código</th><th>Estado</th><th>Registro</th><th></th></tr></thead>
                <tbody>
                  {visible.map((company) => (
                    <tr key={company.id} className="border-t border-line">
                      <td className="py-3 font-semibold text-navy">{company.legalName}</td>
                      <td>{company.tradeName ?? '—'}</td>
                      <td>{company.taxId ?? '—'}</td>
                      <td>{company.code}</td>
                      <td>{company.isActive ? 'Activa' : 'Inactiva'}</td>
                      <td>{formatDate(company.createdAt)}</td>
                      <td>{canManage ? <RowActions onEdit={() => { setEditing(company); setForm({ code: company.code, legalName: company.legalName, tradeName: company.tradeName ?? '', taxId: company.taxId ?? '', isActive: company.isActive }); setScreen('form') }} onDeactivate={() => void apiClient.patchJson(`/api/v1/companies/${company.id}`, { isActive: !company.isActive }).then(loadCompanies)} deactivateLabel={company.isActive ? 'Desactivar' : 'Activar'} onDelete={() => void remove(company)} /> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {visible.map((company) => (
                <article key={company.id} className="rounded-xl border border-[#DCE2E8] p-4">
                  <p className="font-semibold text-navy">{company.legalName}</p>
                  <p className="text-sm text-muted">{company.tradeName ?? company.code} · {company.taxId ?? 'Sin RUC'}</p>
                  <p className="mt-2 text-sm">{company.isActive ? 'Activa' : 'Inactiva'} · {formatDate(company.createdAt)}</p>
                </article>
              ))}
            </div>
          )}
          {visible.length === 0 ? <p className="mt-4 text-sm text-muted">No hay empresas que coincidan.</p> : null}
        </section>
      )}
    </Workspace>
  )
}


export function MobileAccessPage() {
  const [people, setPeople] = useState<UserRow[]>([])
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    void apiClient.getJson('/api/v1/staff').then((body) => {
      if (Array.isArray(body)) setPeople(body.filter(isUser))
    }).catch((caught: unknown) => setError(messageOf(caught)))
  }, [])
  return (
    <Workspace title="App móvil">
      <section className="rounded-2xl border border-line bg-white p-6">
        <h2 className="text-xl font-bold text-navy">Acceso a H-ISP App</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
          La identidad es la misma cuenta. El permiso mobile.access no se concede con los roles web. Tener acceso a la plataforma web no habilita la aplicación móvil. Esta pantalla no crea otra cuenta ni incluye la aplicación Flutter.
        </p>
        {error ? <p role="alert" className="mt-3 text-sm text-red-800">{error}</p> : null}
        <ul className="mt-4 flex flex-col gap-2">
          {people.map((person) => (
            <li key={person.id} className="rounded-xl border border-[#DCE2E8] px-4 py-3 text-sm">
              <span className="font-semibold text-navy">{person.firstName} {person.lastName}</span>
              <span className="text-muted"> · {person.email} · Acceso móvil no habilitado</span>
            </li>
          ))}
        </ul>
      </section>
    </Workspace>
  )
}

export function AuditPage() {
  const [categories, setCategories] = useState<AuditCategory[]>([])
  const [items, setItems] = useState<AuditItem[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [result, setResult] = useState('')
  const [page, setPage] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const path = selected ? `/api/v1/audit?category=${encodeURIComponent(selected)}` : '/api/v1/audit'
    void apiClient.getJson(path).then((body) => {
      if (isAudit(body)) {
        setCategories(body.categories)
        setItems(body.items)
      }
    }).catch((caught: unknown) => setError(messageOf(caught)))
  }, [selected])

  const filtered = useMemo(() => items.filter((item) => {
    const stamp = new Date(item.createdAt).getTime()
    if (from && stamp < new Date(from).getTime()) return false
    if (to && stamp > new Date(`${to}T23:59:59`).getTime()) return false
    if (result && (item.result ?? '').toLocaleLowerCase('es') !== result.toLocaleLowerCase('es')) return false
    const haystack = `${item.action} ${item.actorName ?? ''} ${item.actorEmail ?? ''} ${item.companyName ?? ''} ${item.ipAddress ?? ''}`
    return haystack.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es'))
  }), [items, from, to, result, query])
  const pageSize = 20
  const pageItems = filtered.slice(page * pageSize, page * pageSize + pageSize)

  return (
    <Workspace title="Auditoría">
      {error ? <p role="alert" className="mb-3 text-sm text-red-800">{error}</p> : null}
      {selected === null ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {categories.map((category) => (
            <button key={category.code} type="button" className="rounded-2xl border border-[#DCE2E8] bg-white p-5 text-left hover:border-tech" onClick={() => { setPage(0); setSelected(category.code) }}>
              <p className="text-sm text-muted">{category.count} eventos</p>
              <p className="mt-1 text-lg font-bold text-navy">{category.name}</p>
              <p className="mt-2 text-sm leading-6 text-muted">{category.description}</p>
            </button>
          ))}
        </div>
      ) : (
        <section className="rounded-2xl border border-line bg-white p-6">
          <button type="button" className="text-sm font-semibold text-tech" onClick={() => setSelected(null)}>Volver a categorías</button>
          <h2 className="mt-2 text-xl font-bold text-navy">{categories.find((item) => item.code === selected)?.name}</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-4">
            <input className="h-10 rounded-lg border border-[#DCE2E8] px-3 text-sm" type="date" value={from} onChange={(event) => { setPage(0); setFrom(event.target.value) }} />
            <input className="h-10 rounded-lg border border-[#DCE2E8] px-3 text-sm" type="date" value={to} onChange={(event) => { setPage(0); setTo(event.target.value) }} />
            <input className="h-10 rounded-lg border border-[#DCE2E8] px-3 text-sm" placeholder="Usuario, empresa o acción" value={query} onChange={(event) => { setPage(0); setQuery(event.target.value) }} />
            <input className="h-10 rounded-lg border border-[#DCE2E8] px-3 text-sm" placeholder="Resultado" value={result} onChange={(event) => { setPage(0); setResult(event.target.value) }} />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="text-xs tracking-wide text-muted uppercase"><tr><th className="py-2">Fecha</th><th>Categoría</th><th>Acción</th><th>Usuario</th><th>Empresa</th><th>Resultado</th><th>IP</th></tr></thead>
              <tbody>
                {pageItems.map((item) => (
                  <tr key={item.id} className="border-t border-line">
                    <td className="py-3">{formatDate(item.createdAt)}</td>
                    <td>{item.category}</td>
                    <td>{item.action}</td>
                    <td>{item.actorName ?? item.actorEmail ?? '—'}</td>
                    <td>{item.companyName ?? '—'}</td>
                    <td>{item.result ?? '—'}</td>
                    <td>{item.ipAddress ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-muted">{filtered.length} eventos en esta consulta</span>
            <div className="flex gap-2">
              <button type="button" className="rounded-lg border border-[#DCE2E8] px-3 py-1" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Anterior</button>
              <button type="button" className="rounded-lg border border-[#DCE2E8] px-3 py-1" disabled={(page + 1) * pageSize >= filtered.length} onClick={() => setPage((value) => value + 1)}>Siguiente</button>
            </div>
          </div>
        </section>
      )}
    </Workspace>
  )
}

export function SettingsPage() {
  const { load, refresh } = useSession()
  const canManage = load.phase === 'ready' && load.session.permissions.includes('settings.manage')
  const [minutes, setMinutes] = useState('3')
  const [custom, setCustom] = useState('')
  const [absolute, setAbsolute] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    void apiClient.getJson('/api/v1/settings/session').then((body) => {
      if (!isRecord(body) || typeof body.milliseconds !== 'number') return
      const current = body.milliseconds / 60000
      const presets = [3, 5, 10, 60, 1440]
      setMinutes(presets.includes(current) ? String(current) : 'custom')
      setCustom(String(current))
      if (typeof body.absoluteTimeoutMs === 'number') setAbsolute(body.absoluteTimeoutMs)
    }).catch((caught: unknown) => setError(messageOf(caught)))
  }, [])

  async function save(event: FormEvent) {
    event.preventDefault()
    const value = minutes === 'custom' ? Number(custom) : Number(minutes)
    try {
      await apiClient.patchJson('/api/v1/settings/session', { minutes: value })
      setNotice('El tiempo de inactividad quedó actualizado.')
      await refresh()
    } catch (caught) {
      setError(messageOf(caught))
    }
  }

  return (
    <Workspace title="Configuración">
      <form className="max-w-xl rounded-2xl border border-line bg-white p-6" onSubmit={(event) => void save(event)}>
        <h2 className="text-xl font-bold text-navy">Tiempo de inactividad</h2>
        <p className="mt-2 text-sm leading-6 text-muted">Este valor cierra la sesión cuando no hay actividad. La expiración absoluta de la sesión sigue siendo independiente{absolute ? `: ${Math.round(absolute / 3600000)} horas.` : '.'}</p>
        <label className="mt-4 block text-sm text-navy">Duración
          <select className="mt-1 h-11 w-full rounded-lg border border-[#DCE2E8] px-3" value={minutes} onChange={(event) => setMinutes(event.target.value)} disabled={!canManage}>
            <option value="3">3 minutos</option>
            <option value="5">5 minutos</option>
            <option value="10">10 minutos</option>
            <option value="60">1 hora</option>
            <option value="1440">24 horas</option>
            <option value="custom">Personalizado</option>
          </select>
        </label>
        {minutes === 'custom' ? <Field label="Minutos" value={custom} onChange={setCustom} type="number" required /> : null}
        {error ? <p role="alert" className="mt-3 text-sm text-red-800">{error}</p> : null}
        {notice ? <p className="mt-3 text-sm text-tech">{notice}</p> : null}
        {canManage ? <button className="mt-5 h-10 rounded-lg bg-tech px-4 text-sm font-semibold text-white" type="submit">Guardar</button> : <p className="mt-4 text-sm text-muted">Puede consultar el valor. Solo un administrador general puede modificarlo.</p>}
      </form>
    </Workspace>
  )
}

export function ActivityCenterPage() {
  return (
    <Workspace title="Centro de actividad">
      <section className="rounded-2xl border border-line bg-white p-6">
        <h2 className="text-xl font-bold text-navy">Centro de actividad</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
          Este espacio reúne la actividad operativa, los avisos del sistema y las alertas administrativas. La campana de la barra superior muestra solo las notificaciones personales y, en este momento, no tiene pendientes. Todavía no hay un registro de avisos operativos distinto de la auditoría.
        </p>
      </section>
    </Workspace>
  )
}

function EventList({ title, rows }: { title: string; rows: DashboardSummary['recentAudit'] }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h3 className="font-semibold text-navy">{title}</h3>
      <ul className="mt-3 flex flex-col gap-2">
        {rows.length === 0 ? <li className="text-sm text-muted">Sin eventos registrados.</li> : null}
        {rows.map((row) => (
          <li key={row.id} className="text-sm">
            <span className="font-semibold text-navy">{row.action}</span>
            <span className="text-muted"> · {row.user ? `${row.user.firstName} ${row.user.lastName}` : 'Sistema'} · {formatDate(row.createdAt)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Toolbar({ query, setQuery, mode, setMode, placeholder }: { query: string; setQuery: (value: string) => void; mode: ViewMode; setMode: (mode: ViewMode) => void; placeholder: string }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <input className="h-10 min-w-56 flex-1 rounded-lg border border-[#DCE2E8] px-3 text-sm" placeholder={placeholder} value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="flex rounded-lg border border-[#DCE2E8] p-1">
        <button type="button" className={`rounded-md px-3 py-1 text-sm ${mode === 'table' ? 'bg-navy text-white' : 'text-navy'}`} onClick={() => setMode('table')}>Tabla</button>
        <button type="button" className={`rounded-md px-3 py-1 text-sm ${mode === 'cards' ? 'bg-navy text-white' : 'text-navy'}`} onClick={() => setMode('cards')}>Bloques</button>
      </div>
    </div>
  )
}

function Field({ label, value, onChange, required = false, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; required?: boolean; type?: string }) {
  return (
    <label className="mt-3 block text-sm text-navy">{label}
      <input className="mt-1 h-11 w-full rounded-lg border border-[#DCE2E8] px-3" type={type} required={required} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

function RowActions({ onEdit, onDeactivate, deactivateLabel, onDelete }: { onEdit: () => void; onDeactivate: () => void; deactivateLabel: string; onDelete: () => void }) {
  return (
    <div className="flex gap-2">
      <button type="button" className="text-sm font-semibold text-tech" onClick={onEdit}>Editar</button>
      <button type="button" className="text-sm font-semibold text-tech" onClick={onDeactivate}>{deactivateLabel}</button>
      <button type="button" className="text-sm font-semibold text-red-800" onClick={onDelete}>Eliminar</button>
    </div>
  )
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <article className="rounded-2xl border border-line bg-white p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-3xl font-bold text-navy">{value}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </article>
  )
}

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('es-PE', { timeZone: 'America/Lima' })
}

function text(value: number | undefined): string {
  return value === undefined ? '…' : String(value)
}

function messageOf(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : 'No se pudo completar la operación.'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCompany(value: unknown): value is CompanyRow {
  return isRecord(value) && typeof value.id === 'string' && typeof value.legalName === 'string' && typeof value.code === 'string' && typeof value.isActive === 'boolean'
}

function isUser(value: unknown): value is UserRow {
  return isRecord(value) && typeof value.id === 'string' && typeof value.email === 'string' && typeof value.accountStatus === 'string' && Array.isArray(value.companies) && Array.isArray(value.roles)
}

function isDashboard(value: unknown): value is DashboardSummary {
  return isRecord(value) && isRecord(value.companies) && isRecord(value.users) && typeof value.auditEventsToday === 'number' && Array.isArray(value.usersByCompany)
}

function isAudit(value: unknown): value is { categories: AuditCategory[]; items: AuditItem[] } {
  return isRecord(value) && Array.isArray(value.categories) && Array.isArray(value.items)
}
