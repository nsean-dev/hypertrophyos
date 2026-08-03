/** Local YYYY-MM-DD key from year / month(0-based) / day. */
export function dayKeyYMD(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Local YYYY-MM-DD key for a timestamp. */
export function localDayKey(ms: number): string {
  const d = new Date(ms)
  return dayKeyYMD(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Local calendar date formatted for a native date input. */
export function localDateInputValue(ms = Date.now()): string {
  return localDayKey(ms)
}

/** Convert a local native-date-input value to local midday, rejecting invalid dates. */
export function localDateInputToMs(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day, 12)
  return localDateInputValue(date.getTime()) === value ? date.getTime() : null
}
