import { useEffect, useState, type FormEvent } from 'react'
import { Building2, Save, UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../services/api'

interface OrganizationSettingsData {
  name: string
  organizationId: string
  status: 'active' | 'suspended'
  legalName?: string
  address?: string
  city?: string
  stateUt?: string
  pinCode?: string
  gstin?: string
  pan?: string
  contactPhone?: string
}

type OrganizationProfileFields = Pick<OrganizationSettingsData,
  'name' | 'legalName' | 'address' | 'city' | 'stateUt' | 'pinCode' | 'gstin' | 'pan' | 'contactPhone'>

const profileFieldNames: (keyof OrganizationProfileFields)[] = [
  'name', 'legalName', 'address', 'city', 'stateUt', 'pinCode', 'gstin', 'pan', 'contactPhone',
]

const indiaStatesAndUnionTerritories = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan',
  'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
  'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
]

function profileFields(organization: OrganizationSettingsData): OrganizationProfileFields {
  return {
    name: organization.name,
    legalName: organization.legalName ?? '',
    address: organization.address ?? '',
    city: organization.city ?? '',
    stateUt: organization.stateUt ?? '',
    pinCode: organization.pinCode ?? '',
    gstin: organization.gstin ?? '',
    pan: organization.pan ?? '',
    contactPhone: organization.contactPhone ?? '',
  }
}

export function OrganizationSettings() {
  const { user, organizationName, updateOrganizationName } = useAuth()
  const [settings, setSettings] = useState<OrganizationSettingsData | null>(null)
  const [profile, setProfile] = useState<OrganizationProfileFields>({
    name: '',
    legalName: '',
    address: '',
    city: '',
    stateUt: '',
    pinCode: '',
    gstin: '',
    pan: '',
    contactPhone: '',
  })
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
          setProfile(profileFields(organization))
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
        body: JSON.stringify(profile),
      })
      setSettings(result.organization)
      setProfile(profileFields(result.organization))
      updateOrganizationName(result.organization.name)
      setNotice('Organization settings saved.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save organization settings')
    } finally {
      setSaving(false)
    }
  }

  const savedProfile = settings ? profileFields(settings) : null
  const hasChanges = savedProfile !== null && profileFieldNames.some((field) =>
    profile[field] !== savedProfile[field],
  )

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
                <input id="settings-organization-name" value={profile.name} onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))} minLength={2} maxLength={120} disabled={!canEdit || saving} required />
              </label>
              <fieldset className="india-profile-fields" disabled={!canEdit || saving}>
                <legend>Indian business details <span>Optional</span></legend>
                <label htmlFor="settings-legal-name">Legal business name
                  <input id="settings-legal-name" value={profile.legalName} onChange={(event) => setProfile((current) => ({ ...current, legalName: event.target.value }))} maxLength={120} />
                </label>
                <label htmlFor="settings-address">Business address
                  <textarea id="settings-address" value={profile.address} onChange={(event) => setProfile((current) => ({ ...current, address: event.target.value }))} maxLength={300} rows={3} />
                </label>
                <div className="india-profile-row">
                  <label htmlFor="settings-city">City
                    <input id="settings-city" value={profile.city} onChange={(event) => setProfile((current) => ({ ...current, city: event.target.value }))} maxLength={100} />
                  </label>
                  <label htmlFor="settings-state-ut">State / Union Territory
                    <select id="settings-state-ut" value={profile.stateUt} onChange={(event) => setProfile((current) => ({ ...current, stateUt: event.target.value }))}>
                      <option value="">Select a state or UT</option>
                      {indiaStatesAndUnionTerritories.map((state) => <option key={state} value={state}>{state}</option>)}
                    </select>
                  </label>
                </div>
                <label htmlFor="settings-pin-code">PIN code
                  <input id="settings-pin-code" inputMode="numeric" pattern="[1-9][0-9]{5}" title="Enter a valid six-digit Indian PIN code" value={profile.pinCode} onChange={(event) => setProfile((current) => ({ ...current, pinCode: event.target.value }))} maxLength={6} />
                </label>
                <div className="india-profile-row">
                  <label htmlFor="settings-gstin">GSTIN
                    <input id="settings-gstin" value={profile.gstin} onChange={(event) => setProfile((current) => ({ ...current, gstin: event.target.value.toUpperCase() }))} pattern="[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]" title="Enter a GSTIN in the standard 15-character format" maxLength={15} autoCapitalize="characters" />
                  </label>
                  <label htmlFor="settings-pan">PAN
                    <input id="settings-pan" value={profile.pan} onChange={(event) => setProfile((current) => ({ ...current, pan: event.target.value.toUpperCase() }))} pattern="[A-Z]{5}[0-9]{4}[A-Z]" title="Enter a PAN in the standard 10-character format" maxLength={10} autoCapitalize="characters" />
                  </label>
                </div>
                <label htmlFor="settings-contact-phone">Contact phone
                  <input id="settings-contact-phone" type="tel" autoComplete="tel" value={profile.contactPhone} onChange={(event) => setProfile((current) => ({ ...current, contactPhone: event.target.value }))} maxLength={32} />
                </label>
                <div className="settings-meta"><span>Business details format</span><strong>India</strong></div>
              </fieldset>
              <label htmlFor="settings-organization-id">Organization ID
                <input id="settings-organization-id" value={settings.organizationId} readOnly />
              </label>
              <div className="settings-meta"><span>Status</span><span className="status-pill status-active">{settings.status}</span></div>
              {canEdit
                ? <button className="resource-add-button" type="submit" disabled={saving || !hasChanges}>{saving ? 'Saving…' : <><Save size={14} /> Save changes</>}</button>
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
