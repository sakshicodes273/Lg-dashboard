import { Router } from 'express'
import {
  acceptOrganizationInvitation,
  createOrganizationInvitation,
  listOrganizationInvitations,
  listTeamMembers,
  removeTeamMember,
  revokeOrganizationInvitation,
  updateTeamMemberRole,
  updateTeamMemberStatus,
} from '../controllers/organizationTeamController.js'
import { requireAuth, requireRoles } from '../middleware/authMiddleware.js'

const organizationTeamRoutes = Router()

organizationTeamRoutes.post('/invitations/accept', acceptOrganizationInvitation)
organizationTeamRoutes.use(requireAuth)
organizationTeamRoutes.get('/', requireRoles('ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'), listTeamMembers)
organizationTeamRoutes.patch('/:userId', requireRoles('ORG_ADMIN'), updateTeamMemberRole)
organizationTeamRoutes.patch('/:userId/status', requireRoles('ORG_ADMIN'), updateTeamMemberStatus)
organizationTeamRoutes.delete('/:userId', requireRoles('ORG_ADMIN'), removeTeamMember)
organizationTeamRoutes.get('/invitations', requireRoles('ORG_ADMIN'), listOrganizationInvitations)
organizationTeamRoutes.post('/invitations', requireRoles('ORG_ADMIN'), createOrganizationInvitation)
organizationTeamRoutes.delete('/invitations/:invitationId', requireRoles('ORG_ADMIN'), revokeOrganizationInvitation)

export default organizationTeamRoutes
