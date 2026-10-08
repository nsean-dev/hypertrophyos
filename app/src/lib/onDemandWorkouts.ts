import { findExerciseByName } from '../db/content'
import type { Exercise } from '../types'

export interface OnDemandExerciseDefinition {
  exerciseName: string
  targetSets: number | null
  targetReps: number | null
  restSeconds: number
  /** Optional fixed starting duration for authored cardio/stretching activity slots. */
  targetDurationS?: number | null
}

export interface OnDemandWorkoutDefinition {
  slug: string
  name: string
  description: string
  durationMin: number
  exercises: readonly OnDemandExerciseDefinition[]
}

export interface ResolvedOnDemandExercise extends OnDemandExerciseDefinition {
  exerciseId: string
}

export interface ResolvedOnDemandWorkout
  extends Omit<OnDemandWorkoutDefinition, 'exercises'> {
  exercises: readonly ResolvedOnDemandExercise[]
}

export const ON_DEMAND_WORKOUTS: readonly OnDemandWorkoutDefinition[] = [
  {
    slug: 'bodyweight-foundation',
    name: 'Bodyweight Foundation',
    description: 'A simple full-body session with no equipment required.',
    durationMin: 20,
    exercises: [
      { exerciseName: 'Bodyweight Squat', targetSets: 3, targetReps: 12, restSeconds: 60 },
      { exerciseName: 'Pushups', targetSets: 3, targetReps: 8, restSeconds: 60 },
      { exerciseName: 'Butt Lift (Bridge)', targetSets: 3, targetReps: 12, restSeconds: 45 },
      { exerciseName: 'Crunches', targetSets: 3, targetReps: 12, restSeconds: 45 },
    ],
  },
  {
    slug: 'quick-bodyweight-strength',
    name: 'Quick Bodyweight Strength',
    description: 'A short no-equipment strength session with squats, pushups, and bridges.',
    durationMin: 10,
    exercises: [
      { exerciseName: 'Bodyweight Squat', targetSets: 2, targetReps: 10, restSeconds: 45 },
      { exerciseName: 'Pushups', targetSets: 2, targetReps: 8, restSeconds: 45 },
      { exerciseName: 'Butt Lift (Bridge)', targetSets: 2, targetReps: 12, restSeconds: 30 },
    ],
  },
  {
    slug: 'minimal-upper-body',
    name: 'Minimal Upper Body',
    description: 'Push, pull, and trunk work using bodyweight movements.',
    durationMin: 20,
    exercises: [
      { exerciseName: 'Pushups', targetSets: 3, targetReps: 8, restSeconds: 75 },
      { exerciseName: 'Pullups', targetSets: 3, targetReps: 5, restSeconds: 90 },
      { exerciseName: 'Bench Dips', targetSets: 3, targetReps: 8, restSeconds: 60 },
      { exerciseName: 'Crunches', targetSets: 3, targetReps: 12, restSeconds: 45 },
    ],
  },
  {
    slug: 'lower-body-core',
    name: 'Lower Body + Core',
    description: 'A short lower-body session with simple core accessories.',
    durationMin: 20,
    exercises: [
      { exerciseName: 'Bodyweight Squat', targetSets: 3, targetReps: 12, restSeconds: 60 },
      { exerciseName: 'Glute Kickback', targetSets: 3, targetReps: 10, restSeconds: 45 },
      { exerciseName: 'Step-up with Knee Raise', targetSets: 3, targetReps: 8, restSeconds: 60 },
      { exerciseName: 'Reverse Crunch', targetSets: 3, targetReps: 12, restSeconds: 45 },
    ],
  },
  {
    slug: 'dumbbell-foundation',
    name: 'Dumbbell Foundation',
    description: 'A compact push, pull, shoulder, and leg session for dumbbells.',
    durationMin: 30,
    exercises: [
      { exerciseName: 'Dumbbell Bench Press', targetSets: 3, targetReps: 10, restSeconds: 90 },
      { exerciseName: 'One-Arm Dumbbell Row', targetSets: 3, targetReps: 10, restSeconds: 75 },
      { exerciseName: 'Standing Dumbbell Press', targetSets: 3, targetReps: 10, restSeconds: 75 },
      { exerciseName: 'Dumbbell Lunges', targetSets: 3, targetReps: 8, restSeconds: 75 },
    ],
  },
  {
    slug: 'full-body-dumbbell',
    name: 'Full-Body Dumbbell',
    description: 'A balanced dumbbell session for the major upper- and lower-body patterns.',
    durationMin: 30,
    exercises: [
      { exerciseName: 'Dumbbell Bench Press', targetSets: 3, targetReps: 10, restSeconds: 90 },
      { exerciseName: 'One-Arm Dumbbell Row', targetSets: 3, targetReps: 10, restSeconds: 75 },
      { exerciseName: 'Dumbbell Shoulder Press', targetSets: 3, targetReps: 10, restSeconds: 75 },
      { exerciseName: 'Dumbbell Lunges', targetSets: 3, targetReps: 8, restSeconds: 75 },
    ],
  },
  {
    slug: 'resistance-band-basics',
    name: 'Resistance Band Basics',
    description: 'A compact home session pairing banded squats, hinges, and shoulder work with pushups.',
    durationMin: 30,
    exercises: [
      { exerciseName: 'Squats - With Bands', targetSets: 3, targetReps: 10, restSeconds: 75 },
      { exerciseName: 'Pushups', targetSets: 3, targetReps: 8, restSeconds: 75 },
      { exerciseName: 'Band Good Morning', targetSets: 3, targetReps: 10, restSeconds: 75 },
      { exerciseName: 'Shoulder Press - With Bands', targetSets: 3, targetReps: 10, restSeconds: 60 },
      { exerciseName: 'Band Pull Apart', targetSets: 3, targetReps: 12, restSeconds: 45 },
    ],
  },
  {
    slug: 'barbell-basics',
    name: 'Barbell Basics',
    description: 'A simple barbell session built around squat, press, pull, and hinge patterns.',
    durationMin: 35,
    exercises: [
      { exerciseName: 'Barbell Squat', targetSets: 3, targetReps: 5, restSeconds: 120 },
      { exerciseName: 'Barbell Bench Press - Medium Grip', targetSets: 3, targetReps: 5, restSeconds: 120 },
      { exerciseName: 'Barbell Deadlift', targetSets: 3, targetReps: 5, restSeconds: 150 },
      { exerciseName: 'Barbell Curl', targetSets: 3, targetReps: 10, restSeconds: 75 },
    ],
  },
  {
    slug: 'pull-and-arms',
    name: 'Pull + Arms',
    description: 'A gym-friendly back and biceps session with clear, repeatable prescriptions.',
    durationMin: 25,
    exercises: [
      { exerciseName: 'Pullups', targetSets: 3, targetReps: 5, restSeconds: 90 },
      { exerciseName: 'Wide-Grip Lat Pulldown', targetSets: 3, targetReps: 10, restSeconds: 75 },
      { exerciseName: 'Seated Cable Rows', targetSets: 3, targetReps: 10, restSeconds: 75 },
      { exerciseName: 'Dumbbell Bicep Curl', targetSets: 3, targetReps: 10, restSeconds: 60 },
    ],
  },
  {
    slug: 'kettlebell-conditioning',
    name: 'Kettlebell Conditioning',
    description: 'A compact kettlebell session combining swings, squats, and full-body power.',
    durationMin: 25,
    exercises: [
      { exerciseName: 'One-Arm Kettlebell Swings', targetSets: 3, targetReps: 10, restSeconds: 60 },
      { exerciseName: 'Front Squats With Two Kettlebells', targetSets: 3, targetReps: 8, restSeconds: 90 },
      { exerciseName: 'Kettlebell Figure 8', targetSets: 3, targetReps: 12, restSeconds: 60 },
      { exerciseName: 'Kettlebell Thruster', targetSets: 3, targetReps: 8, restSeconds: 90 },
    ],
  },
  {
    slug: 'cable-push-and-triceps',
    name: 'Cable Push + Triceps',
    description: 'A gym cable session for chest, shoulders, and direct triceps work.',
    durationMin: 30,
    exercises: [
      { exerciseName: 'Cable Chest Press', targetSets: 3, targetReps: 10, restSeconds: 90 },
      { exerciseName: 'Cable Shoulder Press', targetSets: 3, targetReps: 10, restSeconds: 75 },
      { exerciseName: 'Cable Seated Lateral Raise', targetSets: 3, targetReps: 12, restSeconds: 60 },
      { exerciseName: 'Cable Rope Overhead Triceps Extension', targetSets: 3, targetReps: 12, restSeconds: 60 },
    ],
  },
  {
    slug: 'barbell-lower-body',
    name: 'Barbell Lower Body',
    description: 'A lower-body barbell session built around squat, hinge, lunge, and calf work.',
    durationMin: 35,
    exercises: [
      { exerciseName: 'Barbell Full Squat', targetSets: 3, targetReps: 5, restSeconds: 120 },
      { exerciseName: 'Stiff-Legged Barbell Deadlift', targetSets: 3, targetReps: 8, restSeconds: 120 },
      { exerciseName: 'Barbell Walking Lunge', targetSets: 3, targetReps: 8, restSeconds: 90 },
      { exerciseName: 'Standing Barbell Calf Raise', targetSets: 3, targetReps: 12, restSeconds: 60 },
    ],
  },
  {
    slug: 'dumbbell-lower-and-pull',
    name: 'Dumbbell Lower + Pull',
    description: 'A compact dumbbell session pairing lower-body work with a repeatable row.',
    durationMin: 25,
    exercises: [
      { exerciseName: 'Dumbbell Squat', targetSets: 3, targetReps: 10, restSeconds: 75 },
      { exerciseName: 'Dumbbell Rear Lunge', targetSets: 3, targetReps: 8, restSeconds: 75 },
      { exerciseName: 'Dumbbell Step Ups', targetSets: 3, targetReps: 8, restSeconds: 60 },
      { exerciseName: 'One-Arm Dumbbell Row', targetSets: 3, targetReps: 10, restSeconds: 75 },
    ],
  },
  {
    slug: 'bodyweight-core-conditioning',
    name: 'Bodyweight Core + Conditioning',
    description: 'A no-equipment session combining trunk work, leg drive, and lower-body work.',
    durationMin: 20,
    exercises: [
      { exerciseName: 'Air Bike', targetSets: 3, targetReps: 12, restSeconds: 45 },
      { exerciseName: 'Crunches', targetSets: 3, targetReps: 12, restSeconds: 45 },
      { exerciseName: 'Mountain Climbers', targetSets: 3, targetReps: 20, restSeconds: 45 },
      { exerciseName: 'Bodyweight Walking Lunge', targetSets: 3, targetReps: 8, restSeconds: 60 },
    ],
  },
  {
    slug: 'steady-cardio-starter',
    name: 'Steady Cardio Starter',
    description: 'A low-complexity cardio block using familiar gym machines and a fixed starting duration.',
    durationMin: 25,
    exercises: [
      {
        exerciseName: 'Bicycling, Stationary',
        targetSets: 1,
        targetReps: null,
        targetDurationS: 300,
        restSeconds: 30,
      },
      {
        exerciseName: 'Elliptical Trainer',
        targetSets: 1,
        targetReps: null,
        targetDurationS: 300,
        restSeconds: 30,
      },
      {
        exerciseName: 'Walking, Treadmill',
        targetSets: 1,
        targetReps: null,
        targetDurationS: 300,
        restSeconds: 30,
      },
      {
        exerciseName: 'Stairmaster',
        targetSets: 1,
        targetReps: null,
        targetDurationS: 300,
        restSeconds: 30,
      },
    ],
  },
  {
    slug: 'cardio-interval-rounds',
    name: 'Cardio Interval Rounds',
    description: 'A short, repeatable bike interval block with a fixed work duration and recovery between rounds.',
    durationMin: 10,
    exercises: [
      {
        exerciseName: 'Bicycling, Stationary',
        targetSets: 6,
        targetReps: null,
        targetDurationS: 45,
        restSeconds: 30,
      },
    ],
  },
  {
    slug: 'mobility-reset',
    name: 'Mobility Reset',
    description: 'A short, equipment-free stretching sequence with clear starting holds and the existing timed logger.',
    durationMin: 10,
    exercises: [
      {
        exerciseName: "Child's Pose",
        targetSets: 1,
        targetReps: null,
        targetDurationS: 45,
        restSeconds: 15,
      },
      {
        exerciseName: 'Shoulder Stretch',
        targetSets: 1,
        targetReps: null,
        targetDurationS: 45,
        restSeconds: 15,
      },
      {
        exerciseName: 'Kneeling Hip Flexor',
        targetSets: 1,
        targetReps: null,
        targetDurationS: 60,
        restSeconds: 15,
      },
      {
        exerciseName: 'Hamstring Stretch',
        targetSets: 1,
        targetReps: null,
        targetDurationS: 60,
        restSeconds: 15,
      },
    ],
  },
]

