<!-- src/components/layout/DlsSidebar.vue -->
<template>
  <div class="site-top">
    <FiberColorStrip />
    <DlsHeader />
  </div>

  <div class="drawer lg:drawer-open" :class="{ 'sidebar-collapsed': collapsed }">
    <input id="my-drawer-4" type="checkbox" class="drawer-toggle" />
    <div class="drawer-content">
      <div class="page-body" :aria-busy="motionBusy">
        <router-view v-slot="{ Component, route }">
          <!-- .page-shell 是转场的唯一载体：换纸动画作用在它身上，
               图框（header / 侧栏 / 页脚）在 router-view 之外，全程不动。
               tabindex=-1 供导航后把焦点交给新页面 -->
          <div :key="route.path" class="page-shell" tabindex="-1">
            <component :is="Component" />
          </div>
        </router-view>
      </div>
    </div>

    <div class="drawer-side">
      <label for="my-drawer-4" aria-label="关闭目录" class="drawer-overlay"></label>
      <div id="dls-site-sidebar" class="sidebar">
        <div class="sidebar-rail-head">
          <span class="sidebar-rail-title">目录</span>
          <button
            type="button"
            class="sidebar-collapse"
            :title="collapsed ? '展开目录' : '收起目录'"
            :aria-label="collapsed ? '展开目录' : '收起目录'"
            :aria-expanded="!collapsed"
            aria-controls="dls-site-sidebar-nav"
            @click="toggleSidebar"
          >
            <PhCaretRight v-if="collapsed" />
            <PhCaretLeft v-else />
          </button>
        </div>

        <div class="sidebar-search-wrap">
          <div class="sidebar-search">
            <PhMagnifyingGlass class="sidebar-search-icon" />
            <input
              ref="searchInputRef"
              v-model="searchQuery"
              type="search"
              placeholder="搜索工具"
              aria-label="搜索工具"
              class="sidebar-search-input"
              @keyup.escape="clearSearch"
            />
            <button
              v-if="searchQuery"
              type="button"
              class="sidebar-search-clear"
              aria-label="清除搜索"
              @click="clearSearch"
            >
              <PhX class="size-3.5" />
            </button>
          </div>

          <div v-if="searchQuery" class="sidebar-results">
            <ul v-if="filteredTools.length" class="sidebar-results-list">
              <li v-for="tool in filteredTools" :key="tool.id">
                <router-link :to="`/tools/${tool.id}`" class="sidebar-result" @click="clearSearch">
                  <component :is="tool.icon" class="size-4 shrink-0 text-primary" />
                  <span class="sidebar-result-name">{{ tool.name }}</span>
                  <WipBadge
                    v-if="getWipTool(tool.id)"
                    :entry="getWipTool(tool.id)"
                    compact
                    class="sidebar-result-wip"
                  />
                </router-link>
              </li>
            </ul>
            <div v-else class="sidebar-empty">未找到匹配的工具</div>
          </div>
        </div>

        <nav id="dls-site-sidebar-nav" class="sidebar-nav" aria-label="目录">
          <button
            v-if="collapsed"
            type="button"
            class="nav-item nav-rail-search"
            title="搜索工具"
            aria-label="搜索工具"
            @click="expandForSearch"
          >
            <PhMagnifyingGlass class="nav-icon" />
          </button>
          <router-link
            v-for="item in mainNav"
            :key="item.path"
            :to="item.path"
            class="nav-item"
            :class="{ 'nav-item-active': isMainActive(item.path) }"
            :title="item.label"
          >
            <component :is="item.icon" class="nav-icon" />
            <span class="nav-label">{{ item.label }}</span>
            <WipBadge v-if="item.wip" :entry="item.wip" compact class="nav-wip" />
          </router-link>
        </nav>

        <nav class="sidebar-nav" aria-label="按专业">
          <p class="sidebar-heading">按专业</p>
          <router-link
            v-for="item in professions"
            :key="item.key"
            :to="{ path: '/tools', query: { prof: item.key } }"
            class="nav-item"
            :class="{ 'nav-item-active': isProfessionActive(item.key) }"
            :title="item.label"
          >
            <span class="nav-badge">{{ item.short }}</span>
            <span class="nav-label">{{ item.label }}</span>
          </router-link>
        </nav>

        <div class="sidebar-foot">
          <p>{{ toolCount }} 个工具 · {{ professions.length }} 个专业</p>
          <p class="sidebar-foot-sub">通信工程科研 / 规划 / 设计</p>
        </div>
      </div>
    </div>
  </div>
  <DlsFooter />
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import { computed, nextTick, ref } from 'vue'
import { useRoute } from 'vue-router'
import DlsHeader from './DlsHeader.vue'
import DlsFooter from './DlsFooter.vue'
import FiberColorStrip from './FiberColorStrip.vue'
import WipBadge from '@/components/common/WipBadge.vue'
import { getWipPage, getWipTool, type WipEntry } from '@/config/wip'
import {
  PhBooks,
  PhCaretLeft,
  PhCaretRight,
  PhHeart,
  PhHouse,
  PhInfo,
  PhMagnifyingGlass,
  PhToolbox,
  PhX,
} from '@phosphor-icons/vue'
import { toolConfigs } from '@/tools/toolData'
import { professions } from '@/tools/toolTaxonomy'
import { usePageMotion } from '@/composables/usePageMotion'

