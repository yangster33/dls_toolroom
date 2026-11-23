# 整改总台账（Progress Ledger）

> **用途**：单一事实来源，汇总各阶段已修/待办条目及其提交哈希。
> **维护方式**：每完成一批改动，更新「已完成」表与「待办」表状态。
> **配套**：各阶段的详细计划与执行记录见 `plan/2026-10-10-*.md`、`docs/2026-10-10-*.md`、`docs/2026-10-12-*`（C4）与 `docs/2026-10-15-d3-fix-record.md` / `docs/2026-10-15-d1-fix-record.md`。

| 属性 | 值 |
|---|---|
| 审查基线 | `c096944`（2026-10-09 审计） |
| 台账更新 | 2026-11-23（工具 27 图签编辑与图纸预览同源） |
| 当前 HEAD | `2b6e1f2`（图纸页文档收尾） |
| 工具数 | 32 个路由（含 5 个选型工具、sheet_template、room_layout） |
| 测试 | **1593 passed / 152 files** |
| 最近更新 | 2026-11-23 · **工具 27：图签编辑 ↔ 图纸预览同源**；SVG 叠层复用 `buildSheetLayout`，去掉 22px 轨道夹断，A5 改统一等比缩放，valign 生效 |

---

## 一、已完成台账

### 2026-11-23 · 工具 27：图签编辑 ↔ 图纸预览同源（方案 A）

| # | 项 | 结果 |
|---|---|---|
| 1 | 文字同源 | 图签编辑新增 SVG 文字叠层，直接消费 `buildSheetLayout().texts`；网格只画边框 / 选中 / 空位 / 输入框；`cell-label` / `cell-value` 降为 sr-only |
| 2 | 轨道几何 | 删除 `Math.max(22, size*scale)` 逐轨夹断；GB 图签 720×224px（180×56mm），2mm 窄轨 8px；删除表框 `min-width:100%` |
| 3 | 统一缩放 | `titleBlockFitScale()` 改 `min(sx,sy)`；A5 竖版图签 118×56 → **118×36.7**，内边距 / 换行宽 / inline 间距随 `textScale` 缩 |
| 4 | valign | 预览与 DXF 真正使用 top/middle/bottom；label+value 的 label 固定顶部，valign 只移动值块；inline 固定 middle |
| 5 | 兼容 | JSON / Schema / `SheetPage` 契约不变；A0–A4 布局与 DXF 快照逐字不变；A5 DXF/图纸页随统一缩放变化 |
| 6 | 测试 | 单测 **1593 passed / 152 files**（sheet_template 145）；图签 e2e **12 passed**；`type-check`、`lint:check`（0 error）、`build-only` 通过 |

文档：`plan/2026-11-23-tool-27-grid-wysiwyg-parity-plan.md`（§9 实施记录）、`public/docs/sheet_template/tool.md`、`tech.md`。

### 2026-11-13 · 工具 27：DXF 图签与预览真实所见即所得

| # | 项 | 结果 |
|---|---|---|
| 1 | 字高校准 | 中英文统一 `fontSize × 0.6875`（SimHei cap/em）；删除“中文 1.12 / 英文 0.8”的内容相关校准 |
| 2 | 压行修复 | 5mm 正文在 CAD 中约 7.8mm 高 → 3.44mm，7mm 行高不再压线；长值按预览换行后逐行输出 |
| 3 | 颜色分层 | 预览墨色映射 ACI：正文 / 图框 7、标签 / 分区编号 8、纸张边界 9 |
| 4 | 表格 inline | `TitleBlockGridEditor` 复用 `wrapText` / `measureTextWidth` 与 `buildSheetLayout` 的 inline 判定，短单元格“预设 + 用户文字”同行 |
| 5 | 兼容 | 关闭校准仍输出名义字高；JSON / Schema / SVG / 两个导出块不变 |
| 6 | 测试 | 单测 **1132 passed / 97 files**；sheet_template 39；图签 e2e **6 passed**；`type-check`、`lint` 通过 |

文档：`plan/2026-11-12-tool-27-sidebar-visual-and-mode-scope-plan.md`（§10）、`public/docs/sheet_template/tool.md`、`tech.md`。

### 2026-11-12 · 工具 27 + 主框架：侧栏视觉收口、图框 / 图签双状态面板

| # | 项 | 结果 |
|---|---|---|
| 1 | 侧栏入口 | 折叠按钮并入“目录”标题行；收起态放大镜作为导航第一项，点击展开并聚焦搜索 |
| 2 | 侧栏视觉 | 行高 36px、图标 16px（20px 槽）、专业短标 20px；激活态用 inset 竖条；hover 不画框 |
| 3 | 侧栏过渡 | 宽度与文字 120ms；`collapsed` 在 setup 同步读，刷新首帧即 56px |
| 4 | 双状态 | 网格模板：图框预览只留图幅 / 边距 / 分区字高 / 图框显示；图签编辑只留图签 / 图签字体 / 图签显示 |
| 5 | 字体拆分 | `label`（分区编号）归图框，`title / body / note` 归图签；字体族共用 |
| 6 | 显示树 | 顶层组加 `scope`，按状态过滤；“全部显示 / 隐藏”只作用当前组 |
| 7 | 兼容 | 绝对坐标模板不启用过滤；208/56、存储键、导出格式不变 |
| 8 | 测试 | 1129 passed / 97 files；图签 e2e 4 passed；`type-check`、`lint:check`、`build:fast` 通过 |

文档：`plan/2026-11-12-tool-27-sidebar-visual-and-mode-scope-plan.md`（§7 实施记录）。

### 2026-11-12 · 工具 27：三栏改两栏（画布 + 右侧检查器）

| # | 项 | 结果 |
|---|---|---|
| 1 | 布局 | 300 / 1fr / 340 → 1fr / 340；1440×900 画布约 468 → 780 |
| 2 | 检查器 | 左设置、右单元格、校验、导出合并为右侧单栏；分组折叠，单元格 / 图幅 / 边距默认展开 |
| 3 | 高度 | 工作台高度 `calc(100dvh - 94px)`，画布与检查器 100% 高、检查器内部滚动；向下滚一次带入视口；去掉 sticky |
| 4 | 响应式 | ≤1320 检查器 300px；<1100 检查器落到画布下方、画布 560px；≤900 单列 |
| 5 | 兼容 | 双状态过滤、导出格式与数据模型不变；删除重复的图框只读摘要 |
| 6 | 测试 | 单测 1129 passed / 97 files；图签 e2e **4 passed**；`type-check`、`lint:check`、`build:fast` 通过；截图 `tool27-two-col-*.png` |

文档：`plan/2026-11-12-tool-27-sidebar-visual-and-mode-scope-plan.md`（§8 追加）。

### 2026-11-12 · 工具 27：图签编辑所见即所得、模板自定义与导出块

| # | 项 | 结果 |
|---|---|---|
| 1 | 布局 | 右侧检查器去掉内部滚动条；画布 `sticky` 跟随窗口（top 78、height `100dvh - 94px`） |
| 2 | 命名 | Tab“表格编辑”改为“图签编辑”，提示 / 页脚 / 文档同步 |
| 3 | 所见即所得 | 表格按 4px/mm 渲染字体 / 字号 / 加粗 / 对齐 / 边框；标签超宽缩字、值文字换行 |
| 4 | 模板四态 | GB / 简洁 / 极简 / 自定义；`matchTemplateKind` 自动判定，点预设恢复默认图签与字体 |
| 5 | 导出块 | SVG `sheet-frame-block` / `sheet-title-block`；DXF `SHEET-FRAME-BLOCK` / `SHEET-TITLE-BLOCK` + 2 INSERT |
| 6 | 测试 | 单测 **1132 passed / 97 files**（sheet_template 39）；图签 e2e **5 passed**；type-check、lint、build 通过 |

文档：`plan/2026-11-12-tool-27-sidebar-visual-and-mode-scope-plan.md`（§9 追加）。

### 2026-11-12 · 工具 27 + 主框架：侧栏窄栏、单元格 v2、逐格样式与多选

| # | 项 | 结果 |
|---|---|---|
| 1 | 网站侧栏 | 208 ↔ 56px 图标窄栏，默认展开，`localStorage` 记忆；移动端保持原抽屉 |
| 2 | 单元格 v2 | 删除 `field`/`values`/`customFields`；`schemaVersion: 2`；默认模板字段格转预设文字；不迁移 v1 |
| 3 | 文字 | 只有模板预设 `label` 与用户文字 `text`；恢复预设、清空用户文字 |
| 4 | 逐格样式 | 字体、字号、加粗、文字样式、水平/垂直对齐、边框；SVG 逐格字体，DXF 字体族统一 |
| 5 | 多选 | 表格 Shift/拖动多选，批量修改样式，一次撤销 |
| 6 | 测试 | 1128 passed / 97 files；图签 e2e 4 passed；`build:fast`、`lint:check` 通过 |

文档：`plan/2026-11-12-tool-27-sidebar-and-cell-style-plan.md`（§8 实施记录）。

### 2026-11-12 · 工具 27 专业模式吸顶预览与单元格简化（分支 `feat/tool27-professional-compact`）

