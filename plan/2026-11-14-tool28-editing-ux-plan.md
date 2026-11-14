# 2026-11-14 · 工具 28 · 编辑交互补强 Plan（6 项）

- 上游：第 1 步实施见 [`2026-11-14-tool28-step1-room-plan.md`](./2026-11-14-tool28-step1-room-plan.md)
- 状态：实施中（回填见 §7）
- 目标：修复/补齐第 1 步暴露的 6 个交互问题，不改数据模型语义（schema 仍为 3）
- 非目标：设备库、多层同时布置、自动避让排版、图签

## 0. 六项与默认口径

| # | 问题 | 默认口径（已确认） |
|---|---|---|
| 1 | 撤销栈 | 撤销恢复**楼层**与生成状态，**保持工具/步骤，清空选中**；**切楼层不算一步**；Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y；按钮显示“撤销：<操作>” |
| 2 | 门窗放置 | 无约束改为**离墙 > 600 mm 拒绝**；放置前 ghost 预览 + 宽度标注；投影**夹紧在墙段内**（两端各留半洞宽 + 100 mm）；支持按下拖动定宽 |
| 3 | 滚轮缩放 | **以光标为锚点**缩放；`+/-` 仍以视图中心；`fit` 重置平移 |
| 4 | 先调大小再放 | 每个图元种类记住 `w/h/rotation/width`（localStorage，独立于 doc）；矩形类图元支持**拖拽画尺寸**，单击用预置尺寸；改一次记住“上次使用” |
| 5 | 手型工具 | 可见工具（手型）+ **空格临时手型** + 中键拖拽三者并存；拖拽中 `grabbing` 光标 |
| 6 | 操作卡按钮 | 由 `TOOL_SPECS` 单一注册表渲染；当前工具高亮 + `aria-pressed`；卡片标题/提示/状态栏显示当前工具 |

默认值：柱 400×400、禁布 1000×1000、楼梯 2400×2400、门 900、窗 1200、外墙洞 600；配套沿用工程默认（电源/电池/空调/馈线窗）。

## 1. 结构

```text
ui/toolSpecs.ts          工具单一注册表（label/hint/group/actionLabel）
ui/usePlacementPrefs.ts  放置参数（按图元种类，localStorage）
canvas/useViewport.ts    视图变换（zoom/pan/zoomAtWorld/panByScreen/fit）
useRoomLayoutDoc.ts      历史快照 { doc, generatedDoc, through, label } + setActiveLevel()
model/levels.ts          WallEdge.t、clampOpeningOnWall、MAX_OPENING_WALL_DISTANCE
canvas/RoomCanvas.vue    光标锚点缩放、ghost 预览、拖拽定尺寸、手型/空格
RoomLayoutPage.vue       注册表操作卡、放置参数面板、Ctrl+Z/Y、空格、setActiveLevel
```

### 1.1 工具注册表

`TOOL_SPECS: Record<ToolMode, { label, actionLabel?, hint, group }>`；`CanvasToolbar` 与操作卡都从它取文案与提示，防止两套硬编码漂移。`toolLabel(tool)` 供标题/状态栏使用。

### 1.2 放置参数

```ts
type PlaceKind = 'column'|'keepout'|'stair'|'power'|'battery'|'ac'|'feeder'|'cabinet'|'door'|'window'|'feeder-window'
interface PlacementSize { w: number; h: number; rotation: number; width: number }
```

`usePlacementPrefs()` 返回响应式 `prefs`、`placementFor(tool)`、`setField(kind, field, value)`、`reset(kind)`；写 `dls.room_layout.place.v1`。坐标/尺寸仍以 mm 整数存储。

### 1.3 视图

`useViewport(getBase)`：`zoom / panX / panY / viewRect / zoomAtWorld(world, factor) / zoomBy(factor) / panByScreen(dx, dy, scale) / reset()`。
滚轮：先 `worldFromEvent(e)`，再 `zoomAtWorld(world, factor)`，保证光标下的世界点不动。

