import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './operations-dashboard.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type Period = 'week' | 'month' | 'quarter'
type Granularity = 'week' | 'month' | 'year'

interface NamedCount {
  code: string
  label: string
  count: number
  percent: number
  color?: string
}

interface DashboardSummary {
  period: { key: string; from: string; to: string; label: string; timezone: string }
  kpis: {
    ordersRegistered: { value: number; variationPercent: number | null }
    tasksCompleted: { value: number; variationPercent: number | null }
    inExecution: { value: number; orders: number; tasks: number }
    requireAttention: { value: number; overdue: number; unassigned: number }
  }
  taskStatus: { total: number; items: NamedCount[] }
  ordersByType: { total: number; items: NamedCount[] }
  technicianWorkload: {
    items: Array<{ employeeId: string; name: string; assigned: number; completed: number; compliancePercent: number }>
    note: string
  }
  deadlineCompliance: {
    percent: number
    deltaPoints: number | null
    onTime: number
    dueToday: number
    overdueCompleted: number
    withDueDate: number
    withoutDueDate: number
  }
  ordersByPriority: { total: number; items: NamedCount[] }
  empty: boolean
}

interface TrendData {
  granularity: Granularity
  total: number
  previousPeriodTotal: number
  variationPercent: number | null
  peak: { label: string; value: number; shared?: boolean }
  insight: string
  unit: string
  points: Array<{ label: string; date: string; value: number }>
  empty: boolean
}

const TYPE_COLORS = ['#188c9b', '#3988a6', '#d5a04b', '#50a995', '#91a5b1', '#7a90a0']

