import { NavLink } from 'react-router-dom'
import { useWeeklyTargets } from '../../ui/hooks'
import { weekBounds, type MuscleTargetProgress } from '../../engines/targets'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'

const DAY_MS = 86_400_000

function MuscleCard({ name, t }: { name: string; t: MuscleTargetProgress | undefined }) {
  const target = t?.target ?? 0
  const completed = t?.completed ?? 0
  const pct = target > 0 ? Math.min(100, (completed / target) * 100) : 0
  const met = target > 0 && completed >= target
  return (
    <div className="ol-card flex items-center gap-3 p-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted-deep">
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" strokeLinecap="round">
          <path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11" />
        </svg>
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-medium text-ink">{name}</span>
          <span className="shrink-0 text-xs tabular-nums text-muted">
            {met && <span className="text-success">✓ </span>}
            {completed} / {target} sets
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-base-deep">
          <div
            className={`h-full rounded-full ${met ? 'bg-success' : 'bg-accent'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  )
}

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="ol-card flex-1 p-3 text-center">
      <p className="font-display text-2xl tabular-nums text-ink">{value}</p>
      <p className="eyebrow mt-0.5">{label}</p>
    </div>
  )
}

export default function Targets() {
  const data = useWeeklyTargets()
  const { end } = weekBounds(Date.now())

  if (data === undefined) {
    return <div className="p-6 text-center text-sm text-muted-deep">Loading targets...</div>
  }
  const byId = new Map(data.muscles.map((m) => [m.muscleGroupId, m]))
  const setsLogged = Math.round(data.muscles.reduce((s, m) => s + m.completed, 0))
  const goalsHit = data.muscles.filter((m) => m.target > 0 && m.completed >= m.target).length
  const daysLeft = Math.max(0, Math.ceil((end - Date.now()) / DAY_MS))

  return (
    <div className="flex flex-col gap-5 px-4 py-6">
      <div>
        <p className="eyebrow text-accent">This week - sets per muscle</p>
        <h1 className="mt-1 font-display text-3xl tracking-tight text-ink">Weekly Targets</h1>
      </div>

      <div className="flex gap-2.5">
        <Stat value={setsLogged} label="Sets logged" />
        <Stat value={goalsHit} label="Goals hit" />
        <Stat value={daysLeft} label="Days left" />
      </div>

      <div className="flex flex-col gap-2">
        {MUSCLE_GROUPS.map((g) => (
          <MuscleCard key={g.id} name={g.name} t={byId.get(g.id)} />
        ))}
      </div>

      <p className="rounded-card border border-dashed border-ink/10 p-3 text-center text-xs text-muted-deep">
        Targets scale with your goal in{' '}
        <NavLink to="/plan" className="text-accent">
          My Plan
        </NavLink>
        ; the generator boosts muscles you're behind on.
      </p>
    </div>
  )
}
