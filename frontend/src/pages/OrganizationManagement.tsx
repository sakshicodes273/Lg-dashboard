import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Plus, Search, X } from 'lucide-react'
import { apiRequest } from '../services/api'
import type { OrganizationSummary } from '../types/platform'
import { OrganizationsTable } from './SuperAdminOverview'

interface OrganizationPage {
  organizations: OrganizationSummary[]
  page: number
  limit: number
  total: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export function OrganizationManagement() {
  const [data, setData] = useState<OrganizationPage | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState<'desc' | 'asc'>('desc')
  const [page, setPage] = useState(1)
  const [name, setName] = useState('')
  const [editingOrganization, setEditingOrganization] = useState<OrganizationSummary | null>(null)
  const [editedName, setEditedName] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [creating, setCreating] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const fetchOrganizations = useCallback(async () => {
    const query = new URLSearchParams({ page: String(page), limit: '10', sort })
    if (search.trim()) query.set('search', search.trim())
    if (status) query.set('status', status)
    return apiRequest<OrganizationPage>(`/super-admin/organizations?${query}`)
  }, [page, search, sort, status])

  const loadOrganizations = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await fetchOrganizations())
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load organizations')
    } finally {
      setLoading(false)
    }
  }, [fetchOrganizations])

  useEffect(() => {
    let active = true
    fetchOrganizations()
      .then((result) => {
        if (active) {
          setData(result)
          setError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load organizations')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [fetchOrganizations])

  async function createOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCreating(true)
    setError('')
    setNotice('')
    try {
      await apiRequest('/super-admin/organizations', {
        method: 'POST',
        body: JSON.stringify({ name }),
      })
      setName('')
      setNotice('Organization created.')
      setPage(1)
      await loadOrganizations()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to create organization')
    } finally {
      setCreating(false)
    }
  }

  async function toggleStatus(organization: OrganizationSummary) {
    setError('')
    setNotice('')
    const status = organization.status === 'active' ? 'suspended' : 'active'
    try {
      await apiRequest(`/super-admin/organizations/${organization.organizationId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setNotice(`${organization.name} ${status === 'active' ? 'activated' : 'suspended'}.`)
      await loadOrganizations()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update organization')
    }
  }

  async function renameOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingOrganization) return
    setSavingEdit(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/super-admin/organizations/${editingOrganization.organizationId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editedName }),
      })
      setNotice(`${editingOrganization.name} renamed.`)
      setEditingOrganization(null)
      await loadOrganizations()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to rename organization')
    } finally {
      setSavingEdit(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div><span className="section-label">PLATFORM MANAGEMENT</span><h1>Organizations</h1><p>Create and manage organization access across LedgerGuard.</p></div>
      </div>
      <form className="organization-create-form" onSubmit={createOrganization}>
        <label htmlFor="organization-name">Create an organization</label>
        <input id="organization-name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={120} placeholder="Organization name" required />
        <button className="export-button" type="submit" disabled={creating}><Plus size={15} />{creating ? 'Creating…' : 'Create organization'}</button>
      </form>
      {notice && <div className="platform-notice" role="status">{notice}</div>}
      {error && <div className="analytics-error" role="alert"><strong>Request failed</strong><span>{error}</span></div>}
      <section className="resource-analytics-panel platform-table-panel">
        <div className="platform-filter-row">
          <label className="platform-search" htmlFor="organization-search"><Search size={15} /><input id="organization-search" aria-label="Search organizations" value={search} maxLength={120} onChange={(event) => { setLoading(true); setError(''); setPage(1); setSearch(event.target.value) }} placeholder="Search name or organization ID" /></label>
          <label className="platform-status-filter">Status
            <select value={status} onChange={(event) => { setLoading(true); setError(''); setPage(1); setStatus(event.target.value) }}>
              <option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option>
            </select>
          </label>
          <label className="platform-status-filter">Registration date
            <select aria-label="Sort registration date" value={sort} onChange={(event) => { setLoading(true); setError(''); setPage(1); setSort(event.target.value as 'asc' | 'desc') }}>
              <option value="desc">Newest first</option><option value="asc">Oldest first</option>
            </select>
          </label>
        </div>
        {loading && <div className="analytics-state" role="status"><span className="loader" /> Loading organizations…</div>}
        {!loading && data && <OrganizationsTable
          organizations={data.organizations}
          onToggleStatus={(organization) => void toggleStatus(organization)}
          onEdit={(organization) => { setEditingOrganization(organization); setEditedName(organization.name) }}
        />}
        {data && !loading && data.total > 0 && (
          <div className="platform-pagination">
            <span>{data.total.toLocaleString()} organizations · Page {data.page} of {Math.max(data.totalPages, 1)}</span>
            <div>
              <button type="button" className="quiet-button" disabled={!data.hasPreviousPage} onClick={() => { setLoading(true); setError(''); setPage((current) => current - 1) }}>Previous</button>
              <button type="button" className="quiet-button" disabled={!data.hasNextPage} onClick={() => { setLoading(true); setError(''); setPage((current) => current + 1) }}>Next</button>
            </div>
          </div>
        )}
      </section>
      {editingOrganization && (
        <div className="ledger-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingEdit) setEditingOrganization(null) }}>
          <section className="resource-form-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-organization-title">
            <div className="ledger-details-heading">
              <div><span className="section-label">ORGANIZATION PROFILE</span><h2 id="edit-organization-title">Edit organization</h2></div>
              <button type="button" className="icon-button" aria-label="Close dialog" disabled={savingEdit} onClick={() => setEditingOrganization(null)}><X size={18} /></button>
            </div>
            <form className="resource-form" onSubmit={renameOrganization}>
              <label htmlFor="edited-organization-name">Organization name
                <input id="edited-organization-name" value={editedName} onChange={(event) => setEditedName(event.target.value)} minLength={2} maxLength={120} required />
              </label>
              <div className="resource-dialog-actions">
                <button type="button" className="quiet-button" disabled={savingEdit} onClick={() => setEditingOrganization(null)}>Cancel</button>
                <button type="submit" className="export-button" disabled={savingEdit}>{savingEdit ? 'Saving…' : 'Save changes'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
