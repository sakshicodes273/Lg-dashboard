// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { apiRequest } from '../services/api'
import type { PlatformOverview } from '../types/platform'
import { SuperAdminOverview } from './SuperAdminOverview'

vi.mock('../services/api', () => ({ apiRequest: vi.fn() }))

const request = vi.mocked(apiRequest)

const overview: PlatformOverview = {
  organizations: 8,
  activeOrganizations: 6,
  suspendedOrganizations: 2,
  pendingOrganizations: null,
  totalUsers: 24,
  organizationGrowth: [{ month: '2026-12', organizations: 2 }],
  recentActivity: [{
    name: 'Acme',
    organizationId: '00000000-0000-4000-8000-000000000001',
    status: 'active',
    createdAt: '2026-12-01T00:00:00.000Z',
    type: 'organization_registered',
  }],
}

describe('Super Admin overview', () => {
  beforeEach(() => request.mockReset())
  afterEach(cleanup)

  it('renders platform metrics, real activity, and explicit unavailable statistics', async () => {
    request.mockResolvedValue(overview)
    render(<MemoryRouter><SuperAdminOverview /></MemoryRouter>)

    expect(await screen.findByText('Total organizations')).toBeTruthy()
    expect(screen.getByText('Total organizations').closest('article')?.querySelector('.metric-value')?.textContent).toBe('8')
    expect(screen.getByText('Active organizations').closest('article')?.querySelector('.metric-value')?.textContent).toBe('6')
    expect(screen.getByText('Suspended organizations').closest('article')?.querySelector('.metric-value')?.textContent).toBe('2')
    expect(screen.getByText('Total users').closest('article')?.querySelector('.metric-value')?.textContent).toBe('24')
    expect(screen.getByText('Not tracked')).toBeTruthy()
    expect(screen.getByText('Organization growth')).toBeTruthy()
    expect(screen.getByText('Organization status')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Acme' }).getAttribute('href')).toBe('/super-admin/organizations/00000000-0000-4000-8000-000000000001')
    expect(screen.getByText(/Platform revenue is not shown/)).toBeTruthy()
    expect(request).toHaveBeenCalledWith('/super-admin/overview')
  })

  it('shows an explicit error if platform statistics cannot be loaded', async () => {
    request.mockRejectedValue(new Error('Platform data unavailable'))
    render(<MemoryRouter><SuperAdminOverview /></MemoryRouter>)
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Platform data unavailable')
  })
})
