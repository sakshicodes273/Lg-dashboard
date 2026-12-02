import type { Response } from 'express'
import type { TenantRequest } from '../middleware/tenantMiddleware.js'
import { Organization } from '../models/Organization.js'

export async function getOrganizationSettings(req: TenantRequest, res: Response): Promise<void> {
  const organizationId = req.auth?.organizationId
  if (!organizationId) {
    res.status(403).json({ message: 'Organization membership is required' })
    return
  }
  const organization = await Organization.findOne({ organizationId })
    .select('name organizationId status')
    .lean()
    .exec()
  if (!organization) {
    res.status(404).json({ message: 'Organization was not found' })
    return
  }
  res.json({
    organization: {
      name: organization.name,
      organizationId: organization.organizationId,
      status: organization.status ?? 'active',
    },
  })
}

export async function updateOrganizationSettings(req: TenantRequest, res: Response): Promise<void> {
  const organizationId = req.auth?.organizationId
  if (!organizationId) {
    res.status(403).json({ message: 'Organization membership is required' })
    return
  }
  const body: unknown = req.body
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    res.status(400).json({ message: 'A JSON organization settings object is required' })
    return
  }
  const input = body as Record<string, unknown>
  if (Object.keys(input).some((field) => field !== 'name')) {
    res.status(400).json({ message: 'Only the organization name can be changed here' })
    return
  }
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (name.length < 2 || name.length > 120) {
    res.status(400).json({ message: 'Organization name must be between 2 and 120 characters' })
    return
  }

  const organization = await Organization.findOneAndUpdate(
    { organizationId },
    { $set: { name } },
    { new: true, runValidators: true },
  ).select('name organizationId status').lean().exec()
  if (!organization) {
    res.status(404).json({ message: 'Organization was not found' })
    return
  }
  res.json({
    organization: {
      name: organization.name,
      organizationId: organization.organizationId,
      status: organization.status ?? 'active',
    },
  })
}
