import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './executive-dashboard.css'
import { platformTimeZone } from '../../shared/platform-clock.ts'
import { getGoogleMapsApi, loadGoogleMapsApi } from '../../services/maps/google-maps-loader.ts'
import { tx } from '../../shared/i18n/i18n.tsx'

interface CountBlock { status: string; value?: number; amount?: string; currency?: string }
interface CustomerBlock { status: string; total?: number; domestic?: number; corporate?: number }
interface Row { label: string; count: number; extra?: string }
interface Point {
  id?: string
  code?: string
  name?: string
  latitude: number
  longitude: number
  customerType?: string
  district?: string | null
  status?: string
  address?: string | null
}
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
  portfolio: { status: string; active?: number; inactive?: number; suspended?: number; pending?: number }
  plans: { status: string; rows?: { plan: string; currency: string; count: number; amount: string | null }[] }
  composition: { status: string; domestic?: number; corporate?: number; total?: number }
  geo: { status: string; located?: number; missing?: number; points?: Point[] }
  districts: { status: string; rows?: { district: string; count: number }[] }
  serviceTypes: { status: string; rows?: { type: string; count: number }[] }
  churn: { status: string; signups?: number; cancellations?: number | null }
  inventory: { status: string; products?: number; low?: LowRow[]; outOfStock?: number; entries?: number; exits?: number }
  activity: { status: string; pending?: number; assigned?: number; running?: number }
  heatmap: { status: string; cells?: Array<{ weekday: number; band: number; count: number }> }
  quality: { status: string; incidents?: number; completed?: number; open?: number }
  finance: { status: string; billed?: string; collected?: string; balance?: string }
  aging: { status: string; rows?: Array<{ label: string; amount: string }> }
  workOrders: { status: string; pending?: number; assigned?: number; running?: number }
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
    if (!saved)
  return EMPTY_FILTERS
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
    void
  apiClient.getJson(`/api/v1/dashboard/executive?${params.toString()}`).then((body) => {
      if (!active) return
      if (!isPayload(body)) {
        setError(tx('No se pudo cargar esta información'))
        return
      }
      setData(body)
      setError(null)
    }).catch(() => {
      if (active) setError(tx('No se pudo cargar esta información'))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [applied])

  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') setApplied((current) => ({ ...current })) }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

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
    <Workspace title={tx('Dashboard')}>
      <div className="hisp-exec">
        <header className="heading">
          <p className="eyebrow">{tx('Centro de inteligencia · Corporación ISONET')}</p>
          <h2>{tx('Dashboard ejecutivo')}</h2>
          <p>{tx('Visión consolidada del rendimiento comercial, operativo, financiero y administrativo.')}</p>
        </header>
        <form className="filters" onSubmit={apply}>
          <label>{tx('Periodo')}
            <select value={draft.period} onChange={(event) => setDraft({ ...draft, period: event.target.value })}>
              {PERIODS.map(([value, label]) => <option key={value} value={value}>{tx(label)}</option>)}
            </select>
          </label>
          <label>{tx('Desde')}
            <input type="date" value={draft.from} disabled={draft.period !== 'custom'} onChange={(event) => setDraft({ ...draft, from: event.target.value })} />
          </label>
          <label>{tx('Hasta')}
            <input type="date" value={draft.to} disabled={draft.period !== 'custom'} onChange={(event) => setDraft({ ...draft, to: event.target.value })} />
          </label>
          {(data?.companies.length ?? 0) > 1 ? (
            <label>{tx('Empresa')}
              <select value={draft.companyId} onChange={(event) => setDraft({ ...draft, companyId: event.target.value })}>
                <option value="">{tx('Todas las empresas')}</option>
                {data?.companies.map((company) => <option key={company.id} value={company.id}>{company.legalName}</option>)}
              </select>
            </label>
          ) : null}
          <label>{tx('Tipo de cliente')}
            <select value={draft.customerType} onChange={(event) => setDraft({ ...draft, customerType: event.target.value })}>
              <option value="">{tx('Todos')}</option>
              <option value="DOMESTIC">{tx('Doméstico')}</option>
              <option value="CORPORATE">{tx('Corporativo')}</option>
            </select>
          </label>
          <label>{tx('Distrito / zona')}
            <select value={draft.district} onChange={(event) => setDraft({ ...draft, district: event.target.value })}>
              <option value="">{tx('Todos')}</option>
              {(data?.options.districts ?? []).map((district) => <option key={district} value={district}>{district}</option>)}
            </select>
          </label>
          <label>{tx('Tipo de servicio')}
            <select value={draft.serviceType} onChange={(event) => setDraft({ ...draft, serviceType: event.target.value })}>
              <option value="">{tx('Todos')}</option>
              {(data?.options.serviceTypes ?? []).map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </label>
          <div className="actions">
            <button type="submit">{tx('Aplicar filtros')}</button>
            <button type="button" className="ghost" onClick={reset}>{tx('Restablecer')}</button>
          </div>
        </form>
        {rangeError ? <p className="error" role="alert">{rangeError}</p> : null}
        <div className="chips">
          <span className="chip">{data?.period.label ?? tx('Últimos 30 días')}</span>
          {data ? <span className="chip">{formatDay(data.period.from)} — {formatDay(data.period.to)}</span> : null}
          {applied.customerType ? <span className="chip">{applied.customerType === 'DOMESTIC' ? tx('Doméstico') : tx('Corporativo')}</span> : null}
          {applied.district ? <span className="chip">{applied.district}</span> : null}
          {applied.serviceType ? <span className="chip">{applied.serviceType}</span> : null}
        </div>
        {error ? (
          <p className="error" role="alert">
            {data ? tx('No se pudo actualizar. Se conserva la última respuesta válida. ') : tx('No se pudo cargar esta información. ')}
            <button type="button" onClick={() => setApplied({ ...applied })}>{tx('Reintentar')}</button>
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
      <section className="kpis rise" aria-label={tx('Indicadores principales')}>
        <article className="card kpi-main">
          <div>
            <div className="k">{tx('Clientes registrados')} <i>◎</i></div>
            <div className="v">{total === null ? '—' : formatCount(total)}</div>
            <p className="sub">{tx('Cartera total de clientes')}</p>
          </div>
          <div className="split">
            <Share label={tx('Domésticos')} value={customers.domestic} total={total} color="#17658e" />
            <Share label={tx('Corporativos')} value={customers.corporate} total={total} color="#24978d" />
          </div>
        </article>
        <Kpi title={tx('Clientes domésticos')} icon="⌂" block={data.indicators.domestic} note="Residenciales" />
        <Kpi title={tx('Clientes corporativos')} icon="▥" block={data.indicators.corporate} note="Empresas y organizaciones" />
        <Kpi title={tx('Clientes activos')} icon="✓" block={data.indicators.activeCustomers} note="Servicio vigente" />
        <Kpi title={tx('Clientes suspendidos')} icon="Ⅱ" block={data.indicators.suspendedCustomers} note="Servicio suspendido" />
        <Kpi title={tx('Pendientes de instalación')} icon="◷" block={data.indicators.pendingInstallation} note="Por activar" />
        <Kpi title={tx('Proveedores registrados')} icon="▣" block={data.indicators.suppliers} note="Directorio de proveedores" />
        <Kpi title={tx('Servicios activos')} icon="⌁" block={data.indicators.activeServices} note="Servicios contratados" />
        <Kpi title={tx('Facturación del mes')} icon="S/" block={data.indicators.billing} note="Comprobantes emitidos" money />
        <Kpi title={tx('Cobranza del mes')} icon="↗" block={data.indicators.collections} note="Pagos aplicados" money />
        <Kpi title={tx('Saldo por cobrar')} icon="◷" block={data.indicators.receivable} note="Deuda pendiente" money />
      </section>

      <div className="grid g2">
        <Panel title={tx('Crecimiento de clientes y servicios')} note="Altas del periodo. No hay serie diaria de acumulado ni de servicios activos.">
          <Growth points={data.growth.status === 'ok' ? data.growth.points ?? [] : []} unavailable={data.growth.status !== 'ok'} />
        </Panel>
        <Panel title={tx('Estado de la cartera de clientes')} note="Activos, suspendidos e inactivos según el estado comercial de cada ficha.">
          <Portfolio active={data.portfolio.active} inactive={data.portfolio.inactive} suspended={data.portfolio.suspended} pending={data.portfolio.pending} ready={data.portfolio.status === 'ok'} />
        </Panel>
      </div>

      <div className="grid g2">
        <Panel title={tx('Ingresos recurrentes por plan')} note="Suma del precio vigente contratado, separada por moneda. No es facturación emitida.">
          <Plans rows={data.plans.status === 'ok' ? data.plans.rows ?? [] : []} unavailable={data.plans.status !== 'ok'} />
        </Panel>
        <Panel title={tx('Composición de clientes')} note="Participación doméstica y corporativa.">
          <Composition domestic={data.composition.domestic} corporate={data.composition.corporate} total={data.composition.total} ready={data.composition.status === 'ok'} />
        </Panel>
      </div>

      <div className="grid g3">
        <Panel title={tx('Ritmo de actividad operativa')} note="Tareas de campo según su estado actual.">
          <OpsStats block={data.activity} labels={['Pendientes', 'Asignadas', tx('En ejecución')]} />
        </Panel>
        <Panel title={tx('Mapa de intensidad operativa')} note="Tareas del periodo por día y franja horaria de Lima.">
          <Heatmap heatmap={data.heatmap} />
        </Panel>
        <Panel title={tx('Calidad y continuidad del servicio')} note="Incidencias registradas en el periodo.">
          <Quality quality={data.quality} />
        </Panel>
      </div>

      <div className="grid g2">
        <Panel title={tx('Facturación y cobranza')} note={tx('Periodo {v0}. Comprobantes emitidos, pagos confirmados y saldo pendiente.', { v0: data.period.label })}>
          <Finance finance={data.finance} />
        </Panel>
        <Panel title={tx('Antigüedad de deuda')} note={tx('Fecha de corte {v0}.', { v0: formatStamp(data.generatedAt) })}>
          <Aging aging={data.aging} />
        </Panel>
      </div>

      <div className="grid g2">
        <Panel title={tx('Concentración geográfica de clientes · Huancayo')} note="Solo coordenadas guardadas en la dirección de instalación.">
          <Geo geo={data.geo} />
          {permissions.includes('customers.view') ? <p className="sub"><Link to="/clientes">{tx('Consultar cartera')}</Link></p> : null}
        </Panel>
        <Panel title={tx('Clientes por distrito')} note="Distritos normalizados. Sin distrito no se asigna a otro.">
          <Rank rows={(data.districts.rows ?? []).map((row) => ({ label: row.district, count: row.count }))} ready={data.districts.status === 'ok'} empty={tx('Aún no hay datos para el periodo seleccionado')} />
        </Panel>
      </div>

      <div className="grid g2">
        <Panel title={tx('Clientes por tipo de servicio')} note="Cada barra cuenta servicios contratados, no clientes únicos.">
          <Rank rows={(data.serviceTypes.rows ?? []).map((row) => ({ label: row.type, count: row.count }))} ready={data.serviceTypes.status === 'ok'} empty={tx('Aún no hay datos para el periodo seleccionado')} />
        </Panel>
        <Panel title={tx('Altas y bajas de clientes')} note="El alta usa la fecha de registro. La baja usa el historial de cambio a inactivo.">
          <p className="sub">{tx('Altas del periodo:')} {data.churn.status === 'ok' ? formatCount(data.churn.signups ?? 0) : '—'}</p>
          <p className="sub">{tx('Bajas del periodo:')} {data.churn.status === 'ok' ? formatCount(data.churn.cancellations ?? 0) : '—'}</p>
          {(data.churn.status !== 'ok' || (!(data.churn.signups ?? 0) && !(data.churn.cancellations ?? 0))) ? (
            <EmptyPlot message="Aún no hay datos para el periodo seleccionado" />
          ) : (
            <div className="legend"><span><i style={{ background: '#23836b' }} />{tx('Altas')}</span><span><i style={{ background: '#b95e68' }} />{tx('Bajas')}</span></div>
          )}
        </Panel>
      </div>

      <div className="grid g2">
        <Panel title={tx('Instalaciones y órdenes de trabajo')} note="Órdenes de trabajo según su estado actual.">
          <OpsStats block={data.workOrders} labels={['Pendientes', 'Asignadas', tx('En ejecución')]} />
        </Panel>
        <Panel title={tx('Inventario y abastecimiento')} note="Existencias desde movimientos confirmados. El inventario no usa el tipo de cliente.">
          <Inventory inventory={data.inventory} canOpen={permissions.includes('warehouse.view')} />
        </Panel>
      </div>
    </>
  )
}

function Kpi({ title, icon, block, note, money }: { title: string; icon: string; block: CountBlock; note: string; money?: boolean }) {
  const value = block.status !== 'ok' ? '—' : money ? moneyAmount(block.amount ?? '0.00', block.currency ?? 'PEN') : formatCount(block.value ?? 0)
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
      <p className="empty-detail">{detail ?? tx('El gráfico se mostrará cuando existan registros disponibles.')}</p>
    </div>
  )
}

function Growth({ points, unavailable }: { points: GrowthPoint[]; unavailable: boolean }) {
  const [grain, setGrain] = useState<'day' | 'week' | 'month'>('day')
  const grouped = groupGrowth(points, grain)
  if (unavailable)
  return <EmptyPlot message={tx('Fuente de datos pendiente de integración')} detail={tx('Este panel se completará cuando la fuente esté disponible.')} />
  return (
    <>
      <label className="grain-control">{tx('Granularidad')}
        <select value={grain} onChange={(event) => setGrain(event.target.value as 'day' | 'week' | 'month')}>
          <option value="day">{tx('Diario')}</option>
          <option value="week">{tx('Semanal')}</option>
          <option value="month">{tx('Mensual')}</option>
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
        <svg className="axes" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={tx('Altas de clientes')}>
          <line x1={left} y1={top} x2={left} y2={top + plotH} stroke="#d5dee6" />
          <line x1={left} y1={top + plotH} x2={left + plotW} y2={top + plotH} stroke="#d5dee6" />
          <path d={path} fill="none" stroke="#17658e" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      </div>
      <div className="legend"><span><i style={{ background: '#17658e' }} />{tx('Altas')}</span><span>{tx('Servicios activos: sin serie diaria')}</span></div>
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
  const date = new Date(tx('{v0}T12:00:00-05:00', { v0: day }))
  const start = new Date(date)
  start.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7))
  return start.toISOString().slice(0, 10)
}

