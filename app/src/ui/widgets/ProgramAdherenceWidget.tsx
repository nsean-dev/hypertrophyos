import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { useAchievements } from '../hooks'
import { CheckIcon, MedalIcon } from '../icons'

export function ProgramAdherenceWidget() {
  const achievements = useAchievements()
  
  const activeProgram = useLiveQuery(async () => {
    const programs = await db.programs.where('status').equals('active').toArray()
    return programs[0] || null
  }, [])

  const recentWorkouts = useLiveQuery(async () => {
    return db.workouts
      .where('status')
      .equals('completed')
      .reverse()
      .limit(10)
      .sortBy('completedAt')
  }, [])

  if (!achievements || !recentWorkouts) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow text-muted">Program Adherence</p>
            <p className="mt-1 text-sm text-muted-deep">Loading adherence data...</p>
          </div>
          <div className="h-10 w-10 rounded-full bg-ink/5 flex items-center justify-center">
            <CheckIcon className="h-5 w-5 text-muted" />
          </div>
        </div>
      </div>
    )
  }

  const { currentStreakWeeks, thisWeek } = achievements
  
  // Calculate adherence rate for the last 4 weeks
  const fourWeeksAgo = Date.now() - (28 * 24 * 60 * 60 * 1000)
  const recentCompleted = recentWorkouts.filter(w => 
    w.completedAt && w.completedAt >= fourWeeksAgo
  ).length
  
  const adherenceRate = activeProgram 
    ? Math.round((recentCompleted / (activeProgram.workoutsPerWeek * 4)) * 100)
    : 0

  // Calculate days since last workout
  const lastWorkout = recentWorkouts[0]
  const daysSinceLastWorkout = lastWorkout?.completedAt
    ? Math.floor((Date.now() - lastWorkout.completedAt) / (1000 * 60 * 60 * 24))
    : null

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
          <p className="eyebrow text-muted">Program Adherence</p>
          <div className="mt-1 flex items-center gap-3">
            <div className="relative">
              <div className="h-16 w-16 rounded-full border-4 border-ink/10 flex items-center justify-center">
                <span className={`font-display text-2xl ${getAdherenceColor(adherenceRate)}`}>
                  {adherenceRate}%
                </span>
              </div>
              <div 
                className={`absolute inset-0 rounded-full ${getAdherenceBgColor(adherenceRate)} opacity-10`}
                style={{ 
                  clipPath: `circle(${Math.min(100, adherenceRate)}% at 50% 50%)`
                }}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <MedalIcon className="h-4 w-4 text-muted" />
                <span className={`text-sm font-medium ${getStreakColor(currentStreakWeeks)}`}>
                  {currentStreakWeeks} week{currentStreakWeeks !== 1 ? 's' : ''} streak
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <CheckIcon className="h-4 w-4 text-muted" />
                <span className="text-sm font-medium text-ink">
                  {thisWeek.done}/{thisWeek.goal} workouts this week
                </span>
              </div>
              {daysSinceLastWorkout !== null && (
                <p className="mt-1 text-xs text-muted-deep">
                  Last workout: {daysSinceLastWorkout === 0 ? 'Today' : 
                               daysSinceLastWorkout === 1 ? 'Yesterday' : 
                               `${daysSinceLastWorkout} days ago`}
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
            Goal: {activeProgram?.workoutsPerWeek || 3}/week
          </p>
        </div>
        
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }).map((_, index) => {
            // Simple visualization - would need actual day-by-day data
            const hasWorkout = Math.random() > 0.5 // Placeholder
            return (
              <div key={index} className="flex flex-col items-center">
                <div className="text-xs text-muted-deep">
                  {['S', 'M', 'T', 'W', 'T', 'F', 'S'][index]}
                </div>
                <div className={`mt-1 h-6 w-6 rounded-full flex items-center justify-center ${
                  hasWorkout ? 'bg-emerald-500/20 text-emerald-500' : 'bg-ink/5 text-muted-deep'
                }`}>
                  {hasWorkout ? '✓' : '—'}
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