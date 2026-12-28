import { useEffect, useId, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'

export interface ProcessFlow {
  id: string
  code: string
  name: string
  flowTypeLabel: string
  status: string
  statusLabel: string
  versionId: string
  versionNumber: number
}

export function ProcessFlowPicker({ companyId, selected, onSelect, error }: {
  companyId: string
  selected: ProcessFlow | null
  onSelect: (flow: ProcessFlow | null) => void
  error?: string
}) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<ProcessFlow[]>([])
  const [draftCount, setDraftCount] = useState(0)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [failure, setFailure] = useState('')
  const [retry, setRetry] = useState(0)
  const [active, setActive] = useState(-1)

  useEffect(() => {
    if (!open || selected) return
    if (!companyId) {
      setItems([])
      setState('ready')
      return
    }
    let cancelled = false
    setState('loading')
    setItems([])
    setActive(-1)
    const timer = window.setTimeout(() => {
      void apiClient.getJson(`/api/v1/contractual-processes/flows?companyId=${encodeURIComponent(companyId)}&q=${encodeURIComponent(query.trim())}`)
        .then((body) => {
          if (cancelled) return
          if (!body || typeof body !== 'object' || !Array.isArray((body as { items?: unknown }).items)) {
            throw new Error('La respuesta de flujos contractuales no es válida.')
          }
          const data = body as { items: ProcessFlow[]; draftCount?: number }
          const unique = new Map<string, ProcessFlow>()
          for (const item of data.items) {
            if (item && item.id && item.versionId && item.status === 'PUBLISHED' && !unique.has(item.id)) unique.set(item.id, item)
          }
          setItems([...unique.values()])
          setDraftCount(Number(data.draftCount) || 0)
          setState('ready')
        })
        .catch((caught: unknown) => {
          if (cancelled) return
          setFailure(caught instanceof ApiError || caught instanceof Error ? caught.message : 'No se pudieron consultar los flujos contractuales.')
          setState('error')
        })
    }, 200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [companyId, query, open, selected, retry])

  function choose(flow: ProcessFlow) {
    onSelect(flow)
    setQuery('')
    setOpen(false)
    setActive(-1)
  }

  return (
    <div className="trk-form-field full trk-flow-picker" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false)
    }}>
      <label htmlFor={id}>Flujo contractual *</label>
      <input
        id={id}
        className="trk-control"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={open && !selected}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && active >= 0 && items[active] ? `${id}-option-${active}` : undefined}
        aria-invalid={Boolean(error)}
        value={selected ? selected.name : query}
        placeholder="Buscar flujo por nombre o código..."
        onFocus={() => { if (!selected) setOpen(true) }}
        onClick={() => { if (!selected) setOpen(true) }}
        onChange={(event) => {
          if (selected) onSelect(null)
          setQuery(event.target.value)
          setState('loading')
          setItems([])
          setActive(-1)
          setOpen(true)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && open) {
            event.stopPropagation()
            setOpen(false)
          } else if (event.key === 'ArrowDown' && !selected) {
            event.preventDefault()
            setOpen(true)
            setActive((current) => Math.min(current + 1, items.length - 1))
          } else if (event.key === 'ArrowUp' && !selected) {
            event.preventDefault()
            setActive((current) => Math.max(current - 1, 0))
          } else if (event.key === 'Enter') {
            event.preventDefault()
            const flow = items[active]
            if (open && state === 'ready' && flow) choose(flow)
          }
        }}
      />
      {open && !selected ? (
        <div className="trk-flow-dropdown">
          <div id={`${id}-list`} role="listbox" aria-label="Flujos contractuales">
            {state === 'ready' ? items.map((flow, index) => (
              <button
                type="button"
                role="option"
                id={`${id}-option-${index}`}
                aria-selected={active === index}
                className={`trk-flow-option${active === index ? ' active' : ''}`}
                key={flow.id}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(flow)}
              >
                <span><strong>{flow.name}</strong><small>{flow.code} · {flow.flowTypeLabel} · v{flow.versionNumber}</small></span>
                <span className="trk-flow-status">{flow.statusLabel}</span>
              </button>
            )) : null}
          </div>
          {!companyId ? <div className="trk-flow-message">Seleccione la empresa responsable.</div>
            : state === 'loading' ? <div className="trk-flow-message" role="status">Cargando flujos contractuales…</div>
            : state === 'error' ? (
              <div className="trk-flow-message trk-flow-error" role="alert">
                <span>{failure || 'No se pudieron consultar los flujos contractuales.'}</span>
                <button type="button" className="ctr-btn" onClick={() => setRetry((value) => value + 1)}>Reintentar</button>
              </div>
            ) : items.length === 0 ? (
              <div className="trk-flow-message" role="status">
                {query.trim() ? 'No se encontraron flujos publicados que coincidan con la búsqueda.' : 'No hay flujos contractuales publicados disponibles para esta empresa.'}
                {draftCount > 0 ? <div>{draftCount === 1 ? 'Hay 1 flujo en borrador.' : `Hay ${draftCount} flujos en borrador.`} Publíquelo en Configuración de flujos para poder utilizarlo.</div> : null}
              </div>
            ) : null}
        </div>
      ) : null}
      {selected ? (
        <div className="trk-selected trk-flow-selected">
          <span><b>{selected.name}</b><div className="trk-hint">{selected.code} · {selected.flowTypeLabel} · v{selected.versionNumber} · {selected.statusLabel}</div></span>
          <button type="button" className="ctr-btn" onClick={() => { onSelect(null); setQuery(''); setOpen(true) }}>Cambiar</button>
        </div>
      ) : null}
      {error ? <span className="error">{error}</span> : null}
    </div>
  )
}
