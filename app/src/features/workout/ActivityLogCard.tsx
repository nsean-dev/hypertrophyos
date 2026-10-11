import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import { deleteSet, logSet, removeWorkoutExercise, updateSet } from '../../db/operations'
import {
  activityDurationFromInput,
  activityModeForExercise,
  activityModeForWorkoutExercise,
  formatActivityDuration,
  type ActivityMode,
} from '../../lib/activity'
import { parseNonNegative } from '../../lib/num'
import { Button } from '../../ui'
import { reportError, surface } from '../../ui/errors'
import type { ExerciseSet, WorkoutExercise } from '../../types'
import ExerciseFeedbackControl from '../library/ExerciseFeedbackControl'
import WarmupVisibilityToggle from './WarmupVisibilityToggle'
import ExerciseRemovalConfirmation from './ExerciseRemovalConfirmation'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'

interface ActivityLogCardProps {
  we: WorkoutExercise
  onSetLogged: (restSeconds?: number | null) => void
  onPrevious?: () => void
  onNext?: () => void
  isFirst?: boolean
  isLast?: boolean
}

function durationForRound(we: WorkoutExercise, roundIndex: number): number | null {
  const scheduled = we.roundDurationsS?.[roundIndex]
  if (typeof scheduled === 'number' && Number.isFinite(scheduled) && scheduled > 0) {
    return Math.max(1, Math.round(scheduled))
  }
  if (typeof we.targetDurationS === 'number' && Number.isFinite(we.targetDurationS) && we.targetDurationS > 0) {
    return Math.max(1, Math.round(we.targetDurationS))
  }
  return null
}

function restForRound(we: WorkoutExercise, roundIndex: number): number | null {
  const scheduled = we.roundRestSeconds?.[roundIndex]
  if (typeof scheduled === 'number' && Number.isFinite(scheduled) && scheduled >= 0) {
    return Math.max(0, Math.round(scheduled))
  }
  return we.restSeconds
}

