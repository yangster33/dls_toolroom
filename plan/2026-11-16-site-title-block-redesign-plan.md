# 站点图签重设计 Plan（工具页右下角 · 真图签结构 + 免责声明）

> 分支：`master`
> 日期：2026-11-16
> 状态：**已实施（2026-11-16）**，实现偏差见第 13 节
> 定位：**纯展示层重设计**。工具计算、数据、路由、SEO 结构一律不动；改的是每个工具页底部那张图签的结构、字体与线宽，并新增免责声明的两处落位。
> 关联：`plan/2026-11-13-tool-27-sheet-ux-and-batch-export-plan.md`（图框图签工具 27，本方案**不碰**工具内的图签渲染，只改站点自己的图签条）

---

## 0. 已确认决策

| 项 | 决策 |
|---|---|
| 桌面图签高度 | **接受约 92px**（现约 48px）。内容 3×24 + 20 = 92，含外框实测 94–96 |
| 签字区 | **保留** `设计 DLS Rango` / `复核 人工` 两行，不伪造审批链 |
| 日期 | **静态常量** `2026-11`，不用 `new Date()`（预渲染 + 水合约束） |
| 关于页落位 | 放在「边界」之后作最后一节 + 右侧 aside 加「使用范围」块；**页脚不改** |
| 图框 | **本次只做图签**，图框双线/加粗留作后续 |
| 免责声明 | 图签附注 + 关于页两处，文案单一数据源 |

---

## 1. 背景与现状

每个工具页是一张「图纸」：`.sheet-frame` 图框 + 工作区 + 底部图签，见
`src/components/layout/DlsMainLayout.vue:4-23`。图签目前是一条占满整幅底边的 flex 横条：

```text
┌ 图名（flex: 1） │ 专业 │ 图号 │ 交付物 │ 设计 ┐
└───────────────────────────────────────────┘
   标签在上（10px 灰）、值在下（12px 等宽、左对齐）
```

样式在 `src/assets/main.css:606-642` 与 `src/assets/main.css:1125-1152` **定义了两遍**，
404 页又抄了一份结构（`src/views/pages/404/NotFoundPage.vue:19-28`）——改一处漂三处。

### 1.1 与真实图签的 8 条差距

| # | 现状 | 真实图签 | 后果 |
|---|---|---|---|
| 1 | 一行条状，无区/行/列 | 更改区、签字区、其他区、名称及代号区 | 读起来是页脚，不是图签 |
| 2 | 横向拉满，图名吃剩余宽度 | 固定比例（约 180:56）贴右下角，左侧留白/会签栏 | 没有「图纸右下角」的重量感 |
| 3 | 标签在上、值在下 | 左窄标签格 + 右宽值格，全部居中 | 是网页卡片语法，不是制表语法 |
| 4 | 内外都 1px `base-300` | 外框明显重于内线（约 2:1） | 没有「印刷表格」的层次 |
| 5 | 值用等宽、标签 10px 带字距 | 通篇长仿宋，字高分三级 | 站点已有 `--font-drawing` 却只用在了图名 |
| 6 | 缺 共X张/第X张、日期、复核 | 都有 | 少掉最像图纸的那几个字段 |
| 7 | 没有附注位 | 图签旁常有说明/会签区 | 免责声明无处安放 |
| 8 | `main.css` 两处重复 + 404 复制结构 | — | 后续必然漂移 |

### 1.2 主题约束

四套家族 × 明暗共 8 套主题（`src/assets/main.css:11-427`）。两处会直接改变图签观感：

- `cad-*` / `yibiao-*` 把 `--font-drawing` 覆盖成等宽字（`main.css:447-450`）；
- `dixing-*` 覆盖成宋体（`main.css:443-445`）。

因此图签不能写死字距与字宽，必须按家族分派。

---

## 2. 目标与非目标

### 2.1 目标

1. 工具页底部读起来像**一张图纸的右下角**，而不是一条页脚元信息条。
2. 结构、线宽、字号按 GB 图签的区/行/列排，但**只填站点真实有的数据**。
3. 免责声明获得一个「纸面上本来就该有」的位置（图签附注），并在关于页有完整正文。
4. 8 套主题 × 3 个断点 × 200% 文本缩放全部不塌、不裁字。
5. 删除重复样式与重复结构，工具页与 404 共用一个组件。

### 2.2 非目标（本轮不做）

