import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import {
  ActivityCenterPage,
  AuditPage,
  CompaniesPage,
  DashboardPage,
  MobileAccessPage,
  PersonnelPage,
  SettingsPage,
  UsersPage,
} from '../../features/administration/AdministrationPages.tsx'
import { ProfilePage } from '../../features/account/ProfilePage.tsx'
import { ActivateAccountPage } from '../../features/auth/ActivateAccountPage.tsx'
import { LoginPage } from '../../features/auth/LoginPage.tsx'
import { HomePage } from '../../features/home/HomePage.tsx'
import { CustomersPage, PendingModulePage } from '../../features/operations/OperationsPages.tsx'
import { PlatformStatusPage } from '../../features/platform-status/index.ts'
import { SessionProvider, useSession } from '../../features/session/session.tsx'
import { Workspace } from '../../features/shell/Workspace.tsx'

export function AppRouter() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/activar" element={<ActivateAccountPage />} />
          <Route element={<RequireSession />}>
            <Route path="/" element={<Navigate to="/inicio" replace />} />
            <Route path="/inicio" element={<Permit permission="home.view"><HomePage /></Permit>} />
            <Route path="/perfil" element={<ProfilePage />} />
            <Route path="/dashboard" element={<Permit permission="dashboard.view"><DashboardPage /></Permit>} />
            <Route path="/clientes" element={<Permit permission="customers.view"><CustomersPage /></Permit>} />
            <Route path="/empresas" element={<Permit permission="companies.view"><CompaniesPage /></Permit>} />
            <Route path="/usuarios" element={<Permit permission="users.view"><UsersPage /></Permit>} />
            <Route path="/usuarios-moviles" element={<Permit permission="users.mobile.view"><MobileAccessPage /></Permit>} />
            <Route path="/personal" element={<Permit permission="staff.view"><PersonnelPage /></Permit>} />
            <Route path="/auditoria" element={<Permit permission="audit.view"><AuditPage /></Permit>} />
            <Route path="/configuracion" element={<Permit permission="settings.view"><SettingsPage /></Permit>} />
            <Route path="/actividad" element={<Permit permission="notifications.view"><ActivityCenterPage /></Permit>} />
            <Route path="/estado" element={<Permit permission="platform.health"><Workspace title="Estado de la plataforma"><PlatformStatusPage /></Workspace></Permit>} />
            <Route path="/modulos/:code" element={<PendingModulePage />} />
          </Route>
        </Routes>
      </SessionProvider>
    </BrowserRouter>
  )
}

function RequireSession() {
  const { load } = useSession()
  if (load.phase === 'loading') {
    return <p className="p-8 text-sm text-muted">Comprobando sesión…</p>
  }
  if (load.phase === 'anonymous') {
    return <Navigate to="/login" replace />
  }
  return <Outlet />
}

function Permit({ permission, children }: { permission: string; children: ReactNode }) {
  const { load } = useSession()
  if (load.phase !== 'ready' || !load.session.permissions.includes(permission)) {
    return (
      <Workspace title="Acceso denegado">
        <p className="rounded-2xl border border-line bg-white p-6 text-sm text-muted">No tiene permiso para esta opción.</p>
      </Workspace>
    )
  }
  return children
}
