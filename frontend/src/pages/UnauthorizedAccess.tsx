import { ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { roleHome } from '../navigation'

export function UnauthorizedAccess() {
  const { user } = useAuth()
  return <main className="unauthorized-page">
    <section className="resource-analytics-panel unauthorized-card">
      <span className="unauthorized-icon"><ShieldAlert size={25} /></span>
      <span className="section-label">ACCESS DENIED</span>
      <h1>You don&apos;t have access to this page</h1>
      <p>Your current role does not allow access to Roles &amp; Permissions. Contact a Super Admin if you need access.</p>
      <Link className="export-button" to={user ? roleHome(user.role) : '/login'}>Return to your dashboard</Link>
    </section>
  </main>
}
