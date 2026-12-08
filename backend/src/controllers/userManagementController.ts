import type { Request, Response } from 'express'
import { Types } from 'mongoose'
import type { AuthenticatedRequest } from '../middleware/authMiddleware.js'
import { AdminAction } from '../models/AdminAction.js'
import { Organization } from '../models/Organization.js'
import { OrganizationInvitation } from '../models/OrganizationInvitation.js'
import { normalizeUserRole, userRoles, User, type UserRole } from '../models/User.js'
import { recordAuditEvent } from '../services/auditLogService.js'

const organizationIdPattern = /^[\da-f]{8}-([\da-f]{4}-){3}[\da-f]{12}$/i
const organizationAdminRoles = ['ORG_ADMIN', 'owner', 'admin']

class InvalidUserManagementRequestError extends Error {}

function parsePage(value: unknown, name: string, defaultValue: number, maximum: number): number {
  if (value === undefined) return defaultValue
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new InvalidUserManagementRequestError(`${name} must be a positive whole number`)
  }
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    throw new InvalidUserManagementRequestError(`${name} must not exceed ${maximum}`)
  }
  return parsed
}

function handleInvalid(error: unknown, res: Response): boolean {
  if (!(error instanceof InvalidUserManagementRequestError)) return false
  res.status(400).json({ message: error.message })
  return true
}

function storedRoles(role: UserRole): string[] {
  if (role === 'ORG_ADMIN') return ['ORG_ADMIN', 'owner', 'admin']
  if (role === 'DEVELOPER') return ['DEVELOPER', 'member']
  return [role]
}

function userFilter(req: AuthenticatedRequest): Record<string, unknown> {
  return req.auth?.role === 'SUPER_ADMIN' ? {} : { organizationId: req.auth?.organizationId }
}

function safeUser(user: {
  _id: unknown
  name: string
  email: string
  organizationId?: string
  role: string
  isActive?: boolean
  createdAt?: Date
}) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    organizationId: user.organizationId ?? null,
    role: normalizeUserRole(user.role),
    isActive: user.isActive !== false,
    createdAt: user.createdAt ?? null,
  }
}

export async function userStatistics(_req: Request, res: Response): Promise<void> {
  const now = new Date()
  const [
    totalUsers,
    inactiveUsers,
    superAdmins,
    organizationAdmins,
    pendingInvitations,
  ] = await Promise.all([
    User.countDocuments({}).exec(),
    User.countDocuments({ isActive: false }).exec(),
    User.countDocuments({ role: 'SUPER_ADMIN' }).exec(),
    User.countDocuments({ role: { $in: organizationAdminRoles } }).exec(),
    OrganizationInvitation.countDocuments({ status: 'pending', expiresAt: { $gt: now } }).exec(),
  ])
  res.json({
    totalUsers,
    activeUsers: totalUsers - inactiveUsers,
    inactiveUsers,
    superAdmins,
    organizationAdmins,
    pendingInvitations,
  })
}

