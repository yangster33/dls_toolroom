# 审核明细模板化方案（工具 23 / 24 / 25 / 26）

> 分支：`master`
> 日期：2026-11-15
> 状态：待实施
> 定位：**展示层重构**。计算口径、`pass` 判定、结果字段一律不动；改的只是「明细条目从哪来、怎么排、怎么导出」
> 关联：`plan/2026-11-11-selection-tool-shared-modules-plan.md`（`calcTrace` / `CalcBook` / `CheckList` 已共用）、`plan/2026-11-09-cable-sizing-tool23-plan.md`

---

## 1. 背景与目标

四个选型工具（电缆 23 / 蓄电池 24 / 直流电源柜 25 / 空调 26）的「计算书 + 校核卡 + 参数说明」是三份**手写拼装**的产物：每个工具各有一个 `calculationSteps.ts`、`checkDetails.ts`，把引擎结果翻译成 `CalcStep[]` / `CheckDetail[]` / `ParameterDoc[]`。三家设计院、不同项目的**审核明细清单并不一样**（哪些校核要列、怎么表述、哪些允许人工确认），现在只能改代码。

本方案把明细层拆成三层，使明细**可配置、可导入导出、可拼装**，同时保证：

1. 默认输出与现状**逐字一致**（golden 快照对比，diff 必须为 0）；
2. 引擎与 2,090 行单测**零改动**；
3. 明细模板**不能**改变任何通过/不通过结论，也不能写死阈值数字。

**明确不做**：新增计算量、自定义 `pass`、条件分支、公式引擎、阈值覆盖（那些是规则包的事，见 `plan` 后续）。

---

## 2. 现状（实测）

| 工具 | 引擎 | 计算书 | 校核明细 | 追溯 | 步骤条目 | 校核条目 | 参数条目 |
|---|---|---|---|---|---|---|---|
| 23 电缆 `cable_sizing` | 811 | 790 | 372 | 292 | 7 | 7 | 31 |
| 24 蓄电池 `battery_sizing` | 474 | 782 | 357 | 171 | 11 | 8 | 32 |
| 25 直流柜 `dc_power_cabinet` | 472 | 751 | 365 | — | 8 | 9 | 41 |
| 26 空调 `hvac_cooling` | 580 | 769 | 252 | — | 8 | 5 | 39 |
| **合计** | **2,337** | **3,092** | **1,346** | **463** | **34** | **29** | **143** |

要点：

- 渲染端已经通用：`CalcBook.vue` / `CheckList.vue` / `ParamDocs.vue` 只认数据结构，不认工具；
- 入口签名已经统一：`buildXxxSteps(input, result)`、`buildXxxCheckDetails(input, result)`、`buildParameterDocs()`；
- `CheckDetail` 已带 `stepKey` / `stepLabel`（计算书与校核卡互跳）与 `confirmable`（人工确认），`useCheckConfirmations` 已实现；
- 条目存在三类差异，必须在注册表里表达：
  1. **条件条目**：电缆的「谐波/中性线」仅三相、「电机启动压降」仅勾选时；蓄电池的铅酸/锂电两套互斥；空调的详细/面积两种模式；
  2. **说明型条目**：如蓄电池「容量系数 / 温度」恒 `pass: true`，只展示不判定；
  3. **可人工确认条目**：电缆电机启动、直流柜模块降额/均充电流、空调设计余量/面积指标。

---

## 3. 总体设计

```text
① 条目注册表（代码，随工具发版）
   id / 章节 / 标题 / 类型(step|check|param) / gates / confirmable / when / 文案模板 / pass
        │  被引用（只能引用，不能改）
        ▼
② 明细模板（JSON，localStorage + 导入导出）
   章节顺序 / 条目顺序 / 显隐 / 标题与注释覆盖 / 自定义文字条目 / version + provenance
        │
        ▼
③ 通用渲染器（新增，替换手写 builder）
   模板 + (input, result) → CalcStep[] / CheckDetail[] / ParameterDoc[] → 现有组件
                                    └→ 导出 Markdown / XLSX / 纯文本
```

