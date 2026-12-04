# 2026-11-30 · 工具 28 走线架规范对齐补丁完成记录

> 方案：[第 5 步补丁 plan](../plan/2026-11-30-tool28-step5-tray-standards-patch.md)（已拍板全量实施）
> 调研：[走线架标准检索与落地建议](2026-11-30-tray-standards-research.md)
> 分支：`feat/tool28-interactive`

---

## 一、为什么做

第 5 步落地后搜规范，发现一个口径错误 + 三类缺失：

- **口径错误**：`trayClearanceOf` 用 `trayWidth`（水平宽度 400）当架高算净空。
  GB 50174-2017 §10.2.12 明确「线槽或桥架高度不宜大于 150mm」，宽度与高度是两个量。
- 缺物理层：`tier` 只是分类标签，算不出层间距 / 强弱电间距（规范 ≥300mm）。
- 缺分槽硬约束：光纤与铜缆同槽不报警。
- 尾纤槽无规格：默认宽 400，而项目实例是主干 300×100、分支 240×100。

用户拍板：先写 plan 再全量实施；`tierGap = 300`；光纤槽道默认宽 `300`。

---

## 二、改了什么

| 批次 | 内容 | 产物 |
|---|---|---|
| P0 | `TrayItem.height`（30~150，默认 100）；净空改用它；`rules.trayTopClearanceMin=300` 与梁下净空分开 | `model/traySpec.ts`、`types.ts`、`rules.ts`、`traySpec.spec.ts` |
| P1 | `tierElevationOf`（地板面 + 基准标高 + tier×300）；三条校核抽到 `engine/checks/trayLayers.ts`（从 checks.ts 拆出守 500 行） | `trayLayers.ts`（新）、`checks.ts`、`trayStep.spec.ts` |
| P2 | 尾纤槽类型隐含规格：主干 300×100 / 分支列 240×100，用户显式值优先 | `model/doc/items.ts` |
| P3 | TrayPanel 介质筛选 + 高度显示 + 梁下/顶部净空分列 + 宽度统一提示；LinearPanel 高度输入 + 宽度下拉；**顺带修掉正式入口下 tray 属性块不可见的既有缺陷** | `useTrayStep.ts`、`TrayPanel.vue`、`LinearPanel.vue`、`useLayoutItemCommands.ts`、e2e |

`maxLines` 处理：checks.ts 加完三条校核到 520 行，按既有 safety/cooling 模式拆到
`checks/trayLayers.ts`；finish.ts 用 geom 的 `pointInPolygon` 替换本地副本降到 500 内。**allowlist 仍为空**。

---

## 三、口径前后对比

| 项 | 前 | 后 |
|---|---|---|
| 梁下净空 | 层高 − 地板高 − (elevation + **width 400**) = 850mm | − (elevation + **height 100**) = 1150mm |
| 顶部净距 | 与梁下净空混用 | 独立字段 `trayTopClearanceMin=300`，含 tier 抬升 |
| tier | 分类标签 | 物理层：地板面 + elevation + tier×300 |
| 光纤槽道宽度 | 沿用主干 400 | 隐含规格 300（主干）/ 240（分支），深 100 |
| 强弱电间距 | 只查同 tier | 垂直高差 <300 报警；跨 tier 也算 |
| 光纤分槽 | 不查 | 与铜缆同 tier 报警 |

> 净空读数变大是**修正**不是退化：之前把水平宽度错当垂直高度，多扣了 300mm。

---

## 四、门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| oxlint / eslint | ✅ 0 / 0（174 文件） |
| `vitest room_layout` | ✅ 39 文件 / **364** 例 |
| `npm run test:unit`（全仓） | ✅ 160 文件 / **1672** 例 |
| `build-only` | ✅ 5.84s |
| `e2e/room-layout` | ✅ **6 passed**（第 5 步用例补了介质筛选、高度、两种净空断言） |

---

## 五、遗留

- 填充率仍只落字段不校核（口径冲突 30/40/50%，按介质分档标参考，等第 7 步）；
- 圆弧弯曲半径、下线软管、承重计算未做（超方案示意定位）；
- 接地仍只留 `groundBar` 字段示意，不做接地网；
- 同平面水平间距 ≥150mm 无字段可算，本期只按垂直口径。
