import type {
  PlanConfig,
  Program,
  ProgramCycleOverride,
  MachineStationProfile,
  TemplateExercise,
} from '../types'

type MachineStationExerciseReference = Pick<MachineStationProfile, 'exerciseIds'>
type CustomExercisePlanReference = Pick<PlanConfig, 'focusExerciseIds'> & {
  machineStationProfiles?: readonly MachineStationExerciseReference[]
}
type CustomExerciseGymProfileReference = {
  machineStationProfiles?: readonly MachineStationExerciseReference[]
}

export interface CustomExerciseReferenceSnapshot {
  /** Indexed workout-slot count; kept as a count so deletion does not load workout history. */
  workoutUseCount: number
  templateExercises: readonly Pick<TemplateExercise, 'exerciseId'>[]
  programCycleOverrides: readonly Pick<ProgramCycleOverride, 'exerciseId'>[]
  planConfig: CustomExercisePlanReference | null | undefined
  gymProfiles: readonly CustomExerciseGymProfileReference[]
  programs: readonly Pick<Program, 'focusExerciseIds'>[]
}

/** Return whether a custom content row is still referenced by any source record. */
export function customExerciseHasReferences(
  exerciseId: string,
  snapshot: CustomExerciseReferenceSnapshot,
): boolean {
  if (snapshot.workoutUseCount > 0) return true
  if (snapshot.templateExercises.some((exercise) => exercise.exerciseId === exerciseId)) return true
  if (snapshot.programCycleOverrides.some((override) => override.exerciseId === exerciseId)) return true
  if (snapshot.planConfig?.focusExerciseIds?.includes(exerciseId)) return true
  if (snapshot.planConfig?.machineStationProfiles?.some((profile) => profile.exerciseIds.includes(exerciseId))) {
    return true
  }
  if (snapshot.gymProfiles.some((profile) =>
    profile.machineStationProfiles?.some((station) => station.exerciseIds.includes(exerciseId)) === true,
  )) {
    return true
  }
  return snapshot.programs.some((program) => program.focusExerciseIds?.includes(exerciseId) === true)
}
