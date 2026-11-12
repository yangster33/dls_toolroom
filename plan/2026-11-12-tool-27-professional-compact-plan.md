# 工具 27 · 图框图签生成 · 专业模式紧凑化与单元格简化计划

> 状态：已确认，按本计划全量实施  
> 分支：`feat/tool27-professional-compact`  
> 日期：2026-11-12  
> 范围：`src/tools/sheet_template/**`、`e2e/sheet-template.spec.ts`、`public/docs/sheet_template/**`  
> 不改：`sheetTemplate.ts` 的数据模型与计算/排版引擎，JSON Schema v1，SVG/DXF/PNG 导出格式。

## 1. 背景与实测基线

当前专业模式是三栏固定工作台：

- 左栏 300px、右栏 340px，中间画布在 1440×900 下仅约 466px；
- 页面高 2531px，左栏 1805px，右栏在 1280×800 时被断点甩到画布下方，页面高 3202px；
- 图纸预览高度用 `clamp(560px, calc(100vh - 330px), 980px)`，1440×720 下仍是 560px，底部超出视口；
- 预览只按宽度缩放，窄画布下纵向留白约 270px；
- 右侧“单元格属性”有 14 项属性 + 2 个动作，绝对坐标模式再加 4 项坐标；另有 16 个字段值的常驻列表；
- 已有“新手引导”是 4 步向导，不是可长期使用的紧凑编辑器。

## 2. 已确认的产品决策

| # | 决策 | 落地口径 |
|---|---|---|
| D1 | 侧栏采用 1A“精简抽屉” | 保留“完整”三栏；新增“精简”布局，左右栏改为覆盖式抽屉，不占画布宽度；默认精简，用户切到完整后持久化 |
| D2 | 暂时移除新手引导 | 专业模式成为唯一主界面；删除向导 UI 与状态，后续完善后再决定是否加回 |
| D3 | 单元格属性直接删繁 | 只保留内容来源（预设字段 / 自定义文字）、字段/文字值、文字样式、水平对齐、显示边框，以及复制/删除；删除标签、X/Y/W/H、行列跨度表单、字号覆盖、粗细、垂直对齐等高级属性；结构编辑继续放在“表格编辑”工具栏 |
| D4 | 本轮不改 schema | 沿用 `schemaVersion: 1`，不新增必填字段；单元格内容类型由 UI 从现有 `field` / `text` / `label` 派生 |
| D5 | 先 plan 后全量实施 | 本文件即实施计划；实施完成后回填本文件“实施记录” |

## 3. 目标体验

### 3.1 页头

- 标题、说明、图幅/方向/模板快捷入口保留；
- 操作区：`精简 / 完整` 布局切换、撤销、重做、重置、导出 JSON；
- 删除“新手引导 / 专业模式”切换、帮助按钮、向导步骤条。

### 3.2 精简布局（默认）

```text
页头
[图幅 A2] [横版/竖版] [模板 GB] [更多设置] [单元格] [校验 0] [导出]
┌──────────────────────────────────────────────────────────┐
│ 表格编辑 / 图纸预览                                       │
│ 工具栏：网格、吸附、缩放、适应、聚焦图签                  │
│                                                          │
│               画布占满剩余视口高度                        │
└──────────────────────────────────────────────────────────┘
```

- 左右栏不参与网格布局，画布全宽；
- “更多设置”打开左侧设置抽屉（图幅、边距、字体、模板、显示、导出）；
- “单元格”打开右侧内容抽屉；在画布/表格中选中单元格时自动打开；
- “校验”打开右侧校验抽屉；
- 抽屉带遮罩、关闭按钮、Esc 关闭；宽度 360px，窄屏变为底部全宽；
- 布局切换持久化：`dls.sheet-template.panel-mode.v1`。

### 3.3 完整布局（手动切换）

- 恢复 `左栏 300 / 画布 1fr / 右栏 340`；
- 左右栏高度跟随工作台，内部滚动，不把页面撑高；
- 右侧仍是简化后的单元格 + 校验，不再有字段值长列表；
- 布局切换后画布高度、缩放模式不跳变。

### 3.4 视口高度契约

