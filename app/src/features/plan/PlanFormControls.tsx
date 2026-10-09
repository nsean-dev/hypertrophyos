import { useId } from 'react'
import { Button } from '../../ui'
import type { Units } from '../../types'
import { DAY_OPTIONS,kgForEditing,parseWeightListToKg,unitWord } from './planShared'

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  disabled = false,
  ariaLabel,
}: {
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
  disabled?: boolean
  ariaLabel?: string
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Button
          key={o.value}
          type="button"
          variant={value === o.value ? 'primary' : 'secondary'}
          aria-pressed={value === o.value}
          size="sm"
          radius="lg"
          onClick={() => onChange(o.value)}
          disabled={disabled}
          aria-label={ariaLabel ? `${ariaLabel}: ${o.label}` : undefined}
        >
          {o.label}
        </Button>
      ))}
    </div>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  const hintId = useId()
  return (
    <fieldset
      aria-describedby={hint ? hintId : undefined}
      className="flex min-w-0 flex-col gap-1.5"
    >
      <legend className="ol-row-label text-ink">{label}</legend>
      {hint && <p id={hintId} className="text-xs text-muted-deep">{hint}</p>}
      {children}
    </fieldset>
  )
}

export function WeightListField({
  label,
  value,
  hint,
  placeholder,
  units,
  onSave,
}: {
  label: string
  /** Stored kg. */
  value: number[]
  hint: string
  placeholder: string
  /** The lifter's display unit: loads are typed and shown in it, and saved as kg. */
  units: Units
  onSave: (weightsKg: number[]) => void
}) {
  const labelWithUnit = `${label} (${unitWord(units)})`
  return (
    <Field label={labelWithUnit} hint={hint}>
      <input
        key={`${units}:${value.join(',')}`}
        defaultValue={value.map((kg) => kgForEditing(kg, units)).join(', ')}
        aria-label={labelWithUnit}
        onBlur={(e) => onSave(parseWeightListToKg(e.target.value, units))}
        placeholder={placeholder}
        className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
      />
    </Field>
  )
}

export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    /* Deliberate raw exception: the full-row toggle owns custom switch geometry and layout. */
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className="flex items-center justify-between py-1 text-left"
    >
      <span className="text-sm text-ink">{label}</span>
      <span
        className={`relative h-6 w-11 rounded-full transition ${on ? 'bg-accent' : 'bg-raised'}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${on ? 'left-[22px]' : 'left-0.5'}`}
        />
      </span>
    </button>
  )
}

export function DayToggleGrid({
  selectedDays,
  onToggle,
  disabled = false,
  ariaLabelPrefix,
  isDayDisabled,
}: {
  selectedDays: readonly number[]
  onToggle: (day: number) => void
  disabled?: boolean
  ariaLabelPrefix?: string
  isDayDisabled?: (day: number, selected: boolean) => boolean
}) {
  return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-7 sm:gap-1.5">
      {DAY_OPTIONS.map((day) => {
        const selected = selectedDays.includes(day.value)
        return (
          <Button
            key={day.value}
            type="button"
            variant={selected ? 'primary' : 'secondary'}
            size="xs"
            radius="lg"
            className="pointer-coarse:min-w-11"
            aria-label={ariaLabelPrefix ? `${ariaLabelPrefix} ${day.label}` : undefined}
            aria-pressed={selected}
            onClick={() => onToggle(day.value)}
            disabled={disabled || isDayDisabled?.(day.value, selected) === true}
          >
            {day.label}
          </Button>
        )
      })}
    </div>
  )
}
