import { Button } from '../../ui'
import { DAY_OPTIONS,parseWeightList } from './planShared'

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
  return (
    <div className="flex flex-col gap-1.5">
      <label className="ol-row-label text-ink">{label}</label>
      {hint && <p className="text-xs text-muted-deep">{hint}</p>}
      {children}
    </div>
  )
}

export function WeightListField({
  label,
  value,
  hint,
  placeholder,
  onSave,
}: {
  label: string
  value: number[]
  hint: string
  placeholder: string
  onSave: (weights: number[]) => void
}) {
  return (
    <Field label={label} hint={hint}>
      <input
        key={value.join(',')}
        defaultValue={value.join(', ')}
        aria-label={label}
        onBlur={(e) => onSave(parseWeightList(e.target.value))}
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
    <div className="grid grid-cols-7 gap-1.5">
      {DAY_OPTIONS.map((day) => {
        const selected = selectedDays.includes(day.value)
        return (
          <Button
            key={day.value}
            type="button"
            variant={selected ? 'primary' : 'secondary'}
            size="xs"
            radius="lg"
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
