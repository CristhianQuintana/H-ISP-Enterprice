import type { SessionState } from './session.tsx'
import { tx } from '../../shared/i18n/i18n.tsx'

export function accountName(session: SessionState): string {
  const local = session.user.email.split('@')[0]?.trim() ?? ''
  if (local) {
    return local
  }
  const person = `${session.user.firstName} ${session.user.lastName}`.trim()
  return person || tx('Usuario')
}

export function activeRoleName(session: SessionState): string {
  const general = session.roles.find((role) => role.code === 'general_administrator')
  if (general) {
    return general.name
  }
  const scoped = session.roles.find((role) => role.companyId === session.activeCompanyId)
  return scoped?.name ?? session.roles[0]?.name ?? tx('Usuario')
}
