import { randomUUID } from 'node:crypto'
import type { Request, Response } from 'express'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { getJwtSecret } from '../config/security.js'
import { Organization } from '../models/Organization.js'
import { normalizeUserRole, User, type StoredUserRole } from '../models/User.js'
import type { AuthenticatedRequest } from '../middleware/authMiddleware.js'
import { getRolePermissions } from '../services/permissionService.js'
import { recordAuditEvent } from '../services/auditLogService.js'

const sessionCookie = 'ledgerguard_session'
const sessionDurationMs = 7 * 24 * 60 * 60 * 1000
const organizationIdPattern = /^[\da-f]{8}-([\da-f]{4}-){3}[\da-f]{12}$/i

function setSessionCookie(res: Response, token: string): void {
  res.cookie(sessionCookie, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: sessionDurationMs,
  })
}

function publicUser(user: { _id: unknown; name: string; email: string; organizationId?: string; role: StoredUserRole }) {
  const role = normalizeUserRole(user.role)
  if (!role) throw new Error('Stored user role is invalid')
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    ...(user.organizationId ? { organizationId: user.organizationId } : {}),
    role,
  }
}

function requestBody(req: Request): Record<string, unknown> | null {
  const body: unknown = req.body
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null
  return body as Record<string, unknown>
}

function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export async function register(req: Request, res: Response): Promise<void> {
  const body = requestBody(req)
  if (!body) {
    res.status(400).json({ message: 'A JSON registration object is required' })
    return
  }

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const organizationName = typeof body.organizationName === 'string' ? body.organizationName.trim() : ''

  if (name.length < 2 || name.length > 120) {
    res.status(400).json({ message: 'Name must be between 2 and 120 characters' })
    return
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ message: 'Enter a valid email address' })
    return
  }
  if (password.length < 10 || password.length > 128) {
    res.status(400).json({ message: 'Password must be between 10 and 128 characters' })
    return
  }
  if (organizationName.length < 2 || organizationName.length > 120) {
    res.status(400).json({ message: 'Organization name must be between 2 and 120 characters' })
    return
  }

  const secret = getJwtSecret()
  const existingUser = await User.exists({ email })
  if (existingUser) {
    res.status(409).json({ message: 'An account with this email already exists' })
    return
  }

  let organizationId: string | undefined
  try {
    const organization = await Organization.create({ name: organizationName, organizationId: randomUUID() })
    organizationId = organization.organizationId
    const user = await User.create({
      name,
      email,
      password: await bcrypt.hash(password, 12),
      organizationId,
      role: 'ORG_ADMIN',
    })

    const token = jwt.sign(
      { userId: String(user._id) },
      secret,
      { algorithm: 'HS256', expiresIn: '7d' },
    )
    setSessionCookie(res, token)
    res.status(201).json({ user: publicUser(user), permissions: await getRolePermissions('ORG_ADMIN') })
  } catch (error) {
    if (organizationId) await Organization.deleteOne({ organizationId }).catch(() => undefined)
    throw error
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  const body = requestBody(req)
  if (!body) {
    res.status(400).json({ message: 'A JSON login object is required' })
    return
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!email || !password) {
    res.status(400).json({ message: 'Email and password are required' })
    return
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ message: 'Enter a valid email address' })
    return
  }
  if (password.length > 128) {
    res.status(400).json({ message: 'Password must be 128 characters or fewer' })
    return
  }

  const secret = getJwtSecret()
  const user = await User.findOne({ email }).select('+password')
  if (!user || !(await bcrypt.compare(password, user.password))) {
    await recordAuditEvent({
      actorRole: 'UNKNOWN',
      action: 'login_failed',
      module: 'authentication',
      status: 'failure',
      metadata: { reason: 'credentials_or_access' },
    })
    res.status(401).json({ message: 'Email or password is incorrect' })
    return
  }
  if (user.isActive === false) {
    await recordAuditEvent({
      actorRole: 'UNKNOWN',
      action: 'login_failed',
      module: 'authentication',
      status: 'failure',
      metadata: { reason: 'credentials_or_access' },
    })
    res.status(401).json({ message: 'Email or password is incorrect' })
    return
  }

  const role = normalizeUserRole(user.role)
  if (!role) {
    await recordAuditEvent({
      actorRole: 'UNKNOWN',
      action: 'login_failed',
      module: 'authentication',
      status: 'failure',
      metadata: { reason: 'credentials_or_access' },
    })
    res.status(401).json({ message: 'Email or password is incorrect' })
    return
  }
  if (role !== 'SUPER_ADMIN') {
    if (!user.organizationId || !organizationIdPattern.test(user.organizationId)) {
      await recordAuditEvent({
        actorRole: 'UNKNOWN',
        action: 'login_failed',
        module: 'authentication',
        status: 'failure',
        metadata: { reason: 'credentials_or_access' },
      })
      res.status(403).json({ message: 'Organization access is unavailable' })
      return
    }
    const organization = await Organization.findOne({ organizationId: user.organizationId }).select('status')
    if (!organization || organization.status === 'suspended') {
      await recordAuditEvent({
        actorRole: 'UNKNOWN',
        action: 'login_failed',
        module: 'authentication',
        status: 'failure',
        metadata: { reason: 'credentials_or_access' },
      })
      res.status(403).json({ message: 'Organization access is unavailable' })
      return
    }
  }

  const token = jwt.sign(
    { userId: String(user._id) },
    secret,
    { algorithm: 'HS256', expiresIn: '7d' },
  )
  const organization = user.organizationId
    ? await Organization.findOne({ organizationId: user.organizationId }).select('name -_id')
    : null
  const permissions = await getRolePermissions(role)
  await recordAuditEvent({
    actorUserId: String(user._id),
    actorRole: role,
    organizationId: user.organizationId,
    action: 'login_succeeded',
    module: 'authentication',
  })
  setSessionCookie(res, token)
  res.json({
    user: publicUser(user),
    organization: organization ? { name: organization.name } : null,
    permissions,
  })
}

export async function currentUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = await User.findById(req.auth?.userId)
    .select('name email organizationId role')
  if (!user) {
    res.clearCookie(sessionCookie, { path: '/' })
    res.status(401).json({ message: 'Session is invalid or expired' })
    return
  }
  const organization = user.organizationId
    ? await Organization.findOne({ organizationId: user.organizationId }).select('name -_id')
    : null
  res.json({
    user: publicUser(user),
    organization: organization ? { name: organization.name } : null,
    permissions: req.auth?.role ? await getRolePermissions(req.auth.role) : [],
  })
}

export function logout(_req: Request, res: Response): void {
  res.clearCookie(sessionCookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
  })
  res.status(204).end()
}