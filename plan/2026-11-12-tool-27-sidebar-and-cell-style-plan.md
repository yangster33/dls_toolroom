# 工具 27 · 主框架侧栏收缩 + 图签单元格去字段化与逐格样式计划

> 状态：已确认，先回填本计划，再全量实施  
> 分支：`feat/tool27-professional-compact`  
> 日期：2026-11-12  
> 范围：`src/components/layout/DlsSidebar.vue`、`src/tools/sheet_template/**`、`src/views/layouts/ToolDetailView.vue`、`e2e/sheet-template.spec.ts`、`public/docs/sheet_template/**`  
> 数据模型：升级到 `schemaVersion: 2`，**不提供 v1 迁移**（用户确认可以没有迁移负担）

## 1. 已确认的产品决策

| # | 决策 | 落地口径 |
|---|---|---|
| D1 | 主框架侧栏收缩 | 采用 **A 图标窄栏**：208px → 56px；默认展开；本地记住状态；移动端保持原抽屉 |
| D2 | 网站导航保持原样 | 不删除导航项，不改变“首页/工具索引/标准库/关于/支持我/按专业”结构 |
| D3 | 单元格不再有字段 | 删除 `field`、`values`、`customFields`、字段下拉、字段值、自定义字段；JSON 升到 v2，不迁移 v1 |
| D4 | 单元格只有两类文字 | `label` = 模板自带预设文字；`text` = 用户自己输入的文字；有 `text` 时覆盖/叠加显示，清空 `text` 恢复预设 |
| D5 | 每个单元格一个样式 | 逐格保存 `fontFamily / fontSize / bold / textStyle / align / valign / border`；通过网格多选（Shift+点击、拖动）后一次修改多个 |
| D6 | 字体大小等全量支持 | 字体、字号、加粗、文字样式、水平对齐、垂直对齐、边框都提供逐格编辑；字号可吸附 GB/T 14691 系列 |
| D7 | 不保留 v1 兼容 | 旧 JSON / 旧草稿不迁移；载入时忽略并提示“旧版数据不再支持” |

## 2. 主框架侧栏收缩

### 2.1 现状

- [DlsSidebar.vue](../../src/components/layout/DlsSidebar.vue) 使用 daisyUI drawer；桌面侧栏宽 `13rem`（208px），header 下 `top: 62px`、高 `calc(100dvh - 62px)`；
- 移动端 <1024 已是汉堡菜单 + 覆盖抽屉；
- 侧栏包含搜索、目录、按专业、页脚；主内容在 `.drawer-content`，侧栏宽度变化会自动重排。

### 2.2 目标交互

```text
展开（默认）                     收缩
┌──────────────┐                ┌────┐
│ 搜索…        │                │ 🔍 │
│ 目录          │                │ 🏠 │
│ 🏠 首页       │                │ 🧰 │
│ 🧰 工具索引   │   ──点击──▶    │ ℹ️ │
│ ℹ️ 关于       │                │ ❤️ │
│ 按专业        │                │ 电 │
│ 电 电源       │                │ 设 │
│ …            │                │ …  │
│ 页脚          │                └────┘
└──────────────┘                 56px
```

- 侧栏顶部放折叠按钮 `‹ / ›`；
- 收缩后只保留图标 / 专业短标；隐藏搜索框、分组标题、文字、页脚；
- `title` 属性提供全称；当前路由高亮保留；
- 搜索：收缩时显示放大镜按钮，点击展开侧栏并聚焦搜索；
- 状态存 `localStorage['dls.sidebar.collapsed.v1']`，默认 `false`；
- 移动端 <1024 继续使用原汉堡抽屉，不应用窄栏。

### 2.3 实现

- `DlsSidebar.vue` 增加 `collapsed` ref、读取/写入 localStorage、`toggleSidebar()`、`expandForSearch()`；
- 根节点加 `sidebar-collapsed` class；`.sidebar` 宽度 `13rem → 3.5rem`，`transition: width`；
- 隐藏 `.sidebar-heading`、`.sidebar-foot`、`.sidebar-search-wrap`、`.nav-item > span`；专业项保留 `.nav-badge`；
- 图标居中；`nav-item` 加 `title`；
- 折叠按钮桌面显示、移动端隐藏；
- 不改 DlsHeader，不改路由。

