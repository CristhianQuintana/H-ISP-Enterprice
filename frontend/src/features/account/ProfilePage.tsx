import { useState } from 'react'
import { apiClient } from '../../app/configuration/api.ts'
import { ApiError } from '../../services/api/api-error.ts'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'

export function ProfilePage() {
  const { load, refresh } = useSession()
  const [error, setError] = useState<string | null>(null)
  if (load.phase !== 'ready') {
    return null
  }
  const session = load.session
  const active = session.companies.find((company) => company.companyId === session.activeCompanyId)
  const first = session.user.firstName.trim().charAt(0)
  const last = session.user.lastName.trim().charAt(0)

  return (
    <Workspace title="Perfil">
      <section className="max-w-2xl rounded-2xl border border-[#DCE2E8] bg-white p-6">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-tech text-xl font-semibold text-white" aria-hidden="true">
            {`${first}${last}`.toUpperCase()}
          </span>
          <div>
            <h2 className="text-2xl font-bold text-navy">{session.user.firstName} {session.user.lastName}</h2>
            <p className="text-sm text-muted">{session.roles[0]?.name ?? 'Usuario'}</p>
          </div>
        </div>
        <dl className="mt-6 grid gap-4 text-sm">
          <div>
            <dt className="font-semibold text-navy">Correo</dt>
            <dd className="mt-1 text-muted">{session.user.email}</dd>
          </div>
          <div>
            <dt className="font-semibold text-navy">Empresa de trabajo</dt>
            <dd className="mt-1">
              {session.companies.length > 1 ? (
                <select
                  className="h-11 rounded-lg border border-[#DCE2E8] bg-white px-3 text-sm text-ink"
                  value={session.activeCompanyId ?? ''}
                  aria-label="Empresa de trabajo"
                  onChange={(event) => {
                    setError(null)
                    void apiClient
                      .postJson('/api/v1/auth/company', { companyId: event.target.value })
                      .then(() => refresh())
                      .catch((caught: unknown) => {
                        setError(caught instanceof ApiError ? caught.message : 'No se pudo cambiar la empresa de trabajo.')
                      })
                  }}
                >
                  {session.companies.map((company) => (
                    <option key={company.companyId} value={company.companyId}>
                      {company.tradeName ?? company.legalName}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-muted">{active?.legalName ?? 'Sin empresa asignada'}</span>
              )}
            </dd>
          </div>
        </dl>
        {error ? <p role="alert" className="mt-4 text-sm text-red-800">{error}</p> : null}
      </section>
    </Workspace>
  )
}
