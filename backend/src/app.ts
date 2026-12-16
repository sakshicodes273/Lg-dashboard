import 'dotenv/config'
import express from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import helmet from 'helmet'
import authRoutes from './routes/authRoutes.js'
import billingRoutes from './routes/billingRoutes.js'
import dashboardRoutes from './routes/dashboardRoutes.js'
import analyticsRoutes from './routes/analyticsRoutes.js'
import resourcesRoutes from './routes/resourcesRoutes.js'
import superAdminRoutes from './routes/superAdminRoutes.js'
import notificationRoutes from './routes/notificationRoutes.js'
import organizationSettingsRoutes from './routes/organizationSettingsRoutes.js'
import organizationTeamRoutes from './routes/organizationTeamRoutes.js'
import auditLogRoutes from './routes/auditLogRoutes.js'
import documentRoutes from './routes/documentRoutes.js'
import { checkRedisHealth } from './services/redisService.js'

const app = express()
const frontendOrigins = [
  process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
  ...(process.env.NODE_ENV === 'production' ? [] : ['http://127.0.0.1:5173']),
]

app.use(helmet())
app.use(cors({ origin: frontendOrigins, credentials: true }))
app.use(express.json({ limit: '10kb' }))
app.use(cookieParser())

app.get('/api/health', (_req, res) => {
  res.json({ status: 'LedgerGuard Backend Running' })
})
app.get('/api/health/redis', async (_req, res) => {
  try {
    await checkRedisHealth()
    res.json({ status: 'ok' })
  } catch (error) {
    console.error('Redis health check failed:', error)
    res.status(503).json({ status: 'unhealthy' })
  }
})
app.use('/api/auth', authRoutes)
app.use('/api/billing', billingRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/analytics', analyticsRoutes)
app.use('/api/resources', resourcesRoutes)
app.use('/api/super-admin', superAdminRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/organization/settings', organizationSettingsRoutes)
app.use('/api/organization/team', organizationTeamRoutes)
app.use('/api/audit-logs', auditLogRoutes)
app.use('/api/documents', documentRoutes)

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (
    error instanceof SyntaxError
    && typeof error === 'object'
    && error !== null
    && 'status' in error
    && error.status === 400
    && 'body' in error
  ) {
    res.status(400).json({ message: 'Invalid JSON request body' })
    return
  }
  console.error('Request error:', error)
  res.status(500).json({ message: 'An unexpected error occurred' })
})

export default app