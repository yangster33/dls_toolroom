# 2026-11-23 · 工具 28 第 4 步「机柜」完成记录（P0–P5）

> 方案：[第 4 步「机柜」方案](../plan/2026-11-23-tool28-step4-cabinets-plan.md)（2026-11-23 拍板，全部默认口径）
> 分支：`feat/tool28-interactive`
> 结论：**第 4 步完成并进入正式入口**；第 5 步（走线架）尚未上屏。

---

## 一、批次与提交

| 批次 | 内容 | 提交 | 记录 |
|---|---|---|---|
| **P0** | 阶段顺序对齐 `compute()` + UI 键 `ui.v2 → ui.v3`（存 stage key） | `cc6d64e` / 文档 `9230521` | [stage-order](2026-11-23-room-layout-stage-order.md) |
| **P1** | `CabinetProps`、`RowItem.depth`、读时默认与归一化 | `2073508` / 文档 `71b761b` | [cabinet-model](2026-11-23-room-layout-cabinet-model.md) |
| **P2** | `finishCabinetStep` 六条判据 | `0ab9db8` / 文档 `5ab6847` | [cabinet-finish](2026-11-23-room-layout-cabinet-finish.md) |
| **P3** | 步骤卡、操作卡合并、解锁第 4 步、目标参数搬家 | `1a705cc` / 文档 `975a1eb` | [step-shell](2026-11-23-room-layout-cabinet-step-shell.md) |
| **P4** | 属性编辑、列头柜归属、整排选中、清单分组 | `2d2963e` / 文档 `f1ec363` | [p4](2026-11-23-room-layout-cabinet-p4.md) |
| **P5** | e2e 补 P4 覆盖、本文汇总、主干计划回填 | 本提交 | 本文 |

---

## 二、最终形态

### 数据

- `EquipmentItem.cabinetProps?: CabinetProps`：柜型 / U 高 / 朝向 / 朝向角度 / 所属列头柜；
  功率、发热、重量仍在 `props`（校核与清单已按它读）。
- `RowItem.depth?: number`：行带排深可覆盖全局柜深，自动机柜跟着行带排深。
- 默认值在 `model/cabinetSpec.ts` **读时**补，归一化只写用户显式填过的字段。
- `schema` 仍是 3，旧 JSON / 旧 localStorage 不废；UI 键升 `ui.v3`（`{ mode, throughStage, noCabinets }`）。

### 页面

- 正式入口放出第 1~4 步（`STEP_UNLOCKED = 4`）；
- 第 4 步卡：楼层页签、目标机柜数 + 预留扩容、行带列表（可点选整排）、机柜清单（按行带分组、
  搜索、前 200 台）、选中机柜属性块、跳过勾选、本步自检；
- 操作卡：自动布列 / 加行带 / 放机柜 / 固定选中 / 固化本步 / 清空手工项；
- 生成、固化、清空都**按步骤**（第 4 步 = rows + cabinets）。

### 用户能走通的流程

1. 进第 4 步 → 点「生成本步」→ 行带与机柜进场景，自检报「目标 N 台，当前 M 台」；
2. 点行带标题或画布双击机柜 → 整排选中，多选卡可批量对齐/旋转/删除；
3. 选一台柜 → 改柜型 / U 高 / 朝向 / 列头柜（自动柜第一次改属性会被固定成手工项）；
4. 有列头柜时点「自动归属列头柜」→ 按「手工 → `servedRowIds` 命中 → 几何最近」补归属；
5. 全部满足后可继续到第 5 步（尚未上屏，`STEP_UNLOCKED` 仍为 4）。

---

## 三、相对第 3 步之后的行为变化

| 变化 | 影响 |
|---|---|
| `STAGE_ORDER` 对齐 `compute()` | 第 3 步的「生成下一步」从「生成走线架」变成「生成机柜」；第 2 步从「生成机柜列」变成「生成配套」 |
| `through` 改存 stage key（`ui.v3`） | 老 `ui.v2` 的数字按「不丢已生成内容」的超集口径迁移（1→1、2→3、3→4、4→4、5→5、6→6） |
| `stage` 从上次步骤推导 | 修掉「刷新后第 3/4 步的『生成本步』消失」 |
| 生成/固化/清空按步骤 | 第 4 步里选「加行带」不再把这一步切成半个 |
| 机柜数与预留扩容搬到第 4 步卡 | `StrategyPanel` 只剩配套目标；`doc.goals` 字段不变 |
| 第 3 步生成后不再带出机柜 | 机柜要等第 4 步「生成本步」；e2e 相应改写 |
| 自动机柜高度取行带排深 | 槽位与柜体同深，碰撞判定不漏 |

---

## 四、门禁（最终一手）

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx oxlint src/tools/room_layout` | ✅ 0 warnings / 0 errors（167 文件） |
| `npx eslint src/tools/room_layout --max-warnings=0` | ✅ |
| `npx vitest run src/tools/room_layout` | ✅ 36 文件 / **333** 例（第 4 步开始前 285 例） |
| `npm run test:unit`（全仓） | ✅ 157 文件 / **1641** 例 |
| `npm run build-only` | ✅ |
| `npx playwright test e2e/room-layout.spec.ts` | ✅ **5 passed**（步骤数断言已从 3 改 4） |

`maxLines` allowlist 仍为空；新增文件最大的是 `CabinetPanel.vue`（约 250 行）与 `useCabinetStep.ts`（约 250 行）。

---

## 五、遗留（留给第 5~8 步）

1. **重叠自动推挤 / 通道带 / 编号模板**：仍需「一等通道对象」与对象级推挤，属于第 5 步之后的事。
2. **`servedRowIds` 仍要人工填**：第 4 步只做「机柜 → 列头柜」，列头柜「服务哪些行带」在第 3 步卡里；
   没填时第 4 步自检会提示 `cab-column-head-unbound`。
3. **批量改柜型**：整排选中后多选卡还不支持按字段批量下发（只有尺寸多值）。
4. **清单无虚拟滚动**：分组 + 200 台上限够用；上千台机房等真需求。
5. **第 5 步未解锁**：`STEP_UNLOCKED = 4` 是当前上限；第 5 步上屏时需要同时放 `TrayItem` 的
   `tier/medium/elevation/riser` 等字段，方案文档还没写（见主干计划 §9.9.2）。
6. **没有做「完成本步 → 解锁下一步」的按钮**：解锁仍是常量，第一次点击式解锁要等 5~8 步都有 `finish`。
