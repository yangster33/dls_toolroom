# 2026-11-23 · 出图内核「原生抽取 → 触发式下沉」计划

> 状态：**M0（b1–b4）与后续 A/B 均已于 2026-11-23 落地**，见 §13、§14；当前状态总览见 §15。
> 剩余 M1（下沉）与 M2（tool28 / GIS 接入）未启动，按 §7 触发。
> 本文件不含代码改动，实施按 §8 批次另起提交，一批一提交。
> 关联：[工具 27 重构计划](2026-11-21-tool-27-under-500-lines-refactor-plan.md)（已完工）、
> [工具 28 拆行计划](2026-11-20-tool28-under-500-lines-plan.md)（结构 P0–P8 已完成、业务开发中）、
> [工具 28 架构评审](../docs/2026-11-20-tool28-architecture-review.md)、
> [GIS/光缆出图调研](../docs/2026-11-20-gis-optical-cable-dxf-research.md)、
> [多选地基实施记录](../docs/2026-11-20-room-layout-multiselect-step.md)

## 0. 已确认决策

| # | 决策 | 落地口径 |
|---|---|---|
| D1 | **两段式**：先在 tool27 内原地抽出 `plot/`，等第二个真实消费方（tool28 出图 / GIS 传输绘制）落地前再整目录下沉到 `src/tools/shared/sheet/` | 本计划只做第一段；第二段见 §8 M1，触发条件见 §7 |
| D2 | **契约先行**：`SheetPage` v1 必须现在定死，`world` / `scale` 以**可选字段**出现在载荷里 | §5；tool27 今天不填，消费端按 `mm / y-down / scale=1` 兜底，因此将来补齐不是破坏性变更 |
| D3 | **不预埋能力**：分幅、块库、图层注册表、DXF 导入一律不做，等消费方拿真实需求来换 | §9「不做」 |
| D4 | 目录名暂定 **`plot/`**（出图），下沉后为 `src/tools/shared/sheet/` | 名字会一路带过去，改动成本随文件数增长，实施前确认（§10 Q1） |
| D5 | **本次一行不碰 tool28** | tool28 的多选基座、选择编码、逐字段面板都还在动；本计划的文件全在 `sheet_template/**` 与新增 `plot/**` |
| D6 | **下沉是接入的前置动作**，不是接入后的清理：第二个消费方落地前先搬，**禁止**为跨工具 import 开守卫白名单、禁止深路径引用 | §6 守卫规则 |
| D7 | 只搬结构、不改行为：搬完 **3 组单测快照逐字零差异**，DXF 输出格式、JSON schema、UI 文案与 e2e 锚点不变 | §8 门禁 |
| D8 | **每个文件有效行 < 500 是硬约束**：`plot/**` 自动纳入现有 `maxLines` 棘轮，`ALLOW` 必须保持为空、不许新增豁免；目标区间 150–450，任一文件到 400 即拆 | §4.1、§8 门禁 |
| D9 | **契约要有真实出口**：tool27 导出检查器提供「图纸页」按钮，产物 `sheet-<幅面>-<方向>.page.json`；出口只是调用 `toSheetPage()`，不新增内核能力 | §14.1 |
| D10 | **消费参考实现放 `scripts/`，不进内核也不进 `shared/`**：内核导出面保持 43 个名字不动，渲染/变换逻辑由消费方各自持有 | §14.2 |

## 1. 一页结论

| # | 结论 | 证据 |
|---|---|---|
| A | tool27 已完工且状态干净：`sheetTemplate.ts` 已删除、schema 单源、`maxLines` allowlist 为空，当前分支工作区 0 改动 | §2；`git status` 为空 |
| B | 「出图内核」现有 **15 个文件 / 1,520 有效行**，全部是纯函数，最大文件 253 行，天然满足 <500 行护栏 | §2.1 |
| C | 内核边界上有 **3 个泄漏点**（`grid` / `sheetView` / `presets/textStyles`），不处理则「后搬」会变成动手术 | §2.2 |
| D | tool27 的模型层**没有**「比例」「图框内可视区」概念：`SheetLayout` 只有 `paper/frame/titleBlock`，图签里的「比例」只是一个空格子文本 | §3 |
| E | tool28 的导出里已有一份**手写的图框替身**（420mm 白条 + 3 行固定字号），这是当前唯一的分裂点 | §3 |
| F | 内核下沉的机械成本 ≈ **0.5 天**（纯函数、无 vue、无工具依赖），前提是 §6 的守卫现在就落地 | §6、§8 |

## 2. 度量基线（2026-11-23 实测）

### 2.1 候选内核文件与有效行

