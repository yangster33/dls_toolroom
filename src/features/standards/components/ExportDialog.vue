<template>
  <Teleport to="body">
    <div v-if="open" class="export-overlay" @click.self="closeIfIdle">
      <section
        class="export-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="导出引用清单"
        @keydown.esc="closeIfIdle"
      >
        <header class="export-head">
          <div>
            <h2>导出引用清单</h2>
            <p>{{ scopeLabel }} · {{ rows.length }} 项</p>
          </div>
          <button class="icon-btn" type="button" aria-label="关闭" @click="closeIfIdle">×</button>
        </header>

        <div v-if="rows.length === 0" class="export-empty">
          没有可导出的标准，请先在引用篮中勾选。
        </div>

        <template v-else>
          <div class="format-tabs" role="tablist" aria-label="导出格式">
            <button
              v-for="item in FORMATS"
              :key="item.value"
              class="format-tab"
              type="button"
              role="tab"
              :aria-selected="format === item.value"
              :class="{ active: format === item.value }"
              @click="format = item.value"
            >
              <strong>{{ item.label }}</strong>
              <span>{{ item.hint }}</span>
            </button>
          </div>

          <div class="export-body">
            <template v-if="format === 'text'">
              <label class="field">
                <span>引用格式</span>
                <select v-model="templateId" class="select select-bordered select-sm">
                  <option v-for="template in TEXT_TEMPLATES" :key="template.id" :value="template.id">
                    {{ template.label }}
                  </option>
                </select>
              </label>
              <p class="field-hint">
                {{ TEXT_TEMPLATES.find((item) => item.id === templateId)?.description }}
              </p>
              <label v-if="templateId === 'custom'" class="field">
                <span>自定义模板</span>
                <textarea
                  v-model="customTemplate"
                  class="textarea textarea-bordered custom-template"
                  rows="3"
                />
              </label>
              <p v-if="templateId === 'custom'" class="field-hint">
                可用：{{ CUSTOM_TEMPLATE_TOKENS }}
              </p>
              <label class="check-line">
                <input v-model="includeNotes" class="checkbox checkbox-xs" type="checkbox" />
                <span>包含每项备注</span>
              </label>
              <textarea
                class="preview"
                readonly
                :value="textPreview"
                aria-label="导出预览"
              />
              <div class="preview-actions">
                <button class="btn btn-sm" type="button" @click="copyPreview">复制到剪贴板</button>
                <span class="preview-count">{{ textPreview.length }} 字符</span>
              </div>
            </template>

            <template v-else-if="format === 'docx'">
              <label class="field">
                <span>文档标题</span>
                <input v-model="docTitle" class="input input-bordered input-sm" type="text" />
              </label>
              <div class="option-grid">
                <label class="check-line">
                  <input v-model="includeNotes" class="checkbox checkbox-xs" type="checkbox" />
                  <span>包含备注</span>
                </label>
                <label class="check-line">
                  <input v-model="includeScope" class="checkbox checkbox-xs" type="checkbox" />
                  <span>包含适用范围</span>
                </label>
                <label class="check-line">
                  <input v-model="includeReview" class="checkbox checkbox-xs" type="checkbox" />
                  <span>包含复核标记</span>
                </label>
                <label class="check-line">
                  <input v-model="groupBySpecialty" class="checkbox checkbox-xs" type="checkbox" />
                  <span>按专业分组</span>
                </label>
              </div>
              <div class="format-note">
                版式：A4 参考文献列表；标题 + 生成信息 + 编号条目 + 悬挂缩进 + 页码。
              </div>
            </template>

            <template v-else>
              <div class="option-grid">
                <label class="check-line">
                  <input v-model="includeNotes" class="checkbox checkbox-xs" type="checkbox" />
                  <span>包含备注</span>
                </label>
                <label class="check-line">
                  <input v-model="includeScope" class="checkbox checkbox-xs" type="checkbox" />
                  <span>包含适用范围</span>
                </label>
                <label class="check-line">
                  <input v-model="includeReview" class="checkbox checkbox-xs" type="checkbox" />
                  <span>包含数据标记</span>
                </label>
                <label class="check-line">
                  <input v-model="includeStats" class="checkbox checkbox-xs" type="checkbox" />
                  <span>附加统计 sheet</span>
                </label>
              </div>
              <div class="format-note">
                工作表：引用清单（冻结表头、筛选、标准号超链接）+ 说明
                {{ includeStats ? ' + 统计' : '' }}。
              </div>
            </template>

            <p v-if="error" class="export-error" role="alert">{{ error }}</p>
            <div v-if="exporting" class="export-progress">
              <progress class="progress progress-primary" :value="progress * 100" max="100" />
              <span>{{ Math.round(progress * 100) }}%</span>
            </div>
          </div>

          <footer class="export-foot">
            <label class="filename-field">
              <span>文件名</span>
              <input v-model="filenameBase" class="input input-bordered input-sm" type="text" />
              <span class="ext">{{ extension }}</span>
            </label>
            <div class="foot-actions">
              <button class="btn btn-sm btn-ghost" type="button" @click="closeIfIdle">
                取消
              </button>
              <button
                class="btn btn-sm btn-primary"
                type="button"
                :disabled="exporting"
                @click="runExport"
              >
                {{ exporting ? '生成中…' : '导出' }}
              </button>
            </div>
          </footer>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { downloadBlob } from '@/utils/download'
