import { useId, useState } from 'react'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'
import { completeOnboarding } from '../../db/db'
import { EQUIPMENT } from '../../db/content'
import { usePlanConfig, useSettings } from '../../ui/hooks'
import { FrequencyMismatchNote } from '../plan/FrequencyMismatchNote'
import { displayToKg, kgToDisplay } from '../../lib/units'
import { LIMITATION_OPTIONS, normalizeLimitationTags } from '../../lib/limitations'
import { parseNonNegative } from '../../lib/num'
import { TRAINING_SPLIT_OPTIONS, trainingSplitOption } from '../../lib/trainingSplits'
import { formatErrorMessage, reportError } from '../../ui/errors'
import type { Experience, FitnessDiscipline, Goal, LimitationTag, TrainingSplit, Units } from '../../types'
import { Button } from '../../ui'
import { HEALTH_DISCLAIMER } from '../../lib/healthDisclaimer'
import { isNativeApp } from '../../lib/platform'
import { plural } from '../../lib/plural'

const steps = ['Goal', 'Schedule', 'Equipment', 'Start']
const DAY_OPTIONS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
]

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Button
          key={o.value}
          type="button"
          size="sm"
          variant={value === o.value ? 'primary' : 'secondary'}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </Button>
      ))}
    </div>
  )
}

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  const hintId = useId()
  return (
    <fieldset
      aria-describedby={hint ? hintId : undefined}
      className="flex min-w-0 flex-col gap-1.5"
    >
      <legend className="ol-row-label text-ink">{label}</legend>
      {hint && <p id={hintId} className="ol-secondary font-normal text-muted">{hint}</p>}
      {children}
    </fieldset>
  )
}

function ChoiceField({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return <Field label={label} hint={hint}>{children}</Field>
}

function NumberField({
  label,
  hint,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string
  hint?: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}) {
  const inputId = useId()
  const hintId = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={inputId} className="ol-row-label text-ink">{label}</label>
      {hint && <p id={hintId} className="text-xs leading-5 text-muted-deep">{hint}</p>}
      <input
        id={inputId}
        aria-describedby={hint ? hintId : undefined}
        type="number"
        inputMode="decimal"
        enterKeyHint="done"
        onKeyDown={dismissNumericKeyboardOnEnter}
        min={min}
        max={max}
        step={step}
        value={Number(value.toFixed(step < 1 ? 1 : 0))}
        onChange={(e) => onChange(parseNonNegative(e.target.value) ?? min)}
        className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
      />
    </div>
  )
}

