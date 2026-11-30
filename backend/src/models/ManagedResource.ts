import { Schema, type Connection, type HydratedDocument, type Model } from 'mongoose'
import { resourceTypes, type ResourceType } from './UsageRecord.js'

export type ManagedResourceStatus = 'active' | 'inactive'

export interface ManagedResourceRecord {
  organizationId: string
  name: string
  resourceType: ResourceType
  description: string
  status: ManagedResourceStatus
  createdAt: Date
  updatedAt: Date
}

export type ManagedResourceDocument = HydratedDocument<ManagedResourceRecord>

const managedResourceSchema = new Schema<ManagedResourceRecord>(
  {
    organizationId: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    resourceType: { type: String, enum: resourceTypes, required: true },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', required: true },
  },
  { timestamps: true },
)

managedResourceSchema.index({ organizationId: 1, createdAt: -1 })

export function getManagedResourceModel(connection: Connection): Model<ManagedResourceRecord> {
  return connection.models.ManagedResource
    ? connection.model<ManagedResourceRecord>('ManagedResource')
    : connection.model<ManagedResourceRecord>('ManagedResource', managedResourceSchema)
}
