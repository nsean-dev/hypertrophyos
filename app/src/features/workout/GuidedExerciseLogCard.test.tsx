// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLiveQuery } from 'dexie-react-hooks'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'
import type { Exercise, ExerciseSet, PlanConfig, WorkoutExercise } from '../../types'
import GuidedExerciseLogCard from './GuidedExerciseLogCard'

const mocks = vi.hoisted(() => ({
  getExercise: vi.fn(),
  getExerciseFeedback: vi.fn(),
  deleteSet: vi.fn(),
  logSet: vi.fn(),
  reportError: vi.fn(),
  saveExerciseFeedback: vi.fn(),
  updateSet: vi.fn(),
  usePlanConfig: vi.fn(),
  usePreviousExercisePerformance: vi.fn(),
}))

vi.mock('react-router', () => ({
  Link: ({ to, children, ...props }: ComponentProps<'a'> & { to: string }) => (
    <a href={to} {...props}>{children}</a>
  ),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('../../db/db', () => ({
  db: {
    exerciseSets: {},
  },
}))

vi.mock('../../db/content', () => ({
  getExercise: mocks.getExercise,
}))

vi.mock('../../db/operations', () => ({
  deleteSet: mocks.deleteSet,
  getExerciseFeedback: mocks.getExerciseFeedback,
  logSet: mocks.logSet,
  saveExerciseFeedback: mocks.saveExerciseFeedback,
  updateSet: mocks.updateSet,
}))

vi.mock('../../ui/errors', () => ({
  reportError: mocks.reportError,
}))

vi.mock('../../ui/hooks', () => ({
  usePlanConfig: mocks.usePlanConfig,
  usePreviousExercisePerformance: mocks.usePreviousExercisePerformance,
}))

const exercise: Exercise = {
  id: 'incline-dumbbell-press',
  name: 'Incline Dumbbell Press',
  force: 'push',
  level: 'intermediate',
  mechanic: 'compound',
  equipment: 'dumbbell',
  category: 'strength',
  instructions: [],
  images: [],
  muscles: [],
  isCustom: false,
  source: 'test',
}

const plan: PlanConfig = {
  id: 'singleton',
  workoutsPerWeek: 3,
  scheduleDays: [1, 3, 5],
  sessionDurationMin: 45,
  experience: 'intermediate',
  trainingSplit: 'full_body',
  goal: 'build_muscle',
  fitnessDiscipline: 'general_fitness',
  exerciseVariability: 'balanced',
  focusExercisesEnabled: true,
  warmupSetsEnabled: true,
  circuitsSupersetsEnabled: false,
  timedIntervalsEnabled: false,
  cardioEnabled: false,
  stretchingEnabled: false,
  activeGymProfileId: null,
  equipment: [],
  bodyweightOnly: false,
  focusMuscleTargets: [],
  deprioritizedMuscleGroupIds: [],
  limitationTags: [],
  limitationNotes: null,
  loadingIncrementKg: 2.5,
  availableWeightsKg: [],
  dumbbellWeightsKg: [],
  kettlebellWeightsKg: [],
  cableWeightsKg: [],
  machineWeightsKg: [],
  bandResistanceKg: [],
  barWeightKg: 20,
  availablePlatesKg: [],
}

const workoutExercise: WorkoutExercise = {
  id: 'we-1',
  workoutId: 'workout-1',
  exerciseId: exercise.id,
  orderIndex: 0,
  isFocus: true,
  supersetGroup: 2,
  targetSets: 3,
  targetReps: 8,
  targetWeightKg: 80,
  restSeconds: 90,
  progressionAction: 'increase_weight',
  progressionReasons: ['Complete all prescribed reps.', 'Add 2.5 kg next session.'],
  selectionReasons: ['Primary mover for Chest.', 'Matches the current training split.'],
}

function makeSet(overrides: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: 'set-1',
    workoutExerciseId: workoutExercise.id,
    setIndex: 0,
    reps: 8,
    weightKg: 80,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    rir: null,
    hitFailure: false,
    loggedAt: 1,
    ...overrides,
  }
}

type CardProps = ComponentProps<typeof GuidedExerciseLogCard>

let setRows: ExerciseSet[] = []

const defaultCardProps: CardProps = {
  we: workoutExercise,
  units: 'kg',
  onSetLogged: vi.fn(),
  onPrevious: vi.fn(),
  onNext: vi.fn(),
  isFirst: false,
  isLast: false,
}

function renderCard(overrides: Partial<CardProps> = {}) {
  return render(<GuidedExerciseLogCard {...defaultCardProps} {...overrides} />)
}

describe('GuidedExerciseLogCard', () => {
  beforeEach(() => {
    setRows = []
    mocks.deleteSet.mockReset().mockResolvedValue(undefined)
    mocks.getExercise.mockReset().mockReturnValue(exercise)
    mocks.getExerciseFeedback.mockReset()
    mocks.logSet.mockReset().mockResolvedValue('set-logged')
    mocks.reportError.mockReset()
    mocks.saveExerciseFeedback.mockReset().mockResolvedValue(undefined)
    mocks.updateSet.mockReset().mockResolvedValue(undefined)
    mocks.usePlanConfig.mockReset().mockReturnValue(plan)
    mocks.usePreviousExercisePerformance.mockReset().mockReturnValue(undefined)
    vi.mocked(useLiveQuery).mockReset().mockImplementation(() => setRows)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('renders the exercise title, progression recommendation, and previous sets', () => {
    setRows = [
      makeSet({
        id: 'previous-working-set',
        reps: 7,
        weightKg: 77.5,
        rir: 2,
      }),
    ]

    renderCard()

    expect(screen.getByRole('link', { name: exercise.name })).toHaveAttribute(
      'href',
      `/library/${exercise.id}`,
    )
    expect(screen.getByText('Increase load')).toBeVisible()
    expect(screen.getByText('Complete all prescribed reps. Add 2.5 kg next session.')).toBeVisible()

    const previousSets = screen.getByRole('heading', { name: 'Previous sets' }).parentElement?.parentElement
    expect(previousSets).not.toBeNull()
    expect(previousSets).toHaveTextContent('7')
    expect(previousSets).toHaveTextContent('77.5 kg')
    expect(previousSets).toHaveTextContent('2')
  })

  it('labels the set logging action with the exercise name', () => {
    renderCard()

    expect(screen.getByRole('button', { name: 'Log set for Incline Dumbbell Press' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Copy last set for Incline Dumbbell Press' })).toBeVisible()
  })

  it('names quick-log presets and entry fields with their exercise', () => {
    renderCard()

    expect(screen.getByRole('button', { name: 'Fill target reps and weight for Incline Dumbbell Press' }))
      .toHaveTextContent('Target: 8 reps')
    expect(screen.getByRole('button', { name: 'Fill target reps for Incline Dumbbell Press without weight' }))
      .toHaveTextContent('8 reps (no weight)')
    expect(screen.getByRole('button', { name: 'Fill 5 reps for Incline Dumbbell Press' })).toHaveTextContent('5 reps')
    expect(screen.getByRole('button', { name: 'Fill 10 reps for Incline Dumbbell Press' })).toHaveTextContent('10 reps')
    expect(screen.getByRole('textbox', { name: 'Reps for new Incline Dumbbell Press set' })).toBeVisible()
    expect(screen.getByRole('spinbutton', { name: 'Partial reps for new Incline Dumbbell Press set' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Weight for new Incline Dumbbell Press set in kilograms' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Multiplier for new Incline Dumbbell Press set' })).toBeVisible()
    expect(screen.getByRole('spinbutton', { name: 'RIR for new Incline Dumbbell Press set' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Note for new Incline Dumbbell Press set' })).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Set type for new Incline Dumbbell Press set' })).toBeVisible()
  })

  it('allows a long exercise title to wrap in the guided workout header', () => {
    const longName = 'Single-Arm Chest-Supported Neutral-Grip Dumbbell Row'
    mocks.getExercise.mockReturnValue({ ...exercise, name: longName })

    renderCard()

    const title = screen.getByRole('link', { name: longName })
    expect(title).toHaveClass('min-w-0', 'flex-1', 'wrap-break-word')
    expect(title).not.toHaveClass('truncate')
    expect(screen.getByText('0 sets').parentElement).toHaveClass('shrink-0')
  })

  it('shows why the generator selected the exercise', async () => {
    const user = userEvent.setup()
    renderCard()

    await user.click(screen.getByText('Why this exercise?', { exact: true }))

    expect(screen.getByText('Primary mover for Chest.')).toBeVisible()
    expect(screen.getByText('Matches the current training split.')).toBeVisible()
  })

  it('logs the selected side for a unilateral custom strength exercise', async () => {
    const customExercise = {
      ...exercise,
      id: 'custom-unilateral-press',
      isCustom: true,
      laterality: 'unilateral' as const,
    }
    mocks.getExercise.mockReturnValue(customExercise)
    const user = userEvent.setup()

    renderCard({ we: { ...workoutExercise, exerciseId: customExercise.id } })
    await user.selectOptions(screen.getByRole('combobox', { name: 'Side for new Incline Dumbbell Press set' }), 'left')
    const reps = screen.getByPlaceholderText('8')
    const weight = screen.getByPlaceholderText('80')
    await user.clear(reps)
    await user.type(reps, '9')
    await user.clear(weight)
    await user.type(weight, '82.5')
    await user.click(screen.getByRole('button', { name: 'Log set for Incline Dumbbell Press' }))

    await waitFor(() => expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, expect.objectContaining({
      reps: 9,
      weightKg: 82.5,
      side: 'left',
    })))
  })

  it('hides completed warm-up rows without hiding working rows', async () => {
    setRows = [
      makeSet({ id: 'warmup-set', setIndex: 0, reps: 6, weightKg: 40, isWarmup: true }),
      makeSet({ id: 'working-set', setIndex: 1, reps: 12, weightKg: 82.5 }),
    ]
    const user = userEvent.setup()

    renderCard()

    expect(screen.getByText('6', { exact: true })).toBeVisible()
    expect(screen.getByText('12', { exact: true })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Hide warm-ups' }))

    expect(screen.queryByText('6', { exact: true })).not.toBeInTheDocument()
    expect(screen.getByText('12', { exact: true })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Show warm-ups' })).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'Show warm-ups' }))
    expect(screen.getByText('6', { exact: true })).toBeVisible()
  })

  it('shows the hidden-row empty state when warm-ups are the only previous rows', async () => {
    setRows = [makeSet({ id: 'warmup-only', isWarmup: true })]
    const user = userEvent.setup()

    renderCard()

    expect(screen.getByRole('button', { name: 'Copy last set for Incline Dumbbell Press' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Hide warm-ups' }))

    expect(screen.getByText('Warm-up rows hidden')).toBeVisible()
    expect(screen.getByText('Warm-up rows are hidden.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Edit set 1 for Incline Dumbbell Press' })).not.toBeInTheDocument()
  })

  it('edits and deletes a guided logged set through source operations', async () => {
    setRows = [
      makeSet({
        id: 'guided-set',
        partialReps: 1,
        weightKg: 100,
        multiplier: 1.5,
        rir: 2,
        note: 'old cue',
      }),
    ]
    const user = userEvent.setup()

    renderCard({ units: 'lb' })

    await user.click(screen.getByRole('button', { name: 'Edit set 1 for Incline Dumbbell Press' }))
    expect(screen.getByRole('button', { name: 'Cancel editing set 1 for Incline Dumbbell Press' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Save set 1 for Incline Dumbbell Press' })).toBeVisible()
    const repsInput = screen.getByRole('spinbutton', { name: 'Reps for Incline Dumbbell Press set 1' })
    const partialRepsInput = screen.getByRole('spinbutton', { name: 'Partial reps for Incline Dumbbell Press set 1' })
    const weightInput = screen.getByRole('spinbutton', { name: 'Weight for Incline Dumbbell Press set 1 in pounds' })
    const rirInput = screen.getByRole('spinbutton', { name: 'RIR for Incline Dumbbell Press set 1' })
    const setTypeInput = screen.getByRole('combobox', { name: 'Set type for Incline Dumbbell Press set 1' })
    const noteInput = screen.getByRole('textbox', { name: 'Note for Incline Dumbbell Press set 1' })
    expect(repsInput).toHaveValue(8)
    expect(weightInput).toHaveValue(220.46)
    expect(screen.getByRole('spinbutton', { name: 'Multiplier for Incline Dumbbell Press set 1' })).toHaveValue(1.5)

    await user.clear(repsInput)
    await user.type(repsInput, '10')
    await user.clear(partialRepsInput)
    await user.type(partialRepsInput, '3')
    await user.clear(weightInput)
    await user.type(weightInput, '220.5')
    await user.clear(rirInput)
    await user.type(rirInput, '1')
    await user.clear(noteInput)
    await user.type(noteInput, 'new cue')
    await user.selectOptions(setTypeInput, 'backoff')
    await user.click(screen.getByRole('checkbox', { name: 'Failure for Incline Dumbbell Press set 1' }))
    await user.click(screen.getByRole('button', { name: 'Save set 1 for Incline Dumbbell Press' }))

    await waitFor(() => expect(mocks.updateSet).toHaveBeenCalledOnce())
    expect(mocks.updateSet).toHaveBeenCalledWith('guided-set', expect.objectContaining({
      reps: 10,
      partialReps: 3,
      multiplier: 1.5,
      rir: 1,
      setType: 'backoff',
      hitFailure: true,
      note: 'new cue',
    }))
    const patch = mocks.updateSet.mock.calls[0]?.[1]
    expect(patch.weightKg).toBeCloseTo(220.5 * 0.45359237, 8)

    await user.click(screen.getByRole('button', { name: 'Delete set 1 for Incline Dumbbell Press' }))
    expect(screen.getByRole('button', { name: 'Keep set 1 for Incline Dumbbell Press' })).toBeVisible()
    expect(screen.getByText(/Delete this logged set\?/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Confirm delete set 1 for Incline Dumbbell Press' }))
    await waitFor(() => expect(mocks.deleteSet).toHaveBeenCalledWith('guided-set'))
  })

  it('shows the latest completed same-exercise performance before quick logging', () => {
    mocks.usePreviousExercisePerformance.mockReturnValue({
      workoutId: 'previous-workout',
      workoutName: 'Previous Pull',
      date: Date.UTC(2026, 6, 20),
      sets: [makeSet({ id: 'previous-set', workoutExerciseId: 'previous-we', reps: 9, weightKg: 77.5, rir: 2 })],
    })

    renderCard()

    const previous = screen.getByRole('region', { name: 'Previous workout performance' })
    expect(previous).toHaveTextContent('Previous Pull')
    expect(previous).toHaveTextContent('9')
    expect(previous).toHaveTextContent('77.5 kg')
    expect(previous).toHaveTextContent('2')
  })

  it('quick logs the clicked reps and optional target weight, not stale input state', async () => {
    vi.useFakeTimers()
    renderCard()

    fireEvent.change(screen.getByPlaceholderText('8'), { target: { value: '3' } })
    fireEvent.change(screen.getByPlaceholderText('80'), { target: { value: '25' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Note for new Incline Dumbbell Press set' }), { target: { value: 'quick cue' } })
    fireEvent.click(screen.getByRole('button', { name: 'Fill target reps and weight for Incline Dumbbell Press' }))

    expect(mocks.logSet).not.toHaveBeenCalled()
    await act(async () => {
      vi.advanceTimersByTime(100)
      await Promise.resolve()
    })

    expect(mocks.logSet).toHaveBeenNthCalledWith(1, workoutExercise.id, {
      reps: 8,
      weightKg: 80,
      isWarmup: false,
      multiplier: 1,
      rir: null,
      hitFailure: false,
      note: 'quick cue',
    })

    fireEvent.click(screen.getByRole('button', { name: 'Fill target reps for Incline Dumbbell Press without weight' }))
    await act(async () => {
      vi.advanceTimersByTime(100)
      await Promise.resolve()
    })

    expect(mocks.logSet).toHaveBeenNthCalledWith(2, workoutExercise.id, {
      reps: 8,
      weightKg: null,
      isWarmup: false,
      multiplier: 1,
      rir: null,
      hitFailure: false,
      note: null,
    })
  })

  it('uses fallback reps and no weight for quick logging without a prescription', async () => {
    vi.useFakeTimers()
    renderCard({
      we: {
        ...workoutExercise,
        targetSets: null,
        targetReps: null,
        targetWeightKg: null,
      },
    })

    expect(screen.getByRole('button', { name: 'Fill target reps and weight for Incline Dumbbell Press' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Fill target reps for Incline Dumbbell Press without weight' })).toBeVisible()
    expect(screen.getByPlaceholderText('reps')).toBeVisible()
    expect(screen.getByPlaceholderText('kg')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Fill target reps and weight for Incline Dumbbell Press' }))
    await act(async () => {
      vi.advanceTimersByTime(100)
      await Promise.resolve()
    })

    expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
      reps: 8,
      weightKg: null,
      isWarmup: false,
      multiplier: 1,
      rir: null,
      hitFailure: false,
      note: null,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Fill target reps for Incline Dumbbell Press without weight' }))
    await act(async () => {
      vi.advanceTimersByTime(100)
      await Promise.resolve()
    })

    expect(mocks.logSet).toHaveBeenNthCalledWith(2, workoutExercise.id, {
      reps: 8,
      weightKg: null,
      isWarmup: false,
      multiplier: 1,
      rir: null,
      hitFailure: false,
      note: null,
    })
  })

  it('keeps the rep prescription while leaving quick-log load blank without a target weight', async () => {
    vi.useFakeTimers()
    renderCard({ we: { ...workoutExercise, targetWeightKg: null } })

    expect(screen.getByText(/3 x 8/)).toBeVisible()
    expect(screen.queryByText(/3 x 8.*@/)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Fill target reps and weight for Incline Dumbbell Press' }))
    await act(async () => {
      vi.advanceTimersByTime(100)
      await Promise.resolve()
    })

    expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
      reps: 8,
      weightKg: null,
      isWarmup: false,
      multiplier: 1,
      rir: null,
      hitFailure: false,
      note: null,
    })
  })

  it('parses a working set, converts display weight to kg, and forwards effort fields', async () => {
    const onSetLogged = vi.fn()
    setRows = [
      makeSet({
        id: 'previous-set',
        weightKg: 100,
        rir: 2,
        hitFailure: true,
      }),
    ]
    const user = userEvent.setup()
    renderCard({ units: 'lb', onSetLogged })

    const [repsInput, weightInput] = screen.getAllByRole('textbox')
    await user.click(screen.getByRole('button', { name: 'Copy last set for Incline Dumbbell Press' }))
    expect(repsInput).toHaveValue('8')
    expect(weightInput).toHaveValue('220.5')

    await user.clear(repsInput)
    await user.type(repsInput, '10')
    await user.clear(weightInput)
    await user.type(weightInput, '220.5')
    await user.click(screen.getByRole('button', { name: 'Log set for Incline Dumbbell Press' }))

    await waitFor(() => expect(mocks.logSet).toHaveBeenCalledOnce())
    const loggedData = mocks.logSet.mock.calls[0]?.[1]
    expect(loggedData).toMatchObject({
      reps: 10,
      isWarmup: false,
      multiplier: 1,
      rir: 2,
      hitFailure: true,
      note: null,
    })
    expect(loggedData.weightKg).toBeCloseTo(220.5 * 0.45359237, 8)
    expect(onSetLogged).toHaveBeenCalledWith(workoutExercise.restSeconds)
  })

  it('clears null optional fields when Copy Last uses an incomplete working row', async () => {
    setRows = [
      makeSet({
        id: 'incomplete-working-set',
        reps: null,
        partialReps: 2,
        weightKg: null,
        note: null,
        multiplier: 1.5,
        rir: null,
        hitFailure: false,
      }),
    ]
    const user = userEvent.setup()
    renderCard()

    const reps = screen.getByPlaceholderText('8')
    const partialReps = screen.getByRole('spinbutton', { name: 'Partial reps for new Incline Dumbbell Press set' })
    const weight = screen.getByPlaceholderText('80')
    const note = screen.getByRole('textbox', { name: 'Note for new Incline Dumbbell Press set' })
    const multiplier = screen.getByRole('textbox', { name: 'Multiplier for new Incline Dumbbell Press set' })
    const rir = screen.getByRole('spinbutton', { name: 'RIR for new Incline Dumbbell Press set' })

    await user.type(reps, '12')
    await user.type(partialReps, '4')
    await user.type(weight, '100')
    await user.type(note, 'stale cue')
    await user.type(multiplier, '2')
    await user.type(rir, '3')
    await user.click(screen.getByRole('button', { name: 'Copy last set for Incline Dumbbell Press' }))

    expect(reps).toHaveValue('')
    expect(partialReps).toHaveValue(2)
    expect(weight).toHaveValue('')
    expect(note).toHaveValue('')
    expect(multiplier).toHaveValue('1.5')
    expect(rir).toHaveValue(null)
    expect(screen.getByTitle('failure / no more reps')).not.toBeChecked()
  })

  it.each([
    { label: 'a saved side', side: 'left' as const, expected: 'left' },
    { label: 'a missing side', side: null, expected: '' },
  ])('copies $label for a unilateral working row', async ({ side, expected }) => {
    const customExercise = {
      ...exercise,
      id: 'custom-unilateral-copy',
      isCustom: true,
      laterality: 'unilateral' as const,
    }
    mocks.getExercise.mockReturnValue(customExercise)
    setRows = [makeSet({ id: `copy-${expected || 'missing'}`, side })]
    const user = userEvent.setup()

    renderCard({ we: { ...workoutExercise, exerciseId: customExercise.id } })
    await user.click(screen.getByRole('button', { name: 'Copy last set for Incline Dumbbell Press' }))

    expect(screen.getByRole('combobox', { name: 'Side for new Incline Dumbbell Press set' })).toHaveValue(expected)
  })

  it('auto-advances after the final prescribed working set', async () => {
    setRows = [
      makeSet({ id: 'working-set-1', setIndex: 0 }),
      makeSet({ id: 'working-set-2', setIndex: 1 }),
    ]
    const onNext = vi.fn()
    const user = userEvent.setup()
    renderCard({ onNext, isLast: false })

    await user.click(screen.getByRole('button', { name: 'Log set for Incline Dumbbell Press' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledOnce()
      expect(onNext).toHaveBeenCalledOnce()
    })
  })

  it('does not auto-advance a final set when the current exercise is last', async () => {
    setRows = [
      makeSet({ id: 'working-set-1', setIndex: 0 }),
      makeSet({ id: 'working-set-2', setIndex: 1 }),
    ]
    const onNext = vi.fn()
    const user = userEvent.setup()
    renderCard({ onNext, isLast: true })

    await user.click(screen.getByRole('button', { name: 'Log set for Incline Dumbbell Press' }))

    await waitFor(() => expect(mocks.logSet).toHaveBeenCalledOnce())
    expect(onNext).not.toHaveBeenCalled()
  })

  it('forwards manual warm-up and effort fields without starting rest', async () => {
    const onSetLogged = vi.fn()
    setRows = [makeSet({ id: 'previous-set', rir: 2, hitFailure: true })]
    const user = userEvent.setup()
    renderCard({ onSetLogged })

    await user.click(screen.getByRole('button', { name: 'Copy last set for Incline Dumbbell Press' }))
    await user.click(screen.getByTitle('warm-up set'))
    await user.click(screen.getByRole('button', { name: 'Log set for Incline Dumbbell Press' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
        reps: 8,
        weightKg: 80,
        isWarmup: true,
        multiplier: 1,
        rir: null,
        hitFailure: true,
        note: null,
      })
    })
    expect(onSetLogged).not.toHaveBeenCalled()
  })

  it('uses a target RIR as the guided working-set default and allows an override', async () => {
    const user = userEvent.setup()
    renderCard({ we: { ...workoutExercise, targetRir: 2, minReps: 6, maxReps: 10 } })

    const rirInput = screen.getByRole('spinbutton', { name: 'RIR for new Incline Dumbbell Press set' })
    expect(rirInput).toHaveValue(2)
    expect(screen.getByText(/3 x 8 · 6–10 reps @ 80 kg · RIR 2/)).toBeVisible()

    await user.clear(rirInput)
    await user.type(rirInput, '3')
    await user.click(screen.getByRole('button', { name: 'Log set for Incline Dumbbell Press' }))

    // Blank reps and weight log the prescription shown in the fields (8 @ 80 kg).
    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
        reps: 8,
        weightKg: 80,
        isWarmup: false,
        multiplier: 1,
        rir: 3,
        hitFailure: false,
        note: null,
      })
    })
  })

  it('shows the saved progression mode beside the guided prescription', () => {
    renderCard({ we: { ...workoutExercise, progressionMode: 'reps_first', tempoNotes: '3-1-1', setType: 'amrap' } })

    expect(screen.getByText(/3 x 8 @ 80 kg · Reps first · AMRAP sets · Tempo: 3-1-1/)).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Set type for new Incline Dumbbell Press set' })).toHaveValue('amrap')
  })

  it('logs optional partial reps separately from full reps', async () => {
    const user = userEvent.setup()
    renderCard()

    await user.type(screen.getByRole('spinbutton', { name: 'Partial reps for new Incline Dumbbell Press set' }), '2')
    await user.click(screen.getByRole('button', { name: 'Log set for Incline Dumbbell Press' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
        reps: 8,
        weightKg: 80,
        isWarmup: false,
        multiplier: 1,
        partialReps: 2,
        rir: null,
        hitFailure: false,
        note: null,
      })
    })
  })

  it('quick logs a selected AMRAP working set type', async () => {
    vi.useFakeTimers()
    renderCard()

    fireEvent.change(screen.getByRole('combobox', { name: 'Set type for new Incline Dumbbell Press set' }), { target: { value: 'amrap' } })
    fireEvent.click(screen.getByRole('button', { name: 'Fill 10 reps for Incline Dumbbell Press' }))

    await act(async () => {
      vi.advanceTimersByTime(100)
      await Promise.resolve()
    })

    expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, expect.objectContaining({
      isWarmup: false,
      setType: 'amrap',
    }))
  })

  it('refuses negative manual reps and weight instead of logging them or the target', async () => {
    const user = userEvent.setup()
    renderCard()

    const [repsInput, weightInput] = screen.getAllByRole('textbox')
    await user.type(repsInput, '-2')
    await user.type(weightInput, '-5')
    await user.click(screen.getByRole('button', { name: 'Log set for Incline Dumbbell Press' }))

    expect(mocks.logSet).not.toHaveBeenCalled()
    expect(mocks.reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Reps and weight must be zero or more.' }),
      'Could not log set',
    )
  })

  it('refuses a manual set that is still empty when there is no prescription', async () => {
    const user = userEvent.setup()
    renderCard({ we: { ...workoutExercise, targetReps: null, targetWeightKg: null } })

    await user.click(screen.getByRole('button', { name: 'Log set for Incline Dumbbell Press' }))

    expect(mocks.logSet).not.toHaveBeenCalled()
    expect(mocks.reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Enter reps or weight before logging this set.' }),
      'Could not log set',
    )
  })

  it('carries and trims guided set notes, then exposes the shared feedback control', async () => {
    setRows = [makeSet({ id: 'previous-set', note: 'Previous cue' })]
    const user = userEvent.setup()
    renderCard()

    const noteInput = screen.getByRole('textbox', { name: 'Note for new Incline Dumbbell Press set' })
    await user.click(screen.getByRole('button', { name: 'Copy last set for Incline Dumbbell Press' }))
    expect(noteInput).toHaveValue('Previous cue')

    await user.clear(noteInput)
    await user.type(noteInput, '  Brace hard  ')
    await user.click(screen.getByRole('button', { name: 'Log set for Incline Dumbbell Press' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
        reps: 8,
        weightKg: 80,
        isWarmup: false,
        multiplier: 1,
        rir: null,
        hitFailure: false,
        note: 'Brace hard',
      })
    })
    expect(noteInput).toHaveValue('')

    await user.click(screen.getByRole('button', { name: '5 of 5 for Incline Dumbbell Press' }))
    await waitFor(() => {
      expect(mocks.saveExerciseFeedback).toHaveBeenCalledWith(exercise.id, { rating: 5 })
    })
  })

  it('logs quick warm-up suggestions as warm-ups without starting rest', async () => {
    const onSetLogged = vi.fn()
    const user = userEvent.setup()
    renderCard({ onSetLogged })

    const warmupButton = screen.getByRole('button', {
      name: 'Log warm-up for Incline Dumbbell Press: 5 reps at 40 kg',
    })
    expect(warmupButton).toHaveTextContent('5 @ 40 kg')
    await user.click(warmupButton)

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
        reps: 5,
        weightKg: 40,
        isWarmup: true,
        multiplier: 1,
        rir: null,
        hitFailure: false,
      })
    })
    expect(onSetLogged).not.toHaveBeenCalled()
  })

  it('uses the persisted generated warm-up plan in guided mode', async () => {
    const onSetLogged = vi.fn()
    const prescribed = {
      ...workoutExercise,
      warmupSets: [{ reps: 4, weightKg: 37.5 }],
    }
    const user = userEvent.setup()
    renderCard({ we: prescribed, onSetLogged })

    expect(screen.getByText('Warm-up plan:')).toBeVisible()
    await user.click(screen.getByRole('button', {
      name: 'Log warm-up for Incline Dumbbell Press: 4 reps at 37.5 kg',
    }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(prescribed.id, {
        reps: 4,
        weightKg: 37.5,
        isWarmup: true,
        multiplier: 1,
        rir: null,
        hitFailure: false,
      })
    })
    expect(onSetLogged).not.toHaveBeenCalled()
  })

  it('keeps unperformed authored warm-up ramps available after logging an earlier ramp', async () => {
    const prescribed = {
      ...workoutExercise,
      warmupSets: [
        { reps: 4, weightKg: 37.5 },
        { reps: 2, weightKg: null },
      ],
    }
    setRows = [makeSet({ id: 'first-ramp', reps: 4, weightKg: 37.5, isWarmup: true })]
    const user = userEvent.setup()
    renderCard({ we: prescribed })

    expect(screen.queryByRole('button', {
      name: 'Log warm-up for Incline Dumbbell Press: 4 reps at 37.5 kg',
    })).not.toBeInTheDocument()
    const remainingRamp = screen.getByRole('button', {
      name: 'Log warm-up for Incline Dumbbell Press: 2 reps at bodyweight',
    })
    expect(remainingRamp).toBeEnabled()
    await user.click(remainingRamp)

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(prescribed.id, {
        reps: 2,
        weightKg: null,
        isWarmup: true,
        multiplier: 1,
        rir: null,
        hitFailure: false,
      })
    })
  })

  it('guards a warm-up ramp against rapid duplicate taps', async () => {
    const prescribed = {
      ...workoutExercise,
      warmupSets: [{ reps: 4, weightKg: 37.5 }],
    }
    let finishSave!: (setId: string) => void
    mocks.logSet.mockReturnValue(new Promise<string>(resolve => { finishSave = resolve }))
    renderCard({ we: prescribed })

    const ramp = screen.getByRole('button', {
      name: 'Log warm-up for Incline Dumbbell Press: 4 reps at 37.5 kg',
    })
    fireEvent.click(ramp)
    expect(ramp).toBeDisabled()
    fireEvent.click(ramp)
    expect(mocks.logSet).toHaveBeenCalledOnce()

    await act(async () => { finishSave('warmup-set') })
  })

  it('calls navigation callbacks and disables the current first or last action', async () => {
    const onPrevious = vi.fn()
    const onNext = vi.fn()
    const view = renderCard({ onPrevious, onNext, isFirst: true, isLast: false })

    const previousButton = screen.getByRole('button', { name: '← Previous exercise' })
    const nextButton = screen.getByRole('button', { name: 'Next exercise →' })
    expect(previousButton).toBeDisabled()
    expect(nextButton).toBeEnabled()

    const user = userEvent.setup()
    await user.click(nextButton)
    expect(onNext).toHaveBeenCalledOnce()
    expect(onPrevious).not.toHaveBeenCalled()

    view.rerender(
      <GuidedExerciseLogCard
        {...defaultCardProps}
        onPrevious={onPrevious}
        onNext={onNext}
        isFirst={false}
        isLast={true}
      />,
    )

    expect(screen.getByRole('button', { name: '← Previous exercise' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Next exercise →' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '← Previous exercise' }))
    expect(onPrevious).toHaveBeenCalledOnce()
  })

  it('re-reads the source set history when returning to a prior guided exercise', () => {
    setRows = [
      makeSet({ id: 'prior-working-set', reps: 10, weightKg: 82.5, note: 'keep this cue' }),
      makeSet({ id: 'prior-warmup-set', isWarmup: true, reps: 5, weightKg: 40 }),
    ]

    const view = renderCard()
    const previousSets = screen.getByRole('heading', { name: 'Previous sets' }).parentElement?.parentElement
    expect(previousSets).toHaveTextContent('82.5 kg')
    expect(screen.getByText('10')).toBeVisible()

    view.unmount()
    renderCard()

    expect(screen.getByRole('heading', { name: 'Previous sets' }).parentElement?.parentElement)
      .toHaveTextContent('82.5 kg')
    expect(screen.getByText('10')).toBeVisible()
  })
})

/*
 * Followed up from task 487, which fixed the same SHAPE of defect on the prescription form's weight
 * input. This one is NOT the same bug and did not get the same fix reflexively:
 *
 * - the prescription field is kilograms unconditionally, so its accessible name says "kilograms";
 * - this field follows the lifter's chosen units, so its accessible name has to follow them too -
 *   a screen-reader user here cannot even fall back on assuming which unit is meant.
 *
 * The conversion itself was checked in both directions and is correct, so nothing was changed
 * there. It is pinned below because a delta computed in the wrong space was a live bug in
 * `BodyCompositionWidget` on the same day, and this is the round trip that has to hold.
 */
describe('GuidedExerciseLogCard - the weight unit is in the accessible name', () => {
  it('names the unit the lifter is actually working in', () => {
    renderCard({ units: 'lb' })

    expect(screen.getByRole('button', { name: 'Edit set 1 for Incline Dumbbell Press' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Edit set 1 for Incline Dumbbell Press' }))

    // Follows the setting rather than stating a fixed unit, because this value is displayed in
    // whichever units the lifter chose.
    expect(screen.getByRole('spinbutton', { name: 'Weight for Incline Dumbbell Press set 1 in pounds' })).toBeVisible()
    expect(screen.queryByRole('spinbutton', { name: 'Weight for Incline Dumbbell Press set 1' })).toBeNull()
  })

  it('names kilograms when that is what is being shown', () => {
    renderCard({ units: 'kg' })

    fireEvent.click(screen.getByRole('button', { name: 'Edit set 1 for Incline Dumbbell Press' }))

    expect(screen.getByRole('spinbutton', { name: 'Weight for Incline Dumbbell Press set 1 in kilograms' })).toBeVisible()
  })
})

/*
 * The happy paths of editing and deleting a logged set are covered above. Their FAILURE paths are
 * not, and both `saveEditing` and `deleteLoggedSet` return before closing their form on error -
 * which is the behaviour that matters. A lifter mid-session who retypes a corrected set and hits a
 * write failure must not lose the correction along with the write.
 */
describe('GuidedExerciseLogCard when a set edit fails', () => {
  beforeEach(() => {
    setRows = [makeSet({ id: 'guided-set', weightKg: 100 })]
  })

  it('keeps the edit open with the corrected values when the save fails', async () => {
    mocks.updateSet.mockRejectedValue(new Error('Set write failed'))
    const user = userEvent.setup()
    renderCard()

    await user.click(screen.getByRole('button', { name: 'Edit set 1 for Incline Dumbbell Press' }))
    const reps = screen.getByRole('spinbutton', { name: 'Reps for Incline Dumbbell Press set 1' })
    await user.clear(reps)
    await user.type(reps, '12')
    await user.click(screen.getByRole('button', { name: 'Save set 1 for Incline Dumbbell Press' }))

    await waitFor(() => expect(mocks.reportError).toHaveBeenCalledWith(
      expect.any(Error),
      'Could not save set',
      expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
    ))
    // Still open, still holding the 12 that was typed - retry is one press, not a retype.
    expect(screen.getByRole('spinbutton', { name: 'Reps for Incline Dumbbell Press set 1' })).toHaveValue(12)
  })

  it('keeps the delete confirmation open when the delete fails', async () => {
    mocks.deleteSet.mockRejectedValue(new Error('Set delete failed'))
    const user = userEvent.setup()
    renderCard()

    await user.click(screen.getByRole('button', { name: 'Delete set 1 for Incline Dumbbell Press' }))
    await user.click(screen.getByRole('button', { name: 'Confirm delete set 1 for Incline Dumbbell Press' }))

    await waitFor(() => expect(mocks.reportError).toHaveBeenCalledWith(
      expect.any(Error),
      'Could not delete set',
      expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
    ))
    // The set is still there and the confirmation is still asking, rather than quietly closing as
    // though it had gone.
    expect(screen.getByText(/Delete this logged set\?/)).toBeVisible()
  })
})
