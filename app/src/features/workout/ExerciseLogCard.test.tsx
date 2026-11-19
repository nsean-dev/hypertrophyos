// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import { MemoryRouter } from 'react-router'
import type { Exercise, ExerciseSet, PlanConfig, Units, WorkoutExercise } from '../../types'
import ExerciseLogCard from './ExerciseLogCard'

const mocks = vi.hoisted(() => ({
  getExercise: vi.fn(),
  getExerciseFeedback: vi.fn(),
  saveExerciseFeedback: vi.fn(),
  logSet: vi.fn(),
  updateSet: vi.fn(),
  deleteSet: vi.fn(),
  removeWorkoutExercise: vi.fn(),
  replaceWorkoutExercise: vi.fn(),
  applyProgramReplacementFromWorkout: vi.fn(),
  listReplacementCandidates: vi.fn(),
  usePlanConfig: vi.fn(),
  usePreviousExercisePerformance: vi.fn(),
  reportError: vi.fn(),
  surface: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('../../db/db', () => ({
  db: {},
}))

vi.mock('../../db/content', () => ({
  getExercise: mocks.getExercise,
}))

vi.mock('../../db/operations', () => ({
  getExerciseFeedback: mocks.getExerciseFeedback,
  saveExerciseFeedback: mocks.saveExerciseFeedback,
  logSet: mocks.logSet,
  updateSet: mocks.updateSet,
  deleteSet: mocks.deleteSet,
  removeWorkoutExercise: mocks.removeWorkoutExercise,
  replaceWorkoutExercise: mocks.replaceWorkoutExercise,
  applyProgramReplacementFromWorkout: mocks.applyProgramReplacementFromWorkout,
}))

vi.mock('../../engines/replacement', () => ({
  listReplacementCandidates: mocks.listReplacementCandidates,
}))

vi.mock('../../ui/hooks', () => ({
  usePlanConfig: mocks.usePlanConfig,
  usePreviousExercisePerformance: mocks.usePreviousExercisePerformance,
}))

vi.mock('../../ui/errors', () => ({
  reportError: mocks.reportError,
  surface: mocks.surface,
}))

const exercise: Exercise = {
  id: 'bench-press',
  name: 'Bench Press',
  force: 'push',
  level: 'intermediate',
  mechanic: 'compound',
  equipment: 'dumbbell',
  note: 'Keep the bar path steady.',
  category: 'strength',
  instructions: [],
  images: [],
  muscles: [],
  isCustom: false,
  source: 'test',
}

const replacementExercise: Exercise = {
  ...exercise,
  id: 'dumbbell-press',
  name: 'Dumbbell Press',
  equipment: 'dumbbell',
}

const replacementCandidate = {
  exercise: replacementExercise,
  score: 100,
  reasons: ['Shares primary Chest', 'Same compound movement'],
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
  isFocus: false,
  supersetGroup: null,
  targetSets: 3,
  targetReps: 8,
  targetWeightKg: 80,
  restSeconds: 90,
  progressionAction: null,
  progressionReasons: [],
  selectionReasons: ['Primary mover for Chest.'],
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

const onSetLogged = vi.fn()

function renderCard(
  overrides: Partial<WorkoutExercise> = {},
  options: {
    canUpdateProgram?: boolean
    units?: Units
    recentExerciseTimestampsById?: ReadonlyMap<string, readonly number[]>
  } = {},
) {
  return render(
    <MemoryRouter>
      <ExerciseLogCard
        we={{ ...workoutExercise, ...overrides }}
        units={options.units ?? 'kg'}
        onSetLogged={onSetLogged}
        canUpdateProgram={options.canUpdateProgram}
        recentExerciseTimestampsById={options.recentExerciseTimestampsById}
      />
    </MemoryRouter>,
  )
}

describe('ExerciseLogCard generated warm-ups', () => {
  beforeEach(() => {
    mocks.getExercise.mockReset().mockReturnValue(exercise)
    mocks.getExerciseFeedback.mockReset()
    mocks.saveExerciseFeedback.mockReset().mockResolvedValue(null)
    mocks.logSet.mockReset().mockResolvedValue('set-generated')
    mocks.updateSet.mockReset().mockResolvedValue(undefined)
    mocks.deleteSet.mockReset().mockResolvedValue(undefined)
    mocks.removeWorkoutExercise.mockReset().mockResolvedValue(undefined)
    mocks.replaceWorkoutExercise.mockReset().mockResolvedValue(undefined)
    mocks.applyProgramReplacementFromWorkout.mockReset().mockResolvedValue(undefined)
    mocks.listReplacementCandidates.mockReset().mockReturnValue([replacementCandidate])
    mocks.usePlanConfig.mockReset().mockReturnValue(plan)
    mocks.usePreviousExercisePerformance.mockReset().mockReturnValue(undefined)
    mocks.reportError.mockReset()
    mocks.surface.mockReset()
    onSetLogged.mockReset()
    vi.mocked(useLiveQuery).mockReset().mockReturnValue(undefined)
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('names every new-set field for assistive tech, not just by title or CSS label', () => {
    renderCard()

    for (const name of [
      'Reps for new Bench Press set',
      'Partial reps for new Bench Press set',
      'Weight for new Bench Press set in kilograms',
      'Multiplier for new Bench Press set',
      'RIR for new Bench Press set',
      'Note for new Bench Press set',
    ]) {
      expect(screen.getByRole('textbox', { name })).toBeInTheDocument()
    }
    expect(screen.getByRole('checkbox', { name: 'Failure for new Bench Press set' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Warm-up for new Bench Press set' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Set type for new Bench Press set' })).toBeInTheDocument()
  })

  it('labels manual logging actions with the exercise name', () => {
    renderCard()

    expect(screen.getByRole('button', { name: 'Log set for Bench Press' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Copy last set for Bench Press' })).toBeVisible()
  })

  it('labels replace and remove actions with the exercise name', () => {
    renderCard()

    expect(screen.getByRole('button', { name: 'Replace Bench Press' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Remove Bench Press' })).toBeVisible()
  })

  it('shows generated warm-up options while saved sets are still loading', () => {
    renderCard()

    expect(screen.getByText('Warm-ups')).toBeVisible()
    const firstRamp = screen.getByRole('button', { name: 'Log warm-up for Bench Press: 5 reps at 40 kg' })
    expect(firstRamp).toBeEnabled()
    expect(firstRamp).toHaveTextContent('5 @ 40 kg')
    expect(screen.getByRole('button', { name: 'Log warm-up for Bench Press: 3 reps at 60 kg' })).toBeEnabled()
  })

  it('hides completed warm-up rows without hiding working rows', async () => {
    const warmupSet = makeSet({ id: 'warmup-set', setIndex: 0, reps: 4, weightKg: 40, isWarmup: true })
    const workingSet = makeSet({ id: 'working-set', setIndex: 1, reps: 11, weightKg: 82.5 })
    vi.mocked(useLiveQuery)
      .mockReset()
      .mockReturnValue([warmupSet, workingSet])
    const user = userEvent.setup()

    renderCard()

    expect(screen.getByDisplayValue('4')).toBeVisible()
    expect(screen.getByDisplayValue('11')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Hide warm-ups' }))

    expect(screen.queryByDisplayValue('4')).not.toBeInTheDocument()
    expect(screen.getByDisplayValue('11')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Show warm-ups' })).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'Show warm-ups' }))
    expect(screen.getByDisplayValue('4')).toBeVisible()
  })

  it('shows the latest completed same-exercise performance separately from current rows', () => {
    mocks.usePreviousExercisePerformance.mockReturnValue({
      workoutId: 'previous-workout',
      workoutName: 'Previous Push',
      date: Date.UTC(2026, 6, 20),
      sets: [makeSet({ id: 'previous-set', workoutExerciseId: 'previous-we', reps: 10, weightKg: 75, rir: 1 })],
    })

    renderCard()

    const previous = screen.getByRole('region', { name: 'Previous workout performance' })
    expect(previous).toHaveTextContent('Last workout')
    expect(previous).toHaveTextContent('Previous Push')
    expect(previous).toHaveTextContent('10')
    expect(previous).toHaveTextContent('75 kg')
    expect(previous).toHaveTextContent('1')
  })

  it('uses the persisted generated warm-up plan and logs its exact prescription', async () => {
    const prescribed = {
      ...workoutExercise,
      warmupSets: [
        { reps: 4, weightKg: 37.5 },
        { reps: 2, weightKg: null },
      ],
    }
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ExerciseLogCard we={prescribed} units="kg" onSetLogged={onSetLogged} />
      </MemoryRouter>,
    )

    expect(screen.getByText('Warm-up plan')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Log warm-up for Bench Press: 5 reps at 40 kg' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Log warm-up for Bench Press: 4 reps at 37.5 kg' }))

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
    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({ id: 'first-ramp', reps: 4, weightKg: 37.5, isWarmup: true }),
    ])
    const user = userEvent.setup()
    renderCard(prescribed)

    expect(screen.queryByRole('button', { name: 'Log warm-up for Bench Press: 4 reps at 37.5 kg' })).not.toBeInTheDocument()
    const remainingRamp = screen.getByRole('button', { name: 'Log warm-up for Bench Press: 2 reps at bodyweight' })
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
    renderCard(prescribed)

    const ramp = screen.getByRole('button', { name: 'Log warm-up for Bench Press: 4 reps at 37.5 kg' })
    fireEvent.click(ramp)
    expect(ramp).toBeDisabled()
    fireEvent.click(ramp)
    expect(mocks.logSet).toHaveBeenCalledOnce()

    await act(async () => { finishSave('warmup-set') })
  })

  it('shows the compact feedback control during active strength logging', () => {
    renderCard()

    expect(screen.getByText('Keep the bar path steady.')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Exercise feedback' })).toBeVisible()
    expect(screen.getByRole('button', { name: '5 of 5 for Bench Press' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Recommend more for Bench Press' })).toBeVisible()
  })

  it('shows a custom strength exercise primary tracking metric in the logger', () => {
    const customExercise = {
      ...exercise,
      id: 'custom-press',
      isCustom: true,
      trackingMetric: 'weight' as const,
    }
    mocks.getExercise.mockReturnValue(customExercise)
    vi.mocked(useLiveQuery).mockReturnValue([makeSet()])

    renderCard({ exerciseId: customExercise.id })

    expect(screen.getByText('Primary tracking metric: Weight in kilograms')).toBeVisible()
    expect(screen.getByText('Weight (kg) · primary')).toBeVisible()
    expect(screen.getByText('Reps')).toBeVisible()
  })

  it('keeps both reps and decimal kg load available for a custom reps-tracked exercise', async () => {
    const customExercise = {
      ...exercise,
      id: 'custom-reps-press',
      isCustom: true,
      trackingMetric: 'reps' as const,
    }
    mocks.getExercise.mockReturnValue(customExercise)
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard({ exerciseId: customExercise.id })
    expect(screen.getByText('Primary tracking metric: Reps')).toBeVisible()

    await user.type(screen.getByPlaceholderText('8'), '9')
    await user.type(screen.getByPlaceholderText('80'), '82.5')
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    await waitFor(() => expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, expect.objectContaining({
      reps: 9,
      weightKg: 82.5,
    })))
  })

  it.each([
    { units: 'kg' as const, input: '82.5', expectedKg: 82.5, placeholder: '80' },
    { units: 'lb' as const, input: '220.5', expectedKg: 220.5 * 0.45359237, placeholder: '176.4' },
  ])('stores $units entry as kg while retaining display conversion', async ({ units, input, expectedKg, placeholder }) => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard({}, { units })
    await user.type(screen.getByPlaceholderText('8'), '8')
    await user.type(screen.getByPlaceholderText(placeholder), input)
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    await waitFor(() => expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, expect.objectContaining({
      reps: 8,
      weightKg: expect.closeTo(expectedKg, 8),
    })))
  })

  it.each(['left', 'right'] as const)('logs the selected %s side for a unilateral custom strength exercise', async (selectedSide) => {
    const customExercise = {
      ...exercise,
      id: 'custom-unilateral-press',
      isCustom: true,
      laterality: 'unilateral' as const,
    }
    mocks.getExercise.mockReturnValue(customExercise)
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard({ exerciseId: customExercise.id })
    await user.selectOptions(screen.getByRole('combobox', { name: 'Side for new Bench Press set' }), selectedSide)
    await user.clear(screen.getByPlaceholderText('8'))
    await user.type(screen.getByPlaceholderText('8'), '10')
    await user.clear(screen.getByPlaceholderText('80'))
    await user.type(screen.getByPlaceholderText('80'), '85')
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    await waitFor(() => expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, expect.objectContaining({
      reps: 10,
      weightKg: 85,
      side: selectedSide,
    })))
  })

  it('does not log a unilateral set until a side is selected', async () => {
    const customExercise = {
      ...exercise,
      id: 'custom-unilateral-required-side',
      isCustom: true,
      laterality: 'unilateral' as const,
    }
    mocks.getExercise.mockReturnValue(customExercise)
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard({ exerciseId: customExercise.id })
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    await waitFor(() => expect(mocks.reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Choose left or right before logging a unilateral set.' }),
      'Could not log set',
    ))
    expect(mocks.logSet).not.toHaveBeenCalled()
  })

  it('shows why the generator selected the exercise', async () => {
    const user = userEvent.setup()
    renderCard()

    await user.click(screen.getByText('Why this exercise?', { exact: true }))

    expect(screen.getByText('Primary mover for Chest.')).toBeVisible()
  })

  it('offers ranked replacement choices before a set is logged', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const confirm = vi.spyOn(window, 'confirm')
    const user = userEvent.setup()
    const recentExerciseTimestampsById = new Map([['dumbbell-press', [1_700_000_000_000]]])

    renderCard({}, { recentExerciseTimestampsById })
    expect(mocks.listReplacementCandidates).toHaveBeenCalledWith(
      exercise,
      expect.objectContaining({ recentExerciseTimestampsById, now: expect.any(Number) }),
    )
    await user.click(screen.getByRole('button', { name: 'Replace Bench Press' }))

    expect(screen.getByText('Choose a similar exercise')).toBeVisible()
    expect(screen.getByText('Shares primary Chest · Same compound movement')).toBeVisible()
    await user.click(screen.getByRole('button', { name: /Dumbbell Press/ }))

    await waitFor(() => {
      expect(mocks.replaceWorkoutExercise).toHaveBeenCalledWith('we-1', 'dumbbell-press')
    })
    expect(confirm).not.toHaveBeenCalled()
  })

  it('reports an empty replacement pool without offering an unsafe fallback', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    mocks.listReplacementCandidates.mockReturnValue([])
    const user = userEvent.setup()

    renderCard()
    await user.click(screen.getByRole('button', { name: 'Replace Bench Press' }))

    expect(screen.getByText('No eligible alternatives')).toBeVisible()
    expect(screen.getByText('Try another exercise or adjust the plan to broaden replacements.')).toBeVisible()
    expect(mocks.replaceWorkoutExercise).not.toHaveBeenCalled()
  })

  it('keeps a failed session replacement recoverable for the exact candidate', async () => {
    const error = new Error('storage write failed')
    vi.mocked(useLiveQuery).mockReturnValue([])
    mocks.replaceWorkoutExercise.mockRejectedValueOnce(error)
    const user = userEvent.setup()

    renderCard()
    await user.click(screen.getByRole('button', { name: 'Replace Bench Press' }))
    await user.click(screen.getByRole('button', { name: /Dumbbell Press/ }))

    await waitFor(() => {
      expect(mocks.reportError).toHaveBeenCalledWith(
        error,
        'Could not replace exercise',
        expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
      )
    })
    expect(screen.getByText('Choose a similar exercise')).toBeVisible()

    const action = mocks.reportError.mock.calls[0]?.[2] as { onClick: () => void }
    act(() => action.onClick())
    await waitFor(() => expect(mocks.replaceWorkoutExercise).toHaveBeenCalledTimes(2))
    expect(mocks.replaceWorkoutExercise).toHaveBeenLastCalledWith('we-1', 'dumbbell-press')
  })

  it('keeps a program replacement session-only when the update choice is declined', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = userEvent.setup()

    renderCard({}, { canUpdateProgram: true })
    await user.click(screen.getByRole('button', { name: 'Replace Bench Press' }))
    await user.click(screen.getByRole('button', { name: /Dumbbell Press/ }))

    await waitFor(() => {
      expect(mocks.replaceWorkoutExercise).toHaveBeenCalledWith('we-1', 'dumbbell-press')
    })
    expect(confirm).toHaveBeenCalledWith(
      'Also update this program day for future workouts? Choose Cancel to keep this replacement in this workout only.',
    )
    expect(mocks.applyProgramReplacementFromWorkout).not.toHaveBeenCalled()
  })

  it('asks for explicit future-program approval only after the session replacement succeeds', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    let resolveSession: (() => void) | undefined
    mocks.replaceWorkoutExercise.mockImplementationOnce(
      () => new Promise<void>((resolve) => { resolveSession = resolve }),
    )
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()

    renderCard({}, { canUpdateProgram: true })
    await user.click(screen.getByRole('button', { name: 'Replace Bench Press' }))
    await user.click(screen.getByRole('button', { name: /Dumbbell Press/ }))

    expect(mocks.replaceWorkoutExercise).toHaveBeenCalledWith('we-1', 'dumbbell-press')
    expect(confirm).not.toHaveBeenCalled()
    expect(mocks.applyProgramReplacementFromWorkout).not.toHaveBeenCalled()

    await act(async () => {
      resolveSession?.()
      await Promise.resolve()
    })
    await waitFor(() => {
      expect(mocks.applyProgramReplacementFromWorkout).toHaveBeenCalledWith('we-1', 'bench-press')
    })
    expect(confirm).toHaveBeenCalledTimes(1)
  })

  it('retries only the approved future-program update when that second step fails', async () => {
    const error = new Error('program source write failed')
    vi.mocked(useLiveQuery).mockReturnValue([])
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    mocks.applyProgramReplacementFromWorkout.mockRejectedValueOnce(error)
    const user = userEvent.setup()

    renderCard({}, { canUpdateProgram: true })
    await user.click(screen.getByRole('button', { name: 'Replace Bench Press' }))
    await user.click(screen.getByRole('button', { name: /Dumbbell Press/ }))

    await waitFor(() => {
      expect(mocks.reportError).toHaveBeenCalledWith(
        error,
        'Exercise replaced for this workout, but the program day was not updated',
        expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
      )
    })
    expect(mocks.replaceWorkoutExercise).toHaveBeenCalledTimes(1)
    expect(mocks.applyProgramReplacementFromWorkout).toHaveBeenCalledTimes(1)

    const action = mocks.reportError.mock.calls[0]?.[2] as { onClick: () => void }
    act(() => action.onClick())
    await waitFor(() => expect(mocks.applyProgramReplacementFromWorkout).toHaveBeenCalledTimes(2))
    expect(mocks.applyProgramReplacementFromWorkout).toHaveBeenLastCalledWith('we-1', 'bench-press')
    expect(mocks.replaceWorkoutExercise).toHaveBeenCalledTimes(1)
  })

  it('disables replacement after a set has been logged', () => {
    vi.mocked(useLiveQuery).mockReturnValue([makeSet()])

    renderCard()

    expect(screen.getByRole('button', { name: 'Replace Bench Press' })).toBeDisabled()
    expect(screen.getByText('Replacement is available before the first set is logged.')).toBeVisible()
  })

  it('logs a generated warm-up as non-working without notifying the working-set callback', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard()
    await user.click(screen.getByRole('button', { name: 'Log warm-up for Bench Press: 5 reps at 40 kg' }))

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

  it('renders a generated warm-up row with W and zero load, then hides suggestions', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()
    const { rerender } = renderCard()

    await user.click(screen.getByRole('button', { name: 'Log warm-up for Bench Press: 5 reps at 40 kg' }))

    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({ id: 'warmup-generated', reps: 5, weightKg: 40, isWarmup: true }),
    ])
    rerender(
      <MemoryRouter>
        <ExerciseLogCard we={workoutExercise} units="kg" onSetLogged={onSetLogged} />
      </MemoryRouter>,
    )

    expect(screen.getAllByText('W', { exact: true })).toHaveLength(3)
    expect(screen.getByDisplayValue('5')).toBeVisible()
    expect(screen.getByDisplayValue('40')).toBeVisible()
    expect(screen.getAllByTitle('0 kg-reps')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Log warm-up for Bench Press: 5 reps at 40 kg' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Log warm-up for Bench Press: 3 reps at 60 kg' })).not.toBeInTheDocument()
  })

  it('does not treat a saved warm-up as a working set for Copy', () => {
    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({ id: 'warmup-only', reps: 5, weightKg: 40, isWarmup: true }),
    ])

    renderCard()

    const copyButton = screen.getByRole('button', { name: 'Copy last set for Bench Press' })
    expect(copyButton).toBeDisabled()
    expect(screen.getAllByTitle('0 kg-reps')).toHaveLength(2)
  })

  it('logs a working set with multiplier, RIR, and no-more-reps feedback', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard()

    const repsInput = screen.getByPlaceholderText('8')
    const weightInput = screen.getByPlaceholderText('80')
    const multiplierInput = screen.getByTitle('multiplier')
    const rirInput = screen.getByTitle('reps in reserve')
    const failureInput = screen.getByTitle('failure / no more reps')
    const noteInput = screen.getByLabelText('Note for new Bench Press set')

    expect(repsInput).toBeEnabled()
    expect(weightInput).toBeEnabled()
    expect(multiplierInput).toBeEnabled()
    expect(rirInput).toBeEnabled()
    expect(failureInput).not.toBeChecked()

    await user.type(repsInput, '10')
    await user.type(weightInput, '85')
    await user.type(multiplierInput, '2')
    await user.type(rirInput, '1')
    await user.type(noteInput, '  brace  ')
    await user.click(failureInput)
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
        reps: 10,
        weightKg: 85,
        isWarmup: false,
        multiplier: 2,
        rir: 1,
        hitFailure: true,
        note: 'brace',
      })
      expect(onSetLogged).toHaveBeenCalledWith(workoutExercise.restSeconds)
    })
    expect(rirInput).toHaveValue('')
    expect(failureInput).not.toBeChecked()
    expect(noteInput).toHaveValue('')
  })

  it('uses a target RIR as the editable default for each new working set', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard({ targetRir: 2, minReps: 6, maxReps: 10 })

    const rirInput = screen.getByTitle('reps in reserve')
    expect(rirInput).toHaveValue('2')
    expect(screen.getByText(/3 x 8 · 6–10 reps @ 80 kg · RIR 2/)).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    // Blank reps and weight log the prescription shown in the fields (8 @ 80 kg).
    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
        reps: 8,
        weightKg: 80,
        isWarmup: false,
        multiplier: 1,
        rir: 2,
        hitFailure: false,
        note: null,
      })
    })
    expect(rirInput).toHaveValue('2')
  })

  it('shows the saved progression mode beside the prescription', () => {
    vi.mocked(useLiveQuery).mockReturnValue([])

    renderCard({ progressionMode: 'weight_first', tempoNotes: ' 3-1-1 ', setType: 'backoff' })

    expect(screen.getByText(/3 x 8 @ 80 kg · Weight first · Back-off sets · Tempo: 3-1-1/)).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Set type for new Bench Press set' })).toHaveValue('backoff')
  })

  it('logs optional partial reps separately from full reps', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard()
    await user.type(screen.getByTitle('partial reps'), '2')
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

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

  it.each(['backoff', 'amrap'] as const)('logs a %s working set without changing the warm-up marker', async (setType) => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Set type for new Bench Press set' }), setType)
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, expect.objectContaining({
        isWarmup: false,
        setType,
      }))
    })
  })

  it('logs a checked warm-up as a warm-up row even when a working type is selected', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Set type for new Bench Press set' }), 'amrap')
    await user.click(screen.getByRole('checkbox', { name: 'Warm-up for new Bench Press set' }))
    await user.type(screen.getByTitle('reps in reserve'), '4')
    await user.type(screen.getByPlaceholderText('5'), '6')
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    // A warm-up never inherits the working target weight; a blank weight takes the 50% ramp step.
    await waitFor(() => expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
      reps: 6,
      weightKg: 40,
      isWarmup: true,
      multiplier: 1,
      rir: null,
      hitFailure: false,
      note: null,
    }))
  })

  it('uses the default feedback values when a working set is logged without them', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard()

    await user.type(screen.getByPlaceholderText('8'), '6')
    await user.type(screen.getByPlaceholderText('80'), '70')
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
        reps: 6,
        weightKg: 70,
        isWarmup: false,
        multiplier: 1,
        rir: null,
        hitFailure: false,
        note: null,
      })
      expect(onSetLogged).toHaveBeenCalledWith(workoutExercise.restSeconds)
    })
  })

  it('copies the last working set feedback into the next entry controls', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({ id: 'last-working', multiplier: 2, rir: 3, hitFailure: true, note: 'steady bar path' }),
    ])
    const user = userEvent.setup()

    renderCard()

    const copyButton = screen.getByRole('button', { name: 'Copy last set for Bench Press' })
    expect(copyButton).toBeEnabled()
    await user.click(copyButton)

    const entryControls = copyButton.parentElement
    if (!entryControls) throw new Error('Entry controls were not rendered')
    expect(within(entryControls).getByTitle('multiplier')).toHaveValue('2')
    expect(within(entryControls).getByTitle('reps in reserve')).toHaveValue('3')
    expect(within(entryControls).getByTitle('failure / no more reps')).toBeChecked()
    expect(within(entryControls).getByLabelText('Note for new Bench Press set')).toHaveValue('steady bar path')

    await user.click(within(entryControls).getByRole('button', { name: 'Log set for Bench Press' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
        reps: 8,
        weightKg: 80,
        isWarmup: false,
        multiplier: 2,
        rir: 3,
        hitFailure: true,
        note: 'steady bar path',
      })
    })
  })

  it('prefills from the latest current working row, skipping later warm-up and timed rows', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({
        id: 'working-row',
        setIndex: 0,
        reps: 8,
        weightKg: 80,
        note: 'working cue',
        multiplier: 2,
        rir: 2,
        setType: 'backoff',
      }),
      makeSet({
        id: 'warmup-row',
        setIndex: 1,
        reps: 5,
        weightKg: 40,
        isWarmup: true,
        setType: 'warmup',
      }),
      makeSet({
        id: 'timed-row',
        setIndex: 2,
        reps: null,
        weightKg: null,
        durationS: 30,
        setType: 'timed',
        note: 'do not copy timed rows into strength logging',
      }),
    ])
    const user = userEvent.setup()

    renderCard()
    const copyButton = screen.getByRole('button', { name: 'Copy last set for Bench Press' })
    await user.click(copyButton)
    const entryControls = copyButton.parentElement
    if (!entryControls) throw new Error('Entry controls were not rendered')

    expect(screen.getByPlaceholderText('8')).toHaveValue('8')
    expect(screen.getByPlaceholderText('80')).toHaveValue('80')
    expect(within(entryControls).getByTitle('multiplier')).toHaveValue('2')
    expect(within(entryControls).getByTitle('reps in reserve')).toHaveValue('2')
    expect(within(entryControls).getByLabelText('Note for new Bench Press set')).toHaveValue('working cue')
    expect(screen.getByRole('combobox', { name: 'Set type for new Bench Press set' })).toHaveValue('backoff')
  })

  it('keeps a draft and prior row intact when saving a new set fails', async () => {
    const prior = makeSet({ id: 'prior-row', reps: 8, weightKg: 80, note: 'saved cue' })
    vi.mocked(useLiveQuery).mockReturnValue([prior])
    mocks.logSet.mockRejectedValueOnce(new Error('storage write failed'))
    const user = userEvent.setup()

    renderCard()
    const repsInput = screen.getByPlaceholderText('8')
    const weightInput = screen.getByPlaceholderText('80')
    await user.type(repsInput, '10')
    await user.type(weightInput, '85')
    await user.type(screen.getByLabelText('Note for new Bench Press set'), ' retry this save ')
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    await waitFor(() => expect(mocks.reportError).toHaveBeenCalledWith(
      expect.any(Error),
      'Could not log set',
      expect.objectContaining({ label: 'Retry' }),
    ))
    expect(repsInput).toHaveValue('10')
    expect(weightInput).toHaveValue('85')
    expect(screen.getByLabelText('Note for new Bench Press set')).toHaveValue(' retry this save ')
    expect(screen.getByDisplayValue('8')).toBeVisible()
    expect(screen.getByDisplayValue('80')).toBeVisible()
    expect(screen.getByDisplayValue('saved cue')).toBeVisible()
  })

  it('saves edited RIR and no-more-reps feedback on an existing set', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({ id: 'saved-set', rir: 2, hitFailure: false }),
    ])
    const user = userEvent.setup()

    renderCard()

    expect(screen.getByText('RIR', { exact: true })).toBeVisible()
    expect(screen.getByText('F', { exact: true })).toBeVisible()

    const savedRirInput = screen.getAllByTitle('reps in reserve')[0]
    expect(savedRirInput).toHaveValue('2')
    await user.clear(savedRirInput)
    await user.type(savedRirInput, '0')
    await user.tab()

    await waitFor(() => {
      expect(mocks.updateSet).toHaveBeenCalledWith('saved-set', { rir: 0 })
    })

    const savedFailureInput = screen.getAllByTitle('failure / no more reps')[0]
    expect(savedFailureInput).not.toBeChecked()
    await user.click(savedFailureInput)

    await waitFor(() => {
      expect(savedFailureInput).toBeChecked()
      expect(mocks.updateSet).toHaveBeenCalledWith('saved-set', { hitFailure: true })
    })

    const savedNoteInput = screen.getByLabelText('Note for Bench Press set 1')
    await user.clear(savedNoteInput)
    await user.type(savedNoteInput, '  shoulder felt stable  ')
    await user.tab()

    await waitFor(() => {
      expect(mocks.updateSet).toHaveBeenCalledWith('saved-set', { note: 'shoulder felt stable' })
    })

    await user.clear(savedNoteInput)
    await user.tab()
    await waitFor(() => {
      expect(mocks.updateSet).toHaveBeenCalledWith('saved-set', { note: null })
    })
  })

  it('stores a blank edited weight as null rather than zero', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({ id: 'blank-weight-set', weightKg: 80 }),
    ])
    const user = userEvent.setup()

    renderCard()
    const weightInput = screen.getByRole('textbox', { name: 'Weight for Bench Press set 1 in kilograms' })
    await user.clear(weightInput)
    await user.tab()

    await waitFor(() => expect(mocks.updateSet).toHaveBeenCalledWith('blank-weight-set', { weightKg: null }))
    expect(mocks.updateSet).not.toHaveBeenCalledWith('blank-weight-set', { weightKg: 0 })
  })

  it('keeps an explicitly entered zero weight as zero', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({ id: 'zero-weight-set', weightKg: 80 }),
    ])
    const user = userEvent.setup()

    renderCard()
    const weightInput = screen.getByRole('textbox', { name: 'Weight for Bench Press set 1 in kilograms' })
    await user.clear(weightInput)
    await user.type(weightInput, '0')
    await user.tab()

    await waitFor(() => expect(mocks.updateSet).toHaveBeenCalledWith('zero-weight-set', { weightKg: 0 }))
  })

  it('stores a non-numeric edited weight as null rather than zero', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({ id: 'invalid-weight-set', weightKg: 80 }),
    ])
    const user = userEvent.setup()

    renderCard()
    const weightInput = screen.getByRole('textbox', { name: 'Weight for Bench Press set 1 in kilograms' })
    await user.clear(weightInput)
    await user.type(weightInput, 'not-a-weight')
    await user.tab()

    await waitFor(() => expect(mocks.updateSet).toHaveBeenCalledWith('invalid-weight-set', { weightKg: null }))
    expect(mocks.updateSet).not.toHaveBeenCalledWith('invalid-weight-set', { weightKg: 0 })
  })

  it('keeps warm-up and working rows mapped to their own sets through weight edits', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({ id: 'warmup-weight-set', setIndex: 0, reps: 5, weightKg: 40, isWarmup: true }),
      makeSet({ id: 'working-weight-set', setIndex: 1, reps: 8, weightKg: 80 }),
    ])
    const user = userEvent.setup()

    renderCard()
    const warmupWeight = screen.getByRole('textbox', { name: 'Weight for Bench Press set 1 in kilograms' })
    const workingWeight = screen.getByRole('textbox', { name: 'Weight for Bench Press set 2 in kilograms' })
    const warmupRow = warmupWeight.closest('.workout-log-grid--row')
    const workingRow = workingWeight.closest('.workout-log-grid--row')
    if (!(warmupRow instanceof HTMLElement) || !(workingRow instanceof HTMLElement)) {
      throw new Error('Set rows were not rendered')
    }

    expect(warmupRow.querySelector('.workout-log-set-number')?.textContent).toBe('W')
    expect(workingRow.querySelector('.workout-log-set-number')?.textContent).toBe('2')

    await user.clear(warmupWeight)
    await user.type(warmupWeight, '45')
    await user.tab()
    await user.clear(workingWeight)
    await user.type(workingWeight, '85')
    await user.tab()

    await waitFor(() => {
      expect(mocks.updateSet).toHaveBeenCalledWith('warmup-weight-set', { weightKg: 45 })
      expect(mocks.updateSet).toHaveBeenCalledWith('working-weight-set', { weightKg: 85 })
    })
    expect(warmupRow.querySelector('.workout-log-set-number')?.textContent).toBe('W')
    expect(workingRow.querySelector('.workout-log-set-number')?.textContent).toBe('2')
  })

  it('surfaces a failed blurred weight edit while keeping the typed value in the field', async () => {
    const error = new Error('storage write failed')
    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({ id: 'failed-weight-set', weightKg: 80 }),
    ])
    mocks.updateSet.mockRejectedValueOnce(error)
    mocks.surface.mockImplementationOnce(async (...args: unknown[]) => {
      const [promise, context, retry] = args as [Promise<unknown>, string, () => Promise<unknown>]
      try {
        await promise
      } catch (caught) {
        mocks.reportError(caught, context, {
          label: 'Retry',
          onClick: () => void retry(),
        })
      }
    })
    const user = userEvent.setup()

    renderCard()
    const weightInput = screen.getByRole('textbox', { name: 'Weight for Bench Press set 1 in kilograms' })
    await user.clear(weightInput)
    await user.type(weightInput, '85')
    await user.tab()

    await waitFor(() => {
      expect(mocks.updateSet).toHaveBeenCalledWith('failed-weight-set', { weightKg: 85 })
      expect(mocks.surface).toHaveBeenCalledWith(
        expect.anything(),
        'Could not save set',
        expect.any(Function),
      )
      expect(mocks.reportError).toHaveBeenCalledWith(
        error,
        'Could not save set',
        expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
      )
    })
    expect(weightInput).toHaveValue('85')
  })

  it('keeps a failed existing-note draft available and wires retry to the same atomic set', async () => {
    const error = new Error('storage write failed')
    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({ id: 'saved-note-set', note: 'prior saved cue' }),
    ])
    mocks.updateSet.mockRejectedValueOnce(error)
    mocks.surface.mockImplementationOnce(async (...args: unknown[]) => {
      const [promise, context, retry] = args as [Promise<unknown>, string, () => Promise<unknown>]
      try {
        await promise
      } catch (caught) {
        mocks.reportError(caught, context, {
          label: 'Retry',
          onClick: () => void retry(),
        })
      }
    })
    const user = userEvent.setup()

    renderCard()
    const noteInput = screen.getByLabelText('Note for Bench Press set 1')
    await user.clear(noteInput)
    await user.type(noteInput, '  retry this exact cue  ')
    await user.tab()

    await waitFor(() => {
      expect(mocks.updateSet).toHaveBeenCalledWith('saved-note-set', { note: 'retry this exact cue' })
      expect(mocks.reportError).toHaveBeenCalledWith(
        error,
        'Could not save set',
        expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
      )
    })
    expect(noteInput).toHaveValue('  retry this exact cue  ')

    const action = mocks.reportError.mock.calls[0]?.[2] as { onClick: () => void }
    action.onClick()
    await waitFor(() => expect(mocks.updateSet).toHaveBeenCalledTimes(2))
    expect(mocks.updateSet).toHaveBeenLastCalledWith('saved-note-set', { note: 'retry this exact cue' })
  })
})

