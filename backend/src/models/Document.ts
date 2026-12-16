import { Schema, type Connection, type HydratedDocument, type Model } from 'mongoose'

export type DocumentStatus = 'draft' | 'published' | 'archived'

export interface DocumentRecord {
  organizationId: string
  ownerId: string
  title: string
  content: Record<string, unknown>
  contentFormat: 'prosemirror'
  folderId?: string
  isStarred: boolean
  isDeleted: boolean
  deletedAt?: Date
  status: DocumentStatus
  version: number
  createdAt: Date
  updatedAt: Date
}

export type DocumentDocument = HydratedDocument<DocumentRecord>

const documentSchema = new Schema<DocumentRecord>(
  {
    organizationId: { type: String, required: true, index: true },
    ownerId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160, default: 'Untitled document' },
    content: { type: Schema.Types.Mixed, default: { type: 'doc', content: [] } },
    contentFormat: { type: String, enum: ['prosemirror'], default: 'prosemirror', required: true },
    folderId: { type: String, default: undefined },
    isStarred: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: undefined },
    status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft', required: true },
    version: { type: Number, default: 1, min: 1 },
  },
  { timestamps: true },
)

documentSchema.index({ organizationId: 1, isDeleted: 1, updatedAt: -1 })
documentSchema.index({ organizationId: 1, folderId: 1, isDeleted: 1 })
documentSchema.index({ organizationId: 1, isStarred: 1, isDeleted: 1 })
documentSchema.index({ title: 'text' })

export function getDocumentModel(connection: Connection): Model<DocumentRecord> {
  return connection.models.Document
    ? connection.model<DocumentRecord>('Document')
    : connection.model<DocumentRecord>('Document', documentSchema)
}
