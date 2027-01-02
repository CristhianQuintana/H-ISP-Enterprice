import { useEffect, useMemo, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { CollectionsPaymentModal } from './collections-payment-modal.tsx'
import { CollectionsExportCenter } from './collections-export-center.tsx'
import { ReceiptSendModal } from '../commercial/receipt-send-modal.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './collections-page.css'
import { tx } from '../../shared/i18n/i18n.tsx'

interface PeriodCard {
  period: string
  label: string
  year: string | null
  obligationCount: number
  pendingCount: number
  paidCount: number
  pendingAmount: string
  collectedAmount: string
  paidRate: number
  currency: string
}

export interface PeriodRow {
  id: string
  customerId: string
  client: string
  code: string
  documentType: string
  documentNumber: string
  plan: string | null
  zone: string | null
  serviceName: string | null
  currency: string
  originalAmount: string
  appliedAmount: string
  balanceAmount: string
  status: string
  paymentDate: string | null
  method: string | null
}

export interface PeriodDetail {
  period: string
  label: string
  currency: string
  mixedCurrency: boolean
  metrics: {
    paidClients: number
    pendingClients: number
    collected: string
    pending: string
    expected: string
    included: number
    paidRate: number
    collectionRate: number
  }
  zones: string[]
  rows: PeriodRow[]
}

interface PeriodPreview {
  included: number
  skippedWithoutTariff: number
  duplicates: number
  amount: string
  currency: string
}

interface ClientAccount {
  customer: { id: string; displayName: string; documentType: string; documentNumber: string; code: string; initials: string; zone: string | null }
  service: { planName: string | null; zone: string | null; nodeName: string | null; serviceName: string | null; status: string | null; equipment: string[] }
  address: string | null
  location: string | null
  totalDue: string
  totalPaid: string
  lastPayment: { paidOn: string | null; method: string | null; observations: string | null } | null
  history: Array<{ id: string; periodLabel: string; currency: string; originalAmount: string; appliedAmount: string; balanceAmount: string; status: string; paymentDate: string | null; method: string | null }>
}

const PERIODS_PER_PAGE = 8
const ROWS_PER_PAGE = 10
const COLUMNS = [
  { id: 'client', label: 'Cliente', locked: true },
  { id: 'plan', label: 'Plan / zona' },
  { id: 'fee', label: 'Importe del mes' },
  { id: 'paid', label: 'Monto pagado' },
  { id: 'due', label: 'Saldo pendiente' },
  { id: 'paymentDate', label: 'Fecha de pago' },
  { id: 'status', label: 'Estado' },
  { id: 'actions', label: 'Acción', locked: true },
] as const

export function CollectionsPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('collections.manage') ?? false
  const canDelete = session?.permissions.includes('collections.delete') ?? false
  const companies = session?.companies ?? []
  const [companyOverride, setCompanyOverride] = useState('')
  const companyId = companyOverride || companies[0]?.companyId || ''
  const [periods, setPeriods] = useState<PeriodCard[]>([])
  const [periodQuery, setPeriodQuery] = useState('')
  const [periodYear, setPeriodYear] = useState('')
  const [periodPage, setPeriodPage] = useState(1)
  const [selectedPeriod, setSelectedPeriod] = useState('')
  const [detail, setDetail] = useState<PeriodDetail | null>(null)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [zoneFilter, setZoneFilter] = useState('')
  const [sortFilter, setSortFilter] = useState('pending')
  const [page, setPage] = useState(1)
  const [visibleCols, setVisibleCols] = useState<string[]>(COLUMNS.map((column) => column.id))
  const [columnOpen, setColumnOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [paymentObligationId, setPaymentObligationId] = useState('')
  const [periodOpen, setPeriodOpen] = useState(false)
  const [account, setAccount] = useState<ClientAccount | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [receiptAccess, setReceiptAccess] = useState<{ canConfigure: boolean; reason: string | null } | null>(null)
  const { ask, dialog } = useConfirmDialog()

  async function loadPeriods() {
    if (!companyId) return
    const body = await apiClient.getJson(`/api/v1/collections/periods?companyId=${companyId}`)
    setPeriods(Array.isArray(body) ? body.filter(isPeriodCard) : [])
  }

  async function loadDetail(period: string) {
    if (!companyId || !period) return
    const body = await apiClient.getJson(`/api/v1/collections/period-detail?companyId=${companyId}&period=${encodeURIComponent(period)}`)
    if (isPeriodDetail(body)) setDetail(body)
  }

  useEffect(() => {
    setSelectedPeriod('')
    setDetail(null)
    setReceiptOpen(false)
    setReceiptAccess(null)
    void
  loadPeriods().catch((caught) => setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar cobranza.')))
  }, [companyId])

  const years = useMemo(() => [...new Set(periods.map((item) => item.year).filter((year): year is string => Boolean(year)))].sort(), [periods])
  const filteredPeriods = periods.filter((item) => {
    const text = `${item.label} ${item.period}`.toLowerCase()
    return (!periodQuery.trim() || text.includes(periodQuery.trim().toLowerCase())) && (!periodYear || item.year === periodYear)
  })
  const periodPages = Math.max(1, Math.ceil(filteredPeriods.length / PERIODS_PER_PAGE))
  const visiblePeriods = filteredPeriods.slice((periodPage - 1) * PERIODS_PER_PAGE, periodPage * PERIODS_PER_PAGE)

  const filteredRows = useMemo(() => {
    const rows = (detail?.rows ?? []).filter((row) => {
      const haystack = `${row.client} ${row.documentNumber} ${row.zone ?? ''} ${row.plan ?? ''} ${row.code}`.toLowerCase()
      const statusOk = !statusFilter
        || (statusFilter === 'PAGADO' && (row.status === 'PAID' || Number(row.balanceAmount) <= 0))
        || (statusFilter === 'PENDIENTE' && Number(row.balanceAmount) > 0 && row.status !== 'VOIDED')
        || (statusFilter === 'OTRO' && row.status === 'VOIDED')
      return (!query.trim() || haystack.includes(query.trim().toLowerCase())) && statusOk && (!zoneFilter || row.zone === zoneFilter)
    })
    return [...rows].sort((a, b) => {
      if (sortFilter === 'amount')
  return Number(b.balanceAmount) - Number(a.balanceAmount)
      if (sortFilter === 'name')
  return a.client.localeCompare(b.client, 'es')
      return Number(b.balanceAmount) - Number(a.balanceAmount) || a.client.localeCompare(b.client, 'es')
    })
  }, [detail, query, statusFilter, zoneFilter, sortFilter])

  const rowPages = Math.max(1, Math.ceil(filteredRows.length / ROWS_PER_PAGE))
  const visibleRows = filteredRows.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE)

  async function loadReceiptAccess(period: string) {
    if (!companyId || !period || !canManage) {
      setReceiptAccess(null)
      return
    }
    try {
      const body = await apiClient.getJson(`/api/v1/collections/receipt-automation?companyId=${encodeURIComponent(companyId)}&period=${encodeURIComponent(period)}`)
      if (body && typeof body === 'object' && 'canConfigure' in body) {
        const row = body as { canConfigure?: unknown; lockReason?: unknown }
        setReceiptAccess({
          canConfigure: row.canConfigure === true,
          reason: typeof row.lockReason === 'string' ? row.lockReason : null,
        })
        return
      }
      setReceiptAccess({ canConfigure: false, reason: 'No se pudo comprobar el estado del periodo.' })
    } catch (caught) {
      setReceiptAccess({ canConfigure: false, reason: caught instanceof ApiError ? caught.message : tx('No se pudo comprobar el estado del periodo.') })
    }
  }

  async function openPeriod(period: string) {
    setError(null)
    setSelectedPeriod(period)
    setPage(1)
    setReceiptOpen(false)
    try {
      await loadDetail(period)
      await loadReceiptAccess(period)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el periodo.'))
    }
  }

  async function openAccount(customerId: string) {
    try {
      const body = await apiClient.getJson(`/api/v1/collections/customers/${customerId}/account?companyId=${companyId}`)
      if (isAccount(body)) setAccount(body)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar la ficha del cliente.'))
    }
  }

  async function removeObligation(row: PeriodRow) {
    if (!(await ask({ title: tx('Eliminar registro de cobranza'), body: tx('El registro se anulará si no tiene pagos relacionados.'), record: `${row.client} · ${row.code}`, confirmLabel: tx('Eliminar'), tone: 'danger' }))) return
    try {
      await apiClient.deleteJson(`/api/v1/collections/obligations/${row.id}`)
      setNotice(tx('Registro de cobranza eliminado.'))
      if (selectedPeriod) {
        await loadDetail(selectedPeriod)
        await loadReceiptAccess(selectedPeriod)
      }
      await loadPeriods()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo eliminar el registro de cobranza.'))
    }
  }

  return (
    <Workspace title={tx('Cobranza')}>
      <section className="cob-page">
        <div className="heading">
          <div>
            <div className="eyebrow">{tx('GESTIÓN ADMINISTRATIVA Y FINANCIERA')}</div>
            <h1>{tx('Control de cobranza')}</h1>
            <p>{tx('Consulta qué clientes pagaron, quiénes mantienen deuda y cuánto se ha recaudado en cada periodo mensual.')}</p>
          </div>
          <div className="actions">
            <label className="company-pick">{tx('Empresa')}
              <select value={companyId} onChange={(event) => setCompanyOverride(event.target.value)}>
                {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
              </select>
            </label>
            {selectedPeriod ? <button type="button" className="secondary" onClick={() => setExportOpen(true)}>{tx('↓ Exportar periodo')}</button> : null}
            {canManage && selectedPeriod ? (
              <button
                type="button"
                className="secondary"
                disabled={!receiptAccess?.canConfigure}
                title={receiptAccess?.reason ?? undefined}
                onClick={() => setReceiptOpen(true)}
              >
                {tx('✉ Configurar envío')}
              </button>
            ) : null}
            {canManage && !selectedPeriod ? <button type="button" className="secondary" onClick={() => setPeriodOpen(true)}>{tx('＋ Registrar periodo')}</button> : null}
            {canManage && selectedPeriod ? <button type="button" className="primary" onClick={() => { setPaymentObligationId(''); setPaymentOpen(true) }}>{tx('＋ Registrar pago')}</button> : null}
          </div>
        </div>
        {error ? <p className="cob-error">{error}</p> : null}
        {notice ? <p className="cob-notice">{notice}</p> : null}
        {canManage && selectedPeriod && receiptAccess && !receiptAccess.canConfigure && receiptAccess.reason ? <p className="cob-notice">{receiptAccess.reason}</p> : null}

        {!selectedPeriod ? (
          <div>
            <div className="period-head">
              <div>
                <h2>{tx('Periodos de cobranza')}</h2>
                <p>{tx('Selecciona un periodo para consultar los clientes, pagos y saldos correspondientes.')}</p>
              </div>
            </div>
            <div className="period-filterbar">
              <div className="period-search"><span>⌕</span><input type="search" placeholder={tx('Buscar periodo por mes o año (ej. marzo 2025)...')} value={periodQuery} onChange={(event) => { setPeriodQuery(event.target.value); setPeriodPage(1) }} /></div>
              <select className="period-year-filter" aria-label={tx('Filtrar por año')} value={periodYear} onChange={(event) => { setPeriodYear(event.target.value); setPeriodPage(1) }}>
                <option value="">{tx('Todos los años')}</option>
                {years.map((year) => <option key={year} value={year}>{year}</option>)}
              </select>
              <button type="button" className="period-clear" onClick={() => { setPeriodQuery(''); setPeriodYear(''); setPeriodPage(1) }}>{tx('Limpiar')}</button>
            </div>
            <div className="period-cards">
              {visiblePeriods.map((item) => (
                <button key={item.period} type="button" className="period-card" onClick={() => void
  openPeriod(item.period)}>
                  <div className="pc-topline"><span className="pc-month">{capitalize(item.label)}</span><span className="pc-arrow">↗</span></div>
                  <div className="pc-meta">{item.obligationCount} {'obligaciones registradas'}</div>
                  <div className="pc-caption">{tx('Saldo pendiente por cobrar')}</div>
                  <div className="pc-amount">{money(item.currency, item.pendingAmount)}</div>
                  <div className="pc-progress"><span style={{ width: `${item.paidRate}%` }} /></div>
                  <div className="pc-bottom"><span><i className="pc-dot" />{item.pendingCount} pendientes</span><span><i className="pc-dot done" />{item.paidCount} {'con pagos'}</span></div>
                  <div className="pc-footer"><span>{tx('Recaudado:')} <b>{money(item.currency, item.collectedAmount)}</b></span><span>{item.paidRate}{'% cancelado'}</span></div>
                </button>
              ))}
              {visiblePeriods.length === 0 ? <div className="period-empty"><strong>{tx('No se encontraron periodos')}</strong><span>{tx('Registra un periodo o modifica el texto de búsqueda.')}</span></div> : null}
            </div>
            <div className="period-pagination">
              <span>{filteredPeriods.length} {'periodos encontrados'}</span>
              {periodPages > 1 ? (
                <div className="period-page-actions">
                  <button type="button" disabled={periodPage === 1} onClick={() => setPeriodPage((value) => value - 1)}>{tx('‹ Anterior')}</button>
                  <b>{periodPage} / {periodPages}</b>
                  <button type="button" disabled={periodPage === periodPages} onClick={() => setPeriodPage((value) => value + 1)}>{tx('Siguiente ›')}</button>
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <div>
            <div className="periodbar">
              <button type="button" className="back-periods" onClick={() => { setSelectedPeriod(''); setDetail(null); setReceiptOpen(false); setReceiptAccess(null); void
  loadPeriods() }}>{tx('← Volver a periodos')}</button>
              <div className="period-left"><span className="period-label">{tx('PERIODO SELECCIONADO')}</span><strong>{capitalize(detail?.label ?? selectedPeriod)}</strong></div>
              <div className="period-note">{detail?.rows.length ?? 0} {tx('registros · Control mensual')}</div>
            </div>
            {detail ? (
              <>
                <section className="cards">
                  <div className="metric green"><div className="metric-top">{tx('Clientes que pagaron')} <span className="metric-icon">✓</span></div><strong>{detail.metrics.paidClients}</strong><small>{tx('Clientes con pago registrado en el periodo')}</small><div className="split"><span className="paidbar" style={{ width: `${detail.metrics.paidRate}%` }} /><span className="pendingbar" style={{ width: `${100 - detail.metrics.paidRate}%` }} /></div></div>
                  <div className="metric red"><div className="metric-top">{tx('Clientes pendientes')} <span className="metric-icon">◷</span></div><strong>{detail.metrics.pendingClients}</strong><small>{tx('Clientes con saldo pendiente en el periodo')}</small></div>
                  <div className="metric green"><div className="metric-top">{tx('Monto recaudado')} <span className="metric-icon">{'S/'}</span></div><strong>{money(detail.currency, detail.metrics.collected)}</strong><small>{tx('Pagos registrados y aplicados al periodo')}</small></div>
                  <div className="metric amber"><div className="metric-top">{tx('Monto pendiente')} <span className="metric-icon">!</span></div><strong>{money(detail.currency, detail.metrics.pending)}</strong><small>{tx('Saldo por cobrar del periodo seleccionado')}</small></div>
                </section>
                <section className="panel">
                  <div className="panel-head"><div><h2>{tx('Estado de cobranza por cliente')}</h2><p>{tx('Un registro por cliente y periodo, con el importe esperado, pagado y saldo pendiente.')}</p></div><span className="pill pending">{tx('Pendientes:')} {detail.metrics.pendingClients}</span></div>
                  <div className="summary-strip">
                    <div className="sum-item"><label>{tx('Facturación esperada del periodo')}</label><strong>{money(detail.currency, detail.metrics.expected)}</strong></div>
                    <div className="sum-item"><label>{tx('Clientes incluidos')}</label><strong>{detail.metrics.included}</strong></div>
                    <div className="sum-item"><label>{tx('Avance de cobranza')}</label><strong>{detail.metrics.collectionRate}%</strong></div>
                  </div>
                  <div className="filters">
                    <div className="search"><input className="field" placeholder={tx('Buscar cliente, DNI, zona o plan...')} value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} /></div>
                    <select className="field" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }}><option value="">{tx('Todos los estados')}</option><option value="PAGADO">{tx('Pagado')}</option><option value="PENDIENTE">{tx('Pendiente')}</option><option value="OTRO">{tx('Otros estados')}</option></select>
                    <select className="field" value={zoneFilter} onChange={(event) => { setZoneFilter(event.target.value); setPage(1) }}><option value="">{tx('Todas las zonas')}</option>{detail.zones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}</select>
                    <select className="field" value={sortFilter} onChange={(event) => setSortFilter(event.target.value)}><option value="pending">{tx('Pendientes primero')}</option><option value="amount">{tx('Mayor saldo')}</option><option value="name">{tx('Nombre A–Z')}</option></select>
                    <div className="column-picker">
                      <button className="secondary" type="button" onClick={() => setColumnOpen((value) => !value)}>{tx('☷ Columnas')} <span>{visibleCols.length}/{COLUMNS.length}</span></button>
                      {columnOpen ? (
                        <div className="column-menu open">
                          <div className="column-menu-head"><strong>{tx('Columnas visibles')}</strong><button type="button" onClick={() => setVisibleCols(COLUMNS.map((column) => column.id))}>{tx('Restablecer')}</button></div>
                          {COLUMNS.map((column) => (
                            <label key={column.id} className={`column-option${'locked' in column && column.locked ? ' locked' : ''}`}>
                              <input type="checkbox" checked={visibleCols.includes(column.id)} disabled={'locked' in column && column.locked} onChange={() => setVisibleCols((current) => current.includes(column.id) ? current.filter((id) => id !== column.id) : [...current, column.id])} />
                              {tx(column.label)}
                            </label>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <button type="button" className="secondary" onClick={() => { setQuery(''); setStatusFilter(''); setZoneFilter(''); setSortFilter('pending'); setPage(1) }}>{tx('Limpiar')}</button>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead><tr>{COLUMNS.filter((column) => visibleCols.includes(column.id)).map((column) => <th key={column.id}>{tx(column.label).toUpperCase()}</th>)}</tr></thead>
                      <tbody>
                        {visibleRows.map((row) => (
                          <tr key={row.id}>
                            {visibleCols.includes('client') ? <td><button type="button" className="client-link" onClick={() => void
  openAccount(row.customerId)}><span className="client">{row.client}</span><span className="sub">{row.documentType} {row.documentNumber} · {row.code}</span></button></td> : null}
                            {visibleCols.includes('plan') ? <td>{textOrMissing(row.plan)}<div className="sub">{textOrMissing(row.zone)}</div></td> : null}
                            {visibleCols.includes('fee') ? <td className="money">{money(row.currency, row.originalAmount)}</td> : null}
                            {visibleCols.includes('paid') ? <td className="money">{money(row.currency, row.appliedAmount)}</td> : null}
                            {visibleCols.includes('due') ? <td className="money">{money(row.currency, row.balanceAmount)}</td> : null}
                            {visibleCols.includes('paymentDate') ? <td>{row.paymentDate ? row.paymentDate.slice(0, 10) : '—'}</td> : null}
                            {visibleCols.includes('status') ? <td><span className={`pill ${Number(row.balanceAmount) > 0 ? 'pending' : 'paid'}`}>{statusLabel(row.status, row.balanceAmount)}</span></td> : null}
                            {visibleCols.includes('actions') ? <td>{canManage && Number(row.balanceAmount) > 0 && row.status !== 'VOIDED' ? <button type="button" className="mini pay" onClick={() => { setPaymentObligationId(row.id); setPaymentOpen(true) }}>{tx('Registrar pago')}</button> : <button type="button" className="mini" onClick={() => void
  openAccount(row.customerId)}>{tx('Ver ficha')}</button>}{canDelete && row.status !== 'VOIDED' ? <button type="button" className="mini" onClick={() => void
  removeObligation(row)}>{tx('Eliminar')}</button> : null}</td> : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {visibleRows.length === 0 ? <div className="empty">{tx('No hay clientes para los filtros seleccionados.')}</div> : null}
                  </div>
                  <div className="table-foot">
                    <span>{filteredRows.length} clientes</span>
                    <div className="pagination">
                      <button type="button" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>‹</button>
                      <button type="button" className="active">{page}</button>
                      <button type="button" disabled={page === rowPages} onClick={() => setPage((value) => value + 1)}>›</button>
                    </div>
                  </div>
                </section>
              </>
            ) : <p className="cob-notice">{tx('Cargando periodo...')}</p>}
          </div>
        )}
      </section>

      {paymentOpen && companyId ? (
        <CollectionsPaymentModal
          companyId={companyId}
          initialObligationId={paymentObligationId || undefined}
          onClose={() => setPaymentOpen(false)}
          onSaved={async () => {
            setNotice(tx('Pago registrado. Los saldos de cobranza se actualizaron.'))
            if (selectedPeriod) {
              await loadDetail(selectedPeriod)
              await loadReceiptAccess(selectedPeriod)
            }
            await loadPeriods()
          }}
        />
      ) : null}

      {periodOpen ? (
        <PeriodModal
          companyId={companyId}
          companies={companies}
          onClose={() => setPeriodOpen(false)}
          onCreated={async (period) => {
            setPeriodOpen(false)
            setNotice(tx('Periodo generado con las obligaciones de los servicios que tienen tarifa registrada.'))
            await loadPeriods()
            await openPeriod(period)
          }}
        />
      ) : null}

      {exportOpen && detail ? (
        <CollectionsExportCenter
          detail={detail}
          rows={filteredRows}
          companyName={companies.find((company) => company.companyId === companyId)?.legalName ?? ''}
          companyId={companyId}
          onClose={() => setExportOpen(false)}
        />
      ) : null}

      {receiptOpen && companyId && selectedPeriod ? (
        <ReceiptSendModal
          companies={companies.filter((company) => company.companyId === companyId)}
          initialCompanyId={companyId}
          period={selectedPeriod}
          periodLabel={detail?.label ?? selectedPeriod}
          onClose={() => setReceiptOpen(false)}
        />
      ) : null}
      {dialog}

      {account ? (
        <div className="cob-drawer-bg" onClick={() => setAccount(null)}>
          <aside className="cob-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="drawer-head"><div><div className="eyebrow">{tx('FICHA DE COBRANZA')}</div><h2>{account.customer.displayName}</h2></div><button type="button" className="close" onClick={() => setAccount(null)}>×</button></div>
            <div className="drawer-body">
              <div className="client-hero"><div className="client-hero-avatar">{account.customer.initials}</div><div><div className="client-hero-name">{account.customer.displayName}</div><div className="client-hero-meta">{account.customer.documentType} {account.customer.documentNumber} · {account.customer.code}</div></div></div>
              <div className="account-grid detail-grid">
                <div className="detail"><label>{tx('Deuda acumulada')}</label><strong className="amount-danger">{money('PEN', account.totalDue)}</strong></div>
                <div className="detail"><label>{tx('Total recaudado')}</label><strong className="amount-success">{money('PEN', account.totalPaid)}</strong></div>
              </div>
              <div className="drawer-section-title">{tx('Información del servicio')}</div>
              <div className="info-panel">
                <div className="info-line"><span>{tx('Servicio contratado')}</span><strong>{textOrMissing(account.service.serviceName)}</strong></div>
                <div className="info-line"><span>{tx('Plan comercial')}</span><strong>{textOrMissing(account.service.planName)}</strong></div>
                <div className="info-line"><span>{tx('Zona / nodo')}</span><strong>{textOrMissing(account.service.zone ?? account.service.nodeName ?? account.customer.zone)}</strong></div>
                <div className="info-line"><span>{tx('Dirección de instalación')}</span><strong>{textOrMissing(account.address)}</strong></div>
                <div className="info-line"><span>{tx('Estado')}</span><strong>{textOrMissing(account.service.status)}</strong></div>
              </div>
              <div className="drawer-section-title">{tx('Equipos e instalación')}</div>
              <div className="info-panel equipment-panel"><div className="equipment-icon">⌁</div><div><strong>{tx('Equipamiento asociado')}</strong><p>{account.service.equipment.length ? account.service.equipment.join(', ') : tx('No registrado')}</p></div></div>
              {account.location ? <a className="location-link" href={account.location} target="_blank" rel="noopener noreferrer">{tx('Ver ubicación de instalación ↗')}</a> : null}
              <div className="drawer-section-title history-heading"><div><strong>{tx('Historial de periodos')}</strong><small>{account.history.length} {tx('obligaciones registradas · Más reciente primero')}</small></div><span className="history-total">{tx('Saldo')} {money('PEN', account.totalDue)}</span></div>
              <div className="history-list">
                {account.history.map((item) => (
                  <div key={item.id} className="history-row">
                    <span className={`history-marker${Number(item.balanceAmount) <= 0 ? ' is-paid' : ''}`} />
                    <div className="history-main">
                      <div className="history-top"><strong>{capitalize(item.periodLabel)}</strong><span className={`status ${Number(item.balanceAmount) <= 0 ? 'paid' : 'pending'}`}>{statusLabel(item.status, item.balanceAmount)}</span></div>
                      <div className="history-values"><span>{tx('Importe')}<b>{money(item.currency, item.originalAmount)}</b></span><span>{tx('Pagado')}<b>{money(item.currency, item.appliedAmount)}</b></span><span>{tx('Saldo')}<b>{money(item.currency, item.balanceAmount)}</b></span></div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="drawer-section-title">{tx('Último movimiento registrado')}</div>
              <div className="info-panel">
                <div className="info-line"><span>{tx('Fecha de pago')}</span><strong>{account.lastPayment?.paidOn ? account.lastPayment.paidOn.slice(0, 10) : tx('No registrado')}</strong></div>
                <div className="info-line"><span>{tx('Medio de pago')}</span><strong>{textOrMissing(account.lastPayment?.method)}</strong></div>
                <div className="info-line"><span>{tx('Observación')}</span><strong>{textOrMissing(account.lastPayment?.observations)}</strong></div>
              </div>
            </div>
          </aside>
        </div>
      ) : null}
    </Workspace>
  )
}

function PeriodModal({
  companyId,
  companies,
  onClose,
  onCreated,
}: {
  companyId: string
  companies: Array<{ companyId: string; legalName: string }>
  onClose: () => void
  onCreated: (period: string) => Promise<void>
}) {
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const [period, setPeriod] = useState('')
  const [company, setCompany] = useState(companyId)
  const [dueOn, setDueOn] = useState('')
  const [scope, setScope] = useState('active')
  const [tariff, setTariff] = useState('current')
  const [suspended, setSuspended] = useState('exclude')
  const [notes, setNotes] = useState('')
  const [preview, setPreview] = useState<PeriodPreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!company) return
    const params = new URLSearchParams({ companyId: company, scope, tariff, suspended })
    if (period) params.set('period', period)
    void
  apiClient.getJson(`/api/v1/collections/period-preview?${params.toString()}`).then((body) => {
      if (isPreview(body)) setPreview(body)
    }).catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : tx('No se pudo calcular el resumen previo.')))
  }, [company, period, scope, tariff, suspended])

  async function create() {
    setError(null)
    if (!period) { setError(tx('Selecciona el mes y año del periodo.')); return }
    if (!dueOn) { setError(tx('Define la fecha límite de pago.')); return }
    setSaving(true)
    try {
      await apiClient.postJson('/api/v1/collections/periods', { companyId: company, period, dueOn, scope, tariff, suspended, observations: notes || undefined })
      await onCreated(period)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo generar el periodo.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="cob-modal-bg">
      <div className="cob-modal">
        <div className="modal-head"><div><div className="eyebrow">{tx('NUEVO PERIODO DE COBRANZA')}</div><h2>{tx('Registrar periodo')}</h2></div><button type="button" className="close" onClick={onClose}>×</button></div>
        <div className="modal-body">
          {error ? <p className="cob-error">{error}</p> : null}
          <div className="period-form-intro"><span className="period-form-icon">▦</span><div><strong>{tx('Configuración del periodo mensual')}</strong><p>{tx('Define el mes que se va a cobrar y las reglas para generar las obligaciones de los clientes.')}</p></div></div>
          <div className="form-grid">
            <div className="form-section">{tx('01 · PERIODO Y EMPRESA')}</div>
            <div className="form-group"><label>{tx('Mes y año del periodo *')}</label><input className="field" type="month" value={period} onChange={(event) => setPeriod(event.target.value)} /></div>
            <div className="form-group"><label>{tx('Empresa responsable *')}</label><select className="field" value={company} onChange={(event) => setCompany(event.target.value)}>{companies.map((item) => <option key={item.companyId} value={item.companyId}>{item.legalName}</option>)}</select></div>
            <div className="form-group"><label>{tx('Fecha de generación')}</label><input className="field" type="date" value={today} readOnly /></div>
            <div className="form-group"><label>{tx('Fecha límite de pago *')}</label><input className="field" type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} /></div>
            <div className="form-section">{tx('02 · CRITERIOS DE GENERACIÓN')}</div>
            <div className="form-group"><label>{tx('Clientes que se incluirán *')}</label><select className="field" value={scope} onChange={(event) => setScope(event.target.value)}><option value="active">{tx('Clientes con servicio activo')}</option><option value="all">{tx('Todos los clientes con tarifa registrada')}</option></select></div>
            <div className="form-group"><label>{tx('Tarifa aplicada *')}</label><select className="field" value={tariff} onChange={(event) => setTariff(event.target.value)}><option value="current">{tx('Tarifa vigente de cada servicio')}</option><option value="last">{tx('Última tarifa registrada')}</option></select></div>
            <div className="form-group"><label>{tx('Tratamiento de clientes suspendidos')}</label><select className="field" value={suspended} onChange={(event) => setSuspended(event.target.value)}><option value="exclude">{tx('Excluir del periodo')}</option><option value="include">{tx('Incluir si tienen cargo vigente')}</option></select></div>
            <div className="form-section">{tx('03 · RESUMEN PREVIO')}</div>
            <div className="period-preview full">
              <div><span>{tx('Clientes a incluir')}</span><strong>{preview?.included ?? '—'}</strong></div>
              <div><span>{tx('Monto referencial')}</span><strong>{preview ? money(preview.currency, preview.amount) : '—'}</strong></div>
              <div><span>{tx('Registros duplicados')}</span><strong>{preview?.duplicates ?? 0}</strong></div>
            </div>
            {preview && preview.skippedWithoutTariff > 0 ? <p className="form-group full form-hint">{preview.skippedWithoutTariff} {tx('servicios no se incluirán porque no tienen tarifa registrada.')}</p> : null}
            <div className="form-group full"><label>{tx('Observaciones del periodo')}</label><textarea className="field" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={tx('Instrucciones o consideraciones para este periodo...')} /></div>
          </div>
        </div>
        <div className="modal-foot"><button type="button" className="secondary" onClick={onClose}>{tx('Cancelar')}</button><button type="button" className="primary" disabled={saving} onClick={() => void
  create()}>{saving ? 'Generando...' : tx('Generar periodo')}</button></div>
      </div>
    </div>
  )
}

function money(currency: string, amount: string) {
  const value = Number(amount)
  const formatted = Number.isFinite(value) ? value.toFixed(2) : '0.00'
  return currency === 'USD' ? tx('US$ {v0}', { v0: formatted }) : tx('S/ {v0}', { v0: formatted })
}
function textOrMissing(value: string | null | undefined) { return value?.trim() ? value : tx('No registrado') }
function capitalize(value: string) { return value ? value.charAt(0).toUpperCase() + value.slice(1) : value }
function statusLabel(status: string, balance: string) {
  if (status === 'VOIDED')
  return tx('Anulado')
  if (status === 'PAID' || Number(balance) <= 0)
  return tx('Pagado')
  if (status === 'PARTIAL')
  return tx('Pago parcial')
  return tx('Pendiente')
}
function isPeriodCard(value: unknown): value is PeriodCard { return typeof value === 'object' && value !== null && 'period' in value && 'pendingAmount' in value }
function isPeriodDetail(value: unknown): value is PeriodDetail { return typeof value === 'object' && value !== null && 'rows' in value && 'metrics' in value }
function isPreview(value: unknown): value is PeriodPreview { return typeof value === 'object' && value !== null && 'included' in value && 'amount' in value }
function isAccount(value: unknown): value is ClientAccount { return typeof value === 'object' && value !== null && 'customer' in value && 'history' in value }

