import { useState } from 'react'
import { dismissNumericKeyboardOnEnter } from './numericKeyboard'
import type {
  ProgramPrescriptionScope,
  TemplateExercisePrescriptionPatch,
} from '../db/operations'
import { parseFinite } from '../lib/num'
import { SET_TYPE_LABELS } from '../lib/setType'
import { LOGGABLE_SET_TYPE_VALUES, type LoggableSetType } from '../lib/groupedSet'
import { reportError, surface } from './errors'
import { Button } from './Button'
import type { ProgressionMode, TemplateExercise, WarmupSetPrescription } from '../types'

interface TemplatePrescriptionDraft {
  targetSets: string
  targetReps: string
  setType: string
  minReps: string
  maxReps: string
  progressionMode: string
  tempoNotes: string
  targetRir: string
  targetWeightKg: string
  targetDurationS: string
  roundDurationsS: string
  roundRestSeconds: string
  warmupSets: WarmupDraft[]
  restSeconds: string
}

interface WarmupDraft {
  reps: string
  weightKg: string
}

function draftForTemplateExercise(slot: TemplateExercise, supportsWarmup: boolean): TemplatePrescriptionDraft {
  const isTimed = slot.targetDurationS != null
  return {
    targetSets: slot.targetSets == null ? '' : String(slot.targetSets),
    targetReps: isTimed || slot.targetReps == null ? '' : String(slot.targetReps),
    setType: isTimed ? '' : slot.setType ?? '',
    minReps: isTimed || slot.minReps == null ? '' : String(slot.minReps),
    maxReps: isTimed || slot.maxReps == null ? '' : String(slot.maxReps),
    progressionMode: isTimed ? '' : slot.progressionMode ?? '',
    tempoNotes: isTimed ? '' : slot.tempoNotes ?? '',
    targetRir: isTimed || slot.targetRir == null ? '' : String(slot.targetRir),
    targetWeightKg: isTimed || slot.targetWeightKg == null ? '' : String(slot.targetWeightKg),
    targetDurationS: slot.targetDurationS == null ? '' : String(slot.targetDurationS),
    roundDurationsS: slot.roundDurationsS?.join(', ') ?? '',
    roundRestSeconds: slot.roundRestSeconds?.join(', ') ?? '',
    warmupSets: supportsWarmup
      ? (slot.warmupSets ?? []).map((warmup) => ({
        reps: String(warmup.reps),
        weightKg: warmup.weightKg == null ? '' : String(warmup.weightKg),
      }))
      : [],
    restSeconds: slot.restSeconds == null ? '' : String(slot.restSeconds),
  }
}

function parsePrescriptionDraftValue(raw: string, label: string): number | null {
  if (raw.trim() === '') return null
  const value = parseFinite(raw)
  if (value == null || value < 0) throw new Error(`${label} must be blank or a non-negative number.`)
  return value
}

function parseDurationDraftValue(raw: string): number | null {
  if (raw.trim() === '') return null
  const value = parseFinite(raw)
  if (value == null || value <= 0) throw new Error('Duration must be blank or a positive number.')
  return Math.max(1, Math.round(value))
}

function parseTargetRirDraftValue(raw: string): number | null {
  if (raw.trim() === '') return null
  const value = parseFinite(raw)
  if (value == null || value < 0 || value > 10) {
    throw new Error('Target RIR must be blank or a number from 0 through 10.')
  }
  return Math.round(value)
}

function parseRepBoundDraftValue(raw: string, label: string): number | null {
  if (raw.trim() === '') return null
  const value = parseFinite(raw)
  if (value == null || value < 1 || !Number.isInteger(value)) {
    throw new Error(`${label} must be blank or a whole number of at least 1.`)
  }
  return value
}

function parseProgressionModeDraftValue(raw: string): ProgressionMode | null {
  if (raw === '') return null
  if (raw !== 'reps_first' && raw !== 'weight_first') {
    throw new Error('Progression mode must be plan default, reps first, or weight first.')
  }
  return raw
}

