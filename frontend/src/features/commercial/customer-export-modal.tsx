import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { tx } from '../../shared/i18n/i18n.tsx'

const FORMATS = [
  { id: 'xlsx', name: 'Excel', mark: 'XLS', hint: '.xlsx · editable' },
  { id: 'docx', name: 'Word', mark: 'DOC', hint: '.docx · documento editable' },
  { id: 'pdf', name: 'PDF', mark: 'PDF', hint: '.pdf · documento' },
] as const

const COLUMNS = [
  { id: 'code', label: 'Código de cliente' },
  { id: 'name', label: 'Nombre / razón social' },
  { id: 'clientType', label: 'Tipo de cliente' },
  { id: 'document', label: 'Tipo y número de documento' },
  { id: 'status', label: 'Estado' },
  { id: 'phone', label: 'Teléfono' },
  { id: 'email', label: 'Correo electrónico' },
  { id: 'address', label: 'Dirección' },
  { id: 'district', label: 'Distrito / provincia' },
  { id: 'coordinates', label: 'Latitud y longitud' },
  { id: 'services', label: 'Servicios asociados' },
  { id: 'registeredAt', label: 'Fecha de registro' },
] as const

type FormatId = (typeof FORMATS)[number]['id']
type ColumnId = (typeof COLUMNS)[number]['id']
type ClientType = 'all' | 'domestic' | 'corporate'
type ExportStatus = 'all' | 'active' | 'inactive' | 'suspended'

export interface CustomerExportListFilters {
  q: string
  companyId: string
  listCustomerType: string
  listStatus: string
}

