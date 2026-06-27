/** Local YYYY-MM-DD key from year / month(0-based) / day. */
export function dayKeyYMD(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Local YYYY-MM-DD key for a timestamp. */
export function localDayKey(ms: number): string {
  const d = new Date(ms)
  return dayKeyYMD(d.getFullYear(), d.getMonth(), d.getDate())
}
