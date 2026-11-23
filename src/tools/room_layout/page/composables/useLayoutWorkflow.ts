/**
 * 工作流：步骤切换、生成推进、目标/规则/自动策略、固化/清空/优化/重置。
 */
import { computed } from 'vue'
import { findManualItem, makeId, stageOfItem } from '../../model/doc'
import { stepSpec, stageOfStep, type StepKey } from '../../model/steps'
import { optimizeAuto } from '../../engine/optimizer'
import { stageAtThrough } from '../../model/stage'
import { STAGE_LABELS, NEXT_STAGE } from '../labels'
import type { LayoutDoc, LayoutItem, StageKey } from '../../model/types'
import type { LayoutRules } from '../../types'
import type { LayoutSession } from '../session'
import { eventChecked, eventNumber } from '../domEvents'

export function useLayoutWorkflow(session: LayoutSession) {
  const {
    doc,
    scene,
    mode,
    through,
    stage,
    activeStep,
    selection,

    tool,
    update,
    commit,
    notify,
    reset,
    generateTo,
    generateAll,

    activeOpenings,
  } = session

  /** 当前步骤覆盖的引擎阶段（机柜步骤含 rows + cabinets，见 `STEP_SPECS`）。 */
  function stepStages(): StageKey[] {
    const spec = stepSpec(activeStep.value)
    return spec.stages.length > 0 ? spec.stages : [stageOfStep(activeStep.value)]
  }

  /** 当前步骤的「生成到哪个阶段」：取步骤的最后一个阶段（机柜 → cabinets，含行带）。 */
  function stepTargetStage(): StageKey {
    const stages = stepStages()
    return stages[stages.length - 1] ?? stageOfStep(activeStep.value)
  }

  const nextActionLabel = computed(() => NEXT_STAGE[stepTargetStage()]?.label ?? '生成本步')
  const generatedStageLabel = computed(() => {
    const stage = stageAtThrough(through.value)
    return stage ? STAGE_LABELS[stage] : '未生成'
  })

  function goStep(next: StepKey): void {
    activeStep.value = next
    stage.value = stageOfStep(next)
    tool.value = 'select'
    selection.value = null
  }

  /** 「生成本步」按**步骤**走，不按 `stage`：第 4 步选了「加行带」时 stage 会变成 rows，
   *  但这一步该生成的是 rows + cabinets。 */
  function generateStage(): void {
    const target = stepTargetStage()
    generateTo(target)
    notify(`已重新生成「${STAGE_LABELS[target]}」；下游按需继续生成`)
  }

  function generateNext(): void {
    const current = stepTargetStage()
    const target = NEXT_STAGE[current]?.stage ?? current
    generateTo(target)
    notify(`已生成到「${STAGE_LABELS[target]}」；下游按需继续生成`)
  }

  /** 第 3 步：清空本步手工布置（配套 + 铜管），回到“未布置”的干净状态。 */
  function onGoalInput(key: keyof LayoutDoc['goals'], event: Event): void {
    const value = eventNumber(event)
    update((draft) => {
      draft.goals[key] = value
    }, '目标')
  }

  function onRuleInput(key: keyof LayoutRules, event: Event): void {
    const value = eventNumber(event)
    if (!Number.isFinite(value) || value <= 0) return
    update((draft) => {
      draft.rules[key] = value
    }, '规则')
  }

  function onAutoPerRow(event: Event): void {
    const value = Math.max(0, Math.round(eventNumber(event)))
    update((draft) => {
      draft.auto.perRow = value
    }, '自动策略')
  }

  function onAutoSide(key: 'powerSide' | 'batterySide', event: Event): void {
    const value = (event.target as HTMLSelectElement).value as 'auto' | 'left' | 'right'
    update((draft) => {
      draft.auto[key] = value
    }, '自动策略')
  }

  function onAutoAddRow(event: Event): void {
    const value = eventChecked(event)
    update((draft) => {
      draft.auto.autoAddRow = value
    }, '自动策略')
  }

  function freezeStage(): void {
    const manualIds = new Set(doc.value.items.map((item) => item.id))
    const additions: LayoutItem[] = []
    // 按阶段顺序固化（rows 在 cabinets 之前），保证机柜的 rowId 指向已固化的行带
    for (const current of stepStages()) {
      if (current === 'rows') {
        for (const row of scene.value.rows) {
          if (row.origin !== 'auto') continue
          if (manualIds.has(row.id)) continue
          additions.push({
            id: makeId('man-row'),
            kind: 'row',
            axis: row.axis,
            x: row.x,
            y: row.y,
            length: row.length,
            label: row.label,
            angle: row.angle,
            ...(row.depth !== doc.value.rules.cabinetD ? { depth: row.depth } : {}),
            locked: true,
          })
        }
      } else if (current === 'cabinets') {
        for (const item of scene.value.equipment) {
          if (item.kind !== 'cabinet' || item.origin !== 'auto') continue
          additions.push({
            id: makeId('man-cab'),
            kind: 'cabinet',
            rect: { ...item.rect },
            label: item.label,
            rotation: item.rotation,
            locked: true,
            ...(item.rowId ? { rowId: item.rowId } : {}),
            ...(item.props ? { props: { ...item.props } } : {}),
            ...(item.cabinetProps ? { cabinetProps: { ...item.cabinetProps } } : {}),
          })
        }
      } else if (current === 'support') {
        for (const item of scene.value.equipment) {
          if (item.kind === 'cabinet' || item.kind === 'column' || item.origin !== 'auto') continue
          additions.push({
            id: makeId(`man-${item.kind}`),
            kind: item.kind,
            rect: { ...item.rect },
            label: item.label,
            rotation: item.rotation,
            locked: true,
          })
        }
      } else if (current === 'trays') {
        for (const tray of scene.value.trays) {
          if (tray.origin !== 'auto') continue
          additions.push({
            id: makeId('man-tray'),
            kind: 'tray',
            points: tray.points.map((point) => ({ ...point })),
            width: tray.width,
            role: tray.role,
            ...(tray.rowId ? { rowId: tray.rowId } : {}),
            locked: true,
          })
        }
      }
    }
    if (additions.length === 0) {
      notify('当前步骤没有可固化的自动项')
      return
    }
    update((draft) => {
      draft.items.push(...additions)
    }, '固化本步骤')
    notify(`已固化 ${additions.length} 项`)
  }

  function clearStageManual(): void {
    const stages = new Set(stepStages())
    const items = doc.value.items.filter((item) => stages.has(stageOfItem(item)))
    if (items.length === 0) {
      notify('当前步骤没有手工项')
      return
    }
    const label = STAGE_LABELS[stepTargetStage()]
    if (!window.confirm(`清空「${label}」的 ${items.length} 个手工项？`)) return
    update((draft) => {
      draft.items = draft.items.filter((item) => !stages.has(stageOfItem(item)))
    }, '清空手工项')
    selection.value = null
  }

  /** 清空当前层的门窗与楼梯（柱/禁布由「清空柱/禁布」处理）。 */
  function clearRoomExtras(): void {
    const count = activeOpenings.value.length + doc.value.stairs.length
    if (count === 0) {
      notify('当前没有门窗/楼梯')
      return
    }
    if (!window.confirm(`清空当前层的 ${count} 个门窗/楼梯？`)) return
    update((draft) => {
      draft.openings = draft.openings.filter((item) => item.levelId !== draft.activeLevelId)
      draft.stairs = draft.stairs.filter((item) => item.levelId !== draft.activeLevelId)
    }, '清空门窗/楼梯')
    selection.value = null
  }

  function autoRows(): void {
    update((draft) => {
      draft.auto.perRow = 0
    }, '自动布列')
    notify('已按房间宽度重新提案行带；手工行带保留')
  }

  function optimize(): void {
    const result = optimizeAuto(doc.value)
    commit(result.doc, '优化未锁定')
    if (mode.value === 'manual') generateAll()
    notify(
      `优化完成：评分 ${result.before.toFixed(1)} → ${result.after.toFixed(1)}（手工项未移动）`,
    )
  }

  function locate(ids: string[]): void {
    const id = ids.find((candidate) => {
      return (
        scene.value.equipment.some((item) => item.id === candidate) ||
        scene.value.rows.some((item) => item.id === candidate) ||
        scene.value.trays.some((item) => item.id === candidate) ||
        scene.value.stairs.some((item) => item.id === candidate) ||
        doc.value.openings.some((item) => item.id === candidate) ||
        (doc.value.guides ?? []).some((item) => item.id === candidate) ||
        doc.value.items.some((item) => item.id === candidate)
      )
    })
    if (!id) return
    selection.value = id
    const manual = findManualItem(doc.value, id)
    if (manual) stage.value = stageOfItem(manual)
  }

  function resetAll(): void {
    if (!window.confirm('重置为默认 12×8 m 房间和 24 台机柜？当前方案会被替换（可撤销）。')) return
    reset()
    selection.value = null
    stage.value = 'room'
    tool.value = 'select'
  }

  return {
    nextActionLabel,
    generatedStageLabel,
    goStep,
    generateStage,
    generateNext,
    onGoalInput,
    onRuleInput,
    onAutoPerRow,
    onAutoSide,
    onAutoAddRow,
    freezeStage,
    clearStageManual,
    clearRoomExtras,
    autoRows,
    optimize,
    locate,
    resetAll,
  }
}
