import { useEffect, useState, type FormEvent } from 'react'
import { Building2, Save, UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../services/api'

interface OrganizationSettingsData {
  name: string
  organizationId: string
  status: 'active' | 'suspended'
}

export function OrganizationSettings() {
  const { user, organizationName, updateOrganizationName } = useAuth()
  const [settings, setSettings] = useState<OrganizationSettingsData | null>(null)
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const canEdit = user?.role === 'ORG_ADMIN'

  useEffect(() => {
    let active = true
    apiRequest<{ organization: OrganizationSettingsData }>('/organization/settings')
      .then(({ organization }) => {
        if (active) {
          setSettings(organization)
          setName(organization.name)
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load organization settings')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest<{ organization: OrganizationSettingsData }>('/organization/settings', {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      })
      setSettings(result.organization)
      setName(result.organization.name)
      updateOrganizationName(result.organization.name)
      setNotice('Organization settings saved.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save organization settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div><span className="section-label">WORKSPACE</span><h1>Organization settings</h1><p>Review your organization profile and account access.</p></div>
      </div>
      {notice && <div className="platform-notice" role="status">{notice}</div>}
      {error && <div className="analytics-error" role="alert"><strong>Settings unavailable</strong><span>{error}</span></div>}
      {loading && <div className="analytics-state" role="status"><span className="loader" /> Loading organization settings…</div>}
      {!loading && settings && (
        <div className="settings-grid">
          <section className="chart-panel settings-panel">
            <div className="panel-heading"><div><span className="panel-kicker">ORGANIZATION PROFILE</span><h2>Workspace details</h2></div><Building2 size={17} /></div>
            <form className="resource-form settings-form" onSubmit={(event) => void saveSettings(event)}>
              <label htmlFor="settings-organization-name">Organization name
                <input id="settings-organization-name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={120} disabled={!canEdit || saving} required />
              </label>
              <label htmlFor="settings-organization-id">Organization ID
                <input id="settings-organization-id" value={settings.organizationId} readOnly />
              </label>
              <div className="settings-meta"><span>Status</span><span className="status-pill status-active">{settings.status}</span></div>
              {canEdit
                ? <button className="resource-add-button" type="submit" disabled={saving || name.trim() === settings.name}>{saving ? 'Saving…' : <><Save size={14} /> Save changes</>}</button>
                : <p className="settings-readonly-note">Only an Organization Admin can update the organization profile.</p>}
            </form>
          </section>
          <section className="chart-panel settings-panel">
            <div className="panel-heading"><div><span className="panel-kicker">YOUR ACCOUNT</span><h2>Signed-in user</h2></div><UserRound size={17} /></div>
            <dl className="settings-account-details">
              <div><dt>Name</dt><dd>{user?.name}</dd></div>
              <div><dt>Email</dt><dd>{user?.email}</dd></div>
              <div><dt>Role</dt><dd>{user?.role.replaceAll('_', ' ')}</dd></div>
              <div><dt>Workspace</dt><dd>{organizationName || settings.name}</dd></div>
            </dl>
          </section>
        </div>
      )}
    </>
  )
}
