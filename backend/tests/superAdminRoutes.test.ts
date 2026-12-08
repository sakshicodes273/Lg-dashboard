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
  const rolePermissionFind = vi.fn()
  const rolePermissionUpdate = vi.fn()
  const createAdminAction = vi.fn()
  const platformSettingsFind = vi.fn()
  const platformSettingsUpdate = vi.fn()
  let savedRoleConfiguration: Record<string, unknown> | null = null
  let savedPlatformSettings: Record<string, unknown> | null = null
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
  userAggregate.mockImplementation((pipeline?: Array<Record<string, unknown>>) => ({
    exec: async () => pipeline?.[0]?.$group
      ? [{ _id: 'ORG_ADMIN', assignedUsers: 3 }]
      : [{ _id: '00000000-0000-4000-8000-000000000001', totalMembers: 1 }],
  }))
  rolePermissionFind.mockImplementation(() => ({
    select: () => ({ lean: () => ({ exec: async () => savedRoleConfiguration }) }),
  }))
  rolePermissionUpdate.mockImplementation((_filter: unknown, update: { $set: Record<string, unknown> }) => {
    savedRoleConfiguration = { ...update.$set, updatedAt: new Date('2026-12-01T00:00:00Z') }
    return {
      select: () => ({ lean: () => ({ exec: async () => savedRoleConfiguration }) }),
    }
  })
  platformSettingsFind.mockImplementation(() => ({
    lean: () => ({ exec: async () => savedPlatformSettings }),
  }))
  platformSettingsUpdate.mockImplementation((_filter: unknown, update: { $set: Record<string, unknown> }) => {
    const next = savedPlatformSettings ? structuredClone(savedPlatformSettings) : { key: 'platform' }
    for (const [path, value] of Object.entries(update.$set)) {
      if (!path.includes('.')) {
        next[path] = value
        continue
      }
      const [category, field] = path.split('.')
      if (category && field) {
        const categorySettings = typeof next[category] === 'object' && next[category] !== null
          ? next[category] as Record<string, unknown>
          : {}
        next[category] = { ...categorySettings, [field]: value }
      }
    }
    next.updatedAt = new Date('2026-12-01T00:00:00Z')
    savedPlatformSettings = next
    return { lean: () => ({ exec: async () => savedPlatformSettings }) }
  })
  createAdminAction.mockImplementation(async (action: Record<string, unknown>) => action)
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
    rolePermissionFind,
    rolePermissionUpdate,
    createAdminAction,
    setRole,
    resetRoleConfiguration: () => { savedRoleConfiguration = null },
    getRoleConfiguration: () => savedRoleConfiguration,
    platformSettingsFind,
    platformSettingsUpdate,
    resetPlatformSettings: () => { savedPlatformSettings = null },
    getPlatformSettings: () => savedPlatformSettings,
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
  userRoles: ['SUPER_ADMIN', 'ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'],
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
vi.mock('../src/models/RolePermission.js', () => ({
  RolePermission: {
    findOne: mocks.rolePermissionFind,
    findOneAndUpdate: mocks.rolePermissionUpdate,
  },
}))
vi.mock('../src/models/PlatformSettings.js', () => ({
  PlatformSettings: {
    findOne: mocks.platformSettingsFind,
    findOneAndUpdate: mocks.platformSettingsUpdate,
  },
  platformSettingsKey: 'platform',
}))
vi.mock('../src/models/AdminAction.js', () => ({
  AdminAction: { create: mocks.createAdminAction },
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
    mocks.resetRoleConfiguration()
    mocks.resetPlatformSettings()
    mocks.rolePermissionFind.mockClear()
    mocks.rolePermissionUpdate.mockClear()
    mocks.createAdminAction.mockClear()
    mocks.platformSettingsFind.mockClear()
    mocks.platformSettingsUpdate.mockClear()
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

  it('lists database-backed role assignments and limits permission changes to each role capability', async () => {
    const response = await request('/roles')
    expect(response.status).toBe(200)
    const data = await response.json()
    expect(data.roles).toHaveLength(5)
    expect(data.roles.find((role: { role: string }) => role.role === 'ORG_ADMIN')).toMatchObject({
      assignedUsers: 3,
      status: 'Active',
      configuration: 'Default',
    })
    expect(data.permissions).toContainEqual({ key: 'resource-management:DELETE', module: 'Resource Management', action: 'DELETE' })

    const elevated = await request('/roles/VIEWER', {
      method: 'PATCH',
      body: JSON.stringify({ permissions: ['organizations:CREATE'] }),
    })
    expect(elevated.status).toBe(400)
    expect(mocks.rolePermissionUpdate).not.toHaveBeenCalled()

    const removedCritical = await request('/roles/SUPER_ADMIN', {
      method: 'PATCH',
      body: JSON.stringify({ permissions: [] }),
    })
    expect(removedCritical.status).toBe(400)
    expect(mocks.rolePermissionUpdate).not.toHaveBeenCalled()

    const updated = await request('/roles/VIEWER', {
      method: 'PATCH',
      body: JSON.stringify({ permissions: [] }),
    })
    expect(updated.status).toBe(200)
    expect(await updated.json()).toMatchObject({ role: 'VIEWER', permissions: [], permissionCount: 0 })
    expect(mocks.getRoleConfiguration()).toMatchObject({ role: 'VIEWER', updatedBy: 'platform-user' })
    expect(mocks.createAdminAction).toHaveBeenCalledWith(expect.objectContaining({
      actorUserId: 'platform-user',
      action: 'role_permissions_updated',
      affectedRole: 'VIEWER',
    }))
  })

  it('loads defaults and persists validated platform settings with a sanitized audit record', async () => {
    const initial = await request('/settings')
    expect(initial.status).toBe(200)
    expect(await initial.json()).toMatchObject({
      settings: {
        general: { platformName: 'LedgerGuard', timeZone: 'Asia/Kolkata' },
        security: { passwordMinLength: 10, sessionTimeoutMinutes: 10080, mfaRequired: false },
        notifications: { emailEnabled: false },
        billing: { defaultCurrency: 'INR' },
        system: { defaultPaginationSize: 20 },
      },
    })

    const updated = await request('/settings/general', {
      method: 'PATCH',
      body: JSON.stringify({ platformName: 'LedgerGuard Cloud', supportEmail: 'help@ledgerguard.test' }),
    })
    expect(updated.status).toBe(200)
    expect(await updated.json()).toMatchObject({
      settings: { general: { platformName: 'LedgerGuard Cloud', supportEmail: 'help@ledgerguard.test' } },
    })
    expect(mocks.platformSettingsUpdate).toHaveBeenCalledWith(
      { key: 'platform' },
      { $set: expect.objectContaining({
        updatedBy: 'platform-user',
        'general.platformName': 'LedgerGuard Cloud',
        'general.supportEmail': 'help@ledgerguard.test',
      }) },
      expect.objectContaining({ upsert: true, runValidators: true }),
    )
    expect(mocks.createAdminAction).toHaveBeenCalledWith({
      actorUserId: 'platform-user',
      actorRole: 'SUPER_ADMIN',
      action: 'platform_settings_updated',
      module: 'platform_settings',
      status: 'success',
      affectedSettingsCategory: 'general',
      changedSettingsFields: ['general.platformName', 'general.supportEmail'],
      metadata: {},
    })

    const refreshed = await request('/settings')
    expect((await refreshed.json()).settings.general).toMatchObject({
      platformName: 'LedgerGuard Cloud',
      supportEmail: 'help@ledgerguard.test',
    })

    const notifications = await request('/settings/notifications', {
      method: 'PATCH',
      body: JSON.stringify({ systemEnabled: false, billingEnabled: false }),
    })
    expect(notifications.status).toBe(200)
    expect(await notifications.json()).toMatchObject({
      settings: { notifications: { systemEnabled: false, billingEnabled: false, emailEnabled: false } },
    })

    const billing = await request('/settings/billing', {
      method: 'PATCH',
      body: JSON.stringify({
        defaultCurrency: 'USD',
        taxEnabled: true,
        taxRatePercent: 18,
        invoicePrefix: 'LG-2026',
        invoiceDueDays: 45,
        billingCycle: 'quarterly',
      }),
    })
    expect(billing.status).toBe(200)
    expect(await billing.json()).toMatchObject({
      settings: {
        billing: {
          defaultCurrency: 'USD',
          taxEnabled: true,
          taxRatePercent: 18,
          invoicePrefix: 'LG-2026',
          invoiceDueDays: 45,
          billingCycle: 'quarterly',
        },
        metadata: { paymentConfigurationStatus: 'Not configured' },
      },
    })
    const persisted = await request('/settings')
    expect((await persisted.json()).settings.billing).toMatchObject({ defaultCurrency: 'USD', taxEnabled: true })
  })

  it('rejects unsafe security, unconfigured notification, billing, and unknown setting inputs', async () => {
    const weakPasswordPolicy = await request('/settings/security', {
      method: 'PATCH',
      body: JSON.stringify({ passwordMinLength: 8 }),
    })
    expect(weakPasswordPolicy.status).toBe(400)

    const unavailableMfa = await request('/settings/security', {
      method: 'PATCH',
      body: JSON.stringify({ mfaRequired: true }),
    })
    expect(unavailableMfa.status).toBe(400)

    const unavailableEmail = await request('/settings/notifications', {
      method: 'PATCH',
      body: JSON.stringify({ emailEnabled: true }),
    })
    expect(unavailableEmail.status).toBe(400)

    const invalidTax = await request('/settings/billing', {
      method: 'PATCH',
      body: JSON.stringify({ taxEnabled: true, taxRatePercent: 0 }),
    })
    expect(invalidTax.status).toBe(400)

    const secretField = await request('/settings/billing', {
      method: 'PATCH',
      body: JSON.stringify({ paymentSecret: 'must-not-be-saved' }),
    })
    expect(secretField.status).toBe(400)
    expect(mocks.platformSettingsUpdate).not.toHaveBeenCalled()
    expect(JSON.stringify(mocks.getPlatformSettings())).not.toContain('must-not-be-saved')
  })
})