function Portfolio({ active, inactive, suspended, pending, ready }: { active?: number; inactive?: number; suspended?: number; pending?: number; ready: boolean }) {
  if (!ready)
  return <EmptyPlot message={tx('Fuente de datos pendiente de integración')} detail={tx('Este panel se completará cuando la fuente esté disponible.')} />
  const total = (active ?? 0) + (inactive ?? 0) + (suspended ?? 0)
  if (total === 0)
  return <EmptyPlot message={tx('Aún no hay datos para el periodo seleccionado')} />
  return (
    <>
      <Donut parts={[{ label: tx('Activos'), value: active ?? 0, color: '#23836b' }, { label: tx('Suspendidos'), value: suspended ?? 0, color: '#bd8a43' }, { label: tx('Inactivos'), value: inactive ?? 0, color: '#738493' }]} total={total} />
      <p className="sub">{tx('Pendientes de instalación:')} {formatCount(pending ?? 0)}</p>
    </>
  )
}

function Composition({ domestic, corporate, total, ready }: { domestic?: number; corporate?: number; total?: number; ready: boolean }) {
  if (!ready)
  return <EmptyPlot message={tx('Fuente de datos pendiente de integración')} detail={tx('Este panel se completará cuando la fuente esté disponible.')} />
  if (!total)
  return <EmptyPlot message={tx('Aún no hay datos para el periodo seleccionado')} />
  return <Donut parts={[{ label: tx('Domésticos'), value: domestic ?? 0, color: '#17658e' }, { label: tx('Corporativos'), value: corporate ?? 0, color: '#24978d' }]} total={total} />
}

