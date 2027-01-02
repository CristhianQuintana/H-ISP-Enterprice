import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { ViewModeToggle } from '../shell/view-mode-toggle.tsx'
import { useSession } from '../session/session.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './product-catalog.css'
import { tx } from '../../shared/i18n/i18n.tsx'

const PAGE_SIZE = 10
const COLUMN_KEY = 'hisp-product-columns'
const VIEW_KEY = 'hisp-product-view'
const OPTIONAL_COLUMNS = [
  ['code', 'Código interno'],
  ['description', 'Descripción'],
  ['category', 'Categoría'],
  ['brand', 'Marca'],
  ['model', 'Modelo'],
  ['unit', 'Unidad'],
  ['barcode', 'Código de barras'],
  ['minimum', 'Stock mínimo'],
  ['serial', 'Control serie'],
  ['created', 'Creado'],
  ['updated', 'Actualizado'],
] as const

type ColumnKey = (typeof OPTIONAL_COLUMNS)[number][0]
type CatalogProduct = {
  id: string
  code: string
  name: string
  description: string | null
  categoryId: string
  parentCategoryId: string | null
  categoryName: string
  subcategoryName: string | null
  brandId: string | null
  brandName: string | null
  model: string | null
  unitId: string
  unitSymbol: string
  unitName: string
  barcode: string | null
  minimumStock: string
  requiresSerial: boolean
  observations: string | null
  hasImage: boolean
  createdAt: string
  updatedAt: string
}
type Indicators = { registered: number; newUnits: number; usedUnits: number; damagedUnits: number }
type Option = { id: string; name: string; parentId: string | null }
type UnitOption = { id: string; name: string; symbol: string }
type Draft = {
  name: string
  description: string
  categoryId: string
  subcategoryId: string
  brandName: string
  model: string
  unitId: string
  initialStock: string
  minimumStock: string
  warehouseId: string
  observations: string
  file: File | null
  dropImage: boolean
}

const EMPTY_DRAFT: Draft = { name: '', description: '', categoryId: '', subcategoryId: '', brandName: '', model: '', unitId: '', initialStock: '0', minimumStock: '0', warehouseId: '', observations: '', file: null, dropImage: false }
const MAX_STOCK_DIGITS = 10

