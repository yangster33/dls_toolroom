# 2026-11-21 · 工具 27「图框图签生成」重构与测试补强计划

> 状态：**已确认范围（2026-11-21）：删除绝对坐标模式、Schema 仅保留 JSON、DXF 只做单向导出**；计划待实施（本文件不含任何代码改动）
> 范围：`src/tools/sheet_template/**`、`e2e/sheet-template.spec.ts`、`public/docs/sheet_template/*`、本目录 `plan/`
> 硬约束（用户唯一额外要求）：**每个生产文件有效行数 < 500**，便于 LLM 按域局部阅读
> 不改：`schemaVersion: 2` 数据模型与 JSON 字段语义、DXF 输出格式（**DXF 仅单向导出，不做导入**）、路由 `/tools/sheet_template`、e2e 锚点（class / role / `#sheet-group-*`）、localStorage 键名
> 沿用先例：`plan/2026-11-20-tool28-under-500-lines-plan.md` 的「有效行」口径与批次门禁

## 0. 已确认决策

| # | 决策 | 落地口径 |
|---|---|---|
| D1 | **删除「绝对坐标模式」编辑器**（原选项 A） | 删页面空态/文案/吸附控件、`SheetCanvas` 拖动与手柄、`onCanvasUpdateCell/nudge`、绝对坐标单元格 CRUD、`snapEnabled/snapStep`；`onBeginEdit/onEndEdit` 保留给网格拖列宽行高；保留模型字段 `layoutMode/cells`、`gridFromAbsolute`、`migrateToGrid`（JSON 兼容 + 测试用）；画布退化为「只读渲染 + 悬停 + 点选」 |
| D2 | **Schema 只有 JSON 一份** | `schema/sheetTemplate.schema.json` 为唯一真源；删除 `sheetTemplateSchema.ts` 与 `docs/assets/` 的 v1 副本；消费方直接 import JSON，禁止再手写第二份 |
| D3 | **DXF 只做单向导出** | 不新增 DXF 导入/回流；`sheetDxf.ts` 只保留 `sheetToDxf` / `sheetToDxfMulti` 两个出口，拆分时也不扩展能力 |
| D4 | 每个生产文件有效行 **< 500** | 硬上限 500，目标 150–450，最小 60（`useSheetStatus` 40 与 `presets/minimal` 55 为明确豁免） |
| D5 | 本文件只写计划 | 实施按 §8 批次另起提交，一批一提交 |
| D6 | **本模块不引入 zod**（2026-11-22 确认） | 继续「JSON 单源 + ajv 懒加载」；zod 目前只是 `puppeteer-core → chromium-bidi` 的**未声明传递依赖**（v3.25.76，无 `z.toJSONSchema()`），禁止直接 import；触发条件与切换路径见 §5.6.1 |

## 1. 一页结论

| # | 结论 | 证据 |
|---|---|---|
| A | 模块共 14 个生产文件 / **7,877 有效行**，其中 **6 个超过 500**（`sheetTemplate.ts` 2345、`SheetTemplatePage.vue` 1162、`useSheetEditor.ts` 854、`SheetTemplatePage.css` 851、`TitleBlockGridEditor.vue` 849、`SheetCanvas.vue` 591） | §2.1 |
| B | 页面 1162 行里**只有 21 行是页面自己的状态**，927 行是 9 张检查器卡的扁平堆叠 + 8 个各约 20 行的重复分组头；`useSheetEditor` 返回 **108 个扁平成员**被一次解构 120 行 | §3.1、§3.2 |
| C | `sheetTemplate.ts` 是「类型 + 纯函数 + **777 行预设字面量** + **641 行单体布局函数** + 校验」五合一，`buildSheetLayout` 内 4 段边框循环、4 段文字分支几乎逐字重复 | §2.2 |
| D | 布局排版规则**存在两份且已分叉**：`TitleBlockGridEditor.vue` 自算 `inline`/标签缩放，漏了 `labelAlign/valueAlign/showLabel` → 表格与图纸预览在分列对齐/隐藏标签场景会不一致 | §3.4 |
| E | 6 类死代码/死路径：`templateKinds`、`hasUserText`、`gridColumnLabel`（列名 3 份）、`SheetCanvas` 的 `cropToTitleBlock/hideTooltip/pinned`、空函数 `onTablePointerDown`、**整个「绝对坐标模式」编辑分支在 UI 上不可达 → 已确认删除（D1）** | §3.6、§5.4 |
| F | 测试只有 41 用例 / 127 断言，全是纯函数；`useSheetEditor`/`useSheetGrid`/`useSheetExport`/三个 Vue（合计 4,139 行）**零单测**；E2E 8 条只做冒烟，导入、单图 DXF、撤销、行列增删、草稿恢复全未覆盖 | §7.1 |

## 2. 度量基线

### 2.1 有效行算法与现状

有效行 = 非空、非 `//`、`/* */`、`*`、`<!-- -->` 注释行；`<template>/<script>/<style>` 全部计入；`__tests__` 与快照不计（算法与 `src/tools/room_layout/__tests__/maxLines.spec.ts:31-54` 一致，脚本实测，非估算）。

| 文件 | 有效行 | 构成 | 判定 |
|---|---:|---|---|
| `sheetTemplate.ts` | **2345** | 物理行段：类型/常量 1-322、幅面边距 324-368、网格模型 370-744、**预设数据 746-1524**、模板工厂 1526-1616、**布局引擎 1618-2298**、文字度量 2300-2335、校验 2337-2477、序列化 2479-2499 | ✗ 4.7 倍 |
| `SheetTemplatePage.vue` | **1162** | template 927 / script 234 / style 1 | ✗ |
| `useSheetEditor.ts` | **854** | 状态 21 / computed 89 / 命令 300 / 持久化 101 / 键盘 36 / 返回面 100 | ✗ |
| `SheetTemplatePage.css` | **851** | 无注释、132 个顶层块、约 146 条选择器、563 条声明 | ✗ |
| `TitleBlockGridEditor.vue` | **849** | template 174 / script 424 / style 251 | ✗ |
| `SheetCanvas.vue` | **591** | template 249 / script 243 / style 99 | ✗ |
| `useSheetGrid.ts` | 386 | 19 个方法 | ✓（后续拆） |
| `useSheetExport.ts` | 297 | 编排 + 批量 + 导入 | ✓ |
| `sheetTemplateSchema.ts` | 212 | 手写 Draft 2020-12 schema | ✓（**D2：删除**） |
| `sheetDxf.ts` | 180 | 单图/批量两条写出循环 | ✓ |
| `sheetView.ts` | 90 | 视图树与纯函数 | ✓ |
| `sheetCellContent.ts` / `sheetTemplateUi.ts` / `useSheetStatus.ts` | 22 / 22 / 16 | 叶子 | ✓（偏小） |
| `sheetTemplate.schema.json`（数据，非代码） | 450 | 与 `.ts` 逐叶子相同的副本；D2 后成为**唯一真源**，`.ts` 删除 | — |

测试：`sheetTemplate.spec.ts` 437 行 / 35 it / 114 expect；`sheetCellContent.spec.ts` 49 行 / 6 it / 13 expect。E2E：`e2e/sheet-template.spec.ts` 8 test / 76 expect。**注意**：`e2e/title-block.spec.ts` 测的是全站页脚图签组件 `SheetTitleBlock.vue`，不是本工具内部，排期时不要重复计入。

### 2.2 依赖与外部契约

- 外部入口仅 3 处：`src/tools/toolData.ts:275`（工具注册）、`src/tools/toolTaxonomy.ts:126`（分类）、`src/views/layouts/ToolDetailView.vue:65-77`（`import.meta.glob('@/tools/*/*Page.vue')`，目录名即 toolId）。
- `src/features/*`、`src/tools/shared`、`src/views/*` **均未 import 本模块任何文件**；可安全内部重命名。
- 页面 → `useSheetEditor` → `useSheetGrid`/`useSheetExport` → `sheetTemplate` + `sheetDxf`；`SheetCanvas`/`TitleBlockGridEditor` 只被页面使用。
- 必须保留的对外契约见 §10.2（e2e 与路由锚点）。

## 3. 结构问题（按影响排序）

### 3.1 页面是「模板墙」，不是逻辑复杂

- template 1-948 行（927 有效行）＝页头 35 + 提示 17 + 工作台 863；工作台 = 画布列 136 + 检查器 725。
- 检查器 9 张卡：单元格 149、图幅 56、边距/图框 94、分区字高 75、图签字高 72、图签 86、显示 51、校验 22、导出 111。
- **8 个分组头（`SheetTemplatePage.vue:210-229` 等）各约 20 行，只有标题/`groupOpen` 键/`aria-controls` 不同，合计约 160 行纯样板。**
- **两段字高卡（`534-586` 与 `610-659`）逐句同构**，仅 `fontRows` / `zoneFontRows` 与推荐处理器不同，约 55 行重复。
- script 234 行里 143 行是 import + 从 composable 一次解构（`991-1112`，120 个名字）；真正属于页面的只有分组开合 10 行与画布滚轮/平移手势 85 行。

### 3.2 `useSheetEditor` 是 7 类职责的聚合根

职责段：状态 53-76、computed 77-167、历史 180-198、选中 200-214、单元格样式 216-295、纸张/边距/字高 296-415、画布事务/撤销/重置/草稿 417-494、微调 496-508、视图开关 510-553、网格装配 555-564、绝对坐标 CRUD 566-629、视口 631-670、导出装配 672-682、键盘 684-719、持久化 721-829、返回面 831-930。

三个直接后果：

1. **`return { ..., ...grid, ...exporter }`（928-929）扁平合并 36 个方法**，键名冲突会静默覆盖，无编译期保护。
2. 页面解构 120 行 → 任何新增能力都往这面墙上再贴一块。
3. **撤销覆盖不一致**（见 §3.5）：同类操作有的进历史、有的不进。

### 3.3 `sheetTemplate.ts` 五合一且排版重复

| 段 | 行号 | 有效行 | 问题 |
|---|---|---:|---|
| 类型 + 常量 | 13-304 | 292 | 模型类型与布局类型混放；`PAPER_SIZES`/`FONT_SIZE_TABLE` 等 4 份幅面清单之一 |
| 幅面/边距/字高 | 324-368 | 45 | 干净，可原样搬 |
| 网格模型 | 370-744 | 375 | 转换/增删/合并/归一化混在一个文件 |
| **预设字面量** | 746-1524 | **777** | 一个单元格 13 行，`gb` 490 行、`simple` 200 行、`minimal` 73 行 |
| 模板工厂 | 1526-1616 | 91 | `createTemplate` 内三联 if + 内联字面量类型 |
| **布局引擎** | 1618-2298 | **641** | 纸张边框 4 段、图框 4 段、图签边框 4 段、单元格边框 4 段各写一遍；文字 4 分支各 12-20 行 |
| 文字度量/换行 | 2300-2335 | 36 | 干净 |
| 校验 | 2337-2477 | 141 | 网格规则与单元格规则混排；网格模式下同一超界/重叠会报两条（`2367-2413` 与 `2435-2455` 都跑一遍） |
| 序列化 | 2479-2499 | 30 | `cloneTemplate` 用 `JSON.parse(JSON.stringify())`；`stableStringify` 手写 |

### 3.4 排版规则两份且已分叉（最高优先级的功能性重构）

`TitleBlockGridEditor.vue:382-421` 的 `cellTypography` 复刻了 `sheetTemplate.ts:2113-2151` 的标签缩放与 `inline` 判定：

| 规则 | 布局引擎 | 表格编辑器 | 后果 |
|---|---|---|---|
| 标签字宽收缩 `max(1.8, base*(w-3)/labelWidth)` | 2137-2140 | 396-398 | 一致 |
| `inline` 四条件 | 2147-2151 | 405-410 | 一致 |
| `labelAlign/valueAlign` | 2120-2121 | **缺** | 分列对齐时表格与出图不一致 |
| `showLabel` | 2122 | **缺** | 隐藏标签时表格仍显示 |
| `textScale`（图签被图框裁切时） | 2116/2135 | 不适用 | **有意差异**：表格按 180×56 的 1:1 显示，预览按图框裁切缩放；拆完后在 README 注明，不做「统一」 |
| 字号/加粗覆盖 | 2116-2117 | 386/404 | 一致 |

结论：**必须先让表格调用同一份排版函数再拆文件**，否则拆完两份逻辑更难对齐。

### 3.5 写 `doc` 的路径不统一 → 撤销破洞

`mutate()`（`useSheetEditor.ts:184-189`）是唯一入历史的事务，但以下写 `doc` 的路径**绕过它**：

| 路径 | 位置 | 结果 |
|---|---|---|
| 检查器里改单元格文字 | `useSheetEditor.ts:226-231` | 不可撤销；而网格里同类操作用 `mutate`（`useSheetGrid.ts:201-211`）可撤销 |
| 切换单元格字体 | `useSheetEditor.ts:216-224` | 不可撤销、不同步 `cells` 镜像 |
| 恢复草稿 | `useSheetEditor.ts:471-483` | 不可撤销，历史栈仍是旧文档 |
| 检查器 17 处 `v-model` 直写边距/图签宽高 | `SheetTemplatePage.vue:444,452,457,465,469,474,499,503,547,721,730,739` 等 | 页头「撤销」对它们无效 |
| 拖拽列宽行高 | `useSheetGrid.ts:242-252` | 每次 pointermove 改 `track.size`，`titleBlock.cells` 镜像滞后到下一次任意 sync |
| 合并失败 / 目标格不存在 | `useSheetGrid.ts:213-225`、`204-210` | 先 `mutate` 再 `return` → 历史里多一条空记录 |
| 改图签宽高 | `SheetTemplatePage.vue:721-735` | 网格轨道不重算，立刻触发「网格列宽合计与图签宽度不一致」警告，修复入口在另一张卡 |

