import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './executive-dashboard.css'

interface CountBlock { status: string; value?: number }
interface CustomerBlock { status: string; total?: number; domestic?: number; corporate?: number }
interface Row { label: string; count: number; extra?: string }
interface Point { latitude: number; longitude: number }
interface GrowthPoint { day: string; signups: number }
interface LowRow { code: string; name: string; warehouse: string; stock: string; minimum: string }
interface Payload {
  generatedAt: string
  timezone: string
  environment: string
  period: { label: string; from: string; to: string }
  filters: { companyId: string | null; customerType: string | null; district: string | null; serviceType: string | null }
  companies: { id: string; legalName: string }[]
  options: { districts: string[]; serviceTypes: string[] }
  indicators: {
    customers: CustomerBlock
    domestic: CountBlock
    corporate: CountBlock
    activeCustomers: CountBlock
    suspendedCustomers: CountBlock
    pendingInstallation: CountBlock
    suppliers: CountBlock
    activeServices: CountBlock
    billing: CountBlock
    collections: CountBlock
    receivable: CountBlock
  }
  growth: { status: string; points?: GrowthPoint[] }
  portfolio: { status: string; active?: number; inactive?: number }
  plans: { status: string; rows?: { plan: string; currency: string; count: number; amount: string | null }[] }
  composition: { status: string; domestic?: number; corporate?: number; total?: number }
  geo: { status: string; located?: number; missing?: number; points?: Point[] }
  districts: { status: string; rows?: { district: string; count: number }[] }
  serviceTypes: { status: string; rows?: { type: string; count: number }[] }
  churn: { status: string; signups?: number; cancellations?: number | null }
  inventory: { status: string; products?: number; low?: LowRow[]; outOfStock?: number; entries?: number; exits?: number }
}

interface Filters {
  period: string
  from: string
  to: string
  companyId: string
  customerType: string
  district: string
  serviceType: string
}

const EMPTY_FILTERS: Filters = { period: '30d', from: '', to: '', companyId: '', customerType: '', district: '', serviceType: '' }

function readFilters(): Filters {
  try {
    const saved = sessionStorage.getItem('hisp-exec-filters')
    if (!saved) return EMPTY_FILTERS
    return { ...EMPTY_FILTERS, ...JSON.parse(saved) as Partial<Filters> }
  } catch {
    return EMPTY_FILTERS
  }
}
const PERIODS = [
  ['today', 'Hoy'],
  ['7d', 'Últimos 7 días'],
  ['30d', 'Últimos 30 días'],
  ['month', 'Este mes'],
  ['previous', 'Mes anterior'],
  ['quarter', 'Trimestre actual'],
  ['year', 'Año actual'],
  ['custom', 'Personalizado'],
] as const

