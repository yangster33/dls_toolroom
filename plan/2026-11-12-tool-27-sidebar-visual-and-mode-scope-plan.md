# 工具 27 · 侧栏视觉统一与图框 / 图签双状态收口计划

> 状态：已实施（2026-11-12），实施记录见 §7
> 分支：`feat/tool27-professional-compact`
> 日期：2026-11-12
> 范围：`src/components/layout/DlsSidebar.vue`、`src/tools/sheet_template/**`、`e2e/sheet-template.spec.ts`、`public/docs/sheet_template/**`、`plan/2026-10-11-progress-ledger.md`
> 不改：`schemaVersion: 2` 数据模型、JSON/SVG/DXF 导出格式、三栏 300 / 1fr / 340 与吸顶契约、侧栏 208/56 宽度、`localStorage['dls.sidebar.collapsed.v1']`

## 1. 已确认决策

| # | 决策 | 落地口径 |
|---|---|---|
| D1 | 双状态严格互斥（方案 A） | 网格模式下：图纸预览只出现图框可改项，图签编辑只出现图签可改项；不做“另一状态摘要入口”，需要改另一边就切 tab |
| D2 | `label` 字高归图框 | 分区编号使用 `textStyles.label`；`label` 行从图签字体区移到图框“分区字高”，图签侧只留 title / body / note |
| D3 | 侧栏 120ms 短过渡 | 宽度 120ms、文字淡出 120ms；`prefers-reduced-motion` 下由全局规则关闭 |
| D4 | 保留既有尺寸与存储 | 展开 208px / 收起 56px；存储键与移动端抽屉行为不变；e2e 宽度断言不改 |
| D5 | 只对网格模板启用过滤 | 非网格（绝对坐标）模板仍可在预览里拖拽编辑，不能一刀切隐藏面板；保留原行为并在文档注明 |

## 2. 网站侧栏

### 2.1 现状问题（对照 `DlsSidebar.vue`）

1. 收起态 `.sidebar-top` 内两个 28px 按钮 + 8px 左右内边距 + 4px gap = 76px，塞进 56px 后被压到约 18px/个，15px 图标贴边；
2. 展开态多出一条 40px 高工具条，只有右侧一个箭头，并带来 header / 工具条 / 搜索三道横线；
3. 图标三套尺度：主导航 15px、专业短标 20px（收起 22px）、折叠箭头 15px；
4. 折叠按钮 hover 变成 28px 带边框小方块，在图标列里像浮起来的按钮；
5. 宽度 180ms 过渡但文字 `display:none` 瞬收，中间一段半空；
6. `collapsed` 在 `onMounted` 才读 localStorage，每次带收起状态刷新都会先按 208px 渲染再滑到 56px；
7. 收起后文字 `display:none`，链接的可访问名只剩 `title`。

### 2.2 目标结构

```text
展开 208px                        收起 56px
┌───────────────────────┐         ┌────┐
│ 目录              ‹   │         │ ›  │  ← 同一行，按钮固定在图标列
│ 🔍 搜索工具           │         │ 🔍 │
│ 🏠 首页               │         │ 🏠 │
│ 🧰 工具索引           │         │ 🧰 │
│ 📚 标准库             │         │ 📚 │
│ ℹ 关于    ❤ 支持我    │         │ ℹ  │
│ 按专业                │         │ ❤  │
│ 电 电源   传 传输 …   │         │ 电 │
└───────────────────────┘         └────┘
```

### 2.3 实现细则

