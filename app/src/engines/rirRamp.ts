// Program effort ramp: target reps-in-reserve tightens across a program's cycles (an
// accumulation block), and eases on a scheduled deload cycle. Pure; tunables in RIR_RAMP_CONFIG.

export interface RirRampConfig {
  startRir: number
  endRir: number
  deloadRir: number
}

export const RIR_RAMP_CONFIG: RirRampConfig = { startRir: 3, endRir: 1, deloadRir: 4 }

/** Target RIR for a cycle: start in the first cycle, end in the last, linear between, whole numbers. */
export function rampedRir(
  cycleIndex: number,
  cycleCount: number,
  isDeloadCycle: boolean,
  cfg: RirRampConfig = RIR_RAMP_CONFIG,
): number {
  if (isDeloadCycle) return cfg.deloadRir
  const count = Number.isFinite(cycleCount) ? Math.max(1, Math.round(cycleCount)) : 1
  const cycle = Number.isFinite(cycleIndex) ? Math.max(0, Math.min(count - 1, Math.round(cycleIndex))) : 0
  const progress = count > 1 ? cycle / (count - 1) : 0
  return Math.round(cfg.startRir + progress * (cfg.endRir - cfg.startRir))
}
