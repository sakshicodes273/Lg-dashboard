import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { apiRequest } from '../services/api'

export function AcceptInvitation() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [accepted, setAccepted] = useState(false)

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      await apiRequest('/organization/team/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({ token, name, password }),
      })
      setAccepted(true)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to accept invitation')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="invitation-page">
      <div className="invitation-card">
        <Brand />
        {accepted
          ? <div className="invitation-result"><span className="section-label">INVITATION ACCEPTED</span><h1>Your account is ready</h1><p>You can now sign in with the email address that received this invitation.</p><Link className="export-button" to="/login">Go to sign in</Link></div>
          : <>
            <span className="section-label">WORKSPACE INVITATION</span>
            <h1>Join an organization</h1>
            <p>Create your account to accept this LedgerGuard invitation.</p>
            {!token && <div className="analytics-error" role="alert"><strong>Invalid invitation link</strong><span>The link is missing its invitation token. Ask your organization admin for a new one.</span></div>}
            {error && <div className="analytics-error" role="alert"><strong>Couldn&apos;t accept invitation</strong><span>{error}</span></div>}
            <form className="resource-form invitation-form" onSubmit={(event) => void accept(event)}>
              <label htmlFor="invitation-name">Your name<input id="invitation-name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={120} autoComplete="name" disabled={!token || submitting} required /></label>
              <label htmlFor="invitation-password">Create a password<input id="invitation-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={10} maxLength={128} autoComplete="new-password" disabled={!token || submitting} required /><span>Use 10–128 characters.</span></label>
              <button className="export-button" type="submit" disabled={!token || submitting}>{submitting ? 'Accepting…' : 'Accept invitation'}</button>
            </form>
            <Link className="invitation-back-link" to="/login">Return to sign in</Link>
          </>}
      </div>
    </main>
  )
}