有效行口径同 `__tests__/helpers/effectiveLines.ts`（非空、非 `//`、`/* */`、`*`、`<!-- -->`）。
| 现路径 | 有效行 | 去向 |
|---|---:|---|
| `model/types/model.ts` | 165 | `plot/types/model.ts` |
| `model/types/layout.ts` | 73 | `plot/types/layout.ts` |
| `model/paper.ts` | 90 | `plot/paper.ts` |
| `model/text.ts` | 31 | `plot/text.ts` |
| `model/presets/textStyles.ts` | 19 | `plot/textStyles.ts`（并入） |
| `model/layout/index.ts` | 66 | `plot/layout/index.ts` |
| `model/layout/frame.ts` | 253 | `plot/layout/frame.ts` |
| `model/layout/titleBlock.ts` | 220 | `plot/layout/titleBlock.ts` |
| `model/layout/entities.ts` | 54 | `plot/layout/entities.ts` |
| `model/layout/cellTypography.ts` | 90 | `plot/layout/cellTypography.ts` |
| `model/grid/gridModel.ts` | 168 | **拆**：`gridToAbsoluteCells` / `resolveTitleBlockCells` 与 2 个私有 helper → `plot/layout/resolveCells.ts`（实测 57 行）；其余留 `model/grid/`（实测 113 行） |
| `sheetView.ts` | 90 | **拆**：`isGroupVisible` + `ViewState` → `plot/visibility.ts`（实测 13 行）；`VIEW_TREE` 等留 `sheetView.ts` |
| `dxf/sheetDxf.ts` | 78 | `plot/dxf/sheetDxf.ts` |
| `dxf/dxfWriter.ts` | 71 | `plot/dxf/dxfWriter.ts` |
| `dxf/dxfStyle.ts` | 52 | `plot/dxf/dxfStyle.ts` |
| **合计** | **1,520** | 切出 `resolveCells` / `visibility`、并入 `textStyles`、新增 `contract` / `index` 后，`plot/` 约 **1,520 行 / 17 个生产文件**，最大 253 行（净增≈0：`gridModel`、`sheetView` 被切出的部分挪进 `plot/`，其余留在原处） |

### 2.2 三个泄漏点（必须随本批处理）

| 泄漏 | 位置 | 现状 | 处置 |
|---|---|---|---|
| 网格域耦合 | `model/layout/titleBlock.ts:8` → `../grid` | 内核只需要「从网格算出单元格」，却拖进整条网格编辑链（增删行列、合并、迁移、同步） | 只把 `gridToAbsoluteCells` / `resolveTitleBlockCells` 及其 2 个私有 helper 切进 `plot/layout/resolveCells.ts`；网格编辑命令留在 `model/grid/` |
| 视图域耦合 | `dxf/dxfWriter.ts:9` → `../sheetView` | DXF 只用一个纯函数 `isGroupVisible` + 一个 `ViewState` 类型，却依赖着 UI 视图树文件 | `plot/visibility.ts` 持有实现；`sheetView.ts` 改为从 `./plot` re-export，UI 侧 import 路径不变 |
| 预设域耦合 | `model/layout/frame.ts:8` → `../presets/textStyles` | 纯样式表混在「模板预设数据」目录里 | `plot/textStyles.ts`；`presets/index.ts` 改从 `./plot` 取 `DEFAULT_TEXT_STYLES` / `textStylesFor` |

引用点已全部清点（含定义、类型导入与测试）：`isGroupVisible` 12 处、`resolveTitleBlockCells` 16 处。全部可通过「实现搬家 + 薄壳 re-export」保持外部 import 路径不变，不需要改 UI 或测试断言。

### 2.3 现有护栏与验收资产

| 资产 | 位置 | 用途 |
|---|---|---|
| 生产文件 ≤500 有效行（allowlist 已空） | `__tests__/maxLines.spec.ts` | 新增 `plot/**` 自动纳入 |
| 分层/边界守卫 7 条 | `__tests__/architecture.spec.ts:60-160` | 本计划扩到 10 条（§6） |
| 布局几何快照 | `__tests__/__snapshots__/model.layout.spec.ts.snap`（54 KB） | 搬完逐字零差异 |
| 预设几何快照 | `__tests__/__snapshots__/model.presets.spec.ts.snap`（39 KB） | 同上 |
| DXF 归一化快照 | `__tests__/__snapshots__/dxf.spec.ts.snap`（52 KB） | 同上（剔除组码 `5/330/$HANDSEED`） |
| 单测 121 例 / e2e 12 条 | `src/tools/sheet_template/__tests__`、`e2e/sheet-template.spec.ts` | 全绿为每批门禁 |

## 3. 为什么现在抽：缺的到底是什么

| 缺口 | 现状 | 结论 |
|---|---|---|
| 图框/图签规则 | tool27 已完整（GB 幅面、装订边、对中、分区、三套图签、字高系列） | **零行需要重写**，只差一个稳定入口 |
| 比例（1:50 / 1:500） | 模型里没有；图签「比例」只是空格子文本（`model/presets/gb/otherArea.ts:32`） | 新增契约字段，不是新增图框逻辑 |
| 图框内可视区 | `SheetLayout` 只有 `paper/frame/titleBlock` | 新增 `contentArea`（约 10 行，保守矩形） |
| 消费者 | tool28 导出里手写 420mm 白条（`src/tools/room_layout/export.ts:237-252`） | 未来替换点；本计划不碰 |
| GIS 需求 | 参数化幅面/比例 + 分幅；参考调研 §9.2 | 触发下沉（§7） |

**判断**：现在抽的不是「新能力」，而是「把已经能用的图框规则封成一个有契约、有边界的模块」。因此不需要等任何业务完成。

## 4. 目标结构

括号内为**有效行**：已存在的文件是当前实测值，新增文件是预算上限；硬约束与拆分线见 §4.1。

```text
src/tools/sheet_template/
  plot/                                  # 出图内核（候选下沉模块）
    index.ts                    ≤60      # 唯一对外入口，导出面固定（§6.2）
    contract.ts                 ≤110     # SheetPage v1 + toSheetPage + contentAreaOf（实测 97）
    README.md                   ≤30      # 边界说明：可下沉、新增能力需消费方证明
    types/model.ts              165
    types/layout.ts              73
    paper.ts                     90
    textStyles.ts                19
    text.ts                      31
    visibility.ts        ≤45             # isGroupVisible + ViewState
    layout/index.ts              66
    layout/frame.ts             253
    layout/titleBlock.ts        220
    layout/entities.ts           54
    layout/cellTypography.ts     90
    layout/resolveCells.ts ≤60           # 从 gridModel 切出
    dxf/sheetDxf.ts              78
    dxf/dxfWriter.ts             71
    dxf/dxfStyle.ts              52
    __tests__/
      contract.spec.ts          ≤150
      boundary.spec.ts          ≤120
```

