# 工具 23-26 右栏吸顶、区块折叠与双向追溯导航方案

> 分支：`master`
> 日期：2026-11-11
> 状态：已实施（2026-11-11，提交见 §9）
> 范围：工具 23 电缆 / 24 蓄电池 / 25 直流电源柜 / 26 空调
> 约束：不改任何选型计算口径；只改右栏布局、折叠与输入/计算书/校核之间的导航

## 1. 背景

工具 23-26 已经具备计算书、校核明细、来源标签和符号 chip，但左右对照体验还有三个断点：

1. **输入 → 计算书/校核**：只有工具 23 在输入区绑了 `mouseover/focusin`，24-26 悬停输入框不会反向点亮右栏 chip；四个工具都没有“输入 → 跳到某一步/某条校核”的入口。
2. **右栏太长**：只有速览条 `ResultStrip` 吸顶，结论、计算书、校核明细仍随页面滚走；结论卡、校核明细、警告不能整体折叠，长方案很难和左侧输入并排看。
3. **双向跳转不完整**：chip 悬停能高亮输入，但点击 chip 不会回跳输入框；校核卡可以跳到计算书（`openStep`），计算书/校核回到输入框没有统一定位；一个输入对应多个步骤/校核时没有选择入口。

## 2. 现状核对（代码证据）

| 能力 | 现状 | 证据 |
|---|---|---|
| 输入 `data-symbol` | 四页都有，共 80 个字段 | `CableSizingPage` / `BatterySizingPage` / `DcPowerCabinetPage` / `HvacCoolingPage` |
| 右栏 chip → 左侧高亮 | 四页都通 | `useSymbolLink.ts` + `.is-symbol-active` |
| 左侧输入 → 右栏 chip 高亮 | **只有 23 通** | `CableSizingPage.vue` 的 `@mouseover/@focusin`；24-26 无绑定 |
| 输入 → 步骤/校核跳转 | **四页都没有** | 无定位入口、无目标索引 |
| 校核 → 计算书 | 已有 | `CheckList` 的“查看计算书” → `CalcBook.openStep(key)` |
| 计算书/校核 → 输入 | **没有** | `SymbolChip` 只有 `activate/deactivate`，点击无动作 |
| 右栏折叠 | 计算书、参数说明、数据与依据已可折叠；结论、校核、警告不可 | `CalcBook.vue`、`ParamDocs.vue`；`verdict` / `CheckList` / `warning-box` |
| 右栏吸顶 | 只有 `ResultStrip` | `calc-trace.css` 的 `.result-strip { position: sticky; top: 4.5rem }` |
| 滚动容器 | 23/24 用 window 滚动，25/26 用 `.tool-detail-view` 内部滚动 | `ToolDetailView.vue` 只给 23/24 设了 `overflow-y: visible` |

## 3. 目标

1. **右栏整条吸顶**：桌面端 `output-column` 固定在页头下方，内容超高时右栏内部滚动；左栏滚动时右栏保持可见。
2. **大区块可折叠**：结论、计算书、校核明细、警告都能折叠；折叠后显示一行有信息量的摘要（PASS/REVIEW、步数、未通过数、人工确认数）。
3. **输入旁定位按钮**：每个有追溯目标的字段标签右侧出现一个小定位按钮；点击弹出目标菜单，列出该符号参与的步骤/校核。
4. **双向高亮跳转**：
   - 输入悬停/聚焦 → 右栏相关 chip 高亮；
   - 输入定位按钮 → 选择步骤/校核 → 展开并滚动到目标，短暂闪烁；
   - chip 点击 → 回跳并聚焦左侧输入框；
   - 校核卡“查看计算书”保留；新增“定位输入”入口。
5. **四页一致**：共享组件/组合式实现，不在四个页面复制逻辑。

## 4. 设计

### 4.1 右栏吸顶

```css
/* selection-tool.css */
.selection-tool .workbench {
  align-items: start;
}

.selection-tool .output-column {
  position: sticky;
  top: 4.5rem;
  max-height: calc(100vh - 5.5rem);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

@media (max-width: 1080px) {
  .selection-tool .output-column {
    position: static;
    max-height: none;
    overflow: visible;
  }
}

@media print {
  .selection-tool .output-column {
    position: static;
    max-height: none;
    overflow: visible;
  }
}
```

配套：

- `ResultStrip` 在右栏内部改为 `top: 0`，继续吸在右栏顶部；右栏本身吸顶后不再用 `4.5rem`。
- `ToolDetailView.vue` 把 `dc_power_cabinet`、`hvac_cooling` 也加入 `overflow-y: visible`，四页统一用 window 滚动，避免内部滚动容器吞掉 sticky。
- 右栏加 `tabindex="0"` 和 `aria-label="结果、计算书与校核"`，保证键盘可滚动。
- 1080px 以下恢复单列普通流，不吸顶、不内部滚动。

