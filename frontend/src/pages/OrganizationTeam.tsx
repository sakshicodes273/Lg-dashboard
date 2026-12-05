import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Copy, MailPlus, Search, ShieldCheck, UserRoundMinus, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../services/api'
import type { User } from '../types/auth'

type OrganizationRole = Exclude<User['role'], 'SUPER_ADMIN'>
type TeamView = 'members' | 'invitations'

interface TeamMember {
  id: string
  name: string
  email: string
  role: User['role'] | null
  isActive: boolean
  createdAt: string
}

interface TeamPageData {
  members: TeamMember[]
  page: number
  limit: number
  total: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

interface Invitation {
  id: string
  email: string
  role: OrganizationRole
  status: 'pending' | 'accepted' | 'revoked' | 'expired'
  expiresAt: string
  createdAt: string
}

const roles: OrganizationRole[] = ['ORG_ADMIN', 'BILLING_MANAGER', 'DEVELOPER', 'VIEWER']

function roleLabel(role: string | null): string {
  return role ? role.replaceAll('_', ' ') : 'Unknown'
}

export function OrganizationTeam({ view }: { view: TeamView }) {
  const { user } = useAuth()
  const [membersData, setMembersData] = useState<TeamPageData | null>(null)
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [roleDrafts, setRoleDrafts] = useState<Record<string, OrganizationRole>>({})
  const [email, setEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<OrganizationRole>('DEVELOPER')
  const [inviteLink, setInviteLink] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const isAdmin = user?.role === 'ORG_ADMIN'

  const loadMembers = useCallback(async () => {
    const query = new URLSearchParams({ page: String(page), limit: '20' })
    if (search.trim()) query.set('search', search.trim())
    setError('')
    try {
      setMembersData(await apiRequest<TeamPageData>(`/organization/team?${query}`))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load team members')
    } finally {
      setLoading(false)
    }
  }, [page, search])

  const loadInvitations = useCallback(async () => {
    setError('')
    try {
      const result = await apiRequest<{ invitations: Invitation[] }>('/organization/team/invitations')
      setInvitations(result.invitations)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load invitations')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    if (view === 'members') {
      const query = new URLSearchParams({ page: String(page), limit: '20' })
      if (search.trim()) query.set('search', search.trim())
      apiRequest<TeamPageData>(`/organization/team?${query}`)
        .then((result) => {
          if (active) {
            setMembersData(result)
            setError('')
          }
        })
        .catch((requestError: unknown) => {
          if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load team members')
        })
        .finally(() => { if (active) setLoading(false) })
    } else if (isAdmin) {
      apiRequest<{ invitations: Invitation[] }>('/organization/team/invitations')
        .then((result) => {
          if (active) {
            setInvitations(result.invitations)
            setError('')
          }
        })
        .catch((requestError: unknown) => {
          if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load invitations')
        })
        .finally(() => { if (active) setLoading(false) })
    }
    return () => { active = false }
  }, [isAdmin, page, search, view])

  async function saveRole(member: TeamMember) {
    const role = roleDrafts[member.id]
    if (!role || role === member.role) return
    setError('')
    setNotice('')
    try {
      await apiRequest(`/organization/team/${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      })
      setRoleDrafts((drafts) => {
        const next = { ...drafts }
        delete next[member.id]
        return next
      })
      setNotice(`${member.name}'s role was updated.`)
      await loadMembers()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update member role')
    }
  }

  async function removeMember(member: TeamMember) {
    if (!window.confirm(`Remove ${member.name} from this organization?`)) return
    setError('')
    setNotice('')
    try {
      await apiRequest<void>(`/organization/team/${encodeURIComponent(member.id)}`, { method: 'DELETE' })
      setNotice(`${member.name} was removed from the organization.`)
      await loadMembers()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to remove member')
    }

    async function toggleMemberStatus(member: TeamMember) {
      const isActive = !member.isActive
      if (!window.confirm(`${isActive ? 'Activate' : 'Deactivate'} ${member.name}'s account?`)) return
      setError('')
      setNotice('')
      try {
        await apiRequest(`/organization/team/${encodeURIComponent(member.id)}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ isActive }),
        })
        setNotice(`${member.name}'s account was ${isActive ? 'activated' : 'deactivated'}.`)
        await loadMembers()
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Unable to update account status')
      }
    }
  }

  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    setInviteLink('')
    try {
      const result = await apiRequest<{ invitation: Invitation; token: string }>('/organization/team/invitations', {
        method: 'POST',
        body: JSON.stringify({ email, role: inviteRole }),
      })
      const url = new URL('/accept-invitation', window.location.origin)
      url.searchParams.set('token', result.token)
      setInviteLink(url.toString())
      setEmail('')
      setNotice('Invitation link created. Copy it and send it to the invited person; LedgerGuard has not emailed it.')
      await loadInvitations()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create invitation')
    } finally {
      setSaving(false)
    }
  }

  async function copyInvitationLink() {
    if (!inviteLink) return
    try {
      await navigator.clipboard.writeText(inviteLink)
      setNotice('Invitation link copied.')
    } catch {
      setError('Clipboard access is unavailable. Select and copy the invitation link below.')
    }
  }

  async function revokeInvitation(invitation: Invitation) {
    setError('')
    setNotice('')
    try {
      await apiRequest<void>(`/organization/team/invitations/${encodeURIComponent(invitation.id)}`, { method: 'DELETE' })
      setNotice(`Invitation for ${invitation.email} was revoked.`)
      await loadInvitations()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to revoke invitation')
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="section-label">WORKSPACE MANAGEMENT</span>
          <h1>{view === 'members' ? 'Team members' : 'Member invitations'}</h1>
          <p>{view === 'members'
            ? 'Search the employee directory and manage organization membership.'
            : 'Create and track secure, expiring invitations for your organization.'}</p>
        </div>
      </div>
      {notice && <div className="platform-notice" role="status">{notice}</div>}
      {error && <div className="analytics-error" role="alert"><strong>Workspace request failed</strong><span>{error}</span></div>}

      {view === 'members' && (
        <section className="resource-analytics-panel platform-table-panel team-panel">
          <div className="platform-filter-row">
            <div className="team-panel-title"><Users size={16} /><strong>Employee directory</strong></div>
            <label className="platform-search" htmlFor="team-search"><Search size={15} /><input id="team-search" value={search} onChange={(event) => { setLoading(true); setPage(1); setSearch(event.target.value) }} placeholder="Search name or email" /></label>
          </div>
          {loading && <div className="analytics-state" role="status"><span className="loader" /> Loading team members…</div>}
          {!loading && membersData?.members.length === 0 && <div className="empty-state">No organization members match this search.</div>}
          {!loading && membersData && membersData.members.length > 0 && (
            <div className="team-table-scroll">
              <table className="platform-table team-table">
                <thead><tr><th>Member</th><th>Role</th><th>Status</th><th>Joined</th>{isAdmin && <th>Actions</th>}</tr></thead>
                <tbody>
                  {membersData.members.map((member) => {
                    const selectedRole = roleDrafts[member.id] ?? member.role ?? 'VIEWER'
                    const canEdit = isAdmin && member.id !== user?.id
                    return (
                      <tr key={member.id}>
                        <td><strong>{member.name}</strong><small>{member.email}</small></td>
                        <td>
                          {canEdit
                            ? <select aria-label={`Role for ${member.name}`} value={selectedRole} onChange={(event) => setRoleDrafts((drafts) => ({ ...drafts, [member.id]: event.target.value as OrganizationRole }))}>
                              {roles.map((role) => <option key={role} value={role}>{roleLabel(role)}</option>)}
                            </select>
                            : <span className="team-role">{roleLabel(member.role)}</span>}
                        </td>
                        <td><span className={`status-pill ${member.isActive ? 'status-active' : 'user-status-inactive'}`}>{member.isActive ? 'Active' : 'Inactive'}</span></td>
                        <td>{new Date(member.createdAt).toLocaleDateString()}</td>
                        {isAdmin && <td className="team-row-actions">
                          {canEdit && <>
                            {roleDrafts[member.id] && roleDrafts[member.id] !== member.role && <button type="button" className="quiet-button" onClick={() => void saveRole(member)}>Save role</button>}
                            <button type="button" className="quiet-button team-status-action" onClick={() => void toggleMemberStatus(member)}>{member.isActive ? 'Deactivate' : 'Activate'}</button>
                            <button type="button" className="resource-action-button resource-delete-button" aria-label={`Remove ${member.name}`} title="Remove member" onClick={() => void removeMember(member)}><UserRoundMinus size={15} /></button>
                          </>}
                        </td>}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {membersData && membersData.total > 0 && (
            <div className="platform-pagination">
              <span>{membersData.total.toLocaleString()} members · Page {membersData.page} of {Math.max(membersData.totalPages, 1)}</span>
              <div>
                <button type="button" className="quiet-button" disabled={!membersData.hasPreviousPage} onClick={() => { setLoading(true); setPage((current) => current - 1) }}>Previous</button>
                <button type="button" className="quiet-button" disabled={!membersData.hasNextPage} onClick={() => { setLoading(true); setPage((current) => current + 1) }}>Next</button>
              </div>
            </div>
          )}
          {!isAdmin && <p className="team-access-note"><ShieldCheck size={14} /> Only an Organization Admin can change member roles or remove members.</p>}
        </section>
      )}

      {view === 'invitations' && !isAdmin && (
        <div className="analytics-error" role="alert"><strong>Access restricted</strong><span>Only an Organization Admin can manage member invitations.</span></div>
      )}
      {view === 'invitations' && isAdmin && (
        <>
          <section className="chart-panel team-invite-panel">
            <div className="panel-heading"><div><span className="panel-kicker">INVITE A TEAM MEMBER</span><h2>Create invitation</h2></div><MailPlus size={17} /></div>
            <form className="team-invite-form" onSubmit={(event) => void createInvitation(event)}>
              <label htmlFor="invite-email">Email address<input id="invite-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required /></label>
              <label htmlFor="invite-role">Organization role<select id="invite-role" value={inviteRole} onChange={(event) => setInviteRole(event.target.value as OrganizationRole)}>{roles.map((role) => <option key={role} value={role}>{roleLabel(role)}</option>)}</select></label>
              <button type="submit" className="export-button" disabled={saving}>{saving ? 'Creating…' : 'Create invitation link'}</button>
            </form>
            {inviteLink && <div className="team-invite-link">
              <label htmlFor="invitation-link">Copy this link and send it to the invitee. It expires in 7 days and can be used once.
                <div><input id="invitation-link" value={inviteLink} readOnly onFocus={(event) => event.currentTarget.select()} /><button type="button" className="quiet-button" onClick={() => void copyInvitationLink()}><Copy size={14} /> Copy</button></div>
              </label>
            </div>}
          </section>
          <section className="resource-analytics-panel platform-table-panel team-panel">
            <div className="team-panel-title team-invitation-heading"><MailPlus size={16} /><strong>Recent invitations</strong></div>
            {loading && <div className="analytics-state" role="status"><span className="loader" /> Loading invitations…</div>}
            {!loading && invitations.length === 0 && <div className="empty-state">No invitations have been created for this organization.</div>}
            {!loading && invitations.length > 0 && <div className="team-table-scroll">
              <table className="platform-table team-table">
                <thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Expires</th><th>Action</th></tr></thead>
                <tbody>{invitations.map((invitation) => <tr key={invitation.id}>
                  <td><strong>{invitation.email}</strong></td>
                  <td>{roleLabel(invitation.role)}</td>
                  <td><span className={`status-pill team-invitation-${invitation.status}`}>{invitation.status}</span></td>
                  <td>{new Date(invitation.expiresAt).toLocaleDateString()}</td>
                  <td>{invitation.status === 'pending' && <button type="button" className="quiet-button" onClick={() => void revokeInvitation(invitation)}>Revoke</button>}</td>
                </tr>)}</tbody>
              </table>
            </div>}
          </section>
        </>
      )}
    </>
  )
}
