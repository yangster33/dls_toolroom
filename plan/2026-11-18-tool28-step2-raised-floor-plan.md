# 2026-11-18 · 工具 28 · 第 2 步「静电地板」实施方案

- 分支：`feat/tool28-interactive`
- 上游计划：[`2026-11-14-tool28-seven-step-progressive-plan.md`](./2026-11-14-tool28-seven-step-progressive-plan.md) 第 2 步
- 状态：已拍板（2026-11-18），**全量实施**
- 范围：默认全铺、可直接跳过、框内可挖不铺区、自动生成 + 自动算料（材料表）
- 非目标：板块排布施工详图 / 切割图、静压箱气流仿真、地板下桥架三维、厂家型号库、单价与报价

---

## 0. 结论

**地板是“派生图层”，不是新的生成阶段。** 它只依赖房间轮廓、洞环、柱/禁布、门窗，所以：

1. 不新增 `StageKey`，不插进 `STAGE_ORDER`：否则旧 localStorage 里的 `through` 计数会整体错位一格（已有数据会少显示一个阶段）。
2. 第 2 步在步骤注册表里 `ready: true`、`stages: ['room']`（借基础阶段），`engine/compute.ts` 里加一个 `buildFloor()`，结果挂到 `scene.floor`。
3. 全部算料都在 `model/floor.ts` 里做纯函数，单测直接喂几何、不碰 Vue。

---

## 1. 数据类型

```ts
// model/types.ts（新增）
export type FloorKind = 'raised' | 'mat' | 'none'          // 架空活动地板 / 防静电地坪 / 跳过
export type FloorAreaKind = 'none' | 'mat'                // 不铺区类型
export type FloorLoadClass = 'low' | 'mid' | 'high'
export type FloorPanelMaterial = 'steel' | 'calcium' | 'ceramic' | 'alu' | 'wood'
export type FloorPanelFinish = 'hpl' | 'pvc'
export type FloorCutoutKind = 'cable' | 'vent' | 'socket' | 'base'

export interface FloorPanelSpec {
  w: number          // 默认 600
  d: number          // 默认 600
  t: number          // 默认 35
  material: FloorPanelMaterial
  finish: FloorPanelFinish
}

/** 不铺区：从全铺里挖掉的环；kind 只影响渲染与材料表说明 */
export interface FloorArea {
  id: string
  kind: FloorAreaKind
  ring: Point[]
  label: string
}

export interface FloorCutout {
  id: string
  kind: FloorCutoutKind
  point: Point
  w: number
  h: number
}

export interface FloorDoc {
  kind: FloorKind
  height: number             // 架空高度 mm；kind='none' 时按 0 参与标高
  panel: FloorPanelSpec
  loadClass: FloorLoadClass
  lossRate: number           // 默认 0.05
  ventRatio: number          // 0 / 0.17 / 0.25 / 0.5；>0 视为“兼静压箱”
  areas: FloorArea[]         // 手工不铺区
  cutouts: FloorCutout[]
}

/** 算料结果：全部是数量/长度，不含价格 */
export interface FloorBom {
  areaMm2: number            // 有效铺装面积
  fullPanels: number         // 整板
  cutPanels: number          // 切割板（异形板）
  buyPanels: number          // 采购板块数 = ceil(full × (1+loss)) + cut
  stands: number             // 支架
  beamLengthMm: number       // 横梁总长
  edgeTrimMm: number         // 踢脚/收边长度
  ventPanels: number         // 通风地板（按 ventRatio 占位）
  lossRate: number
  panelAreaMm2: number
}

/** 场景层：渲染只需要环与数字 */
export interface SceneFloor {
  levelId: string
  kind: FloorKind
  height: number
  elevation: number          // 地板面标高 = level.elevation + height
  rings: Point[][]           // 铺装面（外环 + 洞）
  cutRings: Point[][]        // 不铺区环（虚线）
  bom: FloorBom
  bbox: BBox
}

// Level：新增 floor?: FloorDoc
// LayoutScene：新增 floor: SceneFloor | null
// Metrics：新增 floorArea、floorPanelCount
```

**迁移**：`normalizeLevels` 里补 `floor`，缺省 `DEFAULT_FLOOR`（raised / 350 / 600×600×35 / mid / 0.05 / 0）→ 旧文档“自动变成全铺 350”，符合“默认全铺”。

---

## 2. 铺装区域（几何）

```text
外环   = 当前层轮廓 level.outline（净空，不含墙厚）
洞     = level.voids（楼板洞/井道）+ 禁布 rect + 柱 rect
不铺   = floor.areas[].ring（kind = none / mat 都算不铺）
铺装面 = 外环 − 洞 − 不铺
```

2026-11-18 修订（用户反馈）：

- **不铺区可以画到墙外**：先与房间求交，只保留墙内部分；
- **多个不铺区重叠默认合并**：一次性 `difference`，不是逐个减，不会重复扣面积；
- **新增「画铺板区」**：`FloorDoc.mode: 'full' | 'manual'` + `patches: Point[][]`；
  manual 时 `铺装面 = ∪(patches ∩ 房间) − 洞 − 柱/禁布 − 不铺区`，不连通的多块同时生效。

布尔用 `@turf/turf`（平面 mm），面积 = 多块多边形逐块 `Σ|外环| − Σ|洞|`。

- 柱不是“扣掉不铺”，而是**扣板 + 柱边异形板**：柱位环算进洞，切割板数由网格判定自然产生，不再单独统计；
- 面积与房间净面积同口径（每块多边形外环减洞）。


