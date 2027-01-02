import { tx } from '../../shared/i18n/i18n.tsx'
/** Carga única de Maps JavaScript API + Places (clave VITE_GOOGLE_MAPS_API_KEY / HISP_MAPS_WEB). */

export type GoogleLatLng = { lat: () => number; lng: () => number }

export type GoogleMapsNamespace = {
  Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
    setCenter: (c: { lat: number; lng: number }) => void
    setZoom: (z: number) => void
    getZoom: () => number | undefined
    panTo: (c: { lat: number; lng: number }) => void
    fitBounds: (b: { extend: (c: { lat: number; lng: number }) => void }, padding?: number) => void
    addListener: (event: string, cb: (e: { latLng?: GoogleLatLng }) => void) => void
  }
  Marker: new (opts: Record<string, unknown>) => {
    setPosition: (c: { lat: number; lng: number }) => void
    setMap: (map: unknown) => void
    setIcon: (icon: Record<string, unknown>) => void
    setZIndex: (z: number) => void
    addListener: (event: string, cb: (e: { latLng?: GoogleLatLng }) => void) => void
  }
  Geocoder: new () => {
    geocode: (
      req: { address?: string; location?: { lat: number; lng: number } },
      cb: (results: Array<{
        geometry: { location: GoogleLatLng }
        formatted_address?: string
        address_components?: Array<{ long_name: string; types: string[] }>
      }> | null, status: string) => void,
    ) => void
  }
  places: {
    Autocomplete: new (input: HTMLInputElement, opts: Record<string, unknown>) => {
      addListener: (event: string, cb: () => void) => void
      getPlace: () => {
        geometry?: { location: GoogleLatLng }
        formatted_address?: string
        name?: string
        address_components?: Array<{ long_name: string; types: string[] }>
      }
    }
    AutocompleteService: new () => {
      getPlacePredictions: (
        req: { input: string; componentRestrictions?: { country: string | string[] } },
        cb: (predictions: Array<{ description: string; place_id: string }> | null, status: string) => void,
      ) => void
    }
    PlacesService: new (el: HTMLElement) => {
      getDetails: (
        req: { placeId: string; fields: string[] },
        cb: (
          place: {
            geometry?: { location: GoogleLatLng }
            formatted_address?: string
            name?: string
          } | null,
          status: string,
        ) => void,
      ) => void
    }
    PlacesServiceStatus?: { OK: string }
  }
  LatLngBounds: new () => { extend: (c: { lat: number; lng: number }) => void }
  InfoWindow: new (opts?: Record<string, unknown>) => {
    setContent: (content: string | HTMLElement) => void
    open: (opts: { map: unknown; anchor?: unknown }) => void
    close: () => void
  }
  Size: new (width: number, height: number) => unknown
  Point: new (x: number, y: number) => unknown
  SymbolPath: { CIRCLE: unknown }
  event: {
    trigger: (target: unknown, event: string) => void
    clearInstanceListeners: (target: object) => void
  }
}

type WindowWithMaps = Window & {
  google?: { maps?: GoogleMapsNamespace }
  __hispGoogleMapsReady?: () => void
}

const WEB_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || ''
const SCRIPT_ATTR = 'data-hisp-google-maps'

let loadPromise: Promise<GoogleMapsNamespace> | null = null

export function googleMapsWebKeyConfigured(): boolean {
  return WEB_KEY.length > 0
}

export function getGoogleMapsApi(): GoogleMapsNamespace | null {
  return (window as WindowWithMaps).google?.maps ?? null
}

export function loadGoogleMapsApi(): Promise<GoogleMapsNamespace> {
  if (!WEB_KEY) {
    return Promise.reject(new Error(tx('Google Maps no configurado. Defina VITE_GOOGLE_MAPS_API_KEY (HISP_MAPS_WEB).')))
  }
  const existing = getGoogleMapsApi()
  if (existing?.places)
  return Promise.resolve(existing)
  if (loadPromise)
  return loadPromise

  loadPromise = new Promise((resolve, reject) => {
    const w = window as WindowWithMaps
    const finish = () => {
      const api = getGoogleMapsApi()
      if (api?.places) {
        resolve(api)
        return
      }
      reject(new Error(tx('Google Maps cargó sin Places API.')))
    }

    if (getGoogleMapsApi()?.places) {
      finish()
      return
    }

    const prior = document.querySelector<HTMLScriptElement>(tx('script[{v0}="1"],script[src*="maps.googleapis.com/maps/api/js"]', { v0: SCRIPT_ATTR }))
    if (prior) {
      const check = window.setInterval(() => {
        if (getGoogleMapsApi()?.places) {
          window.clearInterval(check)
          finish()
        }
      }, 150)
      window.setTimeout(() => {
        window.clearInterval(check)
        if (!getGoogleMapsApi()?.places) {
          loadPromise = null
          reject(new Error(tx('Google Maps no respondió a tiempo.')))
        }
      }, 15000)
      return
    }

    w.__hispGoogleMapsReady = () => {
      delete w.__hispGoogleMapsReady
      finish()
    }
    const script = document.createElement('script')
    script.async = true
    script.defer = true
    script.setAttribute(SCRIPT_ATTR, '1')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(WEB_KEY)}&libraries=places&callback=__hispGoogleMapsReady`
    script.onerror = () => {
      loadPromise = null
      delete w.__hispGoogleMapsReady
      reject(new Error(tx('No se pudo cargar Google Maps JavaScript API.')))
    }
    document.head.appendChild(script)
  })

  return loadPromise
}
