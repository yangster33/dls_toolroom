<template>
  <Teleport to="body">
    <div v-if="open" class="cart-overlay" @click.self="emit('close')">
      <aside
        class="cart-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="引用篮"
        @keydown.esc="emit('close')"
      >
        <header class="cart-head">
          <div>
            <h2>引用篮 <span class="cart-sub">购物车</span></h2>
            <p class="cart-count">共 {{ store.count }} 项 · 已选 {{ selectedCount }}</p>
          </div>
          <button class="icon-btn" type="button" aria-label="关闭引用篮" @click="emit('close')">
            ×
          </button>
        </header>

        <div v-if="missingIds.length" class="cart-warning">
          <span>{{ missingIds.length }} 项在当前数据包中已失效。</span>
          <button class="link-btn" type="button" @click="pruneMissing">清理失效</button>
        </div>

        <div class="cart-toolbar">
          <label class="toolbar-item">
            排序
            <select v-model="cartSort" class="select select-bordered select-xs" @change="applySort">
              <option value="manual">手动顺序</option>
              <option value="category">标准类型</option>
              <option value="code">标准号</option>
              <option value="effective">有效日期</option>
              <option value="added">加入时间</option>
            </select>
          </label>
          <button class="toolbar-btn" type="button" @click="emit('type-order')">类型顺序</button>
          <button class="toolbar-btn" type="button" @click="toggleAll">
            {{ allSelected ? '取消全选' : '全选' }}
          </button>
          <button
            class="toolbar-btn danger"
            type="button"
            :disabled="selectedCount === 0"
            @click="removeSelected"
          >
            删除选中
          </button>
          <button class="toolbar-btn" type="button" @click="triggerImport">导入</button>
          <button class="toolbar-btn" type="button" @click="exportJsonFile">导出 JSON</button>
          <button
            class="toolbar-btn danger"
            type="button"
            :disabled="store.count === 0"
            @click="clearCart"
          >
            清空
          </button>
          <input
            ref="fileInput"
            class="hidden-input"
            type="file"
            accept="application/json,.json"
            @change="onImportFile"
          />
        </div>

        <div v-if="store.count === 0" class="cart-empty">
          <p>引用篮是空的。</p>
          <p class="cart-empty-hint">在标准列表或详情页点击“+ 引用”，把要引用的标准选进来。</p>
        </div>

        <div v-else class="cart-list">
          <draggable
            v-model="orderedItems"
            item-key="id"
            handle=".drag-handle"
            :animation="150"
            ghost-class="cart-ghost"
            @end="onDragEnd"
          >
            <template #item="{ element, index }">
              <article class="cart-item" :class="{ selected: isSelected(element.id) }">
                <div class="cart-item-main">
                  <input
                    class="checkbox checkbox-xs"
                    type="checkbox"
                    :checked="isSelected(element.id)"
                    :aria-label="`选择 ${element.id}`"
                    @change="toggleItem(element.id)"
                  />
                  <span class="drag-handle" role="button" tabindex="0" aria-label="拖拽排序">
                    ⠿
                  </span>
                  <span class="cart-index">{{ index + 1 }}</span>
                  <button class="item-title" type="button" @click="emit('open-item', element.id)">
                    <span class="item-code">{{ codeOf(element.id) }}</span>
                    <span class="item-name">{{ titleOf(element.id) }}</span>
                  </button>
                  <ReviewBadge
                    v-if="rowOf(element.id)?.review.length"
                    :reasons="rowOf(element.id)?.review ?? []"
                    compact
                  />
                  <button
                    class="icon-btn small"
                    type="button"
                    aria-label="删除"
                    @click="removeOne(element.id)"
                  >
                    ×
                  </button>
                </div>
                <div class="cart-item-meta">
                  <span
                    v-if="rowOf(element.id)"
                    class="std-status std-status--sm"
                    :class="statusBadgeClass(statusOf(element.id))"
                  >
                    {{ statusOf(element.id) }}
                  </span>
                  <span v-if="rowOf(element.id)" class="meta-date">
                    有效 {{ effectiveOf(element.id) }}
                  </span>
                  <div class="reorder-btns">
                    <button
                      class="tiny-btn"
                      type="button"
                      :disabled="index === 0"
                      aria-label="上移"
                      @click="moveItem(element.id, -1)"
                    >
                      ↑
                    </button>
                    <button
                      class="tiny-btn"
                      type="button"
                      :disabled="index === store.items.length - 1"
                      aria-label="下移"
                      @click="moveItem(element.id, 1)"
                    >
                      ↓
                    </button>
                  </div>
                </div>
                <input
                  v-model="element.note"
                  class="input input-bordered input-xs note-input"
                  type="text"
                  maxlength="200"
                  placeholder="备注（随导出输出，可选）"
                  @change="store.setNote(element.id, element.note)"
                />
              </article>
            </template>
          </draggable>
        </div>

        <footer class="cart-foot">
          <span class="foot-count">已选 {{ selectedCount }} / 共 {{ store.count }}</span>
          <div class="foot-actions">
            <button
              class="btn btn-sm"
              type="button"
              :disabled="store.count === 0"
              @click="
                emit(
                  'export',
                  'all',
                  store.items.map((item) => item.id),
                )
              "
            >
              导出全部
            </button>
            <button
              class="btn btn-sm btn-primary"
              type="button"
              :disabled="selectedCount === 0"
              @click="emit('export', 'selected', [...selectedIds])"
            >
              导出选中
            </button>
          </div>
        </footer>
      </aside>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import draggable from 'vuedraggable'
