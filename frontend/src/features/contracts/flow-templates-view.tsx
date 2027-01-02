import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useConfirmDialog } from '../../shared/confirm-dialog.tsx'
import {
  BlockIcon,
  ExpandPanelIcon,
  LibraryMarkIcon,
  PlusIcon,
  PreviewIcon,
  PublishIcon,
  SaveIcon,
  StageConfigIcon,
  UserIcon,
} from './flow-block-icons.tsx'
import {
  BLOCK_LIBRARY,
  RESPONSIBLE_OPTIONS,
  newId,
  type AdvanceRule,
  type BlockType,
  type FlowBlock,
  type FlowStage,
  type FlowTemplateCard,
  type FlowTemplateDetail,
} from './types.ts'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/dm-sans/700.css'
import '@fontsource/dm-sans/800.css'
import './flow-templates.css'
import { tx } from '../../shared/i18n/i18n.tsx'

const LIBRARY_GROUPS = [
  { key: 'Contenido', number: '01', tone: 'content' },
  { key: 'Control', number: '02', tone: 'control' },
  { key: 'Fase posterior', number: '03', tone: 'later' },
] as const

interface Props {
  canManage: boolean
  tabs: ReactNode
}

const ADVANCE_HELP: Record<AdvanceRule, string> = {
  ALL_REQUIREMENTS: 'La etapa avanza cuando se completan todos los ítems, preguntas, documentos y aprobaciones configuradas.',
  APPROVAL: 'La etapa queda pendiente hasta que una persona autorizada registre su aprobación.',
  OPTIONAL: 'Se permite avanzar completando únicamente los campos, preguntas y documentos obligatorios.',
}

function emptyBlock(type: BlockType): FlowBlock {
  const base = { id: newId(), blockType: type, title: BLOCK_LIBRARY.find((item) => item.type === type)?.name ?? type, position: 0, configuration: {} as Record<string, unknown> }
  if (type === 'CHECKLIST') base.configuration = { items: [{ id: newId(), label: '', required: true }], requireAll: true }
  if (type === 'FORM') base.configuration = { questions: [{ id: newId(), label: '', responseType: 'TEXT', required: true, options: [] }] }
  if (type === 'PERSONNEL' || type === 'APPROVAL') base.configuration = { people: [] }
  if (type === 'NOTIFICATION') base.configuration = { people: [], message: '', trigger: 'STAGE_COMPLETED' }
  if (type === 'DEADLINE') base.configuration = { startDate: '', endDate: '', duration: null, unit: 'BUSINESS_DAYS' }
  if (type === 'OBSERVATIONS') base.configuration = { requireObservation: false }
  if (type === 'FILE_UPLOAD') {
    base.configuration = {
      documents: [{ id: newId(), title: '', helpText: '', allowedExtensions: ['PDF'], required: true }],
    }
  }
  if (type === 'INSTRUCTIONS' || type === 'DESCRIPTION') base.configuration = { content: '' }
  return base
}

function orderBlocks(blocks: FlowBlock[]) {
  return [...blocks]
    .sort((a, b) => a.position - b.position)
    .map((block, index) => ({ ...block, position: index }))
}

function blockMeta(type: BlockType) {
  return BLOCK_LIBRARY.find((item) => item.type === type)
}

function emptyStage(position: number): FlowStage {
  return {
    id: newId(),
    name: 'Nueva etapa',
    description: '',
    defaultResponsibleRole: 'Por asignar',
    position,
    advanceRule: 'ALL_REQUIREMENTS',
    approvalMode: null,
    publishedStatus: 'DRAFT',
    blocks: [],
  }
}

function statusLabel(status: string) {
  if (status === 'PUBLISHED')
  return 'PUBLICADO'
  if (status === 'DRAFT')
  return 'BORRADOR'
  if (status === 'ARCHIVED')
  return 'ARCHIVADO'
  return status
}

function relativeUpdate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
  return tx('Actualizado')
  const startToday = new Date()
  startToday.setHours(0, 0, 0, 0)
  const startThat = new Date(date)
  startThat.setHours(0, 0, 0, 0)
  const days = Math.round((startToday.getTime() - startThat.getTime()) / 86400000)
  if (days <= 0)
  return tx('Actualizado hoy')
  if (days === 1)
  return tx('Ayer')
  if (days < 7)
  return tx('Editado recientemente')
  return date.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })
}

function stageRole(index: number, total: number) {
  if (total === 1 || index === 0)
  return tx('Inicio del proceso')
  if (index === total - 1)
  return tx('Cierre de etapa')
  return tx('Etapa intermedia')
}

function employeeHitName(row: { fullName?: string; firstName?: string; lastName?: string; paternalSurname?: string; maternalSurname?: string }) {
  if (row.fullName?.trim())
  return row.fullName.trim()
  const last = row.lastName || [row.paternalSurname, row.maternalSurname].filter(Boolean).join(' ')
  return `${row.firstName ?? ''} ${last}`.trim() || 'Personal'
}

function deadlineDuration(startDate: string, endDate: string, unit: string) {
  if (!startDate || !endDate)
  return null
  const start = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start)
  return null
  const calendarDays = Math.round((end.getTime() - start.getTime()) / 86400000)
  if (unit === 'HOURS')
  return calendarDays * 24
  if (unit === 'WEEKS')
  return Math.max(1, Math.ceil((calendarDays + 1) / 7))
  if (unit === 'BUSINESS_DAYS') {
    let count = 0
    const cursor = new Date(start)
    while (cursor <= end) {
      const day = cursor.getDay()
      if (day !== 0 && day !== 6) count += 1
      cursor.setDate(cursor.getDate() + 1)
    }
    return count
  }
  return calendarDays + 1
}

