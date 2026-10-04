import { describe, expect, it } from 'vitest'
import { listReplacementCandidates, type ReplacementInput } from './replacement'
import { getExercise } from '../db/content'
import { DEFAULT_PLAN } from '../db/db'
import { isStapleExercise } from '../lib/stapleExercises'

// Against the real catalog: thousands of exact score ties used to resolve alphabetically, so
// replacing a bench press offered "Barbell Guillotine Bench Press", "Front Raise And Pullover",
// and "Neck Press" first.
describe('replacement staple preference', () => {
  const topIds = (id: string, exerciseFeedbackById?: ReplacementInput['exerciseFeedbackById']) =>
    listReplacementCandidates(getExercise(id)!, { plan: DEFAULT_PLAN, exerciseFeedbackById })
      .map((candidate) => candidate.exercise.id)

  it('leads with staple lifts instead of alphabetical variants', () => {
    const bench = topIds('Barbell_Bench_Press_-_Medium_Grip')
    expect(bench.slice(0, 3).every(isStapleExercise)).toBe(true)
    expect(bench).not.toContain('Neck_Press')
    expect(topIds('Barbell_Curl').slice(0, 3).every(isStapleExercise)).toBe(true)
  })

  it('suggests common squat alternatives instead of box-squat variants', () => {
    const squat = topIds('Barbell_Squat')
    expect(squat.slice(0, 4).every(isStapleExercise)).toBe(true)
    expect(squat.slice(0, 4)).not.toContain('Box_Squat_with_Chains')
  })

  it('explains a staple suggestion and lets "recommend less" remove the preference', () => {
    const [first] = listReplacementCandidates(getExercise('Barbell_Curl')!, { plan: DEFAULT_PLAN })
    expect(first.reasons).toContain('Widely used staple lift')
    const less = topIds('Barbell_Curl', new Map([[first.exercise.id, {
      id: 'f', exerciseId: first.exercise.id, rating: null, recommendation: 'less',
      restSeconds: null, createdAt: 1, updatedAt: 1,
    }]]))
    expect(less[0]).not.toBe(first.exercise.id)
  })
})
