import { findExerciseByName } from '../db/content'

export interface OnDemandExerciseDefinition {
  exerciseName: string
  targetSets: number
  targetReps: number
  restSeconds: number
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
]

function resolveDefinition(
  definition: OnDemandWorkoutDefinition,
): ResolvedOnDemandWorkout | null {
  const exercises = definition.exercises.map((prescription) => {
    const exercise = findExerciseByName(prescription.exerciseName)
    return exercise ? { ...prescription, exerciseId: exercise.id } : null
  })
  if (exercises.some((exercise) => exercise == null)) return null
  return { ...definition, exercises: exercises as ResolvedOnDemandExercise[] }
}

export function listOnDemandWorkouts(): ResolvedOnDemandWorkout[] {
  return ON_DEMAND_WORKOUTS.flatMap((definition) => {
    const resolved = resolveDefinition(definition)
    return resolved ? [resolved] : []
  })
}

export function resolveOnDemandWorkout(slug: string): ResolvedOnDemandWorkout | undefined {
  const definition = ON_DEMAND_WORKOUTS.find((candidate) => candidate.slug === slug)
  return definition ? (resolveDefinition(definition) ?? undefined) : undefined
}
