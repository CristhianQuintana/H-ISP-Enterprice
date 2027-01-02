import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { formatDate, initials } from './types.ts'
import './follow-up.css'
import { tx } from '../../shared/i18n/i18n.tsx'

interface FollowUpPayload {
  contract: {
    id: string
    contractNumber: string
    documentTypeLabel: string
    objectDescription: string | null
    status: string
    statusLabel: string
    company: { id: string; name: string } | null
    counterpartyName: string | null
    serviceOrderNumber: string | null
    effectiveStartDate: string | null
    expirationDate: string | null
    amount: string | null
    currency: string | null
    internalOwnerLabel: string | null
  }
  instance: {
    id: string
    status: string
    statusLabel: string
    flowTemplate: { id: string; name: string; flowTypeLabel: string }
    version: { id: string; versionNumber: number }
    progress: { completed: number; total: number; percent: number }
    stages: Array<{
      id: string
      sequence: number
      name: string
      owner: string
      status: string
      statusLabel: string
      startedAt: string | null
      dueAt: string | null
    }>
  } | null
}

interface StageDetail {
  id: string
  sequence: number
  name: string
  description: string | null
  owner: string
  advanceRule: string
  advanceRuleLabel: string
  approvalMode: string | null
  status: string
  statusLabel: string
  startedAt: string | null
  dueAt: string | null
  blocks: Array<{
    id: string
    blockType: string
    title: string | null
    position: number
    configuration: Record<string, unknown>
  }>
  execution: {
    answers?: Record<string, string | boolean | null>
    checklist?: Record<string, boolean>
    observations?: Array<{ id: string; text: string; createdAt: string; createdByName: string }>
    approvals?: Array<{ id: string; personName: string; status: string; mode: string | null; comment?: string | null }>
    people?: Array<{ id: string; name: string; area?: string | null }>
  }
  requirementsSummary: {
    checklist: { done: number; total: number }
    form: { done: number; total: number }
    documents: { done: number; total: number }
    approvals: { done: number; total: number }
  }
  events: Array<{ id: string; description: string; createdAt: string; actor: { name: string; initials: string } }>
  canEdit: boolean
  canComplete: boolean
  pendingRequirements: { blocking: string[]; summary: StageDetail['requirementsSummary'] }
}

function nodeClass(status: string) {
  if (status === 'COMPLETED')
  return 'done'
  if (status === 'IN_PROGRESS' || status === 'UNDER_REVIEW')
  return 'current'
  if (status === 'OBSERVED')
  return 'observed'
  return ''
}

function displayOr(value: string | null | undefined, fallback = 'No registrado') {
  return value?.trim() ? value : fallback
}

function formatDateTime(value: string | null | undefined) {
  if (!value)
  return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
  return formatDate(value)
  return date.toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })
}