替换后各工具的 `calculationSteps.ts` / `checkDetails.ts` **保留原函数签名**，内部改为 `renderSteps(TEMPLATE_DEFAULT, ctx)`，页面与组件零改动 —— 这是能做到「一次只迁一个工具、随时可回退」的关键。

---

## 4. 数据结构

### 4.1 条目注册表

```ts
export type DetailItemKind = 'step' | 'check' | 'param'
export type DetailGate = 'engine' | 'info' | 'custom'

export interface DetailItem {
  id: string                        // 全局唯一：`${tool}.${kind}.${key}`
  kind: DetailItemKind
  section: string                   // 归入哪个章节（默认模板用）
  label: string
  gate: DetailGate                  // engine: 计入 overallPass；info: 恒 pass 的说明项
  confirmable?: boolean             // 仅 engine 项可开
  when?: DetailCondition            // 条件显示，见 4.3
  texts: {                          // 全是模板串，禁止裸数字
    title?: string
    formula?: string
    substitution?: string
    required?: string
    actual?: string
    note?: string
    why?: string
  }
  keyValue?: string                 // 折叠态显示
  symbols?: (ctx: DetailContext) => CalcSymbol[]
  pass?: (ctx: DetailContext) => boolean   // ← 判定留在代码里
  linkTo?: string                   // 对应步骤 key（现 stepKey）
}

export interface DetailContext {
  tool: string
  input: Record<string, unknown>
  result: Record<string, unknown>
  const: Record<string, number | string>
}
```

`pass` 是函数、不进模板，是整个方案的**红线**：模板只能引用 `id`，无法伪造通过。

### 4.2 模板

```json
{
  "schema": "dls.detail-template/1",
  "tool": "battery_sizing",
  "version": "1.2.0",
  "name": "联通重庆 2025 机房改造 · 电池明细",
  "basedOn": "builtin/default",
  "sections": [
    { "key": "capacity", "title": "二、容量计算", "items": [
      { "ref": "battery.check.capacity" },
      { "ref": "battery.check.parallel", "hidden": true, "hiddenReason": "本项目固定两组并联" },
      { "ref": "battery.check.factors", "title": "容量系数与温度修正" },
      { "kind": "text", "title": "取值依据", "body": "无采暖设备按 5 ℃；3 h 放电 Y=0.75。" }
    ]}
  ],
  "provenance": { "author": "", "createdAt": "", "hash": "sha256:…" }
}
```

模板里**允许**改的字段只有：`hidden` / `hiddenReason` / 顺序 / `title` / `note` / `body`（自定义段）/ `sections`。

### 4.3 占位符与条件

- 文案模板只允许：`{{input.*}}`、`{{result.*}}`、`{{const.*}}`、`{{fmt(path, n)}}`；
- 算术只允许 `+ - * /` 与括号，不允许比较、函数、条件；
- 每个工具的可用字段由类型生成一份 `FIELDS` 白名单（如 `CABLE_FIELDS`），渲染期与导入期都校验；
- `when` 只允许三种形态（解析器白名单，禁止 `eval`）：
  1. `input.x === 'literal'`
  2. `input.x`（布尔）
  3. `input.x > n` / `>= n` / `< n` / `<= n`

这覆盖了现状全部条件（三相/直流、铅酸/锂电、详细/面积、是否勾选电机启动）。

---

## 5. 治理规则（六条硬约束）

1. `pass` 只能来自注册表，模板不可配置；
2. 类型为 `check` 且 `gate: 'engine'` 的条目被隐藏时，导出与页面必须留痕（「隐藏内置校核 N 项：并联组数、…」）；
3. 模板文案中出现裸数字（非占位符）→ **导入直接拒绝**，报出位置；
4. 自定义条目 `gate: 'custom'`，不计入 `overallPass`，默认不显示确认按钮；
5. 默认模板只读，用户只能 fork 出「我的模板」，一键恢复默认永远可用；
6. 步骤序号（①②③）与 `index` 由渲染器按最终顺序生成，模板不可指定，避免与 `circled()` / 跳转错位。

---

## 6. 四工具适配清单

