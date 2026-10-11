import { formatWeight } from '../../lib/units'
import EmptyState from '../../ui/EmptyState'
import type { EnhancedWorkoutReport } from '../../lib/workoutReport'

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-base-deep px-3 py-2">
      <p className="eyebrow text-muted-deep">{label}</p>
      <p className="mt-1 font-display text-xl leading-tight tabular-nums text-ink">{value}</p>
    </div>
  )
}

function boundedPercent(value: number): number {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0
}

function prLabel(
  pr: EnhancedWorkoutReport['prs'][number],
  units: EnhancedWorkoutReport['units'],
): string {
  if (pr.prType === 'reps') return `${pr.value} reps`
  if (pr.prType === 'volume') return `${formatWeight(pr.value, units, 0)} volume`
  return `est. 1RM ${formatWeight(pr.value, units, 1)}`
}

export default function WorkoutReportSections({
  report,
  hasTimedActivity = false,
}: {
  report: EnhancedWorkoutReport
  hasTimedActivity?: boolean
}) {
  const targetProgress = report.muscleTargetProgress
  const recovery = report.recoveryImpact

  return (
    <section aria-labelledby="post-workout-report" className="flex flex-col gap-3">
      <div>
        <p className="eyebrow text-accent">Report</p>
        <h2 id="post-workout-report" className="ol-card-title mt-1 text-ink">
          Post-workout report
        </h2>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Metric
          label="Duration"
          value={report.durationMin != null && report.durationMin > 0 ? `${Math.round(report.durationMin)} min` : '—'}
        />
        <Metric label="Volume" value={formatWeight(report.volumeKg, report.units, 0)} />
        <Metric
          label="Calories"
          value={!hasTimedActivity && report.calories > 0 ? `${report.calories} kcal` : '—'}
        />
      </div>
      {hasTimedActivity && (
        <p role="note" className="text-xs leading-5 text-muted-deep">
          Calories are unavailable for workouts with timed or activity sets; activity-specific energy
          is not estimated yet.
        </p>
      )}

      <section className="ol-card p-3" aria-labelledby="report-records">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="report-records" className="ol-card-title text-ink">
            Personal records
          </h3>
          <span className="text-xs text-muted-deep">{report.prs.length} new</span>
        </div>
        {report.prs.length === 0 ? (
          <EmptyState
            className="mt-3"
            title="No new personal records"
            description="Keep logging working sets to track future records."
          />
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {report.prs.map((pr, index) => (
              <li key={`${pr.exerciseId}-${pr.prType}-${index}`} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-ink">{pr.exerciseName}</span>
                <span className="shrink-0 font-semibold text-accent">
                  {prLabel(pr, report.units)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="ol-card p-3" aria-labelledby="report-targets">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="report-targets" className="ol-card-title text-ink">
            Weekly muscle targets
          </h3>
          <span className="text-xs font-semibold text-accent">
            {Math.round(boundedPercent(targetProgress.overallPct))}% · {targetProgress.goalsHit}/{targetProgress.totalMuscles} met
          </span>
        </div>
        {targetProgress.muscles.length === 0 ? (
          <EmptyState
            className="mt-3"
            title="No weekly target data yet"
            description="Log more working sets to calculate target progress here."
          />
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {targetProgress.muscles.map((muscle) => {
              const percent = boundedPercent(muscle.progressPct)
              return (
                <li key={muscle.muscleGroupId}>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-muted">{muscle.muscleName}</span>
                    <span className="ol-secondary tabular-nums text-muted-deep">
                      {Math.round(percent)}% · {muscle.completed.toFixed(1)}/{muscle.target.toFixed(1)} sets
                    </span>
                  </div>
                  <div
                    className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink/10"
                    role="progressbar"
                    aria-label={`${muscle.muscleName} weekly target`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(percent)}
                  >
                    <div
                      className={`h-full rounded-full ${muscle.status === 'exceeded' ? 'bg-success' : muscle.status === 'met' ? 'bg-accent' : 'bg-brand'}`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="ol-card p-3" aria-labelledby="report-recovery">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="report-recovery" className="ol-card-title text-ink">
            Recovery impact
          </h3>
          <span className="text-xs font-semibold text-accent">{Math.round(recovery.overallRecovery)}% overall</span>
        </div>
        <div className="mt-2 flex flex-col gap-1 text-sm text-muted">
          {recovery.mostFatiguedMuscles.length > 0 && (
            <p>
              <span className="font-semibold text-ink">Needs recovery:</span>{' '}
              {recovery.mostFatiguedMuscles.join(', ')}
            </p>
          )}
          {recovery.mostFreshMuscles.length > 0 && (
            <p>
              <span className="font-semibold text-ink">Most ready:</span>{' '}
              {recovery.mostFreshMuscles.join(', ')}
            </p>
          )}
          {recovery.mostFatiguedMuscles.length === 0 && recovery.mostFreshMuscles.length === 0 && (
            <EmptyState
              title="No dominant recovery impact"
              description="This workout did not produce a single standout recovery change."
            />
          )}
        </div>
      </section>

      <section className="ol-card p-3" aria-labelledby="report-next-workout">
        <h3 id="report-next-workout" className="ol-card-title text-ink">
          Next workout
        </h3>
        {report.nextSessionHints.length === 0 ? (
          <EmptyState
            className="mt-3"
            title="No changes suggested"
            description="Keep following your current plan for the next workout."
          />
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {report.nextSessionHints.map((hint, index) => (
              <li key={`${hint.type}-${index}`} className="text-sm text-muted">
                <p className="font-semibold text-ink">{hint.message}</p>
                {hint.suggestion && <p className="mt-0.5 text-muted-deep">{hint.suggestion}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  )
}