---

## 3. 网格排布与算料（拍板口径）

```text
步长     = panel.w / panel.d
起点     = 以铺装面 bbox 中心对称排布（不在角上起铺）
列数     = ceil(bboxW / w)，行数 = ceil(bboxH / d)
每个格子 = 4 角全在铺装面内 → 整板
           4 角不全在、但角/中心任一在面内 → 切割板
           全在面外 → 不参与
支架     = 所有“用到的格子”的网格角点去重计数（(nx+1)(ny+1) 的受限版）
横梁长度 = 用到的格数 × (w + d)           // 每板 2 根，600 板 = 1.2 m
踢脚长度 = 外环周长 − 门类开口宽度（门窗扣到 ≥0）
采购板块 = ceil(整板 × (1 + 损耗率)) + 切割板
通风板   = (冷通道未知) 按 ventRatio 占位：round(整板 × ventRatio)
```

- 损耗率默认 5%，面板可改（0~20%）；
- `ventRatio > 0` 时额外做“高度 < 500 → blocker”的静压箱校验（GB 50174 §6.4.4 的 500 mm）；
- 高度 < 250 且 `ventRatio = 0`（只走线）→ warning。

---

## 4. 引擎与步骤

| 文件 | 改动 |
|---|---|
| `model/floor.ts`（新增） | `DEFAULT_FLOOR`、`floorOf()`、`floorHeightOf()`、`pavingRings()`、`computeBom()`、`floorLabel()` |
| `engine/floor.ts`（新增） | `buildFloor(doc, room)` → `{ floor, issues }`，异常不外抛 |
| `engine/compute.ts` | `buildFloor` 在 `buildRoom` 之后；scene 增加 `floor`；metrics 增加 `floorArea/floorPanelCount` |
| `model/finish.ts` | `finishFloorStep(doc)`：blockers（raised+height 0、静压箱 < 500）、warnings（< 250、无承载、不铺区越界、2F 未铺而 1F 铺） |
| `model/steps.ts` | `floor`：`ready: true`、`stages: ['room']`、`tools: ['select','draw-floor-cut','pan']`、`finish: finishFloorStep` |
| `model/doc.ts` | `normalizeLevels` 补 `floor`，`normalizeFloor()` 清洗 areas/cutouts |

**标高联动**（本步只落基准，第 3/4/5/7 步读它）：

```ts
floorElevation(level) = level.elevation + (floor.kind === 'none' ? 0 : floor.height)
```

---

## 5. 前端

| 位置 | 改动 |
|---|---|
| `toolSpecs.ts` | 新增工具 `draw-floor-cut`（不铺区）与 `draw-floor-area`（铺板区），group `floor` |
| `RoomCanvas.vue` | `isPolygonTool` 增加这两个工具，闭合后分别 `emit('commit-floor-cut')` / `emit('commit-floor-area')`；新增 `layer-floor` 渲染 `scene.floor.rings`（浅填充）+ `cutRings`（虚线）；新 prop `showFloor`（默认 true） |
| `RoomLayoutPage.vue` | ① 第 2 步卡片：模式（全铺 / 手工铺板区 / 跳过）、高度、板块规格、承载、损耗率、通风率、不铺区类型、材料表、铺板区与不铺区清单、净高读数、本步自检；② 操作卡：画铺板区 / 画不铺区 / 清空；③ `commitFloorCut` / `commitFloorArea` / `removeFloorArea` / `removeFloorPatch` / `clearFloor*`；④ `unlockedStep = 2`：正式入口默认放出第 1、2 步；⑤ 补齐 `.rl-sub-title` / `.floor-bom` / `.floor-mode` / `.floor-area-*` 样式 |

材料表卡片列（屏幕直读）：

```text
有效面积 / 整板 / 切割板 / 采购板块 / 支架 / 横梁(m) / 踢脚(m) / 通风板 / 损耗率
```

---

## 6. 验收与门禁

单测 `__tests__/floor.spec.ts`：

1. 默认全铺：10×8 m 房间 600 板 → 整板/切割板/支架/横梁数值符合网格口径；
2. `kind='none'` → bom 全 0，`floorElevation` = 层标高；
3. 挖一块不铺区 → 面积、整板数下降，不铺区环进 `cutRings`；
4. 柱位扣板 → 出现切割板；
5. 高度 < 250 warning、< 500 + ventRatio>0 blocker；
6. 旧文档迁移 → 自动 `raised/350`；
7. 不铺区越界 → warning。

e2e：`?allSteps=1` 下第 2 步卡片可见、材料表有数、点「跳过本步」后材料表清零、画不铺区后板块数变化。

门禁：`type-check` / `lint:check` / `test:unit` / `build-only`（e2e 手工跑 room-layout）。

---

## 7. 偏差与风险

| 项 | 说明 |
|---|---|
| 未新增 `StageKey: 'floor'` | 地板是派生量，进 `STAGE_ORDER` 会让旧 `through` 计数错位；以 `stages: ['room']` 代替 |
| 板块排布图 | 本期不出图，只出数量；切割图后补 |
| 通风板 | 没有冷通道数据，先按 `ventRatio` 占位，第 7 步再联动 |
| 承重 | 只做 warning，不做结构计算 |
| 不铺区与设备冲突 | 本步还没有设备；第 3/4 步读 `floor.areas` 时再报 warning |
