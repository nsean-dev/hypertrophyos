// Workout generator — an original, transparent 7-stage pipeline.
// Per Workout-Generator-Spec.md. Consumes plan config + recovery state + the exercise
// DB (+ recent history for progression) and produces an ordered workout with
// prescribed sets/reps/weight. Pure: every stage is a function of its inputs, so each
// is unit-testable. Tunables live in GENERATOR_CONFIG.
import { EXERCISES, getExercise } from '../db/content'
import { MUSCLE_GROUPS, muscleGroupById, muscleName } from '../lib/muscleMap'
import { barbellLoadingIncrementKg } from '../lib/plates'
import { machineStationForExercise } from '../lib/machineStations'
import { exerciseMatchesAnyLimitation, limitationLabel } from '../lib/limitations'
import { clamp } from '../lib/num'
import { plural } from '../lib/plural'
import { isStapleExercise, stapleRank } from '../lib/stapleExercises'
import { variabilityGenerationReason } from '../lib/variability'
import { STRENGTH_CONFIG, workingWeightFromEst1RM, type StrengthConfig } from './strength'
import {
  recommendProgression,
  type LoadingConstraints,
  type ProgressionAction,
  type ProgressionMode,
  type ProgressionPrescription,
  type ProgressionSetPerformance,
} from './progression'
import { maxWeeklySetsForFrequency, targetsFor } from './targets'
import { isBodyweightExercise } from '../lib/bodyweightLoad'
import type {
  Exercise,
  EquipmentPreference,
  Experience,
  Goal,
  MuscleRecoveryState,
  PlanConfig,
  TrainingSplit,
  Variability,
  ExerciseFeedback,
  FitnessDiscipline,
  Region,
  WarmupSetPrescription,
  ExerciseSet,
} from '../types'

export type SplitDay = 'push' | 'pull' | 'legs' | 'hinge' | 'squat' | 'upper' | 'lower' | 'full'

/** Transient controls for one Workout Home generation; never persisted to PlanConfig. */
export interface GeneratorSessionOverrides {
  sessionDurationMin?: number
  sessionEquipment?: readonly string[]
  sessionBodyweightOnly?: boolean
}

function normalizeSessionEquipment(values: readonly string[] | undefined): string[] {
  if (!Array.isArray(values)) return []
  return [...new Set(values.map((value) => String(value).trim()).filter(Boolean))].sort()
}

/** Apply one-session controls to a plan copy while leaving the saved plan untouched. */
export function applyGeneratorSessionOverrides(
  plan: PlanConfig,
  overrides?: GeneratorSessionOverrides,
): PlanConfig {
  if (!overrides) return plan
  const next = { ...plan }
  if (typeof overrides.sessionDurationMin === 'number' && Number.isFinite(overrides.sessionDurationMin)) {
    next.sessionDurationMin = clamp(Math.round(overrides.sessionDurationMin), 10, 180)
  }
  if (overrides.sessionEquipment !== undefined) {
    next.equipment = normalizeSessionEquipment(overrides.sessionEquipment)
  }
  if (typeof overrides.sessionBodyweightOnly === 'boolean') {
    next.bodyweightOnly = overrides.sessionBodyweightOnly
  }
  if (next.bodyweightOnly) next.equipment = []
  return next
}

/** Persistable generation explanations for transient session controls. */
export function generatorSessionOverrideReasons(overrides?: GeneratorSessionOverrides): string[] {
  if (!overrides) return []
  const reasons: string[] = []
  if (typeof overrides.sessionDurationMin === 'number' && Number.isFinite(overrides.sessionDurationMin)) {
    reasons.push(
      `Session duration was set to ${clamp(Math.round(overrides.sessionDurationMin), 10, 180)} minutes for this workout.`,
    )
  }
  if (overrides.sessionBodyweightOnly === true) {
    reasons.push('Session equipment was limited to bodyweight-only movements for this workout.')
  } else if (overrides.sessionEquipment !== undefined) {
    const equipment = normalizeSessionEquipment(overrides.sessionEquipment)
    reasons.push(
      equipment.length > 0
        ? `Session equipment was limited to ${equipment.join(', ')} for this workout.`
        : 'Session equipment override allows all available equipment for this workout.',
    )
  }
  return reasons
}

/** Candidate muscle-group ids per split day (ids from muscleMap.ts). */
const DAY_MUSCLES: Record<SplitDay, number[]> = {
  push: [1, 2, 3], // Chest, Shoulders, Triceps
  pull: [4, 7, 6, 8, 5], // Upper Back, Biceps, Traps, Forearms, Lower Back
  legs: [9, 10, 11, 12, 13, 14], // Quads, Hams, Glutes, Calves, Hips, Abs
  hinge: [10, 11, 5, 14], // Hams, Glutes, Lower Back, Abs
  squat: [9, 11, 12, 13, 14], // Quads, Glutes, Calves, Hips, Abs
  upper: [1, 2, 3, 4, 7, 6, 8], // push + pull
  lower: [9, 10, 11, 12, 13, 14],
  full: [1, 2, 4, 7, 9, 10, 11, 14], // balanced across regions
}

const SPLIT_DAYS: Record<TrainingSplit, SplitDay[]> = {
  full_body: ['full'],
  upper_lower: ['upper', 'lower'],
  push_pull_legs: ['push', 'pull', 'legs'],
  push_pull_hinge_squat: ['push', 'pull', 'hinge', 'squat'],
  push_pull_legs_upper_lower: ['push', 'pull', 'legs', 'upper', 'lower'],
}

/** Expand the configured split into the ordered weekly sessions a program should contain. */
export function splitDaysForTrainingSplit(
  trainingSplit: TrainingSplit,
  workoutsPerWeek: number,
): SplitDay[] {
  const baseDays = SPLIT_DAYS[trainingSplit]
  const count = Math.max(1, Math.round(workoutsPerWeek))
  return Array.from({ length: count }, (_, index) => baseDays[index % baseDays.length])
}

/**
 * Count how often each canonical muscle is a direct candidate in the generated
 * split schedule. Secondary exercise involvement is intentionally not counted:
 * this reports the split's explicit programming frequency.
 */
export function weeklyMuscleFrequencyForSplit(
  trainingSplit: TrainingSplit,
  workoutsPerWeek: number,
): Map<number, number> {
  const frequency = new Map<number, number>(MUSCLE_GROUPS.map((group): [number, number] => [group.id, 0]))
  for (const day of splitDaysForTrainingSplit(trainingSplit, workoutsPerWeek)) {
    for (const muscleId of DAY_MUSCLES[day]) {
      frequency.set(muscleId, (frequency.get(muscleId) ?? 0) + 1)
    }
  }
  return frequency
}

const DAY_NAME: Record<SplitDay, string> = {
  push: 'Push Day',
  pull: 'Pull Day',
  legs: 'Leg Day',
  hinge: 'Hinge Day',
  squat: 'Squat Day',
  upper: 'Upper Body',
  lower: 'Lower Body',
  full: 'Full Body',
}

const LEVEL_RANK: Record<Exercise['level'], number> = { beginner: 0, intermediate: 1, expert: 2 }
const EXP_RANK: Record<Experience, number> = { beginner: 0, intermediate: 1, advanced: 2 }
// Strength-family categories the generator will program (skips stretching/cardio).
const STRENGTH_CATEGORIES = new Set([
  'strength',
  'powerlifting',
  'olympic weightlifting',
  'strongman',
])
const MIN_CIRCUIT_MEMBERS = 2
type ActivityCategory = 'cardio' | 'stretching'

interface DisciplineRankBonuses {
  compound: number
  isolation: number
  powerliftingMovement: number
  olympicMovement: number
}

export interface ExerciseSelectionScoringConfig {
  /** Soft points for compound movements and known equipment tiers. */
  compoundBonus: number
  equipmentTierByType: Readonly<Record<string, number>>
  unknownEquipmentBonus: number
  /** Soft points for familiar/novel exercise preferences. */
  recentlyUsedBonus: number
  variedNoveltyBonus: number
  balancedBonus: number
  /**
   * Soft points for a widely taught staple lift (`lib/stapleExercises.ts`), or any lift the lifter
   * marked "recommend more". Below focus lifts; "recommend less" removes it.
   */
  stapleExerciseBonus: number
  /** Tiny per-position deduction so list order (squat before lunge) settles ties among staples. */
  stapleOrderStep: number
  equipmentPreferenceBonus: number
  equipmentPreferenceGroups: Readonly<Record<EquipmentPreference, readonly string[]>>
}

export interface GeneratorConfig {
  utilization: number
  /** Rolling window for recently used exercises that influence variability ranking. */
  recentExerciseWindowDays: number
  avgSetSeconds: number
  /** Seconds to perform one warm-up set. */
  warmupSetSeconds: number
  /** Seconds of rest after one warm-up set. */
  warmupRestSeconds: number
  /** Expected warm-up rungs per loaded exercise, for budget pricing. */
  expectedWarmupSetsPerExercise: number
  /** Expected working sets per exercise, for budget pricing. */
  expectedSetsPerExercise: number
  restSecondsByExperience: Record<Experience, number>
  /** Multipliers applied to experience rest defaults for generated movement types. */
  restSecondsByMovement: Record<RestMovement, number>
  /** Rest targets are rounded to this many seconds for a predictable timer display. */
  restGranularitySeconds: number
  /** Relative emphasis for incidental muscles on each split day; omitted ids default to 1.0. */
  splitPriorityByDay: Record<SplitDay, Readonly<Record<number, number>>>
  minSetsPerMuscle: number
  maxSetsPerMuscle: number
  maxSetsPerExercise: number
  /** Minimum working-set block when the selector opens a new exercise. */
  minSetsPerNewExercise: number
  /** Maximum number of near-duplicate movement families in a normal session. */
  maxExercisesPerMovementSignature: number
  /** Variability mode that relaxes the movement-family cap when coverage needs it. */
  movementDedupRelaxedVariability: Variability
  recoveryDropThreshold: number
  repRanges: Record<Goal, [number, number]>
  /** Working weight for a compound as a fraction of bodyweight, by experience. */
  bodyweightStrengthFactor: Record<Experience, number>
  /** No-history isolation lifts start at this fraction of the compound bodyweight estimate. */
  isolationBodyweightFactor: number
  /** Cold-start loads are whole-body estimates; a logged dumbbell weight is one dumbbell. */
  dumbbellStartingLoadScale: number
  /**
   * No-history load scale by primary muscle group id, relative to a chest press (1.0). A lift uses
   * the lowest scale among its primary muscles; unlisted groups use 1.
   */
  bodyweightLoadScaleByPrimaryMuscle: Record<number, number>
  /**
   * Per-exercise cold-start scale that replaces the primary-muscle scale where the dataset's
   * muscle tags misjudge the load pattern (the deadlift family is tagged lower back, like a good
   * morning, but is lifted far heavier).
   */
  startingLoadScaleByExerciseId: Readonly<Record<string, number>>
  /** Fallback bump when detailed progression history is not available. */
  progressionStep: number
  weightIncrementKg: number
  supersetRestMultiplier: number
  minSupersetRestSeconds: number
  /** Maximum number of non-competing strength slots in one generated circuit/superset group. */
  maxCircuitMembers: number
  /** Starting duration for a generated strength timed interval. */
  timedIntervalDurationSeconds: number
  /** Number of rounds/sets represented by the generated timed interval slot. */
  timedIntervalTargetSets: number
  /** Load fractions and reps for generated compound warm-up prescriptions. */
  warmupRamps: readonly WarmupRamp[]
  /** Strength-set budget units reserved for each selected activity slot. */
  activityBudgetUnits: number
  focusPointMultiplier: number
  /** Selection bonus for a user-selected cornerstone lift when focus is enabled. */
  focusExerciseBonus: number
  /** Conservative first-load factor applied when seeding from a related lift's est-1RM. */
  relatedLiftConservativeFactor: number
  deprioritizedMultiplier: number
  feedbackMoreBonus: number
  feedbackLessPenalty: number
  feedbackExcludePenalty: number
  feedbackRatingWeight: number
  /** Bonus for concentrating a movement's weighted involvement on its requested primary muscle. */
  primaryMuscleFocusBonus: number
  /** Bonus for a movement force that matches the requested muscle region's normal direction. */
  primaryForceBonus: number
  preferredForceByRegion: Record<Region, string | null>
  /** Movement-selection bias for the plan's fitness discipline. */
  disciplineRankBonuses: Record<FitnessDiscipline, DisciplineRankBonuses>
  /** Soft candidate-ranking points; never override hard eligibility or recovery constraints. */
  selectionScoring: ExerciseSelectionScoringConfig
  /** Estimated weighted target-set credit per working set for the weekly-capacity warning. */
  weeklyTargetCreditPerWorkingSet: number
}

