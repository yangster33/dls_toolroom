/** 在真实组件实例里运行 composable，让 onMounted / watch 正常触发。 */
import { createApp } from 'vue'

export function withSetup<T>(composable: () => T): { result: T; unmount: () => void } {
  let result!: T
  const app = createApp({
    setup() {
      result = composable()
      return () => null
    },
  })
  app.mount(document.createElement('div'))
  return { result, unmount: () => app.unmount() }
}
