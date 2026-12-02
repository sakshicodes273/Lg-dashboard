import { useEffect, useState } from 'react'
import { Activity, Building2, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { apiRequest } from '../services/api'
import type { OrganizationSummary } from '../types/platform'

interface PlatformOverviewData {
  organizations: number
  activeOrganizations: number
  suspendedOrganizations: number
  organizationUsers: number
}

interface OrganizationPage {
  organizations: OrganizationSummary[]
}

export function SuperAdminOverview() {
  const [overview, setOverview] = useState<PlatformOverviewData | null>(null)
  const [organizations, setOrganizations] = useState<OrganizationSummary[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      apiRequest<PlatformOverviewData>('/super-admin/overview'),
      apiRequest<OrganizationPage>('/super-admin/organizations?limit=5'),
    ])
      .then(([summary, page]) => {
        setOverview(summary)
        setOrganizations(page.organizations)
      })
      .catch((requestError: unknown) => {
        setError(requestError instanceof Error ? requestError.message : 'Unable to load platform overview')
      })
      .finally(() => setLoading(false))
  }, [])

  return (
    <>
      <div className="page-heading">
        <div><span className="section-label">PLATFORM CONTROL CENTER</span><h1>Super Admin overview</h1><p>Monitor organizations and platform access from one place.</p></div>
        <Link className="quiet-button platform-heading-action" to="/super-admin/organizations">Manage organizations</Link>
      </div>
      {loading && <div className="analytics-state" role="status"><span className="loader" /> Loading platform data…</div>}
      {error && <div className="analytics-error" role="alert"><strong>Platform data unavailable</strong><span>{error}</span></div>}
      {!loading && !error && overview && (
        <>
          <section className="metric-grid platform-metric-grid" aria-label="Platform summary">
            <Metric icon={<Building2 size={16} />} label="Organizations" value={overview.organizations} detail={`${overview.activeOrganizations} active`} />
            <Metric icon={<Activity size={16} />} label="Suspended organizations" value={overview.suspendedOrganizations} detail="Access is blocked for suspended organizations" />
            <Metric icon={<Users size={16} />} label="Organization users" value={overview.organizationUsers} detail="Registered tenant accounts" />
          </section>
          <section className="resource-analytics-panel platform-table-panel">
            <div className="resource-analytics-heading">
              <div><span className="panel-kicker">LATEST WORKSPACES</span><h2>Recently registered organizations</h2></div>
              <Link className="quiet-button" to="/super-admin/organizations">View all</Link>
            </div>
            <OrganizationsTable organizations={organizations} />
          </section>
        </>
      )}
    </>
  )
}

export function OrganizationsTable({
  organizations,
  onToggleStatus,
  onEdit,
}: {
  organizations: OrganizationSummary[]
  onToggleStatus?: (organization: OrganizationSummary) => void
  onEdit?: (organization: OrganizationSummary) => void
}) {
  if (organizations.length === 0) {
    return <div className="empty-state">No organizations have been registered yet.</div>
  }
  return (
    <div className="table-scroll">
      <table className="platform-table">
        <thead><tr><th>Organization</th><th>Status</th><th>Created</th>{(onToggleStatus || onEdit) && <th>Action</th>}</tr></thead>
        <tbody>
          {organizations.map((organization) => (
            <tr key={organization.organizationId}>
              <td><strong>{organization.name}</strong><small>{organization.organizationId}</small></td>
              <td><span className={`status-pill status-${organization.status}`}>{organization.status}</span></td>
              <td>{new Date(organization.createdAt).toLocaleDateString()}</td>
              {(onToggleStatus || onEdit) && (
                <td className="platform-row-actions">
                  {onEdit && <button type="button" className="quiet-button platform-action-button" onClick={() => onEdit(organization)}>Edit</button>}
                  {onToggleStatus && <button type="button" className="quiet-button platform-action-button" onClick={() => onToggleStatus(organization)}>{organization.status === 'active' ? 'Suspend' : 'Activate'}</button>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Metric({ icon, label, value, detail }: { icon: ReactNode; label: string; value: number; detail: string }) {
  return (
    <article className="metric-card">
      <div className="metric-card-top"><span>{label}</span><span className="metric-icon">{icon}</span></div>
      <strong className="metric-value">{value.toLocaleString()}</strong>
      <span className="metric-foot">{detail}</span>
    </article>
  )
}
