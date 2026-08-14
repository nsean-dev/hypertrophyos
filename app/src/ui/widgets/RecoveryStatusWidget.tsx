import { useRecovery } from '../hooks'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'

export function RecoveryStatusWidget() {
  const recovery = useRecovery()

  if (!recovery || recovery.length === 0) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow text-muted">Recovery Status</p>
            <p className="mt-1 text-sm text-muted-deep">Loading recovery data...</p>
          </div>
          <div className="h-10 w-10 rounded-full bg-ink/5 flex items-center justify-center">
            <div className="h-6 w-6 rounded-full border-2 border-muted" />
          </div>
        </div>
      </div>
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
    if (pct >= 80) return 'text-emerald-500'
    if (pct >= 60) return 'text-amber-500'
    return 'text-rose-500'
  }

  const getBgColor = (pct: number) => {
    if (pct >= 80) return 'bg-emerald-500'
    if (pct >= 60) return 'bg-amber-500'
    return 'bg-rose-500'
  }

  return (
    <div className="rounded-card border border-ink/10 bg-surface p-4">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <p className="eyebrow text-muted">Recovery Status</p>
          <div className="mt-1 flex items-center gap-3">
            <div className="relative">
              <div className="h-16 w-16 rounded-full border-4 border-ink/10 flex items-center justify-center">
                <span className={`font-display text-2xl ${getRecoveryColor(overallRecovery)}`}>
                  {overallRecovery}%
                </span>
              </div>
              <div 
                className={`absolute inset-0 rounded-full ${getBgColor(overallRecovery)} opacity-10`}
                style={{ 
                  clipPath: `circle(${overallRecovery}% at 50% 50%)`
                }}
              />
            </div>
            <div className="min-w-0">
              {hasSpread ? (
                <>
                  {mostFatiguedMuscle && (
                    <div className="flex items-center gap-2">
                      <div className={`h-2 w-2 rounded-full ${getBgColor(mostFatigued.recoveredPct)}`} />
                      <p className="text-sm font-medium text-ink truncate">
                        {mostFatiguedMuscle.name} {mostFatigued.recoveredPct}%
                      </p>
                    </div>
                  )}
                  {mostRecoveredMuscle && (
                    <div className="mt-1 flex items-center gap-2">
                      <div className={`h-2 w-2 rounded-full ${getBgColor(mostRecovered.recoveredPct)}`} />
                      <p className="text-sm font-medium text-ink truncate">
                        {mostRecoveredMuscle.name} {mostRecovered.recoveredPct}%
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-2">
                  <div className={`h-2 w-2 rounded-full ${getBgColor(overallRecovery)}`} />
                  <p className="text-sm font-medium text-ink truncate">
                    {overallRecovery >= 100
                      ? 'All muscles fresh'
                      : `Every muscle around ${overallRecovery}%`}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1">
        {recovery.slice(0, 7).map((muscle) => {
          const muscleGroup = MUSCLE_GROUPS.find(m => m.id === muscle.muscleGroupId)
          return (
            <div key={muscle.muscleGroupId} className="flex flex-col items-center">
              <div className="text-xs text-muted-deep truncate w-full text-center">
                {muscleGroup?.name || muscle.muscleGroupId}
              </div>
              <div className="mt-1 h-8 w-full rounded bg-ink/5 overflow-hidden relative">
                <div 
                  className={`absolute bottom-0 left-0 right-0 ${getBgColor(muscle.recoveredPct)}`}
                  style={{ height: `${muscle.recoveredPct}%` }}
                />
              </div>
              <div className="mt-1 text-xs font-medium text-ink">
                {muscle.recoveredPct}%
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
