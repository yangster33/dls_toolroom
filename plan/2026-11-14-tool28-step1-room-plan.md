# 2026-11-14 · 工具 28 · 第 1 步「房间轮廓 + 多层 + 楼梯 + 门窗洞口」实施 Plan

- 分支：`feat/tool28-interactive`
- 上游计划：[`2026-11-14-tool28-seven-step-progressive-plan.md`](./2026-11-14-tool28-seven-step-progressive-plan.md) 第 1 步
- 状态：已实施（回填见 §10）
- 目标：把「一个多边形 `room.outline`」升级成「可多层、带楼梯和门窗点位的房间底图」，并把 `schema` 从 2 升到 3
- 非目标：真实墙体厚度编辑、门扇开启弧、楼板洞布尔、多层剖面、轴网

---

## 0. 结论

可行性没问题，属于**数据加层 + 单层计算口径不变**的中型改造：

1. 计算口径按默认方案收敛：**只有当前层参与 `compute()`**，`rows / cabinets / support / trays / cables` 仍是单层布置；其他层只做轮廓/楼梯/门窗的存储与校验。这样第 2~6 步不用为多层返工。
2. 数据真相按默认方案收敛：**`levels` 是唯一真相，`room.outline` 是 `levels[0].outline` 的别名**，`normalizeDoc` 强制同步；旧 schema 2 文档由 `room.outline` 反向生成 `L1`。
3. 本轮**只做第 1 步自己**：完成判据落成 `finish()` 并在界面上展示，但**不接「完成本步 → 解锁第 2 步」按钮**（与七步计划 §8.2 第 2 条一致）。

## 1. 已确认的默认口径

| 编号 | 决策 | 说明 |
|---|---|---|
| D1 | 仅当前层参与 `compute()` | 其他层不布置机柜/走线/线缆；多层布置留给后续步骤 |
| D2 | `levels` 唯一真相，`room.outline` 为别名 | `normalizeDoc` 里 `room.outline = levels[0].outline`；旧数据由 `room.outline` 生成 `L1` |
| D3 | 不接完成/解锁按钮 | 只落 `finish()` 判据 + 自检展示 |
| D4 | `activeLevelId` 存在 `LayoutDoc` | 计划原定放 `UiState`；但 `compute(doc)` 是单参数纯函数，放文档里可保持签名不变、且随文档持久化，记为可控偏差 |
| D5 | 楼梯/门窗放在 `doc.stairs` / `doc.openings` | 不进 `doc.items`，避免污染阶段归属（`stageOfItem`）和手工项逻辑 |
| D6 | 画布只画当前层 | 不做上下层淡显叠加；跨层楼梯在两端楼层都可见 |
| D7 | 墙厚只存值 + 尺寸线示意 | 不做双线墙、门扇弧、楼板洞布尔 |

---

## 2. 数据契约（schema 3）

### 2.1 新增类型

```ts
type StairDirection = 'up' | 'down' | 'both'
type OpeningKind = 'door' | 'window' | 'feeder-window'

interface Level {
  id: string            // 'L1' / 'L2'
  name: string          // '1F' / '2F'
  elevation: number     // 楼面标高 mm，L1 默认 0
  height: number        // 层高 mm，默认 4000
  outline: Point[]      // 本层轮廓，不含重复闭合点
  wallThickness: number // 墙厚 mm，默认 240
  voids?: Point[][]     // RESERVE：楼板洞，首版空数组
  locked?: true
}

interface StairItem {
  id: string
  kind: 'stair'
  levelId: string
  rect: Rect
  fromLevelId: string
  toLevelId: string
  direction: StairDirection
  width: number         // 楼梯宽度 mm，默认 1200
  label: string
  locked: true
}

interface OpeningItem {
  id: string
  kind: 'opening'
  levelId: string
  openingKind: OpeningKind
  point: Point
  angle: number         // 沿墙方向，度
  width: number         // 洞宽 mm：门 900 / 窗 1200 / 外墙洞 600
  wallEdgeIndex?: number
  label: string
  locked: true
}
```

### 2.2 文档与场景

