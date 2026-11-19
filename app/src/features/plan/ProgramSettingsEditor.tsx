import { useState } from 'react'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'
import { MAX_FOCUS_EXERCISES } from '../../db/db'
import {
PROGRAM_DEPRIORITIZED_LIMIT,
PROGRAM_FOCUS_POINT_LIMIT,
} from '../../lib/programEmphasis'
import { TRAINING_SPLIT_OPTIONS } from '../../lib/trainingSplits'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import { Button } from '../../ui'
import EmptyState from '../../ui/EmptyState'
import type { ProgramSettingsPatch } from '../../db/operations'
import type {
Goal,PlanMuscleFocus,
Program,TrainingSplit
} from '../../types'
import { DayToggleGrid,Field,Segmented } from './PlanFormControls'
import { MAX_VISIBLE_FOCUS_EXERCISES,listFocusExerciseOptions } from './planShared'

export function ProgramSettingsEditor({
  program,
  disabled,
  onSave,
  onClose,
}: {
  program: Program
  disabled: boolean
  onSave: (patch: ProgramSettingsPatch) => Promise<void>
  onClose: () => void
}) {
  const [cycleCount, setCycleCount] = useState(program.cycleCount)
  const [workoutsPerWeek, setWorkoutsPerWeek] = useState(program.workoutsPerWeek)
  const [sessionDurationMin, setSessionDurationMin] = useState(program.sessionDurationMin)
  const [scheduleDays, setScheduleDays] = useState<number[]>(program.scheduleDays)
  const [trainingSplit, setTrainingSplit] = useState<TrainingSplit>(program.trainingSplit)
  const [goal, setGoal] = useState<Goal>(program.goal)
  const [focusMuscleTargets, setFocusMuscleTargets] = useState<PlanMuscleFocus[]>(() =>
    (program.focusMuscleTargets ?? []).map((item) => ({ ...item })),
  )
  const [deprioritizedMuscleGroupIds, setDeprioritizedMuscleGroupIds] = useState<number[]>(() => [
    ...(program.deprioritizedMuscleGroupIds ?? []),
  ])
  const [focusExerciseIds, setFocusExerciseIds] = useState<string[]>(() => [
    ...(program.focusExerciseIds ?? []),
  ])

  function toggleScheduleDay(day: number) {
    if (scheduleDays.includes(day)) {
      if (scheduleDays.length <= 1) return
      setScheduleDays(scheduleDays.filter((value) => value !== day))
      return
    }
    setScheduleDays([...scheduleDays, day])
  }

  return (
    <section
      aria-label={`Program settings for ${program.name}`}
      className="mt-3 flex flex-col gap-3 rounded-lg border border-accent/20 bg-focus px-3 py-3"
    >
      <div>
        <p className="text-sm font-semibold text-ink">Program settings</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-deep">
          Change future cadence and goal defaults. Existing program days, workouts, and logged sets stay unchanged.
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Cycles">
          <input
            aria-label={`Program cycles for ${program.name}`}
            type="number"
            inputMode="numeric"
            enterKeyHint="done"
            onKeyDown={dismissNumericKeyboardOnEnter}
            min={1}
            max={52}
            value={cycleCount}
            onChange={(e) => setCycleCount(Number(e.target.value))}
            disabled={disabled}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-2 py-2 text-sm text-ink disabled:opacity-50"
          />
        </Field>
        <Field label="Workouts per week">
          <input
            aria-label={`Program workouts per week for ${program.name}`}
            type="number"
            inputMode="numeric"
            enterKeyHint="done"
            onKeyDown={dismissNumericKeyboardOnEnter}
            min={1}
            max={14}
            value={workoutsPerWeek}
            onChange={(e) => setWorkoutsPerWeek(Number(e.target.value))}
            disabled={disabled}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-2 py-2 text-sm text-ink disabled:opacity-50"
          />
        </Field>
        <Field
          label="Workout time budget (minutes)"
          hint="The generator uses this as a target; your actual workout time may vary."
        >
          <input
            aria-label={`Program workout time budget for ${program.name}`}
            type="number"
            inputMode="numeric"
            enterKeyHint="done"
            onKeyDown={dismissNumericKeyboardOnEnter}
            min={10}
            max={180}
            step={5}
            value={sessionDurationMin}
            onChange={(e) => setSessionDurationMin(Number(e.target.value))}
            disabled={disabled}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-2 py-2 text-sm text-ink disabled:opacity-50"
          />
        </Field>
      </div>
      <Field label="Training split">
        <Segmented<TrainingSplit>
          value={trainingSplit}
          onChange={setTrainingSplit}
          options={TRAINING_SPLIT_OPTIONS}
          disabled={disabled}
          ariaLabel={`Program ${program.name} training split`}
        />
      </Field>
      <Field label="Goal">
        <Segmented<Goal>
          value={goal}
          onChange={setGoal}
          options={[
            { value: 'build_muscle', label: 'Muscle' },
            { value: 'strength', label: 'Strength' },
            { value: 'endurance', label: 'Endurance' },
            { value: 'general', label: 'General' },
          ]}
          disabled={disabled}
          ariaLabel={`Program ${program.name} goal`}
        />
      </Field>
      <ProgramEmphasisFields
        focusMuscleTargets={focusMuscleTargets}
        deprioritizedMuscleGroupIds={deprioritizedMuscleGroupIds}
        disabled={disabled}
        description="Update this program&apos;s stored generation intent. Existing program days, workouts, logged sets, and My plan stay unchanged."
        onChange={({ focusMuscleTargets: nextFocus, deprioritizedMuscleGroupIds: nextDeprioritized }) => {
          setFocusMuscleTargets(nextFocus)
          setDeprioritizedMuscleGroupIds(nextDeprioritized)
        }}
      />
      <ProgramFocusExerciseFields
        value={focusExerciseIds}
        disabled={disabled}
        description="Update this program's stored focus-lift intent. Existing program days, workouts, logged sets, and My plan stay unchanged."
        onChange={setFocusExerciseIds}
      />
      <Field label="Training days" hint={`${scheduleDays.length} selected`}>
        <DayToggleGrid
          selectedDays={scheduleDays}
          onToggle={toggleScheduleDay}
          disabled={disabled}
          ariaLabelPrefix={`Program ${program.name} training day`}
          isDayDisabled={(_day, selected) => selected && scheduleDays.length <= 1}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          type="button"
          onClick={() => void onSave({
            cycleCount,
            workoutsPerWeek,
            scheduleDays,
            sessionDurationMin,
            trainingSplit,
            goal,
            focusMuscleTargets,
            deprioritizedMuscleGroupIds,
            focusExerciseIds,
          })}
          disabled={disabled}
        >
          {disabled ? 'Saving...' : 'Save settings'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          radius="lg"
          onClick={onClose}
          disabled={disabled}
        >
          Cancel
        </Button>
      </div>
    </section>
  )
}

export function ProgramEmphasisFields({
  focusMuscleTargets,
  deprioritizedMuscleGroupIds,
  disabled,
  description = 'Used when generating this program\'s starting block. It does not change My plan or existing logs.',
  onChange,
}: {
  focusMuscleTargets: PlanMuscleFocus[]
  deprioritizedMuscleGroupIds: number[]
  disabled: boolean
  description?: string
  onChange: (next: {
    focusMuscleTargets: PlanMuscleFocus[]
    deprioritizedMuscleGroupIds: number[]
  }) => void
}) {
  const focusPointsUsed = focusMuscleTargets.reduce((sum, item) => sum + item.points, 0)
  const focusPointsFor = (muscleGroupId: number) =>
    focusMuscleTargets.find((item) => item.muscleGroupId === muscleGroupId)?.points ?? 0

  function setFocusPoints(muscleGroupId: number, points: number) {
    const current = focusPointsFor(muscleGroupId)
    const remainingWithoutCurrent = PROGRAM_FOCUS_POINT_LIMIT - (focusPointsUsed - current)
    const safePoints = Math.max(0, Math.min(points, remainingWithoutCurrent))
    onChange({
      focusMuscleTargets: focusMuscleTargets
        .filter((item) => item.muscleGroupId !== muscleGroupId)
        .concat(safePoints > 0 ? [{ muscleGroupId, points: safePoints }] : [])
        .sort((a, b) => a.muscleGroupId - b.muscleGroupId),
      deprioritizedMuscleGroupIds: deprioritizedMuscleGroupIds.filter(
        (id) => id !== muscleGroupId,
      ),
    })
  }

  function toggleDeprioritized(muscleGroupId: number) {
    const selected = deprioritizedMuscleGroupIds.includes(muscleGroupId)
    if (selected) {
      onChange({
        focusMuscleTargets,
        deprioritizedMuscleGroupIds: deprioritizedMuscleGroupIds.filter((id) => id !== muscleGroupId),
      })
      return
    }
    if (
      deprioritizedMuscleGroupIds.length >= PROGRAM_DEPRIORITIZED_LIMIT ||
      focusPointsFor(muscleGroupId) > 0
    ) return
    onChange({
      focusMuscleTargets,
      deprioritizedMuscleGroupIds: [...deprioritizedMuscleGroupIds, muscleGroupId].sort((a, b) => a - b),
    })
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-ink/8 bg-surface-2 px-3 py-3">
      <div>
        <p className="text-sm font-semibold text-ink">Program muscle emphasis</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-deep">
          {description}
        </p>
      </div>
      <Field
        label="Focus muscles"
        hint={`${focusPointsUsed}/${PROGRAM_FOCUS_POINT_LIMIT} focus points used`}
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {MUSCLE_GROUPS.map((muscle) => {
            const points = focusPointsFor(muscle.id)
            const blocked = points === 0 && focusPointsUsed >= PROGRAM_FOCUS_POINT_LIMIT
            return (
              <div key={muscle.id} className="flex items-center justify-between rounded-lg bg-base-deep px-3 py-2">
                <span className="min-w-0 flex-1 wrap-break-word text-sm text-ink">{muscle.name}</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    radius="md"
                    className="pointer-coarse:min-w-11"
                    aria-label={`Remove program focus point from ${muscle.name}`}
                    onClick={() => setFocusPoints(muscle.id, points - 1)}
                    disabled={disabled || points === 0}
                  >
                    -
                  </Button>
                  <span className="w-4 text-center text-sm font-semibold text-ink">{points}</span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    radius="md"
                    className="pointer-coarse:min-w-11"
                    aria-label={`Add program focus point to ${muscle.name}`}
                    onClick={() => setFocusPoints(muscle.id, points + 1)}
                    disabled={disabled || blocked}
                  >
                    +
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </Field>
      <Field
        label="Deprioritized muscles"
        hint={`${deprioritizedMuscleGroupIds.length}/${PROGRAM_DEPRIORITIZED_LIMIT} selected`}
      >
        <div className="flex flex-wrap gap-1.5">
          {MUSCLE_GROUPS.map((muscle) => {
            const on = deprioritizedMuscleGroupIds.includes(muscle.id)
            const blocked =
              !on &&
              (deprioritizedMuscleGroupIds.length >= PROGRAM_DEPRIORITIZED_LIMIT ||
                focusPointsFor(muscle.id) > 0)
            return (
              <Button
                key={muscle.id}
                type="button"
                variant={on ? 'selected' : 'subtle'}
                size="xs"
                radius="lg"
                aria-pressed={on}
                onClick={() => toggleDeprioritized(muscle.id)}
                disabled={disabled || blocked}
              >
                {muscle.name}
              </Button>
            )
          })}
        </div>
      </Field>
    </div>
  )
}

export function ProgramFocusExerciseFields({
  value,
  disabled,
  description,
  onChange,
}: {
  value: string[]
  disabled: boolean
  description: string
  onChange: (next: string[]) => void
}) {
  const [query, setQuery] = useState('')
  const selectedIds = new Set(value)
  const normalizedQuery = query.trim().toLowerCase()
  const focusExerciseOptions = listFocusExerciseOptions()
  const visibleExercises = focusExerciseOptions
    .filter((exercise) => selectedIds.has(exercise.id) || normalizedQuery === '' || exercise.name.toLowerCase().includes(normalizedQuery))
    .sort((a, b) => {
      const selectedDifference = Number(selectedIds.has(b.id)) - Number(selectedIds.has(a.id))
      // Stable sort: unselected lifts keep listFocusExerciseOptions' staples-first order.
      return selectedDifference
    })
    .slice(0, MAX_VISIBLE_FOCUS_EXERCISES)

  function toggle(exerciseId: string) {
    if (selectedIds.has(exerciseId)) {
      onChange(value.filter((id) => id !== exerciseId))
      return
    }
    if (value.length >= MAX_FOCUS_EXERCISES) return
    onChange([...value, exerciseId])
  }

  return (
    <Field
      label="Program focus lifts"
      hint={`${value.length}/${MAX_FOCUS_EXERCISES} selected`}
    >
      <p className="text-xs leading-5 text-muted-deep">{description}</p>
      <input
        type="search"
        aria-label="Search program focus exercises"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search strength exercises"
        disabled={disabled}
        className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink disabled:opacity-50"
      />
      <div role="group" aria-label="Program focus exercise choices" className="mt-2 grid max-h-64 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
        {visibleExercises.map((exercise) => {
          const selected = selectedIds.has(exercise.id)
          return (
            /* Deliberate raw exception: selectable exercise cards own their border, padding, and row layout. */
            <button
              key={exercise.id}
              type="button"
              aria-pressed={selected}
              aria-label={`${selected ? 'Remove' : 'Select'} ${exercise.name} as program focus exercise`}
              disabled={disabled || (!selected && value.length >= MAX_FOCUS_EXERCISES)}
              onClick={() => toggle(exercise.id)}
              className={`flex min-w-0 items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs disabled:cursor-not-allowed disabled:opacity-40 ${
                selected ? 'border-accent bg-accent/10 text-ink' : 'border-ink/8 bg-base-deep text-muted'
              }`}
            >
              <span className="min-w-0 flex-1 wrap-break-word">{exercise.name}</span>
              <span className="shrink-0 text-eyebrow uppercase tracking-wide">
                {selected ? 'Selected' : 'Select'}
              </span>
            </button>
          )
        })}
      </div>
      {visibleExercises.length === 0 && (
        <EmptyState
          className="mt-2"
          title="No focus exercises match that search"
          description="Try a different search to choose a program focus lift."
        />
      )}
      {focusExerciseOptions.length > visibleExercises.length && normalizedQuery === '' && (
        <p className="mt-2 text-xs text-muted-deep">Search to find another lift.</p>
      )}
    </Field>
  )
}