import { downloadBlob } from '@/utils/download'
import { useToast } from '@/composables/useToast'
import { displayCode, displayTitle, formatDate, statusBadgeClass } from '../constants'
import { useStandardsCartStore } from '../stores/cart'
import { useStandardTypeOrderStore } from '../stores/typeOrder'
import type { PreparedDataset, StandardRow } from '../types'
import ReviewBadge from './ReviewBadge.vue'

const props = defineProps<{
  open: boolean
  dataset: PreparedDataset
}>()

const emit = defineEmits<{
  close: []
  export: [scope: 'selected' | 'all', ids: string[]]
  'open-item': [id: string]
  'type-order': []
}>()

const store = useStandardsCartStore()
const typeOrderStore = useStandardTypeOrderStore()
const toast = useToast()
const selectedIds = ref<Set<string>>(new Set())
const cartSort = ref<'manual' | 'code' | 'effective' | 'added' | 'category'>('manual')
const fileInput = ref<HTMLInputElement | null>(null)
const validIds = computed(() => new Set(props.dataset.rows.map((row) => row.id)))
const missingIds = computed(() => store.missingIds(validIds.value))
const selectedCount = computed(() => selectedIds.value.size)
const allSelected = computed(
  () => store.items.length > 0 && store.items.every((item) => selectedIds.value.has(item.id)),
)

const orderedItems = computed({
  get: () => store.items,
  set: (value: typeof store.items) => store.setOrder(value.map((item) => item.id)),
})

function rowOf(id: string): StandardRow | undefined {
  return props.dataset.byId.get(id)
}

function codeOf(id: string): string {
  return displayCode(rowOf(id)?.code ?? '')
}

function titleOf(id: string): string {
  return displayTitle(rowOf(id)?.title ?? '')
}

function statusOf(id: string): string {
  return rowOf(id)?.status ?? '未知'
}

function effectiveOf(id: string): string {
  return formatDate(rowOf(id)?.effective ?? null)
}

function isSelected(id: string): boolean {
  return selectedIds.value.has(id)
}

