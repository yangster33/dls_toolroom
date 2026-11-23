# 2026-11-23 · 工具 27「图签编辑 ↔ 图纸预览」所见即所得（方案 A）

> 分支：`feat/tool28-interactive`（当前工作区）
> 日期：2026-11-23
> 范围：`src/tools/sheet_template/plot/layout/**`、`src/tools/sheet_template/grid/GridTable.vue`、
> 相关单测/e2e、`public/docs/sheet_template/tech.md`、本计划
> 不改：JSON Schema、`SheetPage` 契约字段、DXF 写出格式、面板结构、路由

## 0. 已确认决策（拍板项按默认回填）

| # | 决策 | 默认口径 |
|---|---|---|
| D1 | 采用**方案 A**：编辑器直接消费 `buildSheetLayout()` 的文字实体，用 SVG 叠层渲染；不再用 CSS flex 自己排文字 | 单一真源，预览/DXF/编辑器同一组 mm 数字 |
| D2 | 图签缩放改为**统一等比缩放** `s = min(1, frame.w/宽, frame.h/高)`，`sx = sy = s` | 修掉 A5 竖版“只压扁 X”的畸变；A5 图签由 118×56 变为 118×36.7，DXF/图纸页随之变化 |
| D3 | `valign` 在出图内核真正生效 | 值块/单标签支持 top/middle/bottom；label+value 上下排时 label 固定顶部，`valign` 只控制值块；inline 格固定 middle。预设全是 middle，现有模板输出不变 |
| D4 | 删除逐轨 `Math.max(22, size*scale)` 夹断 | 轨道严格 = `size*scale`；GB 的 2mm 窄轨在 4px/mm 下为 8px，需要更宽用网格缩放（2–8px/mm） |
| D5 | 删除 `.grid-table { min-width: 100% }` | 表格外框就是 180×56（按 scale），右侧不再多出一块空白 |
| D6 | HTML `.cell-label` / `.cell-value` 保留在 DOM，但改为 sr-only；可见文字只由 SVG 叠层画 | 保留 `hasText`、`toHaveText` 与文本可访问性；字号/位置断言改到 SVG |
| D7 | 正在编辑的 cell 暂时从 SVG 叠层剔除 | 避免 input 与 SVG 文字重影 |
| D8 | 纸面 mm 常量全部乘 `textScale`：左右内边距 1.5、换行宽 3、inline 间距 3.5/4、标签最小 1.8 | 保证缩放后仍是同一张设计的等比缩放；A2–A4（s=1）零变化 |
| D9 | 不改 `plot/index.ts` 导出面（43 个名字） | 不加新公共 API；编辑器直接用 `buildSheetLayout` |
| D10 | A0–A4 的快照/DXF/图纸页应逐字不变；A5 只变图签几何 | 以单测快照 + 手工 diff 验收 |

## 1. 一页结论

预览与 DXF 都消费 `buildSheetLayout()`，所以两者一致；图签编辑只用了
`resolveCellTypography()` 的字号/inline 判定，位置、换行、内边距、行高、轨道尺寸都由
`GridTable.vue` 的 CSS 重新实现。两套渲染器必然漂移。

本次把编辑器改成：**网格只画边框/选中/空位/输入框，文字全部由 `buildSheetLayout()` 的
`texts` 经 SVG 叠层绘制**；同时修正轨道夹断、表框宽度、统一缩放与 `valign`。

## 2. 复现与度量（A2 GB 默认模板，4px/mm）

对照图：`test-results/manual-tool27/compare-gb.png`、`compare-minimal.png`、`compare.png`。

| 项 | 图纸预览 / DXF | 图签编辑（修改前） |
|---|---|---|
| 列合计 | 720px（180mm） | **752px（188mm）** |
| 行合计 | 224px（56mm） | **262px（65.5mm）** |
| 材料行 y | 32mm | **41.75mm** |
| DLS Toolroom y | 48mm | **57.75mm** |
| label+value 上下排（极简 图号） | label 顶 1.5mm，value 居中剩余 | 整块居中，label 中心 6.75 vs 3.8mm |
| 换行（极简 日期 30×14） | `2026-11-0` / `8` 两行 | 一行 |
| 左右内边距 | 1.5mm | 约 0.75mm，且固定 px |
| A5 字号 | `1.18 / 1.64mm` | `1.8 / 2.5mm`（1.53×） |
| valign | 不参与定位 | 参与 |

根因见上一轮诊断，关键代码位置：

