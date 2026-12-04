# 2026-11-23 · 工具 28 第 4 步 P1：机柜属性与行带排深（数据模型）

> 上游：[第 4 步「机柜」方案](../plan/2026-11-23-tool28-step4-cabinets-plan.md) §3.2、§4 批次 P1
> 分支：`feat/tool28-interactive`
> 范围：只加数据模型与归一化，不改 UI；属性面板、列头柜归属推导留到 P4。

---

## 一、做了什么

| 文件 | 改动 |
|---|---|
| `model/types.ts` | 新增 `CabinetType` / `CabinetFacing` / `CabinetProps`；`RowItem.depth?`；`EquipmentItem.cabinetProps?`；`SceneEquipment.cabinetProps?`；顺手改正 `props` 的注释（原写「机柜不使用」，实际机柜已经在用） |
| `model/cabinetSpec.ts`（新） | 读时默认值：`CABINET_DEFAULT_TYPE/U/FACING`、`CABINET_FACING_ANGLE`、`CABINET_TYPE_LABELS`、`CABINET_FACING_LABELS`、`cabinetSpecOf()`、`rowDepthOf()` |
| `model/doc/items.ts` | 行带 `depth` 落库前校验（<100 或非数字丢弃）；`cabinetProps` 归一化（只保留用户显式填过的字段、越界夹取、非机柜一律丢弃） |
| `engine/rows.ts` | 手工行带 `depth: rowDepthOf(item, doc.rules.cabinetD)` |
| `engine/cabinets.ts` | 自动机柜高度取**行带排深**（原来固定 `rules.cabinetD`）；手工机柜把 `cabinetProps` 透传进 scene |
| `__tests__/rowDepth.spec.ts`（新） | 9 例：排深回落/覆盖/自动柜同深/归一化丢弃非法值；`cabinetSpecOf` 默认与角度；`cabinetProps` 归一化与 scene 透传 |

---

## 二、对方案的一处修订（重要）

方案 §3.2 原本把 `powerKw` / `heatKw` 放进新的 `CabinetProps`，并按「机柜不复用 `props`」来切分。
实施时发现**机柜已经在用 `props`**，且已被校核与清单依赖：

- `engine/checks/cooling.ts:10-12`：冷量配比与功率密度直接读 `item.props?.powerKw` / `heatKw`；
- `model/support.ts:215-217`、`:376-390`：设备清单与规格摘要按 `props` 取值（机柜走 `isCabinet` 分支）；
- `model/doc/items.ts:59-62`：上一批「机柜属性穿透」就是为这件事把 `props` 保留在机柜上；
- `__tests__/benchmarkParity.spec.ts`、`multiSelect.spec.ts`、`formatBrush.spec.ts` 都有按 `props.powerKw` 断言的用例。

所以按原方案搬会**分裂同一事实**（两处功率字段）并打断现有校核。最终切分改为：

| 字段 | 落在哪 | 理由 |
|---|---|---|
| 功率 `powerKw`、发热 `heatKw`、重量 `weightKg`、安装方式 `mount`、容量等 | **保持 `props`（`SupportProps`）** | 机柜与配套共用，校核/清单已有消费方 |
| 柜型 `cabinetType`、U 高 `uHeight`、朝向 `facing`/`facingAngle`、所属列头柜 `servedByColumnHeadId` | **新开 `cabinetProps`（`CabinetProps`）** | 只有机柜才有，放 `props` 会让配套类型说谎 |

结论：**「新开一独立字段」的决议仍然成立，只是切分口径从「按对象」改成「按语义」**。
方案 §3.2 / §8 #1 已同步改写。

---

## 三、口径

1. **读时补默认，不写回文档**：`cabinetProps` 缺字段就用 `cabinetSpecOf()` 的默认值（`server` / 42U / 朝南）；
   归一化只把用户**显式填过**的字段写回 `doc`，避免每个机柜都被写胖、diff 全是噪声。
2. **越界夹取**：`uHeight` 夹到 1~60；`facingAngle` 归一化到 0~359；`facing` 非法值回落 `s`；
   `cabinetType` 非法值回落 `server`。
3. **非机柜丢弃**：`kind !== 'cabinet'` 的图元即使带了 `cabinetProps` 也会被丢掉（归一化测试锁住）。
4. **排深优先级**：`RowItem.depth`（≥100）> `rules.cabinetD`；`RowItem.depth` 非法视为未填。
5. **槽位与柜体同深**：自动机柜高度取行带排深，保证槽位碰撞判定（按 `slot.polygon`）不会漏。

---

## 四、门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx oxlint src/tools/room_layout` | ✅ 0 warnings / 0 errors（161 文件） |
| `npx eslint src/tools/room_layout --max-warnings=0` | ✅ |
| `npx vitest run src/tools/room_layout` | ✅ 33 文件 / **310** 例（基线 301，新增 9） |
| `npm run test:unit`（全仓） | ✅ 154 文件 / **1618** 例 |
| `npm run build-only` | ✅ 5.46s（复跑 5.91s） |
| `npx playwright test e2e/room-layout.spec.ts --workers=1 --retries=1` | ✅ 4 passed |

`maxLines` 守卫：`cabinetSpec.ts` 92 行、`rowDepth.spec.ts` 归测试目录，均在限内，allowlist 仍为空。

---

## 五、遗留与下一步

1. **`rotation` 与 `facing` 的关系未定**：`EquipmentItem.rotation` 是几何旋转（斜向行带时等于行带角度），
   `facing` 是「正面朝哪」。90°/270° 的机柜两者会指向不同方向。P4 属性面板落地前必须定一条换算规则，
   否则冷热通道/走线架分支读朝向会读反。建议：`facing` 为唯一语义真相，`rotation` 只由行带角度决定，
   两者不一致时以 `facing` 覆盖并在 UI 提示。
2. **属性面板未接**：`cabinetProps` 目前只能通过 JSON 导入写进去；P4 才做下拉与联动。
3. **导出未读**：SVG/PNG、设备清单、图例都还没用 `cabinetProps`（P5 或第 8 步处理）。
4. **列头柜归属**：`servedByColumnHeadId` 只是字段，自动推导（手工 → `servedRowIds` 命中 → 几何最近）
   属 P4，届时会写进 `finishCabinetStep` 的 warning 判定。
5. **行带排深没有 UI 入口**：P4 在行带属性面板加「排深」，在此之前只有导入 JSON 能改。
