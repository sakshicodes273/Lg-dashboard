import { isValidObjectId } from 'mongoose'
import { Router, type Response } from 'express'
import { z } from 'zod'
import { requireAuth, requireRoles, type AuthenticatedRequest } from '../middleware/authMiddleware.js'
import { requireTenant, type TenantRequest } from '../middleware/tenantMiddleware.js'
import * as documents from '../services/documentService.js'
import * as documentMerges from '../services/documentMergeService.js'

const documentRoutes = Router()

const contentSchema = z.object({
  type: z.literal('doc'),
  content: z.array(z.record(z.string(), z.unknown())).optional(),
}).passthrough()

const createDocumentSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  content: contentSchema.optional(),
  folderId: z.string().refine(isValidObjectId).optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
}).strict()

const updateDocumentSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  content: contentSchema.optional(),
  folderId: z.union([z.string().refine(isValidObjectId), z.null()]).optional(),
  isStarred: z.boolean().optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
  expectedVersion: z.number().int().positive().optional(),
}).strict().refine((value) => Object.keys(value).length > 0)

const folderSchema = z.object({
  name: z.string().trim().min(1).max(120),
}).strict()

const revisionIdSchema = z.string().refine(isValidObjectId)

const mergePreviewSchema = z.object({
  baseRevisionId: revisionIdSchema,
  userARevisionId: revisionIdSchema,
  userBRevisionId: revisionIdSchema,
}).strict()

const mergeResolutionSchema = z.object({
  conflictId: z.string().trim().min(1),
  choice: z.enum(['userA', 'userB', 'manual']),
  manualValue: z.unknown().optional(),
}).strict().superRefine((value, context) => {
  if (value.choice === 'manual' && value.manualValue === undefined) {
    context.addIssue({ code: 'custom', message: 'Manual resolution value is required' })
  }
})

const mergeResolveSchema = mergePreviewSchema.extend({
  expectedVersion: z.number().int().positive(),
  resolutions: z.array(mergeResolutionSchema),
}).strict()

function sendZodError(error: unknown, res: Response): boolean {
  if (!(error instanceof z.ZodError)) return false
  res.status(400).json({ message: error.issues[0]?.message ?? 'Invalid request' })
  return true
}

function validDocumentId(req: TenantRequest, res: Response): boolean {
  if (typeof req.params.documentId === 'string' && isValidObjectId(req.params.documentId)) return true
  res.status(400).json({ message: 'Document ID must be valid' })
  return false
}

function getDocumentId(req: TenantRequest): string | null {
  return typeof req.params.documentId === 'string' ? req.params.documentId : null
}

function sendMergeError(error: unknown, res: Response): boolean {
  if (!(error instanceof Error)) return false
  if (error.message === 'REVISION_NOT_FOUND') {
    res.status(404).json({ message: 'A source revision was not found for this document' })
    return true
  }
  if (error.message === 'DOCUMENT_NOT_FOUND') {
    res.status(404).json({ message: 'Document was not found' })
    return true
  }
  if (error.message === 'STALE_DOCUMENT_REVISION') {
    res.status(409).json({ message: 'The document changed while the merge was being prepared' })
    return true
  }
  if (error.message === 'MERGE_CONFLICTS_UNRESOLVED') {
    res.status(409).json({ message: 'All unresolved conflicts must be resolved before merging' })
    return true
  }
  if (error.message === 'INVALID_PROSEMIRROR_DOCUMENT') {
    res.status(400).json({ message: 'A revision contains invalid ProseMirror JSON' })
    return true
  }
  if (error.message === 'INVALID_MANUAL_RESOLUTION') {
    res.status(400).json({ message: 'The manual resolution value is invalid' })
    return true
  }
  if (error.message === 'INVALID_RESOLUTION') {
    res.status(400).json({ message: 'A resolution does not match an unresolved conflict' })
    return true
  }
  return false
}

documentRoutes.use(requireAuth)

documentRoutes.get('/', requireRoles('ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId) {
    res.status(503).json({ message: 'Organization database is unavailable' })
    return
  }
  const trash = req.query.trash === 'true'
  const starred = req.query.starred === 'true' ? true : req.query.starred === 'false' ? false : undefined
  const status = req.query.status === 'draft' || req.query.status === 'published' || req.query.status === 'archived'
    ? req.query.status
    : undefined
  const sort = req.query.sort === 'title' || req.query.sort === 'createdAt' || req.query.sort === 'updatedAt'
    ? req.query.sort
    : 'updatedAt'
  const page = Number(req.query.page ?? 1)
  const limit = Number(req.query.limit ?? 20)
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    res.status(400).json({ message: 'Page and limit must be positive integers; limit cannot exceed 100' })
    return
  }
  const result = await documents.listDocuments(req.tenantConnection, req.auth.organizationId, {
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    folderId: typeof req.query.folderId === 'string' ? req.query.folderId : undefined,
    starred,
    status,
    trash,
    sort,
    page,
    limit,
  })
  res.json(result)
})

