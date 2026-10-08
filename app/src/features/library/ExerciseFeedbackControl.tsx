import { useEffect, useState } from 'react'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  getExerciseFeedback,
  saveExerciseFeedback,
  type ExerciseFeedbackInput,
} from '../../db/operations'
import type { ExerciseFeedbackRecommendation } from '../../types'
import { parseNonNegative } from '../../lib/num'
import { reportError } from '../../ui/errors'
import { Button } from '../../ui'

const RATINGS = [1, 2, 3, 4, 5] as const
const MAX_REST_SECONDS = 3600
const RECOMMENDATIONS: { value: ExerciseFeedbackRecommendation | null; label: string }[] = [
  { value: 'more', label: 'Recommend more' },
  { value: null, label: 'Neutral' },
  { value: 'less', label: 'Recommend less' },
  { value: 'exclude', label: 'Exclude' },
]

interface ExerciseFeedbackControlProps {
  exerciseId: string
  exerciseName: string
  compact?: boolean
}

export default function ExerciseFeedbackControl({
  exerciseId,
  exerciseName,
  compact = false,
}: ExerciseFeedbackControlProps) {
  const feedback = useLiveQuery(() => getExerciseFeedback(exerciseId), [exerciseId])
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [restDraft, setRestDraft] = useState('')

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- syncs the draft from the saved value in the live database query
    setRestDraft(feedback?.restSeconds == null ? '' : String(feedback.restSeconds))
  }, [feedback?.restSeconds])

  async function save(patch: ExerciseFeedbackInput) {
    if (saving) return
    setSaving(true)
    setStatus(null)
    try {
      await saveExerciseFeedback(exerciseId, patch)
      setStatus('Saved')
    } catch (err) {
      reportError(err, 'Could not save exercise feedback', {
        label: 'Retry',
        onClick: () => void save(patch),
      })
      setStatus('Feedback was not saved. Existing feedback is unchanged. Tap Retry.')
    } finally {
      setSaving(false)
    }
  }

  function saveRestPreference() {
    const raw = restDraft.trim()
    if (raw === '') {
      void save({ restSeconds: null })
      return
    }
    const parsed = parseNonNegative(raw)
    if (parsed == null || parsed > MAX_REST_SECONDS) {
      setStatus(`Enter 0–${MAX_REST_SECONDS} seconds, or leave blank. Nothing was saved.`)
      return
    }
    const seconds = Math.round(parsed)
    setRestDraft(String(seconds))
    void save({ restSeconds: seconds })
  }

  return (
    <section className={compact ? 'mt-3 border-t border-ink/5 pt-3' : 'ol-card p-3'}>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="ol-card-title text-ink">Exercise feedback</h2>
          {!compact && <p className="mt-0.5 text-xs text-muted-deep">Shape future recommendations and rest targets.</p>}
        </div>
        {status && <span role="status" className="text-xs text-muted-deep">{status}</span>}
      </div>

      <div className="mt-2 flex items-center gap-1" role="group" aria-label={`Exercise rating for ${exerciseName}`}>
        <span className="mr-1 text-xs text-muted-deep">Rate</span>
        {RATINGS.map((rating) => {
          const selected = feedback?.rating === rating
          return (
            <Button
              key={rating}
              variant={selected ? 'primary' : 'outline'}
              size="xs"
              radius="md"
              type="button"
              aria-label={`${rating} of 5 for ${exerciseName}`}
              aria-pressed={selected}
              disabled={saving}
              onClick={() => save({ rating: selected ? null : rating })}
              className="w-11"
            >
              {rating}
            </Button>
          )
        })}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Recommendation preference for ${exerciseName}`}>
        {RECOMMENDATIONS.map(({ value, label }) => {
          const selected = feedback?.recommendation === value
          return (
            <Button
              key={label}
              variant={selected ? 'selected' : 'outline'}
              size="xs"
              radius="md"
              type="button"
              aria-label={`${label} for ${exerciseName}`}
              aria-pressed={selected}
              disabled={saving}
              onClick={() => save({ recommendation: selected ? null : value })}
            >
              {label}
            </Button>
          )
        })}
      </div>

      {!compact && (
        <div className="mt-3 border-t border-ink/5 pt-3">
          <label className="block text-xs text-muted-deep" htmlFor={`rest-default-${exerciseId}`}>
            Exercise rest default (seconds)
            <input
              id={`rest-default-${exerciseId}`}
              aria-label="Exercise rest default (seconds)"
              type="number"
              min={0}
              max={MAX_REST_SECONDS}
              step={15}
              inputMode="numeric"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              value={restDraft}
              onChange={(event) => setRestDraft(event.target.value)}
              placeholder="Use Settings default"
              disabled={saving}
              className="mt-1 w-full rounded-md border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink focus:border-accent disabled:opacity-40"
            />
          </label>
          <Button
            variant="outline"
            size="xs"
            radius="md"
            type="button"
            onClick={saveRestPreference}
            disabled={saving}
            className="mt-2"
          >
            Save rest default
          </Button>
          <p className="ol-secondary mt-1 leading-4 text-muted-deep">
            Used for generated or manually added slots without an explicit rest prescription.
            Saved, program, and on-demand slot targets remain authoritative.
          </p>
        </div>
      )}

      {compact && feedback?.restSeconds != null && (
        <p className="ol-secondary mt-2 text-muted-deep">Preferred rest: {feedback.restSeconds} seconds</p>
      )}
    </section>
  )
}
