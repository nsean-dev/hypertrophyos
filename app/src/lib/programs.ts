import type { Program } from '../types'

export function formatProgramProgress(program: Program, dayCount: number): string {
  const safeDayCount = Math.max(0, Math.floor(dayCount))
  if (safeDayCount === 0) return 'No workout days yet'

  const dayIndex = Math.min(Math.max(Math.round(program.currentTemplateIndex), 0), safeDayCount - 1)
  const cycleCount = Math.max(1, Math.round(program.cycleCount))
  const cycleIndex = Math.min(Math.max(Math.round(program.currentCycleIndex), 0), cycleCount - 1)
  return `Cycle ${cycleIndex + 1} of ${cycleCount} - Day ${dayIndex + 1} of ${safeDayCount}`
}