| # | 项 | 结果 |
|---|---|---|
| 1 | 网站侧栏 | 保持原样，不折叠；滚动时仍固定在视口 |
| 2 | 布局 | 恢复原三栏 300 / 1fr / 340；删除第一版精简/完整与抽屉方案 |
| 3 | 预览 | 中间画布 sticky（top 78、height `100dvh - 94px`）；滚动左侧设置时预览固定可见；右栏同样吸顶 |
| 4 | 单元格 | 只保留预设字段 / 自定义文字、文字样式、水平对齐、边框、复制/删除；删除标签、坐标、行列跨度、字号覆盖、粗细、垂直对齐、字段值长列表 |
| 5 | 引导 | 暂时移除新手引导，专一完善专业模式 |
| 6 | 兼容 | `schemaVersion: 1`、JSON Schema、SVG/DXF 导出与排版引擎未改 |
| 7 | 测试 | 单测/e2e/`build:fast` 通过（本轮最终数据回填至计划 §9） |

文档：`plan/2026-11-12-tool-27-professional-compact-plan.md`（§9 实施记录，含“边侧栏”理解修正）。

### 2026-11-11 · 工具 25/26 透明度改造 + 简易/专业双模式（`66525e3` / `2e455bd` / `8803569` · `0d09409` / `ad8d952` / `2414803`）

| # | 项 | 结果 |
|---|---|---|
| 1 | 基线 | 两条分支先 rebase 到 master，直接复用 `src/tools/shared` 的组件、组合式与两套 CSS |
| 2 | 工具 25 | 8 步计算书 + 41 行参数说明 + 9 条校核卡；简易 7 个控件、1 张 9 行假定卡；页面 +301 / −655 |
| 3 | 工具 26 | 8 步计算书（详细/面积分支）+ 5 条校核卡；简易 6 个控件、两张假定卡（面积法 6 行 / 详细法 9 行）；页面 +320 / −651 |
| 4 | 一致性 | 专业默认结果与改造前完全一致；两个工具只新增展示用 `drivers` |
| 5 | 测试 | 1108 / 91 files（25 新增 32、26 新增 40） |
| 6 | 截图 | `test-results/tool25-simple.png`、`tool26-simple.png`、`tool26-professional.png` |

文档：两份透明度计划 §13、`plan/2026-11-11-tool-25-26-simple-mode-plan.md` §11。

### 2026-11-11 · 选型工具共用模块抽取（`1ec718e` / `bda2e9f` / `948a080` / `9e6fb6c`）

| # | 项 | 结果 |
|---|---|---|
| 1 | 类型与工具 | `src/tools/shared/calcTrace.ts` + `report.ts`；两工具 calculationSteps / checkDetails 去重 290 / 115 行 |
| 2 | 组件 | SymbolChip / CalcBook / CheckList / ResultStrip / ParamDocs / AssumptionCard / ModeSwitch + 统一 UnitField |
| 3 | 组合式 | useSymbolLink（chip ↔ 输入高亮）、useUiMode（快照/持久化/重置）、useCopyText |
| 4 | 页面壳样式 | `src/assets/selection-tool.css`（473 行）；两页 scoped 样式 442 / 394 → 20 / 57 行 |
| 5 | 页面规模 | cable 1860 → 1118、battery 1456 → 730 行；dc / hvac 的 UnitField 统一并修复空值 bug |
| 6 | 测试 | 1058 / 87 files（shared 20） |

文档：`plan/2026-11-11-selection-tool-shared-modules-plan.md`（§8 实施记录）。

### 2026-11-11 · 工具 24 蓄电池选型简易 / 专业双模式（`d1b49ec` / `8ab25f0` / `83cee3c`）

| # | 项 | 结果 |
|---|---|---|
| 1 | 简易默认值 | `SIMPLE_MODE_FIXED` + `createSimpleInput()`：cosφ 0.9、η 0.95、η线 0.99、30 ℃、K 1.25/1.20、12 V、1.75 V、N_par 4、W/单体不校核、DOD 0.9 / SOH 0.8 / KT 1.0 / C_max 1.0 |
| 2 | 自动取值 | 备电时长 → η_ah 查表；标称电压 → U_min = 0.85×标称（实施时由 0.9 下调，0.9×480=432 V 会高于 420 V 终止电压） |
| 3 | 模式开关 | 页头「简易 / 专业」，默认简易；`localStorage['dls.battery-sizing.ui-mode.v1']`；两侧快照；重置按模式 |
| 4 | 透明度 | 常驻提示、11 行假定卡（锂电 9 行）、结果条「简易」徽标、结论/计算书/报告模式行；计算书 η_ah 标「查表」 |
| 5 | 测试 | 1043 / 84 files（battery_sizing 40，新增 7） |
| 6 | 截图 | `test-results/simple-battery-default.png`、`simple-battery-assumptions.png`、`simple-battery-lithium.png` |

文档：`plan/2026-11-10-battery-sizing-simple-mode-plan.md`（§2 口径确认、§10 实施记录）、`public/docs/battery_sizing/{tool,method,tech}.md`。

### 2026-11-10 · 工具 24 蓄电池容量计算（`b91354e` / `711b9a8` / `1bca474` / `8018615`）

| # | 项 | 结果 |
|---|---|---|
| 1 | 基线 | 先 rebase 到 master；分支由 `9f37ec1` 前进 17 个提交，拿到工具 23 的计算书 / 可追溯基线 |
| 2 | 计算书 | 铅酸 8 步 / 锂电 6 步；公式、代入、结果、符号 chip（输入 / 查表 / 计算 / 常数 / 默认） |
| 3 | 控制项 | `drivers`：铅酸「安时容量」，锂电「能量容量」/「放电倍率」；速览条与校核卡同步标注 |
| 4 | 校核明细 | 可展开卡片：要求 / 实际 / 裕度 / 为什么 / 跳转计算书；铅酸补「容量系数 / 温度」行 |
| 5 | 参数说明 | 32 行，含含义、位置、影响方向、来源、可修改、依据 |
| 6 | 视口 | 右栏吸顶速览 + 计算书默认折叠；`tool-detail-battery_sizing` 改 window 滚动以支持 sticky |
| 7 | 测试 | 1036 / 84 files（battery_sizing 33） |
| 8 | 公共样式 | `0747ffd` 抽出 `src/assets/calc-trace.css`（`.calc-trace` 前缀），工具 23/24 共用，删约 950 行重复 CSS |

文档：`docs/2026-11-10-tool-24-battery-sizing-transparency-plan.md`（§13 实施记录）、`public/docs/battery_sizing/{tool,method,tech}.md`。

### 2026-11-10 · 工具 23 电缆选型（`fbee2a2` / `15a36c0` / `0724a94` / `8332357` / `5c85ce0` / `ed45caf`）

| # | 项 | 结果 |
|---|---|---|
| 1 | 口径调整 | 成束按敷设方式分表；并联计入成束；埋地间距/土壤热阻率；三次谐波；熔断器 k3；启动压降 |
| 2 | 计算书 | 7 步逐步推导，步骤可折叠，关键值摘要，控制项标记 |
| 3 | 可追溯 | 符号来源标签（输入/查表/计算/常数/默认）；参数表“来源/可修改”；kt/kg/ks/kh 表号与插值；R 的 ρθ 推导 |
| 4 | 视口 | 右栏吸顶速览 + 计算书默认折叠；1440×900 页面 3110→1998px |
| 5 | 测试 | 1004 / 81 files（cable_sizing 52） |
| 6 | 直流模式 | 回路类型/导线制式/厂家 DC 表/DC 压降/保护说明；只算电缆；默认 3 根表保守 |
| 7 | 校核明细 | 可展开卡片；谐波/中性线行；控制/裕度/为什么；跳转计算书 |

文档：`plan/2026-11-09-cable-sizing-tool23-plan.md`、`docs/2026-11-09-cable-sizing-ui-transparency-plan.md`、`docs/2026-11-09-cable-sizing-traceability-plan.md`。

### 2026-11-10 · 工具 23 简易 / 专业双模式（`a3cb591` / `5424d29`）

| # | 项 | 结果 |
|---|---|---|
| 1 | 模式开关 | 同页「简易 / 专业」，默认简易；`localStorage['dls.cable-sizing.ui-mode.v1']`；两侧快照，切回专业保留已改参数 |
| 2 | 简易模式 | 9 个核心输入；cosφ=1、η=1、Kd=1、h3=0、1 回 / 1 根、X=0.08、Isc=6 kA、t=0.1 s、40 ℃、In 自动、MCB |
| 3 | 透明度 | 常驻提示 + 假定卡（随直埋 / 直流增减）+ 结果条「简易」徽标 + 结论行 + 计算书模式行 + 报告模式行 + 热稳定“按假定 6 kA”备注 |
| 4 | 重置 | 按模式恢复 `createSimpleInput()` / `createDefaultInput()` |
| 5 | 测试 | 1013 / 82 files（cable_sizing 61，新增 4 条） |
| 6 | 截图 | `test-results/simple-default.png` 等 5 张 |

文档：`plan/2026-11-10-cable-sizing-simple-mode-plan.md`。

### 阶段 0 · 止血（提交 `161ac81`，2026-10-10）