export function CustomerExportModal({
  open,
  listFilters,
  onClose,
  onDone,
}: {
  open: boolean
  listFilters: CustomerExportListFilters
  onClose: () => void
  onDone: (message: string) => void
}) {
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const [format, setFormat] = useState<FormatId>('xlsx')
  const [clientType, setClientType] = useState<ClientType>('all')
  const [status, setStatus] = useState<ExportStatus>('all')
  const [selected, setSelected] = useState<Set<ColumnId>>(new Set(COLUMNS.map((column) => column.id)))
  const [columnError, setColumnError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const onCloseRef = useRef(onClose)
  const busyRef = useRef(busy)
  useEffect(() => {
    onCloseRef.current = onClose
    busyRef.current = busy
  }, [onClose, busy])

  useEffect(() => {
    if (!open) return
    setFormat('xlsx')
    setClientType('all')
    setStatus('all')
    setSelected(new Set(COLUMNS.map((column) => column.id)))
    setColumnError(null)
    setBusy(false)
    setError(null)
    setSuccess(null)
  }, [open])

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => closeRef.current?.focus(), 0)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busyRef.current) {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('button, input, select, [href], textarea')].filter((node) => !node.hasAttribute('disabled'))
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first || !last) return
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open])

  if (!open)
  return null

  const count = selected.size

  function toggle(id: ColumnId, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
    setColumnError(null)
  }

  async function exportFile() {
    if (busy) return
    if (selected.size === 0) {
      setColumnError('Selecciona al menos una columna para generar el archivo.')
      return
    }
    setBusy(true)
    setError(null)
    setSuccess(null)
    try {
      const { blob, fileName } = await apiClient.postBlob('/api/v1/customers/export', {
        format,
        clientType,
        status,
        columns: COLUMNS.filter((column) => selected.has(column.id)).map((column) => column.id),
        q: listFilters.q.trim() || undefined,
        companyId: listFilters.companyId || undefined,
        listCustomerType: listFilters.listCustomerType || undefined,
        listStatus: listFilters.listStatus || undefined,
      })
      const link = document.createElement('a')
      const fallback = `clientes_${new Date().toISOString().slice(0, 10)}.${format}`
      link.href = URL.createObjectURL(blob)
      link.download = fileName || fallback
      link.click()
      URL.revokeObjectURL(link.href)
      const message = tx('Se descargó {v0}.', { v0: fileName || fallback })
      setSuccess(message)
      onDone(message)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo generar el archivo. Inténtalo nuevamente.'))
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <div className="cx-export-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}>
      <div ref={dialogRef} className="cx-export-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
        <header className="cx-export-head">
          <div>
            <div className="cx-export-kicker">{tx('GESTIÓN DE CLIENTES')}</div>
            <h2 id={titleId}>{tx('Personalizar exportación')}</h2>
            <p>{tx('Configura el formato y los datos que deseas incluir en el archivo.')}</p>
          </div>
          <button ref={closeRef} type="button" className="cx-export-close" aria-label={tx('Cerrar')} onClick={() => { if (!busy) onClose() }}>×</button>
        </header>
        <div className="cx-export-body">
          <section>
            <h3>{tx('1. Formato del archivo')}</h3>
            <div className="cx-export-formats" role="radiogroup" aria-label={tx('Formato del archivo')}>
              {FORMATS.map((item) => (
                <label key={item.id} className={format === item.id ? 'cx-export-format active' : 'cx-export-format'}>
                  <input type="radio" name="customer-export-format" value={item.id} checked={format === item.id} onChange={() => setFormat(item.id)} />
                  <span className="cx-export-mark">{item.mark}</span>
                  <span>
                    <b>{tx(item.name)}</b>
                    <small>{tx(item.hint)}</small>
                  </span>
                </label>
              ))}
            </div>
          </section>
          <section>
            <h3>{tx('2. Registros que deseas exportar')}</h3>
            <div className="cx-export-filters">
              <div className="cx-export-filter">
                <label htmlFor="cx-export-client-type">{tx('Tipo de cliente')}</label>
                <select id="cx-export-client-type" value={clientType} onChange={(event) => setClientType(event.target.value as ClientType)}>
                  <option value="all">{tx('Todos los clientes')}</option>
                  <option value="domestic">{tx('Solo clientes domésticos')}</option>
                  <option value="corporate">{tx('Solo clientes corporativos')}</option>
                </select>
                <small>{tx('Selecciona qué categoría de clientes deseas exportar.')}</small>
              </div>
              <div className="cx-export-filter">
                <label htmlFor="cx-export-status">{tx('Estado de los clientes')}</label>
                <select id="cx-export-status" value={status} onChange={(event) => setStatus(event.target.value as ExportStatus)}>
                  <option value="all">{tx('Todos los estados')}</option>
                  <option value="active">{tx('Solo activos')}</option>
                  <option value="inactive">{tx('Solo inactivos')}</option>
                  <option value="suspended">{tx('Solo suspendidos')}</option>
                </select>
                <small>{tx('Permite limitar los registros incluidos.')}</small>
              </div>
            </div>
          </section>
          <section>
            <div className="cx-export-cols-head">
              <h3>{tx('3. Columnas que se incluirán')}</h3>
              <div className="cx-export-col-actions">
                <button type="button" className="cx-export-col-action select" onClick={() => { setSelected(new Set(COLUMNS.map((column) => column.id))); setColumnError(null) }}>
                  <SelectAllIcon />
                  {tx('Seleccionar todas')}
                </button>
                <button type="button" className="cx-export-col-action clear" onClick={() => setSelected(new Set())}>
                  <ClearIcon />
                  {tx('Limpiar')}
                </button>
              </div>
            </div>
            <div className="cx-export-cols">
              {COLUMNS.map((column) => (
                <label key={column.id}>
                  <input type="checkbox" checked={selected.has(column.id)} onChange={(event) => toggle(column.id, event.target.checked)} />
                  {tx(column.label)}
                </label>
              ))}
            </div>
            {columnError ? <p className="cx-export-alert" role="alert">{columnError}</p> : null}
          </section>
          {error ? <p className="cx-export-alert" role="alert">{error}</p> : null}
          {success ? <p className="cx-export-ok" role="status">{success}</p> : null}
        </div>
        <footer className="cx-export-foot">
          <span>{count} {count === 1 ? 'columna seleccionada' : 'columnas seleccionadas'} {tx('· Vista previa de configuración')}</span>
          <div>
            <button type="button" className="cx-export-cancel" onClick={() => { if (!busy) onClose() }} disabled={busy}>{tx('Cancelar')}</button>
            <button type="button" className="cx-export-submit" onClick={() => void
  exportFile()} disabled={busy}>
              <DownloadIcon />
              {busy ? tx('Generando…') : tx('Exportar archivo')}
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  )
}

function SelectAllIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 11.5 11 13.5 15.5 9" />
      <rect x="4" y="4" width="16" height="16" rx="3" />
    </svg>
  )
}

function ClearIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 6l12 12" />
      <path d="M18 6 6 18" />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v12" />
      <path d="m7 12 5 5 5-5" />
      <path d="M5 20h14" />
    </svg>
  )
}
