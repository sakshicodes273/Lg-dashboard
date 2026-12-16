import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Blocks,
  Boxes,
  BriefcaseBusiness,
  Building2,
  ChartNoAxesCombined,
  CircleDollarSign,
  CircleHelp,
  ClipboardList,
  CreditCard,
  Database,
  FileClock,
  FileText,
  FolderOpen,
  Gauge,
  HardDrive,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  MailPlus,
  Network,
  Plug,
  Receipt,
  RefreshCw,
  ScrollText,
  Settings,
  Shield,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { User } from './types/auth'

export type AppRole = User['role']

export interface NavigationItem {
  key: string
  label: string
  path: string
  section: string
  icon: LucideIcon
  roles: readonly AppRole[]
}

const organizationPermissionByItem: Record<string, string> = {
  overview: 'dashboard:VIEW',
  'resource-management': 'resource-management:VIEW',
  'usage-analytics': 'usage-analytics:VIEW',
  'billing-ledger': 'billing-ledger:VIEW',
  activity: 'user-management:VIEW',
}

const platformPermissionByItem: Record<string, string> = {
  dashboard: 'dashboard:VIEW',
  organizations: 'organizations:VIEW',
  users: 'user-management:VIEW',
  roles: 'roles-permissions:VIEW',
}

const allOrganizationRoles: readonly AppRole[] = ['ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER']
const dashboardRoles: readonly AppRole[] = ['ORG_ADMIN', 'BILLING_MANAGER', 'VIEWER']
const adminAndBillingRoles: readonly AppRole[] = ['ORG_ADMIN', 'BILLING_MANAGER']
const billingReadRoles: readonly AppRole[] = ['ORG_ADMIN', 'BILLING_MANAGER', 'VIEWER']
const resourceRoles: readonly AppRole[] = ['ORG_ADMIN', 'DEVELOPER']
export const superAdminNavigation: readonly NavigationItem[] = [
  { key: 'dashboard', label: 'Dashboard', path: '/super-admin', section: 'PLATFORM', icon: LayoutDashboard, roles: ['SUPER_ADMIN'] },
  { key: 'organizations', label: 'Organizations', path: '/super-admin/organizations', section: 'PLATFORM', icon: Building2, roles: ['SUPER_ADMIN'] },
  { key: 'onboarding', label: 'Organization Onboarding', path: '/super-admin/onboarding', section: 'PLATFORM', icon: MailPlus, roles: ['SUPER_ADMIN'] },
  { key: 'customers', label: 'Customer Management', path: '/super-admin/customers', section: 'PLATFORM', icon: Users, roles: ['SUPER_ADMIN'] },
  { key: 'users', label: 'User Management', path: '/super-admin/users', section: 'PLATFORM', icon: Users, roles: ['SUPER_ADMIN'] },
  { key: 'roles', label: 'Roles & Permissions', path: '/super-admin/roles', section: 'PLATFORM', icon: ShieldCheck, roles: ['SUPER_ADMIN'] },
  { key: 'tenants', label: 'Tenant Management', path: '/super-admin/tenants', section: 'PLATFORM', icon: Blocks, roles: ['SUPER_ADMIN'] },
  { key: 'revenue', label: 'Revenue Overview', path: '/super-admin/revenue', section: 'FINANCE', icon: CircleDollarSign, roles: ['SUPER_ADMIN'] },
  { key: 'payments', label: 'Payment Management', path: '/super-admin/payments', section: 'FINANCE', icon: CreditCard, roles: ['SUPER_ADMIN'] },
  { key: 'invoices', label: 'Invoice Management', path: '/super-admin/invoices', section: 'FINANCE', icon: Receipt, roles: ['SUPER_ADMIN'] },
  { key: 'subscriptions', label: 'Subscription Management', path: '/super-admin/subscriptions', section: 'FINANCE', icon: RefreshCw, roles: ['SUPER_ADMIN'] },
  { key: 'plans', label: 'Pricing Plans', path: '/super-admin/plans', section: 'FINANCE', icon: ListChecks, roles: ['SUPER_ADMIN'] },
  { key: 'refunds', label: 'Refund Management', path: '/super-admin/refunds', section: 'FINANCE', icon: Wallet, roles: ['SUPER_ADMIN'] },
  { key: 'reports', label: 'Financial Reports', path: '/super-admin/reports', section: 'FINANCE', icon: FileText, roles: ['SUPER_ADMIN'] },
  { key: 'analytics', label: 'Platform Analytics', path: '/super-admin/analytics', section: 'OBSERVABILITY', icon: ChartNoAxesCombined, roles: ['SUPER_ADMIN'] },
  { key: 'monitoring', label: 'System Monitoring', path: '/super-admin/monitoring', section: 'OBSERVABILITY', icon: Activity, roles: ['SUPER_ADMIN'] },
  { key: 'database', label: 'Database Monitoring', path: '/super-admin/database', section: 'OBSERVABILITY', icon: Database, roles: ['SUPER_ADMIN'] },
  { key: 'audit', label: 'Audit Logs', path: '/super-admin/audit-logs', section: 'SECURITY & OPERATIONS', icon: ScrollText, roles: ['SUPER_ADMIN'] },
  { key: 'security', label: 'Security Center', path: '/super-admin/security', section: 'SECURITY & OPERATIONS', icon: Shield, roles: ['SUPER_ADMIN'] },
  { key: 'errors', label: 'Error Logs', path: '/super-admin/error-logs', section: 'SECURITY & OPERATIONS', icon: AlertTriangle, roles: ['SUPER_ADMIN'] },
  { key: 'jobs', label: 'Background Jobs', path: '/super-admin/jobs', section: 'SECURITY & OPERATIONS', icon: Gauge, roles: ['SUPER_ADMIN'] },
  { key: 'api', label: 'API Management', path: '/super-admin/api', section: 'SECURITY & OPERATIONS', icon: Network, roles: ['SUPER_ADMIN'] },
  { key: 'integrations', label: 'Integrations', path: '/super-admin/integrations', section: 'SECURITY & OPERATIONS', icon: Plug, roles: ['SUPER_ADMIN'] },
  { key: 'support', label: 'Support Tickets', path: '/super-admin/support', section: 'SECURITY & OPERATIONS', icon: LifeBuoy, roles: ['SUPER_ADMIN'] },
  { key: 'settings', label: 'Platform Settings', path: '/super-admin/settings', section: 'ACCOUNT', icon: Settings, roles: ['SUPER_ADMIN'] },
  { key: 'profile', label: 'My Profile', path: '/super-admin/profile', section: 'ACCOUNT', icon: Users, roles: ['SUPER_ADMIN'] },
]

