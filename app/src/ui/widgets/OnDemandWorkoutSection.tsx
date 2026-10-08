import { useState } from 'react'
import { PlayIcon } from '../icons'
import { Button } from '../index'
import type { ResolvedOnDemandWorkout } from '../../lib/onDemandWorkouts'

interface OnDemandWorkoutSectionProps {
  workouts: readonly ResolvedOnDemandWorkout[]
  onStartWorkout: (slug: string) => void
  disabled?: boolean
  startingSlug?: string | null
  errorMessage?: string | null
}

export function OnDemandWorkoutSection({
  workouts,
  onStartWorkout,
  disabled = false,
  startingSlug = null,
  errorMessage = null,
}: OnDemandWorkoutSectionProps) {
  const [query, setQuery] = useState('')
  const startingWorkout = workouts.find((workout) => workout.slug === startingSlug)
  const normalizedQuery = query.trim().toLowerCase()
  const visibleWorkouts = normalizedQuery
    ? workouts.filter((workout) => {
      const searchableText = [
        workout.name,
        workout.description,
        `${workout.durationMin} minutes`,
        ...workout.exercises.map((exercise) => exercise.exerciseName),
      ].join(' ').toLowerCase()

      return searchableText.includes(normalizedQuery)
    })
    : workouts

  return (
    <section
      id="on-demand-workouts"
      tabIndex={-1}
      className="flex scroll-mt-4 flex-col gap-2"
      aria-labelledby="on-demand-workouts-heading"
    >
      <div>
        <h2 id="on-demand-workouts-heading" className="eyebrow">On-demand workouts</h2>
        <p className="mt-1 text-sm text-muted-deep">
          Ready-to-start local workouts. Save one as a template after you finish.
        </p>
      </div>
      {startingWorkout && (
        <p className="sr-only" role="status">Starting {startingWorkout.name}.</p>
      )}
      {errorMessage && <p className="text-sm text-danger" role="alert">{errorMessage}</p>}
      {workouts.length === 0 ? (
        <p className="rounded-lg border border-ink/8 bg-surface p-3 text-sm text-muted">
          No on-demand workouts are available in this app build.
        </p>
      ) : (
        <>
          <label htmlFor="on-demand-workout-search" className="sr-only">
            Search on-demand workouts
          </label>
          <input
            id="on-demand-workout-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Workout, exercise, or minutes"
            className="min-h-11 w-full rounded-sm border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink placeholder:text-muted-deep"
          />
          {visibleWorkouts.length === 0 ? (
            <div className="rounded-lg border border-ink/8 bg-surface p-3">
              <p className="text-sm text-muted" role="status">
                No on-demand workouts match “{query.trim()}”.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-2 min-h-11"
                onClick={() => setQuery('')}
              >
                Clear search
              </Button>
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2" aria-busy={startingSlug != null}>
              {visibleWorkouts.map((workout) => {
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
                        <h3 className="ol-card-title text-ink">{workout.name}</h3>
                        <span className="shrink-0 text-xs font-semibold text-accent">
                          {workout.durationMin} minutes
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-muted">{workout.description}</p>
                      <p className="mt-2 text-xs leading-5 text-muted-deep">
                        {workout.exercises.map((exercise) => exercise.exerciseName).join(' · ')}
                      </p>
                      {hasTimedActivity && (
                        <p className="mt-2 text-xs font-semibold text-accent">
                          Timed activity{timedRounds > 1 ? ` · ${timedRounds} rounds` : ''} · actual duration logged in the workout
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      onClick={() => onStartWorkout(workout.slug)}
                      disabled={disabled || startingSlug != null}
                      aria-label={isStarting ? `Starting ${workout.name}` : `Start ${workout.name}`}
                      size="sm"
                      className="min-h-11 gap-2 font-bold uppercase tracking-label"
                    >
                      <PlayIcon className="h-4 w-4" />
                      {isStarting ? 'Starting...' : 'Start workout'}
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
