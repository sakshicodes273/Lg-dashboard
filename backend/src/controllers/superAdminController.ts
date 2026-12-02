import { randomUUID } from 'node:crypto'
import type { Request, Response } from 'express'
import { Organization } from '../models/Organization.js'
import { User } from '../models/User.js'

const organizationIdPattern = /^[\da-f]{8}-([\da-f]{4}-){3}[\da-f]{12}$/i
const organizationStatuses = ['active', 'suspended'] as const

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
  if (fields.length === 0 || (!partial && !('name' in body)) || (partial && fields.length === 0)) {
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
  const [organizations, activeOrganizations, suspendedOrganizations, organizationUsers] = await Promise.all([
    Organization.countDocuments().exec(),
    Organization.countDocuments({ $or: [{ status: 'active' }, { status: { $exists: false } }] }).exec(),
    Organization.countDocuments({ status: 'suspended' }).exec(),
    User.countDocuments({ organizationId: { $exists: true, $ne: null } }).exec(),
  ])
  res.json({ organizations, activeOrganizations, suspendedOrganizations, organizationUsers })
}

export async function listOrganizations(req: Request, res: Response): Promise<void> {
  try {
    const allowedParameters = new Set(['search', 'status', 'page', 'limit'])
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
    const filter = {
      ...(status === 'active'
        ? { $or: [{ status: 'active' }, { status: { $exists: false } }] }
        : status
          ? { status }
          : {}),
      ...(search ? { name: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } } : {}),
    }
    const [organizations, total] = await Promise.all([
      Organization.find(filter)
        .select('name organizationId status createdAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      Organization.countDocuments(filter).exec(),
    ])
    res.json({
      organizations: organizations.map((organization) => ({
        ...organization,
        status: organization.status ?? 'active',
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

export async function createOrganization(req: Request, res: Response): Promise<void> {
  try {
    const { name } = parseOrganizationBody(req.body)
    const organization = await Organization.create({ name, organizationId: randomUUID(), status: 'active' })
    res.status(201).json({ organization })
  } catch (error) {
    if (!handleInvalid(error, res)) throw error
  }
}

export async function updateOrganization(req: Request, res: Response): Promise<void> {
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