export const organizationNavigation: readonly NavigationItem[] = [
  { key: 'overview', label: 'Overview', path: '/organization', section: 'WORKSPACE', icon: LayoutDashboard, roles: dashboardRoles },
  { key: 'documents', label: 'Documents', path: '/organization/documents', section: 'WORKSPACE', icon: FolderOpen, roles: allOrganizationRoles },
  { key: 'organization-profile', label: 'Organization Profile', path: '/organization/settings', section: 'WORKSPACE', icon: Building2, roles: allOrganizationRoles },
  { key: 'team', label: 'Team Members', path: '/organization/team', section: 'WORKSPACE', icon: Users, roles: allOrganizationRoles },
  { key: 'invitations', label: 'Invite Members', path: '/organization/team/invitations', section: 'WORKSPACE', icon: MailPlus, roles: ['ORG_ADMIN'] },
  { key: 'departments', label: 'Departments', path: '/organization/departments', section: 'WORKSPACE', icon: BriefcaseBusiness, roles: ['ORG_ADMIN'] },
  { key: 'resource-management', label: 'Resource Management', path: '/organization/resources', section: 'RESOURCES & USAGE', icon: Boxes, roles: resourceRoles },
  { key: 'inventory', label: 'Resource Inventory', path: '/organization/inventory', section: 'RESOURCES & USAGE', icon: HardDrive, roles: allOrganizationRoles },
  { key: 'categories', label: 'Resource Categories', path: '/organization/resource-categories', section: 'RESOURCES & USAGE', icon: Blocks, roles: resourceRoles },
  { key: 'usage-monitoring', label: 'Usage Monitoring', path: '/organization/usage-monitoring', section: 'RESOURCES & USAGE', icon: Activity, roles: allOrganizationRoles },
  { key: 'usage-analytics', label: 'Usage Analytics', path: '/organization/usage-analytics', section: 'RESOURCES & USAGE', icon: BarChart3, roles: allOrganizationRoles },
  { key: 'usage-limits', label: 'Usage Limits', path: '/organization/usage-limits', section: 'RESOURCES & USAGE', icon: Gauge, roles: ['ORG_ADMIN'] },
  { key: 'billing-ledger', label: 'Billing Ledger', path: '/organization/billing', section: 'BILLING', icon: CreditCard, roles: billingReadRoles },
  { key: 'invoices', label: 'Invoices', path: '/organization/invoices', section: 'BILLING', icon: FileText, roles: billingReadRoles },
  { key: 'payments', label: 'Payments', path: '/organization/payments', section: 'BILLING', icon: Wallet, roles: billingReadRoles },
  { key: 'subscriptions', label: 'Subscriptions', path: '/organization/subscriptions', section: 'BILLING', icon: RefreshCw, roles: billingReadRoles },
  { key: 'expenses', label: 'Expenses', path: '/organization/expenses', section: 'BILLING', icon: Receipt, roles: adminAndBillingRoles },
  { key: 'reconciliation', label: 'Payment Reconciliation', path: '/organization/reconciliation', section: 'BILLING', icon: ListChecks, roles: adminAndBillingRoles },
  { key: 'outstanding', label: 'Outstanding Payments', path: '/organization/outstanding-payments', section: 'BILLING', icon: CircleDollarSign, roles: billingReadRoles },
  { key: 'analytics', label: 'Analytics Dashboard', path: '/organization/analytics', section: 'ANALYTICS', icon: ChartNoAxesCombined, roles: allOrganizationRoles },
  { key: 'spending', label: 'Spending Trends', path: '/organization/spending-trends', section: 'ANALYTICS', icon: BarChart3, roles: billingReadRoles },
  { key: 'cost-analysis', label: 'Cost Analysis', path: '/organization/cost-analysis', section: 'ANALYTICS', icon: CircleDollarSign, roles: billingReadRoles },
  { key: 'budgets', label: 'Budget Management', path: '/organization/budgets', section: 'ANALYTICS', icon: Wallet, roles: adminAndBillingRoles },
  { key: 'reports', label: 'Custom Reports', path: '/organization/reports', section: 'ANALYTICS', icon: ClipboardList, roles: allOrganizationRoles },
  { key: 'exports', label: 'Export Center', path: '/organization/exports', section: 'ANALYTICS', icon: FileText, roles: allOrganizationRoles },
  { key: 'automation', label: 'Automation Dashboard', path: '/organization/automation', section: 'DEVELOPER TOOLS', icon: RefreshCw, roles: resourceRoles },
  { key: 'api-keys', label: 'API Keys', path: '/organization/api-keys', section: 'DEVELOPER TOOLS', icon: KeyRound, roles: resourceRoles },
  { key: 'integrations', label: 'Integrations', path: '/organization/integrations', section: 'DEVELOPER TOOLS', icon: Plug, roles: resourceRoles },
  { key: 'notifications', label: 'Notifications', path: '/organization/notifications', section: 'ACCOUNT & SUPPORT', icon: Bell, roles: allOrganizationRoles },
  { key: 'activity', label: 'Activity History', path: '/organization/activity', section: 'ACCOUNT & SUPPORT', icon: FileClock, roles: ['ORG_ADMIN'] },
  { key: 'support', label: 'Support Center', path: '/organization/help', section: 'ACCOUNT & SUPPORT', icon: CircleHelp, roles: allOrganizationRoles },
  { key: 'settings', label: 'Organization Settings', path: '/organization/organization-settings', section: 'ACCOUNT & SUPPORT', icon: Settings, roles: ['ORG_ADMIN'] },
  { key: 'my-profile', label: 'My Profile', path: '/organization/profile', section: 'ACCOUNT & SUPPORT', icon: Users, roles: allOrganizationRoles },
]