### 1.4 历史

```ts
interface HistoryEntry { label: string; doc: LayoutDoc; generatedDoc: LayoutDoc; through: number }
```

- `commit()` 入栈前 push 快照；`generateTo/generateAll/setMode` 也 push（生成可撤销）；
- `undo/redo` 恢复三者，`historyVersion++`，页面 watch 后清空选中；
- `setActiveLevel()` 只改 `doc.activeLevelId` 与 `generatedDoc.activeLevelId`，**不入栈**；
- 键盘在页面层监听（避免与画布 Delete/Esc 冲突），输入框内不拦截。

### 1.5 放置管线

画布统一“ghost → 约束 → 提交”：

- 矩形类（柱/禁布/楼梯/电源/电池/空调/馈线窗）：pointerdown 记起点，move 出矩形，up 提交 `place-rect(tool, rect)`；位移小于阈值按单击处理，用预置尺寸。
- 门窗：hover 时投影到最近墙，`distance > 600` 显示红色不可放置；按下沿墙拖动定宽（≥ 300），单击用预置宽度；提交 `place-opening`。
- 机柜/行带/走线架/画墙维持原交互（槽位吸附/多段线）。

## 2. 验收

1. 画 4 个点后 Ctrl+Z 回到 3 点；再 Ctrl+Shift+Z 回到 4 点；按钮显示“撤销：画房间”。
2. 切 1F/2F 后撤销，楼层不被切回；生成全部后可撤销回生成前。
3. 光标停在某顶点上滚轮缩放，该顶点屏幕位置不变；任意角落同样成立。
4. 点房间正中放门无效并有提示；靠近墙有 ghost，点击落门；按下沿墙拖动可定宽。
5. 先把柱设为 600×600 再点放，落的就是 600×600；拖拽画 900×600 禁布只产生一条撤销。
6. 点「加柱」后工具栏与操作卡同时高亮，标题/提示/状态栏显示“加柱”。
7. 按住空格出现手型（临时），松手恢复原工具；中键、手型工具均可拖动画布。

## 3. 测试

- 单测：`useViewport` 的锚点数学（光标点缩放前后世界坐标不变）、`clampOpeningOnWall` 夹紧与 `valid`、prefs 读写与默认值、历史快照恢复（含 through/generatedDoc）。
- e2e：操作卡高亮、点中心放门被拒、贴墙放门成功、Ctrl+Z 撤销画墙/放门、切层不入栈。

## 4. 门禁

`vue-tsc --build` / `oxlint . && eslint .` / `vitest run` / `vite build` / `playwright test e2e/room-layout.spec.ts`。

## 5. 明确不做

- 门窗与已有门窗/柱的重叠校验（留 warning 后续做）；
- 手势（触屏双指）平移、框选、多选、对齐吸附；
- 机柜/行带的拖拽定尺寸（仍走规则与槽位）；
- 撤销恢复选中项与工具。

## 6. 风险

| 风险 | 对策 |
|---|---|
| 现有 e2e 靠“点中心也能放门”通过 | 用例改为“中心被拒 + 贴墙成功” |
| 画布组件变大难维护 | 视图/放置参数/注册表拆出去，组件只留渲染与事件 |
| 历史快照体积变大 | 只存必要三者，仍限 100 步；切层不入栈避免刷屏 |
| 空格与输入框冲突 | 目标为 INPUT/TEXTAREA/SELECT/contentEditable 时不处理 |

## 7. 实施回填

### 7.1 实际落地（2026-11-14）

