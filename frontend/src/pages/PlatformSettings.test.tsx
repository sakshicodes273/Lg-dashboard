// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PlatformSettings } from './PlatformSettings'

const mocks = vi.hoisted(() => ({ apiRequest: vi.fn() }))

vi.mock('../services/api', () => ({ apiRequest: mocks.apiRequest }))

const response = {
  settings: {
    general: {
      platformName: 'LedgerGuard',
      logoUrl: '',
      description: 'Secure financial operations for every organization.',
      supportEmail: '',
      contactInformation: '',
      timeZone: 'Asia/Kolkata',
      dateFormat: 'DD/MM/YYYY',
      defaultLanguage: 'en',
    },
    security: {
      passwordMinLength: 10,
      sessionTimeoutMinutes: 10080,
      maxLoginAttempts: 5,
      lockoutDurationMinutes: 15,
      mfaRequired: false,
    },
    notifications: {
      emailEnabled: false,
      systemEnabled: true,
      billingEnabled: true,
      securityAlertsEnabled: true,
      organizationEnabled: true,
    },
    billing: {
      defaultCurrency: 'INR',
      taxEnabled: false,
      taxRatePercent: 0,
      invoicePrefix: 'LG',
      invoiceDueDays: 30,
      billingCycle: 'monthly',
    },
    system: {
      maintenanceMode: false,
      defaultPaginationSize: 20,
      displayDensity: 'comfortable',
    },
  },
  metadata: {
    updatedAt: null,
    capabilities: {
      emailNotifications: false,
      multiFactorAuthentication: false,
      paymentProvider: false,
    },
    supportedFeatures: ['Organizations', 'Role management', 'Billing ledger', 'In-app notifications'],
    systemStatus: 'Operational',
    paymentConfigurationStatus: 'Not configured',
  },
}

describe('Platform settings', () => {
  beforeEach(() => {
    mocks.apiRequest.mockReset()
    mocks.apiRequest.mockResolvedValue(response)
  })

  afterEach(() => cleanup())

  it('loads settings, saves a changed category, and keeps unavailable notification delivery disabled', async () => {
    render(<PlatformSettings />)
    const name = await screen.findByLabelText(/Platform name/)
    fireEvent.change(name, { target: { value: 'LedgerGuard Cloud' } })
    fireEvent.click(screen.getByRole('button', { name: /Save changes/ }))

    await waitFor(() => expect(mocks.apiRequest).toHaveBeenLastCalledWith(
      '/super-admin/settings/general',
      expect.objectContaining({
        method: 'PATCH',
        body: expect.stringContaining('"platformName":"LedgerGuard Cloud"'),
      }),
    ))
    expect((await screen.findByRole('status')).textContent).toContain('General settings saved.')

    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }))
    const email = await screen.findByRole('checkbox', { name: /Email notifications/ })
    expect(email).toHaveProperty('disabled', true)
    expect(screen.getByText(/no email delivery provider is configured/i)).toBeTruthy()
  })

  it('cancels unsaved edits and restores the loaded value', async () => {
    render(<PlatformSettings />)
    const name = await screen.findByLabelText(/Platform name/)
    fireEvent.change(name, { target: { value: 'Temporary Name' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect((name as HTMLInputElement).value).toBe('LedgerGuard')
    expect(screen.getByRole('button', { name: /Save changes/ })).toHaveProperty('disabled', true)
    expect(mocks.apiRequest).toHaveBeenCalledTimes(1)
  })
})
