import type { ExerciseSet, WorkoutExercise } from '../types'

export interface WorkoutSection {
  /** Null for a standalone exercise; otherwise the persisted superset group id. */
  supersetGroup: number | null
  exercises: WorkoutExercise[]
}

function orderedExercises(exercises: readonly WorkoutExercise[]): WorkoutExercise[] {
  return [...exercises].sort((a, b) => {
    const aOrder = Number.isInteger(a.orderIndex) && a.orderIndex >= 0
      ? a.orderIndex
      : Number.POSITIVE_INFINITY
    const bOrder = Number.isInteger(b.orderIndex) && b.orderIndex >= 0
      ? b.orderIndex
      : Number.POSITIVE_INFINITY
    return aOrder - bOrder || a.id.localeCompare(b.id)
  })
}

function requiredGuidedSetCount(exercise: Pick<WorkoutExercise, 'targetSets'>): number {
  if (typeof exercise.targetSets !== 'number' || !Number.isFinite(exercise.targetSets)) return 1
  return exercise.targetSets > 0 ? Math.max(1, Math.round(exercise.targetSets)) : 1
}

function validSupersetGroup(value: number | null): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null
}

/**
 * Selects the first execution slot that still needs a source logged set.
 *
 * The cursor is deliberately derived from ExerciseSet rows rather than from a
 * persisted UI pointer. Warm-ups and sets belonging to removed/unknown slots
 * cannot complete an execution slot. When every slot is complete, the last
 * slot remains the useful editing position; an empty execution list returns 0.
 */
export function deriveGuidedIndex(
  exercises: readonly WorkoutExercise[],
  sets: readonly Pick<ExerciseSet, 'workoutExerciseId' | 'isWarmup'>[],
): number {
  if (exercises.length === 0) return 0

  const workingSetCounts = new Map<string, number>()
  for (const set of sets) {
    if (set.isWarmup || typeof set.workoutExerciseId !== 'string') continue
    workingSetCounts.set(
      set.workoutExerciseId,
      (workingSetCounts.get(set.workoutExerciseId) ?? 0) + 1,
    )
  }

  const firstIncomplete = exercises.findIndex((exercise) => {
    if (!exercise || typeof exercise.id !== 'string' || exercise.id.length === 0) return true
    return (workingSetCounts.get(exercise.id) ?? 0) < requiredGuidedSetCount(exercise)
  })
  return firstIncomplete >= 0 ? firstIncomplete : exercises.length - 1
}

/**
 * Group selected workout slots into a fresh superset while preserving the first
 * selected slot's position and the relative order of every slot.
 */
export function buildGroupedWorkoutExercises(
  exercises: readonly WorkoutExercise[],
  selectedIds: ReadonlySet<string>,
  supersetGroup: number,
): WorkoutExercise[] {
  if (validSupersetGroup(supersetGroup) == null) {
    throw new Error('A superset needs a finite non-negative whole group id.')
  }
  const ordered = orderedExercises(exercises)
  const selected = ordered.filter((exercise) => selectedIds.has(exercise.id))
  if (selected.length !== selectedIds.size) throw new Error('Every selected exercise must belong to the workout.')
  if (selected.length < 2) throw new Error('A superset needs at least two exercises.')
  if (selected.some((exercise) => exercise.supersetGroup != null)) {
    throw new Error('Selected exercises must be ungrouped.')
  }
  /*
   * The spec requires this operation to assign a FRESH group id, and until now only the caller
   * enforced it (`operations.ts` uses max(existing) + 1). Nothing stopped a reused id, and a reused
   * id does not fail loudly - it silently merges the new block with the existing group of that
   * number, so the rendered superset would contain exercises the user never selected. Since the
   * whole point of this function is that a block holds exactly the selected slots, the precondition
   * belongs here rather than in one of its callers.
   */
  if (ordered.some((exercise) => exercise.supersetGroup === supersetGroup)) {
    throw new Error('A superset needs a group id that is not already in use.')
  }

  const firstSelectedIndex = ordered.findIndex((exercise) => selectedIds.has(exercise.id))
  const next: WorkoutExercise[] = []
  let inserted = false
  for (let index = 0; index < ordered.length; index += 1) {
    const exercise = ordered[index]
    if (selectedIds.has(exercise.id)) {
      if (!inserted && index === firstSelectedIndex) {
        next.push(...selected.map((item) => ({ ...item, supersetGroup })))
        inserted = true
      }
      continue
    }
    next.push(exercise)
  }
  return next.map((exercise, orderIndex) => ({ ...exercise, orderIndex }))
}

/** Clear one persisted group without changing any logged set records. */
export function buildUngroupedWorkoutExercises(
  exercises: readonly WorkoutExercise[],
  supersetGroup: number,
): WorkoutExercise[] {
  return orderedExercises(exercises).map((exercise, orderIndex) => ({
    ...exercise,
    orderIndex,
    supersetGroup: exercise.supersetGroup === supersetGroup ? null : exercise.supersetGroup,
  }))
}

/**
 * Builds the execution order for a workout without changing its persisted rows.
 *
 * Valid superset groups are rendered once, at the position of their first member,
 * with all members in their original relative order. A lone group member remains
 * a standalone section because it cannot be executed as a group.
 */
export function buildWorkoutSections(exercises: readonly WorkoutExercise[]): WorkoutSection[] {
  const ordered = orderedExercises(exercises)
  const membersByGroup = new Map<number, WorkoutExercise[]>()
  for (const exercise of ordered) {
    const group = validSupersetGroup(exercise.supersetGroup)
    if (group == null) continue
    const members = membersByGroup.get(group) ?? []
    members.push(exercise)
    membersByGroup.set(group, members)
  }

  const validGroups = new Set(
    [...membersByGroup.entries()]
      .filter(([, members]) => members.length >= 2)
      .map(([group]) => group),
  )
  const sections: WorkoutSection[] = []
  const sectionByGroup = new Map<number, WorkoutSection>()

  for (const exercise of ordered) {
    const group = validSupersetGroup(exercise.supersetGroup)
    if (group == null || !validGroups.has(group)) {
      sections.push({ supersetGroup: null, exercises: [exercise] })
      continue
    }

    const existing = sectionByGroup.get(group)
    if (existing) {
      existing.exercises.push(exercise)
      continue
    }

    const section: WorkoutSection = { supersetGroup: group, exercises: [exercise] }
    sectionByGroup.set(group, section)
    sections.push(section)
  }

  return sections
}
