import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import { setSegmentsBySet } from '../../db/operations'
import { useSettings, useExercise1RMSeries, usePlanConfig } from '../../ui/hooks'
import { kgToDisplay } from '../../lib/units'
import { formatActivityDuration } from '../../lib/activity'
import { filterSetsAt, isWorkoutVisibleAt } from '../../lib/historyTime'
import { effectiveSetType, SET_TYPE_LABELS } from '../../lib/setType'
import { summarizeExerciseHistory } from '../../lib/exerciseHistory'
import { effectiveRepCredit } from '../../lib/reps'
import { setEst1RM, findPRSetIds, estimateRepMaxes, STRENGTH_CONFIG } from '../../engines/strength'
import { GENERATOR_CONFIG, loadingConstraintsForExercise } from '../../engines/generator'
import { recommendProgression } from '../../engines/progression'
import TrendChart from '../../ui/TrendChart'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'
import type { ExerciseSet } from '../../types'
import { Button } from '../../ui'

interface Session {
  date: number
  workoutName: string
  targetSets: number | null
  targetReps: number | null
  targetWeightKg: number | null
  sets: ExerciseSet[]
}

export default function ExerciseHistory() {
  const { exerciseId } = useParams()
  const navigate = useNavigate()
  const settings = useSettings()
  const plan = usePlanConfig()
  const exercise = exerciseId ? getExercise(exerciseId) : undefined

  const sessions = useLiveQuery(async () => {
    if (!exerciseId) return []
    const now = Date.now()
    const wes = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray()
    const out: Session[] = []
    for (const we of wes) {
      const queriedSets = await db.exerciseSets.where('workoutExerciseId').equals(we.id).sortBy('setIndex')
      const sets = filterSetsAt(queriedSets, now)
      if (sets.length === 0) continue
      const workout = await db.workouts.get(we.workoutId)
      if (workout && !isWorkoutVisibleAt(workout, now)) continue
      out.push({
        date: workout?.completedAt ?? workout?.startedAt ?? sets[0].loggedAt,
        workoutName: workout?.name ?? 'Workout',
        targetSets: we.targetSets,
        targetReps: we.targetReps,
        targetWeightKg: we.targetWeightKg,
        sets,
      })
    }
    return out.sort((a, b) => b.date - a.date)
  }, [exerciseId])
  const segmentsBySet = useLiveQuery(async () => {
    if (sessions == null) return undefined
    return setSegmentsBySet(
      sessions.flatMap((session) => session.sets.map((set) => set.id)),
    )
  }, [sessions])

  const [weeks, setWeeks] = useState(26)
  const series = useExercise1RMSeries(exerciseId, weeks)

  if (!exercise) {
    return (
      <EmptyState
        title="Exercise not found"
        description="This exercise is no longer available. Return to the library and choose another one."
        action={(
          <Button
            size="sm"
            type="button"
            onClick={() => navigate('/library')}>
            Open exercise library
          </Button>
        )}
      />
    )
  }
  if (sessions === undefined || segmentsBySet === undefined) {
    return <LoadingState label="Loading exercise history" />
  }
  const list = sessions
  const loggedSets = list.flatMap((s) => s.sets)
  const prIds = findPRSetIds(loggedSets, exercise.id, settings.bodyweightKg)
  const repMaxes = estimateRepMaxes(loggedSets, exercise.id, settings.bodyweightKg)
  const metrics = summarizeExerciseHistory(loggedSets, exercise.id, {
    bodyweightKg: settings.bodyweightKg,
    asOf: Date.now(),
    segmentsBySet,
  })
  const e1 = (v: number) => `${Number(kgToDisplay(v, settings.units).toFixed(1))} ${settings.units}`
  const volume = (v: number) => `${Number(kgToDisplay(v, settings.units).toFixed(0))} ${settings.units}-reps`
  // A newer timed-only workout must not replace the last rep-based progression session.
  const progressionSession = list.reduce<{
    session: Session
    workingSets: ExerciseSet[]
    latestAt: number
  } | null>((latest, session) => {
    const workingSets = session.sets.filter((set) => effectiveRepCredit(set) > 0)
    if (workingSets.length === 0) return latest
    const latestAt = workingSets.reduce((max, set) => Math.max(max, set.loggedAt), 0)
    return latest && latest.latestAt >= latestAt
      ? latest
      : { session, workingSets, latestAt }
  }, null)
  const topWeightKg = progressionSession?.workingSets.reduce(
    (max, set) => Math.max(max, set.weightKg ?? 0),
    0,
  ) ?? 0
  const repRange = GENERATOR_CONFIG.repRanges[plan.goal]
  const loading = loadingConstraintsForExercise(plan, exercise)
  const nextProgression = progressionSession
    ? recommendProgression({
        prescription: {
          sets: progressionSession.session.targetSets ?? Math.max(1, progressionSession.workingSets.length),
          reps: progressionSession.session.targetReps ?? repRange[0],
          weightKg: progressionSession.session.targetWeightKg ?? (topWeightKg > 0 ? topWeightKg : null),
          repRange,
        },
        performance: progressionSession.session.sets.filter(
          (set) => set.isWarmup || effectiveRepCredit(set) > 0,
        ),
        mode: plan.goal === 'strength' ? 'weight_first' : 'reps_first',
        loading,
      })
    : null
  const nextTarget = nextProgression
    ? `${nextProgression.targetSets} x ${nextProgression.targetReps}${
        nextProgression.targetWeightKg != null
          ? ` @ ${Number(kgToDisplay(nextProgression.targetWeightKg, settings.units).toFixed(1))} ${settings.units}`
          : ''
      }`
    : null

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <Button
        variant="ghost"
        size="sm"
        radius="md"
        className="self-start"
        onClick={() => navigate(-1)}
      >
        Back
      </Button>
      <h1 className="ol-screen-title text-ink">{exercise.name}</h1>
      <p className="-mt-2 text-xs text-muted-deep">{list.length} logged workouts</p>

      <TrendChart title="Est. 1RM trend" series={series} weeks={weeks} onWeeks={setWeeks} format={e1} />

      {repMaxes.oneRmKg > 0 && (
        <section className="ol-card p-3" aria-label="Estimated rep maxes">
          <div className="flex items-baseline justify-between">
            <p className="eyebrow">Best estimated rep maxes</p>
            <p className="text-xs text-muted-deep">From best logged set</p>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-lg bg-surface-2 px-2 py-2">
              <p className="text-xs text-muted-deep">1RM</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{e1(repMaxes.oneRmKg)}</p>
            </div>
            <div className="rounded-lg bg-surface-2 px-2 py-2">
              <p className="text-xs text-muted-deep">3RM</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{e1(repMaxes.threeRmKg)}</p>
            </div>
            <div className="rounded-lg bg-surface-2 px-2 py-2">
              <p className="text-xs text-muted-deep">10RM</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{e1(repMaxes.tenRmKg)}</p>
            </div>
          </div>
        </section>
      )}

      {metrics.totalSets > 0 && (
        <section className="ol-card p-3" aria-label="Exercise history metrics">
          <div className="flex items-baseline justify-between">
            <p className="eyebrow">Exercise metrics</p>
            <p className="text-xs text-muted-deep">Full reps · working sets</p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-lg bg-surface-2 px-2 py-2">
              <p className="text-xs text-muted-deep">Total volume</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{volume(metrics.totalVolumeKg)}</p>
            </div>
            <div className="rounded-lg bg-surface-2 px-2 py-2">
              <p className="text-xs text-muted-deep">Best set volume</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{volume(metrics.bestSetVolumeKg)}</p>
            </div>
            <div className="rounded-lg bg-surface-2 px-2 py-2">
              <p className="text-xs text-muted-deep">Heaviest weight</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">
                {metrics.heaviestWeightKg > 0 ? e1(metrics.heaviestWeightKg) : '—'}
              </p>
            </div>
            <div className="rounded-lg bg-surface-2 px-2 py-2">
              <p className="text-xs text-muted-deep">Total reps</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{metrics.totalReps}</p>
            </div>
            <div className="rounded-lg bg-surface-2 px-2 py-2">
              <p className="text-xs text-muted-deep">Best set reps</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{metrics.bestSetReps}</p>
            </div>
            <div className="rounded-lg bg-surface-2 px-2 py-2">
              <p className="text-xs text-muted-deep">Total sets</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{metrics.totalSets}</p>
            </div>
          </div>
        </section>
      )}

      {nextProgression && nextTarget && (
        <div className="ol-card p-3">
          <p className="eyebrow">Next target</p>
          <p className="mt-1 text-sm font-semibold text-ink">{nextTarget}</p>
          <p className="mt-1 text-xs text-muted-deep">{nextProgression.reasons.join(' ')}</p>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState
          title="No history for this exercise yet"
          description="Log this exercise in a workout to start building its history."
          action={(
            <Button
              size="sm"
              type="button"
              onClick={() => navigate('/')}>
              Open Workout
            </Button>
          )}
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((s, i) => {
            const working = s.sets.filter((x) => effectiveRepCredit(x) > 0)
            // reduce, not Math.max(...spread): a session with tens of thousands of
            // imported sets would blow the argument-count limit and throw RangeError.
            const topWeight = working.reduce((m, x) => Math.max(m, x.weightKg ?? 0), 0)
            const best1RM = working.reduce(
              (m, x) => Math.max(m, setEst1RM(x, exercise.id, settings.bodyweightKg, STRENGTH_CONFIG)),
              0,
            )
            const isPR = s.sets.some((x) => prIds.has(x.id))
            return (
              <li key={i} className="rounded-xl border border-ink/[0.07] bg-surface p-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium">
                    {s.workoutName}
                    {isPR && <span className="ml-1.5 text-warning" title="Personal record">PR</span>}
                  </span>
                  <span className="text-xs text-muted-deep">{new Date(s.date).toLocaleDateString()}</span>
                </div>
                {best1RM > 0 && (
                  <p className="mt-0.5 text-xs text-muted-deep">
                    Est. 1RM {Number(kgToDisplay(best1RM, settings.units).toFixed(1))} {settings.units}
                  </p>
                )}
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {s.sets.map((x) => {
                    const note = x.note?.trim()
                    return (
                      <span
                        key={x.id}
                        className={`max-w-full whitespace-pre-wrap break-words rounded-md px-2 py-0.5 text-xs ${
                          x.isWarmup
                            ? 'bg-warning/10 text-warning/80'
                            : effectiveRepCredit(x) > 0 && x.weightKg === topWeight && topWeight > 0
                              ? 'bg-success/15 text-success'
                              : 'bg-surface-2 text-muted'
                        }`}
                      >
                        {x.durationS != null
                          ? `${formatActivityDuration(x.durationS)} timed`
                          : `${x.reps ?? '—'}${x.partialReps != null ? ` +${x.partialReps} partial` : ''}${
                              x.weightKg != null && x.weightKg > 0
                                ? ` x ${Number(kgToDisplay(x.weightKg, settings.units).toFixed(1))}`
                                : ''
                            }`}
                        {effectiveSetType(x) !== 'normal' && effectiveSetType(x) !== 'warmup' && x.durationS == null
                          ? ` · ${SET_TYPE_LABELS[effectiveSetType(x)]}`
                          : ''}
                        {x.distanceM != null ? ` · ${x.distanceM} m` : ''}
                        {x.incline != null ? ` · ${x.incline}%` : ''}
                        {x.resistance != null ? ` · resistance ${x.resistance}` : ''}
                        {note ? ` · ${note}` : ''}
                      </span>
                    )
                  })}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
