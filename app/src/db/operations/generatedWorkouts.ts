import {
db,
newId,
getSettings,
getPlanConfig
} from '../db'
import {
EQUIPMENT,getExercise as getExerciseContent
} from '../content'
import { muscleGroupById, muscleName } from '../../lib/muscleMap'
import { WorkoutRequestBlockedError } from '../../lib/workoutRequestError'
import { recoveryStatus } from '../../lib/recoveryThreshold'
import { effectiveRepCredit } from '../../lib/reps'
import { computeRecovery,RECOVERY_CONFIG } from '../../engines/recovery'
import { computeStrength,STRENGTH_CONFIG } from '../../engines/strength'
import { computeWeeklyTargets,weekBounds,targetDeficitMultipliers } from '../../engines/targets'
import {
GENERATOR_CONFIG,
generateWorkout,
applyGeneratorSessionOverrides,
generatorSessionOverrideReasons,recentExerciseIdsFromHistory,
type GeneratedWorkout,
type GeneratorSessionOverrides,
type GeneratorInput,
type GeneratorProgressionHistory,
type SplitDay
} from '../../engines/generator'
import type {
Workout,
WorkoutExercise,
ExerciseSet,PlanConfig
} from '../../types'
import { setSegmentsBySet } from './sets'
import { copyWarmupPrescriptions } from './shared'

// ---- Generated workouts (Phase 2) ------------------------------------------

/** Persist a generator output as an in-progress workout the logging flow understands. */
export async function createGeneratedWorkout(gen: GeneratedWorkout): Promise<string> {
  if (!Array.isArray(gen.exercises) || gen.exercises.length === 0) {
    throw new Error('No eligible exercises matched this workout request. No workout was created.')
  }
  const workoutId = newId('w')
  const workout: Workout = {
    id: workoutId,
    name: gen.name,
    status: 'in_progress',
    source: 'generated',
    startedAt: Date.now(),
    completedAt: null,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
    generationReasons: gen.generationReasons,
  }
  const wes: WorkoutExercise[] = gen.exercises.map((e, i) => ({
    id: newId('we'),
    workoutId,
    exerciseId: e.exerciseId,
    orderIndex: i,
    isFocus: e.isFocus,
    supersetGroup: e.supersetGroup,
    targetSets: e.targetSets,
    targetReps: e.targetReps,
    targetWeightKg: e.targetWeightKg,
    setType: null,
    minReps: null,
    maxReps: null,
    progressionMode: null,
    tempoNotes: null,
    targetRir: null,
    targetDurationS: e.targetDurationS ?? null,
    roundDurationsS: null,
    roundRestSeconds: null,
    warmupSets: e.targetDurationS == null ? copyWarmupPrescriptions(e.warmupSets) : null,
    restSeconds: e.restSeconds,
    progressionAction: e.progressionAction ?? null,
    progressionReasons: e.progressionReasons ?? [],
    selectionReasons: e.selectionReasons ?? [],
  }))
  await db.transaction('rw', db.workouts, db.workoutExercises, async () => {
    await db.workouts.add(workout)
    await db.workoutExercises.bulkAdd(wes)
  })
  return workoutId
}

/**
 * Gather inputs (plan, recovery, recent history) and run the generator, persisting
 * the result. A string argument preserves the existing split-day Swap entry point;
 * an options object can also bypass the split with a canonical Pick Muscles selection.
 * Returns the new workout id.
 */
export interface GenerateWorkoutOptions extends GeneratorSessionOverrides {
  day?: SplitDay
  muscleGroupIds?: number[]
}

const SPLIT_DAY_VALUES = new Set<SplitDay>(['push', 'pull', 'legs', 'hinge', 'squat', 'upper', 'lower', 'full'])

