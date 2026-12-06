import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  storedConfiguration: null as { permissions: string[] } | null,
}))

vi.mock('../src/models/RolePermission.js', () => ({
  RolePermission: {
    findOne: () => ({
      select: () => ({
        lean: () => ({ exec: async () => mocks.storedConfiguration }),
      }),
    }),
  },
}))

import { getRolePermissionConfiguration, getRolePermissions } from '../src/services/permissionService.js'

describe('role permission configuration', () => {
  beforeEach(() => {
    mocks.storedConfiguration = null
  })

  it('uses the least-privilege defaults when no role override exists', async () => {
    const configuration = await getRolePermissionConfiguration('VIEWER')

    expect(configuration.customized).toBe(false)
    expect(configuration.permissions).toContain('billing-ledger:VIEW')
    expect(configuration.permissions).not.toContain('billing-ledger:CREATE')
  })

  it('filters stored grants to the role capability ceiling and preserves critical Super Admin access', async () => {
    mocks.storedConfiguration = {
      permissions: ['resource-management:VIEW', 'resource-management:CREATE', 'roles-permissions:UPDATE', 'unknown:ACCESS'],
    }

    expect(await getRolePermissions('VIEWER')).toEqual(['resource-management:VIEW'])
    expect(await getRolePermissions('SUPER_ADMIN')).toContain('roles-permissions:VIEW')
  })
})