### 4.2 大区块折叠

统一用原生 `<details>/<summary>`，保留键盘与可访问性，不引入 JS 折叠状态库。

| 区块 | 改法 | 折叠摘要 |
|---|---|---|
| 结论 `verdict` | `<div>` 改 `<details>`；`.verdict-top` 改 `<summary>` | `PASS/REVIEW · 主结果`（主结果由各页补一个紧凑值） |
| 计算书 `CalcBook` | 已是 `<details>`，增强 summary | `8 步 · 1 步不通过` |
| 校核明细 `CheckList` | `<div>` 改 `<details>`；panel head 改 `<summary>` | `5 项 · 1 不通过 · 1 人工确认` |
| 警告 `warning-box` | 包 `<details>`，标题改 `<summary>` | `需要注意 3 条` |
| 数据与依据 / 参数说明 | 已是 `<details>`，保持 | — |

细节：

- `details[open]` 的箭头状态由 CSS `::before` 控制，隐藏原生 marker；
- 结论折叠后仍保留 `id="verdict"`，速览条“跳到结论”继续可用；
- 计算书/校核摘要中的“未通过/人工确认”从 `steps` / `details` 计算，不新增数据字段；
- 默认状态：结论展开、校核展开、计算书折叠、警告有内容时折叠；
- 可选后续项：`localStorage` 记忆每个工具的折叠状态，本期不做。

### 4.3 追溯索引

新增 `src/tools/shared/useTraceIndex.ts`：

```ts
export interface TraceTarget {
  type: 'step' | 'check'
  key: string
  label: string
  status: 'pass' | 'fail' | 'confirmed' | 'info'
}

export function useTraceIndex(
  steps: () => readonly CalcStep[],
  checks: () => readonly CheckDetail[],
): {
  targetsFor(symbol: string): TraceTarget[]
}
```

规则：

- 遍历 `step.symbols`，凡有 `inputSymbol` 的，登记 `step` 目标；
- 遍历 `check.symbols`，同样登记 `check` 目标；
- 同一 `inputSymbol` 下按 `type + key` 去重；
- 步骤在前、校核在后，保持页面顺序；
- `status`：步骤 `pass === false` 为 `fail`，`true` 为 `pass`，未定义为 `info`；校核优先 `confirmed`，其次 `pass/fail`。

### 4.4 定位按钮与菜单

新增 `src/tools/shared/components/TraceLocatorButton.vue`：

- props：`symbol: string`；
- 通过 `inject` 读取页面提供的导航上下文：`targetsFor`、`locateTarget`、`previewSymbol`；
- 没有目标时不渲染，避免每个字段都出现无意义按钮；
- 按钮是真实 `<button>`，`type="button"`，`aria-haspopup="menu"`、`aria-expanded`；
- 点击后 `Teleport to="body"`，按按钮位置 `position: fixed` 弹出菜单，避免被吸顶右栏/overflow 裁剪；
- 菜单行：`计算书 ⑤ 所需容量` / `校核 安时容量` + 状态徽标；
- 点击菜单项 → `locateTarget(target)`，关闭菜单；
- 点击外部、Esc 关闭；Esc 后焦点回按钮；
- 菜单最大高度 300px，内部滚动；视口下方空间不足时向上展开；
- hover/focus 时触发 `previewSymbol(symbol)`，沿用现有 chip 高亮。

挂载方式：

1. `UnitField` 自动挂载：读取继承的 `data-symbol` attr，若存在则在 `.unit-field-label` 内渲染 `<TraceLocatorButton :symbol="traceSymbol" />`；
2. 原生 `<label class="field" data-symbol="...">`：手动在 `.field-label` 内加 `<TraceLocatorButton symbol="..." />`；
3. 字段没有目标时组件自动隐藏，不需要页面判断。

视觉：

- 按钮默认低对比度，`.field:hover` / `:focus-within` 时提高对比度；
- 触屏设备（`hover: none`）常显；
- 图标用 `PhCrosshair`，title 为“定位该输入参与的计算书/校核”。

### 4.5 定位动作

新增 `src/tools/shared/useTraceNavigation.ts`，由页面创建并 `provide` 给子组件：

```ts
export interface TraceNavigation {
  targetsFor(symbol: string): TraceTarget[]
  locateTarget(target: TraceTarget): void
  locateInput(symbol: string): void
  previewSymbol(symbol: string): void
  clearPreview(): void
}
```

