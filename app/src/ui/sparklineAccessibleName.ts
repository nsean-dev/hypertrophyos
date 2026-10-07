/** Spoken endpoint and direction summary for a chronological sparkline series. */
export function sparklineAccessibleName(
  title: string,
  values: number[],
  pointLabel: string,
  formatValue: (value: number) => string,
): string {
  // Keep the spoken summary aligned with the points Sparkline actually renders.
  const finite = values.filter((value) => Number.isFinite(value))
  if (finite.length < 2) return `${title} trend chart`

  const first = finite[0]
  const last = finite[finite.length - 1]
  const change = last > first
    ? `rose from ${formatValue(first)} to ${formatValue(last)}`
    : last < first
      ? `fell from ${formatValue(first)} to ${formatValue(last)}`
      : `stayed level at ${formatValue(last)}`

  return `${title} line chart. ${finite.length} ${pointLabel}; ${change}.`
}
