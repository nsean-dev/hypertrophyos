// Shared domain types for the workout app (P1).
// Mirrors the entities in Data-Model.md (the P1 subset).

export type Region = 'push' | 'pull' | 'legs' | 'core'

/** One of the 14 canonical muscle groups. */
export interface MuscleGroup {
  id: number
  name: string
  region: Region
  displayOrder: number
}

export type MuscleRole = 'primary' | 'secondary'

/** Weighted, canonical muscle link for an exercise (primary 1.0 / secondary 0.5). */
export interface ExerciseMuscle {
  muscleGroupId: number
  role: MuscleRole
  weight: number
}

/** Primary logging cue for a custom strength exercise; both reps and load remain loggable. */
export type CustomExerciseTrackingMetric = 'reps' | 'weight'
/** Logging mode for a custom strength exercise; absent content defaults to bilateral. */
export type ExerciseLaterality = 'bilateral' | 'unilateral'
/** Optional side attached to one atomic logged row for a unilateral exercise. */
export type ExerciseSetSide = 'left' | 'right'

/** A library exercise, normalized from exercises.json. */
export interface Exercise {
  id: string
  name: string
  force: string | null
  level: 'beginner' | 'intermediate' | 'expert'
  mechanic: 'compound' | 'isolation' | null
  equipment: string | null
  category: string
  instructions: string[]
  images: string[]
  muscles: ExerciseMuscle[]
  /** Optional custom exercise-level cue, distinct from logged-set notes. */
  note?: string
  /** Optional custom alternate names used for library search and CSV matching. */
  aliases?: string[]
  /** Optional custom override for the share of bodyweight treated as working load. */
  bodyweightLoadFraction?: number | null
  /** Optional custom primary cue for the active strength logger; legacy rows default to reps. */
  trackingMetric?: CustomExerciseTrackingMetric
  /** Optional custom strength logging mode; legacy rows default to bilateral. */
  laterality?: ExerciseLaterality
  isCustom: boolean
  source: string
}

/** A single workout session (planned or completed). */
export interface Workout {
  id: string
  name: string
  status: 'planned' | 'in_progress' | 'completed'
  source: 'manual' | 'generated' | 'template' | 'program' | 'import'
  startedAt: number | null
  completedAt: number | null
  programId: string | null
  programTemplateId: string | null
  programCycleIndex: number | null
  /** Deterministic context captured by the live generator; legacy rows may omit it. */
  generationReasons?: string[]
}

export type ProgressionAction = 'add_reps' | 'increase_weight' | 'hold' | 'deload' | 'blocked'
export type ProgressionMode = 'reps_first' | 'weight_first'
/** Logged-set categories. Drop/myo parents may own ordered SetSegment child bouts. */
export type SetType = 'normal' | 'warmup' | 'backoff' | 'timed' | 'amrap' | 'drop' | 'myo'
/** A slot's default when a fresh workout is started; the actual logged ExerciseSet.setType is authoritative. */
export type PlannedSetType = Exclude<SetType, 'warmup' | 'timed'>

/** A planned ramp-up entry; it becomes an ExerciseSet only after the user logs it. */
export interface WarmupSetPrescription {
  reps: number
  weightKg: number | null
}

/** An exercise slot within a workout, in order. */
export interface WorkoutExercise {
  id: string
  workoutId: string
  exerciseId: string
  orderIndex: number
  isFocus: boolean
  supersetGroup: number | null
  targetSets: number | null
  targetReps: number | null
  targetWeightKg: number | null
  /** Optional default for rep-based working sets; absent means Normal. */
  setType?: PlannedSetType | null
  /** Optional progression bounds for rep-based slots; absent on legacy rows. */
  minReps?: number | null
  maxReps?: number | null
  /** Optional per-slot progression strategy; absent uses the active plan goal default. */
  progressionMode?: ProgressionMode | null
  /** Optional concise execution cue for rep-based work; absent on legacy rows. */
  tempoNotes?: string | null
  /** Optional desired reps in reserve for each non-warm-up working set; absent on legacy rows. */
  targetRir?: number | null
  /** Optional generated duration target for a strength timed interval; absent on legacy rows. */
  targetDurationS?: number | null
  /** Optional per-round timed targets; each value is a positive duration in seconds. */
  roundDurationsS?: number[] | null
  /** Optional per-round rest targets; each value is a non-negative number of seconds. */
  roundRestSeconds?: number[] | null
  /** Optional generated or authored ramp-up plan; up to four entries; absent on legacy rows. */
  warmupSets?: WarmupSetPrescription[] | null
  restSeconds: number | null
  progressionAction: ProgressionAction | null
  progressionReasons: string[]
  /** Deterministic exercise-selection context; legacy rows may omit it. */
  selectionReasons?: string[]
}

