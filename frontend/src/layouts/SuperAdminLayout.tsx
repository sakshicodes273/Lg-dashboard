import { Bell, Building2, LayoutDashboard, LogOut, ShieldCheck } from 'lucide-react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useState, type ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'
import { Brand } from '../components/Brand'

export function SuperAdminLayout({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth()
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const currentPage = location.pathname.startsWith('/super-admin/organizations')
    ? 'Organizations'
    : location.pathname.startsWith('/super-admin/notifications')
      ? 'Notifications'
      : 'Platform overview'

  async function handleLogout() {
    setLogoutError(null)
    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Unable to log out')
    }
  }

  return (
    <div className="dashboard-shell super-admin-shell">
      <aside className="sidebar">
        <Brand />
        <div className="platform-badge"><ShieldCheck size={15} /> PLATFORM ADMIN</div>
        <span className="nav-caption">PLATFORM</span>
        <nav className="main-nav" aria-label="Platform navigation">
          <NavLink to="/super-admin" end><LayoutDashboard size={17} /> Overview</NavLink>
          <NavLink to="/super-admin/organizations"><Building2 size={17} /> Organizations</NavLink>
          <NavLink to="/super-admin/notifications"><Bell size={17} /> Notifications</NavLink>
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-bottom">
          <div className="account-row">
            <div className="avatar">{user?.name.slice(0, 1).toUpperCase() ?? 'S'}</div>
            <div className="account-copy"><strong>{user?.name}</strong><span>Super Admin</span></div>
            <button type="button" className="icon-button logout-button" aria-label="Log out" title="Log out" onClick={handleLogout}><LogOut size={17} /></button>
          </div>
        </div>
      </aside>
      <main className="dashboard-main">
        <header className="topbar">
          <div className="breadcrumb"><span>Platform</span><span className="breadcrumb-divider">/</span><strong>{currentPage}</strong></div>
          <div className="topbar-meta"><span className="live-dot" /> Platform administration</div>
        </header>
        {logoutError && <div className="analytics-error" role="alert"><strong>Couldn&apos;t log out</strong><span>{logoutError}</span></div>}
        <div className="page-content">{children}</div>
      </main>
    </div>
  )
}