type OnDemandExerciseLookup = (
  name: string,
) => Pick<Exercise, 'id' | 'category'> | undefined

function isPositiveWholeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

/** Resolve one authored entry atomically; malformed or unavailable entries stay hidden. */
export function resolveOnDemandWorkoutDefinition(
  definition: OnDemandWorkoutDefinition,
  findExercise: OnDemandExerciseLookup = findExerciseByName,
): ResolvedOnDemandWorkout | null {
  if (
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(definition.slug) ||
    !isNonEmptyText(definition.name) ||
    !isNonEmptyText(definition.description) ||
    !isPositiveWholeNumber(definition.durationMin) ||
    !Array.isArray(definition.exercises) ||
    definition.exercises.length === 0
  ) return null

  const exercises: ResolvedOnDemandExercise[] = []
  for (const prescription of definition.exercises) {
    if (
      !isNonEmptyText(prescription.exerciseName) ||
      !isPositiveWholeNumber(prescription.targetSets) ||
      !isPositiveWholeNumber(prescription.restSeconds)
    ) return null

    const exercise = findExercise(prescription.exerciseName)
    if (!exercise) return null

    const targetDurationS = prescription.targetDurationS ?? null
    if (targetDurationS == null) {
      if (!isPositiveWholeNumber(prescription.targetReps)) return null
    } else if (
      !isPositiveWholeNumber(targetDurationS) ||
      prescription.targetReps !== null ||
      !['cardio', 'stretching'].includes(exercise.category)
    ) return null

    exercises.push({ ...prescription, exerciseId: exercise.id })
  }

  return { ...definition, exercises }
}

export function listOnDemandWorkouts(): ResolvedOnDemandWorkout[] {
  return ON_DEMAND_WORKOUTS.flatMap((definition) => {
    const resolved = resolveOnDemandWorkoutDefinition(definition)
    return resolved ? [resolved] : []
  })
}

export function resolveOnDemandWorkout(slug: string): ResolvedOnDemandWorkout | undefined {
  const definition = ON_DEMAND_WORKOUTS.find((candidate) => candidate.slug === slug)
  return definition ? (resolveOnDemandWorkoutDefinition(definition) ?? undefined) : undefined
}
