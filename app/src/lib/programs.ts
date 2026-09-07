import type { Program } from '../types'

export interface ProgramDayPosition {
  index: number
  number: number
  total: number
  progressPct: number
}

/** Normalize an imported program cursor once for selection, labels, and progress presentation. */
export function resolveProgramDayPosition(
  currentTemplateIndex: number,
  dayCount: number,
): ProgramDayPosition | null {
  const safeDayCount = Number.isFinite(dayCount) ? Math.max(0, Math.floor(dayCount)) : 0
  if (safeDayCount === 0) return null
  const index = Number.isFinite(currentTemplateIndex)
    ? Math.min(Math.max(Math.round(currentTemplateIndex), 0), safeDayCount - 1)
    : 0
  return {
    index,
    number: index + 1,
    total: safeDayCount,
    progressPct: Math.round((index / safeDayCount) * 100),
  }
}

export function formatProgramProgress(program: Program, dayCount: number): string {
  const position = resolveProgramDayPosition(program.currentTemplateIndex, dayCount)
  if (!position) return 'No workout days yet'

  const cycleCount = Number.isFinite(program.cycleCount)
    ? Math.max(1, Math.round(program.cycleCount))
    : 1
  const cycleIndex = Number.isFinite(program.currentCycleIndex)
    ? Math.min(Math.max(Math.round(program.currentCycleIndex), 0), cycleCount - 1)
    : 0
  return `Cycle ${cycleIndex + 1} of ${cycleCount} - Day ${position.number} of ${position.total}`
}
