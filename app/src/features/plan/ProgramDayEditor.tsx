import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useRecentExerciseTimestamps } from '../../ui/hooks'
import { db } from '../../db/db'
import {
addProgramTemplateExercise,moveProgramTemplateExercise,removeProgramTemplateExercise,getTemplateExercisesForProgramCycle,
replaceProgramCycleExercise,
replaceProgramTemplateExercise,updateProgramTemplateExercisePrescription
} from '../../db/operations'
import { EXERCISES,getExercise } from '../../db/content'
import { listReplacementCandidates } from '../../engines/replacement'
import { reportError } from '../../ui/errors'
import { Button } from '../../ui'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'
import { ChevronDownIcon,ChevronUpIcon,TrashIcon } from '../../ui/icons'
import { TemplatePrescriptionForm } from '../../ui/TemplatePrescriptionForm'
import type {
PlanConfig,Program
} from '../../types'
import { MAX_VISIBLE_PROGRAM_EXERCISES, staplesFirstThenName } from './planShared'
import type { ProgramReplacementScope } from './planShared'

export function ProgramDayEditor({
  program,
  templateId,
  plan,
  isRestDay,
}: {
  program: Program
  templateId: string
  plan: PlanConfig
  isRestDay: boolean
}) {
  const [replacementSlot, setReplacementSlot] = useState<string | null>(null)
  const [replacementScope, setReplacementScope] = useState<ProgramReplacementScope>('program')
  const [replacementBusy, setReplacementBusy] = useState<string | null>(null)
  const [structuralBusy, setStructuralBusy] = useState<string | null>(null)
  const [exerciseQuery, setExerciseQuery] = useState('')
  const [selectedExerciseId, setSelectedExerciseId] = useState('')
  const [exerciseBusy, setExerciseBusy] = useState(false)
  const recentExerciseTimestampsById = useRecentExerciseTimestamps()
  const replacementAsOf = Date.now()
  const cycleIndex = Math.max(0, Math.min(Math.round(program.currentCycleIndex), Math.max(0, Math.round(program.cycleCount) - 1)))
  const exercises = useLiveQuery(
    () => getTemplateExercisesForProgramCycle(program.id, templateId, cycleIndex),
    [program.id, templateId, cycleIndex],
  )
  const feedbackRows = useLiveQuery(() => db.exerciseFeedback.toArray(), [])
  const feedbackById = new Map((feedbackRows ?? []).map((feedback) => [feedback.exerciseId, feedback]))
  const normalizedExerciseQuery = exerciseQuery.trim().toLowerCase()
  const exerciseOptions = EXERCISES
    .filter((exercise) =>
      normalizedExerciseQuery.length === 0 || exercise.name.toLowerCase().includes(normalizedExerciseQuery),
    )
    .sort(staplesFirstThenName)
    .slice(0, MAX_VISIBLE_PROGRAM_EXERCISES)

  async function replaceSlot(
    id: string,
    replacementExerciseId: string,
    scope: ProgramReplacementScope,
  ) {
    if (replacementBusy || structuralBusy || exerciseBusy) return
    setReplacementBusy(id)
    try {
      if (scope === 'current_cycle') {
        await replaceProgramCycleExercise(program.id, id, replacementExerciseId)
      } else {
        await replaceProgramTemplateExercise(program.id, id, replacementExerciseId)
      }
      setReplacementSlot(null)
    } catch (err) {
      reportError(err, 'Could not replace program exercise', { label: 'Retry', onClick: () => void replaceSlot(id, replacementExerciseId, scope) })
    } finally {
      setReplacementBusy(null)
    }
  }

  async function addExercise() {
    if (exerciseBusy || replacementBusy || structuralBusy || !selectedExerciseId) return
    setExerciseBusy(true)
    try {
      await addProgramTemplateExercise(program.id, templateId, selectedExerciseId)
      setSelectedExerciseId('')
      setExerciseQuery('')
    } catch (err) {
      reportError(err, 'Could not add program exercise', { label: 'Retry', onClick: () => void addExercise() })
    } finally {
      setExerciseBusy(false)
    }
  }

  async function moveSlot(id: string, direction: -1 | 1) {
    if (structuralBusy || replacementBusy || exerciseBusy) return
    setStructuralBusy(id)
    try {
      await moveProgramTemplateExercise(program.id, id, direction)
    } catch (err) {
      reportError(err, 'Could not move program exercise', { label: 'Retry', onClick: () => void moveSlot(id, direction) })
    } finally {
      setStructuralBusy(null)
    }
  }

  async function removeSlot(id: string, exerciseLabel: string) {
    if (
      structuralBusy ||
      replacementBusy ||
      exerciseBusy ||
      !window.confirm(`Remove ${exerciseLabel} from this program day? Existing workout history stays unchanged.`)
    ) return
    setStructuralBusy(id)
    try {
      await removeProgramTemplateExercise(program.id, id)
      setReplacementSlot(null)
    } catch (err) {
      reportError(err, 'Could not remove program exercise', { label: 'Retry', onClick: () => void removeSlot(id, exerciseLabel) })
    } finally {
      setStructuralBusy(null)
    }
  }

  if (exercises === undefined) {
    return <LoadingState label="Loading program-day exercises" variant="skeleton" className="mt-2 border-0 bg-transparent p-0" />
  }
  if (isRestDay) {
    return (
      <div className="border-t border-ink/[0.07] pt-2">
        <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted-deep">
          This slot is an explicit rest day. It creates no workout or logged sets. Mark it as a training day above before adding exercises.
        </p>
      </div>
    )
  }
  return (
    <div className="border-t border-ink/[0.07] pt-2">
      <div className="flex flex-col gap-2 rounded-lg bg-surface-2 px-3 py-2">
        <div>
          <p className="text-xs font-semibold text-ink">Add exercise</p>
          <p className="ol-secondary mt-0.5 leading-4 text-muted-deep">
            New slots start at 3 sets × 10 reps with your default rest. Edit the prescription below after adding it.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="search"
            value={exerciseQuery}
            onChange={(e) => setExerciseQuery(e.target.value)}
            placeholder="Search exercises"
            aria-label={`Search exercises for ${program.name} ${templateId}`}
            disabled={exerciseBusy || replacementBusy != null || structuralBusy != null}
            className="min-h-11 flex-1 rounded-sm bg-base-deep px-3 py-2 text-xs text-ink disabled:opacity-50"
          />
          <select
            value={selectedExerciseId}
            onChange={(e) => setSelectedExerciseId(e.target.value)}
            aria-label={`Exercise to add to ${program.name} ${templateId}`}
            disabled={exerciseBusy || replacementBusy != null || structuralBusy != null}
            className="min-h-11 flex-1 rounded-sm bg-base-deep px-3 py-2 text-xs text-ink disabled:opacity-50"
          >
            <option value="">Choose exercise</option>
            {exerciseOptions.map((exercise) => (
              <option key={exercise.id} value={exercise.id}>
                {exercise.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="primary"
            size="sm"
            radius="md"
            onClick={() => void addExercise()}
            disabled={exerciseBusy || replacementBusy != null || structuralBusy != null || !selectedExerciseId}
          >
            {exerciseBusy ? 'Adding...' : 'Add exercise'}
          </Button>
        </div>
        {exerciseOptions.length === 0 && (
          <EmptyState
            className="mt-2"
            title="No exercises match that search"
            description="Try a different search to add an exercise to this program day."
          />
        )}
      </div>
      {exercises.length === 0 ? (
        <EmptyState
          className="mt-2"
          title="No exercises in this program day"
          description="Add an exercise above to build this training day."
        />
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {exercises.map((slot, index) => {
            const exercise = getExercise(slot.exerciseId)
            const exerciseName = exercise?.name ?? slot.exerciseId
            const exerciseLabel = `Exercise ${index + 1}: ${exerciseName}`
            const replacementCandidates = exercise
              ? listReplacementCandidates(exercise, {
                  plan,
                  exerciseFeedbackById: feedbackById,
                  recentExerciseTimestampsById,
                  now: replacementAsOf,
                })
              : []
            const disabled = replacementBusy != null || exerciseBusy || structuralBusy != null
            return (
              <li key={slot.id} className="rounded-lg bg-surface-2 px-3 py-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <p className="min-w-0 wrap-break-word text-sm font-medium text-ink">{exerciseName}</p>
                  <div className="flex shrink-0 gap-1.5">
                    <Button
                      type="button"
                      variant="subtle"
                      size="xs"
                      radius="md"
                      onClick={() => setReplacementSlot((current) => current === slot.id ? null : slot.id)}
                      disabled={disabled}
                      aria-label={replacementSlot === slot.id
                        ? `Close replacement options for ${exerciseLabel}`
                        : `Replace ${exerciseLabel}`}
                    >
                      {replacementSlot === slot.id ? 'Close' : 'Replace'}
                    </Button>
                    {/* Icon-only actions keep 44px hit areas for touch use. */}
                    <button
                      type="button"
                      onClick={() => void moveSlot(slot.id, -1)}
                      disabled={disabled || index === 0}
                      aria-label={`Move ${exerciseLabel} up`}
                      title={`Move ${exerciseLabel} up`}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-base-deep text-muted hover:text-ink disabled:opacity-30"
                    >
                      <ChevronUpIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void moveSlot(slot.id, 1)}
                      disabled={disabled || index === exercises.length - 1}
                      aria-label={`Move ${exerciseLabel} down`}
                      title={`Move ${exerciseLabel} down`}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-base-deep text-muted hover:text-ink disabled:opacity-30"
                    >
                      <ChevronDownIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeSlot(slot.id, exerciseLabel)}
                      disabled={disabled}
                      aria-label={`Remove ${exerciseLabel} from program day`}
                      title={`Remove ${exerciseLabel} from program day`}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-base-deep text-muted hover:text-danger disabled:opacity-30"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-muted-deep">Edit this program day&apos;s future prescription. Weights are entered in kilograms; choose this day, the current cycle only, or every matching program slot.</p>
                <TemplatePrescriptionForm
                  key={`${slot.id}:${slot.exerciseId}:${cycleIndex}`}
                  slot={slot}
                  exerciseName={exerciseName}
                  exerciseContext={exerciseLabel}
                  disabled={disabled}
                  supportsWarmup={exercise?.category == null || exercise.category === 'strength'}
                  programScoped
                  currentCycleIndex={cycleIndex}
                  onSave={(patch, scope) => updateProgramTemplateExercisePrescription(program.id, slot.id, patch, scope)}
                />
                {replacementSlot === slot.id && (
                  <div
                    className="mt-2 border-t border-ink/[0.07] pt-2"
                    aria-label={`Replace ${exerciseLabel}`}
                  >
                    <p className="text-xs font-semibold text-ink">Choose a similar exercise</p>
                    <div
                      className="mt-2 flex flex-wrap items-center gap-1.5"
                      role="group"
                      aria-label={`Replacement scope for ${exerciseLabel}`}
                    >
                      <span className="ol-secondary text-muted-deep">Apply to:</span>
                      <Button
                        type="button"
                        variant={replacementScope === 'program' ? 'primary' : 'subtle'}
                        size="xs"
                        radius="md"
                        aria-pressed={replacementScope === 'program'}
                        onClick={() => setReplacementScope('program')}
                        disabled={replacementBusy != null || structuralBusy != null || exerciseBusy}
                      >
                        Future program workouts
                      </Button>
                      <Button
                        type="button"
                        variant={replacementScope === 'current_cycle' ? 'primary' : 'subtle'}
                        size="xs"
                        radius="md"
                        aria-pressed={replacementScope === 'current_cycle'}
                        onClick={() => setReplacementScope('current_cycle')}
                        disabled={replacementBusy != null || structuralBusy != null || exerciseBusy}
                      >
                        Cycle {cycleIndex + 1} only
                      </Button>
                    </div>
                    {replacementCandidates.length === 0 ? (
                      <EmptyState
                        className="mt-2"
                        title="No eligible alternatives"
                        description="Try another exercise or adjust the plan to broaden replacements."
                      />
                    ) : (
                      <div className="mt-1.5 grid gap-1.5">
                        {replacementCandidates.map((candidate) => (
                          /* Deliberate raw exception: replacement candidates are multi-line cards with custom layout. */
                          <button
                            key={candidate.exercise.id}
                            type="button"
                            onClick={() => void replaceSlot(slot.id, candidate.exercise.id, replacementScope)}
                            disabled={replacementBusy != null || structuralBusy != null || exerciseBusy}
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
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