| # | 编号 | 问题 | 提交 |
|---|---|---|---|
| 1 | P0-1 | CSV 空经纬度被当作 (0,0) 几内亚湾（4 处 + 共享 `coordinateValue.ts`） | ✅ |
| 2 | P0-2 | KML `<coordinates>` 无空格分隔时坐标错位（方案有变更，见记录 §3.1） | ✅ |
| 3 | P0-3 | 中文色名 Google 图钉是死代码（`PointRow.colorRaw`） | ✅ |
| 4 | P1-1 | `ToastContainer` 从未挂载，toast 静默丢失 | ✅ |
| 5 | P1-2 | `GeoDataPage` 错误对话框绑定错变量，导出失败不可见 | ✅ |
| 6 | P1-3 | `opacity = 0` 被 `\|\|` 吞成 0.5 | ✅ |
| 7 | P2-5 | 补声明幽灵依赖 `date-fns` | ✅ |
| 8 | P2-1 | 删死配置 `tailwind.config.js`（产物 MD5 证明无影响） | ✅ |
| 9 | P3-1 | 删 1114 行重构残留死代码 | ✅ |
| 10 | 旧P1-7 | `matchCount` 清空 → `k=0` → TypeError 崩溃 | ✅ |
| 附加 | P1-4 | `resolveDuplicates` 重名导致 ZIP 内文件互相覆盖 | ✅ |
| 附加 | — | `validateFilenameTemplate` 空占位符 + `generateFilename` 兜底两个死分支 | ✅ |
| 附加 | — | 删 29 个 `debug.log` 本地垃圾 | ✅ |

### 阶段 1 · 门禁生效（提交 `7c4489b` + `30a5403`，2026-10-10）

| # | 编号 | 问题 | 提交 |
|---|---|---|---|
| 1 | P2-3 | eslint **133 error → 0**（112 `no-explicit-any` + 17 unused + 2 其他） | ✅ |
| 2 | P2-4 | `vitest.config.ts` 独立化（不读 `.env`、不挂 mock/devtools） | ✅ |
| 3 | P2-2 | `build` 前置全部门禁，并反证会因 type error 中止 | ✅ |
| 4 | P2-9 | prettier 门禁 + 全仓格式化基线（216 files → 0） | ✅ |
| 5 | P2-6 | `engines` 收紧 `>=22.17.0`；CI/`.nvmrc` 统一 Node 24 | ✅ |
| 6 | P2-7 | `.env` 去重；`VITE_ENABLE_MOMENT_TAB` 默认值入码 | ✅ |
| 附加 | — | 给 `frappe-gantt` 补 `src/types/frappe-gantt.d.ts`（替代 `@ts-ignore`） | ✅ |
| 附加 | — | 修 3 个被 `as any` 掩盖的真 bug（turf v7 `intersect` 双参、`latLngBounds` 双参、leaflet `TileLayer.extend` 构造签名） | ✅ |
| 附加 | — | 清掉 `tsconfig.node.json` 引用的 `cypress.config.*` | ✅ |

### 阶段 2（部分）· 正确性（提交 `51ae048` / `0a33d99` / `589ef0c`，2026-10-10）

| # | 编号 | 问题 | 提交 |
|---|---|---|---|
| 1 | P0-6 | 批量高程查询：分批 + 超时 + 逐点 error；缺失值不再当 0 米 | ✅ |
| 2 | P0-5 | CGCS2000 参数清空：三层防御阻止 NaN 进导出文件 | ✅ |
| 3 | P0-4 | 畸形几何：解析层拆分 + 分析层逐要素容错 + UI 部分成功 | ✅ |

### 新增测试（相对基线 `c096944`）

| 文件 | 用例数 |
|---|---|
| `elevation_query/__tests__/elevationService.spec.ts` | 11 |
| `utils/__tests__/coordTransform.spec.ts` | 21 |
| `geo_data/__tests__/geoAnalysisService.spec.ts` | 追加 10（原 21 保留） |
| `geo_data/__tests__/multiGeometrySplit.spec.ts` | 3 |
| `utils/__tests__/coordinateValue.spec.ts` | 17 |
| `elevations_batch/__tests__/TemplateReader.spec.ts` | 14（D1 已删除，用例迁入 `templateRowReader.spec.ts`） |
| `get_add/__tests__/TemplateReader.spec.ts` | 6（D1 已删除，同上） |
| `template_export/__tests__/useTemplateExport.spec.ts` | 27 |
| A 档新增：`skipRows`/`weatherHistoryChart`/`geocodeStore`/`amapService`(追加)/`safeUrl` | +29 |
| B3 新增：`kml_viewer/__tests__/KmlViewerPage.spec.ts` | +4 |
| B2 新增：`fetchWithTimeout`(22) / `weatherHistoryService`(4) / `earthquakeService`+2 / `gdacsService`+2 / `DlsComment`(3) | +33 |
| B1 新增：`arrayUtils`(14) / `TemplateExporter`追加(3) | +17 |
| B5 新增：`templateHandler`+3（D1 已删）/ `CsvParser`+3 / `TemplateValidator`+2 / `TemplateReader`(基站)+3 | +11 |
| B4 新增：无（构建配置，以首屏体积与 e2e 验收） | — |
| C1 新增：`distance_sensor/__tests__/TemplateReader.spec.ts` | +13 |
| C2 新增：`coordsConversion.spec.ts` 追加 | +5 |
| C3 新增：`utils/__tests__/shallowRefArray.spec.ts` | +4 |
| C4-1 新增：`utils/__tests__/yieldToUI.spec.ts` / `geo_data/__tests__/parseProgressYield.spec.ts` | +9 |
| C4-2 新增：`TemplateReader`+4 / `TemplateExporter`+7 / `elevations_batch`+2 / `get_add`+1 / `distance_sensor`+1 | +15 |
| C4-3 新增：`utils/__tests__/exceljsPipeline.spec.ts`（产物逐格比对）/ `geo_data/__tests__/exportXlsxParity.spec.ts` / `coordsConversion`+2 / `GisToExcelExporter`+4 | +22 |
| C4-4 新增：`utils/__tests__/filePipelineClient.spec.ts`（协议/降级/取消/空闲释放） / `e2e/worker-pipeline.spec.ts` | +24 |
| C4 收尾新增：`geo_data/__tests__/parseKmzGeometry.spec.ts` / `utils/__tests__/abort.spec.ts` | +14 |
| **小计（C4 收尾时，2026-10-12）** | 524 → **775** / 50 → **57 files** |

#### 后续调整（D3 / D1，2026-10-15）：测试数下降但覆盖不减

删掉的全部是「只测死代码 / 只测重复实现」的用例，新增的用例把被删 spec 的回归逐条接走：

| 批次 | 变动 | 用例数 |
|---|---|---|
| D3 | 删 `coord_convert/__tests__/coordinateInputStore.spec.ts`（随死 store 一起删） | −6 / −1 file |
| D1 | 删 `elevations_batch`（14）+ `get_add`（6）两份 reader spec（实现逐字节相同，其回归已逐条合并进新 spec） | −20 / −2 files |
| D1 | 新增 `utils/__tests__/templateRowReader.spec.ts`（28）：两份旧 spec 的回归**逐条合并** + `readRows` 契约 5 条 + 别名原语 2 + `get_lonlat` 首份 reader 用例 4 + 1200 行进度 1 | +28 / +1 file |
| D1 | 删 `utils/__tests__/templateHandler.spec.ts`（21 条只测生产零调用的同步工厂；其中 B5 的严格解析回归已由 `coordinateValue.spec.ts` 逐条覆盖同一批输入） | −21 / −1 file |
| **合计（当前）** | 524 → **775**（C4 收尾）→ **769**（D3）→ **777**（D1 收敛 reader）→ **756**（D1 删死层）/ 50 → **54 files** | 净 −19，无覆盖损失 |

### 门禁基线演进

| 检查项 | 基线 `c096944` | 当前 |
|---|---|---|
| `type-check` | 0 错误 | ✅ 0 |
| `oxlint` | 0 / 0 | ✅ 0 / 0 |
| `eslint` | ❌ 133 errors | ✅ **0** |
| `prettier --check` | ❌ 216 files 不符 | ✅ 全符合 |
| `vitest` | 524 / 35 files | ✅ **963 / 78 files** |
| `playwright`（生产构建） | 未验证 | ✅ 6 passed / 1 flaky → C4 后 **dev 8 passed · preview 7 passed**（新增 worker 链路用例，断言 worker 模块响应 200） |
| 产物一致性（C4 新增项） | — | 4 处导出与旧实现**逐格一致**（黄金参考内联在 spec 里，另有变异验证） |
| 主线程阻塞（C4 新增项） | — | 5 万行导入 **~1900ms → 几十 ms**（Node 基准 + e2e 证真实加载） |
| `npm run build` | 不带门禁 | ✅ 全链路通过 |

### 2026-11-09 · E3 / F3 / F4（提交 `5d761a5`）

依据 [`../docs/2026-11-09-e3-f3-f4-fix-record.md`](../docs/2026-11-09-e3-f3-f4-fix-record.md)。

| 项 | 改动 | 测试 |
|---|---|---|
| **E3** | 浏览量只由 `router.afterEach` 上报；`DlsComment` 删除 `incrementView`，只读统计 | 挂载后无 `/view` POST（1 条） |
| **F3** | `elevations_batch` / `distance_sensor` / `GeocodeCommon` 的 XLSX 解析改走 `filePipeline.parse`；新增 `matrixToRows` 通用行整形 | `matrixToRows` 5 条 |
| **F4** | `GeoFeature` 删除 `feature: GeoJSON.Feature` 及两处赋值，消除大文件强引用 | parseKML 结果不含 `feature`（1 条） |

