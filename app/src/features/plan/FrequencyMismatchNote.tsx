import { Button } from '../../ui'

/**
 * Workouts per week and training days are separate settings: the first drives the split rotation,
 * weekly muscle frequency, and streak goal; the second drives the Training/Rest day banner. They
 * may differ on purpose (more available days than sessions), so this only points out a mismatch
 * and offers a one-tap match instead of silently syncing them.
 */
export function FrequencyMismatchNote({
  workoutsPerWeek,
  dayCount,
  onMatch,
}: {
  workoutsPerWeek: number
  dayCount: number
  onMatch: () => void
}) {
  if (dayCount === 0 || workoutsPerWeek === dayCount) return null
  const days = `${dayCount} training ${dayCount === 1 ? 'day' : 'days'}`
  const sessions = `${workoutsPerWeek} ${workoutsPerWeek === 1 ? 'workout' : 'workouts'} per week`
  return (
    <div role="note" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning/[0.06] px-3 py-2">
      <p className="min-w-[12rem] flex-1 text-xs leading-5 text-muted">
        You picked {days} but {sessions}. Workouts per week sets your split and weekly goal; days set
        when a session is expected.
      </p>
      <Button type="button" size="xs" radius="lg" variant="outline" onClick={onMatch}>
        Use {dayCount} per week
      </Button>
    </div>
  )
}
