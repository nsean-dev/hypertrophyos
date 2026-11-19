import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import { deleteSet, logGroupedSet, logSet, updateSet } from '../../db/operations'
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
import { reportError } from '../../ui/errors'
import { usePlanConfig, usePreviousExercisePerformance } from '../../ui/hooks'
import PlateBreakdown from './PlateBreakdown'
import ExerciseFeedbackControl from '../library/ExerciseFeedbackControl'
import PreviousPerformance from './PreviousPerformance'
import WarmupVisibilityToggle from './WarmupVisibilityToggle'
import GroupedSetDraftEditor from './GroupedSetDraftEditor'
import SetSegmentEditor from './SetSegmentEditor'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'
import type { ExerciseSet, ExerciseSetSide, SetType, Units, WarmupSetPrescription, WorkoutExercise } from '../../types'
import { resolveLoggedRepsAndWeight } from './setDraft'

const PROGRESSION_LABELS: Record<NonNullable<WorkoutExercise['progressionAction']>, string> = {
  add_reps: 'Add reps',
  increase_weight: 'Increase load',
  hold: 'Hold',
  deload: 'Deload',
  blocked: 'Blocked',
}

interface GuidedExerciseLogCardProps {
  we: WorkoutExercise
  units: Units
  onSetLogged: (restSeconds?: number | null) => void
  onPrevious: () => void
  onNext: () => void
  isFirst: boolean
  isLast: boolean
  segmentsBySet?: SetSegmentsBySet
}

interface SetDraft {
  reps: string | number
  partialReps: string | number
  weight: string | number
  note: string
  multiplier: string
  rir: string
  side: ExerciseSetSide | ''
  setType: LoggableSetType
  isWarmup: boolean
  hitFailure: boolean
  /**
   * True for the manual Log Set button, whose blank fields show the prescription as placeholders
   * and so mean "as shown". Quick-log buttons state their exact values (including "no weight").
   */
  usePrescriptionForBlanks?: boolean
}

interface SetEditDraft {
  reps: string
  partialReps: string
  weight: string
  multiplier: string
  rir: string
  side: ExerciseSetSide | ''
  setType: SetType
  note: string
  hitFailure: boolean
}

