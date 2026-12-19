import { isValidObjectId, type ClientSession, type Connection } from 'mongoose'
import { getDocumentRevisionModel, type DocumentRevisionKind } from '../models/DocumentRevision.js'

export interface CreateDocumentRevisionInput {
  documentId: string
  organizationId: string
  revisionNumber: number
  content: Record<string, unknown>
  kind: DocumentRevisionKind
  createdBy: string
  baseRevisionId?: string
  sourceRevisionIds?: string[]
  mergeParticipants?: string[]
}

export async function createDocumentRevision(
  connection: Connection,
  input: CreateDocumentRevisionInput,
  session?: ClientSession,
) {
  const record = {
    ...input,
    sourceRevisionIds: input.sourceRevisionIds ?? [],
    mergeParticipants: input.mergeParticipants ?? [],
  }
  if (session) {
    const created = await getDocumentRevisionModel(connection).create([record], { session })
    return created[0]
  }
  return getDocumentRevisionModel(connection).create(record)
}

export async function getDocumentRevision(
  connection: Connection,
  organizationId: string,
  documentId: string,
  revisionId: string,
) {
  if (!isValidObjectId(revisionId)) return null
  return getDocumentRevisionModel(connection).findOne({
    _id: revisionId,
    documentId,
    organizationId,
  }).exec()
}

export async function getDocumentRevisionByNumber(
  connection: Connection,
  organizationId: string,
  documentId: string,
  revisionNumber: number,
) {
  return getDocumentRevisionModel(connection).findOne({
    documentId,
    organizationId,
    revisionNumber,
  }).exec()
}

export async function listDocumentRevisions(connection: Connection, organizationId: string, documentId: string) {
  return getDocumentRevisionModel(connection).find({
    documentId,
    organizationId,
  }).sort({ revisionNumber: -1 }).exec()
}
