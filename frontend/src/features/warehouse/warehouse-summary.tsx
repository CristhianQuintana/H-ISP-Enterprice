import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import './warehouse-summary.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type Period = 'all' | '30' | '7'
type Condition = { operationalStatus: string; quantity: string }
type WarehouseRow = { warehouseId: string; warehouseCode: string; warehouseName: string; quantity: string; percentage: number }
type AlertRow = { productId: string; code: string; name: string; categoryName: string; unitSymbol: string; available: string; minimumStock: string; deficit: string }
type ActivityRow = { id: string; movementCode: string; movementType: string; status: string; quantity: string; unitSymbol: string; createdAt: string; productName: string; originName: string | null; destinationName: string | null }
type SummaryData = {
  products: number
  pendingConfirmation: number
  conditions: Condition[]
  totalUnits: string
  byWarehouse: WarehouseRow[]
  belowMinimum: AlertRow[]
  recentMovements: ActivityRow[]
}

const TONES = {
  products: ['#176d95', '#eaf3f8'],
  fresh: ['#16836a', '#eaf6f1'],
  used: ['#5474b8', '#edf2fb'],
  damaged: ['#c56b48', '#fff2ed'],
  low: ['#b7791f', '#fff5e6'],
  pending: ['#7661a6', '#f2eff9'],
} as const