export interface WarmupRamp {
  loadFraction: number
  reps: number
}

export type RestMovement = 'compound' | 'isolation' | 'other'

export const GENERATOR_CONFIG: GeneratorConfig = {
  utilization: 0.8,
  recentExerciseWindowDays: 14,
  selectionScoring: {
    compoundBonus: 60,
    // Standard equipment ranks above less-specific options when higher-priority scores tie.
    equipmentTierByType: {
      barbell: 40,
      dumbbell: 36,
      machine: 32,
      cable: 28,
      'e-z curl bar': 26,
      kettlebells: 20,
      'body only': 18,
      bands: 10,
      'medicine ball': 8,
      'exercise ball': 8,
      'foam roll': 0,
      other: 6,
    },
    unknownEquipmentBonus: 12,
    recentlyUsedBonus: 25,
    variedNoveltyBonus: 25,
    balancedBonus: 12,
    // Above the compound bonus so a staple curl beats a dataset-labelled "compound" drag curl; the
    // compound bonus still orders staples, and feedback overrides staple status (rankExercise).
    stapleExerciseBonus: 65,
    stapleOrderStep: 0.01,
    // Large enough to swap a staple barbell lift for its machine counterpart (and back), but it
    // only reorders candidates the plan's equipment already allows.
    equipmentPreferenceBonus: 40,
    equipmentPreferenceGroups: {
      free_weights: ['barbell', 'dumbbell', 'e-z curl bar', 'kettlebells'],
      machines: ['machine', 'cable'],
    },
  },
  weeklyTargetCreditPerWorkingSet: 2,
  avgSetSeconds: 40,
  // A warm-up set is a few light reps with a short breather, not a working set. These are
  // deliberately conservative: under-costing warm-ups is what let sessions overrun, but
  // over-costing them would trim real training volume out of the session.
  warmupSetSeconds: 25,
  warmupRestSeconds: 45,
  // Shape of a typical block, used only to price warm-up overhead into the budget up front.
  // `warmupRamps` has two rungs, and allocation lands around three working sets per exercise.
  expectedWarmupSetsPerExercise: 2,
  expectedSetsPerExercise: 3,
  restSecondsByExperience: { beginner: 75, intermediate: 90, advanced: 120 },
  restSecondsByMovement: { compound: 1.25, isolation: 0.75, other: 1 },
  restGranularitySeconds: 15,
  splitPriorityByDay: {
    push: { 1: 1, 2: 1, 3: 1 },
    pull: { 4: 1, 7: 1, 6: 0.75, 8: 0.5, 5: 0.5 },
    legs: { 9: 1, 10: 1, 11: 1, 12: 0.75, 13: 0.75, 14: 0.5 },
    hinge: { 10: 1, 11: 1, 5: 0.75, 14: 0.5 },
    squat: { 9: 1, 11: 1, 12: 0.75, 13: 0.75, 14: 0.5 },
    upper: { 1: 1, 2: 1, 3: 1, 4: 1, 7: 1, 6: 0.75, 8: 0.5 },
    lower: { 9: 1, 10: 1, 11: 1, 12: 0.75, 13: 0.75, 14: 0.5 },
    full: { 1: 1, 2: 1, 4: 1, 7: 1, 9: 1, 10: 1, 11: 1, 14: 0.5 },
  },
  minSetsPerMuscle: 2,
  maxSetsPerMuscle: 9,
  maxSetsPerExercise: 4,
  minSetsPerNewExercise: 2,
  maxExercisesPerMovementSignature: 2,
  movementDedupRelaxedVariability: 'varied',
  recoveryDropThreshold: 35,
  // Hypertrophy spans a far wider load range than the legacy "8-12 zone": growth is comparable
  // from roughly 5-30 reps when sets are taken close to failure, with weekly hard-set volume and
  // proximity to failure — not the rep bracket — doing the work. Effort is already governed by the
  // RIR model in progression.ts, so a narrow band only fought real equipment increments (with
  // coarse dumbbell jumps the nearest loadable weight often missed 8-12 entirely). Strength stays
  // narrow and heavy because strength IS load-dependent. See Workout-Generator-Spec.md "Reps".
  repRanges: { strength: [4, 6], build_muscle: [8, 15], endurance: [15, 20], general: [8, 15] },
  bodyweightStrengthFactor: { beginner: 0.4, intermediate: 0.6, advanced: 0.8 },
  isolationBodyweightFactor: 0.4,
  dumbbellStartingLoadScale: 0.4,
  // Typical starting ratio bench 1 : squat 1.2 : deadlift 1.5. Rack pulls and deficit pulls sit
  // just above and below the conventional pull.
  startingLoadScaleByExerciseId: {
    Barbell_Deadlift: 1.5,
    Sumo_Deadlift: 1.5,
    Trap_Bar_Deadlift: 1.5,
    Deficit_Deadlift: 1.35,
    Rack_Pulls: 1.6,
  },
  // Conservative first-session ratios from typical relative strength between patterns: overhead
  // pressing and raises run about half a bench press, curls well under that, legs somewhat above.
  // Only no-history, no-related-lift exercises use this; one logged session replaces it.
  bodyweightLoadScaleByPrimaryMuscle: {
    1: 1, // Chest
    2: 0.5, // Shoulders
    3: 0.7, // Triceps
    4: 0.9, // Upper Back
    5: 1, // Lower Back
    6: 1, // Traps
    7: 0.4, // Biceps
    8: 0.3, // Forearms
    9: 1.2, // Quadriceps
    10: 1, // Hamstrings
    11: 1.2, // Glutes
    12: 1, // Calves
    13: 0.6, // Hips / Adductors
    14: 0.3, // Abdominals
  },
  progressionStep: 0.025,
  weightIncrementKg: 2.5,
  supersetRestMultiplier: 0.65,
  minSupersetRestSeconds: 30,
  maxCircuitMembers: 3,
  timedIntervalDurationSeconds: 30,
  timedIntervalTargetSets: 1,
  warmupRamps: [
    { loadFraction: 0.5, reps: 5 },
    { loadFraction: 0.75, reps: 3 },
  ],
  activityBudgetUnits: 1,
  focusPointMultiplier: 0.25,
  focusExerciseBonus: 100,
  relatedLiftConservativeFactor: 0.85,
  deprioritizedMultiplier: 0.5,
  feedbackMoreBonus: 45,
  feedbackLessPenalty: 30,
  feedbackExcludePenalty: 100,
  feedbackRatingWeight: 8,
  primaryMuscleFocusBonus: 20,
  primaryForceBonus: 8,
  preferredForceByRegion: { push: 'push', pull: 'pull', legs: null, core: null },
  disciplineRankBonuses: {
    general_fitness: { compound: 0, isolation: 0, powerliftingMovement: 0, olympicMovement: 0 },
    bodybuilding: { compound: -12, isolation: 32, powerliftingMovement: 0, olympicMovement: 0 },
    powerlifting: { compound: 20, isolation: -8, powerliftingMovement: 36, olympicMovement: 0 },
    olympic_weightlifting: { compound: 15, isolation: -8, powerliftingMovement: 0, olympicMovement: 46 },
  },
}

/**
 * Preserve qualifying set timestamps per exercise for picker rendering. Future-dated rows are
 * retained but are not considered recent until their timestamp arrives; this avoids a stale
 * live query permanently forgetting a future row when wall-clock time advances.
 */
export function exerciseTimestampsByIdFromHistory(
  sets: readonly Pick<ExerciseSet, 'workoutExerciseId' | 'isWarmup' | 'loggedAt'>[],
  exerciseIdByWorkoutExercise: ReadonlyMap<string, string>,
  now: number,
  config: Pick<GeneratorConfig, 'recentExerciseWindowDays'> = GENERATOR_CONFIG,
): Map<string, number[]> {
  const cutoff = now - config.recentExerciseWindowDays * 86_400_000
  const timestampsByExerciseId = new Map<string, number[]>()
  for (const set of sets) {
    if (set.isWarmup || !Number.isFinite(set.loggedAt) || set.loggedAt < cutoff) continue
    const exerciseId = exerciseIdByWorkoutExercise.get(set.workoutExerciseId)
    if (!exerciseId) continue
    const timestamps = timestampsByExerciseId.get(exerciseId)
    if (timestamps) {
      if (!timestamps.includes(set.loggedAt)) timestamps.push(set.loggedAt)
    } else {
      timestampsByExerciseId.set(exerciseId, [set.loggedAt])
    }
  }
  return timestampsByExerciseId
}

/** Derive the current recent-id set for generation; future rows remain ineligible. */
export function recentExerciseIdsFromHistory(
  sets: readonly Pick<ExerciseSet, 'workoutExerciseId' | 'isWarmup' | 'loggedAt'>[],
  exerciseIdByWorkoutExercise: ReadonlyMap<string, string>,
  now: number,
  config: Pick<GeneratorConfig, 'recentExerciseWindowDays'> = GENERATOR_CONFIG,
): Set<string> {
  const timestampsById = exerciseTimestampsByIdFromHistory(
    sets,
    exerciseIdByWorkoutExercise,
    now,
    config,
  )
  return new Set(
    [...timestampsById].filter(([, timestamps]) => timestamps.some((timestamp) => timestamp <= now))
      .map(([exerciseId]) => exerciseId),
  )
}

