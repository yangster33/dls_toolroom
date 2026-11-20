/**
 * 校核面板：可见检查项过滤 + 阈值/开关编辑 + 900ms 防抖实时徽章。
 */
import { computed, onScopeDispose, ref, watch } from 'vue'
import {
  mergeCheckConfig,
  type CheckRuleKey,
  type CheckThresholdKey,
} from '../../model/checkConfig'
import { stepSpec } from '../../model/steps'
import type { LayoutSession } from '../session'

export function useLayoutChecks(session: LayoutSession) {
  const { scene, activeStep, roomOnly, checkConfig, setCheckConfig, notify } = session

  const visibleChecks = computed(() => {
    const simpleStep = activeStep.value === 'room' || activeStep.value === 'floor'
    if (!roomOnly.value) return scene.value.checks
    return simpleStep
      ? scene.value.checks.filter((check) => check.key === 'room-area')
      : scene.value.checks
  })
  const visibleIssues = computed(() => {
    if (!roomOnly.value) return scene.value.issues
    const stages = stepSpec(activeStep.value).stages
    return scene.value.issues.filter((issue) => stages.includes(issue.stage))
  })

  function onThresholdChange(key: CheckThresholdKey, event: Event): void {
    const value = Number((event.target as HTMLInputElement).value)
    setCheckConfig(
      mergeCheckConfig({
        thresholds: { ...checkConfig.value.thresholds, [key]: value },
        disabled: checkConfig.value.disabled,
      }),
    )
  }

  function onRuleToggle(key: CheckRuleKey, event: Event): void {
    const on = (event.target as HTMLInputElement).checked
    const disabled = new Set<string>(checkConfig.value.disabled)
    if (on) disabled.delete(key)
    else disabled.add(key)
    setCheckConfig(
      mergeCheckConfig({
        thresholds: checkConfig.value.thresholds,
        disabled: [...disabled],
      }),
    )
  }

  function resetCheckConfig(): void {
    setCheckConfig(mergeCheckConfig(null))
    notify('校核阈值已恢复默认')
  }

  /* ---------------- 实时检查徽章（防抖 900ms + 只报增量） ---------------- */

  const LIVE_CHECK_KEYS = ['overlap', 'inside'] as const
  const liveBadge = ref(0)
  const livePrev = ref<Set<string> | null>(null)
  let liveTimer: ReturnType<typeof setTimeout> | null = null

  watch(
    () => scene.value.checks,
    (checks) => {
      if (liveTimer) clearTimeout(liveTimer)
      liveTimer = setTimeout(() => {
        liveTimer = null
        const keys = new Set<string>()
        for (const check of checks) {
          if (!(LIVE_CHECK_KEYS as readonly string[]).includes(check.key)) continue
          for (const issue of check.issues ?? []) {
            keys.add(`${check.key}:${issue.elementIds.join(',')}`)
          }
        }
        liveBadge.value = keys.size
        const prev = livePrev.value
        if (prev) {
          const added = [...keys].filter((key) => !prev.has(key)).length
          if (added > 0) notify(`新增 ${added} 处布局问题`)
          else if (!keys.size && prev.size) notify('布局问题已全部解决')
        }
        livePrev.value = keys
      }, 900)
    },
  )

  onScopeDispose(() => {
    if (liveTimer) clearTimeout(liveTimer)
  })

  return {
    visibleChecks,
    visibleIssues,
    onThresholdChange,
    onRuleToggle,
    resetCheckConfig,
    liveBadge,
  }
}
