# 2026-11-20 · 工具 28（机房平面图）架构与命名空间评审

> 状态：**评审结论，未改代码**。分支 `feat/tool28-interactive`。
> 评审时工作区有未提交改动（`canvas/RoomCanvas.vue` 修改、`liveDims.*` 删除等），
> 结论是「值得重构，但要先清干净工作区，再按批次做纯结构提交」。

## 0. 结论

**有必要，但只做「结构」，不动「算法」。** 具体分三档：

| 档位 | 内容 | 时机 | 风险 |
|---|---|---|---|
| A · 立即做 | 删死链、收敛命名、合并重复的纯工具函数 | 现在（约半天） | 极低，零行为变化 |
| B · 随步骤推进 | 拆 `RoomLayoutPage.vue`（6321 行）为 composables + 面板组件；拆 `RoomCanvas.vue`（4045 行）为图层 + 交互模块 | 第 4/5 步开工前后 | 中，靠现有 27 个 spec + e2e 兜底（页面层偏薄，见附录 A） |
| C · 暂不做 | 跨工具抽 `CheckList` 一类的「公共组件」 | 等第三个消费方出现 | 现在抽会抽错 |

一条前置条件：**当前工作区还有未提交的功能改动**。如果直接在上面重构，
`git diff` 里功能改动和搬迁改动会混在一起，review 和回滚都会失效。先提交或 stash。

## 1. 现状量化

| 指标 | 数值 |
|---|---|
| 生产文件 / 行数（不含 `__tests__`） | 63 个文件 / **22,862 行** |
| 第二大工具（`sheet_template`） | 7,186 行 |
| `RoomLayoutPage.vue` | **6,321 行**：template 2,384 · script 2,948 · style 986 |
| 页面 script 内 | 144 个 `function`、93 个 `ref/computed/reactive` |
| `canvas/RoomCanvas.vue` | **4,045 行**：template 974 · script 2,389 · style 680 |
| 画布对外契约 | 25 个 props、29 个 emit |
| 测试 | 27 个 spec / 261 个用例（其中 14 个 jsdom 组件用例：页面 3、画布 11）+ `e2e/room-layout.spec.ts` 4 个用例 / 451 行 |

两个 SFC 合计 10,366 行，占本工具 45%。它们不是「文件大」的问题，而是**十来个职责挤在一个作用域里**：

**页面在管**：步骤/阶段映射、文档门面、撤销重做、工具与放置参数、图层显隐（两套）、
选择与多选、格式刷、30+ 个实体提交 handler、右栏属性表单、校核配置与实时徽章、
导出/导入、图例、Toast、全局键盘。

**画布在管**：视口与缩放、网格、吸附上下文、拖拽状态机（10 种 drag type）、绘制草稿、
门窗几何、尺寸标注布局、十字光标射线、图例高亮、标签与气泡、键盘、SVG 渲染。

## 2. 问题清单

### 2.1 命名空间混乱（P0，最该先修）

现在是**两套类型、两套几何、两个同名模块层**，新人（或三个月后的自己）
必须靠猜才能决定 `import type { Point } from './types'` 还是 `'./model/types'`。

| 现状 | 问题 | 建议 |
|---|---|---|
| 根 `types.ts` | 一半是原语（`Point / Rect`），一半是旧 MVP 模型（`RoomParams / LayoutSolution / Genome / Metrics / Equipment / CabinetRow / TraySegment / CableBundle`） | 拆成 `model/primitives.ts`（Point/Rect/BBox/EquipmentKind/CableKind）+ `model/rules.ts`（LayoutRules + DEFAULT_RULES，从根 `rules.ts` 并入）；旧模型随旧链路一起删 |
| 根 `geometry.ts` vs `model/geom.ts` | `polygonArea / pointInPolygon / rectCorners / rectsOverlap / overlapsAny / rectCenter / manhattan / clamp` 8 个函数**各有一份实现** | 删 `geometry.ts`，保留 `model/geom.ts`（带 EPS、更完整）；旧测试里仍要的口径并进 `geom.spec` |
| `model/types.ts` 反向依赖根 `types.ts` | 真实文档模型的类型从「旧文件」里拿原语，语义倒挂 | 统一改为 `./primitives` |
| `model/support.ts` vs `engine/support.ts` | 同名不同义：前者是规格/默认值/清单，后者是自动布置 | `model/supportSpec.ts` / `engine/supportPlacement.ts` |
| `model/floor.ts` vs `engine/floor.ts` | 同名不同义：前者是文档操作与算料，后者是场景构建 | `engine/floorBuild.ts` |
| `engine/view.ts` | 名字像「视图」，实际是「已生成场景 + 草稿场景合并」 | `engine/merge.ts` |
| 根 `export.ts` / `checksReport.ts` / `planSvg.ts` | 导出逻辑散在根目录，`planSvg` 还是死的 | `export/svg.ts`、`export/report.ts`，`planSvg` 删除 |
| 选择编码 `#edge:i` / `#vertex:i` | 把「实体 id」和「墙边/顶点」塞进同一个字符串；`startsWith('#')` 在 11 处扩散，任何新零件都要记得过滤 | 本轮先不动（等页面拆分完）；拆完后改 `Selection = { kind:'item', id } | { kind:'edge', index } | ...` |

