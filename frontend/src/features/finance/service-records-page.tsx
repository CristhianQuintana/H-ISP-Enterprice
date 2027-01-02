import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { ServiceExportModal } from './service-export-modal.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import {
  DOCUMENT_TYPES,
  PAYMENT_METHODS,
  amountError,
  dateError,
  dateOrderError,
  documentError,
  documentNumberError,
  onlyAmount,
  onlyDigits,
  requiredTextError,
  type FieldErrors,
} from './service-record-rules.ts'
import './service-records.css'
import { tx } from '../../shared/i18n/i18n.tsx'

interface SupplierHit {
  id: string
  legalName: string
  tradeName?: string | null
  taxId?: string | null
  documentType?: string | null
  status?: string | null
}

interface ExternalLookup {
  documentType: 'RUC' | 'DNI'
  documentNumber: string
  name: string
  status: string | null
  source: string
  registeredMatch: { id: string; legalName: string; taxId: string | null } | null
}

interface ServiceRecord {
  id: string
  companyId: string
  supplierId: string | null
  providerType: 'REGISTERED' | 'EXTERNAL'
  documentType: string
  documentNumber: string | null
  modelReference: string | null
  serviceDescription: string
  issueDate: string | null
  dueDate: string | null
  period: string | null
  amount: string | null
  paymentDate: string | null
  paymentMethod: string | null
  paymentStatus: 'PAID' | 'PENDING'
  observations: string | null
  externalProviderStatus: string | null
  company: { id: string; legalName: string } | null
  supplier: { id: string | null; name: string | null; documentType: string | null; documentNumber: string | null } | null
  createdBy: { id: string; name: string } | null
}

interface Summary {
  historicalImported: number
  pendingPayment: number
  paidInPeriod: number
  totalActive: number
  periodLabel: string
}

type ColumnKey = 'provider' | 'service' | 'document' | 'issue' | 'due' | 'period' | 'amount' | 'payment' | 'status'
type ProviderMode = 'REGISTERED' | 'EXTERNAL'

const COLUMNS: Array<[ColumnKey, string]> = [
  ['provider', 'Proveedor'],
  ['service', 'Servicio contratado'],
  ['document', 'Comprobante'],
  ['issue', 'Emisión'],
  ['due', 'Vencimiento'],
  ['period', 'Periodo'],
  ['amount', 'Monto'],
  ['payment', 'Pago'],
  ['status', 'Estado'],
]

const BLANK = {
  companyId: '',
  supplierId: '',
  documentType: '',
  documentNumber: '',
  modelReference: '',
  serviceDescription: '',
  issueDate: '',
  dueDate: '',
  period: '',
  amount: '',
  paymentDate: '',
  paymentMethod: '',
  observations: '',
}

function formatDate(value: string | null | undefined) {
  if (!value)
  return '—'
  const [y, m, d] = value.slice(0, 10).split('-')
  if (!y || !m || !d)
  return value
  return `${d}/${m}/${y}`
}

function isRecord(value: unknown): value is ServiceRecord {
  return Boolean(value && typeof value === 'object' && typeof (value as ServiceRecord).id === 'string')
}

function providerLabel(row: ServiceRecord) {
  return row.supplier?.name?.trim() || '—'
}