- 删除独立 `.sidebar-top`；新增 `.sidebar-rail-head`：左侧“目录”标题，右侧折叠按钮；收起时标题宽度归零、按钮居中。
- 展开态搜索框保留在标题行下方；收起态搜索框隐藏，放大镜作为导航第一项（`button.nav-item`），点击展开并聚焦搜索（沿用 `expandForSearch`）。
- 统一尺度：导航行高 36px；图标 16px，外层 20px 槽；专业短标固定 20px 盒子，去掉收起态 22px 覆盖；图标与短标视觉中线对齐。
- 激活态：`inset 2px 0 0 var(--color-primary)` + 8% 主色底 + 主色文字，不再用 `border-left` 挤占宽度。
- hover：只换底色 / 字色，不画边框；折叠与搜索按钮 24px 透明按钮，hover 只变主色。
- 过渡：`.sidebar` 宽度 120ms；`.nav-label` / `.sidebar-rail-title` 用 `max-width + opacity` 120ms 淡出与裁切；搜索框、分组标题、页脚仍即时隐藏。
- 首帧：`collapsed` 在 `setup` 同步读 localStorage（`typeof window` 保护），首帧直接 56px，不再有刷新收起动画。
- 无障碍：折叠按钮补 `aria-controls`；文字保留在 DOM（视觉裁切），链接名不丢；导航项保留 `title`。
- 移动端 <1024：侧栏固定 208px，隐藏折叠按钮与 rail 搜索按钮，恢复标题 / 文字 / 搜索框；与现抽屉行为一致。

### 2.4 验收

- 1440×900：208 ↔ 56；刷新后直接 56（无宽度滑动）；hover / active / 图标对齐符合上述尺度；
- 收起态点击放大镜展开并聚焦搜索；
- 移动端 390px：汉堡抽屉 + 208px，标题与搜索框可见；
- e2e 现有 208/56 断言保持通过。

## 3. 图框 / 图签双状态

### 3.1 状态定义

- `centerTab === 'grid'` → **图签编辑**：只暴露图签结构、文字与单元格修改项；
- `centerTab === 'preview'` → **图框预览**：只暴露图幅、边距、图框标记与显示项；
- 仅当 `isGridMode === true`（默认模板）启用过滤；绝对坐标模板保留原全量面板（D5）。

### 3.2 区域映射

| 区域 | 图签编辑（表格编辑） | 图框预览（图纸预览） |
|---|---|---|
| 左栏 | 图签模板、宽高、位置；图签字体 / 字高（title / body / note）；显示·图签 | 图幅；边距 / 图框；分区字高（label）；显示·图框 + 辅助 |
| 中栏 | 网格编辑器 + 行列 / 合并 / 宽高工具 | 画布 + 网格 / 吸附 / 缩放 / 适应 |
| 右栏 | 单元格（文字 / 样式 / 对齐 / 边框 / 复制删除）+ 校验 | 图框只读摘要 + 校验 |
| 常驻 | 撤销 / 重做 / 重置、导入导出、校验计数 | 同左 |

- 过滤只作用于“面板里的可改项”；画布元素仍受既有显示开关控制，显示状态不因切 tab 重置。
- 切换 tab 不清空选中单元格、滚动位置、草稿或 undo 栈。

### 3.3 字体 / 字高拆分

- 模板字体族 `styles.fontFamily` 同时作用于图框与图签：两侧各保留一个字体下拉，改任一处都是同一份数据，并在 hint 注明“图框与图签共用”。
- 图签侧：`title / body / note` 三行 + “按图幅推荐”（只重算这三项）。
- 图框侧：新增“分区字高”区，含 `label` 一行 + 吸附 + “按图幅推荐分区字高”；分区编号仍读 `textStyles.label`。
- 换图幅时内部仍重算全部四类字高，保持原有自动行为。

### 3.4 显示树 scope

- `ViewGroup` 新增 `scope: 'frame' | 'titleBlock' | 'both'`：
  - `frame` → frame；`titleBlock` → titleBlock；`aux` → both。
- 新增 `viewGroupsFor(scope)` 纯函数；编辑态按 `centerTab` 取 `viewGroupsFor('frame' | 'titleBlock')`，绝对坐标模式返回完整 `VIEW_TREE`。
- “全部显示 / 全部隐藏”只作用于当前状态可见的组；已存的 `dls.sheet-template.view.v1` 键不变。

### 3.5 右栏预览摘要

