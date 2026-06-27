import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { EXERCISES, EQUIPMENT } from '../../db/content'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import ExerciseImage from '../../ui/ExerciseImage'
import MuscleTags from '../../ui/MuscleTags'
import type { Exercise } from '../../types'

/**
 * Browse / search the 873-exercise library. When opened with ?pick=<workoutId>
 * it acts as an exercise picker that adds the tapped exercise to that workout.
 */
export default function Library({
  onPick,
  pickMode = false,
}: {
  onPick?: (exercise: Exercise) => void
  pickMode?: boolean
}) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const pickWorkoutId = params.get('pick')
  const picking = pickMode || !!pickWorkoutId

  const [query, setQuery] = useState('')
  const [muscleId, setMuscleId] = useState<number | null>(null)
  const [equipment, setEquipment] = useState<string | null>(null)

  const CAP = 400
  const { results, matchCount } = useMemo(() => {
    const q = query.trim().toLowerCase()
    const matched = EXERCISES.filter((e) => {
      if (q && !e.name.toLowerCase().includes(q)) return false
      if (equipment && e.equipment !== equipment) return false
      if (muscleId != null && !e.muscles.some((m) => m.muscleGroupId === muscleId)) return false
      return true
    })
    return { results: matched.slice(0, CAP), matchCount: matched.length }
  }, [query, muscleId, equipment])

  function handleClick(e: Exercise) {
    if (onPick) onPick(e)
    else if (picking && pickWorkoutId) navigate(`/library/${e.id}?pick=${pickWorkoutId}`)
    else navigate(`/library/${e.id}`)
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      <div className="flex items-baseline justify-between">
        <h1 className="font-display text-3xl tracking-tight text-ink">
          {picking ? 'Add Exercise' : 'Exercise Library'}
        </h1>
        <span className="text-xs text-muted-deep">
          {matchCount > CAP ? `first ${CAP} of ${matchCount}` : `${matchCount} shown`}
        </span>
      </div>

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search exercises..."
        className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink outline-none placeholder:text-muted-deep focus:border-accent"
      />

      <div className="flex gap-2">
        <select
          value={muscleId ?? ''}
          onChange={(e) => setMuscleId(e.target.value ? Number(e.target.value) : null)}
          className="flex-1 rounded-lg border border-ink/10 bg-base-deep px-2 py-2 text-sm text-ink"
        >
          <option value="">All muscles</option>
          {MUSCLE_GROUPS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <select
          value={equipment ?? ''}
          onChange={(e) => setEquipment(e.target.value || null)}
          className="flex-1 rounded-lg border border-ink/10 bg-base-deep px-2 py-2 text-sm text-ink"
        >
          <option value="">All equipment</option>
          {EQUIPMENT.map((eq) => (
            <option key={eq} value={eq}>
              {eq}
            </option>
          ))}
        </select>
      </div>

      <ul className="flex flex-col gap-2">
        {results.map((e) => (
          <li key={e.id}>
            <button
              onClick={() => handleClick(e)}
              className="ol-card flex w-full items-center gap-3 p-2 text-left transition hover:border-ink/10"
            >
              <ExerciseImage path={e.images[0]} alt={e.name} className="h-14 w-14 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{e.name}</p>
                <p className="mb-1 text-xs capitalize text-muted-deep">
                  {e.equipment ?? 'no equipment'} - {e.level}
                </p>
                <MuscleTags muscles={e.muscles.slice(0, 3)} />
              </div>
              {picking && <span className="px-1 text-xl text-accent">+</span>}
            </button>
          </li>
        ))}
        {results.length === 0 && (
          <li className="py-8 text-center text-sm text-muted-deep">No exercises match.</li>
        )}
      </ul>
    </div>
  )
}
