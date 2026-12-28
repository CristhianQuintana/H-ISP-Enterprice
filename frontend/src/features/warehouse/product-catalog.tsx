import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import './product-catalog.css'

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
  brandId: string
  model: string
  unitId: string
  barcode: string
  minimumStock: string
  requiresSerial: boolean
  observations: string
  file: File | null
  dropImage: boolean
}

const EMPTY_DRAFT: Draft = { name: '', description: '', categoryId: '', subcategoryId: '', brandId: '', model: '', unitId: '', barcode: '', minimumStock: '0', requiresSerial: false, observations: '', file: null, dropImage: false }

export function ProductCatalog({ companyId, canManage }: { companyId: string; canManage: boolean }) {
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
    void Promise.all([
      apiClient.getJson(`/api/v1/warehouse/categories${company}`),
      apiClient.getJson(`/api/v1/warehouse/brands${company}`),
      apiClient.getJson('/api/v1/warehouse/units'),
    ]).then(([categoryBody, brandBody, unitBody]) => {
      setCategories(Array.isArray(categoryBody) ? categoryBody.flatMap((item) => readOption(item)) : [])
      setBrands(Array.isArray(brandBody) ? brandBody.flatMap((item) => readOption(item)) : [])
      setUnits(Array.isArray(unitBody) ? unitBody.flatMap((item) => readUnit(item)) : [])
    }).catch(() => undefined)
  }, [companyId])

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
    if (companyId) params.set('companyId', companyId)
    if (debounced) params.set('q', debounced)
    if (categoryId) params.set('categoryId', categoryId)
    if (brandId) params.set('brandId', brandId)
    setLoading(true)
    void apiClient.getJson(`/api/v1/warehouse/products?${params.toString()}`).then((body) => {
      if (controller.signal.aborted) return
      const next = readCatalog(body)
      setItems(next.items)
      setTotal(next.total)
      setIndicators(next.indicators)
      setError(null)
    }).catch((caught: unknown) => {
      if (!controller.signal.aborted) setError(caught instanceof ApiError ? caught.message : 'No se pudo cargar el catálogo.')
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
        brands={brands}
        units={units}
        onClose={() => { setFormOpen(false); setEditing(null) }}
        onSaved={(saved, updating) => {
          setNotice(updating ? `Producto actualizado. Código interno ${saved.code}.` : `Producto registrado. Código interno ${saved.code}.`)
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
      setNotice(caught instanceof ApiError ? caught.message : 'No se pudo generar la exportación.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="hisp-products">
      <header className="pagehead">
        <div>
          <p className="eyebrow">Gestión logística / Catálogo maestro</p>
          <h2>Productos</h2>
          <p>Administra la información técnica y comercial de los equipos, materiales y suministros.</p>
        </div>
        <div className="actions">
          <button type="button" className="btn" onClick={() => setNotice('La importación de catálogo todavía no está disponible. No se procesó ningún archivo.')}>
            <UploadIcon /> <span className="label">Importar</span>
          </button>
          <button type="button" className="btn" disabled={exporting} onClick={() => void exportCatalog()}>
            <DownloadIcon /> <span className="label">Exportar</span>
          </button>
          {canManage ? <button type="button" className="btn primary" onClick={() => openForm(null)}><span aria-hidden="true">+</span> <span className="label">Nuevo producto</span></button> : null}
        </div>
      </header>
      {notice ? <p role="status" className="catalog-note">{notice}</p> : null}
      <div className="stats">
        <Stat tone="products" mark="01" label="Productos registrados" value={indicators.registered} note="Registros activos del catálogo" icon={<GridIcon />} />
        <Stat tone="new" mark="02" label="Unidades nuevas" value={indicators.newUnits} note="Calculado desde movimientos confirmados" meter={share(indicators.newUnits, unitTotal)} icon={<GemIcon />} />
        <Stat tone="used" mark="03" label="Unidades usadas" value={indicators.usedUnits} note="Calculado desde movimientos confirmados" meter={share(indicators.usedUnits, unitTotal)} icon={<RingsIcon />} />
        <Stat tone="damaged" mark="04" label="Unidades dañadas" value={indicators.damagedUnits} note="Calculado desde movimientos confirmados" meter={share(indicators.damagedUnits, unitTotal)} icon={<AlertIcon />} />
      </div>
      <div className="panel">
        <div className="toolbar">
          <label className="search">
            <SearchIcon />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por código, nombre, descripción, marca, modelo o código de barras..." />
          </label>
          <select className="filter" aria-label="Categoría" value={categoryId} onChange={(event) => { setCategoryId(event.target.value); setPage(0) }}>
            <option value="">Todas las categorías</option>
            {categories.map((item) => <option key={item.id} value={item.id}>{categoryLabel(item, categories)}</option>)}
          </select>
          <select className="filter" aria-label="Marca" value={brandId} onChange={(event) => { setBrandId(event.target.value); setPage(0) }}>
            <option value="">Todas las marcas</option>
            {brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          {filtered ? <button type="button" className="btn" onClick={() => { setQuery(''); setDebounced(''); setCategoryId(''); setBrandId(''); setPage(0) }}>Restablecer</button> : null}
          <div className="menu" ref={menuRef}>
            <button type="button" className="btn" aria-expanded={columnsOpen} aria-controls="product-columns" disabled={view !== 'list'} onClick={() => setColumnsOpen((open) => !open)}><SlidersIcon /> Columnas <span className="chevron" aria-hidden="true">▾</span></button>
            {columnsOpen && view === 'list' ? (
              <div className="menu-panel" id="product-columns">
                <div className="menu-head"><b>Columnas visibles</b><button type="button" onClick={() => setColumns(defaultColumns())}>Restablecer</button></div>
                {OPTIONAL_COLUMNS.map(([key, label]) => (
                  <label key={key}><input type="checkbox" checked={columns[key]} onChange={() => setColumns((current) => ({ ...current, [key]: !current[key] }))} /> {label}</label>
                ))}
              </div>
            ) : null}
          </div>
          <div className="view" role="group" aria-label="Vista del catálogo">
            <button type="button" aria-pressed={view === 'list'} onClick={() => { setView('list'); window.localStorage.setItem(VIEW_KEY, 'list') }}>☷ Lista</button>
            <button type="button" aria-pressed={view === 'blocks'} onClick={() => { setView('blocks'); setColumnsOpen(false); window.localStorage.setItem(VIEW_KEY, 'blocks') }}>▦ Bloques</button>
          </div>
        </div>
        <p className="toolbar-note">Selecciona las columnas que necesitas visualizar. La ficha de detalle conserva todos los atributos del producto; las existencias se consultan desde movimientos confirmados.</p>
        {error ? <div className="status" role="alert">{error} <button type="button" className="btn" onClick={() => setReload((value) => value + 1)}>Reintentar</button></div> : null}
        {loading && items.length === 0 ? <p className="status">Cargando catálogo…</p> : null}
        {!loading && !error && items.length === 0 ? <div className="empty"><strong>No se encontraron productos</strong>Modifica los términos de búsqueda o los filtros aplicados.</div> : null}
        {view === 'list' && items.length > 0 ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  {visible.has('code') ? <th>Código interno</th> : null}
                  {visible.has('description') ? <th>Descripción</th> : null}
                  {visible.has('category') ? <th>Categoría</th> : null}
                  {visible.has('brand') ? <th>Marca</th> : null}
                  {visible.has('model') ? <th>Modelo</th> : null}
                  {visible.has('unit') ? <th>Unidad</th> : null}
                  {visible.has('barcode') ? <th>Código de barras</th> : null}
                  {visible.has('minimum') ? <th>Stock mínimo</th> : null}
                  {visible.has('serial') ? <th>Control serie</th> : null}
                  {visible.has('created') ? <th>Creado</th> : null}
                  {visible.has('updated') ? <th>Actualizado</th> : null}
                  <th>Acciones</th>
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
                    {visible.has('description') ? <td>{product.description || 'Sin descripción'}</td> : null}
                    {visible.has('category') ? <td><span className="pill">{product.subcategoryName || product.categoryName}</span></td> : null}
                    {visible.has('brand') ? <td>{product.brandName || 'Genérico/Sin marca'}</td> : null}
                    {visible.has('model') ? <td className="muted">{product.model || 'Sin modelo'}</td> : null}
                    {visible.has('unit') ? <td><span className="pill">{product.unitSymbol || product.unitName}</span></td> : null}
                    {visible.has('barcode') ? <td className="code">{product.barcode || 'Sin código'}</td> : null}
                    {visible.has('minimum') ? <td className="code">{product.minimumStock}</td> : null}
                    {visible.has('serial') ? <td className={product.requiresSerial ? 'serial yes' : 'muted'}>{product.requiresSerial ? 'Sí' : 'No'}</td> : null}
                    {visible.has('created') ? <td>{formatDate(product.createdAt)}</td> : null}
                    {visible.has('updated') ? <td>{formatDate(product.updatedAt)}</td> : null}
                    <td>
                      <div className="row-actions">
                        <button type="button" className="icon-btn" title="Ver detalles" aria-label={`Ver detalles de ${product.name}`} onClick={(event) => openDetails(product, event.currentTarget)}><EyeIcon /></button>
                        {canManage ? <button type="button" className="icon-btn" title="Editar producto" aria-label={`Editar ${product.name}`} onClick={() => openForm(product)}><PencilIcon /></button> : null}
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
                  {product.hasImage ? <ProductPhoto id={product.id} hasImage alt={product.name} /> : <div className="photo-placeholder"><span><BoxIcon /></span><small>Imagen no registrada</small></div>}
                  <span className="photo-tag">{product.subcategoryName || product.categoryName}</span>
                </div>
                <div className="card-content">
                  <div className="card-topline"><span className="card-code">{product.code}</span><span className="pill">{product.unitSymbol || 'Sin unidad'}</span></div>
                  <h3 className="card-title">{product.name}</h3>
                  <p className="card-desc" title={product.description ?? undefined}>{product.description || 'Sin descripción'}</p>
                  <div className="card-specs">
                    <div><div className="spec-label">Marca</div><div className="spec-value" title={product.brandName || 'Genérico/Sin marca'}>{product.brandName || 'Genérico/Sin marca'}</div></div>
                    <div><div className="spec-label">Modelo</div><div className="spec-value" title={product.model || 'Sin modelo'}>{product.model || 'Sin modelo'}</div></div>
                    <div><div className="spec-label">Stock mínimo</div><div className="spec-value">{product.minimumStock} {product.unitSymbol}</div></div>
                    <div><div className="spec-label">Código de barras</div><div className="spec-value" title={product.barcode || 'Sin código'}>{product.barcode || 'Sin código'}</div></div>
                  </div>
                  <div className="card-actions">
                    <span className="card-code">{product.requiresSerial ? 'Control por serie' : 'Sin control por serie'}</span>
                    <div className="card-tools">
                      <button type="button" className="icon-btn" title="Ver detalles" aria-label={`Ver detalles de ${product.name}`} onClick={(event) => openDetails(product, event.currentTarget)}><EyeIcon /></button>
                      {canManage ? <button type="button" className="icon-btn" title="Editar producto" aria-label={`Editar ${product.name}`} onClick={() => openForm(product)}><PencilIcon /></button> : null}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : null}
        <div className="footer">
          <span>Mostrando {from}–{to} de {total}</span>
          <div className="pager">
            <button type="button" className="btn" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Anterior</button>
            <button type="button" className="btn" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage((value) => value + 1)}>Siguiente</button>
          </div>
        </div>
      </div>
      <p className="catalog-note">Las unidades nuevas, usadas y dañadas se calculan con movimientos confirmados. No son un saldo manual guardado en la ficha del producto.</p>
      {selected ? <ProductDrawer product={selected} canManage={canManage} onClose={() => { setSelected(null); detailOpener.current?.focus() }} onEdit={() => openForm(selected)} /> : null}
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

function ProductDrawer({ product, canManage, onClose, onEdit }: { product: CatalogProduct; canManage: boolean; onClose: () => void; onEdit: () => void }) {
  const ref = useDialog<HTMLElement>(true, onClose)
  const titleId = useId()
  return (
    <>
      <button type="button" className="backdrop" aria-label="Cerrar detalles" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
        <header className="sheet-head">
          <div><h3 id={titleId}>Detalles del producto</h3><p>Ficha completa del catálogo maestro</p></div>
          <button type="button" className="close" aria-label="Cerrar" onClick={onClose}>×</button>
        </header>
        <div className="sheet-body">
          <div className="detail-hero">
            <div className="detail-photo">{product.hasImage ? <ProductPhoto id={product.id} hasImage alt={product.name} /> : <BoxIcon />}</div>
            <div>
              <div className="detail-name">{product.name}</div>
              <div className="detail-code">Código interno: {product.code}</div>
              <div className="detail-badges"><span className="pill">{product.subcategoryName || product.categoryName}</span><span className="pill">{product.unitSymbol || 'Sin unidad'}</span></div>
            </div>
          </div>
          <section className="detail-section"><h4>Identificación del producto</h4><div className="detail-grid"><Detail label="Código interno" value={product.code} /><Detail label="Nombre" value={product.name} /><Detail label="Descripción" value={product.description} wide /><Detail label="Código de barras" value={product.barcode} /><Detail label="Imagen" value={product.hasImage ? 'Imagen registrada' : 'Sin imagen registrada'} /></div></section>
          <section className="detail-section"><h4>Clasificación y especificaciones</h4><div className="detail-grid"><Detail label="Categoría" value={product.categoryName} wide /><Detail label="Subcategoría" value={product.subcategoryName} /><Detail label="Marca" value={product.brandName || 'Genérico/Sin marca'} /><Detail label="Modelo" value={product.model} /><Detail label="Unidad de medida" value={product.unitName || product.unitSymbol} /></div></section>
          <section className="detail-section"><h4>Control de inventario</h4><div className="detail-grid"><Detail label="Stock mínimo" value={`${product.minimumStock} ${product.unitSymbol}`} /><Detail label="Control por número de serie" value={product.requiresSerial ? 'Sí. No registra cada serie individual.' : 'No'} /><Detail label="Existencias" value="Se consultan desde los movimientos confirmados; no se almacenan en la ficha del producto." wide /></div></section>
          <section className="detail-section"><h4>Registro y observaciones</h4><div className="detail-grid"><Detail label="Fecha de creación" value={formatDate(product.createdAt)} /><Detail label="Última actualización" value={formatDate(product.updatedAt)} /><Detail label="Observaciones" value={product.observations} wide /></div></section>
        </div>
        <footer className="sheet-foot">
          <button type="button" className="btn" onClick={onClose}>Cerrar</button>
          {canManage ? <button type="button" className="btn primary" onClick={onEdit}>Editar producto</button> : null}
        </footer>
      </aside>
    </>
  )
}

function ProductForm({ companyId, product, categories, brands, units, onClose, onSaved }: { companyId: string; product: CatalogProduct | null; categories: Option[]; brands: Option[]; units: UnitOption[]; onClose: () => void; onSaved: (saved: CatalogProduct, updating: boolean) => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [persistedId, setPersistedId] = useState(product?.id ?? '')
  const [draft, setDraft] = useState<Draft>(() => product ? draftFrom(product) : EMPTY_DRAFT)
  const [baseline] = useState<Draft>(() => product ? draftFrom(product) : EMPTY_DRAFT)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [existingImage, setExistingImage] = useState(Boolean(product?.hasImage) && !draft.dropImage)
  const preview = useMemo(() => draft.file ? URL.createObjectURL(draft.file) : null, [draft.file])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  const roots = categories.filter((item) => !item.parentId)
  const children = categories.filter((item) => item.parentId === draft.categoryId)
  const completed = [draft.name.trim(), draft.categoryId, draft.unitId].filter(Boolean).length
  const percent = Math.round((completed / 3) * 100)
  const updating = Boolean(product || persistedId)

  function dirty() {
    return JSON.stringify({ ...draft, file: Boolean(draft.file) }) !== JSON.stringify({ ...baseline, file: false })
  }
  function leave() {
    if (dirty() && !window.confirm('Hay cambios sin guardar. ¿Desea salir de todos modos?')) return
    onClose()
  }
  function clearForm() {
    if (dirty() && !window.confirm('¿Desea limpiar el formulario? Se descartarán los datos escritos.')) return
    setDraft(product ? { ...baseline, file: null, dropImage: false } : EMPTY_DRAFT)
    setExistingImage(Boolean(product?.hasImage))
    setErrors({})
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
    const next = validate(draft, companyId, children)
    setErrors(next)
    if (Object.keys(next).length > 0) {
      setFormError(next.companyId ?? 'Completa los campos obligatorios antes de guardar.')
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
        brandId: draft.brandId || null,
        model: draft.model.trim(),
        unitId: draft.unitId,
        barcode: draft.barcode.trim(),
        minimumStock: draft.minimumStock.trim() || '0',
        requiresSerial: draft.requiresSerial,
        observations: draft.observations.trim(),
      }))
      if (!saved) throw new Error('empty')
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
      setFormError(caught instanceof ApiError ? caught.message : 'No se pudo guardar el producto. Los datos del formulario se conservan.')
    } finally {
      setBusy(false)
    }
  }

  const showImage = Boolean(preview || (existingImage && product && !draft.dropImage))
  return (
    <section className="hisp-product-form">
      <button type="button" className="back" onClick={leave}>← Volver a productos</button>
      <header className="page-head">
        <div>
          <p className="eyebrow">Catálogo maestro / Productos</p>
          <h2>{updating ? 'Editar producto' : 'Registrar producto'}</h2>
          <p>{updating ? 'Actualiza los atributos del producto. El código interno no se modifica desde aquí.' : 'Incorpora un equipo, material o suministro al catálogo de la empresa.'}</p>
        </div>
        <button type="button" className="btn" onClick={clearForm}><ResetIcon /> Limpiar formulario</button>
      </header>
      <div className="progress" aria-live="polite">
        <div>
          <div className="progress-label">Registro de producto</div>
          <div className="progress-sub">Completa los datos principales y las especificaciones del artículo.</div>
        </div>
        <div className="progress-middle">
          <div className="progress-track"><div className="progress-fill" style={{ width: `${percent}%` }} /></div>
          <div className="progress-meta"><span>Campos obligatorios completados</span><span>{completed} de 3</span></div>
        </div>
        <div className="progress-pct">{percent}%</div>
      </div>
      <form className="form-card" onSubmit={(event) => void submit(event)}>
        {formError ? <p role="alert" className="error">{formError}</p> : null}
        {notice ? <p role="status" className="hint">{notice}</p> : null}
        <section className="block">
          <div className="section-head"><span className="section-number">01</span><div><h3>Identificación del producto</h3><p>Registra la identidad principal y una imagen que facilite su reconocimiento en el catálogo.</p></div></div>
          <div className="identity-grid">
            <div className="photo-box">
              <div className="photo-preview">
                {preview ? <img src={preview} alt="Vista previa de la imagen seleccionada" /> : existingImage && product && !draft.dropImage ? <ProductPhoto id={product.id} hasImage alt={product.name} /> : <ImageIcon />}
              </div>
              <div className="photo-title">Imagen del producto</div>
              <p className="photo-hint">JPG, PNG o WEBP · Recomendado 1:1<br />La fotografía aparecerá en las tarjetas del catálogo.</p>
              <div className="photo-actions">
                <button type="button" onClick={() => fileRef.current?.click()}>＋ Subir imagen</button>
                {showImage ? <button type="button" onClick={removeImage}>Quitar</button> : null}
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => chooseFile(event.target.files?.[0])} />
              {errors.file ? <p className="error">{errors.file}</p> : null}
            </div>
            <div className="fields">
              <label className="field full" htmlFor="product-name">Nombre del producto <span className="required">*</span>
                <input id="product-name" required maxLength={200} placeholder="Ej. Router Wi-Fi doble banda" aria-invalid={Boolean(errors.name)} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
                {errors.name ? <p className="error">{errors.name}</p> : null}
              </label>
              <label className="field full" htmlFor="product-description">Descripción
                <textarea id="product-description" maxLength={1000} placeholder="Describe características, uso o especificaciones relevantes..." value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
                <span className="hint">{draft.description.length} / 1000 caracteres</span>
                {errors.description ? <p className="error">{errors.description}</p> : null}
              </label>
            </div>
          </div>
        </section>
        <section className="block">
          <div className="section-head"><span className="section-number">02</span><div><h3>Clasificación y especificaciones</h3><p>Organiza el producto dentro de la estructura de categorías y define sus referencias comerciales.</p></div></div>
          <div className="fields">
            <label className="field" htmlFor="product-category">Categoría <span className="required">*</span>
              <select id="product-category" required aria-invalid={Boolean(errors.categoryId)} value={draft.categoryId} onChange={(event) => setDraft({ ...draft, categoryId: event.target.value, subcategoryId: '' })}>
                <option value="">Seleccionar categoría</option>
                {roots.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              {errors.categoryId ? <p className="error">{errors.categoryId}</p> : null}
            </label>
            <label className="field" htmlFor="product-subcategory">Subcategoría
              <select id="product-subcategory" value={draft.subcategoryId} onChange={(event) => setDraft({ ...draft, subcategoryId: event.target.value })} disabled={!draft.categoryId}>
                <option value="">Seleccionar subcategoría</option>
                {children.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              <span className="hint">La subcategoría debe corresponder a la categoría seleccionada.</span>
              {errors.subcategoryId ? <p className="error">{errors.subcategoryId}</p> : null}
            </label>
            <label className="field" htmlFor="product-brand">Marca
              <select id="product-brand" value={draft.brandId} onChange={(event) => setDraft({ ...draft, brandId: event.target.value })}>
                <option value="">Sin marca / Genérico</option>
                {brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="field" htmlFor="product-model">Modelo
              <input id="product-model" maxLength={120} placeholder="Modelo o referencia del fabricante" value={draft.model} onChange={(event) => setDraft({ ...draft, model: event.target.value })} />
              {errors.model ? <p className="error">{errors.model}</p> : null}
            </label>
            <label className="field" htmlFor="product-unit">Unidad de medida <span className="required">*</span>
              <select id="product-unit" required aria-invalid={Boolean(errors.unitId)} value={draft.unitId} onChange={(event) => setDraft({ ...draft, unitId: event.target.value })}>
                <option value="">Seleccionar unidad</option>
                {units.map((item) => <option key={item.id} value={item.id}>{item.symbol} - {item.name}</option>)}
              </select>
              {errors.unitId ? <p className="error">{errors.unitId}</p> : null}
            </label>
            <label className="field" htmlFor="product-barcode">Código de barras
              <span className="barcode-row">
                <input id="product-barcode" maxLength={100} placeholder="Escanear o escribir código" value={draft.barcode} onChange={(event) => setDraft({ ...draft, barcode: event.target.value })} />
                <button type="button" className="scan" title="Escanear código" aria-label="Escanear código" onClick={() => setNotice('La lectura por cámara no está disponible. Escriba el código de barras del tipo de producto.')}>▦</button>
              </span>
              <span className="hint">Código asociado al tipo de producto, no a cada unidad física.</span>
              {errors.barcode ? <p className="error">{errors.barcode}</p> : null}
            </label>
          </div>
        </section>
        <section className="block last">
          <div className="section-head"><span className="section-number">03</span><div><h3>Control de inventario</h3><p>Configura los parámetros que utilizará el sistema para controlar las existencias.</p></div></div>
          <div className="fields">
            <label className="field" htmlFor="product-minimum">Stock mínimo
              <span className="input-with-prefix"><span aria-hidden="true">≧</span><input id="product-minimum" type="number" min="0" step="0.01" value={draft.minimumStock} onChange={(event) => setDraft({ ...draft, minimumStock: event.target.value })} /></span>
              <span className="hint">Umbral de alerta para identificar productos con stock bajo. No registra existencias.</span>
              {errors.minimumStock ? <p className="error">{errors.minimumStock}</p> : null}
            </label>
            <div className="field">
              <span id="serial-label">Seguimiento individual</span>
              <div className="check-row">
                <label className="switch"><input type="checkbox" aria-labelledby="serial-label" checked={draft.requiresSerial} onChange={(event) => setDraft({ ...draft, requiresSerial: event.target.checked })} /><span className="slider" /></label>
                <div className="check-copy"><b>Requiere número de serie</b><span>Activa si el equipo necesita identificación individual. Este indicador no registra cada serie.</span></div>
              </div>
            </div>
            <label className="field full" htmlFor="product-notes">Observaciones internas
              <textarea id="product-notes" maxLength={1500} placeholder="Notas adicionales para el personal de almacén..." value={draft.observations} onChange={(event) => setDraft({ ...draft, observations: event.target.value })} />
              {errors.observations ? <p className="error">{errors.observations}</p> : null}
            </label>
          </div>
        </section>
        <div className="form-footer">
          <p className="footer-note"><span className="required">*</span> Campos obligatorios. El stock se registra mediante movimientos de inventario.</p>
          <div className="footer-actions">
            <button type="button" className="btn" onClick={leave}>Cancelar</button>
            <button type="submit" className="btn primary" disabled={busy || !companyId}>{busy ? 'Guardando…' : 'Guardar producto'}</button>
          </div>
        </div>
      </form>
    </section>
  )
}

function ProductPhoto({ id, hasImage, alt, compact }: { id: string; hasImage: boolean; alt: string; compact?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!hasImage) return
    let active = true
    let objectUrl = ''
    void apiClient.getBlob(`/api/v1/warehouse/products/${id}/image`).then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      if (active) setUrl(objectUrl)
    }).catch(() => { if (active) setUrl(null) })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [hasImage, id])
  if (compact) return url ? <img className="thumb" src={url} alt={alt} /> : <span className="thumb" aria-hidden="true"><BoxIcon /></span>
  if (!hasImage || !url) return null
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
  return <div className={wide ? 'detail-item full' : 'detail-item'}><div className="detail-label">{label}</div><div className="detail-value">{value?.trim() ? value : 'No registrado'}</div></div>
}
function share(value: number, total: number) { return total > 0 ? Math.max(4, Math.round((value / total) * 100)) : 0 }
function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'No registrado' : new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
function defaultColumns(): Record<ColumnKey, boolean> {
  return Object.fromEntries(OPTIONAL_COLUMNS.map(([key]) => [key, true])) as Record<ColumnKey, boolean>
}
function readColumns(): Record<ColumnKey, boolean> {
  const fallback = defaultColumns()
  try {
    const stored = JSON.parse(window.localStorage.getItem(COLUMN_KEY) ?? '{}') as Record<string, unknown>
    for (const [key] of OPTIONAL_COLUMNS) if (typeof stored[key] === 'boolean') fallback[key] = stored[key]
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
    brandId: product.brandId ?? '',
    model: product.model ?? '',
    unitId: product.unitId,
    barcode: product.barcode ?? '',
    minimumStock: product.minimumStock,
    requiresSerial: product.requiresSerial,
    observations: product.observations ?? '',
    file: null,
    dropImage: false,
  }
}
function validate(draft: Draft, companyId: string, children: Option[]) {
  const errors: Record<string, string> = {}
  if (!companyId) errors.companyId = 'No hay una empresa autorizada para registrar el producto.'
  if (!draft.name.trim()) errors.name = 'El nombre es obligatorio.'
  else if (draft.name.trim().length > 200) errors.name = 'El nombre admite hasta 200 caracteres.'
  if (draft.description.length > 1000) errors.description = 'La descripción admite hasta 1000 caracteres.'
  if (!draft.categoryId) errors.categoryId = 'Selecciona una categoría activa.'
  if (draft.subcategoryId && !children.some((item) => item.id === draft.subcategoryId)) errors.subcategoryId = 'La subcategoría debe corresponder a la categoría seleccionada.'
  if (draft.model.length > 120) errors.model = 'El modelo admite hasta 120 caracteres.'
  if (!draft.unitId) errors.unitId = 'Selecciona una unidad de medida activa.'
  if (draft.barcode.length > 100) errors.barcode = 'El código de barras admite hasta 100 caracteres.'
  if (draft.minimumStock.trim() && !/^\d+(\.\d{1,2})?$/.test(draft.minimumStock.trim())) errors.minimumStock = 'El stock mínimo debe ser un número mayor o igual a 0.'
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
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.code !== 'string' || typeof value.name !== 'string') return null
  return {
    id: value.id, code: value.code, name: value.name, description: text(value.description),
    categoryId: typeof value.categoryId === 'string' ? value.categoryId : '',
    parentCategoryId: typeof value.parentCategoryId === 'string' ? value.parentCategoryId : null,
    categoryName: typeof value.categoryName === 'string' ? value.categoryName : 'Sin categoría',
    subcategoryName: text(value.subcategoryName), brandId: text(value.brandId), brandName: text(value.brandName), model: text(value.model),
    unitId: typeof value.unitId === 'string' ? value.unitId : '', unitSymbol: typeof value.unitSymbol === 'string' ? value.unitSymbol : '',
    unitName: typeof value.unitName === 'string' ? value.unitName : '', barcode: text(value.barcode),
    minimumStock: typeof value.minimumStock === 'string' ? value.minimumStock : '0.00', requiresSerial: value.requiresSerial === true,
    observations: text(value.observations), hasImage: value.hasImage === true,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : '', updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : '',
  }
}
function readOption(value: unknown): Option[] {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string' || value.isActive === false || value.deletedAt) return []
  return [{ id: value.id, name: value.name, parentId: typeof value.parentId === 'string' ? value.parentId : null }]
}
function readUnit(value: unknown): UnitOption[] {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string' || typeof value.symbol !== 'string' || value.isActive === false) return []
  return [{ id: value.id, name: value.name, symbol: value.symbol }]
}
function text(value: unknown) { return typeof value === 'string' && value.trim() ? value : null }
function numberOf(value: unknown) { return typeof value === 'number' && Number.isFinite(value) ? value : 0 }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }

function UploadIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 16V5M8 8l4-4 4 4" /><path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" /></svg> }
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