### 2.2 死代码（P0，直接删）

| 文件 | 行数 | 证据 |
|---|---|---|
| `generator.ts` | 460 | 只被 `simulatedAnnealing.ts` 引用 |
| `simulatedAnnealing.ts` | 87 | 全仓 0 引用 |
| `planSvg.ts` | 192 | 全仓 0 引用 |
| `ui/StageRail.vue` | 172 | 全仓 0 引用（页面用的是 `StepRail`） |
| 根 `geometry.ts` | 92 | 只被 `generator.ts` 与 `roomLayout.spec.ts` 引用 |
| 根 `types.ts` 里的旧模型 | ~110 | 随上面一起失效，仅 `EquipmentKind / CableKind` 仍被活代码使用 |

合计约 **1,000 行**。注意活的「自动」能力并不在这条旧链上：
页面 `optimize()` 走 `engine/optimizer.ts`（80 次退火改 `doc.auto`），`autoRows()` 只是把
`doc.auto.perRow = 0` 交给 `compute()`。旧 `generator + simulatedAnnealing + planSvg`
是首版 MVP 的遗骸，删掉不影响任何 UI 路径。

### 2.3 同一事实多处实现（P1，已经在漂）

| 事实 | 重复位置 | 后果 |
|---|---|---|
| 场景指标（利用率/线缆长/评分/配套计数…） | `engine/compute.ts:235-302` 与 `engine/view.ts:131-158` 两段几乎逐行相同 | 以后加一个指标必须改两处，漏一处就是「手动模式数字不对」 |
| issue 去重 | `compute.ts` 保 error 优先；`view.ts` 后写覆盖 | 两套语义，合并场景时问题级别可能翻转 |
| 设备/线缆颜色 | `ui/equipmentColors.ts`、`export.ts` 的 `COLORS`、画布的 `CABLE_COLORS` 三份 | 导出图已经漂移：`generator / ground-bar / ac-outdoor` 在 SVG 里落成灰色，电源家族色也没有 |
| 尺寸/点串格式化 | `formatLength`（page + canvas）、`pointsAttr`（canvas + export）、`escapeXml`（export + 死掉的 planSvg） | 文案微调要改两处 |
| 线段求交 | `edgeDrag.ts` 与 `polygons.ts` 各一份 `lineIntersection` | 边界处理可能不同 |
| localStorage 读写 | `useRoomLayoutDoc`（doc + UI）、`useViewPrefs`、`usePlacementPrefs`（尺寸 + 属性）、页面步骤记忆，共 5 处 | 每处都重复 `typeof localStorage` / try-catch / 版本键 |
| 全局键盘 | 页面 `onGlobalKeyDown` + 画布 `onKeyDown`，都挂 `window`，各自判断「是否在输入框」 | Esc/Delete 双通道，执行顺序取决于挂载顺序；页面的判断还多排除了 button/link |

### 2.4 分层反向依赖（P2）

- `model/clearance.ts` → `engine/room.ts`（model 依赖 engine）
- `model/multiSelect.ts` → `model/clearance.ts` → `engine/room.ts`
- 结果：本来纯净的几何/选择模块，为了一个 `RoomModel` 被拖进引擎层。

### 2.5 页面/画布契约过宽（P1）

