import { targetsFor } from '../../engines/targets'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import { weeklyProgramMuscleSets } from '../../lib/programMuscleSets'
import type { ProgramDaySummary } from '../../db/operations'
import type { Program } from '../../types'

const formatSets = (sets: number) => String(Math.round(sets * 10) / 10)

/** Planned weekly sets per muscle for a program, beside the weekly target for its goal. */
export function ProgramMuscleSetSummary({
  program,
  days,
}: {
  program: Pick<Program, 'goal' | 'workoutsPerWeek'>
  days: readonly Pick<ProgramDaySummary, 'template' | 'muscleSets'>[]
}) {
  const weekly = weeklyProgramMuscleSets(
    days.map((day) => ({ isRestDay: day.template.isRestDay === true, sets: day.muscleSets ?? new Map<number, number>() })),
    program.workoutsPerWeek,
  )
  if (!weekly) return null
  const targets = targetsFor(program.goal)
  return (
    <details className="rounded-lg bg-base-deep px-3 py-2">
      <summary className="cursor-pointer text-xs font-semibold text-ink">Weekly sets per muscle</summary>
      <p className="mt-1 text-xs text-muted-deep">
        Planned working sets at {program.workoutsPerWeek} workouts a week (secondary muscles count half),
        compared with the weekly target for this program's goal.
      </p>
      <ul className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2" aria-label="Planned weekly sets per muscle">
        {MUSCLE_GROUPS.map((muscle) => {
          const sets = weekly.get(muscle.id) ?? 0
          const target = targets.get(muscle.id) ?? 0
          const status = target > 0 && sets < target * 0.5 ? 'low' : target > 0 && sets > target * 1.5 ? 'high' : null
          return (
            <li key={muscle.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="text-ink">{muscle.name}</span>
              <span className={status ? 'text-accent' : 'text-muted-deep'}>
                {formatSets(sets)} / {formatSets(target)} sets
                {status === 'low' ? ' · low' : status === 'high' ? ' · high' : ''}
              </span>
            </li>
          )
        })}
      </ul>
    </details>
  )
}
