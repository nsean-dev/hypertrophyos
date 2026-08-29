import { describe, expect, it } from 'vitest'
import type { Program, Workout } from '../types'
import { computeProgramAdherence } from './programAdherence'

const PROGRAM: Pick<Program, 'id' | 'workoutsPerWeek' | 'scheduleDays'> = {
  id: 'program-1',
  workoutsPerWeek: 3,
  scheduleDays: [1, 3, 5],
}
const NOW = new Date(2026, 7, 16, 12, 0, 0, 0).getTime()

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

function workout(
  id: string,
  completedAt: number,
  overrides: Partial<Workout> = {},
): Workout {
  return {
    id,
    name: id,
    status: 'completed',
    source: 'program',
    startedAt: completedAt - 3_600_000,
    completedAt,
    programId: PROGRAM.id,
    programTemplateId: 'template-1',
    programCycleIndex: 0,
    ...overrides,
  }
}

describe('computeProgramAdherence', () => {
  it('derives a deterministic four-week rate and current-week schedule from program workouts', () => {
    const result = computeProgramAdherence(
      PROGRAM,
      [
        workout('today', new Date(2026, 7, 16, 10).getTime()),
        workout('monday', new Date(2026, 7, 10, 10).getTime()),
        workout('wednesday', new Date(2026, 7, 5, 10).getTime()),
        workout('friday', new Date(2026, 6, 31, 10).getTime()),
        workout('old', new Date(2026, 6, 20, 10).getTime()),
        workout('other-program', new Date(2026, 7, 12, 10).getTime(), { programId: 'program-2' }),
        workout('in-progress', new Date(2026, 7, 15, 10).getTime(), { status: 'in_progress', completedAt: null }),
      ],
      { now: NOW },
    )

    expect(result).toMatchObject({
      adherenceRate: 33,
      completedLastFourWeeks: 4,
      scheduledLastFourWeeks: 12,
      currentStreakWeeks: 0,
      thisWeekDone: 1,
      thisWeekGoal: 3,
      daysSinceLastWorkout: 0,
    })
    expect(result.currentWeek[0]).toMatchObject({
      dateKey: '2026-08-16',
      scheduled: false,
      completedCount: 1,
      isFuture: false,
    })
    expect(result.currentWeek[1]).toMatchObject({
      dateKey: '2026-08-17',
      scheduled: true,
      completedCount: 0,
      isFuture: true,
    })
    expect(result.currentWeek[3]).toMatchObject({ scheduled: true, completedCount: 0, isFuture: true })
    expect(result.currentWeek[2]).toMatchObject({ scheduled: false, completedCount: 0, isFuture: true })
  })

  it('caps over-completion at 100 percent while retaining the raw session count', () => {
    const workouts = Array.from({ length: 15 }, (_, index) =>
      workout(`workout-${index}`, NOW - index * 86_400_000),
    )

    expect(computeProgramAdherence(PROGRAM, workouts, { now: NOW })).toMatchObject({
      adherenceRate: 100,
      completedLastFourWeeks: 15,
      scheduledLastFourWeeks: 12,
    })
  })

  it('does not treat a future completed workout as the latest session', () => {
    const result = computeProgramAdherence(
      PROGRAM,
      [
        workout('past', NOW - 3 * 86_400_000),
        workout('future', NOW + 5 * 86_400_000),
      ],
      { now: NOW },
    )

    expect(result).toMatchObject({
      completedLastFourWeeks: 1,
      thisWeekDone: 0,
      daysSinceLastWorkout: 3,
    })
  })

  it('includes the exact local-midnight boundary and excludes the first future millisecond', () => {
    const now = localTimestampWithOffset(2026, 7, 3)
    const sunday = localTimestampWithOffset(2026, 7, 2, 23, 59, 59, 999)
    const result = computeProgramAdherence(
      { ...PROGRAM, workoutsPerWeek: 2, scheduleDays: [0, 1] },
      [
        workout('sunday-boundary', sunday),
        workout('monday-boundary', now),
        workout('future-millisecond', now + 1),
      ],
      { now },
    )

    expect(result).toMatchObject({
      completedLastFourWeeks: 2,
      thisWeekDone: 2,
      thisWeekGoal: 2,
      daysSinceLastWorkout: 0,
    })
    expect(result.currentWeek[0]).toMatchObject({
      dateKey: '2026-08-02',
      scheduled: true,
      completedCount: 1,
      isFuture: false,
    })
    expect(result.currentWeek[1]).toMatchObject({
      dateKey: '2026-08-03',
      scheduled: true,
      completedCount: 1,
      isFuture: false,
    })
    expect(result.currentWeek[2]).toMatchObject({ completedCount: 0, isFuture: true })
  })

  it('keeps the exact four-week window edges inclusive without admitting adjacent rows', () => {
    const now = localTimestampWithOffset(2026, 7, 16, 12)
    const windowStart = localTimestampWithOffset(2026, 6, 26)
    const result = computeProgramAdherence(
      PROGRAM,
      [
        workout('window-start', windowStart),
        workout('before-window', windowStart - 1),
        workout('as-of', now),
        workout('after-as-of', now + 1),
      ],
      { now },
    )

    expect(result).toMatchObject({
      completedLastFourWeeks: 2,
      thisWeekDone: 1,
      daysSinceLastWorkout: 0,
    })
  })

  it('preserves prior-week streaks through an incomplete week, rest slots, and cycle transitions', () => {
    const program = { ...PROGRAM, workoutsPerWeek: 2, scheduleDays: [1, 3] }
    const result = computeProgramAdherence(
      program,
      [
        workout('current-cycle-2', new Date(2026, 7, 16, 10).getTime(), { programCycleIndex: 2 }),
        workout('prior-cycle-1-a', new Date(2026, 7, 9, 10).getTime(), { programCycleIndex: 1 }),
        workout('prior-cycle-1-b', new Date(2026, 7, 10, 10).getTime(), { programCycleIndex: 1 }),
        workout('prior-cycle-0-a', new Date(2026, 7, 2, 10).getTime(), { programCycleIndex: 0 }),
        workout('prior-cycle-0-b', new Date(2026, 7, 3, 10).getTime(), { programCycleIndex: 0 }),
        workout('planned-after-rest', new Date(2026, 7, 17, 10).getTime(), {
          status: 'planned',
          completedAt: null,
        }),
        workout('active-after-rest', new Date(2026, 7, 17, 11).getTime(), {
          status: 'in_progress',
          completedAt: null,
        }),
      ],
      { now: NOW },
    )

    expect(result).toMatchObject({
      currentStreakWeeks: 2,
      thisWeekDone: 1,
      thisWeekGoal: 2,
    })
    expect(result.currentWeek[0]).toMatchObject({
      scheduled: false,
      completedCount: 1,
      isFuture: false,
    })
    expect(result.currentWeek[1]).toMatchObject({
      scheduled: true,
      completedCount: 0,
      isFuture: true,
    })
  })

  it('distinguishes skipped scheduled days from upcoming workouts and local rest days', () => {
    const thursdayNoon = new Date(2026, 7, 20, 12).getTime()
    const result = computeProgramAdherence(PROGRAM, [], { now: thursdayNoon })

    expect(result.currentWeek[1]).toMatchObject({
      dateKey: '2026-08-17',
      scheduled: true,
      completedCount: 0,
      isFuture: false,
    })
    expect(result.currentWeek[3]).toMatchObject({
      dateKey: '2026-08-19',
      scheduled: true,
      completedCount: 0,
      isFuture: false,
    })
    expect(result.currentWeek[4]).toMatchObject({
      dateKey: '2026-08-20',
      scheduled: false,
      completedCount: 0,
      isFuture: false,
    })
    expect(result.currentWeek[5]).toMatchObject({
      dateKey: '2026-08-21',
      scheduled: true,
      completedCount: 0,
      isFuture: true,
    })
  })

  it('normalizes invalid cadence and duplicate or missing schedule-day metadata', () => {
    const mondayNoon = new Date(2026, 7, 17, 12).getTime()
    const malformed = computeProgramAdherence(
      {
        ...PROGRAM,
        workoutsPerWeek: Number.NaN,
        scheduleDays: [1, 1, -1, 7, 2.5, Number.NaN],
      },
      [],
      { now: mondayNoon },
    )

    expect(malformed).toMatchObject({
      adherenceRate: 0,
      scheduledLastFourWeeks: 4,
      thisWeekGoal: 1,
      currentStreakWeeks: 0,
      daysSinceLastWorkout: null,
    })
    expect(malformed.currentWeek.map((day) => day.scheduled)).toEqual([
      false,
      true,
      false,
      false,
      false,
      false,
      false,
    ])

    const missingSchedule = computeProgramAdherence(
      {
        ...PROGRAM,
        workoutsPerWeek: Number.POSITIVE_INFINITY,
        scheduleDays: undefined as unknown as number[],
      },
      [],
      { now: mondayNoon },
    )
    expect(missingSchedule).toMatchObject({ scheduledLastFourWeeks: 4, thisWeekGoal: 1 })
    expect(missingSchedule.currentWeek.every((day) => !day.scheduled)).toBe(true)

    expect(computeProgramAdherence(
      { ...PROGRAM, workoutsPerWeek: 99 },
      [],
      { now: mondayNoon },
    )).toMatchObject({ scheduledLastFourWeeks: 56, thisWeekGoal: 14 })
    expect(computeProgramAdherence(
      { ...PROGRAM, workoutsPerWeek: 2.6 },
      [],
      { now: mondayNoon },
    )).toMatchObject({ scheduledLastFourWeeks: 12, thisWeekGoal: 3 })
  })

  it('keeps Sunday week rows and days-since values stable across a daylight-saving offset change', () => {
    const now = localTimestampWithOffset(2026, 2, 9, 0, 30)
    const previousLocalDay = localTimestampWithOffset(2026, 2, 8, 0, 30)
    const result = computeProgramAdherence(
      { ...PROGRAM, workoutsPerWeek: 1, scheduleDays: [0, 1] },
      [workout('before-offset-change', previousLocalDay)],
      { now },
    )

    expect(result.daysSinceLastWorkout).toBe(1)
    expect(result.currentWeek.map((day) => day.dateKey)).toEqual([
      '2026-03-08',
      '2026-03-09',
      '2026-03-10',
      '2026-03-11',
      '2026-03-12',
      '2026-03-13',
      '2026-03-14',
    ])
    expect(result.currentWeek[0]).toMatchObject({ completedCount: 1, isFuture: false })
    expect(result.currentWeek[1]).toMatchObject({ completedCount: 0, isFuture: false })
    expect(result.currentWeek[2]).toMatchObject({ completedCount: 0, isFuture: true })
  })
})
