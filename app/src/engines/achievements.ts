// Achievements — total workouts, current weekly streak, this-week goal progress, and
// milestone badges. Derived from completed workouts; pure and testable.
import type { Workout } from '../types'
import { plural } from '../lib/plural'

const DAYS_PER_WEEK = 7

export interface AchievementsConfig {
  /** Minimum normalized workouts-per-week goal. */
  minimumWeeklyGoal: number
  /** Lifetime completed-workout counts that earn badges. */
  workoutMilestones: readonly number[]
  /** Consecutive goal-met weeks that earn streak badges. */
  streakMilestonesWeeks: readonly number[]
}

export const ACHIEVEMENTS_CONFIG = {
  minimumWeeklyGoal: 1,
  workoutMilestones: [1, 10, 25, 50, 100, 250, 500, 1000],
  streakMilestonesWeeks: [4, 12, 26, 52],
} as const satisfies AchievementsConfig

/** Local Monday-00:00 week start containing `ms`. */
function weekStartOf(ms: number): number {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  const dayFromMon = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - dayFromMon)
  return d.getTime()
}

/** Move by local calendar days so week boundaries survive daylight-offset changes. */
function addLocalDays(ms: number, days: number): number {
  const d = new Date(ms)
  d.setDate(d.getDate() + days)
  return d.getTime()
}

function normalizedWeeklyGoal(value: number, minimumWeeklyGoal: number): number {
  return Number.isFinite(value)
    ? Math.max(minimumWeeklyGoal, Math.round(value))
    : minimumWeeklyGoal
}

export interface Badge {
  id: string
  label: string
  detail: string
  earned: boolean
}

export interface Achievements {
  totalWorkouts: number
  currentStreakWeeks: number
  thisWeek: { done: number; goal: number }
  badges: Badge[]
}

export function computeAchievements(
  workouts: Workout[],
  opts: { workoutsPerWeek: number; now: number; prCount?: number },
  cfg: AchievementsConfig = ACHIEVEMENTS_CONFIG,
): Achievements {
  const completed = workouts.filter(
    (w) => w.status === 'completed' && w.completedAt != null && w.completedAt <= opts.now,
  )
  const total = completed.length

  const perWeek = new Map<number, number>()
  for (const w of completed) {
    const ws = weekStartOf(w.completedAt!)
    perWeek.set(ws, (perWeek.get(ws) ?? 0) + 1)
  }

  const goal = normalizedWeeklyGoal(opts.workoutsPerWeek, cfg.minimumWeeklyGoal)
  const thisWeekStart = weekStartOf(opts.now)
  const thisWeekDone = perWeek.get(thisWeekStart) ?? 0

  // Consecutive weeks meeting the goal, ending at the current week. The current week
  // is given grace: if it isn't met yet (still in progress) it doesn't break the
  // streak — we start counting from last week instead.
  let streak = 0
  let cursor = thisWeekStart
  if ((perWeek.get(cursor) ?? 0) < goal) cursor = addLocalDays(cursor, -DAYS_PER_WEEK)
  while ((perWeek.get(cursor) ?? 0) >= goal) {
    streak++
    cursor = addLocalDays(cursor, -DAYS_PER_WEEK)
  }

  const badges: Badge[] = []
  for (const m of cfg.workoutMilestones) {
    badges.push({
      id: `w${m}`,
      label: `${m} workout${m > 1 ? 's' : ''}`,
      detail: `Log ${m} workouts`,
      earned: total >= m,
    })
  }
  for (const m of cfg.streakMilestonesWeeks) {
    badges.push({
      id: `s${m}`,
      label: `${m}-week streak`,
      detail: `Hit your weekly goal ${m} weeks running`,
      earned: streak >= m,
    })
  }
  if (opts.prCount && opts.prCount > 0) {
    badges.push({ id: 'pr', label: plural(opts.prCount, 'PR'), detail: 'Personal records set', earned: true })
  }

  return {
    totalWorkouts: total,
    currentStreakWeeks: streak,
    thisWeek: { done: thisWeekDone, goal },
    badges,
  }
}
