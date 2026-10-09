// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLiveQuery } from 'dexie-react-hooks'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import type { GymProfileSummary, ProgramSummary, TemplateSummary } from '../../db/operations'
import type { ResolvedOnDemandWorkout } from '../../lib/onDemandWorkouts'
import { WorkoutRequestBlockedError } from '../../lib/workoutRequestError'
import type { PlanConfig, TemplateExercise, Workout } from '../../types'
import WorkoutHome from './WorkoutHome'

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  reportError: vi.fn(),
  recovery: undefined as { muscleGroupId: number; recoveredPct: number }[] | undefined,
  createWorkout: vi.fn(),
  createWorkoutFromOnDemand: vi.fn(),
  createWorkoutFromTemplateWithOptions: vi.fn(),
  duplicateTemplate: vi.fn(),
  exportWorkoutTemplateJson: vi.fn(),
  generateAndCreateWorkout: vi.fn(),
  importWorkoutTemplateJson: vi.fn(),
  resumeWorkout: vi.fn(),
  applyGymProfile: vi.fn(),
  getExercise: vi.fn(),
  listReplacementCandidates: vi.fn(),
  moveTemplateExercise: vi.fn(),
  removeTemplateExercise: vi.fn(),
  replaceTemplateExercise: vi.fn(),
  skipProgramRestDay: vi.fn(),
  createWorkoutFromProgramNextDay: vi.fn(),
  updateTemplateExercisePrescription: vi.fn(),
  plan: undefined as PlanConfig | undefined,
  settings: { units: 'lb' as 'kg' | 'lb' },
  recentExerciseTimestampsById: new Map([['bench', [1_700_000_000_000]]]),
  equipment: ['barbell', 'dumbbell'],
  onDemandWorkouts: [] as ResolvedOnDemandWorkout[],
}))

const pausedWorkouts: Workout[] = [
  {
    id: 'paused-new',
    name: 'Newest paused',
    status: 'planned',
    source: 'manual',
    startedAt: 2000,
    completedAt: null,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
    generationReasons: [],
  },
  {
    id: 'paused-old',
    name: 'Older paused',
    status: 'planned',
    source: 'template',
    startedAt: 1000,
    completedAt: null,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
    generationReasons: [],
  },
]

const onDemandWorkout: ResolvedOnDemandWorkout = {
  slug: 'bodyweight-foundation',
  name: 'Bodyweight Foundation',
  description: 'A simple full-body session with no equipment required.',
  durationMin: 20,
  exercises: [
    {
      exerciseName: 'Pushups',
      exerciseId: 'Pushups',
      targetSets: 3,
      targetReps: 8,
      restSeconds: 60,
    },
  ],
}

const muscleNames = [
  'Chest',
  'Shoulders',
  'Triceps',
  'Upper Back',
  'Lower Back',
  'Traps',
  'Biceps',
  'Forearms',
  'Quadriceps',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Hips / Adductors',
  'Abdominals',
] as const