> 完整条目表见附录 A。下列为每个工具的**差异点**，也就是注册表需要额外表达的字段。

| 工具 | 条件维度 | 说明型条目 | 可确认条目 | 特殊约束 |
|---|---|---|---|---|
| 23 电缆 | `inputMode`（功率/电流）、`system`（三/单/直流）、`method==='D'`、`motorStarting` | — | 电机启动压降 | 直流时 `ampacity.sourceLabel` 影响文案，占位符须取 `result.ampacitySourceLabel` |
| 24 蓄电池 | `batteryType`（铅酸/锂电）两套互斥；铅酸内 `cellVoltage` 影响串联步骤 | 容量系数 / 温度 | — | 锂电的步骤 key 与铅酸同名但文案不同，注册表用 `when` 区分 |
| 25 直流柜 | `loadMode`（电流/功率）、`redundancy`、`batteryAh>0`、`acPhase` | — | 模块降额、均充电流 | `derating`/`charge` 的 `pass` 依赖阈值判断，仍由注册表给 |
| 26 空调 | `calculationMode`（详细/面积）、`freshAirMode`（风量/负荷） | — | 设计余量、面积指标 | 面积指标条目仅在面积模式出现；匹数换算步骤依赖 `STANDARD_UNIT_KW` |

---

## 7. 目录与文件

```text
src/tools/shared/detail/
  types.ts                 # DetailItem / DetailTemplate / DetailContext
  placeholders.ts          # {{…}} 解析 + 白名单 + 简单算术
  conditions.ts            # when 三种形态的解析与求值（无 eval）
  fields.ts                # 四工具字段白名单（由类型生成/单测校验）
  render.ts                # renderSteps / renderChecks / renderParams
  validate.ts              # 模板校验（引用、跨工具、裸数字、版本）
  templateStore.ts         # localStorage、fork、恢复默认、导入导出
  export.ts                # Markdown / XLSX / 纯文本（复用 report.ts）
  components/
    TemplateBadge.vue      # 「模板 X v1.2 · 覆盖 3 项 · 隐藏 1 项硬校核」
    DetailTemplateDrawer.vue
  __tests__/
    placeholders.spec.ts
    conditions.spec.ts
    render.spec.ts
    validate.spec.ts
    templateStore.spec.ts
    export.spec.ts

src/tools/cable_sizing/detailRegistry.ts        # 新增，条目数据
src/tools/battery_sizing/detailRegistry.ts
src/tools/dc_power_cabinet/detailRegistry.ts
src/tools/hvac_cooling/detailRegistry.ts
```

改造后的各工具文件（保留导出名，页面不改）：

```ts
// cable_sizing/calculationSteps.ts
export function buildCalculationSteps(input, result) {
  return renderSteps(TEMPLATE_DEFAULT, { tool: 'cable_sizing', input, result, const: CABLE_CONST })
}
```

旧 `checkDetails.ts` 中约 3,000 行手写条目在迁移完成后删除。

---

## 8. 实施顺序与验收

| # | 阶段 | 主要内容 | 验收 |
|---|---|---|---|
| P0 | 基线快照 + 内核 | 用默认输入 + 现有单测输入，把四工具 `buildXxxSteps/CheckDetails/ParameterDocs` 的输出 dump 成 fixture JSON；实现 `placeholders` / `conditions` / `render` | 快照可重复生成；渲染器单测通过；`type-check` 绿 |
| P1 | 蓄电池迁移（试点） | `battery_sizing/detailRegistry.ts`；`buildBattery*` 改为渲染；模板 schema / 校验 / 导入导出 / localStorage；隐藏留痕 | **golden diff = 0**（逐条文本 + 顺序）；模板导入非法样例被拒；页面无视觉变化（截图 sha256 相同） |
| P2 | 电缆迁移 | `cable_sizing/detailRegistry.ts`；重点验证 `when`（三相/直流/输入模式/电机启动） | golden diff = 0；四个条件组合下条目集合与现状一致 |
| P3 | 直流柜 + 空调迁移 | 两者 `detailRegistry.ts`；验证 `confirmable` 条目迁移与空调双模式 | golden diff = 0；人工确认仍生效（原 `confirmable` 项） |
| P4 | 编辑器 + 导出 | `TemplateBadge` / `DetailTemplateDrawer`（勾选、拖拽、文案覆盖、实时预览、恢复默认）；Markdown / XLSX / 纯文本导出 | 改模板后结果数字不变、只变呈现；四种导出可贴进项目建议书 |
| P5 | 收尾 | 删除四个工具旧的手写条目代码；更新 `src/tools/spec.md`；台账记录 | 行数净减；`lint` / `test:unit` / `build-only` 全绿 |

