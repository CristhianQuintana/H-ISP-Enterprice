import { Fragment, useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { getGoogleMapsApi, loadGoogleMapsApi } from '../../services/maps/google-maps-loader.ts'
import { Workspace } from '../shell/Workspace.tsx'
import { CustomerExportModal } from './customer-export-modal.tsx'
import { CustomersModuleHeader, type CustomersSection } from './customers-module-header.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import { ViewModeToggle } from '../shell/view-mode-toggle.tsx'
import './customers-directory.css'
import { platformTimeZone } from '../../shared/platform-clock.ts'
import { tx } from '../../shared/i18n/i18n.tsx'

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
  commercialStatus?: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE'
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

interface Summary { total: number; domestic: number; corporate: number; active: number; suspended?: number; inactive: number }
interface WhatsAppSender { id: string; label: string; phoneMasked: string | null; status: string; selectable: boolean }
interface NotifyResult {
  sent: number
  failed: number
  total: number
  items: Array<{ customerId: string; customerName: string; customerCode: string; phone: string | null; status: string; errorMessage: string | null }>
}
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

export function CustomersDirectory({ companies, canManage, canDelete = false, notice, onCreate, onEdit, renderServices, section, onSection }: {
  companies: Array<{ companyId: string; legalName: string }>
  canManage: boolean
  canDelete?: boolean
  notice?: string | null
  onCreate: () => void
  onEdit: (id: string) => void
  renderServices: (customerId: string, reload: () => Promise<void>, services: Detail['services']) => ReactNode
  section: CustomersSection
  onSection: (section: CustomersSection) => void
}) {
  const { ask, dialog } = useConfirmDialog()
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
  const [detail, setDetail] = useState<Detail | null>(null)
  const [photo, setPhoto] = useState<string | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [action, setAction] = useState<'status' | 'export' | 'notify'>('status')
  const [nextStatus, setNextStatus] = useState('ACTIVE')
  const [message, setMessage] = useState('')
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)
  const [notifyError, setNotifyError] = useState<string | null>(null)
  const [bulkError, setBulkError] = useState<string | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [exportFormat, setExportFormat] = useState<'xlsx' | 'docx' | 'pdf'>('xlsx')
  const [toast, setToast] = useState<string | null>(notice ?? null)
  const [reloadKey, setReloadKey] = useState(0)
  const closeRef = useRef<HTMLButtonElement>(null)
  const exportRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const [exportOpen, setExportOpen] = useState(false)
  const [senders, setSenders] = useState<WhatsAppSender[]>([])
  const [senderId, setSenderId] = useState('')
  const [notifyResult, setNotifyResult] = useState<NotifyResult | null>(null)
  const notifyKey = useRef(crypto.randomUUID())

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setToast((current) => current === notice ? null : current), 4200)
    return () => window.clearTimeout(timer)
  }, [notice])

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
    void
  apiClient.getJson(`/api/v1/customers?${params.toString()}`).then((body) => {
      if (!active) return
      if (!isPage(body)) { setError(tx('No se pudo cargar esta información')); return }
      setData(body)
      setError(null)
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar esta información'))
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
    if (!bulkOpen) return
    notifyKey.current = crypto.randomUUID()
    setNotifyResult(null)
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !bulkBusy) setBulkOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [bulkOpen, bulkBusy])

  useEffect(() => {
    if (!bulkOpen || action !== 'notify') return
    const company = companyId || [...selected.values()][0]?.companyId
    const params = company ? `?companyId=${encodeURIComponent(company)}` : ''
    void
  apiClient.getJson(`/api/v1/whatsapp/sessions${params}`).then((body) => {
      const rows = Array.isArray(body) ? body.filter(isSender) : []
      setSenders(rows)
      setSenderId((current) => current && rows.some((row) => row.id === current && row.selectable) ? current : rows.find((row) => row.selectable)?.id ?? '')
    }).catch(() => { setSenders([]); setSenderId('') })
  }, [bulkOpen, action, companyId, selected])

  useEffect(() => {
    if (!menuId) return
    const close = (event: Event) => {
      const target = event.target
      if (target instanceof Element && (target.closest('.actions .menu') || target.closest('[data-row-menu]'))) return
      setMenuId(null)
    }
    document.addEventListener('mousedown', close)
    return () => {
      document.removeEventListener('mousedown', close)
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

  async function removeCustomer(id: string, name: string) {
    if (!(await ask({ title: tx('Eliminar cliente'), body: tx('Se dará de baja el cliente y dejará de mostrarse en el directorio.'), record: name, confirmLabel: tx('Eliminar'), tone: 'danger' }))) return
    try {
      await apiClient.deleteJson(`/api/v1/customers/${id}`)
      setDetail(null)
      setMenuId(null)
      setReloadKey((value) => value + 1)
      setToast(tx('Cliente eliminado.'))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo eliminar el cliente.'))
    }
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
        setToast(tx('Se exportaron {v0} clientes seleccionados.', { v0: ids.length }))
      } catch (caught) {
        setBulkError(caught instanceof ApiError ? caught.message : tx('No se pudo exportar la selección.'))
      } finally {
        setBulkBusy(false)
      }
      return
    }
    if (action === 'notify') {
      if (!message.trim()) { setNotifyError('Escribe el mensaje antes de continuar.'); return }
      if (!senderId) { setNotifyError('Seleccione un remitente de WhatsApp conectado.'); return }
      setBulkBusy(true)
      try {
        const body = await apiClient.postJson('/api/v1/customers/notify', {
          ids,
          message: message.trim(),
          whatsappSessionId: senderId,
          idempotencyKey: notifyKey.current,
        })
        if (!isNotify(body)) { setBulkError('No se pudo interpretar el resultado del envío.'); return }
        setNotifyResult(body)
        setToast(body.failed === 0 ? tx('Se enviaron {v0} mensajes por WhatsApp.', { v0: body.sent }) : tx('Se enviaron {v0} mensajes y {v1} fallaron.', { v0: body.sent, v1: body.failed }))
      } catch (caught) {
        setBulkError(caught instanceof ApiError ? caught.message : tx('No se pudo enviar la notificación.'))
      } finally {
        setBulkBusy(false)
      }
      return
    }
    if (action === 'status' && (nextStatus === 'SUSPENDED' || nextStatus === 'INACTIVE') && !reason.trim()) {
      setReasonError('Indique el motivo del cambio de estado.')
      return
    }
    setBulkBusy(true)
    try {
      const body = await apiClient.postJson('/api/v1/customers/bulk', {
        action: 'status',
        ids,
        status: nextStatus,
        reason: reason.trim() || undefined,
      })
      const result = isBulk(body) ? body : { updated: [], failed: ids.map((id) => ({ id, message: tx('Respuesta no reconocida') })) }
      if (result.failed.length === 0) setSelected(new Map())
      else setSelected((current) => {
        const next = new Map(current)
        for (const id of result.updated) next.delete(id)
        return next
      })
      setBulkOpen(false)
      setReloadKey((value) => value + 1)
      setToast(result.failed.length === 0 ? tx('{v0} clientes actualizados.', { v0: result.updated.length }) : tx('{v0} actualizados y {v1} no se pudieron actualizar.', { v0: result.updated.length, v1: result.failed.length }))
    } catch (caught) {
      setBulkError(caught instanceof ApiError ? caught.message : tx('No se pudo completar la operación.'))
    } finally {
      setBulkBusy(false)
    }
  }

  const chosen = [...selected.values()]
  return (
    <Workspace title={tx('Clientes')}>
      <div className="hisp-customers">
        <CustomersModuleHeader section={section} onSection={onSection} />
        <header className="heading">
          <div>
            <p className="sub">{tx('Fichas domésticas y corporativas de las empresas a las que tiene acceso. Los servicios se consultan desde cada ficha.')}</p>
          </div>
          <div className="heading-actions">
            <button ref={exportRef} type="button" className="btn export-btn" onClick={() => setExportOpen(true)}>
              <DownloadGlyph />
              {tx('Exportar')}
            </button>
            {canManage ? <button type="button" className="btn primary" onClick={onCreate}>{tx('＋ Registrar cliente')}</button> : null}
          </div>
        </header>
        {loading && !data ? <div className="kpis">{Array.from({ length: 4 }, (_, index) => <div key={index} className="skeleton" />)}</div> : (
          <div className="kpis">
            <Kpi kind="" overline="CARTERA COMERCIAL" label={tx('Total de clientes')} value={summary?.total} unit="clientes" left="Registros en el directorio" right="Vista general" />
            <Kpi kind=" kpi-home" overline="SEGMENTO RESIDENCIAL" label={tx('Clientes domésticos')} value={summary?.domestic} total={summary?.total} unit="clientes" right="Residenciales" />
            <Kpi kind=" kpi-business" overline="SEGMENTO EMPRESARIAL" label={tx('Clientes corporativos')} value={summary?.corporate} total={summary?.total} unit="clientes" right="Empresas y organizaciones" />
            <Kpi kind=" kpi-active" overline="ESTADO COMERCIAL" label={tx('Clientes activos')} value={summary?.active} total={summary?.total} unit="clientes" right={summary ? tx('{v0} suspendidos · {v1} inactivos', { v0: summary.suspended ?? 0, v1: summary.inactive }) : '—'} />
          </div>
        )}
        <section className="card">
          <div className="card-head">
            <div><div className="card-title">{tx('Directorio de clientes')}</div><div className="card-desc">{tx('Vista consolidada · Información organizada por ficha de cliente')}</div></div>
          </div>
          <div className="control-area">
            <div className="controls">
              <label className="search"><span>⌕</span><input value={draftQuery} placeholder={tx('Buscar por código, nombre, documento, teléfono o correo')} onChange={(event) => setDraftQuery(event.target.value)} /></label>
              <select value={type} onChange={(event) => { setType(event.target.value); setPage(1) }}><option value="">{tx('Todos los tipos')}</option><option value="DOMESTIC">{tx('Doméstico')}</option><option value="CORPORATE">{tx('Corporativo')}</option></select>
              <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="">{tx('Todos los estados')}</option><option value="ACTIVE">{tx('Activo')}</option><option value="SUSPENDED">{tx('Suspendido')}</option><option value="INACTIVE">{tx('Inactivo')}</option></select>
              {companies.length > 1 ? <select value={companyId} onChange={(event) => { setCompanyId(event.target.value); setPage(1) }}><option value="">{tx('Todas las empresas')}</option>{companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}</select> : <span />}
              <button type="button" className="tool-btn" onClick={reset}>{tx('↺ Limpiar')}</button>
            </div>
            <div className="filterline">
              <div className="tabs">
                <Tab label={tx('Todos')} count={summary?.total} active={tab === ''} onClick={() => { setTab(''); setPage(1) }} />
                <Tab label={tx('Domésticos')} count={summary?.domestic} active={tab === 'DOMESTIC'} onClick={() => { setTab('DOMESTIC'); setPage(1) }} />
                <Tab label={tx('Corporativos')} count={summary?.corporate} active={tab === 'CORPORATE'} onClick={() => { setTab('CORPORATE'); setPage(1) }} />
                <Tab label={tx('Activos')} count={summary?.active} active={tab === 'ACTIVE'} onClick={() => { setTab('ACTIVE'); setPage(1) }} />
              </div>
              <div className="filter-meta">{data ? `${total} resultados` : ''}</div>
            </div>
          </div>
          <div className="table-tools">
            <div className="left-tools"><label>{tx('Mostrar')}</label><select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select><label>registros</label></div>
            <div className="right-tools">
              <div className="columns-pop">
                <button type="button" className="tool-btn" onClick={() => setColumnsOpen((open) => !open)}>{tx('☷ Columnas')}</button>
                {columnsOpen ? <div className="columns-menu open"><strong>{tx('Mostrar u ocultar columnas')}</strong>{COLUMNS.map(([key, label]) => <label key={key}><input type="checkbox" checked={visible.has(key)} disabled={key === 'code' || key === 'name'} onChange={(event) => setVisible((current) => { const next = new Set(current); if (event.target.checked) next.add(key); else next.delete(key); return next })} /> {tx(label)}</label>)}</div> : null}
              </div>
              <ViewModeToggle listActive={view === 'table'} onList={() => setView('table')} onBlocks={() => setView('cards')} />
            </div>
          </div>
          {selected.size > 0 ? <div className="bulk-bar visible"><div className="bulk-summary"><span className="bulk-count">{selected.size}</span><span>{'clientes seleccionados'}</span></div><div className="bulk-actions"><button type="button" className="bulk-clear" onClick={() => setSelected(new Map())}>{tx('Quitar selección')}</button><button type="button" className="bulk-open" onClick={() => setBulkOpen(true)}>{tx('Gestionar selección →')}</button></div></div> : null}
          {error ? <p className="empty error" role="alert">{error} <button type="button" className="text-action" onClick={() => setReloadKey((value) => value + 1)}>{tx('Reintentar')}</button></p> : null}
          {directoryEmpty ? <div className="empty"><strong>{tx('Todavía no hay clientes')}</strong><p>{tx('La cartera autorizada no tiene fichas.')}</p>{canManage ? <button type="button" className="btn primary" onClick={onCreate}>{tx('Registrar primer cliente')}</button> : null}</div> : null}
          {filteredEmpty ? <div className="empty"><strong>{tx('No se encontraron clientes')}</strong><p>{tx('Modifique la búsqueda o los filtros para ver otros resultados.')}</p><button type="button" className="text-action" onClick={reset}>{tx('Limpiar filtros')}</button></div> : null}
          {!error && !directoryEmpty && !filteredEmpty && view === 'cards' ? <div className="cards-view visible">{items.map((item) => <Card key={item.id} item={item} canManage={canManage} canDelete={canDelete} onOpen={() => void
  openDetail(item.id)} onEdit={() => onEdit(item.id)} onDelete={() => void
  removeCustomer(item.id, item.displayName)} />)}</div> : null}
          {!error && !directoryEmpty && !filteredEmpty && view === 'table' ? (
            <div className={`table-scroll${menuId ? ' menu-open' : ''}`}>
              <table>
                <thead><tr>
                  <th className="sticky"><input type="checkbox" checked={allPage} ref={(node) => { if (node) node.indeterminate = somePage && !allPage }} aria-label={tx('Seleccionar la página actual')} onChange={(event) => togglePage(event.target.checked)} /></th>
                  {COLUMNS.filter((column) => visible.has(column[0])).map((column) => <th key={column[0]} className={column[0] === 'code' ? 'sticky-2' : undefined}>{tx(column[1])}</th>)}
                </tr></thead>
                <tbody>
                  {items.map((item) => (
                    <Fragment key={item.id}>
                      <tr className={selected.has(item.id) ? 'selected' : undefined}>
                        <td className="sticky"><input type="checkbox" checked={selected.has(item.id)} aria-label={tx('Seleccionar {v0}', { v0: item.code })} onChange={() => toggle(item)} /></td>
                        {COLUMNS.filter((column) => visible.has(column[0])).map((column) => <td key={column[0]} className={column[0] === 'code' ? 'sticky-2' : column[0] === 'actions' ? 'actions-cell' : undefined}>{cell(item, column[0], { open: openRow === item.id, canManage, canDelete, onOpen: () => { setMenuId(null); void
  openDetail(item.id) }, onEdit: () => onEdit(item.id), onExpand: () => setOpenRow(openRow === item.id ? null : item.id), menu: menuId === item.id, onMenu: (event) => { event.stopPropagation(); setMenuId(menuId === item.id ? null : item.id) }, onDeactivate: () => { setMenuId(null); setSelected(new Map([[item.id, item]])); setAction('status'); setBulkOpen(true) }, onDelete: () => { setMenuId(null); void
  removeCustomer(item.id, item.displayName) } })}</td>)}
                      </tr>
                      {openRow === item.id ? <tr className="expand-row"><td colSpan={visible.size + 1}><div className="detail-grid"><Field label={tx('Dirección registrada')} value={item.installationAddress} /><Field label={tx('Empresa responsable')} value={item.companyName} /><Field label={tx('Servicio o plan')} value={item.planName} /><Field label={tx('Fecha de registro')} value={formatDay(item.createdAt)} /></div></td></tr> : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <div className="foot"><span>{tx('Mostrando')} {from}–{to} de {total} registros</span><div className="pagination"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>‹</button><button type="button" className="current">{page}</button><button type="button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>›</button></div></div>
        </section>
        {detail ? <>
          <div className="overlay" onClick={() => setDetail(null)} />
          <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
            <div className="drawer-top"><div><div className="drawer-kicker">{tx('FICHA INTEGRAL DEL CLIENTE')}</div><div className="drawer-title" id={titleId}>{tx('Detalle del cliente')}</div></div><button ref={closeRef} type="button" className="icon-btn" aria-label={tx('Cerrar')} onClick={() => setDetail(null)}>×</button></div>
            <div className="drawer-scroll">
              <section className="profile-hero"><div className="profile-initial">{initials(detail.displayName)}</div><div><h2>{detail.displayName}</h2><p>{detail.code}</p><div className="cc-badges"><Badge value={typeLabel(detail.customerType)} /> <Badge value={statusLabel(detail)} /></div></div><div style={{ marginLeft: 'auto' }}><div>{'EMPRESA'}</div><b>{detail.companyName ?? companies.find((company) => company.companyId === detail.companyId)?.legalName ?? '—'}</b></div></section>
              <Section title={tx('Identificación')} note="Información general"><Field label={tx('Código')} value={detail.code} /><Field label={tx('Tipo de cliente')} value={typeLabel(detail.customerType)} /><Field label={tx('Documento')} value={`${detail.documentType} ${detail.documentNumber}`} /><Field label={tx('Nombre o razón social')} value={detail.displayName} /></Section>
              <Section title={tx('Contacto')} note="Datos registrados"><Field label={tx('Teléfono')} value={detail.phone} /><Field label={tx('Correo electrónico')} value={detail.email} />{detail.contacts.map((contact) => <Field key={contact.id} label={contact.role || tx('Contacto')} value={[contact.name, contact.phone, contact.email].filter(Boolean).join(' · ')} />)}</Section>
              <Section title={tx('Dirección del servicio')}><Field label={tx('Departamento')} value={detail.department} /><Field label={tx('Provincia')} value={detail.province} /><Field label={tx('Distrito')} value={detail.district} /><Field label={tx('Dirección')} value={detail.installationAddress} /><Field label={tx('Zona')} value={detail.zone} /><Field label={tx('Coordenadas')} value={detail.latitude && detail.longitude ? `${detail.latitude}, ${detail.longitude}` : null} /></Section>
              <Section title={tx('Ubicación y vivienda')} note="Solo datos registrados" wide>
                <div className="location-layout">
                  <div className="location-block">
                    <p className="location-title">{tx('Ubicación del cliente')}</p>
                    {detail.latitude && detail.longitude ? <SavedMap latitude={detail.latitude} longitude={detail.longitude} /> : <div className="map-box">{tx('Sin ubicación registrada')}</div>}
                  </div>
                  <div className="location-block">
                    <p className="location-title">{tx('Fotografía de la vivienda')}</p>
                    <div className="photo-box">{photo ? <img src={photo} alt={tx('Fotografía del domicilio')} /> : tx('Sin fotografía registrada')}</div>
                  </div>
                </div>
              </Section>
              <Section title={tx('Servicios asociados')} note="Relación comercial" wide>{renderServices(detail.id, async () => openDetail(detail.id), detail.services)}</Section>
              <Section title={tx('Información adicional')}><Field label={tx('Registro')} value={formatStamp(detail.createdAt)} /><Field label={tx('Actualización')} value={formatStamp(detail.updatedAt)} /><Field label={tx('Observaciones')} value={detail.notes} /></Section>
            </div>
            {canManage || canDelete ? <div className="drawer-footer">{canDelete ? <button type="button" className="btn" onClick={() => void
  removeCustomer(detail.id, detail.displayName)}>{tx('Eliminar')}</button> : null}{canManage ? <button type="button" className="btn primary" onClick={() => onEdit(detail.id)}>{tx('Editar ficha')}</button> : null}</div> : null}
          </aside>
        </> : null}
        {dialog}
        {bulkOpen ? <div className="overlay strong bulk-overlay" onClick={(event) => { if (event.target === event.currentTarget && !bulkBusy) setBulkOpen(false) }} onKeyDown={(event) => { if (event.key === 'Escape' && !bulkBusy) setBulkOpen(false) }}>
          <section className="modal bulk-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
            <div className="modal-head bulk-head">
              <div>
                <div className="bulk-kicker">{tx('GESTIÓN DE CARTERA')}</div>
                <h2 className="modal-title" id={titleId}>{tx('Acciones para clientes seleccionados')}</h2>
                <p className="bulk-desc">{tx('Elige una operación. Se aplicará únicamente a los registros seleccionados.')}</p>
              </div>
              <button type="button" className="bulk-close" aria-label={tx('Cerrar ventana')} onClick={() => { if (!bulkBusy) setBulkOpen(false) }}>×</button>
            </div>
            <div className="modal-body bulk-body">
              <div className="bulk-selection">
                <strong>{chosen.length} {chosen.length === 1 ? 'cliente seleccionado' : 'clientes seleccionados'}</strong>
              </div>
              <div className="option-grid">
                <Option name="status" current={action} set={setAction} title={tx('Cambiar estado comercial')} text="Activar, suspender o inactivar los clientes seleccionados" />
                <Option name="export" current={action} set={setAction} title={tx('Exportar selección')} text="Descargar únicamente los clientes marcados" />
                <Option name="notify" current={action} set={setAction} title={tx('Preparar notificación')} text="Enviar un mensaje de WhatsApp a los clientes seleccionados" />
              </div>
              {action === 'status' ? <div className="field"><label htmlFor="bulk-status">{tx('Nuevo estado')}</label><select id="bulk-status" value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}><option value="ACTIVE">{tx('Activo')}</option><option value="SUSPENDED">{tx('Suspendido')}</option><option value="INACTIVE">{tx('Inactivo')}</option></select></div> : null}
              {action === 'status' && (nextStatus === 'SUSPENDED' || nextStatus === 'INACTIVE') ? <div className="field"><label htmlFor="bulk-reason">{tx('Motivo del cambio (obligatorio)')}</label><textarea id="bulk-reason" value={reason} maxLength={500} onChange={(event) => { setReason(event.target.value); setReasonError(null) }} />{reasonError ? <p className="error" role="alert">{reasonError}</p> : null}</div> : null}
              {action === 'export' ? <div className="field"><label>{tx('Formato del archivo')}</label><div className="bulk-formats">{([['xlsx', 'Excel'], ['docx', 'Word'], ['pdf', 'PDF']] as const).map(([id, label]) => <label key={id} className={exportFormat === id ? 'bulk-format active' : 'bulk-format'}><input type="radio" name="bulk-export-format" checked={exportFormat === id} onChange={() => setExportFormat(id)} />{label}</label>)}</div></div> : null}
              {action === 'notify' ? <div className="field"><label htmlFor="bulk-sender">{tx('Remitente de WhatsApp')}</label><select id="bulk-sender" value={senderId} onChange={(event) => setSenderId(event.target.value)}><option value="">{tx('Seleccione un remitente conectado')}</option>{senders.map((sender) => <option key={sender.id} value={sender.id} disabled={!sender.selectable}>{sender.label}{sender.phoneMasked ? ` · ${sender.phoneMasked}` : ''}{sender.selectable ? '' : tx(' · no disponible')}</option>)}</select><label htmlFor="bulk-message">{tx('Mensaje de notificación')}</label><textarea id="bulk-message" value={message} maxLength={1000} onChange={(event) => { setMessage(event.target.value); setNotifyError(null) }} placeholder={tx('Escribe el contenido de la notificación...')} /><p className="card-desc">{chosen.length} {chosen.length === 1 ? tx('destinatario recibirá') : tx('destinatarios recibirán')} {tx('el mensaje con el teléfono registrado en su ficha.')}</p>{notifyError ? <p className="error" role="alert">{notifyError}</p> : null}{notifyResult ? <div className="notify-result"><p>{tx('Enviados:')} {notifyResult.sent} {tx('· Fallidos:')} {notifyResult.failed}</p>{notifyResult.items.map((item) => <p key={item.customerId}>{item.customerName} · {item.status === 'SENT' ? tx('Enviado') : item.errorMessage || tx('Fallido')}</p>)}</div> : null}</div> : null}
              {bulkError ? <p className="error" role="alert">{bulkError}</p> : null}
            </div>
            <div className="modal-foot bulk-foot">
              <button type="button" className="btn" disabled={bulkBusy} onClick={() => setBulkOpen(false)}>{tx('Cancelar')}</button>
              <button type="button" className="bulk-confirm" disabled={bulkBusy || (action === 'notify' && Boolean(notifyResult))} onClick={() => void
  applyBulk()}>{bulkBusy ? tx('Procesando…') : action === 'export' ? tx('Exportar selección') : action === 'notify' ? tx('Enviar por WhatsApp') : tx('Confirmar cambio')}</button>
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
      ? tx('{v0}% de la cartera', { v0: ((value / total) * 100).toFixed(1) })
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

function Card({ item, canManage, canDelete, onOpen, onEdit, onDelete }: { item: Item; canManage: boolean; canDelete: boolean; onOpen: () => void; onEdit: () => void; onDelete: () => void }) {
  return <article className="client-card"><div className="cc-head"><div className="cc-avatar">{initials(item.displayName)}</div><div><div className="cc-name">{item.displayName}</div><div className="cc-code">{item.code} · {item.documentType} {item.documentNumber}</div></div></div><div className="cc-badges"><Badge value={typeLabel(item.customerType)} /><Badge value={statusLabel(item)} /></div><div className="cc-data"><Field label={tx('Teléfono')} value={item.phone} /><Field label={tx('Distrito')} value={item.district} /><Field label={tx('Correo')} value={item.email} /><Field label={tx('Servicio')} value={item.planName} /></div><div className="cc-actions"><span className="cc-company">{item.companyName ?? '—'}</span><span className="cc-buttons"><button type="button" className="btn primary" onClick={onOpen}>{tx('Ver ficha completa')}</button>{canManage ? <button type="button" className="btn" onClick={onEdit}>{tx('Editar')}</button> : null}{canDelete ? <button type="button" className="btn" onClick={onDelete}>{tx('Eliminar')}</button> : null}</span></div></article>
}

function cell(item: Item, key: string, actions: { open: boolean; canManage: boolean; canDelete: boolean; onOpen: () => void; onEdit: () => void; onExpand: () => void; menu: boolean; onMenu: (event: MouseEvent<HTMLButtonElement>) => void; onDeactivate: () => void; onDelete: () => void }) {
  if (key === 'code')
  return <button type="button" className="text-action code" onClick={actions.onOpen}>{item.code}</button>
  if (key === 'name')
  return <div className="client"><div className="avatar">{initials(item.displayName)}</div><div><b>{item.displayName}</b><small>{item.customerType === 'CORPORATE' ? tx('Cliente corporativo') : tx('Cliente residencial')}</small></div></div>
  if (key === 'type')
  return <Badge value={typeLabel(item.customerType)} />
  if (key === 'document')
  return `${item.documentType} · ${item.documentNumber}`
  if (key === 'status')
  return <Badge value={statusLabel(item)} />
  if (key === 'phone')
  return item.phone || '—'
  if (key === 'email')
  return item.email
  if (key === 'company')
  return item.companyName || '—'
  if (key === 'district')
  return item.district || '—'
  if (key === 'address')
  return item.installationAddress || '—'
  if (key === 'plan')
  return item.planName || '—'
  if (key === 'created')
  return formatDay(item.createdAt)
  return <div className="actions"><button type="button" className="icon-btn" title={tx('Vista rápida')} onClick={actions.onExpand}>{actions.open ? '⌃' : '⌄'}</button>{actions.canManage ? <button type="button" className="icon-btn" title={tx('Editar')} onClick={actions.onEdit}>✎</button> : null}<span className="menu-anchor"><button type="button" className="icon-btn" title={tx('Más opciones')} data-row-menu="" aria-expanded={actions.menu} onClick={actions.onMenu}>⋯</button>{actions.menu ? <div className="menu" role="menu"><button type="button" onClick={actions.onOpen}>{tx('Ver ficha')}</button>{actions.canManage ? <button type="button" onClick={actions.onDeactivate}>{tx('Cambiar estado comercial')}</button> : null}{actions.canDelete ? <button type="button" onClick={actions.onDelete}>{tx('Eliminar')}</button> : null}</div> : null}</span></div>
}

function Section({ title, note, children, wide = false }: { title: string; note?: string; children: ReactNode; wide?: boolean }) {
  return <section className="drawer-section"><div className="cc-actions"><b>{title}</b><span className="card-desc">{note}</span></div><div className={wide ? 'info-grid wide' : 'info-grid'}>{children}</div></section>
}
function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return <div className="info-item"><label>{label}</label><b>{value || tx('No registrado')}</b></div>
}
function Badge({ value }: { value: string }) {
  const kind = value === 'Doméstico' ? 'dom' : value === 'Corporativo' ? 'corp' : value === 'Activo' ? 'active' : value === 'Suspendido' ? 'suspended' : 'inactive'
  return <span className={`badge ${kind}`}>{value}</span>
}
function Option({ name, current, set, title, text }: { name: 'status' | 'export' | 'notify'; current: string; set: (value: 'status' | 'export' | 'notify') => void; title: string; text: string }) {
  return <label className={current === name ? 'option active' : 'option'}><input type="radio" name="bulk-action" checked={current === name} onChange={() => set(name)} /><span><b>{title}</b><small>{text}</small></span></label>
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
    void
  loadGoogleMapsApi().then(() => {
      if (cancelled || !ref.current) return
      const maps = getGoogleMapsApi()
      if (!maps) { setFailed(true); return }
      const map = new maps.Map(ref.current, { center: { lat, lng }, zoom: 16, streetViewControl: false, mapTypeControl: false })
      new maps.Marker({ position: { lat, lng }, map })
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [latitude, longitude])
  if (failed)
  return <div className="map-box">{tx('Sin ubicación registrada')}</div>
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
function typeLabel(value: string) { return value === 'CORPORATE' ? tx('Corporativo') : tx('Doméstico') }
function statusLabel(item: { commercialStatus?: string; isActive: boolean }) {
  if (item.commercialStatus === 'SUSPENDED')
  return tx('Suspendido')
  if (item.commercialStatus === 'INACTIVE' || (!item.commercialStatus && !item.isActive))
  return tx('Inactivo')
  return tx('Activo')
}
function initials(name: string) { return name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'CL' }
function formatDay(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('es-PE', { timeZone: platformTimeZone() }).format(date) }
function formatStamp(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('es-PE', { timeZone: platformTimeZone() }) }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }
function isPage(value: unknown): value is PageData { return isRecord(value) && Array.isArray(value.items) && isRecord(value.summary) && typeof value.total === 'number' }
function isDetail(value: unknown): value is Detail { return isRecord(value) && typeof value.id === 'string' && typeof value.displayName === 'string' && Array.isArray(value.services) }
function isBulk(value: unknown): value is { updated: string[]; failed: Array<{ id: string; message: string }> } { return isRecord(value) && Array.isArray(value.updated) && Array.isArray(value.failed) }
function isSender(value: unknown): value is WhatsAppSender { return isRecord(value) && typeof value.id === 'string' && typeof value.label === 'string' && typeof value.selectable === 'boolean' }
function isNotify(value: unknown): value is NotifyResult { return isRecord(value) && typeof value.sent === 'number' && typeof value.failed === 'number' && Array.isArray(value.items) }
