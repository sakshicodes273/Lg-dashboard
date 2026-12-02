import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import jwt from 'jsonwebtoken'

const mocks = vi.hoisted(() => {
  let role = 'ORG_ADMIN'
  let organizationId: string | undefined = '00000000-0000-4000-8000-000000000001'
  let updatedNotification: Record<string, unknown> | null = { _id: '64b64c7b2f3a4b5c6d7e8f90' }
  const findUserById = vi.fn(() => ({
    select: () => ({
      lean: () => ({
        exec: async () => ({ role, organizationId }),
      }),
    }),
  }))
  const findOrganization = vi.fn(() => ({
    select: () => ({
      lean: () => ({
        exec: async () => ({ status: 'active' }),
      }),
    }),
  }))
  const findNotifications = vi.fn(() => ({
    select: () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: () => ({
              exec: async () => [{
                _id: '64b64c7b2f3a4b5c6d7e8f90',
                title: 'Update',
                message: 'A real notification',
                scope: 'organization',
                organizationId,
                createdBy: 'user-1',
                readByUserIds: [],
                createdAt: new Date('2026-12-01T00:00:00Z'),
              }],
            }),
          }),
        }),
      }),
    }),
  }))
  const countNotifications = vi.fn((filter: Record<string, unknown>) => ({
    exec: async () => 'readByUserIds' in filter ? 2 : 3,
  }))
  const createNotification = vi.fn(async (notification: Record<string, unknown>) => ({
    _id: '64b64c7b2f3a4b5c6d7e8f90',
    ...notification,
  }))
  const updateNotification = vi.fn(() => ({
    select: () => ({
      lean: () => ({
        exec: async () => updatedNotification,
      }),
    }),
  }))

  return {
    findUserById,
    findOrganization,
    findNotifications,
    countNotifications,
    createNotification,
    updateNotification,
    setRole: (nextRole: string) => { role = nextRole },
    setOrganizationId: (nextOrganizationId: string | undefined) => { organizationId = nextOrganizationId },
    setUpdatedNotification: (notification: Record<string, unknown> | null) => { updatedNotification = notification },
  }
})

vi.mock('../src/models/User.js', () => ({
  User: { findById: mocks.findUserById },
  normalizeUserRole: (role: string) => ({
    owner: 'ORG_ADMIN',
    admin: 'ORG_ADMIN',
    member: 'DEVELOPER',
  }[role] ?? role),
}))

vi.mock('../src/models/Organization.js', () => ({
  Organization: { findOne: mocks.findOrganization },
}))

vi.mock('../src/models/Notification.js', () => ({
  Notification: {
    find: mocks.findNotifications,
    countDocuments: mocks.countNotifications,
    create: mocks.createNotification,
    findOneAndUpdate: mocks.updateNotification,
  },
}))

import app from '../src/app.js'

const secret = 'notification-routes-test-secret-with-at-least-32-characters'
const organizationId = '00000000-0000-4000-8000-000000000001'
const otherOrganizationId = '00000000-0000-4000-8000-000000000002'
const notificationId = '64b64c7b2f3a4b5c6d7e8f90'

describe('notification routes', () => {
  let server: ReturnType<typeof app.listen>
  let baseUrl = ''
  let token = ''

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', secret)
    mocks.setRole('ORG_ADMIN')
    mocks.setOrganizationId(organizationId)
    mocks.setUpdatedNotification({ _id: notificationId })
    mocks.findNotifications.mockClear()
    mocks.countNotifications.mockClear()
    mocks.createNotification.mockClear()
    mocks.updateNotification.mockClear()
    token = jwt.sign({ userId: 'user-1', organizationId: otherOrganizationId }, secret, { expiresIn: '1h' })
    server = app.listen(0)
    await new Promise<void>((resolve) => server.once('listening', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port')
    baseUrl = `http://127.0.0.1:${address.port}`
  })

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
    vi.unstubAllEnvs()
  })

  function request(path: string, init: RequestInit = {}) {
    return fetch(`${baseUrl}/api/notifications${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        Cookie: `ledgerguard_session=${token}`,
        Connection: 'close',
        ...init.headers,
      },
    })
  }

  it('requires authentication and scopes organization notifications to database membership', async () => {
    const unauthenticated = await fetch(`${baseUrl}/api/notifications`, { headers: { Connection: 'close' } })
    expect(unauthenticated.status).toBe(401)

    const response = await request('/')
    expect(response.status).toBe(200)
    expect(mocks.findNotifications).toHaveBeenCalledWith({
      scope: 'organization',
      organizationId,
    })
    expect(await response.json()).toMatchObject({
      notifications: [{ title: 'Update', isRead: false }],
      unreadCount: 2,
      total: 3,
    })
  })

  it('creates notifications with server-derived scope and denies viewers', async () => {
    const response = await request('/', {
      method: 'POST',
      body: JSON.stringify({ title: 'Maintenance', message: 'Service window this evening.' }),
    })
    expect(response.status).toBe(201)
    expect(mocks.createNotification).toHaveBeenCalledWith({
      title: 'Maintenance',
      message: 'Service window this evening.',
      scope: 'organization',
      organizationId,
      createdBy: 'user-1',
      readByUserIds: [],
    })

    mocks.setRole('VIEWER')
    const denied = await request('/', {
      method: 'POST',
      body: JSON.stringify({ title: 'Not allowed', message: 'No write access.' }),
    })
    expect(denied.status).toBe(403)
    expect(mocks.createNotification).toHaveBeenCalledTimes(1)
  })

  it('isolates read receipts and platform notices by role', async () => {
    const read = await request(`/${notificationId}/read`, { method: 'PATCH' })
    expect(read.status).toBe(204)
    expect(mocks.updateNotification).toHaveBeenCalledWith(
      { _id: notificationId, scope: 'organization', organizationId },
      { $addToSet: { readByUserIds: 'user-1' } },
      { new: true },
    )

    mocks.setUpdatedNotification(null)
    const foreignNotification = await request(`/${notificationId}/read`, { method: 'PATCH' })
    expect(foreignNotification.status).toBe(404)

    mocks.setRole('SUPER_ADMIN')
    mocks.setOrganizationId(undefined)
    const platformCreate = await request('/', {
      method: 'POST',
      body: JSON.stringify({ title: 'Platform update', message: 'A new platform release is available.' }),
    })
    expect(platformCreate.status).toBe(201)
    expect(mocks.createNotification).toHaveBeenLastCalledWith({
      title: 'Platform update',
      message: 'A new platform release is available.',
      scope: 'platform',
      createdBy: 'user-1',
      readByUserIds: [],
    })

    const platform = await request('/')
    expect(platform.status).toBe(200)
    expect(mocks.findNotifications).toHaveBeenLastCalledWith({ scope: 'platform' })
  })

  it('rejects attempts to provide a client-selected organization scope', async () => {
    const response = await request('/', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Spoof attempt',
        message: 'Must stay within the authenticated organization.',
        scope: 'platform',
        organizationId: otherOrganizationId,
      }),
    })
    expect(response.status).toBe(400)
    expect(mocks.createNotification).not.toHaveBeenCalled()
  })
})
