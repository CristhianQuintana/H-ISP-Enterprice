import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { getGoogleMapsApi, loadGoogleMapsApi, type GoogleMapsNamespace } from '../../services/maps/google-maps-loader.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './network-monitor.css'
import { tx } from '../../shared/i18n/i18n.tsx'
import {
  nodeTitle,
  statusLabel,
  statusTone,
  type NetworkNodeItem,
  type NetworkNodesResponse,
} from './network-types.ts'

type Selection = 'general' | string

type MonitorMap = InstanceType<GoogleMapsNamespace['Map']> & {
  getZoom: () => number | undefined
  fitBounds: (b: MonitorBounds, padding?: number) => void
}
type MonitorMarker = InstanceType<GoogleMapsNamespace['Marker']> & {
  setMap: (map: MonitorMap | null) => void
  setIcon: (icon: Record<string, unknown>) => void
  setZIndex: (z: number) => void
}
interface MonitorBounds {
  extend: (c: { lat: number; lng: number }) => void
}

const DEFAULT_CENTER = { lat: -12.0464, lng: -77.0428 }
const DEFAULT_ZOOM = 6

function markerIcon(maps: GoogleMapsNamespace, color: string, selected: boolean) {
  return {
    path: maps.SymbolPath.CIRCLE,
    fillColor: color,
    fillOpacity: selected ? 1 : 0.92,
    strokeColor: selected ? "#102f47" : "#ffffff",
    strokeWeight: selected ? 3 : 2,
    scale: selected ? 11 : 8,
  }
}

