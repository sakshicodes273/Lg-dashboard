// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      name: 'Ledger Owner',
      email: 'owner@example.com',
      organizationId: 'org-1',
      role: 'ORG_ADMIN',
    },
    organizationName: 'Example Organization',
    signOut: mocks.signOut,
  }),
}))

import { DashboardLayout } from './DashboardLayout'

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<DashboardLayout><div>Overview content</div></DashboardLayout>} />
        <Route path="/login" element={<div>Login route</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('DashboardLayout logout', () => {
  beforeEach(() => {
    mocks.signOut.mockReset()
  })

  afterEach(cleanup)

  it('stays on the current page and shows an error when logout fails', async () => {
    mocks.signOut.mockRejectedValue(new Error('Logout service unavailable'))
    renderLayout()

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))

    expect((await screen.findByRole('alert')).textContent).toContain('Logout service unavailable')
    expect(screen.getByText('Overview content')).toBeTruthy()
    expect(screen.queryByText('Login route')).toBeNull()
  })

  it('navigates to login after logout succeeds', async () => {
    mocks.signOut.mockResolvedValue(undefined)
    renderLayout()

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))

    await waitFor(() => expect(screen.getByText('Login route')).toBeTruthy())
  })

  it('links Settings and Help Center to workspace pages', () => {
    renderLayout()

    expect(screen.getByRole('link', { name: /organization profile/i }).getAttribute('href')).toBe('/organization/settings')
    expect(screen.getByRole('link', { name: /help center/i }).getAttribute('href')).toBe('/organization/help')
  })
})
