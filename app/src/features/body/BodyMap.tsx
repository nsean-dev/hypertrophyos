import type { MuscleRecoveryState } from '../../types'

// Original, stylized anatomy drawn in the same 160 x 300 coordinate space for both views.
// The broad shoulders, V-taper, full arms, and strong thighs suit a strength-training app.
// A bilateral path is mirrored, so each side always shares one recovery value.
interface MuscleShape {
  id: number
  d: string
  bilateral?: boolean
}

const FRONT: MuscleShape[] = [
  { id: 6, d: 'M69 39 Q61 41 52 48 L62 56 L76 48 L74 39 Z', bilateral: true }, // traps
  { id: 2, d: 'M50 47 Q37 43 28 50 Q23 58 27 73 L40 77 Q43 59 50 47 Z', bilateral: true }, // shoulders
  { id: 1, d: 'M47 55 Q61 50 78 57 L78 80 Q65 86 51 79 Q45 70 47 55 Z', bilateral: true }, // chest
  { id: 7, d: 'M27 76 Q22 87 20 103 L34 106 Q39 90 40 77 Z', bilateral: true }, // biceps
  { id: 8, d: 'M19 108 Q14 123 11 137 L8 150 L3 148 Q5 127 10 107 Z', bilateral: true }, // forearms
  { id: 14, d: 'M64 84 Q80 89 96 84 L95 127 Q93 143 80 153 Q67 143 65 127 Z' }, // abdominals
  { id: 13, d: 'M55 160 Q67 162 78 171 L79 200 Q69 195 60 185 Q54 175 55 160 Z', bilateral: true }, // hips / adductors
  { id: 9, d: 'M49 172 Q62 169 72 180 L71 221 Q65 234 56 235 Q49 221 47 199 Z', bilateral: true }, // quadriceps
  { id: 12, d: 'M54 239 Q64 232 73 239 L69 269 Q65 281 57 281 Q51 277 52 266 Z', bilateral: true }, // calves
]

const BACK: MuscleShape[] = [
  { id: 6, d: 'M70 39 L90 39 Q103 42 112 52 L99 69 L80 59 L61 69 L48 52 Q57 42 70 39 Z' }, // traps
  { id: 2, d: 'M50 47 Q37 43 28 50 Q23 58 27 73 L40 77 Q44 59 50 47 Z', bilateral: true }, // shoulders
  { id: 4, d: 'M47 66 Q62 63 78 68 L78 111 L63 129 Q53 113 49 95 Z', bilateral: true }, // upper back
  { id: 3, d: 'M27 76 Q22 87 20 103 L34 106 Q38 89 40 77 Z', bilateral: true }, // triceps
  { id: 8, d: 'M19 108 Q14 123 11 137 L8 150 L3 148 Q5 127 10 107 Z', bilateral: true }, // forearms
  { id: 5, d: 'M65 126 Q80 132 95 126 L99 150 Q91 159 80 163 Q69 159 61 150 Z' }, // lower back
  { id: 11, d: 'M54 160 Q68 157 80 165 L80 191 Q68 203 53 193 Q49 181 54 160 Z', bilateral: true }, // glutes
  { id: 10, d: 'M51 198 Q66 202 78 194 L75 224 Q70 238 57 236 Q49 221 51 198 Z', bilateral: true }, // hamstrings
  { id: 12, d: 'M54 239 Q64 231 73 239 L69 269 Q65 281 57 281 Q51 277 52 267 Z', bilateral: true }, // calves
]

// Fresh is a warm neutral, per the recovery spec. Fatigue moves through amber to red.
function recoveryColor(pct: number): string {
  const value = Math.max(0, Math.min(100, pct))
  if (value >= 90) return 'hsl(28 12% 61%)'
  if (value >= 50) {
    const t = (value - 50) / 40
    return `hsl(${Math.round(38 - 10 * t)} ${Math.round(66 - 54 * t)}% ${Math.round(60 + t)}%)`
  }
  const t = value / 50
  return `hsl(${Math.round(6 + 32 * t)} ${Math.round(70 - 4 * t)}% ${Math.round(58 + 2 * t)}%)`
}

