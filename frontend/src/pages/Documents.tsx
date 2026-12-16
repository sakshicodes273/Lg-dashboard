import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Archive,
  FileText,
  Folder,
  Grid2X2,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { apiRequest } from '../services/api'
import type { DocumentFolder, DocumentRecord, DocumentStatus } from '../types/documents'

type ViewMode = 'grid' | 'list'

export function Documents() {
  const navigate = useNavigate()
  const [documents, setDocuments] = useState<DocumentRecord[]>([])
  const [folders, setFolders] = useState<DocumentFolder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [folderFilter, setFolderFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<DocumentStatus | ''>('')
  const [starredOnly, setStarredOnly] = useState(false)
  const [trashOnly, setTrashOnly] = useState(false)
  const [sort, setSort] = useState<'updatedAt' | 'createdAt' | 'title'>('updatedAt')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [refreshKey, setRefreshKey] = useState(0)
  const [folderFormOpen, setFolderFormOpen] = useState(false)
  const [folderName, setFolderName] = useState('')
  const [folderError, setFolderError] = useState<string | null>(null)
  const [folderSaving, setFolderSaving] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    const params = new URLSearchParams({
      page: String(page),
      limit: '24',
      sort,
      trash: String(trashOnly),
    })
    if (query.trim()) params.set('search', query.trim())
    if (folderFilter) params.set('folderId', folderFilter)
    if (statusFilter) params.set('status', statusFilter)
    if (starredOnly) params.set('starred', 'true')

    Promise.all([
      apiRequest<{ documents: DocumentRecord[]; pagination: { pages: number } }>(`/documents?${params.toString()}`, { signal: controller.signal }),
      apiRequest<{ folders: DocumentFolder[] }>('/documents/folders', { signal: controller.signal }),
    ]).then(([documentResult, folderResult]) => {
      setDocuments(documentResult.documents)
      setPages(documentResult.pagination.pages)
      setFolders(folderResult.folders)
    }).catch((loadError: unknown) => {
      if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : 'Unable to load documents')
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [folderFilter, page, query, refreshKey, sort, starredOnly, statusFilter, trashOnly])

  const folderCounts = useMemo(() => {
    const counts = new Map<string, number>()
    documents.forEach((document) => {
      if (document.folderId) counts.set(document.folderId, (counts.get(document.folderId) ?? 0) + 1)
    })
    return counts
  }, [documents])

  async function createDocument() {
    try {
      const { document } = await apiRequest<{ document: DocumentRecord }>('/documents', {
        method: 'POST',
        body: JSON.stringify({ title: 'Untitled document', content: { type: 'doc', content: [{ type: 'paragraph' }] }, status: 'draft' }),
      })
      navigate(`/organization/documents/${document._id}`)
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Unable to create document')
    }
  }

  async function toggleStar(document: DocumentRecord) {
    try {
      await apiRequest<{ document: DocumentRecord }>(`/documents/${document._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isStarred: !document.isStarred }),
      })
      setRefreshKey((value) => value + 1)
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to update document')
    }
  }

  async function softDelete(document: DocumentRecord) {
    try {
      await apiRequest<void>(`/documents/${document._id}`, { method: 'DELETE' })
      setRefreshKey((value) => value + 1)
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to move document to trash')
    }
  }

  async function restore(document: DocumentRecord) {
    try {
      await apiRequest<{ document: DocumentRecord }>(`/documents/${document._id}/restore`, { method: 'POST' })
      setRefreshKey((value) => value + 1)
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to restore document')
    }
  }

  async function createFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFolderSaving(true)
    setFolderError(null)
    try {
      await apiRequest<{ folder: DocumentFolder }>('/documents/folders', {
        method: 'POST',
        body: JSON.stringify({ name: folderName.trim() }),
      })
      setFolderName('')
      setFolderFormOpen(false)
      setRefreshKey((value) => value + 1)
    } catch (actionError) {
      setFolderError(actionError instanceof Error ? actionError.message : 'Unable to create folder')
    } finally {
      setFolderSaving(false)
    }
  }

  async function renameFolder(folder: DocumentFolder) {
    const name = window.prompt('Rename folder', folder.name)?.trim()
    if (!name || name === folder.name) return
    try {
      await apiRequest<{ folder: DocumentFolder }>(`/documents/folders/${folder._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      })
      setRefreshKey((value) => value + 1)
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to rename folder')
    }
  }

  async function deleteFolder(folder: DocumentFolder) {
    if (!window.confirm(`Delete the empty folder "${folder.name}"?`)) return
    try {
      await apiRequest<void>(`/documents/folders/${folder._id}`, { method: 'DELETE' })
      if (folderFilter === folder._id) setFolderFilter('')
      setRefreshKey((value) => value + 1)
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to delete folder')
    }
  }

  async function permanentlyDelete(document: DocumentRecord) {
    if (!window.confirm(`Permanently delete "${document.title}"? This cannot be undone.`)) return
    try {
      await apiRequest<void>(`/documents/${document._id}/permanent`, { method: 'DELETE' })
      setRefreshKey((value) => value + 1)
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to permanently delete document')
    }
  }

  return (
    <>
      <div className="page-heading document-heading">
        <div>
          <span className="section-label">DOCUMENTS</span>
          <h1>Document workspace</h1>
          <p>Create, organize, search, and manage your team documents.</p>
        </div>
        <div className="heading-actions">
          <button className="quiet-button" type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button className="resource-add-button" type="button" onClick={() => void createDocument()}>
            <Plus size={15} /> New document
          </button>
        </div>
      </div>

      <div className="document-summary-grid">
        <section><FileText size={17} /><span>All documents</span><strong>{documents.length}</strong></section>
        <section><Star size={17} /><span>Starred</span><strong>{documents.filter((document) => document.isStarred).length}</strong></section>
        <section><Folder size={17} /><span>Folders</span><strong>{folders.length}</strong></section>
        <section><Archive size={17} /><span>Trash</span><strong>{trashOnly ? documents.length : '—'}</strong></section>
      </div>

      <section className="document-layout">
        <aside className="folder-panel">
          <div className="folder-panel-heading">
            <strong>Folders</strong>
            <button type="button" className="icon-button" aria-label="Create folder" onClick={() => setFolderFormOpen(true)}><Plus size={15} /></button>
          </div>
          <button type="button" className={!folderFilter ? 'folder-item active' : 'folder-item'} onClick={() => setFolderFilter('')}>
            <Folder size={14} /><span>All documents</span>
          </button>
          {folders.map((folder) => (
            <div className="folder-row" key={folder._id}>
              <button type="button" className={folderFilter === folder._id ? 'folder-item active' : 'folder-item'} onClick={() => setFolderFilter(folder._id)}>
                <Folder size={14} /><span>{folder.name}</span><b>{folderCounts.get(folder._id) ?? 0}</b>
              </button>
              <div className="folder-row-actions">
                <button type="button" onClick={() => void renameFolder(folder)} aria-label={`Rename ${folder.name}`}><Pencil size={11} /></button>
                <button type="button" onClick={() => void deleteFolder(folder)} aria-label={`Delete ${folder.name}`}><Trash2 size={11} /></button>
              </div>
            </div>
          ))}
          <button type="button" className={starredOnly ? 'folder-item active' : 'folder-item'} onClick={() => { setStarredOnly((value) => !value); setTrashOnly(false) }}>
            <Star size={14} /><span>Starred</span>
          </button>
          <button type="button" className={trashOnly ? 'folder-item active' : 'folder-item'} onClick={() => { setTrashOnly((value) => !value); setStarredOnly(false) }}>
            <Trash2 size={14} /><span>Trash</span>
          </button>
        </aside>

        <section className="document-panel">
          <div className="document-toolbar">
            <label className="document-search">
              <Search size={15} />
              <input value={query} onChange={(event) => { setPage(1); setQuery(event.target.value) }} placeholder="Search documents" />
            </label>
            <select value={statusFilter} onChange={(event) => { setPage(1); setStatusFilter(event.target.value as DocumentStatus | '') }} aria-label="Filter by status">
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
            <select value={sort} onChange={(event) => setSort(event.target.value as 'updatedAt' | 'createdAt' | 'title')} aria-label="Sort documents">
              <option value="updatedAt">Last updated</option>
              <option value="createdAt">Created date</option>
              <option value="title">Title</option>
            </select>
            <div className="view-toggle" aria-label="View mode">
              <button type="button" className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')} aria-label="Grid view"><Grid2X2 size={14} /></button>
              <button type="button" className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')} aria-label="List view"><List size={14} /></button>
            </div>
          </div>

          {error && <div className="ledger-state ledger-error" role="alert"><strong>Couldn&apos;t load documents</strong><span>{error}</span></div>}
          {loading && <div className="ledger-state" role="status"><span className="loader" /> Loading documents…</div>}
          {!loading && !error && documents.length === 0 && (
            <div className="ledger-state ledger-empty">
              <strong>{trashOnly ? 'Trash is empty' : 'No documents found'}</strong>
              <span>{trashOnly ? 'Deleted documents will appear here.' : 'Create a document or adjust your filters.'}</span>
              {!trashOnly && <button type="button" onClick={() => void createDocument()}>Create a document</button>}
            </div>
          )}
          {!loading && !error && documents.length > 0 && viewMode === 'grid' && (
            <div className="document-card-grid">
              {documents.map((document) => (
                <article className="document-card" key={document._id}>
                  <button type="button" className="document-card-main" onClick={() => navigate(`/organization/documents/${document._id}`)}>
                    <span className="document-card-icon"><FileText size={18} /></span>
                    <strong>{document.title}</strong>
                    <small>{document.status} · Updated {new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(document.updatedAt))}</small>
                  </button>
                  <div className="document-card-actions">
                    <button type="button" className={document.isStarred ? 'active' : ''} onClick={() => void toggleStar(document)} aria-label={document.isStarred ? 'Unstar document' : 'Star document'}><Star size={14} /></button>
                    {trashOnly
                      ? <>
                        <button type="button" onClick={() => void restore(document)} aria-label="Restore document"><Undo2 size={14} /></button>
                        <button type="button" onClick={() => void permanentlyDelete(document)} aria-label="Permanently delete document"><Trash2 size={14} /></button>
                      </>
                      : <button type="button" onClick={() => void softDelete(document)} aria-label="Move document to trash"><Trash2 size={14} /></button>}
                  </div>
                </article>
              ))}
            </div>
          )}
          {!loading && !error && documents.length > 0 && viewMode === 'list' && (
            <div className="document-list">
              {documents.map((document) => (
                <div className="document-list-row" key={document._id}>
                  <button type="button" onClick={() => navigate(`/organization/documents/${document._id}`)}>
                    <FileText size={16} /><strong>{document.title}</strong>
                  </button>
                  <span>{document.status}</span>
                  <time dateTime={document.updatedAt}>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(document.updatedAt))}</time>
                  <button type="button" className={document.isStarred ? 'active' : ''} onClick={() => void toggleStar(document)} aria-label="Toggle starred"><Star size={14} /></button>
                  {trashOnly
                    ? <>
                      <button type="button" onClick={() => void restore(document)} aria-label="Restore document"><Undo2 size={14} /></button>
                      <button type="button" onClick={() => void permanentlyDelete(document)} aria-label="Permanently delete document"><Trash2 size={14} /></button>
                    </>
                    : <button type="button" onClick={() => void softDelete(document)} aria-label="Move document to trash"><Trash2 size={14} /></button>}
                </div>
              ))}
            </div>
          )}
          {pages > 1 && (
            <div className="document-pagination">
              <button type="button" className="quiet-button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
              <span>Page {page} of {pages}</span>
              <button type="button" className="quiet-button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Next</button>
            </div>
          )}
        </section>
      </section>

      {folderFormOpen && (
        <div className="ledger-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !folderSaving) setFolderFormOpen(false) }}>
          <section className="resource-form-dialog" role="dialog" aria-modal="true" aria-labelledby="folder-title">
            <div className="ledger-details-heading">
              <div><span className="section-label">ORGANIZE</span><h2 id="folder-title">Create folder</h2></div>
              <button type="button" className="icon-button" onClick={() => setFolderFormOpen(false)} disabled={folderSaving}><X size={18} /></button>
            </div>
            <form className="resource-form" onSubmit={createFolder}>
              <label>Folder name<input autoFocus required maxLength={120} value={folderName} onChange={(event) => setFolderName(event.target.value)} placeholder="e.g. Finance" /></label>
              {folderError && <div className="form-error" role="alert">{folderError}</div>}
              <div className="resource-dialog-actions">
                <button type="button" className="quiet-button" onClick={() => setFolderFormOpen(false)} disabled={folderSaving}>Cancel</button>
                <button type="submit" className="resource-add-button" disabled={folderSaving}>{folderSaving ? 'Creating…' : 'Create folder'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
