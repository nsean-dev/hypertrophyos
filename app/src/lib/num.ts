// Centralized numeric parsing/sanitization. Untrusted input (CSV import, typed
// fields) must never persist NaN, Infinity, or nonsense magnitudes to IndexedDB —
// a single bad value permanently poisons volume/strength math with no way to find
// it. Every write path funnels through these helpers.

// Strict decimal: integer/float with optional exponent and sign. Rejects hex
// (0xFF), octal/binary, "12k", "1,000", "Infinity", "NaN", whitespace-embedded.
const DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/

/** Parse a trimmed string to a finite number, or null. No coercion surprises. */
export function parseFinite(raw: string): number | null {
  const t = raw.trim()
  if (t === '' || !DECIMAL.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Parse a string to a finite, non-negative number, or null (reps, weight, etc.). */
export function parseNonNegative(raw: string): number | null {
  const n = parseFinite(raw)
  return n != null && n >= 0 ? n : null
}

/** Normalize any already-numeric value to finite-or-null (DB write guard). */
export function sanitizeFinite(v: number | null | undefined): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

/** Normalize any numeric value to finite & non-negative, or null (DB write guard). */
export function sanitizeNonNegative(v: number | null | undefined): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null
}

/** Coerce a multiplier to a positive finite number; falls back to 1. */
export function sanitizeMultiplier(v: number | null | undefined): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 1
}

/** Clamp a value into [min, max]; non-finite input collapses to min. */
export function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min
  return Math.max(min, Math.min(max, v))
}
