import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useMuscleScoreSeries, useStrength } from '../../ui/hooks'
import { muscleGroupById, REGION_LABELS } from '../../lib/muscleMap'
import TrendChart from '../../ui/TrendChart'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'

export default function MuscleStrengthDetail() {
  const { muscleId } = useParams()
  const navigate = useNavigate()
  const id = Number(muscleId)
  const [weeks, setWeeks] = useState(26)
  const group = muscleGroupById(id)
  const strength = useStrength()
  const series = useMuscleScoreSeries(id, weeks)

  if (!group) {
    return (
      <EmptyState
        title="Muscle not found"
        description="This muscle is not available. Return to the Body tab to choose another one."
        action={(
          <button
            type="button"
            onClick={() => navigate('/body')}
            className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-ink"
          >
            Open Body
          </button>
        )}
      />
    )
  }
  if (strength === undefined) return <LoadingState label="Loading muscle strength" />
  const current = strength?.perMuscle.find((m) => m.muscleGroupId === id)?.score ?? 0

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <button onClick={() => navigate(-1)} className="self-start text-sm text-muted">
        Back
      </button>
      <div>
        <p className="eyebrow">{REGION_LABELS[group.region]} · strength</p>
        <h1 className="font-display text-3xl tracking-tight text-ink">{group.name}</h1>
      </div>

      <div className="rounded-card border border-accent/40 bg-focus p-5 text-center">
        <p className="font-display text-5xl tabular-nums text-accent">{current || '—'}</p>
        <p className="mt-1 text-sm text-muted">Current {group.name} strength</p>
      </div>

      <TrendChart title="Strength score over time" series={series} weeks={weeks} onWeeks={setWeeks} />

      <p className="text-center text-xs text-slate-600">
        Based on recent weighted lifts for {group.name}, normalized to bodyweight and faded over time.
      </p>
    </div>
  )
}
