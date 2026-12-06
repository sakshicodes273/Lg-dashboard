import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { getJwtSecret } from '../config/security.js'
import { Organization } from '../models/Organization.js'
import { normalizeUserRole, User, type UserRole } from '../models/User.js'
import { permissionForRequest, type PermissionKey } from '../constants/permissions.js'
import { getRolePermissions } from '../services/permissionService.js'

const organizationIdPattern = /^[\da-f]{8}-([\da-f]{4}-){3}[\da-f]{12}$/i

export interface AuthPayload {
  userId: string
  organizationId?: string
  role: UserRole
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthPayload
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const token: unknown = req.cookies?.ledgerguard_session
  if (typeof token !== 'string' || !token) {
    res.status(401).json({ message: 'Authentication required' })
    return
  }

  const secret = getJwtSecret()
  let userId: string
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] })
    if (
      typeof payload === 'string'
      || typeof payload.userId !== 'string'
      || !payload.userId
      || typeof payload.exp !== 'number'
      || !Number.isFinite(payload.exp)
    ) {
      throw new Error('Invalid token')
    }
    userId = payload.userId
  } catch {
    res.clearCookie('ledgerguard_session', { path: '/' })
    res.status(401).json({ message: 'Session is invalid or expired' })
    return
  }

  try {
    const user = await User.findById(userId).select('organizationId role isActive').lean().exec()
    if (!user) {
      res.clearCookie('ledgerguard_session', { path: '/' })
      res.status(401).json({ message: 'Session is invalid or expired' })
      return
    }
    if (user.isActive === false) {
      res.clearCookie('ledgerguard_session', { path: '/' })
      res.status(403).json({ message: 'This account has been deactivated' })
      return
    }

    const role = normalizeUserRole(user.role)
    if (!role) {
      res.clearCookie('ledgerguard_session', { path: '/' })
      res.status(401).json({ message: 'Session is invalid or expired' })
      return
    }
    if (role === 'SUPER_ADMIN') {
      req.auth = { userId, role }
      next()
      return
    }

    const organizationId = user.organizationId
    if (!organizationId || !organizationIdPattern.test(organizationId)) {
      res.clearCookie('ledgerguard_session', { path: '/' })
      res.status(401).json({ message: 'Session is invalid or expired' })
      return
    }

    const organization = await Organization.findOne({ organizationId }).select('status').lean().exec()
    if (!organization || organization.status === 'suspended') {
      res.status(403).json({ message: 'Organization access is unavailable' })
      return
    }

    req.auth = { userId, organizationId, role }
    next()
  } catch (error) {
    next(error)
  }
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ message: 'Authentication required' })
      return
    }
    if (!allowedRoles.includes(req.auth.role)) {
      res.status(403).json({ message: 'You do not have permission to perform this action' })
      return
    }
    const permission = permissionForRequest(req.baseUrl || '', req.path || '/', req.method || 'GET', req.query ?? {})
    if (permission) {
      requirePermission(permission)(req, res, next)
      return
    }
    next()
  }
}

export function requirePermission(permission: PermissionKey) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ message: 'Authentication required' })
      return
    }
    getRolePermissions(req.auth.role).then((permissions) => {
      if (!permissions.includes(permission)) {
        res.status(403).json({ message: 'You do not have permission to perform this action' })
        return
      }
      next()
    }).catch(next)
  }
}