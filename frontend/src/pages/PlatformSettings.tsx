import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Bell, Building2, Check, CreditCard, Save, Settings2, ShieldCheck } from 'lucide-react'
import { apiRequest } from '../services/api'
import type {
  PlatformSettings as Settings,
  PlatformSettingsCategory,
  PlatformSettingsResponse,
} from '../types/platformSettings'

const categories: Array<{ key: PlatformSettingsCategory; label: string; icon: typeof Building2 }> = [
  { key: 'general', label: 'General', icon: Building2 },
  { key: 'security', label: 'Security', icon: ShieldCheck },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'billing', label: 'Billing', icon: CreditCard },
  { key: 'system', label: 'System', icon: Settings2 },
]

function copySettings(settings: Settings): Settings {
  return {
    general: { ...settings.general },
    security: { ...settings.security },
    notifications: { ...settings.notifications },
    billing: { ...settings.billing },
    system: { ...settings.system },
  }
}

function sameSettings(left: Settings, right: Settings, category: PlatformSettingsCategory): boolean {
  return JSON.stringify(left[category]) === JSON.stringify(right[category])
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="platform-setting-field"><span>{label}{hint && <small>{hint}</small>}</span>{children}</label>
}

function Toggle({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label className={`platform-setting-toggle${disabled ? ' is-disabled' : ''}`}>
      <span><strong>{label}</strong><small>{description}</small></span>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
    </label>
  )
}

