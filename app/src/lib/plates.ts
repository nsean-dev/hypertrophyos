// Plate calculator — which plates to load per side of a barbell for a target weight.
// Per Feature-Inventory.md §8 and Workout-Generator-Spec.md Stage 5 ("respect plate
// granularity"). Pure + unit-aware: plates are denominated in the display unit, so the
// calculator works in display units (the caller converts kg->display first). All
// tunables live in PLATE_CONFIG — no inline magic numbers.
import type { Units } from '../types'
import { kgToDisplay } from './units'

export interface PlateConfig {
  barKg: number
  barLb: number
  /** Available plate denominations per side, heaviest first. */
  platesKg: number[]
  platesLb: number[]
}

export const PLATE_CONFIG: PlateConfig = {
  barKg: 20, // standard Olympic barbell
  barLb: 45,
  platesKg: [25, 20, 15, 10, 5, 2.5, 1.25],
  platesLb: [45, 35, 25, 10, 5, 2.5],
}

export interface PlateResult {
  /** Plates to load on ONE side, heaviest first. */
  perSide: { weight: number; count: number }[]
  /** Bar weight used (display units). */
  bar: number
  /** Actual loadable total (display units) — may be below target if not divisible. */
  achieved: number
  /** target − achieved (display units). >0 = short by this much; <0 = below the bar. */
  remainder: number
}

const EPS = 1e-9

function roundDisplay(value: number): number {
  return Math.round(value * 1000) / 1000
}

/** Convert kg-internal bar/plate inventory into the display-unit calculator config. */
export function plateConfigFromKgInventory(
  barWeightKg: number,
  availablePlatesKg: number[],
): PlateConfig {
  const safeBarKg = Number.isFinite(barWeightKg) && barWeightKg > 0 ? barWeightKg : PLATE_CONFIG.barKg
  const safePlatesKg =
    availablePlatesKg.length > 0
      ? [...availablePlatesKg].filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => b - a)
      : PLATE_CONFIG.platesKg
  return {
    barKg: safeBarKg,
    barLb: roundDisplay(kgToDisplay(safeBarKg, 'lb')),
    platesKg: safePlatesKg,
    platesLb: safePlatesKg.map((p) => roundDisplay(kgToDisplay(p, 'lb'))).sort((a, b) => b - a),
  }
}

/** Smallest load jump a barbell can make when plates are added symmetrically. */
export function barbellLoadingIncrementKg(availablePlatesKg: number[]): number {
  const plates =
    availablePlatesKg.length > 0
      ? availablePlatesKg.filter((p) => Number.isFinite(p) && p > 0)
      : PLATE_CONFIG.platesKg
  const smallest = plates.reduce((min, plate) => Math.min(min, plate), Number.POSITIVE_INFINITY)
  return roundDisplay((Number.isFinite(smallest) ? smallest : Math.min(...PLATE_CONFIG.platesKg)) * 2)
}

/** Plate breakdown per side for a barbell target weight (in the given display units). */
export function calcPlates(
  targetDisplay: number,
  units: Units,
  cfg: PlateConfig = PLATE_CONFIG,
): PlateResult {
  const bar = units === 'kg' ? cfg.barKg : cfg.barLb
  const plates = units === 'kg' ? cfg.platesKg : cfg.platesLb

  if (!Number.isFinite(targetDisplay) || targetDisplay <= bar) {
    return { perSide: [], bar, achieved: bar, remainder: (targetDisplay || bar) - bar }
  }

  let remainingPerSide = (targetDisplay - bar) / 2
  const perSide: { weight: number; count: number }[] = []
  for (const p of plates) {
    const count = Math.floor(remainingPerSide / p + EPS)
    if (count > 0) {
      perSide.push({ weight: p, count })
      remainingPerSide -= count * p
    }
  }
  const loadedPerSide = (targetDisplay - bar) / 2 - remainingPerSide
  const achieved = bar + 2 * loadedPerSide
  return { perSide, bar, achieved, remainder: targetDisplay - achieved }
}

/** Flatten a per-side result to a plate list, e.g. [25, 25, 10] for display. */
export function platesList(result: PlateResult): number[] {
  return result.perSide.flatMap((p) => Array<number>(p.count).fill(p.weight))
}
