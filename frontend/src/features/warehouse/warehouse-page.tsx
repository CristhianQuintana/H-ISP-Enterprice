import { useEffect, useState, type FormEvent } from 'react'
import { NavLink, useLocation } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { ProductCatalog } from './product-catalog.tsx'
import { WarehouseMovementsPage } from './warehouse-movements-page.tsx'
import { WarehouseSummary } from './warehouse-summary.tsx'
import { tx } from '../../shared/i18n/i18n.tsx'

type Section = 'resumen' | 'productos' | 'categorias' | 'marcas' | 'unidades' | 'almacenes' | 'movimientos' | 'existencias'

const SECTIONS: Array<{ id: Section; label: string }> = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'productos', label: 'Productos' },
  { id: 'categorias', label: 'Categorías' },
  { id: 'marcas', label: 'Marcas' },
  { id: 'unidades', label: 'Unidades' },
  { id: 'almacenes', label: 'Almacenes' },
  { id: 'movimientos', label: 'Movimientos' },
  { id: 'existencias', label: 'Existencias' },
]

export function WarehousePage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = Boolean(session && (session.permissions.includes('warehouse.products.manage') || session.permissions.includes('warehouse.movements.manage') || session.permissions.includes('warehouse.manage')))
  const companyId = session?.companies[0]?.companyId ?? ''
  const location = useLocation()
  const section = sectionFromPath(location.pathname)
  const [error, setError] = useState<string | null>(null)
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([])

  async function loadSection(next: Section) {
    setError(null)
    const company = companyId ? `?companyId=${companyId}` : ''
    const path = next === 'resumen' ? `/api/v1/warehouse/summary${company}`
      : next === 'categorias' ? `/api/v1/warehouse/categories${company}`
      : next === 'marcas' ? `/api/v1/warehouse/brands${company}`
      : next === 'unidades' ? '/api/v1/warehouse/units'
      : next === 'almacenes' ? `/api/v1/warehouse/sites${company}`
      : next === 'movimientos' ? `/api/v1/warehouse/movements${company}`
      : `/api/v1/warehouse/stock${company}`
    const body = await apiClient.getJson(path)
    setRows(rowsOf(body))
  }

  useEffect(() => {
    if (section === 'productos' || section === 'resumen') return
    void
  loadSection(section).catch((caught: unknown) => setError(messageOf(caught)))
  }, [section, companyId])

  if (section === 'resumen') {
    return (
      <Workspace title={tx('Almacén e inventario')}>
        <WarehouseSummary companyId={companyId} />
      </Workspace>
    )
  }

  if (section === 'productos') {
    return (
      <Workspace title={tx('Productos')}>
        <ProductCatalog companyId={companyId} canManage={canManage} />
      </Workspace>
    )
  }

  if (section === 'movimientos') {
    return (
      <Workspace title={tx('Movimientos de almacén')}>
        <WarehouseMovementsPage companyId={companyId} canManage={canManage} />
      </Workspace>
    )
  }

  return (
    <Workspace title={tx('Almacén e inventario')}>
      <div className="w-full">
        <h2 className="text-[24px] font-semibold text-navy">{tx('Almacén e inventario')}</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted">{tx('El stock se calcula con los movimientos confirmados. Los almacenes físicos se registran aquí; no se crearon sedes de ejemplo.')}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {SECTIONS.map((item) => (
            <NavLink key={item.id} to={item.id === 'resumen' ? '/almacen' : `/almacen/${item.id}`} className={`flex h-10 items-center rounded-full px-4 text-sm font-semibold ${section === item.id ? 'bg-navy text-white' : 'border border-[#D5DEE8] bg-white text-navy'}`}>{tx(item.label)}</NavLink>
          ))}
        </div>
        {error ? <p role="alert" className="mt-4 text-sm text-red-800">{error}</p> : null}
        <Rows rows={rows} section={section} canRemove={false} onRemove={() => undefined} />
        {canManage && session && section !== 'existencias' ? (
          <CatalogForm section={section} companyId={companyId} companies={session.companies} onSaved={() => void
  loadSection(section)} />
        ) : null}
      </div>
    </Workspace>
  )
}

