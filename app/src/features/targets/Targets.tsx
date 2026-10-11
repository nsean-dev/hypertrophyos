import { NavLink } from 'react-router'
import { LinkButton } from '../../ui'
import { useWeeklyTargetHistory, useWeeklyTargets } from '../../ui/hooks'
import {
  summarizeTargets,
  summarizeTargetsByRegion,
  weekBounds,
  type MuscleTargetProgress,
  type RegionTargetProgress,
  type TargetSummary,
  type WeeklyTargetSummary,
} from '../../engines/targets'
import { MUSCLE_GROUPS, REGION_LABELS } from '../../lib/muscleMap'
import { CheckIcon, DumbbellIcon } from '../../ui/icons'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'

const DAY_MS = 86_400_000
const HEX_CLIP = 'polygon(25% 6%, 75% 6%, 100% 50%, 75% 94%, 25% 94%, 0 50%)'

function formatSetCount(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, value))
}

function targetPct(completed: number, target: number): number {
  return target > 0 ? clampPct((completed / target) * 100) : 0
}

function remainingLabel(target: number, completed: number): string {
  if (target <= 0) return 'No target'
  const remaining = Math.max(0, target - completed)
  return remaining === 0 ? 'Complete' : `${formatSetCount(remaining)} to go`
}

function shortDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function ProgressRing({ pct }: { pct: number }) {
  const r = 42
  const c = 2 * Math.PI * r
  const displayPct = clampPct(pct)
  const dash = (displayPct / 100) * c
  return (
    <div className="relative grid h-28 w-28 shrink-0 place-items-center">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} className="fill-none stroke-base-deep" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r={r}
          className="fill-none stroke-accent"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c - dash}`}
        />
      </svg>
      <span className="ol-numeric-readout absolute text-ink">{displayPct}%</span>
    </div>
  )
}

function MuscleCard({ name, t }: { name: string; t: MuscleTargetProgress | undefined }) {
  const target = t?.target ?? 0
  const completed = t?.completed ?? 0
  const pct = targetPct(completed, target)
  const met = target > 0 && completed >= target
  return (
    <div className="ol-card flex items-center gap-3 p-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted-deep">
        <DumbbellIcon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 flex-1 wrap-break-word text-sm font-medium text-ink">{name}</span>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted">
            {met && <CheckIcon className="h-3.5 w-3.5 text-success" />}
            {formatSetCount(completed)} / {formatSetCount(target)} sets
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-base-deep">
            <div
              className={`h-full rounded-full ${met ? 'bg-success' : 'bg-accent'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="ol-secondary w-14 shrink-0 text-right text-muted-deep">{remainingLabel(target, completed)}</span>
        </div>
      </div>
    </div>
  )
}

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="ol-card flex-1 p-3 text-center">
      <p className="ol-numeric-readout text-ink">{value}</p>
      <p className="eyebrow mt-0.5">{label}</p>
    </div>
  )
}

function RegionCard({ summary }: { summary: RegionTargetProgress }) {
  const remaining = Math.max(0, summary.target - summary.completed)
  const pct = clampPct(summary.overallPct)
  return (
    <div className="rounded-lg border border-ink/[0.07] bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">{REGION_LABELS[summary.region]}</p>
        <p className="text-xs tabular-nums text-muted">{pct}%</p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-base-deep">
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="ol-secondary mt-2 text-muted-deep">
        {formatSetCount(summary.completed)} / {formatSetCount(summary.target)} sets
        {remaining > 0 ? ` · ${formatSetCount(remaining)} left` : ' · complete'}
      </p>
    </div>
  )
}

function HistoryHex({ week, index }: { week: WeeklyTargetSummary; index: number }) {
  const label = index === 0 ? 'This week' : shortDate(week.weekStart)
  const pct = clampPct(week.overallPct)
  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <div
        className="grid h-14 w-14 place-items-center text-xs font-semibold text-ink"
        style={{
          clipPath: HEX_CLIP,
          background: `conic-gradient(#86B0FF ${pct * 3.6}deg, #15110F 0deg)`,
        }}
      >
        <span
          className="grid h-11 w-11 place-items-center bg-surface text-eyebrow tabular-nums"
          style={{ clipPath: HEX_CLIP }}
        >
          {pct}%
        </span>
      </div>
      <span className="ol-secondary text-muted-deep">{label}</span>
    </div>
  )
}

