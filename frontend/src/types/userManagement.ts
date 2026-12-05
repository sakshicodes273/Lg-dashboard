import type { User } from './auth'

export type ManagedUserRole = User['role']

export interface ManagedUser {
  id: string
  name: string
  email: string
  organizationId: string | null
  organizationName?: string | null
  role: ManagedUserRole | null
  isActive: boolean
  createdAt: string | null
}

export interface UserStatistics {
  totalUsers: number
  activeUsers: number
  inactiveUsers: number
  superAdmins: number
  organizationAdmins: number
  pendingInvitations: number
}

export interface UserPage {
  users: ManagedUser[]
  page: number
  limit: number
  total: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export interface ManagedUserDetails {
  user: ManagedUser
  organization: null | {
    name: string
    legalName: string | null
    city: string | null
    stateUt: string | null
    organizationId: string
    status: 'active' | 'suspended'
  }
  lastLogin: string | null
  adminActions: Array<{
    actorUserId: string
    action: string
    previousRole: string | null
    newRole: string | null
    createdAt: string | null
  }>
}
