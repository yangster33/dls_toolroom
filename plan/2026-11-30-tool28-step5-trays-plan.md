# 2026-11-30 · 工具 28 · 第 5 步「走线架」实施方案

> 状态：**已拍板（2026-11-30，全部按默认口径）**——§8 的 10 条全部取本文建议值，全量实施中
> 分支：`feat/tool28-interactive`
> 上游：[八步渐进式计划](2026-11-14-tool28-seven-step-progressive-plan.md) §3 第 5 步、§6 实施顺序
> 前置：第 0~4 步已落地（`unlockedStep = 4`；机柜步骤含属性与完成判据，见
> [第 4 步完成记录](../docs/2026-11-23-room-layout-cabinet-step.md)）

- 目标：把走线架从「单层自动路由」扩成「分层、分介质、可标高的可编辑步骤」；
- 非目标：三维竖井实体、桥架支吊架详图、载流量/压降计算、防火封堵实体、接地网与接地电阻。

---

## 0. 结论

三条判断：

1. **第 5 步和第 4 步起步时一样，引擎已七成。** `engine/router.ts` 480 行的栅格 A* 路由已经能绕柱/禁布、
   自动补分支、手工主干/分支优先；`draw-tray` 工具、自动布线的 issue、校核的 `tray-main` /
   `tray-outside`、画布图层与 `StepRail` 文案都在。缺的是**分层语义**（`tier/medium/elevation/kind`）、
   **步骤外壳**（判据、步骤卡、解锁第 5 步）与**属性编辑**。
2. **顺序账已经结清，不必再背。** 第 4 步 P0 已把 `STAGE_ORDER` 对齐 `compute()`，
   `through` 改存 stage key 并升 `ui.v3`；第 5 步直接享受正确的「生成本步 / 生成下一步」语义，
   比第 4 步起步时少一笔前置债（见 [P0 记录](../docs/2026-11-23-room-layout-stage-order.md)）。
3. **分层做成逻辑标记，不做多张画布图层。** `tier` / `medium` 是走线架的**属性**，A* 路由仍是一张二维图；
   把它们做成多套画布图层与独立路由网络，收益为 0、回归面极大（tool27 出图内核评审已有同一结论：
   两种画布坐标实现强行统一收益为 0）。竖井同样只画二维点位 + `fromLevelId/toLevelId`。

---

## 1. 现状（代码事实）

### 1.1 已经能用的

| 层 | 现状 | 证据 |
|---|---|---|
| 数据 | `TrayItem{id,points,width,role:'main'\|'branch',rowId?,levelId?,locked}`；`SceneTray` 同形状 + `origin` | `model/types.ts:198-208`、`:556-564` |
| 引擎·构建 | `buildTrays` 把手工 tray 映射进 scene，调 `routeTrays`；`feeder` 恒 `null` | `engine/trays.ts:13-37` |
| 引擎·路由 | 栅格 A*（`MinHeap` + `GridRouter`），绕房间外轮廓 / 柱 / 禁布；手工主干接入网络、手工分支覆盖自动分支、每条行带补分支并接主干 | `engine/router.ts:38-80`、`:383-464` |
| 规则 | `trayWidth=400`、`branchTrayWidth=300`、`trayFillRatio=0.45` | `rules.ts:27-29` |
| 校核 | `tray-main`（至少一条主干）、`tray-outside`（折线在房间内） | `engine/checks.ts:281-310` |
| 工具 | `draw-tray` 已注册（label「走线」、action「画主干」、双击 / Enter 结束） | `ui/toolSpecs.ts:182-188` |
| 属性 | `LinearPanel` 已能对 tray 显示「主干/分支 + 宽度」，写 `width` | `page/views/LinearPanel.vue:348-360`、`useLayoutItemCommands.ts:163-166` |
| 画布 | `stepLayers.trays` + `show.trays` 已就位 | `page/session.ts:96-110` |
| 步骤轨 | 第 5 步 `ready: true`，meta 已显示走线总长 | `model/steps.ts:121-128`、`ui/StepRail.vue:65-66` |
| 手动生成 | `mergeScenes` 的 `traysGenerated = through > stageIndex('trays')` 已按新序读 | `engine/view.ts:48-52`、P0 修复 |
| 多选底座 | 框选/整组拖动/批量删除/六向对齐/批量旋转/格式刷 | 第 4 步沿用 |

### 1.2 还缺的

