import { useState } from 'react'
import { useSession } from '../session/session.tsx'
import { Workspace } from '../shell/Workspace.tsx'
import { CompaniesDirectory } from './companies-directory.tsx'

export { SettingsPage } from './settings-page.tsx'
export { UsersPage } from './web-users-directory.tsx'
export { PersonnelPage } from './employee-pages.tsx'
export { DashboardPage } from './executive-dashboard.tsx'
export { AuditPage } from './audit-directory.tsx'
export { MobileAccessPage } from './mobile-access-page.tsx'

export function CompaniesPage() {
  const { load } = useSession()
  const canManage = load.phase === 'ready' && load.session.permissions.includes('companies.manage')
  const userId = load.phase === 'ready' ? load.session.user.id : ''
  const [title, setTitle] = useState('Empresas')
  return (
    <Workspace title={title}>
      <CompaniesDirectory
        canManage={canManage}
        userId={userId}
        onTitle={setTitle}
        canViewAreas={load.phase === 'ready' && load.session.permissions.includes('companies.view')}
      />
    </Workspace>
  )
}

export { ActivityCenterPage } from '../activity/activity-center-page.tsx'
