import type { LayoutScene, LayoutDoc, StageKey } from './types'

export const STAGE_ORDER: StageKey[] = ['room', 'rows', 'cabinets', 'support', 'trays', 'cables']

export function stageIndex(stage: StageKey): number {
  return STAGE_ORDER.indexOf(stage)
}

/** through 是“已生成到第几阶段”的计数：0=只有房间，6=全部。 */
export function generatedThrough(stage: StageKey): number {
  return stageIndex(stage) + 1
}

export function stageAtThrough(through: number): StageKey | null {
  if (through <= 0) return null
  return STAGE_ORDER[Math.min(STAGE_ORDER.length, through) - 1] ?? null
}

export function isSceneThrough(scene: LayoutScene, through: number): boolean {
  return through >= STAGE_ORDER.length
}

export function targetCabinetCount(doc: LayoutDoc): number {
  const manual = doc.items.filter((item) => item.kind === 'cabinet').length
  return Math.max(manual, Math.round(doc.goals.cabinetCount * (1 - doc.goals.reservedRatio)))
}
