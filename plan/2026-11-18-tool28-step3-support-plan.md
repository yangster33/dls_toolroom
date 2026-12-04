# 2026-11-18 · 工具 28 · 第 3 步「配套设备」实施方案（待拍板）

- 分支：`feat/tool28-interactive`
- 上游：[`2026-11-14-tool28-seven-step-progressive-plan.md`](./2026-11-14-tool28-seven-step-progressive-plan.md) 第 3 步
- 状态：✅ **已实施（2026-11-18）**；实施记录见 [`docs/2026-11-18-room-layout-support-step.md`](../docs/2026-11-18-room-layout-support-step.md)
- 前提：第 1 步（基础）与第 2 步（静电地板）已落地，`floorElevation()` / 不铺区几何可直接复用

---

## 0. 一句话

第 3 步的本质不是“多几种柜子”，而是**把依赖顺序倒过来**：配套先布、机柜后避让；顺带把配套从“四个 kind 的矩形”升级成“有家族、有安装方式、有端子、有承重”的设备，因为第 4 步机柜避让和第 7 步线缆起终点都要吃这些字段。

---

## 1. 现状（代码事实）

| 位置 | 现状 |
|---|---|
| `model/types.ts` | `SupportKind = 'power' \| 'battery' \| 'ac' \| 'feeder'`；`EquipmentItem` 只有 `rect / label / rotation / levelId / locked`，**没有任何 props** |
| `engine/support.ts` | `placeSupport(doc, room, cabinets, rows)`：先收手工项，再沿房间 bbox 边扫描空位；**障碍里含机柜和行带**（依赖倒置） |
| 尺寸来源 | `rules.ts`：`powerW/D`、`batteryW/D`、`acW/D`、`perimeter = 600`、`powerFront 1500`、`batteryAisle 1000`、`acFront 1500` |
| 标签 | `P1 / B1 / AC1 / 馈线窗1` 按数量自增 |
| 校核 | `checks.ts` 只有 `support-count`（电源/电池/空调数量达标） |
| 前端 | 工具 `place-power / place-battery / place-ac / place-feeder`；属性面板只有标签 + X/Y/宽/深；无家族、无挂墙高度、无服务列 |
| 与地板 | 完全没接：设备不知道地板面标高，也不知道不铺区 |

---

## 2. 目标 / 非目标

**目标**

1. 配套家族：整流柜、列头柜、配电柜/箱、电池、空调、油机、接地排、馈线窗（并入第 1 步外墙洞）；
2. 安装方式：落地 / 挂墙（挂墙有安装高度），贴墙判定；
3. 字段：容量、重量、发热、服务列、端子（第 7 步用）、基础高度；
4. 引擎顺序倒置：`room → floor → support → rows → cabinets → …`，机柜避让配套；
5. 标高：落地设备落在 `floorElevation(level)`，挂墙设备按 `wallHeight`；
6. 不铺区：落地设备禁放；挂墙设备允许（不吃地板）；
7. 空调冷媒铜管 / 冷凝水管：折线路由，算长度、保温、冷媒追加量；
8. 完成判据：至少 1 台电源类、不越界、不重叠、挂墙贴墙、承重提示。

**非目标**

- 不做出线柜内部排布、不做配电系统单线图、不做载流量计算；
- 不做油机间/储油间/排烟设计（只占位 + 字段）；
- 不做电池组串并接、防酸防爆细节；
- **空调室外机不做**（管路允许以「至室外机」自由端结束），冷媒管不做保温剖面/管卡/穿墙套管详图；
- 浮动地板支架、接地网仍不做（接地属土建 + 第 5 步铜排）。

---

## 3. 布放清单（第 3 步的调色板）

分四档：**必放**（没有它图纸不成立）、**按项目放**、**占位**、**明确不归本步**。

### 3.1 电源类（`kind: 'power'` + `family`）

| # | 名称 | family | 默认尺寸 宽×深 | 安装 | 关键参数 | 自动 | 档 |
|---|---|---|---|---|---|---|---|
| 1 | 直流电源柜 / 整流柜 | `rectifier` | 800×600 | 落地 | `capacityKw`、`powerKw`、`weightKg`、端子 `ac-in / dc-out / ground` | 是 | 必放 |
| 2 | 交流配电柜（进线/分配） | `distribution` | 800×600 | 落地 | `capacityKw`、断路器/回路数（预留）、端子 `ac-in / ac-out` | 是 | 必放 |
| 3 | 交流配电箱（末端） | `distribution` | 600×300 | **挂墙** | `wallHeight` 默认 1300、回路数 | 手放 | 按项目 |
| 4 | 列头柜（DC 分配） | `column-head` | 600×1200 | 落地 | `servedRowIds`、每列一组 `dc-out` 端子 | **本步不自动**，第 4 步按列补 | 必放（有机柜列时） |
| 5 | UPS / 交流不间断电源 | `ups`（P1 预留） | 800×800 | 落地 | `capacityKva` | 手放 | 按项目 |

