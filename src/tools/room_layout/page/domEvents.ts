/**
 * 页面内共用的小工具：从 DOM 事件里取值。
 */
export function eventNumber(event: Event): number {
  return Number((event.target as HTMLInputElement).value)
}

export function eventText(event: Event): string {
  return (event.target as HTMLInputElement).value
}

export function eventChecked(event: Event): boolean {
  return (event.target as HTMLInputElement).checked
}
