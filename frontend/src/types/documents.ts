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
