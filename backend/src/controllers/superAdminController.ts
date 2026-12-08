import { randomUUID } from 'node:crypto'
import type { Request, Response } from 'express'
import { Organization } from '../models/Organization.js'
import { getBillingTransactionModel } from '../models/BillingTransaction.js'
import { getManagedResourceModel } from '../models/ManagedResource.js'
import { getUsageRecordModel } from '../models/UsageRecord.js'
import { normalizeUserRole, User } from '../models/User.js'
import { getTenantConnection, TenantConnectionUnavailableError } from '../services/tenantConnectionService.js'
import type { AuthenticatedRequest } from '../middleware/authMiddleware.js'
import { recordAuditEvent } from '../services/auditLogService.js'

const organizationIdPattern = /^[\da-f]{8}-([\da-f]{4}-){3}[\da-f]{12}$/i
const organizationStatuses = ['active', 'suspended'] as const
const adminRoles = ['ORG_ADMIN', 'owner', 'admin']

class InvalidPlatformRequestError extends Error {}

function parsePage(value: unknown, name: string, defaultValue: number, maximum: number): number {
  if (value === undefined) return defaultValue
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new InvalidPlatformRequestError(`${name} must be a positive whole number`)
  }
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    throw new InvalidPlatformRequestError(`${name} must not exceed ${maximum}`)
  }
  return parsed
}

function parseOrganizationBody(value: unknown, partial = false): { name?: string; status?: 'active' | 'suspended' } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new InvalidPlatformRequestError('A JSON organization object is required')
  }
  const body = value as Record<string, unknown>
  const fields = Object.keys(body)
  if (fields.some((field) => !['name', 'status'].includes(field))) {
    throw new InvalidPlatformRequestError('Only name and status can be changed')
  }
  if (fields.length === 0) {
    throw new InvalidPlatformRequestError('At least one supported organization field is required')
  }
  if (!partial && !('name' in body)) {
    throw new InvalidPlatformRequestError('Organization name is required')
  }

  const result: { name?: string; status?: 'active' | 'suspended' } = {}
  if ('name' in body) {
    if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 120) {
      throw new InvalidPlatformRequestError('Organization name must be between 2 and 120 characters')
    }
    result.name = body.name.trim()
  } else if (!partial) {
    throw new InvalidPlatformRequestError('Organization name is required')
  }

  if ('status' in body) {
    if (typeof body.status !== 'string' || !organizationStatuses.some((status) => status === body.status)) {
      throw new InvalidPlatformRequestError('Status must be active or suspended')
    }
    result.status = body.status as 'active' | 'suspended'
  }
  return result
}

function handleInvalid(error: unknown, res: Response): boolean {
  if (!(error instanceof InvalidPlatformRequestError)) return false
  res.status(400).json({ message: error.message })
  return true
}

export async function platformOverview(_req: Request, res: Response): Promise<void> {
  const start = new Date()
  start.setUTCDate(1)
  start.setUTCMonth(start.getUTCMonth() - 11)
  start.setUTCHours(0, 0, 0, 0)
  const [organizations, activeOrganizations, suspendedOrganizations, totalUsers, monthlyGrowth, recentOrganizations] = await Promise.all([
    Organization.countDocuments().exec(),
    Organization.countDocuments({ $or: [{ status: 'active' }, { status: { $exists: false } }] }).exec(),
    Organization.countDocuments({ status: 'suspended' }).exec(),
    User.countDocuments({ organizationId: { $exists: true, $ne: null }, role: { $ne: 'SUPER_ADMIN' } }).exec(),
    Organization.aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $gte: start } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'UTC' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]).exec(),
    Organization.find()
      .select('name organizationId status createdAt -_id')
      .sort({ createdAt: -1, organizationId: 1 })
      .limit(8)
      .lean()
      .exec(),
  ])

  const growthByMonth = new Map(monthlyGrowth.map(({ _id, count }) => [_id, count]))
  const organizationGrowth = Array.from({ length: 12 }, (_, index) => {
    const month = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + index, 1))
    const key = month.toISOString().slice(0, 7)
    return { month: key, organizations: growthByMonth.get(key) ?? 0 }
  })
  res.json({
    organizations,
    activeOrganizations,
    suspendedOrganizations,
    pendingOrganizations: null,
    totalUsers,
    organizationUsers: totalUsers,
    organizationGrowth,
    recentActivity: recentOrganizations.map((organization) => ({
      name: organization.name,
      organizationId: organization.organizationId,
      status: organization.status ?? 'active',
      createdAt: organization.createdAt,
      type: 'organization_registered',
    })),
  })
}