export function WarehouseSummary({ companyId }: { companyId: string }) {
  const [period, setPeriod] = useState<Period>('all')
  const [data, setData] = useState<SummaryData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const params = new URLSearchParams()
    if (companyId) params.set('companyId', companyId)
    if (period !== 'all') params.set('period', period)
    setLoading(true)
    void
  apiClient.getJson(`/api/v1/warehouse/summary?${params.toString()}`).then((body) => {
      setData(readSummary(body))
      setError(null)
    }).catch((caught: unknown) => {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el resumen de almacén.'))
    }).finally(() => setLoading(false))
  }, [companyId, period, reload])

  const fresh = quantityOf(data, 'NEW')
  const used = quantityOf(data, 'USED')
  const damaged = quantityOf(data, 'DAMAGED')
  const total = fresh + used + damaged
  const alerts = data?.belowMinimum ?? []
  const shownAlerts = alerts.slice(0, 4)

  return (
    <section className="hisp-summary">
      <header className="pagehead">
        <div>
          <p className="eyebrow">{tx('Gestión logística / Control de inventario')}</p>
          <h2>{tx('Resumen de almacén')}</h2>
          <p>{tx('Consulta el estado de las existencias, la distribución por almacén y las alertas que requieren atención.')}</p>
        </div>
        <select aria-label={tx('Período de la actividad')} value={period} onChange={(event) => setPeriod(event.target.value as Period)}>
          <option value="all">{tx('Todo el período')}</option>
          <option value="30">{tx('Últimos 30 días')}</option>
          <option value="7">{tx('Últimos 7 días')}</option>
        </select>
      </header>
      <div className="section-heading"><h3>{tx('Indicadores principales')}</h3><span>{tx('Valores actuales · Actualización desde el servidor')}</span></div>
      {error ? <div className="empty-box" role="alert"><strong>{tx('No se pudo consultar el resumen')}</strong><span>{error}</span><button type="button" className="retry" onClick={() => setReload((value) => value + 1)}>{tx('Reintentar')}</button></div> : null}
      {loading && !data ? <div className="kpis" aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <div key={index} className="skeleton" />)}</div> : null}
      {data ? (
        <>
          <div className="kpis">
            <Kpi tone="products" label={tx('Productos registrados')} value={data.products} unit="productos" note="Productos activos en el catálogo" icon={<BoxIcon />} />
            <Kpi tone="fresh" label={tx('Unidades nuevas')} value={fresh} unit="unidades" note={unitNote(fresh, total, 'Unidades nuevas confirmadas')} share={total > 0 ? share(fresh, total) : undefined} icon={<PlusIcon />} />
            <Kpi tone="used" label={tx('Unidades usadas')} value={used} unit="unidades" note={unitNote(used, total, 'Unidades usadas confirmadas')} share={total > 0 ? share(used, total) : undefined} icon={<RefreshIcon />} />
            <Kpi tone="damaged" label={tx('Unidades dañadas')} value={damaged} unit="unidades" note={unitNote(damaged, total, 'Unidades dañadas registradas')} share={total > 0 ? share(damaged, total) : undefined} icon={<AlertIcon />} />
            <Kpi tone="low" label={tx('Bajo stock mínimo')} value={alerts.length} unit="productos" note="Productos por debajo del mínimo configurado" icon={<GaugeIcon />} />
            <Kpi tone="pending" label={tx('Movimientos pendientes')} value={data.pendingConfirmation} unit="registros" note="Borradores pendientes de confirmación" icon={<ClockIcon />} />
          </div>
          <div className="charts">
            <article className="panel">
              <PanelHead title={tx('Composición del inventario')} text="Distribución de unidades por condición operativa" link="Consultar existencias" to="/almacen/existencias" />
              {total === 0 ? <div className="empty-box"><strong>{tx('Sin existencias para componer')}</strong><span>{tx('El gráfico se completa cuando hay movimientos confirmados.')}</span></div> : (
                <div className="composition">
                  <div className="donut" style={{ background: conic(fresh, used, damaged, total) }} aria-hidden="true">
                    <div className="donut-hole"><strong>{formatNumber(total)}</strong><span>{'UNIDADES'}</span></div>
                  </div>
                  <div className="legend">
                    <Legend color="#16836a" label={tx('Nuevas')} quantity={fresh} total={total} />
                    <Legend color="#5474b8" label={tx('Usadas')} quantity={used} total={total} />
                    <Legend color="#c56b48" label={tx('Dañadas')} quantity={damaged} total={total} />
                  </div>
                </div>
              )}
            </article>
            <article className="panel">
              <PanelHead title={tx('Existencias por almacén')} text="Distribución del stock entre almacenes registrados" link="Consultar almacenes" to="/almacen/almacenes" />
              {data.byWarehouse.length === 0 ? <div className="empty-box"><strong>{tx('No hay almacenes registrados')}</strong><span>{tx('Este panel se completa cuando existan almacenes de la empresa.')}</span></div> : (
                <div className="warehouse-list">
                  {total === 0 ? <p className="chart-empty">{tx('Hay almacenes registrados, todavía sin stock confirmado.')}</p> : null}
                  {data.byWarehouse.map((row) => (
                    <div key={row.warehouseId} className="warehouse-item">
                      <div className="warehouse-row"><div><strong>{row.warehouseName}</strong><span>{row.warehouseCode || tx('Sin código')}</span></div><b>{formatNumber(Number(row.quantity))} <small>unidades</small></b></div>
                      <div className="warehouse-bar" aria-hidden="true"><span style={{ width: `${row.percentage}%` }} /></div>
                      <div className="warehouse-foot"><span>{formatPercent(row.percentage)} {'del inventario'}</span><span>{Number(row.quantity) === 0 ? tx('Sin stock confirmado') : tx('Stock confirmado')}</span></div>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </div>
          <div className="lower">
            <article className="panel">
              <PanelHead title={tx('Alertas de stock mínimo')} text="Productos que necesitan reposición" link="Ver catálogo" to="/almacen/productos" />
              {alerts.length === 0 ? <div className="empty-box"><strong>{tx('No hay productos por debajo del mínimo')}</strong><span>{tx('Las alertas comparan el stock confirmado con el mínimo de cada producto.')}</span></div> : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>{tx('Producto')}</th><th>{tx('Existencia')}</th><th>{tx('Stock mínimo')}</th><th>{tx('Situación')}</th></tr></thead>
                    <tbody>
                      {shownAlerts.map((row) => (
                        <tr key={row.productId}>
                          <td><strong>{row.name}</strong><span className="sub">{row.code} · {row.categoryName}</span></td>
                          <td>{row.available} {row.unitSymbol}</td>
                          <td>{row.minimumStock} {row.unitSymbol}</td>
                          <td><span className="alert-pill">{Number(row.available) <= 0 ? tx('Por reponer') : tx('Stock bajo')}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {alerts.length > shownAlerts.length ? <p className="chart-empty">{tx('Se muestran')} {shownAlerts.length} de {alerts.length}{tx('. El catálogo conserva el listado completo.')}</p> : null}
                </div>
              )}
            </article>
            <article className="panel">
              <PanelHead title={tx('Actividad reciente')} text="Últimos movimientos del inventario" link="Ver historial" to="/almacen/movimientos" />
              {data.recentMovements.length === 0 ? <div className="empty-box"><strong>{tx('No hay movimientos para el período')}</strong><span>{tx('El filtro de fechas solo afecta esta actividad. El stock actual no cambia.')}</span></div> : (
                <div>
                  {data.recentMovements.map((row) => {
                    const tag = activityTag(row)
                    return (
                      <div key={row.id} className="activity-row">
                        <span className="activity-icon" aria-hidden="true">{tag.icon}</span>
                        <div className="activity-copy">
                          <strong>{tag.title}</strong>
                          <span>{row.productName} · {row.quantity} {row.unitSymbol}{placeOf(row)}</span>
                          <small>{formatDate(row.createdAt)} · {row.movementCode}</small>
                        </div>
                        <span className={`activity-tag ${tag.className}`}>{tag.label}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </article>
          </div>
        </>
      ) : null}
    </section>
  )
}

function Kpi({ tone, label, value, unit, note, share: portion, icon }: { tone: keyof typeof TONES; label: string; value: number; unit: string; note: string; share?: number; icon: React.ReactNode }) {
  const [accent, tint] = TONES[tone]
  return (
    <article className="kpi" style={{ ['--accent' as string]: accent, ['--tint' as string]: tint }}>
      <div className="kpi-top"><span className="kpi-label">{label}</span><span className="kpi-icon" aria-hidden="true">{icon}</span></div>
      <div className="kpi-value-row"><span className="kpi-value">{formatNumber(value)}</span><span className="kpi-unit">{unit}</span></div>
      <p className="kpi-foot">{note}</p>
      {portion != null ? <div className="kpi-track" aria-hidden="true"><span style={{ width: `${portion}%` }} /></div> : null}
    </article>
  )
}

function PanelHead({ title, text, link, to }: { title: string; text: string; link: string; to: string }) {
  return (
    <div className="panel-head">
      <div className="panel-title"><span className="panel-mark" aria-hidden="true"><BoxIcon /></span><div><h3>{title}</h3><p>{text}</p></div></div>
      <Link className="text-link" to={to}>{link}</Link>
    </div>
  )
}

function Legend({ color, label, quantity, total }: { color: string; label: string; quantity: number; total: number }) {
  return (
    <div className="legend-item">
      <span className="legend-left"><i className="dot" style={{ background: color }} />{label}</span>
      <span className="legend-values"><strong>{formatNumber(quantity)}</strong><small>{formatPercent(share(quantity, total))} {'del total'}</small></span>
    </div>
  )
}

function activityTag(row: ActivityRow): { label: string; className: string; title: string; icon: React.ReactNode } {
  if (row.status === 'DRAFT')
  return { label: 'PENDIENTE', className: 'tag-pending', title: tx('Movimiento pendiente'), icon: <ClockIcon /> }
  if (row.movementType === 'ENTRY' || row.movementType === 'RETURN')
  return { label: row.movementType === 'RETURN' ? tx('DEVOLUCIÓN') : 'ENTRADA', className: 'tag-entry', title: row.movementType === 'RETURN' ? tx('Devolución') : tx('Entrada'), icon: <DownIcon /> }
  if (row.movementType === 'EXIT' || row.movementType === 'WRITE_OFF')
  return { label: row.movementType === 'WRITE_OFF' ? 'BAJA' : 'SALIDA', className: 'tag-exit', title: row.movementType === 'WRITE_OFF' ? tx('Baja') : tx('Salida'), icon: <UpIcon /> }
  if (row.movementType === 'TRANSFER')
  return { label: 'TRASLADO', className: 'tag-transfer', title: tx('Transferencia'), icon: <SwapIcon /> }
  return { label: 'AJUSTE', className: 'tag-other', title: tx('Ajuste'), icon: <GaugeIcon /> }
}

function placeOf(row: ActivityRow) {
  if (row.originName && row.destinationName)
  return ` · ${row.originName} → ${row.destinationName}`
  return row.destinationName ? ` · ${row.destinationName}` : row.originName ? ` · ${row.originName}` : ''
}
function share(value: number, total: number) { return total > 0 ? Math.round((value / total) * 1000) / 10 : 0 }
function unitNote(value: number, total: number, base: string) {
  if (total > 0)
  return tx('{v0} · {v1} del inventario', { v0: base, v1: formatPercent(share(value, total)) })
  return base
}
function conic(fresh: number, used: number, damaged: number, total: number) {
  const freshEnd = (fresh / total) * 100
  const usedEnd = freshEnd + (used / total) * 100
  const damagedEnd = usedEnd + (damaged / total) * 100
  return tx('conic-gradient(#16836a 0 {v0}%, #5474b8 {v1}% {v2}%, #c56b48 {v3}% {v4}%)', { v0: freshEnd, v1: freshEnd, v2: usedEnd, v3: usedEnd, v4: damagedEnd })
}
function formatNumber(value: number) { return new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(value) }
function formatPercent(value: number) { return `${new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 }).format(value)} %` }
function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? tx('Sin fecha') : new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
function quantityOf(data: SummaryData | null, status: string) {
  const raw = data?.conditions.find((item) => item.operationalStatus === status)?.quantity ?? '0'
  const value = Number(raw)
  return Number.isFinite(value) ? value : 0
}
function readSummary(body: unknown): SummaryData {
  const record = isRecord(body) ? body : {}
  return {
    products: numberOf(record.products),
    pendingConfirmation: numberOf(record.pendingConfirmation),
    totalUnits: typeof record.totalUnits === 'string' ? record.totalUnits : '0',
    conditions: Array.isArray(record.conditions) ? record.conditions.flatMap(readCondition) : [],
    byWarehouse: Array.isArray(record.byWarehouse) ? record.byWarehouse.flatMap(readWarehouse) : [],
    belowMinimum: Array.isArray(record.belowMinimum) ? record.belowMinimum.flatMap(readAlert) : [],
    recentMovements: Array.isArray(record.recentMovements) ? record.recentMovements.flatMap(readActivity) : [],
  }
}
function readCondition(value: unknown): Condition[] {
  if (!isRecord(value) || typeof value.operationalStatus !== 'string')
  return []
  return [{ operationalStatus: value.operationalStatus, quantity: typeof value.quantity === 'string' ? value.quantity : String(value.quantity ?? '0') }]
}
function readWarehouse(value: unknown): WarehouseRow[] {
  if (!isRecord(value) || typeof value.warehouseId !== 'string')
  return []
  return [{ warehouseId: value.warehouseId, warehouseCode: typeof value.warehouseCode === 'string' ? value.warehouseCode : '', warehouseName: typeof value.warehouseName === 'string' ? value.warehouseName : tx('Almacén'), quantity: typeof value.quantity === 'string' ? value.quantity : '0', percentage: numberOf(value.percentage) }]
}
function readAlert(value: unknown): AlertRow[] {
  if (!isRecord(value) || typeof value.productId !== 'string')
  return []
  return [{ productId: value.productId, code: text(value.code), name: text(value.name), categoryName: text(value.categoryName), unitSymbol: text(value.unitSymbol), available: text(value.available), minimumStock: text(value.minimumStock), deficit: text(value.deficit) }]
}
function readActivity(value: unknown): ActivityRow[] {
  if (!isRecord(value) || typeof value.id !== 'string')
  return []
  return [{ id: value.id, movementCode: text(value.movementCode), movementType: text(value.movementType), status: text(value.status), quantity: text(value.quantity), unitSymbol: text(value.unitSymbol), createdAt: typeof value.createdAt === 'string' ? value.createdAt : '', productName: text(value.productName), originName: typeof value.originName === 'string' ? value.originName : null, destinationName: typeof value.destinationName === 'string' ? value.destinationName : null }]
}
function text(value: unknown) { return typeof value === 'string' ? value : '' }
function numberOf(value: unknown) { return typeof value === 'number' && Number.isFinite(value) ? value : 0 }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }

function BoxIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4 9-4V7" /></svg> }
function PlusIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg> }
function RefreshIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4v5h-5" /></svg> }
function AlertIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3 22 20H2L12 3Z" /><path d="M12 9v5M12 17h.01" /></svg> }
function GaugeIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 19a8 8 0 1 1 14 0" /><path d="M12 13l4-4" /></svg> }
function ClockIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 8v5l3 2" /></svg> }
function DownIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 4v14M6 12l6 6 6-6" /></svg> }
function UpIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 20V6M6 12l6-6 6 6" /></svg> }
function SwapIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M7 7h11l-3-3M17 17H6l3 3" /></svg> }
