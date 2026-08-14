import type { DashboardAnalyticsScope } from '../../lib/analyticsScope'
import { kgToDisplay } from '../../lib/units'
import { useSettings, useVolumeMix } from '../hooks'

interface VolumeMixWidgetProps {
  programId?: string | null
  scope?: DashboardAnalyticsScope
}

function formatVolume(valueKg: number, units: 'kg' | 'lb'): string {
  return `${Math.round(kgToDisplay(valueKg, units)).toLocaleString()} ${units}-reps`
}

export function VolumeMixWidget({ programId, scope = 'all_workouts' }: VolumeMixWidgetProps = {}) {
  const summary = useVolumeMix(programId)
  const settings = useSettings()
  const scopeLabel = scope === 'active_program' ? 'Active program' : 'All logged workouts'

  if (!summary) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <p className="eyebrow text-muted">Volume mix</p>
        <p className="mt-1 text-xs text-muted-deep">This week · {scopeLabel}</p>
        <p className="mt-3 text-sm text-muted-deep">Loading volume data...</p>
      </div>
    )
  }

  const externalPct = summary.totalKg > 0 ? (summary.externalLoadKg / summary.totalKg) * 100 : 0
  const bodyweightPct = summary.totalKg > 0 ? (summary.bodyweightProxyKg / summary.totalKg) * 100 : 0

  return (
    <section className="rounded-card border border-ink/10 bg-surface p-4" aria-label="Volume mix">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow text-muted">Volume mix</p>
          <p className="mt-1 text-xs text-muted-deep">This week · {scopeLabel}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs text-muted-deep">Total</p>
          <p className="font-display text-xl tabular-nums text-ink">
            {formatVolume(summary.totalKg, settings.units)}
          </p>
        </div>
      </div>

      {summary.workingSets === 0 ? (
        <p className="mt-4 rounded-lg bg-base-deep p-3 text-sm text-muted-deep">
          No working-set volume logged this week. Log working sets to see the volume mix here.
        </p>
      ) : (
        <>
          <div
            className="mt-4 flex h-3 overflow-hidden rounded-full bg-ink/10"
            role="img"
            aria-label={`${Math.round(externalPct)}% external load and ${Math.round(bodyweightPct)}% bodyweight proxy volume`}
          >
            <div className="bg-accent" style={{ width: `${externalPct}%` }} />
            <div className="bg-emerald-400" style={{ width: `${bodyweightPct}%` }} />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-base-deep p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-muted">
                <span className="h-2 w-2 rounded-full bg-accent" />
                External load
              </div>
              <p className="mt-1 font-display text-lg tabular-nums text-ink">
                {formatVolume(summary.externalLoadKg, settings.units)}
              </p>
              <p className="mt-1 text-[11px] tabular-nums text-muted-deep">{Math.round(externalPct)}%</p>
            </div>
            <div className="rounded-lg bg-base-deep p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-muted">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Bodyweight proxy
              </div>
              <p className="mt-1 font-display text-lg tabular-nums text-ink">
                {formatVolume(summary.bodyweightProxyKg, settings.units)}
              </p>
              <p className="mt-1 text-[11px] tabular-nums text-muted-deep">{Math.round(bodyweightPct)}%</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-deep">
            {summary.workingSets} working set{summary.workingSets === 1 ? '' : 's'} · warm-ups and timed sets excluded
          </p>
        </>
      )}
    </section>
  )
}