- 画布 29 个 emit，本质是把「一次拖拽的每个阶段」都暴露给页面：页面写世界坐标、画布只画。
- 图层显隐有两套：页面 `stepLayers` + `showXxxLayer` 计算完再逐个传 `showRows/showEquipment/...`，
  画布内部又用 `showCabinets` 二次过滤设备。
- 结果是「加一层」要同时改：步骤注册表、页面 computed、页面模板、画布 props、画布模板。

## 3. 目标结构

只在现有 `model / engine / canvas / ui` 之上加 `composables/` 与 `export/`，
不引入 Pinia、不做通用 schema 表单引擎。

```
room_layout/
  RoomLayoutPage.vue          目标 ≤1800 行：骨架 + 区块组合
  useRoomLayoutDoc.ts         不动（文档门面，已经是好抽象）
  composables/
    useLayoutWorkflow.ts      步骤/阶段/模式/解锁/步骤记忆
    useLayoutSelection.ts     selectionIds、多选、框选、格式刷、批量动作
    useLayoutTools.ts         tool、placement、snap/ortho、视图开关
    useLayoutLayers.ts        stepLayers → 单一图层开关对象
    useLayoutChecks.ts        checkConfig、实时徽章、visibleChecks/Issues
    useLayoutEditor.ts        entityOf + 各实体提交 handler（或按实体再拆 3 个）
    useLayoutKeyboard.ts      唯一的全局键盘入口（画布只上报「绘制中按键」）
    useLayoutExport.ts        SVG/PNG/JSON/报告/清单
  model/primitives.ts         Point/Rect/BBox/EquipmentKind/CableKind
  model/rules.ts              LayoutRules + DEFAULT_RULES
  model/persistence.ts        loadJson/saveJson（统一 5 处存储）
  engine/merge.ts             mergeScenes（与 compute 共用 assemble/metrics）
  export/svg.ts               画布同源的渲染规格（颜色/线宽 token）
  export/report.ts
  ui/panels/                  RoomPanel / FloorPanel / SupportPanel / EquipmentListPanel / LevelPanel
  ui/properties/              PropertyPanel + EntityProperties + NumberField/SelectField/TextField
  canvas/layers/              Room/Floor/Rows/Equipment/Openings/Trays/Guides/Dimensions/Crosshair/Selection/Draft
  canvas/annotation.ts        角度标注、比例尺、指北针
  canvas/openingGeometry.ts   openingFrame/cutout/label
  canvas/dimensionLayout.ts   buildWallDimensions/overall/distance
  canvas/useCanvasDrag.ts     拖拽状态机
  canvas/useCanvasKeyboard.ts 绘制期键盘（数字直接输入、Enter/Backspace）
```

配套三条约束：

1. **单一事实**：颜色、指标、issue 去重、格式化、存储各只有一份；
2. **单向依赖**：`ui / canvas → composables → model / engine`，`model` 不再 import `engine`；
3. **画布契约收窄**：不再逐个传 `showRows/showEquipment/...`，改传一个 `layers` 对象；
   实体编辑回调仍走 emit，但按「域」合并（`room-edit` / `item-edit`），不再一动作一事件。

## 4. 分批实施

每批一个 commit，批次之间可独立回滚；每批结束跑同一套验收。

### 批次 0 · 准备（0.5h）

- `git status` 清零（提交或 stash 当前 `RoomCanvas` / `liveDims` 改动）；
- 记录基线：`npm run test:unit`、`npx playwright test e2e/room-layout.spec.ts` 全绿；
- 截图或录屏 3 个关键流程（画墙、地板不铺区、配套放置），供重构后对照。

### 批次 1 · 命名与死代码（0.5d）

1. 删 `generator.ts` / `simulatedAnnealing.ts` / `planSvg.ts` / `ui/StageRail.vue`；
2. `geometry.ts` 合并进 `model/geom.ts`，`roomLayout.spec.ts` 里仍有效的用例并进 `geom.spec.ts` 后删除；
3. 根 `types.ts` → `model/primitives.ts`（原语）+ `model/rules.ts`（规则默认值），全仓改 import；
4. `model/support.ts`→`supportSpec.ts`，`engine/support.ts`→`supportPlacement.ts`，
   `engine/floor.ts`→`floorBuild.ts`，`engine/view.ts`→`merge.ts`；
