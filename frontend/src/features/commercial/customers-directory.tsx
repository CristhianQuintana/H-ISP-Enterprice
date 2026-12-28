import { Fragment, useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { getGoogleMapsApi, loadGoogleMapsApi } from '../../services/maps/google-maps-loader.ts'
import { Workspace } from '../shell/Workspace.tsx'
import { CustomerExportModal } from './customer-export-modal.tsx'
import { CustomersModuleHeader, type CustomersSection } from './customers-module-header.tsx'
import './customers-directory.css'

interface Item {
  id: string
  companyId: string
  companyName?: string
  customerType: 'DOMESTIC' | 'CORPORATE'
  code: string
  displayName: string
  documentType: string
  documentNumber: string
  email: string
  phone: string | null
  isActive: boolean
  district: string | null
  installationAddress: string | null
  department: string | null
  province: string | null
  latitude: string | null
  longitude: string | null
  planName: string | null
  createdAt: string
  hasHousingImage?: boolean
}

interface Detail extends Item {
  billingAddress: string | null
  zone: string | null
  notes: string | null
  updatedAt: string
  contacts: Array<{ id: string; name: string; role: string | null; phone: string | null; email: string | null }>
  services: Array<Record<string, unknown> & { id: string; name: string }>
}

interface Summary { total: number; domestic: number; corporate: number; active: number; inactive: number }
interface PageData { items: Item[]; total: number; page: number; pageSize: number; summary: Summary; statusAvailability: string }

const COLUMNS: Array<[string, string, boolean]> = [
  ['code', 'Código', true],
  ['name', 'Cliente / razón social', true],
  ['type', 'Tipo', true],
  ['document', 'Documento', true],
  ['status', 'Estado', true],
  ['phone', 'Teléfono', true],
  ['email', 'Correo electrónico', true],
  ['company', 'Empresa', false],
  ['district', 'Distrito', false],
  ['address', 'Dirección', false],
  ['plan', 'Plan / servicio', false],
  ['created', 'Fecha de registro', false],
  ['actions', 'Acciones', true],
]

export function CustomersDirectory({ companies, canManage, notice, onCreate, onEdit, renderServices, section, onSection }: {
  companies: Array<{ companyId: string; legalName: string }>
  canManage: boolean
  notice?: string | null
  onCreate: () => void
  onEdit: (id: string) => void
  renderServices: (customerId: string, reload: () => Promise<void>, services: Detail['services']) => ReactNode
  section: CustomersSection
  onSection: (section: CustomersSection) => void
}) {
  const [draftQuery, setDraftQuery] = useState('')
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [tab, setTab] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [view, setView] = useState<'table' | 'cards'>('table')
  const [visible, setVisible] = useState<Set<string>>(() => new Set(COLUMNS.filter((column) => column[2]).map((column) => column[0])))
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [data, setData] = useState<PageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Map<string, Item>>(new Map())
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [photo, setPhoto] = useState<string | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [action, setAction] = useState<'status' | 'export' | 'notify' | 'deactivate'>('status')
  const [nextStatus, setNextStatus] = useState('ACTIVE')
  const [message, setMessage] = useState('')
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)
  const [notifyError, setNotifyError] = useState<string | null>(null)
  const [bulkError, setBulkError] = useState<string | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [exportFormat, setExportFormat] = useState<'xlsx' | 'docx' | 'pdf'>('xlsx')
  const [toast, setToast] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const closeRef = useRef<HTMLButtonElement>(null)
  const exportRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const [exportOpen, setExportOpen] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(draftQuery); setPage(1) }, 400)
    return () => window.clearTimeout(timer)
  }, [draftQuery])

  useEffect(() => {
    let active = true
    setLoading(true)
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    if (query.trim()) params.set('q', query.trim())
    const customerType = tab === 'DOMESTIC' || tab === 'CORPORATE' ? tab : type
    const commercialStatus = tab === 'ACTIVE' ? 'ACTIVE' : status
    if (customerType) params.set('customerType', customerType)
    if (commercialStatus) params.set('status', commercialStatus)
    if (companyId) params.set('companyId', companyId)
    void apiClient.getJson(`/api/v1/customers?${params.toString()}`).then((body) => {
      if (!active) return
      if (!isPage(body)) { setError('No se pudo cargar esta información'); return }
      setData(body)
      setError(null)
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof ApiError ? caught.message : 'No se pudo cargar esta información')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [query, type, status, companyId, tab, page, pageSize, reloadKey])

  useEffect(() => {
    if (!detail) return
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setDetail(null) }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = previous }
  }, [detail])

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo) }, [photo])

  useEffect(() => {
    if (!menuId) return
    const close = (event: Event) => {
      const target = event.target
      if (target instanceof Element && (target.closest('.menu-portal') || target.closest('[data-row-menu]'))) return
      setMenuId(null)
    }
    const onScroll = () => setMenuId(null)
    document.addEventListener('mousedown', close)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', close)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [menuId])

  const summary = data?.summary
  const items = data?.items ?? []
  const total = data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  const pageIds = items.map((item) => item.id)
  const allPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id))
  const somePage = pageIds.some((id) => selected.has(id))
  const filteredEmpty = !loading && !error && total === 0 && (query || type || status || companyId || tab)
  const directoryEmpty = !loading && !error && summary?.total === 0 && !query && !type && !status && !companyId && !tab

  function reset() {
    setDraftQuery(''); setQuery(''); setType(''); setStatus(''); setCompanyId(''); setTab(''); setPage(1)
  }

  function toggle(item: Item) {
    setSelected((current) => {
      const next = new Map(current)
      if (next.has(item.id)) next.delete(item.id)
      else next.set(item.id, item)
      return next
    })
  }

  function togglePage(checked: boolean) {
    setSelected((current) => {
      const next = new Map(current)
      for (const item of items) {
        if (checked) next.set(item.id, item)
        else next.delete(item.id)
      }
      return next
    })
  }

  async function openDetail(id: string) {
    const body = await apiClient.getJson(`/api/v1/customers/${id}`)
    if (!isDetail(body)) return
    setDetail(body)
    setPhoto(null)
    if (body.hasHousingImage) {
      try {
        const blob = await apiClient.getBlob(`/api/v1/customers/${id}/housing`)
        setPhoto(URL.createObjectURL(blob))
      } catch { setPhoto(null) }
    }
  }

  async function applyBulk() {
    const ids = [...selected.keys()]
    if (ids.length === 0 || bulkBusy) return
    setBulkError(null)
    if (action === 'export') {
      setBulkBusy(true)
      try {
        const { blob, fileName } = await apiClient.postBlob('/api/v1/customers/export', {
          format: exportFormat,
          clientType: 'all',
          status: 'all',
          columns: ['code', 'name', 'clientType', 'document', 'status', 'phone', 'email', 'address', 'district', 'coordinates', 'services', 'registeredAt'],
          ids,
        })
        const link = document.createElement('a')
        const fallback = `clientes_seleccion_${new Date().toISOString().slice(0, 10)}.${exportFormat}`
        link.href = URL.createObjectURL(blob)
        link.download = fileName || fallback
        link.click()
        URL.revokeObjectURL(link.href)
        setBulkOpen(false)
        setToast(`Se exportaron ${ids.length} clientes seleccionados.`)
      } catch (caught) {
        setBulkError(caught instanceof ApiError ? caught.message : 'No se pudo exportar la selección.')
      } finally {
        setBulkBusy(false)
      }
      return
    }
    if (action === 'notify') {
      if (!message.trim()) { setNotifyError('Escribe el mensaje antes de continuar.'); return }
      setBulkOpen(false)
      setToast(`Notificación preparada para ${ids.length} clientes. No se realizó ningún envío.`)
      return
    }
    if (action === 'deactivate' && !reason.trim()) { setReasonError('Indique el motivo de la baja.'); return }
    if (action === 'status' && nextStatus === 'SUSPENDED') { setBulkError('El estado suspendido no está definido en el modelo comercial.'); return }
    const confirmText = action === 'deactivate'
      ? `Se marcarán ${ids.length} ${ids.length === 1 ? 'cliente' : 'clientes'} como inactivos. ¿Desea confirmar la baja?`
      : `Se actualizará el estado comercial de ${ids.length} ${ids.length === 1 ? 'cliente' : 'clientes'}. ¿Desea confirmar el cambio?`
    if (!window.confirm(confirmText)) return
    setBulkBusy(true)
    try {
      const body = await apiClient.postJson('/api/v1/customers/bulk', {
        action: action === 'deactivate' ? 'deactivate' : 'status',
        ids,
        status: action === 'status' ? nextStatus : undefined,
        reason: action === 'deactivate' ? reason.trim() : undefined,
      })
      const result = isBulk(body) ? body : { updated: [], failed: ids.map((id) => ({ id, message: 'Respuesta no reconocida' })) }
      if (result.failed.length === 0) setSelected(new Map())
      else setSelected((current) => {
        const next = new Map(current)
        for (const id of result.updated) next.delete(id)
        return next
      })
      setBulkOpen(false)
      setReloadKey((value) => value + 1)
      setToast(result.failed.length === 0 ? `${result.updated.length} clientes actualizados.` : `${result.updated.length} actualizados y ${result.failed.length} no se pudieron actualizar.`)
    } catch (caught) {
      setBulkError(caught instanceof ApiError ? caught.message : 'No se pudo completar la operación.')
    } finally {
      setBulkBusy(false)
    }
  }

  const chosen = [...selected.values()]
  return (
    <Workspace title="Clientes">
      <div className="hisp-customers">
        <CustomersModuleHeader section={section} onSection={onSection} />
        <header className="heading">
          <div>
            <p className="sub">Fichas domésticas y corporativas de las empresas a las que tiene acceso. Los servicios se consultan desde cada ficha.</p>
          </div>
          <div className="heading-actions">
            <button ref={exportRef} type="button" className="btn export-btn" onClick={() => setExportOpen(true)}>
              <DownloadGlyph />
              Exportar
            </button>
            {canManage ? <button type="button" className="btn primary" onClick={onCreate}>＋ Registrar cliente</button> : null}
          </div>
        </header>
        {loading && !data ? <div className="kpis">{Array.from({ length: 4 }, (_, index) => <div key={index} className="skeleton" />)}</div> : (
          <div className="kpis">
            <Kpi kind="" overline="CARTERA COMERCIAL" label="Total de clientes" value={summary?.total} unit="clientes" left="Registros en el directorio" right="Vista general" />
            <Kpi kind=" kpi-home" overline="SEGMENTO RESIDENCIAL" label="Clientes domésticos" value={summary?.domestic} total={summary?.total} unit="clientes" right="Residenciales" />
            <Kpi kind=" kpi-business" overline="SEGMENTO EMPRESARIAL" label="Clientes corporativos" value={summary?.corporate} total={summary?.total} unit="clientes" right="Empresas y organizaciones" />
            <Kpi kind=" kpi-active" overline="ESTADO COMERCIAL" label="Clientes activos" value={summary?.active} total={summary?.total} unit="clientes" right={summary ? `${summary.inactive} inactivos` : '—'} />
          </div>
        )}
        <section className="card">
          <div className="card-head">
            <div><div className="card-title">Directorio de clientes</div><div className="card-desc">Vista consolidada · Información organizada por ficha de cliente</div></div>
          </div>
          <div className="control-area">
            <div className="controls">
              <label className="search"><span>⌕</span><input value={draftQuery} placeholder="Buscar por código, nombre, documento, teléfono o correo" onChange={(event) => setDraftQuery(event.target.value)} /></label>
              <select value={type} onChange={(event) => { setType(event.target.value); setPage(1) }}><option value="">Todos los tipos</option><option value="DOMESTIC">Doméstico</option><option value="CORPORATE">Corporativo</option></select>
              <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="">Todos los estados</option><option value="ACTIVE">Activo</option><option value="SUSPENDED">Suspendido</option><option value="INACTIVE">Inactivo</option></select>
              {companies.length > 1 ? <select value={companyId} onChange={(event) => { setCompanyId(event.target.value); setPage(1) }}><option value="">Todas las empresas</option>{companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}</select> : <span />}
              <button type="button" className="tool-btn" onClick={reset}>↺ Limpiar</button>
            </div>
            <div className="filterline">
              <div className="tabs">
                <Tab label="Todos" count={summary?.total} active={tab === ''} onClick={() => { setTab(''); setPage(1) }} />
                <Tab label="Domésticos" count={summary?.domestic} active={tab === 'DOMESTIC'} onClick={() => { setTab('DOMESTIC'); setPage(1) }} />
                <Tab label="Corporativos" count={summary?.corporate} active={tab === 'CORPORATE'} onClick={() => { setTab('CORPORATE'); setPage(1) }} />
                <Tab label="Activos" count={summary?.active} active={tab === 'ACTIVE'} onClick={() => { setTab('ACTIVE'); setPage(1) }} />
              </div>
              <div className="filter-meta">{data ? `${total} resultados` : ''}</div>
            </div>
          </div>
          <div className="table-tools">
            <div className="left-tools"><label>Mostrar</label><select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select><label>registros</label></div>
            <div className="right-tools">
              <div className="view-switch">
                <button type="button" className={view === 'table' ? 'view-btn active' : 'view-btn'} title="Vista de tabla" aria-label="Vista de tabla" aria-pressed={view === 'table'} onClick={() => setView('table')}><TableIcon /></button>
                <button type="button" className={view === 'cards' ? 'view-btn active' : 'view-btn'} title="Vista de bloques" aria-label="Vista de bloques" aria-pressed={view === 'cards'} onClick={() => setView('cards')}><BlocksIcon /></button>
              </div>
              <div className="columns-pop">
                <button type="button" className="tool-btn" onClick={() => setColumnsOpen((open) => !open)}>☷ Columnas</button>
                {columnsOpen ? <div className="columns-menu open"><strong>Mostrar u ocultar columnas</strong>{COLUMNS.map(([key, label]) => <label key={key}><input type="checkbox" checked={visible.has(key)} disabled={key === 'code' || key === 'name'} onChange={(event) => setVisible((current) => { const next = new Set(current); if (event.target.checked) next.add(key); else next.delete(key); return next })} /> {label}</label>)}</div> : null}
              </div>
            </div>
          </div>
          {selected.size > 0 ? <div className="bulk-bar visible"><div className="bulk-summary"><span className="bulk-count">{selected.size}</span><span>clientes seleccionados</span></div><div className="bulk-actions"><button type="button" className="bulk-clear" onClick={() => setSelected(new Map())}>Quitar selección</button><button type="button" className="bulk-open" onClick={() => setBulkOpen(true)}>Gestionar selección →</button></div></div> : null}
          {notice ? <p className="empty" role="status">{notice}</p> : null}
          {error ? <p className="empty error" role="alert">{error} <button type="button" className="text-action" onClick={() => setReloadKey((value) => value + 1)}>Reintentar</button></p> : null}
          {directoryEmpty ? <div className="empty"><strong>Todavía no hay clientes</strong><p>La cartera autorizada no tiene fichas.</p>{canManage ? <button type="button" className="btn primary" onClick={onCreate}>Registrar primer cliente</button> : null}</div> : null}
          {filteredEmpty ? <div className="empty"><strong>No se encontraron clientes con los filtros seleccionados.</strong>{status === 'SUSPENDED' || data?.statusAvailability === 'unavailable' ? <p>El estado suspendido no está definido en el modelo comercial.</p> : null}<button type="button" className="text-action" onClick={reset}>Limpiar filtros</button></div> : null}
          {!error && !directoryEmpty && !filteredEmpty && view === 'cards' ? <div className="cards-view visible">{items.map((item) => <Card key={item.id} item={item} canManage={canManage} onOpen={() => void openDetail(item.id)} onEdit={() => onEdit(item.id)} />)}</div> : null}
          {!error && !directoryEmpty && !filteredEmpty && view === 'table' ? (
            <div className="table-scroll">
              <table>
                <thead><tr>
                  <th className="sticky"><input type="checkbox" checked={allPage} ref={(node) => { if (node) node.indeterminate = somePage && !allPage }} aria-label="Seleccionar la página actual" onChange={(event) => togglePage(event.target.checked)} /></th>
                  {COLUMNS.filter((column) => visible.has(column[0])).map((column) => <th key={column[0]} className={column[0] === 'code' ? 'sticky-2' : undefined}>{column[1]}</th>)}
                </tr></thead>
                <tbody>
                  {items.map((item) => (
                    <Fragment key={item.id}>
                      <tr className={selected.has(item.id) ? 'selected' : undefined}>
                        <td className="sticky"><input type="checkbox" checked={selected.has(item.id)} aria-label={`Seleccionar ${item.code}`} onChange={() => toggle(item)} /></td>
                        {COLUMNS.filter((column) => visible.has(column[0])).map((column) => <td key={column[0]} className={column[0] === 'code' ? 'sticky-2' : undefined}>{cell(item, column[0], { open: openRow === item.id, canManage, onOpen: () => void openDetail(item.id), onEdit: () => onEdit(item.id), onExpand: () => setOpenRow(openRow === item.id ? null : item.id), menu: menuId === item.id, menuPos, onMenu: (event) => { const rect = event.currentTarget.getBoundingClientRect(); const width = 168; const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)); const top = rect.bottom + 6 + 88 > window.innerHeight ? Math.max(8, rect.top - 88) : rect.bottom + 6; setMenuPos({ top, left }); setMenuId(menuId === item.id ? null : item.id) }, onDeactivate: () => { setMenuId(null); setSelected(new Map([[item.id, item]])); setAction('deactivate'); setBulkOpen(true) } })}</td>)}
                      </tr>
                      {openRow === item.id ? <tr className="expand-row"><td colSpan={visible.size + 1}><div className="detail-grid"><Field label="Dirección registrada" value={item.installationAddress} /><Field label="Empresa responsable" value={item.companyName} /><Field label="Servicio o plan" value={item.planName} /><Field label="Fecha de registro" value={formatDay(item.createdAt)} /></div></td></tr> : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <div className="foot"><span>Mostrando {from}–{to} de {total} registros</span><div className="pagination"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>‹</button><button type="button" className="current">{page}</button><button type="button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>›</button></div></div>
        </section>
        {detail ? <>
          <div className="overlay" onClick={() => setDetail(null)} />
          <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
            <div className="drawer-top"><div><div className="drawer-kicker">FICHA INTEGRAL DEL CLIENTE</div><div className="drawer-title" id={titleId}>Detalle del cliente</div></div><button ref={closeRef} type="button" className="icon-btn" aria-label="Cerrar" onClick={() => setDetail(null)}>×</button></div>
            <div className="drawer-scroll">
              <section className="profile-hero"><div className="profile-initial">{initials(detail.displayName)}</div><div><h2>{detail.displayName}</h2><p>{detail.code}</p><div className="cc-badges"><Badge value={typeLabel(detail.customerType)} /> <Badge value={detail.isActive ? 'Activo' : 'Inactivo'} /></div></div><div style={{ marginLeft: 'auto' }}><div>EMPRESA</div><b>{detail.companyName ?? companies.find((company) => company.companyId === detail.companyId)?.legalName ?? '—'}</b></div></section>
              <Section title="Identificación" note="Información general"><Field label="Código" value={detail.code} /><Field label="Tipo de cliente" value={typeLabel(detail.customerType)} /><Field label="Documento" value={`${detail.documentType} ${detail.documentNumber}`} /><Field label="Nombre o razón social" value={detail.displayName} /></Section>
              <Section title="Contacto" note="Datos registrados"><Field label="Teléfono" value={detail.phone} /><Field label="Correo electrónico" value={detail.email} />{detail.contacts.map((contact) => <Field key={contact.id} label={contact.role || 'Contacto'} value={[contact.name, contact.phone, contact.email].filter(Boolean).join(' · ')} />)}</Section>
              <Section title="Dirección del servicio"><Field label="Departamento" value={detail.department} /><Field label="Provincia" value={detail.province} /><Field label="Distrito" value={detail.district} /><Field label="Dirección" value={detail.installationAddress} /><Field label="Zona" value={detail.zone} /><Field label="Coordenadas" value={detail.latitude && detail.longitude ? `${detail.latitude}, ${detail.longitude}` : null} /></Section>
              <Section title="Ubicación y vivienda" note="Solo datos registrados" wide>
                <div className="location-layout">
                  <div className="location-block">
                    <p className="location-title">Ubicación del cliente</p>
                    {detail.latitude && detail.longitude ? <SavedMap latitude={detail.latitude} longitude={detail.longitude} /> : <div className="map-box">Sin ubicación registrada</div>}
                  </div>
                  <div className="location-block">
                    <p className="location-title">Fotografía de la vivienda</p>
                    <div className="photo-box">{photo ? <img src={photo} alt="Fotografía del domicilio" /> : 'Sin fotografía registrada'}</div>
                  </div>
                </div>
              </Section>
              <Section title="Servicios asociados" note="Relación comercial" wide>{renderServices(detail.id, async () => openDetail(detail.id), detail.services)}</Section>
              <Section title="Información adicional"><Field label="Registro" value={formatStamp(detail.createdAt)} /><Field label="Actualización" value={formatStamp(detail.updatedAt)} /><Field label="Observaciones" value={detail.notes} /></Section>
            </div>
            {canManage ? <div className="drawer-footer"><button type="button" className="btn primary" onClick={() => onEdit(detail.id)}>Editar ficha</button></div> : null}
          </aside>
        </> : null}
        {bulkOpen ? <div className="overlay strong bulk-overlay" onClick={(event) => { if (event.target === event.currentTarget && !bulkBusy) setBulkOpen(false) }} onKeyDown={(event) => { if (event.key === 'Escape' && !bulkBusy) setBulkOpen(false) }}>
          <section className="modal bulk-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
            <div className="modal-head bulk-head">
              <div>
                <div className="bulk-kicker">GESTIÓN DE CARTERA</div>
                <h2 className="modal-title" id={titleId}>Acciones para clientes seleccionados</h2>
                <p className="bulk-desc">Elige una operación. Se aplicará únicamente a los registros seleccionados.</p>
              </div>
              <button type="button" className="bulk-close" aria-label="Cerrar ventana" onClick={() => { if (!bulkBusy) setBulkOpen(false) }}>×</button>
            </div>
            <div className="modal-body bulk-body">
              <div className="bulk-selection">
                <strong>{chosen.length} {chosen.length === 1 ? 'cliente seleccionado' : 'clientes seleccionados'}</strong>
                <p>{selectionNames(chosen)}</p>
              </div>
              <div className="option-grid">
                <Option name="status" current={action} set={setAction} title="Cambiar estado comercial" text="Activar o desactivar los clientes seleccionados" />
                <Option name="export" current={action} set={setAction} title="Exportar selección" text="Descargar únicamente los clientes marcados" />
                <Option name="notify" current={action} set={setAction} title="Preparar notificación" text="Redactar un mensaje. No se envía" />
                <Option name="deactivate" current={action} set={setAction} title="Acción" text="Marcar los registros como inactivos, sin eliminar fichas ni servicios" />
              </div>
              {action === 'status' ? <div className="field"><label htmlFor="bulk-status">Nuevo estado</label><select id="bulk-status" value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}><option value="ACTIVE">Activo</option><option value="SUSPENDED">Suspendido</option><option value="INACTIVE">Inactivo</option></select></div> : null}
              {action === 'export' ? <div className="field"><label>Formato del archivo</label><div className="bulk-formats">{([['xlsx', 'Excel'], ['docx', 'Word'], ['pdf', 'PDF']] as const).map(([id, label]) => <label key={id} className={exportFormat === id ? 'bulk-format active' : 'bulk-format'}><input type="radio" name="bulk-export-format" checked={exportFormat === id} onChange={() => setExportFormat(id)} />{label}</label>)}</div></div> : null}
              {action === 'notify' ? <div className="field"><label htmlFor="bulk-message">Mensaje de notificación</label><textarea id="bulk-message" value={message} maxLength={1000} onChange={(event) => { setMessage(event.target.value); setNotifyError(null) }} placeholder="Escribe el contenido de la notificación..." /><p className="card-desc">El mensaje solo se prepara. El envío requiere un proveedor autorizado.</p>{notifyError ? <p className="error" role="alert">{notifyError}</p> : null}</div> : null}
              {action === 'deactivate' ? <div className="field"><label htmlFor="bulk-reason">Motivo de la baja (obligatorio)</label><p className="card-desc">Esta acción marcará los clientes seleccionados como inactivos. No se eliminarán sus fichas ni sus servicios.</p><textarea id="bulk-reason" value={reason} maxLength={500} onChange={(event) => { setReason(event.target.value); setReasonError(null) }} />{reasonError ? <p className="error" role="alert">{reasonError}</p> : null}</div> : null}
              {bulkError ? <p className="error" role="alert">{bulkError}</p> : null}
            </div>
            <div className="modal-foot bulk-foot">
              <button type="button" className="btn" disabled={bulkBusy} onClick={() => setBulkOpen(false)}>Cancelar</button>
              <button type="button" className="bulk-confirm" disabled={bulkBusy} onClick={() => void applyBulk()}>{bulkBusy ? 'Procesando…' : action === 'export' ? 'Exportar selección' : action === 'notify' ? 'Preparar mensaje' : action === 'deactivate' ? 'Confirmar baja' : 'Confirmar cambio'}</button>
            </div>
          </section>
        </div> : null}
        {toast ? <div className="toast" role="status">{toast}</div> : null}
        <CustomerExportModal
          open={exportOpen}
          listFilters={{
            q: query,
            companyId,
            listCustomerType: tab === 'DOMESTIC' || tab === 'CORPORATE' ? tab : type,
            listStatus: tab === 'ACTIVE' ? 'ACTIVE' : status,
          }}
          onClose={() => { setExportOpen(false); window.setTimeout(() => exportRef.current?.focus(), 0) }}
          onDone={(message) => setToast(message)}
        />
      </div>
    </Workspace>
  )
}

function Kpi({ kind, overline, label, value, total, unit, left, right }: { kind: string; overline: string; label: string; value?: number; total?: number; unit: string; left?: string; right: string }) {
  const known = typeof value === 'number'
  const share =
    known && typeof total === 'number' && total > 0
      ? `${((value / total) * 100).toFixed(1)}% de la cartera`
      : known && total === 0
        ? '0% de la cartera'
        : left ?? '—'
  const width = known && typeof total === 'number' && total > 0 ? `${(value / total) * 100}%` : '0%'
  return (
    <article className={`kpi${kind}`}>
      <div className="kpi-top">
        <div>
          <span className="kpi-overline">{overline}</span>
          <label>{label}</label>
        </div>
        <span className="kpi-icon" aria-hidden="true">▦</span>
      </div>
      <div className="kpi-main">
        <strong>{known ? value : '—'}</strong>
        <span className="kpi-unit">{unit}</span>
      </div>
      <div className="kpi-bottom">
        <span>{typeof total === 'number' ? share : left}</span>
        <b>{right}</b>
      </div>
      {typeof total === 'number' ? <div className="kpi-track"><i style={{ width }} /></div> : null}
    </article>
  )
}

function Tab({ label, count, active, onClick }: { label: string; count?: number; active: boolean; onClick: () => void }) {
  return <button type="button" className={active ? 'tab active' : 'tab'} onClick={onClick}>{label} <em>{count ?? '—'}</em></button>
}

function Card({ item, canManage, onOpen, onEdit }: { item: Item; canManage: boolean; onOpen: () => void; onEdit: () => void }) {
  return <article className="client-card"><div className="cc-head"><div className="cc-avatar">{initials(item.displayName)}</div><div><div className="cc-name">{item.displayName}</div><div className="cc-code">{item.code} · {item.documentType} {item.documentNumber}</div></div></div><div className="cc-badges"><Badge value={typeLabel(item.customerType)} /><Badge value={item.isActive ? 'Activo' : 'Inactivo'} /></div><div className="cc-data"><Field label="Teléfono" value={item.phone} /><Field label="Distrito" value={item.district} /><Field label="Correo" value={item.email} /><Field label="Servicio" value={item.planName} /></div><div className="cc-actions"><span className="cc-company">{item.companyName ?? '—'}</span><span className="cc-buttons"><button type="button" className="btn primary" onClick={onOpen}>Ver ficha completa</button>{canManage ? <button type="button" className="btn" onClick={onEdit}>Editar</button> : null}</span></div></article>
}

function cell(item: Item, key: string, actions: { open: boolean; canManage: boolean; onOpen: () => void; onEdit: () => void; onExpand: () => void; menu: boolean; menuPos: { top: number; left: number } | null; onMenu: (event: MouseEvent<HTMLButtonElement>) => void; onDeactivate: () => void }) {
  if (key === 'code') return <button type="button" className="text-action code" onClick={actions.onOpen}>{item.code}</button>
  if (key === 'name') return <div className="client"><div className="avatar">{initials(item.displayName)}</div><div><b>{item.displayName}</b><small>{item.customerType === 'CORPORATE' ? 'Cliente corporativo' : 'Cliente residencial'}</small></div></div>
  if (key === 'type') return <Badge value={typeLabel(item.customerType)} />
  if (key === 'document') return `${item.documentType} · ${item.documentNumber}`
  if (key === 'status') return <Badge value={item.isActive ? 'Activo' : 'Inactivo'} />
  if (key === 'phone') return item.phone || '—'
  if (key === 'email') return item.email
  if (key === 'company') return item.companyName || '—'
  if (key === 'district') return item.district || '—'
  if (key === 'address') return item.installationAddress || '—'
  if (key === 'plan') return item.planName || '—'
  if (key === 'created') return formatDay(item.createdAt)
  return <div className="actions"><button type="button" className="icon-btn" title="Vista rápida" onClick={actions.onExpand}>{actions.open ? '⌃' : '⌄'}</button>{actions.canManage ? <button type="button" className="icon-btn" title="Editar" onClick={actions.onEdit}>✎</button> : null}<button type="button" className="icon-btn" title="Más opciones" data-row-menu="" onClick={actions.onMenu}>⋯</button>{actions.menu && actions.menuPos ? createPortal(<div className="menu menu-portal" style={{ top: actions.menuPos.top, left: actions.menuPos.left }}><button type="button" onClick={actions.onOpen}>Ver ficha</button>{actions.canManage ? <button type="button" onClick={actions.onDeactivate}>Acción</button> : null}</div>, document.body) : null}</div>
}

function Section({ title, note, children, wide = false }: { title: string; note?: string; children: ReactNode; wide?: boolean }) {
  return <section className="drawer-section"><div className="cc-actions"><b>{title}</b><span className="card-desc">{note}</span></div><div className={wide ? 'info-grid wide' : 'info-grid'}>{children}</div></section>
}
function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return <div className="info-item"><label>{label}</label><b>{value || 'No registrado'}</b></div>
}
function Badge({ value }: { value: string }) {
  const kind = value === 'Doméstico' ? 'dom' : value === 'Corporativo' ? 'corp' : value === 'Activo' ? 'active' : 'inactive'
  return <span className={`badge ${kind}`}>{value}</span>
}
function Option({ name, current, set, title, text }: { name: 'status' | 'export' | 'notify' | 'deactivate'; current: string; set: (value: 'status' | 'export' | 'notify' | 'deactivate') => void; title: string; text: string }) {
  return <label className={current === name ? 'option active' : 'option'}><input type="radio" name="bulk-action" checked={current === name} onChange={() => set(name)} /><span><b>{title}</b><small>{text}</small></span></label>
}
function selectionNames(rows: Array<{ displayName: string }>) {
  if (rows.length === 0) return ''
  if (rows.length <= 3) return rows.map((item) => item.displayName).join(' · ')
  return `${rows.slice(0, 3).map((item) => item.displayName).join(' · ')} y ${rows.length - 3} más`
}
function TableIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" /></svg>
}
function BlocksIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.75" /><rect x="14" y="3" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.75" /><rect x="3" y="14" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.75" /><rect x="14" y="14" width="7" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.75" /></svg>
}
function SavedMap({ latitude, longitude }: { latitude: string; longitude: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let cancelled = false
    const lat = Number(latitude)
    const lng = Number(longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !ref.current) {
      setFailed(true)
      return
    }
    void loadGoogleMapsApi().then(() => {
      if (cancelled || !ref.current) return
      const maps = getGoogleMapsApi()
      if (!maps) { setFailed(true); return }
      const map = new maps.Map(ref.current, { center: { lat, lng }, zoom: 16, streetViewControl: false, mapTypeControl: false })
      new maps.Marker({ position: { lat, lng }, map })
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [latitude, longitude])
  if (failed) return <div className="map-box">Sin ubicación registrada</div>
  return <div ref={ref} className="map-canvas-detail" />
}
function DownloadGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v12" />
      <path d="m7 12 5 5 5-5" />
      <path d="M5 20h14" />
    </svg>
  )
}
function typeLabel(value: string) { return value === 'CORPORATE' ? 'Corporativo' : 'Doméstico' }
function initials(name: string) { return name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'CL' }
function formatDay(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima' }).format(date) }
function formatStamp(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('es-PE', { timeZone: 'America/Lima' }) }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }
function isPage(value: unknown): value is PageData { return isRecord(value) && Array.isArray(value.items) && isRecord(value.summary) && typeof value.total === 'number' }
function isDetail(value: unknown): value is Detail { return isRecord(value) && typeof value.id === 'string' && typeof value.displayName === 'string' && Array.isArray(value.services) }
function isBulk(value: unknown): value is { updated: string[]; failed: Array<{ id: string; message: string }> } { return isRecord(value) && Array.isArray(value.updated) && Array.isArray(value.failed) }