/** Resolve the default rest target for a generated exercise from the central rest profile. */
export function restSecondsForExercise(
  exercise: Pick<Exercise, 'mechanic'> | null | undefined,
  experience: Experience,
  cfg: GeneratorConfig = GENERATOR_CONFIG,
  preferredRestSeconds?: number | null,
): number {
  if (
    typeof preferredRestSeconds === 'number' &&
    Number.isFinite(preferredRestSeconds) &&
    preferredRestSeconds >= 0
  ) {
    return Math.round(preferredRestSeconds)
  }
  const movement: RestMovement = exercise?.mechanic === 'compound'
    ? 'compound'
    : exercise?.mechanic === 'isolation'
      ? 'isolation'
      : 'other'
  const base = cfg.restSecondsByExperience[experience]
  const multiplier = cfg.restSecondsByMovement[movement]
  const granularity = cfg.restGranularitySeconds
  return Math.max(0, Math.round((base * multiplier) / granularity) * granularity)
}

export interface GeneratedExercise {
  exerciseId: string
  isFocus: boolean
  targetSets: number
  targetReps: number | null
  targetWeightKg: number | null
  targetDurationS?: number | null
  warmupSets?: WarmupSetPrescription[] | null
  restSeconds: number
  supersetGroup: number | null
  selectionReasons: string[]
  progressionAction?: ProgressionAction
  progressionReasons?: string[]
}

export interface GeneratedWorkout {
  name: string
  day: SplitDay
  exercises: GeneratedExercise[]
  /** Human-readable notes about guards that fired (e.g. a fatigued muscle dropped). */
  notes: string[]
  /** Deterministic user-facing context captured for the generated session. */
  generationReasons: string[]
}

export interface GeneratorProgressionHistory {
  prescription: ProgressionPrescription
  performance: ProgressionSetPerformance[]
  mode?: ProgressionMode
  loading?: LoadingConstraints
}

export interface GeneratorInput {
  plan: PlanConfig
  recovery: MuscleRecoveryState[]
  bodyweightKg: number
  /** Last working weight (kg) per exercise, for progressive overload. */
  lastWeightByExercise: Map<string, number>
  /** Detailed recent performance by exercise, used before the last-weight fallback. */
  progressionByExercise?: Map<string, GeneratorProgressionHistory>
  /** Current best recent est-1RM by exercise, used to seed exercises with no direct history. */
  est1RMByExercise?: ReadonlyMap<string, number>
  /** Strength estimator used for related-lift seeding; defaults to the shared strength config. */
  strengthConfig?: StrengthConfig
  /** Exercise ids used recently, for the variability preference. */
  recentExerciseIds: Set<string>
  /** Explicit split day (Swap/Pick); otherwise the freshest day is auto-picked. */
  day?: SplitDay
  /** Canonical muscle ids selected by the Pick Muscles entry point; bypasses split-day candidates. */
  muscleGroupIds?: number[]
  /** Per-muscle weekly-target deficit multiplier (behind -> boost). Defaults to 1.0. */
  targetDeficit?: Map<number, number>
  /** Current user feedback keyed by exercise id; omitted for neutral legacy behavior. */
  exerciseFeedbackById?: ReadonlyMap<string, ExerciseFeedback>
  config?: GeneratorConfig
}

function recoveredPctOf(recovery: MuscleRecoveryState[], muscleId: number): number {
  return recovery.find((s) => s.muscleGroupId === muscleId)?.recoveredPct ?? 100
}

function normalizeMuscleGroupIds(ids: number[] | undefined): number[] {
  return [...new Set(ids ?? [])]
    .filter((id) => Number.isInteger(id) && muscleGroupById(id) != null)
    .sort((a, b) => a - b)
}

function customWorkoutName(ids: number[]): string {
  const names = ids.map((id) => muscleName(id))
  const label = names.length <= 3
    ? names.join(' + ')
    : `${names.slice(0, 3).join(' + ')} + ${names.length - 3} more`
  return `${label} Workout`
}

function exactLoadsForExercise(plan: PlanConfig, ex: Exercise): number[] {
  if (ex.equipment === 'dumbbell' && plan.dumbbellWeightsKg.length > 0) return plan.dumbbellWeightsKg
  if (ex.equipment === 'kettlebells' && plan.kettlebellWeightsKg.length > 0) return plan.kettlebellWeightsKg
  if (ex.equipment === 'cable' && plan.cableWeightsKg.length > 0) return plan.cableWeightsKg
  const machineStation = ex.equipment === 'machine'
    ? machineStationForExercise(plan.machineStationProfiles, ex.id)
    : null
  if (machineStation?.availableWeightsKg.length) return machineStation.availableWeightsKg
  if (ex.equipment === 'machine' && plan.machineWeightsKg.length > 0) return plan.machineWeightsKg
  if (ex.equipment === 'bands' && plan.bandResistanceKg.length > 0) return plan.bandResistanceKg
  return plan.availableWeightsKg
}

export function loadingConstraintsForExercise(plan: PlanConfig, ex: Exercise): LoadingConstraints {
  const availableWeightsKg = exactLoadsForExercise(plan, ex)
  const machineStation = ex.equipment === 'machine'
    ? machineStationForExercise(plan.machineStationProfiles, ex.id)
    : null
  const isBarbellLoaded = ex.equipment === 'barbell' || ex.equipment === 'e-z curl bar'
  return {
    incrementKg: ex.equipment === 'barbell'
      ? barbellLoadingIncrementKg(plan.availablePlatesKg)
      : machineStation?.loadingIncrementKg ?? plan.loadingIncrementKg,
    ...(availableWeightsKg.length > 0 ? { availableWeightsKg } : {}),
    ...(isBarbellLoaded ? { barWeightKg: plan.barWeightKg } : {}),
  }
}

function planTargetMultipliers(
  plan: PlanConfig,
  cfg: GeneratorConfig,
  targetDeficit?: Map<number, number>,
): Map<number, number> | undefined {
  if (
    !targetDeficit &&
    plan.focusMuscleTargets.length === 0 &&
    plan.deprioritizedMuscleGroupIds.length === 0
  ) {
    return undefined
  }
  const multipliers = new Map(targetDeficit ?? [])
  for (const target of plan.focusMuscleTargets) {
    multipliers.set(
      target.muscleGroupId,
      (multipliers.get(target.muscleGroupId) ?? 1) *
        (1 + target.points * cfg.focusPointMultiplier),
    )
  }
  for (const id of plan.deprioritizedMuscleGroupIds) {
    multipliers.set(id, (multipliers.get(id) ?? 1) * cfg.deprioritizedMultiplier)
  }
  return multipliers
}

const TRAINING_SPLIT_LABEL: Record<TrainingSplit, string> = {
  full_body: 'Full Body',
  upper_lower: 'Upper/Lower',
  push_pull_legs: 'Push/Pull/Legs',
  push_pull_hinge_squat: 'Push/Pull/Hinge/Squat',
  push_pull_legs_upper_lower: 'Push/Pull/Legs/Upper/Lower',
}

/** Explain hard target ceilings or direct split-coverage gaps before the workout starts. */
function targetReachabilityReasons(plan: PlanConfig, cfg: GeneratorConfig): string[] {
  const frequency = weeklyMuscleFrequencyForSplit(plan.trainingSplit, plan.workoutsPerWeek)
  const targets = targetsFor(plan.goal)
  const sessions = splitDaysForTrainingSplit(plan.trainingSplit, plan.workoutsPerWeek).length
  const capLimited: string[] = []
  const notScheduled: string[] = []

  for (const group of MUSCLE_GROUPS) {
    const target = targets.get(group.id) ?? 0
    const sessionsForMuscle = frequency.get(group.id) ?? 0
    const maxWeeklySets = maxWeeklySetsForFrequency(sessionsForMuscle, cfg.maxSetsPerMuscle)
    if (sessionsForMuscle === 0) {
      notScheduled.push(group.name)
    } else if (maxWeeklySets < target) {
      capLimited.push(
        `${group.name} (${sessionsForMuscle} × ${cfg.maxSetsPerMuscle} = ${maxWeeklySets} max vs ${target} target)`,
      )
    }
  }

  const reasons: string[] = []

  /*
   * Time-capacity check.
   *
   * The per-muscle cap below asks "could this muscle receive enough sets if the session had room?"
   * It never asks whether the session HAS room. The binding constraint is usually the set budget
   * shared across every muscle trained that day, not the 9-set ceiling on any one of them.
   *
   * Measured over a simulated week (4 sessions, warm-up-aware budget of 12 working sets), the
   * generator delivers roughly 86 weighted target-sets against ~178 targeted - 12/14 muscles short
   * on push/pull/legs, 14/14 on upper/lower, 13/14 on full body. The weekly-deficit emphasis
   * cannot close that: it redistributes which muscles get sets, it does not create sets that the
   * clock has no room for. Reporting a per-muscle cap as the only obstacle therefore tells the user
   * the wrong thing about why their Targets tab never fills.
   *
   * `weeklyTargetCreditPerWorkingSet` is deliberately generous (default 2.0 vs the ~1.8 measured):
   * a working set earns 1.0 for its primary muscle plus 0.5 per secondary. Over-estimating what a
   * set delivers means this warns only when the shortfall is real and structural, never on a
   * borderline schedule.
   */
  const weeklyWorkingSets = sessions * setBudget(plan, cfg)
  const totalWeeklyTarget = MUSCLE_GROUPS.reduce((sum, group) => sum + (targets.get(group.id) ?? 0), 0)
  const deliverable = weeklyWorkingSets * cfg.weeklyTargetCreditPerWorkingSet
  if (totalWeeklyTarget > 0 && deliverable < totalWeeklyTarget) {
    const shortfallPct = Math.round((1 - deliverable / totalWeeklyTarget) * 100)
    reasons.push(
      `Weekly volume warning: ${plural(sessions, 'session')} of ${plan.sessionDurationMin} minutes ${sessions === 1 ? 'provides' : 'provide'} about ` +
        `${weeklyWorkingSets} working sets, which covers at most ~${Math.round(deliverable)} of the ` +
        `${totalWeeklyTarget} weekly target sets across all muscles (~${shortfallPct}% short). ` +
        `Targets this size need more or longer sessions; the generator will prioritise whichever ` +
        `muscles are furthest behind.`,
    )
  }

  /*
   * Report the BINDING constraint, not every constraint.
   *
   * When total training time is the limit, the per-muscle cap is not what is stopping the user -
   * a 12-set session shared across several muscles never hands any single muscle the 9 it allows.
   * Emitting both produced two warnings that said the same thing, the second a 400-character wall
   * enumerating ten muscles and blaming a cap that was never reached. That is worse than silence:
   * it points the user at "choose a split that trains them more often" when the actual fix is more
   * or longer sessions.
   */
  if (capLimited.length > 0 && reasons.length === 0) {
    reasons.push(
      `Weekly target warning: ${TRAINING_SPLIT_LABEL[plan.trainingSplit]} at ${plural(sessions, 'workout')}/week can only provide ${capLimited.join(', ')} under the ${cfg.maxSetsPerMuscle}-set per-muscle session cap. These targets cannot be reached by generated sessions at this frequency; add a session for the affected muscles or choose a split that trains them more often.`,
    )
  }
  if (notScheduled.length > 0) {
    reasons.push(
      `Split coverage warning: ${TRAINING_SPLIT_LABEL[plan.trainingSplit]} at ${plural(sessions, 'workout')}/week does not directly schedule ${notScheduled.join(', ')}. Any target credit for these muscles must come from secondary exercise involvement.`,
    )
  }
  return reasons
}

