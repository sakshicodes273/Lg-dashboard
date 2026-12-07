import { Router } from 'express'
import {
  createOrganization,
  listOrganizations,
  organizationDetails,
  platformOverview,
  updateOrganization,
} from '../controllers/superAdminController.js'
import { requireAuth, requireRoles } from '../middleware/authMiddleware.js'
import { listRolePermissions, updateRolePermissions } from '../controllers/rolePermissionController.js'
import {
  listUsers,
  updateUserRole,
  updateUserStatus,
  userDetails,
  userStatistics,
} from '../controllers/userManagementController.js'
import { getPlatformSettings, updatePlatformSettings } from '../controllers/platformSettingsController.js'

const superAdminRoutes = Router()

superAdminRoutes.use(requireAuth, requireRoles('SUPER_ADMIN'))
superAdminRoutes.get('/overview', platformOverview)
superAdminRoutes.get('/users/statistics', userStatistics)
superAdminRoutes.get('/users', listUsers)
superAdminRoutes.get('/users/:userId', userDetails)
superAdminRoutes.patch('/users/:userId/role', updateUserRole)
superAdminRoutes.patch('/users/:userId/status', updateUserStatus)
superAdminRoutes.get('/organizations', listOrganizations)
superAdminRoutes.get('/organizations/:organizationId', organizationDetails)
superAdminRoutes.post('/organizations', createOrganization)
superAdminRoutes.patch('/organizations/:organizationId', updateOrganization)
superAdminRoutes.get('/roles', listRolePermissions)
superAdminRoutes.patch('/roles/:role', updateRolePermissions)
superAdminRoutes.get('/settings', getPlatformSettings)
superAdminRoutes.patch('/settings/:category', updatePlatformSettings)

export default superAdminRoutes