describe('ExerciseLogCard saved-set actions', () => {
  it('names saved-set fields with their exercise and set number', () => {
    vi.mocked(useLiveQuery).mockReturnValue([makeSet({ id: 'saved-set', setIndex: 0 })])
    renderCard()

    for (const name of [
      'Reps for Bench Press set 1',
      'Partial reps for Bench Press set 1',
      'Weight for Bench Press set 1 in kilograms',
      'Multiplier for Bench Press set 1',
      'RIR for Bench Press set 1',
      'Failure for Bench Press set 1',
      'Set type for Bench Press set 1',
      'Note for Bench Press set 1',
    ]) {
      expect(screen.getByLabelText(name)).toBeVisible()
    }
  })

  it('names the compact delete action with its exercise and set number', () => {
    vi.mocked(useLiveQuery).mockReturnValue([makeSet({ id: 'saved-set', setIndex: 0 })])
    renderCard()

    expect(screen.getByRole('button', { name: 'Delete set 1 for Bench Press' })).toBeVisible()
  })
})

/*
 * The third and last instance of a pattern found on 2026-09-07, and the worst of the three.
 *
 * This field's visible label is a `data-label` attribute drawn by CSS rather than text in the
 * document, so the aria-label is the ONLY accessible name the control has - there is no visible
 * label for a screen-reader user to fall back on, unlike the prescription form and the guided card.
 *
 * It is the same KIND as the guided card, not the prescription form: the value follows the lifter's
 * display units (kgToDisplay in, displayToKg out, already covered by the kg/lb round-trip above),
 * so the accessible name follows them rather than stating a fixed unit.
 */
