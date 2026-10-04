// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_EFFORT_CONFIG, MAX_EFFORT_DAY_MS, findMaxEffortPrompt } from '../../engines/maxEffort'
import { getExercise } from '../../db/content'
import type { MaxEffortExerciseHistory } from '../../engines/maxEffort'
import { MaxEffortPromptWidget } from './MaxEffortPromptWidget'

const mocks = vi.hoisted(() => ({
  recoverySnapshot: undefined as unknown,
  // Widened from 'kg' as const: that narrowing is exactly what kept the pounds path in this
  // file untested, which is the defect class this task exists to close.
  settings: { units: 'kg' as 'kg' | 'lb', bodyweightKg: 85 },
  liveValue: undefined as unknown,
  useLiveQuery: vi.fn(),
  loadAnalyticsSets: vi.fn(),
  db: {
    workoutExercises: { bulkGet: vi.fn() },
  },
}))

vi.mock('dexie-react-hooks', () => ({ useLiveQuery: mocks.useLiveQuery }))
vi.mock('../../db/db', () => ({
  db: mocks.db,
}))
vi.mock('../../db/content', () => ({ getExercise: vi.fn() }))
/*
 * The DECISION is the engine's and is pinned in `maxEffort.test.ts` (12 tests, including one
 * fewer set, one fewer session, one percent below the recovery floor, and the performance floor
 * to a thousandth). Spying on it here lets these tests assert the one thing the WIDGET decides:
 * the history it hands over.
 */
vi.mock('../../engines/maxEffort', async (importActual) => {
  const actual = await importActual<typeof import('../../engines/maxEffort')>()
  return { ...actual, findMaxEffortPrompt: vi.fn(() => null) }
})
vi.mock('../hooks', () => ({
  loadAnalyticsSets: (...args: unknown[]) => mocks.loadAnalyticsSets(...args),
  useRecovery: () => (mocks.recoverySnapshot as { recovery?: unknown } | undefined)?.recovery,
  useRecoverySnapshot: () => mocks.recoverySnapshot,
  useSettings: () => mocks.settings,
}))