export default function GuidedExerciseLogCard({
  we,
  units,
  onSetLogged,
  onPrevious,
  onNext,
  isFirst,
  isLast,
  segmentsBySet = new Map(),
}: GuidedExerciseLogCardProps) {
  const exercise = getExercise(we.exerciseId)
  const plan = usePlanConfig()
  const previousPerformance = usePreviousExercisePerformance(we)
  const sets = useLiveQuery(
    () => db.exerciseSets.where('workoutExerciseId').equals(we.id).sortBy('setIndex'),
    [we.id],
  )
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
  const [editingSetId, setEditingSetId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<SetEditDraft | null>(null)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const autoAdvancedAfterCompletion = useRef(false)

  if (!exercise) return null
  const rows = sets ?? []
  const isUnilateral = exercise.isCustom && exercise.category === 'strength' && exercise.laterality === 'unilateral'
  const workingSetCount = rows.filter((set) => !set.isWarmup).length
  const lastWorking = [...rows].reverse().find((s) => !s.isWarmup)
  const hasWarmups = rows.some((s) => s.isWarmup)
  const hasWorkingSets = rows.some((s) => !s.isWarmup)
  const visibleRows = showWarmups ? rows : rows.filter((s) => !s.isWarmup)
  const progressionReasons = we.progressionReasons ?? []
  const selectionReasons = we.selectionReasons ?? []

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
  const prescribedWorkingSetCount =
    typeof we.targetSets === 'number' && Number.isFinite(we.targetSets) && we.targetSets > 0
      ? Math.max(1, Math.round(we.targetSets))
      : null

  async function add(
    draft: SetDraft = {
      reps,
      partialReps,
      weight,
      note,
      multiplier,
      rir,
      side,
      setType: workingSetType,
      isWarmup: warmup,
      hitFailure,
      usePrescriptionForBlanks: true,
    },
  ) {
    if (saveLock.current) return
    const r = parseNonNegative(String(draft.reps))
    const partial = parseNonNegative(String(draft.partialReps))
    const wDisplay = parseNonNegative(String(draft.weight))
    const m = parseNonNegative(draft.multiplier)
    const rpeReserve = parseNonNegative(draft.rir)
    const weightKg = wDisplay == null ? null : displayToKg(wDisplay, units)
    const cleanNote = draft.note.trim()
    if (isUnilateral && !draft.side) {
      reportError(new Error('Choose left or right before logging a unilateral set.'), 'Could not log set')
      return
    }
    const resolved = isGroupedSetType(draft.setType) && !draft.isWarmup
      ? { ok: true as const, reps: r, weightKg }
      : resolveLoggedRepsAndWeight(
        {
          repsText: String(draft.reps),
          weightText: String(draft.weight),
          reps: r,
          weightKg,
          isWarmup: draft.isWarmup && !(draft.usePrescriptionForBlanks === true && nextWarmup),
        },
        draft.usePrescriptionForBlanks !== true
          ? { targetReps: null, targetWeightKg: null }
          : draft.isWarmup ? draftTarget : we,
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
        isWarmup: draft.isWarmup,
        multiplier: m ?? 1,
        ...(partial == null ? {} : { partialReps: partial }),
        ...(draft.isWarmup || draft.setType === 'normal' ? {} : { setType: draft.setType }),
        rir: draft.isWarmup ? null : rpeReserve,
        hitFailure: draft.hitFailure,
        note: cleanNote || null,
        ...(isUnilateral ? { side: draft.side || null } : {}),
      }
      if (isGroupedSetType(draft.setType) && !draft.isWarmup) {
        const parent = parseBoutDraft({ reps: String(draft.reps), partialReps: String(draft.partialReps), weight: String(draft.weight), rir: draft.rir, hitFailure: draft.hitFailure, restSeconds: '' }, units, 'Parent set')
        await logGroupedSet(we.id, { ...data, reps: parent.reps, partialReps: parent.partialReps, weightKg: parent.weightKg, rir: parent.rir },
          boutDrafts.map((bout, index) => parseBoutDraft(bout, units, `Bout ${index + 1}`)))
      } else {
        await logSet(we.id, data)
      }
    } catch (err) {
      if (isGroupedSetType(draft.setType)) reportError(err, 'Could not log set')
      else reportError(err, 'Could not log set', { label: 'Retry', onClick: () => void add(draft) })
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
    if (draft.isWarmup && warmupQueue.length <= 1) setWarmup(false)
    if (!draft.isWarmup) {
      onSetLogged(we.restSeconds)
      const completesPrescription =
        prescribedWorkingSetCount != null &&
        workingSetCount < prescribedWorkingSetCount &&
        workingSetCount + 1 >= prescribedWorkingSetCount
      if (completesPrescription && !isLast && !autoAdvancedAfterCompletion.current) {
        autoAdvancedAfterCompletion.current = true
        onNext()
      }
    }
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

  function startEditing(set: ExerciseSet) {
    setDeleteConfirmId(null)
    setEditingSetId(set.id)
    setEditDraft({
      reps: set.reps != null ? String(set.reps) : '',
      partialReps: set.partialReps != null ? String(set.partialReps) : '',
      weight: set.weightKg != null ? String(Number(kgToDisplay(set.weightKg, units).toFixed(2))) : '',
      multiplier: set.multiplier !== 1 ? String(set.multiplier) : '',
      rir: set.rir != null ? String(set.rir) : '',
      side: set.side ?? '',
      setType: effectiveSetType(set),
      note: set.note ?? '',
      hitFailure: set.hitFailure,
    })
  }

  function cancelEditing() {
    setEditingSetId(null)
    setEditDraft(null)
  }

  async function saveEditing(set: ExerciseSet) {
    if (!editDraft) return
    const reps = parseNonNegative(editDraft.reps)
    const partialReps = parseNonNegative(editDraft.partialReps)
    const weightDisplay = parseNonNegative(editDraft.weight)
    const multiplier = parseNonNegative(editDraft.multiplier) ?? 1
    const rir = parseNonNegative(editDraft.rir)
    const setType = editDraft.setType
    const typePatch = setType === effectiveSetType(set) ? {} : { setType }
    try {
      await updateSet(set.id, {
        reps,
        partialReps,
        weightKg: weightDisplay == null ? null : displayToKg(weightDisplay, units),
        multiplier,
        ...(isUnilateral ? { side: editDraft.side || null } : {}),
        ...typePatch,
        rir: setType === 'warmup' || setType === 'timed' ? null : rir,
        hitFailure: editDraft.hitFailure,
        note: editDraft.note.trim() || null,
      })
    } catch (err) {
      reportError(err, 'Could not save set', { label: 'Retry', onClick: () => void saveEditing(set) })
      return
    }
    cancelEditing()
  }

  async function deleteLoggedSet(set: ExerciseSet) {
    try {
      await deleteSet(set.id)
    } catch (err) {
      reportError(err, 'Could not delete set', { label: 'Retry', onClick: () => void deleteLoggedSet(set) })
      return
    }
    setDeleteConfirmId(null)
  }

  function quickAdd(repsValue: number, weightValue?: number) {
    const quickDraft: SetDraft = {
      reps: String(repsValue),
      partialReps,
      weight: weightValue === undefined ? '' : String(weightValue),
      note,
      multiplier,
      rir,
      side,
      setType: workingSetType,
      isWarmup: warmup,
      hitFailure,
    }
    if (weightValue !== undefined) {
      setWeight(String(weightValue))
    }
    setReps(String(repsValue))
    if (isGroupedSetType(workingSetType) && !warmup) {
      setWeight(quickDraft.weight as string)
      return
    }
    // Auto-submit after a short delay
    setTimeout(() => {
      // Capture the complete draft at click time. React may render new input
      // state before this delayed callback runs.
      void add(quickDraft)
    }, 100)
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Exercise header */}
      <div className="rounded-card border border-ink/[0.07] bg-surface px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex min-w-0 items-start gap-1.5">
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
                className="ol-card-title inline-flex min-h-11 min-w-0 flex-1 items-center wrap-break-word text-ink"
              >
                {exercise.name}
              </Link>
            </div>
            <p className="text-sm capitalize text-muted-deep">
              {exercise.equipment ?? 'bodyweight'}
              {/* normal-case: the line capitalizes the equipment name, which also turned "x" and "lb" into "X" and "Lb". */}
              {prescription && <span className="text-accent normal-case"> · {prescription}</span>}
            </p>
            {isUnilateral && (
              <p className="mt-1 text-xs text-accent/90">Unilateral: choose left or right for each set</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-xs text-muted-deep">
              {rows.filter(s => !s.isWarmup).length} sets
            </span>
          </div>
        </div>

        {progressionReasons.length > 0 && (
          <div className="mt-3 rounded-lg bg-base-deep px-3 py-2">
            <p className="text-xs font-semibold uppercase text-accent">
              {we.progressionAction ? PROGRESSION_LABELS[we.progressionAction] : 'Recommendation'}
            </p>
            <p className="mt-0.5 text-sm leading-5 text-muted-deep">
              {progressionReasons.join(' ')}
            </p>
          </div>
        )}

        {selectionReasons.length > 0 && (
          <details className="mt-3 rounded-lg bg-base-deep px-3 py-2">
            <summary className="cursor-pointer text-xs font-semibold uppercase text-accent">
              Why this exercise?
            </summary>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm leading-5 text-muted-deep">
              {selectionReasons.map((reason) => <li key={reason}>{reason}</li>)}
            </ul>
          </details>
        )}

        {isBarbell && plateWeight != null && plateWeight > 0 && (
          <div className="mt-3">
            <PlateBreakdown
              weightDisplay={plateWeight}
              units={units}
              barWeightKg={plan.barWeightKg}
              availablePlatesKg={plan.availablePlatesKg}
            />
          </div>
        )}

        {warmupPrescriptions.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-deep">
              {we.warmupSets?.length ? 'Warm-up plan:' : 'Quick warm-ups:'}
            </span>
            {warmupPrescriptions.map((warmup, index) => (
              <Button
                variant="secondary"
                size="sm"
                radius="lg"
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

      <PreviousPerformance performance={previousPerformance} units={units} />

      {/* Previous performance */}
      {rows.length > 0 && (
        <div className="rounded-card border border-ink/[0.07] bg-surface px-4 py-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="ol-card-title text-ink">Previous sets</h3>
            {hasWarmups && (
              <WarmupVisibilityToggle showWarmups={showWarmups} onChange={setShowWarmups} />
            )}
          </div>
          {hasWarmups && (
            <p className="ol-secondary mb-2 text-muted-deep">
              {showWarmups ? 'Warm-up rows shown' : 'Warm-up rows hidden'}
            </p>
          )}
          {visibleRows.length > 0 ? (
            <>
              <div className={`${isUnilateral
                ? 'hidden sm:grid sm:grid-cols-[auto_minmax(4.5rem,auto)_1fr_1fr_minmax(4.5rem,auto)_1fr_auto_auto'
                : 'hidden sm:grid sm:grid-cols-[auto_1fr_1fr_minmax(4.5rem,auto)_1fr_auto_auto'} items-center gap-3 pb-2 text-xs uppercase text-muted-deep`}>
                <span>Set</span>
                {isUnilateral && <span>Side</span>}
                <span>Reps</span>
                <span>Weight</span>
                <span>Type</span>
                <span>RIR</span>
                <span>Load</span>
                <span>Actions</span>
              </div>
              {visibleRows.map((s, i) => (
                <div key={s.id} className="border-t border-ink/[0.07]">
                  <div className={`grid grid-cols-2 ${isUnilateral
                    ? 'sm:grid-cols-[auto_minmax(4.5rem,auto)_1fr_1fr_minmax(4.5rem,auto)_1fr_auto_auto'
                    : 'sm:grid-cols-[auto_1fr_1fr_minmax(4.5rem,auto)_1fr_auto_auto'} items-center gap-3 py-2 tabular-nums`}>
                    <span className={`text-xs ${s.isWarmup ? 'text-brand' : 'text-muted'}`}>
                      <span className="sm:hidden">Set </span>
                      {s.isWarmup ? 'W' : i + 1}
                    </span>
                    {isUnilateral && <span className="text-xs text-muted-deep">{s.side ?? '—'}</span>}
                    <span className="text-sm text-ink">
                      <span className="sm:hidden">Reps: </span>
                      {s.reps ?? '—'}{s.partialReps != null ? ` +${s.partialReps} partial` : ''}
                    </span>
                    <span className="text-sm text-ink">
                      {s.weightKg != null ? Number(kgToDisplay(s.weightKg, units).toFixed(1)) : '—'} {units}
                    </span>
                    <span className="text-xs text-muted-deep">{SET_TYPE_LABELS[effectiveSetType(s)]}</span>
                    <span className="text-sm text-ink"><span className="sm:hidden">RIR: </span>{s.rir ?? '—'}</span>
                    <span className="text-xs text-muted-deep" title={`${Math.round(effectiveLoad(s))} kg-reps`}>
                      <span className="sm:hidden">Load: </span>
                      {Math.round(effectiveLoad(s))}
                    </span>
                    {editingSetId === s.id ? (
                      <span className="text-xs text-muted-deep">Editing</span>
                    ) : (
                      <div className="col-span-2 flex flex-wrap items-center justify-end gap-2 sm:col-span-1">
                        <Button
                          variant="tertiary" size="none" className="text-xs"
                          type="button"
                          onClick={() => startEditing(s)}
                          aria-label={`Edit set ${i + 1} for ${exercise.name}`}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="tertiary"
                          size="none"
                          radius="md"
                          type="button"
                          onClick={() => {
                            setEditingSetId(null)
                            setEditDraft(null)
                            setDeleteConfirmId(s.id)
                          }}
                          aria-label={`Delete set ${i + 1} for ${exercise.name}`}
                          className="text-xs"
                        >
                          Delete
                        </Button>
                      </div>
                    )}
                  </div>
                  {editingSetId === s.id && editDraft && (
                    <div className="rounded-lg bg-base-deep px-3 py-3">
                      <div className="grid grid-cols-2 gap-3 tabular-nums sm:grid-cols-3">
                        <label className="text-xs text-muted-deep">
                          Reps
                          <input
                            type="number"
                            inputMode="decimal"
                            enterKeyHint="done"
                            onKeyDown={dismissNumericKeyboardOnEnter}
                            min={0}
                            step={1}
                            value={editDraft.reps}
                            onChange={(e) => setEditDraft({ ...editDraft, reps: e.target.value })}
                            aria-label={`Reps for ${exercise.name} set ${i + 1}`}
                            className="mt-1 w-full rounded-lg border border-ink/10 bg-surface px-2 py-1.5 text-sm text-ink"
                          />
                        </label>
                        <label className="text-xs text-muted-deep">
                          Partial reps
                          <input
                            type="number"
                            inputMode="decimal"
                            enterKeyHint="done"
                            onKeyDown={dismissNumericKeyboardOnEnter}
                            min={0}
                            step={1}
                            value={editDraft.partialReps}
                            onChange={(e) => setEditDraft({ ...editDraft, partialReps: e.target.value })}
                            aria-label={`Partial reps for ${exercise.name} set ${i + 1}`}
                            className="mt-1 w-full rounded-lg border border-ink/10 bg-surface px-2 py-1.5 text-sm text-ink"
                          />
                        </label>
                        <label className="text-xs text-muted-deep">
                          Weight in {units === 'kg' ? 'kilograms' : 'pounds'}
                          <input
                            type="number"
                            inputMode="decimal"
                            enterKeyHint="done"
                            onKeyDown={dismissNumericKeyboardOnEnter}
                            min={0}
                            step="any"
                            value={editDraft.weight}
                            onChange={(e) => setEditDraft({ ...editDraft, weight: e.target.value })}
                            /*
                             * The unit has to be in the accessible name, because an aria-label
                             * REPLACES the visible label rather than adding to it - so the
                             * "Weight in kilograms/pounds" above never reached a screen-reader
                             * user. Here the unit genuinely varies with the lifter's setting, so
                             * they cannot fall back on assuming one.
                             */
                            aria-label={`Weight for ${exercise.name} set ${i + 1} in ${units === 'kg' ? 'kilograms' : 'pounds'}`}
                            className="mt-1 w-full rounded-lg border border-ink/10 bg-surface px-2 py-1.5 text-sm text-ink"
                          />
                        </label>
                        {isUnilateral && (
                          <label className="text-xs text-muted-deep">
                            Side
                            <select
                              value={editDraft.side}
                              onChange={(e) => setEditDraft({ ...editDraft, side: e.target.value as ExerciseSetSide | '' })}
                              aria-label={`Side for ${exercise.name} set ${i + 1}`}
                              className="mt-1 w-full rounded-lg border border-ink/10 bg-surface px-2 py-1.5 text-sm text-ink"
                            >
                              <option value="">Choose side</option>
                              <option value="left">Left</option>
                              <option value="right">Right</option>
                            </select>
                          </label>
                        )}
                        <label className="text-xs text-muted-deep">
                          Set type
                          <select
                            value={editDraft.setType}
                            onChange={(e) => setEditDraft({ ...editDraft, setType: e.target.value as SetType })}
                            aria-label={`Set type for ${exercise.name} set ${i + 1}`}
                            className="mt-1 w-full rounded-lg border border-ink/10 bg-surface px-2 py-1.5 text-sm text-ink"
                          >
                            {SET_TYPE_VALUES.map((value) => (
                              <option key={value} value={value}>{SET_TYPE_LABELS[value]}</option>
                            ))}
                          </select>
                        </label>
                        <label className="text-xs text-muted-deep">
                          Multiplier
                          <input
                            type="number"
                            inputMode="decimal"
                            enterKeyHint="done"
                            onKeyDown={dismissNumericKeyboardOnEnter}
                            min={0}
                            step="any"
                            value={editDraft.multiplier}
                            onChange={(e) => setEditDraft({ ...editDraft, multiplier: e.target.value })}
                            aria-label={`Multiplier for ${exercise.name} set ${i + 1}`}
                            placeholder="1"
                            className="mt-1 w-full rounded-lg border border-ink/10 bg-surface px-2 py-1.5 text-sm text-ink"
                          />
                        </label>
                        <label className="text-xs text-muted-deep">
                          RIR
                          <input
                            type="number"
                            inputMode="decimal"
                            enterKeyHint="done"
                            onKeyDown={dismissNumericKeyboardOnEnter}
                            min={0}
                            max={10}
                            step={1}
                            value={editDraft.rir}
                            onChange={(e) => setEditDraft({ ...editDraft, rir: e.target.value })}
                            aria-label={`RIR for ${exercise.name} set ${i + 1}`}
                            disabled={editDraft.setType === 'warmup' || editDraft.setType === 'timed'}
                            placeholder="—"
                            className="mt-1 w-full rounded-lg border border-ink/10 bg-surface px-2 py-1.5 text-sm text-ink disabled:opacity-40"
                          />
                        </label>
                        <label className="flex items-end gap-2 pb-1 text-xs text-muted-deep">
                          <input
                            type="checkbox"
                            checked={editDraft.hitFailure}
                            onChange={(e) => setEditDraft({ ...editDraft, hitFailure: e.target.checked })}
                            aria-label={`Failure for ${exercise.name} set ${i + 1}`}
                            className="h-4 w-4 accent-brand"
                          />
                          Failure
                        </label>
                      </div>
                      <label className="mt-3 block text-xs text-muted-deep">
                        Note
                        <input
                          value={editDraft.note}
                          onChange={(e) => setEditDraft({ ...editDraft, note: e.target.value })}
                          aria-label={`Note for ${exercise.name} set ${i + 1}`}
                          placeholder="Technique cue or set context"
                          className="mt-1 w-full rounded-lg border border-ink/10 bg-surface px-2 py-1.5 text-sm text-ink"
                        />
                      </label>
                      <div className="mt-3 flex justify-end gap-2">
                        <Button
                          variant="outline"
                          size="xs"
                          radius="lg"
                          type="button"
                          onClick={cancelEditing}
                          aria-label={`Cancel editing set ${i + 1} for ${exercise.name}`}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          type="button"
                          onClick={() => void saveEditing(s)}
                          aria-label={`Save set ${i + 1} for ${exercise.name}`}
                        >
                          Save
                        </Button>
                      </div>
                    </div>
                  )}
                  <SetSegmentEditor parent={s} segments={segmentsBySet.get(s.id) ?? []} units={units} setNumber={i + 1} exerciseName={exercise.name} />
                  {deleteConfirmId === s.id && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-danger/10 px-3 py-2 text-xs">
                      <span className="text-muted-deep">Delete this logged set? Derived totals will rebuild from the remaining rows.</span>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="danger"
                          size="xs"
                          radius="lg"
                          type="button"
                          onClick={() => void deleteLoggedSet(s)}
                          aria-label={`Confirm delete set ${i + 1} for ${exercise.name}`}
                        >
                          Delete set
                        </Button>
                        <Button
                          variant="outline"
                          size="xs"
                          radius="lg"
                          type="button"
                          onClick={() => setDeleteConfirmId(null)}
                          aria-label={`Keep set ${i + 1} for ${exercise.name}`}
                        >
                          Keep set
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </>
          ) : (
            <p className="text-xs text-muted-deep">Warm-up rows are hidden.</p>
          )}
        </div>
      )}

      {/* Fast log controls */}
      <fieldset disabled={saving} aria-busy={saving} className="min-w-0 rounded-card border border-ink/[0.07] bg-surface px-4 py-3">
        <h3 className="ol-card-title mb-3 text-ink">Quick log</h3>
        {isGroupedSetType(workingSetType) && <p className="mb-3 text-xs text-muted-deep">Quick buttons fill the parent bout. Add follow-on bouts, then log the complete group.</p>}
        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="selected"
            size="md"
            radius="lg"
            type="button"
            onClick={() => quickAdd(we.targetReps || 8, targetWeightDisplay || undefined)}
            disabled={isUnilateral && !side}
            title={isUnilateral && !side ? 'Choose a side before logging a unilateral set' : undefined}
            className="w-full"
            aria-label={`Fill target reps and weight for ${exercise.name}`}
          >
            Target: {we.targetReps || 8} reps
          </Button>
          <Button
            variant="secondary"
            size="md"
            radius="lg"
            type="button"
            onClick={() => quickAdd(we.targetReps || 8)}
            disabled={isUnilateral && !side}
            title={isUnilateral && !side ? 'Choose a side before logging a unilateral set' : undefined}
            className="w-full"
            aria-label={`Fill target reps for ${exercise.name} without weight`}
          >
            {we.targetReps || 8} reps (no weight)
          </Button>
          <Button
            variant="secondary"
            size="md"
            radius="lg"
            type="button"
            onClick={() => quickAdd(5)}
            disabled={isUnilateral && !side}
            title={isUnilateral && !side ? 'Choose a side before logging a unilateral set' : undefined}
            className="w-full"
            aria-label={`Fill 5 reps for ${exercise.name}`}
          >
            5 reps
          </Button>
          <Button
            variant="secondary"
            size="md"
            radius="lg"
            type="button"
            onClick={() => quickAdd(10)}
            disabled={isUnilateral && !side}
            title={isUnilateral && !side ? 'Choose a side before logging a unilateral set' : undefined}
            className="w-full"
            aria-label={`Fill 10 reps for ${exercise.name}`}
          >
            10 reps
          </Button>
        </div>

        {/* Manual entry */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs text-muted-deep">Reps</label>
            <input
              aria-label={`Reps for new ${exercise.name} set`}
              value={reps}
              onChange={(e) => setReps(e.target.value)}
              inputMode="numeric"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              placeholder={draftTarget.targetReps != null ? String(draftTarget.targetReps) : 'reps'}
              className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-deep">Partial reps</label>
            <input
              type="number"
              min={0}
              step={1}
              value={partialReps}
              onChange={(e) => setPartialReps(e.target.value)}
              inputMode="numeric"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              placeholder="0"
              aria-label={`Partial reps for new ${exercise.name} set`}
              className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-deep">Weight in {units === 'kg' ? 'kilograms' : 'pounds'}</label>
            <input
              aria-label={`Weight for new ${exercise.name} set in ${units === 'kg' ? 'kilograms' : 'pounds'}`}
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              inputMode="decimal"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              placeholder={draftWeightPlaceholder != null ? String(draftWeightPlaceholder) : units}
              className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            />
          </div>
          <label className="min-w-0 text-xs text-muted-deep">
            Multiplier
            <input
              aria-label={`Multiplier for new ${exercise.name} set`}
              value={multiplier}
              onChange={(event) => setMultiplier(event.target.value)}
              inputMode="decimal"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              placeholder="1"
              className="mt-1 w-full min-w-0 rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            />
          </label>
          {isUnilateral && (
            <div>
              <label className="mb-1 block text-xs text-muted-deep">Side</label>
              <select
                aria-label={`Side for new ${exercise.name} set`}
                value={side}
                onChange={(e) => setSide(e.target.value as ExerciseSetSide | '')}
                className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
              >
                <option value="">Choose side</option>
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs text-muted-deep">RIR</label>
            <input
              type="number"
              min={0}
              max={10}
              step={1}
              value={rir}
              onChange={(e) => setRir(e.target.value)}
              inputMode="numeric"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              placeholder={we.targetRir != null ? String(we.targetRir) : '—'}
              aria-label={`RIR for new ${exercise.name} set`}
              className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            />
          </div>
        </div>

        <label className="mt-4 block text-xs text-muted-deep">
          Note (optional)
          <input
            aria-label={`Note for new ${exercise.name} set`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Technique cue or set context"
            className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </label>
        <label className="mt-4 block text-xs text-muted-deep">
          Working set type
          <select
            aria-label={`Set type for new ${exercise.name} set`}
            value={workingSetType}
            onChange={(e) => chooseSetType(e.target.value as LoggableSetType)}
            className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          >
            {LOGGABLE_SET_TYPE_VALUES.map((value) => (
              <option key={value} value={value}>{SET_TYPE_LABELS[value]}</option>
            ))}
          </select>
        </label>

        {isGroupedSetType(workingSetType) && (
          <div className="mt-4 min-w-0">
            <GroupedSetDraftEditor
              type={workingSetType}
              drafts={boutDrafts}
              onChange={setBoutDrafts}
              units={units}
              parentWeight={weight}
              exerciseName={exercise.name}
            />
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              size="xs"
              radius="lg"
              type="button"
              onClick={prefillFromLast}
              disabled={!lastWorking}
              title="Copy last set"
              aria-label={`Copy last set for ${exercise.name}`}
            >
              Copy last
            </Button>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={hitFailure}
                onChange={(e) => setHitFailure(e.target.checked)}
                title="failure / no more reps"
                className="h-4 w-4 accent-brand"
              />
              <span className="text-xs text-muted-deep">Failure</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={warmup}
                onChange={(e) => {
                  setWarmup(e.target.checked)
                  if (e.target.checked && isGroupedSetType(workingSetType)) chooseSetType('normal')
                }}
                title="warm-up set"
                className="h-4 w-4 accent-brand"
              />
              <span className="text-xs text-muted-deep">Warm-up</span>
            </div>
          </div>
          <Button
            variant="primary"
            size="md"
            radius="lg"
            type="button"
            onClick={() => add()}
            aria-label={`Log set for ${exercise.name}`}
          >
            Log Set
          </Button>
        </div>
      </fieldset>

      {/* Navigation */}
      <div className="grid grid-cols-2 gap-3">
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

      <ExerciseFeedbackControl exerciseId={exercise.id} exerciseName={exercise.name} compact />
    </div>
  )
}
