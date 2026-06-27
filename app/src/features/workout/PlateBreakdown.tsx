import { calcPlates, platesList } from '../../lib/plates'
import type { Units } from '../../types'

/** Compact per-side plate breakdown for a barbell target weight. Renders nothing
 *  below the bar (no plates to load). */
export default function PlateBreakdown({
  weightDisplay,
  units,
}: {
  weightDisplay: number
  units: Units
}) {
  const r = calcPlates(weightDisplay, units)
  if (r.perSide.length === 0) return null
  const list = platesList(r)
  return (
    <p className="mt-1 text-[11px] text-muted-deep">
      Plates: <span className="text-muted">{list.join(' - ')}</span>{' '}
      <span className="text-muted-deep">per side</span>
      {Math.abs(r.remainder) > 0.01 && (
        <span className="text-brand">
          {' '}
          - loads {Number(r.achieved.toFixed(1))} {units}
        </span>
      )}
    </p>
  )
}
