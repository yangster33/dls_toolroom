# 2026-11-20 · 工具 28 拆到「有效代码行 < 500」实施计划

> 目标：`src/tools/room_layout/**` 的**每个生产文件**（不含 `__tests__`、snapshot）有效代码行 < 500，
> 便于 AI 按“一个步骤 / 一个实体 / 一个图层”局部阅读和修改。
>
> 约束：只搬结构，不改交互与计算口径；每批保持 `vue-tsc`、vitest、oxlint/eslint、build、
> `e2e/room-layout.spec.ts` 全绿。UI 文案、class、`data-*` 不因拆分而变。

## 1. 口径

- **有效行** = 非空、非 `//` / `/* */` / `<!-- -->` 注释行；`<template>`、`<script>`、`<style>` 全部计入。
- 500 是硬上限；目标区间 150–450，最小 60，避免碎片化。
- 测试、snapshot、生成物不计入。
- CI 用 `__tests__/maxLines.spec.ts` 棘轮：allowlist 只减不增，新文件直接按 500 判。

## 2. 现状（2026-11-20 基线）

| 文件 | 有效行 | 构成 |
|---|---:|---|
| `RoomLayoutPage.vue` | 5859 | template 2340 / script 2685 / style 833 |
| `canvas/RoomCanvas.vue` | 3606 | template 936 / script 2081 / style 588 |
| `model/doc.ts` | 767 | 纯 TS |
| `engine/checks.ts` | 605 | 纯 TS |
| `generator.ts` | 424 | 死链，删除 |
| 其余 59 个文件 | <500 | 不动（接近上限的 support/types/router 后续留意） |

## 3. 拆分手法

1. **Facade 不动**：`RoomLayoutPage.vue` 仍是路由入口（`ToolDetailView` 只 glob `*Page.vue`），
   `RoomCanvas.vue` 仍是画布入口；内部组件不改变外部契约和测试锚点。
2. **会话用 provide/inject 下沉**，不做 30 个 props：
   - 页面 `useLayoutSession()` 持有 doc/scene/step/mode/selection/tool/placement/check/toast 等共享状态；
   - 每个面板组件 `inject` 会话后调用自己的领域 composable（`useFloorStep` / `useItemCommands` …），
     模板里的变量名保持不变；
   - 画布同理：`useCanvasSession()` 持有 props/view/draft/measure/selection/cursor，图层组件 inject 后
     调用 `useXxxLayer()`。
3. **图层只画不绑事件**：所有命中仍由 `RoomCanvas` 根节点事件委托 + `data-id/data-vertex/data-edge` 处理，
   避免 12 个图层各挂一套 pointer 监听。
4. **先脚本、后模板、最后样式**；每批只搬不改，任何行为变化单独提交。
5. **依赖单向**：`page/components → page/steps|composables → model|engine`；
   `canvas/layers → canvas/composables → model`；页面不 import 画布内部。
6. **不建大 barrel**：目录内最多一个 ≤30 行 `index.ts`；其余直接按路径 import。

## 4. 目标结构

```
src/tools/room_layout/
  RoomLayoutPage.vue                facade ≤300
  RoomCanvas.vue                    facade ≤480（仍是画布入口）

  page/
    session.ts                      共享会话（doc/scene/step/selection/tool/check/toast）≤450
    keyboard.ts                     全局键盘 ≤160
    RoomHeader.vue                  76
    CanvasStage.vue                 244
    panels/WorkflowPanel.vue        30
    panels/LevelPanel.vue           78
    panels/FloorPanel.vue           226
    panels/SupportPanel.vue         111
    panels/EquipmentListPanel.vue   77
    panels/ActionPanel.vue          170
    panels/PlacementPanel.vue       112
    panels/StrategyPanel.vue        196
    panels/StepFinishPanel.vue      28
    properties/SelectionPanel.vue   （选中卡壳 + 分支）≤120
    properties/MultiPanel.vue       74
    properties/RoomPartPanel.vue    98（墙边 + 顶点）
    properties/RowPanel.vue         49
    properties/EquipmentPanel.vue   290
    properties/PipePanel.vue        93
    properties/StairPanel.vue       94
    properties/OpeningPanel.vue     86
    properties/LinearPanel.vue      101（辅助线 + 走线架）
    properties/OutlineTable.vue     48
    properties/CheckSection.vue     51

  page/steps/
    room/useRoomStep.ts             ~380（楼层/轮廓/顶点/墙边/指北）
    floor/useFloorStep.ts           ~300
    support/useSupportStep.ts       ~350
    usePlacement.ts                 ~380（按族再拆 placeRoom/Support/Plan 各 ~180）

  page/composables/
    useWorkflow.ts                  ~200
    useDocSettings.ts               ~100
    useLayoutLayers.ts              ~80
    useLayoutStatus.ts              ~120
    useLayoutChecks.ts              ~140
    useLayoutSelection.ts           ~200
    useLayoutMultiActions.ts        ~180
    useFormatBrush.ts               ~90
    useItemCommands.ts              ~320
    useDeleteSelection.ts           ~90
    useExportImport.ts              ~260
    useToast.ts                     ~50

  canvas/
    layers/GridLayer.vue            40
    layers/RoomLayer.vue            150（房/墙/洞/命中边/顶点）
    layers/FloorLayer.vue           60
    layers/StructureLayer.vue       90（柱/禁布/楼梯）
    layers/RowLayer.vue             80
    layers/EquipmentLayer.vue       140
    layers/OpeningLayer.vue         130
    layers/LinearLayer.vue          120（走线架/线缆/辅助线）
    layers/DimensionLayer.vue       200
    layers/PreviewLayer.vue         180（预览框/预览折线/框选）
    layers/CrosshairLayer.vue       140
    layers/DraftLayer.vue           120
    layers/AnnotationLayer.vue      120（角度/比例尺/指北/图例）
    canvas/composables/useCanvasSession.ts   ≤450
    canvas/composables/useCanvasView.ts      ≤320
    canvas/composables/useCanvasSnap.ts      ≤250
    canvas/composables/useCanvasSelection.ts ≤260
    canvas/composables/useCanvasPreview.ts   ≤300
    canvas/composables/useCanvasAnnotations.ts ≤300
    canvas/composables/useCanvasDrag.ts      ≤300
    canvas/drag/{item,edgeVertex,opening,draw}Drag.ts ≤180 each
    canvas/composables/useCanvasKeyboard.ts  ≤140
    canvas/geometry/openingGeometry.ts       ≤140
    canvas/geometry/dimensionLayout.ts       ≤250
    canvas/geometry/crosshairLayout.ts       ≤220

  model/doc/                         factory / normalize / items（+ doc.ts barrel）
  engine/checks/                     runChecks / room / layout / clearance / cooling（+ checks.ts barrel）
  styles/room-layout-base.css        ≤300
  styles/room-layout-page.css        ≤300
  README.md                          模块地图与数据流 ≤120
```