搬走后原地保留（**不搬**）：`editor/**`、`grid/**`、`panels/**`、`page/**`、`canvas/**`、`presets/**`（模板数据）、`validate/**`、`export/**`、`SheetCanvas.vue`、`SheetTemplatePage.vue`、`schema/**`。

### 4.1 行数约束（硬）

| 项 | 规定 |
|---|---|
| 口径 | 有效行 = 非空、非 `//` / `/* */` / `*` / `<!-- -->` 注释行，`<template>/<script>/<style>` 全部计入（同 `__tests__/helpers/effectiveLines.ts`） |
| 扫描范围 | `maxLines.spec.ts` 的 `ROOT = src/tools/sheet_template`，按 `.ts/.vue/.css` 递归，跳过 `__tests__`、`__snapshots__` → **`plot/**` 自动纳入，无需改脚本** |
| 硬上限 | **500**，且 `ALLOW` 必须保持为空：**不允许为任何新文件登记豁免或基线** |
| 目标区间 | 150–450；最小 60（避免碎片化，沿用 tool27 计划 §4.3 的取舍） |
| 触发拆分线 | **达到 400 即拆**，不等到 500（给后续需求留余量） |
| 现状 | 现有最大 253（`layout/frame.ts`），15 个文件全部 ≤253；新增文件预算：`contract.ts` ≤90、`index.ts` ≤60、`resolveCells.ts` ≤60、`visibility.ts` ≤45、`contract.spec.ts` ≤150、`boundary.spec.ts` ≤120（测试不在扫描内，同样按 ≤500 人工守住） |
| 超出时的拆法 | `frame.ts` 按「纸张边界 / 图框线 / 对中符号 / 分区标记与编号」四段拆；`titleBlock.ts` 按「外框 + 单元格边框」与「单元格文字排版」两段拆。**禁止**靠压行数（删注释、合并语句）达标 |
| `index.ts` 例外 | 不受「最小 60」限制（barrel 天然短），但仍受 500 上限与 §6.1 第 3 条导出面白名单约束 |

依赖方向（单向）：

```text
页面 / 面板 / 画布 / editor / grid / validate / export
        │  只允许 import './plot'（入口）
        ▼
      plot/**  ── 只允许 import 自身子目录 + node 内置 + @tarikjabiri/dxf
```

## 5. 契约 v1：`SheetPage`

### 5.1 形状

```ts
// plot/contract.ts
export const SHEET_PAGE_VERSION = 1

export interface SheetPage {
  format: 'dls.sheet-page'
  version: 1
  /** 纸面单位恒定 mm；坐标原点 = 纸张左上角；y 向下 */
  unit: 'mm'
  axes: 'y-down'

  paper: LayoutRect                       // 纸张矩形（0,0,w,h）
  frame: LayoutRect                       // 图框线矩形
  titleBlock: LayoutRect                  // 图签矩形（窄幅面下可能被等比缩小）
  contentArea: LayoutRect                 // 保守内容区（与图签不相交）
  contentBounds: LayoutRect               // 图框全内区（= frame，供分幅/L 形内容区使用）

  entities: {
    lines: LayoutLine[]
    texts: LayoutText[]
    rects: LayoutShape[]
    cells?: LayoutCell[]                  // 图签单元格，消费方可忽略
  }

  provenance: {
    tool: 'sheet_template'
    templateId: string
    templateVersion: number               // 取 template.schemaVersion
    bakedAt: string                       // ISO 时间
  }

  /** 可选：来源世界坐标。tool27 缺省不填 = 纸面直出 */
  world?: {
    unit: 'mm' | 'm'
    axes: 'y-down' | 'y-up'
    crs?: { epsg: number; centralMeridian?: number }
    northAngle?: number
  }
  /** 可选：比例分母，缺省 1（1:1） */
  scale?: number
}
```

### 5.2 `contentArea` 计算规则（v1）

```
band = titleBlock 与 frame 的贴合方向（下 / 上 / 左 / 右，容差 0.01mm）
contentArea =
  下贴合：{ x: frame.x, y: frame.y, w: frame.w, h: titleBlock.y - frame.y }
  上贴合：{ x: frame.x, y: titleBlock.y + titleBlock.h, w: frame.w,
            h: frame.y + frame.h - (titleBlock.y + titleBlock.h) }
  左/右贴合且非上下：不缩减（图签占角，内容区仍取 frame）
  无贴合（图签在图框内悬浮）：不缩减
宽度或高度 ≤ 0 时退回 frame
```

- **保守优先**：图签在右下时按「整条底带」扣除（A3 横 385×277 → 385×221），宁可少放 20%，也不让内容钻到图签底下；
- L 形真实内容区留到分幅需求出现时再做，届时用 `contentBounds` + 图签多边形求差，不改字段；
- 不变量（测试断言）：`contentArea ⊆ frame`、`contentArea ∩ titleBlock = ∅`、宽高 > 0。

### 5.3 测试向量（实测值，供 `contract.spec.ts` 直接用）

| 幅面 | 方向 | paper | frame | titleBlock（默认 180×56 右下） | contentArea |
|---|---|---|---|---|---|
| A3 | 横 | 420×297 | x25 y10 w385 h277 | x230 y231 | x25 y10 w385 **h221** |
| A4 | 横 | 297×210 | x25 y5 w267 h200 | x112 y149 | x25 y5 w267 **h144** |
| A3+1/2 | 横 | 630×297 | x25 y10 w595 h277 | x440 y231 | x25 y10 w595 **h221** |

