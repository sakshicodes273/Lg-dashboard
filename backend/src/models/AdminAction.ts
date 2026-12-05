import { model, Schema } from 'mongoose'

export type AdminActionType = 'role_updated' | 'account_activated' | 'account_deactivated'

export interface AdminActionRecord {
  actorUserId: string
  targetUserId: string
  organizationId?: string
  action: AdminActionType
  previousRole?: string
  newRole?: string
  createdAt?: Date
}

const adminActionSchema = new Schema<AdminActionRecord>(
  {
    actorUserId: { type: String, required: true, index: true },
    targetUserId: { type: String, required: true, index: true },
    organizationId: { type: String, index: true },
    action: { type: String, enum: ['role_updated', 'account_activated', 'account_deactivated'], required: true },
    previousRole: { type: String },
    newRole: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

adminActionSchema.index({ targetUserId: 1, createdAt: -1 })

export const AdminAction = model<AdminActionRecord>('AdminAction', adminActionSchema)