### 3.6 状态双源 / 死代码 / 死路径

| 类别 | 对象 | 证据 | 处置 |
|---|---|---|---|
| 双源 | 网格显示：`showGrid` / `groups.grid` / `groups.tooltip` | `sheetView.ts:18-20,58-59`；`useSheetEditor.ts:510-544`；工具条 `v-model="viewState.showGrid"`（`SheetTemplatePage.vue:90`）→ 取消勾选后「全显」会把它重新打开 | 收敛为 `groups` 单一真值 + computed |
| 双源 | 选中：`selectedCellId`/`selectedCellIds`/`selectedCell`/`selectedGridCell`/`editCell`/`selectedCells` | `useSheetEditor.ts:59-60,95-118` | 保留「id + 派生态」，删 `selectedGridCell`/`editCell` 的重复查询 |
| 双源 | 选区真相三分裂：表格 `selection`、`props.selectedCellId`、`selectedCellIds` | `TitleBlockGridEditor.vue:222,281-297` | 由 `useGridSelection` 单点持有 |
| 死代码 | `templateKinds` | `sheetTemplateUi.ts:20`，0 引用 | 删 |
| 死代码 | `hasUserText` | `sheetCellContent.ts:17`，仅测试引用 | 删（同步改测试） |
| 死代码 | `gridColumnLabel` | `useSheetGrid.ts:368-377`，0 引用；列名另有 `useSheetEditor.ts:169-178` 与 `TitleBlockGridEditor.vue:303` | 三份收敛为 `cellKit.columnName` |
| 死代码 | `SheetCanvas` 的 `cropToTitleBlock` / `hideTooltip` props、`pinned`、`HoverState.semanticId/layer` | `SheetCanvas.vue:283-284,322,344,394-408`；全仓无调用方 | 删（`pinned` 只被置 false） |
| 死代码 | 空函数 `onTablePointerDown` | `TitleBlockGridEditor.vue:592-594`，绑在 88 行 | 删 |
| 死路径 | **绝对坐标模式编辑**：`isGridMode` 恒真（所有预设 `layoutMode:'grid'`，导入/草稿/转换都先 `migrateToGrid`） | `sheetTemplate.ts:1570`；`useSheetEditor.ts:475,730`；`useSheetExport.ts:294`；只有单测手工构造 absolute（`spec:167,182`） | **已确认删除**（D1，§5.4） |
| 死功能 | 拖动吸附：`snapEnabled` 复选 `:disabled="isGridMode"` 恒禁用，`snapStep` 恒 0.1，网格预览 `readonly` 不响应拖动 | `SheetTemplatePage.vue:102,177,179`；`SheetCanvas.vue:469-472` | **随 D1 一并删除** |
| 死资产 | `src/tools/sheet_template/sheetTemplate.schema.json` 无代码引用；`docs/assets/sheet-template.schema.json` + sample 仍是 **v1**（`const:1`、`values`、`customFields`） | 全仓 grep | D2：前者移入 `schema/` 并成为运行时唯一导入源；后者删除 |
| 过度导出 | `PaperSpec/FontSizeSet/FrameSpec/...`、`PAPER_SIZES/FONT_SIZE_TABLE/TEXT_HEIGHT_SERIES`、`BATCH_PAPER_ORDER`、`gridToAbsoluteCells` 等仅内部使用 | 全仓 grep | 去掉 `export`，不改语义 |

### 3.7 命名空间问题

| 词 | 冲突含义 | 处置 |
|---|---|---|
| `grid` | `TitleBlockGrid` 类型 / `layoutMode:'grid'` 模式 / 视图组 id `'grid'`（编辑网格）/ 画布 10mm 背景网格 | 仅改 TS 类型与局部变量名（`TitleGrid`、`paperGridLines`）；**JSON 字段 `titleBlock.grid` 不变** |
| `frame` | `FrameSpec`（线宽）/ `SheetLayout.frame`（矩形）/ 视图 scope `'frame'` / `theme.frame`（色） | 保留字段名（JSON 契约），代码内别名 `frameRect` |
| `sheet` | 页面 / `SheetDocument` / `SheetLayout` / `SheetCanvas` / `useSheetGrid`（其实是图签网格） | 文档里明确「sheet=图纸，title=图签」 |
| 列名函数 | `gridColumnName` / `gridColumnLabel` / `columnLabel` | 统一 `columnName` |
| 事务 | `mutate` / `withGrid` / `applyToSelected` / 手写同构体 | 统一为 `history.transact()` |
| 字面量 | `'grid'` / `'preview'` 联合 4 处；`'gb'` / `'simple'` / `'minimal'` 联合 4 处 | 导出 `CenterTab`、复用 `TemplatePresetKind` |
| 类型别名 | `BatchPaperSize = Exclude<PaperSize,'custom'>`、`BatchOrientation = Orientation` | 复用 `PaperSize` 排除式，删纯别名 |
| 常量散落 | 历史 60 / 缩放 0.2-3 / flash 2400 / 防抖 250 / DXF 0.6875 / 图层名 6 个 | 收进各域常量模块 |

## 4. 目标结构

### 4.1 目录树（预算为上限，非实测；总预计 7,600–8,200 行，已扣除 D1 删除量）

```text
src/tools/sheet_template/
  SheetTemplatePage.vue                  ≤150   # 路由 facade：装配会话 + provide + 骨架
  SheetCanvas.vue                        ≤330   # 画布入口（只读渲染 + 悬停 + 点选；保留文件名与 5 层 SVG 顺序）
  TitleBlockGridEditor.vue               ≤90    # 网格编辑器入口（2 props / 18 emits 契约不变；D1 不影响它）

  page/
    SheetPageHeader.vue                  ≤90    # 页头 + 国标提示 + 草稿恢复条
    CanvasStage.vue                      ≤130   # tab、视图互斥、底栏徽章
    CanvasToolbar.vue                    ≤80    # 网格/缩放/适应/聚焦（吸附控件随 D1 删除）
    InspectorPanel.vue                   ≤100   # 右栏容器 + 作用域说明 + 校验卡
    sheetPageContext.ts                  ≤70    # 注入键与窄 API 类型（先例 page/context.ts）
    sections/PanelSection.vue            ≤70    # 卡片壳：标题/折叠/aria/id
    sections/CellSection.vue             ≤170   # 单元格属性（含多选）
    sections/PaperSection.vue            ≤70    # 图幅 + 方向
    sections/MarginSection.vue           ≤110   # 边距 / 图框 / 装订边
    sections/FontRowsSection.vue         ≤140   # 参数化字高卡（合并原两卡）
    sections/TitleBlockSection.vue       ≤100   # 图签预设 / 尺寸 / 位置
    sections/ViewSection.vue             ≤70    # 元素级显示树
    sections/ExportSection.vue           ≤130   # 导入 / JSON / DXF / 批量矩阵
    composables/useCanvasViewport.ts     ≤100   # 滚轮锚点缩放 + 左键平移

  editor/
    useSheetEditor.ts                    ≤260   # facade：组装 9 个域 composable
    useSheetHistory.ts                   ≤110   # snapshot/transact/undo/redo/60 上限
    useSheetSelection.ts                 ≤110   # 选中 id + 派生态（nudge 随 D1 删除）
    useSheetCellEdit.ts                  ≤170   # 内容 + 6 个样式 setter（统一走历史）
    useSheetPaper.ts                     ≤160   # 幅面/方向/装订/边距/推荐字高/预设切换
    useSheetView.ts                      ≤110   # viewState 单真值 + 7 个开关
    useSheetViewport.ts                  ≤110   # zoom/fit/聚焦（唯一持 DOM ref；吸附随 D1 删除）
    useSheetKeyboard.ts                  ≤80    # keydown 注册/注销，动作回调注入
    useSheetPersistence.ts               ≤170   # 4 个 storage key + 3 个防抖写 + 草稿
    useSheetValidation.ts                ≤70    # issues + 拖拽期去抖
    useSheetStatus.ts                    ≤40    # 落地原文件（叶，例外 <60）

  grid/
    useSheetGrid.ts                      ≤240   # 行列结构命令（API 名不变）
    useSheetGridCells.ts                 ≤120   # 网格单元格 CRUD（绝对坐标版随 D1 删除）
    gridFactory.ts                       ≤90    # 默认单元格/空位/占用判定（纯函数）
    gridActions.ts                       ≤60    # 18 个动作注入接口（避免 emit 二次转发）
    components/GridToolbar.vue           ≤150
    components/GridTable.vue             ≤190
    composables/useGridSelection.ts      ≤120
    composables/useGridResize.ts         ≤70

  canvas/
    CanvasTooltip.vue                    ≤80
    composables/useSheetHover.ts         ≤100   # 悬停延时/隐藏/关闭（pinned 残骸删除，不重建）

  export/
    useSheetExport.ts                    ≤150   # exportJson / exportDxf 编排
    useSheetExportBatch.ts               ≤150   # 批量矩阵 + 单 DXF/ZIP
    useSheetImport.ts                    ≤110   # 文件选择 + 三条分支
    sheetSchemaValidator.ts              ≤80    # ajv 懒加载单例（脱离 Vue 可测）
    sheetDownload.ts                     ≤80    # 文件名归一（修 `/`）+ 文本下载

  dxf/
    sheetDxf.ts                          ≤110   # sheetToDxf / sheetToDxfMulti 包装
    dxfWriter.ts                         ≤160   # 单图/批量共用一条写出路径
    dxfStyle.ts                          ≤90    # aciColor / 字高比 / 图层与样式映射

  model/
    types/model.ts                       ≤200
    types/layout.ts                      ≤80
    paper.ts                             ≤110
    grid/gridModel.ts                    ≤180   # 轨道/绝对↔网格/合并矩形
    grid/gridOps.ts                      ≤190   # 行列增删 / 合并 / 拆分
    grid/gridSizing.ts                   ≤120   # 归一化 / 等宽等高 / 自适应
    grid/index.ts                        ≤50
    presets/gb.ts                        ≤430   # 预设数据（默认值工厂压缩）
    presets/simple.ts                    ≤110
    presets/minimal.ts                   ≤55
    presets/textStyles.ts                ≤40
    presets/index.ts                     ≤120   # createTemplate / createDefaultDocument / matchTemplateKind
    layout/entities.ts                   ≤90    # 线/文字/矩形边框工厂
    layout/frame.ts                      ≤210   # 纸张边界 / 图框 / 对中 / 分区
    layout/titleBlock.ts                 ≤240   # 图签外框 / 单元格 / 文字排版
    layout/text.ts                       ≤130   # measureTextWidth / wrapText / 标签自适应
    layout/index.ts                      ≤80    # buildSheetLayout 组装
    validate/index.ts                    ≤100   # 边距/图框/图签 + 汇总
    validate/cells.ts                    ≤110
    validate/grid.ts                     ≤100
    serialize.ts                         ≤70

  catalog.ts                             ≤80    # paperSizes（由 PAPER_SIZES 派生）/ 字体预设 / 对齐 / 批量顺序
  cellKit.ts                             ≤90    # cellText/preset/setCellText/columnName/默认格
  sheetView.ts                           ≤100

  schema/sheetTemplate.schema.json       （数据，唯一真源）

  styles/
    sheet-page.css                       ≤230   # 页面骨架 + 响应式
    sheet-controls.css                   ≤220   # segmented / field / check / panel-head / mini-btn
    sheet-canvas.css                     ≤300   # 画布列 / 工具条 / 底栏 / 徽章
    sheet-inspector.css                  ≤130   # 导出 / 批量 / 单元格表单
```

预计 **约 75 个文件（含 4 个 css 与 1 份 schema），最大 ≤430，平均约 110 行**；`sheetTemplate.ts` 消失（过渡期保留 ≤60 行 re-export shim，B9 删除）。

### 4.2 依赖方向（单向，禁止回环）

```text
SheetTemplatePage.vue
  → page/**（组件 + sheetPageContext）
      → editor/**  → model/**、catalog、cellKit、sheetView
                    → export/** → dxf/**
      → grid/**    → model/**
  → SheetCanvas.vue → canvas/** → model/**
```

- 同级 composable 不互相 import，共享状态一律走显式 options 接口。
- `model/**` 不得 import `vue`（保持纯函数，可脱离组件单测）。
- `export/**` 与 `dxf/**` 不得 import `editor/**`（反向依赖）。

### 4.3 明确不做（避免为拆而拆）

| 不做 | 理由 |
|---|---|
| 画布拆 5 个图层组件 | 5 层共享同一批 `visibleLines/visibleTexts` 与 30 个 `data-*`，拆开要么重复声明 6 个属性 ×5，要么新增 60 行传参层；D1 后 `SheetCanvas.vue` ≤330 已达标 |
| 网格编辑器拆「排版组件」 | 唯一消费者是 `GridTable`，拆出即传参层；改为调用 `model/layout/text.ts` 的同一份函数 |
| 每张小卡再拆子卡 | `PaperSection` 70、`ViewSection` 70 已在碎片化边缘 |
| 建大 barrel | 除 `model/grid/index.ts`（≤50）、`presets/index.ts` 外不建索引文件；直接按路径 import |
| 引入 Pinia / 新状态库 | 现有 provide/inject + composable 足够，先例 `room_layout/page/session.ts` |

## 5. 抽取、命名与死代码处置

### 5.1 公共部分抽取（10 项，含所在源码位置）

