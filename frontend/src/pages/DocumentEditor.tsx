import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import Link from '@tiptap/extension-link'
import UniqueID from '@tiptap/extension-unique-id'
import {
  ArrowLeft,
  Bold,
  GitMerge,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Save,
  Star,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { apiRequest } from '../services/api'
import type { DocumentFolder, DocumentRecord, DocumentStatus } from '../types/documents'

type SaveStatus = 'Loading' | 'Saved' | 'Saving' | 'Save failed'

export function DocumentEditor() {
  const { documentId } = useParams()
  const navigate = useNavigate()
  const [document, setDocument] = useState<DocumentRecord | null>(null)
  const [title, setTitle] = useState('Untitled document')
  const [status, setStatus] = useState<DocumentStatus>('draft')
  const [folderId, setFolderId] = useState('')
  const [folders, setFolders] = useState<DocumentFolder[]>([])
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('Loading')
  const [error, setError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const saveTimer = useRef<number | undefined>(undefined)
  const latestVersion = useRef(1)
  const dirty = useRef(false)

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      Link.configure({ openOnClick: false, autolink: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      UniqueID.configure({
        types: ['heading', 'paragraph', 'blockquote', 'bulletList', 'orderedList', 'listItem', 'codeBlock', 'horizontalRule'],
      }),
    ],
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    immediatelyRender: false,
    onUpdate: () => {
      dirty.current = true
      scheduleSave()
    },
  })

  useEffect(() => {
    if (!documentId) return
    const controller = new AbortController()
    Promise.all([
      apiRequest<{ document: DocumentRecord }>(`/documents/${documentId}`, { signal: controller.signal }),
      apiRequest<{ folders: DocumentFolder[] }>('/documents/folders', { signal: controller.signal }),
    ]).then(([documentResult, folderResult]) => {
      const loadedDocument = documentResult.document
      setDocument(loadedDocument)
      setTitle(loadedDocument.title)
      setStatus(loadedDocument.status)
      setFolderId(loadedDocument.folderId ?? '')
      setFolders(folderResult.folders)
      latestVersion.current = loadedDocument.version
      editor?.commands.setContent(loadedDocument.content)
      dirty.current = false
      setLoaded(true)
      setSaveStatus('Saved')
    }).catch((loadError: unknown) => {
      if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : 'Unable to load document')
      setSaveStatus('Save failed')
    })
    return () => controller.abort()
  }, [documentId, editor])

  async function saveNow() {
    if (!documentId || !editor || !dirty.current) return
    setSaveStatus('Saving')
    setError(null)
    try {
      const response = await apiRequest<{ document: DocumentRecord }>(`/documents/${documentId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: title.trim() || 'Untitled document',
          content: editor.getJSON(),
          folderId: folderId || null,
          status,
          expectedVersion: latestVersion.current,
        }),
      })
      latestVersion.current = response.document.version
      setDocument(response.document)
      dirty.current = false
      setSaveStatus('Saved')
    } catch (saveError) {
      setSaveStatus('Save failed')
      setError(saveError instanceof Error ? saveError.message : 'Unable to save document')
    }
  }

  function scheduleSave() {
    if (!loaded) return
    window.clearTimeout(saveTimer.current)
    setSaveStatus('Saving')
    saveTimer.current = window.setTimeout(() => void saveNow(), 900)
  }

  useEffect(() => {
    if (!loaded) return
    dirty.current = true
    scheduleSave()
  }, [title, status, folderId])

  useEffect(() => () => window.clearTimeout(saveTimer.current), [])

  async function toggleStar() {
    if (!document) return
    try {
      const response = await apiRequest<{ document: DocumentRecord }>(`/documents/${documentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isStarred: !document.isStarred }),
      })
      setDocument(response.document)
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to update star')
    }
  }

  async function moveToTrash() {
    if (!documentId) return
    try {
      await apiRequest<void>(`/documents/${documentId}`, { method: 'DELETE' })
      navigate('/organization/documents')
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to move document to trash')
    }
  }

  function setLink() {
    if (!editor) return
    const previous = editor.getAttributes('link').href as string | undefined
    const url = window.prompt('Link URL', previous ?? 'https://')
    if (url === null) return
    if (!url.trim()) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  const text = editor?.getText() ?? ''

  return (
    <div className="document-editor-page">
      <div className="editor-topbar">
        <button type="button" className="quiet-button" onClick={() => navigate('/organization/documents')}><ArrowLeft size={15} /> Documents</button>
        <input
          className="editor-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={160}
          aria-label="Document title"
        />
        <div className="editor-actions">
          <select value={status} onChange={(event) => setStatus(event.target.value as DocumentStatus)} aria-label="Document status">
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
          <select value={folderId} onChange={(event) => setFolderId(event.target.value)} aria-label="Document folder">
            <option value="">No folder</option>
            {folders.map((folder) => <option key={folder._id} value={folder._id}>{folder.name}</option>)}
          </select>
          <button type="button" className={`icon-button${document?.isStarred ? ' active' : ''}`} onClick={() => void toggleStar()} aria-label="Toggle starred"><Star size={16} /></button>
          <button type="button" className="icon-button" onClick={() => navigate(`/organization/documents/${documentId}/conflicts`)} aria-label="Open conflict resolution center"><GitMerge size={16} /></button>
          <button type="button" className="icon-button" onClick={() => void moveToTrash()} aria-label="Move to trash"><Trash2 size={16} /></button>
        </div>
      </div>

      {error && (
        <div className="editor-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void saveNow()}><Save size={14} /> Retry</button>
        </div>
      )}

      <div className="editor-toolbar" role="toolbar" aria-label="Document formatting">
        <button type="button" className={editor?.isActive('bold') ? 'active' : ''} onClick={() => editor?.chain().focus().toggleBold().run()} aria-label="Bold"><Bold size={15} /></button>
        <button type="button" className={editor?.isActive('italic') ? 'active' : ''} onClick={() => editor?.chain().focus().toggleItalic().run()} aria-label="Italic"><Italic size={15} /></button>
        <button type="button" className={editor?.isActive('underline') ? 'active' : ''} onClick={() => editor?.chain().focus().toggleUnderline().run()} aria-label="Underline"><UnderlineIcon size={15} /></button>
        <span />
        <button type="button" onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()} aria-label="Heading 1">H1</button>
        <button type="button" onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} aria-label="Heading 2">H2</button>
        <button type="button" onClick={() => editor?.chain().focus().setParagraph().run()} aria-label="Paragraph">P</button>
        <button type="button" className={editor?.isActive('bulletList') ? 'active' : ''} onClick={() => editor?.chain().focus().toggleBulletList().run()} aria-label="Bullet list"><List size={15} /></button>
        <button type="button" className={editor?.isActive('orderedList') ? 'active' : ''} onClick={() => editor?.chain().focus().toggleOrderedList().run()} aria-label="Numbered list"><ListOrdered size={15} /></button>
        <button type="button" className={editor?.isActive('blockquote') ? 'active' : ''} onClick={() => editor?.chain().focus().toggleBlockquote().run()} aria-label="Blockquote"><Quote size={15} /></button>
        <button type="button" className={editor?.isActive('link') ? 'active' : ''} onClick={setLink} aria-label="Add link"><LinkIcon size={15} /></button>
        <span />
        <button type="button" onClick={() => editor?.chain().focus().undo().run()} aria-label="Undo"><Undo2 size={15} /></button>
        <button type="button" onClick={() => editor?.chain().focus().redo().run()} aria-label="Redo"><Redo2 size={15} /></button>
      </div>

      <div className="document-paper">
        <EditorContent editor={editor} />
      </div>
      <div className="editor-statusbar">
        <span className={`save-status save-status-${saveStatus.toLowerCase().replace(' ', '-')}`}>{saveStatus}</span>
        <span>{text.trim() ? text.trim().split(/\s+/).length : 0} words</span>
        <span>{text.length} characters</span>
      </div>
    </div>
  )
}
