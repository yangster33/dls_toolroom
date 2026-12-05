<template>
  <div class="table-wrap">
    <table class="std-table">
      <thead>
        <tr>
          <th class="col-check">
            <input
              class="checkbox checkbox-xs"
              type="checkbox"
              :checked="allSelected"
              :indeterminate="someSelected && !allSelected"
              aria-label="全选当前页"
              @change="emit('togglePage')"
            />
          </th>
          <th class="col-code">
            <button class="sort-btn" type="button" @click="emit('sort', 'code')">
              标准号
              <span v-if="sort === 'code'" class="sort-mark">{{ dir === 'asc' ? '↑' : '↓' }}</span>
            </button>
          </th>
          <th class="col-title">
            <button class="sort-btn" type="button" @click="emit('sort', 'title')">
              标题
              <span v-if="sort === 'title'" class="sort-mark">{{ dir === 'asc' ? '↑' : '↓' }}</span>
            </button>
          </th>
          <th class="col-status">
            <button class="sort-btn" type="button" @click="emit('sort', 'status')">
              状态
              <span v-if="sort === 'status'" class="sort-mark">{{
                dir === 'asc' ? '↑' : '↓'
              }}</span>
            </button>
          </th>
          <th class="col-level">
            <button class="sort-btn" type="button" @click="emit('sort', 'level')">
              层级 / 性质
              <span v-if="sort === 'level'" class="sort-mark">{{ dir === 'asc' ? '↑' : '↓' }}</span>
            </button>
          </th>
          <th class="col-date">
            <button class="sort-btn" type="button" @click="emit('sort', 'effective')">
              有效日期
              <span v-if="sort === 'effective'" class="sort-mark">{{
                dir === 'asc' ? '↑' : '↓'
              }}</span>
            </button>
          </th>
          <th class="col-spec">专业</th>
          <th class="col-tags">标签</th>
          <th class="col-review">复核</th>
          <th class="col-add" />
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.id"
          class="std-row"
          :class="{ selected: selected.has(row.id) }"
          tabindex="0"
          @click="emit('open', row.id)"
          @keydown.enter="emit('open', row.id)"
        >
          <td class="col-check" @click.stop>
            <input
              class="checkbox checkbox-xs"
              type="checkbox"
              :checked="selected.has(row.id)"
              :aria-label="`选择 ${row.code}`"
              @change="emit('toggle', row.id)"
            />
          </td>
          <td class="col-code">
            <span class="code-text">{{ displayCode(row.code) }}</span>
            <span v-if="row.kind === '修改单'" class="kind-badge">修改单</span>
          </td>
          <td class="col-title">
            <span class="title-cn">{{ displayTitle(row.title) }}</span>
            <span v-if="row.titleEn" class="title-en">{{ row.titleEn }}</span>
          </td>
          <td class="col-status">
            <span class="std-status" :class="statusBadgeClass(row.status)">{{ row.status }}</span>
          </td>
          <td class="col-level">
            <span class="level-text">{{ row.level }}</span>
            <span class="nature-badge" :class="natureBadgeClass(row.nature)">{{ row.nature }}</span>
          </td>
          <td class="col-date mono std-date-strong">{{ formatDate(row.effective) }}</td>
          <td class="col-spec">
            <span v-for="name in specNames(row).slice(0, 2)" :key="name" class="spec-pill">
              {{ name }}
            </span>
            <span v-if="specNames(row).length === 0" class="muted">未分类</span>
          </td>
          <td class="col-tags">
            <TagChip
              v-for="key in row.tags.slice(0, 2)"
              :key="key"
              :tag-key="key"
              :tag-by-key="dataset.tagByKey"
            />
            <span v-if="row.tags.length > 2" class="more-tags">+{{ row.tags.length - 2 }}</span>
            <span v-if="row.tags.length === 0" class="muted">—</span>
          </td>
          <td class="col-review">
            <ReviewBadge :reasons="row.review" @click="emit('review', row.id)" />
            <span v-if="row.review.length === 0" class="muted">—</span>
          </td>
          <td class="col-add" @click.stop>
            <button
              class="add-btn"
              type="button"
              :disabled="cartIds.has(row.id)"
              :title="cartIds.has(row.id) ? '已在引用篮' : '加入引用篮'"
              @click="emit('add', row.id)"
            >
              {{ cartIds.has(row.id) ? '已加入' : '+ 引用' }}
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="card-list">
    <article
      v-for="row in rows"
      :key="row.id"
      class="std-card"
      :class="{ selected: selected.has(row.id) }"
      tabindex="0"
      @click="emit('open', row.id)"
      @keydown.enter="emit('open', row.id)"
    >
      <div class="card-top">
        <input
          class="checkbox checkbox-xs"
          type="checkbox"
          :checked="selected.has(row.id)"
          :aria-label="`选择 ${row.code}`"
          @click.stop
          @change="emit('toggle', row.id)"
        />
        <span class="card-code">{{ displayCode(row.code) }}</span>
        <span class="std-status" :class="statusBadgeClass(row.status)">{{ row.status }}</span>
        <ReviewBadge
          v-if="row.review.length"
          :reasons="row.review"
          compact
          @click="emit('review', row.id)"
        />
      </div>
      <h3 class="card-title">{{ displayTitle(row.title) }}</h3>
      <p class="card-meta">
        {{ row.level }} · {{ row.nature }} · 有效 {{ formatDate(row.effective) }}
      </p>
      <div class="card-tags">
        <span v-for="name in specNames(row).slice(0, 2)" :key="name" class="spec-pill">{{
          name
        }}</span>
        <TagChip
          v-for="key in row.tags.slice(0, 2)"
          :key="key"
          :tag-key="key"
          :tag-by-key="dataset.tagByKey"
        />
      </div>
      <div class="card-actions" @click.stop>
        <button
          class="add-btn"
          type="button"
          :disabled="cartIds.has(row.id)"
          @click="emit('add', row.id)"
        >
          {{ cartIds.has(row.id) ? '已在引用篮' : '+ 加入引用篮' }}
        </button>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  displayCode,
  displayTitle,
  formatDate,
  natureBadgeClass,
  statusBadgeClass,
} from '../constants'
import type { PreparedDataset, SortDirection, SortKey, StandardRow } from '../types'
import ReviewBadge from './ReviewBadge.vue'
import TagChip from './TagChip.vue'

