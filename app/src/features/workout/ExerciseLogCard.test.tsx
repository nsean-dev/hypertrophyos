// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import { MemoryRouter } from 'react-router-dom'
import type { Exercise, ExerciseSet, PlanConfig, Units, WorkoutExercise } from '../../types'
import ExerciseLogCard from './ExerciseLogCard'

const mocks = vi.hoisted(() => ({
  getExercise: vi.fn(),
  logSet: vi.fn(),
  updateSet: vi.fn(),
  deleteSet: vi.fn(),
  removeWorkoutExercise: vi.fn(),
  usePlanConfig: vi.fn(),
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
  logSet: mocks.logSet,
  updateSet: mocks.updateSet,
  deleteSet: mocks.deleteSet,
  removeWorkoutExercise: mocks.removeWorkoutExercise,
}))

vi.mock('../../ui/hooks', () => ({
  usePlanConfig: mocks.usePlanConfig,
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
  limitationNotes: null,
  loadingIncrementKg: 2.5,
  availableWeightsKg: [],
  dumbbellWeightsKg: [],
  kettlebellWeightsKg: [],
  cableWeightsKg: [],
  machineWeightsKg: [],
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

function renderCard() {
  return render(
    <MemoryRouter>
      <ExerciseLogCard we={workoutExercise} units={'kg' as Units} onSetLogged={onSetLogged} />
    </MemoryRouter>,
  )
}

describe('ExerciseLogCard generated warm-ups', () => {
  beforeEach(() => {
    mocks.getExercise.mockReset().mockReturnValue(exercise)
    mocks.logSet.mockReset().mockResolvedValue('set-generated')
    mocks.updateSet.mockReset().mockResolvedValue(undefined)
    mocks.deleteSet.mockReset().mockResolvedValue(undefined)
    mocks.removeWorkoutExercise.mockReset().mockResolvedValue(undefined)
    mocks.usePlanConfig.mockReset().mockReturnValue(plan)
    mocks.reportError.mockReset()
    mocks.surface.mockReset()
    onSetLogged.mockReset()
    vi.mocked(useLiveQuery).mockReset().mockReturnValue(undefined)
  })

  afterEach(() => {
    cleanup()
  })

  it('shows generated warm-up options while saved sets are still loading', () => {
    renderCard()

    expect(screen.getByText('Warm-ups')).toBeVisible()
    expect(screen.getByRole('button', { name: '5 @ 40 kg' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '3 @ 60 kg' })).toBeEnabled()
  })

  it('logs a generated warm-up as non-working without notifying the working-set callback', async () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    const user = userEvent.setup()

    renderCard()
    await user.click(screen.getByRole('button', { name: '5 @ 40 kg' }))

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

    await user.click(screen.getByRole('button', { name: '5 @ 40 kg' }))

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
    expect(screen.queryByRole('button', { name: '5 @ 40 kg' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '3 @ 60 kg' })).not.toBeInTheDocument()
  })

  it('does not treat a saved warm-up as a working set for Copy', () => {
    vi.mocked(useLiveQuery).mockReturnValue([
      makeSet({ id: 'warmup-only', reps: 5, weightKg: 40, isWarmup: true }),
    ])

    renderCard()

    const copyButton = screen.getByRole('button', { name: 'Copy' })
    expect(copyButton).toBeDisabled()
    expect(screen.getAllByTitle('0 kg-reps')).toHaveLength(2)
  })
})
