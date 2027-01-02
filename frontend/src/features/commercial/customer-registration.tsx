import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { geocodeAddress, reverseGeocode, type GeocodeHit } from '../../services/maps/geocode-api.ts'
import { getGoogleMapsApi, loadGoogleMapsApi } from '../../services/maps/google-maps-loader.ts'
import { fetchPlaceLocation, placesErrorMessage, searchPlaceSuggestions, type PlaceSuggestion } from '../../services/maps/places-api.ts'
import { clearFormDraft, type FormDraft } from '../drafts/form-drafts.ts'
import { Workspace } from '../shell/Workspace.tsx'
import {
  blankServiceDraft,
  catalogRequiresPlan,
  commercialValid,
  CustomerEditEquipmentStep,
  CustomerEditServicesStep,
  draftFromService,
  draftPayload,
  equipmentValid,
  parseCatalogOffers,
  type ServiceDraft,
} from './customer-edit-services.tsx'
import { ClientRegistrationProgress } from './client-registration-progress.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './customer-registration.css'
import { tx } from '../../shared/i18n/i18n.tsx'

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
  const nodeSource = (row.services ?? []).find((service) => {
    const nodeId = typeof service.nodeId === 'string' ? service.nodeId.trim() : ''
    const nodeName = typeof service.nodeName === 'string' ? service.nodeName.trim() : ''
    return Boolean(nodeId || nodeName)
  })
  return {
    ...blank(row.companyId, type),
    nodeId: typeof nodeSource?.nodeId === 'string' ? nodeSource.nodeId : '',
    nodeName: typeof nodeSource?.nodeName === 'string' ? nodeSource.nodeName : '',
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
  if (!text)
  return tx('Ingrese el número de documento.')
  if (type === 'DNI' && !/^\d{8}$/.test(text))
  return tx('El DNI debe tener 8 dígitos.')
  if (type === 'RUC' && !/^\d{11}$/.test(text))
  return tx('El RUC debe tener 11 dígitos.')
  if (type === 'CE' && !/^[A-Za-z0-9]{9,12}$/.test(text))
  return tx('El carné de extranjería debe tener entre 9 y 12 caracteres.')
  return null
}

function emailError(value: string): string | null {
  if (!value.trim())
  return tx('Ingrese el correo electrónico.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()))
  return tx('El correo no tiene un formato válido.')
  return null
}

function phoneError(value: string, required: boolean): string | null {
  if (!value)
  return required ? tx('Ingrese el celular principal.') : null
  if (/\D/.test(value))
  return tx('Solo se permiten números.')
  if (required && !/^\d{9}$/.test(value))
  return tx('El celular debe tener exactamente 9 dígitos.')
  if (!required && !/^\d{7,15}$/.test(value))
  return tx('Use entre 7 y 15 dígitos.')
  return null
}

function digitsOnly(value: string, max: number): string {
  return value.replace(/\D/g, '').slice(0, max)
}

function sanitizeDocumentNumber(type: RegistrationFields['documentType'], value: string): string {
  if (type === 'DNI')
  return digitsOnly(value, 8)
  if (type === 'RUC')
  return digitsOnly(value, 11)
  return value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12)
}

function sanitizeCoordinateInput(value: string): string {
  const cleaned = value.replace(/[^\d.,-]/g, '')
  const negative = cleaned.startsWith('-')
  const body = cleaned.replace(/-/g, '').replace(',', '.')
  const [whole, ...rest] = body.split('.')
  const decimals = rest.join('').slice(0, 8)
  return `${negative ? '-' : ''}${whole}${rest.length > 0 ? `.${decimals}` : ''}`
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024)
  return `${bytes} B`
  if (bytes < 1024 * 1024)
  return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const LOOKUP_PERSONAL_KEYS = ['givenNames', 'paternalSurname', 'maternalSurname', 'birthDate', 'sex'] as const
const LOOKUP_CORPORATE_KEYS = ['displayName', 'tradeName', 'sunatStatus', 'sunatCondition'] as const
const LOOKUP_ADDRESS_KEYS = ['billingAddress', 'installationAddress', 'department', 'province', 'district'] as const

function coordinateError(latitude: string, longitude: string): string | null {
  const lat = latitude.trim().replace(',', '.')
  const lng = longitude.trim().replace(',', '.')
  if (!lat && !lng)
  return null
  if (!lat || !lng)
  return tx('Indique latitud y longitud juntas, o deje ambas vacías.')
  const latNumber = Number(lat)
  const lngNumber = Number(lng)
  if (!Number.isFinite(latNumber) || latNumber < -90 || latNumber > 90)
  return tx('La latitud debe estar entre -90 y 90.')
  if (!Number.isFinite(lngNumber) || lngNumber < -180 || lngNumber > 180)
  return tx('La longitud debe estar entre -180 y 180.')
  if (latNumber === 0 && lngNumber === 0)
  return tx('Las coordenadas 0,0 no corresponden a una ubicación real del cliente.')
  return null
}

function parseCoord(value: string): number | null {
  const text = value.trim().replace(',', '.')
  if (!text)
  return null
  const n = Number(text)
  return Number.isFinite(n) ? n : null
}

function confirmedCoords(latitude: string, longitude: string): { lat: number; lng: number } | null {
  const lat = parseCoord(latitude)
  const lng = parseCoord(longitude)
  if (lat == null || lng == null)
  return null
  if (lat === 0 && lng === 0)
  return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180)
  return null
  return { lat, lng }
}

