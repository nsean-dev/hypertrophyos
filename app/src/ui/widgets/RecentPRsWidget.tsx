import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import { findPRSetIds } from '../../engines/strength'
import { loadAnalyticsSets, useSettings } from '../hooks'
import type { DashboardAnalyticsScope } from '../../lib/analyticsScope'
import { MedalIcon } from '../icons'

interface RecentPRsWidgetProps {
  programId?: string | null
  scope?: DashboardAnalyticsScope
}

export function RecentPRsWidget({ programId, scope = 'all_workouts' }: RecentPRsWidgetProps = {}) {
  const settings = useSettings()
  const scopeLabel = scope === 'active_program' ? 'Active program' : 'All logged workouts'
  
  const recentPRs = useLiveQuery(async () => {
    const now = Date.now()
    const recentSets = await loadAnalyticsSets(programId, now - 30 * 24 * 60 * 60 * 1000) // Last 30 days

    // Get exercise map for sets
    const workoutExerciseIds = [...new Set(recentSets.map(s => s.workoutExerciseId))]
    const workoutExercises = await db.workoutExercises.bulkGet(workoutExerciseIds)
    const exerciseMap = new Map<string, string>()
    for (const we of workoutExercises) {
      if (we) exerciseMap.set(we.id, we.exerciseId)
    }

    // Find PR sets - group by exercise and call findPRSetIds for each
    const prSetIds = new Set<string>()
    
    // Group sets by exerciseId
    const setsByExercise = new Map<string, typeof recentSets>()
    for (const set of recentSets) {
      const exerciseId = exerciseMap.get(set.workoutExerciseId)
      if (!exerciseId) continue
      if (!setsByExercise.has(exerciseId)) {
        setsByExercise.set(exerciseId, [])
      }
      setsByExercise.get(exerciseId)!.push(set)
    }
    
    // Find PRs for each exercise
    for (const [exerciseId, exerciseSets] of setsByExercise) {
      const exercisePRs = findPRSetIds(
        exerciseSets,
        exerciseId,
        settings.bodyweightKg
        // cfg uses default STRENGTH_CONFIG
      )
      exercisePRs.forEach(id => prSetIds.add(id))
    }

    // Get PR sets with their exercise info
    const prSets = recentSets.filter(s => prSetIds.has(s.id))
    
    // Group by exercise and get the most recent PR for each
    const exercisePRs = new Map<string, { set: typeof prSets[0], est1RM: number, exerciseName: string }>()
    
    for (const set of prSets) {
      const exerciseId = exerciseMap.get(set.workoutExerciseId)
      if (!exerciseId) continue
      
      const exercise = getExercise(exerciseId)
      if (!exercise) continue
      
      // Calculate est1RM for this set
      const weight = set.weightKg || 0
      const reps = set.reps || 0
      const multiplier = set.multiplier || 1
      const est1RM = weight * multiplier * (1 + Math.min(reps, 12) / 30)
      
      const existing = exercisePRs.get(exerciseId)
      if (!existing || set.loggedAt > existing.set.loggedAt) {
        exercisePRs.set(exerciseId, { set, est1RM, exerciseName: exercise.name })
      }
    }
    
    // Convert to array and sort by recency
    return Array.from(exercisePRs.values())
      .sort((a, b) => b.set.loggedAt - a.set.loggedAt)
      .slice(0, 3) // Top 3 most recent PRs
  }, [settings.bodyweightKg, programId])

  if (!recentPRs || recentPRs.length === 0) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow text-muted">Recent PRs</p>
            <p className="mt-1 text-xs text-muted-deep">{scopeLabel}</p>
            <p className="mt-1 text-sm text-muted-deep">No recent personal records</p>
          </div>
          <div className="h-10 w-10 rounded-full bg-ink/5 flex items-center justify-center">
            <MedalIcon className="h-5 w-5 text-muted" />
          </div>
        </div>
      </div>
    )
  }

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp)
    const now = new Date()
    const diffDays = Math.floor((now.getTime() - timestamp) / (1000 * 60 * 60 * 24))
    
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
        <div className="h-10 w-10 rounded-full bg-amber-500/10 flex items-center justify-center">
          <MedalIcon className="h-5 w-5 text-amber-500" />
        </div>
      </div>

      <div className="mt-3 space-y-3">
        {recentPRs.map(({ set, est1RM, exerciseName }, index) => (
          <div key={set.id} className="flex items-center justify-between p-2 rounded-lg bg-ink/5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="h-6 w-6 rounded-full bg-amber-500/20 flex items-center justify-center">
                  <span className="text-xs font-bold text-amber-500">{index + 1}</span>
                </div>
                <p className="text-sm font-medium text-ink truncate">
                  {exerciseName}
                </p>
              </div>
              <p className="mt-1 text-xs text-muted-deep">
                {formatDate(set.loggedAt)} • {set.reps} reps × {formatWeight(set.weightKg || 0)}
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
    </div>
  )
}
