// Transparent set/weight progression rules.
// Per Progression-Rules-Spec.md. Pure functions over a previous prescription,
// recent working sets, and loading constraints; all thresholds live in config.
import type { ProgressionAction, ProgressionMode } from '../types'

export type ProgressionBaseMode = 'original_template' | 'latest_logged' | 'current_recommendation'
export type { ProgressionAction, ProgressionMode }

export interface ProgressionConfig {
  defaultIncrementKg: number
  standardIncreasePct: number
  aggressiveIncreasePct: number
  deloadPct: number
  severeMissReps: number
  repStep: number
  highRirThreshold: number
}

export const PROGRESSION_CONFIG: ProgressionConfig = {
  defaultIncrementKg: 2.5,
  standardIncreasePct: 0.025,
  aggressiveIncreasePct: 0.05,
  deloadPct: 0.1,
  severeMissReps: 2,
  repStep: 1,
  highRirThreshold: 3,
}

export interface ProgressionPrescription {
  sets: number
  reps: number
  weightKg: number | null
  repRange: readonly [number, number]
}

export interface ProgressionSetPerformance {
  reps: number | null
  weightKg?: number | null
  isWarmup?: boolean
  rir?: number | null
  hitFailure?: boolean | null
}

export interface LoadingConstraints {
  incrementKg?: number
  availableWeightsKg?: readonly number[]
  /** Physical implement floor: a barbell cannot be loaded below the bar itself. */
  barWeightKg?: number
}

export interface ProgressionInput {
  prescription: ProgressionPrescription
  performance: ProgressionSetPerformance[]
  mode?: ProgressionMode
  loading?: LoadingConstraints
  config?: ProgressionConfig
}

export interface ProgressionRecommendation {
  targetSets: number
  targetReps: number
  targetWeightKg: number | null
  action: ProgressionAction
  reasons: string[]
}

export interface ScheduledDeloadConfig {
  setReduction: number
  weightReductionPct: number
}

export const SCHEDULED_DELOAD_CONFIG: ScheduledDeloadConfig = {
  setReduction: 1,
  weightReductionPct: PROGRESSION_CONFIG.deloadPct,
}

export interface ProgressionBaseSelection {
  mode: ProgressionBaseMode
  originalTemplate?: ProgressionPrescription | null
  latestLogged?: ProgressionPrescription | null
  currentRecommendation?: ProgressionPrescription | null
}

export interface SelectedProgressionBase {
  prescription: ProgressionPrescription | null
  source: ProgressionBaseMode | null
  reasons: string[]
}

const EPS = 1e-9