### 5.4 入口签名

```ts
export function toSheetPage(template: SheetTemplate, options?: {
  tool?: string
  world?: SheetPage['world']
  scale?: number
}): SheetPage

export function contentAreaOf(frame: LayoutRect, titleBlock: LayoutRect): LayoutRect
```

约束：纯函数、不修改入参（深拷贝）、输出可直接 `JSON.stringify`（无函数、无 `undefined`，可选字段缺省时**不出现**）、**同一 `bakedAt` 下两次调用深相等**（`bakedAt` 可注入，见 §13.5）。

## 6. 边界规则（本计划的关键投资）

### 6.1 守卫（规则 1、3 随内核走；规则 2 在工具侧）

守卫文件按「跟着谁走」分两处，下沉时内核那部分原样带走：

| 规则 | 位置 | 何时启用 |
|---|---|---|
| 1. `plot/**` import 白名单（只允许内核内部相对路径 + `@tarikjabiri/dxf`，禁 `vue`/`@/`） | `plot/__tests__/boundary.spec.ts` | b3 ✅ |
| 3. `plot/index.ts` 导出面固定（逐字比对；根目录只许一个入口） | `plot/__tests__/boundary.spec.ts` | b3 ✅ |
| 2. 工具内其他文件（含测试）访问内核只允许 `./plot`（禁深路径） | `__tests__/architecture.spec.ts` | b4 ✅ |

### 6.2 `plot/index.ts` 导出面（v1 固定：43 个名字 / 9 组）

> b3 先按「内核自身需要」定了 26 个名字；b4 薄壳化时按**真实消费方**补齐到 43 个
> （主要是模板模型类型、纸面工具与 DXF 样式函数）。守卫逐字锁定这 43 个，多一个少一个都红。

```ts
// 模板模型类型（12）
export type { GridCell, GridTrack, Margins, Orientation, PaperSize, SheetDocument,
              SheetTemplate, TextAlign, TextVAlign, TitleBlockCell, TitleBlockGrid, ValidationIssue }
// 布局模型类型（6）
export type { LayoutCell, LayoutLine, LayoutRect, LayoutShape, LayoutText, SheetLayout }
// 纸面（7 + 1）
export { defaultMargins, formatPaper, isLandscapeOnlyPaper, normalizePaperOrientation,
         paperDimensions, recommendedFontSizes, snapToSeries }
export { textStylesFor }
// 文本与单元格排版（2）
export { measureTextWidth }
export { resolveCellTypography }
// 网格 → 单元格（2）
export { gridToAbsoluteCells, resolveTitleBlockCells }
// 可见性（2）
export { isGroupVisible }  export type { ViewState }
// 布局装配（1）
export { buildSheetLayout }
// 图纸页契约（4）
export { SHEET_PAGE_VERSION, contentAreaOf, toSheetPage }  export type { SheetPage }
// DXF 写出（6）
export { aciColor, dxfTextHeight, frameLayerFor }
export { sheetToDxf, sheetToDxfMulti }  export type { DxfRenderOptions }
```

### 6.3 为什么这三条是「后搬 0.5 天」的唯一保证

- 没有第 1 条：某天有人在 `layout/frame.ts` 里 `import` 了一个 UI 工具，搬目录时就变成双向依赖；
- 没有第 2 条：`editor/` 深路径引用内核子文件，搬完要逐个改，漏一个就是编译不过；
- 没有第 3 条：入口逐渐变成「什么都能拿」的第二个 barrel（`useSheetEditor.ts` 曾返回 108 个扁平成员的教训，见 tool27 计划 §3.2）。

## 7. 下沉触发条件（M1 的开关）

满足**任一**即启动下沉（`plot/` → `src/tools/shared/sheet/`）：

1. tool28 出图需求启动，且需要**参数化**图框（改幅面/边距/图签内容），不是只消费一张烘焙好的图纸页；
2. GIS / 传输绘制工具立项（其必然需要参数化 + 分幅）；
3. 消费方超过两个（tool28、GIS 之外又出现新工具），或图框规则变更频率上升到「多份快照同时对不上」。

**硬规则**：触发时**先搬、后接**。禁止以任何形式（白名单、相对路径、别名）让消费方在搬迁前引用 `sheet_template/plot/**`。

## 8. 批次与门禁

每批独立可验收，任一时刻 `main` 保持全绿；**不改** JSON schema、DXF 输出格式、UI 文案、e2e 锚点。

