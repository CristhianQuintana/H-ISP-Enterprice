import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { geocodeAddress, reverseGeocode, suggestAddresses, type GeocodeHit } from '../../services/maps/geocode-api.ts'
import { getGoogleMapsApi, loadGoogleMapsApi, type GoogleMapsNamespace } from '../../services/maps/google-maps-loader.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import './network-node-form.css'
import type { NetworkNodeItem } from './network-types.ts'
import { tx } from '../../shared/i18n/i18n.tsx'

type FormMap = InstanceType<GoogleMapsNamespace['Map']>
type FormMarker = InstanceType<GoogleMapsNamespace['Marker']>

const CONCEPTS = [
  { code: 'RENT', label: 'Alquiler' },
  { code: 'ENERGY', label: 'Energía' },
  { code: 'INTERNET', label: 'Internet' },
  { code: 'OTHER', label: 'Otros' },
] as const

type CustomerHit = {
  id: string
  displayName: string
  documentType: string
  documentNumber: string
  phone: string | null
  email: string
}

type FormState = {
  companyId: string
  name: string
  nodeType: string
  operationalStatus: string
  description: string
  department: string
  province: string
  district: string
  locationReference: string
  address: string
  latitude: string
  longitude: string
  landlordKind: 'CUSTOMER' | 'EXTERNAL'
  customerId: string
  landlordName: string
  landlordDocumentType: string
  landlordDocumentNumber: string
  landlordPhone: string
  landlordEmail: string
  propertyCondition: string
  paymentModality: string
  amount: string
  currency: string
  periodicity: string
  coveredConcepts: string[]
  agreementStartedOn: string
  agreementEndedOn: string
  agreementNotes: string
}

const emptyForm = (companyId = ''): FormState => ({
  companyId,
  name: '',
  nodeType: 'DISTRIBUTION',
  operationalStatus: 'IMPLEMENTING',
  description: '',
  department: '',
  province: '',
  district: '',
  locationReference: '',
  address: '',
  latitude: '',
  longitude: '',
  landlordKind: 'EXTERNAL',
  customerId: '',
  landlordName: '',
  landlordDocumentType: 'DNI',
  landlordDocumentNumber: '',
  landlordPhone: '',
  landlordEmail: '',
  propertyCondition: 'RENTED',
  paymentModality: 'MONTH_END',
  amount: '',
  currency: 'PEN',
  periodicity: 'MONTHLY',
  coveredConcepts: ['RENT'],
  agreementStartedOn: '',
  agreementEndedOn: '',
  agreementNotes: '',
})

