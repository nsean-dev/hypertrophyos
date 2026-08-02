import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router'
import { db } from '../../db/db'
import {
  completeWorkout,
  deleteWorkout,
  renameWorkout,
  saveWorkoutAsTemplate,
  pauseWorkout,
} from '../../db/operations'
import { reportError, surface } from '../../ui/errors'
import { useSettings } from '../../ui/hooks'
import { totalVolumeKg } from '../../lib/volume'
import { formatWeight } from '../../lib/units'
import { getExercise } from '../../db/content'
import { activityModeForExercise } from '../../lib/activity'
import { buildWorkoutSections } from '../../lib/workoutSections'
import type { WorkoutExercise } from '../../types'
import ExerciseLogCard from './ExerciseLogCard'
import GuidedExerciseLogCard from './GuidedExerciseLogCard'
import ActivityLogCard from './ActivityLogCard'
import RestTimer from './RestTimer'

const EMPTY_EXERCISES: WorkoutExercise[] = []

export default function ActiveWorkout() {
  const { workoutId } = useParams()
  const navigate = useNavigate()
  const settings = useSettings()
  const [restToken, setRestToken] = useState(0)
  const [restSeconds, setRestSeconds] = useState<number | null>(null)
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [templateStatus, setTemplateStatus] = useState<string | null>(null)
  const [guidedMode, setGuidedMode] = useState(false)
  const [guidedIndex, setGuidedIndex] = useState(0)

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

  const exerciseList = exercises ?? EMPTY_EXERCISES
  const workoutSections = useMemo(() => buildWorkoutSections(exerciseList), [exerciseList])
  const executionExerciseList = useMemo(
    () => workoutSections.flatMap((section) => section.exercises),
    [workoutSections],
  )

  useEffect(() => {
    const count = executionExerciseList.length
    if (count === 0) {
      setGuidedIndex(0)
    } else if (guidedIndex >= count) {
      setGuidedIndex(count - 1)
    }
  }, [executionExerciseList, guidedIndex])

  if (!workout) return <div className="p-6 text-center text-sm text-muted-deep">Loading...</div>

  const volume = totalVolumeKg(allSets ?? [])
  const currentExercise = guidedMode ? executionExerciseList[guidedIndex] : undefined
  const currentActivityMode = currentExercise
    ? activityModeForExercise(getExercise(currentExercise.exerciseId) ?? { category: '' })
    : null

  function onSetLogged(seconds?: number | null) {
    setRestSeconds(seconds ?? settings.defaultRestSeconds)
    setRestToken((t) => t + 1)
  }

  async function pause() {
    try {
      await pauseWorkout(workout!.id)
    } catch (err) {
      reportError(err, 'Could not pause workout')
      return
    }
    navigate('/')
  }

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

  function renderExerciseCard(we: WorkoutExercise) {
    const exercise = getExercise(we.exerciseId)
    if (exercise && activityModeForExercise(exercise) != null) {
      return <ActivityLogCard key={we.id} we={we} onSetLogged={onSetLogged} />
    }
    return <ExerciseLogCard key={we.id} we={we} units={settings.units} onSetLogged={onSetLogged} />
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      <input
        defaultValue={workout.name}
        onBlur={(e) => surface(renameWorkout(workout.id, e.target.value), 'Could not rename workout')}
        className="bg-transparent font-display text-xl text-ink outline-none"
      />
      <div className="flex gap-4 text-xs text-muted">
        <span>{executionExerciseList.length} exercises</span>
        <span>{formatWeight(volume, settings.units, 0)} volume</span>
      </div>

      {executionExerciseList.length > 0 && (
        <div className="flex items-center justify-between rounded-card border border-ink/[0.07] bg-surface px-3 py-2">
          <div>
            <p className="text-sm font-semibold text-ink">Guided mode</p>
            {guidedMode && (
              <p className="text-xs text-muted-deep">
                Exercise {guidedIndex + 1} of {executionExerciseList.length}
              </p>
            )}
          </div>
          <button
            onClick={() => setGuidedMode((value) => !value)}
            className={`relative h-6 w-11 rounded-full transition ${guidedMode ? 'bg-accent' : 'bg-raised'}`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                guidedMode ? 'left-[22px]' : 'left-0.5'
              }`}
            />
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {guidedMode && currentExercise ? (
          currentActivityMode ? (
            <ActivityLogCard
              key={currentExercise.id}
              we={currentExercise}
              onSetLogged={onSetLogged}
              onPrevious={() => setGuidedIndex((index) => Math.max(0, index - 1))}
              onNext={() => setGuidedIndex((index) => Math.min(executionExerciseList.length - 1, index + 1))}
              isFirst={guidedIndex === 0}
              isLast={guidedIndex >= executionExerciseList.length - 1}
            />
          ) : (
            <GuidedExerciseLogCard
              key={currentExercise.id}
              we={currentExercise}
              units={settings.units}
              onSetLogged={onSetLogged}
              onPrevious={() => setGuidedIndex((index) => Math.max(0, index - 1))}
              onNext={() => setGuidedIndex((index) => Math.min(executionExerciseList.length - 1, index + 1))}
              isFirst={guidedIndex === 0}
              isLast={guidedIndex >= executionExerciseList.length - 1}
            />
          )
        ) : (
          workoutSections.map((section) => {
            if (section.supersetGroup == null) return renderExerciseCard(section.exercises[0])
            return (
              <section
                key={`superset-${section.supersetGroup}`}
                aria-label={`Superset S${section.supersetGroup}`}
                className="rounded-card border border-accent/25 bg-accent/[0.04] p-2"
              >
                <div className="flex items-baseline justify-between gap-2 px-1 pb-1.5">
                  <p className="text-xs font-bold uppercase tracking-label text-accent">
                    Superset S{section.supersetGroup}
                  </p>
                  <p className="text-[11px] text-muted-deep">Alternate one set of each</p>
                </div>
                <div className="flex flex-col gap-3">{section.exercises.map(renderExerciseCard)}</div>
              </section>
            )
          })
        )}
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
          disabled={savingTemplate || executionExerciseList.length === 0}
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
          onClick={pause}
          className="rounded-card border border-ink/10 px-4 py-2.5 text-sm text-muted"
        >
          Pause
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
