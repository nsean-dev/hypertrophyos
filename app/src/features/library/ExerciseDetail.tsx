import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { getExercise, imageUrl } from '../../db/content'
import { addExerciseToWorkout, deleteCustomExercise } from '../../db/operations'
import { cacheImageUrls } from '../../lib/offlineImages'
import ExerciseImage from '../../ui/ExerciseImage'
import MuscleTags from '../../ui/MuscleTags'
import EmptyState from '../../ui/EmptyState'
import { reportError } from '../../ui/errors'
import ExerciseFeedbackControl from './ExerciseFeedbackControl'
import CustomExerciseForm from './CustomExerciseForm'

export default function ExerciseDetail() {
  const { exerciseId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const pickWorkoutId = params.get('pick')
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [offlineImageStatus, setOfflineImageStatus] = useState<
    'idle' | 'saving' | 'saved' | 'partial' | 'unsupported' | 'error'
  >('idle')
  const exercise = exerciseId ? getExercise(exerciseId) : undefined

  useEffect(() => {
    setOfflineImageStatus('idle')
  }, [exercise?.id])

  if (!exercise) {
    return (
      <EmptyState
        title="Exercise not found"
        description="This exercise is no longer available. Return to the library to choose another one."
        action={(
          <button
            type="button"
            onClick={() => navigate('/library')}
            className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-ink"
          >
            Open exercise library
          </button>
        )}
      />
    )
  }

  const currentExercise = exercise

  async function add() {
    if (!pickWorkoutId || !exercise) return
    await addExerciseToWorkout(pickWorkoutId, exercise.id)
    navigate(`/workout/${pickWorkoutId}`)
  }

  async function remove() {
    if (!exercise?.isCustom || deleting) return
    if (!window.confirm(`Delete custom exercise "${exercise.name}"?`)) return
    setDeleting(true)
    try {
      await deleteCustomExercise(exercise.id)
      navigate('/library')
    } catch (err) {
      reportError(err, 'Could not delete custom exercise', {
        label: 'Retry',
        onClick: () => void remove(),
      })
    } finally {
      setDeleting(false)
    }
  }

  async function saveImagesOffline() {
    if (currentExercise.images.length === 0 || offlineImageStatus === 'saving') return

    setOfflineImageStatus('saving')
    try {
      const result = await cacheImageUrls(currentExercise.images.map(imageUrl))
      if (result.unsupported) {
        setOfflineImageStatus('unsupported')
      } else if (result.requested > 0 && result.saved === result.requested) {
        setOfflineImageStatus('saved')
      } else if (result.saved > 0) {
        setOfflineImageStatus('partial')
      } else {
        setOfflineImageStatus('error')
      }
    } catch (err) {
      reportError(err, 'Could not save exercise photos offline', {
        label: 'Retry',
        onClick: () => void saveImagesOffline(),
      })
      setOfflineImageStatus('error')
    }
  }

  if (exercise.isCustom && editing) {
    return (
      <div className="flex flex-col gap-4 px-4 py-4">
        <button onClick={() => setEditing(false)} className="self-start text-sm text-muted">
          Cancel editing
        </button>
        <CustomExerciseForm
          initial={exercise}
          onSaved={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <button onClick={() => navigate(-1)} className="self-start text-sm text-muted">
        Back
      </button>

      <div>
        <h1 className="font-display text-3xl tracking-tight text-ink">{exercise.name}</h1>
        <p className="mt-0.5 text-xs capitalize text-muted-deep">
          {exercise.equipment ?? 'No equipment'} · {exercise.level} ·{' '}
          {exercise.mechanic ?? 'Not specified'} · {exercise.category}
          {exercise.isCustom && exercise.category === 'strength' && (
            <> · tracks {exercise.trackingMetric === 'weight' ? 'weight' : 'reps'} first · {exercise.laterality === 'unilateral' ? 'unilateral' : 'bilateral'}</>
          )}
        </p>
      </div>

      {exercise.isCustom && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-accent/20 bg-accent/5 p-3">
          <p className="text-xs text-muted">Private custom exercise</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded-md border border-ink/10 px-3 py-1.5 text-xs font-semibold text-ink"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => void remove()}
              disabled={deleting}
              className="rounded-md border border-rose-400/30 px-3 py-1.5 text-xs font-semibold text-rose-400 disabled:opacity-50"
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        </div>
      )}

      {exercise.note && (
        <div className="rounded-lg border border-accent/20 bg-accent/5 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-label text-accent">Exercise note</p>
          <p className="mt-1 text-sm leading-5 text-muted">{exercise.note}</p>
        </div>
      )}

      <MuscleTags muscles={exercise.muscles} />

      <ExerciseFeedbackControl exerciseId={exercise.id} />

      <div className="grid grid-cols-2 gap-2">
        <ExerciseImage path={exercise.images[0]} alt={`${exercise.name} start`} className="aspect-square w-full rounded-xl" />
        <ExerciseImage path={exercise.images[1]} alt={`${exercise.name} end`} className="aspect-square w-full rounded-xl" />
      </div>

      {exercise.images.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-ink/10 bg-surface-2 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-ink">Static exercise photos</p>
            <p className="text-xs text-muted">
              Save these photos on this device for offline use.
            </p>
            {offlineImageStatus === 'partial' && (
              <p className="mt-1 text-xs text-amber-500">Some exercise photos were saved; the rest were not. Workouts and backups are safe. Retry when online.</p>
            )}
            {offlineImageStatus === 'unsupported' && (
              <p className="mt-1 text-xs text-muted-deep">Offline photo storage is not available in this browser.</p>
            )}
            {offlineImageStatus === 'error' && (
              <p className="mt-1 text-xs text-rose-400">No exercise photos were saved. Workouts and backups are safe. Check your connection and retry.</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void saveImagesOffline()}
            disabled={offlineImageStatus === 'saving'}
            className="rounded-md border border-ink/10 px-3 py-1.5 text-xs font-semibold text-ink disabled:opacity-50"
          >
            {offlineImageStatus === 'saving'
              ? 'Saving...'
              : offlineImageStatus === 'saved'
                ? 'Saved offline'
                : 'Save photos offline'}
          </button>
        </div>
      )}

      {exercise.instructions.length > 0 && (
        <div>
          <h2 className="mb-1 text-sm font-semibold text-ink">Instructions</h2>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-muted">
            {exercise.instructions.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={() => navigate(`/exercise/${exercise.id}/history`)}
          className="flex-1 rounded-lg border border-ink/10 py-2.5 text-sm font-medium text-ink"
        >
          View history
        </button>
        {pickWorkoutId && (
          <button
            onClick={add}
            className="flex-1 rounded-lg bg-accent py-2.5 text-sm font-semibold text-accent-ink"
          >
            Add to workout
          </button>
        )}
      </div>
    </div>
  )
}