### 2.4 验收

- 1440×900：展开 208px、收缩 56px；主内容宽度增加 152px；
- 刷新后状态保持；
- 收缩后首页/工具索引/标准库/关于/支持我/按专业仍可点击；
- 移动端 390px：仍是汉堡抽屉，侧栏 208px；
- 无横向滚动，无布局跳动。

## 3. 图签单元格 v2

### 3.1 模型

```ts
type CellContent = {
  label?: string   // 模板自带预设文字
  text?: string    // 用户输入，优先于 label
  fontFamily?: string
  fontSize?: number
  bold?: boolean
  textStyle?: string
  align?: TextAlign
  valign?: TextVAlign
  border?: boolean
}

interface SheetDocument {
  schemaVersion: 2
  template: SheetTemplate   // schemaVersion 也是 2
  // 不再有 values / customFields
}
```

- 删除 `field`、`SheetFieldValues`、`createDefaultValues()`、`FIELD_DEFINITIONS`、`customFields`；
- `SheetTemplate.schemaVersion` 和 `SheetDocument.schemaVersion` 同步升到 2；
- `buildSheetLayout(template)` 不再接收 `values`；
- `sheetToSvg(template, options?)`、`sheetToDxf(template, options?)` 同步去掉 values 参数；
- 文字解析：`cell.text ?? cell.label ?? ''`；
- 模板默认单元格：原 `field: 'projectName'` 等改成 `text: '某通信机房配套工程'` 等示例文字；预设文字就是模板自带的这些文字。

### 3.2 预设文字与用户文字

| 状态 | 显示 | 编辑 |
|---|---|---|
| 有 `label`，无 `text` | 显示 label（预设） | 输入框 placeholder 为 label，输入后写 `text` |
| 有 `label` + `text` | label 弱化 + text 强调（保持现有双行/单行规则） | 输入框编辑 `text` |
| 只有 `text` | 显示 text | 编辑 `text` |
| 都没有 | 空白 | 编辑 `text` |

- “恢复预设”按钮：清空 `text`，回到 label；
- 对只有 label 的格子直接输入时，写回 `label`（等同修改预设），保持弱化样式；这样不会出现 label + text 重复。

### 3.3 逐格样式

右侧“样式”区提供：

| 控件 | 存储 | 说明 |
|---|---|---|
| 字体 | `fontFamily` | “跟随模板” / 微软雅黑 / 宋体 / 黑体 / Noto Sans SC / 思源黑体 |
| 字号 | `fontSize` | 留空跟随文字样式；输入 mm；“吸附”到 1.8/2.5/3.5/5/7/10/14/20 |
| 加粗 | `bold` | 跟随样式 / 加粗 / 常规 |
| 文字样式 | `textStyle` | title / body / note / label |
| 水平对齐 | `align` | 左 / 中 / 右 |
| 垂直对齐 | `valign` | 上 / 中 / 下 |
| 边框 | `border` | 显示 / 不显示 |

- 每个单元格独立保存这些属性，不是共享样式对象；
- 渲染：`fontFamily = cell.fontFamily ?? template.styles.fontFamily`；`fontSize = cell.fontSize ?? style.fontSize`；`bold = cell.bold ?? style.bold`；
- SVG / DXF / PNG 导出沿用同一套解析；DXF 的字体族仍用 CAD 文本样式（`simhei.ttf`），字号/加粗/对齐生效；逐格字体族只在 SVG/浏览器预览中体现，需在文档说明。

### 3.4 多选批量修改

- 网格编辑器已有 Shift+点击 / 拖动范围选择；
- 新增 `select-cells` 事件，把选区覆盖的单元格 id 数组传给页面；
- `selectedCellIds` 保存多选；`selectedCellId` 保留主选，用于画布高亮；
- 右侧面板：
  - 多选时标题显示“已选 N 个单元格”；
  - 内容文字输入隐藏，提示“多选只修改样式，文字请单选编辑”；
  - 样式控件显示主选值，修改后应用到全部选中单元格；
  - 一次修改只入一次撤销栈；
- 画布预览仍只高亮主选；从画布点选会重置为单选。

### 3.5 导入导出 / Schema

