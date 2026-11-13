# 2026-11-14 · 工具 28 · 斜向行带、拖拽预览与异形房间走线重路由 Plan

- 分支：`feat/tool28-interactive`
- 状态：已实施
- 本机范围：双击顶点误插点、拖拽预览、整排机柜斜排、异形房间自动绕行走线架

## 1. 已确认

| 项 | 决策 |
|---|---|
| 斜排 | 整排机柜可设角度；自动补足沿旋转后的槽位排 |
| 异形走线 | 自动绕开凹口/斜边/柱，重新布线，而不是只标红 |
| 预览 | 拖拽时显示放手后的轮廓/设备/走线架与实时尺寸 |
| 双击 | 顶点热区加大；双击顶点删除，不误插点 |

## 2. 数据模型

### 2.1 行带角度

```ts
interface RowItem {
  // ...现有字段
  angle?: number   // 度，默认 0；x/y 是行带起点角，绕起点旋转
}
interface SceneRow {
  angle: number
  slots: SceneSlot[]
}
```

- `x/y` 仍是行带起点（未旋转局部坐标）；
- `angle=0` 保持现有行为；`angle=90` 等价竖排；
- 槽位保留局部 `rect`，新增世界 `polygon` 与 `center`；
- 机柜从槽位取 `center/w/h`，`rotation=row.angle`。

### 2.2 设备旋转

```ts
interface EquipmentItem { rotation?: number }
interface SceneEquipment { rotation: number }
```

- `rect` 仍是未旋转局部框；世界形状 = 绕中心旋转的 4 角；
- 行带内机柜继承行带角度；手工独立设备可在属性面板改角度；
- 支持 15° 步进 + 数值输入。

### 2.3 几何

新增：

- `orientedRectCorners(rect, angle)`
- `polygonOfRect(rect, angle)`
- `polygonsOverlap(a, b)`（SAT）
- `pointInOrientedRect(point, rect, angle)`
- `orientedRectInsidePolygon(rect, angle, outline)`
- `rowPolygon(row)` / `rowAABB(row)`
- `slotPolygon(row, index)`

把现有 `rectsOverlap`/`rectInsidePolygon` 调用分两类：

- 轴对齐设备继续用矩形；
- 旋转设备/行带用 OBB/SAT + 角点包含。

## 3. 双击顶点

- 顶点视觉圆 `r=90mm`，另加透明热区 `r = viewRect.w / 60`（屏幕约 10px）；
- `onDoubleClick` 先算最近顶点，在热区阈值内 → 删除并 return；
- 边插点要求距两端顶点 >300mm，避免近重复点；
- 一次双击只产生一个 commit；
- 拖动/双击互斥：双击期间不提交拖动。

## 4. 拖拽预览

新增 `layer-preview`：

- **顶点拖动**：预览多边形（虚线），实时边长度、总宽/深、顶点坐标；原轮廓半透明。
- **设备/行带拖动**：ghost 框 + `X/Y`、`宽×深`、角度；吸附线（网格、墙边、行带边）。
- **走线架点拖动**：预览折线 + 每段长度/角度/总长。
- `pointerup` 才提交；`Esc` 取消拖动并恢复原状。
- 尺寸计算抽成纯函数：`buildWallDimensions(outline)`、`buildPolylineDimensions(points)`。

## 5. 斜向行带

- 行带提案仍默认 `angle=0`；
- 手工行带可改角度；
- `makeSlots` 沿 `(cos angle, sin angle)` 切分，槽位世界多边形；
- 机柜自动补足沿旋转槽位；
- 行带/槽位/设备渲染：`<g transform="rotate(angle x y)">` 或 OBB 多边形；
- 命中测试：指针反向旋转到局部坐标；
- 校核：行带重叠、设备重叠、越界都用 OBB；
- 导出 SVG 同步旋转；
- 线缆从机柜中心沿分支/主干图计算，旋转不影响。

## 6. 异形房间走线架重路由

替换 `engine/trays.ts` 的固定“水平主干 + 竖链接”：