5. `export.ts`→`export/svg.ts`，`checksReport.ts`→`export/report.ts`；
6. `docBBox` 只留 `geom.ts` 一份，`dedupeIssues` 收到 `engine/issues.ts` 统一语义（error 优先）。

验收：行数净减约 1,000；`vue-tsc` / `lint:check` / `test:unit` / `build` 全绿；无行为改动。

### 批次 2 · 页面会话状态外移（1.5–2d）

按依赖顺序抽：`useLayoutWorkflow` → `useLayoutTools` → `useLayoutSelection` →
`useLayoutLayers` → `useLayoutChecks` → `useLayoutKeyboard` → `useLayoutEditor`。
每个 composable 单独 commit，页面模板只改绑定名、不改 DOM 结构（组件测试按文本断言）。

预期：页面 script 2,948 → ~1,200 行；`RoomLayoutPage.vue` ≤3,500 行。

### 批次 3 · 右栏属性面板组件化（1–1.5d）

- 先抽 3 个字段原子组件（`NumberField` / `SelectField` / `TextField`），替换 99 处手写 `class="field"`；
- 再按实体拆 `EntityProperties` 子块（墙边/顶点/行带/机柜/配套/门窗/楼梯/走线/铜管/多选）；
- 左侧 5 张卡片（楼层/地板/配套/设备清单/工作流）同步拆成 `ui/panels/*`。

预期：页面 ≤2,000 行，模板 2,384 → ~1,200 行。

### 批次 4 · 画布分层（1.5–2d）

1. 纯函数先搬：`openingGeometry.ts`、`annotation.ts`、`dimensionLayout.ts`（无行为风险）；
2. SVG 按图层拆子组件，父组件只保留 `<svg>`、视图变换与事件挂载；
3. 最后拆 `useCanvasDrag` / `useCanvasKeyboard`，与页面键盘合并成单一入口。

预期：`RoomCanvas.vue` ≤1,200 行，图层各 100–250 行。

### 批次 5 · 导出与统计收敛（0.5d）

- `export/svg.ts` 与画布共用颜色/线宽 token，补齐 `generator / ground-bar / ac-outdoor`；
- `compute` 与 `merge` 共用 `deriveMetrics()` / `assembleScene()`；
- 设备清单 CSV 与 `checksReport` 共用 `csvCell()`，报告时间戳/免责声明只留一处。

## 5. 明确不做

- **不改计算口径**：净距、校核阈值、算料、评分一律不动；重构提交里不出现 `engine/*` 的数值改动。
- **不跨工具抽公共组件**：`tools/shared` 的 `CheckList` 面向 `CalcSymbol/CheckDetail`，
  本工具的 `CheckPanel` 面向 `SceneCheck/SceneIssue`，两者是不同数据模型；
  只有第三个消费方出现时才值得抽象。真正可复用的是 20 行级工具（JSON 存取、CSV 转义、下载），
  放 `src/composables` 或 `src/utils`，不要塞进 `tools/shared`。
- **不做通用 schema 表单引擎**：属性面板先显式写、抽 3 个字段原子就够；
  等第 4/5 步的字段再加一轮再判断是否值得配置化。
- **本轮不改 `Selection` 联合类型**：`#` 前缀虽然丑，但已覆盖测试，等页面拆分完再动收益最大。
- **不引入 Pinia / 全局事件总线**：会话状态只服务这一个页面，composable 足够。

## 6. 验收与回滚

每批固定跑：

```bash
npm run type-check
npm run lint:check
npm run test:unit
npx playwright test e2e/room-layout.spec.ts
npm run build-only
```

手工回归（每批至少过一次）：画多边形墙 → 挖洞 → 拖顶点/墙边 → 放门窗 → 切楼层 →
画地板不铺区 → 放配套/画铜管 → 多选拖动/对齐 → 撤销重做 → 导出 SVG/报告 → 刷新后恢复。

分批 commit + 单一职责信息（`refactor(room-layout): ...`），任何一批指标不达标就整批 revert，
不出现「一半新一半旧」的中间态。

## 7. 一行总结

> 模型层（`model/` + `engine/` + 注册表）已经是对的，问题集中在**两个巨型 SFC** 和
> **根目录遗留命名**；先花半天把命名/死代码清干净，再按「会话状态 → 面板 → 画布 → 导出」
> 四批把页面拆到 2,000 行以内——现在做，比第 6/7 步加进来之后做便宜一个数量级。

