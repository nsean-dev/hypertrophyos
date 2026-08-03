// Proxy-load estimates for unloaded bodyweight exercises.
// Fractions are the share of bodyweight treated as external work for recovery and
// strength signals. They are deliberately conservative, transparent, and tunable.

import type { Exercise } from '../types'

export const DEFAULT_BODYWEIGHT_LOAD_FRACTION = 0.65
export const MAX_BODYWEIGHT_LOAD_FRACTION = 1.25

/** Validate a custom bodyweight proxy fraction while preserving blank/legacy fallback semantics. */
export function normalizeBodyweightLoadFraction(value: number | null | undefined): number | null {
  if (value == null) return null
  if (!Number.isFinite(value) || value < 0 || value > MAX_BODYWEIGHT_LOAD_FRACTION) {
    throw new Error(`Bodyweight load fraction must be between 0 and ${MAX_BODYWEIGHT_LOAD_FRACTION}.`)
  }
  return value
}

export const BODYWEIGHT_LOAD_FRACTIONS: Record<string, number> = {
  // Core and trunk flexion / bracing.
  '3_4_Sit-Up': 0.3,
  Air_Bike: 0.25,
  Alternate_Heel_Touchers: 0.2,
  'Bent-Knee_Hip_Raise': 0.3,
  Bottoms_Up: 0.35,
  'Butt-Ups': 0.3,
  Cocoons: 0.3,
  'Cross-Body_Crunch': 0.25,
  'Crunch_-_Hands_Overhead': 0.25,
  'Crunch_-_Legs_On_Exercise_Ball': 0.25,
  Crunches: 0.25,
  Dead_Bug: 0.2,
  Decline_Crunch: 0.3,
  Decline_Oblique_Crunch: 0.3,
  Decline_Reverse_Crunch: 0.35,
  Elbow_to_Knee: 0.25,
  'Flat_Bench_Leg_Pull-In': 0.3,
  Flat_Bench_Lying_Leg_Raise: 0.35,
  'Frog_Sit-Ups': 0.3,
  Gorilla_Chin_Crunch: 0.65,
  Hanging_Leg_Raise: 0.4,
  Hanging_Pike: 0.45,
  'Jackknife_Sit-Up': 0.35,
  'Janda_Sit-Up': 0.35,
  'Leg_Pull-In': 0.3,
  Oblique_Crunches: 0.25,
  'Oblique_Crunches_-_On_The_Floor': 0.25,
  Plank: 0.25,
  Reverse_Crunch: 0.3,
  Russian_Twist: 0.2,
  Scissor_Kick: 0.25,
  'Seated_Flat_Bench_Leg_Pull-In': 0.3,
  Seated_Leg_Tucks: 0.3,
  Side_Bridge: 0.3,
  Side_Jackknife: 0.3,
  'Sit-Up': 0.3,
  Spider_Crawl: 0.45,
  Stomach_Vacuum: 0.05,
  Toe_Touchers: 0.2,
  Tuck_Crunch: 0.3,
  Wind_Sprints: 0.25,

  // Upper-body pushing.
  Bench_Dips: 0.55,
  'Body-Up': 0.55,
  Body_Tricep_Press: 0.55,
  'Clock_Push-Up': 0.65,
  'Close-Grip_Push-Up_off_of_a_Dumbbell': 0.65,
  'Dips_-_Triceps_Version': 0.85,
  'Handstand_Push-Ups': 0.75,
  'Incline_Push-Up': 0.45,
  'Incline_Push-Up_Close-Grip': 0.45,
  'Incline_Push-Up_Medium': 0.45,
  'Incline_Push-Up_Reverse_Grip': 0.45,
  'Incline_Push-Up_Wide': 0.45,
  Isometric_Chest_Squeezes: 0.1,
  Isometric_Wipers: 0.45,
  'Plyo_Push-up': 0.65,
  'Push-Up_Wide': 0.65,
  'Push-Ups_-_Close_Triceps_Position': 0.65,
  'Push-Ups_With_Feet_Elevated': 0.75,
  Push_Up_to_Side_Plank: 0.65,
  Pushups: 0.65,
  Pushups_Close_and_Wide_Hand_Positions: 0.65,
  'Single-Arm_Push-Up': 0.85,
  Standing_Towel_Triceps_Extension: 0.1,

  // Upper-body pulling.
  'Chin-Up': 1,
  Pullups: 1,
  'V-Bar_Pullup': 1,
  'Wide-Grip_Rear_Pull-Up': 1,

  // Lower-body strength and plyometrics.
  Bench_Jump: 0.8,
  Bodyweight_Squat: 0.75,
  'Butt_Lift_Bridge': 0.45,
  Double_Leg_Butt_Kick: 0.55,
  Fast_Skipping: 0.55,
  Flutter_Kicks: 0.2,
  Freehand_Jump_Squat: 0.8,
  Glute_Kickback: 0.25,
  Hyperextensions_With_No_Hyperextension_Bench: 0.45,
  Knee_Tuck_Jump: 0.8,
  Lateral_Bound: 0.8,
  Leg_Lift: 0.25,
  Natural_Glute_Ham_Raise: 0.7,
  Rocket_Jump: 0.75,
  Scissors_Jump: 0.75,
  Single_Leg_Butt_Kick: 0.55,
  Single_Leg_Glute_Bridge: 0.65,
  Split_Jump: 0.8,
  Standing_Long_Jump: 0.8,
  Star_Jump: 0.55,
  'Step-up_with_Knee_Raise': 0.8,
  Alternate_Leg_Diagonal_Bound: 0.8,
  Bodyweight_Walking_Lunge: 0.8,
  Carioca_Quick_Step: 0.55,
  Crossover_Reverse_Lunge: 0.55,
  'Decline_Push-Up': 0.75,
  'Floor_Glute-Ham_Raise': 0.7,
  Frog_Hops: 0.75,
  Inverted_Row: 0.75,
  Kneeling_Arm_Drill: 0.25,
  'Linear_3-Part_Start_Technique': 0.35,
  Linear_Acceleration_Wall_Drill: 0.45,
  Mountain_Climbers: 0.45,
  Moving_Claw_Series: 0.45,
  Pelvic_Tilt_Into_Bridge: 0.2,
  Prone_Manual_Hamstring: 0.4,
  'Scapular_Pull-Up': 0.8,
  Side_Standing_Long_Jump: 0.8,
  Sit_Squats: 0.6,
  Split_Squats: 0.75,
  Windmills: 0.15,
  Worlds_Greatest_Stretch: 0.2,

  // Mobility, passive stretching, and low-load isometrics.
  '90_90_Hamstring': 0,
  Adductor_Groin: 0,
  All_Fours_Quad_Stretch: 0,
  Ankle_Circles: 0,
  Ankle_On_The_Knee: 0,
  Arm_Circles: 0,
  Calf_Stretch_Elbows_Against_Wall: 0,
  Calf_Stretch_Hands_Against_Wall: 0,
  Cat_Stretch: 0,
  Chair_Lower_Back_Stretch: 0,
  Childs_Pose: 0,
  Chin_To_Chest_Stretch: 0,
  Dancers_Stretch: 0,
  Dynamic_Back_Stretch: 0,
  Dynamic_Chest_Stretch: 0,
  Elbow_Circles: 0,
  Elbows_Back: 0,
  Front_Leg_Raises: 0,
  Groiners: 0,
  Groin_and_Back_Stretch: 0,
  Hamstring_Stretch: 0,
  Hip_Circles_prone: 0,
  Hug_Knees_To_Chest: 0,
  Inchworm: 0,
  Iron_Crosses_stretch: 0,
  'Isometric_Neck_Exercise_-_Front_And_Back': 0.05,
  'Isometric_Neck_Exercise_-_Sides': 0.05,
  Knee_Across_The_Body: 0,
  Knee_Circles: 0,
  Kneeling_Forearm_Stretch: 0,
  Kneeling_Hip_Flexor: 0,
  'Leg-Up_Hamstring_Stretch': 0,
  Lower_Back_Curl: 0.15,
  Looking_At_Ceiling: 0,
  Lying_Crossover: 0,
  Lying_Glute: 0,
  Lying_Prone_Quadriceps: 0,
  Middle_Back_Stretch: 0,
  On_Your_Side_Quad_Stretch: 0,
  One_Arm_Against_Wall: 0,
  One_Half_Locust: 0,
  One_Knee_To_Chest: 0,
  Overhead_Stretch: 0,
  Overhead_Triceps: 0,
  Rear_Leg_Raises: 0,
  Runners_Stretch: 0,
  Seated_Biceps: 0,
  Seated_Calf_Stretch: 0,
  Seated_Floor_Hamstring_Stretch: 0,
  Seated_Front_Deltoid: 0,
  Seated_Glute: 0,
  Seated_Hamstring: 0,
  Seated_Overhead_Stretch: 0,
  Shoulder_Circles: 0,
  Shoulder_Raise: 0,
  Shoulder_Stretch: 0,
  'Side-Lying_Floor_Stretch': 0,
  Side_Leg_Raises: 0,
  Side_Lying_Groin_Stretch: 0,
  Side_Neck_Stretch: 0,
  Side_Wrist_Pull: 0,
  Spinal_Stretch: 0,
  Standing_Gastrocnemius_Calf_Stretch: 0,
  Standing_Hip_Circles: 0,
  Standing_Hip_Flexors: 0,
  Standing_Lateral_Stretch: 0,
  Standing_Pelvic_Tilt: 0,
  Standing_Soleus_And_Achilles_Stretch: 0,
  Standing_Toe_Touches: 0,
  Superman: 0.25,
  The_Straddle: 0,
  Trail_Running_Walking: 0,
  Tricep_Side_Stretch: 0,
  Triceps_Stretch: 0,
  'Upper_Back-Leg_Grab': 0,
  Upper_Back_Stretch: 0,
  Upward_Stretch: 0,
  Wrist_Circles: 0,
}

