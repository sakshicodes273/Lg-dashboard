import { isValidObjectId } from 'mongoose'
import type { Response } from 'express'
import type { AuthenticatedRequest } from '../middleware/authMiddleware.js'
import { Notification } from '../models/Notification.js'

const allowedListParameters = new Set(['page', 'limit', 'read'])

class InvalidNotificationRequestError extends Error {}

function parsePositiveInteger(value: unknown, name: string, defaultValue: number, maximum: number): number {
  if (value === undefined) return defaultValue
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new InvalidNotificationRequestError(`${name} must be a positive whole number`)
  }
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    throw new InvalidNotificationRequestError(`${name} must not exceed ${maximum}`)
  }
  return parsed
}

function invalidRequest(error: unknown, res: Response): boolean {
  if (!(error instanceof InvalidNotificationRequestError)) return false
  res.status(400).json({ message: error.message })
  return true
}

function notificationScope(req: AuthenticatedRequest): Record<string, unknown> | null {
  if (req.auth?.role === 'SUPER_ADMIN') return { scope: 'platform' }
  if (!req.auth?.organizationId) return null
  return { scope: 'organization', organizationId: req.auth.organizationId }
}

export async function listNotifications(req: AuthenticatedRequest, res: Response): Promise<void> {
  const scope = notificationScope(req)
  if (!scope || !req.auth) {
    res.status(403).json({ message: 'Notification access is unavailable' })
    return
  }
  const userId = req.auth.userId
  try {
    const unknownParameter = Object.keys(req.query).find((key) => !allowedListParameters.has(key))
    if (unknownParameter) throw new InvalidNotificationRequestError(`Unsupported query parameter: ${unknownParameter}`)
    const read = req.query.read
    if (read !== undefined && read !== 'read' && read !== 'unread') {
      throw new InvalidNotificationRequestError('read must be read or unread')
    }

    const page = parsePositiveInteger(req.query.page, 'page', 1, 1_000_000)
    const limit = parsePositiveInteger(req.query.limit, 'limit', 20, 100)
    const filter: Record<string, unknown> = {
      ...scope,
      ...(read === 'read'
        ? { readByUserIds: userId }
        : read === 'unread'
          ? { readByUserIds: { $ne: userId } }
          : {}),
    }
    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .select('title message scope organizationId createdBy readByUserIds createdAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      Notification.countDocuments(filter).exec(),
      Notification.countDocuments({ ...scope, readByUserIds: { $ne: userId } }).exec(),
    ])
    res.json({
      notifications: notifications.map(({ readByUserIds, ...notification }) => ({
        ...notification,
        isRead: readByUserIds.includes(userId),
      })),
      unreadCount,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    })
  } catch (error) {
    if (!invalidRequest(error, res)) throw error
  }
}

export async function createNotification(req: AuthenticatedRequest, res: Response): Promise<void> {
  const scope = notificationScope(req)
  if (!scope || !req.auth) {
    res.status(403).json({ message: 'Notification access is unavailable' })
    return
  }
  const userId = req.auth.userId
  const body: unknown = req.body
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    res.status(400).json({ message: 'A JSON notification object is required' })
    return
  }
  const input = body as Record<string, unknown>
  if (Object.keys(input).some((key) => key !== 'title' && key !== 'message')) {
    res.status(400).json({ message: 'Only title and message can be provided' })
    return
  }
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  const message = typeof input.message === 'string' ? input.message.trim() : ''
  if (title.length < 2 || title.length > 120) {
    res.status(400).json({ message: 'Title must be between 2 and 120 characters' })
    return
  }
  if (!message || message.length > 2000) {
    res.status(400).json({ message: 'Message must contain 1 to 2000 characters' })
    return
  }

  const notification = await Notification.create({
    title,
    message,
    ...scope,
    createdBy: userId,
    readByUserIds: [],
  })
  res.status(201).json({ notification })
}

export async function markNotificationRead(req: AuthenticatedRequest, res: Response): Promise<void> {
  const scope = notificationScope(req)
  if (!scope || !req.auth) {
    res.status(403).json({ message: 'Notification access is unavailable' })
    return
  }
  const userId = req.auth.userId
  const notificationId = req.params.notificationId
  if (typeof notificationId !== 'string' || !isValidObjectId(notificationId)) {
    res.status(400).json({ message: 'Notification ID must be valid' })
    return
  }

  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, ...scope },
    { $addToSet: { readByUserIds: userId } },
    { new: true },
  ).select('_id').lean().exec()
  if (!notification) {
    res.status(404).json({ message: 'Notification was not found' })
    return
  }
  res.status(204).end()
}