describe('ExerciseLogCard - the weight unit is in the accessible name', () => {
  it('names pounds when the lifter is working in pounds', () => {
    vi.mocked(useLiveQuery).mockReturnValue([makeSet({ id: 'logged-set', setIndex: 0 })])

    renderCard({}, { units: 'lb' })

    expect(screen.getByRole('textbox', { name: 'Weight for Bench Press set 1 in pounds' })).toBeVisible()
    expect(screen.queryByRole('textbox', { name: 'Weight for Bench Press set 1' })).toBeNull()
  })

  it('names kilograms when the lifter is working in kilograms', () => {
    vi.mocked(useLiveQuery).mockReturnValue([makeSet({ id: 'logged-set', setIndex: 0 })])

    renderCard({}, { units: 'kg' })

    expect(screen.getByRole('textbox', { name: 'Weight for Bench Press set 1 in kilograms' })).toBeVisible()
  })
})

describe('ExerciseLogCard blank set logging', () => {
  it('refuses to save a set with neither reps nor weight instead of storing an empty row', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard({ targetReps: null, targetWeightKg: null })
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    expect(mocks.logSet).not.toHaveBeenCalled()
    expect(mocks.reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Enter reps or weight before logging this set.' }),
      'Could not log set',
    )
  })

  it('logs a blank warm-up at the suggested ramp step, never the working target', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard()
    await user.click(screen.getByRole('checkbox', { name: 'Warm-up for new Bench Press set' }))
    expect(screen.getByRole('textbox', { name: /Weight for new Bench Press set/ })).toHaveAttribute('placeholder', '40')
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    await waitFor(() => expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, expect.objectContaining({
      reps: 5,
      weightKg: 40,
      isWarmup: true,
    })))
    // More ramp remains, so the toggle stays on.
    expect(screen.getByRole('checkbox', { name: 'Warm-up for new Bench Press set' })).toBeChecked()
  })

  it('switches back to working sets after the last suggested warm-up', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([makeSet({ id: 'warm-1', reps: 5, weightKg: 40, isWarmup: true })])
    const user = userEvent.setup()

    renderCard()
    await user.click(screen.getByRole('checkbox', { name: 'Warm-up for new Bench Press set' }))
    expect(screen.getByRole('textbox', { name: /Weight for new Bench Press set/ })).toHaveAttribute('placeholder', '60')
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    await waitFor(() => expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, expect.objectContaining({
      reps: 3,
      weightKg: 60,
      isWarmup: true,
    })))
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Warm-up for new Bench Press set' })).not.toBeChecked())
    expect(screen.getByRole('textbox', { name: /Weight for new Bench Press set/ })).toHaveAttribute('placeholder', '80')
  })

  it('logs typed values over the prescription', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard()
    await user.type(screen.getByPlaceholderText('8'), '6')
    await user.click(screen.getByRole('button', { name: 'Log set for Bench Press' }))

    await waitFor(() => expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, expect.objectContaining({
      reps: 6,
      weightKg: 80,
    })))
  })
})