/** Validate transient generator controls before reading history or opening a write path. */
function normalizeGenerateWorkoutOptions(
  optionsOrDay?: SplitDay | GenerateWorkoutOptions,
): GenerateWorkoutOptions {
  const source: GenerateWorkoutOptions =
    typeof optionsOrDay === 'string' ? { day: optionsOrDay } : { ...(optionsOrDay ?? {}) }
  const normalized: GenerateWorkoutOptions = {}

  if (source.day !== undefined) {
    if (!SPLIT_DAY_VALUES.has(source.day)) throw new Error('Unsupported workout split day.')
    normalized.day = source.day
  }

  if (source.muscleGroupIds !== undefined) {
    if (!Array.isArray(source.muscleGroupIds) || source.muscleGroupIds.length === 0) {
      throw new Error('Choose at least one muscle for a Pick Muscles workout.')
    }
    if (source.muscleGroupIds.some((id) => !Number.isInteger(id) || muscleGroupById(id) == null)) {
      throw new Error('Pick Muscles requests must use canonical muscle-group ids.')
    }
    normalized.muscleGroupIds = [...new Set(source.muscleGroupIds)].sort((left, right) => left - right)
  }

  if (normalized.day !== undefined && normalized.muscleGroupIds !== undefined) {
    throw new Error('Choose either a split day or explicit muscles, not both.')
  }

  if (source.sessionDurationMin !== undefined) {
    if (
      typeof source.sessionDurationMin !== 'number' ||
      !Number.isFinite(source.sessionDurationMin) ||
      source.sessionDurationMin < 10 ||
      source.sessionDurationMin > 180
    ) {
      throw new Error('Workout duration must be between 10 and 180 minutes.')
    }
    normalized.sessionDurationMin = Math.round(source.sessionDurationMin)
  }

  if (
    source.sessionBodyweightOnly !== undefined &&
    typeof source.sessionBodyweightOnly !== 'boolean'
  ) {
    throw new Error('Bodyweight-only mode must be true or false.')
  }
  if (source.sessionBodyweightOnly !== undefined) {
    normalized.sessionBodyweightOnly = source.sessionBodyweightOnly
  }

  if (source.sessionEquipment !== undefined) {
    if (!Array.isArray(source.sessionEquipment)) {
      throw new Error('Session equipment must be a list of available equipment.')
    }
    if (source.sessionBodyweightOnly === true) {
      throw new Error('Choose either bodyweight-only mode or specific equipment, not both.')
    }
    const available = new Set(EQUIPMENT)
    const equipment: string[] = []
    for (const value of source.sessionEquipment) {
      if (typeof value !== 'string' || value.trim() === '') {
        throw new Error('Session equipment must use available equipment labels.')
      }
      const label = value.trim()
      if (!available.has(label)) {
        throw new Error(`Session equipment is not available: ${label}.`)
      }
      if (!equipment.includes(label)) equipment.push(label)
    }
    if (equipment.length === 0) {
      throw new Error('Choose at least one equipment type or use the saved plan settings.')
    }
    equipment.sort()
    normalized.sessionEquipment = equipment
    normalized.sessionBodyweightOnly = false
  }

  return normalized
}

type CurrentGeneratorInput = Omit<GeneratorInput, 'day' | 'muscleGroupIds'>
type CurrentGeneratorPlanResolver = (sourcePlan: PlanConfig) => PlanConfig | Promise<PlanConfig>