export async function listUsers(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const allowedParameters = new Set(['search', 'organizationId', 'role', 'status', 'sort', 'order', 'page', 'limit'])
    const unknown = Object.keys(req.query).find((key) => !allowedParameters.has(key))
    if (unknown) throw new InvalidUserManagementRequestError(`Unsupported query parameter: ${unknown}`)

    const search = req.query.search
    if (search !== undefined && (typeof search !== 'string' || search.length > 120)) {
      throw new InvalidUserManagementRequestError('Search must be 120 characters or fewer')
    }
    const role = req.query.role
    if (role !== undefined && (typeof role !== 'string' || !userRoles.some((item) => item === role))) {
      throw new InvalidUserManagementRequestError('Choose a supported role')
    }
    const status = req.query.status
    if (status !== undefined && (status !== 'active' && status !== 'inactive')) {
      throw new InvalidUserManagementRequestError('Status must be active or inactive')
    }
    const requestedOrganization = req.query.organizationId
    if (requestedOrganization !== undefined && (
      typeof requestedOrganization !== 'string' || !organizationIdPattern.test(requestedOrganization)
    )) {
      throw new InvalidUserManagementRequestError('Organization ID must be a valid UUID')
    }
    if (requestedOrganization !== undefined && req.auth?.role !== 'SUPER_ADMIN') {
      throw new InvalidUserManagementRequestError('Organization filters are available only to Super Admins')
    }
    const sort = req.query.sort ?? 'createdAt'
    if (typeof sort !== 'string' || !['createdAt', 'name', 'email'].includes(sort)) {
      throw new InvalidUserManagementRequestError('Sort must be createdAt, name, or email')
    }
    const order = req.query.order ?? 'desc'
    if (typeof order !== 'string' || !['asc', 'desc'].includes(order)) {
      throw new InvalidUserManagementRequestError('Order must be asc or desc')
    }
    const page = parsePage(req.query.page, 'page', 1, 1_000_000)
    const limit = parsePage(req.query.limit, 'limit', 20, 100)

    const conditions: Record<string, unknown>[] = [userFilter(req)]
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      conditions.push({ $or: [{ name: { $regex: escaped, $options: 'i' } }, { email: { $regex: escaped, $options: 'i' } }] })
    }
    if (role) conditions.push({ role: { $in: storedRoles(role as UserRole) } })
    if (status === 'inactive') conditions.push({ isActive: false })
    if (status === 'active') conditions.push({ $or: [{ isActive: true }, { isActive: { $exists: false } }] })
    if (requestedOrganization) conditions.push({ organizationId: requestedOrganization })
    const filter = conditions.length === 1 ? conditions[0] : { $and: conditions }
    const direction = order === 'asc' ? 1 : -1
    const [users, total] = await Promise.all([
      User.find(filter)
        .select('name email organizationId role isActive createdAt')
        .sort({ [sort]: direction, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      User.countDocuments(filter).exec(),
    ])
    const organizationIds = [...new Set(users.flatMap((user) => user.organizationId ? [user.organizationId] : []))]
    const organizations = organizationIds.length
      ? await Organization.find({ organizationId: { $in: organizationIds } }).select('name organizationId -_id').lean().exec()
      : []
    const organizationNames = new Map(organizations.map((organization) => [organization.organizationId, organization.name]))
    const totalPages = Math.ceil(total / limit)
    res.json({
      users: users.map((user) => ({ ...safeUser(user), organizationName: user.organizationId ? organizationNames.get(user.organizationId) ?? null : null })),
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    })
  } catch (error) {
    if (!handleInvalid(error, res)) throw error
  }
}

export async function userDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (typeof req.params.userId !== 'string' || !Types.ObjectId.isValid(req.params.userId)) {
    res.status(400).json({ message: 'A valid user ID is required' })
    return
  }
  const filter = { ...userFilter(req), _id: req.params.userId }
  const user = await User.findOne(filter).select('name email organizationId role isActive createdAt').lean().exec()
  if (!user) {
    res.status(404).json({ message: 'User was not found' })
    return
  }
  const [organization, adminActions] = await Promise.all([
    user.organizationId
      ? Organization.findOne({ organizationId: user.organizationId }).select('name legalName city stateUt organizationId status').lean().exec()
      : null,
    AdminAction.find({ targetUserId: String(user._id) })
      .select('actorUserId action previousRole newRole createdAt')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean()
      .exec(),
  ])
  res.json({
    user: safeUser(user),
    organization: organization ? {
      name: organization.name,
      legalName: organization.legalName ?? null,
      city: organization.city ?? null,
      stateUt: organization.stateUt ?? null,
      organizationId: organization.organizationId,
      status: organization.status ?? 'active',
    } : null,
    lastLogin: null,
    adminActions: adminActions.map((action) => ({
      actorUserId: action.actorUserId,
      action: action.action,
      previousRole: action.previousRole ?? null,
      newRole: action.newRole ?? null,
      createdAt: action.createdAt ?? null,
    })),
  })
}

