// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { name: 'Platform Admin', email: 'admin@example.test', role: 'SUPER_ADMIN' },
    permissions: undefined,
    signOut: vi.fn(),
  }),
}))

import { SuperAdminLayout } from './SuperAdminLayout'

describe('Super Admin sidebar', () => {
  afterEach(cleanup)

  it('shows only implemented platform modules', () => {
    render(
      <MemoryRouter initialEntries={['/super-admin']}>
        <SuperAdminLayout><div>Platform content</div></SuperAdminLayout>
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Organizations' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'User Management' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Roles & Permissions' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Invoice Management' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'API Management' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Platform Settings' })).toBeNull()
  })
})