门禁：type-check 0 / oxlint 0·0 / eslint 0 / prettier 全符合 / vitest **887 passed · 72 files** / `build-only` 成功。

### 2026-11-09 · F1 / F2 / D4 e2e / D5（提交 `28f7196` / `cfee896` / `e8554ff` / 分支 `8ce26e1`）

依据 [`../docs/2026-11-09-f1-f2-e2e-d5-fix-record.md`](../docs/2026-11-09-f1-f2-e2e-d5-fix-record.md)。

| 项 | 改动 | 提交 |
|---|---|---|
| **F2** | `autoBorder()`：≤ 20000 行带边框，超过自动关闭；`TemplateExporter` / `GisToExcelExporter` 接入 | `28f7196` |
| **F1** | `vercel.json` 与 nginx snippet 增加 CSP，强制 `worker-src 'self'`；新增部署配置测试 | `cfee896` |
| **D4 e2e** | KML 查看器（上传/图层树/显隐/测距/采点）与 Geocode（CSV/XLSX 导入 + Worker 断言） | `e8554ff` |
| **D5** | `SheetTemplatePage.vue` 3484 → **1161 行**；样式抽 `SheetTemplatePage.css`，逻辑拆 `useSheetEditor` / `useSheetGrid` / `useSheetExport` / `useSheetStatus` / `sheetTemplateUi`；新增页面 e2e | 分支 `8ce26e1`（已合并） |

### 2026-11-09 · room_layout MVP（提交 `743a20c`）

依据 [`../docs/2026-11-09-room-layout-mvp.md`](../docs/2026-11-09-room-layout-mvp.md)。

- 矩形/L 形房间、横向机柜列、电源/电池/空调、柱网、馈线窗；
- 主干 + 分支走线架，AC/DC/光纤/信号四类曼哈顿束路由；
- 多起点模拟退火，输出 Top 3；同 seed 可复现；
- 分层 SVG / PNG / JSON 导出；
- 新增 5 条生成器单测 + 1 条 Playwright e2e；
- 全量测试 **963 passed / 78 files**。

---

## 二、待办台账

### A 档 · 立即可做（约 1.5 小时）

| # | 编号 | 问题 | 工作量 | 状态 |
|---|---|---|---|---|
| A1 | P1-5 | `skipRows` 差一错：`slice(skipRows-1)`，填 1 等于不忽略 | 15 min | ✅ `f013589` |
| A2 | P1-10 | `weatherHistoryChart` 的 `return {}` 是 truthy → `setOption({},true)` 清空上一个图表 | 30 min | ✅ `5957c24` |
| A3 | P2-12 | `geocodeStore` 的 `apiKeys` 明文持久化到 localStorage | 15 min | ✅ `81f9099` |
| A4 | P2-13 | 无效 Key 时弹窗把含完整 Key 的 URL 渲染到 DOM | 20 min | ✅ `7a7a285` |
| A5 | P2-14 | GDACS 外链未过滤 `javascript:` 协议 | 20 min | ✅ `248b485` |

### B 档 · 值得排期（✅ 全部完成，2026-10-11）

| # | 编号 | 问题 | 工作量 | 状态 |
|---|---|---|---|---|
| B1 | P2-19 | `push(...arr)` / `Math.max(...arr)` 共 20 处，大数据量 `RangeError`（另 ganttTaskUtils 已于前批次修复） | 3 h | ✅ `460c002` |
| B2 | P2-15 | 4 处裸 `fetch` 无 `AbortController` + 超时 | 2 h | ✅ `c8903b5` |
| B3 | P2-14 | `KmlViewerPage:611` fullscreenchange 监听器泄漏；甘特图重复实例化累积监听器 | 1 h | ✅ `c93a842` |
| B4 | P2-11 | `manualChunks` 判据撞车，首屏含 datepicker/draggable；实测 387 KB→129 KB (gzip) | 3 h | ✅ `b98b0cd` |
| B5 | P1-9 | `parseFloat` 宽松前缀，脏数据被"净化"（审计 8 处，实修 10 文件 20+ 站点） | 2 h | ✅ `b4c66c2` |

### C 档 · 需专门排期（✅ 全部完成，2026-10-12）

| # | 编号 | 问题 | 工作量 | 状态 |
|---|---|---|---|---|
| C1 | P1-6 | `distance_sensor` XLSX 首行空单元格 → 列数误判，合法文件被拒（列数改从表头推） | 2 h | ✅ `2eebf23` |
| C2 | P0-5 余项 | `CoordsConvertPage` 上传后切换坐标系 → 按错误语义解释坐标（阶段 2 只修了 CGCS2000 NaN，快照未做） | 2 h | ✅ `a9b09f4` |
| C3 | P2-18 | 只读大数组 `ref` → `shallowRef`，避免深代理内存翻倍（审计 5 文件中 3 处是 push 累积，未纳入） | 2 h | ✅ `1f53c9d` |
| C4 | P2-20 | 文件处理全内存、同步、无分块、无 Worker，大文件卡死主线程。拆成**四阶段 + 收尾**，见下「C4 执行明细」 | 3–5 d | ✅ `50ff7d2`…`5bbf164` |

#### C4 执行明细（2026-10-12，依据 `docs/2026-10-12-async-pipeline-plan.md`）

| 阶段 | 内容 | 提交 |
|---|---|---|
| 1 止血 | 新增 `utils/yieldToUI.ts`；拆 `GisToExcelExporter` 的伪 yield（`setTimeout(()=>{},200)`）；`parseKML`/`parseKMZ` 改 `for...of` + 1% 粒度节流 | `50ff7d2` |
| 2 表格链路进度化 | 统一 `utils/progress.ts`；reader/exporter 加可选 `onProgress` + 每 500 行让出；8 个页面接 `ProgressModal` | `309e6fe` + `59940c6`（评审整改） |
| 3 exceljs 迁移 | 新建 `utils/exceljsCore.ts`（逐行 `addRow` 分片 + `writeBuffer`），4 处导出迁移，4 组**产物逐格比对** spec | `b08b940` + `38141af` + `25c0a03` |
| 4 Worker 化 | 新增 `workers/filePipeline.worker.ts` + `filePipelineClient`（降级/取消/协议），解析与生成都进 Worker | `06d1399` + `fd78aba` |
| 收尾 | `parseKMZ` 的 `<MultiGeometry>` 不再静默丢弃；最后一处 xlsx 写出也迁 exceljs；导入可取消；`gis2excel` 导出接进度；worker 60s 空闲释放；删死 barrel `utils/index.ts` | `5bbf164` |

**关键决策与实测**（详见 `docs/2026-10-12-c4-fix-record.md`）：
- 5 万行导入的主线程阻塞：**~1900ms → 几十 ms**（反序列化 24ms + 校验 6ms，最长连续段 0.1ms）。
- exceljs 实测**更慢**（5万×9 最长连续块 1926→2774ms），且差距几乎全来自边框 → 经决策**关掉生产路径 border**（总耗时回到持平 1987 vs 1926ms，产物与旧实现零差异），`border` 保留为 opt-in。
- 「exceljs streaming writer」**不可用**：exceljs@4.4.0 的浏览器 bundle 不含 `WorkbookWriter`（偏离 D-6）。
- 踩坑：`new Worker(new URL(...))` 必须整句字面（抽常量/变量构造器都不切 chunk）；vitest 的 fake timers 会让首次 `await import('exceljs')` 永不 settle（spec 需预载）；`it()` 后不能写 `}),`。

### D 档 · 大重构（阶段 3）

| # | 编号 | 问题 | 规模 | 状态 |
|---|---|---|---|---|
| D1 | P3-2 | 7 份 `TemplateReader` → 参数化工厂 | −800 行 | ✅ `cafc56d` + `d606716` |
| D2 | P3-2 | 5 份文件名模板 / 4 份花括号校验 / 3 份 `sanitizeFilename` → 各 1 份 | −400 行 | ✅ `fce7aec` |
| D3 | P3-3 | 删 12 个零引用依赖 + 850 行死代码 | 依赖体积 | ✅ `75fda16` |
| D4 | P3-5 | 拆 `GanttChartPage.vue`(1623) / `KmlViewerPage.vue`(1157) / `GeocodeCommon.vue`(983) | 1 周 | ✅ `1d73d5a`（Gantt）+ `c66de9c`（KmlViewer / Geocode） |
| D5 | P3-5 | 拆 `SheetTemplatePage.vue`(3484) | 2 天 | ✅ 分支 `8ce26e1`（3484 → 1161，待合并） |

#### D3 执行明细（2026-10-15，提交 `75fda16` + `2485d1f`）

依据 [`../docs/2026-10-15-d3-fix-record.md`](../docs/2026-10-15-d3-fix-record.md)。

| 动作 | 结果 |
|---|---|
| 删 14 个源文件 + 1 个目录 + 1 个 spec | −808 行 |
| 卸载 13 个依赖（npm removed 196 packages） | `node_modules` 顶层 676 → 557，lock −2170 行 |
| `geojson` 运行时包卸掉，`@types/geojson` 提为显式 devDependency | 避免把类型 import 变成幽灵依赖（P2-5 同形态） |
| `main.css` 删指向已删 `base.css` 的死注释 | — |