function step1Valid(type: 'DOMESTIC' | 'CORPORATE', fields: RegistrationFields): boolean {
  if (!fields.companyId)
  return false
  if (documentError(fields.documentType, fields.documentNumber))
  return false
  if (type === 'DOMESTIC')
  return Boolean(fields.givenNames.trim() && fields.paternalSurname.trim())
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
  setMap: (map: unknown) => void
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
  const { ask, dialog } = useConfirmDialog()
  const initialType = editing?.customerType ?? resume?.customerType ?? (resume?.fields.documentType === 'RUC' ? 'CORPORATE' : 'DOMESTIC')
  const initialCompany = companies.length === 1 ? companies[0]?.companyId ?? '' : ''
  const [customerType, setCustomerType] = useState<'DOMESTIC' | 'CORPORATE'>(initialType)
  const [step, setStep] = useState(0)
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
  const [placeError, setPlaceError] = useState<string | null>(null)
  const [locationMethod, setLocationMethod] = useState<'address' | 'coordinates'>('address')
  const [idAttempted, setIdAttempted] = useState(false)
  const [contactAttempted, setContactAttempted] = useState(false)
  const [servicesAttempted, setServicesAttempted] = useState(false)
  const [equipmentAttempted, setEquipmentAttempted] = useState(false)
  const [documentTouched, setDocumentTouched] = useState(false)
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
  const lookupSeq = useRef(0)
  const lookupApplied = useRef<{ documentNumber: string; documentType: RegistrationFields['documentType']; snapshot: Partial<RegistrationFields> } | null>(null)
  const placesSeq = useRef(0)
  const suppressPlaces = useRef(false)
  const hadMapQuery = useRef(false)
  const placesTimer = useRef<number | null>(null)
  const [searchingPlaces, setSearchingPlaces] = useState(false)

  const fields = customerType === 'CORPORATE' ? bags.corporate : bags.domestic
  const documentFormatError = documentError(fields.documentType, fields.documentNumber)
  const documentFieldError = documentTouched || fields.documentNumber || idAttempted ? documentFormatError : null
  const companyFieldError = idAttempted && !fields.companyId ? tx('Seleccione la empresa responsable.') : null
  const givenNamesError = idAttempted && customerType === 'DOMESTIC' && !fields.givenNames.trim() ? tx('Ingrese los nombres.') : null
  const paternalSurnameError = idAttempted && customerType === 'DOMESTIC' && !fields.paternalSurname.trim() ? tx('Ingrese el apellido paterno.') : null
  const displayNameError = idAttempted && customerType === 'CORPORATE' && !fields.displayName.trim() ? tx('Ingrese la razón social.') : null

  useEffect(() => () => {
    lookupSeq.current += 1
    placesSeq.current += 1
    if (placesTimer.current != null) window.clearTimeout(placesTimer.current)
  }, [])

  useEffect(() => {
    if (!editing?.hasHousingImage) return
    let cancelled = false
    let objectUrl = ''
    void
  apiClient.getBlob(`/api/v1/customers/${editing.id}/housing`).then((blob) => {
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
    void
  apiClient.getJson(`/api/v1/catalog/services/available-for-contract?companyId=${encodeURIComponent(fields.companyId)}&segment=${customerType}`).then((body) => {
      setCatalogs({ services: parseCatalogOffers(body) })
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
    if (mapsReady) return
    let cancelled = false
    void
  loadGoogleMapsApi()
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
    const confirmed = confirmedCoords(fields.latitude, fields.longitude)
    const start = confirmed ?? HUANCAYO
    const map = new maps.Map(mapCanvasRef.current, {
      center: start,
      zoom: confirmed ? 17 : 13,
      mapTypeControl: true,
      streetViewControl: false,
      fullscreenControl: true,
    }) as unknown as GoogleMap
    mapInstance.current = map
    mapMarker.current = null
    window.setTimeout(() => {
      maps.event.trigger(map, 'resize')
      map.setCenter(start)
    }, 0)
    map.addListener('click', (event) => {
      applyCoordinatesRef.current(event.latLng.lat(), event.latLng.lng(), 'Coordenadas seleccionadas en el mapa.')
    })
    if (confirmed) {
      applyCoordinatesRef.current(confirmed.lat, confirmed.lng, tx('Ubicación cargada: {v0}, {v1}.', { v0: confirmed.lat, v1: confirmed.lng }))
    }
    return () => {
      mapInstance.current = null
      mapMarker.current = null
    }
  }, [mapsReady, step])

  function update(patch: Partial<RegistrationFields>) {
    dirty.current = true
    const applied = lookupApplied.current
    const documentChanged = (patch.documentNumber !== undefined && patch.documentNumber !== fields.documentNumber)
      || (patch.documentType !== undefined && patch.documentType !== fields.documentType)
    let nextPatch = patch
    if (documentChanged && applied) {
      lookupSeq.current += 1
      const keys = [
        ...(applied.documentType === 'RUC' ? LOOKUP_CORPORATE_KEYS : LOOKUP_PERSONAL_KEYS),
        ...LOOKUP_ADDRESS_KEYS,
      ] as Array<keyof RegistrationFields>
      const cleared: Partial<RegistrationFields> = {}
      for (const key of keys) {
        if (fields[key] === applied.snapshot[key]) {
          cleared[key] = (key === 'sex' ? '' : '') as never
        }
      }
      nextPatch = { ...cleared, ...patch }
      lookupApplied.current = null
      setLooking(false)
      setLookup({ tone: 'warn', text: tx('El documento cambió. Consulte de nuevo para verificar los datos.') })
    }
    setBags((current) => {
      const next = customerType === 'CORPORATE'
        ? { ...current, corporate: { ...current.corporate, ...nextPatch } }
        : { ...current, domestic: { ...current.domestic, ...nextPatch } }
      if (nextPatch.companyId) {
        next.domestic = { ...next.domestic, companyId: nextPatch.companyId }
        next.corporate = { ...next.corporate, companyId: nextPatch.companyId }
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
          void
  reverseGeocode(nextLat, nextLng)
            .then((hit) => {
              if (hit.formattedAddress) {
                setMapSearch(hit.formattedAddress)
                update({ installationAddress: fields.installationAddress.trim() ? fields.installationAddress : hit.formattedAddress })
              }
              setMapStatus(tx('Marcador ajustado: {v0}, {v1}.', { v0: nextLat.toFixed(7), v1: nextLng.toFixed(7) }))
            })
            .catch(() => {
              setMapStatus(tx('Marcador ajustado: {v0}, {v1}.', { v0: nextLat.toFixed(7), v1: nextLng.toFixed(7) }))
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

  function uniqueSuggestions(rows: PlaceSuggestion[]): PlaceSuggestion[] {
    const seen = new Set<string>()
    return rows.filter((row) => {
      if (seen.has(row.placeId))
  return false
      seen.add(row.placeId)
      return true
    })
  }

  function resetMapToHuancayo() {
    update({ latitude: '', longitude: '' })
    if (mapMarker.current) {
      mapMarker.current.setMap(null)
      mapMarker.current = null
    }
    if (mapInstance.current) {
      mapInstance.current.setCenter(HUANCAYO)
      mapInstance.current.setZoom(13)
    }
    setMapStatus('El mapa muestra Huancayo como vista inicial. Esta ubicación no se guarda como punto del cliente.')
  }

  useEffect(() => {
    if (step !== 1 || locationMethod !== 'address') return
    if (suppressPlaces.current) return
    const query = mapSearch.trim()
    if (query.length < 3) {
      placesSeq.current += 1
      setPlaceSuggestions([])
      setPlaceStatus('idle')
      setPlaceError(null)
      setSearchingPlaces(false)
      if (!query && hadMapQuery.current) {
        hadMapQuery.current = false
        resetMapToHuancayo()
      }
      return
    }
    hadMapQuery.current = true
    const requestId = ++placesSeq.current
    setPlaceStatus('loading')
    setPlaceError(null)
    if (placesTimer.current != null) window.clearTimeout(placesTimer.current)
    placesTimer.current = window.setTimeout(() => {
      placesTimer.current = null
      void
  searchPlaceSuggestions(query, placesSession.current)
        .then((rows) => {
          if (requestId !== placesSeq.current || suppressPlaces.current) return
          setPlaceSuggestions(uniqueSuggestions(rows))
          setPlaceStatus(rows.length === 0 ? 'empty' : 'idle')
        })
        .catch((caught: unknown) => {
          if (requestId !== placesSeq.current) return
          console.error('Google Places', caught)
          setPlaceSuggestions([])
          setPlaceStatus('error')
          setPlaceError(placesErrorMessage(caught))
        })
        .finally(() => {
          if (requestId === placesSeq.current) setSearchingPlaces(false)
        })
    }, 400)
    return () => {
      if (placesTimer.current != null) {
        window.clearTimeout(placesTimer.current)
        placesTimer.current = null
      }
    }
  }, [mapSearch, step, locationMethod])

  useEffect(() => {
    if (!fields.companyId) return
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ companyId: fields.companyId })
      if (nodeQuery.trim()) params.set('q', nodeQuery.trim())
      void
  apiClient.getJson(`/api/v1/customers/lookups/nodes?${params.toString()}`).then((body) => {
        const rows = Array.isArray(body) ? body.filter(isLookup) : []
        setNodeHits(rows)
        setNodeEmpty(rows.length === 0 && nodeQuery.trim().length > 0)
      }).catch(() => { setNodeHits([]); setNodeEmpty(true) })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [fields.companyId, nodeQuery, fields.nodeId])

  function selectPlace(placeId: string, description: string) {
    suppressPlaces.current = true
    placesSeq.current += 1
    setPlaceSuggestions([])
    setPlaceStatus('idle')
    void
  fetchPlaceLocation(placeId, placesSession.current)
      .then((place) => {
        placesSession.current = crypto.randomUUID()
        setMapSearch(place.formattedAddress || description)
        setPlaceSuggestions([])
        applyCoordinates(place.latitude, place.longitude, tx('Ubicación encontrada: {v0}.', { v0: place.formattedAddress || description }))
        if (place.formattedAddress) update({ installationAddress: fields.installationAddress.trim() ? fields.installationAddress : place.formattedAddress })
      })
      .catch((caught: unknown) => {
        console.error('Google Places details', caught)
        const message = placesErrorMessage(caught)
        setPlaceError(message)
        setMapStatus(message)
      })
  }

  function switchType(next: 'DOMESTIC' | 'CORPORATE') {
    if (next === customerType) return
    dirty.current = true
    lookupSeq.current += 1
    lookupApplied.current = null
    setLookup(null)
    setIdAttempted(false)
    setDocumentTouched(false)
    setCustomerType(next)
  }

  async function discardCreateDraft() {
    if (editing) return
    discarded.current = true
    lookupSeq.current += 1
    placesSeq.current += 1
    sessionStorage.setItem('hisp-customer-create-closed', '1')
    await clearFormDraft(userId, 'customer-create').catch(() => undefined)
    await apiClient.deleteJson('/api/v1/form-drafts/customer-create').catch(() => undefined)
  }

  function leave(action: () => void) {
    setLeaveAction(() => () => {
      void
  discardCreateDraft().then(action)
    })
    setLeaveOpen(true)
  }

  async function consult() {
    const formatError = documentError(fields.documentType, fields.documentNumber)
    if (formatError) {
      setDocumentTouched(true)
      setLookup({ tone: 'warn', text: formatError })
      return
    }
    if (fields.documentType === 'CE') {
      setLookup({ tone: 'info', text: tx('El carné de extranjería se valida de forma manual. La consulta RENIEC disponible aplica a DNI.') })
      return
    }
    const requestedNumber = fields.documentNumber.trim()
    const requestedType = fields.documentType
    const requestId = ++lookupSeq.current
    const hadPrevious = Boolean(lookupApplied.current)
    setLooking(true)
    setLookup({ tone: 'info', text: tx('Consultando al proveedor desde el servidor…') })
    try {
      const kind = requestedType === 'RUC' ? 'ruc' : 'dni'
      const body = await apiClient.postJson(`/api/v1/customers/lookup/${kind}`, { number: requestedNumber })
      if (requestId !== lookupSeq.current) return
      const row = body as {
        fullName?: string | null; firstName?: string | null; paternalSurname?: string | null; maternalSurname?: string | null
        birthDate?: string | null; sex?: string | null; address?: string | null
        locationDepartment?: string | null; locationProvince?: string | null; locationDistrict?: string | null
        legalName?: string | null; tradeName?: string | null; taxStatus?: string | null; taxpayerCondition?: string | null
      }
      const nextSex: RegistrationFields['sex'] = row.sex === 'F' ? 'FEMALE' : row.sex === 'M' ? 'MALE' : ''
      const snapshot: Partial<RegistrationFields> = requestedType === 'RUC'
        ? {
          displayName: row.legalName || row.fullName || '',
          tradeName: row.tradeName || '',
          sunatStatus: row.taxStatus || '',
          sunatCondition: row.taxpayerCondition || '',
          billingAddress: row.address || '',
          installationAddress: row.address || '',
          department: row.locationDepartment || '',
          province: row.locationProvince || '',
          district: row.locationDistrict || '',
        }
        : {
          givenNames: row.firstName || '',
          paternalSurname: row.paternalSurname || '',
          maternalSurname: row.maternalSurname || '',
          birthDate: (row.birthDate || '').slice(0, 10),
          sex: nextSex,
          billingAddress: row.address || '',
          installationAddress: row.address || '',
          department: row.locationDepartment || '',
          province: row.locationProvince || '',
          district: row.locationDistrict || '',
        }
      dirty.current = true
      setBags((current) => {
        const source = customerType === 'CORPORATE' ? current.corporate : current.domestic
        if (source.documentNumber.trim() !== requestedNumber || source.documentType !== requestedType)
  return current
        const merged = { ...source, ...snapshot }
        return customerType === 'CORPORATE'
          ? { ...current, corporate: merged }
          : { ...current, domestic: merged }
      })
      lookupApplied.current = { documentNumber: requestedNumber, documentType: requestedType, snapshot }
      setLookup({
        tone: 'ok',
        text: hadPrevious
          ? tx('Datos actualizados correctamente con la nueva consulta.')
          : tx('Datos actualizados correctamente con la consulta.'),
      })
      const address = (row.address || '').trim()
      const located = [address, row.locationDistrict, row.locationProvince, row.locationDepartment].filter(Boolean).join(', ')
      if (located) {
        setMapSearch(located)
        void
  geocodeAddress(located)
          .then((hit) => {
            if (requestId !== lookupSeq.current) return
            if (hit.ambiguous || hit.reliable === false) {
              setGeoChoices(hit.candidates?.length ? hit.candidates : [hit])
              setMapStatus('La dirección de RENIEC no identifica un punto exacto. Confirme una coincidencia o busque manualmente. No se guardaron coordenadas.')
              return
            }
            applyCoordinates(hit.latitude, hit.longitude, tx('Ubicación sugerida a partir de la dirección de RENIEC: {v0}. Confirme el marcador antes de guardar.', { v0: hit.formattedAddress || located }))
          })
          .catch(() => {
            if (requestId !== lookupSeq.current) return
            setMapStatus('Se conservó la dirección de RENIEC. No se encontró una coincidencia geográfica; busque el punto manualmente.')
          })
      }
    } catch (caught) {
      if (requestId !== lookupSeq.current) return
      const text = caught instanceof ApiError ? caught.message : tx('El proveedor no respondió. Puede completar el registro manualmente.')
      setLookup({ tone: 'warn', text: tx('{v0} Los datos ingresados se conservaron.', { v0: text }) })
    } finally {
      if (requestId === lookupSeq.current) setLooking(false)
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
      setMapStatus('Ingrese una dirección para buscar.')
      return
    }
    if (searchingPlaces) return
    suppressPlaces.current = false
    if (placesTimer.current != null) {
      window.clearTimeout(placesTimer.current)
      placesTimer.current = null
    }
    const requestId = ++placesSeq.current
    setSearchingPlaces(true)
    setPlaceStatus('loading')
    setPlaceError(null)
    setGeoChoices([])
    try {
      const rows = uniqueSuggestions(await searchPlaceSuggestions(query, placesSession.current))
      if (requestId !== placesSeq.current) return
      setPlaceSuggestions(rows)
      setPlaceStatus(rows.length === 0 ? 'empty' : 'idle')
      setMapStatus(rows.length === 0 ? tx('No se encontraron coincidencias.') : tx('Seleccione una sugerencia para ubicar el punto.'))
    } catch (caught) {
      if (requestId !== placesSeq.current) return
      setPlaceSuggestions([])
      setPlaceStatus('error')
      setPlaceError(placesErrorMessage(caught))
      setMapStatus(placesErrorMessage(caught))
    } finally {
      if (requestId === placesSeq.current) setSearchingPlaces(false)
    }
  }

  function switchLocationMethod(next: 'address' | 'coordinates') {
    if (next === locationMethod) return
    setLocationMethod(next)
    setPlaceSuggestions([])
    setPlaceStatus('idle')
    setPlaceError(null)
    setGeoChoices([])
    if (next === 'coordinates') {
      setMapStatus(fields.latitude && fields.longitude
        ? tx('Coordenadas actuales: {v0}, {v1}.', { v0: fields.latitude, v1: fields.longitude })
        : tx('Ingrese latitud y longitud válidas para ubicar el punto en el mapa.'))
      return
    }
    setMapStatus(fields.latitude && fields.longitude
      ? tx('Ubicación actual: {v0}, {v1}. Busque una dirección para actualizarla.', { v0: fields.latitude, v1: fields.longitude })
      : tx('Busca una dirección para ubicar el punto de instalación.'))
  }

  function applyCoordinatesIfReady(latitude: string, longitude: string) {
    const confirmed = confirmedCoords(latitude, longitude)
    if (!confirmed) return
    applyCoordinates(confirmed.lat, confirmed.lng, tx('Punto ubicado mediante coordenadas: {v0}, {v1}.', { v0: confirmed.lat, v1: confirmed.lng }))
  }

  function validateCurrentStep(): boolean {
    setError(null)
    if (step === 0 && !step1Valid(customerType, fields)) {
      setIdAttempted(true)
      setDocumentTouched(true)
      return false
    }
    if (step === 1 && !step2Valid(fields)) {
      setContactAttempted(true)
      setEmailTouched(true)
      setPhoneTouched(true)
      return false
    }
    if (step === 2) {
      const rows = [...existingServices, ...pendingServices]
      setServicesAttempted(true)
      if (rows.length === 0)
  return false
      const pendingRows = rows.filter((item) => !item.id || item.dirty || !editing)
      if (pendingRows.some((item) => !commercialValid(item, catalogRequiresPlan(item, catalogs), catalogs)))
  return false
    }
    if (step === 3) {
      const rows = [...existingServices, ...pendingServices]
      setEquipmentAttempted(true)
      if (rows.some((item) => (!item.id || item.dirty || !editing) && !equipmentValid(item, customerType)))
  return false
    }
    if (!editing && step === 3 && !reviewed) {
      setEquipmentAttempted(true)
      return false
    }
    return true
  }

  function go(next: number) {
    const target = Math.max(0, Math.min(3, next))
    if (target > step + 1) return
    if (target > step && !validateCurrentStep()) return
    setStep(target)
  }

  function move(delta: number) {
    if (delta > 0 && step === 3) {
      void
  save()
      return
    }
    go(step + delta)
  }

  async function save() {
    if (busy) return
    if (!step1Valid(customerType, fields)) {
      setStep(0)
      setIdAttempted(true)
      setDocumentTouched(true)
      return
    }
    if (!step2Valid(fields)) {
      setStep(1)
      setContactAttempted(true)
      setEmailTouched(true)
      setPhoneTouched(true)
      return
    }
    const serviceRows = [...existingServices, ...pendingServices]
    const pendingRows = serviceRows.filter((item) => !item.id || item.dirty || !editing)
    if (serviceRows.length === 0 || pendingRows.some((item) => !commercialValid(item, catalogRequiresPlan(item, catalogs), catalogs))) {
      setStep(2)
      setServicesAttempted(true)
      return
    }
    if (pendingRows.some((item) => !equipmentValid(item, customerType)) || (!editing && !reviewed)) {
      setStep(3)
      setEquipmentAttempted(true)
      return
    }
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
          updatedServices: existingServices.filter((item) => item.dirty && item.id).map((item) => ({ id: item.id, ...draftPayload({ ...item, nodeId: item.nodeId || fields.nodeId, nodeName: item.nodeName || fields.nodeName }, customerType) })),
          newServices: pendingServices.map((item) => draftPayload({ ...item, nodeId: fields.nodeId, nodeName: fields.nodeName }, customerType)),
          removedServiceIds,
        })
        : await apiClient.postJson('/api/v1/customers', {
          ...payload,
          services: pendingServices.map((item) => draftPayload({ ...item, nodeId: fields.nodeId, nodeName: fields.nodeName }, customerType)),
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
      await onSaved(editing ? tx('Los cambios del cliente y sus servicios quedaron guardados.') : tx('El cliente y sus servicios quedaron registrados.'))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar el cliente.'))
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
  const billingAddressError = contactAttempted && !fields.billingAddress.trim() ? tx('Ingrese la dirección de facturación.') : null
  const installationAddressError = contactAttempted && !fields.installationAddress.trim() ? tx('Ingrese la dirección de instalación.') : null
  const districtError = contactAttempted && !fields.district.trim() ? tx('Ingrese el distrito.') : null
  const provinceError = contactAttempted && !fields.province.trim() ? tx('Ingrese la provincia.') : null
  const departmentError = contactAttempted && !fields.department.trim() ? tx('Ingrese el departamento.') : null
  const coordsError = (contactAttempted || fields.latitude || fields.longitude) ? coordinateError(fields.latitude, fields.longitude) : null

  return (
    <Workspace title={tx('Clientes')}>
      <div className={`hisp-register mx-auto w-full max-w-[1500px] ${customerType === 'CORPORATE' ? 'is-corporate' : ''}`}>
        <button type="button" className="back" onClick={() => leave(onBack)}>{tx('← Volver al directorio')}</button>
        <div className="pagehead">
          <div>
            <h1>{editing ? tx('Editar cliente') : tx('Registrar cliente')}</h1>
            <p>{tx('Registra la ficha del cliente y uno o varios servicios, cada uno con sus condiciones y equipos.')}</p>
          </div>
          <div className="hero-right">
            <b>{tx('Paso')} {step + 1} {'de 4'}</b>
            <br />
            <span>{tx(STEP_NAMES[step] ?? '')}</span>
          </div>
        </div>

        <ClientRegistrationProgress step={step} onSelect={go} />

        <form className="card" onSubmit={(event) => void
  submit(event)}>
          <div className="cardhead">
            <strong>{tx('Ficha de cliente y servicio')}</strong>
            <span><b className="dot">●</b> {tx('Obligatorio · Los campos opcionales están identificados')}</span>
          </div>

          {editing ? null : (
          <div className="type-row" role="radiogroup" aria-label={tx('Tipo de cliente')}>
            <label className={`type ${customerType === 'DOMESTIC' ? 'active' : ''}`}>
              <input type="radio" name="customerType" checked={customerType === 'DOMESTIC'} onChange={() => switchType('DOMESTIC')} />
              <span><b>{tx('Cliente doméstico')}</b><small>{tx('Persona natural · DNI / CE')}</small></span>
            </label>
            <label className={`type ${customerType === 'CORPORATE' ? 'active' : ''}`}>
              <input type="radio" name="customerType" checked={customerType === 'CORPORATE'} onChange={() => switchType('CORPORATE')} />
              <span><b>{tx('Cliente corporativo')}</b><small>{tx('Empresa u organización · RUC')}</small></span>
            </label>
          </div>
          )}

          {error ? <p className="status warn" role="alert">{error}</p> : null}

          {step === 0 ? (
            <section className="panel">
              <div className="panel-title">
                <div>
                  <h2>{tx('Identificación del cliente')}</h2>
                  <p>{tx('Datos de identidad, razón social y empresa responsable del registro.')}</p>
                </div>
                <span className="section-tag">{tx('PASO 1 / 4')}</span>
              </div>
              <div className="grid">
                <div className="field s4">
                  <label className="lbl" htmlFor="company">{tx('Empresa responsable')} <span className="req">*</span></label>
                  <select id="company" className={`control${companyFieldError ? ' is-invalid' : ''}`} value={fields.companyId} disabled={!companiesAvailable || Boolean(editing)} onChange={(event) => update({ companyId: event.target.value })}>
                    {companies.length !== 1 ? <option value="">{tx('Seleccionar empresa')}</option> : null}
                    {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
                  </select>
                  {!companiesAvailable ? <p className="error">{tx('No hay empresas autorizadas para su usuario.')}</p> : null}
                  {companyFieldError ? <p className="error">{companyFieldError}</p> : null}
                </div>
                <div className="field s3">
                  <label className="lbl" htmlFor="documentType">{tx('Tipo de documento')} <span className="req">*</span></label>
                  <select id="documentType" className="control" value={fields.documentType} onChange={(event) => { setDocumentTouched(false); update({ documentType: event.target.value as RegistrationFields['documentType'], documentNumber: '' }) }}>
                    {customerType === 'CORPORATE'
                      ? <option value="RUC">RUC</option>
                      : <><option value="DNI">DNI</option><option value="CE">{tx('Carné de extranjería')}</option></>}
                  </select>
                </div>
                <div className="field s3">
                  <label className="lbl" htmlFor="documentNumber">{customerType === 'CORPORATE' ? tx('Número de RUC') : tx('Número de documento')} <span className="req">*</span></label>
                  <input
                    id="documentNumber"
                    className={`control${documentFieldError ? ' is-invalid' : ''}`}
                    inputMode={fields.documentType === 'CE' ? 'text' : 'numeric'}
                    maxLength={customerType === 'CORPORATE' ? 11 : fields.documentType === 'DNI' ? 8 : 12}
                    placeholder={customerType === 'CORPORATE' ? tx('11 dígitos') : fields.documentType === 'DNI' ? tx('8 dígitos') : '9 a 12 caracteres'}
                    value={fields.documentNumber}
                    autoComplete="off"
                    onChange={(event) => {
                      setDocumentTouched(true)
                      update({ documentNumber: sanitizeDocumentNumber(fields.documentType, event.target.value) })
                    }}
                    onPaste={(event) => {
                      event.preventDefault()
                      setDocumentTouched(true)
                      update({ documentNumber: sanitizeDocumentNumber(fields.documentType, event.clipboardData.getData('text')) })
                    }}
                    onBlur={() => setDocumentTouched(true)}
                  />
                  {documentFieldError ? <p className="error">{documentFieldError}</p> : null}
                </div>
                <div className="field s2 actions-inline">
                  <label className="lbl">{tx('&nbsp;')}</label>
                  <button type="button" className={`btn lookup grow${looking ? ' is-loading' : ''}`} disabled={looking || !companiesAvailable || Boolean(documentFormatError)} onClick={() => void
  consult()}>
                    <LookupIcon />
                    <span>{looking ? tx('Consultando…') : fields.documentType === 'RUC' ? tx('Consultar SUNAT') : fields.documentType === 'CE' ? tx('Validar documento') : tx('Consultar RENIEC')}</span>
                  </button>
                </div>

                {customerType === 'DOMESTIC' ? (
                  <>
                    <Field className="s8" label={tx('Nombres *')} value={fields.givenNames} error={givenNamesError} onChange={(value) => update({ givenNames: value })} />
                    <Field className="s4" label={tx('Apellido paterno *')} value={fields.paternalSurname} error={paternalSurnameError} onChange={(value) => update({ paternalSurname: value })} />
                    <Field className="s4" label={tx('Apellido materno')} optional value={fields.maternalSurname} onChange={(value) => update({ maternalSurname: value })} />
                    <Field className="s4" label={tx('Fecha de nacimiento')} optional type="date" value={fields.birthDate} onChange={(value) => update({ birthDate: value })} />
                    <div className="field s4">
                      <label className="lbl" htmlFor="sex">{tx('Sexo')} <span className="optional">{tx('Opcional')}</span></label>
                      <select id="sex" className="control" value={fields.sex} onChange={(event) => update({ sex: event.target.value as RegistrationFields['sex'] })}>
                        <option value="">{tx('No indicado')}</option>
                        <option value="FEMALE">{tx('Femenino')}</option>
                        <option value="MALE">{tx('Masculino')}</option>
                        <option value="UNDISCLOSED">{tx('Prefiere no indicar')}</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    <Field className="s8" label={tx('Razón social *')} value={fields.displayName} error={displayNameError} onChange={(value) => update({ displayName: value })} />
                    <Field className="s4" label={tx('Nombre comercial')} optional value={fields.tradeName} onChange={(value) => update({ tradeName: value })} />
                    <Field className="s4" label={tx('Estado SUNAT')} optional value={fields.sunatStatus} disabled onChange={() => undefined} />
                    <Field className="s4" label={tx('Condición SUNAT')} optional value={fields.sunatCondition} disabled onChange={() => undefined} />
                    <Field className="s4" label={tx('Representante / contacto principal')} optional value={fields.legalRepresentativeName} onChange={(value) => update({ legalRepresentativeName: value })} />
                    <Field className="s4" label={tx('Documento del representante')} optional value={fields.legalRepresentativeDocument} onChange={(value) => update({ legalRepresentativeDocument: value })} />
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
                  <h2>{tx('Contacto y direcciones')}</h2>
                  <p>{tx('Separa dirección de facturación del punto de instalación.')}</p>
                </div>
                <span className="section-tag">{tx('PASO 2 / 4')}</span>
              </div>
              <div className="grid">
                <Field className="s4" label={tx('Teléfono fijo / contacto')} optional inputMode="numeric" value={fields.alternatePhone} error={fields.alternatePhone ? phoneError(fields.alternatePhone, false) : null} onChange={(value) => update({ alternatePhone: digitsOnly(value, 15) })} />
                <Field className="s4" label={tx('Celular principal *')} inputMode="numeric" maxLength={9} value={fields.phone} error={phoneTouched || contactAttempted || fields.phone ? phoneError(fields.phone, true) : null} onBlur={() => setPhoneTouched(true)} onChange={(value) => { setPhoneTouched(true); update({ phone: digitsOnly(value, 9) }) }} />
                <Field className="s4" label={tx('Correo electrónico *')} type="email" value={fields.email} error={emailTouched || contactAttempted || fields.email ? emailError(fields.email) : null} onBlur={() => setEmailTouched(true)} onChange={(value) => { setEmailTouched(true); update({ email: value }) }} />
                <Field className="s6" label={tx('Dirección de facturación *')} value={fields.billingAddress} error={billingAddressError} onChange={(value) => update({ billingAddress: value })} />
                <Field className="s6" label={tx('Dirección de instalación *')} value={fields.installationAddress} error={installationAddressError} onChange={(value) => update({ installationAddress: value })} />
                <Field className="s3" label={tx('Zona / sector')} optional value={fields.zone} onChange={(value) => update({ zone: value })} />
                <Field className="s3" label={tx('Distrito *')} value={fields.district} error={districtError} onChange={(value) => update({ district: value })} />
                <Field className="s3" label={tx('Provincia *')} value={fields.province} error={provinceError} onChange={(value) => update({ province: value })} />
                <Field className="s3" label={tx('Departamento *')} value={fields.department} error={departmentError} onChange={(value) => update({ department: value })} />
                <div className="field s6 lookup-wrap">
                  <label className="lbl" htmlFor="nodeSearch">{tx('Nodo')} <span className="optional">{tx('Opcional · buscar en nodos registrados')}</span></label>
                  {fields.nodeId ? (
                    <div className="picked">
                      <span>{fields.nodeName}</span>
                      <button type="button" className="btn ghost" onClick={() => { update({ nodeId: '', nodeName: '' }); setNodeQuery('') }}>{tx('Cambiar')}</button>
                    </div>
                  ) : (
                    <>
                      <input id="nodeSearch" className="control" value={nodeQuery} placeholder={tx('Buscar nodo por nombre, código o distrito')} onChange={(event) => setNodeQuery(event.target.value)} />
                      {nodeHits.length > 0 ? <ul className="suggest">{nodeHits.map((hit) => <li key={hit.id}><button type="button" onClick={() => { update({ nodeId: hit.id, nodeName: hit.name || '' }); setNodeQuery(''); setNodeHits([]) }}><b>{hit.name}</b><small>{hit.secondary}</small></button></li>)}</ul> : null}
                      {nodeEmpty ? <p className="hint">{tx('No se encontraron nodos.')}</p> : null}
                    </>
                  )}
                </div>

                <div className="split-row">
                  <div className="split-block">
                    <label className="lbl">{tx('Ubicación del cliente en Google Maps')} <span className="optional">{tx('Opcional')}</span></label>
                    <div className="map-wrap">
                      <div className="location-methods" role="tablist" aria-label={tx('Método de ubicación')}>
                        <button type="button" role="tab" aria-selected={locationMethod === 'address'} className={`location-method${locationMethod === 'address' ? ' is-active' : ''}`} onClick={() => switchLocationMethod('address')}>{tx('Buscar por dirección')}</button>
                        <button type="button" role="tab" aria-selected={locationMethod === 'coordinates'} className={`location-method${locationMethod === 'coordinates' ? ' is-active' : ''}`} onClick={() => switchLocationMethod('coordinates')}>{tx('Buscar por coordenadas')}</button>
                      </div>
                      {locationMethod === 'address' ? (
                        <div className="map-toolbar lookup-wrap">
                          <input ref={mapSearchRef} className="control" value={mapSearch} onChange={(event) => { suppressPlaces.current = false; setMapSearch(event.target.value) }} placeholder={tx('Buscar dirección, urbanización, distrito o referencia')} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void
  searchMapLocation() } }} />
                          <button type="button" className={`btn map-search-btn${searchingPlaces ? ' is-loading' : ''}`} disabled={searchingPlaces} onClick={() => void
  searchMapLocation()}>
                            {searchingPlaces ? <span className="map-search-spinner" aria-hidden="true" /> : <SearchIcon />}
                            <span>{searchingPlaces ? 'Buscando...' : tx('Buscar ubicación')}</span>
                          </button>
                          {placeSuggestions.length > 0 ? <ul className="suggest map-suggest">{placeSuggestions.map((item) => <li key={item.placeId}><button type="button" onClick={() => selectPlace(item.placeId, item.description)}><b>{item.description}</b>{item.secondary ? <small>{item.secondary}</small> : null}</button></li>)}</ul> : null}
                        </div>
                      ) : (
                        <div className="grid map-coords">
                          <Field className="s6" label={tx('Latitud')} optional value={fields.latitude} error={coordsError} onChange={(value) => { const next = sanitizeCoordinateInput(value); update({ latitude: next }); applyCoordinatesIfReady(next, fields.longitude) }} />
                          <Field className="s6" label={tx('Longitud')} optional value={fields.longitude} error={coordsError} onChange={(value) => { const next = sanitizeCoordinateInput(value); update({ longitude: next }); applyCoordinatesIfReady(fields.latitude, next) }} />
                        </div>
                      )}
                      {locationMethod === 'address' && placeStatus === 'loading' ? <p className="hint pad">{tx('Buscando sugerencias…')}</p> : null}
                      {locationMethod === 'address' && placeStatus === 'empty' ? <p className="hint pad">{tx('No se encontraron coincidencias.')}</p> : null}
                      {locationMethod === 'address' && placeStatus === 'error' && placeError ? <p className="error pad">{placeError}</p> : null}
                      {geoChoices.length > 0 ? <ul className="suggest">{geoChoices.map((hit, index) => <li key={`${hit.latitude}-${hit.longitude}-${index}`}><button type="button" onClick={() => { applyCoordinates(hit.latitude, hit.longitude, tx('Ubicación confirmada: {v0}.', { v0: hit.formattedAddress || 'punto seleccionado' })); setGeoChoices([]); if (hit.formattedAddress) setMapSearch(hit.formattedAddress) }}>{hit.formattedAddress || `${hit.latitude}, ${hit.longitude}`}</button></li>)}</ul> : null}
                      {locationMethod === 'address' && (fields.latitude || fields.longitude) ? (
                        <div className="grid map-coords">
                          <Field className="s6" label={tx('Latitud')} optional value={fields.latitude} error={coordsError} onChange={(value) => update({ latitude: sanitizeCoordinateInput(value) })} />
                          <Field className="s6" label={tx('Longitud')} optional value={fields.longitude} error={coordsError} onChange={(value) => update({ longitude: sanitizeCoordinateInput(value) })} />
                        </div>
                      ) : null}
                      {mapsReady ? <div ref={mapCanvasRef} className="map-frame map-canvas" /> : <div className="map-frame map-missing">{mapStatus}</div>}
                      <div className="map-caption">{fields.latitude && fields.longitude ? tx('Latitud {v0} · Longitud {v1}. {v2}', { v0: fields.latitude, v1: fields.longitude, v2: mapStatus }) : tx('{v0} El mapa inicia en Huancayo solo como referencia visual.', { v0: mapStatus })}</div>
                    </div>
                    <p className="hint">{tx('La ubicación corresponde al punto de instalación. No se guardan coordenadas ficticias ni valores predeterminados.')}</p>
                  </div>
                  <div className="split-block">
                    <label className="lbl">{tx('Fotografía de la vivienda')} <span className="optional">{tx('Opcional · JPG, PNG o WEBP')}</span></label>
                    <div
                      className={`photo-box${photoDrag ? ' is-drag' : ''}`}
                      onDragOver={(event) => { event.preventDefault(); setPhotoDrag(true) }}
                      onDragLeave={() => setPhotoDrag(false)}
                      onDrop={(event) => { event.preventDefault(); setPhotoDrag(false); choosePhoto(event.dataTransfer.files?.[0] ?? null) }}
                    >
                      {preview ? <img className="photo-preview" src={preview} alt={tx('Vista previa de la vivienda')} /> : (
                        <button type="button" className="photo-empty" onClick={() => photoInputRef.current?.click()}>
                          <span className="photo-empty-icon" aria-hidden="true">⌂</span>
                          <b>{tx('Arrastre una fotografía o selecciónela')}</b>
                          <small>{tx('JPG, JPEG, PNG o WEBP · máximo 5 MB')}</small>
                        </button>
                      )}
                      <input ref={photoInputRef} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" hidden onChange={(event) => choosePhoto(event.target.files?.[0] ?? null)} />
                      {housing ? <p className="photo-meta">{housing.name} · {formatFileSize(housing.size)}</p> : preview ? <p className="photo-meta">{tx('Fotografía guardada de la vivienda')}</p> : null}
                      <div className="photo-actions">
                        <button type="button" className="btn secondary" onClick={() => photoInputRef.current?.click()}>{preview ? tx('Cambiar fotografía') : tx('Seleccionar fotografía')}</button>
                        {preview ? <button type="button" className="btn ghost photo-remove" onClick={() => choosePhoto(null)}>{tx('Eliminar fotografía')}</button> : null}
                      </div>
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
              showErrors={servicesAttempted}
              onAdd={() => { dirty.current = true; setPendingServices((current) => [...current, blankServiceDraft()]) }}
              onRemove={(draft) => {
                void (async () => {
                if (draft.id && !(await ask({ title: tx('Quitar servicio'), body: tx('Este servicio ya está guardado. ¿Desea quitarlo del cliente?'), confirmLabel: tx('Quitar'), tone: 'danger' }))) return
                dirty.current = true
                if (draft.id) {
                  setRemovedServiceIds((current) => current.includes(draft.id!) ? current : [...current, draft.id!])
                  setExistingServices((current) => current.filter((item) => item.key !== draft.key))
                } else {
                  setPendingServices((current) => current.filter((item) => item.key !== draft.key))
                }
                })()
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
              showErrors={equipmentAttempted}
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
            <div className="footnote">{tx('Verifica la información antes de confirmar el registro.')}</div>
            <div className="footer-actions">
              <button type="button" className="btn ghost" onClick={() => leave(onCancel)}>{tx('Cancelar')}</button>
              <button type="button" className="btn secondary" disabled={step === 0 || busy} onClick={() => move(-1)}>{tx('Anterior')}</button>
              <button type="submit" className="btn primary" disabled={busy || !companiesAvailable}>
                {busy ? tx('Guardando…') : step === lastStep ? (editing ? tx('Guardar cambios') : tx('Registrar cliente')) : tx('Siguiente')}
              </button>
            </div>
          </div>
        </form>
      </div>
      {leaveOpen ? createPortal(
        <div className="leave-overlay" role="presentation" onClick={() => { setLeaveOpen(false); setLeaveAction(null) }}>
          <div className="leave-modal" role="dialog" aria-modal="true" aria-labelledby="leave-title" onClick={(event) => event.stopPropagation()}>
            <h2 id="leave-title">{tx('Confirmar salida')}</h2>
            <p>{tx('¿Desea salir del registro de cliente? Si confirma, se perderán los datos que aún no haya guardado.')}</p>
            <div className="leave-actions">
              <button type="button" className="btn secondary" onClick={() => { setLeaveOpen(false); setLeaveAction(null) }}>{tx('Continuar editando')}</button>
              <button type="button" className="btn primary" onClick={() => { const action = leaveAction; dirty.current = false; setLeaveOpen(false); setLeaveAction(null); action?.() }}>{tx('Salir')}</button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
      {dialog}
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
        {optional ? <span className="optional">{hint || tx('Opcional')}</span> : hint ? <span className="optional">{hint}</span> : null}
      </label>
      <input id={id} className={`control${error ? ' is-invalid' : ''}`} type={type} value={value} disabled={disabled} inputMode={inputMode} maxLength={maxLength} min={type === 'number' ? 0 : undefined} step={type === 'number' ? '0.01' : undefined} onBlur={onBlur} onChange={(event) => onChange(event.target.value)} />
      {error ? <p className="error">{error}</p> : null}
    </div>
  )
}

function isLookup(value: unknown): value is LookupOption {
  return typeof value === 'object' && value !== null && 'id' in value && typeof (value as { id: unknown }).id === 'string' && 'secondary' in value
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.2 15.2 20 20" strokeLinecap="round" />
    </svg>
  )
}

function LookupIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.2 15.2 20 20" strokeLinecap="round" />
    </svg>
  )
}
