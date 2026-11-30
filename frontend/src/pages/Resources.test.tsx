// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../services/api'
import type { ManagedResource } from '../types/resources'
import { Resources } from './Resources'

vi.mock('../services/api', () => ({ apiRequest: vi.fn() }))

const request = vi.mocked(apiRequest)
const resource: ManagedResource = {
  _id: '64b64c7b2f3a4b5c6d7e8f90',
  name: 'Production API',
  resourceType: 'api_requests',
  description: 'Public service',
  status: 'active',
  createdAt: '2026-11-20T08:00:00.000Z',
  updatedAt: '2026-11-20T08:00:00.000Z',
}

describe('Resources', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockImplementation(async (path, options) => {
      if (path === '/resources' && options?.method === 'POST') {
        return { resource } as never
      }
      return { resources: [resource] } as never
    })
  })

  afterEach(cleanup)

  it('creates a catalog resource through the API', async () => {
    render(<Resources />)

    expect(await screen.findByText('Production API')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add resource' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  Staging API ' } })
    fireEvent.change(screen.getByLabelText('Resource type'), { target: { value: 'compute' } })
    fireEvent.change(screen.getByPlaceholderText('Add helpful context for your team'), { target: { value: 'Preview environment' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create resource' }))

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith('/resources', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Staging API',
          resourceType: 'compute',
          description: 'Preview environment',
          status: 'active',
        }),
      })
    })
  })
})
