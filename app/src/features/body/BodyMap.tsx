import type { MuscleRecoveryState } from '../../types'

// Schematic front/back body map. Each muscle group is one or more rounded blocks
// positioned on a simple silhouette, tinted by recovered_pct (red fatigued → green
// fresh). Stylized, not anatomically exact — a recognizable heatmap of freshness.
interface Region {
  id: number // muscle group id (muscleMap.ts)
  x: number
  y: number
  w: number
  h: number
}

const FRONT: Region[] = [
  { id: 6, x: 49, y: 37, w: 9, h: 6 }, { id: 6, x: 62, y: 37, w: 9, h: 6 }, // traps
  { id: 2, x: 30, y: 43, w: 12, h: 11 }, { id: 2, x: 78, y: 43, w: 12, h: 11 }, // shoulders
  { id: 1, x: 47, y: 50, w: 12, h: 12 }, { id: 1, x: 61, y: 50, w: 12, h: 12 }, // chest
  { id: 7, x: 26, y: 57, w: 10, h: 16 }, { id: 7, x: 84, y: 57, w: 10, h: 16 }, // biceps
  { id: 14, x: 52, y: 64, w: 16, h: 21 }, // abdominals
  { id: 8, x: 24, y: 77, w: 10, h: 16 }, { id: 8, x: 86, y: 77, w: 10, h: 16 }, // forearms
  { id: 13, x: 50, y: 89, w: 9, h: 11 }, { id: 13, x: 61, y: 89, w: 9, h: 11 }, // hips/adductors
  { id: 9, x: 45, y: 104, w: 13, h: 34 }, { id: 9, x: 62, y: 104, w: 13, h: 34 }, // quadriceps
  { id: 12, x: 46, y: 160, w: 12, h: 30 }, { id: 12, x: 62, y: 160, w: 12, h: 30 }, // calves
]

const BACK: Region[] = [
  { id: 6, x: 50, y: 37, w: 20, h: 10 }, // traps
  { id: 2, x: 30, y: 45, w: 12, h: 10 }, { id: 2, x: 78, y: 45, w: 12, h: 10 }, // rear delts
  { id: 4, x: 46, y: 53, w: 12, h: 18 }, { id: 4, x: 62, y: 53, w: 12, h: 18 }, // upper back
  { id: 3, x: 26, y: 57, w: 10, h: 16 }, { id: 3, x: 84, y: 57, w: 10, h: 16 }, // triceps
  { id: 5, x: 50, y: 73, w: 20, h: 12 }, // lower back
  { id: 8, x: 24, y: 77, w: 10, h: 16 }, { id: 8, x: 86, y: 77, w: 10, h: 16 }, // forearms
  { id: 11, x: 47, y: 89, w: 13, h: 15 }, { id: 11, x: 60, y: 89, w: 13, h: 15 }, // glutes
  { id: 10, x: 45, y: 108, w: 13, h: 30 }, { id: 10, x: 62, y: 108, w: 13, h: 30 }, // hamstrings
  { id: 12, x: 46, y: 162, w: 12, h: 28 }, { id: 12, x: 62, y: 162, w: 12, h: 28 }, // calves
]

function regionColor(pct: number): string {
  const hue = Math.round((pct / 100) * 130) // 0=red, 130=green
  return `hsl(${hue} 60% 45%)`
}

function Figure({
  regions,
  byId,
  label,
}: {
  regions: Region[]
  byId: Map<number, number>
  label: string
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <svg viewBox="0 0 120 220" className="h-60 w-auto" role="img" aria-label={`${label} muscle recovery`}>
        <g fill="#2C2623">
          <circle cx="60" cy="20" r="13" />
          <rect x="38" y="36" width="44" height="66" rx="12" />
          <rect x="24" y="40" width="13" height="58" rx="6" />
          <rect x="83" y="40" width="13" height="58" rx="6" />
          <rect x="43" y="98" width="15" height="118" rx="7" />
          <rect x="62" y="98" width="15" height="118" rx="7" />
        </g>
        {regions.map((r, i) => (
          <rect
            key={i}
            data-muscle={r.id}
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            rx="3"
            fill={regionColor(byId.get(r.id) ?? 100)}
            opacity="0.92"
          />
        ))}
      </svg>
      <span className="eyebrow">{label}</span>
    </div>
  )
}

export default function BodyMap({ recovery }: { recovery: MuscleRecoveryState[] }) {
  const byId = new Map(recovery.map((s) => [s.muscleGroupId, s.recoveredPct]))
  return (
    <div className="flex justify-center gap-8 rounded-card border border-ink/[0.07] bg-surface/40 py-4">
      <Figure regions={FRONT} byId={byId} label="Front" />
      <Figure regions={BACK} byId={byId} label="Back" />
    </div>
  )
}
