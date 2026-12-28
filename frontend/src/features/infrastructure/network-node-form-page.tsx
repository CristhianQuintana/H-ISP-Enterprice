import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { geocodeAddress, reverseGeocode } from '../../services/maps/geocode-api.ts'
import { getGoogleMapsApi, loadGoogleMapsApi, type GoogleMapsNamespace } from '../../services/maps/google-maps-loader.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import './network-node-form.css'
import type { NetworkNodeItem } from './network-types.ts'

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
  const companies = session?.companies ?? []
  const defaultCompany = session?.activeCompanyId || companies[0]?.companyId || ''

  const [form, setForm] = useState<FormState>(() => emptyForm(defaultCompany))
  const [codePreview, setCodePreview] = useState('Se asignará automáticamente')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(editing)
  const [dirty, setDirty] = useState(false)
  const [mapsReady, setMapsReady] = useState(false)
  const [mapsError, setMapsError] = useState<string | null>(null)
  const [mapStatus, setMapStatus] = useState('Busca una dirección o haz clic en el mapa para marcar la ubicación.')
  const [mapExpanded, setMapExpanded] = useState(false)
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
    void loadGoogleMapsApi()
      .then(() => {
        if (!cancelled) {
          setMapsReady(true)
          setMapsError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setMapsError(err instanceof Error ? err.message : 'Mapa no disponible')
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
    void apiClient
      .getJson(`/api/v1/network-nodes/${id}`)
      .then((body) => {
        if (!active) return
        const node = body as NetworkNodeItem
        setCodePreview(node.code)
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
        if (active) setFormError(caught instanceof ApiError ? caught.message : 'No se pudo cargar el nodo.')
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
    const lat = form.latitude ? Number(form.latitude) : -12.0651
    const lng = form.longitude ? Number(form.longitude) : -75.2049
    const initial = { lat: Number.isFinite(lat) ? lat : -12.0651, lng: Number.isFinite(lng) ? lng : -75.2049 }
    const map = new maps.Map(mapRef.current, {
      center: initial,
      zoom: 12,
      mapTypeControl: true,
      streetViewControl: false,
      fullscreenControl: false,
      clickableIcons: false,
      gestureHandling: 'greedy',
    })
    const marker = new maps.Marker({ position: initial, map, draggable: true, title: 'Ubicación del nodo' })
    map.addListener('click', (e) => {
      if (e.latLng) void selectPoint(e.latLng.lat(), e.latLng.lng(), true)
    })
    marker.addListener('dragend', (e) => {
      if (e.latLng) void selectPoint(e.latLng.lat(), e.latLng.lng(), true)
    })
    mapInstance.current = map
    markerRef.current = marker
  }, [mapsReady])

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
      setDirty(true)
      setForm((prev) => ({
        ...prev,
        address: place.formatted_address || place.name || prev.address,
        latitude: lat.toFixed(7),
        longitude: lng.toFixed(7),
        department: componentOf(place.address_components, 'administrative_area_level_1') || prev.department,
        province: componentOf(place.address_components, 'administrative_area_level_2') || prev.province,
        district:
          componentOf(place.address_components, 'locality')
          || componentOf(place.address_components, 'administrative_area_level_3')
          || componentOf(place.address_components, 'sublocality')
          || prev.district,
      }))
      markerRef.current?.setPosition({ lat, lng })
      mapInstance.current?.setCenter({ lat, lng })
      mapInstance.current?.setZoom(17)
      setMapStatus(`Ubicación seleccionada desde Places · ${lat.toFixed(5)}, ${lng.toFixed(5)}`)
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
    setDirty(true)
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  async function selectPoint(lat: number, lng: number, reverse = false) {
    setDirty(true)
    setForm((prev) => ({ ...prev, latitude: lat.toFixed(7), longitude: lng.toFixed(7) }))
    markerRef.current?.setPosition({ lat, lng })
    mapInstance.current?.panTo({ lat, lng })
    setMapStatus(`Punto seleccionado · ${lat.toFixed(5)}, ${lng.toFixed(5)}`)
    if (!reverse) return
    try {
      const hit = await reverseGeocode(lat, lng)
      setForm((prev) => ({
        ...prev,
        address: hit.formattedAddress || prev.address,
        department: hit.department || prev.department,
        province: hit.province || prev.province,
        district: hit.district || prev.district,
      }))
      setMapStatus(`Punto geocodificado · ${lat.toFixed(5)}, ${lng.toFixed(5)}`)
    } catch {
      // El marcador ya quedó; la dirección puede completarse manualmente.
    }
  }

  async function searchAddress() {
    const q = form.address.trim()
    if (!q) {
      setErrors((prev) => ({ ...prev, address: 'Escribe una dirección o referencia para buscar.' }))
      return
    }
    const fullQuery = [q, form.district, form.department, 'Perú'].filter(Boolean).join(', ')
    setMapStatus('Buscando dirección…')
    try {
      const hit = await geocodeAddress(fullQuery)
      mapInstance.current?.setCenter({ lat: hit.latitude, lng: hit.longitude })
      mapInstance.current?.setZoom(17)
      setDirty(true)
      setForm((prev) => ({
        ...prev,
        address: hit.formattedAddress || prev.address,
        latitude: hit.latitude.toFixed(7),
        longitude: hit.longitude.toFixed(7),
        department: hit.department || prev.department,
        province: hit.province || prev.province,
        district: hit.district || prev.district,
      }))
      markerRef.current?.setPosition({ lat: hit.latitude, lng: hit.longitude })
      setMapStatus(`Dirección encontrada · ${hit.latitude.toFixed(5)}, ${hit.longitude.toFixed(5)}`)
      setErrors((prev) => {
        const next = { ...prev }
        delete next.address
        delete next.latitude
        return next
      })
    } catch (caught: unknown) {
      setMapStatus('No se encontró la dirección. Ajusta el texto o selecciona el punto en el mapa.')
      setErrors((prev) => ({
        ...prev,
        address: caught instanceof ApiError ? caught.message : 'No se encontró la dirección.',
      }))
    }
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
      setPersonMessage(items.length ? `${items.length} coincidencia(s) en H-ISP.` : 'Sin coincidencias. Puedes registrar una persona externa o consultar RENIEC.')
    } catch (caught) {
      setPersonHits([])
      setPersonMessage(caught instanceof ApiError ? caught.message : 'No se pudo buscar en clientes.')
    }
  }

  function pickCustomer(hit: CustomerHit) {
    setDirty(true)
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
    setPersonMessage(`Cliente seleccionado: ${hit.displayName}`)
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
      setPersonMessage(caught instanceof ApiError ? caught.message : 'Consulta de identidad no disponible. Complete los datos manualmente.')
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
    setDirty(true)
  }

  function onExtraFiles(fileList: FileList | null) {
    const files = [...(fileList || [])].filter((file) => file.size <= 8 * 1024 * 1024)
    setExtraFiles(files)
    setExtraPreviews(files.map((file) => URL.createObjectURL(file)))
    setDirty(true)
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
    if ((form.latitude && !form.longitude) || (!form.latitude && form.longitude)) {
      next.latitude = 'Latitud y longitud deben informarse juntas.'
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

      setDirty(false)
      navigate('/infraestructura/nodos', { replace: true, state: { toast: `Nodo ${saved.code} guardado.` } })
    } catch (caught) {
      setFormError(caught instanceof ApiError ? caught.message : 'No se pudo guardar el nodo.')
    } finally {
      setSaving(false)
    }
  }

  function cancel() {
    if (dirty && !window.confirm('Hay cambios sin guardar. ¿Desea salir?')) return
    navigate('/infraestructura/nodos')
  }

  const title = useMemo(() => (editing ? 'Editar nodo' : 'Registrar nuevo nodo'), [editing])

  if (!canManage) {
    return (
      <Workspace title={title}>
        <p className="rounded-2xl border border-line bg-white p-6 text-sm text-muted">No tiene permiso para administrar nodos.</p>
      </Workspace>
    )
  }

  return (
    <Workspace title={title}>
      <div className="nf-page">
        <div className="nf-heading">
          <div>
            <div className="eyebrow">Operación de red · Infraestructura</div>
            <h1>{title}</h1>
            <p className="lead">Registra la identificación, ubicación física y datos operativos del punto de red.</p>
          </div>
          <div className="nf-head-actions">
            <button type="button" className="nf-btn" onClick={cancel} disabled={saving}>
              Cancelar
            </button>
            <button type="button" className="nf-btn primary" onClick={() => void save()} disabled={saving || loading}>
              {saving ? 'Guardando…' : 'Guardar nodo'}
            </button>
          </div>
        </div>

        {formError ? <div className="nf-form-error">{formError}</div> : null}
        {loading ? <div className="nf-hint">Cargando ficha…</div> : null}

        <section className="nf-card">
          <div className="nf-cardhead">
            <div className="nf-headleft">
              <div className="nf-section-icon">01</div>
              <div>
                <h2>Identificación del nodo</h2>
                <p>Datos esenciales para identificar y clasificar el punto de infraestructura.</p>
              </div>
            </div>
          </div>
          <div className="nf-cardbody">
            <div className="nf-formgrid">
              <div className="nf-field s4">
                <label>Código del nodo</label>
                <input className="nf-control auto" value={codePreview} readOnly />
                <div className="nf-hint">El sistema genera el código al guardar.</div>
              </div>
              <div className="nf-field s5">
                <label>
                  Nombre del nodo <span className="nf-req">*</span>
                </label>
                <input className="nf-control" value={form.name} onChange={(e) => patch('name', e.target.value)} placeholder="Ej. Nodo Concepción" />
                {errors.name ? <div className="nf-error">{errors.name}</div> : null}
              </div>
              <div className="nf-field s3">
                <label>
                  Tipo de nodo <span className="nf-req">*</span>
                </label>
                <select className="nf-control" value={form.nodeType} onChange={(e) => patch('nodeType', e.target.value)}>
                  <option value="PRIMARY">Principal</option>
                  <option value="DISTRIBUTION">Distribución</option>
                  <option value="ACCESS">Acceso</option>
                </select>
              </div>
              <div className="nf-field s4">
                <label>
                  Empresa responsable <span className="nf-req">*</span>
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
                <label>Estado inicial</label>
                <select className="nf-control" value={form.operationalStatus} onChange={(e) => patch('operationalStatus', e.target.value)}>
                  <option value="IMPLEMENTING">En implementación</option>
                  <option value="ACTIVE">Operativo</option>
                  <option value="WARNING">Alerta</option>
                  <option value="INACTIVE">Inactivo</option>
                </select>
              </div>
              <div className="nf-field s4">
                <label>Descripción breve</label>
                <input className="nf-control" value={form.description} onChange={(e) => patch('description', e.target.value)} placeholder="Función del nodo (opcional)" />
              </div>
            </div>
          </div>
        </section>

        <section className="nf-card">
          <div className="nf-cardhead">
            <div className="nf-headleft">
              <div className="nf-section-icon">02</div>
              <div>
                <h2>Ubicación del nodo</h2>
                <p>Completa la ubicación administrativa y busca una sola vez la dirección para posicionar el nodo en el mapa.</p>
              </div>
            </div>
            <span className="eyebrow">Georreferenciación</span>
          </div>
          <div className="nf-cardbody">
            <div className="nf-formgrid" style={{ marginBottom: 14 }}>
              <div className="nf-field s3">
                <label>
                  Departamento <span className="nf-req">*</span>
                </label>
                <input className="nf-control" list="nf-departments" value={form.department} onChange={(e) => patch('department', e.target.value)} placeholder="Ej. Junín" />
                <datalist id="nf-departments">
                  {['Junín', 'Huánuco', 'Huancavelica', 'Lima', 'Pasco'].map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
                {errors.department ? <div className="nf-error">{errors.department}</div> : null}
              </div>
              <div className="nf-field s3">
                <label>
                  Provincia <span className="nf-req">*</span>
                </label>
                <input className="nf-control" value={form.province} onChange={(e) => patch('province', e.target.value)} />
                {errors.province ? <div className="nf-error">{errors.province}</div> : null}
              </div>
              <div className="nf-field s3">
                <label>
                  Distrito / localidad <span className="nf-req">*</span>
                </label>
                <input className="nf-control" value={form.district} onChange={(e) => patch('district', e.target.value)} />
                {errors.district ? <div className="nf-error">{errors.district}</div> : null}
              </div>
              <div className="nf-field s3">
                <label>Referencia</label>
                <input className="nf-control" value={form.locationReference} onChange={(e) => patch('locationReference', e.target.value)} placeholder="Sector, anexo..." />
              </div>
            </div>

            <div className="nf-address-search">
              <div className="nf-field">
                <label>Dirección / referencia del predio</label>
                <input
                  ref={addressInputRef}
                  className="nf-control"
                  value={form.address}
                  onChange={(e) => patch('address', e.target.value)}
                  placeholder="Escribe una dirección, localidad o referencia"
                  autoComplete="off"
                />
                {errors.address ? <div className="nf-error">{errors.address}</div> : null}
              </div>
              <button type="button" className="nf-btn primary nf-search-compact" onClick={() => void searchAddress()}>
                <span>⌕</span> Buscar dirección
              </button>
            </div>

            <div className={`nf-map-panel${mapExpanded ? ' expanded' : ''}`}>
              <div className="nf-map-heading">
                <div>
                  <b>Seleccionar ubicación en el mapa</b>
                  <small>También puedes navegar por el mapa y marcar directamente el punto exacto.</small>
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
                  {mapExpanded ? 'Reducir mapa' : 'Ampliar mapa'}
                </button>
              </div>
              <div className="nf-mapframe">
                <div ref={mapRef} className="nf-map-canvas" />
                {!mapsReady ? (
                  <div className="nf-map-overlay">
                    {mapsError || 'Cargando mapa…'}
                    {mapsError ? (
                      <>
                        <br />
                        Configure <code>VITE_GOOGLE_MAPS_API_KEY</code>.
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="nf-mapnote">
                <span>{mapStatus}</span>
                <span>El marcador se puede mover para ajustar el punto.</span>
              </div>
            </div>

            <div className="nf-coords">
              <div>
                <label>Latitud</label>
                <input className="nf-control auto" value={form.latitude} readOnly placeholder="Se completa automáticamente" />
              </div>
              <div>
                <label>Longitud</label>
                <input className="nf-control auto" value={form.longitude} readOnly placeholder="Se completa automáticamente" />
              </div>
            </div>
            {errors.latitude ? <div className="nf-error">{errors.latitude}</div> : null}
          </div>
        </section>

        <section className="nf-card">
          <div className="nf-cardhead">
            <div className="nf-headleft">
              <div className="nf-section-icon">03</div>
              <div>
                <h2>Responsable del predio y acuerdo</h2>
                <p>El responsable puede existir como cliente en H-ISP o registrarse como una persona externa.</p>
              </div>
            </div>
          </div>
          <div className="nf-cardbody">
            <div className="nf-person-lookup">
              <div className="nf-lookup-title">
                <div>
                  <b>Buscar responsable</b>
                  <small>Primero consulta los registros existentes en la base de datos.</small>
                </div>
                <span className="nf-lookup-tag">Base de datos H-ISP</span>
              </div>
              <div className="nf-inline">
                <input className="nf-control" value={personQuery} onChange={(e) => setPersonQuery(e.target.value)} placeholder="Buscar por DNI, RUC o nombre completo" />
                <button type="button" className="nf-btn primary" onClick={() => void searchPerson()}>
                  Buscar en H-ISP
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
                  Consultar RENIEC ↗
                </button>
              </div>
            </div>

            {reniecOpen ? (
              <div className="nf-reniec">
                <div className="nf-formgrid">
                  <div className="nf-field s3">
                    <label>Tipo de documento</label>
                    <select className="nf-control" value={form.landlordDocumentType} onChange={(e) => patch('landlordDocumentType', e.target.value)}>
                      <option value="DNI">DNI</option>
                      <option value="RUC">RUC</option>
                      <option value="CE">CE</option>
                      <option value="OTHER">Otro</option>
                    </select>
                  </div>
                  <div className="nf-field s5">
                    <label>Número de documento</label>
                    <input className="nf-control" value={form.landlordDocumentNumber} onChange={(e) => patch('landlordDocumentNumber', e.target.value)} />
                  </div>
                  <div className="nf-field s4" style={{ display: 'flex', alignItems: 'end' }}>
                    <button type="button" className="nf-btn" style={{ width: '100%', height: 38 }} onClick={() => void consultIdentity()} disabled={reniecBusy}>
                      {reniecBusy ? 'Consultando…' : 'Consultar datos ↗'}
                    </button>
                  </div>
                </div>
                <div className="nf-hint">La consulta se ejecuta en el backend mediante el proveedor autorizado (Factiliza/RENIEC-SUNAT).</div>
              </div>
            ) : null}

            <div className="nf-formgrid" style={{ marginTop: 14 }}>
              <div className="nf-field s5">
                <label>
                  Nombre completo / razón social <span className="nf-req">*</span>
                </label>
                <input className="nf-control" value={form.landlordName} onChange={(e) => patch('landlordName', e.target.value)} />
                {errors.landlordName ? <div className="nf-error">{errors.landlordName}</div> : null}
              </div>
              <div className="nf-field s3">
                <label>Documento</label>
                <select className="nf-control" value={form.landlordDocumentType} onChange={(e) => patch('landlordDocumentType', e.target.value)}>
                  <option value="DNI">DNI</option>
                  <option value="RUC">RUC</option>
                  <option value="CE">CE</option>
                  <option value="OTHER">Otro</option>
                </select>
              </div>
              <div className="nf-field s4">
                <label>Número de documento</label>
                <input className="nf-control" value={form.landlordDocumentNumber} onChange={(e) => patch('landlordDocumentNumber', e.target.value)} />
              </div>
              <div className="nf-field s4">
                <label>Teléfono de contacto</label>
                <input className="nf-control" value={form.landlordPhone} onChange={(e) => patch('landlordPhone', e.target.value)} placeholder="+51" />
              </div>
              <div className="nf-field s4">
                <label>Correo electrónico</label>
                <input className="nf-control" value={form.landlordEmail} onChange={(e) => patch('landlordEmail', e.target.value)} />
              </div>
              <div className="nf-field s4">
                <label>Condición del predio</label>
                <select className="nf-control" value={form.propertyCondition} onChange={(e) => patch('propertyCondition', e.target.value)}>
                  <option value="RENTED">Alquilado</option>
                  <option value="OWNED">Propio</option>
                  <option value="CEDED">Cedido</option>
                  <option value="AGREEMENT">Convenio</option>
                  <option value="OTHER">Otro</option>
                </select>
              </div>
              <div className="nf-field s4">
                <label>Modalidad de pago</label>
                <select className="nf-control" value={form.paymentModality} onChange={(e) => patch('paymentModality', e.target.value)}>
                  <option value="MONTH_END">Mes cumplido</option>
                  <option value="ADVANCE">Pago adelantado</option>
                  <option value="AGREEMENT">Según convenio</option>
                  <option value="NA">No aplica</option>
                </select>
              </div>
              <div className="nf-field s3">
                <label>Importe</label>
                <input className="nf-control" value={form.amount} onChange={(e) => patch('amount', e.target.value)} inputMode="decimal" placeholder="0.00" />
                {errors.amount ? <div className="nf-error">{errors.amount}</div> : null}
              </div>
              <div className="nf-field s2">
                <label>Moneda</label>
                <select className="nf-control" value={form.currency} onChange={(e) => patch('currency', e.target.value)}>
                  <option value="PEN">PEN</option>
                  <option value="USD">USD</option>
                </select>
              </div>
              <div className="nf-field s3">
                <label>Periodicidad</label>
                <select className="nf-control" value={form.periodicity} onChange={(e) => patch('periodicity', e.target.value)}>
                  <option value="MONTHLY">Mensual</option>
                  <option value="ONE_TIME">Único</option>
                  <option value="SEMIANNUAL">Semestral</option>
                  <option value="ANNUAL">Anual</option>
                </select>
              </div>
              <div className="nf-field s6">
                <label>Conceptos cubiertos</label>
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
                        {concept.label}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="nf-field s6">
                <label>Vigencia del acuerdo</label>
                <div className="nf-inline">
                  <input className="nf-control" type="date" value={form.agreementStartedOn} onChange={(e) => patch('agreementStartedOn', e.target.value)} aria-label="Fecha de inicio" />
                  <input className="nf-control" type="date" value={form.agreementEndedOn} onChange={(e) => patch('agreementEndedOn', e.target.value)} aria-label="Fecha de fin" />
                </div>
                {errors.agreementEndedOn ? <div className="nf-error">{errors.agreementEndedOn}</div> : null}
              </div>
              <div className="nf-field s12">
                <label>Observaciones del acuerdo</label>
                <input className="nf-control" value={form.agreementNotes} onChange={(e) => patch('agreementNotes', e.target.value)} placeholder="Condiciones adicionales relevantes (opcional)" />
              </div>
            </div>
          </div>
        </section>

        <section className="nf-card">
          <div className="nf-cardhead">
            <div className="nf-headleft">
              <div className="nf-section-icon">04</div>
              <div>
                <h2>Imágenes del nodo</h2>
                <p>Adjunta una fotografía principal y otras imágenes complementarias.</p>
              </div>
            </div>
            <span className="eyebrow">Opcional</span>
          </div>
          <div className="nf-cardbody">
            <div className="nf-image-grid">
              <div className="nf-image-upload">
                <div className="nf-upload-top">
                  <div className="nf-uploadicon">▧</div>
                  <div>
                    <b>Fotografía principal</b>
                    <p>Imagen de portada para la vista de bloques.</p>
                  </div>
                </div>
                <div className="nf-dropzone">
                  <span>Arrastra una imagen aquí o</span>
                  <label className="nf-btn">
                    Seleccionar archivo
                    <input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onMainFile(e.target.files)} />
                  </label>
                  <small>JPG, PNG o WEBP · Máx. 8 MB</small>
                </div>
                {mainPreview ? (
                  <div className="nf-preview">
                    <img className="nf-thumb" src={mainPreview} alt="Vista previa principal" />
                  </div>
                ) : null}
                {errors.mainImage ? <div className="nf-error">{errors.mainImage}</div> : null}
              </div>
              <div className="nf-image-upload">
                <div className="nf-upload-top">
                  <div className="nf-uploadicon">＋</div>
                  <div>
                    <b>Imágenes complementarias</b>
                    <p>Antenas, gabinetes, accesos y equipos.</p>
                  </div>
                </div>
                <div className="nf-dropzone">
                  <span>Agrega una o varias fotografías</span>
                  <label className="nf-btn">
                    Agregar imágenes
                    <input hidden type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => onExtraFiles(e.target.files)} />
                  </label>
                  <small>JPG, PNG o WEBP · Máx. 8 MB por archivo</small>
                </div>
                {extraPreviews.length ? (
                  <div className="nf-preview">
                    {extraPreviews.map((src) => (
                      <img key={src} className="nf-thumb" src={src} alt="Vista previa adicional" />
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          <div className="nf-footer">
            <small>
              Los campos marcados con <span className="nf-req">*</span> son obligatorios. <Link to="/infraestructura/nodos">Volver al directorio</Link>
            </small>
            <div className="nf-head-actions">
              <button type="button" className="nf-btn" onClick={cancel} disabled={saving}>
                Cancelar
              </button>
              <button type="button" className="nf-btn primary" onClick={() => void save()} disabled={saving || loading}>
                {saving ? 'Guardando…' : 'Guardar nodo'}
              </button>
            </div>
          </div>
        </section>
      </div>
    </Workspace>
  )
}
