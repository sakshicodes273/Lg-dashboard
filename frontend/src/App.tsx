import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DashboardLayout } from './layouts/DashboardLayout'
import { SuperAdminLayout } from './layouts/SuperAdminLayout'
import {
  canAccessModule,
  canAccessPlatformModule,
  organizationNavigation,
  roleHome,
  superAdminNavigation,
  type AppRole,
} from './navigation'
import { Login } from './pages/Login'
import { ModuleLanding } from './pages/ModuleLanding'
import { Register } from './pages/Register'

const Dashboard = lazy(() => import('./pages/Dashboard').then(({ Dashboard: page }) => ({ default: page })))
const BillingLedger = lazy(() => import('./pages/BillingLedger').then(({ BillingLedger: page }) => ({ default: page })))
const Resources = lazy(() => import('./pages/Resources').then(({ Resources: page }) => ({ default: page })))
const SuperAdminOverview = lazy(() => import('./pages/SuperAdminOverview').then(({ SuperAdminOverview: page }) => ({ default: page })))
const OrganizationManagement = lazy(() => import('./pages/OrganizationManagement').then(({ OrganizationManagement: page }) => ({ default: page })))
const OrganizationDetails = lazy(() => import('./pages/OrganizationDetails').then(({ OrganizationDetails: page }) => ({ default: page })))
const Notifications = lazy(() => import('./pages/Notifications').then(({ Notifications: page }) => ({ default: page })))
const OrganizationSettings = lazy(() => import('./pages/OrganizationSettings').then(({ OrganizationSettings: page }) => ({ default: page })))
const HelpCenter = lazy(() => import('./pages/HelpCenter').then(({ HelpCenter: page }) => ({ default: page })))
const OrganizationTeam = lazy(() => import('./pages/OrganizationTeam').then(({ OrganizationTeam: page }) => ({ default: page })))
const UserManagement = lazy(() => import('./pages/UserManagement').then(({ UserManagement: page }) => ({ default: page })))
const RoleManagement = lazy(() => import('./pages/RoleManagement').then(({ RoleManagement: page }) => ({ default: page })))
const PlatformSettings = lazy(() => import('./pages/PlatformSettings').then(({ PlatformSettings: page }) => ({ default: page })))
const AuditLogs = lazy(() => import('./pages/AuditLogs').then(({ AuditLogs: page }) => ({ default: page })))
const Documents = lazy(() => import('./pages/Documents').then(({ Documents: page }) => ({ default: page })))
const DocumentEditor = lazy(() => import('./pages/DocumentEditor').then(({ DocumentEditor: page }) => ({ default: page })))
const ConflictResolutionCenter = lazy(() => import('./pages/ConflictResolutionCenter').then(({ ConflictResolutionCenter: page }) => ({ default: page })))
const AcceptInvitation = lazy(() => import('./pages/AcceptInvitation').then(({ AcceptInvitation: page }) => ({ default: page })))
const UnauthorizedAccess = lazy(() => import('./pages/UnauthorizedAccess').then(({ UnauthorizedAccess: page }) => ({ default: page })))

function PageLoading() {
  return <div className="analytics-state" role="status"><span className="loader" /> Loading page…</div>
}

