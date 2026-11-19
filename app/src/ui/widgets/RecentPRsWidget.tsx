import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import { STRENGTH_CONFIG } from '../../engines/strength'
import { findRecentPersonalRecords } from '../../lib/recentPRs'
import { loadAnalyticsSets, useSettings } from '../hooks'
import type { DashboardAnalyticsScope } from '../../lib/analyticsScope'
import { MedalIcon } from '../icons'
import LoadingState from '../LoadingState'
import EmptyState from '../EmptyState'

const RECENT_PR_WINDOW_DAYS = 30
const RECENT_PR_DISPLAY_LIMIT = 3

interface RecentPRsWidgetProps {
  programId?: string | null
  scope?: DashboardAnalyticsScope
}

export function RecentPRsWidget({ programId, scope = 'all_workouts' }: RecentPRsWidgetProps = {}) {
  const settings = useSettings()
  const scopeLabel = scope === 'active_program' ? 'Active program' : 'All logged workouts'
  
  const recentPRSnapshot = useLiveQuery(async () => {
    const now = Date.now()
    const minLoggedAt = now - RECENT_PR_WINDOW_DAYS * 24 * 60 * 60 * 1000
    // Load the complete selected scope so PR detection can compare against the all-time running
    // record. The 30-day window is only for which already-validated records we display.
    const sets = await loadAnalyticsSets(programId, undefined, now)

    // Get exercise map for sets
    const workoutExerciseIds = [...new Set(sets.map(s => s.workoutExerciseId))]
    const workoutExercises = await db.workoutExercises.bulkGet(workoutExerciseIds)
    const exerciseMap = new Map<string, string>()
    for (const we of workoutExercises) {
      if (we) exerciseMap.set(we.id, we.exerciseId)
    }
    const records = findRecentPersonalRecords(
      sets,
      exerciseMap,
      settings.bodyweightKg,
      minLoggedAt,
      RECENT_PR_DISPLAY_LIMIT,
      STRENGTH_CONFIG,
      now,
    )
    const visibleRecords = records.flatMap((record) => {
      const exercise = getExercise(record.exerciseId)
      if (!exercise) return []
      return [{ set: record.set, est1RM: record.est1RMKg, exerciseName: exercise.name }]
    })
    return { asOf: now, records: visibleRecords }
  }, [settings.bodyweightKg, programId])

  if (!recentPRSnapshot) {
    return (
      <LoadingState
        label="Loading recent personal records"
        variant="skeleton"
        title="Recent PRs"
        description={scopeLabel}
      />
    )
  }

  const { asOf, records: recentPRs } = recentPRSnapshot

  if (recentPRs.length === 0) {
    return (
      <EmptyState
        title="No recent personal records"
        description={`Log working sets to track new records · ${scopeLabel}.`}
      />
    )
  }

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp)
    const diffDays = Math.floor((asOf - timestamp) / (1000 * 60 * 60 * 24))
    
    if (diffDays === 0) return 'Today'
    if (diffDays === 1) return 'Yesterday'
    if (diffDays < 7) return `${diffDays} days ago`
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }

  const formatWeight = (kg: number) => {
    if (settings.units === 'lb') {
      const lbs = kg * 2.20462
      return `${Math.round(lbs)} lb`
    }
    return `${Math.round(kg)} kg`
  }

  const formatLoggedLoad = (weightKg: number | null) =>
    weightKg != null && weightKg > 0 ? formatWeight(weightKg) : 'bodyweight'

  return (
    <div className="rounded-card border border-ink/10 bg-surface p-4">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <p className="eyebrow text-muted">Recent PRs</p>
          <p className="mt-1 text-xs text-muted-deep">{scopeLabel}</p>
          <p className="mt-1 text-sm text-muted-deep">
            {recentPRs.length} personal record{recentPRs.length !== 1 ? 's' : ''} set
          </p>
        </div>
        <div className="h-10 w-10 rounded-full bg-warning/10 flex items-center justify-center">
          <MedalIcon className="h-5 w-5 text-warning" />
        </div>
      </div>

      <div className="mt-3 space-y-3">
        {recentPRs.map(({ set, est1RM, exerciseName }, index) => (
          <div key={set.id} className="flex items-center justify-between gap-3 p-2 rounded-lg bg-ink/5">
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <div className="h-6 w-6 rounded-full bg-warning/20 flex items-center justify-center">
                  <span className="text-xs font-bold text-warning">{index + 1}</span>
                </div>
                <p className="min-w-0 flex-1 wrap-break-word text-sm font-medium text-ink">
                  {exerciseName}
                </p>
              </div>
              <p className="mt-1 text-xs text-muted-deep">
                {formatDate(set.loggedAt)} • {set.reps} reps × {formatLoggedLoad(set.weightKg)}
              </p>
            </div>
            <div className="shrink-0">
              <div className="text-sm font-bold text-ink">
                {formatWeight(est1RM)}
              </div>
              <div className="text-xs text-muted-deep text-right">
                est. 1RM
              </div>
            </div>
          </div>
        ))}
      </div>

      {recentPRs.length === RECENT_PR_DISPLAY_LIMIT && (
        <p className="mt-3 text-xs text-muted-deep">
          Only the {RECENT_PR_DISPLAY_LIMIT} most recent personal records are shown; additional records are omitted.
        </p>
      )}
    </div>
  )
}
