// Weight is stored in kg internally; converted to the user's display unit here.
import type { Units } from '../types'

export const KG_PER_LB = 0.45359237
export const LB_PER_KG = 1 / KG_PER_LB

export function kgToLb(kg: number): number {
  return kg * LB_PER_KG
}

export function lbToKg(lb: number): number {
  return lb * KG_PER_LB
}

/** Convert a stored kg value into the display unit's numeric value. */
export function kgToDisplay(kg: number, units: Units): number {
  return units === 'kg' ? kg : kgToLb(kg)
}

/** Convert a value the user typed (in their display unit) back to kg for storage. */
export function displayToKg(value: number, units: Units): number {
  return units === 'kg' ? value : lbToKg(value)
}

/** Format a stored kg value for display, e.g. "27.5 lb". */
export function formatWeight(kg: number, units: Units, decimals = 1): string {
  const v = kgToDisplay(kg, units)
  const rounded = Number(v.toFixed(decimals))
  // Group thousands (10,240 lb) so session volumes read at a glance. A fixed locale keeps share
  // text and tests identical on every device; decimals still drop trailing zeros (105, not 105.0).
  return `${rounded.toLocaleString('en-US', { maximumFractionDigits: decimals })} ${units}`
}
