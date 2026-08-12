import { useWeeklyTargets } from '../hooks'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import type { DashboardAnalyticsScope } from '../../lib/analyticsScope'

interface WeeklyTargetWidgetProps {
  programId?: string | null
  scope?: DashboardAnalyticsScope
}

function targetCompletionPct(completed: number, target: number): number {
  return target > 0 ? (completed / target) * 100 : 0
}

export function WeeklyTargetWidget({ programId, scope = 'all_workouts' }: WeeklyTargetWidgetProps = {}) {
  const weeklyTargets = useWeeklyTargets(programId)
  const scopeLabel = scope === 'active_program' ? 'Active program' : 'All logged workouts'

  if (!weeklyTargets) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow text-muted">Weekly Targets</p>
            <p className="mt-1 text-xs text-muted-deep">{scopeLabel}</p>
            <p className="mt-1 text-sm text-muted-deep">Loading target data...</p>
          </div>
          <div className="h-10 w-10 rounded-full bg-ink/5 flex items-center justify-center">
            <div className="h-5 w-5 rounded-full border-2 border-muted" />
          </div>
        </div>
      </div>
    )
  }

  const { muscles, overallPct } = weeklyTargets
  const completedMuscles = muscles.filter(m => m.completed >= m.target).length
  const totalMuscles = muscles.length

  // Get top 3 muscles by completion percentage
  const topMuscles = [...muscles]
    .sort((a, b) => {
      const aPct = targetCompletionPct(a.completed, a.target)
      const bPct = targetCompletionPct(b.completed, b.target)
      return bPct - aPct
    })
    .slice(0, 3)

  // Get bottom 3 muscles by completion percentage
  const bottomMuscles = [...muscles]
    .sort((a, b) => {
      const aPct = targetCompletionPct(a.completed, a.target)
      const bPct = targetCompletionPct(b.completed, b.target)
      return aPct - bPct
    })
    .slice(0, 3)

  const getCompletionColor = (pct: number) => {
    if (pct >= 100) return 'text-emerald-500'
    if (pct >= 75) return 'text-amber-500'
    return 'text-rose-500'
  }

  const getBgColor = (pct: number) => {
    if (pct >= 100) return 'bg-emerald-500'
    if (pct >= 75) return 'bg-amber-500'
    return 'bg-rose-500'
  }

  return (
    <div className="rounded-card border border-ink/10 bg-surface p-4">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <p className="eyebrow text-muted">Weekly Targets</p>
          <p className="mt-1 text-xs text-muted-deep">{scopeLabel}</p>
          <div className="mt-1 flex items-center gap-3">
            <div className="relative">
              <div className="h-16 w-16 rounded-full border-4 border-ink/10 flex items-center justify-center">
                <span className={`font-display text-2xl ${getCompletionColor(overallPct)}`}>
                  {Math.round(overallPct)}%
                </span>
              </div>
              <div 
                className={`absolute inset-0 rounded-full ${getBgColor(overallPct)} opacity-10`}
                style={{ 
                  clipPath: `circle(${Math.min(100, overallPct)}% at 50% 50%)`
                }}
              />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">
                {completedMuscles}/{totalMuscles} muscles complete
              </p>
              <p className="mt-1 text-xs text-muted-deep">
                {Math.round(overallPct)}% of weekly volume
              </p>
            </div>
          </div>
        </div>
      </div>
      
      <div className="mt-3">
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs font-medium text-ink">Top performers</p>
          <p className="text-xs font-medium text-ink">Need attention</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            {topMuscles.map(muscle => {
              const muscleGroup = MUSCLE_GROUPS.find(m => m.id === muscle.muscleGroupId)
              const pct = targetCompletionPct(muscle.completed, muscle.target)
              return (
                <div key={muscle.muscleGroupId} className="flex items-center justify-between">
                  <span className="text-xs text-muted-deep truncate">
                    {muscleGroup?.name || `Muscle ${muscle.muscleGroupId}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-ink">
                      {muscle.completed}/{muscle.target}
                    </span>
                    <div className={`h-2 w-2 rounded-full ${getBgColor(pct)}`} />
                  </div>
                </div>
              )
            })}
          </div>
          <div className="space-y-2">
            {bottomMuscles.map(muscle => {
              const muscleGroup = MUSCLE_GROUPS.find(m => m.id === muscle.muscleGroupId)
              const pct = targetCompletionPct(muscle.completed, muscle.target)
              return (
                <div key={muscle.muscleGroupId} className="flex items-center justify-between">
                  <span className="text-xs text-muted-deep truncate">
                    {muscleGroup?.name || `Muscle ${muscle.muscleGroupId}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-ink">
                      {muscle.completed}/{muscle.target}
                    </span>
                    <div className={`h-2 w-2 rounded-full ${getBgColor(pct)}`} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