- `sheet-page` 使用 flex column；页头、提示条为固定区；
- 工作台高度由 JS 根据“工作台文档顶部到视口底部”计算，CSS 变量 `--workbench-h`；
- 最小 380px，底部留 16px；窗口 resize、布局切换、草稿提示出现时重算；
- 左/右栏 `height: 100%`，内部 `overflow: auto`；
- 中间 `canvas-panel` 高度 100%；工具栏、页脚固定，只有画布/表格区域内部滚动；
- “表格编辑”和“图纸预览”切换时高度不跳。

### 3.5 图纸预览自适应

- `SheetCanvas` 新增 `fit` 模式：
  - `fit = true` 时画布宽高 100%，SVG 用 `preserveAspectRatio` 居中，整张纸完整可见；
  - `fit = false` 时沿用 `width: zoom * 100%` 手动缩放；
- 预览工具栏：
  - “适应”按钮切回 fit；
  - `+ / -` 自动退出 fit，进入手动缩放；
  - 缩放标签 fit 时显示“适应”，手动时显示百分比；
- 手动缩放范围维持 0.5–2.5，fit 不受此限制；
- 图纸旋转/切换图幅/切换模板后仍保持当前 fit/手动模式。

## 4. 单元格简化设计

### 4.1 面板结构

```text
单元格                              第 1 行 · A 列
内容来源   [预设字段] [自定义文字]
预设字段   [工程名称 ▾]
内容       [________________]
           （预设字段在整张图签共享）
样式       文字样式 [标题/正文/注释/标签]
           对齐 [左][中][右]
           [x] 显示边框
           [复制] [删除]
```

- 无选中单元格时：一句提示 + “添加单元格”按钮（网格模式在空位添加）；
- 删除：标签编辑器、绑定字段旧下拉、行/列/跨度表单、X/Y/W/H、字号覆盖、粗细、垂直对齐、字段值长列表、自定义字段管理；
- 保留：内容来源切换、预设字段下拉（含已导入的自定义字段）、字段值输入、自定义文字输入、文字样式、水平对齐、显示边框、复制/删除；
- 结构编辑：插入/删除行列、合并/拆分、列宽/行高、等宽/等高、内容自适应、归一化全部留在“表格编辑”工具栏。

### 4.2 内容类型规则（不改 schema）

| 当前数据 | UI 判定 | 编辑写入 |
|---|---|---|
| `cell.field` 存在 | 预设字段 | 写 `doc.values[field]` |
| 无 `field`，有 `text` | 自定义文字 | 写 `cell.text` |
| 无 `field`/`text`，有 `label`（模板固定标签） | 自定义文字 | 写 `cell.label`，保持标签的弱化样式 |
| 都没有 | 自定义文字 | 写 `cell.text` |

切换规则：

- 预设 → 自定义：把当前字段值复制到 `text`，再清空 `field`；标签保留；
- 自定义 → 预设：保留原文字到撤销栈，设置 `field`（默认 `projectName`，无则第一个内置字段）；标签保留；
- 所有切换都走 `mutate()`，可 Ctrl+Z 撤销；
- 渲染引擎不感知“内容类型”，继续按 `field` 优先、`text` 其次、`label` 兜底显示。

## 5. 技术设计

### 5.1 新增/调整模块

| 文件 | 改动 |
|---|---|
| `src/tools/sheet_template/useSheetViewport.ts`（新增） | 测量工作台高度、窗口 resize 监听、返回 `workbenchStyle`；纯函数 `availableWorkbenchHeight()` 可单测 |
| `src/tools/sheet_template/sheetCellContent.ts`（新增） | `cellContentMode()`、`cellContentText()`、`applyContentMode()` 纯函数，便于单测 |
| `useSheetEditor.ts` | 删除 guided/wizard 状态与动作；新增 `panelMode/isCompact/leftDrawerOpen/rightDrawerOpen` 及持久化；新增内容类型 computed/actions；删除字号/粗细/边框旧动作中不再使用的部分 |
| `SheetTemplatePage.vue` | 删除 guided 模板；新增精简快捷条、抽屉、遮罩、布局切换；右侧面板重写；预览工具栏接入 fit |
| `SheetTemplatePage.css` | 工作台高度契约、精简布局、抽屉、简化面板、响应式；删除 guided 样式；替换 canvas/grid 的 clamp |
| `SheetCanvas.vue` | 新增 `fit` prop 与 fit 样式 |
| `sheetTemplateUi.ts` | 删除 guided 专用 `guidedSteps/commonFields/templateThumbnail/templateName/templateDesc`（若无其他引用） |
| `e2e/sheet-template.spec.ts` | 去除“专业模式”点击；新增精简默认、图幅切换、导出、视口高度断言 |
| `public/docs/sheet_template/tool.md`、`tech.md` | 同步“精简/完整”、单元格简化、视口自适应；删除引导模式描述 |

