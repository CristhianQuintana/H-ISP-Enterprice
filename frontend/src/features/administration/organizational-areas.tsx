import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import './organizational-areas.css'
import { tx } from '../../shared/i18n/i18n.tsx'

const BASE = '/api/v1/organizational-areas'
const PAGE_SIZE = 12

type Status = 'ACTIVE' | 'INACTIVE'
export type AreaSummary = { total: number; active: number; linkedCompanies: number; companies: number; canManage: boolean }
type Option = { id: string; label: string; subtitle: string | null; companyId?: string; companyName?: string; isActive?: boolean }
type Usage = { employees: number; activities: number; byCompany: { companyId: string; employees: number; activities: number }[] }
type Area = {
  id: string
  name: string
  description: string | null
  status: Status
  companies: Option[]
  responsible: Option | null
  responsibleRestricted: boolean
  canManage: boolean
  hasCover?: boolean
  coverUpdatedAt?: string | null
  usage?: Usage
}
type Listing = { items: Area[]; total: number; page: number; limit: number }
type SearchResult = { items: Option[]; total: number; page: number; hasMore: boolean }
type FieldName = 'name' | 'description' | 'responsible' | 'companies' | 'status' | 'cover'
const COVER_LIMIT = 5 * 1024 * 1024
const COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp']
type Errors = Partial<Record<FieldName, string>>

export function areaError(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback
}

export function CompanyTabs({ tab, companies, areas, onChange, canViewAreas }: {
  tab: 'companies' | 'areas'
  companies: number | null
  areas: number | null
  onChange: (tab: 'companies' | 'areas') => void
  canViewAreas: boolean
}) {
  const tabs: ('companies' | 'areas')[] = canViewAreas ? ['companies', 'areas'] : ['companies']
  function keys(event: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const index = tabs.indexOf(tab)
    const next = event.key === 'Home' ? tabs[0]
      : event.key === 'End' ? tabs[tabs.length - 1]
        : tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]
    if (next) {
      onChange(next)
      document.getElementById(`companies-tab-${next}`)?.focus()
    }
  }
  return (
    <div className="hisp-areas ha-tabs" role="tablist" aria-label={tx('Empresas y áreas')}>
      {tabs.map((item) => {
        const count = item === 'companies' ? companies : areas
        return (
          <button
            key={item}
            id={`companies-tab-${item}`}
            type="button"
            role="tab"
            aria-selected={tab === item}
            aria-controls={`companies-panel-${item}`}
            tabIndex={tab === item ? 0 : -1}
            className={`ha-tab${tab === item ? ' ha-active' : ''}`}
            onClick={() => onChange(item)}
            onKeyDown={keys}
          >
            {item === 'companies' ? tx('Gestionar empresas') : tx('Gestionar áreas')}
            <span className="ha-tab-count" aria-label={count === null ? tx('Contador no disponible') : `${count} registros`}>{count ?? '—'}</span>
          </button>
        )
      })}
    </div>
  )
}