- 图框预览时隐藏“单元格”，新增只读“图框”段：图幅、装订边、上下左右边距、图框线宽、对中 / 分区标记；
- 图签编辑时隐藏摘要，恢复“单元格”；
- “校验”两种状态都保留。

### 3.6 提示与空态

- 左栏顶部加一行状态说明：“图框预览：这里只显示图框设置” / “图签编辑：这里只显示图签设置”；
- 预览画布页脚文案改为“图框预览只读，修改图签请回到表格编辑”；
- 图签编辑时若未选中单元格，仍显示原空态与添加按钮。

### 3.7 实现落点

| 文件 | 改动 |
|---|---|
| `src/tools/sheet_template/sheetView.ts` | `ViewScope`、组 scope、`viewGroupsFor()` |
| `src/tools/sheet_template/useSheetEditor.ts` | 双状态 computed、过滤后的 `viewTree`、`setAllView` 限当前组、字体行拆分、推荐字高拆分、图框摘要标签 |
| `src/tools/sheet_template/SheetTemplatePage.vue` | 左右栏 `v-if` 收口、分区字高区、图框摘要、状态说明、页脚文案 |
| `src/tools/sheet_template/SheetTemplatePage.css` | 状态说明、图框摘要、字体行标签列宽 |
| `src/tools/sheet_template/__tests__/sheetTemplate.spec.ts` | `viewGroupsFor` 单测 |
| `e2e/sheet-template.spec.ts` | 双状态面板断言、侧栏折叠仍通过 |
| `public/docs/sheet_template/tool.md`、`tech.md` | 双状态、字体拆分、侧栏视觉说明 |

## 4. 实施阶段

| 阶段 | 内容 | 完成标准 |
|---|---|---|
| P1 | 侧栏 rail 视觉重做 | 208/56、刷新无滑动、图标 16、短标 20、hover 无框、120ms |
| P2 | `sheetView` scope + 过滤 | 单测通过；视图状态向后兼容 |
| P3 | 字体拆分 + 左栏收口 | 图框侧只有图幅 / 边距 / 分区字高 / 显示 / 导出；图签侧反之 |
| P4 | 右栏摘要与提示 | 预览无“单元格”，有“图框”摘要；编辑态反之 |
| P5 | 测试、文档、验收 | type-check、单测、lint、build、e2e 通过；计划回填 |

## 5. 验收口径

- 侧栏：208 ↔ 56；刷新直接 56；按钮在图标列；图标 16 / 短标 20；无 hover 边框；移动端不变；
- 图框预览：左栏无“图签”“字体 / 字高（图签）”；有“图幅”“边距 / 图框”“分区字高”；右栏无“单元格”，有“图框”；
- 图签编辑：左栏无“图幅”“边距 / 图框”“分区字高”；有“图签”“字体 / 字高”；右栏有“单元格”；
- 显示面板按状态只出现图框 / 图签 / 辅助对应组；“全部显示 / 隐藏”不误伤另一侧；
- 切换 tab 不丢选中单元格、显示状态、草稿；
- 绝对坐标模板两个 tab 仍显示全量面板；
- JSON / Schema / SVG / DXF 导出不变。

## 6. 风险

| 风险 | 应对 |
|---|---|
| 收起时按钮从右滑到中 | 120ms 内完成，且始终在同一 rail 列，可接受 |
| 文字用 `max-width` 过渡出现裁切闪动 | 文字与宽度同步 120ms，配合 `overflow:hidden` + `white-space:nowrap` |
| 过滤后预览页左栏变短、滚动吸顶 e2e 失效 | 预览左栏仍含图幅 / 边距 / 分区字高 / 显示 / 导出，页面高度仍 > 900；e2e 复跑确认 |
| 绝对坐标模板误隐藏面板 | 过滤以 `isGridMode` 为总开关 |
| 字体族两处下拉被当成两份数据 | 同一 `doc.template.styles.fontFamily`，hint 注明 |
| `applyRecommendedFonts` 改到 label | 按钮只重算 title/body/note；图框侧单独给“推荐分区字高” |
| 过滤后 `setAllView` 误关另一侧 | 只遍历当前状态组；显示状态本身仍全局保存 |

