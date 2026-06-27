import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, NavLink } from 'react-router-dom'
import { db } from '../../db/db'
import {
  createWorkout,
  generateAndCreateWorkout,
  createWorkoutFromTemplate,
  deleteTemplate,
  renameTemplate,
  listTemplateSummaries,
} from '../../db/operations'
import { reportError, surface } from '../../ui/errors'

export default function WorkoutHome() {
  const navigate = useNavigate()
  const [generating, setGenerating] = useState(false)
  const [busyTemplate, setBusyTemplate] = useState<string | null>(null)
  const active = useLiveQuery(() => db.workouts.where('status').equals('in_progress').toArray(), [])
  const recent = useLiveQuery(
    () => db.workouts.where('status').equals('completed').reverse().limit(3).sortBy('completedAt'),
    [],
  )
  const templates = useLiveQuery(() => listTemplateSummaries(), [])

  async function start() {
    let id: string
    try {
      id = await createWorkout('New Workout')
    } catch (err) {
      reportError(err, 'Could not start workout')
      return
    }
    navigate(`/workout/${id}`)
  }

  async function generate() {
    setGenerating(true)
    let id: string
    try {
      id = await generateAndCreateWorkout()
    } catch (err) {
      reportError(err, 'Could not generate workout')
      return
    } finally {
      setGenerating(false)
    }
    navigate(`/workout/${id}`)
  }

  async function startFromTemplate(id: string) {
    if (busyTemplate) return
    setBusyTemplate(id)
    let workoutId: string
    try {
      workoutId = await createWorkoutFromTemplate(id)
    } catch (err) {
      reportError(err, 'Could not start from template')
      setBusyTemplate(null)
      return
    }
    navigate(`/workout/${workoutId}`)
  }

  function renameTpl(id: string, current: string) {
    const next = window.prompt('Rename template', current)
    if (next == null) return // cancelled (distinct from an empty string)
    void surface(renameTemplate(id, next), 'Could not rename template')
  }

  function removeTpl(id: string, name: string) {
    if (!window.confirm(`Delete template "${name}"?`)) return
    void surface(deleteTemplate(id), 'Could not delete template')
  }

  const activeWorkout = active?.[0]
  const recentSorted = (recent ?? []).sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
  const templateList = templates ?? []

  return (
    <div className="flex flex-col gap-6 px-4 py-6">
      <div>
        <p className="eyebrow text-accent">Today</p>
        <h1 className="mt-1 font-display text-4xl tracking-tight text-ink">Train</h1>
        <p className="mt-1 text-sm text-muted">Build a session and log your sets.</p>
      </div>

      {activeWorkout ? (
        <button
          onClick={() => navigate(`/workout/${activeWorkout.id}`)}
          className="rounded-card border border-accent/40 bg-focus p-4 text-left"
        >
          <p className="eyebrow text-accent">In progress</p>
          <p className="mt-1 font-display text-2xl text-ink">{activeWorkout.name}</p>
          <p className="mt-2 text-sm font-semibold text-accent">Resume workout -&gt;</p>
        </button>
      ) : (
        <div className="flex flex-col gap-2.5">
          <button
            onClick={generate}
            disabled={generating}
            className="rounded-card bg-accent py-4 text-center text-sm font-bold uppercase tracking-label text-accent-ink shadow-lg shadow-accent/20 disabled:opacity-60"
          >
            {generating ? 'Generating...' : 'Generate Workout'}
          </button>
          <div className="flex gap-2.5">
            <button
              onClick={start}
              className="flex-1 rounded-card border border-ink/[0.07] bg-surface py-3 text-xs font-semibold uppercase tracking-label text-muted"
            >
              + Start blank
            </button>
            <NavLink
              to="/plan"
              className="flex-1 rounded-card border border-ink/[0.07] bg-surface py-3 text-center text-xs font-semibold uppercase tracking-label text-muted"
            >
              My Plan
            </NavLink>
          </div>
        </div>
      )}

      {templateList.length > 0 && (
        <div>
          <p className="eyebrow mb-2">Saved workouts</p>
          <ul className="flex flex-col gap-2">
            {templateList.map(({ template, exerciseCount }) => (
              <li key={template.id} className="ol-card flex items-center gap-2 p-3">
                <button
                  onClick={() => startFromTemplate(template.id)}
                  disabled={busyTemplate != null}
                  className="min-w-0 flex-1 text-left disabled:opacity-60"
                >
                  <p className="truncate text-sm font-medium text-ink">{template.name}</p>
                  <p className="text-xs text-muted-deep">
                    {busyTemplate === template.id
                      ? 'Starting...'
                      : `${exerciseCount} ${exerciseCount === 1 ? 'exercise' : 'exercises'} - tap to start`}
                  </p>
                </button>
                <button
                  onClick={() => renameTpl(template.id, template.name)}
                  className="shrink-0 text-xs font-medium text-muted-deep hover:text-ink"
                >
                  Rename
                </button>
                <button
                  onClick={() => removeTpl(template.id, template.name)}
                  className="shrink-0 text-xs font-medium text-muted-deep hover:text-rose-400"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <p className="eyebrow mb-2">Recent workouts</p>
        {recentSorted.length === 0 ? (
          <p className="rounded-card border border-dashed border-ink/10 p-4 text-center text-sm text-muted-deep">
            No workouts yet. Start one above, or import your history from{' '}
            <span className="text-muted">Settings</span>.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {recentSorted.map((w) => (
              <li key={w.id}>
                <button
                  onClick={() => navigate(`/log/${w.id}`)}
                  className="ol-card w-full p-3 text-left"
                >
                  <p className="text-sm font-medium text-ink">{w.name}</p>
                  <p className="text-xs text-muted-deep">
                    {w.completedAt ? new Date(w.completedAt).toLocaleDateString() : ''}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {recentSorted.length > 0 && (
        <section className="rounded-card border border-accent/30 bg-focus p-4">
          <p className="eyebrow text-accent">Local data</p>
          <p className="mt-2 text-sm text-muted">
            Your log is saved on this device. Export a full backup before clearing browser data,
            changing devices, or switching domains.
          </p>
          <NavLink
            to="/settings"
            className="mt-3 inline-flex rounded-lg bg-accent px-3 py-2 text-xs font-semibold uppercase tracking-label text-accent-ink"
          >
            Open Settings
          </NavLink>
        </section>
      )}
    </div>
  )
}
