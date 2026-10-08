import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { bundledInstructionsLoaded, getExercise, imageUrl, loadBundledInstructions } from '../../db/content'
import { addExerciseToWorkout, deleteCustomExercise } from '../../db/operations'
import { cacheImageUrls } from '../../lib/offlineImages'
import { EXERCISE_PHOTOS_AVAILABLE } from '../../lib/exercisePhotos'
import { Button } from '../../ui'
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
  /*
   * Instruction text is not in the eager bundle (see `loadBundledInstructions`), so fetch it when
   * this screen - the only one that renders it - actually opens. `instructionsReady` re-renders
   * once the steps have been written into the exercise records in place.
   */
  const [instructionsReady, setInstructionsReady] = useState(bundledInstructionsLoaded())
  useEffect(() => {
    if (instructionsReady) return
    let active = true
    loadBundledInstructions()
      .then(() => {
        if (active) setInstructionsReady(true)
      })
      .catch((error) => {
        // Reference material, not training data: surface it but leave the screen usable.
        if (active) reportError(error, 'Could not load exercise instructions')
      })
    return () => {
      active = false
    }
  }, [instructionsReady])
  const pickWorkoutId = params.get('pick')
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [offlineImageStatus, setOfflineImageStatus] = useState<
    'idle' | 'saving' | 'saved' | 'partial' | 'unsupported' | 'error'
  >('idle')
  const offlineImageSavingRef = useRef(false)
  const offlineImageRequestRef = useRef(0)
  const exercise = exerciseId ? getExercise(exerciseId) : undefined

  useEffect(() => {
    const requestId = offlineImageRequestRef.current + 1
    offlineImageRequestRef.current = requestId
    offlineImageSavingRef.current = false
    // oxlint-disable-next-line react/set-state-in-effect -- resets status as part of cancelling the previous exercise's async photo request
    setOfflineImageStatus('idle')
    return () => {
      if (offlineImageRequestRef.current === requestId) {
        offlineImageRequestRef.current += 1
        offlineImageSavingRef.current = false
      }
    }
  }, [exercise?.id])

  if (!exercise) {
    return (
      <EmptyState
        title="Exercise not found"
        description="This exercise is no longer available. Return to the library to choose another one."
        action={(
          <Button
            size="sm"
            type="button"
            onClick={() => navigate('/library')}
          >
            Open exercise library
          </Button>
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
    if (!EXERCISE_PHOTOS_AVAILABLE || currentExercise.images.length === 0 || offlineImageSavingRef.current) return

    const requestId = offlineImageRequestRef.current
    offlineImageSavingRef.current = true
    setOfflineImageStatus('saving')
    try {
      const result = await cacheImageUrls(currentExercise.images.map(imageUrl))
      if (offlineImageRequestRef.current !== requestId) return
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
      if (offlineImageRequestRef.current !== requestId) return
      reportError(err, 'Could not save exercise photos offline', {
        label: 'Retry',
        onClick: () => void saveImagesOffline(),
      })
      setOfflineImageStatus('error')
    } finally {
      if (offlineImageRequestRef.current === requestId) offlineImageSavingRef.current = false
    }
  }

  if (exercise.isCustom && editing) {
    return (
      <div className="flex flex-col gap-4 px-4 py-4">
        <Button
          variant="ghost"
          size="sm"
          radius="md"
          className="self-start"
          onClick={() => setEditing(false)}
        >
          Cancel editing
        </Button>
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
      <Button
        variant="ghost"
        size="sm"
        radius="md"
        className="self-start"
        onClick={() => navigate(-1)}
      >
        Back
      </Button>

      <div>
        <h1 className="ol-screen-title text-ink">{exercise.name}</h1>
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
            <Button
              variant="outline"
              size="sm"
              radius="md"
              type="button"
              onClick={() => setEditing(true)}
            >
              Edit
            </Button>
            <Button
              variant="danger"
              size="sm"
              radius="md"
              type="button"
              onClick={() => void remove()}
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </Button>
          </div>
        </div>
      )}

      {exercise.note && (
        <div className="rounded-lg border border-accent/20 bg-accent/5 p-3">
          <p className="text-eyebrow font-semibold uppercase tracking-label text-accent">Exercise note</p>
          <p className="mt-1 text-sm leading-5 text-muted">{exercise.note}</p>
        </div>
      )}

      <MuscleTags muscles={exercise.muscles} />

      {/* Actions first: in the add-exercise flow, Add to workout must not sit below the instructions. */}
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="md"
          radius="lg"
          onClick={() => navigate(`/exercise/${exercise.id}/history`)}
          className="flex-1"
        >
          View history
        </Button>
        {pickWorkoutId && (
          <Button
            variant="primary"
            size="md"
            radius="lg"
            className="flex-1"
            onClick={add}
          >
            Add to workout
          </Button>
        )}
      </div>

      {EXERCISE_PHOTOS_AVAILABLE && (
        <div className="grid grid-cols-2 gap-2">
          <ExerciseImage path={exercise.images[0]} alt={`${exercise.name} start`} className="aspect-square w-full rounded-xl" />
          <ExerciseImage path={exercise.images[1]} alt={`${exercise.name} end`} className="aspect-square w-full rounded-xl" />
        </div>
      )}

      {EXERCISE_PHOTOS_AVAILABLE && exercise.images.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-ink/10 bg-surface-2 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-ink">Static exercise photos</p>
            <p className="text-xs text-muted">
              Save these photos on this device for offline use.
            </p>
            {offlineImageStatus === 'partial' && (
              <p className="mt-1 text-xs text-warning">Some exercise photos were saved; the rest were not. Workouts and backups are safe. Retry when online.</p>
            )}
            {offlineImageStatus === 'unsupported' && (
              <p className="mt-1 text-xs text-muted-deep">Offline photo storage is not available in this browser.</p>
            )}
            {offlineImageStatus === 'error' && (
              <p className="mt-1 text-xs text-danger">No exercise photos were saved. Workouts and backups are safe. Check your connection and retry.</p>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            radius="md"
            type="button"
            onClick={() => void saveImagesOffline()}
            disabled={offlineImageStatus === 'saving'}
          >
            {offlineImageStatus === 'saving'
              ? 'Saving...'
              : offlineImageStatus === 'saved'
                ? 'Saved offline'
                : 'Save photos offline'}
          </Button>
        </div>
      )}

      {exercise.instructions.length > 0 && (
        <div>
          <h2 className="ol-card-title mb-1 text-ink">Instructions</h2>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-muted">
            {exercise.instructions.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      {/* Preferences last: they tune future recommendations, not how to do the lift today. */}
      <ExerciseFeedbackControl exerciseId={exercise.id} exerciseName={exercise.name} />
    </div>
  )
}
