import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router-dom'
import { db } from '../../db/db'
import {
  completeWorkout,
  deleteWorkout,
  renameWorkout,
  saveWorkoutAsTemplate,
} from '../../db/operations'
import { reportError, surface } from '../../ui/errors'
import { useSettings } from '../../ui/hooks'
import { totalVolumeKg } from '../../lib/volume'
import { formatWeight } from '../../lib/units'
import ExerciseLogCard from './ExerciseLogCard'
import RestTimer from './RestTimer'

export default function ActiveWorkout() {
  const { workoutId } = useParams()
  const navigate = useNavigate()
  const settings = useSettings()
  const [restToken, setRestToken] = useState(0)
  const [restSeconds, setRestSeconds] = useState<number | null>(null)
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [templateStatus, setTemplateStatus] = useState<string | null>(null)

  const workout = useLiveQuery(() => (workoutId ? db.workouts.get(workoutId) : undefined), [workoutId])
  const exercises = useLiveQuery(
    () => (workoutId ? db.workoutExercises.where('workoutId').equals(workoutId).sortBy('orderIndex') : []),
    [workoutId],
  )
  const allSets = useLiveQuery(async () => {
    if (!exercises) return []
    const ids = exercises.map((e) => e.id)
    return db.exerciseSets.where('workoutExerciseId').anyOf(ids).toArray()
  }, [exercises])

  if (!workout) return <div className="p-6 text-center text-sm text-muted-deep">Loading...</div>

  const volume = totalVolumeKg(allSets ?? [])

  async function finish() {
    try {
      await completeWorkout(workout!.id)
    } catch (err) {
      reportError(err, 'Could not finish workout')
      return
    }
    navigate(`/log/${workout!.id}`)
  }

  async function discard() {
    if (!confirm('Discard this workout and all its sets?')) return
    try {
      await deleteWorkout(workout!.id)
    } catch (err) {
      reportError(err, 'Could not discard workout')
      return
    }
    navigate('/')
  }

  async function saveTemplate() {
    if (savingTemplate) return // double-tap guard: saving is not idempotent
    setSavingTemplate(true)
    try {
      await saveWorkoutAsTemplate(workout!.id)
      setTemplateStatus('Saved to your templates')
    } catch (err) {
      reportError(err, 'Could not save template')
    } finally {
      setSavingTemplate(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      <input
        defaultValue={workout.name}
        onBlur={(e) => surface(renameWorkout(workout.id, e.target.value), 'Could not rename workout')}
        className="bg-transparent font-display text-xl text-ink outline-none"
      />
      <div className="flex gap-4 text-xs text-muted">
        <span>{exercises?.length ?? 0} exercises</span>
        <span>{formatWeight(volume, settings.units, 0)} volume</span>
      </div>

      <div className="flex flex-col gap-3">
        {(exercises ?? []).map((we) => (
          <ExerciseLogCard
            key={we.id}
            we={we}
            units={settings.units}
            onSetLogged={(seconds) => {
              setRestSeconds(seconds ?? settings.defaultRestSeconds)
              setRestToken((t) => t + 1)
            }}
          />
        ))}
      </div>

      <button
        onClick={() => navigate(`/library?pick=${workout.id}`)}
        className="rounded-card border border-dashed border-ink/10 py-3 text-sm font-medium text-muted"
      >
        + Add Exercise
      </button>

      <div className="flex items-center gap-2">
        <button
          onClick={saveTemplate}
          disabled={savingTemplate || (exercises?.length ?? 0) === 0}
          className="rounded-card border border-ink/10 px-3 py-2 text-xs font-medium text-muted disabled:opacity-40"
        >
          {savingTemplate ? 'Saving...' : 'Save as template'}
        </button>
        {templateStatus && <span className="text-xs text-muted-deep">{templateStatus}</span>}
      </div>

      <div className="mt-2 flex gap-2">
        <button onClick={discard} className="rounded-card border border-ink/10 px-4 py-2.5 text-sm text-muted">
          Discard
        </button>
        <button
          onClick={finish}
          className="flex-1 rounded-card bg-accent py-2.5 text-sm font-semibold text-accent-ink"
        >
          Finish Workout
        </button>
      </div>

      <RestTimer seconds={restSeconds ?? settings.defaultRestSeconds} startToken={restToken} />
    </div>
  )
}
