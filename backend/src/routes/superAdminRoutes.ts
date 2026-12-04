import { Router } from 'express'
import {
  createOrganization,
  listOrganizations,
  organizationDetails,
  platformOverview,
  updateOrganization,
} from '../controllers/superAdminController.js'
import { requireAuth, requireRoles } from '../middleware/authMiddleware.js'

const superAdminRoutes = Router()

superAdminRoutes.use(requireAuth, requireRoles('SUPER_ADMIN'))
superAdminRoutes.get('/overview', platformOverview)
superAdminRoutes.get('/organizations', listOrganizations)
superAdminRoutes.get('/organizations/:organizationId', organizationDetails)
superAdminRoutes.post('/organizations', createOrganization)
superAdminRoutes.patch('/organizations/:organizationId', updateOrganization)

export default superAdminRoutes