| 批次 | 内容 | 退出条件 |
|---|---|---|
| **M0-a 契约** | 本文件 §5 定稿（含 `contentArea` 规则与测试向量）；不改代码 | 本文档评审通过 |
| **M0-b1 目录与类型** ✅ 2026-11-23 · `d644261` | 建 `plot/`；搬 `types/*`、`paper.ts`、`text.ts`、`presets/textStyles.ts`（19 行，必须同批搬，否则 `frame.ts` 搬进 `plot/` 后反向依赖 `presets/`）、`layout/{index,frame,titleBlock,entities,cellTypography}.ts`；修全部 import | 已完成：121 例全绿、3 组快照零差异、`vue-tsc` 通过 |
| **M0-b2 泄漏点** ✅ 2026-11-23 · `0bfc955` | 切 `resolveCells.ts`（`gridModel` 瘦身）+ 并入 `visibility.ts` + `sheetView.ts` 变 re-export 薄壳 | 已完成：同上，`grid.spec` / `editor.spec` 全绿 |
| **M0-b3 内核成型 + 契约** ✅ 2026-11-23 · `6979fc9` | 搬 `dxf/{sheetDxf,dxfWriter,dxfStyle}.ts` 进 `plot/dxf/`；`contract.ts` + `index.ts` + `plot/README.md` + `__tests__/contract.spec.ts` + `__tests__/boundary.spec.ts`；守卫规则 **1、3** | 已完成：134 单测全绿、快照零差异、契约 9 例 + 边界 4 例、e2e 12/12 |
| **M0-b4 薄壳化** ✅ 2026-11-23 · `7b8e867` | 页面/画布/editor/validate/export/grid/presets/测试全部改走 `./plot` 入口；删旧深路径引用；守卫规则 **2** | 已完成：135 单测、e2e 12/12、`build-only` 通过 |
| **M1 触发式下沉** | `git mv src/tools/sheet_template/plot src/tools/shared/sheet`；改 import 前缀；把 §6 第 1/2/3 条守卫迁到 `shared/sheet/__tests__`；tool27 侧改为「禁止反向引用工具内部」 | 搬迁提交内快照零差异；允许外部工具 import `shared/sheet` |
| **M2 消费方接入**（不在本计划实施） | ① tool28：`export.ts` 用 `plot` 的 `contentArea` + 双层变换替换 420mm 白条；② GIS：`compose()` + 分幅 | 见 §9 |

固定门禁（每批边界）：

```bash
npm run type-check
npx vitest run src/tools/sheet_template/__tests__/maxLines.spec.ts   # 单文件 <500，ALLOW 为空
npx vitest run src/tools/sheet_template
npx playwright test e2e/sheet-template.spec.ts
npm run lint:check
npm run build-only          # M0-b1 / M0-b4 / M1 边界
```

每批交付说明必须附一张实测表：`plot/` 的**文件数 / 最大文件及行数 / 总有效行**，以及 `ALLOW` 是否仍为空。超过 400 的文件同批说明拆分计划。

提交粒度：`refactor(sheet-template): …`，一批一提交；行为修复单独 `fix(...)`。

### 8.1 工作量

| 批次 | 估时 | 备注 |
|---|---|---|
| M0-a | 0.5 天 | 纯文档 |
| M0-b1 | 0.5 天 | 以 `git mv` + import 修正为主 |
| M0-b2 | 0.5 天 | 3 个泄漏点，涉及约 12 处 import |
| M0-b3 | 0.5 天 | 新增约 250 行（契约 + 入口 + 2 个测试 + 守卫） |
| M0-b4 | 0.5 天 | 机械替换入口 |
| **合计** | **2.5 天** | 不含 M1（0.5 天）与 M2 |

## 9. 明确不做

| 不做 | 理由 |
|---|---|
| 统一两种画布坐标/视图实现 | tool27 是纸面 CSS 缩放 + 滚动；tool28 是 viewBox + 屏幕恒定线宽（30+ 处 `non-scaling-stroke`）。强行统一收益为 0、回归面极大 |
| 现在建 `src/tools/shared/sheet/` | 只有一个消费方时抽公共模块，会抽错（先例：tool28 架构评审「等消费方出现」） |
| 分幅、块库、图层注册表、DXF 导入 | 无真实需求；GIS 立项后按需追加，避免预埋 |
| 搬 `editor/**`、`grid/**`、`presets/**`（模板数据）、`validate/**` | 这些是 tool27 的编辑资产，不是出图能力 |
| 改 JSON schema / DXF 格式 / e2e 锚点 | 对外契约，一次性冻结 |
| 碰 tool28 任何文件 | 其多选基座、选择编码仍在演进（`#edge:i` / `#vertex:i` 尚有 13 处，逐字段多值面板未做） |

## 10. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 搬完快照有差异 | 图框几何漂移，且极难定位 | 一批一只做「移动」，先零差异再改实现；快照不允许重录（重录需单独说明并给出理由） |
| `plot/index.ts` 变成大 barrel | 重演 `useSheetEditor` 108 成员的问题 | §6.1 第 3 条守卫锁导出面；新增导出必须改白名单并写理由 |
| 泄漏点处理不彻底（还有隐式依赖） | 后搬时返工 | `boundary.spec.ts` 扫源码而不是靠 review；`plot/**` 内禁止 `@/` 与 `vue` |
| 契约字段先加后用 | 被批「预埋」 | `world`/`scale` 可选且**不写任何运行时逻辑**；tool27 不填，消费端兜底 |
| `contentArea` 保守矩形导致白边 | GIS 分幅每张少覆盖约 20% 高度 | 同时输出 `contentBounds`（=frame）；分幅需求出现时用 L 形求差，不改字段 |
| 下沉时 tool28 正在开发 | 合并冲突 | M1 只动 `sheet_template/plot` 与 `shared/sheet`，不碰 tool28；tool28 接入放到 M2 单独小提交 |
| 搬运 + 新增契约让某个文件逼近上限（如 `frame.ts` 253 → 400+） | 一旦超 500 就要么进 allowlist（棘轮破口）要么临时拆 | §4.1 的 **400 拆线**；每批跑 `maxLines` 并附行数表；禁止靠压缩注释/合并语句达标 |
| 守卫过严影响测试 | 测试也在 `plot/__tests__` 内，扫描需跳过 | `boundary.spec.ts` 跳过 `__tests__`、`__snapshots__`（沿用 `maxLines.spec.ts` 的 walk 口径） |

## 11. DoD

