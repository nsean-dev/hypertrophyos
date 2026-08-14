import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { summarizeProgramCycleComparison, type ProgramCycleSummary } from '../../lib/programCycleComparison'
import { kgToDisplay } from '../../lib/units'
import { loadAnalyticsSets, useSettings } from '../hooks'

function formatVolume(valueKg: number, units: 'kg' | 'lb'): string {
  return `${Math.round(kgToDisplay(valueKg, units)).toLocaleString()} ${units}-reps`
}

function CycleStats({ label, summary, units }: { label: string; summary: ProgramCycleSummary; units: 'kg' | 'lb' }) {
  return (
    <div className="rounded-lg bg-ink/5 p-3">
      <p className="text-xs font-medium text-muted-deep">{label}</p>
      <p className="mt-1 text-sm font-semibold text-ink">Cycle {summary.cycleIndex + 1}</p>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div>
        <dt className="text-muted-deep">Workouts</dt>
          <dd className="mt-1 font-semibold tabular-nums text-ink">{summary.workoutCount}</dd>
        </div>
        <div>
          <dt className="text-muted-deep">Working sets</dt>
          <dd className="mt-1 font-semibold tabular-nums text-ink">{summary.workingSets}</dd>
        </div>
        <div>
          <dt className="text-muted-deep">Full reps</dt>
          <dd className="mt-1 font-semibold tabular-nums text-ink">{summary.reps.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-muted-deep">Total volume</dt>
          <dd className="mt-1 font-semibold tabular-nums text-ink">{formatVolume(summary.volumeKg, units)}</dd>
        </div>
      </dl>
    </div>
  )
}

export function ProgramCycleComparisonWidget() {
  const settings = useSettings()
  const activeProgram = useLiveQuery(async () => {
    const programs = await db.programs.where('status').equals('active').toArray()
    return programs[0] ?? null
  }, [])
  const comparison = useLiveQuery(async () => {
    if (!activeProgram) return null
    const [workouts, workoutExercises, sets] = await Promise.all([
      db.workouts.toArray(),
      db.workoutExercises.toArray(),
      loadAnalyticsSets(activeProgram.id),
    ])
    return summarizeProgramCycleComparison(
      activeProgram.id,
      workouts,
      workoutExercises,
      sets,
      settings.bodyweightKg,
      Date.now(),
    )
  }, [activeProgram?.id, settings.bodyweightKg])

  if (activeProgram === undefined || comparison === undefined) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <p className="eyebrow text-muted">Cycle comparison</p>
        <p className="mt-1 text-sm text-muted-deep">Loading program-cycle data...</p>
      </div>
    )
  }

  if (!activeProgram) return null

  return (
    <section className="rounded-card border border-ink/10 bg-surface p-4" aria-label="Cycle comparison">
      <div className="min-w-0">
        <p className="eyebrow text-muted">Cycle comparison</p>
        <p className="mt-1 text-xs text-muted-deep">
          {activeProgram.name} · latest logged cycle vs previous
        </p>
      </div>

      {!comparison ? (
        <p className="mt-4 rounded-lg bg-base-deep p-3 text-sm text-muted-deep">
          No logged program-cycle work yet. Log program workouts to compare cycles.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CycleStats label="Latest logged" summary={comparison.latest} units={settings.units} />
          {comparison.previous ? (
            <CycleStats label="Previous logged" summary={comparison.previous} units={settings.units} />
          ) : (
            <div className="rounded-lg bg-base-deep p-3 text-sm text-muted-deep">
              Another logged cycle is needed to show a comparison.
            </div>
          )}
        </div>
      )}

      <p className="mt-3 text-xs text-muted-deep">
        Rep-based working sets only · warm-ups and timed rows excluded
      </p>
    </section>
  )
}
