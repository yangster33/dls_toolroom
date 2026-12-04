# 工具 28 · 机房平面图 · 交互式布局改造 Plan

- 日期：2026-11-13
- 分支：`feat/tool28-interactive`（从 `master` 新建；旧分支 `maint/tool-28-room-layout` 的机房代码已在 master）
- 状态：已实施（2026-11-13；实施记录见 [`docs/2026-11-13-room-layout-interactive.md`](../docs/2026-11-13-room-layout-interactive.md)）
- 目标：把「参数 → 一次性 Top 3」改成「可编辑布局文档 → 每次编辑全量确定性重算 → 人工项作为锁定约束」

## 1. 已确认决策

| 项 | 决策 |
|---|---|
| 房间轮廓 | 任意多边形（不限制正交/角度） |
| 插入语义 | 锁定项不动；自动项围绕锁定项顺移/补位 |
| 下游重算 | 默认手动生成：编辑后点“生成本步/生成全部”再更新；另提供“自动接力”开关 |
| 旧 SA / Top 3 | 保留，降级为「优化未锁定项」的可选动作 |
| 标准库 WIP | 已提交（`97a8541`），新分支从 master 创建 |

## 2. 现状与问题

当前实现是「一次性黑盒」：

- 输入只有 `RoomParams`（宽/深/矩形或 L 形），`roomOutline` 只能生成矩形/L；
- `generateSolutions` 用 4 条模拟退火链搜索 `Genome` 的 4 个参数，返回 3 个不可变方案；
- `buildLayout` 每次从零重建行列，没有「这些设备别动」的概念；
- `LayoutSolution` 是拍平输出，没有 manual/auto/locked 区分；
- 页面用 `v-html` 渲染 SVG 字符串，元素没有 ID/事件，不能选中、拖拽；
- 没有阶段、稳定 ID、撤销、持久化。

视觉与出图底子保留，替换数据模型和交互模型。

## 3. 核心原则

1. **文档是唯一真相**：人工/锁定项进 `LayoutDoc`；自动项由 `compute(doc)` 派生，不落盘。
2. **手动触发生成（默认）**：编辑只改当前文档，不自动重算；点“生成本步/生成全部”才把当前文档固化为生成基线并更新自动项。另提供“自动接力”模式，编辑即全量重算。两种模式都从文档算完整场景，不做增量失效缓存。
3. **人工即锁定**：拖动/放置/绘制的项默认 `manual + locked`；算法只动 auto 项。
4. **阶段是镜头不是关卡**：阶段轨只切换可编辑图层、工具和右侧面板，不要求按顺序完成。
5. **永不阻断**：每个阶段函数是 total function，非法输入返回部分结果 + issue，不抛异常；下游照常计算。

## 4. 阶段模型

| 阶段 | 手工能力 | 自动生成 | 下游 |
|---|---|---|---|
| `room` | 画任意多边形、拖顶点、加柱/禁布、矩形预设 | 面积、包围盒、可用跨度 | 全部 |
| `rows` | 加/删/拖/锁行带、改每列机柜数 | 按房间跨度提案行带、冷热通道 | 机柜 |
| `cabinets` | 放置/固定/插入/删除机柜、改目标数 | 在锁定柜之间补足剩余槽位 | 配套/走线架 |
| `support` | 放/锁电源、电池、空调、馈线窗 | 沿墙/边界找空位放置剩余 | 走线架 |
| `trays` | 画主干、拖顶点、加分支 | 自动主干+分支、连到馈线窗 | 线缆 |
| `cables` | 确认建议类校核 | 路由、长度、指标、校核 | 导出 |

阶段切换只改：

- 画布默认工具（如 `room` → 画墙，`cabinets` → 放柜）；
- 图层高亮/可编辑；
- 右侧属性面板内容。

## 5. 数据模型