export function NetworkMonitorPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const companyId = session?.activeCompanyId ?? undefined

  const [nodes, setNodes] = useState<NetworkNodeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [selection, setSelection] = useState<Selection>('general')
  const [fichaOpen, setFichaOpen] = useState(false)
  const [mapsReady, setMapsReady] = useState(false)
  const [mapsError, setMapsError] = useState<string | null>(null)
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstance = useRef<MonitorMap | null>(null)
  const markersRef = useRef<Map<string, MonitorMarker>>(new Map())

  const loadNodes = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (companyId) params.set('companyId', companyId)
      const body = (await apiClient.getJson(`/api/v1/network-nodes?${params}`)) as NetworkNodesResponse
      setNodes(Array.isArray(body.items) ? body.items : [])
    } catch (caught) {
      console.error('network-nodes list failed', caught)
      setNodes([])
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo consultar los nodos.'))
    } finally {
      setLoading(false)
    }
  }, [companyId])

  useEffect(() => {
    void
  loadNodes()
  }, [loadNodes])

  useEffect(() => {
    let cancelled = false
    void
  loadGoogleMapsApi()
      .then(() => {
        if (!cancelled) {
          setMapsReady(true)
          setMapsError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setMapsReady(false)
          setMapsError(err instanceof Error ? err.message : tx('Mapa no disponible'))
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q)
  return nodes
    return nodes.filter((node) => {
      const hay = `${node.code} ${node.name} ${node.zoneLabel ?? ''} ${node.landlordName ?? ''}`.toLowerCase()
      return hay.includes(q)
    })
  }, [nodes, search])

  const selectedNode = selection === 'general' ? null : nodes.find((n) => n.id === selection) ?? null
  const mappedNodes = useMemo(() => nodes.filter((n) => n.hasCoordinates), [nodes])

  const fitAll = useCallback(() => {
    const map = mapInstance.current
    const maps = getGoogleMapsApi()
    if (!map || !maps) return
    if (mappedNodes.length === 0) {
      map.setCenter(DEFAULT_CENTER)
      map.setZoom(DEFAULT_ZOOM)
      return
    }
    if (mappedNodes.length === 1) {
      const only = mappedNodes[0]!
      map.setCenter({ lat: only.latitude!, lng: only.longitude! })
      map.setZoom(14)
      return
    }
    const bounds = new maps.LatLngBounds()
    for (const node of mappedNodes) bounds.extend({ lat: node.latitude!, lng: node.longitude! })
    map.fitBounds(bounds, 48)
  }, [mappedNodes])

  useEffect(() => {
    const maps = getGoogleMapsApi()
    if (!mapsReady || !mapRef.current || !maps || mapInstance.current) return
    mapInstance.current = new maps.Map(mapRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      clickableIcons: false,
    })
  }, [mapsReady])

  useEffect(() => {
    const map = mapInstance.current
    const maps = getGoogleMapsApi()
    if (!map || !maps || !mapsReady) return

    for (const marker of markersRef.current.values()) marker.setMap(null)
    markersRef.current.clear()

    for (const node of mappedNodes) {
      const selected = selection === node.id
      const marker = new maps.Marker({
        map,
        position: { lat: node.latitude!, lng: node.longitude! },
        title: nodeTitle(node),
        icon: markerIcon(maps, node.markerColor, selected),
        zIndex: selected ? 1000 : 1,
        opacity: selection === 'general' || selected ? 1 : 0.28,
      })
      marker.addListener('click', () => {
        setSelection(node.id)
        setFichaOpen(true)
      })
      markersRef.current.set(node.id, marker)
    }

    if (selection === 'general') {
      fitAll()
      return
    }

    const node = mappedNodes.find((n) => n.id === selection)
    if (node) {
      map.panTo({ lat: node.latitude!, lng: node.longitude! })
      map.setZoom(14)
    }
  }, [mappedNodes, selection, mapsReady, fitAll])

  function selectGeneral() {
    setSelection('general')
    setFichaOpen(false)
  }

  function selectNode(id: string) {
    setSelection(id)
    setFichaOpen(true)
  }

  const pickerLabel =
    selection === 'general'
      ? nodes.length
        ? tx('Vista general · todos los nodos')
        : tx('Sin nodos registrados')
      : selectedNode
        ? `${nodeTitle(selectedNode)} seleccionado`
        : tx('Nodo seleccionado')

  return (
    <Workspace title={tx('Infraestructura de red')}>
      <div className="nm-page">
        <div>
          <div className="eyebrow">{tx('GESTIÓN DE RED E INFRAESTRUCTURA')}</div>
          <h1>{tx('Monitoreo de nodos')}</h1>
          <p className="lead">{tx('Visualiza la ubicación y el estado de cada nodo. Selecciona un nodo para identificarlo en el mapa.')}</p>
        </div>

        <div className="nm-toolbar">
          <div>
            {tx('Vista geográfica consolidada ·')}{' '}
            <b>
              {loading ? '…' : tx('{v0} nodo{v1} registrado{v2}', { v0: nodes.length, v1: nodes.length === 1 ? '' : 's', v2: nodes.length === 1 ? '' : 's' })}
            </b>
          </div>
        </div>

        <section className="nm-monitor">
          <div className="nm-card">
            <div className="nm-maphead">
              <div>
                <h2>{tx('Mapa de ubicación de nodos')}</h2>
                <p>{tx('Selecciona un nodo para consultar su ubicación y la información del predio o acuerdo asociado.')}</p>
              </div>
              <span className="nm-live">
                <i /> {tx('MONITOREO ACTIVO')}
              </span>
            </div>
            <div className="nm-mapbox">
              <div ref={mapRef} className="nm-map-canvas" role="img" aria-label={tx('Mapa de ubicación de nodos')} />
              {loading ? <div className="nm-map-overlay">{tx('Cargando nodos…')}</div> : null}
              {!loading && mapsError ? (
                <div className="nm-map-overlay error">
                  {mapsError}{tx('. Configure')} <code>{'VITE_GOOGLE_MAPS_API_KEY'}</code> {tx('para el mapa interactivo. El listado sigue disponible.')}
                </div>
              ) : null}
              {!loading && !mapsError && mapsReady ? (
                <div className="nm-maptools">
                  <button
                    type="button"
                    title={tx('Acercar')}
                    onClick={() => {
                      const map = mapInstance.current
                      if (!map) return
                      map.setZoom(Math.min(18, (map.getZoom() ?? 10) + 1))
                    }}
                  >
                    ＋
                  </button>
                  <button
                    type="button"
                    title={tx('Alejar')}
                    onClick={() => {
                      const map = mapInstance.current
                      if (!map) return
                      map.setZoom(Math.max(4, (map.getZoom() ?? 10) - 1))
                    }}
                  >
                    −
                  </button>
                  <button type="button" onClick={() => { selectGeneral(); fitAll() }}>
                    {tx('Centrar mapa')}
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          <aside className="nm-card nm-nodepanel">
            <div className="nm-picker">
              <div className="nm-picker-summary">
                <span>
                  <strong>{tx('Listado de nodos')}</strong>
                  <small>{pickerLabel}</small>
                </span>
                <span className="nm-count">{loading ? '…' : `${nodes.length} NODOS`}</span>
              </div>
              <div className="nm-search">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tx('Buscar por código o nombre...')}
                  aria-label={tx('Buscar nodos')}
                />
              </div>
              <div className="nm-node-list">
                {loading ? <div className="nm-loading">{tx('Cargando listado…')}</div> : null}
                {error ? (
                  <div className="nm-error">
                    <div>{error}</div>
                    <button type="button" onClick={() => void
  loadNodes()}>
                      {tx('Reintentar consulta')}
                    </button>
                  </div>
                ) : null}
                {!loading && !error && nodes.length === 0 ? (
                  <div className="nm-empty">{tx('Todavía no existen nodos registrados. Regístrelos en el apartado Nodos.')}</div>
                ) : null}
                {!loading && !error && nodes.length > 0 ? (
                  <>
                    <button
                      type="button"
                      className={`nm-node general-option${selection === 'general' ? ' selected' : ''}`}
                      onClick={selectGeneral}
                    >
                      <i className="nm-nodecolor" />
                      <span className="nm-nodeinfo">
                        <strong>{tx('Vista general')}</strong>
                        <small>{tx('Mostrar todos los nodos en el mapa')}</small>
                      </span>
                      <span className="nm-nodeextra">TODOS</span>
                    </button>
                    {filtered.map((node) => {
                      const tone = statusTone(node.operationalStatus)
                      const label = statusLabel(node.operationalStatus)
                      return (
                        <button
                          key={node.id}
                          type="button"
                          className={`nm-node${selection === node.id ? ' selected' : ''}`}
                          style={{ ['--node' as string]: node.markerColor }}
                          onClick={() => selectNode(node.id)}
                        >
                          <i className="nm-nodecolor" />
                          <span className="nm-nodeinfo">
                            <strong>
                              {node.code} · {node.name}
                            </strong>
                            <small>
                              {node.zoneLabel || node.landlordName || (node.hasCoordinates ? tx('Ubicación registrada') : tx('Ubicación pendiente'))}
                            </small>
                          </span>
                          <span className="nm-nodeextra">
                            {!node.hasCoordinates ? <small className="nm-state pending">{tx('Sin coordenadas')}</small> : null}
                            {node.hasCoordinates && label && tone ? <small className={`nm-state ${tone}`}>{label}</small> : null}
                          </span>
                        </button>
                      )
                    })}
                    {filtered.length === 0 ? <div className="nm-empty">{tx('Ningún nodo coincide con la búsqueda.')}</div> : null}
                  </>
                ) : null}
              </div>
            </div>

            <details
              className="nm-selectedinfo"
              open={Boolean(selectedNode) && fichaOpen}
              onToggle={(e) => setFichaOpen((e.target as HTMLDetailsElement).open)}
            >
              <summary>
                <span>
                  <span className="label">{tx('FICHA DEL NODO SELECCIONADO')}</span>
                  <h3>{selectedNode ? nodeTitle(selectedNode) : tx('Sin selección individual')}</h3>
                </span>
              </summary>
              {selectedNode ? (
                <div className="nm-details">
                  <div className="nm-detail">
                    <small>{tx('Arrendador / responsable')}</small>
                    <b>{selectedNode.landlordName || '—'}</b>
                  </div>
                  <div className="nm-detail">
                    <small>{tx('Condición del acuerdo')}</small>
                    <b>{selectedNode.agreementCondition || '—'}</b>
                  </div>
                  <div className="nm-detail">
                    <small>{tx('Servicio / concepto cubierto')}</small>
                    <b>{selectedNode.coveredService || '—'}</b>
                  </div>
                  <div className="nm-detail">
                    <small>{tx('Condición económica')}</small>
                    <b>{selectedNode.economicCondition || '—'}</b>
                  </div>
                  <div className="nm-detail">
                    <small>{tx('Medio de pago registrado')}</small>
                    <b>{selectedNode.paymentSummary || '—'}</b>
                  </div>
                  <div className="nm-detail">
                    <small>{tx('Dirección / referencia')}</small>
                    <b>
                      {selectedNode.address ||
                        selectedNode.zoneLabel ||
                        (selectedNode.hasCoordinates ? `${selectedNode.latitude}, ${selectedNode.longitude}` : tx('Ubicación pendiente de completar'))}
                    </b>
                  </div>
                </div>
              ) : (
                <div className="nm-empty">{tx('Selecciona un nodo del listado para consultar su ficha.')}</div>
              )}
            </details>
          </aside>
        </section>
      </div>
    </Workspace>
  )
}
