// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
}))

vi.mock('../services/api', () => ({
  apiRequest: mocks.apiRequest,
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'admin-1',
      name: 'Workspace Admin',
      email: 'admin@example.com',
      role: 'ORG_ADMIN',
    },
  }),
}))

import { OrganizationTeam } from './OrganizationTeam'

const teamResponse = {
  members: [{
    id: 'member-1',
    name: 'Team Member',
    email: 'member@example.com',
    role: 'DEVELOPER',
    createdAt: '2026-01-01T00:00:00.000Z',
  }],
  page: 1,
  limit: 20,
  total: 1,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
}

describe('organization team pages', () => {
  beforeEach(() => {
    mocks.apiRequest.mockReset()
    mocks.apiRequest.mockImplementation(async (path: string) => {
      if (path.startsWith('/organization/team?')) return teamResponse
      if (path === '/organization/team/invitations') return { invitations: [] }
      return {}
    })
  })

  afterEach(cleanup)

  it('shows the scoped member directory and lets an organization admin save a role change', async () => {
    render(<OrganizationTeam view="members" />)

    expect(await screen.findByText('member@example.com')).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: 'Role for Team Member' }), { target: { value: 'VIEWER' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save role' }))

    await waitFor(() => expect(mocks.apiRequest).toHaveBeenCalledWith('/organization/team/member-1', {
      method: 'PATCH',
      body: JSON.stringify({ role: 'VIEWER' }),
    }))
    expect(await screen.findByRole('status')).toBeTruthy()
  })

  it('creates a one-time invitation link without claiming that it was emailed', async () => {
    mocks.apiRequest.mockImplementation(async (path: string, options?: RequestInit) => {
      if (path.startsWith('/organization/team?')) return teamResponse
      if (path === '/organization/team/invitations' && options?.method === 'POST') {
        return { invitation: {}, token: 'a'.repeat(64) }
      }
      if (path === '/organization/team/invitations') return { invitations: [] }
      return { invitation: {}, token: 'a'.repeat(64) }
    })
    render(<OrganizationTeam view="invitations" />)

    fireEvent.change(await screen.findByLabelText('Email address'), { target: { value: 'new@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create invitation link' }))

    expect(await screen.findByLabelText(/Copy this link and send it/)).toBeTruthy()
    expect((screen.getByLabelText(/Copy this link and send it/) as HTMLInputElement).value).toContain('token=')
    expect(await screen.findByText(/LedgerGuard has not emailed it/)).toBeTruthy()
  })
})