- JSON Schema v2：
  - 删除 `values`、`customFields`；
  - 单元格删除 `field`，增加 `fontFamily`；
  - `schemaVersion` const 2；
  - 保持 `fontSize` / `bold` / `textStyle` / `align` / `valign` / `border`。
- 导出 JSON 不再写 `values`；
- 导入/本地草稿只接受 v2；v1 直接忽略并提示“旧版数据不再支持，请重新创建”；不做迁移；
- 导出 SVG/DXF 不再依赖 values。

## 4. 涉及文件

| 文件 | 改动 |
|---|---|
| `src/components/layout/DlsSidebar.vue` | 折叠状态、按钮、窄栏样式、搜索展开、持久化 |
| `src/tools/sheet_template/sheetTemplate.ts` | v2 模型、删字段/values、模板文字化、布局/校验/autoFit 去 values、逐格 fontFamily |
| `sheetTemplateSchema.ts` / `.schema.json` | v2 schema |
| `sheetSvg.ts` / `sheetDxf.ts` | 去 values 参数；SVG 逐格字体 |
| `SheetCanvas.vue` | 去 values prop；逐格字体 |
| `TitleBlockGridEditor.vue` | 去 values/field；多选事件；文字编辑 |
| `useSheetEditor.ts` | 去字段/内容模式；多选状态；逐格样式 actions |
| `useSheetGrid.ts` | autoFit 去 values |
| `useSheetExport.ts` | 去 values 参数；v2 导入校验 |
| `SheetTemplatePage.vue` | 单元格面板重写：文字 + 全部样式；多选提示 |
| `SheetTemplatePage.css` | 新面板样式 |
| `sheetCellContent.ts` / tests | 简化为文字 helpers |
| `e2e/sheet-template.spec.ts` | 侧栏折叠、多选样式、去字段检查 |
| `public/docs/sheet_template/**` | 同步侧栏、v2、逐格样式、DXF 字体限制 |

## 5. 实施顺序

| 阶段 | 内容 | 完成标准 |
|---|---|---|
| P1 | 侧栏图标窄栏 + 持久化 | 208 ↔ 56，刷新保持；移动端不变 |
| P2 | 模型 v2：删字段/values、模板文字化、Schema/导出 | `type-check` 通过；默认模板无字段仍正确渲染 |
| P3 | 面板：预设/用户文字 + 全部逐格样式 | 单选可改所有样式；清空文字恢复预设 |
| P4 | 多选批量样式 | 网格 Shift/拖动多选后一次改多个；撤销一次 |
| P5 | 测试、文档、验收 | 单测、e2e、build、lint 全通过 |

## 6. 验收口径

- 侧栏：1440×900 展开 208 / 收缩 56；刷新保持；搜索可用；移动端 390 保持抽屉；
- 单元格：默认模板没有字段绑定；所有文字来自 `label` 或 `text`；清空 `text` 恢复预设；
- 样式：单选改字体/字号/加粗/文字样式/水平/垂直对齐/边框，预览、SVG、DXF 同步（DXF 字体族除外）；
- 多选：Shift+点击/拖动选中多个，修改样式全部生效，撤销一次恢复；
- JSON：`schemaVersion: 2`，无 `values`/`customFields`/`field`；旧 v1 导入被拒绝并提示；
- 现有吸顶预览、导出、草稿、校验、表格结构编辑不回退；
- 文档同步，无 v1 迁移承诺。

## 7. 风险

| 风险 | 应对 |
|---|---|
| 删字段导致默认图签空白 | 模板 field 全部转 `text` 示例值；测试默认布局 |
| 旧 JSON/草稿 | 明确 v2 only；载入时识别 v1 并提示，不崩溃 |
| 多选事件与画布单选互相覆盖 | 画布点击重置单选；网格范围只更新 selectedCellIds |
| 逐格字体影响换行/校验 | measure/wrap/autoFit/validate 统一用 `cell.fontFamily ?? template.styles.fontFamily` |
| DXF 不支持逐格字体族 | 文档注明，DXF 字号/加粗/对齐生效，字体族用 CAD 样式 |
| 侧栏折叠与移动抽屉冲突 | <1024 不应用窄栏；折叠按钮隐藏 |
| 布局抖动 | localStorage 在 setup 读取，首帧即应用 class |

