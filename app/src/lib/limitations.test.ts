import { describe, expect, it } from 'vitest'
import bundledInstructions from '../../public/exercise-instructions.json'
import { EXERCISES } from '../db/content'
import type { Exercise } from '../types'
import {
  exerciseMatchesAnyLimitation,
  exerciseMatchesLimitation,
  limitationLabel,
  LIMITATION_OPTIONS,
  normalizeLimitationTags,
} from './limitations'
import { exerciseMatchesLimitationText, LIMITATION_TAGS } from './limitationMatcher.mjs'

function exercise(
  name: string,
  category = 'strength',
  instructions: string[] = [],
  metadata: Pick<Exercise, 'equipment' | 'muscles'> = { equipment: 'barbell', muscles: [] },
): Exercise {
  return {
    id: name.toLowerCase().replaceAll(' ', '-'),
    name,
    force: null,
    level: 'beginner',
    mechanic: 'compound',
    equipment: metadata.equipment,
    category,
    instructions,
    images: [],
    muscles: metadata.muscles,
    isCustom: false,
    source: 'test',
  }
}

const ALL_LIMITATION_TAGS = LIMITATION_TAGS

describe('movement limitations', () => {
  it('normalizes known tags, removes duplicates, and keeps the documented order', () => {
    expect(LIMITATION_OPTIONS.map((option) => option.value)).toEqual(ALL_LIMITATION_TAGS)
    expect(
      normalizeLimitationTags([
        'avoid_hip_hinge',
        'unknown',
        'avoid_overhead',
        'avoid_hip_hinge',
        3,
      ]),
    ).toEqual(['avoid_overhead', 'avoid_hip_hinge'])
    expect(normalizeLimitationTags(null)).toEqual([])
  })

  it.each([
    ['overhead work', 'Overhead Barbell Press', 'avoid_overhead'],
    ['horizontal pressing', 'Barbell Bench Press', 'avoid_horizontal_press'],
    ['knee-dominant work', 'Goblet Squat', 'avoid_knee_dominant'],
    ['hip hinging', 'Romanian Deadlift', 'avoid_hip_hinge'],
    ['spinal flexion / rotation', 'Cable Russian Twist', 'avoid_spinal_flexion_rotation'],
    ['high impact', 'Box Jump', 'avoid_impact'],
  ] as const)('returns true for the %s family when its marker is explicit in the name', (family, name, tag) => {
    expect(exerciseMatchesLimitation(exercise(name), tag), `expected ${family} to match`).toBe(true)
  })

  it.each([
    ['overhead work', 'Seated Lateral Raise', 'avoid_overhead'],
    ['horizontal pressing', 'Chest-Supported Row', 'avoid_horizontal_press'],
    ['knee-dominant work', 'Seated Leg Curl', 'avoid_knee_dominant'],
    ['hip hinging', 'Hip Abduction Machine', 'avoid_hip_hinge'],
    ['spinal flexion / rotation', 'Pallof Press', 'avoid_spinal_flexion_rotation'],
    ['high impact', 'Standing Calf Raise', 'avoid_impact'],
  ] as const)('returns false for the %s family when no explicit marker is present', (family, name, tag) => {
    expect(exerciseMatchesLimitation(exercise(name), tag), `expected ${family} not to match`).toBe(false)
  })

  it('returns true for high impact when the category is plyometrics without a text marker', () => {
    const row = exercise('Medicine Ball Throw', 'Plyometrics', ['Throw the ball forward.'])
    expect(exerciseMatchesLimitation(row, 'avoid_impact')).toBe(true)
  })

  it('returns false for every family when only generic equipment and muscle metadata suggest a body area', () => {
    const row = exercise('General Strength Movement', 'strength', ['Move with control.'], {
      equipment: 'dumbbell',
      muscles: [
        { muscleGroupId: 1, role: 'primary', weight: 1 },
        { muscleGroupId: 2, role: 'secondary', weight: 0.5 },
      ],
    })
    expect(exerciseMatchesAnyLimitation(row, ALL_LIMITATION_TAGS)).toBe(false)
  })

  it('returns true for any-tag when one selected family has an explicit marker', () => {
    expect(exerciseMatchesAnyLimitation(exercise('Box Jump'), [
      'avoid_overhead',
      'avoid_impact',
    ])).toBe(true)
  })

  it('returns false for any-tag when no selected family has an explicit marker', () => {
    expect(exerciseMatchesAnyLimitation(exercise('Seated Cable Row'), [
      'avoid_overhead',
      'avoid_horizontal_press',
    ])).toBe(false)
  })

  it('exposes stable user-facing labels', () => {
    expect(limitationLabel('avoid_spinal_flexion_rotation')).toBe('Spinal flexion / rotation')
  })
})

