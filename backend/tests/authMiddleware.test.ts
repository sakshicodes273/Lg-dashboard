import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import jwt from 'jsonwebtoken'
import type { Response } from 'express'

const mocks = vi.hoisted(() => ({
  findUserById: vi.fn(),
  findOrganization: vi.fn(),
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

import {
  requireAuth,
  requireRoles,
  type AuthenticatedRequest,
} from '../src/middleware/authMiddleware.js'
import { getJwtSecret } from '../src/config/security.js'

const secret = 'middleware-test-secret-with-at-least-32-characters'
const organizationId = '00000000-0000-4000-8000-000000000001'

function setUser(user: Record<string, unknown> | null) {
  mocks.findUserById.mockReturnValue({
    select: () => ({ lean: () => ({ exec: async () => user }) }),
  })
}

function setOrganization(organization: Record<string, unknown> | null) {
  mocks.findOrganization.mockReturnValue({
    select: () => ({ lean: () => ({ exec: async () => organization }) }),
  })
}

function invoke(token?: string) {
  const req = {
    cookies: token ? { ledgerguard_session: token } : {},
  } as AuthenticatedRequest
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
    clearCookie: vi.fn(),
  } as unknown as Response
  const next = vi.fn()

  return { req, res, next, resPromise: requireAuth(req, res, next) }
}

describe('JWT authentication middleware', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', secret)
    mocks.findUserById.mockReset()
    mocks.findOrganization.mockReset()
    setUser({ organizationId, role: 'ORG_ADMIN' })
    setOrganization({ status: 'active' })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('loads the current role and organization from the database, not stale JWT claims', async () => {
    const token = jwt.sign({
      userId: 'user-1',
      organizationId: '00000000-0000-4000-8000-000000000099',
      role: 'VIEWER',
    }, secret, {
      algorithm: 'HS256',
      expiresIn: '1h',
    })

    const { req, next, resPromise } = invoke(token)
    await resPromise

    expect(next).toHaveBeenCalledOnce()
    expect(mocks.findUserById).toHaveBeenCalledWith('user-1')
    expect(req.auth).toEqual({ userId: 'user-1', organizationId, role: 'ORG_ADMIN' })
  })

  it.each([
    ['invalid signature', 'not-a-valid-token'],
    ['expired token', jwt.sign({ userId: 'user-1' }, secret, { expiresIn: -1 })],
    ['token without expiration', jwt.sign({ userId: 'user-1' }, secret)],
    ['token without a user ID', jwt.sign({}, secret, { expiresIn: '1h' })],
    ['token signed with a different algorithm', jwt.sign({ userId: 'user-1' }, secret, { algorithm: 'HS512', expiresIn: '1h' })],
  ])('rejects an %s', async (_description, token) => {
    const { res, next, resPromise } = invoke(token)
    await resPromise

    expect(next).not.toHaveBeenCalled()
    expect(res.clearCookie).toHaveBeenCalledWith('ledgerguard_session', { path: '/' })
    expect(res.status).toHaveBeenCalledWith(401)
  })

  it('rejects a missing session cookie', async () => {
    const { res, next, resPromise } = invoke()
    await resPromise

    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({ message: 'Authentication required' })
  })

  it('rejects deleted users and suspended organizations', async () => {
    const token = jwt.sign({ userId: 'user-1' }, secret, { expiresIn: '1h' })
    setUser(null)
    const deletedUser = invoke(token)
    await deletedUser.resPromise
    expect(deletedUser.res.status).toHaveBeenCalledWith(401)

    setUser({ organizationId, role: 'ORG_ADMIN' })
    setOrganization({ status: 'suspended' })
    const suspendedOrganization = invoke(token)
    await suspendedOrganization.resPromise
    expect(suspendedOrganization.res.status).toHaveBeenCalledWith(403)
    expect(suspendedOrganization.next).not.toHaveBeenCalled()
  })

  it('rejects deactivated users and clears their session cookie', async () => {
    setUser({ organizationId, role: 'ORG_ADMIN', isActive: false })
    const token = jwt.sign({ userId: 'user-1' }, secret, { expiresIn: '1h' })
    const { res, next, resPromise } = invoke(token)
    await resPromise

    expect(next).not.toHaveBeenCalled()
    expect(res.clearCookie).toHaveBeenCalledWith('ledgerguard_session', { path: '/' })
    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.json).toHaveBeenCalledWith({ message: 'This account has been deactivated' })
  })

  it('allows a super admin without organization membership', async () => {
    setUser({ role: 'SUPER_ADMIN' })
    const token = jwt.sign({ userId: 'platform-admin' }, secret, { expiresIn: '1h' })

    const { req, next, resPromise } = invoke(token)
    await resPromise

    expect(req.auth).toEqual({ userId: 'platform-admin', role: 'SUPER_ADMIN' })
    expect(mocks.findOrganization).not.toHaveBeenCalled()
    expect(next).toHaveBeenCalledOnce()
  })

  it('passes database failures to the error handler instead of treating them as invalid credentials', async () => {
    const databaseError = new Error('Database unavailable')
    mocks.findUserById.mockReturnValue({
      select: () => ({ lean: () => ({ exec: async () => { throw databaseError } }) }),
    })
    const token = jwt.sign({ userId: 'user-1' }, secret, { expiresIn: '1h' })

    const { next, resPromise } = invoke(token)
    await resPromise

    expect(next).toHaveBeenCalledWith(databaseError)
  })

  it('enforces route role permissions', () => {
    const req = { auth: { userId: 'user-1', organizationId, role: 'VIEWER' } } as AuthenticatedRequest
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    } as unknown as Response
    const next = vi.fn()

    requireRoles('ORG_ADMIN', 'BILLING_MANAGER')(req, res, next)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(next).not.toHaveBeenCalled()
  })

  it('requires a JWT secret with at least 32 characters', () => {
    vi.stubEnv('JWT_SECRET', 'too-short')

    expect(() => getJwtSecret()).toThrow('JWT_SECRET must be set')
  })
})
