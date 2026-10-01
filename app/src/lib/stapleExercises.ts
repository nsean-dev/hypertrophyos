// Staple lifts: widely taught, widely available movements a lifter expects to see.
//
// The bundled dataset has no popularity signal, so before this list the generator broke score ties
// by exercise id, which favoured whatever sorted first alphabetically ("Barbell Incline Shoulder
// Raise", "Bottoms-Up Clean From The Hang Position") over the bench press or lat pulldown next to
// it. Membership earns `selectionScoring.stapleExerciseBonus` in the generator; it never makes an
// exercise eligible, so equipment, level, limitation, and feedback rules still apply first.
//
// App-authored curation (HypertrophyOS), grouped by canonical primary muscle, most canonical first
// within each group (list order settles ties between staples). Every id must exist in
// `app/src/data/exercises.json`; stapleExercises.test.ts enforces that.
export const STAPLE_EXERCISE_IDS: ReadonlySet<string> = new Set([
  // Chest
  'Barbell_Bench_Press_-_Medium_Grip',
  'Dumbbell_Bench_Press',
  'Incline_Dumbbell_Press',
  'Barbell_Incline_Bench_Press_-_Medium_Grip',
  'Pushups',
  'Dips_-_Chest_Version',
  'Cable_Crossover',
  'Dumbbell_Flyes',
  'Machine_Bench_Press',
  'Butterfly',
  // Shoulders
  'Standing_Military_Press',
  'Seated_Dumbbell_Press',
  'Dumbbell_Shoulder_Press',
  'Arnold_Dumbbell_Press',
  'Machine_Shoulder_Military_Press',
  'Side_Lateral_Raise',
  'Cable_Seated_Lateral_Raise',
  'Face_Pull',
  'Reverse_Flyes',
  'Cable_Rear_Delt_Fly',
  // Triceps
  'Close-Grip_Barbell_Bench_Press',
  'Triceps_Pushdown',
  'Triceps_Pushdown_-_Rope_Attachment',
  'EZ-Bar_Skullcrusher',
  'Lying_Triceps_Press',
  'Standing_Dumbbell_Triceps_Extension',
  // Upper back
  'Bent_Over_Barbell_Row',
  'One-Arm_Dumbbell_Row',
  'Seated_Cable_Rows',
  'T-Bar_Row_with_Handle',
  'Wide-Grip_Lat_Pulldown',
  'Pullups',
  'Chin-Up',
  'Inverted_Row',
  // Lower back
  'Barbell_Deadlift',
  'Hyperextensions_Back_Extensions',
  // Traps
  'Barbell_Shrug',
  'Dumbbell_Shrug',
  // Biceps
  'Barbell_Curl',
  'Dumbbell_Bicep_Curl',
  'Hammer_Curls',
  'Preacher_Curl',
  'EZ-Bar_Curl',
  'Incline_Dumbbell_Curl',
  'Concentration_Curls',
  'Cable_Hammer_Curls_-_Rope_Attachment',
  // Forearms
  'Farmers_Walk',
  'Palms-Down_Wrist_Curl_Over_A_Bench',
  'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench',
  // Quadriceps
  'Barbell_Squat',
  'Front_Barbell_Squat',
  'Goblet_Squat',
  'Leg_Press',
  'Hack_Squat',
  'Smith_Machine_Squat',
  'Leg_Extensions',
  'Dumbbell_Lunges',
  'Barbell_Lunge',
  'Barbell_Walking_Lunge',
  'Split_Squat_with_Dumbbells',
  'Dumbbell_Step_Ups',
  'Trap_Bar_Deadlift',
  // Hamstrings
  'Romanian_Deadlift',
  'Stiff-Legged_Barbell_Deadlift',
  'Lying_Leg_Curls',
  'Seated_Leg_Curl',
  'Good_Morning',
  'Sumo_Deadlift',
  // Glutes
  'Barbell_Hip_Thrust',
  'Barbell_Glute_Bridge',
  // Calves
  'Standing_Calf_Raises',
  'Seated_Calf_Raise',
  // Hips / adductors
  'Thigh_Adductor',
  'Thigh_Abductor',
  // Abdominals
  'Plank',
  'Crunches',
  'Hanging_Leg_Raise',
  'Cable_Crunch',
  'Ab_Roller',
  'Russian_Twist',
])

const STAPLE_ORDER = new Map([...STAPLE_EXERCISE_IDS].map((id, index) => [id, index]))

export function isStapleExercise(exerciseId: string): boolean {
  return STAPLE_EXERCISE_IDS.has(exerciseId)
}

/** Curated position (earlier = more canonical within its muscle), or 0 for a non-staple. */
export function stapleRank(exerciseId: string): number {
  return STAPLE_ORDER.get(exerciseId) ?? 0
}
