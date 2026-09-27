import type { MuscleRecoveryState } from '../../types'

// Original, stylized anatomy drawn in the same 160 x 300 coordinate space for both views.
// A bilateral path is mirrored, so each side always shares one recovery value.
interface MuscleShape {
  id: number
  d: string
  bilateral?: boolean
}

const FRONT: MuscleShape[] = [
  { id: 6, d: 'M70 40 Q65 42 57 48 L64 55 L75 48 L74 39 Z', bilateral: true }, // traps
  { id: 2, d: 'M51 47 Q41 44 35 50 Q30 56 32 68 L40 72 Q44 60 51 47 Z', bilateral: true }, // shoulders
  { id: 1, d: 'M51 55 Q62 51 78 57 L78 78 Q67 84 55 78 Q49 70 51 55 Z', bilateral: true }, // chest
  { id: 7, d: 'M32 73 Q29 84 27 99 L35 101 Q40 88 40 74 Z', bilateral: true }, // biceps
  { id: 8, d: 'M26 106 Q22 117 18 135 L14 149 L9 147 Q12 127 18 105 Z', bilateral: true }, // forearms
  { id: 14, d: 'M64 84 Q80 89 96 84 L95 127 Q93 143 80 153 Q67 143 65 127 Z' }, // abdominals
  { id: 13, d: 'M60 160 Q69 162 78 171 L79 198 Q70 194 63 184 Q58 174 60 160 Z', bilateral: true }, // hips / adductors
  { id: 9, d: 'M55 171 Q63 171 70 178 L70 218 Q67 229 61 232 Q55 218 54 198 Z', bilateral: true }, // quadriceps
  { id: 12, d: 'M58 237 Q65 232 71 239 L68 267 Q66 280 60 280 Q56 277 57 267 Z', bilateral: true }, // calves
]

const BACK: MuscleShape[] = [
  { id: 6, d: 'M72 40 L88 40 Q99 43 108 52 L98 68 L80 60 L62 68 L52 52 Q61 43 72 40 Z' }, // traps
  { id: 2, d: 'M51 47 Q41 44 35 50 Q30 57 32 69 L40 72 Q45 58 51 47 Z', bilateral: true }, // shoulders
  { id: 4, d: 'M52 66 Q64 63 78 68 L78 111 L64 126 Q56 112 53 95 Z', bilateral: true }, // upper back
  { id: 3, d: 'M32 74 Q29 83 27 99 L35 101 Q39 87 40 74 Z', bilateral: true }, // triceps
  { id: 8, d: 'M26 106 Q22 117 18 135 L14 149 L9 147 Q12 127 18 105 Z', bilateral: true }, // forearms
  { id: 5, d: 'M65 126 Q80 132 95 126 L99 150 Q91 159 80 163 Q69 159 61 150 Z' }, // lower back
  { id: 11, d: 'M58 160 Q69 158 80 165 L80 190 Q70 200 57 192 Q53 181 58 160 Z', bilateral: true }, // glutes
  { id: 10, d: 'M57 198 Q67 202 78 194 L74 224 Q72 237 62 233 Q56 220 57 198 Z', bilateral: true }, // hamstrings
  { id: 12, d: 'M58 239 Q65 231 72 239 L68 268 Q66 280 60 280 Q56 277 57 268 Z', bilateral: true }, // calves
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
          <path d="M69 41 Q54 42 44 48 Q45 70 52 91 L56 143 L57 158 Q67 169 80 170 Q93 169 103 158 L104 143 L108 91 Q115 70 116 48 Q106 42 91 41 Z" />
          <path d="M43 48 Q32 46 27 57 Q20 75 17 100 L9 142 Q7 151 12 155 Q18 157 20 148 L29 113 L39 83 Q44 64 46 53 Z" />
          <path d="M117 48 Q128 46 133 57 Q140 75 143 100 L151 142 Q153 151 148 155 Q142 157 140 148 L131 113 L121 83 Q116 64 114 53 Z" />
          <path d="M58 156 Q52 171 54 197 L56 227 L56 251 L53 278 Q52 286 61 287 Q68 287 69 279 L75 247 L80 222 L80 169 Z" />
          <path d="M102 156 Q108 171 106 197 L104 227 L104 251 L107 278 Q108 286 99 287 Q92 287 91 279 L85 247 L80 222 L80 169 Z" />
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
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#f08474]" aria-hidden="true" />Fatigued</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#dfa963]" aria-hidden="true" />Recovering</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#a99b8f]" aria-hidden="true" />Ready</span>
      </div>
    </section>
  )
}
