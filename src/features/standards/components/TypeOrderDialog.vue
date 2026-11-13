<template>
  <Teleport to="body">
    <div v-if="open" class="type-order-overlay" @click.self="emit('close')">
      <section
        class="type-order-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="标准类型顺序"
        @keydown.esc="emit('close')"
      >
        <header class="type-order-head">
          <div>
            <h2>标准类型顺序</h2>
            <p>列表和引用篮按此顺序分组排序；排在前面的类型优先。</p>
          </div>
          <button class="type-order-close" type="button" aria-label="关闭" @click="emit('close')">
            ×
          </button>
        </header>

        <ol class="type-order-list">
          <li v-for="(option, index) in orderedOptions" :key="option.key" class="type-order-item">
            <span class="type-order-index">{{ index + 1 }}</span>
            <div class="type-order-copy">
              <strong>{{ option.label }}</strong>
              <span>{{ option.description }}</span>
            </div>
            <div class="type-order-actions">
              <button
                class="type-order-btn"
                type="button"
                :disabled="index === 0"
                :aria-label="`上移 ${option.label}`"
                @click="store.move(option.key, -1)"
              >
                ↑
              </button>
              <button
                class="type-order-btn"
                type="button"
                :disabled="index === orderedOptions.length - 1"
                :aria-label="`下移 ${option.label}`"
                @click="store.move(option.key, 1)"
              >
                ↓
              </button>
            </div>
          </li>
        </ol>

        <footer class="type-order-foot">
          <button class="btn btn-sm btn-ghost" type="button" @click="store.reset()">
            恢复默认
          </button>
          <button class="btn btn-sm btn-primary" type="button" @click="emit('close')">
            完成
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { STANDARD_TYPE_OPTIONS } from '../data/typeOrder'
import { useStandardTypeOrderStore } from '../stores/typeOrder'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const store = useStandardTypeOrderStore()

const orderedOptions = computed(() =>
  store.order
    .map((key) => STANDARD_TYPE_OPTIONS.find((option) => option.key === key))
    .filter((option): option is (typeof STANDARD_TYPE_OPTIONS)[number] => Boolean(option)),
)
</script>

<style scoped>
.type-order-overlay {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: rgb(0 0 0 / 40%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

.type-order-dialog {
  width: min(520px, 100%);
  max-height: min(88vh, 760px);
  display: flex;
  flex-direction: column;
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  box-shadow: 0 18px 60px rgb(0 0 0 / 25%);
}

.type-order-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.9rem 1rem 0.7rem;
  border-bottom: 1px solid var(--color-base-300);
}

.type-order-head h2 {
  margin: 0;
  font-size: 1rem;
  font-weight: 650;
}

.type-order-head p {
  margin: 0.25rem 0 0;
  font-size: 0.7rem;
  opacity: 0.55;
  line-height: 1.5;
}

.type-order-close {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 1.4rem;
  line-height: 1;
  cursor: pointer;
  opacity: 0.6;
}

.type-order-list {
  list-style: none;
  margin: 0;
  padding: 0.5rem 0.8rem;
  overflow: auto;
}

.type-order-item {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  border: 1px solid var(--color-base-300);
  padding: 0.45rem 0.55rem;
  margin-bottom: 0.35rem;
  background: var(--color-base-100);
}

.type-order-index {
  width: 1.35rem;
  font-size: 0.68rem;
  opacity: 0.45;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.type-order-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.08rem;
}

.type-order-copy strong {
  font-size: 0.8rem;
}

.type-order-copy span {
  font-size: 0.66rem;
  opacity: 0.5;
}

.type-order-actions {
  display: flex;
  gap: 0.2rem;
}

.type-order-btn {
  width: 1.6rem;
  height: 1.6rem;
  border: 1px solid var(--color-base-300);
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 0.72rem;
}

.type-order-btn:disabled {
  opacity: 0.25;
  cursor: default;
}

.type-order-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.7rem 1rem;
  border-top: 1px solid var(--color-base-300);
}

@media (max-width: 640px) {
  .type-order-overlay {
    align-items: flex-end;
    padding: 0;
  }

  .type-order-dialog {
    width: 100%;
    max-height: 88vh;
  }
}
</style>