const props = defineProps<{
  rows: readonly StandardRow[]
  dataset: PreparedDataset
  selected: ReadonlySet<string>
  cartIds: ReadonlySet<string>
  sort: SortKey
  dir: SortDirection
}>()

const emit = defineEmits<{
  open: [id: string]
  toggle: [id: string]
  togglePage: []
  add: [id: string]
  review: [id: string]
  sort: [key: SortKey]
}>()

const allSelected = computed(
  () => props.rows.length > 0 && props.rows.every((row) => props.selected.has(row.id)),
)
const someSelected = computed(() => props.rows.some((row) => props.selected.has(row.id)))

function specNames(row: StandardRow): string[] {
  return row.specs
    .map((path) => props.dataset.specialtyByPath.get(path)?.name)
    .filter((name): name is string => Boolean(name))
}
</script>

<style scoped>
.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--color-base-300);
  border-radius: 0.125rem;
  background: var(--color-base-100);
}

.std-table {
  width: 100%;
  min-width: 980px;
  border-collapse: collapse;
  font-size: 0.78rem;
}

.std-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--color-base-200);
  border-bottom: 1px solid var(--color-base-300);
  padding: 0.5rem 0.45rem;
  text-align: left;
  font-weight: 600;
  font-size: 0.7rem;
  letter-spacing: 0.03em;
  white-space: nowrap;
}

