import { describe, expect, it } from 'vitest'
import { customExerciseHasReferences, type CustomExerciseReferenceSnapshot } from './customExerciseReferences'

function snapshot(overrides: Partial<CustomExerciseReferenceSnapshot> = {}): CustomExerciseReferenceSnapshot {
  return {
    workoutUseCount: 0,
    templateExercises: [],
    programCycleOverrides: [],
    planConfig: null,
    gymProfiles: [],
    programs: [],
    ...overrides,
  }
}

describe('customExerciseHasReferences', () => {
  it.each([
    ['a workout slot', snapshot({ workoutUseCount: 1 })],
    ['a saved or program template slot', snapshot({ templateExercises: [{ exerciseId: 'custom_press' }] })],
    ['a current-cycle replacement', snapshot({ programCycleOverrides: [{ exerciseId: 'custom_press' }] })],
    ['the global focus-lift preference', snapshot({ planConfig: { focusExerciseIds: ['custom_press'], machineStationProfiles: [] } })],
    ['the global machine-station map', snapshot({ planConfig: { focusExerciseIds: [], machineStationProfiles: [{ exerciseIds: ['custom_press'] }] } })],
    ['a saved gym-profile station map', snapshot({ gymProfiles: [{ machineStationProfiles: [{ exerciseIds: ['custom_press'] }] }] })],
    ['a structured-program focus-lift snapshot', snapshot({ programs: [{ focusExerciseIds: ['custom_press'] }] })],
  ])('detects %s', (_label, value) => {
    expect(customExerciseHasReferences('custom_press', value)).toBe(true)
  })

  it('ignores unrelated ids and empty optional references', () => {
    expect(customExerciseHasReferences('custom_press', snapshot({
      templateExercises: [{ exerciseId: 'bench' }],
      programCycleOverrides: [{ exerciseId: null }],
      planConfig: { focusExerciseIds: ['squat'], machineStationProfiles: [{ exerciseIds: ['machine-row'] }] },
      gymProfiles: [{ machineStationProfiles: [{ exerciseIds: ['machine-row'] }] }],
      programs: [{ focusExerciseIds: ['deadlift'] }],
    }))).toBe(false)
  })
})
