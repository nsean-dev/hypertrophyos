// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import { getExercise } from '../../db/content'
import { estimateRepMaxes, findPRSetIds, setEst1RM } from '../../engines/strength'
import { summarizeExerciseHistory } from '../../lib/exerciseHistory'
import { recommendProgression } from '../../engines/progression'
import { useExercise1RMSeries, usePlanConfig, useSettings } from '../../ui/hooks'
import type { Exercise, ExerciseSet, PlanConfig, Settings, SetSegment, WorkoutExercise } from '../../types'
import { loadExerciseHistorySnapshot, type ExerciseHistorySession } from './exerciseHistorySnapshot'
import ExerciseHistory from './ExerciseHistory'

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  exerciseId: 'bench-press' as string | undefined,
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('react-router', () => ({
  useNavigate: () => mocks.navigate,
  useParams: () => ({ exerciseId: mocks.exerciseId }),
}))

vi.mock('./exerciseHistorySnapshot', () => ({
  loadExerciseHistorySnapshot: vi.fn(),
}))

vi.mock('../../db/content', () => ({
  getExercise: vi.fn(),
}))

vi.mock('../../lib/exerciseHistory', () => ({
  summarizeExerciseHistory: vi.fn(),
}))

vi.mock('../../ui/hooks', () => ({
  useSettings: vi.fn(),
  useExercise1RMSeries: vi.fn(),
  usePlanConfig: vi.fn(),
}))

vi.mock('../../ui/TrendChart', () => ({
  default: ({ title }: { title: string }) => <div data-testid="trend-chart">{title}</div>,
}))

vi.mock('../../engines/strength', () => ({
  STRENGTH_CONFIG: {},
  estimateRepMaxes: vi.fn(),
  findPRSetIds: vi.fn(),
  setEst1RM: vi.fn(),
}))

vi.mock('../../engines/generator', () => ({
  GENERATOR_CONFIG: {
    repRanges: {
      build_muscle: [8, 12],
      strength: [4, 6],
    },
  },
  loadingConstraintsForExercise: vi.fn(() => ({})),
}))

vi.mock('../../engines/progression', () => ({
  recommendProgression: vi.fn(),
}))

const EXERCISE: Exercise = {
  id: 'bench-press',
  name: 'Barbell Bench Press',
  force: 'push',
  level: 'intermediate',
  mechanic: 'compound',
  equipment: 'barbell',
  category: 'strength',
  instructions: [],
  images: [],
  muscles: [{ muscleGroupId: 1, role: 'primary', weight: 1 }],
  isCustom: false,
  source: 'test',
}

const SETTINGS: Settings = {
  id: 'singleton',
  units: 'kg',
  defaultRestSeconds: 90,
  bodyweightKg: 80,
  onboardingCompletedAt: null,
}

const PLAN: PlanConfig = {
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

const WORKOUT_EXERCISE: WorkoutExercise = {
  id: 'we-bench',
  workoutId: 'workout-push',
  exerciseId: EXERCISE.id,
  orderIndex: 0,
  isFocus: false,
  supersetGroup: null,
  targetSets: 3,
  targetReps: 8,
  targetWeightKg: 100,
  restSeconds: 90,
  progressionAction: null,
  progressionReasons: [],
}

const RECENT_DATE = Date.UTC(2026, 6, 27, 12)

function exerciseSet(id: string, setIndex: number, overrides: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id,
    workoutExerciseId: WORKOUT_EXERCISE.id,
    setIndex,
    reps: 8,
    weightKg: 100,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    rir: null,
    hitFailure: false,
    loggedAt: RECENT_DATE,
    ...overrides,
  }
}

function historySession(overrides: Partial<ExerciseHistorySession> = {}): ExerciseHistorySession {
  return {
    date: RECENT_DATE,
    workoutName: 'Push Day',
    targetSets: WORKOUT_EXERCISE.targetSets,
    targetReps: WORKOUT_EXERCISE.targetReps,
    targetWeightKg: WORKOUT_EXERCISE.targetWeightKg,
    sets: [exerciseSet('set-default', 0)],
    ...overrides,
  }
}

