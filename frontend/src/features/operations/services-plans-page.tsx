import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './catalog-page.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type Segment = 'DOMESTIC' | 'CORPORATE' | 'BOTH' | 'OTHER'
type Period = 'MONTHLY' | 'WEEKLY' | 'YEARLY' | 'ONE_TIME'

interface CatalogPlan {
  id?: string
  code?: string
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
  Televisión: ['Canales', 'Dispositivos', 'No aplica'],
  Telefonía: ['Líneas', 'Minutos', 'No aplica'],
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
  const canDelete = session?.permissions.includes('services.delete') ?? false
  const companies = session?.companies ?? []
  const [summary, setSummary] = useState<Summary | null>(null)
  const [rows, setRows] = useState<CatalogService[]>([])
  const [categories, setCategories] = useState<string[]>(CATEGORIES)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [pageCount, setPageCount] = useState(1)
  const [ready, setReady] = useState(false)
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
    params.set('page', String(page))
    params.set('pageSize', '9')
    const [listBody, summaryBody] = await Promise.all([
      apiClient.getJson(`/api/v1/catalog/services?${params}`),
      apiClient.getJson('/api/v1/catalog/services/summary'),
    ])
    const list = listBody as { items?: CatalogService[]; categories?: string[]; total?: number; page?: number; pageCount?: number }
    setRows(Array.isArray(list.items) ? list.items : [])
    setCategories(Array.isArray(list.categories) && list.categories.length > 0 ? list.categories : CATEGORIES)
    setTotal(typeof list.total === 'number' ? list.total : 0)
    setPageCount(typeof list.pageCount === 'number' && list.pageCount > 0 ? list.pageCount : 1)
    if (typeof list.page === 'number' && list.page !== page) setPage(list.page)
    setSummary(summaryBody as Summary)
  }

  useEffect(() => {
    let cancelled = false
    setError(null)
    void
  reload()
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el catálogo.'))
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => { cancelled = true }
  }, [q, status, category, page])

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
      plans: [{ ...BLANK_PLAN, capacityUnit: defaultUnit('Conectividad') }],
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
        plans: (body.plans.length > 0 ? body.plans : []).map((plan) => ({
          ...plan,
          capacity: plan.capacity ?? '',
          capacityUnit: plan.capacityUnit || defaultUnit(body.category),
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
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo abrir el servicio.'))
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
    const names = new Set<string>()
    const rules = planRules(form.category)
    form.plans.forEach((plan, index) => {
      if (!plan.name.trim()) next[`plan-${index}-name`] = 'Indique el nombre del tipo o plan.'
      const key = plan.name.trim().toLocaleLowerCase('es')
      if (key && names.has(key)) next[`plan-${index}-name`] = 'El nombre del tipo o plan no puede repetirse.'
      names.add(key)
      const units = unitsFor(form.category)
      if (rules.capacity || plan.capacity.trim()) {
        if (!plan.capacity.trim() || Number(plan.capacity) <= 0) next[`plan-${index}-capacity`] = 'Indique una capacidad positiva.'
        if (!units.includes(plan.capacityUnit) || plan.capacityUnit === 'No aplica') next[`plan-${index}-unit`] = 'Seleccione una unidad válida.'
      }
      if (rules.technology && !plan.technology.trim()) next[`plan-${index}-tech`] = 'Indique la tecnología.'
      if (rules.description && !plan.description.trim()) next[`plan-${index}-desc`] = 'Indique las características del plan.'
      if (plan.installationPrice.trim() && !/^\d+([.,]\d{1,2})?$/.test(plan.installationPrice.trim())) {
        next[`plan-${index}-install`] = 'El precio de instalación debe ser un monto mayor o igual a 0 con hasta dos decimales.'
      }
      if (!plan.recurringPrice.trim() || !/^\d+([.,]\d{1,2})?$/.test(plan.recurringPrice.trim())) {
        next[`plan-${index}-rent`] = 'Indique la renta mensual con hasta dos decimales.'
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
        installationPrice: (plan.installationPrice.trim() || '0').replace(',', '.'),
        recurringPrice: plan.recurringPrice.trim().replace(',', '.'),
        currency: plan.currency,
        billingPeriod: plan.billingPeriod,
        description: plan.description.trim() || undefined,
        isActive: plan.status === 'ACTIVE',
      })),
    }
    try {
      if (editingId)
  await apiClient.patchJson(`/api/v1/catalog/services/${editingId}`, payload)
      else await apiClient.postJson('/api/v1/catalog/services', payload)
      setFormOpen(false)
      setDirty(false)
      setToast(editingId ? tx('Servicio actualizado.') : tx('Servicio registrado.'))
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar el servicio.'))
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
      if (confirm.kind === 'activate')
  await apiClient.patchJson(`/api/v1/catalog/services/${service.id}/activate`, {})
      if (confirm.kind === 'deactivate')
  await apiClient.patchJson(`/api/v1/catalog/services/${service.id}/deactivate`, {})
      if (confirm.kind === 'delete')
  await apiClient.deleteJson(`/api/v1/catalog/services/${service.id}`)
      setConfirm(null)
      setToast(confirm.kind === 'delete' ? tx('Servicio eliminado del catálogo.') : confirm.kind === 'activate' ? tx('Servicio activado.') : tx('Servicio desactivado.'))
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo completar la acción.'))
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
    <Workspace title={tx('Catálogo de servicios')}>
      <div className="hisp-catalog">
        <div className="page-head">
          <div>
            <div className="eyebrow">{tx('GESTIÓN COMERCIAL')}</div>
            <h1>{tx('Catálogo de servicios')}</h1>
            <p>{tx('Administra los servicios que ofrece cada empresa y configura sus tipos, capacidades y condiciones comerciales.')}</p>
          </div>
          {canManage ? <button type="button" className="btn primary" onClick={openCreate}>{tx('＋ Registrar servicio')}</button> : null}
        </div>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>{tx('Servicios de la empresa')}</h2>
              <p>{tx('Registra cada servicio junto con todos sus tipos o planes, capacidades y condiciones comerciales en un solo formulario.')}</p>
            </div>
            <span className="status active">{tx('Catálogo interno')}</span>
          </div>
          <div className="stats">
            <Stat label={tx('Servicios activos')} value={summary?.activeServices} note="Habilitados para ofrecer a clientes" icon="✓" />
            <Stat label={tx('Tipos configurados')} value={summary?.configuredPlans} note="Modalidades comerciales registradas" icon="▤" />
            <Stat label={tx('Servicios con planes')} value={summary?.servicesWithPlans} note="Servicios con tipos configurados" icon="▦" />
            <Stat label={tx('Servicios inactivos')} value={summary?.inactiveServices} note="No disponibles para nuevas contrataciones" icon="◌" />
          </div>
          <div className="toolbar">
            <div className="search">
              <input value={q} onChange={(event) => { setQ(event.target.value); setPage(1) }} placeholder={tx('Buscar servicio por nombre, código o descripción...')} aria-label={tx('Buscar servicio')} />
            </div>
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }} aria-label={tx('Estado')}>
              <option value="">{tx('Todos')}</option>
              <option value="ACTIVE">{tx('Activos')}</option>
              <option value="INACTIVE">{tx('Inactivos')}</option>
            </select>
            <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1) }} aria-label={tx('Categoría')}>
              <option value="">{tx('Todas')}</option>
              {categories.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <button type="button" className="btn" onClick={() => { setQ(''); setStatus(''); setCategory(''); setPage(1) }}>{tx('Limpiar')}</button>
          </div>
          {error ? (
            <div className="banner" role="alert">
              <span>{error}</span>
              <button type="button" className="btn" onClick={() => {
                setError(null)
                void
  reload()
                  .catch((caught) => setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el catálogo.')))
                  .finally(() => setReady(true))
              }}>{tx('Reintentar')}</button>
            </div>
          ) : null}
          {!ready ? (
            <div className="service-grid" aria-busy="true" aria-label={tx('Cargando servicios')}>
              {Array.from({ length: 6 }, (_, index) => (
                <article key={index} className="service-card service-skel" style={{ animationDelay: `${index * 40}ms` }}>
                  <div className="service-cover" />
                  <div className="service-body">
                    <div className="skel-bar mid" />
                    <div className="skel-bar short" />
                    <div className="service-metrics">
                      <div className="skel-cell" />
                      <div className="skel-cell" />
                      <div className="skel-cell" />
                      <div className="skel-cell" />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : error && rows.length === 0 ? null : rows.length === 0 ? (
            <div className="empty">
              <b>{q.trim() || status || category ? tx('No se encontraron servicios con los filtros seleccionados.') : tx('Sin servicios en el catálogo')}</b>
              <p>{q.trim() || status || category ? tx('Ajuste la búsqueda o limpie los filtros para ver el catálogo completo.') : tx('Registre un servicio para configurar sus tipos o planes.')}</p>
            </div>
          ) : (
            <div className="service-grid">
              {rows.map((row, index) => {
                const description = row.description?.trim() ? row.description : tx('Sin descripción registrada')
                const contractable = availableForContracting(row)
                return (
                <article key={row.id} className="service-card" style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
                  <div className="service-cover">
                    <div className="cover-top">
                      <span className="cover-micro">{tx('Servicio comercial ·')} {row.category}</span>
                      <span className={`cover-status ${row.status === 'ACTIVE' ? '' : 'is-inactive'}`}>
                        <i aria-hidden="true" />
                        {row.status === 'ACTIVE' ? tx('Activo') : tx('Inactivo')}
                      </span>
                    </div>
                    <div className="cover-main">
                      <div className="cover-symbol" aria-hidden="true">{iconFor(row)}</div>
                      <div className="cover-ident">
                        <h3 title={row.name}>{row.name}</h3>
                        <div className="cover-code">{row.code}</div>
                      </div>
                    </div>
                  </div>
                  <div className="service-body">
                    <p className="service-desc" title={description}>{description}</p>
                    <div className="service-metrics">
                      <div className="metric"><span>{tx('Tipos / planes')}</span><strong>{row.planCount > 0 ? `${row.planCount} configurados` : tx('No configurado')}</strong></div>
                      <div className="metric"><span>{tx('Segmentos')}</span><strong>{row.segments.length > 0 ? segmentLabel(row.segments) : tx('No configurado')}</strong></div>
                      <div className="metric"><span>{tx('Característica')}</span><strong>{row.characteristic || tx('No configurado')}</strong></div>
                      <div className="metric"><span>{tx('Última actualización')}</span><strong>{formatDate(row.updatedAt)}</strong></div>
                      <div className="metric wide">
                        <span>{tx('Disponibilidad comercial')}</span>
                        <strong className={contractable ? '' : 'is-off'}>{contractable ? tx('Listo para contratar') : tx('No disponible para nuevas contrataciones')}</strong>
                      </div>
                    </div>
                    <div className="service-footer">
                      <span className="service-category">{catalogLabel(row.category)}</span>
                      <div className="actions">
                        {canManage ? <button type="button" className="icon-btn" title={tx('Editar servicio')} aria-label={tx('Editar {v0}', { v0: row.name })} onClick={() => void
  openEdit(row.id)}>✎</button> : null}
                        <button type="button" className="icon-btn" title={tx('Más opciones')} aria-label={tx('Más opciones de {v0}', { v0: row.name })} onClick={(event) => openMenu(event, row.id)}>•••</button>
                      </div>
                    </div>
                  </div>
                </article>
                )
              })}
            </div>
          )}
          {ready && !error ? (
            <div className="catalog-pagination">
              <span>{total} {total === 1 ? 'servicio' : 'servicios'} {tx('· Página')} {page} de {pageCount}</span>
              <div className="catalog-page-controls">
                <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>{tx('Anterior')}</button>
                <strong>{page}</strong>
                <button type="button" className="btn" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>{tx('Siguiente')}</button>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      {menu && menuService ? createPortal(
        <div className="catalog-menu" style={{ top: menu.top, left: menu.left }} onClick={(event) => event.stopPropagation()}>
          <button type="button" onClick={() => { setDetail(menuService); setMenu(null) }}>{tx('Ver')}</button>
          {canManage && menuService.status === 'ACTIVE' ? <button type="button" onClick={() => { setConfirm({ kind: 'deactivate', service: menuService }); setMenu(null) }}>{tx('Desactivar servicio')}</button> : null}
          {canManage && menuService.status === 'INACTIVE' ? <button type="button" onClick={() => { setConfirm({ kind: 'activate', service: menuService }); setMenu(null) }}>{tx('Activar servicio')}</button> : null}
          {canDelete && menuService.status === 'INACTIVE' ? <button type="button" className="danger" onClick={() => { setConfirm({ kind: 'delete', service: menuService }); setMenu(null) }}>{tx('Eliminar servicio')}</button> : null}
        </div>,
        document.body,
      ) : null}

      {detail ? createPortal(
        <div className="catalog-drawer-back" onClick={() => setDetail(null)}>
          <aside className="catalog-drawer" onClick={(event) => event.stopPropagation()}>
            <header>
              <div>
                <div className="eyebrow">{tx('DETALLE DEL CATÁLOGO')}</div>
                <h2>{detail.name}</h2>
                <p>{detail.description || tx('Sin descripción registrada.')}</p>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className={`status ${detail.status === 'ACTIVE' ? 'active' : 'inactive'}`}>{detail.status === 'ACTIVE' ? tx('Activo') : tx('Inactivo')}</span>
                <button type="button" className="close" onClick={() => setDetail(null)}>×</button>
              </div>
            </header>
            <div className="body">
              <section className="catalog-section">
                <h4>{tx('Información general')}</h4>
                <div className="catalog-detail-grid">
                  <div><span>{tx('Código interno')}</span><b>{detail.code}</b></div>
                  <div><span>{tx('Empresa responsable')}</span><b>{detail.companyName || tx('No especificado')}</b></div>
                  <div><span>{tx('Categoría')}</span><b>{detail.category}</b></div>
                  <div><span>{tx('Segmentos atendidos')}</span><b>{segmentLabel(detail.segments)}</b></div>
                  <div><span>{tx('Estado')}</span><b>{detail.status === 'ACTIVE' ? tx('Activo') : tx('Inactivo')}</b></div>
                  <div><span>{tx('Creación / actualización')}</span><b>{formatDate(detail.createdAt)} · {formatDate(detail.updatedAt)}</b></div>
                </div>
              </section>
              <section className="catalog-section">
                <h4>{tx('Tipos / planes configurados (')}{detail.plans.length})</h4>
                {detail.plans.length === 0 ? <p>{tx('No hay tipos o planes registrados.')}</p> : detail.plans.map((plan) => (
                  <div className="catalog-plan-detail" key={plan.id ?? plan.name}>
                    <div className="catalog-plan-detail-head">
                      <b>{plan.name}</b>
                      <span className={`status ${plan.status === 'ACTIVE' ? 'active' : 'inactive'}`}>{plan.status === 'ACTIVE' ? tx('Activo') : tx('Inactivo')}</span>
                    </div>
                    <div className="catalog-plan-detail-grid">
                      <div><span>{tx('Código del plan')}</span><b>{plan.code || tx('No especificado')}</b></div>
                      <div><span>{tx('Capacidad / velocidad')}</span><b>{plan.capacity || tx('No especificado')}</b></div>
                      <div><span>{tx('Unidad')}</span><b>{plan.capacityUnit || tx('No especificado')}</b></div>
                      <div><span>{tx('Segmento')}</span><b>{segmentName(plan.segment)}</b></div>
                      <div><span>{tx('Tecnología')}</span><b>{plan.technology || tx('No especificado')}</b></div>
                      <div><span>{tx('Precio de instalación')}</span><b>{money(plan.installationPrice, plan.currency)}</b></div>
                      <div><span>{tx('Renta mensual')}</span><b>{money(plan.recurringPrice, plan.currency)}</b></div>
                      <div><span>{tx('Moneda')}</span><b>{plan.currency}</b></div>
                      <div><span>{tx('Periodicidad')}</span><b>{periodLabel(plan.billingPeriod)}</b></div>
                      <div><span>{tx('Descripción')}</span><b>{plan.description || tx('No especificado')}</b></div>
                    </div>
                  </div>
                ))}
              </section>
              <section className="catalog-section">
                <h4>{tx('Resumen de configuración')}</h4>
                <div className="catalog-detail-grid">
                  <div><span>{tx('Tipos activos')}</span><b>{detail.plans.filter((plan) => plan.status === 'ACTIVE').length}</b></div>
                  <div><span>{tx('Tipos inactivos')}</span><b>{detail.plans.filter((plan) => plan.status !== 'ACTIVE').length}</b></div>
                  <div><span>{tx('Segmentos configurados')}</span><b>{segmentLabel(detail.segments)}</b></div>
                  <div><span>{tx('Disponibilidad comercial')}</span><b>{availableForContracting(detail) ? tx('Disponible para nuevas contrataciones') : tx('No disponible para nuevas contrataciones')}</b></div>
                </div>
              </section>
            </div>
            <footer className="foot">
              <button type="button" className="btn" onClick={() => setDetail(null)}>{tx('Cerrar')}</button>
              {canManage ? <button type="button" className="btn primary" onClick={() => void
  openEdit(detail.id)}>{tx('Editar servicio')}</button> : null}
            </footer>
          </aside>
        </div>,
        document.body,
      ) : null}

      {formOpen ? createPortal(
        <div className="catalog-modal-back" onClick={requestCloseForm}>
          <form className="catalog-modal" onClick={(event) => event.stopPropagation()} onSubmit={(event) => void
  save(event)}>
            <header>
              <div>
                <div className="eyebrow">{tx('CATÁLOGO COMERCIAL')}</div>
                <h2>{editingId ? tx('Editar servicio') : tx('Registrar nuevo servicio')}</h2>
                <p>{tx('Define la empresa responsable, los datos del servicio y sus tipos o planes.')}</p>
              </div>
              <button type="button" className="close" onClick={requestCloseForm}>×</button>
            </header>
            <div className="body">
              <div className="catalog-grid">
                <label className="catalog-field">{tx('Empresa responsable')}
                  <select value={form.companyId} disabled={Boolean(editingId)} onChange={(event) => patchForm({ companyId: event.target.value })}>
                    <option value="">{tx('Seleccionar empresa')}</option>
                    {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
                  </select>
                  {fieldErrors.companyId ? <small>{fieldErrors.companyId}</small> : null}
                </label>
                <label className="catalog-field">{tx('Nombre del servicio')}
                  <input value={form.name} onChange={(event) => patchForm({ name: event.target.value })} placeholder={tx('Ej. Internet')} />
                  {fieldErrors.name ? <small>{fieldErrors.name}</small> : null}
                </label>
                <label className="catalog-field">{tx('Categoría')}
                  <select value={form.category} onChange={(event) => {
                    const next = event.target.value
                    patchForm({ category: next, plans: form.plans.map((plan) => ({ ...plan, capacityUnit: defaultUnit(next) })) })
                  }}>
                    {CATEGORIES.map((item) => <option key={item} value={item}>{tx(item)}</option>)}
                  </select>
                </label>
                <label className="catalog-field">{tx('Estado')}
                  <select value={form.status} onChange={(event) => patchForm({ status: event.target.value as 'ACTIVE' | 'INACTIVE' })}>
                    <option value="ACTIVE">{tx('Activo')}</option>
                    <option value="INACTIVE">{tx('Inactivo')}</option>
                  </select>
                </label>
                <label className="catalog-field full">{tx('Descripción')}
                  <textarea value={form.description} onChange={(event) => patchForm({ description: event.target.value })} />
                </label>
              </div>
              <div className="catalog-plan-head" style={{ marginTop: 16 }}>
                <b>{tx('Tipos / planes del servicio')}</b>
                <button type="button" className="btn" onClick={() => patchForm({ plans: [...form.plans, { ...BLANK_PLAN, capacityUnit: defaultUnit(form.category) }] })}>{tx('＋ Agregar tipo / plan')}</button>
              </div>
              {form.plans.length === 0 ? <p>{tx('Este servicio aún no tiene tipos o planes. Puede guardarlo en configuración y completarlos después. No estará disponible para contratación hasta registrar al menos un plan activo.')}</p> : null}
              <div className="catalog-plans">
                {form.plans.map((plan, index) => {
                  const rules = planRules(form.category)
                  return (
                  <div className="catalog-plan" key={plan.id ?? `new-${index}`}>
                    <div className="catalog-plan-head">
                      <button type="button" className="btn" onClick={() => patchPlan(index, { collapsed: !plan.collapsed })}>{plan.collapsed ? tx('Expandir') : tx('Contraer')} {tx('· Tipo')} {index + 1}{plan.code ? ` · ${plan.code}` : ''}</button>
                      <button type="button" className="icon-btn" onClick={() => patchForm({ plans: form.plans.filter((_, planIndex) => planIndex !== index) })}>×</button>
                    </div>
                    {plan.collapsed ? null : (
                      <div className="catalog-plan-grid">
                        <label className="catalog-field">{tx('Nombre del tipo / plan')}<input value={plan.name} onChange={(event) => patchPlan(index, { name: event.target.value })} />{fieldErrors[`plan-${index}-name`] ? <small>{fieldErrors[`plan-${index}-name`]}</small> : null}</label>
                        <label className="catalog-field">{tx('Segmento')}
                          <select value={plan.segment} onChange={(event) => patchPlan(index, { segment: event.target.value as Segment })}>
                            <option value="DOMESTIC">{tx('Residencial')}</option>
                            <option value="CORPORATE">{tx('Empresarial')}</option>
                            <option value="BOTH">{tx('Ambos')}</option>
                            <option value="OTHER">{tx('Otros')}</option>
                          </select>
                        </label>
                        <label className="catalog-field">{tx('Capacidad / velocidad')}{rules.capacity ? '' : tx(' (opcional)')}<input value={plan.capacity} onChange={(event) => patchPlan(index, { capacity: event.target.value.replace(/[^\d.]/g, '') })} />{fieldErrors[`plan-${index}-capacity`] ? <small>{fieldErrors[`plan-${index}-capacity`]}</small> : null}</label>
                        <label className="catalog-field">{tx('Unidad')}
                          <select value={plan.capacityUnit} onChange={(event) => patchPlan(index, { capacityUnit: event.target.value })}>
                            {unitsFor(form.category).map((item) => <option key={item} value={item}>{item}</option>)}
                          </select>
                        </label>
                        <label className="catalog-field">{tx('Tecnología')}{rules.technology ? '' : tx(' (opcional)')}<input value={plan.technology} onChange={(event) => patchPlan(index, { technology: event.target.value })} />{fieldErrors[`plan-${index}-tech`] ? <small>{fieldErrors[`plan-${index}-tech`]}</small> : null}</label>
                        <label className="catalog-field">{tx('Precio de instalación')}<input value={plan.installationPrice} onChange={(event) => patchPlan(index, { installationPrice: event.target.value })} />{fieldErrors[`plan-${index}-install`] ? <small>{fieldErrors[`plan-${index}-install`]}</small> : null}</label>
                        <label className="catalog-field">{tx('Renta mensual')}<input value={plan.recurringPrice} onChange={(event) => patchPlan(index, { recurringPrice: event.target.value })} />{fieldErrors[`plan-${index}-rent`] ? <small>{fieldErrors[`plan-${index}-rent`]}</small> : null}</label>
                        <label className="catalog-field">{tx('Moneda')}
                          <select value={plan.currency} onChange={(event) => patchPlan(index, { currency: event.target.value as 'PEN' | 'USD' })}>
                            <option value="PEN">PEN</option>
                            <option value="USD">USD</option>
                          </select>
                        </label>
                        <label className="catalog-field">{tx('Periodicidad')}
                          <select value={plan.billingPeriod} onChange={(event) => patchPlan(index, { billingPeriod: event.target.value as Period })}>
                            <option value="MONTHLY">{tx('Mensual')}</option>
                            <option value="WEEKLY">{tx('Semanal')}</option>
                            <option value="YEARLY">{tx('Anual')}</option>
                            <option value="ONE_TIME">{tx('Pago único')}</option>
                          </select>
                        </label>
                        <label className="catalog-field">{tx('Estado')}
                          <select value={plan.status} onChange={(event) => patchPlan(index, { status: event.target.value as 'ACTIVE' | 'INACTIVE' })}>
                            <option value="ACTIVE">{tx('Activo')}</option>
                            <option value="INACTIVE">{tx('Inactivo')}</option>
                          </select>
                        </label>
                        <label className="catalog-field full">{tx('Descripción / características')}{rules.description ? '' : tx(' (opcional)')}<input value={plan.description} onChange={(event) => patchPlan(index, { description: event.target.value })} />{fieldErrors[`plan-${index}-desc`] ? <small>{fieldErrors[`plan-${index}-desc`]}</small> : null}</label>
                      </div>
                    )}
                  </div>
                  )
                })}
              </div>
            </div>
            <footer className="foot">
              <button type="button" className="btn" onClick={requestCloseForm}>{tx('Cancelar')}</button>
              <button type="submit" className="btn primary" disabled={busy}>{busy ? tx('Guardando…') : tx('Guardar servicio')}</button>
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
              <button type="button" className="btn" disabled={busy} onClick={() => setConfirm(null)}>{tx('Cancelar')}</button>
              <button type="button" className="btn primary" disabled={busy} onClick={() => void
  runConfirm()}>{busy ? tx('Procesando…') : confirmAction(confirm.kind)}</button>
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
  return UNITS[category] ?? UNITS.Otros ?? [tx('No aplica')]
}

function defaultUnit(category: string): string {
  return planRules(category).capacity ? (unitsFor(category)[0] ?? tx('Mbps')) : tx('No aplica')
}

function availableForContracting(service: CatalogService): boolean {
  if (service.status !== 'ACTIVE')
  return false
  if (service.name.trim().toLocaleLowerCase('es') === 'otro')
  return true
  return service.plans.some((plan) => plan.status === 'ACTIVE')
}

function planRules(category: string) {
  if (category === 'Conectividad' || category === 'Paquete combinado') {
    return { capacity: true, technology: category === 'Conectividad', description: false }
  }
  if (category === 'Televisión')
  return { capacity: false, technology: true, description: true }
  if (category === 'Telefonía')
  return { capacity: false, technology: false, description: true }
  return { capacity: false, technology: false, description: true }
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

function catalogLabel(category: string) {
  if (category === 'Televisión')
  return tx('Catálogo de televisión')
  if (category === 'Telefonía')
  return tx('Catálogo de telefonía')
  if (category === 'Paquete combinado')
  return tx('Catálogo combinado')
  if (category === 'Otros')
  return tx('Catálogo personalizado')
  return tx('Catálogo de {v0}', { v0: category.toLocaleLowerCase('es') })
}

function iconFor(service: CatalogService) {
  const name = service.name.toLocaleLowerCase('es')
  if (name.includes('satelit')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="12" cy="12" r="3" />
        <path d="M5 12a7 7 0 0 1 7-7" />
        <path d="M19 12a7 7 0 0 1-7 7" />
        <path d="M8.5 4.5 6 2" />
        <path d="M15.5 19.5 18 22" />
      </svg>
    )
  }
  if (service.category === 'Televisión') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <rect x="3" y="6" width="18" height="12" rx="2" />
        <path d="M8 21h8" />
        <path d="M12 18v3" />
      </svg>
    )
  }
  if (service.category === 'Telefonía') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M7 3h3l1.5 4-2 1.5a12 12 0 0 0 6 6L17 13l4 1.5V18a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" />
      </svg>
    )
  }
  if (service.category === 'Paquete combinado') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <rect x="3" y="4" width="8" height="7" rx="1.5" />
        <rect x="13" y="4" width="8" height="7" rx="1.5" />
        <rect x="8" y="13" width="8" height="7" rx="1.5" />
      </svg>
    )
  }
  if (service.category === 'Otros') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M12 3v18" />
        <path d="M3 12h18" />
        <circle cx="12" cy="12" r="8" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="2.2" />
      <path d="M7.5 8.5a6.5 6.5 0 0 1 9 0" />
      <path d="M5 6a10 10 0 0 1 14 0" />
      <path d="M7.5 15.5a6.5 6.5 0 0 0 9 0" />
    </svg>
  )
}

function segmentName(value: string) {
  if (value === 'DOMESTIC')
  return tx('Residencial')
  if (value === 'CORPORATE')
  return tx('Empresarial')
  if (value === 'OTHER')
  return tx('Otros')
  return tx('Ambos')
}

function segmentLabel(values: string[]) {
  const labels = [...new Set(values.map(segmentName))]
  if (labels.length === 0)
  return tx('No especificado')
  if (labels.includes('Ambos') || (labels.includes('Residencial') && labels.includes('Empresarial')))
  return tx('Residencial y empresarial')
  return labels.join(' y ')
}

function periodLabel(value: string) {
  if (value === 'WEEKLY')
  return tx('Semanal')
  if (value === 'YEARLY')
  return tx('Anual')
  if (value === 'ONE_TIME')
  return tx('Pago único')
  return tx('Mensual')
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? tx('No especificado') : date.toLocaleDateString('es-PE')
}

function money(value: string | null | undefined, currency: string) {
  if (!value)
  return tx('No especificado')
  return `${currency === 'USD' ? tx('US$') : 'S/'} ${value}`
}

function confirmTitle(kind: 'activate' | 'deactivate' | 'delete' | 'leave') {
  if (kind === 'deactivate')
  return tx('¿Desactivar este servicio?')
  if (kind === 'activate')
  return tx('¿Activar este servicio?')
  if (kind === 'delete')
  return tx('¿Eliminar este servicio?')
  return tx('¿Salir sin guardar?')
}

function confirmText(confirm: { kind: 'activate' | 'deactivate' | 'delete' | 'leave'; service?: CatalogService }) {
  const name = confirm.service?.name ?? 'este servicio'
  if (confirm.kind === 'deactivate')
  return tx('El servicio {v0} dejará de estar disponible para nuevas contrataciones. Los clientes que ya lo tienen contratado no serán modificados.', { v0: name })
  if (confirm.kind === 'activate')
  return tx('El servicio {v0} volverá a estar disponible para nuevas contrataciones.', { v0: name })
  if (confirm.kind === 'delete')
  return tx('Se eliminará {v0} del catálogo. Esta acción solo puede realizarse si no existen clientes, contratos ni registros asociados.', { v0: name })
  return tx('Hay cambios sin guardar. Si sale ahora, se perderán.')
}

function confirmAction(kind: 'activate' | 'deactivate' | 'delete' | 'leave') {
  if (kind === 'deactivate')
  return tx('Desactivar servicio')
  if (kind === 'activate')
  return tx('Activar servicio')
  if (kind === 'delete')
  return tx('Eliminar servicio')
  return tx('Salir')
}
