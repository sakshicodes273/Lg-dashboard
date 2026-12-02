import { model, Schema } from 'mongoose'

export interface OrganizationRecord {
  name: string
  organizationId: string
  status: 'active' | 'suspended'
  createdAt: Date
}

const organizationSchema = new Schema<OrganizationRecord>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    organizationId: { type: String, required: true, unique: true, index: true },
    status: { type: String, enum: ['active', 'suspended'], default: 'active', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

export const Organization = model<OrganizationRecord>('Organization', organizationSchema)