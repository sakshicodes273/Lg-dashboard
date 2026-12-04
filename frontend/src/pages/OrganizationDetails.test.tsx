// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { apiRequest } from '../services/api'
import type { OrganizationDetails } from '../types/platform'
import { OrganizationDetails as OrganizationDetailsPage } from './OrganizationDetails'

vi.mock('../services/api', () => ({ apiRequest: vi.fn() }))

const request = vi.mocked(apiRequest)

const details: OrganizationDetails = {
  organization: {
    name: 'Acme',
    organizationId: '00000000-0000-4000-8000-000000000001',
    status: 'active',
    createdAt: '2026-12-01T00:00:00.000Z',
    legalName: 'Acme Incorporated',
    city: 'Pune',
    stateUt: 'Maharashtra',
  },
  administrator: {
    name: 'Admin User',
    email: 'admin@acme.test',
    role: 'ORG_ADMIN',
    createdAt: '2026-12-02T00:00:00.000Z',
  },
  members: [{
    name: 'Admin User',
    email: 'admin@acme.test',
    role: 'ORG_ADMIN',
    createdAt: '2026-12-02T00:00:00.000Z',
  }],
  totalMembers: 21,
  membersPage: { page: 1, limit: 20, total: 21, totalPages: 2, hasNextPage: true, hasPreviousPage: false },
  resourceUsage: {
    totalResources: 4,
    activeResources: 3,
    usageRecords: 8,
    recordsByType: [{ resourceType: 'compute', records: 8 }],
    recordedCostByCurrency: [{ currency: 'INR', amount: 125 }],
  },
  billingSummary: {
    transactions: 2,
    pendingTransactions: 1,
    successfulTransactions: 1,
    failedTransactions: 0,
    successfulAmountsByCurrency: [{ currency: 'INR', amount: 125 }],
  },
  activity: [{ type: 'organization_registered', occurredAt: '2026-12-01T00:00:00.000Z', description: 'Organization registered' }],
}

describe('Organization details', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockImplementation(async (path) => {
      const usersPage = new URLSearchParams(path.split('?')[1]).get('usersPage')
      return usersPage === '2'
        ? { ...details, members: [{ name: 'Member 21', email: 'member21@acme.test', role: 'VIEWER', createdAt: '2026-11-30T00:00:00.000Z' }], membersPage: { ...details.membersPage, page: 2, hasNextPage: false, hasPreviousPage: true } }
        : details
    })
  })
  afterEach(cleanup)

  it('shows the administrator, member roster, resource usage, billing, and activity', async () => {
    render(
      <MemoryRouter initialEntries={['/super-admin/organizations/00000000-0000-4000-8000-000000000001']}>
        <Routes><Route path="/super-admin/organizations/:organizationId" element={<OrganizationDetailsPage />} /></Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Acme' })).toBeTruthy()
    expect(screen.getByText('Acme Incorporated')).toBeTruthy()
    expect(screen.getAllByText('admin@acme.test')).toHaveLength(2)
    expect(screen.getByRole('heading', { name: 'Registered users' })).toBeTruthy()
    expect(screen.getByText('4')).toBeTruthy()
    expect(screen.getByText('Recorded transactions')).toBeTruthy()
    expect(screen.getByText('Organization registered')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(request.mock.calls.some(([path]) => path.includes('usersPage=2'))).toBe(true))
    expect(await screen.findByText('member21@acme.test')).toBeTruthy()
  })

  it('reports an organization details request error', async () => {
    request.mockRejectedValue(new Error('Tenant database unavailable'))
    render(
      <MemoryRouter initialEntries={['/super-admin/organizations/00000000-0000-4000-8000-000000000001']}>
        <Routes><Route path="/super-admin/organizations/:organizationId" element={<OrganizationDetailsPage />} /></Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Tenant database unavailable')).toBeTruthy()
  })
})