export function OrganizationalAreas({ summary, summaryLoading, summaryError, onRefreshSummary, canManage }: {
  summary: AreaSummary | null
  summaryLoading: boolean
  summaryError: string | null
  onRefreshSummary: () => void
  canManage: boolean
}) {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [company, setCompany] = useState<Option | null>(null)
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<Listing | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const [editor, setEditor] = useState<{ area: Area | null } | null>(null)
  const [opening, setOpening] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<Area | null>(null)
  const [changing, setChanging] = useState(false)
  const [changeError, setChangeError] = useState<string | null>(null)
  const changeLock = useRef(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(query.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) })
    if (search) params.set('search', search)
    if (company) params.set('companyId', company.id)
    if (status) params.set('status', status)
    setLoading(true)
    setError(null)
    void
  apiClient.getJson(`${BASE}?${params}`).then((body) => {
      if (!active) return
      const result = body as Listing
      setData(result)
      if (result.page !== page) setPage(result.page)
    }).catch((caught: unknown) => {
      if (active) setError(areaError(caught, 'No se pudo cargar el directorio de áreas. Revise su conexión.'))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [page, search, company, status, reload])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 3500)
    return () => window.clearTimeout(timer)
  }, [notice])

  function refresh(message: string) {
    setNotice(message)
    setReload((value) => value + 1)
    onRefreshSummary()
  }

  function clearFilters() {
    setQuery('')
    setSearch('')
    setCompany(null)
    setStatus('')
    setPage(1)
  }

  async function openDetail(area: Area, action: 'edit' | 'status') {
    if (opening) return
    setOpening(area.id)
    setError(null)
    try {
      const detail = await apiClient.getJson(`${BASE}/${area.id}`) as Area
      if (!mounted.current) return
      if (!detail.canManage) {
        setError(tx('No tiene permiso para administrar esta área.'))
        setReload((value) => value + 1)
        return
      }
      if (action === 'edit') setEditor({ area: detail })
      else {
        setChangeError(null)
        setConfirmation(detail)
      }
    } catch (caught) {
      if (mounted.current) setError(areaError(caught, 'No se pudo obtener el detalle del área.'))
    } finally {
      if (mounted.current) setOpening(null)
    }
  }

  async function changeStatus() {
    if (!confirmation || changeLock.current) return
    changeLock.current = true
    setChanging(true)
    setChangeError(null)
    const next: Status = confirmation.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    try {
      await apiClient.patchJson(`${BASE}/${confirmation.id}/status`, { status: next, acknowledgeUsage: true })
      setConfirmation(null)
      refresh(next === 'ACTIVE' ? tx('El área se activó.') : tx('El área se desactivó.'))
    } catch (caught) {
      setChangeError(areaError(caught, 'No se pudo cambiar el estado del área.'))
    } finally {
      changeLock.current = false
      setChanging(false)
    }
  }

  const filtering = Boolean(search || company || status)
  const writable = canManage && (summary?.canManage ?? false)
  const items = data?.items ?? []
  const total = data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="hisp-areas ha-view">
      <div className="ha-metrics" aria-busy={summaryLoading}>
        {summaryLoading && !summary ? (
          <>
            <span className="ha-sr" role="status">{tx('Cargando indicadores de áreas…')}</span>
            {[0, 1, 2].map((index) => <div key={index} className="ha-metric ha-skeleton" aria-hidden="true" />)}
          </>
        ) : summary ? (
          <>
            <Metric label={tx('Áreas registradas')} value={summary.total} note="Unidades organizacionales configuradas" meta="ESTRUCTURA ORGANIZACIONAL" icon={<Icon name="grid" />} />
            <Metric label={tx('Áreas activas')} value={summary.active} note="Disponibles para asignación de personal" meta="DISPONIBLES PARA OPERAR" icon={<Icon name="check" />} />
            <Metric label={tx('Empresas vinculadas')} value={summary.linkedCompanies} note="Empresas que comparten estructura organizacional" meta="ALCANCE MULTIEMPRESA" icon={<Icon name="building" />} />
          </>
        ) : (
          <div className="ha-error ha-metrics-error" role="alert">
            {summaryError ?? tx('No se pudieron cargar los indicadores.')}
            <button type="button" className="ha-btn ha-light" onClick={onRefreshSummary}>{tx('Reintentar')}</button>
          </div>
        )}
      </div>
      {summary && summaryError ? <div className="ha-error" role="alert">{summaryError}<button type="button" className="ha-btn ha-light" onClick={onRefreshSummary}>{tx('Reintentar')}</button></div> : null}

      <section className="ha-panel" aria-labelledby="areas-directory-title">
        <div className="ha-panel-head">
          <div>
            <h3 id="areas-directory-title">{tx('Directorio de áreas')}</h3>
            <p>{tx('Organiza las áreas de trabajo y define en qué empresas tienen alcance.')}</p>
          </div>
          {writable ? <button type="button" className="ha-btn" onClick={() => setEditor({ area: null })}>{tx('＋ Crear área')}</button> : null}
        </div>
        <div className="ha-toolbar">
          <div className="ha-filter ha-search-filter">
            <label htmlFor="areas-search">{tx('Buscar área')}</label>
            <input id="areas-search" type="search" value={query} maxLength={200} onChange={(event) => setQuery(event.target.value)} placeholder={tx('Buscar área por nombre o descripción...')} />
          </div>
          <div className="ha-filter ha-company-filter">
            <label htmlFor="areas-company-filter">{tx('Empresa')}</label>
            <RemotePicker
              id="areas-company-filter"
              kind="companies"
              purpose="filter"
              placeholder={tx('Todas las empresas')}
              filterValue={company}
              onSelect={(option) => { setCompany(option); setPage(1) }}
              onClear={() => { setCompany(null); setPage(1) }}
            />
          </div>
          <div className="ha-filter ha-status-filter">
            <label htmlFor="areas-status-filter">{tx('Estado')}</label>
            <select id="areas-status-filter" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
              <option value="">{tx('Todos los estados')}</option>
              <option value="ACTIVE">{tx('Activa')}</option>
              <option value="INACTIVE">{tx('Inactiva')}</option>
            </select>
          </div>
        </div>

        {error ? (
          <div className="ha-error ha-panel-error" role="alert">
            <span>{error}</span>
            <button type="button" className="ha-btn ha-light" onClick={() => { setReload((value) => value + 1); onRefreshSummary() }}>{tx('Reintentar')}</button>
          </div>
        ) : null}
        {opening ? <p className="ha-inline-loading" role="status">{tx('Cargando detalle del área…')}</p> : null}

        {loading ? (
          <div className="ha-grid" role="status" aria-label={tx('Cargando áreas')}>
            <span className="ha-sr">{tx('Cargando áreas…')}</span>
            {[0, 1, 2].map((index) => <div key={index} className="ha-card ha-skeleton" aria-hidden="true" />)}
          </div>
        ) : error && !data ? null : items.length === 0 ? (
          <div className="ha-empty">
            <span className="ha-area-icon"><Icon name="grid" /></span>
            <strong>{filtering ? tx('No se encontraron áreas con los criterios seleccionados') : tx('Aún no hay áreas registradas')}</strong>
            <p>{filtering ? tx('Prueba con otra búsqueda o cambia los filtros.') : tx('Las áreas que registres aparecerán en este directorio.')}</p>
            {filtering ? <button type="button" className="ha-btn ha-light" onClick={clearFilters}>{tx('Limpiar filtros')}</button>
              : writable ? <button type="button" className="ha-btn" onClick={() => setEditor({ area: null })}>{tx('＋ Crear área')}</button> : null}
          </div>
        ) : (
          <div className="ha-grid">
            {items.map((area) => (
              <article className="ha-card" key={area.id}>
                <div className="ha-card-top">
                  <span className="ha-area-icon"><Icon name={areaIcon(area.name)} /></span>
                  <span className={`ha-status${area.status === 'INACTIVE' ? ' ha-off' : ''}`}>{area.status === 'ACTIVE' ? tx('Activa') : tx('Inactiva')}</span>
                </div>
                <h4 title={area.name}>{area.name}</h4>
                <p className="ha-description" title={area.description || undefined}>{area.description || tx('Sin descripción registrada.')}</p>
                <div className="ha-company-block">
                  <div className="ha-company-label">{tx('Empresas vinculadas ·')} {area.companies.length}</div>
                  <div className="ha-chips">
                    {area.companies.map((item) => <span className="ha-chip" key={item.id}>{item.label}</span>)}
                  </div>
                </div>
                <div className="ha-responsible">
                  <span className="ha-avatar" aria-hidden="true">{area.responsible ? initials(area.responsible.label) : '—'}</span>
                  <span className="ha-responsible-text">
                    <span>{area.responsible?.label ?? (area.responsibleRestricted ? tx('Responsable de otra empresa') : tx('Sin responsable asignado'))}</span>
                    <small>{tx('Responsable')}</small>
                  </span>
                </div>
                <div className="ha-card-foot">
                  <span><b>{area.companies.length}</b>{area.companies.length === 1 ? 'empresa vinculada' : 'empresas vinculadas'}</span>
                  {writable && area.canManage ? (
                    <div className="ha-actions">
                      <button type="button" className="ha-icon-btn" title={tx('Editar')} aria-label={tx('Editar {v0}', { v0: area.name })} disabled={Boolean(opening)} onClick={() => void
  openDetail(area, 'edit')}><Icon name="edit" /></button>
                      <button type="button" className="ha-icon-btn" title={area.status === 'ACTIVE' ? tx('Desactivar') : tx('Activar')} aria-label={`${area.status === 'ACTIVE' ? tx('Desactivar') : tx('Activar')} ${area.name}`} disabled={Boolean(opening)} onClick={() => void
  openDetail(area, 'status')}><Icon name={area.status === 'ACTIVE' ? 'power' : 'check'} /></button>
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="ha-footer">
          <span aria-live="polite">{loading ? tx('Cargando áreas…') : tx('Mostrando {v0} de {v1} {v2}', { v0: items.length, v1: total, v2: total === 1 ? 'área' : 'áreas' })}</span>
          {pages > 1 ? (
            <nav className="ha-pagination" aria-label={tx('Paginación de áreas')}>
              <button type="button" className="ha-btn ha-light" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>{tx('Anterior')}</button>
              <span>{tx('Página')} {page} de {pages}</span>
              <button type="button" className="ha-btn ha-light" disabled={loading || page >= pages} onClick={() => setPage((value) => value + 1)}>{tx('Siguiente')}</button>
            </nav>
          ) : null}
        </div>
      </section>

      {editor ? (
        <AreaEditor
          area={editor.area}
          onClose={() => setEditor(null)}
          onSaved={(message) => { setEditor(null); refresh(message) }}
        />
      ) : null}
      {confirmation ? (
        <ConfirmStatus
          area={confirmation}
          next={confirmation.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'}
          busy={changing}
          error={changeError}
          onCancel={() => { if (!changeLock.current) setConfirmation(null) }}
          onConfirm={() => void
  changeStatus()}
        />
      ) : null}
      {notice ? createPortal(<div className="hisp-areas ha-toast" role="status">{notice}</div>, document.body) : null}
    </div>
  )
}

function AreaEditor({ area, onClose, onSaved }: { area: Area | null; onClose: () => void; onSaved: (message: string) => void }) {
  const [name, setName] = useState(area?.name ?? '')
  const [description, setDescription] = useState(area?.description ?? '')
  const [companies, setCompanies] = useState<Option[]>(area?.companies ?? [])
  const [responsible, setResponsible] = useState<Option | null>(area?.responsible ?? null)
  const [status, setStatus] = useState<Status>(area?.status ?? 'ACTIVE')
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [coverPreview, setCoverPreview] = useState<string | null>(null)
  const [removeCover, setRemoveCover] = useState(false)
  const [coverError, setCoverError] = useState<string | null>(null)
  const coverInput = useRef<HTMLInputElement>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const lock = useRef(false)
  const id = useId()

  const close = () => { if (!lock.current) onClose() }
  const dialog = useDialog(close, !confirming)

  useEffect(() => {
    if (!area?.hasCover || !area.id || coverFile || removeCover) return
    let active = true
    let objectUrl = ''
    void
  apiClient.getBlob(`${BASE}/${area.id}/cover?v=${encodeURIComponent(area.coverUpdatedAt ?? '')}`).then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      if (active) setCoverPreview(objectUrl)
    }).catch(() => undefined)
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [area?.coverUpdatedAt, area?.hasCover, area?.id, coverFile, removeCover])

  useEffect(() => {
    return () => { if (coverPreview && coverFile) URL.revokeObjectURL(coverPreview) }
  }, [coverFile, coverPreview])

  function applyCover(file: File | undefined) {
    if (!file) return
    const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
    if (!COVER_TYPES.includes(file.type) || !['jpg', 'jpeg', 'png', 'webp'].includes(extension)) {
      setCoverError('La imagen debe ser JPG, JPEG, PNG o WEBP.')
      return
    }
    if (file.size > COVER_LIMIT) {
      setCoverError('La imagen de portada admite hasta 5 MB.')
      return
    }
    setCoverError(null)
    setRemoveCover(false)
    setCoverFile(file)
    setCoverPreview(URL.createObjectURL(file))
  }

  function clear(field: FieldName) {
    setErrors((current) => {
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  function focusError(next: Errors) {
    const first = (['name', 'description', 'responsible', 'companies', 'status'] as FieldName[]).find((field) => next[field])
    if (first) document.getElementById(`${id}-${first}`)?.focus()
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (lock.current) return
    const next: Errors = {}
    const normalized = name.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleUpperCase('es-PE')
    if (!normalized) next.name = 'Ingresa el nombre del área.'
    else if (normalized.length > 120) next.name = 'El nombre del área admite hasta 120 caracteres.'
    if (description.trim().length > 500) next.description = 'La descripción admite hasta 500 caracteres.'
    if (!responsible) next.responsible = 'Selecciona al responsable del área.'
    else if (companies.length && responsible.companyId && !companies.some((item) => item.id === responsible.companyId)) {
      next.responsible = 'El responsable debe pertenecer a al menos una de las empresas vinculadas.'
    }
    if (!companies.length) next.companies = 'Busca y agrega al menos una empresa.'
    setErrors(next)
    setError(null)
    if (Object.keys(next).length) {
      focusError(next)
      return
    }
    if (area?.status === 'ACTIVE' && status === 'INACTIVE') {
      setConfirming(true)
      return
    }
    void
  save(false)
  }

  async function save(acknowledged: boolean) {
    if (lock.current || !responsible) return
    lock.current = true
    setSaving(true)
    setError(null)
    const body = {
      name: name.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleUpperCase('es-PE'),
      description: description.trim() || null,
      responsibleEmployeeId: responsible.id,
      companyIds: companies.map((item) => item.id),
      status,
      acknowledgeUsage: acknowledged,
    }
    try {
      const saved = area ? await apiClient.putJson(`${BASE}/${area.id}`, body) : await apiClient.postJson(BASE, body)
      const savedId = saved && typeof saved === 'object' && 'id' in saved && typeof saved.id === 'string' ? saved.id : area?.id
      if (!savedId)
  throw new Error('invalid')
      if (coverFile) {
        const form = new FormData()
        form.append('file', coverFile)
        await apiClient.postForm(`${BASE}/${savedId}/cover`, form)
      } else if (removeCover && area?.hasCover) {
        await apiClient.deleteJson(`${BASE}/${savedId}/cover`)
      }
      onSaved(area ? tx('El área se actualizó.') : tx('El área se creó correctamente.'))
    } catch (caught) {
      setConfirming(false)
      if (caught instanceof ApiError && caught.code === 'AREA_CONFIRM_DEACTIVATION') {
        setConfirming(true)
      } else {
        const field = caught instanceof ApiError ? errorField(caught) : null
        if (field && caught instanceof ApiError) {
          const next = { [field]: caught.message }
          setErrors(next)
          window.setTimeout(() => focusError(next), 0)
        } else {
          setError(areaError(caught, 'No se pudo guardar el área. Revise su conexión e inténtelo nuevamente.'))
        }
      }
    } finally {
      lock.current = false
      setSaving(false)
    }
  }

  const removedInUse = (area?.companies ?? []).filter((item) => {
    if (companies.some((selected) => selected.id === item.id))
  return false
    const usage = area?.usage?.byCompany.find((entry) => entry.companyId === item.id)
    return Boolean(usage && usage.employees + usage.activities > 0)
  })

  return createPortal(
    <>
      <div className="hisp-areas ha-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}>
        <div className="ha-modal" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-subtitle`} ref={dialog}>
          <form className="ha-form" onSubmit={submit} noValidate>
            <div className="ha-modal-head">
              <div>
                <div className="ha-eyebrow">{tx('Estructura organizacional')}</div>
                <h3 id={`${id}-title`}>{area ? tx('Editar área') : tx('Crear nueva área')}</h3>
                <p id={`${id}-subtitle`}>{tx('Registra el área y define las empresas donde estará disponible.')}</p>
              </div>
              <button type="button" className="ha-close" aria-label={tx('Cerrar formulario')} onClick={close} disabled={saving}>×</button>
            </div>
            <div className="ha-modal-body">
              {error ? <div className="ha-error" role="alert">{error}</div> : null}
              <fieldset disabled={saving} className="ha-fieldset">
                <section className="ha-section">
                  <h4 className="ha-section-title">{tx('Datos generales')}</h4>
                  <div className="ha-field">
                    <label htmlFor={`${id}-name`}>{tx('Nombre del área *')}</label>
                    <input
                      id={`${id}-name`}
                      data-autofocus="true"
                      value={name}
                      maxLength={120}
                      required
                      placeholder={tx('Ej. ADMINISTRATIVA, NOC, GERENCIA')}
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? `${id}-name-error` : undefined}
                      onChange={(event) => { setName(event.target.value); clear('name') }}
                    />
                    <FieldError id={`${id}-name-error`} message={errors.name} />
                  </div>
                  <div className="ha-field">
                    <label htmlFor={`${id}-description`}>{tx('Descripción')}</label>
                    <textarea
                      id={`${id}-description`}
                      value={description}
                      maxLength={500}
                      placeholder={tx('Describe brevemente la función o responsabilidad del área...')}
                      aria-invalid={Boolean(errors.description)}
                      aria-describedby={errors.description ? `${id}-description-error` : undefined}
                      onChange={(event) => { setDescription(event.target.value); clear('description') }}
                    />
                    <FieldError id={`${id}-description-error`} message={errors.description} />
                  </div>
                  <div className="ha-field">
                    <label>{tx('Imagen de portada del área')}</label>
                    <div
                      className="ha-cover-drop"
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => { event.preventDefault(); applyCover(event.dataTransfer.files[0]) }}
                    >
                      {coverPreview && !removeCover ? (
                        <img src={coverPreview} alt={tx('Vista previa de la portada del área')} />
                      ) : (
                        <span>{tx('Seleccione o arrastre una imagen JPG, PNG o WEBP. Si no carga ninguna, se usará una portada predeterminada.')}</span>
                      )}
                    </div>
                    <div className="ha-cover-actions">
                      <button type="button" className="ha-btn ha-light" onClick={() => coverInput.current?.click()}>{coverPreview && !removeCover ? tx('Cambiar imagen') : tx('Seleccionar imagen')}</button>
                      {coverPreview && !removeCover ? <button type="button" className="ha-btn ha-light" onClick={() => { setCoverFile(null); setCoverPreview(null); setRemoveCover(true); setCoverError(null) }}>{tx('Eliminar imagen')}</button> : null}
                    </div>
                    <input ref={coverInput} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" hidden onChange={(event) => { applyCover(event.target.files?.[0]); event.target.value = '' }} />
                    {coverError ? <div className="ha-field-error" role="alert">{coverError}</div> : null}
                    <div className="ha-cover-card-preview" aria-label={tx('Vista previa en tarjeta de Personal')}>
                      <div className="ha-cover-card-image" style={coverPreview && !removeCover ? { backgroundImage: tx('url({v0})', { v0: coverPreview }) } : undefined} />
                      <div className="ha-cover-card-body">{tx('Así se verá la portada en las tarjetas de Personal.')}</div>
                    </div>
                  </div>
                </section>
                <section className="ha-section">
                  <h4 className="ha-section-title">{tx('Asignación organizacional')}</h4>
                  <div className="ha-field">
                    <label htmlFor={`${id}-responsible`}>{tx('Responsable del área *')}</label>
                    <RemotePicker
                      id={`${id}-responsible`}
                      kind="employees"
                      placeholder={tx('Buscar responsable por nombre o cargo...')}
                      companyIds={companies.map((item) => item.id)}
                      excluded={responsible ? [responsible.id] : []}
                      invalid={Boolean(errors.responsible)}
                      describedBy={errors.responsible ? `${id}-responsible-error` : `${id}-responsible-hint`}
                      disabled={saving}
                      onSelect={(option) => { setResponsible(option); clear('responsible') }}
                    />
                    <div className="ha-selected">
                      {responsible ? (
                        <span className="ha-selected-chip">
                          <span>{responsible.label} {responsible.subtitle ? <small>· {responsible.subtitle}</small> : null}</span>
                          <button type="button" aria-label={tx('Quitar responsable {v0}', { v0: responsible.label })} onClick={() => { setResponsible(null); document.getElementById(`${id}-responsible`)?.focus() }}>×</button>
                        </span>
                      ) : null}
                    </div>
                    <FieldError id={`${id}-responsible-error`} message={errors.responsible} />
                    <p className="ha-hint" id={`${id}-responsible-hint`}>{tx('Selecciona al personal que tendrá la responsabilidad principal del área.')}</p>
                  </div>
                  <div className="ha-field">
                    <label htmlFor={`${id}-companies`}>{tx('Empresas vinculadas *')}</label>
                    <RemotePicker
                      id={`${id}-companies`}
                      kind="companies"
                      purpose="assign"
                      placeholder={tx('Buscar empresa por razón social o nombre comercial...')}
                      excluded={companies.map((item) => item.id)}
                      invalid={Boolean(errors.companies)}
                      describedBy={errors.companies ? `${id}-companies-error` : `${id}-companies-hint`}
                      disabled={saving}
                      onSelect={(option) => {
                        setCompanies((current) => current.some((item) => item.id === option.id) ? current : [...current, option])
                        clear('companies')
                      }}
                    />
                    <div className="ha-selected">
                      {companies.map((item) => (
                        <span className="ha-selected-chip" key={item.id}>
                          <span>{item.label}</span>
                          <button type="button" aria-label={tx('Quitar empresa {v0}', { v0: item.label })} onClick={() => setCompanies((current) => current.filter((selected) => selected.id !== item.id))}>×</button>
                        </span>
                      ))}
                    </div>
                    <FieldError id={`${id}-companies-error`} message={errors.companies} />
                    <p className="ha-hint" id={`${id}-companies-hint`}>{tx('Busca y agrega únicamente las empresas donde operará esta área. Puedes vincular varias sin mostrar una lista extensa.')}</p>
                    {removedInUse.length ? (
                      <p className="ha-warning" role="status">
                        {removedInUse.map((item) => item.label).join(', ')} {removedInUse.length === 1 ? 'tiene' : 'tienen'} {tx('personal o actividades en esta área. Al guardar, se conservarán las asignaciones existentes y no se permitirán nuevas asignaciones en')} {removedInUse.length === 1 ? 'esa empresa' : 'esas empresas'}.
                      </p>
                    ) : null}
                  </div>
                </section>
                <div className="ha-field">
                  <label htmlFor={`${id}-status`}>{tx('Estado')}</label>
                  <select id={`${id}-status`} value={status} onChange={(event) => { setStatus(event.target.value as Status); clear('status') }} aria-invalid={Boolean(errors.status)}>
                    <option value="ACTIVE">{tx('Activa')}</option>
                    <option value="INACTIVE">{tx('Inactiva')}</option>
                  </select>
                  <FieldError id={`${id}-status-error`} message={errors.status} />
                </div>
              </fieldset>
            </div>
            <div className="ha-modal-foot">
              <button type="button" className="ha-btn ha-light" onClick={close} disabled={saving}>{tx('Cancelar')}</button>
              <button type="submit" className="ha-btn" disabled={saving} aria-busy={saving}>
                {saving ? <><span className="ha-spinner" aria-hidden="true" />{tx('Guardando…')}</> : tx('Guardar área')}
              </button>
            </div>
          </form>
        </div>
      </div>
      {confirming && area ? (
        <ConfirmStatus
          area={area}
          next="INACTIVE"
          busy={saving}
          error={null}
          onCancel={() => { if (!lock.current) setConfirming(false) }}
          onConfirm={() => void
  save(true)}
        />
      ) : null}
    </>,
    document.body,
  )
}

function RemotePicker({ id, kind, purpose = 'filter', placeholder, excluded = [], companyIds = [], onSelect, onClear, filterValue, invalid = false, describedBy, disabled = false }: {
  id: string
  kind: 'companies' | 'employees'
  purpose?: 'filter' | 'assign'
  placeholder: string
  excluded?: string[]
  companyIds?: string[]
  onSelect: (option: Option) => void
  onClear?: () => void
  filterValue?: Option | null
  invalid?: boolean
  describedBy?: string
  disabled?: boolean
}) {
  const isFilter = kind === 'companies' && purpose === 'filter'
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<SearchResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [position, setPosition] = useState<CSSProperties>({ visibility: 'hidden' })
  const anchor = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const listId = `${id}-results`
  const excludedKey = excluded.join(',')
  const companiesKey = companyIds.join(',')

  useEffect(() => {
    if (!open || disabled) return
    let active = true
    setLoading(true)
    setError(null)
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ page: String(page), limit: '10' })
      if (query.trim()) params.set('search', query.trim())
      if (kind === 'companies') {
        params.set('purpose', purpose)
        if (excludedKey) params.set('exclude', excludedKey)
      } else if (companiesKey) {
        for (const companyId of companiesKey.split(',')) params.append('companyIds', companyId)
      }
      void
  apiClient.getJson(`${BASE}/${kind}?${params}`).then((body) => {
        if (!active) return
        const next = body as SearchResult
        setResult((current) => page > 1 && current ? { ...next, items: [...current.items, ...next.items] } : next)
      }).catch((caught: unknown) => {
        if (active) setError(areaError(caught, kind === 'companies' ? tx('No se pudieron buscar las empresas.') : tx('No se pudo buscar el personal.')))
      }).finally(() => {
        if (active) setLoading(false)
      })
    }, query ? 250 : 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [open, disabled, query, page, kind, purpose, excludedKey, companiesKey, retry])

  useEffect(() => {
    setPage(1)
    setResult(null)
    setActiveIndex(-1)
  }, [companiesKey, excludedKey])

  useLayoutEffect(() => {
    if (!open) return
    function place() {
      const rect = anchor.current?.getBoundingClientRect()
      if (!rect) return
      const below = window.innerHeight - rect.bottom - 12
      const above = rect.top - 12
      const upward = below < 180 && above > below
      const width = Math.min(Math.max(rect.width, isFilter ? 220 : rect.width), window.innerWidth - 16)
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
      setPosition({
        position: 'fixed',
        left,
        width,
        maxHeight: Math.max(100, Math.min(240, upward ? above : below)),
        ...(upward ? { bottom: window.innerHeight - rect.top + 5 } : { top: rect.bottom + 5 }),
      })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, isFilter])

  useEffect(() => {
    if (!open) return
    function outside(event: MouseEvent) {
      const target = event.target as Node
      if (!anchor.current?.contains(target) && !popup.current?.contains(target)) {
        setOpen(false)
        if (isFilter) setQuery('')
      }
    }
    document.addEventListener('mousedown', outside)
    return () => document.removeEventListener('mousedown', outside)
  }, [open, isFilter])

  const excludedSet = new Set(excluded)
  const options = (result?.items ?? []).filter((item) => !excludedSet.has(item.id))
  const choices: (Option | null)[] = isFilter ? [null, ...options] : options

  function choose(option: Option | null) {
    if (option) onSelect(option)
    else onClear?.()
    setQuery('')
    setPage(1)
    setResult(null)
    setActiveIndex(-1)
    setOpen(false)
  }

  function show() {
    if (disabled || open) return
    setPage(1)
    setResult(null)
    setOpen(true)
  }

  function dismiss() {
    setOpen(false)
    setActiveIndex(-1)
    if (isFilter) setQuery('')
  }

  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) { show(); return }
      if (!choices.length) return
      const next = event.key === 'ArrowDown'
        ? (activeIndex + 1) % choices.length
        : (activeIndex <= 0 ? choices.length - 1 : activeIndex - 1)
      setActiveIndex(next)
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' })
    } else if (event.key === 'Enter') {
      if (open) {
        event.preventDefault()
        if (!loading && activeIndex >= 0 && activeIndex < choices.length) choose(choices[activeIndex] ?? null)
      }
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      dismiss()
    } else if (event.key === 'Tab') {
      dismiss()
    }
  }

  return (
    <div className={`ha-picker${isFilter ? ' ha-filter-picker' : ''}`} ref={anchor}>
      <input
        ref={input}
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        maxLength={200}
        disabled={disabled}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && activeIndex >= 0 && activeIndex < choices.length ? `${listId}-${activeIndex}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        placeholder={isFilter && filterValue ? filterValue.label : placeholder}
        value={isFilter && !open ? (filterValue?.label ?? '') : query}
        onFocus={show}
        onClick={show}
        onBlur={(event) => {
          const target = event.relatedTarget as Node | null
          if (!target || (!anchor.current?.contains(target) && !popup.current?.contains(target))) dismiss()
        }}
        onChange={(event) => {
          setQuery(event.target.value)
          setPage(1)
          setResult(null)
          setActiveIndex(-1)
          setLoading(true)
          setOpen(true)
        }}
        onKeyDown={keys}
      />
      <span className="ha-picker-icon" aria-hidden="true"><Icon name={isFilter ? 'down' : 'search'} /></span>
      {open && !disabled ? createPortal(
        <div className="hisp-areas ha-results" ref={popup} style={position} onMouseDown={(event) => {
          if (!(event.target instanceof HTMLInputElement)) event.preventDefault()
        }}>
          <div id={listId} role="listbox" aria-label={kind === 'companies' ? tx('Empresas') : tx('Responsables')}>
            {isFilter ? (
              <button id={`${listId}-0`} type="button" role="option" aria-selected={!filterValue} tabIndex={-1} className={`ha-result${activeIndex === 0 ? ' ha-highlighted' : ''}`} onClick={() => choose(null)}>
                <span>{tx('Todas las empresas')}</span>
              </button>
            ) : null}
            {options.map((option, index) => {
              const optionIndex = index + (isFilter ? 1 : 0)
              return (
                <button
                  id={`${listId}-${optionIndex}`}
                  key={option.id}
                  type="button"
                  role="option"
                  aria-selected={filterValue?.id === option.id}
                  tabIndex={-1}
                  className={`ha-result${activeIndex === optionIndex ? ' ha-highlighted' : ''}`}
                  disabled={loading && page === 1}
                  onClick={() => choose(option)}
                >
                  <span className="ha-result-text">
                    <span>{option.label}</span>
                    {option.subtitle ? <small>{option.subtitle}</small> : null}
                    {kind === 'employees' && option.companyName ? <small className="ha-result-company">{option.companyName}</small> : null}
                  </span>
                  {!isFilter ? <b aria-hidden="true">＋</b> : null}
                </button>
              )
            })}
          </div>
          {loading ? <div className="ha-result-message" role="status"><span className="ha-spinner ha-spinner-dark" aria-hidden="true" />{kind === 'companies' ? tx('Buscando empresas…') : tx('Buscando personal…')}</div> : null}
          {error ? (
            <div className="ha-result-message ha-result-error" role="alert">
              <span>{error}</span>
              <button type="button" className="ha-link" onClick={() => setRetry((value) => value + 1)}>{tx('Reintentar')}</button>
            </div>
          ) : null}
          {!loading && !error && result && options.length === 0 ? (
            <div className="ha-result-message">{kind === 'companies' ? tx('No hay empresas disponibles con esa búsqueda.') : tx('No se encontró personal con esa búsqueda.')}</div>
          ) : null}
          {!loading && !error && result?.hasMore ? (
            <button type="button" className="ha-more" onClick={() => setPage((value) => value + 1)}>{tx('Ver más resultados')}</button>
          ) : null}
        </div>,
        document.body,
      ) : null}
    </div>
  )
}

function ConfirmStatus({ area, next, busy, error, onCancel, onConfirm }: {
  area: Area
  next: Status
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  const id = useId()
  const dialog = useDialog(onCancel, true)
  const employees = area.usage?.employees ?? 0
  const activities = area.usage?.activities ?? 0
  const deactivating = next === 'INACTIVE'
  return createPortal(
    <div className="hisp-areas ha-overlay ha-confirm-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel() }}>
      <div className="ha-modal ha-confirm" role="alertdialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`} ref={dialog}>
        <div className="ha-modal-head">
          <div>
            <div className="ha-eyebrow">{tx('Estructura organizacional')}</div>
            <h3 id={`${id}-title`}>{deactivating ? tx('Desactivar área') : tx('Activar área')}</h3>
          </div>
          <button type="button" className="ha-close" aria-label={tx('Cerrar confirmación')} disabled={busy} onClick={onCancel}>×</button>
        </div>
        <div className="ha-modal-body" id={`${id}-description`}>
          <p className="ha-confirm-text">{tx('¿Deseas')} {deactivating ? 'desactivar' : 'activar'} {tx('el área')} <strong>{area.name}</strong>?</p>
          {deactivating && (employees > 0 || activities > 0) ? (
            <p className="ha-warning">{tx('Esta área está siendo utilizada por')} {employees} {employees === 1 ? 'trabajador' : 'trabajadores'} y {activities} {activities === 1 ? 'actividad' : 'actividades'}.</p>
          ) : null}
          <p className="ha-confirm-text">{deactivating
            ? tx('El área dejará de estar disponible para nuevas asignaciones. Se conservarán sus empresas vinculadas, asignaciones e historial.')
            : tx('El área volverá a estar disponible para nuevas asignaciones en sus empresas vinculadas.')}</p>
          {error ? <div className="ha-error" role="alert">{error}</div> : null}
        </div>
        <div className="ha-modal-foot">
          <button type="button" className="ha-btn ha-light" data-autofocus="true" disabled={busy} onClick={onCancel}>{tx('Cancelar')}</button>
          <button type="button" className="ha-btn" disabled={busy} aria-busy={busy} onClick={onConfirm}>{busy ? tx('Procesando…') : deactivating ? tx('Desactivar área') : tx('Activar área')}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function useDialog(onClose: () => void, enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])

  useEffect(() => {
    if (!enabled) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const node = ref.current
    const timer = window.setTimeout(() => {
      const target = node?.querySelector<HTMLElement>('[data-autofocus="true"]') ?? node?.querySelector<HTMLElement>('input, button, select, textarea')
      target?.focus()
    }, 0)
    function key(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        closeRef.current()
      } else if (event.key === 'Tab' && node) {
        const focusable = Array.from(node.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'))
          .filter((element) => element.offsetParent !== null)
        if (!focusable.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && (document.activeElement === first || !node.contains(document.activeElement))) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && (document.activeElement === last || !node.contains(document.activeElement))) {
          event.preventDefault()
          first?.focus()
        }
      }
    }
    document.addEventListener('keydown', key)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', key)
      document.body.style.overflow = previousOverflow
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [enabled])
  return ref
}

function Metric({ label, value, note, meta, icon }: { label: string; value: number; note: string; meta: string; icon: ReactNode }) {
  return (
    <article className="ha-metric">
      <span className="ha-metric-icon" aria-hidden="true">{icon}</span>
      <span className="ha-metric-label">{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
      <div className="ha-metric-meta">{meta}</div>
    </article>
  )
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <p className="ha-field-error" id={id} role="alert">{message}</p> : null
}

function errorField(error: ApiError): FieldName | null {
  switch (error.code) {
    case 'AREA_NAME': return 'name'
    case 'AREA_DESCRIPTION': return 'description'
    case 'AREA_RESPONSIBLE': return 'responsible'
    case 'AREA_COMPANIES': return 'companies'
    case 'AREA_STATUS': return 'status'
    case 'FORBIDDEN':
      return /empresa/i.test(error.message) ? 'companies' : null
    default: return null
  }
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toLocaleUpperCase('es-PE')
}

type IconName = 'grid' | 'check' | 'building' | 'edit' | 'power' | 'search' | 'down' | 'network' | 'briefcase'
function areaIcon(name: string): IconName {
  const key = name.toLocaleUpperCase('es-PE')
  if (key === 'NOC')
  return 'network'
  if (key === 'GERENCIA')
  return 'briefcase'
  return 'grid'
}

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>, check: <path d="m5 12 5 5L20 7" />, building: <><path d="M4 21V5l8-2v18M12 8h8v13M2 21h20" /><path d="M7 7h2M7 11h2M7 15h2M15 12h2M15 16h2" /></>, edit: <path d="M4 20h4l11-11-4-4L4 16v4zM13 7l4 4" />, power: <><path d="M12 2v10" /><path d="M6.3 5.7a9 9 0 1 0 11.4 0" /></>, search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>, down: <path d="m6 9 6 6 6-6" />, network: <><rect x="9" y="3" width="6" height="5" rx="1" /><rect x="3" y="16" width="6" height="5" rx="1" /><rect x="15" y="16" width="6" height="5" rx="1" /><path d="M12 8v4M6 16v-4h12v4" /></>, briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V4h8v3M3 12h18" /></>,
  }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}