- `locateInput(symbol)`：
  - 在左侧 `[data-symbol]` 中按 `dataset.symbol` 精确匹配（避免 `U_end,cell` 等特殊字符的 CSS 转义）；
  - 只匹配可见元素；
  - `scrollIntoView({ block: 'center' })`，聚焦内部第一个 `input/select/textarea`；
  - 加 `.is-located` 短暂闪烁类。
- `locateTarget(target)`：
  - `step`：`calcBookRef.openStep(key)`；
  - `check`：`checkListRef.openCheck(key)`；
  - 目标组件负责展开父级、打开卡片、滚动和闪烁。
- `previewSymbol` / `clearPreview` 复用 `activeSymbol`，不引入第二套高亮状态。

### 4.6 右栏 → 输入

- `SymbolChip` 增加 `locate` emit；`@click` 时若 `symbol.inputSymbol` 存在则抛出；
- `CalcBook` / `CheckList` 透传 `locate` 到页面；
- 页面 `locateInput(inputSymbol)`；
- `CheckList` 每张校核卡增加“定位输入”按钮，取该卡第一个带 `inputSymbol` 的符号；没有则隐藏；
- 计算书步骤内 chip 点击同样回跳输入。

### 4.7 高亮与滚动细节

- 现有 `.is-symbol-active` 保留为“联动高亮”；
- 新增 `.is-located`：2px 主色描边 + 1.2s 渐隐，用于定位目标；
- `prefers-reduced-motion: reduce` 时关闭 smooth scroll 和闪烁动画；
- 所有定位动作只由点击触发，悬停只高亮，不滚动，避免输入时页面跳动。

## 5. 文件清单

新增：

```text
src/tools/shared/useTraceIndex.ts
src/tools/shared/useTraceNavigation.ts
src/tools/shared/components/TraceLocatorButton.vue
```

修改：

```text
src/tools/shared/useSymbolLink.ts            # 增加输入区 hover/focus 处理与 preview
src/tools/shared/components/SymbolChip.vue   # locate emit
src/tools/shared/components/CalcBook.vue     # 摘要计数、openStep 闪烁、locate 透传
src/tools/shared/components/CheckList.vue    # 根 details、openCheck、摘要、定位输入
src/tools/shared/components/UnitField.vue    # 自动挂载定位按钮
src/tools/shared/components/ResultStrip.vue  # 右栏内 sticky top 调整
src/assets/selection-tool.css                # 吸顶、折叠、定位按钮/菜单、闪烁
src/assets/calc-trace.css                    # 折叠摘要、check 目标闪烁
src/views/layouts/ToolDetailView.vue         # 25/26 改 window 滚动
src/tools/cable_sizing/CableSizingPage.vue
src/tools/battery_sizing/BatterySizingPage.vue
src/tools/dc_power_cabinet/DcPowerCabinetPage.vue
src/tools/hvac_cooling/HvacCoolingPage.vue
```

## 6. 提交计划

1. `docs(plan): 工具 23-26 右栏吸顶与追溯导航方案`
2. `feat(tools): 右栏吸顶与大区块折叠`
3. `feat(tools): 增加输入定位菜单与追溯索引`
4. `feat(tools): 计算书/校核符号点击回跳输入框`
5. `test(tools): 覆盖右栏折叠与双向定位`
6. `docs(plan): 回填工具 23-26 右栏与导航实施记录`

## 7. 测试与验收

单元/组件：

- `useTraceIndex`：一个符号对应多步骤/多校核、去重、无目标、计算值无 `inputSymbol`；
- `TraceLocatorButton`：无目标不渲染、点击打开、选择抛出、Esc/外部关闭；
- `CheckList.openCheck`：展开根节点、打开指定卡片、滚动目标；
- `CalcBook.openStep`：打开步骤、闪烁类；
- `UnitField`：有 `data-symbol` 时渲染定位按钮，无目标时隐藏。

页面/视口：

- 1440×900：右栏吸顶，结论/计算书/校核/警告可折叠；折叠后摘要可读；左栏滚动时右栏不消失；
- 1024×768：单列，右栏不吸顶、不内部滚动；
- 键盘：Tab 到 summary 可展开；定位菜单可 Tab/Enter/Esc；
- 打印：右栏不吸顶、不裁剪。

门禁：

```text
npm run type-check
npm run lint:check
npm run test:unit
npm run build-only
```

## 8. 风险

