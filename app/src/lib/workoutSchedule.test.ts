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
      getWorkoutScheduleContext({ scheduleDays: [0], sessionDurationMin: 30 }, saturdayNoon),
    ).toMatchObject({
      dayLabel: 'Saturday',
      isTrainingDay: false,
      nextTrainingDayLabel: 'Sunday',
    })
  })

  it('keeps Sunday scheduled and resolves Monday as the next day across the weekend wrap', () => {
    const sundayNoonInWeek = new Date(2026, 7, 9, 12).getTime()

    expect(
      getWorkoutScheduleContext({ scheduleDays: [0, 1, 3], sessionDurationMin: 30 }, sundayNoonInWeek),
    ).toMatchObject({
      dayOfWeek: 0,
      dayLabel: 'Sunday',
      isTrainingDay: true,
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
    expect(getWorkoutScheduleContext(source, atMidnight + 1)).toMatchObject({
      dayOfWeek: 1,
      dayLabel: 'Monday',
      isTrainingDay: true,
      nextTrainingDayLabel: 'Sunday',
    })
  })

  it('ignores invalid and duplicate schedule days without mutating the source array', () => {
    const scheduleDays = Object.freeze([6, 2, 2, -1, 7, 2.5, Number.NaN, 0])

    expect(
      getWorkoutScheduleContext(
        { scheduleDays: scheduleDays as unknown as number[], sessionDurationMin: Number.NaN },
        sundayNoon,
      ),
    ).toMatchObject({
      isTrainingDay: true,
      scheduledDayCount: 3,
      nextTrainingDayLabel: 'Tuesday',
      sessionDurationMin: 0,
    })

    expect(scheduleDays).toEqual([6, 2, 2, -1, 7, 2.5, Number.NaN, 0])
  })

  it.each([0, -1, -45])('normalizes a %s-minute session duration to zero', (sessionDurationMin) => {
    const result = getWorkoutScheduleContext({ scheduleDays: [0], sessionDurationMin }, sundayNoon)

    expect(result.sessionDurationMin).toBe(0)
    expect(Number.isFinite(result.sessionDurationMin)).toBe(true)
  })

  it('returns a rest day with no next day for an empty schedule', () => {
    const scheduleDays: number[] = []

    expect(
      getWorkoutScheduleContext({ scheduleDays, sessionDurationMin: 45 }, sundayNoon),
    ).toMatchObject({
      isTrainingDay: false,
      scheduledDayCount: 0,
      nextTrainingDayLabel: null,
      sessionDurationMin: 45,
    })

    expect(scheduleDays).toEqual([])
  })

  it('treats a missing schedule and non-finite duration as an empty finite context', () => {
    expect(
      getWorkoutScheduleContext(
        { scheduleDays: undefined as unknown as number[], sessionDurationMin: Number.POSITIVE_INFINITY },
        sundayNoon,
      ).sessionDurationMin,
    ).toBe(0)
  })
})
