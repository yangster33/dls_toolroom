# 2026-11-23 · 工具 28 第 4 步 P0：阶段顺序对齐 + UI 键迁移

> 上游：[第 4 步「机柜」方案](../plan/2026-11-23-tool28-step4-cabinets-plan.md) §3.5、§4 批次 P0
> 分支：`feat/tool28-interactive`
> 范围：只修「顺序账」，不动 UI 与交互；第 4 步的步骤卡 / 完成判据 / 解锁留到 P1~P3。

---

## 一、修的是什么

第 3 步把「配套」提到「机柜列 / 机柜」之前时，只改了引擎：

- `engine/compute()` 已是 `room → floor → support → rows → cabinets → trays → cables`；
- 但 `model/stage.ts` 的 `STAGE_ORDER` 仍是旧序 `room → rows → cabinets → support → trays → cables`，
  `page/labels.ts` 的 `NEXT_STAGE` 也跟着旧序。

后果（都是一手可复现的）：

| 表现 | 原因 |
|---|---|
| 第 3 步（配套）的「生成下一步」写着**生成走线架** | `NEXT_STAGE.support = trays`（旧序里 support 在 cabinets 之后） |
| 第 2 步（地板）的按钮写着**生成机柜列** | `NEXT_STAGE.room = rows`，而下一步其实是配套 |
| 第 3 步点「生成本步」把 `through` 推到 4，等于连行带/机柜一起「生成」了 | `generatedThrough('support')` 按旧序 = 4 |
| 手动模式的 `through` 含义与引擎构建顺序不一致 | `mergeScenes()` 的 5 个判定都 `through > stageIndex(阶段)` |

---

## 二、改了什么

| 文件 | 改动 |
|---|---|
| `model/stage.ts` | `STAGE_ORDER` 改为 `room → support → rows → cabinets → trays → cables`；新增 `LEGACY_STAGE_ORDER_V2`（只给迁移用）、`isStageKey`、`migrateThroughFromV2`；`generatedThrough` / `stageAtThrough` / `isSceneThrough` 不变 |
| `page/labels.ts` | 删除与 `STAGE_ORDER` 重复的 `STAGE_SEQUENCE`；`NEXT_STAGE` 改为按**用户步骤**推进：`room → support`、`support → cabinets`、`rows → cabinets`、`cabinets → trays`、`trays → cables`、`cables → cables` |
| `page/composables/useLayoutWorkflow.ts` | `generatedStageLabel` 改用 `stageAtThrough(through)`，不再自己维护一份顺序数组 |
| `engine/view.ts` | 把误导性的 `roomsGenerated` 改名为 `rowsGenerated`（它守的是行带自动项），5 个 `through > stageIndex(...)` 判定本身不变 |
| `useRoomLayoutDoc.ts` | UI 键 `dls.room_layout.ui.v2` → `ui.v3`；v3 存 `{ mode, throughStage }`；读到 v2 的数字按旧序迁移一次并立刻改存 v3；解析/迁移失败一律回落 `{ mode:'manual', through:1 }` |
| `page/views/RoomHeader.vue` | 手动模式空状态文案「生成机柜列」→「生成配套」 |
| `__tests__/stageOrder.spec.ts`（新） | 16 例：顺序与 `compute()` 同源、`through` 换算互逆、`NEXT_STAGE` 链、迁移映射、v2→v3 落盘、坏 JSON 回落、v3 优先 |
| `__tests__/interactiveLayout.spec.ts` | 「手动生成只显示已生成到阶段的自动项」改成用 `generatedThrough(...)` 表达，并补「生成到 support 时只有配套、没有行带/机柜」一档 |
| `__tests__/editingUx.spec.ts` | 清理键补 `ui.v3` |
| `e2e/room-layout.spec.ts` | 第 3 步用例改为：不再断言旧的「机柜已在场景里」，改为先断言「生成走线架」按钮不存在，再点「生成机柜」后出现「N 台机柜不计入本步清单」 |

### 2.1 `support` 的下一步为什么是「机柜」而不是「机柜列」

方案 §3.5 初稿写的是 `support → rows`。实施时改成 `support → cabinets`：

