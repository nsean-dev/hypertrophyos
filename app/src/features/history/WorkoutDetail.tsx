import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import { saveWorkoutAsTemplate } from '../../db/operations'
import { reportError } from '../../ui/errors'
import { useSettings } from '../../ui/hooks'
import { effectiveLoad, totalVolumeKg } from '../../lib/volume'
import { formatWeight, kgToDisplay } from '../../lib/units'
import { buildWorkoutReport } from '../../lib/workoutReport'
import { estimateCalories } from '../../engines/calories'

export default function WorkoutDetail() {
  const { workoutId } = useParams()
  const navigate = useNavigate()
  const settings = useSettings()
  const [copyStatus, setCopyStatus] = useState<string | null>(null)
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [templateStatus, setTemplateStatus] = useState<string | null>(null)

  const data = useLiveQuery(async () => {
    if (!workoutId) return null
    const workout = await db.workouts.get(workoutId)
    if (!workout) return null
    const wes = await db.workoutExercises.where('workoutId').equals(workoutId).sortBy('orderIndex')
    const blocks = []
    for (const we of wes) {
      const sets = await db.exerciseSets.where('workoutExerciseId').equals(we.id).sortBy('setIndex')
      blocks.push({ we, exercise: getExercise(we.exerciseId), sets })
    }
    return { workout, blocks }
  }, [workoutId])

  if (data === undefined) return <div className="p-6 text-center text-sm text-muted-deep">Loading...</div>
  if (data === null) return <div className="p-6 text-center text-sm text-muted-deep">Workout not found.</div>

  const { workout, blocks } = data
  const allSets = blocks.flatMap((b) => b.sets)
  const volume = totalVolumeKg(allSets)
  const durationMin =
    workout.startedAt && workout.completedAt && workout.completedAt > workout.startedAt
      ? (workout.completedAt - workout.startedAt) / 60000
      : undefined
  const calories = estimateCalories(allSets, settings.bodyweightKg, durationMin)
  const completedLabel = workout.completedAt ? new Date(workout.completedAt).toLocaleString() : ''

  async function copyReport() {
    if (!navigator.clipboard) {
      setCopyStatus('Clipboard unavailable')
      return
    }
    const report = buildWorkoutReport({
      workoutName: workout.name,
      completedLabel,
      durationMin,
      volumeKg: volume,
      calories,
      units: settings.units,
      exercises: blocks.map(({ we, exercise, sets }) => ({
        name: exercise?.name ?? we.exerciseId,
        sets,
      })),
    })
    try {
      await navigator.clipboard.writeText(report)
      setCopyStatus('Copied')
    } catch {
      setCopyStatus('Copy failed')
    }
  }

  async function saveTemplate() {
    if (savingTemplate) return // double-tap guard: saving is not idempotent
    setSavingTemplate(true)
    try {
      await saveWorkoutAsTemplate(workout.id)
      setTemplateStatus('Saved to templates')
    } catch (err) {
      reportError(err, 'Could not save template')
    } finally {
      setSavingTemplate(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <button onClick={() => navigate(-1)} className="self-start text-sm text-muted">
        Back
      </button>

      <div>
        <h1 className="font-display text-2xl tracking-tight text-ink">{workout.name}</h1>
        <p className="text-xs text-muted-deep">
          {workout.completedAt ? new Date(workout.completedAt).toLocaleString() : ''}
        </p>
        <div className="mt-2 flex gap-4 text-xs text-muted">
          <span>{blocks.length} exercises</span>
          <span>{formatWeight(volume, settings.units, 0)} volume</span>
          {calories > 0 && <span>{calories} kcal</span>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            onClick={copyReport}
            className="rounded-card border border-ink/10 px-3 py-1.5 text-xs font-medium text-muted"
          >
            Copy Report
          </button>
          <button
            onClick={saveTemplate}
            disabled={savingTemplate || blocks.length === 0}
            className="rounded-card border border-ink/10 px-3 py-1.5 text-xs font-medium text-muted disabled:opacity-40"
          >
            {savingTemplate ? 'Saving...' : 'Save as Template'}
          </button>
          {copyStatus && <span className="text-xs text-muted-deep">{copyStatus}</span>}
          {templateStatus && <span className="text-xs text-muted-deep">{templateStatus}</span>}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {blocks.map(({ we, exercise, sets }) => (
          <div key={we.id} className="ol-card p-3">
            <Link
              to={`/exercise/${we.exerciseId}/history`}
              className="text-sm font-semibold text-ink"
            >
              {exercise?.name ?? we.exerciseId}
            </Link>
            <div className="mt-2 flex flex-col gap-1">
              {sets.map((s, i) => (
                <div key={s.id} className="flex items-center gap-3 text-sm">
                  <span className={`w-5 text-xs ${s.isWarmup ? 'text-brand' : 'text-muted-deep'}`}>
                    {s.isWarmup ? 'W' : i + 1}
                  </span>
                  <span className="text-muted">
                    {s.reps ?? '-'} reps
                    {s.weightKg != null && s.weightKg > 0
                      ? ` x ${Number(kgToDisplay(s.weightKg, settings.units).toFixed(1))} ${settings.units}`
                      : ''}
                    {s.multiplier !== 1 ? ` (x${s.multiplier})` : ''}
                  </span>
                  {!s.isWarmup && effectiveLoad(s) > 0 && (
                    <span className="ml-auto text-xs text-muted-deep">
                      {formatWeight(effectiveLoad(s), settings.units, 0)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
