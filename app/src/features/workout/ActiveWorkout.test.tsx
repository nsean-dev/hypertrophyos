// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLiveQuery } from 'dexie-react-hooks'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExerciseSet, Workout, WorkoutExercise } from '../../types'
import ActiveWorkout from './ActiveWorkout'

const mocks = vi.hoisted(() => ({
  completeWorkout: vi.fn(),
  deleteWorkout: vi.fn(),
  navigate: vi.fn(),
  pauseWorkout: vi.fn(),
  renameWorkout: vi.fn(),
  reportError: vi.fn(),
  saveWorkoutAsTemplate: vi.fn(),
  surface: vi.fn(),
}))

const workout: Workout = {
  id: 'workout-1',
  name: 'Upper session',
  status: 'in_progress',
  source: 'manual',
  startedAt: 1,
  completedAt: null,
  programId: null,
  programTemplateId: null,
  programCycleIndex: null,
}

const workoutExercise: WorkoutExercise = {
  id: 'workout-exercise-1',
  workoutId: workout.id,
  exerciseId: 'bench-press',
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

let workoutRow: Workout | undefined = workout
let workoutExerciseRows: WorkoutExercise[] = [workoutExercise]
let setRows: ExerciseSet[] = []

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useParams: () => ({ workoutId: workout.id }),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('../../db/db', () => ({
  db: {
    exerciseSets: {},
    workoutExercises: {},
    workouts: {},
  },
}))

vi.mock('../../db/operations', () => ({
  completeWorkout: (...args: unknown[]) => mocks.completeWorkout(...args),
  deleteWorkout: (...args: unknown[]) => mocks.deleteWorkout(...args),
  pauseWorkout: (...args: unknown[]) => mocks.pauseWorkout(...args),
  renameWorkout: (...args: unknown[]) => mocks.renameWorkout(...args),
  saveWorkoutAsTemplate: (...args: unknown[]) => mocks.saveWorkoutAsTemplate(...args),
}))

vi.mock('../../ui/errors', () => ({
  reportError: (...args: unknown[]) => mocks.reportError(...args),
  surface: (...args: unknown[]) => mocks.surface(...args),
}))

vi.mock('../../ui/hooks', () => ({
  useSettings: () => ({
    id: 'singleton',
    units: 'kg',
    defaultRestSeconds: 90,
    bodyweightKg: 80,
    onboardingCompletedAt: null,
  }),
}))

vi.mock('./ExerciseLogCard', () => ({
  default: ({ we }: { we: WorkoutExercise }) => <div>Exercise: {we.exerciseId}</div>,
}))

vi.mock('./GuidedExerciseLogCard', () => ({
  default: ({ we }: { we: WorkoutExercise }) => <div>Guided exercise: {we.exerciseId}</div>,
}))

vi.mock('./RestTimer', () => ({
  default: () => null,
}))

function liveQueryResult(query: () => unknown) {
  const source = String(query)
  if (source.includes('db.workouts.get')) return workoutRow
  if (source.includes('db.workoutExercises.where')) return workoutExerciseRows
  if (source.includes('db.exerciseSets.where')) return setRows
  return undefined
}

function renderWorkout() {
  return render(<ActiveWorkout />)
}

describe('ActiveWorkout finish flow', () => {
  beforeEach(() => {
    workoutRow = workout
    workoutExerciseRows = [workoutExercise]
    setRows = []
    mocks.completeWorkout.mockReset().mockResolvedValue(undefined)
    mocks.deleteWorkout.mockReset().mockResolvedValue(undefined)
    mocks.navigate.mockReset()
    mocks.pauseWorkout.mockReset().mockResolvedValue(undefined)
    mocks.renameWorkout.mockReset().mockResolvedValue(undefined)
    mocks.reportError.mockReset()
    mocks.saveWorkoutAsTemplate.mockReset().mockResolvedValue(undefined)
    mocks.surface.mockReset()
    vi.mocked(useLiveQuery)
      .mockReset()
      .mockImplementation((query) => liveQueryResult(query as () => unknown) as never)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows loading while the workout query is unresolved', () => {
    workoutRow = undefined

    renderWorkout()

    expect(screen.getByText('Loading...')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Finish Workout' })).not.toBeInTheDocument()
  })

  it('finishes an incomplete workout with the workout id and opens its log', async () => {
    const confirmMock = vi.fn()
    vi.stubGlobal('confirm', confirmMock)
    const user = userEvent.setup()

    renderWorkout()

    expect(screen.getByText('1 exercises')).toBeVisible()
    expect(screen.getByText('0 kg volume')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Finish Workout' }))

    await waitFor(() => {
      expect(mocks.completeWorkout).toHaveBeenCalledWith(workout.id)
      expect(mocks.navigate).toHaveBeenCalledWith(`/log/${workout.id}`)
    })
    expect(mocks.completeWorkout).toHaveBeenCalledOnce()
    expect(confirmMock).not.toHaveBeenCalled()
  })

  it('reports a finish failure and keeps the finish action available', async () => {
    const error = new Error('storage unavailable')
    mocks.completeWorkout.mockRejectedValue(error)
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Finish Workout' }))

    await waitFor(() => {
      expect(mocks.reportError).toHaveBeenCalledWith(error, 'Could not finish workout')
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Finish Workout' })).toBeEnabled()
  })
})
