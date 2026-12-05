/* oxlint-disable no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { computed } from 'vue'
import type { DimensionGeometry } from '../../model/dimensions'
import { decodeSelection } from '../../model/selection'
import { edgeFrame, stretchEdge } from '../../model/edgeDrag'

export function useCanvasEdges(props: any, d: Record<string, any>) {
  const { activeOutline, drag, screen } = d
  const outlineEdges = computed(() =>
    activeOutline.value.map((start: any, index: number) => ({
      index,
      start,
      end: activeOutline.value[(index + 1) % activeOutline.value.length]!,
    })),
  )

  const edgeHitWidth = computed(() => screen.value.px(10))

  const activeEdgeIndex = computed(() => (drag.value?.type === 'edge' ? drag.value.index : -1))

  /** 选中/拖动中的构件（顶点优先），用于高亮 */
  const selectedPart = computed(() => decodeSelection(props.selection))
  const selectedVertexIndex = computed(() => {
    if (drag.value?.type === 'vertex') return drag.value.index
    return selectedPart.value?.kind === 'vertex' ? selectedPart.value.index : -1
  })
  const highlightEdgeIndex = computed(() => {
    if (activeEdgeIndex.value >= 0) return activeEdgeIndex.value
    return selectedPart.value?.kind === 'edge' ? selectedPart.value.index : -1
  })

  /** 拖边的实时结果：ok 才画预览，不 ok 时松手会提示原因 */
  const edgeStretch = computed(() => {
    if (drag.value?.type !== 'edge') return null
    return stretchEdge(activeOutline.value, drag.value.index, drag.value.distance)
  })

  /** 边方向决定拖拽光标 */
  function edgeCursor(index: number): string {
    const frame = edgeFrame(activeOutline.value, index)
    if (!frame) return 'move'
    const angle = ((Math.atan2(frame.dir.y, frame.dir.x) * 180) / Math.PI + 180) % 180
    if (angle < 22.5 || angle >= 157.5) return 'ns-resize'
    if (angle < 67.5) return 'nwse-resize'
    if (angle < 112.5) return 'ew-resize'
    return 'nesw-resize'
  }

  type CanvasDimension = DimensionGeometry & { major?: boolean; redundant?: boolean }

  return {
    outlineEdges,
    edgeHitWidth,
    activeEdgeIndex,
    selectedPart,
    selectedVertexIndex,
    highlightEdgeIndex,
    edgeStretch,
    edgeCursor,
  }
}
