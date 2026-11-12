# 工具 27 · 图框图签生成 · 吸顶预览与单元格简化计划

> 状态：已确认；2026-11-12 第一次实施把“边侧栏”误解为工具左右栏，已按用户澄清修正为「网站侧边导航保持原样 + 工具三栏 + 中间预览吸顶」  
> 分支：`feat/tool27-professional-compact`  
> 日期：2026-11-12  
> 范围：`src/tools/sheet_template/**`、`src/views/layouts/ToolDetailView.vue`、`e2e/sheet-template.spec.ts`、`public/docs/sheet_template/**`  
> 不改：`sheetTemplate.ts` 的数据模型与计算/排版引擎，JSON Schema v1，SVG/DXF/PNG 导出格式。

## 1. 背景与实测基线

当前专业模式是三栏工作台：

- 左栏 300px、右栏 340px，中间画布在 1440×900 下约 466px；
- 页面高 2531px，左栏 1805px；左侧设置很长，向下滚动时中间预览会一起滚走；
- 图纸预览高度用 `clamp(560px, calc(100vh - 330px), 980px)`，1440×720 下仍是 560px，底部超出视口；
- 预览只按宽度缩放，窄画布下纵向留白；
- 右侧“单元格属性”有 14 项属性 + 2 个动作，绝对坐标模式再加 4 项坐标；另有 16 个字段值的常驻列表；
- 已有“新手引导”是 4 步向导，不是可长期使用的编辑器。

## 2. 已确认的产品决策

| # | 决策 | 落地口径 |
|---|---|---|
| D1 | **网站侧边导航保持原样** | 不折叠、不收起全站左侧导航；用户说的“边侧栏”指网站导航栏，不是工具左右栏 |
| D2 | **工具保持原三栏** | 左设置 300 / 中间画布 / 右单元格 340；不把左右栏改成抽屉，不新增“精简/完整”布局 |
| D3 | **中间预览始终吸顶** | 左侧设置随页面滚动，中间画布 `position: sticky` 固定在视口；右栏也吸顶，保证改单元格时预览可见 |
| D4 | 暂时移除新手引导 | 专业模式成为唯一主界面；删除向导 UI 与状态，后续完善后再决定是否加回 |
| D5 | 单元格属性直接删繁 | 只保留内容来源（预设字段 / 自定义文字）、字段/文字值、文字样式、水平对齐、显示边框，以及复制/删除；结构编辑继续放在“表格编辑”工具栏 |
| D6 | 本轮不改 schema | 沿用 `schemaVersion: 1`；单元格内容类型由 UI 从现有 `field` / `text` / `label` 派生 |
| D7 | 先 plan 后全量实施 | 本文件即实施计划；实施完成后回填本文件“实施记录” |

## 3. 目标体验

### 3.1 页头

- 标题、说明保留；
- 操作区：撤销、重做、重置、导出 JSON；
- 删除“新手引导 / 专业模式”切换、帮助按钮、向导步骤条；不再有“精简 / 完整”布局开关。

### 3.2 三栏工作台 + 吸顶预览

```text
┌──────────────┬──────────────────────────────┬──────────────┐
│ 左侧设置      │ 表格编辑 / 图纸预览           │ 单元格 / 校验 │
│ 图幅          │ 工具栏：网格、吸附、缩放、适应 │ 内容来源      │
│ 边距 / 图框   │                              │ 字段 / 文字   │
│ 字体 / 字高   │     画布吸顶（sticky）        │ 样式 / 对齐   │
│ 图签 / 显示   │                              │ 校验          │
│ 导出          │                              │              │
└──────────────┴──────────────────────────────┴──────────────┘
   ↑ 随页面滚动        ↑ 固定在视口             ↑ 吸顶
```

- 三栏宽度恢复 300 / 1fr / 340；
- 左侧设置正常随页面滚动，页面总高由左侧设置决定；
- `.canvas-panel` 使用 `position: sticky; top: 78px; height: calc(100dvh - 94px)`；
- `.right-panel` 同样 sticky，内容短时按内容高度；
- 网站左侧导航栏完全不动（`DlsSidebar` 保持现状）；
- 1100px 以下右栏回到画布下方；900px 以下取消吸顶、单列。

### 3.3 视口与滚动

- 网站 header 62px + 16px 间距 → 吸顶 top 78px；
- 画布高度 `calc(100dvh - 94px)`（78 top + 16 bottom）；
- 中间画布内部只让画布/表格滚动，工具栏和页脚固定；
- 页面滚动到左侧设置底部时，画布仍尽量保持可见；到达工作台底部后自然解除吸顶；
- “表格编辑”和“图纸预览”切换时高度不跳。