const organizationSidebarPaths = new Set([
  '/organization',
  '/organization/documents',
  '/organization/settings',
  '/organization/team',
  '/organization/team/invitations',
  '/organization/resources',
  '/organization/billing',
  '/organization/notifications',
  '/organization/help',
  '/organization/activity',
])

export const superAdminSidebarNavigation = superAdminNavigation.filter(({ key }) =>
  ['dashboard', 'organizations', 'users', 'roles', 'audit', 'settings'].includes(key))

export const organizationSidebarNavigation = organizationNavigation.filter(({ path }) =>
  organizationSidebarPaths.has(path))

export function canAccessModule(role: AppRole, item: NavigationItem, permissions?: readonly string[]): boolean {
  if (!item.roles.includes(role)) return false
  const requiredPermission = organizationPermissionByItem[item.key]
  return !requiredPermission || !permissions || permissions.includes(requiredPermission)
}

export function canAccessPlatformModule(role: AppRole, item: NavigationItem, permissions?: readonly string[]): boolean {
  if (!item.roles.includes(role)) return false
  const requiredPermission = platformPermissionByItem[item.key]
  return !requiredPermission || !permissions || permissions.includes(requiredPermission)
}

export function roleHome(role: AppRole): string {
  if (role === 'SUPER_ADMIN') return '/super-admin'
  return role === 'DEVELOPER' ? '/organization/resources' : '/organization'
}