export default function ActivityLogCard({
  we,
  onSetLogged,
  onPrevious,
  onNext,
  isFirst = false,
  isLast = false,
}: ActivityLogCardProps) {
  const exercise = getExercise(we.exerciseId)
  const mode = exercise ? activityModeForWorkoutExercise(exercise, we) : null
  const sets = useLiveQuery(
    () => db.exerciseSets.where('workoutExerciseId').equals(we.id).sortBy('setIndex'),
    [we.id],
  )
  const rows = sets ?? []
  const loggedRounds = rows.filter((set) => !set.isWarmup).length
  const setsLoaded = sets != null
  const nextTargetDurationS = durationForRound(we, loggedRounds)
  const nextTargetDurationValue = nextTargetDurationS?.toString() ?? ''
  const [duration, setDuration] = useState(nextTargetDurationValue)
  const [distance, setDistance] = useState('')
  const [incline, setIncline] = useState('')
  const [resistance, setResistance] = useState('')
  const [note, setNote] = useState('')
  const [warmup, setWarmup] = useState(false)
  const [showWarmups, setShowWarmups] = useState(true)
  const [timerRunning, setTimerRunning] = useState(false)
  const [timerRemaining, setTimerRemaining] = useState(0)
  const timerRemainingRef = useRef(0)
  const timerDeadlineRef = useRef<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const autoAdvancedAfterCompletion = useRef(false)
  const saveLock = useRef(false)
  const [saving, setSaving] = useState(false)
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false)
  const [removingExercise, setRemovingExercise] = useState(false)
  const removeLock = useRef(false)
  const removeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!timerRunning) return
    const interval = window.setInterval(() => {
      const deadline = timerDeadlineRef.current
      const next = deadline == null
        ? timerRemainingRef.current
        : Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      timerRemainingRef.current = next
      setTimerRemaining(next)
      if (next === 0) {
        timerDeadlineRef.current = null
        setTimerRunning(false)
      }
    }, 1000)
    return () => window.clearInterval(interval)
  }, [timerRunning])

  useEffect(() => {
    if (!setsLoaded) return
    // oxlint-disable-next-line react/set-state-in-effect -- syncs the duration draft from rounds loaded from the database
    setDuration(nextTargetDurationValue)
  }, [loggedRounds, setsLoaded, we.id, nextTargetDurationValue])

  useEffect(() => {
    if (rows.length === 0 && removeConfirmOpen) {
      removeButtonRef.current?.focus()
      // oxlint-disable-next-line react/set-state-in-effect -- clears the confirmation when its logged rows disappear
      setRemoveConfirmOpen(false)
    }
  }, [removeConfirmOpen, rows.length])

  if (!exercise || mode == null) return null
  const lastWorking = [...rows].reverse().find((set) => !set.isWarmup)
  const hasWarmups = rows.some((set) => set.isWarmup)
  const visibleRows = showWarmups ? rows : rows.filter((set) => !set.isWarmup)
  const plannedRounds =
    typeof we.targetSets === 'number' && Number.isFinite(we.targetSets) && we.targetSets > 0
      ? Math.round(we.targetSets)
      : null
  const remainingRounds = plannedRounds == null ? null : Math.max(0, plannedRounds - loggedRounds)
  const isCardio = mode === 'cardio'
  const isStrengthTimedInterval =
    mode === 'timed' &&
    activityModeForExercise(exercise) == null &&
    typeof we.targetDurationS === 'number' &&
    Number.isFinite(we.targetDurationS) &&
    we.targetDurationS > 0
  const activityLabel = isCardio ? 'Cardio' : isStrengthTimedInterval ? 'Timed interval' : 'Timed'
  const selectionReasons = we.selectionReasons ?? []
  const nextRestSeconds = restForRound(we, loggedRounds)
  const roundDurationSchedule = we.roundDurationsS?.length
    ? ` · schedule ${we.roundDurationsS.join(' / ')}s`
    : ''

  function clearError() {
    if (error) setError(null)
  }

  async function removeExercise() {
    if (removeLock.current || saveLock.current) return
    removeLock.current = true
    setRemovingExercise(true)
    try {
      await removeWorkoutExercise(we.id)
    } catch (err) {
      reportError(err, 'Could not remove exercise')
    } finally {
      removeLock.current = false
      setRemovingExercise(false)
    }
  }

  function requestRemoveExercise() {
    if (saveLock.current) return
    if (rows.length > 0) {
      setRemoveConfirmOpen(true)
      return
    }
    void removeExercise()
  }

  function cancelRemoveExercise() {
    setRemoveConfirmOpen(false)
    removeButtonRef.current?.focus()
  }

  function startOrPauseTimer() {
    const entered = activityDurationFromInput(parseNonNegative(duration))
    const currentRemaining = timerDeadlineRef.current == null
      ? timerRemainingRef.current
      : Math.max(0, Math.ceil((timerDeadlineRef.current - Date.now()) / 1000))
    if (entered == null && currentRemaining <= 0) {
      setError('Enter a positive duration in seconds before starting the timer. No activity was saved.')
      return
    }
    clearError()
    if (timerRunning) {
      timerRemainingRef.current = currentRemaining
      setTimerRemaining(currentRemaining)
      timerDeadlineRef.current = null
      setTimerRunning(false)
      return
    }
    const next = currentRemaining > 0 ? currentRemaining : entered ?? 0
    timerRemainingRef.current = next
    setTimerRemaining(next)
    timerDeadlineRef.current = Date.now() + next * 1000
    setTimerRunning(true)
  }

  function resetTimer() {
    timerDeadlineRef.current = null
    timerRemainingRef.current = 0
    setTimerRunning(false)
    setTimerRemaining(0)
  }

  async function add() {
    if (saveLock.current) return
    const durationS = activityDurationFromInput(parseNonNegative(duration))
    if (durationS == null) {
      setError('Enter a positive duration before logging this activity. No activity was saved.')
      return
    }
    setError(null)
    const cleanNote = note.trim()
    saveLock.current = true
    setSaving(true)
    try {
      await logSet(we.id, {
        reps: null,
        weightKg: null,
        durationS,
        distanceM: isCardio ? parseNonNegative(distance) : null,
        incline: isCardio ? parseNonNegative(incline) : null,
        resistance: isCardio ? parseNonNegative(resistance) : null,
        isWarmup: warmup,
        multiplier: 1,
        rir: null,
        hitFailure: false,
        note: cleanNote || null,
      })
    } catch (err) {
      reportError(err, 'Could not log activity', { label: 'Retry', onClick: () => void add() })
      return
    } finally {
      saveLock.current = false
      setSaving(false)
    }
    setDuration(durationForRound(we, warmup ? loggedRounds : loggedRounds + 1)?.toString() ?? '')
    setDistance('')
    setIncline('')
    setResistance('')
    setNote('')
    setWarmup(false)
    resetTimer()
    if (!warmup) {
      onSetLogged(restForRound(we, loggedRounds))
      const completesPrescription =
        plannedRounds != null &&
        loggedRounds < plannedRounds &&
        loggedRounds + 1 >= plannedRounds
      if (completesPrescription && onNext && !isLast && !autoAdvancedAfterCompletion.current) {
        autoAdvancedAfterCompletion.current = true
        onNext()
      }
    }
  }

  function prefillFromLast() {
    if (!lastWorking) return
    setDuration(lastWorking.durationS != null ? String(lastWorking.durationS) : '')
    setDistance(lastWorking.distanceM != null ? String(lastWorking.distanceM) : '')
    setIncline(lastWorking.incline != null ? String(lastWorking.incline) : '')
    setResistance(lastWorking.resistance != null ? String(lastWorking.resistance) : '')
    setNote(lastWorking.note ?? '')
    resetTimer()
    clearError()
  }

  return (
    <div className={we.isFocus ? 'rounded-card border border-accent/40 bg-focus' : 'ol-card'}>
      <div className="flex items-start justify-between gap-2 border-b border-ink/[0.07] px-3 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {we.isFocus && (
              <span className="shrink-0 rounded-sm bg-brand/20 px-1.5 py-0.5 text-eyebrow font-bold uppercase tracking-wide text-ink">
                Focus
              </span>
            )}
            {we.supersetGroup != null && (
              <span
                title="Superset group"
                className="shrink-0 rounded-sm bg-surface-2 px-1.5 py-0.5 text-eyebrow font-bold uppercase tracking-wide text-muted"
              >
                S{we.supersetGroup}
              </span>
            )}
            <Link
              to={`/library/${exercise.id}`}
              className="inline-flex min-h-11 min-w-0 flex-1 items-center wrap-break-word text-sm font-semibold text-ink"
            >
              {exercise.name}
            </Link>
          </div>
          <p className="text-xs capitalize text-muted-deep">
            {activityLabel} activity · {exercise.equipment ?? 'bodyweight'}
            {we.targetSets != null && (
              <span className="text-accent normal-case">
                {' · '}
                {plannedRounds ?? we.targetSets} {(plannedRounds ?? we.targetSets) === 1 ? 'round' : 'rounds'}
              </span>
            )}
            {isStrengthTimedInterval && (
              <span className="text-accent normal-case">
                {' · target '}
                {nextTargetDurationS}s{roundDurationSchedule}
                {nextRestSeconds != null && ` · rest ${nextRestSeconds}s`}
              </span>
            )}
          </p>
          {exercise.note && (
            <p className="mt-1 text-xs leading-5 text-accent/90">
              <span className="font-semibold">Exercise note:</span> {exercise.note}
            </p>
          )}
          {plannedRounds != null && (
            <p className="ol-secondary mt-1 text-muted-deep" aria-live="polite">
              {loggedRounds} of {plannedRounds} {plannedRounds === 1 ? 'round' : 'rounds'} logged ·{' '}
              {remainingRounds} remaining
            </p>
          )}
          {selectionReasons.length > 0 && (
            <details className="mt-2 rounded-lg bg-base-deep px-2.5 py-2">
              <summary className="cursor-pointer text-eyebrow font-semibold uppercase text-accent">
                Why this exercise?
              </summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-5 text-muted-deep">
                {selectionReasons.map((reason) => <li key={reason}>{reason}</li>)}
              </ul>
            </details>
          )}
        </div>
        <Button
          variant="tertiary"
          size="none"
          radius="md"
          type="button"
          ref={removeButtonRef}
          onClick={requestRemoveExercise}
          className="shrink-0 text-xs"
          disabled={!setsLoaded || saving || removingExercise}
          title={!setsLoaded ? 'Checking logged activity...' : undefined}
        >
          Remove
        </Button>
      </div>

      {removeConfirmOpen && rows.length > 0 && (
        <ExerciseRemovalConfirmation
          exerciseName={exercise.name}
          description={`This permanently removes ${rows.length} logged ${rows.length === 1 ? 'activity entry' : 'activity entries'}${rows.some((set) => set.isWarmup) ? ', including warm-up rows' : ''} from this workout.`}
          confirmLabel="Remove exercise and entries"
          busy={removingExercise}
          disabled={saving}
          onCancel={cancelRemoveExercise}
          onConfirm={() => void removeExercise()}
        />
      )}

      {rows.length > 0 && (
        <div className="px-3 py-2">
          {hasWarmups && (
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="ol-secondary text-muted-deep">
                {showWarmups ? 'Warm-up rows shown' : 'Warm-up rows hidden'}
              </span>
              <WarmupVisibilityToggle showWarmups={showWarmups} onChange={setShowWarmups} />
            </div>
          )}
          {visibleRows.length > 0 ? (
            <div className="divide-y divide-ink/[0.07]">
              {visibleRows.map((set, index) => (
                <ActivitySetRow
                  key={set.id}
                  mode={mode}
                  index={index}
                  set={set}
                  exerciseName={exercise.name}
                />
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-deep">Warm-up rows are hidden.</p>
          )}
        </div>
      )}

      <fieldset disabled={saving || !setsLoaded} aria-busy={saving} className="min-w-0 border-t border-ink/[0.07] px-3 py-2.5">
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs text-muted-deep">
            Duration (seconds)
            <input
              aria-label={`Duration for ${exercise.name} in seconds`}
              value={duration}
              onChange={(event) => {
                setDuration(event.target.value)
                clearError()
              }}
              inputMode="numeric"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              placeholder={nextTargetDurationValue || 'e.g. 60'}
                className="mt-1 w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
              />
            </label>
          {isCardio && (
            <label className="text-xs text-muted-deep">
              Distance (meters)
              <input
                aria-label={`Distance for ${exercise.name} in meters`}
                value={distance}
                onChange={(event) => setDistance(event.target.value)}
                inputMode="decimal"
                enterKeyHint="done"
                onKeyDown={dismissNumericKeyboardOnEnter}
                placeholder="optional"
                className="mt-1 w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
              />
            </label>
          )}
          {isCardio && (
            <label className="text-xs text-muted-deep">
              Incline (percent)
              <input
                aria-label={`Incline for ${exercise.name} in percent`}
                value={incline}
                onChange={(event) => setIncline(event.target.value)}
                inputMode="decimal"
                enterKeyHint="done"
                onKeyDown={dismissNumericKeyboardOnEnter}
                placeholder="optional"
                className="mt-1 w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
              />
            </label>
          )}
          {isCardio && (
            <label className="text-xs text-muted-deep">
              Resistance
              <input
                aria-label={`Resistance for ${exercise.name}`}
                value={resistance}
                onChange={(event) => setResistance(event.target.value)}
                inputMode="decimal"
                enterKeyHint="done"
                onKeyDown={dismissNumericKeyboardOnEnter}
                placeholder="optional"
                className="mt-1 w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
              />
            </label>
          )}
          <label className="text-xs text-muted-deep sm:col-span-2">
            Note (optional)
            <input
              aria-label={`Note for ${exercise.name} activity`}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Technique cue or activity context"
              className="mt-1 w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
            />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="ol-numeric-readout rounded-lg bg-base-deep px-3 py-2 font-mono text-ink">
            {formatActivityDuration(timerRemaining)}
          </span>
          <Button
            variant="outline"
            size="xs"
            radius="lg"
            type="button"
            onClick={startOrPauseTimer}
          >
            {timerRunning ? 'Pause timer' : timerRemaining > 0 ? 'Resume timer' : 'Start timer'}
          </Button>
          <Button
            variant="outline"
            size="xs"
            radius="lg"
            type="button"
            onClick={resetTimer}
            disabled={timerRemaining === 0 && !timerRunning}
          >
            Reset timer
          </Button>
          <span className="ol-secondary text-muted-deep">
            {isStrengthTimedInterval
              ? 'Timer starts from the target; logging uses the actual duration.'
              : 'Timer is optional; logging uses the entered duration.'}
          </span>
        </div>

        {/*
          * role="alert" so the refusal is announced. This message is the ONLY signal that a tap did
          * nothing - the duration was rejected and no activity was saved. Drawn but not announced,
          * a press that logged nothing is indistinguishable from one that worked.
          */}
        {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}

        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="xs"
              radius="lg"
              type="button"
              onClick={prefillFromLast}
              disabled={!lastWorking}
            >
              Copy last
            </Button>
            <label className="flex items-center gap-1.5 text-xs text-muted-deep">
              <input
                type="checkbox"
                checked={warmup}
                onChange={(event) => setWarmup(event.target.checked)}
                aria-label={`Warm-up for ${exercise.name} activity`}
                className="h-4 w-4 accent-brand"
              />
              Warm-up
            </label>
          </div>
          <Button
            variant="primary"
            size="md"
            radius="lg"
            type="button"
            onClick={add}
            aria-label={`Log ${activityLabel} for ${exercise.name}`}
          >
            Log {activityLabel}
          </Button>
        </div>
      </fieldset>
      <ExerciseFeedbackControl exerciseId={exercise.id} exerciseName={exercise.name} compact />

      {onPrevious && onNext && (
        <div className="grid grid-cols-2 gap-3 px-3 pb-3">
          <Button
            variant={isFirst ? 'outline' : 'secondary'}
            size="md"
            radius="card"
            type="button"
            onClick={onPrevious}
            disabled={isFirst || saving}
            className="w-full"
          >
            ← Previous exercise
          </Button>
          <Button
            variant={isLast ? 'outline' : 'secondary'}
            size="md"
            radius="card"
            type="button"
            onClick={onNext}
            disabled={isLast || saving}
            className="w-full"
          >
            Next exercise →
          </Button>
        </div>
      )}
    </div>
  )
}

function ActivitySetRow({
  mode,
  index,
  set,
  exerciseName,
}: {
  mode: ActivityMode
  index: number
  set: ExerciseSet
  exerciseName: string
}) {
  const isCardio = mode === 'cardio'
  return (
    <div className="min-w-0 py-2 tabular-nums">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className={`text-xs ${set.isWarmup ? 'text-brand' : 'text-muted'}`}>
          {set.isWarmup ? 'W' : `Set ${index + 1}`}
        </span>
        <button
          type="button"
          onClick={() => surface(deleteSet(set.id), 'Could not delete activity', () => deleteSet(set.id))}
          className="h-11 w-11 shrink-0 text-xs text-muted-deep hover:text-danger"
          aria-label={`Delete set ${index + 1} for ${exerciseName}`}
        >
          x
        </button>
      </div>
      <div className={`grid min-w-0 gap-2 ${isCardio ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1'}`}>
        <label className="min-w-0 text-xs text-muted-deep">
          Duration (s)
          <input
            defaultValue={set.durationS ?? ''}
            onBlur={(event) => {
              const entered = parseNonNegative(event.target.value)
              if (entered === (set.durationS ?? null)) return
              const patch = { durationS: activityDurationFromInput(entered) }
              void surface(updateSet(set.id, patch), 'Could not save activity', () => updateSet(set.id, patch))
            }}
            inputMode="numeric"
            enterKeyHint="done"
            onKeyDown={dismissNumericKeyboardOnEnter}
            aria-label={`Duration for ${exerciseName} set ${index + 1}`}
            className="mt-1 w-full min-w-0 rounded-md border border-transparent bg-base-deep px-2 py-1 text-sm text-ink focus:border-ink/10"
          />
        </label>
        {isCardio && (
          <>
            <label className="min-w-0 text-xs text-muted-deep">
              Distance (m)
              <input
                defaultValue={set.distanceM ?? ''}
                onBlur={(event) => {
                  const patch = { distanceM: parseNonNegative(event.target.value) }
                  void surface(updateSet(set.id, patch), 'Could not save activity', () => updateSet(set.id, patch))
                }}
                inputMode="decimal"
                enterKeyHint="done"
                onKeyDown={dismissNumericKeyboardOnEnter}
                aria-label={`Distance for ${exerciseName} set ${index + 1}`}
                className="mt-1 w-full min-w-0 rounded-md border border-transparent bg-base-deep px-2 py-1 text-sm text-ink focus:border-ink/10"
              />
            </label>
            <label className="min-w-0 text-xs text-muted-deep">
              Incline
              <input
                defaultValue={set.incline ?? ''}
                onBlur={(event) => {
                  const patch = { incline: parseNonNegative(event.target.value) }
                  void surface(updateSet(set.id, patch), 'Could not save activity', () => updateSet(set.id, patch))
                }}
                inputMode="decimal"
                enterKeyHint="done"
                onKeyDown={dismissNumericKeyboardOnEnter}
                aria-label={`Incline for ${exerciseName} set ${index + 1}`}
                className="mt-1 w-full min-w-0 rounded-md border border-transparent bg-base-deep px-2 py-1 text-sm text-ink focus:border-ink/10"
              />
            </label>
            <label className="min-w-0 text-xs text-muted-deep">
              Resistance
              <input
                defaultValue={set.resistance ?? ''}
                onBlur={(event) => {
                  const patch = { resistance: parseNonNegative(event.target.value) }
                  void surface(updateSet(set.id, patch), 'Could not save activity', () => updateSet(set.id, patch))
                }}
                inputMode="decimal"
                enterKeyHint="done"
                onKeyDown={dismissNumericKeyboardOnEnter}
                aria-label={`Resistance for ${exerciseName} set ${index + 1}`}
                className="mt-1 w-full min-w-0 rounded-md border border-transparent bg-base-deep px-2 py-1 text-sm text-ink focus:border-ink/10"
              />
            </label>
          </>
        )}
        <label className="col-span-full min-w-0 text-xs text-muted-deep">
          Note
          <input
            defaultValue={set.note ?? ''}
            onBlur={(event) => {
              const patch = { note: event.target.value.trim() || null }
              void surface(updateSet(set.id, patch), 'Could not save activity', () => updateSet(set.id, patch))
            }}
            aria-label={`Note for ${exerciseName} set ${index + 1}`}
            placeholder="Optional note"
            className="mt-1 w-full min-w-0 rounded-md border border-transparent bg-base-deep px-2 py-1 text-xs text-ink focus:border-ink/10"
          />
        </label>
      </div>
    </div>
  )
}
