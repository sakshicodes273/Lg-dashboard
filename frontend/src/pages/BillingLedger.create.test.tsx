// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../services/api'
import type { BillingTransactionPage } from '../types/billing'
import { BillingLedger } from './BillingLedger'

vi.mock('../services/api', () => ({ apiRequest: vi.fn() }))
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { role: 'ORG_ADMIN' } }),
}))

const request = vi.mocked(apiRequest)
const ledger: BillingTransactionPage = {
  transactions: [],
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false,
}

describe('Billing transaction creation', () => {
  beforeEach(() => {
    request.mockReset().mockResolvedValue(ledger)
    vi.stubGlobal('crypto', { randomUUID: () => 'stable-idempotency-key' })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('creates a pending ledger record with a stable idempotency key and explains it does not charge', async () => {
    render(<BillingLedger />)

    fireEvent.click(await screen.findByRole('button', { name: 'Create transaction' }))
    expect(screen.getByText('This creates a pending ledger record only. It does not charge a payment method.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '125.50' } })
    fireEvent.change(screen.getByLabelText('Currency'), { target: { value: 'usd' } })
    fireEvent.change(screen.getByPlaceholderText('What is this transaction for?'), { target: { value: 'Monthly service' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create pending record' }))

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith('/billing/transactions', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: 'stable-idempotency-key',
          amount: 125.5,
          currency: 'USD',
          description: 'Monthly service',
        }),
      })
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
