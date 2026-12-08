import { model, Schema } from 'mongoose'
import type { UserRole } from './User.js'

export type AdminActionType =
  | 'role_updated'
  | 'account_activated'
  | 'account_deactivated'
  | 'role_permissions_updated'
  | 'platform_settings_updated'
  | 'login_succeeded'
  | 'login_failed'
  | 'user_created'
  | 'user_invited'
  | 'user_removed'
  | 'invitation_revoked'
  | 'organization_created'
  | 'organization_updated'
  | 'billing_transaction_created'

export interface AdminActionRecord {
  actorUserId?: string
  actorRole?: UserRole | 'UNKNOWN'
  targetUserId?: string
  organizationId?: string
  affectedRole?: string
  action: AdminActionType
  module?: string
  resourceId?: string
  status?: 'success' | 'failure'
  metadata?: Record<string, unknown>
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
    actorUserId: { type: String, index: true },
    actorRole: { type: String },
    targetUserId: { type: String, index: true },
    organizationId: { type: String, index: true },
    affectedRole: { type: String },
    action: { type: String, required: true },
    module: { type: String, index: true },
    resourceId: { type: String },
    status: { type: String, enum: ['success', 'failure'], default: 'success', index: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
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
adminActionSchema.index({ organizationId: 1, createdAt: -1 })
adminActionSchema.index({ createdAt: -1 })

export const AdminAction = model<AdminActionRecord>('AdminAction', adminActionSchema, 'adminactions')
export const AuditLog = AdminAction
