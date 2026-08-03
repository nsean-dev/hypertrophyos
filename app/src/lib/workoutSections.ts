import type { WorkoutExercise } from '../types'

export interface WorkoutSection {
  /** Null for a standalone exercise; otherwise the persisted superset group id. */
  supersetGroup: number | null
  exercises: WorkoutExercise[]
}

function orderedExercises(exercises: readonly WorkoutExercise[]): WorkoutExercise[] {
  return [...exercises].sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id))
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
  const ordered = orderedExercises(exercises)
  const selected = ordered.filter((exercise) => selectedIds.has(exercise.id))
  if (selected.length !== selectedIds.size) throw new Error('Every selected exercise must belong to the workout.')
  if (selected.length < 2) throw new Error('A superset needs at least two exercises.')
  if (selected.some((exercise) => exercise.supersetGroup != null)) {
    throw new Error('Selected exercises must be ungrouped.')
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
  const membersByGroup = new Map<number, WorkoutExercise[]>()
  for (const exercise of exercises) {
    if (exercise.supersetGroup == null) continue
    const members = membersByGroup.get(exercise.supersetGroup) ?? []
    members.push(exercise)
    membersByGroup.set(exercise.supersetGroup, members)
  }

  const validGroups = new Set(
    [...membersByGroup.entries()]
      .filter(([, members]) => members.length >= 2)
      .map(([group]) => group),
  )
  const sections: WorkoutSection[] = []
  const sectionByGroup = new Map<number, WorkoutSection>()

  for (const exercise of exercises) {
    const group = exercise.supersetGroup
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