export function OperationsDashboardPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const companies = session?.companies ?? []
  const [period, setPeriod] = useState<Period>('month')
  const [companyId, setCompanyId] = useState('')
  const [granularity, setGranularity] = useState<Granularity>('week')
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [trend, setTrend] = useState<TrendData | null>(null)
  const [loading, setLoading] = useState(true)
  const [trendLoading, setTrendLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [trendError, setTrendError] = useState<string | null>(null)
  const requestId = useRef(0)
  const trendRequestId = useRef(0)
  const refreshing = useRef(false)

  const loadSummary = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ period })
      if (companyId) params.set('companyId', companyId)
      const body = await apiClient.getJson(`/api/v1/work-orders/dashboard?${params}`)
      if (id !== requestId.current) return
      if (isSummary(body)) setSummary(body)
      else setError(tx('Respuesta de dashboard no válida.'))
    } catch (caught) {
      if (id !== requestId.current) return
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el dashboard.'))
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [companyId, period])

  const loadTrend = useCallback(async () => {
    const id = ++trendRequestId.current
    setTrendLoading(true)
    setTrendError(null)
    try {
      const params = new URLSearchParams({ granularity })
      if (companyId) params.set('companyId', companyId)
      const body = await apiClient.getJson(`/api/v1/work-orders/dashboard/trend?${params}`)
      if (id !== trendRequestId.current) return
      if (isTrend(body)) setTrend(body)
      else setTrendError('Respuesta de tendencia no válida.')
    } catch (caught) {
      if (id !== trendRequestId.current) return
      setTrendError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar la tendencia.'))
    } finally {
      if (id === trendRequestId.current) setTrendLoading(false)
    }
  }, [companyId, granularity])

  useEffect(() => {
    void
  loadSummary()
  }, [loadSummary])

  useEffect(() => {
    void
  loadTrend()
  }, [loadTrend])

  async function refresh() {
    if (refreshing.current) return
    refreshing.current = true
    try {
      await Promise.all([loadSummary(), loadTrend()])
    } finally {
      refreshing.current = false
    }
  }

  const maxAssigned = useMemo(
    () => Math.max(1, ...(summary?.technicianWorkload.items.map((item) => item.assigned) ?? [1])), [summary], )
  return (
    <Workspace title={tx('Tareas y órdenes de trabajo')}>
      <div className="opd">
        <header className="opd-head">
          <div>
            <div className="opd-eyebrow">{tx('Gestión de personal y operaciones')}</div>
            <h1>{tx('Operación técnica')}</h1>
            <p className="opd-sub">{tx('Vista general de órdenes, tareas y actividad del equipo técnico.')}</p>
          </div>
          <div className="opd-controls">
            <span className="opd-period-label">{'PERIODO'}</span>
            <select className="opd-select" value={period} onChange={(event) => setPeriod(event.target.value as Period)} aria-label={tx('Periodo de indicadores')}>
              <option value="month">{tx('Este mes')}</option>
              <option value="week">{tx('Esta semana')}</option>
              <option value="quarter">{tx('Últimos 3 meses')}</option>
            </select>
            <select className="opd-select" value={companyId} onChange={(event) => setCompanyId(event.target.value)} aria-label={tx('Empresa')}>
              <option value="">{tx('Todas las empresas')}</option>
              {companies.map((company) => (
                <option key={company.companyId} value={company.companyId}>
                  {company.tradeName || company.legalName}
                </option>
              ))}
            </select>
            <button type="button" className="opd-btn" disabled={loading || trendLoading} onClick={() => void
  refresh()}>
              {tx('↻ Actualizar')}
            </button>
          </div>
        </header>

        {error ? (
          <div className="opd-error" role="alert">
            <span>{error}</span>
            <button type="button" className="opd-btn" onClick={() => void
  loadSummary()}>{tx('Reintentar')}</button>
          </div>
        ) : null}

        {loading && !summary ? (
          <div className="opd-grid opd-kpis" aria-hidden="true">
            {Array.from({ length: 4 }, (_, index) => <div key={index} className="opd-skel" />)}
          </div>
        ) : null}

        {summary ? (
          <>
            <div className="opd-grid opd-kpis">
              <KpiCard
                tone="orders"
                label={tx('Órdenes registradas')}
                icon="▤"
                value={summary.kpis.ordersRegistered.value}
                foot={<Variation value={summary.kpis.ordersRegistered.variationPercent} />}
              />
              <KpiCard
                tone="done"
                label={tx('Tareas completadas')}
                icon="✓"
                value={summary.kpis.tasksCompleted.value}
                foot={<Variation value={summary.kpis.tasksCompleted.variationPercent} />}
              />
              <KpiCard
                tone="run"
                label={tx('En ejecución')}
                icon="◷"
                value={summary.kpis.inExecution.value}
                foot={<span>{summary.kpis.inExecution.orders} {tx('órdenes ·')} {summary.kpis.inExecution.tasks} {'tareas individuales'}</span>}
              />
              <KpiCard
                tone="alert"
                label={tx('Requieren atención')}
                icon="!"
                value={summary.kpis.requireAttention.value}
                foot={(
                  <span>
                    <span style={{ color: '#b65e5b', fontWeight: 800 }}>{summary.kpis.requireAttention.overdue} vencidas</span>
                    {' · '}
                    {summary.kpis.requireAttention.unassigned} {'sin asignar'}
                  </span>
                )}
              />
            </div>

            <div className="opd-grid opd-row-main">
              <section className="opd-card">
                <div className="opd-card-head">
                  <div>
                    <h2>{tx('Volumen de tareas en el tiempo')}</h2>
                    <p>{tx('Compara la cantidad de tareas registradas y detecta variaciones entre días, semanas o meses.')}</p>
                  </div>
                  <div className="opd-trend-controls">
                    <select
                      className="opd-select"
                      value={granularity}
                      onChange={(event) => setGranularity(event.target.value as Granularity)}
                      aria-label={tx('Granularidad de la tendencia')}
                    >
                      <option value="week">{tx('Por semana')}</option>
                      <option value="month">{tx('Por mes')}</option>
                      <option value="year">{tx('Por año')}</option>
                    </select>
                    <span className="opd-tag">{'TENDENCIA'}</span>
                  </div>
                </div>
                <div className="opd-card-body">
                  {trendError ? (
                    <div className="opd-empty"><strong>{tx('No se pudo cargar la tendencia')}</strong>{trendError}</div>
                  ) : trendLoading && !trend ? (
                    <div className="opd-skel" style={{ height: 220 }} />
                  ) : trend ? (
                    <>
                      <div className="opd-trend-summary">
                        <div>
                          <small>{tx('TAREAS DEL PERIODO')}</small>
                          <b>{formatNumber(trend.total)}</b>
                          <VariationBadge value={trend.variationPercent} />
                        </div>
                        <div className="opd-insight">
                          <span className="opd-insight-icon">↗</span>
                          <div>
                            <b>{trend.empty || trend.peak.value === 0 ? tx('Sin tareas en este intervalo') : trend.peak.shared ? tx('Mayor actividad compartida: {v0}', { v0: trend.peak.label.toLowerCase() }) : tx('Mayor actividad: {v0}', { v0: trend.peak.label.toLowerCase() })}</b>
                            <small>{trend.insight}</small>
                          </div>
                        </div>
                      </div>
                      <div className="opd-trend-legend">
                        <span><i />{tx('Tareas registradas')}</span>
                        <small>{trend.unit}</small>
                      </div>
                      {trend.empty ? (
                        <div className="opd-empty"><strong>{tx('Sin tareas en este intervalo')}</strong>{tx('El gráfico muestra ceros hasta que existan registros.')}</div>
                      ) : (
                        <TrendChart points={trend.points} />
                      )}
                      <div className="opd-foot">
                        <span>{tx('La variación se calcula comparando cada intervalo con el anterior.')}</span>
                        <span>{tx('Granularidad independiente del periodo de KPI')}</span>
                      </div>
                    </>
                  ) : null}
                </div>
              </section>

              <section className="opd-card">
                <div className="opd-card-head">
                  <div>
                    <h2>{tx('Estado de las tareas')}</h2>
                    <p>{tx('Distribución de actividades según su situación actual.')}</p>
                  </div>
                  <span className="opd-tag">{'ESTADOS'}</span>
                </div>
                <div className="opd-card-body">
                  {summary.taskStatus.total === 0 ? (
                    <div className="opd-empty"><strong>{tx('No hay tareas registradas')}</strong>{tx('La distribución aparece cuando existan actividades.')}</div>
                  ) : (
                    <>
                      <div className="opd-donut-wrap">
                        <div className="opd-donut" style={{ background: donutGradient(summary.taskStatus.items) }}>
                          <div className="opd-donut-center">
                            <b>{formatNumber(summary.taskStatus.total)}</b>
                            <small>{'TAREAS'}</small>
                          </div>
                        </div>
                        <div className="opd-status-list">
                          {summary.taskStatus.items.map((item) => (
                            <div className="opd-status-row" key={item.code}>
                              <span><i style={{ background: item.color }} />{item.label}</span>
                              <b>{item.count} · {item.percent}%</b>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="opd-status-note">{tx('Distribución actual de tareas · categorías mutuamente excluyentes.')}</div>
                    </>
                  )}
                </div>
              </section>
            </div>

            <div className="opd-grid opd-row-secondary">
              <section className="opd-card">
                <div className="opd-card-head">
                  <div>
                    <h2>{tx('Órdenes por tipo de intervención')}</h2>
                    <p>{tx('Identifica qué trabajos concentran mayor carga operativa.')}</p>
                  </div>
                  <span className="opd-tag">{tx('TIPO DE SERVICIO')}</span>
                </div>
                <div className="opd-card-body">
                  {summary.ordersByType.total === 0 ? (
                    <div className="opd-empty"><strong>{tx('Sin órdenes en el periodo')}</strong>{tx('Este panel se completa con órdenes registradas.')}</div>
                  ) : (
                    <>
                      <div className="opd-hbar-list">
                        {summary.ordersByType.items.filter((item) => item.count > 0).map((item, index) => (
                          <div key={item.code}>
                            <div className="opd-hbar-meta">
                              <b>{item.label}</b>
                              <span>{item.count} · {item.percent}%</span>
                            </div>
                            <div className="opd-hbar-track">
                              <i style={{ width: `${item.percent}%`, background: TYPE_COLORS[index % TYPE_COLORS.length] }} />
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="opd-caption">
                        <span>{summary.ordersByType.total} {tx('órdenes registradas')}</span>
                        <span>{tx('Distribución por categoría')}</span>
                      </div>
                    </>
                  )}
                </div>
              </section>

              <section className="opd-card">
                <div className="opd-card-head">
                  <div>
                    <h2>{tx('Carga de trabajo por técnico')}</h2>
                    <p>{tx('Comparación entre tareas asignadas y completadas.')}</p>
                  </div>
                  <span className="opd-tag">{tx('EQUIPO TÉCNICO')}</span>
                </div>
                <div className="opd-card-body">
                  {summary.technicianWorkload.items.length === 0 ? (
                    <div className="opd-empty"><strong>{tx('Sin asignaciones activas')}</strong>{tx('La carga aparece cuando haya técnicos con tareas.')}</div>
                  ) : (
                    <>
                      <div className="opd-team-legend">
                        <span><i className="assigned" />{tx('Asignadas')}</span>
                        <span><i className="finished" />{tx('Completadas')}</span>
                      </div>
                      <div className="opd-team-bars">
                        {summary.technicianWorkload.items.map((item) => (
                          <div className="opd-team-row" key={item.employeeId}>
                            <div className="opd-team-label">
                              <b>{item.name}</b>
                              <small>{item.compliancePercent}{'% de cumplimiento'}</small>
                            </div>
                            <div className="opd-team-pair">
                              <i className="assigned" style={{ width: `${(item.assigned / maxAssigned) * 100}%` }} />
                              <i className="finished" style={{ width: `${(item.completed / maxAssigned) * 100}%` }} />
                            </div>
                            <strong>{item.assigned} / {item.completed}</strong>
                          </div>
                        ))}
                      </div>
                      <div className="opd-caption">
                        <span>{tx('Asignadas / completadas')}</span>
                        <span>{tx('Ordenado por mayor carga asignada')}</span>
                      </div>
                    </>
                  )}
                </div>
              </section>
            </div>

            <div className="opd-grid opd-bottom">
              <section className="opd-card">
                <div className="opd-card-head">
                  <div>
                    <h2>{tx('Cumplimiento de plazos')}</h2>
                    <p>{tx('Proporción de tareas finalizadas dentro del tiempo establecido.')}</p>
                  </div>
                  <span className="opd-tag">{'EFICIENCIA'}</span>
                </div>
                <div className="opd-card-body">
                  <div className="opd-compliance-top">
                    <div>
                      <b>{summary.deadlineCompliance.percent.toFixed(1)}%</b>
                      <small>{'de tareas dentro del plazo'}</small>
                    </div>
                    <DeltaPoints value={summary.deadlineCompliance.deltaPoints} />
                  </div>
                  <div className="opd-meter"><i style={{ width: `${Math.min(100, summary.deadlineCompliance.percent)}%` }} /></div>
                  <div className="opd-breakdown">
                    <div><i style={{ background: '#20977f' }} /><span>{tx('En plazo')}</span><b>{summary.deadlineCompliance.onTime}</b></div>
                    <div><i style={{ background: '#d5a04b' }} /><span>{tx('Vencen hoy')}</span><b>{summary.deadlineCompliance.dueToday}</b></div>
                    <div><i style={{ background: '#ce7770' }} /><span>{tx('Fuera de plazo')}</span><b>{summary.deadlineCompliance.overdueCompleted}</b></div>
                  </div>
                  <div className="opd-caption">
                    <span>{summary.deadlineCompliance.withDueDate} {'tareas con fecha definida'}</span>
                    <span>{tx('Sin fecha:')} {summary.deadlineCompliance.withoutDueDate}</span>
                  </div>
                </div>
              </section>

              <section className="opd-card">
                <div className="opd-card-head">
                  <div>
                    <h2>{tx('Distribución por prioridad')}</h2>
                    <p>{tx('Volumen de trabajo según nivel de atención requerido.')}</p>
                  </div>
                  <span className="opd-tag">{tx('PRIORIZACIÓN')}</span>
                </div>
                <div className="opd-card-body">
                  {summary.ordersByPriority.total === 0 ? (
                    <div className="opd-empty"><strong>{tx('Sin órdenes en el periodo')}</strong>{tx('La prioridad se muestra al registrar órdenes.')}</div>
                  ) : (
                    <>
                      <div className="opd-priority">
                        <div className="opd-priority-total">
                          <b>{formatNumber(summary.ordersByPriority.total)}</b>
                          <small>{tx('ÓRDENES')}</small>
                        </div>
                        <div className="opd-priority-rows">
                          {summary.ordersByPriority.items.map((item) => (
                            <div className="opd-priority-row" key={item.code}>
                              <div>
                                <span><i style={{ background: item.color }} />{item.label}</span>
                                <b>{item.count} · {item.percent}%</b>
                              </div>
                              <div className="opd-hbar-track"><i style={{ width: `${item.percent}%`, background: item.color }} /></div>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="opd-caption">
                        <span>{tx('Prioridad definida al registrar la orden')}</span>
                        <span>{tx('Periodo de KPI seleccionado')}</span>
                      </div>
                    </>
                  )}
                </div>
              </section>
            </div>
          </>
        ) : null}
      </div>
    </Workspace>
  )
}

function KpiCard({
  tone,
  label,
  icon,
  value,
  foot,
}: {
  tone: 'orders' | 'done' | 'run' | 'alert'
  label: string
  icon: string
  value: number
  foot: ReactNode
}) {
  return (
    <section className={`opd-card opd-kpi ${tone}`}>
      <div className="opd-kpi-top">
        <span className="opd-kpi-label">{label}</span>
        <span className="opd-kpi-icon">{icon}</span>
      </div>
      <div className="opd-kpi-value">{formatNumber(value)}</div>
      <div className="opd-kpi-foot">{foot}</div>
    </section>
  )
}

function Variation({ value }: { value: number | null }) {
  if (value == null)
  return <span className="opd-trend flat">{tx('Sin base de comparación')}</span>
  const up = value >= 0
  return (
    <>
      <span className={`opd-trend ${up ? '' : 'down'}`}>{up ? '↑' : '↓'} {Math.abs(value).toFixed(1)}%</span>
      {'vs. periodo anterior'}
    </>
  )
}

function VariationBadge({ value }: { value: number | null }) {
  if (value == null)
  return <span className="opd-positive flat">{tx('Sin base de comparación')}</span>
  const up = value >= 0
  return (
    <span className={`opd-positive ${up ? '' : 'down'}`}>
      {up ? '↑' : '↓'} {Math.abs(value).toFixed(1)}{'% frente al periodo anterior'}
    </span>
  )
}

function DeltaPoints({ value }: { value: number | null }) {
  if (value == null)
  return <span className="opd-positive flat">{tx('Sin base de comparación')}</span>
  const up = value >= 0
  return (
    <span className={`opd-positive ${up ? '' : 'down'}`}>
      {up ? '+' : '−'} {Math.abs(value).toFixed(1)} {'pts vs. periodo anterior'}
    </span>
  )
}

function TrendChart({ points }: { points: Array<{ label: string; value: number }> }) {
  const w = 760
  const h = 245
  const left = 42
  const right = 16
  const top = 18
  const bottom = 34
  const innerW = w - left - right
  const innerH = h - top - bottom
  const maxRaw = Math.max(...points.map((point) => point.value), 1)
  const max = Math.ceil((maxRaw * 1.18) / 10) * 10 || 10
  const pts = points.map((point, index) => {
    const x = points.length === 1 ? left + innerW / 2 : left + (innerW / (points.length - 1)) * index
    const y = top + innerH - (point.value / max) * innerH
    return { ...point, x, y }
  })
  const poly = pts.map((point) => `${point.x},${point.y}`).join(' ')
  const area = `${left},${top + innerH} ${poly} ${pts[pts.length - 1]?.x ?? left},${top + innerH}`
  return (
    <div className="opd-line-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={tx('Gráfico de tendencia de tareas')}>
        {[0, 1, 2, 3].map((index) => {
          const y = top + (innerH / 3) * index
          const val = Math.round(max - (max / 3) * index)
          return (
            <g key={index}>
              <line x1={left} y1={y} x2={w - right} y2={y} stroke="#e9eff2" strokeDasharray="4 5" />
              <text x={left - 10} y={y + 3} textAnchor="end" fill="#9aa8af" fontSize="9">{val}</text>
            </g>
          )
        })}
        <polygon points={area} fill="#168c9a" opacity="0.08" />
        <polyline points={poly} fill="none" stroke="#168c9a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((point) => (
          <g key={`${point.label}-${point.x}`}>
            <circle cx={point.x} cy={point.y} r="5" fill="#fff" stroke="#168c9a" strokeWidth="3">
              <title>{point.label}: {point.value} tareas</title>
            </circle>
            <text x={point.x} y={point.y - 12} textAnchor="middle" fill="#456579" fontSize="9" fontWeight="700">{point.value}</text>
            <text x={point.x} y={h - 8} textAnchor="middle" fill="#82939d" fontSize="9">{point.label}</text>
          </g>
        ))}
      </svg>
    </div>
  )
}

function donutGradient(items: NamedCount[]) {
  const total = items.reduce((sum, item) => sum + item.count, 0)
  if (total === 0)
  return "#edf3f4"
  let cursor = 0
  const parts = items.map((item) => {
    const start = (cursor / total) * 100
    cursor += item.count
    const end = (cursor / total) * 100
    return `${item.color ?? "#91a5b1"} ${start}% ${end}%`
  })
  return tx('conic-gradient({v0})', { v0: parts.join(',') })
}

function formatNumber(value: number) {
  return value.toLocaleString('es-PE')
}

function isSummary(value: unknown): value is DashboardSummary {
  return Boolean(value && typeof value === 'object' && 'kpis' in value && 'taskStatus' in value)
}

function isTrend(value: unknown): value is TrendData {
  return Boolean(value && typeof value === 'object' && 'points' in value && 'total' in value)
}