| 缺口 | 表现 | 证据 |
|---|---|---|
| 无分层字段 | `role` 只有 `main/branch`；**无** `tier/medium/elevation/kind/fiber-trough/riser/fromLevelId/toLevelId/supportSpacing/fillRatio/groundBar` | `model/types.ts:198-208`、`:556-564` |
| 馈线窗恒空 | `buildTrays` 传 `feeder: null`，主干总按「房间右上角」兜底布线，每个方案都报 `tray-feeder-fallback` warning | `engine/trays.ts:35`、`engine/router.ts:386-397` |
| 无标高 / 净空校核 | `rules` 里没有 `trayElevation`，校核里没有梁下净空（层高 − 地板高 − 走线架顶） | `rules.ts:25-31`、`engine/checks.ts`（无该键） |
| 无完成判据 | `trays` 的 `finish` 是 `undefined` | `model/steps.ts:121-128` |
| 未解锁 | `unlockedStep = 4`，第 5 步永远不进 `visibleSteps` | `page/session.ts:57-60` |
| 无步骤卡 | `page/steps/` 只有 room / floor / support / cabinets；`page/views/` 没有 TrayPanel | 目录实况 |
| 属性极薄 | 只能改宽度；无层号 / 介质 / 标高 / 类型 / 支吊架间距 | `LinearPanel.vue:348-360` |
| e2e 锁死 4 步 | `.step-item` 数量断言为 4，解锁第 5 步必然红 | `e2e/room-layout.spec.ts:11` |

---

## 2. 目标与不做

**做**

- 分层字段：`tier`（层号）、`medium`（power/signal/fiber/mixed）、`elevation`（相对地板面）、
  `kind`（main/branch/fiber-trough/riser）；可选 `fromLevelId/toLevelId`（仅 riser）、
  `supportSpacing`、`fillRatio`、`groundBar`（可选字段，不接实体校核）；
- `finishTrayStep` 完成判据（至少一条主干、每列有分支或声明不接线、折线在房间内、跨层须有竖井）；
- 一张「走线架」步骤卡：单层/多层切换、分层列表、主干/分支读数、净空提示、本步自检；
- 属性编辑：层号 / 介质 / 标高 / 类型 / 支吊架间距；
- 解锁第 5 步（`STEP_UNLOCKED = 5`）、e2e 数量 4→5 并补一条第 5 步用例。

**不做**

- 三维竖井、竖井洞口布尔；只在二维画布画点位/折线 + 起止层字段；
- 支吊架实体、抗震验算、防火封堵实体、接地网/接地电阻；
- 载流量、压降、弯曲半径（属第 7 步线缆，本期 `fillRatio` 只落字段）；
- 多套画布图层与多张独立路由网络（分层只做逻辑标记）；
- 「完成本步 → 解锁第 6 步」按钮（解锁仍用常量，等 6~8 步都有判据再做）。

---

## 3. 设计

### 3.1 步骤定义

`model/steps.ts` 的 `trays` 项只改一处：

```ts
{
  key: 'trays', no: 5, label: '走线架', short: '走线',
  stages: ['trays'],
  tools: ['select', 'draw-tray', 'pan'],   // 不变
  ready: true,
  finish: finishTrayStep,                  // 新增
}
```

### 3.2 数据模型（全部可选，schema 仍 3）

```ts
export type TrayMedium = 'power' | 'signal' | 'fiber' | 'mixed'
export type TrayKind = 'main' | 'branch' | 'fiber-trough' | 'riser'

export interface TrayItem {
  // …现有字段不变（points / width / role / rowId / levelId / locked）
  tier?: number                  // 层号，默认 0；第二层=1
  medium?: TrayMedium            // 默认 'mixed'
  elevation?: number             // 相对**地板面**的标高 mm，默认 rules.trayElevation(2400)
  kind?: TrayKind                // 默认由 role 推导（main/branch）
  fromLevelId?: string           // 仅 riser
  toLevelId?: string             // 仅 riser
  supportSpacing?: number        // 默认 1500
  fillRatio?: number             // 默认 rules.trayFillRatio(0.45)；第 7 步读
  groundBar?: string             // 铜排规格，如 '40×4'；预留，不出实体
}
```

**关键取舍：`role` 与 `kind` 并存，不合并。**

