import type { UserRole } from '../models/User.js'

export const permissionDefinitions = [
  { key: 'dashboard:VIEW', module: 'Dashboard', action: 'VIEW' },
  { key: 'organizations:VIEW', module: 'Organizations', action: 'VIEW' },
  { key: 'organizations:CREATE', module: 'Organizations', action: 'CREATE' },
  { key: 'organizations:UPDATE', module: 'Organizations', action: 'UPDATE' },
  { key: 'user-management:VIEW', module: 'User Management', action: 'VIEW' },
  { key: 'user-management:CREATE', module: 'User Management', action: 'CREATE' },
  { key: 'user-management:UPDATE', module: 'User Management', action: 'UPDATE' },
  { key: 'user-management:DELETE', module: 'User Management', action: 'DELETE' },
  { key: 'roles-permissions:VIEW', module: 'Roles & Permissions', action: 'VIEW' },
  { key: 'roles-permissions:UPDATE', module: 'Roles & Permissions', action: 'UPDATE' },
  { key: 'resource-management:VIEW', module: 'Resource Management', action: 'VIEW' },
  { key: 'resource-management:CREATE', module: 'Resource Management', action: 'CREATE' },
  { key: 'resource-management:UPDATE', module: 'Resource Management', action: 'UPDATE' },
  { key: 'resource-management:DELETE', module: 'Resource Management', action: 'DELETE' },
  { key: 'usage-analytics:VIEW', module: 'Usage Analytics', action: 'VIEW' },
  { key: 'usage-analytics:EXPORT', module: 'Usage Analytics', action: 'EXPORT' },
  { key: 'billing-ledger:VIEW', module: 'Billing Ledger', action: 'VIEW' },
  { key: 'billing-ledger:CREATE', module: 'Billing Ledger', action: 'CREATE' },
] as const

export type PermissionKey = typeof permissionDefinitions[number]['key']
export type PermissionModuleKey = PermissionKey extends `${infer Module}:${string}` ? Module : never

export const roleDescriptions: Record<UserRole, string> = {
  SUPER_ADMIN: 'Platform-wide administration of organizations, users, roles, and operational controls.',
  ORG_ADMIN: 'Organization administration, membership, resources, analytics, and billing operations.',
  BILLING_MANAGER: 'Read access to workspace data and management of billing transactions.',
  DEVELOPER: 'Resource management, usage analytics, and organization directory access.',
  VIEWER: 'Read-only access to the organization dashboard, resources, analytics, and billing.',
}

export const defaultRolePermissions: Record<UserRole, readonly PermissionKey[]> = {
  SUPER_ADMIN: permissionDefinitions.map(({ key }) => key),
  ORG_ADMIN: [
    'dashboard:VIEW',
    'user-management:VIEW',
    'user-management:CREATE',
    'user-management:UPDATE',
    'user-management:DELETE',
    'resource-management:VIEW',
    'resource-management:CREATE',
    'resource-management:UPDATE',
    'resource-management:DELETE',
    'usage-analytics:VIEW',
    'usage-analytics:EXPORT',
    'billing-ledger:VIEW',
    'billing-ledger:CREATE',
  ],
  BILLING_MANAGER: [
    'dashboard:VIEW',
    'user-management:VIEW',
    'resource-management:VIEW',
    'usage-analytics:VIEW',
    'usage-analytics:EXPORT',
    'billing-ledger:VIEW',
    'billing-ledger:CREATE',
  ],
  DEVELOPER: [
    'user-management:VIEW',
    'resource-management:VIEW',
    'resource-management:CREATE',
    'resource-management:UPDATE',
    'resource-management:DELETE',
    'usage-analytics:VIEW',
  ],
  VIEWER: [
    'dashboard:VIEW',
    'user-management:VIEW',
    'resource-management:VIEW',
    'usage-analytics:VIEW',
    'billing-ledger:VIEW',
  ],
}

export const protectedSuperAdminPermissions: readonly PermissionKey[] = [
  'dashboard:VIEW',
  'organizations:VIEW',
  'user-management:VIEW',
  'roles-permissions:VIEW',
  'roles-permissions:UPDATE',
]

export function permissionForRequest(
  baseUrl: string,
  path: string,
  method: string,
  query: Record<string, unknown>,
): PermissionKey | undefined {
  const route = `${baseUrl}${path}`.replace(/\/+$/, '') || '/'
  const action = method.toUpperCase()

  if (route === '/api/dashboard') return 'dashboard:VIEW'
  if (route.startsWith('/api/resources')) {
    if (action === 'GET') return 'resource-management:VIEW'
    if (action === 'POST') return 'resource-management:CREATE'
    if (action === 'PATCH' || action === 'PUT') return 'resource-management:UPDATE'
    if (action === 'DELETE') return 'resource-management:DELETE'
  }
  if (route.startsWith('/api/analytics')) {
    return query.format === 'csv' ? 'usage-analytics:EXPORT' : 'usage-analytics:VIEW'
  }
  if (route.startsWith('/api/billing/transactions')) {
    if (action === 'GET') return 'billing-ledger:VIEW'
    if (action === 'POST') return 'billing-ledger:CREATE'
  }
  if (route.startsWith('/api/super-admin/organizations')) {
    if (action === 'GET') return 'organizations:VIEW'
    if (action === 'POST') return 'organizations:CREATE'
    if (action === 'PATCH' || action === 'PUT') return 'organizations:UPDATE'
  }
  if (route.startsWith('/api/super-admin/users')) {
    if (action === 'GET') return 'user-management:VIEW'
    if (action === 'PATCH' || action === 'PUT') return 'user-management:UPDATE'
  }
  if (route.startsWith('/api/super-admin/roles')) {
    if (action === 'GET') return 'roles-permissions:VIEW'
    if (action === 'PATCH' || action === 'PUT') return 'roles-permissions:UPDATE'
  }
  if (route.startsWith('/api/super-admin/overview')) return 'dashboard:VIEW'
  if (route.startsWith('/api/organization/team')) {
    if (action === 'GET') return 'user-management:VIEW'
    if (action === 'POST') return 'user-management:CREATE'
    if (action === 'PATCH' || action === 'PUT') return 'user-management:UPDATE'
    if (action === 'DELETE') return 'user-management:DELETE'
  }
  if (route.startsWith('/api/audit-logs') && action === 'GET') return 'user-management:VIEW'
  return undefined
}