export function FlowTemplatesView({ canManage, tabs }: Props) {
  const { ask, dialog } = useConfirmDialog()
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [modalityFilter, setModalityFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [cards, setCards] = useState<FlowTemplateCard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [modal, setModal] = useState<'create' | 'edit' | null>(null)
  const [history, setHistory] = useState<Array<{ id: string; versionNumber: number; status: string; stagesCount: number; createdAt: string; publishedAt: string | null }> | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [meta, setMeta] = useState({ name: '', description: '' })
  const [renaming, setRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [renameSaved, setRenameSaved] = useState(false)
  const renameRef = useRef<HTMLInputElement | null>(null)
  const renameLock = useRef(false)
  const renameCancel = useRef(false)
  const [builder, setBuilder] = useState<FlowTemplateDetail | null>(null)
  const [stages, setStages] = useState<FlowStage[]>([])
  const [dirty, setDirty] = useState(false)
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null)
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null)
  const [draftStage, setDraftStage] = useState<FlowStage | null>(null)
  const [zoom, setZoom] = useState(100)
  const [saving, setSaving] = useState(false)
  const [stageSaving, setStageSaving] = useState(false)
  const [stageSaved, setStageSaved] = useState(false)
  const [preview, setPreview] = useState(false)
  const [propsCollapsed, setPropsCollapsed] = useState(false)
  const [exitConfirm, setExitConfirm] = useState(false)
  const [exitSaving, setExitSaving] = useState(false)
  const [personQuery, setPersonQuery] = useState('')
  const [personHits, setPersonHits] = useState<Array<{ id: string; name: string; area?: string | null }>>([])
  const exitLock = useRef(false)

  async function reload() {
    setError(null)
    setLoading(true)
    try {
      const body = await apiClient.getJson('/api/v1/flow-templates')
      setCards(Array.isArray(body) ? (body as FlowTemplateCard[]) : [])
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudieron cargar las plantillas.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void
  reload()
  }, [])

  const modalities = useMemo(
    () => [...new Set(cards.map((card) => card.flowTypeLabel).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    [cards],
  )

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return cards.filter((card) => {
      const haystack = `${card.name} ${card.description ?? ''} ${card.flowTypeLabel}`.toLowerCase()
      const matchesQuery = !term || haystack.includes(term)
      const matchesStatus = statusFilter === 'all'
        || (statusFilter === 'published' && card.status === 'PUBLISHED')
        || (statusFilter === 'draft' && card.status === 'DRAFT')
        || (statusFilter !== 'published' && statusFilter !== 'draft' && card.status === statusFilter)
      const matchesModality = modalityFilter === 'all' || card.flowTypeLabel === modalityFilter
      return matchesQuery && matchesStatus && matchesModality
    })
  }, [cards, q, statusFilter, modalityFilter])

  const pageSize = 9
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize)

  useEffect(() => {
    setPage(1)
  }, [q, statusFilter, modalityFilter])

  useEffect(() => {
    if (page > pageCount) setPage(pageCount)
  }, [page, pageCount])

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (!(event.target as HTMLElement | null)?.closest('.ftl-actions')) setMenuId(null)
    }
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') setMenuId(null)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  async function openBuilder(id: string) {
    setError(null)
    try {
      const body = await apiClient.getJson(`/api/v1/flow-templates/${id}`)
      const detail = body as FlowTemplateDetail
      setBuilder(detail)
      setStages(detail.editableVersion.stages)
      setDirty(false)
      setSelectedStageId(null)
      setEditingBlockId(null)
      setDraftStage(null)
      setPropsCollapsed(false)
      setExitConfirm(false)
      setPersonQuery('')
      setPersonHits([])
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo abrir el constructor.'))
    }
  }

  function openCreate() {
    setEditingId(null)
    setMeta({ name: '', description: '' })
    setModal('create')
  }

  async function openHistory(id: string) {
    setMenuId(null)
    setError(null)
    try {
      const body = await apiClient.getJson(`/api/v1/flow-templates/${id}/versions`)
      setHistory(Array.isArray(body) ? body as Array<{ id: string; versionNumber: number; status: string; stagesCount: number; createdAt: string; publishedAt: string | null }> : [])
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo consultar el historial de versiones.'))
    }
  }

  function startRename() {
    if (!builder || !canManage) return
    setRenameValue(builder.name)
    setRenaming(true)
    window.setTimeout(() => renameRef.current?.focus(), 0)
  }

  async function persistRename() {
    if (!builder || renameLock.current) return
    const name = renameValue.trim()
    if (!name) {
      setError(tx('El nombre del flujo es obligatorio.'))
      return
    }
    if (name === builder.name) {
      setRenaming(false)
      return
    }
    renameLock.current = true
    try {
      await apiClient.patchJson(`/api/v1/flow-templates/${builder.id}`, { name })
      setBuilder({ ...builder, name })
      setRenaming(false)
      setRenameSaved(true)
      window.setTimeout(() => setRenameSaved(false), 1800)
      setError(null)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo actualizar el nombre.'))
    } finally {
      renameLock.current = false
    }
  }

  function onRenameKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      void
  persistRename()
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      renameCancel.current = true
      setRenaming(false)
      setRenameValue(builder?.name ?? '')
    }
  }

  async function saveMeta(event: FormEvent) {
    event.preventDefault()
    if (!meta.name.trim()) {
      setError(tx('El nombre del flujo es obligatorio.'))
      return
    }
    setSaving(true)
    try {
      if (modal === 'create') {
        const body = await apiClient.postJson('/api/v1/flow-templates', { name: meta.name, description: meta.description })
        setModal(null)
        await reload()
        const detail = body as FlowTemplateDetail
        setBuilder(detail)
        setStages(detail.editableVersion.stages)
        setDirty(false)
      } else if (editingId) {
        await apiClient.patchJson(`/api/v1/flow-templates/${editingId}`, meta)
        setModal(null)
        await reload()
        if (builder?.id === editingId)
  await openBuilder(editingId)
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar la plantilla.'))
    } finally {
      setSaving(false)
    }
  }

  async function duplicate(id: string) {
    setMenuId(null)
    try {
      const body = await apiClient.postJson(`/api/v1/flow-templates/${id}/duplicate`, {})
      await reload()
      const detail = body as FlowTemplateDetail
      setBuilder(detail)
      setStages(detail.editableVersion.stages)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo duplicar.'))
    }
  }

  async function remove(id: string) {
    setMenuId(null)
    if (!(await ask({ title: tx('Eliminar plantilla'), body: tx('Se eliminará esta plantilla de la biblioteca y se conservará el histórico.'), confirmLabel: tx('Eliminar'), tone: 'danger' }))) return
    try {
      await apiClient.deleteJson(`/api/v1/flow-templates/${id}`)
      if (builder?.id === id) setBuilder(null)
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo archivar.'))
    }
  }

  function closeBuilder() {
    setBuilder(null)
    setStages([])
    setDirty(false)
    setSelectedStageId(null)
    setEditingBlockId(null)
    setDraftStage(null)
    setPropsCollapsed(false)
    setExitConfirm(false)
    setPreview(false)
    setPersonQuery('')
    setPersonHits([])
    void
  reload()
  }

  function requestLeave() {
    if (exitSaving) return
    if (!dirty) {
      closeBuilder()
      return
    }
    setExitConfirm(true)
  }

  async function saveAndLeave() {
    if (!builder || exitLock.current) return
    exitLock.current = true
    setExitSaving(true)
    setError(null)
    try {
      const nextStages = draftStage
        ? stages.map((stage) => (stage.id === draftStage.id ? { ...draftStage, blocks: orderBlocks(draftStage.blocks) } : stage))
        : stages
      const saved = await persistStages(nextStages, selectedStageId, editingBlockId)
      if (!saved) {
        throw new Error(tx('No se pudo guardar el borrador.'))
      }
      closeBuilder()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar el borrador.'))
    } finally {
      exitLock.current = false
      setExitSaving(false)
    }
  }

  function insertStage(at: number) {
    const stage = emptyStage(at)
    setStages((current) => {
      const next = [...current]
      next.splice(at, 0, stage)
      return next.map((item, index) => ({ ...item, position: index }))
    })
    setSelectedStageId(stage.id)
    setEditingBlockId(null)
    setDraftStage({ ...stage })
    setPropsCollapsed(false)
    setDirty(true)
  }

  function commitDraft(next: FlowStage) {
    const normalized = { ...next, blocks: orderBlocks(next.blocks) }
    setDraftStage(normalized)
    setStages((current) => current.map((stage) => (stage.id === normalized.id ? normalized : stage)))
    setDirty(true)
    setStageSaved(false)
  }

  function addBlock(type: BlockType) {
    if (!draftStage) {
      setError(tx('Selecciona o crea una etapa antes de agregar un bloque.'))
      return
    }
    const ordered = orderBlocks(draftStage.blocks)
    const block = { ...emptyBlock(type), position: ordered.length }
    commitDraft({ ...draftStage, blocks: [...ordered, block] })
    setEditingBlockId(block.id)
    setPropsCollapsed(false)
    setPersonQuery('')
    setPersonHits([])
  }

  function validateStage(stage: FlowStage) {
    if (!stage.name.trim()) {
      setError(tx('El nombre de la etapa es obligatorio.'))
      return false
    }
    if (stage.advanceRule === 'APPROVAL') {
      const approval = stage.blocks.find((block) => block.blockType === 'APPROVAL')
      const people = Array.isArray((approval?.configuration as { people?: unknown[] })?.people)
        ? (approval?.configuration as { people: unknown[] }).people
        : []
      if (!approval || people.length === 0) {
        setError(tx('La regla de aprobación exige al menos un aprobador.'))
        return false
      }
    }
    return true
  }

  async function persistStages(nextStages: FlowStage[], selectedId: string | null, blockId: string | null) {
    if (!builder)
  return false
    const body = await apiClient.postJson(`/api/v1/flow-templates/${builder.id}/draft`, {
      stages: nextStages.map((stage, index) => ({
        ...stage,
        position: index,
        blocks: orderBlocks(stage.blocks).map((block, blockIndex) => ({ ...block, position: blockIndex })),
      })),
    })
    const detail = body as FlowTemplateDetail
    setBuilder(detail)
    setStages(detail.editableVersion.stages)
    setDirty(false)
    if (selectedId) {
      const source = nextStages.find((item) => item.id === selectedId)
      const refreshed = detail.editableVersion.stages.find((stage) => stage.id === selectedId)
        ?? detail.editableVersion.stages.find((stage) => stage.position === source?.position)
      if (refreshed) {
        setSelectedStageId(refreshed.id)
        setDraftStage({ ...refreshed, blocks: refreshed.blocks.map((block) => ({ ...block })) })
        const previous = source?.blocks.find((block) => block.id === blockId)
        const rematched = previous
          ? refreshed.blocks.find((block) => block.id === previous.id)
            ?? refreshed.blocks.find((block) => block.blockType === previous.blockType && block.position === previous.position)
          : null
        setEditingBlockId(rematched?.id ?? null)
      }
    } else {
      setEditingBlockId(null)
    }
    return true
  }

  function stagesForSave() {
    return draftStage
      ? stages.map((stage) => (stage.id === draftStage.id ? { ...draftStage, blocks: orderBlocks(draftStage.blocks) } : stage))
      : stages
  }

  async function saveDraft() {
    if (!builder) return false
    setSaving(true)
    setError(null)
    try {
      await persistStages(stagesForSave(), selectedStageId, editingBlockId)
      return true
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar el borrador.'))
      return false
    } finally {
      setSaving(false)
    }
  }

  async function saveStageChanges() {
    if (!draftStage || !builder) return
    if (!validateStage(draftStage)) return
    const nextStages = stages.map((stage) => (stage.id === draftStage.id ? { ...draftStage, blocks: orderBlocks(draftStage.blocks) } : stage))
    setStageSaving(true)
    setError(null)
    try {
      await persistStages(nextStages, draftStage.id, editingBlockId)
      setStageSaved(true)
      window.setTimeout(() => setStageSaved(false), 1800)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo guardar la etapa.'))
    } finally {
      setStageSaving(false)
    }
  }

  async function publish() {
    if (!builder) return
    if (dirty) {
      const saved = await saveDraft()
      if (!saved) return
    }
    setSaving(true)
    try {
      const body = await apiClient.postJson(`/api/v1/flow-templates/${builder.id}/publish`, {})
      const detail = body as FlowTemplateDetail
      setBuilder(detail)
      setStages(detail.editableVersion.stages)
      setDirty(false)
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo publicar.'))
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    if (!exitConfirm) return
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape' && !exitSaving) setExitConfirm(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [exitConfirm, exitSaving])

  useEffect(() => {
    if (!personQuery.trim()) {
      setPersonHits([])
      return
    }
    const timer = window.setTimeout(() => {
      void
  apiClient
        .getJson(`/api/v1/employees?q=${encodeURIComponent(personQuery)}&page=1&pageSize=8`)
        .then((body) => {
          const items = Array.isArray(body)
            ? body
            : Array.isArray((body as { items?: unknown }).items)
              ? (body as { items: unknown[] }).items
              : []
          setPersonHits(
            items
              .map((item) => {
                const row = item as {
                  id?: string
                  fullName?: string
                  firstName?: string
                  lastName?: string
                  paternalSurname?: string
                  maternalSurname?: string
                  area?: { name?: string } | null
                  areaName?: string | null
                  department?: string | null
                }
                if (!row.id) return null
                return {
                  id: row.id,
                  name: employeeHitName(row),
                  area: row.area?.name ?? row.areaName ?? row.department ?? null,
                }
              })
              .filter(Boolean) as Array<{ id: string; name: string; area?: string | null }>,
          )
        })
        .catch(() => setPersonHits([]))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [personQuery])

  const stageBlocks = draftStage ? orderBlocks(draftStage.blocks) : []

  if (builder) {
    return (
      <div>
        <div className="fb-head">
          <div className="fb-title">
            <button type="button" className="ctr-btn" onClick={requestLeave}>{tx('← Todas las plantillas')}</button>
            <span className="fb-name">
              {renaming ? (
                <input
                  ref={renameRef}
                  value={renameValue}
                  aria-label={tx('Nombre del flujo')}
                  onChange={(event) => setRenameValue(event.target.value)}
                  onBlur={() => {
                    if (renameCancel.current) {
                      renameCancel.current = false
                      return
                    }
                    void
  persistRename()
                  }}
                  onKeyDown={onRenameKey}
                />
              ) : (
                <strong onDoubleClick={startRename} title={canManage ? tx('Doble clic para editar el nombre') : undefined}>{builder.name}</strong>
              )}
              {renameSaved ? <span className="fb-name-ok">{tx('Nombre actualizado')}</span> : null}
            </span>
            <p>
              {builder.flowTypeLabel} · {builder.status === 'PUBLISHED' ? tx('Publicado v{v0}', { v0: builder.currentVersion }) : tx('Borrador')}
              {dirty ? tx(' · Cambios sin guardar') : ''}
            </p>
          </div>
          <div className="fb-actions">
            <button
              type="button"
              className="fb-icon-btn is-save"
              disabled={saving}
              title={tx('Guardar borrador')}
              aria-label={tx('Guardar borrador')}
              onClick={() => void
  saveDraft()}
            >
              <SaveIcon />
            </button>
            <button
              type="button"
              className="fb-icon-btn is-preview"
              title={tx('Vista previa')}
              aria-label={tx('Vista previa')}
              onClick={() => setPreview(true)}
            >
              <PreviewIcon />
            </button>
            {canManage ? (
              <button type="button" className="ctr-btn primary fb-publish-btn" disabled={saving} onClick={() => void
  publish()}>
                <PublishIcon />
                {tx('Validar y publicar')}
              </button>
            ) : null}
          </div>
        </div>
        {error ? <p className="my-2 text-sm text-red-600">{error}</p> : null}
        <div className={`fb-grid ${propsCollapsed ? 'is-props-collapsed' : ''}`}>
          <aside className="fb-library">
            <div className="fb-library-title">
              <div className="fb-library-mark"><LibraryMarkIcon /></div>
              <div>
                <h3>{tx('Biblioteca de bloques')}</h3>
                <span>{tx('ELEMENTOS DEL FLUJO')}</span>
              </div>
            </div>
            <p className="fb-library-intro">{tx('Organiza cada etapa con los elementos que necesita tu proceso.')}</p>
            <button type="button" className="fb-lib-card is-stage" onClick={() => insertStage(stages.length)}>
              <span className="fb-lib-ico"><PlusIcon /></span>
              <span className="fb-lib-copy"><b>{tx('Crear etapa')}</b><small>{tx('Agregar un nuevo paso')}</small></span>
              <span className="fb-lib-arrow">＋</span>
            </button>
            {LIBRARY_GROUPS.map((group) => (
              <div key={group.key}>
                <div className={`fb-library-group is-${group.tone}`}>
                  <span className="fb-group-symbol">{group.number}</span>
                  <span>{group.key.toUpperCase()}</span>
                  <i />
                </div>
                {BLOCK_LIBRARY.filter((item) => item.group === group.key).map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    className={`fb-lib-card ${item.type === 'FILE_UPLOAD' ? 'is-upload' : ''}`}
                    onClick={() => addBlock(item.type)}
                  >
                    <span className={`fb-lib-ico fb-tone-${item.tone}`}><BlockIcon type={item.type} /></span>
                    <span className="fb-lib-copy"><b>{tx(item.name)}</b><small>{tx(item.hint)}</small></span>
                    <span className="fb-lib-arrow">›</span>
                  </button>
                ))}
              </div>
            ))}
          </aside>

          <div className="fb-canvas-wrap">
            <div className="fb-canvas-top">
              <div>
                <strong>{tx('Lienzo del flujo')}</strong>
                <small>{tx('Secuencia de etapas de arriba hacia abajo')}</small>
              </div>
              <div className="fb-canvas-tools">
                <div className="fb-zoom">
                  <button type="button" onClick={() => setZoom((value) => Math.max(70, value - 10))}>−</button>
                  <span>{zoom}%</span>
                  <button type="button" onClick={() => setZoom((value) => Math.min(130, value + 10))}>＋</button>
                  <button type="button" onClick={() => setZoom(100)}>{tx('Ajustar')}</button>
                </div>
                {propsCollapsed ? (
                  <button
                    type="button"
                    className="fb-props-expand"
                    title={tx('Configurar etapa')}
                    aria-label={tx('Expandir panel de configuración')}
                    onClick={() => setPropsCollapsed(false)}
                  >
                    <ExpandPanelIcon />
                  </button>
                ) : null}
              </div>
            </div>
            <div className="fb-canvas" style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}>
              <div className="fb-start">{tx('INICIO DEL PROCESO')}</div>
              <div className="fb-line" />
              {stages.length === 0 ? (
                <div className="text-center text-[11px] text-[#8494a1] py-10">{tx('Sin etapas. Agrega la primera desde la biblioteca o el botón inferior.')}</div>
              ) : null}
              {stages.map((stage, index) => (
                <div key={stage.id}>
                  {index > 0 ? (
                    <button type="button" className="fb-insert" onClick={() => insertStage(index)}>{tx('＋ Insertar etapa aquí')}</button>
                  ) : null}
                  <article
                    className={`fb-stage ${selectedStageId === stage.id ? 'selected' : ''}`}
                    onClick={() => {
                      if (draftStage && draftStage.id !== stage.id) {
                        setStages((current) => current.map((item) => (item.id === draftStage.id ? { ...draftStage, blocks: orderBlocks(draftStage.blocks) } : item)))
                      }
                      const source = draftStage && draftStage.id === stage.id ? draftStage : stage
                      setSelectedStageId(stage.id)
                      setEditingBlockId(null)
                      setDraftStage({ ...source, blocks: source.blocks.map((block) => ({ ...block })) })
                      setPropsCollapsed(false)
                      setStageSaved(false)
                    }}
                  >
                    <div className="fb-stage-top">
                      <span className="fb-stage-number">{String(index + 1).padStart(2, '0')}</span>
                      <div>
                        <div className="fb-stage-name">{stage.name}</div>
                        <div className="fb-stage-sub">
                          {stage.defaultResponsibleRole || tx('Por asignar')}
                          {stage.blocks.some((block) => block.blockType === 'DEADLINE') ? tx(' · Con plazo') : ''}
                        </div>
                      </div>
                      <div className="fb-stage-tools">
                        <span className={`fb-stage-pub ${stage.publishedStatus === 'PUBLISHED' ? 'is-published' : ''}`}>
                          {stage.publishedStatus === 'PUBLISHED' ? tx('Publicado') : tx('Borrador')}
                        </span>
                        <span className="fb-stage-count">{stage.blocks.length} bloques</span>
                        <button
                          type="button"
                          className="ctr-btn"
                          onClick={(event) => {
                            event.stopPropagation()
                            void (async () => {
                              const next = await ask({ title: tx('Eliminar paso'), body: tx('¿Eliminar este paso?'), confirmLabel: tx('Eliminar'), tone: 'danger', record: stage.name })
                              if (!next) return
                              setStages((current) => current.filter((item) => item.id !== stage.id).map((item, pos) => ({ ...item, position: pos })))
                              if (selectedStageId === stage.id) {
                                setSelectedStageId(null)
                                setEditingBlockId(null)
                                setDraftStage(null)
                              }
                              setDirty(true)
                            })()
                          }}
                        >
                          ⋮
                        </button>
                      </div>
                    </div>
                    {stage.blocks.length > 0 ? (
                      <div className="fb-stage-blocks">
                        {orderBlocks(stage.blocks).map((block) => (
                          <button
                            type="button"
                            className={`fb-mini ${editingBlockId === block.id ? 'is-selected' : ''}`}
                            key={block.id}
                            onClick={(event) => {
                              event.stopPropagation()
                              if (draftStage && draftStage.id !== stage.id) {
                                setStages((current) => current.map((item) => (item.id === draftStage.id ? { ...draftStage, blocks: orderBlocks(draftStage.blocks) } : item)))
                              }
                              const source = draftStage && draftStage.id === stage.id ? draftStage : stage
                              setSelectedStageId(stage.id)
                              setEditingBlockId(block.id)
                              setDraftStage({ ...source, blocks: source.blocks.map((item) => ({ ...item })) })
                              setPropsCollapsed(false)
                              setStageSaved(false)
                              setPersonQuery('')
                              setPersonHits([])
                            }}
                          >
                            {tx(blockMeta(block.blockType)?.name ?? block.blockType)}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </article>
                  <div className="fb-line" />
                </div>
              ))}
              <button type="button" className="fb-add" onClick={() => insertStage(stages.length)}>{tx('＋ Agregar etapa')}</button>
              <div className="fb-end">{tx('FIN DEL PROCESO')}</div>
            </div>

          </div>

          <aside className="fb-props" aria-hidden={propsCollapsed}>
            <div className="fb-props-head">
              <div className="fb-inspect-title">
                <span className="fb-inspect-icon"><StageConfigIcon /></span>
                <div>
                  <h3>{tx('Configurar etapa')}</h3>
                  <p>
                    {draftStage
                      ? tx('Etapa {v0}', { v0: String((stages.findIndex((item) => item.id === draftStage.id) + 1) || 1).padStart(2, '0') })
                      : tx('Selecciona una etapa del lienzo')}
                  </p>
                </div>
              </div>
              <div className="fb-props-head-actions">
                <button
                  type="button"
                  className="fb-props-save"
                  title={tx('Guardar cambios')}
                  aria-label={tx('Guardar cambios')}
                  disabled={!canManage || stageSaving || !draftStage}
                  onClick={() => void
  saveStageChanges()}
                >
                  <SaveIcon />
                </button>
                <button
                  type="button"
                  className="fb-props-close"
                  title={tx('Contraer panel')}
                  aria-label={tx('Contraer panel')}
                  onClick={() => setPropsCollapsed(true)}
                >
                  ×
                </button>
              </div>
            </div>
            {draftStage ? (
              <div className="fb-props-body">
                <section className="fb-inspector-section">
                  <div className="fb-section-title">
                    <span className="fb-step">01</span>
                    <div><b>{tx('Datos de la etapa')}</b><small>{tx('Define la información principal del paso')}</small></div>
                  </div>
                      <div className="ctr-field">
                        <label>{tx('Nombre de la etapa')} <em>*</em></label>
                        <input
                          value={draftStage.name}
                          placeholder={tx('Ej. Revisión de documentos')}
                          onChange={(event) => commitDraft({ ...draftStage, name: event.target.value })}
                        />
                      </div>
                      <div className="ctr-field">
                        <label>{tx('Responsable predeterminado')}</label>
                        <div className="fb-select-wrap">
                          <span className="fb-field-icon"><UserIcon /></span>
                          <select
                            value={draftStage.defaultResponsibleRole ?? tx('Por asignar')}
                            onChange={(event) => commitDraft({ ...draftStage, defaultResponsibleRole: event.target.value })}
                          >
                            {RESPONSIBLE_OPTIONS.map((option) => <option key={option} value={option}>{tx(option)}</option>)}
                          </select>
                        </div>
                      </div>
                      <div className="ctr-field">
                        <label>{tx('Objetivo de la etapa')}</label>
                        <textarea
                          rows={3}
                          value={draftStage.description ?? ''}
                          placeholder={tx('Describe qué se debe conseguir en esta etapa...')}
                          onChange={(event) => commitDraft({ ...draftStage, description: event.target.value })}
                        />
                        <small className="fb-field-help">{tx('Indica brevemente el resultado esperado.')}</small>
                      </div>
                      <div className="flex gap-2 mt-2">
                        <button
                          type="button"
                          className="ctr-btn soft"
                          onClick={() => commitDraft({
                            ...draftStage,
                            publishedStatus: draftStage.publishedStatus === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED',
                          })}
                        >
                          {draftStage.publishedStatus === 'PUBLISHED' ? tx('Retirar publicación') : tx('Publicar paso')}
                        </button>
                      </div>
                      {stageSaved ? <p className="fb-save-ok">{tx('Cambios guardados')}</p> : null}
                    </section>

                {stageBlocks.map((block, index) => {
                  const meta = blockMeta(block.blockType)
                  const editing = editingBlockId === block.id
                  return (
                    <section className={`fb-inspector-section ${editing ? 'is-editing' : ''}`} key={block.id}>
                      <div className="fb-section-title">
                        <span className="fb-step">{String(index + 2).padStart(2, '0')}</span>
                        <div>
                          <b>{tx(meta?.name ?? block.blockType)}</b>
                          <small>{tx(meta?.hint ?? 'Configuración de este bloque')}</small>
                        </div>
                      </div>
                      <div className="fb-block-actions">
                        <button
                          type="button"
                          className="ctr-btn"
                          onClick={() => {
                            setEditingBlockId(editing ? null : block.id)
                            setPersonQuery('')
                            setPersonHits([])
                          }}
                        >
                          {editing ? tx('Listo') : tx('Editar')}
                        </button>
                        <button
                          type="button"
                          className="fb-block-remove"
                          onClick={() => {
                            void (async () => {
                              const confirmed = await ask({
                                title: tx('Quitar bloque'),
                                body: tx('Se quitará este bloque de la etapa. Los demás bloques conservarán su configuración.'),
                                confirmLabel: tx('Quitar'),
                                tone: 'danger',
                              })
                              if (!confirmed) return
                              commitDraft({ ...draftStage, blocks: draftStage.blocks.filter((item) => item.id !== block.id) })
                              if (editingBlockId === block.id) setEditingBlockId(null)
                            })()
                          }}
                        >
                          {tx('Quitar')}
                        </button>
                      </div>
                      {editing ? (
                        <div className="fb-block-config is-selected">
                          <BlockEditor
                            block={block}
                            personQuery={personQuery}
                            personHits={personHits}
                            onPersonQuery={setPersonQuery}
                            onChange={(next) => commitDraft({
                              ...draftStage,
                              blocks: draftStage.blocks.map((item) => (item.id === block.id ? next : item)),
                            })}
                          />
                        </div>
                      ) : null}
                    </section>
                  )
                })}
              </div>
            ) : (
              <div className="fb-props-empty">{tx('Selecciona una etapa del lienzo para configurar sus datos y bloques.')}</div>
            )}
          </aside>
        </div>

        {exitConfirm ? (
          <div className="fb-exit" onClick={() => { if (!exitSaving) setExitConfirm(false) }}>
            <div
              className="fb-exit-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="fb-exit-title"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                className="fb-exit-close"
                aria-label={tx('Cerrar')}
                disabled={exitSaving}
                onClick={() => setExitConfirm(false)}
              >
                ×
              </button>
              <div className="fb-exit-icon"><SaveIcon /></div>
              <h3 id="fb-exit-title">{tx('Confirmar salida')}</h3>
              <p>{tx('¿Deseas salir del constructor?')}</p>
              <p>{tx('Los cambios realizados en este flujo se guardarán como borrador antes de regresar a la biblioteca de plantillas.')}</p>
              {error ? <p className="text-sm text-red-600">{error}</p> : null}
              <div className="fb-exit-actions">
                <button type="button" className="ctr-btn" disabled={exitSaving} onClick={() => setExitConfirm(false)}>
                  {tx('Continuar editando')}
                </button>
                <button type="button" className="ctr-btn primary" disabled={exitSaving} onClick={() => void
  saveAndLeave()}>
                  {exitSaving ? tx('Guardando…') : tx('Guardar y salir')}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {preview ? (
          <div className="fb-preview" onClick={() => setPreview(false)}>
            <div className="fb-preview-card" onClick={(event) => event.stopPropagation()}>
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-base font-bold text-[#1c394f] m-0">{tx('Vista previa ·')} {builder.name}</h3>
                  <p className="text-[10px] text-[#83919e] mt-1">{builder.flowTypeLabel}</p>
                </div>
                <button type="button" className="ctr-btn" onClick={() => setPreview(false)}>{tx('Cerrar')}</button>
              </div>
              <div className="fb-start">{tx('INICIO DEL PROCESO')}</div>
              {stages.map((stage, index) => (
                <div key={stage.id} className="my-3 border border-[#e2eaf0] rounded-xl p-3">
                  <strong className="text-[12px] text-[#29445a]">{String(index + 1).padStart(2, '0')}. {stage.name}</strong>
                  <p className="text-[10px] text-[#82919e] mt-1">{stage.defaultResponsibleRole} · {ADVANCE_HELP[stage.advanceRule]}</p>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {orderBlocks(stage.blocks).map((block) => (
                      <span className="fb-mini" key={block.id}>{tx(blockMeta(block.blockType)?.name ?? '')}</span>
                    ))}
                  </div>
                </div>
              ))}
              <div className="fb-end">{tx('FIN DEL PROCESO')}</div>
            </div>
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div>
      <div className="ctr-heading">
        <div className="ctr-heading-main">
          <div className="ctr-eyebrow">{tx('GESTIÓN CONTRACTUAL')}</div>
          <h1>{tx('Contratos')}</h1>
          <p>{tx('Consulta, registro y control de vigencia de contratos, adendas y órdenes de servicio.')}</p>
          {tabs}
        </div>
        {canManage ? (
          <div className="ctr-actions">
            <button type="button" className="ctr-btn primary" onClick={openCreate}>{tx('＋ Crear nuevo flujo')}</button>
          </div>
        ) : null}
      </div>

      <div className="ftl-section-head">
        <div>
          <div className="ftl-eyebrow">{tx('BIBLIOTECA DE TRABAJO')}</div>
          <h2>{tx('Plantillas contractuales')}</h2>
          <p>{tx('Selecciona una plantilla para entrar al constructor o crea un flujo nuevo.')}</p>
        </div>
        <span className="ftl-note"><span /> {tx('Versiones y estados sincronizados')}</span>
      </div>

      {error ? (
        <div className="ftl-state">
          <h3>{tx('No se pudieron cargar los flujos')}</h3>
          <p>{error}</p>
          <button type="button" className="ctr-btn" onClick={() => void
  reload()}>{tx('Reintentar')}</button>
        </div>
      ) : null}

      <section className="ftl-library">
        <div className="ftl-filters">
          <div className="ftl-search">
            <span>⌕</span>
            <input value={q} onChange={(event) => setQ(event.target.value)} placeholder={tx('Buscar por nombre, descripción o modalidad...')} aria-label={tx('Buscar plantillas')} />
            {q ? <button type="button" aria-label={tx('Limpiar búsqueda')} onClick={() => setQ('')}>×</button> : null}
          </div>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label={tx('Filtrar por estado')}>
            <option value="all">{tx('Todos los estados')}</option>
            <option value="published">{tx('Publicado')}</option>
            <option value="draft">{tx('Borrador')}</option>
          </select>
          <select value={modalityFilter} onChange={(event) => setModalityFilter(event.target.value)} aria-label={tx('Filtrar por modalidad')}>
            <option value="all">{tx('Todas las modalidades')}</option>
            {modalities.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <span className="ftl-count">{filtered.length} {filtered.length === 1 ? 'plantilla' : 'plantillas'}</span>
        </div>

        <div className="ftl-cards">
          {loading ? [0, 1, 2].map((item) => <div key={item} className="ftl-skel" aria-hidden="true" />) : null}
          {!loading && !error && cards.length === 0 ? (
            <div className="ftl-state">
              <h3>{tx('Aún no tienes flujos contractuales')}</h3>
              <p>{tx('Crea una plantilla para definir las etapas y condiciones de tus procesos.')}</p>
              {canManage ? <button type="button" className="ctr-btn primary" onClick={openCreate}>{tx('Crear nuevo flujo')}</button> : null}
            </div>
          ) : null}
          {!loading && !error && cards.length > 0 && filtered.length === 0 ? (
            <div className="ftl-state">
              <h3>{tx('No se encontraron flujos')}</h3>
              <p>{tx('Prueba con otro nombre o modifica los filtros.')}</p>
              <button type="button" className="ctr-btn" onClick={() => { setQ(''); setStatusFilter('all'); setModalityFilter('all') }}>{tx('Limpiar filtros')}</button>
            </div>
          ) : null}
          {!loading && !error ? paged.map((card, index) => {
            const published = card.status === 'PUBLISHED'
            const stages = card.stages ?? []
            const stageCount = card.stagesCount || stages.length
            return (
              <article className={`ftl-flow ${published ? 'is-published' : 'is-draft'}`} key={card.id} style={{ animationDelay: `${index * 80}ms` }}>
                <div className="ftl-cover">
                  <div className="ftl-grid" />
                  <div className="ftl-orbit ftl-orbit-a" />
                  <div className="ftl-orbit ftl-orbit-b" />
                  <div className="ftl-topline">
                    <span className="ftl-category">{tx('PLANTILLA CONTRACTUAL')}</span>
                    <span className={`ftl-status ${published ? '' : 'draft'}`}><i />{statusLabel(card.status)}</span>
                  </div>
                  <div className="ftl-cover-main">
                    <div className="ftl-symbol"><span>ƒ</span><b>FLOW</b></div>
                    <div className="ftl-ident">
                      <span className="ftl-kicker">{'PROCESO'}</span>
                      <strong>{card.flowTypeLabel}</strong>
                      <small>{published ? tx('Versión vigente · v{v0}', { v0: card.currentVersion }) : tx('Documento en edición · Sin publicar')}</small>
                    </div>
                  </div>
                  <div className="ftl-index">{String((page - 1) * pageSize + index + 1).padStart(2, '0')}</div>
                </div>
                <div className="ftl-content">
                  <div className="ftl-heading">
                    <div>
                      <h3 className="ftl-title">{card.name}</h3>
                      <p className="ftl-desc" title={card.description || tx('Sin descripción')}>{card.description || tx('Sin descripción')}</p>
                    </div>
                    <div className="ftl-actions">
                      <button type="button" className="ftl-dots" aria-label={tx('Más opciones de {v0}', { v0: card.name })} onClick={() => setMenuId(menuId === card.id ? null : card.id)}>⋯</button>
                      {menuId === card.id ? (
                        <div className="ftl-menu" role="menu">
                          <button type="button" role="menuitem" onClick={() => { setMenuId(null); void
  openBuilder(card.id) }}>{tx('Editar plantilla')}</button>
                          {canManage ? <button type="button" role="menuitem" onClick={() => void
  duplicate(card.id)}>{tx('Duplicar flujo')}</button> : null}
                          <button type="button" role="menuitem" onClick={() => void
  openHistory(card.id)}>{tx('Historial de versiones')}</button>
                          {canManage ? <button type="button" role="menuitem" onClick={() => void
  remove(card.id)}>{tx('Eliminar')}</button> : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="ftl-stages">
                    <div className="ftl-stages-head">
                      <span>{tx('SECUENCIA DEL FLUJO')}</span>
                      <span>{String(stageCount).padStart(2, '0')} {'ETAPAS'}</span>
                    </div>
                    {stages.length === 0 ? (
                      <div className="ftl-empty-stages">{tx('Sin etapas configuradas')}</div>
                    ) : (
                      <div className="ftl-track">
                        {stages.map((name, stageIndex) => (
                          <div key={`${card.id}-${stageIndex}`} style={{ display: 'contents' }}>
                            <div className="ftl-node">
                              <span className="ftl-number">{String(stageIndex + 1).padStart(2, '0')}</span>
                              <div className="ftl-copy">
                                <b title={name}>{name}</b>
                                <small>{stageRole(stageIndex, stages.length)}</small>
                              </div>
                            </div>
                            {stageIndex < stages.length - 1 ? <span className="ftl-connector" /> : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="ftl-bottom">
                    <div className="ftl-facts">
                      <span className="ftl-fact-count"><b>{stageCount}</b><small>etapas</small></span>
                      <span className="ftl-divider" />
                      <span className="ftl-update">
                        <small>{relativeUpdate(card.updatedAt)}</small>
                        <b>{published ? tx('Lista para utilizar') : tx('Requiere validación')}</b>
                      </span>
                    </div>
                    <button type="button" className="ftl-open" onClick={() => void
  openBuilder(card.id)}>{tx('Abrir constructor')} <span>↗</span></button>
                  </div>
                </div>
              </article>
            )
          }) : null}
          {!loading && !error && canManage && (cards.length === 0 || filtered.length > 0) ? (
            <button type="button" className="ftl-create" onClick={openCreate}>
              <span className="ftl-glow" />
              <span className="ftl-create-icon">＋</span>
              <strong>{tx('Crear nuevo flujo')}</strong>
              <small>{tx('Configura etapas, responsables y requisitos')}</small>
              <span className="ftl-create-arrow">{tx('Comenzar diseño →')}</span>
            </button>
          ) : null}
        </div>
        {!loading && filtered.length > pageSize ? (
          <div className="ftl-pager">
            <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>{tx('Anterior')}</button>
            <button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => value + 1)}>{tx('Siguiente')}</button>
          </div>
        ) : null}
      </section>

      {modal ? (
        <div className="ctr-backdrop" onClick={() => !saving && setModal(null)}>
          <form className="ctr-modal" style={{ width: 'min(520px,100%)' }} onClick={(event) => event.stopPropagation()} onSubmit={(event) => void
  saveMeta(event)}>
            <div className="ctr-modal-head">
              <h3>{tx('Crear nuevo flujo')}</h3>
              <button type="button" className="ctr-btn" onClick={() => setModal(null)}>×</button>
            </div>
            <div className="ctr-modal-body">
              <div className="ctr-field">
                <label>{tx('Nombre del flujo *')}</label>
                <input value={meta.name} onChange={(event) => setMeta({ ...meta, name: event.target.value })} />
              </div>
              <div className="ctr-field mt-3">
                <label>{tx('Descripción')}</label>
                <textarea rows={3} value={meta.description} onChange={(event) => setMeta({ ...meta, description: event.target.value })} />
              </div>
            </div>
            <div className="ctr-modal-foot">
              <button type="button" className="ctr-btn" disabled={saving} onClick={() => setModal(null)}>{tx('Cancelar')}</button>
              <button type="submit" className="ctr-btn primary" disabled={saving}>{tx('Registrar y configurar flujo')}</button>
            </div>
          </form>
        </div>
      ) : null}

      {history ? (
        <div className="ctr-backdrop" onClick={() => setHistory(null)}>
          <div className="ctr-modal" style={{ width: 'min(520px,100%)' }} onClick={(event) => event.stopPropagation()}>
            <div className="ctr-modal-head">
              <h3>{tx('Historial de versiones')}</h3>
              <button type="button" className="ctr-btn" onClick={() => setHistory(null)}>×</button>
            </div>
            <div className="ctr-modal-body">
              {history.length === 0 ? <p>{tx('No hay versiones registradas.')}</p> : history.map((item) => (
                <p key={item.id}>
                  v{item.versionNumber} · {item.status === 'PUBLISHED' ? tx('Publicado') : item.status === 'DRAFT' ? tx('Borrador') : item.status} · {item.stagesCount} etapas
                  {item.publishedAt ? ` · ${new Date(item.publishedAt).toLocaleString('es-PE')}` : ` · ${new Date(item.createdAt).toLocaleString('es-PE')}`}
                </p>
              ))}
            </div>
            <div className="ctr-modal-foot">
              <button type="button" className="ctr-btn" onClick={() => setHistory(null)}>{tx('Cerrar')}</button>
            </div>
          </div>
        </div>
      ) : null}
      {dialog}
    </div>
  )
}

function BlockEditor({
  block,
  onChange,
  personQuery,
  personHits,
  onPersonQuery,
}: {
  block: FlowBlock
  onChange: (block: FlowBlock) => void
  personQuery: string
  personHits: Array<{ id: string; name: string; area?: string | null }>
  onPersonQuery: (value: string) => void
}) {
  const config = block.configuration

  function setConfig(next: Record<string, unknown>) {
    onChange({ ...block, configuration: next })
  }

  if (block.blockType === 'INSTRUCTIONS' || block.blockType === 'DESCRIPTION') {
    return (
      <>
        <div className="ctr-field">
          <label>{tx('Título del apartado')}</label>
          <input value={block.title ?? ''} onChange={(event) => onChange({ ...block, title: event.target.value })} />
        </div>
        <div className="ctr-field">
          <label>{block.blockType === 'INSTRUCTIONS' ? tx('Indicaciones para la etapa') : tx('Información y objetivo de la etapa')}</label>
          <textarea rows={4} value={String(config.content ?? '')} onChange={(event) => setConfig({ ...config, content: event.target.value })} />
        </div>
      </>
    )
  }

  if (block.blockType === 'PERSONNEL' || block.blockType === 'APPROVAL' || block.blockType === 'NOTIFICATION') {
    const people = Array.isArray(config.people) ? (config.people as Array<{ id: string; name: string; area?: string | null }>) : []
    return (
      <>
        <div className="ctr-field">
          <label>{tx('Nombre del apartado')}</label>
          <input value={block.title ?? ''} onChange={(event) => onChange({ ...block, title: event.target.value })} />
        </div>
        <div className="ctr-field">
          <label>
            {block.blockType === 'APPROVAL'
              ? tx('Personas autorizadas para aprobar')
              : block.blockType === 'NOTIFICATION'
                ? tx('Destinatarios')
                : tx('Participantes o responsables')}
          </label>
          <input value={personQuery} onChange={(event) => onPersonQuery(event.target.value)} placeholder={tx('Nombre o área...')} />
        </div>
        {personHits.length > 0 ? (
          <div className="fb-person-hits">
            {personHits.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() => {
                  if (people.some((person) => person.id === hit.id)) return
                  setConfig({ ...config, people: [...people, hit] })
                  onPersonQuery('')
                }}
              >
                {hit.name} <small>{hit.area}</small>
              </button>
            ))}
          </div>
        ) : null}
        <div className="fb-person-chips">
          {people.map((person) => (
            <span key={person.id}>
              {person.name}
              <button type="button" onClick={() => setConfig({ ...config, people: people.filter((item) => item.id !== person.id) })}>×</button>
            </span>
          ))}
        </div>
        {block.blockType === 'NOTIFICATION' ? (
          <>
            <div className="ctr-field">
              <label>{tx('Condición de envío')}</label>
              <select
                value={String(config.trigger ?? 'STAGE_COMPLETED')}
                onChange={(event) => setConfig({ ...config, trigger: event.target.value })}
              >
                <option value="STAGE_STARTED">{tx('Al iniciar la etapa')}</option>
                <option value="STAGE_COMPLETED">{tx('Al completar la etapa')}</option>
                <option value="STAGE_OVERDUE">{tx('Si la etapa vence')}</option>
              </select>
            </div>
            <div className="ctr-field">
              <label>{tx('Mensaje opcional')}</label>
              <textarea rows={2} value={String(config.message ?? '')} onChange={(event) => setConfig({ ...config, message: event.target.value })} />
            </div>
          </>
        ) : null}
      </>
    )
  }

  if (block.blockType === 'DEADLINE') {
    const startDate = String(config.startDate ?? '')
    const endDate = String(config.endDate ?? '')
    const unit = String(config.unit ?? 'BUSINESS_DAYS')
    const duration = deadlineDuration(startDate, endDate, unit)
    return (
      <>
        <div className="ctr-field">
          <label>{tx('Nombre del apartado')}</label>
          <input value={block.title ?? ''} onChange={(event) => onChange({ ...block, title: event.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="ctr-field">
            <label>{tx('Fecha de inicio')}</label>
            <input
              type="date"
              value={startDate}
              onChange={(event) => {
                const nextStart = event.target.value
                setConfig({ ...config, startDate: nextStart, duration: deadlineDuration(nextStart, endDate, unit) })
              }}
            />
          </div>
          <div className="ctr-field">
            <label>{tx('Fecha de fin')}</label>
            <input
              type="date"
              value={endDate}
              onChange={(event) => {
                const nextEnd = event.target.value
                setConfig({ ...config, endDate: nextEnd, duration: deadlineDuration(startDate, nextEnd, unit) })
              }}
            />
          </div>
        </div>
        <div className="ctr-field">
          <label>{tx('Unidad de cómputo')}</label>
          <select
            value={unit}
            onChange={(event) => {
              const nextUnit = event.target.value
              setConfig({ ...config, unit: nextUnit, duration: deadlineDuration(startDate, endDate, nextUnit) })
            }}
          >
            <option value="HOURS">{tx('Horas')}</option>
            <option value="BUSINESS_DAYS">{tx('Días hábiles')}</option>
            <option value="CALENDAR_DAYS">{tx('Días calendario')}</option>
            <option value="WEEKS">{tx('Semanas')}</option>
          </select>
        </div>
        <div className="ctr-field">
          <label>{tx('Duración')}</label>
          <input value={duration == null ? '' : String(duration)} readOnly placeholder={tx('Se calcula con las fechas y la unidad')} />
        </div>
      </>
    )
  }

  if (block.blockType === 'CHECKLIST') {
    const items = Array.isArray(config.items) ? (config.items as Array<{ id: string; label: string; required?: boolean }>) : []
    return (
      <>
        <div className="ctr-field">
          <label>{tx('Nombre del checklist')}</label>
          <input value={block.title ?? ''} onChange={(event) => onChange({ ...block, title: event.target.value })} />
        </div>
        {items.map((item) => (
          <div className="fb-check-row" key={item.id}>
            <input
              value={item.label}
              onChange={(event) => setConfig({
                ...config,
                items: items.map((row) => (row.id === item.id ? { ...row, label: event.target.value } : row)),
              })}
              placeholder={tx('Ítem verificable')}
            />
            <label>
              <input
                type="checkbox"
                checked={item.required !== false}
                onChange={(event) => setConfig({
                  ...config,
                  items: items.map((row) => (row.id === item.id ? { ...row, required: event.target.checked } : row)),
                })}
              />
              {tx('Obligatorio')}
            </label>
            <button type="button" className="ctr-btn danger" onClick={() => setConfig({ ...config, items: items.filter((row) => row.id !== item.id) })}>×</button>
          </div>
        ))}
        <label className="fb-inline-check">
          <input
            type="checkbox"
            checked={config.requireAll !== false}
            onChange={(event) => setConfig({ ...config, requireAll: event.target.checked })}
          />
          {tx('Exigir todos los ítems obligatorios para cumplir la etapa')}
        </label>
        <button type="button" className="ctr-btn soft" onClick={() => setConfig({ ...config, items: [...items, { id: newId(), label: '', required: true }] })}>{tx('＋ Agregar ítem')}</button>
      </>
    )
  }

  if (block.blockType === 'FORM') {
    const questions = Array.isArray(config.questions)
      ? (config.questions as Array<{ id: string; label: string; responseType: string; required: boolean; options: string[] }>)
      : []
    return (
      <>
        <div className="ctr-field">
          <label>{tx('Nombre del formulario')}</label>
          <input value={block.title ?? ''} onChange={(event) => onChange({ ...block, title: event.target.value })} />
        </div>
        {questions.map((question) => (
          <div key={question.id} className="fb-question-card">
            <div className="fb-block-config-head">
              <strong>{tx('Pregunta')}</strong>
              <button type="button" className="ctr-btn danger" onClick={() => setConfig({ ...config, questions: questions.filter((row) => row.id !== question.id) })}>{tx('Eliminar')}</button>
            </div>
            <input
              className="fb-plain-input"
              value={question.label}
              onChange={(event) => setConfig({
                ...config,
                questions: questions.map((row) => (row.id === question.id ? { ...row, label: event.target.value } : row)),
              })}
              placeholder={tx('Texto de la pregunta')}
            />
            <div className="grid grid-cols-2 gap-2 mb-2">
              <select
                className="fb-plain-input"
                value={question.responseType}
                onChange={(event) => setConfig({
                  ...config,
                  questions: questions.map((row) => (row.id === question.id ? { ...row, responseType: event.target.value, options: event.target.value === 'OPTIONS' ? (row.options.length ? row.options : ['']) : [] } : row)),
                })}
              >
                <option value="TEXT">{tx('Respuesta escrita')}</option>
                <option value="OPTIONS">{tx('Selección de alternativas')}</option>
                <option value="YES_NO">{tx('Sí / No')}</option>
              </select>
              <label className="fb-inline-check">
                <input
                  type="checkbox"
                  checked={question.required}
                  onChange={(event) => setConfig({
                    ...config,
                    questions: questions.map((row) => (row.id === question.id ? { ...row, required: event.target.checked } : row)),
                  })}
                />
                {tx('Obligatoria')}
              </label>
            </div>
            {question.responseType === 'OPTIONS' ? (
              <div className="fb-options-box">
                {question.options.map((option, index) => (
                  <div className="fb-check-row" key={`${question.id}-${index}`}>
                    <input
                      value={option}
                      onChange={(event) => {
                        const options = [...question.options]
                        options[index] = event.target.value
                        setConfig({
                          ...config,
                          questions: questions.map((row) => (row.id === question.id ? { ...row, options } : row)),
                        })
                      }}
                    />
                    <button
                      type="button"
                      className="ctr-btn danger"
                      onClick={() => setConfig({
                        ...config,
                        questions: questions.map((row) => (row.id === question.id ? { ...row, options: row.options.filter((_, i) => i !== index) } : row)),
                      })}
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="ctr-btn soft"
                  onClick={() => setConfig({
                    ...config,
                    questions: questions.map((row) => (row.id === question.id ? { ...row, options: [...row.options, ''] } : row)),
                  })}
                >
                  {tx('＋ Agregar alternativa')}
                </button>
              </div>
            ) : null}
          </div>
        ))}
        <button
          type="button"
          className="ctr-btn soft"
          onClick={() => setConfig({
            ...config,
            questions: [...questions, { id: newId(), label: '', responseType: 'TEXT', required: true, options: [] }],
          })}
        >
          {tx('＋ Agregar pregunta')}
        </button>
      </>
    )
  }

  if (block.blockType === 'OBSERVATIONS') {
    return (
      <>
        <div className="ctr-field">
          <label>{tx('Título del apartado')}</label>
          <input value={block.title ?? ''} onChange={(event) => onChange({ ...block, title: event.target.value })} />
        </div>
        <label className="fb-inline-check">
          <input
            type="checkbox"
            checked={Boolean(config.requireObservation)}
            onChange={(event) => setConfig({ ...config, requireObservation: event.target.checked })}
          />
          {tx('Exigir observación para cerrar la etapa')}
        </label>
      </>
    )
  }

  if (block.blockType === 'FILE_UPLOAD') {
    const documents = Array.isArray(config.documents)
      ? (config.documents as Array<{ id: string; title: string; helpText: string; allowedExtensions: string[]; required: boolean }>)
      : []
    const types = ['PDF', 'DOC', 'DOCX', 'XLS', 'XLSX', 'JPG', 'JPEG', 'PNG', 'ZIP']
    return (
      <>
        {documents.map((document) => (
          <div key={document.id} className="fb-question-card">
            <div className="fb-block-config-head">
              <strong>{tx('Apartado de documento')}</strong>
              <button type="button" className="ctr-btn danger" onClick={() => setConfig({ ...config, documents: documents.filter((row) => row.id !== document.id) })}>{tx('Quitar')}</button>
            </div>
            <div className="ctr-field">
              <label>{tx('Título')}</label>
              <input
                value={document.title}
                onChange={(event) => setConfig({
                  ...config,
                  documents: documents.map((row) => (row.id === document.id ? { ...row, title: event.target.value } : row)),
                })}
              />
            </div>
            <div className="ctr-field">
              <label>{tx('Ayuda (opcional)')}</label>
              <input
                value={document.helpText}
                onChange={(event) => setConfig({
                  ...config,
                  documents: documents.map((row) => (row.id === document.id ? { ...row, helpText: event.target.value } : row)),
                })}
              />
            </div>
            <div className="fb-file-types">
              {types.map((type) => (
                <label key={type}>
                  <input
                    type="checkbox"
                    checked={document.allowedExtensions.includes(type)}
                    onChange={(event) => {
                      const allowedExtensions = event.target.checked
                        ? [...document.allowedExtensions, type]
                        : document.allowedExtensions.filter((item) => item !== type)
                      setConfig({
                        ...config,
                        documents: documents.map((row) => (row.id === document.id ? { ...row, allowedExtensions } : row)),
                      })
                    }}
                  />
                  {type}
                </label>
              ))}
            </div>
            <label className="fb-inline-check">
              <input
                type="checkbox"
                checked={document.required}
                onChange={(event) => setConfig({
                  ...config,
                  documents: documents.map((row) => (row.id === document.id ? { ...row, required: event.target.checked } : row)),
                })}
              />
              {tx('Documento obligatorio')}
            </label>
          </div>
        ))}
        <button
          type="button"
          className="ctr-btn soft"
          onClick={() => setConfig({
            ...config,
            documents: [...documents, { id: newId(), title: '', helpText: '', allowedExtensions: ['PDF'], required: false }],
          })}
        >
          {tx('＋ Agregar otro apartado')}
        </button>
      </>
    )
  }

  return null
}