门禁每阶段都跑：`type-check`、`lint:check`、`test:unit`（全量）、`build-only`。

**迁移纪律**：一次只迁一个工具，迁完即删旧实现，不留双实现；任何阶段失败可直接 revert 该工具一个提交。

---

## 9. 测试策略

| 层 | 用例 |
|---|---|
| 等价性 | 四工具 × 默认输入/典型输入/边界输入 → fixture 逐条 diff（标题、公式、代入、结果、`pass`、顺序） |
| 占位符 | 注册表里出现的每个 `{{…}}` 都能在 `FIELDS` 白名单里解析；非法路径在单测期就红 |
| 条件 | 每工具 3–4 组 `when` 组合，条目集合与迁移前一致 |
| 校验器 | 12 个非法模板：未知 `ref`、跨工具、裸数字、重复条目、隐藏硬项无理由、版本不兼容、超长正文、非法算术、缺 section、custom 带 pass、隐式条件、乱序 `index` |
| 留痕 | 隐藏 1 项硬校核 → 导出的 Markdown 页脚含清单与模板版本 |
| 交互 | 抽屉勾选/拖拽/预览/恢复默认（组件单测 + Playwright 1 条） |

---

## 10. 风险与对策

| 风险 | 对策 |
|---|---|
| 引擎字段改名导致模板静默失效 | `FIELDS` 白名单 + 注册表单测；改字段时 CI 直接红 |
| `when` 逐渐演化成 DSL | 只允许三种形态，解析器写死；新增形态需改代码评审 |
| 模板跨工具套用 | `template.tool` 强校验，导入即拒 |
| 用户把明细「美化」成好看版 | 默认只读 + 隐藏留痕 + 导出带模板版本与 hash |
| 双轨期两套输出不一致 | 一次只迁一个工具，迁完删旧；golden diff 作为门禁 |
| 步骤序号 / 互跳错位 | 序号渲染期生成；`linkTo` 只在注册表声明 |

---

## 11. 工作量

| 项 | 行数（新增 / 删除） |
|---|---|
| 内核（types / placeholders / conditions / render / validate） | +700 ~ +900 |
| 模板存储、导入导出、留痕 | +200 ~ +300 |
| 四工具注册表 | +1,500 / −3,000 |
| 编辑器抽屉 + Badge | +1,200 ~ +1,800 |
| 导出（Markdown / XLSX / 文本） | +400 ~ +700 |
| 测试 | +800 ~ +1,000 |
| **合计** | **净增 2,500 ~ 3,200**，单人约 4 周 |

收益：明细层从「改代码」变成「换模板」；四个工具合计 63 个结构化条目 + 143 个参数条目全部可编排；同一模板可直接导出为项目建议书里的「取值说明 / 具体计算如下」章节。

---

## 12. 提交拆分

1. `feat(tools): 明细条目注册表与占位符渲染内核`
2. `test(tools): 四工具明细基线快照`
3. `refactor(battery): 明细改为注册表渲染（行为等价）`
4. `feat(tools): 明细模板 schema、校验与导入导出`
5. `refactor(cable): 明细改为注册表渲染（含条件条目）`
6. `refactor(dc,hvac): 明细改为注册表渲染`
7. `feat(tools): 明细模板编辑器与 Markdown/XLSX 导出`
8. `docs(plan): 明细模板化实施记录`

---

## 附录 A：四工具条目清单

> `gate`：`E` = engine（计入 overallPass，隐藏需留痕）；`I` = info（恒 pass 的说明项）；`C` = confirmable。

