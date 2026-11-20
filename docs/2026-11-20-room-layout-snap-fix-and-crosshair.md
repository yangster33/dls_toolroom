# 2026-11-20 · 工具 28：配套吸附修复 + 十字光标测距

- 上游：[对标调研](2026-11-19-tool28-dcdesigner-interaction-benchmark.md) §4 第 29/30 项
- 相关：[选择层地基实施记录](2026-11-20-room-layout-multiselect-step.md)

## 一、问题

1. **配套吸不到已经布放的配套**：自动布置出来的配套只存在于 `scene.equipment`，而画布的吸附上下文只遍历 `doc.items`，于是"已经摆好的配套"根本不进候选集，边缘/中线对齐全部失效。
2. **吸到了也会被推走**：落点会再按 100 mm 取整一次（`centeredRect` 与放置预览各一处），把刚吸到的非整百对齐线（如 1050）又推回 1100。

## 二、改法

| # | 内容 | 文件 |
|---|---|---|
| 1 | 吸附上下文改为以 scene 为准：设备（含自动配套/机柜）、行带、柱/禁布、楼梯、门窗点位、辅助线统一收口 | `model/snapContext.ts`（新）· `canvas/RoomCanvas.vue` |
| 2 | 去掉放置落点与预览的 100 mm 二次取整（吸附引擎已做"对齐线优先、网格兜底"） | `RoomLayoutPage.vue` · `canvas/RoomCanvas.vue` |
| 3 | 十字光标：贯穿视口的横竖两条细线 + 中心点 | `canvas/RoomCanvas.vue` |
| 4 | 四向测距：光标到"左/右/上/下"最近参考线的净距，带箭头标签（`←1.24 m`） | `model/crosshair.ts`（新）· `canvas/RoomCanvas.vue` |

测距与吸附**同源**：参考线就是 `collectAxisLines(snapContext())`，所以"吸到哪条线，读的就是到哪条线的距离"，不会出现两套口径。

## 三、验证

| 门禁 | 结果 |
|---|---|
| 纯函数单测 | **236 passed / 23 files**（新增 `snapContext.spec.ts` 4 项、`crosshair.spec.ts` 4 项） |
| jsdom 组件测试 | **9 passed / 2 files**（新增：指针移动出十字光标与测距、离开隐藏；单击放配套按 1830 这类非整百点精确落位） |
| `vue-tsc` / `eslint` / `vite build` | 通过 |

关键断言：

- 自动配套（只在 scene 里）的边线与中线出现在 `collectAxisLines` 中；光标 3608 → 吸到 3600 且 kind = `edge-line`；
- 其它楼层的柱不进候选；门窗点位、行带、楼梯进候选；
- `rulersAt` 四向各取最近线，与光标重合的线不计；
- 放配套时 `point = 1830` → `rect.x = 1830 - w/2`（不再是 1800）。

## 四、边界

- 吸附仍是"光标 = 对象中心"：把光标吸到已有配套的边上，得到的是**中心落在该边**，不是"新对象左边贴旧对象右边"。边贴边需要推挤/对齐手柄那一层（计划里排第 4 步机柜列之后）。
- 十字光标在 `pan` 工具下不显示；测距标签只读，不替代尺寸标注。
