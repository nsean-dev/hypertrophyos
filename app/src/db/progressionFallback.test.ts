import { describe, expect, it } from 'vitest'
import type { ProgressionHistorySession } from './operations'
import { recommendTemplateProgression } from './operations'
import { DEFAULT_PLAN } from './db'
import { EXERCISES } from './content'
import type { TemplateExercise } from '../types'

describe('saved-template progression fallback load', () => {
  it('derives an absent target load only from working sets with positive reps', () => {
    const exercise = EXERCISES.find((row) => row.category === 'strength')!
    const templateSlot: TemplateExercise = {
      id: 'te_progression_fallback',
      templateId: 'wt_progression_fallback',
      exerciseId: exercise.id,
      orderIndex: 0,
      isFocus: false,
      supersetGroup: null,
      targetSets: 3,
      targetReps: null,
      targetWeightKg: null,
      minReps: 8,
      maxReps: 10,
      progressionMode: 'reps_first',
      restSeconds: 90,
    }
    const session: ProgressionHistorySession = {
      prescription: { targetSets: 3, targetReps: null, targetWeightKg: null },
      performance: [
        { reps: 5, weightKg: 200, isWarmup: true },
        { reps: null, weightKg: 225, isWarmup: false },
        { reps: 10, weightKg: 80, isWarmup: false },
        { reps: 10, weightKg: 80, isWarmup: false },
        { reps: 10, weightKg: 80, isWarmup: false },
      ],
    }

    const recommendation = recommendTemplateProgression(
      [templateSlot],
      { ...DEFAULT_PLAN },
      new Map([[exercise.id, session]]),
    ).get(templateSlot.id)

    expect(recommendation).toMatchObject({
      targetReps: 8,
      targetWeightKg: 82.5,
      action: 'increase_weight',
    })
  })
})
