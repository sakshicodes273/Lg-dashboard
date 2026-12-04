export interface OrganizationSummary {
  name: string
  organizationId: string
  status: 'active' | 'suspended'
  createdAt: string
  adminEmail: string | null
  totalMembers: number
}

export interface OrganizationGrowthPoint {
  month: string
  organizations: number
}

export interface OrganizationActivity {
  name: string
  organizationId: string
  status: 'active' | 'suspended'
  createdAt: string
  type: 'organization_registered'
}

export interface PlatformOverview {
  organizations: number
  activeOrganizations: number
  suspendedOrganizations: number
  pendingOrganizations: null
  totalUsers: number
  organizationGrowth: OrganizationGrowthPoint[]
  recentActivity: OrganizationActivity[]
}

export interface OrganizationMember {
  name: string
  email: string
  role: 'ORG_ADMIN' | 'BILLING_MANAGER' | 'DEVELOPER' | 'VIEWER' | null
  createdAt: string | null
}

export interface OrganizationDetails {
  organization: Pick<OrganizationSummary, 'name' | 'organizationId' | 'status' | 'createdAt'> & {
    legalName?: string
    city?: string
    stateUt?: string
  }
  administrator: OrganizationMember | null
  members: OrganizationMember[]
  totalMembers: number
  membersPage: {
    page: number
    limit: number
    total: number
    totalPages: number
    hasNextPage: boolean
    hasPreviousPage: boolean
  }
  resourceUsage: {
    totalResources: number
    activeResources: number
    usageRecords: number
    recordsByType: Array<{ resourceType: string; records: number }>
    recordedCostByCurrency: Array<{ currency: string; amount: number }>
  }
  billingSummary: null | {
    transactions: number
    pendingTransactions: number
    successfulTransactions: number
    failedTransactions: number
    successfulAmountsByCurrency: Array<{ currency: string; amount: number }>
  }
  activity: Array<{ type: string; occurredAt: string; description: string }>
}