预计生产文件约 95–110 个，平均 150–250 行，最大 480。

## 5. 批次与验收

| 批次 | 内容 | 结束标准 |
|---|---|---|
| P0 | 删 4 个死文件；加 `maxLines` 守卫（allowlist 四个超限文件） | 现有 288 测试全绿 |
| P1 | `doc` 拆 factory/normalize/items（`doc.ts` 变 barrel）；`checks` 拆 5 文件 | 两个 allowlist 条目移除 |
| P2 | 页面会话 + 脚本 composables（workflow/tools/selection/status/checks/keyboard/brush） | page script ≤1200 |
| P3 | 页面步骤 composables（room/floor/support/placement/item/delete/export） | page script ≤300 |
| P4 | 页面模板左侧 8 个面板 + CanvasStage | page 文件 ≤1500 |
| P5 | 页面模板右侧选中卡/属性面板 + facade | **page ≤500** |
| P6 | 画布会话 + 视图/吸附/选择/预览/标注/拖拽 composables | canvas script ≤900 |
| P7 | 画布 13 个图层 + facade | **canvas ≤500** |
| P8 | 样式拆 2 个全局 css + 组件 scoped；README 模块地图；收尾棘轮 | 全部 <500 |

每批固定门禁：

```bash
npm run type-check
npx vitest run src/tools/room_layout
npx playwright test e2e/room-layout.spec.ts   # 批边界
npm run build-only
```

## 6. 风险

| 风险 | 对策 |
|---|---|
| 过度碎片化 | 150–450 目标、最小 60；按“变更理由”合文件 |
| 模板拆分破坏 DOM/测试 | 模板整块搬移，class/文案不变；facade 与测试锚点保留 |
| provide/inject 隐式依赖 | 会话接口集中在 `page/session.ts` / `useCanvasSession.ts`，组件头部声明 inject + 领域 composable |
| 画布每帧全量重渲染 | 静态图层只依赖 scene；光标/草稿/选择单独 ref；窄 provide |
| CSS 复制膨胀 | 公共基座抽全局 css，组件只留自身 20–60 行 |
| 循环依赖 | 明确单向；领域 composable 只依赖 session 类型与 model/engine |

## 7. 进度

| 批次 | 状态 | 提交 |
|---|---|---|
| P0 | 完成 | 删死链 + maxLines 守卫 |
| P1 | 完成 | doc/checks 拆分（doc.ts / checks.ts 变 barrel/主入口） |
| P2 | 完成 | 页面脚本拆成 session + 9 个 domain composable |
| P3/P4/P5 | 完成 | 页面模板拆成 13 个面板/画布组件（最大 375 行），页面 152 行；样式拆成 2 个全局 css（418/413 行） |
| P6/P7 | 进行中 | 画布样式已拆 2 个 css；模板已拆 RoomLayer / AnnotationLayer / ItemLayer / OverlayLayer；RoomCanvas 3606 → 2320，剩 script 拆分 |
| P8 | 进行中 | CSS 已纳入 maxLines 守卫；README 模块地图待补 |
