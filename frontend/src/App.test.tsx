// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, useLocation } from 'react-router-dom'

const mocks = vi.hoisted(() => {
  let user: Record<string, unknown> | null = null
  let permissions: string[] | undefined
  return {
    setUser: (nextUser: Record<string, unknown> | null) => { user = nextUser },
    getUser: () => user,
    setPermissions: (nextPermissions: string[] | undefined) => { permissions = nextPermissions },
    getPermissions: () => permissions,
  }
})

vi.mock('./context/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({ user: mocks.getUser(), permissions: mocks.getPermissions(), loading: false }),
}))

vi.mock('./layouts/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

vi.mock('./layouts/SuperAdminLayout', () => ({
  SuperAdminLayout: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

vi.mock('./pages/Dashboard', () => ({
  Dashboard: () => <div>Organization dashboard stub</div>,
}))

vi.mock('./pages/BillingLedger', () => ({
  BillingLedger: () => <div>Billing stub</div>,
}))

vi.mock('./pages/Resources', () => ({
  Resources: () => <div>Resources stub</div>,
}))

vi.mock('./pages/SuperAdminOverview', () => ({
  SuperAdminOverview: () => <div>Super Admin dashboard stub</div>,
}))

vi.mock('./pages/OrganizationManagement', () => ({
  OrganizationManagement: () => <div>Organization management stub</div>,
}))

vi.mock('./pages/UserManagement', () => ({
  UserManagement: () => <div>User management stub</div>,
}))

vi.mock('./pages/RoleManagement', () => ({
  RoleManagement: () => <div>Role management stub</div>,
}))

vi.mock('./pages/PlatformSettings', () => ({
  PlatformSettings: () => <div>Platform settings stub</div>,
}))

vi.mock('./pages/AuditLogs', () => ({
  AuditLogs: ({ scope }: { scope: string }) => <div>{scope === 'platform' ? 'Platform audit logs stub' : 'Organization activity history stub'}</div>,
}))

vi.mock('./pages/Notifications', () => ({
  Notifications: () => <div>Notifications page stub</div>,
}))

vi.mock('./pages/OrganizationSettings', () => ({
  OrganizationSettings: () => <div>Organization settings stub</div>,
}))

vi.mock('./pages/HelpCenter', () => ({
  HelpCenter: () => <div>Help center stub</div>,
}))

vi.mock('./pages/OrganizationTeam', () => ({
  OrganizationTeam: ({ view }: { view: string }) => <div>{view === 'invitations' ? 'Member invitations stub' : 'Team members stub'}</div>,
}))

vi.mock('./pages/AcceptInvitation', () => ({
  AcceptInvitation: () => <div>Accept invitation stub</div>,
}))

import { AppRoutes } from './App'

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{location.pathname}</output>
}

function renderRoutes(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <LocationProbe />
    </MemoryRouter>,
  )
}

describe('role-based panel routing', () => {
  afterEach(() => {
    cleanup()
    mocks.setUser(null)
    mocks.setPermissions(undefined)
  })

  it('redirects a Super Admin to the platform dashboard', async () => {
    mocks.setUser({ role: 'SUPER_ADMIN' })
    renderRoutes('/')

    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/super-admin'))
    expect(await screen.findByText('Super Admin dashboard stub')).toBeTruthy()
  })

  it('keeps organization users out of the platform panel', async () => {
    mocks.setUser({ role: 'ORG_ADMIN' })
    renderRoutes('/super-admin/organizations')

    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/organization'))
    expect(await screen.findByText('Organization dashboard stub')).toBeTruthy()
  })

  it('keeps Super Admin users out of tenant pages', async () => {
    mocks.setUser({ role: 'SUPER_ADMIN' })
    renderRoutes('/organization/resources')

    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/super-admin'))
    expect(await screen.findByText('Super Admin dashboard stub')).toBeTruthy()
  })

  it('redirects unauthenticated users to login', async () => {
    renderRoutes('/super-admin')

    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/login'))
  })

  it('preserves the billing page through its organization route', async () => {
    mocks.setUser({ role: 'ORG_ADMIN' })
    renderRoutes('/billing')

    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/organization/billing'))
    expect(await screen.findByText('Billing stub')).toBeTruthy()
  })

  it('renders the notification page in each panel route', async () => {
    mocks.setUser({ role: 'ORG_ADMIN' })
    const orgPanel = renderRoutes('/organization/notifications')
    expect(await screen.findByText('Notifications page stub')).toBeTruthy()
    orgPanel.unmount()

    mocks.setUser({ role: 'SUPER_ADMIN' })
    renderRoutes('/super-admin/notifications')
    expect(await screen.findByText('Notifications page stub')).toBeTruthy()
  })

  it('routes organization settings and Help Center to their protected pages', async () => {
    mocks.setUser({ role: 'ORG_ADMIN' })
    const settings = renderRoutes('/organization/settings')
    expect(await screen.findByText('Organization settings stub')).toBeTruthy()
    settings.unmount()

    const profile = renderRoutes('/organization/profile')
    expect(await screen.findByText('Organization settings stub')).toBeTruthy()
    profile.unmount()

    renderRoutes('/organization/help')
    expect(await screen.findByText('Help center stub')).toBeTruthy()
  })

  it('routes member management through the protected organization panel', async () => {
    mocks.setUser({ role: 'ORG_ADMIN' })
    const members = renderRoutes('/organization/team')
    expect(await screen.findByText('Team members stub')).toBeTruthy()
    members.unmount()

    renderRoutes('/organization/team/invitations')
    expect(await screen.findByText('Member invitations stub')).toBeTruthy()
  })

  it('limits role-specific organization modules without blocking permitted modules', async () => {
    mocks.setUser({ role: 'BILLING_MANAGER' })
    const billingManager = renderRoutes('/organization/team/invitations')
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/organization'))
    expect(await screen.findByText('Organization dashboard stub')).toBeTruthy()
    billingManager.unmount()

    mocks.setUser({ role: 'DEVELOPER' })
    const developer = renderRoutes('/organization/invoices')
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/organization/resources'))
    expect(await screen.findByText('Resources stub')).toBeTruthy()
    developer.unmount()

    const permittedDeveloperPage = renderRoutes('/organization/resources')
    expect(await screen.findByText('Resources stub')).toBeTruthy()
    permittedDeveloperPage.unmount()

    mocks.setUser({ role: 'VIEWER' })
    renderRoutes('/organization/team/invitations')
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/organization'))
    expect(await screen.findByText('Organization dashboard stub')).toBeTruthy()
  })

  it('routes super-admin modules through the restricted platform panel', async () => {
    mocks.setUser({ role: 'SUPER_ADMIN' })
    renderRoutes('/super-admin/security')

    expect(await screen.findByRole('heading', { name: 'Security Center' })).toBeTruthy()
  })

  it('routes user details and role permissions through Super Admin access control', async () => {
    mocks.setUser({ role: 'SUPER_ADMIN' })
    const userDetails = renderRoutes('/super-admin/users/64b64c7b2f3a4b5c6d7e8f91')
    expect(await screen.findByText('User management stub')).toBeTruthy()
    userDetails.unmount()

    renderRoutes('/super-admin/roles')
    expect(await screen.findByText('Role management stub')).toBeTruthy()
  })

  it('routes Super Admin users to platform settings', async () => {
    mocks.setUser({ role: 'SUPER_ADMIN' })
    renderRoutes('/super-admin/settings')

    expect(await screen.findByText('Platform settings stub')).toBeTruthy()
  })

  it('routes audit activity to each authorized admin panel', async () => {
    mocks.setUser({ role: 'SUPER_ADMIN' })
    const platform = renderRoutes('/super-admin/audit-logs')
    expect(await screen.findByText('Platform audit logs stub')).toBeTruthy()
    platform.unmount()

    mocks.setUser({ role: 'ORG_ADMIN' })
    const organization = renderRoutes('/organization/activity')
    expect(await screen.findByText('Organization activity history stub')).toBeTruthy()
    organization.unmount()

    mocks.setUser({ role: 'BILLING_MANAGER' })
    renderRoutes('/organization/activity')
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/organization'))
  })

  it('shows an explicit unauthorized page when an organization role opens role management', async () => {
    mocks.setUser({ role: 'ORG_ADMIN' })
    renderRoutes('/super-admin/roles')

    expect(await screen.findByRole('heading', { name: /you don't have access to this page/i })).toBeTruthy()
  })

  it('blocks direct organization routes when their database permission is absent', async () => {
    mocks.setUser({ role: 'ORG_ADMIN' })
    mocks.setPermissions(['dashboard:VIEW'])
    renderRoutes('/organization/resources')

    expect(await screen.findByRole('heading', { name: /you don't have access to this page/i })).toBeTruthy()
  })

  it('keeps the invitation acceptance form available from a secure invite link', async () => {
    renderRoutes('/accept-invitation')
    expect(await screen.findByText('Accept invitation stub')).toBeTruthy()
  })
})
