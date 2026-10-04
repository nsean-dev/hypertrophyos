import { describe, expect, it } from 'vitest'
import rawExercises from '../data/exercises.json'
import { canonicalMuscleId } from '../lib/muscleMap'
import {
  FORCE_BACKFILL,
  FORCE_NO_LINK_REVIEW,
  INSTRUCTION_BACKFILL,
  MECHANIC_BACKFILL,
  MECHANIC_NO_LINK_REVIEW,
  SECONDARY_MUSCLE_BACKFILL,
  SECONDARY_MUSCLE_NO_LINK_REVIEW,
} from './contentBackfill'

interface SourceExercise {
  id: string
  force: string | null
  mechanic: string | null
  secondaryMuscles?: string[]
  instructions?: string[]
}

const sourceById = new Map(
  (rawExercises as SourceExercise[]).map((exercise) => [exercise.id, exercise]),
)

const supportedForces = new Set(['push', 'pull', 'static'])
const supportedMechanics = new Set(['compound', 'isolation'])

function assertUniqueIds(label: string, ids: readonly string[]): void {
  const seen = new Set<string>()
  for (const id of ids) {
    expect(seen.has(id), `${label} contains duplicate exercise id "${id}"`).toBe(false)
    seen.add(id)
  }
}

function assertBundledIds(label: string, ids: readonly string[]): void {
  for (const id of ids) {
    expect(sourceById.has(id), `${label} references missing bundled exercise id "${id}"`).toBe(true)
  }
}

function assertMapKeys<T>(label: string, map: Record<string, T>): Set<string> {
  const ids = Object.keys(map)
  assertUniqueIds(label, ids)
  assertBundledIds(label, ids)
  return new Set(ids)
}

function assertReviewList(label: string, ids: readonly string[], positiveIds: Set<string>): void {
  assertUniqueIds(label, ids)
  assertBundledIds(label, ids)
  for (const id of ids) {
    expect(positiveIds.has(id), `${label} overlaps positive backfill id "${id}"`).toBe(false)
  }
}

describe('content backfill invariants', () => {
  it('keeps force and mechanic backfills within their unions and source gaps', () => {
    const forceIds = assertMapKeys('FORCE_BACKFILL', FORCE_BACKFILL)
    for (const [id, force] of Object.entries(FORCE_BACKFILL)) {
      expect(
        supportedForces.has(force),
        `FORCE_BACKFILL id "${id}" has unsupported force "${force}"`,
      ).toBe(true)
      expect(sourceById.get(id)?.force, `FORCE_BACKFILL id "${id}" must fill a source gap`).toBeNull()
    }

    assertReviewList('FORCE_NO_LINK_REVIEW', FORCE_NO_LINK_REVIEW, forceIds)
    for (const id of FORCE_NO_LINK_REVIEW) {
      expect(
        sourceById.get(id)?.force,
        `FORCE_NO_LINK_REVIEW id "${id}" must remain a source force gap`,
      ).toBeNull()
    }

    const mechanicIds = assertMapKeys('MECHANIC_BACKFILL', MECHANIC_BACKFILL)
    for (const [id, mechanic] of Object.entries(MECHANIC_BACKFILL)) {
      expect(
        supportedMechanics.has(mechanic),
        `MECHANIC_BACKFILL id "${id}" has unsupported mechanic "${mechanic}"`,
      ).toBe(true)
      expect(
        sourceById.get(id)?.mechanic,
        `MECHANIC_BACKFILL id "${id}" must fill a source gap`,
      ).toBeNull()
    }

    assertReviewList('MECHANIC_NO_LINK_REVIEW', MECHANIC_NO_LINK_REVIEW, mechanicIds)
    for (const id of MECHANIC_NO_LINK_REVIEW) {
      expect(
        sourceById.get(id)?.mechanic,
        `MECHANIC_NO_LINK_REVIEW id "${id}" must remain a source mechanic gap`,
      ).toBeNull()
    }
  })

  it('keeps secondary and instruction backfills canonical, non-empty, and source-bound', () => {
    const secondaryIds = assertMapKeys('SECONDARY_MUSCLE_BACKFILL', SECONDARY_MUSCLE_BACKFILL)
    for (const [id, labels] of Object.entries(SECONDARY_MUSCLE_BACKFILL)) {
      expect(labels.length, `SECONDARY_MUSCLE_BACKFILL id "${id}" has no labels`).toBeGreaterThan(0)
      for (const label of labels) {
        expect(label.trim().length, `SECONDARY_MUSCLE_BACKFILL id "${id}" has an empty label`).toBeGreaterThan(0)
        expect(
          canonicalMuscleId(label),
          `SECONDARY_MUSCLE_BACKFILL id "${id}" has non-canonical label "${label}"`,
        ).not.toBeNull()
      }
      expect(
        sourceById.get(id)?.secondaryMuscles ?? [],
        `SECONDARY_MUSCLE_BACKFILL id "${id}" must fill a source gap`,
      ).toHaveLength(0)
    }

    assertReviewList(
      'SECONDARY_MUSCLE_NO_LINK_REVIEW',
      SECONDARY_MUSCLE_NO_LINK_REVIEW,
      secondaryIds,
    )
    for (const id of SECONDARY_MUSCLE_NO_LINK_REVIEW) {
      expect(
        sourceById.get(id)?.secondaryMuscles ?? [],
        `SECONDARY_MUSCLE_NO_LINK_REVIEW id "${id}" must remain a source gap`,
      ).toHaveLength(0)
    }

    assertMapKeys('INSTRUCTION_BACKFILL', INSTRUCTION_BACKFILL)
    for (const [id, instructions] of Object.entries(INSTRUCTION_BACKFILL)) {
      expect(instructions.length, `INSTRUCTION_BACKFILL id "${id}" has no instructions`).toBeGreaterThan(0)
      for (const instruction of instructions) {
        expect(
          instruction.trim().length,
          `INSTRUCTION_BACKFILL id "${id}" has an empty instruction`,
        ).toBeGreaterThan(0)
      }
      expect(
        sourceById.get(id)?.instructions ?? [],
        `INSTRUCTION_BACKFILL id "${id}" must fill a source gap`,
      ).toHaveLength(0)
    }
  })

  it('records exactly one review outcome for every source secondary-muscle gap', () => {
    const sourceGapIds = (rawExercises as SourceExercise[])
      .filter((exercise) => (exercise.secondaryMuscles ?? []).length === 0)
      .map((exercise) => exercise.id)
      .sort()
    const backfillIds = Object.keys(SECONDARY_MUSCLE_BACKFILL)
    const reviewedPrimaryOnlyIds = [...SECONDARY_MUSCLE_NO_LINK_REVIEW]

    expect(sourceGapIds).toHaveLength(272)
    expect(backfillIds).toHaveLength(199)
    expect(reviewedPrimaryOnlyIds).toHaveLength(73)
    expect([...backfillIds, ...reviewedPrimaryOnlyIds].sort()).toEqual(sourceGapIds)
  })

  it('keeps representative rows wired into each exported backfill contract', () => {
    expect(FORCE_BACKFILL.Balance_Board, 'FORCE_BACKFILL id "Balance_Board"').toBe('static')
    expect(
      MECHANIC_BACKFILL.Double_Kettlebell_Windmill,
      'MECHANIC_BACKFILL id "Double_Kettlebell_Windmill"',
    ).toBe('compound')
    expect(
      SECONDARY_MUSCLE_BACKFILL.Decline_Dumbbell_Flyes,
      'SECONDARY_MUSCLE_BACKFILL id "Decline_Dumbbell_Flyes"',
    ).toContain('shoulders')
    expect(
      Object.hasOwn(INSTRUCTION_BACKFILL, 'Iron_Cross'),
      'INSTRUCTION_BACKFILL id "Iron_Cross"',
    ).toBe(true)
    expect(INSTRUCTION_BACKFILL.Iron_Cross.length, 'INSTRUCTION_BACKFILL id "Iron_Cross"').toBeGreaterThan(0)
    expect(FORCE_NO_LINK_REVIEW, 'FORCE_NO_LINK_REVIEW id "Bicycling"').toContain('Bicycling')
    expect(MECHANIC_NO_LINK_REVIEW, 'MECHANIC_NO_LINK_REVIEW id "90_90_Hamstring"').toContain(
      '90_90_Hamstring',
    )
    expect(
      SECONDARY_MUSCLE_NO_LINK_REVIEW,
      'SECONDARY_MUSCLE_NO_LINK_REVIEW id "Adductor"',
    ).toContain('Adductor')
  })
})