- 不改图框线宽、不加内衬幅面线（决定：只做图签）。
- 不动工具 27 内部的画布/图签编辑器渲染。
- 不加任何动效（纸不动）。
- 不做打印样式（`@media print`）。
- 不改页脚（`DlsFooter.vue`）、不改路由结构、不改 SEO 描述。
- 不新增依赖。

---

## 3. 设计概念

**一句话：图签不是被装饰成图纸的页脚，而是一张真按 GB 图签排的表，字段只填站点真实拥有的数据。**

底边改成两段：一条通长的加重线压在上沿，右段是图签表，左段是会签栏位改成附注。

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                                                                              │
│   工具区（完全不动）                                                           │
│                                                                              │
├──────────────────────────────────────────[1.5px 通长线]──────────────────────┤
│ 注                                          ┃ 名称 │ 图框图签生成              │
│ 本站生成的所有数据仅可用于学习、研究、交流，    ┃ 代号 │ DLS-27 │ 专业 │ 设备     │
│ 禁止用于商业用途。结果须人工复核。             ┃ 交付物│ JSON  │ 设计 │ DLS Rango │
│ 完整免责声明 →                              ┃ 复核 │ 人工  │ 单位 │ DLS Toolroom│
│                                            ┃ 日期 2026-11      第 27 张 · 共 28 张 │
└───────────────────────────────────────────┴──────────────────────────────────┘
         附注区（弹性宽）                          图签（clamp(520px, 46%, 680px)）
```

### 3.1 真实图签区 → 站点字段（诚实映射）

| GB 图签里的位置 | 真实字段 | 站点落位 | 备注 |
|---|---|---|---|
| 名称及代号区 | 名称 / 代号 | 名称 = 工具名；代号 = `DLS-27` | 图名居中大字，全表最大 |
| 其他区 | 共 X 张 / 第 X 张 | 共 28 张 / 第 27 张 | **真实成立**：工具总数与序号 |
| 其他区 | 日期 | `2026-11` 静态常量 | 站点最近更新时间 |
| 其他区 | 单位名称 | `DLS Toolroom` | |
| 其他区 | 比例 / 材料 | **不放** | 网页没有比例与材料，宁可留空也不编 |
| 签字区 | 设计/制图/校核/审核/批准 | 设计 `DLS Rango` / 复核 `人工` | 单人项目，不伪造审批链 |
| 会签栏（图签左侧） | 专业/姓名/日期签名 | 专业 `设备`、交付物 `JSON` | 站点没有第二个人签字，改放工具属性 |
| 左侧留白 | — | 附注 = 免责声明 | 真图上这里本来常是说明区 |

**诚实原则**：凡是站点没有的数据（比例、材料、批准人），留空或打 `—`，不拿装饰填空格。
反过来，能真实成立的（图号、共 X 张、专业、交付物）必须填满，这是「像」而不是「装」的关键。

### 3.2 一处大胆、其余安静

全站唯一的「设计动作」就是这张表：左标签右值、通长重线、右下角定位。工具区、头部、侧栏、
说明条文全部不动。图签本身也不加动画、不加底色渐变、不加悬停反馈。

---

## 4. 视觉规格

### 4.1 新增 token（`src/assets/main.css`，`:root`/`[data-theme]` 块）

```css
:root,
[data-theme] {
  /* 图签外框与通长线：比内线重，暗色下要再提一档 */
  --sheet-rule-strong: color-mix(in oklab, var(--color-base-content) 42%, transparent);

  --tb-row: 24px; /* 内容行高（3 行） */
  --tb-row-index: 20px; /* 底部日期/页码行 */
  --tb-label: 76px; /* 标签列宽 */
  --tb-width: clamp(520px, 46%, 680px);
}