| # | 抽取物 | 现状份数 | 收敛为 | 影响 |
|---|---|---:|---|---|
| 1 | 矩形四边框线段 | 4（纸张 1696-1743、图框 1747-1798、图签 2000-2051、单元格 2060-2111） | `layout/entities.ts: rectBorder(rect, style, idPrefix)` | 约 −90 行 |
| 2 | 布局文字实体 | 4 分支 × 12-20 行（2152-2265） | `layout/entities.ts: pushText(...)` | 约 −40 行 |
| 3 | 单元格文字/排版（`inline`/标签缩放/对齐） | 2（`sheetTemplate.ts:2113-2151`、`TitleBlockGridEditor.vue:382-421`） | `model/layout/text.ts: resolveCellTypography(cell, ctx)` | **修分叉**，表格与 SVG 同源 |
| 4 | 列名 A→Z | 3 | `cellKit.ts: columnName(index)` | 删 2 份 |
| 5 | 读格文字 / 写回 label-text 策略 | 3 / 2 | `cellKit.ts` | 删 3 份 |
| 6 | 默认单元格字面量 | 4 | `grid/gridFactory.ts: createTitleGridCell` | 删 3 份 |
| 7 | 空位/占用判定 | 5 | `grid/gridFactory.ts: findFreeSlot / isSlotOccupied` | 删 4 份 |
| 8 | 文件名归一 + 文本下载 | 4 处 `downloadBlob` + 2 套文件名 | `export/sheetDownload.ts` | 修 `A3+1/2` 的 `/` |
| 9 | ajv 校验器 | 2（`useSheetExport.ts:61-67`、测试内联） | `export/sheetSchemaValidator.ts` | 可单测 |
| 10 | 直接改 `doc` 的事务 | 3（`mutate`/`withGrid`/手写） | `editor/useSheetHistory.ts: transact()` | 撤销一致 |

### 5.2 命名与类型收口

- 新增 `type CenterTab = 'grid' | 'preview'`（4 处字面量）、`type ViewGroupId = 'frame' | 'titleBlock' | 'aux'`；`setBindingEdge(edge: BindingEdge)` 用回模型类型。
- `TemplatePresetKind` 复用进 `createTemplate/createDefaultDocument/setTemplateKind`，删 `templateKinds` 常量与内联字面量类型。
- `TemplatePresetKind` → presets 数据键；`matchTemplateKind` 移到 `presets/index.ts` 并保留 `stableStringify`。
- 词汇表写进模块 `README.md`（新增，≤120 行）：`sheet`=图纸、`titleBlock`=图签、`titleGrid`=图签行列网格、`frame`=图框、`paper`=纸张、`view`=元素显示开关。

### 5.3 死代码处置表（逐条可勾）

| 动作 | 对象 | 位置 | 备注 |
|---|---|---|---|
| 删 | `templateKinds` | `sheetTemplateUi.ts:20` | 0 引用 |
| 删 | `hasUserText` | `sheetCellContent.ts:17` | 同步 `__tests__/sheetCellContent.spec.ts:5,20-21` |
| 删 | `gridColumnLabel` | `useSheetGrid.ts:368-377` | 并 `useSheetEditor.ts:169-178`、`TitleBlockGridEditor.vue:303` |
| 删 | `onTablePointerDown` | `TitleBlockGridEditor.vue:592-594` | 连模板 88 行绑定 |
| 删 | `cropToTitleBlock` / `hideTooltip` props | `SheetCanvas.vue:283-284` | 连 `322-326`、`388` 分支 |
| 删 | `pinned` 及其判断 | `SheetCanvas.vue:304,344,394-408,417` | 恒 false |
| 删 | `HoverState.semanticId/layer` | `SheetCanvas.vue:296,300,395` | 只写不读 |
| 删 | 二次 `schemaVersion` 判断 | `useSheetExport.ts:288-292` | 前一条已拦截 |
| 删 | `sheetTemplateSchema.ts` | 216 行 | 唯一真源改为 JSON（**D2**，B9） |
| 删 | `docs/assets/sheet-template.schema.json`、`-sample.json` | v1 过期副本 | **删除，不重生成**（D2），同步改文档路径 |
| 收敛 | 默认导出/仅内部使用的 `export` | `PAPER_SIZES`、`FONT_SIZE_TABLE`、`TEXT_HEIGHT_SERIES`、`gridToAbsoluteCells`、9 个类型 | 去 `export` |
| 修 | `addGridCell` id 无随机后缀 | `useSheetGrid.ts:315` | 与 `createGridCellAt:119` 统一 |
| 修 | `exportJson`/`exportDxf` 文件名含 `/` | `useSheetExport.ts:241,256` | 复用 `batchFileName` 的 `replace` |

### 5.4 删除绝对坐标模式（D1，已确认）

事实：`isGridMode` 在生产恒为 true（三条载入路径都 `migrateToGrid`），下列代码不可达，**全部删除**：

| 位置 | 删除内容 |
|---|---|
| `SheetTemplatePage.vue:80,155-160,192-193,355` | 「绝对坐标模式」提示、「转换为网格」空态与按钮、绝对模式脚本文案、添加格按钮的三元文案 |
| `SheetTemplatePage.vue:89-128` | 吸附复选与步长下拉（`snapEnabled/snapStep`，恒禁用） |
| `SheetCanvas.vue:431-519` | 拖动/缩放手柄、`onPointerMove/onPointerUp`、`drag` 状态、`toMm/snap`；`onCellPointerDown` 简化为「点击选中」（保留 `select-cell`） |
| `useSheetEditor.ts:417-425,496-508` | `onCanvasUpdateCell`、`nudge`（绝对坐标单元格 CRUD 见下行） |
| `useSheetEditor.ts:566-629` | 只删 `addCell/deleteCell/duplicateCell` 里的**绝对坐标 fallback 分支**；三个函数保留为网格命令入口（`grid.addGridCell` / `withGrid` / `grid.duplicateGridCell`），删除它们会连「复制/删除/添加」按钮一起废掉 |
| `useSheetEditor.ts:63-64,684-719` | `snapEnabled/snapStep`；键盘里的方向键分支（网格编辑器自带方向键导航） |
| `useSheetGrid.ts` | 绝对坐标 CRUD 分派分支 |
| `SheetCanvas.vue` props/emits | props 删 `snapStep`、`readonly`、`cropToTitleBlock`、`hideTooltip`；emits 删 `begin-edit`、`end-edit`、`update-cell`（网格编辑器自己的 begin/end 不受影响） |

保留（兼容与测试需要）：模型字段 `titleBlock.layoutMode/cells`、`gridFromAbsolute/mergeCellsByRect`、`migrateToGrid`、导入与草稿路径的迁移调用、`sheetTemplate.spec.ts:167,182` 的 absolute 用例。

删除后的画布职责：`buildSheetLayout` 派生 → 5 层 SVG 渲染 → 悬停提示 → 点选单元格（`select-cell` 保留，预览里点格仍会联动右栏）。`begin-edit/end-edit` 继续留给网格编辑器拖列宽/行高使用，不删。

**连带影响（必须同步改，否则 e2e 会红）**：

- `e2e/sheet-template.spec.ts:227-258` 里的「网格模式禁用吸附」断言要删掉（控件已不存在），只保留滚轮缩放与左键平移；
- `.snap-select`、`.check.disabled` 两个选择器随控件删除（CSS 与受保护类名清单同步更新）；
- 页面平移让位逻辑 `SheetTemplatePage.vue:1153` 一并删除（它只在绝对模式下生效）。

### 5.5 事务与撤销一致性（修缺陷 3.5）

统一规则：**所有写 `doc` 的路径都经 `history.transact()`**，包括检查器 `v-model`。

- 检查器 17 处 `v-model` → 改为 `:value` + `@change="setMargin('left', $event)"` 等命令（`useSheetPaper` 提供），一次输入一条历史。
- 拖拽类（列宽行高、图签网格尺寸手柄）沿用 `begin-edit/end-edit` 事务，`transact` 内保证 `syncCellsFromGrid` 一次。
- 合并失败/目标不存在：**先判定后 `transact`**，不得产生空历史。
- 改图签宽高时自动 `normalizeGrid`（或提示同卡修复），消除自造警告。

### 5.6 Schema 单源：只有 JSON（D2）

- 唯一真源：`schema/sheetTemplate.schema.json`；**删除 `sheetTemplateSchema.ts`**（216 行手写副本），全仓只保留这一份。
- 消费方 `import schema from './schema/sheetTemplate.schema.json' with { type: 'json' }`（`tsconfig` 已开 `resolveJsonModule`；若打包器告警，退回 `?raw` + `JSON.parse`）。
- 补 schema 负例测试（§7.4）；顺手修 TS↔schema 缺口：`bindingEdge` 进 `template.required`、`textStyles` 要求 `title/body/note/label/zone`。
- 同步改现有引用：`useSheetExport.ts:20,65` 与 `__tests__/sheetTemplate.spec.ts:29,404` 改为 import JSON；`docs/assets/sheet-template.schema.json`（v1 过期副本）**删除**，不做第二份；若文档需要可下载的 schema，由构建脚本从唯一真源复制，禁止再手写。同步改 `docs/2026-11-08-sheet-template-tool.md:178,298,393` 的路径说明。

#### 5.6.1 为什么不在本模块引入 zod（D6）

**事实核对（2026-11-22）**：

- `zod` **未在 `package.json` 声明**；`node_modules/zod@3.25.76` 只是 `puppeteer-core@25.1.0 → chromium-bidi → zod` 的传递依赖（devDependencies 子树）。直接 `import { z } from 'zod'` 属未声明依赖，`npm ci` 后可能被嵌套安装而解析失败。
- v3.25 **没有** `z.toJSONSchema()`（v4 才有）；真要生成 JSON Schema，得先显式装 zod v4。
- `ajv` 是懒加载（`useSheetExport.ts:63` `await import('ajv/dist/2020')`），只服务 JSON 导入校验，不进首屏 chunk。
- 团队调研已定调：`docs/2026-11-20-gis-optical-cable-dxf-research.md:585-587` —— 新 GIS 工具上 zod，`sheet_template` 保持 ajv，**两套短期并存、边界写清**；「想统一时再用 `z.toJSONSchema()` 把 sheet_template 切过来」。

**不引入的理由（按权重）**：

1. **契约方向相反**：JSON Schema 是本模块的对外交付物（`$id: dlslab.cn/schemas/sheet-template.schema.json`，供外部工具校验），必须是人可读的真源；引入 zod 会让它变成生成物 —— 只有决定「zod 为源、JSON 为产物」才成立，那等于反转 D2。
2. **收益面小**：zod 只能替代结构校验（212 行）；语义校验 16 条 issue 仍要手写。类型虽可 `z.infer`，但差值只是 `model/types/*` 的约 280 行，且拆分层已把类型集中。
3. **重构期会变成第三种表示**：TS 接口 / JSON / zod 三套并存，漂移面变大，与 D2 初衷冲突。
4. **成本非零**：新增依赖 + 生成脚本 + CI 结构 diff + 公开 schema 形状复核（生成器输出的 `$defs/additionalProperties/anyOf` 与手写版不保证一致，外部消费者可能受影响）。

**触发条件**（满足任一再启动，作为独立计划，不夹带在本重构里）：

- 仓库正式声明 zod 依赖（GIS 工具 M0 落地）；
- 出现第二个需要「运行时解析同一份图签 JSON」的模块；
- 需要「逐字段可读的导入错误」，而 ajv 的 `instancePath + message` 不够用。

**切换路径（届时）**：zod schema 放 `schema/sheetTemplate.schema.ts`，类型用 `z.infer` 且以 `import type` 供 model 使用（避免 model 运行期依赖 zod）；`scripts/gen-sheet-schema.mjs` 用 `z.toJSONSchema(schema, { target: 'draft-2020-12' })` 产出 JSON；CI 里做「旧 schema vs 新 schema 结构 diff + 一组 fixture 双跑」；最后删掉 ajv 校验器与 `sheetTemplateSchema.ts`。预估 zod ~300 行 + 脚本 ~60 行 + 测试 ~80 行，行数基本持平，收益是类型与结构单源。

**替代方案（若目标只是消除类型/契约漂移）**：`json-schema-to-ts` 这类「从 JSON 推类型」的纯类型方案，零运行期依赖，比 zod 更贴合 D2；但它同样要求 JSON 写得规整，且深嵌套 hover 可读性一般，可在真正出现漂移事故时再评估。

## 6. 样式方案

现状：`<style scoped src="./SheetTemplatePage.css">`（页面 1199 行）+ 组件内 scoped（`TitleBlockGridEditor` 251 行、`SheetCanvas` 99 行）。851 行 CSS 里 49 处 `color-mix`、25 处对 `--color-base-content` 取 9 档透明度、27 种 padding、9 种圆角 —— 缺的是 3-4 个令牌，不是复杂度。

| 决策 | 内容 |
|---|---|
| 作用域 | 拆出的卡片组件拿不到页面 scope 属性，**scoped 必然失效**（现有 `:deep(.grid-editor)`、`:deep(.sheet-canvas)` 已是证据）。改为 **全局 CSS + `.sheet-page` 祖先前缀**，并删除 `:deep()` |
| 不照搬 room_layout | room_layout 用裸全局类（`.field`、`.field-grid`、`.view-group` 已在其 `styles/room-layout-panels.css:160-183,268`）；直接全局化会跨工具污染，且 e2e 已把 `.field` 附近的 `.canvas-toolbar`、`.view-group` 当锚点不能改名。加 `.sheet-page` 前缀既避污染又不改类名 |
| 文件拆分 | 4 个文件（page 226 / controls 214 / canvas 289 / inspector 122），全部 ≤300 |
| 令牌 | 新增 3 个局部变量（`--sheet-ink-2` 替代 9 档灰、`--sheet-radius`、`--sheet-gap`），只作用于 `.sheet-page` 子树 |
| 保留 | 组件内 scoped 仅允许 `SheetCanvas`（SVG 浮层）与 `GridTable`（表格几何），且 ≤120 行 |
| 禁止 | 新增 `!important`；改类名；把 `.canvas-toolbar/.view-group/.grid-cell/.cell-value/.multi-note/.batch-table/.segmented-state/.canvas-status/.zoom-label` 改名（e2e 依赖）；`.snap-select` 随 D1 删除，不再保护 |

