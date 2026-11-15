// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSyncExternalStore } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import type { PlanConfig, Program, TemplateExercise, WorkoutTemplate } from '../../types'
import { PROGRAM_FOCUS_POINT_LIMIT } from '../../lib/programEmphasis'
import { standardBarbellEquipmentKg } from '../../lib/plates'
import PlanScreen from './PlanScreen'

const mocks = vi.hoisted(() => ({
  db: {
    exerciseFeedback: {
      toArray: vi.fn(),
    },
  },
  reportError: vi.fn(),
  archiveProgram: vi.fn(),
  addProgramDay: vi.fn(),
  addProgramDayFromTemplate: vi.fn(),
  addProgramRestDay: vi.fn(),
  addProgramTemplateExercise: vi.fn(),
  createGeneratedProgram: vi.fn(),
  createProgramFromTemplates: vi.fn(),
  createProgramFromScratch: vi.fn(),
  createStarterProgram: vi.fn(),
  deleteProgram: vi.fn(),
  deleteProgramDay: vi.fn(),
  duplicateProgramDay: vi.fn(),
  moveProgramTemplateExercise: vi.fn(),
  moveProgramDay: vi.fn(),
  removeProgramTemplateExercise: vi.fn(),
  regenerateGeneratedProgram: vi.fn(),
  restartCompletedProgram: vi.fn(),
  restoreProgram: vi.fn(),
  duplicateProgram: vi.fn(),
  renameProgram: vi.fn(),
  setActiveProgram: vi.fn(),
  setProgramDeloadMode: vi.fn(),
  setProgramDayRestStatus: vi.fn(),
  savePlanAsGymProfile: vi.fn(),
  updatePlanConfig: vi.fn(),
  replaceProgramCycleExercise: vi.fn(),
  replaceProgramTemplateExercise: vi.fn(),
  renameProgramDay: vi.fn(),
  listReplacementCandidates: vi.fn(),
  updateProgramTemplateExercisePrescription: vi.fn(),
  updateProgramSettings: vi.fn(),
  importProgramJson: vi.fn(),
  plan: undefined as PlanConfig | undefined,
  recentExerciseTimestampsById: new Map([['bench', [1_700_000_000_000]]]),
  units: 'kg' as 'kg' | 'lb',
  planRevision: 0,
  planListeners: new Set<() => void>(),
  exercises: [
    { id: 'bench', name: 'Barbell Bench Press', category: 'strength' },
    { id: 'squat', name: 'Barbell Squat', category: 'powerlifting' },
    { id: 'deadlift', name: 'Barbell Deadlift', category: 'strength' },
    { id: 'overhead', name: 'Barbell Overhead Press', category: 'strength' },
    { id: 'machine-row', name: 'Machine Row', category: 'strength', equipment: 'machine' },
    { id: 'treadmill', name: 'Treadmill', category: 'cardio' },
  ],
}))

// Mark one non-alphabetical-first lift as a staple so list ordering is observable.
vi.mock('../../lib/stapleExercises', () => ({ isStapleExercise: (id: string) => id === 'overhead' }))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('../../db/db', () => ({
  db: mocks.db,
  MAX_FOCUS_EXERCISES: 3,
  updatePlanConfig: (patch: Partial<PlanConfig>) => {
    if (!mocks.plan) throw new Error('Plan fixture was not initialized')
    mocks.plan = { ...mocks.plan, ...patch }
    mocks.planRevision += 1
    for (const listener of mocks.planListeners) listener()
    return mocks.updatePlanConfig(patch)
  },
}))

vi.mock('../../ui/hooks', () => ({
  usePlanConfig: () => {
    useSyncExternalStore(
      (listener) => {
        mocks.planListeners.add(listener)
        return () => mocks.planListeners.delete(listener)
      },
      () => mocks.planRevision,
      () => mocks.planRevision,
    )
    if (!mocks.plan) throw new Error('Plan fixture was not initialized')
    return mocks.plan
  },
  useRecentExerciseTimestamps: () => mocks.recentExerciseTimestampsById,
  useSettings: () => ({ units: mocks.units }),
}))

vi.mock('../../db/operations', () => ({
  addProgramDay: (...args: unknown[]) => mocks.addProgramDay(...args),
  addProgramDayFromTemplate: (...args: unknown[]) => mocks.addProgramDayFromTemplate(...args),
  addProgramRestDay: (...args: unknown[]) => mocks.addProgramRestDay(...args),
  addProgramTemplateExercise: (...args: unknown[]) => mocks.addProgramTemplateExercise(...args),
  applyGymProfile: vi.fn(),
  archiveProgram: (...args: unknown[]) => mocks.archiveProgram(...args),
  createGeneratedProgram: (...args: unknown[]) => mocks.createGeneratedProgram(...args),
  createProgramFromScratch: (...args: unknown[]) => mocks.createProgramFromScratch(...args),
  createStarterProgram: (...args: unknown[]) => mocks.createStarterProgram(...args),
  createProgramFromTemplates: (...args: unknown[]) => mocks.createProgramFromTemplates(...args),
  deleteGymProfile: vi.fn(),
  deleteProgram: (...args: unknown[]) => mocks.deleteProgram(...args),
  deleteProgramDay: (...args: unknown[]) => mocks.deleteProgramDay(...args),
  duplicateProgram: (...args: unknown[]) => mocks.duplicateProgram(...args),
  duplicateProgramDay: (...args: unknown[]) => mocks.duplicateProgramDay(...args),
  exportProgramJson: vi.fn(),
  getTemplateExercises: vi.fn(),
  getTemplateExercisesForProgramCycle: vi.fn(),
  importProgramJson: (...args: unknown[]) => mocks.importProgramJson(...args),
  listGymProfileSummaries: vi.fn(),
  listProgramDaySummaries: vi.fn(),
  listProgramSummaries: vi.fn(),
  listTemplateSummaries: vi.fn(),
  moveProgramTemplateExercise: (...args: unknown[]) => mocks.moveProgramTemplateExercise(...args),
  moveProgramDay: (...args: unknown[]) => mocks.moveProgramDay(...args),
  removeProgramTemplateExercise: (...args: unknown[]) => mocks.removeProgramTemplateExercise(...args),
  renameProgram: (...args: unknown[]) => mocks.renameProgram(...args),
  renameProgramDay: (...args: unknown[]) => mocks.renameProgramDay(...args),
  regenerateGeneratedProgram: (...args: unknown[]) => mocks.regenerateGeneratedProgram(...args),
  restartCompletedProgram: (...args: unknown[]) => mocks.restartCompletedProgram(...args),
  restoreProgram: (...args: unknown[]) => mocks.restoreProgram(...args),
  replaceProgramCycleExercise: (...args: unknown[]) => mocks.replaceProgramCycleExercise(...args),
  replaceProgramTemplateExercise: (...args: unknown[]) =>
    mocks.replaceProgramTemplateExercise(...args),
  savePlanAsGymProfile: (...args: unknown[]) => mocks.savePlanAsGymProfile(...args),
  setActiveProgram: (...args: unknown[]) => mocks.setActiveProgram(...args),
  setProgramDayRestStatus: (...args: unknown[]) => mocks.setProgramDayRestStatus(...args),
  setProgramDeloadMode: (...args: unknown[]) => mocks.setProgramDeloadMode(...args),
  updateProgramTemplateExercisePrescription: (...args: unknown[]) =>
    mocks.updateProgramTemplateExercisePrescription(...args),
  updateProgramSettings: (...args: unknown[]) => mocks.updateProgramSettings(...args),
}))

vi.mock('../../db/content', () => ({
  EQUIPMENT: [],
  getExercise: (id: string) => ({ id, name: id === 'bench' ? 'Barbell Bench Press' : id }),
  EXERCISES: mocks.exercises,
}))

vi.mock('../../engines/replacement', () => ({
  listReplacementCandidates: (...args: unknown[]) => mocks.listReplacementCandidates(...args),
}))

vi.mock('../../lib/programs', () => ({
  formatProgramProgress: vi.fn(() => '0% complete'),
}))

vi.mock('../../lib/starterPrograms', () => ({
  listStarterPrograms: () => [
    {
      slug: 'starter-full-body',
      name: 'Starter Full Body',
      description: 'A starter plan.',
      cycleCount: 4,
      workoutsPerWeek: 3,
      scheduleDays: [1, 3, 5],
      sessionDurationMin: 40,
      trainingSplit: 'full_body',
      goal: 'build_muscle',
      days: [{ name: 'Full Body A', exercises: [] }],
    },
  ],
}))

/*
 * The focus budget is mocked to THREE, deliberately not its real value of five.
 *
 * Every gate here used to carry a hardcoded 5, which agreed with the constant and so could never be
 * caught by a test written against the number 5. Overriding the constant is what makes a
 * reintroduced literal fail: the UI must gate at whatever this says, not at what it used to say.
 */
vi.mock('../../lib/programEmphasis', async (importActual) => {
  const actual = await importActual<typeof import('../../lib/programEmphasis')>()
  return { ...actual, PROGRAM_FOCUS_POINT_LIMIT: 3 }
})

vi.mock('../../lib/muscleMap', () => ({
  // A SECOND muscle is required to reach the button gate at all: the gate only disables the control
  // for a muscle sitting at zero points once the budget is spent elsewhere.
  MUSCLE_GROUPS: [{ id: 1, name: 'Chest' }, { id: 2, name: 'Back' }],
}))

vi.mock('../../ui/errors', () => ({
  reportError: (...args: unknown[]) => mocks.reportError(...args),
  surface: (promise: Promise<unknown>) => promise,
}))