- 轨道夹断：[GridTable.vue:107](../src/tools/sheet_template/grid/GridTable.vue)
- CSS 落位：[GridTable.vue:231](../src/tools/sheet_template/grid/GridTable.vue)
- 换行/内边距：[cellTypography.ts:68](../src/tools/sheet_template/plot/layout/cellTypography.ts)
- 预览落位：[titleBlock.ts:85](../src/tools/sheet_template/plot/layout/titleBlock.ts)
- 独立 sx/sy：[layout/index.ts:38](../src/tools/sheet_template/plot/layout/index.ts)
- valign 未使用：[titleBlock.ts:73](../src/tools/sheet_template/plot/layout/titleBlock.ts)

## 3. 目标结构

```text
buildSheetLayout(template)
  ├─ frame / paper / titleBlock（统一 scale）
  ├─ lines / shapes / cells
  └─ texts  ← 预览 SVG、DXF、图签编辑器 SVG 叠层共用
```

`GridTable` 不再计算文字位置：

- 轨道：`size * scale`，无夹断；
- 表框：`width: max-content`，等于图签设计宽高；
- 文字层：一个绝对定位 `<svg>`，`viewBox = layout.titleBlock`（已是缩放后的矩形），
  元素宽高 = `designW * scale × designH * scale`；由于 D2 统一缩放，图签矩形是设计尺寸的等比缩小，
  所以叠层放大后与设计网格的单元格边界严格对齐；
- 输入框：仍用 `resolveCellTypography(scale=1)` 的字号，只服务于编辑态；
- sr-only span：只保留文本内容，不参与布局。

## 4. 落位规则（统一后）

记 `s = textScale = min(sx, sy)`，`pad = 1.5*s`，`gap = 3.5*s`，`spacing = fontSize*lineHeight`。

- **inline**：label 左 `x+pad`、value 右 `x+w-pad`，`y = y+h/2`、`baseline=middle`；忽略 valign。
- **label+value 上下排**：
  - label：`y+pad`、`baseline=top`；
  - value 块高 `blockH = (n-1)*spacing + fontSize`；
  - `middle`：`blockTop = y+labelFont + (h-labelFont-blockH)/2`；
  - `top`：`blockTop = y+pad+labelFont`；
  - `bottom`：`blockTop = y+h-pad-blockH`；
  - 首行 `y = blockTop + fontSize/2`，之后每行 `+spacing`，`baseline=middle`。
- **只有 label**：top `y+pad/top`；middle `y+h/2/middle`；bottom `y+h-pad/bottom`。
- **只有 value**：同 value 块规则，`blockTop` 的 middle 为 `y+(h-blockH)/2`，top/bottom 留 `pad`。
- **空 cell**：不产文字。

## 5. 改动清单

| 文件 | 改动 |
|---|---|
| `plot/layout/cellTypography.ts` | `3`/`3.5`/`4`/`1.8` 常量乘 `scale`；标签缩放下限 `1.8*scale` |
| `plot/layout/index.ts` | 新增内部 `titleBlockFitScale()`；`resolveTitleBlockRect` 按统一 scale 算宽高；`titleBlockScale` 返回 `{sx:s, sy:s}` |
| `plot/layout/titleBlock.ts` | 抽 `emitText` 小工厂；内边距/换行常量乘 textScale；实现 valign 落位 |
| `grid/GridTable.vue` | 去夹断/`min-width`；引入 `buildSheetLayout`、SVG 文字叠层、sr-only span；删 flex 文字落位与 `.inline` 类；输入框 z-index |
| `grid/GridToolbar.vue` | 不变（缩放仍 2–8px/mm） |
| `__tests__/grid.spec.ts` | 增补“编辑器文字层 = buildSheetLayout texts”的 parity 断言 |
| `__tests__/model.layout.spec.ts` / 新 spec | A5 统一缩放、valign 三分支、缩放常量 |
| `e2e/sheet-template.spec.ts` | 字号断言改 SVG；inline 断言改 SVG 两条 text 的 y/anchor |
| `public/docs/sheet_template/tech.md` | 改写“共享 buildSheetLayout”段落，补 SVG 叠层/统一缩放/valign |
| `public/docs/sheet_template/tool.md` | 如涉及“所见即所得/缩放”表述则同步 |

## 6. 验收（DoD）

- `npm run type-check` 通过。
- `npx vitest run src/tools/sheet_template` 全绿（含新增 parity/valign/A5）。
- `npx playwright test e2e/sheet-template.spec.ts` 全绿。
- `npm run lint:check` 通过（至少改动文件）。
- `npm run build-only` 通过。
- A0–A4 的 `model.layout` / `dxf` 快照逐字不变；A5 快照仅图签几何/字号变化。
- 手工对照：图签编辑与“聚焦图签”预览在 4px/mm 下叠图，文字位置一致；GB 的 2mm 轨不再撑宽。

## 7. 风险