### 3.2 电池类（`kind: 'battery'`）

| # | 名称 | 默认尺寸 宽×深 | 安装 | 关键参数 | 自动 | 档 |
|---|---|---|---|---|---|---|
| 6 | 电池架（架式，多层） | 600×800 | 落地 | `groups` 组数、`cells` 只数、`capacityAh`、`weightKg`（默认 800）、`terminals: battery×2` | 是 | 必放 |
| 7 | 电池柜（柜式） | 800×1200 | 落地 | 同上 + 柜门/散热 | 手放 | 按项目 |

### 3.3 空调类（`kind: 'ac'` + 管线 `kind: 'ac-pipe'`）

| # | 名称 | kind | 默认尺寸 / 形态 | 安装 | 关键参数 | 自动 | 档 |
|---|---|---|---|---|---|---|---|
| 8 | 精密空调室内机 | `ac` | 800×800 | 落地 | `coolingKw`、`heatKw`、`condensate`、维护面 `acFront`、`terminals: ground` | 是（沿长墙） | 必放 |
| 9 | 舒适/挂墙空调 | `ac` | 800×400 | 挂墙 | `wallHeight` 默认 2200 | 手放 | 按项目 |
| 10 | **空调冷媒铜管**（液管+气管，折线） | `ac-pipe` | 折线 `points[]` | 沿墙/吊顶路由 | 管径对 φ9.52/φ15.88、保温 20、起点室内机、出口外墙洞、长度只读 | 手画（沿墙吸附加贴墙） | 必放（有空调就要接） |
| 11 | ~~冷凝水管 / 排水泵~~ | — | — | — | **2026-11-18 决议：不做**（意义不大） | — | 不做 |
| 12 | 空调室外机 | `ac-outdoor`（预留） | — | 室外 | 非目标，只留「至室外机」端点标签 | — | 后补 |

**空调铜管怎么画、怎么算（本步口径）**

- 形态：折线（和走线架同一套画法）。端点两类：`fromEquipmentId`（室内机接管点，取设备边中点）→ `toOpeningId`（第 1 步外墙洞）或自由端（标注「至室外机」）；
- 管径成对取值：液管 φ6.35 / φ9.52 / φ12.7，气管 φ12.7 / φ15.88 / φ19.05，默认 9.52 + 15.88；
- 算量：`铜管长度 = 折线长 + 两端垂直段`，液管、气管各算一遍；`保温棉 = 折线长`；`冷媒追加量 ≈ 液管长 × 0.06 kg/m`（系数可改）；
- 校核：`ac-pipe-length`（单程 > 30 m 或高差 > 15 m → warning）、`ac-pipe-bend`（弯曲半径 < 10D → info）、`ac-pipe-opening`（穿墙但无外墙洞 → warning）、`ac-pipe-outside`（出口段之外越出房间 → warning）、`condensate-slope`（冷凝水无坡度 → warning）；
- 渲染：青绿双线（液管实线 / 气管虚线）+ 端点箭头 + 长度标签；正式图例留给第 8 步「标注」，本步画布先给一条临时图例项。

### 3.4 油机与接地

| # | 名称 | kind | 默认尺寸 | 安装 | 关键参数 | 档 |
|---|---|---|---|---|---|---|
| 13 | 柴油发电机组（占位） | `generator` | 3000×1200 | 落地 | `powerKw`、`tankLitres`、`fuelType`、`weightKg` | 占位（只标位置 + 字段，不做油机间/排烟/储油） |
| 14 | 接地排 / 接地母线 | `ground-bar` | 2000×40 | **挂墙** | `wallHeight` 默认 300、铜排规格 40×4 / 60×6、`terminals: ground` | 按项目（接地工程本身属土建，本工具只示意） |

### 3.5 馈线窗（要合并，不要两套）

