import { model, Schema } from 'mongoose'
import { permissionDefinitions, type PermissionKey } from '../constants/permissions.js'
import type { UserRole } from './User.js'

export interface RolePermissionRecord {
  role: UserRole
  permissions: PermissionKey[]
  updatedBy: string
  createdAt?: Date
  updatedAt?: Date
}

const rolePermissionSchema = new Schema<RolePermissionRecord>(
  {
    role: {
      type: String,
      enum: ['SUPER_ADMIN', 'ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER'],
      required: true,
      unique: true,
    },
    permissions: {
      type: [{ type: String, enum: permissionDefinitions.map(({ key }) => key) }],
      required: true,
      default: [],
    },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true },
)

export const RolePermission = model<RolePermissionRecord>('RolePermission', rolePermissionSchema)
