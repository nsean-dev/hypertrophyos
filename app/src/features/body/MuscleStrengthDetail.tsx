import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '../../ui'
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
          <Button
            size="sm"
            type="button"
            onClick={() => navigate('/body')}
          >
            Open Body
          </Button>
        )}
      />
    )
  }
  if (strength === undefined) return <LoadingState label="Loading muscle strength" />
  const current = strength?.perMuscle.find((m) => m.muscleGroupId === id)?.score ?? 0

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <Button
        variant="ghost"
        size="sm"
        radius="md"
        className="self-start"
        onClick={() => navigate(-1)}
      >
        Back
      </Button>
      <div>
        <p className="eyebrow">{REGION_LABELS[group.region]} · strength</p>
        <h1 className="ol-screen-title text-ink">{group.name}</h1>
      </div>

      <div className="rounded-card border border-accent/40 bg-focus p-5 text-center">
        <p className="ol-numeric-readout text-accent">{current || '—'}</p>
        <p className="mt-1 text-sm text-muted">Current {group.name} strength</p>
      </div>

      <TrendChart title="Strength score over time" series={series} weeks={weeks} onWeeks={setWeeks} />

      <p className="text-center text-xs text-muted-deep">
        Based on recent weighted lifts for {group.name}, normalized to bodyweight and faded over time.
      </p>
    </div>
  )
}