export function DashboardPage() {
  const { load } = useSession()
  const permissions = load.phase === 'ready' ? load.session.permissions : []
  const [draft, setDraft] = useState<Filters>(readFilters)
  const [applied, setApplied] = useState<Filters>(readFilters)
  const [data, setData] = useState<Payload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [rangeError, setRangeError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    const params = new URLSearchParams()
    params.set('period', applied.period)
    if (applied.period === 'custom') {
      if (applied.from) params.set('from', applied.from)
      if (applied.to) params.set('to', applied.to)
    }
    if (applied.companyId) params.set('companyId', applied.companyId)
    if (applied.customerType) params.set('customerType', applied.customerType)
    if (applied.district) params.set('district', applied.district)
    if (applied.serviceType) params.set('serviceType', applied.serviceType)
    void apiClient.getJson(`/api/v1/dashboard/executive?${params.toString()}`).then((body) => {
      if (!active) return
      if (!isPayload(body)) {
        setError('No se pudo cargar esta información')
        return
      }
      setData(body)
      setError(null)
    }).catch(() => {
      if (active) setError('No se pudo cargar esta información')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [applied])

  function apply(event: FormEvent) {
    event.preventDefault()
    if (draft.period === 'custom' && draft.from && draft.to && draft.from > draft.to) {
      setRangeError('La fecha inicial no puede ser posterior a la final.')
      return
    }
    setRangeError(null)
    sessionStorage.setItem('hisp-exec-filters', JSON.stringify(draft))
    setApplied(draft)
  }

  function reset() {
    sessionStorage.removeItem('hisp-exec-filters')
    setDraft(EMPTY_FILTERS)
    setApplied(EMPTY_FILTERS)
    setRangeError(null)
  }

  return (
    <Workspace title="Dashboard">
      <div className="hisp-exec">
        <header className="heading">
          <p className="eyebrow">Centro de inteligencia · Corporación ISONET</p>
          <h2>Dashboard ejecutivo</h2>
          <p>Visión consolidada del rendimiento comercial, operativo, financiero y administrativo.</p>
        </header>
        <form className="filters" onSubmit={apply}>
          <label>Periodo
            <select value={draft.period} onChange={(event) => setDraft({ ...draft, period: event.target.value })}>
              {PERIODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Desde
            <input type="date" value={draft.from} disabled={draft.period !== 'custom'} onChange={(event) => setDraft({ ...draft, from: event.target.value })} />
          </label>
          <label>Hasta
            <input type="date" value={draft.to} disabled={draft.period !== 'custom'} onChange={(event) => setDraft({ ...draft, to: event.target.value })} />
          </label>
          {(data?.companies.length ?? 0) > 1 ? (
            <label>Empresa
              <select value={draft.companyId} onChange={(event) => setDraft({ ...draft, companyId: event.target.value })}>
                <option value="">Todas las empresas</option>
                {data?.companies.map((company) => <option key={company.id} value={company.id}>{company.legalName}</option>)}
              </select>
            </label>
          ) : null}
          <label>Tipo de cliente
            <select value={draft.customerType} onChange={(event) => setDraft({ ...draft, customerType: event.target.value })}>
              <option value="">Todos</option>
              <option value="DOMESTIC">Doméstico</option>
              <option value="CORPORATE">Corporativo</option>
            </select>
          </label>
          <label>Distrito / zona
            <select value={draft.district} onChange={(event) => setDraft({ ...draft, district: event.target.value })}>
              <option value="">Todos</option>
              {(data?.options.districts ?? []).map((district) => <option key={district} value={district}>{district}</option>)}
            </select>
          </label>
          <label>Tipo de servicio
            <select value={draft.serviceType} onChange={(event) => setDraft({ ...draft, serviceType: event.target.value })}>
              <option value="">Todos</option>
              {(data?.options.serviceTypes ?? []).map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </label>
          <div className="actions">
            <button type="submit">Aplicar filtros</button>
            <button type="button" className="ghost" onClick={reset}>Restablecer</button>
          </div>
        </form>
        {rangeError ? <p className="error" role="alert">{rangeError}</p> : null}
        <div className="chips">
          <span className="chip">{data?.period.label ?? 'Últimos 30 días'}</span>
          {data ? <span className="chip">{formatDay(data.period.from)} — {formatDay(data.period.to)}</span> : null}
          {applied.customerType ? <span className="chip">{applied.customerType === 'DOMESTIC' ? 'Doméstico' : 'Corporativo'}</span> : null}
          {applied.district ? <span className="chip">{applied.district}</span> : null}
          {applied.serviceType ? <span className="chip">{applied.serviceType}</span> : null}
        </div>
        {error ? (
          <p className="error" role="alert">
            {data ? 'No se pudo actualizar. Se conserva la última respuesta válida. ' : 'No se pudo cargar esta información. '}
            <button type="button" onClick={() => setApplied({ ...applied })}>Reintentar</button>
          </p>
        ) : null}
        {loading && !data ? <Skeleton /> : data ? <DashboardBody data={data} permissions={permissions} /> : <FailedShell />}
      </div>
    </Workspace>
  )
}

function DashboardBody({ data, permissions }: { data: Payload; permissions: string[] }) {
  const customers = data.indicators.customers
  const total = customers.status === 'ok' ? customers.total ?? 0 : null
  return (
    <>
      <section className="kpis rise" aria-label="Indicadores principales">
        <article className="card kpi-main">
          <div>
            <div className="k">Clientes registrados <i>◎</i></div>
            <div className="v">{total === null ? '—' : formatCount(total)}</div>
            <p className="sub">Cartera total de clientes</p>
          </div>
          <div className="split">
            <Share label="Domésticos" value={customers.domestic} total={total} color="#17658e" />
            <Share label="Corporativos" value={customers.corporate} total={total} color="#24978d" />
          </div>
        </article>
        <Kpi title="Clientes domésticos" icon="⌂" block={data.indicators.domestic} note="Residenciales" />
        <Kpi title="Clientes corporativos" icon="▥" block={data.indicators.corporate} note="Empresas y organizaciones" />
        <Kpi title="Clientes activos" icon="✓" block={data.indicators.activeCustomers} note="Servicio vigente" />
        <Kpi title="Clientes suspendidos" icon="Ⅱ" block={data.indicators.suspendedCustomers} note="Servicio suspendido" />
        <Kpi title="Pendientes de instalación" icon="◷" block={data.indicators.pendingInstallation} note="Por activar" />
        <Kpi title="Proveedores registrados" icon="▣" block={data.indicators.suppliers} note="Directorio de proveedores" />
        <Kpi title="Servicios activos" icon="⌁" block={data.indicators.activeServices} note="Servicios contratados" />
        <Kpi title="Facturación del mes" icon="S/" block={data.indicators.billing} note="Comprobantes emitidos" money />
        <Kpi title="Cobranza del mes" icon="↗" block={data.indicators.collections} note="Pagos aplicados" money />
        <Kpi title="Saldo por cobrar" icon="◷" block={data.indicators.receivable} note="Deuda pendiente" money />
      </section>

      <div className="grid g2">
        <Panel title="Crecimiento de clientes y servicios" note="Altas del periodo. No hay serie diaria de acumulado ni de servicios activos.">
          <Growth points={data.growth.status === 'ok' ? data.growth.points ?? [] : []} unavailable={data.growth.status !== 'ok'} />
        </Panel>
        <Panel title="Estado de la cartera de clientes" note="Activos e inactivos según la ficha. Suspensión e instalación no están modeladas.">
          <Portfolio active={data.portfolio.active} inactive={data.portfolio.inactive} ready={data.portfolio.status === 'ok'} />
        </Panel>
      </div>

      <div className="grid g2">
        <Panel title="Ingresos recurrentes por plan" note="Suma del precio vigente contratado, separada por moneda. No es facturación emitida.">
          <Plans rows={data.plans.status === 'ok' ? data.plans.rows ?? [] : []} unavailable={data.plans.status !== 'ok'} />
        </Panel>
        <Panel title="Composición de clientes" note="Participación doméstica y corporativa.">
          <Composition domestic={data.composition.domestic} corporate={data.composition.corporate} total={data.composition.total} ready={data.composition.status === 'ok'} />
        </Panel>
      </div>

      <div className="grid g3">
        <Pending title="Ritmo de actividad operativa" note="Tareas y órdenes de trabajo." />
        <Pending title="Mapa de intensidad operativa" note="Franjas horarias de actividad de campo." heat />
        <Pending title="Calidad y continuidad del servicio" note="Incidencias y SLA." />
      </div>

      <div className="grid g2">
        <Pending title="Facturación y cobranza" note={`Periodo ${data.period.label}. Emisión y cobranza aún no tienen comprobantes en el sistema.`} finance />
        <Pending title="Antigüedad de deuda" note={`Fecha de corte ${formatStamp(data.generatedAt)}.`} aging />
      </div>

      <div className="grid g2">
        <Panel title="Concentración geográfica de clientes · Huancayo" note="Solo coordenadas guardadas en la dirección de instalación.">
          <Geo geo={data.geo} />
          {permissions.includes('customers.view') ? <p className="sub"><Link to="/clientes">Consultar cartera</Link></p> : null}
        </Panel>
        <Panel title="Clientes por distrito" note="Distritos normalizados. Sin distrito no se asigna a otro.">
          <Rank rows={(data.districts.rows ?? []).map((row) => ({ label: row.district, count: row.count }))} ready={data.districts.status === 'ok'} empty="Aún no hay datos para el periodo seleccionado" />
        </Panel>
      </div>

      <div className="grid g2">
        <Panel title="Clientes por tipo de servicio" note="Cada barra cuenta servicios contratados, no clientes únicos.">
          <Rank rows={(data.serviceTypes.rows ?? []).map((row) => ({ label: row.type, count: row.count }))} ready={data.serviceTypes.status === 'ok'} empty="Aún no hay datos para el periodo seleccionado" />
        </Panel>
        <Panel title="Altas y bajas de clientes" note="El alta usa la fecha de registro. No existe fecha de baja definitiva.">
          <p className="sub">Altas del periodo: {data.churn.status === 'ok' ? formatCount(data.churn.signups ?? 0) : '—'}</p>
          <p className="sub">Bajas del periodo: —</p>
          {(data.churn.status !== 'ok' || !(data.churn.signups ?? 0)) ? (
            <EmptyPlot message="Aún no hay datos para el periodo seleccionado" />
          ) : (
            <div className="legend"><span><i style={{ background: '#23836b' }} />Altas</span><span><i style={{ background: '#b95e68' }} />Bajas</span></div>
          )}
        </Panel>
      </div>

      <div className="grid g2">
        <Pending title="Instalaciones y órdenes de trabajo" note="Órdenes de trabajo." orders />
        <Panel title="Inventario y abastecimiento" note="Existencias desde movimientos confirmados. El inventario no usa el tipo de cliente.">
          <Inventory inventory={data.inventory} canOpen={permissions.includes('warehouse.view')} />
        </Panel>
      </div>
    </>
  )
}

function Kpi({ title, icon, block, note, money }: { title: string; icon: string; block: CountBlock; note: string; money?: boolean }) {
  const value = block.status !== 'ok' ? '—' : money ? '—' : formatCount(block.value ?? 0)
  return <article className="card"><div className="k">{title} <i>{icon}</i></div><div className="v">{value}</div><p className="sub">{note}</p></article>
}

function Share({ label, value, total, color }: { label: string; value?: number; total: number | null; color: string }) {
  const amount = total === null ? null : value ?? 0
  const width = total && amount !== null ? `${Math.round((amount / total) * 100)}%` : '0%'
  return (
    <div>
      <span className="sub">{label}: {amount === null ? '—' : formatCount(amount)} · {total && amount !== null ? `${Math.round((amount / total) * 100)}%` : '—'}</span>
      <b><i style={{ width, background: color }} /></b>
    </div>
  )
}

function Panel({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return <section className="panel rise"><h3>{title}</h3><p className="sub">{note}</p>{children}</section>
}

function EmptyPlot({ message, detail }: { message: string; detail?: string }) {
  return (
    <div className="plot plot-empty" role="status">
      <p className="empty-title">{message}</p>
      <p className="empty-detail">{detail ?? 'El gráfico se mostrará cuando existan registros disponibles.'}</p>
    </div>
  )
}

function Growth({ points, unavailable }: { points: GrowthPoint[]; unavailable: boolean }) {
  const [grain, setGrain] = useState<'day' | 'week' | 'month'>('day')
  const grouped = groupGrowth(points, grain)
  if (unavailable) return <EmptyPlot message="Fuente de datos pendiente de integración" detail="Este panel se completará cuando la fuente esté disponible." />
  return (
    <>
      <label className="grain-control">Granularidad
        <select value={grain} onChange={(event) => setGrain(event.target.value as 'day' | 'week' | 'month')}>
          <option value="day">Diario</option>
          <option value="week">Semanal</option>
          <option value="month">Mensual</option>
        </select>
      </label>
      {grouped.length === 0 ? (
        <EmptyPlot message="Aún no hay datos para el periodo seleccionado" />
      ) : <GrowthLine points={grouped} />}
    </>
  )
}

function GrowthLine({ points }: { points: GrowthPoint[] }) {
  const max = Math.max(1, ...points.map((point) => point.signups))
  const width = 640
  const height = 200
  const left = 36
  const right = 16
  const top = 16
  const bottom = 28
  const plotW = width - left - right
  const plotH = height - top - bottom
  const path = points.map((point, index) => {
    const x = left + (points.length === 1 ? plotW / 2 : (index / (points.length - 1)) * plotW)
    const y = top + plotH - (point.signups / max) * plotH
    return `${index === 0 ? 'M' : 'L'}${x},${y}`
  }).join(' ')
  return (
    <>
      <div className="plot">
        <svg className="axes" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Altas de clientes">
          <line x1={left} y1={top} x2={left} y2={top + plotH} stroke="#d5dee6" />
          <line x1={left} y1={top + plotH} x2={left + plotW} y2={top + plotH} stroke="#d5dee6" />
          <path d={path} fill="none" stroke="#17658e" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      </div>
      <div className="legend"><span><i style={{ background: '#17658e' }} />Altas</span><span>Servicios activos: sin serie diaria</span></div>
    </>
  )
}

function groupGrowth(points: GrowthPoint[], grain: 'day' | 'week' | 'month'): GrowthPoint[] {
  const buckets = new Map<string, number>()
  for (const point of points) {
    const key = grain === 'month' ? point.day.slice(0, 7) : grain === 'week' ? weekKey(point.day) : point.day
    buckets.set(key, (buckets.get(key) ?? 0) + point.signups)
  }
  return [...buckets.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([day, signups]) => ({ day, signups }))
}

function weekKey(day: string): string {
  const date = new Date(`${day}T12:00:00-05:00`)
  const start = new Date(date)
  start.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7))
  return start.toISOString().slice(0, 10)
}

function Portfolio({ active, inactive, ready }: { active?: number; inactive?: number; ready: boolean }) {
  if (!ready) return <EmptyPlot message="Fuente de datos pendiente de integración" detail="Este panel se completará cuando la fuente esté disponible." />
  const total = (active ?? 0) + (inactive ?? 0)
  if (total === 0) return <EmptyPlot message="Aún no hay datos para el periodo seleccionado" />
  return <Donut parts={[{ label: 'Activos', value: active ?? 0, color: '#23836b' }, { label: 'Inactivos', value: inactive ?? 0, color: '#738493' }]} total={total} />
}

function Composition({ domestic, corporate, total, ready }: { domestic?: number; corporate?: number; total?: number; ready: boolean }) {
  if (!ready) return <EmptyPlot message="Fuente de datos pendiente de integración" detail="Este panel se completará cuando la fuente esté disponible." />
  if (!total) return <EmptyPlot message="Aún no hay datos para el periodo seleccionado" />
  return <Donut parts={[{ label: 'Domésticos', value: domestic ?? 0, color: '#17658e' }, { label: 'Corporativos', value: corporate ?? 0, color: '#24978d' }]} total={total} />
}

function Donut({ parts, total }: { parts: { label: string; value: number; color: string }[]; total: number }) {
  const radius = 52
  const length = 2 * Math.PI * radius
  let offset = 0
  return (
    <div className="donut">
      <svg viewBox="0 0 140 140" role="img" aria-label="Distribución">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="#edf2f5" strokeWidth="14" />
        {parts.map((part) => {
          const dash = total > 0 ? (part.value / total) * length : 0
          const circle = <circle key={part.label} cx="70" cy="70" r={radius} fill="none" stroke={part.color} strokeWidth="14" strokeDasharray={`${dash} ${length - dash}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)" />
          offset += dash
          return circle
        })}
        <text x="70" y="74" textAnchor="middle" fill="#102b43" fontSize="18" fontWeight="700">{formatCount(total)}</text>
      </svg>
      <div className="legend">
        {parts.map((part) => <span key={part.label}><i style={{ background: part.color }} />{part.label}: {formatCount(part.value)} · {total > 0 ? `${Math.round((part.value / total) * 100)}%` : '—'}</span>)}
      </div>
    </div>
  )
}

function Plans({ rows, unavailable }: { rows: { plan: string; currency: string; count: number; amount: string | null }[]; unavailable: boolean }) {
  if (unavailable) return <EmptyPlot message="Fuente de datos pendiente de integración" detail="Este panel se completará cuando la fuente esté disponible." />
  if (rows.length === 0) return <EmptyPlot message="Aún no hay datos para el periodo seleccionado" />
  const currencies = [...new Set(rows.map((row) => row.currency))]
  return (
    <div className="bars">
      {currencies.map((currency) => {
        const group = rows.filter((row) => row.currency === currency)
        const max = Math.max(1, ...group.map((row) => Number(row.amount ?? 0)))
        return group.map((row) => (
          <div className="bar-row" key={`${row.plan}-${row.currency}`}>
            <span>{row.plan}</span>
            <div className="track"><span style={{ width: `${Math.round((Number(row.amount ?? 0) / max) * 100)}%` }} /></div>
            <strong>{row.amount === null ? '—' : money(row.amount, row.currency)} · {formatCount(row.count)}</strong>
          </div>
        ))
      })}
    </div>
  )
}

function Rank({ rows, ready, empty }: { rows: Row[]; ready: boolean; empty: string }) {
  if (!ready) return <EmptyPlot message="Fuente de datos pendiente de integración" detail="Este panel se completará cuando la fuente esté disponible." />
  if (rows.length === 0) return <EmptyPlot message={empty} />
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  const max = Math.max(1, ...rows.map((row) => row.count))
  const visible = rows.slice(0, 8)
  return (
    <div className="bars">
      {visible.map((row) => (
        <div className="bar-row" key={row.label}>
          <span>{row.label}</span>
          <div className="track"><span style={{ width: `${Math.round((row.count / max) * 100)}%` }} /></div>
          <strong>{formatCount(row.count)} · {total > 0 ? `${Math.round((row.count / total) * 100)}%` : '—'}</strong>
        </div>
      ))}
      {rows.length > visible.length ? <p className="sub">{formatCount(rows.length - visible.length)} distritos más forman parte del total.</p> : null}
    </div>
  )
}

function Geo({ geo }: { geo: Payload['geo'] }) {
  if (geo.status !== 'ok') return <EmptyPlot message="Fuente de datos pendiente de integración" />
  const points = geo.points ?? []
  return (
    <>
      <p className="sub">Clientes sin ubicación geográfica: {formatCount(geo.missing ?? 0)}</p>
      <div className="map" aria-label="Mapa de clientes">
        {points.map((point, index) => <span key={`${point.latitude}-${point.longitude}-${index}`} className="pin" style={pinStyle(point)} title={`${point.latitude}, ${point.longitude}`} />)}
        {points.length === 0 ? <p className="empty">Aún no hay ubicaciones registradas</p> : null}
      </div>
    </>
  )
}

function Inventory({ inventory, canOpen }: { inventory: Payload['inventory']; canOpen: boolean }) {
  if (inventory.status !== 'ok') return <EmptyPlot message="Fuente de datos pendiente de integración" />
  const products = inventory.products ?? 0
  return (
    <>
      <div className="stats">
        <div className="stat"><span className="sub">Productos</span><strong>{formatCount(products)}</strong></div>
        <div className="stat"><span className="sub">Sin existencias</span><strong>{formatCount(inventory.outOfStock ?? 0)}</strong></div>
        <div className="stat"><span className="sub">Entradas / salidas</span><strong>{formatCount(inventory.entries ?? 0)} / {formatCount(inventory.exits ?? 0)}</strong></div>
      </div>
      {products === 0 ? <p className="sub">Aún no hay productos registrados</p> : (inventory.entries ?? 0) + (inventory.exits ?? 0) === 0 ? <p className="sub">No existen movimientos confirmados en el periodo.</p> : null}
      {(inventory.low ?? []).length > 0 ? (
        <table>
          <thead><tr><th>Código</th><th>Producto</th><th>Almacén</th><th>Stock</th><th>Mínimo</th></tr></thead>
          <tbody>
            {(inventory.low ?? []).map((row) => (
              <tr key={`${row.code}-${row.warehouse}`}><td>{row.code}</td><td>{row.name}</td><td>{row.warehouse}</td><td>{row.stock}</td><td>{row.minimum}</td></tr>
            ))}
          </tbody>
        </table>
      ) : products > 0 ? <p className="sub">Ningún producto con stock mínimo configurado está por debajo de ese mínimo.</p> : null}
      {canOpen ? <p className="sub"><Link to="/almacen">Abrir almacén</Link></p> : null}
    </>
  )
}

function Pending({ title, note, heat, finance, aging, orders }: { title: string; note: string; heat?: boolean; finance?: boolean; aging?: boolean; orders?: boolean }) {
  return (
    <section className="panel rise">
      <h3>{title}</h3>
      <p className="sub">{note}</p>
      {finance ? <div className="stats"><div className="stat"><span className="sub">Facturado</span><strong>—</strong></div><div className="stat"><span className="sub">Cobrado</span><strong>—</strong></div><div className="stat"><span className="sub">Saldo</span><strong>—</strong></div></div> : null}
      {aging ? <div className="bars">{['Por vencer', '1–30 días', '31–60 días', '61–90 días', 'Más de 90 días'].map((label) => <div className="bar-row" key={label}><span>{label}</span><div className="track" /><strong>—</strong></div>)}</div> : null}
      {orders ? <div className="stats">{['Pendientes', 'Asignadas', 'En ejecución'].map((label) => <div className="stat" key={label}><span className="sub">{label}</span><strong>—</strong></div>)}</div> : null}
      {heat ? <div className="heat" aria-hidden="true">{Array.from({ length: 32 }, (_, index) => <span key={index} className={index % 8 === 0 ? 'sub' : 'cell'} />)}</div> : null}
      <p className="sub">Fuente de datos pendiente de integración</p>
    </section>
  )
}

function FailedShell() {
  const titles = ['Clientes registrados', 'Clientes domésticos', 'Clientes corporativos', 'Clientes activos', 'Clientes suspendidos', 'Pendientes de instalación', 'Proveedores registrados', 'Servicios activos', 'Facturación del mes', 'Cobranza del mes', 'Saldo por cobrar']
  return (
    <section className="kpis" aria-label="Indicadores principales">
      {titles.map((title, index) => (
        <article key={title} className={index === 0 ? 'card kpi-main' : 'card'}>
          <div className="k">{title}</div>
          <p className="error">No se pudo cargar esta información</p>
        </article>
      ))}
    </section>
  )
}

function Skeleton() {
  return <div className="kpis" aria-busy="true">{Array.from({ length: 11 }, (_, index) => <div key={index} className="skeleton" />)}</div>
}

function formatCount(value: number): string {
  return new Intl.NumberFormat('es-PE').format(value)
}

function money(amount: string, currency: string): string {
  const prefix = currency === 'USD' ? 'US$' : 'S/'
  return `${prefix} ${amount}`
}

function formatStamp(value: string): string {
  return new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
}

function formatDay(value: string): string {
  return new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value))
}

function pinStyle(point: Point): { left: string; top: string } {
  const left = ((point.longitude + 75.32) / 0.24) * 100
  const top = ((-11.95 - point.latitude) / 0.2) * 100
  return { left: `${Math.min(96, Math.max(2, left))}%`, top: `${Math.min(92, Math.max(4, top))}%` }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isPayload(value: unknown): value is Payload {
  return isRecord(value) && isRecord(value.indicators) && isRecord(value.period) && typeof value.generatedAt === 'string'
}