### A1 电缆（14 条）

| id | 标题 | 类型 | gate | 条件 |
|---|---|---|---|---|
| `cable.step.load` | 计算负荷 | step | — | `inputMode==='power'` |
| `cable.step.current` | 计算电流 | step | — | `inputMode==='current'` |
| `cable.step.factors` | 修正系数 | step | — | — |
| `cable.step.ampacity` | 载流量 | step | — | — |
| `cable.step.voltage-drop` | 电压降 | step | — | — |
| `cable.step.thermal` | 短路热稳定 | step | — | — |
| `cable.step.protection` | 保护配合 | step | — | — |
| `cable.check.ampacity` | 载流量 | check | E | — |
| `cable.check.harmonic` | 谐波 / 中性线 | check | E | `system==='three-phase'` |
| `cable.check.voltage-drop` | 电压降 | check | E | — |
| `cable.check.thermal` | 短路热稳定 | check | E | — |
| `cable.check.mechanical` | 机械强度 | check | E | — |
| `cable.check.protection` | 保护配合 | check | E | — |
| `cable.check.motor-start` | 电机启动压降 | check | E+C | `motorStarting` 且 `system!=='dc'` |

### A2 蓄电池（19 条）

| id | 标题 | 类型 | gate | 条件 |
|---|---|---|---|---|
| `battery.step.load` | 负荷功率 | step | — | — |
| `battery.step.current` | 放电电流 | step | — | — |
| `battery.step.series` | 串联单元与终止电压 | step | — | 铅酸 |
| `battery.step.factors` | 容量系数与温度修正 | step | — | 铅酸 |
| `battery.step.capacity` | 所需容量（安时法） | step | — | 铅酸 |
| `battery.step.strings` | 并联组数与标准容量 | step | — | 铅酸 |
| `battery.step.power` | 恒功率校核（W/单体） | step | — | 铅酸 |
| `battery.step.energy` | 能量降额 | step | — | 锂电 |
| `battery.step.capacity-li` | 所需容量与倍率下限 | step | — | 锂电 |
| `battery.step.strings-li` | 标准容量与能量 | step | — | 锂电 |
| `battery.step.runtime` | 备电时间与放电倍率 | step | — | — |
| `battery.check.capacity` | 安时容量 | check | E | 铅酸 |
| `battery.check.parallel` | 并联组数 | check | E | 铅酸 |
| `battery.check.voltage` | 终止电压 | check | E | 铅酸 |
| `battery.check.power` | 恒功率 | check | E | 铅酸 |
| `battery.check.factors` | 容量系数 / 温度 | check | I | 铅酸 |
| `battery.check.energy` | 能量容量 | check | E | 锂电 |
| `battery.check.c-rate` | 放电倍率 | check | E | 锂电 |
| `battery.check.temperature` | 温度降额 | check | E | 锂电 |

### A3 直流电源柜（17 条）

| id | 标题 | 类型 | gate | 条件 |
|---|---|---|---|---|
| `dc.step.load` | 负荷电流 | step | — | — |
| `dc.step.charge` | 均充电流 | step | — | — |
| `dc.step.design` | 设计电流 | step | — | — |
| `dc.step.future` | 远期电流 | step | — | — |
| `dc.step.modules` | 模块数量 | step | — | — |
| `dc.step.frame` | 满架容量 | step | — | — |
| `dc.step.cabinet` | 柜体 U 位 / 柜数 | step | — | — |
| `dc.step.breakers` | 直流主断路器 / 交流输入 | step | — | — |
| `dc.check.capacity` | 整流容量 | check | E | — |
| `dc.check.redundancy` | 冗余配置 | check | E | — |
| `dc.check.frame` | 满架容量 | check | E | — |
| `dc.check.module-slots` | 模块槽位 | check | E | — |
| `dc.check.u-height` | 柜内 U 位 | check | E | — |
| `dc.check.dc-breaker` | 直流主断路器 | check | E | — |
| `dc.check.ac-breaker` | 交流输入断路器 | check | E | — |
| `dc.check.derating` | 模块降额 | check | E+C | — |
| `dc.check.charge` | 均充电流 | check | E+C | — |