## 7. 测试补强

### 7.1 现状与缺口

| 模块 | 有效行 | 现有单测 | 缺口 |
|---|---:|---|---|
| `sheetTemplate.ts` 34 个运行时导出 | 2345 | 19 直接 / 6 间接 | **10 个零覆盖**：`syncCellsFromGrid`、`migrateToGrid`、`insertGridColumn`、`deleteGridColumn`、`equalizeGridColumns/Rows`、`autoFitGridColumns/Rows`、`cloneTemplate`、`normalizePaperOrientation`；`validateTemplate` 16 条 issue 只测 4 条 |
| `sheetDxf.ts` | 180 | 3 条字符串 `toContain` | 无结构化快照；`viewState` 过滤、`textScale`、`sheetToDxfMulti([])`、`aciColor` 未测 |
| `useSheetGrid` / `useSheetEditor` / `useSheetExport` | 1537 | **0** | 全部命令、历史、持久化、导入导出 |
| 三个 Vue 组件 | 2602 | **0** | 折叠、多选、批量矩阵、内联编辑、拖动 |
| `sheetView` / `sheetCellContent` / schema | 324 | 12 条 | 基本够，随拆分迁移 |
| E2E | — | 8 test / 76 expect | 导入、单图 DXF、撤销、行列增删、草稿恢复、校验徽章、刷新后文档恢复均未覆盖 |

### 7.2 P0 · 正确性（先补「会算错 / 会丢数据 / 会不一致」）

| 测试文件 | 用例 | 断言要点 |
|---|---|---|
| `__tests__/model.grid.spec.ts` | 插入/删除行列后所有单元格仍在网格内、轨道 id 唯一 | 每格 `row+rowSpan ≤ rows.length`；`Date.now` 用 fake timers 固定后 id 不重复 |
| 同上 | 删除被合并格覆盖的中间行/列会收缩 span 并移除空格 | `sheetTemplate.ts:559-563`、`579-583` |
| 同上 | `mergeGridCells` 三个失败分支 + 成功结果 | 越界 / 1×1 / 部分重叠 → `ok:false`；成功断言 span、保留文字、id |
| 同上 | `splitGridCell` 1×1 与未知 id 安全 no-op | `648`、`647` |
| 同上 | `normalize/equalize/autoFit` 合计等于目标且末轨补差 | 合计 `toBeCloseTo(w,1)`、每轨 ≥0.1、空轨道不崩 |
| `__tests__/model.migration.spec.ts` | `mergeCellsByRect` 同矩形 label+value 合并 | `sheetTemplate.ts:383-411` 目前完全未测 |
| 同上 | `migrateToGrid` 幂等 + `syncCellsFromGrid` 只在网格模式回写 | 连续两次 JSON 相等；absolute 模式不改 cells |
| `__tests__/model.validate.spec.ts` | 补齐 12 条未覆盖 issue 分支 | 逐条断 `severity` + `path/cellId`；网格模式同一格不得重复报 |
| `__tests__/model.layout.spec.ts` | 图签 4 个 position 落位；A5 裁剪缩放 | `1622-1635`；`textScale` 生效 |
| 同上 | 对中符号 / 分区标记开关与自定义列数行数 | `zoneMarking:false` 无 `zone.*`；自定义 `zoneColumns/Rows` tick 数正确 |
| 同上 | 长文本换行、窄格标签收缩、宽扁格 inline | 断言 `titleBlock.cell.<id>.value` 多行数与字号 |
| `__tests__/dxf.spec.ts` | 单图 DXF **归一化快照**（剔除组码 `5/330` 与 `$HANDSEED`） | 库内无随机源（`@tarikjabiri/dxf/lib/index.mjs:9116` 每实例 `Handle.clear()`），可稳定快照 |
| 同上 | `sheetToDxfMulti([])`、`gap` 偏移、`textScale` 线性、`viewState` 隐藏分组 | `sheetDxf.ts:168,175,75,119,131` |

### 7.3 P1 · 回归（锁住「已经对的行为」）

| 测试文件 | 用例 | 断言要点 |
|---|---|---|
| `__tests__/model.presets.spec.ts` | **三预设几何特征快照**（B0 先落，重构前后必须一致） | `createTemplate(kind,'A2','landscape').titleBlock.cells` 的 id+x/y/w/h 列表 `toMatchSnapshot()` |
| 同上 | `createTemplate` 默认字段、`matchTemplateKind` 三预设 + 改动后 custom | `id/name/description/frame/theme/textStyles/schemaVersion` |
| `__tests__/model.text.spec.ts` | `wrapText` 空串/`\n`/CJK 断行；`measureTextWidth` 全角标点与 mono 0.6 | `2313-2335`、`2304-2311` |
| `__tests__/editor.history.spec.ts` | 撤销/重做/60 步上限/`transact` 合并 | 每类命令进出历史各一条 |
| `__tests__/editor.cellEdit.spec.ts` | 改文字、改字体、改字号、对齐、边框**均可撤销** | 这是 3.5 的回归防线 |
| `__tests__/editor.paper.spec.ts` | 切图幅后边距/推荐字高重算；加长幅面强制横版 | `296-310`、`341-351` |
| `__tests__/editor.persistence.spec.ts` | 损坏草稿 → `draftNotice` 且不覆盖当前文档；v1 键清理；防抖 250ms（fake timers） | `721-776`、`778-808` |
| `__tests__/editor.viewport.spec.ts` | 缩放夹紧、`currentFitZoom`、`focusTitleBlock` 滚动目标 | `631-670` |
| `__tests__/editor.view.spec.ts` | 单组开关 / 全显全隐 / **工具条取消网格后「全显」不得复活** | 3.6 双源收敛的回归 |
| `__tests__/grid.actions.spec.ts` | 插入行列自动建格并选中、合并失败不写历史、1×1 拆分提示、`convertToGrid` 幂等 | `useSheetGrid.ts:132-169,213-240,379-387` |
| `__tests__/export.json.spec.ts` | `exportJson` 的 Blob 文本契约（`schemaVersion:2`、ISO `exportedAt`、cells 已同步）；A3+1/2 文件名不含 `/` | mock `@/utils/download` |
| `__tests__/export.import.spec.ts` | v1 拒绝 / schema 非法提示 / 合法 v2 迁移 + 清选中 + 切页签 | `useSheetExport.ts:268-308` |
| `__tests__/export.batch.spec.ts` | 批量 jobs 与缩放说明、空选提示、ZIP 条目名 | `97-181`、`221-233` |
| `__tests__/components/PanelSection.spec.ts` | 折叠 aria/`v-show`/分组 id 保持 | 守住 e2e 锚点 |
| `__tests__/components/CellSection.spec.ts` | 多选批量改字号只作用选中、预设/自定义切换 | `191-214` |
| `__tests__/components/ExportSection.spec.ts` | 批量矩阵勾选/清空/禁用竖版 | `BATCH_PAPER_ORDER` 驱动 |
| `__tests__/components/GridTable.spec.ts` | 内联编辑提交走 label/text 策略；inline 类与字号 | `345-349`、`405-410` |
| `__tests__/components/SheetCanvas.spec.ts` | 悬停显示提示并写分组开关；点选单元格 emit `select-cell`；`readonly` 删除后不再有拖动 emit | jsdom + SVG 桩（参照 `room_layout/__tests__/dom/pageBehaviors.spec.ts:48-60`） |

### 7.4 P2 · 架构守卫（防再次腐化）

| 文件 | 用例 | 说明 |
|---|---|---|
| `__tests__/maxLines.spec.ts` | 生产文件 ≤500；allowlist 只减不增 | 复制 `room_layout/__tests__/maxLines.spec.ts:11-79`，`ROOT` 改本目录；B0 先登记 6 条基线 |
| `__tests__/architecture.spec.ts` | ① 外部不得 import 本目录（`ToolDetailView` 的 glob 除外）② `model/**` 不得 import `vue` ③ `export/dxf` 不得 import `editor` ④ 零引用导出直接失败（allowlist 递减） | 参照 `room_layout/__tests__/architecture.spec.ts:44-91` |
| `__tests__/schemaSingleSource.spec.ts` | 仓库内只有一份 schema；`docs/assets` 不得残存 v1（含 `values/customFields`）；`bindingEdge` 在 required | 防「三份 schema」重演 |
| `__tests__/typographyParity.spec.ts` | 未裁切图幅（A2 横版）下，`GridTable` 的 inline 判定/标签可见性/字号与 `buildSheetLayout` 的 `titleBlock.cell.<id>.{label,value}` 一致；A5 裁切场景只比 inline 与可见性（字号按 `textScale` 缩放，不比） | 3.4 分叉的永久守卫 |
| `__tests__/presetCharacterization.spec.ts` | 预设几何快照 + `matchTemplateKind` 对三个预设仍返回原 kind | 数据重编码的安全网 |

### 7.5 E2E：保留 8 条（局部修订）+ 新增 6 条

现有 8 条全部保留，但 `e2e/sheet-template.spec.ts:227-258` 的「网格模式禁用吸附」断言随 D1 删除（控件已不存在），用例标题同步去掉「禁用吸附」，只保留滚轮缩放 + 左键平移。类型锚点（class/role/分组 id）不变。

| # | 新增用例 | 覆盖缺陷 |
| 1 | 改边距/图签字高/单元格文字 → 撤销 → 重做 | 3.5 撤销破洞 |
| 2 | 导出 JSON → `setInputFiles` 重新导入 → 画布与检查器一致；导入 v1 文件提示不支持 | 导入零覆盖 |
| 3 | 单图 DXF 导出文件名 `sheet-A2-landscape.dxf`；A3+1/2 文件名不含 `/` | 5.3 文件名缺陷 |
| 4 | 插入行/列 → 合并 → 拆分 → 自适应，断言单元格数与 DOM 不变 | 网格命令零覆盖 |
| 5 | 预置损坏草稿 → 提示条 → 恢复草稿 → 进入网格模式 | 草稿恢复零覆盖 |
| 6 | 制造超界单元格 → 校验徽章计数 + 点击条目选中对应格 | 校验面板零覆盖 |

约定：延续「先 `waitForEvent('download')` → 点击 → 校验文件名 → `download.delete()`」；新增用例尽量用 `getByRole` + `.grid-cell` 文本，避免再绑 `nth()` 序号（现有 `nth(0)/nth(2)`、批量 `nth(3/4/6/7)` 是最脆的两处，顺手换成行文本匹配）。

### 7.6 测试工具约定（新增 1 个 `__tests__/helpers/`）

- `mockDownload()`：`vi.mock('@/utils/download')`，捕获 Blob 并 `text()`。
- `fakeTimers()`：250ms 持久化防抖、2400ms flash。
- `stubSvg()`：`createSVGPoint` / `getScreenCTM` / `setPointerCapture`（jsdom 缺失）。
- `normalizeDxf(text)`：解析组码对，剔除 `5/330/$HANDSEED` 后比对。
- 覆盖率：本模块 `include: src/tools/sheet_template/**`、`lines: 70` 作为**目标**（不设 CI 硬阈值，先出报告）。

## 8. 批次与门禁

每批独立可验收；任一时刻 `main` 保持全绿。所有批次都不改 e2e 锚点、不改 JSON/DXF 格式。

| 批次 | 内容 | 退出条件 |
|---|---|---|
| **B0 护栏** | 落 `maxLines`（6 条基线）+ `architecture` + 三预设几何快照 + DXF 归一化快照 + `presetsCharacterization`；不改生产代码 | 新守卫全绿；快照记录当前几何 |
| **B1 死代码 + 删绝对坐标模式** | 删 §5.3 全部条目（除 schema 单源）；**执行 D1**（页面空态/吸附、画布拖动与手柄、绝对坐标 CRUD、nudge、`snapStep/readonly` props）；修文件名 `/`、`addGridCell` id、空历史、二次判断；`gridColumnName` 三合一 | `vue-tsc` + 单测 + e2e 全绿；`sheetTemplate.spec.ts:167,182` 仍通过；有效行 −约 520 |
| **B2 model 前半** | `types/*`、`paper.ts`、`text.ts`、`grid/*`、`serialize.ts`；`sheetTemplate.ts` 保留预设/布局/校验并 re-export 公共 API | `model.grid/migration` 单测通过；`sheetTemplate.ts` ≤1730；快照零差异 |
| **B3 model 后半** | `presets/*`（默认值工厂压缩 gb 490→约 250）、`layout/*`、`validate/*`；排版函数单一实现；`sheetTemplate.ts` 降到 ≤60 行 re-export shim | 几何快照逐字一致；`layout` 与 `validate` 单测通过；全部 model 文件 ≤300；shim 删除 |
| **B4 editor 拆分** | 9 个域 composable + facade；检查器 `v-model` 全部命令化；网格显示单真值；撤销覆盖矩阵 | `editor.*` 单测通过；E2E #1 通过；`useSheetEditor` ≤260 |
| **B5 grid 域** | `useSheetGrid` 二分 + `gridFactory` + `gridActions` + `GridToolbar/GridTable` + 选区/尺寸 composable；表格改用共享排版 | e2e #4 通过；`typographyParity` 通过；`TitleBlockGridEditor` ≤90 |
| **B6 export / dxf 域** | `useSheetExport` 三分 + `sheetDownload`（文件名归一）+ `sheetSchemaValidator` + `dxfWriter/dxfStyle`（单图/批量共用） | e2e #2/#3 通过；DXF 快照不变 |
| **B7 样式先行** | 4 个 css + `.sheet-page` 前缀化 + 删 `:deep()` + 3 个令牌（页面模板暂不动） | 1440×900 / 1440×640 视觉与媒体查询 e2e 通过；CSS 全部 ≤300 |
| **B8 页面组件化** | `PanelSection` 壳（8 处）→ 9 卡 → 页头/舞台/工具条 → facade + `sheetPageContext` | e2e 8+6 条全绿；`SheetTemplatePage.vue` ≤150；样式无回归（前缀化已在 B7 完成） |
| **B9 收尾** | schema 切 JSON 单源并删 `sheetTemplateSchema.ts`（B6 的 validator 先接现有 TS 常量，本批再切）+ 文档同步（`public/docs/sheet_template/*`、`docs/2026-11-08-sheet-template-tool.md`）+ 模块 `README.md` + 清空 `maxLines` allowlist + 删 shim | `npm run build` 全绿；allowlist 为空；生产文件 0 个 >500 |

