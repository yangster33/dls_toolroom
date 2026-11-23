# 2026-11-23 · 工具 28 · 第 4 步「机柜」实施方案

> 状态：**已拍板（2026-11-23，全部按默认口径）**；**P0–P5 全部落地（2026-11-23）**，
> 汇总记录见 [第 4 步完成记录](../docs/2026-11-23-room-layout-cabinet-step.md)
> 分支：`feat/tool28-interactive`
> 上游：[八步渐进式计划](2026-11-14-tool28-seven-step-progressive-plan.md) §3 第 4 步、§6 实施顺序
> 前置：第 1~3 步已落地（`unlockedStep = 3`，见 `page/session.ts:55`）

- 目标：把「机柜列 + 机柜」从**生成器阶段**变成**可独立编辑、可自检、可推进的步骤**；
- 非目标：U 位/立面图、冷热通道气流仿真、设备库、机柜编号模板（编号模板依赖多选与推挤，另批）。

---

## 0. 结论

三条判断：

1. **第 4 步不是从零开始。** 引擎（`engine/rows.ts` 278 行 + `engine/cabinets.ts` 259 行）、工具
   （`place-row` / `place-cabinet`）、11 条机柜相关校核、目标柜数与预留比例、画布图层、`StepRail`
   文案都已存在，并且就是当前自动出图的主链路。真正缺的是**步骤外壳**：步骤卡 + 完成判据 +
   解锁 + 机柜属性。
2. **开工前必须先结清一笔顺序账。** `STAGE_ORDER`（`model/stage.ts:3`、`page/labels.ts:15`）仍是旧序
   `room → rows → cabinets → support → trays → cables`，而 `compute()` 自第 3 步起已是
   `room → floor → support → rows → cabinets → trays → cables`（`engine/compute.ts:145-201`）。
   今天在正式入口（`unlockedStep = 3`）点「生成本步」，第 3 步的下一步标签会被写成「生成走线架」，
   `mergeScenes()` 的 `through` 判定（`engine/view.ts:48-52`）也按旧序读。这条账必须在第 4 步开工前修完，
   否则机柜步骤的「生成本步 / 生成下一步」语义会串。
3. **数据模型只加可选字段。** `CabinetProps` 与 `RowItem.depth` 全部可选 + 默认值 + `normalizeDoc` 回填，
   `schema` 仍为 3，旧 JSON / 旧 localStorage 不废。

> 拍板状态：§8 的 10 条已于 2026-11-23 全部按默认口径确认（机柜属性独立字段、朝向用方位词 + 可选角度、
> 行带排深可覆盖、P0 先修顺序账并升 `ui.v3`、目标参数搬进本步卡、跳过后端状态不进导出、
> 归属 `servedRowIds` 优先、清单前 200 行、本期做 `Alt+单击` 整排选中）。本文不再有待定项。

---

## 1. 现状（代码事实）

### 1.1 已经能用的

