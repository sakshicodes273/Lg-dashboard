import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import jwt from 'jsonwebtoken'

const mocks = vi.hoisted(() => {
  let role = 'SUPER_ADMIN'
  const organizations = [
    { name: 'Acme', organizationId: '00000000-0000-4000-8000-000000000001', status: 'active', createdAt: new Date('2026-11-01T00:00:00Z') },
  ]
  const user = vi.fn()
  const userFind = vi.fn()
  const userAggregate = vi.fn()
  const userCount = vi.fn()
  const organizationFindOne = vi.fn()
  const organizationCount = vi.fn()
  const organizationFind = vi.fn()
  const organizationSort = vi.fn()
  const organizationAggregate = vi.fn()
  const organizationCreate = vi.fn()
  const organizationUpdate = vi.fn()
  const setRole = (value: string) => { role = value }

  user.mockImplementation(() => ({
    select: () => ({ lean: () => ({ exec: async () => ({ role, organizationId: '00000000-0000-4000-8000-000000000001' }) }) }),
  }))
  organizationFindOne.mockImplementation(() => ({
    select: () => ({ lean: () => ({ exec: async () => ({
      name: 'Acme',
      organizationId: '00000000-0000-4000-8000-000000000001',
      status: 'active',
      createdAt: new Date('2026-11-01T00:00:00Z'),
    }) }) }),
  }))
  organizationCount.mockImplementation((filter?: Record<string, unknown>) => ({
    exec: async () => filter ? (filter.status === 'suspended' ? 1 : 3) : 4,
  }))
  organizationFind.mockImplementation(() => {
    const query: Record<string, unknown> = {}
    for (const method of ['select', 'sort', 'skip', 'limit', 'lean']) {
      query[method] = () => query
    }
    query.sort = (options: unknown) => {
      organizationSort(options)
      return query
    }
    query.exec = async () => organizations
    return query
  })
  organizationAggregate.mockImplementation(() => ({
    exec: async () => [{ _id: '2026-11', count: 1 }],
  }))
  userAggregate.mockImplementation(() => ({
    exec: async () => [{ _id: '00000000-0000-4000-8000-000000000001', totalMembers: 1 }],
  }))
  userFind.mockImplementation(() => {
    const query: Record<string, unknown> = {}
    for (const method of ['select', 'sort', 'skip', 'limit', 'lean']) {
      query[method] = () => query
    }
    query.exec = async () => [{
      name: 'Admin User',
      email: 'admin@acme.test',
      organizationId: '00000000-0000-4000-8000-000000000001',
      role: 'ORG_ADMIN',
      createdAt: new Date('2026-11-02T00:00:00Z'),
    }]
    return query
  })
  userCount.mockImplementation((filter?: Record<string, unknown>) => ({
    exec: async () => typeof filter?.organizationId === 'string' ? 1 : 12,
  }))
  organizationCreate.mockImplementation(async (input: Record<string, unknown>) => ({
    ...input,
    createdAt: new Date('2026-12-01T00:00:00Z'),
  }))
  organizationUpdate.mockImplementation(() => ({
    select: () => ({
      lean: () => ({
        exec: async () => organizations[0],
      }),
    }),
  }))

  return {
    user,
    userFind,
    userAggregate,
    userCount,
    organizationFindOne,
    organizationCount,
    organizationFind,
    organizationSort,
    organizationAggregate,
    organizationCreate,
    organizationUpdate,
    setRole,
  }
})

vi.mock('../src/models/User.js', () => ({
  User: {
    findById: mocks.user,
    find: mocks.userFind,
    aggregate: mocks.userAggregate,
    countDocuments: mocks.userCount,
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
    countDocuments: mocks.organizationCount,
    find: mocks.organizationFind,
    aggregate: mocks.organizationAggregate,
    create: mocks.organizationCreate,
    findOneAndUpdate: mocks.organizationUpdate,
  },
}))

vi.mock('../src/services/tenantConnectionService.js', () => ({
  getTenantConnection: async () => ({}),
  TenantConnectionUnavailableError: class TenantConnectionUnavailableError extends Error {},
}))
vi.mock('../src/models/ManagedResource.js', () => ({
  getManagedResourceModel: () => ({ countDocuments: () => ({ exec: async () => 0 }) }),
}))
vi.mock('../src/models/UsageRecord.js', () => ({
  getUsageRecordModel: () => ({ aggregate: () => ({ exec: async () => [] }) }),
}))
vi.mock('../src/models/BillingTransaction.js', () => ({
  getBillingTransactionModel: () => ({ aggregate: () => ({ exec: async () => [] }) }),
}))

import app from '../src/app.js'

const secret = 'super-admin-routes-test-secret-with-at-least-32-characters'

