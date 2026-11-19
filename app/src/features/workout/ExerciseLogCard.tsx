import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import {
  logSet,
  logGroupedSet,
  updateSet,
  deleteSet,
  removeWorkoutExercise,
  replaceWorkoutExercise,
  applyProgramReplacementFromWorkout,
} from '../../db/operations'
import { listReplacementCandidates } from '../../engines/replacement'
import { displayToKg, kgToDisplay } from '../../lib/units'
import { parseNonNegative } from '../../lib/num'
import { remainingWarmupPrescriptions,upcomingWarmups } from '../../lib/warmupPrescriptions'
import { roundToAvailableLoad } from '../../engines/generator'
import {
  effectiveSetType,
  SET_TYPE_LABELS,
  SET_TYPE_VALUES,
} from '../../lib/setType'
import { copyBoutDrafts, isGroupedSetType, LOGGABLE_SET_TYPE_VALUES, newBoutDraft, parseBoutDraft, type BoutDraft, type LoggableSetType } from '../../lib/groupedSet'
import { effectiveLoad, type SetSegmentsBySet } from '../../lib/volume'
import { Button } from '../../ui'
import { reportError, surface } from '../../ui/errors'
import { usePlanConfig, usePreviousExercisePerformance } from '../../ui/hooks'
import EmptyState from '../../ui/EmptyState'
import PlateBreakdown from './PlateBreakdown'
import PreviousPerformance from './PreviousPerformance'
import WarmupVisibilityToggle from './WarmupVisibilityToggle'
import GroupedSetDraftEditor from './GroupedSetDraftEditor'
import SetSegmentEditor from './SetSegmentEditor'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'
import ExerciseRemovalConfirmation from './ExerciseRemovalConfirmation'
import ExerciseFeedbackControl from '../library/ExerciseFeedbackControl'
import type { ExerciseSet, ExerciseSetSide, SetType, Units, WarmupSetPrescription, WorkoutExercise } from '../../types'
import { resolveLoggedRepsAndWeight } from './setDraft'

const PROGRESSION_LABELS: Record<NonNullable<WorkoutExercise['progressionAction']>, string> = {
  add_reps: 'Add reps',
  increase_weight: 'Increase load',
  hold: 'Hold',
  deload: 'Deload',
  blocked: 'Blocked',
}