**两处审计结论被证伪（记档，勿照报告删）**：
1. `geo_data/togeojson.d.ts` **保留** —— `togeojson@0.16` 无官方类型、`@types/togeojson` 未安装，它是 `geoDataService` 的类型唯一来源。
2. `geojson` 依赖不是纯死 —— 阶段 2 之后 `geoDataService.ts:7` / `geoAnalysisService.ts:3` 有 `import type { Feature, LineString } from 'geojson'`；类型靠 `@types/geojson`（`@turf/turf` 传递）。

**门禁**：type-check 0 / oxlint 0·0 / eslint 0 / prettier 全符合 / vitest **769·56**（−6，全为被删 spec 用例）/ `npm run build` 全链路通过 / playwright **7 passed · 1 flaky**（flaky 与 B4 基线一致）。首屏 335.1 KB raw / 117.8 KB gzip（B4 基线 360.5 / 129.2）。

#### D1 执行明细（2026-10-15，提交 `cafc56d` + `d606716`）

依据 [`../docs/2026-10-15-d1-fix-record.md`](../docs/2026-10-15-d1-fix-record.md)。

**审计口径修正**：C4 已把 `coords_convert` / `table2kml_basestation` / `table2kml_point` 三个 reader 改成共用基座的包装，实际待收敛的是 **4 个自建 reader**，其中 `get_add` 与 `elevations_batch` **逐字节相同**。

| 动作 | 结果 |
|---|---|
| 新增 `utils/templateRowReader.ts`：`readRows`（每 500 行让出 + 复查取消 + 逐行进度）、`readCoordinatePointRows`（两个相同工具共用）、`resolveAlias` / `resolveCoordinateByAliases` / `toValidationResult` | 188 行 |
| 删 `get_add/TemplateReader.ts` + `elevations_batch/TemplateReader.ts`（逻辑相同）及各自 spec，20 条回归用例合并进共用 spec | −320 行 |
| `get_lonlat` 收薄为地址语义；`distance_sensor` 循环改走共用机制并**补上取消支持**（原本同步、校验阶段无法取消） | 102→62、268→279 行 |
| 删第二套通用层 `utils/templateHandler.ts`（生产零调用的同步工厂）+ 其 spec，类型并入新模块 | −443 行 |
| **净效果** | src **741 insertions / 1095 deletions（净 −354 行）**；测试 775 → **756**（删 41 条只测死代码 / 重复实现的用例 + 新增 28 条，净 −13，覆盖不减） |

**关键决策**：
- `RowExtractor` 返回 `{ records?, errors? }`（一行 0..N 条记录）——这是 `distance_sensor`（同站址一行出 2 条、异站址最多 2 条）能复用同一循环的关键。
- 具体 reader **保留位置参数签名** `(rows, onProgress?, signal?)`：改成 options 对象会让 `GeocodeCommon` 静默丢进度（tsc 不报），由新 spec 的 1200 行进度用例当场抓住。
- 别名取值有两个语义，**刻意不合并**：名称取「首个非空别名」（空串即报错），经纬度取「第一个能解析成功的别名」（中文列空还会找英文列）。各有专门用例。
- `distance_sensor` 不传 `onProgress`：行整形进度已到 100%，再上报会让进度条从 0 重来。

**收敛后循环机制仅剩 4 处**（grep `ROW_YIELD_INTERVAL`）：行读取 500 / File 读取 500 / 行整形 500 / exceljs 导出 2000·200 —— 分属链路不同阶段、阈值不同，同一阶段不再有拷贝。

#### D2 执行明细（2026-10-15，提交 `fce7aec`）

依据 [`../docs/2026-10-15-d2-fix-record.md`](../docs/2026-10-15-d2-fix-record.md)。

**审计口径修正**：阶段 0 删掉 docx/xlsx 死副本后，实际只剩**模板渲染 3 份 / 花括号校验 2 份**（`sanitizeFilename` 与 `resolveDuplicates` 已在阶段 0 后唯一）。

| 关注点 | 收敛前 | 收敛后 |
|---|---|---|
| 模板渲染 | `ShpToKmlGenerator` + `Shp2KmlPage`（**同一函数两份拷贝**）+ `useTemplateExport` | `utils/filenameTemplate.ts` 一份（`renderNameTemplate` 为共用内核，两个入口按语义分化） |
| 花括号校验 | `useTemplateExport` + `Shp2KmlPage`（后者 `[^}]+` 使 `{}` 判不了，**死分支**） | 一份，shp2kml 随收敛获得修复 |

**顺带修掉的**：shp2kml 的 `{}` 空占位符校验死分支（阶段 0 只改了 `useTemplateExport` 那份，拷贝这份漏了）＋ 一处不可达的 `depth < 0` 分支。
**刻意未改**：`generateNameFromTemplate` 的 `{ name, ...properties }` 让属性表的 `name` 列覆盖显式 name（两份旧拷贝一致，已用用例钉住并记档）。

**测试**：756 → **766**。原 `useTemplateExport.spec.ts`（21 条）整文件搬空、迁到 `utils/__tests__/filenameTemplate.spec.ts`（现 31 条），并为此前**零覆盖**的 shp2kml 补 10 条。
**⚠ 抓到一次假绿**：搬完用例跑出 745（应 766）——新 spec 的 `/**` 注释漏了 `*/`，21 条迁入用例整段被注释掉而 vitest 全绿。**搬运用例后必须核对用例总数**，已记入教训。

**行数**：src 242 insertions / 157 deletions（**净 +85**）。本项目标不是行数而是「同一逻辑一份实现」；净增来自补测试与新增共用内核的注释。
**遗留**：`escapeXml` 仍有 2 份逐字节相同的拷贝（+ `downloadBlob`/`hexToKmlColor`/`toKmlCoordinatesString`），审计建议抽 `utils/kmlShared.ts`，影响 3 个 KML 工具，未纳入 D2。

#### D4 第一批 · GanttChartPage.vue 拆分（2026-10-16，提交 `b2d3978` + `87280cc` + `1d73d5a`）

依据 [`../docs/2026-10-16-d4-fix-record-gantt.md`](../docs/2026-10-16-d4-fix-record-gantt.md)。

| 步骤 | 抽出内容 | 文件 | 效果 |
|---|---|---|---|
| 1 导出链路 | SVG/PNG/JPG/JSON 导出 + `collectGanttCSS`/`injectHeaderToSvg`/`cropEmptyDates`；**合并 exportPNG/exportJPG 两份近似实现**；下载统一到新增 `utils/download.ts`（修 Firefox 立即 revoke 的空文件风险） | `ganttSvgExport.ts` 437 行 + 11 条单测 | −461 行 |
| 2 实例生命周期 | `initGantt`/`reinitGantt`/`refreshGantt`/… + popup 构造（XSS 防线）；`escapeHtml` 移入 `ganttTaskUtils` 并补测 | `useGanttInstance.ts` 334 行 | −292 行 |
| 3 任务弹窗 | `<dialog>` 表单 + 表单状态与 CRUD；组件不碰 store，经 `@save` 交页面落库 | `TaskEditModal.vue` 174 行 + **仓库首个 .vue 组件挂载测试** 5 条 | −约 166 行 |

**GanttChartPage.vue：1839 → 1026 行**（审计预估 −460，实际 −813）。

**两个差点/已经踩到的坑**：
- 旧 `pushUndo()` 会重置 `dragUndoRecorded`；该标志移进 composable 后页面侧入栈不再重置 → **后续拖动不再记 undo**。已补 `resetDragUndoFlag()` 由页面的 `pushUndo()` 调用，保住原语义。
- prettier 解析不了 SFC 注释里的 `</Xxx ...>`（当成顶层闭合标签，报 `Unexpected closing tag "template"`）；SFC 的 `<script setup>` 里 export 的类型**无法被别的模块 import**（TS2614），契约类型要放同目录 `.ts`。

**环境问题（与本批无关，已排除）**：`npm run build` 的 prerender 步骤在本机起不了浏览器（puppeteer-core 与 Edge 155 不兼容）。`git stash` 后在 clean HEAD 复现同样失败；Playwright 能正常启动同一 Edge（e2e 7 passed）。已用 `build-only` + 完整 e2e 验证。

> **已修复（2026-10-16）**：`scripts/prerender.mjs` 本地分支改用 Playwright 启动器（优先系统 Edge，退回自带 chromium，本地默认无头），CI/Vercel 仍走 puppeteer-core + `@sparticuz/chromium`。`npm run build` 本机 EXIT=0、26 路由全绿。原因为脚本硬编码浏览器路径（本机无 Chrome 只有 Edge）且兜底的 `@sparticuz/chromium` 是 Linux 专用二进制，Windows 上等于没有兜底。

#### D4 第二批 · KmlViewerPage / GeocodeCommon 拆分（2026-11-08，提交 `c66de9c`）

依据 [`../docs/2026-11-08-d4-fix-record-kml-geocode.md`](../docs/2026-11-08-d4-fix-record-kml-geocode.md)。

| 文件 | 拆分前 | 拆分后 | 抽出内容 |
|---|---|---|---|
| `KmlViewerPage.vue` | 1389 | **540** | `kmlStyle` / `kmlPlacemark` / `kmlLayerBuilder` / `kmlMarkerIcon` / `kmlMeasureMath` / `useKmlMeasure` / `KmlSidebar` / `KmlMapToolbar` |
| `GeocodeCommon.vue` | 1144 | **148** | `geocodeParsing` / `geocodeFields` / `geocodeTypes` / `useGeocodeWorkflow` + 5 个步骤子组件 + 结果表 |

