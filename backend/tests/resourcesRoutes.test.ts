import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import jwt from 'jsonwebtoken'

const mocks = vi.hoisted(() => ({
  listManagedResources: vi.fn(),
  createManagedResource: vi.fn(),
  updateManagedResource: vi.fn(),
  deleteManagedResource: vi.fn(),
  findUserById: vi.fn(),
  findOrganization: vi.fn(),
  userRole: 'ORG_ADMIN',
  tenantConnection: {},
  rolePermissionOverride: null as { permissions: string[] } | null,
  setRolePermissionOverride: (permissions: string[] | null) => {
    mocks.rolePermissionOverride = permissions ? { permissions } : null
  },
}))

vi.mock('../src/services/resourceService.js', () => ({
  listManagedResources: mocks.listManagedResources,
  createManagedResource: mocks.createManagedResource,
  updateManagedResource: mocks.updateManagedResource,
  deleteManagedResource: mocks.deleteManagedResource,
}))

vi.mock('../src/services/tenantConnectionService.js', () => ({
  TenantConnectionUnavailableError: class TenantConnectionUnavailableError extends Error {},
  getTenantConnection: vi.fn(async () => mocks.tenantConnection),
}))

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

vi.mock('../src/models/RolePermission.js', () => ({
  RolePermission: {
    findOne: () => ({
      select: () => ({
        lean: () => ({ exec: async () => mocks.rolePermissionOverride }),
      }),
    }),
  },
}))

import app from '../src/app.js'

const secret = 'resource-route-test-secret-with-at-least-32-characters'
const organizationId = '00000000-0000-4000-8000-000000000001'
const resourceId = '64b64c7b2f3a4b5c6d7e8f90'
const resource = {
  _id: resourceId,
  organizationId,
  name: 'Production API',
  resourceType: 'api_requests',
  description: 'Public service',
  status: 'active',
}

describe('managed resources routes', () => {
  let server: ReturnType<typeof app.listen>
  let baseUrl = ''
  let token = ''

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', secret)
    token = jwt.sign(
      { userId: 'user-1', organizationId: '00000000-0000-4000-8000-000000000099', role: 'VIEWER' },
      secret,
      { expiresIn: '7d' },
    )
    mocks.userRole = 'ORG_ADMIN'
    mocks.setRolePermissionOverride(null)
    mocks.findUserById.mockReturnValue({
      select: () => ({ lean: () => ({ exec: async () => ({ organizationId, role: mocks.userRole }) }) }),
    })
    mocks.findOrganization.mockReturnValue({
      select: () => ({ lean: () => ({ exec: async () => ({ status: 'active' }) }) }),
    })
    mocks.listManagedResources.mockReset().mockResolvedValue([resource])
    mocks.createManagedResource.mockReset().mockResolvedValue(resource)
    mocks.updateManagedResource.mockReset().mockResolvedValue(resource)
    mocks.deleteManagedResource.mockReset().mockResolvedValue(resource)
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
    return fetch(`${baseUrl}/api/resources${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        Cookie: `ledgerguard_session=${token}`,
        Connection: 'close',
        ...init.headers,
      },
    })
  }

  it('lists catalog entries in the authenticated tenant', async () => {
    const response = await request('/')

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ resources: [resource] })
    expect(mocks.listManagedResources).toHaveBeenCalledWith(mocks.tenantConnection, organizationId)
  })

  it('creates a resource using the session organization and rejects invalid types', async () => {
    const response = await request('/', {
      method: 'POST',
      body: JSON.stringify({
        name: '  Production API  ',
        resourceType: 'api_requests',
        description: ' Public service ',
      }),
    })

    expect(response.status).toBe(201)
    expect(mocks.createManagedResource).toHaveBeenCalledWith(mocks.tenantConnection, {
      organizationId,
      name: 'Production API',
      resourceType: 'api_requests',
      description: 'Public service',
    })

    const invalid = await request('/', {
      method: 'POST',
      body: JSON.stringify({ name: 'Unknown', resourceType: 'other' }),
    })
    expect(invalid.status).toBe(400)
    expect(mocks.createManagedResource).toHaveBeenCalledTimes(1)
  })

  it('updates and deletes only resources belonging to the authenticated organization', async () => {
    const updated = await request(`/${resourceId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'inactive' }),
    })
    expect(updated.status).toBe(200)
    expect(mocks.updateManagedResource).toHaveBeenCalledWith(
      mocks.tenantConnection,
      organizationId,
      resourceId,
      { status: 'inactive' },
    )

    const deleted = await request(`/${resourceId}`, { method: 'DELETE' })
    expect(deleted.status).toBe(204)
    expect(mocks.deleteManagedResource).toHaveBeenCalledWith(
      mocks.tenantConnection,
      organizationId,
      resourceId,
    )
  })

  it('validates identifiers and requires authentication', async () => {
    const invalid = await request('/not-an-object-id', { method: 'DELETE' })
    expect(invalid.status).toBe(400)

    const unauthenticated = await fetch(`${baseUrl}/api/resources`)
    expect(unauthenticated.status).toBe(401)
    expect(mocks.listManagedResources).not.toHaveBeenCalled()
  })

  it('uses the database membership instead of JWT organization claims and blocks viewer mutations', async () => {
    const listed = await request('/')
    expect(listed.status).toBe(200)
    expect(mocks.listManagedResources).toHaveBeenCalledWith(mocks.tenantConnection, organizationId)

    mocks.userRole = 'VIEWER'
    const denied = await request('/', {
      method: 'POST',
      body: JSON.stringify({ name: 'Blocked', resourceType: 'compute' }),
    })
    expect(denied.status).toBe(403)
    expect(mocks.createManagedResource).not.toHaveBeenCalled()

    mocks.userRole = 'SUPER_ADMIN'
    const platformAdminTenantRequest = await request('/')
    expect(platformAdminTenantRequest.status).toBe(403)
    expect(mocks.listManagedResources).toHaveBeenCalledTimes(1)
  })

  it('allows billing managers to read inventory but not change resources', async () => {
    mocks.userRole = 'BILLING_MANAGER'
    const listed = await request('/')
    expect(listed.status).toBe(200)
    expect(mocks.listManagedResources).toHaveBeenCalledWith(mocks.tenantConnection, organizationId)

    const denied = await request('/', {
      method: 'POST',
      body: JSON.stringify({ name: 'Blocked', resourceType: 'compute' }),
    })
    expect(denied.status).toBe(403)
    expect(mocks.createManagedResource).not.toHaveBeenCalled()
  })

  it('enforces database permission overrides on protected API requests', async () => {
    mocks.userRole = 'VIEWER'
    mocks.setRolePermissionOverride([])

    const denied = await request('/')
    expect(denied.status).toBe(403)
    expect(await denied.json()).toEqual({ message: 'You do not have permission to perform this action' })
    expect(mocks.listManagedResources).not.toHaveBeenCalled()
  })
})
