import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { setSegmentsBySet } from '../../db/operations'
import { summarizeProgramCycleComparison, type ProgramCycleSummary } from '../../lib/programCycleComparison'
import { kgToDisplay } from '../../lib/units'
import { loadAnalyticsSets, useSettings } from '../hooks'
import LoadingState from '../LoadingState'
import EmptyState from '../EmptyState'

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
          <dd className="ol-numeric-readout mt-1 text-ink">{summary.workoutCount}</dd>
        </div>
        <div>
          <dt className="text-muted-deep">Working sets</dt>
          <dd className="ol-numeric-readout mt-1 text-ink">{summary.workingSets}</dd>
        </div>
        <div>
          <dt className="text-muted-deep">Full reps</dt>
          <dd className="ol-numeric-readout mt-1 text-ink">{summary.reps.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-muted-deep">Total volume</dt>
          <dd className="ol-numeric-readout mt-1 text-ink">{formatVolume(summary.volumeKg, units)}</dd>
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
    const now = Date.now()
    const [workouts, workoutExercises, sets] = await Promise.all([
      db.workouts.toArray(),
      db.workoutExercises.toArray(),
      loadAnalyticsSets(activeProgram.id, undefined, now),
    ])
    const segmentsBySet = await setSegmentsBySet(sets.map((set) => set.id))
    return summarizeProgramCycleComparison(
      activeProgram.id,
      workouts,
      workoutExercises,
      sets,
      settings.bodyweightKg,
      now,
      segmentsBySet,
    )
  }, [activeProgram?.id, settings.bodyweightKg])

  if (activeProgram === undefined || comparison === undefined) {
    return <LoadingState label="Loading program cycle comparison" variant="skeleton" title="Cycle comparison" />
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
        <EmptyState
          className="mt-4"
          title="No logged program-cycle work yet"
          description="Log program workouts to compare the latest and previous cycles."
        />
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CycleStats label="Latest logged" summary={comparison.latest} units={settings.units} />
          {comparison.previous ? (
            <CycleStats label="Previous logged" summary={comparison.previous} units={settings.units} />
          ) : (
            <EmptyState
              title="No previous cycle yet"
              description="Log another program cycle to show a comparison."
            />
          )}
        </div>
      )}

      <p className="mt-3 text-xs text-muted-deep">
        Rep-based working sets only · warm-ups and timed rows excluded
      </p>
    </section>
  )
}