function OrganizationRoutes() {
  const { user, permissions, loading } = useAuth()
  if (loading) return <div className="app-loading"><span className="loader" />Loading your workspace</div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role === 'SUPER_ADMIN') return <Navigate to="/super-admin" replace />

  function organizationPage(key: string, role: AppRole) {
    switch (key) {
      case 'overview':
        return <Dashboard />
      case 'documents':
        return <Documents />
      case 'usage-analytics': {
        if (role !== 'DEVELOPER') return <Dashboard />
        const module = organizationNavigation.find((item) => item.key === key)
        return module ? <ModuleLanding module={module} /> : <Navigate to={roleHome(role)} replace />
      }
      case 'billing-ledger':
        return <BillingLedger />
      case 'resource-management':
        return <Resources />
      case 'notifications':
        return <Notifications />
      case 'profile':
        return <OrganizationSettings />
      case 'organization-profile':
      case 'my-profile':
        return <OrganizationSettings />
      case 'team':
        return <OrganizationTeam view="members" />
      case 'invitations':
        return <OrganizationTeam view="invitations" />
      case 'support':
        return <HelpCenter />
      case 'activity':
        return <AuditLogs scope="organization" />
      default: {
        const module = organizationNavigation.find((item) => item.key === key)
        return module ? <ModuleLanding module={module} /> : <Navigate to="/organization" replace />
      }
    }
  }

  return (
    <DashboardLayout>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          {organizationNavigation.map((item) => {
            const roleAllowed = canAccessModule(user.role, item)
            const element = roleAllowed
              ? canAccessModule(user.role, item, permissions)
                ? organizationPage(item.key, user.role)
                : <UnauthorizedAccess />
              : <Navigate to={roleHome(user.role)} replace />
            return item.key === 'overview'
              ? <Route key={item.key} index element={element} />
              : <Route key={item.key} path={item.path.slice('/organization/'.length)} element={element} />
          })}
          <Route path="documents/:documentId" element={<DocumentEditor />} />
          <Route path="documents/:documentId/conflicts" element={<ConflictResolutionCenter />} />
          <Route path="*" element={<Navigate to={roleHome(user.role)} replace />} />
        </Routes>
      </Suspense>
    </DashboardLayout>
  )
}

function SuperAdminRoutes() {
  const { user, permissions, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="app-loading"><span className="loader" />Loading your platform</div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'SUPER_ADMIN') {
    return location.pathname.startsWith('/super-admin/roles')
      ? <UnauthorizedAccess />
      : <Navigate to="/organization" replace />
  }
  const currentUser = user

  function superAdminPage(key: string) {
    const navigationItem = superAdminNavigation.find((item) => item.key === key)
    if (navigationItem && !canAccessPlatformModule(currentUser.role, navigationItem, permissions)) {
      return <UnauthorizedAccess />
    }
    switch (key) {
      case 'dashboard':
        return <SuperAdminOverview />
      case 'organizations':
        return <OrganizationManagement />
      case 'users':
        return <UserManagement />
      case 'roles':
        return <RoleManagement />
      case 'settings':
        return <PlatformSettings />
      case 'audit':
        return <AuditLogs scope="platform" />
      case 'notifications':
        return <Notifications />
      default: {
        const module = superAdminNavigation.find((item) => item.key === key)
        return module ? <ModuleLanding module={module} /> : <Navigate to="/super-admin" replace />
      }
    }
  }

  return (
    <SuperAdminLayout>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="notifications" element={<Notifications />} />
          <Route path="roles/:role" element={<RoleManagement />} />
          <Route path="organizations/:organizationId" element={<OrganizationDetails />} />
          <Route path="users/:userId" element={<UserManagement />} />
          {superAdminNavigation.map((item) => item.key === 'dashboard'
            ? <Route key={item.key} index element={superAdminPage(item.key)} />
            : <Route key={item.key} path={item.key === 'users' ? 'users' : item.path.slice('/super-admin/'.length)} element={superAdminPage(item.key)} />)}
          <Route path="*" element={<Navigate to="/super-admin" replace />} />
        </Routes>
      </Suspense>
    </SuperAdminLayout>
  )
}

function RoleRedirect() {
  const { user, loading } = useAuth()
  if (loading) return <div className="app-loading"><span className="loader" />Loading your workspace</div>
  if (!user) return <Navigate to="/login" replace />
  return <Navigate to={roleHome(user.role)} replace />
}

export function AppRoutes() {
  const { user } = useAuth()
  const home = user ? roleHome(user.role) : '/organization'
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={home} replace /> : <Login />} />
      <Route path="/register" element={user ? <Navigate to={home} replace /> : <Register />} />
      <Route path="/accept-invitation" element={<AcceptInvitation />} />
      <Route path="/super-admin/*" element={<SuperAdminRoutes />} />
      <Route path="/organization/*" element={<OrganizationRoutes />} />
      <Route path="/billing" element={<Navigate to="/organization/billing" replace />} />
      <Route path="/resources" element={<Navigate to="/organization/resources" replace />} />
      <Route path="/notifications" element={<Navigate to={home === '/super-admin' ? '/super-admin/notifications' : '/organization/notifications'} replace />} />
      <Route path="/settings" element={<Navigate to="/organization/settings" replace />} />
      <Route path="/help" element={<Navigate to="/organization/help" replace />} />
      <Route path="*" element={<RoleRedirect />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}