## 8. 实施记录

提交：`44d190d` `feat(sheet-template): 侧栏窄栏与单元格 v2 逐格样式`。

### 8.1 已完成

- 网站侧栏：
  - `DlsSidebar.vue` 增加折叠状态、顶部 `‹ / ›` 按钮、收缩后的搜索按钮；
  - 桌面宽度 208 ↔ 56px，状态存 `dls.sidebar.collapsed.v1`，默认展开；
  - 收缩后隐藏搜索框、分组标题、文字、页脚，保留图标/专业短标；
  - 移动端 <1024 强制 208px 覆盖抽屉，隐藏折叠按钮。
- 单元格 v2：
  - `SheetTemplate` / `SheetDocument` 升到 `schemaVersion: 2`；
  - 删除 `field`、`SheetFieldValues`、`values`、`customFields`、`FIELD_DEFINITIONS`、`createDefaultValues()`；
  - 默认模板的 31 个字段格改为 `text` 预设示例值；
  - `buildSheetLayout(template)`、`sheetToSvg(template, options?)`、`sheetToDxf(template, options?)`、`validateTemplate(template)` 去掉 values；
  - 本地草稿 key 改为 `dls.sheet-template.v2`，旧 `dls.sheet-template.v1` 直接删除；v1 JSON 导入被拒绝。
- 逐格样式：
  - 单元格新增 `fontFamily`；保留 `fontSize` / `bold` / `textStyle` / `align` / `valign` / `border`；
  - 布局、换行、测量、校验、SVG 导出统一使用 `cell.fontFamily ?? template.styles.fontFamily`；
  - SVG 每个 `<text>` 按需输出逐格 `font-family`；DXF 字体族仍用 CAD 文本样式。
- 右侧面板：
  - 删除字段下拉、字段值、内容来源切换、自定义字段；
  - 文字输入 + “恢复预设”；预设文字 = 模板 `label`，用户文字 = `text`；
  - 字体、字号、加粗、文字样式、水平/垂直对齐、边框；
  - 字号可吸附 GB/T 14691 系列。
- 多选：
  - `TitleBlockGridEditor` 新增 `select-cells` 事件，Shift/拖动范围会带出覆盖的单元格 id；
  - `selectedCellIds` 保存多选，右侧样式修改一次 `mutate()` 应用到全部；
  - 多选时隐藏文字输入，只允许改样式；画布点选重置为单选。
- Schema/导出：
  - `sheetTemplateSchema.ts` / `sheetTemplate.schema.json` 重写为 v2；
  - 导出 JSON 仅含 `schemaVersion / template / exportedAt`；
  - 旧 v1 数据不迁移。
- 文档：tool/tech/method/tao 同步侧栏、v2、逐格样式、多选和 DXF 字体限制。

### 8.2 验证

| 项 | 结果 |
|---|---|
| `type-check` | 通过 |
| 单测 | **1128 passed / 97 files**；sheet_template 35 passed |
| e2e | `e2e/sheet-template.spec.ts` **4 passed**（导出、吸顶、侧栏折叠持久化、多选样式+v2） |
| `lint:check` | 0 error（4 个既有 warning 在 standards/selection-trace e2e） |
| `build:fast` | 通过 |
| 数据抽查 | 导出 JSON `schemaVersion=2`，keys 仅 `schemaVersion/template/exportedAt`，无 `values/customFields/field` |
| 截图 | `test-results/tool27-sidebar-expanded-1440.png`、`tool27-sidebar-collapsed-1440.png`、`tool27-v2-multi-1440.png`、`tool27-sidebar-mobile-390.png` |

### 8.3 说明

1. 模板预设文字现在直接写在 `cell.text`（示例值）或 `cell.label`（标签）；旧字段值不去迁移，符合“可以没有迁移负担”。
2. 合并的“预设 + 用户文字”格（如“材料 / —”）中，清空用户文字会回到预设 label（“材料”），不会恢复示例值“—”；这是“预设文字=模板标签”的定义。
3. 逐格字体族在 DXF 中不生效，DXF 统一使用 `simhei.ttf`；字号、加粗、对齐会写入。
4. 多选样式以主选单元格的当前值显示，修改后覆盖全部选中格；多选不批量改文字。