export default function ExerciseLogCard({
  we,
  units,
  onSetLogged,
  canUpdateProgram = false,
  segmentsBySet = new Map(),
  recentExerciseTimestampsById,
}: {
  we: WorkoutExercise
  units: Units
  onSetLogged: (restSeconds?: number | null) => void
  canUpdateProgram?: boolean
  segmentsBySet?: SetSegmentsBySet
  recentExerciseTimestampsById?: ReadonlyMap<string, readonly number[]>
}) {
  const exercise = getExercise(we.exerciseId)
  const plan = usePlanConfig()
  const previousPerformance = usePreviousExercisePerformance(we)
  const sets = useLiveQuery(
    () => db.exerciseSets.where('workoutExerciseId').equals(we.id).sortBy('setIndex'),
    [we.id],
  )
  const feedbackRows = useLiveQuery(() => db.exerciseFeedback.toArray(), [])
  const [reps, setReps] = useState('')
  const [partialReps, setPartialReps] = useState('')
  const [weight, setWeight] = useState('')
  const [side, setSide] = useState<ExerciseSetSide | ''>('')
  const [note, setNote] = useState('')
  const [multiplier, setMultiplier] = useState('')
  const targetRirDefault = we.targetRir == null ? '' : String(we.targetRir)
  const [rir, setRir] = useState(targetRirDefault)
  const [hitFailure, setHitFailure] = useState(false)
  const [warmup, setWarmup] = useState(false)
  const prescribedSetType: LoggableSetType =
    we.setType === 'backoff' || we.setType === 'amrap' || isGroupedSetType(we.setType) ? we.setType : 'normal'
  const [workingSetType, setWorkingSetType] = useState<LoggableSetType>(prescribedSetType)
  const [boutDrafts, setBoutDrafts] = useState<BoutDraft[]>(
    isGroupedSetType(prescribedSetType) ? [newBoutDraft(prescribedSetType, '')] : [],
  )
  const [saving, setSaving] = useState(false)
  const saveLock = useRef(false)
  const [showWarmups, setShowWarmups] = useState(true)
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [replaceBusy, setReplaceBusy] = useState(false)
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false)
  const [removingExercise, setRemovingExercise] = useState(false)
  const removeLock = useRef(false)
  const removeButtonRef = useRef<HTMLButtonElement>(null)

  const replacementAsOf = Date.now()
  const replacementCandidates = useMemo(() => {
    if (!exercise) return []
    const feedbackById = new Map((feedbackRows ?? []).map((feedback) => [feedback.exerciseId, feedback]))
    return listReplacementCandidates(exercise, {
      plan,
      exerciseFeedbackById: feedbackById,
      recentExerciseTimestampsById,
      now: replacementAsOf,
    })
  }, [exercise, feedbackRows, plan, recentExerciseTimestampsById, replacementAsOf])

  const rows = sets ?? []
  useEffect(() => {
    if (rows.length === 0 && removeConfirmOpen) {
      removeButtonRef.current?.focus()
      // oxlint-disable-next-line react/set-state-in-effect -- clears the confirmation when its logged rows disappear
      setRemoveConfirmOpen(false)
    }
  }, [removeConfirmOpen, rows.length])

  if (!exercise) return null
  const groupedBoutCount = rows.reduce((count, set) => count + (segmentsBySet.get(set.id)?.length ?? 0), 0)
  const lastWorking = [...rows].reverse().find((s) => {
    const setType = effectiveSetType(s)
    return setType !== 'warmup' && setType !== 'timed'
  })
  const hasWarmups = rows.some((s) => s.isWarmup)
  const hasWorkingSets = rows.some((s) => !s.isWarmup)
  const visibleRows = showWarmups ? rows : rows.filter((s) => !s.isWarmup)
  const progressionReasons = we.progressionReasons ?? []
  const selectionReasons = we.selectionReasons ?? []
  const trackingMetric = exercise.trackingMetric === 'weight' ? 'weight' : 'reps'
  const trackingMetricLabel = trackingMetric === 'weight'
    ? `Weight in ${units === 'kg' ? 'kilograms' : 'pounds'}`
    : 'Reps'
  const isUnilateral = exercise.isCustom && exercise.category === 'strength' && exercise.laterality === 'unilateral'

  // Generator prescription (if this slot was generated), shown + used as placeholders.
  const targetWeightDisplay =
    we.targetWeightKg != null ? Number(kgToDisplay(we.targetWeightKg, units).toFixed(1)) : null
  const repRangeLabel =
    we.minReps != null && we.maxReps != null ? ` · ${we.minReps}–${we.maxReps} reps` : ''
  const progressionModeLabel =
    we.progressionMode === 'reps_first'
      ? ' · Reps first'
      : we.progressionMode === 'weight_first'
        ? ' · Weight first'
        : ''
  const tempoNotesLabel = we.tempoNotes?.trim() ? ` · Tempo: ${we.tempoNotes.trim()}` : ''
  const setTypeDescription =
    we.setType != null && we.setType !== 'normal' ? `${SET_TYPE_LABELS[we.setType]} sets` : ''
  const setTypeLabel = setTypeDescription ? ` · ${setTypeDescription}` : ''
  const prescription =
    we.targetSets != null && we.targetReps != null
      ? `${we.targetSets} x ${we.targetReps}${repRangeLabel}${targetWeightDisplay != null ? ` @ ${targetWeightDisplay} ${units}` : ''}${we.targetRir != null ? ` · RIR ${we.targetRir}` : ''}${progressionModeLabel}${setTypeLabel}${tempoNotesLabel}`
      : we.targetRir != null
        ? `Target RIR ${we.targetRir}${setTypeLabel}${tempoNotesLabel}`
        : tempoNotesLabel
          ? `Tempo: ${we.tempoNotes?.trim()}`
          : setTypeDescription ? `Set type: ${setTypeDescription}` : null

  // Plate calculator: for barbell lifts, break down the entered (or prescribed) weight.
  const isBarbell = exercise.equipment === 'barbell' || exercise.equipment === 'e-z curl bar'
  const plateWeight = parseNonNegative(weight) ?? targetWeightDisplay
  // Warm-up ramps land on loads the lifter's bar, plates, or dumbbells can make, never above the target.
  const roundWarmupKg = (kg: number) =>
    Math.min(roundToAvailableLoad(kg, plan, exercise), we.targetWeightKg ?? kg)
  const legacyWarmupPrescriptions: WarmupSetPrescription[] =
    plan.warmupSetsEnabled &&
    exercise.mechanic === 'compound' &&
    we.targetWeightKg != null &&
    we.targetWeightKg > 0
      ? [
        { reps: 5, weightKg: roundWarmupKg(we.targetWeightKg * 0.5) },
        { reps: 3, weightKg: roundWarmupKg(we.targetWeightKg * 0.75) },
      ]
      : []
  const authoredWarmupPrescriptions = we.warmupSets?.length ? we.warmupSets : null
  let warmupPrescriptions: WarmupSetPrescription[] = []
  if (!hasWorkingSets) {
    if (authoredWarmupPrescriptions) {
      warmupPrescriptions = remainingWarmupPrescriptions(authoredWarmupPrescriptions, rows)
    } else if (!hasWarmups) {
      warmupPrescriptions = legacyWarmupPrescriptions
    }
  }

  // With Warm-up checked, the draft suggests the next ramp step instead of the working target.
  const warmupQueue = upcomingWarmups(we.warmupSets, we.targetWeightKg, rows, roundWarmupKg)
  const nextWarmup = warmup ? warmupQueue[0] ?? null : null
  const draftTarget = nextWarmup
    ? { targetReps: nextWarmup.reps, targetWeightKg: nextWarmup.weightKg }
    : we
  const draftWeightPlaceholder = nextWarmup
    ? nextWarmup.weightKg == null ? null : Number(kgToDisplay(nextWarmup.weightKg, units).toFixed(1))
    : targetWeightDisplay

  async function add() {
    if (saveLock.current) return
    const r = parseNonNegative(reps)
    const wDisplay = parseNonNegative(weight)
    const partial = parseNonNegative(partialReps)
    const m = parseNonNegative(multiplier)
    const rpeReserve = parseNonNegative(rir)
    const weightKg = wDisplay == null ? null : displayToKg(wDisplay, units)
    const cleanNote = note.trim()
    if (isUnilateral && !side) {
      reportError(new Error('Choose left or right before logging a unilateral set.'), 'Could not log set')
      return
    }
    const resolved = isGroupedSetType(workingSetType) && !warmup
      ? { ok: true as const, reps: r, weightKg }
      : resolveLoggedRepsAndWeight(
        { repsText: reps, weightText: weight, reps: r, weightKg, isWarmup: warmup && !nextWarmup },
        draftTarget,
      )
    if (!resolved.ok) {
      reportError(new Error(resolved.message), 'Could not log set')
      return
    }
    saveLock.current = true
    setSaving(true)
    try {
      const data: Partial<ExerciseSet> = {
        reps: resolved.reps,
        weightKg: resolved.weightKg,
        isWarmup: warmup,
        multiplier: m ?? 1,
        ...(partial == null ? {} : { partialReps: partial }),
        ...(warmup || workingSetType === 'normal' ? {} : { setType: workingSetType }),
        rir: warmup ? null : rpeReserve,
        hitFailure,
        note: cleanNote || null,
        ...(isUnilateral ? { side: side || null } : {}),
      }
      if (isGroupedSetType(workingSetType) && !warmup) {
        const parent = parseBoutDraft({ reps, partialReps, weight, rir, hitFailure, restSeconds: '' }, units, 'Parent set')
        await logGroupedSet(we.id, { ...data, reps: parent.reps, partialReps: parent.partialReps, weightKg: parent.weightKg, rir: parent.rir },
          boutDrafts.map((draft, index) => parseBoutDraft(draft, units, `Bout ${index + 1}`)))
      } else {
        await logSet(we.id, data)
      }
    } catch (err) {
      if (isGroupedSetType(workingSetType)) reportError(err, 'Could not log set')
      else reportError(err, 'Could not log set', { label: 'Retry', onClick: () => void add() })
      return
    } finally {
      saveLock.current = false
      setSaving(false)
    }
    setBoutDrafts([])
    setReps('')
    setPartialReps('')
    setWeight('')
    setNote('')
    setMultiplier('')
    setRir(targetRirDefault)
    setHitFailure(false)
    // The last suggested warm-up hands over to working sets.
    if (warmup && warmupQueue.length <= 1) setWarmup(false)
    if (!warmup) onSetLogged(we.restSeconds)
  }

  async function addWarmupSet(warmup: WarmupSetPrescription) {
    if (saveLock.current) return
    if (isUnilateral && !side) {
      reportError(new Error('Choose left or right before logging a unilateral warm-up.'), 'Could not log warm-up')
      return
    }
    saveLock.current = true
    setSaving(true)
    try {
      await logSet(we.id, {
        reps: warmup.reps,
        weightKg: warmup.weightKg,
        isWarmup: true,
        multiplier: 1,
        rir: null,
        hitFailure: false,
        ...(isUnilateral ? { side: side || null } : {}),
      })
    } catch (err) {
      reportError(err, 'Could not log warm-up', { label: 'Retry', onClick: () => void addWarmupSet(warmup) })
    } finally {
      saveLock.current = false
      setSaving(false)
    }
  }

  async function replaceWith(candidateId: string) {
    setReplaceBusy(true)
    try {
      await replaceWorkoutExercise(we.id, candidateId)
      if (
        canUpdateProgram &&
        window.confirm(
          'Also update this program day for future workouts? Choose Cancel to keep this replacement in this workout only.',
        )
      ) {
        await updateProgramReplacement()
      }
      setReplaceOpen(false)
    } catch (err) {
      reportError(err, 'Could not replace exercise', {
        label: 'Retry',
        onClick: () => void replaceWith(candidateId),
      })
    } finally {
      setReplaceBusy(false)
    }
  }

  async function updateProgramReplacement() {
    try {
      await applyProgramReplacementFromWorkout(we.id, we.exerciseId)
    } catch (err) {
      reportError(err, 'Exercise replaced for this workout, but the program day was not updated', {
        label: 'Retry',
        onClick: () => void updateProgramReplacement(),
      })
    }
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

  function prefillFromLast() {
    if (!lastWorking) return
    setReps(lastWorking.reps != null ? String(lastWorking.reps) : '')
    setPartialReps(lastWorking.partialReps != null ? String(lastWorking.partialReps) : '')
    setWeight(
      lastWorking.weightKg != null ? String(Number(kgToDisplay(lastWorking.weightKg, units).toFixed(1))) : '',
    )
    setNote(lastWorking.note ?? '')
    setMultiplier(lastWorking.multiplier !== 1 ? String(lastWorking.multiplier) : '')
    setRir(lastWorking.rir != null ? String(lastWorking.rir) : '')
    setHitFailure(lastWorking.hitFailure === true)
    const lastType = effectiveSetType(lastWorking)
    if (!isGroupedSetType(lastType)) setSide(isUnilateral ? lastWorking.side ?? '' : '')
    setWorkingSetType(isGroupedSetType(lastType) || lastType === 'backoff' || lastType === 'amrap' ? lastType : 'normal')
    setBoutDrafts(isGroupedSetType(lastType) ? copyBoutDrafts(segmentsBySet.get(lastWorking.id) ?? [], units) : [])
    if (isGroupedSetType(lastType)) setWarmup(false)
  }

  function chooseSetType(type: LoggableSetType) {
    setWorkingSetType(type)
    if (isGroupedSetType(type)) {
      setWarmup(false)
      setBoutDrafts((drafts) => drafts.length > 0 ? drafts : [newBoutDraft(type, weight)])
    } else {
      setBoutDrafts([])
    }
  }

  return (
    <div
      className={
        we.isFocus
          ? 'rounded-card border border-accent/40 bg-focus'
          : 'ol-card'
      }
    >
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
              className="inline-flex min-h-11 min-w-0 items-center wrap-break-word text-sm font-semibold text-ink"
            >
              {exercise.name}
            </Link>
          </div>
          <p className="text-xs capitalize text-muted-deep">
            {exercise.equipment ?? 'bodyweight'}
            {/* normal-case: the line capitalizes the equipment name, which also turned "x" and "lb" into "X" and "Lb". */}
            {prescription && <span className="text-accent normal-case"> · {prescription}</span>}
          </p>
          {exercise.isCustom && exercise.category === 'strength' && (
            <p className="ol-secondary mt-1 text-accent/90">Primary tracking metric: {trackingMetricLabel}</p>
          )}
          {isUnilateral && (
            <p className="ol-secondary mt-1 text-accent/90">Unilateral: choose left or right for each set</p>
          )}
          {exercise.note && (
            <p className="mt-1 text-xs leading-5 text-accent/90">
              <span className="font-semibold">Exercise note:</span> {exercise.note}
            </p>
          )}
          {progressionReasons.length > 0 && (
            <div className="mt-2 rounded-lg bg-base-deep px-2.5 py-2">
              <p className="text-eyebrow font-semibold uppercase text-accent">
                {we.progressionAction ? PROGRESSION_LABELS[we.progressionAction] : 'Recommendation'}
              </p>
              <p className="mt-0.5 text-xs leading-5 text-muted-deep">
                {progressionReasons.join(' ')}
              </p>
            </div>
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
          {isBarbell && plateWeight != null && plateWeight > 0 && (
            <PlateBreakdown
              weightDisplay={plateWeight}
              units={units}
              barWeightKg={plan.barWeightKg}
              availablePlatesKg={plan.availablePlatesKg}
            />
          )}
          {warmupPrescriptions.length > 0 && (
            <div className="ol-secondary mt-2 flex flex-wrap items-center gap-1.5 text-muted-deep">
              <span>{we.warmupSets?.length ? 'Warm-up plan' : 'Warm-ups'}</span>
              {warmupPrescriptions.map((warmup, index) => (
                <Button
                  variant="secondary"
                  size="xs"
                  radius="md"
                  type="button"
                  key={`${warmup.reps}-${warmup.weightKg ?? 'bodyweight'}-${index}`}
                  onClick={() => addWarmupSet(warmup)}
                  disabled={saving || (isUnilateral && !side)}
                  aria-label={`Log warm-up for ${exercise.name}: ${warmup.reps} reps at ${warmup.weightKg == null
                    ? 'bodyweight'
                    : `${Number(kgToDisplay(warmup.weightKg, units).toFixed(1))} ${units}`}`}
                  title={isUnilateral && !side ? 'Choose a side before logging a unilateral warm-up' : undefined}
                >
                  {warmup.reps} @ {warmup.weightKg == null
                    ? 'bodyweight'
                    : `${Number(kgToDisplay(warmup.weightKg, units).toFixed(1))} ${units}`}
                </Button>
              ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="tertiary" size="none" className="text-xs disabled:cursor-not-allowed"
            onClick={() => setReplaceOpen((open) => !open)}
            disabled={rows.length > 0}
            title={rows.length > 0 ? 'Replacement is disabled after a set is logged' : 'Choose a similar exercise'}
            aria-label={`Replace ${exercise.name}`}
          >
            Replace
          </Button>
          <Button
            variant="tertiary"
            size="none"
            radius="md"
            type="button"
            ref={removeButtonRef}
            onClick={requestRemoveExercise}
            className="shrink-0 text-xs"
            disabled={sets == null || saving || removingExercise}
            title={sets == null ? 'Checking logged sets...' : undefined}
            aria-label={`Remove ${exercise.name}`}
          >
            Remove
          </Button>
        </div>
      </div>

      {removeConfirmOpen && rows.length > 0 && (
        <ExerciseRemovalConfirmation
          exerciseName={exercise.name}
          description={`This permanently removes ${rows.length} logged ${rows.length === 1 ? 'set' : 'sets'}, including warm-ups${groupedBoutCount > 0 ? ` and ${groupedBoutCount} grouped ${groupedBoutCount === 1 ? 'bout' : 'bouts'}` : ''} from this workout.`}
          confirmLabel="Remove exercise and sets"
          busy={removingExercise}
          disabled={saving}
          onCancel={cancelRemoveExercise}
          onConfirm={() => void removeExercise()}
        />
      )}

      <PreviousPerformance performance={previousPerformance} units={units} />

      {rows.length > 0 && (
        <p className="ol-secondary border-b border-ink/[0.07] px-3 py-1.5 text-muted-deep">
          Replacement is available before the first set is logged.
        </p>
      )}

      {replaceOpen && rows.length === 0 && (
        <div className="border-b border-ink/[0.07] bg-base-deep/50 px-3 py-2.5" role="group" aria-label="Replace exercise">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink">Choose a similar exercise</p>
            <Button
              variant="tertiary" size="none" className="text-xs"
              onClick={() => setReplaceOpen(false)}
              aria-label="Close replacement picker"
            >
              Close
            </Button>
          </div>
          {replacementCandidates.length === 0 ? (
            <EmptyState
              className="mt-2"
              title="No eligible alternatives"
              description="Try another exercise or adjust the plan to broaden replacements."
            />
          ) : (
            <div className="mt-2 grid gap-1.5">
              {/* Deliberate raw exception: replacement candidates are multi-line cards with custom layout. */}
              {replacementCandidates.map((candidate) => (
                <button
                  key={candidate.exercise.id}
                  type="button"
                  onClick={() => void replaceWith(candidate.exercise.id)}
                  disabled={replaceBusy}
                  className="rounded-lg border border-ink/8 bg-surface-2 px-2.5 py-2 text-left hover:border-accent/50 disabled:opacity-50"
                >
                  <span className="block text-xs font-semibold text-ink">{candidate.exercise.name}</span>
                  {candidate.reasons.length > 0 && (
                    <span className="ol-secondary mt-0.5 block leading-4 text-muted-deep">
                      {candidate.reasons.slice(0, 2).join(' · ')}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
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
            <>
              <div className={`workout-log-header ${isUnilateral ? 'workout-log-header--unilateral' : ''} items-center pb-1 text-eyebrow uppercase text-muted-deep`}>
                <span>Set</span>
                {isUnilateral && <span>Side</span>}
                <span>{trackingMetric === 'reps' ? 'Reps · primary' : 'Reps'}</span>
                <span title="partial reps">Part</span>
                <span>{trackingMetric === 'weight' ? `Weight (${units}) · primary` : `Weight (${units})`}</span>
                <span>Mult</span>
                <span>RIR</span>
                <span title="failure">F</span>
                <span>Type</span>
                <span title="warm-up">W</span>
                <span></span>
                <span className="col-span-full">Note</span>
              </div>
              {visibleRows.map((s, i) => (
                <Fragment key={s.id}>
                  <SetRow
                    index={i}
                    set={s}
                    units={units}
                    unilateral={isUnilateral}
                    exerciseName={exercise.name}
                  />
                  <SetSegmentEditor parent={s} segments={segmentsBySet.get(s.id) ?? []} units={units} setNumber={i + 1} exerciseName={exercise.name} />
                </Fragment>
              ))}
            </>
          ) : (
            <p className="text-xs text-muted-deep">Warm-up rows are hidden.</p>
          )}
        </div>
      )}

      <fieldset disabled={saving} aria-busy={saving} className="min-w-0">
        <div className={`workout-log-grid ${isUnilateral ? 'workout-log-grid--unilateral' : ''} items-center border-t border-ink/[0.07] px-3 py-2 tabular-nums`}>
          <Button
            variant="tertiary"
            size="none"
            radius="md"
            type="button"
            onClick={prefillFromLast}
            disabled={!lastWorking}
            title="Copy last set"
            aria-label={`Copy last set for ${exercise.name}`}
            className="workout-log-copy text-xs"
          >
            Copy
          </Button>
          {isUnilateral && (
            <label className="workout-log-field workout-log-side">
              <span data-label="Side" className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
              <select
                aria-label={`Side for new ${exercise.name} set`}
                value={side}
                onChange={(e) => setSide(e.target.value as ExerciseSetSide | '')}
                className="w-full rounded-md border border-ink/10 bg-base-deep px-1 py-1.5 text-xs text-ink"
              >
                <option value="">Choose side</option>
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
            </label>
          )}
          <label className="workout-log-field workout-log-reps">
            <span data-label="Reps" className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
            <input
              value={reps}
              onChange={(e) => setReps(e.target.value)}
              // The visible field label is CSS-generated content, not document text.
              aria-label={`Reps for new ${exercise.name} set`}
              inputMode="numeric"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              placeholder={draftTarget.targetReps != null ? String(draftTarget.targetReps) : 'reps'}
              className="w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
            />
          </label>
          <label className="workout-log-field workout-log-partial">
            <span data-label="Partial reps" className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
            <input
              value={partialReps}
              onChange={(e) => setPartialReps(e.target.value)}
              aria-label={`Partial reps for new ${exercise.name} set`}
              inputMode="numeric"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              placeholder="0"
              title="partial reps"
              className="w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
            />
          </label>
          <label className="workout-log-field workout-log-weight">
            <span data-label={`Weight (${units})`} className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
            <input
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              aria-label={`Weight for new ${exercise.name} set in ${units === 'kg' ? 'kilograms' : 'pounds'}`}
              inputMode="decimal"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              placeholder={draftWeightPlaceholder != null ? String(draftWeightPlaceholder) : units}
              className="w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
            />
          </label>
          <label className="workout-log-field workout-log-multiplier">
            <span data-label="Multiplier" className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
            <input
              value={multiplier}
              onChange={(e) => setMultiplier(e.target.value)}
              aria-label={`Multiplier for new ${exercise.name} set`}
              inputMode="decimal"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              placeholder="1"
              title="multiplier"
              className="w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
            />
          </label>
          <label className="workout-log-field workout-log-rir">
            <span data-label="RIR" className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
            <input
              value={rir}
              onChange={(e) => setRir(e.target.value)}
              aria-label={`RIR for new ${exercise.name} set`}
              inputMode="numeric"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              placeholder={we.targetRir != null ? String(we.targetRir) : '—'}
              title="reps in reserve"
              className="w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
            />
          </label>
          <label className="workout-log-checkbox workout-log-failure">
            <span data-label="Failure" className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
            <input
              type="checkbox"
              checked={hitFailure}
              onChange={(e) => setHitFailure(e.target.checked)}
              title="failure / no more reps"
              aria-label={`Failure for new ${exercise.name} set`}
              className="mx-auto h-4 w-4 accent-brand"
            />
          </label>
          <label className="workout-log-checkbox workout-log-warmup">
            <span data-label="Warm-up" className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
            <input
              type="checkbox"
              checked={warmup}
              onChange={(e) => {
                setWarmup(e.target.checked)
                if (e.target.checked && isGroupedSetType(workingSetType)) chooseSetType('normal')
              }}
              title="warm-up set"
              aria-label={`Warm-up for new ${exercise.name} set`}
              className="mx-auto h-4 w-4 accent-brand"
            />
          </label>
          {!isGroupedSetType(workingSetType) && <Button
            variant="primary"
            size="xs"
            radius="md"
            type="button"
            onClick={add}
            className="workout-log-add"
            aria-label={`Log set for ${exercise.name}`}
          >
            {/*
              * "+" alone read as "add a row" and was announced as "plus"; this button saves the set.
              * Phones show the words; the dense wide grid keeps "+" (see workoutLog.css).
              */}
            <span aria-hidden="true" className="workout-log-add-label">Log set</span>
            <span aria-hidden="true" className="workout-log-add-icon">+</span>
          </Button>}
          <label className="workout-log-field workout-log-note text-xs text-muted-deep">
            <span data-label="Note (optional)" className="workout-log-field-label" />
            <input
              aria-label={`Note for new ${exercise.name} set`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Technique cue or set context"
              className="mt-1 w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
            />
          </label>
          <label className="workout-log-field workout-log-type text-xs text-muted-deep">
            <span data-label="Working set type" className="workout-log-field-label" />
            <select
              aria-label={`Set type for new ${exercise.name} set`}
              value={workingSetType}
              onChange={(e) => chooseSetType(e.target.value as LoggableSetType)}
              className="mt-1 w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
            >
              {LOGGABLE_SET_TYPE_VALUES.map((value) => (
                <option key={value} value={value}>{SET_TYPE_LABELS[value]}</option>
              ))}
            </select>
          </label>
        </div>
        {isGroupedSetType(workingSetType) && (
          <div className="min-w-0 px-3 pb-3">
            <GroupedSetDraftEditor
              type={workingSetType}
              drafts={boutDrafts}
              onChange={setBoutDrafts}
              units={units}
              parentWeight={weight}
              exerciseName={exercise.name}
            />
            <Button
              type="button"
              onClick={add}
              className="mt-3 w-full"
              aria-label={`Log grouped set for ${exercise.name}`}
            >
              {saving ? 'Saving group…' : 'Log grouped set'}
            </Button>
          </div>
        )}
      </fieldset>
      <ExerciseFeedbackControl exerciseId={exercise.id} exerciseName={exercise.name} compact />
    </div>
  )
}

function SetRow({
  index,
  set,
  units,
  unilateral,
  exerciseName,
}: {
  index: number
  set: import('../../types').ExerciseSet
  units: Units
  unilateral: boolean
  exerciseName: string
}) {
  const load = effectiveLoad(set)
  const setType = effectiveSetType(set)
  return (
    <div className={`workout-log-grid workout-log-grid--row ${unilateral ? 'workout-log-grid--unilateral' : ''} items-center py-1 tabular-nums`}>
      <span className={`workout-log-set-number text-xs ${set.isWarmup ? 'text-brand' : 'text-muted'}`}>
        {set.isWarmup ? 'W' : index + 1}
      </span>
      {unilateral && (
        <label className="workout-log-field workout-log-side">
          <span data-label="Side" className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
          <select
            defaultValue={set.side ?? ''}
            onChange={(e) => {
              const patch = { side: e.target.value === '' ? null : e.target.value as ExerciseSetSide }
              void surface(updateSet(set.id, patch), 'Could not save set', () => updateSet(set.id, patch))
            }}
            aria-label={`Side for ${exerciseName} set ${index + 1}`}
            className="w-full rounded-md border border-transparent bg-base-deep px-1 py-1 text-xs text-ink focus:border-ink/10"
          >
            <option value="">—</option>
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </label>
      )}
      <label className="workout-log-field workout-log-reps">
        <span data-label={`Reps for set ${index + 1}`} className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
        <input
          defaultValue={set.reps ?? ''}
          onBlur={(e) => {
            const patch = { reps: parseNonNegative(e.target.value) }
            void surface(updateSet(set.id, patch), 'Could not save set', () => updateSet(set.id, patch))
          }}
          inputMode="numeric"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          aria-label={`Reps for ${exerciseName} set ${index + 1}`}
          className="w-full rounded-md border border-transparent bg-base-deep px-2 py-1 text-sm text-ink focus:border-ink/10"
        />
      </label>
      <label className="workout-log-field workout-log-partial">
        <span data-label={`Partial reps for set ${index + 1}`} className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
        <input
          defaultValue={set.partialReps ?? ''}
          onBlur={(e) => {
            const patch = { partialReps: parseNonNegative(e.target.value) }
            void surface(updateSet(set.id, patch), 'Could not save set', () => updateSet(set.id, patch))
          }}
          inputMode="numeric"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          placeholder="0"
          title="partial reps"
          aria-label={`Partial reps for ${exerciseName} set ${index + 1}`}
          className="w-full rounded-md border border-transparent bg-base-deep px-2 py-1 text-sm text-ink focus:border-ink/10"
        />
      </label>
      <label className="workout-log-field workout-log-weight">
        <span data-label={`Weight (${units}) for set ${index + 1}`} className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
        <input
          defaultValue={set.weightKg != null ? Number(kgToDisplay(set.weightKg, units).toFixed(2)) : ''}
          onBlur={(e) => {
            const v = parseNonNegative(e.target.value)
            const patch = { weightKg: v == null ? null : displayToKg(v, units) }
            void surface(updateSet(set.id, patch), 'Could not save set', () => updateSet(set.id, patch))
          }}
          inputMode="decimal"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          /*
           * The unit has to be here. This field's visible label is a `data-label` attribute drawn
           * by CSS, not text in the document, so this aria-label is the ONLY accessible name the
           * control has - there is no visible label for it to fall back on, unlike the two sibling
           * cases fixed alongside it.
           *
           * The value follows the lifter's display units (kgToDisplay in, displayToKg out), so the
           * name follows them too rather than stating a fixed unit.
           */
          aria-label={`Weight for ${exerciseName} set ${index + 1} in ${units === 'kg' ? 'kilograms' : 'pounds'}`}
          className="w-full rounded-md border border-transparent bg-base-deep px-2 py-1 text-sm text-ink focus:border-ink/10"
        />
      </label>
      <label className="workout-log-field workout-log-multiplier">
        <span data-label={`Multiplier for set ${index + 1}`} className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
        <input
          defaultValue={set.multiplier !== 1 ? set.multiplier : ''}
          onBlur={(e) => {
            const patch = { multiplier: parseNonNegative(e.target.value) ?? 1 }
            void surface(updateSet(set.id, patch), 'Could not save set', () => updateSet(set.id, patch))
          }}
          inputMode="decimal"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          placeholder="1"
          title={`${Math.round(load)} kg-reps`}
          aria-label={`Multiplier for ${exerciseName} set ${index + 1}`}
          className="w-full rounded-md border border-transparent bg-base-deep px-2 py-1 text-sm text-ink focus:border-ink/10"
        />
      </label>
      <label className="workout-log-field workout-log-rir">
        <span data-label={`RIR for set ${index + 1}`} className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
        <input
          defaultValue={setType === 'warmup' || setType === 'timed' ? '' : set.rir ?? ''}
          onBlur={(e) => {
            const patch = { rir: parseNonNegative(e.target.value) }
            void surface(updateSet(set.id, patch), 'Could not save set', () => updateSet(set.id, patch))
          }}
          inputMode="numeric"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          placeholder="—"
          title="reps in reserve"
          aria-label={`RIR for ${exerciseName} set ${index + 1}`}
          disabled={setType === 'warmup' || setType === 'timed'}
          className="w-full rounded-md border border-transparent bg-base-deep px-2 py-1 text-sm text-ink focus:border-ink/10"
        />
      </label>
      <label className="workout-log-checkbox workout-log-failure">
        <span data-label={`Failure for set ${index + 1}`} className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
        <input
          type="checkbox"
          defaultChecked={set.hitFailure}
          onChange={(e) => {
            const patch = { hitFailure: e.target.checked }
            void surface(updateSet(set.id, patch), 'Could not save set', () => updateSet(set.id, patch))
          }}
          title="failure / no more reps"
          aria-label={`Failure for ${exerciseName} set ${index + 1}`}
          className="mx-auto h-4 w-4 accent-brand"
        />
      </label>
      <label className="workout-log-field workout-log-type">
        <span data-label={`Type for set ${index + 1}`} className="workout-log-field-label text-eyebrow uppercase tracking-label text-muted-deep" />
        <select
          value={setType}
          onChange={(e) => {
            const patch = { setType: e.target.value as SetType }
            void surface(updateSet(set.id, patch), 'Could not save set', () => updateSet(set.id, patch))
          }}
          aria-label={`Set type for ${exerciseName} set ${index + 1}`}
          className="w-full rounded-md border border-transparent bg-base-deep px-1 py-1 text-xs text-ink focus:border-ink/10"
        >
          {SET_TYPE_VALUES.map((value) => (
            <option key={value} value={value}>{SET_TYPE_LABELS[value]}</option>
          ))}
        </select>
      </label>
      <span className="workout-log-warmup text-center text-eyebrow text-muted-deep" title={`${Math.round(load)} kg-reps`}>
        {set.isWarmup ? 'W' : ''}
      </span>
      {/* Deliberate raw exception: the x delete control occupies a fixed dense logging-grid slot. */}
      <button
        type="button"
        onClick={() => surface(deleteSet(set.id), 'Could not delete set', () => deleteSet(set.id))}
        className="workout-log-delete text-xs text-muted-deep hover:text-danger"
        aria-label={`Delete set ${index + 1} for ${exerciseName}`}
      >
        x
      </button>
      <label className="workout-log-field workout-log-note text-xs text-muted-deep">
        <span data-label={`Note for set ${index + 1}`} className="workout-log-field-label" />
        <input
          defaultValue={set.note ?? ''}
          onBlur={(e) => {
            const patch = { note: e.target.value.trim() || null }
            void surface(updateSet(set.id, patch), 'Could not save set', () => updateSet(set.id, patch))
          }}
          aria-label={`Note for ${exerciseName} set ${index + 1}`}
          placeholder="optional note"
          className="w-full rounded-md border border-transparent bg-base-deep px-2 py-1 text-xs text-ink focus:border-ink/10"
        />
      </label>
    </div>
  )
}
