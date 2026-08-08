// Achievements — total workouts, current weekly streak, this-week goal progress, and
// milestone badges. Derived from completed workouts; pure and testable.
import type { Workout } from '../types'

const DAY_MS = 86_400_000
const WEEK_MS = 7 * DAY_MS

/** Local Monday-00:00 week start containing `ms`. */
function weekStartOf(ms: number): number {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  const dayFromMon = (d.getDay() + 6) % 7
  return d.getTime() - dayFromMon * DAY_MS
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

const WORKOUT_MILESTONES = [1, 10, 25, 50, 100, 250, 500, 1000]
const STREAK_MILESTONES = [4, 12, 26, 52]

export function computeAchievements(
  workouts: Workout[],
  opts: { workoutsPerWeek: number; now: number; prCount?: number },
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

  const goal = Math.max(1, opts.workoutsPerWeek)
  const thisWeekStart = weekStartOf(opts.now)
  const thisWeekDone = perWeek.get(thisWeekStart) ?? 0

  // Consecutive weeks meeting the goal, ending at the current week. The current week
  // is given grace: if it isn't met yet (still in progress) it doesn't break the
  // streak — we start counting from last week instead.
  let streak = 0
  let cursor = thisWeekStart
  if ((perWeek.get(cursor) ?? 0) < goal) cursor -= WEEK_MS
  while ((perWeek.get(cursor) ?? 0) >= goal) {
    streak++
    cursor -= WEEK_MS
  }

  const badges: Badge[] = []
  for (const m of WORKOUT_MILESTONES) {
    badges.push({
      id: `w${m}`,
      label: `${m} workout${m > 1 ? 's' : ''}`,
      detail: `Log ${m} workouts`,
      earned: total >= m,
    })
  }
  for (const m of STREAK_MILESTONES) {
    badges.push({
      id: `s${m}`,
      label: `${m}-week streak`,
      detail: `Hit your weekly goal ${m} weeks running`,
      earned: streak >= m,
    })
  }
  if (opts.prCount && opts.prCount > 0) {
    badges.push({ id: 'pr', label: `${opts.prCount} PRs`, detail: 'Personal records set', earned: true })
  }

  return {
    totalWorkouts: total,
    currentStreakWeeks: streak,
    thisWeek: { done: thisWeekDone, goal },
    badges,
  }
}