- `role: 'main' | 'branch'` 是**引擎语义**：`router.ts`、`checks.ts`、`mergeScenes` 共 10+ 处按它判
  自动主干 / 分支、覆盖规则与校核。合并成 `kind` 要改所有消费方，收益为零；
- `kind` 只表达**新增的两种几何类型**（`fiber-trough` 尾纤槽 / `riser` 竖井），
  默认由 `role` 推导（`main → main`、`branch → branch`），所以老文档不写这个字段也照常工作。

`model/traySpec.ts`（新）提供读时默认：`traySpecOf`（tier/medium/elevation/kind/间距/填充率）、
`trayElevationOf(item, floorHeight)`（**绝对标高 = 地板面 + elevation**）、
`trayClearanceOf(level, floorHeight, tray)`（净空 = 层高 − 地板面 −（标高 + 架高））。

`normalizeDoc` / `normalizeItem` 只保留用户显式写过的字段、越界夹取，不把默认灌进文档。

### 3.3 完成判据 `finishTrayStep(doc, scene)`

| 项 | 级别 | 条件 |
|---|---|---|
| 无主干 | blocker | `scene.trays` 没有 `role==='main'`（现在路由必出主干，除非绕不开） |
| 折线越界 | blocker | 任一 tray 有点在房间外（复用 `trayPointsInsideRoom`） |
| 机柜列没接 | warning | 有 `rows` 但某行既没有分支 tray，也没在 UI 声明「不接线」 |
| 跨层无竖井 | blocker | `doc.levels.length > 1` 且没有 `kind==='riser'` 的 tray |
| 竖井层字段缺失 | warning | riser 缺 `fromLevelId` / `toLevelId` 或指向不存在的层 |
| 净空不足 | warning | `trayClearanceOf` < `rules.trayClearanceMin`（默认 400），逐层取最不利 |
| 分层混用 | warning | 同一 `tier` 上 `medium` 同时有 power 与 signal（强电弱电同层） |

实现上：复用 `engine/router.ts` 的 `trayPointsInsideRoom`，不另造几何；
「不接线」声明按第 4 步的 `noCabinets` 先例存 `ui.v3.skipTrayRows: string[]`（不进文档、不进导出、不进撤销栈）。

### 3.4 页面结构

新增 2 个文件 + 4 处接线：

| 文件 | 职责 | 预估行数 |
|---|---|---|
| `page/steps/trays/useTrayStep.ts` | 分层列表、主干/分支读数、净空与判据、单层/多层切换、不接线声明 | 180–230 |
| `page/views/TrayPanel.vue` | 步骤卡：楼层页签、单层/多层开关、分层列表、走线读数、净空提示、本步自检 | 150–210 |

接线：① `context.ts` 加 `trays`；② `RoomLayoutPage.vue` 挂载 `<TrayPanel />`（在 `CabinetPanel` 之后）；
③ `ActionPanel` 加 `activeStep === 'trays'` 分支（现在按 `stage==='trays'` 已在，但第 4 步的教训是
判据要按步骤——本期一并改成 `activeStep`）；④ `STEP_UNLOCKED = 5` + e2e 4→5。

`LinearPanel` 扩展 tray 属性块：层号 / 介质 / 标高 / 类型 / 支吊架间距；改属性走
`patchSelected`（自动 tray 第一次改会固化成手工项，沿用第 4 步机柜的手感）。

### 3.5 路由与馈线窗

- `buildTrays` 当前 `feeder: null` 是第 3 步「删除 feeder 设备类型、并入外墙洞」留下的：
  外墙洞是 `LayoutDoc.openings` 里的 `openingKind: 'feeder-window'`，而 router 只收 `Point`。
- 本期把「馈线窗点位」补进 `RouteInput`：从当前层的 feeder-window 取第一个点作为 root，
  **没有才回落右上角**并保留 warning。这不是新步骤，是修一个语义缺口（主干从哪出发）。
- 多层时 riser 的端点参与网络：竖井当成主干的一个「接入点」，各层走线架从竖井点起走（二维表达，
  不做三维连接）。

### 3.6 交互细节

