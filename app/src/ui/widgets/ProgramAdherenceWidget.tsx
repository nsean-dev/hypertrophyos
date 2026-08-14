import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { CheckIcon, MedalIcon } from '../icons'
import {
  computeProgramAdherence,
  PROGRAM_ADHERENCE_DAY_LABELS,
} from '../../lib/programAdherence'

export function ProgramAdherenceWidget() {
  const activeProgram = useLiveQuery(async () => {
    const programs = await db.programs.where('status').equals('active').toArray()
    return programs[0] ?? null
  }, [])

  const completedWorkouts = useLiveQuery(async () => {
    return db.workouts.where('status').equals('completed').toArray()
  }, [])

  if (activeProgram === undefined || completedWorkouts === undefined) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow text-muted">Program adherence</p>
            <p className="mt-1 text-sm text-muted-deep">Loading adherence data...</p>
          </div>
          <div className="h-10 w-10 rounded-full bg-ink/5 flex items-center justify-center">
            <CheckIcon className="h-5 w-5 text-muted" />
          </div>
        </div>
      </div>
    )
  }

  if (!activeProgram) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <p className="eyebrow text-muted">Program adherence</p>
        <p className="mt-1 text-sm text-muted-deep">No active program. Create or activate one in My plan to track adherence.</p>
      </div>
    )
  }

  const adherence = computeProgramAdherence(activeProgram, completedWorkouts, { now: Date.now() })

  const getAdherenceColor = (rate: number) => {
    if (rate >= 90) return 'text-emerald-500'
    if (rate >= 70) return 'text-amber-500'
    return 'text-rose-500'
  }

  const getAdherenceBgColor = (rate: number) => {
    if (rate >= 90) return 'bg-emerald-500'
    if (rate >= 70) return 'bg-amber-500'
    return 'bg-rose-500'
  }

  const getStreakColor = (streak: number) => {
    if (streak >= 8) return 'text-emerald-500'
    if (streak >= 4) return 'text-amber-500'
    return 'text-ink'
  }

  return (
    <div className="rounded-card border border-ink/10 bg-surface p-4">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <p className="eyebrow text-muted">Program adherence</p>
          <div className="mt-1 flex items-center gap-3">
            <div className="relative">
              <div className="h-16 w-16 rounded-full border-4 border-ink/10 flex items-center justify-center">
                <span className={`font-display text-2xl ${getAdherenceColor(adherence.adherenceRate)}`}>
                  {adherence.adherenceRate}%
                </span>
              </div>
              <div 
                className={`absolute inset-0 rounded-full ${getAdherenceBgColor(adherence.adherenceRate)} opacity-10`}
                style={{ 
                  clipPath: `circle(${adherence.adherenceRate}% at 50% 50%)`
                }}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <MedalIcon className="h-4 w-4 text-muted" />
                <span className={`text-sm font-medium ${getStreakColor(adherence.currentStreakWeeks)}`}>
                  {adherence.currentStreakWeeks} week{adherence.currentStreakWeeks !== 1 ? 's' : ''} streak
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <CheckIcon className="h-4 w-4 text-muted" />
                <span className="text-sm font-medium text-ink">
                  {adherence.thisWeekDone}/{adherence.thisWeekGoal} workouts this week
                </span>
              </div>
              {adherence.daysSinceLastWorkout !== null && (
                <p className="mt-1 text-xs text-muted-deep">
                  Last workout: {adherence.daysSinceLastWorkout === 0 ? 'Today' :
                               adherence.daysSinceLastWorkout === 1 ? 'Yesterday' :
                               `${adherence.daysSinceLastWorkout} days ago`}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs font-medium text-ink">Weekly progress</p>
          <p className="text-xs text-muted-deep">
            {adherence.completedLastFourWeeks}/{adherence.scheduledLastFourWeeks} workouts in the last four weeks
          </p>
        </div>
        
        <div className="grid grid-cols-7 gap-1">
          {adherence.currentWeek.map((day) => {
            const hasWorkout = day.completedCount > 0
            const status = hasWorkout
              ? `completed, ${day.completedCount} workout${day.completedCount === 1 ? '' : 's'}`
              : day.scheduled
                ? day.isFuture ? 'upcoming scheduled workout' : 'scheduled, no workout'
                : 'rest day'
            return (
              <div
                key={day.dateKey}
                className="flex flex-col items-center"
                aria-label={`${PROGRAM_ADHERENCE_DAY_LABELS[day.dayOfWeek]}: ${status}`}
                title={`${day.dateKey}: ${status}`}
              >
                <div className="text-xs text-muted-deep">
                  {PROGRAM_ADHERENCE_DAY_LABELS[day.dayOfWeek]}
                </div>
                <div className={`mt-1 h-6 w-6 rounded-full flex items-center justify-center ${
                  hasWorkout
                    ? 'bg-emerald-500/20 text-emerald-500'
                    : day.scheduled
                      ? 'bg-accent/10 text-accent'
                      : 'bg-ink/5 text-muted-deep'
                }`}>
                  {hasWorkout ? '✓' : day.scheduled ? '·' : '—'}
                </div>
              </div>
            )
          })}
        </div>

        {activeProgram && (
          <div className="mt-3 p-2 rounded-lg bg-accent/5 border border-accent/20">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink truncate">
                  {activeProgram.name}
                </p>
                <p className="text-xs text-muted-deep">
                  {activeProgram.trainingSplit} • {activeProgram.goal}
                </p>
              </div>
              <div className="shrink-0">
                <div className="text-xs font-medium text-accent">
                  Active
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
