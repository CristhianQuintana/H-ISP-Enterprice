import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { BLOCK_LIBRARY, formatDate, initials, type BlockType } from './types.ts'
import './process-expediente.css'

type AnswerValue = string | boolean | string[] | null

interface StageSummary {
  id: string
  sequence: number
  total: number
  name: string
  description: string | null
  owner: string
  status: string
  rawStatus: string
  statusLabel: string
  startedAt: string | null
  dueAt: string | null
  completedAt: string | null
  lockReason: string | null
  deadline: DeadlineInfo | null
}

interface DeadlineInfo {
  startDate: string | null
  endDate: string | null
  duration: number | null
  unit: string
  unitLabel: string
  remainingLabel: string
  statusLabel: string
}

interface ExpedientePayload {
  process: {
    id: string
    code: string
    recordStatus: string
    visualStatus: string
    visualStatusLabel: string
    counterpartyName: string
    documentNumber: string
    documentKind: string
    priorityLabel: string
    startDate: string | null
    company: { id: string; name: string }
  }
  flow: { id: string; name: string; versionNumber: number; versionLabel: string }
  summary: {
    companyName: string
    currentOwner: string
    currentOwnerHint: string
    startedAt: string | null
    startedHint: string
    dueAt: string | null
    remainingLabel: string
    completed: number
    total: number
    percent: number
    progressLabel: string
  }
  instance: { id: string; status: string; currentStageId: string | null; stages: StageSummary[] } | null
  draft: boolean
  canManage: boolean
  canFormalize: boolean
  events: EventItem[]
  eventsTotal: number
  milestones: Array<{ label: string; value: string }>
}

interface EventItem {
  id: string
  description: string
  createdAt: string
  actor: { name: string; initials: string }
}

interface StageFile {
  id: string
  originalName: string
  sizeBytes: number
  uploadedAt: string
  uploadedByName: string
  replacedAt?: string | null
}

interface StageDetail {
  id: string
  sequence: number
  name: string
  description: string | null
  owner: string
  advanceRule: string
  status: string
  statusLabel: string
  startedAt: string | null
  dueAt: string | null
  completedAt: string | null
  blocks: Array<{ id: string; blockType: string; title: string | null; position: number; configuration: Record<string, unknown> }>
  execution: {
    answers?: Record<string, AnswerValue>
    checklist?: Record<string, boolean>
    observations?: Array<{ id: string; text: string; createdAt: string; createdByName: string }>
    approvals?: Array<{ id: string; personId: string; personName: string; status: string; decidedAt?: string | null; decidedByName?: string | null; comment?: string | null }>
    people?: Array<{ id: string; name: string; area?: string | null; role?: string | null }>
    files?: Record<string, StageFile[]>
  }
  requirementsSummary: {
    checklist: { done: number; total: number }
    form: { done: number; total: number }
    documents: { done: number; total: number }
    approvals: { done: number; total: number }
  }
  canEdit: boolean
  canComplete: boolean
  pendingRequirements: { blocking: string[] }
  deadline: DeadlineInfo | null
  submitAction: 'REVIEW' | 'COMPLETE'
  lockReason: string | null
}

const GROUPS: Array<{ key: string; types: BlockType[] }> = [
  { key: 'CONTENIDO', types: ['INSTRUCTIONS', 'DESCRIPTION'] },
  { key: 'CONTROL', types: ['PERSONNEL', 'DEADLINE', 'FORM', 'CHECKLIST', 'APPROVAL', 'NOTIFICATION', 'OBSERVATIONS'] },
  { key: 'FASE POSTERIOR', types: ['FILE_UPLOAD'] },
]

const ROLE_LABELS: Record<string, string> = {
  OWNER: 'Responsable principal',
  PARTICIPANT: 'Participante',
  REVIEWER: 'Revisor',
  APPROVER: 'Aprobador',
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return formatDate(value)
  return date.toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })
}

function formatBytes(size: number) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function fieldSpan(question: { responseType?: string; label?: string }) {
  const type = question.responseType || 'TEXT'
  const label = (question.label || '').toLowerCase()
  if (['NUMBER', 'CURRENCY', 'DATE', 'DATETIME'].includes(type)) return 'compact'
  if (type === 'TEXT' && /(conclus|descrip|sustento|observ|alcance|detalle)/.test(label)) return 'full'
  if (type === 'TEXT' && (question.label || '').length > 48) return 'full'
  if (['EMAIL', 'PHONE', 'URL', 'YES_NO'].includes(type)) return 'medium'
  return 'medium'
}

function hasContent(value: unknown) {
  return typeof value === 'string' ? value.trim().length > 0 : Boolean(value)
}

function blockVisible(block: StageDetail['blocks'][number]) {
  const config = block.configuration ?? {}
  if (block.blockType === 'INSTRUCTIONS' || block.blockType === 'DESCRIPTION') return hasContent(config.content)
  if (block.blockType === 'CHECKLIST') return Array.isArray(config.items) && config.items.length > 0
  if (block.blockType === 'FORM') return Array.isArray(config.questions) && config.questions.length > 0
  if (block.blockType === 'FILE_UPLOAD') return Array.isArray(config.documents) && config.documents.length > 0
  return true
}

function renderRichText(content: string) {
  const lines = content.split(/\r?\n/)
  const nodes: Array<{ type: 'p' | 'li'; text: string }> = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    if (/^[-*]\s+/.test(trimmed)) nodes.push({ type: 'li', text: trimmed.replace(/^[-*]\s+/, '') })
    else nodes.push({ type: 'p', text: trimmed })
  }
  return (
    <div className="exp-instructions">
      {nodes.map((node, index) => (node.type === 'li' ? <ul key={index}><li>{node.text}</li></ul> : <p key={index}>{node.text}</p>))}
    </div>
  )
}

