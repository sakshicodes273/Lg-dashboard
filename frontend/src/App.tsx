import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DashboardLayout } from './layouts/DashboardLayout'
import { SuperAdminLayout } from './layouts/SuperAdminLayout'
import { Login } from './pages/Login'
import { Register } from './pages/Register'

const Dashboard = lazy(() => import('./pages/Dashboard').then(({ Dashboard: page }) => ({ default: page })))
const BillingLedger = lazy(() => import('./pages/BillingLedger').then(({ BillingLedger: page }) => ({ default: page })))
const Resources = lazy(() => import('./pages/Resources').then(({ Resources: page }) => ({ default: page })))
const SuperAdminOverview = lazy(() => import('./pages/SuperAdminOverview').then(({ SuperAdminOverview: page }) => ({ default: page })))
const OrganizationManagement = lazy(() => import('./pages/OrganizationManagement').then(({ OrganizationManagement: page }) => ({ default: page })))
const Notifications = lazy(() => import('./pages/Notifications').then(({ Notifications: page }) => ({ default: page })))
const OrganizationSettings = lazy(() => import('./pages/OrganizationSettings').then(({ OrganizationSettings: page }) => ({ default: page })))
const HelpCenter = lazy(() => import('./pages/HelpCenter').then(({ HelpCenter: page }) => ({ default: page })))
const OrganizationTeam = lazy(() => import('./pages/OrganizationTeam').then(({ OrganizationTeam: page }) => ({ default: page })))
const AcceptInvitation = lazy(() => import('./pages/AcceptInvitation').then(({ AcceptInvitation: page }) => ({ default: page })))

function PageLoading() {
  return <div className="analytics-state" role="status"><span className="loader" /> Loading page…</div>
}

function OrganizationRoutes() {
  const { user, loading } = useAuth()
  if (loading) return <div className="app-loading"><span className="loader" />Loading your workspace</div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role === 'SUPER_ADMIN') return <Navigate to="/super-admin" replace />

  return (
    <DashboardLayout>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="/" element={<Dashboard />} />
          <Route path="/billing" element={<BillingLedger />} />
          <Route path="/resources" element={<Resources />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/settings" element={<OrganizationSettings />} />
          <Route path="/team" element={<OrganizationTeam view="members" />} />
          <Route path="/team/invitations" element={<OrganizationTeam view="invitations" />} />
          <Route path="/help" element={<HelpCenter />} />
          <Route path="*" element={<Navigate to="/organization" replace />} />
        </Routes>
      </Suspense>
    </DashboardLayout>
  )
}

function SuperAdminRoutes() {
  const { user, loading } = useAuth()
  if (loading) return <div className="app-loading"><span className="loader" />Loading your platform</div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'SUPER_ADMIN') return <Navigate to="/organization" replace />

  return (
    <SuperAdminLayout>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route index element={<SuperAdminOverview />} />
          <Route path="organizations" element={<OrganizationManagement />} />
          <Route path="notifications" element={<Notifications />} />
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
  return <Navigate to={user.role === 'SUPER_ADMIN' ? '/super-admin' : '/organization'} replace />
}

export function AppRoutes() {
  const { user } = useAuth()
  const home = user?.role === 'SUPER_ADMIN' ? '/super-admin' : '/organization'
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