documentRoutes.post('/', requireRoles('ORG_ADMIN', 'DEVELOPER', 'VIEWER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId || !req.auth.userId) {
    res.status(503).json({ message: 'Organization database is unavailable' })
    return
  }
  try {
    const input = createDocumentSchema.parse(req.body)
    const document = await documents.createDocument(req.tenantConnection, {
      organizationId: req.auth.organizationId,
      ownerId: req.auth.userId,
      title: input.title,
      content: input.content,
      folderId: input.folderId,
      status: input.status,
    })
    res.status(201).json({ document })
  } catch (error) {
    if (sendZodError(error, res)) return
    if (error instanceof Error && error.message === 'FOLDER_NOT_FOUND') {
      res.status(404).json({ message: 'Folder was not found' })
      return
    }
    throw error
  }
})

documentRoutes.get('/folders', requireRoles('ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId) {
    res.status(503).json({ message: 'Organization database is unavailable' })
    return
  }
  res.json({ folders: await documents.listFolders(req.tenantConnection, req.auth.organizationId) })
})

documentRoutes.post('/folders', requireRoles('ORG_ADMIN', 'DEVELOPER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId || !req.auth.userId) {
    res.status(503).json({ message: 'Organization database is unavailable' })
    return
  }
  try {
    const input = folderSchema.parse(req.body)
    const folder = await documents.createFolder(req.tenantConnection, req.auth.organizationId, req.auth.userId, input.name)
    res.status(201).json({ folder })
  } catch (error) {
    if (sendZodError(error, res)) return
    throw error
  }
})

documentRoutes.patch('/folders/:folderId', requireRoles('ORG_ADMIN', 'DEVELOPER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId) {
    res.status(503).json({ message: 'Organization database is unavailable' })
    return
  }
  if (typeof req.params.folderId !== 'string' || !isValidObjectId(req.params.folderId)) {
    res.status(400).json({ message: 'Folder ID must be valid' })
    return
  }
  try {
    const input = folderSchema.parse(req.body)
    const folder = await documents.renameFolder(req.tenantConnection, req.auth.organizationId, req.params.folderId, input.name)
    if (!folder) {
      res.status(404).json({ message: 'Folder was not found' })
      return
    }
    res.json({ folder })
  } catch (error) {
    if (sendZodError(error, res)) return
    throw error
  }
})

documentRoutes.delete('/folders/:folderId', requireRoles('ORG_ADMIN', 'DEVELOPER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId) {
    res.status(503).json({ message: 'Organization database is unavailable' })
    return
  }
  if (typeof req.params.folderId !== 'string' || !isValidObjectId(req.params.folderId)) {
    res.status(400).json({ message: 'Folder ID must be valid' })
    return
  }
  try {
    const folder = await documents.deleteFolder(req.tenantConnection, req.auth.organizationId, req.params.folderId)
    if (!folder) {
      res.status(404).json({ message: 'Folder was not found' })
      return
    }
    res.status(204).end()
  } catch (error) {
    if (error instanceof Error && error.message === 'FOLDER_NOT_EMPTY') {
      res.status(409).json({ message: 'Move or delete the documents in this folder before deleting it' })
      return
    }
    throw error
  }
})

documentRoutes.get('/:documentId/revisions', requireRoles('ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId || !validDocumentId(req, res)) return
  const documentId = getDocumentId(req)
  if (!documentId) return
  const document = await documents.getDocument(req.tenantConnection, req.auth.organizationId, documentId)
  if (!document) {
    res.status(404).json({ message: 'Document was not found' })
    return
  }
  const revisions = await documentMerges.getDocumentRevisionHistory(
    req.tenantConnection,
    req.auth.organizationId,
    documentId,
  )
  res.json({ revisions })
})