| 位置 | 变化 |
|---|---|
| `LayoutDoc.schema` | `2` → `3`（`DOC_SCHEMA = 3`） |
| `LayoutDoc.levels` | 必填，至少 1 层；`L1` 由旧 `room.outline` 生成 |
| `LayoutDoc.activeLevelId` | 必填，缺省 `levels[0].id`；用于 `compute()` 取当前层 |
| `LayoutDoc.stairs` / `openings` | 必填数组，默认 `[]` |
| `LayoutDoc.room.outline` | 保留，恒等于 `levels[0].outline`（别名） |
| `LayoutItem`（row/cabinet/support/column/keepout/tray） | 增加 `levelId?: string`，缺省 `levels[0].id` |
| `LayoutScene.levels` | `SceneLevel[]`（含 `area` / `bbox`） |
| `LayoutScene.activeLevelId` | 当前计算层 |
| `LayoutScene.stairs` / `openings` | 全部楼梯/门窗（门窗按当前层计算，楼梯保留全量供画布按层过滤） |
| `LayoutScene.outline / area / bbox` | 语义不变，指**当前层** |

### 2.3 存储

- `STORAGE_KEY` 升为 `dls.room_layout.doc.v3`；
- `loadDoc` 先读 v3，读不到再回退读 `dls.room_layout.doc.v2`（迁移后写回 v3）；
- `normalizeDoc` 接受 `schema === 2` 和 `3`，输出恒为 3；
- 导出 JSON 的 `schema` 字段改为 3。

---

## 3. 迁移与归一化规则

`normalizeDoc` 顺序固定为：

1. `levels` 存在且非空 → 逐层归一化（id 去重、outline 清洗、height/wallThickness 补默认、`voids` 清洗）；
2. `levels` 缺失 → 用 `room.outline` 生成一层 `L1`（旧文档路径）；
3. `room.outline := levels[0].outline`（别名强制同步）；
4. `activeLevelId` 不存在于 `levels` → 回退 `levels[0].id`；
5. `items[].levelId` 缺失或指向不存在的层 → 补 `levels[0].id`；
6. `stairs`：矩形宽高 ≥ 100、方向枚举兜底、`from/to` 保留原值（不存在的层由校验报 issue，不静默改写）；
7. `openings`：`openingKind` 枚举兜底、点/角度/宽度有限性、`levelId` 兜底。

> 注意：`levels` 一旦存在即为真相。手工改轮廓的代码（页面、测试）必须写 `levels[0].outline`，不再直接写 `room.outline`；为此新增 `setLevelOutline(doc, points, levelId?)` 帮助函数。

---

## 4. 引擎改动

### 4.1 `engine/room.ts`

- `buildRoom(doc, levelId?)`：轮廓取当前层；柱/禁布按 `levelId` 过滤；
- 新增 issue：
  - `room-no-opening`（warning）：当前层没有任何门/窗/外墙洞；
  - `opening-off-wall-*`（warning）：门窗点位距最近墙边 > 300 mm；
  - `stair-level-missing-*`（error）：楼梯 `fromLevelId`/`toLevelId` 指向不存在的层；
  - `stair-single-level`（warning）：单层房间却放了楼梯；
  - `stair-same-level-*`（warning）：楼梯两端是同一层。

### 4.2 `engine/compute.ts`

- `compute(doc)` 签名不变；层由 `doc.activeLevelId` 决定；
- 输出 `levels`（含每层 area/bbox）、`activeLevelId`、`stairs`、`openings`；
- 未实现阶段继续返回空数组，不抛异常。

### 4.3 `engine/view.ts`

- `mergeScenes` 输出补齐 `levels / stairs / openings / activeLevelId`（取 draft）；
- 房间校核仍只对当前层做。

### 4.4 `useRoomLayoutDoc.ts`

- `loadDoc` 接受 schema 2/3，并支持 v2 → v3 存储迁移；
- `safeScene` 的兜底场景补齐新字段。

---

## 5. 前端改动

