import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { Workspace } from '../shell/Workspace.tsx'
import type { Employee } from './employee-pages.tsx'
import { ViewModeToggle } from '../shell/view-mode-toggle.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './personnel-directory.css'
import { tx } from '../../shared/i18n/i18n.tsx'

interface CompanyOption { companyId: string; legalName: string }
interface AreaOption { id: string; name: string; companyId: string }
interface Chips { all: number; active: number; inactive: number; suspended: number; terminated: number }
interface Summary { registered: number; active: number; inactive: number; companies: number }
interface Directory {
  items: Employee[]
  total: number
  page: number
  pageSize: number
  summary: Summary
  chips: Chips
  areas: AreaOption[]
  areaSummary?: Array<{ areaId: string | null; name: string; companyId: string | null; total: number; active: number }>
}

const COLUMNS = [
  { key: 'document', label: 'Documento' },
  { key: 'company', label: 'Empresa' },
  { key: 'area', label: 'Área / cargo' },
  { key: 'type', label: 'Vínculo' },
  { key: 'status', label: 'Estado' },
] as const

type ColumnKey = (typeof COLUMNS)[number]['key']

export function PersonnelDirectory({ companies, canManage, canViewSensitive = false, notice, revision, onCreate, onEdit, embedded = false }: {
  companies: CompanyOption[]
  canManage: boolean
  canViewSensitive?: boolean
  notice: string | null
  revision: number
  onCreate: () => void
  onEdit: (row: Employee) => void
  embedded?: boolean
}) {
  const { ask, dialog } = useConfirmDialog()
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [status, setStatus] = useState('')
  const [areaId, setAreaId] = useState('')
  const [page, setPage] = useState(1)
  const [view, setView] = useState<'list' | 'blocks'>('list')
  const [columns, setColumns] = useState<Record<ColumnKey, boolean>>({ document: true, company: true, area: true, type: true, status: true })
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)
  const [detail, setDetail] = useState<Employee | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [confirm, setConfirm] = useState<'ACTIVE' | 'INACTIVE' | null>(null)
  const [busy, setBusy] = useState(false)
  const [data, setData] = useState<Directory | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [actionNote, setActionNote] = useState<string | null>(null)
  const columnsRef = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const menuId = useId()

  useEffect(() => {
    const stored = localStorage.getItem('hisp-staff-columns')
    if (!stored) return
    try {
      const parsed = JSON.parse(stored) as Partial<Record<ColumnKey, boolean>>
      setColumns((current) => ({ ...current, ...parsed }))
    } catch { /* la preferencia inválida se ignora */ }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(search.trim()); setPage(1) }, 400)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '10' })
    if (query) params.set('q', query)
    if (companyId) params.set('companyId', companyId)
    if (status) params.set('status', status)
    if (areaId) params.set('areaId', areaId)
    let active = true
    setLoading(true)
    setError(null)
    void
  apiClient.getJson(`/api/v1/employees?${params.toString()}`).then((body) => {
      if (!active) return
      if (!isDirectory(body)) { setError(tx('La respuesta del directorio no es válida.')); return }
      setData(body)
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el directorio.'))
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [query, companyId, status, areaId, page, revision, reload])

  useEffect(() => { setSelected([]) }, [query, companyId, status, areaId, page])

  async function removeEmployee(row: Employee) {
    if (!(await ask({ title: tx('Eliminar ficha de personal'), body: tx('La ficha dejará de mostrarse en el directorio. El historial laboral se conservará.'), record: `${row.documentType} ${row.documentNumber} — ${fullName(row)}`, confirmLabel: tx('Eliminar'), tone: 'danger' }))) return
    try {
      await apiClient.deleteJson(`/api/v1/employees/${row.id}`)
      setDetail(null)
      setReload((value) => value + 1)
      setActionNote('Ficha de personal eliminada.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo eliminar la ficha.'))
    }
  }

  useEffect(() => {
    if (!detail && !bulkOpen) return
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (bulkOpen) { setBulkOpen(false); setConfirm(null); return }
      setDetail(null)
      opener.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [detail, bulkOpen])

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      if (columnsRef.current && !columnsRef.current.contains(event.target as Node)) setColumnsOpen(false)
    }
    window.addEventListener('pointerdown', onPointer)
    return () => window.removeEventListener('pointerdown', onPointer)
  }, [])

  const items = data?.items ?? []
  const summary = data?.summary ?? { registered: 0, active: 0, inactive: 0, companies: 0 }
  const chips = data?.chips ?? { all: 0, active: 0, inactive: 0, suspended: 0, terminated: 0 }
  const areas = (data?.areas ?? []).filter((area) => !companyId || area.companyId === companyId)
  const allChecked = items.length > 0 && items.every((row) => selected.includes(row.id))

  function toggleColumn(key: ColumnKey, checked: boolean) {
    const next = { ...columns, [key]: checked }
    setColumns(next)
    localStorage.setItem('hisp-staff-columns', JSON.stringify(next))
  }

  function togglePerson(id: string, checked: boolean) {
    setSelected((current) => checked ? [...current, id] : current.filter((item) => item !== id))
  }

  function openDetail(row: Employee, source: HTMLElement) {
    opener.current = source
    setDetail(row)
  }

  function closeDetail() {
    setDetail(null)
    opener.current?.focus()
  }

  async function applyStatus(next: 'ACTIVE' | 'INACTIVE') {
    setBusy(true)
    setActionNote(null)
    try {
      const body = await apiClient.postJson('/api/v1/employees/bulk', { ids: selected, employmentStatus: next })
      const result = body as { updated?: string[]; failed?: Array<{ message: string }> }
      const done = result.updated?.length ?? 0
      const failed = result.failed?.length ?? 0
      setActionNote(failed ? tx('Se actualizaron {v0} fichas. {v1} no se pudieron cambiar.', { v0: done, v1: failed }) : tx('Se actualizaron {v0} fichas.', { v0: done }))
      setConfirm(null)
      setBulkOpen(false)
      setSelected([])
      setPage(1)
      const refresh = new URLSearchParams({ page: '1', pageSize: '10' })
      if (query) refresh.set('q', query)
      if (companyId) refresh.set('companyId', companyId)
      if (status) refresh.set('status', status)
      if (areaId) refresh.set('areaId', areaId)
      const loaded = await apiClient.getJson(`/api/v1/employees?${refresh.toString()}`)
      if (isDirectory(loaded)) setData(loaded)
    } catch (caught) {
      setActionNote(caught instanceof ApiError ? caught.message : tx('No se pudo completar la acción grupal.'))
    } finally {
      setBusy(false)
    }
  }

  function exportSelection() {
    const rows = items.filter((row) => selected.includes(row.id))
    const header = ['Nombre', 'Documento', 'Empresa', tx('Área'), 'Cargo', tx('Vínculo'), 'Estado', 'Correo', tx('Teléfono')]
    const lines = rows.map((row) => [fullName(row), `${row.documentType} ${row.documentNumber}`, row.companyName, row.areaName ?? '', row.jobTitle, row.employmentType ?? '', statusLabel(row.employmentStatus), emailOf(row), phoneOf(row)])
    const csv = [header, ...lines].map((line) => line.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(';')).join('\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset="utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'personal-seleccionado.csv'
    link.click()
    URL.revokeObjectURL(url)
    setBulkOpen(false)
  }

  const body = (
      <div className={embedded ? undefined : 'hisp-staff'}>
        {embedded ? null : (
        <div className="page-head">
          <div>
            <div className="eyebrow">{tx('Gestión de personas')}</div>
            <h1>{tx('Directorio de personal')}</h1>
            <p>{tx('Administra la información del equipo, su vínculo laboral y estado en cada empresa.')}</p>
          </div>
          {canManage ? <button type="button" className="primary" onClick={onCreate}>{tx('+ Agregar personal')}</button> : null}
        </div>
        )}
        {notice ? <p className="notice">{notice}</p> : null}
        {actionNote ? <p className="notice">{actionNote}</p> : null}
        {error ? <p className="alert" role="alert">{error} <button type="button" className="soft-btn" onClick={() => setReload((value) => value + 1)}>{tx('Reintentar')}</button></p> : null}
        <section className="stats" aria-label={tx('Indicadores de personal')}>
          {loading && !data ? Array.from({ length: 4 }, (_, index) => <div key={index} className="skeleton" />) : (
            <>
              <Stat label={tx('Personal registrado')} value={summary.registered} note="Fichas registradas en el directorio" icon="♙" />
              <Stat label={tx('Personal activo')} value={summary.active} note="Vínculos laborales vigentes" icon="✓" />
              <Stat label={tx('Personal inactivo')} value={summary.inactive} note="Fichas no activas" icon="Ⅱ" />
              <Stat label={tx('Empresas con personal')} value={summary.companies} note="Empresas representadas en el directorio" icon="▦" />
            </>
          )}
        </section>
        <section className="panel toolbar">
          <label className="search">
            <span aria-hidden="true">⌕</span>
            <input value={search} placeholder={tx('Buscar por nombre, documento, cargo o empresa…')} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <select className="filter" aria-label={tx('Empresa')} value={companyId} onChange={(event) => { setCompanyId(event.target.value); setAreaId(''); setPage(1) }}>
            <option value="">{tx('Todas las empresas')}</option>
            {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
          </select>
          <select className="filter" aria-label={tx('Estado')} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
            <option value="">{tx('Todos los estados')}</option>
            <option value="ACTIVE">{tx('Activo')}</option>
            <option value="INACTIVE">{tx('Inactivo')}</option>
            <option value="SUSPENDED">{tx('Suspendido')}</option>
            <option value="TERMINATED">{tx('Cesado')}</option>
          </select>
          <select className="filter" aria-label={tx('Área')} value={areaId} onChange={(event) => { setAreaId(event.target.value); setPage(1) }}>
            <option value="">{tx('Todas las áreas')}</option>
            {areas.map((area) => {
              const repeated = areas.some((other) => other.id !== area.id && other.name.toLocaleLowerCase('es') === area.name.toLocaleLowerCase('es'))
              const company = companies.find((item) => item.companyId === area.companyId)
  return <option key={area.id} value={area.id}>{repeated && company ? `${area.name} · ${company.legalName}` : area.name}</option>
            })}
            <option value="none">{tx('Sin área')}</option>
          </select>
          <div className="tool-right">
            <div className="columns-wrap" ref={columnsRef}>
              <button type="button" className="soft-btn" aria-expanded={columnsOpen} aria-controls={menuId} disabled={view !== 'list'} onClick={() => setColumnsOpen((open) => !open)}>{tx('Columnas')}</button>
              {columnsOpen && view === 'list' ? (
                <div className="columns-menu" id={menuId}>
                  <strong>{tx('Columnas visibles')}</strong>
                  {COLUMNS.map((column) => (
                    <label key={column.key}><input type="checkbox" checked={columns[column.key]} onChange={(event) => toggleColumn(column.key, event.target.checked)} /> {tx(column.label)}</label>
                  ))}
                </div>
              ) : null}
            </div>
            <ViewModeToggle listActive={view === 'list'} onList={() => setView('list')} onBlocks={() => setView('blocks')} />
          </div>
        </section>
        {data?.areaSummary ? (
          <details className="panel area-summary">
            <summary>{tx('Resumen de personal por área')}</summary>
            <div className="table-wrap">
              <table>
                <thead><tr><th>{tx('Área')}</th>{!companyId && companies.length > 1 ? <th>{tx('Empresa')}</th> : null}<th>{tx('Trabajadores')}</th><th>{tx('Activos')}</th></tr></thead>
                <tbody>
                  {data.areaSummary.map((area) => (
                    <tr key={`${area.areaId ?? 'none'}:${area.companyId ?? ''}`}>
                      <td><button type="button" className="area-summary-link" onClick={() => { setAreaId(area.areaId ?? 'none'); setPage(1) }}>{area.name}</button></td>
                      {!companyId && companies.length > 1 ? <td>{area.companyId ? companies.find((company) => company.companyId === area.companyId)?.legalName ?? '' : ''}</td> : null}
                      <td>{area.total}</td>
                      <td>{area.active}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" className="soft-btn" onClick={() => {
              const header = [tx('Área'), 'Empresa', 'Trabajadores', 'Activos']
              const lines = (data.areaSummary ?? []).map((area) => [area.name, area.companyId ? companies.find((company) => company.companyId === area.companyId)?.legalName ?? '' : '', String(area.total), String(area.active)])
              const csv = [header, ...lines].map((line) => line.map((cell) => `"${(/^[=+@-]/.test(cell) ? "'" + cell : cell).replaceAll('"', '""')}"`).join(';')).join('\n')
              const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset="utf-8' }))
              const link = document.createElement('a')
              link.href = url
              link.download = 'personal-por-area.csv'
              link.click()
              URL.revokeObjectURL(url)
            }}>{tx('Exportar resumen por área')}</button>
          </details>
        ) : null}
        <div className="countline">
          <div className="pills">
            <Chip label={tx('Todos')} count={chips.all} selected={status === ''} onClick={() => { setStatus(''); setPage(1) }} />
            <Chip label={tx('Activos')} count={chips.active} selected={status === 'ACTIVE'} onClick={() => { setStatus('ACTIVE'); setPage(1) }} />
            <Chip label={tx('Inactivos')} count={chips.inactive} selected={status === 'INACTIVE'} onClick={() => { setStatus('INACTIVE'); setPage(1) }} />
            <Chip label={tx('Suspendidos')} count={chips.suspended} selected={status === 'SUSPENDED'} onClick={() => { setStatus('SUSPENDED'); setPage(1) }} />
            <Chip label={tx('Cesados')} count={chips.terminated} selected={status === 'TERMINATED'} onClick={() => { setStatus('TERMINATED'); setPage(1) }} />
          </div>
          <span>{tx('Mostrando')} {items.length} de {data?.total ?? 0} registros</span>
        </div>
        {selected.length > 0 ? (
          <div className="bulkbar">
            <strong>{selected.length} {'personas seleccionadas'}</strong>
            <button type="button" onClick={() => setBulkOpen(true)}>{tx('Acciones grupales')}</button>
            <button type="button" onClick={() => setSelected([])}>{tx('Cancelar selección')}</button>
          </div>
        ) : null}
        {items.length === 0 && !loading && !error ? (
          <div className="empty"><b>{tx('No se encontraron registros')}</b><p>{tx('Ajusta los filtros o registra una nueva ficha de personal.')}</p></div>
        ) : loading && !data ? (
          <div className="table-wrap"><div className="skeleton row" /><div className="skeleton row" /><div className="skeleton row" /></div>
        ) : view === 'list' ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="select-cell"><input type="checkbox" aria-label={tx('Seleccionar los registros visibles')} checked={allChecked} onChange={(event) => setSelected(event.target.checked ? items.map((row) => row.id) : [])} /></th>
                  <th>{tx('Personal')}</th>
                  {columns.document ? <th>{tx('Documento')}</th> : null}
                  {columns.company ? <th>{tx('Empresa')}</th> : null}
                  {columns.area ? <th>{tx('Área / cargo')}</th> : null}
                  {columns.type ? <th>{tx('Vínculo')}</th> : null}
                  {columns.status ? <th>{tx('Estado')}</th> : null}
                  <th>{tx('Acciones')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <Fragment key={row.id}>
                    <tr>
                      <td className="select-cell"><input type="checkbox" aria-label={tx('Seleccionar {v0}', { v0: fullName(row) })} checked={selected.includes(row.id)} onChange={(event) => togglePerson(row.id, event.target.checked)} /></td>
                      <td>
                        <div className="person">
                          <StaffPhoto id={row.id} name={fullName(row)} hasPhoto={row.hasPhoto} />
                          <div><strong>{fullName(row)}</strong><small>{emailOf(row)}</small></div>
                        </div>
                      </td>
                      {columns.document ? <td>{row.documentType} {row.documentNumber}</td> : null}
                      {columns.company ? <td>{row.companyName}</td> : null}
                      {columns.area ? <td><b>{row.areaName || tx('No registrado')}</b><span className="sub">{row.jobTitle}</span></td> : null}
                      {columns.type ? <td>{row.employmentType || tx('No registrado')}</td> : null}
                      {columns.status ? <td><Status value={row.employmentStatus} /></td> : null}
                      <td>
                        <div className="person">
                          <button type="button" className="icon-btn" title={tx('Ver ficha completa')} onClick={(event) => openDetail(row, event.currentTarget)}>↗</button>
                          {canManage ? <button type="button" className="icon-btn" title={tx('Editar')} onClick={() => onEdit(row)}>✎</button> : null}
                          <button type="button" className="icon-btn" title={tx('Desplegar información')} aria-expanded={expanded === row.id} onClick={() => setExpanded((current) => current === row.id ? null : row.id)}>⌄</button>
                        </div>
                      </td>
                    </tr>
                    {expanded === row.id ? (
                      <tr className="expand" key={`${row.id}-more`}>
                        <td colSpan={3 + Number(columns.document) + Number(columns.company) + Number(columns.area) + Number(columns.type) + Number(columns.status)}>
                          <div className="expand-content">
                            <Field label={tx('Correo')} value={emailOf(row)} />
                            <Field label={tx('Teléfono')} value={phoneOf(row)} />
                            <Field label={tx('Fecha de ingreso')} value={dateLabel(row.employmentStartDate)} />
                            <Field label={tx('Modalidad')} value={row.workModality || tx('No registrado')} />
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="cards">
            {items.map((row) => (
              <article className="person-card" key={row.id}>
                <div className="card-cover">
                  <AreaCover areaId={row.areaId} hasCover={Boolean(row.hasAreaCover)} updatedAt={row.areaCoverUpdatedAt ?? null} />
                  <label className="card-select"><input type="checkbox" aria-label={tx('Seleccionar {v0}', { v0: fullName(row) })} checked={selected.includes(row.id)} onChange={(event) => togglePerson(row.id, event.target.checked)} /></label>
                </div>
                <div className="card-profile">
                  <StaffPhoto id={row.id} name={fullName(row)} hasPhoto={row.hasPhoto} large />
                  <div className="card-person-name"><strong>{fullName(row)}</strong><small>{row.documentType} {row.documentNumber}</small></div>
                </div>
                <div className="card-body">
                  <div className="card-badges"><Status value={row.employmentStatus} /><span>{row.companyName}</span></div>
                  <div className="card-role"><strong>{row.jobTitle}</strong> · {row.areaName || tx('Sin área')}</div>
                  <div className="card-meta">
                    <Field label={tx('Vínculo')} value={row.employmentType || tx('No registrado')} />
                    <Field label={tx('Modalidad')} value={row.workModality || tx('No registrado')} />
                  </div>
                  <div className="card-footer">
                    <small>{emailOf(row)}</small>
                    <button type="button" className="soft-btn" onClick={(event) => openDetail(row, event.currentTarget)}>{tx('Ver ficha completa')}</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        {data && data.total > data.pageSize ? (
          <div className="pager">
            <button type="button" className="soft-btn" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>{tx('Anterior')}</button>
            <span>{tx('Página')} {data.page}</span>
            <button type="button" className="soft-btn" disabled={page * data.pageSize >= data.total} onClick={() => setPage((current) => current + 1)}>{tx('Siguiente')}</button>
          </div>
        ) : null}
        {detail ? (
          <>
            <button type="button" className="backdrop" aria-label={tx('Cerrar ficha')} onClick={closeDetail} />
            <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="staff-detail-title">
              <div className="drawer-head">
                <div><div className="eyebrow">{tx('Ficha de personal')}</div><h2 id="staff-detail-title">{tx('Detalle del trabajador')}</h2></div>
                <button type="button" className="close" onClick={closeDetail}>×</button>
              </div>
              <div className="drawer-body">
                <div className="profile-hero">
                  <StaffPhoto id={detail.id} name={fullName(detail)} hasPhoto={detail.hasPhoto} hero />
                  <div><h3>{fullName(detail)}</h3><p>{detail.jobTitle} · {detail.companyName}</p><div style={{ marginTop: 8 }}><Status value={detail.employmentStatus} /></div></div>
                </div>
                <div className="section-title">{tx('Identificación personal')}</div>
                <div className="detail-grid">
                  <Info label={tx('Documento')} value={`${detail.documentType} ${detail.documentNumber}`} />
                  <Info label={tx('Estado')} value={statusLabel(detail.employmentStatus)} />
                </div>
                <div className="section-title">{tx('Información de contacto')}</div>
                <div className="detail-grid">
                  <Info label={tx('Correo corporativo')} value={emailOf(detail)} />
                  <Info label={tx('Teléfono')} value={phoneOf(detail)} />
                </div>
                <div className="section-title">{tx('Información laboral')}</div>
                <div className="detail-grid">
                  <Info label={tx('Empresa')} value={detail.companyName} />
                  <Info label={tx('Área')} value={detail.areaName || tx('No registrado')} />
                  <Info label={tx('Cargo')} value={detail.jobTitle} />
                  <Info label={tx('Tipo de vínculo')} value={detail.employmentType || tx('No registrado')} />
                  <Info label={tx('Fecha de ingreso')} value={dateLabel(detail.employmentStartDate)} />
                  <Info label={tx('Modalidad')} value={detail.workModality || tx('No registrado')} />
                  <Info label={tx('Horario')} value={scheduleLabel(detail)} />
                </div>
                {canViewSensitive && detail.sensitive ? (
                  <>
                    <div className="section-title">{tx('Seguro y afiliación')}</div>
                    <div className="detail-grid">
                      <Info label={tx('Cobertura')} value={insuranceLabel(detail.sensitive.insurance?.coverageType)} />
                      <Info label={tx('Entidad aseguradora')} value={detail.sensitive.insurance?.providerName || tx('No registrado')} />
                      <Info label={tx('Póliza o afiliación')} value={detail.sensitive.insurance?.policyNumber || tx('No registrado')} />
                    </div>
                    <div className="section-title">{tx('Contactos de emergencia')}</div>
                    {([1, 2] as const).map((slot) => {
                      const contact = detail.sensitive?.emergencyContacts.find((item) => item.slot === slot)
  return (
                        <div className="detail-grid" key={slot}>
                          <Info label={tx('Contacto {v0}', { v0: slot })} value={contact ? `${contact.firstName} ${contact.paternalSurname} ${contact.maternalSurname ?? ''}`.trim() : tx('No registrado')} />
                          <Info label={tx('Parentesco')} value={contact ? relationshipLabel(contact.relationship) : tx('No registrado')} />
                          <Info label={tx('Teléfono')} value={contact?.phone ?? tx('No registrado')} />
                          <Info label={tx('Dirección o referencia')} value={contact?.address ?? tx('No registrado')} />
                        </div>
                      )
                    })}
                    <div className="section-title">{tx('Datos bancarios')}</div>
                    <div className="detail-grid">
                      <Info label={tx('Entidad bancaria')} value={detail.sensitive.bankAccount ? (detail.sensitive.bankAccount.bankName === 'OTHER' ? detail.sensitive.bankAccount.otherBankName ?? tx('Otra entidad') : bankLabel(detail.sensitive.bankAccount.bankName)) : tx('No registrado')} />
                      <Info label={tx('Tipo de cuenta')} value={detail.sensitive.bankAccount ? accountTypeLabel(detail.sensitive.bankAccount.accountType) : tx('No registrado')} />
                      <Info label={tx('Número de cuenta')} value={detail.sensitive.bankAccount?.accountNumber ?? tx('No registrado')} />
                      <Info label={tx('Moneda')} value={detail.sensitive.bankAccount ? detail.sensitive.bankAccount.currency === 'PEN' ? tx('Soles (PEN)') : tx('Dólares (USD)') : tx('No registrado')} />
                      <Info label="CCI" value={detail.sensitive.bankAccount?.cci ?? tx('No registrado')} />
                    </div>
                  </>
                ) : null}
                <div className="drawer-actions">
                  {canManage ? <button type="button" className="soft-btn" onClick={() => void
  removeEmployee(detail)}>{tx('Eliminar')}</button> : null}
                  {canManage ? <button type="button" className="primary" onClick={() => onEdit(detail)}>{tx('Editar ficha')}</button> : null}
                  <button type="button" className="soft-btn" onClick={closeDetail}>{tx('Cerrar')}</button>
                </div>
              </div>
            </aside>
          </>
        ) : null}
        {bulkOpen ? (
          <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget) setBulkOpen(false) }}>
            <div className="modal" role="dialog" aria-modal="true" aria-labelledby="bulk-title">
              <div className="modal-head"><h2 id="bulk-title">{tx('Acciones grupales')}</h2><button type="button" className="close" onClick={() => setBulkOpen(false)}>×</button></div>
              <div className="modal-body">
                <p>{tx('Selecciona una acción para las personas marcadas. Las operaciones definitivas deben validarse con los permisos del usuario.')}</p>
                {confirm ? <p>{tx('¿Confirma')} {confirm === 'ACTIVE' ? 'activar' : 'desactivar'} {selected.length} {tx('fichas?')}</p> : null}
                <div className="bulk-actions">
                  <button type="button" className="bulk-action" disabled={!canManage || busy} onClick={() => setConfirm('ACTIVE')}>{tx('Activar personal')}</button>
                  <button type="button" className="bulk-action" disabled={!canManage || busy} onClick={() => setConfirm('INACTIVE')}>{tx('Desactivar personal')}</button>
                  <button type="button" className="bulk-action" onClick={exportSelection}>{tx('Exportar selección')}</button>
                  <button type="button" className="bulk-action" disabled title={tx('La empresa se cambia desde la ficha de cada trabajador, porque el área pertenece a esa empresa.')}>{tx('Asignar empresa')}</button>
                </div>
              </div>
              <div className="modal-foot">
                {confirm ? <button type="button" className="primary" disabled={busy} onClick={() => void
  applyStatus(confirm)}>{busy ? tx('Actualizando…') : tx('Confirmar')}</button> : null}
                <button type="button" className="soft-btn" onClick={() => { setConfirm(null); setBulkOpen(false) }}>{tx('Cerrar')}</button>
              </div>
            </div>
          </div>
        ) : null}
        {dialog}
      </div>
  )
  return embedded ? body : <Workspace title={tx('Personal')}>{body}</Workspace>
}

function insuranceLabel(value?: string): string {
  return ({
    ESSALUD: 'EsSalud',
    SIS: 'SIS',
    EPS: 'EPS',
    PRIVATE: 'Seguro privado',
    SCTR: 'SCTR',
    OTHER: 'Otro',
    NONE: 'No cuenta con seguro',
  } as Record<string, string>)[value ?? ''] ?? tx('No registrado')
}

function relationshipLabel(value: string): string {
  return ({
    FATHER: 'Padre',
    MOTHER: 'Madre',
    SPOUSE: 'Cónyuge',
    SIBLING: 'Hermano/a',
    CHILD: 'Hijo/a',
    RELATIVE: 'Familiar',
    FRIEND: 'Amigo/a',
    OTHER: 'Otro',
  } as Record<string, string>)[value] ?? value
}

function bankLabel(value: string): string {
  return ({
    BCP: 'Banco de Crédito del Perú (BCP)',
    BBVA: 'BBVA Perú',
    SCOTIABANK: 'Scotiabank Perú',
    INTERBANK: 'Interbank',
    BANBIF: 'BanBif',
    PICHINCHA: 'Banco Pichincha',
    GNB: 'Banco GNB Perú',
    FALABELLA: 'Banco Falabella',
    RIPLEY: 'Banco Ripley',
    COMERCIO: 'Banco de Comercio',
    NACION: 'Banco de la Nación',
    CAJA_AREQUIPA: 'Caja Arequipa',
    CAJA_HUANCAYO: 'Caja Huancayo',
    CAJA_PIURA: 'Caja Piura',
    CAJA_CUSCO: 'Caja Cusco',
    CAJA_TRUJILLO: 'Caja Trujillo',
  } as Record<string, string>)[value] ?? value
}

function accountTypeLabel(value: string): string {
  return value === 'SAVINGS' ? tx('Ahorros') : value === 'CHECKING' ? tx('Corriente') : value
}

function Stat({ label, value, note, icon }: { label: string; value: number; note: string; icon: string }) {
  return <article className="stat"><div className="stat-top">{label}<span className="stat-icon" aria-hidden="true">{icon}</span></div><div className="stat-value">{value}</div><div className="stat-foot">{note}</div></article>
}

function Chip({ label, count, selected, onClick }: { label: string; count: number; selected: boolean; onClick: () => void }) {
  return <button type="button" className={`pill${selected ? ' selected' : ''}`} aria-pressed={selected} onClick={onClick}>{label} <b>{count}</b></button>
}

function Status({ value }: { value: string }) {
  const tone = value === 'ACTIVE' ? 'st-active' : value === 'INACTIVE' ? 'st-inactive' : value === 'SUSPENDED' ? 'st-suspended' : 'st-ended'
  return <span className={`status ${tone}`}>{statusLabel(value)}</span>
}

function Field({ label, value }: { label: string; value: string }) {
  return <div className="mini"><label>{label}</label><b>{value}</b></div>
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="detail"><label>{label}</label><b>{value}</b></div>
}

function AreaCover({ areaId, hasCover, updatedAt }: { areaId: string | null; hasCover: boolean; updatedAt: string | null }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!areaId || !hasCover) {
      setUrl(null)
      return
    }
    let active = true
    let objectUrl = ''
    void
  apiClient.getBlob(`/api/v1/organizational-areas/${areaId}/cover?v=${encodeURIComponent(updatedAt ?? '')}`).then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      if (active) setUrl(objectUrl)
    }).catch(() => { if (active) setUrl(null) })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [areaId, hasCover, updatedAt])
  return url ? <img className="card-cover-image" src={url} alt="" /> : <span className="card-cover-fallback" aria-hidden="true" />
}

function StaffPhoto({ id, name, hasPhoto, large = false, hero = false }: { id: string; name: string; hasPhoto: boolean; large?: boolean; hero?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!hasPhoto) return
    let active = true
    let objectUrl = ''
    void
  apiClient.getBlob(`/api/v1/employees/${id}/photo`).then((blob) => {
      objectUrl = URL.createObjectURL(blob)
      if (active) setUrl(objectUrl)
    }).catch(() => undefined)
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [hasPhoto, id])
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || 'P'
  const className = hero ? 'hero-photo' : large ? 'card-photo' : 'thumb'
  return url ? <span className={className}><img src={url} alt={tx('Fotografía de {v0}', { v0: name })} /></span> : <span className={className} aria-label={name}>{initials}</span>
}

function fullName(row: Employee): string {
  return [row.firstName, row.paternalSurname, row.maternalSurname].filter(Boolean).join(' ')
}

function emailOf(row: Employee): string {
  return row.corporateEmail || row.personalEmail || tx('No registrado')
}

function phoneOf(row: Employee): string {
  return row.corporatePhone || row.personalPhone || tx('No registrado')
}

function dateLabel(value: string | null): string {
  if (!value)
  return tx('No registrado')
  const [year, month, day] = value.slice(0, 10).split('-')
  return year && month && day ? `${day}/${month}/${year}` : tx('No registrado')
}

function scheduleLabel(row: Employee): string {
  if (row.workStartTime && row.workEndTime)
  return `${row.workStartTime}–${row.workEndTime}`
  const days = row.schedule?.days.filter((day) => day.working) ?? []
  if (!days.length)
  return tx('No registrado')
  const names = ['', 'Lun', 'Mar', tx('Mié'), 'Jue', 'Vie', tx('Sáb'), 'Dom']
  return days.map((day) => names[day.weekday] ?? '').filter(Boolean).join(', ')
}

function statusLabel(status: string): string {
  if (status === 'ACTIVE')
  return tx('Activo')
  if (status === 'INACTIVE')
  return tx('Inactivo')
  if (status === 'SUSPENDED')
  return tx('Suspendido')
  if (status === 'TERMINATED')
  return tx('Cesado')
  return status
}

function isDirectory(value: unknown): value is Directory {
  if (typeof value !== 'object' || value === null)
  return false
  const row = value as { items?: unknown; summary?: unknown; chips?: unknown }
  return Array.isArray(row.items) && typeof row.summary === 'object' && typeof row.chips === 'object'
}
