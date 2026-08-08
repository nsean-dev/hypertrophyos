import { describe, it, expect } from 'vitest'
import { computeAchievements } from './achievements'
import type { Workout } from '../types'

const DAY = 86_400_000
const WEEK = 7 * DAY
const HOUR = 3_600_000
// A Wednesday, so "this week" has room before/after.
const NOW = new Date('2026-06-24T12:00:00').getTime()

function w(completedAt: number | null, status: Workout['status'] = 'completed'): Workout {
  return {
    id: `w${completedAt}`,
    name: 'W',
    status,
    source: 'manual',
    startedAt: completedAt,
    completedAt,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
  }
}

describe('computeAchievements', () => {
  it('counts only completed workouts', () => {
    const a = computeAchievements([w(NOW), w(null, 'in_progress'), w(NOW - DAY)], {
      workoutsPerWeek: 2,
      now: NOW,
    })
    expect(a.totalWorkouts).toBe(2)
  })

  it('ignores completed workouts dated after the evaluation time', () => {
    const a = computeAchievements([w(NOW), w(NOW + HOUR)], {
      workoutsPerWeek: 4,
      now: NOW,
    })

    expect(a.totalWorkouts).toBe(1)
    expect(a.thisWeek).toEqual({ done: 1, goal: 4 })
  })

  it('tracks this-week progress toward the goal', () => {
    const a = computeAchievements([w(NOW), w(NOW - DAY)], { workoutsPerWeek: 4, now: NOW })
    expect(a.thisWeek).toEqual({ done: 2, goal: 4 })
  })

  it('counts a streak of consecutive met weeks including a met current week', () => {
    const goal = 2
    const workouts: Workout[] = []
    for (let week = 0; week < 4; week++) {
      workouts.push(w(NOW - week * WEEK), w(NOW - week * WEEK - DAY))
    }
    const a = computeAchievements(workouts, { workoutsPerWeek: goal, now: NOW })
    expect(a.currentStreakWeeks).toBe(4)
  })

  it('gives the in-progress current week grace (does not break the streak)', () => {
    const goal = 2
    const workouts: Workout[] = []
    // current week has only 1 (not met); prior 3 weeks met
    workouts.push(w(NOW))
    for (let week = 1; week <= 3; week++) {
      workouts.push(w(NOW - week * WEEK), w(NOW - week * WEEK - DAY))
    }
    const a = computeAchievements(workouts, { workoutsPerWeek: goal, now: NOW })
    expect(a.currentStreakWeeks).toBe(3)
  })

  it('earns workout + streak milestone badges', () => {
    const workouts = Array.from({ length: 12 }, (_, i) => w(NOW - i * DAY))
    const a = computeAchievements(workouts, { workoutsPerWeek: 1, now: NOW, prCount: 5 })
    const earned = new Set(a.badges.filter((b) => b.earned).map((b) => b.id))
    expect(earned.has('w10')).toBe(true)
    expect(earned.has('w25')).toBe(false)
    expect(earned.has('pr')).toBe(true)
  })
})