function isPrimaryFor(ex: Exercise, muscleId: number): boolean {
  return ex.muscles.some((m) => m.muscleGroupId === muscleId && m.role === 'primary')
}

function primaryMuscleInvolvementShare(ex: Exercise, muscleId: number | undefined): number {
  if (muscleId == null) return 0
  const totalInvolvement = ex.muscles.reduce((sum, muscle) => sum + muscle.weight, 0)
  if (totalInvolvement <= 0) return 0
  const primaryInvolvement = ex.muscles.find(
    (muscle) => muscle.muscleGroupId === muscleId && muscle.role === 'primary',
  )?.weight ?? 0
  return primaryInvolvement / totalInvolvement
}

function primaryForceAlignment(
  ex: Exercise,
  muscleId: number | undefined,
  cfg: GeneratorConfig,
): number {
  const region = muscleId == null ? undefined : muscleGroupById(muscleId)?.region
  const preferredForce = region == null ? null : cfg.preferredForceByRegion[region]
  return preferredForce != null && ex.force === preferredForce ? cfg.primaryForceBonus : 0
}

function respectsPlanConstraints(ex: Exercise, plan: PlanConfig): boolean {
  if (LEVEL_RANK[ex.level] > EXP_RANK[plan.experience] + 1) return false
  if (exerciseMatchesAnyLimitation(ex, plan.limitationTags)) return false
  if (plan.bodyweightOnly) return ex.equipment === 'body only'
  if (plan.equipment.length > 0 && !plan.equipment.includes(ex.equipment ?? '')) {
    return false
  }
  return true
}

function isEligible(ex: Exercise, plan: PlanConfig): boolean {
  return STRENGTH_CATEGORIES.has(ex.category) && respectsPlanConstraints(ex, plan)
}

function isEligibleActivity(ex: Exercise, category: ActivityCategory, plan: PlanConfig): boolean {
  return !ex.isCustom && ex.category === category && respectsPlanConstraints(ex, plan)
}

/** Pick the split day whose candidate muscles are most recovered on average. */
export function pickDay(plan: PlanConfig, recovery: MuscleRecoveryState[]): SplitDay {
  const days = SPLIT_DAYS[plan.trainingSplit]
  let best = days[0]
  let bestScore = -1
  for (const d of days) {
    const ids = DAY_MUSCLES[d]
    const avg = ids.reduce((s, id) => s + recoveredPctOf(recovery, id), 0) / ids.length
    if (avg > bestScore) {
      bestScore = avg
      best = d
    }
  }
  return best
}

/**
 * Estimate the wall-clock seconds a generated session will actually take.
 *
 * This is the measurement the spec's re-estimate clause asks for. It is exported and guarded by a
 * test rather than wired into a post-hoc trim: pricing warm-ups into `setBudget` up front keeps
 * sessions inside their duration far more accurately (worst case 154% -> 102%), while a trim that
 * runs after allocation necessarily fights the allocation itself - it broke the equal-emphasis
 * guarantee between two Pick Muscles targets and collapsed the per-activity budget reservation on
 * short sessions. Prevention beat correction here, so this function's job is to prove the promise
 * holds, not to patch it afterwards.
 *
 * Activity slots are excluded: the generator does not prescribe their duration (see
 * Activity-Logging-Spec.md), so there is no honest number to add for them.
 */
export function estimateSessionSeconds(
  exercises: readonly GeneratedExercise[],
  cfg: GeneratorConfig = GENERATOR_CONFIG,
): number {
  let total = 0
  for (const exercise of exercises) {
    if (exercise.targetReps == null && exercise.targetDurationS == null) {
      // Activity slots (cardio/stretching) carry no prescribed duration, so there is no honest
      // per-slot number to add. Stage 2 already reserved `activityBudgetUnits` set-equivalents of
      // time for each one; price them at exactly that rate so the reservation is not silently
      // handed back to strength work by this re-estimate.
      total += cfg.activityBudgetUnits * (cfg.avgSetSeconds + exercise.restSeconds)
      continue
    }
    total += exercise.targetSets * (cfg.avgSetSeconds + exercise.restSeconds)
    total += (exercise.warmupSets?.length ?? 0) * (cfg.warmupSetSeconds + cfg.warmupRestSeconds)
  }
  return total
}

/** Stage 2 — translate session length into a working-set budget. */
export function setBudget(plan: PlanConfig, cfg: GeneratorConfig): number {
  const rest = cfg.restSecondsByExperience[plan.experience]
  /*
   * Warm-up sets are real minutes in the gym and were previously invisible to this budget, which
   * priced a session purely in working sets. Measured across the experience x duration x day
   * matrix, that put 71 of 72 configurations over the requested session length - the worst,
   * intermediate/45min/full-body, at 154% (69 minutes for a 45-minute request).
   *
   * Rather than fill an over-optimistic budget and trim afterwards, charge each working set its
   * share of the warm-up time it drags along: a block of `expectedSetsPerExercise` working sets
   * carries `expectedWarmupSetsPerExercise` rungs. Keeping the budget honest means "fill the
   * budget" and "fit the clock" stop contradicting each other, so the proportional allocation and
   * the activity reservation both survive intact.
   *
   * Only charged when the user actually gets warm-ups; disabling them returns the time.
   */
  const warmupPerSet = plan.warmupSetsEnabled
    ? (cfg.expectedWarmupSetsPerExercise / cfg.expectedSetsPerExercise) *
      (cfg.warmupSetSeconds + cfg.warmupRestSeconds)
    : 0
  const timePerSet = cfg.avgSetSeconds + rest + warmupPerSet
  return Math.max(0, Math.floor((plan.sessionDurationMin * 60 * cfg.utilization) / timePerSet))
}

/** Stage 1 + 3 — emphasis (recovery-weighted) then a set allocation per muscle. */
export function allocateSets(
  candidates: number[],
  recovery: MuscleRecoveryState[],
  budget: number,
  cfg: GeneratorConfig,
  targetDeficit?: Map<number, number>,
  splitPriority?: Readonly<Record<number, number>>,
): { sets: Map<number, number>; notes: string[] } {
  const notes: string[] = []
  const emphasis = new Map<number, number>()
  for (const id of candidates) {
    const rec = recoveredPctOf(recovery, id)
    if (rec < cfg.recoveryDropThreshold) {
      notes.push(`${muscleName(id)} skipped — only ${rec}% recovered`)
      continue
    }
    // emphasis = recovery x split_priority(1.0) x weekly-target deficit
    emphasis.set(
      id,
      (rec / 100) * (splitPriority?.[id] ?? 1) * (targetDeficit?.get(id) ?? 1),
    )
  }

  const sets = new Map<number, number>()
  if (budget < cfg.minSetsPerMuscle) return { sets, notes }

  // Rank included muscles by emphasis; drop the lowest until the floor fits the budget.
  let included = [...emphasis.keys()].sort((a, b) => emphasis.get(b)! - emphasis.get(a)!)
  while (included.length * cfg.minSetsPerMuscle > budget && included.length > 1) {
    included = included.slice(0, -1)
  }
  const incTotal = included.reduce((s, id) => s + emphasis.get(id)!, 0)
  if (incTotal <= 0) return { sets, notes }

  // Proportional allocation: sets(m) = budget x emphasis(m)/Σemphasis, floored/capped.
  // (A proportional split, not all-to-the-freshest, so no single muscle hogs the budget.)
  for (const id of included) {
    const quota = (budget * emphasis.get(id)!) / incTotal
    sets.set(id, Math.min(cfg.maxSetsPerMuscle, Math.max(cfg.minSetsPerMuscle, Math.round(quota))))
  }
  return { sets, notes }
}

export function scoreExerciseFeedback(
  feedback: ExerciseFeedback | undefined,
  cfg: GeneratorConfig,
): number {
  if (!feedback) return 0
  let score = 0
  if (feedback.recommendation === 'more') score += cfg.feedbackMoreBonus
  else if (feedback.recommendation === 'less') score -= cfg.feedbackLessPenalty
  else if (feedback.recommendation === 'exclude') score -= cfg.feedbackExcludePenalty
  if (feedback.rating != null) score += (feedback.rating - 3) * cfg.feedbackRatingWeight
  return score
}

export interface RelatedLiftEstimate {
  exercise: Exercise
  est1RMKg: number
}

function primaryOverlap(target: Exercise, candidate: Exercise): number {
  const targetPrimary = new Set(
    target.muscles.filter((muscle) => muscle.role === 'primary').map((muscle) => muscle.muscleGroupId),
  )
  return candidate.muscles.filter(
    (muscle) => muscle.role === 'primary' && targetPrimary.has(muscle.muscleGroupId),
  ).length
}

function isPowerliftingMovement(ex: Exercise): boolean {
  return ex.category === 'powerlifting' || /\b(bench press|squat|deadlift)\b/i.test(ex.name)
}

function isOlympicMovement(ex: Exercise): boolean {
  return ex.category === 'olympic weightlifting' || /\b(clean|snatch|jerk)\b/i.test(ex.name)
}

/** Score the discipline-specific movement preference without changing goal rep ranges. */
export function fitnessDisciplineBonus(
  ex: Exercise,
  discipline: FitnessDiscipline,
  cfg: GeneratorConfig,
): number {
  const bonuses = cfg.disciplineRankBonuses[discipline]
  let score = 0
  if (ex.mechanic === 'compound') score += bonuses.compound
  else if (ex.mechanic === 'isolation') score += bonuses.isolation
  if (isPowerliftingMovement(ex)) score += bonuses.powerliftingMovement
  if (isOlympicMovement(ex)) score += bonuses.olympicMovement
  return score
}

function fitnessDisciplineReason(ex: Exercise, discipline: FitnessDiscipline): string | null {
  if (discipline === 'bodybuilding' && ex.mechanic === 'isolation') {
    return 'Bodybuilding discipline favored targeted isolation work.'
  }
  if (discipline === 'powerlifting' && isPowerliftingMovement(ex)) {
    return 'Powerlifting discipline favored a competition lift pattern.'
  }
  if (discipline === 'olympic_weightlifting' && isOlympicMovement(ex)) {
    return 'Olympic weightlifting discipline favored a clean, snatch, or jerk pattern.'
  }
  return null
}

function relatedLiftRank(target: Exercise, candidate: Exercise): [number, number, number, number] {
  return [
    primaryOverlap(target, candidate),
    Number(target.mechanic != null && target.mechanic === candidate.mechanic),
    Number(target.category === candidate.category),
    Number(target.equipment != null && target.equipment === candidate.equipment),
  ]
}

