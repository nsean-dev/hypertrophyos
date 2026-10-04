import type { Program, Workout } from '../types'
import { localDayKey } from './date'
import { isWorkoutVisibleAt } from './historyTime'

const DAY_MS = 86_400_000
const DAYS_PER_WEEK = 7
const ADHERENCE_WEEKS = 4
const MIN_WEEKLY_GOAL = 1
const MAX_WEEKLY_GOAL = 14

export const PROGRAM_ADHERENCE_DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

export interface ProgramAdherenceDay {
  dayOfWeek: number
  dateKey: string
  scheduled: boolean
  completedCount: number
  isFuture: boolean
}

export interface ProgramAdherenceSummary {
  adherenceRate: number
  completedLastFourWeeks: number
  scheduledLastFourWeeks: number
  currentStreakWeeks: number
  thisWeekDone: number
  thisWeekGoal: number
  daysSinceLastWorkout: number | null
  currentWeek: ProgramAdherenceDay[]
}

function startOfLocalDay(ms: number): number {
  const date = new Date(ms)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

function addLocalDays(ms: number, days: number): number {
  const date = new Date(ms)
  date.setDate(date.getDate() + days)
  return date.getTime()
}

function startOfLocalWeekSunday(ms: number): number {
  const day = startOfLocalDay(ms)
  return addLocalDays(day, -new Date(day).getDay())
}

function calendarDaysBetween(laterMs: number, earlierMs: number): number {
  return Math.max(0, Math.round((startOfLocalDay(laterMs) - startOfLocalDay(earlierMs)) / DAY_MS))
}

function normalizedWeeklyGoal(value: number): number {
  if (!Number.isFinite(value)) return MIN_WEEKLY_GOAL
  return Math.min(MAX_WEEKLY_GOAL, Math.max(MIN_WEEKLY_GOAL, Math.round(value)))
}

function validScheduleDays(scheduleDays: number[] | null | undefined): Set<number> {
  if (!Array.isArray(scheduleDays)) return new Set()
  return new Set(
    scheduleDays.filter((day) => Number.isInteger(day) && day >= 0 && day < DAYS_PER_WEEK),
  )
}

function completedProgramWorkouts(
  program: Pick<Program, 'id'>,
  workouts: Workout[],
  asOf: number,
): Workout[] {
  return workouts
    .filter(
      (workout) =>
        workout.status === 'completed' &&
        workout.completedAt != null &&
        workout.programId === program.id &&
        isWorkoutVisibleAt(workout, asOf),
    )
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
}

function programStreakWeeks(completed: Workout[], weeklyGoal: number, now: number): number {
  const perWeek = new Map<number, number>()
  for (const workout of completed) {
    if (workout.completedAt! > now) continue
    const weekStart = startOfLocalWeekSunday(workout.completedAt!)
    perWeek.set(weekStart, (perWeek.get(weekStart) ?? 0) + 1)
  }

  let streak = 0
  let cursor = startOfLocalWeekSunday(now)
  if ((perWeek.get(cursor) ?? 0) < weeklyGoal) cursor = addLocalDays(cursor, -DAYS_PER_WEEK)
  while ((perWeek.get(cursor) ?? 0) >= weeklyGoal) {
    streak++
    cursor = addLocalDays(cursor, -DAYS_PER_WEEK)
  }
  return streak
}

export function computeProgramAdherence(
  program: Pick<Program, 'id' | 'workoutsPerWeek' | 'scheduleDays'>,
  workouts: Workout[],
  opts: { now: number },
): ProgramAdherenceSummary {
  const weeklyGoal = normalizedWeeklyGoal(program.workoutsPerWeek)
  const scheduledDays = validScheduleDays(program.scheduleDays)
  const completed = completedProgramWorkouts(program, workouts, opts.now)
  const currentWeekStart = startOfLocalWeekSunday(opts.now)
  const windowStart = addLocalDays(currentWeekStart, -(ADHERENCE_WEEKS - 1) * DAYS_PER_WEEK)
  const completedLastFourWeeks = completed.filter(
    (workout) => workout.completedAt! >= windowStart && workout.completedAt! <= opts.now,
  ).length
  const scheduledLastFourWeeks = weeklyGoal * ADHERENCE_WEEKS
  const adherenceRate = Math.min(
    100,
    Math.round((completedLastFourWeeks / scheduledLastFourWeeks) * 100),
  )
  const todayKey = localDayKey(opts.now)
  const currentWeek = Array.from({ length: DAYS_PER_WEEK }, (_, dayOfWeek) => {
    const dayMs = addLocalDays(currentWeekStart, dayOfWeek)
    const dateKey = localDayKey(dayMs)
    return {
      dayOfWeek,
      dateKey,
      scheduled: scheduledDays.has(dayOfWeek),
      completedCount: completed.filter(
        (workout) => workout.completedAt! <= opts.now && localDayKey(workout.completedAt!) === dateKey,
      ).length,
      isFuture: dayMs > opts.now && dateKey !== todayKey,
    }
  })
  const latestWorkout = completed[0]

  return {
    adherenceRate,
    completedLastFourWeeks,
    scheduledLastFourWeeks,
    currentStreakWeeks: programStreakWeeks(completed, weeklyGoal, opts.now),
    thisWeekDone: currentWeek.reduce((total, day) => total + day.completedCount, 0),
    thisWeekGoal: weeklyGoal,
    daysSinceLastWorkout:
      latestWorkout?.completedAt == null ? null : calendarDaysBetween(opts.now, latestWorkout.completedAt),
    currentWeek,
  }
}