function Figure({
  shapes,
  byId,
  label,
}: {
  shapes: MuscleShape[]
  byId: Map<number, number>
  label: 'Front' | 'Back'
}) {
  const gradientId = `body-silhouette-${label.toLowerCase()}`
  return (
    <div className="flex min-w-0 flex-col items-center rounded-xl border border-ink/[0.06] bg-base-deep/50 px-1 pb-3 pt-3">
      <span className="eyebrow text-muted-deep">{label}</span>
      <svg viewBox="0 0 160 300" className="mt-1 h-auto w-full max-w-[10rem]" role="img" aria-label={`${label} muscle recovery`}>
        <defs>
          <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#62564d" />
            <stop offset="1" stopColor="#403832" />
          </linearGradient>
        </defs>
        <g fill={`url(#${gradientId})`} stroke="#8a796d" strokeWidth="1.2" strokeLinejoin="round">
          <ellipse cx="80" cy="23" rx="12.5" ry="15.5" />
          <path d="M72 34 Q73 40 68 43 L92 43 Q87 40 88 34 Z" />
          <path d="M68 40 Q50 40 36 49 Q37 67 44 89 L51 139 L55 159 Q67 170 80 171 Q93 170 105 159 L109 139 L116 89 Q123 67 124 49 Q110 40 92 40 Z" />
          <path d="M36 49 Q20 45 15 58 Q6 80 7 103 L2 143 Q1 154 9 158 Q18 159 21 148 L30 115 L41 84 Q45 64 45 52 Z" />
          <path d="M124 49 Q140 45 145 58 Q154 80 153 103 L158 143 Q159 154 151 158 Q142 159 139 148 L130 115 L119 84 Q115 64 115 52 Z" />
          <path d="M55 157 Q45 171 46 198 L50 230 L52 252 L49 279 Q49 287 58 288 Q68 289 71 279 L77 249 L80 224 L80 170 Z" />
          <path d="M105 157 Q115 171 114 198 L110 230 L108 252 L111 279 Q111 287 102 288 Q92 289 89 279 L83 249 L80 224 L80 170 Z" />
        </g>
        <g stroke="#4b4038" strokeWidth="0.9" strokeLinejoin="round">
          {shapes.map((shape) => {
            const color = recoveryColor(byId.get(shape.id) ?? 100)
            return (
              <g key={`${label}-${shape.id}`}>
                <path data-muscle={shape.id} d={shape.d} fill={color} />
                {shape.bilateral && (
                  <path data-muscle={shape.id} d={shape.d} fill={color} transform="translate(160 0) scale(-1 1)" />
                )}
              </g>
            )
          })}
        </g>
        <g fill="none" stroke="#f2ede8" strokeLinecap="round" opacity="0.19">
          <path d="M80 86 L80 150 M68 101 Q80 105 92 101 M68 116 Q80 120 92 116 M69 131 Q80 135 91 131" />
          <path d="M63 150 Q80 157 97 150 M80 171 L80 194" />
        </g>
      </svg>
    </div>
  )
}

export default function BodyMap({ recovery }: { recovery: MuscleRecoveryState[] }) {
  const byId = new Map(recovery.map((state) => [state.muscleGroupId, state.recoveredPct]))
  return (
    <section className="rounded-card border border-ink/[0.07] bg-surface p-3 sm:p-4" aria-label="Recovery map">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow text-accent">Muscle readiness</p>
          <h2 className="ol-card-title mt-0.5 text-ink">Recovery map</h2>
        </div>
        <span className="shrink-0 rounded-full border border-ink/[0.08] px-2 py-1 text-[11px] text-muted">14 groups</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <Figure shapes={FRONT} byId={byId} label="Front" />
        <Figure shapes={BACK} byId={byId} label="Back" />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted" aria-label="Recovery color key">
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ backgroundColor: recoveryColor(0) }} aria-hidden="true" />Fatigued</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ backgroundColor: recoveryColor(50) }} aria-hidden="true" />Recovering</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ backgroundColor: recoveryColor(100) }} aria-hidden="true" />Ready</span>
      </div>
    </section>
  )
}