import { sanitizeFilename } from '@/utils/filenameTemplate'
import { useToast } from '@/composables/useToast'
import {
  CUSTOM_TEMPLATE_TOKENS,
  DEFAULT_CUSTOM_TEMPLATE,
  TEXT_TEMPLATES,
} from '../constants'
import type {
  PreparedDataset,
  StandardRow,
  TextTemplateId,
} from '../types'
import { buildTextExport, copyText } from '../export/text'
import { buildDocxExport } from '../export/docx'
import { buildXlsxExport } from '../export/xlsx'

type ExportFormat = 'text' | 'docx' | 'xlsx'

const props = defineProps<{
  open: boolean
  rows: readonly StandardRow[]
  dataset: PreparedDataset
  scopeLabel: string
  notes: Map<string, string>
}>()

const emit = defineEmits<{ close: [] }>()
const toast = useToast()

const FORMATS: Array<{ value: ExportFormat; label: string; hint: string }> = [
  { value: 'text', label: '文本', hint: '复制 / .txt' },
  { value: 'docx', label: 'Word', hint: '参考文献列表' },
  { value: 'xlsx', label: 'Excel', hint: '清单 + 统计' },
]

const format = ref<ExportFormat>('text')
const templateId = ref<TextTemplateId>('plain')
const customTemplate = ref(DEFAULT_CUSTOM_TEMPLATE)
const includeNotes = ref(true)
const includeScope = ref(false)
const includeReview = ref(true)
const groupBySpecialty = ref(false)
const includeStats = ref(true)
const docTitle = ref('引用标准清单')
const filenameBase = ref(defaultFilename())
const exporting = ref(false)
const progress = ref(0)
const error = ref('')

const extension = computed(() => {
  if (format.value === 'text') return '.txt'
  if (format.value === 'docx') return '.docx'
  return '.xlsx'
})

const baseUrl = computed(() =>
  typeof window === 'undefined' ? '' : window.location.origin,
)

const textOptions = computed(() => ({
  templateId: templateId.value,
  customTemplate: customTemplate.value,
  includeNotes: includeNotes.value,
  notes: props.notes,
  baseUrl: baseUrl.value,
}))

const textPreview = computed(() =>
  buildTextExport(props.rows, props.dataset, textOptions.value),
)

watch(
  () => props.open,
  (open) => {
    if (!open) return
    format.value = 'text'
    exporting.value = false
    progress.value = 0
    error.value = ''
    filenameBase.value = defaultFilename()
  },
)

function defaultFilename(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `标准引用清单_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`
}

function closeIfIdle(): void {
  if (exporting.value) return
  emit('close')
}

async function copyPreview(): Promise<void> {
  try {
    await copyText(textPreview.value)
    toast.success('引用文本已复制到剪贴板')
  } catch {
    toast.error('复制失败，请检查浏览器剪贴板权限')
  }
}

function finalFilename(): string {
  return `${sanitizeFilename(filenameBase.value)}${extension.value}`
}

