export interface AuditActivity {
  id: string
  actorUserId: string | null
  actorName: string | null
  actorRole: string
  organizationId: string | null
  organizationName: string | null
  action: string
  module: string
  resourceId: string | null
  status: 'success' | 'failure'
  occurredAt: string
  metadata: Record<string, unknown>
}

export interface AuditLogResponse {
  activities: AuditActivity[]
  summary: {
    totalActivities: number
    todayActivities: number
    successfulActions: number
    failedActions: number
  }
  page: number
  limit: number
  total: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}
