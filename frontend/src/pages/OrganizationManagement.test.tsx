// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { apiRequest } from '../services/api'
import type { OrganizationSummary } from '../types/platform'
import { OrganizationManagement } from './OrganizationManagement'

vi.mock('../services/api', () => ({ apiRequest: vi.fn() }))

const request = vi.mocked(apiRequest)
const organization: OrganizationSummary = {
  name: 'Acme',
  organizationId: '00000000-0000-4000-8000-000000000001',
  status: 'active',
  createdAt: '2026-12-01T00:00:00.000Z',
  adminEmail: 'admin@acme.test',
  totalMembers: 3,
}

function organizationPage(page = 1) {
  return {
    organizations: page === 2 ? [] : [organization],
    page,
    limit: 10,
    total: 25,
    totalPages: 3,
    hasNextPage: page < 3,
    hasPreviousPage: page > 1,
  }
}

describe('Organization management', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockImplementation(async (path) => {
      const query = new URLSearchParams(path.split('?')[1])
      return organizationPage(Number(query.get('page') ?? 1))
    })
  })
  afterEach(cleanup)

  it('searches, filters, sorts, paginates, and links to organization details', async () => {
    render(<MemoryRouter><OrganizationManagement /></MemoryRouter>)
    expect(await screen.findByText('admin@acme.test')).toBeTruthy()
    expect(screen.getByText('3')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'View details' }).getAttribute('href')).toBe('/super-admin/organizations/00000000-0000-4000-8000-000000000001')

    fireEvent.change(screen.getByLabelText('Search organizations'), { target: { value: 'Acme' } })
    await waitFor(() => expect(request.mock.calls.some(([path]) => path.includes('search=Acme'))).toBe(true))

    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'suspended' } })
    await waitFor(() => expect(request.mock.calls.some(([path]) => path.includes('status=suspended'))).toBe(true))

    fireEvent.change(screen.getByLabelText('Registration date'), { target: { value: 'asc' } })
    await waitFor(() => expect(request.mock.calls.some(([path]) => path.includes('sort=asc'))).toBe(true))

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(request.mock.calls.some(([path]) => path.includes('page=2'))).toBe(true))
  })

  it('shows request errors instead of stale results', async () => {
    request.mockRejectedValue(new Error('Organization service unavailable'))
    render(<MemoryRouter><OrganizationManagement /></MemoryRouter>)
    expect(await screen.findByText('Organization service unavailable')).toBeTruthy()
  })
})
