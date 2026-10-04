import type { ProgramDeloadMode, TemplateExercise } from '../types'
import {
  applyScheduledDeloadRecommendation,
  type LoadingConstraints,
  type ProgressionRecommendation,
} from './progression'

export interface ProgramDeloadContext {
  mode: ProgramDeloadMode
  cycleIndex: number
  cycleCount: number
}

function safeCycleCount(cycleCount: number): number {
  return Number.isFinite(cycleCount) ? Math.max(1, Math.round(cycleCount)) : 1
}

function safeCycleIndex(cycleIndex: number, cycleCount: number): number {
  const lastCycleIndex = safeCycleCount(cycleCount) - 1
  return Number.isFinite(cycleIndex)
    ? Math.max(0, Math.min(lastCycleIndex, Math.round(cycleIndex)))
    : 0
}

export function isProgramDeloadCycle(
  mode: ProgramDeloadMode,
  cycleIndex: number,
  cycleCount: number,
): boolean {
  const safeCount = safeCycleCount(cycleCount)
  const safeIndex = safeCycleIndex(cycleIndex, safeCount)
  if (mode === 'first_cycle') return safeIndex === 0
  if (mode === 'last_cycle') return safeIndex === safeCount - 1
  return false
}

function cycleLabel(mode: Exclude<ProgramDeloadMode, 'none'>): string {
  return mode === 'first_cycle' ? 'first' : 'last'
}

export function applyProgramDeload(
  slots: readonly Pick<TemplateExercise, 'id' | 'targetSets' | 'targetReps' | 'targetWeightKg' | 'targetDurationS'>[],
  recommendations: ReadonlyMap<string, ProgressionRecommendation>,
  loadingBySlotId: ReadonlyMap<string, LoadingConstraints>,
  context: ProgramDeloadContext,
): Map<string, ProgressionRecommendation> {
  const result = new Map(recommendations)
  if (!isProgramDeloadCycle(context.mode, context.cycleIndex, context.cycleCount)) return result

  const mode = context.mode === 'none' ? 'first_cycle' : context.mode
  const scheduledReason = `Scheduled ${cycleLabel(mode)} program cycle deload.`
  for (const slot of slots) {
    if (slot.targetDurationS != null || slot.targetReps == null) continue
    const recommendation = recommendations.get(slot.id) ?? {
      targetSets: Math.max(1, Math.round(slot.targetSets ?? 1)),
      targetReps: slot.targetReps,
      targetWeightKg: slot.targetWeightKg,
      action: 'hold' as const,
      reasons: [],
    }
    const adjusted = applyScheduledDeloadRecommendation(
      recommendation,
      loadingBySlotId.get(slot.id),
    )
    const historyReason = recommendations.has(slot.id)
      ? []
      : ['No recent working sets were available; the saved target was used before the deload.']
    result.set(slot.id, {
      ...adjusted,
      reasons: [scheduledReason, ...historyReason, ...adjusted.reasons],
    })
  }
  return result
}
