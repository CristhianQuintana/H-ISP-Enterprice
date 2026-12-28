import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'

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
type ExportStatus = 'all' | 'active' | 'inactive'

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
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => closeRef.current?.focus(), 0)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        event.preventDefault()
        onClose()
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
  }, [open, busy, onClose])

  if (!open) return null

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
      const message = `Se descargó ${fileName || fallback}.`
      setSuccess(message)
      onDone(message)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo generar el archivo. Inténtalo nuevamente.')
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <div className="cx-export-backdrop">
      <div ref={dialogRef} className="cx-export-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} onMouseDown={(event) => event.stopPropagation()}>
        <header className="cx-export-head">
          <div>
            <div className="cx-export-kicker">GESTIÓN DE CLIENTES</div>
            <h2 id={titleId}>Personalizar exportación</h2>
            <p>Configura el formato y los datos que deseas incluir en el archivo.</p>
          </div>
          <button ref={closeRef} type="button" className="cx-export-close" aria-label="Cerrar" onClick={() => { if (!busy) onClose() }}>×</button>
        </header>
        <div className="cx-export-body">
          <section>
            <h3>1. Formato del archivo</h3>
            <div className="cx-export-formats" role="radiogroup" aria-label="Formato del archivo">
              {FORMATS.map((item) => (
                <label key={item.id} className={format === item.id ? 'cx-export-format active' : 'cx-export-format'}>
                  <input type="radio" name="customer-export-format" value={item.id} checked={format === item.id} onChange={() => setFormat(item.id)} />
                  <span className="cx-export-mark">{item.mark}</span>
                  <span>
                    <b>{item.name}</b>
                    <small>{item.hint}</small>
                  </span>
                </label>
              ))}
            </div>
          </section>
          <section>
            <h3>2. Registros que deseas exportar</h3>
            <div className="cx-export-filters">
              <label>
                Tipo de cliente
                <select value={clientType} onChange={(event) => setClientType(event.target.value as ClientType)}>
                  <option value="all">Todos los clientes</option>
                  <option value="domestic">Solo clientes domésticos</option>
                  <option value="corporate">Solo clientes corporativos</option>
                </select>
                <small>Selecciona qué categoría de clientes deseas exportar.</small>
              </label>
              <label>
                Estado de los clientes
                <select value={status} onChange={(event) => setStatus(event.target.value as ExportStatus)}>
                  <option value="all">Todos los estados</option>
                  <option value="active">Solo activos</option>
                  <option value="inactive">Solo inactivos</option>
                </select>
                <small>Permite limitar los registros incluidos.</small>
              </label>
            </div>
          </section>
          <section>
            <div className="cx-export-cols-head">
              <h3>3. Columnas que se incluirán</h3>
              <div>
                <button type="button" onClick={() => { setSelected(new Set(COLUMNS.map((column) => column.id))); setColumnError(null) }}>Seleccionar todas</button>
                <button type="button" onClick={() => setSelected(new Set())}>Limpiar</button>
              </div>
            </div>
            <div className="cx-export-cols">
              {COLUMNS.map((column) => (
                <label key={column.id}>
                  <input type="checkbox" checked={selected.has(column.id)} onChange={(event) => toggle(column.id, event.target.checked)} />
                  {column.label}
                </label>
              ))}
            </div>
            {columnError ? <p className="cx-export-alert" role="alert">{columnError}</p> : null}
          </section>
          {error ? <p className="cx-export-alert" role="alert">{error}</p> : null}
          {success ? <p className="cx-export-ok" role="status">{success}</p> : null}
        </div>
        <footer className="cx-export-foot">
          <span>{count} {count === 1 ? 'columna seleccionada' : 'columnas seleccionadas'} · Vista previa de configuración</span>
          <div>
            <button type="button" className="cx-export-cancel" onClick={() => { if (!busy) onClose() }} disabled={busy}>Cancelar</button>
            <button type="button" className="cx-export-submit" onClick={() => void exportFile()} disabled={busy}>
              <DownloadIcon />
              {busy ? 'Generando…' : 'Exportar archivo'}
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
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
