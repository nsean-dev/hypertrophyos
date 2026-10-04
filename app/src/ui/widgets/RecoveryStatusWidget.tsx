import { useRecovery } from '../hooks'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import LoadingState from '../LoadingState'
import EmptyState from '../EmptyState'

export function RecoveryStatusWidget() {
  const recovery = useRecovery()

  if (recovery === undefined) {
    return <LoadingState label="Loading recovery status" variant="skeleton" title="Recovery status" />
  }

  if (recovery.length === 0) {
    return (
      <EmptyState
        title="No recovery history yet"
        description="Log a working set to start tracking fatigue. Until then, you can train normally."
      />
    )
  }

  // Calculate overall recovery percentage
  const overallRecovery = Math.round(
    recovery.reduce((sum, muscle) => sum + muscle.recoveredPct, 0) / recovery.length
  )

  // Get the most fatigued muscle
  const mostFatigued = [...recovery].sort((a, b) => a.recoveredPct - b.recoveredPct)[0]
  const mostFatiguedMuscle = MUSCLE_GROUPS.find(m => m.id === mostFatigued.muscleGroupId)

  // Get the most recovered muscle
  const mostRecovered = [...recovery].sort((a, b) => b.recoveredPct - a.recoveredPct)[0]
  const mostRecoveredMuscle = MUSCLE_GROUPS.find(m => m.id === mostRecovered.muscleGroupId)

  // With no training history every muscle sits at 100%, so both ends of the spread resolve to the
  // same muscle and the card used to render the identical line twice — presenting one muscle as
  // simultaneously the most fatigued AND the most recovered. That is the first thing a new user
  // sees. Show a single honest summary unless the two ends genuinely differ.
  const hasSpread =
    mostFatigued.muscleGroupId !== mostRecovered.muscleGroupId &&
    mostFatigued.recoveredPct !== mostRecovered.recoveredPct

  // Determine color based on recovery percentage
  const getRecoveryColor = (pct: number) => {
    if (pct >= 80) return 'text-success'
    if (pct >= 60) return 'text-warning'
    return 'text-danger'
  }

  const getBgColor = (pct: number) => {
    if (pct >= 80) return 'bg-success'
    if (pct >= 60) return 'bg-warning'
    return 'bg-danger'
  }

  return (
    <div className="rounded-card border border-ink/10 bg-surface p-3 sm:p-4">
      <p className="eyebrow text-muted">Recovery status</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`font-display text-3xl leading-none tabular-nums ${getRecoveryColor(overallRecovery)}`}>
          {overallRecovery}%
        </span>
        <div className="min-w-0">
          {hasSpread ? (
            <>
              {mostFatiguedMuscle && (
                <div className="flex items-center gap-2">
                  <div className={`h-2 w-2 shrink-0 rounded-full ${getBgColor(mostFatigued.recoveredPct)}`} />
                  <p className="text-sm font-medium text-ink">
                    {mostFatiguedMuscle.name} {mostFatigued.recoveredPct}%
                  </p>
                </div>
              )}
              {mostRecoveredMuscle && (
                <div className="mt-1 flex items-center gap-2">
                  <div className={`h-2 w-2 shrink-0 rounded-full ${getBgColor(mostRecovered.recoveredPct)}`} />
                  <p className="text-sm font-medium text-ink">
                    {mostRecoveredMuscle.name} {mostRecovered.recoveredPct}%
                  </p>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm font-medium text-ink">
              {overallRecovery >= 100
                ? 'All muscles fresh'
                : `Every muscle around ${overallRecovery}%`}
            </p>
          )}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-x-2 gap-y-3">
        {recovery.slice(0, 7).map((muscle) => {
          const muscleGroup = MUSCLE_GROUPS.find(m => m.id === muscle.muscleGroupId)
          const muscleName = muscleGroup?.name ?? String(muscle.muscleGroupId)
          return (
            <div key={muscle.muscleGroupId} className="min-w-0">
              <div className="flex items-baseline justify-between gap-1 text-xs">
                <span className="min-w-0 text-muted-deep">{muscleName}</span>
                <span className="shrink-0 font-semibold tabular-nums text-ink">{muscle.recoveredPct}%</span>
              </div>
              <div
                role="meter"
                aria-label={`${muscleName} recovery`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={muscle.recoveredPct}
                className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-ink/10"
              >
                <div
                  className={`h-full rounded-full ${getBgColor(muscle.recoveredPct)}`}
                  style={{ width: `${muscle.recoveredPct}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