---

## 附录 A · 现有测试够不够（2026-11-20 19:58 基线）

### A.1 基线

| 项 | 现状 |
|---|---|
| 单元测试 | 27 个 spec / **261 个用例**，`npx vitest run src/tools/room_layout` **17.8s 全绿** |
| 组件（jsdom） | 14 个用例：画布 11（多选 9、中心拖动 2）、**页面只有 3**（多选卡、框选、配套落点） |
| E2E | `e2e/room-layout.spec.ts` 4 个用例 / 451 行；`ci.yml` 在 PR 与 main 推送时跑 |
| 纯函数覆盖 | `model/` 与 `engine/` 基本齐全：compute、checks、support、floor、levels、snap、clearance、multiSelect、formatBrush、merge/optimizer/diff 都有直接用例 |

**结论一句话：模型层够用，页面层不够，画布层「够一半」，导出层几乎空。**

拆页面/画布时真正会受伤的是「页面会话逻辑」和「画布交互契约」——恰好是测试最薄的两块：
页面有 **2,948 行脚本、144 个函数**，只有 **3 个用例**；画布有 **2,389 行脚本、10 种拖拽状态、29 个 emit**，
只有选择、框选、整组拖动、中心拖动被覆盖。

### A.2 现有测试对重构的三处「反作用」

拆分前必须先处理，否则不是「测试保护重构」，而是「测试阻碍重构」：

1. **`canvasScaleGuard.spec.ts` 是源码扫描守卫**：硬编码 `RoomCanvas.vue` + `DimensionShape.vue` 两个文件，
   还断言 `RoomCanvas.vue` 里 `non-scaling-stroke` 出现次数 **> 25**。
   批次 4 一拆图层，这条必挂——应先把 `CANVAS_FILES` 改成 `canvas/**/*.vue` 的 glob，
   计数断言改成「所有画布文件合计」，否则拆分当天会误判为回归。
2. **DOM 测试直接绑契约**：`mount(RoomLayoutPage)` + `findComponent(RoomCanvas)` + `$emit('select', …)`；
   画布测试直接摆 25 个 props。批次 4 若把 props 收成 `layers` 对象，测试必须同步改——
   这类改动是预期的，但要在批次内一次改完，不能留半套。
3. **页面测试按文案/类名断言**（`.stage-actions`、`.selection-card`、`已选 2 项`）。
   这是当前唯一能锁页面行为的手段；批次 3 拆面板时必须保持 class 与文案不变，否则会制造无意义红灯。

### A.3 必须补的最小护栏（按批次，不追求覆盖率数字）

#### 批次 1（命名/死代码）：**0 条新测试，但别顺手删覆盖**

- 类型检查 + 261 个用例足够兜底改名与搬迁。
- 唯一注意：删 `roomLayout.spec.ts`（旧 generator 链）之前，把仍有效的
  `rectInsideRoom` / `rectsOverlap` 口径并进 `geom.spec.ts`，否则等于悄悄降覆盖。
- 建议加 2 条**架构守卫**（照抄 `canvasScaleGuard` 的源码扫描思路，成本 1 小时）：
  - `model/**` 不得 `import '../engine/'`（现在 `model/clearance.ts` 就是反例）；
  - 禁止根目录再出现 `types.ts` / `geometry.ts` 这类与 `model/` 重名的入口文件。

#### 批次 2/3（页面 → composables / 面板）：**补 8–10 条页面级用例**（最高优先级）

按「一旦拆错、e2e 也未必发现」排序：