export default function Onboarding() {
  const settings = useSettings()
  const plan = usePlanConfig()
  const [step, setStep] = useState(0)
  const [goal, setGoal] = useState<Goal>(plan.goal)
  const [fitnessDiscipline, setFitnessDiscipline] = useState<FitnessDiscipline>(plan.fitnessDiscipline)
  const [limitationTags, setLimitationTags] = useState<LimitationTag[]>(
    normalizeLimitationTags(plan.limitationTags),
  )
  const [experience, setExperience] = useState<Experience>(plan.experience)
  const [trainingSplit, setTrainingSplit] = useState<TrainingSplit>(plan.trainingSplit)
  const [workoutsPerWeek, setWorkoutsPerWeek] = useState(plan.workoutsPerWeek)
  const [scheduleDays, setScheduleDays] = useState(plan.scheduleDays)
  const [sessionDurationMin, setSessionDurationMin] = useState(plan.sessionDurationMin)
  const [units, setUnits] = useState<Units>(settings.units)
  const [bodyweightKg, setBodyweightKg] = useState(settings.bodyweightKg)
  const [bodyweightOnly, setBodyweightOnly] = useState(plan.bodyweightOnly)
  const [equipment, setEquipment] = useState(plan.equipment)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function changeUnits(next: Units) {
    setUnits(next)
  }

  function toggleEquipment(item: string) {
    setEquipment((current) =>
      current.includes(item) ? current.filter((x) => x !== item) : [...current, item],
    )
  }

  function toggleScheduleDay(day: number) {
    setScheduleDays((current) => {
      const next = current.includes(day) ? current.filter((item) => item !== day) : [...current, day]
      return next.length > 0 ? next : current
    })
  }

  function toggleLimitation(tag: LimitationTag) {
    setLimitationTags((current) =>
      normalizeLimitationTags(
        current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
      ),
    )
  }

  async function finish() {
    setSaving(true)
    setError(null)
    try {
      await completeOnboarding(
        {
          goal,
          fitnessDiscipline,
          limitationTags,
          experience,
          trainingSplit,
          workoutsPerWeek,
          scheduleDays,
          sessionDurationMin,
          bodyweightOnly,
          equipment: bodyweightOnly ? [] : equipment,
        },
        {
          units,
          bodyweightKg,
        },
      )
    } catch (err) {
      const action = { label: 'Retry', onClick: () => void finish() }
      setError(formatErrorMessage(err, 'Could not finish setup', action))
      reportError(err, 'Could not finish setup', action)
      setSaving(false)
    }
  }

  function bodyweightDisplay() {
    return Number(kgToDisplay(bodyweightKg, units).toFixed(1))
  }

  const canBack = step > 0
  const isLast = step === steps.length - 1

  return (
    <div className="mx-auto flex h-full max-w-md flex-col bg-base px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <header className="shrink-0">
        <p className="eyebrow text-accent">HypertrophyOS setup</p>
        <h1 className="ol-screen-title mt-2 text-ink">Set up your first workout.</h1>
        <p className="mt-2 text-xs leading-5 text-muted-deep">
          {isNativeApp() ? 'Your training data stays on this iPhone.' : 'Your training data stays in this browser.'}
        </p>
        <a
          href="/privacy.html"
          className="mt-0.5 flex min-h-11 w-fit items-center text-xs text-accent underline underline-offset-2"
        >
          How your data is handled
        </a>
        <div className="mt-4 grid grid-cols-4 gap-1.5">
          {steps.map((name, index) => (
            <div key={name} className="flex flex-col gap-1">
              <span
                className={`h-1.5 rounded-full ${index <= step ? 'bg-accent' : 'bg-surface-2'}`}
              />
              <span className={`text-eyebrow ${index === step ? 'text-accent' : 'text-muted-deep'}`}>
                {name}
              </span>
            </div>
          ))}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto py-6">
        {step === 0 && (
          <section className="flex flex-col gap-5">
            <Field label="Primary goal">
              <Segmented<Goal>
                value={goal}
                onChange={setGoal}
                options={[
                  { value: 'build_muscle', label: 'Muscle' },
                  { value: 'strength', label: 'Strength' },
                  { value: 'endurance', label: 'Endurance' },
                  { value: 'general', label: 'General' },
                ]}
              />
            </Field>
            <Field
              label="Fitness discipline"
              hint="Shapes exercise selection; your primary goal still sets rep targets."
            >
              <Segmented<FitnessDiscipline>
                value={fitnessDiscipline}
                onChange={setFitnessDiscipline}
                options={[
                  { value: 'general_fitness', label: 'General' },
                  { value: 'bodybuilding', label: 'Bodybuilding' },
                  { value: 'powerlifting', label: 'Powerlifting' },
                  { value: 'olympic_weightlifting', label: 'Olympic' },
                ]}
              />
            </Field>
            <ChoiceField
              label="Movement limitations"
              hint="Optional filters for new recommendations and replacements."
            >
              <div className="flex flex-wrap gap-1.5">
                {LIMITATION_OPTIONS.map((option) => {
                  const on = limitationTags.includes(option.value)
                  return (
                    <Button
                      key={option.value}
                      size="xs"
                      variant={on ? 'selected' : 'secondary'}
                      aria-pressed={on}
                      title={option.detail}
                      onClick={() => toggleLimitation(option.value)}
                    >
                      {option.label}
                    </Button>
                  )
                })}
              </div>
            </ChoiceField>
            <Field label="Training experience">
              <Segmented<Experience>
                value={experience}
                onChange={setExperience}
                options={[
                  { value: 'beginner', label: 'Beginner' },
                  { value: 'intermediate', label: 'Intermediate' },
                  { value: 'advanced', label: 'Advanced' },
                ]}
              />
            </Field>
            <Field
              label="Training split"
              hint={`${trainingSplitOption(trainingSplit).description} ${trainingSplitOption(trainingSplit).tradeoff}`}
            >
              <Segmented<TrainingSplit>
                value={trainingSplit}
                onChange={setTrainingSplit}
                options={TRAINING_SPLIT_OPTIONS}
              />
            </Field>
          </section>
        )}

        {step === 1 && (
          <section className="flex flex-col gap-5">
            {/*
              Stacked on a phone, side by side once there is room. At 375px these two share 164px
              columns, which is too narrow for "Workout duration (minutes)": it wrapped to a second
              line while "Workouts per week" did not, so the two inputs sat 20px apart vertically.
              Aligning them by shortening the copy would only hold until the next longer label, and
              this step has plenty of unused height, so the fields get the full width instead.
            */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <NumberField
                label="Workouts per week"
                value={workoutsPerWeek}
                min={1}
                max={14}
                onChange={setWorkoutsPerWeek}
              />
              <NumberField
                label="Workout duration (minutes)"
                value={sessionDurationMin}
                min={10}
                max={180}
                step={5}
                onChange={setSessionDurationMin}
              />
            </div>
            <Field label="Training days">
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-7 sm:gap-1.5">
                {DAY_OPTIONS.map((day) => {
                  const on = scheduleDays.includes(day.value)
                  return (
                    <Button
                      key={day.value}
                      size="xs"
                      variant={on ? 'primary' : 'secondary'}
                      className="pointer-coarse:min-w-11"
                      aria-pressed={on}
                      onClick={() => toggleScheduleDay(day.value)}
                    >
                      {day.label}
                    </Button>
                  )
                })}
              </div>
              <div className="mt-2">
                <FrequencyMismatchNote
                  workoutsPerWeek={workoutsPerWeek}
                  dayCount={scheduleDays.length}
                  onMatch={() => setWorkoutsPerWeek(scheduleDays.length)}
                />
              </div>
            </Field>
            <Field label="Units">
              <Segmented<Units>
                value={units}
                onChange={changeUnits}
                options={[
                  { value: 'lb', label: 'Pounds' },
                  { value: 'kg', label: 'Kilograms' },
                ]}
              />
            </Field>
            <NumberField
              label={`Bodyweight (${units === 'kg' ? 'kilograms' : 'pounds'})`}
              hint="Some starting loads for weighted lifts use this value when you have no history. Strength scores also account for bodyweight. Update it in Body as it changes."
              value={bodyweightDisplay()}
              min={0}
              max={units === 'kg' ? 1000 : 2205}
              step={0.5}
              onChange={(value) => setBodyweightKg(displayToKg(value, units))}
            />
          </section>
        )}

        {step === 2 && (
          <section className="flex flex-col gap-5">
            <button
              type="button"
              aria-pressed={bodyweightOnly}
              onClick={() => setBodyweightOnly((v) => !v)}
              className="flex items-center justify-between rounded-card border border-ink/[0.07] bg-surface p-4 text-left"
            >
              <span>
                <span className="block text-sm font-semibold text-ink">Bodyweight only</span>
                <span className="mt-1 block text-xs text-muted-deep">Hide equipment-based lifts.</span>
              </span>
              <span
                className={`relative h-6 w-11 rounded-full transition ${
                  bodyweightOnly ? 'bg-accent' : 'bg-raised'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                    bodyweightOnly ? 'left-[22px]' : 'left-0.5'
                  }`}
                />
              </span>
            </button>
            <div>
              <p className="mb-2 text-sm font-medium text-ink">Available equipment</p>
              <p className="mb-2 text-xs text-muted-deep">
                {bodyweightOnly
                  ? 'Bodyweight-only mode excludes equipment-based lifts.'
                  : equipment.length === 0
                    ? 'No selection means recommendations can use any equipment.'
                    : 'Recommendations use only the selected equipment.'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {EQUIPMENT.map((item) => {
                  const on = equipment.includes(item)
                  return (
                    <Button
                      key={item}
                      size="xs"
                      variant={on ? 'selected' : 'secondary'}
                      aria-pressed={on}
                      disabled={bodyweightOnly}
                      onClick={() => toggleEquipment(item)}
                      /*
                       * Equipment ids come from the dataset lowercase ("barbell", "medicine ball").
                       * Every screen that DISPLAYS equipment already capitalizes it; only the two
                       * pickers rendered the raw value, so the setup flow showed lowercase chips
                       * next to Title Case ones in every other group on the same screen. Presented
                       * only - the stored value is untouched.
                       */
                      className="capitalize"
                    >
                      {item}
                    </Button>
                  )
                })}
              </div>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="flex flex-col gap-4">
            <div className="rounded-card border border-accent/40 bg-focus p-4">
              <p className="text-sm font-semibold text-ink">You can start training now.</p>
              <p className="mt-2 text-xs leading-5 text-muted">
                Workouts, sets, settings, and body snapshots stay on this device until you export a
                backup or restore one somewhere else.
              </p>
            </div>
            <p className="text-xs leading-5 text-muted-deep">{HEALTH_DISCLAIMER}</p>
            <div className="grid grid-cols-2 gap-3 text-xs text-muted">
              <div className="ol-card p-3">
                <p className="font-semibold text-ink">{plural(scheduleDays.length, 'day')}</p>
                <p className="mt-1">per week</p>
              </div>
              <div className="ol-card p-3">
                <p className="font-semibold text-ink">{sessionDurationMin} minutes</p>
                <p className="mt-1">per workout</p>
              </div>
              <div className="ol-card p-3">
                <p className="font-semibold text-ink">{units === 'kg' ? 'Kilograms' : 'Pounds'}</p>
                <p className="mt-1">display units</p>
              </div>
              <div className="ol-card p-3">
                <p className="font-semibold text-ink">
                  {bodyweightOnly
                    ? 'Bodyweight'
                    : equipment.length === 0
                      ? 'Any equipment'
                      : 'Equipped'}
                </p>
                <p className="mt-1">training mode</p>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="flex shrink-0 items-center gap-2 border-t border-ink/[0.07] pt-4">
        {canBack && (
          <Button variant="outline" onClick={() => setStep((s) => s - 1)}>
            Back
          </Button>
        )}
        <Button
          className="flex-1"
          onClick={() => (isLast ? finish() : setStep((s) => s + 1))}
          disabled={saving}
        >
          {isLast ? (saving ? 'Saving...' : 'Start training') : 'Next'}
        </Button>
      </footer>
      {/*
        * role="alert" so a failure is announced rather than only drawn. This is the last screen of
        * a flow the user cannot skip, and the message is the only thing telling them their answers
        * were not saved - silence here reads as success.
        */}
      {error && <p role="alert" className="mt-3 text-center text-xs text-danger">{error}</p>}
    </div>
  )
}
