/**
 * 未锁定项优化：只改 auto 配置（每列柜数、电源/电池侧、自动加列），
 * 手工项作为硬约束由 compute 保持不动。
 */
import { createRng } from '../rng'
import { compute } from './compute'
import type { LayoutDoc, LayoutScene } from '../model/types'
import { cloneDoc } from '../model/doc'
import { activeLevel } from '../model/levels'

function score(scene: LayoutScene): number {
  const errors = scene.issues.filter((issue) => issue.severity === 'error').length
  const shortfall = Math.max(0, scene.metrics.targetCabinets - scene.metrics.cabinetCount)
  return scene.metrics.score + errors * 1000 + shortfall * 50
}

function maxPerRow(doc: LayoutDoc): number {
  const width = Math.max(
    0,
    activeLevel(doc).outline.reduce((max, point) => Math.max(max, point.x), 0),
  )
  return Math.max(1, Math.floor(width / doc.rules.cabinetW))
}

export function optimizeAuto(doc: LayoutDoc): { doc: LayoutDoc; before: number; after: number } {
  const base = cloneDoc(doc)
  const before = score(compute(base))
  const rng = createRng(base.auto.seed)
  let current = cloneDoc(base)
  let currentScore = before
  let best = current
  let bestScore = before
  let temperature = Math.max(1, Math.abs(before) * 0.12)

  for (let index = 0; index < 80; index += 1) {
    const candidate = cloneDoc(current)
    const action = rng.int(0, 4)
    const limit = maxPerRow(candidate)
    if (action === 0) {
      const next =
        candidate.auto.perRow === 0
          ? rng.int(4, limit)
          : candidate.auto.perRow + (rng.next() < 0.5 ? -1 : 1)
      candidate.auto.perRow = Math.max(0, Math.min(limit, next))
    } else if (action === 1) {
      candidate.auto.powerSide = rng.pick(['auto', 'left', 'right'] as const)
    } else if (action === 2) {
      candidate.auto.batterySide = rng.pick(['auto', 'left', 'right'] as const)
    } else {
      candidate.auto.autoAddRow = !candidate.auto.autoAddRow
    }

    const candidateScore = score(compute(candidate))
    const delta = candidateScore - currentScore
    if (delta <= 0 || rng.next() < Math.exp(-delta / Math.max(temperature, 1e-6))) {
      current = candidate
      currentScore = candidateScore
      if (candidateScore < bestScore) {
        best = candidate
        bestScore = candidateScore
      }
    }
    temperature *= 0.97
  }

  return { doc: best, before, after: bestScore }
}
