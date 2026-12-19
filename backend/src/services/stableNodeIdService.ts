import { randomUUID } from 'node:crypto'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function ensureStableNodeIds(document: Record<string, unknown>): Record<string, unknown> {
  const clone = JSON.parse(JSON.stringify(document)) as Record<string, unknown>
  const usedIds = new Set<string>()
  const visit = (node: unknown) => {
    if (!isRecord(node) || node.type === 'text') return
    const attrs = isRecord(node.attrs) ? node.attrs : {}
    const existingId = attrs.id
    let id = typeof existingId === 'string' && existingId.length > 0 ? existingId : ''
    if (!id || usedIds.has(id)) id = randomUUID()
    attrs.id = id
    usedIds.add(id)
    node.attrs = attrs
    if (Array.isArray(node.content)) node.content.forEach(visit)
  }
  if (Array.isArray(clone.content)) clone.content.forEach(visit)
  return clone
}