export async function listOrganizations(req: Request, res: Response): Promise<void> {
  try {
    const allowedParameters = new Set(['search', 'status', 'page', 'limit', 'sort'])
    const unknown = Object.keys(req.query).find((key) => !allowedParameters.has(key))
    if (unknown) throw new InvalidPlatformRequestError(`Unsupported query parameter: ${unknown}`)

    const search = req.query.search
    if (search !== undefined && (typeof search !== 'string' || search.length > 120)) {
      throw new InvalidPlatformRequestError('Search must be 120 characters or fewer')
    }
    const status = req.query.status
    if (status !== undefined && (typeof status !== 'string' || !organizationStatuses.some((item) => item === status))) {
      throw new InvalidPlatformRequestError('Status must be active or suspended')
    }
    const page = parsePage(req.query.page, 'page', 1, 1_000_000)
    const limit = parsePage(req.query.limit, 'limit', 20, 100)
    const sort = req.query.sort ?? 'desc'
    if (typeof sort !== 'string' || !['asc', 'desc'].includes(sort)) {
      throw new InvalidPlatformRequestError('Sort must be asc or desc')
    }
    const conditions: Record<string, unknown>[] = []
    if (status === 'active') conditions.push({ $or: [{ status: 'active' }, { status: { $exists: false } }] })
    else if (status) conditions.push({ status })
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      conditions.push({
        $or: [
          { name: { $regex: escapedSearch, $options: 'i' } },
          { organizationId: { $regex: escapedSearch, $options: 'i' } },
        ],
      })
    }
    const filter = conditions.length > 1 ? { $and: conditions } : conditions[0] ?? {}
    const [organizationRecords, total] = await Promise.all([
      Organization.find(filter)
        .select('name organizationId status createdAt -_id')
        .sort({ createdAt: sort === 'asc' ? 1 : -1, organizationId: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      Organization.countDocuments(filter).exec(),
    ])
    const organizationIds = organizationRecords.map((organization) => organization.organizationId)
    const [memberCounts, administrators] = organizationIds.length === 0
      ? [[], []] as const
      : await Promise.all([
        User.aggregate<{ _id: string; totalMembers: number }>([
          { $match: { organizationId: { $in: organizationIds }, role: { $ne: 'SUPER_ADMIN' } } },
          { $group: { _id: '$organizationId', totalMembers: { $sum: 1 } } },
        ]).exec(),
        User.find({ organizationId: { $in: organizationIds }, role: { $in: adminRoles } })
          .select('organizationId email')
          .sort({ createdAt: 1 })
          .lean()
          .exec(),
      ])
    const memberCountByOrganization = new Map(memberCounts.map((item) => [item._id, item.totalMembers]))
    const adminEmailByOrganization = new Map<string, string>()
    for (const administrator of administrators) {
      const organizationId = administrator.organizationId
      if (organizationId && !adminEmailByOrganization.has(organizationId)) {
        adminEmailByOrganization.set(organizationId, administrator.email)
      }
    }
    res.json({
      organizations: organizationRecords.map((organization) => ({
        ...organization,
        status: organization.status ?? 'active',
        adminEmail: adminEmailByOrganization.get(organization.organizationId) ?? null,
        totalMembers: memberCountByOrganization.get(organization.organizationId) ?? 0,
      })),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    })
  } catch (error) {
    if (!handleInvalid(error, res)) throw error
  }
}

export async function organizationDetails(req: Request, res: Response): Promise<void> {
  const organizationId = req.params.organizationId
  if (typeof organizationId !== 'string' || !organizationIdPattern.test(organizationId)) {
    res.status(400).json({ message: 'Organization ID must be a valid UUID' })
    return
  }
  try {
    const allowedParameters = new Set(['usersPage', 'usersLimit'])
    const unknown = Object.keys(req.query).find((key) => !allowedParameters.has(key))
    if (unknown) throw new InvalidPlatformRequestError(`Unsupported query parameter: ${unknown}`)
    const usersPage = parsePage(req.query.usersPage, 'usersPage', 1, 1_000_000)
    const usersLimit = parsePage(req.query.usersLimit, 'usersLimit', 20, 100)
    const organization = await Organization.findOne({ organizationId })
      .select('name legalName city stateUt organizationId status createdAt -_id')
      .lean()
      .exec()
    if (!organization) {
      res.status(404).json({ message: 'Organization was not found' })
      return
    }

    const userFilter = { organizationId, role: { $ne: 'SUPER_ADMIN' } }
    const [members, totalMembers, administrators, recentMembers, connection] = await Promise.all([
      User.find(userFilter)
        .select('name email role createdAt -_id')
        .sort({ createdAt: -1, email: 1 })
        .skip((usersPage - 1) * usersLimit)
        .limit(usersLimit)
        .lean()
        .exec(),
      User.countDocuments(userFilter).exec(),
      User.find({ organizationId, role: { $in: adminRoles } })
        .select('name email role createdAt -_id')
        .sort({ createdAt: 1 })
        .limit(1)
        .lean()
        .exec(),
      User.find(userFilter)
        .select('name createdAt -_id')
        .sort({ createdAt: -1, email: 1 })
        .limit(5)
        .lean()
        .exec(),
      getTenantConnection(organizationId),
    ])
    const [totalResources, activeResources, usageByType, usageCosts, billingGroups] = await Promise.all([
      getManagedResourceModel(connection).countDocuments({ organizationId }).exec(),
      getManagedResourceModel(connection).countDocuments({ organizationId, status: 'active' }).exec(),
      getUsageRecordModel(connection).aggregate<{ _id: string; records: number }>([
        { $match: { organizationId } },
        { $group: { _id: '$resourceType', records: { $sum: 1 } } },
      ]).exec(),
      getUsageRecordModel(connection).aggregate<{ _id: string; amount: number }>([
        { $match: { organizationId } },
        { $group: { _id: '$currency', amount: { $sum: '$cost' } } },
      ]).exec(),
      getBillingTransactionModel(connection).aggregate<{
        _id: { status: string; currency: string }
        transactions: number
        amount: number
      }>([
        { $match: { organizationId } },
        {
          $group: {
            _id: { status: '$status', currency: '$currency' },
            transactions: { $sum: 1 },
            amount: { $sum: '$amount' },
          },
        },
      ]).exec(),
    ])
    const billingTransactions = billingGroups.reduce((total, item) => total + item.transactions, 0)
    const billingSummary = billingTransactions === 0 ? null : {
      transactions: billingTransactions,
      pendingTransactions: billingGroups
        .filter((item) => item._id.status === 'pending')
        .reduce((total, item) => total + item.transactions, 0),
      successfulTransactions: billingGroups
        .filter((item) => item._id.status === 'successful')
        .reduce((total, item) => total + item.transactions, 0),
      failedTransactions: billingGroups
        .filter((item) => item._id.status === 'failed')
        .reduce((total, item) => total + item.transactions, 0),
      successfulAmountsByCurrency: billingGroups
        .filter((item) => item._id.status === 'successful')
        .map((item) => ({ currency: item._id.currency, amount: item.amount })),
    }
    res.json({
      organization: { ...organization, status: organization.status ?? 'active' },
      administrator: administrators[0]
        ? {
          name: administrators[0].name,
          email: administrators[0].email,
          role: normalizeUserRole(administrators[0].role),
          createdAt: administrators[0].createdAt ?? null,
        }
        : null,
      members: members.map((member) => ({
        name: member.name,
        email: member.email,
        role: normalizeUserRole(member.role),
        createdAt: member.createdAt ?? null,
      })),
      totalMembers,
      membersPage: {
        page: usersPage,
        limit: usersLimit,
        total: totalMembers,
        totalPages: Math.ceil(totalMembers / usersLimit),
        hasNextPage: usersPage * usersLimit < totalMembers,
        hasPreviousPage: usersPage > 1,
      },
      resourceUsage: {
        totalResources,
        activeResources,
        usageRecords: usageByType.reduce((total, item) => total + item.records, 0),
        recordsByType: usageByType.map((item) => ({ resourceType: item._id, records: item.records })),
        recordedCostByCurrency: usageCosts.map((item) => ({ currency: item._id, amount: item.amount })),
      },
      billingSummary,
      activity: [
        ...recentMembers.filter((member): member is typeof member & { createdAt: Date } => member.createdAt instanceof Date).map((member) => ({
          type: 'member_registered',
          occurredAt: member.createdAt,
          description: `${member.name} registered`,
        })),
        {
          type: 'organization_registered',
          occurredAt: organization.createdAt,
          description: 'Organization registered',
        },
      ].sort((left, right) => new Date(right.occurredAt).getTime() - new Date(left.occurredAt).getTime()),
    })
  } catch (error) {
    if (handleInvalid(error, res)) return
    if (error instanceof TenantConnectionUnavailableError) {
      res.status(503).json({ message: error.message })
      return
    }
    throw error
  }
}

export async function createOrganization(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const { name } = parseOrganizationBody(req.body)
    const organization = await Organization.create({ name, organizationId: randomUUID(), status: 'active' })
    await recordAuditEvent({
      actorUserId: req.auth?.userId,
      actorRole: req.auth?.role,
      organizationId: organization.organizationId,
      action: 'organization_created',
      module: 'organizations',
      resourceId: organization.organizationId,
      metadata: { changedFields: ['name', 'status'] },
    })
    res.status(201).json({ organization })
  } catch (error) {
    if (!handleInvalid(error, res)) throw error
  }
}

export async function updateOrganization(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (typeof req.params.organizationId !== 'string' || !organizationIdPattern.test(req.params.organizationId)) {
    res.status(400).json({ message: 'Organization ID must be a valid UUID' })
    return
  }
  try {
    const fields = parseOrganizationBody(req.body, true)
    const organization = await Organization.findOneAndUpdate(
      { organizationId: req.params.organizationId },
      { $set: fields },
      { new: true, runValidators: true },
    ).select('name organizationId status createdAt').lean().exec()
    if (!organization) {
      res.status(404).json({ message: 'Organization was not found' })
      return
    }
    await recordAuditEvent({
      actorUserId: req.auth?.userId,
      actorRole: req.auth?.role,
      organizationId: organization.organizationId,
      action: 'organization_updated',
      module: 'organizations',
      resourceId: organization.organizationId,
      metadata: { changedFields: Object.keys(fields) },
    })
    res.json({
      organization: {
        ...organization,
        status: organization.status ?? 'active',
      },
    })
  } catch (error) {
    if (!handleInvalid(error, res)) throw error
  }
}
