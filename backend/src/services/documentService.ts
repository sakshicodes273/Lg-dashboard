import { isValidObjectId, type Connection } from 'mongoose'
import { getDocumentModel, type DocumentRecord, type DocumentStatus } from '../models/Document.js'
import { getFolderModel } from '../models/Folder.js'
import { createDocumentRevision, getDocumentRevisionByNumber } from './documentRevisionService.js'
import { ensureStableNodeIds } from './stableNodeIdService.js'

export interface CreateDocumentInput {
  organizationId: string
  ownerId: string
  title?: string
  content?: Record<string, unknown>
  folderId?: string
  status?: DocumentStatus
}

export interface UpdateDocumentInput {
  title?: string
  content?: Record<string, unknown>
  folderId?: string | null
  isStarred?: boolean
  status?: DocumentStatus
  expectedVersion?: number
}

export interface DocumentListOptions {
  search?: string
  folderId?: string
  starred?: boolean
  status?: DocumentStatus
  trash?: boolean
  sort?: 'title' | 'createdAt' | 'updatedAt'
  page?: number
  limit?: number
}

export async function listDocuments(connection: Connection, organizationId: string, options: DocumentListOptions) {
  const Document = getDocumentModel(connection)
  const filter: Record<string, unknown> = {
    organizationId,
    isDeleted: options.trash === true,
  }
  if (options.search) filter.title = { $regex: options.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' }
  if (options.folderId) filter.folderId = options.folderId
  if (options.starred !== undefined) filter.isStarred = options.starred
  if (options.status) filter.status = options.status

  const page = Math.max(1, options.page ?? 1)
  const limit = Math.min(100, Math.max(1, options.limit ?? 20))
  const sortField = options.sort ?? 'updatedAt'
  const sort: Record<string, 1 | -1> = sortField === 'title'
    ? { title: 1, _id: 1 }
    : { [sortField]: -1, _id: 1 }
  const [documents, total] = await Promise.all([
    Document.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).exec(),
    Document.countDocuments(filter).exec(),
  ])
  return { documents, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }
}

export async function createDocument(connection: Connection, input: CreateDocumentInput) {
  if (input.folderId) {
    const folder = await getFolderModel(connection).findOne({
      _id: input.folderId,
      organizationId: input.organizationId,
    }).lean().exec()
    if (!folder) throw new Error('FOLDER_NOT_FOUND')
  }
  const content = ensureStableNodeIds(input.content ?? { type: 'doc', content: [] })
  const document = await getDocumentModel(connection).create({
    ...input,
    content,
    contentFormat: 'prosemirror',
  })
  await createDocumentRevision(connection, {
    documentId: String(document._id),
    organizationId: input.organizationId,
    revisionNumber: 1,
    content,
    kind: 'snapshot',
    createdBy: input.ownerId,
  })
  return document
}

export async function getDocument(connection: Connection, organizationId: string, documentId: string) {
  return getDocumentModel(connection).findOne({
    _id: documentId,
    organizationId,
  }).exec()
}

export async function updateDocument(
  connection: Connection,
  organizationId: string,
  documentId: string,
  input: UpdateDocumentInput,
  updatedBy: string,
) {
  const Document = getDocumentModel(connection)
  const current = await Document.findOne({ _id: documentId, organizationId, isDeleted: false }).exec()
  if (!current) return null
  if (input.expectedVersion !== undefined && input.expectedVersion !== current.version) {
    const conflict = new Error('DOCUMENT_VERSION_CONFLICT') as Error & { currentVersion: number }
    conflict.currentVersion = current.version
    throw conflict
  }
  if (input.folderId !== undefined && input.folderId !== null) {
    const folder = await getFolderModel(connection).findOne({
      _id: input.folderId,
      organizationId,
    }).lean().exec()
    if (!folder) throw new Error('FOLDER_NOT_FOUND')
  }

  const update: Record<string, unknown> = {}
  for (const key of ['title', 'content', 'folderId', 'isStarred', 'status'] as const) {
    if (input[key] !== undefined) {
      update[key] = key === 'content'
        ? ensureStableNodeIds(input.content ?? { type: 'doc', content: [] })
        : input[key] === null ? undefined : input[key]
    }
  }
  if (input.title !== undefined || input.content !== undefined || input.status !== undefined) {
    update.version = current.version + 1
  }
  const updated = await Document.findOneAndUpdate(
    { _id: documentId, organizationId, isDeleted: false, version: current.version },
    { $set: update },
    { new: true, runValidators: true },
  ).exec()
  if (!updated) {
    const latest = await Document.findOne({ _id: documentId, organizationId, isDeleted: false }).exec()
    const conflict = new Error('DOCUMENT_VERSION_CONFLICT') as Error & { currentVersion: number }
    conflict.currentVersion = latest?.version ?? current.version
    throw conflict
  }

  const sourceRevision = await getDocumentRevisionByNumber(connection, organizationId, documentId, current.version)
  await createDocumentRevision(connection, {
    documentId,
    organizationId,
    revisionNumber: updated.version,
    content: updated.content as Record<string, unknown>,
    kind: 'snapshot',
    createdBy: updatedBy,
    sourceRevisionIds: sourceRevision ? [String(sourceRevision._id)] : [],
  })
  return updated
}

export async function softDeleteDocument(connection: Connection, organizationId: string, documentId: string) {
  return getDocumentModel(connection).findOneAndUpdate(
    { _id: documentId, organizationId, isDeleted: false },
    { $set: { isDeleted: true, deletedAt: new Date() } },
    { new: true },
  ).exec()
}

export async function restoreDocument(connection: Connection, organizationId: string, documentId: string) {
  return getDocumentModel(connection).findOneAndUpdate(
    { _id: documentId, organizationId, isDeleted: true },
    { $set: { isDeleted: false, deletedAt: undefined } },
    { new: true },
  ).exec()
}

export async function permanentlyDeleteDocument(connection: Connection, organizationId: string, documentId: string) {
  return getDocumentModel(connection).findOneAndDelete({
    _id: documentId,
    organizationId,
    isDeleted: true,
  }).exec()
}

export async function listFolders(connection: Connection, organizationId: string) {
  return getFolderModel(connection).find({ organizationId }).sort({ name: 1 }).exec()
}

export async function createFolder(connection: Connection, organizationId: string, ownerId: string, name: string) {
  return getFolderModel(connection).create({ organizationId, ownerId, name })
}

export async function renameFolder(connection: Connection, organizationId: string, folderId: string, name: string) {
  return getFolderModel(connection).findOneAndUpdate(
    { _id: folderId, organizationId },
    { $set: { name } },
    { new: true, runValidators: true },
  ).exec()
}

export async function deleteFolder(connection: Connection, organizationId: string, folderId: string) {
  if (!isValidObjectId(folderId)) return null
  const documentCount = await getDocumentModel(connection).countDocuments({
    organizationId,
    folderId,
    isDeleted: false,
  }).exec()
  if (documentCount > 0) throw new Error('FOLDER_NOT_EMPTY')
  return getFolderModel(connection).findOneAndDelete({ _id: folderId, organizationId }).exec()
}