- [x] `plot/` 17 个生产文件**全部 ≤500 有效行**（最大 253，无一个到 400 触发线），`ALLOW` 仍为空、无新增豁免；总有效行 **1,472**，实测表见 §13.3 / §13.6；
- [x] `plot/**` 对 `vue`、`@/`、工具内其他目录的 import 为 **0**（`boundary.spec` 守卫）；
- [x] 工具内其他目录对 `plot/**` 的深路径引用为 **0**（`architecture.spec` 守卫）；
- [x] `plot/index.ts` 导出面与 §6.2 清单逐字一致（43 个名字，`boundary.spec` 锁定）；
- [x] `toSheetPage` 契约测试覆盖：结构、A3/A4/A3+1/2 三组向量、`contentArea` 三条不变量、深拷贝、可序列化、同一 `bakedAt` 下深相等（9 例）；
- [x] 3 组单测快照（layout / presets / dxf）零差异，e2e 12 条断言不变；
- [x] 单测 121 → **135**，e2e 12 条保持全绿；
- [x] `SheetCanvas.vue` / `useSheetEditor` / `validate/**` 不再直接引用 `model/layout`、`dxf/*`（全部经 `./plot`）；
- [x] `plot/README.md` 写明「本目录可下沉；新增能力需第二个消费方证明」。

## 12. 原待确认项（已全部结案）

| # | 问题 | 结论 | 依据 |
|---|---|---|---|
| Q1 | 内核目录名 `plot/` / `core/` / `sheet_core/`？ | **`plot/`** | b1 已按此落地（`d644261`）；下沉后为 `src/tools/shared/sheet/` |
| Q2 | 契约字段 `world` / `scale` 现在就进载荷，还是等第一个消费方？ | **现在就进（可选、不写逻辑）** | `contract.ts` 已实现；缺省不落键，补齐非破坏性（§13.5） |
| Q3 | b1～b4 一次评审还是每批评审？ | **每批一个提交** | `d644261` / `0bfc955` / `6979fc9` / `7b8e867` 四提交，另加三条 docs 提交 |

## 13. 实施记录

### 13.1 b1（2026-11-23 · `d644261`）· 目录与类型

- 搬 10 个文件到 `plot/`；脚本按「旧路径解析 → 新位置重算相对路径」改写 **48 个文件 / 69 行**，无一行逻辑改动。
- `plot/layout/titleBlock.ts` 对网格的依赖暂指向 `../../model/grid`（b2 切走）。
- 搬迁后 `model/types/`、`model/layout/` 成为空目录，已删除。
- 门禁：121 单测全绿、3 组快照零差异、`maxLines` 3 例全绿（`ALLOW` 仍空）、`vue-tsc` 通过。

### 13.2 b2（2026-11-23 · `0bfc955`）· 三个泄漏点

| 项 | 结果 |
|---|---|
| 新增 `plot/layout/resolveCells.ts` | 57 行（`gridToAbsoluteCells` / `resolveTitleBlockCells` + 2 个私有 helper） |
| 新增 `plot/visibility.ts` | 13 行（`ViewState` + `isGroupVisible`） |
| `model/grid/gridModel.ts` | 168 → 113 行；只留行列数据、迁移与镜像同步，转换函数改为从内核 import |
| `model/grid/index.ts` | 24 行；两个转换函数改为 re-export 自 `plot/layout/resolveCells`，外部消费者（`presets` / `useSheetPaper` / `useSheetSelection` / `validate/cells` / 测试）零改动 |
| `sheetView.ts` | 90 → 83 行；变薄壳，re-export `ViewState` / `isGroupVisible`，UI 侧 import 路径不变 |
| `dxf/dxfWriter.ts` | 可见性改为直连 `plot/visibility`，不再依赖 UI 视图树 |
| 门禁 | 121 单测全绿、快照零差异、`maxLines` 全绿、`vue-tsc` 通过、`oxlint`/`eslint` 0 问题、`e2e/sheet-template.spec.ts` 12/12 通过（30.4s） |

**偏差**：`visibility.ts` 预估 45 行，实际 13 行——只搬了 `ViewState` 与一个纯函数，分组树/默认值/全开全关这些 UI 语义按计划留在 `sheetView.ts`。

### 13.3 `plot/` 当前实测（b2 后）

12 个生产文件 / **1,131 有效行** / 最大 253 行：

| 文件 | 行数 | | 文件 | 行数 |
|---|---:|---|---|---:|
| `layout/frame.ts` | 253 | | `layout/index.ts` | 66 |
| `layout/titleBlock.ts` | 220 | | `layout/resolveCells.ts` | 57 |
| `types/model.ts` | 165 | | `layout/entities.ts` | 54 |
| `layout/cellTypography.ts` | 90 | | `text.ts` | 31 |
| `paper.ts` | 90 | | `textStyles.ts` | 19 |
| `types/layout.ts` | 73 | | `visibility.ts` | 13 |

b3 补齐 `dxf/`（201 行）+ `contract.ts` + `index.ts` 后，预计 **约 1,480 行 / 17 个文件**，仍无一个文件接近 400 触发线。

### 13.4 过程中的批次修正

| 修正 | 原因 |
|---|---|
| 守卫规则 2（只允许 `./plot`）从 b3 挪到 **b4** | b3 结束时 `editor`/`validate`/`export` 仍走深路径，规则 2 会立刻红；必须与薄壳化同批启用 |
| `dxf/**` 三文件原计划未写批次，归入 **b3** | 内核成型应与契约、入口同批，否则 `plot/` 内缺写出层 |
| `presets/textStyles.ts` 从 b2 提前到 **b1** | 否则 b1 结束态出现 `plot → presets` 反向依赖，b3 的规则 1 会红 |

