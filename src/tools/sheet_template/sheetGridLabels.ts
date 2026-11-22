/** 网格列名 A→Z→AA…（0 基索引）；表格头与「第 N 行 · 列」提示共用。 */
export function columnName(index: number): string {
  let value = index + 1
  let label = ''
  while (value > 0) {
    const remainder = (value - 1) % 26
    label = String.fromCharCode(65 + remainder) + label
    value = Math.floor((value - 1) / 26)
  }
  return label
}