| 位置 | 改动 |
|---|---|
| `RoomLayoutPage.vue` | 楼层卡片（1 层时只给「+ 加层」，≥2 层给楼层页签 + 复制 1F 轮廓）；楼层属性（名称/标高/层高/墙厚）；楼梯/门/窗/外墙洞按钮；楼梯与门窗的选中属性面板；顶点表/边长表改为当前层；`本步自检` 卡片展示 `finish()` 的 blockers/warnings |
| `RoomCanvas.vue` | 新增 `levelId` prop；所有 `doc.room.outline` 改为当前层；渲染 `layer-stairs` / `layer-openings`；`place-stair` 点放；`place-door/window/feeder-window` 点击吸附到最近墙边；楼梯可拖动（复用 item 拖拽管道）；门窗拖动时沿墙投影；标注/网格/比例尺沿用当前层 bbox |
| `CanvasToolbar.vue` | 新增「楼梯 / 门 / 窗 / 外墙洞」四个工具；按 `StepSpec.tools` 过滤 |
| `model/steps.ts` | 第 1 步 `tools` 扩展；`StepSpec.finish` 可选字段，仅房间步骤实现 |
| `StepRail.vue` | 房间步骤 meta 增加「N 层」 |
| `export.ts` | 导出 SVG 增加楼梯与门窗图层（当前层） |

交互约定：

- 楼梯：单击放置默认 2.4 m × 2.4 m 矩形，`from` 为当前层、`to` 为相邻层（只有一层时 `to = from`）；可在属性面板改尺寸/方向/起止层；
- 门窗：单击投影到最近墙边，记录 `wallEdgeIndex`、`point`、`angle`；拖动时重新投影；
- 跨层楼梯：`levelId === 当前层` **或** `from/to` 命中当前层的楼梯都渲染，避免切到 2F 看不到楼梯。

---

## 6. 完成判据（`model/finish.ts`）

```ts
interface FinishIssue { id: string; message: string; elementIds: string[] }
interface FinishResult { blockers: FinishIssue[]; warnings: FinishIssue[] }
```

| 级别 | 规则 |
|---|---|
| blocker | 任一层轮廓 < 3 点 |
| blocker | 任一层轮廓自交 |
| blocker | 楼梯起止层指向不存在的层 |
| warning | 当前层没有门/窗/外墙洞 |
| warning | 门窗不在墙上（距墙 > 300 mm） |
| warning | 单层房间却有楼梯 / 楼梯两端同层 |
| warning | 某层面积 < 1 m²（疑似没画完） |

界面只展示，不阻断，也不解锁下一步（D3）。

---

## 7. 测试与验收

### 7.1 单测（新增 `__tests__/levels.spec.ts`）

1. `createDefaultDoc()` → `schema 3`、1 层 `L1`、`room.outline === levels[0].outline`；
2. 旧 schema 2 文档（只有 `room.outline`）→ 自动生成 `L1`，轮廓一致；
3. 新增 2F 后 `compute()` 按 `activeLevelId` 切换 `scene.area/bbox`；
4. 楼层 id 重复 / 非法 `activeLevelId` / 非法 `levelId` 的兜底；
5. 楼梯指向缺失层 → error issue；单层楼梯 → warning；
6. 门窗投影到墙边 + 不在墙上 → warning；
7. `setLevelOutline` 后 `room.outline` 同步；
8. `finishRoomStep` 的 blockers / warnings。

### 7.2 旧用例

- `interactiveLayout.spec.ts` / `diagonalRouting.spec.ts` 里直接改 `doc.room.outline` 的地方，改为 `setLevelOutline(doc, points)`；
- 其余断言保持不变（默认文档仍是 12×8 m、单层）。

### 7.3 e2e（`e2e/room-layout.spec.ts`）

- 默认仍是「只有第 1 步」；
- 加 2F → 出现两个楼层页签、面积随层切换；
- 放一部楼梯 → `.stair-rect` 出现，切到 2F 仍可见；
- 放一扇门 → `.opening-marker` 出现，且 `本步自检` 不再提示「没有门」；
- 原有画墙/拖顶点/导出 JSON 用例保留。

### 7.4 门禁

```text
vue-tsc --build        # type-check
oxlint . && eslint .   # lint:check
vitest run             # test:unit
vite build             # build-only
```

---

## 8. 文件清单

**新增**

- `src/tools/room_layout/model/levels.ts`（层与楼梯/门窗的纯函数）
- `src/tools/room_layout/model/finish.ts`（完成判据）
- `src/tools/room_layout/__tests__/levels.spec.ts`

**修改**

- `model/types.ts`、`model/doc.ts`、`model/steps.ts`、`model/geom.ts`
- `engine/room.ts`、`engine/compute.ts`、`engine/view.ts`
- `useRoomLayoutDoc.ts`、`export.ts`
- `RoomLayoutPage.vue`、`canvas/RoomCanvas.vue`、`ui/CanvasToolbar.vue`、`ui/StepRail.vue`
- `__tests__/interactiveLayout.spec.ts`、`__tests__/diagonalRouting.spec.ts`、`e2e/room-layout.spec.ts`