### 5.2 布局 CSS 契约

```css
.sheet-page { display: flex; flex-direction: column; min-height: 100%; }
.workbench {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr) 340px;
  gap: 14px;
  height: var(--workbench-h);
  min-height: 380px;
  align-items: stretch;
  min-width: 0;
}
.workbench.compact {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
}
.canvas-panel { min-height: 0; height: 100%; display: flex; flex-direction: column; }
.canvas-scroll { flex: 1; min-height: 0; overflow: auto; }
.grid-tab { flex: 1; min-height: 0; }
.left-panel, .right-panel { height: 100%; overflow: auto; }
```

- 完整模式左/右栏内部滚动；
- 精简模式面板 `position: fixed`，`top: 78px`、`bottom: 16px`、宽 `min(360px, calc(100vw - 32px))`，z-index 高于遮罩；
- 抽屉遮罩 `position: fixed; inset: 0; z-index: 60;`，抽屉 70；
- 900px 以下抽屉全宽，工具栏允许换行。

### 5.3 高度测量

```ts
export function availableWorkbenchHeight(
  documentTop: number,
  viewportHeight: number,
  gap = 16,
  min = 380,
): number {
  return Math.max(min, viewportHeight - documentTop - gap)
}
```

页面挂载后：

```ts
const top = workbenchEl.getBoundingClientRect().top + window.scrollY
workbenchHeight.value = availableWorkbenchHeight(top, window.innerHeight)
```

监听 `window.resize`、`visualViewport.resize`、`document.fonts.ready`，并在布局切换/草稿提示更新后 `nextTick` 重算；用 `requestAnimationFrame` 合并。

## 6. 实施阶段

| 阶段 | 内容 | 完成标准 |
|---|---|---|
| P1 | 分支 + 本计划 | 计划入库，分支建立 |
| P2 | 视口高度 + fit 预览 | 1440×900 / 1280×800 / 1440×720 工作台不超出视口，预览完整可见 |
| P3 | 单元格面板简化 + 内容类型 | 默认面板控件 ≤ 7 个；预设/自定义切换可撤销；旧草稿正常加载 |
| P4 | 精简/完整布局 + 抽屉 + 删除引导 | 1440 以下默认精简，画布 ≥ 900px；抽屉可开合；完整模式不撑高页面 |
| P5 | 测试、文档、验收 | `type-check`、`lint:check`、单元测试、e2e、`build:fast` 通过 |

## 7. 验收口径

- 1440×900：工作台底部 ≤ 视口；页面高度接近一屏；精简画布 ≥ 900px；预览“适应”整张纸可见；
- 1280×800、1366×768、1440×720、1920×1080、1024×768：无水平滚动；只有画布/表格内部滚动；切换 tab 高度不跳；
- 精简模式左右抽屉不挤压画布，Esc/遮罩/关闭按钮均可关闭；
- 右侧默认可见控件：内容来源、字段/文字、值、文字样式、对齐、边框、复制/删除（≤ 8 个交互点）；
- 预设/自定义切换不丢内容，可撤销；分享 JSON 导入后内容显示一致；
- 导出 JSON/SVG/DXF、校验、撤销/重做、自动草稿行为不变；
- 新手引导入口与向导 UI 完全移除，localStorage 旧 `ui-mode` 值不再影响页面。

## 8. 风险与应对

| 风险 | 应对 |
|---|---|
| 固定工作台高度 + 内部滚动导致双滚动条 | `ToolDetailView` 对 sheet_template 允许 window 滚动；工作台内部只让画布/表格滚 |
| 抽屉遮罩拦截画布拖拽 | 抽屉关闭时遮罩不渲染；抽屉内 `pointerdown` 不冒泡 |
| fit 模式 SVG 变形 | SVG 保持 `preserveAspectRatio` 默认 `xMidYMid meet`，只设 100% 宽高，不直接拉伸 viewBox |
| 旧草稿/JSON 没有新字段 | 数据模型不变；内容类型为派生值 |
| 删除字段值面板后批量填写不便 | 预设字段值在单元格面板内编辑；后续如需要再加“全部字段”抽屉 |
| 删除引导后首次使用门槛 | 页面保留一句操作提示；本轮先完善专业模式，后续再评估引导 |