export function NetworkNodeFormPage() {
  const { id } = useParams()
  const editing = Boolean(id)
  const navigate = useNavigate()
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('network_nodes.manage') ?? false
  const { ask, dialog } = useConfirmDialog()
  const companies = session?.companies ?? []
  const defaultCompany = session?.activeCompanyId || companies[0]?.companyId || ''

  const [form, setForm] = useState<FormState>(() => emptyForm(defaultCompany))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(editing)
  const [mapsReady, setMapsReady] = useState(false)
  const [mapsError, setMapsError] = useState<string | null>(null)
  const [mapStatus, setMapStatus] = useState('Busca una dirección o haz clic en el mapa para marcar la ubicación.')
  const [searchingAddress, setSearchingAddress] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const [suggestions, setSuggestions] = useState<GeocodeHit[]>([])
  const [suggestIndex, setSuggestIndex] = useState(-1)
  const [candidates, setCandidates] = useState<GeocodeHit[]>([])
  const [adminHint, setAdminHint] = useState<string | null>(null)
  const [interpretedAddress, setInterpretedAddress] = useState<string | null>(null)
  const [manuallyAdjusted, setManuallyAdjusted] = useState(false)
  const [mapExpanded, setMapExpanded] = useState(false)
  const suggestSeq = useRef(0)
  const skipSuggest = useRef(false)
  const [personQuery, setPersonQuery] = useState('')
  const [personHits, setPersonHits] = useState<CustomerHit[]>([])
  const [personMessage, setPersonMessage] = useState('Si no existe en la base de datos, puedes consultar sus datos en RENIEC.')
  const [reniecOpen, setReniecOpen] = useState(false)
  const [reniecBusy, setReniecBusy] = useState(false)
  const [mainPreview, setMainPreview] = useState<string | null>(null)
  const [mainFile, setMainFile] = useState<File | null>(null)
  const [extraPreviews, setExtraPreviews] = useState<string[]>([])
  const [extraFiles, setExtraFiles] = useState<File[]>([])
  const mapRef = useRef<HTMLDivElement>(null)
  const addressInputRef = useRef<HTMLInputElement>(null)
  const mapInstance = useRef<FormMap | null>(null)
  const markerRef = useRef<FormMarker | null>(null)

  useEffect(() => {
    if (!canManage) return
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
          setMapsError(err instanceof Error ? err.message : tx('Mapa no disponible'))
        }
      })
    return () => {
      cancelled = true
    }
  }, [canManage])

  useEffect(() => {
    if (!editing || !id) return
    let active = true
    setLoading(true)
    void
  apiClient
      .getJson(`/api/v1/network-nodes/${id}`)
      .then((body) => {
        if (!active) return
        const node = body as NetworkNodeItem
        setForm({
          companyId: node.companyId,
          name: node.name,
          nodeType: node.nodeType,
          operationalStatus: node.operationalStatus,
          description: node.description || '',
          department: node.department || '',
          province: node.province || '',
          district: node.district || '',
          locationReference: node.locationReference || '',
          address: node.address || '',
          latitude: node.latitude != null ? String(node.latitude) : '',
          longitude: node.longitude != null ? String(node.longitude) : '',
          landlordKind: (node.landlordKind as 'CUSTOMER' | 'EXTERNAL') || (node.customerId ? 'CUSTOMER' : 'EXTERNAL'),
          customerId: node.customerId || '',
          landlordName: node.landlordName || '',
          landlordDocumentType: node.landlordDocumentType || 'DNI',
          landlordDocumentNumber: node.landlordDocumentNumber || '',
          landlordPhone: node.landlordPhone || '',
          landlordEmail: node.landlordEmail || '',
          propertyCondition: node.propertyCondition || 'RENTED',
          paymentModality: node.paymentModality || 'MONTH_END',
          amount: node.amount != null ? String(node.amount) : '',
          currency: node.currency || 'PEN',
          periodicity: node.periodicity || 'MONTHLY',
          coveredConcepts: node.coveredConcepts?.length ? node.coveredConcepts : ['RENT'],
          agreementStartedOn: node.agreementStartedOn ? String(node.agreementStartedOn).slice(0, 10) : '',
          agreementEndedOn: node.agreementEndedOn ? String(node.agreementEndedOn).slice(0, 10) : '',
          agreementNotes: node.agreementNotes || '',
        })
        if (node.primaryPhotoUrl) setMainPreview(node.primaryPhotoUrl)
      })
      .catch((caught: unknown) => {
        if (active) setFormError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el nodo.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [editing, id])

  useEffect(() => {
    if (!mapsReady || !mapRef.current || mapInstance.current) return
    const maps = getGoogleMapsApi()
    if (!maps) return
    const initial = { lat: -12.0651, lng: -75.2049 }
    const map = new maps.Map(mapRef.current, {
      center: initial,
      zoom: 12,
      mapTypeControl: true,
      streetViewControl: false,
      fullscreenControl: false,
      clickableIcons: false,
      gestureHandling: 'greedy',
    })
    map.addListener('click', (e) => {
      if (e.latLng) void
  selectPoint(e.latLng.lat(), e.latLng.lng(), true)
    })
    mapInstance.current = map
  }, [mapsReady])

  useEffect(() => {
    if (!mapsReady || !mapInstance.current) return
    const lat = Number(form.latitude)
    const lng = Number(form.longitude)
    if (!form.latitude || !form.longitude || !Number.isFinite(lat) || !Number.isFinite(lng)) return
    placeMarker(lat, lng)
    mapInstance.current.setCenter({ lat, lng })
  }, [mapsReady, form.latitude, form.longitude])

  useEffect(() => {
    if (!mapsReady || !addressInputRef.current) return
    const maps = getGoogleMapsApi()
    if (!maps?.places) return
    const autocomplete = new maps.places.Autocomplete(addressInputRef.current, {
      fields: ['geometry', 'formatted_address', 'address_components', 'name'],
      componentRestrictions: { country: 'pe' },
    })
    autocomplete.addListener('place_changed', () => {
      const place = autocomplete.getPlace()
      if (!place.geometry?.location) {
        setMapStatus('Selecciona una sugerencia de Places o usa Buscar dirección.')
        return
      }
      const lat = place.geometry.location.lat()
      const lng = place.geometry.location.lng()
      setForm((prev) => ({
        ...prev,
        latitude: lat.toFixed(7),
        longitude: lng.toFixed(7),
        department: prev.department || componentOf(place.address_components, 'administrative_area_level_1'),
        province: prev.province || componentOf(place.address_components, 'administrative_area_level_2'),
        district:
          prev.district
          || componentOf(place.address_components, 'locality')
          || componentOf(place.address_components, 'administrative_area_level_3')
          || componentOf(place.address_components, 'sublocality'),
      }))
      placeMarker(lat, lng)
      mapInstance.current?.setCenter({ lat, lng })
      mapInstance.current?.setZoom(17)
      setManuallyAdjusted(false)
      setSuggestions([])
      setCandidates([])
      setInterpretedAddress(place.formatted_address || place.name || null)
      setMapStatus(tx('Ubicación seleccionada desde Places · {v0}, {v1}', { v0: lat.toFixed(5), v1: lng.toFixed(5) }))
      setErrors((prev) => {
        const next = { ...prev }
        delete next.address
        delete next.latitude
        return next
      })
    })
    return () => {
      maps.event.clearInstanceListeners(autocomplete)
    }
  }, [mapsReady])

  function patch<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  function placeMarker(lat: number, lng: number) {
    const maps = getGoogleMapsApi()
    if (!maps || !mapInstance.current) return
    if (!markerRef.current) {
      const marker = new maps.Marker({ position: { lat, lng }, map: mapInstance.current, draggable: true, title: tx('Ubicación del nodo') })
      marker.addListener('dragend', (e) => {
        if (e.latLng) void
  selectPoint(e.latLng.lat(), e.latLng.lng(), true)
      })
      markerRef.current = marker
      return
    }
    markerRef.current.setPosition({ lat, lng })
    markerRef.current.setMap(mapInstance.current)
  }

  async function selectPoint(lat: number, lng: number, reverse = false) {
    setManuallyAdjusted(true)
    setCandidates([])
    setSuggestions([])
    setInterpretedAddress(null)
    setForm((prev) => ({ ...prev, latitude: lat.toFixed(7), longitude: lng.toFixed(7) }))
    placeMarker(lat, lng)
    mapInstance.current?.panTo({ lat, lng })
    setMapStatus(tx('Ubicación ajustada manualmente · {v0}, {v1}', { v0: lat.toFixed(5), v1: lng.toFixed(5) }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next.latitude
      delete next.longitude
      return next
    })
    if (!reverse) return
    try {
      const hit = await reverseGeocode(lat, lng)
      setForm((prev) => ({
        ...prev,
        address: prev.address || hit.formattedAddress || '',
        department: prev.department || hit.department || '',
        province: prev.province || hit.province || '',
        district: prev.district || hit.district || '',
      }))
      setMapStatus(tx('Ubicación ajustada manualmente · {v0}, {v1}', { v0: lat.toFixed(5), v1: lng.toFixed(5) }))
    } catch (caught: unknown) {
      console.error('network-node reverse geocode failed', caught instanceof ApiError ? caught.code : caught)
    }
  }

  function geocodeMessage(caught: unknown) {
    if (!(caught instanceof ApiError))
  return tx('No se pudo conectar con el servicio de mapas. Intenta nuevamente.')
    if (caught.code === 'GEOCODE_NOT_FOUND') {
      return caught.message || tx('No se encontró una coincidencia exacta. Prueba con otra forma de escribir la dirección o selecciona el punto directamente en el mapa.')
    }
    if (caught.code === 'GEOCODE_TIMEOUT' || caught.code === 'GEOCODE_FAILED')
  return caught.message || tx('No se pudo conectar con el servicio de mapas. Intenta nuevamente.')
    if (caught.code === 'GEOCODE_UNAVAILABLE' || caught.code === 'MAPS_NOT_CONFIGURED')
  return caught.message
    return caught.message || tx('No se pudo conectar con el servicio de mapas. Intenta nuevamente.')
  }

  function adminMismatch(hit: GeocodeHit) {
    const notes: string[] = []
    if (form.department && hit.department && form.department.localeCompare(hit.department, 'es', { sensitivity: 'accent' }) !== 0) {
      notes.push(`departamento ${hit.department}`)
    }
    if (form.province && hit.province && form.province.localeCompare(hit.province, 'es', { sensitivity: 'accent' }) !== 0) {
      notes.push(`provincia ${hit.province}`)
    }
    if (form.district && hit.district && form.district.localeCompare(hit.district, 'es', { sensitivity: 'accent' }) !== 0) {
      notes.push(`distrito ${hit.district}`)
    }
    return notes.length ? tx('El proveedor sugiere {v0}. Confirma si corresponde a la ubicación del nodo.', { v0: notes.join(', ') }) : null
  }

  function applyHit(hit: GeocodeHit) {
    const zoom = hit.precision === 'exact' ? 18 : hit.precision === 'street' ? 17 : 14
    mapInstance.current?.setCenter({ lat: hit.latitude, lng: hit.longitude })
    mapInstance.current?.setZoom(zoom)
    setManuallyAdjusted(false)
    setForm((prev) => ({
      ...prev,
      latitude: hit.latitude.toFixed(7),
      longitude: hit.longitude.toFixed(7),
      department: prev.department || hit.department || '',
      province: prev.province || hit.province || '',
      district: prev.district || hit.district || '',
    }))
    placeMarker(hit.latitude, hit.longitude)
    setAdminHint(adminMismatch(hit))
    setInterpretedAddress(hit.formattedAddress)
    setSuggestions([])
    setSuggestIndex(-1)
    const precision = hit.precisionNote || precisionLabel(hit)
    setMapStatus(`${precision} · ${hit.latitude.toFixed(5)}, ${hit.longitude.toFixed(5)}`)
    window.setTimeout(() => {
      const maps = getGoogleMapsApi()
      if (maps && mapInstance.current) maps.event.trigger(mapInstance.current, 'resize')
      document.querySelectorAll('.pac-container').forEach((node) => {
        if (!node.querySelector('.pac-item')) (node as HTMLElement).style.display = 'none'
      })
    }, 50)
    setErrors((prev) => {
      const next = { ...prev }
      delete next.address
      delete next.latitude
      delete next.longitude
      return next
    })
  }

  async function searchAddress() {
    const q = form.address.trim()
    if (!q) {
      setErrors((prev) => ({ ...prev, address: 'Escribe una dirección o referencia para buscar.' }))
      return
    }
    if (manuallyAdjusted && form.latitude && form.longitude) {
      const replace = await ask({
        title: tx('Reemplazar ubicación'),
        body: tx('La ubicación fue ajustada manualmente. ¿Deseas reemplazarla con el resultado de la búsqueda?'),
        confirmLabel: tx('Reemplazar'),
      })
      if (!replace) return
    }
    setSearchingAddress(true)
    skipSuggest.current = true
    setSuggestions([])
    setCandidates([])
    setAdminHint(null)
    setInterpretedAddress(null)
    setMapStatus('Buscando dirección…')
    try {
      const hit = await geocodeAddress(q, {
        district: form.district,
        province: form.province,
        department: form.department,
      })
      const options = uniqueHits(hit.candidates?.length ? hit.candidates : [hit])
      setCandidates(options)
      if (options.length === 1) applyHit({ ...hit, ...options[0] })
      else setMapStatus('Hay varias coincidencias. Selecciona la ubicación correcta.')
    } catch (caught: unknown) {
      console.error('network-node geocode failed', caught instanceof ApiError ? { code: caught.code, status: caught.status } : caught)
      const message = geocodeMessage(caught)
      setMapStatus(message)
      setErrors((prev) => ({ ...prev, address: message }))
    } finally {
      setSearchingAddress(false)
    }
  }

  useEffect(() => {
    const q = form.address.trim()
    if (skipSuggest.current) return
    if (q.length < 3 || searchingAddress) {
      setSuggestions([])
      return
    }
    const seq = ++suggestSeq.current
    const timer = window.setTimeout(() => {
      setSuggesting(true)
      void
  suggestAddresses(q, {
        district: form.district,
        province: form.province,
        department: form.department,
      }).then((items) => {
        if (seq !== suggestSeq.current) return
        setSuggestions(uniqueHits(items))
        setSuggestIndex(-1)
      }).catch((caught: unknown) => {
        if (seq !== suggestSeq.current) return
        console.error('network-node suggest failed', caught instanceof ApiError ? caught.code : caught)
        setSuggestions([])
      }).finally(() => {
        if (seq === suggestSeq.current) setSuggesting(false)
      })
    }, 400)
    return () => window.clearTimeout(timer)
  }, [form.address, form.district, form.province, form.department, searchingAddress])

  function precisionLabel(hit: GeocodeHit) {
    if (hit.precision === 'exact' && hit.reliable)
  return tx('Dirección encontrada')
    if (hit.precision === 'street')
  return tx('Se encontró la vía, pero no se pudo confirmar la numeración. Verifica y ajusta el marcador en el mapa.')
    if (hit.precision === 'locality')
  return tx('Se encontró la localidad o zona general, no el predio exacto. Ajusta el marcador en el mapa.')
    return tx('La coincidencia es aproximada. Verifica y ajusta el marcador en el mapa.')
  }

  function uniqueHits(items: GeocodeHit[]) {
    const seen = new Set<string>()
    return items.filter((item) => {
      const key = `${item.latitude.toFixed(5)},${item.longitude.toFixed(5)}`
      if (seen.has(key))
  return false
      seen.add(key)
      return true
    })
  }

  async function chooseHit(hit: GeocodeHit) {
    if (manuallyAdjusted && form.latitude && form.longitude) {
      const replace = await ask({
        title: tx('Reemplazar ubicación'),
        body: tx('La ubicación fue ajustada manualmente. ¿Deseas reemplazarla con el resultado seleccionado?'),
        confirmLabel: tx('Reemplazar'),
      })
      if (!replace) return
    }
    skipSuggest.current = true
    applyHit(hit)
    setCandidates([])
  }

  function componentOf(parts: Array<{ long_name: string; types: string[] }> | undefined, type: string) {
    return parts?.find((item) => item.types.includes(type))?.long_name || ''
  }

  async function searchPerson() {
    const q = personQuery.trim()
    if (!q) {
      setPersonMessage('Ingresa un nombre, DNI o RUC para buscar al responsable.')
      return
    }
    try {
      const params = new URLSearchParams({ q, page: '1', pageSize: '8', purpose: 'lookup' })
      if (form.companyId) params.set('companyId', form.companyId)
      const body = (await apiClient.getJson(`/api/v1/customers?${params}`)) as { items?: CustomerHit[] } | CustomerHit[]
      const items = Array.isArray(body) ? body : Array.isArray(body.items) ? body.items : []
      setPersonHits(items)
      setPersonMessage(items.length ? tx('{v0} coincidencia(s) en la plataforma.', { v0: items.length }) : tx('Sin coincidencias. Puedes registrar una persona externa o consultar RENIEC.'))
    } catch (caught) {
      setPersonHits([])
      setPersonMessage(caught instanceof ApiError ? caught.message : tx('No se pudo buscar en clientes.'))
    }
  }

  function pickCustomer(hit: CustomerHit) {
    setForm((prev) => ({
      ...prev,
      landlordKind: 'CUSTOMER',
      customerId: hit.id,
      landlordName: hit.displayName,
      landlordDocumentType: hit.documentType,
      landlordDocumentNumber: hit.documentNumber,
      landlordPhone: hit.phone || '',
      landlordEmail: hit.email || '',
    }))
    setPersonHits([])
    setPersonMessage(tx('Cliente seleccionado: {v0}', { v0: hit.displayName }))
  }

  async function consultIdentity() {
    const number = form.landlordDocumentNumber.trim()
    if (!number) {
      setErrors((prev) => ({ ...prev, landlordDocumentNumber: 'Ingresa el número de documento.' }))
      return
    }
    setReniecBusy(true)
    try {
      const kind = form.landlordDocumentType === 'RUC' ? 'ruc' : 'dni'
      const body = (await apiClient.postJson(`/api/v1/customers/lookup/${kind}`, { number })) as Record<string, unknown>
      const name =
        typeof body.displayName === 'string'
          ? body.displayName
          : [body.givenNames, body.paternalSurname, body.maternalSurname].filter((v) => typeof v === 'string').join(' ')
      if (name) patch('landlordName', name)
      setPersonMessage('Datos recuperados desde el proveedor de identidad. Revíselos antes de guardar.')
      setForm((prev) => ({ ...prev, landlordKind: 'EXTERNAL', customerId: '' }))
    } catch (caught) {
      setPersonMessage(caught instanceof ApiError ? caught.message : tx('Consulta de identidad no disponible. Complete los datos manualmente.'))
    } finally {
      setReniecBusy(false)
    }
  }

  function onMainFile(fileList: FileList | null) {
    const file = fileList?.[0]
    if (!file) return
    if (file.size > 8 * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, mainImage: 'La imagen supera 8 MB.' }))
      return
    }
    setMainFile(file)
    setMainPreview(URL.createObjectURL(file))
  }

  function onExtraFiles(fileList: FileList | null) {
    const files = [...(fileList || [])].filter((file) => file.size <= 8 * 1024 * 1024)
    setExtraFiles(files)
    setExtraPreviews(files.map((file) => URL.createObjectURL(file)))
  }

  function validate(): boolean {
    const next: Record<string, string> = {}
    if (!form.name.trim()) next.name = 'El nombre es obligatorio.'
    if (!form.nodeType) next.nodeType = 'Seleccione el tipo.'
    if (!form.companyId) next.companyId = 'Seleccione la empresa.'
    if (!form.department.trim()) next.department = 'Departamento obligatorio.'
    if (!form.province.trim()) next.province = 'Provincia obligatoria.'
    if (!form.district.trim()) next.district = 'Distrito / localidad obligatorio.'
    if (!form.landlordName.trim()) next.landlordName = 'El responsable es obligatorio.'
    if (form.amount && Number(form.amount) < 0) next.amount = 'El importe no puede ser negativo.'
    if (form.agreementStartedOn && form.agreementEndedOn && form.agreementEndedOn < form.agreementStartedOn) {
      next.agreementEndedOn = 'La fecha de término no puede ser anterior al inicio.'
    }
    if (!form.latitude || !form.longitude) {
      next.latitude = 'Seleccione la ubicación en el mapa o busque la dirección.'
    } else {
      const lat = Number(form.latitude)
      const lng = Number(form.longitude)
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) next.latitude = 'La latitud debe estar entre -90 y 90.'
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) next.longitude = 'La longitud debe estar entre -180 y 180.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function save() {
    if (!canManage || saving) return
    if (!validate()) {
      setFormError('Revise los campos marcados antes de guardar.')
      return
    }
    setSaving(true)
    setFormError(null)
    const payload = {
      companyId: form.companyId,
      name: form.name.trim(),
      nodeType: form.nodeType,
      operationalStatus: form.operationalStatus,
      description: form.description.trim() || null,
      department: form.department.trim() || null,
      province: form.province.trim() || null,
      district: form.district.trim() || null,
      locationReference: form.locationReference.trim() || null,
      zoneLabel: form.district.trim() || null,
      address: form.address.trim() || null,
      latitude: form.latitude ? Number(form.latitude) : null,
      longitude: form.longitude ? Number(form.longitude) : null,
      landlordKind: form.landlordKind,
      customerId: form.landlordKind === 'CUSTOMER' ? form.customerId || null : null,
      landlordName: form.landlordName.trim() || null,
      landlordDocumentType: form.landlordDocumentType || null,
      landlordDocumentNumber: form.landlordDocumentNumber.trim() || null,
      landlordPhone: form.landlordPhone.trim() || null,
      landlordEmail: form.landlordEmail.trim() || null,
      propertyCondition: form.propertyCondition || null,
      paymentModality: form.paymentModality || null,
      amount: form.amount === '' ? null : Number(form.amount),
      currency: form.currency || null,
      periodicity: form.periodicity || null,
      coveredConcepts: form.coveredConcepts,
      agreementStartedOn: form.agreementStartedOn || null,
      agreementEndedOn: form.agreementEndedOn || null,
      agreementNotes: form.agreementNotes.trim() || null,
    }
    try {
      const saved = (
        editing && id
          ? await apiClient.patchJson(`/api/v1/network-nodes/${id}`, payload)
          : await apiClient.postJson('/api/v1/network-nodes', payload)
      ) as NetworkNodeItem

      if (mainFile) {
        const data = new FormData()
        data.append('file', mainFile)
        await apiClient.postForm(`/api/v1/network-nodes/${saved.id}/photo`, data)
      }
      for (const file of extraFiles) {
        const data = new FormData()
        data.append('file', file)
        await apiClient.postForm(`/api/v1/network-nodes/${saved.id}/media`, data)
      }

      navigate('/infraestructura/nodos', { replace: true, state: { toast: tx('Nodo {v0} guardado.', { v0: saved.code }) } })
    } catch (caught) {
      setFormError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar el nodo.'))
    } finally {
      setSaving(false)
    }
  }

  function leaveForm() {
    navigate('/infraestructura/nodos')
  }

  const title = useMemo(() => (editing ? tx('Editar nodo') : tx('Registrar nuevo nodo')), [editing])

  if (!canManage) {
    return (
      <Workspace title={title}>
        <p className="rounded-2xl border border-line bg-white p-6 text-sm text-muted">{tx('No tiene permiso para administrar nodos.')}</p>
      </Workspace>
    )
  }

  return (
    <Workspace title={title}>
      <div className="nf-page">
        <button type="button" className="nf-back" onClick={leaveForm}>{tx('← Volver a nodos')}</button>
        <div className="nf-heading">
          <div>
            <div className="eyebrow">{tx('Operación de red · Infraestructura')}</div>
            <h1>{title}</h1>
            <p className="lead">{tx('Registra la identificación, ubicación física y datos operativos del punto de red.')}</p>
          </div>
        </div>

        {formError ? <div className="nf-form-error">{formError}</div> : null}
        {loading ? <div className="nf-hint">{tx('Cargando ficha…')}</div> : null}

        <section className="nf-card">
          <div className="nf-cardhead">
            <div className="nf-headleft">
              <div className="nf-section-icon">01</div>
              <div>
                <h2>{tx('Identificación del nodo')}</h2>
                <p>{tx('Datos esenciales para identificar y clasificar el punto de infraestructura.')}</p>
              </div>
            </div>
          </div>
          <div className="nf-cardbody">
            <div className="nf-formgrid">
              <div className="nf-field s8">
                <label>
                  {tx('Nombre del nodo')} <span className="nf-req">*</span>
                </label>
                <input className={`nf-control${errors.name ? ' invalid' : ''}`} value={form.name} onChange={(e) => patch('name', e.target.value)} placeholder={tx('Ej. Nodo Concepción')} />
                {errors.name ? <div className="nf-error">{errors.name}</div> : null}
              </div>
              <div className="nf-field s4">
                <label>
                  {tx('Tipo de nodo')} <span className="nf-req">*</span>
                </label>
                <select className="nf-control" value={form.nodeType} onChange={(e) => patch('nodeType', e.target.value)}>
                  <option value="PRIMARY">{tx('Principal')}</option>
                  <option value="DISTRIBUTION">{tx('Distribución')}</option>
                  <option value="ACCESS">{tx('Acceso')}</option>
                </select>
              </div>
              <div className="nf-field s4">
                <label>
                  {tx('Empresa responsable')} <span className="nf-req">*</span>
                </label>
                <select
                  className="nf-control"
                  value={form.companyId}
                  disabled={editing}
                  onChange={(e) => patch('companyId', e.target.value)}
                >
                  {companies.map((company) => (
                    <option key={company.companyId} value={company.companyId}>
                      {company.legalName}
                    </option>
                  ))}
                </select>
                {errors.companyId ? <div className="nf-error">{errors.companyId}</div> : null}
              </div>
              <div className="nf-field s4">
                <label>{tx('Estado inicial')}</label>
                <select className="nf-control" value={form.operationalStatus} onChange={(e) => patch('operationalStatus', e.target.value)}>
                  <option value="IMPLEMENTING">{tx('En implementación')}</option>
                  <option value="ACTIVE">{tx('Operativo')}</option>
                  <option value="WARNING">{tx('Alerta')}</option>
                  <option value="INACTIVE">{tx('Inactivo')}</option>
                </select>
              </div>
              <div className="nf-field s4">
                <label>{tx('Descripción breve')}</label>
                <input className="nf-control" value={form.description} onChange={(e) => patch('description', e.target.value)} placeholder={tx('Función del nodo (opcional)')} />
              </div>
            </div>
          </div>
        </section>

        <section className="nf-card">
          <div className="nf-cardhead">
            <div className="nf-headleft">
              <div className="nf-section-icon">02</div>
              <div>
                <h2>{tx('Ubicación del nodo')}</h2>
                <p>{tx('Completa la ubicación administrativa y busca una sola vez la dirección para posicionar el nodo en el mapa.')}</p>
              </div>
            </div>
            <span className="eyebrow">{tx('Georreferenciación')}</span>
          </div>
          <div className="nf-cardbody">
            <div className="nf-formgrid" style={{ marginBottom: 14 }}>
              <div className="nf-field s3">
                <label>
                  {tx('Departamento')} <span className="nf-req">*</span>
                </label>
                <input className="nf-control" list="nf-departments" value={form.department} onChange={(e) => patch('department', e.target.value)} placeholder={tx('Ej. Junín')} />
                <datalist id="nf-departments">
                  {[tx('Junín'), tx('Huánuco'), 'Huancavelica', 'Lima', 'Pasco'].map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
                {errors.department ? <div className="nf-error">{errors.department}</div> : null}
              </div>
              <div className="nf-field s3">
                <label>
                  {tx('Provincia')} <span className="nf-req">*</span>
                </label>
                <input className="nf-control" value={form.province} onChange={(e) => patch('province', e.target.value)} />
                {errors.province ? <div className="nf-error">{errors.province}</div> : null}
              </div>
              <div className="nf-field s3">
                <label>
                  {tx('Distrito / localidad')} <span className="nf-req">*</span>
                </label>
                <input className="nf-control" value={form.district} onChange={(e) => patch('district', e.target.value)} />
                {errors.district ? <div className="nf-error">{errors.district}</div> : null}
              </div>
              <div className="nf-field s3">
                <label>{tx('Referencia')}</label>
                <input className="nf-control" value={form.locationReference} onChange={(e) => patch('locationReference', e.target.value)} placeholder={tx('Sector, anexo...')} />
              </div>
            </div>

            <div className="nf-address-search">
              <div className="nf-field">
                <label>{tx('Dirección / referencia del predio')}</label>
                <div className="nf-address-row">
                  <input
                    ref={addressInputRef}
                    className={`nf-control${errors.address ? ' invalid' : ''}`}
                    value={form.address}
                    onChange={(e) => {
                      skipSuggest.current = false
                      patch('address', e.target.value)
                    }}
                    placeholder={tx('Escribe una dirección, localidad o referencia')}
                    autoComplete="off"
                    role="combobox"
                    aria-expanded={suggestions.length > 0}
                    aria-autocomplete="list"
                    onBlur={() => window.setTimeout(() => setSuggestions([]), 150)}
                    onKeyDown={(event) => {
                      if (event.key === 'ArrowDown' && suggestions.length) {
                        event.preventDefault()
                        setSuggestIndex((index) => (index + 1) % suggestions.length)
                        return
                      }
                      if (event.key === 'ArrowUp' && suggestions.length) {
                        event.preventDefault()
                        setSuggestIndex((index) => (index <= 0 ? suggestions.length - 1 : index - 1))
                        return
                      }
                      if (event.key === 'Escape') {
                        setSuggestions([])
                        setSuggestIndex(-1)
                        return
                      }
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        if (suggestIndex >= 0 && suggestions[suggestIndex]) {
                          void
  chooseHit(suggestions[suggestIndex])
                          return
                        }
                        void
  searchAddress()
                      }
                    }}
                  />
                  <button type="button" className="nf-btn primary nf-search-compact" onClick={() => void
  searchAddress()} disabled={searchingAddress}>
                    <span>⌕</span> {searchingAddress ? tx('Buscando…') : tx('Buscar dirección')}
                  </button>
                </div>
                {suggesting ? <div className="nf-hint">{tx('Buscando coincidencias…')}</div> : null}
                {suggestions.length ? (
                  <div className="nf-results" role="listbox">
                    {suggestions.map((item, index) => (
                      <button
                        key={`${item.latitude}-${item.longitude}-${index}`}
                        type="button"
                        role="option"
                        aria-selected={index === suggestIndex}
                        className={index === suggestIndex ? 'active' : undefined}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => void
  chooseHit(item)}
                      >
                        <b>{item.formattedAddress || tx('Coincidencia')}</b>
                        <small>{[item.district, item.province, item.department].filter(Boolean).join(' · ') || precisionLabel(item)}</small>
                      </button>
                    ))}
                  </div>
                ) : null}
                {candidates.length > 1 ? (
                  <div className="nf-results">
                    <div className="nf-hint">{tx('Hay varias coincidencias. Selecciona la ubicación correcta.')}</div>
                    {candidates.map((item, index) => (
                      <button key={`${item.latitude}-${item.longitude}-${index}`} type="button" onClick={() => void
  chooseHit(item)}>
                        <b>{item.formattedAddress || tx('Coincidencia')}</b>
                        <small>{precisionLabel(item)}</small>
                      </button>
                    ))}
                  </div>
                ) : null}
                {interpretedAddress ? <div className="nf-hint">{tx('Dirección interpretada:')} {interpretedAddress}</div> : null}
                {adminHint ? <div className="nf-hint">{adminHint}</div> : null}
                {errors.address ? <div className="nf-error">{errors.address}</div> : null}
              </div>
            </div>

            <div className={`nf-map-panel${mapExpanded ? ' expanded' : ''}`}>
              <div className="nf-map-heading">
                <div>
                  <b>{tx('Seleccionar ubicación en el mapa')}</b>
                  <small>{tx('También puedes navegar por el mapa y marcar directamente el punto exacto.')}</small>
                </div>
                <button
                  type="button"
                  className="nf-map-expand"
                  onClick={() => {
                    setMapExpanded((value) => !value)
                    window.setTimeout(() => {
                      const maps = getGoogleMapsApi()
                      if (maps && mapInstance.current) maps.event.trigger(mapInstance.current, 'resize')
                    }, 50)
                  }}
                >
                  {mapExpanded ? tx('Reducir mapa') : tx('Ampliar mapa')}
                </button>
              </div>
              <div className="nf-mapframe">
                <div ref={mapRef} className="nf-map-canvas" />
                {!mapsReady ? (
                  <div className="nf-map-overlay">
                    {mapsError || tx('Cargando mapa…')}
                    {mapsError ? (
                      <>
                        <br />
                        {tx('Configure')} <code>{'VITE_GOOGLE_MAPS_API_KEY'}</code>.
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="nf-mapnote">
                <span>{mapStatus}</span>
                <span>{tx('El marcador se puede mover para ajustar el punto.')}</span>
              </div>
            </div>

            <div className="nf-coords">
              <div>
                <label>{tx('Latitud')}</label>
                <input className={`nf-control auto${errors.latitude ? ' invalid' : ''}`} value={form.latitude} readOnly placeholder={tx('Falta seleccionar el punto')} />
              </div>
              <div>
                <label>{tx('Longitud')}</label>
                <input className={`nf-control auto${errors.longitude ? ' invalid' : ''}`} value={form.longitude} readOnly placeholder={tx('Falta seleccionar el punto')} />
              </div>
            </div>
            {!form.latitude || !form.longitude ? <div className="nf-hint">{tx('Falta seleccionar el punto en el mapa.')}</div> : null}
            {errors.latitude ? <div className="nf-error">{errors.latitude}</div> : null}
            {errors.longitude ? <div className="nf-error">{errors.longitude}</div> : null}
          </div>
        </section>

        <section className="nf-card">
          <div className="nf-cardhead">
            <div className="nf-headleft">
              <div className="nf-section-icon">03</div>
              <div>
                <h2>{tx('Responsable del predio y acuerdo')}</h2>
                <p>{tx('El responsable puede existir como cliente en la plataforma o registrarse como una persona externa.')}</p>
              </div>
            </div>
          </div>
          <div className="nf-cardbody">
            <div className="nf-person-lookup">
              <div className="nf-lookup-title">
                <div>
                  <b>{tx('Buscar responsable')}</b>
                  <small>{tx('Primero consulta los registros existentes en la base de datos.')}</small>
                </div>
                <span className="nf-lookup-tag">{tx('Base de datos de la plataforma')}</span>
              </div>
              <div className="nf-inline">
                <input className="nf-control" value={personQuery} onChange={(e) => setPersonQuery(e.target.value)} placeholder={tx('Buscar por DNI, RUC o nombre completo')} />
                <button type="button" className="nf-btn primary" onClick={() => void
  searchPerson()}>
                  {tx('Buscar en la plataforma')}
                </button>
              </div>
              {personHits.length > 0 ? (
                <div className="nf-results">
                  {personHits.map((hit) => (
                    <button key={hit.id} type="button" onClick={() => pickCustomer(hit)}>
                      <b>{hit.displayName}</b> · {hit.documentType} {hit.documentNumber}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="nf-lookup-bottom">
                <span>{personMessage}</span>
                <button type="button" className="nf-textbtn" onClick={() => setReniecOpen(true)}>
                  {tx('Consultar RENIEC ↗')}
                </button>
              </div>
            </div>

            {reniecOpen ? (
              <div className="nf-reniec">
                <div className="nf-formgrid">
                  <div className="nf-field s3">
                    <label>{tx('Tipo de documento')}</label>
                    <select className="nf-control" value={form.landlordDocumentType} onChange={(e) => patch('landlordDocumentType', e.target.value)}>
                      <option value="DNI">DNI</option>
                      <option value="RUC">RUC</option>
                      <option value="CE">CE</option>
                      <option value="OTHER">{tx('Otro')}</option>
                    </select>
                  </div>
                  <div className="nf-field s5">
                    <label>{tx('Número de documento')}</label>
                    <input className="nf-control" value={form.landlordDocumentNumber} onChange={(e) => patch('landlordDocumentNumber', e.target.value)} />
                  </div>
                  <div className="nf-field s4" style={{ display: 'flex', alignItems: 'end' }}>
                    <button type="button" className="nf-btn" style={{ width: '100%', height: 38 }} onClick={() => void
  consultIdentity()} disabled={reniecBusy}>
                      {reniecBusy ? tx('Consultando…') : tx('Consultar datos ↗')}
                    </button>
                  </div>
                </div>
                <div className="nf-hint">{tx('La consulta se ejecuta en el backend mediante el proveedor autorizado (Factiliza/RENIEC-SUNAT).')}</div>
              </div>
            ) : null}

            <div className="nf-formgrid" style={{ marginTop: 14 }}>
              <div className="nf-field s5">
                <label>
                  {tx('Nombre completo / razón social')} <span className="nf-req">*</span>
                </label>
                <input className="nf-control" value={form.landlordName} onChange={(e) => patch('landlordName', e.target.value)} />
                {errors.landlordName ? <div className="nf-error">{errors.landlordName}</div> : null}
              </div>
              <div className="nf-field s3">
                <label>{tx('Documento')}</label>
                <select className="nf-control" value={form.landlordDocumentType} onChange={(e) => patch('landlordDocumentType', e.target.value)}>
                  <option value="DNI">DNI</option>
                  <option value="RUC">RUC</option>
                  <option value="CE">CE</option>
                  <option value="OTHER">{tx('Otro')}</option>
                </select>
              </div>
              <div className="nf-field s4">
                <label>{tx('Número de documento')}</label>
                <input className="nf-control" value={form.landlordDocumentNumber} onChange={(e) => patch('landlordDocumentNumber', e.target.value)} />
              </div>
              <div className="nf-field s4">
                <label>{tx('Teléfono de contacto')}</label>
                <input className="nf-control" value={form.landlordPhone} onChange={(e) => patch('landlordPhone', e.target.value)} placeholder="+51" />
              </div>
              <div className="nf-field s4">
                <label>{tx('Correo electrónico')}</label>
                <input className="nf-control" value={form.landlordEmail} onChange={(e) => patch('landlordEmail', e.target.value)} />
              </div>
              <div className="nf-field s4">
                <label>{tx('Condición del predio')}</label>
                <select className="nf-control" value={form.propertyCondition} onChange={(e) => patch('propertyCondition', e.target.value)}>
                  <option value="RENTED">{tx('Alquilado')}</option>
                  <option value="OWNED">{tx('Propio')}</option>
                  <option value="CEDED">{tx('Cedido')}</option>
                  <option value="AGREEMENT">{tx('Convenio')}</option>
                  <option value="OTHER">{tx('Otro')}</option>
                </select>
              </div>
              <div className="nf-field s4">
                <label>{tx('Modalidad de pago')}</label>
                <select className="nf-control" value={form.paymentModality} onChange={(e) => patch('paymentModality', e.target.value)}>
                  <option value="MONTH_END">{tx('Mes cumplido')}</option>
                  <option value="ADVANCE">{tx('Pago adelantado')}</option>
                  <option value="AGREEMENT">{tx('Según convenio')}</option>
                  <option value="NA">{tx('No aplica')}</option>
                </select>
              </div>
              <div className="nf-field s3">
                <label>{tx('Importe')}</label>
                <input className="nf-control" value={form.amount} onChange={(e) => patch('amount', e.target.value)} inputMode="decimal" placeholder="0.00" />
                {errors.amount ? <div className="nf-error">{errors.amount}</div> : null}
              </div>
              <div className="nf-field s2">
                <label>{tx('Moneda')}</label>
                <select className="nf-control" value={form.currency} onChange={(e) => patch('currency', e.target.value)}>
                  <option value="PEN">PEN</option>
                  <option value="USD">USD</option>
                </select>
              </div>
              <div className="nf-field s3">
                <label>{tx('Periodicidad')}</label>
                <select className="nf-control" value={form.periodicity} onChange={(e) => patch('periodicity', e.target.value)}>
                  <option value="MONTHLY">{tx('Mensual')}</option>
                  <option value="ONE_TIME">{tx('Único')}</option>
                  <option value="SEMIANNUAL">{tx('Semestral')}</option>
                  <option value="ANNUAL">{tx('Anual')}</option>
                </select>
              </div>
              <div className="nf-field s6">
                <label>{tx('Conceptos cubiertos')}</label>
                <div className="nf-segment">
                  {CONCEPTS.map((concept) => {
                    const active = form.coveredConcepts.includes(concept.code)
                    return (
                      <button
                        key={concept.code}
                        type="button"
                        className={`nf-chip${active ? ' active' : ''}`}
                        onClick={() =>
                          patch(
                            'coveredConcepts',
                            active ? form.coveredConcepts.filter((item) => item !== concept.code) : [...form.coveredConcepts, concept.code],
                          )
                        }
                      >
                        {tx(concept.label)}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="nf-field s6">
                <label>{tx('Vigencia del acuerdo')}</label>
                <div className="nf-inline">
                  <input className="nf-control" type="date" value={form.agreementStartedOn} onChange={(e) => patch('agreementStartedOn', e.target.value)} aria-label={tx('Fecha de inicio')} />
                  <input className="nf-control" type="date" value={form.agreementEndedOn} onChange={(e) => patch('agreementEndedOn', e.target.value)} aria-label={tx('Fecha de fin')} />
                </div>
                {errors.agreementEndedOn ? <div className="nf-error">{errors.agreementEndedOn}</div> : null}
              </div>
              <div className="nf-field s12">
                <label>{tx('Observaciones del acuerdo')}</label>
                <input className="nf-control" value={form.agreementNotes} onChange={(e) => patch('agreementNotes', e.target.value)} placeholder={tx('Condiciones adicionales relevantes (opcional)')} />
              </div>
            </div>
          </div>
        </section>

        <section className="nf-card">
          <div className="nf-cardhead">
            <div className="nf-headleft">
              <div className="nf-section-icon">04</div>
              <div>
                <h2>{tx('Imágenes del nodo')}</h2>
                <p>{tx('Adjunta una fotografía principal y otras imágenes complementarias.')}</p>
              </div>
            </div>
            <span className="eyebrow">{tx('Opcional')}</span>
          </div>
          <div className="nf-cardbody">
            <div className="nf-image-grid">
              <div className="nf-image-upload">
                <div className="nf-upload-top">
                  <div className="nf-uploadicon">▧</div>
                  <div>
                    <b>{tx('Fotografía principal')}</b>
                    <p>{tx('Imagen de portada para la vista de bloques.')}</p>
                  </div>
                </div>
                <div className="nf-dropzone">
                  <span>{tx('Arrastra una imagen aquí o')}</span>
                  <label className="nf-btn">
                    {tx('Seleccionar archivo')}
                    <input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onMainFile(e.target.files)} />
                  </label>
                  <small>{tx('JPG, PNG o WEBP · Máx. 8 MB')}</small>
                </div>
                {mainPreview ? (
                  <div className="nf-preview">
                    <img className="nf-thumb" src={mainPreview} alt={tx('Vista previa principal')} />
                  </div>
                ) : null}
                {errors.mainImage ? <div className="nf-error">{errors.mainImage}</div> : null}
              </div>
              <div className="nf-image-upload">
                <div className="nf-upload-top">
                  <div className="nf-uploadicon">＋</div>
                  <div>
                    <b>{tx('Imágenes complementarias')}</b>
                    <p>{tx('Antenas, gabinetes, accesos y equipos.')}</p>
                  </div>
                </div>
                <div className="nf-dropzone">
                  <span>{tx('Agrega una o varias fotografías')}</span>
                  <label className="nf-btn">
                    {tx('Agregar imágenes')}
                    <input hidden type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => onExtraFiles(e.target.files)} />
                  </label>
                  <small>{tx('JPG, PNG o WEBP · Máx. 8 MB por archivo')}</small>
                </div>
                {extraPreviews.length ? (
                  <div className="nf-preview">
                    {extraPreviews.map((src) => (
                      <img key={src} className="nf-thumb" src={src} alt={tx('Vista previa adicional')} />
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </section>
        <div className="nf-footer">
          <small>
            {tx('Los campos marcados con')} <span className="nf-req">*</span> {'son obligatorios.'}
          </small>
          <div className="nf-head-actions">
            <button type="button" className="nf-btn" onClick={leaveForm} disabled={saving}>
              {tx('Cancelar')}
            </button>
            <button type="button" className="nf-btn primary" onClick={() => void
  save()} disabled={saving || loading}>
              {saving ? tx('Guardando…') : tx('Guardar nodo')}
            </button>
          </div>
        </div>
      </div>
      {dialog}
    </Workspace>
  )
}
