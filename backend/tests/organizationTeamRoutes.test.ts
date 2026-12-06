import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import jwt from 'jsonwebtoken'

const mocks = vi.hoisted(() => {
  const organizationId = '00000000-0000-4000-8000-000000000001'
  const otherOrganizationId = '00000000-0000-4000-8000-000000000002'
  const memberId = '64b64c7b2f3a4b5c6d7e8f91'
  let role = 'ORG_ADMIN'
  let targetRole = 'DEVELOPER'
  let adminCount = 2
  let accountExists = false
  let invitationRecord: Record<string, unknown> | null = {
    _id: '64b64c7b2f3a4b5c6d7e8f92',
    email: 'new-member@example.com',
    organizationId,
    role: 'DEVELOPER',
    status: 'pending',
    expiresAt: new Date(Date.now() + 60_000),
  }
  const member = {
    _id: memberId,
    name: 'Team Member',
    email: 'member@example.com',
    role: 'DEVELOPER',
    createdAt: new Date('2026-01-01T00:00:00Z'),
  }
  const query = (result: unknown) => {
    const chain = {
      select: () => chain,
      sort: () => chain,
      skip: () => chain,
      limit: () => chain,
      lean: () => chain,
      exec: async () => result,
    }
    return chain
  }
  const findUserById = vi.fn(() => ({
    select: () => ({
      lean: () => ({
        exec: async () => ({ organizationId, role }),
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
  const findUsers = vi.fn(() => query([member]))
  const countUsers = vi.fn((filter: Record<string, unknown>) => query(
    typeof filter.role === 'object' && filter.role !== null && '$in' in filter.role ? adminCount : 1,
  ))
  const findUser = vi.fn(() => query({ _id: memberId, role: targetRole }))
  const updateUser = vi.fn(() => query(member))
  const deleteUser = vi.fn(() => query(member))
  const userExists = vi.fn(async () => accountExists)
  const createUser = vi.fn(async (input: Record<string, unknown>) => ({ _id: memberId, ...input }))
  const findInvitations = vi.fn(() => query([invitationRecord]))
  const findInvitation = vi.fn((filter: Record<string, unknown>) => query(
    'tokenHash' in filter ? invitationRecord : null,
  ))
  const createInvitation = vi.fn(async (input: Record<string, unknown>) => ({
    _id: '64b64c7b2f3a4b5c6d7e8f92',
    ...input,
  }))
  const updateInvitation = vi.fn(() => query(invitationRecord))
  const updateInvitationStatus = vi.fn(() => query({ modifiedCount: 1 }))

  return {
    organizationId,
    otherOrganizationId,
    memberId,
    findUserById,
    findOrganization,
    findUsers,
    countUsers,
    findUser,
    updateUser,
    deleteUser,
    userExists,
    createUser,
    findInvitations,
    findInvitation,
    createInvitation,
    updateInvitation,
    updateInvitationStatus,
    setRole: (nextRole: string) => { role = nextRole },
    setTargetRole: (nextRole: string) => { targetRole = nextRole },
    setAdminCount: (count: number) => { adminCount = count },
    setAccountExists: (exists: boolean) => { accountExists = exists },
    setInvitation: (invitation: Record<string, unknown> | null) => { invitationRecord = invitation },
  }
})

vi.mock('../src/models/User.js', () => ({
  User: {
    findById: mocks.findUserById,
    find: mocks.findUsers,
    countDocuments: mocks.countUsers,
    findOne: mocks.findUser,
    findOneAndUpdate: mocks.updateUser,
    findOneAndDelete: mocks.deleteUser,
    exists: mocks.userExists,
    create: mocks.createUser,
  },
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
    findOne: () => ({ select: () => ({ lean: () => ({ exec: async () => null }) }) }),
  },
}))

vi.mock('../src/models/OrganizationInvitation.js', () => ({
  OrganizationInvitation: {
    find: mocks.findInvitations,
    findOne: mocks.findInvitation,
    create: mocks.createInvitation,
    findOneAndUpdate: mocks.updateInvitation,
    updateOne: mocks.updateInvitationStatus,
  },
}))

vi.mock('../src/models/AdminAction.js', () => ({
  AdminAction: { create: vi.fn(async (action: Record<string, unknown>) => action) },
}))

import app from '../src/app.js'

const secret = 'organization-team-test-secret-with-at-least-32-characters'
const invitationToken = 'a'.repeat(64)

describe('organization team routes', () => {
  let server: ReturnType<typeof app.listen>
  let baseUrl = ''
  let token = ''

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', secret)
    mocks.setRole('ORG_ADMIN')
    mocks.setTargetRole('DEVELOPER')
    mocks.setAdminCount(2)
    mocks.setAccountExists(false)
    mocks.setInvitation({
      _id: '64b64c7b2f3a4b5c6d7e8f92',
      email: 'new-member@example.com',
      organizationId: mocks.organizationId,
      role: 'DEVELOPER',
      status: 'pending',
      expiresAt: new Date(Date.now() + 60_000),
    })
    for (const mock of [
      mocks.findUsers,
      mocks.countUsers,
      mocks.findUser,
      mocks.updateUser,
      mocks.deleteUser,
      mocks.userExists,
      mocks.createUser,
      mocks.findInvitations,
      mocks.findInvitation,
      mocks.createInvitation,
      mocks.updateInvitation,
      mocks.updateInvitationStatus,
    ]) mock.mockClear()
    mocks.userExists.mockResolvedValue(false)
    mocks.createUser.mockImplementation(async (input: Record<string, unknown>) => ({ _id: mocks.memberId, ...input }))
    mocks.createInvitation.mockImplementation(async (input: Record<string, unknown>) => ({
      _id: '64b64c7b2f3a4b5c6d7e8f92',
      ...input,
    }))
    token = jwt.sign({
      userId: '000000000000000000000001',
      organizationId: mocks.otherOrganizationId,
      role: 'VIEWER',
    }, secret, { expiresIn: '1h' })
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
    return fetch(`${baseUrl}/api/organization/team${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        Cookie: `ledgerguard_session=${token}`,
        Connection: 'close',
        ...init.headers,
      },
    })
  }

  it('requires authentication and scopes directory queries to current database membership', async () => {
    const unauthenticated = await fetch(`${baseUrl}/api/organization/team`, { headers: { Connection: 'close' } })
    expect(unauthenticated.status).toBe(401)

    const response = await request('/?search=Member')
    expect(response.status).toBe(200)
    expect(mocks.findUsers).toHaveBeenCalledWith({
      organizationId: mocks.organizationId,
      role: { $ne: 'SUPER_ADMIN' },
      $or: [{ name: /Member/i }, { email: /Member/i }],
    })
    expect(await response.json()).toMatchObject({
      members: [{ id: mocks.memberId, email: 'member@example.com', role: 'DEVELOPER' }],
      total: 1,
    })
  })

  it('restricts role changes and removal to admins and prevents losing the last admin', async () => {
    mocks.setTargetRole('ORG_ADMIN')
    mocks.setAdminCount(1)
    const lastAdmin = await request(`/${mocks.memberId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role: 'VIEWER' }),
    })
    expect(lastAdmin.status).toBe(409)
    expect(mocks.updateUser).not.toHaveBeenCalled()

    mocks.setRole('VIEWER')
    const denied = await request(`/${mocks.memberId}`, {
      method: 'DELETE',
    })
    expect(denied.status).toBe(403)
    expect(mocks.deleteUser).not.toHaveBeenCalled()
  })

  it('rejects organization and self-selected role fields from member updates', async () => {
    const response = await request(`/${mocks.memberId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role: 'ORG_ADMIN', organizationId: mocks.otherOrganizationId }),
    })
    expect(response.status).toBe(400)
    expect(mocks.updateUser).not.toHaveBeenCalled()
  })

  it('updates another member only through a query scoped to the current organization', async () => {
    const response = await request(`/${mocks.memberId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role: 'BILLING_MANAGER' }),
    })
    expect(response.status).toBe(200)
    expect(mocks.updateUser).toHaveBeenCalledWith(
      { _id: mocks.memberId, organizationId: mocks.organizationId, role: { $ne: 'SUPER_ADMIN' } },
      { $set: { role: 'BILLING_MANAGER' } },
      { new: true, runValidators: true },
    )
  })

  it('updates account status only within the organization and prevents self-deactivation', async () => {
    const response = await request(`/${mocks.memberId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: false }),
    })
    expect(response.status).toBe(200)
    expect(mocks.findUser).toHaveBeenCalledWith({ _id: mocks.memberId, organizationId: mocks.organizationId, role: { $ne: 'SUPER_ADMIN' } })
    expect(mocks.updateUser).toHaveBeenCalledWith(
      { _id: mocks.memberId, organizationId: mocks.organizationId, role: { $ne: 'SUPER_ADMIN' } },
      { $set: { isActive: false } },
      { new: true, runValidators: true },
    )

    const self = await request('/000000000000000000000001/status', {
      method: 'PATCH',
      body: JSON.stringify({ isActive: false }),
    })
    expect(self.status).toBe(400)

    mocks.setTargetRole('SUPER_ADMIN')
    const platformAccount = await request(`/${mocks.memberId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: false }),
    })
    expect(platformAccount.status).toBe(403)
  })

  it('creates a hashed, organization-scoped invitation and refuses client-selected tenants', async () => {
    const spoofed = await request('/invitations', {
      method: 'POST',
      body: JSON.stringify({
        email: 'new-member@example.com',
        role: 'DEVELOPER',
        organizationId: mocks.otherOrganizationId,
      }),
    })
    expect(spoofed.status).toBe(400)
    expect(mocks.createInvitation).not.toHaveBeenCalled()

    const response = await request('/invitations', {
      method: 'POST',
      body: JSON.stringify({ email: ' New-Member@example.com ', role: 'DEVELOPER' }),
    })
    expect(response.status).toBe(201)
    const payload = await response.json() as { token: string }
    expect(payload.token).toMatch(/^[\da-f]{64}$/)
    expect(mocks.createInvitation).toHaveBeenCalledWith(expect.objectContaining({
      email: 'new-member@example.com',
      organizationId: mocks.organizationId,
      role: 'DEVELOPER',
      invitedBy: '000000000000000000000001',
      status: 'pending',
      tokenHash: expect.not.stringMatching(new RegExp(`^${payload.token}$`)),
      expiresAt: expect.any(Date),
    }))
  })

  it('denies non-admin invitation management', async () => {
    mocks.setRole('DEVELOPER')
    const response = await request('/invitations', {
      method: 'POST',
      body: JSON.stringify({ email: 'new-member@example.com', role: 'VIEWER' }),
    })
    expect(response.status).toBe(403)
    expect(mocks.createInvitation).not.toHaveBeenCalled()
  })

  it('denies billing managers from changing organization membership', async () => {
    mocks.setRole('BILLING_MANAGER')
    const roleChange = await request(`/${mocks.memberId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role: 'VIEWER' }),
    })
    const invitation = await request('/invitations', {
      method: 'POST',
      body: JSON.stringify({ email: 'new-member@example.com', role: 'VIEWER' }),
    })

    expect(roleChange.status).toBe(403)
    expect(invitation.status).toBe(403)
    expect(mocks.updateUser).not.toHaveBeenCalled()
    expect(mocks.createInvitation).not.toHaveBeenCalled()
  })

  it('accepts a valid single-use invite without accepting a client-supplied organization', async () => {
    const response = await fetch(`${baseUrl}/api/organization/team/invitations/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Connection: 'close' },
      body: JSON.stringify({
        token: invitationToken,
        name: 'Invited Member',
        password: 'a-secure-password',
      }),
    })
    expect(response.status).toBe(201)
    expect(mocks.findInvitation).toHaveBeenCalledWith(expect.objectContaining({
      tokenHash: expect.not.stringMatching(new RegExp(`^${invitationToken}$`)),
      status: 'pending',
    }))
    expect(mocks.updateInvitation).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'pending' }),
      expect.objectContaining({ $set: expect.objectContaining({ status: 'accepted' }) }),
      { new: true },
    )
    expect(mocks.createUser).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Invited Member',
      email: 'new-member@example.com',
      organizationId: mocks.organizationId,
      role: 'DEVELOPER',
      password: expect.not.stringMatching(/^a-secure-password$/),
    }))
  })
})