export function ServiceRecordsPage({ embedded = false }: { embedded?: boolean }) {
  const { ask, dialog } = useConfirmDialog()
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const companies = session?.companies ?? []
  const canManage = Boolean(
    session?.permissions.includes('company_service_records.manage')
    || session?.permissions.includes('services.manage'),
  )

  const [view, setView] = useState<'list' | 'form'>('list')
  const [rows, setRows] = useState<ServiceRecord[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [companyFilter, setCompanyFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [visibleColumns, setVisibleColumns] = useState<ColumnKey[]>(COLUMNS.map(([key]) => key))
  const [columnMenuOpen, setColumnMenuOpen] = useState(false)
  const [selected, setSelected] = useState<ServiceRecord | null>(null)
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState(BLANK)
  const [editErrors, setEditErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const exportRef = useRef<HTMLButtonElement>(null)

  const [form, setForm] = useState({ ...BLANK, companyId: companies.length === 1 ? companies[0]?.companyId ?? '' : '' })
  const [providerMode, setProviderMode] = useState<ProviderMode>('REGISTERED')
  const [providerQuery, setProviderQuery] = useState('')
  const [providerHits, setProviderHits] = useState<SupplierHit[]>([])
  const [providerOpen, setProviderOpen] = useState(false)
  const [providerLoading, setProviderLoading] = useState(false)
  const [providerSearchError, setProviderSearchError] = useState<string | null>(null)
  const [selectedProvider, setSelectedProvider] = useState<SupplierHit | null>(null)
  const [externalType, setExternalType] = useState<'RUC' | 'DNI' | ''>('')
  const [externalNumber, setExternalNumber] = useState('')
  const [lookupBusy, setLookupBusy] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [lookupResult, setLookupResult] = useState<ExternalLookup | null>(null)
  const [externalConfirmed, setExternalConfirmed] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const debounceRef = useRef<number | null>(null)
  const searchDebounce = useRef<number | null>(null)
  const columnWrapRef = useRef<HTMLDivElement | null>(null)
  const formRef = useRef<HTMLFormElement | null>(null)

  const providerReady = providerMode === 'REGISTERED' ? Boolean(selectedProvider) : externalConfirmed
  const serviceLocked = !providerReady

  const requiredDone = useMemo(() => {
    const checks = [
      Boolean(form.companyId),
      providerReady,
      Boolean(form.documentType),
      Boolean(form.serviceDescription.trim()),
      amountError(form.amount) === '',
    ]
    return { done: checks.filter(Boolean).length, total: checks.length, ready: checks.every(Boolean) }
  }, [form, providerReady])

  async function reload(search = q, companyId = companyFilter, paymentStatus = statusFilter) {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (search.trim()) params.set('q', search.trim())
      if (companyId) params.set('companyId', companyId)
      if (paymentStatus) params.set('paymentStatus', paymentStatus)
      params.set('pageSize', '50')
      const [listBody, summaryBody] = await Promise.all([
        apiClient.getJson(`/api/v1/company-service-records?${params}`),
        apiClient.getJson(`/api/v1/company-service-records/summary${companyId ? `?companyId=${companyId}` : ''}`),
      ])
      const list = listBody as { items?: unknown[]; pagination?: { total?: number } }
      setRows(Array.isArray(list.items) ? list.items.filter(isRecord) : [])
      setTotal(typeof list.pagination?.total === 'number' ? list.pagination.total : 0)
      if (summaryBody && typeof summaryBody === 'object') setSummary(summaryBody as Summary)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el registro de servicios.'))
      setRows([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void
  reload()
  }, [])

  useEffect(() => {
    if (searchDebounce.current) window.clearTimeout(searchDebounce.current)
    searchDebounce.current = window.setTimeout(() => {
      void
  reload(q, companyFilter, statusFilter)
    }, 280)
    return () => {
      if (searchDebounce.current) window.clearTimeout(searchDebounce.current)
    }
  }, [q, companyFilter, statusFilter])

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      if (columnWrapRef.current && !columnWrapRef.current.contains(event.target as Node)) setColumnMenuOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setColumnMenuOpen(false)
        if (!exportOpen) closeDrawer()
      }
    }
    document.addEventListener('click', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('click', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [exportOpen])

  useEffect(() => {
    if (providerMode !== 'REGISTERED' || !providerQuery.trim() || !form.companyId || selectedProvider) {
      setProviderHits([])
      setProviderLoading(false)
      return
    }
    if (debounceRef.current) window.clearTimeout(debounceRef.current)
    setProviderLoading(true)
    setProviderSearchError(null)
    debounceRef.current = window.setTimeout(() => {
      void
  apiClient
        .getJson(`/api/v1/company-service-records/suppliers?companyId=${form.companyId}&q=${encodeURIComponent(providerQuery.trim())}`)
        .then((body) => {
          setProviderHits(Array.isArray(body) ? body.filter((row): row is SupplierHit => Boolean(row && typeof row === 'object' && typeof (row as SupplierHit).id === 'string')) : [])
          setProviderOpen(true)
        })
        .catch(() => {
          setProviderHits([])
          setProviderSearchError('No se pudo completar la búsqueda. Intenta nuevamente')
        })
        .finally(() => setProviderLoading(false))
    }, 280)
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current)
    }
  }, [providerQuery, form.companyId, selectedProvider, providerMode])

  function openForm() {
    setView('form')
    setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function closeForm() {
    setView('list')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function resetProviderState() {
    setSelectedProvider(null)
    setProviderQuery('')
    setProviderHits([])
    setProviderOpen(false)
    setProviderSearchError(null)
    setExternalType('')
    setExternalNumber('')
    setLookupBusy(false)
    setLookupError(null)
    setLookupResult(null)
    setExternalConfirmed(false)
    setForm((current) => ({ ...current, supplierId: '' }))
  }

  function resetForm() {
    setForm({ ...BLANK, companyId: companies.length === 1 ? companies[0]?.companyId ?? '' : '' })
    setProviderMode('REGISTERED')
    resetProviderState()
    setFieldErrors({})
  }

  function hasProviderData() {
    return Boolean(selectedProvider || lookupResult || externalNumber || providerQuery)
  }

  async function switchMode(next: ProviderMode) {
    if (next === providerMode) return
    if (hasProviderData() && !(await ask({ title: tx('Cambiar modalidad'), body: tx('Al cambiar de modalidad se limpiarán los datos del proveedor seleccionado. ¿Deseas continuar?'), confirmLabel: tx('Continuar') }))) return
    setProviderMode(next)
    resetProviderState()
    setFieldErrors((current) => {
      const nextErrors = { ...current }
      delete nextErrors.provider
      delete nextErrors.externalNumber
      delete nextErrors.externalType
      return nextErrors
    })
  }

  function pickProvider(row: SupplierHit) {
    setSelectedProvider(row)
    setForm((current) => ({ ...current, supplierId: row.id }))
    setProviderQuery(row.legalName)
    setProviderOpen(false)
    setFieldErrors((current) => ({ ...current, provider: '' }))
  }

  function clearProvider() {
    setSelectedProvider(null)
    setForm((current) => ({ ...current, supplierId: '' }))
    setProviderQuery('')
    setProviderHits([])
  }

  async function lookupExternal() {
    const typeIssue = !externalType ? tx('Selecciona una opción de la lista.') : ''
    const numberIssue = documentError(externalType, externalNumber)
    setFieldErrors((current) => ({ ...current, externalType: typeIssue, externalNumber: numberIssue }))
    if (typeIssue || numberIssue || lookupBusy || !form.companyId) {
      if (!form.companyId) setFieldErrors((current) => ({ ...current, companyId: 'Este campo es obligatorio.' }))
      return
    }
    setLookupBusy(true)
    setLookupError(null)
    setLookupResult(null)
    setExternalConfirmed(false)
    try {
      const body = await apiClient.postJson('/api/v1/company-service-records/lookup', {
        companyId: form.companyId,
        documentType: externalType,
        number: externalNumber,
      }) as ExternalLookup
      if (!body?.name) {
        setLookupError('No se encontraron datos para el documento ingresado')
        return
      }
      setLookupResult(body)
    } catch (caught) {
      setLookupError(caught instanceof ApiError ? caught.message : tx('No se pudo consultar el servicio. Intenta nuevamente'))
    } finally {
      setLookupBusy(false)
    }
  }

  function collectErrors(values: typeof BLANK, mode: 'create' | 'edit') {
    const next: FieldErrors = {}
    if (mode === 'create') {
      if (!values.companyId) next.companyId = 'Este campo es obligatorio.'
      if (providerMode === 'REGISTERED' && !selectedProvider) next.provider = 'Selecciona un proveedor registrado o confirma los datos del proveedor externo.'
      if (providerMode === 'EXTERNAL') {
        next.externalType = !externalType ? tx('Selecciona una opción de la lista.') : ''
        next.externalNumber = documentError(externalType, externalNumber)
        if (!externalConfirmed) next.provider = 'Selecciona un proveedor registrado o confirma los datos del proveedor externo.'
      }
    }
    if (!values.documentType || !DOCUMENT_TYPES.includes(values.documentType as typeof DOCUMENT_TYPES[number])) next.documentType = 'Selecciona una opción de la lista.'
    next.documentNumber = documentNumberError(values.documentNumber)
    if (values.modelReference.trim().length > 200) next.modelReference = 'El texto no puede superar 200 caracteres.'
    next.serviceDescription = requiredTextError(values.serviceDescription)
    next.issueDate = dateError(values.issueDate)
    next.dueDate = dateError(values.dueDate) || dateOrderError(values.issueDate, values.dueDate)
    if (values.period.trim().length > 80) next.period = 'El texto no puede superar 80 caracteres.'
    next.amount = amountError(values.amount)
    next.paymentDate = dateError(values.paymentDate)
    if (values.paymentMethod && !PAYMENT_METHODS.includes(values.paymentMethod as typeof PAYMENT_METHODS[number])) next.paymentMethod = 'Selecciona una opción de la lista.'
    if (values.observations.trim().length > 2000) next.observations = 'El texto no puede superar 2000 caracteres.'
    return Object.fromEntries(Object.entries(next).filter(([, message]) => message))
  }

  function focusFirstError(errors: FieldErrors) {
    const first = Object.keys(errors)[0]
    if (!first) return
    const node = formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`)
    node?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    node?.querySelector<HTMLElement>('input, select, textarea')?.focus()
  }

  async function saveForm(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const errors = collectErrors(form, 'create')
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      focusFirstError(errors)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await apiClient.postJson('/api/v1/company-service-records', {
        companyId: form.companyId,
        providerType: providerMode,
        supplierId: providerMode === 'REGISTERED' ? form.supplierId : undefined,
        externalDocumentType: providerMode === 'EXTERNAL' ? externalType : undefined,
        externalDocumentNumber: providerMode === 'EXTERNAL' ? externalNumber : undefined,
        externalConfirmed: providerMode === 'EXTERNAL' ? true : undefined,
        documentType: form.documentType,
        documentNumber: form.documentNumber.trim() || null,
        modelReference: form.modelReference.trim() || null,
        serviceDescription: form.serviceDescription.trim(),
        issueDate: form.issueDate || null,
        dueDate: form.dueDate || null,
        period: form.period.trim() || null,
        amount: form.amount.trim(),
        paymentDate: form.paymentDate || null,
        paymentMethod: form.paymentMethod || null,
        observations: form.observations.trim() || null,
      })
      resetForm()
      setView('list')
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar el registro.'))
    } finally {
      setBusy(false)
    }
  }

  function openRecord(row: ServiceRecord) {
    setSelected(row)
    setEditing(false)
    document.body.style.overflow = 'hidden'
  }

  function closeDrawer() {
    setSelected(null)
    setEditing(false)
    setEditErrors({})
    document.body.style.overflow = ''
  }

  function startEdit() {
    if (!selected) return
    setEditForm({
      companyId: selected.companyId,
      supplierId: selected.supplierId ?? '',
      documentType: selected.documentType,
      documentNumber: selected.documentNumber ?? '',
      modelReference: selected.modelReference ?? '',
      serviceDescription: selected.serviceDescription,
      issueDate: selected.issueDate ?? '',
      dueDate: selected.dueDate ?? '',
      period: selected.period ?? '',
      amount: selected.amount ?? '',
      paymentDate: selected.paymentDate ?? '',
      paymentMethod: selected.paymentMethod ?? '',
      observations: selected.observations ?? '',
    })
    setEditErrors({})
    setEditing(true)
  }

  async function saveEdit() {
    if (!selected || busy) return
    const errors = collectErrors(editForm, 'edit')
    setEditErrors(errors)
    if (Object.keys(errors).length > 0) return
    setBusy(true)
    try {
      const body = await apiClient.patchJson(`/api/v1/company-service-records/${selected.id}`, {
        documentType: editForm.documentType,
        documentNumber: editForm.documentNumber.trim() || null,
        modelReference: editForm.modelReference.trim() || null,
        serviceDescription: editForm.serviceDescription.trim(),
        issueDate: editForm.issueDate || null,
        dueDate: editForm.dueDate || null,
        period: editForm.period.trim() || null,
        amount: editForm.amount.trim(),
        paymentDate: editForm.paymentDate || null,
        paymentMethod: editForm.paymentMethod || null,
        observations: editForm.observations.trim() || null,
      })
      if (isRecord(body)) {
        setSelected(body)
        setRows((current) => current.map((row) => (row.id === body.id ? body : row)))
      }
      setEditing(false)
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar los cambios.'))
    } finally {
      setBusy(false)
    }
  }

  async function removeSelected() {
    if (!selected || busy) return
    if (!(await ask({ title: tx('Eliminar registro'), body: tx('Se eliminará el registro seleccionado. Esta acción no se puede deshacer.'), confirmLabel: tx('Eliminar'), tone: 'danger', record: selected.serviceDescription }))) return
    setBusy(true)
    try {
      await apiClient.deleteJson(`/api/v1/company-service-records/${selected.id}`)
      closeDrawer()
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo eliminar el registro.'))
    } finally {
      setBusy(false)
    }
  }

  const progress = requiredDone.total ? Math.round((requiredDone.done / requiredDone.total) * 100) : 0
  const emptyMessage = total === 0 && !q && !statusFilter
    ? { title: tx('Aún no hay registros disponibles'), text: tx('Cuando registres un servicio, aparecerá aquí. Desde cada fila podrás abrir su ficha, consultar la información, editarla o eliminarla según tus permisos.') }
    : { title: tx('No se encontraron coincidencias'), text: tx('Modifica los criterios de búsqueda o los filtros aplicados.') }

  const page = (
      <div className="hisp-srec mx-auto w-full max-w-[1550px]">
        {view === 'list' ? (
          <>
            <div className="list-pagehead">
              <div>
                <div className="eyebrow-light">{tx('GESTIÓN ADMINISTRATIVA · CONTROL DE OBLIGACIONES')}</div>
                <h1>{tx('Registro de servicios')}</h1>
                <p>{tx('Administra los servicios contratados, sus comprobantes, vencimientos y pagos desde un solo lugar.')}</p>
              </div>
              <div className="heading-actions">
                <button ref={exportRef} type="button" className="btn export-btn" onClick={() => setExportOpen(true)}>
                  <DownloadGlyph />
                  {tx('Exportar')}
                </button>
                {canManage ? (
                  <button type="button" className="btn primary list-create" onClick={openForm}>
                    <span className="plus">＋</span>
                    <span>{tx('Registrar servicio')}</span>
                  </button>
                ) : null}
              </div>
            </div>
            {notice ? <p className="banner-ok" role="status">{notice}</p> : null}

            <section className="card list-dashboard">
              <div className="dashboard-heading">
                <div>
                  <span className="section-kicker">{tx('RESUMEN GENERAL')}</span>
                  <h2>{tx('Estado de los registros')}</h2>
                  <p>{tx('Indicadores del registro histórico y seguimiento de pagos.')}</p>
                </div>
              </div>
              <div className="statrow">
                <article className="stat stat-total">
                  <div className="stat-top"><span className="stat-icon">▤</span><span className="stat-caption">{tx('HISTÓRICO')}</span></div>
                  <b>{summary && summary.historicalImported > 0 ? summary.historicalImported : '—'}</b>
                  <span>{tx('Registros históricos importados')}</span>
                  <small>{tx('La migración del Excel se realiza como proceso validado aparte')}</small>
                </article>
                <article className="stat stat-pending">
                  <div className="stat-top"><span className="stat-icon">◷</span><span className="stat-caption">{'SEGUIMIENTO'}</span></div>
                  <b>{summary ? summary.pendingPayment : '—'}</b>
                  <span>{tx('Pendientes de pago')}</span>
                  <small>{tx('Sin fecha de pago confirmada')}</small>
                </article>
                <article className="stat stat-paid">
                  <div className="stat-top"><span className="stat-icon">✓</span><span className="stat-caption">{'CUMPLIMIENTO'}</span></div>
                  <b>{summary ? summary.paidInPeriod : '—'}</b>
                  <span>{tx('Pagados en el periodo')}</span>
                  <small>{summary?.periodLabel ? tx('Periodo {v0}', { v0: summary.periodLabel }) : tx('Mes calendario actual')}</small>
                </article>
              </div>

              <div className="list-divider" />

              <div className="table-toolbar-head">
                <div>
                  <span className="section-kicker">{tx('CONSULTA Y SEGUIMIENTO')}</span>
                  <h2>{tx('Registros de servicios')}</h2>
                  <p>{tx('Busca, filtra y consulta los servicios registrados.')}</p>
                </div>
                <div className="result-count"><strong>{total}</strong><span>registros</span></div>
              </div>

              <div className="filters list-filters">
                <label className="searchbox">
                  <span>⌕</span>
                  <input value={q} onChange={(event) => setQ(event.target.value)} placeholder={tx('Buscar por proveedor, servicio o comprobante')} aria-label={tx('Buscar registros')} />
                </label>
                <label className="filter-select">
                  <span>{tx('Empresa')}</span>
                  <select value={companyFilter} onChange={(event) => setCompanyFilter(event.target.value)}>
                    <option value="">{tx('Todas las empresas')}</option>
                    {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
                  </select>
                </label>
                <label className="filter-select">
                  <span>{tx('Estado de pago')}</span>
                  <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                    <option value="">{tx('Todos los estados')}</option>
                    <option value="PENDING">{tx('Pendiente')}</option>
                    <option value="PAID">{tx('Pagado')}</option>
                  </select>
                </label>
                <div className="column-menu-wrap" ref={columnWrapRef}>
                  <button type="button" className="column-menu-button" aria-expanded={columnMenuOpen} onClick={() => setColumnMenuOpen((open) => !open)}>
                    {tx('☷ &nbsp; Columnas')} <span>{visibleColumns.length}/9</span>
                  </button>
                  {columnMenuOpen ? (
                    <div className="column-menu open">
                      <div className="column-menu-head">
                        <strong>{tx('Columnas visibles')}</strong>
                        <button type="button" onClick={() => setVisibleColumns(COLUMNS.map(([key]) => key))}>{tx('Restablecer')}</button>
                      </div>
                      {COLUMNS.map(([key, label]) => (
                        <label key={key} className="column-option">
                          <input
                            type="checkbox"
                            checked={visibleColumns.includes(key)}
                            onChange={(event) => {
                              setVisibleColumns((current) => event.target.checked
                                ? [...current, key]
                                : current.filter((item) => item !== key))
                            }}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                      <div className="column-menu-foot">{tx('Selecciona qué información mostrar en la tabla.')}</div>
                    </div>
                  ) : null}
                </div>
              </div>

              {error ? <p className="banner-error" role="alert">{error}</p> : null}

              <div className="tablewrap list-tablewrap">
                <div className="table-caption">
                  <span>{tx('DETALLE DE SERVICIOS')}</span>
                  <span className="column-count">{visibleColumns.length} {tx('columnas visibles · Desliza horizontalmente para ver más')}</span>
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        {COLUMNS.map(([key, label]) => visibleColumns.includes(key) ? <th key={key}>{label}</th> : null)}
                        <th>{tx('Detalle')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <tr><td colSpan={visibleColumns.length + 1} className="empty-state"><strong>{tx('Cargando registros…')}</strong></td></tr>
                      ) : rows.length === 0 ? (
                        <tr>
                          <td colSpan={visibleColumns.length + 1} className="empty-state">
                            <div className="empty-illustration"><div className="empty-icon">▤</div></div>
                            <strong>{emptyMessage.title}</strong>
                            <span>{emptyMessage.text}</span>
                            <small>{tx('Los registros históricos del Excel se incorporarán mediante una migración validada.')}</small>
                          </td>
                        </tr>
                      ) : rows.map((row) => (
                        <tr key={row.id} onClick={() => openRecord(row)}>
                          {visibleColumns.includes('provider') ? (
                            <td>
                              <span className="row-main">{providerLabel(row)}</span>
                              <small className="row-sub">
                                {row.providerType === 'EXTERNAL' ? tx('Proveedor externo') : tx('Proveedor registrado')}
                                {row.supplier?.documentNumber ? ` · ${row.supplier.documentType || 'Doc.'} ${row.supplier.documentNumber}` : ''}
                              </small>
                            </td>
                          ) : null}
                          {visibleColumns.includes('service') ? (
                            <td>
                              <span className="row-main">{row.serviceDescription}</span>
                              <small className="row-sub">{row.modelReference || tx('Servicio contratado')}</small>
                            </td>
                          ) : null}
                          {visibleColumns.includes('document') ? <td>{row.documentNumber || row.documentType || '—'}</td> : null}
                          {visibleColumns.includes('issue') ? <td>{formatDate(row.issueDate)}</td> : null}
                          {visibleColumns.includes('due') ? <td>{formatDate(row.dueDate)}</td> : null}
                          {visibleColumns.includes('period') ? <td>{row.period || '—'}</td> : null}
                          {visibleColumns.includes('amount') ? <td>{row.amount ?? '—'}</td> : null}
                          {visibleColumns.includes('payment') ? <td>{formatDate(row.paymentDate)}</td> : null}
                          {visibleColumns.includes('status') ? (
                            <td>
                              <span className={`status-pill ${row.paymentStatus === 'PAID' ? 'status-paid' : 'status-pending'}`}>
                                {row.paymentStatus === 'PAID' ? tx('Pagado') : tx('Pendiente')}
                              </span>
                            </td>
                          ) : null}
                          <td>
                            <button type="button" className="row-action" aria-label={tx('Ver detalle')} onClick={(event) => { event.stopPropagation(); openRecord(row) }}>⋯</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="table-foot">
                <span><i /> {tx('Vista conectada a registros del sistema')}</span>
                <span>{tx('Migración histórica pendiente de conciliación')}</span>
              </div>
            </section>
          </>
        ) : (
          <>
            <button type="button" className="back" onClick={closeForm}>{tx('← Volver al registro de servicios')}</button>
            <div className="pagehead">
              <div>
                <h1>{tx('Registrar servicio')}</h1>
                <p>{tx('Complete la ficha del servicio contratado, su comprobante y la información de pago.')}</p>
              </div>
              <span className="draft">{tx('NUEVO REGISTRO')}</span>
            </div>
            <section className="workflow">
              <div className="workflow-intro">
                <div>
                  <span className="eyebrow">{tx('GESTIÓN ADMINISTRATIVA')}</span>
                  <h2>{tx('Información del servicio contratado')}</h2>
                  <p>{tx('Registra los datos del proveedor, el servicio, los vencimientos y los pagos.')}</p>
                </div>
                <div className="workflow-mark"><span>H</span><small>{tx('Gestión')}<br />administrativa</small></div>
              </div>
              <div className="progress">
                <div className="progress-track"><span className="progress-fill" style={{ width: `${progress}%` }} /></div>
                <div className="progress-meta">
                  <strong>{progress}{'% completado'}</strong>
                  <span>{requiredDone.done} de {requiredDone.total} {'campos obligatorios'}</span>
                </div>
              </div>
            </section>

            <form ref={formRef} className="card" onSubmit={(event) => void
  saveForm(event)} noValidate>
              <div className="formtop">
                <div>
                  <h2>{tx('Ficha del servicio')}</h2>
                  <p>{tx('Los campos obligatorios están identificados con asterisco.')}</p>
                </div>
                <span><b style={{ color: '#187a60' }}>●</b> {tx('Obligatorio · Los campos opcionales están identificados')}</span>
              </div>
              <div className="formbody">
                {error ? <p className="banner-error" role="alert">{error}</p> : null}
                <section className="section">
                  <div className="sectionhead"><span className="step">01</span><div><h3>{tx('Proveedor del servicio')}</h3><p>{tx('Selecciona un proveedor registrado o consulta un proveedor externo por RUC o DNI.')}</p></div><div className="sectionline" /></div>
                  <div className="grid">
                    <div className={`field span-4 ${fieldErrors.companyId ? 'invalid' : ''}`} data-field="companyId">
                      <label htmlFor="company">{tx('Empresa responsable *')}</label>
                      <select id="company" className="control" value={form.companyId} onChange={(event) => {
                        const companyId = event.target.value
                        setForm((current) => ({ ...current, companyId, supplierId: '' }))
                        resetProviderState()
                        setFieldErrors((current) => ({ ...current, companyId: companyId ? '' : tx('Este campo es obligatorio.') }))
                      }}>
                        <option value="">{tx('Seleccionar empresa')}</option>
                        {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
                      </select>
                      {fieldErrors.companyId ? <p className="error">{fieldErrors.companyId}</p> : null}
                    </div>
                    <div className="field full">
                      <label>{tx('Modalidad *')}</label>
                      <div className="mode-switch" role="radiogroup" aria-label={tx('Proveedor del servicio')}>
                        <button type="button" className={providerMode === 'REGISTERED' ? 'mode-card active' : 'mode-card'} aria-pressed={providerMode === 'REGISTERED'} onClick={() => void
  switchMode('REGISTERED')}>{tx('Proveedor registrado')}</button>
                        <button type="button" className={providerMode === 'EXTERNAL' ? 'mode-card active' : 'mode-card'} aria-pressed={providerMode === 'EXTERNAL'} onClick={() => void
  switchMode('EXTERNAL')}>{tx('Proveedor externo')}</button>
                      </div>
                    </div>
                    {providerMode === 'REGISTERED' ? (
                      <div className={`field full ${fieldErrors.provider ? 'invalid' : ''}`} data-field="provider">
                        <label htmlFor="providerSearch">{tx('Buscar proveedor registrado *')}</label>
                        <div className="autocomplete">
                          <input
                            id="providerSearch"
                            className="control"
                            value={providerQuery}
                            disabled={Boolean(selectedProvider) || !form.companyId}
                            placeholder={tx('Escribe el nombre o número de RUC / DNI del proveedor')}
                            onChange={(event) => { setProviderQuery(event.target.value); setForm((current) => ({ ...current, supplierId: '' })); setSelectedProvider(null) }}
                            onFocus={() => setProviderOpen(true)}
                          />
                          {providerOpen && !selectedProvider ? (
                            <div className="suggestions show" role="listbox">
                              {providerLoading ? (
                                <div className="suggestion"><strong>{tx('Buscando proveedores...')}</strong></div>
                              ) : providerSearchError ? (
                                <div className="suggestion"><strong>{providerSearchError}</strong></div>
                              ) : !providerQuery.trim() ? (
                                <div className="suggestion"><strong>{tx('Busca por nombre, RUC o DNI')}</strong></div>
                              ) : providerHits.length === 0 ? (
                                <div className="suggestion">
                                  <strong>{tx('Sin coincidencias')}</strong>
                                  <small>{tx('Verifica el dato o cambia a Proveedor externo si deseas registrar un servicio de un proveedor que no está registrado.')}</small>
                                </div>
                              ) : providerHits.map((hit) => (
                                <button key={hit.id} type="button" className="suggestion" onClick={() => pickProvider(hit)}>
                                  <strong>{hit.legalName}</strong>
                                  <small>{hit.documentType || tx('Documento')}: {hit.taxId || tx('No registrado')}{hit.status ? ` · ${hit.status}` : ''}</small>
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                        {selectedProvider ? (
                          <div className="selected-provider">
                            <div>
                              <strong>{selectedProvider.legalName}</strong>
                              <small>{selectedProvider.documentType || tx('Documento')}: {selectedProvider.taxId || tx('No registrado')}{selectedProvider.status ? ` · ${selectedProvider.status}` : ''}</small>
                            </div>
                            <button type="button" onClick={clearProvider}>{tx('Cambiar proveedor')}</button>
                          </div>
                        ) : (
                          <p className="provider-status">{tx('Busca y selecciona un proveedor existente. El texto libre no se acepta como proveedor.')}</p>
                        )}
                        {fieldErrors.provider ? <p className="error">{fieldErrors.provider}</p> : null}
                      </div>
                    ) : (
                      <>
                        <div className={`field span-4 ${fieldErrors.externalType ? 'invalid' : ''}`} data-field="externalType">
                          <label htmlFor="externalType">{tx('Tipo de documento *')}</label>
                          <select id="externalType" className="control" value={externalType} onChange={(event) => {
                            setExternalType(event.target.value as 'RUC' | 'DNI' | '')
                            setExternalNumber('')
                            setLookupResult(null)
                            setExternalConfirmed(false)
                          }}>
                            <option value="">{tx('Seleccionar tipo')}</option>
                            <option value="RUC">RUC</option>
                            <option value="DNI">DNI</option>
                          </select>
                          {fieldErrors.externalType ? <p className="error">{fieldErrors.externalType}</p> : null}
                        </div>
                        <div className={`field span-4 ${fieldErrors.externalNumber ? 'invalid' : ''}`} data-field="externalNumber">
                          <label htmlFor="externalNumber">{tx('Buscar proveedor externo por RUC o DNI *')}</label>
                          <input
                            id="externalNumber"
                            className="control"
                            inputMode="numeric"
                            value={externalNumber}
                            disabled={!externalType}
                            placeholder={externalType === 'DNI' ? tx('8 dígitos') : tx('11 dígitos')}
                            onChange={(event) => {
                              setExternalNumber(onlyDigits(event.target.value, externalType === 'DNI' ? 8 : 11))
                              setLookupResult(null)
                              setExternalConfirmed(false)
                              setLookupError(null)
                            }}
                          />
                          {fieldErrors.externalNumber ? <p className="error">{fieldErrors.externalNumber}</p> : null}
                        </div>
                        <div className="field span-4 lookup-action">
                          <label>{tx('&nbsp;')}</label>
                          <button type="button" className="btn secondary" disabled={lookupBusy || !form.companyId} onClick={() => void
  lookupExternal()}>
                            {lookupBusy ? tx('Consultando documento...') : tx('Buscar')}
                          </button>
                        </div>
                        {lookupError ? <p className="field full error">{lookupError}</p> : null}
                        {lookupResult ? (
                          <div className="field full">
                            <div className="selected-provider external">
                              <div>
                                <strong>{lookupResult.name}</strong>
                                <small>{lookupResult.documentType} {lookupResult.documentNumber}{lookupResult.status ? ` · ${lookupResult.status}` : ''} {tx('· Consulta')} {lookupResult.source}</small>
                                {lookupResult.registeredMatch ? <small>{tx('Este documento ya existe como proveedor registrado:')} {lookupResult.registeredMatch.legalName}.</small> : null}
                              </div>
                              {externalConfirmed ? (
                                <span className="confirmed-tag">{tx('Proveedor externo confirmado. No se creará una ficha en Proveedores.')}</span>
                              ) : (
                                <button type="button" onClick={() => { setExternalConfirmed(true); setFieldErrors((current) => ({ ...current, provider: '' })) }}>{tx('Confirmar proveedor')}</button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <p className="field full provider-status">{tx('Selecciona el tipo e ingresa el número de documento.')}</p>
                        )}
                        {fieldErrors.provider ? <p className="field full error">{fieldErrors.provider}</p> : null}
                      </>
                    )}
                    <div className={`field span-4 ${fieldErrors.documentType ? 'invalid' : ''}`} data-field="documentType">
                      <label htmlFor="documentType">{tx('Tipo de documento *')}</label>
                      <select id="documentType" className="control" disabled={serviceLocked} value={form.documentType} onChange={(event) => setForm((current) => ({ ...current, documentType: event.target.value }))}>
                        <option value="">{tx('Seleccionar tipo')}</option>
                        {DOCUMENT_TYPES.map((item) => <option key={item} value={item}>{tx(item)}</option>)}
                      </select>
                      {fieldErrors.documentType ? <p className="error">{fieldErrors.documentType}</p> : null}
                    </div>
                    <div className={`field span-8 ${fieldErrors.documentNumber ? 'invalid' : ''}`} data-field="documentNumber">
                      <label htmlFor="documentNumber">{tx('N.º de factura / recibo')} <span className="optional">{tx('Opcional según comprobante')}</span></label>
                      <input id="documentNumber" className="control" disabled={serviceLocked} value={form.documentNumber} placeholder={tx('Serie y número del comprobante')} onChange={(event) => setForm((current) => ({ ...current, documentNumber: event.target.value }))} />
                      {fieldErrors.documentNumber ? <p className="error">{fieldErrors.documentNumber}</p> : null}
                    </div>
                  </div>
                </section>

                <section className="section">
                  <div className="sectionhead"><span className="step">02</span><div><h3>{tx('Detalle del servicio contratado')}</h3><p>{tx('Describe el servicio o concepto y registra sus fechas y periodo.')}</p></div><div className="sectionline" /></div>
                  <div className="grid">
                    <div className={`field span-4 ${fieldErrors.modelReference ? 'invalid' : ''}`} data-field="modelReference">
                      <label htmlFor="modelReference">{tx('Modelo / marca / código')} <span className="optional">{tx('Opcional')}</span></label>
                      <input id="modelReference" className="control" disabled={serviceLocked} value={form.modelReference} onChange={(event) => setForm((current) => ({ ...current, modelReference: event.target.value }))} />
                      {fieldErrors.modelReference ? <p className="error">{fieldErrors.modelReference}</p> : null}
                    </div>
                    <div className={`field span-8 ${fieldErrors.serviceDescription ? 'invalid' : ''}`} data-field="serviceDescription">
                      <label htmlFor="serviceDescription">{tx('Servicio contratado *')}</label>
                      <input id="serviceDescription" className="control" disabled={serviceLocked} value={form.serviceDescription} onChange={(event) => setForm((current) => ({ ...current, serviceDescription: event.target.value }))} />
                      {fieldErrors.serviceDescription ? <p className="error">{fieldErrors.serviceDescription}</p> : null}
                    </div>
                    <div className={`field span-4 ${fieldErrors.issueDate ? 'invalid' : ''}`} data-field="issueDate">
                      <label htmlFor="issueDate">{tx('Fecha de emisión')} <span className="optional">{tx('Opcional')}</span></label>
                      <input id="issueDate" className="control" type="date" disabled={serviceLocked} value={form.issueDate} onChange={(event) => setForm((current) => ({ ...current, issueDate: event.target.value }))} />
                      {fieldErrors.issueDate ? <p className="error">{fieldErrors.issueDate}</p> : null}
                    </div>
                    <div className={`field span-4 ${fieldErrors.dueDate ? 'invalid' : ''}`} data-field="dueDate">
                      <label htmlFor="dueDate">{tx('Fecha de vencimiento')} <span className="optional">{tx('Opcional')}</span></label>
                      <input id="dueDate" className="control" type="date" disabled={serviceLocked} value={form.dueDate} onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))} />
                      {fieldErrors.dueDate ? <p className="error">{fieldErrors.dueDate}</p> : null}
                    </div>
                    <div className={`field span-4 ${fieldErrors.period ? 'invalid' : ''}`} data-field="period">
                      <label htmlFor="period">{tx('Periodo')} <span className="optional">{tx('Opcional')}</span></label>
                      <input id="period" className="control" disabled={serviceLocked} value={form.period} placeholder={tx('Ej. JULIO 2026')} onChange={(event) => setForm((current) => ({ ...current, period: event.target.value }))} />
                      {fieldErrors.period ? <p className="error">{fieldErrors.period}</p> : null}
                    </div>
                  </div>
                </section>

                <section className="section">
                  <div className="sectionhead"><span className="step">03</span><div><h3>{tx('Importe y pago')}</h3><p>{tx('Registra el monto y, cuando corresponda, los datos de cancelación.')}</p></div><div className="sectionline" /></div>
                  <div className="grid">
                    <div className={`field span-4 ${fieldErrors.amount ? 'invalid' : ''}`} data-field="amount">
                      <label htmlFor="amount">{tx('Monto *')}</label>
                      <div className="amount-wrap">
                        <span>{'S/'}</span>
                        <input id="amount" className="control" inputMode="decimal" disabled={serviceLocked} value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: onlyAmount(event.target.value) }))} />
                      </div>
                      {fieldErrors.amount ? <p className="error">{fieldErrors.amount}</p> : null}
                    </div>
                    <div className={`field span-4 ${fieldErrors.paymentDate ? 'invalid' : ''}`} data-field="paymentDate">
                      <label htmlFor="paymentDate">{tx('Fecha de pago')} <span className="optional">{tx('Opcional si está pendiente')}</span></label>
                      <input id="paymentDate" className="control" type="date" disabled={serviceLocked} value={form.paymentDate} onChange={(event) => setForm((current) => ({ ...current, paymentDate: event.target.value }))} />
                      {fieldErrors.paymentDate ? <p className="error">{fieldErrors.paymentDate}</p> : null}
                    </div>
                    <div className={`field span-4 ${fieldErrors.paymentMethod ? 'invalid' : ''}`} data-field="paymentMethod">
                      <label htmlFor="paymentMethod">{tx('Medio de pago')} <span className="optional">{tx('Opcional si está pendiente')}</span></label>
                      <select id="paymentMethod" className="control" disabled={serviceLocked} value={form.paymentMethod} onChange={(event) => setForm((current) => ({ ...current, paymentMethod: event.target.value }))}>
                        <option value="">{tx('Seleccionar medio')}</option>
                        {PAYMENT_METHODS.map((item) => <option key={item} value={item}>{tx(item)}</option>)}
                      </select>
                      {fieldErrors.paymentMethod ? <p className="error">{fieldErrors.paymentMethod}</p> : null}
                    </div>
                    <div className={`field full ${fieldErrors.observations ? 'invalid' : ''}`} data-field="observations">
                      <label htmlFor="observations">{tx('Observaciones')} <span className="optional">{tx('Opcional')}</span></label>
                      <textarea id="observations" className="control area" disabled={serviceLocked} value={form.observations} onChange={(event) => setForm((current) => ({ ...current, observations: event.target.value }))} />
                      {fieldErrors.observations ? <p className="error">{fieldErrors.observations}</p> : null}
                    </div>
                  </div>
                </section>
              </div>
              <div className="footer">
                <div className="footnote">{tx('Los datos se registrarán en la empresa seleccionada y quedarán sujetos a los permisos de tu cuenta.')}</div>
                <div className="actions">
                  <button type="button" className="btn ghost" onClick={closeForm}>{tx('Cancelar')}</button>
                  <button type="button" className="btn secondary" onClick={resetForm}>{tx('Limpiar')}</button>
                  <button type="submit" className="btn primary" disabled={busy}>
                    {busy ? tx('Guardando…') : tx('Guardar registro →')}
                  </button>
                </div>
              </div>
            </form>
          </>
        )}

        <div className={`drawer-backdrop ${selected ? 'open' : ''}`} onClick={closeDrawer} />
        <aside className={`detail-drawer ${selected ? 'open' : ''} ${editing ? 'editing' : ''}`} aria-hidden={!selected} aria-label={tx('Detalle del servicio')}>
          {selected ? (
            <>
              <div className="drawer-head">
                <div>
                  <span className="drawer-kicker">{editing ? tx('EDICIÓN DEL REGISTRO') : tx('FICHA DEL REGISTRO')}</span>
                  <h2>{selected.serviceDescription}</h2>
                  <p>{providerLabel(selected)} · {selected.documentNumber || tx('Sin comprobante')}</p>
                </div>
                <button type="button" className="drawer-close" aria-label={tx('Cerrar')} onClick={closeDrawer}>×</button>
              </div>
              <div className="drawer-body">
                {editing ? (
                  <div className="drawer-edit-grid">
                    <label>{tx('Servicio contratado')}<input value={editForm.serviceDescription} onChange={(event) => setEditForm((current) => ({ ...current, serviceDescription: event.target.value }))} />{editErrors.serviceDescription ? <small className="error">{editErrors.serviceDescription}</small> : null}</label>
                    <label>{tx('Tipo de documento')}
                      <select value={editForm.documentType} onChange={(event) => setEditForm((current) => ({ ...current, documentType: event.target.value }))}>
                        {DOCUMENT_TYPES.map((item) => <option key={item} value={item}>{tx(item)}</option>)}
                      </select>
                    </label>
                    <label>{tx('N.º de comprobante')}<input value={editForm.documentNumber} onChange={(event) => setEditForm((current) => ({ ...current, documentNumber: event.target.value }))} />{editErrors.documentNumber ? <small className="error">{editErrors.documentNumber}</small> : null}</label>
                    <label>{tx('Modelo / marca / código')}<input value={editForm.modelReference} onChange={(event) => setEditForm((current) => ({ ...current, modelReference: event.target.value }))} /></label>
                    <label>{tx('Fecha de emisión')}<input type="date" value={editForm.issueDate} onChange={(event) => setEditForm((current) => ({ ...current, issueDate: event.target.value }))} />{editErrors.issueDate ? <small className="error">{editErrors.issueDate}</small> : null}</label>
                    <label>{tx('Fecha de vencimiento')}<input type="date" value={editForm.dueDate} onChange={(event) => setEditForm((current) => ({ ...current, dueDate: event.target.value }))} />{editErrors.dueDate ? <small className="error">{editErrors.dueDate}</small> : null}</label>
                    <label>{tx('Periodo')}<input value={editForm.period} onChange={(event) => setEditForm((current) => ({ ...current, period: event.target.value }))} /></label>
                    <label>{tx('Monto')}<input inputMode="decimal" value={editForm.amount} onChange={(event) => setEditForm((current) => ({ ...current, amount: onlyAmount(event.target.value) }))} />{editErrors.amount ? <small className="error">{editErrors.amount}</small> : null}</label>
                    <label>{tx('Fecha de pago')}<input type="date" value={editForm.paymentDate} onChange={(event) => setEditForm((current) => ({ ...current, paymentDate: event.target.value }))} />{editErrors.paymentDate ? <small className="error">{editErrors.paymentDate}</small> : null}</label>
                    <label>{tx('Medio de pago')}
                      <select value={editForm.paymentMethod} onChange={(event) => setEditForm((current) => ({ ...current, paymentMethod: event.target.value }))}>
                        <option value="">{tx('Sin medio')}</option>
                        {PAYMENT_METHODS.map((item) => <option key={item} value={item}>{tx(item)}</option>)}
                      </select>
                    </label>
                    <label className="full">{tx('Observaciones')}<textarea value={editForm.observations} onChange={(event) => setEditForm((current) => ({ ...current, observations: event.target.value }))} /></label>
                  </div>
                ) : (
                  <>
                    <div className="drawer-summary"><small>{'PROVEEDOR'}</small><strong>{providerLabel(selected)}</strong></div>
                    <section className="drawer-section">
                      <h3>{tx('Identificación y proveedor')}</h3>
                      <div className="detail-grid">
                        <Detail label={tx('Modalidad')} value={selected.providerType === 'EXTERNAL' ? tx('Proveedor externo') : tx('Proveedor registrado')} />
                        <Detail label={tx('Proveedor')} value={selected.supplier?.name} />
                        <Detail label={tx('Empresa responsable')} value={selected.company?.legalName} />
                        <Detail label={tx('RUC / DNI')} value={selected.supplier?.documentNumber ? `${selected.supplier.documentType || ''} ${selected.supplier.documentNumber}`.trim() : null} />
                        <Detail label={tx('Estado / condición')} value={selected.externalProviderStatus} />
                        <Detail label={tx('Tipo de documento')} value={selected.documentType} />
                        <Detail label={tx('Número de comprobante')} value={selected.documentNumber} />
                      </div>
                    </section>
                    <section className="drawer-section">
                      <h3>{tx('Detalle del servicio')}</h3>
                      <div className="detail-grid">
                        <Detail label={tx('Servicio contratado')} value={selected.serviceDescription} />
                        <Detail label={tx('Modelo / marca / código')} value={selected.modelReference} />
                        <Detail label={tx('Fecha de emisión')} value={formatDate(selected.issueDate)} />
                        <Detail label={tx('Fecha de vencimiento')} value={formatDate(selected.dueDate)} />
                        <Detail label={tx('Periodo')} value={selected.period} />
                      </div>
                    </section>
                    <section className="drawer-section">
                      <h3>{tx('Importe y pago')}</h3>
                      <div className="detail-grid">
                        <Detail label={tx('Monto')} value={selected.amount} />
                        <Detail label={tx('Fecha de pago')} value={formatDate(selected.paymentDate)} />
                        <Detail label={tx('Medio de pago')} value={selected.paymentMethod} />
                        <Detail label={tx('Estado de pago')} value={selected.paymentStatus === 'PAID' ? tx('Pagado') : tx('Pendiente')} />
                        <Detail label={tx('Observaciones')} value={selected.observations} />
                        <Detail label={tx('Registrado por')} value={selected.createdBy?.name} />
                      </div>
                    </section>
                  </>
                )}
              </div>
              <div className="drawer-foot">
                <span className="drawer-mode-note">{editing ? tx('Modifica los campos permitidos y guarda los cambios.') : tx('Acciones disponibles según permisos.')}</span>
                {canManage ? (
                  editing ? (
                    <div className="drawer-actions">
                      <button type="button" className="btn secondary compact" onClick={() => setEditing(false)}>{tx('Cancelar')}</button>
                      <button type="button" className="btn primary compact" disabled={busy} onClick={() => void
  saveEdit()}>{tx('Guardar cambios')}</button>
                    </div>
                  ) : (
                    <div className="drawer-actions">
                      <button type="button" className="btn danger compact" disabled={busy} onClick={() => void
  removeSelected()}>{tx('Eliminar')}</button>
                      <button type="button" className="btn primary compact" onClick={startEdit}>{tx('Editar registro')}</button>
                    </div>
                  )
                ) : null}
              </div>
            </>
          ) : null}
        </aside>
        <ServiceExportModal
          open={exportOpen}
          listFilters={{ q, companyId: companyFilter, listPaymentStatus: statusFilter }}
          onClose={() => {
            setExportOpen(false)
            window.setTimeout(() => exportRef.current?.focus(), 0)
          }}
          onDone={(message) => setNotice(message)}
        />
        {dialog}
      </div>
  )
  if (embedded)
  return page
  return (
    <Workspace title={view === 'form' ? tx('Registrar servicio') : tx('Servicios y planes')}>
      {page}
    </Workspace>
  )
}

function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="detail-item">
      <small>{label}</small>
      <strong>{value?.trim() ? value : '—'}</strong>
    </div>
  )
}

function DownloadGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v12" />
      <path d="m7 12 5 5 5-5" />
      <path d="M5 20h14" />
    </svg>
  )
}
