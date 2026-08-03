import { PlayIcon } from '../icons'
import type { ResolvedOnDemandWorkout } from '../../lib/onDemandWorkouts'

interface OnDemandWorkoutSectionProps {
  workouts: readonly ResolvedOnDemandWorkout[]
  onStartWorkout: (slug: string) => void
  disabled?: boolean
  startingSlug?: string | null
}

export function OnDemandWorkoutSection({
  workouts,
  onStartWorkout,
  disabled = false,
  startingSlug = null,
}: OnDemandWorkoutSectionProps) {
  if (workouts.length === 0) return null

  return (
    <section className="flex flex-col gap-2">
      <div>
        <p className="eyebrow">On-demand workouts</p>
        <p className="mt-1 text-sm text-muted-deep">
          Ready-to-start local sessions. Save one as a template after you finish.
        </p>
      </div>
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {workouts.map((workout) => {
          const isStarting = startingSlug === workout.slug
          const timedExercises = workout.exercises.filter((exercise) => exercise.targetDurationS != null)
          const hasTimedActivity = timedExercises.length > 0
          const timedRounds = timedExercises.reduce(
            (max, exercise) => Math.max(max, exercise.targetSets ?? 1),
            1,
          )
          return (
            <li key={workout.slug} className="ol-card flex flex-col gap-3 p-3">
              <div className="min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display text-xl text-ink">{workout.name}</h2>
                  <span className="shrink-0 text-xs font-semibold text-accent">
                    {workout.durationMin} min
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">{workout.description}</p>
                <p className="mt-2 text-xs leading-5 text-muted-deep">
                  {workout.exercises.map((exercise) => exercise.exerciseName).join(' · ')}
                </p>
                {hasTimedActivity && (
                  <p className="mt-2 text-xs font-semibold text-accent">
                    Timed activity{timedRounds > 1 ? ` · ${timedRounds} rounds` : ''} · actual duration logged in session
                  </p>
                )}
              </div>
              <button
                onClick={() => onStartWorkout(workout.slug)}
                disabled={disabled || startingSlug != null}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs font-bold uppercase tracking-label text-accent-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                <PlayIcon className="h-4 w-4" />
                {isStarting ? 'Starting...' : 'Start session'}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
