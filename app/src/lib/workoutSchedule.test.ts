import { describe, expect, it } from 'vitest'
import { getWorkoutScheduleContext } from './workoutSchedule'

const sundayNoon = new Date(2026, 7, 2, 12).getTime()
const saturdayNoon = new Date(2026, 7, 8, 12).getTime()

describe('getWorkoutScheduleContext', () => {
  it('marks the current local day as a training day and reports its duration', () => {
    expect(
      getWorkoutScheduleContext({ scheduleDays: [0, 2, 5], sessionDurationMin: 45 }, sundayNoon),
    ).toEqual({
      dayOfWeek: 0,
      dayLabel: 'Sunday',
      isTrainingDay: true,
      nextTrainingDayLabel: 'Tuesday',
      scheduledDayCount: 3,
      sessionDurationMin: 45,
    })
  })

  it('finds the next training day after a rest day', () => {
    expect(
      getWorkoutScheduleContext({ scheduleDays: [2], sessionDurationMin: 60 }, sundayNoon),
    ).toMatchObject({
      dayLabel: 'Sunday',
      isTrainingDay: false,
      nextTrainingDayLabel: 'Tuesday',
      sessionDurationMin: 60,
    })
  })

  it('wraps the next training day across Saturday to Sunday', () => {
    expect(
      getWorkoutScheduleContext({ scheduleDays: [1], sessionDurationMin: 30 }, saturdayNoon),
    ).toMatchObject({
      dayLabel: 'Saturday',
      isTrainingDay: false,
      nextTrainingDayLabel: 'Monday',
    })
  })

  it('ignores invalid and duplicate schedule days and handles an empty schedule', () => {
    expect(
      getWorkoutScheduleContext(
        { scheduleDays: [-1, 0, 0, 7, 2.5, Number.NaN], sessionDurationMin: 0 },
        sundayNoon,
      ),
    ).toMatchObject({
      isTrainingDay: true,
      scheduledDayCount: 1,
      nextTrainingDayLabel: 'Sunday',
      sessionDurationMin: 0,
    })

    expect(
      getWorkoutScheduleContext({ scheduleDays: [], sessionDurationMin: 45 }, sundayNoon),
    ).toMatchObject({
      isTrainingDay: false,
      scheduledDayCount: 0,
      nextTrainingDayLabel: null,
    })
  })
})