/*
 * Every instruction string below is copied verbatim from the shipped catalog, and every one of them
 * blocked the exercise it belongs to before the non-movement-prose strip existed. The test names
 * quote the sentence rather than the rule, because the sentence is the evidence.
 */
describe('limitations: prose that is not the movement', () => {
  it('does not treat the cardio console "select a program to run" as running', () => {
    const treadmill = exercise('Walking, Treadmill', 'cardio', [
      'Most treadmills have a manual setting, or you can select a program to run.',
      'Typically, you can enter your age and weight to estimate the amount of calories burned.',
    ])
    expect(exerciseMatchesLimitation(treadmill, 'avoid_impact')).toBe(false)
  })

  it('does not treat "less impact than running outside" as high impact', () => {
    const stairmaster = exercise('Stairmaster', 'cardio', [
      'These machines offer convenience, cardiovascular benefits, and usually have less impact than running outside.',
    ])
    expect(exerciseMatchesLimitation(stairmaster, 'avoid_impact')).toBe(false)
  })

  it('does not treat "Run a band around a post" as running', () => {
    const backFlyes = exercise('Back Flyes - With Bands', 'strength', [
      'Run a band around a stationary post like that of a squat rack.',
    ])
    expect(exerciseMatchesLimitation(backFlyes, 'avoid_impact')).toBe(false)
  })

  it('does not treat the "squat rack" an exercise hangs on as a squat', () => {
    const press = exercise('Barbell Shoulder Press', 'strength', [
      'Set the barbell to just below shoulder level in a squat rack.',
    ])
    expect(exerciseMatchesLimitation(press, 'avoid_knee_dominant')).toBe(false)
  })

  it('does not treat the negative cue "do not swing the weight" as a swing', () => {
    const curl = exercise('Barbell Curls Lying Against An Incline', 'strength', [
      'Curl the weight up, and do not swing the weight or use momentum.',
    ])
    expect(exerciseMatchesLimitation(curl, 'avoid_hip_hinge')).toBe(false)
  })

  it('does not treat an arm or leg swing as a hip hinge', () => {
    const boxJump = exercise('Front Box Jump', 'plyometrics', [
      'Swing your arms forward and up. Land on the box with both feet.',
    ])
    expect(exerciseMatchesLimitation(boxJump, 'avoid_hip_hinge')).toBe(false)
    const legRaise = exercise('Front Leg Raises', 'stretching', [
      'Swing your leg forward, keeping the leg straight.',
      'Continue with a downward swing, bringing the leg as far back as your flexibility allows.',
    ])
    expect(exerciseMatchesLimitation(legRaise, 'avoid_hip_hinge')).toBe(false)
  })

  it('still treats a kettlebell swing as a hip hinge', () => {
    const swing = exercise('Bottoms-Up Clean From The Hang Position', 'strength', [
      'Swing the kettlebell back forcefully between your legs, then drive the hips forward.',
    ])
    expect(exerciseMatchesLimitation(swing, 'avoid_hip_hinge')).toBe(true)
  })

  it('does not treat the Olympic "dip under the bar" as a parallel-bar dip', () => {
    const jerk = exercise('Double Kettlebell Jerk', 'strength', [
      'Dip your body by bending the knees, keeping your torso upright, then drive upward.',
    ])
    expect(exerciseMatchesLimitation(jerk, 'avoid_horizontal_press')).toBe(false)
    // ...but it is still overhead work, which is the tag that should catch it.
    expect(exerciseMatchesLimitation(jerk, 'avoid_overhead')).toBe(true)

    const pushPress = exercise('Push Press', 'olympic weightlifting', [
      'Dip through your knees and hips while keeping your torso upright.',
    ])
    expect(exerciseMatchesLimitation(pushPress, 'avoid_horizontal_press')).toBe(false)
    expect(exerciseMatchesLimitation(pushPress, 'avoid_overhead')).toBe(true)
  })

  it('does not treat "push up and go back" as a push-up', () => {
    const lunge = exercise('Barbell Lunge', 'strength', [
      'Using mainly the heel of your foot, push up and go back to the starting position as you exhale.',
    ])
    expect(exerciseMatchesLimitation(lunge, 'avoid_horizontal_press')).toBe(false)
  })

  it('does not treat a "push-up position" setup as a push-up', () => {
    const kickback = exercise('Glute Kickback', 'strength', [
      'Get into a kneeling push-up position but with the arms spaced at shoulder width.',
    ])
    expect(exerciseMatchesLimitation(kickback, 'avoid_horizontal_press')).toBe(false)
  })

  it('does not treat "resembles a bench press in reverse" as a bench press', () => {
    const row = exercise('Barbell Rear Delt Row', 'strength', [
      'When performed correctly, this exercise should resemble a bench press in reverse.',
    ])
    expect(exerciseMatchesLimitation(row, 'avoid_horizontal_press')).toBe(false)
  })

  it('does not treat a reverse flye as a horizontal press', () => {
    const pullApart = exercise('Band Pull Apart', 'strength', [
      'Initiate the movement by performing a reverse fly motion, moving your hands out laterally.',
    ])
    expect(exerciseMatchesLimitation(pullApart, 'avoid_horizontal_press')).toBe(false)
  })

  it('does not treat the posture cue "sit up straight" as a sit-up', () => {
    const rowing = exercise('Rowing, Stationary', 'cardio', [
      'Sit up straight on the machine and grasp the handle with both hands.',
    ])
    expect(exerciseMatchesLimitation(rowing, 'avoid_spinal_flexion_rotation')).toBe(false)
  })

  it('does not treat a small hop onto the bars as plyometrics', () => {
    const dip = exercise('Parallel Bar Dip', 'strength', [
      'Place a hand on each bar, and then take a small jump to get into the starting position.',
    ])
    expect(exerciseMatchesLimitation(dip, 'avoid_impact')).toBe(false)
  })

  it('never strips the exercise name, only its instructions', () => {
    /*
     * The name must carry NO other marker, or the test cannot fail: the first version of this used
     * "Squat Rack Pin Squat", whose trailing "Squat" kept it blocked even when the name was being
     * stripped, so it stayed green under mutation and guarded nothing. "Squat Rack Lockout" loses
     * its only marker the moment the strip is applied to the name.
     */
    const named = exercise('Squat Rack Lockout', 'strength', ['Set the pins to your depth.'])
    expect(exerciseMatchesLimitation(named, 'avoid_knee_dominant')).toBe(true)
  })
})

