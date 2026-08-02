// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import { saveWorkoutAsTemplate } from '../../db/operations'
import { useSettings } from '../../ui/hooks'
import type { Exercise, ExerciseSet, Settings, Workout, WorkoutExercise } from '../../types'
import WorkoutDetail from './WorkoutDetail'

const routerMocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  params: { workoutId: 'workout-upper-a' as string | undefined },
}))

const mocks = vi.hoisted(() => ({
  buildEnhancedWorkoutReport: vi.fn(),
  enhancedReportToText: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
  useNavigate: () => routerMocks.navigate,
  useParams: () => routerMocks.params,
}))

vi.mock('../../db/db', () => ({ db: {} }))

vi.mock('../../db/content', () => ({
  getExercise: vi.fn(),
}))

vi.mock('../../db/operations', () => ({
  saveWorkoutAsTemplate: vi.fn(),
}))

vi.mock('../../ui/errors', () => ({
  reportError: vi.fn(),
}))

vi.mock('../../ui/hooks', () => ({
  useSettings: vi.fn(),
}))

vi.mock('../../lib/workoutReport', () => ({
  buildEnhancedWorkoutReport: mocks.buildEnhancedWorkoutReport,
  enhancedReportToText: mocks.enhancedReportToText,
}))

const SETTINGS: Settings = {
  id: 'singleton',
  units: 'kg',
  defaultRestSeconds: 90,
  bodyweightKg: 80,
  onboardingCompletedAt: null,
}

const STARTED_AT = Date.UTC(2026, 7, 1, 10)

const WORKOUT: Workout = {
  id: 'workout-upper-a',
  name: 'Upper Body A',
  status: 'completed',
  source: 'manual',
  startedAt: STARTED_AT,
  completedAt: STARTED_AT + 45 * 60_000,
  programId: null,
  programTemplateId: null,
  programCycleIndex: null,
}

const BENCH: Exercise = {
  id: 'bench-press',
  name: 'Barbell Bench Press',
  force: 'push',
  level: 'intermediate',
  mechanic: 'compound',
  equipment: 'barbell',
  category: 'strength',
  instructions: [],
  images: [],
  muscles: [],
  isCustom: false,
  source: 'test',
}

const ROW: Exercise = {
  ...BENCH,
  id: 'seated-row',
  name: 'Seated Cable Row',
  force: 'pull',
  equipment: 'cable',
}

const BENCH_WE: WorkoutExercise = {
  id: 'we-bench',
  workoutId: WORKOUT.id,
  exerciseId: BENCH.id,
  orderIndex: 0,
  isFocus: false,
  supersetGroup: null,
  targetSets: 2,
  targetReps: 8,
  targetWeightKg: 60,
  restSeconds: 90,
  progressionAction: null,
  progressionReasons: [],
}

const ROW_WE: WorkoutExercise = {
  ...BENCH_WE,
  id: 'we-row',
  exerciseId: ROW.id,
  orderIndex: 1,
  targetWeightKg: 50,
}

function exerciseSet(
  id: string,
  workoutExerciseId: string,
  setIndex: number,
  overrides: Partial<ExerciseSet> = {},
): ExerciseSet {
  return {
    id,
    workoutExerciseId,
    setIndex,
    reps: 8,
    weightKg: 60,
    durationS: null,
    distanceM: null,
    incline: null,
    resistance: null,
    isWarmup: false,
    note: null,
    multiplier: 1,
    rir: null,
    hitFailure: false,
    loggedAt: STARTED_AT,
    ...overrides,
  }
}

const COMPLETED_DATA = {
  workout: WORKOUT,
  blocks: [
    {
      we: BENCH_WE,
      exercise: BENCH,
      sets: [
        exerciseSet('set-bench-warmup', BENCH_WE.id, 0, {
          reps: 5,
          weightKg: 40,
          isWarmup: true,
        }),
        exerciseSet('set-bench-working', BENCH_WE.id, 1, {
          reps: 8,
          weightKg: 60,
        }),
      ],
    },
    {
      we: ROW_WE,
      exercise: ROW,
      sets: [exerciseSet('set-row-working', ROW_WE.id, 0, { reps: 10, weightKg: 50 })],
    },
  ],
}

function renderDetail() {
  return render(<WorkoutDetail />)
}

