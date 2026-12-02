export interface User {
  id: string
  name: string
  email: string
  organizationId?: string
  role: 'SUPER_ADMIN' | 'ORG_ADMIN' | 'BILLING_MANAGER' | 'DEVELOPER' | 'VIEWER'
}