| 层 | 现状 | 证据 |
|---|---|---|
| 数据 | `RowItem{id,axis,x,y,length,label,angle,levelId,locked}`；`EquipmentItem{kind:'cabinet',rect,label,rowId,rotation,levelId,props?,locked}` | `model/types.ts:115-143` |
| 引擎·行带 | 手工行带优先，自动行带按房间跨度自上而下排；槽位 = `floor(length / rules.cabinetW)`；斜向行带用 OBB/SAT | `engine/rows.ts:31-60`、`:210-225` |
| 引擎·机柜 | 手工柜锁槽、自动柜补足到目标数；配套与柱作为障碍传入 | `engine/cabinets.ts:89-130`、`engine/compute.ts:163-174` |
| 目标口径 | `targetCabinetCount = max(手工柜数, round(goals.cabinetCount × (1 − reservedRatio)))` | `model/stage.ts:23-26` |
| 校核 | `cabinet-count`、`inside`、`overlap`、`row-overlap`、`row-length`、`aisle`、`cab-front`、`cab-rear`、`cab-side-wall`、`area-utilization`、`reserve` | `engine/checks.ts:135`、`:157`、`:184`、`:211`、`:232`、`:373`、`:409`、`:417`、`:450` |
| 工具 | `place-row`、`place-cabinet` 已注册（工具按 `stepSpec.tools` 过滤，解锁后自动出现） | `ui/toolSpecs.ts:120-131`、`page/composables/useLayoutTools.ts:18-22` |
| 参数 | 目标机柜数 / 预留比例 / 柜宽 / 柜深 / 每列柜数 / 电源电池侧 / 自动加列 | `page/views/StrategyPanel.vue:12-86`、`:160-208` |
| 画布 | `stepLayers.cabinets = { rows, equipment, cabinets }` 已就位 | `page/session.ts:101`、`:107-108` |
| 步骤轨 | 第 4 步 meta 已显示「n / target 台」 | `ui/StepRail.vue:63-64` |
| 多选底座 | 框选/整组拖动/批量删除/微调/六向对齐/批量旋转/格式刷/双选标尺 | [2026-11-20-tool28-multiselect-plan.md](2026-11-20-tool28-multiselect-plan.md)（已落地） |

### 1.2 还缺的

| 缺口 | 表现 | 证据 |
|---|---|---|
| 无完成判据 | `cabinets` 的 `finish` 是 `undefined` | `model/steps.ts:104-112` |
| 未解锁 | `unlockedStep = 3`，第 4 步永远不进 `visibleSteps` | `page/session.ts:55-59` |
| 无步骤卡 | `page/views/` 里没有 CabinetPanel；`page/steps/` 只有 room / floor / support | 目录实况 |
| 操作卡分支错位 | `ActionPanel` 按**引擎 stage** 分支：`自动布列 / 加一行 / 固化行带` 在 `stage==='rows'` 下，而 `stageOfStep('cabinets') === 'cabinets'`，进第 4 步后只能看到「放机柜/固定选中/固化机柜/清空手工柜」 | `page/views/ActionPanel.vue:125-142`、`model/steps.ts:180-188` |
| 无机柜属性 | 没有柜型、U 高、朝向、所属列头柜；`props` 明确写着「配套属性（第 3 步；机柜不使用）」 | `model/types.ts:140-141` |
| 行带无排深 | `SceneRow.depth` 恒取 `rules.cabinetD`，`RowItem` 没有 `depth` | `engine/rows.ts:169`、`:219` |
| 顺序 / through 旧序 | 见 §0 第 2 条 | `model/stage.ts:3`、`page/labels.ts:15-24`、`engine/view.ts:48-52` |
| e2e 锁死 3 步 | `.step-item` 数量断言为 3，解锁第 4 步必然红 | `e2e/room-layout.spec.ts:11` |

---

## 2. 目标与不做

**做**

- 一张「机柜」步骤卡：本步目标/规则摘要、行带列表、机柜清单、本步自检；
- 行带与机柜的**同一张操作卡**（布列、加行带、放机柜、固化、清空）；
- 机柜属性：柜型、U 高、朝向、所属列头柜（自动推导 + 可覆盖）、宽/深/旋转（沿用现有面板）；
- `finishCabinetStep` 完成判据 + 「本机房无机柜」的跳过语义；
- 顺序对齐（`STAGE_ORDER` / `NEXT_STAGE` / `through`）+ 一条顺序守卫测试；
- 解锁第 4 步，`unlockedStep` 抽成常量表。

**不做**

- U 位、机柜立面、设备库、面板图；
- 冷热通道气流/回风、通道带对象（等一等对象立项）；
- 编号模板、重叠自动推挤（依赖多选 + 对象级推挤，另批）；
- 机柜复制（多选 `Ctrl+D` 之类，未在本步范围）；
- 图例/材料表里的机柜明细（归第 8 步）。

---

## 3. 设计

### 3.1 步骤定义

`model/steps.ts` 的 `cabinets` 项只改两处：