/** Find the strongest compatible performed lift for a target with no direct history. */
export function findRelatedLiftEst1RM(
  target: Exercise,
  est1RMByExercise: ReadonlyMap<string, number> | undefined,
): RelatedLiftEstimate | null {
  if (!est1RMByExercise) return null
  const candidates: RelatedLiftEstimate[] = []
  for (const candidate of EXERCISES) {
    if (candidate.id === target.id || !STRENGTH_CATEGORIES.has(candidate.category)) continue
    const estimate = est1RMByExercise.get(candidate.id)
    if (estimate == null || !Number.isFinite(estimate) || estimate <= 0) continue
    if (primaryOverlap(target, candidate) === 0) continue
    candidates.push({ exercise: candidate, est1RMKg: estimate })
  }
  candidates.sort((a, b) => {
    const aRank = relatedLiftRank(target, a.exercise)
    const bRank = relatedLiftRank(target, b.exercise)
    for (let i = 0; i < aRank.length; i += 1) {
      if (aRank[i] !== bRank[i]) return bRank[i] - aRank[i]
    }
    if (a.est1RMKg !== b.est1RMKg) return b.est1RMKg - a.est1RMKg
    return a.exercise.id.localeCompare(b.exercise.id)
  })
  return candidates[0] ?? null
}

/** +bonus for the preferred equipment family, -bonus for the other one, 0 for neutral gear. */
export function equipmentPreferenceBonus(
  ex: Pick<Exercise, 'equipment'>,
  preference: EquipmentPreference | undefined,
  cfg: GeneratorConfig = GENERATOR_CONFIG,
): number {
  if (preference == null) return 0
  const groups = cfg.selectionScoring.equipmentPreferenceGroups
  const equipment = ex.equipment ?? ''
  const other: EquipmentPreference = preference === 'free_weights' ? 'machines' : 'free_weights'
  if (groups[preference].includes(equipment)) return cfg.selectionScoring.equipmentPreferenceBonus
  if (groups[other].includes(equipment)) return -cfg.selectionScoring.equipmentPreferenceBonus
  return 0
}

export function rankExercise(
  ex: Exercise,
  recent: Set<string>,
  variability: Variability,
  feedbackById: ReadonlyMap<string, ExerciseFeedback> | undefined,
  discipline: FitnessDiscipline,
  cfg: GeneratorConfig,
  focusOrder?: ReadonlyMap<string, number>,
  targetMuscleId?: number,
  equipmentPreference?: EquipmentPreference,
): number {
  let score = ex.mechanic === 'compound' ? cfg.selectionScoring.compoundBonus : 0
  score += cfg.selectionScoring.equipmentTierByType[ex.equipment ?? ''] ??
    cfg.selectionScoring.unknownEquipmentBonus
  // Annotation count measures source coverage, not movement quality. Reward a candidate
  // when the requested primary muscle accounts for more of its weighted involvement.
  score += cfg.primaryMuscleFocusBonus * primaryMuscleInvolvementShare(ex, targetMuscleId)
  score += primaryForceAlignment(ex, targetMuscleId, cfg)
  score += fitnessDisciplineBonus(ex, discipline, cfg)
  score += equipmentPreferenceBonus(ex, equipmentPreference, cfg)
  // Staple status is a default the lifter's own feedback overrides: "recommend less" removes it,
  // "recommend more" grants it, so a liked niche lift still outranks an untouched staple.
  const recommendation = feedbackById?.get(ex.id)?.recommendation
  if (recommendation === 'more' || (recommendation !== 'less' && isStapleExercise(ex.id))) {
    score += cfg.selectionScoring.stapleExerciseBonus - stapleRank(ex.id) * cfg.selectionScoring.stapleOrderStep
  }
  const usedRecently = recent.has(ex.id)
  if (variability === 'consistent') {
    score += usedRecently ? cfg.selectionScoring.recentlyUsedBonus : 0
  } else if (variability === 'varied') {
    score += usedRecently ? 0 : cfg.selectionScoring.variedNoveltyBonus
  } else {
    score += cfg.selectionScoring.balancedBonus
  }
  const focusIndex = focusOrder?.get(ex.id)
  if (focusIndex != null) score += cfg.focusExerciseBonus - focusIndex
  score += scoreExerciseFeedback(feedbackById?.get(ex.id), cfg)
  return score
}

function selectionReasonsFor(
  ex: Exercise,
  input: GeneratorInput,
  primaryMuscleId?: number,
  focusOrder?: ReadonlyMap<string, number>,
  activityLabel?: string,
): string[] {
  const reasons: string[] = []
  if (activityLabel) {
    reasons.push(`Added because ${activityLabel} is enabled in your plan.`)
  } else if (primaryMuscleId != null) {
    reasons.push(`Primary mover for ${muscleName(primaryMuscleId)}.`)
  } else {
    const primaryNames = ex.muscles
      .filter((muscle) => muscle.role === 'primary')
      .map((muscle) => muscleName(muscle.muscleGroupId))
    if (primaryNames.length > 0) reasons.push(`Primary movement for ${primaryNames.join(' and ')}.`)
  }

  const disciplineReason = fitnessDisciplineReason(ex, input.plan.fitnessDiscipline)
  if (disciplineReason) reasons.push(disciplineReason)

  if (ex.mechanic === 'compound') {
    reasons.push('Compound movement supports time-efficient coverage.')
  } else if (ex.mechanic === 'isolation') {
    reasons.push('Isolation movement fills targeted muscle volume.')
  }

  const secondaryNames = ex.muscles
    .filter((muscle) => muscle.role === 'secondary')
    .map((muscle) => muscleName(muscle.muscleGroupId))
  if (secondaryNames.length > 0 && !activityLabel) {
    reasons.push(`Also credits ${secondaryNames.slice(0, 3).join(', ')} as secondary work.`)
  }

  if (focusOrder?.has(ex.id)) reasons.push('Selected as a focus lift in your plan.')

  const usedRecently = input.recentExerciseIds.has(ex.id)
  if (input.plan.exerciseVariability === 'consistent' && usedRecently) {
    reasons.push('Kept a recently used lift for continuity.')
  } else if (input.plan.exerciseVariability === 'varied' && !usedRecently) {
    reasons.push('Chosen for variety because it was not used recently.')
  }

  const feedback = input.exerciseFeedbackById?.get(ex.id)
  if (feedback?.recommendation === 'more') reasons.push('Your recommend-more preference supported this choice.')
  if (feedback?.rating != null && feedback.rating > 3) {
    reasons.push(`Your ${feedback.rating}/5 exercise rating supported this choice.`)
  }
  // Last, so the lifter's own continuity and feedback reasons win the four-reason cap.
  if (!activityLabel && isStapleExercise(ex.id) && feedback?.recommendation !== 'less') {
    reasons.push('A widely used staple lift for this muscle.')
  }

  return reasons.slice(0, 4)
}

const MOVEMENT_FAMILY_RULES: readonly [string, RegExp][] = [
  [
    'horizontal_press',
    /\b(?:bench|floor|guillotine)\b.*\b(?:press|skull crusher)\b|\b(?:press|skull crusher)\b.*\b(?:bench|floor|guillotine)\b/i,
  ],
  [
    'vertical_press',
    /\b(?:military|overhead|shoulder|bradford|rocky)\b.*\b(?:press|raise)\b|\b(?:press|raise)\b.*\b(?:military|overhead|shoulder|bradford|rocky)\b/i,
  ],
  ['row', /\brow\b/i],
  ['pulldown', /\b(?:pull\s*up|chin\s*up|pull\s*down|pulldown)\b/i],
  ['curl', /\bcurl\b/i],
  ['extension', /\bextension\b|\bskull crusher\b/i],
  ['squat', /\bsquat\b/i],
  ['deadlift', /\bdeadlift\b/i],
  ['lunge', /\blunge\b/i],
  ['raise', /\braise\b/i],
  ['fly', /\bflye?\b/i],
  ['press', /\bpress\b/i],
]

const MOVEMENT_NAME_MODIFIERS = new Set([
  'alternating',
  'barbell',
  'cable',
  'close',
  'decline',
  'dumbbell',
  'e',
  'ez',
  'grip',
  'incline',
  'kettlebell',
  'lying',
  'machine',
  'medium',
  'neutral',
  'one',
  'overhand',
  'seated',
  'single',
  'standing',
  'underhand',
  'wide',
])

function movementFamilyForName(name: string): string {
  const family = MOVEMENT_FAMILY_RULES.find(([, pattern]) => pattern.test(name))?.[0]
  if (family) return family

  const stem = name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0 && !MOVEMENT_NAME_MODIFIERS.has(word))
  return stem.slice(0, 4).join('_') || 'other'
}

/** Stable force/equipment/name-family key used to suppress near-duplicate slots. */
export function exerciseMovementSignature(
  ex: Pick<Exercise, 'name' | 'force' | 'equipment'>,
): string {
  return [ex.force ?? 'unknown', ex.equipment ?? 'unknown', movementFamilyForName(ex.name)].join(':')
}

/** Stage 4 — pick exercises per muscle, crediting compound lifts to secondaries.
 *
 * `stimulusNeed` is measured in credited muscle-sets, while `actualSets` is measured
 * in working sets that consume the Stage 2 time budget. They must not share a
 * counter: a compound can reduce a secondary muscle's need without making the
 * corresponding time disappear. The first pass gives every scheduled muscle a
 * direct anchor before secondary credit is allowed to affect later selection;
 * residual stimulus is then filled, and any remaining time first deepens selected
 * exercise blocks before opening a new exercise with a substantive set block.
 */
