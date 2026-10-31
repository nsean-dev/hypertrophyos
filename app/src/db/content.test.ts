import { afterEach, describe, expect, it, vi } from 'vitest'
import bundledInstructions from '../../public/exercise-instructions.json'
import {
  EQUIPMENT,
  EXERCISES,
  findExerciseByName,
  getExercise,
  hydrateCustomExercises,
  imageUrl,
  normalizeSearchText,
} from './content'
import rawExercises from '../data/exercises.json'
import {
  FORCE_BACKFILL,
  FORCE_NO_LINK_REVIEW,
  MECHANIC_BACKFILL,
  MECHANIC_NO_LINK_REVIEW,
  SECONDARY_MUSCLE_BACKFILL,
  SECONDARY_MUSCLE_NO_LINK_REVIEW,
} from './contentBackfill'
import { buildCustomExerciseRecord } from '../lib/customExercise'

describe('content / exercise matching', () => {
  it('loads the full dataset with normalized muscle links', () => {
    expect(EXERCISES.length).toBe(875)
    const bench = getExercise('Barbell_Bench_Press_-_Medium_Grip')
    expect(bench?.muscles.find((m) => m.role === 'primary')?.weight).toBe(1)
    expect(bench?.muscles.some((m) => m.role === 'secondary' && m.weight === 0.5)).toBe(true)
  })

  it('resolves source image paths to same-origin bundled assets', () => {
    expect(imageUrl('3_4_Sit-Up/0.jpg')).toBe('/exercise-images/3_4_Sit-Up/0.jpg')
  })

  it('keeps remote-looking image paths inside the bundled URL boundary', () => {
    expect(imageUrl('https://cdn.jsdelivr.net/exercises/3_4_Sit-Up/0.jpg')).toBe(
      '/exercise-images/https%3A//cdn.jsdelivr.net/exercises/3_4_Sit-Up/0.jpg',
    )
  })

  it('keeps unsafe image path segments inside the bundled asset boundary', () => {
    expect(imageUrl('../outside.jpg')).toBe('/exercise-images/%2E%2E/outside.jpg')
    expect(imageUrl('nested/./photo?x=1#fragment')).toBe(
      '/exercise-images/nested/%2E/photo%3Fx%3D1%23fragment',
    )
  })

  it('loads app-authored modern exercise entries with source metadata', () => {
    const deadHang = findExerciseByName('Dead Hang')
    expect(deadHang).toMatchObject({
      id: 'Dead_Hang',
      source: 'hypertrophyos',
      equipment: 'other',
      category: 'strength',
    })
    expect(deadHang?.muscles.some((m) => m.role === 'primary' && m.weight === 1)).toBe(true)

    const combo = findExerciseByName('Biceps Curl To Shoulder Press')
    expect(combo).toMatchObject({
      id: 'Biceps_Curl_To_Shoulder_Press',
      source: 'hypertrophyos',
      equipment: 'dumbbell',
      mechanic: 'compound',
    })
    expect(combo?.muscles.filter((m) => m.role === 'primary')).toHaveLength(2)
  })

  it('backfills equipment for every normalized exercise', () => {
    expect(EXERCISES.filter((e) => e.equipment == null).map((e) => e.id)).toEqual([])
    expect(getExercise('Decline_Push-Up')?.equipment).toBe('body only')
    expect(getExercise('Inverted_Row')?.equipment).toBe('body only')
    expect(getExercise('Trail_Running_Walking')?.equipment).toBe('body only')
  })

  it('applies only conservative app-authored content fallbacks', () => {
    expect(getExercise('Band_Assisted_Pull-Up')?.force).toBe('pull')
    expect(getExercise('Balance_Board')?.force).toBe('static')
    expect(getExercise('Internal_Rotation_with_Band')?.force).toBe('pull')
    expect(getExercise('Push-Up_Wide')?.force).toBe('push')
    expect(getExercise('Lying_Prone_Quadriceps')?.force).toBe('static')
    expect(getExercise('Double_Kettlebell_Windmill')?.mechanic).toBe('compound')
    expect(getExercise('Carioca_Quick_Step')?.mechanic).toBe('compound')
    expect(getExercise('Kneeling_Arm_Drill')?.mechanic).toBe('compound')
    expect(getExercise('Single-Cone_Sprint_Drill')?.mechanic).toBe('compound')
    expect(getExercise('Reverse_Hyperextension')?.mechanic).toBe('compound')

    expect(getExercise('Iron_Cross')?.instructions.length).toBeGreaterThan(0)
    expect(getExercise('One-Arm_Kettlebell_Swings')?.instructions.length).toBeGreaterThan(0)
    expect(getExercise('Push_Press')?.instructions.length).toBeGreaterThan(0)
    expect(getExercise('Side_Bridge')?.instructions.length).toBeGreaterThan(0)
    expect(getExercise('Side_Jackknife')?.instructions.length).toBeGreaterThan(0)
    /*
     * Completeness is still guaranteed, but it now lives in two places rather than one: the five
     * source rows that ship without steps are covered eagerly by INSTRUCTION_BACKFILL (asserted
     * above), and every other exercise is covered by the on-demand dataset that
     * `scripts/split-exercise-instructions.mjs` generates. Asserting against the dataset keeps the
     * original promise - no exercise can reach a user with nothing to read - while allowing the
     * 571 KB of instruction text to stay off the cold-start path.
     */
    const uncovered = EXERCISES.filter(
      (exercise) =>
        exercise.instructions.length === 0 &&
        !(bundledInstructions as Record<string, string[]>)[exercise.id]?.length,
    )
    expect(uncovered).toEqual([])
  })

  it('preserves null for source values that do not have a single safe classification', () => {
    expect(getExercise('Bicycling')?.force).toBeNull()
    expect(getExercise('Bicycling')?.mechanic).toBeNull()
    expect(getExercise('Side_Bridge')?.mechanic).toBeNull()
  })

  it('records every remaining force and mechanic gap as a reviewed null outcome', () => {
    const sourceById = new Map(
      (
        rawExercises as Array<{
          id: string
          force: string | null
          mechanic: string | null
        }>
      ).map((exercise) => [exercise.id, exercise]),
    )
    const forceNoLinkIds = [...FORCE_NO_LINK_REVIEW]
    const mechanicNoLinkIds = [...MECHANIC_NO_LINK_REVIEW]
    const sourceMissingForceIds = (rawExercises as Array<{ id: string; force: string | null }>)
      .filter((exercise) => exercise.force == null)
      .map((exercise) => exercise.id)
    const sourceMissingMechanicIds = (
      rawExercises as Array<{ id: string; mechanic: string | null }>
    )
      .filter((exercise) => exercise.mechanic == null)
      .map((exercise) => exercise.id)

    expect(forceNoLinkIds).toHaveLength(22)
    expect(new Set(forceNoLinkIds).size).toBe(forceNoLinkIds.length)
    expect(forceNoLinkIds.filter((id) => Object.hasOwn(FORCE_BACKFILL, id))).toEqual([])
    expect(forceNoLinkIds.filter((id) => !sourceById.has(id))).toEqual([])
    expect(forceNoLinkIds.filter((id) => sourceById.get(id)?.force !== null)).toEqual([])
    expect(forceNoLinkIds.filter((id) => getExercise(id)?.force !== null)).toEqual([])
    expect(
      [...new Set([...Object.keys(FORCE_BACKFILL), ...forceNoLinkIds])].sort(),
    ).toEqual(sourceMissingForceIds.sort())

    expect(mechanicNoLinkIds).toHaveLength(81)
    expect(new Set(mechanicNoLinkIds).size).toBe(mechanicNoLinkIds.length)
    expect(mechanicNoLinkIds.filter((id) => Object.hasOwn(MECHANIC_BACKFILL, id))).toEqual([])
    expect(mechanicNoLinkIds.filter((id) => !sourceById.has(id))).toEqual([])
    expect(mechanicNoLinkIds.filter((id) => sourceById.get(id)?.mechanic !== null)).toEqual([])
    expect(mechanicNoLinkIds.filter((id) => getExercise(id)?.mechanic !== null)).toEqual([])
    expect(
      [...new Set([...Object.keys(MECHANIC_BACKFILL), ...mechanicNoLinkIds])].sort(),
    ).toEqual(sourceMissingMechanicIds.sort())
  })

  it('adds only reviewed secondary-muscle enrichments', () => {
    expect(getExercise('Decline_Dumbbell_Flyes')?.muscles).toContainEqual({
      muscleGroupId: 2,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Butterfly')?.muscles).toContainEqual({
      muscleGroupId: 2,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Dumbbell_Flyes')?.muscles).toContainEqual({
      muscleGroupId: 2,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Flat_Bench_Cable_Flyes')?.muscles).toContainEqual({
      muscleGroupId: 2,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('One-Arm_Flat_Bench_Dumbbell_Flye')?.muscles).toContainEqual({
      muscleGroupId: 2,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Single-Arm_Cable_Crossover')?.muscles).toContainEqual({
      muscleGroupId: 2,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Cable_Iron_Cross')?.muscles).toContainEqual({
      muscleGroupId: 2,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('High_Cable_Curls')?.muscles).toContainEqual({
      muscleGroupId: 8,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Cable_Hammer_Curls_-_Rope_Attachment')?.muscles).toContainEqual({
      muscleGroupId: 8,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Hammer_Curls')?.muscles).toContainEqual({
      muscleGroupId: 8,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Incline_Hammer_Curls')?.muscles).toContainEqual({
      muscleGroupId: 8,
      role: 'secondary',
      weight: 0.5,
    })
    const bicepsCurlVariants = [
      'Barbell_Curls_Lying_Against_An_Incline',
      'Dumbbell_Prone_Incline_Curl',
      'EZ-Bar_Curl',
      'Flexor_Incline_Dumbbell_Curls',
      'Incline_Dumbbell_Curl',
      'Incline_Inner_Biceps_Curl',
      'Lying_Cable_Curl',
      'Lying_Close-Grip_Bar_Curl_On_High_Pulley',
      'Lying_High_Bench_Barbell_Curl',
      'Lying_Supine_Dumbbell_Curl',
      'Machine_Bicep_Curl',
      'Machine_Preacher_Curls',
      'One_Arm_Dumbbell_Preacher_Curl',
      'Overhead_Cable_Curl',
      'Preacher_Curl',
      'Seated_Close-Grip_Concentration_Barbell_Curl',
      'Seated_Dumbbell_Curl',
      'Seated_Dumbbell_Inner_Biceps_Curl',
      'Spider_Curl',
      'Standing_Biceps_Cable_Curl',
      'Standing_Inner-Biceps_Curl',
      'Standing_One-Arm_Cable_Curl',
      'Standing_One-Arm_Dumbbell_Curl_Over_Incline_Bench',
      'Two-Arm_Dumbbell_Preacher_Curl',
      'Wide-Grip_Standing_Barbell_Curl',
    ]
    for (const id of bicepsCurlVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 8,
        role: 'secondary',
        weight: 0.5,
      })
    }
    expect(getExercise('Brachialis-SMR')?.muscles).toEqual([
      { muscleGroupId: 7, role: 'primary', weight: 1 },
    ])
    const lateralRaiseVariants = [
      'Alternating_Deltoid_Raise',
      'Lateral_Raise_-_With_Bands',
      'Lying_One-Arm_Lateral_Raise',
      'One-Arm_Incline_Lateral_Raise',
      'One-Arm_Side_Laterals',
      'Power_Partials',
      'Seated_Side_Lateral_Raise',
      'Side_Lateral_Raise',
    ]
    for (const id of lateralRaiseVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 6,
        role: 'secondary',
        weight: 0.5,
      })
    }
    const frontRaiseVariants = [
      'Front_Cable_Raise',
      'Front_Dumbbell_Raise',
      'Front_Incline_Dumbbell_Raise',
      'Front_Plate_Raise',
      'Front_Two-Dumbbell_Raise',
      'Standing_Dumbbell_Straight-Arm_Front_Delt_Raise_Above_Head',
      'Standing_Front_Barbell_Raise_Over_Head',
    ]
    for (const id of frontRaiseVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 6,
        role: 'secondary',
        weight: 0.5,
      })
    }
    const rearDeltFlyVariants = [
      'Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench',
      'Cable_Rear_Delt_Fly',
      'Dumbbell_Lying_Rear_Lateral_Raise',
      'Lying_Rear_Delt_Raise',
      'Reverse_Flyes',
      'Reverse_Flyes_With_External_Rotation',
      'Reverse_Machine_Flyes',
      'Seated_Bent-Over_Rear_Delt_Raise',
      'Sled_Reverse_Flye',
    ]
    for (const id of rearDeltFlyVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 4,
        role: 'secondary',
        weight: 0.5,
      })
    }
    expect(getExercise('One-Arm_Kettlebell_Clean_and_Jerk')?.muscles).toEqual([
      { muscleGroupId: 2, role: 'primary', weight: 1 },
      { muscleGroupId: 9, role: 'secondary', weight: 0.5 },
      { muscleGroupId: 11, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Backward_Medicine_Ball_Throw')?.muscles).toEqual([
      { muscleGroupId: 2, role: 'primary', weight: 1 },
      { muscleGroupId: 9, role: 'secondary', weight: 0.5 },
      { muscleGroupId: 11, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Overhead_Slam')?.muscles).toEqual([
      { muscleGroupId: 4, role: 'primary', weight: 1 },
      { muscleGroupId: 2, role: 'secondary', weight: 0.5 },
    ])
    const straightArmPulldownVariants = [
      'Cable_Incline_Pushdown',
      'Rope_Straight-Arm_Pulldown',
      'Straight-Arm_Pulldown',
    ]
    for (const id of straightArmPulldownVariants) {
      expect(getExercise(id)?.muscles).toEqual([
        { muscleGroupId: 4, role: 'primary', weight: 1 },
        { muscleGroupId: 2, role: 'secondary', weight: 0.5 },
      ])
    }
    const barTricepsExtensionVariants = [
      'Cable_Incline_Triceps_Extension',
      'Cable_Lying_Triceps_Extension',
      'Decline_EZ_Bar_Triceps_Extension',
      'Lying_Close-Grip_Barbell_Triceps_Extension_Behind_The_Head',
      'Lying_Close-Grip_Barbell_Triceps_Press_To_Chin',
      'Lying_Triceps_Press',
    ]
    for (const id of barTricepsExtensionVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 8,
        role: 'secondary',
        weight: 0.5,
      })
    }
    const cableTricepsExtensionVariants = [
      'Cable_One_Arm_Tricep_Extension',
      'Kneeling_Cable_Triceps_Extension',
      'Low_Cable_Triceps_Extension',
    ]
    for (const id of cableTricepsExtensionVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 8,
        role: 'secondary',
        weight: 0.5,
      })
    }
    const dumbbellTricepsExtensionVariants = [
      'Decline_Dumbbell_Triceps_Extension',
      'Dumbbell_One-Arm_Triceps_Extension',
      'Dumbbell_Tricep_Extension_-Pronated_Grip',
      'One_Arm_Pronated_Dumbbell_Triceps_Extension',
      'One_Arm_Supinated_Dumbbell_Triceps_Extension',
      'Seated_Bent-Over_One-Arm_Dumbbell_Triceps_Extension',
      'Seated_Bent-Over_Two-Arm_Dumbbell_Triceps_Extension',
      'Standing_Bent-Over_Two-Arm_Dumbbell_Triceps_Extension',
      'Standing_Dumbbell_Triceps_Extension',
    ]
    for (const id of dumbbellTricepsExtensionVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 8,
        role: 'secondary',
        weight: 0.5,
      })
    }
    const cablePushdownVariants = [
      'Reverse_Grip_Triceps_Pushdown',
      'Triceps_Pushdown',
      'Triceps_Pushdown_-_Rope_Attachment',
      'Triceps_Pushdown_-_V-Bar_Attachment',
    ]
    for (const id of cablePushdownVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 8,
        role: 'secondary',
        weight: 0.5,
      })
    }
    const cableRopeOverheadVariants = [
      'Cable_Rope_Overhead_Triceps_Extension',
      'Triceps_Overhead_Extension_with_Rope',
    ]
    for (const id of cableRopeOverheadVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 8,
        role: 'secondary',
        weight: 0.5,
      })
    }
    const directTricepsPressVariants = [
      'Band_Skull_Crusher',
      'Body_Tricep_Press',
      'Chain_Handle_Extension',
      'Machine_Triceps_Extension',
      'Seated_Triceps_Press',
      'Sled_Overhead_Triceps_Extension',
      'Speed_Band_Overhead_Triceps',
      'Standing_Towel_Triceps_Extension',
      'Tricep_Dumbbell_Kickback',
    ]
    for (const id of directTricepsPressVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 8,
        role: 'secondary',
        weight: 0.5,
      })
    }
    const loadedTrunkRotationVariants = [
      'Bosu_Ball_Cable_Crunch_With_Side_Bends',
      'Cable_Judo_Flip',
      'Cable_Russian_Twists',
      'Dumbbell_Side_Bend',
      'Kneeling_Cable_Crunch_With_Alternating_Oblique_Twists',
      'One-Arm_High-Pulley_Cable_Side_Bends',
      'Plate_Twist',
      'Seated_Barbell_Twist',
      'Weighted_Ball_Side_Bend',
    ]
    for (const id of loadedTrunkRotationVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 5,
        role: 'secondary',
        weight: 0.5,
      })
    }
    const loadedSpinalFlexionVariants = [
      'Cable_Crunch',
      'Cable_Seated_Crunch',
      'Rope_Crunch',
      'Standing_Rope_Crunch',
    ]
    for (const id of loadedSpinalFlexionVariants) {
      expect(getExercise(id)?.muscles).toEqual([
        { muscleGroupId: 14, role: 'primary', weight: 1 },
        { muscleGroupId: 5, role: 'secondary', weight: 0.5 },
      ])
    }
    const plankSupportedCoreVariants = [
      'Plank',
      'Suspended_Reverse_Crunch',
      'Butt-Ups',
      'Exercise_Ball_Pull-In',
    ]
    for (const id of plankSupportedCoreVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 2,
        role: 'secondary',
        weight: 0.5,
      })
    }
    const hangingSupportedCoreVariants = [
      'Hanging_Leg_Raise',
      'Hanging_Pike',
      'Knee_Hip_Raise_On_Parallel_Bars',
    ]
    for (const id of hangingSupportedCoreVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 2,
        role: 'secondary',
        weight: 0.5,
      })
    }
    expect(getExercise('Wind_Sprints')?.muscles).toContainEqual({
      muscleGroupId: 2,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Inchworm')?.muscles).toEqual([
      { muscleGroupId: 10, role: 'primary', weight: 1 },
      { muscleGroupId: 2, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Groiners')?.muscles).toEqual([
      { muscleGroupId: 13, role: 'primary', weight: 1 },
      { muscleGroupId: 2, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Calf_Stretch_Elbows_Against_Wall')?.muscles).toEqual([
      { muscleGroupId: 12, role: 'primary', weight: 1 },
      { muscleGroupId: 8, role: 'secondary', weight: 0.5 },
    ])
    const hipIsolationVariants = ['Cable_Hip_Adduction', 'Hip_Flexion_with_Band']
    for (const id of hipIsolationVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 13,
        role: 'secondary',
        weight: 0.5,
      })
    }
    const reverseCrunchHipFlexionVariants = [
      'Bent-Knee_Hip_Raise',
      'Cable_Reverse_Crunch',
      'Decline_Reverse_Crunch',
      'Flat_Bench_Leg_Pull-In',
      'Leg_Pull-In',
      'Reverse_Crunch',
      'Seated_Flat_Bench_Leg_Pull-In',
      'Seated_Leg_Tucks',
    ]
    for (const id of reverseCrunchHipFlexionVariants) {
      expect(getExercise(id)?.muscles).toEqual([
        { muscleGroupId: 14, role: 'primary', weight: 1 },
        { muscleGroupId: 13, role: 'secondary', weight: 0.5 },
      ])
    }
    const abdominalLegRaiseVariants = [
      'Flat_Bench_Lying_Leg_Raise',
      'Jackknife_Sit-Up',
      'Scissor_Kick',
      'Toe_Touchers',
      'Tuck_Crunch',
    ]
    for (const id of abdominalLegRaiseVariants) {
      expect(getExercise(id)?.muscles).toEqual([
        { muscleGroupId: 14, role: 'primary', weight: 1 },
        { muscleGroupId: 13, role: 'secondary', weight: 0.5 },
      ])
    }
    const gluteHipMobilityVariants = ['Ankle_On_The_Knee', 'Piriformis-SMR']
    for (const id of gluteHipMobilityVariants) {
      expect(getExercise(id)?.muscles).toEqual([
        { muscleGroupId: 11, role: 'primary', weight: 1 },
        { muscleGroupId: 13, role: 'secondary', weight: 0.5 },
      ])
    }
    expect(getExercise('3_4_Sit-Up')?.muscles).toEqual([
      { muscleGroupId: 14, role: 'primary', weight: 1 },
      { muscleGroupId: 13, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Side-Lying_Floor_Stretch')?.muscles).toEqual([
      { muscleGroupId: 4, role: 'primary', weight: 1 },
      { muscleGroupId: 14, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Looking_At_Ceiling')?.muscles).toEqual([
      { muscleGroupId: 9, role: 'primary', weight: 1 },
      { muscleGroupId: 11, role: 'secondary', weight: 0.5 },
    ])
    const hipFlexorQuadStretchVariants = [
      'Intermediate_Hip_Flexor_and_Quad_Stretch',
      'Lying_Prone_Quadriceps',
      'On-Your-Back_Quad_Stretch',
      'On_Your_Side_Quad_Stretch',
      'Standing_Hip_Flexors',
    ]
    for (const id of hipFlexorQuadStretchVariants) {
      expect(getExercise(id)?.muscles).toEqual([
        { muscleGroupId: 9, role: 'primary', weight: 1 },
        { muscleGroupId: 13, role: 'secondary', weight: 0.5 },
      ])
    }
    expect(getExercise('Janda_Sit-Up')?.muscles).toContainEqual({
      muscleGroupId: 11,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Janda_Sit-Up')?.muscles).toContainEqual({
      muscleGroupId: 10,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Dead_Bug')?.muscles).toContainEqual({
      muscleGroupId: 11,
      role: 'secondary',
      weight: 0.5,
    })
    const pelvicLiftCoreVariants = ['Bottoms_Up', 'Cocoons']
    for (const id of pelvicLiftCoreVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 11,
        role: 'secondary',
        weight: 0.5,
      })
    }
    expect(getExercise('Lower_Back_Curl')?.muscles).toContainEqual({
      muscleGroupId: 5,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Pelvic_Tilt_Into_Bridge')?.muscles).toEqual([
      { muscleGroupId: 5, role: 'primary', weight: 1 },
      { muscleGroupId: 11, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Rear_Leg_Raises')?.muscles).toEqual([
      { muscleGroupId: 9, role: 'primary', weight: 1 },
      { muscleGroupId: 11, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Standing_Hamstring_and_Calf_Stretch')?.muscles).toEqual([
      { muscleGroupId: 10, role: 'primary', weight: 1 },
      { muscleGroupId: 12, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Hamstring_Stretch')?.muscles).toEqual([
      { muscleGroupId: 10, role: 'primary', weight: 1 },
      { muscleGroupId: 12, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Intermediate_Groin_Stretch')?.muscles).toEqual([
      { muscleGroupId: 10, role: 'primary', weight: 1 },
      { muscleGroupId: 13, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Groin_and_Back_Stretch')?.muscles).toEqual([
      { muscleGroupId: 13, role: 'primary', weight: 1 },
      { muscleGroupId: 5, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Dynamic_Back_Stretch')?.muscles).toEqual([
      { muscleGroupId: 4, role: 'primary', weight: 1 },
      { muscleGroupId: 2, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Front_Leg_Raises')?.muscles).toEqual([
      { muscleGroupId: 10, role: 'primary', weight: 1 },
      { muscleGroupId: 13, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Quad_Stretch')?.muscles).toEqual([
      { muscleGroupId: 9, role: 'primary', weight: 1 },
      { muscleGroupId: 11, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Smith_Machine_Hip_Raise')?.muscles).toEqual([
      { muscleGroupId: 14, role: 'primary', weight: 1 },
      { muscleGroupId: 13, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Monster_Walk')?.muscles).toContainEqual({
      muscleGroupId: 11,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Side_Leg_Raises')?.muscles).toEqual([
      { muscleGroupId: 13, role: 'primary', weight: 1 },
      { muscleGroupId: 11, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('IT_Band_and_Glute_Stretch')?.muscles).toEqual([
      { muscleGroupId: 13, role: 'primary', weight: 1 },
      { muscleGroupId: 11, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Side_Jackknife')?.muscles).toContainEqual({
      muscleGroupId: 2,
      role: 'secondary',
      weight: 0.5,
    })
    const shrugVariants = [
      'Barbell_Shrug',
      'Cable_Shrugs',
      'Calf-Machine_Shoulder_Shrug',
      'Dumbbell_Shrug',
    ]
    for (const id of shrugVariants) {
      expect(getExercise(id)?.muscles).toContainEqual({
        muscleGroupId: 4,
        role: 'secondary',
        weight: 0.5,
      })
    }
    expect(getExercise('Middle_Back_Shrug')?.muscles).toContainEqual({
      muscleGroupId: 6,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Lying_Leg_Curls')?.muscles).toContainEqual({
      muscleGroupId: 12,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Prone_Manual_Hamstring')?.muscles).toContainEqual({
      muscleGroupId: 12,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Seated_Band_Hamstring_Curl')?.muscles).toContainEqual({
      muscleGroupId: 12,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Seated_Leg_Curl')?.muscles).toContainEqual({
      muscleGroupId: 12,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Standing_Leg_Curl')?.muscles).toContainEqual({
      muscleGroupId: 12,
      role: 'secondary',
      weight: 0.5,
    })
    expect(getExercise('Cable_Russian_Twists')?.muscles).toEqual([
      { muscleGroupId: 14, role: 'primary', weight: 1 },
      { muscleGroupId: 5, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Torso_Rotation')?.muscles).toEqual([
      { muscleGroupId: 14, role: 'primary', weight: 1 },
      { muscleGroupId: 5, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Seated_Overhead_Stretch')?.muscles).toEqual([
      { muscleGroupId: 14, role: 'primary', weight: 1 },
      { muscleGroupId: 5, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Standing_Lateral_Stretch')?.muscles).toEqual([
      { muscleGroupId: 14, role: 'primary', weight: 1 },
      { muscleGroupId: 5, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Air_Bike')?.muscles).toEqual([
      { muscleGroupId: 14, role: 'primary', weight: 1 },
      { muscleGroupId: 5, role: 'secondary', weight: 0.5 },
      { muscleGroupId: 13, role: 'secondary', weight: 0.5 },
    ])
    for (const id of [
      'Alternate_Heel_Touchers',
      'Cross-Body_Crunch',
      'Decline_Oblique_Crunch',
      'Elbow_to_Knee',
      'Oblique_Crunches',
      'Oblique_Crunches_-_On_The_Floor',
    ]) {
      expect(getExercise(id)?.muscles).toEqual([
        { muscleGroupId: 14, role: 'primary', weight: 1 },
        { muscleGroupId: 5, role: 'secondary', weight: 0.5 },
      ])
    }
    for (const id of [
      'Ab_Crunch_Machine',
      'Crunch_-_Hands_Overhead',
      'Crunch_-_Legs_On_Exercise_Ball',
      'Crunches',
      'Decline_Crunch',
      'Exercise_Ball_Crunch',
      'Frog_Sit-Ups',
      'Sit-Up',
      'Weighted_Crunches',
      'Weighted_Sit-Ups_-_With_Bands',
    ]) {
      expect(getExercise(id)?.muscles).toEqual([
        { muscleGroupId: 14, role: 'primary', weight: 1 },
        { muscleGroupId: 5, role: 'secondary', weight: 0.5 },
      ])
    }
    expect(getExercise('Leg-Up_Hamstring_Stretch')?.muscles).toEqual([
      { muscleGroupId: 10, role: 'primary', weight: 1 },
      { muscleGroupId: 12, role: 'secondary', weight: 0.5 },
    ])
    expect(getExercise('Standing_Elevated_Quad_Stretch')?.muscles).toEqual([
      { muscleGroupId: 9, role: 'primary', weight: 1 },
      { muscleGroupId: 11, role: 'secondary', weight: 0.5 },
    ])
  })

  it('keeps reviewed secondary backfills limited to source rows without secondaries', () => {
    const sourceById = new Map(
      (rawExercises as Array<{ id: string; secondaryMuscles?: string[] }>).map((exercise) => [
        exercise.id,
        exercise,
      ]),
    )
    const sourceOverlaps = Object.keys(SECONDARY_MUSCLE_BACKFILL).filter(
      (id) => (sourceById.get(id)?.secondaryMuscles?.length ?? 0) > 0,
    )

    expect(sourceOverlaps).toEqual([])
    expect(Object.keys(SECONDARY_MUSCLE_BACKFILL)).toHaveLength(199)
  })

  it('records every remaining source row as a reviewed no-link outcome', () => {
    const sourceById = new Map(
      (rawExercises as Array<{ id: string; secondaryMuscles?: string[] }>).map((exercise) => [
        exercise.id,
        exercise,
      ]),
    )
    const positiveIds = new Set(Object.keys(SECONDARY_MUSCLE_BACKFILL))
    const noLinkIds = [...SECONDARY_MUSCLE_NO_LINK_REVIEW]

    expect(noLinkIds).toHaveLength(73)
    expect(new Set(noLinkIds).size).toBe(noLinkIds.length)
    expect(noLinkIds.filter((id) => positiveIds.has(id))).toEqual([])
    expect(noLinkIds.filter((id) => !sourceById.has(id))).toEqual([])
    expect(
      noLinkIds.filter((id) => (sourceById.get(id)?.secondaryMuscles?.length ?? 0) > 0),
    ).toEqual([])
    expect(noLinkIds.filter((id) => getExercise(id) == null)).toEqual([])
    expect(
      noLinkIds.filter((id) => getExercise(id)?.muscles.some((muscle) => muscle.role === 'secondary')),
    ).toEqual([])
  })

  it('matches exact dataset names', () => {
    expect(findExerciseByName('Barbell Bench Press - Medium Grip')?.id).toBe(
      'Barbell_Bench_Press_-_Medium_Grip',
    )
  })

  it('matches via the curated import alias map', () => {
    expect(findExerciseByName('Lat Pulldown')?.id).toBe('Wide-Grip_Lat_Pulldown')
    expect(findExerciseByName('Bench Press (Barbell)')?.id).toBe('Barbell_Bench_Press_-_Medium_Grip')
    expect(findExerciseByName('Dumbbell Incline Bench Press')?.id).toBe('Incline_Dumbbell_Press')
    expect(findExerciseByName('Pull Up')?.id).toBe('Pullups')
    expect(findExerciseByName('Bayesian Curl')?.id).toBe('Standing_Biceps_Cable_Curl')
    expect(findExerciseByName('Behind the Back Cable Bicep Curl')?.id).toBe(
      'Standing_Biceps_Cable_Curl',
    )
    expect(findExerciseByName('Reverse Pec Deck')?.id).toBe('Reverse_Machine_Flyes')
    expect(findExerciseByName('Dumbbell Goblet Squat')?.id).toBe('Goblet_Squat')
    expect(findExerciseByName('Cable Shoulder External Rotation')?.id).toBe(
      'External_Rotation_with_Cable',
    )
    expect(findExerciseByName('Reverse Grip Pull Down')?.id).toBe('Underhand_Cable_Pulldowns')
  })

  it('matches via normalized token-set (plural / word order)', () => {
    // "Leg Extension" -> dataset "Leg Extensions"
    expect(findExerciseByName('Leg Extension')?.id).toBe('Leg_Extensions')
  })

  it('normalizes whitespace and punctuation around canonical names', () => {
    expect(findExerciseByName('  Barbell   Bench/Press -- Medium   Grip!!  ')?.id).toBe(
      'Barbell_Bench_Press_-_Medium_Grip',
    )
  })

  it('returns undefined for genuinely unknown exercises', () => {
    expect(findExerciseByName('Underwater Basket Weaving')).toBeUndefined()
  })
})

describe('custom exercise content hydration', () => {
  const bundledCount = EXERCISES.length
  const bundledEquipment = [...EQUIPMENT]

  afterEach(() => {
    hydrateCustomExercises([])
  })

  it('merges local custom rows into synchronous lookup and equipment indexes', () => {
    const custom = buildCustomExerciseRecord(
      {
        name: 'Landmine Press',
        aliases: ['Landmine Press Alt', 'Press From a Landmine'],
        force: 'push',
        level: 'intermediate',
        mechanic: 'compound',
        equipment: 'landmine',
        primaryMuscleGroupId: 2,
        secondaryMuscleGroupIds: [1, 3],
      },
      'custom_landmine_press',
    )

    hydrateCustomExercises([custom])

    expect(EXERCISES).toHaveLength(bundledCount + 1)
    expect(getExercise(custom.id)).toEqual(custom)
    expect(findExerciseByName('Landmine Press')).toEqual(custom)
    expect(findExerciseByName('landmine press alt')).toEqual(custom)
    expect(findExerciseByName('a press from landmine')).toEqual(custom)
    expect(EQUIPMENT).toContain('landmine')
  })

  it('restores the bundled content view when local rows are cleared', () => {
    const custom = buildCustomExerciseRecord(
      {
        name: 'Temporary Lift',
        aliases: ['Temporary Lift Alias'],
        level: 'beginner',
        mechanic: 'isolation',
        primaryMuscleGroupId: 1,
      },
      'custom_temporary_lift',
    )
    hydrateCustomExercises([custom])
    hydrateCustomExercises([])

    expect(EXERCISES).toHaveLength(bundledCount)
    expect(getExercise(custom.id)).toBeUndefined()
    expect(findExerciseByName('Temporary Lift')).toBeUndefined()
    expect(findExerciseByName('Temporary Lift Alias')).toBeUndefined()
    expect(findExerciseByName('Barbell Bench Press - Medium Grip')?.id).toBe(
      'Barbell_Bench_Press_-_Medium_Grip',
    )
    expect(EQUIPMENT).toEqual(bundledEquipment)
  })
})

describe('content normalization edge cases', () => {
  afterEach(() => {
    vi.doUnmock('../data/exercisesLean.json')
    vi.resetModules()
  })

  it('normalizes unusual source shapes through public content lookups', async () => {
    const rawRows = [
      {
        id: 'unknown-level',
        name: 'Unknown Level',
        force: null,
        level: 'advanced',
        mechanic: null,
        equipment: 'barbell',
        category: 'strength',
        primaryMuscles: ['chest'],
        secondaryMuscles: [],
        images: [],
      },
      {
        id: 'empty-instructions',
        name: 'Empty Instructions',
        force: null,
        level: 'beginner',
        mechanic: null,
        equipment: 'barbell',
        category: 'strength',
        primaryMuscles: ['chest'],
        secondaryMuscles: [],
        instructions: [],
        images: [],
      },
      {
        id: 'absent-instructions',
        name: 'Absent Instructions',
        force: null,
        level: 'beginner',
        mechanic: null,
        equipment: 'barbell',
        category: 'strength',
        primaryMuscles: ['chest'],
        secondaryMuscles: [],
        images: [],
      },
      {
        id: 'inline-instructions',
        name: 'Inline Instructions',
        force: null,
        level: 'beginner',
        mechanic: null,
        equipment: 'barbell',
        category: 'strength',
        primaryMuscles: ['chest'],
        secondaryMuscles: [],
        instructions: ['Keep this step'],
        images: [],
      },
      {
        id: 'Adductor_Groin',
        name: 'Backfilled Equipment',
        force: 'static',
        level: 'intermediate',
        mechanic: null,
        equipment: null,
        category: 'stretching',
        primaryMuscles: ['adductors'],
        secondaryMuscles: [],
      },
      {
        id: 'no-equipment',
        name: 'No Equipment',
        force: null,
        level: 'beginner',
        mechanic: null,
        equipment: null,
        category: 'strength',
        primaryMuscles: ['chest'],
        secondaryMuscles: [],
        images: [],
      },
    ]

    vi.resetModules()
    vi.doMock('../data/exercisesLean.json', () => ({ default: rawRows }))
    const content = await import('./content')

    expect(content.getExercise('unknown-level')?.level).toBe('beginner')
    expect(content.getExercise('empty-instructions')?.instructions).toEqual([])
    expect(content.getExercise('absent-instructions')?.instructions).toEqual([])
    expect(content.getExercise('inline-instructions')?.instructions).toEqual(['Keep this step'])
    expect(content.getExercise('Adductor_Groin')).toMatchObject({
      equipment: 'body only',
      images: [],
    })
    expect(content.getExercise('no-equipment')?.equipment).toBeNull()

    let resolveFetch!: (response: Response | PromiseLike<Response>) => void
    const fetchStub = vi.fn(() => new Promise<Response>((resolve) => {
      resolveFetch = resolve
    }))
    const firstLoad = content.loadBundledInstructions(fetchStub)
    const secondLoad = content.loadBundledInstructions(fetchStub)

    expect(secondLoad).toBe(firstLoad)
    expect(fetchStub).toHaveBeenCalledTimes(1)

    resolveFetch({
      ok: true,
      json: async () => ({}),
    } as Response)
    await firstLoad
    expect(content.bundledInstructionsLoaded()).toBe(true)
  })
})

/*
 * Measured in the running app against the real catalog: `Close-Grip` returned 15 exercises while
 * `close grip` - the way a person actually types it - returned none, and `bench-press` and
 * `bench   press` both returned none against 21 real matches. Library search lowercased and
 * trimmed but never equalized the separators between the query and the stored name.
 *
 * This normalizer is deliberately NOT `normalizeExerciseName`: that one sorts its tokens, which
 * makes a multi-word query impossible to match as a contiguous phrase.
 */
describe('normalizeSearchText', () => {
  it('equalizes the separators a user might type', () => {
    expect(normalizeSearchText('Close-Grip')).toBe('close grip')
    expect(normalizeSearchText('close grip')).toBe('close grip')
    expect(normalizeSearchText('  bench   press  ')).toBe('bench press')
    expect(normalizeSearchText('bench-press')).toBe('bench press')
    expect(normalizeSearchText('BENCH PRESS')).toBe('bench press')
  })

  it('lets a hyphenated catalog name be found by a spaced query and vice versa', () => {
    const stored = normalizeSearchText('Close-Grip Barbell Bench Press')
    expect(stored.includes(normalizeSearchText('close grip'))).toBe(true)
    expect(stored.includes(normalizeSearchText('Close-Grip'))).toBe(true)
    expect(stored.includes(normalizeSearchText('bench press'))).toBe(true)
  })

  it('preserves word order so a phrase query stays a phrase', () => {
    // The sorting normalizer would make this pass for any word order; substring search must not.
    const stored = normalizeSearchText('Barbell Bench Press - Medium Grip')
    expect(stored.includes('bench press')).toBe(true)
    expect(stored.includes('press bench')).toBe(false)
  })

  it('folds Latin diacritics without erasing non-Latin exercise names', () => {
    expect(normalizeSearchText('Élévation-Latérale')).toBe('elevation laterale')
    expect(normalizeSearchText('上半身 ストレッチ')).toBe('上半身 ストレッチ')
  })

  it('normalizes punctuation-only text to an empty query', () => {
    expect(normalizeSearchText('---')).toBe('')
  })

  it('does not match unrelated queries', () => {
    expect(normalizeSearchText('Close-Grip Barbell Bench Press').includes(normalizeSearchText('qqzzxx'))).toBe(false)
  })
})
