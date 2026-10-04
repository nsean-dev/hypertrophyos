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
    const before = structuredClone(value)

    expect(customExerciseHasReferences('custom_press', value)).toBe(true)
    expect(value).toEqual(before)
  })

  it.each([
    ['zero', 0],
    ['negative', -1],
  ])('ignores a %s workout-use count', (_label, workoutUseCount) => {
    expect(customExerciseHasReferences('custom_press', snapshot({ workoutUseCount }))).toBe(false)
  })

  it('treats undefined and null plan references as unused', () => {
    expect(customExerciseHasReferences('custom_press', snapshot({ planConfig: undefined }))).toBe(false)
    expect(customExerciseHasReferences('custom_press', snapshot({ planConfig: null }))).toBe(false)
  })

  it('ignores missing and empty optional reference fields', () => {
    const value = snapshot({
      planConfig: {},
      gymProfiles: [{}, { machineStationProfiles: [] }],
      programs: [{}, { focusExerciseIds: [] }],
    })

    expect(customExerciseHasReferences('custom_press', value)).toBe(false)
  })

  it('ignores unrelated ids across every source collection', () => {
    const value = snapshot({
      templateExercises: [{ exerciseId: 'bench' }],
      programCycleOverrides: [{ exerciseId: null }, { exerciseId: 'squat' }],
      planConfig: {
        focusExerciseIds: ['deadlift'],
        machineStationProfiles: [{ exerciseIds: ['machine-row', 'machine-row'] }],
      },
      gymProfiles: [{ machineStationProfiles: [{ exerciseIds: ['cable-row', 'cable-row'] }] }],
      programs: [{ focusExerciseIds: ['lunge'] }],
    })
    const before = structuredClone(value)

    expect(customExerciseHasReferences('custom_press', value)).toBe(false)
    expect(value).toEqual(before)
  })

  it.each([
    [
      'the plan machine-station map',
      snapshot({
        planConfig: {
          focusExerciseIds: [],
          machineStationProfiles: [{ exerciseIds: ['machine-row', 'custom_press', 'custom_press'] }],
        },
      }),
    ],
    [
      'a gym-profile machine-station map',
      snapshot({
        gymProfiles: [{
          machineStationProfiles: [
            { exerciseIds: ['machine-row', 'machine-row'] },
            { exerciseIds: ['custom_press', 'custom_press'] },
          ],
        }],
      }),
    ],
  ])('detects repeated exercise ids in %s', (_label, value) => {
    const before = structuredClone(value)

    expect(customExerciseHasReferences('custom_press', value)).toBe(true)
    expect(value).toEqual(before)
  })
})
