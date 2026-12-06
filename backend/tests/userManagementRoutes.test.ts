import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import jwt from 'jsonwebtoken'

const mocks = vi.hoisted(() => {
  const organizationId = '00000000-0000-4000-8000-000000000001'
  const targetId = '64b64c7b2f3a4b5c6d7e8f91'
  let actorRole = 'SUPER_ADMIN'
  let actorId = '000000000000000000000001'
  let targetRole = 'DEVELOPER'
  const actor = vi.fn()
  const findUsers = vi.fn()
  const countUsers = vi.fn()
  const findUser = vi.fn()
  const updateUser = vi.fn()
  const findOrganizations = vi.fn()
  const findOrganization = vi.fn()
  const countInvitations = vi.fn()
  const findActions = vi.fn()
  const createAction = vi.fn()
  const organization = { organizationId, name: 'Acme', status: 'active' }
  const target = {
    _id: targetId,
    name: 'Team Member',
    email: 'member@example.com',
    organizationId,
    role: 'DEVELOPER',
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  }
  const chain = (result: unknown) => {
    const query: Record<string, unknown> = {}
    for (const method of ['select', 'sort', 'skip', 'limit', 'lean']) query[method] = () => query
    query.exec = async () => result
    return query
  }
  actor.mockImplementation(() => ({
    select: () => ({ lean: () => ({ exec: async () => ({
      role: actorRole,
      organizationId: actorRole === 'SUPER_ADMIN' ? undefined : organizationId,
      isActive: true,
    }) }) }),
  }))
  findUsers.mockImplementation(() => chain([target]))
  countUsers.mockImplementation((filter?: Record<string, unknown>) => chain(
    !filter || Object.keys(filter).length === 0 ? 4
      : filter.isActive === false ? 1
        : filter.role === 'SUPER_ADMIN' ? 1
          : filter.role && typeof filter.role === 'object' ? 1 : 3,
  ))
  findUser.mockImplementation((filter: Record<string, unknown>) => chain(
    filter._id === targetId && (!filter.organizationId || filter.organizationId === organizationId)
      ? { ...target, role: targetRole }
      : null,
  ))
  updateUser.mockImplementation((filter: Record<string, unknown>, update: Record<string, Record<string, unknown>>) => {
    const value = update.$set
    if ('role' in value) targetRole = String(value.role)
    if ('isActive' in value) target.isActive = Boolean(value.isActive)
    return chain(filter._id === targetId ? { ...target, role: targetRole } : null)
  })
  findOrganizations.mockImplementation(() => chain([organization]))
  findOrganization.mockImplementation(() => chain(organization))
  countInvitations.mockImplementation(() => chain(2))
  findActions.mockImplementation(() => chain([{
    actorUserId: '000000000000000000000002',
    action: 'role_updated',
    previousRole: 'DEVELOPER',
    newRole: 'VIEWER',
    createdAt: new Date('2026-02-01T00:00:00.000Z'),
  }]))
  createAction.mockImplementation(async (action: Record<string, unknown>) => action)

  return {
    organizationId, targetId, target, actor, findUsers, countUsers, findUser, updateUser,
    findOrganizations, findOrganization, countInvitations, findActions, createAction,
    setActor: (role: string, id = '000000000000000000000001') => { actorRole = role; actorId = id },
    getActorId: () => actorId,
    setTargetRole: (role: string) => { targetRole = role },
  }
})

vi.mock('../src/models/User.js', () => ({
  User: {
    findById: mocks.actor,
    find: mocks.findUsers,
    countDocuments: mocks.countUsers,
    findOne: mocks.findUser,
    findOneAndUpdate: mocks.updateUser,
  },
  normalizeUserRole: (role: string) => ({
    owner: 'ORG_ADMIN',
    admin: 'ORG_ADMIN',
    member: 'DEVELOPER',
  }[role] ?? role),
  userRoles: ['SUPER_ADMIN', 'ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'],
}))
vi.mock('../src/models/Organization.js', () => ({
  Organization: { find: mocks.findOrganizations, findOne: mocks.findOrganization },
}))
vi.mock('../src/models/OrganizationInvitation.js', () => ({
  OrganizationInvitation: { countDocuments: mocks.countInvitations },
}))
vi.mock('../src/models/AdminAction.js', () => ({
  AdminAction: { create: mocks.createAction, find: mocks.findActions },
}))
vi.mock('../src/models/RolePermission.js', () => ({
  RolePermission: {
    findOne: () => ({ select: () => ({ lean: () => ({ exec: async () => null }) }) }),
  },
}))

