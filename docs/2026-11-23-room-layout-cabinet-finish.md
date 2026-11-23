# 2026-11-23 · 工具 28 第 4 步 P2：机柜完成判据

> 上游：[第 4 步「机柜」方案](../plan/2026-11-23-tool28-step4-cabinets-plan.md) §3.3、§4 批次 P2
> 分支：`feat/tool28-interactive`
> 范围：只落 `finishCabinetStep` 与单测；步骤卡与解锁留到 P3。

---

## 一、判据与实现口径

`model/finish.ts#finishCabinetStep(doc, scene?)`：

| # | 判据 | 级别 | 实现口径 |
|---|---|---|---|
| 1 | 无机柜 | warning `cab-none` | 机柜数为 0（可勾「本机房无机柜」跳过，勾选态属 P3） |
| 2 | 目标未达 | warning `cab-below-target` | `metrics.targetCabinets > 机柜数`，文案带差额 |
| 3 | 行带越出房间 | blocker `cab-row-outside-<rowId>` | `orientedRectInsidePolygon(rowRect(row), row.angle, outline, 原点)`，与校核 `inside` 同口径（带角度整块算） |
| 4 | 机柜挂的行带已不存在 | blocker `cab-row-missing-<itemId>` | 只查**文档里的手工柜**：`rowId` 不在当前 `scene.rows` 里就报 |
| 5 | 列头柜没绑定服务列 | warning `cab-column-head-unbound` | 文档里 `kind='power' && props.family='column-head' && servedRowIds 为空` |
| 6 | 机柜之间重叠 | blocker `cab-overlap-<a>-<b>` | 只用机柜两两做 `polygonsOverlap`（配套重叠归第 3 步与校核面板） |

### 实现上的三个取舍

1. **第 4 条为什么查文档而不是 scene**：`placeCabinets` 落 scene 时，能归到行带的柜会把 `rowId` 改写成
   真实行带 id，归不到的不带 `rowId`——也就是说 **scene 里的 `rowId` 恒有效**，查 scene 永远不触发。
   真正的失效场景来自文档：固化下来的手工柜留着旧自动行带的 id，房间一改、自动行带重新生成，id 就悬空了。
   所以这条查 `doc.items`，用 `scene.rows` 的 id 集合判有效。
2. **第 6 条只算机柜×机柜**：方案原写「复用 `overlap` 里既不与配套重叠的机柜部分」，落地改为只算机柜之间——
   机柜压配套/柱的问题归第 3 步与校核面板，第 4 步的自检不该替别的步骤判。
3. **和第 3 步重复提示是有意的**：第 3 步自检说「列头柜还没指定服务哪些机柜列」，第 4 步说「还没绑定服务列」。
   每个步骤卡只显示自己的自检，用户不会同时看到两处；等 P4 做了自动归属，第 4 步这条会自然消失。

---

## 二、接线

`model/steps.ts` 的 `cabinets` 步骤补上 `finish: finishCabinetStep`（`ready` 与 `stages` 不变）。
现在 `finish` 六个步骤里已有四个（room / floor / support / cabinets）。

注意：**判据目前还没有 UI 入口**——第 4 步没解锁、没有步骤卡，`finishCabinetStep` 只被单测和
`stepSpec('cabinets').finish` 调用。P3 落 `CabinetPanel` 时才会上屏。

---

## 三、测试

`__tests__/cabinetStep.spec.ts`，9 例：

1. 默认文档：目标 22/22 达成 → 无 blocker、无 warning；
2. 无机柜 → `cab-none`；
3. 目标 400 台未达 → `cab-below-target`，文案含差额；
4. 行带放到房间外 → `cab-row-outside-row-outside`；
5. 手工柜 `rowId` 指向不存在的行带 → `cab-row-missing-cab-a`；
6. 两台机柜同位置 → `cab-overlap-cab-a-cab-b`；
7. 列头柜未绑定 → 有 `cab-column-head-unbound`；补上 `servedRowIds` 后不再提示（正反两侧）；
8. 不带 scene 只按文档判：不查行带/重叠，也不抛错；
9. `stepSpec('cabinets').finish` 确实挂上了这条判据（防接线漏掉）。

---

## 四、门禁

| 门禁 | 结果 |
|---|---|
| `npm run type-check` | ✅ |
| `npx oxlint src/tools/room_layout` | ✅ 0 warnings / 0 errors（162 文件） |
| `npx eslint src/tools/room_layout --max-warnings=0` | ✅ |
| `npx vitest run src/tools/room_layout` | ✅ 34 文件 / **319** 例（基线 310，新增 9） |
| `npm run test:unit`（全仓） | ✅ 155 文件 / **1627** 例 |
| `npm run build-only` | ✅ 5.55s |
| `npx playwright test e2e/room-layout.spec.ts --workers=1 --retries=1` | ✅ 4 passed |

`finish.ts` 现 400 行（限 500）；`maxLines` allowlist 仍为空。

---

## 五、遗留

1. **「本机房无机柜」的跳过态还没有落**：判据里已经留了口子（机柜数为 0 只报一条 warning），
   但勾选状态要等 P3 的步骤卡，届时按方案进 `ui.v3` 的 `noCabinets`，不进导出。
2. **列头柜自动归属未做**：现在只报「没绑定」，P4 会按「手工 → `servedRowIds` 命中 → 几何最近」回填，
   回填后这条 warning 自然消失。
3. **判据无 UI**：P3 上 `CabinetPanel` 的「本步自检」区，接法照 `SupportPanel` 的 `supportFinish`。
4. 第 4 条 blocker 在「房间改小、自动行带消失」时可能出现一批同时报错（每个柜一条），
   P3 上屏前建议在卡片里按行带聚合展示，避免一次刷十几条。
