# 2026-11-30 · 工具 28 第 5 步「走线架」完成记录（P0–P5）

> 方案：[第 5 步「走线架」方案](../plan/2026-11-30-tool28-step5-trays-plan.md)（2026-11-30 拍板，全部默认口径）
> 分支：`feat/tool28-interactive`
> 结论：**第 5 步完成并进入正式入口**；第 6 步（其他配套）尚未上屏。

---

## 一、批次与产物

| 批次 | 内容 | 产物 |
|---|---|---|
| P0 | 分层字段 + `traySpec.ts` 读时默认 + normalize 保真 | `model/traySpec.ts`（新）、`model/types.ts`、`model/doc/items.ts`、`rules.ts`、`__tests__/traySpec.spec.ts`（11 例） |
| P1 | 馈线窗接入路由 + 分层规格贯穿 manual/auto tray | `engine/trays.ts`、`engine/router.ts`、`__tests__/router.spec.ts`（6 例） |
| P2 | `finishTrayStep` 七类判据 | `model/finish.ts`、`model/steps.ts`、`__tests__/trayStep.spec.ts`（10 例） |
| P3 | 步骤卡 + 解锁第 5 步 + e2e | `page/steps/trays/useTrayStep.ts`（新）、`page/views/TrayPanel.vue`（新）、`context.ts`、`RoomLayoutPage.vue`、`session.ts`、`useRoomLayoutDoc.ts`、CSS |
| P4 | 属性编辑（层号/介质/标高/类型/间距）+ 单层多层 | `useLayoutItemCommands.ts`、`LinearPanel.vue`、`ui.v3.skipTrayRows / trayMultiLayer` |
| P5 | e2e 第 5 步用例 + 实施记录 + 主干回填 | `e2e/room-layout.spec.ts`、本文、主干计划 |

---

## 二、关键实现口径

1. **`role` 与 `kindType` 并存。** `role: main|branch` 是引擎语义（router / checks / mergeScenes
   共 10+ 处），`kindType: main|branch|fiber-trough|riser` 只表达新增几何类型，默认由 `role` 推导。
   **`SceneTray` 上字段名是 `kindType`**（不是 `kind`，避免和图元 `kind='tray'` 混淆）——这是 P1 调试时
   踩到的一个真实 bug：`withTraySpec` 最初挂成 `kind`，测试立刻抓住。
2. **分层只是逻辑标记。** `tier/medium/elevation` 不进 A* 路由，仍是一张二维图、一棵路由树。
   `withTraySpec` 统一给 manual 和 auto tray 挂规格，口径一致。
3. **标高基准 = 地板面。** `trayElevationOf(level, item) = floorSurfaceOf(level) + elevation`；
   净空 = 层高 − 地板高 −（相对标高 + 架高），`trayWidth` 当架高用（方案示意口径）。
4. **馈线窗接回路由。** 修了一个从第 3 步就存在的缺口：`buildTrays` 一直传 `feeder: null`，
   主干总从房间右上角兜底。现在 `feederPointOf(doc)` 取当前层第一个 feeder-window，没有才回落。
5. **「不接线」声明走 UI 态。** `ui.v3.skipTrayRows: string[]`，不进文档/导出/撤销栈，
   与第 4 步 `noCabinets` 同一先例。

---

## 三、行为变化

- 正式入口放出第 1~5 步（`STEP_UNLOCKED` 4 → 5），e2e 数量断言 4 → 5；
- 有馈线窗的方案，主干改从窗起走（原按右上角）——这是 SVG  layout 可见的变化；
- 走线架自动项也带分层规格（elevation 从 `rules.trayElevation` 取），改规则会联动；
- 第 5 步卡显示走线段数/长度、单层多层切换、行带接线勾选、净空与自检。

---

## 四、门禁（最终一手）

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx oxlint src/tools/room_layout` | ✅ 0 warnings / 0 errors（173 文件） |
| `npx eslint src/tools/room_layout --max-warnings=0` | ✅ |
| `npx vitest run src/tools/room_layout` | ✅ 39 文件 / **360** 例（第 5 步开工前 333） |
| `npm run test:unit`（全仓） | ✅ 160 文件 / **1668** 例 |
| `npm run build-only` | ✅ 6.47s |
| `npx playwright test e2e/room-layout.spec.ts` | ✅ **6 passed**（新增第 5 步用例） |

`maxLines` allowlist 仍为空。踩过的坑：一次把 `.tmp/fmt-*.spec.ts` 格式对比副本留在工作区，
被全仓 vitest 扫到导致两个 suite resolve 失败；清掉后全绿（1668 例本身一直全过）。

---

## 五、遗留（留给第 6~8 步）

> 2026-11-30 同日补了**规范对齐补丁**（宽度≠高度、分层间距、光纤分槽、尾纤槽规格），
> 详见 [补丁完成记录](2026-11-30-tray-standards-patch.md) 与 [调研](2026-11-30-tray-standards-research.md)。

1. `fillRatio`、`groundBar` 只落字段、不校核，等第 7 步线缆读；
2. `servedRowIds`（列头柜服务哪些行带）仍需手工填；
3. 竖井只有二维连通字段，不做洞口/剖面；
4. 单层多层切换只按 `tier=0/1` 两档（方案首版 1~2 层），更多层要等第 6 步一起扩；
5. 第 6 步（其他配套）完全未开工，`STEP_UNLOCKED = 5` 是当前上限；
6. 属性面板只做单选编辑，按 tier 批量设 medium 未做。