---

## 9. 明确不做

- 真实墙厚双线墙、内外墙区分；
- 门扇开启弧、窗台高、洞口标高；
- 楼板洞布尔运算、楼梯详图/踏步/扶手；
- 多层剖面、多层同时布置、上下层对齐校核；
- 轴网/轴号/三道尺寸；
- 第 2~7 步的任何工具与图层。

## 10. 实施回填

### 10.1 实际落地（2026-11-14）

| 层 | 改动 |
|---|---|
| 数据 | `schema: 3`；`LayoutDoc` 新增 `levels / activeLevelId / stairs / openings`，并预留 `axisGrid?`；`LayoutItem` 全部支持 `levelId?`；`SceneLevel / SceneStair / SceneOpening`；`STORAGE_KEY` 升 v3 并回退读 v2、迁移后写回 v3 |
| 迁移 | `normalizeDoc` 以 `levels` 为真相，旧 schema 2 由 `room.outline` 生成 `L1`；楼层 id 去重、`activeLevelId`/`item.levelId` 非法兜底、`voids` 清洗 |
| 引擎 | `buildRoom(doc, levelId?)` 取当前层并只统计本层柱/禁布；新增楼梯端点、单层楼梯、无门窗、门窗离墙 issue；`compute()` 输出 `levels/activeLevelId/stairs/openings`，`mergeScenes` 同步 |
| 判据 | 新增 `model/finish.ts`，`StepSpec.finish` 只对第 1 步挂载；界面新增「本步自检」卡片，只展示不阻断 |
| UI | 楼层卡片（页签 / 加层 / 复制 1F 轮廓 / 名称·标高·层高·墙厚）；楼梯、门、窗、外墙洞四个工具；楼梯与门窗的选中属性面板；顶点表改成当前层；状态栏显示楼层/门窗/楼梯 |
| 画布 | `RoomCanvas` 新增 `levelId` prop，全部轮廓读取改为当前层；渲染 `layer-stairs / layer-openings`；楼梯可拖动，门窗点击吸附最近墙边并可沿墙拖动 |
| 导出 | `sceneToSvg` 增加楼梯/门窗图层；JSON 导出 `schema: 3` |

### 10.2 与计划的偏差

1. `StepSpec.finish` 签名收敛为 `(doc: LayoutDoc) => FinishResult`，不带 `scene`：判据只依赖文档几何，少一层耦合。
2. `activeLevelId` 放在 `LayoutDoc`（计划 D4 已记录）：`compute(doc)` 保持单参数纯函数。
3. 门窗拖动增加「沿墙投影」实现（计划只要求点击放置 + 属性编辑）；拖动时实时吸附到最近墙边。
4. 楼梯默认 2400×2400、梯宽 1200；只有一层时 `toLevelId = fromLevelId` 并给 warning。
5. 旧单测直接写 `doc.room.outline` 的地方改为 `setLevelOutline(doc, points)`（`levels` 为真相后的必然改动）。
6. 画布只渲染当前层（计划 D6）；跨层楼梯在两端楼层都渲染。

### 10.3 门禁结果

| 门禁 | 结果 |
|---|---|
| `vue-tsc --build` | ✅ 通过 |
| `oxlint` + `eslint`（room_layout / e2e） | ✅ 0 warning / 0 error |
| `vitest run` | ✅ 108 文件 / 1223 用例通过（新增 `levels.spec.ts` 9 例） |
| `vite build` | ✅ 通过 |
| `playwright test e2e/room-layout.spec.ts`（msedge） | ✅ 通过（含加 2F、放楼梯、放门、导出 JSON） |

> 备注：本轮开始时 `node_modules/.tmp` 被沙箱文件策略拒绝写入，`vue-tsc` 无法写 tsbuildinfo；切到 full access 后门禁全部通过，与代码无关。

### 10.4 遗留（按计划留给后续步骤）

- 「完成本步 → 解锁第 2 步」按钮：按 D3 未接；
- 楼板洞布尔、门扇开启弧、窗台高、真实双线墙、楼梯详图；
- 多层同时布置 / 上下层对齐校核；
- 图签/图框复用工具 27（第 7 步）。