[data-mode='dark'] {
  --sheet-rule-strong: color-mix(in oklab, var(--color-base-content) 52%, transparent);
}
```

内部分格线**复用已有的** `--sheet-cell-line`（`main.css:353` / `main.css:360`，暗色已单独调过），
不再新增第二个内线 token。

### 4.2 栅格（桌面 ≥ 900px）

```css
.tb {
  width: var(--tb-width);
  border: 1.5px solid var(--sheet-rule-strong);
  border-right: 0;   /* 右边/下边由 .sheet-frame 的框线担任 */
  border-bottom: 0;
  background: var(--color-base-100); /* 与图纸同纸色，不再整条染色 */
}
.tb-table {
  display: grid;
  grid-template-columns:
    var(--tb-label) minmax(0, 1.2fr)
    var(--tb-label) minmax(0, 1fr)
    var(--tb-label) minmax(0, 1fr);
  grid-template-rows: repeat(3, minmax(var(--tb-row), auto)) minmax(var(--tb-row-index), auto);
  overflow: hidden; /* 裁掉最后一行的下边线，避免与图框双线 */
}
.tb-table > dt,
.tb-table > dd {
  margin: 0;
  display: grid;
  place-items: center;
  border-right: 1px solid var(--sheet-cell-line);
  border-bottom: 1px solid var(--sheet-cell-line);
}
.tb-table > dt {
  background: var(--color-base-200); /* 标签格极淡底 */
}
```

> **实现红线**：分格线**不能**用 `gap: 1px` + 容器底色来画——跨列单元格不会盖住 gap，
> 合并格会被竖线穿透。必须用每格 `border-right/bottom` + 容器 `overflow: hidden`。

行分配（`dl` 直接子元素，`dt` 是标签格、`dd` 是值格）：

| 行 | 列 1 | 列 2 | 列 3 | 列 4 | 列 5 | 列 6 |
|---|---|---|---|---|---|---|
| 1 | `dt` 名称 | `dd` 图名（`grid-column: 2 / -1`） | | | | |
| 2 | `dt` 代号 | `dd` DLS-27 | `dt` 专业 | `dd` 设备 | `dt` 交付物 | `dd` JSON |
| 3 | `dt` 设计 | `dd` DLS Rango | `dt` 复核 | `dd` 人工 | `dt` 单位 | `dd` DLS Toolroom |
| 4 | `dt` 日期 | `dd` 2026-11 | `dd` 第 27 张 · 共 28 张（`grid-column: 3 / -1`；`justify-self: end`） | | | |

### 4.3 字级与颜色

| 元素 | 字体 | 字号 / 行高 | 颜色 | 备注 |
|---|---|---|---|---|
| 图名 | `--font-drawing` | 15px / 1.15，字距 .02em | `base-content` | 居中；`nowrap + ellipsis` 防爆格 |
| 中文值（专业/交付物/设计/复核/单位） | `--font-drawing` | 12px / 1.2 | `base-content` | 居中 |
| 编号值（代号/日期/页码） | `.readout`（全局等宽，`main.css:682`） | 11px | `base-content` | `tabular-nums` |
| 标签 | `--font-drawing` | 10px / 1.2，字距 .15em | `base-content` 66% | 居中；等宽家族降到 .06em |
| 附注正文 | `--font-drawing` | 11.5px / 1.8 | `base-content` 74%（≥4.5:1） | 左对齐，≤ 44ch |
| 附注链接 | 继承正文 | 11.5px | `color-primary` | hover 下划线；焦点走全局 `:focus-visible` |

家族覆盖：

```css
[data-theme^='cad-'] .tb-table dt,
[data-theme^='yibiao-'] .tb-table dt {
  letter-spacing: 0.06em; /* 等宽字加字距会散 */
}
[data-theme^='dixing-'] .tb-table dt {
  letter-spacing: 0.12em;
}
```

### 4.4 附注区（免责声明）

```css
.sheet-title-block {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  border-top: 1.5px solid var(--sheet-rule-strong);
  background: var(--color-base-100);
}
.sheet-title-block__note {
  padding: 10px 16px 8px;
  min-width: 0;
}
.tb {
  border-left: 1.5px solid var(--sheet-rule-strong); /* 附注与图签之间的重分隔 */
}
```

DOM 顺序：**附注在前、图签在后**（阅读顺序先说清用途，再给表）。桌面并排，移动端自然上下。

### 4.5 断点

- **≥ 900px**：附注 + 图签并排；图签 `clamp(520px, 46%, 680px)` 贴右。
- **< 900px**：单列，附注在上（`border-bottom: 1px solid var(--sheet-cell-line)`），图签满宽；
  栅格变两列 `64px minmax(0, 1fr)`，`--tb-row` 提到 30px，图名行 36px。
- **< 768px**：隐藏 `设计 / 复核 / 单位` 三对（`.tb-optional`），只留
  名称 / 代号 / 专业 / 交付物 / 日期 / 页码；附注完整显示、不折叠、不截断。
- 移动端总高约 36 + 5×30 + 24 ≈ 210px，属于页面末尾，可接受。

### 4.6 可访问性

- 用 `<dl>` + `dt`/`dd` 表达「字段名 ↔ 值」，屏幕阅读器读得懂，不是纯视觉表格。
- 标签与值的对比度 ≥ 4.5:1；内线只需可见，不作对比度要求，但**不许在任一主题下消失**。
- 附注链接可聚焦、走全局 `:focus-visible`（`main.css:497`）；不做 hover-only 信息。
- 行高用 `minmax(…, auto)` 而非固定 `height`，200% 文本缩放时行会被撑高而不是裁字。
- 无动画，`prefers-reduced-motion` 无需额外处理。

---

## 5. 数据与组件接口

### 5.1 新增 `src/data/siteMeta.ts`

```ts
/** 站点最近更新时间：静态常量。禁止用 new Date()——预渲染会把构建日期烘进静态 HTML，
 *  客户端水合时文本对不上（Vue 会保留服务端文本，页面就永远显示构建日期）。 */