describe('MaxEffortPromptWidget', () => {
  beforeEach(() => {
    mocks.recoverySnapshot = undefined
    mocks.settings = { units: 'kg', bodyweightKg: 85 }
    mocks.liveValue = undefined
    mocks.useLiveQuery.mockReset().mockImplementation(() => mocks.liveValue)
    mocks.loadAnalyticsSets.mockReset().mockResolvedValue([])
    mocks.db.workoutExercises.bulkGet.mockReset()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('uses one inclusive as-of boundary for the lookback query', async () => {
    const now = 1_700_000_000_000
    vi.spyOn(Date, 'now').mockReturnValue(now + MAX_EFFORT_DAY_MS)
    mocks.db.workoutExercises.bulkGet.mockResolvedValue([])
    mocks.recoverySnapshot = { asOf: now, recovery: [] }
    mocks.liveValue = null

    render(<MaxEffortPromptWidget />)

    const loadPrompt = mocks.useLiveQuery.mock.calls[0]?.[0] as (() => Promise<unknown>) | undefined
    expect(loadPrompt).toBeTypeOf('function')
    await loadPrompt?.()

    expect(mocks.loadAnalyticsSets).toHaveBeenCalledWith(
      undefined,
      now - MAX_EFFORT_CONFIG.lookbackDays * MAX_EFFORT_DAY_MS,
      now,
    )
  })

  it('shows loading copy until recovery and history are available', () => {
    render(<MaxEffortPromptWidget />)

    expect(screen.getByRole('status', { name: 'Loading controlled top set prompt' })).toBeVisible()
  })

  it('explains why a prompt is not shown when readiness is absent', () => {
    mocks.recoverySnapshot = {
      asOf: 1_700_000_000_000,
      recovery: [{ muscleGroupId: 1, recoveredPct: 80 }],
    }
    mocks.liveValue = null

    render(<MaxEffortPromptWidget />)

    expect(screen.getByText('No controlled top set yet')).toBeVisible()
    expect(screen.getByText(/consistent training/)).toBeVisible()
  })

  it('renders the selected exercise and safety framing when ready', () => {
    mocks.recoverySnapshot = {
      asOf: 1_700_000_000_000,
      recovery: [{ muscleGroupId: 1, recoveredPct: 96 }],
    }
    mocks.liveValue = {
      exerciseId: 'bench',
      exerciseName: 'Barbell Bench Press',
      currentEst1RMKg: 93.333,
      recoveryPct: 96,
      performanceRatio: 1,
      sessionCount: 4,
      workingSetCount: 8,
      lastTrainedAt: 1_700_000_000_000,
      suggestedRepMin: 3,
      suggestedRepMax: 5,
      reasons: ['96% recovered across the primary muscles.', '4 consistent sessions in the last 42 days.'],
    }

    render(<MaxEffortPromptWidget />)

    expect(screen.getByText('Consider 3-5 reps on Barbell Bench Press')).toBeVisible()
    expect(screen.getByText(/Current est. 1RM 93.3 kg/)).toBeVisible()
    expect(screen.getByText(/not a one-rep-max prescription/)).toBeVisible()
  })

  /*
   * This widget tells a lifter to attempt a heavy top set, so prompting at the wrong moment is
   * advice with physical consequences. The thresholds that decide it belong to the engine and are
   * pinned there. What the widget alone decides is the SHAPE of the history the engine judges - and
   * the engine's minimum-sessions rule is only as honest as that shape.
   */

  const EXERCISE = { id: 'bench', name: 'Bench Press', category: 'strength' }

  function workingSet(id: string, workoutExerciseId: string) {
    return { id, workoutExerciseId, reps: 5, weightKg: 100, isWarmup: false, loggedAt: 1_700_000_000_000 }
  }

  /*
   * `render` invokes the loader once itself, so the assertions below read the LAST call rather
   * than the first - the first belongs to that render pass, not to the data the test set up.
   */
  async function runLoader() {
    render(<MaxEffortPromptWidget />)
    const loadPrompt = mocks.useLiveQuery.mock.calls[0]?.[0] as (() => Promise<unknown>) | undefined
    await loadPrompt?.()
  }

  function historiesJudged(): MaxEffortExerciseHistory[] {
    const calls = vi.mocked(findMaxEffortPrompt).mock.calls
    return calls[calls.length - 1]?.[0] as MaxEffortExerciseHistory[]
  }

  it('counts one session per workout even when an exercise appears twice in it', async () => {
    vi.mocked(getExercise).mockReturnValue(EXERCISE as ReturnType<typeof getExercise>)
    mocks.recoverySnapshot = { asOf: 1_700_000_000_000, recovery: [] }
    mocks.liveValue = null
    // Same exercise logged under two workoutExercise rows in ONE workout, plus a second workout.
    mocks.loadAnalyticsSets.mockResolvedValue([
      workingSet('s1', 'we-a'),
      workingSet('s2', 'we-b'),
      workingSet('s3', 'we-c'),
    ])
    mocks.db.workoutExercises.bulkGet.mockResolvedValue([
      { id: 'we-a', workoutId: 'workout-1', exerciseId: 'bench' },
      { id: 'we-b', workoutId: 'workout-1', exerciseId: 'bench' },
      { id: 'we-c', workoutId: 'workout-2', exerciseId: 'bench' },
    ])

    await runLoader()

    /*
     * Two workouts is two attempts, not three. Grouping on the workoutExercise row instead would
     * make one session look like two and clear the engine's minimum-sessions bar early - telling an
     * undertrained lifter to load a heavy single.
     */
    const histories = historiesJudged()
    expect(histories).toHaveLength(1)
    expect(histories[0].attempts).toHaveLength(2)
    expect(histories[0].attempts.map((attempt) => attempt.sets.length).sort()).toEqual([1, 2])
  })

  it('judges nothing on sets whose workout row has gone', async () => {
    vi.mocked(getExercise).mockReturnValue(EXERCISE as ReturnType<typeof getExercise>)
    mocks.recoverySnapshot = { asOf: 1_700_000_000_000, recovery: [] }
    mocks.liveValue = null
    mocks.loadAnalyticsSets.mockResolvedValue([workingSet('s1', 'we-a'), workingSet('s2', 'gone')])
    // Dexie's bulkGet returns undefined for ids it cannot find.
    mocks.db.workoutExercises.bulkGet.mockResolvedValue([
      { id: 'we-a', workoutId: 'workout-1', exerciseId: 'bench' },
      undefined,
    ])

    await runLoader()

    // The orphan is dropped rather than crashing the widget or inventing a session for it.
    const histories = historiesJudged()
    expect(histories[0].attempts).toHaveLength(1)
    expect(histories[0].attempts[0].sets.map((set) => set.id)).toEqual(['s1'])
  })
})

/*
 * The prompt states a current est-1RM, and every test above renders it in kilograms, so the pounds
 * branch had never run. This number is the one the lifter loads the bar against, so relabelling it
 * rather than converting would understate a heavy single by more than half.
 */
describe('MaxEffortPromptWidget in pounds', () => {
  it('converts the est-1RM into the unit being displayed', () => {
    mocks.settings = { units: 'lb', bodyweightKg: 85 }
    mocks.recoverySnapshot = {
      asOf: 1_700_000_000_000,
      recovery: [{ muscleGroupId: 1, recoveredPct: 96 }],
    }
    mocks.liveValue = {
      exerciseId: 'bench',
      exerciseName: 'Barbell Bench Press',
      currentEst1RMKg: 93.333,
      recoveryPct: 96,
      performanceRatio: 1,
      sessionCount: 4,
      workingSetCount: 8,
      lastTrainedAt: 1_700_000_000_000,
      suggestedRepMin: 3,
      suggestedRepMax: 5,
      reasons: ['96% recovered across the primary muscles.'],
    }

    render(<MaxEffortPromptWidget />)

    // 93.333 kg is 205.8 lb.
    expect(screen.getByText(/Current est. 1RM 205.8 lb/)).toBeVisible()
    expect(screen.queryByText(/93.3 lb/)).toBeNull()
  })
})
