import { useStrengthTrend } from '../hooks'
import { muscleName } from '../../lib/muscleMap'
import type { DashboardAnalyticsScope } from '../../lib/analyticsScope'
import Sparkline from '../Sparkline'
import { sparklineAccessibleName } from '../sparklineAccessibleName'
import LoadingState from '../LoadingState'
import EmptyState from '../EmptyState'

interface StrengthTrendWidgetProps {
  programId?: string | null
  scope?: DashboardAnalyticsScope
}

export function StrengthTrendWidget({ programId, scope = 'all_workouts' }: StrengthTrendWidgetProps = {}) {
  const snapshot = useStrengthTrend(8, programId) // Last 8 weeks, one point per active day
  const scopeLabel = scope === 'active_program' ? 'Active program' : 'All logged workouts'

  if (!snapshot) {
    return (
      <LoadingState
        label="Loading strength trend"
        variant="skeleton"
        title="Strength trend"
        description={scopeLabel}
      />
    )
  }

  const { strength, series: strengthSeries } = snapshot

  if (strengthSeries.length === 0) {
    return (
      <EmptyState
        title="No strength trend yet"
        description={`Log working sets to build this trend · ${scopeLabel}.`}
      />
    )
  }

  const currentScore = strength.overall
  /*
   * A single point is not a trend. Comparing the only day against itself yields exactly 0, which
   * used to render as "→ 0 (0%) vs previous active day" - a comparison against a day that does not
   * exist. Same class as showing "0 min" for a duration that was never measured: a zero the data
   * cannot support, on a widget whose whole job is telling the lifter whether they are progressing.
   */
  const hasComparison = strengthSeries.length >= 2
  const previousScore = hasComparison ? strengthSeries[strengthSeries.length - 2].overall : currentScore
  const trend = currentScore - previousScore
  const trendPercent = previousScore > 0 ? (trend / previousScore) * 100 : 0

  // Get top 3 strongest muscles
  const topMuscles = [...strength.perMuscle]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)

  // Get values for sparkline
  const sparklineValues = strengthSeries.map(point => point.overall)

  const getTrendColor = (value: number) => {
    if (value > 0) return 'text-success'
    if (value < 0) return 'text-danger'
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
          <p className="eyebrow text-muted">Strength trend</p>
          <div className="mt-1 flex items-center gap-3">
            <div className="relative">
              <div className="h-16 w-16 rounded-full border-4 border-ink/10 flex items-center justify-center">
                <span className="ol-numeric-readout text-ink">
                  {Math.round(currentScore)}
                </span>
              </div>
              {hasComparison && (
                <div className="absolute -top-1 -right-1 h-6 w-6 rounded-full bg-ink/10 flex items-center justify-center">
                  <span className={`text-xs font-bold ${getTrendColor(trend)}`}>
                    {getTrendIcon(trend)}
                  </span>
                </div>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {hasComparison ? (
                  <>
                    <span className={`text-sm font-medium ${getTrendColor(trend)}`}>
                      {trend > 0 ? '+' : ''}{Math.round(trend)} ({trend > 0 ? '+' : ''}{Math.round(trendPercent)}%)
                    </span>
                    <span className="text-xs text-muted-deep">vs previous active day</span>
                  </>
                ) : (
                  <span className="text-xs text-muted-deep">First active day · no comparison yet</span>
                )}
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
          <Sparkline
            values={sparklineValues}
            ariaLabel={sparklineAccessibleName(
              `Overall strength score for ${scopeLabel}`,
              sparklineValues,
              'training days',
              (value) => String(Math.round(value)),
            )}
          />
        </div>
        
        <div className="mt-3">
          <p className="text-xs font-medium text-ink mb-2">Top muscles</p>
          <div className="grid grid-cols-3 gap-2">
            {topMuscles.map(muscle => (
              <div key={muscle.muscleGroupId} className="rounded-lg bg-ink/5 p-2">
                <div className="break-words text-xs leading-tight text-muted-deep">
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
