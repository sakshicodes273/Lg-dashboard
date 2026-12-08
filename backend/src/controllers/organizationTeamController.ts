import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import type { Response } from 'express'
import { Types } from 'mongoose'
import type { AuthenticatedRequest } from '../middleware/authMiddleware.js'
import { Organization } from '../models/Organization.js'
import { OrganizationInvitation, type OrganizationInvitationRole } from '../models/OrganizationInvitation.js'
import { normalizeUserRole, User } from '../models/User.js'
import { recordAuditEvent } from '../services/auditLogService.js'

const organizationRoles: OrganizationInvitationRole[] = ['ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER']
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const invitationDurationMs = 7 * 24 * 60 * 60 * 1000

function requestBody(body: unknown): Record<string, unknown> | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null
  return body as Record<string, unknown>
}

function organizationContext(req: AuthenticatedRequest, res: Response): string | null {
  const organizationId = req.auth?.organizationId
  if (!organizationId) {
    res.status(403).json({ message: 'Organization membership is required' })
    return null
  }
  return organizationId
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function isOrganizationRole(role: string): role is OrganizationInvitationRole {
  return organizationRoles.includes(role as OrganizationInvitationRole)
}

function isOrganizationAdmin(role: string | null): boolean {
  return role === 'ORG_ADMIN'
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000
}

export async function listTeamMembers(req: AuthenticatedRequest, res: Response): Promise<void> {
  const organizationId = organizationContext(req, res)
  if (!organizationId) return

  const page = Number(req.query.page ?? 1)
  const limit = Number(req.query.limit ?? 20)
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : ''
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    res.status(400).json({ message: 'Page must be positive and limit must be between 1 and 100' })
    return
  }

  const filter: Record<string, unknown> = { organizationId, role: { $ne: 'SUPER_ADMIN' } }
  if (search) {
    const expression = new RegExp(escapeRegex(search), 'i')
    filter.$or = [{ name: expression }, { email: expression }]
  }

  const [members, total] = await Promise.all([
    User.find(filter)
      .select('name email role isActive createdAt')
      .sort({ name: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean()
      .exec(),
    User.countDocuments(filter).exec(),
  ])
  const totalPages = Math.ceil(total / limit)

  res.json({
    members: members.map((member) => ({
      id: String(member._id),
      name: member.name,
      email: member.email,
      role: normalizeUserRole(member.role),
      isActive: member.isActive !== false,
      createdAt: member.createdAt,
    })),
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  })
}

export async function updateTeamMemberRole(req: AuthenticatedRequest, res: Response): Promise<void> {
  const organizationId = organizationContext(req, res)
  if (!organizationId) return
  if (typeof req.params.userId !== 'string' || !Types.ObjectId.isValid(req.params.userId)) {
    res.status(400).json({ message: 'A valid member ID is required' })
    return
  }

  const body = requestBody(req.body)
  if (!body || Object.keys(body).some((field) => field !== 'role') || typeof body.role !== 'string' || !isOrganizationRole(body.role)) {
    res.status(400).json({ message: 'Choose a permitted organization role' })
    return
  }
  if (req.params.userId === req.auth?.userId) {
    res.status(400).json({ message: 'You cannot change your own role' })
    return
  }

  const filter = { _id: req.params.userId, organizationId, role: { $ne: 'SUPER_ADMIN' } }
  const target = await User.findOne(filter).select('role').lean().exec()
  if (!target) {
    res.status(404).json({ message: 'Member was not found in this organization' })
    return
  }

  const currentRole = normalizeUserRole(target.role)
  if (currentRole === 'SUPER_ADMIN') {
    res.status(403).json({ message: 'Organization Admins cannot manage Super Admin accounts' })
    return
  }
  if (isOrganizationAdmin(currentRole) && body.role !== 'ORG_ADMIN') {
    const admins = await User.countDocuments({
      organizationId,
      role: { $in: ['ORG_ADMIN', 'owner', 'admin'] },
      $or: [{ isActive: true }, { isActive: { $exists: false } }],
    }).exec()
    if (admins <= 1) {
      res.status(409).json({ message: 'The organization must have at least one Organization Admin' })
      return
    }
  }

  const member = await User.findOneAndUpdate(
    filter,
    { $set: { role: body.role } },
    { new: true, runValidators: true },
  ).select('name email role isActive createdAt').lean().exec()
  if (!member) {
    res.status(404).json({ message: 'Member was not found in this organization' })
    return
  }
  await recordAuditEvent({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    targetUserId: String(member._id),
    organizationId,
    action: 'role_updated',
    module: 'users',
    resourceId: String(member._id),
    previousRole: currentRole ?? 'UNKNOWN',
    newRole: body.role,
  })
  res.json({
    member: {
      id: String(member._id),
      name: member.name,
      email: member.email,
      role: normalizeUserRole(member.role),
      isActive: member.isActive !== false,
      createdAt: member.createdAt,
    },
  })
}

export async function updateTeamMemberStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const organizationId = organizationContext(req, res)
  if (!organizationId) return
  if (typeof req.params.userId !== 'string' || !Types.ObjectId.isValid(req.params.userId)) {
    res.status(400).json({ message: 'A valid member ID is required' })
    return
  }
  const body = requestBody(req.body)
  if (!body || Object.keys(body).length !== 1 || typeof body.isActive !== 'boolean') {
    res.status(400).json({ message: 'Account status must be provided as a boolean isActive value' })
    return
  }
  if (req.params.userId === req.auth?.userId) {
    res.status(400).json({ message: 'You cannot change your own account status' })
    return
  }

  const filter = { _id: req.params.userId, organizationId, role: { $ne: 'SUPER_ADMIN' } }
  const target = await User.findOne(filter).select('role isActive').lean().exec()
  if (!target) {
    res.status(404).json({ message: 'Member was not found in this organization' })
    return
  }
  if (normalizeUserRole(target.role) === 'SUPER_ADMIN') {
    res.status(403).json({ message: 'Organization Admins cannot manage Super Admin accounts' })
    return
  }
  if (target.isActive !== false && body.isActive === false && isOrganizationAdmin(normalizeUserRole(target.role))) {
    const activeAdmins = await User.countDocuments({
      organizationId,
      role: { $in: ['ORG_ADMIN', 'owner', 'admin'] },
      $or: [{ isActive: true }, { isActive: { $exists: false } }],
    }).exec()
    if (activeAdmins <= 1) {
      res.status(409).json({ message: 'The organization must have at least one active Organization Admin' })
      return
    }
  }
  const member = await User.findOneAndUpdate(
    filter,
    { $set: { isActive: body.isActive } },
    { new: true, runValidators: true },
  ).select('name email role isActive createdAt').lean().exec()
  if (!member) {
    res.status(404).json({ message: 'Member was not found in this organization' })
    return
  }
  await recordAuditEvent({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    targetUserId: String(member._id),
    organizationId,
    action: body.isActive ? 'account_activated' : 'account_deactivated',
    module: 'users',
    resourceId: String(member._id),
  })
  res.json({
    member: {
      id: String(member._id),
      name: member.name,
      email: member.email,
      role: normalizeUserRole(member.role),
      isActive: member.isActive !== false,
      createdAt: member.createdAt,
    },
  })
}

export async function removeTeamMember(req: AuthenticatedRequest, res: Response): Promise<void> {
  const organizationId = organizationContext(req, res)
  if (!organizationId) return
  if (typeof req.params.userId !== 'string' || !Types.ObjectId.isValid(req.params.userId)) {
    res.status(400).json({ message: 'A valid member ID is required' })
    return
  }
  if (req.params.userId === req.auth?.userId) {
    res.status(400).json({ message: 'You cannot remove your own account' })
    return
  }

  const filter = { _id: req.params.userId, organizationId, role: { $ne: 'SUPER_ADMIN' } }
  const target = await User.findOne(filter).select('role').lean().exec()
  if (!target) {
    res.status(404).json({ message: 'Member was not found in this organization' })
    return
  }
  if (normalizeUserRole(target.role) === 'SUPER_ADMIN') {
    res.status(403).json({ message: 'Organization Admins cannot manage Super Admin accounts' })
    return
  }
  if (isOrganizationAdmin(normalizeUserRole(target.role))) {
    const admins = await User.countDocuments({
      organizationId,
      role: { $in: ['ORG_ADMIN', 'owner', 'admin'] },
      $or: [{ isActive: true }, { isActive: { $exists: false } }],
    }).exec()
    if (admins <= 1) {
      res.status(409).json({ message: 'The organization must have at least one Organization Admin' })
      return
    }
  }

  const removed = await User.findOneAndDelete(filter).lean().exec()
  if (!removed) {
    res.status(404).json({ message: 'Member was not found in this organization' })
    return
  }
  await recordAuditEvent({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    targetUserId: String(removed._id),
    organizationId,
    action: 'user_removed',
    module: 'users',
    resourceId: String(removed._id),
    metadata: { previousRole: normalizeUserRole(removed.role) ?? 'UNKNOWN' },
  })
  res.status(204).end()
}

export async function listOrganizationInvitations(req: AuthenticatedRequest, res: Response): Promise<void> {
  const organizationId = organizationContext(req, res)
  if (!organizationId) return
  const invitations = await OrganizationInvitation.find({ organizationId })
    .select('email role status expiresAt createdAt')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean()
    .exec()
  res.json({
    invitations: invitations.map((invitation) => ({
      id: String(invitation._id),
      email: invitation.email,
      role: invitation.role,
      status: invitation.status === 'pending' && invitation.expiresAt <= new Date()
        ? 'expired'
        : invitation.status,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
    })),
  })
}

export async function createOrganizationInvitation(req: AuthenticatedRequest, res: Response): Promise<void> {
  const organizationId = organizationContext(req, res)
  if (!organizationId) return

  const body = requestBody(req.body)
  if (!body || Object.keys(body).some((field) => field !== 'email' && field !== 'role')) {
    res.status(400).json({ message: 'An invitation may contain only an email address and organization role' })
    return
  }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const role = typeof body.role === 'string' ? body.role : ''
  if (email.length > 254 || !emailPattern.test(email)) {
    res.status(400).json({ message: 'Enter a valid email address' })
    return
  }
  if (!isOrganizationRole(role)) {
    res.status(400).json({ message: 'Choose a permitted organization role' })
    return
  }
  if (await User.exists({ email })) {
    res.status(409).json({ message: 'This email already belongs to a LedgerGuard account' })
    return
  }

  const now = new Date()
  const existingInvitation = await OrganizationInvitation.findOne({
    organizationId,
    email,
    status: 'pending',
    expiresAt: { $gt: now },
  }).lean().exec()
  if (existingInvitation) {
    res.status(409).json({ message: 'A pending invitation already exists for this email' })
    return
  }

  const token = randomBytes(32).toString('hex')
  const invitation = await OrganizationInvitation.create({
    email,
    organizationId,
    role,
    tokenHash: createHash('sha256').update(token).digest('hex'),
    invitedBy: req.auth?.userId,
    status: 'pending',
    expiresAt: new Date(now.getTime() + invitationDurationMs),
  })
  await recordAuditEvent({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    organizationId,
    action: 'user_invited',
    module: 'users',
    resourceId: String(invitation._id),
    metadata: { role, status: 'pending' },
  })
  res.status(201).json({
    invitation: {
      id: String(invitation._id),
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
    },
    token,
  })
}

export async function revokeOrganizationInvitation(req: AuthenticatedRequest, res: Response): Promise<void> {
  const organizationId = organizationContext(req, res)
  if (!organizationId) return
  if (typeof req.params.invitationId !== 'string' || !Types.ObjectId.isValid(req.params.invitationId)) {
    res.status(400).json({ message: 'A valid invitation ID is required' })
    return
  }
  const invitation = await OrganizationInvitation.findOneAndUpdate(
    {
      _id: req.params.invitationId,
      organizationId,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    },
    { $set: { status: 'revoked' } },
    { new: true },
  ).lean().exec()
  if (!invitation) {
    res.status(404).json({ message: 'Pending invitation was not found in this organization' })
    return
  }
  await recordAuditEvent({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    organizationId,
    action: 'invitation_revoked',
    module: 'users',
    resourceId: String(invitation._id),
  })
  res.status(204).end()
}

export async function acceptOrganizationInvitation(req: AuthenticatedRequest, res: Response): Promise<void> {
  const body = requestBody(req.body)
  if (!body || Object.keys(body).some((field) => !['token', 'name', 'password'].includes(field))) {
    res.status(400).json({ message: 'A JSON invitation acceptance object is required' })
    return
  }
  const token = typeof body.token === 'string' ? body.token : ''
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!/^[\da-f]{64}$/i.test(token)) {
    res.status(400).json({ message: 'Invitation link is invalid' })
    return
  }
  if (name.length < 2 || name.length > 120) {
    res.status(400).json({ message: 'Name must be between 2 and 120 characters' })
    return
  }
  if (password.length < 10 || password.length > 128) {
    res.status(400).json({ message: 'Password must be between 10 and 128 characters' })
    return
  }

  const now = new Date()
  const tokenHash = createHash('sha256').update(token).digest('hex')
  const invitation = await OrganizationInvitation.findOne({ tokenHash, status: 'pending', expiresAt: { $gt: now } })
    .select('email organizationId role status')
    .lean()
    .exec()
  if (!invitation) {
    res.status(410).json({ message: 'Invitation is invalid, expired, or has already been used' })
    return
  }
  const organization = await Organization.findOne({ organizationId: invitation.organizationId })
    .select('status')
    .lean()
    .exec()
  if (!organization || organization.status === 'suspended') {
    res.status(403).json({ message: 'Organization access is unavailable' })
    return
  }
  if (await User.exists({ email: invitation.email })) {
    res.status(409).json({ message: 'This email already belongs to a LedgerGuard account' })
    return
  }

  const claimed = await OrganizationInvitation.findOneAndUpdate(
    { _id: invitation._id, status: 'pending', expiresAt: { $gt: now } },
    { $set: { status: 'accepted', acceptedAt: now } },
    { new: true },
  ).lean().exec()
  if (!claimed) {
    res.status(410).json({ message: 'Invitation is invalid, expired, or has already been used' })
    return
  }

  let createdUserId: string
  try {
    const user = await User.create({
      name,
      email: invitation.email,
      password: await bcrypt.hash(password, 12),
      organizationId: invitation.organizationId,
      role: invitation.role,
    })
    createdUserId = String(user._id)
  } catch (error) {
    await OrganizationInvitation.updateOne(
      { _id: invitation._id, status: 'accepted', acceptedAt: now },
      { $set: { status: isDuplicateKeyError(error) ? 'revoked' : 'pending' }, $unset: { acceptedAt: 1 } },
    ).exec()
    if (isDuplicateKeyError(error)) {
      res.status(409).json({ message: 'This email already belongs to a LedgerGuard account' })
      return
    }
    throw error
  }

  await recordAuditEvent({
    actorUserId: createdUserId,
    actorRole: invitation.role,
    targetUserId: createdUserId,
    organizationId: invitation.organizationId,
    action: 'user_created',
    module: 'users',
    resourceId: createdUserId,
    metadata: { role: invitation.role, source: 'invitation' },
  })
  res.status(201).json({ message: 'Invitation accepted. You can now sign in.' })
}