固定门禁（每批边界）：

```bash
npm run type-check
npx vitest run src/tools/sheet_template
npx playwright test e2e/sheet-template.spec.ts
npm run lint:check
npm run build-only          # B2/B4/B6/B8/B9 边界
```

提交粒度沿用先例：`refactor(sheet-template): …`，一批一提交；行为修复单独提交（`fix(sheet-template): …`）并注明对应缺陷编号。

> **B0 已于 2026-11-22 全量落地**（只新增测试与快照，未改任何生产文件），实施记录见 §11.1–§11.6。
> **B1 已于 2026-11-22 落地**（死代码 + D1 + 缺陷修复），实施记录见 §11.7。
> **B2/B3 已于 2026-11-22 落地**（model 分层 + presets/layout/validate 拆分，`sheetTemplate.ts` 收成 45 行 shim），实施记录见 §11.8–§11.9。

## 9. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| scoped 样式在组件化后失效 | 卡片瞬间无样式且**无编译报错** | 批次顺序把样式前缀化提到 B7（组件化 B8 之前）；每批搬模板时同步搬样式；视觉回归靠 e2e 吸顶/媒体查询用例与手测 |
| 18 个 emit 二次转发 | 传参层膨胀，拆分收益被吃掉 | B5 先落 `gridActions.ts`（provide 注入），子组件只调注入的动作 |
| DOM id 契约 `#sheet-cells/#sheet-text/#sheet-selection` | 页面平移让位判断静默失效 | 三个 id 必须留在最终 SVG；加 `architecture` 断言 |
| 删除绝对坐标模式 | 旧草稿/旧 JSON 里的 `layoutMode:'absolute'` 模板 | 属兼容路径而非编辑功能：导入与草稿加载仍先 `migrateToGrid`，模型与 `gridFromAbsolute` 保留；B1 加一条「absolute JSON 导入后自动转网格」用例 |
| 撤销行为变化 | 用户可感知 | B4 用「命令 → 历史条数」矩阵锁定；e2e #1 兜底 |
| 预设数据重编码导致几何漂移 | 图纸尺寸错位 | B0 快照 + B3 逐字比对；`createTemplate` 输出 cells 的 id/x/y/w/h 不得变 |
| 表格与图纸排版统一后表格观感变化 | 视觉回归 | 先加 `typographyParity`，再改实现；e2e 用例 2/3（`.inline` 与字号断言）兜底 |
| 拖拽时 `validateTemplate` O(n²) 逐帧重算 | 大模板卡顿 | `useSheetValidation` 加 120ms 去抖；`activeTemplateKind` 改为在 `transact` 结束时重算 |
| schema 单源后 ajv 类型/打包 | 构建失败 | 先试 `import ... with { type: 'json' }`，失败退回 `?raw` + `JSON.parse`；保留 `as object` 兼容 |
| e2e 选择器脆弱 | 拆分中红 | 只搬结构不改文案/类名；顺手把 `nth()` 换成文本匹配 |
| 文件碎片化 | 阅读反而更散 | 下限 60 行；`useSheetStatus`(40) 与 `presets/minimal`(55) 明确豁免；不拆图层/子卡（§4.3） |

## 10. 验收（DoD）与不做

### 10.1 DoD

- [x] `src/tools/sheet_template/**` 生产文件**全部 ≤500 有效行**，最大 **484**（`model/presets/gb.ts`），`maxLines` allowlist 为空。未压到 ≤430：`gb.ts` 是预设字面量，压缩会牺牲可读性（§11.3 已记录）。
- [x] `sheetTemplate.ts` 已删除（引用改到 `model/*`）；`useSheetEditor.ts` 257、`SheetTemplatePage.vue` 131、`TitleBlockGridEditor.vue` 103、`GridTable.vue` 423。
- [x] 单测 41 → **121 用例**；E2E 8 → **12**（新增导入、撤销/重做、草稿恢复、单文件下载，见 §11.17）。
- [x] 撤销覆盖 §3.5 全部写 `doc` 路径；`editor.spec.ts` 历史矩阵通过。
- [x] 网格显示单一真值（`viewState.groups`）；表格与图纸排版同源（`grid.spec.ts` 的 `showLabel / labelAlign / valueAlign` 与 inline 用例）。
- [x] 死代码清单 §5.3 全部勾完；零引用导出为 0（allowlist 空）。
- [x] 绝对坐标编辑与吸附已按 D1 删除，模型字段与 `migrateToGrid` 保留；画布只剩「只读渲染 + 悬停 + 点选」。
- [x] 仓库只有一份 schema（`schema/sheetTemplate.schema.json`）；`docs/assets` 无 v1 副本（schema 与 sample 均删）；DXF 仍只有 `sheetToDxf`/`sheetToDxfMulti` 两个出口，无导入。
- [x] `npm run type-check` / `npx vitest run` / `npm run build-only` / `e2e/sheet-template.spec.ts` 全绿（见 §11.16）。
- [x] 文档同步：`public/docs/sheet_template/tech.md`（新增代码结构章节）、`docs/2026-11-08-sheet-template-tool.md`（路径与目录树）；`tool.md`/`method.md` 无路径引用，无需改动。模块 `README.md` 不存在，未新建（避免新增无人维护的文件）。

### 10.2 拆分中不得改变的对外契约

| 契约 | 位置 |
|---|---|
| 文件名 `src/tools/sheet_template/SheetTemplatePage.vue`（路由 glob 只认 `*Page.vue`） | `ToolDetailView.vue:65-77` |
| tool id `sheet_template`、`<h1>`「图框图签生成」 | `toolData.ts:275`；e2e `:14` |
| 类名：`.sheet-page/.workbench/.canvas-panel/.inspector/.grid-tab/.canvas-scroll/.canvas-toolbar/.canvas-status/.canvas-footer/.editor-tabs/.grid-cell/.cell-label/.cell-value/.multi-note/.segmented-state/.view-group-head/.batch-table/.batch-export/.zoom-label/.sheet-canvas/.style-grid` | e2e 全文 |
| 分组 id `#sheet-group-{cell,paper,margin,zone-fonts,fonts,title-block,view,export}` 与 aria「收起/展开 X」 | e2e `:42-46` |
| 视图组顺序「图签/辅助」「图框/辅助」 | e2e `:26,36,53` |
| 不得重新出现 `.left-panel/.right-panel` | e2e `:18-19` |
| SVG 组 id `#sheet-guides/#sheet-frame/#sheet-hit-lines/#sheet-cells/#sheet-text/#sheet-selection` 与 6 个 `data-*` | `SheetCanvas.vue:49-237`；D1 后页面不再用 `closest()` 查询这些 id（`SheetTemplatePage.vue:1153` 随平移让位逻辑删除），但 id 作为渲染分组与调试锚点保留 |
| localStorage 键 `dls.sheet-template.v2` / `.view.v1` / `.dxf-settings` | e2e `:210,216` |
| 下载文件名 `sheet-<size>-<orientation>.{json,dxf}`、`sheet-batch-N.dxf`、`sheet-pack.zip`（`/` 归一为 `-` 属修复，需同步 e2e） | e2e `:58,286,293` |
| DXF 字高 0.6875 比与 `SHEET-FRAME-*` 图层名 | `sheetTemplate.spec.ts:356-357,419-429` |

### 10.3 不做

- 不改 `schemaVersion: 2`、JSON 字段、DXF 实体与图层命名（除文件名修复）。
- 不恢复绝对坐标模式与拖动吸附（D1）；不保留 `AbsoluteEditor` 之类的兼容外壳。
- 不新增 DXF 导入/回流（D3）；不恢复 PNG / SVG / Schema 导出入口。
- 不再保留第二份 schema（D2）；`docs/assets` 不再放独立 schema 副本。
- 不引入新状态库、不引 UI 组件库、不动 `room_layout` 与 `template_export` 系列。
- 不重构 `src/components/layout/SheetTitleBlock.vue`（站内页脚图签，另一个组件）。
- 不做画布 5 图层拆分（§4.3）。

## 11. B0 实施记录（2026-11-22）

### 11.1 交付物

| 文件 | 有效行 | 内容 |
|---|---:|---|
| `__tests__/helpers/effectiveLines.ts` | 36 | `walkFiles` + `effectiveLines`（与 room_layout 同口径） |
| `__tests__/helpers/dxf.ts` | 103 | `dxfSections` / `dxfBlocks` / `dxfRecords` / `countRecords` / `textEntities` |
| `__tests__/maxLines.spec.ts` | 39 | 500 行棘轮：6 条基线 + 不得增长 + 条目必须存在 |
| `__tests__/architecture.spec.ts` | 80 | 外部不得 import、入口文件位置、生产禁引测试、model 纯层、export/dxf 不反向依赖 |
| `__tests__/model.presets.spec.ts` | 119 | 三预设形状快照 + 加长幅面强制横版 + 图签不随图幅变化 + `matchTemplateKind` |
| `__tests__/model.layout.spec.ts` | 136 | GB/A2 布局全量快照（矩形/线/文字/单元格/字高）+ 边界断言 + simple/minimal 规模 |
| `__tests__/dxf.spec.ts` | 84 | 两个自建块 + 块引用快照、字高 0.6875 与 textScale、viewState 过滤、批量图层、空数组守卫、确定性 |
| `__tests__/__snapshots__/` | — | 3 份快照，合计 142.6 KB（presets 39.6 / layout 54.3 / dxf 52.2，含 8,436 行） |

### 11.2 度量

| 指标 | B0 前 | B0 后 |
|---|---:|---:|
| 模块测试文件 | 2 | 7 |
| 模块用例 | 41 | **68** |
| 全量单测 | 137 文件 / 1489 用例 | **142 文件 / 1516 用例** |
| 生产文件改动 | — | **0**（`git status` 只有新增文件） |

### 11.3 门禁结果

| 门禁 | 结果 |
|---|---|
| `npm run type-check`（vue-tsc） | ✅ 0 错误 |
| `npx oxlint src/tools/sheet_template` | ✅ 0 warning / 0 error |
| `npx eslint src/tools/sheet_template` | ✅ 0 错误 |
| `npx vitest run src/tools/sheet_template` | ✅ 7 文件 / 68 用例 |
| `npx vitest run`（全量） | ✅ 142 文件 / 1516 用例 |

### 11.4 反向探针（证明守卫不是空转）

| 探针 | 结果 |
|---|---|
| 在模块根放 600 行 `__probe_big.ts` | `maxLines` 失败并报 `__probe_big.ts: 600`，删除后恢复 |
| 在 `src/tools/` 放 `__guard_probe.ts` 直接 import 模块 | `architecture` 失败并报 `src\tools\__guard_probe.ts -> ./sheet_template/sheetTemplate`，删除后恢复 |
| 同一模板连续两次 `sheetToDxf` | 逐字节相等（`toBe`），快照前提成立 |

### 11.5 与计划的差异

| 计划 | 实际 | 原因 |
|---|---|---|
| 预设快照覆盖 A2/A5/A3+1/2 五个用例 | 只快照三预设 A2；A5 与加长幅面改显式断言 | 图签固定 180×56，`cells` 不随图幅变化，多快照只会翻倍体积；A5 断边距、加长断强制横版更精确 |
| `architecture` 含「零引用导出」检查 | 推迟到 B1 收尾 | 今天仍命中 `templateKinds`/`hasUserText`/`gridColumnLabel`/`frameLayerFor` 等，先加会产生 6 条豁免，违背「allowlist 从空开始」（B1 发现仍有内部常量，再推迟到 B3，见 §11.7） |
| DXF 快照剔除 `*Model_Space`/`*Paper_Space` 样板 | 已剔除，只快照两个自建块 + 块引用 | 库内样板与几何无关，且会随版本变化 |
| 计划未提 | 新增 `it('同一输入两次导出逐字节一致')` | 把「DXF 可快照」这个前提本身变成测试 |

### 11.6 B1 的入口条件（已满足，记录留档）

- `maxLines` 的 6 条基线已就位：每删一处就下调数值，`sheetTemplate.ts` 从 2345 往下走；
- 任何拆分提交都能用三份快照判断「只搬没改」；
- B1 第一刀建议按 §5.3 的低风险死代码开始（`templateKinds` / `hasUserText` / `gridColumnLabel` / `onTablePointerDown` / `SheetCanvas` 死 props），最后做 D1（删绝对坐标模式）并同步改 e2e `227-258`。

### 11.7 B1 实施记录（2026-11-22）

#### 完成范围