## 7. 实施记录

### 7.1 已完成

#### 网站侧栏（`src/components/layout/DlsSidebar.vue`）

- 删除独立 `.sidebar-top` 工具条，新增 `.sidebar-rail-head`：
  - 展开时“目录”标题在左、折叠按钮在右；
  - 收起时标题 `max-width: 0` + `opacity: 0`，折叠按钮居中在 56px rail 的图标列上；
  - 折叠按钮 24×24、无边框，hover 只变主色，补 `aria-controls`。
- 收起态搜索由顶部按钮改为导航第一项（放大镜），保留 `expandForSearch` 的展开 + 聚焦逻辑；搜索框仍在展开态原位。
- 尺寸统一：导航行高 36px；图标 16px（左右各 2px 槽，共 20px）；专业短标固定 20px，去掉 22px 覆盖；图标与短标共用同一视觉槽。
- 激活态改为 `inset 2px 0 0 var(--color-primary)` + 8% 主色底 + 主色文字；删除 `border-left`，hover 不再画边框。
- 过渡：`.sidebar` 宽度 120ms；`.nav-label` / `.sidebar-rail-title` 用 `max-width + opacity` 120ms；全局 `prefers-reduced-motion` 继续兜底。
- 首帧：`collapsed` 在 `setup` 同步读 `localStorage['dls.sidebar.collapsed.v1']`（`typeof window` 保护），刷新直接 56px，不再先展开再收起。
- 移动端 <1024：恢复 208px、标题 / 文字 / 搜索框，隐藏折叠按钮与 rail 搜索按钮。

#### 图框 / 图签双状态

- `sheetView.ts`：
  - `ViewGroup` 新增 `scope?: 'frame' | 'titleBlock' | 'both'`，三个顶层组分别为 `frame / titleBlock / both`；
  - 新增纯函数 `viewGroupsFor('frame' | 'titleBlock')`，返回对应组 + 辅助组。
- `useSheetEditor.ts`：
  - 新增 `showFrameSettings / showTitleSettings / showCellPanel / showFrameReadout` 四个 computed；仅 `isGridMode` 时按 `centerTab` 生效；
  - `viewTree` 改为 computed：网格模板按状态过滤，绝对坐标模板返回完整 `VIEW_TREE`；
  - `setAllView()` 只遍历当前 `viewTree`，不会误关另一侧；
  - `fontRows` 拆为 `title / body / note`，新增 `zoneFontRows`（`label` → 分区编号）；
  - `applyRecommendedFonts()` 只重算图签三类；新增 `applyRecommendedZoneFont()`；换图幅仍重算四类；
  - 新增 `bindingEdgeLabel`、`frameMarksLabel` 供右栏摘要。
- `SheetTemplatePage.vue`：
  - 左栏按状态收口：图框侧为图幅、边距 / 图框、字体 / 分区字高、显示、导出；图签侧为图签、字体 / 字高、显示、导出；
  - 左栏顶部加状态说明（`scope-note`）；
  - 右栏图框预览隐藏“单元格”，新增只读“图框”摘要（图幅 / 装订 / 边距 / 图框线 / 标记）；校验常驻；
  - tab 提示改为“图纸预览 · 图框只读 / 表格编辑 · 行列轨道”；页脚增加“图纸预览只读”提示。
- `SheetTemplatePage.css`：新增 `.scope-note`、`.frame-readout`；字体行标签列 42 → 56px。

#### 文档与台账

- `public/docs/sheet_template/tool.md`：工作台状态表、使用步骤、字体拆分、显示树过滤、交互提示、Excel 编辑说明同步；
- `public/docs/sheet_template/tech.md`：侧栏实现更新，新增“图框 / 图签双状态”一节；
- `plan/2026-10-11-progress-ledger.md`：新增本轮台账。

### 7.2 验证