### A4 空调（13 条）

| id | 标题 | 类型 | gate | 条件 |
|---|---|---|---|---|
| `hvac.step.load-items` | 冷负荷分项 | step | — | 详细模式 |
| `hvac.step.design-load` | 总冷负荷 / 设计冷负荷 | step | — | 详细模式 |
| `hvac.step.required` | 所需冷量 | step | — | — |
| `hvac.step.sensible` | 显热 / 潜热 | step | — | — |
| `hvac.step.units` | 机组台数 / 单台容量 | step | — | — |
| `hvac.step.sensible-check` | 显冷量校核 | step | — | — |
| `hvac.step.load-rate` | 负载率 / 面积指标 | step | — | — |
| `hvac.step.conversion` | 匹数 / RT 换算 | step | — | — |
| `hvac.check.capacity` | 运行冷量 | check | E | — |
| `hvac.check.sensible` | 显冷量 | check | E | — |
| `hvac.check.load-rate` | 单台负载率 | check | E | — |
| `hvac.check.margin` | 设计余量 | check | E+C | — |
| `hvac.check.area-index` | 面积指标 | check | E+C | 面积模式 |

> 另有参数说明条目 143 条（电缆 31 / 蓄电池 32 / 直流柜 41 / 空调 39），同属注册表，`kind: 'param'`，模板可排序与隐藏（隐藏不需留痕：不参与判定）。

---

## 附录 B：模板示例

### B1 电缆（默认模板节选）

```json
{
  "schema": "dls.detail-template/1",
  "tool": "cable_sizing",
  "version": "1.0.0",
  "name": "标准低压电缆选型明细",
  "sections": [
    { "key": "load", "title": "一、负荷与电流", "items": [
      { "ref": "cable.step.load" }, { "ref": "cable.step.current" }
    ]},
    { "key": "select", "title": "二、截面选择", "items": [
      { "ref": "cable.step.factors" }, { "ref": "cable.step.ampacity" },
      { "ref": "cable.check.harmonic" }
    ]},
    { "key": "check", "title": "三、校核", "items": [
      { "ref": "cable.check.ampacity" }, { "ref": "cable.check.voltage-drop" },
      { "ref": "cable.check.thermal" }, { "ref": "cable.check.mechanical" },
      { "ref": "cable.check.protection" }, { "ref": "cable.check.motor-start" }
    ]}
  ]
}
```

### B2 蓄电池（项目口径定制的「我的模板」）

```json
{
  "schema": "dls.detail-template/1",
  "tool": "battery_sizing",
  "version": "1.2.0",
  "name": "联通重庆 2025 · 电池明细",
  "basedOn": "builtin/default",
  "sections": [
    { "key": "capacity", "title": "二、容量计算", "items": [
      { "ref": "battery.check.capacity" },
      { "ref": "battery.check.parallel", "hidden": true, "hiddenReason": "本项目固定两组并联" },
      { "kind": "text", "title": "取值依据",
        "body": "无采暖设备按 5 ℃；3 h 放电容量系数取 0.75；安全系数 K=1.25。" }
    ]}
  ],
  "provenance": { "author": "长寿分公司", "createdAt": "2026-11-15", "hash": "sha256:…" }
}
```

导出效果（Markdown 片段）：

```text
- 安时容量：通过；要求 Q ≥ 496.2 Ah；实际 600 Ah（600 Ah × 2 组）
- [本明细依「联通重庆 2025 · 电池明细」v1.2.0 生成；隐藏内置校核 1 项：并联组数]
```

---

## 附录 C：与后续规则包的关系

本方案与「规则包（参数 / 表 / 口径）」正交，可独立落地。落地后规则包只需增加一个 `detailTemplate` 字段即可携带明细模板，届时：

- 规则包 = 参数 + 表 + 明细模板；
- 引擎签名 `calculate(input, rules)` 的变化不影响本方案（渲染器只读 `result`）；
- 审核明细成为规则包的可读交付物，与计算书引用同一份数据源，不会出现「明细与结果不一致」。
