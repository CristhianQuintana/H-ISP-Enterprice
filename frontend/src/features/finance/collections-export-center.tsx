import { useMemo, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import type { PeriodDetail, PeriodRow } from './collections-page.tsx'
import './collections-export-center.css'
import { tx } from '../../shared/i18n/i18n.tsx'

type Mode = 'table' | 'receipts'
type Scope = 'individual' | 'group'
type TableFormat = 'xlsx' | 'csv'

export function CollectionsExportCenter({
  detail,
  rows,
  companyName,
  companyId,
  onClose,
}: {
  detail: PeriodDetail
  rows: PeriodRow[]
  companyName: string
  companyId: string
  onClose: () => void
}) {
  const [mode, setMode] = useState<Mode>('table')
  const [scope, setScope] = useState<Scope>('individual')
  const [format, setFormat] = useState<TableFormat>('xlsx')
  const [query, setQuery] = useState('')
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [address, setAddress] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle)
  return rows
    return rows.filter((row) => `${row.client} ${row.documentNumber} ${row.code} ${row.plan ?? ''} ${row.zone ?? ''}`.toLowerCase().includes(needle))
  }, [query, rows])

  const chosen = rows.find((row) => row.id === chosenId) ?? null

  async function selectClient(row: PeriodRow) {
    setChosenId(row.id)
    setAddress(null)
    try {
      const body = await apiClient.getJson(`/api/v1/collections/customers/${row.customerId}/account?companyId=${companyId}`)
      if (body && typeof body === 'object' && 'address' in body && typeof (body as { address?: unknown }).address === 'string') {
        setAddress((body as { address: string }).address)
      }
    } catch {
      setAddress(null)
    }
  }

  function exportTable() {
    const cols = ['Cliente', tx('Código'), 'Documento', 'Plan', 'Zona', 'Periodo', 'Importe', 'Pagado', 'Saldo', 'Estado', tx('Fecha de pago'), 'Medio']
    const data = rows.map((row) => [row.client, row.code, `${row.documentType} ${row.documentNumber}`, row.plan ?? '', row.zone ?? '', detail.period, row.originalAmount, row.appliedAmount, row.balanceAmount, statusLabel(row.status, row.balanceAmount), row.paymentDate ?? '', row.method ?? ''])
    if (format === 'csv') {
      downloadBlob(new Blob([`\ufeff${[cols, ...data].map((line) => line.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(';')).join('\r\n')}`], { type: 'text/csv;charset="utf-8' }), `cobranza-${detail.period}.csv`)
      return
    }
    const html = `<table><thead><tr>${cols.map((col) => `<th>${escapeHtml(col)}</th>`).join('')}</tr></thead><tbody>${data.map((line) => `<tr>${line.map((value) => `<td>${escapeHtml(String(value))}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    downloadBlob(new Blob([`\ufeff${html}`], { type: 'application/vnd.ms-excel' }), `cobranza-${detail.period}.xls`)
  }

  async function exportIndividual(kind: 'pdf' | 'word') {
    if (!chosen) {
      setError(tx('Busca y selecciona un cliente.'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const receipt = receiptModel(chosen, detail, companyName, address)
      if (kind === 'word') downloadBlob(new Blob([receiptHtml(receipt)], { type: 'application/msword' }), tx('Recibo_{v0}.doc', { v0: chosen.code }))
      else downloadBlob(pdfBlob(receipt), tx('Recibo_{v0}.pdf', { v0: chosen.code }))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tx('No se pudo generar el recibo.'))
    } finally {
      setBusy(false)
    }
  }

  async function exportGroup() {
    const chosenRows = rows.filter((row) => selected.has(row.id))
    if (!chosenRows.length) {
      setError(tx('Selecciona al menos un cliente.'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const files = chosenRows.map((row) => ({ name: tx('Recibo_{v0}.pdf', { v0: row.code }), data: pdfBytes(receiptModel(row, detail, companyName, null)) }))
      downloadBlob(zipStore(files), tx('Recibos_Cobranza_{v0}.zip', { v0: detail.period }))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tx('No se pudo generar el archivo ZIP.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="cobranza-export-overlay" onClick={onClose}>
      <div className="cobranza-export-modal" role="dialog" aria-modal="true" aria-labelledby="cobranza-export-title" onClick={(event) => event.stopPropagation()}>
        <div className="cobranza-export-head">
          <div>
            <small>{tx('COBRANZA · CENTRO DE EXPORTACIÓN')}</small>
            <h2 id="cobranza-export-title">{tx('¿Qué información deseas exportar?')}</h2>
            <p>{tx('Selecciona el tipo de salida para el periodo activo.')}</p>
          </div>
          <button type="button" className="cobranza-export-close" aria-label={tx('Cerrar')} onClick={onClose}>×</button>
        </div>
        <div className="cobranza-export-body">
          {error ? <p className="cobranza-export-empty" role="alert">{error}</p> : null}
          <div className="cobranza-export-options">
            <Choice selected={mode === 'table'} eyebrow="REPORTE FINANCIERO" title={tx('Listado de cobranza')} description="Exporta los registros del periodo en Excel o CSV, respetando los filtros aplicados." formats="EXCEL · CSV" icon="table" onClick={() => setMode('table')} />
            <Choice selected={mode === 'receipts'} eyebrow="DOCUMENTOS DE COBRANZA" title={tx('Recibos de pago')} description="Genera recibos individuales en PDF o Word, o descarga varios recibos PDF en un ZIP." formats="PDF · WORD · ZIP" icon="receipt" onClick={() => setMode('receipts')} />
          </div>

          {mode === 'table' ? (
            <section className="cobranza-export-panel">
              <div className="cobranza-export-step"><span className="cobranza-export-step__num">01</span><div><b>{tx('Filtros del listado de cobranza')}</b><small>{tx('Define qué registros del periodo se incluirán en el archivo.')}</small></div></div>
              <div className="cobranza-export-toolbar">
                <span>{rows.length} {'registros con los filtros actuales del periodo'}</span>
                <label>{tx('Formato')}
                  <select value={format} onChange={(event) => setFormat(event.target.value as TableFormat)}>
                    <option value="xlsx">{tx('Excel (.xls)')}</option>
                    <option value="csv">{tx('CSV (.csv)')}</option>
                  </select>
                </label>
              </div>
              <div style={{ overflow: 'auto' }}>
                <table className="cobranza-export-table">
                  <thead><tr><th>{'CLIENTE'}</th><th>{tx('CÓDIGO')}</th><th>PLAN</th><th>ZONA</th><th>{'IMPORTE'}</th><th>{'PAGADO'}</th><th>SALDO</th><th>{'ESTADO'}</th></tr></thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id}><td>{row.client}</td><td>{row.code}</td><td>{row.plan || '—'}</td><td>{row.zone || '—'}</td><td>{row.originalAmount}</td><td>{row.appliedAmount}</td><td>{row.balanceAmount}</td><td>{statusLabel(row.status, row.balanceAmount)}</td></tr>
                    ))}
                  </tbody>
                </table>
                {rows.length === 0 ? <div className="cobranza-export-empty">{tx('No hay registros para exportar.')}</div> : null}
              </div>
              <div className="cobranza-export-actions">
                <button type="button" className="cobranza-export-btn primary" disabled={rows.length === 0} onClick={exportTable}>{tx('↓ Exportar listado filtrado')}</button>
              </div>
            </section>
          ) : (
            <section>
              <div className="cobranza-export-step"><span className="cobranza-export-step__num">01</span><div><b>{tx('Modalidad de recibos')}</b><small>{tx('Selecciona un recibo individual o una exportación en bloque.')}</small></div></div>
              <div className="cobranza-export-options">
                <Choice selected={scope === 'individual'} eyebrow="UN CLIENTE" title={tx('Recibo individual')} description="Busca y selecciona un cliente. Revisa el recibo completado en tiempo real antes de exportarlo." formats="VISTA PREVIA · PDF / WORD" icon="single" onClick={() => setScope('individual')} />
                <Choice selected={scope === 'group'} eyebrow="MÚLTIPLES CLIENTES" title={tx('Recibos en bloque')} description="Filtra y selecciona algunos o todos los clientes. Descarga un ZIP con un PDF por recibo." formats="SELECCIÓN MÚLTIPLE · ZIP" icon="batch" onClick={() => setScope('group')} />
              </div>

              {scope === 'individual' ? (
                <div className="cobranza-export-preview">
                  <div className="cobranza-export-paper">
                    {chosen ? <ReceiptPreview receipt={receiptModel(chosen, detail, companyName, address)} /> : <div className="cobranza-export-empty">{tx('Busca y selecciona un cliente para ver el recibo.')}</div>}
                  </div>
                  <aside className="cobranza-export-side">
                    <input className="cobranza-export-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tx('Buscar cliente, documento o código')} />
                    <div className="cobranza-export-list">
                      {visible.map((row) => (
                        <button type="button" key={row.id} className={`cobranza-export-row${chosenId === row.id ? ' is-active' : ''}`} onClick={() => void
  selectClient(row)}>
                          <span><b>{row.client}</b><div>{row.documentType} {row.documentNumber} · {row.code}</div></span>
                        </button>
                      ))}
                      {visible.length === 0 ? <div className="cobranza-export-empty">{tx('Sin coincidencias.')}</div> : null}
                    </div>
                    <div className="cobranza-export-actions">
                      <button type="button" className="cobranza-export-btn primary" disabled={!chosen || busy} onClick={() => void
  exportIndividual('pdf')}>{tx('↓ Exportar PDF')}</button>
                      <button type="button" className="cobranza-export-btn" disabled={!chosen || busy} onClick={() => void
  exportIndividual('word')}>{tx('↓ Descargar Word (.doc)')}</button>
                    </div>
                  </aside>
                </div>
              ) : (
                <section className="cobranza-export-panel">
                  <div className="cobranza-export-toolbar">
                    <input className="cobranza-export-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tx('Filtrar clientes')} />
                    <div className="cobranza-export-actions">
                      <button type="button" className="cobranza-export-btn" onClick={() => setSelected(new Set(visible.map((row) => row.id)))}>{tx('Seleccionar visibles')}</button>
                      <button type="button" className="cobranza-export-btn" onClick={() => setSelected(new Set())}>{tx('Limpiar selección')}</button>
                    </div>
                  </div>
                  <div className="cobranza-export-list">
                    {visible.map((row) => (
                      <label key={row.id} className="cobranza-export-row">
                        <input type="checkbox" checked={selected.has(row.id)} onChange={() => setSelected((current) => { const next = new Set(current); if (next.has(row.id)) next.delete(row.id); else next.add(row.id); return next })} />
                        <span><b>{row.client}</b><div>{row.code} · {statusLabel(row.status, row.balanceAmount)}</div></span>
                      </label>
                    ))}
                  </div>
                  <div className="cobranza-export-actions">
                    <button type="button" className="cobranza-export-btn primary" disabled={selected.size === 0 || busy} onClick={() => void
  exportGroup()}>{tx('↓ Descargar ZIP de recibos')}</button>
                  </div>
                </section>
              )}
            </section>
          )}
        </div>
        <div className="cobranza-export-foot">
          <button type="button" className="cobranza-export-btn" onClick={onClose}>{tx('Cerrar')}</button>
        </div>
      </div>
    </div>
  )
}

function Choice({ selected, eyebrow, title, description, formats, icon, onClick }: { selected: boolean; eyebrow: string; title: string; description: string; formats: string; icon: 'table' | 'receipt' | 'single' | 'batch'; onClick: () => void }) {
  return (
    <button type="button" className={`cobranza-export-choice${selected ? ' is-selected' : ''}`} aria-pressed={selected} onClick={onClick}>
      <span className={`cobranza-export-choice__icon${icon === 'receipt' ? ' is-receipt' : icon === 'single' ? ' is-single' : icon === 'batch' ? ' is-batch' : ''}`} aria-hidden="true">
        {icon === 'table' ? <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M9 9v11m6-11v11" /></svg> : null}
        {icon === 'receipt' ? <svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></svg> : null}
        {icon === 'single' ? <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3" /><path d="M5 20a7 7 0 0 1 14 0M18 4h3v5" /></svg> : null}
        {icon === 'batch' ? <svg viewBox="0 0 24 24"><rect x="4" y="4" width="12" height="15" rx="2" /><path d="M8 8h4M8 12h4M8 16h2M18 8h2v12H8" /></svg> : null}
      </span>
      <span className="cobranza-export-choice__copy">
        <em className="cobranza-export-choice__eyebrow">{eyebrow}</em>
        <b className="cobranza-export-choice__title">{title}</b>
        <small className="cobranza-export-choice__description">{description}</small>
        <strong className="cobranza-export-choice__formats">{formats}</strong>
      </span>
      <span className="cobranza-export-choice__arrow" aria-hidden="true">↗</span>
    </button>
  )
}

interface ReceiptModel {
  companyName: string
  periodLabel: string
  client: string
  code: string
  document: string
  address: string
  zone: string
  plan: string
  amount: string
  paid: string
  balance: string
  status: string
  paymentDate: string
  method: string
}

function ReceiptPreview({ receipt }: { receipt: ReceiptModel }) {
  return (
    <>
      <h3>{tx('RECIBO DE PAGO')}</h3>
      <p><b>{receipt.companyName || tx('Empresa')}</b></p>
      <p>{tx('Periodo:')} {receipt.periodLabel}</p>
      <p>{tx('Cliente:')} {receipt.client}</p>
      <p>{tx('Código:')} {receipt.code}</p>
      <p>{tx('Documento:')} {receipt.document}</p>
      <p>{tx('Dirección:')} {receipt.address}</p>
      <p>{tx('Zona:')} {receipt.zone}</p>
      <p>{tx('Plan:')} {receipt.plan}</p>
      <p>{tx('Importe:')} {receipt.amount}</p>
      <p>{tx('Pagado:')} {receipt.paid}</p>
      <p>{tx('Saldo:')} {receipt.balance}</p>
      <p>{tx('Estado:')} {receipt.status}</p>
      <p>{tx('Fecha de pago:')} {receipt.paymentDate}</p>
      <p>{tx('Medio:')} {receipt.method}</p>
    </>
  )
}

function receiptModel(row: PeriodRow, detail: PeriodDetail, companyName: string, address: string | null): ReceiptModel {
  return {
    companyName,
    periodLabel: detail.label || detail.period,
    client: row.client,
    code: row.code,
    document: `${row.documentType} ${row.documentNumber}`,
    address: address?.trim() || tx('No registrado'),
    zone: row.zone || tx('No registrado'),
    plan: row.plan || row.serviceName || tx('No registrado'),
    amount: money(row.currency, row.originalAmount),
    paid: money(row.currency, row.appliedAmount),
    balance: money(row.currency, row.balanceAmount),
    status: statusLabel(row.status, row.balanceAmount),
    paymentDate: row.paymentDate ? row.paymentDate.slice(0, 10) : tx('No registrado'),
    method: row.method || tx('No registrado'),
  }
}

function receiptHtml(receipt: ReceiptModel) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Recibo ${escapeHtml(receipt.code)}</title></head><body><h1>RECIBO DE PAGO</h1><p>${escapeHtml(receipt.companyName)}</p><p>Periodo: ${escapeHtml(receipt.periodLabel)}</p><p>Cliente: ${escapeHtml(receipt.client)}</p><p>Código: ${escapeHtml(receipt.code)}</p><p>Documento: ${escapeHtml(receipt.document)}</p><p>Dirección: ${escapeHtml(receipt.address)}</p><p>Zona: ${escapeHtml(receipt.zone)}</p><p>Plan: ${escapeHtml(receipt.plan)}</p><p>Importe: ${escapeHtml(receipt.amount)}</p><p>Pagado: ${escapeHtml(receipt.paid)}</p><p>Saldo: ${escapeHtml(receipt.balance)}</p><p>Estado: ${escapeHtml(receipt.status)}</p><p>Fecha de pago: ${escapeHtml(receipt.paymentDate)}</p><p>Medio: ${escapeHtml(receipt.method)}</p></body></html>`
}

function pdfBlob(receipt: ReceiptModel) {
  return new Blob([pdfBytes(receipt)], { type: 'application/pdf' })
}

function pdfBytes(receipt: ReceiptModel) {
  const lines = [
    tx('RECIBO DE PAGO'),
    receipt.companyName,
    tx('Periodo: {v0}', { v0: receipt.periodLabel }),
    tx('Cliente: {v0}', { v0: receipt.client }),
    tx('Codigo: {v0}', { v0: receipt.code }),
    tx('Documento: {v0}', { v0: receipt.document }),
    tx('Direccion: {v0}', { v0: receipt.address }),
    tx('Zona: {v0}', { v0: receipt.zone }),
    tx('Plan: {v0}', { v0: receipt.plan }),
    tx('Importe: {v0}', { v0: receipt.amount }),
    tx('Pagado: {v0}', { v0: receipt.paid }),
    tx('Saldo: {v0}', { v0: receipt.balance }),
    tx('Estado: {v0}', { v0: receipt.status }),
    tx('Fecha de pago: {v0}', { v0: receipt.paymentDate }),
    tx('Medio: {v0}', { v0: receipt.method }),
  ].map(pdfSafe)
  const content = ['BT', '/F1 12 Tf', '50 760 Td', ...lines.flatMap((line, index) => index === 0 ? [`(${line}) Tj`] : ['0 -18 Td', `(${line}) Tj`]), 'ET'].join('\n')
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ]
  let offset = 9
  const offsets = [0]
  let body = '%PDF-1.4\n'
  for (const object of objects) {
    offsets.push(offset)
    body += object
    offset += object.length
  }
  const xref = `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((value) => `${String(value).padStart(10, '0')} 00000 n `).join('\n')}\n`
  const trailer = `trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF`
  return new TextEncoder().encode(body + xref + trailer)
}

function zipStore(files: Array<{ name: string; data: Uint8Array }>) {
  const encoder = new TextEncoder()
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0
  for (const file of files) {
    const name = encoder.encode(file.name)
    const crc = crc32(file.data)
    const local = new Uint8Array(30 + name.length + file.data.length)
    const view = new DataView(local.buffer)
    view.setUint32(0, 0x04034b50, true)
    view.setUint16(8, 0, true)
    view.setUint32(14, crc, true)
    view.setUint32(18, file.data.length, true)
    view.setUint32(22, file.data.length, true)
    view.setUint16(26, name.length, true)
    local.set(name, 30)
    local.set(file.data, 30 + name.length)
    const central = new Uint8Array(46 + name.length)
    const centralView = new DataView(central.buffer)
    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint16(10, 0, true)
    centralView.setUint32(16, crc, true)
    centralView.setUint32(20, file.data.length, true)
    centralView.setUint32(24, file.data.length, true)
    centralView.setUint16(28, name.length, true)
    centralView.setUint32(42, offset, true)
    central.set(name, 46)
    locals.push(local)
    centrals.push(central)
    offset += local.length
  }
  const centralSize = centrals.reduce((sum, item) => sum + item.length, 0)
  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)
  endView.setUint32(0, 0x06054b50, true)
  endView.setUint16(8, files.length, true)
  endView.setUint16(10, files.length, true)
  endView.setUint32(12, centralSize, true)
  endView.setUint32(16, offset, true)
  const total = offset + centralSize + end.length
  const out = new Uint8Array(total)
  let cursor = 0
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, cursor)
    cursor += part.length
  }
  return new Blob([out], { type: 'application/zip' })
}

function crc32(data: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of data) {
    crc ^= byte
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

function money(currency: string, amount: string) {
  const value = Number(amount)
  const formatted = Number.isFinite(value) ? value.toFixed(2) : '0.00'
  return currency === 'USD' ? tx('US$ {v0}', { v0: formatted }) : tx('S/ {v0}', { v0: formatted })
}

function statusLabel(status: string, balance: string) {
  if (status === 'VOIDED')
  return tx('Anulado')
  if (status === 'PAID' || Number(balance) <= 0)
  return tx('Pagado')
  if (status === 'PARTIAL')
  return tx('Pago parcial')
  return tx('Pendiente')
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function pdfSafe(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[()\\]/g, ' ')
}
