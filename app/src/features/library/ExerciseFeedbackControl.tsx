import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  getExerciseFeedback,
  saveExerciseFeedback,
  type ExerciseFeedbackInput,
} from '../../db/operations'
import type { ExerciseFeedbackRecommendation } from '../../types'
import { reportError } from '../../ui/errors'

const RATINGS = [1, 2, 3, 4, 5] as const
const RECOMMENDATIONS: { value: ExerciseFeedbackRecommendation | null; label: string }[] = [
  { value: 'more', label: 'Recommend more' },
  { value: null, label: 'Neutral' },
  { value: 'less', label: 'Recommend less' },
  { value: 'exclude', label: 'Exclude' },
]

interface ExerciseFeedbackControlProps {
  exerciseId: string
  compact?: boolean
}

export default function ExerciseFeedbackControl({
  exerciseId,
  compact = false,
}: ExerciseFeedbackControlProps) {
  const feedback = useLiveQuery(() => getExerciseFeedback(exerciseId), [exerciseId])
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)

  async function save(patch: ExerciseFeedbackInput) {
    if (saving) return
    setSaving(true)
    setStatus(null)
    try {
      await saveExerciseFeedback(exerciseId, patch)
      setStatus('Saved')
    } catch (err) {
      reportError(err, 'Could not save exercise feedback')
      setStatus('Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={compact ? 'mt-3 border-t border-ink/5 pt-3' : 'ol-card p-3'}>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">Exercise feedback</h2>
          {!compact && <p className="mt-0.5 text-xs text-muted-deep">Shape future recommendations.</p>}
        </div>
        {status && <span role="status" className="text-xs text-muted-deep">{status}</span>}
      </div>

      <div className="mt-2 flex items-center gap-1" role="group" aria-label="Exercise rating">
        <span className="mr-1 text-xs text-muted-deep">Rate</span>
        {RATINGS.map((rating) => {
          const selected = feedback?.rating === rating
          return (
            <button
              key={rating}
              type="button"
              aria-label={`${rating} of 5`}
              aria-pressed={selected}
              disabled={saving}
              onClick={() => save({ rating: selected ? null : rating })}
              className={`h-7 min-w-7 rounded-md border px-1.5 text-xs font-semibold disabled:opacity-40 ${
                selected ? 'border-accent bg-accent text-accent-ink' : 'border-ink/10 text-muted'
              }`}
            >
              {rating}
            </button>
          )
        })}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Recommendation preference">
        {RECOMMENDATIONS.map(({ value, label }) => {
          const selected = feedback?.recommendation === value
          return (
            <button
              key={label}
              type="button"
              aria-pressed={selected}
              disabled={saving}
              onClick={() => save({ recommendation: selected ? null : value })}
              className={`rounded-md border px-2 py-1 text-xs disabled:opacity-40 ${
                selected ? 'border-accent bg-accent/10 text-ink' : 'border-ink/10 text-muted'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>
    </section>
  )
}
