import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { clearFormDraft, readFormDraft, writeFormDraft } from '../drafts/form-drafts.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { platformTimeZone } from '../../shared/platform-clock.ts'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import { tx } from '../../shared/i18n/i18n.tsx'

type ViewMode = 'table' | 'cards'
type Screen = 'list' | 'create' | 'edit'

interface Membership {
  companyId: string
  legalName: string
}

interface Assignment {
  assignmentId: string
  code: string
  name: string
  companyId: string | null
}

interface Person {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string | null
  isActive: boolean
  accountStatus: string
  createdAt: string
  lastLoginAt: string | null
  companies: Membership[]
  roles: Assignment[]
}

interface CompanyOption {
  id: string
  legalName: string
}

interface RoleOption {
  code: string
  name: string
  permissions: string[]
}

export function UsersPage() {
  return <Directory kind="accounts" />
}

function Directory({ kind }: { kind: 'staff' | 'accounts' }) {
  const { load } = useSession()
  const canManage = load.phase === 'ready' && load.session.permissions.includes('users.manage')
  const title = kind === 'staff' ? tx('Personal') : tx('Plataforma web')
  const description = kind === 'staff'
    ? tx('Directorio centralizado del personal registrado en la organización.')
    : tx('Administra las cuentas de acceso, empresas asociadas, roles y permisos de los usuarios de la plataforma.')
  const endpoint = kind === 'staff' ? '/api/v1/staff' : '/api/v1/users'
  const [people, setPeople] = useState<Person[]>([])
  const [companies, setCompanies] = useState<CompanyOption[]>([])
  const [roles, setRoles] = useState<RoleOption[]>([])
  const [mode, setMode] = useState<ViewMode>('table')
  const [screen, setScreen] = useState<Screen>('list')
  const [selected, setSelected] = useState<Person | null>(null)
  const [detail, setDetail] = useState<Person | null>(null)
  const [accessFor, setAccessFor] = useState<Person | null>(null)
  const [confirm, setConfirm] = useState<Person | null>(null)
  const [query, setQuery] = useState('')
  const [companyFilter, setCompanyFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sortKey, setSortKey] = useState<'name' | 'createdAt'>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', companyId: '', roleCode: '' })
  const [step, setStep] = useState(1)
  const [extraPermissions, setExtraPermissions] = useState<string[]>([])
  const userId = load.phase === 'ready' ? load.session.user.id : null
  const restored = useRef(false)
  const keepDraft = useRef(true)
  const snapshot = useRef(form)
  snapshot.current = form

  useEffect(() => {
    if (!userId || restored.current || kind !== 'accounts') return
    restored.current = true
    void
  readFormDraft<typeof form>(userId, 'users-create').then((draft) => {
      if (!draft?.fields.firstName && !draft?.fields.lastName && !draft?.fields.email) return
      setForm(draft.fields)
      setScreen('create')
    }).catch(() => undefined)
  }, [userId, kind])

  useEffect(() => {
    if (!userId || screen !== 'create') return
    const timer = window.setTimeout(() => { void
  flushUserDraft() }, 300)
    return () => {
      window.clearTimeout(timer)
      void
  flushUserDraft()
    }
  })

  async function flushUserDraft() {
    if (!userId || !keepDraft.current || screen !== 'create') return
    const current = snapshot.current
    if (!current.firstName && !current.lastName && !current.email && !current.phone) return
    await writeFormDraft(userId, 'users-create', { updatedAt: Date.now(), fields: current, files: {} })
  }

  async function discardUserDraft() {
    keepDraft.current = false
    if (userId)
  await clearFormDraft(userId, 'users-create')
    setForm({ firstName: '', lastName: '', email: '', phone: '', companyId: '', roleCode: '' })
  }

  async function reload() {
    const body = await apiClient.getJson(endpoint)
    if (Array.isArray(body)) {
      const next = body.filter(isPerson)
      setPeople(next)
      setSelected((current) => (current ? next.find((item) => item.id === current.id) ?? current : current))
      setAccessFor((current) => (current ? next.find((item) => item.id === current.id) ?? null : current))
    }
  }

  useEffect(() => {
    let active = true
    void
  reload().catch((caught: unknown) => {
      if (active) setError(messageOf(caught))
    })
    if (canManage) {
      void
  apiClient.getJson('/api/v1/companies').then((body) => {
        if (active && Array.isArray(body)) setCompanies(body.filter(isCompany))
      })
      void
  apiClient.getJson('/api/v1/access/roles').then((body) => {
        if (active && Array.isArray(body)) setRoles(body.filter(isRole))
      })
    }
    return () => {
      active = false
    }
  }, [canManage, endpoint])

  const companyChoices = companies.length > 0
    ? companies
    : uniqueCompanies(people)
  const roleChoices = roles.length > 0
    ? roles.map((role) => ({ code: role.code, name: role.name }))
    : uniqueRoles(people)

  const filtered = useMemo(() => {
    const text = query.trim().toLocaleLowerCase('es')
    const rows = people.filter((person) => {
      const haystack = `${person.firstName} ${person.lastName} ${person.email} ${person.companies.map((item) => item.legalName).join(' ')}`
      if (text && !haystack.toLocaleLowerCase('es').includes(text))
  return false
      if (companyFilter && !person.companies.some((item) => item.companyId === companyFilter || item.legalName === companyFilter))
  return false
      if (roleFilter && !person.roles.some((item) => item.code === roleFilter || item.name === roleFilter))
  return false
      if (statusFilter && person.accountStatus !== statusFilter)
  return false
      return true
    })
    rows.sort((left, right) => {
      const result = sortKey === 'name'
        ? `${left.lastName} ${left.firstName}`.localeCompare(`${right.lastName} ${right.firstName}`, 'es')
        : new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime()
      return sortDir === 'asc' ? result : -result
    })
    return rows
  }, [people, query, companyFilter, roleFilter, statusFilter, sortKey, sortDir])

  const pageSize = 8
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, pageCount - 1)
  const pageRows = filtered.slice(safePage * pageSize, safePage * pageSize + pageSize)

  function openCreate() {
    keepDraft.current = true
    setError(null)
    setStep(1)
    setExtraPermissions([])
    setScreen('create')
  }

  function openEdit(person: Person) {
    setSelected(person)
    setDetail(null)
    setForm({
      firstName: person.firstName,
      lastName: person.lastName,
      email: person.email,
      phone: person.phone ?? '',
      companyId: person.companies[0]?.companyId ?? '',
      roleCode: person.roles[0]?.code ?? '',
    })
    setError(null)
    setScreen('edit')
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      if (screen === 'create') {
        const created = await apiClient.postJson('/api/v1/users', {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          companyId: form.companyId,
          roleCode: form.roleCode,
        })
        const createdId = typeof created === 'object' && created !== null && 'id' in created && typeof created.id === 'string' ? created.id : null
        if (createdId) {
          for (const permissionCode of extraPermissions) {
            await apiClient.postJson(`/api/v1/users/${createdId}/grants`, { permissionCode, companyId: form.companyId || undefined })
          }
        }
        setStep(1)
        setExtraPermissions([])
        setNotice(tx('El registro quedó pendiente de activación y se envió la invitación.'))
        await discardUserDraft()
      } else if (selected) {
        await apiClient.patchJson(`/api/v1/users/${selected.id}`, {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          phone: form.phone.trim(),
        })
        setNotice(tx('Los datos se actualizaron.'))
      }
      setScreen('list')
      await reload()
    } catch (caught) {
      setError(messageOf(caught))
    }
  }

  async function changeActive(person: Person) {
    setError(null)
    try {
      await apiClient.patchJson(`/api/v1/users/${person.id}`, { isActive: !person.isActive })
      setNotice(person.isActive ? tx('El registro quedó inactivo.') : tx('El registro quedó activo.'))
      setConfirm(null)
      await reload()
    } catch (caught) {
      setConfirm(null)
      setError(messageOf(caught))
    }
  }

  function toggleSort(key: 'name' | 'createdAt') {
    setPage(0)
    if (sortKey === key) {
      setSortDir((value) => (value === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  if (screen === 'edit' && canManage) {
    return (
      <Workspace title={title}>
        <form className="w-full rounded-2xl border border-[#E3EAF1] bg-white px-6 py-6 shadow-sm md:px-8" onSubmit={(event) => void
  save(event)}>
          <button type="button" className="text-[13px] font-semibold text-tech" onClick={() => setScreen('list')}>{tx('Volver al listado')}</button>
          <h2 className="mt-3 text-[24px] font-semibold text-navy">{tx('Editar registro')}</h2>
          <p className="mt-2 text-[14px] leading-6 text-muted">{tx('El correo identifica la cuenta y se mantiene. La activación pendiente se resuelve desde la invitación.')}</p>
          <fieldset className="mt-6">
            <legend className="text-[13px] font-semibold tracking-wide text-muted uppercase">{tx('Datos de la persona')}</legend>
            <Field label={tx('Nombres')} value={form.firstName} onChange={(value) => setForm({ ...form, firstName: value })} required />
            <Field label={tx('Apellidos')} value={form.lastName} onChange={(value) => setForm({ ...form, lastName: value })} required />
            <p className="mt-3 text-sm text-muted">{form.email}</p>
            <Field label={tx('Teléfono')} value={form.phone} onChange={(value) => setForm({ ...form, phone: value })} />
          </fieldset>
          {error ? <p role="alert" className="mt-4 text-sm text-red-800">{error}</p> : null}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className="h-11 rounded-lg border border-[#D5DEE8] px-4 text-[14px] font-semibold text-navy" onClick={() => void
  discardUserDraft().then(() => setScreen('list'))}>{tx('Cancelar')}</button>
            <button type="submit" className="h-10 rounded-lg bg-tech px-4 text-[14px] font-semibold text-white">{tx('Guardar')}</button>
          </div>
        </form>
      </Workspace>
    )
  }

  return (
    <Workspace title={title}>
      <section>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-[24px] font-semibold text-navy">{title}</h2>
            <p className="mt-1 max-w-2xl text-[14px] leading-6 text-muted">{description}</p>
          </div>
          {canManage ? (
            <button type="button" className="h-10 rounded-lg bg-tech px-4 text-[14px] font-semibold text-white" onClick={openCreate}>
              {kind === 'staff' ? tx('+ Registrar personal') : tx('+ Registrar usuario')}
            </button>
          ) : null}
        </div>
        {notice ? <p className="mt-4 text-sm text-tech">{notice}</p> : null}
        {error ? <p role="alert" className="mt-4 text-sm text-red-800">{error}</p> : null}
        <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center">
          <input
            className="h-11 min-w-0 flex-1 rounded-xl border border-[#D5DEE8] bg-white px-4 text-[14px] text-navy outline-none"
            placeholder={tx('Buscar por nombre, correo o empresa')}
            value={query}
            onChange={(event) => { setPage(0); setQuery(event.target.value) }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Filter value={companyFilter} onChange={(value) => { setPage(0); setCompanyFilter(value) }} label={tx('Empresa')} options={companyChoices.map((item) => ({ value: 'id' in item ? item.id : item.companyId, label: item.legalName }))} />
            <Filter value={roleFilter} onChange={(value) => { setPage(0); setRoleFilter(value) }} label={tx('Rol')} options={roleChoices.map((item) => ({ value: item.code, label: item.name }))} />
            <Filter value={statusFilter} onChange={(value) => { setPage(0); setStatusFilter(value) }} label={tx('Estado')} options={[{ value: 'ACTIVE', label: tx('Activo') }, { value: 'PENDING_ACTIVATION', label: tx('Pendiente') }, { value: 'INACTIVE', label: tx('Inactivo') }]} />
            <ViewSwitch mode={mode} onChange={setMode} />
          </div>
        </div>
        {filtered.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-[#D5DEE8] bg-white px-6 py-12 text-center">
            <p className="text-sm text-muted">{tx('No hay registros que coincidan con la consulta.')}</p>
            {canManage ? <button type="button" className="mt-4 text-sm font-semibold text-tech" onClick={openCreate}>{kind === 'staff' ? tx('Registrar personal') : tx('Registrar usuario')}</button> : null}
          </div>
        ) : mode === 'table' ? (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-[#E3EAF1] bg-white">
            <table className="w-full min-w-[920px] text-left text-[14px]">
              <thead className="bg-[#F7F9FC] text-[12px] tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-4 py-3"><SortButton label={kind === 'staff' ? tx('Personal') : tx('Usuario')} active={sortKey === 'name'} dir={sortDir} onClick={() => toggleSort('name')} /></th>
                  {kind === 'staff' ? <th className="px-4 py-3">{tx('Correo')}</th> : null}
                  <th className="px-4 py-3">{tx('Empresa')}</th>
                  <th className="px-4 py-3">{tx('Rol')}</th>
                  <th className="px-4 py-3">{tx('Estado')}</th>
                  {kind === 'accounts' ? <th className="px-4 py-3">{tx('Activación')}</th> : null}
                  <th className="px-4 py-3"><SortButton label={tx('Registro')} active={sortKey === 'createdAt'} dir={sortDir} onClick={() => toggleSort('createdAt')} /></th>
                  {kind === 'accounts' ? <th className="px-4 py-3">{tx('Último acceso')}</th> : null}
                  <th className="px-4 py-3">{tx('Acciones')}</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((person) => (
                  <tr key={person.id} className="border-t border-[#EEF2F6] hover:bg-[#F8FBFE]">
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-3">
                        <Avatar person={person} />
                        <span>
                          <span className="block font-semibold text-navy">{person.firstName} {person.lastName}</span>
                          {kind === 'accounts' ? <span className="block text-[13px] text-muted">{person.email}</span> : null}
                        </span>
                      </span>
                    </td>
                    {kind === 'staff' ? <td className="px-4 py-3 text-muted">{person.email}</td> : null}
                    <td className="px-4 py-3">{names(person.companies.map((item) => item.legalName))}</td>
                    <td className="px-4 py-3">{names(person.roles.map((item) => item.name))}</td>
                    <td className="px-4 py-3"><StatusBadge status={person.accountStatus} active={person.isActive} /></td>
                    {kind === 'accounts' ? <td className="px-4 py-3 text-[13px]">{activationLabel(person.accountStatus)}</td> : null}
                    <td className="px-4 py-3 text-[13px] text-muted">{formatDate(person.createdAt)}</td>
                    {kind === 'accounts' ? <td className="px-4 py-3 text-[13px] text-muted">{person.lastLoginAt ? formatDate(person.lastLoginAt) : tx('Sin acceso')}</td> : null}
                    <td className="px-4 py-3"><RowMenu person={person} kind={kind} canManage={canManage} onView={() => setDetail(person)} onEdit={() => openEdit(person)} onAccess={() => setAccessFor(person)} onConfirm={() => setConfirm(person)} onResend={() => void
  resend(person, setNotice, setError)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {pageRows.map((person) => (
              <article key={person.id} className="flex min-h-64 flex-col rounded-2xl border border-[#E3EAF1] bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <Avatar person={person} />
                  <StatusBadge status={person.accountStatus} active={person.isActive} />
                </div>
                <h3 className="mt-4 text-[18px] font-semibold text-navy">{person.firstName} {person.lastName}</h3>
                <p className="text-[14px] text-muted">{person.email}</p>
                <dl className="mt-4 flex flex-col gap-1 text-[13px] text-navy">
                  <div>{tx('Empresa:')} {names(person.companies.map((item) => item.legalName))}</div>
                  <div>{tx('Rol:')} {names(person.roles.map((item) => item.name))}</div>
                  <div>{tx('Activación:')} {activationLabel(person.accountStatus)}</div>
                  <div>{tx('Registro:')} {formatDate(person.createdAt)}</div>
                </dl>
                <div className="mt-auto flex items-center gap-3 border-t border-[#EEF2F6] pt-3">
                  <button type="button" className="text-[13px] font-semibold text-tech" onClick={() => setDetail(person)}>{tx('Ver detalles')}</button>
                  {canManage ? <button type="button" className="text-[13px] font-semibold text-tech" onClick={() => openEdit(person)}>{tx('Editar')}</button> : null}
                  {canManage && kind === 'accounts' ? <button type="button" className="text-[13px] font-semibold text-navy" onClick={() => setAccessFor(person)}>{tx('Administrar acceso')}</button> : null}
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="mt-4 flex items-center justify-between text-[13px] text-muted">
          <span>{filtered.length} registros</span>
          <div className="flex gap-2">
            <button type="button" className="rounded-lg border border-[#D5DEE8] bg-white px-3 py-1 disabled:opacity-40" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>{tx('Anterior')}</button>
            <span className="px-2 py-1">{safePage + 1} / {pageCount}</span>
            <button type="button" className="rounded-lg border border-[#D5DEE8] bg-white px-3 py-1 disabled:opacity-40" disabled={safePage + 1 >= pageCount} onClick={() => setPage(safePage + 1)}>{tx('Siguiente')}</button>
          </div>
        </div>
      </section>
      {detail ? <DetailDialog person={detail} onClose={() => setDetail(null)} onEdit={canManage ? () => openEdit(detail) : undefined} /> : null}
      {accessFor && kind === 'accounts' ? (
        <AccessDialog
          person={accessFor}
          companies={companies}
          roles={roles}
          onClose={() => setAccessFor(null)}
          onSaved={async (message) => {
            setNotice(message)
            await reload()
          }}
          onError={setError}
        />
      ) : null}
      {screen === 'create' && canManage ? (
        <UserWizard
          step={step}
          form={form}
          companies={companies}
          roles={roles}
          extraPermissions={extraPermissions}
          error={error}
          onForm={setForm}
          onExtra={setExtraPermissions}
          onStep={setStep}
          onClose={() => { setStep(1); setScreen('list') }}
          onSubmit={(event) => void
  save(event)}
        />
      ) : null}
      {confirm ? (
        <ConfirmDialog
          title={confirm.isActive ? tx('Desactivar registro') : tx('Activar registro')}
          body={confirm.accountStatus === 'PENDING_ACTIVATION' && !confirm.isActive
            ? tx('Una invitación pendiente se acepta desde el correo. Esta acción no sustituye esa activación.')
            : tx('¿Confirmas el cambio de estado de {v0} {v1}?', { v0: confirm.firstName, v1: confirm.lastName })}
          onCancel={() => setConfirm(null)}
          onConfirm={() => void
  changeActive(confirm)}
        />
      ) : null}
    </Workspace>
  )
}

function UserWizard({
  step, form, companies, roles, extraPermissions, error, onForm, onExtra, onStep, onClose, onSubmit,
}: {
  step: number
  form: { firstName: string; lastName: string; email: string; phone: string; companyId: string; roleCode: string }
  companies: CompanyOption[]
  roles: RoleOption[]
  extraPermissions: string[]
  error: string | null
  onForm: (value: { firstName: string; lastName: string; email: string; phone: string; companyId: string; roleCode: string }) => void
  onExtra: (value: string[]) => void
  onStep: (value: number) => void
  onClose: () => void
  onSubmit: (event: FormEvent) => void
}) {
  const { ask, dialog } = useConfirmDialog()
  const role = roles.find((item) => item.code === form.roleCode)
  const choices = [...new Set(roles.flatMap((item) => item.permissions))].sort()
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/40 p-0 sm:items-center sm:p-6">
      <form className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:max-w-4xl sm:rounded-2xl" onSubmit={onSubmit}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-navy">{tx('Registrar usuario')}</h2>
            <p className="mt-1 text-sm text-muted">{tx('Paso')} {step} {tx('de 3. La cuenta queda pendiente hasta aceptar la invitación.')}</p>
          </div>
          <button type="button" className="text-sm font-semibold text-navy" onClick={() => {
            void (async () => {
              if ((form.firstName || form.email) && !(await ask({ title: tx('Cerrar asistente'), body: tx('Hay datos sin enviar. ¿Cierra el asistente y conserva el borrador?'), confirmLabel: tx('Cerrar') }))) return
              onClose()
            })()
          }}>{tx('Cerrar')}</button>
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#E7EEF5]"><div className="h-full bg-tech transition-all duration-200" style={{ width: `${step * 33.3}%` }} /></div>
        {step === 1 ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <Field label={tx('Nombres')} value={form.firstName} onChange={(value) => onForm({ ...form, firstName: value })} required />
            <Field label={tx('Apellidos')} value={form.lastName} onChange={(value) => onForm({ ...form, lastName: value })} required />
            <Field label={tx('Correo de acceso')} value={form.email} onChange={(value) => onForm({ ...form, email: value })} required type="email" />
            <Field label={tx('Teléfono')} value={form.phone} onChange={(value) => onForm({ ...form, phone: value })} />
            <p className="md:col-span-2 text-sm text-muted">{tx('Si la persona ya tiene ficha de personal, no registre otra ficha desde aquí. Esta invitación solo crea la cuenta de acceso.')}</p>
          </div>
        ) : null}
        {step === 2 ? (
          <div className="mt-5 grid gap-4">
            <Select label={tx('Empresa')} value={form.companyId} onChange={(value) => onForm({ ...form, companyId: value })} options={companies.map((company) => ({ value: company.id, label: company.legalName }))} />
            <Select label={tx('Rol')} value={form.roleCode} onChange={(value) => onForm({ ...form, roleCode: value })} options={roles.map((item) => ({ value: item.code, label: item.name }))} />
            <p className="text-sm text-muted">{role ? tx('Este rol incluye: {v0}', { v0: role.permissions.join(', ') }) : tx('Seleccione un rol. Los permisos no se conceden por defecto.')}</p>
            <div className="grid max-h-48 gap-2 overflow-y-auto md:grid-cols-2">
              {choices.map((code) => (
                <label key={code} className="flex items-center gap-2 text-sm text-navy">
                  <input type="checkbox" checked={extraPermissions.includes(code) || Boolean(role?.permissions.includes(code))} disabled={Boolean(role?.permissions.includes(code))} onChange={(event) => onExtra(event.target.checked ? [...extraPermissions, code] : extraPermissions.filter((item) => item !== code))} />
                  {code}
                </label>
              ))}
            </div>
          </div>
        ) : null}
        {step === 3 ? (
          <dl className="mt-5 grid gap-3 text-sm md:grid-cols-2">
            <div><dt className="text-muted">{tx('Persona')}</dt><dd className="font-semibold text-navy">{form.firstName} {form.lastName}</dd></div>
            <div><dt className="text-muted">{tx('Correo')}</dt><dd className="font-semibold text-navy">{form.email}</dd></div>
            <div><dt className="text-muted">{tx('Rol')}</dt><dd className="font-semibold text-navy">{role?.name ?? tx('Sin rol')}</dd></div>
            <div><dt className="text-muted">{tx('Permisos adicionales')}</dt><dd className="font-semibold text-navy">{extraPermissions.length ? extraPermissions.join(', ') : tx('Ninguno')}</dd></div>
            <p className="md:col-span-2 text-muted">{tx('No se envía contraseña. La invitación es de un solo uso y la cuenta permanece pendiente hasta aceptarla.')}</p>
          </dl>
        ) : null}
        {error ? <p role="alert" className="mt-4 text-sm text-red-800">{error}</p> : null}
        <div className="mt-6 flex justify-end gap-2">
          {step > 1 ? <button type="button" className="h-11 rounded-lg border px-4 text-sm font-semibold" onClick={() => onStep(step - 1)}>{tx('Atrás')}</button> : null}
          {step < 3 ? <button type="button" className="h-11 rounded-lg bg-tech px-4 text-sm font-semibold text-white" onClick={() => onStep(step + 1)}>{tx('Continuar')}</button> : <button type="submit" className="h-11 rounded-lg bg-tech px-4 text-sm font-semibold text-white">{tx('Confirmar invitación')}</button>}
        </div>
      </form>
      {dialog}
    </div>
  )
}

function AccessDialog({
  person,
  companies,
  roles,
  onClose,
  onSaved,
  onError,
}: {
  person: Person
  companies: CompanyOption[]
  roles: RoleOption[]
  onClose: () => void
  onSaved: (message: string) => Promise<void>
  onError: (message: string) => void
}) {
  const [companyId, setCompanyId] = useState(person.companies[0]?.companyId ?? '')
  const [roleCode, setRoleCode] = useState('')
  const selectedRole = roles.find((role) => role.code === roleCode)
  async function assign(event: FormEvent) {
    event.preventDefault()
    try {
      await apiClient.postJson(`/api/v1/users/${person.id}/access`, { companyId, roleCode })
      await onSaved('Se actualizó la empresa y el rol. El cambio quedó en auditoría.')
      onClose()
    } catch (caught) {
      onError(messageOf(caught))
    }
  }
  async function revoke(assignmentId: string) {
    try {
      await apiClient.postJson(`/api/v1/users/role-assignments/${assignmentId}/revoke`, {})
      await onSaved('Se retiró la asignación.')
      onClose()
    } catch (caught) {
      onError(messageOf(caught))
    }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4" onClick={onClose}>
      <form className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-lg" onClick={(event) => event.stopPropagation()} onSubmit={(event) => void
  assign(event)}>
        <h3 className="text-[20px] font-semibold text-navy">{tx('Administrar acceso')}</h3>
        <p className="mt-1 text-sm text-muted">{person.firstName} {person.lastName} · {person.email}</p>
        <p className="mt-4 text-[13px] font-semibold text-navy">{tx('Asignaciones actuales')}</p>
        <ul className="mt-2 flex flex-col gap-2">
          {person.roles.length === 0 ? <li className="text-sm text-muted">{tx('Sin rol asignado.')}</li> : null}
          {person.roles.map((role) => (
            <li key={role.assignmentId} className="flex items-center justify-between rounded-lg border border-[#E3EAF1] px-3 py-2 text-sm">
              <span>{role.name} · {person.companies.find((item) => item.companyId === role.companyId)?.legalName ?? tx('Plataforma')}</span>
              <button type="button" className="font-semibold text-red-800" onClick={() => void
  revoke(role.assignmentId)}>{tx('Retirar')}</button>
            </li>
          ))}
        </ul>
        <Select label={tx('Empresa')} value={companyId} onChange={setCompanyId} options={companies.map((company) => ({ value: company.id, label: company.legalName }))} />
        <Select label={tx('Rol')} value={roleCode} onChange={setRoleCode} options={roles.map((role) => ({ value: role.code, label: role.name }))} />
        <div className="mt-4 rounded-xl bg-[#F7F9FC] p-3">
          <p className="text-[13px] font-semibold text-navy">{tx('Permisos del rol seleccionado')}</p>
          <p className="mt-1 text-[12px] leading-5 text-muted">{tx('Los permisos efectivos salen del rol y de la empresa. Un rol no abre el resto de empresas ni el acceso móvil.')}</p>
          <ul className="mt-2 flex flex-wrap gap-1">
            {(selectedRole?.permissions ?? []).map((permission) => (
              <li key={permission} className="rounded-full bg-white px-2 py-1 text-[12px] text-navy">{permission}</li>
            ))}
          </ul>
        </div>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" className="h-10 rounded-lg border border-[#D5DEE8] px-4 text-sm font-semibold" onClick={onClose}>{tx('Cerrar')}</button>
          <button type="submit" className="h-10 rounded-lg bg-tech px-4 text-sm font-semibold text-white" disabled={!companyId || !roleCode}>{tx('Confirmar asignación')}</button>
        </div>
      </form>
    </div>
  )
}

function DetailDialog({ person, onClose, onEdit }: { person: Person; onClose: () => void; onEdit?: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4" onClick={onClose}>
      <section className="w-full max-w-lg rounded-2xl bg-white p-6" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center gap-3">
          <Avatar person={person} />
          <div>
            <h3 className="text-[20px] font-semibold text-navy">{person.firstName} {person.lastName}</h3>
            <p className="text-sm text-muted">{person.email}</p>
          </div>
        </div>
        <dl className="mt-4 grid gap-2 text-sm">
          <div>{tx('Teléfono:')} {person.phone ?? '—'}</div>
          <div>{tx('Empresa:')} {names(person.companies.map((item) => item.legalName))}</div>
          <div>{tx('Rol:')} {names(person.roles.map((item) => item.name))}</div>
          <div>{tx('Estado:')} {statusText(person)}</div>
          <div>{tx('Activación:')} {activationLabel(person.accountStatus)}</div>
          <div>{tx('Registro:')} {formatDate(person.createdAt)}</div>
          <div>{tx('Último acceso:')} {person.lastLoginAt ? formatDate(person.lastLoginAt) : tx('Sin acceso')}</div>
        </dl>
        <div className="mt-5 flex justify-end gap-3">
          {onEdit ? <button type="button" className="h-10 rounded-lg bg-tech px-4 text-sm font-semibold text-white" onClick={onEdit}>{tx('Editar')}</button> : null}
          <button type="button" className="h-10 rounded-lg border border-[#D5DEE8] px-4 text-sm font-semibold" onClick={onClose}>{tx('Cerrar')}</button>
        </div>
      </section>
    </div>
  )
}

function ConfirmDialog({ title, body, onCancel, onConfirm }: { title: string; body: string; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 p-4" onClick={onCancel}>
      <section className="w-full max-w-md rounded-2xl bg-white p-6" onClick={(event) => event.stopPropagation()}>
        <h3 className="text-lg font-semibold text-navy">{title}</h3>
        <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" className="h-10 rounded-lg border border-[#D5DEE8] px-4 text-sm font-semibold" onClick={onCancel}>{tx('Cancelar')}</button>
          <button type="button" className="h-10 rounded-lg bg-navy px-4 text-sm font-semibold text-white" onClick={onConfirm}>{tx('Confirmar')}</button>
        </div>
      </section>
    </div>
  )
}

function RowMenu({ person, kind, canManage, onView, onEdit, onAccess, onConfirm, onResend }: {
  person: Person
  kind: 'staff' | 'accounts'
  canManage: boolean
  onView: () => void
  onEdit: () => void
  onAccess: () => void
  onConfirm: () => void
  onResend: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex items-center gap-2">
      <button type="button" className="text-[13px] font-semibold text-tech" onClick={onView}>{tx('Consultar')}</button>
      {canManage ? <button type="button" className="text-[13px] font-semibold text-tech" onClick={onEdit}>{tx('Editar')}</button> : null}
      <div className="relative">
        <button type="button" aria-label={tx('Más acciones')} className="rounded-md px-2 py-1 text-navy hover:bg-canvas" onClick={() => setOpen((value) => !value)}>⋮</button>
        {open ? (
          <div className="absolute right-0 z-10 mt-1 w-48 rounded-xl border border-[#E3EAF1] bg-white py-1 shadow-md">
            {canManage && kind === 'accounts' ? <MenuItem label={tx('Administrar acceso')} onClick={() => { setOpen(false); onAccess() }} /> : null}
            {canManage && person.accountStatus === 'PENDING_ACTIVATION' ? <MenuItem label={tx('Reenviar invitación')} onClick={() => { setOpen(false); onResend() }} /> : null}
            {canManage ? <MenuItem label={person.isActive ? tx('Desactivar') : tx('Activar')} onClick={() => { setOpen(false); onConfirm() }} /> : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function MenuItem({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="block w-full px-3 py-2 text-left text-[13px] text-navy hover:bg-canvas" onClick={onClick}>{label}</button>
}

function ViewSwitch({ mode, onChange }: { mode: ViewMode; onChange: (mode: ViewMode) => void }) {
  return (
    <div className="flex rounded-lg border border-[#D5DEE8] bg-white p-1">
      <button type="button" title={tx('Vista de tabla')} aria-label={tx('Vista de tabla')} className={`rounded-md p-2 ${mode === 'table' ? 'bg-navy text-white' : 'text-navy'}`} onClick={() => onChange('table')}><ListIcon /></button>
      <button type="button" title={tx('Vista de bloques')} aria-label={tx('Vista de bloques')} className={`rounded-md p-2 ${mode === 'cards' ? 'bg-navy text-white' : 'text-navy'}`} onClick={() => onChange('cards')}><GridIcon /></button>
    </div>
  )
}

function Filter({ value, onChange, label, options }: { value: string; onChange: (value: string) => void; label: string; options: { value: string; label: string }[] }) {
  return (
    <select aria-label={label} className="h-11 rounded-xl border border-[#D5DEE8] bg-white px-3 text-[13px] text-navy" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{label}</option>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  )
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label className="mt-3 block text-sm text-navy">{label}
      <select className="mt-1 h-11 w-full rounded-lg border border-[#D5DEE8] px-3" required value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{tx('Seleccione')}</option>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  )
}

function Field({ label, value, onChange, required = false, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; required?: boolean; type?: string }) {
  return (
    <label className="mt-3 block text-sm text-navy">{label}
      <input className="mt-1 h-11 w-full rounded-lg border border-[#D5DEE8] px-3" type={type} required={required} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

function SortButton({ label, active, dir, onClick }: { label: string; active: boolean; dir: 'asc' | 'desc'; onClick: () => void }) {
  return <button type="button" className="font-semibold" onClick={onClick}>{label}{active ? (dir === 'asc' ? ' ↑' : ' ↓') : ''}</button>
}

function Avatar({ person }: { person: Person }) {
  const initials = `${person.firstName.charAt(0)}${person.lastName.charAt(0)}`.toUpperCase()
  return <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E7F1FA] text-[13px] font-semibold text-tech">{initials}</span>
}

function StatusBadge({ status, active }: { status: string; active: boolean }) {
  const pending = status === 'PENDING_ACTIVATION'
  const inactive = status === 'INACTIVE' || !active
  const tone = pending ? 'bg-amber-50 text-amber-800' : inactive ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800'
  const label = pending ? tx('Pendiente') : inactive ? tx('Inactivo') : tx('Activo')
  return <span className={`inline-flex rounded-full px-2 py-1 text-[12px] font-semibold ${tone}`}>{label}</span>
}

function ListIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" /></svg>
}

function GridIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4"><rect x="3" y="3" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.75" /><rect x="14" y="3" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.75" /><rect x="3" y="14" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.75" /><rect x="14" y="14" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.75" /></svg>
}

async function resend(person: Person, setNotice: (value: string) => void, setError: (value: string) => void) {
  try {
    await apiClient.postJson(`/api/v1/users/${person.id}/invitation`, {})
    setNotice(tx('Se reenvió la invitación de activación.'))
  } catch (caught) {
    setError(messageOf(caught))
  }
}

function names(values: string[]): string {
  return values.length > 0 ? values.join(', ') : '—'
}

function activationLabel(status: string): string {
  if (status === 'PENDING_ACTIVATION')
  return tx('Pendiente')
  if (status === 'ACTIVE')
  return tx('Correo activado')
  return tx('Sin activación')
}

function statusText(person: Person): string {
  if (person.accountStatus === 'PENDING_ACTIVATION')
  return tx('Pendiente de activación')
  if (person.accountStatus === 'INACTIVE' || !person.isActive)
  return tx('Inactivo')
  return tx('Activo')
}

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('es-PE', { timeZone: platformTimeZone(), dateStyle: 'medium' })
}

function messageOf(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : tx('No se pudo completar la operación.')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isPerson(value: unknown): value is Person {
  return isRecord(value) && typeof value.id === 'string' && typeof value.email === 'string' && typeof value.firstName === 'string' && typeof value.accountStatus === 'string' && Array.isArray(value.companies) && Array.isArray(value.roles)
}

function isCompany(value: unknown): value is CompanyOption {
  return isRecord(value) && typeof value.id === 'string' && typeof value.legalName === 'string'
}

function isRole(value: unknown): value is RoleOption {
  return isRecord(value) && typeof value.code === 'string' && typeof value.name === 'string' && Array.isArray(value.permissions)
}

function uniqueCompanies(people: Person[]): Array<{ companyId: string; legalName: string }> {
  const map = new Map<string, string>()
  for (const person of people) {
    for (const company of person.companies) map.set(company.companyId, company.legalName)
  }
  return [...map.entries()].map(([companyId, legalName]) => ({ companyId, legalName }))
}

function uniqueRoles(people: Person[]): Array<{ code: string; name: string }> {
  const map = new Map<string, string>()
  for (const person of people) {
    for (const role of person.roles) map.set(role.code, role.name)
  }
  return [...map.entries()].map(([code, name]) => ({ code, name }))
}
