import { describe, expect, it } from 'vitest'
import { detectConflicts } from '../src/services/conflictDetectionService.js'
import { mergeDocuments, previewMerge } from '../src/services/mergeService.js'

function paragraph(id: string, text: string, attrs: Record<string, unknown> = {}) {
  return {
    type: 'paragraph',
    attrs: { id, ...attrs },
    content: [{ type: 'text', text }],
  }
}

function document(...content: Record<string, unknown>[]) {
  return { type: 'doc', content }
}

describe('AST conflict detection and merge', () => {
  it('merges independent text and attribute changes automatically', () => {
    const base = document(paragraph('p1', 'Base'))
    const userA = document(paragraph('p1', 'User A'))
    const userB = document(paragraph('p1', 'Base', { align: 'right' }))

    const preview = previewMerge(base, userA, userB)
    expect(preview.conflicts).toHaveLength(0)
    expect(preview.document).toEqual(document(paragraph('p1', 'User A', { align: 'right' })))
  })

  it('detects same-node text conflicts without treating every simultaneous edit as conflict', () => {
    const base = document(paragraph('p1', 'Base'))
    const userA = document(paragraph('p1', 'A'))
    const userB = document(paragraph('p1', 'B'))
    const conflicts = detectConflicts(base, userA, userB)
    expect(conflicts.map((conflict) => conflict.type)).toContain('text')
    expect(() => mergeDocuments(base, userA, userB, [])).toThrow('MERGE_CONFLICTS_UNRESOLVED')
  })

  it('detects attribute conflicts and preserves stable node IDs', () => {
    const base = document(paragraph('p1', 'Base', { level: 1 }))
    const userA = document(paragraph('p1', 'Base', { level: 2 }))
    const userB = document(paragraph('p1', 'Base', { level: 3 }))
    const conflicts = detectConflicts(base, userA, userB)
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0].type).toBe('attribute')
    expect(conflicts[0].nodeId).toBe('p1')
    expect(() => mergeDocuments(base, userA, userB, [])).toThrow('MERGE_CONFLICTS_UNRESOLVED')
  })

  it('detects delete-update conflicts', () => {
    const base = document(paragraph('p1', 'Base'))
    const userA = document()
    const userB = document(paragraph('p1', 'Updated'))
    const conflicts = detectConflicts(base, userA, userB)
    expect(conflicts.some((conflict) => conflict.type === 'delete-update')).toBe(true)
  })

  it('handles nested nodes and merges independent nested changes', () => {
    const base = document({
      type: 'blockquote',
      attrs: { id: 'q1' },
      content: [paragraph('p1', 'Base')],
    })
    const userA = document({
      type: 'blockquote',
      attrs: { id: 'q1' },
      content: [paragraph('p1', 'Nested A')],
    })
    const userB = document({
      type: 'blockquote',
      attrs: { id: 'q1' },
      content: [paragraph('p1', 'Base', { align: 'right' })],
    })
    const preview = previewMerge(base, userA, userB)
    expect(preview.conflicts).toHaveLength(0)
    expect(preview.document).toEqual(document({
      type: 'blockquote',
      attrs: { id: 'q1' },
      content: [paragraph('p1', 'Nested A', { align: 'right' })],
    }))
  })

  it('requires resolution and applies a manual text resolution', () => {
    const base = document(paragraph('p1', 'Base'))
    const userA = document(paragraph('p1', 'A'))
    const userB = document(paragraph('p1', 'B'))
    const conflict = detectConflicts(base, userA, userB)[0]
    const result = mergeDocuments(base, userA, userB, [{
      conflictId: conflict.id,
      choice: 'manual',
      manualValue: 'Manual',
    }])
    expect(result.document).toEqual(document(paragraph('p1', 'Manual')))
  })

  it('rejects resolutions for unknown conflicts', () => {
    const base = document(paragraph('p1', 'Base'))
    const userA = document(paragraph('p1', 'A'))
    const userB = document(paragraph('p1', 'B'))
    expect(() => mergeDocuments(base, userA, userB, [{
      conflictId: 'unknown',
      choice: 'userA',
    }])).toThrow('INVALID_RESOLUTION')
  })
})
