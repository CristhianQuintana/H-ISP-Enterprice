import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'

const MODULE_TITLES: Record<string, string> = {
  servicios: 'Servicios y planes',
  contratos: 'Contratos',
  ordenes: 'Tareas y órdenes de trabajo',
  almacen: 'Almacén e inventario',
  proveedores: 'Proveedores',
  facturacion: 'Facturación',
  cobranza: 'Cobranza',
  reportes: 'Reportes',
}

const MODULE_PERMISSIONS: Record<string, string> = {
  servicios: 'services.view',
  contratos: 'contracts.view',
  ordenes: 'work_orders.view',
  almacen: 'warehouse.view',
  proveedores: 'suppliers.view',
  facturacion: 'billing.view',
  cobranza: 'collections.view',
  reportes: 'reports.view',
}

export function PendingModulePage() {
  const { code } = useParams()
  const { load } = useSession()
  const title = (code && MODULE_TITLES[code]) || 'Módulo'
  const permission = code ? MODULE_PERMISSIONS[code] : undefined
  const allowed = load.phase === 'ready' && permission !== undefined && load.session.permissions.includes(permission)
  if (!allowed) {
    return (
      <Workspace title="Acceso denegado">
        <p className="rounded-2xl border border-line bg-white p-6 text-sm text-muted">No tiene permiso para esta opción.</p>
      </Workspace>
    )
  }
  return (
    <Workspace title={title}>
      <section className="rounded-2xl border border-line bg-white p-6">
        <h2 className="text-xl font-bold text-navy">{title}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
          Esta opción ya forma parte de la navegación autorizada. Su operación se incorpora cuando el proceso de negocio correspondiente quede definido. No hay registros simulados.
        </p>
      </section>
    </Workspace>
  )
}

export function CustomersPage() {
  const [notice, setNotice] = useState('Consultando clientes…')
  useEffect(() => {
    let active = true
    void apiClient
      .getJson('/api/v1/customers')
      .then((body) => {
        if (active && isRecord(body) && typeof body.notice === 'string') {
          setNotice(body.notice)
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setNotice(caught instanceof ApiError ? caught.message : 'No se pudo consultar clientes.')
        }
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <Workspace title="Clientes">
      <section className="rounded-2xl border border-line bg-white p-6">
        <h2 className="text-xl font-bold text-navy">Clientes</h2>
        <p className="mt-2 text-sm text-muted">{notice}</p>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-canvas text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-3 py-3">Código</th>
                <th className="px-3 py-3">Cliente / Razón social</th>
                <th className="px-3 py-3">DNI / RUC</th>
                <th className="px-3 py-3">Empresa</th>
                <th className="px-3 py-3">Tipo</th>
                <th className="px-3 py-3 text-right">Saldo</th>
                <th className="px-3 py-3">Estado</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-muted">No hay clientes registrados.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </Workspace>
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