export const SITE_UPDATED = '2026-11'

export const SITE_DISCLAIMER_SHORT =
  '本站生成的所有数据仅可用于学习、研究、交流，禁止用于商业用途。结果须人工复核。'

export const SITE_DISCLAIMER_HREF = '/about#disclaimer'
export const SITE_DISCLAIMER_LINK_TEXT = '完整免责声明'

export interface DisclaimerItem {
  label: string
  text: string
}

/** 关于页的完整条目；图签只引用 SHORT，两处共用同一措辞 */
export const SITE_DISCLAIMER_ITEMS: DisclaimerItem[] = [
  {
    label: '使用范围',
    text: '仅限学习、研究、交流；禁止商业用途、禁止转售、禁止去除署名后二次分发、禁止直接作为工程交付成果。',
  },
  {
    label: '数据与结果',
    text: '坐标、距离与面积、负荷与工程量、图表等结果受输入数据、算法取舍与第三方接口影响，可能存在偏差；对外交付前须人工复核，并与规范原文、现场实测核对。',
  },
  {
    label: '第三方数据',
    text: '高程、气象、地震、海啸等信息来自公开接口，版权与准确性归数据提供方，本站不作保证。',
  },
  {
    label: '责任限制',
    text: '因使用本站结果造成的任何直接或间接损失，本站与作者不承担责任。',
  },
  {
    label: '开源与授权',
    text: '源码以 MIT 许可开放；代码许可不等于数据与结果可用于商业用途。',
  },
]
```

### 5.2 新增 `src/components/layout/SheetTitleBlock.vue`

```ts
interface Props {
  /** 图名（名称区） */
  title: string
  /** 图号（代号区），如 DLS-27 */
  code?: string
  profession?: string
  output?: string
  /** 第 X 张；null / 缺省显示 — */
  sheetNo?: number | null
  /** 共 X 张 */
  sheetTotal?: number | null
  design?: string // 默认 'DLS Rango'
  reviewer?: string // 默认 '人工'
  unit?: string // 默认 'DLS Toolroom'
  /** 附注正文，默认 SITE_DISCLAIMER_SHORT */
  note?: string
  noteHref?: string // 默认 SITE_DISCLAIMER_HREF
  noteLinkText?: string // 默认 SITE_DISCLAIMER_LINK_TEXT
  /** 图签 aria-label，默认「图签」；404 可用「图签（页面未找到）」 */
  label?: string
}
```

模板骨架：

```html
<section class="sheet-title-block" aria-label="图纸图签">
  <div class="sheet-title-block__note">
    <p class="tb-note">
      <span class="tb-note-mark" aria-hidden="true">注</span>
      <span>{{ note }}</span>
    </p>
    <router-link class="tb-note-link" :to="noteHref">{{ noteLinkText }} →</router-link>
  </div>

  <div class="tb" role="group" :aria-label="label">
    <dl class="tb-table">
      <dt>名称</dt>
      <dd class="tb-title">{{ title }}</dd>

      <dt>代号</dt>
      <dd class="readout">{{ code || '—' }}</dd>
      <dt>专业</dt>
      <dd>{{ profession || '—' }}</dd>
      <dt>交付物</dt>
      <dd>{{ output || '—' }}</dd>

      <dt>设计</dt>
      <dd>{{ design }}</dd>
      <dt>复核</dt>
      <dd>{{ reviewer }}</dd>
      <dt>单位</dt>
      <dd>{{ unit }}</dd>

      <dt>日期</dt>
      <dd class="readout">{{ SITE_UPDATED }}</dd>
      <dd class="readout tb-sheet-no tb-sheet-no--page">
        第 {{ sheetNo ?? '—' }} 张 · 共 {{ sheetTotal ?? '—' }} 张
      </dd>
    </dl>
  </div>
