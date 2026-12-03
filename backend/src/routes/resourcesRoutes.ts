import { isValidObjectId } from 'mongoose'
import { Router, type Response } from 'express'
import { requireAuth, requireRoles } from '../middleware/authMiddleware.js'
import { requireTenant, type TenantRequest } from '../middleware/tenantMiddleware.js'
import { resourceTypes, type ResourceType } from '../models/UsageRecord.js'
import type { ManagedResourceStatus } from '../models/ManagedResource.js'
import {
  createManagedResource,
  deleteManagedResource,
  listManagedResources,
  updateManagedResource,
  type UpdateManagedResourceInput,
} from '../services/resourceService.js'

const resourcesRoutes = Router()
const statuses: ManagedResourceStatus[] = ['active', 'inactive']
const editableFields = new Set(['name', 'resourceType', 'description', 'status'])

class InvalidResourceRequestError extends Error {}

function requestBody(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new InvalidResourceRequestError('A JSON resource object is required')
  }
  return value as Record<string, unknown>
}

function parseResourceFields(value: unknown, partial = false): UpdateManagedResourceInput {
  const body = requestBody(value)
  const unsupportedField = Object.keys(body).find((key) => !editableFields.has(key))
  if (unsupportedField) {
    throw new InvalidResourceRequestError(`Unsupported resource field: ${unsupportedField}`)
  }
  if (partial && Object.keys(body).length === 0) {
    throw new InvalidResourceRequestError('At least one resource field is required')
  }

  const fields: UpdateManagedResourceInput = {}
  if ('name' in body) {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 120) {
      throw new InvalidResourceRequestError('Name must contain 1 to 120 characters')
    }
    fields.name = body.name.trim()
  } else if (!partial) {
    throw new InvalidResourceRequestError('Name is required')
  }

  if ('resourceType' in body) {
    if (typeof body.resourceType !== 'string' || !resourceTypes.some((type) => type === body.resourceType)) {
      throw new InvalidResourceRequestError(`Resource type must be one of: ${resourceTypes.join(', ')}`)
    }
    fields.resourceType = body.resourceType as ResourceType
  } else if (!partial) {
    throw new InvalidResourceRequestError('Resource type is required')
  }

  if ('description' in body) {
    if (typeof body.description !== 'string' || body.description.length > 500) {
      throw new InvalidResourceRequestError('Description must be 500 characters or fewer')
    }
    fields.description = body.description.trim()
  } else if (!partial) {
    fields.description = ''
  }

  if ('status' in body) {
    if (typeof body.status !== 'string' || !statuses.some((status) => status === body.status)) {
      throw new InvalidResourceRequestError(`Status must be one of: ${statuses.join(', ')}`)
    }
    fields.status = body.status as ManagedResourceStatus
  }

  return fields
}

function sendInvalidRequest(error: unknown, res: Response): boolean {
  if (!(error instanceof InvalidResourceRequestError)) return false
  res.status(400).json({ message: error.message })
  return true
}

resourcesRoutes.use(requireAuth)

resourcesRoutes.get('/', requireRoles('ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId) {
    res.status(503).json({ message: 'Organization database is unavailable' })
    return
  }
  const resources = await listManagedResources(req.tenantConnection, req.auth.organizationId)
  res.json({ resources })
})

resourcesRoutes.post('/', requireRoles('ORG_ADMIN', 'DEVELOPER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId) {
    res.status(503).json({ message: 'Organization database is unavailable' })
    return
  }
  try {
    const fields = parseResourceFields(req.body)
    if (!fields.name || !fields.resourceType) {
      throw new InvalidResourceRequestError('Name and resource type are required')
    }
    const resource = await createManagedResource(req.tenantConnection, {
      organizationId: req.auth.organizationId,
      name: fields.name,
      resourceType: fields.resourceType,
      description: fields.description ?? '',
      ...(fields.status ? { status: fields.status } : {}),
    })
    res.status(201).json({ resource })
  } catch (error) {
    if (sendInvalidRequest(error, res)) return
    throw error
  }
})

resourcesRoutes.patch('/:resourceId', requireRoles('ORG_ADMIN', 'DEVELOPER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId) {
    res.status(503).json({ message: 'Organization database is unavailable' })
    return
  }
  if (typeof req.params.resourceId !== 'string' || !isValidObjectId(req.params.resourceId)) {
    res.status(400).json({ message: 'Resource ID must be valid' })
    return
  }
  try {
    const fields = parseResourceFields(req.body, true)
    const resource = await updateManagedResource(
      req.tenantConnection,
      req.auth.organizationId,
      req.params.resourceId,
      fields,
    )
    if (!resource) {
      res.status(404).json({ message: 'Resource was not found' })
      return
    }
    res.json({ resource })
  } catch (error) {
    if (sendInvalidRequest(error, res)) return
    throw error
  }
})

resourcesRoutes.delete('/:resourceId', requireRoles('ORG_ADMIN', 'DEVELOPER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId) {
    res.status(503).json({ message: 'Organization database is unavailable' })
    return
  }
  if (typeof req.params.resourceId !== 'string' || !isValidObjectId(req.params.resourceId)) {
    res.status(400).json({ message: 'Resource ID must be valid' })
    return
  }
  const resource = await deleteManagedResource(
    req.tenantConnection,
    req.auth.organizationId,
    req.params.resourceId,
  )
  if (!resource) {
    res.status(404).json({ message: 'Resource was not found' })
    return
  }
  res.status(204).end()
})

export default resourcesRoutes
