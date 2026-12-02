import type { ResourceType } from './analytics'

export type ManagedResourceStatus = 'active' | 'inactive'

export interface ManagedResource {
  _id: string
  name: string
  resourceType: ResourceType
  description: string
  status: ManagedResourceStatus
  createdAt: string
  updatedAt: string
}

export interface ManagedResourceInput {
  name: string
  resourceType: ResourceType
  description: string
  status?: ManagedResourceStatus
}