async function runExport(): Promise<void> {
  if (exporting.value || props.rows.length === 0) return
  exporting.value = true
  progress.value = 0
  error.value = ''
  const filename = finalFilename()
  try {
    if (format.value === 'text') {
      const text = textPreview.value
      downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), filename)
    } else if (format.value === 'docx') {
      const result = await buildDocxExport(
        props.rows,
        props.dataset,
        {
          title: docTitle.value.trim() || '引用标准清单',
          includeNotes: includeNotes.value,
          includeScope: includeScope.value,
          includeReview: includeReview.value,
          groupBySpecialty: groupBySpecialty.value,
          notes: props.notes,
          baseUrl: baseUrl.value,
        },
        filename,
        (value) => {
          progress.value = value
        },
      )
      downloadBlob(result.blob, result.filename)
    } else {
      const result = await buildXlsxExport(
        props.rows,
        props.dataset,
        {
          includeNotes: includeNotes.value,
          includeScope: includeScope.value,
          includeReview: includeReview.value,
          includeStats: includeStats.value,
          notes: props.notes,
          baseUrl: baseUrl.value,
        },
        filename,
        (value) => {
          progress.value = value
        },
      )
      downloadBlob(result.blob, result.filename)
    }
    progress.value = 1
    toast.success(`已导出 ${props.rows.length} 项：${filename}`)
    emit('close')
  } catch (err) {
    error.value = err instanceof Error ? err.message : '导出失败，请重试'
    toast.error(error.value)
  } finally {
    exporting.value = false
  }
}
</script>

<style scoped>
.export-overlay {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgb(0 0 0 / 40%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

.export-dialog {
  width: min(760px, 100%);
  max-height: min(90vh, 900px);
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  display: flex;
  flex-direction: column;
  box-shadow: 0 18px 60px rgb(0 0 0 / 25%);
}

.export-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 1rem 1.1rem 0.75rem;
  border-bottom: 1px solid var(--color-base-300);
}

.export-head h2 {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
}

.export-head p {
  margin: 0.2rem 0 0;
  font-size: 0.72rem;
  opacity: 0.6;
}

.icon-btn {
  border: 0;
  background: transparent;
  font-size: 1.5rem;
  line-height: 1;
  cursor: pointer;
  color: inherit;
  opacity: 0.6;
}

.icon-btn:hover {
  opacity: 1;
}

.export-empty {
  padding: 2rem 1rem;
  text-align: center;
  opacity: 0.6;
}

.format-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.4rem;
  padding: 0.75rem 1.1rem 0;
}

.format-tab {
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  color: inherit;
  text-align: left;
  padding: 0.5rem 0.6rem;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.format-tab strong {
  font-size: 0.82rem;
}

.format-tab span {
  font-size: 0.66rem;
  opacity: 0.55;
}

.format-tab.active {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 7%, var(--color-base-100));
}

.export-body {
  padding: 0.8rem 1.1rem;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.72rem;
  opacity: 0.85;
}

.field-hint {
  margin: 0;
  font-size: 0.68rem;
  opacity: 0.5;
}

.check-line {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.74rem;
  cursor: pointer;
}

.option-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.35rem 0.75rem;
}

.custom-template {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.72rem;
}

.preview {
  width: 100%;
  min-height: 11rem;
  resize: vertical;
  border: 1px solid var(--color-base-300);
  background: var(--color-base-200);
  padding: 0.55rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.72rem;
  line-height: 1.55;
  color: inherit;
}

.preview-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.preview-count {
  font-size: 0.66rem;
  opacity: 0.45;
}

.format-note {
  font-size: 0.68rem;
  opacity: 0.55;
  border-left: 2px solid var(--color-base-300);
  padding-left: 0.5rem;
  line-height: 1.6;
}

.export-error {
  margin: 0;
  color: var(--color-error);
  font-size: 0.72rem;
}

.export-progress {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.7rem;
}

.export-progress progress {
  flex: 1;
}

.export-foot {
  border-top: 1px solid var(--color-base-300);
  padding: 0.7rem 1.1rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.filename-field {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.72rem;
  flex: 1;
  min-width: 240px;
}

.filename-field input {
  flex: 1;
  min-width: 120px;
}

.ext {
  opacity: 0.6;
}

.foot-actions {
  display: flex;
  gap: 0.4rem;
}

@media (max-width: 640px) {
  .export-overlay {
    padding: 0;
    align-items: flex-end;
  }

  .export-dialog {
    width: 100%;
    max-height: 92vh;
  }

  .format-tabs {
    grid-template-columns: 1fr;
  }

  .option-grid {
    grid-template-columns: 1fr;
  }
}
</style>
