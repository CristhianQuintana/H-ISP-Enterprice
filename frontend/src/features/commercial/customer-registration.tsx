import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { geocodeAddress, reverseGeocode, type GeocodeHit } from '../../services/maps/geocode-api.ts'
import { getGoogleMapsApi, loadGoogleMapsApi } from '../../services/maps/google-maps-loader.ts'
import { fetchPlaceLocation, searchPlaceSuggestions, type PlaceSuggestion } from '../../services/maps/places-api.ts'
import { clearFormDraft, writeFormDraft, type FormDraft } from '../drafts/form-drafts.ts'
import { Workspace } from '../shell/Workspace.tsx'
import {
  blankServiceDraft,
  commercialValid,
  CustomerEditEquipmentStep,
  CustomerEditServicesStep,
  draftFromService,
  draftPayload,
  equipmentValid,
  type ServiceDraft,
} from './customer-edit-services.tsx'
import './customer-registration.css'

export interface RegistrationFields {
  companyId: string
  documentType: 'DNI' | 'CE' | 'RUC'
  documentNumber: string
  givenNames: string
  paternalSurname: string
  maternalSurname: string
  birthDate: string
  sex: '' | 'FEMALE' | 'MALE' | 'UNDISCLOSED'
  displayName: string
  tradeName: string
  sunatCondition: string
  sunatStatus: string
  legalRepresentativeName: string
  legalRepresentativeDocument: string
  email: string
  phone: string
  alternatePhone: string
  billingAddress: string
  department: string
  province: string
  district: string
  zone: string
  installationAddress: string
  latitude: string
  longitude: string
  nodeName: string
  nodeId: string
  notes: string
  serviceName: string
  serviceType: string
  capacity: string
  agreement: string
  contractDocumentType: string
  currency: string
  installationPrice: string
  rentPrice: string
  contractNumber: string
  contractDate: string
  validityAmount: string
  validityUnit: 'MONTHS' | 'DAYS'
  validUntil: string
  activatedOn: string
  equipmentDeliveryMode: string
  equipmentDescription: string
  recordedStatus: string
  deactivatedOn: string
  technicianName: string
  technicianEmployeeId: string
  equipmentPickupStatus: string
  equipmentIp: string
  equipmentPassword: string
  iptvEnabled: '' | 'YES' | 'NO'
  iptvNote: string
}

interface CompanyOption { companyId: string; legalName: string }
interface LookupOption { id: string; name?: string; fullName?: string; secondary: string }
interface EditingCustomer {
  id: string
  companyId: string
  customerType: 'DOMESTIC' | 'CORPORATE'
  code: string
  displayName: string
  documentType: string
  documentNumber: string
  email: string
  phone: string | null
  givenNames?: string | null
  paternalSurname?: string | null
  maternalSurname?: string | null
  birthDate?: string | null
  sex?: string | null
  tradeName?: string | null
  sunatCondition?: string | null
  sunatStatus?: string | null
  legalRepresentativeName?: string | null
  legalRepresentativeDocument?: string | null
  alternatePhone?: string | null
  billingAddress?: string | null
  department?: string | null
  province?: string | null
  district?: string | null
  zone?: string | null
  installationAddress?: string | null
  latitude?: string | null
  longitude?: string | null
  notes?: string | null
  hasHousingImage?: boolean
  services?: Array<{ id: string; name: string } & Record<string, unknown>>
}

const HUANCAYO = { lat: -12.0651, lng: -75.2049 }

const STEP_NAMES = [
  'Identificación del cliente',
  'Contacto y direcciones',
  'Servicio y contrato',
  'Equipos y revisión',
] as const

const BLANK: RegistrationFields = {
  companyId: '', documentType: 'DNI', documentNumber: '', givenNames: '', paternalSurname: '', maternalSurname: '',
  birthDate: '', sex: '', displayName: '', tradeName: '', sunatCondition: '', sunatStatus: '',
  legalRepresentativeName: '', legalRepresentativeDocument: '', email: '', phone: '', alternatePhone: '',
  billingAddress: '', department: '', province: '', district: '', zone: '', installationAddress: '',
  latitude: '', longitude: '', nodeName: '', nodeId: '', notes: '',
  serviceName: '', serviceType: '', capacity: '', agreement: '', contractDocumentType: '', currency: 'PEN',
  installationPrice: '', rentPrice: '', contractNumber: '', contractDate: '', validityAmount: '',
  validityUnit: 'MONTHS', validUntil: '', activatedOn: '',
  equipmentDeliveryMode: '', equipmentDescription: '', recordedStatus: '', deactivatedOn: '',
  technicianName: '', technicianEmployeeId: '', equipmentPickupStatus: 'NA', equipmentIp: '', equipmentPassword: '', iptvEnabled: '', iptvNote: '',
}

function blank(companyId: string, type: 'DOMESTIC' | 'CORPORATE'): RegistrationFields {
  return { ...BLANK, companyId, documentType: type === 'CORPORATE' ? 'RUC' : 'DNI' }
}

function fromCustomer(row: EditingCustomer): RegistrationFields {
  const type = row.customerType === 'CORPORATE' ? 'CORPORATE' : 'DOMESTIC'
  const documentType = row.documentType === 'RUC' || row.documentType === 'CE' ? row.documentType : 'DNI'
  return {
    ...blank(row.companyId, type),
    documentType,
    documentNumber: row.documentNumber ?? '',
    givenNames: row.givenNames || (type === 'DOMESTIC' ? row.displayName : ''),
    paternalSurname: row.paternalSurname ?? '',
    maternalSurname: row.maternalSurname ?? '',
    birthDate: (row.birthDate ?? '').slice(0, 10),
    sex: row.sex === 'FEMALE' || row.sex === 'MALE' || row.sex === 'UNDISCLOSED' ? row.sex : '',
    displayName: row.displayName ?? '',
    tradeName: row.tradeName ?? '',
    sunatCondition: row.sunatCondition ?? '',
    sunatStatus: row.sunatStatus ?? '',
    legalRepresentativeName: row.legalRepresentativeName ?? '',
    legalRepresentativeDocument: row.legalRepresentativeDocument ?? '',
    email: row.email ?? '',
    phone: row.phone ?? '',
    alternatePhone: row.alternatePhone ?? '',
    billingAddress: row.billingAddress ?? '',
    department: row.department ?? '',
    province: row.province ?? '',
    district: row.district ?? '',
    zone: row.zone ?? '',
    installationAddress: row.installationAddress ?? '',
    latitude: row.latitude ?? '',
    longitude: row.longitude ?? '',
    notes: row.notes ?? '',
  }
}

