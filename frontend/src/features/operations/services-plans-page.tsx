import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './catalog-page.css'

type Segment = 'DOMESTIC' | 'CORPORATE' | 'BOTH'
type Period = 'MONTHLY' | 'WEEKLY' | 'YEARLY' | 'ONE_TIME'

interface CatalogPlan {
  id?: string
  name: string
  segment: Segment
  capacity: string
  capacityUnit: string
  technology: string
  installationPrice: string
  recurringPrice: string
  currency: 'PEN' | 'USD'
  billingPeriod: Period
  description: string
  status: 'ACTIVE' | 'INACTIVE'
  collapsed?: boolean
}

interface CatalogService {
  id: string
  companyId: string
  companyName: string
  code: string
  name: string
  category: string
  description: string | null
  status: 'ACTIVE' | 'INACTIVE'
  createdAt: string
  updatedAt: string
  planCount: number
  segments: string[]
  characteristic: string | null
  plans: CatalogPlan[]
}

interface Summary {
  activeServices: number
  configuredPlans: number
  servicesWithPlans: number
  inactiveServices: number
}

const CATEGORIES = ['Conectividad', 'Televisión', 'Telefonía', 'Paquete combinado', 'Otros']
const UNITS: Record<string, string[]> = {
  Conectividad: ['Mbps', 'Gbps', 'Kbps'],
  Televisión: ['Canales', 'Dispositivos'],
  Telefonía: ['Líneas', 'Minutos'],
  'Paquete combinado': ['Mbps', 'Gbps', 'Canales', 'Dispositivos'],
  Otros: ['Mbps', 'Gbps', 'Canales', 'Dispositivos', 'Líneas', 'Minutos', 'No aplica'],
}

const BLANK_PLAN: CatalogPlan = {
  name: '',
  segment: 'BOTH',
  capacity: '',
  capacityUnit: 'Mbps',
  technology: '',
  installationPrice: '0.00',
  recurringPrice: '',
  currency: 'PEN',
  billingPeriod: 'MONTHLY',
  description: '',
  status: 'ACTIVE',
}

