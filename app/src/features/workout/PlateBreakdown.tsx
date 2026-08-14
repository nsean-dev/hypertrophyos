import { calcPlates, plateConfigFromKgInventory, platesList } from '../../lib/plates'
import type { Units } from '../../types'

/** Compact per-side plate breakdown for a barbell target weight. Renders nothing
 *  below the bar (no plates to load). */
export default function PlateBreakdown({
  weightDisplay,
  units,
  barWeightKg,
  availablePlatesKg,
}: {
  weightDisplay: number
  units: Units
  barWeightKg: number
  availablePlatesKg: number[]
}) {
  const r = calcPlates(weightDisplay, units, plateConfigFromKgInventory(barWeightKg, availablePlatesKg))
  if (r.perSide.length === 0) return null
  const list = platesList(r).map((p) => Number(p.toFixed(2)))
  return (
    <p className="ol-secondary mt-1 text-muted-deep">
      Plates: <span className="text-muted">{list.join(' · ')}</span>{' '}
      <span className="text-muted-deep">per side</span>
      {Math.abs(r.remainder) > 0.01 && (
        <span className="text-brand">
          {' '}
          — loads {Number(r.achieved.toFixed(1))} {units}
        </span>
      )}
    </p>
  )
}
