import type { Variability } from '../types'

/** User-facing descriptions for the generator's exercise-rotation preference. */
export const VARIABILITY_DESCRIPTIONS: Readonly<Record<Variability, string>> = Object.freeze({
  consistent: 'Repeat familiar lifts when eligible so progress is easier to compare.',
  balanced: 'Balance familiar lifts with eligible new options.',
  varied: 'Favor eligible lifts not used recently when possible.',
})

const DEFAULT_VARIABILITY: Variability = 'balanced'

/** Deterministic session explanation for the stored generator context. */
export function variabilityGenerationReason(variability: Variability): string {
  const description = VARIABILITY_DESCRIPTIONS[variability] ?? VARIABILITY_DESCRIPTIONS[DEFAULT_VARIABILITY]
  return `Exercise rotation preference: ${description}`
}
