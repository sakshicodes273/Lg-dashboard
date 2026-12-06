// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  updatePermissions: vi.fn(),
}))

vi.mock('../services/api', () => ({ apiRequest: mocks.apiRequest }))
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { role: 'SUPER_ADMIN' },
    updatePermissions: mocks.updatePermissions,
  }),
}))

import { RoleManagement } from './RoleManagement'

const initialRoles = [{
  role: 'ORG_ADMIN',
  description: 'Organization administration',
  assignedUsers: 4,
  permissionCount: 1,
  status: 'Active',
  configuration: 'Default',
  permissions: ['resource-management:VIEW'],
  allowedPermissions: ['resource-management:VIEW', 'resource-management:CREATE'],
}]
const catalog = [
  { key: 'resource-management:VIEW', module: 'Resource Management', action: 'VIEW' },
  { key: 'resource-management:CREATE', module: 'Resource Management', action: 'CREATE' },
]

describe('role permission management', () => {
  afterEach(() => {
    cleanup()
    mocks.apiRequest.mockReset()
    mocks.updatePermissions.mockReset()
  })

  it('confirms and saves a supported permission change', async () => {
    mocks.apiRequest
      .mockResolvedValueOnce({ roles: initialRoles, permissions: catalog })
      .mockResolvedValueOnce({ permissions: ['resource-management:VIEW', 'resource-management:CREATE'], permissionCount: 2 })

    render(
      <MemoryRouter initialEntries={['/super-admin/roles/ORG_ADMIN']}>
        <Routes>
          <Route path="/super-admin/roles/:role" element={<RoleManagement />} />
        </Routes>
      </MemoryRouter>,
    )

    const createGrant = await screen.findByRole('checkbox', { name: 'ORG ADMIN Resource Management CREATE' })
    fireEvent.click(createGrant)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /confirm and save/i }))

    expect(await screen.findByText('ORG ADMIN permissions saved.')).toBeTruthy()
    expect(mocks.apiRequest).toHaveBeenLastCalledWith('/super-admin/roles/ORG_ADMIN', {
      method: 'PATCH',
      body: JSON.stringify({ permissions: ['resource-management:VIEW', 'resource-management:CREATE'] }),
    })
  })
})
