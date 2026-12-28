import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import {
  BLOCK_LIBRARY,
  BLOCK_ORDER,
  FLOW_TYPE_OPTIONS,
  RESPONSIBLE_OPTIONS,
  newId,
  type AdvanceRule,
  type BlockType,
  type FlowBlock,
  type FlowStage,
  type FlowTemplateCard,
  type FlowTemplateDetail,
} from './types.ts'
import './flow-templates.css'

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
  if (type === 'CHECKLIST') base.configuration = { items: [{ id: newId(), label: '' }] }
  if (type === 'FORM') base.configuration = { questions: [{ id: newId(), label: '', responseType: 'TEXT', required: true, options: [] }] }
  if (type === 'PERSONNEL' || type === 'APPROVAL' || type === 'NOTIFICATION') base.configuration = { people: [] }
  if (type === 'DEADLINE') base.configuration = { startDate: '', endDate: '', unit: 'BUSINESS_DAYS' }
  if (type === 'OBSERVATIONS') base.configuration = { requireObservation: false }
  if (type === 'FILE_UPLOAD') {
    base.configuration = {
      documents: [{ id: newId(), title: '', helpText: '', allowedExtensions: ['PDF'], required: true }],
    }
  }
  if (type === 'INSTRUCTIONS' || type === 'DESCRIPTION') base.configuration = { content: '' }
  return base
}

