// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ apiRequest: vi.fn() }))
vi.mock('../services/api', () => ({ apiRequest: mocks.apiRequest }))

import { AuditLogs } from './AuditLogs'

const response = {
  activities: [{
    id: 'activity-1',
    actorUserId: 'user-1',
    actorName: 'Admin User',
    actorRole: 'ORG_ADMIN',
    organizationId: 'org-1',
    organizationName: 'Example Organization',
    action: 'role_updated',
    module: 'users',
    resourceId: 'user-2',
    status: 'success' as const,
    occurredAt: '2026-12-01T10:00:00.000Z',
    metadata: { previousRole: 'DEVELOPER', newRole: 'VIEWER' },
  }],
  summary: { totalActivities: 1, todayActivities: 1, successfulActions: 1, failedActions: 0 },
  page: 1,
  limit: 20,
  total: 1,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
}

describe('AuditLogs page', () => {
  beforeEach(() => {
    mocks.apiRequest.mockReset()
  })

  afterEach(() => cleanup())

  it('shows loading before the audit API responds', () => {
    mocks.apiRequest.mockReturnValue(new Promise(() => undefined))
    render(<AuditLogs scope="platform" />)
    expect(screen.getByRole('status').textContent).toContain('Loading audit activity')
  })

  it('shows empty state and server-backed summary when no records exist', async () => {
    mocks.apiRequest.mockResolvedValue({
      ...response,
      activities: [],
      summary: { totalActivities: 0, todayActivities: 0, successfulActions: 0, failedActions: 0 },
      total: 0,
      totalPages: 0,
    })
    render(<AuditLogs scope="platform" />)
    expect(await screen.findByText('No audit activity found')).toBeTruthy()
    expect(screen.getAllByText('0')).toHaveLength(4)
  })

  it('renders real activity details, supports search, and opens the detail dialog', async () => {
    mocks.apiRequest.mockResolvedValue(response)
    render(<AuditLogs scope="platform" />)
    expect(await screen.findByText('Admin User')).toBeTruthy()
    fireEvent.change(screen.getByPlaceholderText('Search user or activity'), { target: { value: 'Admin' } })
    await waitFor(() => expect(mocks.apiRequest).toHaveBeenLastCalledWith(
      expect.stringContaining('search=Admin'),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    ))
    fireEvent.click(screen.getByRole('button', { name: /view/i }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(screen.getByText('DEVELOPER')).toBeTruthy()
  })

  it('shows a recoverable error state', async () => {
    mocks.apiRequest.mockRejectedValueOnce(new Error('Audit service unavailable')).mockResolvedValue(response)
    render(<AuditLogs scope="platform" />)
    expect(await screen.findByText("Couldn't load audit activity")).toBeTruthy()
    expect(screen.getByText('Audit service unavailable')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Admin User')).toBeTruthy()
  })
})