第 1 步已经有 `OpeningKind: 'feeder-window'`（外墙洞，带墙厚、朝向、洞宽），现有的 `kind: 'feeder'` 设备是**重复概念**。

**建议：第 3 步删掉 `feeder` 设备类型**，改为：

- 面板显示「已识别外墙洞 N 个」（读 `doc.openings`）；
- 没有外墙洞时提示「回到第 1 步补一个外墙洞」，而不是自动造一个 300×300 的矩形；
- 第 7 步线缆的室外段从外墙洞位置引出。

这样也顺手解决现有 `auto-feeder` 固定右上角、`support-feeder-missing` 报警这些凑合逻辑。

### 3.6 明确不归第 3 步

| 对象 | 归属 |
|---|---|
| 机柜、行带、列头柜自动补位 | 第 4 步 |
| 走线架、铜排/接地线跨接 | 第 5 步 |
| 灯具、应急灯、烟感/温感、灭火器、浸水、门禁、摄像头、消防管线 | 第 6 步 |
| 设备到设备线缆、端子图形符号 | 第 7 步 |
| 图例、材料表、图签 | 第 8 步（图签复用工具 27） |
| 楼面承重结构计算、接地电阻计算 | 不做（只警告/只示意） |

### 3.7 与现有实现的关系

现有工具已有 `place-power / place-battery / place-ac / place-feeder` 四个，第 3 步是**扩 + 归类**，不是重写：

- `place-power` 保留，族由面板先选（整流 / 配电 / 列头）；
- `place-battery`、`place-ac` 保留，加柜式/挂墙变体；
- `place-feeder` **移除**（由第 1 步外墙洞取代）；
- 新增 `place-generator`、`place-ground-bar`；
- 新增 **`draw-ac-pipe`**（画空调铜管折线，和 `draw-tray` 同一套交互，Enter 结束）；
- 标签规则：`P1`（整流）/ `AP1`（配电柜）/ `APX1`（配电箱）/ `CH1`（列头柜）/ `B1`（电池架）/ `AC1`（空调）/ `G1`（油机）/ `PE1`（接地排）/ `Φ9.52-1`（铜管按管径命名）。

---

## 4. 数据模型

```ts
// kind 仍按“外形/颜色/尺寸算法”分派；power 内部再用 family 细分
export type SupportKind =
  | 'power'        // 电源类（family 区分整流柜/列头柜/配电柜）
  | 'battery'
  | 'ac'
  | 'feeder'
  | 'generator'    // 新增：油机占位
  | 'ground-bar'   // 新增：接地排/接地母线（挂墙）

export type PowerFamily = 'rectifier' | 'column-head' | 'distribution'
export type MountKind = 'floor' | 'wall'
export type TerminalKind = 'ac-in' | 'dc-out' | 'battery' | 'ground' | 'signal'

export interface Terminal {
  id: string
  kind: TerminalKind
  /** 出线面：N/S/E/W（相对设备本体） */
  side: 'N' | 'S' | 'E' | 'W'
  /** 沿该边的偏移比例 0~1，默认 0.5 */
  offset: number
  capacityA?: number
}

export interface SupportProps {
  family?: PowerFamily        // 仅 power
  mount: MountKind            // 默认 floor
  /** 挂墙安装高度（底边距地板面），默认 1300；接地排默认 300 */
  wallHeight?: number
  /** 落地设备基础/支座高度，默认 0（直接坐地板） */
  baseHeight?: number
  weightKg?: number
  powerKw?: number
  heatKw?: number
  capacityKw?: number         // 整流/配电容量
  servedRowIds?: string[]     // 列头柜服务哪些行带（第 4 步回填）
  terminals?: Terminal[]
  // 油机
  tankLitres?: number
  fuelType?: 'diesel' | 'gas'
  // 空调
  condensate?: boolean
}

export interface EquipmentItem {
  // …原有字段
  props?: SupportProps        // 新增（可选，旧文档迁移时补默认）
}

/** 空调冷媒铜管 / 冷凝水管：折线，和 tray 同一套交互 */
export type AcPipeMedium = 'refrigerant' | 'condensate'

export interface AcPipeItem {
  id: string
  kind: 'ac-pipe'
  levelId: string
  points: Point[]              // 折线：室内机接管点 → 穿墙点 → 室外
  medium: AcPipeMedium
  /** 液管管径 mm，默认 9.52 */
  liquidDiameter: number
  /** 气管管径 mm，默认 15.88 */
  gasDiameter: number
  /** 保温层厚度 mm，默认 20 */
  insulation: number
  /** 路由高度（相对地板面），默认 2600（吊顶下） */
  elevation: number
  /** 起点室内机 */
  fromEquipmentId?: string
  /** 出口外墙洞 */
  toOpeningId?: string
  label: string
}

export interface SceneAcPipe extends AcPipeItem {
  /** 折线长 + 两端垂直段，mm */
  length: number
  /** 冷媒追加量 kg（液管长 × 系数） */
  refrigerantKg: number
  origin: Origin
}

export interface SceneEquipment {
  // …原有字段
  props?: SupportProps
  /** 设备落脚/安装标高（mm，绝对）；落地 = floorElevation + baseHeight，挂墙 = floorElevation + wallHeight */
  elevation?: number
}
```