/** Gather the current source-of-truth inputs shared by one generated session or program block. */
export async function getCurrentGeneratorInput(
  resolvePlan: CurrentGeneratorPlanResolver = (sourcePlan) => sourcePlan,
): Promise<CurrentGeneratorInput> {
  const now = Date.now()
  const historyDays = Math.max(
    RECOVERY_CONFIG.capacityWindowDays,
    STRENGTH_CONFIG.recencyWindowDays,
    GENERATOR_CONFIG.recentExerciseWindowDays,
  )
  const cut = now - historyDays * 86_400_000
  // The generator derives recovery, strength, targets, and progression from related source rows.
  // Read every input from one IndexedDB snapshot so a cross-tab set edit or slot deletion cannot
  // pair old sets with new/missing WorkoutExercise or SetSegment rows.
  const { sourcePlan, settings, sets, wes, segmentsBySet } = await db.transaction(
    'r',
    [
      db.planConfig,
      db.settings,
      db.exerciseSets,
      db.workoutExercises,
      db.exerciseSetSegments,
    ],
    async () => {
      const [sourcePlan, settings] = await Promise.all([
        getPlanConfig({ createIfMissing: false }),
        getSettings({ createIfMissing: false }),
      ])
      const sets = (await db.exerciseSets.where('loggedAt').aboveOrEqual(cut).toArray())
        .filter((set) => set.loggedAt <= now)
      const weIds = [...new Set(sets.map((set) => set.workoutExerciseId))]
      const [wes, segmentsBySet] = await Promise.all([
        db.workoutExercises.bulkGet(weIds),
        setSegmentsBySet(sets.map((set) => set.id)),
      ])
      return { sourcePlan, settings, sets, wes, segmentsBySet }
    },
  )
  // Feedback is an independent preference table. Keep its read outside the history snapshot so
  // an in-flight generation can still observe feedback edits and regeneration conflict checks can
  // run their committed edit before the feedback query.
  const feedbackRows = await db.exerciseFeedback.toArray()
  // Resolve program-specific goal and gym intent after the source snapshot. One-off sessions use
  // the plan read above unchanged.
  const plan = await resolvePlan(sourcePlan)
  const exerciseFeedbackById = new Map(feedbackRows.map((feedback) => [feedback.exerciseId, feedback]))
  const exerciseIdByWe = new Map<string, string>()
  const workoutIdByWe = new Map<string, string>()
  for (const we of wes) {
    if (!we) continue
    exerciseIdByWe.set(we.id, we.exerciseId)
    workoutIdByWe.set(we.id, we.workoutId)
  }

  const recovery = computeRecovery(sets, exerciseIdByWe, {
    now,
    bodyweightKg: settings.bodyweightKg,
    experience: plan.experience,
    workoutIdByWe,
    segmentsBySet,
  })
  const est1RMByExercise = computeStrength(sets, exerciseIdByWe, {
    now,
    bodyweightKg: settings.bodyweightKg,
  }).perExercise

  // Weekly-target deficit so the generator boosts muscles behind for the week.
  const { start, end } = weekBounds(now)
  const { muscles } = computeWeeklyTargets(sets, exerciseIdByWe, {
    weekStart: start,
    weekEnd: end,
    goal: plan.goal,
  })
  const targetDeficit = targetDeficitMultipliers(muscles)

  // Last working weight per exercise (legacy fallback), detailed progression source,
  // and recently-used exercise ids (variability).
  const lastWeightByExercise = new Map<string, number>()
  const lastAtByExercise = new Map<string, number>()
  const progressionByExercise = new Map<string, GeneratorProgressionHistory>()
  const progressionAtByExercise = new Map<string, number>()
  const setsByWorkoutExercise = new Map<string, ExerciseSet[]>()
  const recentExerciseIds = recentExerciseIdsFromHistory(sets, exerciseIdByWe, now)
  for (const s of sets) {
    const existingSets = setsByWorkoutExercise.get(s.workoutExerciseId)
    if (existingSets) existingSets.push(s)
    else setsByWorkoutExercise.set(s.workoutExerciseId, [s])

    if (
      effectiveRepCredit(s) <= 0 ||
      s.weightKg == null || !Number.isFinite(s.weightKg) || s.weightKg <= 0
    ) continue
    const exId = exerciseIdByWe.get(s.workoutExerciseId)
    if (!exId) continue
    if (s.loggedAt > (lastAtByExercise.get(exId) ?? -1)) {
      lastAtByExercise.set(exId, s.loggedAt)
      lastWeightByExercise.set(exId, s.weightKg)
    }
  }
  const repRange = GENERATOR_CONFIG.repRanges[plan.goal]
  for (const we of wes) {
    if (!we) continue
    const sessionSets = setsByWorkoutExercise.get(we.id) ?? []
    const workingSets = sessionSets.filter((s) => effectiveRepCredit(s) > 0)
    if (workingSets.length === 0) continue
    const latestAt = workingSets.reduce((max, s) => Math.max(max, s.loggedAt), 0)
    if (latestAt <= (progressionAtByExercise.get(we.exerciseId) ?? -1)) continue
    const topWeightKg = workingSets.reduce((max, s) => Math.max(max, s.weightKg ?? 0), 0)
    progressionAtByExercise.set(we.exerciseId, latestAt)
    progressionByExercise.set(we.exerciseId, {
      prescription: {
        sets: we.targetSets ?? Math.max(1, workingSets.length),
        reps: we.targetReps ?? repRange[0],
        weightKg: we.targetWeightKg ?? (topWeightKg > 0 ? topWeightKg : null),
        repRange,
      },
      performance: sessionSets.filter((set) => set.isWarmup || effectiveRepCredit(set) > 0),
      mode: plan.goal === 'strength' ? 'weight_first' : 'reps_first',
    })
  }

  return {
    plan,
    recovery,
    bodyweightKg: settings.bodyweightKg,
    lastWeightByExercise,
    progressionByExercise,
    est1RMByExercise,
    recentExerciseIds,
    exerciseFeedbackById,
    targetDeficit,
  }
}

