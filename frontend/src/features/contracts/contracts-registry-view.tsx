import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import {
  DOCUMENT_TYPE_OPTIONS,
  STATUS_OPTIONS,
  formatDate,
  initials,
  type ContractRow,
  type ContractStatus,
  type ContractSummary,
  type DocumentType,
} from './types.ts'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import { tx } from '../../shared/i18n/i18n.tsx'

type ColumnKey =
  | 'company'
  | 'documentType'
  | 'counterparty'
  | 'object'
  | 'serviceOrder'
  | 'start'
  | 'expiration'
  | 'owner'
  | 'amount'
  | 'status'

const DEFAULT_COLUMNS: Record<ColumnKey, boolean> = {
  company: true,
  documentType: true,
  counterparty: false,
  object: false,
  serviceOrder: true,
  start: true,
  expiration: true,
  owner: false,
  amount: false,
  status: true,
}

const COLUMN_LABELS: Array<[ColumnKey, string]> = [
  ['company', 'Empresa prestadora'],
  ['documentType', 'Tipo documental'],
  ['counterparty', 'Cliente / contraparte'],
  ['object', 'Objeto / servicio'],
  ['serviceOrder', 'Orden de servicio'],
  ['start', 'Inicio de vigencia'],
  ['expiration', 'Vencimiento'],
  ['owner', 'Responsable interno'],
  ['amount', 'Importe referencial'],
  ['status', 'Situación'],
]

const BLANK = {
  companyId: '',
  contractNumber: '',
  registrationDate: new Date().toISOString().slice(0, 10),
  documentType: 'CONTRACT' as DocumentType,
  serviceOrderNumber: '',
  status: 'ACTIVE' as ContractStatus,
  counterpartyName: '',
  objectDescription: '',
  amount: '',
  currency: 'PEN',
  internalOwnerLabel: '',
  effectiveStartDate: '',
  expirationDate: '',
  documentReferences: '',
  internalNotes: '',
}

const ALLOWED_FILE_EXT = ['.pdf', '.doc', '.docx', '.xls', '.xlsx']
const MAX_CONTRACT_FILES = 3

interface PendingFile {
  key: string
  file: File
}

interface StoredFile {
  id: string
  originalName: string
  mimeType: string
  sizeBytes: number
  createdAt: string
}

interface Props {
  companies: Array<{ companyId: string; legalName: string; tradeName?: string | null }>
  canManage: boolean
  tabs: ReactNode
}

