// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_EFFORT_CONFIG, MAX_EFFORT_DAY_MS } from '../../engines/maxEffort'
import { MaxEffortPromptWidget } from './MaxEffortPromptWidget'

const mocks = vi.hoisted(() => ({
  recovery: undefined as unknown,
  settings: { units: 'kg' as const, bodyweightKg: 85 },
  liveValue: undefined as unknown,
  useLiveQuery: vi.fn(),
  db: {
    exerciseSets: { where: vi.fn() },
    workoutExercises: { bulkGet: vi.fn() },
  },
}))

vi.mock('dexie-react-hooks', () => ({ useLiveQuery: mocks.useLiveQuery }))
vi.mock('../../db/db', () => ({
  db: mocks.db,
}))
vi.mock('../../db/content', () => ({ getExercise: vi.fn() }))
vi.mock('../hooks', () => ({
  useRecovery: () => mocks.recovery,
  useSettings: () => mocks.settings,
}))

describe('MaxEffortPromptWidget', () => {
  beforeEach(() => {
    mocks.recovery = undefined
    mocks.settings = { units: 'kg', bodyweightKg: 85 }
    mocks.liveValue = undefined
    mocks.useLiveQuery.mockReset().mockImplementation(() => mocks.liveValue)
    mocks.db.exerciseSets.where.mockReset()
    mocks.db.workoutExercises.bulkGet.mockReset()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('uses an inclusive lower bound for the lookback query', async () => {
    const now = 1_700_000_000_000
    vi.spyOn(Date, 'now').mockReturnValue(now)
    const toArray = vi.fn().mockResolvedValue([])
    const aboveOrEqual = vi.fn().mockReturnValue({ toArray })
    mocks.db.exerciseSets.where.mockReturnValue({ aboveOrEqual })
    mocks.db.workoutExercises.bulkGet.mockResolvedValue([])
    mocks.recovery = []
    mocks.liveValue = null

    render(<MaxEffortPromptWidget />)

    const loadPrompt = mocks.useLiveQuery.mock.calls[0]?.[0] as (() => Promise<unknown>) | undefined
    expect(loadPrompt).toBeTypeOf('function')
    await loadPrompt?.()

    expect(mocks.db.exerciseSets.where).toHaveBeenCalledWith('loggedAt')
    expect(aboveOrEqual).toHaveBeenCalledWith(
      now - MAX_EFFORT_CONFIG.lookbackDays * MAX_EFFORT_DAY_MS,
    )
  })

  it('shows loading copy until recovery and history are available', () => {
    render(<MaxEffortPromptWidget />)

    expect(screen.getByLabelText('Loading max-effort prompt')).toBeVisible()
    expect(screen.getByText('Checking recovery and recent performance...')).toBeVisible()
  })

  it('explains why a prompt is not shown when readiness is absent', () => {
    mocks.recovery = [{ muscleGroupId: 1, recoveredPct: 80 }]
    mocks.liveValue = null

    render(<MaxEffortPromptWidget />)

    expect(screen.getByText('No high-effort prompt yet')).toBeVisible()
    expect(screen.getByText(/consistent recent training/)).toBeVisible()
  })

  it('renders the selected exercise and safety framing when ready', () => {
    mocks.recovery = [{ muscleGroupId: 1, recoveredPct: 96 }]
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
})
