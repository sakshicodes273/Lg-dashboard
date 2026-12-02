import { model, Schema } from 'mongoose'
import type { UserRole } from './User.js'

export type OrganizationInvitationRole = Exclude<UserRole, 'SUPER_ADMIN'>
export type OrganizationInvitationStatus = 'pending' | 'accepted' | 'revoked'

export interface OrganizationInvitationRecord {
  email: string
  organizationId: string
  role: OrganizationInvitationRole
  tokenHash: string
  invitedBy: string
  status: OrganizationInvitationStatus
  expiresAt: Date
  acceptedAt?: Date
  isDemoData?: boolean
  createdAt?: Date
  updatedAt?: Date
}

const organizationInvitationSchema = new Schema<OrganizationInvitationRecord>(
  {
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    organizationId: { type: String, required: true, index: true },
    role: { type: String, enum: ['ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'], required: true },
    tokenHash: { type: String, required: true, select: false },
    invitedBy: { type: String, required: true },
    status: { type: String, enum: ['pending', 'accepted', 'revoked'], default: 'pending', required: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date },
    isDemoData: { type: Boolean, default: false, select: false },
  },
  { timestamps: true },
)

organizationInvitationSchema.index({ organizationId: 1, createdAt: -1 })
organizationInvitationSchema.index({ tokenHash: 1 }, { unique: true })

export const OrganizationInvitation = model<OrganizationInvitationRecord>(
  'OrganizationInvitation',
  organizationInvitationSchema,
)
