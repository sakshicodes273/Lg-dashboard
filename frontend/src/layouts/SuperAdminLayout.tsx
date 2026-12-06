import { Bell, LogOut, Menu, PanelLeftClose, ShieldCheck, UserRound } from 'lucide-react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useState, type ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'
import { Brand } from '../components/Brand'
import { canAccessPlatformModule, superAdminNavigation, superAdminSidebarNavigation } from '../navigation'

export function SuperAdminLayout({ children }: { children: ReactNode }) {
  const { user, permissions, signOut } = useAuth()
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const visibleNavigation = superAdminSidebarNavigation.filter((item) => user && canAccessPlatformModule(user.role, item, permissions))
  const navigationItem = superAdminNavigation
    .filter((item) => user && canAccessPlatformModule(user.role, item, permissions))
    .sort((left, right) => right.path.length - left.path.length)
    .find((item) => item.path === '/super-admin'
      ? location.pathname === item.path || location.pathname === `${item.path}/`
      : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`))
  const currentPage = navigationItem?.label ?? 'Dashboard'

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
    <div className={`dashboard-shell super-admin-shell${collapsed ? ' sidebar-collapsed' : ''}`}>
      <aside className={`sidebar${collapsed ? ' is-collapsed' : ''}${mobileNavigationOpen ? ' mobile-open' : ''}`}>
        <div className="sidebar-heading">
          <Brand />
          <div className="sidebar-heading-actions">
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
        </div>
        <div className="platform-badge"><ShieldCheck size={15} /> PLATFORM ADMIN</div>
        <nav className="main-nav" aria-label="Platform navigation">
          {visibleNavigation.map((item, index) => {
            const startsSection = index === 0 || item.section !== visibleNavigation[index - 1].section
            const Icon = item.icon
            return (
              <div className="navigation-entry" key={item.key}>
                {startsSection && <span className="nav-caption">{item.section}</span>}
                <NavLink
                  to={item.path}
                  end={item.path === '/super-admin'}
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
            <div className="avatar">{user?.name.slice(0, 1).toUpperCase() ?? 'S'}</div>
            <div className="account-copy"><strong>{user?.name}</strong><span>Super Admin</span></div>
            <button type="button" className="icon-button logout-button" aria-label="Log out" title="Log out" onClick={handleLogout}><LogOut size={17} /></button>
          </div>
        </div>
      </aside>
      <main className="dashboard-main">
        <header className="topbar">
          <div className="breadcrumb"><span>Platform</span><span className="breadcrumb-divider">/</span><strong>{currentPage}</strong></div>
          <div className="topbar-actions">
            <div className="topbar-meta"><span className="live-dot" /> Platform administration</div>
            <Link className="icon-button topbar-link" to="/super-admin/notifications" aria-label="Notifications" title="Notifications"><Bell size={17} /></Link>
            <Link className="icon-button topbar-link" to="/super-admin/profile" aria-label="My profile" title="My profile"><UserRound size={17} /></Link>
          </div>
        </header>
        {logoutError && <div className="analytics-error" role="alert"><strong>Couldn&apos;t log out</strong><span>{logoutError}</span></div>}
        <div className="page-content">{children}</div>
      </main>
    </div>
  )
}
