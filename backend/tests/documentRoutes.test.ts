import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import jwt from 'jsonwebtoken'

const mocks = vi.hoisted(() => ({
  listDocuments: vi.fn(),
  createDocument: vi.fn(),
  getDocument: vi.fn(),
  updateDocument: vi.fn(),
  softDeleteDocument: vi.fn(),
  restoreDocument: vi.fn(),
  permanentlyDeleteDocument: vi.fn(),
  listFolders: vi.fn(),
  createFolder: vi.fn(),
  renameFolder: vi.fn(),
  deleteFolder: vi.fn(),
  previewDocumentMerge: vi.fn(),
  resolveDocumentMerge: vi.fn(),
  getDocumentRevisionHistory: vi.fn(),
  findUserById: vi.fn(),
  findOrganization: vi.fn(),
  userRole: 'ORG_ADMIN',
  tenantConnection: {},
}))

vi.mock('../src/services/documentService.js', () => ({
  listDocuments: mocks.listDocuments,
  createDocument: mocks.createDocument,
  getDocument: mocks.getDocument,
  updateDocument: mocks.updateDocument,
  softDeleteDocument: mocks.softDeleteDocument,
  restoreDocument: mocks.restoreDocument,
  permanentlyDeleteDocument: mocks.permanentlyDeleteDocument,
  listFolders: mocks.listFolders,
  createFolder: mocks.createFolder,
  renameFolder: mocks.renameFolder,
  deleteFolder: mocks.deleteFolder,
}))

vi.mock('../src/services/documentMergeService.js', () => ({
  previewDocumentMerge: mocks.previewDocumentMerge,
  resolveDocumentMerge: mocks.resolveDocumentMerge,
  getDocumentRevisionHistory: mocks.getDocumentRevisionHistory,
}))

vi.mock('../src/services/tenantConnectionService.js', () => ({
  TenantConnectionUnavailableError: class TenantConnectionUnavailableError extends Error {},
  getTenantConnection: vi.fn(async () => mocks.tenantConnection),
}))

vi.mock('../src/models/User.js', () => ({
  User: { findById: mocks.findUserById },
  normalizeUserRole: (role: string) => ({
    owner: 'ORG_ADMIN',
    admin: 'ORG_ADMIN',
    member: 'DEVELOPER',
  }[role] ?? role),
}))

vi.mock('../src/models/Organization.js', () => ({
  Organization: { findOne: mocks.findOrganization },
}))

vi.mock('../src/models/RolePermission.js', () => ({
  RolePermission: {
    findOne: () => ({
      select: () => ({
        lean: () => ({ exec: async () => null }),
      }),
    }),
  },
}))

import app from '../src/app.js'

const secret = 'document-route-test-secret-with-at-least-32-characters'
const organizationId = '00000000-0000-4000-8000-000000000001'
const documentId = '64b64c7b2f3a4b5c6d7e8f90'
const folderId = '64b64c7b2f3a4b5c6d7e8f91'

