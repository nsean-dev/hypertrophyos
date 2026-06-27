/** Minimal dependency-free SVG sparkline. Renders nothing for < 2 points. */
export default function Sparkline({
  values,
  width = 280,
  height = 56,
  color = '#86B0FF',
}: {
  values: number[]
  width?: number
  height?: number
  color?: string
}) {
  if (values.length < 2) return null
  // reduce, not Math.min(...spread): the series can be long (per-session history).
  const min = values.reduce((m, v) => Math.min(m, v), Infinity)
  const max = values.reduce((m, v) => Math.max(m, v), -Infinity)
  const range = max - min || 1
  const pad = 4
  const innerW = width - pad * 2
  const innerH = height - pad * 2
  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * innerW
    const y = pad + innerH - ((v - min) / range) * innerH
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const last = pts[pts.length - 1].split(',')
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ width: '100%', height }}>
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
