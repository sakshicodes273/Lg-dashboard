import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Activity, ArrowLeft, Building2, CircleDollarSign, Users } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { apiRequest } from '../services/api'
import type { OrganizationDetails as OrganizationDetailsData, OrganizationMember } from '../types/platform'

export function OrganizationDetails() {
  const { organizationId = '' } = useParams()
  const [data, setData] = useState<OrganizationDetailsData | null>(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const query = new URLSearchParams({ usersPage: String(page), usersLimit: '20' })
    apiRequest<OrganizationDetailsData>(`/super-admin/organizations/${encodeURIComponent(organizationId)}?${query}`)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load organization details')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [organizationId, page])

  return (
    <>
      <div className="page-heading">
        <div>
          <Link className="platform-back-link" to="/super-admin/organizations"><ArrowLeft size={15} /> Organizations</Link>
          <span className="section-label">ORGANIZATION PROFILE</span>
          <h1>{data?.organization.name ?? 'Organization details'}</h1>
          <p>Organization profile, registered members, resource usage, and recorded billing.</p>
        </div>
      </div>
      {loading && <div className="analytics-state" role="status"><span className="loader" /> Loading organization details…</div>}
      {error && <div className="analytics-error" role="alert"><strong>Organization details unavailable</strong><span>{error}</span></div>}
      {!loading && !error && data && (
        <>
          <section className="organization-detail-grid">
            <article className="resource-analytics-panel organization-detail-card">
              <div className="resource-analytics-heading"><div><span className="panel-kicker">ORGANIZATION INFORMATION</span><h2>Account profile</h2></div></div>
              <dl className="organization-detail-list">
                <Detail label="Organization name" value={data.organization.name} />
                <Detail label="Organization ID" value={data.organization.organizationId} />
                <Detail label="Legal name" value={data.organization.legalName || 'Not provided'} />
                <Detail label="Location" value={[data.organization.city, data.organization.stateUt].filter(Boolean).join(', ') || 'Not provided'} />
                <Detail label="Registered" value={formatDate(data.organization.createdAt)} />
                <Detail label="Account status" value={<span className={`status-pill status-${data.organization.status}`}>{data.organization.status}</span>} />
              </dl>
            </article>
            <article className="resource-analytics-panel organization-detail-card">
              <div className="resource-analytics-heading"><div><span className="panel-kicker">ORGANIZATION ADMINISTRATOR</span><h2>Primary administrator</h2></div></div>
              {data.administrator
                ? <div className="organization-admin-card">
                  <span className="organization-admin-avatar">{data.administrator.name.slice(0, 1).toUpperCase()}</span>
                  <div><strong>{data.administrator.name}</strong><a href={`mailto:${data.administrator.email}`}>{data.administrator.email}</a><span>{formatRole(data.administrator.role)}</span></div>
                </div>
                : <div className="empty-state">No organization administrator is registered.</div>}
            </article>
          </section>

          <section className="metric-grid platform-metric-grid organization-usage-metrics" aria-label="Organization resource usage">
            <DetailMetric icon={<Building2 size={16} />} label="Managed resources" value={data.resourceUsage.totalResources} detail={`${data.resourceUsage.activeResources} active`} />
            <DetailMetric icon={<Activity size={16} />} label="Usage records" value={data.resourceUsage.usageRecords} detail="Recorded in the organization database" />
            <DetailMetric icon={<Users size={16} />} label="Registered users" value={data.totalMembers} detail="Organization member accounts" />
          </section>

          <section className="resource-analytics-panel platform-table-panel">
            <div className="resource-analytics-heading">
              <div><span className="panel-kicker">ORGANIZATION USERS</span><h2>Registered users</h2></div>
              <span className="organization-list-count">{data.totalMembers.toLocaleString()} total</span>
            </div>
            {data.members.length === 0
              ? <div className="empty-state">No users are registered for this organization.</div>
              : <div className="table-scroll">
                <table className="platform-table">
                  <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Registered</th></tr></thead>
                  <tbody>{data.members.map((member) => (
                    <tr key={`${member.email}-${member.createdAt}`}>
                      <td><strong>{member.name}</strong></td>
                      <td>{member.email}</td>
                      <td>{formatRole(member.role)}</td>
                      <td>{formatDate(member.createdAt)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>}
            {data.membersPage.totalPages > 1 && (
              <div className="platform-pagination">
                <span>Page {data.membersPage.page} of {data.membersPage.totalPages}</span>
                <div>
                  <button type="button" className="quiet-button" disabled={!data.membersPage.hasPreviousPage} onClick={() => { setLoading(true); setError(''); setPage((current) => current - 1) }}>Previous</button>
                  <button type="button" className="quiet-button" disabled={!data.membersPage.hasNextPage} onClick={() => { setLoading(true); setError(''); setPage((current) => current + 1) }}>Next</button>
                </div>
              </div>
            )}
          </section>

          <section className="organization-detail-grid organization-detail-lower">
            <article className="resource-analytics-panel organization-detail-card">
              <div className="resource-analytics-heading"><div><span className="panel-kicker">RESOURCE USAGE</span><h2>Recorded usage</h2></div></div>
              {data.resourceUsage.recordsByType.length === 0 && data.resourceUsage.recordedCostByCurrency.length === 0
                ? <div className="empty-state">No resource usage has been recorded.</div>
                : <div className="organization-breakdown">
                  {data.resourceUsage.recordsByType.map((item) => <div key={item.resourceType}><span>{formatResourceType(item.resourceType)}</span><strong>{item.records.toLocaleString()} records</strong></div>)}
                  {data.resourceUsage.recordedCostByCurrency.map((item) => <div key={item.currency}><span>Recorded usage cost ({item.currency})</span><strong>{item.amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong></div>)}
                </div>}
            </article>
            <article className="resource-analytics-panel organization-detail-card">
              <div className="resource-analytics-heading"><div><span className="panel-kicker">BILLING SUMMARY</span><h2>Recorded transactions</h2></div><CircleDollarSign size={17} /></div>
              {!data.billingSummary
                ? <div className="empty-state">No billing transactions are recorded for this organization.</div>
                : <div className="organization-breakdown">
                  <div><span>Total transactions</span><strong>{data.billingSummary.transactions.toLocaleString()}</strong></div>
                  <div><span>Successful · Pending · Failed</span><strong>{data.billingSummary.successfulTransactions} · {data.billingSummary.pendingTransactions} · {data.billingSummary.failedTransactions}</strong></div>
                  {data.billingSummary.successfulAmountsByCurrency.map((item) => <div key={item.currency}><span>Successful amount ({item.currency})</span><strong>{item.amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong></div>)}
                </div>}
              <p className="platform-detail-note">This is organization transaction data, not platform subscription revenue.</p>
            </article>
          </section>

          <section className="resource-analytics-panel platform-activity-panel">
            <div className="resource-analytics-heading"><div><span className="panel-kicker">ACTIVITY</span><h2>Organization activity</h2></div></div>
            <ul className="platform-activity-list">
              {data.activity.map((item) => (
                <li key={`${item.type}-${item.occurredAt}`}>
                  <span className="platform-activity-icon"><Building2 size={15} /></span>
                  <div><strong>{item.description}</strong><span>Recorded organization event</span></div>
                  <time dateTime={item.occurredAt}>{formatDate(item.occurredAt)}</time>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  )
}

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>
}

function DetailMetric({ icon, label, value, detail }: { icon: ReactNode; label: string; value: number; detail: string }) {
  return <article className="metric-card"><div className="metric-card-top"><span>{label}</span><span className="metric-icon">{icon}</span></div><strong className="metric-value">{value.toLocaleString()}</strong><span className="metric-foot">{detail}</span></article>
}

function formatRole(role: OrganizationMember['role']): string {
  return role ? role.replaceAll('_', ' ') : 'Unknown'
}

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleString() : 'Not available'
}

function formatResourceType(value: string): string {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}
