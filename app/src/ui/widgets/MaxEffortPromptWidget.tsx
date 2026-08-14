import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import {
  findMaxEffortPrompt,
  MAX_EFFORT_CONFIG,
  MAX_EFFORT_DAY_MS,
  type MaxEffortExerciseHistory,
} from '../../engines/maxEffort'
import { formatWeight } from '../../lib/units'
import { useRecovery, useSettings } from '../hooks'
import { DumbbellIcon } from '../icons'
import type { ExerciseSet } from '../../types'
import type { ReactNode } from 'react'

function CardShell({
  children,
  className = 'border-ink/10 bg-surface',
  ariaLabel,
}: {
  children: ReactNode
  className?: string
  ariaLabel?: string
}) {
  return (
    <div className={`rounded-card border p-4 ${className}`} aria-label={ariaLabel}>
      {children}
    </div>
  )
}

export function MaxEffortPromptWidget() {
  const settings = useSettings()
  const recovery = useRecovery()
  const prompt = useLiveQuery(async () => {
    if (!recovery) return null
    const now = Date.now()
    const sets = await db.exerciseSets
      .where('loggedAt')
      .aboveOrEqual(now - MAX_EFFORT_CONFIG.lookbackDays * MAX_EFFORT_DAY_MS)
      .toArray()
    const workoutExerciseIds = [...new Set(sets.map((set) => set.workoutExerciseId))]
    const workoutExercises = await db.workoutExercises.bulkGet(workoutExerciseIds)
    const workoutExerciseById = new Map(
      workoutExercises
        .filter((row): row is NonNullable<typeof row> => row != null)
        .map((row) => [row.id, row]),
    )
    const histories = new Map<string, {
      exercise: NonNullable<ReturnType<typeof getExercise>>
      attempts: Map<string, { sessionId: string; sets: ExerciseSet[] }>
    }>()

    for (const set of sets) {
      const workoutExercise = workoutExerciseById.get(set.workoutExerciseId)
      if (!workoutExercise) continue
      const exercise = getExercise(workoutExercise.exerciseId)
      if (!exercise) continue
      const history = histories.get(exercise.id) ?? {
        exercise,
        attempts: new Map(),
      }
      const attempt = history.attempts.get(workoutExercise.workoutId) ?? {
        sessionId: workoutExercise.workoutId,
        sets: [],
      }
      attempt.sets.push(set)
      history.attempts.set(workoutExercise.workoutId, attempt)
      histories.set(exercise.id, history)
    }

    const input: MaxEffortExerciseHistory[] = [...histories.values()].map((history) => ({
      exercise: history.exercise,
      attempts: [...history.attempts.values()],
    }))
    return findMaxEffortPrompt(input, recovery, {
      now,
      bodyweightKg: settings.bodyweightKg,
    })
  }, [recovery, settings.bodyweightKg])

  if (recovery === undefined || prompt === undefined) {
    return (
      <CardShell ariaLabel="Loading max-effort prompt">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow text-muted">Controlled top set</p>
            <p className="mt-1 text-sm text-muted-deep">Checking recovery and recent performance...</p>
          </div>
          <div className="h-10 w-10 animate-pulse rounded-full bg-ink/5" />
        </div>
      </CardShell>
    )
  }

  if (!prompt) {
    return (
      <CardShell>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="eyebrow text-muted">Controlled top set</p>
            <p className="mt-1 text-sm font-medium text-ink">No high-effort prompt yet</p>
            <p className="mt-1 text-xs leading-5 text-muted-deep">
              Keep logging consistent recent training without reaching failure, and let your primary muscles recover for a prompt to appear.
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink/5 text-muted">
            <DumbbellIcon className="h-5 w-5" />
          </div>
        </div>
      </CardShell>
    )
  }

  return (
    <CardShell className="border-accent/30 bg-focus">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow text-accent">Controlled top set</p>
          <h2 className="mt-1 truncate font-display text-xl text-ink">
            Consider {prompt.suggestedRepMin}-{prompt.suggestedRepMax} reps on {prompt.exerciseName}
          </h2>
          <p className="mt-1 text-sm text-muted">
            Current est. 1RM {formatWeight(prompt.currentEst1RMKg, settings.units)} · {Math.round(prompt.recoveryPct)}% recovered
          </p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
          <DumbbellIcon className="h-5 w-5" />
        </div>
      </div>
      <ul className="mt-3 flex flex-col gap-1 text-xs leading-5 text-muted-deep">
        {prompt.reasons.map((reason) => <li key={reason}>{reason}</li>)}
      </ul>
      <p className="mt-3 text-xs font-medium text-ink">
        Keep technique strict and stop if form changes. This is a suggestion, not a one-rep-max prescription.
      </p>
    </CardShell>
  )
}