| 交互 | 规则 |
|---|---|
| 画主干 / 分支 | 沿用 `draw-tray`；双击 / Enter 结束；落点吸附网格 |
| 分层切换 | 卡片里「单层 / 多层」开关（UI 态，存 `ui.v3.trayMultiLayer`）；多层时属性面板出现层号 |
| 强弱电分层 | 给选中 tray 设 `tier + medium`；同层同时出现 power 与 signal → 自检 warning |
| 尾纤槽 | `kind='fiber-trough'` 的 tray 只手工画，不参与 A* 自动路由（避免污染主干网络） |
| 竖井 | `kind='riser'` + `fromLevelId/toLevelId`；画布上按两点折线画，跨层时自检校验 |
| 净空提示 | 读当前层 `level.height` 与 `floor.height`（第 2 步的基准），实时显示 |
| 不接线声明 | 每行带一个勾选项（UI 态 `skipTrayRows`），勾上后该列不报「没接」warning |

### 3.7 校核

- 复用 `tray-main` / `tray-outside`；
- 新增 3 条轻量项（进 `engine/checks.ts` 既有风格，不改阈值体系）：
  - `tray-clearance`：净空 < 阈值 → warning；
  - `tray-mixed-medium`：同 tier 混强/弱电 → warning；
  - `tray-riser-missing`：跨层无 riser → error（与完成判据同源，面板里也显示）。

---

## 4. 批次与验收

| 批次 | 内容 | 退出条件 |
|---|---|---|
| **P0 数据模型** | `TrayMedium` / `TrayKind` / `TrayItem` 新字段；`model/traySpec.ts` 读时默认；`normalizeItem` 保真；`kind` 与 `role` 分工 | 旧 JSON 打开不报错、`schema` 仍 3；`traySpec.spec.ts` |
| **P1 馈线窗接入** | `RouteInput` 从当前层 feeder-window 取 root，缺省回落右上角 | 有窗时主干从窗起走；无窗时 warning 文本不变；`router.spec.ts` 加例 |
| **P2 完成判据** | `finishTrayStep` + `trayStep.spec.ts`（7 类判据逐条正反例） | 单测覆盖 §3.3 全表 |
| **P3 步骤外壳** | `useTrayStep` + `TrayPanel` + `ActionPanel` 按步骤 + `STEP_UNLOCKED = 5` + e2e 4→5 | 正式入口可见第 5 步；能「生成本步 → 看走线读数/净空/自检」 |
| **P4 属性与分层** | `LinearPanel` tray 属性（层号/介质/标高/类型/间距）+ 单层多层切换 + 尾纤槽 + 竖井字段 | 属性改动同步进 `doc` 与 `scene`；撤销一次一条 |
| **P5 测试与回填** | e2e 第 5 步用例、实施记录、主干计划 §9 回填 | 门禁全绿 + 文档成文 |

每批固定门禁：

```bash
npm run type-check
npx vitest run src/tools/room_layout
npx playwright test e2e/room-layout.spec.ts    # 批边界
npm run build-only
npx vitest run src/tools/room_layout/__tests__/maxLines.spec.ts
```

文件预算：`TrayPanel.vue` ≤ 210 行、`useTrayStep.ts` ≤ 230 行、`checks.ts` 追加 ≤ 50 行。

---

## 5. 测试

| 文件 | 用例 | 覆盖 |
|---|---|---|
| `__tests__/traySpec.spec.ts`（新） | 8 | 默认值、elevation 绝对标高（地板面 + 相对高）、净空计算、`kind` 从 `role` 推导、越界夹取、旧文档无新字段 |
| `__tests__/router.spec.ts`（新） | 5 | 有馈线窗从窗起走、无窗回落右上角、手工主干优先、手工分支覆盖自动、绕柱 |
| `__tests__/trayStep.spec.ts`（新） | 9 | 7 类判据正反例 + 无 scene 模式 + `stepSpec('trays').finish` 接线 |
| `__tests__/dom/trayPanel.spec.ts`（新） | 4 | 卡片渲染、生成本步后有读数、单层多层切换、属性下拉写回 |
| `e2e/room-layout.spec.ts` | 改 1 增 1 | `.step-item` 4→5；新用例「第 5 步：生成走线架 → 层号/净空 → 自检」 |

---