## 9. 实施记录

### 9.1 已完成

- 分支：`feat/tool27-professional-compact`（提交 `3ae3992`，从 `master` 创建；未提交用户工作区里的 standards 相关改动）。
- 删除新手引导：移除 `uiMode/wizardStep/showHelp/focusMode`、向导模板、缩略图与相关 CSS；页面只保留专业模式。
- 精简 / 完整布局：
  - 默认精简（比计划初稿进一步收紧：所有宽度默认精简，完整由用户手动切换并持久化）；
  - 精简下左右栏为固定定位抽屉，遮罩 + 关闭按钮 + Esc 关闭；
  - 完整下恢复三栏，左右栏内部滚动；
  - 新增顶部快捷条：图幅、横竖版、GB/简洁/极简、更多设置、单元格、校验。
- 视口高度：
  - 新增 `useSheetViewport`，工作台高度 = 视口高度 − 工作台文档顶部 − 16px，最小 380px；
  - 窗口 resize、字体加载、布局切换、草稿提示变化时重算；
  - 1440×900：工作台 625px、底部 884；“表格编辑”和“图纸预览”共用同一高度。
- 预览适应窗口：
  - `SheetCanvas` 新增 `fit` prop；预览默认 fit，整张纸完整可见；
  - `+ / -` 从当前 fit 比例平滑进入手动缩放；缩放标签 fit 时显示“适应”；
  - 1440×900 预览纸面约 570×403，1920×1080 约 824×583。
- 单元格简化：
  - 新增 `sheetCellContent`：预设字段 / 自定义文字两种来源；
  - 删除标签编辑、X/Y/W/H、行列跨度表单、字号覆盖、粗细、垂直对齐、字段值长列表、自定义字段管理；
  - 保留内容来源、字段/值、自定义文字、文字样式、水平对齐、显示边框、复制、删除；
  - 位置只读显示为“第 N 行 · X 列”或“X/Y”；
  - 预设 ↔ 自定义切换可撤销；文字输入直接写回，避免逐字入撤销栈。
- 兼容性：`schemaVersion: 1`、JSON Schema、SVG/DXF/PNG 导出和 `sheetTemplate.ts` 引擎未改。

### 9.2 验证

| 项 | 结果 |
|---|---|
| `type-check` | 通过 |
| `eslint`（sheet_template + e2e） | 通过 |
| `lint:check` | 0 error（4 个既有 warning 在 standards/selection-trace e2e） |
| 单测 | **1132 passed / 98 files**；sheet_template 39 passed（新增 12 条内容类型/视口用例） |
| e2e | `e2e/sheet-template.spec.ts` **2 passed**（精简导出 + 视口高度/抽屉） |
| `build:fast` | 通过（SheetTemplatePage CSS 23.08 kB、JS 85.00 kB） |
| 截图 | `test-results/tool27-final-compact-1920.png`、`tool27-final-full-1920.png`、`tool27-new-auto-drawer-1440.png` 等 |

### 9.3 与计划初稿的差异

1. **默认布局**：初稿写“>1440 默认完整”，实施改为**始终默认精简**。原因是完整三栏在 1920 下仍占 640px，画布只有 946px，与“侧栏不占空间”的目标冲突；完整保留为手动选项。
2. **自定义字段**：本轮删除页面上的自定义字段创建/删除入口，但模型、导入和已有自定义字段的渲染保留；后续如需恢复，可放在“字段”下拉的“管理自定义字段”里。
3. **单元格文字输入**：不逐字进入撤销栈，只在切换内容来源、改样式/对齐/边框时入栈；与原有字段值输入行为一致。
4. **保留 `cropToTitleBlock` / `hideTooltip` props**：引导模式已删除，但 `SheetCanvas` 的这两个可选能力未删，便于后续恢复引导或复用。

### 9.4 后续可选

- 恢复新手引导时，把它做成“帮助/首次使用导览”，不再与“精简/完整”布局混为同一组模式；
- 增加“全部字段”抽屉，用于一次性批量填写 16 个内置字段；
- 若用户需要逐格字号/加粗，再以“高级格式”折叠面板加回，不进入默认面板。

