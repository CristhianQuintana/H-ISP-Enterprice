import { useEffect, useMemo, useRef, useState } from 'react'
import { getGoogleMapsApi, loadGoogleMapsApi, type GoogleMapsNamespace } from '../../services/maps/google-maps-loader.ts'

export type FollowUpMapTechnician = {
  id: string
  fullName: string
  initials: string
  mapColor: string
  tone: string
  location: { latitude: number; longitude: number; stale: boolean } | null
}

type FollowMap = {
  setCenter: (c: { lat: number; lng: number }) => void
  setZoom: (z: number) => void
  panTo: (c: { lat: number; lng: number }) => void
  getZoom: () => number | undefined
  fitBounds: (bounds: FollowBounds, padding?: number) => void
}

type FollowMarker = {
  setMap: (map: FollowMap | null) => void
  setIcon: (icon: Record<string, unknown>) => void
  setZIndex: (z: number) => void
  addListener: (event: string, cb: () => void) => void
}

type FollowBounds = {
  extend: (point: { lat: number; lng: number }) => void
}

const DEFAULT_CENTER = { lat: -12.0464, lng: -77.0428 }
const DEFAULT_ZOOM = 6

function markerIcon(maps: GoogleMapsNamespace, tone: string, color: string, initials: string, selected: boolean) {
  const size = selected ? 48 : 40
  const radius = selected ? 17 : 14
  const badge = selected ? 6.2 : 5.2
  const cx = size / 2 - 1
  const cy = size / 2 - 1
  const badgeX = cx + radius * 0.72
  const badgeY = cy + radius * 0.72
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <circle cx="${cx}" cy="${cy}" r="${radius}" fill="${tone}" stroke="#ffffff" stroke-width="${selected ? 3 : 2.5}"/>
    <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#ffffff" font-family="Manrope,Arial,sans-serif" font-size="${selected ? 12 : 10}" font-weight="700">${initials}</text>
    <circle cx="${badgeX}" cy="${badgeY}" r="${badge}" fill="${color}" stroke="#ffffff" stroke-width="1.6"/>
  </svg>`
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new maps.Size(size, size),
    anchor: new maps.Point(cx, cy),
  }
}

export function TechnicalFollowUpMap({
  items,
  selectedId,
  onSelect,
}: {
  items: FollowUpMapTechnician[]
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstance = useRef<FollowMap | null>(null)
  const markersRef = useRef<Map<string, FollowMarker>>(new Map())
  const [mapsReady, setMapsReady] = useState(false)
  const [mapMounted, setMapMounted] = useState(false)
  const [mapsError, setMapsError] = useState<string | null>(null)
  const located = useMemo(() => items.filter((item) => item.location), [items])

  useEffect(() => {
    let cancelled = false
    void loadGoogleMapsApi()
      .then(() => {
        if (!cancelled) {
          setMapsReady(true)
          setMapsError(null)
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setMapsReady(false)
          setMapsError(caught instanceof Error ? caught.message : 'No se pudo cargar el mapa.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const maps = getGoogleMapsApi()
    const canvas = mapRef.current
    if (!mapsReady || !maps || !canvas) return

    if (!mapInstance.current) {
      mapInstance.current = new maps.Map(canvas, {
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        clickableIcons: false,
      }) as unknown as FollowMap
      setMapMounted(true)
    }

    const map = mapInstance.current
    const resize = () => maps.event.trigger(map, 'resize')
    resize()
    const observer = new ResizeObserver(() => resize())
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [mapsReady])

  useEffect(() => {
    const map = mapInstance.current
    const maps = getGoogleMapsApi()
    if (!map || !maps || !mapsReady || !mapMounted) return

    for (const marker of markersRef.current.values()) marker.setMap(null)
    markersRef.current.clear()

    for (const item of located) {
      const selected = selectedId === item.id
      const marker = new maps.Marker({
        map,
        position: { lat: item.location!.latitude, lng: item.location!.longitude },
        title: item.fullName,
        icon: markerIcon(maps, item.tone, item.mapColor, item.initials, selected),
        zIndex: selected ? 1000 : 1,
        opacity: item.location?.stale ? 0.72 : 1,
      }) as unknown as FollowMarker
      marker.addListener('click', () => onSelect(item.id))
      markersRef.current.set(item.id, marker)
    }

    if (located.length === 0) {
      map.setCenter(DEFAULT_CENTER)
      map.setZoom(DEFAULT_ZOOM)
      return
    }
    if (located.length === 1) {
      const only = located[0]!
      map.setCenter({ lat: only.location!.latitude, lng: only.location!.longitude })
      map.setZoom(14)
      return
    }
    const bounds = new maps.LatLngBounds() as FollowBounds
    for (const item of located) {
      bounds.extend({ lat: item.location!.latitude, lng: item.location!.longitude })
    }
    map.fitBounds(bounds, 48)
  }, [located, mapMounted, mapsReady, onSelect, selectedId])

  useEffect(() => {
    return () => {
      for (const marker of markersRef.current.values()) marker.setMap(null)
      markersRef.current.clear()
      mapInstance.current = null
      setMapMounted(false)
    }
  }, [])

  return (
    <div className="map-wrap">
      <div ref={mapRef} className="map-canvas" role="img" aria-label="Mapa central de técnicos" />
      <div className="map-note">
        <b>Ubicación del equipo en campo</b>
        <small>{located.length ? 'Marcadores con GPS reportado' : 'Sin coordenadas autorizadas aún'}</small>
      </div>
      {!mapsReady && !mapsError ? <div className="map-overlay">Cargando mapa…</div> : null}
      {mapsError ? (
        <div className="map-overlay error">
          {mapsError}. El listado de técnicos sigue disponible.
        </div>
      ) : null}
    </div>
  )
}
