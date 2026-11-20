# 2026-11-18 · 工具 28 第 2 步「静电地板」实施记录

- 计划：[`plan/2026-11-18-tool28-step2-raised-floor-plan.md`](../plan/2026-11-18-tool28-step2-raised-floor-plan.md)
- 上游：[`plan/2026-11-14-tool28-seven-step-progressive-plan.md`](../plan/2026-11-14-tool28-seven-step-progressive-plan.md)（第 2 步）
- 代码：`src/tools/room_layout/model/floor.ts`、`engine/floor.ts`、`model/finish.ts`（`finishFloorStep`）

## 一、行为

| 要求 | 实现 |
|---|---|
| 默认全铺 | 进入第 2 步不做任何操作，铺装面 = 房间净空 − 楼板洞 − 禁布 − 柱，材料表即时出数 |
| 可直接跳过 | 「跳过本步（不铺）」→ `FloorDoc.kind = 'none'`：算料全 0、不进材料表、标高按楼面算，随时可恢复 |
| 框内画不铺区 | 工具「不铺区」（`draw-floor-cut`）画闭合面 → `FloorArea{kind:'none'\|'mat'}`；**可画到墙外，只取与房间相交的部分；多个不铺区重叠自动合并（多边形布尔，不会重复扣）** |
| **画铺板区** | 工具「铺板区」（`draw-floor-area`）→ `FloorDoc.mode='manual'` + `patches[]`；所画面与房间求交、互相合并，超出墙外自动裁掉；不连通的多块同时生效 |
| 自动算料 | 整板 / 切割板 / 采购板块（含损耗）/ 支架 / 横梁 / 踢脚 / 通风板 / 有效面积 |

## 一之二、几何实现（2026-11-18 修订）

几何布尔统一用 `@turf/turf`（平面 mm）：

```text
full   ：房间(外环 + 楼板洞) − 柱/禁布 − 裁剪后的不铺区
manual ：∪(所画铺板区 ∩ 房间) − 柱/禁布 − 裁剪后的不铺区
不铺区 ：先与房间求交（墙外部分丢弃），再一次性 difference（重叠自然合并）
面积   ：多块多边形逐块 Σ|外环| − Σ|洞|
```

- 不铺区画在墙外不再报 warning（按设计裁掉）；
- 手工铺板区为空时 warning：`floor-manual-empty`；
- 渲染 `rings` 是多块扁平环表（evenodd），不连通的两块铺板区都能画出来。

## 二、口径（拍板结果）

- **网格排布**：以铺装面 bbox 中心对称起铺；四角全在面内 = 整板，四角不全在但角/中心至少一个在面内 = 切割板；
- **贴墙压线不算切割**：点在环边线 0.5 mm 容差内视为在面内（否则 600 整列贴墙会被误判成半板）；
- **支架**：用到的格子四角去重计数；**横梁** = 用到的格数 × (w + d)；
- **踢脚** = 外环周长 − 门类开口宽度；
- **采购板块** = ceil(整板 × (1 + 损耗)) + 切割板，损耗默认 5%、面板可改 0~50%；
- **通风板** = round(整板 × 通风率)，本期占位（冷通道数据在第 7 步才有）；
- 房间过大（> 40000 格）退回面积估算，避免卡死。

## 三、标高与校核

- `floorElevation(level) = level.elevation + (kind === 'none' ? 0 : height)`，是后续步骤唯一标高基准；
- blocker：`raised` 但高度 0；通风率 > 0（兼静压箱）但高度 < 500 mm（GB 50174-2017 §6.4.4）；
- warning：只走线高度 < 250 mm、不铺区越界、铺装面积不足 1 m²、多层时只有部分楼层铺了地板。

## 四、迁移

`schema` 仍为 3；`normalizeDoc` 给每层补 `floor`（`raised / 350 / 600×600×35 / mid / 5%`），旧 JSON、旧 localStorage 打开即“全铺 350”，不需要用户操作。

## 五、渲染

- 画布新增 `layer-floor`：铺装面浅填充 + 边线，不铺区虚线（`vector-effect="non-scaling-stroke"`，遵守画布虚线不变量）；
- 房间步骤默认不显示地板（`showFloor=false`），第 2 步及以后显示；
- 面板：模式（全铺 / 手工铺板区 / 跳过）、高度 / 板块规格 / 承载等级 / 损耗率 / 通风率 / 不铺区类型 / 材料表 / 铺板区与不铺区清单 / 净高读数 / 本步自检；
- 左栏原有 `.rl-sub-title`、`.floor-bom`、`.floor-mode`、`.floor-area-list` 等类此前没有样式（材料表、清单、小标题全是默认样式），2026-11-18 补齐；
- **地板图例**（2026-11-18）：画布右上角显示「铺静电地板 / 不铺静电地板」两个色块（实心浅蓝灰 = 铺，白色虚线边 = 不铺）；只在**第 2 步及以后**出现，基础步与“跳过地板”状态都不显示；
- **导出**：`sceneToSvg` 增加 `layer-floor`（铺装填充 + 不铺区虚线，位于 `layer-stairs` 之前），跳过地板时不导出该层；导出图里的正式图例仍归第 8 步「标注」统一做。

## 五之二、入口可见性（2026-11-18 修正）

之前正式入口只露第 1 步（第 0 步脚手架的写死逻辑 `[stepSpec('room')]`），第 2 步只能靠 `?allSteps=1` 看到。现已改为：

```ts
const unlockedStep = ref(2)                      // 已解锁到第几步
const visibleSteps = computed(() =>
  allSteps ? availableSteps() : availableSteps().filter((step) => step.no <= unlockedStep.value),
)
```

- 正式入口 `/tools/room_layout` 默认露 **第 1 步 基础 + 第 2 步 静电地板**；第 3 步及以后仍不渲染；
- 工具栏/校核/问题按**当前步骤**过滤（`allowedTools`、`visibleIssues` 读 `stepSpec(activeStep)`），所以第 2 步会出现「画不铺区」；
- `?allSteps=1` 仍然是全预览（6 个已实现步骤）；
- 「完成本步」按钮与内容解锁仍未接（等第 3 步配套之后做），`unlockedStep` 目前是常量 2。


## 六、测试

- 单测 `__tests__/floor.spec.ts` 14 例：默认全铺算料（12×8 m → 240 整板 + 40 切割板 + 315 支架 + 336 m 横梁）、门洞扣踢脚、跳过归零、标高、** 不铺区扣减**、柱位扣板、损耗率、四条完成判据、迁移清洗；
- e2e：`?allSteps=1` → 点「静电地板」→ 材料表 96.00 m² → 跳过 → 材料表消失 → 恢复 → 画不铺区 → 采购板块数下降；
- 门禁：`type-check` / `oxlint` / `eslint` / `vitest`（room_layout 154 例）/ `playwright room-layout` 全过。

## 七、未做 / 后续

板块排布图与切割图、静压箱气流仿真、地板下桥架三维、厂家型号库、报价；第 3/4/5/7 步还需读 `floor.areas` 做设备避让与标高联动。
