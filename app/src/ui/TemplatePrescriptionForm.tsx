import { useState } from 'react'
import type { TemplateExercisePrescriptionPatch } from '../db/operations'
import { parseFinite } from '../lib/num'
import { reportError, surface } from './errors'
import type { TemplateExercise } from '../types'

interface TemplatePrescriptionDraft {
  targetSets: string
  targetReps: string
  targetWeightKg: string
  restSeconds: string
}

function draftForTemplateExercise(slot: TemplateExercise): TemplatePrescriptionDraft {
  return {
    targetSets: slot.targetSets == null ? '' : String(slot.targetSets),
    targetReps: slot.targetReps == null ? '' : String(slot.targetReps),
    targetWeightKg: slot.targetWeightKg == null ? '' : String(slot.targetWeightKg),
    restSeconds: slot.restSeconds == null ? '' : String(slot.restSeconds),
  }
}

function parsePrescriptionDraftValue(raw: string, label: string): number | null {
  if (raw.trim() === '') return null
  const value = parseFinite(raw)
  if (value == null || value < 0) throw new Error(`${label} must be blank or a non-negative number.`)
  return value
}

export function TemplatePrescriptionForm({
  slot,
  exerciseName,
  disabled,
  onSave,
}: {
  slot: TemplateExercise
  exerciseName: string
  disabled: boolean
  onSave: (patch: TemplateExercisePrescriptionPatch) => Promise<void>
}) {
  const [draft, setDraft] = useState(() => draftForTemplateExercise(slot))
  const [saving, setSaving] = useState(false)

  function change(field: keyof TemplatePrescriptionDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }))
  }

  async function save() {
    if (disabled || saving) return
    setSaving(true)
    try {
      await surface(
        onSave({
          targetSets: parsePrescriptionDraftValue(draft.targetSets, 'Sets'),
          targetReps: parsePrescriptionDraftValue(draft.targetReps, 'Reps'),
          targetWeightKg: parsePrescriptionDraftValue(draft.targetWeightKg, 'Weight'),
          restSeconds: parsePrescriptionDraftValue(draft.restSeconds, 'Rest'),
        }),
        'Could not save exercise prescription',
      )
    } catch (err) {
      reportError(err, 'Could not save exercise prescription')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
      <label className="flex flex-col gap-1 text-[11px] text-muted-deep">
        Sets
        <input
          type="number"
          min={1}
          step={1}
          value={draft.targetSets}
          aria-label={`Sets for ${exerciseName}`}
          onChange={(e) => change('targetSets', e.target.value)}
          className="w-full rounded border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
        />
      </label>
      <label className="flex flex-col gap-1 text-[11px] text-muted-deep">
        Reps
        <input
          type="number"
          min={1}
          step={1}
          value={draft.targetReps}
          aria-label={`Reps for ${exerciseName}`}
          onChange={(e) => change('targetReps', e.target.value)}
          className="w-full rounded border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
        />
      </label>
      <label className="flex flex-col gap-1 text-[11px] text-muted-deep">
        Weight (kg)
        <input
          type="number"
          min={0}
          step={0.25}
          value={draft.targetWeightKg}
          aria-label={`Weight for ${exerciseName}`}
          onChange={(e) => change('targetWeightKg', e.target.value)}
          className="w-full rounded border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
        />
      </label>
      <label className="flex flex-col gap-1 text-[11px] text-muted-deep">
        Rest (s)
        <input
          type="number"
          min={0}
          step={5}
          value={draft.restSeconds}
          aria-label={`Rest for ${exerciseName}`}
          onChange={(e) => change('restSeconds', e.target.value)}
          className="w-full rounded border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
        />
      </label>
      <button
        type="button"
        onClick={() => void save()}
        disabled={disabled || saving}
        className="col-span-2 justify-self-start rounded bg-accent px-2.5 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-40 sm:col-span-4"
      >
        {saving ? 'Saving...' : 'Save prescription'}
      </button>
    </div>
  )
}