/** The logical logged set mirrored by the portable workout CSV. */
export interface ExerciseSet {
  id: string
  workoutExerciseId: string
  setIndex: number
  reps: number | null
  weightKg: number | null
  durationS: number | null
  distanceM: number | null
  incline: number | null
  resistance: number | null
  /** Optional logged-set category; legacy rows infer it from isWarmup/durationS. */
  setType?: SetType | null
  /** Optional per-row side for custom unilateral strength exercises; legacy/bilateral rows are null. */
  side?: ExerciseSetSide | null
  isWarmup: boolean
  note: string | null
  multiplier: number
  /** Optional count of additional partial reps after the full reps count. */
  partialReps?: number | null
  rir: number | null
  hitFailure: boolean
  loggedAt: number
}

/**
 * One ordered follow-on bout under a drop-set top bout or myo-rep activation set. The parent
 * ExerciseSet remains the logical set and the only strength/PR/progression input; child bouts add
 * load-based volume and recovery fatigue. Side, exercise, and multiplier are inherited from the
 * parent chain.
 */
export interface SetSegment {
  id: string
  exerciseSetId: string
  /** Gap-free, 0-based order after the parent's own bout. */
  segmentIndex: number
  /** Required positive full-rep count. */
  reps: number
  /** kg internally; null supports unloaded/bodyweight bouts. */
  weightKg: number | null
  /** Optional additional partial reps after the full reps count. */
  partialReps: number | null
  rir: number | null
  hitFailure: boolean
  /** Intra-set rest immediately before this bout. */
  restSeconds: number | null
  loggedAt: number
}

export type TemplateSource = 'manual' | 'from_workout' | 'generated'

/**
 * A reusable workout template — a *plan*, never a *log*. Holds exercise prescriptions only (no
 * ExerciseSet rows), so the logged set stays the single source of truth. The atomic unit a future
 * structured Program (ordered templates + schedule + progression) will compose from.
 */
export interface WorkoutTemplate {
  id: string
  name: string
  notes: string | null
  source: TemplateSource
  /** Provenance back-link to the workout it was saved from (null for manual/generated origin). */
  sourceWorkoutId: string | null
  /** Forward-compat: owning Program (null = standalone saved workout). */
  programId: string | null
  /** Forward-compat: position within its Program. */
  programOrderIndex: number | null
  /** Owning Program source-plan revision; legacy program rows default to 0. */
  programRevision?: number | null
  /** Program-only rest slot; standalone saved workouts and legacy rows default to false. */
  isRestDay?: boolean
  createdAt: number
  updatedAt: number
}

/** An exercise slot within a template, in order. Mirrors WorkoutExercise's prescription fields. */
export interface TemplateExercise {
  id: string
  templateId: string
  exerciseId: string
  orderIndex: number
  isFocus: boolean
  supersetGroup: number | null
  targetSets: number | null
  targetReps: number | null
  targetWeightKg: number | null
  /** Optional default for rep-based working sets; absent means Normal. */
  setType?: PlannedSetType | null
  /** Optional progression bounds for rep-based slots; absent on legacy rows. */
  minReps?: number | null
  maxReps?: number | null
  /** Optional per-slot progression strategy; absent uses the owning plan goal default. */
  progressionMode?: ProgressionMode | null
  /** Optional concise execution cue for rep-based work; absent on legacy rows. */
  tempoNotes?: string | null
  /** Optional desired reps in reserve for each non-warm-up working set; absent on legacy rows. */
  targetRir?: number | null
  /** Optional generated duration target for a strength timed interval; absent on legacy rows. */
  targetDurationS?: number | null
  /** Optional per-round timed targets; each value is a positive duration in seconds. */
  roundDurationsS?: number[] | null
  /** Optional per-round rest targets; each value is a non-negative number of seconds. */
  roundRestSeconds?: number[] | null
  /** Optional generated or authored ramp-up plan; up to four entries; absent on legacy rows. */
  warmupSets?: WarmupSetPrescription[] | null
  restSeconds: number | null
}