documentRoutes.get('/:documentId/conflicts', requireRoles('ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId || !validDocumentId(req, res)) return
  const documentId = getDocumentId(req)
  if (!documentId) return
  try {
    const input = mergePreviewSchema.parse(req.query)
    const result = await documentMerges.previewDocumentMerge(
      req.tenantConnection,
      req.auth.organizationId,
      documentId,
      input,
    )
    res.json(result)
  } catch (error) {
    if (sendZodError(error, res)) return
    if (sendMergeError(error, res)) return
    throw error
  }
})

documentRoutes.post('/:documentId/merge/preview', requireRoles('ORG_ADMIN', 'DEVELOPER', 'VIEWER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId || !validDocumentId(req, res)) return
  const documentId = getDocumentId(req)
  if (!documentId) return
  try {
    const input = mergePreviewSchema.parse(req.body)
    const result = await documentMerges.previewDocumentMerge(
      req.tenantConnection,
      req.auth.organizationId,
      documentId,
      input,
    )
    res.json(result)
  } catch (error) {
    if (sendZodError(error, res)) return
    if (sendMergeError(error, res)) return
    throw error
  }
})

documentRoutes.post('/:documentId/merge/resolve', requireRoles('ORG_ADMIN', 'DEVELOPER', 'VIEWER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId || !req.auth.userId || !validDocumentId(req, res)) return
  const documentId = getDocumentId(req)
  if (!documentId) return
  try {
    const input = mergeResolveSchema.parse(req.body)
    const result = await documentMerges.resolveDocumentMerge(
      req.tenantConnection,
      req.auth.organizationId,
      documentId,
      req.auth.userId,
      input,
    )
    res.status(201).json(result)
  } catch (error) {
    if (sendZodError(error, res)) return
    if (sendMergeError(error, res)) return
    throw error
  }
})

documentRoutes.get('/:documentId', requireRoles('ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId || !validDocumentId(req, res)) return
  const documentId = getDocumentId(req)
  if (!documentId) return
  const document = await documents.getDocument(req.tenantConnection, req.auth.organizationId, documentId)
  if (!document) {
    res.status(404).json({ message: 'Document was not found' })
    return
  }
  res.json({ document })
})

documentRoutes.patch('/:documentId', requireRoles('ORG_ADMIN', 'DEVELOPER', 'VIEWER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId || !validDocumentId(req, res)) return
  const documentId = getDocumentId(req)
  if (!documentId) return
  try {
    const input = updateDocumentSchema.parse(req.body)
    const document = await documents.updateDocument(
      req.tenantConnection,
      req.auth.organizationId,
      documentId,
      input,
      req.auth.userId,
    )
    if (!document) {
      res.status(404).json({ message: 'Document was not found' })
      return
    }
    res.json({ document })
  } catch (error) {
    if (sendZodError(error, res)) return
    if (error instanceof Error && error.message === 'FOLDER_NOT_FOUND') {
      res.status(404).json({ message: 'Folder was not found' })
      return
    }
    if (error instanceof Error && error.message === 'DOCUMENT_VERSION_CONFLICT') {
      res.status(409).json({ message: 'Document changed since this edit started', currentVersion: (error as Error & { currentVersion: number }).currentVersion })
      return
    }
    throw error
  }
})

documentRoutes.post('/:documentId/restore', requireRoles('ORG_ADMIN', 'DEVELOPER', 'VIEWER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId || !validDocumentId(req, res)) return
  const documentId = getDocumentId(req)
  if (!documentId) return
  const document = await documents.restoreDocument(req.tenantConnection, req.auth.organizationId, documentId)
  if (!document) {
    res.status(404).json({ message: 'Deleted document was not found' })
    return
  }
  res.json({ document })
})

documentRoutes.delete('/:documentId', requireRoles('ORG_ADMIN', 'DEVELOPER', 'VIEWER'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId || !validDocumentId(req, res)) return
  const documentId = getDocumentId(req)
  if (!documentId) return
  const document = await documents.softDeleteDocument(req.tenantConnection, req.auth.organizationId, documentId)
  if (!document) {
    res.status(404).json({ message: 'Document was not found' })
    return
  }
  res.status(204).end()
})

documentRoutes.delete('/:documentId/permanent', requireRoles('ORG_ADMIN'), requireTenant, async (req: TenantRequest, res) => {
  if (!req.tenantConnection || !req.auth?.organizationId || !validDocumentId(req, res)) return
  const documentId = getDocumentId(req)
  if (!documentId) return
  const document = await documents.permanentlyDeleteDocument(req.tenantConnection, req.auth.organizationId, documentId)
  if (!document) {
    res.status(404).json({ message: 'Deleted document was not found' })
    return
  }
  res.status(204).end()
})

export default documentRoutes