function selectExercises(
  sets: Map<number, number>,
  orderedMuscleIds: number[],
  input: GeneratorInput,
  cfg: GeneratorConfig,
  actualSetBudget: number,
): { ex: Exercise; primaryMuscle: number; sets: number; selectionReasons: string[] }[] {
  const stimulusNeed = new Map(sets)
  const order = orderedMuscleIds.filter((id) => sets.has(id))
  const workingSetBudget = Math.max(0, Math.floor(actualSetBudget))
  const used = new Set<string>()
  const maxExerciseSets = Math.max(1, Math.floor(cfg.maxSetsPerExercise))
  const minNewExerciseSets = Math.max(
    1,
    Math.min(maxExerciseSets, Math.floor(cfg.minSetsPerNewExercise)),
  )
  const maxMovementSignatureCount = Math.max(1, Math.floor(cfg.maxExercisesPerMovementSignature))
  const relaxMovementDedup = input.plan.exerciseVariability === cfg.movementDedupRelaxedVariability
  const focusOrder = input.plan.focusExercisesEnabled
    ? new Map((input.plan.focusExerciseIds ?? []).map((id, index) => [id, index]))
    : undefined
  const chosen: { ex: Exercise; primaryMuscle: number; sets: number; selectionReasons: string[] }[] = []
  const primarySetsByMuscle = new Map<number, number>()
  const movementSignatureCounts = new Map<string, number>()
  let actualSets = 0

  const movementSignatureAvailable = (ex: Exercise): boolean => {
    if (relaxMovementDedup) return true
    return (movementSignatureCounts.get(exerciseMovementSignature(ex)) ?? 0) < maxMovementSignatureCount
  }

  const rankedPoolFor = (muscleId: number): Exercise[] => {
    const eligiblePool = EXERCISES.filter(
      (e) => !used.has(e.id) && isPrimaryFor(e, muscleId) && isEligible(e, input.plan),
    )
    const preferredPool = eligiblePool.filter(
      (e) => input.exerciseFeedbackById?.get(e.id)?.recommendation !== 'exclude',
    )
    const pool = preferredPool.length > 0 ? preferredPool : eligiblePool
    // Keep the diversity guard preference-first, but retain the old eligible
    // fallback when every candidate would repeat a saturated movement family.
    const dedupedPool = pool.filter(movementSignatureAvailable)
    const selectionPool = dedupedPool.length > 0 ? dedupedPool : pool
    selectionPool.sort((a, b) => {
      const d = rankExercise(
        b,
        input.recentExerciseIds,
        input.plan.exerciseVariability,
        input.exerciseFeedbackById,
        input.plan.fitnessDiscipline,
        cfg,
        focusOrder,
        muscleId,
        input.plan.equipmentPreference,
      ) - rankExercise(
        a,
        input.recentExerciseIds,
        input.plan.exerciseVariability,
        input.exerciseFeedbackById,
        input.plan.fitnessDiscipline,
        cfg,
        focusOrder,
        muscleId,
        input.plan.equipmentPreference,
      )
      return d !== 0 ? d : a.id.localeCompare(b.id)
    })
    return selectionPool
  }

  const recordSets = (muscleId: number, ex: Exercise, setCount: number): void => {
    if (setCount <= 0) return
    actualSets += setCount
    primarySetsByMuscle.set(muscleId, (primarySetsByMuscle.get(muscleId) ?? 0) + setCount)
    stimulusNeed.set(muscleId, Math.max(0, (stimulusNeed.get(muscleId) ?? 0) - setCount))

    // Credit is stimulus accounting only. It changes later priority, not the
    // number of actual working sets still available to fit the session.
    if (ex.mechanic !== 'compound') return
    for (const m of ex.muscles) {
      if (m.role !== 'secondary' || !stimulusNeed.has(m.muscleGroupId)) continue
      const credit = setCount * m.weight
      stimulusNeed.set(
        m.muscleGroupId,
        Math.max(0, (stimulusNeed.get(m.muscleGroupId) ?? 0) - credit),
      )
    }
  }

  const choose = (
    muscleId: number,
    requestedSets: number,
    maxAvailableSets = workingSetBudget - actualSets,
  ): boolean => {
    if (actualSets >= workingSetBudget || requestedSets <= 0) return false
    const pool = rankedPoolFor(muscleId)
    if (pool.length === 0) return false

    const primaryCapacity = cfg.maxSetsPerMuscle - (primarySetsByMuscle.get(muscleId) ?? 0)
    const availableSets = Math.min(
      workingSetBudget - actualSets,
      Math.max(0, Math.floor(maxAvailableSets)),
    )
    if (primaryCapacity < minNewExerciseSets || availableSets < minNewExerciseSets) return false
    const exSets = Math.min(
      Math.max(Math.ceil(requestedSets), minNewExerciseSets),
      maxExerciseSets,
      primaryCapacity,
      availableSets,
    )
    if (exSets < 1) return false

    const ex = pool[0]
    const primaryMuscleCount = ex.muscles.filter((muscle) => muscle.role === 'primary').length
    used.add(ex.id)
    chosen.push({
      ex,
      primaryMuscle: muscleId,
      sets: exSets,
      // A movement with multiple primary muscles should explain the complete primary coverage,
      // rather than claiming that the currently allocated muscle is its only primary target.
      selectionReasons: selectionReasonsFor(
        ex,
        input,
        primaryMuscleCount > 1 ? undefined : muscleId,
        focusOrder,
      ),
    })
    movementSignatureCounts.set(
      exerciseMovementSignature(ex),
      (movementSignatureCounts.get(exerciseMovementSignature(ex)) ?? 0) + 1,
    )
    recordSets(muscleId, ex, exSets)
    return true
  }

  const addSetsToSelection = (selection: (typeof chosen)[number], requestedSets: number): boolean => {
    if (actualSets >= workingSetBudget || requestedSets <= 0) return false
    const primaryCapacity = cfg.maxSetsPerMuscle - (primarySetsByMuscle.get(selection.primaryMuscle) ?? 0)
    const exerciseCapacity = maxExerciseSets - selection.sets
    const availableSets = Math.min(workingSetBudget - actualSets, primaryCapacity, exerciseCapacity)
    if (availableSets < 1) return false
    const addedSets = Math.min(Math.max(1, Math.ceil(requestedSets)), availableSets)
    selection.sets += addedSets
    recordSets(selection.primaryMuscle, selection.ex, addedSets)
    return true
  }

  const deepenExistingFor = (muscleId: number, requestedSets: number): boolean => {
    const candidates = chosen
      .filter((selection) => selection.primaryMuscle === muscleId && selection.sets < maxExerciseSets)
      .sort((a, b) => b.sets - a.sets || chosen.indexOf(a) - chosen.indexOf(b))
    const selection = candidates[0]
    return selection != null && addSetsToSelection(selection, requestedSets)
  }

  // Direct coverage pass. Reserve a full new-exercise block for every later
  // scheduled muscle so a large first compound cannot consume its budget.
  for (let index = 0; index < order.length; index += 1) {
    const muscleId = order[index]
    const laterMuscleBlocks = (order.length - index - 1) * minNewExerciseSets
    const capacityAfterReservation = workingSetBudget - actualSets - laterMuscleBlocks
    if (capacityAfterReservation < 1) break
    const requestedSets = Math.min(
      Math.max(1, Math.ceil(stimulusNeed.get(muscleId) ?? 1)),
      maxExerciseSets,
      capacityAfterReservation,
    )
    choose(muscleId, requestedSets, capacityAfterReservation)
  }

  // Fill any remaining credited stimulus, including leftovers below the old
  // minimum. A blocked muscle cannot make this loop spin forever when its pool
  // is exhausted by deduplication or plan constraints.
  const blockedStimulusMuscles = new Set<number>()
  while (actualSets < workingSetBudget) {
    const nextMuscle = order
      .filter((id) =>
        !blockedStimulusMuscles.has(id) &&
        (stimulusNeed.get(id) ?? 0) > 0 &&
        (primarySetsByMuscle.get(id) ?? 0) < cfg.maxSetsPerMuscle,
      )
      .sort((a, b) => {
        const needDifference = (stimulusNeed.get(b) ?? 0) - (stimulusNeed.get(a) ?? 0)
        return needDifference !== 0 ? needDifference : order.indexOf(a) - order.indexOf(b)
      })[0]
    if (nextMuscle == null) break
    const requestedSets = stimulusNeed.get(nextMuscle) ?? 1
    const selected = deepenExistingFor(nextMuscle, requestedSets) || choose(nextMuscle, requestedSets)
    if (!selected) blockedStimulusMuscles.add(nextMuscle)
  }

  // Stimulus may be fully covered before the time budget is. Use the remaining
  // working-set units rather than returning a half-length session. Backfill
  // first deepens existing exercise blocks; only then does it open a new block.
  const blockedBackfillMuscles = new Set<number>()
  while (actualSets < workingSetBudget) {
    const deepenSelection = chosen
      .filter((selection) => {
        const primarySets = primarySetsByMuscle.get(selection.primaryMuscle) ?? 0
        return selection.sets < maxExerciseSets && primarySets < cfg.maxSetsPerMuscle
      })
      .sort((a, b) => chosen.indexOf(a) - chosen.indexOf(b))[0]
    if (deepenSelection && addSetsToSelection(deepenSelection, workingSetBudget - actualSets)) continue

    const backfillOrder = order
      .map((id, index) => ({ id, index }))
      .filter(({ id }) =>
        !blockedBackfillMuscles.has(id) &&
        (primarySetsByMuscle.get(id) ?? 0) < cfg.maxSetsPerMuscle,
      )
      .sort((a, b) => {
        const setDifference =
          (primarySetsByMuscle.get(a.id) ?? 0) - (primarySetsByMuscle.get(b.id) ?? 0)
        return setDifference !== 0 ? setDifference : a.index - b.index
      })

    let madeProgress = false
    for (const { id } of backfillOrder) {
      if (choose(id, workingSetBudget - actualSets)) {
        madeProgress = true
        break
      }
      blockedBackfillMuscles.add(id)
    }
    if (!madeProgress) break
  }
  return chosen
}

interface ActivitySelection {
  exercises: { exercise: Exercise; selectionReasons: string[] }[]
  notes: string[]
  reasons: string[]
}

/** Select at most one deterministic activity slot for each enabled plan toggle. */
function selectActivityExercises(input: GeneratorInput, cfg: GeneratorConfig): ActivitySelection {
  const requested: Array<{ category: ActivityCategory; label: string; enabled: boolean }> = [
    { category: 'cardio', label: 'Cardio', enabled: input.plan.cardioEnabled },
    { category: 'stretching', label: 'Stretching', enabled: input.plan.stretchingEnabled },
  ]
  const used = new Set<string>()
  const exercises: ActivitySelection['exercises'] = []
  const notes: string[] = []
  const reasons: string[] = []

  for (const request of requested) {
    if (!request.enabled) continue
    const eligible = EXERCISES.filter(
      (ex) =>
        !used.has(ex.id) &&
        isEligibleActivity(ex, request.category, input.plan),
    )
    const preferred = eligible.filter(
      (ex) => input.exerciseFeedbackById?.get(ex.id)?.recommendation !== 'exclude',
    )
    const pool = preferred.length > 0 ? preferred : eligible
    if (pool.length === 0) {
      notes.push(`${request.label} skipped — no eligible exercise matches the current plan`)
      continue
    }
    pool.sort((a, b) => {
      const d = rankExercise(
        b,
        input.recentExerciseIds,
        input.plan.exerciseVariability,
        input.exerciseFeedbackById,
        input.plan.fitnessDiscipline,
        cfg,
        undefined,
        undefined,
        input.plan.equipmentPreference,
      ) - rankExercise(
        a,
        input.recentExerciseIds,
        input.plan.exerciseVariability,
        input.exerciseFeedbackById,
        input.plan.fitnessDiscipline,
        cfg,
        undefined,
        undefined,
        input.plan.equipmentPreference,
      )
      return d !== 0 ? d : a.id.localeCompare(b.id)
    })
    const selected = pool[0]
    exercises.push({
      exercise: selected,
      selectionReasons: selectionReasonsFor(selected, input, undefined, undefined, request.label),
    })
    reasons.push(`${request.label} was added because it is enabled in your plan.`)
    used.add(selected.id)
  }

  return { exercises, notes, reasons }
}

function round(weight: number, increment: number): number {
  return Math.max(increment, Math.round(weight / increment) * increment)
}

