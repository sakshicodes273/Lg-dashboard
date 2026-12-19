import { type Connection } from 'mongoose'
import { getDocumentModel } from '../models/Document.js'
import { getDocument } from './documentService.js'
import {
  createDocumentRevision,
  getDocumentRevision,
  listDocumentRevisions,
} from './documentRevisionService.js'
import { mergeDocuments, previewMerge, type MergeResolution } from './mergeService.js'

export interface DocumentMergeInput {
  baseRevisionId: string
  userARevisionId: string
  userBRevisionId: string
}

export interface ResolveDocumentMergeInput extends DocumentMergeInput {
  expectedVersion: number
  resolutions: MergeResolution[]
}

async function loadMergeRevisions(
  connection: Connection,
  organizationId: string,
  documentId: string,
  input: DocumentMergeInput,
) {
  const [baseRevision, userARevision, userBRevision] = await Promise.all([
    getDocumentRevision(connection, organizationId, documentId, input.baseRevisionId),
    getDocumentRevision(connection, organizationId, documentId, input.userARevisionId),
    getDocumentRevision(connection, organizationId, documentId, input.userBRevisionId),
  ])
  if (!baseRevision || !userARevision || !userBRevision) throw new Error('REVISION_NOT_FOUND')
  return { baseRevision, userARevision, userBRevision }
}

export async function previewDocumentMerge(
  connection: Connection,
  organizationId: string,
  documentId: string,
  input: DocumentMergeInput,
) {
  const document = await getDocument(connection, organizationId, documentId)
  if (!document) throw new Error('DOCUMENT_NOT_FOUND')
  const revisions = await loadMergeRevisions(connection, organizationId, documentId, input)
  return {
    documentName: document.title,
    currentVersion: document.version,
    preview: previewMerge(
      revisions.baseRevision.content,
      revisions.userARevision.content,
      revisions.userBRevision.content,
    ),
  }
}

export async function resolveDocumentMerge(
  connection: Connection,
  organizationId: string,
  documentId: string,
  userId: string,
  input: ResolveDocumentMergeInput,
) {
  const document = await getDocument(connection, organizationId, documentId)
  if (!document) throw new Error('DOCUMENT_NOT_FOUND')
  if (document.version !== input.expectedVersion) throw new Error('STALE_DOCUMENT_REVISION')

  const revisions = await loadMergeRevisions(connection, organizationId, documentId, input)
  const merge = mergeDocuments(
    revisions.baseRevision.content,
    revisions.userARevision.content,
    revisions.userBRevision.content,
    input.resolutions,
  )

  const mergeParticipants = [
    revisions.baseRevision.createdBy,
    revisions.userARevision.createdBy,
    revisions.userBRevision.createdBy,
    userId,
  ].filter((value, index, values) => values.indexOf(value) === index)

  const revisionNumber = input.expectedVersion + 1
  let savedDocument
  let savedRevision
  await connection.transaction(async (session) => {
    savedRevision = await createDocumentRevision(connection, {
      documentId,
      organizationId,
      revisionNumber,
      content: merge.document,
      kind: 'merge',
      createdBy: userId,
      baseRevisionId: input.baseRevisionId,
      sourceRevisionIds: [input.userARevisionId, input.userBRevisionId],
      mergeParticipants,
    }, session)
    savedDocument = await getDocumentModel(connection).findOneAndUpdate(
      { _id: documentId, organizationId, version: input.expectedVersion },
      {
        $set: {
          content: merge.document,
          version: revisionNumber,
        },
      },
      { new: true, runValidators: true, session },
    ).exec()
    if (!savedDocument) throw new Error('STALE_DOCUMENT_REVISION')
  })

  return {
    document: savedDocument,
    revision: savedRevision,
    conflicts: merge.conflicts,
  }
}

export async function getDocumentRevisionHistory(
  connection: Connection,
  organizationId: string,
  documentId: string,
) {
  return listDocumentRevisions(connection, organizationId, documentId)
}
