import { ArrowUpRight, Boxes, CircleHelp, CreditCard, LayoutDashboard, LogOut, Settings2 } from 'lucide-react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { Brand } from '../components/Brand'

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, organizationName, signOut } = useAuth()
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const currentPage = location.pathname.startsWith('/billing')
    ? 'Billing ledger'
    : location.pathname.startsWith('/resources')
      ? 'Resources'
      : 'Overview'

  async function handleLogout() {
    setLogoutError(null)
    try {
      await signOut()
      navigate('/login')
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Unable to log out')
    }
  }

  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <Brand />
        <div className="workspace-switcher">
          <div className="workspace-icon">{(organizationName || 'L').slice(0, 1).toUpperCase()}</div>
          <div className="workspace-copy"><strong>{organizationName || 'Your workspace'}</strong><span>Free plan</span></div>
          <ArrowUpRight size={15} />
        </div>
        <span className="nav-caption">WORKSPACE</span>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/" end><LayoutDashboard size={17} /> Overview</NavLink>
          <NavLink to="/billing"><CreditCard size={17} /> Billing ledger</NavLink>
          <NavLink to="/resources"><Boxes size={17} /> Resources</NavLink>
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-bottom">
          <a href="#help"><CircleHelp size={17} /> Help center</a>
          <a href="#settings"><Settings2 size={17} /> Settings</a>
          <div className="account-row">
            <div className="avatar">{user?.name.slice(0, 1).toUpperCase() ?? 'L'}</div>
            <div className="account-copy"><strong>{user?.name}</strong><span>{user?.email}</span></div>
            <button type="button" className="icon-button logout-button" aria-label="Log out" title="Log out" onClick={handleLogout}><LogOut size={17} /></button>
          </div>
        </div>
      </aside>
      <main className="dashboard-main">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-divider">/</span><strong>{currentPage}</strong></div>
          <div className="topbar-meta"><span className="live-dot" /> All systems operational <span className="topbar-date">Updated just now</span></div>
        </header>
        {logoutError && (
          <div className="analytics-error" role="alert">
            <strong>Couldn&apos;t log out</strong>
            <span>{logoutError}</span>
          </div>
        )}
        <div className="page-content">{children}</div>
      </main>
    </div>
  )
}