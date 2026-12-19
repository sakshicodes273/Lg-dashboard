export type ConflictType = 'text' | 'attribute' | 'delete-update' | 'move' | 'add'
export type ConflictResolutionStatus = 'unresolved' | 'resolved'

export interface ConflictInfo {
  id: string
  nodeId: string
  type: ConflictType
  baseValue: unknown
  userAValue: unknown
  userBValue: unknown
  resolutionStatus: ConflictResolutionStatus
}

interface ProseMirrorNode {
  type: string
  attrs?: Record<string, unknown>
  content?: ProseMirrorNode[]
  text?: string
  marks?: unknown[]
  [key: string]: unknown
}

interface FlatNode {
  node: ProseMirrorNode
  parentId: string
  index: number
  path: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function validateProseMirrorDocument(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value) || value.type !== 'doc') return false
  if (value.content !== undefined && !Array.isArray(value.content)) return false
  const validateNode = (node: unknown): boolean => {
    if (!isRecord(node) || typeof node.type !== 'string' || node.type.length === 0) return false
    if (node.content !== undefined) {
      if (!Array.isArray(node.content) || !node.content.every(validateNode)) return false
    }
    if (node.attrs !== undefined && !isRecord(node.attrs)) return false
    if (node.marks !== undefined && !Array.isArray(node.marks)) return false
    if (node.text !== undefined && typeof node.text !== 'string') return false
    return true
  }
  return value.content === undefined || (value.content as unknown[]).every(validateNode)
}

function nodeId(node: ProseMirrorNode): string | null {
  const attrs = node.attrs
  if (!attrs) return null
  const id = attrs.id ?? attrs.nodeId
  return typeof id === 'string' && id.length > 0 ? id : null
}

function stableKey(node: ProseMirrorNode, path: string): string {
  return nodeId(node) ?? `path:${path}`
}

function flattenDocument(document: Record<string, unknown>) {
  const nodes = new Map<string, FlatNode>()
  const visit = (node: ProseMirrorNode, parentId: string, path: string, index: number) => {
    if (node.type === 'text') return
    const id = stableKey(node, path)
    nodes.set(id, { node, parentId, index, path })
    const content = Array.isArray(node.content) ? node.content as ProseMirrorNode[] : []
    content.forEach((child, childIndex) => visit(child, id, `${path}.${childIndex}`, childIndex))
  }
  const content = Array.isArray(document.content) ? document.content as ProseMirrorNode[] : []
  content.forEach((node, index) => visit(node, 'doc', String(index), index))
  return nodes
}

function nodeText(node: ProseMirrorNode): string {
  if (typeof node.text === 'string') return node.text
  const content = Array.isArray(node.content) ? node.content as ProseMirrorNode[] : []
  return content.map(nodeText).join('')
}

function attributes(node: ProseMirrorNode): Record<string, unknown> {
  const attrs = node.attrs ?? {}
  return Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== 'id' && key !== 'nodeId'))
}

function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function conflictId(nodeIdValue: string, type: ConflictType, detail?: string): string {
  return `${nodeIdValue}:${type}${detail ? `:${detail}` : ''}`
}

export function detectConflicts(baseDocument: unknown, userADocument: unknown, userBDocument: unknown): ConflictInfo[] {
  if (!validateProseMirrorDocument(baseDocument)
    || !validateProseMirrorDocument(userADocument)
    || !validateProseMirrorDocument(userBDocument)) {
    throw new Error('INVALID_PROSEMIRROR_DOCUMENT')
  }

  const base = flattenDocument(baseDocument)
  const userA = flattenDocument(userADocument)
  const userB = flattenDocument(userBDocument)
  const conflicts: ConflictInfo[] = []
  const ids = new Set([...base.keys(), ...userA.keys(), ...userB.keys()])

  const addConflict = (
    id: string,
    nodeIdValue: string,
    type: ConflictType,
    baseValue: unknown,
    userAValue: unknown,
    userBValue: unknown,
  ) => {
    conflicts.push({
      id,
      nodeId: nodeIdValue,
      type,
      baseValue,
      userAValue,
      userBValue,
      resolutionStatus: 'unresolved',
    })
  }

  for (const id of ids) {
    const baseNode = base.get(id)
    const aNode = userA.get(id)
    const bNode = userB.get(id)
    const nodeIdValue = id.startsWith('path:') ? id : id

    if (!baseNode) {
      if (aNode && bNode && !deepEqual(aNode.node, bNode.node)) {
        addConflict(conflictId(nodeIdValue, 'add'), nodeIdValue, 'add', null, aNode.node, bNode.node)
      }
      continue
    }

    if (!aNode || !bNode) {
      if (!aNode && !bNode) continue
      const other = aNode ?? bNode
      if (other && !deepEqual(baseNode.node, other.node)) {
        addConflict(
          conflictId(nodeIdValue, 'delete-update'),
          nodeIdValue,
          'delete-update',
          baseNode.node,
          aNode ? aNode.node : null,
          bNode ? bNode.node : null,
        )
      }
      continue
    }

    const baseText = nodeText(baseNode.node)
    const aText = nodeText(aNode.node)
    const bText = nodeText(bNode.node)
    if (aText !== baseText && bText !== baseText && aText !== bText) {
      addConflict(conflictId(nodeIdValue, 'text'), nodeIdValue, 'text', baseText, aText, bText)
    }

    const baseAttrs = attributes(baseNode.node)
    const aAttrs = attributes(aNode.node)
    const bAttrs = attributes(bNode.node)
    const attrKeys = new Set([...Object.keys(baseAttrs), ...Object.keys(aAttrs), ...Object.keys(bAttrs)])
    for (const key of attrKeys) {
      const baseValue = baseAttrs[key]
      const aValue = aAttrs[key]
      const bValue = bAttrs[key]
      if (!deepEqual(aValue, baseValue)
        && !deepEqual(bValue, baseValue)
        && !deepEqual(aValue, bValue)) {
        addConflict(
          conflictId(nodeIdValue, 'attribute', key),
          nodeIdValue,
          'attribute',
          baseValue,
          aValue,
          bValue,
        )
      }
    }

    const basePosition = `${baseNode.parentId}:${baseNode.index}`
    const aPosition = `${aNode.parentId}:${aNode.index}`
    const bPosition = `${bNode.parentId}:${bNode.index}`
    const aMoved = aPosition !== basePosition
    const bMoved = bPosition !== basePosition
    const moveConflict = (aMoved && bMoved && aPosition !== bPosition)
      || (aMoved && !bMoved && !deepEqual(aNode.node, bNode.node))
      || (bMoved && !aMoved && !deepEqual(aNode.node, bNode.node))
    if (moveConflict) {
      addConflict(
        conflictId(nodeIdValue, 'move'),
        nodeIdValue,
        'move',
        basePosition,
        aPosition,
        bPosition,
      )
    }
  }

  return conflicts
}
