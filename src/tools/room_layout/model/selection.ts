/**
 * 选择编码：元素的 `id` 与房间构件的 `#edge:i` / `#vertex:i` 共用一个字符串槽位。
 *
 * 为什么复用 `selection: string`：页面里选中态贯穿画布高亮、右侧属性面板、
 * 删除、撤销校验等十余处；引入判别联合会牵动所有调用点。这里用带 `#` 前缀的
 * 命名空间编码，既有 id（`cab-1`、`row-2`、`guide-3`…）不含 `#`，不会冲突。
 */

export const EDGE_PREFIX = '#edge:'
export const VERTEX_PREFIX = '#vertex:'

export type PartSelection = { kind: 'edge'; index: number } | { kind: 'vertex'; index: number }

export function encodeEdge(index: number): string {
  return `${EDGE_PREFIX}${Math.max(0, Math.trunc(index))}`
}

export function encodeVertex(index: number): string {
  return `${VERTEX_PREFIX}${Math.max(0, Math.trunc(index))}`
}

function parseIndex(raw: string): number | null {
  if (!raw.trim()) return null
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0) return null
  return Math.trunc(value)
}

export function decodeSelection(value: string | null | undefined): PartSelection | null {
  if (!value) return null
  if (value.startsWith(EDGE_PREFIX)) {
    const index = parseIndex(value.slice(EDGE_PREFIX.length))
    return index === null ? null : { kind: 'edge', index }
  }
  if (value.startsWith(VERTEX_PREFIX)) {
    const index = parseIndex(value.slice(VERTEX_PREFIX.length))
    return index === null ? null : { kind: 'vertex', index }
  }
  return null
}

export function isPartSelection(value: string | null | undefined): boolean {
  return decodeSelection(value) !== null
}

/** 顶点/边序号是否还在轮廓范围内（切楼层、删点后用来兜底）。 */
export function isPartSelectionInRange(
  value: string | null | undefined,
  vertexCount: number,
): boolean {
  const part = decodeSelection(value)
  if (!part) return false
  if (vertexCount < 3) return false
  return part.index < vertexCount
}
