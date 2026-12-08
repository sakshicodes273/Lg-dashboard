import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import jwt from 'jsonwebtoken'

const mocks = vi.hoisted(() => {
  let role = 'ORG_ADMIN'
  const organizationId = '00000000-0000-4000-8000-000000000001'
  const findUserById = vi.fn(() => ({
    select: () => ({
      lean: () => ({
        exec: async () => ({ organizationId, role }),
      }),
    }),
  }))
  const findOrganization = vi.fn(() => ({
    select: (fields: string) => ({
      lean: () => ({
        exec: async () => fields === 'status'
          ? { status: 'active' }
          : { name: 'Acme', organizationId, status: 'active' },
      }),
    }),
  }))
  const updateOrganization = vi.fn(() => ({
    select: () => ({
      lean: () => ({
        exec: async () => ({ name: 'Updated Acme', organizationId, status: 'active' }),
      }),
    }),
  }))
  const recordAuditEvent = vi.fn()
  return {
    findUserById,
    findOrganization,
    updateOrganization,
    recordAuditEvent,
    setRole: (nextRole: string) => { role = nextRole },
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
  Organization: {
    findOne: mocks.findOrganization,
    findOneAndUpdate: mocks.updateOrganization,
  },
}))
vi.mock('../src/services/auditLogService.js', () => ({
  recordAuditEvent: mocks.recordAuditEvent,
}))

import app from '../src/app.js'

const secret = 'organization-settings-test-secret-with-at-least-32-characters'
const organizationId = '00000000-0000-4000-8000-000000000001'

describe('organization settings routes', () => {
  let server: ReturnType<typeof app.listen>
  let baseUrl = ''
  let token = ''

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', secret)
    mocks.setRole('ORG_ADMIN')
    mocks.findOrganization.mockClear()
    mocks.updateOrganization.mockClear()
    mocks.recordAuditEvent.mockReset().mockResolvedValue(undefined)
    token = jwt.sign({
      userId: 'user-1',
      organizationId: '00000000-0000-4000-8000-000000000099',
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

  function request(init: RequestInit = {}) {
    return fetch(`${baseUrl}/api/organization/settings`, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        Cookie: `ledgerguard_session=${token}`,
        Connection: 'close',
        ...init.headers,
      },
    })
  }

  it('requires authentication and loads settings from the current database membership', async () => {
    const unauthenticated = await fetch(`${baseUrl}/api/organization/settings`, { headers: { Connection: 'close' } })
    expect(unauthenticated.status).toBe(401)

    const response = await request()
    expect(response.status).toBe(200)
    expect(mocks.findOrganization).toHaveBeenLastCalledWith({ organizationId })
    expect(await response.json()).toEqual({
      organization: { name: 'Acme', organizationId, status: 'active' },
    })
  })

  it('allows only organization admins to edit the organization name', async () => {
    const response = await request({ method: 'PATCH', body: JSON.stringify({ name: 'Updated Acme' }) })
    expect(response.status).toBe(200)
    expect(mocks.updateOrganization).toHaveBeenCalledWith(
      { organizationId },
      { $set: { name: 'Updated Acme' } },
      { new: true, runValidators: true },
    )
    expect(mocks.recordAuditEvent).toHaveBeenCalledWith(expect.objectContaining({
      actorUserId: 'user-1',
      actorRole: 'ORG_ADMIN',
      organizationId,
      action: 'organization_updated',
      module: 'organization_settings',
      metadata: { changedFields: ['name'] },
    }))

    mocks.setRole('VIEWER')
    const denied = await request({ method: 'PATCH', body: JSON.stringify({ name: 'Blocked' }) })
    expect(denied.status).toBe(403)
    expect(mocks.updateOrganization).toHaveBeenCalledTimes(1)
  })

  it('rejects organization IDs supplied in settings requests', async () => {
    const response = await request({
      method: 'PATCH',
      body: JSON.stringify({ name: 'Spoof', organizationId: '00000000-0000-4000-8000-000000000099' }),
    })
    expect(response.status).toBe(400)
    expect(mocks.updateOrganization).not.toHaveBeenCalled()
  })

  it('saves optional Indian business fields while deriving the organization from membership', async () => {
    const response = await request({
      method: 'PATCH',
      body: JSON.stringify({
        name: 'Updated Acme',
        legalName: 'Acme Technologies Private Limited',
        address: '12 MG Road',
        city: 'Bengaluru',
        stateUt: 'Karnataka',
        pinCode: '560001',
        gstin: '29abcde1234f1z5',
        pan: 'abcde1234f',
        contactPhone: '+91 98765 43210',
      }),
    })
    expect(response.status).toBe(200)
    expect(mocks.updateOrganization).toHaveBeenCalledWith(
      { organizationId },
      {
        $set: {
          name: 'Updated Acme',
          legalName: 'Acme Technologies Private Limited',
          address: '12 MG Road',
          city: 'Bengaluru',
          stateUt: 'Karnataka',
          pinCode: '560001',
          gstin: '29ABCDE1234F1Z5',
          pan: 'ABCDE1234F',
          contactPhone: '+91 98765 43210',
        },
      },
      { new: true, runValidators: true },
    )
    expect(mocks.recordAuditEvent).toHaveBeenCalledWith(expect.objectContaining({
      metadata: { changedFields: expect.arrayContaining(['gstin', 'pan', 'contactPhone']) },
    }))
    expect(JSON.stringify(mocks.recordAuditEvent.mock.calls[0][0])).not.toContain('ABCDE1234F')
    expect(JSON.stringify(mocks.recordAuditEvent.mock.calls[0][0])).not.toContain('29ABCDE1234F1Z5')
  })

  it.each([
    { pinCode: '12345' },
    { gstin: 'invalid' },
    { pan: 'invalid' },
    { stateUt: 'Not an Indian state' },
  ])('rejects malformed optional Indian organization details: %o', async (invalidField) => {
    const response = await request({
      method: 'PATCH',
      body: JSON.stringify({ name: 'Updated Acme', ...invalidField }),
    })
    expect(response.status).toBe(400)
    expect(mocks.updateOrganization).not.toHaveBeenCalled()
  })

  it('clears optional profile values when they are submitted empty', async () => {
    const response = await request({
      method: 'PATCH',
      body: JSON.stringify({ name: 'Updated Acme', legalName: '' }),
    })
    expect(response.status).toBe(200)
    expect(mocks.updateOrganization).toHaveBeenCalledWith(
      { organizationId },
      { $set: { name: 'Updated Acme' }, $unset: { legalName: 1 } },
      { new: true, runValidators: true },
    )
  })
})
