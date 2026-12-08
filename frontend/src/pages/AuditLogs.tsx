import { useEffect, useState } from 'react'
import { Activity, ArrowLeft, ArrowRight, CheckCircle2, Clock3, Eye, Search, ShieldAlert, X, type LucideIcon } from 'lucide-react'
import { apiRequest } from '../services/api'
import type { AuditActivity, AuditLogResponse } from '../types/auditLog'

const pageSize = 20

function displayDate(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value))
}

function readable(value: string): string {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  detail,
}: {
  label: string
  value: number | undefined
  icon: LucideIcon
  detail: string
}) {
  return (
    <article className="audit-summary-card">
      <div className="audit-summary-top"><span>{label}</span><i><Icon size={16} /></i></div>
      <strong>{value === undefined ? '—' : value.toLocaleString('en-IN')}</strong>
      <small>{detail}</small>
    </article>
  )
}

export function AuditLogs({ scope }: { scope: 'platform' | 'organization' }) {
  const [search, setSearch] = useState('')
  const [action, setAction] = useState('')
  const [module, setModule] = useState('')
  const [status, setStatus] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [page, setPage] = useState(1)
  const [refreshKey, setRefreshKey] = useState(0)
  const [result, setResult] = useState<AuditLogResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedActivity, setSelectedActivity] = useState<AuditActivity | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ page: String(page), limit: String(pageSize) })
    if (search.trim()) params.set('search', search.trim())
    if (action) params.set('action', action)
    if (module) params.set('module', module)
    if (status) params.set('status', status)
    if (startDate) params.set('startDate', startDate)
    if (endDate) params.set('endDate', endDate)

    setLoading(true)
    setError(null)
    apiRequest<AuditLogResponse>(`/audit-logs?${params}`, { signal: controller.signal })
      .then(setResult)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : 'Unable to load audit activity')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [search, action, module, status, startDate, endDate, page, refreshKey])

  useEffect(() => {
    if (!selectedActivity) return
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setSelectedActivity(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedActivity])

  function clearFilters() {
    setSearch('')
    setAction('')
    setModule('')
    setStatus('')
    setStartDate('')
    setEndDate('')
    setPage(1)
  }

  const summary = result?.summary
  const activities = result?.activities ?? []

  return (
    <section className="audit-page">
      <div className="page-heading audit-page-heading">
        <div>
          <span className="section-label">{scope === 'platform' ? 'SECURITY & OPERATIONS' : 'ORGANIZATION SECURITY'}</span>
          <h1>{scope === 'platform' ? 'Audit Logs' : 'Activity History'}</h1>
          <p>{scope === 'platform'
            ? 'Review administrative and security events across LedgerGuard.'
            : 'Review administrative and security activity for your organization.'}</p>
        </div>
        <button type="button" className="quiet-button" onClick={() => setRefreshKey((key) => key + 1)} disabled={loading}>
          <Activity size={14} /> Refresh
        </button>
      </div>

      <div className="audit-summary-grid" aria-label="Audit activity summary">
        <SummaryCard label="Total activities" value={summary?.totalActivities} icon={Activity} detail="Recorded events" />
        <SummaryCard label="Today's activities" value={summary?.todayActivities} icon={Clock3} detail="Since 00:00 UTC" />
        <SummaryCard label="Successful actions" value={summary?.successfulActions} icon={CheckCircle2} detail="Completed activity" />
        <SummaryCard label="Failed actions" value={summary?.failedActions} icon={ShieldAlert} detail="Unsuccessful attempts" />
      </div>

      <div className="audit-panel">
        <div className="audit-toolbar">
          <div className="audit-panel-title"><strong>Administrative activity</strong><span>Search and filter recorded events</span></div>
          <div className="audit-filters">
            <label className="audit-search"><span className="sr-only">Search user or activity</span><Search size={15} /><input
              type="search"
              placeholder="Search user or activity"
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1) }}
            /></label>
            <label><span className="sr-only">Filter by action</span><select value={action} onChange={(event) => { setAction(event.target.value); setPage(1) }}>
              <option value="">All actions</option>
              <option value="login_succeeded">Login succeeded</option>
              <option value="login_failed">Login failed</option>
              <option value="user_created">User created</option>
              <option value="user_invited">User invited</option>
              <option value="user_removed">User removed</option>
              <option value="invitation_revoked">Invitation revoked</option>
              <option value="role_updated">Role updated</option>
              <option value="account_activated">Account activated</option>
              <option value="account_deactivated">Account deactivated</option>
              <option value="role_permissions_updated">Role permissions updated</option>
              <option value="organization_created">Organization created</option>
              <option value="organization_updated">Organization updated</option>
              <option value="platform_settings_updated">Platform settings updated</option>
              <option value="billing_transaction_created">Billing transaction created</option>
            </select></label>
            <label><span className="sr-only">Filter by module</span><select value={module} onChange={(event) => { setModule(event.target.value); setPage(1) }}>
              <option value="">All modules</option>
              <option value="authentication">Authentication</option>
              <option value="users">Users</option>
              <option value="organizations">Organizations</option>
              <option value="roles_permissions">Roles &amp; permissions</option>
              <option value="platform_settings">Platform settings</option>
              <option value="organization_settings">Organization settings</option>
              <option value="billing">Billing</option>
            </select></label>
            <label><span className="sr-only">Filter by status</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
              <option value="">All statuses</option>
              <option value="success">Success</option>
              <option value="failure">Failure</option>
            </select></label>
            <label className="audit-date-filter"><span className="sr-only">Start date</span><input type="date" value={startDate} onChange={(event) => { setStartDate(event.target.value); setPage(1) }} /></label>
            <label className="audit-date-filter"><span className="sr-only">End date</span><input type="date" value={endDate} onChange={(event) => { setEndDate(event.target.value); setPage(1) }} /></label>
            {(search || action || module || status || startDate || endDate) && <button className="clear-filters" type="button" onClick={clearFilters}>Clear filters</button>}
          </div>
        </div>

        {loading && <div className="audit-state" role="status"><span className="loader" /> Loading audit activity…</div>}
        {!loading && error && <div className="audit-state audit-error" role="alert">
          <strong>Couldn&apos;t load audit activity</strong><span>{error}</span>
          <button type="button" onClick={() => setRefreshKey((key) => key + 1)}>Try again</button>
        </div>}
        {!loading && !error && activities.length === 0 && <div className="audit-state audit-empty">
          <strong>No audit activity found</strong><span>{search || action || module || status || startDate || endDate
            ? 'Try adjusting your search or filters.'
            : 'Administrative and security events will appear here when recorded.'}</span>
        </div>}
        {!loading && !error && activities.length > 0 && <>
          <div className="audit-table-scroll">
            <table className="audit-table">
              <thead><tr>
                <th>Activity ID</th><th>User</th><th>Role</th><th>Organization</th><th>Action</th><th>Module</th><th>Date &amp; time</th><th>Status</th><th>Details</th>
              </tr></thead>
              <tbody>{activities.map((activity) => <tr key={activity.id}>
                <td><code>{activity.id}</code></td>
                <td><span className="audit-user-name">{activity.actorName ?? 'Unidentified user'}</span><small>{activity.actorUserId ?? 'No user ID'}</small></td>
                <td>{readable(activity.actorRole)}</td>
                <td>{scope === 'organization' ? 'Current organization' : activity.organizationName ?? 'Platform'}</td>
                <td><span className="audit-action-name">{readable(activity.action)}</span></td>
                <td>{readable(activity.module)}</td>
                <td>{displayDate(activity.occurredAt)}</td>
                <td><span className={`audit-status audit-status-${activity.status}`}><i />{readable(activity.status)}</span></td>
                <td><button className="details-button" type="button" onClick={() => setSelectedActivity(activity)}><Eye size={13} /> View</button></td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="audit-pagination">
            <span>Showing {Math.min((page - 1) * pageSize + 1, result?.total ?? 0)}–{Math.min(page * pageSize, result?.total ?? 0)} of {(result?.total ?? 0).toLocaleString('en-IN')} activities</span>
            <div>
              <button type="button" onClick={() => setPage((current) => current - 1)} disabled={!result?.hasPreviousPage}><ArrowLeft size={13} /> Previous</button>
              <span>Page {result?.page ?? page}{result?.totalPages ? ` of ${result.totalPages}` : ''}</span>
              <button type="button" onClick={() => setPage((current) => current + 1)} disabled={!result?.hasNextPage}>Next <ArrowRight size={13} /></button>
            </div>
          </div>
        </>}
      </div>

      {selectedActivity && <div className="ledger-modal-backdrop" role="presentation" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setSelectedActivity(null)
      }}>
        <section className="ledger-details audit-details" role="dialog" aria-modal="true" aria-labelledby="audit-details-title">
          <div className="ledger-details-heading">
            <div><span className="section-label">ACTIVITY DETAILS</span><h2 id="audit-details-title">{readable(selectedActivity.action)}</h2></div>
            <button type="button" className="icon-button" aria-label="Close activity details" onClick={() => setSelectedActivity(null)}><X size={16} /></button>
          </div>
          <dl>
            <div><dt>Activity ID</dt><dd><code>{selectedActivity.id}</code></dd></div>
            <div><dt>User</dt><dd>{selectedActivity.actorName ?? 'Unidentified user'}{selectedActivity.actorUserId && <small>{selectedActivity.actorUserId}</small>}</dd></div>
            <div><dt>Role</dt><dd>{readable(selectedActivity.actorRole)}</dd></div>
            <div><dt>Organization</dt><dd>{scope === 'organization' ? 'Current organization' : selectedActivity.organizationName ?? 'Platform'}</dd></div>
            <div><dt>Module</dt><dd>{readable(selectedActivity.module)}</dd></div>
            <div><dt>Resource ID</dt><dd>{selectedActivity.resourceId ?? '—'}</dd></div>
            <div><dt>Date &amp; time</dt><dd>{displayDate(selectedActivity.occurredAt)}</dd></div>
            <div><dt>Status</dt><dd>{readable(selectedActivity.status)}</dd></div>
            {Object.entries(selectedActivity.metadata).map(([key, value]) => <div key={key}>
              <dt>{readable(key)}</dt><dd>{typeof value === 'string' ? value : JSON.stringify(value)}</dd>
            </div>)}
          </dl>
        </section>
      </div>}
    </section>
  )
}