| 风险 | 对策 |
|---|---|
| A5 图签高度从 56 变 36.7，用户感知“图签变矮” | 这是统一缩放的正确结果；在本计划与 tech.md 写明；DXF/图纸页同步 |
| SVG 文字导致 e2e `hasText`/字号断言失效 | 保留 sr-only span 的 textContent；字号断言改到 SVG |
| 叠层与 HTML 边框在亚像素上差 1px | 网格轨道与 SVG 元素共用 `scale`；用 `preserveAspectRatio="none"` 强制对齐 |
| jsdom 无布局，无法测像素 | 断言 SVG 属性/viewBox 与 `buildSheetLayout` 的 mm 值一致；像素交给 e2e |
| 旧草稿 `titleBlock.width/height` 与网格轨道和不一致 | 叠层按网格轨道和定元素尺寸，按图签矩形定 viewBox；`normalizeGrid` 仍负责一致性 |

## 8. 明确不做

- 不做 A5 之外的分幅/打印比例换算；
- 不改 DXF 块结构、字高 cap-height 校准、JSON Schema；
- 不重做面板、不引入新公共 API；
- 不把表格边框改成 SVG（边框仍用 1px HTML，本轮只统一文字与几何比例）。

## 9. 实施记录（2026-11-23）

### 9.1 落地结果

| 项 | 结果 |
|---|---|
| 文字同源 | `GridTable.vue` 新增 `.grid-text-layer` SVG，`viewBox = layout.titleBlock`，宽高 = 设计宽高 × scale；每条 `<text>` 的 `x/y/font-size/anchor/baseline` 与 `buildSheetLayout().texts` 逐条一致 |
| DOM 文本 | `.cell-label` / `.cell-value` 保留为 sr-only，`hasText`/`toHaveText` 继续可用；可见文字只在 SVG |
| 轨道 | 删除 `Math.max(22, size*scale)`；GB 列 720px（180mm）、行 224px（56mm），2mm 轨 = 8px |
| 表框 | 删除 `min-width: 100%`；表格宽度 = 30px 行头 + 720px 图签 + 边框 |
| 统一缩放 | `titleBlockFitScale()` 用 `min(1, frame.w/宽, frame.h/高)`；A5 竖版图签 **118×36.7**（原 118×56） |
| 缩放常量 | `cellTypography`：3 / 3.5 / 4 / 1.8 均乘 scale；`titleBlock`：1.5 内边距、3mm 换行宽随 textScale |
| valign | label-only / value-only / label+value 三分支；label+value 的 label 固定顶部，valign 只移动值块；inline 固定 middle |
| 输入框 | 仍按设计 mm 的 `resolveCellTypography(scale=1)` * px/mm；编辑中的 cell 从 SVG 剔除，避免重影 |
| 导出兼容 | JSON/Schema/`SheetPage` 契约不变；A0–A4 的 `model.layout` / `dxf` 快照逐字不变；A5 仅图签几何变化 |

### 9.2 文件

| 文件 | 行数 |
|---|---|
| `plot/layout/titleBlock.ts` | 244 |
| `plot/layout/index.ts` | 86 |
| `plot/layout/cellTypography.ts` | 113 |
| `grid/GridTable.vue` | 465 |
| `__tests__/layout.alignment.spec.ts` | 134（6 条） |
| `__tests__/gridTable.spec.ts` | 120（4 条） |

### 9.3 门禁

| 项 | 结果 |
|---|---|
| `npm run type-check` | 通过 |
| `npx vitest run src/tools/sheet_template` | **145 passed / 17 files** |
| `npm run test:unit` | **1593 passed / 152 files** |
| `npx playwright test e2e/sheet-template.spec.ts` | **12 passed** |
| `npm run lint:check` | 0 error / 4 warning（均为既有 e2e 警告）；`.tmp/**` 已加入 eslint ignores |
| `npm run build-only` | 通过 |
| 快照 | A2 GB 布局/DXF 快照零差异；A5 无快照，新增 `layout.alignment.spec.ts` 锁 118×36.7 与字号 |
| 视觉 | `test-results/manual-tool27/after-compare.png`（GB）、`after-minimal-compare.png`（极简/换行/上下排）、`after-a5p-compare.png`（A5 统一缩放）；4px/mm 叠图文字与边框重合 |

### 9.4 说明

- A5 图签从 118×56 变为 118×36.7，是“统一等比缩放”的正确结果；DXF、图纸页、预览会同步变化，旧 A5 产物如需保持原高度需重新确认（本计划不提供兼容开关）。
- `public/docs/sheet_template/tech.md` / `tool.md` 已同步“SVG 叠层、统一缩放、valign、A5 比例”。
- 未新增 `plot/index.ts` 导出；内核导出面仍为 43 个名字。