export function ServicesPlansPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('services.manage') ?? false
  const companies = session?.companies ?? []
  const [summary, setSummary] = useState<Summary | null>(null)
  const [rows, setRows] = useState<CatalogService[]>([])
  const [categories, setCategories] = useState<string[]>(CATEGORIES)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ id: string; top: number; left: number } | null>(null)
  const [detail, setDetail] = useState<CatalogService | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [confirm, setConfirm] = useState<{ kind: 'activate' | 'deactivate' | 'delete' | 'leave'; service?: CatalogService } | null>(null)
  const [form, setForm] = useState({ companyId: '', name: '', category: 'Conectividad', description: '', status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE', plans: [{ ...BLANK_PLAN }] })
  const confirmRef = useRef<HTMLDivElement | null>(null)

  async function reload() {
    const params = new URLSearchParams()
    if (q.trim()) params.set('q', q.trim())
    if (status) params.set('status', status)
    if (category) params.set('category', category)
    const [listBody, summaryBody] = await Promise.all([
      apiClient.getJson(`/api/v1/catalog/services?${params}`),
      apiClient.getJson('/api/v1/catalog/services/summary'),
    ])
    const list = listBody as { items?: CatalogService[]; categories?: string[] }
    setRows(Array.isArray(list.items) ? list.items : [])
    setCategories(Array.isArray(list.categories) && list.categories.length > 0 ? list.categories : CATEGORIES)
    setSummary(summaryBody as Summary)
  }

  useEffect(() => {
    void reload().catch((caught) => setError(caught instanceof ApiError ? caught.message : 'No se pudo cargar el catálogo.'))
  }, [q, status, category])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (confirm && !busy) setConfirm(null)
      else if (menu) setMenu(null)
      else if (detail) setDetail(null)
      else if (formOpen) requestCloseForm()
    }
    const onClick = () => setMenu(null)
    window.addEventListener('keydown', onKey)
    window.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('click', onClick)
    }
  }, [confirm, menu, detail, formOpen, dirty, busy])

  useEffect(() => {
    if (!confirm) return
    const root = confirmRef.current
    const focusable = root?.querySelectorAll<HTMLElement>('button')
    focusable?.[0]?.focus()
    const trap = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Tab' || !focusable || focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    window.addEventListener('keydown', trap)
    return () => window.removeEventListener('keydown', trap)
  }, [confirm])

  const menuService = useMemo(() => rows.find((row) => row.id === menu?.id) ?? null, [menu, rows])

  function openCreate() {
    setEditingId(null)
    setForm({
      companyId: companies.length === 1 ? companies[0]?.companyId ?? '' : '',
      name: '',
      category: 'Conectividad',
      description: '',
      status: 'ACTIVE',
      plans: [{ ...BLANK_PLAN, capacityUnit: unitsFor('Conectividad')[0] ?? 'Mbps' }],
    })
    setFieldErrors({})
    setDirty(false)
    setFormOpen(true)
  }

  async function openEdit(id: string) {
    setError(null)
    try {
      const body = await apiClient.getJson(`/api/v1/catalog/services/${id}`) as CatalogService
      setEditingId(body.id)
      setForm({
        companyId: body.companyId,
        name: body.name,
        category: body.category,
        description: body.description ?? '',
        status: body.status,
        plans: body.plans.map((plan) => ({
          ...plan,
          capacity: plan.capacity ?? '',
          capacityUnit: plan.capacityUnit || (unitsFor(body.category)[0] ?? 'No aplica'),
          technology: plan.technology ?? '',
          installationPrice: plan.installationPrice ?? '0.00',
          recurringPrice: plan.recurringPrice ?? '',
          description: plan.description ?? '',
          collapsed: false,
        })),
      })
      setFieldErrors({})
      setDirty(false)
      setDetail(null)
      setFormOpen(true)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo abrir el servicio.')
    }
  }

  function requestCloseForm() {
    if (dirty) setConfirm({ kind: 'leave' })
    else setFormOpen(false)
  }

  function patchForm(patch: Partial<typeof form>) {
    setDirty(true)
    setForm((current) => ({ ...current, ...patch }))
  }

  function patchPlan(index: number, patch: Partial<CatalogPlan>) {
    setDirty(true)
    setForm((current) => ({
      ...current,
      plans: current.plans.map((plan, planIndex) => planIndex === index ? { ...plan, ...patch } : plan),
    }))
  }

  function validateForm() {
    const next: Record<string, string> = {}
    if (!form.companyId) next.companyId = 'Seleccione la empresa responsable.'
    if (form.name.trim().length < 2) next.name = 'Indique el nombre del servicio.'
    if (!form.category) next.category = 'Seleccione la categoría.'
    if (form.plans.length === 0) next.plans = 'Registre al menos un tipo o plan.'
    const names = new Set<string>()
    form.plans.forEach((plan, index) => {
      if (!plan.name.trim()) next[`plan-${index}-name`] = 'Indique el nombre del tipo o plan.'
      const key = plan.name.trim().toLocaleLowerCase('es')
      if (key && names.has(key)) next[`plan-${index}-name`] = 'El nombre del tipo o plan no puede repetirse.'
      names.add(key)
      const units = unitsFor(form.category)
      const applies = form.category !== 'Otros' || (plan.capacityUnit && plan.capacityUnit !== 'No aplica')
      if (applies) {
        if (!plan.capacity.trim() || Number(plan.capacity) <= 0) next[`plan-${index}-capacity`] = 'Indique una capacidad positiva.'
        if (!units.includes(plan.capacityUnit)) next[`plan-${index}-unit`] = 'Seleccione una unidad válida.'
      }
      if (form.category === 'Conectividad' && !plan.technology.trim()) next[`plan-${index}-tech`] = 'Indique la tecnología.'
      if (plan.installationPrice.trim() && (Number.isNaN(Number(plan.installationPrice)) || Number(plan.installationPrice) < 0)) {
        next[`plan-${index}-install`] = 'El precio de instalación no puede ser negativo.'
      }
      if (!plan.recurringPrice.trim() || Number.isNaN(Number(plan.recurringPrice)) || Number(plan.recurringPrice) < 0) {
        next[`plan-${index}-rent`] = 'Indique la renta mensual.'
      }
    })
    setFieldErrors(next)
    return Object.keys(next).length === 0
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!validateForm() || busy) return
    setBusy(true)
    setError(null)
    const payload = {
      companyId: form.companyId,
      name: form.name.trim(),
      category: form.category,
      description: form.description.trim() || undefined,
      isActive: form.status === 'ACTIVE',
      plans: form.plans.map((plan) => ({
        id: plan.id,
        name: plan.name.trim(),
        segment: plan.segment,
        capacity: plan.capacity.trim() || undefined,
        capacityUnit: plan.capacityUnit || undefined,
        technology: plan.technology.trim() || undefined,
        installationPrice: plan.installationPrice.trim() || '0',
        recurringPrice: plan.recurringPrice.trim(),
        currency: plan.currency,
        billingPeriod: plan.billingPeriod,
        description: plan.description.trim() || undefined,
        isActive: plan.status === 'ACTIVE',
      })),
    }
    try {
      if (editingId) await apiClient.patchJson(`/api/v1/catalog/services/${editingId}`, payload)
      else await apiClient.postJson('/api/v1/catalog/services', payload)
      setFormOpen(false)
      setDirty(false)
      setToast(editingId ? 'Servicio actualizado.' : 'Servicio registrado.')
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo guardar el servicio.')
    } finally {
      setBusy(false)
    }
  }

  async function runConfirm() {
    if (!confirm || busy) return
    if (confirm.kind === 'leave') {
      setConfirm(null)
      setFormOpen(false)
      setDirty(false)
      return
    }
    const service = confirm.service
    if (!service) return
    setBusy(true)
    try {
      if (confirm.kind === 'activate') await apiClient.patchJson(`/api/v1/catalog/services/${service.id}/activate`, {})
      if (confirm.kind === 'deactivate') await apiClient.patchJson(`/api/v1/catalog/services/${service.id}/deactivate`, {})
      if (confirm.kind === 'delete') await apiClient.deleteJson(`/api/v1/catalog/services/${service.id}`)
      setConfirm(null)
      setToast(confirm.kind === 'delete' ? 'Servicio eliminado del catálogo.' : confirm.kind === 'activate' ? 'Servicio activado.' : 'Servicio desactivado.')
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo completar la acción.')
      setConfirm(null)
    } finally {
      setBusy(false)
    }
  }

  function openMenu(event: MouseEvent<HTMLButtonElement>, id: string) {
    event.stopPropagation()
    const rect = event.currentTarget.getBoundingClientRect()
    setMenu({
      id,
      top: Math.min(rect.bottom + 5, window.innerHeight - 140),
      left: Math.max(10, Math.min(rect.right - 176, window.innerWidth - 186)),
    })
  }

  return (
    <Workspace title="Catálogo de servicios">
      <div className="hisp-catalog">
        <div className="page-head">
          <div>
            <div className="eyebrow">GESTIÓN COMERCIAL</div>
            <h1>Catálogo de servicios</h1>
            <p>Administra los servicios que ofrece cada empresa y configura sus tipos, capacidades y condiciones comerciales.</p>
          </div>
          {canManage ? <button type="button" className="btn primary" onClick={openCreate}>＋ Registrar servicio</button> : null}
        </div>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Servicios de la empresa</h2>
              <p>Registra cada servicio junto con todos sus tipos o planes, capacidades y condiciones comerciales en un solo formulario.</p>
            </div>
            <span className="status active">Catálogo interno</span>
          </div>
          <div className="stats">
            <Stat label="Servicios activos" value={summary?.activeServices} note="Habilitados para ofrecer a clientes" icon="✓" />
            <Stat label="Tipos configurados" value={summary?.configuredPlans} note="Modalidades comerciales registradas" icon="▤" />
            <Stat label="Servicios con planes" value={summary?.servicesWithPlans} note="Servicios con tipos configurados" icon="▦" />
            <Stat label="Servicios inactivos" value={summary?.inactiveServices} note="No disponibles para nuevas contrataciones" icon="◌" />
          </div>
          <div className="toolbar">
            <div className="search">
              <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Buscar servicio por nombre, código o descripción..." aria-label="Buscar servicio" />
            </div>
            <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Estado">
              <option value="">Todos</option>
              <option value="ACTIVE">Activos</option>
              <option value="INACTIVE">Inactivos</option>
            </select>
            <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Categoría">
              <option value="">Todas</option>
              {categories.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <button type="button" className="btn" onClick={() => { setQ(''); setStatus(''); setCategory('') }}>Limpiar</button>
          </div>
          {error ? <p className="banner" role="alert">{error}</p> : null}
          {rows.length === 0 ? <div className="empty"><b>Sin servicios en el catálogo</b><p>Registre un servicio para configurar sus tipos o planes.</p></div> : (
            <div className="service-grid">
              {rows.map((row) => (
                <article key={row.id} className="service-card">
                  <div className="service-top">
                    <div>
                      <div className="service-icon">{iconFor(row.category)}</div>
                      <div className="service-code">{row.code}</div>
                      <h3>{row.name}</h3>
                      <div className="service-desc">{row.description || 'Sin descripción registrada.'}</div>
                    </div>
                    <span className={`status ${row.status === 'ACTIVE' ? 'active' : 'inactive'}`}>{row.status === 'ACTIVE' ? 'Activo' : 'Inactivo'}</span>
                  </div>
                  <div className="service-meta">
                    <div className="meta"><span>Tipos / planes</span><b>{row.planCount} configurados</b></div>
                    <div className="meta"><span>Segmentos</span><b>{segmentLabel(row.segments)}</b></div>
                    <div className="meta"><span>Característica</span><b>{row.characteristic || 'No especificado'}</b></div>
                    <div className="meta"><span>Última actualización</span><b>{formatDate(row.updatedAt)}</b></div>
                  </div>
                  <div className="service-footer">
                    <small>Servicio comercial</small>
                    <div className="actions">
                      {canManage ? <button type="button" className="icon-btn" title="Editar servicio" onClick={() => void openEdit(row.id)}>✎</button> : null}
                      <button type="button" className="icon-btn" title="Más opciones" onClick={(event) => openMenu(event, row.id)}>•••</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {menu && menuService ? createPortal(
        <div className="catalog-menu" style={{ top: menu.top, left: menu.left }} onClick={(event) => event.stopPropagation()}>
          <button type="button" onClick={() => { setDetail(menuService); setMenu(null) }}>Ver</button>
          {canManage && menuService.status === 'ACTIVE' ? <button type="button" onClick={() => { setConfirm({ kind: 'deactivate', service: menuService }); setMenu(null) }}>Desactivar servicio</button> : null}
          {canManage && menuService.status === 'INACTIVE' ? <button type="button" onClick={() => { setConfirm({ kind: 'activate', service: menuService }); setMenu(null) }}>Activar servicio</button> : null}
          {canManage && menuService.status === 'INACTIVE' ? <button type="button" className="danger" onClick={() => { setConfirm({ kind: 'delete', service: menuService }); setMenu(null) }}>Eliminar servicio</button> : null}
        </div>,
        document.body,
      ) : null}

      {detail ? createPortal(
        <div className="catalog-drawer-back" onClick={() => setDetail(null)}>
          <aside className="catalog-drawer" onClick={(event) => event.stopPropagation()}>
            <header>
              <div>
                <div className="eyebrow">DETALLE DEL CATÁLOGO</div>
                <h2>{detail.name}</h2>
                <p>{detail.description || 'Sin descripción registrada.'}</p>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className={`status ${detail.status === 'ACTIVE' ? 'active' : 'inactive'}`}>{detail.status === 'ACTIVE' ? 'Activo' : 'Inactivo'}</span>
                <button type="button" className="close" onClick={() => setDetail(null)}>×</button>
              </div>
            </header>
            <div className="body">
              <section className="catalog-section">
                <h4>Información general</h4>
                <div className="catalog-detail-grid">
                  <div><span>Código interno</span><b>{detail.code}</b></div>
                  <div><span>Empresa responsable</span><b>{detail.companyName || 'No especificado'}</b></div>
                  <div><span>Categoría</span><b>{detail.category}</b></div>
                  <div><span>Segmentos atendidos</span><b>{segmentLabel(detail.segments)}</b></div>
                  <div><span>Estado</span><b>{detail.status === 'ACTIVE' ? 'Activo' : 'Inactivo'}</b></div>
                  <div><span>Creación / actualización</span><b>{formatDate(detail.createdAt)} · {formatDate(detail.updatedAt)}</b></div>
                </div>
              </section>
              <section className="catalog-section">
                <h4>Tipos / planes configurados ({detail.plans.length})</h4>
                {detail.plans.length === 0 ? <p>No hay tipos o planes registrados.</p> : detail.plans.map((plan) => (
                  <div className="catalog-plan-detail" key={plan.id ?? plan.name}>
                    <div className="catalog-plan-detail-head">
                      <b>{plan.name}</b>
                      <span className={`status ${plan.status === 'ACTIVE' ? 'active' : 'inactive'}`}>{plan.status === 'ACTIVE' ? 'Activo' : 'Inactivo'}</span>
                    </div>
                    <div className="catalog-plan-detail-grid">
                      <div><span>Capacidad / velocidad</span><b>{plan.capacity || 'No especificado'}</b></div>
                      <div><span>Unidad</span><b>{plan.capacityUnit || 'No especificado'}</b></div>
                      <div><span>Segmento</span><b>{segmentName(plan.segment)}</b></div>
                      <div><span>Tecnología</span><b>{plan.technology || 'No especificado'}</b></div>
                      <div><span>Precio de instalación</span><b>{money(plan.installationPrice, plan.currency)}</b></div>
                      <div><span>Renta mensual</span><b>{money(plan.recurringPrice, plan.currency)}</b></div>
                      <div><span>Moneda</span><b>{plan.currency}</b></div>
                      <div><span>Periodicidad</span><b>{periodLabel(plan.billingPeriod)}</b></div>
                      <div><span>Descripción</span><b>{plan.description || 'No especificado'}</b></div>
                    </div>
                  </div>
                ))}
              </section>
              <section className="catalog-section">
                <h4>Resumen de configuración</h4>
                <div className="catalog-detail-grid">
                  <div><span>Tipos activos</span><b>{detail.plans.filter((plan) => plan.status === 'ACTIVE').length}</b></div>
                  <div><span>Tipos inactivos</span><b>{detail.plans.filter((plan) => plan.status !== 'ACTIVE').length}</b></div>
                  <div><span>Segmentos configurados</span><b>{segmentLabel(detail.segments)}</b></div>
                  <div><span>Disponibilidad comercial</span><b>{detail.status === 'ACTIVE' ? 'Disponible para nuevas contrataciones' : 'No disponible para nuevas contrataciones'}</b></div>
                </div>
              </section>
            </div>
            <footer className="foot">
              <button type="button" className="btn" onClick={() => setDetail(null)}>Cerrar</button>
              {canManage ? <button type="button" className="btn primary" onClick={() => void openEdit(detail.id)}>Editar servicio</button> : null}
            </footer>
          </aside>
        </div>,
        document.body,
      ) : null}

      {formOpen ? createPortal(
        <div className="catalog-modal-back" onClick={requestCloseForm}>
          <form className="catalog-modal" onClick={(event) => event.stopPropagation()} onSubmit={(event) => void save(event)}>
            <header>
              <div>
                <div className="eyebrow">CATÁLOGO COMERCIAL</div>
                <h2>{editingId ? 'Editar servicio' : 'Registrar nuevo servicio'}</h2>
                <p>Define la empresa responsable, los datos del servicio y sus tipos o planes.</p>
              </div>
              <button type="button" className="close" onClick={requestCloseForm}>×</button>
            </header>
            <div className="body">
              <div className="catalog-grid">
                <label className="catalog-field">Empresa responsable
                  <select value={form.companyId} disabled={Boolean(editingId)} onChange={(event) => patchForm({ companyId: event.target.value })}>
                    <option value="">Seleccionar empresa</option>
                    {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
                  </select>
                  {fieldErrors.companyId ? <small>{fieldErrors.companyId}</small> : null}
                </label>
                <label className="catalog-field">Nombre del servicio
                  <input value={form.name} onChange={(event) => patchForm({ name: event.target.value })} placeholder="Ej. Internet" />
                  {fieldErrors.name ? <small>{fieldErrors.name}</small> : null}
                </label>
                <label className="catalog-field">Categoría
                  <select value={form.category} onChange={(event) => {
                    const next = event.target.value
                    patchForm({ category: next, plans: form.plans.map((plan) => ({ ...plan, capacityUnit: unitsFor(next)[0] ?? 'No aplica' })) })
                  }}>
                    {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label className="catalog-field">Estado
                  <select value={form.status} onChange={(event) => patchForm({ status: event.target.value as 'ACTIVE' | 'INACTIVE' })}>
                    <option value="ACTIVE">Activo</option>
                    <option value="INACTIVE">Inactivo</option>
                  </select>
                </label>
                <label className="catalog-field full">Descripción
                  <textarea value={form.description} onChange={(event) => patchForm({ description: event.target.value })} />
                </label>
              </div>
              <div className="catalog-plan-head" style={{ marginTop: 16 }}>
                <b>Tipos / planes del servicio</b>
                <button type="button" className="btn" onClick={() => patchForm({ plans: [...form.plans, { ...BLANK_PLAN, capacityUnit: unitsFor(form.category)[0] ?? 'No aplica' }] })}>＋ Agregar tipo / plan</button>
              </div>
              {fieldErrors.plans ? <small>{fieldErrors.plans}</small> : null}
              <div className="catalog-plans">
                {form.plans.map((plan, index) => (
                  <div className="catalog-plan" key={plan.id ?? `new-${index}`}>
                    <div className="catalog-plan-head">
                      <button type="button" className="btn" onClick={() => patchPlan(index, { collapsed: !plan.collapsed })}>{plan.collapsed ? 'Expandir' : 'Contraer'} · Tipo {index + 1}</button>
                      {form.plans.length > 1 ? <button type="button" className="icon-btn" onClick={() => patchForm({ plans: form.plans.filter((_, planIndex) => planIndex !== index) })}>×</button> : null}
                    </div>
                    {plan.collapsed ? null : (
                      <div className="catalog-plan-grid">
                        <label className="catalog-field">Nombre del tipo / plan<input value={plan.name} onChange={(event) => patchPlan(index, { name: event.target.value })} />{fieldErrors[`plan-${index}-name`] ? <small>{fieldErrors[`plan-${index}-name`]}</small> : null}</label>
                        <label className="catalog-field">Segmento
                          <select value={plan.segment} onChange={(event) => patchPlan(index, { segment: event.target.value as Segment })}>
                            <option value="DOMESTIC">Doméstico</option>
                            <option value="CORPORATE">Corporativo</option>
                            <option value="BOTH">Ambos</option>
                          </select>
                        </label>
                        <label className="catalog-field">Capacidad / velocidad<input value={plan.capacity} onChange={(event) => patchPlan(index, { capacity: event.target.value.replace(/[^\d.]/g, '') })} />{fieldErrors[`plan-${index}-capacity`] ? <small>{fieldErrors[`plan-${index}-capacity`]}</small> : null}</label>
                        <label className="catalog-field">Unidad
                          <select value={plan.capacityUnit} onChange={(event) => patchPlan(index, { capacityUnit: event.target.value })}>
                            {unitsFor(form.category).map((item) => <option key={item} value={item}>{item}</option>)}
                          </select>
                        </label>
                        <label className="catalog-field">Tecnología<input value={plan.technology} onChange={(event) => patchPlan(index, { technology: event.target.value })} />{fieldErrors[`plan-${index}-tech`] ? <small>{fieldErrors[`plan-${index}-tech`]}</small> : null}</label>
                        <label className="catalog-field">Precio de instalación<input value={plan.installationPrice} onChange={(event) => patchPlan(index, { installationPrice: event.target.value })} />{fieldErrors[`plan-${index}-install`] ? <small>{fieldErrors[`plan-${index}-install`]}</small> : null}</label>
                        <label className="catalog-field">Renta mensual<input value={plan.recurringPrice} onChange={(event) => patchPlan(index, { recurringPrice: event.target.value })} />{fieldErrors[`plan-${index}-rent`] ? <small>{fieldErrors[`plan-${index}-rent`]}</small> : null}</label>
                        <label className="catalog-field">Moneda
                          <select value={plan.currency} onChange={(event) => patchPlan(index, { currency: event.target.value as 'PEN' | 'USD' })}>
                            <option value="PEN">PEN</option>
                            <option value="USD">USD</option>
                          </select>
                        </label>
                        <label className="catalog-field">Periodicidad
                          <select value={plan.billingPeriod} onChange={(event) => patchPlan(index, { billingPeriod: event.target.value as Period })}>
                            <option value="MONTHLY">Mensual</option>
                            <option value="WEEKLY">Semanal</option>
                            <option value="YEARLY">Anual</option>
                            <option value="ONE_TIME">Pago único</option>
                          </select>
                        </label>
                        <label className="catalog-field">Estado
                          <select value={plan.status} onChange={(event) => patchPlan(index, { status: event.target.value as 'ACTIVE' | 'INACTIVE' })}>
                            <option value="ACTIVE">Activo</option>
                            <option value="INACTIVE">Inactivo</option>
                          </select>
                        </label>
                        <label className="catalog-field full">Descripción / características<input value={plan.description} onChange={(event) => patchPlan(index, { description: event.target.value })} /></label>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <footer className="foot">
              <button type="button" className="btn" onClick={requestCloseForm}>Cancelar</button>
              <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar servicio'}</button>
            </footer>
          </form>
        </div>,
        document.body,
      ) : null}

      {confirm ? createPortal(
        <div className="catalog-confirm" onClick={() => { if (!busy) setConfirm(null) }}>
          <div className="catalog-confirm-dialog" role="dialog" aria-modal="true" ref={confirmRef} onClick={(event) => event.stopPropagation()} onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => { if (event.key === 'Escape' && !busy) setConfirm(null) }}>
            <div className="catalog-confirm-icon">{confirm.kind === 'delete' ? '×' : '!'}</div>
            <h3>{confirmTitle(confirm.kind)}</h3>
            <p>{confirmText(confirm)}</p>
            <div className="catalog-confirm-actions">
              <button type="button" className="btn" disabled={busy} onClick={() => setConfirm(null)}>Cancelar</button>
              <button type="button" className="btn primary" disabled={busy} onClick={() => void runConfirm()}>{busy ? 'Procesando…' : confirmAction(confirm.kind)}</button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}

      {toast ? createPortal(<div className="catalog-toast" role="status">{toast}</div>, document.body) : null}
    </Workspace>
  )
}

function unitsFor(category: string): string[] {
  return UNITS[category] ?? UNITS.Otros ?? ['No aplica']
}

function Stat({ label, value, note, icon }: { label: string; value?: number; note: string; icon: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value ?? '—'}</div>
      <div className="stat-note">{note}</div>
      <div className="stat-icon">{icon}</div>
    </div>
  )
}

function iconFor(category: string) {
  if (category === 'Televisión') return '▣'
  if (category === 'Telefonía') return '☎'
  if (category === 'Paquete combinado') return '◈'
  return '⌁'
}

function segmentName(value: string) {
  if (value === 'DOMESTIC') return 'Doméstico'
  if (value === 'CORPORATE') return 'Corporativo'
  return 'Ambos'
}

function segmentLabel(values: string[]) {
  const labels = [...new Set(values.map(segmentName))]
  if (labels.length === 0) return 'No especificado'
  if (labels.includes('Ambos') || (labels.includes('Doméstico') && labels.includes('Corporativo'))) return 'Doméstico y corporativo'
  return labels.join(' y ')
}

function periodLabel(value: string) {
  if (value === 'WEEKLY') return 'Semanal'
  if (value === 'YEARLY') return 'Anual'
  if (value === 'ONE_TIME') return 'Pago único'
  return 'Mensual'
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'No especificado' : date.toLocaleDateString('es-PE')
}

function money(value: string | null | undefined, currency: string) {
  if (!value) return 'No especificado'
  return `${currency === 'USD' ? 'US$' : 'S/'} ${value}`
}

function confirmTitle(kind: 'activate' | 'deactivate' | 'delete' | 'leave') {
  if (kind === 'deactivate') return '¿Desactivar este servicio?'
  if (kind === 'activate') return '¿Activar este servicio?'
  if (kind === 'delete') return '¿Eliminar este servicio?'
  return '¿Salir sin guardar?'
}

function confirmText(confirm: { kind: 'activate' | 'deactivate' | 'delete' | 'leave'; service?: CatalogService }) {
  const name = confirm.service?.name ?? 'este servicio'
  if (confirm.kind === 'deactivate') return `El servicio ${name} dejará de estar disponible para nuevas contrataciones. Los clientes que ya lo tienen contratado no serán modificados.`
  if (confirm.kind === 'activate') return `El servicio ${name} volverá a estar disponible para nuevas contrataciones.`
  if (confirm.kind === 'delete') return `Se eliminará ${name} del catálogo. Esta acción solo puede realizarse si no existen clientes, contratos ni registros asociados.`
  return 'Hay cambios sin guardar. Si sale ahora, se perderán.'
}

function confirmAction(kind: 'activate' | 'deactivate' | 'delete' | 'leave') {
  if (kind === 'deactivate') return 'Desactivar servicio'
  if (kind === 'activate') return 'Activar servicio'
  if (kind === 'delete') return 'Eliminar servicio'
  return 'Salir'
}
