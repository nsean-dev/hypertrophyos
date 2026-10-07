/** Minimal dependency-free SVG sparkline. Renders nothing for < 2 points. */
export default function Sparkline({
  values,
  width = 280,
  height = 56,
  color = '#86B0FF',
  ariaLabel,
}: {
  values: number[]
  width?: number
  height?: number
  color?: string
  ariaLabel?: string
}) {
  /*
   * Drop non-finite points before anything else.
   *
   * `Math.min(m, NaN)` is NaN, so a single bad value poisoned min, then range, then EVERY
   * coordinate: a series of [1, NaN, 3] emitted "4.0,NaN 140.0,NaN 276.0,NaN" and the polyline drew
   * nothing at all. One bad point silently blanked the whole chart rather than skipping itself,
   * with no error anywhere to explain the empty box.
   *
   * This is a shared leaf with eight call sites feeding it from different engines. Rather than
   * prove every one of those paths filters today and stays that way, the primitive takes
   * responsibility for its own input: skip what cannot be plotted, plot the rest, and fall back to
   * the existing "too short to draw" rule when too little survives.
   */
  const finite = values.filter((value) => Number.isFinite(value))
  if (finite.length < 2) return null
  // reduce, not Math.min(...spread): the series can be long (per-session history).
  const min = finite.reduce((m, v) => Math.min(m, v), Infinity)
  const max = finite.reduce((m, v) => Math.max(m, v), -Infinity)
  const range = max - min || 1
  const pad = 4
  const innerW = width - pad * 2
  const innerH = height - pad * 2
  const pts = finite.map((v, i) => {
    const x = pad + (i / (finite.length - 1)) * innerW
    const y = pad + innerH - ((v - min) / range) * innerH
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const last = pts[pts.length - 1].split(',')
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      style={{ width: '100%', height }}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    >
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={last[0]} cy={last[1]} r={3} fill={color} />
    </svg>
  )
}
