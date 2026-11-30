import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Boxes, Pencil, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'
import { apiRequest } from '../services/api'
import type { ResourceType } from '../types/analytics'
import type { ManagedResource, ManagedResourceInput, ManagedResourceStatus } from '../types/resources'

const resourceTypes: ResourceType[] = ['compute', 'storage', 'api_requests', 'network']

const resourceTypeLabels: Record<ResourceType, string> = {
  compute: 'Compute',
  storage: 'Storage',
  api_requests: 'API requests',
  network: 'Network',
}

const emptyForm: ManagedResourceInput = {
  name: '',
  resourceType: 'compute',
  description: '',
  status: 'active',
}

export function Resources() {
  const [resources, setResources] = useState<ManagedResource[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [editing, setEditing] = useState<ManagedResource | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<ManagedResourceInput>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<ManagedResource | null>(null)
  const [deletePending, setDeletePending] = useState(false)

  function refreshResources() {
    setLoading(true)
    setLoadError(null)
    setRefreshKey((current) => current + 1)
  }

  useEffect(() => {
    const controller = new AbortController()
    apiRequest<{ resources: ManagedResource[] }>('/resources', { signal: controller.signal })
      .then(({ resources: loadedResources }) => setResources(loadedResources))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : 'Unable to load resources')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [refreshKey])

  const filteredResources = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase()
    return resources.filter((resource) => {
      const matchesQuery = !normalizedQuery
        || resource.name.toLocaleLowerCase().includes(normalizedQuery)
        || resource.description.toLocaleLowerCase().includes(normalizedQuery)
      return matchesQuery
        && (!typeFilter || resource.resourceType === typeFilter)
        && (!statusFilter || resource.status === statusFilter)
    })
  }, [resources, query, typeFilter, statusFilter])

  function openCreateForm() {
    setFormError(null)
    setEditing(null)
    setForm(emptyForm)
    setFormOpen(true)
  }

  function openEditForm(resource: ManagedResource) {
    setFormError(null)
    setEditing(resource)
    setForm({
      name: resource.name,
      resourceType: resource.resourceType,
      description: resource.description,
      status: resource.status,
    })
    setFormOpen(true)
  }

  function closeForm() {
    if (saving) return
    setFormOpen(false)
    setEditing(null)
    setForm(emptyForm)
  }

  async function saveResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      const input: ManagedResourceInput = {
        name: form.name.trim(),
        resourceType: form.resourceType,
        description: form.description.trim(),
        ...(form.status ? { status: form.status } : {}),
      }
      if (editing) {
        await apiRequest(`/resources/${encodeURIComponent(editing._id)}`, {
          method: 'PATCH',
          body: JSON.stringify(input),
        })
      } else {
        await apiRequest('/resources', {
          method: 'POST',
          body: JSON.stringify(input),
        })
      }
      setFormOpen(false)
      setEditing(null)
      setForm(emptyForm)
      refreshResources()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to save resource')
    } finally {
      setSaving(false)
    }
  }

  async function deleteResource() {
    if (!deleting) return
    setDeletePending(true)
    setDeleteError(null)
    try {
      await apiRequest<void>(`/resources/${encodeURIComponent(deleting._id)}`, { method: 'DELETE' })
      setDeleting(null)
      refreshResources()
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Unable to delete resource')
    } finally {
      setDeletePending(false)
    }
  }

  const activeCount = resources.filter((resource) => resource.status === 'active').length

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="section-label">WORKSPACE</span>
          <h1>Resources</h1>
          <p>Manage the resources your organization tracks and reviews.</p>
        </div>
        <div className="heading-actions">
          <button className="quiet-button" type="button" onClick={refreshResources} title="Refresh resources" disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button className="resource-add-button" type="button" onClick={openCreateForm}>
            <Plus size={15} /> Add resource
          </button>
        </div>
      </div>

      <div className="resource-summary-grid" aria-label="Resource summary">
        <section className="resource-summary-card">
          <span>Total resources</span>
          <strong>{resources.length}</strong>
          <small>Catalogued in this workspace</small>
        </section>
        <section className="resource-summary-card">
          <span>Active resources</span>
          <strong>{activeCount}</strong>
          <small>Available for ongoing tracking</small>
        </section>
        <section className="resource-summary-card resource-summary-note">
          <Boxes size={18} />
          <p>Catalog changes do not modify historical usage or billing records.</p>
        </section>
      </div>

      <section className="resource-panel" aria-label="Managed resources">
        <div className="resource-panel-toolbar">
          <div className="ledger-toolbar-title">
            <h2>Resource catalog</h2>
            <span>{filteredResources.length} of {resources.length} resources</span>
          </div>
          <div className="resource-filters">
            <label className="resource-search">
              <span className="sr-only">Search resources</span>
              <Search size={15} aria-hidden="true" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search resources" />
            </label>
            <label>
              <span className="sr-only">Filter by type</span>
              <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                <option value="">All types</option>
                {resourceTypes.map((type) => <option key={type} value={type}>{resourceTypeLabels[type]}</option>)}
              </select>
            </label>
            <label>
              <span className="sr-only">Filter by status</span>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
          </div>
        </div>

        {loadError && (
          <div className="ledger-state ledger-error" role="alert">
            <strong>Couldn&apos;t load resources</strong>
            <span>{loadError}</span>
            <button type="button" onClick={refreshResources}>Try again</button>
          </div>
        )}
        {!loadError && loading && <div className="ledger-state" role="status"><span className="loader" /> Loading resources…</div>}
        {!loadError && !loading && filteredResources.length === 0 && (
          <div className="ledger-state ledger-empty">
            <strong>{resources.length === 0 ? 'No resources yet' : 'No resources match your filters'}</strong>
            <span>{resources.length === 0 ? 'Add a resource to start organizing your workspace.' : 'Try a different search or filter.'}</span>
            {resources.length === 0 && <button type="button" onClick={openCreateForm}>Add your first resource</button>}
          </div>
        )}
        {!loadError && !loading && filteredResources.length > 0 && (
          <div className="resource-table-scroll">
            <table className="resource-table">
              <thead>
                <tr>
                  <th scope="col">Resource</th>
                  <th scope="col">Type</th>
                  <th scope="col">Status</th>
                  <th scope="col">Created</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {filteredResources.map((resource) => (
                  <tr key={resource._id}>
                    <td>
                      <strong>{resource.name}</strong>
                      <span>{resource.description || 'No description'}</span>
                    </td>
                    <td><span className={`resource-type-icon resource-type-${resource.resourceType}`}><Boxes size={14} /></span>{resourceTypeLabels[resource.resourceType]}</td>
                    <td><span className={`resource-status resource-status-${resource.status}`}><i />{resource.status}</span></td>
                    <td><time dateTime={resource.createdAt}>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(resource.createdAt))}</time></td>
                    <td className="resource-row-actions">
                      <button type="button" className="resource-action-button" onClick={() => openEditForm(resource)} aria-label={`Edit ${resource.name}`}><Pencil size={14} /></button>
                      <button type="button" className="resource-action-button resource-delete-button" onClick={() => { setDeleteError(null); setDeleting(resource) }} aria-label={`Delete ${resource.name}`}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {formOpen && (
        <ResourceFormDialog
          editing={editing}
          form={form}
          error={formError}
          saving={saving}
          onClose={closeForm}
          onSubmit={saveResource}
          onChange={setForm}
        />
      )}
      {deleting && (
        <div className="ledger-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !deletePending) setDeleting(null) }}>
          <section className="resource-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-resource-title">
            <div className="ledger-details-heading">
              <div><span className="section-label">REMOVE RESOURCE</span><h2 id="delete-resource-title">Delete {deleting.name}?</h2></div>
              <button type="button" className="icon-button" disabled={deletePending} onClick={() => setDeleting(null)} aria-label="Close delete confirmation"><X size={18} /></button>
            </div>
            <p>This removes the resource from the catalog. Historical usage and billing records will remain unchanged.</p>
            {deleteError && <div className="form-error" role="alert">{deleteError}</div>}
            <div className="resource-dialog-actions">
              <button type="button" className="quiet-button" disabled={deletePending} onClick={() => setDeleting(null)}>Cancel</button>
              <button type="button" className="resource-danger-button" disabled={deletePending} onClick={() => void deleteResource()}>
                {deletePending ? 'Deleting…' : 'Delete resource'}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  )
}

function ResourceFormDialog({
  editing,
  form,
  error,
  saving,
  onClose,
  onSubmit,
  onChange,
}: {
  editing: ManagedResource | null
  form: ManagedResourceInput
  error: string | null
  saving: boolean
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onChange: (value: ManagedResourceInput) => void
}) {
  return (
    <div className="ledger-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="resource-form-dialog" role="dialog" aria-modal="true" aria-labelledby="resource-form-title">
        <div className="ledger-details-heading">
          <div><span className="section-label">RESOURCE CATALOG</span><h2 id="resource-form-title">{editing ? 'Edit resource' : 'Add resource'}</h2></div>
          <button type="button" className="icon-button" disabled={saving} onClick={onClose} aria-label="Close resource form"><X size={18} /></button>
        </div>
        <form className="resource-form" onSubmit={onSubmit}>
          <label>
            Name
            <input autoFocus required maxLength={120} value={form.name} onChange={(event) => onChange({ ...form, name: event.target.value })} placeholder="e.g. Production API" />
          </label>
          <label>
            Resource type
            <select value={form.resourceType} onChange={(event) => onChange({ ...form, resourceType: event.target.value as ResourceType })}>
              {resourceTypes.map((type) => <option key={type} value={type}>{resourceTypeLabels[type]}</option>)}
            </select>
          </label>
          <label>
            Description <span>Optional</span>
            <textarea maxLength={500} rows={3} value={form.description} onChange={(event) => onChange({ ...form, description: event.target.value })} placeholder="Add helpful context for your team" />
          </label>
          {editing && (
            <label>
              Status
              <select value={form.status ?? 'active'} onChange={(event) => onChange({ ...form, status: event.target.value as ManagedResourceStatus })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
          )}
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="resource-dialog-actions">
            <button type="button" className="quiet-button" disabled={saving} onClick={onClose}>Cancel</button>
            <button type="submit" className="resource-add-button" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create resource'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}