- 右栏吸顶 + 内部滚动在 25/26 的内部滚动容器里可能表现不一致，需先统一切 window 滚动；
- 右栏内容超高时出现双滚动条，需 `overscroll-behavior: contain` 和窄屏降级；
- 一个输入对应多个目标时如果不弹菜单会跳错，本期必须用菜单；
- `data-symbol` 含逗号、希腊字母、百分号，定位必须用 `dataset.symbol` 比较，不能拼 CSS 选择器；
- 简易模式隐藏的字段不应出现在目标菜单；索引只从当前可见的 steps/checks 生成，定位时再检查可见性；
- `details` 折叠与打印/复制报告的关系：复制报告走文本，不受折叠影响；打印需要 CSS 兜底。

## 9. 实施记录（2026-11-11）

### 9.1 提交

| # | 提交 | 内容 |
|---|---|---|
| 1 | `d2208e6` | 共用层：右栏吸顶/折叠样式、`useTraceIndex`、`useTraceNavigation`、`TraceLocatorButton`、`traceFlash`；`UnitField` 按 `data-symbol` 自动挂载定位按钮，`SymbolChip` 增加 `locate`；25/26 改为 window 滚动 |
| 2 | `a204281` | 四个页面接入：结论改 `<details>`、校核/警告折叠、右栏吸顶、输入区 hover/focus 联动、定位菜单上下文、chip 回跳输入 |
| 3 | `b212950` | 单测与 Playwright：索引/导航/定位菜单/`openCheck`，四工具吸顶、折叠、菜单、悬停高亮、chip 回跳与 1024 降级 |

> 计划原列 6 个提交，实际按“共用层 / 页面接入 / 测试 / 文档”合并为 4 个，避免共用组件与页面在同一次提交里互相等待；
> 每个提交都保持可编译、可回滚。

### 9.2 与计划的差异

1. **结论卡折叠方式**：没有引入新的 `SectionPanel`，直接把 `.verdict` 改成 `<details>`、`.verdict-top` 改成 `<summary>`，保留现有卡片视觉和 `#verdict` 锚点。
2. **校核明细折叠**：`CheckList` 根节点改为 `<details>`，panel head 即 summary；摘要显示 `5 项 · 1 不通过 · 1 人工确认`，原 `hint` 降为 `title`。
3. **警告折叠**：25/26 原本已有 `<details class="warning-box">`，统一到 `.warning-title` summary 样式；23/24 本轮补齐。
4. **定位按钮挂载**：没有给 80 个字段逐个写按钮；`UnitField` 读取继承的 `data-symbol` 自动挂载，原生 `<label class="field">` / `div.field` 只补了 8 处（23 的 `s`/`In`、24 的 `cellVoltage`、25 的 `U_dc`/`redundancy`/`cabinetHeightMm`/`U_ac`、26 的 `redundancy`）。
5. **定位菜单标签**：`TraceTarget.label` 只存纯标签（如 `⑤ 所需容量`、`面积指标`），菜单渲染时再加“计算书 / 校核”类型前缀，避免“校核 校核 面积指标”。
6. **右栏滚动**：`ResultStrip` 在吸顶右栏内改为 `top: 0`；1080px 以下恢复 `top: 4.5rem`，右栏自身改为 static。
7. **未做**：折叠状态 `localStorage` 记忆、计算书步骤 → 校核卡的反向按钮（本轮通过 chip 回跳输入已覆盖“计算书到输入”，未新增“步骤到校核”）。

### 9.3 验证

| 门禁 | 结果 |
|---|---|
| `npx vue-tsc --build` | 通过 |
| `npx eslint src/tools/shared src/tools/cable_sizing src/tools/battery_sizing src/tools/dc_power_cabinet src/tools/hvac_cooling src/views/layouts/ToolDetailView.vue` | 通过 |
| `npx vitest run` | 96 files / 1121 tests 通过 |
| `npx vite build` | 通过 |
| `npx playwright test e2e/selection-trace-navigation.spec.ts` | 2 tests 通过 |

页面验证：

- 1440×900：四个工具右栏 `position: sticky`，左栏滚动 900px 后右栏顶部仍在 120px 内；结论、校核面板可折叠；定位菜单可见、Esc 关闭；chip 点击后焦点回到 `[data-symbol="A"]` 输入框；
- 1024×768：右栏 `position: static`，不吸顶、不内部滚动；
- 视觉截图：`test-results/trace-locator-menu.png`、`test-results/trace-rail-1440.png`（本地验证产物，未入库）。

### 9.4 未做 / 后续

- 折叠状态记忆：如果用户希望“上次收起结论，下次仍收起”，再补 `localStorage`；
- 计算书步骤 → 对应校核卡的反向入口：当前校核 → 计算书已存在，chip → 输入已存在；步骤 → 校核可按 `check.stepKey === step.key` 再加一个“查看校核”按钮；
- 移动端折叠密度：1024 以下目前是普通单列，若手机端右栏过长，可进一步改成 tab。