function Donut({ parts, total }: { parts: { label: string; value: number; color: string }[]; total: number }) {
  const radius = 52
  const length = 2 * Math.PI * radius
  let offset = 0
  return (
    <div className="donut">
      <svg viewBox="0 0 140 140" role="img" aria-label={tx('Distribución')}>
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
  if (unavailable)
  return <EmptyPlot message={tx('Fuente de datos pendiente de integración')} detail={tx('Este panel se completará cuando la fuente esté disponible.')} />
  if (rows.length === 0)
  return <EmptyPlot message={tx('Aún no hay datos para el periodo seleccionado')} />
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
  if (!ready)
  return <EmptyPlot message={tx('Fuente de datos pendiente de integración')} detail={tx('Este panel se completará cuando la fuente esté disponible.')} />
  if (rows.length === 0)
  return <EmptyPlot message={empty} />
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
      {rows.length > visible.length ? <p className="sub">{formatCount(rows.length - visible.length)} {tx('distritos más forman parte del total.')}</p> : null}
    </div>
  )
}

function Geo({ geo }: { geo: Payload['geo'] }) {
  const ref = useRef<HTMLDivElement>(null)
  const [mapError, setMapError] = useState<string | null>(null)
  const points = geo.points ?? []
  useEffect(() => {
    if (geo.status !== 'ok' || !ref.current) return
    let cancelled = false
    const markers: Array<{ setMap: (map: unknown) => void }> = []
    void
  loadGoogleMapsApi().then(() => {
      if (cancelled || !ref.current) return
      const maps = getGoogleMapsApi()
      if (!maps) { setMapError('No se pudo cargar el mapa de Huancayo.'); return }
      const map = new maps.Map(ref.current, {
        center: { lat: -12.0651, lng: -75.2049 },
        zoom: 13,
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: true,
      })
      const bounds = new maps.LatLngBounds()
      const info = new maps.InfoWindow()
      for (const point of points) {
        if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)) continue
        const position = { lat: point.latitude, lng: point.longitude }
        const marker = new maps.Marker({
          position,
          map,
          title: point.name || point.code || tx('Cliente'),
        })
        marker.addListener('click', () => {
          info.setContent(`<div style="font:12px/1.4 sans-serif;max-width:220px"><strong>${escapeHtml(point.name || 'Cliente')}</strong><br>${escapeHtml(point.code || '')}<br>${escapeHtml(statusLabel(point.status))}<br>${escapeHtml(point.district || 'Sin distrito')}<br>${escapeHtml(point.address || 'Sin dirección registrada')}</div>`)
          info.open({ map, anchor: marker })
        })
        markers.push(marker)
        bounds.extend(position)
      }
      if (points.length === 1 && points[0]) {
        map.setCenter({ lat: points[0].latitude, lng: points[0].longitude })
        map.setZoom(15)
      } else if (points.length > 1) {
        map.fitBounds(bounds, 48)
      }
      setMapError(null)
    }).catch((caught: unknown) => {
      if (!cancelled) setMapError(caught instanceof Error ? caught.message : tx('No se pudo cargar el mapa de Huancayo.'))
    })
    return () => {
      cancelled = true
      for (const marker of markers) marker.setMap(null)
    }
  }, [geo])
  if (geo.status !== 'ok')
  return <EmptyPlot message="Fuente de datos pendiente de integración" />
  return (
    <>
      <p className="sub">{tx('Con ubicación registrada:')} {formatCount(geo.located ?? 0)} {tx('· Sin coordenadas:')} {formatCount(geo.missing ?? 0)}</p>
      {mapError ? <p className="error" role="alert">{mapError}</p> : null}
      <div ref={ref} className="map" aria-label={tx('Mapa de clientes en Huancayo')} />
      {points.length === 0 ? <p className="sub">{tx('Aún no hay ubicaciones registradas. El mapa muestra Huancayo a la espera de coordenadas reales.')}</p> : null}
    </>
  )
}

