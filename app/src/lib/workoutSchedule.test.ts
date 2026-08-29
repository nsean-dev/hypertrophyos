import { describe, expect, it } from 'vitest'
import { getWorkoutScheduleContext } from './workoutSchedule'

const sundayNoon = new Date(2026, 7, 2, 12).getTime()
const saturdayNoon = new Date(2026, 7, 8, 12).getTime()

function localTimestampWithOffset(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  millisecond = 0,
): number {
  const local = new Date(year, month, day, hour, minute, second, millisecond)
  const offsetMinutes = -local.getTimezoneOffset()
  const offsetSign = offsetMinutes >= 0 ? '+' : '-'
  const absoluteOffset = Math.abs(offsetMinutes)
  const two = (value: number) => String(value).padStart(2, '0')
  const three = (value: number) => String(value).padStart(3, '0')
  return Date.parse(
    `${year}-${two(month + 1)}-${two(day)}T${two(hour)}:${two(minute)}:${two(second)}.${three(millisecond)}` +
      `${offsetSign}${two(Math.floor(absoluteOffset / 60))}:${two(absoluteOffset % 60)}`,
  )
}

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

  it('changes the local schedule exactly at midnight for an explicit UTC offset', () => {
    const beforeMidnight = localTimestampWithOffset(2026, 7, 2, 23, 59, 59, 999)
    const atMidnight = localTimestampWithOffset(2026, 7, 3)
    const source = { scheduleDays: [0, 1], sessionDurationMin: 45 }

    expect(getWorkoutScheduleContext(source, beforeMidnight)).toMatchObject({
      dayOfWeek: 0,
      dayLabel: 'Sunday',
      isTrainingDay: true,
      nextTrainingDayLabel: 'Monday',
    })
    expect(getWorkoutScheduleContext(source, atMidnight)).toMatchObject({
      dayOfWeek: 1,
      dayLabel: 'Monday',
      isTrainingDay: true,
      nextTrainingDayLabel: 'Sunday',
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

    expect(
      getWorkoutScheduleContext(
        { scheduleDays: undefined as unknown as number[], sessionDurationMin: Number.NaN },
        sundayNoon,
      ),
    ).toMatchObject({
      isTrainingDay: false,
      scheduledDayCount: 0,
      nextTrainingDayLabel: null,
      sessionDurationMin: 0,
    })
    expect(
      getWorkoutScheduleContext(
        { scheduleDays: [0], sessionDurationMin: Number.POSITIVE_INFINITY },
        sundayNoon,
      ).sessionDurationMin,
    ).toBe(0)
  })
})
