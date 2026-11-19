// Planned set volume per muscle for program days, using the canonical weighting
// (primary involvement = 1 set, secondary = 0.5). Pure: muscle lookup is injected.

export interface PlannedSlot {
  exerciseId: string
  targetSets: number | null
  targetDurationS?: number | null
}

export type MuscleInvolvement = { muscleGroupId: number; role: 'primary' | 'secondary' }

export const SECONDARY_SET_CREDIT = 0.5

/** Planned sets per muscle id for one day. Timed activity slots and unset set counts add nothing. */
export function plannedMuscleSets(
  slots: readonly PlannedSlot[],
  musclesFor: (exerciseId: string) => readonly MuscleInvolvement[],
): Map<number, number> {
  const sets = new Map<number, number>()
  for (const slot of slots) {
    if (slot.targetDurationS != null) continue
    const count = slot.targetSets
    if (count == null || !Number.isFinite(count) || count <= 0) continue
    const seen = new Map<number, number>()
    for (const { muscleGroupId, role } of musclesFor(slot.exerciseId)) {
      const credit = role === 'primary' ? 1 : SECONDARY_SET_CREDIT
      // A muscle listed twice counts once, at its strongest involvement.
      seen.set(muscleGroupId, Math.max(seen.get(muscleGroupId) ?? 0, credit))
    }
    for (const [muscleGroupId, credit] of seen) {
      sets.set(muscleGroupId, (sets.get(muscleGroupId) ?? 0) + count * credit)
    }
  }
  return sets
}

/**
 * Average weekly sets per muscle for a program: total sets across one pass of its training days,
 * scaled by how many of those days fit in a week. Null when the program has no training days.
 */
export function weeklyProgramMuscleSets(
  days: readonly { isRestDay: boolean; sets: ReadonlyMap<number, number> }[],
  workoutsPerWeek: number,
): Map<number, number> | null {
  const trainingDays = days.filter((day) => !day.isRestDay)
  if (trainingDays.length === 0 || !(workoutsPerWeek > 0)) return null
  const scale = workoutsPerWeek / trainingDays.length
  const weekly = new Map<number, number>()
  for (const day of trainingDays) {
    for (const [muscleGroupId, sets] of day.sets) {
      weekly.set(muscleGroupId, (weekly.get(muscleGroupId) ?? 0) + sets * scale)
    }
  }
  return weekly
}