function Inventory({ inventory, canOpen }: { inventory: Payload['inventory']; canOpen: boolean }) {
  if (inventory.status !== 'ok')
  return <EmptyPlot message="Fuente de datos pendiente de integración" />
  const products = inventory.products ?? 0
  return (
    <>
      <div className="stats">
        <div className="stat"><span className="sub">{tx('Productos')}</span><strong>{formatCount(products)}</strong></div>
        <div className="stat"><span className="sub">{tx('Sin existencias')}</span><strong>{formatCount(inventory.outOfStock ?? 0)}</strong></div>
        <div className="stat"><span className="sub">{tx('Entradas / salidas')}</span><strong>{formatCount(inventory.entries ?? 0)} / {formatCount(inventory.exits ?? 0)}</strong></div>
      </div>
      {products === 0 ? <p className="sub">{tx('Aún no hay productos registrados')}</p> : (inventory.entries ?? 0) + (inventory.exits ?? 0) === 0 ? <p className="sub">{tx('No existen movimientos confirmados en el periodo.')}</p> : null}
      {(inventory.low ?? []).length > 0 ? (
        <table>
          <thead><tr><th>{tx('Código')}</th><th>{tx('Producto')}</th><th>{tx('Almacén')}</th><th>{tx('Stock')}</th><th>{tx('Mínimo')}</th></tr></thead>
          <tbody>
            {(inventory.low ?? []).map((row) => (
              <tr key={`${row.code}-${row.warehouse}`}><td>{row.code}</td><td>{row.name}</td><td>{row.warehouse}</td><td>{row.stock}</td><td>{row.minimum}</td></tr>
            ))}
          </tbody>
        </table>
      ) : products > 0 ? <p className="sub">{tx('Ningún producto con stock mínimo configurado está por debajo de ese mínimo.')}</p> : null}
      {canOpen ? <p className="sub"><Link to="/almacen">{tx('Abrir almacén')}</Link></p> : null}
    </>
  )
}