### 3.4 图纸预览自适应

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
| `useSheetEditor.ts` | 删除 guided/wizard 状态与动作；新增内容类型 computed/actions；删除字号/粗细等不再使用的动作 |
| `SheetTemplatePage.vue` | 删除 guided 模板；恢复三栏；画布与右栏吸顶；右侧面板重写；预览工具栏接入 fit |
| `SheetTemplatePage.css` | 三栏 sticky 契约、简化面板、响应式；删除 guided 样式和旧 clamp |
| `ToolDetailView.vue` | `.tool-detail-sheet_template` 改为 window 滚动，避免内部滚动容器吞掉 sticky |
| `SheetCanvas.vue` | 新增 `fit` prop 与 fit 样式 |
| `sheetTemplateUi.ts` | 删除 guided 专用 `guidedSteps/commonFields/templateThumbnail/templateName/templateDesc` |
| `e2e/sheet-template.spec.ts` | 去除“专业模式/布局”点击；新增图幅切换、导出、滚动吸顶断言 |
| `public/docs/sheet_template/tool.md`、`tech.md` | 同步三栏吸顶、单元格简化、预览自适应；删除引导模式描述 |

### 5.2 布局 CSS 契约

```css
.sheet-page { min-height: 100%; }
.workbench {
  --sheet-sticky-top: 78px;
  --sheet-sticky-height: calc(100dvh - 94px);
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr) 340px;
  gap: 14px;
  align-items: start;
  min-width: 0;
}
.canvas-panel {
  position: sticky;
  top: var(--sheet-sticky-top);
  align-self: start;
  height: var(--sheet-sticky-height);
  display: flex;
  flex-direction: column;
}
.right-panel {
  position: sticky;
  top: var(--sheet-sticky-top);
  align-self: start;
  max-height: var(--sheet-sticky-height);
  overflow: auto;
}
.canvas-scroll { flex: 1; min-height: 0; overflow: auto; }
.grid-tab { flex: 1; min-height: 0; }
```

- 左侧设置正常文档流，高度由内容决定；
- 中间画布高度 = 视口 − 78px top − 16px bottom；
- 右栏内容短时按内容高度，长时可内部滚动；
- 1100px 以下右栏回到画布下方并取消右栏 sticky；900px 以下全部单列、取消 sticky；
- `.tool-detail-sheet_template { overflow-y: visible; }` 让 window 滚动承担 sticky。

### 5.3 为什么不用固定工作台高度

固定工作台 + 内部滚动会让左侧设置和预览各自滚动，用户滚到“图签 / 显示 / 导出”时预览仍在，但页面整体被锁住，且右侧面板挤在固定高度里。吸顶方案保留原三栏和自然页面滚动，更符合“左侧选项往下滚、预览一直可见”的诉求。

## 6. 实施阶段

| 阶段 | 内容 | 完成标准 |
|---|---|---|
| P1 | 分支 + 本计划 | 计划入库，分支建立 |
| P2 | 三栏吸顶 + fit 预览 | 滚动左侧设置时画布固定在视口；预览完整可见 |
| P3 | 单元格面板简化 + 内容类型 | 默认面板控件 ≤ 8 个；预设/自定义切换可撤销；旧草稿正常加载 |
| P4 | 删除新手引导 | 页面只保留专业模式；旧 `ui-mode` 值不影响页面 |
| P5 | 测试、文档、验收 | `type-check`、`lint:check`、单元测试、e2e、`build:fast` 通过 |

## 7. 验收口径

- 1440×900：页面可滚动，左栏 1805px；滚动到 620px 时 `.canvas-panel` top≈78px、bottom≤900px，预览仍可见；
- 网站左侧导航栏在滚动后仍然可见（top 62、bottom 900）；
- 1440×720、1280×800、1024×768、900 以下：画布不超出视口；900 以下取消 sticky、单列；
- 右侧默认可见控件：内容来源、字段/文字、值、文字样式、对齐、边框、复制/删除；
- 预设/自定义切换不丢内容，可撤销；分享 JSON 导入后内容显示一致；
- 导出 JSON/SVG/DXF、校验、撤销/重做、自动草稿行为不变；
- 新手引导入口与向导 UI 完全移除。

## 8. 风险与应对