**关键点**：
- KML 的样式/元数据/测量数学全部与 Leaflet 解耦，`buildKmlTree` 保留原递归建树、图层挂载、bounds 传播与 MultiGeometry 取首个子几何的语义。
- 测量/采点收进 `useKmlMeasure`，页面注入 `getMap`；B3 的 fullscreenchange 监听器注册/移除仍留在页面，原回归测试不改。
- Geocode 的取消导入/清除上传/清除全部由页面统一清原生 input，避免拆分后漏掉「文件名还在」的行为。
- 测试 887 → **948 passed / 75 files**（+61），type-check / oxlint / eslint / prettier / `build-only` 全绿。
- **遗留**：KML 查看器交互没有新增 Playwright e2e；Geocode 页内 `XLSX.read` 仍是同步块（F3 不变）。

### E 档 · 需决策（非纯技术）

| # | 编号 | 问题 | 需要什么 | 状态 |
|---|---|---|---|---|
| E1 | P2-16 | `vercel.json` 裸 IP + 明文 HTTP 传输评论 PII | Vercel 控制台 | ⬜ |
| E2 | P1-8 | README 写"无需后端"，实际 6 处 `/api/*` 调用。**主标语已被工作区那版重写解决**，仍缺「哪些功能依赖后端 + 后端不可用时的降级行为」章节 | 文档更新 | ✅ 已补：README「隐私边界」列明可选 `/api` 功能与遮蔽方式 |
| E3 | — | 浏览量双计（`router:85` + `DlsComment:332`） | 决定保留哪一端 | ✅ `5d761a5`（保留 router） |
| E4 | — | lefthook 未装，git hook 从未生效。**现象复核（2026-10-15）**：D3/D1 共 6 次提交，每次都打印 `Can't find lefthook in PATH`（与 stage2 计划 §六.3 记录一致）——钩子确实从未跑过 | 确认是否故意 | ✅ 关闭：仓库已无 lefthook 配置，属过期项 |

### F 档 · C4 期间新发现（2026-10-12）

| # | 编号 | 问题 | 需要什么 | 状态 |
|---|---|---|---|---|
| F1 | — | **部署侧 CSP 需允许 `worker-src 'self'`**（阶段 4 引入的新硬需求）。没有 CSP 则无影响；有的话 Worker 被拦 → 自动降级主线程，功能不坏但 Worker 白设 | 部署侧确认 | ✅ `cfee896`（vercel + nginx snippet） |
| F2 | — | xlsx 导出**没有边框**（老 bug：xlsx@0.18.5 会静默丢弃所有单元格样式，连官方 `add_style` 也落不了盘）。改 `toSheetSpec`/`generateXlsx` 的 `border: false` → `true` 即可打开，代价是大表总耗时 **+50%**（5万×9：1987→2967ms） | 产品决策 | ✅ `28f7196`（≤2 万行自动开，超过自动关） |
| F3 | — | `elevations_batch` / `GeocodeCommon` / `distance_sensor` 三页仍是**页内** `XLSX.read + sheet_to_json`（不走 `filePipeline.parse`），所以取消只能停在它之后的校验阶段。**D1 已完成 reader 侧收敛，但页内解析是另一个入口**，需把这三页的解析也统一走 `filePipeline.parse` | 排期 | ✅ `5d761a5`（新增 `matrixToRows`） |
| F4 | — | `geoDataService` 的要素强引用原始 GeoJSON 对象（`feature` 字段），大文件内存放大 | 排期 | ✅ `5d761a5`（删除 `feature` 字段与赋值） |
| F5 | — | togeojson 对「MultiGeometry 里再嵌套 MultiGeometry」只返回最后一个几何（库局限，已用一条用例钉住，等库修好把期望 1 改成 2） | 跟上游 | ⬜ |

---

## 三、已识别的教训（避免重复踩）

1. **改代码前先确认引用与覆盖**——阶段 2 曾因未检查文件已存在，覆盖掉既有 21 个测试用例。由全量测试计数差异（564→553）发现。
2. **`??` 兜不住 NaN**——proj4 失败返回 `NaN` 而非 `undefined`，`x ?? 0` 仍是 `NaN`。凡涉及第三方库的数值返回，必须 `Number.isFinite`。
3. **同一个 bug 会在 N 处出现**——`Number('')`、`endsWith('.csv')`、`push(...arr)`、`escapeXml` 都是这个模式。修复时应全局搜索同模式。
4. **测试断言的是「代码现在做什么」而非「应该做什么」**——`KmlGenerator.spec.ts` 曾因构造未规范化输入而假绿。
5. **计划赶不上变化**——P0-4 计划针对 GeoJSON `MultiPoint`，实测 KML `<MultiGeometry>` 是 `GeometryCollection`。端到端测试才能暴露这类。
6. **库的"承诺"要实测**——xlsx 的 `cell.s` 样式写入其实是**完全无效**的（连官方 `add_style` 都不落盘）；exceljs 的浏览器 bundle 根本没有 streaming writer。都只看文档会得出错误结论，写 20 行探针就能证伪。
7. **跨线程不是"复制一份逻辑"**——Worker 化的正解是把重活抽成主线程/Worker 共用的模块（`templateMatrix` / `exceljsCore`），否则要么循环依赖，要么两实现各自漂移。
8. **性能目标要用基准数据验证，而不是照计划文字推进**——阶段 3 计划写「用 streaming writer 降低主线程阻塞」，实测 exceljs 反而更慢、browser bundle 也根本没有 streaming writer。据此改方案（关 border + 用产物比对保正确性）比硬按文字做完更有价值。
9. **「审计说零引用」不等于「现在零引用」**——报告基线是某个 commit，之后的批次会新增 import。D3 删依赖前重新 grep，发现 `geojson` 早已被 `geoDataService` 引类型、`togeojson.d.ts` 仍是类型唯一来源（审计两处都写错了）。**照报告表格照删会当场删坏。**
10. **`npm uninstall` 会因 audit/fund 网络请求挂死十分钟**——加 `--no-audit --no-fund`（必要时 `--offline`）后 10 秒完成。大卸载前先加参数。
11. **改公开签名前先数调用点**——D1 把 reader 的位置参数 `(rows, onProgress, signal)` 改成 options 对象，`tsc` 不报（参数少传只是 undefined），但一处调用点就此**静默丢掉进度**。抓它的是行为断言，不是类型。类型系统能抓「不匹配」，抓不住「语义错配」。
12. **合并两份相同实现的测试时，逐条列清单**——`elevations_batch` 与 `get_add` 的 spec 有 4 条断言只有一边有（如 1200 行的 intermediate≥2）。照搬一份会丢覆盖，两边都要并进同一份 spec。
13. **搬运用例后必须核对用例总数，而不是只看绿**——D2 把 21 条用例迁到新 spec 时，文件头 `/**` 漏了 `*/`，迁入的 21 条整段被注释掉，vitest 依然**全绿**（745 passed）。发现靠的是「删一个 spec、加一个 spec，用例数应该从 756 变 766」这个预期差。测试数不降反升或持平的可预期场景下，是最容易漏的。
14. **改公开签名前先数调用点**——D1 把 reader 的位置参数 `(rows, onProgress, signal)` 改成 options 对象，`tsc` 不报（参数少传只是 undefined），但一处调用点就此**静默丢掉进度**。抓它的是行为断言，不是类型。类型系统能抓「不匹配」，抓不住「语义错配」。
15. **搬移带闭包状态的逻辑，要连"隐式重置"一起搬**——D4 把 `initGantt` 移进 composable 时，`pushUndo()` 里的 `dragUndoRecorded = false`（这个标志属于被搬走的那段代码）没跟着搬，导致**后续拖动不再记 undo**。跨模块搬代码时，先列出「谁在读/写这段代码里的变量」。
16. **SFC 的两个陷阱**：(a) `<script setup>` 里 export 的类型**不能被别的模块 import**（TS2614），对外契约要放同目录 `.ts`；(b) prettier 的 Vue 解析器会把**注释里的 `</Xxx …>` 当成顶层闭合标签**（报 `Unexpected closing tag "template"`），文档注释里别写带闭合标签的样例。

---

## 三-A、A 档执行明细（2026-10-11 完成）

> A 档 = 「立即可做」5 项，合计预估 1.5 小时，实际约 3 小时（含调试与返工）。

| # | 编号 | 提交 | 变更 | 新增测试 |
|---|---|---|---|---|
| A1 | P1-5 | `f013589` | `slice(skipRows-1)` → `slice(skipRows)`；默认 1→0；抽出模块级 `normalizeSkipRows`；UI 文案与行数提示同步 | `template_export/__tests__/skipRows.spec.ts` ×6 |
| A2 | P1-10 | `5957c24` | 3 文件 8 处 `return {}` → `return null`，返回类型同步 `EChartsOption \| null` | `weather_history/__tests__/weatherHistoryChart.spec.ts` ×4 |
| A3 | P2-12 | `81f9099` | `persist: true` → `pick` 白名单；`apiKeys` 退出 localStorage | `stores/__tests__/geocodeStore.spec.ts` ×3 |
| A4 | P2-13 | `7a7a285` | 新增 `maskSensitiveUrl`；`validateApiKey` 返回值脱敏；删"复制 URL"提示；**改掉 1 条固化 Key 外泄的旧断言** | `amapService.spec.ts` 追加 ×6 |
| A5 | P2-14 | `248b485` | 新增 `utils/safeUrl.ts`；GDACS + 地震两处 `:href` 接入 | `utils/__tests__/safeUrl.spec.ts` ×10 |
| — | lint 修复 | `ebef5bb` | A5 引入 `no-control-regex`，正则改逐字符 `stripControlChars` | — |

