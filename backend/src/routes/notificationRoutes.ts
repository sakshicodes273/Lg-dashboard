import { Router } from 'express'
import {
  createNotification,
  listNotifications,
  markNotificationRead,
} from '../controllers/notificationController.js'
import { requireAuth, requireRoles } from '../middleware/authMiddleware.js'

const notificationRoutes = Router()

notificationRoutes.use(requireAuth)
notificationRoutes.get('/', listNotifications)
notificationRoutes.post('/', requireRoles('SUPER_ADMIN', 'ORG_ADMIN'), createNotification)
notificationRoutes.patch('/:notificationId/read', markNotificationRead)

export default notificationRoutes