function sortBlocks(blocks: FlowBlock[]) {
  return [...blocks].sort((a, b) => {
    const ai = BLOCK_ORDER.indexOf(a.blockType)
    const bi = BLOCK_ORDER.indexOf(b.blockType)
    if (ai !== bi) return ai - bi
    return a.position - b.position
  }).map((block, index) => ({ ...block, position: index }))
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

export function FlowTemplatesView({ canManage, tabs }: Props) {
  const [q, setQ] = useState('')
  const [cards, setCards] = useState<FlowTemplateCard[]>([])
  const [error, setError] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [modal, setModal] = useState<'create' | 'edit' | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [meta, setMeta] = useState({ name: '', flowType: 'DIRECT_PURCHASE', description: '' })
  const [builder, setBuilder] = useState<FlowTemplateDetail | null>(null)
  const [stages, setStages] = useState<FlowStage[]>([])
  const [dirty, setDirty] = useState(false)
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null)
  const [draftStage, setDraftStage] = useState<FlowStage | null>(null)
  const [zoom, setZoom] = useState(100)
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState(false)
  const [personQuery, setPersonQuery] = useState('')
  const [personHits, setPersonHits] = useState<Array<{ id: string; name: string; area?: string | null }>>([])

  async function reload() {
    setError(null)
    try {
      const body = await apiClient.getJson(`/api/v1/flow-templates?q=${encodeURIComponent(q)}`)
      setCards(Array.isArray(body) ? (body as FlowTemplateCard[]) : [])
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudieron cargar las plantillas.')
    }
  }

  useEffect(() => {
    void reload()
  }, [q])

  const filtered = useMemo(() => cards, [cards])

  async function openBuilder(id: string) {
    setError(null)
    try {
      const body = await apiClient.getJson(`/api/v1/flow-templates/${id}`)
      const detail = body as FlowTemplateDetail
      setBuilder(detail)
      setStages(detail.editableVersion.stages)
      setDirty(false)
      setSelectedStageId(null)
      setDraftStage(null)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo abrir el constructor.')
    }
  }

  function openCreate() {
    setEditingId(null)
    setMeta({ name: '', flowType: 'DIRECT_PURCHASE', description: '' })
    setModal('create')
  }

  function openEditMeta(card: FlowTemplateCard) {
    setEditingId(card.id)
    setMeta({ name: card.name, flowType: card.flowType, description: card.description ?? '' })
    setModal('edit')
    setMenuId(null)
  }

  async function saveMeta(event: FormEvent) {
    event.preventDefault()
    if (!meta.name.trim()) {
      setError('El nombre del flujo es obligatorio.')
      return
    }
    setSaving(true)
    try {
      if (modal === 'create') {
        const body = await apiClient.postJson('/api/v1/flow-templates', meta)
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
        if (builder?.id === editingId) await openBuilder(editingId)
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo guardar la plantilla.')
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
      setError(caught instanceof ApiError ? caught.message : 'No se pudo duplicar.')
    }
  }

  async function remove(id: string) {
    setMenuId(null)
    if (!window.confirm('¿Eliminar esta plantilla? Esta acción no se puede deshacer.')) return
    try {
      await apiClient.deleteJson(`/api/v1/flow-templates/${id}`)
      if (builder?.id === id) setBuilder(null)
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo eliminar.')
    }
  }

  function backToList() {
    if (dirty && !window.confirm('Hay cambios sin guardar. ¿Salir del constructor?')) return
    setBuilder(null)
    setStages([])
    setDirty(false)
    void reload()
  }

  function insertStage(at: number) {
    const stage = emptyStage(at)
    setStages((current) => {
      const next = [...current]
      next.splice(at, 0, stage)
      return next.map((item, index) => ({ ...item, position: index }))
    })
    setSelectedStageId(stage.id)
    setDraftStage({ ...stage })
    setDirty(true)
  }

  function addBlock(type: BlockType) {
    if (!draftStage) {
      window.alert('Selecciona o crea una etapa antes de agregar un bloque.')
      return
    }
    const block = emptyBlock(type)
    setDraftStage({ ...draftStage, blocks: sortBlocks([...draftStage.blocks, block]) })
  }

  function applyStage() {
    if (!draftStage) return
    if (!draftStage.name.trim()) {
      setError('El nombre de la etapa es obligatorio.')
      return
    }
    if (draftStage.advanceRule === 'APPROVAL') {
      const approval = draftStage.blocks.find((block) => block.blockType === 'APPROVAL')
      const people = Array.isArray((approval?.configuration as { people?: unknown[] })?.people)
        ? (approval?.configuration as { people: unknown[] }).people
        : []
      if (!approval || people.length === 0) {
        setError('La regla de aprobación exige al menos un aprobador.')
        return
      }
    }
    setStages((current) => current.map((stage) => (stage.id === draftStage.id ? { ...draftStage, blocks: sortBlocks(draftStage.blocks) } : stage)))
    setDirty(true)
    setSelectedStageId(null)
    setDraftStage(null)
    setError(null)
  }

  async function saveDraft() {
    if (!builder) return
    setSaving(true)
    setError(null)
    try {
      const body = await apiClient.postJson(`/api/v1/flow-templates/${builder.id}/draft`, {
        stages: stages.map((stage, index) => ({
          ...stage,
          position: index,
          blocks: sortBlocks(stage.blocks).map((block, blockIndex) => ({ ...block, position: blockIndex })),
        })),
      })
      const detail = body as FlowTemplateDetail
      setBuilder(detail)
      setStages(detail.editableVersion.stages)
      setDirty(false)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo guardar el borrador.')
    } finally {
      setSaving(false)
    }
  }

  async function publish() {
    if (!builder) return
    if (dirty) await saveDraft()
    setSaving(true)
    try {
      const body = await apiClient.postJson(`/api/v1/flow-templates/${builder.id}/publish`, {})
      const detail = body as FlowTemplateDetail
      setBuilder(detail)
      setStages(detail.editableVersion.stages)
      setDirty(false)
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo publicar.')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    if (!personQuery.trim()) {
      setPersonHits([])
      return
    }
    const timer = window.setTimeout(() => {
      void apiClient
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
                const row = item as { id?: string; fullName?: string; firstName?: string; lastName?: string; area?: { name?: string } | null }
                if (!row.id) return null
                return {
                  id: row.id,
                  name: row.fullName || `${row.firstName ?? ''} ${row.lastName ?? ''}`.trim() || 'Personal',
                  area: row.area?.name ?? null,
                }
              })
              .filter(Boolean) as Array<{ id: string; name: string; area?: string | null }>,
          )
        })
        .catch(() => setPersonHits([]))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [personQuery])

  if (builder) {
    return (
      <div>
        <div className="fb-head">
          <div className="fb-title">
            <button type="button" className="ctr-btn" onClick={backToList}>← Todas las plantillas</button>
            <strong className="ml-3">{builder.name}</strong>
            <p>
              {builder.flowTypeLabel} · {builder.status === 'PUBLISHED' ? `Publicado v${builder.currentVersion}` : 'Borrador'}
              {dirty ? ' · Cambios sin guardar' : ''}
            </p>
          </div>
          <div className="fb-actions">
            <button type="button" className="ctr-btn" disabled={saving} onClick={() => void saveDraft()}>Guardar borrador</button>
            <button type="button" className="ctr-btn soft" onClick={() => setPreview(true)}>Vista previa</button>
            {canManage ? (
              <button type="button" className="ctr-btn primary" disabled={saving} onClick={() => void publish()}>Validar y publicar</button>
            ) : null}
          </div>
        </div>
        {error ? <p className="my-2 text-sm text-red-600">{error}</p> : null}
        <div className="fb-grid">
          <aside className="fb-library">
            <div className="fb-library-head">
              <h3>Biblioteca de bloques</h3>
              <p>Haz clic para agregar a la etapa seleccionada. Usa «Etapa» para crear un paso nuevo.</p>
            </div>
            <div className="fb-library-body">
              <button type="button" className="fb-block" onClick={() => insertStage(stages.length)}>
                <span className="fb-block-icon">＋</span>
                <span><strong>Etapa</strong><small>Contenedor secuencial del flujo</small></span>
              </button>
              {['Contenido', 'Control', 'Fase posterior'].map((group) => (
                <div key={group}>
                  <div className="fb-group">{group.toUpperCase()}</div>
                  {BLOCK_LIBRARY.filter((item) => item.group === group).map((item) => (
                    <button key={item.type} type="button" className="fb-block" onClick={() => addBlock(item.type)}>
                      <span className="fb-block-icon">{item.icon}</span>
                      <span><strong>{item.name}</strong><small>{item.hint}</small></span>
                    </button>
                  ))}
                </div>
              ))}
              <div className="fb-phase">El bloque «Subir archivo» se configura ahora; la carga real de documentos se habilitará en una fase posterior.</div>
            </div>
          </aside>

          <div className="fb-canvas-wrap">
            <div className="fb-canvas-top">
              <div>
                <strong>Lienzo del flujo</strong>
                <small>Secuencia de etapas de arriba hacia abajo</small>
              </div>
              <div className="fb-zoom">
                <button type="button" onClick={() => setZoom((value) => Math.max(70, value - 10))}>−</button>
                <span>{zoom}%</span>
                <button type="button" onClick={() => setZoom((value) => Math.min(130, value + 10))}>＋</button>
                <button type="button" onClick={() => setZoom(100)}>Ajustar</button>
              </div>
            </div>
            <div className="fb-canvas" style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}>
              <div className="fb-start">INICIO DEL PROCESO</div>
              <div className="fb-line" />
              {stages.length === 0 ? (
                <div className="text-center text-[11px] text-[#8494a1] py-10">Sin etapas. Agrega la primera desde la biblioteca o el botón inferior.</div>
              ) : null}
              {stages.map((stage, index) => (
                <div key={stage.id}>
                  {index > 0 ? (
                    <button type="button" className="fb-insert" onClick={() => insertStage(index)}>＋ Insertar etapa aquí</button>
                  ) : null}
                  <article
                    className={`fb-stage ${selectedStageId === stage.id ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedStageId(stage.id)
                      setDraftStage({ ...stage, blocks: stage.blocks.map((block) => ({ ...block })) })
                    }}
                  >
                    <div className="fb-stage-top">
                      <span className="fb-stage-number">{String(index + 1).padStart(2, '0')}</span>
                      <div>
                        <div className="fb-stage-name">{stage.name}</div>
                        <div className="fb-stage-sub">
                          {stage.defaultResponsibleRole || 'Por asignar'}
                          {stage.blocks.some((block) => block.blockType === 'DEADLINE') ? ' · Con plazo' : ''}
                        </div>
                      </div>
                      <div className="fb-stage-tools">
                        <span className={`fb-stage-pub ${stage.publishedStatus === 'PUBLISHED' ? 'is-published' : ''}`}>
                          {stage.publishedStatus === 'PUBLISHED' ? 'Publicado' : 'Borrador'}
                        </span>
                        <span className="fb-stage-count">{stage.blocks.length} bloques</span>
                        <button
                          type="button"
                          className="ctr-btn"
                          onClick={(event) => {
                            event.stopPropagation()
                            const next = window.confirm('¿Eliminar este paso?')
                            if (!next) return
                            setStages((current) => current.filter((item) => item.id !== stage.id).map((item, pos) => ({ ...item, position: pos })))
                            if (selectedStageId === stage.id) {
                              setSelectedStageId(null)
                              setDraftStage(null)
                            }
                            setDirty(true)
                          }}
                        >
                          ⋮
                        </button>
                      </div>
                    </div>
                    {stage.blocks.length > 0 ? (
                      <div className="fb-stage-blocks">
                        {sortBlocks(stage.blocks).map((block) => (
                          <span className="fb-mini" key={block.id}>
                            {BLOCK_LIBRARY.find((item) => item.type === block.blockType)?.name ?? block.blockType}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </article>
                  <div className="fb-line" />
                </div>
              ))}
              <button type="button" className="fb-add" onClick={() => insertStage(stages.length)}>＋ Agregar etapa</button>
              <div className="fb-end">FIN DEL PROCESO</div>
            </div>

            {draftStage ? (
              <>
                <div className="fb-props-scrim" onClick={() => { setDraftStage(null); setSelectedStageId(null) }} />
                <aside className="fb-props">
                  <div className="fb-props-head">
                    <div>
                      <h3>Configurar etapa</h3>
                      <p>Etapa {String((stages.findIndex((item) => item.id === draftStage.id) + 1) || 1).padStart(2, '0')}</p>
                    </div>
                    <button type="button" className="ctr-btn" onClick={() => { setDraftStage(null); setSelectedStageId(null) }}>×</button>
                  </div>
                  <div className="fb-props-body">
                    <div className="fb-section">
                      <div className="fb-section-title"><span className="fb-step">01</span> Datos de la etapa</div>
                      <div className="ctr-field">
                        <label>Nombre de la etapa *</label>
                        <input value={draftStage.name} onChange={(event) => setDraftStage({ ...draftStage, name: event.target.value })} />
                      </div>
                      <div className="ctr-field">
                        <label>Responsable predeterminado</label>
                        <select
                          value={draftStage.defaultResponsibleRole ?? 'Por asignar'}
                          onChange={(event) => setDraftStage({ ...draftStage, defaultResponsibleRole: event.target.value })}
                        >
                          {RESPONSIBLE_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                      </div>
                      <div className="ctr-field">
                        <label>Objetivo de la etapa</label>
                        <textarea rows={3} value={draftStage.description ?? ''} onChange={(event) => setDraftStage({ ...draftStage, description: event.target.value })} />
                      </div>
                      <div className="flex gap-2 mt-2">
                        <button
                          type="button"
                          className="ctr-btn soft"
                          onClick={() => setDraftStage({
                            ...draftStage,
                            publishedStatus: draftStage.publishedStatus === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED',
                          })}
                        >
                          {draftStage.publishedStatus === 'PUBLISHED' ? 'Retirar publicación' : 'Publicar paso'}
                        </button>
                      </div>
                    </div>

                    <div className="fb-section">
                      <div className="fb-section-title"><span className="fb-step">02</span> Contenido y actividades</div>
                      {sortBlocks(draftStage.blocks).length === 0 ? (
                        <p className="text-[10px] text-[#81909b]">Agrega bloques desde la biblioteca.</p>
                      ) : null}
                      {sortBlocks(draftStage.blocks).map((block) => (
                        <div className="fb-block-config" key={block.id}>
                          <div className="fb-block-config-head">
                            <strong>{BLOCK_LIBRARY.find((item) => item.type === block.blockType)?.name ?? block.blockType}</strong>
                            <button
                              type="button"
                              className="ctr-btn danger"
                              onClick={() => {
                                if (Object.keys(block.configuration).length > 0 && !window.confirm('¿Quitar este bloque?')) return
                                setDraftStage({ ...draftStage, blocks: draftStage.blocks.filter((item) => item.id !== block.id) })
                              }}
                            >
                              Quitar
                            </button>
                          </div>
                          <BlockEditor
                            block={block}
                            personQuery={personQuery}
                            personHits={personHits}
                            onPersonQuery={setPersonQuery}
                            onChange={(next) => setDraftStage({
                              ...draftStage,
                              blocks: draftStage.blocks.map((item) => (item.id === block.id ? next : item)),
                            })}
                          />
                        </div>
                      ))}
                    </div>

                    <div className="fb-section">
                      <div className="fb-section-title"><span className="fb-step">03</span> Regla de avance</div>
                      <div className="ctr-field">
                        <label>Condición para avanzar</label>
                        <select
                          value={draftStage.advanceRule}
                          onChange={(event) => setDraftStage({
                            ...draftStage,
                            advanceRule: event.target.value as AdvanceRule,
                            approvalMode: event.target.value === 'APPROVAL' ? (draftStage.approvalMode || 'MANUAL') : null,
                          })}
                        >
                          <option value="ALL_REQUIREMENTS">Todos los requisitos completados</option>
                          <option value="APPROVAL">Aprobación del responsable</option>
                          <option value="OPTIONAL">Libre (solo campos obligatorios)</option>
                        </select>
                      </div>
                      <div className="fb-condition"><strong>Explicación.</strong> {ADVANCE_HELP[draftStage.advanceRule]}</div>
                      {draftStage.advanceRule === 'APPROVAL' ? (
                        <div className="ctr-field">
                          <label>Modalidad de aprobación</label>
                          <select
                            value={draftStage.approvalMode ?? 'MANUAL'}
                            onChange={(event) => setDraftStage({ ...draftStage, approvalMode: event.target.value })}
                          >
                            <option value="MANUAL">Presencial / manual en el sistema</option>
                            <option value="EMAIL">Solicitar aprobación por correo</option>
                          </select>
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="fb-props-foot">
                    <button type="button" className="ctr-btn" onClick={() => { setDraftStage(null); setSelectedStageId(null) }}>Cancelar</button>
                    <button type="button" className="ctr-btn primary" onClick={applyStage}>Guardar cambios</button>
                  </div>
                </aside>
              </>
            ) : null}
          </div>
        </div>

        {preview ? (
          <div className="fb-preview" onClick={() => setPreview(false)}>
            <div className="fb-preview-card" onClick={(event) => event.stopPropagation()}>
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-base font-bold text-[#1c394f] m-0">Vista previa · {builder.name}</h3>
                  <p className="text-[10px] text-[#83919e] mt-1">{builder.flowTypeLabel}</p>
                </div>
                <button type="button" className="ctr-btn" onClick={() => setPreview(false)}>Cerrar</button>
              </div>
              <div className="fb-start">INICIO DEL PROCESO</div>
              {stages.map((stage, index) => (
                <div key={stage.id} className="my-3 border border-[#e2eaf0] rounded-xl p-3">
                  <strong className="text-[12px] text-[#29445a]">{String(index + 1).padStart(2, '0')}. {stage.name}</strong>
                  <p className="text-[10px] text-[#82919e] mt-1">{stage.defaultResponsibleRole} · {ADVANCE_HELP[stage.advanceRule]}</p>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {sortBlocks(stage.blocks).map((block) => (
                      <span className="fb-mini" key={block.id}>{BLOCK_LIBRARY.find((item) => item.type === block.blockType)?.name}</span>
                    ))}
                  </div>
                </div>
              ))}
              <div className="fb-end">FIN DEL PROCESO</div>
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
          <div className="ctr-eyebrow">GESTIÓN CONTRACTUAL</div>
          <h1>Contratos</h1>
          <p>Consulta, registro y control de vigencia de contratos, adendas y órdenes de servicio.</p>
          {tabs}
        </div>
        {canManage ? (
          <div className="ctr-actions">
            <button type="button" className="ctr-btn primary" onClick={openCreate}>＋ Crear nuevo flujo</button>
          </div>
        ) : null}
      </div>

      <div className="ft-section-intro">
        <h2>Plantillas de flujos contractuales</h2>
        <p>Administración de procedimientos y modalidades de contratación.</p>
      </div>

      {error ? <p className="mb-3 text-sm text-red-600">{error}</p> : null}

      <div className="ft-toolbar">
        <div className="ft-search">
          <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Buscar flujo por nombre o tipo..." />
        </div>
      </div>

      <div className="ft-grid">
        {filtered.length === 0 ? (
          <div className="ft-empty">
            {cards.length === 0
              ? 'No hay datos registrados. Crea un flujo para comenzar.'
              : 'No se encontraron flujos que coincidan con la búsqueda'}
          </div>
        ) : null}
        {filtered.map((card) => (
          <article className="ft-tile" key={card.id}>
            <div className="ft-tile-top">
              <span className="ft-symbol">ƒ</span>
              {canManage ? (
                <div className="ft-menu-wrap">
                  <button type="button" className="ft-menu-trigger" onClick={() => setMenuId(menuId === card.id ? null : card.id)}>⋮</button>
                  {menuId === card.id ? (
                    <div className="ft-menu">
                      <button type="button" onClick={() => void duplicate(card.id)}>Duplicar flujo</button>
                      <button type="button" onClick={() => openEditMeta(card)}>Editar datos</button>
                      <button type="button" className="danger" onClick={() => void remove(card.id)}>Eliminar flujo</button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
            <h3>{card.name}</h3>
            <p>{card.description || 'Sin descripción'}</p>
            <div className="ft-tags">
              <span className="ft-pill blue">{card.flowTypeLabel}</span>
              <span className={`ft-pill ${card.status === 'PUBLISHED' ? 'green' : 'amber'}`}>
                {card.status === 'PUBLISHED' ? `Publicado v${card.currentVersion}` : 'Borrador'}
              </span>
            </div>
            <div className="ft-tile-foot">
              <small>{card.stagesCount} etapas</small>
              <button type="button" className="ctr-btn soft" onClick={() => void openBuilder(card.id)}>Configurar flujo</button>
            </div>
          </article>
        ))}
        {canManage ? (
          <button type="button" className="ft-tile ft-create" onClick={openCreate}>
            <span className="plus">＋</span>
            <strong>Crear nuevo flujo</strong>
            <small>Registrar plantilla y abrir constructor</small>
          </button>
        ) : null}
      </div>

      {modal ? (
        <div className="ctr-backdrop" onClick={() => !saving && setModal(null)}>
          <form className="ctr-modal" style={{ width: 'min(520px,100%)' }} onClick={(event) => event.stopPropagation()} onSubmit={(event) => void saveMeta(event)}>
            <div className="ctr-modal-head">
              <h3>{modal === 'create' ? 'Crear nuevo flujo' : 'Editar datos del flujo'}</h3>
              <button type="button" className="ctr-btn" onClick={() => setModal(null)}>×</button>
            </div>
            <div className="ctr-modal-body">
              <div className="ctr-field">
                <label>Tipo de flujo *</label>
                <select value={meta.flowType} onChange={(event) => setMeta({ ...meta, flowType: event.target.value })}>
                  {FLOW_TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </div>
              <div className="ctr-field mt-3">
                <label>Nombre del flujo *</label>
                <input value={meta.name} onChange={(event) => setMeta({ ...meta, name: event.target.value })} />
              </div>
              <div className="ctr-field mt-3">
                <label>Descripción</label>
                <textarea rows={3} value={meta.description} onChange={(event) => setMeta({ ...meta, description: event.target.value })} />
              </div>
            </div>
            <div className="ctr-modal-foot">
              <button type="button" className="ctr-btn" disabled={saving} onClick={() => setModal(null)}>Cancelar</button>
              <button type="submit" className="ctr-btn primary" disabled={saving}>
                {modal === 'create' ? 'Registrar y configurar flujo' : 'Guardar datos'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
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
          <label>Título del apartado</label>
          <input value={block.title ?? ''} onChange={(event) => onChange({ ...block, title: event.target.value })} />
        </div>
        <div className="ctr-field">
          <label>Contenido</label>
          <textarea rows={3} value={String(config.content ?? '')} onChange={(event) => setConfig({ ...config, content: event.target.value })} />
        </div>
      </>
    )
  }

  if (block.blockType === 'PERSONNEL' || block.blockType === 'APPROVAL' || block.blockType === 'NOTIFICATION') {
    const people = Array.isArray(config.people) ? (config.people as Array<{ id: string; name: string; area?: string | null }>) : []
    return (
      <>
        <div className="ctr-field">
          <label>Nombre del apartado</label>
          <input value={block.title ?? ''} onChange={(event) => onChange({ ...block, title: event.target.value })} />
        </div>
        <div className="ctr-field">
          <label>Buscar personal</label>
          <input value={personQuery} onChange={(event) => onPersonQuery(event.target.value)} placeholder="Nombre o área..." />
        </div>
        {personHits.length > 0 ? (
          <div className="border border-[#e5edf1] rounded-lg overflow-hidden mb-2">
            {personHits.map((hit) => (
              <button
                key={hit.id}
                type="button"
                className="w-full text-left px-2 py-2 text-[10px] border-b border-[#f0f3f5] hover:bg-[#f1f8fa]"
                onClick={() => {
                  if (people.some((person) => person.id === hit.id)) return
                  setConfig({ ...config, people: [...people, hit] })
                  onPersonQuery('')
                }}
              >
                {hit.name} <small className="text-[#82919d]">{hit.area}</small>
              </button>
            ))}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {people.map((person) => (
            <span key={person.id} className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#eaf5f6] text-[#23647a] text-[9px]">
              {person.name}
              <button type="button" className="text-[#9a5c5c]" onClick={() => setConfig({ ...config, people: people.filter((item) => item.id !== person.id) })}>×</button>
            </span>
          ))}
        </div>
        {block.blockType === 'NOTIFICATION' ? (
          <div className="ctr-field mt-2">
            <label>Mensaje opcional</label>
            <textarea rows={2} value={String(config.message ?? '')} onChange={(event) => setConfig({ ...config, message: event.target.value })} />
          </div>
        ) : null}
      </>
    )
  }

  if (block.blockType === 'DEADLINE') {
    return (
      <>
        <div className="ctr-field">
          <label>Nombre del apartado</label>
          <input value={block.title ?? ''} onChange={(event) => onChange({ ...block, title: event.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="ctr-field">
            <label>Fecha de inicio</label>
            <input type="date" value={String(config.startDate ?? '')} onChange={(event) => setConfig({ ...config, startDate: event.target.value })} />
          </div>
          <div className="ctr-field">
            <label>Fecha de fin</label>
            <input type="date" value={String(config.endDate ?? '')} onChange={(event) => setConfig({ ...config, endDate: event.target.value })} />
          </div>
        </div>
        <div className="ctr-field">
          <label>Unidad de cómputo</label>
          <select value={String(config.unit ?? 'BUSINESS_DAYS')} onChange={(event) => setConfig({ ...config, unit: event.target.value })}>
            <option value="HOURS">Horas</option>
            <option value="BUSINESS_DAYS">Días hábiles</option>
            <option value="CALENDAR_DAYS">Días calendario</option>
            <option value="WEEKS">Semanas</option>
          </select>
        </div>
      </>
    )
  }

  if (block.blockType === 'CHECKLIST') {
    const items = Array.isArray(config.items) ? (config.items as Array<{ id: string; label: string }>) : []
    return (
      <>
        <div className="ctr-field">
          <label>Nombre del checklist</label>
          <input value={block.title ?? ''} onChange={(event) => onChange({ ...block, title: event.target.value })} />
        </div>
        {items.map((item) => (
          <div className="flex gap-2 mb-2" key={item.id}>
            <input
              className="flex-1 border border-[#dce5eb] rounded-lg px-2 py-2 text-[10px]"
              value={item.label}
              onChange={(event) => setConfig({
                ...config,
                items: items.map((row) => (row.id === item.id ? { ...row, label: event.target.value } : row)),
              })}
              placeholder="Ítem verificable"
            />
            <button type="button" className="ctr-btn danger" onClick={() => setConfig({ ...config, items: items.filter((row) => row.id !== item.id) })}>×</button>
          </div>
        ))}
        <button type="button" className="ctr-btn soft" onClick={() => setConfig({ ...config, items: [...items, { id: newId(), label: '' }] })}>＋ Agregar ítem</button>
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
          <label>Nombre del formulario</label>
          <input value={block.title ?? ''} onChange={(event) => onChange({ ...block, title: event.target.value })} />
        </div>
        {questions.map((question) => (
          <div key={question.id} className="border border-[#e5edf1] rounded-lg p-2 mb-2 bg-[#fcfefe]">
            <div className="flex justify-between mb-2">
              <strong className="text-[9px] text-[#24758a] uppercase">Pregunta</strong>
              <button type="button" className="ctr-btn danger" onClick={() => setConfig({ ...config, questions: questions.filter((row) => row.id !== question.id) })}>Eliminar</button>
            </div>
            <input
              className="w-full border border-[#dce5eb] rounded-lg px-2 py-2 text-[10px] mb-2"
              value={question.label}
              onChange={(event) => setConfig({
                ...config,
                questions: questions.map((row) => (row.id === question.id ? { ...row, label: event.target.value } : row)),
              })}
              placeholder="Texto de la pregunta"
            />
            <div className="grid grid-cols-2 gap-2 mb-2">
              <select
                className="border border-[#dce5eb] rounded-lg px-2 py-2 text-[10px]"
                value={question.responseType}
                onChange={(event) => setConfig({
                  ...config,
                  questions: questions.map((row) => (row.id === question.id ? { ...row, responseType: event.target.value, options: event.target.value === 'OPTIONS' ? (row.options.length ? row.options : ['']) : [] } : row)),
                })}
              >
                <option value="TEXT">Respuesta escrita</option>
                <option value="OPTIONS">Selección de alternativas</option>
                <option value="YES_NO">Sí / No</option>
              </select>
              <label className="flex items-center gap-2 text-[9px] text-[#526a7c]">
                <input
                  type="checkbox"
                  checked={question.required}
                  onChange={(event) => setConfig({
                    ...config,
                    questions: questions.map((row) => (row.id === question.id ? { ...row, required: event.target.checked } : row)),
                  })}
                />
                Obligatoria
              </label>
            </div>
            {question.responseType === 'OPTIONS' ? (
              <div className="bg-[#f4f8fa] rounded-lg p-2">
                {question.options.map((option, index) => (
                  <div className="flex gap-2 mb-1" key={`${question.id}-${index}`}>
                    <input
                      className="flex-1 border border-[#dce5eb] rounded-lg px-2 py-1 text-[10px]"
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
                  ＋ Agregar alternativa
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
          ＋ Agregar pregunta
        </button>
      </>
    )
  }

  if (block.blockType === 'OBSERVATIONS') {
    return (
      <>
        <div className="ctr-field">
          <label>Título del apartado</label>
          <input value={block.title ?? ''} onChange={(event) => onChange({ ...block, title: event.target.value })} />
        </div>
        <label className="flex items-center gap-2 text-[10px] text-[#526a7c]">
          <input
            type="checkbox"
            checked={Boolean(config.requireObservation)}
            onChange={(event) => setConfig({ ...config, requireObservation: event.target.checked })}
          />
          Exigir observación para cerrar la etapa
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
          <div key={document.id} className="border border-[#e5edf1] rounded-lg p-2 mb-2">
            <div className="flex justify-between mb-2">
              <strong className="text-[10px] text-[#29445a]">Apartado de documento</strong>
              <button type="button" className="ctr-btn danger" onClick={() => setConfig({ ...config, documents: documents.filter((row) => row.id !== document.id) })}>Quitar</button>
            </div>
            <div className="ctr-field">
              <label>Título</label>
              <input
                value={document.title}
                onChange={(event) => setConfig({
                  ...config,
                  documents: documents.map((row) => (row.id === document.id ? { ...row, title: event.target.value } : row)),
                })}
              />
            </div>
            <div className="ctr-field">
              <label>Ayuda (opcional)</label>
              <input
                value={document.helpText}
                onChange={(event) => setConfig({
                  ...config,
                  documents: documents.map((row) => (row.id === document.id ? { ...row, helpText: event.target.value } : row)),
                })}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 my-2">
              {types.map((type) => (
                <label key={type} className="flex items-center gap-1 text-[9px] text-[#526a7c]">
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
            <label className="flex items-center gap-2 text-[9px] text-[#526a7c]">
              <input
                type="checkbox"
                checked={document.required}
                onChange={(event) => setConfig({
                  ...config,
                  documents: documents.map((row) => (row.id === document.id ? { ...row, required: event.target.checked } : row)),
                })}
              />
              Documento obligatorio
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
          ＋ Agregar otro apartado
        </button>
        <p className="text-[9px] text-[#9a762f] mt-2">La recepción y almacenamiento real de archivos se habilitará en una fase posterior.</p>
      </>
    )
  }

  return null
}
