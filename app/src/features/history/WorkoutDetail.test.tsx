// @vitest-environment jsdom

import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import { saveWorkoutAsTemplate } from '../../db/operations'
import { useSettings } from '../../ui/hooks'
import { localDayKey } from '../../lib/date'
import type { Exercise, ExerciseSet, SetSegment, Settings, Workout, WorkoutExercise } from '../../types'
import WorkoutDetail from './WorkoutDetail'

const routerMocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  params: { workoutId: 'workout-upper-a' as string | undefined },
}))

const mocks = vi.hoisted(() => ({
  buildEnhancedWorkoutReport: vi.fn(),
  buildPlannedWorkoutReport: vi.fn(),
  enhancedReportToText: vi.fn(),
  buildWorkoutCardSvg: vi.fn(),
  exportBackup: vi.fn(),
  getExerciseFeedback: vi.fn(),
  saveExerciseFeedback: vi.fn(),
  reportError: vi.fn(),
  saveExportTextOverride: undefined as ((filename: string, text: string, type: string) => Promise<'completed' | 'cancelled'>) | undefined,
  saveExportBlobOverride: undefined as ((filename: string, blob: Blob) => Promise<'completed' | 'cancelled'>) | undefined,
}))

const platformMocks = vi.hoisted(() => ({ native: false }))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('react-router', () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>{children}</a>
  ),
  useNavigate: () => routerMocks.navigate,
  useParams: () => routerMocks.params,
}))

vi.mock('../../db/db', () => ({ db: {} }))

vi.mock('../../db/content', () => ({
  getExercise: vi.fn(),
}))

vi.mock('../../db/operations', () => ({
  saveWorkoutAsTemplate: vi.fn(),
  exportHypertrophyOSBackup: mocks.exportBackup,
  getExerciseFeedback: mocks.getExerciseFeedback,
  saveExerciseFeedback: mocks.saveExerciseFeedback,
}))

vi.mock('../../ui/errors', () => ({
  reportError: mocks.reportError,
}))

vi.mock('../../lib/platform', () => ({ isNativeApp: () => platformMocks.native }))

vi.mock('../../lib/saveExport', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/saveExport')>()
  return {
    ...actual,
    saveExportText: (...args: Parameters<typeof actual.saveExportText>) => mocks.saveExportTextOverride
      ? mocks.saveExportTextOverride(...args)
      : actual.saveExportText(...args),
    saveExportBlob: (...args: Parameters<typeof actual.saveExportBlob>) => mocks.saveExportBlobOverride
      ? mocks.saveExportBlobOverride(...args)
      : actual.saveExportBlob(...args),
  }
})

vi.mock('../../ui/hooks', () => ({
  useSettings: vi.fn(),
}))

vi.mock('../../lib/workoutReport', () => ({
  buildEnhancedWorkoutReport: mocks.buildEnhancedWorkoutReport,
  buildPlannedWorkoutReport: mocks.buildPlannedWorkoutReport,
  enhancedReportToText: mocks.enhancedReportToText,
}))