</section>
```

字段缺失统一渲染 `—`（真实图签的空白格习惯），保证全站几何一致，不因页面不同而变形。

### 5.3 接入点

**`src/components/layout/DlsMainLayout.vue`**

- 第 13–22 行整块换成 `<SheetTitleBlock … />`；
- 保留现有 `sheetTitle` / `titleCells` 的推导，改写成结构化字段：

```ts
const sheetNo = computed(() => {
  if (!props.toolId) return null
  const index = toolConfigs.findIndex((item) => item.id === props.toolId)
  return index >= 0 ? index + 1 : null
})
const sheetTotal = toolConfigs.length // 28
const profession = computed(() => {
  if (!tool.value) return ''
  return getProfession(getToolMeta(tool.value.id).profession).label
})
const output = computed(() => (tool.value ? getToolMeta(tool.value.id).output : ''))
```

- 删掉 scoped 里的 `.sheet-title-block` / `.sheet-cell` / `.sheet-cell-main`（第 152–166、246–256 行）；
  **保留** `.docs` 相关样式不动。

**`src/views/pages/404/NotFoundPage.vue`**

- 第 19–28 行换成同一组件：

```html
<SheetTitleBlock
  title="页面未找到"
  code="DLS-404"
  :sheet-no="null"
  :sheet-total="toolConfigs.length"
  label="图签（页面未找到）"
/>
```

**`src/assets/main.css`**

- 删除第 606–642 行与第 1125–1152 行两处 `.sheet-title-block` / `.sheet-cell` 定义；
- **保留** `.sheet-label` / `.sheet-value` / `.sheet-title`——它们还被 `ErrorDialog.vue:17`、
  `ProgressModal.vue:5`、`AboutPage.vue:75-105` 的侧栏使用，改名会连带改三处，不属于本方案；
- 新增 4.1 的 token、4.2–4.4 的结构样式（建议放进 `main.css` 的「图纸语言」段，
  或组件内 scoped + 仅 token 放全局；**二选一，不要两边都写**）。

---

## 6. 高度联动（必须与图签同批）

图签从约 48px 涨到约 95px，有 3 处布局依赖这个高度，其中 2 处必须改、1 处经核算不用改。

### 6.1 暴露实际高度

`DlsMainLayout.vue` 里给图框挂一个 `ResizeObserver`，把实测高度写成可继承的自定义属性：

```ts
const blockRef = ref<HTMLElement | null>(null)
const footerH = ref<number | null>(null)
let ro: ResizeObserver | null = null

onMounted(() => {
  if (!blockRef.value) return
  ro = new ResizeObserver(([entry]) => {
    footerH.value = Math.round(entry.contentRect.height)
  })
  ro.observe(blockRef.value)
})
onBeforeUnmount(() => ro?.disconnect())
```

```html
<section class="sheet-frame" :style="footerH ? { '--sheet-footer-h': `${footerH}px` } : undefined">
```

自定义属性向子元素继承，工具页 CSS 可直接用 `var(--sheet-footer-h, 48px)`。
默认值仍写 48px，保证 SSR/首帧无 JS 时不炸。

### 6.2 三处依赖

| 位置 | 现状 | 处理 |
|---|---|---|
| `src/tools/kml_viewer/KmlViewerPage.vue:24` | 内联 `height: calc(100vh - 220px)`（220 = 172 非图签部分 + 48 图签） | 改成 CSS 类：`height: calc(100vh - 172px - var(--sheet-footer-h, 48px))`；内联样式只保留全屏切换。图签变高后地图自动收短，不产生纵向溢出 |
| `src/tools/room_layout/RoomLayoutPage.vue:2801` | `.rl-grid { min-height: calc(100dvh + 6rem) }`（6rem = 48 图签 + 48 余量） | 改为 `min-height: calc(100dvh + var(--sheet-footer-h, 48px) + 3rem)`；粘附行程随图签变高，图签不会压住 sticky 主区 |
| `src/tools/sheet_template/SheetTemplatePage.css:492` | `height: calc(100dvh - 94px)` | **不动**。94 = 78 粘附顶部 + 16 底部留白，与图签无关；图签在其后正常流动。实现后仍要目检一次确认 |

### 6.3 测试影响

- `e2e/sheet-template.spec.ts:104` 的高度断言（`viewport - 96 / -92`）**预期不变**（因为 6.2 不动 94px），
  但要重新跑一遍确认；
- 建议顺手加一条：`e2e/title-block.spec.ts` 断言 `.sheet-title-block` 高度落在 90–100px，
  把「图签高度」变成可回归的契约。

---

## 7. 免责声明

### 7.1 文案（定稿）

- 短句（图签附注用）：`本站生成的所有数据仅可用于学习、研究、交流，禁止用于商业用途。结果须人工复核。`
- 长句条目：见 5.1 `SITE_DISCLAIMER_ITEMS`（5 条，与关于页共用）。

### 7.2 落位 1：图签附注

- 桌面在图签左侧、与图签同高，起头用制图习惯的「注」字（不用「免责声明」大字，纸上的附注本来就安静）；
- 移动端在图签上方，完整显示，不折叠、不省略号、不 hover 才出现；
- 末尾一个 `完整免责声明 →` 链接到 `/about#disclaimer`（`src/router/index.ts:68` 的
  `scrollBehavior` 已支持 hash + 80px 偏移）。