| # | 落地内容 | 主要文件 |
|---|---|---|
| 1 | 历史快照升级为 `{ label, doc, generatedDoc, through, mode }`；Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y；按钮显示「撤销：放门」；切楼层走 `setActiveLevel()` 不入栈；生成/切模式/重置/导入都可撤销；撤销后清空选中 | [useRoomLayoutDoc.ts](src/tools/room_layout/useRoomLayoutDoc.ts)、[RoomLayoutPage.vue](src/tools/room_layout/RoomLayoutPage.vue) |
| 2 | 门窗放置 ghost 预览（含洞宽标注）；离墙 > 600 mm 红色不可放并 toast；投影夹紧墙段（两端 100 mm）；按下沿墙拖动定宽，单击用预置洞宽 | [RoomCanvas.vue](src/tools/room_layout/canvas/RoomCanvas.vue)、[levels.ts](src/tools/room_layout/model/levels.ts) |
| 3 | 新增 `useViewport`：滚轮以光标为锚点缩放；`+/-` 仍居中；`fit` 重置；锚点数学抽成纯函数 | [useViewport.ts](src/tools/room_layout/canvas/useViewport.ts) |
| 4 | `usePlacementPrefs`：按图元种类记忆 `w/h/rotation/width`（localStorage）；放置参数面板可改尺寸/角度/洞宽/梯宽并恢复默认；矩形类支持拖拽画尺寸，单击用预置尺寸 | [usePlacementPrefs.ts](src/tools/room_layout/ui/usePlacementPrefs.ts)、[RoomLayoutPage.vue](src/tools/room_layout/RoomLayoutPage.vue) |
| 5 | 工具栏「平移」改名「手型」；空格临时手型（松开恢复）；中键拖拽保留；拖拽中 `grabbing` 光标 | [RoomCanvas.vue](src/tools/room_layout/canvas/RoomCanvas.vue)、[RoomLayoutPage.vue](src/tools/room_layout/RoomLayoutPage.vue) |
| 6 | 新增 `ui/toolSpecs.ts` 单一注册表；工具栏、操作卡、画布提示、状态栏全部从它取文案；操作卡按钮有 `is-active`/`aria-pressed`，标题显示「当前工具」 | [toolSpecs.ts](src/tools/room_layout/ui/toolSpecs.ts)、[CanvasToolbar.vue](src/tools/room_layout/ui/CanvasToolbar.vue)、[RoomLayoutPage.vue](src/tools/room_layout/RoomLayoutPage.vue) |

### 7.2 与计划的偏差

1. 空格临时手型在焦点位于输入框/按钮时**不触发**（避免空格误触按钮），需要先点一下画布；这是有意的保护。
2. 门窗与已有门窗/柱的重叠校验未做（计划里本属“建议”，不是默认口径），留 warning 级后续。
3. 拖拽画尺寸时图元统一为轴对齐矩形，预置角度只在单击放置时生效。
4. 撤销恢复的是快照里的 `activeLevelId`：在 1F 撤销一个 2F 的操作会跳回 2F 显示被撤销内容，符合“恢复楼层”的口径。
5. 机柜仍走行带槽位，不参与放置参数（面板不出现），`prefs.cabinet` 作为保留项未使用。

### 7.3 门禁结果

| 门禁 | 结果 |
|---|---|
| `vue-tsc --build` | ✅ |
| `oxlint .` / `eslint .` | ✅ 0 error（仅 `selection-trace-navigation.spec.ts` 2 条历史 warning） |
| `vitest run` | ✅ 109 文件 / 1232 用例（新增 `editingUx.spec.ts` 9 例：锚点缩放、墙段夹紧、放置参数、撤销栈） |
| `vite build` | ✅ |
| `playwright test e2e/room-layout.spec.ts`（msedge） | ✅ 覆盖操作卡高亮、放置参数面板、手型拖拽/空格、楼梯撤销重做、门“中心被拒 + 贴墙成功”、门撤销重做 |

### 7.4 遗留

- 门窗与柱/已有门窗的重叠检测、按墙段合并连续洞口；
- 框选、多选、对齐吸附、触屏双指手势；
- 撤销恢复选中项与工具（当前有意只恢复楼层/步骤并清空选中）。