| 风险 | 应对 |
|---|---|
| sticky 被父级 `overflow` 吞掉 | `ToolDetailView` 对 sheet_template 设 `overflow-y: visible`，用 window 滚动 |
| 吸顶后画布底部超出视口 | 高度固定 `calc(100dvh - 94px)`，内部只滚画布/表格 |
| 右栏过长挤占视口 | 右栏 `max-height` + 内部滚动；1100 以下回落到画布下方 |
| fit 模式 SVG 变形 | 保持 `preserveAspectRatio` 默认 `xMidYMid meet`，只设 100% 宽高 |
| 旧草稿/JSON 没有新字段 | 数据模型不变；内容类型为派生值 |
| 删除字段值面板后批量填写不便 | 预设字段值在单元格面板内编辑；后续如需要再加“全部字段”抽屉 |
| 删除引导后首次使用门槛 | 页面保留操作提示；本轮先完善专业模式，后续再评估引导 |

## 9. 实施记录

### 9.1 修正说明

- 2026-11-12 第一版误把用户说的“边侧栏”理解为工具页左右栏，实施了“精简 / 完整布局 + 抽屉”，方向错误。
- 用户澄清：**边侧栏是网站左侧导航栏**，保持原样；真正要的是**工具中间预览窗口始终跟随屏幕**，这样滚动左侧设置下面的选项时仍能看到实时预览。
- 本轮已删除第一版的布局开关、顶部快捷条、左右抽屉和 `useSheetViewport`，恢复原三栏；改为中间画布与右栏 sticky。

### 9.2 已完成

- 网站侧边导航：`DlsSidebar` 未改动；滚动页面时侧栏仍固定在 `top: 62px`、高度 `calc(100dvh - 62px)`。
- 工具三栏：恢复 300px / 1fr / 340px，左侧设置随页面滚动。
- 吸顶预览：
  - `.canvas-panel { position: sticky; top: 78px; height: calc(100dvh - 94px); }`；
  - `.right-panel` 同样吸顶，内容短时按内容高度，长时可内部滚动；
  - `ToolDetailView` 对 `sheet_template` 设 `overflow-y: visible`，让 window 滚动承担 sticky。
- 实测 1440×900：页面高 2531px；滚动 620px 后画布 top=78、bottom=884；左栏 top=-361（继续滚动）；网站侧栏 top=62、bottom=900。
- 删除新手引导：保留专业模式；移除 `uiMode/wizardStep/showHelp/focusMode`、向导模板与相关 CSS。
- 单元格简化（保留第一版成果）：
  - 只保留内容来源、字段/值、自定义文字、文字样式、水平对齐、显示边框、复制/删除；
  - 删除标签编辑、X/Y/W/H、行列跨度表单、字号覆盖、粗细、垂直对齐、字段值长列表、自定义字段管理入口；
  - 内容来源切换可撤销；文字输入直接写回，避免逐字入撤销栈。
- 预览 fit：`SheetCanvas` 新增 `fit` prop，默认整张纸适应窗口；`+/-` 平滑转手动缩放。
- 兼容性：`schemaVersion: 1`、JSON Schema、SVG/DXF/PNG 导出与 `sheetTemplate.ts` 引擎未改。

### 9.3 验证

| 项 | 结果 |
|---|---|
| `type-check` | 通过 |
| `eslint`（sheet_template + e2e） | 通过 |
| `lint:check` | 0 error（4 个既有 warning 在 standards/selection-trace e2e） |
| 单测 | **1128 passed / 97 files**；sheet_template 35 passed（内容类型用例 8 条） |
| e2e | `e2e/sheet-template.spec.ts` **2 passed**（导出 + 滚动吸顶） |
| `build:fast` | 通过 |
| 截图 | `test-results/tool27-sticky-top-1440.png`、`tool27-sticky-620-1440.png` |

### 9.4 与第一版的关系

- 第一版提交 `3ae3992` 包含的布局/抽屉代码已在本轮删除；单元格简化、fit 预览、删除引导保留。
- 本轮修正提交：`b3f86b0` `fix(sheet-template): 恢复原三栏并改为中间预览吸顶`。
- 第一版遗留的 `dls.sheet-template.panel-mode.v1` localStorage 键不再读取，旧值不会影响页面。

### 9.5 后续可选

- 恢复新手引导时，把它做成“帮助 / 首次使用导览”，不占用默认工作台；
- 增加“全部字段”抽屉，用于一次性批量填写 16 个内置字段；
- 若用户需要逐格字号/加粗，再以“高级格式”折叠面板加回，不进入默认面板。
