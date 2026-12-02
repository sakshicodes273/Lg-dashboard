// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'

const mocks = vi.hoisted(() => {
  let role = 'ORG_ADMIN'
  const updateOrganizationName = vi.fn()
  const apiRequest = vi.fn(async (_path: string, options?: RequestInit) => {
    if (options?.method === 'PATCH') {
      const body = JSON.parse(String(options.body)) as Record<string, string>
      return { organization: { ...body, organizationId: '00000000-0000-4000-8000-000000000001', status: 'active' } }
    }
    return { organization: { name: 'Acme', organizationId: '00000000-0000-4000-8000-000000000001', status: 'active' } }
  })
  return {
    apiRequest,
    updateOrganizationName,
    setRole: (nextRole: string) => { role = nextRole },
    getRole: () => role,
  }
})

vi.mock('../services/api', () => ({ apiRequest: mocks.apiRequest }))
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { name: 'Alex Owner', email: 'alex@example.com', role: mocks.getRole() },
    organizationName: 'Acme',
    updateOrganizationName: mocks.updateOrganizationName,
  }),
}))

import { HelpCenter } from './HelpCenter'
import { OrganizationSettings } from './OrganizationSettings'

describe('organization settings and help center', () => {
  beforeEach(() => {
    mocks.setRole('ORG_ADMIN')
    mocks.apiRequest.mockClear()
    mocks.updateOrganizationName.mockClear()
  })

  afterEach(cleanup)

  it('lets an organization admin save the organization name and refreshes the sidebar context', async () => {
    render(<OrganizationSettings />)
    const nameInput = await screen.findByLabelText('Organization name')
    fireEvent.change(nameInput, { target: { value: 'Acme Cloud' } })
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

    await waitFor(() => {
      expect(mocks.apiRequest).toHaveBeenCalledWith('/organization/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name: 'Acme Cloud',
          legalName: '',
          address: '',
          city: '',
          stateUt: '',
          pinCode: '',
          gstin: '',
          pan: '',
          contactPhone: '',
        }),
      })
    })
    expect(mocks.updateOrganizationName).toHaveBeenCalledWith('Acme Cloud')
    expect(await screen.findByRole('status')).toBeTruthy()
  })

  it('shows profile details as read-only to non-admin organization roles', async () => {
    mocks.setRole('VIEWER')
    render(<OrganizationSettings />)

    const nameInput = await screen.findByLabelText('Organization name')
    expect((nameInput as HTMLInputElement).disabled).toBe(true)
    expect(screen.queryByRole('button', { name: /save changes/i })).toBeNull()
  })

  it('saves optional India profile details with uppercase tax identifiers', async () => {
    render(<OrganizationSettings />)
    fireEvent.change(await screen.findByLabelText('Legal business name'), { target: { value: 'Acme India Private Limited' } })
    fireEvent.change(screen.getByLabelText('State / Union Territory'), { target: { value: 'Karnataka' } })
    fireEvent.change(screen.getByLabelText('PIN code'), { target: { value: '560001' } })
    fireEvent.change(screen.getByLabelText('GSTIN'), { target: { value: '29abcde1234f1z5' } })
    fireEvent.change(screen.getByLabelText('PAN'), { target: { value: 'abcde1234f' } })
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

    await waitFor(() => {
      expect(mocks.apiRequest).toHaveBeenLastCalledWith('/organization/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          name: 'Acme',
          legalName: 'Acme India Private Limited',
          address: '',
          city: '',
          stateUt: 'Karnataka',
          pinCode: '560001',
          gstin: '29ABCDE1234F1Z5',
          pan: 'ABCDE1234F',
          contactPhone: '',
        }),
      })
    })
  })

  it('filters help articles and links answers to existing workspace pages', async () => {
    render(<MemoryRouter><HelpCenter /></MemoryRouter>)

    fireEvent.change(screen.getByLabelText('Search help articles'), { target: { value: 'payment' } })
    expect(screen.getByText('Why is a billing transaction still pending?')).toBeTruthy()
    expect(screen.queryByText('What does the Resources page manage?')).toBeNull()
    expect(screen.getByRole('link', { name: 'Open billing ledger' }).getAttribute('href')).toBe('/organization/billing')
  })
})
