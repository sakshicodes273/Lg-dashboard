import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Bell, Check, Plus, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../services/api'
import type { NotificationPage as NotificationPageData } from '../types/notifications'

export function Notifications() {
  const { user } = useAuth()
  const [data, setData] = useState<NotificationPageData | null>(null)
  const [readFilter, setReadFilter] = useState('')
  const [page, setPage] = useState(1)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [composeOpen, setComposeOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const canCreate = user?.role === 'SUPER_ADMIN' || user?.role === 'ORG_ADMIN'

  const fetchNotifications = useCallback(async () => {
    const query = new URLSearchParams({ page: String(page), limit: '10' })
    if (readFilter) query.set('read', readFilter)
    return apiRequest<NotificationPageData>(`/notifications?${query}`)
  }, [page, readFilter])

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await fetchNotifications())
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load notifications')
    } finally {
      setLoading(false)
    }
  }, [fetchNotifications])

  useEffect(() => {
    let active = true
    fetchNotifications()
      .then((result) => {
        if (active) {
          setData(result)
          setError('')
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load notifications')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [fetchNotifications])

  async function createNotification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiRequest('/notifications', {
        method: 'POST',
        body: JSON.stringify({ title, message }),
      })
      setTitle('')
      setMessage('')
      setComposeOpen(false)
      setNotice('Notification published.')
      setPage(1)
      await reload()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to publish notification')
    } finally {
      setSaving(false)
    }
  }

  async function markAsRead(notificationId: string) {
    setError('')
    try {
      await apiRequest(`/notifications/${notificationId}/read`, { method: 'PATCH' })
      await reload()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update notification')
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="section-label">{user?.role === 'SUPER_ADMIN' ? 'PLATFORM' : 'WORKSPACE'}</span>
          <h1>Notifications</h1>
          <p>{data?.unreadCount ?? 0} unread notifications</p>
        </div>
        {canCreate && <button type="button" className="export-button notification-compose-button" onClick={() => setComposeOpen(true)}><Plus size={15} /> New notification</button>}
      </div>
      {notice && <div className="platform-notice" role="status">{notice}</div>}
      {error && <div className="analytics-error" role="alert"><strong>Notifications unavailable</strong><span>{error}</span></div>}
      <section className="resource-analytics-panel notifications-panel">
        <div className="platform-filter-row">
          <div className="notifications-heading"><Bell size={16} /><span>Notification history</span></div>
          <label className="platform-status-filter">Show
            <select value={readFilter} onChange={(event) => { setPage(1); setReadFilter(event.target.value) }}>
              <option value="">All notifications</option><option value="unread">Unread</option><option value="read">Read</option>
            </select>
          </label>
        </div>
        {loading && <div className="analytics-state" role="status"><span className="loader" /> Loading notifications…</div>}
        {!loading && data?.notifications.length === 0 && <div className="empty-state">No notifications to show.</div>}
        {!loading && data && data.notifications.length > 0 && (
          <div className="notification-list">
            {data.notifications.map((item) => (
              <article className={`notification-item${item.isRead ? '' : ' notification-unread'}`} key={item._id}>
                <span className="notification-indicator" aria-hidden="true" />
                <div className="notification-copy">
                  <div className="notification-title-row"><h2>{item.title}</h2><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time></div>
                  <p>{item.message}</p>
                </div>
                {!item.isRead && <button type="button" className="quiet-button notification-read-button" onClick={() => void markAsRead(item._id)}><Check size={14} /> Mark read</button>}
              </article>
            ))}
          </div>
        )}
        {data && data.total > 0 && (
          <div className="platform-pagination">
            <span>{data.total.toLocaleString()} notifications · Page {data.page} of {Math.max(data.totalPages, 1)}</span>
            <div>
              <button type="button" className="quiet-button" disabled={!data.hasPreviousPage} onClick={() => setPage((current) => current - 1)}>Previous</button>
              <button type="button" className="quiet-button" disabled={!data.hasNextPage} onClick={() => setPage((current) => current + 1)}>Next</button>
            </div>
          </div>
        )}
      </section>
      {composeOpen && (
        <div className="ledger-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setComposeOpen(false) }}>
          <section className="resource-form-dialog" role="dialog" aria-modal="true" aria-labelledby="notification-compose-title">
            <div className="ledger-details-heading">
              <div><span className="section-label">{user?.role === 'SUPER_ADMIN' ? 'PLATFORM MESSAGE' : 'ORGANIZATION MESSAGE'}</span><h2 id="notification-compose-title">New notification</h2></div>
              <button type="button" className="icon-button" disabled={saving} onClick={() => setComposeOpen(false)} aria-label="Close notification form"><X size={18} /></button>
            </div>
            <form className="resource-form" onSubmit={(event) => void createNotification(event)}>
              <label>Title<input autoFocus minLength={2} maxLength={120} required value={title} onChange={(event) => setTitle(event.target.value)} /></label>
              <label>Message<textarea rows={4} maxLength={2000} required value={message} onChange={(event) => setMessage(event.target.value)} /></label>
              <div className="resource-dialog-actions">
                <button type="button" className="quiet-button" disabled={saving} onClick={() => setComposeOpen(false)}>Cancel</button>
                <button type="submit" className="resource-add-button" disabled={saving}>{saving ? 'Publishing…' : 'Publish notification'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