function finitePositive(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function roundLoad(value: number): number {
  return Math.round(value * 1000) / 1000
}

function normalizeAvailableWeights(weights: readonly number[] | undefined): number[] {
  if (!weights) return []
  return [...new Set(weights.filter(finitePositive).map(roundLoad))].sort((a, b) => a - b)
}

function incrementFor(loading: LoadingConstraints | undefined, cfg: ProgressionConfig): number {
  return finitePositive(loading?.incrementKg) ? loading.incrementKg : cfg.defaultIncrementKg
}

function roundByIncrement(
  target: number,
  current: number,
  direction: 'up' | 'down',
  incrementKg: number,
): number {
  if (direction === 'up') {
    const roundedTarget = Math.ceil(target / incrementKg - EPS) * incrementKg
    const nextAboveCurrent = Math.ceil((current + incrementKg) / incrementKg - EPS) * incrementKg
    return roundLoad(Math.max(roundedTarget, nextAboveCurrent))
  }

  const roundedTarget = Math.floor(target / incrementKg + EPS) * incrementKg
  const nextBelowCurrent = Math.floor((current - incrementKg) / incrementKg + EPS) * incrementKg
  return roundLoad(Math.max(0, Math.min(roundedTarget, nextBelowCurrent)))
}

function roundedLoad(
  target: number,
  current: number,
  direction: 'up' | 'down',
  loading: LoadingConstraints | undefined,
  cfg: ProgressionConfig,
): { weightKg: number; blocked: boolean; usedExplicitInventory: boolean } {
  const barWeightKg = finitePositive(loading?.barWeightKg) ? roundLoad(loading.barWeightKg) : null
  const normalizedAvailable = normalizeAvailableWeights(loading?.availableWeightsKg)
  if (normalizedAvailable.length > 0) {
    const available = barWeightKg == null
      ? normalizedAvailable
      : normalizedAvailable.filter((weightKg) => weightKg >= barWeightKg - EPS)
    if (direction === 'up') {
      const atOrAboveTarget = available.find((w) => w > current + EPS && w >= target - EPS)
      if (atOrAboveTarget != null) {
        return { weightKg: atOrAboveTarget, blocked: false, usedExplicitInventory: true }
      }
      const nextHeavier = available.find((w) => w > current + EPS)
      if (nextHeavier != null) {
        return { weightKg: nextHeavier, blocked: false, usedExplicitInventory: true }
      }
      return { weightKg: current, blocked: true, usedExplicitInventory: true }
    }

    const reversed = [...available].reverse()
    const atOrBelowTarget = reversed.find((w) => w < current - EPS && w <= target + EPS)
    if (atOrBelowTarget != null) {
      return { weightKg: atOrBelowTarget, blocked: false, usedExplicitInventory: true }
    }
    const nextLighter = reversed.find((w) => w < current - EPS)
    if (nextLighter != null) {
      return { weightKg: nextLighter, blocked: false, usedExplicitInventory: true }
    }
    return { weightKg: current, blocked: true, usedExplicitInventory: true }
  }

  const roundedWeightKg = roundByIncrement(target, current, direction, incrementFor(loading, cfg))
  if (direction === 'down' && barWeightKg != null && roundedWeightKg < barWeightKg - EPS) {
    return { weightKg: current, blocked: true, usedExplicitInventory: false }
  }

  return {
    weightKg: roundedWeightKg,
    blocked: false,
    usedExplicitInventory: false,
  }
}

function clampRepTarget(reps: number, repRange: readonly [number, number]): number {
  const [lo, hi] = repRange
  return Math.max(lo, Math.min(hi, Math.round(reps)))
}

function baseRecommendation(
  prescription: ProgressionPrescription,
  action: ProgressionAction,
  reasons: string[],
): ProgressionRecommendation {
  return {
    targetSets: Math.max(1, Math.round(prescription.sets)),
    targetReps: clampRepTarget(prescription.reps, prescription.repRange),
    targetWeightKg: prescription.weightKg,
    action,
    reasons,
  }
}

function workingSets(performance: ProgressionSetPerformance[]): ProgressionSetPerformance[] {
  return performance.filter((set) => !set.isWarmup && finitePositive(set.reps))
}

function average(values: number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function increaseWeight(
  prescription: ProgressionPrescription,
  repsAfterIncrease: number,
  input: ProgressionInput,
  aggressive: boolean,
): ProgressionRecommendation {
  const cfg = input.config ?? PROGRESSION_CONFIG
  const current = prescription.weightKg
  if (!finitePositive(current)) {
    return baseRecommendation(prescription, 'blocked', [
      'Top of the rep range was reached, but there is no load target to increase.',
    ])
  }

  const pct = aggressive ? cfg.aggressiveIncreasePct : cfg.standardIncreasePct
  const rounded = roundedLoad(current * (1 + pct), current, 'up', input.loading, cfg)
  if (rounded.blocked || rounded.weightKg <= current + EPS) {
    return {
      targetSets: Math.max(1, Math.round(prescription.sets)),
      targetReps: clampRepTarget(prescription.reps, prescription.repRange),
      targetWeightKg: current,
      action: 'blocked',
      reasons: [
        'A heavier target was earned, but the configured equipment has no heavier load available.',
      ],
    }
  }

  const reasons = aggressive
    ? ['All working sets were strong with spare reps, so the larger progression step applies.']
    : ['All working sets met the progression rule, so load increases.']
  if (rounded.usedExplicitInventory) reasons.push('Target weight was rounded to the next available equipment load.')
  else reasons.push(`Target weight was rounded to the nearest ${incrementFor(input.loading, cfg)} kg step.`)

  return {
    targetSets: Math.max(1, Math.round(prescription.sets)),
    targetReps: clampRepTarget(repsAfterIncrease, prescription.repRange),
    targetWeightKg: rounded.weightKg,
    action: 'increase_weight',
    reasons,
  }
}

function deload(
  prescription: ProgressionPrescription,
  input: ProgressionInput,
): ProgressionRecommendation {
  const cfg = input.config ?? PROGRESSION_CONFIG
  const current = prescription.weightKg
  const [lo] = prescription.repRange
  if (!finitePositive(current)) {
    return {
      targetSets: Math.max(1, Math.round(prescription.sets)),
      targetReps: lo,
      targetWeightKg: current,
      action: 'hold',
      reasons: ['Minimum reps were missed, but this target has no load to reduce.'],
    }
  }

  const rounded = roundedLoad(current * (1 - cfg.deloadPct), current, 'down', input.loading, cfg)
  if (rounded.blocked || rounded.weightKg >= current - EPS) {
    return {
      targetSets: Math.max(1, Math.round(prescription.sets)),
      targetReps: lo,
      targetWeightKg: current,
      action: 'hold',
      reasons: ['Minimum reps were missed, but no lighter configured load is available.'],
    }
  }

  const reasons = ['Minimum reps were missed by enough to trigger a deload.']
  if (rounded.usedExplicitInventory) reasons.push('Deload was rounded down to the next available equipment load.')

  return {
    targetSets: Math.max(1, Math.round(prescription.sets)),
    targetReps: lo,
    targetWeightKg: rounded.weightKg,
    action: 'deload',
    reasons,
  }
}

/** Apply a planned program deload after the normal progression recommendation is calculated. */
export function applyScheduledDeloadRecommendation(
  recommendation: ProgressionRecommendation,
  loading?: LoadingConstraints,
  config: ScheduledDeloadConfig = SCHEDULED_DELOAD_CONFIG,
): ProgressionRecommendation {
  const setReduction = Math.max(0, Math.round(config.setReduction))
  const targetSets = Math.max(1, Math.round(recommendation.targetSets) - setReduction)
  const reasons = [
    'Normal progression was overridden by a scheduled program deload.',
    `Working sets are reduced by ${setReduction}, with a minimum of one set.`,
  ]
  const current = recommendation.targetWeightKg
  if (!finitePositive(current)) {
    return {
      ...recommendation,
      targetSets,
      action: 'deload',
      reasons: [...reasons, 'No positive load target is available, so weight is unchanged.'],
    }
  }

  const weightReductionPct = Math.max(0, Math.min(1, config.weightReductionPct))
  const rounded = roundedLoad(
    current * (1 - weightReductionPct),
    current,
    'down',
    loading,
    PROGRESSION_CONFIG,
  )
  if (rounded.blocked || rounded.weightKg >= current - EPS) {
    return {
      ...recommendation,
      targetSets,
      action: 'deload',
      reasons: [...reasons, 'No lighter configured load is available, so weight is unchanged.'],
    }
  }

  reasons.push(`Target weight reduced by ${Math.round(weightReductionPct * 100)}%.`)
  if (rounded.usedExplicitInventory) {
    reasons.push('Target weight was rounded down to the next available equipment load.')
  } else {
    reasons.push(`Target weight was rounded down to the nearest ${incrementFor(loading, PROGRESSION_CONFIG)} kg step.`)
  }
  return {
    ...recommendation,
    targetSets,
    targetWeightKg: rounded.weightKg,
    action: 'deload',
    reasons,
  }
}

export function recommendProgression(input: ProgressionInput): ProgressionRecommendation {
  const cfg = input.config ?? PROGRESSION_CONFIG
  const prescription = input.prescription
  const mode = input.mode ?? 'reps_first'
  const [lo, hi] = prescription.repRange
  const currentReps = clampRepTarget(prescription.reps, prescription.repRange)
  const sets = workingSets(input.performance)

  if (sets.length === 0) {
    return baseRecommendation(prescription, 'hold', ['No recent working sets are available yet.'])
  }

  const reps = sets.map((set) => set.reps as number)
  const expectedSets = Math.max(1, Math.round(prescription.sets))
  const completedExpectedSets = sets.length >= expectedSets
  const allAtCurrentTarget = completedExpectedSets && reps.every((rep) => rep >= currentReps)
  const allAtTop = completedExpectedSets && reps.every((rep) => rep >= hi)
  const allAtLowerBound = completedExpectedSets && reps.every((rep) => rep >= lo)
  const lowestReps = Math.min(...reps)
  const severeMiss = lowestReps <= lo - cfg.severeMissReps
  const hitFailure = sets.some((set) => set.hitFailure === true || set.rir === 0)
  const avgRir = average(sets.flatMap((set) => finitePositive(set.rir) ? [set.rir] : []))
  const aggressive = avgRir != null && avgRir >= cfg.highRirThreshold && !hitFailure

  if (severeMiss) return deload(prescription, input)

  if (!completedExpectedSets) {
    return baseRecommendation(prescription, 'hold', [
      'Fewer working sets were completed than prescribed, so the target stays unchanged.',
    ])
  }

  if (mode === 'weight_first') {
    if (allAtLowerBound) return increaseWeight(prescription, lo, input, aggressive)
    return baseRecommendation(prescription, 'hold', [
      'Not every working set reached the lower bound of the rep range.',
    ])
  }

  if (allAtTop) return increaseWeight(prescription, lo, input, aggressive)

  if (allAtCurrentTarget && currentReps < hi) {
    return {
      targetSets: expectedSets,
      targetReps: Math.min(hi, currentReps + cfg.repStep),
      targetWeightKg: prescription.weightKg,
      action: 'add_reps',
      reasons: ['All working sets met the current target, so reps increase inside the range.'],
    }
  }

  return baseRecommendation(prescription, 'hold', [
    hitFailure
      ? 'The target was held because the latest work included a failure or zero-RIR set.'
      : 'The current target was not completed across all working sets.',
  ])
}

function pickBase(mode: ProgressionBaseMode, selection: ProgressionBaseSelection): ProgressionPrescription | null | undefined {
  if (mode === 'original_template') return selection.originalTemplate
  if (mode === 'latest_logged') return selection.latestLogged
  return selection.currentRecommendation
}

export function selectProgressionBase(selection: ProgressionBaseSelection): SelectedProgressionBase {
  const preferred = pickBase(selection.mode, selection)
  if (preferred) {
    return {
      prescription: preferred,
      source: selection.mode,
      reasons: [`Using ${selection.mode.replace(/_/g, ' ')} as the progression base.`],
    }
  }

  const fallbackOrder: ProgressionBaseMode[] = selection.mode === 'latest_logged'
    ? ['current_recommendation', 'original_template']
    : selection.mode === 'current_recommendation'
      ? ['latest_logged', 'original_template']
      : ['current_recommendation', 'latest_logged']

  for (const source of fallbackOrder) {
    const prescription = pickBase(source, selection)
    if (prescription) {
      return {
        prescription,
        source,
        reasons: [
          `${selection.mode.replace(/_/g, ' ')} was unavailable; using ${source.replace(/_/g, ' ')} instead.`,
        ],
      }
    }
  }

  return {
    prescription: null,
    source: null,
    reasons: ['No usable progression base is available.'],
  }
}