```ts
{
  key: 'cabinets',
  no: 4,
  label: '机柜',
  short: '机柜',
  stages: ['rows', 'cabinets'],   // 保持不变：机柜列并入本步
  tools: ['select', 'place-row', 'place-cabinet', 'pan'],  // 不变（MODE_TOOL_KEYS 会自动补 v/s 等）
  ready: true,
  finish: finishCabinetStep,      // 新增
}
```

### 3.2 数据模型（全部可选）

> 已拍板：§8 #1 独立字段、#2 柜型枚举、#3 方位词 + 可选角度、#4 行带排深可覆盖。
> **P1 实施时修订切分口径**：只把「机柜才有」的字段放进 `cabinetProps`；功率/发热/重量仍留在 `props`
> （校核与清单已按 `props` 读，搬走会分裂同一事实）。见 [P1 实施记录](../docs/2026-11-23-room-layout-cabinet-model.md) §二。

```ts
/** 机柜专属属性（第 4 步）——只放机柜才有的字段 */
export type CabinetType = 'server' | 'network' | 'transmission' | 'odf' | 'other'

export interface CabinetProps {
  cabinetType?: CabinetType      // 默认 'server'
  uHeight?: number               // 默认 42，合法区间 1~60
  /** 朝向：机柜正面法线；N=房间坐标 -Y；默认 's' */
  facing?: 'n' | 's' | 'e' | 'w'
  /** 朝向角度（度），缺省由 facing 推导 */
  facingAngle?: number
  /** 所属列头柜（第 3 步 power + family='column-head' 的 id） */
  servedByColumnHeadId?: string
}
// 功率 powerKw / 发热 heatKw / 重量 weightKg / 安装方式 mount 仍在 SupportProps（props）
```

- `EquipmentItem` / `SceneEquipment` 增加 `cabinetProps?: CabinetProps`；
- `RowItem` 增加 `depth?: number`（缺省 `rules.cabinetD`），`model/cabinetSpec.ts#rowDepthOf` 统一取深；
- 默认值在 `model/cabinetSpec.ts` **读时**补（`cabinetSpecOf` / `rowDepthOf`），归一化只写用户显式填过的字段，
  不把默认值灌进文档（避免每个机柜都被写胖）；
- **不动** `schema`（仍 3），旧 JSON / 旧 localStorage 不废。

### 3.3 完成判据 `finishCabinetStep(doc, scene)`

对齐第 3 步的「blockers 必须处理 / warnings 可确认继续」两档：

| 项 | 级别 | 条件 | 文案要点 |
|---|---|---|---|
| 无机柜 | warning | 机柜数 = 0 且未声明「本机房无机柜」 | 「还没有机柜：放机柜或勾选『本机房无机柜』」 |
| 目标未达 | warning | `cabinetCount < targetCabinets` | 「目标 N 台，当前 M 台」 |
| 行带越界 | blocker | 任一行带 AABB 出房间（复用 `inside` 判定口径） | 指向该行带 |
| 机柜归行带失效 | blocker | `item.rowId` 指向不存在的行带 | 指向该机柜 |
| 列头柜服务列未定 | warning | 有 `column-head` 且 `servedRowIds` 为空 | 「第 4 步会自动补，也可手工指定」 |
| 机柜重叠 | blocker | 复用 `overlap` 里「既不与配套重叠」的机柜部分 | 避免和校核面板重复计数 |

实现上：

- 复用 `model/finish.ts` 现有 `FinishIssue` 形状与 `finishSupportStep` 的写法（`model/finish.ts:165-226`）；
- **不重复造几何**：越界/重叠直接用 `scene.rows` / `scene.equipment` + `model/geom.ts` 的
  `orientedRectInsidePolygon` / `polygonsOverlap`，与 `checks.ts` 同一套原语；
- 「本机房无机柜」是 **UI 状态**，按八步计划 §2.2 不进 `LayoutDoc`，存 `localStorage` 的 UI 键
  （与步骤记忆同一个键域，见 §3.5 的 UI 键升版）；**已拍板不进导出 JSON**（§8 #7），字段名 `noCabinets`，
  不进撤销栈，切换/重置文档时清空。