### 7.3 落位 2：关于页 `#disclaimer`

放在「边界」之后作最后一节（`src/views/pages/about/AboutPage.vue:63-70` 之后）：

```html
<section id="disclaimer" class="about-section">
  <h2>免责声明</h2>
  <p class="about-lead">
    本站（大龙山工具间）及全部工具生成的所有数据，仅可用于学习、研究、交流使用，禁止用于商业用途。
  </p>
  <dl class="about-defs">
    <div v-for="item in disclaimerItems" :key="item.label" class="about-def">
      <dt>{{ item.label }}</dt>
      <dd>{{ item.text }}</dd>
    </div>
  </dl>
  <p class="about-note">同一条声明也印在每个工具页图纸右下角图签的附注里。</p>
</section>
```

新增两条局部样式（沿用页面现有字号体系，不改全局）：

```css
.about-lead {
  font-size: 13px;
  line-height: 1.9;
  color: color-mix(in oklab, var(--color-base-content) 82%, transparent);
}
.about-defs {
  display: grid;
  gap: 0.75rem;
  margin-top: 1rem;
}
.about-def {
  display: grid;
  grid-template-columns: 5.5rem minmax(0, 1fr);
  gap: 1rem;
  font-size: 13px;
  line-height: 1.8;
  color: color-mix(in oklab, var(--color-base-content) 78%, transparent);
}
.about-def dt {
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}
```

右侧 aside 增加一块（`AboutPage.vue:73-107`，沿用 `.sheet-label` 语法）：

```html
<div class="side-block">
  <p class="sheet-label">使用范围</p>
  <p class="side-value">学习 · 研究 · 交流</p>
  <p class="side-text">禁止用于商业用途。</p>
</div>
```

页脚**不改**（已确认）。

---

## 8. 实施阶段

> P1 与 P2 必须同批提交，否则画布类工具会被变高的图签挤掉。

### P0 素材与常量（约 0.5h）

- 新增 `src/data/siteMeta.ts`（5.1）；
- 文案定稿，先跑一遍 `npm run type-check`。

验收：无视觉变化，纯新增文件。

### P1 图签组件与样式（约 3h）

- 新增 `SheetTitleBlock.vue`（5.2），样式按 4.2–4.5；
- `DlsMainLayout.vue` 接入并删除重复 scoped 样式（5.3）；
- `NotFoundPage.vue` 复用（5.3）；
- `main.css` 删除两处重复定义、新增 token。

验收：

1. 桌面 ≥900px：外框 1.5px、内线 1px、行高 24/20、总高 94–96px、宽度 `clamp(520px, 46%, 680px)`、贴右下；
2. 404 与工具页几何完全一致，仅字段值不同；
3. `ErrorDialog` / `ProgressModal` / 关于页侧栏样式未变（它们仍用 `.sheet-label`）。

### P2 高度联动（约 1h）

- `--sheet-footer-h`（6.1）；
- KML 与 room_layout 两处改造（6.2）；
- 新增 `e2e/title-block.spec.ts` 高度契约，重跑 `e2e/sheet-template.spec.ts`。

验收：`kml_viewer` / `room_layout` / `sheet_template` 三个工具页无纵向双滚动条、粘附主区不被图签压住。

