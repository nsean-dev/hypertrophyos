import type { Variability } from '../types'

/** User-facing descriptions for the generator's exercise-rotation preference. */
export const VARIABILITY_DESCRIPTIONS: Record<Variability, string> = {
  consistent: 'Repeat familiar lifts when eligible so progress is easier to compare.',
  balanced: 'Balance familiar lifts with eligible new options.',
  varied: 'Favor eligible lifts not used recently when possible.',
}

/** Deterministic session explanation for the stored generator context. */
export function variabilityGenerationReason(variability: Variability): string {
  return `Exercise rotation preference: ${VARIABILITY_DESCRIPTIONS[variability]}`
}