### 13.5 b3（2026-11-23 · `6979fc9`）· 内核成型 + 契约

| 项 | 结果 |
|---|---|
| `dxf/` 三文件 | 搬入 `plot/dxf/`（201 行），内部 import 收敛为内核相对路径；`dxf/` 空目录已删 |
| `plot/contract.ts` | 97 行；`SheetPage` v1 + `toSheetPage()` + `contentAreaOf()` |
| `plot/index.ts` | 18 行；**26 个固定导出**（11 类型 + 13 运行时 + 2 契约类型） |
| `plot/README.md` | 边界与「不做」清单，`plot/` 可原样下沉 |
| `plot/__tests__/contract.spec.ts` | 9 例：结构 / JSON 往返 / 深拷贝 / 三组向量 / 三条不变量 / 贴边与退化 |
| `plot/__tests__/boundary.spec.ts` | 4 例：依赖白名单、禁 vue、导出面逐字比对、根目录唯一入口 |
| `plot/` 规模 | **17 个生产文件 / 1,447 有效行 / 最大 253**（`layout/frame.ts`），无文件接近 400 拆线 |
| 门禁 | 134 单测全绿（121 + 13）、快照零差异、`maxLines` 全绿（`ALLOW` 空）、`vue-tsc` 通过、`oxlint`/`eslint` 0 问题、e2e 12/12（29.0 s） |

**偏差与设计选择**

| 项 | 说明 |
|---|---|
| 守卫位置 | 规则 1、3 放 `plot/__tests__/boundary.spec.ts` 而不是工具侧 `architecture.spec.ts`：**守卫随内核走**，M1 下沉时整目录搬走即生效，不会在搬迁后失去保护 |
| 根目录唯一入口 | 断言收窄为「`plot/` 根目录只能有 `index.ts`」；`plot/layout/index.ts` 是布局装配用的内部 barrel，不对外 |
| 无 `undefined` | 实体对象用 `compact()` 去键，保证 `JSON.stringify` 与深比较一致；`LayoutLine.dash` 等可选字段缺省时不落键 |
| `bakedAt` 可注入 | 时间戳会破坏「两次调用深相等」，因此 `toSheetPage(template, { bakedAt })` 允许固定；默认仍取当前时间 |
| `contentArea` 退化 | 图签铺满整框高度时退回整框（宁可保守，不产出 0 面积内容区） |

### 13.6 b4（2026-11-23 · `7b8e867`）· 薄壳化

| 项 | 结果 |
|---|---|
| 收敛范围 | `plot/` 之外 **48 个文件**（页面/画布/editor/grid/presets/validate/export/测试）统一 `from './plot'` |
| 深路径清零 | `plot/layout`、`plot/types/*`、`plot/dxf/*`、`plot/paper`、`plot/text`、`plot/textStyles`、`plot/visibility`、`plot/contract` 全部只在注释里出现 |
| 入口导出面 | 26 → **43 个名字 / 9 组**（按真实消费方补齐：模板模型类型 12、布局类型 6、纸面 8、文本 2、网格 2、可见性 2、装配 1、契约 4、DXF 6） |
| 动态 import | `await import('../plot')`（原 `../plot/dxf/sheetDxf`） |
| 新守卫 | `__tests__/architecture.spec.ts`：`plot/` 之外（含测试）只允许 `./plot`；顺手把 `dxf/**` 升为 `plot/dxf/**`、`model/**` 禁依赖集合加入 `plot` |
| 门禁 | 135 单测全绿（121→135）、快照零差异、`maxLines` 全绿（`ALLOW` 空）、`vue-tsc` 通过、`oxlint`/`eslint` 0、`build-only` 通过（5.8s）、e2e 12/12（29.6s） |
| `plot/` 规模 | **17 个生产文件 / 1,472 有效行 / 最大 253**（`layout/frame.ts`），`index.ts` 43 行 |

**记录**：`sheetView.ts` 保留「导入 + 裸 re-export」的薄壳写法（`import { isGroupVisible } from './plot'; export { isGroupVisible }`），
这样 UI 侧 import 路径完全不变；如需更严格，可在 M1 下沉时改成 `export ... from`。

**预算偏差**：`contract.ts` 实测 97 行，超出原定 ≤90（+7）——多出的是 `compact()`（去 `undefined` 键）、
`contentAreaOf` 的两条贴边分支与内联 options 类型；仍在 400 拆线以内，预算上调为 ≤110。

### 13.7 M0 完成后的状态

| 项 | 数值 |
|---|---|
| 内核文件 | 17 个生产文件 + 2 个测试（`contract.spec` 9 例、`boundary.spec` 4 例） |
| 内核有效行 | 1,472（最大 253，无文件到 400 拆线） |
| 导出面 | 43 个名字，守卫逐字锁定 |
| 消费方接入 | 工具内 48 文件全部经入口；工具外仍为 0（守卫拦着） |
| 单测 / e2e | 135 例 / 12 条 |
| 待办 | M1 下沉（触发条件见 §7）、M2 消费方接入（tool28 出图 / GIS） |

## 14. M0 之后：契约出口与消费参考实现（2026-11-23）

计划外补的两件小事，把「单向转化」从“设计成立”推到“能跑、能验、能抄”。两条提交：

| 提交 | 内容 |
|---|---|
| `37d7265` | tool27 导出检查器新增「图纸页」按钮：`useSheetExport.exportPage()` → `toSheetPage()` → `sheet-<幅面>-<方向>.page.json`；e2e 扩到 JSON / DXF / 图纸页三种产物 |
| `0001dc7` | `scripts/sheet-page-preview.mjs`：消费端参考实现 + `plot/README.md` 消费铁律 |