> **P2 实施时的三处口径修订**（细节见 [P2 记录](../docs/2026-11-23-room-layout-cabinet-finish.md) §一）：
> ①「行带已不存在」查 `doc.items` 而不是 scene（scene 里的 `rowId` 恒有效，查了也不触发）；
> ②「机柜重叠」只算机柜×机柜，机柜压配套/柱归第 3 步与校核面板；
> ③与第 3 步重复的「列头柜未绑定服务列」是有意的——每个步骤卡只显示自己的自检。

### 3.4 页面结构

新增 2 个文件 + 4 处接线：

| 文件 | 职责 | 预估行数 |
|---|---|---|
| `page/steps/cabinets/useCabinetStep.ts` | 行带/机柜派生清单、目标读数、`finish` 计算、布列与清空、列头柜→行带自动归属、跳过后端状态 | 180–240 |
| `page/views/CabinetPanel.vue` | 步骤卡：楼层页签、目标/规则摘要、行带列表、机柜清单、本步自检 | 160–220 |

接线：

1. `page/context.ts`：`PageApi` 增加 `cabinets`；
2. `RoomLayoutPage.vue`：`useCabinetStep(session, items.patchSelected)` → `providePageApi` → 左栏
   `<CabinetPanel />` 挂在 `SupportPanel` **之后**（步骤 3 → 4 的顺序）；
3. `ActionPanel.vue`：分支键从 `stage` 改成 `activeStep`（或 `activeStep === 'cabinets'` 优先），
   把 `rows` 与 `cabinets` 两个分支合成一张卡：`自动布列 / 加行带 / 放机柜 / 固化本步 / 清空手工项`；
4. `StrategyPanel.vue`：「机柜」目标数与预留比例挪进第 4 步卡，`StrategyPanel` 只留电源/电池/空调/
   油机/配电柜（避免同一参数两处可改、语义漂移）。**已拍板**（§8 #6）：两行从 `StrategyPanel` **删除**，
   `doc.goals.cabinetCount` / `reservedRatio` 字段保留。
5. `CabinetPanel.vue` 的机柜清单**默认只渲染前 200 行 + 搜索框**（§8 #9）；DOM 用例走搜索命中，
   不遍历全量，避免大机房拖慢渲染。

> 注意：`ActionPanel` 现在用 `stage`，而 `stage` 还会被「切换工具」的 watch 改写
> （`RoomLayoutPage.vue:85-114`）。改成 `activeStep` 后，工具切换仍会把 `activeStep` 带过去，
> 行为不变，但「按步骤显示操作」这件事终于只有一个真相。

> **P3 实施补充**（细节见 [P3 记录](../docs/2026-11-23-room-layout-cabinet-step-shell.md) §二）：
> ①`ActionPanel` 换判据只是第一步——生成/固化/清空也必须改成**按步骤**（`STEP_SPECS.stages`），
> 否则在第 4 步选「加行带」会把 `stage` 切到 `rows`，「生成本步」只生成到行带；
> ②顺手修了 `stage` 恒为 `'room'` 的初始值 bug（刷新后第 3/4 步的「生成本步」会消失）；
> ③跳过态（`noCabinets`）提前到 P3 落地——P2 的提醒文案已经指向这个勾选框，卡片上线却没有勾选框会自相矛盾。

### 3.5 解锁与顺序对齐

**顺序（必须先做）**

```ts
// model/stage.ts
export const STAGE_ORDER: StageKey[] =
  ['room', 'support', 'rows', 'cabinets', 'trays', 'cables']   // 与 compute() 一致
```

- `page/labels.ts` 的 `STAGE_SEQUENCE` / `NEXT_STAGE` 同步为同一序。**实施时定稿**：删掉与 `STAGE_ORDER` 重复的
  `STAGE_SEQUENCE`（改用 `stageAtThrough()`），`NEXT_STAGE` 按**用户步骤**推进：`room → support`、
  `support → cabinets`、`rows → cabinets`、`cabinets → trays`、`trays → cables`。
  `support` 直接指 `cabinets`（而不是初稿写的 `rows`）：`rows` 是内部阶段，不该出现在按钮上；
  `generateTo('cabinets')` 天然包含行带。理由与影响见 [P0 实施记录](../docs/2026-11-23-room-layout-stage-order.md) §2.1；
