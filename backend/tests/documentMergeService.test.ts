import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getDocument: vi.fn(),
  getDocumentRevision: vi.fn(),
  createDocumentRevision: vi.fn(),
  findOneAndUpdate: vi.fn(),
  connection: {
    transaction: vi.fn(async (callback: (session: object) => Promise<void>) => callback({})),
  },
}))

vi.mock('../src/services/documentService.js', () => ({
  getDocument: mocks.getDocument,
}))

vi.mock('../src/services/documentRevisionService.js', () => ({
  getDocumentRevision: mocks.getDocumentRevision,
  createDocumentRevision: mocks.createDocumentRevision,
  listDocumentRevisions: vi.fn(),
}))

vi.mock('../src/models/Document.js', () => ({
  getDocumentModel: () => ({
    findOneAndUpdate: mocks.findOneAndUpdate,
  }),
}))

import { resolveDocumentMerge } from '../src/services/documentMergeService.js'

const documentId = '64b64c7b2f3a4b5c6d7e8f90'
const organizationId = '00000000-0000-4000-8000-000000000001'
const baseId = '64b64c7b2f3a4b5c6d7e8f91'
const userAId = '64b64c7b2f3a4b5c6d7e8f92'
const userBId = '64b64c7b2f3a4b5c6d7e8f93'

function paragraph(id: string, text: string, attrs: Record<string, unknown> = {}) {
  return { type: 'paragraph', attrs: { id, ...attrs }, content: [{ type: 'text', text }] }
}

describe('document merge revision persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.connection.transaction.mockImplementation(async (callback: (session: object) => Promise<void>) => callback({}))
    mocks.getDocument.mockResolvedValue({ _id: documentId, organizationId, title: 'Report', version: 2 })
    mocks.findOneAndUpdate.mockReturnValue({
      exec: vi.fn(async () => ({ _id: documentId, organizationId, title: 'Report', version: 3 })),
    })
    mocks.createDocumentRevision.mockResolvedValue({ _id: 'revision-3', revisionNumber: 3 })
  })

  it('creates a merge revision and leaves source revisions unchanged', async () => {
    const baseContent = { type: 'doc', content: [paragraph('p1', 'Base')] }
    const userAContent = { type: 'doc', content: [paragraph('p1', 'User A')] }
    const userBContent = { type: 'doc', content: [paragraph('p1', 'Base', { align: 'right' })] }
    const originalA = JSON.stringify(userAContent)
    const originalB = JSON.stringify(userBContent)
    mocks.getDocumentRevision.mockImplementation(async (_connection, _organizationId, _documentId, revisionId: string) => ({
      _id: revisionId,
      documentId,
      organizationId,
      revisionNumber: revisionId === baseId ? 1 : 2,
      content: revisionId === baseId ? baseContent : revisionId === userAId ? userAContent : userBContent,
      createdBy: revisionId === userAId ? 'user-a' : revisionId === userBId ? 'user-b' : 'user-base',
    }))

    await resolveDocumentMerge(mocks.connection as never, organizationId, documentId, 'user-current', {
      baseRevisionId: baseId,
      userARevisionId: userAId,
      userBRevisionId: userBId,
      expectedVersion: 2,
      resolutions: [],
    })

    expect(mocks.createDocumentRevision).toHaveBeenCalledWith(
      mocks.connection,
      expect.objectContaining({
        revisionNumber: 3,
        kind: 'merge',
        baseRevisionId: baseId,
        sourceRevisionIds: [userAId, userBId],
        mergeParticipants: ['user-base', 'user-a', 'user-b', 'user-current'],
      }),
      expect.anything(),
    )
    expect(JSON.stringify(userAContent)).toBe(originalA)
    expect(JSON.stringify(userBContent)).toBe(originalB)
  })

  it('rejects stale revision input before creating a revision', async () => {
    await expect(resolveDocumentMerge(mocks.connection as never, organizationId, documentId, 'user-current', {
      baseRevisionId: baseId,
      userARevisionId: userAId,
      userBRevisionId: userBId,
      expectedVersion: 1,
      resolutions: [],
    })).rejects.toThrow('STALE_DOCUMENT_REVISION')
    expect(mocks.createDocumentRevision).not.toHaveBeenCalled()
  })
})