describe('Super Admin API', () => {
  let server: ReturnType<typeof app.listen>
  let baseUrl = ''
  let token = ''

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', secret)
    mocks.setRole('SUPER_ADMIN')
    token = jwt.sign({ userId: 'platform-user' }, secret, { expiresIn: '1h' })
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
    return fetch(`${baseUrl}/api/super-admin${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        Cookie: `ledgerguard_session=${token}`,
        Connection: 'close',
        ...init.headers,
      },
    })
  }

  it('requires authentication and denies organization administrators', async () => {
    const unauthenticated = await fetch(`${baseUrl}/api/super-admin/overview`, { headers: { Connection: 'close' } })
    expect(unauthenticated.status).toBe(401)

    mocks.setRole('ORG_ADMIN')
    const denied = await request('/overview')
    expect(denied.status).toBe(403)
    expect((await request('/organizations')).status).toBe(403)
    expect((await request('/organizations/00000000-0000-4000-8000-000000000001', {
      method: 'PATCH',
      body: JSON.stringify({ status: 'suspended' }),
    })).status).toBe(403)
  })

  it('returns platform organization counts and paginated organization data', async () => {
    const overview = await request('/overview')
    expect(overview.status).toBe(200)
    expect(await overview.json()).toMatchObject({
      organizations: 4,
      activeOrganizations: 3,
      suspendedOrganizations: 1,
      pendingOrganizations: null,
      totalUsers: 12,
      organizationUsers: 12,
      organizationGrowth: expect.arrayContaining([
        { month: '2026-11', organizations: 1 },
      ]),
      recentActivity: [{
        name: 'Acme',
        organizationId: '00000000-0000-4000-8000-000000000001',
        status: 'active',
        type: 'organization_registered',
        createdAt: '2026-11-01T00:00:00.000Z',
      }],
    })

    const page = await request('/organizations?search=Acme&page=1&limit=10')
    expect(page.status).toBe(200)
    const pageData = await page.json()
    expect(pageData).toMatchObject({
      organizations: [{ name: 'Acme', status: 'active' }],
      page: 1,
      limit: 10,
      total: 3,
    })
    expect(mocks.organizationFind).toHaveBeenCalledWith(expect.objectContaining({
      $or: expect.arrayContaining([
        { name: { $regex: 'Acme', $options: 'i' } },
        { organizationId: { $regex: 'Acme', $options: 'i' } },
      ]),
    }))
    expect(pageData.organizations[0]).toMatchObject({
      adminEmail: 'admin@acme.test',
      totalMembers: 1,
    })

    const filtered = await request('/organizations?status=suspended&sort=asc')
    expect(filtered.status).toBe(200)
    expect(mocks.organizationFind).toHaveBeenCalledWith({ status: 'suspended' })
    expect(mocks.organizationSort).toHaveBeenLastCalledWith({ createdAt: 1, organizationId: 1 })
    expect((await request('/organizations?status=pending')).status).toBe(400)
  })

  it('returns organization profile and paginated tenant details', async () => {
    const details = await request('/organizations/00000000-0000-4000-8000-000000000001?usersPage=1&usersLimit=10')
    expect(details.status).toBe(200)
    const detailsData = await details.json()
    expect(detailsData).toMatchObject({
      organization: { name: 'Acme', status: 'active' },
      administrator: { name: 'Admin User', email: 'admin@acme.test', role: 'ORG_ADMIN' },
      members: [{ name: 'Admin User', email: 'admin@acme.test', role: 'ORG_ADMIN' }],
      totalMembers: 1,
      resourceUsage: { totalResources: 0, activeResources: 0, usageRecords: 0 },
      billingSummary: null,
    })
    expect(detailsData.activity).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'organization_registered', description: 'Organization registered' }),
      expect.objectContaining({ type: 'member_registered', description: 'Admin User registered' }),
    ]))
    expect((await request('/organizations/not-a-uuid')).status).toBe(400)
  })

  it('creates organizations and validates lifecycle updates', async () => {
    const created = await request('/organizations', {
      method: 'POST',
      body: JSON.stringify({ name: 'New Workspace' }),
    })
    expect(created.status).toBe(201)
    expect(mocks.organizationCreate).toHaveBeenCalledWith({
      name: 'New Workspace',
      organizationId: expect.any(String),
      status: 'active',
    })

    const updated = await request('/organizations/00000000-0000-4000-8000-000000000001', {
      method: 'PATCH',
      body: JSON.stringify({ status: 'suspended' }),
    })
    expect(updated.status).toBe(200)
    expect(mocks.organizationUpdate).toHaveBeenCalledWith(
      { organizationId: '00000000-0000-4000-8000-000000000001' },
      { $set: { status: 'suspended' } },
      { new: true, runValidators: true },
    )

    const invalid = await request('/organizations', {
      method: 'POST',
      body: JSON.stringify({ name: 'x', role: 'SUPER_ADMIN' }),
    })
    expect(invalid.status).toBe(400)
  })
})
