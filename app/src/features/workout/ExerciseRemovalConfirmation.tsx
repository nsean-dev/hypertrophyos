import { useEffect, useId, useRef } from 'react'
import { Button } from '../../ui'

export default function ExerciseRemovalConfirmation({
  exerciseName,
  description,
  confirmLabel,
  busy,
  disabled = false,
  onCancel,
  onConfirm,
}: {
  exerciseName: string
  description: string
  confirmLabel: string
  busy: boolean
  disabled?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const id = useId()
  const keepExerciseRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    keepExerciseRef.current?.focus()
  }, [])

  return (
    <section
      role="dialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      className="mx-3 mb-3 rounded-card border border-danger/35 bg-danger-surface p-3"
    >
      <h3 id={`${id}-title`} className="text-sm font-semibold text-ink">
        Remove {exerciseName}?
      </h3>
      <p id={`${id}-description`} className="mt-1 text-xs leading-5 text-muted-deep">
        {description}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="xs"
          radius="lg"
          type="button"
          ref={keepExerciseRef}
          onClick={onCancel}
          disabled={busy || disabled}
        >
          Keep exercise
        </Button>
        <Button
          variant="danger"
          size="xs"
          radius="lg"
          type="button"
          onClick={onConfirm}
          disabled={busy || disabled}
        >
          {busy ? 'Removing...' : confirmLabel}
        </Button>
      </div>
    </section>
  )
}