| # | 测试对象 | 关键断言 |
|---|---|---|
| P1 | 步骤记忆 | localStorage `dls.room_layout.step.v1 = 'floor'` → 挂载后 `.floor-card` 可见；切步骤会写回 |
| P2 | 模式与 dirty | 手动模式下编辑房间 → 出现「有未应用的修改」；点「生成本步」后 banner 消失、`through` 前进 |
| P3 | 键盘工具键 | `v/s/h/m/w/g/c/d/n/t/r/b/p/a` 逐个切工具；焦点在 `input` 时不切；Esc 退出格式刷 |
| P4 | 方向键微调 | 1 / Alt=10 / Shift=100 mm；连续两次 1s 内只产生**一条**撤销记录 |
| P5 | 删除语义 | 自动机柜删除后变 keepout 占位；多选删除只压一条撤销；门窗不进撤销的坐标分支 |
| P6 | 实体映射 | seed row/tray/pipe/stair/opening/column/keepout 各选中一次，右栏标题与类型正确 |
| P7 | 属性面板 | 行带标签、铜管液管径、门窗开向/合页、楼梯起止层：改一次 → 文档与 `scene` 同步 |
| P8 | 导入 | 合法 JSON → 文档替换且调用 `fit()`；非法 JSON → toast 且原文档不变 |
| P9 | 导出 | mock `downloadBlob`：报告/Markdown、清单 CSV 的文件名与关键表头 |
| P10 | 校核徽章 | 改阈值后 900ms 防抖只触发一次徽章更新（fake timers） |

写法建议：`mount(RoomLayoutPage)` 前 seed `localStorage` 文档（已有 `pageMultiSelect` 的先例），
断言尽量走「文本 + 输入框值」，少用 DOM 结构层级——批次 3 拆面板时不会全红。

#### 批次 4（画布拆分）：**补 5–6 条交互契约用例 + 改 1 条守卫**

| # | 测试对象 | 关键断言 |
|---|---|---|
| C1 | 画墙 | pointerdown/move/up ×4 + 回起点 → `commit-outline` 收到 4 点，点序正确 |
| C2 | 门窗拖宽 | 沿墙 press-drag → `place-opening` 的 `width` 与墙段内夹紧正确 |
| C3 | 走线架 | 连续点击 + Enter → `commit-tray` 折点；Esc 清空 |
| C4 | 绘制期键盘 | 数字/Backspace/Enter 触发「直接距离输入」；Delete → `delete-selection` |
| C5 | 吸附与正交 | 关闭吸附时坐标不被改写；正交开启时第二个点落在轴向 |
| C6 | 缩放/平移 | wheel 缩放锚点世界坐标不变；pan 改 viewBox（可复用 `editingUx` 的 `anchoredPan` 思路） |
| G1 | 虚线守卫 | `canvasScaleGuard` 改为扫描 `canvas/**/*.vue`，计数断言改为合计 |

C1–C5 用 `mount(RoomCanvas)` + `dispatchEvent`（沿用 `multiSelectDom` 的 pointer 派发与 `getBoundingClientRect` 桩），
不启动浏览器。

#### 批次 5（导出/指标收敛）：**补 3 条**

| # | 测试对象 | 关键断言 |
|---|---|---|
| E1 | SVG 黄金样本 | 固定 doc + 固定日期 → `sceneToSvg` 快照；层 id 顺序（room → floor → … → stairs）锁定 |
| E2 | 设备色全覆盖 | 遍历 `EquipmentKind`，每种都有专属 fill，不落 `#e5e7eb` 兜底（现有导出已经漏了 3 种） |
| E3 | 指标一致性 | 同一 doc：`compute(doc).metrics` 与 `mergeScenes(..., through=all)` 的 metrics **深相等**；统一实现后继续留作回归 |

### A.4 不要做的事

- **不要为 6,000 行页面写快照测试**：拆一次全红，维护成本高于收益；用文本断言锁行为。
- **不要把 e2e 当每次提交的护栏**：4 条用例虽宽但慢且依赖坐标/CSS；放在批次边界跑一次即可。
- **不要做像素截图对比**：跨平台字体渲染差异会让 CI 常红；现有 `page.screenshot` 只当人工产物。
- **不要为了覆盖率补测内部函数**：`formatLength`、`pointsAttr` 这类一行工具没有行为价值，
  合并成公共函数后用 E1 黄金样本间接覆盖即可。

### A.5 工作量与顺序

| 时点 | 补测内容 | 预估 |
|---|---|---|
| 批次 1 后 | 2 条架构守卫 | 1h |
| 批次 2 前 | P1–P10（页面行为） | 0.5–1d |
| 批次 3 中 | 面板断言并入 P6/P7，不新增文件 | 0 |
| 批次 4 前 | C1–C6 + 改 `canvasScaleGuard` | 1d |
| 批次 5 前 | E1–E3 | 0.5d |

合计约 **2–2.5 天**，插在对应批次之前。若只想先动批次 1，**现在就可以开工**，不需要补测。

