import { usePlanConfig } from '../../ui/hooks'
import { updatePlanConfig } from '../../db/db'
import { EQUIPMENT } from '../../db/content'
import { surface } from '../../ui/errors'
import type { Experience, Goal, PlanConfig, TrainingSplit, Variability } from '../../types'

const save = (patch: Partial<PlanConfig>) => surface(updatePlanConfig(patch), 'Could not save plan')

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
            value === o.value ? 'bg-accent text-accent-ink' : 'bg-surface-2 text-muted'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-medium text-ink">{label}</label>
      {hint && <p className="text-xs text-muted-deep">{hint}</p>}
      {children}
    </div>
  )
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!on)} className="flex items-center justify-between py-1 text-left">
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

export default function PlanScreen() {
  const plan = usePlanConfig()

  return (
    <div className="flex flex-col gap-6 px-4 py-6">
      <div>
        <h1 className="font-display text-3xl tracking-tight text-ink">My Plan</h1>
        <p className="text-sm text-muted">Tunes how workouts are generated for you.</p>
      </div>

      <Field label="Training split">
        <Segmented<TrainingSplit>
          value={plan.trainingSplit}
          onChange={(v) => save({ trainingSplit: v })}
          options={[
            { value: 'full_body', label: 'Full Body' },
            { value: 'upper_lower', label: 'Upper / Lower' },
            { value: 'push_pull_legs', label: 'Push / Pull / Legs' },
          ]}
        />
      </Field>

      <Field label="Goal">
        <Segmented<Goal>
          value={plan.goal}
          onChange={(v) => save({ goal: v })}
          options={[
            { value: 'build_muscle', label: 'Muscle' },
            { value: 'strength', label: 'Strength' },
            { value: 'endurance', label: 'Endurance' },
            { value: 'general', label: 'General' },
          ]}
        />
      </Field>

      <Field label="Experience">
        <Segmented<Experience>
          value={plan.experience}
          onChange={(v) => save({ experience: v })}
          options={[
            { value: 'beginner', label: 'Beginner' },
            { value: 'intermediate', label: 'Intermediate' },
            { value: 'advanced', label: 'Advanced' },
          ]}
        />
      </Field>

      <Field label="Exercise variability" hint="How much to rotate vs. repeat exercises.">
        <Segmented<Variability>
          value={plan.exerciseVariability}
          onChange={(v) => save({ exerciseVariability: v })}
          options={[
            { value: 'consistent', label: 'Consistent' },
            { value: 'balanced', label: 'Balanced' },
            { value: 'varied', label: 'Varied' },
          ]}
        />
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Workouts / week">
          <input
            type="number"
            min={1}
            max={14}
            defaultValue={plan.workoutsPerWeek}
            onBlur={(e) => save({ workoutsPerWeek: Number(e.target.value) || plan.workoutsPerWeek })}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field label="Session (min)">
          <input
            type="number"
            min={10}
            max={180}
            step={5}
            defaultValue={plan.sessionDurationMin}
            onBlur={(e) => save({ sessionDurationMin: Number(e.target.value) || plan.sessionDurationMin })}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>
      </div>

      <div className="flex flex-col gap-1 rounded-card border border-ink/[0.07] p-3">
        <Toggle label="Focus exercises" on={plan.focusExercisesEnabled} onChange={(v) => save({ focusExercisesEnabled: v })} />
        <Toggle label="Warm-up sets" on={plan.warmupSetsEnabled} onChange={(v) => save({ warmupSetsEnabled: v })} />
        <Toggle label="Circuits & supersets" on={plan.circuitsSupersetsEnabled} onChange={(v) => save({ circuitsSupersetsEnabled: v })} />
        <Toggle label="Timed intervals" on={plan.timedIntervalsEnabled} onChange={(v) => save({ timedIntervalsEnabled: v })} />
        <Toggle label="Cardio" on={plan.cardioEnabled} onChange={(v) => save({ cardioEnabled: v })} />
        <Toggle label="Stretching" on={plan.stretchingEnabled} onChange={(v) => save({ stretchingEnabled: v })} />
        <Toggle label="Bodyweight only" on={plan.bodyweightOnly} onChange={(v) => save({ bodyweightOnly: v })} />
      </div>

      <Field label="Equipment" hint={plan.equipment.length === 0 ? 'None selected - all equipment is available.' : `${plan.equipment.length} selected`}>
        <div className="flex flex-wrap gap-1.5">
          {EQUIPMENT.map((eq) => {
            const on = plan.equipment.includes(eq)
            return (
              <button
                key={eq}
                disabled={plan.bodyweightOnly}
                onClick={() =>
                  save({
                    equipment: on ? plan.equipment.filter((x) => x !== eq) : [...plan.equipment, eq],
                  })
                }
                className={`rounded-lg px-2.5 py-1 text-xs font-medium disabled:opacity-40 ${
                  on ? 'bg-accent/15 text-accent ring-1 ring-accent/40' : 'bg-surface-2 text-muted'
                }`}
              >
                {eq}
              </button>
            )
          })}
        </div>
      </Field>
    </div>
  )
}