function renderExerciseHistory() {
  return render(<ExerciseHistory />)
}

function mockHistoryQueries(
  sessions: ExerciseHistorySession[],
  nextBoundary: number | null = null,
  segmentsBySet: Map<string, SetSegment[]> = new Map(),
): void {
  vi.mocked(useLiveQuery).mockReturnValue({
    asOf: Date.now(),
    sessions,
    segmentsBySet,
    nextBoundary,
  } as never)
}

function captureSessionQuery(): { query: () => Promise<unknown> } {
  let query: (() => Promise<unknown>) | undefined
  vi.mocked(useLiveQuery).mockImplementation((candidate) => {
    if (!query) query = candidate as () => Promise<unknown>
    return undefined as never
  })
  renderExerciseHistory()
  if (!query) throw new Error('Exercise history query was not registered')
  return { query }
}

describe('ExerciseHistory', () => {
  beforeEach(() => {
    mocks.navigate.mockReset()
    mocks.exerciseId = 'bench-press'
    vi.mocked(loadExerciseHistorySnapshot).mockReset()
    vi.mocked(getExercise).mockReset().mockReturnValue(EXERCISE)
    vi.mocked(useSettings).mockReset().mockReturnValue(SETTINGS)
    vi.mocked(usePlanConfig).mockReset().mockReturnValue(PLAN)
    vi.mocked(useExercise1RMSeries).mockReset().mockReturnValue([])
    vi.mocked(useLiveQuery).mockReset().mockReturnValue(undefined)
    vi.mocked(findPRSetIds).mockReset().mockReturnValue(new Set<string>())
    vi.mocked(estimateRepMaxes).mockReset().mockReturnValue({ oneRmKg: 0, threeRmKg: 0, tenRmKg: 0 })
    vi.mocked(summarizeExerciseHistory).mockReset().mockReturnValue({
      totalVolumeKg: 0,
      bestSetVolumeKg: 0,
      heaviestWeightKg: 0,
      totalReps: 0,
      bestSetReps: 0,
      totalSets: 0,
    })
    vi.mocked(setEst1RM).mockReset().mockReturnValue(0)
    vi.mocked(recommendProgression).mockReset().mockReturnValue({
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 100,
      action: 'hold',
      reasons: ['Keep the current target.'],
    })
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('shows the loading state while sessions are unresolved', () => {
    renderExerciseHistory()

    expect(screen.getByRole('status', { name: 'Loading exercise history' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: EXERCISE.name })).not.toBeInTheDocument()
  })

  it('explains a missing exercise and returns to the library', async () => {
    mocks.exerciseId = undefined
    vi.mocked(getExercise).mockReturnValue(undefined)
    const user = userEvent.setup()

    renderExerciseHistory()

    expect(screen.getByText('Exercise not found')).toBeVisible()
    expect(screen.getByText('This exercise is no longer available. Return to the library and choose another one.')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Open exercise library' }))
    expect(mocks.navigate).toHaveBeenCalledWith('/library')
  })

  it('asks the bulk loader for the selected exercise and one evaluation time', async () => {
    const { query } = captureSessionQuery()
    await query()
    expect(loadExerciseHistorySnapshot).toHaveBeenCalledWith(EXERCISE.id, expect.any(Number))
  })

  it('uses child bouts from the same source snapshot as its visible sets', () => {
    const set = exerciseSet('set-with-bouts', 0)
    const segments = new Map<string, SetSegment[]>([['set-with-bouts', [{
      id: 'child',
      exerciseSetId: set.id,
      segmentIndex: 0,
      reps: 3,
      weightKg: 70,
      partialReps: null,
      rir: null,
      hitFailure: false,
      restSeconds: null,
      loggedAt: RECENT_DATE,
    }]]])
    mockHistoryQueries([historySession({ sets: [set] })], null, segments)

    renderExerciseHistory()

    expect(summarizeExerciseHistory).toHaveBeenCalledWith([set], EXERCISE.id, {
      bodyweightKg: SETTINGS.bodyweightKg,
      asOf: expect.any(Number),
      segmentsBySet: segments,
    })
  })

  it('refreshes visible history when a future set reaches its timestamp without a database write', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(RECENT_DATE)
    const boundary = RECENT_DATE + 1000
    const futureSession = historySession({ sets: [exerciseSet('future-set', 0, { loggedAt: boundary })] })
    vi.mocked(useLiveQuery).mockImplementation(() => ({
      asOf: Date.now(),
      sessions: Date.now() >= boundary ? [futureSession] : [],
      segmentsBySet: new Map(),
      nextBoundary: Date.now() >= boundary ? null : boundary,
    }) as never)

    renderExerciseHistory()
    expect(screen.getByText('0 logged workouts')).toBeVisible()

    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })

    expect(screen.getByText('1 logged workout')).toBeVisible()
    expect(useExercise1RMSeries).toHaveBeenLastCalledWith(EXERCISE.id, 26, 1)
  })

  it('re-arms the history timer when a future boundary exceeds the browser timeout limit', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(RECENT_DATE)
    const maxTimeoutMs = 2_147_483_647
    const boundary = RECENT_DATE + maxTimeoutMs + 1000
    const futureSession = historySession({ sets: [exerciseSet('distant-future-set', 0, { loggedAt: boundary })] })
    vi.mocked(useLiveQuery).mockImplementation(() => ({
      asOf: Date.now(),
      sessions: Date.now() >= boundary ? [futureSession] : [],
      segmentsBySet: new Map(),
      nextBoundary: Date.now() >= boundary ? null : boundary,
    }) as never)

    renderExerciseHistory()
    expect(screen.getByText('0 logged workouts')).toBeVisible()
    expect(vi.getTimerCount()).toBe(1)

    await act(async () => { await vi.advanceTimersByTimeAsync(maxTimeoutMs) })

    expect(Date.now()).toBe(boundary - 1000)
    expect(screen.getByText('0 logged workouts')).toBeVisible()
    expect(vi.getTimerCount()).toBe(1)

    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })

    expect(screen.getByText('1 logged workout')).toBeVisible()
    expect(useExercise1RMSeries).toHaveBeenLastCalledWith(EXERCISE.id, 26, 2)
  })

  it('requests a past boundary only once while the refreshed snapshot is pending', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(RECENT_DATE + 1000)
    mockHistoryQueries([], RECENT_DATE - 1000)

    renderExerciseHistory()
    expect(vi.getTimerCount()).toBe(1)

    await act(async () => { await vi.advanceTimersByTimeAsync(0) })

    expect(vi.mocked(useLiveQuery)).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not reuse a past-boundary guard after navigating to another exercise', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(RECENT_DATE + 1000)
    mockHistoryQueries([], RECENT_DATE - 1000)

    const view = renderExerciseHistory()
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(useExercise1RMSeries).toHaveBeenLastCalledWith('bench-press', 26, 1)

    mocks.exerciseId = 'another-exercise'
    view.rerender(<ExerciseHistory />)
    expect(vi.getTimerCount()).toBe(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })

    expect(useExercise1RMSeries).toHaveBeenLastCalledWith('another-exercise', 26, 2)
  })

  it('refreshes after the app regains focus past a history boundary', () => {
    vi.useFakeTimers()
    vi.setSystemTime(RECENT_DATE)
    const boundary = RECENT_DATE + 1000
    const futureSession = historySession({ sets: [exerciseSet('future-set', 0, { loggedAt: boundary })] })
    vi.mocked(useLiveQuery).mockImplementation(() => ({
      asOf: Date.now(),
      sessions: Date.now() >= boundary ? [futureSession] : [],
      segmentsBySet: new Map(),
      nextBoundary: Date.now() >= boundary ? null : boundary,
    }) as never)

    renderExerciseHistory()
    expect(screen.getByText('0 logged workouts')).toBeVisible()

    vi.setSystemTime(boundary)
    act(() => { window.dispatchEvent(new Event('focus')) })

    expect(screen.getByText('1 logged workout')).toBeVisible()
  })

  it('renders the empty history state and navigates back', async () => {
    mockHistoryQueries([])
    const user = userEvent.setup()

    renderExerciseHistory()

    expect(screen.getByRole('heading', { name: EXERCISE.name })).toBeVisible()
    expect(screen.getByText('0 logged workouts')).toBeVisible()
    expect(screen.getByText('No history for this exercise yet')).toBeVisible()
    expect(screen.getByText('Log this exercise in a workout to start building its history.')).toBeVisible()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Back' }))

    expect(mocks.navigate).toHaveBeenCalledWith(-1)
  })

  it('renders the latest session count, sets, warm-up distinction, and top weight', () => {
    const warmup = exerciseSet('set-warmup', 0, { reps: 5, weightKg: 50, isWarmup: true })
    const topSet = exerciseSet('set-top', 1, { reps: 8, weightKg: 100 })
    const backoff = exerciseSet('set-backoff', 2, { reps: 10, weightKg: 90 })
    mockHistoryQueries([
      historySession({ sets: [warmup, topSet, backoff] }),
    ])

    renderExerciseHistory()

    expect(screen.getByText('1 logged workout')).toBeVisible()
    const sessionCard = screen.getByRole('listitem')
    expect(within(sessionCard).getByText('Push Day')).toBeVisible()

    const warmupChip = within(sessionCard).getByText('5 x 50')
    const topWeightChip = within(sessionCard).getByText('8 x 100')
    const backoffChip = within(sessionCard).getByText('10 x 90')
    expect(warmupChip).toHaveClass('bg-warning/10', 'text-warning/80')
    expect(topWeightChip).toHaveClass('bg-success/15', 'text-success')
    expect(backoffChip).toHaveClass('bg-surface-2', 'text-muted')
  })

  it('renders a timed activity chip instead of a rep/load chip', () => {
    const activitySet = exerciseSet('set-timed', 0, {
      reps: null,
      weightKg: null,
      durationS: 90,
      distanceM: 800,
      incline: 1.5,
      resistance: 4,
    })
    mockHistoryQueries([historySession({ sets: [activitySet] })])

    renderExerciseHistory()

    expect(screen.getByText('1:30 timed · 800 m · 1.5% · resistance 4')).toBeVisible()
  })

  it('renders a trimmed long note inside its set chip and omits a whitespace-only note', () => {
    const longNote = `Paused at the top.\n${'Maintained the same setup. '.repeat(30)}No pain.`
    const notedSet = exerciseSet('set-noted', 0, { note: `  ${longNote}  ` })
    const blankSet = exerciseSet('set-blank-note', 1, { reps: 10, weightKg: 90, note: ' \t ' })
    mockHistoryQueries([historySession({ sets: [notedSet, blankSet] })])

    renderExerciseHistory()

    const notedChip = screen.getByText(
      (_content, element) => element?.textContent === `8 x 100 · ${longNote}`,
    )
    expect(notedChip).toHaveClass('max-w-full', 'wrap-break-word', 'whitespace-pre-wrap')
    expect(screen.getByText('10 x 90')).toBeVisible()
  })

  it('labels a session PR when findPRSetIds identifies one of its sets', () => {
    const topSet = exerciseSet('set-pr', 0, { reps: 8, weightKg: 100 })
    const sets = [topSet]
    mockHistoryQueries([historySession({ sets })])
    vi.mocked(findPRSetIds).mockReturnValue(new Set([topSet.id]))
    vi.mocked(setEst1RM).mockReturnValue(120)

    renderExerciseHistory()

    const sessionCard = screen.getByRole('listitem')
    expect(within(sessionCard).getByTitle('Personal record')).toHaveTextContent('PR')
    expect(within(sessionCard).getByText('Est. 1RM 120 kg')).toBeVisible()
    expect(findPRSetIds).toHaveBeenCalledWith(sets, EXERCISE.id, SETTINGS.bodyweightKg)
  })

  it('shows the best estimated 1RM, 3RM, and 10RM projections', () => {
    const sets = [exerciseSet('set-best', 0, { reps: 5, weightKg: 100 })]
    mockHistoryQueries([historySession({ sets })])
    vi.mocked(estimateRepMaxes).mockReturnValue({ oneRmKg: 120, threeRmKg: 109.1, tenRmKg: 90 })

    renderExerciseHistory()

    const card = screen.getByRole('region', { name: 'Estimated rep maxes' })
    expect(within(card).getByText('1RM')).toBeVisible()
    expect(within(card).getByText('120 kg')).toBeVisible()
    expect(within(card).getByText('3RM')).toBeVisible()
    expect(within(card).getByText('109.1 kg')).toBeVisible()
    expect(within(card).getByText('10RM')).toBeVisible()
    expect(within(card).getByText('90 kg')).toBeVisible()
    expect(estimateRepMaxes).toHaveBeenCalledWith(sets, EXERCISE.id, SETTINGS.bodyweightKg)
  })

  it('shows derived exercise-history volume, load, rep, and set metrics', () => {
    const sets = [exerciseSet('set-one', 0, { reps: 8, weightKg: 100 })]
    mockHistoryQueries([historySession({ sets })])
    vi.mocked(summarizeExerciseHistory).mockReturnValue({
      totalVolumeKg: 1800,
      bestSetVolumeKg: 900,
      heaviestWeightKg: 110,
      totalReps: 18,
      bestSetReps: 10,
      totalSets: 2,
    })

    renderExerciseHistory()

    const card = screen.getByRole('region', { name: 'Exercise history metrics' })
    expect(within(card).getByText('1800 kg-reps')).toBeVisible()
    expect(within(card).getByText('900 kg-reps')).toBeVisible()
    expect(within(card).getByText('110 kg')).toBeVisible()
    expect(within(card).getByText('18')).toBeVisible()
    expect(within(card).getByText('10')).toBeVisible()
    expect(within(card).getByText('2')).toBeVisible()
    expect(summarizeExerciseHistory).toHaveBeenCalledWith(sets, EXERCISE.id, {
      bodyweightKg: SETTINGS.bodyweightKg,
      asOf: expect.any(Number),
      segmentsBySet: new Map(),
    })
  })

  it('renders the next progression target and its reasons for a supported latest session', () => {
    const sets = [
      exerciseSet('set-one', 0, { reps: 8, weightKg: 100 }),
      exerciseSet('set-two', 1, { reps: 8, weightKg: 100 }),
      exerciseSet('set-three', 2, { reps: 8, weightKg: 100 }),
    ]
    const latest = historySession({ sets })
    const recommendation = {
      targetSets: 3,
      targetReps: 9,
      targetWeightKg: 102.5,
      action: 'add_reps' as const,
      reasons: [
        'All working sets met the current target.',
        'Add one rep before increasing load.',
      ],
    }
    mockHistoryQueries([latest])
    vi.mocked(recommendProgression).mockReturnValue(recommendation)

    renderExerciseHistory()

    expect(screen.getByText('Next target')).toBeVisible()
    expect(screen.getByText('3 x 9 @ 102.5 kg')).toBeVisible()
    expect(screen.getByText(recommendation.reasons.join(' '))).toBeVisible()
    expect(recommendProgression).toHaveBeenCalledWith({
      prescription: {
        sets: 3,
        reps: 8,
        weightKg: 100,
        repRange: [8, 12],
      },
      performance: sets,
      mode: 'reps_first',
      loading: {},
    })
  })

  it('uses the strength plan\'s weight-first progression mode', () => {
    vi.mocked(usePlanConfig).mockReturnValue({ ...PLAN, goal: 'strength' })
    mockHistoryQueries([historySession()])

    renderExerciseHistory()

    expect(recommendProgression).toHaveBeenCalledWith(expect.objectContaining({
      prescription: expect.objectContaining({ repRange: [4, 6] }),
      mode: 'weight_first',
    }))
  })

  it('uses the latest rep-based session rather than a newer timed-only session', () => {
    const working = exerciseSet('set-working', 0, { loggedAt: RECENT_DATE, reps: 8, weightKg: 80 })
    const staleTimed = exerciseSet('set-timed-stale', 0, {
      loggedAt: RECENT_DATE + 1000,
      reps: 15,
      weightKg: 120,
      durationS: 60,
      setType: 'timed',
    })
    mockHistoryQueries([
      historySession({ date: RECENT_DATE + 1000, workoutName: 'Timed day', sets: [staleTimed] }),
      historySession({ date: RECENT_DATE, targetWeightKg: null, sets: [working] }),
    ])

    renderExerciseHistory()

    expect(screen.getByText('Next target')).toBeVisible()
    expect(recommendProgression).toHaveBeenCalledWith(expect.objectContaining({
      prescription: expect.objectContaining({ weightKg: 80 }),
      performance: [working],
    }))
  })

  it('orders progression by eligible set time when workout dates disagree', () => {
    const olderLoggedSet = exerciseSet('set-older-log', 0, {
      loggedAt: RECENT_DATE - 1000,
      weightKg: 70,
    })
    const newerLoggedSet = exerciseSet('set-newer-log', 0, {
      loggedAt: RECENT_DATE + 1000,
      weightKg: 80,
    })
    mockHistoryQueries([
      historySession({ date: RECENT_DATE + 2000, targetWeightKg: null, sets: [olderLoggedSet] }),
      historySession({ date: RECENT_DATE, targetWeightKg: null, sets: [newerLoggedSet] }),
    ])

    renderExerciseHistory()

    expect(recommendProgression).toHaveBeenCalledWith(expect.objectContaining({
      prescription: expect.objectContaining({ weightKg: 80 }),
      performance: [newerLoggedSet],
    }))
  })

  it('excludes legacy timed rows from a mixed session and its load fallback', () => {
    const working = exerciseSet('set-working', 0, { reps: 8, weightKg: 80 })
    const staleTimed = exerciseSet('set-timed-stale', 1, {
      reps: 15,
      weightKg: 120,
      durationS: 60,
    })
    mockHistoryQueries([historySession({ targetWeightKg: null, sets: [working, staleTimed] })])

    renderExerciseHistory()

    expect(recommendProgression).toHaveBeenCalledWith(expect.objectContaining({
      prescription: expect.objectContaining({ weightKg: 80 }),
      performance: [working],
    }))
    const sessionCard = screen.getByRole('listitem')
    expect(within(sessionCard).getByText('8 x 80')).toHaveClass('bg-success/15')
    expect(within(sessionCard).getByText('1:00 timed')).not.toHaveClass('bg-success/15')
  })

  it('does not offer rep progression when all history is timed', () => {
    mockHistoryQueries([historySession({ sets: [exerciseSet('set-timed-stale', 0, {
      reps: 15,
      weightKg: 120,
      durationS: 60,
    })] })])

    renderExerciseHistory()

    expect(screen.queryByText('Next target')).not.toBeInTheDocument()
    expect(recommendProgression).not.toHaveBeenCalled()
  })
})

/*
 * Every test above runs in kilograms, so the pounds branch of this screen's six weight conversions
 * had never rendered. That is the gap that hid a real bug in `BodyCompositionWidget` the same day -
 * a value relabelled instead of converted looks perfectly reasonable on the page.
 */
describe('ExerciseHistory in pounds', () => {
  beforeEach(() => {
    vi.mocked(useSettings).mockReset().mockReturnValue({ ...SETTINGS, units: 'lb' })
  })

  it('converts the weight on each set chip', () => {
    mockHistoryQueries([
      historySession({ sets: [exerciseSet('set-top', 0, { reps: 8, weightKg: 100 })] }),
    ])

    renderExerciseHistory()

    // 100 kg is 220.5 lb. Showing "8 x 100" under a pounds setting would describe a set less than
    // half the load the lifter actually moved.
    expect(screen.getByText('8 x 220.5')).toBeVisible()
    expect(screen.queryByText('8 x 100')).toBeNull()
  })
})