.std-row {
  cursor: pointer;
  border-bottom: 1px solid color-mix(in srgb, var(--color-base-300) 60%, transparent);
}

.std-row:hover,
.std-row:focus-visible {
  background: color-mix(in srgb, var(--color-primary) 5%, transparent);
}

.std-row.selected {
  background: color-mix(in srgb, var(--color-primary) 9%, transparent);
}

.std-row td {
  padding: 0.5rem 0.45rem;
  vertical-align: top;
}

.col-check {
  width: 2rem;
  text-align: center;
}

.col-code {
  width: 9.5rem;
}

.col-title {
  min-width: 16rem;
}

.col-status {
  width: 4.5rem;
}

.col-level {
  width: 8rem;
}

.col-date {
  width: 6.8rem;
}

.col-spec {
  width: 8.5rem;
}

.col-tags {
  width: 10rem;
}

.col-review {
  width: 4rem;
}

.col-add {
  width: 4.5rem;
  text-align: right;
}

.sort-btn {
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  padding: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
}

.sort-mark {
  color: var(--color-primary);
  font-size: 0.62rem;
}

.code-text {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.76rem;
  word-break: break-all;
}

.kind-badge {
  display: inline-block;
  margin-left: 0.25rem;
  padding: 0 0.25rem;
  border: 1px solid var(--color-warning);
  border-radius: 0.125rem;
  color: var(--color-warning);
  font-size: 0.6rem;
  vertical-align: middle;
}

.title-cn {
  display: block;
  line-height: 1.45;
  word-break: break-word;
}

.title-en {
  display: block;
  margin-top: 0.12rem;
  font-size: 0.66rem;
  opacity: 0.5;
  line-height: 1.35;
}

.level-text {
  display: block;
  font-size: 0.7rem;
  opacity: 0.8;
}

.nature-badge {
  display: inline-block;
  margin-top: 0.15rem;
  padding: 0 0.25rem;
  border: 1px solid currentColor;
  border-radius: 0.125rem;
  font-size: 0.6rem;
  opacity: 0.75;
}

.spec-pill {
  display: inline-block;
  max-width: 7.5rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
  border: 1px solid var(--color-base-300);
  border-radius: 0.125rem;
  padding: 0 0.25rem;
  margin: 0 0.15rem 0.15rem 0;
  font-size: 0.62rem;
}

.muted {
  font-size: 0.66rem;
  opacity: 0.4;
}

.more-tags {
  font-size: 0.62rem;
  opacity: 0.45;
}

.add-btn {
  border: 1px solid var(--color-primary);
  color: var(--color-primary);
  background: transparent;
  border-radius: 0.125rem;
  padding: 0.15rem 0.35rem;
  font-size: 0.66rem;
  cursor: pointer;
  white-space: nowrap;
}

.add-btn:hover:not(:disabled) {
  background: var(--color-primary);
  color: var(--color-primary-content);
}

.add-btn:disabled {
  cursor: default;
  opacity: 0.45;
  border-color: var(--color-base-300);
  color: var(--color-base-content);
}

.card-list {
  display: none;
}

@media (max-width: 720px) {
  .table-wrap {
    display: none;
  }

  .card-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .std-card {
    border: 1px solid var(--color-base-300);
    background: var(--color-base-100);
    padding: 0.6rem 0.7rem;
    cursor: pointer;
  }

  .std-card.selected {
    border-color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 6%, var(--color-base-100));
  }

  .card-top {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex-wrap: wrap;
  }

  .card-code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.76rem;
    margin-right: auto;
  }

  .card-title {
    margin: 0.35rem 0 0.25rem;
    font-size: 0.86rem;
    line-height: 1.45;
    font-weight: 600;
  }

  .card-meta {
    margin: 0;
    font-size: 0.68rem;
    opacity: 0.6;
  }

  .card-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.2rem;
    margin-top: 0.35rem;
  }

  .card-actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 0.45rem;
  }
}
</style>
