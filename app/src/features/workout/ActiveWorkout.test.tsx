// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLiveQuery } from 'dexie-react-hooks'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../db/db'
import type { ExerciseSet, Workout, WorkoutExercise } from '../../types'
import ActiveWorkout from './ActiveWorkout'

const mocks = vi.hoisted(() => ({
  completeWorkout: vi.fn(),
  deleteWorkout: vi.fn(),
  endRestForWorkout: vi.fn(),
  groupWorkoutExercises: vi.fn(),
  getExercise: vi.fn(),
  navigate: vi.fn(),
  pauseWorkout: vi.fn(),
  renameWorkout: vi.fn(),
  reportError: vi.fn(),
  saveWorkoutAsTemplate: vi.fn(),
  surface: vi.fn(),
  ungroupWorkoutExercises: vi.fn(),
  recentExerciseTimestampsById: new Map([['recent-bench', [1_700_000_000_000]]]),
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
  generationReasons: ['Built for Upper Day using the split and current recovery.'],
}

const completedWorkout: Workout = {
  ...workout,
  status: 'completed',
  startedAt: 2_000,
  completedAt: 2_000,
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

const secondWorkoutExercise: WorkoutExercise = {
  ...workoutExercise,
  id: 'workout-exercise-2',
  exerciseId: 'overhead-press',
  orderIndex: 1,
}

let workoutRow: Workout | undefined = workout
let workoutExerciseRows: WorkoutExercise[] = [workoutExercise]
let setRows: ExerciseSet[] = []
let workoutQueryState: 'ready' | 'loading' | 'missing' = 'ready'
let workoutIdParam: string | undefined = workout.id
let dataQueryState: 'ready' | 'loading-exercises' | 'null-sets' = 'ready'

vi.mock('react-router', () => ({
  useNavigate: () => mocks.navigate,
  useParams: () => ({ workoutId: workoutIdParam }),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('../../db/db', () => ({
  db: {
    exerciseSets: {
      where: vi.fn(() => ({
        anyOf: vi.fn(() => ({ toArray: vi.fn(() => []) })),
      })),
    },
    workoutExercises: {
      where: vi.fn(() => ({
        equals: vi.fn(() => ({ sortBy: vi.fn(() => []) })),
      })),
    },
    workouts: {
      get: vi.fn(() => undefined),
    },
  },
}))

vi.mock('../../db/content', () => ({
  getExercise: mocks.getExercise,
}))

vi.mock('../../db/operations', () => ({
  completeWorkout: (...args: unknown[]) => mocks.completeWorkout(...args),
  deleteWorkout: (...args: unknown[]) => mocks.deleteWorkout(...args),
  groupWorkoutExercises: (...args: unknown[]) => mocks.groupWorkoutExercises(...args),
  pauseWorkout: (...args: unknown[]) => mocks.pauseWorkout(...args),
  renameWorkout: (...args: unknown[]) => mocks.renameWorkout(...args),
  saveWorkoutAsTemplate: (...args: unknown[]) => mocks.saveWorkoutAsTemplate(...args),
  setSegmentsBySet: vi.fn(() => new Map()),
  ungroupWorkoutExercises: (...args: unknown[]) => mocks.ungroupWorkoutExercises(...args),
}))

vi.mock('../../ui/errors', () => ({
  reportError: (...args: unknown[]) => mocks.reportError(...args),
  surface: (...args: unknown[]) => mocks.surface(...args),
}))

/*
 * Mutable so tests can switch display units. It was a fixed kg literal, which is why the pounds
 * branch of the session volume had never rendered.
 */
const settingsMock = vi.hoisted(() => ({
  current: {
    id: 'singleton',
    units: 'kg' as 'kg' | 'lb',
    defaultRestSeconds: 90,
    bodyweightKg: 80,
    onboardingCompletedAt: null,
  },
}))

vi.mock('../../ui/hooks', () => ({
  useSettings: () => settingsMock.current,
  useRecentExerciseTimestamps: () => mocks.recentExerciseTimestampsById,
}))

vi.mock('./ExerciseLogCard', () => ({
  default: ({
    we,
    onSetLogged,
    canUpdateProgram,
    recentExerciseTimestampsById,
  }: {
    we: WorkoutExercise
    onSetLogged: (seconds?: number | null) => void
    canUpdateProgram?: boolean
    recentExerciseTimestampsById?: ReadonlyMap<string, readonly number[]>
  }) => (
    <div>
      <div>Exercise: {we.exerciseId}</div>
      <div>Recent replacement IDs: {[...(recentExerciseTimestampsById?.keys() ?? [])].join(',')}</div>
      {canUpdateProgram && <div>Program replacement updates enabled</div>}
      <button type="button" onClick={() => onSetLogged(we.restSeconds)}>Log mocked set</button>
    </div>
  ),
}))

vi.mock('./GuidedExerciseLogCard', () => ({
  default: ({
    we,
    onSetLogged,
    onPrevious,
    onNext,
    isFirst,
    isLast,
  }: {
    we: WorkoutExercise
    onSetLogged: (seconds?: number | null) => void
    onPrevious: () => void
    onNext: () => void
    isFirst: boolean
    isLast: boolean
  }) => (
    <div>
      <div>Guided exercise: {we.exerciseId}</div>
      <div>Logged sets: {setRows.filter((set) => set.workoutExerciseId === we.id && !set.isWarmup).length}</div>
      <button type="button" onClick={() => onSetLogged(we.restSeconds)}>Log mocked set</button>
      <button onClick={onPrevious} disabled={isFirst}>
        ← Previous exercise
      </button>
      <button onClick={onNext} disabled={isLast}>
        Next exercise →
      </button>
    </div>
  ),
}))

vi.mock('./ActivityLogCard', () => ({
  default: ({
    we,
    onSetLogged,
    onPrevious,
    onNext,
    isFirst,
    isLast,
  }: {
    we: WorkoutExercise
    onSetLogged: (seconds?: number | null) => void
    onPrevious?: () => void
    onNext?: () => void
    isFirst?: boolean
    isLast?: boolean
  }) => (
    <div>
      <div>Activity exercise: {we.exerciseId}</div>
      <button type="button" onClick={() => onSetLogged(we.restSeconds)}>Log mocked set</button>
      {onPrevious && onNext && (
        <>
          <button onClick={onPrevious} disabled={isFirst}>
            ← Previous exercise
          </button>
          <button onClick={onNext} disabled={isLast}>
            Next exercise →
          </button>
        </>
      )}
    </div>
  ),
}))

vi.mock('../../lib/restSession', () => ({ endRestForWorkout: mocks.endRestForWorkout }))

vi.mock('./RestTimer', () => ({
  default: ({ seconds, workoutId }: { seconds: number; workoutId: string }) => (
    <div data-testid="rest-timer" data-seconds={seconds} data-workout-id={workoutId} />
  ),
}))

function liveQueryResult(query: () => unknown, defaultResult?: unknown) {
  // Execute the production query callbacks even though this test double supplies deterministic
  // rows below. This keeps their route-id and null-loading guards observable through the screen.
  void query()
  const source = String(query)
  if (source.includes('db.workouts.get')) {
    if (workoutQueryState === 'loading') return defaultResult
    return workoutQueryState === 'missing' ? undefined : workoutRow
  }
  if (source.includes('db.workoutExercises.where')) {
    return dataQueryState === 'loading-exercises' ? undefined : workoutExerciseRows
  }
  if (source.includes('db.exerciseSets.where')) {
    return dataQueryState === 'loading-exercises'
      ? setRows
      : dataQueryState === 'null-sets'
        ? null
        : setRows
  }
  if (source.includes('setSegmentsBySet')) return new Map()
  return undefined
}

function renderWorkout() {
  return render(<ActiveWorkout />)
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
    loggedAt: 3_000,
    ...overrides,
  }
}

function guidedToggle() {
  const toggleRegion = screen.getByText('Guided mode').parentElement?.parentElement
  if (!toggleRegion) throw new Error('Guided mode controls were not rendered')
  return within(toggleRegion).getByRole('button')
}

function fireRapidDoubleClick(button: HTMLElement) {
  act(() => {
    fireEvent.click(button)
    fireEvent.click(button)
  })
}

describe('ActiveWorkout finish flow', () => {
  beforeEach(() => {
    workoutRow = workout
    workoutIdParam = workout.id
    workoutExerciseRows = [workoutExercise]
    setRows = []
    workoutQueryState = 'ready'
    dataQueryState = 'ready'
    mocks.completeWorkout.mockReset().mockResolvedValue(undefined)
    mocks.deleteWorkout.mockReset().mockResolvedValue(undefined)
    mocks.groupWorkoutExercises.mockReset().mockResolvedValue(3)
    mocks.getExercise.mockReset().mockReturnValue(undefined)
    mocks.navigate.mockReset()
    mocks.pauseWorkout.mockReset().mockResolvedValue(undefined)
    mocks.renameWorkout.mockReset().mockResolvedValue(undefined)
    mocks.reportError.mockReset()
    mocks.saveWorkoutAsTemplate.mockReset().mockResolvedValue(undefined)
    mocks.surface.mockReset()
    mocks.ungroupWorkoutExercises.mockReset().mockResolvedValue(undefined)
    vi.mocked(db.workouts.get).mockClear()
    vi.mocked(db.workoutExercises.where).mockClear()
    vi.mocked(db.exerciseSets.where).mockClear()
    vi.mocked(useLiveQuery)
      .mockReset()
      .mockImplementation((query, _deps, defaultResult) =>
        liveQueryResult(query as () => unknown, defaultResult) as never)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows loading while the workout query is unresolved', () => {
    workoutQueryState = 'loading'

    renderWorkout()

    expect(screen.getByRole('status', { name: 'Loading active workout' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Finish workout' })).not.toBeInTheDocument()
    expect(db.workouts.get).toHaveBeenCalledWith(workout.id)
    expect(db.workoutExercises.where).toHaveBeenCalledWith('workoutId')
  })

  it('shows a recoverable not-found state after the workout query resolves without a row', () => {
    workoutQueryState = 'missing'

    renderWorkout()

    expect(screen.getByText('Workout not found')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Open Workout Home' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Finish workout' })).not.toBeInTheDocument()
  })

  it('keeps the rendered screen in loading state while exercise data is unresolved', () => {
    dataQueryState = 'loading-exercises'

    renderWorkout()

    expect(screen.getByRole('status', { name: 'Loading active workout' })).toBeVisible()
    expect(screen.queryByText('Workout rest override')).not.toBeInTheDocument()
  })

  it('renders null set data as an empty, guided session and shows both pending-set dialogs', async () => {
    dataQueryState = 'null-sets'
    workoutRow = { ...workout, generationReasons: undefined }
    const user = userEvent.setup()

    renderWorkout()

    expect(screen.getByText('0 kg volume')).toBeVisible()
    expect(screen.queryByText('Why this workout?', { exact: true })).not.toBeInTheDocument()

    await user.click(guidedToggle())
    expect(screen.getByText('Exercise 1 of 1')).toBeVisible()
    expect(screen.getByText('Guided exercise: bench-press')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Finish workout' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Checking logged sets...')
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))

    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Checking logged sets...')
    await user.click(screen.getByRole('button', { name: 'Keep workout' }))
  })

  it('uses an empty route id for the rendered rest timer fallback', () => {
    workoutIdParam = undefined

    renderWorkout()

    expect(screen.getByTestId('rest-timer')).toHaveAttribute('data-workout-id', '')
    expect(db.workouts.get).not.toHaveBeenCalled()
    expect(db.workoutExercises.where).not.toHaveBeenCalled()
  })

  it('shows the generator context for the active session', async () => {
    const user = userEvent.setup()
    renderWorkout()

    await user.click(screen.getByText('Why this workout?', { exact: true }))

    expect(screen.getByText('Built for Upper Day using the split and current recovery.')).toBeVisible()
  })

  it('gives the active workout a page heading even though its title is an editable field', () => {
    renderWorkout()

    expect(screen.getByRole('heading', { level: 1, name: /^Active workout: / })).toBeInTheDocument()
  })

  it('passes recent exercise history into standard replacement cards', () => {
    renderWorkout()

    expect(screen.getByText('Recent replacement IDs: recent-bench')).toBeVisible()
  })

  it('enables the future-program update choice only for a linked program session', () => {
    workoutRow = {
      ...workout,
      source: 'program',
      programId: 'program-1',
      programTemplateId: 'template-1',
    }

    renderWorkout()

    expect(screen.getByText('Program replacement updates enabled')).toBeVisible()
  })

  it('applies a transient session rest override and can restore exercise targets', async () => {
    const user = userEvent.setup()

    renderWorkout()

    expect(screen.getByTestId('rest-timer')).toHaveAttribute('data-seconds', '90')
    // Collapsed by default so the first exercise stays on screen; the summary shows the active rest.
    const restPanel = screen.getByRole('group', { name: 'Workout rest settings' })
    expect(restPanel).not.toHaveAttribute('open')
    expect(within(restPanel).getByText('Exercise targets')).toBeInTheDocument()
    await user.click(within(restPanel).getByText('Rest between sets'))
    expect(restPanel).toHaveAttribute('open')
    await user.click(screen.getByRole('button', { name: 'Apply rest override' }))
    expect(screen.getByText(/Using each exercise's rest target/)).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.type(screen.getByRole('spinbutton', { name: 'Workout rest override (seconds)' }), '45')
    await user.click(screen.getByRole('button', { name: 'Apply rest override' }))

    expect(screen.getByText(/Subsequent non-warm-up sets use 45 seconds/)).toBeVisible()
    expect(within(restPanel).getByText('45 s override')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Log mocked set' }))
    await waitFor(() => expect(screen.getByTestId('rest-timer')).toHaveAttribute('data-seconds', '45'))

    await user.click(screen.getByRole('button', { name: 'Use exercise rest targets' }))
    await user.click(screen.getByRole('button', { name: 'Log mocked set' }))
    await waitFor(() => expect(screen.getByTestId('rest-timer')).toHaveAttribute('data-seconds', '90'))
  })

  it('reports an invalid rest override without changing the workout', async () => {
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByText('Rest between sets'))
    await user.type(screen.getByRole('spinbutton', { name: 'Workout rest override (seconds)' }), '-1')
    await user.click(screen.getByRole('button', { name: 'Apply rest override' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a non-negative number of seconds')
    expect(screen.getByText(/Using each exercise's rest target/)).toBeVisible()
    expect(screen.getByTestId('rest-timer')).toHaveAttribute('data-seconds', '90')
  })

  it('uses the Settings rest default when the logged callback has no exercise target', async () => {
    workoutExerciseRows = [{ ...workoutExercise, restSeconds: null }]
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Log mocked set' }))

    await waitFor(() => expect(screen.getByTestId('rest-timer')).toHaveAttribute('data-seconds', '90'))
  })

  it('finishes an incomplete workout with the workout id and opens its log', async () => {
    const user = userEvent.setup()

    renderWorkout()

    expect(screen.getByText('1 exercise')).toBeVisible()
    expect(screen.getByText('0 kg volume')).toBeVisible()

    const finishTrigger = screen.getByRole('button', { name: 'Finish workout' })
    finishTrigger.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('dialog')).toHaveTextContent('No working sets are logged.')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep editing' }))
    expect(mocks.completeWorkout).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Confirm finish' }))

    await waitFor(() => {
      expect(mocks.completeWorkout).toHaveBeenCalledWith(workout.id)
      expect(mocks.navigate).toHaveBeenCalledWith(`/log/${workout.id}`)
    })
    expect(mocks.completeWorkout).toHaveBeenCalledOnce()
    // A rest still running must not alert after the workout is finished.
    expect(mocks.endRestForWorkout).toHaveBeenCalledWith(workout.id)
  })

  it('closes the finish confirmation with Escape and returns focus to its trigger', async () => {
    const user = userEvent.setup()
    renderWorkout()

    const finishTrigger = screen.getByRole('button', { name: 'Finish workout' })
    await user.click(finishTrigger)
    fireEvent.keyDown(document, { key: 'Enter' })
    expect(screen.getByRole('dialog')).toBeVisible()
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(finishTrigger)
  })

  it('does not focus a confirmation trigger that was removed before closing', async () => {
    const user = userEvent.setup()
    renderWorkout()

    const finishTrigger = screen.getByRole('button', { name: 'Finish workout' })
    const focusSpy = vi.spyOn(finishTrigger, 'focus')
    await user.click(finishTrigger)
    focusSpy.mockClear()
    finishTrigger.remove()
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(focusSpy).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(finishTrigger)
  })

  it('summarizes logged working sets and lets the user keep editing', async () => {
    workoutExerciseRows = [workoutExercise, secondWorkoutExercise]
    setRows = [
      makeSet({ id: 'working-1' }),
      makeSet({ id: 'warmup-1', isWarmup: true }),
      makeSet({ id: 'working-2', workoutExerciseId: secondWorkoutExercise.id, setIndex: 1 }),
    ]
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Finish workout' }))

    expect(screen.getByRole('dialog')).toHaveTextContent(
      '2 working sets across 2 exercises will be saved to history.',
    )
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(mocks.completeWorkout).not.toHaveBeenCalled()
  })

  it('warns when only warm-ups are logged and still allows explicit finish', async () => {
    setRows = [makeSet({ id: 'warmup-only', isWarmup: true })]
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Finish workout' }))

    expect(screen.getByRole('dialog')).toHaveTextContent('No working sets are logged.')
    expect(screen.getByRole('dialog')).toHaveTextContent('warm-ups do not count as working sets')
    await user.click(screen.getByRole('button', { name: 'Confirm finish' }))

    await waitFor(() => expect(mocks.completeWorkout).toHaveBeenCalledWith(workout.id))
  })

  it('uses singular discard and finish copy for one logged working set', async () => {
    setRows = [makeSet({ id: 'working-1' })]
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Finish workout' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('1 working set across 1 exercise will be saved to history.')
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))

    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('1 logged set, including warm-ups')
    await user.click(screen.getByRole('button', { name: 'Keep workout' }))
  })

  it('counts mixed strength and activity source rows in the finish summary', async () => {
    workoutExerciseRows = [
      workoutExercise,
      { ...secondWorkoutExercise, exerciseId: 'treadmill', targetReps: null, targetDurationS: 30 },
    ]
    setRows = [
      makeSet({ id: 'strength-set' }),
      makeSet({ id: 'activity-set', workoutExerciseId: secondWorkoutExercise.id, reps: null, weightKg: null, durationS: 30 }),
    ]
    mocks.getExercise.mockImplementation((id: string) => ({ category: id === 'treadmill' ? 'cardio' : 'strength' }))
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Finish workout' }))

    expect(screen.getByRole('dialog')).toHaveTextContent('2 working sets across 2 exercises will be saved to history.')
  })

  it('requires explicit discard confirmation and keeps the session when canceled', async () => {
    setRows = [makeSet({ id: 'working-1' }), makeSet({ id: 'warmup-1', isWarmup: true })]
    const user = userEvent.setup()

    renderWorkout()
    const discardTrigger = screen.getByRole('button', { name: 'Discard' })
    discardTrigger.focus()
    await user.keyboard('{Enter}')

    expect(screen.getByRole('dialog')).toHaveTextContent(
      '2 logged sets, including warm-ups, and this workout will be permanently removed from this device.',
    )
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep workout' }))
    expect(mocks.deleteWorkout).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Keep workout' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(mocks.deleteWorkout).not.toHaveBeenCalled()
  })

  it('closes the discard confirmation with Escape and returns focus to its trigger', async () => {
    const user = userEvent.setup()
    renderWorkout()

    const discardTrigger = screen.getByRole('button', { name: 'Discard' })
    await user.click(discardTrigger)
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(discardTrigger)
  })

  it('guards discard confirmation against double taps', async () => {
    let resolveDelete: (() => void) | undefined
    mocks.deleteWorkout.mockImplementation(
      () => new Promise<void>((resolve) => {
        resolveDelete = resolve
      }),
    )
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    const discardButton = screen.getByRole('button', { name: 'Discard workout' })
    fireRapidDoubleClick(discardButton)

    expect(mocks.deleteWorkout).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Discarding...' })).toBeDisabled()

    resolveDelete?.()
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/'))
  })

  it('guards the confirmation action against double taps', async () => {
    let resolveCompletion: (() => void) | undefined
    mocks.completeWorkout.mockImplementation(
      () => new Promise<void>((resolve) => {
        resolveCompletion = resolve
      }),
    )
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Finish workout' }))
    const confirmButton = screen.getByRole('button', { name: 'Confirm finish' })
    fireRapidDoubleClick(confirmButton)

    expect(mocks.completeWorkout).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Finishing...' })).toBeDisabled()
    expect(document.activeElement).toBe(screen.getByRole('dialog'))

    resolveCompletion?.()
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith(`/log/${workout.id}`))
  })

  it('pauses the session and returns to Workout Home', async () => {
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Pause workout' }))

    await waitFor(() => {
      expect(mocks.pauseWorkout).toHaveBeenCalledWith(workout.id)
      expect(mocks.navigate).toHaveBeenCalledWith('/')
    })
  })

  it('guards pause against double taps while keeping the session recoverable', async () => {
    let resolvePause: (() => void) | undefined
    mocks.pauseWorkout.mockImplementation(
      () => new Promise<void>((resolve) => {
        resolvePause = resolve
      }),
    )
    renderWorkout()
    const pauseButton = screen.getByRole('button', { name: 'Pause workout' })
    fireRapidDoubleClick(pauseButton)

    expect(mocks.pauseWorkout).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Pausing workout...' })).toBeDisabled()
    resolvePause?.()
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/'))
  })

  it('keeps a completed backfill in history while offering a done-editing return', async () => {
    workoutRow = completedWorkout
    const user = userEvent.setup()

    renderWorkout()

    expect(screen.getByRole('button', { name: 'Done editing' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Finish workout' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pause workout' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Discard' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Done editing' }))

    expect(mocks.completeWorkout).not.toHaveBeenCalled()
    expect(mocks.pauseWorkout).not.toHaveBeenCalled()
    expect(mocks.navigate).toHaveBeenCalledWith(`/log/${completedWorkout.id}`)
  })

  it('reports a finish failure and keeps the finish action available', async () => {
    const error = new Error('storage unavailable')
    mocks.completeWorkout.mockRejectedValue(error)
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Finish workout' }))
    await user.click(screen.getByRole('button', { name: 'Confirm finish' }))

    await waitFor(() => {
      expect(mocks.reportError).toHaveBeenCalledWith(
        error,
        'Could not finish workout',
        expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
      )
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Confirm finish' })).toBeEnabled()
  })

  it('reports a discard failure and keeps the confirmation retryable', async () => {
    const error = new Error('storage unavailable')
    mocks.deleteWorkout.mockRejectedValue(error)
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    await user.click(screen.getByRole('button', { name: 'Discard workout' }))

    await waitFor(() => {
      expect(mocks.reportError).toHaveBeenCalledWith(
        error,
        'Could not discard workout',
        expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
      )
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Discard workout' })).toBeEnabled()
    expect(screen.getByRole('dialog')).toBeVisible()
  })

  it('reports a template-save failure while leaving the active session available', async () => {
    const error = new Error('storage unavailable')
    mocks.saveWorkoutAsTemplate.mockRejectedValue(error)
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Save as template' }))

    await waitFor(() => {
      expect(mocks.reportError).toHaveBeenCalledWith(
        error,
        'Could not save template',
        expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
      )
    })
    expect(screen.getByRole('button', { name: 'Save as template' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Finish workout' })).toBeVisible()
    expect(mocks.navigate).not.toHaveBeenCalled()
  })

  it('confirms a successful template save in the rendered screen', async () => {
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Save as template' }))

    await waitFor(() => expect(mocks.saveWorkoutAsTemplate).toHaveBeenCalledWith(workout.id))
    expect(screen.getByText('Saved to your templates')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Save as template' })).toBeEnabled()
  })

  it('guards a pending template save against a second rendered click', async () => {
    let resolveSave: (() => void) | undefined
    mocks.saveWorkoutAsTemplate.mockImplementation(
      () => new Promise<void>((resolve) => {
        resolveSave = resolve
      }),
    )
    renderWorkout()
    const saveButton = screen.getByRole('button', { name: 'Save as template' })
    fireRapidDoubleClick(saveButton)

    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()
    expect(mocks.saveWorkoutAsTemplate).toHaveBeenCalledOnce()

    resolveSave?.()
    await waitFor(() => expect(screen.getByText('Saved to your templates')).toBeVisible())
  })

  it('switches between the standard all-exercise view and guided mode', async () => {
    workoutExerciseRows = [workoutExercise, secondWorkoutExercise]
    const user = userEvent.setup()

    renderWorkout()

    expect(screen.getByText('Exercise: bench-press')).toBeVisible()
    expect(screen.getByText('Exercise: overhead-press')).toBeVisible()
    expect(screen.queryByText('Guided exercise: bench-press')).not.toBeInTheDocument()

    expect(screen.getByRole('button', { name: 'Enable guided mode' })).toHaveAttribute('aria-pressed', 'false')
    // The pill track must be a child span: touch CSS forces every button to 44x44, which would
    // turn a button-as-track into a circle.
    const guidedTrack = within(screen.getByRole('button', { name: 'Enable guided mode' })).getByTestId('guided-mode-track')
    expect(guidedTrack.tagName).toBe('SPAN')
    expect(guidedTrack).toHaveClass('h-6', 'w-11', 'rounded-full')

    await user.click(guidedToggle())

    expect(screen.getByText('Exercise 1 of 2')).toBeVisible()
    expect(screen.getByText('The final prescribed set or round advances automatically.')).toBeVisible()
    expect(screen.getByText('Guided exercise: bench-press')).toBeVisible()
    expect(screen.queryByText('Exercise: bench-press')).not.toBeInTheDocument()
    expect(screen.queryByText('Exercise: overhead-press')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Disable guided mode' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(guidedToggle())

    expect(screen.queryByText('Exercise 1 of 2')).not.toBeInTheDocument()
    expect(screen.getByText('Exercise: bench-press')).toBeVisible()
    expect(screen.getByText('Exercise: overhead-press')).toBeVisible()
  })

  it('renders separated superset members as one alternating execution block', () => {
    workoutExerciseRows = [
      { ...workoutExercise, exerciseId: 'press-a', supersetGroup: 1, orderIndex: 0 },
      { ...secondWorkoutExercise, exerciseId: 'standalone', supersetGroup: null, orderIndex: 1 },
      { ...workoutExercise, id: 'workout-exercise-3', exerciseId: 'row-b', supersetGroup: 1, orderIndex: 2 },
    ]

    renderWorkout()

    const block = screen.getByRole('region', { name: 'Superset S1' })
    expect(within(block).getByText('Superset S1')).toBeVisible()
    expect(within(block).getByText('Alternate one set of each')).toBeVisible()
    expect(within(block).getAllByText(/Exercise:/).map((item) => item.textContent)).toEqual([
      'Exercise: press-a',
      'Exercise: row-b',
    ])
    expect(screen.getByText('Exercise: standalone')).toBeVisible()
  })

  it('labels a three-member execution block as a circuit', () => {
    workoutExerciseRows = [
      { ...workoutExercise, exerciseId: 'press-a', supersetGroup: 1, orderIndex: 0 },
      { ...secondWorkoutExercise, exerciseId: 'legs-b', supersetGroup: 1, orderIndex: 1 },
      { ...workoutExercise, id: 'workout-exercise-3', exerciseId: 'core-c', supersetGroup: 1, orderIndex: 2 },
    ]

    renderWorkout()

    const block = screen.getByRole('region', { name: 'Circuit S1' })
    expect(within(block).getByText('Circuit S1')).toBeVisible()
    expect(within(block).getByText('Complete one round in order')).toBeVisible()
    expect(within(block).getAllByText(/Exercise:/)).toHaveLength(3)
  })

  it('groups selected strength slots and can ungroup an existing group', async () => {
    workoutExerciseRows = [workoutExercise, secondWorkoutExercise]
    mocks.getExercise.mockImplementation((id: string) => ({
      id,
      name: id === 'bench-press' ? 'Bench Press' : 'Overhead Press',
      category: 'strength',
    }))
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Edit supersets' }))
    await user.click(screen.getByRole('button', { name: 'Select Bench Press for superset' }))
    await user.click(screen.getByRole('button', { name: 'Select Bench Press for superset' }))
    expect(screen.getByRole('button', { name: 'Select Bench Press for superset' })).toHaveAttribute('aria-pressed', 'false')
    await user.click(screen.getByRole('button', { name: 'Select Bench Press for superset' }))
    await user.click(screen.getByRole('button', { name: 'Select Overhead Press for superset' }))
    await user.click(screen.getByRole('button', { name: 'Group selected exercises' }))

    await waitFor(() => {
      expect(mocks.groupWorkoutExercises).toHaveBeenCalledWith(workout.id, [
        workoutExercise.id,
        secondWorkoutExercise.id,
      ])
    })
    expect(screen.getByRole('status')).toHaveTextContent('Superset S3 created.')

    workoutExerciseRows = [
      { ...workoutExercise, supersetGroup: 3 },
      { ...secondWorkoutExercise, supersetGroup: 3 },
    ]
    await user.click(screen.getByRole('button', { name: 'Close superset editor' }))
    await user.click(screen.getByRole('button', { name: 'Edit supersets' }))
    await user.click(screen.getByRole('button', { name: 'Ungroup S3' }))

    await waitFor(() => {
      expect(mocks.ungroupWorkoutExercises).toHaveBeenCalledWith(workout.id, 3)
    })
  })

  it('guards grouping and ungrouping while each superset operation is pending', async () => {
    workoutExerciseRows = [workoutExercise, secondWorkoutExercise]
    mocks.getExercise.mockImplementation((id: string) => ({
      id,
      name: id === 'bench-press' ? 'Bench Press' : 'Overhead Press',
      category: 'strength',
    }))
    let resolveGroup: (() => void) | undefined
    mocks.groupWorkoutExercises.mockImplementation(
      () => new Promise<number>((resolve) => {
        resolveGroup = () => resolve(3)
      }),
    )
    const user = userEvent.setup()
    const view = renderWorkout()

    await user.click(screen.getByRole('button', { name: 'Edit supersets' }))
    await user.click(screen.getByRole('button', { name: 'Select Bench Press for superset' }))
    await user.click(screen.getByRole('button', { name: 'Select Overhead Press for superset' }))
    const groupButton = screen.getByRole('button', { name: 'Group selected exercises' })
    fireRapidDoubleClick(groupButton)

    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()
    expect(mocks.groupWorkoutExercises).toHaveBeenCalledOnce()

    resolveGroup?.()
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Superset S3 created.'))

    workoutExerciseRows = [
      { ...workoutExercise, supersetGroup: 3 },
      { ...secondWorkoutExercise, supersetGroup: 3 },
    ]
    view.rerender(<ActiveWorkout />)
    await user.click(screen.getByRole('button', { name: 'Close superset editor' }))
    await user.click(screen.getByRole('button', { name: 'Edit supersets' }))

    let resolveUngroup: (() => void) | undefined
    mocks.ungroupWorkoutExercises.mockImplementation(
      () => new Promise<void>((resolve) => {
        resolveUngroup = resolve
      }),
    )
    const ungroupButton = screen.getByRole('button', { name: 'Ungroup S3' })
    fireRapidDoubleClick(ungroupButton)
    expect(mocks.ungroupWorkoutExercises).toHaveBeenCalledOnce()

    resolveUngroup?.()
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Superset S3 ungrouped.'))
  })

  it('keeps warm-up-planned slots out of the manual superset editor', async () => {
    workoutExerciseRows = [
      { ...workoutExercise, warmupSets: [{ reps: 5, weightKg: 40 }] },
      secondWorkoutExercise,
    ]
    mocks.getExercise.mockImplementation((id: string) => ({
      id,
      name: id === 'bench-press' ? 'Bench Press' : 'Overhead Press',
      category: 'strength',
    }))
    const user = userEvent.setup()

    renderWorkout()
    await user.click(screen.getByRole('button', { name: 'Edit supersets' }))

    expect(screen.getByRole('button', { name: 'Bench Press cannot be grouped' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Select Overhead Press for superset' })).toBeEnabled()
    expect(screen.getByText(/warm-up plans stay separate/i)).toBeVisible()
  })

  it('opens and closes the superset editor from the keyboard', async () => {
    const user = userEvent.setup()
    renderWorkout()

    const trigger = screen.getByRole('button', { name: 'Edit supersets' })
    trigger.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('region', { name: 'Edit supersets' })).toBeVisible()
    expect(document.activeElement).toBe(trigger)

    await user.keyboard('{Enter}')
    expect(screen.queryByRole('region', { name: 'Edit supersets' })).not.toBeInTheDocument()
    expect(document.activeElement).toBe(trigger)
  })

  it('keeps guided navigation on the superset execution order', async () => {
    workoutExerciseRows = [
      { ...workoutExercise, exerciseId: 'press-a', supersetGroup: 1, orderIndex: 0 },
      { ...secondWorkoutExercise, exerciseId: 'standalone', supersetGroup: null, orderIndex: 1 },
      { ...workoutExercise, id: 'workout-exercise-3', exerciseId: 'row-b', supersetGroup: 1, orderIndex: 2 },
    ]
    const user = userEvent.setup()

    renderWorkout()
    await user.click(guidedToggle())
    expect(screen.getByText('Guided exercise: press-a')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Next exercise →' }))

    expect(screen.getByText('Exercise 2 of 3')).toBeVisible()
    expect(screen.getByText('Guided exercise: row-b')).toBeVisible()
    expect(screen.queryByText('Guided exercise: standalone')).not.toBeInTheDocument()
  })

  it('steps through guided exercises and disables navigation at each end', async () => {
    workoutExerciseRows = [workoutExercise, secondWorkoutExercise]
    const user = userEvent.setup()

    renderWorkout()
    await user.click(guidedToggle())

    expect(screen.getByRole('button', { name: '← Previous exercise' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next exercise →' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Next exercise →' }))

    expect(screen.getByText('Exercise 2 of 2')).toBeVisible()
    expect(screen.getByText('Guided exercise: overhead-press')).toBeVisible()
    expect(screen.queryByText('Guided exercise: bench-press')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '← Previous exercise' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Next exercise →' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: '← Previous exercise' }))

    expect(screen.getByText('Exercise 1 of 2')).toBeVisible()
    expect(screen.getByText('Guided exercise: bench-press')).toBeVisible()
    expect(screen.getByRole('button', { name: '← Previous exercise' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next exercise →' })).toBeEnabled()
  })

  it('initializes from source rows and returns to the first untouched slot after a skipped route reload', async () => {
    workoutExerciseRows = [
      { ...workoutExercise, targetSets: 1 },
      { ...secondWorkoutExercise, targetSets: 1 },
      { ...workoutExercise, id: 'workout-exercise-3', exerciseId: 'deadlift', orderIndex: 2, targetSets: 1 },
    ]
    setRows = [makeSet({ id: 'completed-first', workoutExerciseId: workoutExercise.id })]
    const user = userEvent.setup()

    const view = renderWorkout()
    await user.click(guidedToggle())
    expect(screen.getByText('Exercise 2 of 3')).toBeVisible()
    expect(screen.getByText('Guided exercise: overhead-press')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Next exercise →' }))
    expect(screen.getByText('Guided exercise: deadlift')).toBeVisible()

    view.unmount()
    renderWorkout()
    await user.click(guidedToggle())

    expect(screen.getByText('Exercise 2 of 3')).toBeVisible()
    expect(screen.getByText('Guided exercise: overhead-press')).toBeVisible()
    expect(screen.queryByText('Guided exercise: deadlift')).not.toBeInTheDocument()
  })

  it('advances the guided cursor when newly logged source rows complete a slot', async () => {
    workoutExerciseRows = [
      { ...workoutExercise, targetSets: 1 },
      { ...secondWorkoutExercise, targetSets: 1 },
    ]
    const user = userEvent.setup()
    const view = renderWorkout()

    await user.click(guidedToggle())
    expect(screen.getByText('Exercise 1 of 2')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Log mocked set' }))

    setRows = [makeSet({ id: 'newly-logged', workoutExerciseId: workoutExercise.id })]
    view.rerender(<ActiveWorkout />)

    await waitFor(() => {
      expect(screen.getByText('Exercise 2 of 2')).toBeVisible()
      expect(screen.getByText('Guided exercise: overhead-press')).toBeVisible()
    })
  })

  it('starts completed sessions at the last editable execution slot and retains prior set history', async () => {
    workoutRow = completedWorkout
    workoutExerciseRows = [
      { ...workoutExercise, targetSets: 1 },
      { ...secondWorkoutExercise, targetSets: 1 },
    ]
    setRows = [
      makeSet({ id: 'completed-first', workoutExerciseId: workoutExercise.id }),
      makeSet({ id: 'completed-second', workoutExerciseId: secondWorkoutExercise.id }),
    ]
    const user = userEvent.setup()

    const view = renderWorkout()
    await user.click(guidedToggle())
    expect(screen.getByText('Exercise 2 of 2')).toBeVisible()
    expect(screen.getByText('Guided exercise: overhead-press')).toBeVisible()

    await user.click(screen.getByRole('button', { name: '← Previous exercise' }))
    expect(screen.getByText('Guided exercise: bench-press')).toBeVisible()
    expect(screen.getByText('Logged sets: 1')).toBeVisible()

    view.unmount()
    renderWorkout()
    await user.click(guidedToggle())
    expect(screen.getByText('Exercise 2 of 2')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '← Previous exercise' }))
    expect(screen.getByText('Logged sets: 1')).toBeVisible()
  })

  it('preserves the source-derived cursor and logged history across pause and resume', async () => {
    workoutExerciseRows = [
      { ...workoutExercise, targetSets: 1 },
      { ...secondWorkoutExercise, targetSets: 1 },
    ]
    setRows = [makeSet({ id: 'paused-first', workoutExerciseId: workoutExercise.id })]
    const user = userEvent.setup()

    const view = renderWorkout()
    await user.click(guidedToggle())
    expect(screen.getByText('Guided exercise: overhead-press')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Pause workout' }))

    await waitFor(() => {
      expect(mocks.pauseWorkout).toHaveBeenCalledWith(workout.id)
      expect(mocks.navigate).toHaveBeenCalledWith('/')
    })

    workoutRow = { ...workout, status: 'planned' }
    view.unmount()
    renderWorkout()
    await user.click(guidedToggle())

    expect(screen.getByText('Guided exercise: overhead-press')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '← Previous exercise' }))
    expect(screen.getByText('Logged sets: 1')).toBeVisible()
  })

  it('keeps mixed strength and activity slots in one source-derived guided sequence', async () => {
    workoutExerciseRows = [
      { ...workoutExercise, targetSets: 1 },
      { ...secondWorkoutExercise, exerciseId: 'treadmill', targetSets: 1, targetReps: null, targetDurationS: 30 },
      { ...workoutExercise, id: 'workout-exercise-3', exerciseId: 'row', orderIndex: 2, targetSets: 1 },
    ]
    setRows = [
      makeSet({ id: 'strength-set', workoutExerciseId: workoutExercise.id }),
      makeSet({ id: 'activity-set', workoutExerciseId: secondWorkoutExercise.id, durationS: 30 }),
    ]
    mocks.getExercise.mockImplementation((id: string) => ({ category: id === 'treadmill' ? 'cardio' : 'strength' }))
    const user = userEvent.setup()

    renderWorkout()
    await user.click(guidedToggle())

    expect(screen.getByText('Exercise 3 of 3')).toBeVisible()
    expect(screen.getByText('Guided exercise: row')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '← Previous exercise' }))
    expect(screen.getByText('Activity exercise: treadmill')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '← Previous exercise' }))
    expect(screen.getByText('Logged sets: 1')).toBeVisible()
  })

  it('handles empty and malformed execution rows without losing valid source order', async () => {
    workoutExerciseRows = []
    const user = userEvent.setup()
    const emptyView = renderWorkout()

    expect(screen.queryByRole('button', { name: 'Enable guided mode' })).not.toBeInTheDocument()
    emptyView.unmount()

    workoutExerciseRows = [
      { ...workoutExercise, id: 'invalid-order', exerciseId: 'invalid-order', orderIndex: Number.NaN, targetSets: 1 },
      { ...secondWorkoutExercise, exerciseId: 'first-valid', orderIndex: 1, targetSets: 1 },
    ]
    renderWorkout()
    await user.click(guidedToggle())

    expect(screen.getByText('Exercise 1 of 2')).toBeVisible()
    expect(screen.getByText('Guided exercise: first-valid')).toBeVisible()
  })

  it('routes cardio slots through the activity card in standard and guided views', async () => {
    workoutExerciseRows = [{ ...workoutExercise, exerciseId: 'treadmill' }]
    mocks.getExercise.mockReturnValue({ category: 'cardio' })
    const user = userEvent.setup()

    renderWorkout()

    expect(screen.getByText('Activity exercise: treadmill')).toBeVisible()
    expect(screen.queryByText('Exercise: treadmill')).not.toBeInTheDocument()

    await user.click(guidedToggle())

    expect(screen.getByText('Activity exercise: treadmill')).toBeVisible()
    expect(screen.queryByText('Guided exercise: treadmill')).not.toBeInTheDocument()
  })

  it('routes generated strength timed intervals through the activity card', async () => {
    workoutExerciseRows = [{
      ...workoutExercise,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 30,
      exerciseId: 'plank',
    }]
    mocks.getExercise.mockReturnValue({ category: 'strength' })
    const user = userEvent.setup()

    renderWorkout()

    expect(screen.getByText('Activity exercise: plank')).toBeVisible()
    expect(screen.queryByText('Exercise: plank')).not.toBeInTheDocument()

    await user.click(guidedToggle())

    expect(screen.getByText('Activity exercise: plank')).toBeVisible()
    expect(screen.queryByText('Guided exercise: plank')).not.toBeInTheDocument()
  })
})

/*
 * Closes the last of task 501's kg-only files. Note the existing volume assertion is "0 kg volume":
 * zero converts to zero, so it could never tell a converted value from a relabelled one. This uses
 * a real logged set so the two answers differ.
 */
describe('ActiveWorkout session volume in pounds', () => {
  afterEach(() => {
    settingsMock.current.units = 'kg'
    setRows = []
  })

  it('converts the session volume into the unit being displayed', () => {
    settingsMock.current.units = 'lb'
    setRows = [makeSet({ reps: 8, weightKg: 100 })]

    renderWorkout()

    // 8 x 100 kg is 800 kg, which is 1,764 lb.
    expect(screen.getByText('1,764 lb volume')).toBeVisible()
    expect(screen.queryByText('800 lb volume')).toBeNull()
  })
})
