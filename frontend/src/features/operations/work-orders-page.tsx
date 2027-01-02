import { useEffect, useState, type FormEvent } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { tx } from '../../shared/i18n/i18n.tsx'

interface OrderRow {
  id: string
  code: string
  workType: string
  status: string
  scheduledOn: string | null
  customer?: { displayName: string }
  tasks?: Array<{ id: string; title: string; status: string; assignments?: Array<{ employee: { firstName: string; lastName: string }; isPrimary: boolean }> }>
}

interface Performance {
  ordersByStatus: Record<string, number>
  tasksByStatus: Record<string, number>
  byEmployee: Array<{ employeeId: string; name: string; assigned: number; completed: number }>
  definitions: Record<string, string>
}

export function WorkOrdersPage() {
  const { load } = useSession()
  const session = load.phase === 'ready' ? load.session : null
  const canManage = session?.permissions.includes('work_orders.manage') ?? false
  const companies = session?.companies ?? []
  const [tab, setTab] = useState<'ordenes' | 'rendimiento'>('ordenes')
  const [companyId, setCompanyId] = useState(companies[0]?.companyId ?? '')
  const [rows, setRows] = useState<OrderRow[]>([])
  const [selected, setSelected] = useState<OrderRow | null>(null)
  const [performance, setPerformance] = useState<Performance | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({ customerId: '', serviceId: '', workType: 'INSTALLATION', description: '', expectedResult: '', scheduledOn: '', status: 'PLANNED' })
  const [taskForm, setTaskForm] = useState({ title: '', description: '', expectedResult: '', employeeIds: '' })

  async function reload() {
    if (!companyId) return
    const [orders, perf] = await Promise.all([
      apiClient.getJson(`/api/v1/work-orders?companyId=${companyId}`),
      apiClient.getJson(`/api/v1/work-performance?companyId=${companyId}`),
    ])
    setRows(Array.isArray(orders) ? orders.filter(isOrder) : [])
    if (isPerformance(perf)) setPerformance(perf)
  }

  useEffect(() => {
    void
  reload().catch((caught) => setError(caught instanceof ApiError ? caught.message : tx('No se pudieron cargar las órdenes.')))
  }, [companyId])

  async function open(id: string) {
    const body = await apiClient.getJson(`/api/v1/work-orders/${id}`)
    if (isOrder(body)) setSelected(body)
  }

  async function saveOrder(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      await apiClient.postJson('/api/v1/work-orders', {
        ...form,
        companyId,
        serviceId: form.serviceId || undefined,
      })
      setForm({ customerId: '', serviceId: '', workType: 'INSTALLATION', description: '', expectedResult: '', scheduledOn: '', status: 'PLANNED' })
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo crear la orden.'))
    }
  }

  async function saveTask(event: FormEvent) {
    event.preventDefault()
    if (!selected) return
    try {
      const employeeIds = taskForm.employeeIds.split(',').map((item) => item.trim()).filter(Boolean)
      await apiClient.postJson(`/api/v1/work-orders/${selected.id}/tasks`, {
        title: taskForm.title,
        description: taskForm.description,
        expectedResult: taskForm.expectedResult,
        employeeIds,
        primaryEmployeeId: employeeIds[0],
      })
      setTaskForm({ title: '', description: '', expectedResult: '', employeeIds: '' })
      await open(selected.id)
      await reload()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tx('No se pudo crear la tarea.'))
    }
  }

  return (
    <Workspace title={tx('Tareas y órdenes de trabajo')}>
      <section className="rounded-2xl border border-line bg-white p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-navy">{tx('Operación técnica')}</h2>
            <p className="mt-1 text-sm text-muted">{tx('Órdenes, tareas individuales/grupales y rendimiento derivado de datos reales. GPS, evidencias y actas móviles quedan con endpoints listos en modelo; la captura completa de app se valida aparte.')}</p>
          </div>
          <label className="text-sm text-navy">
            {tx('Empresa')}
            <select className="mt-1 h-10 rounded-lg border px-3" value={companyId} onChange={(event) => setCompanyId(event.target.value)}>
              {companies.map((company) => <option key={company.companyId} value={company.companyId}>{company.legalName}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === 'ordenes' ? 'bg-navy text-white' : 'border'}`} onClick={() => setTab('ordenes')}>{tx('Órdenes y tareas')}</button>
          <button type="button" className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === 'rendimiento' ? 'bg-navy text-white' : 'border'}`} onClick={() => setTab('rendimiento')}>{tx('Rendimiento')}</button>
        </div>
        {error ? <p className="mt-3 text-sm text-red-800">{error}</p> : null}

        {tab === 'ordenes' ? (
          <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
            <div className="space-y-2">
              {rows.map((row) => (
                <button key={row.id} type="button" className="block w-full rounded-xl border p-3 text-left" onClick={() => void
  open(row.id)}>
                  <p className="font-semibold text-navy">{row.code} · {row.customer?.displayName ?? tx('Cliente')}</p>
                  <p className="text-xs text-muted">{row.workType} · {row.status} · {row.scheduledOn || 'sin fecha'} · {(row.tasks?.length ?? 0)} tareas</p>
                </button>
              ))}
              {rows.length === 0 ? <p className="text-sm text-muted">{tx('Sin órdenes.')}</p> : null}
              {selected ? (
                <article className="rounded-xl border bg-[#F8FAFC] p-4">
                  <h3 className="font-semibold text-navy">{selected.code}</h3>
                  {(selected.tasks ?? []).map((task) => (
                    <div key={task.id} className="mt-2 rounded-lg border bg-white p-2 text-xs text-muted">
                      <p className="font-semibold text-navy">{task.title} · {task.status}</p>
                      <p>{(task.assignments ?? []).map((item) => `${item.employee.firstName} ${item.employee.lastName}${item.isPrimary ? tx(' (principal)') : ''}`).join(', ') || tx('Sin asignación')}</p>
                    </div>
                  ))}
                  {canManage ? (
                    <form className="mt-3 grid gap-2" onSubmit={(event) => void
  saveTask(event)}>
                      <input className="h-10 rounded-lg border px-3 text-sm" required placeholder={tx('Título de tarea')} value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} />
                      <input className="h-10 rounded-lg border px-3 text-sm" placeholder={tx('Resultado esperado')} value={taskForm.expectedResult} onChange={(event) => setTaskForm({ ...taskForm, expectedResult: event.target.value })} />
                      <input className="h-10 rounded-lg border px-3 text-sm" placeholder={tx('UUID técnicos separados por coma')} value={taskForm.employeeIds} onChange={(event) => setTaskForm({ ...taskForm, employeeIds: event.target.value })} />
                      <button className="h-10 rounded-lg border text-sm font-semibold" type="submit">{tx('Asignar tarea')}</button>
                    </form>
                  ) : null}
                </article>
              ) : null}
            </div>
            {canManage ? (
              <form className="grid gap-2 rounded-xl border p-3" onSubmit={(event) => void
  saveOrder(event)}>
                <p className="text-sm font-semibold text-navy">{tx('Nueva orden')}</p>
                <input className="h-10 rounded-lg border px-3 text-sm" required placeholder={tx('UUID cliente')} value={form.customerId} onChange={(event) => setForm({ ...form, customerId: event.target.value })} />
                <input className="h-10 rounded-lg border px-3 text-sm" placeholder={tx('UUID servicio (opcional)')} value={form.serviceId} onChange={(event) => setForm({ ...form, serviceId: event.target.value })} />
                <select className="h-10 rounded-lg border px-3 text-sm" value={form.workType} onChange={(event) => setForm({ ...form, workType: event.target.value })}>
                  <option value="INSTALLATION">{tx('Instalación')}</option>
                  <option value="MAINTENANCE">{tx('Mantenimiento')}</option>
                  <option value="REMOVAL">{tx('Retiro')}</option>
                  <option value="OTHER">{tx('Otro')}</option>
                </select>
                <input className="h-10 rounded-lg border px-3 text-sm" type="date" value={form.scheduledOn} onChange={(event) => setForm({ ...form, scheduledOn: event.target.value })} />
                <textarea className="min-h-16 rounded-lg border px-3 py-2 text-sm" placeholder={tx('Descripción')} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
                <textarea className="min-h-16 rounded-lg border px-3 py-2 text-sm" placeholder={tx('Resultado esperado')} value={form.expectedResult} onChange={(event) => setForm({ ...form, expectedResult: event.target.value })} />
                <button className="h-10 rounded-lg bg-navy text-sm font-semibold text-white" type="submit">{tx('Crear orden')}</button>
              </form>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-muted">{tx('Indicadores con definición visible. No se usan calificaciones subjetivas ni GPS como productividad.')}</p>
            <div className="grid gap-3 md:grid-cols-2">
              <article className="rounded-xl border p-3">
                <p className="text-sm font-semibold text-navy">{tx('Órdenes por estado')}</p>
                {Object.entries(performance?.ordersByStatus ?? {}).map(([status, count]) => <p key={status} className="text-xs text-muted">{status}: {count}</p>)}
              </article>
              <article className="rounded-xl border p-3">
                <p className="text-sm font-semibold text-navy">{tx('Tareas por estado')}</p>
                {Object.entries(performance?.tasksByStatus ?? {}).map(([status, count]) => <p key={status} className="text-xs text-muted">{status}: {count}</p>)}
              </article>
            </div>
            <article className="rounded-xl border p-3">
              <p className="text-sm font-semibold text-navy">{tx('Por técnico')}</p>
              <p className="text-xs text-muted">{performance?.definitions.assigned} / {performance?.definitions.completed}</p>
              {(performance?.byEmployee ?? []).map((item) => (
                <p key={item.employeeId} className="mt-1 text-xs text-muted">{item.name}: {item.assigned} {tx('asignadas ·')} {item.completed} completadas</p>
              ))}
              {(performance?.byEmployee ?? []).length === 0 ? <p className="text-xs text-muted">{tx('Sin asignaciones.')}</p> : null}
            </article>
          </div>
        )}
      </section>
    </Workspace>
  )
}

function isOrder(value: unknown): value is OrderRow {
  return typeof value === 'object' && value !== null && 'id' in value && 'code' in value
}
function isPerformance(value: unknown): value is Performance {
  return typeof value === 'object' && value !== null && 'ordersByStatus' in value && 'byEmployee' in value
}