vi.mock('../../ui/icons', () => ({
  ChevronDownIcon: () => null,
  ChevronUpIcon: () => null,
  TrashIcon: () => null,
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

beforeEach(() => {
  mocks.plan = makePlan()
  mocks.units = 'kg'
  mocks.planRevision = 0
  mocks.planListeners.clear()
  mocks.reportError.mockReset()
})

function makeProgram(overrides: Partial<Program> = {}): Program {
  return {
    id: 'prog-test',
    name: 'Test program',
    notes: null,
    status: 'library',
    source: 'manual',
    revision: 0,
    cycleCount: 4,
    currentCycleIndex: 0,
    currentTemplateIndex: 0,
    workoutsPerWeek: 3,
    scheduleDays: [1, 3, 5],
    sessionDurationMin: 45,
    trainingSplit: 'full_body',
    goal: 'build_muscle',
    focusMuscleTargets: [],
    deprioritizedMuscleGroupIds: [],
    focusExerciseIds: [],
    gymProfileId: null,
    deloadMode: 'none',
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  }
}

function makeTemplate(program: Program, overrides: Partial<WorkoutTemplate> = {}): WorkoutTemplate {
  return {
    id: `${program.id}-day-1`,
    name: 'Day 1',
    notes: null,
    source: 'manual',
    sourceWorkoutId: null,
    programId: program.id,
    programOrderIndex: 0,
    programRevision: 0,
    isRestDay: false,
    createdAt: 1,
    updatedAt: 2,
    ...overrides,
  }
}

function mockProgramQueries({
  program,
  days,
  templates,
  exercises,
}: {
  program: Program
  days: Array<{ template: WorkoutTemplate; exerciseCount: number }> | undefined
  templates?: Array<{ template: WorkoutTemplate; exerciseCount: number }> | undefined
  exercises?: TemplateExercise[] | undefined
}) {
  vi.mocked(useLiveQuery).mockImplementation((query) => {
    const source = String(query)
    if (source.includes('listProgramSummaries')) return [{ program, dayCount: days?.length ?? 0 }]
    if (source.includes('listProgramDaySummaries')) return days
    if (source.includes('getTemplateExercisesForProgramCycle')) return exercises
    if (source.includes('listTemplateSummaries')) return templates
    if (source.includes('listGymProfileSummaries')) return []
    if (source.includes('customExercises')) return []
    if (source.includes('exerciseFeedback')) return []
    return undefined
  })
}

// The plan's own controls come first; the program creator (Programs section, last) repeats them.
function getMainSessionInput(): HTMLInputElement {
  const sessionLabels = screen.getAllByText('Workout time budget (minutes)', { exact: true })
  const field = sessionLabels[0]?.parentElement
  if (!field) throw new Error('Main session field was not rendered')
  return within(field).getByRole('spinbutton')
}

function getFieldInput(label: string, role: 'spinbutton' | 'textbox' = 'spinbutton'): HTMLInputElement {
  const labelElement = screen.getByText(label, { exact: true })
  const field = labelElement.parentElement
  if (!field) throw new Error(`${label} field was not rendered`)
  return within(field).getByRole(role) as HTMLInputElement
}

describe('PlanScreen plan input edges', () => {
  beforeEach(() => {
    mocks.updatePlanConfig.mockReset()
    mocks.updatePlanConfig.mockResolvedValue(undefined)
    mocks.savePlanAsGymProfile.mockReset()
    mocks.savePlanAsGymProfile.mockResolvedValue('profile-id')
    mocks.importProgramJson.mockReset()
    mocks.importProgramJson.mockResolvedValue(undefined)
    mocks.createGeneratedProgram.mockReset()
    mocks.createGeneratedProgram.mockResolvedValue('program-id')
    mocks.createProgramFromTemplates.mockReset()
    mocks.createProgramFromTemplates.mockResolvedValue('template-program-id')
    mocks.createProgramFromScratch.mockReset()
    mocks.createProgramFromScratch.mockResolvedValue('scratch-program-id')
    mocks.createStarterProgram.mockReset()
    mocks.createStarterProgram.mockResolvedValue('starter-program-id')
    mocks.archiveProgram.mockReset()
    mocks.archiveProgram.mockResolvedValue(undefined)
    mocks.deleteProgram.mockReset()
    mocks.deleteProgram.mockResolvedValue(undefined)
    mocks.duplicateProgram.mockReset()
    mocks.duplicateProgram.mockResolvedValue('copied-program-id')
    mocks.renameProgram.mockReset()
    mocks.renameProgram.mockResolvedValue(undefined)
    mocks.restoreProgram.mockReset()
    mocks.restoreProgram.mockResolvedValue(undefined)
    mocks.setActiveProgram.mockReset()
    mocks.setActiveProgram.mockResolvedValue(undefined)
    mocks.deleteProgramDay.mockReset()
    mocks.deleteProgramDay.mockResolvedValue(undefined)
    mocks.duplicateProgramDay.mockReset()
    mocks.duplicateProgramDay.mockResolvedValue('duplicate-day-id')
    mocks.addProgramDay.mockReset()
    mocks.addProgramDay.mockResolvedValue('day-id')
    mocks.addProgramDayFromTemplate.mockReset()
    mocks.addProgramDayFromTemplate.mockResolvedValue('template-day-id')
    mocks.addProgramRestDay.mockReset()
    mocks.addProgramRestDay.mockResolvedValue('rest-day-id')
    mocks.addProgramTemplateExercise.mockReset()
    mocks.addProgramTemplateExercise.mockResolvedValue('slot-id')
    mocks.moveProgramTemplateExercise.mockReset()
    mocks.moveProgramTemplateExercise.mockResolvedValue(undefined)
    mocks.moveProgramDay.mockReset()
    mocks.moveProgramDay.mockResolvedValue(undefined)
    mocks.removeProgramTemplateExercise.mockReset()
    mocks.removeProgramTemplateExercise.mockResolvedValue(undefined)
    mocks.regenerateGeneratedProgram.mockReset()
    mocks.regenerateGeneratedProgram.mockResolvedValue(undefined)
    mocks.restartCompletedProgram.mockReset()
    mocks.restartCompletedProgram.mockResolvedValue(undefined)
    mocks.setProgramDeloadMode.mockReset()
    mocks.setProgramDeloadMode.mockResolvedValue(undefined)
    mocks.setProgramDayRestStatus.mockReset()
    mocks.setProgramDayRestStatus.mockResolvedValue(undefined)
    mocks.replaceProgramCycleExercise.mockReset()
    mocks.replaceProgramCycleExercise.mockResolvedValue(undefined)
    mocks.replaceProgramTemplateExercise.mockReset()
    mocks.replaceProgramTemplateExercise.mockResolvedValue(undefined)
    mocks.renameProgramDay.mockReset()
    mocks.renameProgramDay.mockResolvedValue(undefined)
    mocks.listReplacementCandidates.mockReset().mockReturnValue([
      {
        exercise: { id: 'squat', name: 'Barbell Squat' },
        score: 100,
        reasons: ['Shares primary Chest'],
      },
    ])
    mocks.updateProgramTemplateExercisePrescription.mockReset()
    mocks.updateProgramTemplateExercisePrescription.mockResolvedValue(undefined)
    mocks.updateProgramSettings.mockReset()
    mocks.updateProgramSettings.mockResolvedValue(undefined)
    vi.mocked(useLiveQuery).mockReset()
    vi.mocked(useLiveQuery).mockReturnValue(undefined)
  })

  it('offers one-tap starter programs before the custom program settings', () => {
    render(<PlanScreen />)
    const starters = screen.getByText('Starter programs')
    const custom = screen.getByText('Or build your own')
    expect(starters.compareDocumentPosition(custom) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(custom.compareDocumentPosition(screen.getByText('Program muscle emphasis')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('groups the plan into named sections with jump links, programs last', () => {
    render(<PlanScreen />)

    const nav = screen.getByRole('navigation', { name: 'Plan sections' })
    expect(nav).toHaveClass('max-[374px]:grid', 'max-[374px]:grid-cols-2', 'max-[374px]:overflow-x-hidden')
    expect(within(nav).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '#plan-schedule', '#plan-equipment', '#plan-muscles', '#plan-programs',
    ])
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Schedule & goals', 'Exercises & equipment', 'Muscles & limitations', 'Programs',
    ])
    expect(within(screen.getByRole('region', { name: 'Exercises & equipment' }))
      .getByText('Barbell setup')).toBeInTheDocument()
  })

  it('offers to match workouts per week to the chosen training days', async () => {
    mocks.plan = makePlan({ workoutsPerWeek: 5, scheduleDays: [1, 3, 5] })
    const user = userEvent.setup()
    render(<PlanScreen />)

    expect(screen.getByRole('note')).toHaveTextContent('You picked 3 training days but 5 workouts per week.')
    await user.click(screen.getByRole('button', { name: 'Use 3 per week' }))
    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({ workoutsPerWeek: 3 })
  })

  it('reports zero selected training days and saves the first day selected', async () => {
    mocks.plan = makePlan({ scheduleDays: [] })
    const user = userEvent.setup()

    render(<PlanScreen />)

    const zeroDayReports = screen.getAllByText('0 selected')
    expect(zeroDayReports).toHaveLength(2)
    for (const report of zeroDayReports) expect(report).toBeVisible()
    expect(screen.getByRole('status', { name: 'Loading saved workouts' })).toBeVisible()
    const mondayButtons = screen.getAllByRole('button', { name: 'Mon' })
    expect(mondayButtons).toHaveLength(2)
    for (const button of mondayButtons) expect(button).toBeEnabled()

    await user.click(mondayButtons[0])

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({ scheduleDays: [1] })
  })

  it('persists the selected fitness discipline', async () => {
    const user = userEvent.setup()

    render(<PlanScreen />)

    await user.click(screen.getByRole('button', { name: 'Powerlifting' }))

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({ fitnessDiscipline: 'powerlifting' })
  })

  it('persists a structured movement limitation', async () => {
    const user = userEvent.setup()

    render(<PlanScreen />)

    await user.click(screen.getByRole('button', { name: 'Overhead work' }))

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({ limitationTags: ['avoid_overhead'] })
  })

  it('explains the selected split tradeoff and persists a changed split', async () => {
    const user = userEvent.setup()

    const view = render(<PlanScreen />)

    const fullBodyDescriptions = screen.getAllByText(/Touches the major regions in every session/)
    expect(fullBodyDescriptions).toHaveLength(2)
    for (const description of fullBodyDescriptions) expect(description).toBeVisible()
    const splitButtons = screen.getAllByRole('button', { name: 'Push / Pull / Legs' })
    await user.click(splitButtons[0])

    mocks.plan = makePlan({ trainingSplit: 'push_pull_legs' })
    view.rerender(<PlanScreen />)

    expect(screen.getByText(/Cycles pressing, pulling, and leg emphasis/)).toBeVisible()
    expect(screen.getByText(/each emphasis returns less often/)).toBeVisible()
    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({ trainingSplit: 'push_pull_legs' })
  })

  it.each([10, 180])(
    'reports the session duration at the %i-minute boundary',
    (duration) => {
      mocks.plan = makePlan({ sessionDurationMin: duration })

      render(<PlanScreen />)

      const input = getMainSessionInput()
      expect(input).toHaveValue(duration)
      expect(input).toHaveAttribute('min', '10')
      expect(input).toHaveAttribute('max', '180')
    },
  )

  it('uses the stored session duration when a zero-minute entry is blurred', async () => {
    mocks.plan = makePlan({ sessionDurationMin: 45 })
    const user = userEvent.setup()

    render(<PlanScreen />)
    const input = getMainSessionInput()

    await user.clear(input)
    await user.type(input, '0')
    await user.tab()

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({ sessionDurationMin: 45 })
  })

  it('persists a toggle immediately but waits for a loading edit to blur', async () => {
    const user = userEvent.setup()

    render(<PlanScreen />)

    await user.click(screen.getByRole('button', { name: 'Cardio' }))

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({ cardioEnabled: true })

    const loadingIncrement = getFieldInput('Loading increment')
    await user.clear(loadingIncrement)
    await user.type(loadingIncrement, '5')

    expect(mocks.updatePlanConfig).toHaveBeenCalledTimes(1)

    await user.tab()

    expect(mocks.updatePlanConfig).toHaveBeenNthCalledWith(2, {
      activeGymProfileId: null,
      loadingIncrementKg: 5,
    })
  })

  it('explains what the selected exercise variability setting does', () => {
    mocks.plan = makePlan({ exerciseVariability: 'varied' })

    render(<PlanScreen />)

    expect(
      screen.getByText(
        'How much to rotate vs. repeat exercises. Favor eligible lifts not used recently when possible.',
      ),
    ).toBeVisible()
  })

  it('keeps focus-lift rows inside a 320px phone by giving the list a shrinkable column', () => {
    render(<PlanScreen />)
    const list = screen.getByRole('group', { name: 'Focus exercise choices' })
    // An implicit auto column grows to the longest name, so truncation never kicks in.
    expect(list).toHaveClass('grid-cols-1')
    expect(within(list).getAllByRole('button')[0]).toHaveClass('min-w-0')
  })

  it('lists staple focus lifts first instead of re-sorting them alphabetically', () => {
    render(<PlanScreen />)
    const choices = within(screen.getByLabelText('Focus exercise choices')).getAllByRole('button')
    expect(choices[0]).toHaveAccessibleName('Select Barbell Overhead Press as focus exercise')
  })

  it('searches and persists selected focus lifts, including deselection', async () => {
    const user = userEvent.setup()
    const view = render(<PlanScreen />)

    await user.type(screen.getByRole('searchbox', { name: 'Search focus exercises' }), 'squat')
    await user.click(screen.getByRole('button', { name: 'Select Barbell Squat as focus exercise' }))

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({ focusExerciseIds: ['squat'] })

    mocks.plan = makePlan({ focusExerciseIds: ['squat'] })
    view.rerender(<PlanScreen />)
    await user.click(screen.getByRole('button', { name: 'Remove Barbell Squat as focus exercise' }))

    expect(mocks.updatePlanConfig).toHaveBeenLastCalledWith({ focusExerciseIds: [] })
  })

  it('disables a fourth focus lift after three are selected', () => {
    mocks.plan = makePlan({ focusExerciseIds: ['bench', 'squat', 'deadlift'] })
    render(<PlanScreen />)

    expect(screen.getByRole('button', { name: 'Select Barbell Overhead Press as focus exercise' })).toBeDisabled()
  })

  it('shows empty and overflow outcomes when searching the focus-lift catalog', async () => {
    const extras = Array.from({ length: 36 }, (_, index) => ({
      id: `extra-focus-${index}`,
      name: `Extra Focus Lift ${index}`,
      category: 'strength',
    }))
    mocks.exercises.push(...extras)
    const user = userEvent.setup()

    try {
      render(<PlanScreen />)
      const search = screen.getByRole('searchbox', { name: 'Search focus exercises' })

      await user.type(search, 'does not exist')

      expect(screen.getByText('No focus exercises match that search')).toBeVisible()

      await user.clear(search)

      expect(screen.getAllByText('Search to find another lift.')).toHaveLength(2)
      for (const hint of screen.getAllByText('Search to find another lift.')) expect(hint).toBeVisible()
    } finally {
      mocks.exercises.splice(-extras.length, extras.length)
    }
  })

  it('explains disabled focus-lift inheritance and singular generated-day copy', () => {
    mocks.plan = makePlan({
      focusExercisesEnabled: false,
      focusExerciseIds: ['bench'],
      workoutsPerWeek: 1,
    })

    render(<PlanScreen />)

    expect(screen.getByText(/turn on Focus exercises to use them/)).toBeVisible()
    expect(screen.getByText('0/3 selected')).toBeVisible()
    expect(screen.getByText(/Builds 1 generated day from your current split/)).toBeVisible()
  })

  it('renders active gym-profile context and configured equipment-load summaries', () => {
    const profile = {
      id: 'gym-active',
      name: 'Home gym',
      bodyweightOnly: false,
      availableWeightsKg: [20],
      dumbbellWeightsKg: [10],
      kettlebellWeightsKg: [12],
      cableWeightsKg: [15],
      machineWeightsKg: [20],
      bandResistanceKg: [],
      loadingIncrementKg: 2.5,
      machineStationProfiles: [],
      barWeightKg: 20,
      availablePlatesKg: [],
    }
    mocks.plan = makePlan({
      activeGymProfileId: profile.id,
      equipment: ['barbell'],
      dumbbellWeightsKg: [10],
      kettlebellWeightsKg: [12],
      cableWeightsKg: [15],
      machineWeightsKg: [20],
    })
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listGymProfileSummaries')) return [{ profile, equipment: ['barbell'] }]
      if (source.includes('listProgramSummaries') || source.includes('listTemplateSummaries')) return []
      return undefined
    })

    render(<PlanScreen />)

    expect(screen.getByText('A saved profile is active for equipment and loading.')).toBeVisible()
    expect(screen.getByText('Home gym')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Active' })).toBeDisabled()
    expect(screen.getByText('1 selected', { exact: true })).toBeVisible()
    expect(screen.getAllByText('1 loads', { exact: true })).toHaveLength(4)
  })

  it('refreshes focus and machine choices after a custom exercise is hydrated', async () => {
    const customExercise = {
      id: 'custom_machine_press',
      name: 'Personal Machine Press',
      category: 'strength',
      equipment: 'machine',
    }
    mocks.plan = makePlan({
      machineStationProfiles: [{
        id: 'custom-station',
        name: 'Custom station',
        exerciseIds: [customExercise.id],
        availableWeightsKg: [],
        loadingIncrementKg: null,
      }],
    })
    const view = render(<PlanScreen />)

    expect(screen.queryByRole('checkbox', { name: customExercise.name })).not.toBeInTheDocument()

    try {
      mocks.exercises.push(customExercise)
      view.rerender(<PlanScreen />)

      const user = userEvent.setup()
      await user.type(screen.getByRole('searchbox', { name: 'Search focus exercises' }), 'personal machine')

      expect(screen.getByRole('button', { name: `Select ${customExercise.name} as focus exercise` })).toBeVisible()
      expect(screen.getByRole('checkbox', { name: customExercise.name })).toBeInTheDocument()
    } finally {
      mocks.exercises.pop()
    }
  })

  it('subscribes mounted selectors to custom-library changes', () => {
    const liveQuerySources: string[] = []
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      liveQuerySources.push(String(query))
      return undefined
    })

    render(<PlanScreen />)

    expect(liveQuerySources).toEqual(expect.arrayContaining([
      expect.stringContaining('customExercises'),
    ]))
  })

  it('normalizes fallback loads only when the field is blurred', async () => {
    const user = userEvent.setup()

    render(<PlanScreen />)

    const fallbackLoads = getFieldInput('Fallback exact loads (kilograms)', 'textbox')
    await user.clear(fallbackLoads)
    await user.type(fallbackLoads, '20, 10, 20, 5.5555')

    expect(mocks.updatePlanConfig).not.toHaveBeenCalled()

    await user.tab()

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({
      activeGymProfileId: null,
      availableWeightsKg: [5.556, 10, 20],
    })
  })

  it('saves band resistance checkpoints as a separate equipment inventory', async () => {
    const user = userEvent.setup()

    render(<PlanScreen />)

    const bandLoads = getFieldInput('Band resistance equivalents (kilograms)', 'textbox')
    await user.clear(bandLoads)
    await user.type(bandLoads, '20, 5, 10, 5.5555')
    await user.tab()

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({
      activeGymProfileId: null,
      bandResistanceKg: [5, 5.556, 10, 20],
    })
  })

  it('adds and edits a named machine station without changing logged-plan fields', async () => {
    const user = userEvent.setup()

    const { rerender } = render(<PlanScreen />)

    await user.click(screen.getByRole('button', { name: 'Add machine station' }))
    const stationProfiles = mocks.updatePlanConfig.mock.calls[0]?.[0]?.machineStationProfiles
    expect(mocks.updatePlanConfig).toHaveBeenCalledWith(expect.objectContaining({
      activeGymProfileId: null,
      machineStationProfiles: [expect.objectContaining({
        name: 'Machine Row',
        exerciseIds: ['machine-row'],
        availableWeightsKg: [],
        loadingIncrementKg: null,
      })],
    }))

    mocks.plan = makePlan({ machineStationProfiles: stationProfiles })
    rerender(<PlanScreen />)
    mocks.updatePlanConfig.mockClear()
    const loads = screen.getByLabelText('Exact stack loads (kilograms)')
    await user.type(loads, '10, 20, 30')
    await user.tab()

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith(expect.objectContaining({
      activeGymProfileId: null,
      machineStationProfiles: [expect.objectContaining({
        availableWeightsKg: [10, 20, 30],
      })],
    }))
  })

  it('maps machine exercises with touch checkboxes and moves an exercise between stations', async () => {
    const machineExercises = [
      { id: 'machine-press', name: 'Machine Press', category: 'strength', equipment: 'machine' },
      { id: 'machine-cable', name: 'Machine Cable Row', category: 'strength', equipment: 'machine' },
    ]
    mocks.exercises.push(...machineExercises)
    mocks.plan = makePlan({
      machineStationProfiles: [
        {
          id: 'row-station',
          name: 'Row station',
          exerciseIds: ['machine-row', 'machine-press'],
          availableWeightsKg: [20, 40],
          loadingIncrementKg: null,
        },
        {
          id: 'cable-station',
          name: 'Cable station',
          exerciseIds: ['machine-cable'],
          availableWeightsKg: [],
          loadingIncrementKg: null,
        },
      ],
    })
    const user = userEvent.setup()

    try {
      render(<PlanScreen />)
      const rowStation = screen.getByRole('group', { name: 'Machine exercises for Row station' })
      const cableStation = screen.getByRole('group', { name: 'Machine exercises for Cable station' })
      const moveRowHere = within(cableStation).getByRole('checkbox', { name: 'Machine Row' })

      expect(moveRowHere).not.toBeChecked()
      await user.click(moveRowHere)

      expect(mocks.updatePlanConfig).toHaveBeenCalledWith(expect.objectContaining({
        activeGymProfileId: null,
        machineStationProfiles: [
          expect.objectContaining({ id: 'row-station', exerciseIds: ['machine-press'] }),
          expect.objectContaining({ id: 'cable-station', exerciseIds: ['machine-cable', 'machine-row'] }),
        ],
      }))
      expect(within(cableStation).getByRole('checkbox', { name: 'Machine Row' })).toBeChecked()
      expect(within(rowStation).getByRole('checkbox', { name: 'Machine Press' })).toBeDisabled()
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    } finally {
      mocks.exercises.splice(mocks.exercises.length - machineExercises.length, machineExercises.length)
    }
  })

  it('confirms before moving a station’s last exercise and removing its stack settings', async () => {
    mocks.plan = makePlan({
      machineStationProfiles: [
        {
          id: 'row-station',
          name: 'Row station',
          exerciseIds: ['machine-row'],
          availableWeightsKg: [20, 40],
          loadingIncrementKg: 2.5,
        },
        {
          id: 'cable-station',
          name: 'Cable station',
          exerciseIds: ['machine-cable'],
          availableWeightsKg: [],
          loadingIncrementKg: null,
        },
      ],
    })
    const confirmMock = vi.fn().mockReturnValue(false)
    vi.stubGlobal('confirm', confirmMock)
    mocks.updatePlanConfig.mockClear()
    const user = userEvent.setup()

    try {
      render(<PlanScreen />)
      const cableStation = screen.getByRole('group', { name: 'Machine exercises for Cable station' })
      const moveRowHere = within(cableStation).getByRole('checkbox', { name: 'Machine Row' })

      await user.click(moveRowHere)
      expect(confirmMock).toHaveBeenCalledWith(
        'This is the only exercise mapped to Row station. Moving it will remove that station and its stack settings. Continue?',
      )
      expect(mocks.updatePlanConfig).not.toHaveBeenCalled()

      confirmMock.mockReturnValue(true)
      await user.click(moveRowHere)
      expect(mocks.updatePlanConfig).toHaveBeenCalledWith(expect.objectContaining({
        machineStationProfiles: [expect.objectContaining({
          id: 'cable-station',
          exerciseIds: ['machine-cable', 'machine-row'],
        })],
      }))
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('saves the current gym setup after a name is entered', async () => {
    const user = userEvent.setup()
    const promptMock = vi.fn().mockReturnValue('Home gym')
    vi.stubGlobal('prompt', promptMock)

    try {
      render(<PlanScreen />)

      await user.click(screen.getByRole('button', { name: 'Save current setup' }))

      expect(promptMock).toHaveBeenCalledWith('Gym profile name', 'Gym Profile')
      expect(mocks.savePlanAsGymProfile).toHaveBeenCalledWith('Home gym')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('leaves the stored plan untouched when gym setup saving is cancelled', async () => {
    const user = userEvent.setup()
    const promptMock = vi.fn().mockReturnValue(null)
    vi.stubGlobal('prompt', promptMock)

    try {
      render(<PlanScreen />)

      await user.click(screen.getByRole('button', { name: 'Save current setup' }))

      expect(promptMock).toHaveBeenCalledWith('Gym profile name', 'Gym Profile')
      expect(mocks.savePlanAsGymProfile).not.toHaveBeenCalled()
      expect(mocks.updatePlanConfig).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('returns focus to the program import trigger after a file is selected', async () => {
    const user = userEvent.setup()
    const { container } = render(<PlanScreen />)
    const trigger = screen.getByRole('button', { name: 'Import program' })
    const input = container.querySelector<HTMLInputElement>(
      'input[type="file"][accept=".json,application/json"]',
    )
    if (!input) throw new Error('Program file input was not rendered')

    trigger.focus()
    await user.upload(
      input,
      new File(['{"program":true}'], 'hypertrophyos-program.json', { type: 'application/json' }),
    )

    await waitFor(() => {
      expect(mocks.importProgramJson).toHaveBeenCalledWith('{"program":true}')
      expect(document.activeElement).toBe(trigger)
    })
    expect(input.value).toBe('')
  })

  it('restores program import focus and retries a rejected additive import', async () => {
    const user = userEvent.setup()
    const { container } = render(<PlanScreen />)
    const trigger = screen.getByRole('button', { name: 'Import program' })
    const input = container.querySelector<HTMLInputElement>(
      'input[type="file"][accept=".json,application/json"]',
    )
    if (!input) throw new Error('Program file input was not rendered')
    const contents = '{"program":true}'
    const file = new File([contents], 'hypertrophyos-program.json', { type: 'application/json' })
    const readFile = vi.fn().mockResolvedValue(contents)
    Object.defineProperty(file, 'text', { value: readFile })
    const error = new Error('Program import transaction failed')
    mocks.importProgramJson.mockRejectedValueOnce(error).mockResolvedValueOnce(undefined)

    trigger.focus()
    await user.upload(input, file)

    await waitFor(() => {
      expect(mocks.importProgramJson).toHaveBeenCalledWith(contents)
      expect(mocks.reportError).toHaveBeenLastCalledWith(
        error,
        'Could not import program',
        expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
      )
      expect(document.activeElement).toBe(trigger)
    })
    expect(input.value).toBe('')
    expect(screen.queryByText('Program imported.')).not.toBeInTheDocument()

    const retry = mocks.reportError.mock.calls[0]?.[2] as { onClick?: () => void } | undefined
    if (!retry?.onClick) throw new Error('Program import error did not include a retry action')
    await act(async () => retry.onClick?.())

    await waitFor(() => {
      expect(mocks.importProgramJson).toHaveBeenCalledTimes(2)
      expect(mocks.importProgramJson).toHaveBeenLastCalledWith(contents)
      expect(screen.getByText('Program imported.')).toBeVisible()
    })
    expect(readFile).toHaveBeenCalledTimes(2)
  })

  it('generates a multi-day program from the current plan without saved workouts', async () => {
    const user = userEvent.setup()

    render(<PlanScreen />)

    await user.selectOptions(screen.getByRole('combobox', { name: 'Scheduled deload for new program' }), 'first_cycle')
    await user.click(screen.getByRole('button', { name: 'Generate from current plan' }))

    expect(mocks.createGeneratedProgram).toHaveBeenCalledWith({
      name: 'My Program',
      cycleCount: 4,
      deloadMode: 'first_cycle',
      workoutsPerWeek: 4,
      scheduleDays: [1, 3, 5, 6],
      sessionDurationMin: 45,
      trainingSplit: 'full_body',
      goal: 'build_muscle',
      gymProfileId: null,
      focusMuscleTargets: [],
      deprioritizedMuscleGroupIds: [],
      focusExerciseIds: [],
    })
  })

  it('passes program-specific muscle emphasis without changing the global plan', async () => {
    const user = userEvent.setup()

    render(<PlanScreen />)

    await user.click(screen.getByRole('button', { name: 'Add program focus point to Chest' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search program focus exercises' }), 'squat')
    await user.click(screen.getByRole('button', { name: 'Select Barbell Squat as program focus exercise' }))
    await user.click(screen.getByRole('button', { name: 'Generate from current plan' }))

    expect(mocks.updatePlanConfig).not.toHaveBeenCalled()
    expect(mocks.createGeneratedProgram).toHaveBeenCalledWith({
      name: 'My Program',
      cycleCount: 4,
      deloadMode: 'none',
      workoutsPerWeek: 4,
      scheduleDays: [1, 3, 5, 6],
      sessionDurationMin: 45,
      trainingSplit: 'full_body',
      goal: 'build_muscle',
      gymProfileId: null,
      focusMuscleTargets: [{ muscleGroupId: 1, points: 1 }],
      deprioritizedMuscleGroupIds: [],
      focusExerciseIds: ['squat'],
    })
  })

  it('offers guarded regeneration for an unstarted generated program', async () => {
    const program: Program = {
      id: 'prog-generated',
      name: 'Generated block',
      notes: null,
      status: 'library',
      source: 'generated',
      cycleCount: 4,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      workoutsPerWeek: 4,
      scheduleDays: [1, 3, 5, 6],
      sessionDurationMin: 45,
      trainingSplit: 'full_body',
      goal: 'build_muscle',
      gymProfileId: null,
      deloadMode: 'none',
      createdAt: 1,
      updatedAt: 2,
    }
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) return [{ program, dayCount: 4 }]
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const confirmMock = vi.fn().mockReturnValue(true)
    vi.stubGlobal('confirm', confirmMock)
    const user = userEvent.setup()

    try {
      render(<PlanScreen />)

      await user.click(screen.getByRole('button', { name: 'Regenerate' }))

      await waitFor(() => {
        expect(confirmMock).toHaveBeenCalledWith(
          'Regenerate "Generated block" from its stored program intent? This replaces the current future plan. If workout history or cycle edits exist, HypertrophyOS creates a new revision and keeps the prior plan provenance. Existing workouts and logged sets are never changed.',
        )
        expect(mocks.regenerateGeneratedProgram).toHaveBeenCalledWith('prog-generated')
      })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('creates a bundled starter program through the existing local program flow', async () => {
    const user = userEvent.setup()

    render(<PlanScreen />)

    await user.click(screen.getByRole('button', { name: 'Use starter: Starter Full Body' }))

    await waitFor(() => {
      expect(mocks.createStarterProgram).toHaveBeenCalledWith('starter-full-body', 'none', {
        focusMuscleTargets: [],
        deprioritizedMuscleGroupIds: [],
        focusExerciseIds: [],
      })
    })
  })

  it('creates a manual scratch program shell with the selected program settings', async () => {
    const user = userEvent.setup()

    render(<PlanScreen />)
    await user.click(screen.getByRole('button', { name: 'Build from scratch' }))

    expect(mocks.createProgramFromScratch).toHaveBeenCalledWith({
      name: 'My Program',
      cycleCount: 4,
      workoutsPerWeek: 4,
      scheduleDays: [1, 3, 5, 6],
      sessionDurationMin: 45,
      trainingSplit: 'full_body',
      goal: 'build_muscle',
      gymProfileId: null,
      focusMuscleTargets: [],
      deprioritizedMuscleGroupIds: [],
      focusExerciseIds: [],
      deloadMode: 'none',
    })
  })

  it('keeps empty saved workouts visible but unavailable as new program days', async () => {
    const savedWorkout = (id: string, name: string): WorkoutTemplate => ({
      id,
      name,
      notes: null,
      source: 'manual',
      sourceWorkoutId: null,
      programId: null,
      programOrderIndex: null,
      programRevision: null,
      isRestDay: false,
      createdAt: 1,
      updatedAt: 2,
    })
    const empty = savedWorkout('wt-empty', 'Empty saved workout')
    const first = savedWorkout('wt-first', 'Push day')
    const second = savedWorkout('wt-second', 'Push day')
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listTemplateSummaries')) {
        return [
          { template: empty, exerciseCount: 0 },
          { template: first, exerciseCount: 2 },
          { template: second, exerciseCount: 1 },
        ]
      }
      if (source.includes('listProgramSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const user = userEvent.setup()

    render(<PlanScreen />)

    const emptyOption = screen.getByText('Empty saved workout').closest('label')
    expect(emptyOption).not.toBeNull()
    expect(within(emptyOption as HTMLLabelElement).getByRole('checkbox')).toBeDisabled()
    expect(
      within(emptyOption as HTMLLabelElement).getByText('Add at least one exercise before using this saved workout.'),
    ).toBeVisible()

    const duplicateNameOptions = screen.getAllByText('Push day').map((name) => name.closest('label'))
    expect(duplicateNameOptions).toHaveLength(2)
    await user.click(within(duplicateNameOptions[0] as HTMLLabelElement).getByRole('checkbox'))
    await user.click(within(duplicateNameOptions[1] as HTMLLabelElement).getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Create program (2)' }))

    await waitFor(() => {
      expect(mocks.createProgramFromTemplates).toHaveBeenCalledWith(
        expect.objectContaining({ templateIds: ['wt-first', 'wt-second'] }),
      )
    })
  })

  it('adds blank program days and known exercises through the day editor', async () => {
    const program: Program = {
      id: 'prog-1',
      name: 'Scratch block',
      notes: null,
      status: 'library',
      source: 'manual',
      cycleCount: 4,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      workoutsPerWeek: 4,
      scheduleDays: [1, 3, 5, 6],
      sessionDurationMin: 45,
      trainingSplit: 'full_body',
      goal: 'build_muscle',
      gymProfileId: null,
      deloadMode: 'none',
      createdAt: 1,
      updatedAt: 2,
    }
    const template: WorkoutTemplate = {
      id: 'wt-1',
      name: 'Day 1',
      notes: null,
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programOrderIndex: 0,
      createdAt: 1,
      updatedAt: 2,
    }
    const emptySavedWorkout: WorkoutTemplate = {
      id: 'wt-empty',
      name: 'Empty saved workout',
      notes: null,
      source: 'from_workout',
      sourceWorkoutId: 'workout-empty',
      programId: null,
      programOrderIndex: null,
      createdAt: 1,
      updatedAt: 2,
    }
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) return [{ program, dayCount: 1 }]
      if (source.includes('listProgramDaySummaries')) return [{ template, exerciseCount: 0 }]
      if (source.includes('getTemplateExercises')) return []
      if (source.includes('listTemplateSummaries')) {
        return [{ template: emptySavedWorkout, exerciseCount: 0 }]
      }
      if (source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const user = userEvent.setup()

    render(<PlanScreen />)

    const daysTrigger = screen.getByRole('button', { name: 'Days' })
    daysTrigger.focus()
    await user.keyboard('{Enter}')
    expect(
      screen.getByText('Saved workouts need at least one exercise before they can become a program day.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Add day' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add blank day' }))
    expect(mocks.addProgramDay).toHaveBeenCalledWith('prog-1', '')
    await user.click(screen.getByRole('button', { name: 'Add rest day' }))
    expect(mocks.addProgramRestDay).toHaveBeenCalledWith('prog-1', 'Rest day')
    const editorTrigger = screen.getByRole('button', { name: 'Edit exercises for Day 1: Day 1' })
    editorTrigger.focus()
    await user.keyboard('{Enter}')
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Exercise to add to Scratch block wt-1' }),
      'bench',
    )
    await user.click(screen.getByRole('button', { name: 'Add exercise' }))

    expect(mocks.addProgramTemplateExercise).toHaveBeenCalledWith('prog-1', 'wt-1', 'bench')
  })

  it('shows the program-day loading state while days hydrate', async () => {
    const program = makeProgram({ id: 'prog-loading-days', name: 'Loading days' })
    mockProgramQueries({ program, days: undefined, templates: undefined })
    const user = userEvent.setup()

    render(<PlanScreen />)
    await user.click(screen.getByRole('button', { name: 'Days' }))

    expect(screen.getByRole('status', { name: 'Loading program days' })).toBeVisible()
  })

  it('shows saved-workout loading and empty-program-day outcomes', async () => {
    const program = makeProgram({ id: 'prog-empty-days', name: 'Empty days' })
    mockProgramQueries({ program, days: [], templates: undefined })
    const user = userEvent.setup()

    render(<PlanScreen />)
    await user.click(screen.getByRole('button', { name: 'Days' }))

    expect(screen.getByText('No days in this program')).toBeVisible()
    expect(screen.getAllByRole('status', { name: 'Loading saved workouts' })).toHaveLength(2)
  })

  it('adds a saved workout to an empty program day list and exposes its busy state', async () => {
    const program = makeProgram({ id: 'prog-template-day', name: 'Template days' })
    const savedTemplate = makeTemplate(program, {
      id: 'saved-template',
      name: 'Saved upper day',
      programId: null,
      programOrderIndex: null,
      programRevision: null,
    })
    mockProgramQueries({
      program,
      days: [],
      templates: [{ template: savedTemplate, exerciseCount: 2 }],
    })
    let resolveAdd: (() => void) | undefined
    const adding = new Promise<void>((resolve) => {
      resolveAdd = resolve
    })
    mocks.addProgramDayFromTemplate.mockReturnValueOnce(adding)
    const user = userEvent.setup()

    render(<PlanScreen />)
    await user.click(screen.getByRole('button', { name: 'Days' }))

    const savedWorkout = screen.getByRole('combobox', { name: 'Saved workout to add as program day' })
    const addDay = screen.getByRole('button', { name: 'Add day' })
    expect(addDay).toBeDisabled()
    await user.selectOptions(savedWorkout, savedTemplate.id)
    expect(addDay).toBeEnabled()

    await user.click(addDay)

    expect(mocks.addProgramDayFromTemplate).toHaveBeenCalledWith(program.id, savedTemplate.id)
    expect(screen.getByRole('button', { name: 'Adding...' })).toBeVisible()
    resolveAdd?.()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add day' })).toBeDisabled())
  })

  it('renders loading, explicit-rest, and no-match program-day editor outcomes', async () => {
    const loadingProgram = makeProgram({ id: 'prog-loading-editor', name: 'Loading editor' })
    const loadingTemplate = makeTemplate(loadingProgram)
    mockProgramQueries({
      program: loadingProgram,
      days: [{ template: loadingTemplate, exerciseCount: 0 }],
      templates: [],
      exercises: undefined,
    })
    const user = userEvent.setup()

    render(<PlanScreen />)
    await user.click(screen.getByRole('button', { name: 'Days' }))
    await user.click(screen.getByRole('button', { name: 'Edit exercises for Day 1: Day 1' }))
    expect(screen.getByRole('status', { name: 'Loading program-day exercises' })).toBeVisible()
  })

  it('describes rest days and unmatched exercise searches in the day editor', async () => {
    const program = makeProgram({ id: 'prog-editor-outcomes', name: 'Editor outcomes' })
    const restTemplate = makeTemplate(program, {
      id: 'rest-day',
      name: 'Recovery day',
      isRestDay: true,
    })
    const trainingTemplate = makeTemplate(program, {
      id: 'training-day',
      name: 'Training day',
      programOrderIndex: 1,
    })
    mockProgramQueries({
      program,
      days: [
        { template: restTemplate, exerciseCount: 0 },
        { template: trainingTemplate, exerciseCount: 0 },
      ],
      templates: [],
      exercises: [],
    })
    const user = userEvent.setup()

    render(<PlanScreen />)
    await user.click(screen.getByRole('button', { name: 'Days' }))
    await user.click(screen.getByRole('button', { name: 'View rest day for Day 1: Recovery day' }))
    expect(screen.getByText(/This slot is an explicit rest day/)).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Close editor for Day 1: Recovery day' }))
    await user.click(screen.getByRole('button', { name: 'Edit exercises for Day 2: Training day' }))
    const search = screen.getByRole('searchbox', {
      name: `Search exercises for ${program.name} ${trainingTemplate.id}`,
    })
    await user.type(search, 'does not exist')

    expect(screen.getByText('No exercises match that search')).toBeVisible()
  })

  it('keeps the selected day and boundary controls stable while days are copied, renamed, moved, deleted, and toggled', async () => {
    const program: Program = {
      id: 'prog-days',
      name: 'Editable block',
      notes: null,
      status: 'library',
      source: 'manual',
      cycleCount: 4,
      currentCycleIndex: 0,
      currentTemplateIndex: 1,
      workoutsPerWeek: 3,
      scheduleDays: [1, 3, 5],
      sessionDurationMin: 45,
      trainingSplit: 'full_body',
      goal: 'build_muscle',
      gymProfileId: null,
      deloadMode: 'none',
      createdAt: 1,
      updatedAt: 2,
    }
    let daySummaries: Array<{ template: WorkoutTemplate; exerciseCount: number }> = [
      {
        template: {
          id: 'wt-day-a',
          name: 'Upper day',
          notes: null,
          source: 'manual',
          sourceWorkoutId: null,
          programId: program.id,
          programOrderIndex: 0,
          programRevision: 0,
          isRestDay: false,
          createdAt: 1,
          updatedAt: 1,
        },
        exerciseCount: 1,
      },
      {
        template: {
          id: 'wt-day-b',
          name: 'Lower day',
          notes: null,
          source: 'manual',
          sourceWorkoutId: null,
          programId: program.id,
          programOrderIndex: 1,
          programRevision: 0,
          isRestDay: false,
          createdAt: 1,
          updatedAt: 1,
        },
        exerciseCount: 1,
      },
      {
        template: {
          id: 'wt-day-c',
          name: 'Accessory day',
          notes: null,
          source: 'manual',
          sourceWorkoutId: null,
          programId: program.id,
          programOrderIndex: 2,
          programRevision: 0,
          isRestDay: false,
          createdAt: 1,
          updatedAt: 1,
        },
        exerciseCount: 0,
      },
    ]
    const compactDays = () => {
      daySummaries = daySummaries.map((summary, index) => ({
        ...summary,
        template: { ...summary.template, programOrderIndex: index },
      }))
    }
    mocks.moveProgramDay.mockImplementation(async (_programId: string, templateId: string, direction: -1 | 1) => {
      const index = daySummaries.findIndex(({ template }) => template.id === templateId)
      const nextIndex = index + direction
      if (index < 0 || nextIndex < 0 || nextIndex >= daySummaries.length) return
      const next = [...daySummaries]
      const moving = next[index]
      next[index] = next[nextIndex]
      next[nextIndex] = moving
      daySummaries = next
      compactDays()
    })
    mocks.duplicateProgramDay.mockImplementation(async (_programId: string, templateId: string) => {
      const index = daySummaries.findIndex(({ template }) => template.id === templateId)
      const source = daySummaries[index]
      const duplicate: typeof source = {
        ...source,
        template: {
          ...source.template,
          id: 'wt-day-b-copy',
          name: `${source.template.name} Copy`,
          programOrderIndex: index + 1,
        },
      }
      daySummaries.splice(index + 1, 0, duplicate)
      compactDays()
      return duplicate.template.id
    })
    mocks.renameProgramDay.mockImplementation(async (_programId: string, templateId: string, name: string) => {
      daySummaries = daySummaries.map((summary) => summary.template.id === templateId
        ? { ...summary, template: { ...summary.template, name: name.trim() || 'Day' } }
        : summary)
    })
    mocks.setProgramDayRestStatus.mockImplementation(async (_programId: string, templateId: string, isRestDay: boolean) => {
      daySummaries = daySummaries.map((summary) => summary.template.id === templateId
        ? { ...summary, template: { ...summary.template, isRestDay } }
        : summary)
    })
    mocks.deleteProgramDay.mockImplementation(async (_programId: string, templateId: string) => {
      daySummaries = daySummaries.filter(({ template }) => template.id !== templateId)
      compactDays()
    })
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) return [{ program, dayCount: daySummaries.length }]
      if (source.includes('listProgramDaySummaries')) return daySummaries
      if (source.includes('getTemplateExercisesForProgramCycle')) return []
      if (source.includes('exerciseFeedback')) return []
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const user = userEvent.setup()
    const promptMock = vi.fn().mockReturnValue(' Renamed lower ')
    const confirmMock = vi.fn().mockReturnValue(true)
    vi.stubGlobal('prompt', promptMock)
    vi.stubGlobal('confirm', confirmMock)

    try {
      const view = render(<PlanScreen />)
      await user.click(screen.getByRole('button', { name: 'Days' }))

      const rowFor = (label: string) => {
        const text = screen.getByText(label)
        const row = text.closest('li')
        if (!row) throw new Error(`Day row was not rendered for ${label}`)
        return within(row)
      }

      expect(rowFor('Day 1: Upper day').getByRole('button', { name: 'Move Day 1: Upper day up' })).toBeDisabled()
      expect(rowFor('Day 3: Accessory day').getByRole('button', { name: 'Move Day 3: Accessory day down' })).toBeDisabled()
      expect(rowFor('Day 2: Lower day').getByRole('button', { name: 'Move Day 2: Lower day down' }))
        .toHaveClass('h-11', 'w-11')
      expect(rowFor('Day 2: Lower day').getByRole('button', { name: 'Delete Day 2: Lower day' }))
        .toHaveClass('h-11', 'w-11')

      await user.click(rowFor('Day 2: Lower day').getByRole('button', { name: 'Edit exercises for Day 2: Lower day' }))
      expect(rowFor('Day 2: Lower day').getByRole('button', { name: 'Close editor for Day 2: Lower day' })).toBeVisible()

      await user.click(rowFor('Day 2: Lower day').getByRole('button', { name: 'Move Day 2: Lower day down' }))
      await waitFor(() => expect(mocks.moveProgramDay).toHaveBeenCalledWith('prog-days', 'wt-day-b', 1))
      view.rerender(<PlanScreen />)
      expect(rowFor('Day 3: Lower day').getByRole('button', { name: 'Close editor for Day 3: Lower day' })).toBeVisible()
      expect(rowFor('Day 1: Upper day').getByRole('button', { name: 'Move Day 1: Upper day up' })).toBeDisabled()
      expect(rowFor('Day 3: Lower day').getByRole('button', { name: 'Move Day 3: Lower day down' })).toBeDisabled()

      await user.click(rowFor('Day 3: Lower day').getByRole('button', { name: 'Duplicate Day 3: Lower day' }))
      await waitFor(() => expect(mocks.duplicateProgramDay).toHaveBeenCalledWith('prog-days', 'wt-day-b'))
      view.rerender(<PlanScreen />)
      expect(rowFor('Day 3: Lower day').getByRole('button', { name: 'Close editor for Day 3: Lower day' })).toBeVisible()
      expect(screen.getByText('Day 4: Lower day Copy')).toBeVisible()

      await user.click(rowFor('Day 3: Lower day').getByRole('button', { name: 'Rename Day 3: Lower day' }))
      await waitFor(() => expect(mocks.renameProgramDay).toHaveBeenCalledWith('prog-days', 'wt-day-b', ' Renamed lower '))
      view.rerender(<PlanScreen />)
      expect(rowFor('Day 3: Renamed lower').getByRole('button', { name: 'Close editor for Day 3: Renamed lower' })).toBeVisible()

      await user.click(rowFor('Day 2: Accessory day').getByRole('button', { name: 'Mark rest day for Day 2: Accessory day' }))
      await waitFor(() => expect(mocks.setProgramDayRestStatus).toHaveBeenCalledWith('prog-days', 'wt-day-c', true))
      view.rerender(<PlanScreen />)
      expect(rowFor('Day 2: Accessory day').getByRole('button', { name: 'Mark training day for Day 2: Accessory day' })).toBeVisible()
      expect(rowFor('Day 2: Accessory day').getByText('Explicit rest day · no workout created')).toBeVisible()

      await user.click(rowFor('Day 2: Accessory day').getByRole('button', { name: 'Mark training day for Day 2: Accessory day' }))
      await waitFor(() => expect(mocks.setProgramDayRestStatus).toHaveBeenLastCalledWith('prog-days', 'wt-day-c', false))
      view.rerender(<PlanScreen />)
      expect(rowFor('Day 2: Accessory day').getByRole('button', { name: 'Mark rest day for Day 2: Accessory day' })).toBeVisible()

      await user.click(rowFor('Day 4: Lower day Copy').getByRole('button', { name: 'Delete Day 4: Lower day Copy' }))
      await waitFor(() => expect(mocks.deleteProgramDay).toHaveBeenCalledWith('prog-days', 'wt-day-b-copy'))
      expect(confirmMock).toHaveBeenCalledWith('Delete day "Day 4: Lower day Copy" from this program? Existing workouts and logs will be kept.')
      view.rerender(<PlanScreen />)
      expect(rowFor('Day 3: Renamed lower').getByRole('button', { name: 'Close editor for Day 3: Renamed lower' })).toBeVisible()
      expect(screen.queryByText('Day 4: Lower day Copy')).not.toBeInTheDocument()

      // A used-day deletion replaces the surviving current block with fresh revision ids.
      // Reactive rows must discard the stale editor and route future actions to the new ids.
      mocks.deleteProgramDay.mockImplementationOnce(async () => {
        daySummaries = daySummaries.slice(1).map((summary, index) => ({
          ...summary,
          template: { ...summary.template, id: `${summary.template.id}-r1`, programRevision: 1, programOrderIndex: index },
        }))
      })
      await user.click(rowFor('Day 1: Upper day').getByRole('button', { name: 'Delete Day 1: Upper day' }))
      await waitFor(() => expect(mocks.deleteProgramDay).toHaveBeenLastCalledWith('prog-days', 'wt-day-a'))
      view.rerender(<PlanScreen />)
      expect(screen.queryByText('Day 1: Upper day')).not.toBeInTheDocument()
      expect(rowFor('Day 2: Renamed lower').getByRole('button', { name: 'Edit exercises for Day 2: Renamed lower' })).toBeVisible()
      await user.click(rowFor('Day 2: Renamed lower').getByRole('button', { name: 'Edit exercises for Day 2: Renamed lower' }))
      expect(rowFor('Day 2: Renamed lower').getByRole('button', { name: 'Close editor for Day 2: Renamed lower' })).toBeVisible()
      await user.click(rowFor('Day 2: Renamed lower').getByRole('button', { name: 'Rename Day 2: Renamed lower' }))
      await waitFor(() => expect(mocks.renameProgramDay).toHaveBeenLastCalledWith('prog-days', 'wt-day-b-r1', ' Renamed lower '))
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('reorders and removes program exercises without using the saved-workout operations', async () => {
    const program: Program = {
      id: 'prog-1',
      name: 'Scratch block',
      notes: null,
      status: 'library',
      source: 'manual',
      cycleCount: 4,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      workoutsPerWeek: 4,
      scheduleDays: [1, 3, 5, 6],
      sessionDurationMin: 45,
      trainingSplit: 'full_body',
      goal: 'build_muscle',
      gymProfileId: null,
      deloadMode: 'none',
      createdAt: 1,
      updatedAt: 2,
    }
    const template: WorkoutTemplate = {
      id: 'wt-1',
      name: 'Day 1',
      notes: null,
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programOrderIndex: 0,
      createdAt: 1,
      updatedAt: 2,
    }
    const slots: TemplateExercise[] = [
      {
        id: 'te-1',
        templateId: template.id,
        exerciseId: 'bench',
        orderIndex: 0,
        isFocus: true,
        supersetGroup: null,
        targetSets: 4,
        targetReps: 8,
        targetWeightKg: 80,
        restSeconds: 120,
      },
      {
        id: 'te-2',
        templateId: template.id,
        exerciseId: 'bench',
        orderIndex: 1,
        isFocus: false,
        supersetGroup: null,
        targetSets: 3,
        targetReps: 10,
        targetWeightKg: 60,
        restSeconds: 90,
      },
    ]
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) return [{ program, dayCount: 1 }]
      if (source.includes('listProgramDaySummaries')) return [{ template, exerciseCount: 2 }]
      if (source.includes('getTemplateExercises')) return slots
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const confirmMock = vi.fn().mockReturnValue(true)
    vi.stubGlobal('confirm', confirmMock)
    const user = userEvent.setup()

    try {
      render(<PlanScreen />)

      await user.click(screen.getByRole('button', { name: 'Days' }))
      await user.click(screen.getByRole('button', { name: 'Edit exercises for Day 1: Day 1' }))
      expect(screen.getByRole('button', { name: 'Move Exercise 1: Barbell Bench Press down' }))
        .toHaveClass('h-11', 'w-11')
      expect(screen.getByRole('button', { name: 'Remove Exercise 1: Barbell Bench Press from program day' }))
        .toHaveClass('h-11', 'w-11')
      expect(screen.getByRole('button', { name: 'Move Exercise 2: Barbell Bench Press up' })).toBeEnabled()
      expect(screen.getByRole('spinbutton', { name: 'Sets for Exercise 1: Barbell Bench Press' })).toBeVisible()
      expect(screen.getByRole('spinbutton', { name: 'Sets for Exercise 2: Barbell Bench Press' })).toBeVisible()
      expect(screen.getByRole('button', { name: 'Save prescription for Exercise 1: Barbell Bench Press' })).toBeVisible()
      expect(screen.getByRole('button', { name: 'Save prescription for Exercise 2: Barbell Bench Press' })).toBeVisible()
      await user.click(screen.getByRole('button', { name: 'Move Exercise 1: Barbell Bench Press down' }))
      await waitFor(() => {
        expect(mocks.moveProgramTemplateExercise).toHaveBeenCalledWith('prog-1', 'te-1', 1)
      })
      await user.click(screen.getByRole('button', { name: 'Remove Exercise 1: Barbell Bench Press from program day' }))
      await waitFor(() => {
        expect(confirmMock).toHaveBeenCalledWith(
          'Remove Exercise 1: Barbell Bench Press from this program day? Existing workout history stays unchanged.',
        )
        expect(mocks.removeProgramTemplateExercise).toHaveBeenCalledWith('prog-1', 'te-1')
      })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  // This full editor path performs many real user interactions and can exceed Vitest's default under CI load.
  it('edits the future prescription for a program day', async () => {
    const program: Program = {
      id: 'prog-1',
      name: 'Strength block',
      notes: null,
      status: 'library',
      source: 'manual',
      cycleCount: 4,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      workoutsPerWeek: 4,
      scheduleDays: [1, 3, 5, 6],
      sessionDurationMin: 45,
      trainingSplit: 'upper_lower',
      goal: 'strength',
      gymProfileId: null,
      deloadMode: 'none',
      createdAt: 1,
      updatedAt: 2,
    }
    const template: WorkoutTemplate = {
      id: 'wt-1',
      name: 'Upper day',
      notes: null,
      source: 'manual',
      sourceWorkoutId: null,
      programId: program.id,
      programOrderIndex: 0,
      createdAt: 1,
      updatedAt: 2,
    }
    const slot: TemplateExercise = {
      id: 'te-1',
      templateId: template.id,
      exerciseId: 'bench',
      orderIndex: 0,
      isFocus: true,
      supersetGroup: null,
      targetSets: 4,
      targetReps: 8,
      targetWeightKg: 80,
      restSeconds: 120,
    }
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) return [{ program, dayCount: 1 }]
      if (source.includes('listProgramDaySummaries')) return [{ template, exerciseCount: 1 }]
      if (source.includes('getTemplateExercises')) return [slot]
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const user = userEvent.setup()

    render(<PlanScreen />)

    await user.click(screen.getByRole('button', { name: 'Days' }))
    await user.click(screen.getByRole('button', { name: 'Edit exercises for Day 1: Upper day' }))
    const programDayRow = screen.getByRole('button', { name: 'Replace Exercise 1: Barbell Bench Press' }).closest('li')
    const programDayTitle = programDayRow?.querySelector('p.text-sm')
    expect(programDayTitle).toHaveClass('min-w-0', 'wrap-break-word')
    expect(programDayTitle).not.toHaveClass('truncate')
    await user.click(screen.getByRole('button', { name: 'Replace Exercise 1: Barbell Bench Press' }))
    const replacementPicker = screen.getByText('Choose a similar exercise').parentElement
    if (!replacementPicker) throw new Error('Replacement picker was not rendered')
    expect(mocks.listReplacementCandidates).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'bench' }),
      expect.objectContaining({ recentExerciseTimestampsById: mocks.recentExerciseTimestampsById }),
    )
    await user.click(within(replacementPicker).getByRole('button', { name: /Barbell Squat/ }))
    await waitFor(() => {
      expect(mocks.replaceProgramTemplateExercise).toHaveBeenCalledWith('prog-1', 'te-1', 'squat')
    })

    mocks.replaceProgramTemplateExercise.mockClear()
    await user.click(screen.getByRole('button', { name: 'Replace Exercise 1: Barbell Bench Press' }))
    const cycleReplacementPicker = screen.getByText('Choose a similar exercise').parentElement
    if (!cycleReplacementPicker) throw new Error('Current-cycle replacement picker was not rendered')
    await user.click(within(cycleReplacementPicker).getByRole('button', { name: 'Cycle 1 only' }))
    await user.click(within(cycleReplacementPicker).getByRole('button', { name: /Barbell Squat/ }))
    await waitFor(() => {
      expect(mocks.replaceProgramCycleExercise).toHaveBeenCalledWith('prog-1', 'te-1', 'squat')
      expect(mocks.replaceProgramTemplateExercise).not.toHaveBeenCalled()
    })

    await user.clear(screen.getByRole('spinbutton', { name: 'Sets for Exercise 1: Barbell Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Sets for Exercise 1: Barbell Bench Press' }), '5')
    await user.clear(screen.getByRole('spinbutton', { name: 'Reps for Exercise 1: Barbell Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Reps for Exercise 1: Barbell Bench Press' }), '6')
    await user.type(screen.getByRole('spinbutton', { name: 'Minimum reps for Exercise 1: Barbell Bench Press' }), '6')
    await user.type(screen.getByRole('spinbutton', { name: 'Maximum reps for Exercise 1: Barbell Bench Press' }), '10')
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Progression mode for Exercise 1: Barbell Bench Press' }),
      'weight_first',
    )
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Set type for Exercise 1: Barbell Bench Press' }),
      'backoff',
    )
    await user.clear(screen.getByRole('spinbutton', { name: 'Weight in kilograms for Exercise 1: Barbell Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Weight in kilograms for Exercise 1: Barbell Bench Press' }), '82.5')
    await user.clear(screen.getByRole('spinbutton', { name: 'Target RIR for Exercise 1: Barbell Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Target RIR for Exercise 1: Barbell Bench Press' }), '2')
    await user.type(screen.getByRole('textbox', { name: 'Tempo notes for Exercise 1: Barbell Bench Press' }), ' 3-1-1 ')
    await user.clear(screen.getByRole('spinbutton', { name: 'Rest for Exercise 1: Barbell Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Rest for Exercise 1: Barbell Bench Press' }), '150')
    await user.click(screen.getByRole('button', { name: 'Add warm-up ramp for Exercise 1: Barbell Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Warm-up 1 weight for Exercise 1: Barbell Bench Press' }), '40')
    await user.click(screen.getByRole('button', { name: 'Save prescription for Exercise 1: Barbell Bench Press' }))

    await waitFor(() => {
      expect(mocks.updateProgramTemplateExercisePrescription).toHaveBeenCalledWith('prog-1', 'te-1', {
        targetSets: 5,
        targetReps: 6,
        targetWeightKg: 82.5,
        setType: 'backoff',
        minReps: 6,
        maxReps: 10,
        progressionMode: 'weight_first',
        tempoNotes: '3-1-1',
        targetRir: 2,
        targetDurationS: null,
        roundDurationsS: null,
        roundRestSeconds: null,
        warmupSets: [{ reps: 5, weightKg: 40 }],
        restSeconds: 150,
      }, 'this_day')
    })

    mocks.updateProgramTemplateExercisePrescription.mockClear()
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Apply prescription for Exercise 1: Barbell Bench Press' }),
      'all_program',
    )
    await user.type(screen.getByRole('spinbutton', { name: 'Duration for Exercise 1: Barbell Bench Press' }), '45')
    await user.click(screen.getByRole('button', { name: 'Save prescription for Exercise 1: Barbell Bench Press' }))

    await waitFor(() => {
      expect(mocks.updateProgramTemplateExercisePrescription).toHaveBeenCalledWith('prog-1', 'te-1', {
        targetSets: 5,
        targetReps: null,
        targetWeightKg: null,
        setType: null,
        minReps: null,
        maxReps: null,
        progressionMode: null,
        tempoNotes: null,
        targetRir: null,
        targetDurationS: 45,
        roundDurationsS: null,
        roundRestSeconds: null,
        warmupSets: null,
        restSeconds: 150,
      }, 'all_program')
    })

    mocks.updateProgramTemplateExercisePrescription.mockClear()
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Apply prescription for Exercise 1: Barbell Bench Press' }),
      'current_cycle',
    )
    await user.click(screen.getByRole('button', { name: 'Save prescription for Exercise 1: Barbell Bench Press' }))
    await waitFor(() => {
      expect(mocks.updateProgramTemplateExercisePrescription).toHaveBeenCalledWith(
        'prog-1',
        'te-1',
        expect.objectContaining({ targetDurationS: 45 }),
        'current_cycle',
      )
    })
  }, 30_000)

  it('keeps a long exercise name readable in the narrow program-day editor layout', async () => {
    const program = makeProgram({ id: 'prog-long-name', name: 'Long name program' })
    const template = makeTemplate(program, { id: 'wt-long-name', name: 'Upper day' })
    const longExerciseName = 'Single-Arm Chest-Supported Neutral-Grip Dumbbell Row'
    const slot: TemplateExercise = {
      id: 'te-long-name',
      templateId: template.id,
      exerciseId: longExerciseName,
      orderIndex: 0,
      isFocus: false,
      supersetGroup: null,
      targetSets: 3,
      targetReps: 10,
      targetWeightKg: null,
      restSeconds: 90,
    }
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) return [{ program, dayCount: 1 }]
      if (source.includes('listProgramDaySummaries')) return [{ template, exerciseCount: 1 }]
      if (source.includes('getTemplateExercises')) return [slot]
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const user = userEvent.setup()

    render(<PlanScreen />)

    await user.click(screen.getByRole('button', { name: 'Days' }))
    await user.click(screen.getByRole('button', { name: 'Edit exercises for Day 1: Upper day' }))

    const replace = screen.getByRole('button', { name: `Replace Exercise 1: ${longExerciseName}` })
    const row = replace.closest('li')
    const title = row?.querySelector('p.text-sm')
    expect(title).toHaveTextContent(longExerciseName)
    expect(title).toHaveClass('min-w-0', 'wrap-break-word')
    expect(title).not.toHaveClass('truncate')
    expect(title?.parentElement).toHaveClass('flex-col')
  })

  it('edits future program cadence and goal settings without changing program days', async () => {
    const program: Program = {
      id: 'prog-1',
      name: 'Strength block',
      notes: null,
      status: 'library',
      source: 'manual',
      cycleCount: 4,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      workoutsPerWeek: 4,
      scheduleDays: [1, 3, 5, 6],
      sessionDurationMin: 45,
      trainingSplit: 'upper_lower',
      goal: 'strength',
      gymProfileId: null,
      deloadMode: 'none',
      createdAt: 1,
      updatedAt: 2,
    }
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) return [{ program, dayCount: 2 }]
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const user = userEvent.setup()

    render(<PlanScreen />)

    await user.click(screen.getByRole('button', { name: 'Edit settings' }))
    const editor = within(screen.getByRole('region', { name: /^Program settings for / }))
    const programMuscleButtons = editor.getAllByRole('button', {
      name: 'Add program focus point to Chest',
    })
    const programMuscleRow = programMuscleButtons[programMuscleButtons.length - 1]?.parentElement?.parentElement
    const programMuscleLabel = programMuscleRow?.querySelector('span')
    expect(programMuscleLabel).toHaveClass('min-w-0', 'flex-1', 'wrap-break-word')
    expect(programMuscleLabel).not.toHaveClass('truncate')

    const programFocusSearches = editor.getAllByRole('searchbox', {
      name: 'Search program focus exercises',
    })
    await user.type(programFocusSearches[programFocusSearches.length - 1], 'deadlift')
    const programFocusChoices = editor.getAllByRole('button', {
      name: 'Select Barbell Deadlift as program focus exercise',
    })
    const programFocusName = programFocusChoices[programFocusChoices.length - 1]?.querySelector('span')
    expect(programFocusName).toHaveClass('min-w-0', 'flex-1', 'wrap-break-word')
    expect(programFocusName).not.toHaveClass('truncate')
    await user.click(programFocusChoices[programFocusChoices.length - 1])
    await user.clear(editor.getByRole('spinbutton', { name: 'Program cycles for Strength block' }))
    await user.type(editor.getByRole('spinbutton', { name: 'Program cycles for Strength block' }), '6')
    await user.clear(editor.getByRole('spinbutton', { name: 'Program workouts per week for Strength block' }))
    await user.type(editor.getByRole('spinbutton', { name: 'Program workouts per week for Strength block' }), '5')
    await user.clear(editor.getByRole('spinbutton', { name: 'Program workout time budget for Strength block' }))
    await user.type(editor.getByRole('spinbutton', { name: 'Program workout time budget for Strength block' }), '60')
    await user.click(editor.getByRole('button', { name: 'Program Strength block training day Sun' }))

    await user.click(editor.getByRole('button', {
      name: 'Program Strength block training split: Push / Pull / Legs',
    }))
    await user.click(editor.getByRole('button', {
      name: 'Program Strength block goal: Endurance',
    }))
    const programFocusButtons = editor.getAllByRole('button', {
      name: 'Add program focus point to Chest',
    })
    await user.click(programFocusButtons[programFocusButtons.length - 1])
    await user.click(screen.getByRole('button', { name: 'Save settings' }))

    await waitFor(() => {
      expect(mocks.updateProgramSettings).toHaveBeenCalledWith('prog-1', {
        cycleCount: 6,
        workoutsPerWeek: 5,
        scheduleDays: [1, 3, 5, 6, 0],
        sessionDurationMin: 60,
        trainingSplit: 'push_pull_legs',
        goal: 'endurance',
        focusMuscleTargets: [{ muscleGroupId: 1, points: 1 }],
        deprioritizedMuscleGroupIds: [],
        focusExerciseIds: ['deadlift'],
      })
    })
  })

  it('updates the scheduled deload for an existing program', async () => {
    const program: Program = {
      id: 'prog-1',
      name: 'Strength block',
      notes: null,
      status: 'library',
      source: 'manual',
      cycleCount: 4,
      currentCycleIndex: 0,
      currentTemplateIndex: 0,
      workoutsPerWeek: 4,
      scheduleDays: [1, 3, 5, 6],
      sessionDurationMin: 45,
      trainingSplit: 'upper_lower',
      goal: 'strength',
      gymProfileId: null,
      deloadMode: 'none',
      createdAt: 1,
      updatedAt: 2,
    }
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) return [{ program, dayCount: 1 }]
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const user = userEvent.setup()

    render(<PlanScreen />)

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Scheduled deload for Strength block' }),
      'last_cycle',
    )

    await waitFor(() => {
      expect(mocks.setProgramDeloadMode).toHaveBeenCalledWith('prog-1', 'last_cycle')
    })
  })

  it('enables activation for a library program with days and disables empty shells', async () => {
    const current = makeProgram({ id: 'prog-current', name: 'Current', status: 'active' })
    const library = makeProgram({ id: 'prog-library', name: 'Library', status: 'library' })
    const empty = makeProgram({ id: 'prog-empty', name: 'Empty shell', status: 'library' })
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) {
        return [
          { program: current, dayCount: 1 },
          { program: library, dayCount: 2 },
          { program: empty, dayCount: 0 },
        ]
      }
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const user = userEvent.setup()

    render(<PlanScreen />)

    const useButtons = screen.getAllByRole('button', { name: 'Use' })
    expect(useButtons).toHaveLength(2)
    expect(useButtons[0]).toBeEnabled()
    expect(useButtons[1]).toBeDisabled()

    await user.click(useButtons[0])
    await waitFor(() => expect(mocks.setActiveProgram).toHaveBeenCalledWith('prog-library'))
  })

  it('routes duplicate, rename, archive, restore, and delete actions by program state', async () => {
    const library = makeProgram({ id: 'prog-library-actions', name: 'Library actions', status: 'library' })
    const archived = makeProgram({ id: 'prog-archived-actions', name: 'Archived actions', status: 'archived' })
    const completed = makeProgram({ id: 'prog-completed-actions', name: 'Completed actions', status: 'completed' })
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) {
        return [
          { program: library, dayCount: 1 },
          { program: archived, dayCount: 1 },
          { program: completed, dayCount: 1 },
        ]
      }
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const confirmMock = vi.fn().mockReturnValue(true)
    const promptMock = vi.fn().mockReturnValue(' Renamed actions ')
    vi.stubGlobal('confirm', confirmMock)
    vi.stubGlobal('prompt', promptMock)
    const user = userEvent.setup()
    const cardFor = (name: string) => {
      const heading = screen.getByText(name, { exact: true })
      const card = heading.closest('div.rounded-lg')
      if (!card) throw new Error(`Program card not found for ${name}`)
      return card as HTMLElement
    }

    try {
      render(<PlanScreen />)

      await user.click(within(cardFor(library.name)).getByRole('button', { name: 'Duplicate' }))
      await waitFor(() => expect(mocks.duplicateProgram).toHaveBeenCalledWith(library.id))

      await user.click(within(cardFor(library.name)).getByRole('button', { name: 'Rename' }))
      await waitFor(() => expect(mocks.renameProgram).toHaveBeenCalledWith(library.id, ' Renamed actions '))

      await user.click(within(cardFor(library.name)).getByRole('button', { name: 'Archive' }))
      await waitFor(() => expect(mocks.archiveProgram).toHaveBeenCalledWith(library.id))

      await user.click(within(cardFor(archived.name)).getByRole('button', { name: 'Restore' }))
      await waitFor(() => expect(mocks.restoreProgram).toHaveBeenCalledWith(archived.id))

      expect(within(cardFor(archived.name)).getByRole('button', { name: 'Use' })).toBeDisabled()
      expect(within(cardFor(archived.name)).queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument()
      expect(within(cardFor(completed.name)).queryByRole('button', { name: 'Use' })).not.toBeInTheDocument()
      expect(within(cardFor(completed.name)).getByRole('button', { name: 'Restart' })).toBeEnabled()

      await user.click(within(cardFor(library.name)).getByRole('button', { name: 'Delete' }))
      await waitFor(() => expect(mocks.deleteProgram).toHaveBeenCalledWith(library.id))
      expect(confirmMock).toHaveBeenCalledWith('Archive program "Library actions"?')
      expect(confirmMock).toHaveBeenCalledWith(
        'Delete program "Library actions"? Programs with workout history must be archived instead; deleting an unstarted program removes its source plan.',
      )
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('keeps the active selection and library activation control after activation fails', async () => {
    const current = makeProgram({ id: 'prog-failed-current', name: 'Current', status: 'active' })
    const library = makeProgram({ id: 'prog-failed-library', name: 'Library', status: 'library' })
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) {
        return [
          { program: current, dayCount: 1 },
          { program: library, dayCount: 1 },
        ]
      }
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    mocks.setActiveProgram.mockRejectedValueOnce(new Error('activation failed'))
    const user = userEvent.setup()

    render(<PlanScreen />)

    const libraryHeading = screen.getByText(library.name, { exact: true })
    const libraryCard = libraryHeading.closest('div.rounded-lg')
    if (!libraryCard) throw new Error('Library program card was not rendered')
    const libraryCardElement = libraryCard as HTMLElement
    await user.click(within(libraryCardElement).getByRole('button', { name: 'Use' }))

    await waitFor(() => expect(mocks.setActiveProgram).toHaveBeenCalledWith(library.id))
    await waitFor(() => expect(within(libraryCardElement).getByRole('button', { name: 'Use' })).toBeEnabled())
    expect(screen.getByText(current.name, { exact: true })).toBeVisible()
  })

  it('keeps restart unavailable for a completed program with no days', async () => {
    const completed = makeProgram({
      id: 'prog-completed-empty',
      name: 'Completed empty',
      status: 'completed',
    })
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) return [{ program: completed, dayCount: 0 }]
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })

    render(<PlanScreen />)

    expect(screen.getByRole('button', { name: 'Restart' })).toBeDisabled()
  })

  it('restarts a completed program from its first day while preserving the existing program id', async () => {
    const program: Program = {
      id: 'prog-1',
      name: 'Strength block',
      notes: null,
      status: 'completed',
      source: 'manual',
      cycleCount: 4,
      currentCycleIndex: 3,
      currentTemplateIndex: 2,
      workoutsPerWeek: 4,
      scheduleDays: [1, 3, 5, 6],
      sessionDurationMin: 45,
      trainingSplit: 'upper_lower',
      goal: 'strength',
      gymProfileId: null,
      deloadMode: 'none',
      createdAt: 1,
      updatedAt: 2,
    }
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) return [{ program, dayCount: 3 }]
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const confirmMock = vi.fn().mockReturnValue(true)
    vi.stubGlobal('confirm', confirmMock)
    const user = userEvent.setup()

    try {
      render(<PlanScreen />)

      await user.click(screen.getByRole('button', { name: 'Restart' }))

      await waitFor(() => {
        expect(confirmMock).toHaveBeenCalledWith(
          'Restart program "Strength block" from cycle 1, day 1? Prior workout history will be kept.',
        )
        expect(mocks.restartCompletedProgram).toHaveBeenCalledWith('prog-1')
      })
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

/*
 * Scope: the program LIFECYCLE actions only (activate, archive, restore, delete, duplicate, rename,
 * restart). The machine-station editor, emphasis fields and prescription settings are deliberately
 * untouched here.
 *
 * Every existing test in this file stubs `confirm` to return TRUE, so the decline path has never
 * run. That is the half that matters most: a lifter who opens the delete dialog and thinks better
 * of it must still have their program afterwards.
 */
describe('PlanScreen program lifecycle - declining a destructive action', () => {
  /*
   * This is a separate top-level describe, so it does NOT inherit the main suite's beforeEach and
   * these mocks arrive carrying calls from earlier tests. Without this reset the "was not called"
   * assertions below pass or fail on leftovers rather than on what this test did.
   */
  beforeEach(() => {
    mocks.deleteProgram.mockReset()
    mocks.archiveProgram.mockReset()
    mocks.restartCompletedProgram.mockReset()
  })

  function showOneLibraryProgram() {
    const library = makeProgram({ id: 'prog-decline', name: 'Decline me', status: 'library' })
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) return [{ program: library, dayCount: 1 }]
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    return library
  }

  function cardFor(name: string): HTMLElement {
    const heading = screen.getByText(name, { exact: true })
    const card = heading.closest('div.rounded-lg')
    if (!card) throw new Error(`Program card not found for ${name}`)
    return card as HTMLElement
  }

  it('deletes nothing when the confirmation is declined', async () => {
    const library = showOneLibraryProgram()
    const confirmMock = vi.fn().mockReturnValue(false)
    vi.stubGlobal('confirm', confirmMock)
    const user = userEvent.setup()

    try {
      render(<PlanScreen />)
      await user.click(within(cardFor(library.name)).getByRole('button', { name: 'Delete' }))

      // The dialog was asked for and answered no, so the program survives and nothing is announced.
      expect(confirmMock).toHaveBeenCalled()
      expect(mocks.deleteProgram).not.toHaveBeenCalled()
      expect(screen.getByText(library.name)).toBeVisible()
      expect(screen.queryByText('Program deleted.')).toBeNull()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('archives nothing when the confirmation is declined', async () => {
    const library = showOneLibraryProgram()
    const confirmMock = vi.fn().mockReturnValue(false)
    vi.stubGlobal('confirm', confirmMock)
    const user = userEvent.setup()

    try {
      render(<PlanScreen />)
      await user.click(within(cardFor(library.name)).getByRole('button', { name: 'Archive' }))

      expect(confirmMock).toHaveBeenCalled()
      expect(mocks.archiveProgram).not.toHaveBeenCalled()
      expect(screen.queryByText('Program archived.')).toBeNull()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('does not restart a program when the confirmation is declined', async () => {
    const completed = makeProgram({ id: 'prog-decline-restart', name: 'Finished', status: 'completed' })
    vi.mocked(useLiveQuery).mockImplementation((query) => {
      const source = String(query)
      if (source.includes('listProgramSummaries')) return [{ program: completed, dayCount: 2 }]
      if (source.includes('listTemplateSummaries') || source.includes('listGymProfileSummaries')) return []
      return undefined
    })
    const confirmMock = vi.fn().mockReturnValue(false)
    vi.stubGlobal('confirm', confirmMock)
    const user = userEvent.setup()

    try {
      render(<PlanScreen />)
      await user.click(within(cardFor(completed.name)).getByRole('button', { name: 'Restart' }))

      // Restarting resets the cycle and day cursor, so a declined restart must leave it alone.
      expect(confirmMock).toHaveBeenCalled()
      expect(mocks.restartCompletedProgram).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

/*
 * These two lists decide which loads the generator is allowed to prescribe, so an entry that is
 * silently coerced rather than rejected becomes a weight the lifter is told to put on the bar.
 *
 * `parseWeightList` and `parsePlateList` are module-private, so they are exercised the only honest
 * way - through the field that uses them, asserting what actually gets saved.
 */
describe('PlanScreen weight and plate list parsing', () => {
  beforeEach(() => {
    mocks.updatePlanConfig.mockReset()
    mocks.units = 'kg'
  })

  async function typeAndBlur(label: string, text: string) {
    const user = userEvent.setup()
    render(<PlanScreen />)
    const field = getFieldInput(label, 'textbox')
    await user.clear(field)
    await user.type(field, text)
    await user.tab()
    return mocks.updatePlanConfig.mock.calls[0]?.[0] as Record<string, number[]>
  }

  it('drops junk instead of turning it into a zero-kilogram load', async () => {
    const patch = await typeAndBlur('Fallback exact loads (kilograms)', '20, abc, , 10')

    // Number('abc') is NaN and Number('') is 0; coercing either into the list would prescribe a
    // load that does not exist.
    expect(patch.availableWeightsKg).toEqual([10, 20])
  })

  it('refuses zero and negative loads', async () => {
    const patch = await typeAndBlur('Fallback exact loads (kilograms)', '0, -5, 15')

    expect(patch.availableWeightsKg).toEqual([15])
  })

  it('refuses a load beyond the thousand-kilogram ceiling', async () => {
    const patch = await typeAndBlur('Fallback exact loads (kilograms)', '1000, 1000.1, 20')

    // 1000 is allowed, one gram past it is not - the boundary is asserted from both sides.
    expect(patch.availableWeightsKg).toEqual([20, 1000])
  })

  it('collapses duplicates and orders loads lightest first', async () => {
    const patch = await typeAndBlur('Fallback exact loads (kilograms)', '20 10 20  5')

    // Whitespace separates as well as commas, and the list is one predictable order regardless of
    // how it was typed.
    expect(patch.availableWeightsKg).toEqual([5, 10, 20])
  })

  it('states the unit in the accessible name of both load fields', () => {
    render(<PlanScreen />)

    /*
     * These values are written straight into `availableWeightsKg` / `availablePlatesKg` with no
     * conversion, so the lifter has to know they are kilograms. An aria-label REPLACES the visible
     * label, and the hint beside these fields is a plain paragraph associated with nothing - so
     * before this, "kilograms per side" reached no screen-reader user, and the fallback-loads field
     * stated no unit at all, visibly or otherwise.
     */
    expect(screen.getByRole('textbox', { name: 'Fallback exact loads (kilograms)' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Plate denominations (kilograms per side)' })).toBeVisible()
    expect(screen.queryByRole('textbox', { name: 'Plate denominations' })).toBeNull()
  })

  it('orders plate denominations heaviest first, the order they are loaded in', async () => {
    const patch = await typeAndBlur('Plate denominations (kilograms per side)', '2.5, 20, 10, 20')

    expect(patch.availablePlatesKg).toEqual([20, 10, 2.5])
  })

  it('switches the whole barbell setup to standard lb plates in one tap and shows it as selected', async () => {
    const user = userEvent.setup()
    render(<PlanScreen />)
    const lbPreset = screen.getByRole('button', { name: /Standard lb plates/ })
    const kgPreset = screen.getByRole('button', { name: /Standard kg plates/ })
    // The default plan is the kg setup.
    expect(kgPreset).toHaveAttribute('aria-pressed', 'true')
    expect(lbPreset).toHaveAttribute('aria-pressed', 'false')

    await user.click(lbPreset)

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({
      activeGymProfileId: null,
      ...standardBarbellEquipmentKg('lb'),
    })
    await waitFor(() => expect(screen.getByRole('button', { name: /Standard lb plates/ })).toHaveAttribute('aria-pressed', 'true'))
    // The bar field re-reads the saved value instead of keeping the old default.
    expect(screen.getByRole('spinbutton', { name: 'Bar weight (kilograms)' })).toHaveValue(standardBarbellEquipmentKg('lb').barWeightKg)
  })

  it('shows and accepts load lists in pounds for a pounds lifter, storing kg', async () => {
    mocks.units = 'lb'
    mocks.plan = { ...mocks.plan!, dumbbellWeightsKg: [11.34, 13.608] }
    const user = userEvent.setup()
    render(<PlanScreen />)

    // Stored kg reads back as the lb dumbbells on the rack.
    const dumbbells = getFieldInput('Dumbbell loads (pounds)', 'textbox')
    expect(dumbbells).toHaveValue('25, 30')
    await user.clear(dumbbells)
    await user.type(dumbbells, '35, 25')
    await user.tab()
    expect(mocks.updatePlanConfig).toHaveBeenLastCalledWith({
      activeGymProfileId: null,
      dumbbellWeightsKg: [11.34, 15.876],
    })

    const fallback = getFieldInput('Fallback exact loads (pounds)', 'textbox')
    await user.type(fallback, '45')
    await user.tab()
    expect(mocks.updatePlanConfig).toHaveBeenLastCalledWith({
      activeGymProfileId: null,
      availableWeightsKg: [20.412],
    })
  })

  it('shows and accepts bar and plates in pounds for a pounds lifter, storing kg', async () => {
    mocks.units = 'lb'
    mocks.plan = { ...mocks.plan!, ...standardBarbellEquipmentKg('lb') }
    const user = userEvent.setup()
    render(<PlanScreen />)

    expect(screen.getByRole('spinbutton', { name: 'Bar weight (pounds)' })).toHaveValue(45)
    expect(screen.getByRole('spinbutton', { name: 'Loading increment (pounds)' })).toHaveValue(5)
    const plates = screen.getByRole('textbox', { name: 'Plate denominations (pounds per side)' })
    expect(plates).toHaveValue('45, 35, 25, 10, 5, 2.5')

    await user.clear(plates)
    await user.type(plates, '25, 45')
    await user.tab()
    expect(mocks.updatePlanConfig).toHaveBeenLastCalledWith({
      activeGymProfileId: null,
      availablePlatesKg: [20.412, 11.34],
    })
  })
})

/*
 * The last untouched area of this file: the program emphasis editor. Task 486 scoped itself to the
 * program lifecycle and 493 to machine stations and load lists.
 *
 * `db.ts` already clamps these on the way into storage (`bounds focus muscle points, deprioritized
 * muscles, and focus exercises`), and that is pinned in `db.test.ts` - not restated here. What the
 * EDITOR decides is what the lifter can express in the first place: it must not let them build an
 * emphasis the clamp would silently alter, because they would never see it happen.
 */
describe('PlanScreen program emphasis editor', () => {
  beforeEach(() => {
    mocks.createGeneratedProgram.mockReset().mockResolvedValue('prog-new')
    mocks.updatePlanConfig.mockReset()
  })

  it('stops adding focus points at the shared budget', async () => {
    const user = userEvent.setup()
    render(<PlanScreen />)

    const add = screen.getByRole('button', { name: 'Add program focus point to Chest' })
    // Seven presses against the mocked budget of three.
    for (let press = 0; press < 7; press += 1) await user.click(add)
    await user.click(screen.getByRole('button', { name: 'Generate from current plan' }))

    await waitFor(() => expect(mocks.createGeneratedProgram).toHaveBeenCalled())
    const sent = mocks.createGeneratedProgram.mock.calls[0][0] as {
      focusMuscleTargets: Array<{ points: number }>
    }
    const total = sent.focusMuscleTargets.reduce((sum, item) => sum + item.points, 0)
    expect(total).toBe(PROGRAM_FOCUS_POINT_LIMIT)
  })

  /*
   * The global plan editor and the program editor render the same muscle buttons with the same
   * labels, so a bare `getByRole('button', { name: 'Chest' })` matches both. The only text unique
   * to the program editor is its `Add program focus point to ...` control, so the section is found
   * by walking up from that button until the container also holds the deprioritize button.
   */
  function programEmphasisSection(): HTMLElement {
    let node: HTMLElement | null = screen.getByRole('button', {
      name: 'Add program focus point to Chest',
    })
    while (node && within(node).queryAllByRole('button', { name: 'Chest' }).length === 0) {
      node = node.parentElement
    }
    if (!node) throw new Error('Program emphasis section was not rendered')
    return node
  }

  it('stops offering points to other muscles once the budget is spent', async () => {
    const user = userEvent.setup()
    render(<PlanScreen />)

    const addBack = screen.getByRole('button', { name: 'Add program focus point to Back' })
    expect(addBack).toBeEnabled()

    const addChest = screen.getByRole('button', { name: 'Add program focus point to Chest' })
    for (let press = 0; press < PROGRAM_FOCUS_POINT_LIMIT; press += 1) await user.click(addChest)

    /*
     * This is the assertion the budget test above CANNOT make: the clamp holds the total whatever
     * the button gate says, so only a muscle at zero points can show whether the gate itself reads
     * the constant. With the limit mocked to three, a gate still carrying a literal 5 would leave
     * this button enabled.
     */
    expect(screen.getByRole('button', { name: 'Add program focus point to Back' })).toBeDisabled()
  })

  it('clamps global focus points at the shared budget', async () => {
    const user = userEvent.setup()
    render(<PlanScreen />)

    for (let press = 0; press < PROGRAM_FOCUS_POINT_LIMIT + 4; press += 1) {
      await user.click(screen.getByRole('button', { name: 'Add focus point to Chest' }))
    }

    expect(mocks.plan?.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: PROGRAM_FOCUS_POINT_LIMIT },
    ])
    expect(screen.getByRole('button', { name: 'Add focus point to Back' })).toBeDisabled()
  })

  it('will not let one muscle be both focused and deprioritized', async () => {
    const user = userEvent.setup()
    render(<PlanScreen />)

    expect(within(programEmphasisSection()).getByRole('button', { name: 'Chest' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Add program focus point to Chest' }))

    /*
     * Focusing and deprioritizing the same muscle is a contradictory instruction to the generator.
     * The editor refuses it up front rather than letting the storage clamp resolve it out of sight.
     */
    expect(within(programEmphasisSection()).getByRole('button', { name: 'Chest' })).toBeDisabled()
  })
})