describe('document routes', () => {
  let server: ReturnType<typeof app.listen>
  let baseUrl = ''
  let token = ''

  beforeEach(async () => {
    vi.stubEnv('JWT_SECRET', secret)
    token = jwt.sign({ userId: 'user-1', organizationId: 'jwt-wrong-id', role: 'ORG_ADMIN' }, secret, { expiresIn: '7d' })
    mocks.userRole = 'ORG_ADMIN'
    mocks.findUserById.mockReturnValue({
      select: () => ({ lean: () => ({ exec: async () => ({ organizationId, role: mocks.userRole }) }) }),
    })
    mocks.findOrganization.mockReturnValue({
      select: () => ({ lean: () => ({ exec: async () => ({ status: 'active' }) }) }),
    })
    mocks.listDocuments.mockReset().mockResolvedValue({
      documents: [{ _id: documentId, organizationId, title: 'Quarterly report', isDeleted: false, version: 1 }],
      pagination: { page: 1, limit: 20, total: 1, pages: 1 },
    })
    mocks.createDocument.mockReset().mockResolvedValue({ _id: documentId, organizationId, title: 'New document', version: 1 })
    mocks.getDocument.mockReset().mockResolvedValue({ _id: documentId, organizationId, title: 'Quarterly report', version: 1 })
    mocks.updateDocument.mockReset().mockResolvedValue({ _id: documentId, organizationId, title: 'Updated', version: 2 })
    mocks.softDeleteDocument.mockReset().mockResolvedValue({ _id: documentId, organizationId, isDeleted: true })
    mocks.restoreDocument.mockReset().mockResolvedValue({ _id: documentId, organizationId, isDeleted: false })
    mocks.permanentlyDeleteDocument.mockReset().mockResolvedValue({ _id: documentId, organizationId, isDeleted: true })
    mocks.listFolders.mockReset().mockResolvedValue([{ _id: folderId, organizationId, name: 'Finance' }])
    mocks.createFolder.mockReset().mockResolvedValue({ _id: folderId, organizationId, name: 'Finance' })
    mocks.renameFolder.mockReset().mockResolvedValue({ _id: folderId, organizationId, name: 'Renamed' })
    mocks.deleteFolder.mockReset().mockResolvedValue({ _id: folderId, organizationId, name: 'Finance' })
    mocks.previewDocumentMerge.mockReset().mockResolvedValue({
      documentName: 'Quarterly report',
      currentVersion: 1,
      preview: { document: { type: 'doc', content: [] }, conflicts: [], changedNodeIds: [] },
    })
    mocks.resolveDocumentMerge.mockReset().mockResolvedValue({
      document: { _id: documentId, organizationId, version: 2 },
      revision: { _id: 'revision-2', revisionNumber: 2 },
      conflicts: [],
    })
    mocks.getDocumentRevisionHistory.mockReset().mockResolvedValue([])
    server = app.listen(0)
    await new Promise<void>((resolve) => server.once('listening', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port')
    baseUrl = `http://127.0.0.1:${address.port}`
  })

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    vi.unstubAllEnvs()
  })

  function request(path: string, init: RequestInit = {}) {
    return fetch(`${baseUrl}/api/documents${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        Cookie: `ledgerguard_session=${token}`,
        Connection: 'close',
        ...init.headers,
      },
    })
  }

  it('lists documents using tenant and database membership data', async () => {
    const response = await request('/?search=quarter&sort=updatedAt&page=1&limit=20')
    expect(response.status).toBe(200)
    expect(mocks.listDocuments).toHaveBeenCalledWith(
      mocks.tenantConnection,
      organizationId,
      expect.objectContaining({ search: 'quarter', sort: 'updatedAt', page: 1, limit: 20 }),
    )
  })

  it('creates structured documents and validates identifiers', async () => {
    const response = await request('/', {
      method: 'POST',
      body: JSON.stringify({
        title: 'New document',
        content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }] },
        status: 'draft',
      }),
    })
    expect(response.status).toBe(201)
    expect(mocks.createDocument).toHaveBeenCalledWith(mocks.tenantConnection, expect.objectContaining({
      organizationId,
      ownerId: 'user-1',
      title: 'New document',
    }))

    const invalid = await request('/not-an-id')
    expect(invalid.status).toBe(400)
  })

  it('updates, soft-deletes, and restores only tenant documents', async () => {
    const updated = await request(`/${documentId}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: 'Updated', expectedVersion: 1 }),
    })
    expect(updated.status).toBe(200)
    expect(mocks.updateDocument).toHaveBeenCalledWith(mocks.tenantConnection, organizationId, documentId, {
      title: 'Updated',
      expectedVersion: 1,
    }, 'user-1')

    const deleted = await request(`/${documentId}`, { method: 'DELETE' })
    expect(deleted.status).toBe(204)
    expect(mocks.softDeleteDocument).toHaveBeenCalledWith(mocks.tenantConnection, organizationId, documentId)

    const restored = await request(`/${documentId}/restore`, { method: 'POST' })
    expect(restored.status).toBe(200)
    expect(mocks.restoreDocument).toHaveBeenCalledWith(mocks.tenantConnection, organizationId, documentId)
  })

  it('creates and lists folders and allows viewer reads', async () => {
    const listed = await request('/folders')
    expect(listed.status).toBe(200)
    expect(mocks.listFolders).toHaveBeenCalledWith(mocks.tenantConnection, organizationId)

    const created = await request('/folders', {
      method: 'POST',
      body: JSON.stringify({ name: 'Finance' }),
    })
    expect(created.status).toBe(201)
    expect(mocks.createFolder).toHaveBeenCalledWith(mocks.tenantConnection, organizationId, 'user-1', 'Finance')

    mocks.userRole = 'VIEWER'
    const denied = await request('/folders', {
      method: 'POST',
      body: JSON.stringify({ name: 'Blocked' }),
    })
    expect(denied.status).toBe(403)
  })

  it('requires authentication and blocks super admins from tenant routes', async () => {
    const unauthenticated = await fetch(`${baseUrl}/api/documents`)
    expect(unauthenticated.status).toBe(401)

    mocks.userRole = 'SUPER_ADMIN'
    const response = await request('/')
    expect(response.status).toBe(403)
  })

  it('blocks unauthorized roles from merge actions and reports stale merges', async () => {
    mocks.userRole = 'BILLING_MANAGER'
    const denied = await request(`/${documentId}/merge/preview`, {
      method: 'POST',
      body: JSON.stringify({
        baseRevisionId: '64b64c7b2f3a4b5c6d7e8f91',
        userARevisionId: '64b64c7b2f3a4b5c6d7e8f92',
        userBRevisionId: '64b64c7b2f3a4b5c6d7e8f93',
      }),
    })
    expect(denied.status).toBe(403)

    mocks.userRole = 'ORG_ADMIN'
    mocks.resolveDocumentMerge.mockRejectedValue(new Error('STALE_DOCUMENT_REVISION'))
    const stale = await request(`/${documentId}/merge/resolve`, {
      method: 'POST',
      body: JSON.stringify({
        baseRevisionId: '64b64c7b2f3a4b5c6d7e8f91',
        userARevisionId: '64b64c7b2f3a4b5c6d7e8f92',
        userBRevisionId: '64b64c7b2f3a4b5c6d7e8f93',
        expectedVersion: 1,
        resolutions: [],
      }),
    })
    expect(stale.status).toBe(409)
  })
})