function parsePlannedSetTypeDraftValue(raw: string): LoggableSetType | null {
  if (raw === '') return null
  if (!(LOGGABLE_SET_TYPE_VALUES as readonly string[]).includes(raw)) {
    throw new Error('Set type must be normal, back-off, AMRAP, drop set, or myo-reps.')
  }
  return raw as LoggableSetType
}

function parseWarmupDrafts(rows: WarmupDraft[]): WarmupSetPrescription[] | null {
  if (rows.length === 0) return null
  if (rows.length > 4) throw new Error('Warm-up plans can contain at most four ramps.')
  return rows.map((row, index) => {
    const reps = parseFinite(row.reps)
    if (reps == null || reps < 1 || !Number.isInteger(reps)) {
      throw new Error('Warm-up ' + (index + 1) + ' reps must be a whole number of at least 1.')
    }
    const weightKg = parsePrescriptionDraftValue(row.weightKg, 'Warm-up ' + (index + 1) + ' weight')
    return { reps, weightKg }
  })
}

function parseRoundScheduleDraft(
  raw: string,
  label: string,
  targetSets: number | null,
  minimum: number,
): number[] | null {
  if (raw.trim() === '') return null
  const roundCount = targetSets == null ? null : Math.round(targetSets)
  if (roundCount == null || roundCount < 1) {
    throw new Error(`Set a positive Sets value before entering ${label.toLowerCase()}.`)
  }
  const values = raw.split(',').map((part, index) => {
    const value = parseFinite(part.trim())
    if (value == null || value < minimum) {
      const requirement = minimum === 0 ? 'a non-negative' : 'a positive'
      throw new Error(`${label} ${index + 1} must be ${requirement} number.`)
    }
    return Math.max(minimum, Math.round(value))
  })
  if (values.length !== roundCount) {
    throw new Error(`${label} must contain exactly ${roundCount} values.`)
  }
  return values
}