**测试增量**：577 → 606（+29）

### A 档期间踩到的坑（重要经验）

1. **Pinia 3.0.4 插件安装语义**（A3 最大耗时点）
   `pinia.use(plugin)` 在没有 active app 时只把插件推进 `toBeInstalled` 队列，
   必须 `app.use(pinia)`（即 `install()`）才搬进 `_p`，而 store 创建时才读 `_p`。
   → 测试里只写 `createPinia + use + setActivePinia`，插件根本不执行，
     `$persist` 恒 undefined，写入库恒空，「不含 Key」退化成**空集合上的假绿**。
     修正：`createApp({ render: () => null }).use(pinia)`，与 main.ts 一致。

2. **两次覆盖既有测试文件**（A3 / A4 各一次）
   A3 写 `geocodeStore.spec.ts`、A4 写 `amapService.spec.ts` 时直接 write 新建，
   未先确认文件已存在，覆盖了原有 3 个和 19 个用例。
   A3 由测试数 587→583 发现；A4 由"24 passed 但原文件 19 用例"发现。
   两次均 `git show HEAD:` 取回原文后改为追加。

3. **一条测试固化了 bug 行为**（A4）
   `amapService.spec.ts`「状态 1 判定有效」原断言 `result.url` 含 `key=k1`，
   锁死了明文 Key 必须出现在返回值。修安全问题时这类断言必须同步改。

4. **教训 1 一天内犯了两次** —— 报告中"改代码前先确认引用与覆盖"这条，
   在 A3/A4 各违反一次。**写新 spec 前必须先 `git ls-files` / `Test-Path`。**


### B3 执行明细（2026-10-11）

提交 `c93a842`。两处监听器泄漏：

| 组件 | 根因 | 修法 |
|---|---|---|
| KmlViewerPage | setup 顶层匿名函数注册 fullscreenchange，onBeforeUnmount 未移除 | 提为具名函数，注册移入 onMounted，卸载配对移除 |
| GanttChartPage | frappe-gantt 构造函数内匿名注册 document mouseup，库不提供解绑 API；缩放按钮每次全量重建 | 500ms trailing 节流合并连续重建；onUnmounted 清定时器；initGantt 改同步（移除 nextTick import） |

新增 `kml_viewer/__tests__/KmlViewerPage.spec.ts`（4 用例）。
jsdom 无 getEventListeners，改为劫持 document 的
add/removeEventListener 精确计数（类型 + 同一函数引用配对）。

反证：还原旧注册方式后 4 用例全红；恢复后 4 passed。

**过程中一次替换误伤 5 处 cleanupDrawListeners**（fastctx replace 的
literal 模式匹配到了多处相同文本），按行号精确剥离后恢复。
教训：对多处重复的相同文本做替换时，改用带上下文的模式或行号定位。

**遗留**：甘特图那处是**缓解非根治**——frappe-gantt 不暴露解绑能力，
只要还在用该库，每次重建仍会泄漏一个 document 监听器。
根治需要：a) 减少重建场景（已完成节流）；b) 上游支持解绑；
c) 换甘特库。已记入 D4（拆 GanttChartPage）的关联项。


### B2 执行明细（2026-10-11）

提交 `c8903b5`。核心是新增统一请求封装并把外部 API 与组件守卫接上。

**新增 `src/utils/fetchWithTimeout.ts`**

| 导出 | 作用 |
|---|---|
| `fetchWithTimeout(url, {timeoutMs, signal, ...})` | 默认 15s 超时，返回原生 `Response`，调用方 `res.ok`/`res.json()` 不变 |
| `FetchTimeoutError` / `isFetchTimeoutError` | 超时错误带可识别标记，可与"取消""断网"区分 |
| `describeFetchError` | 转中文可读信息 |
| `createAbortScope` | 一次性作用域取消 |
| `createRequestGate` | 「单飞」闸门：`begin()` 取消上一请求返回新 signal |

**接入点**

| 层 | 文件 | 变更 |
|---|---|---|
| 外部 API | weatherHistory / earthquake / gdacs Service | 裸 `fetch` → `fetchWithTimeout`，新增可选 `signal` 参数透传（elevation 已在阶段 0 处理） |
| 组件 | `DlsComment` | `onUnmounted` 置 `disposed`，三个响应回调写 ref 前检查 |
| 组件 | `DlsChart` | async `onMounted` 跨 `await`，await 后检查 `disposed` |
| 页面 | WeatherHistory / EarthquakeQuery / Gdacs Page | 接入 `createRequestGate`：新查询取消旧查询 + 卸载取消在途；`await` 后判 `signal.aborted` |

**一个语义坑**：service 层 `catch` 会把 `AbortError` 也吞成 `{success:false, error}`，
所以组件不能只看 `result.success`，必须用 `signal.aborted` 判断"是否已被取消/取代"，
否则卸载后仍会弹一个"请求已取消"的错误框。

**测试 +33（610 → 643）**：`fetchWithTimeout`(22) + `weatherHistoryService`(4) +
`earthquakeService`(+2) + `gdacsService`(+2) + `DlsComment`(3)。

**可观测性难点**：组件守卫的 `disposed` 是闭包变量，无法直接读。DlsComment 测试通过
内部实例的 `setupState` 观察 `comments` ref，并配一个「对照组」（未卸载时应正常写入）
防止断言假绿。

**反证**：
- weather 服务还原裸 `fetch` → 3 用例失败（超时用例直接挂起到测试超时）；
- DlsComment 去掉 `onUnmounted` 守卫 → 2 用例失败（迟到响应写入 `comments`）。

**门禁**：type-check 0 / oxlint 0 / eslint 0 / prettier 全符合 /
vitest 643 passed（47 files） / `npm run build` 全链路通过。
期间 `npm run build` 的 `lint:oxlint` 暴露 spec 中两处
「Async assertions must be awaited」，改为先挂 `catch` 再断言。

**残留**：`DlsChart` 的守卫未加组件测试（依赖 echarts，mount 成本高），
仅由代码审查与 type-check 保证；如需覆盖，应把 `loadChinaMap` 的编排抽成可测函数。


### B1 执行明细（2026-10-11）

提交 `460c002`。**编号修正**：原台账把本项记为 P2-13，实为 **P2-19**
（P2-13 是 API Key 渲染，即 A 档 A4）。处数由审查时的"21 处"经全量扫描
校准为 **20 处**（另有 `ganttTaskUtils` 的 `Math.max(...)` 已在前批次修复）。

**新增 `src/utils/arrayUtils.ts`**

| 导出 | 等价于 | 说明 |
|---|---|---|
| `pushAll(target, items)` | `target.push(...items)` | 循环追加，返回 target |
| `maxOf(values, fallback=-Infinity)` | `Math.max(...values, fallback)` | 逐元素 `Math.max` 归约，保留 NaN 传播 |
| `minOf(values, fallback=Infinity)` | `Math.min(...values, fallback)` | 同上 |

关键点：**不能用 `if (v > m) m = v`** —— `NaN > m` 恒为 false，会把原生
`Math.max` 的 NaN 传播行为悄悄改掉。归约实现则完全一致。

**替换清单（20 处）**

| 文件 | 处数 | 类型 |
|---|---|---|
| `utils/TemplateExporter.ts` | 1 | push（**被 6 个工具共用**，风险最高） |
| `tools/gis2excel/GisToExcelExporter.ts` | 6 | Math.max |
| `tools/gis2excel/GisFileReader.ts` | 4 | push |
| `tools/shp2excel/ShpFileReader.ts` | 2 | push |
| `tools/shp2excel/ShpToExcelPage.vue` | 2 | push |
| `utils/templateHandler.ts` | 1 | push |
| `utils/TemplateReader.ts` | 1 | push |
| `tools/earthquake_query/EarthquakeQueryPage.vue` | 2 | Math.max |
| `components/layout/DlsChart.vue` | 1 | Math.max |

**审查的一处误报**：`[headers, ...dataRows]` 是**数组字面量展开**，走迭代器
协议，不受调用栈限制，并非崩溃点。审计在 TemplateExporter / GisToExcelExporter
两处把它列为风险；TemplateExporter 那处按审计建议改为 `concat` 统一语义，
GisToExcelExporter 保持不变，并在 commit 与本节都写明原因。

**测试 +17（643 → 660）**
- `arrayUtils.spec.ts`（新建，14）：语义等价（含 fallback、NaN 传播）、
  空输入、`Set`/生成器、20 万元素不抛错；两条**反证**断言原生
  `push(...arr)` / `Math.max(...arr)` 在 20 万规模下确实抛 `RangeError`。
- `TemplateExporter.spec.ts` 追加 3：20 万行 `generateCsv` 不抛错且
  行数 = 输入 + 1；大行数 `generateXlsx` 链路冒烟；20 万行 `exportData`
  完整导出链路不抛错。（原 22 用例保留。）

**反证**：还原 `rows.push(...dataRows)` → 200k 用例立即
`RangeError: Maximum call stack size exceeded`（2 失败）；恢复后全绿。

