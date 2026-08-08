import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { listProgramDaySummaries } from '../../db/operations'
import { PlayIcon } from '../icons'

interface NextWorkoutWidgetProps {
  /** The active program id, so the parent can advance the program pointer atomically. */
  onStartWorkout?: (programId: string) => void
  /** Advance an explicit rest slot without creating a workout. */
  onSkipRestDay?: (programId: string) => void
  disabled?: boolean
}

export function NextWorkoutWidget({
  onStartWorkout,
  onSkipRestDay,
  disabled = false,
}: NextWorkoutWidgetProps) {
  const activeProgram = useLiveQuery(async () => {
    const programs = await db.programs.where('status').equals('active').toArray()
    return programs[0] || null
  }, [])

  const activeProgramDays = useLiveQuery(async () => {
    if (!activeProgram) return []
    return listProgramDaySummaries(activeProgram.id)
  }, [activeProgram?.id])

  const nextWorkoutDay = activeProgram && activeProgramDays && activeProgramDays.length > 0
    ? activeProgramDays[
        Math.min(
          Math.max(Math.round(activeProgram.currentTemplateIndex), 0),
          activeProgramDays.length - 1
        )
      ]
    : null

  if (activeProgram === undefined || activeProgramDays === undefined) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow text-muted">Next Workout</p>
            <p className="mt-1 text-sm text-muted-deep">Loading next workout...</p>
          </div>
          <div className="h-10 w-10 rounded-full bg-ink/5 flex items-center justify-center">
            <PlayIcon className="h-5 w-5 text-muted" />
          </div>
        </div>
      </div>
    )
  }

  if (!activeProgram) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow text-muted">Next Workout</p>
            <p className="mt-1 text-sm text-muted-deep">No active program</p>
          </div>
          <div className="h-10 w-10 rounded-full bg-ink/5 flex items-center justify-center">
            <PlayIcon className="h-5 w-5 text-muted" />
          </div>
        </div>
      </div>
    )
  }

  if (!nextWorkoutDay) {
    return (
      <div className="rounded-card border border-ink/10 bg-surface p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow text-muted">Next Workout</p>
            <p className="mt-1 text-sm text-muted-deep">No upcoming program day</p>
            <p className="mt-1 text-xs text-muted-deep">Add a day to the active program before starting a workout.</p>
          </div>
          <div className="h-10 w-10 rounded-full bg-ink/5 flex items-center justify-center">
            <PlayIcon className="h-5 w-5 text-muted" />
          </div>
        </div>
      </div>
    )
  }

  const progressPercent = activeProgram.currentTemplateIndex >= 0 && activeProgramDays
    ? Math.round((activeProgram.currentTemplateIndex / activeProgramDays.length) * 100)
    : 0
  const isRestDay = nextWorkoutDay.template.isRestDay === true
  const isEmptyTrainingDay = !isRestDay && nextWorkoutDay.exerciseCount === 0
  const actionAvailable = !isEmptyTrainingDay && (isRestDay ? onSkipRestDay != null : onStartWorkout != null)

  return (
    <div className="rounded-card border border-accent/30 bg-focus p-4">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <p className="eyebrow text-accent">Next Workout</p>
          <h3 className="mt-1 truncate font-display text-xl text-ink">{nextWorkoutDay.template.name}</h3>
          <p className="mt-1 text-sm text-muted">
            {isRestDay
              ? `${activeProgram.name} • Rest day`
              : `${activeProgram.name} • Day ${Math.floor(activeProgram.currentTemplateIndex) + 1} of ${activeProgramDays?.length || 0}`}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <div className="flex-1 h-2 rounded-full bg-ink/10 overflow-hidden">
              <div 
                className="h-full rounded-full bg-accent"
                style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
              />
            </div>
            <span className="text-xs font-medium text-ink">{progressPercent}%</span>
          </div>
        </div>
        {isEmptyTrainingDay ? (
          <div className="max-w-44 text-right">
            <p className="text-xs font-semibold text-ink">Needs exercises</p>
            <p className="mt-1 text-[11px] leading-4 text-muted-deep">
              Add at least one exercise in My Plan before starting this day.
            </p>
          </div>
        ) : isRestDay ? (
          <button
            onClick={() => {
              if (!disabled) onSkipRestDay?.(activeProgram.id)
            }}
            disabled={disabled || !actionAvailable}
            className="rounded-lg bg-accent px-3 py-2 text-xs font-bold uppercase tracking-label text-accent-ink shadow-lg shadow-accent/20 transition-shadow hover:shadow-accent/30 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={disabled ? 'Resume current workout first' : 'Skip rest day'}
            title={disabled ? 'Resume the current workout before advancing the program.' : undefined}
          >
            Skip rest day
          </button>
        ) : (
          <button
            onClick={() => {
              if (!disabled) onStartWorkout?.(activeProgram.id)
            }}
            disabled={disabled || !actionAvailable}
            className="h-12 w-12 rounded-full bg-accent flex items-center justify-center shadow-lg shadow-accent/20 transition-shadow hover:shadow-accent/30 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={disabled ? 'Resume current workout first' : 'Start next workout'}
            title={disabled ? 'Resume the current workout before starting the next program day.' : undefined}
          >
            <PlayIcon className="h-6 w-6 text-accent-ink" />
          </button>
        )}
      </div>
    </div>
  )
}
