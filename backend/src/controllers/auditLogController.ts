import type { Response } from 'express'
import type { AuthenticatedRequest } from '../middleware/authMiddleware.js'
import { AdminAction } from '../models/AdminAction.js'
import { Organization } from '../models/Organization.js'
import { User } from '../models/User.js'

const allowedParameters = new Set(['search', 'action', 'module', 'status', 'startDate', 'endDate', 'page', 'limit'])
const datePattern = /^\d{4}-\d{2}-\d{2}$/

class InvalidAuditQueryError extends Error {}

function queryString(value: unknown, name: string, maximumLength: number): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.length > maximumLength) {
    throw new InvalidAuditQueryError(`${name} must be a string of ${maximumLength} characters or fewer`)
  }
  return value
}

function queryPage(value: unknown, name: string, defaultValue: number, maximum: number): number {
  if (value === undefined) return defaultValue
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new InvalidAuditQueryError(`${name} must be a positive whole number`)
  }
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    throw new InvalidAuditQueryError(`${name} must not exceed ${maximum}`)
  }
  return parsed
}

function queryDate(value: unknown, name: string): Date | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || !datePattern.test(value)) {
    throw new InvalidAuditQueryError(`${name} must be a valid YYYY-MM-DD date`)
  }
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new InvalidAuditQueryError(`${name} must be a valid YYYY-MM-DD date`)
  }
  return date
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function startOfToday(): Date {
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  return today
}

function parseQuery(req: AuthenticatedRequest) {
  const unknown = Object.keys(req.query).find((key) => !allowedParameters.has(key))
  if (unknown) throw new InvalidAuditQueryError(`Unsupported query parameter: ${unknown}`)

  const search = queryString(req.query.search, 'Search', 100)?.trim() ?? ''
  const action = queryString(req.query.action, 'Action', 60)
  const module = queryString(req.query.module, 'Module', 60)
  const status = queryString(req.query.status, 'Status', 16)
  if (status !== undefined && status !== 'success' && status !== 'failure') {
    throw new InvalidAuditQueryError('Status must be success or failure')
  }
  const startDate = queryDate(req.query.startDate, 'Start date')
  const endDate = queryDate(req.query.endDate, 'End date')
  if (startDate && endDate && startDate > endDate) {
    throw new InvalidAuditQueryError('Start date must be on or before end date')
  }

  return {
    search,
    action,
    module,
    status,
    startDate,
    endDate,
    page: queryPage(req.query.page, 'Page', 1, 1_000_000),
    limit: queryPage(req.query.limit, 'Limit', 20, 100),
  }
}