```ts
type StageKey = 'room' | 'rows' | 'cabinets' | 'support' | 'trays' | 'cables'

interface LayoutDoc {
  schema: 2
  name: string
  updatedAt: string
  room: { outline: Point[] }            // mm，任意多边形，不存重复闭合点
  goals: {
    cabinetCount: number
    powerCount: number
    batteryCount: number
    acCount: number
    reservedRatio: number               // 0~0.3
  }
  rules: LayoutRules                    // 复用现有 DEFAULT_RULES
  auto: {
    perRow: number                      // 0 = 自动
    powerSide: 'auto' | 'left' | 'right'
    batterySide: 'auto' | 'left' | 'right'
    seed: number
    autoAddRow: boolean
  }
  items: LayoutItem[]                   // 只存 manual/locked
}
```

```ts
type LayoutItem =
  | { id: string; kind: 'row'; axis: 'x' | 'y'; x: number; y: number; length: number; label: string; locked: true }
  | { id: string; kind: 'cabinet' | 'power' | 'battery' | 'ac' | 'feeder'; rect: Rect; label: string; rowId?: string; locked: boolean }
  | { id: string; kind: 'column'; rect: Rect; label: string; locked: true }
  | { id: string; kind: 'keepout'; rect: Rect; label: string; locked: true }
  | { id: string; kind: 'tray'; points: Point[]; width: number; role: 'main' | 'branch'; rowId?: string; locked: true }
```

派生场景：

```ts
interface LayoutScene {
  outline: Point[]
  area: number
  bbox: BBox
  rows: SceneRow[]                      // 行带 + slots，slots 带 free/locked/auto/blocked
  equipment: SceneEquipment[]           // manual + auto，带 origin/locked
  trays: SceneTray[]
  cables: SceneCable[]
  checks: SceneCheck[]
  issues: Issue[]
  metrics: Metrics
}
```

稳定 ID：

- 自动行 `row-auto-<label>`；自动柜 `cab-<rowId>-<slotIndex>`；
- 手工项 `man-<kind>-<uuid>`；
- 把自动项固定时复制成新的手工 ID，避免与自动 ID 冲突；下游引用在每次重算时重新建立，不持久化。

## 6. 重算管线

```ts
function compute(doc: LayoutDoc): LayoutScene {
  const room = buildRoom(doc)
  const rows = buildRows(doc, room)
  const cabinets = placeCabinets(doc, room, rows)
  const support = placeSupport(doc, room, cabinets.rows, cabinets.equipment)
  const trays = buildTrays(doc, room, cabinets.rows, [...cabinets.equipment, ...support.equipment])
  const cables = buildCables(room, cabinets.rows, cabinets.equipment, support.equipment, trays.trays)
  const equipment = [...cabinets.equipment, ...support.equipment]
  const checks = runChecks(doc, { room, rows: cabinets.rows, equipment, trays: trays.trays, cables: cables.cables })
  return { ..., issues: dedupe([...room.issues, ...rows.issues, ...cabinets.issues, ...support.issues, ...trays.issues, ...cables.issues, ...failedChecks]) }
}
```

每个 `buildX` 用 `guard()` 包一层：异常 → issue + 部分结果，不向 UI 抛。

## 7. 关键算法

### 7.1 任意多边形房间

- `polygonArea`、`polygonSelfIntersects`、`pointInPolygon`、`rectInsidePolygon`（四角 + 四边中点 + 边相交判断）。
- `spansAtY(outline, y)`：水平线与多边形边求交，排序后奇偶配对。
- `freeSpanForBand(outline, y0, y1, obstacles)`：在 `[y0, y1]` 内取所有顶点/障碍边临界 y，逐个求 span 并求交，得到保守可用跨度。
- 行带提案：从 `bbox.minY + perimeter` 开始，按 `cabinetD + cold/hot aisle` 下行；每条行带取最大可用跨度，按 `cabinetW` 切槽；不够 2 槽则跳过。
- 手工行带/设备参与障碍物集合，自动项绕开。

### 7.2 机柜：锁定 + 自动补足