export async function generateAndCreateWorkout(
  optionsOrDay?: SplitDay | GenerateWorkoutOptions,
): Promise<string> {
  const options = normalizeGenerateWorkoutOptions(optionsOrDay)
  const currentInput = await getCurrentGeneratorInput()
  const sessionPlan = applyGeneratorSessionOverrides(currentInput.plan, options)
  const gen = generateWorkout({
    ...currentInput,
    plan: sessionPlan,
    day: options.day,
    muscleGroupIds: options.muscleGroupIds,
  })
  const sessionReasons = generatorSessionOverrideReasons(options)
  if (options.muscleGroupIds !== undefined) {
    const selectedMuscles = new Set(options.muscleGroupIds)
    const hasSelectedMuscleExercise = gen.exercises.some((slot) =>
      getExerciseContent(slot.exerciseId)?.muscles.some(
        (muscle) => muscle.role === 'primary' && selectedMuscles.has(muscle.muscleGroupId),
      ) === true,
    )
    if (!hasSelectedMuscleExercise) {
      // Recovery still applies to picked muscles. Say so, rather than a generic "no match" that
      // invites a Retry which can only fail the same way.
      const threshold = GENERATOR_CONFIG.recoveryDropThreshold
      const recovering = options.muscleGroupIds
        .map((id) => ({ id, pct: currentInput.recovery.find((r) => r.muscleGroupId === id)?.recoveredPct ?? 100 }))
        .filter(({ pct }) => recoveryStatus(pct, threshold).recovering)
      if (recovering.length === options.muscleGroupIds.length && recovering.length > 0) {
        const list = recovering.map(({ id, pct }) => `${muscleName(id)} (${recoveryStatus(pct, threshold).shownPct}%)`).join(', ')
        throw new WorkoutRequestBlockedError(
          `${list} ${recovering.length === 1 ? 'is' : 'are'} still recovering; picked muscles need ${threshold}% recovery for new work. Pick another muscle or train ${recovering.length === 1 ? 'it' : 'them'} once recovered. No workout was created.`,
        )
      }
      throw new Error('No eligible exercises matched the selected muscles. No workout was created.')
    }
  }
  return createGeneratedWorkout({
    ...gen,
    generationReasons: [...new Set([...gen.generationReasons, ...sessionReasons])],
  })
}
