import { useState } from 'react'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'
import {
createGeneratedProgram,
createProgramFromScratch,
createStarterProgram,
createProgramFromTemplates
} from '../../db/operations'
import { listStarterPrograms } from '../../lib/starterPrograms'
import { TRAINING_SPLIT_OPTIONS,trainingSplitOption } from '../../lib/trainingSplits'
import { reportError } from '../../ui/errors'
import { Button } from '../../ui'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'
import type { TemplateSummary } from '../../db/operations'
import type {
Goal,PlanConfig,
PlanMuscleFocus,ProgramDeloadMode,TrainingSplit
} from '../../types'
import { DayToggleGrid,Field,Segmented } from './PlanFormControls'
import { ProgramEmphasisFields,ProgramFocusExerciseFields } from './ProgramSettingsEditor'

export function ProgramCreator({
  plan,
  templates,
  onCreated,
}: {
  plan: PlanConfig
  templates: TemplateSummary[] | undefined
  onCreated: () => void
}) {
  const [name, setName] = useState('My Program')
  const [cycleCount, setCycleCount] = useState(4)
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<string[]>([])
  const [creating, setCreating] = useState(false)
  const [workoutsPerWeek, setWorkoutsPerWeek] = useState(plan.workoutsPerWeek)
  const [sessionDurationMin, setSessionDurationMin] = useState(plan.sessionDurationMin)
  const [trainingSplit, setTrainingSplit] = useState<TrainingSplit>(plan.trainingSplit)
  const [goal, setGoal] = useState<Goal>(plan.goal)
  const [scheduleDays, setScheduleDays] = useState<number[]>(plan.scheduleDays)
  const [deloadMode, setDeloadMode] = useState<ProgramDeloadMode>('none')
  const [focusMuscleTargets, setFocusMuscleTargets] = useState<PlanMuscleFocus[]>(
    plan.focusMuscleTargets.map((item) => ({ ...item })),
  )
  const [deprioritizedMuscleGroupIds, setDeprioritizedMuscleGroupIds] = useState<number[]>([
    ...plan.deprioritizedMuscleGroupIds,
  ])
  const [focusExerciseIds, setFocusExerciseIds] = useState<string[]>([
    ...(plan.focusExercisesEnabled ? plan.focusExerciseIds ?? [] : []),
  ])
  const templateList = templates ?? []
  const starterPrograms = listStarterPrograms()
  const selectedSet = new Set(selectedTemplateIds)
  const selectedIdsInList = templateList
    .filter(({ template, exerciseCount }) => exerciseCount > 0 && selectedSet.has(template.id))
    .map(({ template }) => template.id)

  function toggleTemplate(id: string) {
    setSelectedTemplateIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  function toggleScheduleDay(day: number) {
    const selected = scheduleDays.includes(day)
    const next = selected ? scheduleDays.filter((item) => item !== day) : [...scheduleDays, day]
    setScheduleDays(next.length > 0 ? next : scheduleDays)
  }

  async function createFromTemplates() {
    if (creating || selectedIdsInList.length === 0) return
    setCreating(true)
    try {
      await createProgramFromTemplates({
        name,
        cycleCount,
        workoutsPerWeek,
        scheduleDays,
        sessionDurationMin,
        trainingSplit,
        goal,
        focusMuscleTargets,
        deprioritizedMuscleGroupIds,
        focusExerciseIds,
        gymProfileId: plan.activeGymProfileId,
        deloadMode,
        templateIds: selectedIdsInList,
      })
      setSelectedTemplateIds([])
      onCreated()
    } catch (err) {
      reportError(err, 'Could not create program', { label: 'Retry', onClick: () => void createFromTemplates() })
    } finally {
      setCreating(false)
    }
  }

  async function createFromScratch() {
    if (creating) return
    setCreating(true)
    try {
      await createProgramFromScratch({
        name,
        cycleCount,
        workoutsPerWeek,
        scheduleDays,
        sessionDurationMin,
        trainingSplit,
        goal,
        focusMuscleTargets,
        deprioritizedMuscleGroupIds,
        focusExerciseIds,
        gymProfileId: plan.activeGymProfileId,
        deloadMode,
      })
      setSelectedTemplateIds([])
      onCreated()
    } catch (err) {
      reportError(err, 'Could not create program', { label: 'Retry', onClick: () => void createFromScratch() })
    } finally {
      setCreating(false)
    }
  }

  async function createFromCurrentPlan() {
    if (creating) return
    setCreating(true)
    try {
      await createGeneratedProgram({
        name,
        cycleCount,
        deloadMode,
        workoutsPerWeek,
        scheduleDays,
        sessionDurationMin,
        trainingSplit,
        goal,
        gymProfileId: plan.activeGymProfileId,
        focusMuscleTargets,
        deprioritizedMuscleGroupIds,
        focusExerciseIds,
      })
      setSelectedTemplateIds([])
      onCreated()
    } catch (err) {
      reportError(err, 'Could not generate program', { label: 'Retry', onClick: () => void createFromCurrentPlan() })
    } finally {
      setCreating(false)
    }
  }

  async function createStarter(slug: string) {
    if (creating) return
    setCreating(true)
    try {
      await createStarterProgram(slug, deloadMode, {
        focusMuscleTargets,
        deprioritizedMuscleGroupIds,
        focusExerciseIds,
      })
      setSelectedTemplateIds([])
      onCreated()
    } catch (err) {
      reportError(err, 'Could not create starter program', { label: 'Retry', onClick: () => void createStarter(slug) })
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 border-b border-ink/[0.07] pb-3">
      {/* One-tap starters first: they used to sit below every custom-generation setting, ~4 phone screens down. */}
      {starterPrograms.length > 0 && (
        <div className="rounded-lg border border-ink/10 bg-surface-2 px-3 py-2.5">
          <p className="text-sm font-semibold text-ink">Starter programs</p>
          <p className="mt-0.5 text-xs text-muted-deep">
            Begin with a fixed, editable plan. Each starter is copied to your program library and becomes your active program if none is running.
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {starterPrograms.map((starter) => (
              <div key={starter.slug} className="rounded-lg border border-ink/8 bg-base-deep px-3 py-2.5">
                <p className="text-sm font-semibold text-ink">{starter.name}</p>
                <p className="mt-0.5 text-xs text-muted-deep">
                  {starter.days.length} days · {starter.cycleCount} cycles · {starter.sessionDurationMin} minutes
                </p>
                <p className="mt-1 text-xs leading-5 text-muted-deep">{starter.description}</p>
                <Button
                  size="sm" className="mt-2"
                  type="button"
                  onClick={() => {
                    void createStarter(starter.slug)
                  }}
                  disabled={creating}
                  aria-label={`Use starter: ${starter.name}`}
                >
                  {creating ? 'Creating...' : 'Use starter'}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="eyebrow pt-1">Or build your own</p>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
        <Field label="New program">
          <input
            aria-label="New program name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field label="Cycles">
          <input
            type="number"
            inputMode="numeric"
            enterKeyHint="done"
            onKeyDown={dismissNumericKeyboardOnEnter}
            aria-label="New program cycles"
            min={1}
            max={52}
            value={cycleCount}
            onChange={(e) => setCycleCount(Number(e.target.value) || 1)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>
      </div>

      <Field
        label="Training split"
        hint={`${trainingSplitOption(trainingSplit).description} ${trainingSplitOption(trainingSplit).tradeoff}`}
      >
        <Segmented<TrainingSplit>
          value={trainingSplit}
          onChange={(v) => setTrainingSplit(v)}
          options={TRAINING_SPLIT_OPTIONS}
        />
      </Field>

      <Field label="Goal">
        <Segmented<Goal>
          value={goal}
          onChange={(v) => setGoal(v)}
          options={[
            { value: 'build_muscle', label: 'Muscle' },
            { value: 'strength', label: 'Strength' },
            { value: 'endurance', label: 'Endurance' },
            { value: 'general', label: 'General' },
          ]}
        />
      </Field>

      <ProgramEmphasisFields
        focusMuscleTargets={focusMuscleTargets}
        deprioritizedMuscleGroupIds={deprioritizedMuscleGroupIds}
        disabled={creating}
        onChange={({ focusMuscleTargets: nextFocus, deprioritizedMuscleGroupIds: nextDeprioritized }) => {
          setFocusMuscleTargets(nextFocus)
          setDeprioritizedMuscleGroupIds(nextDeprioritized)
        }}
      />
      <ProgramFocusExerciseFields
        value={focusExerciseIds}
        disabled={creating}
        description="This ordered list is copied into the program's generation intent; it does not change My plan."
        onChange={setFocusExerciseIds}
      />

      <Field
        label="Scheduled deload"
        hint="Reduce rep-based work by one set and 10% load during the first or last cycle. Timed activities are unchanged."
      >
        <select
          aria-label="Scheduled deload for new program"
          value={deloadMode}
          onChange={(e) => setDeloadMode(e.target.value as ProgramDeloadMode)}
          className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
        >
          <option value="none">None</option>
          <option value="first_cycle">First cycle</option>
          <option value="last_cycle">Last cycle</option>
        </select>
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Workouts per week">
          <input
            type="number"
            inputMode="numeric"
            enterKeyHint="done"
            onKeyDown={dismissNumericKeyboardOnEnter}
            aria-label="New program workouts per week"
            min={1}
            max={14}
            defaultValue={workoutsPerWeek}
            onBlur={(e) => setWorkoutsPerWeek(Number(e.target.value) || plan.workoutsPerWeek)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field
          label="Workout time budget (minutes)"
          hint="The generator uses this as a target; your actual workout time may vary."
        >
          <input
            type="number"
            inputMode="numeric"
            enterKeyHint="done"
            onKeyDown={dismissNumericKeyboardOnEnter}
            aria-label="New program workout time budget (minutes)"
            min={10}
            max={180}
            step={5}
            defaultValue={sessionDurationMin}
            onBlur={(e) => setSessionDurationMin(Number(e.target.value) || plan.sessionDurationMin)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>
      </div>

      <Field label="Training days" hint={`${scheduleDays.length} selected`}>
        <DayToggleGrid selectedDays={scheduleDays} onToggle={toggleScheduleDay} />
      </Field>
      {templates === undefined ? (
        <LoadingState
          label="Loading saved workouts"
          variant="skeleton"
          className="border-0 bg-transparent p-0"
        />
      ) : templateList.length === 0 ? (
        <EmptyState
          title="No saved workouts available"
          description="Create and save a workout before using it as a program day."
        />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {templateList.map(({ template, exerciseCount }) => {
            const available = exerciseCount > 0
            const checked = available && selectedSet.has(template.id)
            return (
              <label
                key={template.id}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
                  available ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'
                } ${
                  checked ? 'bg-focus ring-1 ring-accent/40' : 'bg-surface-2'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleTemplate(template.id)}
                  disabled={creating || !available}
                  className="h-4 w-4 accent-accent"
                />
                <span className="min-w-0 flex-1">
                  <span className="block wrap-break-word text-sm font-medium text-ink">{template.name}</span>
                  <span className="block text-xs text-muted-deep">
                    {available
                      ? `${exerciseCount} ${exerciseCount === 1 ? 'exercise' : 'exercises'}`
                      : 'Add at least one exercise before using this saved workout.'}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      )}
      <div className="rounded-lg border border-ink/10 bg-surface-2 px-3 py-2.5">
        <p className="text-sm font-semibold text-ink">Build from scratch</p>
        <p className="mt-0.5 text-xs text-muted-deep">
          Creates an empty program shell. Add blank days and exercises, then set each future prescription before starting it.
        </p>
        <Button
          size="sm" className="mt-2 self-start"
          type="button"
          onClick={() => {
            void createFromScratch()
          }}
          disabled={creating}
        >
          {creating ? 'Creating...' : 'Build from scratch'}
        </Button>
      </div>
      <div className="rounded-lg border border-accent/20 bg-focus px-3 py-2.5">
        <p className="text-sm font-semibold text-ink">Generate from current plan</p>
        <p className="mt-0.5 text-xs text-muted-deep">
          Builds {plan.workoutsPerWeek} generated day{plan.workoutsPerWeek === 1 ? '' : 's'} from your current split, recovery, and training history. You can edit each day before starting it.
        </p>
        <Button
          size="sm" className="mt-2 self-start"
          onClick={() => {
            void createFromCurrentPlan()
          }}
          disabled={creating}
        >
          {creating ? 'Generating...' : 'Generate from current plan'}
        </Button>
      </div>
      <Button
        size="sm" className="self-start"
        onClick={() => {
          void createFromTemplates()
        }}
        disabled={creating || selectedIdsInList.length === 0}
      >
        {creating ? 'Creating...' : `Create program${selectedIdsInList.length > 0 ? ` (${selectedIdsInList.length})` : ''}`}
      </Button>
    </div>
  )
}
