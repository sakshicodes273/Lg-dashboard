import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import jwt from 'jsonwebtoken'

const mocks = vi.hoisted(() => {
  let role = 'SUPER_ADMIN'
  let organizationId = '00000000-0000-4000-8000-000000000001'
  let savedRolePermissions: string[] | null = null
  const rows = [
    {
      _id: 'activity-1',
      actorUserId: 'user-a',
      actorRole: 'ORG_ADMIN',
      organizationId: '00000000-0000-4000-8000-000000000001',
      action: 'role_updated',
      module: 'users',
      status: 'success',
      createdAt: new Date('2026-12-01T10:00:00Z'),
      metadata: { previousRole: 'DEVELOPER', newRole: 'VIEWER' },
    },
    {
      _id: 'activity-2',
      actorUserId: 'user-b',
      actorRole: 'ORG_ADMIN',
      organizationId: '00000000-0000-4000-8000-000000000002',
      action: 'account_deactivated',
      module: 'users',
      status: 'failure',
      createdAt: new Date('2026-12-02T10:00:00Z'),
      metadata: {},
    },
  ]
  const userFindById = vi.fn()
  const userFind = vi.fn()
  const organizationFindOne = vi.fn()
  const organizationFind = vi.fn()
  const auditFind = vi.fn()
  const auditCount = vi.fn()
  const setIdentity = (nextRole: string, nextOrganizationId?: string) => {
    role = nextRole
    organizationId = nextOrganizationId ?? '00000000-0000-4000-8000-000000000001'
  }
  const setRolePermissions = (permissions: string[] | null) => { savedRolePermissions = permissions }
  const matchingRows = (filter: Record<string, unknown>) => {
    const conditions = Array.isArray(filter.$and) ? filter.$and as Record<string, unknown>[] : [filter]
    return rows.filter((row) => conditions.every((condition) => {
      if (typeof condition.organizationId === 'string' && condition.organizationId !== row.organizationId) return false
      if (typeof condition.action === 'string' && condition.action !== row.action) return false
      if (typeof condition.status === 'string' && condition.status !== row.status) return false
      return true
    }))
  }

  userFindById.mockImplementation(() => ({
    select: () => ({
      lean: () => ({
        exec: async () => ({ organizationId, role, isActive: true }),
      }),
    }),
  }))
  userFind.mockImplementation((filter: Record<string, unknown>) => {
    const data = typeof filter.name === 'object'
      ? [{ _id: 'user-a', name: 'Admin A', role: 'ORG_ADMIN' }]
      : [{ _id: 'user-a', name: 'Admin A', role: 'ORG_ADMIN' }, { _id: 'user-b', name: 'Admin B', role: 'ORG_ADMIN' }]
    const query: Record<string, unknown> = {
      select: () => query,
      lean: () => query,
      exec: async () => data,
    }
    return query
  })
  organizationFindOne.mockImplementation(() => ({
    select: () => ({ lean: () => ({ exec: async () => ({ status: 'active' }) }) }),
  }))
  organizationFind.mockImplementation(() => {
    const query: Record<string, unknown> = {
      select: () => query,
      lean: () => query,
      exec: async () => [
        { organizationId: '00000000-0000-4000-8000-000000000001', name: 'Organization A' },
        { organizationId: '00000000-0000-4000-8000-000000000002', name: 'Organization B' },
      ],
    }
    return query
  })
  auditFind.mockImplementation((filter: Record<string, unknown>) => {
    const query: Record<string, unknown> = {
      sort: () => query,
      skip: () => query,
      limit: () => query,
      lean: () => query,
      exec: async () => matchingRows(filter),
    }
    return query
  })
  auditCount.mockImplementation((filter: Record<string, unknown>) => ({
    exec: async () => {
      if (filter.status === 'failure') return 1
      if (typeof filter.status === 'object') return 7
      if (filter.createdAt) return 1
      if (Array.isArray(filter.$and)) return matchingRows(filter).length
      return 2
    },
  }))

  return {
    userFindById,
    userFind,
    organizationFindOne,
    organizationFind,
    auditFind,
    auditCount,
    setIdentity,
    setRolePermissions,
    getRolePermissions: () => savedRolePermissions,
  }
})