/** Effective future-session prescription for one program slot in one cycle. */
export interface ProgramCycleOverride {
  id: string
  programId: string
  cycleIndex: number
  templateExerciseId: string
  /** Null keeps the source template exercise; otherwise this is the current-cycle replacement. */
  exerciseId: string | null
  targetSets: number | null
  targetReps: number | null
  targetWeightKg: number | null
  setType: PlannedSetType | null
  minReps: number | null
  maxReps: number | null
  progressionMode: ProgressionMode | null
  tempoNotes: string | null
  targetRir: number | null
  targetDurationS: number | null
  roundDurationsS: number[] | null
  roundRestSeconds: number[] | null
  /** Optional cycle-specific generated or authored ramp-up plan; legacy overlays omit it. */
  warmupSets?: WarmupSetPrescription[] | null
  restSeconds: number | null
  createdAt: number
  updatedAt: number
}

export type ProgramStatus = 'active' | 'library' | 'completed' | 'archived'
export type ProgramSource = 'manual' | 'generated' | 'imported'
export type ProgramDeloadMode = 'none' | 'first_cycle' | 'last_cycle'

/** A structured multi-day plan composed from ordered WorkoutTemplate day plans. */
export interface Program {
  id: string
  name: string
  notes: string | null
  status: ProgramStatus
  source: ProgramSource
  /** Current source-plan revision; legacy rows default to 0. */
  revision?: number
  cycleCount: number
  currentCycleIndex: number
  currentTemplateIndex: number
  workoutsPerWeek: number
  scheduleDays: number[]
  sessionDurationMin: number
  trainingSplit: TrainingSplit
  goal: Goal
  /** Optional creation snapshot of weighted focus muscles; legacy rows may omit it. */
  focusMuscleTargets?: PlanMuscleFocus[]
  /** Optional creation snapshot of deprioritized muscles; legacy rows may omit it. */
  deprioritizedMuscleGroupIds?: number[]
  /** Optional ordered creation/settings snapshot of up to three focus strength lifts. */
  focusExerciseIds?: string[]
  gymProfileId: string | null
  deloadMode: ProgramDeloadMode
  /** How rep targets move across cycles or days; absent on legacy rows = 'static'. */
  repScheme?: ProgramRepScheme
  /** When true, slots without their own RIR target follow the program effort ramp; absent = off. */
  rirRamp?: boolean
  createdAt: number
  updatedAt: number
}

export type ProgramRepScheme = 'static' | 'linear' | 'reverse_linear' | 'undulating'

export type Units = 'kg' | 'lb'

/** Singleton app settings. */
export interface Settings {
  id: 'singleton'
  units: Units
  defaultRestSeconds: number
  bodyweightKg: number
  onboardingCompletedAt: number | null
  /** Optional on older rows/backups; normalized to true. */
  hapticsEnabled?: boolean
  /**
   * Save finished workouts to Apple Health (iOS app). Device-local: Health permission belongs to
   * this device, so backups do not restore it. Absent = off.
   */
  appleHealthEnabled?: boolean
}

/** Local body-composition snapshot for weight, body fat, and measurements. */
export interface BodyMetric {
  id: string
  loggedAt: number
  bodyweightKg: number | null
  bodyFatPct: number | null
  chestCm: number | null
  waistCm: number | null
  hipsCm: number | null
  armCm: number | null
  thighCm: number | null
  note: string | null
}

export type ProgressPhotoPose = 'front' | 'side' | 'back' | 'other'

/** Local progress photo. Stored on-device and exportable in full JSON backups. */
export interface ProgressPhoto {
  id: string
  takenAt: number
  pose: ProgressPhotoPose
  imageDataUrl: string
  note: string | null
  createdAt: number
}

/** Optional named machine station metadata copied between PlanConfig and GymProfile. */
export interface MachineStationProfile {
  id: string
  name: string
  /** Normalized machine exercise ids served by this station. */
  exerciseIds: string[]
  /** Optional exact stack checkpoints, in kg. */
  availableWeightsKg: number[]
  /** Optional station-specific kg step; null uses the plan step. */
  loadingIncrementKg: number | null
}

export interface GymProfile {
  id: string
  name: string
  bodyweightOnly: boolean
  loadingIncrementKg: number
  availableWeightsKg: number[]
  dumbbellWeightsKg: number[]
  kettlebellWeightsKg: number[]
  cableWeightsKg: number[]
  machineWeightsKg: number[]
  /** Optional estimated resistance checkpoints for banded movements. */
  bandResistanceKg: number[]
  /** Optional named machine stations with exercise-specific loading metadata. */
  machineStationProfiles?: MachineStationProfile[]
  barWeightKg: number
  availablePlatesKg: number[]
  createdAt: number
  updatedAt: number
}

