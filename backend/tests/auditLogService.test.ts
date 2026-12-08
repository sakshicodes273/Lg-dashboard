import { describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ create: vi.fn() }))
vi.mock('../src/models/AdminAction.js', () => ({
  AdminAction: { create: mocks.create },
}))

import { recordAuditEvent } from '../src/services/auditLogService.js'

describe('audit log recording', () => {
  it('persists event details but strips credential and personal-data metadata', async () => {
    mocks.create.mockResolvedValue(undefined)
    await recordAuditEvent({
      actorUserId: 'user-1',
      actorRole: 'ORG_ADMIN',
      organizationId: 'org-1',
      action: 'user_created',
      module: 'users',
      metadata: {
        source: 'invitation',
        changedFields: ['role', 'isActive'],
        email: 'private@example.test',
        password: 'must-not-be-recorded',
      },
    })

    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({
      actorUserId: 'user-1',
      actorRole: 'ORG_ADMIN',
      organizationId: 'org-1',
      action: 'user_created',
      module: 'users',
      status: 'success',
      metadata: { source: 'invitation', changedFields: ['role', 'isActive'] },
    }))
    expect(JSON.stringify(mocks.create.mock.calls[0][0])).not.toContain('private@example.test')
    expect(JSON.stringify(mocks.create.mock.calls[0][0])).not.toContain('must-not-be-recorded')
  })
})
