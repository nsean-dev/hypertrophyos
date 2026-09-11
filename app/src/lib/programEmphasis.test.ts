import { describe, expect, it } from 'vitest'
import type { PlanConfig } from '../types'
import {
  applyProgramEmphasisToPlan,
  normalizeProgramEmphasis,
  PROGRAM_DEPRIORITIZED_LIMIT,
  PROGRAM_FOCUS_POINT_LIMIT,
} from './programEmphasis'

describe('normalizeProgramEmphasis', () => {
  it('caps focus points, removes duplicate or invalid muscles, and sorts output', () => {
    expect(
      normalizeProgramEmphasis({
        focusMuscleTargets: [
          { muscleGroupId: 9, points: 2 },
          { muscleGroupId: 1, points: 4 },
          { muscleGroupId: 1, points: 3 },
          { muscleGroupId: 99, points: 1 },
          { muscleGroupId: 14, points: 1 },
        ],
        deprioritizedMuscleGroupIds: [1, 14, 8, 8, 99, 7, 6, 5, 4],
      }),
    ).toEqual({
      focusMuscleTargets: [
        { muscleGroupId: 1, points: 3 },
        { muscleGroupId: 9, points: 2 },
      ],
      deprioritizedMuscleGroupIds: [5, 6, 7, 8, 14],
    })
  })

  it('rounds finite fractions, rejects non-finite values, and keeps only canonical ids', () => {
    expect(
      normalizeProgramEmphasis({
        focusMuscleTargets: [
          { muscleGroupId: 1.49, points: 1.49 },
          { muscleGroupId: 2.5, points: 1.5 },
          { muscleGroupId: 3, points: Number.NaN },
          { muscleGroupId: 4, points: Number.POSITIVE_INFINITY },
          { muscleGroupId: 5, points: Number.NEGATIVE_INFINITY },
          { muscleGroupId: 0.49, points: 1 },
          { muscleGroupId: 14.5, points: 1 },
          { muscleGroupId: 6, points: 0.49 },
        ],
        deprioritizedMuscleGroupIds: [
          4.49,
          5.5,
          Number.NaN,
          Number.POSITIVE_INFINITY,
          0.49,
          14.5,
        ],
      }),
    ).toEqual({
      focusMuscleTargets: [
        { muscleGroupId: 1, points: 1 },
        { muscleGroupId: 3, points: 2 },
      ],
      deprioritizedMuscleGroupIds: [4, 6],
    })
  })

  it('truncates in input order, keeps the first valid duplicate, and sorts deterministically', () => {
    const input = {
      focusMuscleTargets: [
        { muscleGroupId: 9, points: 2 },
        { muscleGroupId: 3, points: 2 },
        { muscleGroupId: 9, points: 4 },
        { muscleGroupId: 1, points: 3 },
        { muscleGroupId: 2, points: 1 },
      ],
    }

    const normalized = normalizeProgramEmphasis(input)
    expect(normalized.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: 1 },
      { muscleGroupId: 3, points: 2 },
      { muscleGroupId: 9, points: 2 },
    ])
    expect(normalized.focusMuscleTargets.reduce((total, target) => total + target.points, 0)).toBe(
      PROGRAM_FOCUS_POINT_LIMIT,
    )
    expect(normalizeProgramEmphasis(input)).toEqual(normalized)
  })

  it('accepts empty or malformed legacy values without inventing settings', () => {
    expect(normalizeProgramEmphasis()).toEqual({
      focusMuscleTargets: [],
      deprioritizedMuscleGroupIds: [],
    })
    expect(
      normalizeProgramEmphasis({
        focusMuscleTargets: null,
        deprioritizedMuscleGroupIds: null,
      }),
    ).toEqual({ focusMuscleTargets: [], deprioritizedMuscleGroupIds: [] })

    expect(
      normalizeProgramEmphasis({
        focusMuscleTargets: [
          null,
          undefined,
          [],
          '1',
          { muscleGroupId: '1', points: 2 },
          { muscleGroupId: 2 },
          { muscleGroupId: 3, points: '2' },
          { muscleGroupId: 4, points: Number.NaN },
          { muscleGroupId: 5, points: 2 },
        ],
        deprioritizedMuscleGroupIds: [null, undefined, [], '3', { muscleGroupId: 4 }, 0, 15, 4, 6],
      }),
    ).toEqual({
      focusMuscleTargets: [{ muscleGroupId: 5, points: 2 }],
      deprioritizedMuscleGroupIds: [4, 6],
    })
  })

  it('lets focus win conflicts before applying the deprioritized cap', () => {
    expect(
      normalizeProgramEmphasis({
        focusMuscleTargets: [{ muscleGroupId: 2, points: 1 }],
        deprioritizedMuscleGroupIds: [2, 3, 4, 5, 6, 7],
      }).deprioritizedMuscleGroupIds,
    ).toEqual([3, 4, 5, 6, 7])
  })

  it('keeps only the first five unique valid deprioritized ids, then sorts them', () => {
    const normalized = normalizeProgramEmphasis({
      deprioritizedMuscleGroupIds: [9, 2, 14, 1, 7, 4, 6, 7],
    })

    expect(normalized.deprioritizedMuscleGroupIds).toEqual([1, 2, 7, 9, 14])
    expect(normalized.deprioritizedMuscleGroupIds).toHaveLength(PROGRAM_DEPRIORITIZED_LIMIT)
  })
})

describe('applyProgramEmphasisToPlan', () => {
  it('returns independent emphasis arrays without mutating nested source arrays', () => {
    const sourceFocus = [
      { muscleGroupId: 9, points: 1 },
      { muscleGroupId: 1, points: 1 },
    ]
    const sourceDeprioritized = [4, 2]
    const plan = {
      focusMuscleTargets: sourceFocus,
      deprioritizedMuscleGroupIds: sourceDeprioritized,
      scheduleDays: [1, 3],
    } as PlanConfig
    const before = structuredClone({ plan, sourceFocus, sourceDeprioritized })
    const updated = applyProgramEmphasisToPlan(plan, {
      focusMuscleTargets: sourceFocus,
      deprioritizedMuscleGroupIds: sourceDeprioritized,
    })

    expect(updated).not.toBe(plan)
    expect(updated.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: 1 },
      { muscleGroupId: 9, points: 1 },
    ])
    expect(updated.deprioritizedMuscleGroupIds).toEqual([2, 4])
    expect(updated.focusMuscleTargets).not.toBe(plan.focusMuscleTargets)
    expect(updated.deprioritizedMuscleGroupIds).not.toBe(plan.deprioritizedMuscleGroupIds)
    expect(plan).toEqual(before.plan)
    expect(sourceFocus).toEqual(before.sourceFocus)
    expect(sourceDeprioritized).toEqual(before.sourceDeprioritized)

    updated.focusMuscleTargets[0].points = 5
    updated.deprioritizedMuscleGroupIds.push(8)
    expect(plan).toEqual(before.plan)
    expect(sourceFocus).toEqual(before.sourceFocus)
    expect(sourceDeprioritized).toEqual(before.sourceDeprioritized)

    const overridden = applyProgramEmphasisToPlan(plan, {
      focusMuscleTargets: [{ muscleGroupId: 9, points: 3 }],
      deprioritizedMuscleGroupIds: [1, 2],
    })
    expect(overridden.focusMuscleTargets).toEqual([{ muscleGroupId: 9, points: 3 }])
    expect(overridden.deprioritizedMuscleGroupIds).toEqual([1, 2])
    expect(plan).toEqual(before.plan)
  })
})
