import { useStrength, useStrengthSeries } from '../hooks'
import { muscleName } from '../../lib/muscleMap'
import type { DashboardAnalyticsScope } from '../../lib/analyticsScope'
import Sparkline from '../Sparkline'

interface StrengthTrendWidgetProps {
  programId?: string | null
  scope?: DashboardAnalyticsScope
}

export function StrengthTrendWidget({ programId, scope = 'all_workouts' }: StrengthTrendWidgetProps = {}) {
  const strength = useStrength(programId)
  const strengthSeries = useStrengthSeries(8, programId) // Last 8 weeks, one point per active day
  const scopeLabel = scope === 'active_program' ? 'Active program' : 'All logged workouts'

  if (!strength || !strengthSeries) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow text-muted">Strength Trend</p>
            <p className="mt-1 text-xs text-muted-deep">{scopeLabel}</p>
            <p className="mt-1 text-sm text-muted-deep">Loading strength data...</p>
          </div>
          <div className="h-10 w-10 rounded-full bg-ink/5 flex items-center justify-center">
            <div className="h-5 w-5 text-muted">↑↓</div>
          </div>
        </div>
      </div>
    )
  }

  if (strengthSeries.length === 0) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow text-muted">Strength Trend</p>
            <p className="mt-1 text-xs text-muted-deep">{scopeLabel}</p>
            <p className="mt-1 text-sm text-muted-deep">Log working sets to build your strength trend.</p>
          </div>
          <div className="h-10 w-10 rounded-full bg-ink/5 flex items-center justify-center">
            <div className="h-5 w-5 text-muted">↑↓</div>
          </div>
        </div>
      </div>
    )
  }

  const currentScore = strength.overall
  const previousScore = strengthSeries.length >= 2 ? strengthSeries[strengthSeries.length - 2].overall : currentScore
  const trend = currentScore - previousScore
  const trendPercent = previousScore > 0 ? (trend / previousScore) * 100 : 0

  // Get top 3 strongest muscles
  const topMuscles = [...strength.perMuscle]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)

  // Get values for sparkline
  const sparklineValues = strengthSeries.map(point => point.overall)

  const getTrendColor = (value: number) => {
    if (value > 0) return 'text-emerald-500'
    if (value < 0) return 'text-rose-500'
    return 'text-muted'
  }

  const getTrendIcon = (value: number) => {
    if (value > 0) return '↗'
    if (value < 0) return '↘'
    return '→'
  }

  return (
    <div className="rounded-card border border-ink/10 bg-surface p-4">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <p className="eyebrow text-muted">Strength Trend</p>
          <div className="mt-1 flex items-center gap-3">
            <div className="relative">
              <div className="h-16 w-16 rounded-full border-4 border-ink/10 flex items-center justify-center">
                <span className="font-display text-2xl text-ink">
                  {Math.round(currentScore)}
                </span>
              </div>
              <div className="absolute -top-1 -right-1 h-6 w-6 rounded-full bg-ink/10 flex items-center justify-center">
                <span className={`text-xs font-bold ${getTrendColor(trend)}`}>
                  {getTrendIcon(trend)}
                </span>
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className={`text-sm font-medium ${getTrendColor(trend)}`}>
                  {trend > 0 ? '+' : ''}{Math.round(trend)} ({trend > 0 ? '+' : ''}{Math.round(trendPercent)}%)
                </span>
                <span className="text-xs text-muted-deep">vs previous training day</span>
              </div>
              <p className="mt-1 text-xs text-muted-deep">
                Overall strength score · {scopeLabel}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3">
        <div className="h-20">
          <Sparkline values={sparklineValues} />
        </div>
        
        <div className="mt-3">
          <p className="text-xs font-medium text-ink mb-2">Top muscles</p>
          <div className="grid grid-cols-3 gap-2">
            {topMuscles.map(muscle => (
              <div key={muscle.muscleGroupId} className="rounded-lg bg-ink/5 p-2">
                <div className="text-xs text-muted-deep truncate">
                  {muscleName(muscle.muscleGroupId)}
                </div>
                <div className="mt-1 text-sm font-medium text-ink">
                  {Math.round(muscle.score)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
