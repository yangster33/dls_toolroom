import type { LayoutScene, SceneDiff } from './types'
import type { Rect } from '../types'

interface DiffEntry {
  rect: Rect
  angle: number
  locked: boolean
}

function sceneEntries(scene: LayoutScene): Map<string, DiffEntry> {
  const entries = new Map<string, DiffEntry>()
  for (const row of scene.rows) {
    entries.set(row.id, {
      rect: { x: row.x, y: row.y, w: row.length, h: row.depth },
      angle: row.angle,
      locked: row.origin === 'manual',
    })
  }
  for (const item of scene.equipment) {
    entries.set(item.id, {
      rect: item.rect,
      angle: item.rotation,
      locked: item.origin === 'manual',
    })
  }
  for (const tray of scene.trays) {
    const xs = tray.points.map((point) => point.x)
    const ys = tray.points.map((point) => point.y)
    const minX = Math.min(...xs)
    const minY = Math.min(...ys)
    entries.set(tray.id, {
      rect: { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY },
      angle: 0,
      locked: tray.origin === 'manual',
    })
  }
  return entries
}

function sameEntry(a: DiffEntry, b: DiffEntry): boolean {
  return (
    a.rect.x === b.rect.x &&
    a.rect.y === b.rect.y &&
    a.rect.w === b.rect.w &&
    a.rect.h === b.rect.h &&
    Math.abs(a.angle - b.angle) < 1e-6
  )
}

export function diffScene(previous: LayoutScene | null, next: LayoutScene): SceneDiff {
  const before = previous ? sceneEntries(previous) : new Map<string, DiffEntry>()
  const after = sceneEntries(next)
  const added: string[] = []
  const removed: string[] = []
  const moved: string[] = []
  const lockedTouched: string[] = []

  for (const [id, entry] of after) {
    const old = before.get(id)
    if (!old) {
      added.push(id)
      continue
    }
    if (!sameEntry(old, entry)) {
      moved.push(id)
      if (old.locked) lockedTouched.push(id)
    }
  }
  for (const id of before.keys()) {
    if (!after.has(id)) removed.push(id)
  }

  return { added, removed, moved, lockedTouched }
}