export function ProductCatalog({ companyId, canManage }: { companyId: string; canManage: boolean }) {
  const { ask, dialog } = useConfirmDialog()
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [brandId, setBrandId] = useState('')
  const [page, setPage] = useState(0)
  const [view, setView] = useState<'list' | 'blocks'>(window.localStorage.getItem(VIEW_KEY) === 'cards' || window.localStorage.getItem(VIEW_KEY) === 'blocks' ? 'blocks' : 'list')
  const [columns, setColumns] = useState<Record<ColumnKey, boolean>>(readColumns)
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [items, setItems] = useState<CatalogProduct[]>([])
  const [total, setTotal] = useState(0)
  const [indicators, setIndicators] = useState<Indicators>({ registered: 0, newUnits: 0, usedUnits: 0, damagedUnits: 0 })
  const [categories, setCategories] = useState<Option[]>([])
  const [brands, setBrands] = useState<Option[]>([])
  const [units, setUnits] = useState<UnitOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [selected, setSelected] = useState<CatalogProduct | null>(null)
  const [editing, setEditing] = useState<CatalogProduct | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const detailOpener = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => { setDebounced(query.trim()); setPage(0) }, 400)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    const company = companyId ? `?companyId=${encodeURIComponent(companyId)}` : ''
    void
  Promise.all([
      apiClient.getJson(`/api/v1/warehouse/categories${company}`),
      apiClient.getJson(`/api/v1/warehouse/brands${company}`),
      apiClient.getJson('/api/v1/warehouse/units'),
    ]).then(([categoryBody, brandBody, unitBody]) => {
      setCategories(Array.isArray(categoryBody) ? categoryBody.flatMap((item) => readOption(item)) : [])
      setBrands(Array.isArray(brandBody) ? brandBody.flatMap((item) => readOption(item)) : [])
      setUnits(Array.isArray(unitBody) ? unitBody.flatMap((item) => readUnit(item)) : [])
    }).catch(() => undefined)
  }, [companyId, reload])

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
    if (companyId) params.set('companyId', companyId)
    if (debounced) params.set('q', debounced)
    if (categoryId) params.set('categoryId', categoryId)
    if (brandId) params.set('brandId', brandId)
    setLoading(true)
    void
  apiClient.getJson(`/api/v1/warehouse/products?${params.toString()}`).then((body) => {
      if (controller.signal.aborted) return
      const next = readCatalog(body)
      setItems(next.items)
      setTotal(next.total)
      setIndicators(next.indicators)
      setError(null)
    }).catch((caught: unknown) => {
      if (!controller.signal.aborted) setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el catálogo.'))
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [companyId, debounced, categoryId, brandId, page, reload])

  useEffect(() => {
    if (!columnsOpen) return
    function close(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setColumnsOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [columnsOpen])

  useEffect(() => { window.localStorage.setItem(COLUMN_KEY, JSON.stringify(columns)) }, [columns])

  const visible = useMemo(() => new Set(OPTIONAL_COLUMNS.map(([key]) => key).filter((key) => columns[key])), [columns])
  const from = total === 0 ? 0 : page * PAGE_SIZE + 1
  const to = page * PAGE_SIZE + items.length
  const unitTotal = indicators.newUnits + indicators.usedUnits + indicators.damagedUnits
  const filtered = Boolean(debounced || categoryId || brandId)

  if (formOpen) {
    return (
      <ProductForm
        companyId={companyId}
        product={editing}
        categories={categories}
        units={units}
        onClose={() => { setFormOpen(false); setEditing(null) }}
        onSaved={(saved, updating) => {
          setNotice(updating ? tx('Producto actualizado. Código interno {v0}.', { v0: saved.code }) : tx('Producto registrado. Código interno {v0}.', { v0: saved.code }))
          setFormOpen(false)
          setEditing(null)
          setReload((value) => value + 1)
        }}
      />
    )
  }

  function openDetails(product: CatalogProduct, opener: HTMLButtonElement) {
    detailOpener.current = opener
    setSelected(product)
  }
  function openForm(product: CatalogProduct | null) {
    setEditing(product)
    setSelected(null)
    setFormOpen(true)
  }

  async function removeProduct(product: CatalogProduct) {
    if (!(await ask({ title: tx('Eliminar producto'), body: tx('El producto dejará de mostrarse en el catálogo. Los movimientos históricos se conservarán.'), record: `${product.code} — ${product.name}`, confirmLabel: tx('Eliminar'), tone: 'danger' }))) return
    try {
      await apiClient.deleteJson(`/api/v1/warehouse/products/${product.id}`)
      setSelected(null)
      setReload((value) => value + 1)
      setNotice(tx('Producto eliminado.'))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo eliminar el producto.'))
    }
  }

  async function exportCatalog() {
    setExporting(true)
    setNotice(null)
    const params = new URLSearchParams()
    if (companyId) params.set('companyId', companyId)
    if (debounced) params.set('q', debounced)
    if (categoryId) params.set('categoryId', categoryId)
    if (brandId) params.set('brandId', brandId)
    params.set('columns', ['name', ...OPTIONAL_COLUMNS.filter(([key]) => columns[key]).map(([key]) => key)].join(','))
    try {
      const blob = await apiClient.getBlob(`/api/v1/warehouse/products/export?${params.toString()}`)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'productos.csv'
      link.click()
      URL.revokeObjectURL(url)
    } catch (caught) {
      setNotice(caught instanceof ApiError ? caught.message : tx('No se pudo generar la exportación.'))
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="hisp-products">
      <header className="pagehead">
        <div>
          <p className="eyebrow">{tx('Gestión logística / Catálogo maestro')}</p>
          <h2>{tx('Productos')}</h2>
          <p>{tx('Administra la información técnica y comercial de los equipos, materiales y suministros.')}</p>
        </div>
        <div className="actions">
          <button type="button" className="btn" disabled={exporting} onClick={() => void
  exportCatalog()}>
            <DownloadIcon /> <span className="label">{tx('Exportar')}</span>
          </button>
          {canManage ? <button type="button" className="btn primary" onClick={() => openForm(null)}><span aria-hidden="true">+</span> <span className="label">{tx('Nuevo producto')}</span></button> : null}
        </div>
      </header>
      {notice ? <p role="status" className="catalog-note">{notice}</p> : null}
      <div className="stats">
        <Stat tone="products" mark="01" label={tx('Productos registrados')} value={indicators.registered} note={tx('Registros activos del catálogo')} icon={<GridIcon />} />
        <Stat tone="new" mark="02" label={tx('Unidades nuevas')} value={indicators.newUnits} note={tx('Calculado desde movimientos confirmados')} meter={share(indicators.newUnits, unitTotal)} icon={<GemIcon />} />
        <Stat tone="used" mark="03" label={tx('Unidades usadas')} value={indicators.usedUnits} note={tx('Calculado desde movimientos confirmados')} meter={share(indicators.usedUnits, unitTotal)} icon={<RingsIcon />} />
        <Stat tone="damaged" mark="04" label={tx('Unidades dañadas')} value={indicators.damagedUnits} note={tx('Calculado desde movimientos confirmados')} meter={share(indicators.damagedUnits, unitTotal)} icon={<AlertIcon />} />
      </div>
      <div className="panel">
        <div className="toolbar">
          <label className="search">
            <SearchIcon />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tx('Buscar por código, nombre, descripción, marca, modelo o código de barras...')} />
          </label>
          <select className="filter" aria-label={tx('Categoría')} value={categoryId} onChange={(event) => { setCategoryId(event.target.value); setPage(0) }}>
            <option value="">{tx('Todas las categorías')}</option>
            {categories.map((item) => <option key={item.id} value={item.id}>{categoryLabel(item, categories)}</option>)}
          </select>
          <select className="filter" aria-label={tx('Marca')} value={brandId} onChange={(event) => { setBrandId(event.target.value); setPage(0) }}>
            <option value="">{tx('Todas las marcas')}</option>
            {brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          {filtered ? <button type="button" className="btn" onClick={() => { setQuery(''); setDebounced(''); setCategoryId(''); setBrandId(''); setPage(0) }}>{tx('Restablecer')}</button> : null}
          <div className="menu" ref={menuRef}>
            <button type="button" className="btn" aria-expanded={columnsOpen} aria-controls="product-columns" disabled={view !== 'list'} onClick={() => setColumnsOpen((open) => !open)}><SlidersIcon /> {tx('Columnas')} <span className="chevron" aria-hidden="true">▾</span></button>
            {columnsOpen && view === 'list' ? (
              <div className="menu-panel" id="product-columns">
                <div className="menu-head"><b>{tx('Columnas visibles')}</b><button type="button" onClick={() => setColumns(defaultColumns())}>{tx('Restablecer')}</button></div>
                {OPTIONAL_COLUMNS.map(([key, label]) => (
                  <label key={key}><input type="checkbox" checked={columns[key]} onChange={() => setColumns((current) => ({ ...current, [key]: !current[key] }))} /> {tx(label)}</label>
                ))}
              </div>
            ) : null}
          </div>
          <ViewModeToggle
            listActive={view === 'list'}
            onList={() => { setView('list'); window.localStorage.setItem(VIEW_KEY, 'list') }}
            onBlocks={() => { setView('blocks'); setColumnsOpen(false); window.localStorage.setItem(VIEW_KEY, 'blocks') }}
          />
        </div>
        <p className="toolbar-note">{tx('Selecciona las columnas que necesitas visualizar. La ficha de detalle conserva todos los atributos del producto; las existencias se consultan desde movimientos confirmados.')}</p>
        {error ? <div className="status" role="alert">{error} <button type="button" className="btn" onClick={() => setReload((value) => value + 1)}>{tx('Reintentar')}</button></div> : null}
        {loading && items.length === 0 ? <p className="status">{tx('Cargando catálogo…')}</p> : null}
        {!loading && !error && items.length === 0 ? <div className="empty"><strong>{tx('No se encontraron productos')}</strong>{tx('Modifica los términos de búsqueda o los filtros aplicados.')}</div> : null}
        {view === 'list' && items.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{tx('Producto')}</th>
                  {visible.has('code') ? <th>{tx('Código interno')}</th> : null}
                  {visible.has('description') ? <th>{tx('Descripción')}</th> : null}
                  {visible.has('category') ? <th>{tx('Categoría')}</th> : null}
                  {visible.has('brand') ? <th>{tx('Marca')}</th> : null}
                  {visible.has('model') ? <th>{tx('Modelo')}</th> : null}
                  {visible.has('unit') ? <th>{tx('Unidad')}</th> : null}
                  {visible.has('barcode') ? <th>{tx('Código de barras')}</th> : null}
                  {visible.has('minimum') ? <th>{tx('Stock mínimo')}</th> : null}
                  {visible.has('serial') ? <th>{tx('Control serie')}</th> : null}
                  {visible.has('created') ? <th>{tx('Creado')}</th> : null}
                  {visible.has('updated') ? <th>{tx('Actualizado')}</th> : null}
                  <th>{tx('Acciones')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <div className="product-cell">
                        <ProductPhoto id={product.id} hasImage={product.hasImage} alt="" compact />
                        <div><div className="product-name">{product.name}</div><div className="product-sub">{product.model || product.subcategoryName || product.categoryName}</div></div>
                      </div>
                    </td>
                    {visible.has('code') ? <td className="code">{product.code}</td> : null}
                    {visible.has('description') ? <td>{product.description || tx('Sin descripción')}</td> : null}
                    {visible.has('category') ? <td><span className="pill">{product.subcategoryName || product.categoryName}</span></td> : null}
                    {visible.has('brand') ? <td>{product.brandName || tx('Genérico/Sin marca')}</td> : null}
                    {visible.has('model') ? <td className="muted">{product.model || tx('Sin modelo')}</td> : null}
                    {visible.has('unit') ? <td><span className="pill">{product.unitSymbol || product.unitName}</span></td> : null}
                    {visible.has('barcode') ? <td className="code">{product.barcode || tx('Sin código')}</td> : null}
                    {visible.has('minimum') ? <td className="code">{product.minimumStock}</td> : null}
                    {visible.has('serial') ? <td className={product.requiresSerial ? 'serial yes' : 'muted'}>{product.requiresSerial ? tx('Sí') : tx('No')}</td> : null}
                    {visible.has('created') ? <td>{formatDate(product.createdAt)}</td> : null}
                    {visible.has('updated') ? <td>{formatDate(product.updatedAt)}</td> : null}
                    <td>
                      <div className="row-actions">
                        <button type="button" className="icon-btn" title={tx('Ver detalles')} aria-label={tx('Ver detalles de {v0}', { v0: product.name })} onClick={(event) => openDetails(product, event.currentTarget)}><EyeIcon /></button>
                        {canManage ? <button type="button" className="icon-btn" title={tx('Editar producto')} aria-label={tx('Editar {v0}', { v0: product.name })} onClick={() => openForm(product)}><PencilIcon /></button> : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {view === 'blocks' && items.length > 0 ? (
          <div className="blocks">
            {items.map((product) => (
              <article key={product.id} className="card">
                <div className="card-photo">
                  {product.hasImage ? <ProductPhoto id={product.id} hasImage alt={product.name} /> : <div className="photo-placeholder"><span><BoxIcon /></span><small>{tx('Imagen no registrada')}</small></div>}
                  <span className="photo-tag">{product.subcategoryName || product.categoryName}</span>
                </div>
                <div className="card-content">
                  <div className="card-topline"><span className="card-code">{product.code}</span><span className="pill">{product.unitSymbol || tx('Sin unidad')}</span></div>
                  <h3 className="card-title">{product.name}</h3>
                  <p className="card-desc" title={product.description ?? undefined}>{product.description || tx('Sin descripción')}</p>
                  <div className="card-specs">
                    <div><div className="spec-label">{tx('Marca')}</div><div className="spec-value" title={product.brandName || tx('Genérico/Sin marca')}>{product.brandName || tx('Genérico/Sin marca')}</div></div>
                    <div><div className="spec-label">{tx('Modelo')}</div><div className="spec-value" title={product.model || tx('Sin modelo')}>{product.model || tx('Sin modelo')}</div></div>
                    <div><div className="spec-label">{tx('Stock mínimo')}</div><div className="spec-value">{product.minimumStock} {product.unitSymbol}</div></div>
                    <div><div className="spec-label">{tx('Código de barras')}</div><div className="spec-value" title={product.barcode || tx('Sin código')}>{product.barcode || tx('Sin código')}</div></div>
                  </div>
                  <div className="card-actions">
                    <span className="card-code">{product.requiresSerial ? tx('Control por serie') : tx('Sin control por serie')}</span>
                    <div className="card-tools">
                      <button type="button" className="icon-btn" title={tx('Ver detalles')} aria-label={tx('Ver detalles de {v0}', { v0: product.name })} onClick={(event) => openDetails(product, event.currentTarget)}><EyeIcon /></button>
                      {canManage ? <button type="button" className="icon-btn" title={tx('Editar producto')} aria-label={tx('Editar {v0}', { v0: product.name })} onClick={() => openForm(product)}><PencilIcon /></button> : null}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : null}
        <div className="footer">
          <span>{tx('Mostrando')} {from}–{to} de {total}</span>
          <div className="pager">
            <button type="button" className="btn" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>{tx('Anterior')}</button>
            <button type="button" className="btn" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage((value) => value + 1)}>{tx('Siguiente')}</button>
          </div>
        </div>
      </div>
      <p className="catalog-note">{tx('Las unidades nuevas, usadas y dañadas se calculan con movimientos confirmados. No son un saldo manual guardado en la ficha del producto.')}</p>
      {selected ? <ProductDrawer product={selected} canManage={canManage} onClose={() => { setSelected(null); detailOpener.current?.focus() }} onEdit={() => openForm(selected)} onDelete={() => void
  removeProduct(selected)} /> : null}
      {dialog}
    </section>
  )
}

function Stat({ tone, mark, label, value, note, meter, icon }: { tone: 'products' | 'new' | 'used' | 'damaged'; mark: string; label: string; value: number; note: string; meter?: number; icon: ReactNode }) {
  const tones = {
    products: ['#176c9d', '#53a8cb', '#eaf5fb', 'rgba(36,139,190,.10)'],
    new: ['#16836a', '#55b99b', '#eaf7f2', 'rgba(31,163,122,.10)'],
    used: ['#b7791f', '#e1b65f', '#fbf5e9', 'rgba(211,157,55,.12)'],
    damaged: ['#bd4b4b', '#e18478', '#fcf0ef', 'rgba(206,83,76,.10)'],
  } as const
  const [accent, secondary, tint, glow] = tones[tone]
  return (
    <article className="stat" style={{ ['--accent' as string]: accent, ['--accent-2' as string]: secondary, ['--tint' as string]: tint, ['--glow' as string]: glow }}>
      <div className="icon" aria-hidden="true">{icon}</div>
      <div className="copy">
        <p className="label">{label}</p>
        <strong>{new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(value)}</strong>
        <p className="note"><i />{note}</p>
        {meter != null ? <div className="meter" aria-hidden="true"><span style={{ width: `${meter}%` }} /></div> : null}
      </div>
      <span className="mark" aria-hidden="true">{mark}</span>
    </article>
  )
}

function ProductDrawer({ product, canManage, onClose, onEdit, onDelete }: { product: CatalogProduct; canManage: boolean; onClose: () => void; onEdit: () => void; onDelete: () => void }) {
  const ref = useDialog<HTMLElement>(true, onClose)
  const titleId = useId()
  return (
    <>
      <button type="button" className="backdrop" aria-label={tx('Cerrar detalles')} onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
        <header className="sheet-head">
          <div><h3 id={titleId}>{tx('Detalles del producto')}</h3><p>{tx('Ficha completa del catálogo maestro')}</p></div>
          <button type="button" className="close" aria-label={tx('Cerrar')} onClick={onClose}>×</button>
        </header>
        <div className="sheet-body">
          <div className="detail-hero">
            <div className="detail-photo">{product.hasImage ? <ProductPhoto id={product.id} hasImage alt={product.name} /> : <BoxIcon />}</div>
            <div>
              <div className="detail-name">{product.name}</div>
              <div className="detail-code">{tx('Código interno:')} {product.code}</div>
              <div className="detail-badges"><span className="pill">{product.subcategoryName || product.categoryName}</span><span className="pill">{product.unitSymbol || tx('Sin unidad')}</span></div>
            </div>
          </div>
          <section className="detail-section"><h4>{tx('Identificación del producto')}</h4><div className="detail-grid"><Detail label={tx('Código interno')} value={product.code} /><Detail label={tx('Nombre')} value={product.name} /><Detail label={tx('Descripción')} value={product.description} wide /><Detail label={tx('Código de barras')} value={product.barcode} /><Detail label={tx('Imagen')} value={product.hasImage ? tx('Imagen registrada') : tx('Sin imagen registrada')} /></div></section>
          <section className="detail-section"><h4>{tx('Clasificación y especificaciones')}</h4><div className="detail-grid"><Detail label={tx('Categoría')} value={product.categoryName} wide /><Detail label={tx('Subcategoría')} value={product.subcategoryName} /><Detail label={tx('Marca')} value={product.brandName || tx('Genérico/Sin marca')} /><Detail label={tx('Modelo')} value={product.model} /><Detail label={tx('Unidad de medida')} value={product.unitName || product.unitSymbol} /></div></section>
          <section className="detail-section"><h4>{tx('Control de inventario')}</h4><div className="detail-grid"><Detail label={tx('Stock mínimo')} value={`${product.minimumStock} ${product.unitSymbol}`} /><Detail label={tx('Control por número de serie')} value={product.requiresSerial ? tx('Sí. No registra cada serie individual.') : tx('No')} /><Detail label={tx('Existencias')} value={tx('Se consultan desde los movimientos confirmados; no se almacenan en la ficha del producto.')} wide /></div></section>
          <section className="detail-section"><h4>{tx('Registro y observaciones')}</h4><div className="detail-grid"><Detail label={tx('Fecha de creación')} value={formatDate(product.createdAt)} /><Detail label={tx('Última actualización')} value={formatDate(product.updatedAt)} /><Detail label={tx('Observaciones')} value={product.observations} wide /></div></section>
        </div>
        <footer className="sheet-foot">
          <button type="button" className="btn" onClick={onClose}>{tx('Cerrar')}</button>
          {canManage ? <button type="button" className="btn" onClick={onDelete}>{tx('Eliminar')}</button> : null}
          {canManage ? <button type="button" className="btn primary" onClick={onEdit}>{tx('Editar producto')}</button> : null}
        </footer>
      </aside>
    </>
  )
}

function ProductForm({ companyId, product, categories, units, onClose, onSaved }: { companyId: string; product: CatalogProduct | null; categories: Option[]; units: UnitOption[]; onClose: () => void; onSaved: (saved: CatalogProduct, updating: boolean) => void }) {
  const { ask, dialog } = useConfirmDialog()
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const registrarName = session?.user.email.split('@')[0]?.trim() ?? ''
  const registrarError = session && !registrarName ? tx('La cuenta autenticada no tiene un nombre de usuario disponible.') : null
  const fileRef = useRef<HTMLInputElement>(null)
  const [persistedId, setPersistedId] = useState(product?.id ?? '')
  const [draft, setDraft] = useState<Draft>(() => product ? draftFrom(product) : EMPTY_DRAFT)
  const [baseline] = useState<Draft>(() => product ? draftFrom(product) : EMPTY_DRAFT)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sites, setSites] = useState<{ id: string; name: string }[]>([])
  const [sitesReady, setSitesReady] = useState(false)
  const [stockTouched, setStockTouched] = useState({ initial: false, minimum: false })
  const [existingImage, setExistingImage] = useState(Boolean(product?.hasImage) && !draft.dropImage)
  const preview = useMemo(() => draft.file ? URL.createObjectURL(draft.file) : null, [draft.file])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  const roots = categories.filter((item) => !item.parentId)
  const children = categories.filter((item) => item.parentId === draft.categoryId)
  const completed = [draft.name.trim(), draft.categoryId, draft.unitId].filter(Boolean).length
  const percent = Math.round((completed / 3) * 100)
  const updating = Boolean(product || persistedId)
  useEffect(() => {
    if (updating || !companyId) return
    let active = true
    setSitesReady(false)
    void
  apiClient.getJson(`/api/v1/warehouse/sites?companyId=${encodeURIComponent(companyId)}`).then((body) => {
      if (!active) return
      const next = Array.isArray(body) ? body.flatMap((item) => {
        if (!isRecord(item) || typeof item.id !== 'string' || typeof item.name !== 'string' || item.isActive === false)
  return []
        return [{ id: item.id, name: item.name }]
      }) : []
      setSites(next)
      setSitesReady(true)
      setDraft((current) => ({ ...current, warehouseId: current.warehouseId || (next.length === 1 ? next[0]?.id ?? '' : '') }))
    }).catch(() => { if (active) { setSites([]); setSitesReady(true) } })
    return () => { active = false }
  }, [companyId, updating])

  function dirty() {
    return JSON.stringify({ ...draft, file: Boolean(draft.file) }) !== JSON.stringify({ ...baseline, file: false })
  }
  async function leave() {
    if (dirty() && !(await ask({ title: tx('Cambios sin guardar'), body: tx('Hay cambios sin guardar. ¿Desea salir de todos modos?'), confirmLabel: tx('Salir') }))) return
    onClose()
  }
  async function clearForm() {
    if (dirty() && !(await ask({ title: tx('Limpiar formulario'), body: tx('¿Desea limpiar el formulario? Se descartarán los datos escritos.'), confirmLabel: tx('Limpiar') }))) return
    setDraft(product ? { ...baseline, file: null, dropImage: false } : EMPTY_DRAFT)
    setExistingImage(Boolean(product?.hasImage))
    setErrors({})
    setStockTouched({ initial: false, minimum: false })
    setFormError(null)
    if (fileRef.current) fileRef.current.value = ''
  }
  function chooseFile(file: File | undefined) {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setErrors((current) => ({ ...current, file: 'La imagen debe ser JPG, PNG o WEBP de hasta 5 MB.' }))
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    setErrors((current) => ({ ...current, file: '' }))
    setDraft((current) => ({ ...current, file, dropImage: false }))
  }
  function removeImage() {
    setDraft((current) => ({ ...current, file: null, dropImage: existingImage || current.dropImage }))
    setExistingImage(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const next = validate(draft, companyId, children, updating, sites, sitesReady)
    setStockTouched({ initial: true, minimum: true })
    setErrors(next)
    if (Object.keys(next).length > 0) {
      setFormError(next.companyId ?? tx('Completa los campos obligatorios antes de guardar.'))
      return
    }
    if (!registrarName) {
      setFormError(registrarError || tx('La cuenta autenticada no tiene un nombre de usuario disponible.'))
      return
    }
    setBusy(true)
    setFormError(null)
    try {
      const saved = asProduct(await apiClient.postJson('/api/v1/warehouse/products', {
        ...(persistedId ? { id: persistedId } : {}),
        companyId,
        name: draft.name.trim(),
        description: draft.description.trim(),
        categoryId: draft.categoryId,
        subcategoryId: draft.subcategoryId || null,
        brandName: draft.brandName.trim(),
        model: draft.model.trim(),
        unitId: draft.unitId,
        minimumStock: draft.minimumStock.trim() || '0',
        ...(!updating ? { initialStock: draft.initialStock.trim() || '0', ...(Number(draft.initialStock.trim() || '0') > 0 && (draft.warehouseId || sites[0]?.id) ? { warehouseId: draft.warehouseId || sites[0]?.id } : {}) } : {}),
        observations: draft.observations.trim(),
      }))
      if (!saved)
  throw new Error('empty')
      setPersistedId(saved.id)
      if (draft.file) {
        const body = new FormData()
        body.append('image', draft.file)
        await apiClient.postForm(`/api/v1/warehouse/products/${saved.id}/image`, body)
      } else if (draft.dropImage) {
        await apiClient.deleteJson(`/api/v1/warehouse/products/${saved.id}/image`)
      }
      onSaved(saved, updating)
    } catch (caught) {
      setFormError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar el producto. Los datos del formulario se conservan.'))
    } finally {
      setBusy(false)
    }
  }

  const showImage = Boolean(preview || (existingImage && product && !draft.dropImage))
  return (
    <section className="hisp-product-form">
      <button type="button" className="back" onClick={() => void
  leave()}>{tx('← Volver a productos')}</button>
      <header className="page-head">
        <div>
          <p className="eyebrow">{tx('Catálogo maestro / Productos')}</p>
          <h2>{updating ? tx('Editar producto') : tx('Registrar producto')}</h2>
          <p>{updating ? tx('Actualiza los atributos del producto. El código interno no se modifica desde aquí.') : tx('Incorpora un equipo, material o suministro al catálogo de la empresa.')}</p>
        </div>
        <button type="button" className="btn" onClick={() => void
  clearForm()}><ResetIcon /> {tx('Limpiar formulario')}</button>
      </header>
      <div className="progress" aria-live="polite">
        <div>
          <div className="progress-label">{tx('Registro de producto')}</div>
          <div className="progress-sub">{tx('Completa los datos principales y las especificaciones del artículo.')}</div>
        </div>
        <div className="progress-middle">
          <div className="progress-track"><div className="progress-fill" style={{ width: `${percent}%` }} /></div>
          <div className="progress-meta"><span>{tx('Campos obligatorios completados')}</span><span>{completed} {'de 3'}</span></div>
        </div>
        <div className="progress-pct">{percent}%</div>
      </div>
      <form className="form-card" onSubmit={(event) => void
  submit(event)}>
        {formError ? <p role="alert" className="error">{formError}</p> : null}
        <section className="block">
          <div className="section-head"><span className="section-number">01</span><div><h3>{tx('Identificación del producto')}</h3><p>{tx('Registra la identidad principal y una imagen que facilite su reconocimiento en el catálogo.')}</p></div></div>
          <div className="identity-grid">
            <div className="photo-box">
              <div className="photo-preview">
                {preview ? <img src={preview} alt={tx('Vista previa de la imagen seleccionada')} /> : existingImage && product && !draft.dropImage ? <ProductPhoto id={product.id} hasImage alt={product.name} /> : <ImageIcon />}
              </div>
              <div className="photo-title">{tx('Imagen del producto')}</div>
              <p className="photo-hint">{tx('JPG, PNG o WEBP · Recomendado 1:1')}<br />{tx('La fotografía aparecerá en las tarjetas del catálogo.')}</p>
              <div className="photo-actions">
                <button type="button" onClick={() => fileRef.current?.click()}>{tx('＋ Subir imagen')}</button>
                {showImage ? <button type="button" onClick={removeImage}>{tx('Quitar')}</button> : null}
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => chooseFile(event.target.files?.[0])} />
              {errors.file ? <p className="error">{errors.file}</p> : null}
            </div>
            <div className="fields">
              <label className="field full" htmlFor="product-name"><span className="field-label">{tx('Nombre del producto')} <span className="required">*</span></span>
                <input id="product-name" required maxLength={200} placeholder={tx('Ej. Router Wi-Fi doble banda')} aria-invalid={Boolean(errors.name)} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
                {errors.name ? <p className="error">{errors.name}</p> : null}
              </label>
              <label className="field full" htmlFor="product-description"><span className="field-label">{tx('Descripción')}</span>
                <textarea id="product-description" maxLength={1000} placeholder={tx('Describe características, uso o especificaciones relevantes...')} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
                <span className="hint">{draft.description.length} / 1000 caracteres</span>
                {errors.description ? <p className="error">{errors.description}</p> : null}
              </label>
              <label className="field full" htmlFor="product-registered-by"><span className="field-label">{tx('Registrado por')}</span>
                <input id="product-registered-by" value={registrarName} readOnly />
                {registrarError ? <p className="error">{registrarError}</p> : <span className="hint">{tx('Se completa automáticamente con el usuario de la cuenta autenticada.')}</span>}
              </label>
            </div>
          </div>
        </section>
        <section className="block">
          <div className="section-head"><span className="section-number">02</span><div><h3>{tx('Clasificación y especificaciones')}</h3><p>{tx('Organiza el producto dentro de la estructura de categorías y define sus referencias comerciales.')}</p></div></div>
          <div className="fields">
            <label className="field" htmlFor="product-category"><span className="field-label">{tx('Categoría')} <span className="required">*</span></span>
              <select id="product-category" required aria-invalid={Boolean(errors.categoryId)} value={draft.categoryId} onChange={(event) => setDraft({ ...draft, categoryId: event.target.value, subcategoryId: '' })}>
                <option value="">{tx('Seleccionar categoría')}</option>
                {roots.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              {roots.length === 0 ? <span className="hint">{tx('No hay categorías registradas en el catálogo.')}</span> : null}
              {errors.categoryId ? <p className="error">{errors.categoryId}</p> : null}
            </label>
            <label className="field" htmlFor="product-subcategory"><span className="field-label">{tx('Subcategoría')}</span>
              <select id="product-subcategory" value={draft.subcategoryId} onChange={(event) => setDraft({ ...draft, subcategoryId: event.target.value })} disabled={!draft.categoryId}>
                <option value="">{draft.categoryId ? tx('Seleccionar subcategoría') : tx('Seleccione una categoría primero')}</option>
                {children.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              <span className="hint">{!draft.categoryId ? tx('La subcategoría depende de la categoría seleccionada.') : children.length === 0 ? tx('Esta categoría no tiene subcategorías registradas.') : tx('La subcategoría debe corresponder a la categoría seleccionada.')}</span>
              {errors.subcategoryId ? <p className="error">{errors.subcategoryId}</p> : null}
            </label>
            <label className="field" htmlFor="product-brand"><span className="field-label">{tx('Marca')}</span>
              <input id="product-brand" maxLength={120} placeholder={tx('Ej. VSOL, MikroTik, Huawei o Genérico')} value={draft.brandName} onChange={(event) => setDraft({ ...draft, brandName: event.target.value })} />
              <span className="hint">{tx('Escriba la marca o déjelo vacío si no aplica.')}</span>
              {errors.brandName ? <p className="error">{errors.brandName}</p> : null}
            </label>
            <label className="field" htmlFor="product-model"><span className="field-label">{tx('Modelo')}</span>
              <input id="product-model" maxLength={120} placeholder={tx('Modelo o referencia del fabricante')} value={draft.model} onChange={(event) => setDraft({ ...draft, model: event.target.value })} />
              {errors.model ? <p className="error">{errors.model}</p> : null}
            </label>
            <label className="field" htmlFor="product-unit"><span className="field-label">{tx('Unidad de medida')} <span className="required">*</span></span>
              <select id="product-unit" required aria-invalid={Boolean(errors.unitId)} value={draft.unitId} onChange={(event) => setDraft({ ...draft, unitId: event.target.value })}>
                <option value="">{tx('Seleccionar unidad')}</option>
                {units.map((item) => <option key={item.id} value={item.id}>{item.symbol} - {item.name}</option>)}
              </select>
              {errors.unitId ? <p className="error">{errors.unitId}</p> : null}
            </label>
          </div>
        </section>
        <section className="block last">
          <div className="section-head"><span className="section-number">03</span><div><h3>{tx('Control de inventario')}</h3><p>{tx('Registra las existencias iniciales y define el nivel de alerta.')}</p></div></div>
          <div className="inventory-panel">
            <div className="inventory-intro">
              <div className="inventory-symbol" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 18V6m0 12h16M7 14l3-4 3 2 4-6" /></svg>
              </div>
              <div>
                <div className="inventory-heading">{tx('Umbral de reposición')}</div>
                <div className="inventory-copy">{tx('Recibe una alerta cuando las existencias alcancen el mínimo configurado.')}</div>
              </div>
            </div>
            <div className={`inventory-grid${updating ? ' inventory-grid-edit' : ''}`}>
              {updating ? null : (
                <label className="stock-field" htmlFor="product-initial"><span className="field-label">{tx('Stock inicial')} <span className="required">*</span></span>
                  <span className="stock-control">
                    <input
                      id="product-initial"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={MAX_STOCK_DIGITS}
                      required
                      aria-invalid={Boolean(errors.initialStock)}
                      value={draft.initialStock}
                      onChange={(event) => {
                        const initialStock = sanitizeStockInput(event.target.value)
                        setDraft({ ...draft, initialStock })
                        if (stockTouched.initial) setErrors((current) => ({ ...current, initialStock: stockFieldError(initialStock, true) ?? '' }))
                      }}
                      onBlur={() => {
                        const initialStock = normalizeStockInteger(draft.initialStock)
                        setDraft((current) => ({ ...current, initialStock }))
                        setStockTouched((current) => ({ ...current, initial: true }))
                        setErrors((current) => ({ ...current, initialStock: stockFieldError(initialStock, true) ?? '' }))
                      }}
                    />
                    <span>unidades</span>
                  </span>
                  <span className="hint">{tx('Cantidad disponible al registrar el producto.')}</span>
                  {errors.initialStock ? <p className="error">{errors.initialStock}</p> : null}
                </label>
              )}
              <label className="stock-field" htmlFor="product-minimum"><span className="field-label">{tx('Stock mínimo')}</span>
                <span className="stock-control">
                  <input
                    id="product-minimum"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={MAX_STOCK_DIGITS}
                    aria-invalid={Boolean(errors.minimumStock)}
                    value={draft.minimumStock}
                    onChange={(event) => {
                      const minimumStock = sanitizeStockInput(event.target.value)
                      setDraft({ ...draft, minimumStock })
                      if (stockTouched.minimum) setErrors((current) => ({ ...current, minimumStock: stockFieldError(minimumStock, false) ?? '' }))
                    }}
                    onBlur={() => {
                      const minimumStock = normalizeStockInteger(draft.minimumStock)
                      setDraft((current) => ({ ...current, minimumStock }))
                      setStockTouched((current) => ({ ...current, minimum: true }))
                      setErrors((current) => ({ ...current, minimumStock: stockFieldError(minimumStock, false) ?? '' }))
                    }}
                  />
                  <span>unidades</span>
                </span>
                <span className="hint">{tx('Nivel que activa la alerta de reposición.')}</span>
                {errors.minimumStock ? <p className="error">{errors.minimumStock}</p> : null}
              </label>
              <label className="notes-field" htmlFor="product-notes"><span className="field-label">{tx('Observaciones internas')} <span className="optional">{tx('Opcional')}</span></span>
                <textarea id="product-notes" maxLength={1500} placeholder={tx('Notas adicionales para el personal de almacén...')} value={draft.observations} onChange={(event) => setDraft({ ...draft, observations: event.target.value })} />
                {errors.observations ? <p className="error">{errors.observations}</p> : null}
              </label>
            </div>
            {!updating && Number(draft.initialStock || '0') > 0 && sites.length > 1 ? (
              <label className="field warehouse-field" htmlFor="product-warehouse"><span className="field-label">{tx('Almacén de ingreso')} <span className="required">*</span></span>
                <select id="product-warehouse" required aria-invalid={Boolean(errors.warehouseId)} value={draft.warehouseId} onChange={(event) => setDraft({ ...draft, warehouseId: event.target.value })}>
                  <option value="">{tx('Seleccionar almacén')}</option>
                  {sites.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <span className="hint">{tx('El stock inicial se registra como entrada en el almacén seleccionado.')}</span>
                {errors.warehouseId ? <p className="error">{errors.warehouseId}</p> : null}
              </label>
            ) : null}
            {!updating && sitesReady && Number(draft.initialStock || '0') > 0 && sites.length === 0 ? <p className="error">{tx('No hay un almacén activo para registrar el stock inicial.')}</p> : null}
          </div>
        </section>
        <div className="form-footer">
          <p className="footer-note"><span className="required">*</span> {tx('Campos obligatorios. El stock se registra mediante movimientos de inventario.')}</p>
          <div className="footer-actions">
            <button type="button" className="btn" onClick={() => void
  leave()}>{tx('Cancelar')}</button>
            <button type="submit" className="btn primary" disabled={busy || !companyId}>{busy ? tx('Guardando…') : tx('Guardar producto')}</button>
          </div>
        </div>
      </form>
      {dialog}
    </section>
  )
}

function ProductPhoto({ id, hasImage, alt, compact }: { id: string; hasImage: boolean; alt: string; compact?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!hasImage) return
    let active = true
    let objectUrl = ''
    void
  apiClient.getBlob(`/api/v1/warehouse/products/${id}/image`).then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      if (active) setUrl(objectUrl)
    }).catch(() => { if (active) setUrl(null) })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [hasImage, id])
  if (compact)
  return url ? <img className="thumb" src={url} alt={alt} /> : <span className="thumb" aria-hidden="true"><BoxIcon /></span>
  if (!hasImage || !url)
  return null
    return <img src={url} alt={alt} />
}

function useDialog<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const node = ref.current
    const focusable = () => Array.from(node?.querySelectorAll<HTMLElement>('button, input, select, textarea, [href]') ?? [])
    window.setTimeout(() => focusable()[0]?.focus(), 0)
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
      if (event.key !== 'Tab') return
      const items = focusable()
      const first = items[0]
      const last = items[items.length - 1]
      if (!first || !last) return
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = previous; document.removeEventListener('keydown', onKey) }
  }, [open, onClose])
  return ref
}

function Detail({ label, value, wide }: { label: string; value: string | null; wide?: boolean }) {
  return <div className={wide ? 'detail-item full' : 'detail-item'}><div className="detail-label">{label}</div><div className="detail-value">{value?.trim() ? value : tx('No registrado')}</div></div>
}
function share(value: number, total: number) { return total > 0 ? Math.max(4, Math.round((value / total) * 100)) : 0 }
function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? tx('No registrado') : new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
function defaultColumns(): Record<ColumnKey, boolean> {
  return Object.fromEntries(OPTIONAL_COLUMNS.map(([key]) => [key, true])) as Record<ColumnKey, boolean>
}
function readColumns(): Record<ColumnKey, boolean> {
  const fallback = defaultColumns()
  try {
    const stored = JSON.parse(window.localStorage.getItem(COLUMN_KEY) ?? '{}') as Record<string, unknown>
    for (const [key] of OPTIONAL_COLUMNS)
  if (typeof stored[key] === 'boolean') fallback[key] = stored[key]
  } catch { return fallback }
  return fallback
}
function categoryLabel(item: Option, categories: Option[]) {
  const parent = categories.find((candidate) => candidate.id === item.parentId)
  return parent ? `${parent.name} · ${item.name}` : item.name
}
function draftFrom(product: CatalogProduct): Draft {
  return {
    name: product.name,
    description: product.description ?? '',
    categoryId: product.parentCategoryId ?? product.categoryId,
    subcategoryId: product.parentCategoryId ? product.categoryId : '',
    brandName: product.brandName ?? '',
    model: product.model ?? '',
    unitId: product.unitId,
    initialStock: '0',
    minimumStock: normalizeStockInteger(product.minimumStock) || product.minimumStock,
    warehouseId: '',
    observations: product.observations ?? '',
    file: null,
    dropImage: false,
  }
}
function sanitizeStockInput(value: string) {
  return value.replace(/\D/g, '').slice(0, MAX_STOCK_DIGITS)
}
function normalizeStockInteger(value: string) {
  const text = value.trim()
  if (!text)
  return ''
  if (/^\d+\.0+$/.test(text))
  return String(Number(text))
  if (!/^\d+$/.test(text))
  return text
  return String(Number(text))
}
function stockFieldError(value: string, required: boolean) {
  const text = value.trim()
  if (!text)
  return required ? tx('El stock inicial es obligatorio.') : null
  if (!/^\d+$/.test(text))
  return tx('Solo se permiten números enteros iguales o mayores que 0.')
  const amount = Number(text)
  if (!Number.isSafeInteger(amount) || amount < 0 || text.length > MAX_STOCK_DIGITS)
  return tx('Ingresa una cantidad válida.')
  return null
}
function validate(draft: Draft, companyId: string, children: Option[], updating: boolean, sites: { id: string; name: string }[], sitesReady: boolean) {
  const errors: Record<string, string> = {}
  if (!companyId) errors.companyId = 'No hay una empresa autorizada para registrar el producto.'
  if (!draft.name.trim()) errors.name = 'El nombre es obligatorio.'
  else if (draft.name.trim().length > 200) errors.name = 'El nombre admite hasta 200 caracteres.'
  if (draft.description.length > 1000) errors.description = 'La descripción admite hasta 1000 caracteres.'
  if (!draft.categoryId) errors.categoryId = 'Selecciona una categoría activa.'
  if (draft.subcategoryId && !children.some((item) => item.id === draft.subcategoryId)) errors.subcategoryId = 'La subcategoría debe corresponder a la categoría seleccionada.'
  if (draft.model.length > 120) errors.model = 'El modelo admite hasta 120 caracteres.'
  if (!draft.unitId) errors.unitId = 'Selecciona una unidad de medida activa.'
  if (draft.brandName.trim().length > 120) errors.brandName = 'La marca admite hasta 120 caracteres.'
  if (!updating) {
    const initialError = stockFieldError(draft.initialStock, true)
    if (initialError) errors.initialStock = initialError
    const initialAmount = Number(draft.initialStock.trim() || '0')
    if (!initialError && initialAmount > 0) {
      if (!sitesReady) errors.warehouseId = 'Espera a que se carguen los almacenes.'
      else if (sites.length === 0) errors.warehouseId = 'No hay un almacén activo para registrar el stock inicial.'
      else if (sites.length > 1 && !draft.warehouseId) errors.warehouseId = 'Selecciona el almacén que recibe el stock inicial.'
    }
  }
  const minimumError = stockFieldError(draft.minimumStock, false)
  if (minimumError) errors.minimumStock = minimumError
  if (draft.observations.length > 1500) errors.observations = 'Las observaciones admiten hasta 1500 caracteres.'
  return errors
}
function readCatalog(body: unknown) {
  const record = isRecord(body) ? body : {}
  const indicators = isRecord(record.indicators) ? record.indicators : {}
  return {
    items: Array.isArray(record.items) ? record.items.flatMap((item) => { const product = asProduct(item); return product ? [product] : [] }) : [],
    total: typeof record.total === 'number' ? record.total : 0,
    indicators: { registered: numberOf(indicators.registered), newUnits: numberOf(indicators.newUnits), usedUnits: numberOf(indicators.usedUnits), damagedUnits: numberOf(indicators.damagedUnits) },
  }
}
function asProduct(value: unknown): CatalogProduct | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.code !== 'string' || typeof value.name !== 'string')
  return null
  return {
    id: value.id, code: value.code, name: value.name, description: text(value.description),
    categoryId: typeof value.categoryId === 'string' ? value.categoryId : '',
    parentCategoryId: typeof value.parentCategoryId === 'string' ? value.parentCategoryId : null,
    categoryName: typeof value.categoryName === 'string' ? value.categoryName : tx('Sin categoría'),
    subcategoryName: text(value.subcategoryName), brandId: text(value.brandId), brandName: text(value.brandName), model: text(value.model),
    unitId: typeof value.unitId === 'string' ? value.unitId : '', unitSymbol: typeof value.unitSymbol === 'string' ? value.unitSymbol : '',
    unitName: typeof value.unitName === 'string' ? value.unitName : '', barcode: text(value.barcode),
    minimumStock: typeof value.minimumStock === 'string' ? value.minimumStock : '0.00', requiresSerial: value.requiresSerial === true,
    observations: text(value.observations), hasImage: value.hasImage === true,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : '', updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : '',
  }
}
function readOption(value: unknown): Option[] {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string' || value.isActive === false || value.deletedAt)
  return []
  return [{ id: value.id, name: value.name, parentId: typeof value.parentId === 'string' ? value.parentId : null }]
}
function readUnit(value: unknown): UnitOption[] {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string' || typeof value.symbol !== 'string' || value.isActive === false)
  return []
  return [{ id: value.id, name: value.name, symbol: value.symbol }]
}
function text(value: unknown) { return typeof value === 'string' && value.trim() ? value : null }
function numberOf(value: unknown) { return typeof value === 'number' && Number.isFinite(value) ? value : 0 }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }

function DownloadIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 4v11M8 11l4 4 4-4" /><path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></svg> }
function SearchIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg> }
function EyeIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg> }
function PencilIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 20l4.2-.8L19 8.4 15.6 5 4.8 15.8 4 20z" /></svg> }
function BoxIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4 9-4V7" /><path d="M12 11v10" /></svg> }
function GridIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 4v16M12 4v16M16 4v16M4 8h16M4 12h16M4 16h16" /></svg> }
function GemIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m12 3 9 9-9 9-9-9 9-9Z" /><path d="m12 8 4 4-4 4-4-4 4-4Z" /></svg> }
function RingsIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.2" /></svg> }
function AlertIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M12 3 22 20H2L12 3Z" /><path d="M12 9v5M12 17h.01" /></svg> }
function SlidersIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 5h16M4 12h16M4 19h16M8 3v4m8-4v4m-8 7v4m8-4v4" /></svg> }
function ResetIcon() { return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></svg> }
function ImageIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9" r="1.5" /><path d="m21 15-5-5L5 20" /></svg> }
