import type { PlanConfig } from '../types'

export const WORKOUT_WEEKDAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

export type WorkoutScheduleSource = Pick<PlanConfig, 'scheduleDays' | 'sessionDurationMin'>

export interface WorkoutScheduleContext {
  dayOfWeek: number
  dayLabel: string
  isTrainingDay: boolean
  nextTrainingDayLabel: string | null
  scheduledDayCount: number
  sessionDurationMin: number
}

function validScheduleDays(scheduleDays: number[] | null | undefined): number[] {
  if (!Array.isArray(scheduleDays)) return []
  return [...new Set(scheduleDays.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort(
    (a, b) => a - b,
  )
}

function nonNegativeWhole(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0
}

/** Derive the current local-day schedule context without persisting calendar state. */
export function getWorkoutScheduleContext(
  source: WorkoutScheduleSource,
  now = Date.now(),
): WorkoutScheduleContext {
  const date = new Date(Number.isFinite(now) ? now : Date.now())
  const dayOfWeek = date.getDay()
  const days = validScheduleDays(source.scheduleDays)
  const scheduledDays = new Set(days)
  let nextTrainingDay: number | null = null

  for (let offset = 1; offset <= 7; offset += 1) {
    const candidate = (dayOfWeek + offset) % 7
    if (scheduledDays.has(candidate)) {
      nextTrainingDay = candidate
      break
    }
  }

  return {
    dayOfWeek,
    dayLabel: WORKOUT_WEEKDAY_LABELS[dayOfWeek],
    isTrainingDay: scheduledDays.has(dayOfWeek),
    nextTrainingDayLabel:
      nextTrainingDay == null ? null : WORKOUT_WEEKDAY_LABELS[nextTrainingDay],
    scheduledDayCount: days.length,
    sessionDurationMin: nonNegativeWhole(source.sessionDurationMin),
  }
}