function toggleItem(id: string): void {
  const next = new Set(selectedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedIds.value = next
}

function toggleAll(): void {
  selectedIds.value = allSelected.value ? new Set() : new Set(store.items.map((item) => item.id))
}

function applySort(): void {
  if (cartSort.value === 'manual') return
  store.sortBy(cartSort.value, props.dataset.byId, typeOrderStore.order)
  toast.success('已按当前规则重排引用篮')
}

watch(
  () => typeOrderStore.order,
  () => {
    if (cartSort.value === 'category') {
      store.sortBy('category', props.dataset.byId, typeOrderStore.order)
    }
  },
  { deep: true },
)

function onDragEnd(): void {
  cartSort.value = 'manual'
  store.setOrder(store.items.map((item) => item.id))
}

function moveItem(id: string, delta: number): void {
  store.move(id, delta)
  cartSort.value = 'manual'
}

function removeOne(id: string): void {
  store.remove([id])
  const next = new Set(selectedIds.value)
  next.delete(id)
  selectedIds.value = next
}

function removeSelected(): void {
  const removed = store.remove([...selectedIds.value])
  selectedIds.value = new Set()
  if (removed) toast.success(`已移除 ${removed} 项`)
}

function clearCart(): void {
  if (!window.confirm('确定清空引用篮？')) return
  store.clear()
  selectedIds.value = new Set()
  toast.success('引用篮已清空')
}

function pruneMissing(): void {
  const removed = store.pruneMissing(validIds.value)
  const next = new Set([...selectedIds.value].filter((id) => validIds.value.has(id)))
  selectedIds.value = next
  toast.success(`已清理 ${removed} 项失效记录`)
}

function exportJsonFile(): void {
  const text = store.exportJson()
  downloadBlob(
    new Blob([text], { type: 'application/json;charset=utf-8' }),
    `标准库引用篮_${new Date().toISOString().slice(0, 10)}.json`,
  )
}

function triggerImport(): void {
  fileInput.value?.click()
}

async function onImportFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const text = await file.text()
    const result = store.importJson(text, validIds.value)
    const parts = [`新增 ${result.added} 项`]
    if (result.skipped) parts.push(`跳过 ${result.skipped}`)
    if (result.invalid) parts.push(`无效 ${result.invalid}`)
    if (result.overflow) parts.push(`超上限 ${result.overflow}`)
    if (result.missing.length) parts.push(`失效 ${result.missing.length}`)
    toast.success(parts.join('，'))
    selectedIds.value = new Set(store.items.map((item) => item.id))
  } catch {
    toast.error('导入失败：请检查 JSON 文件格式')
  }
}

watch(
  () => props.open,
  (open) => {
    document.body.style.overflow = open ? 'hidden' : ''
    if (!open) return
    store.setBundleId(props.dataset.meta.bundleId)
    selectedIds.value = new Set(store.items.map((item) => item.id))
  },
)

watch(
  () => store.items.length,
  () => {
    const existing = new Set(store.items.map((item) => item.id))
    selectedIds.value = new Set([...selectedIds.value].filter((id) => existing.has(id)))
  },
)

onUnmounted(() => {
  document.body.style.overflow = ''
})
</script>

<style scoped>
.cart-overlay {
  position: fixed;
  inset: 0;
  z-index: 80;
  background: rgb(0 0 0 / 35%);
  display: flex;
  justify-content: flex-end;
}

.cart-drawer {
  width: min(460px, 100vw);
  height: 100%;
  background: var(--color-base-100);
  border-left: 1px solid var(--color-base-300);
  display: flex;
  flex-direction: column;
  box-shadow: -12px 0 40px rgb(0 0 0 / 18%);
}

.cart-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 1rem 1rem 0.75rem;
  border-bottom: 1px solid var(--color-base-300);
}

.cart-head h2 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.cart-sub {
  font-size: 0.68rem;
  font-weight: 400;
  opacity: 0.5;
  margin-left: 0.25rem;
}

.cart-count {
  margin: 0.2rem 0 0;
  font-size: 0.7rem;
  opacity: 0.6;
}

