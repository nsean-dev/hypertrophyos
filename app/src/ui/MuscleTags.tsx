import { muscleName } from '../lib/muscleMap'
import type { ExerciseMuscle } from '../types'

export default function MuscleTags({ muscles }: { muscles: ExerciseMuscle[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {muscles.map((m) => (
        <span
          key={m.muscleGroupId}
          className={`rounded-full px-2 py-0.5 ol-secondary font-medium ${
            m.role === 'primary'
              ? 'bg-accent/15 text-accent'
              : 'bg-surface-2 text-muted'
          }`}
        >
          {muscleName(m.muscleGroupId)}
        </span>
      ))}
    </div>
  )
}