| 项 | 结果 |
|---|---|
| `npm run type-check` | 通过 |
| 单测 | **1129 passed / 97 files**（sheet_template 36，新增 `viewGroupsFor` 1 条） |
| `npm run lint:check` | 0 error；4 个既有 warning（standards / selection-trace e2e） |
| `npm run build:fast` | 通过 |
| e2e `e2e/sheet-template.spec.ts` | **4 passed**（新增双状态面板断言；侧栏 208/56 持久化仍通过） |
| 截图 | `test-results/tool27-grid-1440.png`、`tool27-preview-1440.png`、`tool27-sidebar-expanded-1440.png`、`tool27-sidebar-collapsed-1440.png`、`tool27-mobile-390.png` |

### 7.3 说明

1. 严格互斥只在网格模板启用；绝对坐标旧模板两个 tab 仍显示全量面板，否则预览里无法拖动编辑。
2. 字体族 `styles.fontFamily` 对图框与图签共用，因此在两个状态各保留一个字体下拉；hint 已注明。
3. 分区编号仍读 `textStyles.label`，只是编辑入口移到图框侧；图签侧逐格“文字样式”里的 `label` 选项保留。
4. 收起态 208/56、存储键与移动端抽屉行为未变；e2e 只补断言，不改既有宽度断言。

## 8. 追加：三栏改两栏（2026-11-12）

> 本节覆盖 §3.2 / §7 中的三栏布局描述：工具页由“左设置 / 画布 / 右单元格”改为“画布 / 右侧检查器”。

### 8.1 决策

| # | 决策 | 口径 |
|---|---|---|
| D6 | 两栏 | 画布 `1fr` + 右侧单一检查器 340px（≤1320 为 300px）；左栏整体移除 |
| D7 | 检查器合并 | 左栏全部设置 + 右栏单元格 / 校验 / 导出合并到同一栏；仍按双状态过滤 |
| D8 | 分组折叠 | 单元格、图幅、边距 / 图框默认展开；图签、字体、显示、导出默认收起；校验常显 |
| D9 | 窗口高度 | 工作台高度固定为 `calc(100dvh - 94px)`，画布与检查器 100% 高，检查器内部滚动 |
| D10 | 去掉画布 sticky | 两栏后检查器自身滚动，sticky 没有容器余量；靠页面滚动一次把完整工作台带入视口 |
| D11 | 去掉图框只读摘要 | 合并后图框控件就在同一栏，摘要重复 |

### 8.2 实现

- `SheetTemplatePage.vue`：
  - 删除 `.left-panel`，把图幅 / 边距 / 分区字高 / 图签 / 字体 / 显示 / 校验 / 导出搬进右侧 `.inspector`；
  - 顺序：单元格 → 图幅 → 边距 → 分区字高 → 字体 → 图签 → 显示 → 校验 → 导出；双状态 v-if 决定实际渲染；
  - 每个可折叠分组标题右侧加 `panel-toggle` 按钮（`aria-expanded` + `aria-controls`），内容用 `v-show`；
  - 顶部状态说明按模式切换；删除图框摘要与 `showFrameReadout`；
  - DOM 顺序改为画布在前、检查器在后，键盘 / 读屏顺序与视觉顺序一致。
- `SheetTemplatePage.css`：
  - `.workbench` 改 `minmax(0,1fr) 340px`，高度 `calc(100dvh - 94px)`；
  - `.canvas-panel` / `.inspector` 高 100%，检查器 `overflow:auto`；删除 sticky 与 `.left-panel/.right-panel`；
  - ≤1320 检查器 300px；<1100 检查器落到画布下方、画布 560px；≤900 单列；
  - 新增 `panel-head-actions` / `panel-toggle` / 折叠箭头样式。
- `useSheetEditor.ts`：删除 `showFrameReadout`、`bindingEdgeLabel`、`frameMarksLabel`；其余状态过滤不变。
- `e2e/sheet-template.spec.ts`：改两栏断言、分组折叠、检查器内部滚动与视口贴合；多选用例改用 `.inspector .style-grid`。
- 文档：`tool.md`、`tech.md` 同步两栏与分组折叠。

