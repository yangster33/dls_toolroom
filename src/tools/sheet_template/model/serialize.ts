/**
 * 文档序列化辅助：稳定字符串（用于预设比对）与深拷贝。
 */
import type { SheetTemplate } from '../plot/types/model'

/** 键排序后的 JSON 字符串：用于比较两份模板结构是否一致，不受键顺序影响。 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  return `{${Object.keys(value)
    .sort()
    .map(
      (key) => `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`,
    )
    .join(',')}}`
}

export function cloneTemplate(template: SheetTemplate): SheetTemplate {
  return JSON.parse(JSON.stringify(template)) as SheetTemplate
}
