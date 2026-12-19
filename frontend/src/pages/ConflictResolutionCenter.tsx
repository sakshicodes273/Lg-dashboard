import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, GitMerge, RotateCcw } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { apiRequest } from '../services/api'
import type {
  DocumentConflict,
  DocumentRecord,
  DocumentRevision,
  MergePreview,
  MergeResolution,
} from '../types/documents'

interface PreviewResponse {
  documentName: string
  currentVersion: number
  preview: MergePreview
}

function formatValue(value: unknown): string {
  if (value === null) return 'Deleted'
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function parseManualValue(conflict: DocumentConflict, value: string): unknown {
  if (conflict.type === 'text') return value
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

export function ConflictResolutionCenter() {
  const { documentId } = useParams()
  const navigate = useNavigate()
  const [document, setDocument] = useState<DocumentRecord | null>(null)
  const [revisions, setRevisions] = useState<DocumentRevision[]>([])
  const [baseRevisionId, setBaseRevisionId] = useState('')
  const [userARevisionId, setUserARevisionId] = useState('')
  const [userBRevisionId, setUserBRevisionId] = useState('')
  const [preview, setPreview] = useState<PreviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewRefresh, setPreviewRefresh] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [resolutions, setResolutions] = useState<Record<string, MergeResolution>>({})
  const [manualValues, setManualValues] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!documentId) return
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    Promise.all([
      apiRequest<{ document: DocumentRecord }>(`/documents/${documentId}`, { signal: controller.signal }),
      apiRequest<{ revisions: DocumentRevision[] }>(`/documents/${documentId}/revisions`, { signal: controller.signal }),
    ]).then(([documentResult, revisionResult]) => {
      setDocument(documentResult.document)
      const sorted = revisionResult.revisions
      setRevisions(sorted)
      if (sorted.length >= 3) {
        setBaseRevisionId(sorted[2]._id)
        setUserARevisionId(sorted[1]._id)
        setUserBRevisionId(sorted[0]._id)
      } else if (sorted.length === 2) {
        setBaseRevisionId(sorted[1]._id)
        setUserARevisionId(sorted[0]._id)
        setUserBRevisionId(sorted[0]._id)
      }
    }).catch((loadError: unknown) => {
      if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : 'Unable to load merge history')
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [documentId])

  useEffect(() => {
    if (!documentId || !baseRevisionId || !userARevisionId || !userBRevisionId) return
    const controller = new AbortController()
    setPreviewLoading(true)
    setError(null)
    setSuccess(null)
    apiRequest<PreviewResponse>(`/documents/${documentId}/merge/preview`, {
      method: 'POST',
      signal: controller.signal,
      body: JSON.stringify({ baseRevisionId, userARevisionId, userBRevisionId }),
    }).then((result) => {
      setPreview(result)
      setActiveIndex(0)
      setResolutions({})
    }).catch((previewError: unknown) => {
      if (!controller.signal.aborted) setError(previewError instanceof Error ? previewError.message : 'Unable to preview merge')
    }).finally(() => {
      if (!controller.signal.aborted) setPreviewLoading(false)
    })
    return () => controller.abort()
  }, [baseRevisionId, documentId, previewRefresh, userARevisionId, userBRevisionId])

  const conflicts = useMemo(() => preview?.preview.conflicts ?? [], [preview])
  const activeConflict = conflicts[activeIndex]
  const unresolvedCount = useMemo(
    () => conflicts.filter((conflict) => !resolutions[conflict.id]).length,
    [conflicts, resolutions],
  )

  function chooseResolution(conflict: DocumentConflict, choice: MergeResolution['choice']) {
    setResolutions((current) => ({
      ...current,
      [conflict.id]: {
        conflictId: conflict.id,
        choice,
        ...(choice === 'manual'
          ? { manualValue: parseManualValue(conflict, manualValues[conflict.id] ?? '') }
          : {}),
      },
    }))
  }

  function editManualValue(conflict: DocumentConflict, value: string) {
    setManualValues((current) => ({ ...current, [conflict.id]: value }))
    setResolutions((current) => ({
      ...current,
      [conflict.id]: {
        conflictId: conflict.id,
        choice: 'manual',
        manualValue: parseManualValue(conflict, value),
      },
    }))
  }

  async function confirmMerge() {
    if (!documentId || !document || !preview || unresolvedCount > 0) return
    setError(null)
    setSuccess(null)
    try {
      const result = await apiRequest<{ document: DocumentRecord }>(`/documents/${documentId}/merge/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          baseRevisionId,
          userARevisionId,
          userBRevisionId,
          expectedVersion: document.version,
          resolutions: Object.values(resolutions),
        }),
      })
      setDocument(result.document)
      setSuccess(`Merge completed as revision ${result.document.version}.`)
    } catch (mergeError) {
      setError(mergeError instanceof Error ? mergeError.message : 'Unable to complete merge')
    }
  }

  if (loading) {
    return <div className="conflict-center-state" role="status"><span className="loader" /> Loading conflict center…</div>
  }

  if (!document) {
    return (
      <div className="conflict-center-state conflict-center-error" role="alert">
        <strong>Document unavailable</strong>
        <span>{error ?? 'The document could not be loaded.'}</span>
        <button type="button" className="quiet-button" onClick={() => navigate(`/organization/documents/${documentId}`)}><ArrowLeft size={15} /> Back to document</button>
      </div>
    )
  }

  return (
    <div className="conflict-center-page">
      <header className="conflict-center-heading">
        <div>
          <button type="button" className="quiet-button" onClick={() => navigate(`/organization/documents/${documentId}`)}><ArrowLeft size={15} /> Back to document</button>
          <span className="section-label">AST MERGE</span>
          <h1>Conflict Resolution Center</h1>
          <p>{preview?.documentName ?? document.title}</p>
        </div>
        <div className="conflict-count">
          <GitMerge size={18} />
          <strong>{conflicts.length}</strong>
          <span>{conflicts.length === 1 ? 'conflict' : 'conflicts'}</span>
        </div>
      </header>

      {error && <div className="conflict-center-error" role="alert"><strong>Merge action failed</strong><span>{error}</span></div>}
      {success && <div className="conflict-center-success" role="status"><strong>Merge completed</strong><span>{success}</span></div>}

      <section className="conflict-revision-bar" aria-label="Merge revisions">
        <label>Base revision
          <select value={baseRevisionId} onChange={(event) => setBaseRevisionId(event.target.value)}>
            {revisions.map((revision) => <option key={revision._id} value={revision._id}>R{revision.revisionNumber} · {new Date(revision.createdAt).toLocaleString()}</option>)}
          </select>
        </label>
        <label>User A revision
          <select value={userARevisionId} onChange={(event) => setUserARevisionId(event.target.value)}>
            {revisions.map((revision) => <option key={revision._id} value={revision._id}>R{revision.revisionNumber} · {new Date(revision.createdAt).toLocaleString()}</option>)}
          </select>
        </label>
        <label>User B revision
          <select value={userBRevisionId} onChange={(event) => setUserBRevisionId(event.target.value)}>
            {revisions.map((revision) => <option key={revision._id} value={revision._id}>R{revision.revisionNumber} · {new Date(revision.createdAt).toLocaleString()}</option>)}
          </select>
        </label>
        <button type="button" className="quiet-button" disabled={previewLoading} onClick={() => setPreviewRefresh((value) => value + 1)}>
          <RotateCcw size={15} /> Refresh preview
        </button>
      </section>

      {revisions.length < 2 && (
        <div className="conflict-center-state conflict-center-empty">
          <strong>No merge history yet</strong>
          <span>At least two immutable revisions are required to compare document branches.</span>
        </div>
      )}

      {previewLoading && <div className="conflict-center-state" role="status"><span className="loader" /> Comparing revisions…</div>}

      {!previewLoading && preview && conflicts.length === 0 && (
        <div className="conflict-center-state conflict-center-empty">
          <strong>No conflicts detected</strong>
          <span>Independent changes are safe to merge automatically.</span>
        </div>
      )}

      {!previewLoading && preview && activeConflict && (
        <section className="conflict-workspace">
          <div className="conflict-navigation">
            <button type="button" className="icon-button" disabled={activeIndex === 0} onClick={() => setActiveIndex((value) => value - 1)} aria-label="Previous conflict"><ChevronLeft size={18} /></button>
            <span>Conflict {activeIndex + 1} of {conflicts.length}</span>
            <button type="button" className="icon-button" disabled={activeIndex === conflicts.length - 1} onClick={() => setActiveIndex((value) => value + 1)} aria-label="Next conflict"><ChevronRight size={18} /></button>
          </div>

          <div className="conflict-summary">
            <span className={`conflict-type conflict-type-${activeConflict.type}`}>{activeConflict.type}</span>
            <code>{activeConflict.nodeId}</code>
          </div>

          <div className="conflict-comparison">
            <article><span>Base content</span><pre>{formatValue(activeConflict.baseValue)}</pre></article>
            <article className={JSON.stringify(activeConflict.userAValue) !== JSON.stringify(activeConflict.baseValue) ? 'difference' : ''}><span>User A changes</span><pre>{formatValue(activeConflict.userAValue)}</pre></article>
            <article className={JSON.stringify(activeConflict.userBValue) !== JSON.stringify(activeConflict.baseValue) ? 'difference' : ''}><span>User B changes</span><pre>{formatValue(activeConflict.userBValue)}</pre></article>
          </div>

          <div className="conflict-resolution-options">
            <button type="button" className={resolutions[activeConflict.id]?.choice === 'userA' ? 'selected' : ''} onClick={() => chooseResolution(activeConflict, 'userA')}>Use User A</button>
            <button type="button" className={resolutions[activeConflict.id]?.choice === 'userB' ? 'selected' : ''} onClick={() => chooseResolution(activeConflict, 'userB')}>Use User B</button>
            <label className={resolutions[activeConflict.id]?.choice === 'manual' ? 'selected' : ''}>
              Manual edit
              <textarea
                value={manualValues[activeConflict.id] ?? ''}
                onChange={(event) => editManualValue(activeConflict, event.target.value)}
                placeholder={activeConflict.type === 'text' ? 'Enter the resolved text' : 'Enter JSON or text'}
              />
            </label>
          </div>
        </section>
      )}

      {!previewLoading && preview && (
        <section className="merge-preview-panel">
          <div>
            <span className="section-label">MERGE PREVIEW</span>
            <h2>Automatically merged changes</h2>
            <p>{preview.preview.changedNodeIds.length} node(s) changed independently.</p>
          </div>
          <div className="merged-node-list">
            {preview.preview.changedNodeIds.length === 0
              ? <span>No independent changes detected.</span>
              : preview.preview.changedNodeIds.map((nodeId) => <code key={nodeId}>{nodeId}</code>)}
          </div>
          <pre>{formatValue(preview.preview.document)}</pre>
          <div className="merge-confirm-bar">
            <span>{unresolvedCount > 0 ? `${unresolvedCount} unresolved conflict(s)` : 'All conflicts resolved'}</span>
            <button type="button" className="resource-add-button" disabled={unresolvedCount > 0} onClick={() => void confirmMerge()}>
              <GitMerge size={15} /> Confirm merge
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
