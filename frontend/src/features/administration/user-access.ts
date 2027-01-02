import { useEffect, useRef } from 'react'
import { ApiError } from '../../services/api/api-error.ts'
import type { RegistrationCompany, RegistrationModule, RegistrationPermission, RegistrationRole } from './user-registration.ts'
import { platformTimeZone } from '../../shared/platform-clock.ts'
import { tx } from '../../shared/i18n/i18n.tsx'

export interface AccessPermission extends RegistrationPermission {
  action: 'view' | 'manage' | 'edit' | 'delete'
}

export interface PendingWork {
  tasks: number
  workOrders: number
  contractualProcesses: number
  mobileAccess: boolean
}

export interface UserProfile {
  id: string
  firstName: string
  lastName: string
  username: string
  email: string
  phone: string | null
  isActive: boolean
  accountStatus: string
  activatedAt: string | null
  createdAt: string
  lastLoginAt: string | null
  emailVerified: boolean
  credentialMode: string | null
  authentication: string
  platforms: string[]
  globalAccess: boolean
  scopedAccess: boolean
  roleId: string | null
  roles: { id: string; code: string; name: string; description: string | null }[]
  roleAssignments: { roleId: string; roleName: string; companyId: string | null; companyName: string | null }[]
  companies: {
    companyId: string
    legalName: string
    tradeName: string | null
    code: string
    taxId: string | null
    isActive: boolean
    isDefault: boolean
  }[]
  defaultCompanyId: string | null
  permissions: string[]
  inheritedPermissions: string[]
  removedPermissions: string[]
  permissionCompanies: Record<string, string[]>
  localizedPermissions: string[]
  catalog: { permissions: AccessPermission[]; modules: RegistrationModule[] }
  employee: {
    id: string
    name: string
    documentType: string
    documentNumber: string
    jobTitle: string
    area: string | null
    company: string | null
  } | null
  canEdit: boolean
  editRestriction: string | null
  canEditAccess: boolean
  canEditEmail: boolean
  isSelf: boolean
  pending: Record<string, PendingWork>
  version: string | null
}

export interface UserEditData {
  profile: UserProfile
  options: {
    companies: RegistrationCompany[]
    roles: RegistrationRole[]
    permissions: AccessPermission[]
    modules: RegistrationModule[]
  }
}

export function accessError(error: unknown): string {
  return error instanceof ApiError ? error.message : tx('No se pudo completar la operación. Inténtelo nuevamente.')
}

export function accountState(profile: Pick<UserProfile, 'accountStatus' | 'isActive'>): { label: string; tone: string } {
  if (profile.accountStatus === 'PENDING_ACTIVATION')
  return { label: tx('Pendiente de activación'), tone: 'pending' }
  if (profile.accountStatus === 'SUSPENDED')
  return { label: tx('Suspendido'), tone: 'danger' }
  if (profile.accountStatus === 'INACTIVE' || !profile.isActive)
  return { label: tx('Desactivado'), tone: 'inactive' }
  return { label: tx('Activo'), tone: 'active' }
}

export function userDate(value: string | null, time = false): string {
  if (!value)
  return tx('Sin registro')
  const date = new Date(value)
  if (Number.isNaN(date.getTime()))
  return tx('Sin registro')
  return new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'medium',
    ...(time ? { timeStyle: 'short' as const } : {}),
    timeZone: platformTimeZone(),
  }).format(date)
}

export function initials(profile: Pick<UserProfile, 'firstName' | 'lastName'>): string {
  return `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase() || '—'
}

export function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`
}

export function pendingText(pending: PendingWork | undefined): string {
  if (!pending)
  return ''
  const items: string[] = []
  if (pending.tasks) items.push(countLabel(pending.tasks, 'tarea pendiente', 'tareas pendientes'))
  if (pending.workOrders) items.push(countLabel(pending.workOrders, 'orden de trabajo pendiente', 'órdenes de trabajo pendientes'))
  if (pending.contractualProcesses) items.push(countLabel(pending.contractualProcesses, 'proceso contractual abierto', 'procesos contractuales abiertos'))
  if (pending.mobileAccess) items.push('acceso móvil que se suspenderá')
  return items.join(', ')
}

/** Mantiene el foco dentro del diálogo superior y atiende Escape. */
export function useUserDialog(onEscape: () => void, active = true) {
  const ref = useRef<HTMLDivElement>(null)
  const escape = useRef(onEscape)
  useEffect(() => { escape.current = onEscape }, [onEscape])

  useEffect(() => {
    if (!active) return
    const root = ref.current
    if (!root) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusable = () => [...root.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], summary, [tabindex="0"]',
    )].filter((element) => element.getClientRects().length > 0)
    root.focus()
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        escape.current()
      } else if (event.key === 'Tab') {
        const items = focusable()
        if (items.length === 0) {
          event.preventDefault()
          root?.focus()
          return
        }
        const first = items[0]!
        const last = items[items.length - 1]!
        if (event.shiftKey && (document.activeElement === first || document.activeElement === root)) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && (document.activeElement === last || !root?.contains(document.activeElement))) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      if (previous?.isConnected) previous.focus()
    }
  }, [active])
  return ref
}
