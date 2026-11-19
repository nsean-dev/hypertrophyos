import type { DashboardAnalyticsScope } from '../../lib/analyticsScope'
import type { TopExerciseSummary } from '../../lib/exerciseInsights'
import { kgToDisplay } from '../../lib/units'
import { useSettings, useTopExercises } from '../hooks'
import LoadingState from '../LoadingState'
import EmptyState from '../EmptyState'

const TOP_EXERCISE_DISPLAY_LIMIT = 3

interface TopExercisesWidgetProps {
  programId?: string | null
  scope?: DashboardAnalyticsScope
}

function formatVolume(valueKg: number, units: 'kg' | 'lb'): string {
  return `${Math.round(kgToDisplay(valueKg, units)).toLocaleString()} ${units}-reps`
}

function ExerciseRow({ item, rank, units }: { item: TopExerciseSummary; rank: number; units: 'kg' | 'lb' }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-ink/5 p-3">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-xs font-bold text-accent">
          {rank}
        </span>
        <div className="min-w-0 flex-1">
          <p className="wrap-break-word text-sm font-medium text-ink">{item.exerciseName}</p>
          <p className="mt-1 text-xs text-muted-deep">
            {item.workingSets} working set{item.workingSets === 1 ? '' : 's'} · {item.reps} reps
          </p>
        </div>
      </div>
      <p className="shrink-0 text-right text-sm font-semibold tabular-nums text-ink">
        {formatVolume(item.volumeKg, units)}
      </p>
    </div>
  )
}

export function TopExercisesWidget({ programId, scope = 'all_workouts' }: TopExercisesWidgetProps = {}) {
  const exercises = useTopExercises(programId)
  const settings = useSettings()
  const scopeLabel = scope === 'active_program' ? 'Active program' : 'All logged workouts'

  if (!exercises) {
    return (
      <LoadingState
        label="Loading top exercises"
        variant="skeleton"
        title="Top exercises"
        description={`This week · ${scopeLabel}`}
      />
    )
  }

  return (
    <section className="rounded-card border border-ink/10 bg-surface p-4" aria-label="Top exercises">
      <div className="min-w-0">
        <p className="eyebrow text-muted">Top exercises</p>
        <p className="mt-1 text-xs text-muted-deep">This week · {scopeLabel}</p>
      </div>

      {exercises.length === 0 ? (
        <EmptyState
          className="mt-4"
          title="No rep-based exercise work this week"
          description="Log working sets to rank your top exercises by derived volume."
        />
      ) : (
        <div className="mt-4 space-y-2">
          {exercises.map((item, index) => (
            <ExerciseRow key={item.exerciseId} item={item} rank={index + 1} units={settings.units} />
          ))}
        </div>
      )}

      {exercises.length === TOP_EXERCISE_DISPLAY_LIMIT && (
        <p className="mt-3 text-xs text-muted-deep">
          Only the top {TOP_EXERCISE_DISPLAY_LIMIT} exercises are shown; additional exercises are omitted.
        </p>
      )}

      <p className="mt-3 text-xs text-muted-deep">
        Ranked by derived volume · warm-ups and timed sets excluded
      </p>
    </section>
  )
}