- 行带按 `cabinetW` 切槽；槽状态 `free / locked / auto / blocked`。
- 手工柜占槽并锁定；自动补足按行、按槽顺序填满到目标数。
- 目标数 `target = max(锁定数, round(cabinetCount × (1 - reservedRatio)))`。
- 中间插入：锁定槽占位，自动柜自然顺移到后一个空槽；行满则溢出到下一行；全部满且 `autoAddRow` 时提示加列。
- 目标未达成：warning + `仅布置 X/Y`，不静默少放。
- 手工柜不在任何行内：自动生成一条锚定行带，长度默认 1 槽，可后续扩展。

### 7.3 配套设备

- 电源/电池：左右边界内缩 `perimeter`，沿 y 扫描找空位；任意多边形用 `rectInsidePolygon` 校验。
- 空调：底边沿 x 扫描。
- 馈线窗：优先右上方空位，失败则找边界空位。
- 手工项先占位，自动项只补剩余数量；放不下给 issue。

### 7.4 走线架与线缆

- 自动主干：所有行带上方的水平线；分支：每行上方水平线 + 右端竖向连接。
- 手工主干/分支保留；有手工分支的行不再自动生成分支。
- 线缆：机柜中心 → 分支 y → 主干 y → 馈线窗，曼哈顿长度；无主干时直线估算 + issue。

### 7.5 优化

- `optimizeAuto(doc)`：以 `auto` 配置为变量（perRow、电源/电池侧、autoAddRow），用现有 `createRng` 做小规模模拟退火，评分复用场景 metrics；手工项作为硬约束不动。
- 入口：「优化未锁定项」按钮；结果可撤销。

## 8. 画布与交互

- 三栏：左阶段轨、中画布、右属性/校核；窄屏纵向堆叠。
- 画布原生 SVG + pointer events，不新增依赖。
- 工具：选择、画墙、放柜、放行带、电源、电池、空调、馈线窗、柱、禁布、画走线架、平移。
- 吸附：100mm 网格；靠近多边形顶点/设备边时吸附到端点/边；Shift 可临时关闭网格吸附。
- 房间绘制：点击加点，点回起点/双击/Enter 闭合；Esc 取消；选择模式拖顶点、选中顶点 Delete 删除（至少 3 点）。
- 拖动：pointerdown 记录原几何，pointermove 只改本地 draft，pointerup 才提交一次；提交自动进入撤销栈。
- 选中：单击选中；属性面板可改精确坐标/尺寸/标签/锁定；Delete 删除。
- 删除自动项：生成一个 `keepout` 占位（手动空位），避免自动补回；删除手工项直接移除。
- 固化：把当前阶段所有 auto 项复制为 manual，后续算法不再移动。
- 变更高亮：提交后按稳定 ID diff，新增/移动项高亮 1.6s，状态栏显示「新增 X / 移动 Y / 锁定未动 Z」。
- 撤销/重做：文档快照，上限 100；拖动/输入各算一次提交。

## 9. 页面布局

```text
┌ 头部：标题 / 撤销重做 / 优化 / 固化 / 导出 / 重置 ┐
├ 阶段轨 240px ┬ 画布 flex ┬ 属性 & 校核 320px ┤
│ ① 房间       │ 工具栏    │ 目标/规则            │
│ ② 列         │ SVG       │ 选中项属性           │
│ ③ 机柜       │ 状态栏    │ 校核/问题            │
│ ④ 配套       │           │                      │
│ ⑤ 走线架     │           │                      │
│ ⑥ 线缆/校核  │           │                      │
└──────────────┴───────────┴──────────────────────┘
```

1440×900 首屏：画布 + 阶段轨 + 选中属性/校核摘要可见；右侧面板可滚动。

## 10. 代码结构