function documentError(type: RegistrationFields['documentType'], value: string): string | null {
  const text = value.trim()
  if (!text) return 'Ingrese el número de documento.'
  if (type === 'DNI' && !/^\d{8}$/.test(text)) return 'El DNI debe tener 8 dígitos.'
  if (type === 'RUC' && !/^\d{11}$/.test(text)) return 'El RUC debe tener 11 dígitos.'
  if (type === 'CE' && !/^[A-Za-z0-9]{9,12}$/.test(text)) return 'El carné de extranjería debe tener entre 9 y 12 caracteres.'
  return null
}

function emailError(value: string): string | null {
  if (!value.trim()) return 'Ingrese el correo electrónico.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'El correo no tiene un formato válido.'
  return null
}

function phoneError(value: string, required: boolean): string | null {
  if (!value) return required ? 'Ingrese el celular principal.' : null
  if (/\D/.test(value)) return 'Solo se permiten números.'
  if (required && !/^\d{9}$/.test(value)) return 'El celular debe tener exactamente 9 dígitos.'
  if (!required && !/^\d{7,15}$/.test(value)) return 'Use entre 7 y 15 dígitos.'
  return null
}

function digitsOnly(value: string, max: number): string {
  return value.replace(/\D/g, '').slice(0, max)
}

function coordinateError(latitude: string, longitude: string): string | null {
  const lat = latitude.trim().replace(',', '.')
  const lng = longitude.trim().replace(',', '.')
  if (!lat && !lng) return null
  if (!lat || !lng) return 'Indique latitud y longitud juntas, o deje ambas vacías.'
  const latNumber = Number(lat)
  const lngNumber = Number(lng)
  if (!Number.isFinite(latNumber) || latNumber < -90 || latNumber > 90) return 'La latitud debe estar entre -90 y 90.'
  if (!Number.isFinite(lngNumber) || lngNumber < -180 || lngNumber > 180) return 'La longitud debe estar entre -180 y 180.'
  return null
}