/** Round a load (kg) to what this exercise can actually be loaded with on the lifter's equipment. */
export function roundToAvailableLoad(targetKg: number, plan: PlanConfig, ex: Exercise): number {
  return generatedWeightFromTarget(targetKg, loadingConstraintsForExercise(plan, ex))
}

/** Round a generated fallback target through exact equipment loads when available. */
function generatedWeightFromTarget(
  targetKg: number,
  loading: LoadingConstraints,
  currentKg?: number,
): number {
  const barWeightKg = typeof loading.barWeightKg === 'number' &&
    Number.isFinite(loading.barWeightKg) && loading.barWeightKg > 0
    ? loading.barWeightKg
    : 0
  const availableWeightsKg = [...new Set(
    (loading.availableWeightsKg ?? [])
      .filter((weightKg) => Number.isFinite(weightKg) && weightKg > 0 && weightKg >= barWeightKg)
      .sort((a, b) => a - b),
  )]

  if (availableWeightsKg.length > 0) {
    if (typeof currentKg === 'number' && Number.isFinite(currentKg) && currentKg > 0) {
      return availableWeightsKg.find((weightKg) => weightKg > currentKg && weightKg >= targetKg) ??
        availableWeightsKg.find((weightKg) => weightKg > currentKg) ??
        currentKg
    }
    return availableWeightsKg.reduce((closest, weightKg) => {
      const closestDistance = Math.abs(closest - targetKg)
      const distance = Math.abs(weightKg - targetKg)
      return distance < closestDistance ? weightKg : closest
    })
  }

  const increment = loading.incrementKg ?? GENERATOR_CONFIG.weightIncrementKg
  return Math.max(barWeightKg, round(targetKg, increment))
}

/** Stage 5 — prescribe reps and weight for one chosen exercise. */
function prescribe(
  ex: Exercise,
  input: GeneratorInput,
  cfg: GeneratorConfig,
): {
  reps: number
  weightKg: number | null
  progressionAction?: ProgressionAction
  progressionReasons?: string[]
} {
  const [lo, hi] = cfg.repRanges[input.plan.goal]
  const reps = ex.mechanic === 'compound' ? lo : hi
  const progression = input.progressionByExercise?.get(ex.id)
  const loading = loadingConstraintsForExercise(input.plan, ex)
  if (progression) {
    const recommended = recommendProgression({
      prescription: progression.prescription,
      performance: progression.performance,
      mode: progression.mode,
      loading: progression.loading ?? loading,
    })
    return {
      reps: recommended.targetReps,
      weightKg: recommended.targetWeightKg,
      progressionAction: recommended.action,
      progressionReasons: recommended.reasons,
    }
  }

  const last = input.lastWeightByExercise.get(ex.id)
  if (last != null && last > 0) {
    const targetWeightKg = generatedWeightFromTarget(last * (1 + cfg.progressionStep), loading, last)
    const stepPercent = `${Number((cfg.progressionStep * 100).toFixed(2))}%`
    return {
      reps,
      weightKg: targetWeightKg,
      progressionReasons: [
        targetWeightKg > last
          ? `No detailed set-target history; applied a conservative ${stepPercent} step from the last working weight and rounded it to available loading.`
          : `No detailed set-target history; the conservative ${stepPercent} step did not produce a higher load after available loading was applied.`,
      ],
    }
  }
  // Bodyweight-classed lifts (explicit 'body only' or no equipment listed, the rule the strength
  // and recovery engines share) carry no external load prescription.
  if (isBodyweightExercise(ex)) return { reps, weightKg: null }
  const related = findRelatedLiftEst1RM(ex, input.est1RMByExercise)
  if (related) {
    const estimatedWeight = workingWeightFromEst1RM(
      related.est1RMKg * cfg.relatedLiftConservativeFactor,
      reps,
      input.strengthConfig ?? STRENGTH_CONFIG,
    )
    return {
      reps,
      weightKg: generatedWeightFromTarget(estimatedWeight, loading),
      progressionReasons: [
        `No direct history; seeded from ${related.exercise.name} (${Math.round(related.est1RMKg * 10) / 10} kg est. 1RM) at a conservative ${Math.round(cfg.relatedLiftConservativeFactor * 100)}%.`,
      ],
    }
  }
  return { reps, weightKg: startingWeightKg(ex, input.plan, input.bodyweightKg, cfg) }
}

/**
 * Cold-start load for a lifter with no history on this exercise: a conservative fraction of
 * bodyweight scaled by experience, mechanic, and primary muscle, rounded to available loading.
 * Returns null for bodyweight-only exercises.
 */
export function startingWeightKg(
  ex: Exercise,
  plan: PlanConfig,
  bodyweightKg: number,
  cfg: GeneratorConfig = GENERATOR_CONFIG,
): number | null {
  if (isBodyweightExercise(ex)) return null
  const muscleScales = primaryMuscles(ex.id).map((id) => cfg.bodyweightLoadScaleByPrimaryMuscle[id] ?? 1)
  const muscleScale = cfg.startingLoadScaleByExerciseId[ex.id] ??
    (muscleScales.length > 0 ? Math.min(...muscleScales) : 1)
  const factor = cfg.bodyweightStrengthFactor[plan.experience] *
    (ex.mechanic === 'compound' ? 1 : cfg.isolationBodyweightFactor) *
    muscleScale *
    (ex.equipment === 'dumbbell' ? cfg.dumbbellStartingLoadScale : 1)
  return generatedWeightFromTarget(bodyweightKg * factor, loadingConstraintsForExercise(plan, ex))
}

function primaryMuscles(exerciseId: string): number[] {
  return getExercise(exerciseId)?.muscles.filter((m) => m.role === 'primary').map((m) => m.muscleGroupId) ?? []
}

function canSuperset(a: GeneratedExercise, b: GeneratedExercise): boolean {
  if (
    a.isFocus ||
    b.isFocus ||
    a.supersetGroup != null ||
    b.supersetGroup != null ||
    a.targetDurationS != null ||
    b.targetDurationS != null ||
    (a.warmupSets?.length ?? 0) > 0 ||
    (b.warmupSets?.length ?? 0) > 0
  ) return false
  const exA = getExercise(a.exerciseId)
  const exB = getExercise(b.exerciseId)
  if (!exA || !exB) return false
  if (!STRENGTH_CATEGORIES.has(exA.category) || !STRENGTH_CATEGORIES.has(exB.category)) return false

  const aMuscles = new Set(exA.muscles.map((m) => m.muscleGroupId))
  if (exB.muscles.some((m) => aMuscles.has(m.muscleGroupId))) return false

  const aRegions = new Set(primaryMuscles(a.exerciseId).map((id) => muscleGroupById(id)?.region))
  const bRegions = new Set(primaryMuscles(b.exerciseId).map((id) => muscleGroupById(id)?.region))
  for (const region of aRegions) {
    if (region != null && bRegions.has(region)) return false
  }
  return true
}

function canJoinCircuit(
  members: readonly GeneratedExercise[],
  candidate: GeneratedExercise,
): boolean {
  return members.every((member) => canSuperset(member, candidate))
}

interface TimedIntervalResult {
  exercises: GeneratedExercise[]
  note: string | null
}

/** Convert one generated strength slot into a deterministic, one-round timed interval. */
function applyTimedInterval(
  exercises: GeneratedExercise[],
  cfg: GeneratorConfig,
): TimedIntervalResult {
  const eligible = exercises
    .map((exercise, index) => ({ exercise, index, content: getExercise(exercise.exerciseId) }))
    .filter(({ exercise, content }) =>
      !exercise.isFocus &&
      exercise.targetDurationS == null &&
      content != null &&
      STRENGTH_CATEGORIES.has(content.category),
    )
  const selected = eligible.find(({ content }) => content?.equipment === 'body only') ?? eligible[0]
  if (!selected) {
    return {
      exercises,
      note: 'Timed intervals were enabled, but no non-focus strength slot was eligible for conversion.',
    }
  }

  const durationSeconds = Number.isFinite(cfg.timedIntervalDurationSeconds)
    ? Math.max(1, Math.floor(cfg.timedIntervalDurationSeconds))
    : GENERATOR_CONFIG.timedIntervalDurationSeconds
  const targetSets = Number.isFinite(cfg.timedIntervalTargetSets)
    ? Math.max(1, Math.floor(cfg.timedIntervalTargetSets))
    : GENERATOR_CONFIG.timedIntervalTargetSets
  const next = exercises.map((exercise) => ({ ...exercise }))
  const converted = next[selected.index]
  converted.targetSets = targetSets
  converted.targetReps = null
  converted.targetWeightKg = null
  converted.targetDurationS = durationSeconds
  delete converted.progressionAction
  delete converted.progressionReasons
  converted.selectionReasons = [
    ...converted.selectionReasons,
    `Scheduled as a ${durationSeconds}-second timed interval because timed intervals are enabled in your plan.`,
  ]
  return { exercises: next, note: null }
}

function buildWarmupPrescriptions(
  exercise: Exercise,
  targetWeightKg: number,
  plan: PlanConfig,
  cfg: GeneratorConfig,
): WarmupSetPrescription[] {
  const loading = loadingConstraintsForExercise(plan, exercise)
  const incrementKg = loading.incrementKg ?? plan.loadingIncrementKg
  if (!Number.isFinite(incrementKg) || incrementKg <= 0) return []
  const implementFloorKg =
    typeof loading.barWeightKg === 'number' && Number.isFinite(loading.barWeightKg) && loading.barWeightKg > 0
      ? loading.barWeightKg
      : 0
  if (implementFloorKg >= targetWeightKg) return []
  const maxBelowTargetKg = Math.max(0, (Math.ceil(targetWeightKg / incrementKg) - 1) * incrementKg)
  if (maxBelowTargetKg <= 0) return []
  const seenWeights = new Set<number>()
  return cfg.warmupRamps.flatMap((ramp) => {
    if (
      !Number.isFinite(ramp.loadFraction) ||
      ramp.loadFraction <= 0 ||
      ramp.loadFraction >= 1 ||
      !Number.isFinite(ramp.reps) ||
      ramp.reps <= 0
    ) {
      return []
    }
    const roundedWeightKg = round(targetWeightKg * ramp.loadFraction, incrementKg)
    const weightKg = Math.min(maxBelowTargetKg, Math.max(implementFloorKg, roundedWeightKg))
    if (weightKg <= 0 || weightKg >= targetWeightKg || seenWeights.has(weightKg)) return []
    seenWeights.add(weightKg)
    return [{
      reps: Math.max(1, Math.round(ramp.reps)),
      weightKg,
    }]
  })
}