vi.mock('react-router', () => ({
  NavLink: ({ children, to, ...props }: { children: ReactNode; to: string; [key: string]: unknown }) => (
    <a {...props} href={to}>{children}</a>
  ),
  Link: ({ children, to, ...props }: { children: ReactNode; to: string; [key: string]: unknown }) => (
    <a {...props} href={to}>{children}</a>
  ),
  useNavigate: () => mocks.navigate,
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('../../db/db', () => ({
  db: { workouts: { where: vi.fn() } },
}))

vi.mock('../../db/content', () => ({
  EQUIPMENT: mocks.equipment,
  getExercise: (...args: unknown[]) => mocks.getExercise(...args),
}))

vi.mock('../../db/operations', () => ({
  applyGymProfile: (...args: unknown[]) => mocks.applyGymProfile(...args),
  createWorkout: (...args: unknown[]) => mocks.createWorkout(...args),
  createWorkoutFromOnDemand: (...args: unknown[]) => mocks.createWorkoutFromOnDemand(...args),
  createWorkoutFromProgramNextDay: (...args: unknown[]) => mocks.createWorkoutFromProgramNextDay(...args),
  createWorkoutFromTemplateWithOptions: (...args: unknown[]) => mocks.createWorkoutFromTemplateWithOptions(...args),
  deleteTemplate: vi.fn(),
  duplicateTemplate: (...args: unknown[]) => mocks.duplicateTemplate(...args),
  exportWorkoutTemplateJson: (...args: unknown[]) => mocks.exportWorkoutTemplateJson(...args),
  generateAndCreateWorkout: (...args: unknown[]) => mocks.generateAndCreateWorkout(...args),
  getTemplateExercises: vi.fn(),
  importWorkoutTemplateJson: (...args: unknown[]) => mocks.importWorkoutTemplateJson(...args),
  listProgramDaySummaries: vi.fn(),
  listProgramSummaries: vi.fn(),
  listGymProfileSummaries: vi.fn(),
  listTemplateSummaries: vi.fn(),
  moveTemplateExercise: (...args: unknown[]) => mocks.moveTemplateExercise(...args),
  removeTemplateExercise: (...args: unknown[]) => mocks.removeTemplateExercise(...args),
  replaceTemplateExercise: (...args: unknown[]) => mocks.replaceTemplateExercise(...args),
  renameTemplate: vi.fn(),
  resumeWorkout: (...args: unknown[]) => mocks.resumeWorkout(...args),
  sortPausedWorkouts: (workouts: Workout[]) => workouts,
  skipProgramRestDay: (...args: unknown[]) => mocks.skipProgramRestDay(...args),
  updateTemplateExercisePrescription: (...args: unknown[]) => mocks.updateTemplateExercisePrescription(...args),
}))

vi.mock('../../lib/onDemandWorkouts', () => ({
  listOnDemandWorkouts: () => mocks.onDemandWorkouts,
}))

vi.mock('../../engines/replacement', () => ({
  listReplacementCandidates: (...args: unknown[]) => mocks.listReplacementCandidates(...args),
}))

vi.mock('../../ui/errors', () => ({
  reportError: (...args: unknown[]) => mocks.reportError(...args),
  surface: vi.fn(),
}))

vi.mock('../../ui/icons', () => ({
  ChevronDownIcon: () => <span />,
  ChevronUpIcon: () => <span />,
  PlayIcon: () => <span />,
  TrashIcon: () => <span />,
}))

vi.mock('../../ui/widgets', () => ({
  NextWorkoutWidget: () => null,
  RecoveryStatusWidget: () => null,
  WeeklyTargetWidget: ({ scope, programId }: { scope?: string; programId?: string | null }) => (
    <span data-testid="weekly-target-scope">{scope}:{programId === null ? 'none' : programId ?? 'all'}</span>
  ),
  StrengthTrendWidget: ({ scope, programId }: { scope?: string; programId?: string | null }) => (
    <span data-testid="strength-trend-scope">{scope}:{programId === null ? 'none' : programId ?? 'all'}</span>
  ),
  RecentPRsWidget: ({ scope, programId }: { scope?: string; programId?: string | null }) => (
    <span data-testid="recent-pr-scope">{scope}:{programId ?? 'all'}</span>
  ),
  VolumeMixWidget: ({ scope, programId }: { scope?: string; programId?: string | null }) => (
    <span data-testid="volume-mix-scope">{scope}:{programId ?? 'all'}</span>
  ),
  TopExercisesWidget: ({ scope, programId }: { scope?: string; programId?: string | null }) => (
    <span data-testid="top-exercises-scope">{scope}:{programId ?? 'all'}</span>
  ),
  ProgramCycleComparisonWidget: () => null,
  ProgramAdherenceWidget: () => null,
  MaxEffortPromptWidget: () => null,
  BodyCompositionWidget: () => null,
}))

vi.mock('../../ui/hooks', () => ({
  usePlanConfig: () => mocks.plan,
  useSettings: () => mocks.settings,
  useRecentExerciseTimestamps: () => mocks.recentExerciseTimestampsById,
  useRecovery: () => mocks.recovery,
}))

function makePlan(overrides: Partial<PlanConfig> = {}): PlanConfig {
  return {
    id: 'singleton',
    workoutsPerWeek: 4,
    scheduleDays: [1, 3, 5, 6],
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
    ...overrides,
  }
}

const gymProfiles: GymProfileSummary[] = [
  {
    profile: {
      id: 'gp-home',
      name: 'Home gym',
      bodyweightOnly: false,
      loadingIncrementKg: 2.5,
      availableWeightsKg: [],
      dumbbellWeightsKg: [],
      kettlebellWeightsKg: [],
      cableWeightsKg: [],
      machineWeightsKg: [],
      bandResistanceKg: [],
      machineStationProfiles: [{
        id: 'station-row',
        name: 'Row station',
        exerciseIds: ['machine-row'],
        availableWeightsKg: [10, 20],
        loadingIncrementKg: 1.25,
      }],
      barWeightKg: 20,
      availablePlatesKg: [20, 10],
      createdAt: 1,
      updatedAt: 2,
    },
    equipment: ['barbell', 'dumbbell'],
  },
  {
    profile: {
      id: 'gp-commercial',
      name: 'Commercial gym',
      bodyweightOnly: false,
      loadingIncrementKg: 1.25,
      availableWeightsKg: [],
      dumbbellWeightsKg: [],
      kettlebellWeightsKg: [],
      cableWeightsKg: [],
      machineWeightsKg: [],
      bandResistanceKg: [],
      barWeightKg: 20,
      availablePlatesKg: [20, 10, 5],
      createdAt: 3,
      updatedAt: 4,
    },
    equipment: ['barbell', 'cable', 'machine'],
  },
]

const activeProgram: ProgramSummary = {
  program: {
    id: 'prog-strength',
    name: 'Strength Block',
    notes: null,
    status: 'active',
    source: 'manual',
    cycleCount: 4,
    currentCycleIndex: 0,
    currentTemplateIndex: 0,
    workoutsPerWeek: 3,
    scheduleDays: [2],
    sessionDurationMin: 60,
    trainingSplit: 'full_body',
    goal: 'strength',
    gymProfileId: null,
    deloadMode: 'none',
    createdAt: 1,
    updatedAt: 2,
  },
  dayCount: 1,
}

function configureLiveQueries(programs: ProgramSummary[] = []) {
  let callIndex = 0
  const values = [[], pausedWorkouts, [], [], programs, gymProfiles, []]
  vi.mocked(useLiveQuery).mockImplementation(() => values[callIndex++ % values.length] as never)
}

describe('WorkoutHome paused sessions', () => {
  beforeEach(() => {
    mocks.navigate.mockReset()
    mocks.reportError.mockReset()
    mocks.createWorkout.mockReset().mockResolvedValue('blank-workout')
    mocks.createWorkoutFromOnDemand.mockReset().mockResolvedValue('on-demand-workout')
    mocks.createWorkoutFromTemplateWithOptions.mockReset().mockResolvedValue('template-workout')
    mocks.duplicateTemplate.mockReset().mockResolvedValue('duplicated-template')
    mocks.exportWorkoutTemplateJson.mockReset().mockResolvedValue('{}')
    mocks.generateAndCreateWorkout.mockReset().mockResolvedValue('generated-workout')
    mocks.importWorkoutTemplateJson.mockReset().mockResolvedValue('imported-template')
    mocks.resumeWorkout.mockReset().mockResolvedValue(undefined)
    mocks.applyGymProfile.mockReset().mockResolvedValue(undefined)
    mocks.getExercise.mockReset().mockReturnValue(undefined)
    mocks.listReplacementCandidates.mockReset().mockReturnValue([])
    mocks.moveTemplateExercise.mockReset().mockResolvedValue(undefined)
    mocks.removeTemplateExercise.mockReset().mockResolvedValue(undefined)
    mocks.replaceTemplateExercise.mockReset().mockResolvedValue(undefined)
    mocks.skipProgramRestDay.mockReset().mockResolvedValue(undefined)
    mocks.createWorkoutFromProgramNextDay.mockReset().mockResolvedValue('program-workout')
    mocks.updateTemplateExercisePrescription.mockReset().mockResolvedValue(undefined)
    mocks.plan = makePlan({ activeGymProfileId: 'gp-home' })
    mocks.settings.units = 'lb'
    mocks.onDemandWorkouts = []
    vi.mocked(useLiveQuery).mockReset()
    configureLiveQueries()
  })

  it('keeps primary actions usable while dashboard data is unresolved', () => {
    vi.mocked(useLiveQuery).mockReset().mockReturnValue(undefined)

    render(<WorkoutHome />)

    expect(screen.getByRole('heading', { name: 'Train' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Generate workout' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Start blank' })).toBeEnabled()
    const insights = screen.getByText('Training insights').closest('details')
    expect(insights).not.toHaveAttribute('open')
    expect(screen.getByRole('button', { name: 'Generate workout' }).compareDocumentPosition(insights!))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.getByRole('button', { name: 'Import' })).toBeEnabled()
    expect(screen.getByRole('status', { name: 'Loading recent workouts' })).toBeVisible()
    expect(screen.queryByText('Gym profile')).not.toBeInTheDocument()
  })

  it('shows accessible empty-dashboard affordances with no schedule or logged history', () => {
    mocks.plan = makePlan({ scheduleDays: [] })
    vi.mocked(useLiveQuery).mockReset().mockReturnValue([])

    render(<WorkoutHome />)

    expect(screen.getByText('Rest day · no days set')).toBeVisible()
    expect(screen.getByText('No completed workouts yet')).toBeVisible()
    expect(screen.getByText('Import a template to add your first reusable workout.')).toBeVisible()
    expect(screen.getByText('Using My plan equipment')).toBeVisible()
    // The gym-profile card loads late; it must sit below the primary actions so it cannot shift them.
    expect(screen.getByRole('button', { name: 'Generate workout' })
      .compareDocumentPosition(screen.getByText('Using My plan equipment')))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.getByText('No on-demand workouts are available in this app build.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Start blank' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Generate workout' })).toBeEnabled()
    expect(screen.queryByText('Paused workouts')).not.toBeInTheDocument()
    expect(screen.queryByText('Active program')).not.toBeInTheDocument()
  })

  it('surfaces a blank-workout start failure without navigating', async () => {
    const error = new Error('Workout write failed')
    mocks.createWorkout.mockRejectedValue(error)
    const user = userEvent.setup()

    render(<WorkoutHome />)
    await user.click(screen.getByRole('button', { name: 'Start blank' }))

    await waitFor(() => {
      expect(mocks.reportError).toHaveBeenCalledWith(
        error,
        'Could not start workout',
        expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
      )
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Start blank' })).toBeEnabled()
  })

  it('surfaces a failed saved-workout import with a retry and restores the import control', async () => {
    const error = new Error('Template file is malformed')
    mocks.importWorkoutTemplateJson.mockRejectedValue(error)
    const user = userEvent.setup()

    render(<WorkoutHome />)
    const input = document.querySelector('input[accept=".json,application/json"]')
    if (!(input instanceof HTMLInputElement)) throw new Error('Template import input was not rendered')
    const file = new File(['{}'], 'saved-workout.json', { type: 'application/json' })
    Object.defineProperty(file, 'text', { value: vi.fn().mockResolvedValue('{}') })
    await user.upload(input, file)

    await waitFor(() => {
      expect(mocks.importWorkoutTemplateJson).toHaveBeenCalledWith('{}')
      expect(mocks.reportError).toHaveBeenCalledWith(
        error,
        'Could not import template',
        expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
      )
    })
    expect(screen.getByRole('button', { name: 'Import' })).toBeEnabled()
    expect(screen.queryByText('Saved workout imported.')).not.toBeInTheDocument()
  })

  it('confirms a successful saved-workout import on the rendered screen', async () => {
    const user = userEvent.setup()
    render(<WorkoutHome />)
    const input = document.querySelector('input[accept=".json,application/json"]')
    if (!(input instanceof HTMLInputElement)) throw new Error('Template import input was not rendered')
    const file = new File(['{"kind":"template"}'], 'saved-workout.json', { type: 'application/json' })
    Object.defineProperty(file, 'text', { value: vi.fn().mockResolvedValue('{"kind":"template"}') })

    await user.upload(input, file)

    await waitFor(() => {
      expect(mocks.importWorkoutTemplateJson).toHaveBeenCalledWith('{"kind":"template"}')
      expect(screen.getByText('Saved workout imported.')).toBeVisible()
    })
  })

  it('shows paused workouts newest-first and resumes the selected session', async () => {
    const user = userEvent.setup()
    render(<WorkoutHome />)

    const section = screen.getByText('Paused workouts').closest('section')
    if (!section) throw new Error('Paused-workout section was not rendered')
    expect(within(section).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('Newest paused'),
      expect.stringContaining('Older paused'),
    ])

    await user.click(within(section).getAllByRole('button', { name: 'Resume' })[0])

    await waitFor(() => {
      expect(mocks.resumeWorkout).toHaveBeenCalledWith('paused-new')
      expect(mocks.navigate).toHaveBeenCalledWith('/workout/paused-new')
    })
  })

  it('shows the active profile and switches profiles without navigating', async () => {
    const user = userEvent.setup()
    render(<WorkoutHome />)

    expect(screen.getByRole('button', { name: 'Home gym active' })).toBeVisible()
    expect(screen.getByText('2 equipment · 1 machine stations · 5.5 lb step')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Use Commercial gym' }))

    await waitFor(() => {
      expect(mocks.applyGymProfile).toHaveBeenCalledWith('gp-commercial')
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
  })

  it('shows an active profile with no configured machine stations', () => {
    mocks.plan = makePlan({ activeGymProfileId: 'gp-commercial' })
    mocks.settings.units = 'kg'

    render(<WorkoutHome />)

    expect(screen.getByRole('heading', { name: 'Commercial gym' })).toBeVisible()
    expect(screen.getByText('3 equipment · 0 machine stations · 1.25 kg step')).toBeVisible()
  })

  it('generates a picked-muscle session with transient duration and equipment controls', async () => {
    const user = userEvent.setup()
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Pick muscles' }))
    await user.click(screen.getByRole('button', { name: 'Chest' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Custom workout duration (minutes)' }), '30')
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Custom workout equipment mode' }),
      'custom',
    )
    await user.click(screen.getByRole('button', { name: 'Select barbell for this workout' }))
    await user.click(screen.getByRole('button', { name: 'Select dumbbell for this workout' }))
    await user.click(screen.getByRole('button', { name: 'Generate 1 muscle' }))

    await waitFor(() => {
      expect(mocks.generateAndCreateWorkout).toHaveBeenCalledWith({
        muscleGroupIds: [1],
        sessionDurationMin: 30,
        sessionBodyweightOnly: false,
        sessionEquipment: ['barbell', 'dumbbell'],
      })
    })
    expect(mocks.navigate).toHaveBeenCalledWith('/workout/generated-workout')
  })

  it('requires an explicit muscle selection before generating a custom session', async () => {
    const user = userEvent.setup()
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Pick muscles' }))

    const generateButton = screen.getByRole('button', { name: 'Select a muscle' })
    expect(generateButton).toBeDisabled()
    await user.click(generateButton)
    expect(mocks.generateAndCreateWorkout).not.toHaveBeenCalled()
  })

  it('passes every canonical muscle in display order when all muscles are selected', async () => {
    const user = userEvent.setup()
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Pick muscles' }))
    for (const muscle of muscleNames) {
      await user.click(screen.getByRole('button', { name: muscle }))
    }
    await user.click(screen.getByRole('button', { name: 'Generate 14 muscles' }))

    await waitFor(() => {
      expect(mocks.generateAndCreateWorkout).toHaveBeenCalledWith({
        muscleGroupIds: Array.from({ length: 14 }, (_, index) => index + 1),
      })
    })
  })

  it('uses bodyweight mode for one workout without mutating the saved plan', async () => {
    const user = userEvent.setup()
    const savedPlan = structuredClone(mocks.plan)
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Pick muscles' }))
    await user.click(screen.getByRole('button', { name: 'Chest' }))
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Custom workout equipment mode' }),
      'bodyweight',
    )
    await user.click(screen.getByRole('button', { name: 'Generate 1 muscle' }))

    await waitFor(() => {
      expect(mocks.generateAndCreateWorkout).toHaveBeenCalledWith({
        muscleGroupIds: [1],
        sessionBodyweightOnly: true,
      })
    })
    expect(mocks.plan).toEqual(savedPlan)
  })

  it('flags a muscle just under the threshold as recovering instead of rounding it up to 35%', async () => {
    mocks.recovery = [{ muscleGroupId: 1, recoveredPct: 34.6 }]
    try {
      const user = userEvent.setup()
      render(<WorkoutHome />)
      await user.click(screen.getByRole('button', { name: 'Pick muscles' }))
      const chest = screen.getByRole('button', { name: 'Chest, 34% recovered, recovering' })
      expect(within(chest).getByText('34%')).toHaveClass('text-warning')
    } finally {
      mocks.recovery = undefined
    }
  })

  it('shows each muscle recovery in the picker and flags ones under the generator threshold', async () => {
    mocks.recovery = [
      { muscleGroupId: 1, recoveredPct: 12.4 },
      { muscleGroupId: 2, recoveredPct: 88 },
    ]
    try {
      const user = userEvent.setup()
      render(<WorkoutHome />)
      await user.click(screen.getByRole('button', { name: 'Pick muscles' }))

      const chest = screen.getByRole('button', { name: 'Chest, 12% recovered, recovering' })
      expect(chest).toHaveTextContent('12%')
    expect(within(chest).getByText('12%')).toHaveClass('text-warning')
      expect(screen.getByRole('button', { name: 'Shoulders, 88% recovered' })).toHaveTextContent('88%')
      // Still selectable: it can be combined with recovered muscles.
      await user.click(chest)
      expect(chest).toHaveAttribute('aria-pressed', 'true')
    } finally {
      mocks.recovery = undefined
    }
  })

  it('lists saved and recent workouts before the built-in catalog', () => {
    vi.mocked(useLiveQuery).mockReturnValue([])
    render(<WorkoutHome />)
    const saved = screen.getByText('Saved workouts')
    const catalog = screen.getAllByText('On-demand workouts', { exact: false })[0]
    expect(saved.compareDocumentPosition(catalog) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('reports a blocked muscle request without offering a retry that would fail again', async () => {
    const blocked = new WorkoutRequestBlockedError('Chest (0%) is still recovering.')
    mocks.generateAndCreateWorkout.mockRejectedValueOnce(blocked)
    const user = userEvent.setup()
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Pick muscles' }))
    await user.click(screen.getByRole('button', { name: 'Chest' }))
    await user.click(screen.getByRole('button', { name: 'Generate 1 muscle' }))

    await waitFor(() => expect(mocks.reportError).toHaveBeenCalledWith(blocked, 'Could not generate workout'))
  })

  it('rejects unsupported custom durations before generation', async () => {
    const user = userEvent.setup()
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Pick muscles' }))
    await user.click(screen.getByRole('button', { name: 'Chest' }))
    const duration = screen.getByRole('spinbutton', { name: 'Custom workout duration (minutes)' })
    await user.type(duration, '9')
    await user.click(screen.getByRole('button', { name: 'Generate 1 muscle' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Workout duration must be 10–180 minutes')
    expect(mocks.generateAndCreateWorkout).not.toHaveBeenCalled()

    await user.clear(duration)
    await user.type(duration, '181')
    await user.click(screen.getByRole('button', { name: 'Generate 1 muscle' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Workout duration must be 10–180 minutes')
    expect(mocks.generateAndCreateWorkout).not.toHaveBeenCalled()
  })

  it('requires a concrete equipment choice in custom-equipment mode', async () => {
    const user = userEvent.setup()
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Pick muscles' }))
    await user.click(screen.getByRole('button', { name: 'Chest' }))
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Custom workout equipment mode' }),
      'custom',
    )

    expect(screen.getByRole('button', { name: 'Choose equipment' })).toBeDisabled()
    expect(mocks.generateAndCreateWorkout).not.toHaveBeenCalled()
  })

  it('recovers after generator failure without navigating to a phantom workout', async () => {
    const user = userEvent.setup()
    mocks.generateAndCreateWorkout.mockRejectedValueOnce(new Error('No eligible exercises'))
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Pick muscles' }))
    await user.click(screen.getByRole('button', { name: 'Chest' }))
    await user.click(screen.getByRole('button', { name: 'Generate 1 muscle' }))

    await waitFor(() => {
      expect(mocks.reportError).toHaveBeenCalledWith(
        expect.any(Error),
        'Could not generate workout',
        expect.objectContaining({ label: 'Retry' }),
      )
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Generate 1 muscle' })).toBeEnabled()
  })

  it('shows on-demand start progress and navigates only after creation succeeds', async () => {
    const user = userEvent.setup()
    let resolveStart!: (workoutId: string) => void
    mocks.onDemandWorkouts = [onDemandWorkout]
    mocks.createWorkoutFromOnDemand.mockReturnValueOnce(
      new Promise<string>((resolve) => {
        resolveStart = resolve
      }),
    )
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Start Bodyweight Foundation' }))

    expect(mocks.createWorkoutFromOnDemand).toHaveBeenCalledWith('bodyweight-foundation')
    expect(screen.getByRole('button', { name: 'Starting Bodyweight Foundation' })).toBeDisabled()
    expect(mocks.navigate).not.toHaveBeenCalled()

    await act(async () => {
      resolveStart('on-demand-workout')
      await Promise.resolve()
    })
    expect(mocks.navigate).toHaveBeenCalledWith('/workout/on-demand-workout')
  })

  it('shows an inline on-demand error and restores the start control after failure', async () => {
    const user = userEvent.setup()
    mocks.onDemandWorkouts = [onDemandWorkout]
    mocks.createWorkoutFromOnDemand.mockRejectedValueOnce(new Error('IndexedDB failed'))
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Start Bodyweight Foundation' }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Could not start this on-demand workout. No workout was created.',
      )
    })
    expect(mocks.reportError).toHaveBeenCalledWith(
      expect.any(Error),
      'Could not start on-demand workout',
      expect.objectContaining({ label: 'Retry' }),
    )
    expect(mocks.navigate).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Start Bodyweight Foundation' })).toBeEnabled()
  })

  it('refreshes transient equipment choices after a new custom label is hydrated', async () => {
    const user = userEvent.setup()
    const view = render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Pick muscles' }))
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Custom workout equipment mode' }),
      'custom',
    )
    expect(screen.queryByRole('button', { name: 'Select lever machine for this workout' })).not.toBeInTheDocument()

    try {
      mocks.equipment.push('lever machine')
      view.rerender(<WorkoutHome />)

      expect(screen.getByRole('button', { name: 'Select lever machine for this workout' })).toBeVisible()
    } finally {
      mocks.equipment.pop()
    }
  })

  it('shows the local training-day status and plan link', () => {
    const userNow = new Date(2026, 7, 2, 12)
    vi.useFakeTimers()
    vi.setSystemTime(userNow)
    mocks.plan = makePlan({ scheduleDays: [0], sessionDurationMin: 45 })
    try {
      render(<WorkoutHome />)

      expect(screen.getByText('Training day · 45 minutes')).toBeVisible()
      expect(screen.getByRole('link', { name: 'Edit schedule' })).toHaveAttribute('href', '/plan')
    } finally {
      vi.useRealTimers()
    }
  })

  it('uses the active program schedule before the general plan schedule', () => {
    const userNow = new Date(2026, 7, 2, 12)
    vi.useFakeTimers()
    vi.setSystemTime(userNow)
    mocks.plan = makePlan({ scheduleDays: [0], sessionDurationMin: 45 })
    configureLiveQueries([activeProgram])
    try {
      render(<WorkoutHome />)

      expect(screen.getByText('Rest day · next Tuesday')).toBeVisible()
      expect(screen.queryByText('Training day · 45 minutes')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows and skips the active program rest slot without starting a workout', async () => {
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      const source = String(query)
      if (source.includes("'in_progress'")) return []
      if (source.includes("'planned'")) return pausedWorkouts
      if (source.includes("'completed'")) return []
      if (source.includes('listTemplateSummaries')) return []
      if (source.includes('listProgramSummaries')) return [activeProgram]
      if (source.includes('listGymProfileSummaries')) return gymProfiles
      if (source.includes('listProgramDaySummaries')) {
        return [{ template: { id: 'rest-1', name: 'Recovery day', isRestDay: true }, exerciseCount: 0 }]
      }
      return []
    }) as never)
    const user = userEvent.setup()
    let resolveSkip!: () => void
    mocks.skipProgramRestDay.mockReturnValueOnce(new Promise<void>((resolve) => {
      resolveSkip = resolve
    }))

    render(<WorkoutHome />)

    expect(screen.getByText('Next: Recovery day · rest day')).toBeVisible()
    await user.click(screen.getByRole('button', {
      name: 'Skip rest day Recovery day in Strength Block',
    }))
    expect(screen.getByRole('button', {
      name: 'Skipping rest day Recovery day in Strength Block',
    })).toBeDisabled()

    await act(async () => {
      resolveSkip()
      await Promise.resolve()
    })

    await waitFor(() => {
      expect(mocks.skipProgramRestDay).toHaveBeenCalledWith('prog-strength')
    })
    expect(mocks.navigate).not.toHaveBeenCalled()
  })

  it('starts a populated active program training day and exposes the pending state', async () => {
    const trainingProgram: ProgramSummary = {
      ...activeProgram,
      program: {
        ...activeProgram.program,
        scheduleDays: [new Date().getDay()],
        sessionDurationMin: 55,
      },
    }
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      const source = String(query)
      if (source.includes("'in_progress'")) return []
      if (source.includes("'planned'")) return pausedWorkouts
      if (source.includes("'completed'")) return []
      if (source.includes('listTemplateSummaries')) return []
      if (source.includes('listProgramSummaries')) return [trainingProgram]
      if (source.includes('listGymProfileSummaries')) return gymProfiles
      if (source.includes('listProgramDaySummaries')) {
        return [{ template: { id: 'day-1', name: 'Build day' }, exerciseCount: 1 }]
      }
      return []
    }) as never)
    let resolveStart!: (workoutId: string) => void
    mocks.createWorkoutFromProgramNextDay.mockReturnValueOnce(
      new Promise<string>((resolve) => {
        resolveStart = resolve
      }),
    )
    const user = userEvent.setup()

    render(<WorkoutHome />)

    expect(screen.getByText('Training day · 55 minutes')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Start Build day in Strength Block' }))

    expect(mocks.createWorkoutFromProgramNextDay).toHaveBeenCalledWith('prog-strength')
    expect(screen.getByRole('button', { name: 'Starting Build day in Strength Block' })).toBeDisabled()

    await act(async () => {
      resolveStart('program-workout')
      await Promise.resolve()
    })
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/workout/program-workout')
    })
  })

  it('shows recent completed sessions and the local backup affordance', async () => {
    const recentWorkouts: Workout[] = [
      {
        id: 'recent-complete',
        name: 'Completed upper day',
        status: 'completed',
        source: 'manual',
        startedAt: 3_000,
        completedAt: 4_000,
        programId: null,
        programTemplateId: null,
        programCycleIndex: null,
        generationReasons: [],
      },
      {
        id: 'recent-open-ended',
        name: 'Completed without finish time',
        status: 'completed',
        source: 'manual',
        startedAt: 2_000,
        completedAt: null,
        programId: null,
        programTemplateId: null,
        programCycleIndex: null,
        generationReasons: [],
      },
    ]
    let callIndex = 0
    vi.mocked(useLiveQuery).mockImplementation(() => {
      const values = [[], pausedWorkouts, recentWorkouts, [], [], gymProfiles, []]
      return values[callIndex++] as never
    })
    const user = userEvent.setup()

    render(<WorkoutHome />)

    expect(screen.getByText('Completed upper day')).toBeVisible()
    expect(screen.getByText('Completed without finish time')).toBeVisible()
    const completedRow = screen.getByText('Completed upper day').closest('li')
    const openEndedRow = screen.getByText('Completed without finish time').closest('li')
    if (!completedRow || !openEndedRow) throw new Error('Recent workout rows were not rendered')
    expect(within(completedRow).getByRole('button')).toHaveTextContent(new Date(4_000).toLocaleDateString())
    expect(within(openEndedRow).getByRole('button').textContent).toMatch(/^Completed without finish time\s*$/)
    expect(screen.getByText(/Your log is saved on this device/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: /Completed upper day/ }))

    expect(mocks.navigate).toHaveBeenCalledWith('/log/recent-complete')
  })

  it('does not offer a start action for an empty active program day', () => {
    const values = [
      [],
      pausedWorkouts,
      [],
      [],
      [activeProgram],
      gymProfiles,
      [{ template: { id: 'day-1', name: 'Build day' }, exerciseCount: 0 }],
    ]
    let callIndex = 0
    vi.mocked(useLiveQuery).mockImplementation(() => values[callIndex++] as never)

    render(<WorkoutHome />)

    expect(screen.getByText('Next: Build day')).toBeVisible()
    expect(
      screen.getByText('Add at least one exercise in My plan before starting this day.'),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Start Build day in Strength Block' })).toBeDisabled()
  })

  it('switches dashboard analytics between all workouts and the active program', async () => {
    const user = userEvent.setup()
    configureLiveQueries([activeProgram])

    render(<WorkoutHome />)

    expect(screen.queryByRole('button', { name: 'All logged workouts' })).not.toBeInTheDocument()
    await user.click(screen.getByText('Training insights'))

    expect(screen.getByRole('button', { name: 'All logged workouts' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('weekly-target-scope')).toHaveTextContent('all_workouts:all')
    expect(screen.getByTestId('strength-trend-scope')).toHaveTextContent('all_workouts:all')
    expect(screen.getByTestId('recent-pr-scope')).toHaveTextContent('all_workouts:all')
    expect(screen.getByTestId('volume-mix-scope')).toHaveTextContent('all_workouts:all')
    expect(screen.getByTestId('top-exercises-scope')).toHaveTextContent('all_workouts:all')

    await user.click(screen.getByRole('button', { name: 'Active program' }))

    expect(screen.getByRole('button', { name: 'Active program' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('weekly-target-scope')).toHaveTextContent('active_program:prog-strength')
    expect(screen.getByTestId('strength-trend-scope')).toHaveTextContent('active_program:prog-strength')
    expect(screen.getByTestId('recent-pr-scope')).toHaveTextContent('active_program:prog-strength')
    expect(screen.getByTestId('volume-mix-scope')).toHaveTextContent('active_program:prog-strength')
    expect(screen.getByTestId('top-exercises-scope')).toHaveTextContent('active_program:prog-strength')
    expect(screen.getByText('Showing Strength Block history.')).toBeVisible()
  })

  it('keeps active-program analytics empty when the selected program disappears', async () => {
    let currentPrograms: ProgramSummary[] = [activeProgram]
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      const source = String(query)
      if (source.includes("'in_progress'")) return []
      if (source.includes("'planned'")) return pausedWorkouts
      if (source.includes("'completed'")) return []
      if (source.includes('listTemplateSummaries')) return []
      if (source.includes('listProgramSummaries')) return currentPrograms
      if (source.includes('listGymProfileSummaries')) return gymProfiles
      if (source.includes('listProgramDaySummaries')) return []
      return []
    }) as never)
    const user = userEvent.setup()
    const view = render(<WorkoutHome />)

    await user.click(screen.getByText('Training insights'))
    await user.click(screen.getByRole('button', { name: 'Active program' }))
    expect(screen.getByTestId('weekly-target-scope')).toHaveTextContent('active_program:prog-strength')

    currentPrograms = []
    view.rerender(<WorkoutHome />)

    expect(screen.getByTestId('weekly-target-scope')).toHaveTextContent('active_program:none')
    expect(screen.getByTestId('strength-trend-scope')).toHaveTextContent('active_program:none')
  })

  it('keeps an empty saved workout visible without offering a broken start', () => {
    const emptyTemplate: TemplateSummary = {
      template: {
        id: 'wt-empty',
        name: 'Imported empty workout',
        notes: null,
        source: 'manual',
        sourceWorkoutId: null,
        programId: null,
        programOrderIndex: null,
        createdAt: 1,
        updatedAt: 2,
      },
      exerciseCount: 0,
    }
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      if (String(query).includes('listTemplateSummaries')) return [emptyTemplate]
      return []
    }) as never)

    render(<WorkoutHome />)

    const row = screen.getByText('Imported empty workout').closest('li')
    if (!row) throw new Error('Empty saved-workout row was not rendered')
    const startButton = within(row).getByRole('button', { name: /No exercises/ })
    expect(startButton).toBeDisabled()
    expect(startButton).toHaveAttribute('title', 'Add an exercise before starting this saved workout.')
    expect(within(row).getByRole('button', { name: 'Edit' })).toBeVisible()
    expect(within(row).getByRole('button', { name: 'Export' })).toBeVisible()
  })

  it('renders saved-workout loading and empty editor states after entry', async () => {
    const savedTemplate: TemplateSummary = {
      template: {
        id: 'wt-editor-states',
        name: 'Editor states',
        notes: null,
        source: 'manual',
        sourceWorkoutId: null,
        programId: null,
        programOrderIndex: null,
        createdAt: 1,
        updatedAt: 2,
      },
      exerciseCount: 0,
    }
    let editorRows: TemplateExercise[] | undefined
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      const source = String(query)
      if (source.includes('listTemplateSummaries')) return [savedTemplate]
      if (source.includes('getTemplateExercises')) return editorRows
      return []
    }) as never)
    const user = userEvent.setup()
    const view = render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByRole('status', { name: 'Loading saved workout exercises' })).toBeVisible()

    editorRows = []
    view.rerender(<WorkoutHome />)

    expect(screen.getByText('No exercises in this saved workout')).toBeVisible()
    expect(screen.getByText('Add an exercise above to build this reusable workout.')).toBeVisible()
  })

  it('starts a multi-exercise saved workout and exposes its in-flight state', async () => {
    const savedTemplate: TemplateSummary = {
      template: {
        id: 'wt-lower',
        name: 'Lower day',
        notes: null,
        source: 'manual',
        sourceWorkoutId: null,
        programId: null,
        programOrderIndex: null,
        createdAt: 1,
        updatedAt: 2,
      },
      exerciseCount: 2,
    }
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      if (String(query).includes('listTemplateSummaries')) return [savedTemplate]
      return []
    }) as never)
    let resolveStart!: (workoutId: string) => void
    mocks.createWorkoutFromTemplateWithOptions.mockReturnValueOnce(
      new Promise<string>((resolve) => {
        resolveStart = resolve
      }),
    )
    const user = userEvent.setup()

    render(<WorkoutHome />)
    const row = screen.getByText('Lower day').closest('li')
    if (!row) throw new Error('Saved workout row was not rendered')
    expect(within(row).getByText('2 exercises · tap to start')).toBeVisible()

    await user.click(within(row).getByRole('button', { name: /Lower day/ }))

    expect(mocks.createWorkoutFromTemplateWithOptions).toHaveBeenCalledWith('wt-lower', {})
    expect(within(row).getByText('Starting...')).toBeVisible()

    await act(async () => {
      resolveStart('template-workout')
      await Promise.resolve()
    })
    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/workout/template-workout')
    })
  })

  it('exposes saved-workout export and duplicate progress states', async () => {
    const savedTemplate: TemplateSummary = {
      template: {
        id: 'wt-actions',
        name: 'Action day',
        notes: null,
        source: 'manual',
        sourceWorkoutId: null,
        programId: null,
        programOrderIndex: null,
        createdAt: 1,
        updatedAt: 2,
      },
      exerciseCount: 1,
    }
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      if (String(query).includes('listTemplateSummaries')) return [savedTemplate]
      return []
    }) as never)
    const createObjectURL = vi.fn().mockReturnValue('blob:saved-workout')
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() })
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    let resolveExport!: (json: string) => void
    mocks.exportWorkoutTemplateJson.mockReturnValueOnce(new Promise<string>((resolve) => {
      resolveExport = resolve
    }))
    let resolveDuplicate!: () => void
    mocks.duplicateTemplate.mockReturnValueOnce(new Promise<void>((resolve) => {
      resolveDuplicate = resolve
    }))
    const user = userEvent.setup()

    render(<WorkoutHome />)
    const row = screen.getByText('Action day').closest('li')
    if (!row) throw new Error('Saved workout row was not rendered')

    await user.click(within(row).getByRole('button', { name: 'Export' }))
    expect(within(row).getByRole('button', { name: 'Exporting...' })).toBeDisabled()
    resolveExport('{}')
    await waitFor(() => expect(screen.getByText('Saved workout exported.')).toBeVisible())

    await user.click(within(row).getByRole('button', { name: 'Duplicate' }))
    expect(within(row).getByRole('button', { name: 'Duplicating...' })).toBeDisabled()
    resolveDuplicate()
    await waitFor(() => expect(screen.getByText('Saved workout duplicated.')).toBeVisible())
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob))
    anchorClick.mockRestore()
    vi.unstubAllGlobals()
  })

  it('edits and saves a saved workout prescription without changing its exercise identity', async () => {
    const savedTemplate: TemplateSummary = {
      template: {
        id: 'wt-upper',
        name: 'Upper day',
        notes: null,
        source: 'from_workout',
        sourceWorkoutId: 'w-old',
        programId: null,
        programOrderIndex: null,
        createdAt: 1,
        updatedAt: 2,
      },
      exerciseCount: 1,
    }
    const slot: TemplateExercise = {
      id: 'te-bench',
      templateId: 'wt-upper',
      exerciseId: 'bench',
      orderIndex: 0,
      isFocus: true,
      supersetGroup: null,
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 80,
      targetDurationS: null,
      warmupSets: [{ reps: 5, weightKg: 40 }],
      restSeconds: 90,
    }
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      const source = String(query)
      if (source.includes('listTemplateSummaries')) return [savedTemplate]
      if (source.includes('getTemplateExercises')) return [slot]
      return []
    }) as never)
    const user = userEvent.setup()

    render(<WorkoutHome />)
    const row = screen.getByText('Upper day').closest('li')
    if (!row) throw new Error('Saved workout row was not rendered')
    expect(within(row).getByText('1 exercise · tap to start')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    expect(within(row).getByRole('combobox', { name: 'Weight adaptation for Upper day' })).toHaveValue('original_template')
    const regenerateToggle = screen.getByRole('button', { name: 'Generate fresh workout from current recovery' })
    const regenerateSpans = regenerateToggle.querySelectorAll('span')
    expect(regenerateSpans[1]).toHaveClass('bg-raised')
    expect(regenerateSpans[2]).toHaveClass('left-0.5')
    await user.click(regenerateToggle)
    expect(screen.getByText('Uses your current plan, recovery, and equipment. The saved template stays unchanged.')).toBeVisible()
    expect(screen.getByDisplayValue('Keep template weights')).toBeDisabled()
    expect(regenerateSpans[1]).toHaveClass('bg-accent')
    expect(regenerateSpans[2]).toHaveClass('left-[22px]')

    await user.clear(screen.getByRole('spinbutton', { name: 'Sets for Exercise 1: bench' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Sets for Exercise 1: bench' }), '5')
    await user.clear(screen.getByRole('spinbutton', { name: 'Reps for Exercise 1: bench' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Reps for Exercise 1: bench' }), '10')
    await user.clear(screen.getByRole('spinbutton', { name: 'Weight in kilograms for Exercise 1: bench' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Weight in kilograms for Exercise 1: bench' }), '82.5')
    await user.clear(screen.getByRole('spinbutton', { name: 'Rest for Exercise 1: bench' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Rest for Exercise 1: bench' }), '120')
    await user.click(screen.getByRole('button', { name: 'Save prescription for Exercise 1: bench' }))

    expect(mocks.updateTemplateExercisePrescription).toHaveBeenCalledWith('te-bench', {
      targetSets: 5,
      targetReps: 10,
      targetWeightKg: 82.5,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      tempoNotes: null,
      targetRir: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: [{ reps: 5, weightKg: 40 }],
      restSeconds: 120,
    })
  })

  it('names saved exercise controls by slot and keeps reorder/remove targets touch sized', async () => {
    const savedTemplate: TemplateSummary = {
      template: {
        id: 'wt-repeated-exercise',
        name: 'Repeated lift day',
        notes: null,
        source: 'manual',
        sourceWorkoutId: null,
        programId: null,
        programOrderIndex: null,
        createdAt: 1,
        updatedAt: 2,
      },
      exerciseCount: 2,
    }
    const slots: TemplateExercise[] = [
      {
        id: 'te-bench-1',
        templateId: 'wt-repeated-exercise',
        exerciseId: 'bench',
        orderIndex: 0,
        isFocus: false,
        supersetGroup: null,
        targetSets: 3,
        targetReps: 8,
        targetWeightKg: 80,
        restSeconds: 90,
      },
      {
        id: 'te-bench-2',
        templateId: 'wt-repeated-exercise',
        exerciseId: 'bench',
        orderIndex: 1,
        isFocus: false,
        supersetGroup: null,
        targetSets: 2,
        targetReps: 12,
        targetWeightKg: 60,
        restSeconds: 90,
      },
    ]
    mocks.getExercise.mockReturnValue({ id: 'bench', name: 'Bench Press' })
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      const source = String(query)
      if (source.includes('listTemplateSummaries')) return [savedTemplate]
      if (source.includes('getTemplateExercises')) return slots
      return []
    }) as never)
    const confirmMock = vi.fn().mockReturnValue(true)
    vi.stubGlobal('confirm', confirmMock)
    const user = userEvent.setup()

    try {
      render(<WorkoutHome />)
      await user.click(screen.getByRole('button', { name: 'Edit' }))

      const moveFirstDown = screen.getByRole('button', { name: 'Move Exercise 1: Bench Press down' })
      const moveSecondUp = screen.getByRole('button', { name: 'Move Exercise 2: Bench Press up' })
      const removeSecond = screen.getByRole('button', { name: 'Remove Exercise 2: Bench Press from saved workout' })
      expect(screen.getByRole('button', { name: 'Replace Exercise 1: Bench Press' })).toBeVisible()
      expect(screen.getByRole('button', { name: 'Replace Exercise 2: Bench Press' })).toBeVisible()
      expect(screen.getByRole('spinbutton', { name: 'Sets for Exercise 1: Bench Press' })).toBeVisible()
      expect(screen.getByRole('spinbutton', { name: 'Sets for Exercise 2: Bench Press' })).toBeVisible()
      expect(screen.getByRole('button', { name: 'Save prescription for Exercise 1: Bench Press' })).toBeVisible()
      expect(screen.getByRole('button', { name: 'Save prescription for Exercise 2: Bench Press' })).toBeVisible()
      expect(moveFirstDown).toHaveClass('h-11', 'w-11')
      expect(moveSecondUp).toHaveClass('h-11', 'w-11')
      expect(removeSecond).toHaveClass('h-11', 'w-11')
      expect(screen.getByRole('button', { name: 'Move Exercise 1: Bench Press up' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Move Exercise 2: Bench Press down' })).toBeDisabled()

      await user.click(screen.getByRole('button', { name: 'Replace Exercise 2: Bench Press' }))
      expect(screen.getByRole('button', { name: 'Close replacement options for Exercise 2: Bench Press' })).toBeVisible()
      await user.click(moveFirstDown)
      await waitFor(() => expect(mocks.moveTemplateExercise).toHaveBeenCalledWith('te-bench-1', 1))

      await user.click(removeSecond)
      expect(confirmMock).toHaveBeenCalledWith('Remove "Exercise 2: Bench Press" from the saved workout?')
      await waitFor(() => expect(mocks.removeTemplateExercise).toHaveBeenCalledWith('te-bench-2'))
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('authors fixed timed rounds through a saved workout editor', async () => {
    const savedTemplate: TemplateSummary = {
      template: {
        id: 'wt-cardio',
        name: 'Cardio block',
        notes: null,
        source: 'manual',
        sourceWorkoutId: null,
        programId: null,
        programOrderIndex: null,
        createdAt: 1,
        updatedAt: 2,
      },
      exerciseCount: 1,
    }
    const slot: TemplateExercise = {
      id: 'te-cardio',
      templateId: 'wt-cardio',
      exerciseId: 'treadmill',
      orderIndex: 0,
      isFocus: true,
      supersetGroup: null,
      targetSets: 1,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: null,
      warmupSets: null,
      restSeconds: 30,
    }
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      const source = String(query)
      if (source.includes('listTemplateSummaries')) return [savedTemplate]
      if (source.includes('getTemplateExercises')) return [slot]
      return []
    }) as never)
    mocks.getExercise.mockReturnValue({ id: 'treadmill', name: 'treadmill', category: 'cardio' })
    const user = userEvent.setup()

    render(<WorkoutHome />)
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    await user.clear(screen.getByRole('spinbutton', { name: 'Sets for Exercise 1: treadmill' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Sets for Exercise 1: treadmill' }), '6')
    await user.type(screen.getByRole('spinbutton', { name: 'Duration for Exercise 1: treadmill' }), '45')
    await user.type(screen.getByRole('textbox', { name: 'Round durations for Exercise 1: treadmill' }), '30, 45, 60, 45, 30, 30')
    await user.type(screen.getByRole('textbox', { name: 'Round rest for Exercise 1: treadmill' }), '15, 20, 25, 20, 15, 15')
    await user.click(screen.getByRole('button', { name: 'Save prescription for Exercise 1: treadmill' }))

    expect(mocks.updateTemplateExercisePrescription).toHaveBeenCalledWith('te-cardio', {
      targetSets: 6,
      targetReps: null,
      targetWeightKg: null,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      tempoNotes: null,
      targetRir: null,
      targetDurationS: 45,
      roundDurationsS: [30, 45, 60, 45, 30, 30],
      roundRestSeconds: [15, 20, 25, 20, 15, 15],
      warmupSets: null,
      restSeconds: 30,
    })
  })

  it('offers ranked saved-workout replacements and updates the selected slot', async () => {
    const savedTemplate: TemplateSummary = {
      template: {
        id: 'wt-upper',
        name: 'Upper day',
        notes: null,
        source: 'from_workout',
        sourceWorkoutId: 'w-old',
        programId: null,
        programOrderIndex: null,
        createdAt: 1,
        updatedAt: 2,
      },
      exerciseCount: 1,
    }
    const slot: TemplateExercise = {
      id: 'te-bench',
      templateId: 'wt-upper',
      exerciseId: 'bench',
      orderIndex: 0,
      isFocus: true,
      supersetGroup: null,
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 80,
      targetDurationS: null,
      warmupSets: [{ reps: 5, weightKg: 40 }],
      restSeconds: 90,
    }
    mocks.getExercise.mockReturnValue({ id: 'bench', name: 'Bench Press' })
    mocks.listReplacementCandidates.mockReturnValue([
      {
        exercise: { id: 'replacement', name: 'Incline Press' },
        score: 100,
        reasons: ['Shares primary Chest', 'Same compound movement'],
      },
    ])
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      const source = String(query)
      if (source.includes('listTemplateSummaries')) return [savedTemplate]
      if (source.includes('getTemplateExercises')) return [slot]
      return []
    }) as never)
    const user = userEvent.setup()

    render(<WorkoutHome />)
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const row = screen.getByText('Bench Press').closest('li')
    if (!row) throw new Error('Saved exercise row was not rendered')
    await user.click(within(row).getByRole('button', { name: 'Replace Exercise 1: Bench Press' }))

    expect(screen.getByText('Choose a similar exercise')).toBeVisible()
    expect(mocks.listReplacementCandidates).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'bench' }),
      expect.objectContaining({ recentExerciseTimestampsById: mocks.recentExerciseTimestampsById }),
    )
    await user.click(screen.getByRole('button', { name: /Incline Press/ }))

    await waitFor(() => {
      expect(mocks.replaceTemplateExercise).toHaveBeenCalledWith('te-bench', 'replacement')
    })
  })

  it('keeps the saved exercise available and retries after a replacement write fails', async () => {
    const savedTemplate: TemplateSummary = {
      template: {
        id: 'wt-upper',
        name: 'Upper day',
        notes: null,
        source: 'from_workout',
        sourceWorkoutId: 'w-old',
        programId: null,
        programOrderIndex: null,
        createdAt: 1,
        updatedAt: 2,
      },
      exerciseCount: 1,
    }
    const slot: TemplateExercise = {
      id: 'te-bench',
      templateId: 'wt-upper',
      exerciseId: 'bench',
      orderIndex: 0,
      isFocus: true,
      supersetGroup: null,
      targetSets: 3,
      targetReps: 8,
      targetWeightKg: 80,
      targetDurationS: null,
      warmupSets: [{ reps: 5, weightKg: 40 }],
      restSeconds: 90,
    }
    const error = new Error('Template write failed')
    mocks.getExercise.mockReturnValue({ id: 'bench', name: 'Bench Press' })
    mocks.listReplacementCandidates.mockReturnValue([
      {
        exercise: { id: 'replacement', name: 'Incline Press' },
        score: 100,
        reasons: ['Shares primary Chest', 'Same compound movement'],
      },
    ])
    mocks.replaceTemplateExercise
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined)
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      const source = String(query)
      if (source.includes('listTemplateSummaries')) return [savedTemplate]
      if (source.includes('getTemplateExercises')) return [slot]
      return []
    }) as never)
    const user = userEvent.setup()

    render(<WorkoutHome />)
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const row = screen.getByText('Bench Press').closest('li')
    if (!row) throw new Error('Saved exercise row was not rendered')
    await user.click(within(row).getByRole('button', { name: 'Replace Exercise 1: Bench Press' }))
    await user.click(screen.getByRole('button', { name: /Incline Press/ }))

    await waitFor(() => {
      expect(mocks.reportError).toHaveBeenCalledWith(
        error,
        'Could not replace saved exercise',
        expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
      )
    })
    expect(mocks.replaceTemplateExercise).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Bench Press')).toBeVisible()
    expect(screen.getByText('Choose a similar exercise')).toBeVisible()

    const retry = mocks.reportError.mock.calls[0]?.[2] as { onClick?: () => void } | undefined
    if (!retry?.onClick) throw new Error('Replacement error did not include a retry action')
    await act(async () => retry.onClick?.())

    await waitFor(() => expect(mocks.replaceTemplateExercise).toHaveBeenCalledTimes(2))
    expect(mocks.replaceTemplateExercise).toHaveBeenLastCalledWith('te-bench', 'replacement')
    await waitFor(() => expect(screen.queryByText('Choose a similar exercise')).not.toBeInTheDocument())
  })

  it('explains when a saved exercise has no eligible replacement', async () => {
    const savedTemplate: TemplateSummary = {
      template: {
        id: 'wt-no-replacement',
        name: 'No replacement day',
        notes: null,
        source: 'manual',
        sourceWorkoutId: null,
        programId: null,
        programOrderIndex: null,
        createdAt: 1,
        updatedAt: 2,
      },
      exerciseCount: 1,
    }
    const slot: TemplateExercise = {
      id: 'te-unknown',
      templateId: 'wt-no-replacement',
      exerciseId: 'unknown-exercise',
      orderIndex: 0,
      isFocus: false,
      supersetGroup: null,
      targetSets: 2,
      targetReps: 10,
      targetWeightKg: null,
      targetDurationS: null,
      warmupSets: null,
      restSeconds: 60,
    }
    mocks.getExercise.mockReturnValue({ id: 'unknown-exercise', name: 'Unknown exercise', category: 'strength' })
    mocks.listReplacementCandidates.mockReturnValue([])
    vi.mocked(useLiveQuery).mockImplementation(((query: unknown) => {
      const source = String(query)
      if (source.includes('listTemplateSummaries')) return [savedTemplate]
      if (source.includes('getTemplateExercises')) return [slot]
      return []
    }) as never)
    const user = userEvent.setup()

    render(<WorkoutHome />)
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const row = screen.getByText('Unknown exercise').closest('li')
    if (!row) throw new Error('Saved exercise row was not rendered')
    await user.click(within(row).getByRole('button', { name: 'Replace Exercise 1: Unknown exercise' }))

    expect(screen.getByText('No eligible alternatives')).toBeVisible()
    await user.click(within(row).getByRole('button', { name: 'Close replacement options for Exercise 1: Unknown exercise' }))
    expect(screen.queryByText('No eligible alternatives')).not.toBeInTheDocument()
  })
})

/*
 * This screen owns seven ways into a workout. The failure paths for three of them are covered above
 * - a blank start, the generator and on-demand all report and refuse to navigate. What no test
 * touched at all is the state that guards ALL of them: a workout that is already in progress.
 *
 * Two live sessions is the failure that matters here. The lifter logs into one, the app resumes the
 * other, and the sets they just did are somewhere else.
 */
describe('WorkoutHome with a workout already in progress', () => {
  const IN_PROGRESS = {
    id: 'live-workout',
    name: 'Live session',
    status: 'in_progress',
    startedAt: 1_700_000_000_000,
    completedAt: null,
  } as unknown as Workout

  function renderWithActiveWorkout() {
    let callIndex = 0
    // The active-workout query is the FIRST useLiveQuery in the component; the rest keep the
    // ordering the shared helper uses.
    const values = [[IN_PROGRESS], [], [], [], [], [], []]
    vi.mocked(useLiveQuery).mockReset().mockImplementation(() => values[callIndex++ % values.length] as never)
    render(<WorkoutHome />)
  }

  beforeEach(() => {
    mocks.navigate.mockReset()
    mocks.createWorkout.mockReset().mockResolvedValue('blank-workout')
    mocks.generateAndCreateWorkout.mockReset().mockResolvedValue('generated-workout')
    mocks.plan = makePlan({ activeGymProfileId: 'gp-home' })
    mocks.onDemandWorkouts = []
  })

  it('offers the live session instead of any way to start another', () => {
    renderWithActiveWorkout()

    /*
     * The start controls are not merely disabled - they are replaced by the resume card, so there
     * is no control on screen that could begin a second session.
     */
    expect(screen.getByText('Live session')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Start blank' })).toBeNull()
  })

  it('keeps on-demand catalog entries visible but unavailable during the live session', () => {
    mocks.onDemandWorkouts = [onDemandWorkout]
    renderWithActiveWorkout()

    expect(screen.getByText('Bodyweight Foundation')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Start Bodyweight Foundation' })).toBeDisabled()
  })

  it('resumes the session in progress rather than creating another', async () => {
    const user = userEvent.setup()
    renderWithActiveWorkout()

    await user.click(screen.getByRole('button', { name: /Live session/ }))

    // Navigates to the workout that is already live, and creates nothing.
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/workout/live-workout'))
    expect(mocks.createWorkout).not.toHaveBeenCalled()
    expect(mocks.generateAndCreateWorkout).not.toHaveBeenCalled()
  })
})

/*
 * Deferred by task 495, which scoped itself to the seven workout start paths.
 *
 * These controls decide what equipment the generator may use for one session. The existing tests
 * cover each mode reached directly; what none of them covers is what happens when the lifter
 * CHANGES their mind, which is the only way a stale selection can reach the generator.
 */
describe('WorkoutHome session equipment and gym profile', () => {
  beforeEach(() => {
    mocks.navigate.mockReset()
    mocks.reportError.mockReset()
    mocks.applyGymProfile.mockReset().mockResolvedValue(undefined)
    mocks.generateAndCreateWorkout.mockReset().mockResolvedValue('generated-workout')
    mocks.settings.units = 'lb'
    /*
     * A new top-level describe does not inherit the outer beforeEach, so the live queries have to be
     * configured here too - without it nothing renders and every query below fails to find its
     * control.
     */
    vi.mocked(useLiveQuery).mockReset()
    configureLiveQueries()
  })

  it('drops a custom equipment selection when the session switches to bodyweight', async () => {
    const user = userEvent.setup()
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Pick muscles' }))
    await user.click(screen.getByRole('button', { name: 'Chest' }))
    const mode = screen.getByRole('combobox', { name: 'Custom workout equipment mode' })
    await user.selectOptions(mode, 'custom')
    await user.click(screen.getByRole('button', { name: 'Select barbell for this workout' }))
    // Changed their mind: bodyweight only.
    await user.selectOptions(mode, 'bodyweight')
    await user.click(screen.getByRole('button', { name: 'Generate 1 muscle' }))

    /*
     * `sessionEquipment` must be absent entirely, not an empty array and certainly not the barbell
     * picked a moment ago - a bodyweight session generated with equipment is a session the lifter
     * cannot perform where they are standing.
     */
    await waitFor(() => expect(mocks.generateAndCreateWorkout).toHaveBeenCalled())
    expect(mocks.generateAndCreateWorkout).toHaveBeenCalledWith({
      muscleGroupIds: [1],
      sessionBodyweightOnly: true,
    })
  })

  it('says what is missing instead of offering a session it would refuse', async () => {
    const user = userEvent.setup()
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Pick muscles' }))
    await user.click(screen.getByRole('button', { name: 'Chest' }))
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Custom workout equipment mode' }),
      'custom',
    )

    /*
     * Custom mode with nothing chosen. `generateForMuscles` would refuse this outright, so the
     * control names the missing step rather than inviting a press that reports an error - the
     * button reads "Choose equipment", not "Generate 1 muscle".
     */
    const generate = screen.getByRole('button', { name: 'Choose equipment' })
    expect(generate).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Generate 1 muscle' })).toBeNull()
    expect(mocks.generateAndCreateWorkout).not.toHaveBeenCalled()
  })

  it('keeps the current gym profile when switching to it fails', async () => {
    const error = new Error('Profile write failed')
    mocks.applyGymProfile.mockRejectedValue(error)
    const user = userEvent.setup()
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Use Commercial gym' }))

    // Announced through the shared surface, and the previously active profile still reads active.
    await waitFor(() => expect(mocks.reportError).toHaveBeenCalledWith(
      error,
      'Could not switch gym profile',
      expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
    ))
    expect(screen.getByRole('button', { name: 'Home gym active' })).toBeVisible()
  })

  it('does not rewrite the profile that is already active', async () => {
    const user = userEvent.setup()
    render(<WorkoutHome />)

    await user.click(screen.getByRole('button', { name: 'Home gym active' }))

    /*
     * Applying the active profile again would rewrite the plan's equipment for no reason.
     *
     * TWO layers stop it - `disabled={active || ...}` on the button and the early return in
     * `switchGymProfile` - and they are redundant. Removing either alone leaves this green; it
     * takes stripping both to redden it (verified).
     */
    expect(mocks.applyGymProfile).not.toHaveBeenCalled()
  })
})
