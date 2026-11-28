// The one-line context under the Lock Screen rest countdown: what comes after this rest.
// Pure: derived from the workout's exercises (in execution order) and its logged sets.

export interface RestDetailExercise {
  id: string
  name: string
  targetSets: number | null
}

export interface RestDetailSet {
  workoutExerciseId: string
  isWarmup: boolean
  loggedAt: number
}

function plannedSets(exercise: RestDetailExercise): number | null {
  const target = exercise.targetSets
  return typeof target === 'number' && Number.isFinite(target) && target >= 1 ? Math.round(target) : null
}

/**
 * "Next: Bench Press, set 3 of 4" while the last-logged exercise has planned sets left; otherwise
 * the next exercise in order that still has sets to do; "All sets logged" when none remain.
 * Empty when nothing has been logged yet. Warm-ups never count toward planned sets.
 */
export function restActivityDetail(
  exercises: readonly RestDetailExercise[],
  sets: readonly RestDetailSet[],
): string {
  const working = sets.filter((set) => !set.isWarmup && Number.isFinite(set.loggedAt))
  if (working.length === 0) return ''
  const done = new Map<string, number>()
  for (const set of working) done.set(set.workoutExerciseId, (done.get(set.workoutExerciseId) ?? 0) + 1)
  const last = working.reduce((latest, set) => (set.loggedAt >= latest.loggedAt ? set : latest))
  const index = exercises.findIndex((exercise) => exercise.id === last.workoutExerciseId)
  if (index === -1) return ''
  const current = exercises[index]
  const currentTarget = plannedSets(current)
  const currentDone = done.get(current.id) ?? 0
  if (currentTarget != null && currentDone < currentTarget) {
    return `Next: ${current.name}, set ${currentDone + 1} of ${currentTarget}`
  }
  const remaining = (exercise: RestDetailExercise) => {
    const target = plannedSets(exercise)
    const logged = done.get(exercise.id) ?? 0
    return target == null ? logged === 0 : logged < target
  }
  // Prefer what follows in order, then anything earlier that was skipped.
  const next = [...exercises.slice(index + 1), ...exercises.slice(0, index)].find(remaining)
  return next ? `Next: ${next.name}` : 'All sets logged'
}