### 14.1 出口（tool27 → 文件）

- 位置：导出检查器 `JSON | DXF` 下方整行按钮「图纸页」，带一句契约说明；
- 文件名：`sheet-A3-landscape.page.json`；内容即 §5 的 `SheetPage`（`format/version/unit/axes` + 几何 + `provenance`）；
- e2e 断言：文件名、`format`、`version`、`unit`、`axes`、`contentArea.h < frame.h`、实体非空；
  产物另存 `test-results/sheet-page-A2-landscape.page.json`（gitignored）供脚本验证。

### 14.2 消费（文件 → 任意画布）

```bash
node scripts/sheet-page-preview.mjs test-results/sheet-page-A2-landscape.page.json \
  --scale 50 --world 12000x8000 --out page.svg
```

- 图框/图签/纸张实体按纸面 `scale 1` 绘制；内容按 `1/50` 缩放后放进 `contentArea`；
- 越界内容由 `clipPath` 裁掉；内容侧线宽按 `打印mm × scale` 换算（禁用 `non-scaling-stroke`）；
- 覆盖校验：A2 横 1:50 可容纳 **27.95 × 17.20 m**；内容 12×8 m → 适配（exit 0）；
  换成 40×30 m → 超出（exit 1）并提示「建议 1:100」。

### 14.3 实测产物

A2 横版 1:50 渲染（2246×1588 PNG，`test-results/page-1-50.png`）：
图框 559×400mm、分区 1–6 / A–D、GB 图签（工程名称/图号/比例/日期等）、
内容区 559×344mm、内容框 240×160mm（1 m 网格）全部落位正确。

**结论**：契约已被一个「非 tool27 的消费者」实际读通——这就是给 tool28 / GIS 的最小可复制样板。
后续若消费方需要参数化幅面或分幅，再按下沉触发条件（§7）启动 M1。

## 15. 当前状态总览（2026-11-23 20:30）

### 15.1 提交链

| # | 提交 | 内容 |
|---:|---|---|
| 1 | `d644261` | b1 抽出 `plot/`（10 文件、48 文件 import 改写） |
| 2 | `0bfc955` | b2 切三个泄漏点（grid / sheetView / textStyles） |
| 3 | `3ff28b6` | docs：计划 + b1/b2 记录 |
| 4 | `6979fc9` | b3 内核成型 + `SheetPage` 契约 + 入口 + 守卫 1/3 |
| 5 | `637cb6c` | docs：b3 记录与守卫位置调整 |
| 6 | `7b8e867` | b4 薄壳化（48 文件改走 `./plot`、导出面 43、守卫 2） |
| 7 | `36b17e0` | docs：M0 收尾 |
| 8 | `37d7265` | A 图纸页导出（tool27 → `*.page.json`） |
| 9 | `0001dc7` | B 消费参考实现（`scripts/sheet-page-preview.mjs`） |
| 10 | `9b5605e` | docs：A/B 记录 |

### 15.2 现状数值

| 项 | 数值 |
|---|---|
| 内核 | `plot/` **17 个生产文件 / 1,472 有效行 / 最大 253**（`layout/frame.ts`） |
| 内核入口 | `plot/index.ts` **43 个导出**，9 组，守卫逐字锁定 |
| 内核测试 | `contract.spec` 9 例 + `boundary.spec` 4 例 |
| 工具内消费方 | 48 个文件全部经 `./plot`；深路径 0 |
| 工具外消费方 | 0（守卫拦着，等 M1 先下沉） |
| 单测 / e2e | **135 例 / 12 条** |
| 守卫 | 内核 `boundary.spec` 4 条 + 工具侧 `architecture.spec` 8 条（含新增「只允许 `./plot`」1 条） |
| 行数护栏 | `maxLines` `ALLOW` 为空，无文件到 400 拆线 |
| 门禁全绿 | `vitest` / `vue-tsc` / `oxlint` / `eslint` / `build-only` / `playwright` |

### 15.3 已闭环的能力

```
tool27 设计图框 ──导出──▶ sheet-*.page.json（dls.sheet-page v1）
                              │
                              ├─ scripts/sheet-page-preview.mjs（参考消费，已跑通 A2 1:50）
                              └─ 待接：tool28 导出 / GIS 出图
```

- **有真实产物**：按钮 + e2e 断言 + 可下载文件；
- **有真实消费者**：一个不依赖 tool27 运行时的脚本，把图框 1:1、内容 1/scale、裁剪与覆盖校验都走通；
- **有回归保护**：契约 9 例、边界 4 例、入口守卫、快照、135 单测、12 e2e。

### 15.4 尚未做（明确留给后续）

| 项 | 触发条件 / 备注 |
|---|---|
| **M1 下沉** `plot/` → `shared/sheet/` | §7 三个条件任一；当前 0.5 天可做，但不提前造无消费方的公共模块 |
| **M2 tool28 接入**（替换 420mm 白条） | 需先确认其选择层收口；要动 tool28 代码，需单独授权 |
| **M2 GIS 接入**（组页 + 分幅） | GIS 立项；届时新增 `compose()`，不是改图框 |
| 分幅 / 块库 / 图层注册表 | 无消费方，接口形状靠猜 |
| `SheetPage` JSON Schema | 等第一个消费方提出校验需求 |
| ~~**tool27 对外文档补「图纸页」**~~ ✅ 2026-11-23 | 已补：`public/docs/sheet_template/{tool,tech,tao}.md` 与 `docs/2026-11-08-sheet-template-tool.md` 追加记录 |