**门禁**：type-check 0 / oxlint 0 / eslint 0 / prettier 全符合 /
vitest 660 passed（48 files） / `npm run build` 全链路通过。
期间 oxlint `no-useless-spread` 提示测试里 `Math.max(...[字面量])` 无意义，
已改为先绑定变量再展开。


### B5 执行明细（2026-10-11）

提交 `b4c66c2`。审计列的 8 处 `parseFloat` 中，`utils/coordinateConverter.ts`
已在前批次改动（parseFloat 已消失），其余 7 处保留；另按"同一类 bug"扩展到
共 3 类、**10 个文件**：

| 层 | 文件 | 站点 |
|---|---|---|
| 通用 | `utils/templateHandler.ts` | `validateCoordinate` + `validateRow` 数值转换 |
| 通用 | `utils/CsvParser.ts` | 单元格数字转换（原 `Number()`） |
| 表格 | `coords_convert/templateReader.ts` | `validateCoordRow` |
| 表格 | `table2kml_point/TemplateValidator.ts` | 校验 + 转换 |
| 表格 | `table2kml_basestation/TemplateReader.ts` | 经纬度/方位角/半功率角/半径/挂高/半透明度 |
| 表格 | `distance_sensor/TemplateReader.ts` | 同站址 + 异站址三组坐标 |
| 页面 | `elevation_query/ElevationQueryPage.vue` | `isValid` + 查询 |
| 页面 | `weather_history/WeatherHistoryPage.vue` | `isValid` |
| 工具 | `coord_convert/coordConversion.ts` | `validateCoordinate` |
| 工具 | `coords_convert/coordsConversion.ts` | 批量转换循环 |

复用阶段 0 的 `parseStrictNumber`（失败返回 `null`）。两个关键点：
1. 所有 `isNaN(x)` 判断同步改为 `x === null`，null 分支 `continue`/`return`，
   绝不写入 0 或 NaN（P0-1 的同类防线）。
2. `distance_sensor`：`isValidCoordinate(null, null)` 会返回 **true**
   （`isNaN(null)` 为 false 且 null 当 0），所以必须先判 `=== null` 再调用。

**未纳入**（不同风险画像）：kml_viewer 解析 KML 内部 `gx:coord`；gantt 解析
SVG 属性；charts/colorUtils 解析 oklch 分量；GeoDataPage 文件体积；get_lonlat
解析高德返回串。

反证：`validateCoordinate` 还原为 `parseFloat` 后，「拒绝宽松前缀」「拒绝
Infinity/十六进制」两条立即失败（脏值 `116.4abc`/`0x1A`/`Infinity` 被放过）；
恢复后全绿。测试 +11。

---

### B4 执行明细（2026-10-11）

提交 `b98b0cd`。**这是本批最大的体积问题**。

**根因**：`manualChunks` 用 `id.includes('vue')` 子串匹配，把
`@vuepic/vue-datepicker`、`vuedraggable` 并进 `vue-ecosystem`；vue 是入口
静态依赖 → 整块进 `modulepreload`。`vendor` 兜底同理，把 proj4/dompurify
等按需库也拖进首屏。

**改法**：
1. 精确包名匹配（`node_modules/<pkg>/`）替代子串；
2. 删除 catch-all `vendor`，未命中模块交还构建器按静态/动态边界自动切分；
3. datepicker 的 CSS 从 `main.ts` 移到实际使用它的 3 个页面。

**踩到的坑**：给 `@vuepic`、`vuedraggable`/`sortablejs` 指定 chunk 名时，
Rolldown 会把它们依赖的 `@vue/shared` 等首屏共享模块并入该块，反而把整块
拖回 `modulepreload`（实测 draggable/datepicker 块被预加载）。故这几个
**故意不命名**；其余大库正常命名。

**实测结果**（`npm run build` 后的 dist/index.html）：

| 指标 | 改前 | 改后 |
|---|---|---|
| 首屏 JS（gzip） | 387.5 KB | **129.2 KB** |
| 首屏 JS（raw） | 1,179 KB | 360.5 KB |
| modulepreload 中的重型 npm 库 | vue-ecosystem(含 datepicker/draggable)、vendor | 无 |

改后 `modulepreload` 仅剩 vue-ecosystem / vue 运行时 / toolData / IndexPage /
useSeo / logger / Ph* 图标；echarts / leaflet / exceljs / document-libs / turf /
frappe-gantt / geo-libs / md-utils 均为独立懒加载块。

**验收**：首屏 387 → 129 KB（< 250）；`CI=true npx playwright test`
= 6 passed / 1 flaky（与基线一致，工具详情用例需真实加载懒加载 chunk）。
B4 无新增单测（构建配置，以体积 + e2e 验收）。

**B 档至此全部完成**（B1 `460c002` / B2 `c8903b5` / B3 `c93a842` /
B4 `b98b0cd` / B5 `b4c66c2`）。


### C1 执行明细（2026-10-11）

提交 `2eebf23`。6 列异站址模板里，若**第一条数据**的后 3 列是完全空白的单元格，
XLSX 默认的 `sheet_to_json(ws)`（对象模式）不给空单元格建 key，首行只剩 3 个
key → 列数被数成 3 → 误判为同站址模式 → 之后每行都报「名称不能为空」。
文件其实合法，用户看到的是误导性错误。

- `readAndValidateTemplate(rows, headerColumns?)` 新增可选表头参数，列数与列名
  一律从表头行推；省略时退回旧行为。
- 新增 `distance_sensor/templateRows.ts`：`aoaToTemplateRows`（二维数组 → 行对象，
  每行带齐全部表头 key、空白补 ''、整行空白跳过）、`columnsFromRows`。
- `DistanceSensorPage.vue`：XLSX 改 `{header:1}` 拿二维数组再整形，CSV 显式传列名。

**一个有价值的发现**：若空白被写成**空串** `''`，`aoa_to_sheet` 会为其建立 cell，
对象模式同样有 6 个 key —— 旧代码碰巧不误判。真正的坑是单元格**完全空白**。
测试里专门有一条锁住这个前提，避免后人误以为空串也能触发。

刻意没按审计建议改 `utils/TemplateReader.ts` 的共用签名（会波及所有工具），
改为只给本工具补本地整形函数。

---

### C2 执行明细（2026-10-11）

提交 `a9b09f4`。数据是按【上传当时】的输入坐标系校验的（经纬度模式与 XY 模式
的列语义、取值范围都不同），但 `startConversion` 一直读当前下拉值。用户上传后
改一下输入坐标系，已校验数据就被按新系统解释，静默产出错误坐标 ——
这是阶段 2 P0-5 遗留的另一半（当时只修了 CGCS2000 的 NaN）。

- `coordsConversion.ts` 新增纯函数 `resolveInputSystem(uploaded, current)`：
  有快照时一律用快照；快照与当前不一致时置 `mismatched` 交 UI 提示。
- `CoordsConvertPage.vue`：校验成功时锁定快照；转换参数改走
  `inputSystemResolution`；模板新增口径不一致提示。
  刻意不自动清空已校验数据（会白丢用户上传的文件），也刻意不静默按新系统解释。
- 反证：按当前下拉解释同一份数据，`batchConvertCoordinates` 的结果与按快照
  解释**确实不同**；把 `resolveInputSystem` 还原为"始终用当前值"后 3 条立即失败。

**覆盖缺口**：`effectiveSystem` 的取值被单测钉住，但组件把它接进
`conversionOptions` 这一层靠 type-check + 代码审查保证，未做 mount 测试。

---

### C3 执行明细（2026-10-11）

提交 `1f53c9d`。`ref` 会给数组及每个元素建深度响应式代理，对只做整体替换的
解析结果是纯浪费（内存 2–3 倍）。项目此前 **0 处** `shallowRef`。

**逐个读代码后确认"整体替换、从不就地改元素"才改，共 6 处：**

| 文件 | 变量 |
|---|---|
| coords_convert/CoordsConvertPage.vue | `validatedDataRows`、`conversionResultData` |
| gis2excel/GisToExcelPage.vue | `convertedData`（`GisFeature[][]` 两层数组，深代理成本最高） |
| geo_data/GeoDataPage.vue | `analysisResults` |
| template_export/useTemplateExport.ts | `rawDataList` |
| common/GeocodeCommon.vue | `queryResults` |

**刻意不改**（存在 `.push`/`.splice` 等就地修改，改 shallowRef 会让响应式
静默失效）：`Shp2KmlPage.fileEntries`、`ShpToExcelPage.fileEntries`、
`ElevationsBatchPage.queryResults`、`useTemplateExport.renderResults`、
gantt 的 `undoStack`/`redoStack`、kml_viewer 的 `treeNodes`/`anglePoints`/`pickedCoords`。
要让这些也受益，得先把 push 累积改成整体替换，属另一件事。

**审计口径修正**：审计列的 5 个文件中，有 3 处其实是 push 累积的
（并非"只读大数组"），所以实际只改 6 处、分布在 5 个文件。

**验收缺口（如实记录）**：审计要求「万行数据下内存峰值下降（DevTools 对比）」，
本环境无 Chrome Memory 面板，未做量化前后对比。以代码审查 + 全量门禁 + e2e 为准。

**C 档剩余**：C4（P2-20 文件处理 Worker 化，3–5 天）需单独立项。
