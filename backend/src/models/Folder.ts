import { Schema, type Connection, type HydratedDocument, type Model } from 'mongoose'

export interface FolderRecord {
  organizationId: string
  ownerId: string
  name: string
  createdAt: Date
  updatedAt: Date
}

export type FolderDocument = HydratedDocument<FolderRecord>

const folderSchema = new Schema<FolderRecord>(
  {
    organizationId: { type: String, required: true, index: true },
    ownerId: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
  },
  { timestamps: true },
)

folderSchema.index({ organizationId: 1, name: 1 }, { unique: true })

export function getFolderModel(connection: Connection): Model<FolderRecord> {
  return connection.models.Folder
    ? connection.model<FolderRecord>('Folder')
    : connection.model<FolderRecord>('Folder', folderSchema)
}
