import { useEffect, useState, type ReactNode } from 'react'
import { Activity, Building2, CircleDollarSign, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiRequest } from '../services/api'
import type { OrganizationActivity, OrganizationSummary, PlatformOverview } from '../types/platform'

const statusColors = ['#72d3a1', '#ed8279']

export function SuperAdminOverview() {
  const [overview, setOverview] = useState<PlatformOverview | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    apiRequest<PlatformOverview>('/super-admin/overview')
      .then((result) => {
        if (active) {
          setOverview(result)
          setError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load platform overview')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const statusData = overview
    ? [
      { name: 'Active', value: overview.activeOrganizations },
      { name: 'Suspended', value: overview.suspendedOrganizations },
    ]
    : []

  return (
    <>
      <div className="page-heading">
        <div><span className="section-label">PLATFORM CONTROL CENTER</span><h1>Super Admin overview</h1><p>Monitor organization growth and platform access from one place.</p></div>
        <Link className="quiet-button platform-heading-action" to="/super-admin/organizations">Manage organizations</Link>
      </div>
      {loading && <div className="analytics-state" role="status"><span className="loader" /> Loading platform data…</div>}
      {error && <div className="analytics-error" role="alert"><strong>Platform data unavailable</strong><span>{error}</span></div>}
      {!loading && !error && overview && (
        <>
          <section className="metric-grid platform-metric-grid" aria-label="Platform summary">
            <Metric icon={<Building2 size={16} />} label="Total organizations" value={overview.organizations} detail="Registered workspaces" />
            <Metric icon={<Activity size={16} />} label="Active organizations" value={overview.activeOrganizations} detail="Currently enabled" />
            <Metric icon={<Activity size={16} />} label="Suspended organizations" value={overview.suspendedOrganizations} detail="Access is blocked" />
            <Metric icon={<Users size={16} />} label="Total users" value={overview.totalUsers} detail="Organization accounts" />
            <Metric icon={<Building2 size={16} />} label="Pending organizations" value="Not tracked" detail="No pending onboarding status exists" />
          </section>
          <div className="platform-charts-grid">
            <section className="resource-analytics-panel platform-chart-panel" aria-label="Organization growth chart">
              <div className="resource-analytics-heading">
                <div><span className="panel-kicker">LAST 12 MONTHS</span><h2>Organization growth</h2></div>
              </div>
              {overview.organizationGrowth.length === 0
                ? <div className="empty-state">Organization growth data is unavailable.</div>
                : <div className="platform-chart" role="img" aria-label="Monthly organization registrations over the last 12 months">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.organizationGrowth} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                      <CartesianGrid stroke="rgba(149,183,199,.1)" vertical={false} />
                      <XAxis dataKey="month" tickFormatter={formatMonth} tick={{ fill: '#8297a5', fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: '#8297a5', fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip labelFormatter={(label) => formatMonth(String(label))} contentStyle={{ background: '#102333', border: '1px solid rgba(149,183,199,.2)', borderRadius: 5 }} />
                      <Bar dataKey="organizations" name="Organizations" fill="#51d7d1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>}
            </section>
            <section className="resource-analytics-panel platform-chart-panel" aria-label="Organization status chart">
              <div className="resource-analytics-heading">
                <div><span className="panel-kicker">CURRENT STATUS</span><h2>Organization status</h2></div>
              </div>
              {overview.organizations === 0
                ? <div className="empty-state">No organizations to summarize yet.</div>
                : <div className="platform-chart platform-status-chart" role="img" aria-label={`Organization status: ${overview.activeOrganizations} active and ${overview.suspendedOrganizations} suspended`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={statusData} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="82%" paddingAngle={3}>
                        {statusData.map((item, index) => <Cell key={item.name} fill={statusColors[index]} />)}
                      </Pie>
                      <Tooltip contentStyle={{ background: '#102333', border: '1px solid rgba(149,183,199,.2)', borderRadius: 5 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>}
              <div className="platform-status-legend">
                <span><i className="platform-legend-active" />Active <strong>{overview.activeOrganizations.toLocaleString()}</strong></span>
                <span><i className="platform-legend-suspended" />Suspended <strong>{overview.suspendedOrganizations.toLocaleString()}</strong></span>
              </div>
            </section>
          </div>
          {overview.recentActivity.length > 0
            ? <RecentActivity activities={overview.recentActivity} />
            : <section className="resource-analytics-panel platform-activity-panel"><div className="empty-state">No organization registrations have been recorded yet.</div></section>}
          <div className="platform-data-note">
            <CircleDollarSign size={16} />
            <p>Platform revenue is not shown because LedgerGuard does not currently record platform subscription revenue. Pending onboarding status is also not tracked.</p>
          </div>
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
        <thead><tr><th>Organization</th><th>Admin email</th><th>Members</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
        <tbody>
          {organizations.map((organization) => (
            <tr key={organization.organizationId}>
              <td><strong>{organization.name}</strong><small>{organization.organizationId}</small></td>
              <td>{organization.adminEmail ?? 'Not assigned'}</td>
              <td>{organization.totalMembers.toLocaleString()}</td>
              <td><span className={`status-pill status-${organization.status}`}>{organization.status}</span></td>
              <td>{new Date(organization.createdAt).toLocaleDateString()}</td>
              <td className="platform-row-actions">
                <Link className="quiet-button platform-action-button" to={`/super-admin/organizations/${encodeURIComponent(organization.organizationId)}`}>View details</Link>
                {onEdit && <button type="button" className="quiet-button platform-action-button" onClick={() => onEdit(organization)}>Edit</button>}
                {onToggleStatus && <button type="button" className="quiet-button platform-action-button" onClick={() => onToggleStatus(organization)}>{organization.status === 'active' ? 'Suspend' : 'Activate'}</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function RecentActivity({ activities }: { activities: OrganizationActivity[] }) {
  return (
    <section className="resource-analytics-panel platform-activity-panel">
      <div className="resource-analytics-heading">
        <div><span className="panel-kicker">RECENT ACTIVITY</span><h2>Organization registrations</h2></div>
        <Link className="quiet-button" to="/super-admin/organizations">View all</Link>
      </div>
      <ul className="platform-activity-list">
        {activities.map((activity) => (
          <li key={activity.organizationId}>
            <span className="platform-activity-icon"><Building2 size={15} /></span>
            <div><Link to={`/super-admin/organizations/${encodeURIComponent(activity.organizationId)}`}>{activity.name}</Link><span>Organization registered</span></div>
            <time dateTime={activity.createdAt}>{new Date(activity.createdAt).toLocaleString()}</time>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Metric({ icon, label, value, detail }: { icon: ReactNode; label: string; value: number | string; detail: string }) {
  return (
    <article className="metric-card">
      <div className="metric-card-top"><span>{label}</span><span className="metric-icon">{icon}</span></div>
      <strong className="metric-value">{typeof value === 'number' ? value.toLocaleString() : value}</strong>
      <span className="metric-foot">{detail}</span>
    </article>
  )
}

function formatMonth(month: string): string {
  return new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit', timeZone: 'UTC' })
    .format(new Date(`${month}-01T00:00:00.000Z`))
}
