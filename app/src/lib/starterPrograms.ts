import { findBundledExerciseByName } from '../db/content'
import type { Exercise, Goal, TrainingSplit } from '../types'

export interface StarterProgramExerciseDefinition {
  exerciseName: string
  targetSets: number
  targetReps: number
  restSeconds: number
}

export interface StarterProgramDayDefinition {
  name: string
  exercises: readonly StarterProgramExerciseDefinition[]
}

export interface StarterProgramDefinition {
  slug: string
  name: string
  description: string
  cycleCount: number
  workoutsPerWeek: number
  scheduleDays: readonly number[]
  sessionDurationMin: number
  trainingSplit: TrainingSplit
  goal: Goal
  days: readonly StarterProgramDayDefinition[]
}

export interface ResolvedStarterProgramExercise extends StarterProgramExerciseDefinition {
  exerciseId: string
}

export interface ResolvedStarterProgramDay extends Omit<StarterProgramDayDefinition, 'exercises'> {
  exercises: readonly ResolvedStarterProgramExercise[]
}

export interface ResolvedStarterProgram extends Omit<StarterProgramDefinition, 'days'> {
  days: readonly ResolvedStarterProgramDay[]
}

export const STARTER_PROGRAMS: readonly StarterProgramDefinition[] = [
  {
    slug: 'starter-full-body',
    name: 'Starter Full Body',
    description: 'A three-day foundation with repeatable full-body strength sessions.',
    cycleCount: 4,
    workoutsPerWeek: 3,
    scheduleDays: [1, 3, 5],
    sessionDurationMin: 45,
    trainingSplit: 'full_body',
    goal: 'build_muscle',
    days: [
      {
        name: 'Full Body A',
        exercises: [
          { exerciseName: 'Bodyweight Squat', targetSets: 3, targetReps: 10, restSeconds: 75 },
          { exerciseName: 'Pushups', targetSets: 3, targetReps: 8, restSeconds: 75 },
          { exerciseName: 'One-Arm Dumbbell Row', targetSets: 3, targetReps: 10, restSeconds: 75 },
          { exerciseName: 'Romanian Deadlift', targetSets: 3, targetReps: 10, restSeconds: 90 },
          { exerciseName: 'Crunches', targetSets: 3, targetReps: 12, restSeconds: 45 },
        ],
      },
      {
        name: 'Full Body B',
        exercises: [
          { exerciseName: 'Dumbbell Lunges', targetSets: 3, targetReps: 8, restSeconds: 75 },
          { exerciseName: 'Dumbbell Bench Press', targetSets: 3, targetReps: 10, restSeconds: 90 },
          { exerciseName: 'Wide-Grip Lat Pulldown', targetSets: 3, targetReps: 10, restSeconds: 75 },
          { exerciseName: 'Standing Dumbbell Press', targetSets: 3, targetReps: 10, restSeconds: 75 },
          { exerciseName: 'Dumbbell Bicep Curl', targetSets: 3, targetReps: 12, restSeconds: 60 },
        ],
      },
      {
        name: 'Full Body C',
        exercises: [
          { exerciseName: 'Barbell Squat', targetSets: 3, targetReps: 5, restSeconds: 120 },
          { exerciseName: 'Barbell Bench Press - Medium Grip', targetSets: 3, targetReps: 5, restSeconds: 120 },
          { exerciseName: 'Seated Cable Rows', targetSets: 3, targetReps: 10, restSeconds: 75 },
          { exerciseName: 'Triceps Pushdown', targetSets: 3, targetReps: 12, restSeconds: 60 },
          { exerciseName: 'Reverse Crunch', targetSets: 3, targetReps: 12, restSeconds: 45 },
        ],
      },
    ],
  },
  {
    slug: 'bodyweight-base',
    name: 'Bodyweight Base',
    description: 'A three-day, equipment-free foundation for training at home or while traveling.',
    cycleCount: 4,
    workoutsPerWeek: 3,
    scheduleDays: [1, 3, 5],
    sessionDurationMin: 35,
    trainingSplit: 'full_body',
    goal: 'build_muscle',
    days: [
      {
        name: 'Bodyweight A',
        exercises: [
          { exerciseName: 'Bodyweight Squat', targetSets: 3, targetReps: 12, restSeconds: 60 },
          { exerciseName: 'Pushups', targetSets: 3, targetReps: 8, restSeconds: 60 },
          { exerciseName: 'Inverted Row', targetSets: 3, targetReps: 8, restSeconds: 60 },
          { exerciseName: 'Glute Kickback', targetSets: 3, targetReps: 10, restSeconds: 45 },
          { exerciseName: 'Crunches', targetSets: 3, targetReps: 12, restSeconds: 45 },
        ],
      },
      {
        name: 'Bodyweight B',
        exercises: [
          { exerciseName: 'Bodyweight Walking Lunge', targetSets: 3, targetReps: 8, restSeconds: 60 },
          { exerciseName: 'Push-Up Wide', targetSets: 3, targetReps: 8, restSeconds: 60 },
          { exerciseName: 'Inverted Row', targetSets: 3, targetReps: 8, restSeconds: 60 },
          { exerciseName: 'Single Leg Glute Bridge', targetSets: 3, targetReps: 10, restSeconds: 45 },
          { exerciseName: 'Reverse Crunch', targetSets: 3, targetReps: 12, restSeconds: 45 },
        ],
      },
      {
        name: 'Bodyweight C',
        exercises: [
          { exerciseName: 'Bodyweight Squat', targetSets: 3, targetReps: 10, restSeconds: 60 },
          { exerciseName: 'Push-Ups - Close Triceps Position', targetSets: 3, targetReps: 8, restSeconds: 60 },
          { exerciseName: 'Inverted Row', targetSets: 3, targetReps: 8, restSeconds: 60 },
          { exerciseName: 'Hyperextensions With No Hyperextension Bench', targetSets: 3, targetReps: 10, restSeconds: 45 },
          { exerciseName: '3/4 Sit-Up', targetSets: 3, targetReps: 10, restSeconds: 45 },
        ],
      },
    ],
  },
  {
    slug: 'upper-lower-base',
    name: 'Upper / Lower Base',
    description: 'A four-day upper/lower split with stable compound and accessory work.',
    cycleCount: 4,
    workoutsPerWeek: 4,
    scheduleDays: [1, 3, 5, 6],
    sessionDurationMin: 45,
    trainingSplit: 'upper_lower',
    goal: 'build_muscle',
    days: [
      {
        name: 'Upper A',
        exercises: [
          { exerciseName: 'Barbell Bench Press - Medium Grip', targetSets: 4, targetReps: 6, restSeconds: 120 },
          { exerciseName: 'Pullups', targetSets: 3, targetReps: 5, restSeconds: 90 },
          { exerciseName: 'Incline Dumbbell Press', targetSets: 3, targetReps: 10, restSeconds: 90 },
          { exerciseName: 'Standing Dumbbell Press', targetSets: 3, targetReps: 10, restSeconds: 75 },
          { exerciseName: 'Dumbbell Bicep Curl', targetSets: 3, targetReps: 10, restSeconds: 60 },
        ],
      },
      {
        name: 'Lower A',
        exercises: [
          { exerciseName: 'Barbell Squat', targetSets: 3, targetReps: 5, restSeconds: 120 },
          { exerciseName: 'Barbell Deadlift', targetSets: 3, targetReps: 5, restSeconds: 150 },
          { exerciseName: 'Dumbbell Lunges', targetSets: 3, targetReps: 8, restSeconds: 75 },
          { exerciseName: 'Standing Barbell Calf Raise', targetSets: 3, targetReps: 12, restSeconds: 60 },
          { exerciseName: 'Hanging Leg Raise', targetSets: 3, targetReps: 10, restSeconds: 60 },
        ],
      },
      {
        name: 'Upper B',
        exercises: [
          { exerciseName: 'Dumbbell Bench Press', targetSets: 3, targetReps: 10, restSeconds: 90 },
          { exerciseName: 'Seated Cable Rows', targetSets: 3, targetReps: 10, restSeconds: 75 },
          { exerciseName: 'Bent Over Barbell Row', targetSets: 3, targetReps: 8, restSeconds: 90 },
          { exerciseName: 'Cable Shoulder Press', targetSets: 3, targetReps: 10, restSeconds: 75 },
          { exerciseName: 'Cable Rope Overhead Triceps Extension', targetSets: 3, targetReps: 12, restSeconds: 60 },
        ],
      },
      {
        name: 'Lower B',
        exercises: [
          { exerciseName: 'Barbell Full Squat', targetSets: 3, targetReps: 8, restSeconds: 120 },
          { exerciseName: 'Stiff-Legged Barbell Deadlift', targetSets: 3, targetReps: 8, restSeconds: 120 },
          { exerciseName: 'Dumbbell Rear Lunge', targetSets: 3, targetReps: 8, restSeconds: 75 },
          { exerciseName: 'Standing Barbell Calf Raise', targetSets: 3, targetReps: 12, restSeconds: 60 },
          { exerciseName: 'Cable Crunch', targetSets: 3, targetReps: 12, restSeconds: 60 },
        ],
      },
    ],
  },
  {
    slug: 'push-pull-legs-base',
    name: 'Push / Pull / Legs Base',
    description: 'A straightforward three-day split for a commercial-gym setup.',
    cycleCount: 4,
    workoutsPerWeek: 3,
    scheduleDays: [1, 3, 5],
    sessionDurationMin: 45,
    trainingSplit: 'push_pull_legs',
    goal: 'build_muscle',
    days: [
      {
        name: 'Push',
        exercises: [
          { exerciseName: 'Barbell Bench Press - Medium Grip', targetSets: 4, targetReps: 6, restSeconds: 120 },
          { exerciseName: 'Incline Dumbbell Press', targetSets: 4, targetReps: 10, restSeconds: 90 },
          { exerciseName: 'Cable Shoulder Press', targetSets: 3, targetReps: 10, restSeconds: 75 },
          { exerciseName: 'Cable Seated Lateral Raise', targetSets: 3, targetReps: 12, restSeconds: 60 },
          { exerciseName: 'Cable Rope Overhead Triceps Extension', targetSets: 3, targetReps: 12, restSeconds: 60 },
        ],
      },
      {
        name: 'Pull',
        exercises: [
          { exerciseName: 'Pullups', targetSets: 3, targetReps: 5, restSeconds: 90 },
          { exerciseName: 'Wide-Grip Lat Pulldown', targetSets: 3, targetReps: 10, restSeconds: 75 },
          { exerciseName: 'Seated Cable Rows', targetSets: 3, targetReps: 10, restSeconds: 75 },
          { exerciseName: 'Dumbbell Bicep Curl', targetSets: 3, targetReps: 10, restSeconds: 60 },
          { exerciseName: 'Hanging Leg Raise', targetSets: 3, targetReps: 10, restSeconds: 60 },
        ],
      },
      {
        name: 'Legs',
        exercises: [
          { exerciseName: 'Barbell Squat', targetSets: 4, targetReps: 5, restSeconds: 120 },
          { exerciseName: 'Stiff-Legged Barbell Deadlift', targetSets: 3, targetReps: 8, restSeconds: 120 },
          { exerciseName: 'Barbell Hip Thrust', targetSets: 3, targetReps: 10, restSeconds: 90 },
          { exerciseName: 'Dumbbell Lunges', targetSets: 3, targetReps: 8, restSeconds: 75 },
          { exerciseName: 'Standing Barbell Calf Raise', targetSets: 3, targetReps: 12, restSeconds: 60 },
        ],
      },
    ],
  },
]