### 8.3 验证

| 项 | 结果 |
|---|---|
| `type-check` | 通过 |
| 单测 | **1129 passed / 97 files**（sheet_template 36） |
| `lint:check` | 0 error（4 个既有 warning） |
| `build:fast` | 通过 |
| e2e `e2e/sheet-template.spec.ts` | **4 passed** |
| 1440×900 | 画布约 780×806，检查器 340；向下滚约 181px 后工作台完整落在视口 |
| 1280×800 | 画布约 658×706，检查器 300 |
| 1536×699（≈125% 缩放的 1920 屏） | 初始可见约 10 行表格；下滑约 312px 后工作台完整落在 78–683 |
| <1100 | 检查器落到画布下方，画布 560px 高 |
| 截图 | `test-results/tool27-two-col-edit-1440.png`、`tool27-two-col-preview-1440.png`、`tool27-two-col-preview-1280.png` |

## 9. 追加：图签编辑所见即所得、模板自定义与导出块（2026-11-12）

> 本节覆盖 §8 中“检查器内部滚动 / 工作台固定高度”的描述。

### 9.1 决策

| # | 决策 | 口径 |
|---|---|---|
| D12 | 右侧不要滚动条 | `.inspector` 不再设 `max-height` / `overflow:auto`，检查器随内容拉长；页面滚动带走检查器 |
| D13 | 画布吸顶跟随 | `.canvas-panel` 恢复 `position: sticky; top: 78px; height: calc(100dvh - 94px)`；右侧设置再长也能看到预览 |
| D14 | 改名 | 中间 tab“表格编辑”改为“图签编辑”；提示、页脚、文档同步 |
| D15 | 所见即所得 | 图签编辑表格用与图纸同一套字体 / 字号 / 加粗 / 对齐 / 边框解析，按 4px/mm 渲染；标签超宽按图纸逻辑缩字；无边框格用虚线提示 |
| D16 | 四种模板状态 | GB / 简洁 / 极简 / 自定义；`matchTemplateKind()` 与预设逐项比较，改动即自动 `custom`；点预设按当前图幅恢复该预设图签与默认字体 |
| D17 | 导出两个块 | SVG 输出 `sheet-frame-block` / `sheet-title-block` 两个组；DXF 输出 `SHEET-FRAME-BLOCK` / `SHEET-TITLE-BLOCK` 两个块，图纸空间仅两个 `INSERT` |

### 9.2 实现

- `SheetTemplatePage.css`：
  - `.canvas-panel` 恢复 sticky（top 78、height `100dvh - 94px`）；
  - `.inspector` 去掉高度 / 溢出限制，右侧无内部滚动条；
  - ≤1100 画布 static 560px，检查器落到下方。
- `SheetTemplatePage.vue`：
  - tab / 提示 / 页脚文案改为“图签编辑”；
  - 图签模板 segmented 改四列，新增不可点的“自定义”状态标签（`segmented-state`），改动后自动高亮。
- `TitleBlockGridEditor.vue`：
  - 单元格按 `template.styles` + 逐格覆盖计算 `fontFamily / fontSize / bold / align / valign / border`；
  - 字号 = mm × 当前表格比例（默认 4px/mm）；标签按图纸的 `measureTextWidth` 逻辑缩到格宽；
  - 值文字允许换行；`border:false` 用虚线区分可编辑边界。
- `sheetTemplate.ts`：
  - 新增 `TemplateKind`、`stableStringify`、`matchTemplateKind(template)`；
  - 比较 `titleBlock` + `styles` 与 GB / 简洁 / 极简预设。