1. 栅格 A*：
   - 栅格 `cell = clamp(min(bbox.w,bbox.h)/60, 200, 500)`；
   - 可走 = 在多边形内，且不在柱/禁布（含托盘半宽+100 净距）内；
   - 8 邻域；对角要求两侧正交格可走；欧氏启发；
   - 路径直线简化（line-of-sight）。
2. 走线树：
   - 节点 = 馈线窗 + 每条行带的挂点（行带端点沿法线偏移 150mm，取室内一侧）；
   - 从馈线开始，按到馈线距离排序逐行接入；
   - 每行用多目标 A* 连到已有网络最近点；路径作为 `main`；
   - 行带方向生成 `branch`，末端即挂点；
   - 无馈线时在室内右上角找空点并 warning。
3. 手工走线：
   - 手工主干优先，作为初始网络节点；
   - 手工分支覆盖对应行；
   - 越界/断开只 warning，不自动覆盖。
4. 线缆：
   - 走线架建成图（节点=折点，边=段长）；
   - Dijkstra 从馈线到各行挂点；
   - 机柜 → 投影到分支 → 挂点 → 主干最短路 → 馈线；
   - 无路时回退曼哈顿并 warning。
5. 校核：
   - `tray-outside`：每段是否在房间内；
   - `tray-disconnected`：挂点是否可达馈线；
   - `tray-branch`：每行是否有分支；
   - 画布定位到具体段。

## 7. 文件影响

```text
model/types.ts          row.angle / equipment.rotation / slot.center+polygon
model/doc.ts            归一化 angle/rotation
model/geom.ts           OBB、SAT、旋转包含、行带/槽位多边形
engine/rows.ts          旋转槽位、行带障碍
engine/cabinets.ts      旋转槽位补足、设备 rotation
engine/support.ts       行带 OBB 避让
engine/trays.ts         重写为路由器 + 手工 tray
engine/cables.ts        走线图最短路
engine/checks.ts        OBB 重叠/越界/走线校核
engine/router.ts        新增栅格 A* / 树 / 路径简化
engine/view.ts          合并手工/自动时的 OBB
canvas/RoomCanvas.vue   旋转渲染、预览层、双击热区
RoomLayoutPage.vue      角度输入、预览尺寸、生成模式不变
export.ts               旋转导出
```

## 8. 测试

- 双击顶点：删除不插点；双击边插点；近端点不插。
- 预览：拖顶点时预览边长度变化；拖设备时 ghost 位置；拖 tray 点段长。
- 斜排：行带 30°/90° 槽位与机柜旋转；自动补足数量；OBB 不重叠；越界判断。
- 异形房间：L 形/三角形/带缺口；所有 tray 段在室内；连通馈线；线缆长度随路径。
- 回归：手动模式冻结、生成阶段、锁定顺移、导出。

## 9. 实施顺序

1. 双击热区 + 预览层 + 实时尺寸（小）
2. 旋转几何（OBB/SAT）+ 行带角度 + 机柜补足 + 渲染/导出（中）
3. 走线架 A*/树 + 线缆图最短路 + 校核（大）
4. 手工 tray/设备角度、测试、文档

## 10. 风险

- 旋转后所有“矩形”假设都要换成 OBB，漏一处就会出现重叠/越界误判；
- A* 栅格对超大房间性能；用自适应 cell + 路径简化；
- 旋转槽位会把行带伸出墙外；行带角度设置时要实时校核，越界只 warning；
- 手工走线优先会破坏自动树连通；校核要明确提示。

## 11. 实施结果

- 双击顶点：透明热区 + 先顶点后边判定，e2e 验证 4→3 不误插。
- 预览：拖动顶点时显示虚线轮廓和实时边长；e2e 验证 `.preview-outline` / `.dim-text.is-preview`。
- 行带角度：属性面板 15° 步进；槽位/机柜 OBB；e2e 验证 30° 行带自动补柜。
- 异形走线：新增 `engine/router.ts` 栅格 A* + 走线树；L 形/凹口测试通过；e2e 验证走线架越界校核“全部在内”。
- 线缆：改为走线架图 Dijkstra，不再固定曼哈顿主干。
- 门禁：type-check、lint、23 条 room_layout 单测、e2e、build 通过。
