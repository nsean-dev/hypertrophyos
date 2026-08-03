import { muscleGroupById } from './muscleMap'
import type { PlanConfig, PlanMuscleFocus } from '../types'

export const PROGRAM_FOCUS_POINT_LIMIT = 5
export const PROGRAM_DEPRIORITIZED_LIMIT = 5

export interface ProgramEmphasisInput {
  focusMuscleTargets?: readonly unknown[] | null
  deprioritizedMuscleGroupIds?: readonly unknown[] | null
}

export interface ProgramEmphasis {
  focusMuscleTargets: PlanMuscleFocus[]
  deprioritizedMuscleGroupIds: number[]
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function recordValue(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  return (value as Record<string, unknown>)[key]
}

/** Normalize a program's canonical muscle emphasis without mutating the source arrays. */
export function normalizeProgramEmphasis(input: ProgramEmphasisInput = {}): ProgramEmphasis {
  const focusMuscleTargets: PlanMuscleFocus[] = []
  const focusIds = new Set<number>()
  let remainingPoints = PROGRAM_FOCUS_POINT_LIMIT
  for (const value of input.focusMuscleTargets ?? []) {
    const rawId = finiteNumber(recordValue(value, 'muscleGroupId'))
    const rawPoints = finiteNumber(recordValue(value, 'points'))
    if (rawId == null || rawPoints == null) continue
    const muscleGroupId = Math.round(rawId)
    const points = Math.round(rawPoints)
    if (
      muscleGroupById(muscleGroupId) == null ||
      focusIds.has(muscleGroupId) ||
      points < 1 ||
      remainingPoints <= 0
    ) {
      continue
    }
    const safePoints = Math.min(points, remainingPoints)
    focusMuscleTargets.push({ muscleGroupId, points: safePoints })
    focusIds.add(muscleGroupId)
    remainingPoints -= safePoints
  }

  const deprioritizedMuscleGroupIds: number[] = []
  const deprioritizedIds = new Set<number>()
  for (const value of input.deprioritizedMuscleGroupIds ?? []) {
    const rawId = finiteNumber(value)
    if (rawId == null) continue
    const muscleGroupId = Math.round(rawId)
    if (
      muscleGroupById(muscleGroupId) == null ||
      focusIds.has(muscleGroupId) ||
      deprioritizedIds.has(muscleGroupId) ||
      deprioritizedMuscleGroupIds.length >= PROGRAM_DEPRIORITIZED_LIMIT
    ) {
      continue
    }
    deprioritizedMuscleGroupIds.push(muscleGroupId)
    deprioritizedIds.add(muscleGroupId)
  }

  focusMuscleTargets.sort((a, b) => a.muscleGroupId - b.muscleGroupId)
  deprioritizedMuscleGroupIds.sort((a, b) => a - b)
  return { focusMuscleTargets, deprioritizedMuscleGroupIds }
}

/** Apply a creation-time emphasis to a copied plan while leaving the original plan untouched. */
export function applyProgramEmphasisToPlan(
  plan: PlanConfig,
  input: ProgramEmphasisInput,
): PlanConfig {
  const emphasis = normalizeProgramEmphasis(input)
  return {
    ...plan,
    focusMuscleTargets: emphasis.focusMuscleTargets,
    deprioritizedMuscleGroupIds: emphasis.deprioritizedMuscleGroupIds,
  }
}
