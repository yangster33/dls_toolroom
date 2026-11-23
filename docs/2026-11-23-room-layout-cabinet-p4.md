# 2026-11-23 · 工具 28 第 4 步 P4：属性编辑、列头柜归属、整排选中

> 上游：[第 4 步「机柜」方案](../plan/2026-11-23-tool28-step4-cabinets-plan.md) §3.6、§4 批次 P4
> 分支：`feat/tool28-interactive`
> 范围：机柜属性面板、列头柜归属推导、整排选中、清单按行带聚合；不碰第 5/6 步。

---

## 一、改了什么

| 文件 | 改动 |
|---|---|
| `model/cabinetBinding.ts`（新） | 归属推导 `resolveColumnHeadId`（三级优先）+ 批量回填 `bindCabinetsToColumnHeads` + `columnHeadsOf` / `isColumnHead` |
| `model/cabinetSpec.ts` | 新增 `facingParallelToRow`（朝向是否与行带平行）与 `clampUHeight` |
| `page/steps/cabinets/useCabinetStep.ts` | 按行带分组（含「未归行」组）、选中机柜与其规格、柜型/U 高/朝向/所属列头柜四个写命令、`autoBindColumnHeads`、朝向校验提示 |
| `page/views/CabinetPanel.vue` | 行带可点选整排、机柜清单按行带分组、选中机柜属性块（柜型/U 高/朝向/列头柜）、「自动归属列头柜」按钮、朝向平行提示 |
| `page/composables/useLayoutSelection.ts` | 新增 `onSelectRow(id)`：入参可以是机柜或行带，展开成整排多选 |
| `canvas/composables/useCanvasPointer.ts` + `canvas/types.ts` | 双击机柜 → `select-row`（只在非房间阶段，避免抢走房间阶段「双击边插顶点」） |
| `page/views/CanvasStage.vue` | 接 `select-row` |
| `styles/room-layout-panels.css` | 行带分组标题样式 |
| `__tests__/cabinetBinding.spec.ts`（新） | 8 例：三级优先、手工失效回落、几何兜底、批量回填只补空、无列头柜不动 |
| `__tests__/dom/cabinetPanel.spec.ts` | +3 例：属性写回文档、自动归属只补手工柜、行带标题整排选中 |

---

## 二、三处实现口径

1. **整排选中不能用 `Alt+单击`**：`Alt` 在本工具里已被「临时关吸附」占用（`RoomCanvas.snapAt`、
   指针吸附处处都在读 `altKey`），方案 §8 #10 的原始手势与既有快捷键冲突。改为两个不改键位的入口：
   - 画布**双击**机柜（只在非房间阶段生效）；
   - 卡片里点**行带标题**或行带分组头。
   两者都走同一个 `onSelectRow`，点中的那台作为主选中。
2. **归属推导只补「没填」的机柜，且只对文档里的手工柜生效**：自动柜是 `compute()` 的产物、不在文档里，
   写进去也没有意义。所以按钮在「全是自动柜」时会提示「先固化本步，再自动归属」——
   比默默返回「没有需要归属的机柜」更可解释。有手工归属的机柜一律不覆盖。
3. **朝向与行带平行的提示不改数据**：`facing` 是语义真相、`rotation` 由行带角度决定；
   两者出现「正面平行于行带」这种物理上不合理的情况时，只在属性块下面给一行提示。

   > 这一条也是 P1 记录遗留的「`rotation` 与 `facing` 换算规则」的落地方式：
   > **不引入换算，`facing` 独立表达正面朝向，几何旋转继续由行带角度决定；不一致只提示、不自动改**。
   > 冷热通道真正要用到朝向时（第 8 步标注），再按 `facing` 读，读到的就是用户在面板里选的那个方向。

---

## 三、门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx oxlint src/tools/room_layout` | ✅ 0 warnings / 0 errors（167 文件） |
| `npx eslint src/tools/room_layout --max-warnings=0` | ✅ |
| `npx vitest run src/tools/room_layout` | ✅ 36 文件 / **333** 例（基线 322，新增 11） |
| `npm run test:unit`（全仓） | ✅ 157 文件 / **1641** 例 |
| `npm run build-only` | ✅ 6.67s |
| `npx playwright test e2e/room-layout.spec.ts --workers=1 --retries=1` | ✅ 5 passed |

`maxLines`：`useCabinetStep.ts` 约 250 行、`CabinetPanel.vue` 约 250 行、`panels.css` 约 490 有效行，
均 ≤ 500；allowlist 仍为空。

---

## 四、遗留与下一步

1. **机柜清单没有虚拟滚动**：分组 + 200 台上限够用；上千台机房要等真需求再上虚拟列表。
2. **`servedRowIds` 仍要人工填**：本批只做「机柜 → 列头柜」的推导；第 3 步列头柜卡里的
   「服务哪些行带」还得手工勾（或由后续按几何回填），所以 `cab-column-head-unbound` 提醒在
   用户没填之前仍会出现在第 4 步自检里。
3. **整排选中没有「按行带批量改属性」**：多选卡目前只有对齐/旋转/删除/尺寸，批量改柜型要等
   P5 或第 8 步的需要。
4. **第 4 步没做「完成本步 → 解锁第 5 步」**：`STEP_UNLOCKED` 仍是 4，第 5 步尚未上屏（属第 5 步的批次）。
