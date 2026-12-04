/* oxlint-disable no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { computed } from 'vue'
import type { BBox } from '../../model/types'
import { boxOf } from '../../model/clearance'
import { crosshairRays, type CrosshairRay, type RayDir } from '../../model/crosshairRays'

export function useCanvasRays(d: Record<string, any>) {
  const {
    boxOf,
    columns,
    crosshairRays,
    drag,
    hoverPoint,
    props,
    scale,
    screen,
    stairs,
    subjectBox,
    viewRect,
    visibleEquipment,
  } = d

  const cursorRays = computed<CrosshairRay[]>(() => {
    const at = hoverPoint.value
    if (!at || props.tool === 'pan' || drag.value?.type === 'pan') return []
    const subject = subjectBox()
    let originBox = subject?.box
    const exclude = new Set(subject?.exclude ?? [])

    /**
     * 只让**画布上看得见**的东西挡射线。第 4 步之前的机柜、被关掉的设备图层都还在
     * scene 里，但不渲染；拿它们当挡板，光标就会在半空中停住（"被看不见的东西挡住"）。
     */
    const boxes: BBox[] = []
    if (props.showEquipment) {
      for (const item of visibleEquipment.value) {
        if (exclude.has(item.id)) continue
        boxes.push(boxOf(item.rect, item.rotation ?? 0))
      }
    }
    // 只挡"实体"：行带与禁布是布局辅助区，不是实体，射线不应在半空中停住
    for (const column of columns.value) boxes.push(boxOf(column.rect))
    for (const stair of stairs.value) boxes.push(boxOf(stair.rect))

    // 光标正好落在某个实体里：以该实体为起点盒（射线从它边界射出），而不是整根消失
    if (!originBox) {
      const containing = [...boxes].find(
        (box) => at.x >= box.minX && at.x <= box.maxX && at.y >= box.minY && at.y <= box.maxY,
      )
      if (containing) {
        originBox = containing
        boxes.splice(boxes.indexOf(containing), 1)
      }
    }

    // 内轮廓 + 外轮廓都算墙：从室外看，射线停在外墙面，不再穿过墙带
    const walls = [props.scene.wallOutline, props.scene.outline, ...props.scene.holes].filter(
      (ring) => ring.length >= 3,
    )
    const rect = viewRect.value
    return crosshairRays(
      at,
      { minX: rect.x, minY: rect.y, maxX: rect.x + rect.w, maxY: rect.y + rect.h },
      { walls, boxes },
      originBox,
    )
  })

  /* ---------------- 十字光标上的距离读数（选择 / 放置模式同一套） ---------------- */

  interface RayTick {
    dir: RayDir
    x1: number
    y1: number
    x2: number
    y2: number
  }

  interface RayLabel {
    dir: RayDir
    x: number
    y: number
    anchor: 'start' | 'end'
    text: string
  }

  /** 文字锚点：横向射线让文字收向房间内侧，竖向射线挂在射线右侧 */
  const RAY_LABEL_ANCHOR: Record<RayDir, 'start' | 'end'> = {
    left: 'end',
    right: 'start',
    up: 'start',
    down: 'start',
  }

  /**
   * 要读数的射线：只算**真被墙/实体挡住**的那些。延伸到视口边缘的射线长度随
   * 缩放/平移变化，写上去等于报了个假尺寸。
   *
   * 太短的（几像素）也跳过，否则数字会和光标小十字叠在一起。
   */
  const rayHits = computed(() =>
    cursorRays.value
      .filter((ray) => ray.blocked)
      .map((ray) => ({
        ray,
        length: Math.hypot(ray.to.x - ray.from.x, ray.to.y - ray.from.y),
      }))
      .filter((hit) => hit.length >= screen.value.px(16)),
  )

  /** 射线末端的短 tick：把"量到哪儿"点出来 */
  const cursorRayTicks = computed<RayTick[]>(() => {
    if (!props.showDimensions) return []
    const half = screen.value.px(3.5)
    return rayHits.value.map(({ ray }) => {
      const { to } = ray
      return ray.dir === 'left' || ray.dir === 'right'
        ? { dir: ray.dir, x1: to.x, y1: to.y - half, x2: to.x, y2: to.y + half }
        : { dir: ray.dir, x1: to.x - half, y1: to.y, x2: to.x + half, y2: to.y }
    })
  })

  /** 距离文字（mm，整数）：射线长度 = 从光标/对象边界到遮挡物的净距 */
  const cursorRayLabels = computed<RayLabel[]>(() => {
    if (!props.showDimensions) return []
    const gap = screen.value.px(6)
    return rayHits.value.map(({ ray, length }) => {
      const { to } = ray
      const anchor = RAY_LABEL_ANCHOR[ray.dir]
      const text = `${Math.round(length)}`
      // 文字落在"量到的这一侧空间里"（房间内侧），不要压到墙里
      if (ray.dir === 'left') return { dir: ray.dir, x: to.x + gap, y: to.y - gap, anchor, text }
      if (ray.dir === 'up') return { dir: ray.dir, x: to.x + gap, y: to.y + gap, anchor, text }
      if (ray.dir === 'down') return { dir: ray.dir, x: to.x + gap, y: to.y - gap, anchor, text }
      return { dir: ray.dir, x: to.x - gap, y: to.y - gap, anchor, text }
    })
  })

  /**
   * 屏幕恒定虚线（单位：屏幕像素）。
   *
   * 只给带 `vector-effect="non-scaling-stroke"` 的元素用：这类元素的
   * `stroke-dasharray` 由浏览器按屏幕像素解释，因此这里**不能**再乘 scale，
   * 否则会得到反向补偿（缩小视图虚线变长直至整条实线、放大变成点线）。
   */

  /** 两个轴对齐矩形之间的净距（同一层里最近的一对边）。 */

  /** 点到矩形的最近点（用于"设备到墙"的测量端点）。 */

  /**
   * 设施净距标注：与墙体尺寸共用同一套工程标注图元（尺寸线 + 延长线 + 箭头 +
   * 文字），只是换成橙色并放到不同的偏移层。
   *
   * 覆盖三类（对应 plan §4）：
   * - 门窗预览：到左右墙角、到相邻洞口（沿墙）；
   * - 矩形预览（柱/设备/禁布）：到最近墙；
   * - 选中项：到最近墙 + 到最近邻居的净距。
   */

  return { cursorRays, cursorRayTicks, cursorRayLabels }
}