## 6. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| `role` 与 `kind` 混用 | 引擎/校核/合并按 `role` 判，UI 按 `kind` 判，两者打架 | `kind` 默认由 `role` 推导；引擎只读 `role`，UI 只用 `kind` 表达新增类型；写一条守卫断言两者不矛盾 |
| 多层做成多画布图层 | 路由网络翻倍、画布/导出/CSS 全改 | 分层只做逻辑标记，仍是一张二维图与一棵路由树 |
| 馈线窗接入改路由结果 | 老方案主干落点从右上角变到窗，SVG 快照可能变 | P1 单独提交；有窗才改 root，无窗回落原逻辑；快照对比 |
| 净空读错层 | 多层时按错楼层的层高算净空 | 统一读 `activeLevelId` 当前层；`trayClearanceOf` 单测覆盖两层 |
| 竖井二维表达被当三维 | 用户以为画了真竖井 | 卡片文案写明「二维示意，竖井洞口/剖面不在本步」；字段只做连通校验 |
| e2e 数量断言 | 解锁即红 | P3 同批改断言并补第 5 步用例，不放宽其它用例 |
| 分层混用校核误报 | `medium='mixed'` 被当成强+弱 | 只有同 tier 上**同时**存在纯 power 与纯 signal 才报，`mixed` 自身不触发 |

---

## 7. 回填预留（后续步骤要读什么）

| 预留 | 本步落下什么 | 谁读 |
|---|---|---|
| `TrayItem.medium` / `tier` | 分层标记 + 强弱电分离校核 | 第 7 步线缆分层敷设、第 8 步图例 |
| `TrayItem.elevation` | 相对地板面的标高 + 绝对标高函数 | 第 7 步线缆垂直段长度（第 2 步 `floor.height` 为基准） |
| `TrayItem.fillRatio` | 默认规则值字段（不校核） | 第 7 步走线架填充率校核 |
| `TrayItem.groundBar` | 铜排规格字段 | 第 7 步接地跨接示意（接地网不做） |
| `kind='riser'` + 起止层 | 跨层二维竖井 | 第 7 步跨层线缆路由 |
| `kind='fiber-trough'` | 独立尾纤槽 | 第 7 步光纤/尾纤布线 |

---

## 8. 已拍板清单（2026-11-30 · 全部按默认口径）

> 用户决议：「直接全量实施」。下表 10 条全部取本文建议值，本节不再有待定项。

### 8.1 P0（决定架构）

| # | 问题 | 决议 |
|---|---|---|
| 1 | `role` 与 `kind` | **并存**：`role` 留引擎，`kind` 只表达 fiber-trough / riser，默认由 `role` 推导 |
| 2 | 分层形态 | **逻辑标记**：`tier/medium` 不改 A* 路由、不做多画布图层 |
| 3 | 标高基准 | `elevation` 相对地板面；绝对标高 = 地板面 + elevation |
| 4 | 竖井表达 | **二维**：点位/折线 + 起止层字段，不做洞口布尔与剖面 |
| 5 | 馈线窗接入 | 本期从当前层 feeder-window 取主干 root，无窗回落右上角 |
| 6 | 解锁第 5 步 | `STEP_UNLOCKED = 5`，e2e 数量 4→5 |

### 8.2 P1（本期按默认执行）

| # | 问题 | 决议 |
|---|---|---|
| 7 | 「本列不接线」 | 按第 4 步 `noCabinets` 先例存 UI 态 `ui.v3.skipTrayRows`，不进文档 |
| 8 | `fillRatio` | 本期只落字段、不校核，等第 7 步 |
| 9 | 净空阈值 | 加 `trayClearanceMin`（默认 400）进 `rules.ts`，并纳入 `checkConfig` |
| 10 | 按 tier 批量设 medium | **不做**：本期 P4 属性面板只做单选编辑，批量下发等真需求 |

### 8.3 实施顺序

P0 数据模型 → P1 馈线窗 → P2 判据 → P3 步骤外壳 → P4 属性分层 → P5 测试回填，逐批跑门禁。

---

## 9. DoD

1. 正式入口可见第 1~5 步，第 5 步卡能完成「生成本步 → 看走线读数 / 净空 / 自检」闭环；
2. `finishTrayStep` 的 7 类判据全部有正反例单测；
3. 有馈线窗时主干从窗起走；无窗时保留原兜底与 warning；
4. 分层字段（tier/medium/elevation/kind）可编辑、可撤销、可持久化进 `scene`；
5. 跨层（≥2 层）时竖井字段可填，缺竖井在自检里报 blocker；
6. `vue-tsc` / `eslint`+`oxlint` / `vitest`（全仓）/ `playwright e2e/room-layout.spec.ts` / `build-only` / `maxLines` 全绿；
7. 实施记录成文，主干八步计划 §9 回填第 5 步完成条目。
