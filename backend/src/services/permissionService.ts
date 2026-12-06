import { defaultRolePermissions, permissionDefinitions, type PermissionKey } from '../constants/permissions.js'
import type { UserRole } from '../models/User.js'
import { RolePermission } from '../models/RolePermission.js'

const validPermissions = new Set<string>(permissionDefinitions.map(({ key }) => key))

export async function getRolePermissionConfiguration(role: UserRole): Promise<{
  permissions: PermissionKey[]
  customized: boolean
}> {
  const configuration = await RolePermission.findOne({ role }).select('permissions').lean().exec()
  if (!configuration) {
    return { permissions: [...defaultRolePermissions[role]], customized: false }
  }
  return {
    permissions: configuration.permissions.filter((permission): permission is PermissionKey => validPermissions.has(permission)),
    customized: true,
  }
}

export async function getRolePermissions(role: UserRole): Promise<PermissionKey[]> {
  return (await getRolePermissionConfiguration(role)).permissions
}
