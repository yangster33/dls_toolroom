# 机房平面图工具（room_layout）模块地图

入口：`RoomLayoutPage.vue`（装配骨架，约 160 行）。页面只负责创建会话、装配各域 API、provide 注入与三个 watcher。

## 页面层 `page/`

| 路径 | 职责 |
|---|---|
| `session.ts` | 会话：文档、步骤、选中、工具、图层、Toast；页面与面板共享的唯一状态源 |
| `context.ts` | `PageApi` 注入键：把各 composable 的返回值装配给面板组件 |
| `labels.ts` | 阶段中文名 / 下一阶段 |
| `domEvents.ts` | 从 DOM 事件读数字/文本/勾选 |
| `composables/useLayout*.ts` | 工具、选中、放置、图元命令、校核、工作流、面板读数、导入导出、键盘 |
| `steps/room/useRoomStep.ts` | 楼层、轮廓合并/挖洞、顶点/墙边、指北针、平移 |
| `steps/floor/useFloorStep.ts` | 静电地板：铺设/跳过、不铺区、算料 |
| `steps/support/useSupportStep.ts` | 配套设备、铜管、方案重置/随机 |
| `views/*.vue` | 左栏 8 个面板、画布舞台、右栏选中/属性/校核面板；只从 `usePageApi()` 取数据 |

## 模型与引擎

- `model/`：文档结构、楼层/门窗、吸附、净距、多选、格式刷、校核配置；`model/doc/` 是文档工厂/规范化/图元操作。
- `engine/`：生成、行带/机柜/配套/走线架、校核（`checks/` 按安全/制冷拆分）、优化。
- `export.ts` / `checksReport.ts`：SVG/PNG/JSON、自查报告。

## 画布 `canvas/`

| 路径 | 职责 |
|---|---|
| `RoomCanvas.vue` | SVG facade：props/emits + 10 个 composable 装配 + 6 个图层组件 |
| `composables/useCanvasScene.ts` | 楼层/门窗/设备可见性/墙带/地板环 |
| `composables/useCanvasView.ts` | 内容框、平移缩放、屏幕尺度、网格 |
| `composables/useCanvasMeasure.ts` | 尺子 / 量角器 |
| `composables/useCanvasSelection.ts` | pose、选中框、框选 |
| `composables/useCanvasPreview.ts` | 绘制/放置预览、幽灵框、门窗预览 |
| `composables/useCanvasRays.ts` | 十字光标射线与净距读数 |
| `composables/useCanvasPointer.ts` | 按下/移动/抬起/双击/滚轮 |
| `composables/useCanvasControls.ts` | 适应/缩放/直接距离输入/键盘 |
| `composables/useCanvasEdges.ts` | 墙边命中、顶点高亮、拖边 |
| `annotations/*.ts` | 尺寸、角度、总尺寸、净距、比例尺的纯构建器 |
| `layers/*.vue` | 房间/标注/设备/预览/网格/遮罩六个 SVG 图层 |
| `contexts.ts` | 四层 SVG 的 props 装配 |
| `geometry/primitives.ts` | 点集/矩形/多边形/颜色/姿态纯函数 |

## 架构约束

`__tests__/maxLines.spec.ts`：生产文件有效代码行 ≤500（template/script/style/css 全算），allowlist 为空。
`__tests__/architecture.spec.ts`：model 不得依赖 engine；不得引用已删除的死链；不得新增同名模块。
