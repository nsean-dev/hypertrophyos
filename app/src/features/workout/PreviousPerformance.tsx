import type { PreviousExercisePerformance } from '../../lib/previousPerformance'
import { kgToDisplay } from '../../lib/units'
import { effectiveLoad } from '../../lib/volume'
import type { Units } from '../../types'

export default function PreviousPerformance({
  performance,
  units,
}: {
  performance: PreviousExercisePerformance | null | undefined
  units: Units
}) {
  if (!performance || performance.sets.length === 0) return null

  let workingSetIndex = 0
  return (
    <section
      aria-label="Previous workout performance"
      className="rounded-card border border-ink/[0.07] bg-surface px-3 py-2.5"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="ol-card-title text-ink">Last workout</h3>
        <span className="min-w-0 flex-1 wrap-break-word text-xs text-muted-deep">
          {performance.workoutName} · {new Date(performance.date).toLocaleDateString()}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-[2rem_minmax(2.75rem,1fr)_minmax(3.5rem,1fr)_2.75rem_3rem] items-center gap-2 text-eyebrow uppercase text-muted-deep">
        <span>Set</span>
        <span>Reps</span>
        <span>Weight ({units})</span>
        <span>RIR</span>
        <span>Load</span>
      </div>
      {performance.sets.map((set) => {
        const label = set.isWarmup ? 'W' : String(++workingSetIndex)
        const reps = set.reps == null
          ? '—'
          : `${set.reps}${set.partialReps != null ? ` +${set.partialReps} partial` : ''}`
        const weight = set.weightKg == null
          ? '—'
          : `${Number(kgToDisplay(set.weightKg, units).toFixed(1))} ${units}`
        return (
          <div
            key={set.id}
            className="grid grid-cols-[2rem_minmax(2.75rem,1fr)_minmax(3.5rem,1fr)_2.75rem_3rem] items-center gap-2 border-t border-ink/[0.07] py-1.5 text-sm text-ink tabular-nums"
          >
            <span className={set.isWarmup ? 'text-brand' : 'text-muted'}>{label}</span>
            <span>{reps}</span>
            <span>{weight}</span>
            <span>{set.rir ?? '—'}</span>
            <span className="text-xs text-muted-deep" title={`${Math.round(effectiveLoad(set))} kg-reps`}>
              {Math.round(effectiveLoad(set))}
            </span>
          </div>
        )
      })}
    </section>
  )
}
