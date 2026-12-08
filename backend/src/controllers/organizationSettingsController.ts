import type { Response } from 'express'
import type { TenantRequest } from '../middleware/tenantMiddleware.js'
import { indiaStatesAndUnionTerritories } from '../constants/indiaStates.js'
import { Organization } from '../models/Organization.js'
import { recordAuditEvent } from '../services/auditLogService.js'

const optionalProfileFieldLimits = {
  legalName: 120,
  address: 300,
  city: 100,
  stateUt: 100,
  pinCode: 6,
  gstin: 15,
  pan: 10,
  contactPhone: 32,
} as const

const indianPinCodePattern = /^[1-9]\d{5}$/
const gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
const panPattern = /^[A-Z]{5}[0-9]{4}[A-Z]$/
const indiaStateSet = new Set<string>(indiaStatesAndUnionTerritories)

function organizationProfile(organization: {
  name: string
  organizationId: string
  status?: 'active' | 'suspended'
  legalName?: string
  address?: string
  city?: string
  stateUt?: string
  pinCode?: string
  gstin?: string
  pan?: string
  contactPhone?: string
}) {
  return {
    name: organization.name,
    organizationId: organization.organizationId,
    status: organization.status ?? 'active',
    ...(organization.legalName ? { legalName: organization.legalName } : {}),
    ...(organization.address ? { address: organization.address } : {}),
    ...(organization.city ? { city: organization.city } : {}),
    ...(organization.stateUt ? { stateUt: organization.stateUt } : {}),
    ...(organization.pinCode ? { pinCode: organization.pinCode } : {}),
    ...(organization.gstin ? { gstin: organization.gstin } : {}),
    ...(organization.pan ? { pan: organization.pan } : {}),
    ...(organization.contactPhone ? { contactPhone: organization.contactPhone } : {}),
  }
}

export async function getOrganizationSettings(req: TenantRequest, res: Response): Promise<void> {
  const organizationId = req.auth?.organizationId
  if (!organizationId) {
    res.status(403).json({ message: 'Organization membership is required' })
    return
  }
  const organization = await Organization.findOne({ organizationId })
    .select('name organizationId status legalName address city stateUt pinCode gstin pan contactPhone')
    .lean()
    .exec()
  if (!organization) {
    res.status(404).json({ message: 'Organization was not found' })
    return
  }
  res.json({ organization: organizationProfile(organization) })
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
  const allowedFields = new Set(['name', ...Object.keys(optionalProfileFieldLimits)])
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    res.status(400).json({ message: 'Only organization profile fields can be changed here' })
    return
  }
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (name.length < 2 || name.length > 120) {
    res.status(400).json({ message: 'Organization name must be between 2 and 120 characters' })
    return
  }

  const fieldsToSet: Record<string, string> = { name }
  const fieldsToUnset: Record<string, 1> = {}
  for (const [field, maxLength] of Object.entries(optionalProfileFieldLimits)) {
    if (!(field in input)) continue
    const rawValue = input[field]
    if (typeof rawValue !== 'string') {
      res.status(400).json({ message: `${field} must be a string` })
      return
    }

    let value = rawValue.trim()
    if (!value) {
      fieldsToUnset[field] = 1
      continue
    }
    if (value.length > maxLength) {
      res.status(400).json({ message: `${field} must be ${maxLength} characters or fewer` })
      return
    }
    if (field === 'stateUt' && !indiaStateSet.has(value)) {
      res.status(400).json({ message: 'Choose a valid Indian state or union territory' })
      return
    }
    if (field === 'pinCode' && !indianPinCodePattern.test(value)) {
      res.status(400).json({ message: 'PIN code must be a valid six-digit Indian PIN code' })
      return
    }
    if (field === 'gstin') {
      value = value.toUpperCase()
      if (!gstinPattern.test(value)) {
        res.status(400).json({ message: 'GSTIN format is invalid' })
        return
      }
    }
    if (field === 'pan') {
      value = value.toUpperCase()
      if (!panPattern.test(value)) {
        res.status(400).json({ message: 'PAN format is invalid' })
        return
      }
    }
    fieldsToSet[field] = value
  }

  const update: Record<string, unknown> = { $set: fieldsToSet }
  if (Object.keys(fieldsToUnset).length > 0) update.$unset = fieldsToUnset
  const organization = await Organization.findOneAndUpdate(
    { organizationId },
    update,
    { new: true, runValidators: true },
  ).select('name organizationId status legalName address city stateUt pinCode gstin pan contactPhone').lean().exec()
  if (!organization) {
    res.status(404).json({ message: 'Organization was not found' })
    return
  }
  await recordAuditEvent({
    actorUserId: req.auth?.userId,
    actorRole: req.auth?.role,
    organizationId,
    action: 'organization_updated',
    module: 'organization_settings',
    resourceId: organizationId,
    metadata: { changedFields: Object.keys(input) },
  })
  res.json({ organization: organizationProfile(organization) })
}
