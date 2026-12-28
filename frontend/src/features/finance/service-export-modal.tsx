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
  { id: 'code', label: 'Código del servicio' },
  { id: 'name', label: 'Denominación' },
  { id: 'serviceType', label: 'Tipo de servicio' },
  { id: 'technology', label: 'Tecnología' },
  { id: 'provider', label: 'Proveedor' },
  { id: 'providerType', label: 'Tipo de proveedor' },
  { id: 'providerDocument', label: 'RUC / DNI del proveedor' },
  { id: 'capacity', label: 'Capacidad y unidad' },
  { id: 'plan', label: 'Plan' },
  { id: 'node', label: 'Nodo' },
  { id: 'distributionBox', label: 'Caja de distribución' },
  { id: 'agreement', label: 'Convenio' },
  { id: 'currency', label: 'Moneda' },
  { id: 'installationPrice', label: 'Precio de instalación' },
  { id: 'rentalPrice', label: 'Precio de renta' },
  { id: 'status', label: 'Estado' },
  { id: 'contractDocumentType', label: 'Tipo de documento contractual' },
  { id: 'contractNumber', label: 'N.º de contrato' },
  { id: 'contractDate', label: 'Fecha de contrato' },
  { id: 'validity', label: 'Vigencia' },
  { id: 'createdAt', label: 'Fecha de registro' },
] as const

type FormatId = (typeof FORMATS)[number]['id']
type ColumnId = (typeof COLUMNS)[number]['id']
type ServiceType = 'all' | 'internet' | 'telephony' | 'dedicated' | 'iptv' | 'other'
type ExportStatus = 'all' | 'active' | 'pending' | 'inactive' | 'expired'
type ProviderType = 'all' | 'registered' | 'external'

export interface ServiceExportListFilters {
  q: string
  companyId: string
  listPaymentStatus: string
}

export function ServiceExportModal({
  open,
  listFilters,
  onClose,
  onDone,
}: {
  open: boolean
  listFilters: ServiceExportListFilters
  onClose: () => void
  onDone: (message: string) => void
}) {
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const [format, setFormat] = useState<FormatId>('xlsx')
  const [serviceType, setServiceType] = useState<ServiceType>('all')
  const [status, setStatus] = useState<ExportStatus>('all')
  const [providerType, setProviderType] = useState<ProviderType>('all')
  const [selected, setSelected] = useState<Set<ColumnId>>(new Set(COLUMNS.map((column) => column.id)))
  const [columnError, setColumnError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setFormat('xlsx')
    setServiceType('all')
    setStatus('all')
    setProviderType('all')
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
      const { blob, fileName } = await apiClient.postBlob('/api/v1/company-service-records/export', {
        format,
        serviceType,
        status,
        providerType,
        columns: COLUMNS.filter((column) => selected.has(column.id)).map((column) => column.id),
        q: listFilters.q.trim() || undefined,
        companyId: listFilters.companyId || undefined,
        listPaymentStatus: listFilters.listPaymentStatus || undefined,
      })
      const link = document.createElement('a')
      const fallback = `servicios_${new Date().toISOString().slice(0, 10)}.${format}`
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
    <div className="sx-export-backdrop" onMouseDown={() => { if (!busy) onClose() }}>
      <div ref={dialogRef} className="sx-export-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} onMouseDown={(event) => event.stopPropagation()}>
        <header className="sx-export-head">
          <div>
            <div className="sx-export-kicker">GESTIÓN DE SERVICIOS</div>
            <h2 id={titleId}>Personalizar exportación</h2>
            <p>Configura el formato y los datos de los servicios que deseas incluir en el archivo.</p>
          </div>
          <button ref={closeRef} type="button" className="sx-export-close" aria-label="Cerrar" onClick={() => { if (!busy) onClose() }}>×</button>
        </header>
        <div className="sx-export-body">
          <section>
            <h3>1. Formato del archivo</h3>
            <div className="sx-export-formats" role="radiogroup" aria-label="Formato del archivo">
              {FORMATS.map((item) => (
                <label key={item.id} className={format === item.id ? 'sx-export-format active' : 'sx-export-format'}>
                  <input type="radio" name="service-export-format" value={item.id} checked={format === item.id} onChange={() => setFormat(item.id)} />
                  <span className="sx-export-mark">{item.mark}</span>
                  <span>
                    <b>{item.name}</b>
                    <small>{item.hint}</small>
                  </span>
                </label>
              ))}
            </div>
          </section>
          <section>
            <h3>2. Servicios que deseas exportar</h3>
            <div className="sx-export-filters">
              <label>
                Tipo de servicio
                <select value={serviceType} onChange={(event) => setServiceType(event.target.value as ServiceType)}>
                  <option value="all">Todos los tipos</option>
                  <option value="internet">Internet</option>
                  <option value="telephony">Telefonía</option>
                  <option value="dedicated">Datos / enlace dedicado</option>
                  <option value="iptv">IPTV</option>
                  <option value="other">Otros</option>
                </select>
                <small>Selecciona la categoría de servicios que deseas exportar.</small>
              </label>
              <label>
                Estado del servicio
                <select value={status} onChange={(event) => setStatus(event.target.value as ExportStatus)}>
                  <option value="all">Todos los estados</option>
                  <option value="active">Solo activos</option>
                  <option value="pending">Solo pendientes</option>
                  <option value="inactive">Solo inactivos</option>
                  <option value="expired">Vencidos</option>
                </select>
                <small>Permite limitar los registros incluidos.</small>
              </label>
              <label>
                Tipo de proveedor
                <select value={providerType} onChange={(event) => setProviderType(event.target.value as ProviderType)}>
                  <option value="all">Todos los proveedores</option>
                  <option value="registered">Proveedor registrado</option>
                  <option value="external">Proveedor externo</option>
                </select>
                <small>Filtra según la modalidad del proveedor asociado.</small>
              </label>
            </div>
          </section>
          <section>
            <div className="sx-export-cols-head">
              <h3>3. Columnas que se incluirán</h3>
              <div>
                <button type="button" onClick={() => { setSelected(new Set(COLUMNS.map((column) => column.id))); setColumnError(null) }}>Seleccionar todas</button>
                <button type="button" onClick={() => setSelected(new Set())}>Limpiar</button>
              </div>
            </div>
            <div className="sx-export-cols">
              {COLUMNS.map((column) => (
                <label key={column.id}>
                  <input type="checkbox" checked={selected.has(column.id)} onChange={(event) => toggle(column.id, event.target.checked)} />
                  {column.label}
                </label>
              ))}
            </div>
            {columnError ? <p className="sx-export-alert" role="alert">{columnError}</p> : null}
          </section>
          {error ? <p className="sx-export-alert" role="alert">{error}</p> : null}
          {success ? <p className="sx-export-ok" role="status">{success}</p> : null}
        </div>
        <footer className="sx-export-foot">
          <span>{count} {count === 1 ? 'columna seleccionada' : 'columnas seleccionadas'} · Vista previa de configuración</span>
          <div>
            <button type="button" className="sx-export-cancel" onClick={() => { if (!busy) onClose() }} disabled={busy}>Cancelar</button>
            <button type="button" className="sx-export-submit" onClick={() => void exportFile()} disabled={busy}>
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
