import { Router } from 'express'
import {
  createTransaction,
  listTransactions,
  transactionDetails,
} from '../controllers/billingController.js'
import { requireAuth, requireRoles } from '../middleware/authMiddleware.js'
import { requireTenant } from '../middleware/tenantMiddleware.js'

const billingRoutes = Router()

billingRoutes.use(requireAuth)
billingRoutes.get('/transactions', requireRoles('ORG_ADMIN', 'BILLING_MANAGER', 'VIEWER'), requireTenant, listTransactions)
billingRoutes.get('/transactions/:transactionId', requireRoles('ORG_ADMIN', 'BILLING_MANAGER', 'VIEWER'), requireTenant, transactionDetails)
billingRoutes.post('/transactions', requireRoles('ORG_ADMIN', 'BILLING_MANAGER'), requireTenant, createTransaction)

export default billingRoutes
