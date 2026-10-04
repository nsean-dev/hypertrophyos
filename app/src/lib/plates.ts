// Plate calculator — which plates to load per side of a barbell for a target weight.
// Per Workout-Generator-Spec.md Stage 5 ("respect plate
// granularity"). Pure + unit-aware: plates are denominated in the display unit, so the
// calculator works in display units (the caller converts kg->display first). All
// tunables live in PLATE_CONFIG — no inline magic numbers.
import type { Units } from '../types'
import { kgToDisplay, lbToKg } from './units'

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

/** A gym's standard barbell setup, always stored in kg (core invariant 2). */
export interface BarbellEquipmentKg {
  barWeightKg: number
  availablePlatesKg: number[]
  /** Fallback load step when no exact load list applies: two of the smallest plate. */
  loadingIncrementKg: number
}

// Stored kg values keep three decimals, the same precision the plan clamps use, so a preset
// survives a save/normalize round trip unchanged.
function toStoredKg(lb: number): number {
  return Math.round(lbToKg(lb) * 1000) / 1000
}

/**
 * Standard barbell equipment for a unit system. The lb preset is a 45 lb bar with 45/35/25/10/5/2.5
 * lb plates and a 5 lb step, converted to kg for storage; displayed back in lb it reads as whole
 * plates (45 lb, not 44.1 or 20.4 kg), so plate breakdowns and suggested loads land on weights a
 * US gym actually has.
 */
export function standardBarbellEquipmentKg(units: Units): BarbellEquipmentKg {
  if (units === 'kg') {
    return {
      barWeightKg: PLATE_CONFIG.barKg,
      availablePlatesKg: [...PLATE_CONFIG.platesKg],
      loadingIncrementKg: barbellLoadingIncrementKg(PLATE_CONFIG.platesKg),
    }
  }
  const platesKg = PLATE_CONFIG.platesLb.map(toStoredKg)
  return {
    barWeightKg: toStoredKg(PLATE_CONFIG.barLb),
    availablePlatesKg: platesKg,
    loadingIncrementKg: toStoredKg(2 * Math.min(...PLATE_CONFIG.platesLb)),
  }
}

/** Which standard preset (if any) a plan's barbell equipment currently matches exactly. */
export function matchingBarbellPreset(
  equipment: Pick<BarbellEquipmentKg, 'barWeightKg' | 'availablePlatesKg' | 'loadingIncrementKg'>,
): Units | null {
  for (const units of ['kg', 'lb'] as const) {
    const preset = standardBarbellEquipmentKg(units)
    // An empty list means "default kg plates" everywhere plates are read (see plateConfigFromKgInventory).
    const listed = equipment.availablePlatesKg.length > 0 ? equipment.availablePlatesKg : PLATE_CONFIG.platesKg
    const plates = [...listed].sort((a, b) => b - a)
    if (
      equipment.barWeightKg === preset.barWeightKg &&
      equipment.loadingIncrementKg === preset.loadingIncrementKg &&
      plates.length === preset.availablePlatesKg.length &&
      plates.every((plate, i) => plate === preset.availablePlatesKg[i])
    ) return units
  }
  return null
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
/**
 * Display-unit slack when fitting plates. Loads and plates are stored in kg to three decimals, so a
 * lb setup reads back a few ten-thousandths off (a 2.5 lb plate is 2.50004 lb, a 5 lb step 5.00008
 * lb) and an exact 5 lb jump could otherwise miss its last 2.5 lb pair. 0.01 is far below any real
 * plate, so it never adds a plate that isn't there.
 */
const PLATE_FIT_TOLERANCE = 0.01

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
    const count = Math.floor((remainingPerSide + PLATE_FIT_TOLERANCE / 2) / p + EPS)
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
