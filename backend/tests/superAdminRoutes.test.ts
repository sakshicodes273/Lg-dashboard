import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import jwt from 'jsonwebtoken'

const mocks = vi.hoisted(() => {
  let role = 'SUPER_ADMIN'
  const organizations = [
    { name: 'Acme', organizationId: '00000000-0000-4000-8000-000000000001', status: 'active', createdAt: new Date('2026-11-01T00:00:00Z') },
  ]
  const user = vi.fn()
  const organizationFindOne = vi.fn()
  const organizationCount = vi.fn()
  const organizationFind = vi.fn()
  const organizationCreate = vi.fn()
  const organizationUpdate = vi.fn()
  const setRole = (value: string) => { role = value }

  user.mockImplementation(() => ({
    select: () => ({ lean: () => ({ exec: async () => ({ role, organizationId: '00000000-0000-4000-8000-000000000001' }) }) }),
  }))
  organizationFindOne.mockImplementation(() => ({
    select: () => ({ lean: () => ({ exec: async () => ({ status: 'active' }) }) }),
  }))
  organizationCount.mockImplementation((filter?: Record<string, unknown>) => ({
    exec: async () => filter ? (filter.status === 'suspended' ? 1 : 3) : 4,
  }))
  organizationFind.mockImplementation(() => ({
    select: () => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: () => ({ exec: async () => organizations }),
          }),
        }),
      }),
    }),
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
    organizationFindOne,
    organizationCount,
    organizationFind,
    organizationCreate,
    organizationUpdate,
    setRole,
  }
})

vi.mock('../src/models/User.js', () => ({
  User: {
    findById: mocks.user,
    countDocuments: () => ({ exec: async () => 12 }),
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
    create: mocks.organizationCreate,
    findOneAndUpdate: mocks.organizationUpdate,
  },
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
  })

  it('returns platform organization counts and paginated organization data', async () => {
    const overview = await request('/overview')
    expect(overview.status).toBe(200)
    expect(await overview.json()).toEqual({
      organizations: 4,
      activeOrganizations: 3,
      suspendedOrganizations: 1,
      organizationUsers: 12,
    })

    const page = await request('/organizations?search=Acme&page=1&limit=10')
    expect(page.status).toBe(200)
    expect(await page.json()).toMatchObject({
      organizations: [{ name: 'Acme', status: 'active' }],
      page: 1,
      limit: 10,
      total: 3,
    })
    expect(mocks.organizationFind).toHaveBeenCalledWith(expect.objectContaining({
      name: { $regex: 'Acme', $options: 'i' },
    }))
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
