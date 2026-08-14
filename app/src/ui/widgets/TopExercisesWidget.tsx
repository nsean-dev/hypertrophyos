import type { DashboardAnalyticsScope } from '../../lib/analyticsScope'
import type { TopExerciseSummary } from '../../lib/exerciseInsights'
import { kgToDisplay } from '../../lib/units'
import { useSettings, useTopExercises } from '../hooks'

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
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-xs font-bold text-accent">
          {rank}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">{item.exerciseName}</p>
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
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <p className="eyebrow text-muted">Top exercises</p>
        <p className="mt-1 text-xs text-muted-deep">This week · {scopeLabel}</p>
        <p className="mt-3 text-sm text-muted-deep">Loading exercise data...</p>
      </div>
    )
  }

  return (
    <section className="rounded-card border border-ink/10 bg-surface p-4" aria-label="Top exercises">
      <div className="min-w-0">
        <p className="eyebrow text-muted">Top exercises</p>
        <p className="mt-1 text-xs text-muted-deep">This week · {scopeLabel}</p>
      </div>

      {exercises.length === 0 ? (
        <p className="mt-4 rounded-lg bg-base-deep p-3 text-sm text-muted-deep">
          No rep-based exercise work logged this week. Log working sets to see top exercises here.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {exercises.map((item, index) => (
            <ExerciseRow key={item.exerciseId} item={item} rank={index + 1} units={settings.units} />
          ))}
        </div>
      )}

      <p className="mt-3 text-xs text-muted-deep">
        Ranked by derived volume · warm-ups and timed sets excluded
      </p>
    </section>
  )
}