function parseCoord(value: string): number | null {
  const n = Number(value.trim().replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

function step1Valid(type: 'DOMESTIC' | 'CORPORATE', fields: RegistrationFields): boolean {
  if (!fields.companyId) return false
  if (documentError(fields.documentType, fields.documentNumber)) return false
  if (type === 'DOMESTIC') return Boolean(fields.givenNames.trim() && fields.paternalSurname.trim())
  return Boolean(fields.displayName.trim())
}

function step2Valid(fields: RegistrationFields): boolean {
  return (
    emailError(fields.email) === null
    && phoneError(fields.phone, true) === null
    && Boolean(fields.billingAddress.trim())
    && Boolean(fields.installationAddress.trim())
    && Boolean(fields.district.trim())
    && Boolean(fields.province.trim())
    && Boolean(fields.department.trim())
    && coordinateError(fields.latitude, fields.longitude) === null
  )
}

type GoogleMap = {
  setCenter: (pos: { lat: number; lng: number }) => void
  setZoom: (z: number) => void
  panTo: (pos: { lat: number; lng: number }) => void
  addListener: (event: string, cb: (e: { latLng: { lat: () => number; lng: () => number } }) => void) => void
}
type GoogleMarker = {
  setPosition: (pos: { lat: number; lng: number }) => void
  addListener: (event: string, cb: (e: { latLng: { lat: () => number; lng: () => number } }) => void) => void
}

export function CustomerRegistration({ companies, userId, editing, resume, canManageServices = false, canSeeEquipment = false, onBack, onCancel, onSaved }: {
  companies: CompanyOption[]
  userId: string
  editing: EditingCustomer | null
  resume: FormDraft<RegistrationFields> | null
  canManageServices?: boolean
  canSeeEquipment?: boolean
  onBack: () => void
  onCancel: () => void
  onSaved: (message: string) => Promise<void>
}) {
  const initialType = editing?.customerType ?? resume?.customerType ?? (resume?.fields.documentType === 'RUC' ? 'CORPORATE' : 'DOMESTIC')
  const initialCompany = companies.length === 1 ? companies[0]?.companyId ?? '' : ''
  const [customerType, setCustomerType] = useState<'DOMESTIC' | 'CORPORATE'>(initialType)
  const [step, setStep] = useState(() => {
    const restored = resume?.step
    if (typeof restored === 'number' && restored >= 0) return Math.min(3, restored)
    return 0
  })
  const [reviewed, setReviewed] = useState(resume?.reviewed === true)
  const [bags, setBags] = useState(() => {
    const domestic = blank(initialCompany, 'DOMESTIC')
    const corporate = blank(initialCompany, 'CORPORATE')
    if (editing) {
      const filled = fromCustomer(editing)
      return editing.customerType === 'CORPORATE'
        ? { domestic, corporate: { ...corporate, ...filled, companyId: filled.companyId } }
        : { domestic: { ...domestic, ...filled, companyId: filled.companyId }, corporate }
    }
    if (resume?.fields) {
      const fields = { ...domestic, ...BLANK, ...resume.fields, companyId: resume.fields.companyId || initialCompany }
      const type = resume.customerType ?? (fields.documentType === 'RUC' ? 'CORPORATE' : 'DOMESTIC')
      return type === 'CORPORATE'
        ? { domestic, corporate: { ...corporate, ...fields, documentType: fields.documentType === 'RUC' ? 'RUC' as const : fields.documentType } }
        : { domestic: fields, corporate }
    }
    return { domestic, corporate }
  })
  const [housing, setHousing] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [housingRemoved, setHousingRemoved] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [leaveAction, setLeaveAction] = useState<(() => void) | null>(null)
  const [catalogs, setCatalogs] = useState<{ services: import('./customer-edit-services.tsx').CatalogServiceOffer[] }>({ services: [] })
  const [removedServiceIds, setRemovedServiceIds] = useState<string[]>([])
  const photoInputRef = useRef<HTMLInputElement | null>(null)
  const placesSession = useRef(crypto.randomUUID())
  const [mapSearch, setMapSearch] = useState('')
  const [mapStatus, setMapStatus] = useState('Busca una dirección, selecciona el punto en el mapa o ingresa latitud y longitud.')
  const [lookup, setLookup] = useState<{ tone: 'info' | 'ok' | 'warn'; text: string } | null>(null)
  const [emailTouched, setEmailTouched] = useState(false)
  const [phoneTouched, setPhoneTouched] = useState(false)
  const [placeSuggestions, setPlaceSuggestions] = useState<PlaceSuggestion[]>([])
  const [placeStatus, setPlaceStatus] = useState<'idle' | 'loading' | 'empty' | 'error'>('idle')
  const [geoChoices, setGeoChoices] = useState<GeocodeHit[]>([])
  const [nodeQuery, setNodeQuery] = useState('')
  const [nodeHits, setNodeHits] = useState<LookupOption[]>([])
  const [nodeEmpty, setNodeEmpty] = useState(false)
  const [photoDrag, setPhotoDrag] = useState(false)
  const [looking, setLooking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [mapsReady, setMapsReady] = useState(false)
  const [existingServices, setExistingServices] = useState<ServiceDraft[]>(() => (editing?.services ?? []).map(draftFromService))
  const [pendingServices, setPendingServices] = useState<ServiceDraft[]>([])
  const dirty = useRef(false)
  const discarded = useRef(false)
  const mapCanvasRef = useRef<HTMLDivElement | null>(null)
  const mapSearchRef = useRef<HTMLInputElement | null>(null)
  const mapInstance = useRef<GoogleMap | null>(null)
  const mapMarker = useRef<GoogleMarker | null>(null)
  const applyCoordinatesRef = useRef<(lat: number, lng: number, status: string) => void>(() => undefined)

  const fields = customerType === 'CORPORATE' ? bags.corporate : bags.domestic
  const progress = ((step + 1) / 4) * 100

  useEffect(() => {
    if (editing || discarded.current) return
    const timer = window.setTimeout(() => {
      if (discarded.current) return
      const files: Record<string, { name: string; type: string; blob: Blob }> = housing ? { housing: { name: housing.name, type: housing.type, blob: housing } } : {}
      void writeFormDraft(userId, 'customer-create', { updatedAt: Date.now(), fields, files, step, customerType, reviewed }).catch(() => undefined)
      void apiClient.putJson('/api/v1/form-drafts/customer-create', {
        step,
        payload: { fields, customerType, reviewed },
      }).then(() => {
        if (!discarded.current) return
        return apiClient.deleteJson('/api/v1/form-drafts/customer-create').catch(() => undefined)
      }).catch(() => undefined)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [fields, editing, userId, step, customerType, reviewed, housing])

  useEffect(() => {
    if (editing || !resume?.files?.housing) return
    const file = resume.files.housing
    const restored = new File([file.blob], file.name, { type: file.type })
    choosePhoto(restored)
  }, [editing, resume])

  useEffect(() => {
    if (!editing?.hasHousingImage) return
    let cancelled = false
    let objectUrl = ''
    void apiClient.getBlob(`/api/v1/customers/${editing.id}/housing`).then((blob) => {
      if (cancelled) return
      objectUrl = URL.createObjectURL(blob)
      setPreview(objectUrl)
    }).catch(() => undefined)
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [editing])

  useEffect(() => {
    if (!fields.companyId) return
    void apiClient.getJson(`/api/v1/catalog/services/available-for-contract?companyId=${encodeURIComponent(fields.companyId)}&segment=${customerType}`).then((body) => {
      setCatalogs({ services: Array.isArray(body) ? body as import('./customer-edit-services.tsx').CatalogServiceOffer[] : [] })
    }).catch(() => setCatalogs({ services: [] }))
  }, [fields.companyId, customerType])

  useEffect(() => {
    if (!leaveOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLeaveOpen(false)
        setLeaveAction(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [leaveOpen])

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  useEffect(() => {
    if (mapsReady) return
    let cancelled = false
    void loadGoogleMapsApi()
      .then(() => {
        if (!cancelled) setMapsReady(true)
      })
      .catch(() => {
        if (!cancelled) {
          setMapStatus('No se pudo cargar Google Maps. No se muestra un mapa vacío ni resultados simulados.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [mapsReady])

  useEffect(() => {
    if (!mapsReady || step !== 1 || !mapCanvasRef.current) return
    const maps = getGoogleMapsApi()
    if (!maps) return
    const startLat = parseCoord(fields.latitude)
    const startLng = parseCoord(fields.longitude)
    const start = startLat != null && startLng != null
      ? { lat: startLat, lng: startLng }
      : HUANCAYO
    const map = new maps.Map(mapCanvasRef.current, {
      center: start,
      zoom: startLat != null && startLng != null ? 17 : 14,
      mapTypeControl: true,
      streetViewControl: false,
      fullscreenControl: true,
    }) as unknown as GoogleMap
    mapInstance.current = map
    mapMarker.current = null
    map.addListener('click', (event) => {
      applyCoordinatesRef.current(event.latLng.lat(), event.latLng.lng(), 'Coordenadas seleccionadas en el mapa.')
    })
    if (startLat != null && startLng != null) {
      applyCoordinatesRef.current(startLat, startLng, `Ubicación cargada: ${startLat}, ${startLng}.`)
    }
    return () => {
      mapInstance.current = null
      mapMarker.current = null
    }
  }, [mapsReady, step])

  function update(patch: Partial<RegistrationFields>) {
    dirty.current = true
    setBags((current) => {
      const next = customerType === 'CORPORATE'
        ? { ...current, corporate: { ...current.corporate, ...patch } }
        : { ...current, domestic: { ...current.domestic, ...patch } }
      if (patch.companyId) {
        next.domestic = { ...next.domestic, companyId: patch.companyId }
        next.corporate = { ...next.corporate, companyId: patch.companyId }
      }
      return next
    })
  }

  function applyCoordinates(lat: number, lng: number, status: string) {
    update({ latitude: lat.toFixed(7), longitude: lng.toFixed(7) })
    setMapStatus(status)
    const maps = getGoogleMapsApi()
    if (mapInstance.current && maps) {
      const position = { lat, lng }
      if (!mapMarker.current) {
        mapMarker.current = new maps.Marker({
          position,
          map: mapInstance.current,
          draggable: true,
        }) as unknown as GoogleMarker
        mapMarker.current.addListener('dragend', (event) => {
          const nextLat = event.latLng.lat()
          const nextLng = event.latLng.lng()
          applyCoordinatesRef.current(nextLat, nextLng, 'Marcador ajustado. Actualizando dirección…')
          void reverseGeocode(nextLat, nextLng)
            .then((hit) => {
              if (hit.formattedAddress) {
                setMapSearch(hit.formattedAddress)
                update({ installationAddress: fields.installationAddress.trim() ? fields.installationAddress : hit.formattedAddress })
              }
              setMapStatus(`Marcador ajustado: ${nextLat.toFixed(7)}, ${nextLng.toFixed(7)}.`)
            })
            .catch(() => {
              setMapStatus(`Marcador ajustado: ${nextLat.toFixed(7)}, ${nextLng.toFixed(7)}.`)
            })
        })
      } else {
        mapMarker.current.setPosition(position)
      }
      mapInstance.current.panTo(position)
      mapInstance.current.setZoom(18)
    }
  }
  applyCoordinatesRef.current = applyCoordinates

  useEffect(() => {
    if (!mapsReady || step !== 1) return
    const query = mapSearch.trim()
    if (query.length < 3) {
      setPlaceSuggestions([])
      setPlaceStatus('idle')
      return
    }
    setPlaceStatus('loading')
    const timer = window.setTimeout(() => {
      void searchPlaceSuggestions(query, placesSession.current)
        .then((rows) => {
          setPlaceSuggestions(rows)
          setPlaceStatus(rows.length === 0 ? 'empty' : 'idle')
        })
        .catch((caught: unknown) => {
          console.error('Google Places', caught)
          setPlaceSuggestions([])
          setPlaceStatus('error')
        })
    }, 400)
    return () => window.clearTimeout(timer)
  }, [mapSearch, mapsReady, step])

  useEffect(() => {
    if (!fields.companyId) return
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ companyId: fields.companyId })
      if (nodeQuery.trim()) params.set('q', nodeQuery.trim())
      void apiClient.getJson(`/api/v1/customers/lookups/nodes?${params.toString()}`).then((body) => {
        const rows = Array.isArray(body) ? body.filter(isLookup) : []
        setNodeHits(rows)
        setNodeEmpty(rows.length === 0 && nodeQuery.trim().length > 0)
      }).catch(() => { setNodeHits([]); setNodeEmpty(true) })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [fields.companyId, nodeQuery, fields.nodeId])

  function selectPlace(placeId: string, description: string) {
    void fetchPlaceLocation(placeId, placesSession.current)
      .then((place) => {
        placesSession.current = crypto.randomUUID()
        setMapSearch(place.formattedAddress || description)
        setPlaceSuggestions([])
        applyCoordinates(place.latitude, place.longitude, `Ubicación encontrada: ${place.formattedAddress || description}.`)
      })
      .catch((caught: unknown) => {
        console.error('Google Places details', caught)
        setMapStatus('No se encontró una ubicación precisa. Seleccione el punto en el mapa.')
      })
  }

  function switchType(next: 'DOMESTIC' | 'CORPORATE') {
    if (next === customerType) return
    dirty.current = true
    setLookup(null)
    setCustomerType(next)
  }

  async function discardCreateDraft() {
    if (editing) return
    discarded.current = true
    sessionStorage.setItem('hisp-customer-create-closed', '1')
    await clearFormDraft(userId, 'customer-create').catch(() => undefined)
    await apiClient.deleteJson('/api/v1/form-drafts/customer-create').catch(() => undefined)
  }

  function leave(action: () => void) {
    setLeaveAction(() => () => {
      void discardCreateDraft().then(action)
    })
    setLeaveOpen(true)
  }

  async function consult() {
    if (fields.documentType === 'CE') {
      setLookup({ tone: 'info', text: 'El carné de extranjería se valida de forma manual. La consulta RENIEC disponible aplica a DNI.' })
      return
    }
    setLooking(true)
    setLookup({ tone: 'info', text: 'Consultando al proveedor desde el servidor…' })
    try {
      const kind = fields.documentType === 'RUC' ? 'ruc' : 'dni'
      const body = await apiClient.postJson(`/api/v1/customers/lookup/${kind}`, { number: fields.documentNumber.trim() })
      const row = body as {
        fullName?: string | null; firstName?: string | null; paternalSurname?: string | null; maternalSurname?: string | null
        birthDate?: string | null; sex?: string | null; address?: string | null
        locationDepartment?: string | null; locationProvince?: string | null; locationDistrict?: string | null
        legalName?: string | null; tradeName?: string | null; taxStatus?: string | null; taxpayerCondition?: string | null
      }
      if (fields.documentType === 'RUC') {
        update({
          displayName: fields.displayName.trim() ? fields.displayName : (row.legalName || row.fullName || ''),
          tradeName: fields.tradeName.trim() ? fields.tradeName : (row.tradeName || ''),
          sunatStatus: row.taxStatus || '',
          sunatCondition: row.taxpayerCondition || '',
          billingAddress: fields.billingAddress.trim() ? fields.billingAddress : (row.address || ''),
          installationAddress: fields.installationAddress.trim() ? fields.installationAddress : (row.address || ''),
          department: fields.department.trim() ? fields.department : (row.locationDepartment || ''),
          province: fields.province.trim() ? fields.province : (row.locationProvince || ''),
          district: fields.district.trim() ? fields.district : (row.locationDistrict || ''),
        })
      } else {
        update({
          givenNames: fields.givenNames.trim() ? fields.givenNames : (row.firstName || ''),
          paternalSurname: fields.paternalSurname.trim() ? fields.paternalSurname : (row.paternalSurname || ''),
          maternalSurname: fields.maternalSurname.trim() ? fields.maternalSurname : (row.maternalSurname || ''),
          birthDate: fields.birthDate ? fields.birthDate : (row.birthDate || ''),
          sex: fields.sex || (row.sex === 'F' ? 'FEMALE' : row.sex === 'M' ? 'MALE' : ''),
          billingAddress: fields.billingAddress.trim() ? fields.billingAddress : (row.address || ''),
          installationAddress: fields.installationAddress.trim() ? fields.installationAddress : (row.address || ''),
          department: fields.department.trim() ? fields.department : (row.locationDepartment || ''),
          province: fields.province.trim() ? fields.province : (row.locationProvince || ''),
          district: fields.district.trim() ? fields.district : (row.locationDistrict || ''),
        })
      }
      setLookup({ tone: 'ok', text: 'Se encontraron datos. Revíselos y corríjalos si corresponde antes de registrar.' })
      const address = (fields.documentType === 'RUC' ? (row.address || '') : (row.address || '')).trim()
      const located = [address, row.locationDistrict, row.locationProvince, row.locationDepartment].filter(Boolean).join(', ')
      if (located) {
        setMapSearch(located)
        void geocodeAddress(located)
          .then((hit) => {
            if (hit.ambiguous || hit.reliable === false) {
              setGeoChoices(hit.candidates?.length ? hit.candidates : [hit])
              setMapStatus('La dirección de RENIEC no identifica un punto exacto. Confirme una coincidencia o busque manualmente. No se guardaron coordenadas.')
              return
            }
            applyCoordinates(hit.latitude, hit.longitude, `Ubicación sugerida a partir de la dirección de RENIEC: ${hit.formattedAddress || located}. Confirme el marcador antes de guardar.`)
          })
          .catch(() => {
            setMapStatus('Se conservó la dirección de RENIEC. No se encontró una coincidencia geográfica; busque el punto manualmente.')
          })
      }
    } catch (caught) {
      const text = caught instanceof ApiError ? caught.message : 'El proveedor no respondió. Puede completar el registro manualmente.'
      setLookup({ tone: 'warn', text })
    } finally {
      setLooking(false)
    }
  }

  function choosePhoto(file: File | null) {
    setPhotoError(null)
    if (preview) URL.revokeObjectURL(preview)
    const allowed = ['image/jpeg', 'image/png', 'image/webp']
    if (!file) {
      setHousing(null)
      setPreview(null)
      setHousingRemoved(true)
      dirty.current = true
      return
    }
    const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
    if (!allowed.includes(file.type) || !['jpg', 'jpeg', 'png', 'webp'].includes(extension) || file.size > 5 * 1024 * 1024) {
      setHousing(null)
      setPreview(null)
      setPhotoError('Use una imagen JPG, JPEG, PNG o WEBP de hasta 5 MB.')
      return
    }
    setHousing(file)
    setHousingRemoved(false)
    setPreview(URL.createObjectURL(file))
    dirty.current = true
  }

  async function searchMapLocation() {
    const query = mapSearch.trim() || fields.installationAddress.trim()
    if (!query) {
      setMapStatus('Ingrese una dirección o ambas coordenadas para buscar.')
      return
    }
    setMapStatus('Geocodificando dirección…')
    setGeoChoices([])
    void geocodeAddress(query)
      .then((hit) => {
        if (hit.ambiguous || hit.reliable === false) {
          setGeoChoices(hit.candidates?.length ? hit.candidates : [hit])
          setMapStatus('Hay varias coincidencias o la ubicación es imprecisa. Seleccione una alternativa o ajuste el marcador. No se guardaron coordenadas automáticamente.')
          return
        }
        applyCoordinates(
          hit.latitude,
          hit.longitude,
          'Ubicación geocodificada. Confirme el marcador antes de guardar.',
        )
        if (hit.formattedAddress) setMapSearch(hit.formattedAddress)
      })
      .catch((caught: unknown) => {
        setMapStatus(caught instanceof ApiError ? caught.message : 'No se pudo geocodificar la dirección.')
      })
  }

  function locateByCoordinates() {
    const problem = coordinateError(fields.latitude, fields.longitude)
    if (problem) {
      setMapStatus(problem)
      setError(problem)
      return
    }
    const lat = parseCoord(fields.latitude)
    const lng = parseCoord(fields.longitude)
    if (lat == null || lng == null) {
      setMapStatus('Se requieren latitud y longitud válidas.')
      return
    }
    setError(null)
    applyCoordinates(lat, lng, `Punto ubicado mediante coordenadas: ${lat}, ${lng}.`)
  }

  function validateCurrentStep(): boolean {
    setError(null)
    if (step === 0 && !step1Valid(customerType, fields)) {
      setError('Complete los campos obligatorios de identificación.')
      return false
    }
    if (step === 1 && !step2Valid(fields)) {
      setEmailTouched(true)
      setPhoneTouched(true)
      setError(emailError(fields.email) || phoneError(fields.phone, true) || coordinateError(fields.latitude, fields.longitude) || 'Complete contacto, direcciones y ubicación geográfica.')
      return false
    }
    if (step === 2) {
      const rows = [...existingServices, ...pendingServices]
      if (rows.length === 0) {
        setError('Agregue al menos un servicio.')
        return false
      }
      const pendingRows = rows.filter((item) => !item.id || item.dirty || !editing)
      if (pendingRows.some((item) => !commercialValid(item, catalogs.services.length > 0))) {
        setError('Complete servicio, tipo, capacidad, unidad, convenio, comprobante, moneda y precio de renta en cada servicio.')
        return false
      }
    }
    if (step === 3) {
      const rows = [...existingServices, ...pendingServices]
      if (rows.some((item) => (!item.id || item.dirty || !editing) && !equipmentValid(item, customerType))) {
        setError('Indique modalidad, estado y equipos de cada servicio. En clientes domésticos confirme IPTV.')
        return false
      }
    }
    if (!editing && step === 3 && !reviewed) {
      setError('Confirme la revisión de los datos antes de registrar.')
      return false
    }
    return true
  }

  function go(next: number) {
    if (next > step && !validateCurrentStep()) return
    setStep(Math.max(0, Math.min(3, next)))
  }

  function move(delta: number) {
    if (delta > 0 && step === 3) {
      void save()
      return
    }
    go(step + delta)
  }

  async function save() {
    if (busy) return
    if (!validateCurrentStep()) return
    const serviceRows = [...existingServices, ...pendingServices]
    const pendingRows = serviceRows.filter((item) => !item.id || item.dirty || !editing)
    if (!step1Valid(customerType, fields) || !step2Valid(fields) || serviceRows.length === 0) return
    if (pendingRows.some((item) => !commercialValid(item, catalogs.services.length > 0) || !equipmentValid(item, customerType))) return
    if (!editing && !reviewed) return
    setBusy(true)
    setError(null)
    const payload = {
      companyId: fields.companyId,
      customerType,
      documentType: fields.documentType,
      documentNumber: fields.documentNumber.trim(),
      displayName: customerType === 'CORPORATE'
        ? fields.displayName.trim()
        : [fields.givenNames, fields.paternalSurname, fields.maternalSurname].filter(Boolean).join(' '),
      givenNames: fields.givenNames.trim() || null,
      paternalSurname: fields.paternalSurname.trim() || null,
      maternalSurname: fields.maternalSurname.trim() || null,
      birthDate: fields.birthDate || null,
      sex: fields.sex || null,
      tradeName: fields.tradeName.trim() || null,
      sunatCondition: fields.sunatCondition.trim() || null,
      sunatStatus: fields.sunatStatus.trim() || null,
      legalRepresentativeName: fields.legalRepresentativeName.trim() || null,
      legalRepresentativeDocument: fields.legalRepresentativeDocument.trim() || null,
      email: fields.email.trim(),
      phone: digitsOnly(fields.phone, 9),
      alternatePhone: digitsOnly(fields.alternatePhone, 15) || null,
      billingAddress: fields.billingAddress.trim() || null,
      installationAddress: fields.installationAddress.trim() || null,
      zone: fields.zone.trim() || null,
      district: fields.district.trim() || null,
      province: fields.province.trim() || null,
      department: fields.department.trim() || null,
      latitude: fields.latitude.trim().replace(',', '.') || null,
      longitude: fields.longitude.trim().replace(',', '.') || null,
      notes: fields.notes.trim() || null,
    }
    try {
      const body = editing
        ? await apiClient.patchJson(`/api/v1/customers/${editing.id}/edit`, {
          ...payload,
          updatedServices: existingServices.filter((item) => item.dirty && item.id).map((item) => ({ id: item.id, ...draftPayload(item, customerType) })),
          newServices: pendingServices.map((item) => draftPayload(item, customerType)),
          removedServiceIds,
        })
        : await apiClient.postJson('/api/v1/customers', {
          ...payload,
          services: pendingServices.map((item) => draftPayload(item, customerType)),
        })
      const created = body as { id?: string }
      const customerId = created.id ?? editing?.id
      if (housing && customerId) {
        const data = new FormData()
        data.append('file', housing)
        await apiClient.postForm(`/api/v1/customers/${customerId}/housing`, data)
      } else if (housingRemoved && customerId) {
        await apiClient.deleteJson(`/api/v1/customers/${customerId}/housing`)
      }
      if (!editing) {
        await clearFormDraft(userId, 'customer-create')
        await apiClient.deleteJson('/api/v1/form-drafts/customer-create').catch(() => undefined)
      }
      dirty.current = false
      await onSaved(editing ? 'Los cambios del cliente y sus servicios quedaron guardados.' : 'El cliente y sus servicios quedaron registrados.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo guardar el cliente.')
      setBusy(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (step < 3) {
      move(1)
      return
    }
    await save()
  }

  const companiesAvailable = companies.length > 0
  const lastStep = 3
  const serviceRows = [...existingServices, ...pendingServices]
  const pendingRows = serviceRows.filter((item) => !item.id || item.dirty || !editing)
  const canFinish = step1Valid(customerType, fields) && step2Valid(fields) && serviceRows.length > 0 && pendingRows.every((item) => commercialValid(item, catalogs.services.length > 0) && equipmentValid(item, customerType)) && (editing || reviewed)

  return (
    <Workspace title="Clientes">
      <div className={`hisp-register mx-auto w-full max-w-[1500px] ${customerType === 'CORPORATE' ? 'is-corporate' : ''}`}>
        <button type="button" className="back" onClick={() => leave(onBack)}>← Volver al directorio</button>
        <div className="pagehead">
          <div>
            <h1>{editing ? 'Editar cliente' : 'Registrar cliente'}</h1>
            <p>Registra la ficha del cliente y uno o varios servicios, cada uno con sus condiciones y equipos.</p>
            <div className="bar" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
          </div>
          <div className="hero-right">
            <b>Paso {step + 1} de 4</b>
            <br />
            <span>{STEP_NAMES[step]}</span>
          </div>
        </div>

        <form className="card" onSubmit={(event) => void submit(event)}>
          <div className="cardhead">
            <strong>Ficha de cliente y servicio</strong>
            <span><b className="dot">●</b> Obligatorio · Los campos opcionales están identificados</span>
          </div>

          {editing ? null : (
          <div className="type-row" role="radiogroup" aria-label="Tipo de cliente">
            <label className={`type ${customerType === 'DOMESTIC' ? 'active' : ''}`}>
              <input type="radio" name="customerType" checked={customerType === 'DOMESTIC'} onChange={() => switchType('DOMESTIC')} />
              <span><b>Cliente doméstico</b><small>Persona natural · DNI / CE</small></span>
            </label>
            <label className={`type ${customerType === 'CORPORATE' ? 'active' : ''}`}>
              <input type="radio" name="customerType" checked={customerType === 'CORPORATE'} onChange={() => switchType('CORPORATE')} />
              <span><b>Cliente corporativo</b><small>Empresa u organización · RUC</small></span>
            </label>
          </div>
          )}

          <div className="steps" role="tablist" aria-label="Pasos del registro">
            {STEP_NAMES.map((name, index) => (
              <button
                key={name}
                type="button"
                role="tab"
                className={`step ${index === step ? 'active' : ''} ${index < step ? 'done' : ''}`}
                onClick={() => go(index)}
              >
                <span className="num">{String(index + 1).padStart(2, '0')}</span>
                <span>
                  <b>{name.split(' ')[0] === 'Contacto' ? 'Contacto y dirección' : name.includes('Servicio') ? 'Servicio y contrato' : name.includes('Equipos') ? 'Equipos y cierre' : 'Identificación'}</b>
                  <small>{name}</small>
                </span>
              </button>
            ))}
          </div>

          {error ? <p className="status warn" role="alert">{error}</p> : null}

          {step === 0 ? (
            <section className="panel">
              <div className="panel-title">
                <div>
                  <h2>Identificación del cliente</h2>
                  <p>Datos de identidad, razón social y empresa responsable del registro.</p>
                </div>
                <span className="section-tag">PASO 1 / 4</span>
              </div>
              <div className="grid">
                <div className="field s4">
                  <label className="lbl" htmlFor="company">Empresa responsable <span className="req">*</span></label>
                  <select id="company" className="control" value={fields.companyId} disabled={!companiesAvailable || Boolean(editing)} onChange={(event) => update({ companyId: event.target.value })}>
                    {companies.length !== 1 ? <option value="">Seleccionar empresa</option> : null}
                    {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
                  </select>
                  {!companiesAvailable ? <p className="error">No hay empresas autorizadas para su usuario.</p> : null}
                </div>
                <div className="field s3">
                  <label className="lbl" htmlFor="documentType">Tipo de documento <span className="req">*</span></label>
                  <select id="documentType" className="control" value={fields.documentType} onChange={(event) => update({ documentType: event.target.value as RegistrationFields['documentType'], documentNumber: '' })}>
                    {customerType === 'CORPORATE'
                      ? <option value="RUC">RUC</option>
                      : <><option value="DNI">DNI</option><option value="CE">Carné de extranjería</option></>}
                  </select>
                </div>
                <div className="field s3">
                  <label className="lbl" htmlFor="documentNumber">{customerType === 'CORPORATE' ? 'Número de RUC' : 'Número de documento'} <span className="req">*</span></label>
                  <input id="documentNumber" className="control" inputMode="numeric" maxLength={customerType === 'CORPORATE' ? 11 : fields.documentType === 'DNI' ? 8 : 12} placeholder={customerType === 'CORPORATE' ? '11 dígitos' : fields.documentType === 'DNI' ? '8 dígitos' : '9 a 12 caracteres'} value={fields.documentNumber} onChange={(event) => update({ documentNumber: event.target.value })} />
                </div>
                <div className="field s2 actions-inline">
                  <label className="lbl">&nbsp;</label>
                  <button type="button" className={`btn lookup grow${looking ? ' is-loading' : ''}`} disabled={looking || !companiesAvailable} onClick={() => void consult()}>
                    <LookupIcon />
                    <span>{looking ? 'Consultando…' : fields.documentType === 'RUC' ? 'Consultar SUNAT' : fields.documentType === 'CE' ? 'Validar documento' : 'Consultar RENIEC'}</span>
                  </button>
                </div>

                {customerType === 'DOMESTIC' ? (
                  <>
                    <Field className="s8" label="Nombres *" value={fields.givenNames} onChange={(value) => update({ givenNames: value })} />
                    <Field className="s4" label="Apellido paterno *" value={fields.paternalSurname} onChange={(value) => update({ paternalSurname: value })} />
                    <Field className="s4" label="Apellido materno" optional value={fields.maternalSurname} onChange={(value) => update({ maternalSurname: value })} />
                    <Field className="s4" label="Fecha de nacimiento" optional type="date" value={fields.birthDate} onChange={(value) => update({ birthDate: value })} />
                    <div className="field s4">
                      <label className="lbl" htmlFor="sex">Sexo <span className="optional">Opcional</span></label>
                      <select id="sex" className="control" value={fields.sex} onChange={(event) => update({ sex: event.target.value as RegistrationFields['sex'] })}>
                        <option value="">No indicado</option>
                        <option value="FEMALE">Femenino</option>
                        <option value="MALE">Masculino</option>
                        <option value="UNDISCLOSED">Prefiere no indicar</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    <Field className="s8" label="Razón social *" value={fields.displayName} onChange={(value) => update({ displayName: value })} />
                    <Field className="s4" label="Nombre comercial" optional value={fields.tradeName} onChange={(value) => update({ tradeName: value })} />
                    <Field className="s4" label="Estado SUNAT" optional value={fields.sunatStatus} disabled onChange={() => undefined} />
                    <Field className="s4" label="Condición SUNAT" optional value={fields.sunatCondition} disabled onChange={() => undefined} />
                    <Field className="s4" label="Representante / contacto principal" optional value={fields.legalRepresentativeName} onChange={(value) => update({ legalRepresentativeName: value })} />
                    <Field className="s4" label="Documento del representante" optional value={fields.legalRepresentativeDocument} onChange={(value) => update({ legalRepresentativeDocument: value })} />
                  </>
                )}
                <div className="field full">
                  {lookup ? <p className={`status ${lookup.tone}`} role="status">{lookup.text}</p> : null}
                </div>
              </div>
            </section>
          ) : null}

          {step === 1 ? (
            <section className="panel">
              <div className="panel-title">
                <div>
                  <h2>Contacto y direcciones</h2>
                  <p>Separa dirección de facturación del punto de instalación.</p>
                </div>
                <span className="section-tag">PASO 2 / 4</span>
              </div>
              <div className="grid">
                <Field className="s4" label="Teléfono fijo / contacto" optional inputMode="numeric" value={fields.alternatePhone} error={fields.alternatePhone ? phoneError(fields.alternatePhone, false) : null} onChange={(value) => update({ alternatePhone: digitsOnly(value, 15) })} />
                <Field className="s4" label="Celular principal *" inputMode="numeric" maxLength={9} value={fields.phone} error={phoneTouched || fields.phone ? phoneError(fields.phone, true) : null} onBlur={() => setPhoneTouched(true)} onChange={(value) => { setPhoneTouched(true); update({ phone: digitsOnly(value, 9) }) }} />
                <Field className="s4" label="Correo electrónico *" type="email" value={fields.email} error={emailTouched || fields.email ? emailError(fields.email) : null} onBlur={() => setEmailTouched(true)} onChange={(value) => { setEmailTouched(true); update({ email: value }) }} />
                <Field className="s6" label="Dirección de facturación *" value={fields.billingAddress} onChange={(value) => update({ billingAddress: value })} />
                <Field className="s6" label="Dirección de instalación *" value={fields.installationAddress} onChange={(value) => update({ installationAddress: value })} />
                <Field className="s3" label="Zona / sector" optional value={fields.zone} onChange={(value) => update({ zone: value })} />
                <Field className="s3" label="Distrito *" value={fields.district} onChange={(value) => update({ district: value })} />
                <Field className="s3" label="Provincia *" value={fields.province} onChange={(value) => update({ province: value })} />
                <Field className="s3" label="Departamento *" value={fields.department} onChange={(value) => update({ department: value })} />
                <div className="field s6 lookup-wrap">
                  <label className="lbl" htmlFor="nodeSearch">Nodo <span className="optional">Opcional · buscar en nodos registrados</span></label>
                  {fields.nodeId ? (
                    <div className="picked">
                      <span>{fields.nodeName}</span>
                      <button type="button" className="btn ghost" onClick={() => { update({ nodeId: '', nodeName: '' }); setNodeQuery('') }}>Cambiar</button>
                    </div>
                  ) : (
                    <>
                      <input id="nodeSearch" className="control" value={nodeQuery} placeholder="Buscar nodo por nombre, código o distrito" onChange={(event) => setNodeQuery(event.target.value)} />
                      {nodeHits.length > 0 ? <ul className="suggest">{nodeHits.map((hit) => <li key={hit.id}><button type="button" onClick={() => { update({ nodeId: hit.id, nodeName: hit.name || '' }); setNodeQuery(''); setNodeHits([]) }}><b>{hit.name}</b><small>{hit.secondary}</small></button></li>)}</ul> : null}
                      {nodeEmpty ? <p className="hint">No se encontraron nodos.</p> : null}
                    </>
                  )}
                </div>

                <div className="split-row">
                  <div className="split-block">
                    <label className="lbl">Ubicación del cliente en Google Maps <span className="optional">Opcional</span></label>
                    <div className="map-wrap">
                      <div className="map-toolbar lookup-wrap">
                        <input ref={mapSearchRef} className="control" value={mapSearch} onChange={(event) => setMapSearch(event.target.value)} placeholder="Buscar dirección, urbanización, distrito o referencia" onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); searchMapLocation() } }} />
                        <button type="button" className="btn secondary" onClick={searchMapLocation}>Buscar ubicación</button>
                        {placeSuggestions.length > 0 ? <ul className="suggest map-suggest">{placeSuggestions.map((item) => <li key={item.placeId}><button type="button" onClick={() => selectPlace(item.placeId, item.description)}><b>{item.description}</b>{item.secondary ? <small>{item.secondary}</small> : null}</button></li>)}</ul> : null}
                      </div>
                      {placeStatus === 'loading' ? <p className="hint pad">Buscando sugerencias…</p> : null}
                      {placeStatus === 'empty' ? <p className="hint pad">No se encontraron coincidencias.</p> : null}
                      {placeStatus === 'error' ? <p className="error pad">No se pudieron obtener sugerencias de Google Places.</p> : null}
                      {geoChoices.length > 0 ? <ul className="suggest">{geoChoices.map((hit, index) => <li key={`${hit.latitude}-${hit.longitude}-${index}`}><button type="button" onClick={() => { applyCoordinates(hit.latitude, hit.longitude, `Ubicación confirmada: ${hit.formattedAddress || 'punto seleccionado'}.`); setGeoChoices([]); if (hit.formattedAddress) setMapSearch(hit.formattedAddress) }}>{hit.formattedAddress || `${hit.latitude}, ${hit.longitude}`}</button></li>)}</ul> : null}
                      <div className="grid map-coords">
                        <Field className="s6" label="Latitud" optional value={fields.latitude} onChange={(value) => update({ latitude: value })} />
                      </div>
                      <div className="map-toolbar end">
                        <button type="button" className="btn secondary" onClick={locateByCoordinates}>Ubicar por coordenadas</button>
                      </div>
                      {mapsReady ? <div ref={mapCanvasRef} className="map-frame map-canvas" /> : <div className="map-frame map-missing">{mapStatus}</div>}
                      <div className="map-caption">{fields.latitude && fields.longitude ? `Latitud ${fields.latitude} · Longitud ${fields.longitude}. ${mapStatus}` : mapStatus}</div>
                    </div>
                    <p className="hint">La ubicación corresponde al punto de instalación. No se guardan coordenadas ficticias ni valores predeterminados.</p>
                  </div>
                  <div className="split-block">
                    <label className="lbl">Fotografía de la vivienda <span className="optional">Opcional · JPG, PNG o WEBP</span></label>
                    <div
                      className={`photo-box${photoDrag ? ' is-drag' : ''}`}
                      onDragOver={(event) => { event.preventDefault(); setPhotoDrag(true) }}
                      onDragLeave={() => setPhotoDrag(false)}
                      onDrop={(event) => { event.preventDefault(); setPhotoDrag(false); choosePhoto(event.dataTransfer.files?.[0] ?? null) }}
                    >
                      {preview ? <img className="photo-preview" src={preview} alt="Vista previa de la vivienda" /> : (
                        <button type="button" className="photo-empty" onClick={() => photoInputRef.current?.click()}>Imagen de la vivienda</button>
                      )}
                      <input ref={photoInputRef} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" hidden onChange={(event) => choosePhoto(event.target.files?.[0] ?? null)} />
                      <div className="photo-actions">
                        <button type="button" className="btn secondary" onClick={() => photoInputRef.current?.click()}>{preview ? 'Cambiar' : 'Seleccionar fotografía'}</button>
                        {preview ? <button type="button" className="btn ghost photo-remove" onClick={() => choosePhoto(null)}>Quitar</button> : null}
                      </div>
                      <p className="hint">JPG, JPEG, PNG o WEBP de hasta 5 MB. Puede arrastrar la imagen.</p>
                      {photoError ? <p className="error">{photoError}</p> : null}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {step === 2 ? (
            <CustomerEditServicesStep
              existing={existingServices}
              pending={pendingServices}
              canManageServices={canManageServices || !editing}
              catalogs={catalogs}
              onAdd={() => { dirty.current = true; setPendingServices((current) => [...current, blankServiceDraft()]) }}
              onRemove={(draft) => {
                if (draft.id && !window.confirm('Este servicio ya está guardado. ¿Desea quitarlo del cliente?')) return
                dirty.current = true
                if (draft.id) {
                  setRemovedServiceIds((current) => current.includes(draft.id!) ? current : [...current, draft.id!])
                  setExistingServices((current) => current.filter((item) => item.key !== draft.key))
                } else {
                  setPendingServices((current) => current.filter((item) => item.key !== draft.key))
                }
              }}
              onChange={(key, patch) => {
                const collapsing = Object.keys(patch).length === 1 && 'collapsed' in patch
                if (!collapsing) dirty.current = true
                setExistingServices((current) => current.map((item) => item.key === key ? { ...item, ...patch, dirty: collapsing ? item.dirty : true } : item))
                setPendingServices((current) => current.map((item) => item.key === key ? { ...item, ...patch, dirty: collapsing ? item.dirty : true } : item))
              }}
            />
          ) : null}

          {step === 3 ? (
            <CustomerEditEquipmentStep
              existing={existingServices}
              pending={pendingServices}
              customerType={customerType}
              companyId={fields.companyId}
              canManageServices={canManageServices || !editing}
              canSeeEquipment={canSeeEquipment}
              notes={fields.notes}
              createMode={!editing}
              reviewed={reviewed}
              onReviewed={setReviewed}
              onNotes={(value) => update({ notes: value })}
              onChange={(key, patch) => {
                const collapsing = Object.keys(patch).length === 1 && 'collapsed' in patch
                if (!collapsing) dirty.current = true
                setExistingServices((current) => current.map((item) => item.key === key ? { ...item, ...patch, dirty: collapsing ? item.dirty : true } : item))
                setPendingServices((current) => current.map((item) => item.key === key ? { ...item, ...patch, dirty: collapsing ? item.dirty : true } : item))
              }}
            />
          ) : null}
          <div className="footer">
            <div className="footnote">Verifica la información antes de confirmar el registro.</div>
            <div className="footer-actions">
              <button type="button" className="btn ghost" onClick={() => leave(onCancel)}>Cancelar</button>
              <button type="button" className="btn secondary" disabled={step === 0 || busy} onClick={() => move(-1)}>Anterior</button>
              <button type="submit" className="btn primary" disabled={busy || !companiesAvailable || (step === lastStep && !canFinish)}>
                {busy ? 'Guardando…' : step === lastStep ? (editing ? 'Guardar cambios' : 'Registrar cliente') : 'Siguiente'}
              </button>
            </div>
          </div>
        </form>
      </div>
      {leaveOpen ? createPortal(
        <div className="leave-overlay" role="presentation" onClick={() => { setLeaveOpen(false); setLeaveAction(null) }}>
          <div className="leave-modal" role="dialog" aria-modal="true" aria-labelledby="leave-title" onClick={(event) => event.stopPropagation()}>
            <h2 id="leave-title">Confirmar salida</h2>
            <p>¿Desea salir del registro de cliente? Si confirma, se perderán los datos que aún no haya guardado.</p>
            <div className="leave-actions">
              <button type="button" className="btn secondary" onClick={() => { setLeaveOpen(false); setLeaveAction(null) }}>Continuar editando</button>
              <button type="button" className="btn primary" onClick={() => { const action = leaveAction; dirty.current = false; setLeaveOpen(false); setLeaveAction(null); action?.() }}>Salir</button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </Workspace>
  )
}

function Field({ label, value, onChange, optional = false, type = 'text', className = '', hint, disabled = false, error, inputMode, maxLength, onBlur }: {
  label: string
  value: string
  onChange: (value: string) => void
  optional?: boolean
  type?: string
  className?: string
  hint?: string
  disabled?: boolean
  error?: string | null
  inputMode?: 'numeric' | 'email' | 'text'
  maxLength?: number
  onBlur?: () => void
}) {
  const id = useMemo(() => label.replace(/[^a-z0-9]+/gi, '-').toLowerCase(), [label])
  const required = label.includes('*')
  return (
    <div className={`field ${className}`}>
      <label className="lbl" htmlFor={id}>
        {label.replace(' *', '')}
        {required ? <span className="req">*</span> : null}
        {optional ? <span className="optional">{hint || 'Opcional'}</span> : hint ? <span className="optional">{hint}</span> : null}
      </label>
      <input id={id} className={`control${error ? ' is-invalid' : ''}`} type={type} value={value} disabled={disabled} inputMode={inputMode} maxLength={maxLength} min={type === 'number' ? 0 : undefined} step={type === 'number' ? '0.01' : undefined} onBlur={onBlur} onChange={(event) => onChange(event.target.value)} />
      {error ? <p className="error">{error}</p> : null}
    </div>
  )
}

function isLookup(value: unknown): value is LookupOption {
  return typeof value === 'object' && value !== null && 'id' in value && typeof (value as { id: unknown }).id === 'string' && 'secondary' in value
}

function LookupIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.2 15.2 20 20" strokeLinecap="round" />
    </svg>
  )
}
