import { describe, expect, it } from 'vitest'
import { listFocusExerciseOptions, listMachineExerciseOptions, MAX_VISIBLE_FOCUS_EXERCISES } from './planShared'
import { isStapleExercise } from '../../lib/stapleExercises'

describe('listFocusExerciseOptions', () => {
  it('leads with staple lifts, so the short visible list is not "3/4 Sit-Up" and friends', () => {
    const options = listFocusExerciseOptions()
    expect(options.slice(0, MAX_VISIBLE_FOCUS_EXERCISES).every((ex) => isStapleExercise(ex.id))).toBe(true)
    expect(options.map((ex) => ex.name)).toContain('3/4 Sit-Up')
  })

  it('keeps each group alphabetical', () => {
    const options = listFocusExerciseOptions()
    const staples = options.filter((ex) => isStapleExercise(ex.id)).map((ex) => ex.name)
    expect(staples).toEqual([...staples].sort((a, b) => a.localeCompare(b)))
  })
})

describe('listMachineExerciseOptions', () => {
  it('leads with staple machines such as the leg press', () => {
    const options = listMachineExerciseOptions()
    expect(isStapleExercise(options[0].id)).toBe(true)
    expect(options.findIndex((ex) => ex.id === 'Leg_Press'))
      .toBeLessThan(options.findIndex((ex) => !isStapleExercise(ex.id)))
  })
})
