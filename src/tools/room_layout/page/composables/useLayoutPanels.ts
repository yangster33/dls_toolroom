/**
 * 面板小读数：图例开关/闪烁、墙边列表、状态栏变更文案。
 */
import { computed, ref, type ComputedRef } from 'vue'
import type { LayoutSession } from '../session'

export function useLayoutPanels(session: LayoutSession, showFloorLegend: ComputedRef<boolean>) {
  const { scene, activeLevel, showEquipmentLayer, lastChange } = session

  const showEquipmentLegend = computed(() => showEquipmentLayer.value)
  const showPipeLegend = computed(() => scene.value.acPipes.length > 0)
  const legendFlash = ref<{ key: string; nonce: number } | null>(null)
  function flashLegend(key: string): void {
    legendFlash.value = { key, nonce: Date.now() }
  }
  const showCanvasLegend = computed(
    () => showFloorLegend.value || showEquipmentLegend.value || showPipeLegend.value,
  )
  const roomEdges = computed(() => {
    const outline = activeLevel.value.outline
    return outline.map((point, index) => {
      const next = outline[(index + 1) % outline.length]!
      const length = Math.hypot(next.x - point.x, next.y - point.y)
      return {
        index,
        key: `edge-${index}`,
        label: `P${index + 1}→P${((index + 1) % outline.length) + 1}`,
        length: formatLength(length),
      }
    })
  })

  function formatLength(value: number): string {
    if (value >= 1000) return `${(value / 1000).toFixed(2)} m`
    return `${Math.round(value)} mm`
  }

  const changeText = computed(() => {
    const change = lastChange.value
    if (!change) return ''
    const parts: string[] = []
    if (change.added.length) parts.push(`新增 ${change.added.length}`)
    if (change.moved.length) parts.push(`移动 ${change.moved.length}`)
    if (change.removed.length) parts.push(`删除 ${change.removed.length}`)
    if (change.lockedTouched.length) parts.push(`锁定项异动 ${change.lockedTouched.length}`)
    return parts.length ? `${change.label}：${parts.join(' · ')}` : change.label
  })

  return {
    showEquipmentLegend,
    showPipeLegend,
    legendFlash,
    flashLegend,
    showCanvasLegend,
    roomEdges,
    formatLength,
    changeText,
  }
}
