import { useRef, useState } from 'react'
import { addSetSegment, deleteSetSegment, updateSetSegment } from '../../db/operations'
import { copyBoutDrafts, isGroupedSetType, newBoutDraft, parseBoutDraft, type BoutDraft } from '../../lib/groupedSet'
import { effectiveSetType } from '../../lib/setType'
import { kgToDisplay } from '../../lib/units'
import type { ExerciseSet, SetSegment, Units } from '../../types'
import { Button } from '../../ui'
import { reportError } from '../../ui/errors'
import { BoutFields } from './GroupedSetDraftEditor'

export default function SetSegmentEditor({ parent, segments, units, setNumber, exerciseName }: {
  parent: ExerciseSet
  segments: readonly SetSegment[]
  units: Units
  setNumber: number
  exerciseName: string
}) {
  const [editing, setEditing] = useState<{ id: string | null; draft: BoutDraft } | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  const type = effectiveSetType(parent)
  if (!isGroupedSetType(type)) return null
  const ordered = [...segments].sort((a, b) => a.segmentIndex - b.segmentIndex || a.id.localeCompare(b.id))
  const context = `${exerciseName} set ${setNumber}`
  const editingBoutNumber = editing?.id == null
    ? ordered.length + 1
    : ordered.findIndex((segment) => segment.id === editing.id) + 1

  async function mutate(action: () => Promise<unknown>, message: string) {
    if (saving.current) return
    saving.current = true
    setBusy(true)
    try {
      await action()
      setEditing(null)
      setDeleteId(null)
    } catch (error) {
      reportError(error, message)
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  return (
    <fieldset disabled={busy} aria-busy={busy} aria-label={`Follow-on bouts for ${context}`}
      className="my-2 min-w-0 space-y-2 rounded-lg border border-ink/10 p-3">
      <legend className="px-1 text-xs font-semibold text-ink">Follow-on bouts · set {setNumber}</legend>
      {ordered.map((segment, index) => (
        <div key={segment.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-2">
          <p className="min-w-0 text-xs text-muted-deep">
            Bout {index + 1}: {segment.reps} reps{segment.partialReps != null ? ` + ${segment.partialReps} partial` : ''}
            {segment.weightKg != null ? ` · ${Number(kgToDisplay(segment.weightKg, units).toFixed(2))} ${units}` : ''}
            {segment.rir != null ? ` · RIR ${segment.rir}` : ''}{segment.hitFailure ? ' · failure' : ''}
            {segment.restSeconds != null ? ` · ${segment.restSeconds}s rest before` : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="tertiary" size="sm" aria-label={`Edit ${context} bout ${index + 1}`}
              onClick={() => { setDeleteId(null); setEditing({ id: segment.id, draft: copyBoutDrafts([segment], units)[0] }) }}>Edit</Button>
            <Button type="button" variant="tertiary" size="sm" aria-label={`Delete ${context} bout ${index + 1}`}
              onClick={() => { setEditing(null); setDeleteId(segment.id) }}>Delete</Button>
          </div>
          {deleteId === segment.id && (
            <div className="w-full space-y-2" role="group" aria-label={`Confirm deletion of ${context} bout ${index + 1}`}>
              <p className="text-xs text-muted-deep">Delete this bout? The parent set stays logged.</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="danger" size="sm" aria-label={`Confirm delete ${context} bout ${index + 1}`}
                  onClick={() => void mutate(() => deleteSetSegment(segment.id), 'Could not delete bout')}>Delete bout</Button>
                <Button type="button" variant="outline" size="sm" aria-label={`Keep ${context} bout ${index + 1}`} onClick={() => setDeleteId(null)}>Keep bout</Button>
              </div>
            </div>
          )}
        </div>
      ))}
      {ordered.length === 0 && <p className="text-xs text-muted-deep">No follow-on bouts. Add one to this set.</p>}
      {editing ? (
        <div className="space-y-2">
          <BoutFields draft={editing.draft} units={units}
            context={`${context} bout ${editingBoutNumber}`}
            onChange={(draft) => setEditing({ ...editing, draft })} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" aria-label={`Save bout ${editingBoutNumber} for ${context}`}
              onClick={() => void mutate(() => {
                const data = parseBoutDraft(editing.draft, units, 'Bout')
                return editing.id == null ? addSetSegment(parent.id, data) : updateSetSegment(editing.id, data)
              }, 'Could not save bout')}>{busy ? 'Saving…' : 'Save bout'}</Button>
            <Button type="button" variant="outline" size="sm" aria-label={`Cancel editing bout ${editingBoutNumber} for ${context}`}
              onClick={() => setEditing(null)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant="secondary" size="sm" aria-label={`Add bout to ${context}`}
          onClick={() => {
            setDeleteId(null)
            setEditing({ id: null, draft: newBoutDraft(type, parent.weightKg == null ? '' : String(Number(kgToDisplay(parent.weightKg, units).toFixed(2)))) })
          }}>Add bout</Button>
      )}
    </fieldset>
  )
}
