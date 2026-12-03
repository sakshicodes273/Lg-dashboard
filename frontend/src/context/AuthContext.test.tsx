// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
}))

vi.mock('../services/api', () => ({
  apiRequest: mocks.apiRequest,
}))

import { AuthProvider, useAuth } from './AuthContext'

function SessionProbe() {
  const { user, loading } = useAuth()
  return <output>{loading ? 'Restoring session' : user?.role ?? 'Signed out'}</output>
}

describe('session restoration', () => {
  afterEach(() => {
    cleanup()
    mocks.apiRequest.mockReset()
  })

  it('restores the authenticated role from the server on page refresh', async () => {
    mocks.apiRequest.mockResolvedValue({
      user: {
        id: 'user-1',
        name: 'Platform Admin',
        email: 'admin@example.com',
        role: 'SUPER_ADMIN',
      },
      organization: null,
    })

    render(<AuthProvider><SessionProbe /></AuthProvider>)

    expect(await screen.findByText('SUPER_ADMIN')).toBeTruthy()
    expect(mocks.apiRequest).toHaveBeenCalledWith('/auth/me')
  })
})