| 类别 | 内容 |
|---|---|
| 死代码 | 删 `templateKinds`（UI 常量）、`hasUserText`（含测试）、`gridColumnLabel` 与 `gridColumnName`（列名收敛到 `TitleBlockGridEditor.columnLabel` 一份）、空函数 `onTablePointerDown`、`SheetCanvas` 的 `cropToTitleBlock`/`hideTooltip` props 与分支、`pinned` 残骸、`HoverState.semanticId/layer`、`useSheetExport` 的二次 `schemaVersion` 判断、5 个死 CSS 选择器（`.snap-select`/`.check.disabled`/`.grid-empty`/`.grid-empty p`/`.segmented.six`/`.segmented.two`） |
| D1 | 删页面「绝对坐标模式」提示/转换按钮/吸附控件、`SheetCanvas` 的拖动与缩放手柄（保留点选）、`onCanvasUpdateCell`/`nudge`/`snapEnabled`/`snapStep`、`isGridMode` 及三处门控、`convertToGrid`、键盘方向键分支；`addCell/deleteCell/duplicateCell` 收敛为网格命令 |
| 缺陷 | `A3+1/2` 文件名 `/` 归一（`sheetFileStem` + `sanitizePaperSize`）、`addGridCell` id 加随机后缀、`mutate` 支持返回 `false` 丢弃空历史（合并失败/目标格不存在）、`setCenterTab` 去掉转换副作用 |
| 兼容 | 新增「legacy absolute JSON → `migrateToGrid` 幂等」用例；`sheetTemplate.spec.ts:167,182` 的 absolute 用例保留 |
| 文档 | `public/docs/sheet_template/{tech,tool}.md` 同步移除拖动/吸附/绝对坐标描述；e2e 用例标题与断言同步 |

#### 度量

| 指标 | B0 后 | B1 后 |
|---|---:|---:|
| 模块有效行合计 | 7,877 | **7,523**（−354） |
| `sheetTemplate.ts` | 2345 | 2345（未动，B2 处理） |
| `SheetTemplatePage.vue` | 1162 | **1113** |
| `SheetCanvas.vue` | 591 | **460** |
| `useSheetEditor.ts` | 854 | **756** |
| `useSheetGrid.ts` | 386 | **357** |
| `useSheetExport.ts` | 297 | 299（+2：文件名 helper） |
| `TitleBlockGridEditor.vue` | 849 | **846** |
| `SheetTemplatePage.css` | 851 | **809** |
| `maxLines` ALLOW | 6 条旧基线 | 6 条新基线（全部下调） |

#### 与计划的差异

| 计划 | 实际 | 原因 |
|---|---|---|
| 删 `addCell/deleteCell/duplicateCell` | **保留**，只删绝对坐标 fallback | 三个函数是「复制/删除/在空位添加」按钮的网格入口，删掉会废功能；计划原文已同步修正（§5.4） |
| 零引用导出检查在 B1 收尾启用 | 推迟到 B3 | 目前仍有 4 个仅文件内使用的常量与 3 个仅测试引用的函数；B3 搬进 `model/paper.ts`、`grid/*` 后自然有跨文件消费者，届时 allowlist 可从空开始 |
| `TitleBlockGridEditor` 18 个 emit | 不变 | D1 只影响画布域；网格编辑器的 begin/end 事务继续给拖列宽行高用 |
| 计划未列 | 顺带删 6 个死 CSS 选择器；`keep` 组件样式无改动 | 与 D1 同源的死样式，留着会让 CSS 棘轮失去意义 |

#### 门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ 0 错误 |
| `npx oxlint src/tools/sheet_template` | ✅ 0 warning / 0 error |
| `npx eslint src/tools/sheet_template` | ✅ 0 错误 |
| `npx vitest run src/tools/sheet_template` | ✅ 7 文件 / 68 用例 |
| `npx vitest run`（全量） | ✅ 142 文件 / 1516 用例 |
| `npm run build-only` | ✅ |
| `npx playwright test e2e/sheet-template.spec.ts` | ✅ 8 passed（21.5s） |
| 全仓 `npm run lint:check` | ⚠️ 仅 `.tmp/` 下 8 个本地草稿脚本报错（`.tmp` 已被 gitignore，干净检出不受影响）；本模块 scoped lint 全绿 |

#### 用户可见变化

- 图纸预览不再支持拖动/缩放单元格，只保留「点选联动检查器 + 滚轮缩放 + 左键平移」；
- 删掉「拖动吸附」与毫米步长下拉、「转换为网格模式」空态、绝对模式文案；
- 图签结构只能在「图签编辑」里改；这是 D1 的既定结果，文档已同步。

#### 已知剩余（B2 起处理）

- `sheetTemplate.ts` 仍是 2345 行单体（B2/B3）；
- `isGridMode` 的模型侧字段 `layoutMode` 仍保留（JSON 兼容），但代码里不再有分支；
- 页面 1113 行仍是「模板墙」（B8），`useSheetEditor` 756 行仍是聚合根（B4）。

### 11.8 B2 实施记录（2026-11-22）

#### 完成范围

| 新增文件 | 有效行 | 内容 |
|---|---:|---|
| `model/types/model.ts` | 165 | JSON 契约类型（幅面、边距、图框、图签、单元格、网格、文档、校验） |
| `model/types/layout.ts` | 73 | 布局输出类型（矩形/线/文字/单元格/形状/SheetLayout） |
| `model/paper.ts` | 75 | 幅面表、装订边、字高系列、推荐字高、`formatPaper` |
| `model/text.ts` | 31 | `measureTextWidth` / `wrapText` |
| `model/serialize.ts` | 14 | `stableStringify` / `cloneTemplate` |
| `model/grid/gridModel.ts` | 168 | 轨道 ↔ 绝对坐标、同矩形合并、镜像同步、旧模板迁移 |
| `model/grid/gridOps.ts` | 119 | 行列增删、合并 / 拆分 |
| `model/grid/gridSizing.ts` | 71 | 归一化、等宽等高、按内容自适应 |
| `model/grid/index.ts` | 25 | 网格域 re-export（唯一的 barrel） |

`sheetTemplate.ts` **2345 → 1730**（−615），保留三套预设、模板工厂、布局引擎、语义校验，其余改为：
- `export type *` 两个类型文件 + 显式 runtime re-export（paper / text / serialize / grid）；
- 内部按需 `import`（避免 `sheetTemplate` ↔ `model` 循环依赖）。

#### 度量

| 指标 | B1 后 | B2 后 |
|---|---:|---:|
| 模块有效行合计 | 7,523 | 7,649（+126：模块头/import/re-export 开销） |
| `sheetTemplate.ts` | 2345 | **1730** |
| 最大生产文件 | 2345 | **1730**（仍超 500，B3 处理） |
| `maxLines` ALLOW | 6 条 | 6 条（`sheetTemplate.ts` 下调到 1730） |

#### 与计划的差异

| 计划 | 实际 | 原因 |
|---|---|---|
| `sheetTemplate.ts` 在 B2 变成 ≤60 行 shim | 只降到 1730 | 预设（777 行）、布局（641 行）、校验（141 行）仍在文件内；这三块 B3 才拆。计划 §8 的 B2/B3 退出条件已据此修正 |
| `measureTextWidth` / `wrapText` 归 `layout/text.ts`（B3） | 提前到 `model/text.ts`（B2） | `gridSizing.autoFitGridColumns` 依赖它；先下沉可避免 `grid → sheetTemplate` 反向依赖或循环 |
| 计划未列 | 新增 `model/grid/index.ts`（25 行） | 网格域被 3 个文件消费，用一个小 barrel 收敛，避免每个调用点记 3 条路径 |

#### 门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx vitest run src/tools/sheet_template` | ✅ 7 文件 / 68 用例，**三份快照零差异** |
| `npx vitest run`（全量） | ✅ 142 文件 / 1516 用例 |
| `npm run build-only` | ✅ |
| oxlint / eslint（模块） | ✅ 0 warning / 0 error |
| `npx playwright test e2e/sheet-template.spec.ts` | ✅ 8 passed（20.3s） |

#### 行为不变量

- 外部 import 面完全不变：页面、DXF、测试仍从 `./sheetTemplate` 引用 `buildSheetLayout`、`createTemplate`、`validateTemplate`、`migrateToGrid`、`GridRange` 等；
- 预设几何、GB/A2 布局、DXF 块与引用三份快照逐字相同 → 纯搬移；
- 网格函数语义未改（`insertGridRow` 仍用 `trackId`，仅移动到 `gridModel`）。

### 11.9 B3 实施记录（2026-11-22）

#### 完成范围

| 新增文件 | 有效行 | 内容 |
|---|---:|---|
| `model/presets/textStyles.ts` | 19 | `DEFAULT_TEXT_STYLES` + `textStylesFor` |
| `model/presets/gb.ts` / `simple.ts` / `minimal.ts` | 484 / 203 / 74 | 三套预设数据（原样搬，未重编码） |
| `model/presets/index.ts` | 97 | `createTemplate` / `createDefaultDocument` / `matchTemplateKind` / `DEFAULT_THEME` |
| `model/layout/entities.ts` | 54 | `rectBorderLines`：四边框工厂（top→right→bottom→left 顺序固定） |
| `model/layout/frame.ts` | 258 | 装订边 / 纸张边界 / 图框 / 对中 / 分区标记与编号 |
| `model/layout/titleBlock.ts` | 225 | 图签外框 / 单元格边框 / 单元格文字四分支 |
| `model/layout/index.ts` | 66 | 矩形与缩放 + `buildSheetLayout` 装配 |
| `model/validate/index.ts` / `cells.ts` / `grid.ts` | 33 / 56 / 67 | 边距图框、单元格、网格三组规则 |

`sheetTemplate.ts` **1730 → 45**（纯 re-export shim，`export type *` + 显式 runtime re-export），达到 §4.1 的 facade 目标；`normalizePaperOrientation` 下沉到 `model/paper.ts`。

排版去重：`buildSheetLayout` 里 4 段「四边框循环」（纸张 / 图框 / 图签 / 单元格，约 162 行）收敛为 `rectBorderLines` 的 4 次调用。

#### 度量

| 指标 | B2 后 | B3 后 |
|---|---:|---:|
| 模块有效行合计 | 7,649 | 7,607 |
| `sheetTemplate.ts` | 1730 | **45** |
| 最大生产文件 | 1730 | **1113**（`SheetTemplatePage.vue`，B8 处理） |
| `maxLines` allowlist | 6 条 | **4 条**（page / 网格编辑器 / CSS / useSheetEditor）；`SheetCanvas.vue` 460 与 `gb.ts` 484 已自然回到 500 内 |
| 模块用例 | 68 | **69**（新增死导出守卫） |
| 全量单测 | 1516 | **1517** |

#### 与计划的差异

| 计划 | 实际 | 原因 |
|---|---|---|
| `presets/gb.ts` ≤430（默认值工厂压缩） | 484，未压缩 | 压到 430 需要重编码 40 个单元格字面量，收益是可读性而非合规（已 <500）；留作可选优化，改动时必须用几何快照验收 |
| `layout/text.ts` 单独成文件 | 复用 `model/text.ts` | `measureTextWidth/wrapText` 已在 B2 下沉；单元格标签自适应逻辑仍与 `titleBlock.ts` 同文件，B5 与 `GridTable` 统一时再抽 |
| 零引用导出检查「B1 收尾」 | B3 收尾启用 | 拆分后所有运行时导出都有跨文件消费者（测试算消费者），allowlist 为空；用临时探针验证过守卫会失败 |
| 计划未列 | 顺带 `BATCH_PAPER_ORDER` 去掉 `export` | 唯一只在文件内使用的常量，去掉后守卫可空 allowlist 启动 |

#### 门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx vitest run src/tools/sheet_template` | ✅ 7 文件 / 69 用例，**三份快照零差异** |
| `npx vitest run`（全量） | ✅ 142 文件 / 1517 用例 |
| `npm run build-only` | ✅ |
| oxlint / eslint（模块，43 文件） | ✅ 0 warning / 0 error |
| `npx playwright test e2e/sheet-template.spec.ts` | ✅ 8 passed（26.0s） |
| 死导出守卫反向探针 | ✅ 临时 `export const __unusedProbe` 被报 `__probe_export.ts:__unusedProbe`，删除后恢复 |

#### 下一批入口

- B4：`useSheetEditor`（756）拆 9 个域 composable + facade；检查器 `v-model` 命令化；撤销覆盖矩阵；
- B5：`useSheetGrid`（357）二分 + `GridTable` 改用共享排版（`typographyParity`）；
- B6–B9：export/dxf、页面组件化、样式前缀化、schema 单源与收尾。

### 11.10 B4 实施记录（2026-11-22）

#### 完成范围

| 新增文件 | 有效行 | 内容 |
|---|---:|---|
| `editor/useSheetHistory.ts` | 64 | 快照 / `mutate`（false 丢弃）/ begin-end 事务 / undo / redo / 60 上限 |
| `editor/useSheetSelection.ts` | 66 | 选中 id、派生单元格、多选判定、位置提示 |
| `editor/useSheetCellEdit.ts` | 116 | 内容与 6 个样式 setter + `applyToSelected`（全部走事务） |
| `editor/useSheetPaper.ts` | 277 | 幅面 / 方向 / 装订 / 边距 / 字高 / 预设 + 7 个检查器命令 |
| `editor/useSheetView.ts` | 59 | 显示开关（单一真值 `groups`）、全显/全隐、分组状态 |
| `editor/useSheetViewport.ts` | 55 | 缩放夹紧、适应、聚焦、滚动容器 |
| `editor/useSheetKeyboard.ts` | 30 | 撤销 / 重做 / 删除选中 |
| `editor/useSheetPersistence.ts` | 168 | 4 个 storage key、草稿校验、3 个防抖写、旧键清理 |
| `sheetGridLabels.ts` | 10 | 列名 A→Z（与表格头共用的唯一实现） |

`useSheetEditor.ts` **756 → 264**（facade：装配 + 公共 API 平铺）。

#### 行为修复（§3.5 撤销破洞）