- `engine/view.ts` 的 5 个 `through > stageIndex(...)` 判定随序自动正确，但要补一条**源码守卫**：
  断言 `STAGE_ORDER` 与 `compute()` 里 `guard('…')` 的调用顺序一致（照 `canvasScaleGuard` 的扫描思路，
  见 [`../docs/2026-11-20-tool28-architecture-review.md`](../docs/2026-11-20-tool28-architecture-review.md) 附录 A）；
- `through` 存在 `dls.room_layout.ui.v2` 里是**数字**，顺序一改含义就变；
  **升版到 `ui.v3` 并改存 stage key**（`{ mode, throughStage }`；`noCabinets` 到 P4 再同键追加），
  读到旧键时按旧序映射一次再落新键；**迁移失败必须回落**到 `throughStage: 'room'`，
  不允许抛错或卡死首屏（§8.3 #1）。迁移口径（超集，不丢已生成内容）与映射表见
  [P0 实施记录](../docs/2026-11-23-room-layout-stage-order.md) §2.2。

**解锁**

```ts
// page/session.ts
const STEP_UNLOCKED = 4          // 只改这一个常量；后续步骤只改数字
const unlockedStep = ref(STEP_UNLOCKED)
```

- 计划里承诺过「等第 3 步落地再把 `unlockedStep` 变成可递增状态」（八步计划 §8.2 第 3 条）。
  本期只把它抽成常量，**不做**「逐步解锁交互」——那要等 5~8 步都有 `finish` 才有意义；
- e2e 与文档同步：`.step-item` 3 → 4。

### 3.6 交互细节

| 交互 | 规则 |
|---|---|
| 自动布列 | 调既有 `autoRows()`（`page/composables/useLayoutWorkflow.ts:194`），只对未锁定项生效，保留手工行带 |
| 手工行带 | `place-row` 落点吸附网格/墙；新增行带属性「排深」（`RowItem.depth`），改排深后槽位重算 |
| 放机柜 | `place-cabinet` 吸附最近行带槽位（`engine/cabinets.ts:30-44`），槽位被占 → 提示并拒绝 |
| 拖机柜 | 拖动即固定（沿用现有「手工项锁定」语义）；跨行带拖动按最近槽位重新归属 |
| 整排选中 | 选中一个机柜后 `Alt+单击` 行带内其它柜 = 整排并入多选（复用 `selectionIds`，不改画布命中）；**已拍板本期做，进 P4**（§8 #10）。**实施修订**：`Alt` 已被「临时关吸附」占用，改为「画布双击机柜」+「卡片点行带」两个入口 |
| 属性 | 柜型/U 高/朝向下拉 + 所属列头柜下拉（候选 = 第 3 步 `column-head` 机柜） |
| 列头柜归属 | 三级优先（§8 #8）：手工 `servedByColumnHeadId` → 列头柜 `servedRowIds` 命中机柜所在行带 → 几何最近兜底。**实施口径**：只补文档里的手工柜（自动柜需先「固化本步」），已有手工归属不覆盖 |
| 跳过 | 卡内勾选「本机房无机柜」→「目标未达」降为 info，不再报「还没有机柜」 |

### 3.7 校核

- 复用现有 10 条，不新增规则；
- 只补 2 条**轻量**项（都进 `checks.ts` 的既有风格，不改阈值体系）：
  - `cab-type-missing`：机柜未填柜型（默认值回填后不会触发，仅当用户手工清空时提示）→ info；
  - `column-head-unserved`：有列头柜但没有任何机柜归属它 → warning。

---

## 4. 批次与验收