vi.mock('../../lib/workoutCard', () => ({
  buildWorkoutCardSvg: mocks.buildWorkoutCardSvg,
  WORKOUT_CARD_DIMENSIONS: { width: 1080, height: 1350 },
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
  generationReasons: ['Built for Upper Day using the split and current recovery.'],
}

const PLANNED_WORKOUT: Workout = {
  ...WORKOUT,
  id: 'workout-planned',
  name: 'Planned Upper A',
  status: 'planned',
  startedAt: null,
  completedAt: null,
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
  selectionReasons: ['Primary mover for Chest.'],
}

const PLANNED_BENCH_WE: WorkoutExercise = {
  ...BENCH_WE,
  id: 'we-planned-bench',
  workoutId: PLANNED_WORKOUT.id,
  targetSets: 3,
  targetReps: 10,
  targetWeightKg: 60,
  minReps: 8,
  maxReps: 12,
  targetRir: 2,
  tempoNotes: '3-1-1',
  setType: 'backoff',
  isFocus: true,
}

const ROW_WE: WorkoutExercise = {
  ...BENCH_WE,
  id: 'we-row',
  exerciseId: ROW.id,
  orderIndex: 1,
  targetWeightKg: 50,
}

const COMPLETED_BENCH_WE: WorkoutExercise = {
  ...BENCH_WE,
  progressionAction: 'increase_weight',
  progressionReasons: ['Recent sets met the top of the rep range at the current load.'],
}

const TREADMILL: Exercise = {
  ...BENCH,
  id: 'treadmill',
  name: 'Treadmill',
  force: null,
  mechanic: null,
  equipment: 'machine',
  category: 'cardio',
}

const TREADMILL_WE: WorkoutExercise = {
  ...BENCH_WE,
  id: 'we-treadmill',
  exerciseId: TREADMILL.id,
  targetSets: 1,
  targetReps: null,
  targetWeightKg: null,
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
  segmentsBySet: new Map(),
  blocks: [
    {
      we: COMPLETED_BENCH_WE,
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
          note: 'kept the bar path steady',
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

const ACTIVITY_DATA = {
  workout: WORKOUT,
  segmentsBySet: new Map(),
  blocks: [
    {
      we: TREADMILL_WE,
      exercise: TREADMILL,
      sets: [
        exerciseSet('set-treadmill', TREADMILL_WE.id, 0, {
          reps: null,
          weightKg: null,
          durationS: 120,
          distanceM: 1000,
          incline: 2,
          resistance: 4,
        }),
      ],
    },
  ],
}

const LEGACY_DETAIL_WE: WorkoutExercise = {
  ...ROW_WE,
  id: 'we-legacy-detail',
  exerciseId: 'unresolved-exercise',
  progressionAction: 'hold',
}
Reflect.deleteProperty(LEGACY_DETAIL_WE, 'progressionReasons')
Reflect.deleteProperty(LEGACY_DETAIL_WE, 'selectionReasons')

const RECOMMENDATION_DETAIL_WE: WorkoutExercise = {
  ...ROW_WE,
  id: 'we-recommendation-detail',
  progressionAction: null,
  progressionReasons: ['Keep the current load for one more session.'],
}
Reflect.deleteProperty(RECOMMENDATION_DETAIL_WE, 'selectionReasons')

const GROUPED_DETAIL_SEGMENTS: Map<string, SetSegment[]> = new Map([
  ['set-detail-drop', [{
    id: 'segment-detail-drop',
    exerciseSetId: 'set-detail-drop',
    segmentIndex: 0,
    reps: 4,
    weightKg: 10,
    partialReps: 0,
    rir: null,
    hitFailure: false,
    restSeconds: null,
    loggedAt: STARTED_AT + 1,
  }]],
  ['set-detail-myo', [{
    id: 'segment-detail-myo',
    exerciseSetId: 'set-detail-myo',
    segmentIndex: 0,
    reps: 3,
    weightKg: 5,
    partialReps: 0,
    rir: null,
    hitFailure: false,
    restSeconds: 15,
    loggedAt: STARTED_AT + 2,
  }]],
])

const ROW_EDGE_DATA = {
  workout: WORKOUT,
  segmentsBySet: GROUPED_DETAIL_SEGMENTS,
  blocks: [
    {
      we: LEGACY_DETAIL_WE,
      exercise: undefined,
      sets: [
        exerciseSet('set-detail-drop', LEGACY_DETAIL_WE.id, 0, {
          reps: 8,
          weightKg: 20,
          partialReps: 2,
          multiplier: 1.5,
          setType: 'drop',
        }),
        exerciseSet('set-detail-myo', LEGACY_DETAIL_WE.id, 1, {
          reps: 5,
          weightKg: 10,
          setType: 'myo',
        }),
        exerciseSet('set-detail-missing-reps', LEGACY_DETAIL_WE.id, 2, {
          reps: null,
          weightKg: null,
        }),
        exerciseSet('set-detail-zero-weight', LEGACY_DETAIL_WE.id, 3, {
          reps: 6,
          weightKg: 0,
        }),
      ],
    },
    {
      we: RECOMMENDATION_DETAIL_WE,
      exercise: ROW,
      sets: [],
    },
  ],
}

const PLANNED_DATA = {
  workout: PLANNED_WORKOUT,
  segmentsBySet: new Map(),
  blocks: [{ we: PLANNED_BENCH_WE, exercise: BENCH, sets: [] }],
}

const ENHANCED_REPORT = {
  workoutId: WORKOUT.id,
  workoutName: WORKOUT.name,
  completedAt: WORKOUT.completedAt,
  durationMin: 45,
  volumeKg: 980,
  calories: 315,
  units: 'kg' as const,
  prs: [
    {
      exerciseId: BENCH.id,
      exerciseName: BENCH.name,
      prType: 'est1RM' as const,
      value: 76,
      setDetails: { reps: 8, weightKg: 60, multiplier: 1 },
    },
  ],
  muscleTargetProgress: {
    weekStart: STARTED_AT,
    weekEnd: STARTED_AT + 7 * 24 * 60 * 60_000,
    muscles: [
      {
        muscleGroupId: 1,
        muscleName: 'Chest',
        target: 10,
        completed: 8,
        progressPct: 80,
        status: 'behind' as const,
      },
    ],
    overallPct: 80,
    goalsHit: 0,
    totalMuscles: 1,
  },
  recoveryImpact: {
    muscles: [],
    overallRecovery: 72,
    mostFatiguedMuscles: ['Chest'],
    mostFreshMuscles: ['Calves'],
  },
  nextSessionHints: [
    {
      type: 'recovery_advisory' as const,
      priority: 'medium' as const,
      message: 'Chest is recovering',
      suggestion: 'Allow extra recovery time before pressing again',
    },
  ],
  exercises: [],
}

const EMPTY_COMPLETED_WORKOUT: Workout = {
  ...WORKOUT,
  id: 'workout-empty-completed',
  name: 'Empty completed workout',
  generationReasons: [],
}

const EMPTY_COMPLETED_BENCH_WE: WorkoutExercise = {
  ...COMPLETED_BENCH_WE,
  id: 'we-empty-completed-bench',
  workoutId: EMPTY_COMPLETED_WORKOUT.id,
}

const EMPTY_COMPLETED_REPORT = {
  ...ENHANCED_REPORT,
  workoutId: EMPTY_COMPLETED_WORKOUT.id,
  workoutName: EMPTY_COMPLETED_WORKOUT.name,
  durationMin: undefined,
  volumeKg: 0,
  calories: 0,
  prs: [],
  muscleTargetProgress: {
    ...ENHANCED_REPORT.muscleTargetProgress,
    muscles: [],
    overallPct: 0,
    goalsHit: 0,
    totalMuscles: 0,
  },
  recoveryImpact: {
    ...ENHANCED_REPORT.recoveryImpact,
    muscles: [],
    overallRecovery: 100,
    mostFatiguedMuscles: [],
    mostFreshMuscles: [],
  },
  nextSessionHints: [],
  exercises: [],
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
    mocks.buildPlannedWorkoutReport.mockReset()
    mocks.enhancedReportToText.mockReset()
    mocks.buildWorkoutCardSvg.mockReset().mockReturnValue('<svg>card</svg>')
    mocks.exportBackup.mockReset()
    mocks.getExerciseFeedback.mockReset()
    mocks.saveExerciseFeedback.mockReset()
    mocks.reportError.mockReset()
    mocks.saveExportTextOverride = undefined
    mocks.saveExportBlobOverride = undefined
    platformMocks.native = false
  })

  afterEach(() => {
    cleanup()
    Reflect.deleteProperty(window.navigator, 'clipboard')
    Reflect.deleteProperty(window.navigator, 'share')
    vi.unstubAllGlobals()
  })

  it('shows a loading state while the workout is unresolved', () => {
    renderDetail()

    expect(screen.getByRole('status', { name: 'Loading workout details' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: WORKOUT.name })).not.toBeInTheDocument()
  })

  it('renders a completed workout summary with exercises, reasons, set rows, volume, and calories', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    const user = userEvent.setup()

    renderDetail()

    expect(screen.getByRole('heading', { name: WORKOUT.name })).toBeVisible()
    expect(screen.getByText('2 exercises')).toBeVisible()
    expect(screen.getByText('980 kg volume')).toBeVisible()
    expect(screen.getByText('315 kcal')).toBeVisible()
    await user.click(screen.getByText('Why this workout?', { exact: true }))
    expect(screen.getByText('Built for Upper Day using the split and current recovery.')).toBeVisible()
    const benchLink = screen.getByRole('link', { name: BENCH.name })
    expect(benchLink).toHaveAttribute('href', `/exercise/${BENCH.id}/history`)
    expect(benchLink).toHaveClass('flex', 'min-h-11', 'items-center')
    expect(screen.getByRole('link', { name: ROW.name })).toBeVisible()

    const benchCard = screen.getByRole('link', { name: BENCH.name }).parentElement
    const rowCard = screen.getByRole('link', { name: ROW.name }).parentElement
    expect(benchCard).not.toBeNull()
    expect(rowCard).not.toBeNull()
    expect(within(benchCard!).getByText('5 reps x 40 kg')).toBeVisible()
    expect(within(benchCard!).getByText('8 reps x 60 kg')).toBeVisible()
    expect(within(benchCard!).getByText('Note: kept the bar path steady')).toBeVisible()
    expect(within(benchCard!).getByText('480 kg')).toBeVisible()
    expect(within(rowCard!).getByText('10 reps x 50 kg')).toBeVisible()
    expect(within(rowCard!).getByText('500 kg')).toBeVisible()
    await user.click(within(benchCard!).getByText('Why this exercise?', { exact: true }))
    expect(within(benchCard!).getByText('Increase load')).toBeVisible()
    expect(within(benchCard!).getByText('Recent sets met the top of the rep range at the current load.')).toBeVisible()
    expect(within(benchCard!).getByText('Primary mover for Chest.')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Edit workout' }))
    expect(routerMocks.navigate).toHaveBeenCalledWith(`/workout/${WORKOUT.id}`)
  })

  it('keeps warm-up, working, and exercise-specific notes readable without rendering blank notes', async () => {
    const longNote = `Controlled the eccentric.\n${'Kept the same setup and bar path. '.repeat(40)}No pain.`
    vi.mocked(useLiveQuery).mockReturnValue({
      workout: WORKOUT,
      segmentsBySet: new Map(),
      blocks: [
        {
          we: COMPLETED_BENCH_WE,
          exercise: BENCH,
          sets: [
            exerciseSet('set-note-warmup', BENCH_WE.id, 0, {
              reps: 5,
              weightKg: 40,
              isWarmup: true,
              note: 'warm-up shoulder cue',
            }),
            exerciseSet('set-note-working', BENCH_WE.id, 1, { note: `  ${longNote}  ` }),
            exerciseSet('set-note-blank', BENCH_WE.id, 2, { note: '   ' }),
          ],
        },
        {
          we: ROW_WE,
          exercise: ROW,
          sets: [exerciseSet('set-note-row', ROW_WE.id, 0, { note: '  row exercise only  ' })],
        },
      ],
    })

    renderDetail()
    await waitFor(() => {
      expect(screen.queryByRole('status', { name: 'Building workout report' })).not.toBeInTheDocument()
    })

    const benchCard = screen.getByRole('link', { name: BENCH.name }).parentElement
    const rowCard = screen.getByRole('link', { name: ROW.name }).parentElement
    if (!benchCard || !rowCard) throw new Error('Expected both exercise cards.')
    expect(within(benchCard).getByText('Note: warm-up shoulder cue')).toBeVisible()
    const longNoteElement = within(benchCard).getByText(
      (_content, element) => element?.textContent === `Note: ${longNote}`,
    )
    expect(longNoteElement).toHaveClass('wrap-break-word', 'whitespace-pre-wrap')
    expect(within(rowCard).getByText('Note: row exercise only')).toBeVisible()
    expect(within(rowCard).queryByText(`Note: ${longNote}`)).not.toBeInTheDocument()
    expect(screen.getAllByText(/^Note:/)).toHaveLength(3)
  })

  it('renders duration and cardio metrics for activity sets', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(ACTIVITY_DATA)
    const reportBuild = Promise.resolve(null)
    mocks.buildEnhancedWorkoutReport.mockReturnValue(reportBuild)

    renderDetail()
    await act(async () => {
      await reportBuild
    })

    const activityCard = screen.getByRole('link', { name: TREADMILL.name }).parentElement
    expect(activityCard).not.toBeNull()
    expect(within(activityCard!).getByText('2:00 timed · 1000 m · 2% · resistance 4')).toBeVisible()
  })

  it('explains unavailable calories when completed report source rows include timed activity', async () => {
    vi.mocked(useLiveQuery).mockReturnValue({
      ...COMPLETED_DATA,
      blocks: [
        ...COMPLETED_DATA.blocks,
        {
          we: TREADMILL_WE,
          exercise: TREADMILL,
          sets: [exerciseSet('set-treadmill-report', TREADMILL_WE.id, 0, {
            reps: null,
            weightKg: null,
            durationS: 600,
            setType: 'timed',
          })],
        },
      ],
    })
    mocks.buildEnhancedWorkoutReport.mockResolvedValue({ ...ENHANCED_REPORT, calories: 315 })

    renderDetail()

    await waitFor(() => {
      expect(screen.getByRole('note')).toHaveTextContent(
        'Calories are unavailable for workouts with timed or activity sets',
      )
    })
    expect(screen.getByText('Calories').parentElement).toHaveTextContent('—')
    expect(screen.queryByText('315 kcal')).not.toBeInTheDocument()
  })

  it('renders legacy and grouped set rows when a completed workout has no report sections', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(ROW_EDGE_DATA)

    renderDetail()
    await waitFor(() => {
      expect(screen.queryByRole('status', { name: 'Building workout report' })).not.toBeInTheDocument()
    })

    expect(screen.queryByRole('heading', { name: 'Post-workout report' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'unresolved-exercise' })).toBeVisible()

    const legacyCard = screen.getByRole('link', { name: 'unresolved-exercise' }).parentElement
    const recommendationCard = screen.getByRole('link', { name: ROW.name }).parentElement
    if (!legacyCard || !recommendationCard) throw new Error('Expected both detail cards.')

    const holdLabel = within(legacyCard).getByText('Hold')
    expect(holdLabel).toBeVisible()
    expect(holdLabel.parentElement?.querySelectorAll('p')).toHaveLength(1)
    expect(within(legacyCard).getByText('8 reps +2 partial x 20 kg · Drop set (x1.5)')).toBeVisible()
    expect(within(legacyCard).getByText('330 kg')).toBeVisible()
    expect(within(legacyCard).getByText('5 reps x 10 kg · Myo-reps')).toBeVisible()
    expect(within(legacyCard).getByText('65 kg')).toBeVisible()
    expect(within(legacyCard).getByText('— reps')).toBeVisible()
    expect(within(legacyCard).getByText('6 reps')).toBeVisible()
    expect(within(recommendationCard).getByText('Recommendation')).toBeVisible()
    expect(within(recommendationCard).getByText('Keep the current load for one more session.')).toBeVisible()
    expect(within(recommendationCard).queryByText('Why this exercise?', { exact: true })).not.toBeInTheDocument()
  })

  it('builds and copies the formatted enhanced report', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    const report = ENHANCED_REPORT
    const writeText = vi.fn().mockResolvedValue(undefined)
    mocks.buildEnhancedWorkoutReport.mockResolvedValue(report)
    mocks.enhancedReportToText.mockReturnValue('formatted workout report')
    const user = userEvent.setup()
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    renderDetail()
    await user.click(screen.getByRole('button', { name: 'Copy report' }))

    expect(mocks.buildEnhancedWorkoutReport).toHaveBeenCalledWith(WORKOUT.id)
    expect(mocks.enhancedReportToText).toHaveBeenCalledWith(report)
    expect(writeText).toHaveBeenCalledWith('formatted workout report')
    expect(screen.getByText('Copied')).toBeVisible()
  })

  it('shares planned prescriptions without invoking completed-report derivations', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(PLANNED_DATA)
    const writeText = vi.fn().mockResolvedValue(undefined)
    mocks.buildPlannedWorkoutReport.mockReturnValue('planned prescription report')
    const user = userEvent.setup()
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    vi.stubGlobal('navigator', window.navigator)

    renderDetail()

    expect(screen.getByText('Planned prescription')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Export card' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Export PNG' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Copy report' }))

    expect(mocks.buildEnhancedWorkoutReport).not.toHaveBeenCalled()
    expect(mocks.buildPlannedWorkoutReport).toHaveBeenCalledWith(expect.objectContaining({
      workoutName: PLANNED_WORKOUT.name,
      statusLabel: 'Planned workout',
      units: SETTINGS.units,
      exercises: [expect.objectContaining({
        name: BENCH.name,
        targetSets: 3,
        minReps: 8,
        maxReps: 12,
        targetRir: 2,
        setType: 'backoff',
        tempoNotes: '3-1-1',
        isFocus: true,
      })],
    }))
    expect(await screen.findByText('Copied')).toBeVisible()
    expect(writeText).toHaveBeenCalledWith('planned prescription report')
  })

  it('renders the derived post-workout report sections', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    mocks.buildEnhancedWorkoutReport.mockResolvedValue(ENHANCED_REPORT)

    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Post-workout report' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Personal records' })).toBeVisible()
    expect(screen.getByText('1 new')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Weekly muscle targets' })).toBeVisible()
    expect(screen.getAllByText('Chest').length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Recovery impact' })).toBeVisible()
    expect(screen.getByText('Needs recovery:')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Next workout' })).toBeVisible()
    expect(screen.getByText('Chest is recovering')).toBeVisible()
  })

  it('uses the browser share API when available', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    const share = vi.fn().mockResolvedValue(undefined)
    mocks.buildEnhancedWorkoutReport.mockResolvedValue(ENHANCED_REPORT)
    mocks.enhancedReportToText.mockReturnValue('share text')
    Object.defineProperty(window.navigator, 'share', {
      configurable: true,
      value: share,
    })

    const user = userEvent.setup()
    renderDetail()
    await user.click(screen.getByRole('button', { name: 'Share report' }))

    expect(share).toHaveBeenCalledWith({ title: `${WORKOUT.name} report`, text: 'share text' })
    expect(screen.getByText('Shared')).toBeVisible()
  })

  it('falls back to the clipboard when browser sharing is unavailable', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    const writeText = vi.fn().mockResolvedValue(undefined)
    mocks.buildEnhancedWorkoutReport.mockResolvedValue(ENHANCED_REPORT)
    mocks.enhancedReportToText.mockReturnValue('fallback text')
    const user = userEvent.setup()
    Object.defineProperty(window.navigator, 'share', {
      configurable: true,
      value: undefined,
    })
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    vi.stubGlobal('navigator', window.navigator)

    renderDetail()
    await user.click(screen.getByRole('button', { name: 'Share report' }))

    expect(mocks.enhancedReportToText).toHaveBeenCalled()
    expect(screen.queryByText('Share failed')).not.toBeInTheDocument()
    expect(screen.getByText('Copied')).toBeVisible()
    expect(writeText).toHaveBeenCalledWith('fallback text')
  })

  it('builds and downloads a local SVG workout card', async () => {
    vi.mocked(useLiveQuery).mockReturnValue({
      workout: WORKOUT,
      segmentsBySet: new Map(),
      blocks: [
        {
          we: COMPLETED_BENCH_WE,
          exercise: BENCH,
          sets: [exerciseSet('card-warmup', BENCH_WE.id, 0, {
            reps: 5,
            weightKg: 40,
            isWarmup: true,
            setType: 'warmup',
          }), exerciseSet('card-bench-working', BENCH_WE.id, 1, {
            reps: 8,
            weightKg: 60,
          })],
        },
        { we: ROW_WE, exercise: ROW, sets: [] },
        {
          we: TREADMILL_WE,
          exercise: TREADMILL,
          sets: [exerciseSet('card-activity', TREADMILL_WE.id, 0, {
            reps: null,
            weightKg: null,
            durationS: 120,
            setType: 'timed',
          })],
        },
      ],
    })
    const createObjectURL = vi.fn().mockReturnValue('blob:workout-card')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const clickedDownload = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clickedDownload(this.download)
    })
    const user = userEvent.setup()

    renderDetail()
    await user.click(screen.getByRole('button', { name: 'Export card' }))

    expect(mocks.buildWorkoutCardSvg).toHaveBeenCalledWith(expect.objectContaining({
      workoutName: WORKOUT.name,
      units: SETTINGS.units,
      volumeKg: 480,
      calories: 0,
      completedExerciseCount: 2,
      exercises: [
        expect.objectContaining({
          name: BENCH.name,
          sets: expect.arrayContaining([
            expect.objectContaining({ reps: 5, weightKg: 40, isWarmup: true, setType: 'warmup' }),
            expect.objectContaining({ reps: 8, weightKg: 60, isWarmup: false }),
          ]),
        }),
        expect.objectContaining({ name: ROW.name }),
        expect.objectContaining({
          name: TREADMILL.name,
          sets: [expect.objectContaining({ durationS: 120, setType: 'timed' })],
        }),
      ],
    }))
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob))
    expect((createObjectURL.mock.calls[0][0] as Blob).type).toBe('image/svg+xml')
    expect(click).toHaveBeenCalled()
    expect(clickedDownload).toHaveBeenCalledWith('upper-body-a-card.svg')
    expect(screen.getByText('Card downloaded')).toBeVisible()

    click.mockRestore()
  })

  it('rasterizes and downloads a local PNG workout card', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    const createObjectURL = vi.fn()
      .mockReturnValueOnce('blob:workout-card-source')
      .mockReturnValueOnce('blob:workout-card-png')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const drawImage = vi.fn()
    const originalGetContext = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')
    const originalToBlob = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'toBlob')
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: () => ({ drawImage } as unknown as CanvasRenderingContext2D),
    })
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      value: (callback: BlobCallback) => callback(new Blob(['png'], { type: 'image/png' })),
    })
    class FakeImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null

      set src(_value: string) {
        queueMicrotask(() => this.onload?.())
      }
    }
    const originalImage = Object.getOwnPropertyDescriptor(window, 'Image')
    Object.defineProperty(window, 'Image', { configurable: true, value: FakeImage })
    vi.stubGlobal('Image', FakeImage)
    const clickedDownload = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clickedDownload(this.download)
    })
    const user = userEvent.setup()

    renderDetail()
    await user.click(screen.getByRole('button', { name: 'Export PNG' }))
    expect(mocks.reportError).not.toHaveBeenCalled()
    expect(await screen.findByText('PNG card downloaded')).toBeVisible()

    expect(createObjectURL).toHaveBeenNthCalledWith(1, expect.any(Blob))
    expect((createObjectURL.mock.calls[0][0] as Blob).type).toBe('image/svg+xml')
    expect(createObjectURL).toHaveBeenNthCalledWith(2, expect.any(Blob))
    expect((createObjectURL.mock.calls[1][0] as Blob).type).toBe('image/png')
    expect(drawImage).toHaveBeenCalled()
    expect(clickedDownload).toHaveBeenCalledWith('upper-body-a-card.png')

    click.mockRestore()
    if (originalGetContext) {
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', originalGetContext)
    } else {
      Reflect.deleteProperty(HTMLCanvasElement.prototype, 'getContext')
    }
    if (originalToBlob) {
      Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', originalToBlob)
    } else {
      Reflect.deleteProperty(HTMLCanvasElement.prototype, 'toBlob')
    }
    if (originalImage) {
      Object.defineProperty(window, 'Image', originalImage)
    } else {
      Reflect.deleteProperty(window, 'Image')
    }
  })

  it('offers a one-click full backup from the completed report', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    mocks.exportBackup.mockResolvedValue('{"app":"HypertrophyOS"}')
    const createObjectURL = vi.fn().mockReturnValue('blob:workout-backup')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const clickedDownload = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clickedDownload(this.download)
    })
    const user = userEvent.setup()
    const expectedName = `hypertrophyos-backup-${localDayKey(Date.now())}.json`

    renderDetail()
    await user.click(screen.getByRole('button', { name: 'Export full backup' }))

    expect(mocks.exportBackup).toHaveBeenCalledOnce()
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob))
    expect((createObjectURL.mock.calls[0][0] as Blob).type).toBe('application/json')
    expect(clickedDownload).toHaveBeenCalledWith(expectedName)
    expect(screen.getByText('Backup download started. Check Downloads and verify the file in Settings.')).toBeVisible()

    click.mockRestore()
  })

  it('uses app storage and share-sheet language for native report exports', async () => {
    platformMocks.native = true
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    mocks.exportBackup.mockResolvedValue('{"app":"HypertrophyOS"}')
    mocks.saveExportTextOverride = vi.fn().mockResolvedValue('completed')
    mocks.saveExportBlobOverride = vi.fn().mockResolvedValue('completed')
    const user = userEvent.setup()

    renderDetail()

    expect(screen.getByText(/Your log stays in this app on this iPhone/)).toBeVisible()
    expect(screen.queryByText(/Your log stays in this browser|clearing browser data/i)).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Export full backup' }))
    expect(await screen.findByText('Backup share finished. Check where you saved the file.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Export card' }))
    expect(await screen.findByText('Card exported')).toBeVisible()
    expect(mocks.saveExportTextOverride).toHaveBeenCalledOnce()
    expect(mocks.saveExportBlobOverride).toHaveBeenCalledOnce()
  })

  it('keeps the report usable when a post-workout backup fails', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    mocks.exportBackup.mockRejectedValue(new Error('storage unavailable'))
    const user = userEvent.setup()

    renderDetail()
    await user.click(screen.getByRole('button', { name: 'Export full backup' }))

    expect(await screen.findByText('Backup export failed. Your local data is still on this device; try again.')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Protect your workout history' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Export full backup' })).toBeEnabled()
  })

  it('keeps the basic workout detail usable when report generation and copy fail', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    mocks.buildEnhancedWorkoutReport.mockRejectedValue(new Error('report failed'))
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const user = userEvent.setup()

    renderDetail()

    expect(await screen.findByText('Report unavailable. Your workout details remain available below; try again from this page.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Copy report' }))

    expect(await screen.findByText('Report copy failed. Your workout and report data are safe; try again.')).toBeVisible()
    expect(screen.getByRole('heading', { name: WORKOUT.name })).toBeVisible()
    expect(screen.getByText('2 exercises')).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Post-workout report' })).not.toBeInTheDocument()
    expect(writeText).not.toHaveBeenCalled()
    expect(mocks.reportError).toHaveBeenLastCalledWith(
      expect.any(Error),
      'Could not prepare workout report',
      expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
    )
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
    await user.click(screen.getByRole('button', { name: 'Save as template' }))

    expect(saveWorkoutAsTemplate).toHaveBeenCalledWith(WORKOUT.id)
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()

    resolveSave()
    expect(await screen.findByText('Saved to templates')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Save as template' })).toBeEnabled()
  })

  it('shows an accessible not-found state for a missing workout id', () => {
    routerMocks.params = { workoutId: 'missing-workout' }
    vi.mocked(useLiveQuery).mockReturnValue(null)

    renderDetail()

    expect(screen.getByText('Workout not found')).toBeVisible()
    expect(screen.getByText('This workout is no longer available on this device. Return to your history to choose another one.')).toBeVisible()
    expect(screen.queryByRole('heading', { name: WORKOUT.name })).not.toBeInTheDocument()
  })

  it('renders an accessible empty report for a completed workout with no logged sets', async () => {
    vi.mocked(useLiveQuery).mockReturnValue({
      workout: EMPTY_COMPLETED_WORKOUT,
      segmentsBySet: new Map(),
      blocks: [{ we: EMPTY_COMPLETED_BENCH_WE, exercise: BENCH, sets: [] }],
    })
    mocks.buildEnhancedWorkoutReport.mockResolvedValue(EMPTY_COMPLETED_REPORT)

    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Post-workout report' })).toBeVisible()
    expect(screen.getByRole('heading', { name: EMPTY_COMPLETED_WORKOUT.name })).toBeVisible()
    expect(screen.getByText('1 exercise')).toBeVisible()
    expect(screen.getByText('0 kg volume')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Personal records' })).toBeVisible()
    expect(screen.getByText('No new personal records')).toBeVisible()
    expect(screen.getByText('Keep logging working sets to track future records.')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Weekly muscle targets' })).toBeVisible()
    expect(screen.getByText('0% · 0/0 met')).toBeVisible()
    expect(screen.getByText('No weekly target data yet')).toBeVisible()
    expect(screen.getByText('Log more working sets to calculate target progress here.')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Recovery impact' })).toBeVisible()
    expect(screen.getByText('100% overall')).toBeVisible()
    expect(screen.getByText('No dominant recovery impact')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Next workout' })).toBeVisible()
    expect(screen.getByText('No changes suggested')).toBeVisible()
    expect(screen.getByText('Keep following your current plan for the next workout.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Copy report' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Share report' })).toBeEnabled()
  })
})

/*
 * Every test above runs in kilograms, so the pounds path through this screen had never rendered.
 * That matters here because this is the record a lifter reviews after the fact: a weight shown
 * without conversion is not obviously wrong on the page, it just quietly describes a session they
 * did not do.
 *
 * Two things this screen does NOT do, checked rather than assumed, so they are not tested: it has
 * no editing (it is read-only, so there is no re-save or failed-edit path), and the ordering of
 * exercises and sets is delegated to Dexie's `sortBy('orderIndex')` / `sortBy('setIndex')` rather
 * than decided here - a test would be asserting the mock.
 */
describe('WorkoutDetail in pounds', () => {
  beforeEach(() => {
    vi.mocked(useSettings).mockReset().mockReturnValue({ ...SETTINGS, units: 'lb' })
  })

  it('converts the session volume into the unit being displayed', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    const reportBuild = Promise.resolve(null)
    mocks.buildEnhancedWorkoutReport.mockReturnValue(reportBuild)

    renderDetail()
    await act(async () => {
      await reportBuild
    })

    // 980 kg is 2,161 lb. Relabelling it would understate the session by well over half.
    expect(screen.getByText('2,161 lb volume')).toBeVisible()
    expect(screen.queryByText('980 lb volume')).toBeNull()
  })

  it('converts the weight on each logged set row', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(COMPLETED_DATA)
    const reportBuild = Promise.resolve(null)
    mocks.buildEnhancedWorkoutReport.mockReturnValue(reportBuild)

    renderDetail()
    await act(async () => {
      await reportBuild
    })

    // 60 kg is 132.3 lb; the row states the unit alongside the number.
    expect(screen.getByText(/132\.3 lb/)).toBeVisible()
    expect(screen.queryByText(/x 60 lb/)).toBeNull()
  })
})
