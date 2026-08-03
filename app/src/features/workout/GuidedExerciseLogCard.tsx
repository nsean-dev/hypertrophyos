import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import { logSet } from '../../db/operations'
import { displayToKg, kgToDisplay } from '../../lib/units'
import { parseNonNegative } from '../../lib/num'
import { effectiveLoad } from '../../lib/volume'
import { reportError } from '../../ui/errors'
import { usePlanConfig, usePreviousExercisePerformance } from '../../ui/hooks'
import PlateBreakdown from './PlateBreakdown'
import ExerciseFeedbackControl from '../library/ExerciseFeedbackControl'
import PreviousPerformance from './PreviousPerformance'
import WarmupVisibilityToggle from './WarmupVisibilityToggle'
import type { Units, WarmupSetPrescription, WorkoutExercise } from '../../types'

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
}

interface SetDraft {
  reps: string | number
  partialReps: string | number
  weight: string | number
  note: string
  multiplier: string
  rir: string
  isWarmup: boolean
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
  const [note, setNote] = useState('')
  const [multiplier, setMultiplier] = useState('')
  const targetRirDefault = we.targetRir == null ? '' : String(we.targetRir)
  const [rir, setRir] = useState(targetRirDefault)
  const [hitFailure, setHitFailure] = useState(false)
  const [warmup, setWarmup] = useState(false)
  const [showWarmups, setShowWarmups] = useState(true)

  if (!exercise) return null
  const rows = sets ?? []
  const lastWorking = [...rows].reverse().find((s) => !s.isWarmup)
  const hasWarmups = rows.some((s) => s.isWarmup)
  const hasWorkingSets = rows.some((s) => !s.isWarmup)
  const visibleRows = showWarmups ? rows : rows.filter((s) => !s.isWarmup)
  const progressionReasons = we.progressionReasons ?? []

  // Generator prescription (if this slot was generated), shown + used as placeholders.
  const targetWeightDisplay =
    we.targetWeightKg != null ? Number(kgToDisplay(we.targetWeightKg, units).toFixed(1)) : null
  const prescription =
    we.targetSets != null && we.targetReps != null
      ? `${we.targetSets} x ${we.targetReps}${targetWeightDisplay != null ? ` @ ${targetWeightDisplay} ${units}` : ''}${we.targetRir != null ? ` · RIR ${we.targetRir}` : ''}`
      : we.targetRir != null ? `Target RIR ${we.targetRir}` : null

  // Plate calculator: for barbell lifts, break down the entered (or prescribed) weight.
  const isBarbell = exercise.equipment === 'barbell' || exercise.equipment === 'e-z curl bar'
  const plateWeight = parseNonNegative(weight) ?? targetWeightDisplay
  const legacyWarmupPrescriptions: WarmupSetPrescription[] =
    plan.warmupSetsEnabled &&
    exercise.mechanic === 'compound' &&
    we.targetWeightKg != null &&
    we.targetWeightKg > 0
      ? [
        { reps: 5, weightKg: we.targetWeightKg * 0.5 },
        { reps: 3, weightKg: we.targetWeightKg * 0.75 },
      ]
      : []
  const warmupPrescriptions =
    !hasWarmups && !hasWorkingSets
      ? we.warmupSets && we.warmupSets.length > 0 ? we.warmupSets : legacyWarmupPrescriptions
      : []

  async function add(
    draft: SetDraft = {
      reps,
      partialReps,
      weight,
      note,
      multiplier,
      rir,
      isWarmup: warmup,
      hitFailure,
    },
  ) {
    const r = parseNonNegative(String(draft.reps))
    const partial = parseNonNegative(String(draft.partialReps))
    const wDisplay = parseNonNegative(String(draft.weight))
    const m = parseNonNegative(draft.multiplier)
    const rpeReserve = parseNonNegative(draft.rir)
    const weightKg = wDisplay == null ? null : displayToKg(wDisplay, units)
    const cleanNote = draft.note.trim()
    try {
      await logSet(we.id, {
        reps: r,
        weightKg,
        isWarmup: draft.isWarmup,
        multiplier: m ?? 1,
        ...(partial == null ? {} : { partialReps: partial }),
        rir: draft.isWarmup ? null : rpeReserve,
        hitFailure: draft.hitFailure,
        note: cleanNote || null,
      })
    } catch (err) {
      reportError(err, 'Could not log set')
      return
    }
    setReps('')
    setPartialReps('')
    setWeight('')
    setNote('')
    setMultiplier('')
    setRir(targetRirDefault)
    setHitFailure(false)
    if (!draft.isWarmup) onSetLogged(we.restSeconds)
  }

