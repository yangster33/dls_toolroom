# 2026-11-30 · 工具 28 第 5 步补丁：走线架规范对齐（高度 / 分层间距 / 尾纤槽）

> 状态：**已实施（2026-11-30，P0–P3 全量落地）**——用户决议「先写 plan 再全量实施」；
> `tierGap = 300`、光纤槽道默认宽 `300`。完成记录见
> [../docs/2026-11-30-tray-standards-patch.md](../docs/2026-11-30-tray-standards-patch.md)。
> 分支：`feat/tool28-interactive`
> 前置：第 5 步已落地（[完成记录](../docs/2026-11-30-room-layout-trays-step.md)）；
> 调研依据：[走线架标准检索与落地建议](../docs/2026-11-30-tray-standards-research.md)

- 目标：把第 5 步走线架模型从「能表达分层」补到「符合规范口径」；
- 非目标：圆弧弯曲半径几何、下线软管实体、承重与抗震计算、接地网（沿用既有决议）。

---

## 0. 结论

第 5 步落地后搜了规范，发现**一个口径错误 + 三类缺失**：

1. **口径错误**：`trayClearanceOf` 用 `trayWidth`（水平宽度 400）当架高算净空。GB 50174-2017
   明确「线槽或桥架高度不宜大于 150mm」，宽度与高度是两个量。
2. **缺物理层**：`tier` 只是分类标签，无高度映射，算不出层间距与强弱电间距（规范要求垂直 ≥300mm）。
3. **缺分槽硬约束**：`medium='fiber'` 与 `fiber-trough` 只是标记，没有「光纤不与铜缆同槽」的校核。
4. **尾纤槽无规格**：默认宽度沿用主干 400mm，而项目实例是主干 300~400×100、分支列 240×100、
   尾纤槽 ≥150mm。

本补丁按 P0–P3 四批修完，schema 仍 3，老文档读时补默认。

---

## 1. 规范依据（摘要，详见调研文档）

| 项 | 值 | 来源 |
|---|---|---|
| 桥架高度 | ≤150mm | GB 50174-2017 §10.2.12 |
| 顶部距障碍物 | ≥300mm | GB 50174-2017 §10.2.12 |
| 通道宽度下限 / 填充率 | ≥100mm / ≤50% | CECS §5.3.6 |
| 多层、光缆宜在铜缆上方 | 允许 | CECS §5.3.6 |
| 托架上下层间距 | ≥200mm（槽盒 ≥300mm） | CECS 通信舱室规程 |
| 强电/弱电垂直间距 | ≥300mm（同平面水平 ≥150mm） | 行业实践（标参考） |
| ODF 桥架 / 尾纤槽 | ≥400mm / ≥150mm | 中山住建图集 |
| 主干光纤槽道 / 分支列 | 300~400×100 / 240×100 | 电信枢纽可研实例 |

> 填充率 30%/40%/50% 口径冲突，**不写死合规阈值**，按介质分档标「参考值」。

---

## 2. 设计

### 2.1 P0 · 口径修正

- `TrayItem.height?: number`（桥架高度/槽深，默认 100，夹取 30~150）；
  `SceneTray` 同步；`traySpecOf` / `withTraySpec` 补默认；
- `trayClearanceOf` 改用 **height**：`层高 − 地板高 − (elevation + height)`；
- 新增 `rules.trayTopClearanceMin = 300`（顶部距楼板/障碍物），与 `trayClearanceMin=400`（梁下净空）分开；
- 自检里分别显示「梁下净空」与「顶部净距」，不再混用；
- 「同一 tier 上出现多种宽度」给一条 info（同机房宜统一规格）。

### 2.2 P1 · 分层物理化 + 校核

- `tierElevationOf(level, tier, baseElevation) = floorSurface + baseElevation + tier × trayTierGap`，
  `rules.trayTierGap = 300`（用户拍板）；`elevation` 仍是用户可覆盖的精确值；
- 新增 3 条校核（进 `engine/checks.ts`，不改阈值体系）：
  - `tray-tier-gap`：相邻 tier 高差 < 300 → warning；
  - `tray-power-signal-gap`：power 与 signal 的绝对标高差 < 300 → warning（无同平面水平字段，按垂直口径）；
  - `tray-fiber-shared`：光纤与铜缆同 tier → warning（应分槽）；
- `finishTrayStep` 同步三条 warning；单测覆盖正反例。

### 2.3 P2 · 尾纤槽规格化（用户拍板默认宽 300）

- `kindType='fiber-trough'` 且用户未显式写 `width` 时：主干默认 300、分支默认 240，默认 `height=100`；
  用户显式值优先；
- 在 `model/doc/items.ts` 的 tray 归一化里按 kindType 补默认宽度（仍只写显式字段的口径：
  这里是「类型隐含规格」而非「灌默认值」，要在代码注释里写清）；
- `medium='fiber'` 的 fillRatio 不按截面积校核，文案提示「按根数与弯曲半径，本期不计算」。

### 2.4 P3 · UI

- `TrayPanel` 列表按介质分组（强电/弱电/光纤/混合），保留 tier 切换并叠加介质筛选；
- `LinearPanel` tray 属性块加「高度」输入（30~150）、宽度给下拉 300/400/600/800 + 自定义；
- 自检与属性文案统一标「经验参考值，按项目规范复核」。

---

## 3. 批次与验收

| 批次 | 内容 | 退出条件 |
|---|---|---|
| **P0 口径** | height 字段 + 净空改 height + 顶部净距独立 + 宽度统一 info | `traySpec.spec.ts` 覆盖 height 与两种净空 |
| **P1 分层校核** | tierElevationOf + 3 条校核 + finish 同步 | `trayStep.spec.ts` / checks 单测正反例 |
| **P2 尾纤槽** | 主干 300×100 / 分支 240×100 默认 | normalize 与 scene 测试 |
| **P3 UI** | 介质分组 + 高度输入 + 宽度下拉 + 文案 | DOM / e2e 用例 |

门禁同第 5 步：`type-check` / oxlint / eslint / `vitest room_layout` / 全仓 `test:unit` /
`build-only` / `playwright e2e/room-layout.spec.ts` / `maxLines`。

---

## 4. 风险

| 风险 | 对策 |
|---|---|
| height 默认 100 改变旧方案净空读数 | 属修正；实施记录写明前后差异，老文档读时补默认不写库 |
| 三条新校核让既有方案刷 warning | 只在「有对应介质/相邻 tier」时触发；文案带「参考」 |
| 尾纤槽隐含默认宽度与「只写显式字段」口径冲突 | 在 normalize 里按 kindType 补 width，注释写明是类型隐含规格；单测锁住 |
| CSS 再超 500 行 | UI 复用现有 `.cabinet-row` / `.field-grid`，不新增块样式 |
| e2e 数量断言或文案变化 | 同批改断言，不放宽其它用例 |

---

## 5. DoD

1. `trayClearanceOf` 用 height；顶部净距独立展示；
2. `tierElevationOf` 用 `trayTierGap=300`；三条校核进入 checks 与第 5 步自检；
3. 尾纤槽默认主干 300×100、分支 240×100，用户可覆盖；
4. UI 可按介质筛选，属性块有高度与宽度下拉；
5. 全部门禁绿；实施记录成文并回填第 5 步方案与主干计划。
