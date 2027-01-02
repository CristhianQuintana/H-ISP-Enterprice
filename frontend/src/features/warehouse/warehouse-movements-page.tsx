import { useEffect, useMemo, useRef, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './warehouse-movements.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type Person = { id: string; name: string; initials: string; documentNumber: string; jobTitle: string; area: string | null }
type Site = { id: string; name: string }
type Registrar = { id: string; name: string }
type ListItem = {
  id: string
  code: string
  movementType: string
  movementAt: string
  warehouseName: string
  origin: string
  reasonLabel: string | null
  status: string
  returnStatus: string
  statusLabel: string
  productSummary: string
  itemCount: number
  quantityTotal: string
  unitHint: string
  responsibles: Person[]
  registeredBy: string
  sourceCode: string | null
}
type DetailItem = {
  id: string
  productId: string
  name: string
  brand: string | null
  model: string | null
  sku: string
  serialNumber: string | null
  qrCode: string | null
  quantity: string
  unit: string
  condition: string | null
  sourceItemId: string | null
}
type Detail = ListItem & {
  warehouseId: string
  notes: string | null
  reference: string | null
  destination: string | null
  destinationDetail: string | null
  requiresReturn: boolean
  expectedReturnAt: string | null
  sourceMovementId: string | null
  createdAt: string
  confirmedAt: string | null
  confirmedBy: string | null
  items: DetailItem[]
  history: Array<{ id: string; action: string; createdAt: string; userName: string | null }>
}
type ProductHit = {
  productId: string
  name: string
  sku: string
  brand: string | null
  model: string | null
  serialNumber: string | null
  qrCode: string | null
  requiresSerial: boolean
  unit: string
  stock: string
}
type SelectedProduct = ProductHit & { key: string; quantity: string }
type Returnable = {
  id: string
  productId: string
  name: string
  brand: string | null
  model: string | null
  sku: string
  serialNumber: string | null
  qrCode: string | null
  quantityOut: string
  pendingQuantity: string
  stock: string
  unit: string
}
type Indicators = { periodMovements: number; deliveredQuantity: string; pendingReturns: number; mobileMovements: number }
type Direction = 'OUT' | 'IN'
type Chip = 'all' | 'pending' | 'delivered' | 'returned'

const PAGE_SIZES = [5, 10, 20]
const SEARCH_PAGE_SIZE = 3
const EXIT_REASONS = [
  ['ASSIGNMENT', 'Asignación a técnico'],
  ['OPERATIONAL', 'Uso operativo'],
  ['INSTALLATION', 'Instalación'],
  ['LOAN', 'Préstamo'],
  ['CONSUMPTION', 'Consumo'],
  ['TRANSFER', 'Traslado'],
  ['WRITE_OFF', 'Baja / merma'],
] as const
const DESTINATIONS = ['Trabajo de campo', 'Instalación de cliente', 'Mantenimiento de red', 'Uso interno', 'Otro']
const CONDITIONS = [
  ['OPERATIVE', 'Operativo'],
  ['OBSERVATIONS', 'Con observaciones'],
  ['DAMAGED', 'Malogrado'],
] as const

export function WarehouseMovementsPage({ companyId, canManage }: { companyId: string; canManage: boolean }) {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const registrarName = session?.user.email.split('@')[0]?.trim() ?? ''
  const registrarError = session && !registrarName ? tx('La cuenta autenticada no tiene un nombre de usuario disponible.') : null
  const [sites, setSites] = useState<Site[]>([])
  const [registrars, setRegistrars] = useState<Registrar[]>([])
  const [indicators, setIndicators] = useState<Indicators | null>(null)
  const [rows, setRows] = useState<ListItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [code, setCode] = useState('')
  const [product, setProduct] = useState('')
  const [movementType, setMovementType] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [status, setStatus] = useState('')
  const [origin, setOrigin] = useState('')
  const [responsibleId, setResponsibleId] = useState('')
  const [registeredByUserId, setRegisteredByUserId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [chip, setChip] = useState<Chip>('all')
  const [staffOptions, setStaffOptions] = useState<Person[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [registerOpen, setRegisterOpen] = useState(false)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [returnSourceId, setReturnSourceId] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    const company = companyId ? `?companyId=${companyId}` : ''
    void
  apiClient.getJson(`/api/v1/warehouse/sites${company}`).then((body) => {
      setSites(asSites(body))
    }).catch(() => setSites([]))
    void
  apiClient.getJson(`/api/v1/warehouse/movements/registrars${company}`).then((body) => {
      setRegistrars(asRegistrars(body))
    }).catch(() => setRegistrars([]))
    void
  apiClient.getJson(`/api/v1/warehouse/staff${company}`).then((body) => {
      setStaffOptions(asPeople(body))
    }).catch(() => setStaffOptions([]))
  }, [companyId, reload])

  useEffect(() => {
    const params = listParams({ companyId, warehouseId, page, pageSize, q: debounced, code, product, movementType, status, origin, responsibleId, registeredByUserId, from, to, chip })
    setLoading(true)
    void
  Promise.all([
      apiClient.getJson(`/api/v1/warehouse/movements/documents?${params}`),
      apiClient.getJson(`/api/v1/warehouse/movements/indicators?${indicatorParams(companyId, warehouseId)}`),
    ]).then(([listBody, indicatorBody]) => {
      const list = readList(listBody)
      setRows(list.items)
      setTotal(list.total)
      setIndicators(readIndicators(indicatorBody))
      setError(null)
    }).catch((caught: unknown) => {
      setError(messageOf(caught, tx('No se pudieron cargar los movimientos de almacén.')))
    }).finally(() => setLoading(false))
  }, [companyId, warehouseId, page, pageSize, debounced, code, product, movementType, status, origin, responsibleId, registeredByUserId, from, to, chip, reload])

  const pages = Math.max(1, Math.ceil(total / pageSize))
  const fromRow = total === 0 ? 0 : (page - 1) * pageSize + 1
  const toRow = Math.min(page * pageSize, total)
  const monthLabel = useMemo(() => new Date().toLocaleString('es-PE', { month: 'long' }), [])

  function resetFilters() {
    setQuery('')
    setCode('')
    setProduct('')
    setMovementType('')
    setWarehouseId('')
    setStatus('')
    setOrigin('')
    setResponsibleId('')
    setRegisteredByUserId('')
    setFrom('')
    setTo('')
    setChip('all')
    setPage(1)
  }

  async function openDetail(id: string) {
    try {
      setDetail(readDetail(await apiClient.getJson(`/api/v1/warehouse/movements/documents/${id}`)))
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo consultar el detalle del movimiento.')))
    }
  }

  return (
    <section className="hisp-movements">
      <header className="pagehead">
        <div>
          <p className="eyebrow">{tx('GESTIÓN LOGÍSTICA')}</p>
          <h2>{tx('Movimientos de almacén')}</h2>
          <p>{tx('Controla las entradas y salidas de productos y equipos, sus responsables, devoluciones y actualización del inventario.')}</p>
        </div>
        {canManage ? <button type="button" className="btn primary" onClick={() => { setReturnSourceId(null); setRegisterOpen(true) }}>{tx('+ Registrar movimiento')}</button> : null}
      </header>

      <div className="metrics">
        <article className="metric"><label>{tx('Movimientos del periodo')}</label><strong>{indicators?.periodMovements ?? '—'}</strong><small>{tx('Registros generados en')} {monthLabel}</small></article>
        <article className="metric green"><label>{tx('Productos entregados')}</label><strong>{indicators ? formatQty(indicators.deliveredQuantity) : '—'}</strong><small>{tx('Unidades y equipos retirados')}</small></article>
        <article className="metric gold"><label>{tx('Pendientes de devolución')}</label><strong>{indicators?.pendingReturns ?? '—'}</strong><small>{tx('Equipos entregados temporalmente')}</small></article>
        <article className="metric purple"><label>{tx('Registradas desde la app')}</label><strong>{indicators?.mobileMovements ?? '—'}</strong><small>{tx('Salidas reportadas por técnicos')}</small></article>
      </div>

      <div className="panel">
        {error ? <p className="alert" role="alert">{error}</p> : null}
        {notice ? <p className="ok" role="status">{notice}</p> : null}
        <div className="filters">
          <div className="filter-row filter-row-primary">
            <label className="filter-field filter-search" htmlFor="movement-search">{tx('Búsqueda general')}
              <input id="movement-search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder={tx('Código, producto, SKU, serie/QR o responsable')} />
            </label>
            <label className="filter-field" htmlFor="movement-type">{tx('Tipo de movimiento')}
              <select id="movement-type" value={movementType} onChange={(event) => { setMovementType(event.target.value); setPage(1) }}>
                <option value="">{tx('Todos los tipos')}</option>
                <option value="OUT">{tx('Salida')}</option>
                <option value="IN">{tx('Entrada')}</option>
              </select>
            </label>
            <label className="filter-field" htmlFor="movement-from">{tx('Fecha desde')}
              <input id="movement-from" type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1) }} />
            </label>
            <label className="filter-field" htmlFor="movement-to">{tx('Fecha hasta')}
              <input id="movement-to" type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1) }} />
            </label>
          </div>
          <div className="filter-row filter-row-secondary">
            <label className="filter-field" htmlFor="movement-code">{tx('Código')}
              <input id="movement-code" value={code} onChange={(event) => { setCode(event.target.value); setPage(1) }} placeholder={tx('Código')} />
            </label>
            <label className="filter-field" htmlFor="movement-product">{tx('Producto')}
              <input id="movement-product" value={product} onChange={(event) => { setProduct(event.target.value); setPage(1) }} placeholder={tx('Producto, SKU o serie/QR')} />
            </label>
            <label className="filter-field" htmlFor="movement-warehouse">{tx('Almacén')}
              <select id="movement-warehouse" value={warehouseId} onChange={(event) => { setWarehouseId(event.target.value); setPage(1) }}>
                <option value="">{tx('Todos los almacenes')}</option>
                {sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
              </select>
            </label>
            <label className="filter-field" htmlFor="movement-responsible">{tx('Responsable')}
              <select id="movement-responsible" value={responsibleId} onChange={(event) => { setResponsibleId(event.target.value); setPage(1) }}>
                <option value="">{tx('Todos los responsables')}</option>
                {staffOptions.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </label>
            <label className="filter-field" htmlFor="movement-registrar">{tx('Registrador')}
              <select id="movement-registrar" value={registeredByUserId} onChange={(event) => { setRegisteredByUserId(event.target.value); setPage(1) }}>
                <option value="">{tx('Todos los registradores')}</option>
                {registrars.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
              </select>
            </label>
            <label className="filter-field" htmlFor="movement-origin">{tx('Origen')}
              <select id="movement-origin" value={origin} onChange={(event) => { setOrigin(event.target.value); setPage(1) }}>
                <option value="">{tx('Todos los orígenes')}</option>
                <option value="WEB">{tx('Registro de almacén')}</option>
                <option value="MOBILE">{tx('Aplicación móvil')}</option>
              </select>
            </label>
            <label className="filter-field" htmlFor="movement-status">{tx('Estado')}
              <select id="movement-status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
                <option value="">{tx('Todos los estados')}</option>
                <option value="DRAFT">{tx('Pendiente de confirmación')}</option>
                <option value="CONFIRMED">{tx('Confirmado')}</option>
                <option value="VOIDED">{tx('Anulado')}</option>
              </select>
            </label>
            <div className="filter-actions">
              <button type="button" className="btn" onClick={resetFilters}>{tx('Limpiar filtros')}</button>
            </div>
          </div>
        </div>
        <div className="chips">
          <button type="button" className={`chip ${chip === 'all' ? 'active' : ''}`} onClick={() => { setChip('all'); setPage(1) }}>{tx('Todos')}</button>
          <button type="button" className={`chip ${chip === 'pending' ? 'active' : ''}`} onClick={() => { setChip('pending'); setPage(1) }}>{tx('Pendientes de devolución')}</button>
          <button type="button" className={`chip ${chip === 'delivered' ? 'active' : ''}`} onClick={() => { setChip('delivered'); setPage(1) }}>{tx('Entregadas')}</button>
          <button type="button" className={`chip ${chip === 'returned' ? 'active' : ''}`} onClick={() => { setChip('returned'); setPage(1) }}>{tx('Devueltas')}</button>
        </div>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>{tx('CÓDIGO / FECHA')}</th>
                <th>TIPO</th>
                <th>{tx('PRODUCTO(S)')}</th>
                <th>{'CANTIDAD'}</th>
                <th>{'RESPONSABLE'}</th>
                <th>{tx('ALMACÉN')}</th>
                <th>{tx('REGISTRÓ')}</th>
                <th>{'ESTADO'}</th>
                <th>{'ACCIONES'}</th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? <tr><td colSpan={9} className="empty">{tx('Cargando movimientos...')}</td></tr> : null}
              {!loading && rows.length === 0 ? <tr><td colSpan={9} className="empty"><strong>{tx('No hay movimientos para estos filtros')}</strong>{tx('Registra una salida o una devolución para actualizar el inventario.')}</td></tr> : null}
              {rows.map((row) => (
                <tr key={row.id}>
                  <td><span className="strong">{row.code}</span><div className="muted">{formatDateTime(row.movementAt)}</div></td>
                  <td><span className={`tag ${row.movementType === 'IN' ? 'in' : 'review'}`}>{row.movementType === 'IN' ? tx('Entrada') : tx('Salida')}</span></td>
                  <td><span className="strong">{row.productSummary}</span><div className="muted">{row.itemCount} {row.itemCount === 1 ? tx('ítem') : tx('ítems')}{row.sourceCode ? tx(' · Origen {v0}', { v0: row.sourceCode }) : ''}</div></td>
                  <td><b>{formatQty(row.quantityTotal)} {row.unitHint}</b></td>
                  <td>{row.responsibles[0] ? <><span className="strong">{row.responsibles[0].name}</span><div className="muted">{row.responsibles.map((person) => person.jobTitle).join(', ')}</div></> : '—'}</td>
                  <td>{row.warehouseName}</td>
                  <td>{row.registeredBy}<div className="muted">{row.origin === 'MOBILE' ? tx('Aplicación móvil') : tx('Registro de almacén')}</div></td>
                  <td><span className={`tag ${statusTone(row)}`}>{row.statusLabel}</span></td>
                  <td><button type="button" className="iconbtn" onClick={() => void
  openDetail(row.id)}>{tx('Ver detalle')}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <div className="pageinfo">{tx('Mostrando')} {fromRow}–{toRow} de {total} {tx('registros · Página')} {page} de {pages}</div>
          <div className="pages">
            <label>{tx('Filas por página')}
              <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}>
                {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>{tx('Anterior')}</button>
            <b>{page} / {pages}</b>
            <button type="button" className="btn" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>{tx('Siguiente')}</button>
          </div>
        </div>
      </div>

      {registerOpen ? (
        <RegisterModal
          companyId={companyId}
          canManage={canManage}
          registrarName={registrarName}
          registrarError={registrarError}
          sites={sites}
          initialSourceId={returnSourceId}
          onClose={() => setRegisterOpen(false)}
          onSaved={(message) => {
            setRegisterOpen(false)
            setNotice(message)
            setReload((value) => value + 1)
            setPage(1)
          }}
        />
      ) : null}

      {detail ? (
        <DetailModal
          detail={detail}
          canManage={canManage}
          onClose={() => setDetail(null)}
          onReturn={() => {
            setReturnSourceId(detail.id)
            setDetail(null)
            setRegisterOpen(true)
          }}
          onChanged={(next, message) => {
            setDetail(next)
            setNotice(message)
            setReload((value) => value + 1)
          }}
        />
      ) : null}
    </section>
  )
}

function RegisterModal({
  companyId, canManage, registrarName, registrarError, sites, initialSourceId, onClose, onSaved,
}: {
  companyId: string
  canManage: boolean
  registrarName: string
  registrarError: string | null
  sites: Site[]
  initialSourceId: string | null
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const { ask, dialog } = useConfirmDialog()
  const [direction, setDirection] = useState<Direction>(initialSourceId ? 'IN' : 'OUT')
  const [movementAt, setMovementAt] = useState(toLocalInput(new Date()))
  const [warehouseId, setWarehouseId] = useState(sites[0]?.id ?? '')
  const [reason, setReason] = useState<(typeof EXIT_REASONS)[number][0]>('ASSIGNMENT')
  const [destination, setDestination] = useState(DESTINATIONS[0] ?? 'Trabajo de campo')
  const [destinationDetail, setDestinationDetail] = useState('')
  const [notes, setNotes] = useState('')
  const [requiresReturn, setRequiresReturn] = useState(true)
  const [expectedReturnAt, setExpectedReturnAt] = useState('')
  const [staffQuery, setStaffQuery] = useState('')
  const [staffHits, setStaffHits] = useState<Person[]>([])
  const [staffOpen, setStaffOpen] = useState(false)
  const [staffLoading, setStaffLoading] = useState(false)
  const [staffPage, setStaffPage] = useState(1)
  const [selectedStaff, setSelectedStaff] = useState<Person[]>([])
  const [productQuery, setProductQuery] = useState('')
  const [productHits, setProductHits] = useState<ProductHit[]>([])
  const [productOpen, setProductOpen] = useState(false)
  const [productLoading, setProductLoading] = useState(false)
  const [productPage, setProductPage] = useState(1)
  const staffPickerRef = useRef<HTMLDivElement>(null)
  const productPickerRef = useRef<HTMLDivElement>(null)
  const [selectedProducts, setSelectedProducts] = useState<SelectedProduct[]>([])
  const [outQuery, setOutQuery] = useState('')
  const [outHits, setOutHits] = useState<ListItem[]>([])
  const [outOpen, setOutOpen] = useState(false)
  const [outLoading, setOutLoading] = useState(false)
  const [source, setSource] = useState<Detail | null>(null)
  const [returnItems, setReturnItems] = useState<Array<Returnable & { quantityIn: string; condition: string }>>([])
  const [returnNotes, setReturnNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const dirty = selectedStaff.length > 0 || selectedProducts.length > 0 || notes.trim() !== '' || source !== null || returnNotes.trim() !== ''
  const skipReturn = reason === 'CONSUMPTION' || reason === 'WRITE_OFF'
  const staffQueryReady = staffQuery.trim().length > 0
  const productQueryReady = productQuery.trim().length > 0
  const staffPages = Math.max(1, Math.ceil(staffHits.length / SEARCH_PAGE_SIZE))
  const productPages = Math.max(1, Math.ceil(productHits.length / SEARCH_PAGE_SIZE))
  const staffCurrentPage = Math.min(staffPage, staffPages)
  const productCurrentPage = Math.min(productPage, productPages)
  const staffVisible = staffHits.slice((staffCurrentPage - 1) * SEARCH_PAGE_SIZE, staffCurrentPage * SEARCH_PAGE_SIZE)
  const productVisible = productHits.slice((productCurrentPage - 1) * SEARCH_PAGE_SIZE, productCurrentPage * SEARCH_PAGE_SIZE)
  const showStaffResults = staffOpen && staffQueryReady
  const showProductResults = productOpen && productQueryReady

  useEffect(() => {
    if (!warehouseId && sites[0]) setWarehouseId(sites[0].id)
  }, [sites, warehouseId])

  useEffect(() => {
    if (!initialSourceId) return
    void
  loadSource(initialSourceId)
  }, [initialSourceId])

  useEffect(() => {
    const text = staffQuery.trim()
    if (!text) {
      setStaffHits([])
      setStaffLoading(false)
      setStaffOpen(false)
      setStaffPage(1)
      return
    }
    setStaffPage(1)
    setStaffLoading(true)
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams()
      if (companyId) params.set('companyId', companyId)
      params.set('q', text)
      void
  apiClient.getJson(`/api/v1/warehouse/staff?${params}`).then((body) => setStaffHits(asPeople(body).filter((person) => !selectedStaff.some((item) => item.id === person.id)))).catch(() => setStaffHits([])).finally(() => setStaffLoading(false))
    }, 200)
    return () => window.clearTimeout(timer)
  }, [staffQuery, companyId, selectedStaff])

  useEffect(() => {
    const text = productQuery.trim()
    if (!text || !warehouseId) {
      setProductHits([])
      setProductLoading(false)
      setProductOpen(false)
      setProductPage(1)
      return
    }
    setProductPage(1)
    setProductLoading(true)
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ warehouseId, q: text })
      if (companyId) params.set('companyId', companyId)
      void
  apiClient.getJson(`/api/v1/warehouse/products/search?${params}`).then((body) => setProductHits(asProducts(body))).catch(() => setProductHits([])).finally(() => setProductLoading(false))
    }, 200)
    return () => window.clearTimeout(timer)
  }, [productQuery, warehouseId, companyId])

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      const target = event.target as Node
      if (staffPickerRef.current && !staffPickerRef.current.contains(target)) setStaffOpen(false)
      if (productPickerRef.current && !productPickerRef.current.contains(target)) setProductOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [])

  useEffect(() => {
    if (!outOpen) return
    const timer = window.setTimeout(() => {
      setOutLoading(true)
      const params = new URLSearchParams()
      if (companyId) params.set('companyId', companyId)
      if (outQuery.trim()) params.set('q', outQuery.trim())
      void
  apiClient.getJson(`/api/v1/warehouse/movements/out/pending-returns?${params}`).then((body) => setOutHits(asListItems(body))).catch(() => setOutHits([])).finally(() => setOutLoading(false))
    }, 200)
    return () => window.clearTimeout(timer)
  }, [outOpen, outQuery, companyId])

  async function changeDirection(next: Direction) {
    if (next === direction) return
    if (dirty && !(await ask({ title: tx('Cambiar tipo de movimiento'), body: tx('Al cambiar el tipo de movimiento se reiniciarán los campos incompatibles. ¿Deseas continuar?'), confirmLabel: tx('Continuar') }))) return
    setDirection(next)
    setError(null)
    setSelectedStaff([])
    setSelectedProducts([])
    setNotes('')
    setSource(null)
    setReturnItems([])
    setReturnNotes('')
    setOutQuery('')
  }

  async function loadSource(id: string) {
    try {
      const body = await apiClient.getJson(`/api/v1/warehouse/movements/out/${id}/returnable-items`)
      const parsed = readReturnable(body)
      setSource(parsed.movement)
      setWarehouseId(parsed.movement.warehouseId)
      setReturnItems(parsed.items.filter((item) => Number(item.pendingQuantity) > 0).map((item) => ({ ...item, quantityIn: item.pendingQuantity, condition: 'OPERATIVE' })))
      setOutOpen(false)
      setError(null)
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo cargar la salida original.')))
    }
  }

  function addProduct(hit: ProductHit) {
    const key = hit.requiresSerial ? `${hit.productId}:${hit.serialNumber || hit.qrCode || 'serial'}` : hit.productId
    if (selectedProducts.some((item) => item.key === key || (hit.requiresSerial && item.serialNumber && item.serialNumber === hit.serialNumber))) {
      setError(tx('No se puede agregar dos veces el mismo ítem serializado.'))
      return
    }
    if (!hit.requiresSerial && selectedProducts.some((item) => item.productId === hit.productId && !item.requiresSerial)) {
      setError(tx('Este producto ya está en la lista. Ajusta la cantidad en la fila existente.'))
      return
    }
    setSelectedProducts((current) => [...current, { ...hit, key, quantity: '1' }])
    setProductQuery('')
    setProductHits([])
    setProductOpen(false)
    setProductPage(1)
    setError(null)
  }

  async function confirm() {
    setSaving(true)
    setError(null)
    try {
      if (!registrarName)
  throw new Error(registrarError || tx('La cuenta autenticada no tiene un nombre de usuario disponible.'))
      if (direction === 'OUT') {
        if (!warehouseId)
  throw new Error(tx('Seleccione el almacén de origen.'))
        if (selectedProducts.length === 0)
  throw new Error(tx('Agregue al menos un producto o equipo a la salida.'))
        for (const item of selectedProducts) {
          const qty = Number(item.quantity)
          if (!(qty > 0))
  throw new Error(tx('La cantidad debe ser mayor que cero.'))
          if (qty > Number(item.stock))
  throw new Error(tx('Stock insuficiente para {v0}.', { v0: item.name }))
          if (item.requiresSerial && !item.serialNumber?.trim())
  throw new Error(tx('Indique la serie o QR de {v0}.', { v0: item.name }))
        }
        if (!skipReturn && requiresReturn && selectedStaff.length === 0)
  throw new Error(tx('Indique al menos un responsable.'))
        await apiClient.postJson('/api/v1/warehouse/movements/out', {
          companyId,
          warehouseId,
          movementAt: new Date(movementAt).toISOString(),
          reason,
          origin: 'WEB',
          responsibleIds: selectedStaff.map((person) => person.id),
          destination,
          destinationDetail: destinationDetail.trim() || undefined,
          notes: notes.trim() || undefined,
          requiresReturn: skipReturn ? false : requiresReturn,
          expectedReturnAt: !skipReturn && requiresReturn && expectedReturnAt ? expectedReturnAt : undefined,
          items: selectedProducts.map((item) => ({ productId: item.productId, quantity: normalizeQty(item.quantity), serialNumber: item.serialNumber || undefined, qrCode: item.qrCode || undefined })),
        })
        onSaved('Movimiento de salida guardado correctamente.')
      } else {
        if (!source)
  throw new Error(tx('Seleccione la salida original que se está devolviendo.'))
        const items = returnItems.filter((item) => Number(item.quantityIn) > 0).map((item) => ({ sourceItemId: item.id, quantity: normalizeQty(item.quantityIn), condition: item.condition, serialNumber: item.serialNumber || undefined }))
        if (items.length === 0)
  throw new Error(tx('Ingrese al menos una cantidad mayor que cero.'))
        for (const item of returnItems) {
          if (Number(item.quantityIn) > Number(item.pendingQuantity))
  throw new Error(tx('La cantidad que ingresa no puede superar el saldo pendiente de devolución.'))
        }
        await apiClient.postJson('/api/v1/warehouse/movements/in/returns', {
          companyId,
          sourceMovementId: source.id,
          warehouseId: source.warehouseId,
          movementAt: new Date(movementAt).toISOString(),
          origin: 'WEB',
          notes: returnNotes.trim() || undefined,
          items,
        })
        onSaved('Movimiento de entrada guardado correctamente.')
      }
    } catch (caught) {
      setError(caught instanceof Error && !(caught instanceof ApiError) ? caught.message : messageOf(caught, tx('No se pudo guardar el movimiento.')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mov-back" onClick={onClose}>
      <div className="mov-modal" role="dialog" aria-modal="true" aria-labelledby="register-title" onClick={(event) => event.stopPropagation()}>
        <div className="modalhead">
          <div>
            <span className="eyebrow">{tx('NUEVO MOVIMIENTO DE INVENTARIO')}</span>
            <b id="register-title">{direction === 'OUT' ? tx('Registrar salida de almacén') : tx('Registrar entrada al almacén')}</b>
            <div className="hint">{direction === 'OUT' ? tx('Registra la entrega o retiro de productos y equipos, con su responsable y destino.') : tx('Registra la devolución de productos o equipos vinculándola con su salida original.')}</div>
          </div>
          <button type="button" className="close" onClick={onClose} aria-label={tx('Cerrar')}>×</button>
        </div>
        <div className="modalbody">
          {error ? <p className="alert" role="alert">{error}</p> : null}
          <div className="movement-direction">
            <div className="direction-heading">
              <span className="direction-kicker">{tx('OPERACIÓN DE INVENTARIO')}</span>
              <b>{tx('¿Qué movimiento deseas registrar?')}</b>
              <small>{tx('Selecciona el tipo de movimiento para cargar el formulario correspondiente.')}</small>
            </div>
            <div className="direction-options">
              <button type="button" className={`direction-btn ${direction === 'OUT' ? 'active' : ''}`} onClick={() => void
  changeDirection('OUT')}>
                <span className="direction-icon">↗</span>
                <span className="direction-copy"><b>{tx('Registrar salida')}</b><small>{tx('Retiro o entrega de productos')}</small></span>
                <span className="direction-check">✓</span>
              </button>
              <button type="button" className={`direction-btn ${direction === 'IN' ? 'active' : ''}`} onClick={() => void
  changeDirection('IN')}>
                <span className="direction-icon">↙</span>
                <span className="direction-copy"><b>{tx('Registrar entrada')}</b><small>{tx('Devolución o ingreso al almacén')}</small></span>
                <span className="direction-check">✓</span>
              </button>
            </div>
          </div>

          {direction === 'OUT' ? (
            <>
              <section className="formsection">
                <h3>{tx('1. Información del movimiento')}</h3>
                <div className="formgrid">
                  <div className="field"><label>{tx('Fecha y hora *')}</label><input type="datetime-local" value={movementAt} readOnly={!canManage} onChange={(event) => setMovementAt(event.target.value)} /></div>
                  <div className="field"><label>{tx('Almacén de origen *')}</label><select value={warehouseId} onChange={(event) => { setWarehouseId(event.target.value); setSelectedProducts([]) }}>{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></div>
                  <div className="field"><label>{tx('Motivo de salida *')}</label><select value={reason} onChange={(event) => { const next = event.target.value as typeof reason; setReason(next); setRequiresReturn(next !== 'CONSUMPTION' && next !== 'WRITE_OFF') }}>{EXIT_REASONS.map(([value, label]) => <option key={value} value={value}>{tx(label)}</option>)}</select></div>
                  <div className="field"><label>{tx('Origen del registro')}</label><input value="Registro de almacén" readOnly /></div>
                  <div className="field"><label htmlFor="out-registered-by">{tx('Registrado por *')}</label><input id="out-registered-by" value={registrarName} readOnly />{registrarError ? <small className="fieldnote error">{registrarError}</small> : <small className="fieldnote">{tx('Se completa automáticamente con el usuario de la cuenta autenticada.')}</small>}</div>
                  <div className="field"><label>{tx('Destino')}</label><select value={destination} onChange={(event) => setDestination(event.target.value)}>{DESTINATIONS.map((item) => <option key={item} value={item}>{tx(item)}</option>)}</select></div>
                  <div className="field w2"><label>{tx('Detalle del destino')}</label><input value={destinationDetail} onChange={(event) => setDestinationDetail(event.target.value)} placeholder={tx('Instalación, sede, cliente u otro destino')} /></div>
                  <div className="field w4 staff-field">
                    <label>{tx('Retirado por / responsable')} {skipReturn || !requiresReturn ? '' : '*'}</label>
                    <div className="staff-picker">
                      <div className="staff-search-wrap" ref={staffPickerRef}>
                        <div className="staff-search"><input type="search" value={staffQuery} placeholder={tx('Buscar personal por nombre, DNI, cargo o área...')} autoComplete="off" aria-expanded={showStaffResults} aria-controls="staff-search-results" onChange={(event) => { const next = event.target.value; setStaffQuery(next); setStaffOpen(next.trim().length > 0) }} onFocus={() => { if (staffQueryReady) setStaffOpen(true) }} /><span>⌕</span></div>
                        {showStaffResults ? <div id="staff-search-results" className="staff-results" role="listbox">{staffLoading ? <div className="empty-selected">{tx('Buscando personal...')}</div> : staffHits.length === 0 ? <div className="empty-selected">{tx('No se encontraron coincidencias.')}</div> : <>{staffVisible.map((person) => <button key={person.id} type="button" className="staff-result" role="option" onClick={() => { setSelectedStaff((current) => current.some((item) => item.id === person.id) ? current : [...current, person]); setStaffQuery(''); setStaffHits([]); setStaffOpen(false); setStaffPage(1) }}><span className="staff-avatar">{person.initials}</span><span><b>{person.name}</b><small>{person.jobTitle}{person.area ? ` · ${person.area}` : ''} {tx('· DNI:')} {person.documentNumber}</small></span></button>)}<SearchPager page={staffCurrentPage} pages={staffPages} onPage={setStaffPage} /></>}</div> : null}
                      </div>
                      <div className="selected-staff-wrap"><div className="selected-title">{tx('Personal seleccionado')} <span>{selectedStaff.length}</span></div><div className="selected-staff">{selectedStaff.length === 0 ? <div className="empty-selected">{tx('Aún no has seleccionado personal.')}</div> : selectedStaff.map((person) => <div key={person.id} className="selected-person"><span className="staff-avatar">{person.initials}</span><span className="person-info"><b>{person.name}</b><small>{person.jobTitle}{person.area ? ` · ${person.area}` : ''} {tx('· DNI:')} {person.documentNumber}</small></span><button type="button" onClick={() => setSelectedStaff((current) => current.filter((item) => item.id !== person.id))} title={tx('Quitar')}>×</button></div>)}</div></div>
                    </div>
                  </div>
                  <div className="field w4"><label>{tx('Observaciones')}</label><textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={tx('Describe el uso previsto de los productos o equipos...')} /></div>
                </div>
              </section>
              <section className="formsection">
                <h3>{tx('2. Productos y equipos retirados')}</h3>
                <div className="hint">{tx('Busca el producto o equipo en el inventario. Al seleccionarlo, sus datos se incorporarán automáticamente a la lista de salida.')}</div>
                <div className="product-picker" ref={productPickerRef}>
                  <div className="product-search"><input type="search" value={productQuery} placeholder={tx('Buscar por nombre, SKU, marca, modelo o número de serie...')} autoComplete="off" aria-expanded={showProductResults} aria-controls="product-search-results" onChange={(event) => { const next = event.target.value; setProductQuery(next); setProductOpen(next.trim().length > 0) }} onFocus={() => { if (productQueryReady) setProductOpen(true) }} /><span>⌕</span></div>
                  {showProductResults ? <div id="product-search-results" className="product-results" role="listbox">{productLoading ? <div className="empty-products">{tx('Buscando productos...')}</div> : productHits.length === 0 ? <div className="empty-products">{tx('Sin productos encontrados.')}</div> : <>{productVisible.map((hit) => <button key={`${hit.productId}-${hit.serialNumber ?? hit.sku}`} type="button" className="product-result" role="option" onClick={() => addProduct(hit)}><span><b>{hit.name}</b><small>{[hit.brand, hit.model].filter(Boolean).join(' · ') || tx('Sin marca o modelo')}</small></span><span><b>{hit.sku}</b><small>SKU</small></span><span><b>{hit.serialNumber || tx('No serializado')}</b><small>{hit.qrCode || tx('Sin QR')}</small></span><span className="available">{formatQty(hit.stock)} {hit.unit}<small>{tx('Stock')}</small></span></button>)}<SearchPager page={productCurrentPage} pages={productPages} onPage={setProductPage} /></>}</div> : null}
                </div>
                <div className="selected-products-head"><b>{tx('Productos seleccionados para esta salida')}</b><span>{selectedProducts.length} {selectedProducts.length === 1 ? 'producto' : 'productos'}</span></div>
                <div className="tablewrap">
                  <table className="itemtable">
                    <thead><tr><th>{tx('PRODUCTO / EQUIPO')}</th><th>SKU</th><th>{tx('SERIE / QR')}</th><th>{tx('STOCK DISPONIBLE')}</th><th>{tx('CANTIDAD A RETIRAR')}</th><th>{'UNIDAD'}</th><th></th></tr></thead>
                    <tbody>
                      {selectedProducts.length === 0 ? <tr><td colSpan={7} className="empty-products">{tx('Busca y selecciona al menos un producto del inventario.')}</td></tr> : selectedProducts.map((item) => (
                        <tr key={item.key}>
                          <td><span className="product-name">{item.name}</span><span className="product-sub">{[item.brand, item.model].filter(Boolean).join(' · ')}</span></td>
                          <td>{item.sku}</td>
                          <td>{item.requiresSerial ? <input value={item.serialNumber ?? ''} onChange={(event) => setSelectedProducts((current) => current.map((row) => row.key === item.key ? { ...row, serialNumber: event.target.value } : row))} placeholder={tx('Serie / QR')} /> : (item.serialNumber || '—')}</td>
                          <td><span className={`stock-value ${Number(item.quantity) > Number(item.stock) ? 'low' : ''}`}>{formatQty(item.stock)} {item.unit}</span></td>
                          <td><input type="number" min={fractional(item.unit) ? '0.01' : '1'} step={fractional(item.unit) ? '0.01' : '1'} max={item.stock} value={item.quantity} readOnly={item.requiresSerial} onChange={(event) => setSelectedProducts((current) => current.map((row) => row.key === item.key ? { ...row, quantity: event.target.value } : row))} /></td>
                          <td>{item.unit}</td>
                          <td><button type="button" className="iconbtn" onClick={() => setSelectedProducts((current) => current.filter((row) => row.key !== item.key))}>×</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              {!skipReturn ? (
                <section className="formsection">
                  <h3>{tx('3. Control de devolución')}</h3>
                  <div className="formgrid">
                    <div className="field"><label>{tx('¿Requiere devolución?')}</label><select value={requiresReturn ? 'yes' : 'no'} onChange={(event) => setRequiresReturn(event.target.value === 'yes')}><option value="yes">{tx('Sí')}</option><option value="no">{tx('No')}</option></select></div>
                    <div className="field"><label>{tx('Fecha prevista de devolución')}</label><input type="date" value={expectedReturnAt} onChange={(event) => setExpectedReturnAt(event.target.value)} /></div>
                  </div>
                </section>
              ) : null}
            </>
          ) : (
            <section className="formsection">
              <h3>{tx('1. Información de la entrada')}</h3>
              <div className="formgrid">
                <div className="field"><label>{tx('Fecha y hora *')}</label><input type="datetime-local" value={movementAt} readOnly={!canManage} onChange={(event) => setMovementAt(event.target.value)} /></div>
                <div className="field"><label>{tx('Almacén')}</label><input value={source?.warehouseName ?? (sites.find((site) => site.id === warehouseId)?.name ?? '')} readOnly /></div>
                <div className="field"><label>{tx('Origen del registro')}</label><input value="Registro de almacén" readOnly /></div>
                <div className="field"><label htmlFor="in-registered-by">{tx('Registrado por *')}</label><input id="in-registered-by" value={registrarName} readOnly />{registrarError ? <small className="fieldnote error">{registrarError}</small> : <small className="fieldnote">{tx('Se completa automáticamente con el usuario de la cuenta autenticada.')}</small>}</div>
              </div>
              <h3 style={{ marginTop: 18 }}>{tx('2. Seleccionar salida que se está devolviendo')}</h3>
              <div className="hint">{tx('Busca el movimiento de salida original. Se mostrarán sus productos y equipos, junto con la información necesaria para registrar lo que está retornando.')}</div>
              <div className="product-picker">
                <div className="product-search"><input type="search" value={outQuery} placeholder={tx('Buscar por código de salida, producto, SKU, serie/QR o responsable...')} onChange={(event) => { setOutQuery(event.target.value); setOutOpen(true) }} onFocus={() => setOutOpen(true)} /><span>⌕</span></div>
                {outOpen ? <div className="product-results">{outLoading ? <div className="empty-products">{tx('Cargando resultados de búsqueda...')}</div> : outHits.length === 0 ? <div className="empty-products">{tx('Sin salidas pendientes de devolución.')}</div> : outHits.map((item) => <button key={item.id} type="button" className="product-result" onClick={() => void
  loadSource(item.id)}><span><b>{item.code}</b><small>{item.responsibles[0]?.name ?? tx('Sin responsable')}</small></span><span><b>{item.productSummary}</b><small>{tx('Productos')}</small></span><span><b>{formatDateTime(item.movementAt)}</b><small>{tx('Fecha de salida')}</small></span><span className="available">{item.statusLabel}</span></button>)}</div> : null}
              </div>
              {source ? (
                <div className="outgoing-selected">
                  <div className="outgoing-record-head">
                    <div>
                      <span className="record-kicker">{tx('MOVIMIENTO DE ORIGEN')}</span>
                      <b>{tx('Salida original ·')} {source.code}</b>
                      <small>{tx('Datos del registro que respalda esta entrada de devolución.')}</small>
                    </div>
                    <span className="record-status">{source.statusLabel}</span>
                  </div>
                  <div className="outgoing-meta-grid">
                    <Meta icon="P" label={tx('Responsable que retiró')} value={source.responsibles.map((person) => person.name).join(', ') || '—'} />
                    <Meta icon="F" label={tx('Fecha de salida')} value={formatDateTime(source.movementAt)} />
                    <Meta icon="D" label={tx('Destino')} value={source.destination || '—'} />
                    <Meta icon="U" label={tx('Registrado por')} value={source.registeredBy} />
                    <Meta icon="A" label={tx('Almacén')} value={source.warehouseName} />
                    <Meta icon="R" label={tx('Referencia')} value={source.reference || source.destinationDetail || '—'} />
                  </div>
                  <div className="selected-products-head"><b>{tx('Productos que están retornando')}</b><span>{returnItems.length} {returnItems.length === 1 ? 'producto' : 'productos'}</span></div>
                  <div className="tablewrap">
                    <table className="itemtable return-items-table">
                      <thead><tr><th>{tx('PRODUCTO / EQUIPO')}</th><th>SKU</th><th>{tx('SERIE / QR')}</th><th>{tx('CANTIDAD QUE SALIÓ')}</th><th>{tx('STOCK ACTUAL EN ALMACÉN')}</th><th>{tx('CANTIDAD QUE INGRESA')}</th><th>{'UNIDAD'}</th><th>{tx('CONDICIÓN')}</th></tr></thead>
                      <tbody>
                        {returnItems.map((item) => (
                          <tr key={item.id}>
                            <td><b>{item.name}</b><small className="table-sub">{tx('Retirado:')} {formatQty(item.quantityOut)} {item.unit}</small></td>
                            <td>{item.sku}</td>
                            <td>{item.serialNumber || item.qrCode || tx('No serializado')}</td>
                            <td><b>{formatQty(item.quantityOut)} {item.unit}</b></td>
                            <td><b className="stock-current">{formatQty(item.stock)} {item.unit}</b></td>
                            <td><input className="return-qty" type="number" min="0" step={fractional(item.unit) ? '0.01' : '1'} max={item.pendingQuantity} value={item.quantityIn} onChange={(event) => setReturnItems((current) => current.map((row) => row.id === item.id ? { ...row, quantityIn: event.target.value } : row))} /></td>
                            <td>{item.unit}</td>
                            <td><select className="return-condition" value={item.condition} onChange={(event) => setReturnItems((current) => current.map((row) => row.id === item.id ? { ...row, condition: event.target.value } : row))}>{CONDITIONS.map(([value, label]) => <option key={value} value={value}>{tx(label)}</option>)}</select></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="field" style={{ marginTop: 12 }}><label>{tx('Observaciones de la devolución')}</label><textarea value={returnNotes} onChange={(event) => setReturnNotes(event.target.value)} placeholder={tx('Indica el estado físico, accesorios faltantes, daños o diferencias de cantidad...')} /></div>
                </div>
              ) : <div className="notice">{tx('Selecciona una salida para cargar los productos que pueden ingresar nuevamente al almacén.')}</div>}
            </section>
          )}
        </div>
        <div className="modalfoot">
          <button type="button" className="btn" onClick={onClose}>{tx('Cancelar')}</button>
          <button type="button" className="btn primary" disabled={saving} onClick={() => void
  confirm()}>{saving ? 'Guardando...' : direction === 'OUT' ? tx('Confirmar salida') : tx('Confirmar entrada')}</button>
        </div>
      </div>
      {dialog}
    </div>
  )
}

function DetailModal({ detail, canManage, onClose, onReturn, onChanged }: { detail: Detail; canManage: boolean; onClose: () => void; onReturn: () => void; onChanged: (detail: Detail, message: string) => void }) {
  const { ask, dialog } = useConfirmDialog()
  const [error, setError] = useState<string | null>(null)
  async function confirmDraft() {
    try {
      onChanged(readDetail(await apiClient.postJson(`/api/v1/warehouse/movements/documents/${detail.id}/confirm`, {})), 'Movimiento confirmado correctamente.')
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo confirmar el movimiento.')))
    }
  }
  async function voidMovement() {
    if (!(await ask({ title: tx('Anular movimiento'), body: tx('El movimiento se anulará y se revertirá el stock. Esta acción queda auditada. ¿Continuar?'), confirmLabel: tx('Anular'), tone: 'danger', record: detail.code }))) return
    try {
      onChanged(readDetail(await apiClient.postJson(`/api/v1/warehouse/movements/documents/${detail.id}/void`, {})), 'Movimiento anulado correctamente.')
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo anular el movimiento.')))
    }
  }
  async function removeMovement() {
    if (!(await ask({ title: tx('Eliminar movimiento'), body: tx('El movimiento se anulará y se revertirá el stock. Esta acción queda auditada.'), confirmLabel: tx('Eliminar'), tone: 'danger', record: detail.code }))) return
    try {
      onChanged(readDetail(await apiClient.postJson(`/api/v1/warehouse/movements/documents/${detail.id}/void`, {})), 'Movimiento eliminado correctamente.')
    } catch (caught) {
      setError(messageOf(caught, tx('No se pudo eliminar el movimiento.')))
    }
  }
  return (
    <div className="mov-back" onClick={onClose}>
      <div className="mov-modal detail" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
        <div className="modalhead">
          <div>
            <span className="eyebrow">{tx('CONSULTA DE MOVIMIENTO')}</span>
            <b>{detail.movementType === 'IN' ? tx('Entrada') : tx('Salida')} {detail.code}</b>
            <div className="hint">{tx('Detalle del movimiento de inventario')}</div>
          </div>
          <button type="button" className="close" onClick={onClose} aria-label={tx('Cerrar')}>×</button>
        </div>
        <div className="modalbody">
          {error ? <p className="alert" role="alert">{error}</p> : null}
          <div className="detailgrid">
            <div className="detailbox">
              <div className="sectiontitle">{tx('Información del movimiento')}</div>
              <div className="detailrow"><span>{tx('Tipo')}</span><b>{detail.movementType === 'IN' ? tx('Entrada') : tx('Salida')}</b></div>
              <div className="detailrow"><span>{tx('Fecha y hora')}</span><b>{formatDateTime(detail.movementAt)}</b></div>
              <div className="detailrow"><span>{tx('Almacén')}</span><b>{detail.warehouseName}</b></div>
              <div className="detailrow"><span>{tx('Registrado por')}</span><b>{detail.registeredBy}</b></div>
              <div className="detailrow"><span>{tx('Origen')}</span><b>{detail.origin === 'MOBILE' ? tx('Aplicación móvil') : tx('Registro de almacén')}</b></div>
              <div className="detailrow"><span>{tx('Estado')}</span><span className={`tag ${statusTone(detail)}`}>{detail.statusLabel}</span></div>
            </div>
            <div className="detailbox">
              <div className="sectiontitle">{detail.movementType === 'IN' ? tx('Devolución') : tx('Responsable y destino')}</div>
              <div className="detailrow"><span>{tx('Responsable(s)')}</span><b>{detail.responsibles.map((person) => person.name).join(', ') || '—'}</b></div>
              <div className="detailrow"><span>{tx('Motivo')}</span><b>{detail.reasonLabel || '—'}</b></div>
              <div className="detailrow"><span>{tx('Destino')}</span><b>{detail.destination || '—'}</b></div>
              <div className="detailrow"><span>{tx('Referencia')}</span><b>{detail.reference || detail.destinationDetail || '—'}</b></div>
              {detail.sourceCode ? <div className="detailrow"><span>{tx('Salida original')}</span><b>{detail.sourceCode}</b></div> : null}
              {detail.expectedReturnAt ? <div className="detailrow"><span>{tx('Devolución prevista')}</span><b>{detail.expectedReturnAt}</b></div> : null}
            </div>
          </div>
          <div className="detailbox" style={{ marginTop: 13 }}>
            <div className="sectiontitle">{tx('Productos e ítems')}</div>
            <div className="tablewrap">
              <table>
                <thead><tr><th>{'PRODUCTO'}</th><th>SKU</th><th>{tx('SERIE / QR')}</th><th>{'CANTIDAD'}</th><th>{'UNIDAD'}</th><th>{tx('CONDICIÓN')}</th></tr></thead>
                <tbody>
                  {detail.items.map((item) => (
                    <tr key={item.id}>
                      <td><b>{item.name}</b><div className="muted">{[item.brand, item.model].filter(Boolean).join(' · ')}</div></td>
                      <td>{item.sku}</td>
                      <td>{item.serialNumber || item.qrCode || tx('No serializado')}</td>
                      <td>{formatQty(item.quantity)}</td>
                      <td>{item.unit}</td>
                      <td>{conditionLabel(item.condition)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="detailgrid" style={{ marginTop: 13 }}>
            <div className="detailbox"><div className="sectiontitle">{tx('Observaciones')}</div><div className="hint">{detail.notes || tx('Sin observaciones registradas.')}</div></div>
            <div className="detailbox">
              <div className="sectiontitle">{tx('Trazabilidad')}</div>
              <div className="timeline">
                <div className="event"><b>{tx('Movimiento registrado')}</b><small>{formatDateTime(detail.createdAt)} · {detail.registeredBy}</small></div>
                {detail.confirmedAt ? <div className="event"><b>{tx('Movimiento confirmado')}</b><small>{formatDateTime(detail.confirmedAt)} · {detail.confirmedBy || detail.registeredBy}</small></div> : null}
                {detail.history.map((event) => <div key={event.id} className="event"><b>{historyLabel(event.action)}</b><small>{formatDateTime(event.createdAt)}{event.userName ? ` · ${event.userName}` : ''}</small></div>)}
              </div>
            </div>
          </div>
        </div>
        <div className="modalfoot">
          <button type="button" className="btn" onClick={onClose}>{tx('Cerrar')}</button>
          {canManage && detail.status === 'DRAFT' ? <button type="button" className="btn primary" onClick={() => void
  confirmDraft()}>{tx('Confirmar movimiento')}</button> : null}
          {canManage && detail.movementType === 'OUT' && detail.status === 'CONFIRMED' && (detail.returnStatus === 'PENDING' || detail.returnStatus === 'PARTIAL') ? <button type="button" className="btn soft" onClick={onReturn}>{tx('Registrar devolución')}</button> : null}
          {canManage && detail.status === 'CONFIRMED' ? <button type="button" className="btn" onClick={() => void
  voidMovement()}>{tx('Anular')}</button> : null}
          {canManage && detail.status === 'CONFIRMED' ? <button type="button" className="btn" onClick={() => void
  removeMovement()}>{tx('Eliminar')}</button> : null}
        </div>
      </div>
      {dialog}
    </div>
  )
}

function Meta({ icon, label, value }: { icon: string; label: string; value: string }) {
  return <div className="outgoing-meta"><span className="meta-icon">{icon}</span><div><small>{label}</small><b>{value}</b></div></div>
}

function SearchPager({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) {
  if (pages <= 1)
  return null
  return (
    <div className="search-pager">
      <button type="button" disabled={page <= 1} onMouseDown={(event) => event.preventDefault()} onClick={() => onPage(page - 1)}>{tx('Anterior')}</button>
      <span>{tx('Página')} {page} de {pages}</span>
      <button type="button" disabled={page >= pages} onMouseDown={(event) => event.preventDefault()} onClick={() => onPage(page + 1)}>{tx('Siguiente')}</button>
    </div>
  )
}

function listParams(input: { companyId: string; warehouseId: string; page: number; pageSize: number; q: string; code: string; product: string; movementType: string; status: string; origin: string; responsibleId: string; registeredByUserId: string; from: string; to: string; chip: Chip }) {
  const params = new URLSearchParams()
  if (input.companyId) params.set('companyId', input.companyId)
  if (input.warehouseId) params.set('warehouseId', input.warehouseId)
  params.set('page', String(input.page))
  params.set('pageSize', String(input.pageSize))
  if (input.q) params.set('q', input.q)
  if (input.code) params.set('code', input.code)
  if (input.product) params.set('product', input.product)
  if (input.movementType) params.set('movementType', input.movementType)
  if (input.status) params.set('status', input.status)
  if (input.origin) params.set('origin', input.origin)
  if (input.responsibleId) params.set('responsibleId', input.responsibleId)
  if (input.registeredByUserId) params.set('registeredByUserId', input.registeredByUserId)
  if (input.from) params.set('from', input.from)
  if (input.to) params.set('to', input.to)
  if (input.chip === 'pending') params.set('pendingReturns', '1')
  if (input.chip === 'delivered') params.set('chip', 'delivered')
  if (input.chip === 'returned') params.set('chip', 'returned')
  return params.toString()
}

function indicatorParams(companyId: string, warehouseId: string) {
  const params = new URLSearchParams()
  if (companyId) params.set('companyId', companyId)
  if (warehouseId) params.set('warehouseId', warehouseId)
  return params.toString()
}

function readList(body: unknown): { total: number; items: ListItem[] } {
  if (!isRecord(body) || !Array.isArray(body.items))
  return { total: 0, items: [] }
  return { total: typeof body.total === 'number' ? body.total : 0, items: body.items.flatMap((item) => asListItem(item) ? [asListItem(item)!] : []) }
}
function asListItems(body: unknown): ListItem[] {
  return Array.isArray(body) ? body.flatMap((item) => asListItem(item) ? [asListItem(item)!] : []) : []
}
function asListItem(value: unknown): ListItem | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.code !== 'string')
  return null
  return {
    id: value.id,
    code: value.code,
    movementType: String(value.movementType ?? ''),
    movementAt: String(value.movementAt ?? ''),
    warehouseName: String(value.warehouseName ?? ''),
    origin: String(value.origin ?? ''),
    reasonLabel: typeof value.reasonLabel === 'string' ? value.reasonLabel : null,
    status: String(value.status ?? ''),
    returnStatus: String(value.returnStatus ?? ''),
    statusLabel: String(value.statusLabel ?? ''),
    productSummary: String(value.productSummary ?? '—'),
    itemCount: Number(value.itemCount ?? 0),
    quantityTotal: String(value.quantityTotal ?? '0'),
    unitHint: String(value.unitHint ?? ''),
    responsibles: Array.isArray(value.responsibles) ? value.responsibles.flatMap((item) => asPerson(item) ? [asPerson(item)!] : []) : [],
    registeredBy: String(value.registeredBy ?? ''),
    sourceCode: typeof value.sourceCode === 'string' ? value.sourceCode : null,
  }
}
function readDetail(body: unknown): Detail {
  const base = asListItem(body)
  if (!base || !isRecord(body))
  throw new Error(tx('El detalle del movimiento no es válido.'))
  return {
    ...base,
    warehouseId: String(body.warehouseId ?? ''),
    notes: typeof body.notes === 'string' ? body.notes : null,
    reference: typeof body.reference === 'string' ? body.reference : null,
    destination: typeof body.destination === 'string' ? body.destination : null,
    destinationDetail: typeof body.destinationDetail === 'string' ? body.destinationDetail : null,
    requiresReturn: body.requiresReturn === true,
    expectedReturnAt: typeof body.expectedReturnAt === 'string' ? body.expectedReturnAt : null,
    sourceMovementId: typeof body.sourceMovementId === 'string' ? body.sourceMovementId : null,
    createdAt: String(body.createdAt ?? ''),
    confirmedAt: typeof body.confirmedAt === 'string' ? body.confirmedAt : null,
    confirmedBy: typeof body.confirmedBy === 'string' ? body.confirmedBy : null,
    items: Array.isArray(body.items) ? body.items.flatMap((item) => isRecord(item) && typeof item.id === 'string' ? [{
      id: item.id,
      productId: String(item.productId ?? ''),
      name: String(item.name ?? ''),
      brand: typeof item.brand === 'string' ? item.brand : null,
      model: typeof item.model === 'string' ? item.model : null,
      sku: String(item.sku ?? ''),
      serialNumber: typeof item.serialNumber === 'string' ? item.serialNumber : null,
      qrCode: typeof item.qrCode === 'string' ? item.qrCode : null,
      quantity: String(item.quantity ?? '0'),
      unit: String(item.unit ?? ''),
      condition: typeof item.condition === 'string' ? item.condition : null,
      sourceItemId: typeof item.sourceItemId === 'string' ? item.sourceItemId : null,
    }] : []) : [],
    history: Array.isArray(body.history) ? body.history.flatMap((item) => isRecord(item) && typeof item.id === 'string' ? [{ id: item.id, action: String(item.action ?? ''), createdAt: String(item.createdAt ?? ''), userName: typeof item.userName === 'string' ? item.userName : null }] : []) : [],
  }
}
function readReturnable(body: unknown): { movement: Detail; items: Returnable[] } {
  if (!isRecord(body))
  throw new Error(tx('La salida original no es válida.'))
  return {
    movement: readDetail(body.movement),
    items: Array.isArray(body.items) ? body.items.flatMap((item) => isRecord(item) && typeof item.id === 'string' ? [{
      id: item.id,
      productId: String(item.productId ?? ''),
      name: String(item.name ?? ''),
      brand: typeof item.brand === 'string' ? item.brand : null,
      model: typeof item.model === 'string' ? item.model : null,
      sku: String(item.sku ?? ''),
      serialNumber: typeof item.serialNumber === 'string' ? item.serialNumber : null,
      qrCode: typeof item.qrCode === 'string' ? item.qrCode : null,
      quantityOut: String(item.quantityOut ?? '0'),
      pendingQuantity: String(item.pendingQuantity ?? '0'),
      stock: String(item.stock ?? '0'),
      unit: String(item.unit ?? ''),
    }] : []) : [],
  }
}
function readIndicators(body: unknown): Indicators | null {
  if (!isRecord(body))
  return null
  return {
    periodMovements: Number(body.periodMovements ?? 0),
    deliveredQuantity: String(body.deliveredQuantity ?? '0'),
    pendingReturns: Number(body.pendingReturns ?? 0),
    mobileMovements: Number(body.mobileMovements ?? 0),
  }
}
function asSites(body: unknown): Site[] {
  return Array.isArray(body) ? body.flatMap((item) => isRecord(item) && typeof item.id === 'string' && typeof item.name === 'string' ? [{ id: item.id, name: item.name }] : []) : []
}
function asRegistrars(body: unknown): Registrar[] {
  return Array.isArray(body) ? body.flatMap((item) => isRecord(item) && typeof item.id === 'string' && typeof item.name === 'string' ? [{ id: item.id, name: item.name }] : []) : []
}
function asPeople(body: unknown): Person[] {
  return Array.isArray(body) ? body.flatMap((item) => asPerson(item) ? [asPerson(item)!] : []) : []
}
function asPerson(value: unknown): Person | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string')
  return null
  return { id: value.id, name: value.name, initials: String(value.initials ?? 'P'), documentNumber: String(value.documentNumber ?? ''), jobTitle: String(value.jobTitle ?? ''), area: typeof value.area === 'string' ? value.area : null }
}
function asProducts(body: unknown): ProductHit[] {
  return Array.isArray(body) ? body.flatMap((item) => isRecord(item) && typeof item.productId === 'string' ? [{
    productId: item.productId,
    name: String(item.name ?? ''),
    sku: String(item.sku ?? ''),
    brand: typeof item.brand === 'string' ? item.brand : null,
    model: typeof item.model === 'string' ? item.model : null,
    serialNumber: typeof item.serialNumber === 'string' ? item.serialNumber : null,
    qrCode: typeof item.qrCode === 'string' ? item.qrCode : null,
    requiresSerial: item.requiresSerial === true,
    unit: String(item.unit ?? ''),
    stock: String(item.stock ?? '0'),
  }] : []) : []
}
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }
function messageOf(caught: unknown, fallback: string) { return caught instanceof ApiError ? caught.message : fallback }
function formatDateTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
  return value || '—'
  return `${date.toLocaleDateString('es-PE')} · ${date.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`
}
function formatQty(value: string) {
  const amount = Number(value)
  if (!Number.isFinite(amount))
  return value
  return amount.toLocaleString('es-PE', { maximumFractionDigits: 2 })
}
function toLocalInput(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return tx('{v0}-{v1}-{v2}T{v3}:{v4}', { v0: date.getFullYear(), v1: pad(date.getMonth() + 1), v2: pad(date.getDate()), v3: pad(date.getHours()), v4: pad(date.getMinutes()) })
}
function fractional(unit: string) { return !['und', 'und.', 'u', 'un'].includes(unit.trim().toLowerCase()) }
function normalizeQty(value: string) {
  const amount = Number(value)
  return Number.isFinite(amount) ? amount.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1') : value
}
function statusTone(row: { status: string; statusLabel: string }) {
  if (row.status === 'VOIDED')
  return 'cancel'
  if (row.status === 'DRAFT' || row.statusLabel.includes('Pendiente') || row.statusLabel.includes('parcial'))
  return 'pending'
  if (row.statusLabel.includes('Devuelto') || row.statusLabel === 'Entregado' || row.statusLabel === 'Ingresado')
  return 'done'
  return 'review'
}
function conditionLabel(value: string | null) {
  if (value === 'DAMAGED')
  return tx('Malogrado')
  if (value === 'OBSERVATIONS')
  return tx('Con observaciones')
  if (value === 'USED')
  return tx('Usado')
  if (value === 'NEW')
  return tx('Nuevo')
  return tx('Operativo')
}
function historyLabel(action: string) {
  if (action.endsWith('confirmed'))
  return tx('Movimiento confirmado')
  if (action.endsWith('voided'))
  return tx('Movimiento anulado')
  if (action.endsWith('created'))
  return tx('Movimiento registrado')
  return action
}