const SIDEBAR_COLLAPSED_KEY = 'dls.sidebar.collapsed.v1'
const route = useRoute()
const searchQuery = ref('')
const searchInputRef = ref<HTMLInputElement | null>(null)
const toolCount = toolConfigs.length

// 转场进行中给页面区一个 aria-busy，读屏知道内容正在更换
const { running: motionRunning } = usePageMotion()
const motionBusy = computed(() => (motionRunning.value ? 'true' : 'false'))

function readCollapsed(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

// 首帧就定在正确宽度，避免刷新时先按展开渲染再滑到收起
const collapsed = ref(readCollapsed())

function persistCollapsed(value: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, value ? '1' : '0')
  } catch {
    /* localStorage 不可用时忽略 */
  }
}

function toggleSidebar(): void {
  collapsed.value = !collapsed.value
  persistCollapsed(collapsed.value)
  if (collapsed.value) searchQuery.value = ''
}

function expandForSearch(): void {
  collapsed.value = false
  persistCollapsed(false)
  void nextTick(() => searchInputRef.value?.focus())
}

const isMainActive = (path: string) =>
  path === '/' ? route.path === '/' : route.path === path || route.path.startsWith(`${path}/`)

const isProfessionActive = (key: string) => route.path === '/tools' && route.query.prof === key

const mainNav: { path: string; label: string; icon: Component; wip?: WipEntry }[] = [
  { path: '/', label: '首页', icon: PhHouse },
  { path: '/tools', label: '工具索引', icon: PhToolbox },
  { path: '/standards', label: '标准库', icon: PhBooks, wip: getWipPage('Standards') },
  { path: '/about', label: '关于', icon: PhInfo },
  { path: '/donate', label: '支持我', icon: PhHeart },
]

const filteredTools = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return []
  return toolConfigs.filter(
    (tool) =>
      tool.name.toLowerCase().includes(query) ||
      tool.description.toLowerCase().includes(query) ||
      tool.tags.some((tag) => tag.toLowerCase().includes(query)),
  )
})

const clearSearch = () => {
  searchQuery.value = ''
}
</script>

<style scoped>
.site-top {
  position: sticky;
  top: 0;
  z-index: 50;
  background-color: var(--color-base-100);
}

.drawer {
  min-height: calc(100dvh - 62px);
}

@media (min-width: 1024px) {
  .drawer-side {
    top: 62px;
    height: calc(100dvh - 62px);
  }
}

@media (max-width: 1023px) {
  .drawer-side {
    z-index: 60;
  }
}

.page-body {
  padding: 1rem;
}

@media (min-width: 1024px) {
  .page-body {
    padding: 1.5rem;
  }
}

/* 页脚紧贴抽屉底部，留白放在内容列内：侧栏背景可一直延伸到页脚，不会出现断口 */
.drawer-content {
  padding-bottom: 3rem;
}

.sidebar {
  display: flex;
  width: 13rem;
  min-height: 100%;
  flex-direction: column;
  align-items: stretch;
  background-color: var(--color-base-200);
  border-right: 1px solid var(--color-base-300);
  overflow: hidden;
  transition: width 120ms ease;
}

/* 标题行同时承担折叠入口：展开时在右端，收起时居中在 rail 图标列上 */
.sidebar-rail-head {
  display: flex;
  flex: 0 0 36px;
  align-items: center;
  justify-content: space-between;
  height: 36px;
  padding: 0 0.5rem 0 0.75rem;
}

.sidebar-rail-title {
  max-width: 8rem;
  overflow: hidden;
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  white-space: nowrap;
  opacity: 1;
  transition:
    max-width 120ms ease,
    opacity 120ms ease;
}

.sidebar-collapse {
  display: inline-flex;
  flex: 0 0 24px;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  color: var(--text-muted);
  background: transparent;
  border: 0;
  cursor: pointer;
}

.sidebar-collapse:hover {
  color: var(--color-primary);
}

.sidebar-collapse svg {
  width: 16px;
  height: 16px;
}

.sidebar-collapsed .sidebar {
  width: 3.5rem;
}

.sidebar-collapsed .sidebar-rail-head {
  justify-content: center;
  padding: 0;
}

.sidebar-collapsed .sidebar-rail-title {
  max-width: 0;
  opacity: 0;
}

.sidebar-collapsed .sidebar-search-wrap,
.sidebar-collapsed .sidebar-heading,
.sidebar-collapsed .sidebar-foot {
  display: none;
}

