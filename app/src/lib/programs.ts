import type { Program } from '../types'

export function formatProgramProgress(program: Program, dayCount: number): string {
  const safeDayCount = Number.isFinite(dayCount) ? Math.max(0, Math.floor(dayCount)) : 0
  if (safeDayCount === 0) return 'No workout days yet'

  const dayIndex = Number.isFinite(program.currentTemplateIndex)
    ? Math.min(Math.max(Math.round(program.currentTemplateIndex), 0), safeDayCount - 1)
    : 0
  const cycleCount = Number.isFinite(program.cycleCount)
    ? Math.max(1, Math.round(program.cycleCount))
    : 1
  const cycleIndex = Number.isFinite(program.currentCycleIndex)
    ? Math.min(Math.max(Math.round(program.currentCycleIndex), 0), cycleCount - 1)
    : 0
  return `Cycle ${cycleIndex + 1} of ${cycleCount} - Day ${dayIndex + 1} of ${safeDayCount}`
}