| 路径 | 之前 | 现在 |
|---|---|---|
| 检查器边距 / 线宽 / 图签宽高 / 位置 / 字高 / 字体族 | 17 处 `v-model` 直写，不可撤销 | 全部改命令（`setMargin` / `setFrameNumber` / `setFrameFlag` / `setTitleBlock*` / `setTextStyle*` / `setFontFamilyValue`），一次输入一条历史 |
| 单元格文字输入 | 逐键直写、无历史 | 输入实时写值；`@focus/@blur` 复用 begin/end 事务，一次编辑只记一条 |
| 字体预设切换 | 直写 | `mutate` 包裹 |
| 恢复草稿 | 直写文档 | `mutate` 包裹（可撤销） |
| 改图签宽高 | 网格轨道不重算，自造校验警告 | 命令内同步 `normalizeGrid` |
| 网格显示开关 | `showGrid` + `groups.grid` 双源 | `groups` 单一真值，`showGrid` 为 computed；旧草稿加载时从 `showGrid` 回落 |

#### 度量

| 指标 | B3 后 | B4 后 |
|---|---:|---:|
| 模块有效行合计 | 7,607 | 8,057（+450：facade/模块头/命令层开销） |
| 最大生产文件 | 1113 | **1206**（`SheetTemplatePage.vue`，B8 压到 ≤150） |
| `useSheetEditor.ts` | 756 | **264** |
| `maxLines` allowlist | 4 条 | 4 条（`useSheetEditor` 下限 264；页面临时上限 1206） |
| 模块用例 | 69 | **85**（新增 `editor.spec.ts` 16 条） |
| 全量单测 | 1517 | **1533** |

#### 与计划的差异

| 计划 | 实际 | 原因 |
|---|---|---|
| `useSheetValidation.ts` 独立文件（含去抖） | 未拆，`issues/errorCount/warningCount` 3 行留在 facade | 校验是纯 computed，拆出去只有一个消费者；去抖等到真出现拖动卡顿再加（B5 排版统一时评估） |
| 页面保持 ≤1113 | 1206（临时） | 命令化后每个输入多一层 `:value + @change`；B8 组件化会压到 ≤150，已在 allowlist 注释中说明这是唯一一次上调 |
| `ViewState` 去掉 `showGrid/showTooltips` | 保留字段、只作旧数据兼容；运行时以 `groups` 为准 | 已落盘的 `view.v1` 草稿仍带这两个字段，删除会破坏读取；持久化时它们不再被写入 |
| 计划 9 个 composable | 8 个 + 1 个 `sheetGridLabels` | 校验并入 facade（见上），列名单独成文件避免第 4 份拷贝 |

#### 门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx vitest run src/tools/sheet_template` | ✅ 8 文件 / 85 用例，三份快照零差异 |
| `npx vitest run`（全量） | ✅ 143 文件 / 1533 用例 |
| `npm run build-only` | ✅ |
| oxlint / eslint（模块，54 文件） | ✅ 0 warning / 0 error |
| `npx prettier --check`（改动文件） | ✅（首次检查 6 个文件未格式化，已 `--write` 后复检） |
| `npx playwright test e2e/sheet-template.spec.ts` | ✅ 8 passed（21.9s） |

#### 已知剩余

- `useSheetGrid` 仍是 357 行单体（B5）；
- 页面 1206 行仍是模板墙 + 命令包装（B8）；
- `issues` 未去抖：拖拽时逐帧 `validateTemplate`（O(n²)）偶发重算，B5 再评估。

### 11.11 B5 前半实施记录（2026-11-22）

> B5 按「TS 层 / SFC 层」两步做。本次完成 TS 层（网格命令拆分 + 排版去重），SFC 拆分（toolbar/table/selection/resize）留到 B5 后半。

#### 完成范围

| 新增 / 变更 | 有效行 | 内容 |
|---|---:|---|
| `grid/gridFactory.ts` | 42 | `createGridCell`（唯一新格工厂）、`isSlotOccupied`、`findFreeSlot`；id 带时间戳 + 随机后缀 |
| `grid/useSheetGridCells.ts` | 72 | 空位新增 / 指定位置新增 / 复制，统一 `commit()` |
| `useSheetGrid.ts` | 357 → **243** | 行列结构、合并拆分、尺寸、归一化；单元格命令改为组合 `useSheetGridCells` |
| `model/layout/cellTypography.ts` | 90 | **排版唯一实现**：字号、标签缩放、inline 判定、`showLabel` / `labelAlign` / `valueAlign` |
| `model/layout/titleBlock.ts` | 225 → **187** | 删除内联排版计算，改为调用 `resolveCellTypography` |
| `TitleBlockGridEditor.vue` | 846 → **831** | `cellTypography` 改为共享实现；新增 `showLabel` 渲染与标签/文字分别对齐 |

#### 行为修复

- 网格表格此前漏掉 `showLabel` / `labelAlign` / `valueAlign`：隐藏标签时表格仍显示、标签与文字对齐不跟随 —— 现在与图纸预览同源（`grid.spec.ts` 的 `showLabel / labelAlign / valueAlign` 用例锁定）。
- 排版阈值（`labelFont + fontSize + 3.5`、`labelWidth + valueWidth + 4 <= w`）只有一份，B3 快照零差异证明预览侧未变。

#### 度量

| 指标 | B4 后 | B5 前半后 |
|---|---:|---:|
| 模块有效行合计 | 8,057 | 8,125（+68：新模块头/import/命令层） |
| `useSheetGrid.ts` | 357 | **243** |
| `TitleBlockGridEditor.vue` | 846 | **831**（SFC 拆分未做，仍在 allowlist） |
| 最大生产文件 | 1206 | 1206（页面，B8） |
| 模块用例 | 85 | **93**（新增 `grid.spec.ts` 8 条） |
| 全量单测 | 1533 | **1541** |

#### 门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx vitest run src/tools/sheet_template` | ✅ 9 文件 / 93 用例，三份快照零差异 |
| `npx vitest run`（全量） | ✅ 144 文件 / 1541 用例 |
| `npm run build-only` | ✅ |
| oxlint / eslint（模块，58 文件） | ✅ 0 warning / 0 error |
| prettier（改动文件） | ✅ `--write` 后复检 |
| `npx playwright test e2e/sheet-template.spec.ts` | ✅ 8 passed（20.1s） |

#### 剩余（B5 后半）

- `TitleBlockGridEditor.vue` 831 行：拆 `GridToolbar.vue`（工具条 + 缩放）、`GridTable.vue`（表格 / 内联编辑 / 选区框）、`composables/useGridSelection.ts`、`composables/useGridResize.ts`、`gridActions.ts`（18 个动作的注入接口，避免子组件二次转发 emit）；
- 完成后 `TitleBlockGridEditor.vue` 应 ≤120，并从 allowlist 移除。

### 11.12 B5 后半实施记录（2026-11-22）

#### 完成范围

| 新增 / 变更 | 有效行 | 内容 |
|---|---:|---|
| `TitleBlockGridEditor.vue` | 831 → **103** | facade：18 个 emit、动作表、选区组合、provide；模板只剩工具条 + 表格 + 页脚 |
| `grid/GridToolbar.vue` | 145 | 行/列/合并/尺寸/缩放；全部通过注入的 actions 调用 |
| `grid/GridTable.vue` | 423 | 行列头、单元格、内联编辑、空位、选区框、列宽行高拖拽（约 190 逻辑 + 230 样式） |
| `grid/gridContext.ts` | 52 | `SheetGridActions` / `GridSelectionApi` / `SheetGridContext` 与 `SHEET_GRID_KEY` |
| `grid/composables/useGridSelection.ts` | 196 | 选区范围、锚点、拖选、方向键、空位、合并/拆分可用性、外部选中回填 |
| `grid/composables/useGridResize.ts` | 61 | 手柄拖拽 → mm 换算，包在 begin/end 事务里 |

#### 架构要点

- **单层转发**：子组件 `inject` 到 `actions` 后直接调用；facade 只把动作映射成 18 个 emit（页面 API 不变），没有「子组件 emit → facade 再 emit」的二次转发。
- **单一选区真值**：选区只存在 `useGridSelection`，工具条读 `canMerge/canSplit/currentCellId`，表格读 `selection/emptySlots/selectionStyle`，两侧不会各算一份。
- **去重**：表格不再自带 `columnLabel`（改用 `sheetGridLabels`）、不再手写空位扫描（改用选区 composable 的 `findCellAt`）。
- **样式随组件走**：工具条 / 表格的 scoped CSS 一并迁出，facade 只留 `.grid-editor` 与 `.grid-footer`。

#### 度量

| 指标 | B5 前半 | B5 后半 |
|---|---:|---:|
| 模块有效行合计 | 8,125 | 8,259（+134：动作/上下文接口与组件头） |
| 模块生产文件数 | 47 | 52 |
| `TitleBlockGridEditor.vue` | 831 | **103** |
| 最大生产文件 | 1206 | 1206（页面，B8） |
| `maxLines` allowlist | 4 条 | **3 条**（移除 `TitleBlockGridEditor`；`useSheetEditor` 下限 257） |
| 模块用例 | 93 | **98**（新增 `gridToolbar.spec.ts` 5 条） |
| 全量单测 | 1541 | **1546** |

#### 门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx vitest run src/tools/sheet_template` | ✅ 10 文件 / 98 用例，三份快照零差异 |
| `npx vitest run`（全量） | ✅ 145 文件 / 1546 用例 |
| `npm run build-only` | ✅ |
| oxlint / eslint（模块，64 文件） | ✅ 0 warning / 0 error |
| prettier（整个模块） | ✅ 首次检查 10 个文件有历史格式漂移，`--write` 后全模块通过 |
| `npx playwright test e2e/sheet-template.spec.ts` | ✅ 8 passed（21.2s）——工具条/表格拆分后 e2e 锚点全部保持 |

#### 剩余（B6 起）

- `GridTable.vue` 423 行里约 230 行是 scoped CSS，逻辑约 190；`.mini-btn` 在工具条与页面 CSS 各有一份，等 B7 样式前缀化时合并；
- 页面 1206 行（B8 组件化 → ≤150）；
- export/dxf 拆分（B6）、schema 单源（B9）。

### 11.13 B6 实施记录（2026-11-22）

#### 完成范围

| 新增 / 变更 | 有效行 | 内容 |
|---|---:|---|
| `export/useSheetExport.ts` | 73 | facade：DXF 设置、JSON / DXF 单文件导出，组合导入与批量 |
| `export/useSheetExportBatch.ts` | 177 | A 系列勾选、单 DXF 并排 / ZIP、缩放提示 |
| `export/useSheetImport.ts` | 59 | 读文件、schemaVersion 检查、Schema 校验、迁移、写入 |
| `export/sheetDownload.ts` | 20 | 文件名清洗（`/` → `-`）、图幅文件名、文本 / JSON 下载 |
| `export/sheetSchemaValidator.ts` | 16 | Ajv 懒加载 + 错误压行 |
| `dxf/sheetDxf.ts` | 77 | `sheetToDxf` / `sheetToDxfMulti`（块引用 / 多图幅并排） |
| `dxf/dxfWriter.ts` | 71 | writer 初始化、实体写入、图层选择 |
| `dxf/dxfStyle.ts` | 52 | 图层 / 样式 / 块名、cap-height 0.6875、ACI 取色、对齐映射 |

删除根目录 `useSheetExport.ts`（324）与 `sheetDxf.ts`（237），引用改到 `export/`、`dxf/`；架构守卫里 `export/**`、`dxf/**` 不反向依赖 editor/page/grid/canvas 的规则开始真正生效。

#### 关键点

- **DXF 生成不再重复**：`dxfWriter.writeLayoutEntities` 同时服务单图幅（写入 block）与多图幅（写入 writer），靠 `filter` + `layerFor` + `toPoint` 区分；单图幅现在严格按原行为把图框实体放 `SHEET-FRAME-BLOCK`、图签实体放 `SHEET-TITLE-BLOCK`。
- **导入不动半成品**：schemaVersion 不匹配或 Schema 校验失败时只 flash、不写文档；成功后统一走 `mutate`，可撤销。
- **下载细节集中在 `sheetDownload`**：`A3+1/2` 的 `/` 换成 `-`（浏览器会当路径分隔符）；`+` 保留（合法文件名字符）。
- **Ajv 仍懒加载**：schema 编译只在首次导入时发生，首屏不加载。

#### 度量

| 指标 | B5 后 | B6 后 |
|---|---:|---:|
| 模块有效行合计 | 8,259 | 8,334（+75：接口/模块头，实体写入去重抵消部分） |
| 生产文件数 | 52 | 58 |
| 最大生产文件 | 1206 | 1206（页面，B8） |
| `maxLines` allowlist | 3 条 | 3 条（无增长） |
| 模块用例 | 98 | **111**（新增 `export.spec.ts` 13 条） |
| 全量单测 | 1,546 | **1,559** |

#### 门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx vitest run src/tools/sheet_template` | ✅ 11 文件 / 111 用例，三份快照零差异 |
| `npx vitest run`（全量） | ✅ 146 文件 / 1,559 用例 |
| `npm run build-only` | ✅ |
| oxlint / eslint（模块，71 文件） | ✅ 0 warning / 0 error |
| prettier（整个模块） | ✅ |
| `npx playwright test e2e/sheet-template.spec.ts` | ✅ 8 passed（21.7s，导入/导出锚点保持） |

#### 剩余

- B7 样式前缀化（`.sheet-page` 祖先选择器，合并 `.mini-btn` 重复）、B8 页面组件化（1206 → ≤150）、B9 schema 单源 + 删 shim + 清空 allowlist。

### 11.14 B7 实施记录（2026-11-22）

#### 完成范围

