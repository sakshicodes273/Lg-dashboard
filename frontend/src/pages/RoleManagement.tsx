import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { organizationNavigation, superAdminNavigation } from '../navigation'
import type { User } from '../types/auth'

const roles: Array<{ role: User['role']; summary: string }> = [
  { role: 'SUPER_ADMIN', summary: 'Platform-wide access to organizations, accounts, and administrative controls.' },
  { role: 'ORG_ADMIN', summary: 'Organization administration, membership, invitations, settings, and workspace modules.' },
  { role: 'BILLING_MANAGER', summary: 'Billing and financial operations available to the organization.' },
  { role: 'DEVELOPER', summary: 'Resource management and developer tools available to the organization.' },
  { role: 'VIEWER', summary: 'Read-only access to the organization modules granted to viewers.' },
]

export function RoleManagement() {
  return <>
    <div className="page-heading">
      <div><Link className="platform-back-link" to="/super-admin/users"><ArrowLeft size={15} /> User management</Link>
        <span className="section-label">ACCESS CONTROL</span><h1>Roles &amp; permissions</h1><p>Review the role-based modules currently available in LedgerGuard.</p></div>
    </div>
    <section className="role-cards" aria-label="Available roles">
      {roles.map(({ role, summary }) => {
        const permissions = (role === 'SUPER_ADMIN' ? superAdminNavigation : organizationNavigation)
          .filter((item) => item.roles.includes(role))
        return <article className="resource-analytics-panel role-card" key={role}>
          <div className="role-card-heading"><span className="role-icon"><ShieldCheck size={17} /></span><div><h2>{role.replaceAll('_', ' ')}</h2><span className="role-badge">{permissions.length} accessible modules</span></div></div>
          <p>{summary}</p>
          <ul>{permissions.map((item) => <li key={item.key}>{item.label}</li>)}</ul>
        </article>
      })}
    </section>
  </>
}
