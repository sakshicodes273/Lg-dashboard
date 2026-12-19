import { Schema, type Connection, type HydratedDocument, type Model } from 'mongoose'

export type DocumentRevisionKind = 'snapshot' | 'merge'

export interface DocumentRevisionRecord {
  documentId: string
  organizationId: string
  revisionNumber: number
  content: Record<string, unknown>
  kind: DocumentRevisionKind
  createdBy: string
  baseRevisionId?: string
  sourceRevisionIds: string[]
  mergeParticipants: string[]
  createdAt: Date
  updatedAt: Date
}

export type DocumentRevisionDocument = HydratedDocument<DocumentRevisionRecord>

const documentRevisionSchema = new Schema<DocumentRevisionRecord>(
  {
    documentId: { type: String, required: true, index: true, immutable: true },
    organizationId: { type: String, required: true, index: true, immutable: true },
    revisionNumber: { type: Number, required: true, min: 1, immutable: true },
    content: { type: Schema.Types.Mixed, required: true, immutable: true },
    kind: { type: String, enum: ['snapshot', 'merge'], required: true, immutable: true },
    createdBy: { type: String, required: true, immutable: true },
    baseRevisionId: { type: String, immutable: true },
    sourceRevisionIds: { type: [String], default: [], immutable: true },
    mergeParticipants: { type: [String], default: [], immutable: true },
  },
  { timestamps: true },
)

documentRevisionSchema.index({ documentId: 1, revisionNumber: 1 }, { unique: true })
documentRevisionSchema.index({ documentId: 1, createdAt: -1 })

export function getDocumentRevisionModel(connection: Connection): Model<DocumentRevisionRecord> {
  return connection.models.DocumentRevision
    ? connection.model<DocumentRevisionRecord>('DocumentRevision')
    : connection.model<DocumentRevisionRecord>('DocumentRevision', documentRevisionSchema)
}