export function isBodyweightExercise(exercise: Pick<Exercise, 'equipment'> | undefined): boolean {
  return exercise?.equipment === 'body only' || exercise?.equipment == null
}

export function bodyweightLoadFractionFor(
  exerciseId: string,
  fallback = DEFAULT_BODYWEIGHT_LOAD_FRACTION,
  explicitFraction?: number | null,
): number {
  const explicit = explicitFraction ?? BODYWEIGHT_LOAD_FRACTIONS[exerciseId]
  const value = explicit ?? fallback
  if (!Number.isFinite(value)) return fallback
  return Math.max(0, Math.min(MAX_BODYWEIGHT_LOAD_FRACTION, value))
}

export function bodyweightWorkingLoadKg(
  exerciseId: string,
  bodyweightKg: number,
  addedWeightKg: number | null | undefined,
  multiplier: number,
  fallbackFraction = DEFAULT_BODYWEIGHT_LOAD_FRACTION,
  explicitFraction?: number | null,
): number {
  if (bodyweightKg <= 0) return 0
  const fraction = bodyweightLoadFractionFor(exerciseId, fallbackFraction, explicitFraction)
  const added = addedWeightKg != null && addedWeightKg > 0 ? addedWeightKg * (multiplier || 1) : 0
  return bodyweightKg * fraction + added
}