**默认值（迁移即用）**

| kind | family | mount | 尺寸 | 默认重量/功率 |
|---|---|---|---|---|
| power | rectifier | floor | 800×600 | 300 kg / 48V 200A |
| power | distribution | floor/wall | 800×600 / 600×300 | 150 kg |
| power | column-head | floor | 600×1200 | 250 kg |
| battery | — | floor | 600×800 | 800 kg（四层） |
| ac | — | floor/wall | 800×800 / 800×400 | 200 kg |
| generator | — | floor | 3000×1200 | 3000 kg |
| ground-bar | — | wall | 长条 2000×40 | 20 kg |
| ac-pipe | `refrigerant` | 沿墙路由 | 折线，φ9.52/φ15.88 | 铜管按米 |
| ac-pipe | `condensate` | 沿墙带坡度 | 折线，Φ25 PVC | PVC 按米 |
| feeder | — | —（并入第 1 步外墙洞） | — | — |

---

## 5. 引擎改造

### 5.1 顺序与签名

```ts
// compute.ts：support 前移到 rows/cabinets 之前
const floorBuild = guard('room', …)
const supportBuild = guard('support', issues, () => placeSupport(doc, room, floorRings), …)
const rowBuild     = guard('rows', …)         // 行带避让配套
const cabinetBuild = guard('cabinets', …, supportBuild.equipment)  // 机柜把配套当障碍
```

- `placeSupport(doc, room, floorRings)`：**不再接收 cabinets/rows**；
- `placeCabinets/placeRows` 的 obstacles 增加 `supportBuild.equipment`；
- `buildTrays` 不变（已接收 support）。

### 5.2 自动布置算法（首版可落地版）

```text
候选墙段 = 净空外环每条边，按长度降序（> 设备宽 + 2×贴墙间隙）
落地设备：沿墙内缩 wallGap（默认 100），沿边按 (设备宽 + 200) 排布，维护面朝房间内侧
挂墙设备：距墙 0，按 wallHeight 安装；矩形必须贴该墙边
过滤：完全在房间内 && 不与柱/禁布/已放配套/不铺区重叠 && 不与已放配套维护面冲突
放置顺序：feeder(吸附外墙洞) → distribution → rectifier → battery → ac → generator → ground-bar
列头柜：本步不自动放（等第 4 步按机柜列补），手放时 servedRowIds 留空
```

- 房间是矩形时，表现与现在一致（沿 bbox 边）；凹形/斜边房间因沿真实墙段生成，比现在更贴合；
- 数量不足仍出 `support-<kind>-short` warning，不阻断。

### 5.3 标高与不铺区

- `elevation = floorElevation(level) + (mount === 'wall' ? wallHeight : baseHeight)`；
- 不铺区判定用 `floor.ts` 新增导出 `pointInRings(point, scene.floor.rings)`（even-odd，O(边数)），不需要重跑布尔；
- 落地设备中心落在不铺区 → 跳过（自动）/ warning（手工）；挂墙设备不受限。

### 5.4 端子（给第 7 步用）

按家族生成默认端子，位置在设备边中点（`side + offset`），第 7 步线缆用 `fromTerminal/toTerminal`：

| 设备 | 默认端子 |
|---|---|
| 配电柜 | `ac-in`（进线面）+ `dc-out`（背面/下侧） |
| 整流柜 | `ac-in` / `dc-out` / `ground` |
| 电池 | `battery` × 2（充/放） |
| 列头柜 | `dc-in`（来自整流柜）+ `dc-out` × N（每列一个，第 4 步生成） |
| 空调 / 油机 / 接地排 | `ground`（+ 油机 `ac-out`） |
| 空调铜管 | 不走 `Terminal`：管路自己就是起终点（`fromEquipmentId` / `toOpeningId`） |