import app from '../src/app.js'

const secret = 'user-management-test-secret-with-at-least-32-characters'

describe('Super Admin user management API', () => {
  let server: ReturnType<typeof app.listen>
  let baseUrl = ''
  let token = ''

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', secret)
    mocks.setActor('SUPER_ADMIN')
    mocks.setTargetRole('DEVELOPER')
    mocks.updateUser.mockClear()
    mocks.createAction.mockClear()
    token = jwt.sign({ userId: mocks.getActorId() }, secret, { expiresIn: '1h' })
    server = app.listen(0)
    await new Promise<void>((resolve) => server.once('listening', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port')
    baseUrl = `http://127.0.0.1:${address.port}`
  })

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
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

  it('returns database-derived user statistics including pending invitations', async () => {
    const response = await request('/users/statistics')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      totalUsers: 4,
      activeUsers: 3,
      inactiveUsers: 1,
      superAdmins: 1,
      organizationAdmins: 1,
      pendingInvitations: 2,
    })
  })

  it('lists safe user fields with pagination, escaped search, and validated filters', async () => {
    const response = await request('/users?search=member%40example.com&role=DEVELOPER&status=active&page=1&limit=10')
    expect(response.status).toBe(200)
    const result = await response.json()
    expect(result).toMatchObject({
      users: [{ id: mocks.targetId, name: 'Team Member', organizationName: 'Acme', isActive: true }],
      page: 1,
      limit: 10,
      total: 3,
    })
    expect(result.users[0]).not.toHaveProperty('password')
    expect(mocks.findUsers).toHaveBeenCalledWith(expect.objectContaining({
      $and: expect.arrayContaining([expect.objectContaining({ role: { $in: ['DEVELOPER', 'member'] } })]),
    }))
    expect((await request('/users?status=unknown')).status).toBe(400)
    expect((await request('/users?page=0')).status).toBe(400)
  })

  it('returns user and organization details without credentials and includes admin history', async () => {
    const response = await request(`/users/${mocks.targetId}`)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      user: { id: mocks.targetId, email: 'member@example.com', role: 'DEVELOPER' },
      organization: { name: 'Acme', organizationId: mocks.organizationId },
      lastLogin: null,
      adminActions: [{ action: 'role_updated', previousRole: 'DEVELOPER', newRole: 'VIEWER' }],
    })
  })

  it('updates roles and logs the actor, while rejecting self changes and invalid roles', async () => {
    const updated = await request(`/users/${mocks.targetId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role: 'VIEWER' }),
    })
    expect(updated.status).toBe(200)
    expect(mocks.updateUser).toHaveBeenCalledWith(
      { _id: mocks.targetId },
      { $set: { role: 'VIEWER' } },
      { new: true, runValidators: true },
    )
    expect(mocks.createAction).toHaveBeenCalledWith(expect.objectContaining({
      actorUserId: mocks.getActorId(),
      targetUserId: mocks.targetId,
      action: 'role_updated',
      previousRole: 'DEVELOPER',
      newRole: 'VIEWER',
    }))
    expect((await request(`/users/${mocks.getActorId()}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role: 'ORG_ADMIN' }),
    })).status).toBe(400)
    expect((await request(`/users/${mocks.targetId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role: 'INVALID' }),
    })).status).toBe(400)
  })

  it('updates account status, prevents self changes, and denies organization admins global access', async () => {
    const updated = await request(`/users/${mocks.targetId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: false }),
    })
    expect(updated.status).toBe(200)
    expect(mocks.createAction).toHaveBeenCalledWith(expect.objectContaining({
      targetUserId: mocks.targetId,
      action: 'account_deactivated',
    }))
    expect((await request(`/users/${mocks.getActorId()}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: false }),
    })).status).toBe(400)
    expect((await request(`/users/${mocks.targetId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: 'false' }),
    })).status).toBe(400)

    mocks.setActor('ORG_ADMIN')
    token = jwt.sign({ userId: mocks.getActorId() }, secret, { expiresIn: '1h' })
    expect((await request('/users')).status).toBe(403)
  })

  it('rejects invalid JWT sessions', async () => {
    token = 'invalid'
    expect((await request('/users')).status).toBe(401)
  })
})
