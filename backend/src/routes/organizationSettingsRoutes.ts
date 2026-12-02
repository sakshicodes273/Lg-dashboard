import { Router } from 'express'
import {
  getOrganizationSettings,
  updateOrganizationSettings,
} from '../controllers/organizationSettingsController.js'
import { requireAuth, requireRoles } from '../middleware/authMiddleware.js'

const organizationSettingsRoutes = Router()

organizationSettingsRoutes.use(requireAuth)
organizationSettingsRoutes.get(
  '/',
  requireRoles('ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'),
  getOrganizationSettings,
)
organizationSettingsRoutes.patch(
  '/',
  requireRoles('ORG_ADMIN'),
  updateOrganizationSettings,
)

export default organizationSettingsRoutes