### 5.5 空调铜管（路由 + 算量）

```ts
buildAcPipes(doc, room, supportEquipment): { pipes: SceneAcPipe[]; issues: Issue[] }
// compute() 里排在 supportBuild 之后、rows 之前（管路要贴空调，但不影响机柜）
```

- **起终点解析**：`fromEquipmentId` → 取该空调朝内一侧边的中点作为接管点；`toOpeningId` → 取第 1 步外墙洞的 `point`；二者缺省时用 `points` 两端兜底；
- **垂直段**：接管点高度取 `floorElevation + 200`（空调接管高度），路由高度取 `floorElevation + pipe.elevation`（默认 2600），差值的两倍计入长度；
- **长度**：`length = Σ 段长 + 2 × 垂直段`；
- **算量**：液管、气管各 `length` 米；保温棉 `Σ 段长`；冷媒追加 = `液管米数 × 0.06 kg/m`；
- **吸附**：画管路时复用第 0 步的吸附引擎（墙边/网格/设备角点），折点默认正交；贴墙 100 mm 内自动贴墙；
- **暂不做**：冷媒管与走线架的避让、保温厚度剖面、管卡间距、穿墙套管详图。

---

## 6. 前端

| 位置 | 改动 |
|---|---|
| 步骤 | `support.ready = true`、`unlockedStep = 3`、标题「配套设备」 |
| 工具 | `place-power`（家族由面板先选：整流 / 配电 / 列头）、`place-battery`、`place-ac`、`place-generator`、`place-ground-bar`，以及 **`draw-ac-pipe`**（铜管折线） |
| 配套卡片 | 按家族分组的设备清单（名称、家族、安装方式、标高、服务列）+ **铜管清单（管径、长度、冷媒追加量）**，点选即右侧改属性；「自动布置本步」按钮（不含铜管） |
| 属性面板 | 家族、安装方式（落地/挂墙）、安装高度、尺寸/角度、容量 kW、重量 kg、服务列、端子（只读预览）；铜管：介质、液/气管径、保温厚、路由高度、起点室内机、出口外墙洞、长度/冷媒量只读 |
| 门禁 | 现在 `showDownstream` 只有 `?allSteps=1` 才为真 → 生成按钮在第 3 步看不到。要拆成 `devAllSteps` 与 `stepAllowsGeneration`（`activeStep.no >= 3`），让「自动布置本步」在正式入口可用 |
| 画布 | 配套沿用现有渲染；挂墙设备按 `wallHeight` 显示虚线高度提示；不铺区不做额外渲染（第 2 步已有） |

---

## 7. 校核与完成判据

| key | 级别 | 内容 |
|---|---|---|
| `support-count` | warning | 按家族统计（整流 ≥1、配电 ≥1、电池/空调按目标） |
| `support-out` | **error** | 设备越出房间（已有，保留） |
| `support-overlap` | **error** | 配套之间重叠（新增） |
| `support-wall` | warning | 挂墙设备不贴墙（距墙 > 50 mm） |
| `support-clearance` | warning | 维护面前 `powerFront/acFront/batteryAisle` 空间不足 |
| `support-floor-load` | warning | 落地设备重量 / 占地 vs `floor.loadClass`（低 600 / 中 800 / 高 1000 kg/m²） |
| `support-served-rows` | warning | 列头柜未指定服务列（第 4 步会补，本步只提示） |
| `support-feeder` | warning | 有馈线窗目标但没放 |

**空调铜管**

| key | 级别 | 内容 |
|---|---|---|
| `ac-pipe-outside` | warning | 除出口段外管路越出房间 |
| `ac-pipe-opening` | warning | 管路穿墙但没有外墙洞 |
| `ac-pipe-length` | warning | 单程 > 30 m 或高差 > 15 m |
| `ac-pipe-bend` | info | 弯曲半径 < 10D 或折点过密 |
| `condensate-slope` | warning | 冷凝水管没有坡度（只对 `medium: 'condensate'`） |

**完成判据**：至少 1 台 power 类（否则 warning）；无越界/重叠 blocker；挂墙贴墙、承重只 warning。

---

## 8. 迁移与兼容