| 批次 | 内容 | 退出条件 |
|---|---|---|
| **P0 顺序对齐** ✅ 2026-11-23 | `STAGE_ORDER` / `NEXT_STAGE` / `ui.v3` 迁移 + 顺序守卫 | ✅ 已达成：`stageOrder.spec.ts` 16 例；旧 `ui.v2` 数字超集迁移；第 3 步按钮变为「生成机柜」。记录见 [P0 实施记录](../docs/2026-11-23-room-layout-stage-order.md) |
| **P1 数据模型** ✅ 2026-11-23 | `CabinetProps`、`RowItem.depth`、`cabinetSpec.ts` 读时默认、`rows.ts`/`cabinets.ts` 读排深 | ✅ 已达成：旧文档不报错、`schema` 仍 3；`rowDepth.spec.ts` 9 例。切分口径按实施修订（功率/发热/重量留 `props`），见 [P1 记录](../docs/2026-11-23-room-layout-cabinet-model.md) |
| **P2 完成判据** ✅ 2026-11-23 | `finishCabinetStep` + `cabinetStep.spec.ts`（6 条判据逐条正反例） | ✅ 已达成：单测覆盖 §3.3 全表，共 9 例（含「无 scene」「接线」两侧）。实施口径三处修订见 [P2 记录](../docs/2026-11-23-room-layout-cabinet-finish.md) |
| **P3 步骤外壳** ✅ 2026-11-23 | `useCabinetStep` + `CabinetPanel` + `ActionPanel` 合并 + `unlockedStep=4` + 目标参数搬家 + e2e 数量断言（顺带修正该用例标题的笔误：它写「第 1、2 步」却断言 3 个） | ✅ 已达成：正式入口可见第 4 步，能「自动布列 → 放机柜 → 看到自检」；e2e 5 条（含新增第 4 步用例）。实施记录：[P3 记录](../docs/2026-11-23-room-layout-cabinet-step-shell.md) |
| **P4 属性与批量** ✅ 2026-11-23 | 机柜属性面板（柜型/U 高/朝向/列头柜）、列头柜归属推导、整排选中、清单按行带聚合 | ✅ 已达成：属性改动同步进 `doc` 与 `scene`、一次一条撤销；归属三级推导 + 批量回填；整排选中走「双击机柜 / 点行带」。记录：[P4 记录](../docs/2026-11-23-room-layout-cabinet-p4.md) |
| **P5 测试与回填** ✅ 2026-11-23 | e2e 第 4 步用例、文档回填、`docs/2026-11-23-room-layout-cabinet-step.md` | ✅ 已达成：e2e 补到「改柜型 + 整排选中」，五份批次记录 + 一份总记录成文，主干计划 §9.10 回填 |

每批固定门禁：

```bash
npm run type-check
npx vitest run src/tools/room_layout
npx playwright test e2e/room-layout.spec.ts    # 批边界
npm run build-only
npx vitest run src/tools/room_layout/__tests__/maxLines.spec.ts
```

> P0 实测（2026-11-23）：`vue-tsc` ✅ / oxlint+eslint ✅ / `vitest room_layout` 32 文件 301 例 ✅ /
> 全仓 153 文件 1609 例 ✅ / `build-only` ✅ 5.99s / `e2e/room-layout` 4 passed ✅。

文件预算：`CabinetPanel.vue` ≤ 220 行、`useCabinetStep.ts` ≤ 240 行、`finish.ts` 追加 ≤ 60 行；
`compute()` / `checks.ts` 不动结构，只在 `finish.ts` 与 `steps.ts` 各加一处。

---

## 5. 测试

