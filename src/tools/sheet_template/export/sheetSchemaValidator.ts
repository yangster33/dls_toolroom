/**
 * 导入用的 JSON Schema 校验器（懒加载 Ajv，避免首屏加载 schema 编译）。
 */
import type { ValidateFunction } from 'ajv'
import SHEET_TEMPLATE_SCHEMA from '../schema/sheetTemplate.schema.json'

let validateDocumentSchema: ValidateFunction | null = null

export async function getDocumentValidator(): Promise<ValidateFunction> {
  if (validateDocumentSchema) return validateDocumentSchema
  const { default: Ajv2020 } = await import('ajv/dist/2020')
  const ajv = new Ajv2020({ allErrors: true, strict: false })
  validateDocumentSchema = ajv.compile(SHEET_TEMPLATE_SCHEMA as object)
  return validateDocumentSchema
}

/** 把 Ajv 错误压成一行提示（最多 4 条）。 */
export function formatSchemaErrors(errors: { instancePath?: string; message?: string }[]): string {
  return errors
    .map((error) => `${error.instancePath || '/'} ${error.message ?? ''}`.trim())
    .slice(0, 4)
    .join('；')
}