### P3 关于页免责声明（约 1h）

- `#disclaimer` 一节 + aside 块（7.3）；
- 从图签附注点链接能滚到锚点（80px 偏移）。

验收：桌面两列、<900px 单列；`/about#disclaimer` 直达；文本完整无截断。

### P4 门禁与目检（约 1.5h）

- 门禁四条（见第 9 节）；
- 目检矩阵：4 家族 × 明暗 × 1440/1024/390；
- 200% 文本缩放（浏览器 zoom 200%）下检查无裁字；
- 抽查标签、值、附注的对比度。

---

## 9. 测试与门禁

### 9.1 单元测试（新增 `src/components/layout/__tests__/SheetTitleBlock.spec.ts`）

- 渲染图名 / 代号 / 专业 / 交付物 / 设计 / 复核 / 单位；
- 缺字段渲 `—`（`sheetNo` 为 `null` 时显示 `第 — 张`）；
- 页码文案 `第 27 张 · 共 28 张`；
- 附注含免责声明关键词（「学习」「研究」「交流」「禁止」「商业用途」）且链接 `href` 指向 `/about#disclaimer`；
- 404 变体：图号 `DLS-404`、无工具字段时不报错。

### 9.2 e2e（新增 `e2e/title-block.spec.ts`）

- 任一工具页（建议 `/tools/sheet_template` 与 `/tools/gis2excel`）`.sheet-title-block` 可见，
  且包含免责声明文本；
- 图签高度在 90–100px（桌面 1440×900）；
- `/about#disclaimer` 跳转后 `getByRole('heading', { name: '免责声明' })` 可见；
- 404 页图签存在且含 `DLS-404`。

### 9.3 回归

- `e2e/sheet-template.spec.ts` 高度断言（`viewport - 96 / -92`）重跑确认不红；
- `e2e/room-layout.spec.ts` 滚动用例（`window.scrollTo(0, 320)`）重跑；
- 现有单测无关联（图签无纯函数）。

### 9.4 门禁

```bash
npm run lint:check
npm run type-check
npm run test:unit
npm run build        # 含 prerender，验证静态 HTML 里也有免责声明
```

---

## 10. 风险与回退

| 风险 | 触发条件 | 处理 |
|---|---|---|
| 变高的图签挤压画布 | P1 先于 P2 落地 | **P1+P2 同批**；`--sheet-footer-h` 默认 48px 兜底 |
| 合并单元格被分格线穿透 | 用 `gap` 画线 | 用 `border-right/bottom` + `overflow: hidden`（4.2 红线） |
| 仿宋缺失导致图名换行/爆格 | Android/iOS 无 FangSong，回退宋体 | 行高 `minmax`；图名 `nowrap + ellipsis`，并挂 `title` 属性 |
| 等宽家族下图签发散 | `cad-*` / `yibiao-*` 的 `--font-drawing` 是等宽 | 标签字距降到 .06em（4.3） |
| 水合文本不一致 | 用了 `new Date()` / `Math.random()` | 一律静态常量（5.1） |
| 预渲染体积增加 | 免责声明进入 28 个工具页静态 HTML | 每页约 +80 B，可接受；换来静态 HTML 就带声明 |
| 视觉退化成「加了格子的页脚」 | 只画格子不改语义 | 验收看三条：左标签右值、通长重线、真实页码；任一缺就不算完成 |
| 8 套主题某套下内线消失 | 暗色线太淡 | 内线复用 `--sheet-cell-line`（暗色 30%），逐套目检 |

**回退**：整套改动集中在一个组件 + 一个 token 块，`git revert` 单批提交即可；
若只要临时降高，给组件加 `dense`（行高 22、隐藏单位行）可退到约 72px，无需回滚代码。

---

## 11. 后续可做（本轮不做）

- 图框加重 + 内衬幅面线（真图纸的双线框），需评估对全部工具页的影响；
- `@media print`：打印时只留图框 + 图签，输出接近 A3 图纸；
- 图号可复制、图签可截图（工具页「另存为图纸」）；
- 会签栏真实署名（若将来有第二位作者）；
- 图签按主题家族换「图幅」标注（如 CAD 家族显示 `模型空间`）。

---

## 12. 验收清单（实施后实测）