function OpsStats({ block, labels }: { block: { status: string; pending?: number; assigned?: number; running?: number }; labels: [string, string, string] }) {
  if (block.status !== 'ok')
  return <EmptyPlot message="Fuente de datos pendiente de integración" />
  const values = [block.pending ?? 0, block.assigned ?? 0, block.running ?? 0]
  if (values.every((value) => value === 0))
  return <EmptyPlot message={tx('Aún no hay datos para el periodo seleccionado')} />
  return (
    <div className="stats">
      {labels.map((label, index) => <div className="stat" key={label}><span className="sub">{label}</span><strong>{formatCount(values[index] ?? 0)}</strong></div>)}
    </div>
  )
}

function Heatmap({ heatmap }: { heatmap: Payload['heatmap'] }) {
  if (heatmap.status !== 'ok')
  return <EmptyPlot message="Fuente de datos pendiente de integración" />
  const cells = heatmap.cells ?? []
  const total = cells.reduce((sum, cell) => sum + cell.count, 0)
  if (total === 0)
  return <EmptyPlot message={tx('Aún no hay datos para el periodo seleccionado')} />
  const max = Math.max(1, ...cells.map((cell) => cell.count))
  const days = ['Lun', 'Mar', tx('Mié'), 'Jue', 'Vie', tx('Sáb'), 'Dom']
  return (
    <div className="heat" aria-label={tx('Intensidad operativa')}>
      <span className="sub" />
      {Array.from({ length: 8 }, (_, band) => <span key={`h-${band}`} className="sub">{`${band * 3}h`}</span>)}
      {days.map((day, weekday) => (
        <HeatRow key={day} day={day} weekday={weekday} cells={cells} max={max} />
      ))}
    </div>
  )
}