- `rows` 是**内部阶段**（八步计划 §2.1：「`rows` 保留为内部阶段，不再出现在步骤轨上」），
  按钮上出现「生成机柜列」会让用户去找一个不存在的步骤；
- 用户看到的顺序是第 3 步 → 第 4 步「机柜」，`generateTo('cabinets')` 天然包含行带，
  等价于「把下一步要的东西一次生成好」；
- `NEXT_STAGE.rows` 仍保留映射到 `cabinets`，防止 `?allSteps=1` 开发预览时走到 `rows` 阶段没有下一步。

### 2.2 迁移规则：「不丢已生成内容」

v2 的 `through` 是数字，按旧序计数；新序里 `support` 跑到了 `rows` 前面，两者无法一一对应。
采用**超集**口径：旧 `through` 覆盖了哪些阶段，新 `through` 至少覆盖同样这些阶段。

| 旧 through | 旧覆盖 | 新 through | 新覆盖 |
|---:|---|---:|---|
| 1 | room | 1 | room |
| 2 | room + rows | 3 | room + support + rows |
| 3 | room + rows + cabinets | 4 | room + support + rows + cabinets |
| 4 | + support | 4 | 同上（集合相同） |
| 5 | + trays | 5 | + trays |
| 6 | 全部 | 6 | 全部 |

代价：旧值是 2/3 的用户会「顺带」看到配套自动项（因为 support 在新序里排在 rows 之前），
但**不会丢行带/机柜**。反过来按数量平移会丢内容，所以不采用。脏值（非数字、越界、NaN）一律回落 1。

---

## 三、语义变化（都是预期内的）

1. **第 3 步「生成本步」只生成配套**：`through` 从旧序的 4 变成 2。第 3 步的设备清单里不再出现
   「另有 N 台机柜不计入本步清单」——因为机柜这时确实还没生成；点「生成机柜」（下一步）后才出现。
2. **第 2 步的按钮变成「生成配套」**（原来是「生成机柜列」）。
3. **`ui.v2` 不再写入**，只读一次做迁移；迁移后立刻落 `ui.v3`。
4. 第 4 步仍未解锁（`unlockedStep = 3`），e2e 的 `.step-item` 数量断言仍是 3 —— 属 P3 范围。

---

## 四、门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check`（`vue-tsc --build`） | ✅ |
| `npx oxlint src/tools/room_layout` | ✅ 0 warnings / 0 errors（159 文件） |
| `npx eslint src/tools/room_layout --max-warnings=0` | ✅ |
| `npx vitest run src/tools/room_layout` | ✅ 32 文件 / **301** 例（基线 285，新增 16） |
| `npm run test:unit`（全仓） | ✅ 153 文件 / **1609** 例 |
| `npm run build-only` | ✅ 5.99s |
| `npx playwright test e2e/room-layout.spec.ts --workers=1 --retries=1` | ✅ 4 passed |

新增的顺序守卫是**源码扫描**：直接读 `engine/compute.ts`，按 `guard('…')` 首次出现顺序与
`STAGE_ORDER` 比对。以后谁再只改一边，`stageOrder.spec.ts` 会红。

---

## 五、遗留

1. `unlockedStep` 仍是常量 3（P3 解锁第 4 步时要一起改 e2e 的数量断言与用例标题笔误）；
2. `ui.v3` 目前只有 `{ mode, throughStage }`；方案里提到的 `noCabinets`（「本机房无机柜」）
   属 P4，届时同键追加，读取端要容忍缺字段；
3. 顺序守卫只覆盖 `compute()` 的构建顺序；`cards`/`checks` 里的阶段归属（`stageForCheck`）不在守卫范围，
   目前靠 `mergeScenes` 的过滤键与 `steps.ts` 的 `stages` 人工对齐；
4. 第 3 步到第 4 步的「生成下一步」现在一次生成 rows + cabinets；等 P3 落地步骤卡后，
   若要改成「先出机柜列、再出机柜」的两段式，需要同时改 `NEXT_STAGE` 与本记录 §2.1 的结论；
5. **仓库目前不是 prettier-clean**（未改动的 `engine/compute.ts` 也 `prettier --check` 失败，属版本漂移）。
   本批只格式化了自己新增/改写的行，没有顺手全仓 reformat；后续要做统一格式化建议单开一批。