/** Attach deterministic, non-logged ramp-up prescriptions to first compounds per primary muscle. */
export function applyWarmupPrescriptions(
  exercises: GeneratedExercise[],
  plan: PlanConfig,
  cfg: GeneratorConfig,
): GeneratedExercise[] {
  if (!plan.warmupSetsEnabled) return exercises.map((exercise) => ({ ...exercise }))

  const warmedMuscles = new Set<number>()
  return exercises.map((exercise) => {
    const next = { ...exercise, warmupSets: exercise.warmupSets ?? null }
    const content = getExercise(exercise.exerciseId)
    if (
      content == null ||
      !STRENGTH_CATEGORIES.has(content.category) ||
      content.mechanic !== 'compound' ||
      exercise.targetDurationS != null ||
      exercise.supersetGroup != null ||
      exercise.targetWeightKg == null ||
      !Number.isFinite(exercise.targetWeightKg) ||
      exercise.targetWeightKg <= 0
    ) {
      return next
    }

    const primaryMuscleIds = primaryMuscles(exercise.exerciseId)
    if (primaryMuscleIds.length === 0) return next
    if (primaryMuscleIds.every((id) => warmedMuscles.has(id))) return next
    const warmupSets = buildWarmupPrescriptions(content, exercise.targetWeightKg, plan, cfg)
    if (warmupSets.length === 0) return next

    for (const id of primaryMuscleIds) warmedMuscles.add(id)
    next.warmupSets = warmupSets
    return next
  })
}

/** Group compatible generated strength slots into deterministic two/three-member blocks. */
export function applyCircuitGroups(
  exercises: GeneratedExercise[],
  baseRestSeconds: number,
  cfg: GeneratorConfig,
): GeneratedExercise[] {
  let group = 1
  const restSeconds = Math.max(
    cfg.minSupersetRestSeconds,
    Math.round(baseRestSeconds * cfg.supersetRestMultiplier),
  )
  const next = exercises.map((e) => ({ ...e }))
  const maxMembers = Number.isFinite(cfg.maxCircuitMembers)
    ? Math.max(MIN_CIRCUIT_MEMBERS, Math.floor(cfg.maxCircuitMembers))
    : MIN_CIRCUIT_MEMBERS

  for (let i = 0; i < next.length; i += 1) {
    if (next[i].supersetGroup != null || next[i].isFocus) continue
    const members: GeneratedExercise[] = [next[i]]
    for (let j = i + 1; j < next.length && members.length < maxMembers; j += 1) {
      const candidate = next[j]
      if (candidate.supersetGroup != null || candidate.isFocus) continue
      if (canJoinCircuit(members, candidate)) members.push(candidate)
    }
    if (members.length < MIN_CIRCUIT_MEMBERS) continue
    for (const member of members) {
      member.supersetGroup = group
      member.restSeconds = restSeconds
    }
    group += 1
  }

  // A group is an execution unit, so keep its members adjacent even when the
  // best non-competing partner was farther down the compound/accessory order.
  const ordered: GeneratedExercise[] = []
  const emittedGroups = new Set<number>()
  for (const exercise of next) {
    const groupId = exercise.supersetGroup
    if (groupId == null) {
      ordered.push(exercise)
      continue
    }
    if (emittedGroups.has(groupId)) continue
    emittedGroups.add(groupId)
    ordered.push(...next.filter((candidate) => candidate.supersetGroup === groupId))
  }
  return ordered
}

/** Run the full pipeline and return an ordered, prescribed workout. */
export function generateWorkout(input: GeneratorInput): GeneratedWorkout {
  const cfg = input.config ?? GENERATOR_CONFIG
  const selectedMuscleGroupIds = normalizeMuscleGroupIds(input.muscleGroupIds)
  const day = input.day ?? (selectedMuscleGroupIds.length > 0 ? 'full' : pickDay(input.plan, input.recovery))
  // Pick Muscles intentionally bypasses the split-day candidate list, but all later
  // recovery, target, equipment, variability, feedback, and progression stages remain shared.
  const candidates = selectedMuscleGroupIds.length > 0 ? selectedMuscleGroupIds : DAY_MUSCLES[day]

  const activitySelection = selectActivityExercises(input, cfg)
  const budget = Math.max(
    0,
    setBudget(input.plan, cfg) - activitySelection.exercises.length * cfg.activityBudgetUnits,
  )
  const emphasisMultipliers = planTargetMultipliers(input.plan, cfg, input.targetDeficit)
  const splitPriority = selectedMuscleGroupIds.length > 0 ? undefined : cfg.splitPriorityByDay[day]
  const { sets, notes } = allocateSets(
    candidates,
    input.recovery,
    budget,
    cfg,
    emphasisMultipliers,
    splitPriority,
  )
  notes.unshift(...activitySelection.notes)
  const chosen = selectExercises(sets, candidates, input, cfg, budget)

  const rest = cfg.restSecondsByExperience[input.plan.experience]
  // The day's primary muscle = the first candidate that survived the recovery guard.
  const primaryMuscle = candidates.find((id) => sets.has(id))

  let built: GeneratedExercise[] = chosen.map((c) => {
    const { reps, weightKg, progressionAction, progressionReasons } = prescribe(c.ex, input, cfg)
    return {
      exerciseId: c.ex.id,
      isFocus: false,
      targetSets: c.sets,
      targetReps: reps,
      targetWeightKg: weightKg,
      targetDurationS: null,
      warmupSets: null,
      restSeconds: restSecondsForExercise(
        c.ex,
        input.plan.experience,
        cfg,
        input.exerciseFeedbackById?.get(c.ex.id)?.restSeconds,
      ),
      supersetGroup: null,
      selectionReasons: c.selectionReasons,
      ...(progressionAction ? { progressionAction } : {}),
      ...(progressionReasons && progressionReasons.length > 0 ? { progressionReasons } : {}),
    }
  })

  // Stage 6 — ordering: focus → compounds → isolation, abdominals (core) last.
  const isCore = (id: string) => getExercise(id)?.muscles.some((m) => m.muscleGroupId === 14)
  const isCompound = (id: string) => getExercise(id)?.mechanic === 'compound'
  built.sort((a, b) => {
    const ca = isCore(a.exerciseId) ? 1 : 0
    const cb = isCore(b.exerciseId) ? 1 : 0
    if (ca !== cb) return ca - cb // core last
    const ka = isCompound(a.exerciseId) ? 0 : 1
    const kb = isCompound(b.exerciseId) ? 0 : 1
    return ka - kb // compounds before isolation
  })

  // Focus exercise: the top compound for the day's primary muscle.
  let focusReason: string | null = null
  if (input.plan.focusExercisesEnabled && primaryMuscle != null) {
    const selectedFocusIds = new Set(input.plan.focusExerciseIds ?? [])
    const focus =
      (input.plan.focusExerciseIds ?? [])
        .map((id) => built.find((exercise) => exercise.exerciseId === id))
        .find((exercise) => exercise != null) ??
      built.find(
        (e) => isCompound(e.exerciseId) && isPrimaryFor(getExercise(e.exerciseId)!, primaryMuscle),
      )
    if (focus) {
      focus.isFocus = true
      focusReason = selectedFocusIds.has(focus.exerciseId)
        ? `Focus lift ${getExercise(focus.exerciseId)?.name ?? focus.exerciseId} was prioritized from your plan.`
        : `Focus lift ${getExercise(focus.exerciseId)?.name ?? focus.exerciseId} was chosen as the top eligible compound for ${muscleName(primaryMuscle)}.`
      focus.selectionReasons = [...focus.selectionReasons, focusReason]
      built = [focus, ...built.filter((e) => e !== focus)]
    }
  }

  if (input.plan.timedIntervalsEnabled) {
    const timedInterval = applyTimedInterval(built, cfg)
    built = timedInterval.exercises
    if (timedInterval.note) notes.push(timedInterval.note)
  }

  // Circuit membership is decided before warm-ups so grouped exercises stay
  // contiguous execution blocks; warm-ups are then attached only outside them.
  if (input.plan.circuitsSupersetsEnabled) {
    built = applyCircuitGroups(built, rest, cfg)
  }
  built = applyWarmupPrescriptions(built, input.plan, cfg)

  // Activity slots are intentionally not prescribed as reps or loads. The user
  // enters actual duration/metrics through ActivityLogCard at session time.
  built.push(
    ...activitySelection.exercises.map((exercise) => ({
      exerciseId: exercise.exercise.id,
      isFocus: false,
      targetSets: 1,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: null,
      warmupSets: null,
      restSeconds: restSecondsForExercise(
        exercise.exercise,
        input.plan.experience,
        cfg,
        input.exerciseFeedbackById?.get(exercise.exercise.id)?.restSeconds,
      ),
      supersetGroup: null,
      selectionReasons: exercise.selectionReasons,
    })),
  )

  const generationReasons: string[] = []
  if (selectedMuscleGroupIds.length > 0) {
    generationReasons.push(`Targets your selected muscles: ${customWorkoutName(selectedMuscleGroupIds).replace(/ Workout$/, '')}.`)
  } else {
    generationReasons.push(`Built for ${DAY_NAME[day]} using the split and current recovery.`)
    generationReasons.push(...targetReachabilityReasons(input.plan, cfg))
  }
  generationReasons.push(variabilityGenerationReason(input.plan.exerciseVariability))
  if (input.plan.limitationTags.length > 0) {
    generationReasons.push(
      `Movement limits applied: ${input.plan.limitationTags.map(limitationLabel).join(', ')}.`,
    )
  }
  const allocatedMuscles = candidates.filter((id) => sets.has(id))
  if (allocatedMuscles.length > 0) {
    const recoverySummary = allocatedMuscles
      .map((id) => `${muscleName(id)} ${Math.round(recoveredPctOf(input.recovery, id))}% recovered`)
      .join(', ')
    generationReasons.push(`Recovery kept these muscles eligible: ${recoverySummary}.`)
  } else {
    generationReasons.push('No strength muscle met the current recovery and session-budget guards.')
  }
  const targetBoosted = allocatedMuscles.filter((id) =>
    (input.targetDeficit?.get(id) ?? 1) > 1.01 || input.plan.focusMuscleTargets.some((target) => target.muscleGroupId === id),
  )
  if (targetBoosted.length > 0) {
    generationReasons.push(`Extra emphasis was given to ${targetBoosted.map((id) => muscleName(id)).join(', ')} from your weekly targets.`)
  }
  if (focusReason) generationReasons.push(focusReason)
  const preferredRestExerciseNames = [...new Set(
    built
      .filter((exercise) => {
        const preferred = input.exerciseFeedbackById?.get(exercise.exerciseId)?.restSeconds
        return typeof preferred === 'number' && Number.isFinite(preferred) && preferred >= 0
      })
      .map((exercise) => getExercise(exercise.exerciseId)?.name ?? exercise.exerciseId),
  )]
  if (preferredRestExerciseNames.length > 0) {
    generationReasons.push(
      `Exercise-specific rest preferences were used as starting targets for ${preferredRestExerciseNames.join(', ')}.`,
    )
  }
  generationReasons.push(...activitySelection.reasons)
  generationReasons.push(...notes)

  return {
    name: selectedMuscleGroupIds.length > 0 ? customWorkoutName(selectedMuscleGroupIds) : DAY_NAME[day],
    day,
    exercises: built,
    notes: [...new Set(notes)],
    generationReasons: [...new Set(generationReasons)],
  }
}
