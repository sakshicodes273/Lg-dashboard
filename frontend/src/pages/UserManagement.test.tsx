// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { apiRequest } from '../services/api'
import { UserManagement } from './UserManagement'

vi.mock('../services/api', () => ({ apiRequest: vi.fn() }))
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'admin-id', role: 'SUPER_ADMIN' } }),
}))

const request = vi.mocked(apiRequest)
const user = {
  id: 'member-id',
  name: 'Team Member',
  email: 'member@example.com',
  organizationId: '00000000-0000-4000-8000-000000000001',
  organizationName: 'Acme',
  role: 'DEVELOPER' as const,
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
}

describe('Super Admin user management screen', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockImplementation(async (path) => {
      if (path === '/super-admin/users/statistics') return {
        totalUsers: 5, activeUsers: 4, inactiveUsers: 1, superAdmins: 1, organizationAdmins: 2, pendingInvitations: 3,
      } as never
      if (path.startsWith('/super-admin/organizations')) return { organizations: [], totalPages: 1 } as never
      if (path.startsWith('/super-admin/users?')) return {
        users: [user], page: 1, limit: 20, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false,
      } as never
      if (path === '/super-admin/users/member-id') return {
        user, organization: { name: 'Acme', organizationId: user.organizationId, legalName: null, city: null, stateUt: null, status: 'active' },
        lastLogin: null, adminActions: [],
      } as never
      return undefined as never
    })
  })

  afterEach(cleanup)

  it('renders actual user metrics and opens the role confirmation dialog', async () => {
    render(<MemoryRouter initialEntries={['/super-admin/users']}>
      <Routes><Route path="/super-admin/users" element={<UserManagement />} /></Routes>
    </MemoryRouter>)

    expect(await screen.findByText('User management')).toBeTruthy()
    expect(screen.getByText('Total users').closest('article')?.querySelector('.metric-value')?.textContent).toBe('5')
    expect(screen.getByText('Pending invitations').closest('article')?.querySelector('.metric-value')?.textContent).toBe('3')
    expect(screen.getByText('member@example.com')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Change role' }))
    expect(screen.getByRole('dialog', { name: 'Update user role' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Assigned role'), { target: { value: 'VIEWER' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save role' }))

    expect(request).toHaveBeenCalledWith('/super-admin/users/member-id/role', {
      method: 'PATCH',
      body: JSON.stringify({ role: 'VIEWER' }),
    })
  })

  it('shows user details and recorded admin history without credentials', async () => {
    render(<MemoryRouter initialEntries={['/super-admin/users/member-id']}>
      <Routes><Route path="/super-admin/users/:userId" element={<UserManagement />} /></Routes>
    </MemoryRouter>)

    expect(await screen.findByText('Account information')).toBeTruthy()
    expect(screen.getByText('Organization details')).toBeTruthy()
    expect(screen.getByText('Last login').parentElement?.textContent).toContain('Not available')
    expect(screen.getByText('No administrative changes have been recorded for this account.')).toBeTruthy()
    expect(request).toHaveBeenCalledWith('/super-admin/users/member-id')
  })
})