- `useSheetEditor.ts`：`activeTemplateKind` 改为 computed；点预设时重建默认样式；导入后由结构自动判定。
- `useSheetExport.ts`：去掉 `activeTemplateKind` 依赖。
- `sheetSvg.ts`：图框 / 图签各一个 `<g>`；交互层插到 `</svg>` 前。
- `sheetDxf.ts`：两个 `addBlock` + 两个 `addInsert`；按 `group.startsWith('titleBlock')` 分块。
- 文档：`tool.md`、`tech.md` 同步两栏吸顶、WYSIWYG、四态模板、两个导出块。

### 9.3 验证

| 项 | 结果 |
|---|---|
| `type-check` | 通过 |
| 单测 | **1132 passed / 97 files**；sheet_template **39 passed**（新增 3 条预设匹配 + SVG/DXF 块断言） |
| e2e | **5 passed**（新增 WYSIWYG / 自定义 / 无内部滚动 + 吸顶断言） |
| `build:fast` | 通过 |
| 模板 | 默认 GB；改字体 → custom；点 GB 恢复 GB；边框 / 边距改动不影响预设判定 |
| 导出 | SVG 两组、DXF 两个块 + 2 个 INSERT |
| 截图 | `test-results/tool27-wysiwyg-custom-1440.png`、`tool27-two-col-edit-1440.png`、`tool27-two-col-preview-1440.png` |

## 10. 追加：DXF 图签与预览真实所见即所得（2026-11-13）

### 10.1 问题

§9 的“所见即所得”只覆盖了图签编辑表格，DXF 仍与预览差距很大：中文标签/正文在 CAD 里比预览大一圈，图签行内文字互相压线，长值溢出相邻单元格。根因是 §9 的字高校准方向错误：

- 浏览器 `font-size` 是 em 尺寸；DXF `TEXT` 的 `height` 是 cap height（大写字母高度）。
- SimHei 的 `unitsPerEm = 256`、`sCapHeight = 176`，cap/em = 0.6875。
- 旧实现按“中文 1.12 / 英文 0.8”校准：中文被放大 12%，5mm 正文在 CAD 里变成约 7.8mm 高，7mm 行高直接压线；英文又被缩小，中文和数字大小不一致。

### 10.2 修正

| # | 项 | 口径 |
|---|---|---|
| D18 | 统一字高比例 | DXF 文字高度 = `fontSize × 0.6875 × textScale`，中英文同一比例，不再按内容分别放大/缩小 |
| D19 | 关闭校准仍保留 | 取消勾选“按预览视觉校准 DXF 字高”时输出名义字高，供需要严格按 CAD 字高出图的用户使用 |
| D20 | 颜色分层 | 预览的墨色分层映射为 ACI：正文/图框 7、标签/分区编号 8、纸张边界 9 |
| D21 | 表格 inline 同源 | `TitleBlockGridEditor` 复用 `wrapText` / `measureTextWidth` 与 `buildSheetLayout` 的 inline 判定：短单元格的“预设 + 用户文字”同行左右排，高单元格仍上下排 |
| D22 | 不改变导出格式 | 仍是两个块 + 两个 INSERT；JSON/Schema/SVG 不变 |

### 10.3 验证

| 项 | 结果 |
|---|---|
| 单测 | `sheetTemplate` 39 passed；新增“CJK / 拉丁同比例”与标签字高断言 |
| e2e | **6 passed**；新增“短单元格 inline”断言 |
| 视觉核对 | 用同一模板导出 SVG 与 DXF，经 DXF 渲染器比对：图签文字高度、换行、左右对齐与预览一致；中文不再压行 |
| `type-check` / `lint` | 通过 |
| 截图 | `test-results/tool27-dxf-wysiwyg-1440.png`（修复后 DXF 与 SVG 图签对照） |

### 10.4 说明

- 逐格字体族仍只在 SVG/浏览器生效；DXF 统一 `simhei.ttf`。
- 加粗会切到 `SHEET-TITLE` 样式，但 SimHei 无独立粗体字重，CAD 里通常看不出明显加粗。
- 若项目要求 DXF 的 `height` 等于名义字高（5mm），关闭校准即可；代价是 CAD 里的视觉高度会比预览大。