```text
src/tools/room_layout/
├─ model/
│  ├─ types.ts          LayoutDoc / LayoutItem / LayoutScene / StageKey
│  ├─ doc.ts            create/normalize/clone/bbox/ID/label
│  └─ diff.ts           scene diff
├─ engine/
│  ├─ compute.ts        编排 + guard
│  ├─ room.ts           多边形、跨度、柱/禁布
│  ├─ rows.ts           行带提案
│  ├─ cabinets.ts       槽位、锁定、补足
│  ├─ support.ts        电源/电池/空调/馈线窗
│  ├─ trays.ts          主干/分支
│  ├─ cables.ts         线缆
│  ├─ checks.ts         校核
│  └─ optimizer.ts      未锁定项 SA
├─ canvas/
│  ├─ RoomCanvas.vue
│  ├─ layers/*.vue      房间/行带/设备/走线架/线缆/选择
│  └─ useCanvasView.ts  坐标、缩放、吸附
├─ ui/
│  ├─ StageRail.vue
│  ├─ CanvasToolbar.vue
│  ├─ InspectorPanel.vue
│  └─ CheckPanel.vue
├─ persistence.ts
├─ export.ts            从 scene 出 SVG/PNG/JSON
├─ useRoomLayoutDoc.ts  文档、历史、diff、持久化
└─ RoomLayoutPage.vue   壳
```

旧文件处理：

- `generator.ts` / `simulatedAnnealing.ts` 保留，作为「旧版一键方案」和测试基线；
- `planSvg.ts` 保留给旧数据导出；新导出走 `export.ts`；
- `types.ts` 的 `Point/Rect/LayoutRules` 继续复用；
- `rules.ts` 的 `DEFAULT_RULES` 继续复用。

## 11. 测试

### 11.1 单元测试（`interactiveLayout.spec.ts`）

1. 默认文档可算出机柜/行带/走线架/线缆。
2. 任意多边形（三角形/五边形）内设备不越界、不重叠。
3. 手工锁定柜在目标数变化、房间变化后位置不变。
4. 中间插入锁定柜后，自动柜数量仍达标且不重叠。
5. 自交/退化多边形不抛异常，返回 issue。
6. 手工柜越界时保留并报 issue，下游走线架/线缆仍生成。
7. diff：新增/移动/删除 ID 正确。
8. 优化器不移动手工项。
9. 行带跨度：L 形/斜边房间不会把柜子放进凹口。
10. 删除自动项生成 keepout，重算后不补回。

### 11.2 组件 / e2e

- 打开页面 → 默认场景可见；
- 切换阶段、放一台机柜并固定 → 状态显示锁定数；
- 撤销/重做；
- 导出 JSON 文件名/结构；
- 1440×900 截图。

### 11.3 门禁

`npm run type-check`、`npm run lint:check`、`npm run test:unit`、`npm run build-only`。

## 12. 实施顺序

1. **P0 基线**：提交标准库 WIP，建 `feat/tool28-interactive`，带回透明度计划文档。
2. **P1 模型/引擎**：`model/*`、`engine/*`，旧页面不动；新增单测。
3. **P2 画布**：`RoomCanvas` + 图层 + 坐标/吸附；替换 `v-html`；房间绘制/顶点编辑。
4. **P3 机柜**：槽位、锁定、插入顺移、自动补足、diff 高亮。
5. **P4 配套/走线架/线缆**：锁定避让、手工主干、自动分支、重算。
6. **P5 收尾**：撤销/持久化/导入导出/优化器/校核/e2e/文档。

## 13. 风险与边界

- 任意多边形 + 凹角/斜边：行带用保守跨度，可能浪费边角空间；先保证不越界。
- 自动补足与手工插入的顺移语义必须稳定；每次提交显示 diff，必要时撤销。
- 全量重算在 400 柜以内可控；拖动只改 draft，提交才重算。
- 斜边墙上的配套设备仍按轴对齐放置，可能贴边不完美；二期可做沿墙旋转。
- 旧 Top 3 不再作为主流程；保留为优化/对比入口。
- 首版不做底图描图、DWG/DXF、竖向行带；留作二期。
