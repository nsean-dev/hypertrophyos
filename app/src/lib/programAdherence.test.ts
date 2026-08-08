import { describe, expect, it } from 'vitest'
import type { Program, Workout } from '../types'
import { computeProgramAdherence } from './programAdherence'

const PROGRAM: Pick<Program, 'id' | 'workoutsPerWeek' | 'scheduleDays'> = {
  id: 'program-1',
  workoutsPerWeek: 3,
  scheduleDays: [1, 3, 5],
}
const NOW = new Date(2026, 7, 16, 12, 0, 0, 0).getTime()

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
})
