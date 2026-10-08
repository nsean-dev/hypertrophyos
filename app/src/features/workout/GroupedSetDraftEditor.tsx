import { newBoutDraft, type BoutDraft, type GroupedSetType } from '../../lib/groupedSet'
import type { Units } from '../../types'
import { Button } from '../../ui'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'

export function BoutFields({ draft, onChange, context, exerciseName, units }: {
  draft: BoutDraft
  onChange: (draft: BoutDraft) => void
  context: string
  exerciseName?: string
  units: Units
}) {
  return (
    <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3">
      {([
        ['reps', 'Reps', 'numeric'],
        ['weight', `Weight (${units})`, 'decimal'],
        ['partialReps', 'Partial reps', 'numeric'],
        ['rir', 'RIR', 'numeric'],
        ['restSeconds', 'Rest before (seconds)', 'numeric'],
      ] as const).map(([field, label, inputMode]) => (
        <label key={field} className="min-w-0 text-xs text-muted-deep">
          {label}
          <input
            aria-label={`${label} for ${exerciseName ? `${exerciseName}, ` : ''}${context}`}
            value={draft[field]}
            onChange={(event) => onChange({ ...draft, [field]: event.target.value })}
            inputMode={inputMode}
            enterKeyHint="done"
            onKeyDown={dismissNumericKeyboardOnEnter}
            className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-ink/10 bg-base-deep px-2 py-2 text-sm text-ink"
          />
        </label>
      ))}
      <label className="flex min-h-11 items-center gap-2 text-xs text-muted-deep">
        <input
          type="checkbox"
          aria-label={`Failure for ${exerciseName ? `${exerciseName}, ` : ''}${context}`}
          checked={draft.hitFailure}
          onChange={(event) => onChange({ ...draft, hitFailure: event.target.checked })}
          className="h-4 w-4 accent-brand"
        />
        Failure
      </label>
    </div>
  )
}

export default function GroupedSetDraftEditor({ type, drafts, onChange, units, parentWeight, exerciseName }: {
  type: GroupedSetType
  drafts: BoutDraft[]
  onChange: (drafts: BoutDraft[]) => void
  units: Units
  parentWeight: string
  exerciseName?: string
}) {
  return (
    <section aria-label={exerciseName ? `Follow-on bouts for ${exerciseName}` : 'Follow-on bouts for new set'} className="min-w-0 space-y-3 rounded-lg border border-ink/10 p-3">
      <h4 className="text-sm font-semibold text-ink">Follow-on bouts</h4>
      <p className="text-xs text-muted-deep">Log the parent and all bouts together. Ordinary rest starts after the group saves.</p>
      {drafts.map((draft, index) => (
        <div key={index} className="min-w-0 border-t border-ink/10 pt-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h5 className="text-xs font-semibold text-ink">Bout {index + 1}</h5>
            <Button type="button" variant="tertiary" size="sm" aria-label={`Remove draft bout ${index + 1}${exerciseName ? ` for ${exerciseName}` : ''}`}
              onClick={() => onChange(drafts.filter((_, i) => i !== index))}>Remove draft</Button>
          </div>
          <BoutFields draft={draft} units={units} exerciseName={exerciseName} context={`new set bout ${index + 1}`}
            onChange={(next) => onChange(drafts.map((value, i) => i === index ? next : value))} />
        </div>
      ))}
      {drafts.length === 0 && <p className="text-xs text-muted-deep">Add at least one follow-on bout.</p>}
      <Button type="button" variant="secondary" size="sm" aria-label={`Add draft bout${exerciseName ? ` for ${exerciseName}` : ''}`}
        onClick={() => onChange([...drafts, newBoutDraft(type, drafts.at(-1)?.weight ?? parentWeight)])}>Add bout</Button>
    </section>
  )
}
