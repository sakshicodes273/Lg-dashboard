import { model, Schema } from 'mongoose'

export const userRoles = ['SUPER_ADMIN', 'ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'] as const
export type UserRole = typeof userRoles[number]
export type LegacyUserRole = 'owner' | 'admin' | 'member'
export type StoredUserRole = UserRole | LegacyUserRole

export interface UserRecord {
  name: string
  email: string
  password: string
  organizationId?: string
  role: StoredUserRole
  isActive?: boolean
  isDemoData?: boolean
  createdAt?: Date
  updatedAt?: Date
}

export function normalizeUserRole(role: string): UserRole | null {
  if (role === 'owner' || role === 'admin') return 'ORG_ADMIN'
  if (role === 'member') return 'DEVELOPER'
  return userRoles.find((userRole) => userRole === role) ?? null
}

const userSchema = new Schema<UserRecord>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    password: { type: String, required: true, select: false },
    organizationId: {
      type: String,
      required: function (this: UserRecord) {
        return this.role !== 'SUPER_ADMIN'
      },
      index: true,
    },
    role: {
      type: String,
      enum: [...userRoles, 'owner', 'admin', 'member'],
      default: 'ORG_ADMIN',
      required: true,
    },
    isActive: { type: Boolean, default: true, required: true },
    isDemoData: { type: Boolean, default: false, select: false },
  },
  { timestamps: true },
)

export const User = model<UserRecord>('User', userSchema)