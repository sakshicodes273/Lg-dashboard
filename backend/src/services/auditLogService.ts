import { AdminAction, type AdminActionRecord } from '../models/AdminAction.js'
import type { UserRole } from '../models/User.js'

const unsafeMetadataKey = /password|token|secret|credential|api.?key|payment|card|email|phone|address|pan|gstin/i

export interface AuditEventInput {
  actorUserId?: string
  actorRole?: UserRole | 'UNKNOWN'
  organizationId?: string
  targetUserId?: string
  action: AdminActionRecord['action']
  module: string
  resourceId?: string
  status?: 'success' | 'failure'
  metadata?: Record<string, unknown>
  affectedRole?: string
  previousRole?: string
  newRole?: string
  previousPermissions?: string[]
  newPermissions?: string[]
  affectedSettingsCategory?: AdminActionRecord['affectedSettingsCategory']
  changedSettingsFields?: string[]
}

function safeMetadata(metadata: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!metadata) return {}
  return Object.fromEntries(
    Object.entries(metadata)
      .filter(([key, value]) => !unsafeMetadataKey.test(key)
        && (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
          || (Array.isArray(value) && value.length <= 20
            && value.every((item) => typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean'))))
      .map(([key, value]) => [key, Array.isArray(value)
        ? value.map((item) => typeof item === 'string' ? item.slice(0, 160) : item)
        : typeof value === 'string' ? value.slice(0, 160) : value]),
  )
}

export async function recordAuditEvent(event: AuditEventInput): Promise<void> {
  await AdminAction.create({
    ...event,
    status: event.status ?? 'success',
    metadata: safeMetadata(event.metadata),
  })
}
