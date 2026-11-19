// Program rep schemes: how a slot's rep target moves through its rep range across program
// cycles (weeks) or days. Load follows the rep target through est-1RM equivalence, so effort
// stays comparable. Pure; tunables live in REP_SCHEME_CONFIG.
import type { ProgramRepScheme, TemplateExercise } from '../types'
import type { LoadingConstraints, ProgressionRecommendation } from './progression'
import { est1RM, workingWeightFromEst1RM } from './strength'

export interface RepSchemeConfig {
  /** Undulating rotation over training days, as positions in the rep range (1 = top, 0 = bottom). */
  undulatingPositions: readonly number[]
  defaultIncrementKg: number
}

export const REP_SCHEME_CONFIG: RepSchemeConfig = {
  undulatingPositions: [1, 0.5, 0],
  defaultIncrementKg: 2.5,
}

export const PROGRAM_REP_SCHEME_VALUES: ProgramRepScheme[] = ['static', 'linear', 'reverse_linear', 'undulating']

export const REP_SCHEME_LABELS: Record<ProgramRepScheme, string> = {
  static: 'Static',
  linear: 'Linear',
  reverse_linear: 'Reverse linear',
  undulating: 'Undulating',
}

export const REP_SCHEME_DESCRIPTIONS: Record<ProgramRepScheme, string> = {
  static: 'Reps stay where each exercise sets them; progression adds reps, then weight.',
  linear: 'Each cycle moves from the top of the rep range to the bottom while the weight rises.',
  reverse_linear: 'Each cycle moves from the bottom of the rep range to the top while the weight eases.',
  undulating: 'Training days rotate high, moderate, and low reps within each cycle.',
}

export interface RepSchemeContext {
  scheme: ProgramRepScheme
  cycleIndex: number
  cycleCount: number
  /** Position of this day among the program's training days (rest days excluded). */
  trainingDayIndex: number
}

/** The scheme's rep target inside [lo, hi], or null for static or an unusable range. */
export function schemeRepTarget(
  range: readonly [number, number],
  context: RepSchemeContext,
  cfg: RepSchemeConfig = REP_SCHEME_CONFIG,
): number | null {
  const [lo, hi] = range
  if (context.scheme === 'static' || !(Number.isInteger(lo) && Number.isInteger(hi) && lo >= 1 && hi >= lo)) {
    return null
  }
  const count = Number.isFinite(context.cycleCount) ? Math.max(1, Math.round(context.cycleCount)) : 1
  const cycle = Number.isFinite(context.cycleIndex) ? Math.max(0, Math.min(count - 1, Math.round(context.cycleIndex))) : 0
  const progress = count > 1 ? cycle / (count - 1) : 0
  let position: number
  if (context.scheme === 'linear') position = 1 - progress
  else if (context.scheme === 'reverse_linear') position = progress
  else {
    const positions = cfg.undulatingPositions
    const day = Number.isFinite(context.trainingDayIndex) ? Math.max(0, Math.round(context.trainingDayIndex)) : 0
    position = positions.length > 0 ? positions[day % positions.length] : 1
  }
  return Math.round(lo + position * (hi - lo))
}

/** Largest loadable weight at or below the target (conservative), never below the bar. */
export function loadAtOrBelow(targetKg: number, loading: LoadingConstraints | undefined, cfg = REP_SCHEME_CONFIG): number {
  const bar = loading?.barWeightKg != null && loading.barWeightKg > 0 ? loading.barWeightKg : 0
  const available = [...(loading?.availableWeightsKg ?? [])]
    .filter((w) => Number.isFinite(w) && w > 0 && w >= bar)
    .sort((a, b) => a - b)
  if (available.length > 0) {
    return [...available].reverse().find((w) => w <= targetKg + 1e-9) ?? available[0]
  }
  const step = loading?.incrementKg != null && loading.incrementKg > 0 ? loading.incrementKg : cfg.defaultIncrementKg
  // Never round a loaded lift down to nothing: the lightest loadable step is the floor.
  return Math.max(bar, step, Math.floor(targetKg / step + 1e-9) * step)
}

/**
 * Re-aim each rep-based slot's recommendation at the scheme's rep target. A known load moves to the
 * load of equal estimated 1RM at the new reps, rounded down to loadable equipment.
 */
export function applyRepScheme(
  slots: readonly Pick<TemplateExercise, 'id' | 'targetSets' | 'targetReps' | 'targetWeightKg' | 'targetDurationS'>[],
  recommendations: ReadonlyMap<string, ProgressionRecommendation>,
  rangeBySlotId: ReadonlyMap<string, readonly [number, number]>,
  loadingBySlotId: ReadonlyMap<string, LoadingConstraints>,
  context: RepSchemeContext,
): Map<string, ProgressionRecommendation> {
  const result = new Map(recommendations)
  if (context.scheme === 'static') return result
  for (const slot of slots) {
    if (slot.targetDurationS != null) continue
    const range = rangeBySlotId.get(slot.id)
    const reps = range ? schemeRepTarget(range, context) : null
    if (reps == null) continue
    const base = recommendations.get(slot.id) ?? (slot.targetReps == null ? null : {
      targetSets: Math.max(1, Math.round(slot.targetSets ?? 1)),
      targetReps: slot.targetReps,
      targetWeightKg: slot.targetWeightKg,
      action: 'hold' as const,
      reasons: [],
    })
    if (!base || base.targetReps === reps) continue
    const weight = base.targetWeightKg
    const targetWeightKg = weight != null && weight > 0
      ? loadAtOrBelow(workingWeightFromEst1RM(est1RM(weight, base.targetReps), reps), loadingBySlotId.get(slot.id))
      : weight
    result.set(slot.id, {
      ...base,
      targetReps: reps,
      targetWeightKg,
      reasons: [
        ...base.reasons,
        `${REP_SCHEME_LABELS[context.scheme]} rep scheme: ${reps} reps this ${context.scheme === 'undulating' ? 'day' : 'cycle'}` +
          (weight != null && weight > 0 ? ', with the weight matched to the same estimated max.' : '.'),
      ],
    })
  }
  return result
}
