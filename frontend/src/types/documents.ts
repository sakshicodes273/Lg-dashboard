export type DocumentStatus = 'draft' | 'published' | 'archived'

export interface DocumentRecord {
  _id: string
  organizationId: string
  ownerId: string
  title: string
  content: Record<string, unknown>
  contentFormat: 'prosemirror'
  folderId?: string
  isStarred: boolean
  isDeleted: boolean
  deletedAt?: string
  status: DocumentStatus
  version: number
  createdAt: string
  updatedAt: string
}

export interface DocumentFolder {
  _id: string
  organizationId: string
  ownerId: string
  name: string
  createdAt: string
  updatedAt: string
}

export type ConflictType = 'text' | 'attribute' | 'delete-update' | 'move' | 'add'

export interface DocumentConflict {
  id: string
  nodeId: string
  type: ConflictType
  baseValue: unknown
  userAValue: unknown
  userBValue: unknown
  resolutionStatus: 'unresolved' | 'resolved'
}

export interface DocumentRevision {
  _id: string
  documentId: string
  organizationId: string
  revisionNumber: number
  content: Record<string, unknown>
  kind: 'snapshot' | 'merge'
  createdBy: string
  baseRevisionId?: string
  sourceRevisionIds: string[]
  mergeParticipants: string[]
  createdAt: string
  updatedAt: string
}

export interface MergePreview {
  document: Record<string, unknown>
  conflicts: DocumentConflict[]
  changedNodeIds: string[]
}

export interface MergeResolution {
  conflictId: string
  choice: 'userA' | 'userB' | 'manual'
  manualValue?: unknown
}