function HeatRow({ day, weekday, cells, max }: { day: string; weekday: number; cells: Array<{ weekday: number; band: number; count: number }>; max: number }) {
  return (
    <>
      <span className="sub">{day}</span>
      {Array.from({ length: 8 }, (_, band) => {
        const count = cells.find((cell) => cell.weekday === weekday && cell.band === band)?.count ?? 0
  const opacity = count === 0 ? 0.12 : 0.25 + (count / max) * 0.75
  return <span key={`${day}-${band}`} className="cell" title={`${day} · ${count}`} style={{ background: tx('rgba(23, 101, 142, {v0})', { v0: opacity }) }} />
      })}
    </>
  )
}

function Quality({ quality }: { quality: Payload['quality'] }) {
  if (quality.status !== 'ok')
  return <EmptyPlot message="Fuente de datos pendiente de integración" />
  if (!(quality.incidents ?? 0))
  return <EmptyPlot message="Aún no hay incidencias registradas en el periodo" />
  return (
    <div className="stats">
      <div className="stat"><span className="sub">{tx('Incidencias')}</span><strong>{formatCount(quality.incidents ?? 0)}</strong></div>
      <div className="stat"><span className="sub">{tx('Abiertas')}</span><strong>{formatCount(quality.open ?? 0)}</strong></div>
      <div className="stat"><span className="sub">{tx('Cerradas')}</span><strong>{formatCount(quality.completed ?? 0)}</strong></div>
    </div>
  )
}