| 文件 | 用例 | 覆盖 |
|---|---|---|
| `__tests__/stageOrder.spec.ts`（新） | 16 | `STAGE_ORDER` 与 `compute()` 顺序一致；`through` 换算互逆；`NEXT_STAGE` 链完整且不出现「机柜列」；`ui.v2 → v3` 迁移映射；v3 落盘/坏 JSON 回落/v3 优先 |
| `__tests__/cabinetStep.spec.ts`（新） | 9 | 无机柜 warning、目标未达 warning、行带越界 blocker、`rowId` 失效 blocker、列头柜未绑定 warning（正反两侧）、机柜重叠 blocker、无 scene 模式、`stepSpec` 接线 |
| `__tests__/rowDepth.spec.ts`（新） | 9 | `RowItem.depth` 覆盖全局柜深（槽位高变、槽位数与柜宽不变）、自动柜同深、非法值丢弃、`cabinetSpecOf` 默认与角度推导、`cabinetProps` 归一化与 scene 透传 |
| `__tests__/cabinetBinding.spec.ts`（新） | 8 | 归属三级优先、手工失效回落、几何兜底、`columnHeadsOf` 只挑列头柜家族、批量回填只补空、无列头柜不动 |
| `__tests__/dom/cabinetPanel.spec.ts`（新） | 6 | 卡片与清单、目标参数写回、跳过态收起并写 `ui.v3`、属性写回文档、自动归属只补手工柜、行带标题整排选中 |
| `__tests__/dom/cabinetPanel.spec.ts`（新） | 3 | 卡片渲染行带/机柜计数、属性下拉改动写回、勾选跳过 |
| `e2e/room-layout.spec.ts` | 改 1 增 1 | `.step-item` 数量 3→4；新用例「第 4 步：自动布列 → 放机柜 → 目标数/自检」 |

---

## 6. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| `through` 语义变更 | 老用户打开后「已生成到哪」错位，下游图层显隐异常 | `ui.v3` 存 stage key + 一次性迁移；迁移函数单独单测 |
| `STAGE_ORDER` 改动牵连 `mergeScenes` | 手动模式显示的自动项集合变化 | 先加守卫测试锁顺序，再改序；P0 单独提交，便于回滚 |
| 机柜与配套字段混用 | 清单/导出读到机柜的配套字段，出现「机柜重量 0」之类 | 新开 `cabinetProps`，`SupportProps` 保持「仅配套」；`specSummary` 显式按 kind 分支 |
| `ActionPanel` 改键后行为漂移 | 工具切换时看不到对应操作 | 保留 `RoomLayoutPage` 的 watch（切换工具改 `activeStep`），只在 `ActionPanel` 换判据；补一条 DOM 用例 |
| schema 变更 | 旧 JSON 打不开 | 只加可选字段 + `normalizeDoc` 回填默认；`schema` 不动 |
| e2e 数量断言 | 解锁即红 | P3 同批改断言，并补第 4 步用例（不放宽其它用例） |
| 机柜数很大时属性面板卡顿 | 拖拽掉帧 | 清单虚拟化不在本期；限制「机柜清单」默认只渲染前 200 行 + 搜索框 |

---

## 7. 回填预留（后续步骤要读什么）

| 预留 | 本步落下什么 | 谁读 |
|---|---|---|
| `CabinetProps.facing` / `facingAngle` | 朝向字段与面板 | 第 5 步走线架分支走向、第 8 步冷热通道标注 |
| `CabinetProps.uHeight` | U 高（默认 42） | 第 7 步端子/U 位、材料表 |
| `CabinetProps.cabinetType` | 柜型枚举 | 第 8 步图例、材料表分类 |
| `CabinetProps.servedByColumnHeadId` | 自动推导 + 可覆盖 | 第 7 步「列头柜→机柜」DC 分支 |
| `RowItem.depth` | 行带排深 | 第 5 步走线架沿排深布点 |
| 「本机房无机柜」 | UI 状态（不进 doc） | 第 7 步线缆拓扑「无负载」分支 |
| `column-head-unserved` 校核 | 一条 warning | 第 7 步连接完整性 |

---

## 8. 已拍板清单（2026-11-23 · 全部按默认口径）

> 用户决议：「全按照默认先回填」。下表 10 条**全部取本文建议值**，本节不再有待定项；
> 任何一条要改，都在实施前单独提，不改默认值本身。

### 8.1 P0（决定架构，缺一不可）

