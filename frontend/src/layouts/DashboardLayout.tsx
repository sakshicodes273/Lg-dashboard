import { ArrowUpRight, Bell, Boxes, Building2, CircleHelp, CreditCard, LayoutDashboard, LogOut, MailPlus, Users } from 'lucide-react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { Brand } from '../components/Brand'

const roleLabels = {
  SUPER_ADMIN: 'Super Admin',
  ORG_ADMIN: 'Organization Admin',
  BILLING_MANAGER: 'Billing Manager',
  DEVELOPER: 'Developer',
  VIEWER: 'Viewer',
} as const

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, organizationName, signOut } = useAuth()
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const currentPage = location.pathname.startsWith('/organization/team/invitations')
    ? 'Member invitations'
    : location.pathname.startsWith('/organization/team')
      ? 'Team members'
      : location.pathname.startsWith('/organization/billing')
      ? 'Billing ledger'
      : location.pathname.startsWith('/organization/resources')
        ? 'Resources'
        : location.pathname.startsWith('/organization/notifications')
          ? 'Notifications'
          : location.pathname.startsWith('/organization/settings')
            ? 'Organization profile'
            : location.pathname.startsWith('/organization/help')
              ? 'Help center'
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
          <div className="workspace-copy"><strong>{organizationName || 'Your workspace'}</strong><span>{user ? roleLabels[user.role] : 'Organization workspace'}</span></div>
          <ArrowUpRight size={15} />
        </div>
        <span className="nav-caption">WORKSPACE</span>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/organization" end><LayoutDashboard size={17} /> Overview</NavLink>
          <span className="nav-caption">WORKSPACE MANAGEMENT</span>
          <NavLink to="/organization/settings"><Building2 size={17} /> Organization profile</NavLink>
          <NavLink to="/organization/team"><Users size={17} /> Team members</NavLink>
          {user?.role === 'ORG_ADMIN' && <NavLink to="/organization/team/invitations"><MailPlus size={17} /> Member invitations</NavLink>}
          <span className="nav-caption">OPERATIONS</span>
          <NavLink to="/organization/billing"><CreditCard size={17} /> Billing ledger</NavLink>
          <NavLink to="/organization/resources"><Boxes size={17} /> Resources</NavLink>
          <span className="nav-caption">SUPPORT</span>
          <NavLink to="/organization/notifications"><Bell size={17} /> Notifications</NavLink>
          <NavLink to="/organization/help"><CircleHelp size={17} /> Help center</NavLink>
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-bottom">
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