import { GENERATOR_CONFIG } from '../engines/generator'

/**
 * Recovery as the generator judges it, for display. The generator compares the raw value
 * (`recoveredPct < recoveryDropThreshold`), so the UI must too: rounding first would show 34.6% as
 * "35%" for a muscle the generator still refuses. A recovering value is floored so the shown number
 * is always below the threshold it is being held to.
 */
export function recoveryStatus(
  recoveredPct: number,
  threshold: number = GENERATOR_CONFIG.recoveryDropThreshold,
): { recovering: boolean; shownPct: number } {
  const recovering = recoveredPct < threshold
  return { recovering, shownPct: recovering ? Math.floor(recoveredPct) : Math.round(recoveredPct) }
}
