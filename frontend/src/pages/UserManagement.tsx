import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Search, ShieldCheck, UserRound, Users } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../services/api'
import type { OrganizationSummary } from '../types/platform'
import type { ManagedUser, ManagedUserDetails, ManagedUserRole, UserPage, UserStatistics } from '../types/userManagement'

const roles: ManagedUserRole[] = ['SUPER_ADMIN', 'ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER']

function roleLabel(role: string | null): string {
  return role ? role.replaceAll('_', ' ') : 'Unknown'
}

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleString() : 'Not available'
}

export function UserManagement() {
  const { userId } = useParams()
  const { user: currentUser } = useAuth()
  const [statistics, setStatistics] = useState<UserStatistics | null>(null)
  const [organizations, setOrganizations] = useState<OrganizationSummary[]>([])
  const [data, setData] = useState<UserPage | null>(null)
  const [details, setDetails] = useState<ManagedUserDetails | null>(null)
  const [search, setSearch] = useState('')
  const [organizationId, setOrganizationId] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('createdAt')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [roleTarget, setRoleTarget] = useState<ManagedUser | null>(null)
  const [nextRole, setNextRole] = useState<ManagedUserRole>('VIEWER')
  const [statusTarget, setStatusTarget] = useState<ManagedUser | null>(null)

  const loadUsers = useCallback(async () => {
    const query = new URLSearchParams({ page: String(page), limit: '20', sort, order })
    if (search.trim()) query.set('search', search.trim())
    if (organizationId) query.set('organizationId', organizationId)
    if (role) query.set('role', role)
    if (status) query.set('status', status)
    return apiRequest<UserPage>(`/super-admin/users?${query}`)
  }, [order, organizationId, page, role, search, sort, status])

  const refreshUsers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await loadUsers())
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load users')
    } finally {
      setLoading(false)
    }
  }, [loadUsers])

  const loadOrganizations = useCallback(async () => {
    const firstPage = await apiRequest<{ organizations: OrganizationSummary[]; totalPages: number }>('/super-admin/organizations?limit=100&page=1')
    if (firstPage.totalPages <= 1) return firstPage.organizations
    const remainingPages = await Promise.all(Array.from({ length: firstPage.totalPages - 1 }, (_, index) =>
      apiRequest<{ organizations: OrganizationSummary[] }>(`/super-admin/organizations?limit=100&page=${index + 2}`)))
    return [...firstPage.organizations, ...remainingPages.flatMap((result) => result.organizations)]
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    if (userId) {
      apiRequest<ManagedUserDetails>(`/super-admin/users/${encodeURIComponent(userId)}`)
        .then((result) => { if (active) { setDetails(result); setError('') } })
        .catch((requestError: unknown) => { if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load user details') })
        .finally(() => { if (active) setLoading(false) })
    } else {
      Promise.all([
        loadUsers(),
        apiRequest<UserStatistics>('/super-admin/users/statistics'),
        loadOrganizations(),
      ])
        .then(([users, stats, orgs]) => {
          if (active) {
            setData(users)
            setStatistics(stats)
            setOrganizations(orgs)
            setError('')
          }
        })
        .catch((requestError: unknown) => { if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load user management data') })
        .finally(() => { if (active) setLoading(false) })
    }
    return () => { active = false }
  }, [loadOrganizations, loadUsers, userId])

  async function saveRole() {
    if (!roleTarget) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/super-admin/users/${encodeURIComponent(roleTarget.id)}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      })
      setRoleTarget(null)
      setNotice(`${roleTarget.name}'s role was updated.`)
      await refreshUsers()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update user role')
    } finally {
      setSaving(false)
    }
  }

  async function saveStatus() {
    if (!statusTarget) return
    const isActive = !statusTarget.isActive
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/super-admin/users/${encodeURIComponent(statusTarget.id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      })
      setStatusTarget(null)
      setNotice(`${statusTarget.name}'s account was ${isActive ? 'activated' : 'deactivated'}.`)
      await refreshUsers()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update account status')
    } finally {
      setSaving(false)
    }
  }

  if (userId) {
    return <UserDetails data={details} loading={loading} error={error} />
  }

  return (
    <>
      <div className="page-heading">
        <div><span className="section-label">PLATFORM MANAGEMENT</span><h1>User management</h1><p>Review accounts, organization access, and assigned platform roles.</p></div>
      </div>
      {notice && <div className="platform-notice" role="status">{notice}</div>}
      {error && <div className="analytics-error" role="alert"><strong>User management unavailable</strong><span>{error}</span></div>}
      <section className="metric-grid platform-metric-grid user-statistics" aria-label="User statistics">
        <UserMetric label="Total users" value={statistics?.totalUsers} icon={<Users size={16} />} />
        <UserMetric label="Active users" value={statistics?.activeUsers} icon={<UserRound size={16} />} />
        <UserMetric label="Inactive users" value={statistics?.inactiveUsers} icon={<UserRound size={16} />} />
        <UserMetric label="Super Admins" value={statistics?.superAdmins} icon={<ShieldCheck size={16} />} />
        <UserMetric label="Organization Admins" value={statistics?.organizationAdmins} icon={<ShieldCheck size={16} />} />
        <UserMetric label="Pending invitations" value={statistics?.pendingInvitations} icon={<Users size={16} />} />
      </section>
      <section className="resource-analytics-panel platform-table-panel">
        <div className="platform-filter-row user-filter-row">
          <label className="platform-search" htmlFor="managed-user-search"><Search size={15} /><input id="managed-user-search" value={search} maxLength={120} onChange={(event) => { setPage(1); setSearch(event.target.value) }} placeholder="Search name or email" /></label>
          <label className="user-filter">Organization
            <select value={organizationId} onChange={(event) => { setPage(1); setOrganizationId(event.target.value) }}>
              <option value="">All organizations</option>
              {organizations.map((organization) => <option key={organization.organizationId} value={organization.organizationId}>{organization.name}</option>)}
            </select>
          </label>
          <label className="user-filter">Role
            <select value={role} onChange={(event) => { setPage(1); setRole(event.target.value) }}>
              <option value="">All roles</option>{roles.map((item) => <option key={item} value={item}>{roleLabel(item)}</option>)}
            </select>
          </label>
          <label className="user-filter">Status
            <select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value) }}>
              <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
            </select>
          </label>
          <label className="user-filter">Sort by
            <select value={sort} onChange={(event) => { setPage(1); setSort(event.target.value) }}>
              <option value="createdAt">Registration date</option><option value="name">Name</option><option value="email">Email</option>
            </select>
          </label>
          <label className="user-filter">Order
            <select value={order} onChange={(event) => { setPage(1); setOrder(event.target.value as 'asc' | 'desc') }}>
              <option value="desc">Descending</option><option value="asc">Ascending</option>
            </select>
          </label>
        </div>
        {loading && <div className="analytics-state" role="status"><span className="loader" /> Loading users…</div>}
        {!loading && data?.users.length === 0 && <div className="empty-state">No users match the selected search and filters.</div>}
        {!loading && data && data.users.length > 0 && <div className="table-scroll">
          <table className="platform-table managed-users-table">
            <thead><tr><th>User</th><th>Organization</th><th>Role</th><th>Registered</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{data.users.map((managedUser) => {
              const isSelf = managedUser.id === currentUser?.id
              return <tr key={managedUser.id}>
                <td><strong>{managedUser.name}</strong><small>{managedUser.email}</small></td>
                <td>{managedUser.organizationName ?? (managedUser.role === 'SUPER_ADMIN' ? 'Platform' : 'Not assigned')}</td>
                <td><span className="role-badge">{roleLabel(managedUser.role)}</span></td>
                <td>{formatDate(managedUser.createdAt)}</td>
                <td><span className={`status-pill ${managedUser.isActive ? 'status-active' : 'user-status-inactive'}`}>{managedUser.isActive ? 'Active' : 'Inactive'}</span></td>
                <td className="platform-row-actions">
                  <Link className="quiet-button platform-action-button" to={`/super-admin/users/${encodeURIComponent(managedUser.id)}`}>Details</Link>
                  {!isSelf && <>
                    <button type="button" className="quiet-button platform-action-button" onClick={() => { setRoleTarget(managedUser); setNextRole(managedUser.role ?? 'VIEWER') }}>Change role</button>
                    <button type="button" className="quiet-button platform-action-button" onClick={() => setStatusTarget(managedUser)}>{managedUser.isActive ? 'Deactivate' : 'Activate'}</button>
                  </>}
                </td>
              </tr>
            })}</tbody>
          </table>
        </div>}
        {data && data.total > 0 && <div className="platform-pagination">
          <span>{data.total.toLocaleString()} users · Page {data.page} of {Math.max(data.totalPages, 1)}</span>
          <div><button type="button" className="quiet-button" disabled={!data.hasPreviousPage} onClick={() => setPage((current) => current - 1)}>Previous</button>
            <button type="button" className="quiet-button" disabled={!data.hasNextPage} onClick={() => setPage((current) => current + 1)}>Next</button></div>
        </div>}
      </section>
      {roleTarget && <div className="ledger-modal-backdrop">
        <section className="resource-form-dialog" role="dialog" aria-modal="true" aria-labelledby="user-role-dialog-title">
          <div className="ledger-details-heading"><div><span className="section-label">ACCESS CONTROL</span><h2 id="user-role-dialog-title">Update user role</h2></div></div>
          <p className="user-dialog-copy">Choose the role for {roleTarget.name} ({roleTarget.email}).</p>
          <label className="user-dialog-label" htmlFor="managed-user-role">Assigned role
            <select id="managed-user-role" value={nextRole} onChange={(event) => setNextRole(event.target.value as ManagedUserRole)}>
              {roles.map((item) => <option key={item} value={item}>{roleLabel(item)}</option>)}
            </select>
          </label>
          <div className="resource-dialog-actions">
            <button type="button" className="quiet-button dialog-text-button" disabled={saving} onClick={() => setRoleTarget(null)}>Cancel</button>
            <button type="button" className="export-button dialog-text-button" disabled={saving || nextRole === roleTarget.role} onClick={() => void saveRole()}>{saving ? 'Saving…' : 'Save role'}</button>
          </div>
        </section>
      </div>}
      {statusTarget && <div className="ledger-modal-backdrop">
        <section className="resource-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="user-status-dialog-title">
          <div><span className="section-label">ACCOUNT ACCESS</span><h2 id="user-status-dialog-title">{statusTarget.isActive ? 'Deactivate account?' : 'Activate account?'}</h2></div>
          <p>{statusTarget.isActive
            ? `${statusTarget.name} will be signed out and will no longer be able to access LedgerGuard.`
            : `${statusTarget.name} will be able to sign in and access LedgerGuard again.`}</p>
          <div className="resource-dialog-actions">
            <button type="button" className="quiet-button dialog-text-button" disabled={saving} onClick={() => setStatusTarget(null)}>Cancel</button>
            <button type="button" className="export-button dialog-text-button" disabled={saving} onClick={() => void saveStatus()}>{saving ? 'Saving…' : statusTarget.isActive ? 'Deactivate account' : 'Activate account'}</button>
          </div>
        </section>
      </div>}
    </>
  )
}