export async function updateUserRole(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (typeof req.params.userId !== 'string' || !Types.ObjectId.isValid(req.params.userId)) {
    res.status(400).json({ message: 'A valid user ID is required' })
    return
  }
  const body: unknown = req.body
  if (typeof body !== 'object' || body === null || Array.isArray(body)
    || Object.keys(body).length !== 1 || !('role' in body)
    || typeof body.role !== 'string' || !userRoles.some((role) => role === body.role)) {
    res.status(400).json({ message: 'Choose a supported user role' })
    return
  }
  if (req.params.userId === req.auth?.userId) {
    res.status(400).json({ message: 'You cannot change your own role' })
    return
  }
  const filter = { ...userFilter(req), _id: req.params.userId }
  const target = await User.findOne(filter).select('role organizationId').lean().exec()
  if (!target) {
    res.status(404).json({ message: 'User was not found' })
    return
  }
  const previousRole = normalizeUserRole(target.role)
  if (!previousRole) {
    res.status(409).json({ message: 'User has an unsupported stored role' })
    return
  }
  const nextRole = body.role as UserRole
  if (nextRole !== 'SUPER_ADMIN' && !target.organizationId) {
    res.status(400).json({ message: 'Organization roles require an assigned organization' })
    return
  }
  if (previousRole === 'ORG_ADMIN' && nextRole !== 'ORG_ADMIN' && target.organizationId) {
    const activeAdmins = await User.countDocuments({
      organizationId: target.organizationId,
      role: { $in: organizationAdminRoles },
      $or: [{ isActive: true }, { isActive: { $exists: false } }],
    }).exec()
    if (activeAdmins <= 1) {
      res.status(409).json({ message: 'The organization must have at least one active Organization Admin' })
      return
    }
  }
  const user = await User.findOneAndUpdate(filter, { $set: { role: nextRole } }, { new: true, runValidators: true })
    .select('name email organizationId role isActive createdAt')
    .lean()
    .exec()
  if (!user) {
    res.status(404).json({ message: 'User was not found' })
    return
  }
  await recordAuditEvent({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    targetUserId: String(user._id),
    organizationId: user.organizationId,
    action: 'role_updated',
    module: 'users',
    resourceId: String(user._id),
    previousRole,
    newRole: nextRole,
  })
  res.json({ user: safeUser(user) })
}

export async function updateUserStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (typeof req.params.userId !== 'string' || !Types.ObjectId.isValid(req.params.userId)) {
    res.status(400).json({ message: 'A valid user ID is required' })
    return
  }
  const body: unknown = req.body
  if (typeof body !== 'object' || body === null || Array.isArray(body)
    || Object.keys(body).length !== 1 || !('isActive' in body) || typeof body.isActive !== 'boolean') {
    res.status(400).json({ message: 'Account status must be provided as a boolean isActive value' })
    return
  }
  if (req.params.userId === req.auth?.userId) {
    res.status(400).json({ message: 'You cannot change your own account status' })
    return
  }
  const filter = { ...userFilter(req), _id: req.params.userId }
  const target = await User.findOne(filter).select('role organizationId isActive').lean().exec()
  if (!target) {
    res.status(404).json({ message: 'User was not found' })
    return
  }
  if (target.isActive !== false && body.isActive === false && normalizeUserRole(target.role) === 'ORG_ADMIN' && target.organizationId) {
    const activeAdmins = await User.countDocuments({
      organizationId: target.organizationId,
      role: { $in: organizationAdminRoles },
      $or: [{ isActive: true }, { isActive: { $exists: false } }],
    }).exec()
    if (activeAdmins <= 1) {
      res.status(409).json({ message: 'The organization must have at least one active Organization Admin' })
      return
    }
  }
  const user = await User.findOneAndUpdate(filter, { $set: { isActive: body.isActive } }, { new: true, runValidators: true })
    .select('name email organizationId role isActive createdAt')
    .lean()
    .exec()
  if (!user) {
    res.status(404).json({ message: 'User was not found' })
    return
  }
  await recordAuditEvent({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    targetUserId: String(user._id),
    organizationId: user.organizationId,
    action: body.isActive ? 'account_activated' : 'account_deactivated',
    module: 'users',
    resourceId: String(user._id),
  })
  res.json({ user: safeUser(user) })
}