describe('WorkoutDetail', () => {
  beforeEach(() => {
    routerMocks.navigate.mockReset()
    routerMocks.params = { workoutId: WORKOUT.id }
    vi.mocked(useLiveQuery).mockReset().mockReturnValue(undefined)
    vi.mocked(useSettings).mockReset().mockReturnValue(SETTINGS)
    vi.mocked(saveWorkoutAsTemplate).mockReset()
    mocks.buildEnhancedWorkoutReport.mockReset()
    mocks.enhancedReportToText.mockReset()
  })

  afterEach(() => {
    cleanup()
    Reflect.deleteProperty(window.navigator, 'clipboard')
    vi.unstubAllGlobals()
  })

  it('shows a loading state while the workout is unresolved', () => {
    renderDetail()

    expect(screen.getByText('Loading...')).toBeVisible()
    expect(screen.queryByRole('heading', { name: WORKOUT.name })).not.toBeInTheDocument()
  })

  it('renders a completed workout summary with exercises, set rows, volume, and calories', () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)

    renderDetail()

    expect(screen.getByRole('heading', { name: WORKOUT.name })).toBeVisible()
    expect(screen.getByText('2 exercises')).toBeVisible()
    expect(screen.getByText('980 kg volume')).toBeVisible()
    expect(screen.getByText('315 kcal')).toBeVisible()
    expect(screen.getByRole('link', { name: BENCH.name })).toHaveAttribute(
      'href',
      `/exercise/${BENCH.id}/history`,
    )
    expect(screen.getByRole('link', { name: ROW.name })).toBeVisible()

    const benchCard = screen.getByRole('link', { name: BENCH.name }).parentElement
    const rowCard = screen.getByRole('link', { name: ROW.name }).parentElement
    expect(benchCard).not.toBeNull()
    expect(rowCard).not.toBeNull()
    expect(within(benchCard!).getByText('5 reps x 40 kg')).toBeVisible()
    expect(within(benchCard!).getByText('8 reps x 60 kg')).toBeVisible()
    expect(within(benchCard!).getByText('480 kg')).toBeVisible()
    expect(within(rowCard!).getByText('10 reps x 50 kg')).toBeVisible()
    expect(within(rowCard!).getByText('500 kg')).toBeVisible()
  })

  it('builds and copies the formatted enhanced report', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    const report = { workoutId: WORKOUT.id }
    const writeText = vi.fn().mockResolvedValue(undefined)
    mocks.buildEnhancedWorkoutReport.mockResolvedValue(report)
    mocks.enhancedReportToText.mockReturnValue('formatted workout report')
    const user = userEvent.setup()
    const navigatorWithClipboard = window.navigator
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    vi.stubGlobal('navigator', navigatorWithClipboard)

    renderDetail()
    await user.click(screen.getByRole('button', { name: 'Copy Report' }))

    expect(mocks.buildEnhancedWorkoutReport).toHaveBeenCalledWith(WORKOUT.id)
    expect(mocks.enhancedReportToText).toHaveBeenCalledWith(report)
    expect(writeText).toHaveBeenCalledWith('formatted workout report')
    expect(screen.getByText('Copied')).toBeVisible()
  })

  it('shows the save busy state and then confirms the saved template', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    let resolveSave!: () => void
    const savePromise = new Promise<string>((resolve) => {
      resolveSave = () => resolve('template-saved')
    })
    vi.mocked(saveWorkoutAsTemplate).mockReturnValue(savePromise)

    const user = userEvent.setup()
    renderDetail()
    await user.click(screen.getByRole('button', { name: 'Save as Template' }))

    expect(saveWorkoutAsTemplate).toHaveBeenCalledWith(WORKOUT.id)
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()

    resolveSave()
    expect(await screen.findByText('Saved to templates')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Save as Template' })).toBeEnabled()
  })

  it('renders missing and empty workout results without crashing', () => {
    vi.mocked(useLiveQuery).mockReturnValue(null)
    const view = renderDetail()

    expect(screen.getByText('Workout not found.')).toBeVisible()

    vi.mocked(useLiveQuery).mockReturnValue({ workout: WORKOUT, blocks: [] })
    view.rerender(<WorkoutDetail />)

    expect(screen.getByRole('heading', { name: WORKOUT.name })).toBeVisible()
    expect(screen.getByText('0 exercises')).toBeVisible()
    expect(screen.getByText('0 kg volume')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Save as Template' })).toBeDisabled()
  })
})
