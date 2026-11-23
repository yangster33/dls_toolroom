# 2026-11-23 · 工具 28 第 4 步 P3：步骤外壳（卡片 / 解锁 / 参数搬家）

> 上游：[第 4 步「机柜」方案](../plan/2026-11-23-tool28-step4-cabinets-plan.md) §3.4、§4 批次 P3
> 分支：`feat/tool28-interactive`
> 范围：第 4 步上屏——步骤卡 + 操作卡合并 + 解锁 + 目标参数搬家 + e2e；属性编辑与归属推导留 P4。

---

## 一、改了什么

| 文件 | 改动 |
|---|---|
| `page/steps/cabinets/useCabinetStep.ts`（新） | 行带摘要、机柜清单（搜索 + 前 200 台）、目标读数、跳过态、本步自检（过滤跳过时的两条提醒） |
| `page/views/CabinetPanel.vue`（新） | 第 4 步卡：楼层页签、目标机柜数 + 预留扩容、行带列表、机柜清单（搜索/选中）、跳过勾选、本步自检 |
| `page/views/ActionPanel.vue` | 分支从 `stage` 改为 `activeStep`；`rows` 与 `cabinets` 两个分支合成一张卡：自动布列 / 加行带 / 放机柜 / 固定选中 / 固化本步 / 清空手工项 |
| `page/composables/useLayoutWorkflow.ts` | 生成、固化、清空改为**按步骤**（第 4 步 = rows + cabinets）：`stepStages()` / `stepTargetStage()`；`nextActionLabel` 也按步骤算 |
| `page/session.ts` | `STEP_UNLOCKED = 4`；**`stage` 改为从上次步骤推导**（原来恒 `'room'`，刷新后第 3/4 步的「生成本步」会消失） |
| `page/context.ts` + `RoomLayoutPage.vue` | 注入并挂载 `cabinets` API 与 `CabinetPanel`（左栏，`SupportPanel` 之后） |
| `page/views/StrategyPanel.vue` | 删掉「机柜」目标与「预留扩容」两行（搬到第 4 步卡），标题改「配套目标」并加一行提示 |
| `useRoomLayoutDoc.ts` | `ui.v3` 增加 `noCabinets`（跳过态）；`setNoCabinets()` 只写 UI 键，不进文档、不进撤销栈 |
| `styles/room-layout-panels.css` | 新增第 4 步的列表/行/勾选样式（约 40 行） |
| `e2e/room-layout.spec.ts` | 步骤数 3→4 并修正标题笔误；新增「机柜：第 4 步卡片、目标参数、跳过态与搜索」 |
| `__tests__/dom/cabinetPanel.spec.ts`（新） | 3 例：卡片与清单、目标参数写回文档、跳过态收起提醒并写 `ui.v3` |

---

## 二、顺手修掉的一个既有 bug

`page/session.ts` 里 `stage` 原本恒为 `'room'`，只有点步骤轨（`goStep`）或切工具才改。后果：

- 刷新后停在第 3 步，「生成本步」按钮不出现（`ActionPanel` 用 `stage !== 'room'` 控制）；
- 第 4 步同理，而且「生成下一步」的标签会按 `room` 算成「生成配套」。

现在 `stage` 从 `readStoredStep()` 推导（`stageOfStep(activeStep)`）。这是 P3 上屏后才暴露的：第 4 步不刷新就没这个路径。

另外一个「按阶段」→「按步骤」的连带修正：第 4 步里选「加行带」会把 `stage` 切到 `rows`，
旧实现下「生成本步」只会生成到行带、固化也只固化行带。现在生成/固化/清空都由 `STEP_SPECS.stages` 决定，
`place-row` 不会再把这一步切成半个。

---

## 三、口径

1. **跳过态**（§8 #7）落在 `ui.v3.noCabinets`，不写文档、不进导出、不进撤销栈；勾选后自检里
   `cab-none` / `cab-below-target` 两条收起，其余判据照常。
2. **机柜清单只渲染前 200 台**（§8 #9），超出时提示「用搜索缩小范围」，不静默截断。
3. **目标参数只有一个入口**：`StrategyPanel` 删掉机柜数与预留比例，改由第 4 步卡写 `doc.goals`；
   字段本身不变，`targetCabinetCount()` 与导出照旧。
4. **解锁**只改 `STEP_UNLOCKED` 一个常量；`?allSteps=1` 开发预览不受影响。

---

## 四、门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx oxlint src/tools/room_layout` | ✅ 0 warnings / 0 errors（165 文件） |
| `npx eslint src/tools/room_layout --max-warnings=0` | ✅ |
| `npx vitest run src/tools/room_layout` | ✅ 35 文件 / **322** 例（基线 319，新增 3） |
| `npm run test:unit`（全仓） | ✅ 156 文件 / **1630** 例 |
| `npm run build-only` | ✅ 5.81s |
| `npx playwright test e2e/room-layout.spec.ts --workers=1 --retries=1` | ✅ **5 passed**（含新增第 4 步用例） |

`maxLines`：`CabinetPanel.vue` 158 行、`useCabinetStep.ts` 130 行、`room-layout-panels.css` 457 有效行，
均 ≤ 500；allowlist 仍为空。

---

## 五、P3 没做的（P4/P5 接力）

1. **属性编辑**：柜型 / U 高 / 朝向 / 所属列头柜只读展示，下拉要 P4；
2. **列头柜自动归属**：`servedByColumnHeadId` 的空写与三级推导在 P4，届时 `cab-column-head-unbound` 会消失；
3. **整排选中**（`Alt+单击`）与行带排深的编辑入口在 P4；
4. **机柜清单按行带聚合**（P2 记录里提的「一批 blocker 刷屏」）——现在仍是逐条列，P4 落属性面板时一起做；
5. **`rotation` 与 `facing` 的换算规则**仍未定，P4 必须先拍（否则冷热通道方向会读反）。

---

## 六、观察

- 第 4 步卡在「刚进步骤、还没点生成」时是空的（`through = 1`，场景里没有自动项），
  卡片会提示「还没有行带」；点「生成本步」后一次性出现行带 + 机柜。这与第 3 步的手感一致，未额外做「自动预览」。
- 正式入口里 `StrategyPanel` 本来就整体隐藏（`showDownstream` 只在 `?allSteps=1` 为真），
  所以「参数搬家」的真实收益在开发预览与后续第 5~8 步的参数归位，而不是正式入口的可见性。