| 变更 | 有效行 | 内容 |
|---|---:|---|
| `styles/sheet-page.css` | 114 | 根（含 3 个局部令牌）、页头、提示、草稿条、读值、工作台 |
| `styles/sheet-controls.css` | 215 | 分段选择、字段、复选、按钮、字体行 + 网格工具条样式 |
| `styles/sheet-canvas.css` | 178 | 预览面板、编辑器页签、显示开关、工具条、状态栏、滚动区 |
| `styles/sheet-inspector.css` | 311 | 面板、导出/批量、单元格、校验列表、状态提示 + 3 个媒体查询 |
| `SheetTemplatePage.vue` | 1209 | 一个 scoped 样式块 → 4 个全局样式块 |
| `grid/GridToolbar.vue` | 145 → 106 | 删除 scoped 样式（`mini-btn` 复用页面样式，工具条专属规则迁到 controls） |

删除 `SheetTemplatePage.css`（809）；`maxLines` allowlist 只剩 2 条（页面 + `useSheetEditor` 下限）。

#### 做法与验证

- 用一次性脚本按「顶层规则 / @media」切块，对每条选择器加 `.sheet-page ` 前缀（根规则除外），`:deep(.grid-editor)` / `:deep(.sheet-canvas)` 直接降为后代选择器。
- 按类名分桶：页面骨架 / 表单控件 / 画布 / 检查器；媒体查询跟随检查器。
- 新增 `styles.spec.ts` 守卫：4 个文件且每个 ≤400 行、所有选择器以 `.sheet-page` 开头、禁止 `:deep()` 与 `!important`、`.mini-btn` 基样式只有一份。
- 视觉回归靠 e2e：8 条全过（含画布尺寸、工具条、检查器布局断言），说明前缀化未改变布局。

#### 度量

| 指标 | B6 后 | B7 后 |
|---|---:|---:|
| 模块有效行合计 | 8,334 | 8,282（−52：删除页面 scoped CSS 与工具条重复样式） |
| 生产文件数 | 58 | 61（4 个 CSS 替换 1 个） |
| 最大生产文件 | 1206 | 1209（页面，B8 压到 ≤150） |
| 最大 CSS 文件 | 809 | 311 |
| `maxLines` allowlist | 3 条 | **2 条** |
| 模块用例 | 111 | **115**（新增 `styles.spec.ts` 4 条） |
| 全量单测 | 1,559 | **1,563** |

#### 门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx vitest run src/tools/sheet_template` | ✅ 12 文件 / 115 用例，快照零差异 |
| `npx vitest run`（全量） | ✅ 147 文件 / 1,563 用例 |
| `npm run build-only` | ✅ |
| oxlint / eslint（模块，72 文件） | ✅ 0 warning / 0 error |
| prettier（整个模块） | ✅ |
| `npx playwright test e2e/sheet-template.spec.ts` | ✅ 8 passed（22.8s，全局样式下布局断言全过） |

#### 与计划的差异

| 计划 | 实际 | 原因 |
|---|---|---|
| page 226 / controls 214 / canvas 289 / inspector 122 | 114 / 215 / 178 / 311 | 检查器内容（面板 + 导出 + 批量 + 校验）比预估集中，仍 ≤400 |
| 3 个令牌替换 9 档灰 / 圆角 / 间距 | 只定义令牌（`--sheet-ink-2` / `--sheet-radius` / `--sheet-gap`），未批量替换 | 批量替换会同时改视觉，留给 B8 组件化时逐块替换并逐块验证 |
| 组件 scoped 仅留 SheetCanvas / GridTable ≤120 | SheetCanvas 99、GridTable 230（含表格几何与单元格排版） | GridTable 样式与 DOM 强绑定，等 B8 之后再看是否再拆；当前 423 行 < 500 |
| 页面 ≤150 | 1209 | B8 未做 |

### 11.15 B8 实施记录（2026-11-22）

#### 完成范围

| 新增 / 变更 | 有效行 | 内容 |
|---|---:|---|
| `SheetTemplatePage.vue` | 1209 → **131** | 只留页头、提示、草稿条、工作台编排、状态条、隐藏文件框 |
| `panels/PanelSection.vue` | 40 | 折叠面板：标题 / 提示 / `#sheet-group-*` / aria-label（`收起|展开 + label`） |
| `panels/SheetCanvasPanel.vue` | 146 | 页签、工具条、网格编辑器 / 只读画布、页脚状态 |
| `panels/SheetCellPanel.vue` | 174 | 单元格内容与逐格样式、复制 / 删除 / 新增 |
| `panels/SheetPaperPanel.vue` | 167 | 图幅 + 边距 / 图框两个 section |
| `panels/SheetFontPanel.vue` | 139 | 分区字高 / 图签字高两个 section（props 控制显示） |
| `panels/SheetExportPanel.vue` | 113 | 导入 / JSON / DXF / 批量矩阵 |
| `panels/SheetTitleBlockPanel.vue` | 96 | 模板类型、宽高、位置 |
| `panels/SheetDisplayPanel.vue` | 46 | 元素级显示开关 |
| `panels/SheetIssuesPanel.vue` | 31 | 校验列表（点击定位单元格） |
| `panels/useCanvasPan.ts` | 80 | 滚轮缩放与左键平移，从页面抽出 |
| `editor/editorContext.ts` | 9 | `SHEET_EDITOR_KEY` + `useSheetEditorContext()` |

`maxLines` allowlist 已**清空（0 条）**：全模块最大生产文件是 `model/presets/gb.ts` 484 行，页面 131。

#### 架构要点

- **provide/inject 传编辑器**：页面 `provide(SHEET_EDITOR_KEY, editor)`，面板 `inject` 一次后解构所需 ref / 命令；ref 解构在 setup 顶层，模板仍自动解包，不需要十几层 props。
- **折叠状态下沉到 PanelSection**：每个面板自己持有 `open`，页面不再维护 `groupOpen` 字典；`groupId` 与 aria-label 保持不变，e2e 的 `收起边距图框` / `展开图签模板` 断言原样通过。
- **画布交互独立**：滚轮缩放 / 左键平移收进 `useCanvasPan`，页面不再持有 `panState`。
- **字体面板双段可见性**：同一个组件用 `zone` / `title` props 控制「分区字高」与「图签字高」两个 section，避免复制两份模板。

#### 度量

| 指标 | B7 后 | B8 后 |
|---|---:|---:|
| 模块有效行合计 | 8,282 | 8,245 |
| 生产文件数 | 61 | 72 |
| 最大生产文件 | 1209（页面） | **484**（`gb.ts`） |
| `maxLines` allowlist | 2 条 | **0 条（清空）** |
| 模块用例 | 115 | **120**（新增 `panels.spec.ts` 5 条） |
| 全量单测 | 1,563 | **1,568** |

#### 门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx vitest run src/tools/sheet_template` | ✅ 13 文件 / 120 用例，快照零差异 |
| `npx vitest run`（全量） | ✅ 148 文件 / 1,568 用例 |
| `npm run build-only` | ✅ |
| oxlint / eslint（模块，84 文件） | ✅ 0 warning / 0 error |
| prettier（整个模块） | ✅ |
| `npx playwright test e2e/sheet-template.spec.ts` | ✅ 8 passed（30.5s，面板标题 / 折叠 aria / 画布 / 批量全过） |

#### 与计划的差异

| 计划 | 实际 | 原因 |
|---|---|---|
| 9 个 section 组件 | 8 个面板（图幅+边距合并、两段字体合并） | 保持同域内聚，单文件仍 ≤174 |
| `PanelSection` 只做壳 | 同时承接折叠状态与 aria 契约 | 页面因此不再需要 `groupOpen` / `toggleGroup` |
| 校验面板可折叠 | 固定展开（`collapsible=false`） | 原页面本来就没有校验面板的折叠按钮 |

### 11.16 B9 实施记录（2026-11-22）· 收尾

#### 完成范围

| 变更 | 内容 |
|---|---|
| `schema/sheetTemplate.schema.json` | 唯一 Schema 真源；`template.required` 补 `bindingEdge`，`styles.textStyles` 要求 `title/body/note/label/zone` |
| `export/sheetSchemaValidator.ts` | 改为 `import ... from '../schema/sheetTemplate.schema.json'`，运行时直接读真源 |
| 删除 `sheetTemplateSchema.ts` | 212 行手写副本（与 JSON 逐字段一致，已核对） |
| 删除 `sheetTemplate.ts` | 45 行过渡 shim；21 个文件的 import 由 codemod 改到 `model/*`（运行时 → 对应模块，类型 → `model/types/*` 或 `grid/presets`） |
| 删除 `docs/assets/sheet-template.schema.json` / `-sample.json` | v1 过期副本，无引用 |
| 文档 | `docs/2026-11-08-sheet-template-tool.md` 更新 schema 路径与代码目录树；`public/docs/sheet_template/tech.md` 新增「代码结构 + 单源约定」 |
| 架构守卫 | 新增「schema 只有一份 + shim/旧副本不存在」断言 |

#### 度量

| 指标 | B8 后 | B9 后 |
|---|---:|---:|
| 模块有效行合计 | 8,245 | **7,969**（删 shim 45 + schema 212，import 拆分略增） |
| 生产文件数 | 72 | **70** |
| 最大生产文件 | 484 | **484**（`gb.ts`） |
| `maxLines` allowlist | 0 条 | **0 条** |
| 模块用例 | 120 | **121**（新增 schema 单源守卫） |
| 全量单测 | 1,568 | **1,569** |

#### 门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx vitest run src/tools/sheet_template` | ✅ 13 文件 / 121 用例，快照零差异 |
| `npx vitest run`（全量） | ✅ 148 文件 / 1,569 用例 |
| `npm run build-only` | ✅ |
| oxlint / eslint（模块，82 文件） | ✅ 0 warning / 0 error |
| prettier（整个模块） | ✅ |
| `npx playwright test e2e/sheet-template.spec.ts` | ✅ 8 passed（21.8s） |

#### 收尾状态

B0–B9 全部完成。计划从 `SheetTemplatePage.vue` 1206 + `sheetTemplate.ts` 2345 的双巨文件，收敛为 70 个生产文件、最大 484 行、allowlist 为空的模块；三条守卫（500 行 / 架构边界 / 样式前缀）继续防回归。

### 11.17 后续可选（已执行两项 + 一项实测结论）

#### 11.17.1 E2E 补 4 条（已完成）

| 用例 | 断言 |
|---|---|
| 导入：v2 JSON 恢复文档，旧版 JSON 被拒绝 | 导出 → 改宽 181 → `setInputFiles` 导入 → 宽回到 200；`schemaVersion:1` 只提示、文档不变 |
| 撤销 / 重做 | 预览页改上边距 12 → 点空白 → `Ctrl+Z` 回原值（toast「已撤销」）→ `Ctrl+Shift+Z` 回 12（「已重做」） |
| 草稿：刷新保留 / 坏草稿只提示 | 左边距 12 → 等草稿写入 → 刷新后仍 12；改 999 → 刷新出现 `.draft-notice`、文档为默认 25；点「忽略」后提示消失且 storage 清空 |
| 单文件下载 | JSON 文件名 `sheet-A2-landscape.json` 且 `schemaVersion===2`；DXF 文件名 `sheet-A2-landscape.dxf`，内容含 `SHEET-FRAME` / `SHEET-TITLE` |

实现细节：草稿等待用 `page.waitForFunction` 轮询 `dls.sheet-template.v2`，替代固定 `waitForTimeout`（避免 flaky，也消掉 `playwright/no-wait-for-timeout` 警告）。E2E 8 → **12**。

#### 11.17.2 `gb.ts` 按区域拆 4 份（已完成）

| 文件 | 有效行 |
|---|---:|
| `model/presets/gb.ts`（组合） | 13 |
| `gb/changeArea.ts` | 131 |
| `gb/signatureArea.ts` | 115 |
| `gb/otherArea.ts` | 137 |
| `gb/nameArea.ts` | 115 |

44 个单元格逐一搬移、注释保留；`gbTitleBlockCells()` 返回四段拼接。三份布局快照零差异，`model.presets.spec.ts` 全过。**未转 JSON**：会丢注释与结构校验。

#### 11.17.3 `issues` 去抖：实测后决定不做

用临时基准（500 次 `validateTemplate`，39 个解析后的单元格）：

```text
validateTemplate avg: 0.017 ms
```

单帧预算 16ms，一次校验占 **0.1%**；拖动列宽时每帧重算也远低于阈值。结论：**不去抖**，也不做「拖动冻结」，避免给校验徽章引入滞后状态。

#### 11.17.4 `GridTable` 样式：维持现状

423 行 = template 88 + script 188 + style 169，已 <500；样式与表格几何强绑定，拆出去只换位置不降复杂度。触发条件：文件涨到 480+，或新增表格能力（冻结表头等）。

#### 最终度量（含可选两项）

| 指标 | B9 后 | 本次后 |
|---|---:|---:|
| 模块有效行合计 | 7,969 | 7,996（+27：gb 分片的文件头与 import） |
| 生产文件数 | 70 | **74** |
| 最大生产文件 | 484 | **448**（`SheetCanvas.vue`） |
| `maxLines` allowlist | 0 条 | 0 条 |
| 模块用例 | 121 | 121 |
| 全量单测 | 1,569 | 1,569 |
| E2E | 8 | **12** |

#### 门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx vitest run src/tools/sheet_template` | ✅ 13 文件 / 121 用例，快照零差异 |
| `npx vitest run`（全量） | ✅ 148 文件 / 1,569 用例 |
| `npm run build-only` | ✅ |
| oxlint / eslint（模块 86 文件 + e2e） | ✅ 0 error；e2e 的 `waitForTimeout` 警告已消除 |
| prettier（模块 + e2e） | ✅ |
| `npx playwright test e2e/sheet-template.spec.ts` | ✅ **12 passed**（29.5s） |