function Rows({ rows, section, canRemove = false, onRemove }: { rows: Array<Record<string, unknown>>; section: Section; canRemove?: boolean; onRemove?: (id: string) => void }) {
  if (rows.length === 0)
  return <p className="mt-6 rounded-2xl border border-dashed border-[#D5DEE8] bg-white px-6 py-10 text-center text-sm text-muted">{tx('No hay registros en esta sección.')}</p>
  return (
    <div className="mt-6 overflow-x-auto rounded-2xl border border-[#E3EAF1] bg-white">
      <table className="w-full min-w-[720px] text-left text-sm">
        <tbody>
          {rows.map((row) => (
            <tr key={String(row.id ?? `${row.productId}-${row.warehouseId}-${row.operationalStatus}`)} className="border-t border-[#EEF2F6]">
              <td className="px-4 py-3 font-semibold text-navy">{String(row.name ?? row.productName ?? row.movementCode ?? row.nodeName ?? tx('Registro'))}</td>
              <td className="px-4 py-3 text-muted">{String(row.code ?? row.productCode ?? row.symbol ?? row.movementType ?? row.operationalStatus ?? '')}</td>
              <td className="px-4 py-3">{row.quantity != null ? String(row.quantity) : row.minimumStock != null ? tx('mín. {v0}', { v0: String(row.minimumStock) }) : ''}</td>
              {canRemove && onRemove && typeof row.id === 'string' ? <td className="px-4 py-3 text-right"><button type="button" className="font-semibold text-red-800" onClick={() => onRemove(row.id as string)}>{tx('Dar de baja')}</button></td> : null}
            </tr>
          ))}
        </tbody>
      </table>
      {section === 'existencias' ? null : null}
    </div>
  )
}

function CatalogForm({ section, companyId, companies, onSaved }: { section: Section; companyId: string; companies: Array<{ companyId: string; legalName: string }>; onSaved: () => void }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [symbol, setSymbol] = useState('')
  const [error, setError] = useState<string | null>(null)
  async function save(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      if (section === 'categorias')
  await apiClient.postJson('/api/v1/warehouse/categories', { companyId, code, name })
      else if (section === 'marcas')
  await apiClient.postJson('/api/v1/warehouse/brands', { companyId, name })
      else if (section === 'unidades')
  await apiClient.postJson('/api/v1/warehouse/units', { name, symbol })
      else if (section === 'almacenes')
  await apiClient.postJson('/api/v1/warehouse/sites', { companyId, code, name })
      else await apiClient.postJson('/api/v1/warehouse/products', { companyId, code, name, categoryId: code, unitId: symbol })
      setName(''); setCode(''); setSymbol('')
      onSaved()
    } catch (caught) {
      setError(messageOf(caught))
    }
  }
  return (
    <form className="mt-6 grid gap-3 rounded-2xl border border-[#E3EAF1] bg-white p-5 md:grid-cols-4" onSubmit={(event) => void
  save(event)}>
      {error ? <p className="md:col-span-4 text-sm text-red-800">{error}</p> : null}
      {section !== 'marcas' && section !== 'unidades' ? <input className="h-11 rounded-lg border px-3 text-sm" required placeholder={tx('Código')} value={code} onChange={(event) => setCode(event.target.value)} /> : null}
      <input className="h-11 rounded-lg border px-3 text-sm" required placeholder={tx('Nombre')} value={name} onChange={(event) => setName(event.target.value)} />
      {section === 'unidades' ? <input className="h-11 rounded-lg border px-3 text-sm" required placeholder={tx('Símbolo')} value={symbol} onChange={(event) => setSymbol(event.target.value)} /> : null}
      <button className="h-11 rounded-lg bg-tech text-sm font-semibold text-white" type="submit">{tx('Guardar')}</button>
      <p className="md:col-span-4 text-xs text-muted">{companies.find((company) => company.companyId === companyId)?.legalName ?? tx('Seleccione una empresa en la sesión.')}</p>
    </form>
  )
}

function sectionFromPath(pathname: string): Section {
  const segment = pathname.split('/').filter(Boolean)[1]
  return SECTIONS.some((item) => item.id === segment) ? (segment as Section) : 'resumen'
}

function messageOf(caught: unknown) { return caught instanceof ApiError ? caught.message : tx('No se pudo completar la operación.') }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }
function rowsOf(body: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(body))
  return body.filter(isRecord)
  if (isRecord(body) && Array.isArray(body.items))
  return body.items.filter(isRecord)
  return []
}