.sidebar-collapsed .nav-item {
  justify-content: center;
  gap: 0;
  padding: 0;
}

.sidebar-collapsed .nav-label {
  max-width: 0;
  opacity: 0;
}

/* 收起态只留图标：施工中徽标跟着标签一起收，避免挤出侧栏 */
.sidebar-collapsed .nav-wip {
  display: none;
}

.nav-wip {
  margin-left: auto;
  flex: none;
}

.sidebar-result-wip {
  margin-left: auto;
  flex: none;
}

.sidebar-search-wrap {
  position: relative;
  padding: 0 0.75rem 0.75rem;
  border-bottom: 1px solid var(--color-base-300);
}

.sidebar-search {
  position: relative;
  display: flex;
  align-items: center;
  border: 1px solid var(--color-base-300);
  background-color: var(--color-base-100);
}

.sidebar-search-icon {
  position: absolute;
  left: 0.5rem;
  width: 14px;
  height: 14px;
  color: var(--text-muted);
  pointer-events: none;
}

.sidebar-search-input {
  width: 100%;
  padding: 0.375rem 1.75rem 0.375rem 1.75rem;
  font-size: 12px;
  background: transparent;
  border: 0;
  outline: none;
  color: var(--color-base-content);
}

.sidebar-search-input::placeholder {
  color: var(--text-faint);
}

.sidebar-search-input::-webkit-search-cancel-button {
  display: none;
}

.sidebar-search-clear {
  position: absolute;
  right: 0.375rem;
  color: var(--text-muted);
}

.sidebar-search-clear:hover {
  color: var(--color-base-content);
}

.sidebar-results {
  position: absolute;
  top: calc(100% - 0.25rem);
  left: 0.75rem;
  right: 0.75rem;
  z-index: 60;
  background-color: var(--color-base-100);
  border: 1px solid var(--color-base-300);
}

.sidebar-results-list {
  max-height: 16rem;
  overflow-y: auto;
}

.sidebar-result {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.625rem;
  font-size: 12px;
  border-bottom: 1px solid var(--color-base-200);
}

.sidebar-result:hover {
  background-color: var(--color-base-200);
}

.sidebar-result-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar-empty {
  padding: 0.75rem;
  font-size: 12px;
  text-align: center;
  color: var(--text-muted);
}

.sidebar-nav {
  padding: 0.25rem 0;
  border-bottom: 1px solid var(--color-base-300);
}

.sidebar-heading {
  margin: 0;
  padding: 0.25rem 0.75rem 0.125rem;
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--text-muted);
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  height: 36px;
  padding: 0 0.75rem;
  font-size: 13px;
  color: color-mix(in oklab, var(--color-base-content) 80%, transparent);
  text-align: left;
}

.nav-item:hover {
  background-color: var(--color-base-100);
  color: var(--color-base-content);
}

.nav-item.nav-item-active {
  background-color: color-mix(in oklab, var(--color-primary) 8%, var(--color-base-200));
  box-shadow: inset 2px 0 0 var(--color-primary);
  color: var(--color-primary);
}

.nav-rail-search {
  appearance: none;
  border: 0;
  background: transparent;
  font-family: inherit;
  cursor: pointer;
}

/* 图标与专业短标共用 20px 视觉槽，避免收起后一大一小 */
.nav-icon {
  width: 16px;
  height: 16px;
  flex: 0 0 16px;
  margin: 0 2px;
}

.nav-label {
  max-width: 10rem;
  overflow: hidden;
  white-space: nowrap;
  opacity: 1;
  transition:
    max-width 120ms ease,
    opacity 120ms ease;
}

.nav-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  flex: 0 0 20px;
  font-size: 10px;
  line-height: 1;
  color: color-mix(in oklab, var(--color-base-content) 70%, transparent);
  border: 1px solid var(--color-base-300);
}

.sidebar-foot {
  margin-top: auto;
  padding: 0.75rem;
  font-size: 10px;
  line-height: 1.6;
  color: var(--text-muted);
}

.sidebar-foot-sub {
  margin-top: 0.125rem;
}

@media (max-width: 1023px) {
  .drawer .sidebar,
  .drawer.sidebar-collapsed .sidebar {
    width: 13rem;
  }

  .drawer .sidebar-rail-head {
    justify-content: flex-start;
    padding: 0 0.75rem;
  }

  .drawer .sidebar-rail-title {
    max-width: none;
    opacity: 1;
  }

  .drawer .sidebar-collapse {
    display: none;
  }

  .drawer .sidebar-search-wrap {
    display: block;
  }

  .drawer .sidebar-heading,
  .drawer .sidebar-foot {
    display: block;
  }

  .drawer .nav-item {
    justify-content: flex-start;
    gap: 0.5rem;
    padding: 0 0.75rem;
  }

  .drawer .nav-label {
    max-width: none;
    opacity: 1;
  }

  .drawer .nav-rail-search {
    display: none;
  }
}
</style>