describe('limitations: markers the catalog names in ways the spec did not spell out', () => {
  it('blocks overhead presses whose name never says overhead', () => {
    for (const name of [
      'Arnold Dumbbell Press',
      'Kettlebell Arnold Press',
      'Anti-Gravity Press',
      'Kettlebell Seesaw Press',
      'Standing Dumbbell Press',
      'Standing Alternating Dumbbell Press',
      'Standing Palms-In Dumbbell Press',
    ]) {
      expect(exerciseMatchesLimitation(exercise(name), 'avoid_overhead')).toBe(true)
    }
  })

  it('does not catch incline or flat dumbbell pressing as overhead work', () => {
    for (const name of ['Incline Dumbbell Press', 'Dumbbell Bench Press', 'Decline Dumbbell Press']) {
      expect(exerciseMatchesLimitation(exercise(name), 'avoid_overhead')).toBe(false)
    }
  })

  it('blocks the back-extension family under the spec name and the catalog names', () => {
    for (const name of [
      'Hyperextensions (Back Extensions)',
      'Hyperextensions With No Hyperextension Bench',
      'Reverse Hyperextension',
      'Weighted Ball Hyperextension',
      'Hip Extension with Bands',
      'Superman',
    ]) {
      expect(exerciseMatchesLimitation(exercise(name), 'avoid_hip_hinge')).toBe(true)
    }
  })

  it('matches the -ing form of every impact marker', () => {
    // `\bjogs?\b` does not match "Jogging" and `\bjumps?\b` does not match "Jumping", so the
    // catalog's own "Jogging, Treadmill" and "Rope Jumping" were matched by their instructions
    // only - never by their names. This pins the name alone as sufficient.
    for (const name of ['Jogging, Treadmill', 'Rope Jumping', 'Fast Skipping', 'Bounding Run']) {
      expect(exerciseMatchesLimitation(exercise(name, 'cardio'), 'avoid_impact')).toBe(true)
    }
  })
})