vi.mock('../src/models/User.js', () => ({
  User: {
    findById: mocks.userFindById,
    find: mocks.userFind,
  },
  normalizeUserRole: (role: string) => ({
    owner: 'ORG_ADMIN',
    admin: 'ORG_ADMIN',
    member: 'DEVELOPER',
  }[role] ?? role),
}))
vi.mock('../src/models/Organization.js', () => ({
  Organization: {
    findOne: mocks.organizationFindOne,
    find: mocks.organizationFind,
  },
}))
vi.mock('../src/models/RolePermission.js', () => ({
  RolePermission: {
    findOne: () => ({
      select: () => ({
        lean: () => ({
          exec: async () => {
            const permissions = mocks.getRolePermissions()
            return permissions ? { permissions } : null
          },
        }),
      }),
    }),
  },
}))
vi.mock('../src/models/AdminAction.js', () => ({
  AdminAction: {
    find: mocks.auditFind,
    countDocuments: mocks.auditCount,
  },
}))

import app from '../src/app.js'

const secret = 'audit-log-routes-test-secret-with-at-least-32-characters'

describe('Audit log API', () => {
  let server: ReturnType<typeof app.listen>
  let baseUrl = ''
  let token = ''

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', secret)
    mocks.setIdentity('SUPER_ADMIN')
    mocks.setRolePermissions(null)
    mocks.auditFind.mockClear()
    mocks.auditCount.mockClear()
    token = jwt.sign({ userId: 'actor' }, secret, { expiresIn: '1h' })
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

  function request(query = '', authenticated = true) {
    return fetch(`${baseUrl}/api/audit-logs${query}`, {
      headers: {
        Connection: 'close',
        ...(authenticated ? { Cookie: `ledgerguard_session=${token}` } : {}),
      },
    })
  }

  it('requires authentication and limits access to authorized admin roles', async () => {
    expect((await request('', false)).status).toBe(401)
    mocks.setIdentity('BILLING_MANAGER')
    expect((await request()).status).toBe(403)

    mocks.setIdentity('ORG_ADMIN')
    mocks.setRolePermissions(['dashboard:VIEW'])
    expect((await request()).status).toBe(403)
  })

  it('scopes Organization Admin results to their authenticated organization', async () => {
    mocks.setIdentity('ORG_ADMIN', '00000000-0000-4000-8000-000000000001')
    const response = await request()
    expect(response.status).toBe(200)
    const result = await response.json()
    expect(result.activities).toHaveLength(1)
    expect(result.activities[0]).toMatchObject({
      id: 'activity-1',
      actorName: 'Admin A',
      organizationName: 'Organization A',
      status: 'success',
    })
    expect(mocks.auditFind).toHaveBeenCalledWith({ organizationId: '00000000-0000-4000-8000-000000000001' })
    expect((await request('?organizationId=00000000-0000-4000-8000-000000000002')).status).toBe(400)
  })

  it('filters and paginates platform records and reports real summary counts', async () => {
    const response = await request('?action=role_updated&status=success&startDate=2026-12-01&endDate=2026-12-02&page=1&limit=1')
    expect(response.status).toBe(200)
    const result = await response.json()
    expect(result).toMatchObject({
      activities: [expect.objectContaining({ action: 'role_updated' })],
      summary: { totalActivities: 2, todayActivities: 1, successfulActions: 7, failedActions: 1 },
      page: 1,
      limit: 1,
      total: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    })
    expect(mocks.auditFind).toHaveBeenCalledWith(expect.objectContaining({
      $and: expect.arrayContaining([
        { action: 'role_updated' },
        { status: 'success' },
        { createdAt: { $gte: new Date('2026-12-01T00:00:00.000Z'), $lt: new Date('2026-12-03T00:00:00.000Z') } },
      ]),
    }))
  })

  it('rejects invalid filters and unsupported tenant override parameters', async () => {
    expect((await request('?startDate=not-a-date')).status).toBe(400)
    expect((await request('?page=0')).status).toBe(400)
    expect((await request('?organizationId=00000000-0000-4000-8000-000000000002')).status).toBe(400)
  })
})