  async function addWarmupSet(warmup: WarmupSetPrescription) {
    try {
      await logSet(we.id, {
        reps: warmup.reps,
        weightKg: warmup.weightKg,
        isWarmup: true,
        multiplier: 1,
        rir: null,
        hitFailure: false,
      })
    } catch (err) {
      reportError(err, 'Could not log warm-up')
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
  }

  function quickAdd(repsValue: number, weightValue?: number) {
    const quickDraft: SetDraft = {
      reps: String(repsValue),
      partialReps,
      weight: weightValue === undefined ? '' : String(weightValue),
      note,
      multiplier,
      rir,
      isWarmup: warmup,
      hitFailure,
    }
    if (weightValue !== undefined) {
      setWeight(String(weightValue))
    }
    setReps(String(repsValue))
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
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {we.isFocus && (
                <span className="shrink-0 rounded bg-brand/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand">
                  Focus
                </span>
              )}
              {we.supersetGroup != null && (
                <span
                  title="Superset group"
                  className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted"
                >
                  S{we.supersetGroup}
                </span>
              )}
              <Link to={`/library/${exercise.id}`} className="truncate text-lg font-semibold text-ink">
                {exercise.name}
              </Link>
            </div>
            <p className="text-sm capitalize text-muted-deep">
              {exercise.equipment ?? 'bodyweight'}
              {prescription && <span className="text-accent/80"> - {prescription}</span>}
            </p>
          </div>
          <div className="flex items-center gap-2">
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
              <button
                key={`${warmup.reps}-${warmup.weightKg ?? 'bodyweight'}-${index}`}
                onClick={() => addWarmupSet(warmup)}
                className="rounded-lg bg-surface-2 px-3 py-2 text-muted hover:text-ink"
              >
                {warmup.reps} @ {warmup.weightKg == null
                  ? 'bodyweight'
                  : `${Number(kgToDisplay(warmup.weightKg, units).toFixed(1))} ${units}`}
              </button>
            ))}
          </div>
        )}
      </div>

      <PreviousPerformance performance={previousPerformance} units={units} />

      {/* Previous performance */}
      {rows.length > 0 && (
        <div className="rounded-card border border-ink/[0.07] bg-surface px-4 py-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">Previous Sets</h3>
            {hasWarmups && (
              <WarmupVisibilityToggle showWarmups={showWarmups} onChange={setShowWarmups} />
            )}
          </div>
          {hasWarmups && (
            <p className="mb-2 text-[11px] text-muted-deep">
              {showWarmups ? 'Warm-up rows shown' : 'Warm-up rows hidden'}
            </p>
          )}
          {visibleRows.length > 0 ? (
            <>
              <div className="grid grid-cols-[auto_1fr_1fr_1fr_auto] items-center gap-3 pb-2 text-xs uppercase text-muted-deep">
                <span>Set</span>
                <span>Reps</span>
                <span>Weight</span>
                <span>RIR</span>
                <span>Load</span>
              </div>
              {visibleRows.map((s, i) => (
                <div key={s.id} className="grid grid-cols-[auto_1fr_1fr_1fr_auto] items-center gap-3 py-2 border-t border-ink/[0.07]">
                  <span className={`text-xs ${s.isWarmup ? 'text-brand' : 'text-muted'}`}>
                    {s.isWarmup ? 'W' : i + 1}
                  </span>
                  <span className="text-sm text-ink">
                    {s.reps ?? '-'}{s.partialReps != null ? ` +${s.partialReps} partial` : ''}
                  </span>
                  <span className="text-sm text-ink">
                    {s.weightKg != null ? Number(kgToDisplay(s.weightKg, units).toFixed(1)) : '-'} {units}
                  </span>
                  <span className="text-sm text-ink">{s.rir ?? '-'}</span>
                  <span className="text-xs text-muted-deep" title={`${Math.round(effectiveLoad(s))} kg-reps`}>
                    {Math.round(effectiveLoad(s))}
                  </span>
                </div>
              ))}
            </>
          ) : (
            <p className="text-xs text-muted-deep">Warm-up rows are hidden.</p>
          )}
        </div>
      )}

      {/* Fast log controls */}
      <div className="rounded-card border border-ink/[0.07] bg-surface px-4 py-3">
        <h3 className="mb-3 text-sm font-semibold text-ink">Quick Log</h3>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => quickAdd(we.targetReps || 8, targetWeightDisplay || undefined)}
            className="rounded-lg bg-accent/20 py-3 text-sm font-semibold text-accent hover:bg-accent/30"
          >
            Target: {we.targetReps || 8} reps
          </button>
          <button
            onClick={() => quickAdd(we.targetReps || 8)}
            className="rounded-lg bg-surface-2 py-3 text-sm font-semibold text-muted hover:text-ink"
          >
            {we.targetReps || 8} reps (no weight)
          </button>
          <button
            onClick={() => quickAdd(5)}
            className="rounded-lg bg-surface-2 py-3 text-sm font-semibold text-muted hover:text-ink"
          >
            5 reps
          </button>
          <button
            onClick={() => quickAdd(10)}
            className="rounded-lg bg-surface-2 py-3 text-sm font-semibold text-muted hover:text-ink"
          >
            10 reps
          </button>
        </div>

        {/* Manual entry */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs text-muted-deep">Reps</label>
            <input
              value={reps}
              onChange={(e) => setReps(e.target.value)}
              inputMode="numeric"
              placeholder={we.targetReps != null ? String(we.targetReps) : 'reps'}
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
              placeholder="0"
              aria-label="Partial reps"
              className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-deep">Weight ({units})</label>
            <input
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              inputMode="decimal"
              placeholder={targetWeightDisplay != null ? String(targetWeightDisplay) : units}
              className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            />
          </div>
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
              placeholder={we.targetRir != null ? String(we.targetRir) : '-'}
              aria-label="Reps in reserve"
              className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            />
          </div>
        </div>

        <label className="mt-4 block text-xs text-muted-deep">
          Note (optional)
          <input
            aria-label="Set note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Technique cue or set context"
            className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </label>

        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={prefillFromLast}
              disabled={!lastWorking}
              title="Copy last set"
              className="rounded-lg border border-ink/10 px-3 py-2 text-xs text-muted-deep disabled:opacity-30"
            >
              Copy Last
            </button>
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
                onChange={(e) => setWarmup(e.target.checked)}
                title="warm-up set"
                className="h-4 w-4 accent-brand"
              />
              <span className="text-xs text-muted-deep">Warm-up</span>
            </div>
          </div>
          <button
            onClick={() => add()}
            className="rounded-lg bg-accent px-6 py-3 text-sm font-bold text-accent-ink"
          >
            Log Set
          </button>
        </div>
      </div>

      {/* Navigation */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={onPrevious}
          disabled={isFirst}
          className={`rounded-card px-4 py-3 text-sm font-medium ${isFirst ? 'border border-ink/10 text-muted opacity-40' : 'bg-surface-2 text-ink'}`}
        >
          ← Previous Exercise
        </button>
        <button
          onClick={onNext}
          disabled={isLast}
          className={`rounded-card px-4 py-3 text-sm font-medium ${isLast ? 'border border-ink/10 text-muted opacity-40' : 'bg-surface-2 text-ink'}`}
        >
          Next Exercise →
        </button>
      </div>

      <ExerciseFeedbackControl exerciseId={exercise.id} compact />
    </div>
  )
}
