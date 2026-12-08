import type { Response } from 'express'
import type { AuthenticatedRequest } from '../middleware/authMiddleware.js'
import {
  defaultRolePermissions,
  permissionDefinitions,
  protectedSuperAdminPermissions,
  roleDescriptions,
  type PermissionKey,
} from '../constants/permissions.js'
import { RolePermission } from '../models/RolePermission.js'
import { userRoles, User, type UserRole } from '../models/User.js'
import { getRolePermissionConfiguration } from '../services/permissionService.js'
import { recordAuditEvent } from '../services/auditLogService.js'

function isPermissionKey(value: unknown): value is PermissionKey {
  return typeof value === 'string' && permissionDefinitions.some(({ key }) => key === value)
}

export async function listRolePermissions(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const [roleCounts, roleConfigurations] = await Promise.all([
    User.aggregate<{ _id: string; assignedUsers: number }>([
      { $group: { _id: '$role', assignedUsers: { $sum: 1 } } },
    ]).exec(),
    Promise.all(userRoles.map(async (role) => [role, await getRolePermissionConfiguration(role)] as const)),
  ])
  const counts = new Map<UserRole, number>()
  for (const row of roleCounts) {
    const role: UserRole | null = row._id === 'owner' || row._id === 'admin'
      ? 'ORG_ADMIN'
      : row._id === 'member' ? 'DEVELOPER'
        : userRoles.find((item) => item === row._id) ?? null
    if (role) counts.set(role, (counts.get(role) ?? 0) + row.assignedUsers)
  }
  const configurations = new Map(roleConfigurations)
  res.json({
    permissions: permissionDefinitions,
    roles: userRoles.map((role) => {
      const configuration = configurations.get(role)
      const permissions = configuration?.permissions ?? [...defaultRolePermissions[role]]
      return {
        role,
        description: roleDescriptions[role],
        assignedUsers: counts.get(role) ?? 0,
        permissionCount: permissions.length,
        status: 'Active',
        configuration: configuration?.customized ? 'Customized' : 'Default',
        permissions,
        allowedPermissions: defaultRolePermissions[role],
      }
    }),
  })
}

export async function updateRolePermissions(req: AuthenticatedRequest, res: Response): Promise<void> {
  const role = req.params.role
  if (typeof role !== 'string' || !userRoles.some((item) => item === role)) {
    res.status(404).json({ message: 'Role was not found' })
    return
  }
  const body: unknown = req.body
  if (typeof body !== 'object' || body === null || Array.isArray(body)
    || Object.keys(body).length !== 1 || !('permissions' in body)
    || !Array.isArray(body.permissions) || !body.permissions.every(isPermissionKey)
    || new Set(body.permissions).size !== body.permissions.length) {
    res.status(400).json({ message: 'Provide a unique list of supported permissions' })
    return
  }
  const requestedPermissions = body.permissions as PermissionKey[]
  const allowedPermissions = defaultRolePermissions[role as UserRole]
  if (requestedPermissions.some((permission) => !allowedPermissions.includes(permission))) {
    res.status(400).json({ message: 'This role cannot be granted permissions outside its assigned capabilities' })
    return
  }
  if (role === 'SUPER_ADMIN' && protectedSuperAdminPermissions.some((permission) => !requestedPermissions.includes(permission))) {
    res.status(400).json({ message: 'Critical Super Admin permissions cannot be removed' })
    return
  }

  const previous = await getRolePermissionConfiguration(role as UserRole)
  const configuration = await RolePermission.findOneAndUpdate(
    { role },
    { $set: { role, permissions: requestedPermissions, updatedBy: req.auth?.userId ?? '' } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  ).select('role permissions updatedAt').lean().exec()
  if (!configuration) throw new Error('Role permissions could not be saved')

  await recordAuditEvent({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    action: 'role_permissions_updated',
    module: 'roles_permissions',
    affectedRole: role,
    previousPermissions: previous.permissions,
    newPermissions: requestedPermissions,
  })
  res.json({
    role: configuration.role,
    permissions: configuration.permissions,
    permissionCount: configuration.permissions.length,
    updatedAt: configuration.updatedAt ?? null,
  })
}
