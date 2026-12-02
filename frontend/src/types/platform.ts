export interface OrganizationSummary {
  name: string
  organizationId: string
  status: 'active' | 'suspended'
  createdAt: string
}