- `schema` 仍为 3，`normalizeDoc` 给缺 `props` 的旧配套补默认（power → rectifier / floor / baseHeight 0）；
- 标签规则不变（P/B/AC/馈线窗），新增 `G`（油机）、`接地排`；
- 老文档打开后自动布置结果可能与现在不同（配套先放、机柜后避让）→ 记录在变更说明里；
- e2e 里 `.stage-actions` 的「电源」按钮文案可能因家族选择而变化，需要同步断言。

---

## 9. 测试与门禁

单测（新增 `support.spec.ts`）：

1. 顺序：配套先于机柜，机柜避让配套（同房间、同目标数量，机柜数不因顺序下降）；
2. 家族默认值迁移（旧 power → rectifier/floor）；
3. 挂墙设备贴墙判定（离墙 60 mm → warning）；
4. 不铺区禁放落地设备（中心落在 `none` 区 → 跳过/警告），挂墙设备允许；
5. 馈线窗吸附外墙洞；
6. 承重 warning 阈值（电池 800 kg 落在 `low` 等级 → warning）；
7. 端子默认生成（配电柜 2 个、列头柜 ≥2 个）；
8. 完成判据 4 条；
9. 铜管：长度含两端垂直段、液/气管各算一遍、冷媒追加量、保温长度；
10. 铜管：自由端（至室外机）可画、穿墙无外墙洞 → warning、单程 >30 m → warning；
11. 冷凝水管：无坡度 → warning。

e2e：`?allSteps=1` 与正式入口（第 3 步）各一条——选家族放柜、改挂墙高度、自动布置出设备、校核面板出现 `support-*`。

门禁：`type-check / lint:check / vitest / build-only / playwright room-layout`。

---

## 10. 拍板清单

**P0（不定就没法写代码）**

| # | 问题 | 选项 | 建议 |
|---|---|---|---|
| 1 | 家族编码 | ①扩 `SupportKind` ②`kind + props.family` | ②：`power` 内用 family，新增 `generator` / `ground-bar` 两个 kind |
| 2 | 落地柜距墙 | 100 / 200 / 600 | **100**（维护面朝内），可配置 |
| 3 | 挂墙安装高度默认 | 配电箱 1300 / 接地排 300 / 统一 1300 | 按类型给默认（配电箱 1300、接地排 300） |
| 4 | 列头柜本步自动放？ | 自动 / 手放，第 4 步按列补 | **手放**，第 4 步按机柜列自动补 |
| 5 | 馈线窗吸附外墙洞 | 是 / 沿用右上角兜底 | **是**，有洞口就用洞口位置 |
| 6 | 承重校核口径 | 按 loadClass 三档 / 只提示总重量 | 按 loadClass（低 600 / 中 800 / 高 1000 kg/m²），warning |

**P1（影响布局质量）**

| # | 问题 | 建议 |
|---|---|---|
| 7 | 自动布置是否要“电源柜+配电柜相邻” | 要：同一墙段连续排，配电柜靠馈线窗 |
| 8 | 电池是否只允许靠一整面墙 | 是（承重与搬运），否则 warning |
| 9 | 空调是否必须落在长墙 + 回风侧 | 首版按最长墙，冷热通道留第 7 步 |
| 10 | 端子是否本步就出图形符号 | 只出字段 + 属性面板文字预览，图形符号第 7 步 |
| 11 | goals 是否拆到家族 | 拆：`rectifierCount / distributionCount / batteryCount / acCount / generatorCount`，列头柜按列 |

**空调铜管（新增，也要拍）**

| # | 问题 | 选项 | 建议 |
|---|---|---|---|
| 12 | 铜管是折线还是“直连两点” | 折线（可绕墙） / 直线 | **折线**，和走线架同一套交互 |
| 13 | 管径 | 固定 φ9.52/φ15.88 / 可选三档 | 可选三档（6.35/9.52/12.7 + 12.7/15.88/19.05） |
| 14 | 是否需要室外机才能画 | 必须先有室外机 / 允许自由端 + 「至室外机」标签 | **允许自由端**（室外机不在本期范围） |
| 15 | 冷媒追加量要不要算 | 算（液管长 × 0.06 kg/m）/ 不算 | 算，系数可改 |
| 16 | 冷凝水管并入同一工具？ | 是（`medium` 切换）/ 单独工具 | 是，`medium: 'refrigerant' \| 'condensate'`，坡度单独校核 |


**P2（可后补）**

油机排烟/储油字段联动、电池防酸防爆、接地电阻、维护通道宽度校核、搬运路径。