export function TemplatePrescriptionForm({
  slot,
  exerciseName,
  exerciseContext,
  disabled,
  supportsWarmup = true,
  programScoped = false,
  currentCycleIndex,
  onSave,
}: {
  slot: TemplateExercise
  exerciseName: string
  exerciseContext?: string
  disabled: boolean
  supportsWarmup?: boolean
  programScoped?: boolean
  currentCycleIndex?: number
  onSave: (patch: TemplateExercisePrescriptionPatch, scope: ProgramPrescriptionScope) => Promise<void>
}) {
  const inputContext = exerciseContext ?? exerciseName
  const [draft, setDraft] = useState(() => draftForTemplateExercise(slot, supportsWarmup))
  const [scope, setScope] = useState<ProgramPrescriptionScope>('this_day')
  const [saving, setSaving] = useState(false)

  function change(field: keyof TemplatePrescriptionDraft, value: string) {
    setDraft((current) => ({
      ...current,
      [field]: value,
      ...(field === 'targetDurationS'
        ? value.trim() !== ''
          ? {
            targetReps: '',
            minReps: '',
            maxReps: '',
            progressionMode: '',
            setType: '',
            tempoNotes: '',
            targetRir: '',
            targetWeightKg: '',
            warmupSets: [],
          }
          : { roundDurationsS: '', roundRestSeconds: '' }
        : {}),
    }))
  }

  async function save() {
    if (disabled || saving) return
    setSaving(true)
    try {
      const targetDurationS = parseDurationDraftValue(draft.targetDurationS)
      const targetSets = parsePrescriptionDraftValue(draft.targetSets, 'Sets')
      const prescription = {
        targetSets,
        targetReps:
          targetDurationS == null
            ? parsePrescriptionDraftValue(draft.targetReps, 'Reps')
            : null,
        setType: targetDurationS == null ? parsePlannedSetTypeDraftValue(draft.setType) : null,
        minReps:
          targetDurationS == null
            ? parseRepBoundDraftValue(draft.minReps, 'Minimum reps')
            : null,
        maxReps:
          targetDurationS == null
            ? parseRepBoundDraftValue(draft.maxReps, 'Maximum reps')
            : null,
        progressionMode:
          targetDurationS == null ? parseProgressionModeDraftValue(draft.progressionMode) : null,
        tempoNotes: targetDurationS == null ? draft.tempoNotes.trim() || null : null,
        targetRir: targetDurationS == null ? parseTargetRirDraftValue(draft.targetRir) : null,
        targetWeightKg:
          targetDurationS == null
            ? parsePrescriptionDraftValue(draft.targetWeightKg, 'Weight')
            : null,
        targetDurationS,
        roundDurationsS:
          targetDurationS == null
            ? null
            : parseRoundScheduleDraft(draft.roundDurationsS, 'Round durations', targetSets, 1),
        roundRestSeconds:
          targetDurationS == null
            ? null
            : parseRoundScheduleDraft(draft.roundRestSeconds, 'Round rest', targetSets, 0),
        warmupSets: supportsWarmup && targetDurationS == null ? parseWarmupDrafts(draft.warmupSets) : null,
        restSeconds: parsePrescriptionDraftValue(draft.restSeconds, 'Rest'),
      }
      const retrySave = () => onSave(prescription, scope)
      await surface(
        retrySave(),
        'Could not save exercise prescription',
        retrySave,
      )
    } catch (err) {
      reportError(err, 'Could not save exercise prescription')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-12">
      <label className="ol-secondary flex flex-col gap-1 text-muted-deep">
        Sets
        <input
          type="number"
          inputMode="decimal"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          min={1}
          step={1}
          value={draft.targetSets}
          aria-label={`Sets for ${inputContext}`}
          onChange={(e) => change('targetSets', e.target.value)}
          className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
        />
      </label>
      <label className="ol-secondary flex flex-col gap-1 text-muted-deep">
        Target RIR
        <input
          type="number"
          inputMode="decimal"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          min={0}
          max={10}
          step={1}
          value={draft.targetRir}
          disabled={draft.targetDurationS.trim() !== ''}
          aria-label={`Target RIR for ${inputContext}`}
          onChange={(e) => change('targetRir', e.target.value)}
          placeholder="optional"
          className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink disabled:opacity-50"
        />
      </label>
      <label className="ol-secondary flex flex-col gap-1 text-muted-deep">
        Reps
        <input
          type="number"
          inputMode="decimal"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          min={1}
          step={1}
          value={draft.targetReps}
          disabled={draft.targetDurationS.trim() !== ''}
          aria-label={`Reps for ${inputContext}`}
          onChange={(e) => change('targetReps', e.target.value)}
          className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink disabled:opacity-50"
        />
      </label>
      <label className="ol-secondary flex flex-col gap-1 text-muted-deep">
        Min reps
        <input
          type="number"
          inputMode="decimal"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          min={1}
          step={1}
          value={draft.minReps}
          disabled={draft.targetDurationS.trim() !== ''}
          aria-label={`Minimum reps for ${inputContext}`}
          onChange={(e) => change('minReps', e.target.value)}
          placeholder="optional"
          className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink disabled:opacity-50"
        />
      </label>
      <label className="ol-secondary flex flex-col gap-1 text-muted-deep">
        Max reps
        <input
          type="number"
          inputMode="decimal"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          min={1}
          step={1}
          value={draft.maxReps}
          disabled={draft.targetDurationS.trim() !== ''}
          aria-label={`Maximum reps for ${inputContext}`}
          onChange={(e) => change('maxReps', e.target.value)}
          placeholder="optional"
          className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink disabled:opacity-50"
        />
      </label>
      <label className="ol-secondary flex flex-col gap-1 text-muted-deep">
        Progression
        <select
          value={draft.progressionMode}
          disabled={draft.targetDurationS.trim() !== ''}
          aria-label={`Progression mode for ${inputContext}`}
          onChange={(e) => change('progressionMode', e.target.value)}
          className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink disabled:opacity-50"
        >
          <option value="">Plan default</option>
          <option value="reps_first">Reps first</option>
          <option value="weight_first">Weight first</option>
        </select>
      </label>
      <label className="ol-secondary flex flex-col gap-1 text-muted-deep">
        Set type
        <select
          value={draft.setType}
          disabled={draft.targetDurationS.trim() !== ''}
          aria-label={`Set type for ${inputContext}`}
          onChange={(e) => change('setType', e.target.value)}
          className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink disabled:opacity-50"
        >
          <option value="">Normal</option>
          {LOGGABLE_SET_TYPE_VALUES.filter((value) => value !== 'normal').map((value) => (
            <option key={value} value={value}>{SET_TYPE_LABELS[value]}</option>
          ))}
        </select>
      </label>
      <label className="ol-secondary col-span-2 flex flex-col gap-1 text-muted-deep sm:col-span-4">
        Tempo notes
        <input
          type="text"
          value={draft.tempoNotes}
          disabled={draft.targetDurationS.trim() !== ''}
          aria-label={`Tempo notes for ${inputContext}`}
          onChange={(e) => change('tempoNotes', e.target.value)}
          placeholder="e.g. 3-1-1"
          className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink disabled:opacity-50"
        />
      </label>
      <label className="ol-secondary flex flex-col gap-1 text-muted-deep">
        Weight (kilograms)
        <input
          type="number"
          inputMode="decimal"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          min={0}
          step={0.25}
          value={draft.targetWeightKg}
          disabled={draft.targetDurationS.trim() !== ''}
          /*
           * The unit belongs in the ACCESSIBLE name, not only the visible one. An aria-label
           * replaces the visible label rather than adding to it, so "Weight (kilograms)" above was
           * never reaching a screen-reader user - they heard "Weight for Bench Press" and no unit.
           *
           * This field is kilograms unconditionally, whatever display units the lifter uses
           * elsewhere in the app, so entering 225 meaning pounds prescribes 225 kg - about 496 lb.
           * The exercise name stays so several slots on one screen remain distinguishable.
           */
          aria-label={`Weight in kilograms for ${inputContext}`}
          onChange={(e) => change('targetWeightKg', e.target.value)}
          className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink disabled:opacity-50"
        />
      </label>
      <label className="ol-secondary flex flex-col gap-1 text-muted-deep">
        Duration (seconds)
        <input
          type="number"
          inputMode="decimal"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          min={1}
          step={1}
          value={draft.targetDurationS}
          aria-label={`Duration for ${inputContext}`}
          onChange={(e) => change('targetDurationS', e.target.value)}
          placeholder="optional for timed"
          className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
        />
      </label>
      {supportsWarmup && draft.targetDurationS.trim() === '' && (
        <div className="col-span-2 rounded-sm border border-ink/10 bg-base-deep p-2 sm:col-span-12">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
          <p className="ol-secondary font-semibold text-muted-deep">Warm-up plan</p>
          <p className="text-eyebrow text-muted-deep">Optional ramps · kilograms internally</p>
            </div>
            <Button
              variant="secondary"
              size="xs"
              radius="md"
              type="button"
              disabled={disabled || saving || draft.warmupSets.length >= 4}
              aria-label={draft.warmupSets.length >= 4 ? 'Warm-up plan is full' : 'Add warm-up ramp for ' + inputContext}
              onClick={() => setDraft((current) => ({
                ...current,
                warmupSets: [...current.warmupSets, { reps: '5', weightKg: '' }],
              }))}
            >
              Add ramp
            </Button>
          </div>
          {draft.warmupSets.length === 0 ? (
            <p className="mt-1 text-eyebrow text-muted-deep">No authored ramps; generated or quick warm-ups remain unchanged.</p>
          ) : (
            <div className="mt-2 flex flex-col gap-1.5">
              {draft.warmupSets.map((warmup, index) => (
                <div key={index} className="flex flex-wrap items-end gap-2">
                  <label className="text-eyebrow flex min-w-24 flex-1 flex-col gap-1 text-muted-deep">
                    Ramp {index + 1} reps
                    <input
                      type="number"
                      inputMode="decimal"
                      enterKeyHint="done"
                      onKeyDown={dismissNumericKeyboardOnEnter}
                      min={1}
                      step={1}
                      value={warmup.reps}
                      aria-label={'Warm-up ' + (index + 1) + ' reps for ' + inputContext}
                      onChange={(e) => setDraft((current) => ({
                        ...current,
                        warmupSets: current.warmupSets.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, reps: e.target.value } : item,
                        ),
                      }))}
                      className="w-full rounded-sm border border-ink/10 bg-surface px-2 py-1.5 text-xs text-ink"
                    />
                  </label>
                  <label className="text-eyebrow flex min-w-28 flex-1 flex-col gap-1 text-muted-deep">
                    Load (kilograms)
                    <input
                      type="number"
                      inputMode="decimal"
                      enterKeyHint="done"
                      onKeyDown={dismissNumericKeyboardOnEnter}
                      min={0}
                      step={0.25}
                      value={warmup.weightKg}
                      aria-label={'Warm-up ' + (index + 1) + ' weight for ' + inputContext}
                      onChange={(e) => setDraft((current) => ({
                        ...current,
                        warmupSets: current.warmupSets.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, weightKg: e.target.value } : item,
                        ),
                      }))}
                      placeholder="bodyweight"
                      className="w-full rounded-sm border border-ink/10 bg-surface px-2 py-1.5 text-xs text-ink"
                    />
                  </label>
                  <Button
                    variant="outline"
                    size="xs"
                    radius="md"
                    type="button"
                    aria-label={'Remove warm-up ' + (index + 1) + ' for ' + inputContext}
                    disabled={disabled || saving}
                    onClick={() => setDraft((current) => ({
                      ...current,
                      warmupSets: current.warmupSets.filter((_, itemIndex) => itemIndex !== index),
                    }))}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <label className="ol-secondary flex flex-col gap-1 text-muted-deep">
        Rest (seconds)
        <input
          type="number"
          inputMode="decimal"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          min={0}
          step={5}
          value={draft.restSeconds}
          aria-label={`Rest for ${inputContext}`}
          onChange={(e) => change('restSeconds', e.target.value)}
          className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
        />
      </label>
      {draft.targetDurationS.trim() !== '' && (
        <>
          <label className="ol-secondary flex flex-col gap-1 text-muted-deep">
            Round durations (seconds)
            <input
              type="text"
              inputMode="numeric"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              value={draft.roundDurationsS}
              aria-label={`Round durations for ${inputContext}`}
              onChange={(e) => change('roundDurationsS', e.target.value)}
              placeholder="e.g. 30, 45, 60"
              className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
            />
          </label>
          <label className="ol-secondary flex flex-col gap-1 text-muted-deep">
            Round rest (seconds)
            <input
              type="text"
              inputMode="numeric"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              value={draft.roundRestSeconds}
              aria-label={`Round rest for ${inputContext}`}
              onChange={(e) => change('roundRestSeconds', e.target.value)}
              placeholder="e.g. 15, 20, 25"
              className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
            />
          </label>
        </>
      )}
      {programScoped && (
        <label className="ol-secondary col-span-2 flex flex-col gap-1 text-muted-deep sm:col-span-12">
          Apply prescription to
          <select
            value={scope}
            disabled={disabled || saving}
            aria-label={`Apply prescription for ${inputContext}`}
            onChange={(e) => setScope(e.target.value as ProgramPrescriptionScope)}
            className="w-full rounded-sm border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
          >
            <option value="this_day">This program day (selected exercise)</option>
            {currentCycleIndex != null && (
              <option value="current_cycle">Current cycle only (cycle {currentCycleIndex + 1})</option>
            )}
            <option value="all_program">All matching exercise slots in this program</option>
          </select>
        </label>
      )}
      <Button
        variant="primary"
        size="xs"
        radius="md"
        type="button"
        aria-label={exerciseContext
          ? saving ? `Saving prescription for ${inputContext}` : `Save prescription for ${inputContext}`
          : undefined}
        onClick={() => void save()}
        disabled={disabled || saving}
        className="col-span-2 justify-self-start sm:col-span-12"
      >
        {saving ? 'Saving...' : 'Save prescription'}
      </Button>
    </div>
  )
}
