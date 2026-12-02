// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  let userRole = 'ORG_ADMIN'
  let isRead = false
  const apiRequest = vi.fn(async (path: string, options?: RequestInit) => {
    if (!path.startsWith('/notifications')) throw new Error('Unexpected API request')
    if (options?.method === 'POST') {
      return { notification: { _id: 'notice-2', title: 'Update', message: 'New notice' } }
    }
    if (options?.method === 'PATCH') {
      isRead = true
      return undefined
    }
    return {
      notifications: [{
        _id: 'notice-1',
        title: 'Maintenance window',
        message: 'Service will be unavailable.',
        scope: userRole === 'SUPER_ADMIN' ? 'platform' : 'organization',
        createdBy: 'user-1',
        createdAt: '2026-12-01T10:00:00.000Z',
        isRead,
      }],
      unreadCount: isRead ? 0 : 1,
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    }
  })
  return {
    apiRequest,
    setRole: (role: string) => { userRole = role },
    getRole: () => userRole,
    resetRead: () => { isRead = false },
  }
})

vi.mock('../services/api', () => ({ apiRequest: mocks.apiRequest }))
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { role: mocks.getRole() } }),
}))

import { Notifications } from './Notifications'

describe('Notifications page', () => {
  beforeEach(() => {
    mocks.apiRequest.mockClear()
    mocks.resetRead()
    mocks.setRole('ORG_ADMIN')
  })

  afterEach(cleanup)

  it('loads real notices and marks a notice as read', async () => {
    render(<Notifications />)

    expect(await screen.findByText('Maintenance window')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /mark read/i }))

    await waitFor(() => {
      expect(mocks.apiRequest).toHaveBeenCalledWith(
        '/notifications/notice-1/read',
        { method: 'PATCH' },
      )
    })
    expect(await screen.findByText('0 unread notifications')).toBeTruthy()
  })

  it('allows organization admins to publish notifications without client-selected tenant scope', async () => {
    render(<Notifications />)
    await screen.findByText('Maintenance window')

    fireEvent.click(screen.getByRole('button', { name: /new notification/i }))
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Release update' } })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'A new release is available.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Publish notification' }))

    await waitFor(() => expect(mocks.apiRequest).toHaveBeenCalledWith('/notifications', {
      method: 'POST',
      body: JSON.stringify({ title: 'Release update', message: 'A new release is available.' }),
    }))
  })
})
