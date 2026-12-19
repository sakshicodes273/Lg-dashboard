import {
  detectConflicts,
  validateProseMirrorDocument,
  type ConflictInfo,
  type ConflictType,
} from './conflictDetectionService.js'

export type MergeResolutionChoice = 'userA' | 'userB' | 'manual'

export interface MergeResolution {
  conflictId: string
  choice: MergeResolutionChoice
  manualValue?: unknown
}

export interface MergeResult {
  document: Record<string, unknown>
  conflicts: ConflictInfo[]
  changedNodeIds: string[]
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

interface FinalState {
  node: ProseMirrorNode
  parentId: string
  index: number
  textContent: ProseMirrorNode[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function nodeId(node: ProseMirrorNode): string | null {
  const id = node.attrs?.id ?? node.attrs?.nodeId
  return typeof id === 'string' && id.length > 0 ? id : null
}

function stableKey(node: ProseMirrorNode, path: string): string {
  return nodeId(node) ?? `path:${path}`
}

function flattenDocument(document: Record<string, unknown>): Map<string, FlatNode> {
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

function nodeAttributes(node: ProseMirrorNode): Record<string, unknown> {
  const attrs = node.attrs ?? {}
  return Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== 'id' && key !== 'nodeId'))
}

function directTextContent(node: ProseMirrorNode): ProseMirrorNode[] {
  const content = Array.isArray(node.content) ? node.content as ProseMirrorNode[] : []
  return content.filter((child) => child.type === 'text')
}

function manualTextContent(value: unknown): ProseMirrorNode[] {
  if (typeof value === 'string') return [{ type: 'text', text: value }]
  if (isRecord(value) && typeof value.type === 'string') {
    if (value.type === 'text') return [deepClone(value) as ProseMirrorNode]
    if (Array.isArray(value.content)) return deepClone(value.content) as ProseMirrorNode[]
  }
  throw new Error('INVALID_MANUAL_RESOLUTION')
}

function conflictId(nodeIdValue: string, type: ConflictType, detail?: string): string {
  return `${nodeIdValue}:${type}${detail ? `:${detail}` : ''}`
}

function position(flatNode: FlatNode): string {
  return `${flatNode.parentId}:${flatNode.index}`
}

function resolutionFor(
  resolutions: Map<string, MergeResolution>,
  id: string,
): MergeResolution | undefined {
  return resolutions.get(id)
}

function resolvedValue(
  resolution: MergeResolution | undefined,
  userA: unknown,
  userB: unknown,
  base: unknown,
): unknown {
  if (!resolution) return base
  if (resolution.choice === 'userA') return userA
  if (resolution.choice === 'userB') return userB
  return resolution.manualValue
}

function mergeNodeData(
  baseNode: ProseMirrorNode,
  userANode: ProseMirrorNode,
  userBNode: ProseMirrorNode,
  nodeIdValue: string,
  resolutions: Map<string, MergeResolution>,
): FinalState {
  const baseAttrs = nodeAttributes(baseNode)
  const aAttrs = nodeAttributes(userANode)
  const bAttrs = nodeAttributes(userBNode)
  const attrs = { ...(baseNode.attrs ?? {}) }
  const attrKeys = new Set([...Object.keys(baseAttrs), ...Object.keys(aAttrs), ...Object.keys(bAttrs)])

  for (const key of attrKeys) {
    const baseValue = baseAttrs[key]
    const aValue = aAttrs[key]
    const bValue = bAttrs[key]
    if (deepEqual(aValue, bValue)) {
      attrs[key] = aValue
    } else if (deepEqual(aValue, baseValue)) {
      attrs[key] = bValue
    } else if (deepEqual(bValue, baseValue)) {
      attrs[key] = aValue
    } else {
      attrs[key] = resolvedValue(
        resolutionFor(resolutions, conflictId(nodeIdValue, 'attribute', key)),
        aValue,
        bValue,
        baseValue,
      )
    }
  }

  const baseText = nodeText(baseNode)
  const aText = nodeText(userANode)
  const bText = nodeText(userBNode)
  let textContent: ProseMirrorNode[]
  if (aText === bText) {
    textContent = directTextContent(userANode)
  } else if (aText === baseText) {
    textContent = directTextContent(userBNode)
  } else if (bText === baseText) {
    textContent = directTextContent(userANode)
  } else {
    const resolution = resolutionFor(resolutions, conflictId(nodeIdValue, 'text'))
    const selected = resolvedValue(resolution, userANode, userBNode, baseNode)
    if (typeof selected === 'string') {
      textContent = manualTextContent(selected)
    } else if (isRecord(selected) && typeof selected.type === 'string') {
      textContent = directTextContent(selected as ProseMirrorNode)
    } else {
      textContent = directTextContent(baseNode)
    }
  }

  const node = deepClone(baseNode)
  node.attrs = attrs
  delete node.content
  return {
    node,
    parentId: 'doc',
    index: 0,
    textContent,
  }
}

function applyResolution(
  conflict: ConflictInfo,
  resolution: MergeResolution | undefined,
  userA: FlatNode | undefined,
  userB: FlatNode | undefined,
): FlatNode | undefined {
  if (!resolution) return undefined
  if (resolution.choice === 'userA') return userA
  if (resolution.choice === 'userB') return userB
  if (isRecord(resolution.manualValue) && typeof resolution.manualValue.type === 'string') {
    const manualNode = deepClone(resolution.manualValue) as ProseMirrorNode
    const selected = userA ?? userB
    return {
      node: manualNode,
      parentId: selected?.parentId ?? 'doc',
      index: selected?.index ?? 0,
      path: selected?.path ?? '',
    }
  }
  return undefined
}

function buildDocument(
  baseDocument: Record<string, unknown>,
  states: Map<string, FinalState>,
): Record<string, unknown> {
  const buildNode = (id: string, stack: Set<string>): ProseMirrorNode => {
    const state = states.get(id)
    if (!state) throw new Error('MERGE_STATE_MISSING')
    if (stack.has(id)) throw new Error('INVALID_PROSEMIRROR_DOCUMENT')
    const nextStack = new Set(stack)
    nextStack.add(id)
    const children = [...states.entries()]
      .filter(([childId, child]) => childId !== id && child.parentId === id)
      .sort(([, a], [, b]) => a.index - b.index)
    const node = deepClone(state.node)
    if (children.length > 0) {
      node.content = children.map(([childId]) => buildNode(childId, nextStack))
    } else if (state.textContent.length > 0) {
      node.content = deepClone(state.textContent)
    } else {
      delete node.content
    }
    return node
  }

  const roots = [...states.entries()]
    .filter(([, state]) => state.parentId === 'doc')
    .sort(([, a], [, b]) => a.index - b.index)
  return {
    ...deepClone(baseDocument),
    type: 'doc',
    content: roots.map(([id]) => buildNode(id, new Set())),
  }
}

export function mergeDocuments(
  baseDocument: unknown,
  userADocument: unknown,
  userBDocument: unknown,
  resolutions: MergeResolution[],
  allowUnresolved = false,
): MergeResult {
  if (!validateProseMirrorDocument(baseDocument)
    || !validateProseMirrorDocument(userADocument)
    || !validateProseMirrorDocument(userBDocument)) {
    throw new Error('INVALID_PROSEMIRROR_DOCUMENT')
  }

  const conflicts = detectConflicts(baseDocument, userADocument, userBDocument)
  const resolutionMap = new Map(resolutions.map((resolution) => [resolution.conflictId, resolution]))
  const conflictIds = new Set(conflicts.map((conflict) => conflict.id))
  if (resolutions.some((resolution) => !['userA', 'userB', 'manual'].includes(resolution.choice))) {
    throw new Error('INVALID_RESOLUTION')
  }
  if ([...resolutionMap.keys()].some((id) => !conflictIds.has(id))) {
    throw new Error('INVALID_RESOLUTION')
  }
  const unresolved = conflicts.filter((conflict) => !resolutionMap.has(conflict.id))
  if (unresolved.length > 0 && !allowUnresolved) throw new Error('MERGE_CONFLICTS_UNRESOLVED')

  const base = flattenDocument(baseDocument)
  const userA = flattenDocument(userADocument)
  const userB = flattenDocument(userBDocument)
  const states = new Map<string, FinalState>()
  const changedNodeIds = new Set<string>()
  const ids = new Set([...base.keys(), ...userA.keys(), ...userB.keys()])

  for (const id of ids) {
    const baseNode = base.get(id)
    const aNode = userA.get(id)
    const bNode = userB.get(id)
    const conflictFor = (type: ConflictType, detail?: string) =>
      conflicts.find((conflict) => conflict.id === conflictId(id, type, detail))
    const resolutionForConflict = (type: ConflictType, detail?: string) =>
      resolutionFor(resolutionMap, conflictId(id, type, detail))

    if (!baseNode) {
      const selected = aNode && bNode && deepEqual(aNode.node, bNode.node)
        ? aNode
        : aNode && !bNode
          ? aNode
          : bNode && !aNode
            ? bNode
            : undefined
      const addConflict = conflictFor('add')
      const resolution = resolutionForConflict('add')
      const resolved = selected ?? applyResolution(addConflict ?? {
        id: conflictId(id, 'add'),
        nodeId: id,
        type: 'add',
        baseValue: null,
        userAValue: aNode?.node ?? null,
        userBValue: bNode?.node ?? null,
        resolutionStatus: 'unresolved',
      }, resolution, aNode, bNode)
      if (resolved) {
        states.set(id, {
          node: deepClone(resolved.node),
          parentId: resolved.parentId,
          index: resolved.index,
          textContent: directTextContent(resolved.node),
        })
        changedNodeIds.add(id)
      }
      continue
    }

    if (!aNode || !bNode) {
      const missingA = !aNode
      const other = missingA ? bNode : aNode
      const deleteConflict = conflictFor('delete-update')
      const resolution = resolutionForConflict('delete-update')
      if (!deleteConflict) {
        continue
      }
      const resolved = applyResolution(deleteConflict, resolution, aNode, bNode)
      if (resolution?.choice === 'userA' && missingA) {
        continue
      }
      if (resolution?.choice === 'userB' && !missingA) {
        continue
      }
      if (resolved) {
        states.set(id, {
          node: deepClone(resolved.node),
          parentId: resolved.parentId,
          index: resolved.index,
          textContent: directTextContent(resolved.node),
        })
        changedNodeIds.add(id)
      } else {
        states.set(id, {
          node: deepClone(baseNode.node),
          parentId: baseNode.parentId,
          index: baseNode.index,
          textContent: directTextContent(baseNode.node),
        })
      }
      continue
    }

    const merged = mergeNodeData(baseNode.node, aNode.node, bNode.node, id, resolutionMap)
    let parentId = baseNode.parentId
    let index = baseNode.index
    const basePosition = position(baseNode)
    const aPosition = position(aNode)
    const bPosition = position(bNode)
    if (aPosition === basePosition && bPosition !== basePosition) {
      parentId = bNode.parentId
      index = bNode.index
    } else if (bPosition === basePosition && aPosition !== basePosition) {
      parentId = aNode.parentId
      index = aNode.index
    } else if (aPosition === bPosition) {
      parentId = aNode.parentId
      index = aNode.index
    } else if (aPosition !== bPosition) {
      const moveResolution = resolutionForConflict('move')
      const moveConflict = conflictFor('move')
      const selected = moveResolution?.choice === 'userA'
        ? aNode
        : moveResolution?.choice === 'userB'
          ? bNode
          : moveConflict
            ? applyResolution(moveConflict, moveResolution, aNode, bNode)
            : undefined
      if (selected) {
        parentId = selected.parentId
        index = selected.index
      }
    }

    states.set(id, {
      node: merged.node,
      parentId,
      index,
      textContent: merged.textContent,
    })
    if (!deepEqual(baseNode.node, merged.node)
      || nodeText(baseNode.node) !== nodeText(merged.node)
      || parentId !== baseNode.parentId
      || index !== baseNode.index) {
      changedNodeIds.add(id)
    }
  }

  const resolvedConflicts = conflicts.map((conflict) => ({
    ...conflict,
    resolutionStatus: resolutionMap.has(conflict.id) ? 'resolved' as const : 'unresolved' as const,
  }))
  return {
    document: buildDocument(baseDocument, states),
    conflicts: resolvedConflicts,
    changedNodeIds: [...changedNodeIds],
  }
}

export function previewMerge(
  baseDocument: unknown,
  userADocument: unknown,
  userBDocument: unknown,
): MergeResult {
  return mergeDocuments(baseDocument, userADocument, userBDocument, [], true)
}