function Finance({ finance }: { finance: Payload['finance'] }) {
  if (finance.status !== 'ok')
  return <EmptyPlot message="Fuente de datos pendiente de integración" />
  return (
    <div className="stats">
      <div className="stat"><span className="sub">{tx('Facturado')}</span><strong>{moneyAmount(finance.billed ?? '0.00', 'PEN')}</strong></div>
      <div className="stat"><span className="sub">{tx('Cobrado')}</span><strong>{moneyAmount(finance.collected ?? '0.00', 'PEN')}</strong></div>
      <div className="stat"><span className="sub">{tx('Saldo')}</span><strong>{moneyAmount(finance.balance ?? '0.00', 'PEN')}</strong></div>
    </div>
  )
}

function Aging({ aging }: { aging: Payload['aging'] }) {
  if (aging.status !== 'ok')
  return <EmptyPlot message="Fuente de datos pendiente de integración" />
  const rows = aging.rows ?? []
  const total = rows.reduce((sum, row) => sum + Number(row.amount), 0)
  if (total === 0)
  return <EmptyPlot message="Aún no hay saldos pendientes" />
  const max = Math.max(1, ...rows.map((row) => Number(row.amount)))
  return (
    <div className="bars">
      {rows.map((row) => (
        <div className="bar-row" key={row.label}>
          <span>{row.label}</span>
          <div className="track"><span style={{ width: `${Math.round((Number(row.amount) / max) * 100)}%` }} /></div>
          <strong>{moneyAmount(row.amount, 'PEN')}</strong>
        </div>
      ))}
    </div>
  )
}

function FailedShell() {
  const titles = [tx('Clientes registrados'), tx('Clientes domésticos'), tx('Clientes corporativos'), tx('Clientes activos'), tx('Clientes suspendidos'), tx('Pendientes de instalación'), tx('Proveedores registrados'), tx('Servicios activos'), tx('Facturación del mes'), tx('Cobranza del mes'), tx('Saldo por cobrar')]
  return (
    <section className="kpis" aria-label={tx('Indicadores principales')}>
      {titles.map((title, index) => (
        <article key={title} className={index === 0 ? 'card kpi-main' : 'card'}>
          <div className="k">{title}</div>
          <p className="error">{tx('No se pudo cargar esta información')}</p>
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
  return moneyAmount(amount, currency)
}

function moneyAmount(amount: string, currency: string): string {
  const prefix = currency === 'USD' ? tx('US$') : 'S/'
  return `${prefix} ${amount}`
}

function statusLabel(status?: string) {
  if (status === 'SUSPENDED')
  return tx('Suspendido')
  if (status === 'INACTIVE')
  return tx('Inactivo')
  return tx('Activo')
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char))
}

function formatStamp(value: string): string {
  return new Intl.DateTimeFormat('es-PE', { timeZone: platformTimeZone(), dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
}

function formatDay(value: string): string {
  return new Intl.DateTimeFormat('es-PE', { timeZone: platformTimeZone(), day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isPayload(value: unknown): value is Payload {
  return isRecord(value) && isRecord(value.indicators) && isRecord(value.period) && typeof value.generatedAt === 'string'
}