function Overview({ summary, daysLeft }: { summary: TargetSummary; daysLeft: number }) {
  return (
    <div className="ol-card flex items-center gap-4 p-4">
      <ProgressRing pct={summary.overallPct} />
      <div className="min-w-0 flex-1">
        <p className="eyebrow text-accent">Weekly completion</p>
        <h2 className="ol-card-title mt-1 text-ink">
          {formatSetCount(summary.cappedCompleted)} of {formatSetCount(summary.target)} target sets
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted">
          <span>{summary.goalsHit}/{summary.muscleCount} goals hit</span>
          <span>{`${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`}</span>
        </div>
      </div>
    </div>
  )
}

export default function Targets() {
  const data = useWeeklyTargets()
  const history = useWeeklyTargetHistory(6)
  // oxlint-disable-next-line react/purity -- week bounds are computed as of this render, matching useWeeklyTargets
  const now = Date.now()
  const { end } = weekBounds(now)
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)

  if (data === undefined) {
    return <LoadingState label="Loading weekly targets" />
  }
  const byId = new Map(data.muscles.map((m) => [m.muscleGroupId, m]))
  const summary = summarizeTargets(data.muscles)
  const regionSummaries = summarizeTargetsByRegion(data.muscles)
  const daysLeft = Math.max(0, Math.round((end - today.getTime()) / DAY_MS))

  return (
    <div className="flex flex-col gap-5 px-4 py-6">
      <div>
        <p className="eyebrow text-accent">This week · sets per muscle</p>
        <h1 className="ol-screen-title mt-1 text-ink">Weekly targets</h1>
      </div>

      <Overview summary={summary} daysLeft={daysLeft} />

      <div className="flex gap-2.5">
        <Stat value={formatSetCount(summary.completed)} label="Target sets credited" />
        <Stat value={`${summary.goalsHit}/${summary.muscleCount}`} label="Goals hit" />
        <Stat value={daysLeft} label="Days left" />
      </div>

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="ol-card-title text-muted">Training regions</h2>
          <span className="text-xs text-muted-deep">{clampPct(summary.overallPct)}% overall</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {regionSummaries.map((region) => (
            <RegionCard key={region.region} summary={region} />
          ))}
        </div>
      </section>

      <section className="ol-card p-4">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="ol-card-title text-muted">Recent weeks</h2>
          <span className="text-xs text-muted-deep">{history?.length ?? 0} weeks</span>
        </div>
        {history === undefined ? (
          <LoadingState
            label="Loading target history"
            variant="skeleton"
            className="border-0 bg-transparent p-0"
          />
        ) : history.length === 0 ? (
          <EmptyState
            title="No target history yet"
            description="Complete logged working sets to build weekly target history."
            action={<LinkButton to="/" size="sm">Start a workout</LinkButton>}
          />
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {history.map((week, index) => (
              <HistoryHex key={week.weekStart} week={week} index={index} />
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="ol-card-title text-muted">Muscle targets</h2>
          <span className="text-xs text-muted-deep">Primary involvement: 1.0 · secondary involvement: 0.5</span>
        </div>
        <div className="flex flex-col gap-2">
          {MUSCLE_GROUPS.map((g) => (
            <MuscleCard key={g.id} name={g.name} t={byId.get(g.id)} />
          ))}
        </div>
      </section>

      <p className="rounded-card border border-dashed border-ink/10 p-3 text-center text-xs text-muted-deep">
        Targets scale with your goal in{' '}
        <NavLink to="/plan" className="inline-flex min-h-11 items-center text-accent">
          My plan
        </NavLink>
        ; the generator boosts muscles you're behind on.
      </p>
    </div>
  )
}
