import type { LayoutScene, LayoutDoc, StageKey } from './types'

/**
 * 引擎阶段顺序 —— **必须与 `engine/compute()` 里 `guard('…')` 的首次出现顺序一致**。
 *
 * 第 3 步把「配套」提到了「机柜列 / 机柜」之前（配套先放，机柜避让配套），
 * 所以这里是 `room → support → rows → cabinets → trays → cables`。
 * 顺序守卫见 `__tests__/stageOrder.spec.ts`：改一边不改另一边会直接红。
 */
export const STAGE_ORDER: StageKey[] = ['room', 'support', 'rows', 'cabinets', 'trays', 'cables']

/**
 * `ui.v2` 时代的旧顺序（配套在机柜之后）。
 *
 * 只用于把老用户的 `through` 数字迁移到新顺序，**不要**在业务代码里引用。
 */
export const LEGACY_STAGE_ORDER_V2: StageKey[] = [
  'room',
  'rows',
  'cabinets',
  'support',
  'trays',
  'cables',
]

export function isStageKey(value: unknown): value is StageKey {
  return typeof value === 'string' && (STAGE_ORDER as string[]).includes(value)
}

export function stageIndex(stage: StageKey): number {
  return STAGE_ORDER.indexOf(stage)
}

/** through 是“已生成到第几阶段”的计数：1=只有房间，STAGE_ORDER.length=全部。 */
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

/**
 * `ui.v2` 的 `through`（按旧序计数）→ 新序的 `through`。
 *
 * 规则是**「不丢已生成内容」**：旧 `through` 覆盖了哪些阶段，新 `through` 至少覆盖同样这些阶段。
 * 因为 support 在新序里更靠前，个别取值会顺带把 support 也算成已生成（例如旧 2 = 房间+行带 →
 * 新 3 = 房间+配套+行带）。这是顺序修正的必然结果，比「按数量平移」少丢内容。
 *
 * 映射表：1→1、2→3、3→4、4→4、5→5、6→6；非数字/越界一律回落 1。
 */
export function migrateThroughFromV2(through: unknown): number {
  if (typeof through !== 'number' || !Number.isFinite(through)) return 1
  const count = Math.max(1, Math.min(LEGACY_STAGE_ORDER_V2.length, Math.round(through)))
  const kept = LEGACY_STAGE_ORDER_V2.slice(0, count)
  const deepest = Math.max(...kept.map((stage) => stageIndex(stage)))
  return Math.max(1, deepest + 1)
}

export function targetCabinetCount(doc: LayoutDoc): number {
  const manual = doc.items.filter((item) => item.kind === 'cabinet').length
  return Math.max(manual, Math.round(doc.goals.cabinetCount * (1 - doc.goals.reservedRatio)))
}
