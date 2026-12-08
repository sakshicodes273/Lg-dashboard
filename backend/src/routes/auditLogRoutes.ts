import { Router } from 'express'
import { listAuditLogs } from '../controllers/auditLogController.js'
import { requireAuth, requireRoles } from '../middleware/authMiddleware.js'

const auditLogRoutes = Router()

auditLogRoutes.get('/', requireAuth, requireRoles('SUPER_ADMIN', 'ORG_ADMIN'), listAuditLogs)

export default auditLogRoutes