- [x] 图签是「左标签右值 + 通长重线 + 真实页码」的结构，不是加格子的页脚
- [x] 桌面 1440px 高度 93px（内容 92 + 上外框），1024px 视口 100px（附注多折一行），404 158px（上下排），手机 267px
- [x] 8 套主题下内线可见；标签对比 5.06–7.35:1、附注 6.01–8.16:1、值 12.4–15.5:1，全部 ≥ 4.5:1
- [x] 320 / 390 / 768 / 900 / 901 / 1920 六个宽度无横向滚动（`scrollWidth === clientWidth`）
- [x] 画布类工具通过 `--sheet-footer-h` 收紧自身高度（实测 92/266px 两种取值）
- [x] 免责声明同时出现在图签附注与 `/about#disclaimer`，措辞同源 `siteMeta.ts`
- [x] `lint:check` 0 error、`type-check` 通过、`test:unit` 111 文件 / 1248 用例全绿、`build`（含 prerender）通过
- [x] 新增单测 5 例（字段、缺项、附注链接、404、高度回报）；新增 e2e 4 例全绿

--

## 13. 实施记录与偏差（2026-11-16）

方案落地时改掉/新增了下面几处，都是实测或实现约束推出来的，不是口味问题：

| # | 方案原写法 | 实际做法 | 原因 |
|---|---|---|---|
| 1 | `--tb-width: clamp(520px, 46%, 680px)`，写在 `.tb` 的 `width` | 固定 `520px`，写在 `.sheet-title-block` 的 `grid-template-columns` 轨道上 | 百分比宽度遇到 `auto` 轨道时按内容算轨道，表格溢出轨道 81px，页面出现横向滚动。真图签本来就是定宽 |
| 2 | 附注 `max-width: 46ch`、11.5px/1.8 | `max-width: 36em`、11px/1.6 | `ch` 取「0」宽，中文下只有 264px，附注多折一行把整条图签顶高到 109px；`em` 才是中文字宽 |
| 3 | 三列等分 `1fr / 1fr / 1fr` | `1.1fr / 0.9fr / 1.45fr` | 「DLS Toolroom」在等宽家族下换行，把第 3 行撑到 29.8px，表格行高不均 |
| 4 | 404 与工具页同布局 | 404 用 `stacked`（附注在上、图签满宽），并去掉底部两个角标 | 404 图框固定 720px，附注被压成 4 行窄条；底部角标与图签重叠 |
| 5 | 只写 `@media (max-width: 900px)` 一套断点 | 拆成 ≤900（附注上下排）与 ≤768（表格两列 + 隐藏设计/复核/单位）两套 | 900px 时两列网格 + 6 行可选字段，图签高 357px；拆开后 158px |
| 6 | `:global([data-theme^='cad-']) …` 在 scoped 里覆盖标签字距 | 改成 `--tb-label-spacing` 家族变量，写在 `main.css` 的家族段 | `:global()` 与 scoped 混写没生效，实测仍是 1.5px |
| 7 | 标签色 `base-content 66%` | 提到 70% | dixing-light 实测 4.47:1，差一点不到 4.5 |
| 8 | e2e 高度断言 90–100px | 保持 90–100（1440 下单页 93px） | 附注宽裕时不会被它顶高；1024 的 100px 属边界值，另在文档记录 |
| 9 | KML 地图高度 `100vh - 172px - --sheet-footer-h` | 实测改成 `182px` | 172 是按旧版 48px 图签推的，实测整屏多出 10px，整张图纸会溢出视口；改用 182 后图框底边正好落在视口下沿 |

实现后的落点：

```
src/data/siteMeta.ts                       静态日期 + 免责声明文案（短句 / 5 条长条目 / 锚点）
src/components/layout/SheetTitleBlock.vue  图签 + 附注（scoped），ResizeObserver 回报高度
src/components/layout/DlsMainLayout.vue    接入 + --sheet-footer-h 下发
src/views/pages/404/NotFoundPage.vue       复用，stacked
src/assets/main.css                        token（--sheet-rule-strong / --tb-* / --tb-label-spacing），删两处重复定义
src/tools/kml_viewer/KmlViewerPage.vue     地图高度改用 --sheet-footer-h
src/tools/room_layout/RoomLayoutPage.vue   .rl-grid 粘附行程改用 --sheet-footer-h
src/views/pages/about/AboutPage.vue        #disclaimer 一节 + aside「使用范围」
e2e/title-block.spec.ts                    4 条冒烟
src/components/layout/__tests__/SheetTitleBlock.spec.ts  5 条单测
```