export function PlatformSettings() {
  const [saved, setSaved] = useState<Settings | null>(null)
  const [draft, setDraft] = useState<Settings | null>(null)
  const [metadata, setMetadata] = useState<PlatformSettingsResponse['metadata'] | null>(null)
  const [category, setCategory] = useState<PlatformSettingsCategory>('general')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    apiRequest<PlatformSettingsResponse>('/super-admin/settings')
      .then(({ settings, metadata: responseMetadata }) => {
        if (!active) return
        setSaved(copySettings(settings))
        setDraft(copySettings(settings))
        setMetadata(responseMetadata)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Unable to load platform settings')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  function update<K extends keyof Settings>(
    section: K,
    field: keyof Settings[K],
    value: Settings[K][keyof Settings[K]],
  ) {
    setNotice('')
    setDraft((current) => current
      ? { ...current, [section]: { ...current[section], [field]: value } }
      : current)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || !saved) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest<PlatformSettingsResponse>(`/super-admin/settings/${category}`, {
        method: 'PATCH',
        body: JSON.stringify(draft[category]),
      })
      const next = copySettings(result.settings)
      setSaved(next)
      setDraft(next)
      setMetadata(result.metadata)
      setNotice(`${categories.find((item) => item.key === category)?.label} settings saved.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save platform settings')
    } finally {
      setSaving(false)
    }
  }

  function cancel() {
    if (!saved) return
    setDraft((current) => current ? { ...current, [category]: { ...saved[category] } } : current)
    setError('')
    setNotice('')
  }

  const changed = Boolean(draft && saved && !sameSettings(draft, saved, category))
  const current = draft?.[category]

  return <>
    <div className="page-heading">
      <div><span className="section-label">PLATFORM CONTROL</span><h1>Platform settings</h1><p>Manage LedgerGuard defaults and platform-wide preferences.</p></div>
    </div>
    {notice && <div className="platform-notice" role="status"><Check size={14} />{notice}</div>}
    {error && <div className="analytics-error" role="alert"><strong>Settings unavailable</strong><span>{error}</span></div>}
    {loading && <div className="analytics-state" role="status"><span className="loader" /> Loading platform settings…</div>}
    {!loading && draft && saved && metadata && (
      <>
        <nav className="platform-settings-tabs" aria-label="Platform settings categories">
          {categories.map(({ key, label, icon: Icon }) => (
            <button type="button" key={key} className={category === key ? 'is-active' : ''} aria-current={category === key ? 'page' : undefined} onClick={() => { setCategory(key); setError(''); setNotice('') }}>
              <Icon size={15} />{label}
            </button>
          ))}
        </nav>

        <section className="resource-analytics-panel platform-settings-panel">
          <div className="resource-analytics-heading">
            <div><span className="panel-kicker">PLATFORM PREFERENCES</span><h2>{categories.find((item) => item.key === category)?.label}</h2></div>
            {saved && <span className="platform-setting-saved"><Check size={13} /> Saved configuration</span>}
          </div>
          <form className="platform-settings-form" onSubmit={(event) => void save(event)}>
            {category === 'general' && current && 'platformName' in current && (
              <div className="platform-settings-fields">
                <Field label="Platform name"><input required minLength={2} maxLength={80} value={current.platformName} onChange={(event) => update('general', 'platformName', event.target.value)} /></Field>
                <Field label="Platform logo URL" hint="HTTPS URL or root-relative asset path"><input maxLength={500} type="text" value={current.logoUrl} placeholder="/assets/ledgerguard-logo.svg or https://…" onChange={(event) => update('general', 'logoUrl', event.target.value)} /></Field>
                <Field label="Platform description"><textarea rows={3} maxLength={500} value={current.description} onChange={(event) => update('general', 'description', event.target.value)} /></Field>
                <Field label="Support email"><input type="email" maxLength={254} value={current.supportEmail} onChange={(event) => update('general', 'supportEmail', event.target.value)} /></Field>
                <Field label="Contact information"><input maxLength={200} value={current.contactInformation} onChange={(event) => update('general', 'contactInformation', event.target.value)} placeholder="Support phone or contact details" /></Field>
                <Field label="Time zone"><input required maxLength={100} value={current.timeZone} onChange={(event) => update('general', 'timeZone', event.target.value)} placeholder="Asia/Kolkata" /></Field>
                <Field label="Date format"><select value={current.dateFormat} onChange={(event) => update('general', 'dateFormat', event.target.value as Settings['general']['dateFormat'])}><option value="DD/MM/YYYY">DD/MM/YYYY</option><option value="MM/DD/YYYY">MM/DD/YYYY</option><option value="YYYY-MM-DD">YYYY-MM-DD</option></select></Field>
                <Field label="Default language"><select value={current.defaultLanguage} onChange={(event) => update('general', 'defaultLanguage', event.target.value as Settings['general']['defaultLanguage'])}><option value="en">English</option><option value="hi">Hindi</option></select></Field>
              </div>
            )}

            {category === 'security' && current && 'passwordMinLength' in current && (
              <>
                <div className="platform-settings-fields">
                  <Field label="Minimum password length" hint="Cannot be lower than the current 10-character authentication baseline"><input type="number" min={10} max={128} required value={current.passwordMinLength} onChange={(event) => update('security', 'passwordMinLength', Number(event.target.value))} /></Field>
                  <Field label="Session timeout (minutes)" hint="Maximum is the current 7-day session lifetime"><input type="number" min={5} max={10080} required value={current.sessionTimeoutMinutes} onChange={(event) => update('security', 'sessionTimeoutMinutes', Number(event.target.value))} /></Field>
                  <Field label="Maximum login attempts"><input type="number" min={3} max={10} required value={current.maxLoginAttempts} onChange={(event) => update('security', 'maxLoginAttempts', Number(event.target.value))} /></Field>
                  <Field label="Account lockout duration (minutes)"><input type="number" min={5} max={60} required value={current.lockoutDurationMinutes} onChange={(event) => update('security', 'lockoutDurationMinutes', Number(event.target.value))} /></Field>
                </div>
                <Toggle label="Require multi-factor authentication" description={metadata.capabilities.multiFactorAuthentication ? 'Require an additional verification factor.' : 'Unavailable: no MFA provider is configured.'} checked={current.mfaRequired} disabled={!metadata.capabilities.multiFactorAuthentication} onChange={(value) => update('security', 'mfaRequired', value)} />
                <p className="platform-settings-note">These are saved policy preferences. Authentication currently enforces a 10-character minimum and 7-day session; configurable lockout and MFA enforcement are not implemented.</p>
              </>
            )}

            {category === 'notifications' && current && 'emailEnabled' in current && (
              <>
                <Toggle label="Email notifications" description={metadata.capabilities.emailNotifications ? 'Send platform notifications by email.' : 'Unavailable: no email delivery provider is configured.'} checked={current.emailEnabled} disabled={!metadata.capabilities.emailNotifications} onChange={(value) => update('notifications', 'emailEnabled', value)} />
                <Toggle label="System notifications" description="Show platform-wide in-app notifications." checked={current.systemEnabled} onChange={(value) => update('notifications', 'systemEnabled', value)} />
                <Toggle label="Billing notifications" description="Enable billing-related notification preferences." checked={current.billingEnabled} onChange={(value) => update('notifications', 'billingEnabled', value)} />
                <Toggle label="Security alerts" description="Enable security alert notification preferences." checked={current.securityAlertsEnabled} onChange={(value) => update('notifications', 'securityAlertsEnabled', value)} />
                <Toggle label="Organization notifications" description="Enable organization activity notification preferences." checked={current.organizationEnabled} onChange={(value) => update('notifications', 'organizationEnabled', value)} />
                <p className="platform-settings-note">Preferences are stored for the available in-app channel. Email delivery remains disabled until a provider is configured.</p>
              </>
            )}

            {category === 'billing' && current && 'defaultCurrency' in current && (
              <>
                <div className="platform-settings-fields">
                  <Field label="Default currency"><select value={current.defaultCurrency} onChange={(event) => update('billing', 'defaultCurrency', event.target.value as Settings['billing']['defaultCurrency'])}><option value="INR">INR — Indian Rupee</option><option value="USD">USD — US Dollar</option><option value="EUR">EUR — Euro</option><option value="GBP">GBP — Pound Sterling</option><option value="CAD">CAD — Canadian Dollar</option><option value="AUD">AUD — Australian Dollar</option></select></Field>
                  <Field label="Tax rate (%)"><input type="number" min={0} max={100} step={0.01} required value={current.taxRatePercent} onChange={(event) => update('billing', 'taxRatePercent', Number(event.target.value))} /></Field>
                  <Field label="Invoice prefix"><input required minLength={1} maxLength={10} pattern="[A-Za-z0-9-]+" value={current.invoicePrefix} onChange={(event) => update('billing', 'invoicePrefix', event.target.value.toUpperCase())} /></Field>
                  <Field label="Invoice payment terms (days)"><input type="number" min={1} max={120} required value={current.invoiceDueDays} onChange={(event) => update('billing', 'invoiceDueDays', Number(event.target.value))} /></Field>
                  <Field label="Preferred billing cycle"><select value={current.billingCycle} onChange={(event) => update('billing', 'billingCycle', event.target.value as Settings['billing']['billingCycle'])}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></Field>
                </div>
                <Toggle label="Apply tax configuration" description="Use the configured tax rate in billing preferences." checked={current.taxEnabled} onChange={(value) => update('billing', 'taxEnabled', value)} />
                <div className="platform-setting-status"><span>Payment configuration status</span><strong>{metadata.paymentConfigurationStatus}</strong><small>Provider credentials are not available in platform settings.</small></div>
                <p className="platform-settings-note">These preferences do not change live payment provider configuration.</p>
              </>
            )}

            {category === 'system' && current && 'maintenanceMode' in current && (
              <>
                <Toggle label="Maintenance mode" description="Save the platform maintenance preference." checked={current.maintenanceMode} onChange={(value) => update('system', 'maintenanceMode', value)} />
                <div className="platform-settings-fields">
                  <Field label="Default pagination size" hint="10–100 records"><input type="number" min={10} max={100} step={1} required value={current.defaultPaginationSize} onChange={(event) => update('system', 'defaultPaginationSize', Number(event.target.value))} /></Field>
                  <Field label="Platform display density"><select value={current.displayDensity} onChange={(event) => update('system', 'displayDensity', event.target.value as Settings['system']['displayDensity'])}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></Field>
                </div>
                <div className="platform-setting-status"><span>System status</span><strong>{metadata.systemStatus}</strong></div>
                <div className="platform-setting-status"><span>Supported features</span><strong>{metadata.supportedFeatures.join(' · ')}</strong></div>
                <p className="platform-settings-note">Maintenance mode is stored as a preference; it does not block requests because no maintenance request gate is configured.</p>
              </>
            )}

            <div className="platform-settings-actions">
              <button type="button" className="quiet-button" disabled={!changed || saving} onClick={cancel}>Cancel</button>
              <button type="submit" className="export-button" disabled={!changed || saving}><Save size={14} />{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
          </form>
        </section>
      </>
    )}
  </>
}