/*
 * THE TEST THAT WOULD HAVE CAUGHT THIS.
 *
 * The unit tests above pin individual word senses, but the defect was only visible as an OUTCOME:
 * checking "High impact" emptied the app of low-impact cardio. This runs the real guard over the
 * real shipped catalog and asserts the user-facing result, which no amount of synthetic fixtures
 * would have surfaced.
 */
describe('limitations against the shipped catalog', () => {
  const leanCatalog = EXERCISES.filter((exercise) => !exercise.isCustom).map((exercise) => ({
    ...exercise,
    instructions: [...exercise.instructions],
  }))
  const catalog = leanCatalog.map((exercise) => ({
    ...exercise,
    instructions:
      (bundledInstructions as Record<string, string[]>)[exercise.id] ?? exercise.instructions,
  }))
  const find = (name: string): Exercise => {
    const match = catalog.find((exercise) => exercise.name === name)
    if (!match) throw new Error(`catalog fixture missing: ${name}`)
    return match
  }

  it('keeps classifications stable when on-demand instructions hydrate', () => {
    const changes: string[] = []
    for (let index = 0; index < leanCatalog.length; index += 1) {
      const lean = leanCatalog[index]
      const hydrated = catalog[index]
      for (const tag of ALL_LIMITATION_TAGS) {
        if (
          exerciseMatchesLimitation(lean, tag) !==
          exerciseMatchesLimitationText(hydrated, tag)
        ) {
          changes.push(`${hydrated.id}: ${hydrated.name} changed ${tag}`)
        }
      }
    }
    expect(changes).toEqual([])
  })

  it('leaves the low-impact cardio machines available under "High impact"', () => {
    for (const name of [
      'Walking, Treadmill',
      'Elliptical Trainer',
      'Recumbent Bike',
      'Stairmaster',
      'Step Mill',
      'Rowing, Stationary',
      'Bicycling, Stationary',
    ]) {
      expect(exerciseMatchesLimitation(find(name), 'avoid_impact'), name).toBe(false)
    }
  })

  it('still removes genuinely high-impact work under "High impact"', () => {
    for (const name of [
      'Running, Treadmill',
      'Jogging, Treadmill',
      'Trail Running/Walking',
      'Prowler Sprint',
      'Rope Jumping',
      'Front Box Jump',
      'Hurdle Hops',
      'Box Skip',
    ]) {
      expect(exerciseMatchesLimitation(find(name), 'avoid_impact'), name).toBe(true)
    }
  })

  it('keeps at least one usable cardio option for every single limitation', () => {
    const cardio = catalog.filter((exercise) => exercise.category.toLowerCase() === 'cardio')
    for (const tag of ALL_LIMITATION_TAGS) {
      const usable = cardio.filter((exercise) => !exerciseMatchesLimitation(exercise, tag))
      expect(usable.length, `${tag} left ${usable.length} cardio options`).toBeGreaterThan(0)
    }
  })

  it('does not block an exercise for the equipment it is performed on', () => {
    // Both of these mention "a squat rack" in their setup and nothing knee-dominant at all.
    expect(exerciseMatchesLimitation(find('Barbell Shoulder Press'), 'avoid_knee_dominant')).toBe(false)
    expect(exerciseMatchesLimitation(find('Standing Barbell Calf Raise'), 'avoid_knee_dominant')).toBe(false)
  })
})