function UserDetails({ data, loading, error }: { data: ManagedUserDetails | null; loading: boolean; error: string }) {
  return <>
    <div className="page-heading">
      <div><Link className="platform-back-link" to="/super-admin/users"><ArrowLeft size={15} /> Users</Link>
        <span className="section-label">USER PROFILE</span><h1>{data?.user.name ?? 'User details'}</h1><p>Account, organization, role, and administrative change history.</p></div>
    </div>
    {loading && <div className="analytics-state" role="status"><span className="loader" /> Loading user details…</div>}
    {error && <div className="analytics-error" role="alert"><strong>User details unavailable</strong><span>{error}</span></div>}
    {!loading && data && <>
      <section className="organization-detail-grid user-detail-grid">
        <article className="resource-analytics-panel organization-detail-card">
          <div className="resource-analytics-heading"><div><span className="panel-kicker">USER PROFILE</span><h2>Account information</h2></div></div>
          <dl className="organization-detail-list">
            <UserDetail label="Name" value={data.user.name} /><UserDetail label="Email" value={data.user.email} />
            <UserDetail label="Assigned role" value={roleLabel(data.user.role)} />
            <UserDetail label="Account status" value={<span className={`status-pill ${data.user.isActive ? 'status-active' : 'user-status-inactive'}`}>{data.user.isActive ? 'Active' : 'Inactive'}</span>} />
            <UserDetail label="Registered" value={formatDate(data.user.createdAt)} />
            <UserDetail label="Last login" value={formatDate(data.lastLogin)} />
          </dl>
        </article>
        <article className="resource-analytics-panel organization-detail-card">
          <div className="resource-analytics-heading"><div><span className="panel-kicker">ORGANIZATION</span><h2>Organization details</h2></div></div>
          {data.organization ? <dl className="organization-detail-list">
            <UserDetail label="Name" value={data.organization.name} /><UserDetail label="Organization ID" value={data.organization.organizationId} />
            <UserDetail label="Legal name" value={data.organization.legalName ?? 'Not provided'} />
            <UserDetail label="Location" value={[data.organization.city, data.organization.stateUt].filter(Boolean).join(', ') || 'Not provided'} />
            <UserDetail label="Status" value={data.organization.status} />
          </dl> : <div className="empty-state">This user is not associated with an organization.</div>}
        </article>
      </section>
      <section className="resource-analytics-panel platform-table-panel user-audit-panel">
        <div className="resource-analytics-heading"><div><span className="panel-kicker">ADMIN ACTION HISTORY</span><h2>Recent account changes</h2></div></div>
        {data.adminActions.length === 0 ? <div className="empty-state">No administrative changes have been recorded for this account.</div>
          : <div className="table-scroll"><table className="platform-table"><thead><tr><th>Action</th><th>Previous role</th><th>New role</th><th>Performed by</th><th>Date</th></tr></thead>
            <tbody>{data.adminActions.map((action, index) => <tr key={`${action.createdAt}-${index}`}><td>{action.action.replaceAll('_', ' ')}</td>
              <td>{roleLabel(action.previousRole)}</td><td>{roleLabel(action.newRole)}</td><td>{action.actorUserId}</td><td>{formatDate(action.createdAt)}</td></tr>)}</tbody></table></div>}
      </section>
    </>}
  </>
}

function UserDetail({ label, value }: { label: string; value: ReactNode }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>
}

function UserMetric({ label, value, icon }: { label: string; value: number | undefined; icon: ReactNode }) {
  return <article className="metric-card"><div className="metric-card-top"><span>{label}</span><span className="metric-icon">{icon}</span></div>
    <strong className="metric-value">{value === undefined ? '—' : value.toLocaleString()}</strong><span className="metric-foot">Current database records</span></article>
}
