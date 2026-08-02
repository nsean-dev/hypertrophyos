import type { WorkoutExercise } from '../types'

export interface WorkoutSection {
  /** Null for a standalone exercise; otherwise the persisted superset group id. */
  supersetGroup: number | null
  exercises: WorkoutExercise[]
}

/**
 * Builds the execution order for a workout without changing its persisted rows.
 *
 * Valid superset groups are rendered once, at the position of their first member,
 * with all members in their original relative order. A lone group member remains
 * a standalone section because it cannot be executed as a pair.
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
