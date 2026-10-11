import { describe, it, expect } from 'vitest'
import { ACHIEVEMENTS_CONFIG, computeAchievements } from './achievements'
import type { Workout } from '../types'

const DAY = 86_400_000
const HOUR = 3_600_000
// A Wednesday, so "this week" has room before/after.
const NOW = new Date('2026-06-24T12:00:00').getTime()

function addLocalDays(ms: number, days: number): number {
  const date = new Date(ms)
  date.setDate(date.getDate() + days)
  return date.getTime()
}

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

function earnedBadgeIds(
  workouts: Workout[],
  opts: { workoutsPerWeek: number; now: number; prCount?: number },
) {
  return new Set(computeAchievements(workouts, opts).badges.filter((badge) => badge.earned).map((badge) => badge.id))
}

describe('computeAchievements', () => {
  it('counts only completed workouts', () => {
    const a = computeAchievements([
      w(NOW),
      w(NOW - DAY),
      w(NOW - DAY, 'in_progress'),
      w(NOW - 2 * DAY, 'planned'),
      w(NOW + HOUR),
    ], {
      workoutsPerWeek: 2,
      now: NOW,
    })
    expect(a.totalWorkouts).toBe(2)
    expect(a.thisWeek).toEqual({ done: 2, goal: 2 })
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

  it('counts repeated completed workouts in one week independently', () => {
    const workouts = [w(NOW), w(NOW - HOUR), w(NOW - 2 * HOUR)]
    const a = computeAchievements(workouts, { workoutsPerWeek: 3, now: NOW })

    expect(a.totalWorkouts).toBe(3)
    expect(a.thisWeek).toEqual({ done: 3, goal: 3 })
    expect(a.currentStreakWeeks).toBe(1)
  })

  it('normalizes zero and negative weekly goals to one', () => {
    for (const workoutsPerWeek of [0, -2]) {
      const a = computeAchievements([w(NOW)], { workoutsPerWeek, now: NOW })

      expect(a.thisWeek).toEqual({ done: 1, goal: 1 })
      expect(a.currentStreakWeeks).toBe(1)
    }
  })

  it('counts a streak of consecutive met weeks including a met current week', () => {
    const goal = 2
    const workouts: Workout[] = []
    for (let week = 0; week < 4; week++) {
      workouts.push(w(addLocalDays(NOW, -week * 7)), w(addLocalDays(NOW, -week * 7 - 1)))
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
      workouts.push(w(addLocalDays(NOW, -week * 7)), w(addLocalDays(NOW, -week * 7 - 1)))
    }
    const a = computeAchievements(workouts, { workoutsPerWeek: goal, now: NOW })
    expect(a.currentStreakWeeks).toBe(3)
  })

  it('keeps Monday as the week boundary and applies grace across Sunday to Monday', () => {
    const sundayNight = new Date(2026, 5, 21, 23, 59, 59, 999).getTime()
    const mondayStart = new Date(2026, 5, 22, 0, 0, 0, 0).getTime()
    const mondayLater = mondayStart + HOUR
    const workouts = [
      w(new Date(2026, 5, 15, 8).getTime()),
      w(sundayNight),
      w(mondayStart),
      w(mondayLater),
    ]

    const beforeBoundary = computeAchievements(workouts, { workoutsPerWeek: 2, now: sundayNight })
    expect(beforeBoundary.totalWorkouts).toBe(2)
    expect(beforeBoundary.thisWeek).toEqual({ done: 2, goal: 2 })
    expect(beforeBoundary.currentStreakWeeks).toBe(1)

    const atBoundary = computeAchievements(workouts, { workoutsPerWeek: 2, now: mondayStart })
    expect(atBoundary.totalWorkouts).toBe(3)
    expect(atBoundary.thisWeek).toEqual({ done: 1, goal: 2 })
    expect(atBoundary.currentStreakWeeks).toBe(1)

    const afterBoundary = computeAchievements(workouts, { workoutsPerWeek: 2, now: mondayLater })
    expect(afterBoundary.totalWorkouts).toBe(4)
    expect(afterBoundary.thisWeek).toEqual({ done: 2, goal: 2 })
    expect(afterBoundary.currentStreakWeeks).toBe(2)
  })

  it('earns every workout milestone at the exact total thresholds', () => {
    const milestones = [1, 10, 25, 50, 100, 250, 500, 1000]

    for (const milestone of milestones) {
      const workouts = Array.from({ length: milestone }, (_, i) => w(addLocalDays(NOW, -i)))
      const earned = earnedBadgeIds(workouts, { workoutsPerWeek: 1001, now: NOW })

      expect(earned.has(`w${milestone}`)).toBe(true)
    }
  })

  it('does not earn workout milestones just below their thresholds', () => {
    const milestones = [10, 25, 50, 100, 250, 500, 1000]

    for (const milestone of milestones) {
      const workouts = Array.from({ length: milestone - 1 }, (_, i) => w(addLocalDays(NOW, -i)))
      const earned = earnedBadgeIds(workouts, { workoutsPerWeek: 1001, now: NOW })

      expect(earned.has(`w${milestone}`)).toBe(false)
    }
  })

  it('earns every streak milestone at the exact week thresholds', () => {
    const milestones = [4, 12, 26, 52]

    for (const milestone of milestones) {
      const workouts = Array.from({ length: milestone }, (_, i) => w(addLocalDays(NOW, -i * 7)))
      const earned = earnedBadgeIds(workouts, { workoutsPerWeek: 1, now: NOW })

      expect(earned.has(`s${milestone}`)).toBe(true)
    }
  })

  it('does not earn streak milestones just below their thresholds', () => {
    const milestones = [4, 12, 26, 52]

    for (const milestone of milestones) {
      const workouts = Array.from({ length: milestone - 1 }, (_, i) => w(addLocalDays(NOW, -i * 7)))
      const earned = earnedBadgeIds(workouts, { workoutsPerWeek: 1, now: NOW })

      expect(earned.has(`s${milestone}`)).toBe(false)
    }
  })

  it('uses configured milestone thresholds and weekly-goal floor', () => {
    const config = {
      ...ACHIEVEMENTS_CONFIG,
      minimumWeeklyGoal: 2,
      workoutMilestones: [2, 4],
      streakMilestonesWeeks: [1, 2],
    }
    const workouts = [
      w(NOW),
      w(addLocalDays(NOW, -1)),
      w(addLocalDays(NOW, -7)),
      w(addLocalDays(NOW, -8)),
    ]

    const achievements = computeAchievements(workouts, { workoutsPerWeek: 0, now: NOW }, config)

    expect(achievements.thisWeek.goal).toBe(2)
    expect(achievements.badges.map((badge) => badge.id)).toEqual(['w2', 'w4', 's1', 's2'])
    expect(achievements.badges.filter((badge) => badge.earned).map((badge) => badge.id)).toEqual([
      'w2', 'w4', 's1', 's2',
    ])
  })

  it('earns workout + streak milestone badges', () => {
    const workouts = Array.from({ length: 12 }, (_, i) => w(addLocalDays(NOW, -i)))
    const a = computeAchievements(workouts, { workoutsPerWeek: 1, now: NOW, prCount: 5 })
    const earned = new Set(a.badges.filter((b) => b.earned).map((b) => b.id))
    expect(earned.has('w10')).toBe(true)
    expect(earned.has('w25')).toBe(false)
    expect(earned.has('pr')).toBe(true)
  })

  it('returns deterministic, unique badge rows with exact earned states', () => {
    const workouts = Array.from({ length: 10 }, (_, i) => w(addLocalDays(NOW, -i)))
    const first = computeAchievements(workouts, { workoutsPerWeek: 1, now: NOW, prCount: 2 })
    const second = computeAchievements(workouts, { workoutsPerWeek: 1, now: NOW, prCount: 2 })

    expect(first.badges).toEqual(second.badges)
    expect(new Set(first.badges.map((badge) => badge.id)).size).toBe(first.badges.length)
    expect(first.badges.map((badge) => badge.id)).toEqual([
      'w1', 'w10', 'w25', 'w50', 'w100', 'w250', 'w500', 'w1000',
      's4', 's12', 's26', 's52', 'pr',
    ])
    expect(first.badges.filter((badge) => badge.earned).map((badge) => badge.id)).toEqual(['w1', 'w10', 'pr'])
  })

  it('adds the optional PR badge only for a positive PR count', () => {
    for (const prCount of [undefined, 0, -1]) {
      const a = computeAchievements([], { workoutsPerWeek: 1, now: NOW, prCount })
      expect(a.badges.some((badge) => badge.id === 'pr')).toBe(false)
    }

    const a = computeAchievements([], { workoutsPerWeek: 1, now: NOW, prCount: 3 })
    expect(a.badges.filter((badge) => badge.id === 'pr')).toEqual([
      { id: 'pr', label: '3 PRs', detail: 'Personal records set', earned: true },
    ])
  })

  it('uses singular wording for the first-workout and single-PR badges', () => {
    const { badges } = computeAchievements([], { workoutsPerWeek: 3, now: Date.UTC(2026, 9, 11), prCount: 1 })
    expect(badges.find((b) => b.id === 'w1')).toMatchObject({ label: '1 workout', detail: 'Log 1 workout' })
    expect(badges.find((b) => b.id === 'pr')).toMatchObject({ label: '1 PR' })
  })
})