export function ContractFollowUpPage() {
  const { contractId = '' } = useParams()
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('contracts.manage') ?? false
  const [data, setData] = useState<FollowUpPayload | null>(null)
  const [stage, setStage] = useState<StageDetail | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Record<string, string | boolean | null>>({})
  const [checklist, setChecklist] = useState<Record<string, boolean>>({})
  const [observation, setObservation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  function showToast(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(null), 2200)
  }

  async function loadFollowUp(preferStageId?: string | null) {
    setError(null)
    const body = await apiClient.getJson(`/api/v1/commercial-contracts/${contractId}/follow-up`)
    const payload = body as FollowUpPayload
    setData(payload)
    const stages = payload.instance?.stages ?? []
    const preferred =
      (preferStageId && stages.find((item) => item.id === preferStageId)?.id)
      || stages.find((item) => item.status === 'IN_PROGRESS' || item.status === 'UNDER_REVIEW' || item.status === 'OBSERVED')?.id
      || stages[0]?.id
      || null
    setSelectedId(preferred)
    if (preferred)
  await loadStage(preferred)
    else setStage(null)
  }

  async function loadStage(stageId: string) {
    const body = await apiClient.getJson(`/api/v1/contract-flow-stages/${stageId}`)
    const detail = body as StageDetail
    setStage(detail)
    setAnswers({ ...(detail.execution.answers ?? {}) })
    setChecklist({ ...(detail.execution.checklist ?? {}) })
    setObservation('')
  }

  useEffect(() => {
    if (!contractId) return
    void
  loadFollowUp().catch((caught) => {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar el seguimiento.'))
    })
  }, [contractId])

  useEffect(() => {
    if (!selectedId) return
    void
  loadStage(selectedId).catch((caught) => {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo cargar la etapa.'))
    })
  }, [selectedId])

  const stageCounts = useMemo(() => {
    const stages = data?.instance?.stages ?? []
    return {
      done: stages.filter((item) => item.status === 'COMPLETED').length,
      current: stages.filter((item) => item.status === 'IN_PROGRESS' || item.status === 'UNDER_REVIEW').length,
      observed: stages.filter((item) => item.status === 'OBSERVED').length,
      pending: stages.filter((item) => item.status === 'PENDING' || item.status === 'BLOCKED').length,
    }
  }, [data])

  async function saveChanges() {
    if (!stage || !canManage) return
    setBusy(true)
    try {
      await apiClient.patchJson(`/api/v1/contract-flow-stages/${stage.id}/execution`, { answers, checklist })
      await loadStage(stage.id)
      showToast('Cambios guardados.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudieron guardar los cambios.'))
    } finally {
      setBusy(false)
    }
  }

  async function addObservation() {
    if (!stage || !observation.trim()) return
    setBusy(true)
    try {
      await apiClient.postJson(`/api/v1/contract-flow-stages/${stage.id}/observations`, { text: observation })
      await loadFollowUp(stage.id)
      showToast('Observación registrada.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo registrar la observación.'))
    } finally {
      setBusy(false)
    }
  }

  async function requestApproval() {
    if (!stage) return
    setBusy(true)
    try {
      await apiClient.postJson(`/api/v1/contract-flow-stages/${stage.id}/approvals/request`, {})
      await loadStage(stage.id)
      showToast('Solicitud de aprobación registrada.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo solicitar la aprobación.'))
    } finally {
      setBusy(false)
    }
  }

  async function decideApproval(approvalId: string, decision: 'APPROVED' | 'REJECTED') {
    if (!stage) return
    setBusy(true)
    try {
      await apiClient.postJson(`/api/v1/contract-flow-stages/${stage.id}/approvals/${approvalId}/decision`, { decision })
      await loadFollowUp(stage.id)
      showToast(decision === 'APPROVED' ? tx('Aprobación registrada.') : tx('Aprobación rechazada.'))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo registrar la decisión.'))
    } finally {
      setBusy(false)
    }
  }

  async function completeStage() {
    if (!stage) return
    setBusy(true)
    try {
      await saveChanges()
      const body = await apiClient.postJson(`/api/v1/contract-flow-stages/${stage.id}/complete`, {})
      const nextId = (body as { nextStageId?: string | null }).nextStageId ?? null
      await loadFollowUp(nextId || stage.id)
      showToast(nextId ? tx('Etapa completada. Se habilitó la siguiente.') : tx('Etapa completada. Flujo finalizado.'))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo completar la etapa.'))
    } finally {
      setBusy(false)
    }
  }

  const contract = data?.contract
  const instance = data?.instance
  const timelineCols = Math.max(1, instance?.stages.length ?? 1)

  return (
    <Workspace title={tx('Seguimiento del contrato')}>
      <div className="fu-page">
        <div className="fu-eyebrow">{tx('GESTIÓN CONTRACTUAL')}</div>
        <div className="fu-title-row">
          <div>
            <h1>{tx('Seguimiento del contrato')}</h1>
            <p>{tx('Controla el avance, revisa el contenido de cada etapa y registra las acciones correspondientes.')}</p>
          </div>
          <Link className="fu-btn" to="/modulos/contratos">{tx('← Volver a contratos')}</Link>
        </div>

        {error ? <p className="mb-3 text-sm text-red-600">{error}</p> : null}

        {!contract ? (
          <div className="fu-card fu-empty">{tx('Cargando seguimiento…')}</div>
        ) : (
          <>
            <section className="fu-card fu-overview">
              <div className="fu-overview-head">
                <div className="fu-contract-id">
                  <div className="fu-symbol">▤</div>
                  <div>
                    <h2>{contract.contractNumber}</h2>
                    <p>{contract.documentTypeLabel} · {displayOr(contract.objectDescription, 'Sin objeto registrado')}</p>
                  </div>
                </div>
                <div className="fu-pills">
                  <span className={`fu-pill ${contract.status === 'ACTIVE' ? 'green' : 'amber'}`}>● {contract.statusLabel}</span>
                  <span className={`fu-pill ${instance?.status === 'COMPLETED' ? 'green' : instance?.status === 'OBSERVED' ? 'amber' : 'blue'}`}>
                    {instance?.statusLabel ?? tx('SIN FLUJO')}
                  </span>
                </div>
              </div>
              <div className="fu-overview-grid">
                <div className="fu-overview-item"><small>{tx('Empresa prestadora')}</small><strong>{displayOr(contract.company?.name)}</strong><span>{tx('Empresa responsable')}</span></div>
                <div className="fu-overview-item"><small>{tx('Cliente / contraparte')}</small><strong>{displayOr(contract.counterpartyName)}</strong><span>{tx('Contraparte')}</span></div>
                <div className="fu-overview-item"><small>{tx('Orden de servicio')}</small><strong>{displayOr(contract.serviceOrderNumber)}</strong><span>{tx('Registro relacionado')}</span></div>
                <div className="fu-overview-item"><small>{tx('Inicio de vigencia')}</small><strong>{formatDate(contract.effectiveStartDate)}</strong><span>{tx('Fecha contractual')}</span></div>
                <div className="fu-overview-item">
                  <small>{tx('Vencimiento')}</small>
                  <strong>{formatDate(contract.expirationDate)}</strong>
                  <span>{contract.amount ? `${contract.currency ?? ''} ${contract.amount}` : tx('Importe no registrado')}</span>
                </div>
              </div>
              <div className="fu-overview-foot">
                {instance ? (
                  <>
                    <div className="fu-flow-ref">
                      <span className="fu-flow-icon">ƒ</span>
                      <div>
                        <b>{tx('Flujo asociado:')} {instance.flowTemplate.name}</b>
                        <small>{instance.flowTemplate.flowTypeLabel} {tx('· Versión v')}{instance.version.versionNumber} · {instance.progress.total} etapas</small>
                      </div>
                    </div>
                    <div className="fu-progress">
                      <div className="fu-progress-track"><i style={{ width: `${instance.progress.percent}%` }} /></div>
                      <b>{instance.progress.completed} de {instance.progress.total} {tx('etapas ·')} {instance.progress.percent}%</b>
                    </div>
                  </>
                ) : (
                  <div className="fu-flow-ref">
                    <span className="fu-flow-icon">!</span>
                    <div>
                      <b>{tx('Sin flujo asociado')}</b>
                      <small>{tx('No hay instancia de ejecución. Regularice la plantilla vinculada al contrato.')}</small>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {instance ? (
              <>
                <div className="fu-section-head">
                  <div>
                    <h3>{tx('Ruta de ejecución')}</h3>
                    <p>{tx('Selecciona una etapa para consultar sus datos, responsables, requisitos y actividad.')}</p>
                  </div>
                  <span className="text-[9px] text-[#84959f]">{tx('Flujo:')} {instance.flowTemplate.name}</span>
                </div>

                <section className="fu-card fu-timeline-card">
                  <div className="fu-timeline-top">
                    <b>{tx('SECUENCIA DE ETAPAS')}</b>
                    <span>{stageCounts.done} {tx('completadas ·')} {stageCounts.current} {tx('en curso ·')} {stageCounts.pending} pendientes{stageCounts.observed ? tx(' · {v0} observadas', { v0: stageCounts.observed }) : ''}</span>
                  </div>
                  <div className="fu-timeline-scroll">
                    <div className="fu-timeline" style={{ gridTemplateColumns: tx('repeat({v0}, minmax(110px, 1fr))', { v0: timelineCols }) }}>
                      {instance.stages.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className={`fu-step-node ${nodeClass(item.status)} ${selectedId === item.id ? 'selected' : ''}`}
                          onClick={() => setSelectedId(item.id)}
                        >
                          <span className="fu-node-circle">
                            {item.status === 'COMPLETED' ? '✓' : String(item.sequence + 1).padStart(2, '0')}
                          </span>
                          <span className="fu-node-title">{item.name}</span>
                          <span className="fu-node-meta">{item.owner}</span>
                          <span className="fu-node-status">{item.statusLabel}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="fu-legend">
                    <span className="done"><i />{tx('Completada')}</span>
                    <span className="current"><i />{tx('En curso')}</span>
                    <span><i />{tx('Pendiente')}</span>
                    <span className="observed"><i />{tx('Observada / requiere atención')}</span>
                  </div>
                </section>

                {stage ? (
                  <>
                    <div className="fu-detail-layout">
                      <section className="fu-card fu-step-content">
                        <div className="fu-step-head">
                          <div className="fu-step-heading">
                            <div className="fu-step-index">{String(stage.sequence + 1).padStart(2, '0')}</div>
                            <div>
                              <h3>{stage.name}</h3>
                              <p>{displayOr(stage.description, 'Sin objetivo configurado')}</p>
                            </div>
                          </div>
                          <span className={`fu-pill ${stage.status === 'COMPLETED' ? 'green' : stage.status === 'OBSERVED' ? 'amber' : 'blue'}`}>
                            {stage.statusLabel}
                          </span>
                        </div>
                        <div className="fu-step-body">
                          {stage.blocks.length === 0 ? (
                            <div className="fu-block">{tx('No se configuraron apartados adicionales para esta etapa.')}</div>
                          ) : null}
                          {stage.blocks.map((block) => (
                            <StageBlock
                              key={block.id}
                              block={block}
                              canEdit={stage.canEdit && canManage}
                              answers={answers}
                              checklist={checklist}
                              execution={stage.execution}
                              approvalMode={stage.approvalMode}
                              onAnswer={(key, value) => setAnswers((current) => ({ ...current, [key]: value }))}
                              onCheck={(key, value) => setChecklist((current) => ({ ...current, [key]: value }))}
                              onDecide={(approvalId, decision) => void
  decideApproval(approvalId, decision)}
                              onRequestApproval={() => void
  requestApproval()}
                            />
                          ))}
                          {stage.canEdit && canManage ? (
                            <div className="fu-block">
                              <div className="fu-block-head"><b>{tx('Registrar observación')}</b><span className="fu-block-type">{'OBSERVACIONES'}</span></div>
                              <div className="fu-field">
                                <textarea value={observation} onChange={(event) => setObservation(event.target.value)} placeholder={tx('Describe la incidencia o nota de seguimiento...')} />
                              </div>
                              {(stage.execution.observations ?? []).length > 0 ? (
                                <div className="mt-3 space-y-2">
                                  {(stage.execution.observations ?? []).slice().reverse().map((item) => (
                                    <div key={item.id} className="text-[9px] text-[#657d8b] border-t border-[#edf1f3] pt-2">
                                      <b>{item.createdByName}</b> · {formatDateTime(item.createdAt)}
                                      <div className="mt-1">{item.text}</div>
                                    </div>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </section>

                      <aside className="fu-sidebar">
                        <section className="fu-card fu-side">
                          <h4>{tx('Resumen de la etapa')}</h4>
                          <div className="fu-side-row"><span>{tx('Responsable')}</span><b>{stage.owner}</b></div>
                          <div className="fu-side-row"><span>{tx('Fecha de inicio')}</span><b>{formatDateTime(stage.startedAt)}</b></div>
                          <div className="fu-side-row"><span>{tx('Fecha límite')}</span><b>{stage.dueAt ? formatDateTime(stage.dueAt) : tx('Sin plazo definido')}</b></div>
                          <div className="fu-side-row"><span>{tx('Estado')}</span><b>{stage.statusLabel}</b></div>
                          <div className="fu-side-row">
                            <span>{tx('Requisitos')}</span>
                            <b>
                              CL {stage.requirementsSummary.checklist.done}/{stage.requirementsSummary.checklist.total}
                              {' · '}F {stage.requirementsSummary.form.done}/{stage.requirementsSummary.form.total}
                              {' · '}A {stage.requirementsSummary.approvals.done}/{stage.requirementsSummary.approvals.total}
                            </b>
                          </div>
                        </section>
                        <section className="fu-card fu-side fu-rule">
                          <div className="fu-rule-icon">✓</div>
                          <strong>{tx('Regla de avance')}</strong>
                          <p>{stage.advanceRuleLabel}</p>
                        </section>
                        <section className="fu-card fu-side">
                          <h4>{tx('Actividad reciente')}</h4>
                          <div className="fu-activity">
                            {stage.events.length === 0 ? (
                              <div className="fu-activity-copy"><small>{tx('Aún no hay actividad registrada en esta etapa.')}</small></div>
                            ) : (
                              stage.events.map((event) => (
                                <div className="fu-activity-item" key={event.id}>
                                  <span className="fu-activity-dot">{event.actor.initials}</span>
                                  <div className="fu-activity-copy">
                                    <b>{event.description}</b>
                                    <small>{event.actor.name} · {formatDateTime(event.createdAt)}</small>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </section>
                      </aside>
                    </div>

                    <section className="fu-card fu-actionbar">
                      <div className="fu-action-note">
                        {stage.status === 'PENDING'
                          ? tx('Esta etapa depende de completar la anterior.')
                          : stage.status === 'COMPLETED'
                            ? tx('Etapa cerrada. Consulte el historial para trazabilidad.')
                            : stage.pendingRequirements.blocking.length > 0
                              ? tx('Pendiente: {v0}', { v0: stage.pendingRequirements.blocking.join(' ') })
                              : tx('Puede guardar avances o completar la etapa cuando se cumplan los requisitos.')}
                      </div>
                      <div className="fu-action-buttons">
                        {stage.status === 'PENDING' ? (
                          <button type="button" className="fu-btn" disabled>{tx('Etapa bloqueada hasta completar la anterior')}</button>
                        ) : null}
                        {stage.canEdit && canManage ? (
                          <>
                            <button type="button" className="fu-btn" disabled={busy} onClick={() => void
  saveChanges()}>{tx('Guardar cambios')}</button>
                            <button type="button" className="fu-btn" disabled={busy || !observation.trim()} onClick={() => void
  addObservation()}>{tx('Registrar observación')}</button>
                            {stage.approvalMode === 'EMAIL' || stage.advanceRule === 'APPROVAL' ? (
                              <button type="button" className="fu-btn soft" disabled={busy} onClick={() => void
  requestApproval()}>{tx('Solicitar aprobación')}</button>
                            ) : null}
                            {stage.canComplete ? (
                              <button
                                type="button"
                                className="fu-btn primary"
                                disabled={busy || stage.pendingRequirements.blocking.length > 0}
                                onClick={() => void
  completeStage()}
                              >
                                {tx('✓ Completar etapa')}
                              </button>
                            ) : null}
                          </>
                        ) : null}
                        {stage.status === 'COMPLETED' ? (
                          <button type="button" className="fu-btn" onClick={() => showToast('Consulte la actividad registrada en el panel lateral.')}>
                            {tx('Ver registro de cierre')}
                          </button>
                        ) : null}
                      </div>
                    </section>
                  </>
                ) : null}
              </>
            ) : null}
          </>
        )}
        <div className={`fu-toast ${toast ? 'show' : ''}`}>{toast}</div>
      </div>
    </Workspace>
  )
}

function StageBlock({
  block,
  canEdit,
  answers,
  checklist,
  execution,
  approvalMode,
  onAnswer,
  onCheck,
  onDecide,
  onRequestApproval,
}: {
  block: StageDetail['blocks'][number]
  canEdit: boolean
  answers: Record<string, string | boolean | null>
  checklist: Record<string, boolean>
  execution: StageDetail['execution']
  approvalMode: string | null
  onAnswer: (key: string, value: string | boolean | null) => void
  onCheck: (key: string, value: boolean) => void
  onDecide: (approvalId: string, decision: 'APPROVED' | 'REJECTED') => void
  onRequestApproval: () => void
}) {
  const config = block.configuration ?? {}
  const title = block.title || tx('Apartado')

  if (block.blockType === 'INSTRUCTIONS' || block.blockType === 'DESCRIPTION') {
    return (
      <section className={`fu-block ${block.blockType === 'INSTRUCTIONS' ? 'instruction' : ''}`}>
        <div className="fu-block-head">
          <b>{title}</b>
          <span className="fu-block-type">{block.blockType === 'INSTRUCTIONS' ? 'INSTRUCCIONES' : tx('DESCRIPCIÓN')}</span>
        </div>
        <p className="text-[10px] text-[#657d8b] leading-relaxed whitespace-pre-wrap m-0">{String(config.content ?? '')}</p>
      </section>
    )
  }

  if (block.blockType === 'PERSONNEL') {
    const people = execution.people?.length
      ? execution.people
      : Array.isArray(config.people) ? (config.people as Array<{ id: string; name: string; area?: string | null }>) : []
  return (
      <section className="fu-block">
        <div className="fu-block-head"><b>{title}</b><span className="fu-block-type">{tx('ASIGNACIÓN')}</span></div>
        <div className="fu-person-list">
          {people.length === 0 ? <span className="text-[9px] text-[#8a9aa4]">{tx('Sin personal asignado')}</span> : null}
          {people.map((person) => (
            <span className="fu-person" key={person.id}>
              <i>{initials(person.name)}</i>
              {person.name}{person.area ? ` · ${person.area}` : ''}
            </span>
          ))}
        </div>
      </section>
    )
  }

  if (block.blockType === 'DEADLINE') {
    return (
      <section className="fu-block">
        <div className="fu-block-head"><b>{title}</b><span className="fu-block-type">PLAZO</span></div>
        <div className="fu-field-grid">
          <div className="fu-field"><label>{tx('Inicio configurado')}</label><input disabled value={String(config.startDate || tx('No definido'))} /></div>
          <div className="fu-field"><label>{tx('Fin configurado')}</label><input disabled value={String(config.endDate || tx('No definido'))} /></div>
          <div className="fu-field"><label>{tx('Unidad')}</label><input disabled value={String(config.unit || '—')} /></div>
        </div>
      </section>
    )
  }

  if (block.blockType === 'CHECKLIST') {
    const items = Array.isArray(config.items) ? (config.items as Array<{ id: string; label: string }>) : []
    const done = items.filter((item) => checklist[`${block.id}:${item.id}`]).length
    return (
      <section className="fu-block">
        <div className="fu-block-head">
          <b>{title}</b>
          <span className="text-[8px] text-[#8797a1]">{done} / {items.length} completados</span>
        </div>
        <div className="fu-check">
          {items.map((item) => {
            const key = `${block.id}:${item.id}`
            const checked = Boolean(checklist[key])
            return (
              <label key={item.id} className={`fu-check-row ${checked ? 'done' : ''}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!canEdit}
                  onChange={(event) => onCheck(key, event.target.checked)}
                />
                <span>{item.label || tx('Ítem')}</span>
              </label>
            )
          })}
        </div>
      </section>
    )
  }

  if (block.blockType === 'FORM') {
    const questions = Array.isArray(config.questions)
      ? (config.questions as Array<{ id: string; label: string; responseType: string; required?: boolean; options?: string[] }>) : []
  return (
      <section className="fu-block">
        <div className="fu-block-head"><b>{title}</b><span className="fu-block-type">{'FORMULARIO'}</span></div>
        <div className="fu-field-grid">
          {questions.map((question) => {
            const key = `${block.id}:${question.id}`
            const value = answers[key]
            return (
              <div className="fu-field" key={question.id}>
                <label>{question.label || tx('Pregunta')}{question.required ? ' *' : ''}</label>
                {question.responseType === 'YES_NO' ? (
                  <select
                    disabled={!canEdit}
                    value={value === true || value === 'true' || value === 'Sí' ? tx('Sí') : value === false || value === 'false' || value === 'No' ? tx('No') : ''}
                    onChange={(event) => onAnswer(key, event.target.value || null)}
                  >
                    <option value="">{tx('Seleccione')}</option>
                    <option value="Sí">{tx('Sí')}</option>
                    <option value="No">{tx('No')}</option>
                  </select>
                ) : question.responseType === 'OPTIONS' ? (
                  <select
                    disabled={!canEdit}
                    value={String(value ?? '')}
                    onChange={(event) => onAnswer(key, event.target.value || null)}
                  >
                    <option value="">{tx('Seleccione')}</option>
                    {(question.options ?? []).filter(Boolean).map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                ) : (
                  <textarea
                    disabled={!canEdit}
                    value={String(value ?? '')}
                    onChange={(event) => onAnswer(key, event.target.value)}
                  />
                )}
              </div>
            )
          })}
        </div>
      </section>
    )
  }

  if (block.blockType === 'APPROVAL') {
    const approvals = execution.approvals ?? []
    return (
      <section className="fu-block">
        <div className="fu-block-head"><b>{title}</b><span className="fu-block-type">{tx('APROBACIÓN')}</span></div>
        {approvals.length === 0 ? <p className="text-[9px] text-[#8a9aa4] m-0">{tx('Sin aprobadores configurados.')}</p> : null}
        {approvals.map((item) => (
          <div className="fu-approval" key={item.id}>
            <div>
              <b>{item.personName}</b>
              <small>{item.mode || approvalMode || tx('Manual')} · {item.comment || tx('Pendiente de decisión')}</small>
            </div>
            <span className={`fu-approval-state ${item.status === 'APPROVED' ? 'ok' : ''}`}>{item.status}</span>
          </div>
        ))}
        {canEdit ? (
          <div className="flex gap-2 flex-wrap mt-2">
            <button type="button" className="fu-btn soft" onClick={onRequestApproval}>{tx('Solicitar aprobación')}</button>
            {approvals.filter((item) => item.status !== 'APPROVED').map((item) => (
              <button key={`ok-${item.id}`} type="button" className="fu-btn" onClick={() => onDecide(item.id, 'APPROVED')}>
                {tx('Registrar aprobación ·')} {item.personName}
              </button>
            ))}
          </div>
        ) : null}
      </section>
    )
  }

  if (block.blockType === 'NOTIFICATION') {
    const people = Array.isArray(config.people) ? (config.people as Array<{ id: string; name: string }>) : []
  return (
      <section className="fu-block">
        <div className="fu-block-head"><b>{title}</b><span className="fu-block-type">{tx('NOTIFICACIÓN')}</span></div>
        <p className="text-[9px] text-[#758b98] m-0 mb-2">{String(config.message || tx('Se notificará a los destinatarios al completar la etapa.'))}</p>
        <div className="fu-person-list">
          {people.map((person) => (
            <span className="fu-person" key={person.id}><i>{initials(person.name)}</i>{person.name}</span>
          ))}
        </div>
      </section>
    )
  }

  if (block.blockType === 'OBSERVATIONS') {
    return (
      <section className="fu-block">
        <div className="fu-block-head"><b>{title}</b><span className="fu-block-type">{'OBSERVACIONES'}</span></div>
        <p className="text-[9px] text-[#8a9aa4] m-0">
          {config.requireObservation ? tx('Exige observación para cerrar la etapa.') : tx('Las observaciones se registran en el historial de la etapa.')}
        </p>
      </section>
    )
  }

  if (block.blockType === 'FILE_UPLOAD') {
    const documents = Array.isArray(config.documents)
      ? (config.documents as Array<{ id: string; title: string; helpText?: string; allowedExtensions?: string[]; required?: boolean }>) : []
  return (
      <section className="fu-block">
        <div className="fu-block-head"><b>{title}</b><span className="fu-block-type">{tx('SUBIR ARCHIVO')}</span></div>
        {documents.map((document) => (
          <div className="fu-file" key={document.id}>
            <span className="fu-symbol" style={{ width: 30, height: 30, fontSize: 11 }}>PDF</span>
            <div className="flex-1">
              <b className="block text-[9px] text-[#506b7d]">{document.title || tx('Documento')}</b>
              <small className="text-[8px] text-[#93a1a9]">
                {(document.allowedExtensions ?? []).join(', ') || tx('Formatos no definidos')}
                {' · '}
                {document.required ? tx('Obligatorio') : tx('Opcional')}
                {document.helpText ? ` · ${document.helpText}` : ''}
              </small>
            </div>
            <span className="text-[8px] text-[#a67a37] font-extrabold">{tx('Pendiente')}</span>
          </div>
        ))}
        <p className="text-[8px] text-[#91a0a9] m-0 mt-2">{tx('La carga documental se habilitará según el alcance del módulo de archivos.')}</p>
      </section>
    )
  }

  return null
}
