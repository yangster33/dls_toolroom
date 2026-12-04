<!-- src/components/layout/SheetTitleBlock.vue -->
<!--
  图纸右下角图签：左侧附注 + 右侧图签表。

  结构照 GB 图签的「区 / 行 / 列」排：名称及代号区、其他区（共 X 张 / 第 X 张、日期、单位）、
  签字区（设计 / 复核）。站点没有的字段（比例、材料、批准人）留空打 —，不拿装饰填空格。

  几何：3 行内容（24px）+ 1 行日期页码（20px）= 内容 92px，含上下外框约 95px；
  宽度 clamp(520px, 46%, 680px)，贴图框右下角。实测高度通过 update:height 抛给外层，
  供画布类工具用 var(--sheet-footer-h) 收缩自己的 100dvh 计算。
-->
<template>
  <section
    ref="rootRef"
    class="sheet-title-block"
    :class="{ 'sheet-title-block--stacked': stacked }"
    :aria-label="ariaLabel"
  >
    <div class="sheet-title-block__note">
      <p class="tb-note">
        <span class="tb-note-mark" aria-hidden="true">注</span>
        <span class="tb-note-text">{{ note }}</span>
      </p>
      <router-link class="tb-note-link" :to="noteHref">{{ noteLinkText }}</router-link>
    </div>

    <div class="tb">
      <dl class="tb-table">
        <dt>名称</dt>
        <dd class="tb-cell-title">
          <span class="tb-title" :title="title">{{ title }}</span>
        </dd>

        <dt>代号</dt>
        <dd class="readout">{{ code || DASH }}</dd>
        <dt>专业</dt>
        <dd>{{ profession || DASH }}</dd>
        <dt>交付物</dt>
        <dd>{{ output || DASH }}</dd>

        <dt class="tb-optional">设计</dt>
        <dd class="tb-optional">{{ design }}</dd>
        <dt class="tb-optional">复核</dt>
        <dd class="tb-optional">{{ reviewer }}</dd>
        <dt class="tb-optional">单位</dt>
        <dd class="tb-optional">{{ unit }}</dd>

        <dt>日期</dt>
        <dd class="readout">{{ updated }}</dd>
        <dd class="readout tb-sheet-no">
          第 {{ sheetNo ?? DASH }} 张 · 共 {{ sheetTotal ?? DASH }} 张
        </dd>
      </dl>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  SITE_DISCLAIMER_HREF,
  SITE_DISCLAIMER_LINK_TEXT,
  SITE_DISCLAIMER_SHORT,
  SITE_UPDATED,
} from '@/data/siteMeta'

const DASH = '—'

interface Props {
  /** 图名（名称区） */
  title: string
  /** 图号（代号区），如 DLS-27 */
  code?: string
  profession?: string
  output?: string
  /** 第 X 张；缺省显示 — */
  sheetNo?: number | null
  /** 共 X 张；缺省显示 — */
  sheetTotal?: number | null
  design?: string
  reviewer?: string
  unit?: string
  /** 附注正文 */
  note?: string
  noteHref?: string
  noteLinkText?: string
  ariaLabel?: string
  /** 容器够宽时附注在图签左侧；404 这类窄图框直接上下排 */
  stacked?: boolean
}

withDefaults(defineProps<Props>(), {
  code: '',
  profession: '',
  output: '',
  sheetNo: null,
  sheetTotal: null,
  design: 'DLS Rango',
  reviewer: '人工',
  unit: 'DLS Toolroom',
  note: SITE_DISCLAIMER_SHORT,
  noteHref: SITE_DISCLAIMER_HREF,
  noteLinkText: SITE_DISCLAIMER_LINK_TEXT,
  ariaLabel: '图纸图签',
  stacked: false,
})

const emit = defineEmits<{ (e: 'update:height', height: number): void }>()

/** 日期取静态常量：预渲染 + 水合不能依赖 new Date() */
const updated = SITE_UPDATED

const rootRef = ref<HTMLElement | null>(null)
let observer: ResizeObserver | null = null

onMounted(() => {
  // jsdom 没有 ResizeObserver；测试环境直接跳过，真实浏览器才回报高度
  if (typeof ResizeObserver === 'undefined' || !rootRef.value) return
  observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    emit('update:height', Math.round(entry.contentRect.height))
  })
  observer.observe(rootRef.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
})
</script>

<style scoped>
.sheet-title-block {
  display: grid;
  /* 图签是固定宽度的表（真图签就这么大），宽度必须写在轨道上：
     写在 item 的 width 上时，auto 轨道会按内容算宽度，表格会溢出轨道 */
  grid-template-columns: minmax(0, 1fr) var(--tb-width);
  border-top: 1.5px solid var(--sheet-rule-strong);
  background-color: var(--color-base-100);
}

