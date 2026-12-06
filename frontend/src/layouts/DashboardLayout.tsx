import { Bell, LogOut, Menu, PanelLeftClose, UserRound } from 'lucide-react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { Brand } from '../components/Brand'
import { canAccessModule, organizationNavigation, organizationSidebarNavigation } from '../navigation'

const roleLabels = {
  SUPER_ADMIN: 'Super Admin',
  ORG_ADMIN: 'Organization Admin',
  BILLING_MANAGER: 'Billing Manager',
  DEVELOPER: 'Developer',
  VIEWER: 'Viewer',
} as const

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, permissions, organizationName, signOut } = useAuth()
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const navigationItem = user
    ? [...organizationNavigation]
      .filter((item) => canAccessModule(user.role, item, permissions))
      .sort((left, right) => right.path.length - left.path.length)
      .find((item) => item.path === '/organization'
        ? location.pathname === item.path || location.pathname === `${item.path}/`
        : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`))
    : undefined
  const currentPage = navigationItem?.label ?? 'Overview'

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
    <div className={`dashboard-shell${collapsed ? ' sidebar-collapsed' : ''}`}>
      <aside className={`sidebar${collapsed ? ' is-collapsed' : ''}${mobileNavigationOpen ? ' mobile-open' : ''}`}>
        <div className="sidebar-heading">
          <Brand />
          <button
            type="button"
            className="icon-button sidebar-toggle"
            aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            onClick={() => setCollapsed((value) => !value)}
          >
            <PanelLeftClose size={17} />
          </button>
          <button
            type="button"
            className="icon-button mobile-menu-toggle"
            aria-label={mobileNavigationOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileNavigationOpen}
            onClick={() => setMobileNavigationOpen((value) => !value)}
          >
            <Menu size={18} />
          </button>
        </div>
        <div className="workspace-switcher">
          <div className="workspace-icon">{(organizationName || 'L').slice(0, 1).toUpperCase()}</div>
          <div className="workspace-copy"><strong>{organizationName || 'Your workspace'}</strong><span>{user ? roleLabels[user.role] : 'Organization workspace'}</span></div>
        </div>
        <nav className="main-nav" aria-label="Organization navigation">
          {organizationSidebarNavigation.filter((item) => user && canAccessModule(user.role, item, permissions)).map((item, index, visibleItems) => {
            const startsSection = index === 0 || item.section !== visibleItems[index - 1].section
            const Icon = item.icon
            return (
              <div className="navigation-entry" key={item.key}>
                {startsSection && <span className="nav-caption">{item.section}</span>}
                <NavLink
                  to={item.path}
                  end={item.path === '/organization'}
                  title={collapsed ? item.label : undefined}
                  onClick={() => setMobileNavigationOpen(false)}
                >
                  <Icon size={17} /><span>{item.label}</span>
                </NavLink>
              </div>
            )
          })}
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
          <div className="topbar-actions">
            <div className="topbar-meta"><span className="live-dot" /> All systems operational <span className="topbar-date">Updated just now</span></div>
            <Link className="icon-button topbar-link" to="/organization/notifications" aria-label="Notifications" title="Notifications"><Bell size={17} /></Link>
            <Link className="icon-button topbar-link" to="/organization/profile" aria-label="My profile" title="My profile"><UserRound size={17} /></Link>
          </div>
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
