<template>
  <section class="standard-detail">
    <div v-if="loading" class="state-box" role="status">
      <span class="loading loading-spinner loading-md" />
      <span>正在加载…</span>
    </div>

    <div v-else-if="error" class="state-box state-error" role="alert">
      <p>{{ error }}</p>
      <div class="state-actions">
        <button class="btn btn-sm" type="button" @click="load">重试</button>
        <button class="btn btn-sm btn-ghost" type="button" @click="backToList">
          返回列表
        </button>
      </div>
    </div>

    <template v-else-if="detail">
      <nav class="crumb" aria-label="返回">
        <button class="btn btn-ghost btn-xs" type="button" @click="backToList">
          ← 返回列表
        </button>
        <span v-for="node in specialtyCrumbs" :key="node.path" class="crumb-node">
          {{ node.name }}
        </span>
      </nav>

      <header class="detail-head">
        <div class="head-main">
          <h1 class="code readout">{{ detail.code || '（无标准号）' }}</h1>
          <p class="title-cn">{{ detail.title_cn || '（无中文标题）' }}</p>
          <p v-if="detail.title_en" class="title-en">{{ detail.title_en }}</p>
        </div>
        <div class="head-badges">
          <span class="badge" :class="statusClass(detail.status)">{{ detail.status }}</span>
          <span class="badge badge-outline">{{ detail.type_name || detail.type_code }}</span>
        </div>
      </header>

      <div class="meta-grid">
        <div class="meta-item">
          <span class="meta-label">发布日期</span>
          <span class="readout">{{ detail.issued_date ?? '—' }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">实施日期</span>
          <span class="readout">{{ detail.effective_date ?? '—' }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">CCS</span>
          <span class="readout">{{ ccsText }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">ICS</span>
          <span class="readout">{{ icsText }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">归口单位</span>
          <span>{{ detail.owner || '—' }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">页数</span>
          <span class="readout">{{ detail.pages ?? '—' }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">国别</span>
          <span>{{ detail.country || '—' }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">数据时间</span>
          <span class="readout">{{ fetchedAt }}</span>
        </div>
      </div>

      <section v-if="detail.scope" class="block">
        <h2 class="block-title">适用范围</h2>
        <p class="scope-text">{{ detail.scope }}</p>
      </section>

      <section v-if="detail.drafting_units.length || detail.drafters.length" class="block">
        <h2 class="block-title">研制信息</h2>
        <dl class="kv">
          <template v-if="detail.drafting_units.length">
            <dt>起草单位</dt>
            <dd>{{ detail.drafting_units.join('、') }}</dd>
          </template>
          <template v-if="detail.drafters.length">
            <dt>起草人</dt>
            <dd>{{ detail.drafters.join('、') }}</dd>
          </template>
        </dl>
      </section>

      <section v-if="hasRelations" class="block">
        <h2 class="block-title">关联关系</h2>
        <dl class="kv">
          <template v-if="detail.replaces.length">
            <dt>代替</dt>
            <dd class="readout">{{ detail.replaces.join('、') }}</dd>
          </template>
          <template v-if="detail.replaced_by.length">
            <dt>被代替</dt>
            <dd class="readout">{{ detail.replaced_by.join('、') }}</dd>
          </template>
          <template v-if="detail.references.length">
            <dt>引用</dt>
            <dd class="readout">{{ detail.references.join('、') }}</dd>
          </template>
          <template v-if="detail.adopted.length">
            <dt>采用</dt>
            <dd class="readout">{{ detail.adopted.join('、') }}</dd>
          </template>
        </dl>
      </section>

      <section v-if="detail.tags.length" class="block">
        <h2 class="block-title">标签</h2>
        <div class="tag-list">
          <span v-for="tag in detail.tags" :key="tag.slug" class="badge badge-ghost badge-sm">
            {{ tag.name }}
          </span>
        </div>
      </section>

      <section v-if="detail.formats.length" class="block">
        <h2 class="block-title">版本</h2>
        <ul class="format-list">
          <li v-for="(format, index) in detail.formats" :key="index">
            <span>{{ format.lang || '—' }}</span>
            <span class="readout">{{ format.spec || '—' }}</span>
          </li>
        </ul>
      </section>

      <footer class="detail-foot">
        <a
          class="btn btn-sm btn-outline"
          href="https://www.cssn.net.cn/"
          target="_blank"
          rel="noopener noreferrer"
        >
          在 CSSN 查询
        </a>
        <button class="btn btn-sm" type="button" @click="copyCode">
          {{ copied ? '已复制' : '复制标准号' }}
        </button>
        <span class="foot-note">数据来源：中国标准服务网（仅元数据，不含全文）</span>
      </footer>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSeo } from '@/composables/useSeo'
import { fetchStandard, type StandardDetail } from '@/api/standards'
import { createRequestGate, describeFetchError } from '@/utils/fetchWithTimeout'

const route = useRoute()
const router = useRouter()
const gate = createRequestGate()

const loading = ref(false)
const error = ref('')
const detail = ref<StandardDetail | null>(null)
const copied = ref(false)

const sourceId = computed(() => String(route.params.sourceId ?? ''))

useSeo({
  title: detail.value ? `${detail.value.code || '标准详情'}` : '标准详情',
  description: detail.value?.title_cn || '通信工程标准详情',
  path: `/standards/${sourceId.value}`,
})

const ccsText = computed(() => {
  const list = detail.value?.ccs_list ?? []
  if (list.length) return list.join('、')
  return detail.value?.ccs_code || '—'
})

const icsText = computed(() => {
  const list = detail.value?.ics_list ?? []
  if (list.length) return list.join('、')
  return detail.value?.ics_code || '—'
})

const fetchedAt = computed(() => {
  const value = detail.value?.fetched_at
  if (!value) return '—'
  return value.replace('T', ' ').slice(0, 16)
})

const specialtyCrumbs = computed(() => {
  const list = detail.value?.specialties ?? []
  const primary = list.find((item) => item.is_primary) ?? list[0]
  if (!primary) return []
  if (primary.breadcrumb?.length) return primary.breadcrumb
  const names = primary.path.split('/')
  return names.map((slug, index) => ({
    path: names.slice(0, index + 1).join('/'),
    name: slug,
  }))
})

const hasRelations = computed(() => {
  const d = detail.value
  if (!d) return false
  return (
    d.replaces.length > 0 ||
    d.replaced_by.length > 0 ||
    d.references.length > 0 ||
    d.adopted.length > 0
  )
})

function statusClass(status: string): string {
  if (status === '现行') return 'badge-success'
  if (status === '作废' || status === '废止') return 'badge-error'
  if (status === '被代替') return 'badge-warning'
  return 'badge-ghost'
}

async function load(): Promise<void> {
  if (!sourceId.value) return
  const signal = gate.begin()
  loading.value = true
  error.value = ''
  try {
    const data = await fetchStandard(sourceId.value, signal)
    if (signal.aborted) return
    detail.value = data
  } catch (err) {
    if (signal.aborted) return
    error.value = describeFetchError(err, '/api/standards')
    detail.value = null
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

function backToList(): void {
  void router.push({ name: 'Standards' })
}

async function copyCode(): Promise<void> {
  const code = detail.value?.code
  if (!code) return
  try {
    await navigator.clipboard.writeText(code)
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 1500)
  } catch {
    copied.value = false
  }
}

watch(sourceId, load, { immediate: true })
onUnmounted(() => gate.abort())
</script>

<style scoped>
.standard-detail {
  padding: 1.5rem 1rem 3rem;
  max-width: 900px;
  margin: 0 auto;
}

.crumb {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8rem;
  opacity: 0.8;
  margin-bottom: 0.75rem;
}

.crumb-node::before {
  content: '/';
  margin-right: 0.5rem;
  opacity: 0.4;
}

.detail-head {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  justify-content: space-between;
  align-items: flex-start;
  border-bottom: 1px solid var(--color-base-300);
  padding-bottom: 1rem;
}

.code {
  font-size: 1.4rem;
  font-weight: 600;
}

.title-cn {
  font-size: 1.1rem;
  margin-top: 0.25rem;
}

.title-en {
  font-size: 0.8rem;
  opacity: 0.6;
  margin-top: 0.2rem;
}

.head-badges {
  display: flex;
  gap: 0.4rem;
  flex-wrap: wrap;
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 0.75rem 1.25rem;
  padding: 1rem 0;
  border-bottom: 1px solid var(--color-base-300);
}

.meta-item {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  font-size: 0.85rem;
}

.meta-label {
  font-size: 0.7rem;
  opacity: 0.55;
}

.block {
  padding: 1.1rem 0;
  border-bottom: 1px solid var(--color-base-300);
}

.block-title {
  font-size: 0.85rem;
  font-weight: 600;
  opacity: 0.75;
  margin-bottom: 0.5rem;
}

.scope-text {
  line-height: 1.8;
  font-size: 0.92rem;
  white-space: pre-wrap;
}

.kv {
  display: grid;
  grid-template-columns: 5rem 1fr;
  gap: 0.4rem 0.75rem;
  font-size: 0.88rem;
}

.kv dt {
  opacity: 0.55;
}

.kv dd {
  margin: 0;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.format-list {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.85rem;
}

.format-list li {
  display: flex;
  gap: 1rem;
}

.detail-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding-top: 1.25rem;
}

.foot-note {
  font-size: 0.72rem;
  opacity: 0.5;
}

.state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 1rem;
  opacity: 0.75;
}

.state-error {
  color: var(--color-error);
}

.state-actions {
  display: flex;
  gap: 0.5rem;
}
</style>