.icon-btn {
  border: 0;
  background: transparent;
  font-size: 1.4rem;
  line-height: 1;
  cursor: pointer;
  color: inherit;
  opacity: 0.6;
  padding: 0 0.2rem;
}

.icon-btn:hover {
  opacity: 1;
}

.icon-btn.small {
  font-size: 1rem;
}

.cart-warning {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.45rem 1rem;
  background: color-mix(in srgb, var(--color-warning) 12%, transparent);
  color: var(--color-warning);
  font-size: 0.72rem;
}

.link-btn {
  border: 0;
  background: transparent;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
  font-size: 0.7rem;
}

.cart-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem;
  padding: 0.55rem 1rem;
  border-bottom: 1px solid var(--color-base-300);
  font-size: 0.7rem;
}

.toolbar-item {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  opacity: 0.8;
  white-space: nowrap;
}

.toolbar-btn {
  border: 1px solid var(--color-base-300);
  background: transparent;
  color: inherit;
  border-radius: 0.125rem;
  padding: 0.1rem 0.4rem;
  font-size: 0.68rem;
  cursor: pointer;
}

.toolbar-btn:hover:not(:disabled) {
  border-color: var(--color-primary);
  color: var(--color-primary);
}

.toolbar-btn.danger {
  color: var(--color-error);
}

.hidden-input {
  display: none;
}

.cart-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  padding: 2rem 1rem;
  font-size: 0.85rem;
  opacity: 0.6;
}

.cart-empty-hint {
  font-size: 0.72rem;
  text-align: center;
}

.cart-list {
  flex: 1;
  overflow: auto;
  padding: 0.6rem 0.75rem;
}

.cart-item {
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  padding: 0.5rem 0.55rem;
  margin-bottom: 0.5rem;
}

.cart-item.selected {
  border-color: color-mix(in srgb, var(--color-primary) 55%, var(--color-base-300));
}

.cart-item-main {
  display: flex;
  align-items: flex-start;
  gap: 0.35rem;
}

.drag-handle {
  cursor: grab;
  opacity: 0.45;
  font-size: 0.9rem;
  user-select: none;
  touch-action: none;
}

.cart-index {
  width: 1.3rem;
  text-align: right;
  font-size: 0.66rem;
  opacity: 0.5;
  font-variant-numeric: tabular-nums;
}

.item-title {
  flex: 1;
  min-width: 0;
  text-align: left;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 0;
}

.item-code {
  display: block;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.72rem;
}

.item-name {
  display: block;
  margin-top: 0.1rem;
  font-size: 0.76rem;
  line-height: 1.4;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.cart-item-meta {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin: 0.35rem 0 0 3.2rem;
  font-size: 0.66rem;
  opacity: 0.7;
}

.meta-date {
  font-variant-numeric: tabular-nums;
}

.reorder-btns {
  margin-left: auto;
  display: flex;
  gap: 0.15rem;
}

.tiny-btn {
  border: 1px solid var(--color-base-300);
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 0.62rem;
  line-height: 1.2;
  padding: 0 0.2rem;
}

.tiny-btn:disabled {
  opacity: 0.3;
  cursor: default;
}

.note-input {
  width: calc(100% - 3.2rem);
  margin: 0.4rem 0 0 3.2rem;
  font-size: 0.68rem;
}

.cart-ghost {
  opacity: 0.4;
  border-style: dashed;
}

.cart-foot {
  border-top: 1px solid var(--color-base-300);
  padding: 0.75rem 1rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.foot-count {
  font-size: 0.7rem;
  opacity: 0.6;
}

.foot-actions {
  display: flex;
  gap: 0.4rem;
}

@media (max-width: 640px) {
  .cart-overlay {
    align-items: flex-end;
  }

  .cart-drawer {
    width: 100%;
    height: min(88vh, 760px);
    border-left: 0;
    border-top: 1px solid var(--color-base-300);
  }
}
</style>