| # | 问题 | 决议 | 落点 |
|---|---|---|---|
| 1 | 机柜属性放哪 | **新开 `EquipmentItem.cabinetProps`**，只放机柜专属字段（柜型/U 高/朝向/列头柜）；功率/发热/重量**留在 `props`**（校核与清单已按它读，搬走会分裂同一事实） | §3.2 |
| 2 | 柜型枚举 | **照抄** `server / network / transmission / odf / other`，默认 `server` | §3.2 |
| 3 | 朝向表达 | **`facing: 'n'\|'s'\|'e'\|'w'`**（默认 `s`）+ 可选 `facingAngle`，角度缺省由 `facing` 推导 | §3.2、§3.6 |
| 4 | 行带排深 | **允许逐行带覆盖**全局柜深：`RowItem.depth?` 缺省回落 `rules.cabinetD` | §3.2、§3.6 |
| 5 | 顺序账 | **同意 P0 先修**：`STAGE_ORDER` 改为 `room → support → rows → cabinets → trays → cables`，`through` 改存 stage key，UI 键 `ui.v2 → ui.v3` 并做一次性迁移 | §3.5、§4 P0 |
| 6 | 目标参数搬家 | **机柜数与预留比例挪进**第 4 步卡；`StrategyPanel` 只留电源/电池/空调/油机/配电柜 | §3.4 |

### 8.2 P1（可后答，本期按默认执行）

| # | 问题 | 决议 | 落点 |
|---|---|---|---|
| 7 | 「本机房无机柜」进导出 JSON？ | **不进**：只存 UI（`ui.v3` 的 `noCabinets` 布尔），导出与 `LayoutDoc` 都不出现 | §3.3、§3.6 |
| 8 | 列头柜→行带归属优先级 | **`servedRowIds` 命中优先，几何最近兜底**；手工指定覆盖两者 | §3.6 |
| 9 | 机柜清单渲染上限 | **默认只渲染前 200 行 + 搜索框**；DOM 用例走搜索命中，不遍历全量 | §3.4、§6 |
| 10 | `Alt+单击` 整排选中 | **本期做**，进 P4（凡整排操作不再只能靠框选） | §3.6、§4 P4 |

### 8.3 默认口径带来的额外改动（实施时别漏）

1. **`ui.v2` 已落地的数据要迁移**：老用户 `through` 是数字，语义随顺序变化，必须写迁移函数 + 单测（P0 内）；
   迁移失败时回落到 `throughStage: 'room'`，不能抛错。
2. **`StrategyPanel` 要删两行**：机柜数、预留比例；`doc.goals.cabinetCount` / `reservedRatio` **字段保留**
   （引擎、`targetCabinetCount`、导出都在读），只是入口从全局卡搬到第 4 步卡。
3. **`noCabinets` 是 UI 态**：不进 `LayoutDoc`、不进导出、不进撤销栈；切换机房/重置文档时清空。
4. **归属优先级实现顺序**：先读手工 `servedByColumnHeadId` → 再读 `servedRowIds` 命中 → 最后几何最近；
   三级都要有单测（`cabinetStep.spec.ts` 覆盖前两级，`rowDepth.spec.ts` 之外的几何兜底可并入 DOM 用例）。

---

## 9. DoD

1. 正式入口（不带 `?allSteps=1`）可见第 1~4 步，第 4 步卡内能完成「自动布列 → 放机柜 → 看自检」闭环；
2. `finishCabinetStep` 的 6 类判据全部有正反例单测；
3. `STAGE_ORDER` 与 `compute()` 顺序一致，且有源码守卫；
4. `ui.v2 → ui.v3` 迁移有单测（含迁移失败回落），旧数据打开后 `through` 语义正确；
5. 机柜属性（柜型/U 高/朝向/所属列头柜）改动可撤销、可持久化、进 `scene`；
6. `vue-tsc` / `eslint`+`oxlint` / `vitest`（全仓）/ `playwright e2e/room-layout.spec.ts` / `build-only` / `maxLines` 全绿；
7. 实施记录 `docs/2026-11-2x-room-layout-cabinet-step.md` 成文，并在八步计划 §9 回填。