/* 附注：真图纸图签左侧常是说明区，这里放免责声明 */
.sheet-title-block__note {
  min-width: 0;
  padding: 10px 16px 8px;
}

.tb-note {
  /* 用 em 而不是 ch：ch 取的是「0」的宽度，中文里会窄得离谱，导致附注多折一行把图签顶高 */
  max-width: 36em;
  font-family: var(--font-drawing);
  font-size: 11px;
  line-height: 1.6;
  color: color-mix(in oklab, var(--color-base-content) 74%, transparent);
}

.tb-note-mark {
  margin-right: 0.5em;
  letter-spacing: 0.08em;
  color: color-mix(in oklab, var(--color-base-content) 58%, transparent);
}

.tb-note-link {
  display: inline-block;
  margin-top: 2px;
  font-size: 10.5px;
  color: var(--color-primary);
}

.tb-note-link:hover {
  text-decoration: underline;
}

/* 图签表：外框由 .sheet-frame 的右/下边与这里的上/左边共同构成 */
.tb {
  width: 100%;
  border-left: 1.5px solid var(--sheet-rule-strong);
  background-color: var(--color-base-100);
}

.tb-table {
  display: grid;
  /* 最后一列留给「单位」这种长值（DLS Toolroom），等宽家族下也不会折行把行高撑开 */
  grid-template-columns:
    var(--tb-label) minmax(0, 1.1fr) var(--tb-label) minmax(0, 0.9fr)
    var(--tb-label) minmax(0, 1.45fr);
  grid-template-rows: repeat(3, minmax(var(--tb-row), auto)) minmax(var(--tb-row-index), auto);
  height: 100%; /* 附注偶尔高出一两行时，由各行均摊，而不是在表格底部留一条空白 */
  margin: 0;
  overflow: hidden;
}

/* 分格线用每格 border 画，不用 gap：跨列单元格不会盖住 gap，合并格会被竖线穿透 */
.tb-table > dt,
.tb-table > dd {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  margin: 0;
  padding: 0 6px;
  border-right: 1px solid var(--sheet-cell-line);
  border-bottom: 1px solid var(--sheet-cell-line);
}

.tb-table > dt {
  font-family: var(--font-drawing);
  font-size: 10px;
  line-height: 1.2;
  letter-spacing: var(--tb-label-spacing);
  text-align: center;
  color: color-mix(in oklab, var(--color-base-content) 70%, transparent);
  background-color: var(--color-base-200);
}

.tb-table > dd {
  font-family: var(--font-drawing);
  font-size: 12px;
  line-height: 1.2;
  text-align: center;
  color: var(--color-base-content);
}

.tb-table > dd.readout {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.02em;
}

.tb-cell-title {
  grid-column: 2 / -1;
}

.tb-title {
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  flex: 0 1 auto;
  font-family: var(--font-drawing);
  font-size: 15px;
  line-height: 1.15;
  letter-spacing: 0.02em;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.tb-sheet-no {
  grid-column: 3 / -1;
  justify-content: flex-end;
  padding-right: 8px;
}

/* 等宽家族（CAD / 仪表）中文加字距会散，字距由 main.css 的 --tb-label-spacing 按家族给 */

/* 窄图框（404 这类固定 720px 的图纸）走上下排：附注在上、图签在下 */
.sheet-title-block--stacked {
  grid-template-columns: minmax(0, 1fr);
}

.sheet-title-block--stacked .tb {
  border-left: 0;
  border-top: 1.5px solid var(--sheet-rule-strong);
}

.sheet-title-block--stacked .tb-note {
  max-width: 52em;
}

/* 900px 以下：附注在上、图签在下（图签仍是 6 列表格，只是占满宽度） */
@media (max-width: 900px) {
  .sheet-title-block {
    grid-template-columns: minmax(0, 1fr);
  }

  .sheet-title-block__note {
    padding: 10px 12px 8px;
  }

  .tb {
    width: 100%;
    border-left: 0;
    border-top: 1.5px solid var(--sheet-rule-strong);
  }

  .tb-note {
    max-width: 52em;
  }
}

/* 768px 以下：表格变两列（标签 / 值），并隐藏设计与单位。
   选择器必须带 .tb-table 前缀：`.tb-table > dt` 的 display:flex 优先级高于单独的 .tb-optional */
@media (max-width: 768px) {
  .tb-table {
    grid-template-columns: 64px minmax(0, 1fr);
    grid-template-rows: none;
    grid-auto-rows: minmax(30px, auto);
  }

  .tb-cell-title {
    min-height: 34px;
  }

  .tb-sheet-no {
    grid-column: 1 / -1;
    justify-content: center;
    padding-right: 0;
  }

  .tb-table > dt {
    letter-spacing: 0.12em;
  }

  .tb-table > .tb-optional {
    display: none;
  }
}
</style>