export function ProcessExpedientePage() {
  const { processId = '' } = useParams()
  const navigate = useNavigate()
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManageSession = session?.permissions.includes('contracts.manage') ?? false
  const [data, setData] = useState<ExpedientePayload | null>(null)
  const [stage, setStage] = useState<StageDetail | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({})
  const [checklist, setChecklist] = useState<Record<string, boolean>>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [observation, setObservation] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [pendingOpen, setPendingOpen] = useState<string[] | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [history, setHistory] = useState<EventItem[]>([])
  const [personQuery, setPersonQuery] = useState('')
  const [personHits, setPersonHits] = useState<Array<{ id: string; name: string; area: string | null; jobTitle?: string | null }>>([])
  const [uploadProgress, setUploadProgress] = useState<string | null>(null)

  const canManage = Boolean(data?.canManage && canManageSession)
  const stages = data?.instance?.stages ?? []
  const currentStage = stages.find((item) => ['IN_PROGRESS', 'UNDER_REVIEW', 'OBSERVED', 'OVERDUE'].includes(item.status) || ['IN_PROGRESS', 'UNDER_REVIEW', 'OBSERVED'].includes(item.rawStatus)) ?? null
  const selectedSummary = stages.find((item) => item.id === selectedId) ?? null
  const editable = Boolean(canManage && stage?.canEdit && currentStage?.id === stage.id)

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(null), 2400)
  }

  async function loadExpediente(preferStageId?: string | null) {
    if (!data) setLoading(true)
    setError(null)
    try {
      const body = await apiClient.getJson(`/api/v1/contractual-processes/${processId}/expediente`)
      const payload = body as ExpedientePayload
      setData(payload)
      const nextId = preferStageId || selectedId || payload.instance?.currentStageId || payload.instance?.stages[0]?.id || null
      setSelectedId(nextId)
      if (nextId) await loadStage(nextId)
      else setStage(null)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo cargar el expediente precontractual.')
    } finally {
      setLoading(false)
    }
  }

  async function loadStage(stageId: string) {
    const body = await apiClient.getJson(`/api/v1/contract-flow-stages/${stageId}`)
    const detail = body as StageDetail
    setStage(detail)
    setAnswers(detail.execution.answers ?? {})
    setChecklist(detail.execution.checklist ?? {})
    setFieldErrors({})
  }

  useEffect(() => {
    void loadExpediente()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processId])

  useEffect(() => {
    if (!personQuery.trim() || !data?.process.company.id) {
      setPersonHits([])
      return
    }
    const handle = window.setTimeout(() => {
      void apiClient.getJson(`/api/v1/contractual-processes/staff?companyId=${data.process.company.id}&q=${encodeURIComponent(personQuery.trim())}`)
        .then((body) => setPersonHits(Array.isArray(body) ? body as typeof personHits : []))
        .catch(() => setPersonHits([]))
    }, 250)
    return () => window.clearTimeout(handle)
  }, [personQuery, data?.process.company.id])

  const groupedBlocks = useMemo(() => {
    const blocks = (stage?.blocks ?? []).filter(blockVisible).slice().sort((a, b) => a.position - b.position)
    return GROUPS.map((group) => ({
      ...group,
      blocks: blocks.filter((block) => group.types.includes(block.blockType as BlockType)),
    })).filter((group) => group.blocks.length > 0)
  }, [stage])

  function toggleBlock(id: string) {
    setCollapsed((current) => ({ ...current, [id]: !current[id] }))
  }

  function updateAnswer(key: string, value: AnswerValue) {
    setAnswers((current) => ({ ...current, [key]: value }))
    setFieldErrors((current) => {
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  function validateForm() {
    if (!stage) return true
    const errors: Record<string, string> = {}
    for (const block of stage.blocks.filter((item) => item.blockType === 'FORM')) {
      const questions = Array.isArray(block.configuration.questions)
        ? (block.configuration.questions as Array<{ id: string; label?: string; required?: boolean; responseType?: string; minLength?: number; maxLength?: number }>)
        : []
      for (const question of questions) {
        const key = `${block.id}:${question.id}`
        const value = answers[key]
        const empty = value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)
        if (question.required && empty) errors[key] = 'Este campo es obligatorio.'
        if (typeof value === 'string') {
          if (question.maxLength && value.length > question.maxLength) errors[key] = 'Supera la longitud máxima.'
          if (question.minLength && value.trim() && value.length < question.minLength) errors[key] = 'No alcanza la longitud mínima.'
          if (question.responseType === 'EMAIL' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors[key] = 'Ingrese un correo válido.'
          if (question.responseType === 'URL' && value && !/^https?:\/\//i.test(value)) errors[key] = 'Ingrese una URL válida.'
        }
      }
    }
    setFieldErrors(errors)
    return Object.keys(errors).length === 0
  }

  async function saveProgress() {
    if (!stage || !editable) return false
    if (!validateForm()) {
      setError('Revise los campos marcados antes de guardar.')
      return false
    }
    setBusy(true)
    try {
      await apiClient.patchJson(`/api/v1/contract-flow-stages/${stage.id}/execution`, { answers, checklist })
      await loadExpediente(stage.id)
      showToast('Avance guardado.')
      return true
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo guardar el avance.')
      return false
    } finally {
      setBusy(false)
    }
  }

  function pendingForSubmit() {
    if (!stage) return ['No hay una etapa seleccionada.']
    const pending: string[] = []
    if (!validateForm()) pending.push('Hay campos del formulario con errores o incompletos.')
    for (const block of stage.blocks) {
      if (block.blockType === 'CHECKLIST') {
        const items = Array.isArray(block.configuration.items) ? (block.configuration.items as Array<{ id: string; label?: string }>) : []
        const missing = items.filter((item) => !checklist[`${block.id}:${item.id}`])
        if (missing.length > 0 && stage.advanceRule !== 'OPTIONAL') pending.push(`Checklist incompleto: ${missing.map((item) => item.label || 'Ítem').join(', ')}.`)
      }
      if (block.blockType === 'FILE_UPLOAD') {
        const documents = Array.isArray(block.configuration.documents)
          ? (block.configuration.documents as Array<{ id: string; title?: string; required?: boolean }>)
          : []
        for (const document of documents) {
          const required = stage.advanceRule === 'ALL_REQUIREMENTS' || Boolean(document.required)
          const files = (stage.execution.files?.[`${block.id}:${document.id}`] ?? []).filter((file) => !file.replacedAt)
          if (required && files.length === 0) pending.push(`Falta el archivo: ${document.title || 'Requisito documental'}.`)
        }
      }
      if (block.blockType === 'OBSERVATIONS' && Boolean(block.configuration.requireObservation) && !(stage.execution.observations?.length)) {
        pending.push('Se exige registrar una observación.')
      }
    }
    return pending
  }

  async function submitStage() {
    if (!stage || !editable) return
    const saved = await saveProgress()
    if (!saved) return
    setBusy(true)
    try {
      const body = await apiClient.postJson(`/api/v1/contract-flow-stages/${stage.id}/submit`, {})
      const nextId = (body as { nextStageId?: string | null }).nextStageId ?? stage.id
      await loadExpediente(nextId)
      showToast(stage.submitAction === 'REVIEW' ? 'Etapa enviada a revisión.' : 'Etapa completada.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo enviar la etapa.')
    } finally {
      setBusy(false)
      setConfirmOpen(false)
    }
  }

  async function addObservation() {
    if (!stage || !editable || !observation.trim()) return
    setBusy(true)
    try {
      await apiClient.postJson(`/api/v1/contract-flow-stages/${stage.id}/observations`, { text: observation.trim() })
      setObservation('')
      await loadStage(stage.id)
      await loadExpediente(stage.id)
      showToast('Observación registrada.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo registrar la observación.')
    } finally {
      setBusy(false)
    }
  }

  async function decideApproval(approvalId: string, decision: 'APPROVED' | 'REJECTED') {
    if (!stage || !canManage) return
    setBusy(true)
    try {
      await apiClient.postJson(`/api/v1/contract-flow-stages/${stage.id}/approvals/${approvalId}/decision`, { decision })
      await loadExpediente(stage.id)
      showToast(decision === 'APPROVED' ? 'Aprobación registrada.' : 'Aprobación rechazada.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo registrar la decisión.')
    } finally {
      setBusy(false)
    }
  }

  async function savePeople(people: NonNullable<StageDetail['execution']['people']>) {
    if (!stage || !editable) return
    setBusy(true)
    try {
      await apiClient.patchJson(`/api/v1/contract-flow-stages/${stage.id}/people`, { people })
      await loadExpediente(stage.id)
      showToast('Asignación actualizada.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo actualizar la asignación.')
    } finally {
      setBusy(false)
    }
  }

  async function uploadFile(blockId: string, requirementId: string, file: File) {
    if (!stage || !editable) return
    setUploadProgress(`Cargando ${file.name}…`)
    setBusy(true)
    try {
      const form = new FormData()
      form.append('file', file)
      await apiClient.postForm(`/api/v1/contract-flow-stages/${stage.id}/files?blockId=${blockId}&requirementId=${requirementId}`, form)
      await loadExpediente(stage.id)
      showToast('Archivo cargado.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo cargar el archivo.')
    } finally {
      setBusy(false)
      setUploadProgress(null)
    }
  }

  async function downloadFile(file: StageFile) {
    if (!stage) return
    const blob = await apiClient.getBlob(`/api/v1/contract-flow-stages/${stage.id}/files/${file.id}`)
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = file.originalName
    link.click()
    URL.revokeObjectURL(url)
  }

  async function removeFile(fileId: string) {
    if (!stage || !editable) return
    setBusy(true)
    try {
      await apiClient.deleteJson(`/api/v1/contract-flow-stages/${stage.id}/files/${fileId}`)
      await loadExpediente(stage.id)
      showToast('Archivo eliminado.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'No se pudo eliminar el archivo.')
    } finally {
      setBusy(false)
    }
  }

  async function openHistory() {
    const body = await apiClient.getJson(`/api/v1/contractual-processes/${processId}/expediente/historial`)
    setHistory(((body as { items?: EventItem[] }).items) ?? [])
    setHistoryOpen(true)
  }

  const timelineCols = Math.max(1, stages.length)
  const completedCount = stages.filter((item) => item.rawStatus === 'COMPLETED').length
  const progressWidth = stages.length <= 1 ? 0 : Math.max(0, ((completedCount) / (stages.length - 1)) * 86)

  return (
    <Workspace title="Expediente precontractual">
      <div className="exp-page">
        <button type="button" className="exp-back" onClick={() => navigate('/modulos/contratos/seguimiento')}>← Volver a procesos contractuales</button>
        {loading ? <p className="exp-empty">Cargando expediente…</p> : null}
        {error ? <p className="exp-alert error">{error}</p> : null}
        {data ? (
          <>
            <header className="exp-head">
              <div>
                <div className="exp-eyebrow">EXPEDIENTE PRECONTRACTUAL</div>
                <h1>{data.process.code} · {data.process.counterpartyName}</h1>
                <p>{data.process.documentKind} {data.process.documentNumber} · Flujo: {data.flow.name} · Versión {data.flow.versionLabel}</p>
              </div>
              <div className="exp-head-right">
                <span className={`exp-status ${data.process.visualStatus === 'DELAYED' ? 'delayed' : data.process.visualStatus === 'PENDING_ACTION' ? 'pending' : ''}`}>● {data.process.visualStatusLabel}</span>
              </div>
            </header>

            <section className="exp-summary">
              <div className="exp-summary-card"><label>EMPRESA RESPONSABLE</label><b>{data.summary.companyName}</b><small>Empresa que gestiona el proceso</small></div>
              <div className="exp-summary-card"><label>RESPONSABLE ACTUAL</label><b>{data.summary.currentOwner}</b><small>{data.summary.currentOwnerHint}</small></div>
              <div className="exp-summary-card"><label>INICIO DEL PROCESO</label><b>{formatDate(data.summary.startedAt)}</b><small>{data.summary.startedHint}</small></div>
              <div className="exp-summary-card"><label>VENCIMIENTO DE ETAPA</label><b>{data.summary.dueAt ? formatDate(data.summary.dueAt) : 'Sin plazo configurado'}</b><small>{data.summary.remainingLabel}</small></div>
              <div className="exp-summary-card"><label>AVANCE GENERAL</label><b>{data.summary.progressLabel}</b><small>{data.summary.completed} etapas completadas</small></div>
            </section>

            {data.draft ? (
              <p className="exp-empty">Este proceso está en borrador. El expediente operativo se habilita cuando el flujo queda vinculado e iniciado.</p>
            ) : null}

            {data.instance ? (
              <section className="exp-timeline-wrap">
                <div className="exp-timeline-head">
                  <div>
                    <h2>Línea de tiempo del proceso</h2>
                    <p>Seleccione una etapa para consultar sus bloques, responsables, plazos y controles configurados.</p>
                  </div>
                  <span className="exp-progress-label">ETAPA {String(currentStage?.sequence ?? data.summary.completed).padStart(2, '0')} DE {String(data.summary.total).padStart(2, '0')} · {data.summary.percent}%</span>
                </div>
                <div className="exp-timeline" style={{ gridTemplateColumns: `repeat(${timelineCols}, minmax(0, 1fr))` }}>
                  <div className="exp-timeline-progress" style={{ width: `${progressWidth}%` }} />
                  {stages.map((item) => {
                    const done = item.rawStatus === 'COMPLETED'
                    const active = item.id === selectedId
                    const current = item.id === currentStage?.id
                    return (
                      <button
                        type="button"
                        key={item.id}
                        className={`exp-time-step ${done ? 'done' : ''} ${active ? 'active' : ''} ${current ? 'current' : ''} ${item.rawStatus === 'BLOCKED' || item.rawStatus === 'PENDING' ? 'blocked' : ''} ${item.status === 'OVERDUE' ? 'overdue' : ''}`}
                        onClick={() => {
                          setSelectedId(item.id)
                          void loadStage(item.id).catch((caught) => {
                            setError(caught instanceof ApiError ? caught.message : 'No se pudo cargar la etapa seleccionada.')
                          })
                        }}
                      >
                        <div className="exp-time-dot">{done ? '✓' : String(item.sequence).padStart(2, '0')}</div>
                        <b>{item.name}</b>
                        <small>{item.completedAt ? `${formatDate(item.completedAt)} · ` : ''}{item.statusLabel}</small>
                      </button>
                    )
                  })}
                </div>
              </section>
            ) : null}

            {data.canFormalize ? (
              <p className="exp-formalize">Todas las etapas obligatorias están completadas. La conversión a contrato formal se realiza con el proceso de formalización del sistema, no desde esta etapa.</p>
            ) : null}

            {stage && selectedSummary ? (
              <div className="exp-layout">
                <main className="exp-main">
                  <section className="exp-stage-banner">
                    <div className="exp-stage-banner-top">
                      <span className="exp-stage-kicker">{selectedSummary.id === currentStage?.id ? 'ETAPA ACTUAL' : 'ETAPA SELECCIONADA'} · {String(selectedSummary.sequence).padStart(2, '0')} / {String(selectedSummary.total).padStart(2, '0')}</span>
                      <span className={`exp-status ${selectedSummary.status === 'OVERDUE' ? 'overdue' : ''}`}>{selectedSummary.statusLabel}</span>
                    </div>
                    <h2>{stage.name}</h2>
                    <p>{stage.description || 'Sin descripción configurada para esta etapa.'}</p>
                    <div className="exp-stage-meta">
                      <span>Responsable: <b>{stage.owner}</b></span>
                      <span>Inicio: <b>{formatDate(stage.startedAt)}</b></span>
                      <span>Fecha límite: <b>{stage.dueAt ? formatDate(stage.dueAt) : 'Sin plazo configurado'}</b></span>
                      <span>Duración: <b>{stage.deadline?.duration ? `${stage.deadline.duration} ${stage.deadline.unitLabel.toLowerCase()}` : 'Sin duración configurada'}</b></span>
                    </div>
                  </section>

                  {selectedSummary.lockReason && selectedSummary.id !== currentStage?.id ? <p className="exp-lock">{selectedSummary.lockReason}</p> : null}

                  <section className="exp-section-card">
                    <div className="exp-section-title">
                      <div>
                        <h3>Contenido y actividades de la etapa</h3>
                        <p>Se muestran los bloques configurados en el flujo vinculado a este expediente.</p>
                      </div>
                      <span className="exp-section-tag">CONFIGURACIÓN DEL FLUJO · V{data.flow.versionLabel}</span>
                    </div>
                    {groupedBlocks.length === 0 ? (
                      <p className="exp-empty">Esta etapa no tiene bloques configurados en el flujo vinculado.</p>
                    ) : groupedBlocks.map((group) => (
                      <div className="exp-group" key={group.key}>
                        <div className="exp-group-label">{group.key}</div>
                        {group.blocks.map((block) => {
                          const library = BLOCK_LIBRARY.find((item) => item.type === block.blockType)
                          const closed = collapsed[block.id] ?? (group.blocks.length > 4 && !['INSTRUCTIONS', 'FORM', 'CHECKLIST', 'FILE_UPLOAD'].includes(block.blockType))
                          return (
                            <article className={`exp-block ${closed ? 'collapsed' : ''}`} key={block.id}>
                              <button type="button" className="exp-block-head" onClick={() => toggleBlock(block.id)}>
                                <span className="exp-block-icon">{library?.icon ?? '▣'}</span>
                                <span className="exp-block-title">
                                  <b>{block.title || library?.name || block.blockType}</b>
                                  <small>{library?.hint || 'Bloque configurado en el flujo.'}</small>
                                </span>
                                <span className={`exp-block-state ${blockStateClass(block, stage, checklist)}`}>{blockStateLabel(block, stage, checklist, answers)}</span>
                                <span className="exp-chevron">⌄</span>
                              </button>
                              <div className="exp-block-body">
                                {renderBlock(block)}
                              </div>
                            </article>
                          )
                        })}
                      </div>
                    ))}
                  </section>

                  <div className="exp-bottom">
                    <small>Guarde el avance antes de solicitar la revisión. El proceso solo podrá convertirse en contrato cuando se completen las etapas obligatorias.</small>
                    <div>
                      <button type="button" className="exp-btn" disabled={!editable || busy} onClick={() => void saveProgress()}>Guardar avance</button>
                      {canManage && stage.canComplete && selectedSummary.id === currentStage?.id ? (
                        <button
                          type="button"
                          className="exp-btn primary"
                          disabled={busy}
                          onClick={() => {
                            const pending = pendingForSubmit()
                            if (pending.length > 0) {
                              setPendingOpen(pending)
                              return
                            }
                            setConfirmOpen(true)
                          }}
                        >
                          {stage.submitAction === 'REVIEW' ? 'Enviar etapa a revisión →' : 'Completar etapa →'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </main>

                <aside className="exp-sidebar">
                  <section className="exp-sidecard">
                    <h3>Control de la etapa</h3>
                    <div className="exp-side-row"><span>Estado</span><b>{stage.statusLabel}</b></div>
                    <div className="exp-side-row"><span>Inicio</span><b>{formatDate(stage.startedAt)}</b></div>
                    <div className="exp-side-row"><span>Vencimiento</span><b>{stage.dueAt ? formatDate(stage.dueAt) : 'Sin plazo configurado'}</b></div>
                    <div className="exp-side-row"><span>Duración</span><b>{stage.deadline?.duration ? `${stage.deadline.duration} ${stage.deadline.unitLabel.toLowerCase()}` : 'Sin plazo configurado'}</b></div>
                    <div className="exp-side-row"><span>Prioridad</span><b>{data.process.priorityLabel}</b></div>
                    <div className="exp-side-row"><span>Tiempo</span><b>{stage.deadline?.remainingLabel || data.summary.remainingLabel}</b></div>
                  </section>
                  <section className="exp-sidecard">
                    <h3>Responsables de la etapa</h3>
                    {(stage.execution.people ?? []).length === 0 ? <p className="exp-field-help">Sin personal asignado</p> : (stage.execution.people ?? []).slice(0, 6).map((person, index) => (
                      <div className="exp-side-person" key={person.id}>
                        <span className="exp-person-mini">{initials(person.name)}</span>
                        <span><b>{person.name}</b><small>{ROLE_LABELS[person.role || (index === 0 ? 'OWNER' : 'PARTICIPANT')] || 'Participante'}{person.area ? ` · ${person.area}` : ''}</small></span>
                      </div>
                    ))}
                  </section>
                  <section className="exp-sidecard">
                    <h3>Actividad del expediente</h3>
                    <div className="exp-activity">
                      {data.events.length === 0 ? <p className="exp-field-help">Aún no hay actividad registrada.</p> : data.events.map((event) => (
                        <div className="exp-activity-item" key={event.id}>
                          <b>{event.description}</b>
                          <small>{formatDateTime(event.createdAt)} · {event.actor.name}</small>
                        </div>
                      ))}
                    </div>
                    {data.eventsTotal > data.events.length ? <button type="button" className="exp-btn" style={{ width: '100%', marginTop: 12 }} onClick={() => void openHistory()}>Ver historial completo</button> : null}
                  </section>
                  <section className="exp-sidecard">
                    <h3>Próximos hitos</h3>
                    {data.milestones.length === 0 ? <p className="exp-field-help">No hay hitos confirmados.</p> : data.milestones.map((item) => (
                      <div className="exp-side-row" key={item.label}><span>{item.label}</span><b>{item.value}</b></div>
                    ))}
                  </section>
                </aside>
              </div>
            ) : null}
          </>
        ) : null}

        {confirmOpen ? (
          <div className="exp-modal-back">
            <div className="exp-modal">
              <h3>{stage?.submitAction === 'REVIEW' ? 'Enviar etapa a revisión' : 'Completar etapa'}</h3>
              <p>Esta acción cambia el estado de la etapa. Confirme que los requisitos configurados están completos.</p>
              <div className="exp-modal-actions">
                <button type="button" className="exp-btn" onClick={() => setConfirmOpen(false)}>Cancelar</button>
                <button type="button" className="exp-btn primary" disabled={busy} onClick={() => void submitStage()}>Confirmar</button>
              </div>
            </div>
          </div>
        ) : null}

        {pendingOpen ? (
          <div className="exp-modal-back">
            <div className="exp-modal">
              <h3>Requisitos pendientes</h3>
              <ul>{pendingOpen.map((item) => <li key={item}>{item}</li>)}</ul>
              <div className="exp-modal-actions">
                <button type="button" className="exp-btn primary" onClick={() => setPendingOpen(null)}>Entendido</button>
              </div>
            </div>
          </div>
        ) : null}

        {historyOpen ? (
          <div className="exp-modal-back">
            <div className="exp-modal">
              <h3>Historial del expediente</h3>
              <div className="exp-activity">
                {history.map((event) => (
                  <div className="exp-activity-item" key={event.id}>
                    <b>{event.description}</b>
                    <small>{formatDateTime(event.createdAt)} · {event.actor.name}</small>
                  </div>
                ))}
              </div>
              <div className="exp-modal-actions">
                <button type="button" className="exp-btn" onClick={() => setHistoryOpen(false)}>Cerrar</button>
              </div>
            </div>
          </div>
        ) : null}

        {toast ? <div className="exp-toast">{toast}</div> : null}
        {uploadProgress ? <div className="exp-toast">{uploadProgress}</div> : null}
      </div>
    </Workspace>
  )

  function renderBlock(block: StageDetail['blocks'][number]) {
    if (!stage) return null
    const config = block.configuration ?? {}
    if (block.blockType === 'INSTRUCTIONS') return renderRichText(String(config.content ?? ''))
    if (block.blockType === 'DESCRIPTION') {
      const content = String(config.content ?? '')
      return (
        <div className="exp-desc-grid">
          <div><label>OBJETIVO</label><b>{content}</b></div>
        </div>
      )
    }
    if (block.blockType === 'PERSONNEL') {
      const people = stage.execution.people?.length
        ? stage.execution.people
        : (Array.isArray(config.people) ? (config.people as Array<{ id: string; name: string; area?: string | null; role?: string | null }>) : [])
      return (
        <>
          {people.length === 0 ? <p className="exp-field-help">Sin personal asignado</p> : (
            <div className="exp-people">
              {people.map((person, index) => (
                <div className="exp-person-chip" key={person.id}>
                  <span className="exp-person-mini">{initials(person.name)}</span>
                  <span>
                    <b>{person.name}</b>
                    <small>{ROLE_LABELS[person.role || (index === 0 ? 'OWNER' : 'PARTICIPANT')] || 'Participante'}{person.area ? ` · ${person.area}` : ''}</small>
                  </span>
                  {editable ? <button type="button" className="exp-btn" onClick={() => void savePeople(people.filter((item) => item.id !== person.id))}>Quitar</button> : null}
                </div>
              ))}
            </div>
          )}
          {editable ? (
            <>
              <div className="exp-search">
                <input className="exp-input" value={personQuery} onChange={(event) => setPersonQuery(event.target.value)} placeholder="Buscar personal para asignar" />
              </div>
              {personHits.length > 0 ? (
                <div className="exp-hits">
                  {personHits.map((hit) => (
                    <button
                      type="button"
                      key={hit.id}
                      onClick={() => {
                        if (people.some((person) => person.id === hit.id)) return
                        void savePeople([...people, { id: hit.id, name: hit.name, area: hit.area, role: people.length === 0 ? 'OWNER' : 'PARTICIPANT' }])
                        setPersonQuery('')
                      }}
                    >
                      {hit.name} <small>{hit.jobTitle || hit.area}</small>
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          ) : null}
        </>
      )
    }
    if (block.blockType === 'DEADLINE') {
      const deadline = stage.deadline
      return (
        <div className="exp-desc-grid">
          <div><label>FECHA DE INICIO</label><b>{formatDate(deadline?.startDate || stage.startedAt)}</b></div>
          <div><label>FECHA LÍMITE</label><b>{deadline?.endDate || stage.dueAt ? formatDate(deadline?.endDate || stage.dueAt) : 'Sin plazo configurado'}</b></div>
          <div><label>DURACIÓN</label><b>{deadline?.duration ?? '—'}</b></div>
          <div><label>UNIDAD DE CÓMPUTO</label><b>{deadline?.unitLabel || 'Sin unidad configurada'}</b></div>
          <div><label>TIEMPO RESTANTE O RETRASO</label><b>{deadline?.remainingLabel || 'Sin plazo configurado'}</b></div>
          <div><label>ESTADO DEL PLAZO</label><b>{deadline?.statusLabel || 'Sin plazo configurado'}</b></div>
        </div>
      )
    }
    if (block.blockType === 'FORM') {
      const questions = Array.isArray(config.questions)
        ? (config.questions as Array<{ id: string; label: string; responseType: string; required: boolean; options: string[]; helpText?: string }>)
        : []
      return (
        <div className="exp-form-grid">
          {questions.map((question) => {
            const key = `${block.id}:${question.id}`
            const value = answers[key]
            const span = fieldSpan(question)
            return (
              <div className={`exp-field ${span}`} key={question.id}>
                <label>{question.label} {question.required ? <em>Obligatorio</em> : null}</label>
                {renderQuestion(question, key, value ?? null)}
                {question.helpText ? <div className="exp-field-help">{question.helpText}</div> : null}
                {fieldErrors[key] ? <div className="exp-field-error">{fieldErrors[key]}</div> : null}
              </div>
            )
          })}
        </div>
      )
    }
    if (block.blockType === 'CHECKLIST') {
      const items = Array.isArray(config.items) ? (config.items as Array<{ id: string; label: string }>) : []
      const done = items.filter((item) => checklist[`${block.id}:${item.id}`]).length
      const percent = items.length === 0 ? 0 : Math.round((done / items.length) * 100)
      return (
        <>
          <div className="exp-checklist">
            {items.map((item) => {
              const key = `${block.id}:${item.id}`
              return (
                <label className="exp-check-row" key={item.id}>
                  <input
                    type="checkbox"
                    checked={Boolean(checklist[key])}
                    disabled={!editable}
                    onChange={(event) => setChecklist((current) => ({ ...current, [key]: event.target.checked }))}
                  />
                  <span>{item.label}<small className="exp-field-help">{checklist[key] ? 'Completado' : 'Pendiente'}</small></span>
                </label>
              )
            })}
          </div>
          <div className="exp-check-summary"><span>{done} de {items.length} completados</span><b>{percent}%</b></div>
          <div className="exp-mini-progress"><span style={{ width: `${percent}%` }} /></div>
        </>
      )
    }
    if (block.blockType === 'APPROVAL') {
      const approvals = stage.execution.approvals ?? []
      return (
        <div className="exp-approval">
          {approvals.length === 0 ? <p className="exp-field-help">No hay aprobadores configurados.</p> : approvals.map((item, index) => (
            <div className="exp-approval-row" key={item.id}>
              <div>
                <b>{item.personName}</b>
                <small>Orden {index + 1}{item.decidedAt ? ` · ${formatDateTime(item.decidedAt)}` : ''}{item.comment ? ` · ${item.comment}` : ''}</small>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span className={`exp-badge ${item.status === 'APPROVED' ? 'ok' : item.status === 'REJECTED' ? 'bad' : 'wait'}`}>{approvalLabel(item.status)}</span>
                {canManage && ['REQUESTED', 'PENDING'].includes(item.status) && stage.status === 'UNDER_REVIEW' ? (
                  <>
                    <button type="button" className="exp-btn" disabled={busy} onClick={() => void decideApproval(item.id, 'APPROVED')}>Aprobar</button>
                    <button type="button" className="exp-btn" disabled={busy} onClick={() => void decideApproval(item.id, 'REJECTED')}>Rechazar</button>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )
    }
    if (block.blockType === 'NOTIFICATION') {
      const people = Array.isArray(config.people) ? (config.people as Array<{ id: string; name: string }>) : []
      return (
        <>
          <div className="exp-recips">
            {people.length === 0 ? <span>Sin destinatarios configurados</span> : people.map((person) => <span key={person.id}>{person.name}</span>)}
          </div>
          <div className="exp-instructions">
            {String(config.message || 'La notificación se generará según los eventos y destinatarios configurados en el flujo. Este bloque es informativo.')}
          </div>
        </>
      )
    }
    if (block.blockType === 'OBSERVATIONS') {
      const items = [...(stage.execution.observations ?? [])].reverse()
      return (
        <>
          {editable ? (
            <>
              <textarea className="exp-input" rows={3} value={observation} onChange={(event) => setObservation(event.target.value)} placeholder="Escriba una observación para esta etapa…" />
              <button type="button" className="exp-btn" style={{ marginTop: 8 }} disabled={busy || !observation.trim()} onClick={() => void addObservation()}>+ Agregar observación</button>
            </>
          ) : null}
          <div className="exp-obs">
            {items.length === 0 ? <p className="exp-field-help">Aún no hay observaciones registradas.</p> : items.map((item) => (
              <div className="exp-obs-item" key={item.id}>
                <b>{item.createdByName}</b>
                <small>{formatDateTime(item.createdAt)}</small>
                <p>{item.text}</p>
              </div>
            ))}
          </div>
        </>
      )
    }
    if (block.blockType === 'FILE_UPLOAD') {
      const documents = Array.isArray(config.documents)
        ? (config.documents as Array<{ id: string; title: string; helpText: string; allowedExtensions: string[]; required: boolean; maxFiles?: number }>)
        : []
      const locked = !editable
      return (
        <>
          {locked ? <p className="exp-lock">{selectedSummary?.id === currentStage?.id ? 'No tiene permiso para cargar archivos en esta etapa.' : 'Estos requisitos se habilitan cuando la etapa está en curso.'}</p> : null}
          <div className="exp-file-requirements">
            {documents.map((document) => {
              const files = (stage.execution.files?.[`${block.id}:${document.id}`] ?? []).filter((file) => !file.replacedAt)
              const status = files.length > 0 ? 'Cargado' : 'Pendiente'
              return (
                <div className="exp-file-card" key={document.id}>
                  <div className="exp-file-top">
                    <span className="exp-file-icon">▤</span>
                    <div>
                      <b>{document.title || 'Requisito documental'}</b>
                      <small>{document.helpText || 'Adjunte el archivo solicitado por el flujo.'}</small>
                    </div>
                  </div>
                  <div className="exp-file-meta">
                    <span>{(document.allowedExtensions || []).join(', ') || 'Formatos según flujo'} · Máx. 10 MB</span>
                    <span>{document.required ? 'Obligatorio' : 'Opcional'} · {status}</span>
                  </div>
                  <div className="exp-file-list">
                    {files.map((file) => (
                      <div className="exp-file-item" key={file.id}>
                        <span>{file.originalName} · {formatBytes(file.sizeBytes)} · {formatDateTime(file.uploadedAt)}</span>
                        <span>
                          <button type="button" className="exp-btn" onClick={() => void downloadFile(file)}>Descargar</button>
                          {editable ? <button type="button" className="exp-btn" onClick={() => void removeFile(file.id)}>Quitar</button> : null}
                        </span>
                      </div>
                    ))}
                  </div>
                  {editable ? (
                    <label className="exp-btn" style={{ display: 'inline-block', marginTop: 8 }}>
                      ＋ {files.length > 0 && (document.maxFiles || 1) === 1 ? 'Reemplazar archivo' : 'Adjuntar archivo'}
                      <input
                        type="file"
                        hidden
                        onChange={(event) => {
                          const file = event.target.files?.[0]
                          if (file) void uploadFile(block.id, document.id, file)
                          event.target.value = ''
                        }}
                      />
                    </label>
                  ) : null}
                </div>
              )
            })}
          </div>
        </>
      )
    }
    return <p className="exp-field-help">Este bloque está configurado en el flujo.</p>
  }

  function renderQuestion(
    question: { responseType: string; options: string[]; required: boolean },
    key: string,
    value: AnswerValue,
  ) {
    const disabled = !editable
    if (question.responseType === 'OPTIONS') {
      return (
        <select className="exp-input" disabled={disabled} value={typeof value === 'string' ? value : ''} onChange={(event) => updateAnswer(key, event.target.value)}>
          <option value="">Seleccionar…</option>
          {question.options.filter(Boolean).map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      )
    }
    if (question.responseType === 'YES_NO') {
      return (
        <select className="exp-input" disabled={disabled} value={value === true || value === 'true' || value === 'Sí' ? 'Sí' : value === false || value === 'false' || value === 'No' ? 'No' : ''} onChange={(event) => updateAnswer(key, event.target.value === '' ? null : event.target.value === 'Sí')}>
          <option value="">Seleccionar…</option>
          <option value="Sí">Sí</option>
          <option value="No">No</option>
        </select>
      )
    }
    if (question.responseType === 'TEXT' && fieldSpan(question) === 'full') {
      return <textarea disabled={disabled} value={typeof value === 'string' ? value : ''} onChange={(event) => updateAnswer(key, event.target.value)} />
    }
    const inputType = question.responseType === 'NUMBER' || question.responseType === 'CURRENCY' ? 'number' : question.responseType === 'DATE' ? 'date' : question.responseType === 'DATETIME' ? 'datetime-local' : question.responseType === 'EMAIL' ? 'email' : question.responseType === 'URL' ? 'url' : 'text'
    return <input className="exp-input" disabled={disabled} type={inputType} value={typeof value === 'string' || typeof value === 'number' ? String(value) : ''} onChange={(event) => updateAnswer(key, event.target.value)} />
  }
}

function approvalLabel(status: string) {
  if (status === 'APPROVED') return 'Aprobado'
  if (status === 'REJECTED') return 'Rechazado'
  if (status === 'REQUESTED') return 'Pendiente'
  if (status === 'BLOCKED') return 'Bloqueado'
  if (status === 'OBSERVED') return 'Observado'
  return 'Pendiente'
}

function blockStateClass(block: StageDetail['blocks'][number], stage: StageDetail, checklist: Record<string, boolean>) {
  if (block.blockType === 'FILE_UPLOAD' && !stage.canEdit) return 'later'
  if (block.blockType === 'CHECKLIST') {
    const items = Array.isArray(block.configuration.items) ? block.configuration.items as Array<{ id: string }> : []
    const done = items.filter((item) => checklist[`${block.id}:${item.id}`]).length
    return done < items.length ? 'pending' : ''
  }
  if (block.blockType === 'APPROVAL' && (stage.execution.approvals ?? []).some((item) => item.status !== 'APPROVED')) return 'pending'
  return ''
}

function blockStateLabel(block: StageDetail['blocks'][number], stage: StageDetail, checklist: Record<string, boolean>, answers: Record<string, AnswerValue>) {
  if (block.blockType === 'INSTRUCTIONS') return 'Información'
  if (block.blockType === 'DESCRIPTION') return 'Información'
  if (block.blockType === 'PERSONNEL') return `${stage.execution.people?.length ?? 0} asignados`
  if (block.blockType === 'DEADLINE') return stage.deadline?.statusLabel || 'Configurado'
  if (block.blockType === 'FORM') {
    const questions = Array.isArray(block.configuration.questions) ? block.configuration.questions as Array<{ id: string }> : []
    const done = questions.filter((question) => {
      const value = answers[`${block.id}:${question.id}`]
      return value !== null && value !== undefined && value !== ''
    }).length
    return `${done} de ${questions.length} campos`
  }
  if (block.blockType === 'CHECKLIST') {
    const items = Array.isArray(block.configuration.items) ? block.configuration.items as Array<{ id: string }> : []
    const done = items.filter((item) => checklist[`${block.id}:${item.id}`]).length
    return `${done} de ${items.length} completados`
  }
  if (block.blockType === 'APPROVAL') {
    const approvals = stage.execution.approvals ?? []
    const done = approvals.filter((item) => item.status === 'APPROVED').length
    return done === approvals.length && approvals.length > 0 ? 'Aprobado' : 'Pendiente'
  }
  if (block.blockType === 'NOTIFICATION') return 'Configurada'
  if (block.blockType === 'OBSERVATIONS') return `${stage.execution.observations?.length ?? 0} registros`
  if (block.blockType === 'FILE_UPLOAD') return stage.canEdit ? 'Habilitado' : 'Bloqueado'
  return 'Configurado'
}
