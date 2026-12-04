/**
 * 页面级 API：把各域 composable 的返回值装配成一个对象，供面板组件 inject。
 * 这样面板不需要重复调用 composable（避免重复 watcher/ref），也无需层层 props。
 */
import { inject, provide, type InjectionKey } from 'vue'
import type { useLayoutSession } from './session'
import type { useFloorStep } from './steps/floor/useFloorStep'
import type { useLayoutSelection } from './composables/useLayoutSelection'
import type { useLayoutItemCommands } from './composables/useLayoutItemCommands'
import type { useSupportStep } from './steps/support/useSupportStep'
import type { useLayoutTools } from './composables/useLayoutTools'
import type { useRoomStep } from './steps/room/useRoomStep'
import type { useCabinetStep } from './steps/cabinets/useCabinetStep'
import type { useTrayStep } from './steps/trays/useTrayStep'
import type { useLayoutChecks } from './composables/useLayoutChecks'
import type { useLayoutWorkflow } from './composables/useLayoutWorkflow'
import type { useLayoutPlacement } from './composables/useLayoutPlacement'
import type { useLayoutPanels } from './composables/useLayoutPanels'
import type { useLayoutExport } from './composables/useLayoutExport'
import type { useLayoutKeyboard } from './composables/useLayoutKeyboard'

export interface PageApi {
  session: ReturnType<typeof useLayoutSession>
  floor: ReturnType<typeof useFloorStep>
  selection: ReturnType<typeof useLayoutSelection>
  items: ReturnType<typeof useLayoutItemCommands>
  support: ReturnType<typeof useSupportStep>
  cabinets: ReturnType<typeof useCabinetStep>
  trays: ReturnType<typeof useTrayStep>
  tools: ReturnType<typeof useLayoutTools>
  room: ReturnType<typeof useRoomStep>
  checks: ReturnType<typeof useLayoutChecks>
  workflow: ReturnType<typeof useLayoutWorkflow>
  placement: ReturnType<typeof useLayoutPlacement>
  panels: ReturnType<typeof useLayoutPanels>
  exporter: ReturnType<typeof useLayoutExport>
  keyboard: ReturnType<typeof useLayoutKeyboard>
}

const PAGE_API: InjectionKey<PageApi> = Symbol('room-layout-page-api')

export function providePageApi(api: PageApi): void {
  provide(PAGE_API, api)
}

export function usePageApi(): PageApi {
  const api = inject(PAGE_API)
  if (!api) throw new Error('room-layout page api not provided')
  return api
}
