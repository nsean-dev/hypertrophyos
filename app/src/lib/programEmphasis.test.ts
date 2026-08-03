import { describe, expect, it } from 'vitest'
import type { PlanConfig } from '../types'
import { applyProgramEmphasisToPlan, normalizeProgramEmphasis } from './programEmphasis'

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

  it('accepts empty or malformed legacy values without inventing settings', () => {
    expect(
      normalizeProgramEmphasis({
        focusMuscleTargets: [null, { muscleGroupId: '1', points: 2 }, { muscleGroupId: 2 }],
        deprioritizedMuscleGroupIds: [null, '3', 0, 15],
      }),
    ).toEqual({ focusMuscleTargets: [], deprioritizedMuscleGroupIds: [] })
  })

  it('removes focus muscles from the deprioritized list and caps it at five', () => {
    expect(
      normalizeProgramEmphasis({
        focusMuscleTargets: [{ muscleGroupId: 2, points: 1 }],
        deprioritizedMuscleGroupIds: [2, 3, 4, 5, 6, 7],
      }).deprioritizedMuscleGroupIds,
    ).toEqual([3, 4, 5, 6, 7])
  })
})

describe('applyProgramEmphasisToPlan', () => {
  it('returns a copied plan and does not mutate the global plan arrays', () => {
    const plan = {
      focusMuscleTargets: [{ muscleGroupId: 1, points: 1 }],
      deprioritizedMuscleGroupIds: [4],
    } as PlanConfig
    const updated = applyProgramEmphasisToPlan(plan, {
      focusMuscleTargets: [{ muscleGroupId: 9, points: 3 }],
      deprioritizedMuscleGroupIds: [1, 2],
    })

    expect(updated).not.toBe(plan)
    expect(updated.focusMuscleTargets).toEqual([{ muscleGroupId: 9, points: 3 }])
    expect(updated.deprioritizedMuscleGroupIds).toEqual([1, 2])
    expect(plan.focusMuscleTargets).toEqual([{ muscleGroupId: 1, points: 1 }])
    expect(plan.deprioritizedMuscleGroupIds).toEqual([4])
  })
})