export function ContractsRegistryView({ companies, canManage, tabs }: Props) {
  const navigate = useNavigate()
  const { ask, dialog } = useConfirmDialog()
  const [companyFilter, setCompanyFilter] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [documentType, setDocumentType] = useState('')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<ContractRow[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [summary, setSummary] = useState<ContractSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [columns, setColumns] = useState(DEFAULT_COLUMNS)
  const [columnMenu, setColumnMenu] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(BLANK)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [storedFiles, setStoredFiles] = useState<StoredFile[]>([])
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([])
  const [removedFileIds, setRemovedFileIds] = useState<string[]>([])
  const fileInput = useRef<HTMLInputElement | null>(null)
  const columnPickerRef = useRef<HTMLDivElement | null>(null)
  const [selected, setSelected] = useState<ContractRow | null>(null)

  const queryString = useMemo(() => {
    const params = new URLSearchParams()
    if (companyFilter) params.set('companyId', companyFilter)
    if (q.trim()) params.set('q', q.trim())
    if (status) params.set('status', status)
    if (documentType) params.set('documentType', documentType)
    params.set('page', String(page))
    params.set('pageSize', '20')
    return params.toString()
  }, [companyFilter, q, status, documentType, page])

  async function removeContract(row: ContractRow) {
    if (!(await ask({ title: tx('Eliminar contrato'), body: tx('El contrato dejará de mostrarse en el registro. El historial se conservará.'), record: `${row.contractNumber} — ${row.counterpartyName || row.objectDescription || tx('Contrato')}`, confirmLabel: tx('Eliminar'), tone: 'danger' }))) return
    try {
      await apiClient.deleteJson(`/api/v1/commercial-contracts/${row.id}`)
      setSelected(null)
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo eliminar el contrato.'))
    }
  }

  async function reload() {
    setLoading(true)
    setError(null)
    try {
      const [listBody, summaryBody] = await Promise.all([
        apiClient.getJson(`/api/v1/commercial-contracts?${queryString}`),
        apiClient.getJson(`/api/v1/commercial-contracts/summary${companyFilter ? `?companyId=${companyFilter}` : ''}`),
      ])
      if (listBody && typeof listBody === 'object' && Array.isArray((listBody as { items?: unknown }).items)) {
        const body = listBody as { items: ContractRow[]; pagination: { total: number; totalPages: number } }
        setRows(body.items)
        setTotal(body.pagination.total)
        setTotalPages(body.pagination.totalPages)
      }
      if (summaryBody && typeof summaryBody === 'object' && 'kpis' in summaryBody) {
        setSummary(summaryBody as ContractSummary)
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudieron cargar los contratos.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void
  reload()
  }, [queryString])

  useEffect(() => {
    if (!columnMenu) return
    function close(event: Event) {
      const target = event.target
      if (!(target instanceof Node) || !columnPickerRef.current?.contains(target)) setColumnMenu(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [columnMenu])

  function clearFilters() {
    setQ('')
    setStatus('')
    setDocumentType('')
    setCompanyFilter('')
    setPage(1)
  }

  function openCreate() {
    setEditingId(null)
    setStoredFiles([])
    setPendingFiles([])
    setRemovedFileIds([])
    setFieldErrors({})
    setFormOpen(true)
  }

  function openEdit(row: ContractRow) {
    setEditingId(row.id)
    setForm({
      companyId: row.companyId,
      contractNumber: row.contractNumber,
      registrationDate: row.registrationDate,
      documentType: row.documentType,
      serviceOrderNumber: row.serviceOrderNumber ?? '',
      status: row.status,
      counterpartyName: row.counterpartyName ?? '',
      objectDescription: row.objectDescription ?? '',
      amount: row.amount ?? '',
      currency: row.currency ?? 'PEN',
      internalOwnerLabel: row.internalOwnerLabel ?? '',
      effectiveStartDate: row.effectiveStartDate ?? '',
      expirationDate: row.expirationDate ?? '',
      documentReferences: row.documentReferences ?? '',
      internalNotes: row.internalNotes ?? '',
    })
    setStoredFiles(row.files ?? [])
    setPendingFiles([])
    setRemovedFileIds([])
    setFieldErrors({})
    setFormOpen(true)
    setSelected(null)
  }

  function addFiles(list: FileList | null) {
    if (!list) return
    const next = [...pendingFiles]
    const kept = storedFiles.filter((file) => !removedFileIds.includes(file.id)).length
    for (const file of Array.from(list)) {
      const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
      if (!ALLOWED_FILE_EXT.includes(ext)) {
        setFieldErrors((current) => ({ ...current, files: 'Solo se permiten archivos PDF, Word o Excel.' }))
        continue
      }
      if (kept + next.length >= MAX_CONTRACT_FILES) {
        setFieldErrors((current) => ({ ...current, files: 'Puede adjuntar como máximo 3 archivos.' }))
        break
      }
      next.push({ key: `${file.name}-${file.size}-${file.lastModified}`, file })
    }
    setPendingFiles(next)
    if (fileInput.current) fileInput.current.value = ''
    setSelected(null)
  }

  function validate() {
    const next: Record<string, string> = {}
    if (!form.contractNumber.trim()) next.contractNumber = 'Obligatorio.'
    if (!form.registrationDate) next.registrationDate = 'Obligatorio.'
    if (!form.companyId) next.companyId = 'Obligatorio.'
    const remaining = storedFiles.filter((file) => !removedFileIds.includes(file.id)).length + pendingFiles.length
    if (remaining > MAX_CONTRACT_FILES) next.files = 'Puede adjuntar como máximo 3 archivos.'
  if (form.effectiveStartDate && form.expirationDate && form.expirationDate < form.effectiveStartDate) {
      next.expirationDate = 'No puede ser anterior al inicio de vigencia.'
    }
    if (form.amount.trim()) {
      const amount = Number(form.amount)
      if (!Number.isFinite(amount) || amount < 0) next.amount = 'Debe ser numérico y no negativo.'
    }
    setFieldErrors(next)
    return Object.keys(next).length === 0
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!validate()) return
    setSaving(true)
    setError(null)
    const payload = {
      ...form,
      serviceOrderNumber: form.serviceOrderNumber || null,
      counterpartyName: form.counterpartyName || null,
      objectDescription: form.objectDescription || null,
      amount: form.amount || null,
      currency: form.currency || null,
      internalOwnerLabel: form.internalOwnerLabel || null,
      effectiveStartDate: form.effectiveStartDate || null,
      expirationDate: form.expirationDate || null,
      documentReferences: form.documentReferences || null,
      internalNotes: form.internalNotes || null,
    }
    try {
      const saved = editingId
        ? await apiClient.patchJson(`/api/v1/commercial-contracts/${editingId}`, payload)
        : await apiClient.postJson('/api/v1/commercial-contracts', payload)
      const contractId = editingId ?? (saved && typeof saved === 'object' && 'id' in saved ? String((saved as { id: string }).id) : '')
      if (!contractId)
  throw new Error(tx('No se pudo identificar el contrato guardado.'))
      for (const fileId of removedFileIds) {
        await apiClient.deleteJson(`/api/v1/commercial-contracts/${contractId}/files/${fileId}`)
      }
      for (const item of pendingFiles) {
        const data = new FormData()
        data.append('file', item.file)
        await apiClient.postForm(`/api/v1/commercial-contracts/${contractId}/files`, data)
      }
      setFormOpen(false)
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar el contrato.'))
    } finally {
      setSaving(false)
    }
  }

  const activeTotal = summary?.maturity.activeTotal ?? 0
  const companyTotal = summary?.byCompany.reduce((sum, item) => sum + item.count, 0) ?? 0
  const kpis = {
    total: summary?.kpis.total ?? 0,
    active: summary?.kpis.active ?? 0,
    expiring: summary?.kpis.expiring ?? 0,
    inactive: summary?.kpis.inactive ?? 0,
  }

  return (
    <div>
      <div className="ctr-heading">
        <div className="ctr-heading-main">
          <div className="ctr-eyebrow">{tx('GESTIÓN CONTRACTUAL')}</div>
          <h1>{tx('Contratos')}</h1>
          <p>{tx('Consulta, registro y control de vigencia de contratos, adendas y órdenes de servicio.')}</p>
          {tabs}
        </div>
        <div className="ctr-actions">
          {canManage ? (
            <button type="button" className="ctr-btn primary" onClick={openCreate}>{tx('＋ Registrar contrato')}</button>
          ) : null}
        </div>
      </div>

      {error ? <p className="mb-3 text-sm text-red-600">{error}</p> : null}

      <div className="ctr-stats">
        <article className="ctr-stat">
          <div className="ctr-stat-top">
            <span className="ctr-stat-label">{tx('CONTRATOS REGISTRADOS')}</span>
            <span className="ctr-stat-icon">▤</span>
          </div>
          <div className="ctr-stat-value">{loading && !summary ? 0 : kpis.total}</div>
          <div className="ctr-stat-foot"><span className="ctr-stat-trend">●</span> {tx('Total de registros del sistema')}</div>
          <div className="ctr-stat-spark" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>
        </article>
        <article className="ctr-stat good">
          <div className="ctr-stat-top">
            <span className="ctr-stat-label">{'ACTIVOS'}</span>
            <span className="ctr-stat-icon">✓</span>
          </div>
          <div className="ctr-stat-value">{kpis.active}</div>
          <div className="ctr-stat-foot"><span className="ctr-stat-trend">●</span> {tx('Contratos vigentes y habilitados')}</div>
          <div className="ctr-stat-spark" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>
        </article>
        <article className="ctr-stat warn">
          <div className="ctr-stat-top">
            <span className="ctr-stat-label">{tx('PRÓXIMOS A VENCER')}</span>
            <span className="ctr-stat-icon">◷</span>
          </div>
          <div className="ctr-stat-value">{kpis.expiring}</div>
          <div className="ctr-stat-foot"><span className="ctr-stat-trend">●</span> {tx('Requieren seguimiento preventivo')}</div>
          <div className="ctr-stat-spark" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>
        </article>
        <article className="ctr-stat bad">
          <div className="ctr-stat-top">
            <span className="ctr-stat-label">{tx('DESACTIVADOS / BAJA')}</span>
            <span className="ctr-stat-icon">−</span>
          </div>
          <div className="ctr-stat-value">{kpis.inactive}</div>
          <div className="ctr-stat-foot"><span className="ctr-stat-trend">●</span> {tx('Registros fuera de operación')}</div>
          <div className="ctr-stat-spark" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>
        </article>
      </div>

      <div className="ctr-overview">
        <section className="ctr-panel">
          <div className="ctr-panel-head">
            <div>
              <h2>{tx('Panorama de vigencias')}</h2>
              <p>{tx('Distribución referencial de los contratos según su vencimiento')}</p>
            </div>
            <span className="ctr-tag">{'VIGENCIA'}</span>
          </div>
          <div className="ctr-maturity">
            <div className="ctr-maturity-summary">
              <div>
                <span className="ctr-maturity-number">{activeTotal}</span>
                <span className="ctr-maturity-label">{'contratos activos'}</span>
              </div>
              <div className="ctr-legend">
                <span><i className="ctr-dot green" /> {tx('Vigentes')}</span>
                <span><i className="ctr-dot amber" /> {tx('Por vencer')}</span>
                <span><i className="ctr-dot red" /> {tx('Vencidos')}</span>
              </div>
            </div>
            {[
              [tx('Más de 90 días'), summary?.maturity.over90 ?? 0, '#218c78'],
              [tx('Entre 46 y 90 días'), summary?.maturity.between46And90 ?? 0, '#65b5a0'],
              [tx('En los próximos {v0} días', { v0: summary?.expiringThresholdDays ?? 45 }), summary?.maturity.expiring ?? 0, '#d69b42'],
            ].map(([label, count, color]) => {
              const value = Number(count)
              const width = activeTotal > 0 ? (value / activeTotal) * 100 : 0
  return (
                <div className="ctr-bar-row" key={String(label)}>
                  <div className="ctr-bar-head"><span>{label}</span><b>{value}</b></div>
                  <div className="ctr-bar-track">
                    <i style={{ width: `${width}%`, background: String(color) }} />
                  </div>
                </div>
              )
            })}
            <div className="ctr-panel-foot">
              <span>{tx('Seguimiento recomendado')}</span>
              <strong>
                {(summary?.maturity.attentionRequired ?? 0) === 0
                  ? tx('Sin contratos que requieran atención')
                  : tx('{v0} contratos requieren atención', { v0: summary?.maturity.attentionRequired })}
              </strong>
            </div>
          </div>
        </section>

        <section className="ctr-panel">
          <div className="ctr-panel-head">
            <div>
              <h2>{tx('Contratos por empresa')}</h2>
              <p>{tx('Distribución de registros por empresa prestadora')}</p>
            </div>
            <span className="ctr-tag">{'EMPRESAS'}</span>
          </div>
          <div className="ctr-company">
            {(summary?.byCompany ?? []).length === 0 ? (
              <p className="ctr-panel-empty">{tx('No hay datos registrados por empresa.')}</p>
            ) : (
              summary?.byCompany.map((item) => (
                <div className="ctr-company-item" key={item.companyId}>
                  <div className="ctr-company-symbol">{initials(item.name)}</div>
                  <div className="ctr-company-info">
                    <div className="ctr-company-name">{item.name}</div>
                    <div className="ctr-company-meta">{item.count} registros</div>
                    <div className="ctr-company-track"><i style={{ width: `${companyTotal ? (item.count / companyTotal) * 100 : 0}%` }} /></div>
                  </div>
                  <b>{companyTotal ? Math.round((item.count / companyTotal) * 100) : 0}%</b>
                </div>
              ))
            )}
            <div className="ctr-panel-foot">
              <span>{tx('Consolidado de empresas')}</span>
              <strong>{companyTotal} registros</strong>
            </div>
          </div>
        </section>
      </div>

      <section className="ctr-panel">
        <div className="ctr-panel-head">
          <div>
            <h2>{tx('Registro de contratos')}</h2>
            <p>{tx('Listado general, información contractual y control de vigencia')}</p>
          </div>
          <span className="ctr-count">{total} registros</span>
        </div>
        <div className="ctr-toolbar">
          <div className="ctr-search">
            <input
              value={q}
              onChange={(event) => { setQ(event.target.value); setPage(1) }}
              placeholder={tx('Buscar por número, orden de servicio o empresa...')}
            />
          </div>
          <div className="ctr-select">
            <select value={companyFilter} onChange={(event) => { setCompanyFilter(event.target.value); setPage(1) }}>
              <option value="">{tx('Todas las empresas')}</option>
              {companies.map((company) => (
                <option key={company.companyId} value={company.companyId}>
                  {company.tradeName || company.legalName}
                </option>
              ))}
            </select>
          </div>
          <div className="ctr-select">
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
              <option value="">{tx('Todas las situaciones')}</option>
              {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{tx(option.label)}</option>)}
            </select>
          </div>
          <div className="ctr-select">
            <select value={documentType} onChange={(event) => { setDocumentType(event.target.value); setPage(1) }}>
              <option value="">{tx('Todos los tipos')}</option>
              {DOCUMENT_TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{tx(option.label)}</option>)}
            </select>
          </div>
          <button type="button" className="ctr-btn" onClick={clearFilters}>{tx('Limpiar')}</button>
          <div className="ctr-column-picker" ref={columnPickerRef}>
            <button type="button" className="ctr-btn soft" aria-expanded={columnMenu} onClick={() => setColumnMenu((open) => !open)}>{tx('Columnas')}</button>
            {columnMenu ? (
              <div className="ctr-column-menu">
                <div className="text-[9px] font-black text-[#38566b] pb-2 mb-1 border-b border-[#edf1f4]">{tx('Columnas visibles')}</div>
                {COLUMN_LABELS.map(([key, label]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={columns[key]}
                      onChange={() => setColumns((current) => ({ ...current, [key]: !current[key] }))}
                    />
                    {label}
                  </label>
                ))}
                <button type="button" className="ctr-btn soft w-full mt-2 justify-center" onClick={() => setColumns(DEFAULT_COLUMNS)}>
                  {tx('Restablecer columnas')}
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="ctr-table-wrap">
          <table className="ctr-table">
            <thead>
              <tr>
                <th>{tx('Número / registro')}</th>
                {columns.company ? <th>{tx('Empresa prestadora')}</th> : null}
                {columns.documentType ? <th>{tx('Tipo documental')}</th> : null}
                {columns.counterparty ? <th>{tx('Cliente / contraparte')}</th> : null}
                {columns.object ? <th>{tx('Objeto / servicio')}</th> : null}
                {columns.serviceOrder ? <th>{tx('Orden de servicio')}</th> : null}
                {columns.start ? <th>{tx('Inicio de vigencia')}</th> : null}
                {columns.expiration ? <th>{tx('Vencimiento')}</th> : null}
                {columns.owner ? <th>{tx('Responsable interno')}</th> : null}
                {columns.amount ? <th>{tx('Importe referencial')}</th> : null}
                {columns.status ? <th>{tx('Situación')}</th> : null}
                <th>{tx('Acciones')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={12}>
                    <div className="ctr-empty">
                      <strong>{!q && !status && !documentType && !companyFilter ? tx('No hay datos registrados') : tx('No se encontraron contratos')}</strong>
                      {!q && !status && !documentType && !companyFilter
                        ? tx('Aún no se han registrado contratos en el sistema.')
                        : tx('Modifica los filtros o registra un nuevo contrato.')}
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="ctr-main">{row.contractNumber}</div>
                      <div className="ctr-meta">{formatDate(row.registrationDate)}</div>
                    </td>
                    {columns.company ? <td>{row.company?.name ?? '—'}</td> : null}
                    {columns.documentType ? <td><span className="ctr-pill">{row.documentTypeLabel}</span></td> : null}
                    {columns.counterparty ? <td>{row.counterpartyName || '—'}</td> : null}
                    {columns.object ? <td>{row.objectDescription || '—'}</td> : null}
                    {columns.serviceOrder ? <td>{row.serviceOrderNumber || '—'}</td> : null}
                    {columns.start ? <td>{formatDate(row.effectiveStartDate)}</td> : null}
                    {columns.expiration ? (
                      <td>
                        <span className={`ctr-exp ${row.maturity.state === 'OVERDUE' ? 'overdue' : row.maturity.state === 'EXPIRING' ? 'expiring' : 'ok'}`}>
                          {row.maturity.state === 'OVERDUE' ? tx('Vencido') : formatDate(row.expirationDate)}
                        </span>
                      </td>
                    ) : null}
                    {columns.owner ? <td>{row.internalOwnerLabel || '—'}</td> : null}
                    {columns.amount ? <td>{row.amount ? `${row.currency ?? ''} ${row.amount}` : '—'}</td> : null}
                    {columns.status ? (
                      <td>
                        <span className={`ctr-status ${row.status === 'ACTIVE' ? 'active' : row.status === 'DEACTIVATED' ? 'deactivated' : 'terminated'}`}>
                          {row.statusLabel}
                        </span>
                      </td>
                    ) : null}
                    <td>
                      <div className="ctr-row-actions">
                        <button type="button" className="ctr-icon-btn" title={tx('Ver resumen')} aria-label={tx('Ver resumen')} onClick={() => setSelected(row)}><EyeIcon /></button>
                        {canManage ? (
                          <button type="button" className="ctr-icon-btn" title={tx('Modificar')} aria-label={tx('Modificar')} onClick={() => openEdit(row)}><PencilIcon /></button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="ctr-pagination">
          <span>{tx('Página')} {page} de {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" className="ctr-btn" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>{tx('Anterior')}</button>
            <button type="button" className="ctr-btn" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)}>{tx('Siguiente')}</button>
          </div>
        </div>
      </section>

      <div className="ctr-note">
        {tx('Cada contrato puede adjuntar hasta 3 archivos en PDF, Word o Excel. La información documental de este módulo se administra como datos estructurados y referencias. Esta vista no incorpora almacenamiento de archivos contractuales.')}
      </div>

      {formOpen ? (
        <div className="ctr-backdrop" onClick={() => !saving && setFormOpen(false)}>
          <form className="ctr-modal" onClick={(event) => event.stopPropagation()} onSubmit={(event) => void
  save(event)}>
            <div className="ctr-modal-head">
              <h3>{editingId ? tx('Modificar contrato') : tx('Registrar contrato')}</h3>
              <button type="button" className="ctr-btn" onClick={() => setFormOpen(false)}>×</button>
            </div>
            <div className="ctr-modal-body">
              {error ? <p className="mb-3 text-sm text-red-600" role="alert">{error}</p> : null}
              <div className="ctr-form-grid">
                <div className="ctr-field">
                  <label>{tx('Número de contrato / registro *')}</label>
                  <input value={form.contractNumber} onChange={(event) => setForm({ ...form, contractNumber: event.target.value })} />
                  {fieldErrors.contractNumber ? <span className="error">{fieldErrors.contractNumber}</span> : null}
                </div>
                <div className="ctr-field">
                  <label>{tx('Fecha de registro *')}</label>
                  <input type="date" value={form.registrationDate} onChange={(event) => setForm({ ...form, registrationDate: event.target.value })} />
                  {fieldErrors.registrationDate ? <span className="error">{fieldErrors.registrationDate}</span> : null}
                </div>
                <div className="ctr-field">
                  <label>{tx('Empresa prestadora *')}</label>
                  <select value={form.companyId} onChange={(event) => setForm({ ...form, companyId: event.target.value })} disabled={Boolean(editingId)}>
                    <option value="">{tx('Seleccione')}</option>
                    {companies.map((company) => (
                      <option key={company.companyId} value={company.companyId}>{company.tradeName || company.legalName}</option>
                    ))}
                  </select>
                  {fieldErrors.companyId ? <span className="error">{fieldErrors.companyId}</span> : null}
                </div>
                <div className="ctr-field">
                  <label>{tx('Tipo documental *')}</label>
                  <select value={form.documentType} onChange={(event) => setForm({ ...form, documentType: event.target.value as typeof form.documentType })}>
                    {DOCUMENT_TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{tx(option.label)}</option>)}
                  </select>
                </div>
                <div className="ctr-field">
                  <label>{tx('Número de orden de servicio')}</label>
                  <input value={form.serviceOrderNumber} onChange={(event) => setForm({ ...form, serviceOrderNumber: event.target.value })} />
                </div>
                <div className="ctr-field">
                  <label>{tx('Situación *')}</label>
                  <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as typeof form.status })}>
                    {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{tx(option.label)}</option>)}
                  </select>
                </div>
                <div className="ctr-field">
                  <label>{tx('Cliente / contraparte')}</label>
                  <input value={form.counterpartyName} onChange={(event) => setForm({ ...form, counterpartyName: event.target.value })} />
                </div>
                <div className="ctr-field">
                  <label>{tx('Responsable interno')}</label>
                  <input value={form.internalOwnerLabel} onChange={(event) => setForm({ ...form, internalOwnerLabel: event.target.value })} />
                </div>
                <div className="ctr-field full">
                  <label>{tx('Objeto / servicio contratado')}</label>
                  <input value={form.objectDescription} onChange={(event) => setForm({ ...form, objectDescription: event.target.value })} />
                </div>
                <div className="ctr-field">
                  <label>{tx('Importe referencial')}</label>
                  <input value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} />
                  {fieldErrors.amount ? <span className="error">{fieldErrors.amount}</span> : null}
                </div>
                <div className="ctr-field">
                  <label>{tx('Moneda')}</label>
                  <select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>
                    <option value="PEN">PEN</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
                <div className="ctr-field">
                  <label>{tx('Inicio de vigencia')}</label>
                  <input type="date" value={form.effectiveStartDate} onChange={(event) => setForm({ ...form, effectiveStartDate: event.target.value })} />
                </div>
                <div className="ctr-field">
                  <label>{tx('Vencimiento')}</label>
                  <input type="date" value={form.expirationDate} onChange={(event) => setForm({ ...form, expirationDate: event.target.value })} />
                  {fieldErrors.expirationDate ? <span className="error">{fieldErrors.expirationDate}</span> : null}
                </div>
                <div className="ctr-field full">
                  <label>{tx('Documentos asociados')}</label>
                  <textarea rows={2} value={form.documentReferences} onChange={(event) => setForm({ ...form, documentReferences: event.target.value })} />
                </div>
                <div className="ctr-field full">
                  <label>{tx('Observaciones internas')}</label>
                  <textarea rows={2} value={form.internalNotes} onChange={(event) => setForm({ ...form, internalNotes: event.target.value })} />
                </div>
                <div className="ctr-field full">
                  <label>{tx('Archivos del contrato')}</label>
                  <div className="ctr-file-drop">
                    <input
                      ref={fileInput}
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      multiple
                      hidden
                      onChange={(event) => addFiles(event.target.files)}
                    />
                    <button type="button" className="ctr-btn" onClick={() => fileInput.current?.click()}>
                      {tx('Seleccionar archivos')}
                    </button>
                    <span>{tx('Máximo 3 archivos. Solo PDF, Word o Excel.')}</span>
                  </div>
                  <div className="ctr-file-list">
                    {storedFiles.filter((file) => !removedFileIds.includes(file.id)).map((file) => (
                      <div className="ctr-file-item" key={file.id}>
                        <span>{file.originalName}</span>
                        <button type="button" className="ctr-btn" onClick={() => setRemovedFileIds((current) => [...current, file.id])}>{tx('Quitar')}</button>
                      </div>
                    ))}
                    {pendingFiles.map((item) => (
                      <div className="ctr-file-item" key={item.key}>
                        <span>{item.file.name}</span>
                        <button type="button" className="ctr-btn" onClick={() => setPendingFiles((current) => current.filter((file) => file.key !== item.key))}>{tx('Quitar')}</button>
                      </div>
                    ))}
                  </div>
                  {fieldErrors.files ? <span className="error">{fieldErrors.files}</span> : null}
                </div>
              </div>
            </div>
            <div className="ctr-modal-foot">
              <button type="button" className="ctr-btn" disabled={saving} onClick={() => setFormOpen(false)}>{tx('Cancelar')}</button>
              <button type="submit" className="ctr-btn primary" disabled={saving}>{saving ? tx('Guardando…') : tx('Guardar contrato')}</button>
            </div>
          </form>
        </div>
      ) : null}

      {selected ? (
        <>
          <div className="ctr-drawer-scrim" onClick={() => setSelected(null)} />
          <aside className="ctr-drawer">
            <div className="ctr-drawer-head">
              <div>
                <h3>{tx('Resumen del contrato')}</h3>
                <p>{selected.contractNumber}{selected.company?.name ? ` · ${selected.company.name}` : ''}{selected.statusLabel ? ` · ${selected.statusLabel}` : ''}</p>
              </div>
              <button type="button" className="ctr-btn" onClick={() => setSelected(null)}>{tx('Cerrar')}</button>
            </div>
            <div className="ctr-drawer-body">
              <div className="ctr-hero">
                <div className="ctr-hero-top">
                  <div>
                    <div className="ref">{selected.contractNumber}</div>
                    {selected.company?.name ? <div className="sub">{selected.company.name}</div> : null}
                  </div>
                  {selected.statusLabel ? <span className="text-[8px] font-black px-2.5 py-1.5 rounded-full bg-white/20">{selected.statusLabel}</span> : null}
                </div>
              </div>

              <div className="ctr-section-title">{tx('Identificación y partes')}</div>
              <div className="ctr-detail-grid">
                <SummaryField label={tx('Número de registro')} value={selected.contractNumber} />
                <SummaryField label={tx('Fecha de registro')} value={selected.registrationDate ? formatDate(selected.registrationDate) : null} />
                <SummaryField label={tx('Empresa prestadora')} value={selected.company?.name} />
                <SummaryField label={tx('Cliente / contraparte')} value={selected.counterpartyName} />
                <SummaryField label={tx('Tipo documental')} value={selected.documentTypeLabel} />
                <SummaryField label={tx('Orden de servicio')} value={selected.serviceOrderNumber} />
                <SummaryField label={tx('Objeto / servicio contratado')} value={selected.objectDescription} full />
              </div>
              {selected.amount || selected.currency ? (
                <>
                  <div className="ctr-section-title">{tx('Información económica')}</div>
                  <div className="ctr-detail-grid">
                    <SummaryField label={tx('Importe referencial')} value={selected.amount} />
                    <SummaryField label={tx('Moneda')} value={selected.currency} />
                  </div>
                </>
              ) : null}
              {selected.effectiveStartDate || selected.expirationDate ? (
                <>
                  <div className="ctr-section-title">{tx('Vigencia')}</div>
                  <div className="ctr-detail-grid">
                    <SummaryField label={tx('Fecha de inicio')} value={selected.effectiveStartDate ? formatDate(selected.effectiveStartDate) : null} />
                    <SummaryField label={tx('Fecha de vencimiento')} value={selected.expirationDate ? formatDate(selected.expirationDate) : null} />
                  </div>
                </>
              ) : null}
              {selected.internalOwnerLabel?.trim() ? (
                <>
                  <div className="ctr-section-title">{tx('Responsable')}</div>
                  <div className="ctr-detail-grid">
                    <SummaryField label={tx('Responsable interno')} value={selected.internalOwnerLabel} />
                  </div>
                </>
              ) : null}
              <div className="ctr-section-title">{tx('Documentos asociados')}</div>
              {(selected.files ?? []).length === 0 ? (
                <p className="ctr-panel-empty">{tx('No hay archivos adjuntos.')}</p>
              ) : (
                <div className="ctr-file-list">
                  {(selected.files ?? []).map((file) => (
                    <div className="ctr-file-item" key={file.id}>
                      <span>{file.originalName}</span>
                      <button
                        type="button"
                        className="ctr-btn"
                        onClick={() => {
                          void
  apiClient.getBlob(`/api/v1/commercial-contracts/${selected.id}/files/${file.id}`).then((blob) => {
                            const url = URL.createObjectURL(blob)
                            const anchor = document.createElement('a')
                            anchor.href = url
                            anchor.download = file.originalName
                            anchor.click()
                            URL.revokeObjectURL(url)
                          })
                        }}
                      >
                        {tx('Descargar')}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {selected.documentReferences?.trim() || selected.internalNotes?.trim() ? (
                <>
                  <div className="ctr-section-title">{tx('Referencias y observaciones')}</div>
                  <div className="ctr-detail-grid">
                    <SummaryField label={tx('Documentos asociados')} value={selected.documentReferences} full />
                    <SummaryField label={tx('Observaciones internas')} value={selected.internalNotes} full />
                  </div>
                </>
              ) : null}
              {selected.flowTemplate ? (
                <div className="ctr-analysis">
                  <div>
                    <b>{tx('Analizar contrato')}</b>
                    <small>{tx('Consulta el seguimiento del flujo vinculado a este contrato.')}</small>
                  </div>
                  <button
                    type="button"
                    className="ctr-btn soft"
                    onClick={() => navigate(`/modulos/contratos/${selected.id}/seguimiento`)}
                  >
                    {tx('Analizar contrato')}
                  </button>
                </div>
              ) : null}
            </div>
            <div className="ctr-drawer-foot">
              {canManage ? (
                <button type="button" className="ctr-btn" onClick={() => void
  removeContract(selected)}>{tx('Eliminar')}</button>
              ) : null}
              {canManage ? (
                <button type="button" className="ctr-btn primary" onClick={() => openEdit(selected)}>{tx('Modificar información')}</button>
              ) : null}
              <button type="button" className="ctr-btn" onClick={() => setSelected(null)}>{tx('Cerrar')}</button>
            </div>
          </aside>
        </>
      ) : null}
      {dialog}
    </div>
  )
}

function SummaryField({ label, value, full = false }: { label: string; value?: string | null; full?: boolean }) {
  const text = value?.trim()
  if (!text || text === '—')
  return null
  return <div className={`ctr-detail${full ? ' full' : ''}`}><small>{label}</small><strong>{text}</strong></div>
}

function EyeIcon() {
  return <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
}

function PencilIcon() {
  return <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 20h4l10-10-4-4L4 16v4z" /></svg>
}
