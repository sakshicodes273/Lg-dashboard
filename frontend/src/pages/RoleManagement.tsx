import { ArrowLeft, Check, Save, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ApiError, apiRequest } from '../services/api'
import type { User } from '../types/auth'

type RoleName = User['role']
type Permission = { key: string; module: string; action: string }
type RoleRecord = {
  role: RoleName
  description: string
  assignedUsers: number
  permissionCount: number
  status: string
  configuration: string
  permissions: string[]
  allowedPermissions: string[]
}

const protectedPermissions = new Set([
  'dashboard:VIEW',
  'organizations:VIEW',
  'user-management:VIEW',
  'roles-permissions:VIEW',
  'roles-permissions:UPDATE',
])

function roleTitle(role: string) {
  return role.replaceAll('_', ' ')
}

export function RoleManagement() {
  const { role: roleParam } = useParams()
  const { user, permissions: signedInPermissions, updatePermissions } = useAuth()
  const [roles, setRoles] = useState<RoleRecord[]>([])
  const [permissionCatalog, setPermissionCatalog] = useState<Permission[]>([])
  const [drafts, setDrafts] = useState<Record<string, string[]>>({})
  const [loading, setLoading] = useState(true)
  const [savingRole, setSavingRole] = useState<RoleName | null>(null)
  const [confirmRole, setConfirmRole] = useState<RoleName | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    apiRequest<{ roles: RoleRecord[]; permissions: Permission[] }>('/super-admin/roles')
      .then(({ roles: roleRecords, permissions: definitions }) => {
        setRoles(roleRecords)
        setPermissionCatalog(definitions)
        setDrafts(Object.fromEntries(roleRecords.map((record) => [record.role, record.permissions])))
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Unable to load role permissions'))
      .finally(() => setLoading(false))
  }, [])

  const modules = useMemo(() => [...new Set(permissionCatalog.map(({ module }) => module))], [permissionCatalog])
  const selectedRole = roles.find(({ role }) => role === roleParam)
  const canEdit = user?.role === 'SUPER_ADMIN'

  function currentPermissions(role: RoleRecord) {
    return drafts[role.role] ?? role.permissions
  }

  function isChanged(role: RoleRecord) {
    const current = currentPermissions(role)
    return current.length !== role.permissions.length
      || role.permissions.some((permission) => !current.includes(permission))
  }

  function togglePermission(role: RoleRecord, permission: Permission, checked: boolean) {
    setNotice(null)
    setDrafts((existing) => {
      const current = existing[role.role] ?? role.permissions
      return {
        ...existing,
        [role.role]: checked
          ? [...current, permission.key]
          : current.filter((key) => key !== permission.key),
      }
    })
  }

  async function savePermissions() {
    if (!confirmRole) return
    const role = roles.find(({ role: itemRole }) => itemRole === confirmRole)
    if (!role) return
    setError(null)
    setSavingRole(role.role)
    try {
      const result = await apiRequest<{ permissions: string[]; permissionCount: number }>(
        `/super-admin/roles/${role.role}`,
        { method: 'PATCH', body: JSON.stringify({ permissions: currentPermissions(role) }) },
      )
      setRoles((current) => current.map((item) => item.role === role.role
        ? { ...item, permissions: result.permissions, permissionCount: result.permissionCount, configuration: 'Customized' }
        : item))
      setDrafts((current) => ({ ...current, [role.role]: result.permissions }))
      if (user?.role === role.role) updatePermissions(result.permissions)
      setNotice(`${roleTitle(role.role)} permissions saved.`)
      setConfirmRole(null)
    } catch (cause) {
      const message = cause instanceof ApiError && cause.status === 403
        ? 'You are not authorized to update role permissions.'
        : cause instanceof Error ? cause.message : 'Unable to save role permissions'
      setError(message)
    } finally {
      setSavingRole(null)
    }
  }

  return <>
    <div className="page-heading role-page-heading">
      <div>
        <Link className="platform-back-link" to="/super-admin/users"><ArrowLeft size={15} /> User management</Link>
        <span className="section-label">ACCESS CONTROL</span>
        <h1>{selectedRole ? `${roleTitle(selectedRole.role)} role` : 'Roles & permissions'}</h1>
        <p>{selectedRole?.description ?? 'Review assigned users and control access to LedgerGuard modules.'}</p>
      </div>
      {selectedRole && <Link className="quiet-button role-matrix-link" to="/super-admin/roles"><SlidersHorizontal size={14} /> Permission matrix</Link>}
    </div>

    {loading && <div className="analytics-state" role="status"><span className="loader" /> Loading role permissions…</div>}
    {error && <div className="analytics-error" role="alert"><strong>Couldn&apos;t load or save role permissions</strong><span>{error}</span></div>}
    {notice && <div className="role-save-notice" role="status"><Check size={15} />{notice}</div>}

    {!loading && !error && !selectedRole && roleParam && (
      <div className="analytics-error" role="alert"><strong>Role not found</strong><span>This role is not part of LedgerGuard access control.</span></div>
    )}

    {!loading && roles.length > 0 && (
      <>
        <section className="role-summary-grid" aria-label="Available roles">
          {roles.map((role) => (
            <Link
              className={`resource-analytics-panel role-summary-card${selectedRole?.role === role.role ? ' is-selected' : ''}`}
              to={`/super-admin/roles/${role.role}`}
              key={role.role}
            >
              <div className="role-card-heading">
                <span className="role-icon"><ShieldCheck size={17} /></span>
                <div><h2>{roleTitle(role.role)}</h2><span className="role-badge">{role.configuration}</span></div>
              </div>
              <p>{role.description}</p>
              <div className="role-summary-metrics">
                <span><strong>{role.assignedUsers}</strong> assigned users</span>
                <span><strong>{role.permissionCount}</strong> permissions</span>
                <span className="role-status"><i />{role.status}</span>
              </div>
            </Link>
          ))}
        </section>

        <section className="resource-analytics-panel permission-matrix-panel" aria-label="Role permission matrix">
          <div className="resource-analytics-heading">
            <div><span className="section-label">ACCESS MATRIX</span><h2>Module permissions</h2><p>Permissions outside a role&apos;s existing capabilities cannot be granted here.</p></div>
          </div>
          <div className="permission-matrix-scroll">
            <table className="permission-matrix">
              <thead><tr><th scope="col">Role</th>{modules.map((module) => <th scope="col" key={module}>{module}</th>)}<th scope="col">Changes</th></tr></thead>
              <tbody>
                {roles.map((role) => {
                  const rolePermissions = currentPermissions(role)
                  const editableCount = permissionCatalog.filter((item) => role.allowedPermissions.includes(item.key)).length
                  const changed = isChanged(role)
                  return <tr key={role.role} className={selectedRole?.role === role.role ? 'is-selected' : undefined}>
                    <th scope="row"><Link to={`/super-admin/roles/${role.role}`}>{roleTitle(role.role)}</Link><span>{role.assignedUsers} users</span></th>
                    {modules.map((module) => <td key={module}>
                      <div className="permission-actions">
                        {permissionCatalog.filter((item) => item.module === module).map((permission) => {
                          const allowed = role.allowedPermissions.includes(permission.key)
                          const protectedGrant = role.role === 'SUPER_ADMIN' && protectedPermissions.has(permission.key)
                          return <label className={!allowed ? 'is-unavailable' : ''} key={permission.key} title={!allowed ? 'This permission is not available to this role' : undefined}>
                            <input
                              type="checkbox"
                              aria-label={`${roleTitle(role.role)} ${module} ${permission.action}`}
                              checked={rolePermissions.includes(permission.key)}
                              disabled={!canEdit || !allowed || protectedGrant || savingRole !== null}
                              onChange={(event) => togglePermission(role, permission, event.target.checked)}
                            />
                            {permission.action}
                          </label>
                        })}
                      </div>
                    </td>)}
                    <td className="permission-matrix-save">
                      {changed
                        ? <button type="button" className="export-button" disabled={!canEdit || savingRole !== null} onClick={() => setConfirmRole(role.role)}>
                          <Save size={14} /> Save
                        </button>
                        : <span className="permission-saved"><Check size={13} /> Saved</span>}
                      <span>{rolePermissions.length}/{editableCount} enabled</span>
                    </td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
        </section>
      </>
    )}

    {confirmRole && (
      <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmRole(null) }}>
        <section className="resource-form-dialog role-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="role-confirm-title">
          <div className="dialog-heading"><div><span className="section-label">CONFIRM ACCESS CHANGE</span><h2 id="role-confirm-title">Save {roleTitle(confirmRole)} permissions?</h2></div></div>
          <p className="user-dialog-copy">These permissions will take effect immediately for every user assigned this role. Existing role capabilities cannot be expanded from this screen.</p>
          <div className="dialog-actions">
            <button type="button" className="quiet-button dialog-text-button" disabled={savingRole !== null} onClick={() => setConfirmRole(null)}>Cancel</button>
            <button type="button" className="export-button dialog-text-button" disabled={savingRole !== null} onClick={() => void savePermissions()}>
              <Save size={14} />{savingRole ? 'Saving…' : 'Confirm and save'}
            </button>
          </div>
        </section>
      </div>
    )}
  </>
}