type StarterExerciseLookup = (name: string) => Pick<Exercise, 'id'> | undefined

const STARTER_SPLITS = new Set<TrainingSplit>(['full_body', 'upper_lower', 'push_pull_legs'])
const STARTER_GOALS = new Set<Goal>(['build_muscle', 'strength', 'endurance', 'general'])

function isPositiveWholeNumber(value: unknown, maximum?: number): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value > 0 &&
    (maximum === undefined || value <= maximum)
  )
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

/** Resolve one authored starter atomically; malformed or unavailable entries stay hidden. */
export function resolveStarterProgramDefinition(
  definition: StarterProgramDefinition,
  findExercise: StarterExerciseLookup = findBundledExerciseByName,
): ResolvedStarterProgram | null {
  if (
    !definition ||
    typeof definition !== 'object' ||
    typeof definition.slug !== 'string' ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(definition.slug) ||
    !isNonEmptyText(definition.name) ||
    !isNonEmptyText(definition.description) ||
    !isPositiveWholeNumber(definition.cycleCount, 52) ||
    !isPositiveWholeNumber(definition.workoutsPerWeek, 14) ||
    !isPositiveWholeNumber(definition.sessionDurationMin, 180) ||
    definition.sessionDurationMin < 10 ||
    !STARTER_SPLITS.has(definition.trainingSplit) ||
    !STARTER_GOALS.has(definition.goal) ||
    !Array.isArray(definition.scheduleDays) ||
    definition.scheduleDays.length !== definition.workoutsPerWeek ||
    definition.scheduleDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6) ||
    new Set(definition.scheduleDays).size !== definition.scheduleDays.length ||
    !Array.isArray(definition.days) ||
    definition.days.length !== definition.workoutsPerWeek
  ) return null

  const days: ResolvedStarterProgramDay[] = []
  for (const day of definition.days) {
    if (
      !day ||
      typeof day !== 'object' ||
      !isNonEmptyText(day.name) ||
      !Array.isArray(day.exercises) ||
      day.exercises.length === 0
    ) return null

    const exercises: ResolvedStarterProgramExercise[] = []
    for (const prescription of day.exercises) {
      if (
        !prescription ||
        typeof prescription !== 'object' ||
        !isNonEmptyText(prescription.exerciseName) ||
        !isPositiveWholeNumber(prescription.targetSets) ||
        !isPositiveWholeNumber(prescription.targetReps) ||
        !isPositiveWholeNumber(prescription.restSeconds)
      ) return null
      const exercise = findExercise(prescription.exerciseName)
      if (!exercise || !isNonEmptyText(exercise.id)) return null
      exercises.push({ ...prescription, exerciseId: exercise.id })
    }
    days.push({ ...day, exercises })
  }

  return { ...definition, scheduleDays: [...definition.scheduleDays], days }
}

export function listStarterPrograms(): ResolvedStarterProgram[] {
  return STARTER_PROGRAMS.flatMap((definition) => {
    const resolved = resolveStarterProgramDefinition(definition)
    return resolved ? [resolved] : []
  })
}

export function resolveStarterProgram(slug: string): ResolvedStarterProgram | undefined {
  if (typeof slug !== 'string') return undefined
  const definition = STARTER_PROGRAMS.find((candidate) => candidate.slug === slug.trim())
  return definition ? (resolveStarterProgramDefinition(definition) ?? undefined) : undefined
}
