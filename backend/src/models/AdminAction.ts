import { model, Schema } from 'mongoose'

export type AdminActionType = 'role_updated' | 'account_activated' | 'account_deactivated' | 'role_permissions_updated' | 'platform_settings_updated'

export interface AdminActionRecord {
  actorUserId: string
  targetUserId?: string
  organizationId?: string
  affectedRole?: string
  action: AdminActionType
  previousRole?: string
  newRole?: string
  previousPermissions?: string[]
  newPermissions?: string[]
  affectedSettingsCategory?: 'general' | 'security' | 'notifications' | 'billing' | 'system'
  changedSettingsFields?: string[]
  createdAt?: Date
}

const adminActionSchema = new Schema<AdminActionRecord>(
  {
    actorUserId: { type: String, required: true, index: true },
    targetUserId: { type: String, index: true },
    organizationId: { type: String, index: true },
    affectedRole: { type: String },
    action: { type: String, enum: ['role_updated', 'account_activated', 'account_deactivated', 'role_permissions_updated'], required: true },
    previousRole: { type: String },
    newRole: { type: String },
    previousPermissions: [{ type: String }],
    newPermissions: [{ type: String }],
    affectedSettingsCategory: { type: String, enum: ['general', 'security', 'notifications', 'billing', 'system'] },
    changedSettingsFields: [{ type: String }],
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

adminActionSchema.index({ targetUserId: 1, createdAt: -1 })

export const AdminAction = model<AdminActionRecord>('AdminAction', adminActionSchema)