/*
 * The invariants above prove each rule is well-formed and fills a real source gap. What they do not
 * prove is that a rule cannot make a muscle count twice.
 *
 * Secondary muscles are credited at 0.5 and primaries at 1.0 in the volume and weekly-target
 * engines, keyed by canonical muscle id. So a backfill row that names the same muscle twice, names
 * two labels that normalize to the same canonical id, or names a muscle the source row already
 * lists as PRIMARY, silently inflates that muscle's weekly volume - the exercise is credited 1.5x
 * for one muscle. Nothing renders wrongly and nothing throws; the number is just quietly too high.
 *
 * All 199 shipped rules satisfy these today. They are pinned because nothing was stopping them from
 * drifting, not because a defect was found.
 */
describe('content backfill: a rule cannot make one muscle count twice', () => {
  const primariesById = new Map(
    (rawExercises as (SourceExercise & { primaryMuscles?: string[] })[])
      .map((exercise) => [exercise.id, exercise.primaryMuscles ?? []]),
  )

  it('never repeats the same label inside one rule', () => {
    for (const [id, labels] of Object.entries(SECONDARY_MUSCLE_BACKFILL)) {
      expect(
        new Set(labels).size,
        `SECONDARY_MUSCLE_BACKFILL id "${id}" repeats a label in [${labels.join(', ')}]`,
      ).toBe(labels.length)
    }
  })

  it('never names one canonical muscle through two different labels', () => {
    // "Abs" and "Abdominals" are different strings and the same muscle; both would be credited.
    for (const [id, labels] of Object.entries(SECONDARY_MUSCLE_BACKFILL)) {
      const canonical = labels.map((label) => canonicalMuscleId(label))
      expect(
        new Set(canonical).size,
        `SECONDARY_MUSCLE_BACKFILL id "${id}" maps two labels to one muscle in [${labels.join(', ')}]`,
      ).toBe(canonical.length)
    }
  })

  it('never lists a muscle the source row already credits as primary', () => {
    for (const [id, labels] of Object.entries(SECONDARY_MUSCLE_BACKFILL)) {
      const primary = new Set(
        (primariesById.get(id) ?? [])
          .map((label) => canonicalMuscleId(label))
          .filter((canonical): canonical is number => canonical != null),
      )
      const shadowed = labels.filter((label) => {
        const canonical = canonicalMuscleId(label)
        return canonical != null && primary.has(canonical)
      })
      expect(
        shadowed,
        `SECONDARY_MUSCLE_BACKFILL id "${id}" re-credits its primary muscle(s) [${shadowed.join(', ')}]`,
      ).toEqual([])
    }
  })
})