export interface GymEquipment {
  id: string
  gymProfileId: string
  equipment: string
}

export type ExerciseFeedbackRecommendation = 'more' | 'less' | 'exclude'

/** Current user-owned rating, recommendation, and rest preference for one exercise. */
export interface ExerciseFeedback {
  id: string
  exerciseId: string
  rating: number | null
  recommendation: ExerciseFeedbackRecommendation | null
  restSeconds: number | null
  createdAt: number
  updatedAt: number
}

export type Experience = 'beginner' | 'intermediate' | 'advanced'

/**
 * Recovery model output for one muscle group (derived from logged sets; not
 * persisted — recomputed on demand). Drives the Body-tab map and the generator.
 */
export interface MuscleRecoveryState {
  muscleGroupId: number
  fatigue: number // 0..1 ratio of capacity
  recoveredPct: number // 0..100 (100 = fresh, 0 = fully fatigued)
  lastTrainedAt: number | null
}

/** Lean exercise selection toward free weights or machines; absent = no preference. */
export type EquipmentPreference = 'free_weights' | 'machines'

export type TrainingSplit =
  | 'full_body'
  | 'upper_lower'
  | 'push_pull_legs'
  | 'push_pull_hinge_squat'
  | 'push_pull_legs_upper_lower'
export type Goal = 'build_muscle' | 'strength' | 'endurance' | 'general'
export type Variability = 'consistent' | 'balanced' | 'varied'
export type FitnessDiscipline =
  | 'general_fitness'
  | 'bodybuilding'
  | 'powerlifting'
  | 'olympic_weightlifting'
export type LimitationTag =
  | 'avoid_overhead'
  | 'avoid_horizontal_press'
  | 'avoid_knee_dominant'
  | 'avoid_hip_hinge'
  | 'avoid_spinal_flexion_rotation'
  | 'avoid_impact'

export interface PlanMuscleFocus {
  muscleGroupId: number
  points: number
}

/** Singleton plan configuration — the "My Plan" screen; drives the generator. */
export interface PlanConfig {
  id: 'singleton'
  workoutsPerWeek: number
  /** Day ids, Sunday = 0 through Saturday = 6. */
  scheduleDays: number[]
  sessionDurationMin: number
  experience: Experience
  trainingSplit: TrainingSplit
  goal: Goal
  /** Training discipline preset; specializes exercise selection without replacing goal rep ranges. */
  fitnessDiscipline: FitnessDiscipline
  /** Optional; absent means no preference. Only reorders among equipment the plan allows. */
  equipmentPreference?: EquipmentPreference
  exerciseVariability: Variability
  focusExercisesEnabled: boolean
  /** Ordered normalized strength-lift ids, including hydrated custom rows; capped at three. */
  focusExerciseIds?: string[]
  warmupSetsEnabled: boolean
  circuitsSupersetsEnabled: boolean
  timedIntervalsEnabled: boolean
  cardioEnabled: boolean
  stretchingEnabled: boolean
  /** Selected gym/equipment profile; null means the plan uses inline equipment settings. */
  activeGymProfileId: string | null
  /** Available equipment labels (from the dataset's equipment set). */
  equipment: string[]
  bodyweightOnly: boolean
  /** Weighted extra-focus muscles; total points are capped by the plan clamp. */
  focusMuscleTargets: PlanMuscleFocus[]
  /** Canonical muscle-group ids capped separately from focus points. */
  deprioritizedMuscleGroupIds: number[]
  /** Conservative movement-family filters applied to new recommendations and replacements. */
  limitationTags: LimitationTag[]
  /** User-entered injury/limitation note for local planning context. */
  limitationNotes: string | null
  /** Generic loading step for progression/generator rounding. */
  loadingIncrementKg: number
  /** Optional exact load inventory used by progression when present. */
  availableWeightsKg: number[]
  /** Equipment-specific exact load inventories; empty falls back to availableWeightsKg/increment. */
  dumbbellWeightsKg: number[]
  kettlebellWeightsKg: number[]
  cableWeightsKg: number[]
  machineWeightsKg: number[]
  /** Optional estimated resistance checkpoints; bands vary by stretch and angle. */
  bandResistanceKg: number[]
  /** Optional named machine stations with exercise-specific loading metadata. */
  machineStationProfiles?: MachineStationProfile[]
  /** Bar used by the plate calculator. */
  barWeightKg: number
  /** Available plate denominations per side, kg internally. */
  availablePlatesKg: number[]
}
