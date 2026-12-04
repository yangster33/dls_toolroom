<!-- src/components/layout/DlsMainLayout.vue -->
<template>
  <div class="tool-main-layout">
    <!-- 未验收工具：先挂牌「施工中」，再进图纸 -->
    <WipNotice v-if="wipEntry" :entry="wipEntry" />

    <!-- 工具区：一张图纸。图框 + 工作区 + 底部图签 -->
    <section
      v-if="toolPage"
      class="sheet-frame"
      :class="{ 'sheet-frame-flush': flush }"
      :style="footerHeight ? { '--sheet-footer-h': `${footerHeight}px` } : undefined"
    >
      <span class="sheet-corner sheet-corner-tl" aria-hidden="true"></span>
      <span class="sheet-corner sheet-corner-tr" aria-hidden="true"></span>

      <div class="tool-page-area">
        <component :is="toolPage" v-bind="toolPageProps" />
      </div>

      <SheetTitleBlock
        :title="sheetTitle"
        :code="sheetCode"
        :profession="sheetProfession"
        :output="sheetOutput"
        :sheet-no="sheetNo"
        :sheet-total="sheetTotal"
        @update:height="footerHeight = $event"
      />
    </section>

    <!-- 说明条文：道 / 法 / 术 / 势，默认收起 -->
    <section v-if="navItems.length" class="docs">
      <button
        type="button"
        class="docs-toggle"
        :aria-expanded="docsOpen"
        aria-controls="docs-panel"
        @click="docsOpen = !docsOpen"
      >
        <span class="docs-toggle-mark" aria-hidden="true">{{ docsOpen ? '−' : '+' }}</span>
        <span class="docs-toggle-label">说明条文</span>
        <span class="docs-toggle-items">
          <span v-for="item in navItems" :key="item.name">{{ item.name }}</span>
        </span>
        <span class="docs-toggle-hint">{{ docsOpen ? '收起' : '展开' }}</span>
      </button>

      <div v-show="docsOpen" id="docs-panel" class="docs-panel">
        <div class="docs-tabs" role="tablist" aria-label="说明条文">
          <button
            v-for="(item, index) in navItems"
            :id="`docs-tab-${index}`"
            :key="item.name"
            type="button"
            role="tab"
            class="docs-tab"
            :class="{ 'docs-tab-active': activeIndex === index }"
            :aria-selected="activeIndex === index"
            :aria-controls="`docs-panel-${index}`"
            :tabindex="activeIndex === index ? 0 : -1"
            @click="activeIndex = index"
            @keydown.left.prevent="moveTab(-1)"
            @keydown.right.prevent="moveTab(1)"
          >
            {{ item.name }}
          </button>
        </div>
        <!--
          四篇全部进 DOM，非激活的只靠 hidden 藏起来：
          tab 仍是视觉切换，但预渲染出来的 HTML 里 道/法/术/器 的正文都在，
          爬虫和 AI 引擎才抓得到技术事实（原先只渲染激活那一篇）。
        -->
        <div class="docs-content">
          <div
            v-for="(item, index) in navItems"
            :id="`docs-panel-${index}`"
            :key="item.name"
            role="tabpanel"
            :aria-labelledby="`docs-tab-${index}`"
            :hidden="activeIndex !== index"
          >
            <component :is="item.component" v-if="item.component" v-bind="item.props" />
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, type Component } from 'vue'
import { getToolById, toolConfigs } from '@/tools/toolData'
import { getWipTool } from '@/config/wip'
import WipNotice from '@/components/common/WipNotice.vue'
import { getProfession, getToolMeta } from '@/tools/toolTaxonomy'
import SheetTitleBlock from './SheetTitleBlock.vue'

interface NavItem {
  name: string
  icon: string | Component
  component: Component | null
  props: Record<string, unknown>
}

const props = withDefaults(
  defineProps<{
    navItems: NavItem[]
    toolPage?: Component | null
    toolPageProps?: Record<string, unknown>
    /** 图名；不传则取工具名 */
    title?: string
    /** 传了工具 id 才会显示专业/图号/交付物 */
    toolId?: string
    /** 地图类工具去掉内边距 */
    flush?: boolean
  }>(),
  {
    toolPage: null,
    toolPageProps: () => ({}),
    title: '',
    toolId: '',
    flush: false,
  },
)

const docsOpen = ref(false)
const activeIndex = ref(0)

const moveTab = (delta: number) => {
  const count = props.navItems.length
  if (!count) return
  activeIndex.value = (activeIndex.value + delta + count) % count
}

const tool = computed(() => (props.toolId ? getToolById(props.toolId) : undefined))

/** 该工具是否还没验收（标记集中在 src/config/wip.ts） */
const wipEntry = computed(() => getWipTool(props.toolId))

const sheetTitle = computed(() => props.title || tool.value?.name || '')

const sheetTotal = toolConfigs.length

/** 工具序号即图纸序号：图号 DLS-27 与「第 27 张 / 共 28 张」是真实成立的 */
const sheetNo = computed(() => {
  if (!props.toolId) return null
  const index = toolConfigs.findIndex((item) => item.id === props.toolId)
  return index >= 0 ? index + 1 : null
})

const sheetCode = computed(() =>
  sheetNo.value ? `DLS-${String(sheetNo.value).padStart(2, '0')}` : 'DLS',
)

const sheetProfession = computed(() => {
  if (!tool.value) return ''
  return getProfession(getToolMeta(tool.value.id).profession).label
})

const sheetOutput = computed(() => (tool.value ? getToolMeta(tool.value.id).output : ''))

/** 图签实测高度，写成 --sheet-footer-h 供画布类工具收缩 100dvh 计算 */
const footerHeight = ref<number | null>(null)
</script>

<style scoped>
.tool-main-layout {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.sheet-frame-flush {
  overflow: hidden;
}

.tool-page-area {
  padding: 0;
}

/* 说明条文 */
.docs {
  border: 1px solid var(--color-base-300);
  background-color: var(--color-base-100);
}

.docs-toggle {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
  padding: 0.5rem 0.75rem;
  font-size: 12px;
  text-align: left;
  color: color-mix(in oklab, var(--color-base-content) 75%, transparent);
}

.docs-toggle:hover {
  background-color: var(--color-base-200);
}

.docs-toggle-mark {
  width: 14px;
  font-family: var(--font-mono);
  font-size: 14px;
  color: var(--color-primary);
}

.docs-toggle-label {
  color: var(--color-base-content);
}

.docs-toggle-items {
  display: flex;
  gap: 0.5rem;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
}

.docs-toggle-hint {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-faint);
}

.docs-panel {
  border-top: 1px solid var(--color-base-300);
}

.docs-tabs {
  display: flex;
  gap: 0;
  border-bottom: 1px solid var(--color-base-300);
  background-color: var(--color-base-200);
}

.docs-tab {
  padding: 0.375rem 1rem;
  font-size: 12px;
  color: var(--text-muted);
  border-bottom: 2px solid transparent;
}

.docs-tab:hover {
  color: var(--color-base-content);
}

.docs-tab-active {
  color: var(--color-primary);
  border-bottom-color: var(--color-primary);
  background-color: var(--color-base-100);
}

.docs-content {
  padding: 1.25rem 1.5rem;
}
</style>
