/**
 * 文字度量与换行（近似 mm）：CJK 按 1.0 字宽、ASCII 按 0.55（等宽字体 0.6）。
 * 排版与校验共用同一份实现，避免两处阈值漂移。
 */

export function measureTextWidth(text: string, fontSize: number, fontFamily = ''): number {
  const asciiRatio = /mono|consolas|courier/i.test(fontFamily) ? 0.6 : 0.55
  let units = 0
  for (const ch of text) {
    units += /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch) ? 1 : asciiRatio
  }
  return units * fontSize
}

export function wrapText(
  text: string,
  fontSize: number,
  maxWidth: number,
  fontFamily = '',
): string[] {
  if (!text) return []
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let current = ''
    for (const ch of paragraph) {
      const next = current + ch
      if (current && measureTextWidth(next, fontSize, fontFamily) > maxWidth) {
        lines.push(current)
        current = ch
      } else {
        current = next
      }
    }
    lines.push(current)
  }
  return lines.length ? lines : ['']
}