export async function listAuditLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const query = parseQuery(req)
    if (req.auth?.role !== 'SUPER_ADMIN' && req.auth?.role !== 'ORG_ADMIN') {
      res.status(403).json({ message: 'You do not have permission to view audit logs' })
      return
    }

    const scope: Record<string, unknown> = {}
    if (req.auth.role === 'ORG_ADMIN') {
      if (!req.auth.organizationId) {
        res.status(403).json({ message: 'Organization membership is required' })
        return
      }
      scope.organizationId = req.auth.organizationId
    }

    let searchUserIds: string[] = []
    if (query.search) {
      const expression = new RegExp(escapeRegex(query.search), 'i')
      const matchingUsers = await User.find({
        ...scope,
        name: expression,
      }).select('_id').lean().exec()
      searchUserIds = matchingUsers.map(({ _id }) => String(_id))
    }

    const conditions: Record<string, unknown>[] = [scope]
    if (query.action) conditions.push({ action: query.action })
    if (query.module) conditions.push({ module: query.module })
    if (query.status) conditions.push({ status: query.status })
    if (query.startDate || query.endDate) {
      const createdAt: Record<string, Date> = {}
      if (query.startDate) createdAt.$gte = query.startDate
      if (query.endDate) {
        const inclusiveEnd = new Date(query.endDate)
        inclusiveEnd.setUTCDate(inclusiveEnd.getUTCDate() + 1)
        createdAt.$lt = inclusiveEnd
      }
      conditions.push({ createdAt })
    }
    if (query.search) {
      const expression = new RegExp(escapeRegex(query.search), 'i')
      const matches: Record<string, unknown>[] = [
        { action: expression },
        { module: expression },
        { actorUserId: expression },
        { targetUserId: expression },
        { resourceId: expression },
      ]
      if (searchUserIds.length > 0) {
        matches.push({ actorUserId: { $in: searchUserIds } }, { targetUserId: { $in: searchUserIds } })
      }
      conditions.push({ $or: matches })
    }
    const filter = conditions.length === 1 ? scope : { $and: conditions }
    const today = startOfToday()
    const [
      rows,
      total,
      totalActivities,
      todayActivities,
      successfulActions,
      failedActions,
    ] = await Promise.all([
      AdminAction.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .lean()
        .exec(),
      AdminAction.countDocuments(filter).exec(),
      AdminAction.countDocuments(scope).exec(),
      AdminAction.countDocuments({ ...scope, createdAt: { $gte: today } }).exec(),
      AdminAction.countDocuments({ ...scope, status: { $ne: 'failure' } }).exec(),
      AdminAction.countDocuments({ ...scope, status: 'failure' }).exec(),
    ])

    const referencedUserIds = [...new Set(rows.flatMap((row) => [row.actorUserId, row.targetUserId].filter((id): id is string => Boolean(id))))]
    const organizationIds = [...new Set(rows.map((row) => row.organizationId).filter((id): id is string => Boolean(id)))]
    const [users, organizations] = await Promise.all([
      referencedUserIds.length > 0
        ? User.find({ _id: { $in: referencedUserIds } }).select('name role').lean().exec()
        : [],
      organizationIds.length > 0
        ? Organization.find({ organizationId: { $in: organizationIds } }).select('name organizationId').lean().exec()
        : [],
    ])
    const usersById = new Map(users.map((user) => [String(user._id), user]))
    const organizationsById = new Map(organizations.map((organization) => [organization.organizationId, organization.name]))

    res.json({
      activities: rows.map((row) => {
        const actor = row.actorUserId ? usersById.get(row.actorUserId) : undefined
        const metadata: Record<string, unknown> = row.metadata && typeof row.metadata === 'object'
          ? { ...row.metadata }
          : {}
        if (row.previousRole) metadata.previousRole = row.previousRole
        if (row.newRole) metadata.newRole = row.newRole
        if (row.affectedRole) metadata.affectedRole = row.affectedRole
        if (row.previousPermissions) metadata.previousPermissions = row.previousPermissions
        if (row.newPermissions) metadata.newPermissions = row.newPermissions
        if (row.affectedSettingsCategory) metadata.category = row.affectedSettingsCategory
        if (row.changedSettingsFields) metadata.changedFields = row.changedSettingsFields
        return {
          id: String(row._id),
          actorUserId: row.actorUserId ?? null,
          actorName: actor?.name ?? null,
          actorRole: row.actorRole ?? (actor?.role === 'owner' || actor?.role === 'admin'
            ? 'ORG_ADMIN'
            : actor?.role === 'member' ? 'DEVELOPER' : actor?.role ?? 'UNKNOWN'),
          organizationId: row.organizationId ?? null,
          organizationName: row.organizationId ? organizationsById.get(row.organizationId) ?? null : null,
          action: row.action,
          module: row.module ?? 'administration',
          resourceId: row.resourceId ?? row.targetUserId ?? null,
          status: row.status ?? 'success',
          occurredAt: row.createdAt,
          metadata,
        }
      }),
      summary: { totalActivities, todayActivities, successfulActions, failedActions },
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
      hasNextPage: query.page * query.limit < total,
      hasPreviousPage: query.page > 1,
    })
  } catch (error) {
    if (error instanceof InvalidAuditQueryError) {
      res.status(400).json({ message: error.message })
      return
    }
    throw error
  }
}
